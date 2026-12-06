
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

const API_URL = `${import.meta.env.VITE_API_URL}/api`;
const WORKSPACE_KEY = "ashok_pg_workspace_key";

const initialStats = {
  floors: 0,
  rooms: 0,
  beds: 0,
  available: 0,
  occupied: 0,
  inactive: 0,
};

function OwnerDashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState(initialStats);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadDashboard = async () => {
      const key = localStorage.getItem(WORKSPACE_KEY);

      if (!key) {
        setLoading(false);
        return;
      }

      try {
        const response = await fetch(
          `${API_URL}/workspaces/structure`,
          {
            headers: {
              Authorization: `Bearer ${key}`,
            },
          }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || "Unable to load PG details");
        }

        // Supports common response structures.
        const structure =
          result.data?.structure ||
          result.data ||
          result.structure ||
          result;

        const floors = Array.isArray(structure.floors)
          ? structure.floors
          : [];

        let totalRooms = 0;
        let totalBeds = 0;
        let occupied = 0;
        let inactive = 0;

        floors.forEach((floor) => {
          const rooms = Array.isArray(floor.rooms) ? floor.rooms : [];

          totalRooms += rooms.length;

          rooms.forEach((room) => {
            const beds = Array.isArray(room.beds) ? room.beds : [];

            totalBeds += beds.length;

            beds.forEach((bed) => {
              const status = String(bed.status || "")
                .toLowerCase()
                .trim();

              const isOccupied =
                Boolean(bed.resident) ||
                Boolean(bed.resident_id) ||
                Boolean(bed.resident_name) ||
                bed.is_occupied === true ||
                ["occupied", "booked"].includes(status);

              if (["inactive", "disabled"].includes(status)) {
                inactive++;
              } else if (isOccupied) {
                occupied++;
              }
            });
          });
        });

        setStats({
          floors: floors.length,
          rooms: totalRooms,
          beds: totalBeds,
          occupied,
          inactive,
          available: Math.max(0, totalBeds - occupied - inactive),
        });

        setError("");
      } catch (err) {
        console.error("Dashboard error:", err);
        setError(err.message || "Failed to load dashboard");
      } finally {
        setLoading(false);
      }
    };

    loadDashboard();
  }, []);

  const statCards = [
    { label: "Total Floors", icon: "🏢", value: stats.floors },
    { label: "Total Rooms", icon: "🚪", value: stats.rooms },
    { label: "Total Beds", icon: "🛏️", value: stats.beds },
    { label: "Available Beds", icon: "✓", value: stats.available },
    { label: "Occupied Beds", icon: "👤", value: stats.occupied },
  ];

  return (
    <div className="min-h-screen bg-[#f7f7f5] text-slate-800">
      <div className="bg-[#101d35] text-white px-6 py-2">
        <div className="max-w-7xl mx-auto flex justify-between text-xs sm:text-sm">
          <span>WELCOME TO ASHOK PG</span>
          <span>Comfort • Safety • Convenience</span>
        </div>
      </div>

      <header className="bg-white border-b sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-[#f5e6c7] flex items-center justify-center text-2xl">
              🏠
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#172743]">
                Ashok <span className="text-[#c58a2b]">PG</span>
              </h1>
              <p className="text-[10px] tracking-[3px] text-gray-500">
                MANAGEMENT SYSTEM
              </p>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-5 text-sm font-medium">
            <button onClick={() => navigate("/owner/dashboard")} className="text-[#c58a2b]">
              Home
            </button>
            <button onClick={() => navigate("/owner/floors")}>Floors</button>
            <button onClick={() => navigate("/owner/rooms")}>Rooms</button>
            <button onClick={() => navigate("/owner/residents")}>Residents</button>
          </nav>

          <button
            onClick={() => navigate("/owner/create-pg")}
            className="bg-[#c58a2b] hover:bg-[#ad7420] text-white px-5 py-2.5 rounded-md font-semibold"
          >
            Create Your PG
          </button>
        </div>
      </header>

      <section className="relative overflow-hidden bg-[#101d35]">
        <div className="absolute inset-0 bg-gradient-to-r from-[#101d35] via-[#101d35]/95 to-[#101d35]/55" />
        <div className="relative max-w-7xl mx-auto px-6 py-24 md:py-32">
          <div className="max-w-2xl">
            <p className="text-[#e0ad55] tracking-[4px] text-sm font-semibold mb-5">
              SMART PG MANAGEMENT
            </p>
            <h2 className="text-4xl md:text-6xl font-serif font-bold text-white leading-tight">
              Welcome to
              <span className="block text-[#e0ad55]">Ashok PG.</span>
            </h2>
            <p className="text-gray-300 text-lg mt-6 max-w-xl leading-8">
              One simple place to manage floors, rooms, residents,
              beds and monthly payments.
            </p>
            <button
              onClick={() => navigate("/owner/create-pg")}
              className="mt-9 bg-[#d49a38] hover:bg-[#e2ac52] text-[#172743] font-bold px-7 py-4 rounded-md"
            >
              Create Your PG →
            </button>
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-6 -mt-8 relative z-10">
        {error && (
          <p className="mb-4 rounded-lg bg-red-50 p-3 text-red-600">
            {error}
          </p>
        )}

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          {statCards.map((item) => (
            <div
              key={item.label}
              className="bg-white rounded-xl shadow-lg border border-gray-100 p-5"
            >
              <div className="text-2xl mb-3">{item.icon}</div>
              <p className="text-gray-500 text-sm">{item.label}</p>
              <h3 className="text-3xl font-bold text-[#172743] mt-2">
                {loading ? "..." : item.value}
              </h3>
            </div>
          ))}
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-6 py-20 text-center">
        <p className="text-[#bd852b] tracking-[3px] text-xs font-bold">
          EVERYTHING IN ONE PLACE
        </p>
        <h2 className="text-3xl md:text-4xl font-serif font-bold text-[#172743] mt-3">
          Your PG, Your Control
        </h2>
        <p className="text-gray-500 mt-4 leading-7">
          Manage every part of your PG from one place.
        </p>
        <button
          onClick={() => navigate("/owner/create-pg")}
          className="mt-8 bg-[#c58a2b] hover:bg-[#ad7420] text-white px-8 py-3 rounded-md font-semibold"
        >
          View All Management Steps →
        </button>
      </section>

      <section className="bg-white border-y border-gray-100">
        <div className="max-w-7xl mx-auto px-6 py-14">
          <p className="text-[#bd852b] text-xs tracking-[3px] font-bold">
            LIVE OVERVIEW
          </p>
          <h2 className="text-3xl font-serif font-bold text-[#172743] mt-2">
            Occupancy Overview
          </h2>

          <div className="grid md:grid-cols-3 gap-5 mt-8">
            {[
              { title: "Available Beds", value: stats.available, color: "text-green-600" },
              { title: "Occupied Beds", value: stats.occupied, color: "text-blue-700" },
              { title: "Inactive Beds", value: stats.inactive, color: "text-gray-500" },
            ].map((item) => (
              <div
                key={item.title}
                className="bg-[#f8f8f6] border border-gray-100 rounded-xl p-7"
              >
                <p className="text-gray-500">{item.title}</p>
                <p className={`text-4xl font-bold mt-3 ${item.color}`}>
                  {loading ? "..." : item.value}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="bg-[#101d35] text-white">
        <div className="max-w-7xl mx-auto px-6 py-10 flex flex-col md:flex-row justify-between gap-5">
          <div>
            <h2 className="text-2xl font-serif font-bold">
              Ashok <span className="text-[#e0ad55]">PG</span>
            </h2>
            <p className="text-gray-400 text-sm mt-2">
              A smarter way to manage your PG.
            </p>
          </div>
          <p className="text-gray-400 text-sm self-end">
            © 2026 Ashok PG. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}

export default OwnerDashboard;
