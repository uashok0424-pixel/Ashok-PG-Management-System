
import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useNavigate, useParams } from "react-router-dom";

const API = `${import.meta.env.VITE_API_URL}/api/workspaces`;
const KEY_NAME = "ashok_pg_workspace_key";

function getHeaders() {
  const key = localStorage.getItem(KEY_NAME);
  return {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  };
}

function dateValue(value) {
  if (!value) return "";
  return String(value).slice(0, 10);
}

function formatDate(value) {
  if (!value) return "—";
  const parts = dateValue(value).split("-");
  if (parts.length !== 3) return value;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
}

export default function OwnerRoomDetails() {
  const { roomId } = useParams();
  const navigate = useNavigate();

  const [room, setRoom] = useState(null);
  const [beds, setBeds] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [modal, setModal] = useState("");
  const [selectedBed, setSelectedBed] = useState(null);

  const emptyForm = {
    full_name: "",
    phone: "",
    joining_date: new Date().toISOString().slice(0, 10),
    monthly_rent: "",
  };

  const [form, setForm] = useState(emptyForm);

  const occupiedCount = useMemo(
    () => beds.filter((bed) => bed.status === "OCCUPIED").length,
    [beds]
  );

  const availableCount = beds.length - occupiedCount;

  async function loadRoom() {
    try {
      setLoading(true);
      setError("");

      const response = await axios.get(
        `${API}/rooms/${roomId}`,
        { headers: getHeaders() }
      );

      const data = response.data;

      setRoom(data.room || null);

      setBeds(
        (data.beds || []).slice().sort(
          (a, b) => Number(a.bed_number) - Number(b.bed_number)
        )
      );

      setPayments(data.payments || []);
    } catch (err) {
      console.error("LOAD ROOM ERROR:", err);
      setError(
        err.response?.data?.message ||
        "Unable to load room details. Check your workspace key and backend."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRoom();
  }, [roomId]);

  function openAssign(bed) {
    setSelectedBed(bed);
    setForm(emptyForm);
    setModal("assign");
  }

  function openEdit(bed) {
    const resident = bed.resident;

    if (!resident) return;

    setSelectedBed(bed);
    setForm({
      full_name: resident.full_name || "",
      phone: resident.phone || "",
      joining_date: dateValue(
        resident.joining_date || resident.join_date
      ),
      monthly_rent: String(resident.monthly_rent ?? ""),
    });
    setModal("edit");
  }

  async function saveResident(event) {
    event.preventDefault();

    if (!selectedBed) return;

    if (!form.full_name.trim()) {
      alert("Please enter the resident name.");
      return;
    }

    if (!form.joining_date) {
      alert("Please select the joining date.");
      return;
    }

    const rent = Number(form.monthly_rent);

    if (!Number.isFinite(rent) || rent < 0) {
      alert("Please enter a valid monthly rent.");
      return;
    }

    const payload = {
      full_name: form.full_name.trim(),
      phone: form.phone.trim(),
      joining_date: form.joining_date,
      monthly_rent: rent,
    };

    try {
      setSaving(true);

      if (modal === "assign") {
        await axios.post(
          `${API}/residents`,
          {
            ...payload,
            bed_id: selectedBed.id,
          },
          { headers: getHeaders() }
        );

        alert("Resident assigned successfully.");
      } else {
        await axios.put(
          `${API}/residents/${selectedBed.resident.id}`,
          payload,
          { headers: getHeaders() }
        );

        alert("Resident details updated successfully.");
      }

      setModal("");
      setSelectedBed(null);
      await loadRoom();
    } catch (err) {
      console.error("SAVE RESIDENT ERROR:", err);
      alert(
        err.response?.data?.message ||
        "Could not save resident details."
      );
    } finally {
      setSaving(false);
    }
  }

  async function removeResident(bed) {
    const resident = bed.resident;
    if (!resident?.id) return;

    const confirmed = window.confirm(
      `Remove ${resident.full_name} from Bed ${bed.bed_number}? Their payment history will be retained.`
    );

    if (!confirmed) return;

    try {
      setSaving(true);

      await axios.delete(
        `${API}/residents/${resident.id}`,
        { headers: getHeaders() }
      );

      alert("Resident removed and bed released successfully.");
      await loadRoom();
    } catch (err) {
      console.error("REMOVE RESIDENT ERROR:", err);
      alert(
        err.response?.data?.message ||
        "Could not remove resident."
      );
    } finally {
      setSaving(false);
    }
  }

  function getPayment(bed) {
    if (!bed.resident) return null;

    return payments.find(
      (payment) =>
        payment.resident_id === bed.resident.id &&
        payment.payment_month === currentMonth()
    ) || null;
  }

  async function markPayment(bed, action) {
    const resident = bed.resident;
    if (!resident?.id) return;

    try {
      setSaving(true);

      const ensureResponse = await axios.post(
        `${API}/payments/ensure`,
        { resident_id: resident.id },
        { headers: getHeaders() }
      );

      const paymentId = ensureResponse.data?.payment?.id;

      if (!paymentId) {
        throw new Error("Payment record could not be created.");
      }

      await axios.post(
        `${API}/payments/${paymentId}/${action}`,
        {},
        { headers: getHeaders() }
      );

      alert(
        action === "complete"
          ? "Payment marked as completed."
          : "Payment rejected."
      );

      await loadRoom();
    } catch (err) {
      console.error("PAYMENT ERROR:", err);
      alert(
        err.response?.data?.message ||
        err.message ||
        "Payment update failed."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div style={styles.center}>Loading room details...</div>;
  }

  if (error) {
    return (
      <div style={styles.page}>
        <button style={styles.back} onClick={() => navigate("/owner/rooms")}>
          ← Back to Rooms
        </button>
        <div style={styles.error}>{error}</div>
      </div>
    );
  }

  if (!room) {
    return <div style={styles.center}>Room not found.</div>;
  }

  return (
    <div style={styles.page}>
      <button style={styles.back} onClick={() => navigate("/owner/rooms")}>
        ← Back to Rooms
      </button>

      <div style={styles.header}>
        <div>
          <h1 style={styles.heading}>Room {room.room_number}</h1>
          <p style={styles.subheading}>Room ID: {room.id}</p>
        </div>

        <div style={styles.stats}>
          <div style={styles.stat}>
            <span>Capacity</span>
            <strong>{beds.length}</strong>
          </div>
          <div style={styles.stat}>
            <span>Occupied</span>
            <strong style={{ color: "#dc2626" }}>{occupiedCount}</strong>
          </div>
          <div style={styles.stat}>
            <span>Available</span>
            <strong style={{ color: "#16a34a" }}>{availableCount}</strong>
          </div>
        </div>
      </div>

      <div style={styles.grid}>
        {beds.map((bed) => {
          const resident = bed.resident;
          const occupied = bed.status === "OCCUPIED";
          const payment = getPayment(bed);
          const paymentStatus = payment?.status || "NOT CREATED";

          return (
            <div key={bed.id} style={styles.bedCard}>
              <div style={styles.bedHeader}>
                <h2 style={styles.bedTitle}>Bed {bed.bed_number}</h2>
                <span
                  style={{
                    ...styles.status,
                    color: occupied ? "#dc2626" : "#16a34a",
                  }}
                >
                  {occupied ? "OCCUPIED" : "AVAILABLE"}
                </span>
              </div>

              {!resident ? (
                <div style={styles.available}>
                  <p>No resident assigned to this bed.</p>
                  <button
                    style={styles.primary}
                    onClick={() => openAssign(bed)}
                  >
                    Assign Resident
                  </button>
                </div>
              ) : (
                <div>
                  <div style={styles.details}>
                    <p><b>Name:</b> {resident.full_name}</p>
                    <p><b>Phone:</b> {resident.phone || "—"}</p>
                    <p>
                      <b>Joining Date:</b>{" "}
                      {formatDate(resident.joining_date || resident.join_date)}
                    </p>
                    <p>
                      <b>Monthly Rent:</b>{" "}
                      ₹{Number(resident.monthly_rent || 0).toLocaleString("en-IN")}
                    </p>
                  </div>

                  <div style={styles.paymentBox}>
                    <p>
                      <b>Payment Status:</b>{" "}
                      <span
                        style={{
                          color:
                            paymentStatus === "COMPLETED"
                              ? "#16a34a"
                              : paymentStatus === "REJECTED"
                              ? "#dc2626"
                              : "#d97706",
                          fontWeight: "bold",
                        }}
                      >
                        {paymentStatus}
                      </span>
                    </p>

                    {payment && (
                      <>
                        <p><b>Payment Month:</b> {formatDate(payment.payment_month)}</p>
                        <p><b>Due Date:</b> {formatDate(payment.due_date)}</p>
                        <p><b>Amount:</b> ₹{Number(payment.amount || 0).toLocaleString("en-IN")}</p>
                      </>
                    )}

                    {paymentStatus !== "COMPLETED" && (
                      <div style={styles.actions}>
                        <button
                          style={styles.success}
                          disabled={saving}
                          onClick={() => markPayment(bed, "complete")}
                        >
                          Mark Paid
                        </button>
                        <button
                          style={styles.reject}
                          disabled={saving}
                          onClick={() => markPayment(bed, "reject")}
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>

                  <div style={styles.actions}>
                    <button
                      style={styles.secondary}
                      disabled={saving}
                      onClick={() => openEdit(bed)}
                    >
                      Edit Resident
                    </button>
                    <button
                      style={styles.remove}
                      disabled={saving}
                      onClick={() => removeResident(bed)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {modal && (
        <div style={styles.overlay}>
          <form style={styles.modal} onSubmit={saveResident}>
            <h2 style={styles.modalTitle}>
              {modal === "assign" ? "Assign Resident" : "Edit Resident"}
            </h2>

            <p style={styles.modalSub}>
              Room {room.room_number} · Bed {selectedBed?.bed_number}
            </p>

            <label style={styles.label}>Resident Name</label>
            <input
              style={styles.input}
              value={form.full_name}
              onChange={(e) =>
                setForm({ ...form, full_name: e.target.value })
              }
              placeholder="Enter resident name"
              required
            />

            <label style={styles.label}>Phone</label>
            <input
              style={styles.input}
              value={form.phone}
              onChange={(e) =>
                setForm({ ...form, phone: e.target.value })
              }
              placeholder="Enter phone number"
            />

            <label style={styles.label}>Date of Joining</label>
            <input
              style={styles.input}
              type="date"
              value={form.joining_date}
              onChange={(e) =>
                setForm({ ...form, joining_date: e.target.value })
              }
              required
            />

            <label style={styles.label}>Monthly Rent (₹)</label>
            <input
              style={styles.input}
              type="number"
              min="0"
              value={form.monthly_rent}
              onChange={(e) =>
                setForm({ ...form, monthly_rent: e.target.value })
              }
              placeholder="Enter monthly rent"
              required
            />

            <div style={styles.modalActions}>
              <button
                type="button"
                style={styles.cancel}
                onClick={() => {
                  setModal("");
                  setSelectedBed(null);
                }}
                disabled={saving}
              >
                Cancel
              </button>

              <button type="submit" style={styles.primary} disabled={saving}>
                {saving
                  ? "Saving..."
                  : modal === "assign"
                  ? "Assign Resident"
                  : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    padding: "30px",
    background: "#f5f7fb",
    color: "#172554",
    fontFamily: "Arial, sans-serif",
  },
  center: {
    minHeight: "100vh",
    display: "grid",
    placeItems: "center",
    fontSize: "18px",
    color: "#172554",
  },
  back: {
    border: "none",
    background: "transparent",
    color: "#172554",
    fontSize: "16px",
    fontWeight: "bold",
    cursor: "pointer",
    marginBottom: "25px",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "20px",
    marginBottom: "30px",
  },
  heading: {
    fontSize: "32px",
    margin: 0,
    color: "#14264d",
  },
  subheading: {
    color: "#64748b",
    fontSize: "13px",
    overflowWrap: "anywhere",
  },
  stats: {
    display: "flex",
    gap: "12px",
    flexWrap: "wrap",
  },
  stat: {
    background: "white",
    border: "1px solid #e2e8f0",
    borderRadius: "12px",
    padding: "15px 22px",
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    minWidth: "85px",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
    gap: "22px",
  },
  bedCard: {
    background: "white",
    border: "1px solid #e2e8f0",
    borderRadius: "16px",
    padding: "22px",
    boxShadow: "0 4px 14px rgba(15,23,42,0.04)",
  },
  bedHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottom: "1px solid #e2e8f0",
    paddingBottom: "12px",
    marginBottom: "18px",
  },
  bedTitle: {
    margin: 0,
    fontSize: "21px",
  },
  status: {
    fontWeight: "bold",
    fontSize: "13px",
  },
  available: {
    textAlign: "center",
    padding: "30px 10px",
    color: "#64748b",
  },
  details: {
    lineHeight: 1.6,
    color: "#334155",
  },
  paymentBox: {
    background: "#f8fafc",
    padding: "14px",
    borderRadius: "10px",
    marginTop: "15px",
    marginBottom: "15px",
    lineHeight: 1.5,
    overflowWrap: "anywhere",
  },
  actions: {
    display: "flex",
    gap: "10px",
    flexWrap: "wrap",
    marginTop: "15px",
  },
  primary: {
    background: "#17366e",
    color: "white",
    border: "none",
    borderRadius: "8px",
    padding: "12px 18px",
    fontWeight: "bold",
    cursor: "pointer",
  },
  secondary: {
    background: "#e8eef9",
    color: "#17366e",
    border: "none",
    borderRadius: "8px",
    padding: "11px 15px",
    fontWeight: "bold",
    cursor: "pointer",
  },
  success: {
    background: "#15803d",
    color: "white",
    border: "none",
    borderRadius: "8px",
    padding: "10px 14px",
    cursor: "pointer",
  },
  reject: {
    background: "#fee2e2",
    color: "#b91c1c",
    border: "none",
    borderRadius: "8px",
    padding: "10px 14px",
    cursor: "pointer",
  },
  remove: {
    background: "#fff1f2",
    color: "#be123c",
    border: "none",
    borderRadius: "8px",
    padding: "11px 15px",
    fontWeight: "bold",
    cursor: "pointer",
  },
  error: {
    background: "#fee2e2",
    color: "#991b1b",
    padding: "20px",
    borderRadius: "10px",
    marginTop: "20px",
  },
  overlay: {
    position: "fixed",
    inset: 0,
    background: "rgba(15,23,42,0.65)",
    display: "grid",
    placeItems: "center",
    padding: "15px",
    zIndex: 1000,
    overflowY: "auto",
  },
  modal: {
    width: "100%",
    maxWidth: "500px",
    background: "white",
    padding: "28px",
    borderRadius: "16px",
    boxSizing: "border-box",
    display: "flex",
    flexDirection: "column",
    gap: "10px",
  },
  modalTitle: {
    margin: 0,
    color: "#14264d",
  },
  modalSub: {
    marginTop: 0,
    color: "#64748b",
  },
  label: {
    fontWeight: "bold",
    marginTop: "8px",
    color: "#334155",
  },
  input: {
    width: "100%",
    padding: "12px",
    border: "1px solid #cbd5e1",
    borderRadius: "8px",
    fontSize: "15px",
    boxSizing: "border-box",
  },
  modalActions: {
    display: "flex",
    gap: "12px",
    marginTop: "15px",
  },
  cancel: {
    flex: 1,
    padding: "12px",
    border: "none",
    borderRadius: "8px",
    background: "#e2e8f0",
    cursor: "pointer",
    fontWeight: "bold",
  },
};
