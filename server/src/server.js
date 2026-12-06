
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
const workspaceRoutes = require("./src/routes/workspaceRoutes");

// ==========================================
// CREATE APP
// ==========================================

const app = express();
const PORT = process.env.PORT || 5000;

// ==========================================
// SECURITY
// ==========================================

app.use(helmet());

// ==========================================
// CORS - LOCAL + VERCEL
// ==========================================

const allowedOrigins = [
    "http://localhost:5173",
    "https://ashok-pg-management-system.vercel.app"
];

app.use(
    cors({
        origin: (origin, callback) => {
            if (
                !origin ||
                allowedOrigins.includes(origin) ||
                origin.endsWith("-uashok0424-pixels-projects.vercel.app")
            ) {
                return callback(null, true);
            }

            return callback(new Error("Not allowed by CORS"));
        },
        credentials: true
    })
);

// ==========================================
// JSON
// ==========================================

app.use(express.json());

// ==========================================
// RATE LIMIT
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
// ROUTES
// ==========================================

// Authentication
app.use("/api/auth", authRoutes);

// PG management
app.use("/api/pg", pgRoutes);

// Owner dashboard
app.use("/api/owner", ownerRoutes);

// Owner first-time setup
app.use("/api/owner/setup", ownerSetupRoutes);

// Owner floor / room / bed structure
app.use("/api/owner/structure", ownerStructureRoutes);

// Owner PG management
app.use("/api/owner/pg", ownerPgManagementRoutes);

// Workspace management
app.use("/api/workspaces", workspaceRoutes);

// ==========================================
// ROOT ROUTE
// ==========================================

app.get("/", (req, res) => {
    res.json({
        success: true,
        message: "PG Management System API is running",
        owner: "Ashok"
    });
});

// ==========================================
// HEALTH CHECK
// ==========================================

app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Server is healthy",
        status: "UP",
        timestamp: new Date().toISOString()
    });
});

// ==========================================
// 404
// ==========================================

app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: `Route not found: ${req.method} ${req.originalUrl}`
    });
});

// ==========================================
// ERROR HANDLER
// ==========================================

app.use((err, req, res, next) => {
    console.error("=================================");
    console.error("SERVER ERROR");
    console.error("=================================");
    console.error(err);

    res.status(err.status || 500).json({
        success: false,
        message: err.message || "Internal server error"
    });
});

// ==========================================
// START SERVER
// ==========================================

app.listen(PORT, () => {
    console.log("");
    console.log("=================================");
    console.log("   PG MANAGEMENT SYSTEM API");
    console.log("=================================");
    console.log(`Server running on port ${PORT}`);
    console.log("");
    console.log("Auth routes:       /api/auth");
    console.log("PG routes:         /api/pg");
    console.log("Owner routes:      /api/owner");
    console.log("Setup routes:      /api/owner/setup");
    console.log("Structure routes:  /api/owner/structure");
    console.log("PG Management:     /api/owner/pg");
    console.log("Workspace routes:  /api/workspaces");
    console.log("Health check:      /api/health");
    console.log("=================================");
    console.log("");
});
