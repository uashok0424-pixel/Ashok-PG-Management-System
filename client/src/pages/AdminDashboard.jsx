import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

function AdminDashboard() {
  const navigate = useNavigate();

  const admin = JSON.parse(localStorage.getItem("admin") || "null");

  useEffect(() => {
    const token = localStorage.getItem("adminToken");

    if (!token) {
      navigate("/");
    }
  }, [navigate]);

  const handleLogout = () => {
    localStorage.removeItem("adminToken");
    localStorage.removeItem("admin");

    navigate("/");
  };

  const handlePgFloors = () => {
    navigate("/admin/pg");
  };

  const handleRoomsBeds = () => {
    navigate("/admin/rooms");
  };

  const handleResidents = () => {
    navigate("/admin/residents");
  };

  const handlePayments = () => {
    navigate("/admin/payments");
  };

  const handleComplaints = () => {
    navigate("/admin/complaints");
  };

  const handleAnnouncements = () => {
    navigate("/admin/announcements");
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
            Admin Dashboard
          </p>
        </div>

        <button
          onClick={handleLogout}
          className="bg-white text-blue-700 px-4 py-2 rounded-lg font-semibold hover:bg-gray-100"
        >
          Logout
        </button>

      </header>

      {/* Main */}
      <main className="p-6">

        {/* Welcome */}
        <div className="bg-white rounded-xl shadow p-6 mb-6">

          <h2 className="text-2xl font-bold text-gray-800">
            Welcome, {admin?.full_name || "Ashok"}
          </h2>

          <p className="text-gray-500 mt-1">
            Manage your PG from this dashboard.
          </p>

        </div>

        {/* Statistics */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">

          <div className="bg-white rounded-xl shadow p-5">
            <p className="text-gray-500">
              Floors
            </p>

            <h3 className="text-3xl font-bold text-blue-600 mt-2">
              0
            </h3>
          </div>

          <div className="bg-white rounded-xl shadow p-5">
            <p className="text-gray-500">
              Rooms
            </p>

            <h3 className="text-3xl font-bold text-green-600 mt-2">
              0
            </h3>
          </div>

          <div className="bg-white rounded-xl shadow p-5">
            <p className="text-gray-500">
              Beds
            </p>

            <h3 className="text-3xl font-bold text-purple-600 mt-2">
              0
            </h3>
          </div>

          <div className="bg-white rounded-xl shadow p-5">
            <p className="text-gray-500">
              Residents
            </p>

            <h3 className="text-3xl font-bold text-orange-600 mt-2">
              0
            </h3>
          </div>

        </div>

        {/* Management Sections */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">

          {/* PG & Floors */}
          <button
            onClick={handlePgFloors}
            className="bg-white rounded-xl shadow p-6 text-left hover:shadow-lg transition"
          >
            <h3 className="text-xl font-bold">
              🏢 PG & Floors
            </h3>

            <p className="text-gray-500 mt-2">
              Manage PG details and floors.
            </p>
          </button>

          {/* Rooms & Beds */}
          <button
            onClick={handleRoomsBeds}
            className="bg-white rounded-xl shadow p-6 text-left hover:shadow-lg transition"
          >
            <h3 className="text-xl font-bold">
              🚪 Rooms & Beds
            </h3>

            <p className="text-gray-500 mt-2">
              Manage rooms and bed availability.
            </p>
          </button>

          {/* Residents */}
          <button
            onClick={handleResidents}
            className="bg-white rounded-xl shadow p-6 text-left hover:shadow-lg transition"
          >
            <h3 className="text-xl font-bold">
              👥 Residents
            </h3>

            <p className="text-gray-500 mt-2">
              Manage residents and room assignments.
            </p>
          </button>

          {/* Payments */}
          <button
            onClick={handlePayments}
            className="bg-white rounded-xl shadow p-6 text-left hover:shadow-lg transition"
          >
            <h3 className="text-xl font-bold">
              💰 Payments
            </h3>

            <p className="text-gray-500 mt-2">
              Manage monthly rent and payments.
            </p>
          </button>

          {/* Complaints */}
          <button
            onClick={handleComplaints}
            className="bg-white rounded-xl shadow p-6 text-left hover:shadow-lg transition"
          >
            <h3 className="text-xl font-bold">
              🛠️ Complaints
            </h3>

            <p className="text-gray-500 mt-2">
              View and manage resident complaints.
            </p>
          </button>

          {/* Announcements */}
          <button
            onClick={handleAnnouncements}
            className="bg-white rounded-xl shadow p-6 text-left hover:shadow-lg transition"
          >
            <h3 className="text-xl font-bold">
              📢 Announcements
            </h3>

            <p className="text-gray-500 mt-2">
              Send announcements to residents.
            </p>
          </button>

        </div>

      </main>
    </div>
  );
}

export default AdminDashboard;