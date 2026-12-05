
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import OwnerDashboard from "./pages/OwnerDashboard";
import PGSteps from "./pages/PGSteps";
import WorkspaceFloors from "./pages/WorkspaceFloors";

import OwnerRooms from "./pages/OwnerRooms";
import OwnerRoomDetails from "./pages/OwnerRoomDetails";
import OwnerBeds from "./pages/OwnerBeds";
import OwnerResidents from "./pages/OwnerResidents";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={<Navigate to="/owner/dashboard" replace />}
        />

        <Route
          path="/owner/login"
          element={<Navigate to="/owner/dashboard" replace />}
        />

        <Route
          path="/owner/register"
          element={<Navigate to="/owner/dashboard" replace />}
        />

        <Route
          path="/owner/dashboard"
          element={<OwnerDashboard />}
        />

        <Route
          path="/owner/create-pg"
          element={<PGSteps />}
        />

        {/* Workspace-based Floor Management */}
        <Route
          path="/owner/floors"
          element={<WorkspaceFloors />}
        />

        {/* Existing management pages */}
        <Route path="/owner/setup" element={<WorkspaceFloors />} />
        <Route path="/owner/rooms" element={<OwnerRooms />} />
        <Route
          path="/owner/rooms/:roomId"
          element={<OwnerRoomDetails />}
        />
        <Route path="/owner/beds" element={<OwnerBeds />} />
        <Route path="/owner/residents" element={<OwnerResidents />} />

        <Route
          path="*"
          element={<Navigate to="/owner/dashboard" replace />}
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
