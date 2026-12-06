import { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";

function OwnerSetup() {
  const navigate = useNavigate();

  const token = localStorage.getItem("ownerToken");
  const owner = JSON.parse(localStorage.getItem("owner") || "null");

  const [pg, setPg] = useState(null);
  const [floors, setFloors] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [showAddFloor, setShowAddFloor] = useState(false);

  const [floorNumber, setFloorNumber] = useState("");
  const [floorName, setFloorName] = useState("");

  const api = axios.create({
    baseURL: `${import.meta.env.VITE_API_URL}/api`,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });

  // =====================================================
  // LOAD STRUCTURE
  // =====================================================

  const loadStructure = async () => {
    try {
      setLoading(true);
      setError("");

      if (!owner?.id) {
        setError("Owner information is missing.");
        return;
      }

      const response = await api.get(
        `/owner/structure/${owner.id}`
      );

      if (!response.data.success) {
        throw new Error(
          response.data.message || "Unable to load structure"
        );
      }

      setPg(response.data.pg);
      setFloors(response.data.floors || []);

    } catch (err) {
      console.error("Load structure error:", err);

      if (err.response?.status === 401) {
        localStorage.removeItem("ownerToken");
        localStorage.removeItem("owner");
        navigate("/owner/login");
        return;
      }

      setError(
        err.response?.data?.message ||
        "Unable to load PG structure."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStructure();
  }, []);

  // =====================================================
  // ADD FLOOR
  // =====================================================

  const handleAddFloor = async (e) => {
    e.preventDefault();

    setError("");
    setMessage("");

    if (!floorNumber || Number(floorNumber) <= 0) {
      setError("Enter a valid floor number.");
      return;
    }

    if (!floorName.trim()) {
      setError("Enter floor name.");
      return;
    }

    try {
      setSaving(true);

      const response = await api.post(
        "/owner/structure/floor",
        {
          owner_user_id: owner.id,
          floor_number: Number(floorNumber),
          floor_name: floorName.trim(),
        }
      );

      if (response.data.success) {
        setMessage("Floor added successfully.");

        setFloorNumber("");
        setFloorName("");
        setShowAddFloor(false);

        await loadStructure();
      }

    } catch (err) {
      console.error("Add floor error:", err);

      setError(
        err.response?.data?.message ||
        "Failed to add floor."
      );
    } finally {
      setSaving(false);
    }
  };

  // =====================================================
  // DELETE FLOOR
  // =====================================================

  const handleDeleteFloor = async (floor) => {
    const roomCount = floor.rooms?.length || 0;

    const bedCount =
      (floor.rooms || []).reduce(
        (total, room) =>
          total + (room.beds?.length || 0),
        0
      );

    const confirmed = window.confirm(
      `Delete ${floor.floor_name || `Floor ${floor.floor_number}`}?\n\n` +
      `Rooms: ${roomCount}\n` +
      `Beds: ${bedCount}\n\n` +
      `This will delete the floor and its rooms/beds.`
    );

    if (!confirmed) return;

    try {
      setError("");
      setMessage("");

      const response = await api.delete(
        `/owner/structure/floor/${floor.id}`,
        {
          data: {
            owner_user_id: owner.id,
          },
        }
      );

      if (response.data.success) {
        setMessage("Floor deleted successfully.");
        await loadStructure();
      }

    } catch (err) {
      console.error("Delete floor error:", err);

      setError(
        err.response?.data?.message ||
        "Failed to delete floor."
      );
    }
  };

  // =====================================================
  // CALCULATE STATISTICS
  // =====================================================

  const totalRooms = floors.reduce(
    (total, floor) =>
      total + (floor.rooms?.length || 0),
    0
  );

  const totalBeds = floors.reduce(
    (total, floor) =>
      total +
      (floor.rooms || []).reduce(
        (roomTotal, room) =>
          roomTotal + (room.beds?.length || 0),
        0
      ),
    0
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <p className="text-xl text-gray-600">
          Loading PG setup...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100">

      {/* HEADER */}
      <header className="bg-blue-700 text-white">
        <div className="max-w-7xl mx-auto px-6 py-5">

          <h1 className="text-2xl font-bold">
            PG Management System
          </h1>

          <p className="text-blue-100 mt-1">
            Floor Management
          </p>

        </div>
      </header>

      <main className="max-w-7xl mx-auto p-6">

        {/* BACK */}
        <button
          onClick={() => navigate("/owner/dashboard")}
          className="mb-5 bg-gray-700 hover:bg-gray-800 text-white px-5 py-2 rounded-lg"
        >
          ← Dashboard
        </button>

        {/* ERROR */}
        {error && (
          <div className="bg-red-100 border border-red-300 text-red-700 px-5 py-4 rounded-lg mb-5">
            {error}
          </div>
        )}

        {/* SUCCESS */}
        {message && (
          <div className="bg-green-100 border border-green-300 text-green-700 px-5 py-4 rounded-lg mb-5">
            {message}
          </div>
        )}

        {/* PG INFORMATION */}
        {pg && (
          <div className="bg-white rounded-xl shadow p-6 mb-6">

            <h2 className="text-2xl font-bold text-gray-800">
              {pg.name}
            </h2>

            <p className="text-gray-500 mt-1">
              {pg.address}
            </p>

          </div>
        )}

        {/* STATISTICS */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-6">

          <div className="bg-white rounded-xl shadow p-6">
            <p className="text-gray-500">
              Floors
            </p>

            <p className="text-4xl font-bold text-blue-600 mt-2">
              {floors.length}
            </p>
          </div>

          <div className="bg-white rounded-xl shadow p-6">
            <p className="text-gray-500">
              Total Rooms
            </p>

            <p className="text-4xl font-bold text-green-600 mt-2">
              {totalRooms}
            </p>
          </div>

          <div className="bg-white rounded-xl shadow p-6">
            <p className="text-gray-500">
              Total Beds
            </p>

            <p className="text-4xl font-bold text-purple-600 mt-2">
              {totalBeds}
            </p>
          </div>

        </div>

        {/* ADD FLOOR */}
        <div className="bg-white rounded-xl shadow p-6 mb-6">

          <div className="flex justify-between items-center">

            <div>
              <h2 className="text-2xl font-bold text-gray-800">
                Floors
              </h2>

              <p className="text-gray-500 mt-1">
                Manage floors only. Rooms and beds are managed from Rooms Management.
              </p>
            </div>

            <button
              onClick={() => setShowAddFloor(!showAddFloor)}
              className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-3 rounded-lg font-semibold"
            >
              {showAddFloor ? "Cancel" : "+ Add Floor"}
            </button>

          </div>

          {showAddFloor && (
            <form
              onSubmit={handleAddFloor}
              className="mt-6 border rounded-xl p-5 bg-gray-50"
            >

              <div className="grid md:grid-cols-2 gap-4">

                <div>
                  <label className="block font-semibold text-gray-700 mb-2">
                    Floor Number
                  </label>

                  <input
                    type="number"
                    min="1"
                    value={floorNumber}
                    onChange={(e) =>
                      setFloorNumber(e.target.value)
                    }
                    placeholder="Example: 3"
                    className="w-full border rounded-lg px-4 py-3"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-2">
                    Floor Name
                  </label>

                  <input
                    type="text"
                    value={floorName}
                    onChange={(e) =>
                      setFloorName(e.target.value)
                    }
                    placeholder="Example: Second Floor"
                    className="w-full border rounded-lg px-4 py-3"
                    required
                  />
                </div>

              </div>

              <button
                type="submit"
                disabled={saving}
                className="mt-4 bg-green-600 hover:bg-green-700 text-white px-6 py-3 rounded-lg font-semibold disabled:opacity-50"
              >
                {saving ? "Adding..." : "Add Floor"}
              </button>

            </form>
          )}

        </div>

        {/* FLOOR LIST */}
        <div className="space-y-5">

          {floors.length === 0 ? (

            <div className="bg-white rounded-xl shadow p-12 text-center">

              <h3 className="text-xl font-semibold text-gray-700">
                No floors found
              </h3>

              <p className="text-gray-500 mt-2">
                Add your first floor above.
              </p>

            </div>

          ) : (

            floors.map((floor) => {

              const rooms =
                floor.rooms || [];

              const roomCount =
                rooms.length;

              const bedCount =
                rooms.reduce(
                  (total, room) =>
                    total +
                    (room.beds?.length || 0),
                  0
                );

              return (
                <div
                  key={floor.id}
                  className="bg-white rounded-xl shadow border"
                >

                  <div className="p-6 flex flex-col md:flex-row justify-between gap-4">

                    <div>

                      <h3 className="text-2xl font-bold text-gray-800">
                        Floor {floor.floor_number}
                      </h3>

                      <p className="text-gray-500 mt-1">
                        {floor.floor_name}
                      </p>

                    </div>

                    <button
                      onClick={() =>
                        handleDeleteFloor(floor)
                      }
                      className="bg-red-600 hover:bg-red-700 text-white px-5 py-2 rounded-lg font-semibold"
                    >
                      Delete Floor
                    </button>

                  </div>

                  {/* COUNTS ONLY */}
                  <div className="border-t bg-gray-50 p-5 grid grid-cols-2 gap-4">

                    <div>
                      <p className="text-gray-500 text-sm">
                        Rooms
                      </p>

                      <p className="text-2xl font-bold text-green-600">
                        {roomCount}
                      </p>
                    </div>

                    <div>
                      <p className="text-gray-500 text-sm">
                        Beds
                      </p>

                      <p className="text-2xl font-bold text-purple-600">
                        {bedCount}
                      </p>
                    </div>

                  </div>

                </div>
              );
            })

          )}

        </div>

      </main>
    </div>
  );
}

export default OwnerSetup;