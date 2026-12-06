
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";

const API_URL = `${import.meta.env.VITE_API_URL}/api`;
const WORKSPACE_KEY = "ashok_pg_workspace_key";

function OwnerRooms() {
  const navigate = useNavigate();

  const [floors, setFloors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAddRoom, setShowAddRoom] = useState(false);
  const [addingRoom, setAddingRoom] = useState(false);
  const [roomSuccess, setRoomSuccess] = useState("");

  const [roomForm, setRoomForm] = useState({
    floor_id: "",
    room_number: "",
    room_password: "",
    sharing_capacity: "4",
  });

  const getHeaders = () => {
    const key = localStorage.getItem(WORKSPACE_KEY);

    if (!key) {
      throw new Error("Workspace not found. Please create your PG workspace first.");
    }

    return {
      Authorization: `Bearer ${key}`,
    };
  };

  const loadRooms = useCallback(async () => {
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
        setError(response.data.message || "Unable to load rooms.");
      }
    } catch (err) {
      console.error("LOAD ROOMS ERROR:", err);

      setError(
        err.response?.data?.message ||
        err.message ||
        "Unable to load rooms."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  const totalRooms = floors.reduce(
    (total, floor) => total + (floor.rooms?.length || 0),
    0
  );

  const totalBeds = floors.reduce(
    (total, floor) =>
      total +
      (floor.rooms || []).reduce(
        (sum, room) => sum + (room.beds?.length || 0),
        0
      ),
    0
  );

  const availableBeds = floors.reduce(
    (total, floor) =>
      total +
      (floor.rooms || []).reduce(
        (sum, room) =>
          sum +
          (room.beds || []).filter(
            (bed) => bed.status === "AVAILABLE"
          ).length,
        0
      ),
    0
  );

  const occupiedBeds = floors.reduce(
    (total, floor) =>
      total +
      (floor.rooms || []).reduce(
        (sum, room) =>
          sum +
          (room.beds || []).filter(
            (bed) => bed.status === "OCCUPIED"
          ).length,
        0
      ),
    0
  );

  const handleRoomChange = (e) => {
    const { name, value } = e.target;

    setRoomForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const openAddRoom = (floorId = "") => {
    setError("");
    setRoomSuccess("");

    setRoomForm({
      floor_id: floorId || floors[0]?.id || "",
      room_number: "",
      room_password: "",
      sharing_capacity: "4",
    });

    setShowAddRoom(true);
  };

  const closeAddRoom = () => {
    if (addingRoom) return;

    setShowAddRoom(false);
  };

  const handleAddRoom = async (e) => {
    e.preventDefault();

    setError("");
    setRoomSuccess("");

    if (!roomForm.floor_id) {
      setError("Please select a floor.");
      return;
    }

    if (!roomForm.room_number.trim()) {
      setError("Please enter the room number.");
      return;
    }

    if (roomForm.room_password.trim().length < 4) {
      setError("Room password must contain at least 4 characters.");
      return;
    }

    const capacity = Number(roomForm.sharing_capacity);

    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 8) {
      setError("Sharing capacity must be between 1 and 8.");
      return;
    }

    try {
      setAddingRoom(true);

      const response = await axios.post(
        `${API_URL}/workspaces/rooms`,
        {
          floor_id: roomForm.floor_id,
          room_number: roomForm.room_number.trim(),
          room_password: roomForm.room_password.trim(),
          sharing_capacity: capacity,
        },
        {
          headers: getHeaders(),
        }
      );

      if (response.data.success) {
        const roomNumber = roomForm.room_number.trim();

        setShowAddRoom(false);
        setRoomForm({
          floor_id: "",
          room_number: "",
          room_password: "",
          sharing_capacity: "4",
        });

        await loadRooms();

        setRoomSuccess(`Room ${roomNumber} created successfully with ${capacity} beds.`);
      } else {
        setError(response.data.message || "Unable to create room.");
      }
    } catch (err) {
      console.error("ADD ROOM ERROR:", err);

      setError(
        err.response?.data?.message ||
        err.message ||
        "Unable to create room."
      );
    } finally {
      setAddingRoom(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-amber-400 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-slate-300 mt-4">Loading rooms...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <header className="bg-slate-900 border-b border-amber-400/20 px-6 py-5">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-amber-400">
              Ashok PG
            </h1>
            <p className="text-slate-400 text-sm mt-1">
              Room Management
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
          <div className="mb-5 p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-red-300 flex justify-between gap-3">
            <span>{error}</span>
            <button onClick={() => setError("")}>✕</button>
          </div>
        )}

        {roomSuccess && (
          <div className="mb-5 p-4 rounded-xl border border-green-500/30 bg-green-500/10 text-green-300 flex justify-between gap-3">
            <span>{roomSuccess}</span>
            <button onClick={() => setRoomSuccess("")}>✕</button>
          </div>
        )}

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h2 className="text-3xl font-bold">Rooms</h2>
            <p className="text-slate-400 mt-2">
              Manage rooms and automatically generated beds.
            </p>
          </div>

          <button
            onClick={() => openAddRoom()}
            disabled={floors.length === 0}
            className="bg-amber-400 text-slate-950 px-6 py-3 rounded-xl font-bold hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            + Add Room
          </button>
        </div>

        {/* STATISTICS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
          {[
            { label: "Total Floors", value: floors.length },
            { label: "Total Rooms", value: totalRooms },
            { label: "Available Beds", value: availableBeds },
            { label: "Occupied Beds", value: occupiedBeds },
          ].map((item) => (
            <div
              key={item.label}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-5"
            >
              <p className="text-slate-400 text-sm">{item.label}</p>
              <p className="text-3xl font-bold text-amber-400 mt-3">
                {item.value}
              </p>
            </div>
          ))}
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 mb-8">
          <div className="flex justify-between items-center">
            <div>
              <p className="text-slate-400 text-sm">Total Bed Capacity</p>
              <p className="text-2xl font-bold mt-1">{totalBeds} Beds</p>
            </div>
            <div className="text-right">
              <p className="text-slate-400 text-sm">Occupancy</p>
              <p className="text-2xl font-bold text-amber-400 mt-1">
                {totalBeds ? Math.round((occupiedBeds / totalBeds) * 100) : 0}%
              </p>
            </div>
          </div>

          <div className="w-full bg-slate-800 h-3 rounded-full mt-4 overflow-hidden">
            <div
              className="bg-amber-400 h-full rounded-full transition-all"
              style={{
                width: `${totalBeds ? (occupiedBeds / totalBeds) * 100 : 0}%`,
              }}
            />
          </div>
        </div>

        {/* NO FLOORS */}
        {floors.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center">
            <h3 className="text-xl font-bold">No floors found</h3>
            <p className="text-slate-400 mt-2">
              Add a floor before creating rooms.
            </p>
            <button
              onClick={() => navigate("/owner/floors")}
              className="mt-5 bg-amber-400 text-slate-950 px-6 py-3 rounded-xl font-bold"
            >
              Go to Floor Management
            </button>
          </div>
        ) : (
          <div className="space-y-7">
            {floors.map((floor) => (
              <section
                key={floor.id}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-6"
              >
                <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 mb-6">
                  <div>
                    <h3 className="text-xl font-bold">
                      {floor.floor_name || `Floor ${floor.floor_number}`}
                    </h3>
                    <p className="text-slate-400 text-sm mt-1">
                      {floor.rooms?.length || 0} Rooms
                    </p>
                  </div>

                  <button
                    onClick={() => openAddRoom(floor.id)}
                    className="px-4 py-2 rounded-lg border border-amber-400 text-amber-400 hover:bg-amber-400 hover:text-slate-950 font-semibold"
                  >
                    + Add Room
                  </button>
                </div>

                {!floor.rooms?.length ? (
                  <div className="bg-slate-800/60 rounded-xl p-7 text-center">
                    <p className="text-slate-400">
                      No rooms on this floor yet.
                    </p>
                    <button
                      onClick={() => openAddRoom(floor.id)}
                      className="text-amber-400 font-semibold mt-3"
                    >
                      Create the first room
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                    {floor.rooms.map((room) => {
                      const beds = room.beds || [];

                      const available = beds.filter(
                        (bed) => bed.status === "AVAILABLE"
                      ).length;

                      const occupied = beds.filter(
                        (bed) => bed.status === "OCCUPIED"
                      ).length;

                      const occupancy = beds.length
                        ? (occupied / beds.length) * 100
                        : 0;

                      return (
                        <div
                          key={room.id}
                          className="bg-slate-800/70 border border-slate-700 rounded-xl p-5"
                        >
                          <div className="flex justify-between items-start gap-3">
                            <div>
                              <p className="text-slate-400 text-sm">
                                {floor.floor_name || `Floor ${floor.floor_number}`}
                              </p>
                              <h4 className="text-2xl font-bold mt-1">
                                Room {room.room_number}
                              </h4>
                            </div>

                            <span className="bg-amber-400/10 text-amber-400 px-3 py-1 rounded-full text-xs font-bold">
                              {room.sharing_capacity || beds.length} Sharing
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-2 mt-5">
                            <div className="bg-slate-900 rounded-lg p-3 text-center">
                              <p className="text-xs text-slate-400">Beds</p>
                              <p className="text-xl font-bold mt-1">{beds.length}</p>
                            </div>

                            <div className="bg-slate-900 rounded-lg p-3 text-center">
                              <p className="text-xs text-slate-400">Available</p>
                              <p className="text-xl font-bold text-green-400 mt-1">
                                {available}
                              </p>
                            </div>

                            <div className="bg-slate-900 rounded-lg p-3 text-center">
                              <p className="text-xs text-slate-400">Occupied</p>
                              <p className="text-xl font-bold text-orange-400 mt-1">
                                {occupied}
                              </p>
                            </div>
                          </div>

                          <div className="mt-5">
                            <div className="flex justify-between text-xs text-slate-400 mb-2">
                              <span>Room occupancy</span>
                              <span>{Math.round(occupancy)}%</span>
                            </div>
                            <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-amber-400 rounded-full"
                                style={{ width: `${occupancy}%` }}
                              />
                            </div>
                          </div>

                          <button
                            onClick={() => navigate(`/owner/rooms/${room.id}`)}
                            className="w-full mt-5 py-3 rounded-lg bg-amber-400 text-slate-950 font-bold hover:bg-amber-300"
                          >
                            View Room
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            ))}
          </div>
        )}
      </main>

      {/* ADD ROOM MODAL */}
      {showAddRoom && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl">
            <div className="p-6 border-b border-slate-800 flex justify-between items-center">
              <div>
                <h2 className="text-2xl font-bold">Create New Room</h2>
                <p className="text-sm text-slate-400 mt-1">
                  Beds will be generated automatically.
                </p>
              </div>
              <button
                onClick={closeAddRoom}
                disabled={addingRoom}
                className="text-slate-400 hover:text-white text-2xl"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleAddRoom} className="p-6 space-y-5">
              <div>
                <label className="block text-sm font-semibold text-slate-300 mb-2">
                  Select Floor
                </label>
                <select
                  name="floor_id"
                  value={roomForm.floor_id}
                  onChange={handleRoomChange}
                  required
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 outline-none focus:border-amber-400"
                >
                  <option value="">Select Floor</option>
                  {floors.map((floor) => (
                    <option key={floor.id} value={floor.id}>
                      {floor.floor_name || `Floor ${floor.floor_number}`}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-300 mb-2">
                  Room Number
                </label>
                <input
                  type="text"
                  name="room_number"
                  value={roomForm.room_number}
                  onChange={handleRoomChange}
                  placeholder="Example: 101"
                  required
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-300 mb-2">
                  Room Password
                </label>
                <input
                  type="password"
                  name="room_password"
                  value={roomForm.room_password}
                  onChange={handleRoomChange}
                  placeholder="Create a room password"
                  minLength={4}
                  required
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 outline-none focus:border-amber-400"
                />
                <p className="text-xs text-slate-400 mt-2">
                  Residents will use this password when requesting access to this room.
                </p>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-300 mb-2">
                  Sharing Capacity
                </label>
                <select
                  name="sharing_capacity"
                  value={roomForm.sharing_capacity}
                  onChange={handleRoomChange}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 outline-none focus:border-amber-400"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((number) => (
                    <option key={number} value={number}>
                      {number} Sharing
                    </option>
                  ))}
                </select>
              </div>

              <div className="bg-amber-400/10 border border-amber-400/20 rounded-xl p-4">
                <p className="text-sm text-amber-300 font-semibold">
                  Automatic Bed Creation
                </p>
                <p className="text-2xl text-amber-400 font-bold mt-1">
                  {roomForm.sharing_capacity} Beds
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Bed 1 through Bed {roomForm.sharing_capacity}
                </p>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeAddRoom}
                  disabled={addingRoom}
                  className="flex-1 py-3 rounded-lg border border-slate-600 text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={addingRoom}
                  className="flex-1 py-3 rounded-lg bg-amber-400 text-slate-950 font-bold hover:bg-amber-300 disabled:opacity-50"
                >
                  {addingRoom ? "Creating..." : "Create Room"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default OwnerRooms;
