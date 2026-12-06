
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

const API_URL = `${import.meta.env.VITE_API_URL}/api`;
const WORKSPACE_KEY = "ashok_pg_workspace_key";

const steps = [
  {
    number: "01",
    icon: "🏢",
    title: "Floor Management",
    description: "Add, edit and delete floors in your PG.",
    button: "Manage Floors",
    path: "/owner/floors",
  },
  {
    number: "02",
    icon: "🚪",
    title: "Room Management",
    description: "Create rooms and assign them to floors.",
    button: "Manage Rooms",
    path: "/owner/rooms",
  },
  {
    number: "03",
    icon: "🛏️",
    title: "Bed Management",
    description: "Manage beds and check availability.",
    button: "Manage Beds",
    path: "/owner/beds",
  },
  {
    number: "04",
    icon: "👥",
    title: "Resident Management",
    description: "Add residents and manage their details.",
    button: "Manage Residents",
    path: "/owner/residents",
  },
];

export default function PGSteps() {
  const navigate = useNavigate();

  const [pgName, setPgName] = useState("");
  const [address, setAddress] = useState("");

  const [workspace, setWorkspace] = useState(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  // Restore an existing workspace in this browser
  useEffect(() => {
    let cancelled = false;

    async function loadWorkspace() {
      const key = localStorage.getItem(WORKSPACE_KEY);

      if (!key) {
        if (!cancelled) setLoading(false);
        return;
      }

      try {
        const response = await fetch(`${API_URL}/workspaces/me`, {
          headers: {
            Authorization: `Bearer ${key}`,
          },
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Workspace could not be loaded");
        }

        if (!cancelled) {
          setWorkspace(data.pg);
          setPgName(data.pg.name || "");
          setAddress(data.pg.address || "");
        }
      } catch (err) {
        localStorage.removeItem(WORKSPACE_KEY);

        if (!cancelled) {
          setError("Your previous workspace could not be restored. Please create a new one.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadWorkspace();

    return () => {
      cancelled = true;
    };
  }, []);

  // Create a new PG workspace
  async function handleCreateWorkspace(e) {
    e.preventDefault();
    setError("");

    if (!pgName.trim()) {
      setError("Please enter your PG name.");
      return;
    }

    setCreating(true);

    try {
      const response = await fetch(`${API_URL}/workspaces`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          pg_name: pgName.trim(),
          address: address.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Workspace creation failed");
      }

      if (!data.workspace?.key) {
        throw new Error("Workspace key was not returned by the server.");
      }

      // Save the private key only in this browser
      localStorage.setItem(WORKSPACE_KEY, data.workspace.key);

      setWorkspace(data.pg);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setCreating(false);
    }
  }

  function openStep(path) {
    navigate(path);
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f7f7f5]">
        <p className="text-[#172743] font-semibold">
          Loading your PG workspace...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f7f7f5]">
      <header className="bg-white border-b">
        <div className="max-w-7xl mx-auto px-6 py-5 flex justify-between items-center">
          <h1 className="text-2xl font-bold text-[#172743]">
            Ashok <span className="text-[#c58a2b]">PG</span>
          </h1>

          <button
            onClick={() => navigate("/owner/dashboard")}
            className="text-gray-600 hover:text-[#c58a2b] font-semibold"
          >
            ← Back to Home
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-16">
        {!workspace ? (
          <div className="max-w-xl mx-auto bg-white rounded-2xl shadow-lg border border-gray-100 p-8">
            <div className="text-center mb-8">
              <p className="text-[#bd852b] tracking-[3px] text-xs font-bold">
                GET STARTED
              </p>

              <h2 className="text-3xl font-serif font-bold text-[#172743] mt-3">
                Create Your PG
              </h2>

              <p className="text-gray-500 mt-3">
                Enter your PG details to create your private management workspace.
              </p>
            </div>

            <form onSubmit={handleCreateWorkspace} className="space-y-5">
              <div>
                <label className="block text-sm font-semibold text-[#172743] mb-2">
                  PG Name *
                </label>

                <input
                  type="text"
                  value={pgName}
                  onChange={(e) => setPgName(e.target.value)}
                  placeholder="Enter your PG name"
                  required
                  maxLength={100}
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-[#c58a2b]"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#172743] mb-2">
                  PG Address
                </label>

                <textarea
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Enter your PG address"
                  rows={3}
                  maxLength={500}
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-[#c58a2b]"
                />
              </div>

              {error && (
                <p className="text-sm text-red-600 bg-red-50 p-3 rounded-lg">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={creating}
                className="w-full bg-[#c58a2b] hover:bg-[#ad7420] disabled:opacity-60 text-white rounded-lg py-3 font-bold"
              >
                {creating ? "Creating Workspace..." : "Create Workspace →"}
              </button>
            </form>
          </div>
        ) : (
          <>
            <div className="text-center mb-14">
              <p className="text-[#bd852b] tracking-[3px] text-xs font-bold">
                PG CONFIGURATION
              </p>

              <h2 className="text-3xl md:text-5xl font-serif font-bold text-[#172743] mt-4">
                {workspace.name}
              </h2>

              <p className="text-gray-500 mt-4">
                Your workspace is ready. Select a management step to continue.
              </p>

              {workspace.address && (
                <p className="text-gray-400 text-sm mt-2">
                  {workspace.address}
                </p>
              )}
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {steps.map((step) => (
                <div
                  key={step.number}
                  className="bg-white rounded-xl border border-gray-100 shadow-sm p-7 hover:shadow-xl hover:-translate-y-1 transition flex flex-col"
                >
                  <div className="flex justify-between items-center mb-7">
                    <span className="text-4xl">{step.icon}</span>

                    <span className="text-[#c58a2b] font-bold text-sm">
                      STEP {step.number}
                    </span>
                  </div>

                  <h3 className="text-xl font-bold text-[#172743]">
                    {step.title}
                  </h3>

                  <p className="text-gray-500 text-sm leading-6 mt-3 mb-8 flex-grow">
                    {step.description}
                  </p>

                  <button
                    onClick={() => openStep(step.path)}
                    className="w-full bg-[#c58a2b] hover:bg-[#ad7420] text-white rounded-md py-3 font-semibold"
                  >
                    {step.button} →
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
