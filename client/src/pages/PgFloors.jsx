import { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";

function PgFloors() {
  const navigate = useNavigate();

  const [pg, setPg] = useState(null);
  const [floors, setFloors] = useState([]);

  const [pgName, setPgName] = useState("");
  const [address, setAddress] = useState("");

  const [floorNumber, setFloorNumber] = useState("");

  const [loading, setLoading] = useState(true);
  const [savingPg, setSavingPg] = useState(false);
  const [savingFloor, setSavingFloor] = useState(false);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // Get admin token
  const token = localStorage.getItem("adminToken");

  // Axios API instance
  const api = axios.create({
    baseURL: `${import.meta.env.VITE_API_URL}/api`,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });

  // Load PG details and floors
  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/pg");

      setPg(response.data.pg);
      setFloors(response.data.floors || []);

      if (response.data.pg) {
        setPgName(response.data.pg.name || "");
        setAddress(response.data.pg.address || "");
      }
    } catch (err) {
      console.error(err);

      if (err.response?.status === 401) {
        localStorage.removeItem("adminToken");
        localStorage.removeItem("admin");
        navigate("/");
        return;
      }

      setError(
        err.response?.data?.message ||
          "Unable to load PG details"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!token) {
      navigate("/");
      return;
    }

    loadData();
  }, []);

  // Save PG
  const handleSavePg = async (e) => {
    e.preventDefault();

    if (!pgName.trim()) {
      setError("PG name is required");
      return;
    }

    try {
      setSavingPg(true);
      setMessage("");
      setError("");

      const response = await api.post("/pg", {
        name: pgName.trim(),
        address: address.trim(),
      });

      setPg(response.data.pg);

      setMessage("PG details saved successfully.");
    } catch (err) {
      console.error(err);

      setError(
        err.response?.data?.message ||
          "Unable to save PG details"
      );
    } finally {
      setSavingPg(false);
    }
  };

  // Add floor
  const handleAddFloor = async (e) => {
    e.preventDefault();

    if (!floorNumber) {
      setError("Enter a floor number");
      return;
    }

    if (!pg) {
      setError("Please save PG details first");
      return;
    }

    try {
      setSavingFloor(true);
      setMessage("");
      setError("");

      const response = await api.post("/pg/floors", {
        floor_number: Number(floorNumber),
      });

      setFloors((prev) => [
        ...prev,
        response.data.floor,
      ]);

      const addedFloorNumber = floorNumber;

      setFloorNumber("");

      setMessage(
        `Floor ${addedFloorNumber} added successfully.`
      );
    } catch (err) {
      console.error(err);

      setError(
        err.response?.data?.message ||
          "Unable to add floor"
      );
    } finally {
      setSavingFloor(false);
    }
  };

  // Delete floor
  const handleDeleteFloor = async (floorId) => {
    const confirmDelete = window.confirm(
      "Are you sure you want to delete this floor?"
    );

    if (!confirmDelete) return;

    try {
      setMessage("");
      setError("");

      await api.delete(`/pg/floors/${floorId}`);

      setFloors((prev) =>
        prev.filter((floor) => floor.id !== floorId)
      );

      setMessage("Floor deleted successfully.");
    } catch (err) {
      console.error(err);

      setError(
        err.response?.data?.message ||
          "Unable to delete floor"
      );
    }
  };

  return (
    <div className="min-h-screen bg-gray-100">

      {/* Header */}
      <header className="bg-blue-700 text-white px-6 py-4 flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold">
            PG Management System
          </h1>

          <p className="text-sm text-blue-100">
            PG & Floors
          </p>
        </div>

        <button
          onClick={() => navigate("/admin/dashboard")}
          className="bg-white text-blue-700 px-4 py-2 rounded-lg font-semibold hover:bg-gray-100"
        >
          Back to Dashboard
        </button>
      </header>

      <main className="p-6 max-w-6xl mx-auto">

        {/* Messages */}
        {message && (
          <div className="bg-green-100 text-green-700 border border-green-300 rounded-lg p-4 mb-5">
            {message}
          </div>
        )}

        {error && (
          <div className="bg-red-100 text-red-700 border border-red-300 rounded-lg p-4 mb-5">
            {error}
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-xl shadow p-8 text-center">
            Loading PG details...
          </div>
        ) : (
          <>

            {/* PG Details */}
            <div className="bg-white rounded-xl shadow p-6 mb-6">

              <h2 className="text-2xl font-bold text-gray-800 mb-5">
                PG Details
              </h2>

              <form
                onSubmit={handleSavePg}
                className="grid grid-cols-1 md:grid-cols-2 gap-5"
              >

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    PG Name
                  </label>

                  <input
                    type="text"
                    value={pgName}
                    onChange={(e) =>
                      setPgName(e.target.value)
                    }
                    placeholder="Enter PG name"
                    className="w-full border border-gray-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Address
                  </label>

                  <input
                    type="text"
                    value={address}
                    onChange={(e) =>
                      setAddress(e.target.value)
                    }
                    placeholder="Enter PG address"
                    className="w-full border border-gray-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="md:col-span-2">
                  <button
                    type="submit"
                    disabled={savingPg}
                    className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-3 rounded-lg disabled:opacity-50"
                  >
                    {savingPg
                      ? "Saving..."
                      : pg
                      ? "Update PG Details"
                      : "Save PG Details"}
                  </button>
                </div>

              </form>
            </div>

            {/* Add Floor */}
            <div className="bg-white rounded-xl shadow p-6 mb-6">

              <h2 className="text-2xl font-bold text-gray-800 mb-5">
                Add Floor
              </h2>

              <form
                onSubmit={handleAddFloor}
                className="flex flex-col md:flex-row gap-4"
              >

                <input
                  type="number"
                  min="1"
                  value={floorNumber}
                  onChange={(e) =>
                    setFloorNumber(e.target.value)
                  }
                  placeholder="Enter floor number"
                  className="flex-1 border border-gray-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
                />

                <button
                  type="submit"
                  disabled={savingFloor || !pg}
                  className="bg-green-600 hover:bg-green-700 text-white font-semibold px-6 py-3 rounded-lg disabled:opacity-50"
                >
                  {savingFloor
                    ? "Adding..."
                    : "Add Floor"}
                </button>

              </form>

              {!pg && (
                <p className="text-sm text-gray-500 mt-3">
                  Save PG details before adding floors.
                </p>
              )}

            </div>

            {/* Floors List */}
            <div className="bg-white rounded-xl shadow p-6">

              <div className="flex justify-between items-center mb-5">

                <h2 className="text-2xl font-bold text-gray-800">
                  Floors
                </h2>

                <span className="bg-blue-100 text-blue-700 px-3 py-1 rounded-full text-sm font-semibold">
                  {floors.length} Floor
                  {floors.length !== 1 ? "s" : ""}
                </span>

              </div>

              {floors.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  No floors added yet.
                </div>
              ) : (
                <div className="space-y-3">

                  {[...floors]
                    .sort(
                      (a, b) =>
                        a.floor_number -
                        b.floor_number
                    )
                    .map((floor) => (
                      <div
                        key={floor.id}
                        className="border border-gray-200 rounded-lg p-4 flex justify-between items-center"
                      >

                        <div>

                          <p className="text-lg font-semibold text-gray-800">
                            Floor {floor.floor_number}
                          </p>

                          <p className="text-sm text-gray-500">
                            {floor.floor_name ||
                              `Floor ${floor.floor_number}`}
                          </p>

                          <p className="text-xs text-gray-400 mt-1">
                            Floor ID: {floor.id}
                          </p>

                        </div>

                        <button
                          onClick={() =>
                            handleDeleteFloor(
                              floor.id
                            )
                          }
                          className="text-red-600 hover:text-red-800 font-semibold"
                        >
                          Delete
                        </button>

                      </div>
                    ))}

                </div>
              )}

            </div>

          </>
        )}

      </main>
    </div>
  );
}

export default PgFloors;