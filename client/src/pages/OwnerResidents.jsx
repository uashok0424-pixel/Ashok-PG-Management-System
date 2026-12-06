
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";

const API = `${import.meta.env.VITE_API_URL}/api/workspaces`;
const WORKSPACE_KEY = "ashok_pg_workspace_key";

function OwnerResidents() {
  const navigate = useNavigate();

  const [residents, setResidents] = useState([]);
  const [totalBeds, setTotalBeds] = useState(0);
  const [availableBeds, setAvailableBeds] = useState(0);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [phoneMenu, setPhoneMenu] = useState(null);

  const getHeaders = () => {
    const key = localStorage.getItem(WORKSPACE_KEY);

    if (!key) {
      throw new Error("Workspace not found. Please create your PG workspace first.");
    }

    return { Authorization: `Bearer ${key}` };
  };

  const loadResidents = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const headers = getHeaders();

      // Get existing floors, rooms and beds.
      const structureResponse = await axios.get(
        `${API}/structure`,
        { headers }
      );

      if (!structureResponse.data.success) {
        throw new Error("Unable to load PG structure.");
      }

      const floors = structureResponse.data.floors || [];

      const rooms = floors.flatMap((floor) =>
        (floor.rooms || []).map((room) => ({
          ...room,
          floor_name: floor.floor_name || `Floor ${floor.floor_number}`,
          floor_number: floor.floor_number
        }))
      );

      const allBeds = rooms.flatMap((room) => room.beds || []);

      setTotalBeds(allBeds.length);
      setAvailableBeds(
        allBeds.filter((bed) => bed.status === "AVAILABLE").length
      );

      // Get room details and active residents.
      const roomResponses = await Promise.all(
        rooms.map(async (room) => {
          const response = await axios.get(
            `${API}/rooms/${room.id}`,
            { headers }
          );

          return {
            room,
            residents: response.data.residents || [],
            payments: response.data.payments || []
          };
        })
      );

      const activeResidents = roomResponses.flatMap(
        ({ room, residents: roomResidents, payments }) =>
          roomResidents.map((resident) => {
            const bed = (room.beds || []).find(
              (item) => item.id === resident.bed_id
            );

            return {
              ...resident,
              floor_name: room.floor_name,
              floor_number: room.floor_number,
              room_number: room.room_number,
              room_id: room.id,
              bed_number: bed?.bed_number ?? "Assigned",
              existingPayments: payments
            };
          })
      );

      // Ensure a payment record exists for the current month.
      const paymentResults = await Promise.all(
        activeResidents.map(async (resident) => {
          try {
            const response = await axios.post(
              `${API}/payments/ensure`,
              { resident_id: resident.id },
              { headers }
            );

            return {
              residentId: resident.id,
              payment: response.data.payment || null
            };
          } catch (err) {
            console.error(
              "PAYMENT LOAD ERROR:",
              resident.full_name,
              err
            );

            return {
              residentId: resident.id,
              payment: null,
              error: err.response?.data?.message || "Payment unavailable"
            };
          }
        })
      );

      const paymentMap = new Map(
        paymentResults.map((item) => [
          item.residentId,
          item
        ])
      );

      const finalResidents = activeResidents.map((resident) => {
        const result = paymentMap.get(resident.id);

        return {
          ...resident,
          payment: result?.payment || null,
          paymentError: result?.error || ""
        };
      });

      setResidents(finalResidents);
    } catch (err) {
      console.error("STEP 04 LOAD ERROR:", err);

      setError(
        err.response?.data?.message ||
        err.message ||
        "Unable to load resident payment details."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadResidents();
  }, [loadResidents]);

  const sortedResidents = useMemo(() => {
    const filtered = residents.filter((resident) => {
      const value = search.toLowerCase();

      return (
        (resident.full_name || "").toLowerCase().includes(value) ||
        (resident.phone || "").toLowerCase().includes(value) ||
        String(resident.room_number || "").toLowerCase().includes(value)
      );
    });

    return filtered.sort((a, b) => {
      const aPaid = a.payment?.status === "COMPLETED";
      const bPaid = b.payment?.status === "COMPLETED";

      // Always show unpaid residents before paid residents.
      if (aPaid !== bPaid) {
        return aPaid ? 1 : -1;
      }

      // Sort unpaid residents by due date.
      const aDate = a.payment?.due_date || "9999-12-31";
      const bDate = b.payment?.due_date || "9999-12-31";

      return aDate.localeCompare(bDate);
    });
  }, [residents, search]);

  const confirmedCount = residents.filter(
    (resident) => resident.payment?.status === "COMPLETED"
  ).length;

  const unpaidCount = residents.length - confirmedCount;

  const markConfirmed = async (resident) => {
    if (!resident.payment?.id) {
      alert("Payment record is unavailable. Refresh and try again.");
      return;
    }

    if (!window.confirm(
      `Confirm payment received from ${resident.full_name}?`
    )) {
      return;
    }

    try {
      setSavingId(resident.id);

      await axios.post(
        `${API}/payments/${resident.payment.id}/complete`,
        {},
        { headers: getHeaders() }
      );

      // Refresh from Supabase so the status and ordering persist.
      await loadResidents();
    } catch (err) {
      console.error("PAYMENT CONFIRM ERROR:", err);

      alert(
        err.response?.data?.message ||
        "Unable to confirm payment."
      );
    } finally {
      setSavingId(null);
    }
  };

  const normalizePhone = (phone) => {
    let number = String(phone || "").replace(/\D/g, "");

    // Add India's country code when a 10-digit number is supplied.
    if (number.length === 10) {
      number = `91${number}`;
    }

    return number;
  };

  const openWhatsApp = (phone) => {
    const number = normalizePhone(phone);

    if (!number) {
      alert("Phone number is unavailable.");
      return;
    }

    window.open(
      `https://wa.me/${number}`,
      "_blank",
      "noopener,noreferrer"
    );

    setPhoneMenu(null);
  };

  const callResident = (phone) => {
    if (!phone) {
      alert("Phone number is unavailable.");
      return;
    }

    window.location.href = `tel:${phone}`;
    setPhoneMenu(null);
  };

  const formatDate = (date) => {
    if (!date) return "Not set";

    const parts = date.split("-");

    if (parts.length !== 3) return date;

    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  };

  const getStatusStyle = (status) => {
    if (status === "COMPLETED") {
      return "bg-green-500/10 text-green-400 border-green-500/30";
    }

    if (status === "REJECTED") {
      return "bg-red-500/10 text-red-400 border-red-500/30";
    }

    return "bg-orange-500/10 text-orange-400 border-orange-500/30";
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-amber-400 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="mt-4 text-slate-300">
            Loading resident payment details...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      {/* HEADER */}
      <header className="bg-slate-900 border-b border-amber-400/20 px-6 py-5">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-amber-400">
              Ashok PG
            </h1>
            <p className="text-slate-400 text-sm mt-1">
              Step 04 - Resident Management
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => navigate("/owner/dashboard")}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700"
            >
              Dashboard
            </button>

            <button
              onClick={() => navigate("/owner/beds")}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700"
            >
              Beds
            </button>

            <button
              onClick={loadResidents}
              className="px-4 py-2 rounded-lg bg-amber-400 text-slate-950 font-semibold hover:bg-amber-300"
            >
              Refresh
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-6">
        {error && (
          <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300">
            {error}
          </div>
        )}

        {/* PAGE TITLE */}
        <div className="mb-8">
          <h2 className="text-3xl font-bold">
            Resident Payment Dashboard
          </h2>
          <p className="text-slate-400 mt-2">
            Track monthly payments and prioritize unpaid residents.
          </p>
        </div>

        {/* SUMMARY CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
          {[
            {
              label: "Total Beds",
              value: totalBeds,
              color: "text-amber-400"
            },
            {
              label: "Unpaid",
              value: unpaidCount,
              color: "text-orange-400"
            },
            {
              label: "Confirmed",
              value: confirmedCount,
              color: "text-green-400"
            },
            {
              label: "Available Beds",
              value: availableBeds,
              color: "text-sky-400"
            }
          ].map((item) => (
            <div
              key={item.label}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-5"
            >
              <p className="text-slate-400 text-sm">
                {item.label}
              </p>
              <p className={`text-3xl font-bold mt-3 ${item.color}`}>
                {item.value}
              </p>
            </div>
          ))}
        </div>

        {/* PAYMENT PRIORITY */}
        <section className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-slate-800 flex flex-col md:flex-row justify-between gap-4">
            <div>
              <h3 className="text-xl font-bold">
                Resident Payment Priority
              </h3>
              <p className="text-sm text-slate-400 mt-1">
                Unpaid residents appear first, followed by confirmed payments.
              </p>
            </div>

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone or room..."
              className="bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 outline-none focus:border-amber-400 w-full md:max-w-xs"
            />
          </div>

          <div className="px-5 py-3 flex flex-wrap gap-5 text-sm border-b border-slate-800">
            <span className="text-orange-400">
              ● Unpaid: {unpaidCount}
            </span>
            <span className="text-green-400">
              ● Confirmed: {confirmedCount}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1150px]">
              <thead className="bg-slate-800 text-slate-300 text-sm">
                <tr>
                  <th className="text-left px-4 py-4">Priority</th>
                  <th className="text-left px-4 py-4">Floor</th>
                  <th className="text-left px-4 py-4">Room</th>
                  <th className="text-left px-4 py-4">Bed</th>
                  <th className="text-left px-4 py-4">Resident Name</th>
                  <th className="text-left px-4 py-4">Phone Number</th>
                  <th className="text-left px-4 py-4">Due Date</th>
                  <th className="text-left px-4 py-4">Payment Status</th>
                  <th className="text-left px-4 py-4">Confirm</th>
                </tr>
              </thead>

              <tbody>
                {sortedResidents.map((resident, index) => {
                  const paid =
                    resident.payment?.status === "COMPLETED";

                  return (
                    <tr
                      key={resident.id}
                      className="border-t border-slate-800 hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-4">
                        <span
                          className={`font-bold ${
                            paid ? "text-green-400" : "text-orange-400"
                          }`}
                        >
                          {paid ? "Paid" : `#${index + 1}`}
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        {resident.floor_name}
                      </td>

                      <td className="px-4 py-4 font-semibold">
                        Room {resident.room_number}
                      </td>

                      <td className="px-4 py-4">
                        Bed {resident.bed_number}
                      </td>

                      <td className="px-4 py-4 font-semibold">
                        {resident.full_name}
                      </td>

                      <td className="px-4 py-4">
                        {resident.phone ? (
                          <button
                            onClick={() =>
                              setPhoneMenu(
                                phoneMenu === resident.id
                                  ? null
                                  : resident.id
                              )
                            }
                            className="text-sky-400 hover:text-sky-300 underline"
                          >
                            {resident.phone}
                          </button>
                        ) : (
                          <span className="text-slate-500">
                            Not provided
                          </span>
                        )}

                        {phoneMenu === resident.id && (
                          <div className="mt-2 flex flex-col gap-2">
                            <button
                              onClick={() => openWhatsApp(resident.phone)}
                              className="text-left text-green-400 hover:text-green-300 text-sm"
                            >
                              WhatsApp
                            </button>
                            <button
                              onClick={() => callResident(resident.phone)}
                              className="text-left text-sky-400 hover:text-sky-300 text-sm"
                            >
                              Call
                            </button>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-4">
                        {formatDate(resident.payment?.due_date)}
                      </td>

                      <td className="px-4 py-4">
                        {resident.paymentError ? (
                          <span className="text-red-400 text-xs">
                            Payment unavailable
                          </span>
                        ) : (
                          <span
                            className={`inline-flex px-3 py-1 rounded-full border text-xs font-bold ${getStatusStyle(
                              resident.payment?.status
                            )}`}
                          >
                            {resident.payment?.status || "PENDING"}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-4">
                        {paid ? (
                          <span className="text-green-400 font-semibold">
                            ✓ Confirmed
                          </span>
                        ) : (
                          <button
                            onClick={() => markConfirmed(resident)}
                            disabled={
                              savingId === resident.id ||
                              !resident.payment?.id
                            }
                            className="px-4 py-2 rounded-lg bg-green-500 text-white font-semibold hover:bg-green-400 disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            {savingId === resident.id
                              ? "Saving..."
                              : "Confirm"}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {sortedResidents.length === 0 && (
            <div className="text-center py-14">
              <div className="text-5xl mb-4">👥</div>
              <h3 className="text-xl font-bold">
                No active residents found
              </h3>
              <p className="text-slate-400 mt-2">
                Add residents through Step 03 to see them here.
              </p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default OwnerResidents;
