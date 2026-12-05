
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

dotenv.config();

// ==========================================
// IMPORT ROUTES
// ==========================================

const authRoutes = require("./src/routes/authRoutes");
const pgRoutes = require("./src/routes/pgRoutes");

const ownerRoutes = require("./src/routes/ownerRoutes");
const ownerSetupRoutes = require("./src/routes/ownerSetupRoutes");
const ownerStructureRoutes = require("./src/routes/ownerStructureRoutes");
const ownerPgManagementRoutes = require("./src/routes/ownerPgManagementRoutes");
const ownerResidentRoutes = require("./src/routes/ownerResidentRoutes");

// PAYMENT ROUTES
const ownerPaymentRoutes = require("./src/routes/ownerPaymentRoutes");

// WORKSPACE ROUTES
const workspaceRoutes = require("./src/routes/workspaceRoutes");

// ==========================================
// CREATE EXPRESS APP
// ==========================================

const app = express();

const PORT = process.env.PORT || 5000;

// ==========================================
// SECURITY
// ==========================================

app.use(helmet());

// ==========================================
// CORS
// ==========================================

app.use(
    cors({
        origin: [
            "http://localhost:5173"
        ],
        credentials: true
    })
);

// ==========================================
// JSON BODY PARSER
// ==========================================

app.use(express.json());

// ==========================================
// RATE LIMITING
// ==========================================

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    message: {
        success: false,
        message: "Too many requests. Please try again later."
    }
});

app.use("/api/", limiter);

// ==========================================
// AUTH ROUTES
// ==========================================

app.use("/api/auth", authRoutes);

// ==========================================
// NORMAL PG ROUTES
// ==========================================

app.use("/api/pg", pgRoutes);

// ==========================================
// OWNER ROUTES
// ==========================================

app.use("/api/owner", ownerRoutes);

// ==========================================
// OWNER FIRST-TIME SETUP
// ==========================================

app.use("/api/owner/setup", ownerSetupRoutes);

// ==========================================
// OWNER STRUCTURE
// ==========================================

app.use("/api/owner/structure", ownerStructureRoutes);

// ==========================================
// OWNER PG / ROOM DETAILS
// ==========================================

app.use("/api/owner/pg", pgRoutes);

// ==========================================
// OWNER PG MANAGEMENT
// ==========================================

app.use(
    "/api/owner/pg-management",
    ownerPgManagementRoutes
);

// ==========================================
// OWNER RESIDENTS
// ==========================================

app.use(
    "/api/owner/residents",
    ownerResidentRoutes
);

// ==========================================
// OWNER PAYMENTS
// ==========================================

app.use(
    "/api/owner/payments",
    ownerPaymentRoutes
);

// ==========================================
// WORKSPACE ROUTES
// ==========================================
//
// POST   /api/workspaces
// GET    /api/workspaces/me
// GET    /api/workspaces/structure
// POST   /api/workspaces/floors
// DELETE /api/workspaces/floors/:floorId
//
// ==========================================

app.use("/api/workspaces", workspaceRoutes);

// ==========================================
// HEALTH CHECK
// ==========================================

app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        message: "PG Management System API is running",
        timestamp: new Date().toISOString()
    });
});

// ==========================================
// 404 HANDLER
// ==========================================

app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: `Route not found: ${req.method} ${req.originalUrl}`
    });
});

// ==========================================
// GLOBAL ERROR HANDLER
// ==========================================

app.use((err, req, res, next) => {
    console.error("SERVER ERROR:", err);

    res.status(500).json({
        success: false,
        message: "Internal server error"
    });
});

// ==========================================
// START SERVER
// ==========================================

app.listen(PORT, () => {
    console.log("");
    console.log("==========================================");
    console.log("       PG MANAGEMENT SYSTEM API");
    console.log("==========================================");
    console.log(`Server running on http://localhost:${PORT}`);
    console.log("");
    console.log("Auth routes:        /api/auth");
    console.log("PG routes:          /api/pg");
    console.log("Owner routes:       /api/owner");
    console.log("Setup routes:       /api/owner/setup");
    console.log("Structure routes:   /api/owner/structure");
    console.log("Owner PG routes:    /api/owner/pg");
    console.log("PG Management:      /api/owner/pg-management");
    console.log("Resident routes:    /api/owner/residents");
    console.log("Payment routes:     /api/owner/payments");
    console.log("Workspace routes:   /api/workspaces");
    console.log("Health check:       /api/health");
    console.log("==========================================");
    console.log("");
});
