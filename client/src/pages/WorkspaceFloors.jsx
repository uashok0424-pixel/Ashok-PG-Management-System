
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

const API_URL = `${import.meta.env.VITE_API_URL}/api`;
const WORKSPACE_KEY = "ashok_pg_workspace_key";

export default function WorkspaceFloors() {
  const navigate = useNavigate();

  const [floorNumber, setFloorNumber] = useState("");
  const [floorName, setFloorName] = useState("");
  const [floors, setFloors] = useState([]);
  const [pg, setPg] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const getHeaders = useCallback(() => {
    const key = localStorage.getItem(WORKSPACE_KEY);

    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    };
  }, []);

  const loadFloors = useCallback(async () => {
    const key = localStorage.getItem(WORKSPACE_KEY);

    if (!key) {
      setError("Workspace not found. Please create your PG first.");
      setLoading(false);
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/workspaces/structure`,
        { headers: getHeaders() }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load floors");
      }

      setFloors(data.floors || []);

      const pgResponse = await fetch(
        `${API_URL}/workspaces/me`,
        { headers: getHeaders() }
      );

      const pgData = await pgResponse.json();

      if (!pgResponse.ok) {
        throw new Error(pgData.message || "Unable to load PG");
      }

      setPg(pgData.pg);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [getHeaders]);

  useEffect(() => {
    loadFloors();
  }, [loadFloors]);

  async function handleAddFloor(e) {
    e.preventDefault();
    setError("");
    setSuccess("");

    const number = Number(floorNumber);

    if (!Number.isInteger(number) || number < 0) {
      setError("Enter a valid floor number (0 or greater).");
      return;
    }

    if (!floorName.trim()) {
      setError("Please enter the floor name.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(
        `${API_URL}/workspaces/floors`,
        {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({
            floor_number: number,
            floor_name: floorName.trim(),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not add floor");
      }

      setFloorNumber("");
      setFloorName("");
      setSuccess("Floor added successfully!");

      await loadFloors();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteFloor(floor) {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${floor.floor_name}"?`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `${API_URL}/workspaces/floors/${floor.id}`,
        {
          method: "DELETE",
          headers: getHeaders(),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not delete floor");
      }

      setSuccess("Floor deleted successfully!");
      await loadFloors();
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f7f7f5]">
        Loading floor management...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f7f7f5] text-slate-800">
      <header className="bg-[#101d35] text-white">
        <div className="max-w-6xl mx-auto px-6 py-5 flex justify-between items-center">
          <h1 className="text-2xl font-bold">
            Ashok <span className="text-[#e0ad55]">PG</span>
          </h1>

          <button
            onClick={() => navigate("/owner/create-pg")}
            className="text-sm hover:text-[#e0ad55]"
          >
            ← Management Steps
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-12">
        <div className="mb-9">
          <p className="text-[#bd852b] tracking-[3px] text-xs font-bold">
            STEP 01 • PG CONFIGURATION
          </p>

          <h2 className="text-3xl md:text-4xl font-serif font-bold text-[#172743] mt-3">
            Floor Management
          </h2>

          <p className="text-gray-500 mt-3">
            {pg?.name || "Your PG"} — Add and manage your floors.
          </p>
        </div>

        {error && (
          <div className="mb-5 rounded-lg bg-red-50 border border-red-200 text-red-700 p-4">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-5 rounded-lg bg-green-50 border border-green-200 text-green-700 p-4">
            {success}
          </div>
        )}

        {/* ADD FLOOR FORM */}
        <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 md:p-8">
          <h3 className="text-xl font-bold text-[#172743] mb-6">
            Add New Floor
          </h3>

          <form onSubmit={handleAddFloor}>
            <div className="grid md:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-semibold mb-2">
                  Floor Number
                </label>

                <input
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={floorNumber}
                  onChange={(e) => setFloorNumber(e.target.value)}
                  placeholder="Example: 0, 1, 2"
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-[#c58a2b]"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold mb-2">
                  Floor Name
                </label>

                <input
                  type="text"
                  required
                  maxLength={100}
                  value={floorName}
                  onChange={(e) => setFloorName(e.target.value)}
                  placeholder="Example: Ground Floor"
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-[#c58a2b]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="mt-6 bg-[#c58a2b] hover:bg-[#ad7420] disabled:opacity-60 text-white px-8 py-3 rounded-lg font-semibold"
            >
              {saving ? "Adding Floor..." : "+ Add Floor"}
            </button>
          </form>
        </section>

        {/* FLOOR LIST */}
        <section className="mt-10">
          <div className="flex justify-between items-center mb-5">
            <h3 className="text-xl font-bold text-[#172743]">
              Your Floors
            </h3>

            <span className="text-sm text-gray-500">
              Total: {floors.length}
            </span>
          </div>

          {floors.length === 0 ? (
            <div className="bg-white border border-dashed border-gray-300 rounded-xl p-12 text-center">
              <div className="text-5xl mb-4">🏢</div>
              <h4 className="font-bold text-[#172743]">
                No floors added yet
              </h4>
              <p className="text-gray-500 text-sm mt-2">
                Add your first floor using the form above.
              </p>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {floors.map((floor) => (
                <div
                  key={floor.id}
                  className="bg-white border border-gray-100 shadow-sm rounded-xl p-6"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="text-xs text-[#bd852b] font-bold tracking-wider">
                        FLOOR {floor.floor_number}
                      </p>

                      <h4 className="text-xl font-bold text-[#172743] mt-2">
                        {floor.floor_name}
                      </h4>
                    </div>

                    <span className="text-3xl">🏢</span>
                  </div>

                  <p className="text-sm text-gray-500 mt-4">
                    {floor.rooms?.length || 0} rooms
                  </p>

                  <button
                    onClick={() => handleDeleteFloor(floor)}
                    className="mt-5 w-full border border-red-200 text-red-600 hover:bg-red-50 rounded-lg py-2.5 font-semibold text-sm"
                  >
                    Delete Floor
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
