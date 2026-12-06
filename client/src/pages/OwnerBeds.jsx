
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";

const API_URL = `${import.meta.env.VITE_API_URL}/api`;
const WORKSPACE_KEY = "ashok_pg_workspace_key";

function OwnerBeds() {
  const navigate = useNavigate();

  const [floors, setFloors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const getHeaders = () => {
    const key = localStorage.getItem(WORKSPACE_KEY);

    if (!key) {
      throw new Error("Workspace not found. Please create your PG workspace first.");
    }

    return {
      Authorization: `Bearer ${key}`,
    };
  };

  const loadBeds = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await axios.get(
        `${API_URL}/workspaces/structure`,
        { headers: getHeaders() }
      );

      if (response.data.success) {
        setFloors(response.data.floors || []);
      } else {
        setError(response.data.message || "Unable to load beds.");
      }
    } catch (err) {
      console.error("LOAD BEDS ERROR:", err);

      setError(
        err.response?.data?.message ||
        err.message ||
        "Unable to load beds."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBeds();
  }, [loadBeds]);

  // Convert nested floors and rooms into a flat bed list.
  const beds = useMemo(() => {
    return floors.flatMap((floor) =>
      (floor.rooms || []).flatMap((room) =>
        (room.beds || []).map((bed) => ({
          ...bed,
          floor_id: floor.id,
          floor_name: floor.floor_name || `Floor ${floor.floor_number}`,
          floor_number: floor.floor_number,
          room_id: room.id,
          room_number: room.room_number,
        }))
      )
    );
  }, [floors]);

  const totalBeds = beds.length;

  const availableBeds = beds.filter(
    (bed) => bed.status === "AVAILABLE"
  ).length;

  const occupiedBeds = beds.filter(
    (bed) => bed.status === "OCCUPIED"
  ).length;

  const otherBeds = totalBeds - availableBeds - occupiedBeds;

  const filteredBeds = beds.filter((bed) => {
    const searchText = search.toLowerCase();

    const matchesSearch =
      String(bed.bed_number).toLowerCase().includes(searchText) ||
      String(bed.room_number).toLowerCase().includes(searchText) ||
      bed.floor_name.toLowerCase().includes(searchText);

    const matchesStatus =
      statusFilter === "ALL" || bed.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const getStatusStyle = (status) => {
    if (status === "AVAILABLE") {
      return "bg-green-400/10 text-green-400 border-green-400/20";
    }

    if (status === "OCCUPIED") {
      return "bg-orange-400/10 text-orange-400 border-orange-400/20";
    }

    return "bg-slate-700 text-slate-300 border-slate-600";
  };

  const openRoom = (roomId) => {
    navigate(`/owner/rooms/${roomId}`);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-amber-400 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-slate-300 mt-4">Loading beds...</p>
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
              Bed Management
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
              onClick={() => navigate("/owner/floors")}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700"
            >
              Floors
            </button>

            <button
              onClick={() => navigate("/owner/rooms")}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700"
            >
              Rooms
            </button>

            <button
              onClick={() => navigate("/owner/residents")}
              className="px-4 py-2 rounded-lg bg-amber-400 text-slate-950 font-semibold hover:bg-amber-300"
            >
              Residents
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-6">
        {error && (
          <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 flex justify-between gap-3">
            <span>{error}</span>
            <button onClick={() => setError("")}>✕</button>
          </div>
        )}

        {/* TITLE */}
        <div className="flex flex-col md:flex-row justify-between md:items-center gap-4 mb-8">
          <div>
            <h2 className="text-3xl font-bold">Bed Management</h2>
            <p className="text-slate-400 mt-2">
              Monitor every bed across your PG.
            </p>
          </div>

          <button
            onClick={loadBeds}
            className="px-5 py-3 rounded-xl border border-amber-400 text-amber-400 hover:bg-amber-400 hover:text-slate-950 font-semibold"
          >
            ↻ Refresh Beds
          </button>
        </div>

        {/* STATISTICS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
          {[
            {
              label: "Total Beds",
              value: totalBeds,
              color: "text-amber-400",
            },
            {
              label: "Available Beds",
              value: availableBeds,
              color: "text-green-400",
            },
            {
              label: "Occupied Beds",
              value: occupiedBeds,
              color: "text-orange-400",
            },
            {
              label: "Other Status",
              value: otherBeds,
              color: "text-slate-300",
            },
          ].map((item) => (
            <div
              key={item.label}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-5"
            >
              <p className="text-slate-400 text-sm">{item.label}</p>
              <p className={`text-3xl font-bold mt-3 ${item.color}`}>
                {item.value}
              </p>
            </div>
          ))}
        </div>

        {/* OCCUPANCY */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 mb-8">
          <div className="flex justify-between items-center gap-3">
            <div>
              <h3 className="font-bold text-lg">Bed Occupancy</h3>
              <p className="text-sm text-slate-400 mt-1">
                {occupiedBeds} of {totalBeds} beds occupied
              </p>
            </div>

            <p className="text-2xl font-bold text-amber-400">
              {totalBeds
                ? Math.round((occupiedBeds / totalBeds) * 100)
                : 0}%
            </p>
          </div>

          <div className="h-3 bg-slate-800 rounded-full overflow-hidden mt-5">
            <div
              className="h-full bg-amber-400 rounded-full transition-all"
              style={{
                width: `${
                  totalBeds ? (occupiedBeds / totalBeds) * 100 : 0
                }%`,
              }}
            />
          </div>

          <div className="flex flex-wrap gap-5 mt-4 text-sm">
            <span className="text-green-400">
              ● Available: {availableBeds}
            </span>
            <span className="text-orange-400">
              ● Occupied: {occupiedBeds}
            </span>
            <span className="text-slate-400">
              ● Other: {otherBeds}
            </span>
          </div>
        </div>

        {/* SEARCH AND FILTER */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 mb-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search floor, room or bed number..."
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 outline-none focus:border-amber-400"
            />

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 outline-none focus:border-amber-400"
            >
              <option value="ALL">All Beds</option>
              <option value="AVAILABLE">Available Beds</option>
              <option value="OCCUPIED">Occupied Beds</option>
            </select>
          </div>
        </div>

        {/* BED TABLE */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-slate-800">
            <h3 className="text-xl font-bold">All Beds</h3>
            <p className="text-sm text-slate-400 mt-1">
              Showing {filteredBeds.length} beds
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px]">
              <thead className="bg-slate-800 text-slate-300 text-sm">
                <tr>
                  <th className="text-left px-5 py-4">Floor</th>
                  <th className="text-left px-5 py-4">Room</th>
                  <th className="text-left px-5 py-4">Bed</th>
                  <th className="text-left px-5 py-4">Status</th>
                  <th className="text-left px-5 py-4">Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredBeds.map((bed) => (
                  <tr
                    key={bed.id}
                    className="border-t border-slate-800 hover:bg-slate-800/50"
                  >
                    <td className="px-5 py-4">
                      {bed.floor_name}
                    </td>

                    <td className="px-5 py-4 font-semibold">
                      Room {bed.room_number}
                    </td>

                    <td className="px-5 py-4 font-semibold">
                      Bed {bed.bed_number}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex px-3 py-1 rounded-full border text-xs font-bold ${getStatusStyle(
                          bed.status
                        )}`}
                      >
                        {bed.status || "UNKNOWN"}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <button
                        onClick={() => openRoom(bed.room_id)}
                        className="text-amber-400 hover:text-amber-300 font-semibold"
                      >
                        View Room →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {filteredBeds.length === 0 && (
            <div className="text-center py-12">
              <p className="text-slate-300 font-semibold">
                No beds found
              </p>
              <p className="text-slate-500 text-sm mt-2">
                Try changing your search or filter.
              </p>
            </div>
          )}
        </div>

        {/* FLOOR-WISE BED OVERVIEW */}
        <div className="mt-8 space-y-6">
          <h3 className="text-2xl font-bold">Floor-wise Overview</h3>

          {floors.map((floor) => (
            <section
              key={floor.id}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-6"
            >
              <h4 className="text-xl font-bold text-amber-400 mb-5">
                {floor.floor_name || `Floor ${floor.floor_number}`}
              </h4>

              <div className="space-y-5">
                {(floor.rooms || []).map((room) => (
                  <div
                    key={room.id}
                    className="border border-slate-700 rounded-xl p-5"
                  >
                    <div className="flex justify-between items-center gap-3 mb-4">
                      <h5 className="font-bold text-lg">
                        Room {room.room_number}
                      </h5>

                      <span className="text-sm text-slate-400">
                        {room.beds?.length || 0} Beds
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-3">
                      {(room.beds || []).map((bed) => (
                        <div
                          key={bed.id}
                          className={`min-w-24 p-4 rounded-xl border text-center ${getStatusStyle(
                            bed.status
                          )}`}
                        >
                          <p className="font-bold">
                            Bed {bed.bed_number}
                          </p>
                          <p className="text-xs mt-2">
                            {bed.status}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}

export default OwnerBeds;
