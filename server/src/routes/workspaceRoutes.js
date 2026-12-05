
const express = require("express");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const supabase = require("../config/supabase");

const router = express.Router();

// ==========================================
// HELPER FUNCTIONS
// ==========================================

function hashKey(key) {
    return crypto.createHash("sha256").update(key).digest("hex");
}

async function requireWorkspace(req, res, next) {
    try {
        const authHeader = req.headers.authorization || "";
        const key = authHeader.startsWith("Bearer ")
            ? authHeader.slice(7).trim()
            : "";

        if (!key) {
            return res.status(401).json({
                success: false,
                message: "Workspace key is required"
            });
        }

        const { data: workspace, error } = await supabase
            .from("pg_workspaces")
            .select("id, pg_id")
            .eq("workspace_key_hash", hashKey(key))
            .maybeSingle();

        if (error) throw error;

        if (!workspace || !workspace.pg_id) {
            return res.status(401).json({
                success: false,
                message: "Invalid workspace key"
            });
        }

        req.workspace = workspace;
        next();
    } catch (error) {
        console.error("WORKSPACE AUTH ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Workspace validation failed"
        });
    }
}

// ==========================================
// CREATE NEW WORKSPACE
// ==========================================

router.post("/", async (req, res) => {
    let createdPgId = null;

    try {
        const { pg_name, address } = req.body;

        if (!pg_name || !pg_name.trim()) {
            return res.status(400).json({
                success: false,
                message: "PG name is required"
            });
        }

        const workspaceKey = crypto.randomBytes(32).toString("hex");
        const workspaceKeyHash = hashKey(workspaceKey);

        const { data: pg, error: pgError } = await supabase
            .from("pgs")
            .insert({
                name: pg_name.trim(),
                address: address?.trim() || null,
                owner_user_id: null,
                setup_completed: false
            })
            .select("id, name, address")
            .single();

        if (pgError) throw pgError;

        createdPgId = pg.id;

        const { data: workspace, error: workspaceError } = await supabase
            .from("pg_workspaces")
            .insert({
                workspace_key_hash: workspaceKeyHash,
                pg_id: pg.id
            })
            .select("id, pg_id")
            .single();

        if (workspaceError) throw workspaceError;

        return res.status(201).json({
            success: true,
            message: "Workspace created successfully",
            pg,
            workspace: {
                id: workspace.id,
                key: workspaceKey
            }
        });

    } catch (error) {
        console.error("CREATE WORKSPACE ERROR:", error);

        if (createdPgId) {
            await supabase
                .from("pgs")
                .delete()
                .eq("id", createdPgId);
        }

        return res.status(500).json({
            success: false,
            message: error.message || "Could not create workspace"
        });
    }
});

// All routes below require workspace authentication
router.use(requireWorkspace);

// ==========================================
// GET CURRENT WORKSPACE
// ==========================================

router.get("/me", async (req, res) => {
    try {
        const { data: pg, error } = await supabase
            .from("pgs")
            .select("id, name, address, setup_completed")
            .eq("id", req.workspace.pg_id)
            .single();

        if (error) throw error;

        return res.json({
            success: true,
            pg
        });
    } catch (error) {
        console.error("GET WORKSPACE ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Could not load workspace"
        });
    }
});

// ==========================================
// GET FLOORS, ROOMS AND BEDS
// ==========================================

router.get("/structure", async (req, res) => {
    try {
        const pgId = req.workspace.pg_id;

        const { data: floors, error: floorError } = await supabase
            .from("floors")
            .select("*")
            .eq("pg_id", pgId)
            .order("floor_number", { ascending: true });

        if (floorError) throw floorError;

        const floorIds = (floors || []).map(floor => floor.id);
        let rooms = [];
        let beds = [];

        if (floorIds.length > 0) {
            const { data, error } = await supabase
                .from("rooms")
                .select("id, floor_id, room_number, sharing_capacity, created_at")
                .in("floor_id", floorIds)
                .order("room_number", { ascending: true });

            if (error) throw error;
            rooms = data || [];
        }

        const roomIds = rooms.map(room => room.id);

        if (roomIds.length > 0) {
            const { data, error } = await supabase
                .from("beds")
                .select("*")
                .in("room_id", roomIds)
                .order("bed_number", { ascending: true });

            if (error) throw error;
            beds = data || [];
        }

        const result = (floors || []).map(floor => ({
            ...floor,
            rooms: rooms
                .filter(room => room.floor_id === floor.id)
                .map(room => ({
                    ...room,
                    beds: beds.filter(bed => bed.room_id === room.id)
                }))
        }));

        return res.json({
            success: true,
            floors: result
        });

    } catch (error) {
        console.error("GET STRUCTURE ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Could not load PG structure"
        });
    }
});

// ==========================================
// ADD FLOOR
// ==========================================

router.post("/floors", async (req, res) => {
    try {
        const floorNumber = Number(req.body.floor_number);
        const floorName = req.body.floor_name?.trim();

        if (!Number.isInteger(floorNumber) || !floorName) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid floor number and floor name"
            });
        }

        const { data: existing, error: checkError } = await supabase
            .from("floors")
            .select("id")
            .eq("pg_id", req.workspace.pg_id)
            .eq("floor_number", floorNumber)
            .maybeSingle();

        if (checkError) throw checkError;

        if (existing) {
            return res.status(409).json({
                success: false,
                message: "This floor number already exists"
            });
        }

        const { data: floor, error } = await supabase
            .from("floors")
            .insert({
                pg_id: req.workspace.pg_id,
                floor_number: floorNumber,
                floor_name: floorName
            })
            .select()
            .single();

        if (error) throw error;

        return res.status(201).json({
            success: true,
            message: "Floor added successfully",
            floor
        });

    } catch (error) {
        console.error("ADD FLOOR ERROR:", error);
        return res.status(500).json({
            success: false,
            message: error.message || "Could not add floor"
        });
    }
});

// ==========================================
// DELETE FLOOR
// ==========================================

router.delete("/floors/:floorId", async (req, res) => {
    try {
        const { floorId } = req.params;

        const { data: floor, error: floorError } = await supabase
            .from("floors")
            .select("id")
            .eq("id", floorId)
            .eq("pg_id", req.workspace.pg_id)
            .maybeSingle();

        if (floorError) throw floorError;

        if (!floor) {
            return res.status(404).json({
                success: false,
                message: "Floor not found in this workspace"
            });
        }

        const { data: rooms, error: roomsError } = await supabase
            .from("rooms")
            .select("id")
            .eq("floor_id", floorId);

        if (roomsError) throw roomsError;

        if (rooms && rooms.length > 0) {
            return res.status(409).json({
                success: false,
                message: "Delete all rooms on this floor before deleting it"
            });
        }

        const { error: deleteError } = await supabase
            .from("floors")
            .delete()
            .eq("id", floorId)
            .eq("pg_id", req.workspace.pg_id);

        if (deleteError) throw deleteError;

        return res.json({
            success: true,
            message: "Floor deleted successfully"
        });

    } catch (error) {
        console.error("DELETE FLOOR ERROR:", error);
        return res.status(500).json({
            success: false,
            message: error.message || "Could not delete floor"
        });
    }
});

// ==========================================
// ADD ROOM + AUTOMATIC BED CREATION
// ==========================================

router.post("/rooms", async (req, res) => {
    let createdRoomId = null;

    try {
        const {
            floor_id,
            room_number,
            room_password,
            sharing_capacity
        } = req.body;

        const roomNumber = room_number?.toString().trim();
        const capacity = Number(sharing_capacity);

        if (!floor_id || !roomNumber || !room_password?.trim()) {
            return res.status(400).json({
                success: false,
                message: "Floor, room number and room password are required"
            });
        }

        if (!Number.isInteger(capacity) || capacity < 1 || capacity > 8) {
            return res.status(400).json({
                success: false,
                message: "Sharing capacity must be between 1 and 8"
            });
        }

        // Verify floor belongs to this workspace
        const { data: floor, error: floorError } = await supabase
            .from("floors")
            .select("id")
            .eq("id", floor_id)
            .eq("pg_id", req.workspace.pg_id)
            .maybeSingle();

        if (floorError) throw floorError;

        if (!floor) {
            return res.status(404).json({
                success: false,
                message: "Floor not found in this workspace"
            });
        }

        // Prevent duplicate room numbers
        const { data: existingRoom, error: checkError } = await supabase
            .from("rooms")
            .select("id")
            .eq("floor_id", floor_id)
            .eq("room_number", roomNumber)
            .maybeSingle();

        if (checkError) throw checkError;

        if (existingRoom) {
            return res.status(409).json({
                success: false,
                message: `Room ${roomNumber} already exists on this floor`
            });
        }

        // Securely hash room password
        const hashedPassword = await bcrypt.hash(room_password.trim(), 10);

        // Insert room
        const { data: room, error: roomError } = await supabase
            .from("rooms")
            .insert({
                floor_id,
                room_number: roomNumber,
                room_password_hash: hashedPassword,
                sharing_capacity: capacity
            })
            .select("id, floor_id, room_number, sharing_capacity, created_at")
            .single();

        if (roomError) throw roomError;

        createdRoomId = room.id;

        // Generate beds automatically
        const beds = Array.from({ length: capacity }, (_, index) => ({
            room_id: room.id,
            bed_number: index + 1,
            status: "AVAILABLE"
        }));

        const { data: createdBeds, error: bedError } = await supabase
            .from("beds")
            .insert(beds)
            .select();

        if (bedError) throw bedError;

        return res.status(201).json({
            success: true,
            message: "Room and beds created successfully",
            room: {
                ...room,
                beds: createdBeds || []
            }
        });

    } catch (error) {
        console.error("ADD WORKSPACE ROOM ERROR:", error);

        // Roll back only the room created by this request
        if (createdRoomId) {
            await supabase
                .from("rooms")
                .delete()
                .eq("id", createdRoomId);
        }

        return res.status(500).json({
            success: false,
            message: error.message || "Could not create room"
        });
    }
});

// =====================================================
// RESIDENT + PAYMENT WORKSPACE ROUTES
// Add above: module.exports = router
// =====================================================

async function getWorkspaceRoom(roomId, pgId) {
    const { data: floors, error: floorError } = await supabase
        .from("floors")
        .select("id")
        .eq("pg_id", pgId);

    if (floorError) throw floorError;

    const floorIds = (floors || []).map(f => f.id);

    if (!floorIds.length) return null;

    const { data: room, error } = await supabase
        .from("rooms")
        .select("*")
        .eq("id", roomId)
        .in("floor_id", floorIds)
        .maybeSingle();

    if (error) throw error;
    return room;
}

async function getWorkspaceResident(residentId, pgId) {
    const { data, error } = await supabase
        .from("residents")
        .select("*")
        .eq("id", residentId)
        .eq("pg_id", pgId)
        .maybeSingle();

    if (error) throw error;
    return data;
}

// GET ROOM DETAILS WITH RESIDENTS AND PAYMENTS
router.get("/rooms/:roomId", async (req, res) => {
    try {
        const room = await getWorkspaceRoom(
            req.params.roomId,
            req.workspace.pg_id
        );

        if (!room) {
            return res.status(404).json({
                success: false,
                message: "Room not found in this workspace"
            });
        }

        const { data: beds, error: bedError } = await supabase
            .from("beds")
            .select("*")
            .eq("room_id", room.id)
            .order("bed_number");

        if (bedError) throw bedError;

        const { data: residents, error: residentError } = await supabase
            .from("residents")
            .select("*")
            .eq("room_id", room.id)
            .eq("pg_id", req.workspace.pg_id)
            .eq("status", "ACTIVE");

        if (residentError) throw residentError;

        const residentIds = (residents || []).map(r => r.id);
        let payments = [];

        if (residentIds.length) {
            const { data, error } = await supabase
                .from("resident_payments")
                .select("*")
                .in("resident_id", residentIds)
                .order("payment_month", { ascending: false });

            if (error) throw error;
            payments = data || [];
        }

        const bedsWithResidents = (beds || []).map(bed => ({
            ...bed,
            resident: (residents || []).find(
                resident => resident.bed_id === bed.id
            ) || null
        }));

        return res.json({
            success: true,
            room,
            beds: bedsWithResidents,
            residents: residents || [],
            payments
        });

    } catch (error) {
        console.error("GET WORKSPACE ROOM ERROR:", error);
        return res.status(500).json({
            success: false,
            message: error.message || "Could not load room details"
        });
    }
});

// ASSIGN RESIDENT TO A BED
router.post("/residents", async (req, res) => {
    let insertedResidentId = null;

    try {
        const {
            bed_id,
            full_name,
            phone,
            joining_date,
            monthly_rent
        } = req.body;

        const name = full_name?.trim();
        const rent = Number(monthly_rent);

        if (!bed_id || !name || !joining_date) {
            return res.status(400).json({
                success: false,
                message: "Bed, resident name and joining date are required"
            });
        }

        if (!Number.isFinite(rent) || rent < 0) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid monthly rent"
            });
        }

        const { data: bed, error: bedError } = await supabase
            .from("beds")
            .select("id, room_id, status")
            .eq("id", bed_id)
            .maybeSingle();

        if (bedError) throw bedError;

        if (!bed) {
            return res.status(404).json({
                success: false,
                message: "Bed not found"
            });
        }

        const room = await getWorkspaceRoom(
            bed.room_id,
            req.workspace.pg_id
        );

        if (!room) {
            return res.status(403).json({
                success: false,
                message: "This bed does not belong to your workspace"
            });
        }

        if (bed.status !== "AVAILABLE") {
            return res.status(409).json({
                success: false,
                message: "This bed is not available"
            });
        }

        const { data: existing, error: existingError } = await supabase
            .from("residents")
            .select("id")
            .eq("bed_id", bed_id)
            .eq("status", "ACTIVE")
            .maybeSingle();

        if (existingError) throw existingError;

        if (existing) {
            return res.status(409).json({
                success: false,
                message: "An active resident is already assigned to this bed"
            });
        }

        const { data: resident, error: insertError } = await supabase
            .from("residents")
            .insert({
                bed_id,
                room_id: room.id,
                pg_id: req.workspace.pg_id,
                full_name: name,
                phone: phone?.trim() || null,
                joining_date,
                join_date: joining_date,
                monthly_rent: rent,
                status: "ACTIVE",
                payment_confirmed: false,
                owner_user_id: null,
                user_id: null
            })
            .select()
            .single();

        if (insertError) throw insertError;

        insertedResidentId = resident.id;

        const { error: updateBedError } = await supabase
            .from("beds")
            .update({ status: "OCCUPIED" })
            .eq("id", bed_id)
            .eq("room_id", room.id);

        if (updateBedError) throw updateBedError;

        return res.status(201).json({
            success: true,
            message: "Resident assigned successfully",
            resident
        });

    } catch (error) {
        console.error("ASSIGN WORKSPACE RESIDENT ERROR:", error);

        // Roll back only this request's resident if bed update failed.
        if (insertedResidentId) {
            await supabase
                .from("residents")
                .delete()
                .eq("id", insertedResidentId)
                .eq("pg_id", req.workspace.pg_id);
        }

        return res.status(500).json({
            success: false,
            message: error.message || "Could not assign resident"
        });
    }
});

// EDIT RESIDENT
router.put("/residents/:residentId", async (req, res) => {
    try {
        const resident = await getWorkspaceResident(
            req.params.residentId,
            req.workspace.pg_id
        );

        if (!resident || resident.status !== "ACTIVE") {
            return res.status(404).json({
                success: false,
                message: "Active resident not found"
            });
        }

        const {
            full_name,
            phone,
            joining_date,
            monthly_rent
        } = req.body;

        const updates = {};

        if (full_name !== undefined) {
            if (!full_name.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "Resident name cannot be empty"
                });
            }
            updates.full_name = full_name.trim();
        }

        if (phone !== undefined) {
            updates.phone = phone.trim() || null;
        }

        if (joining_date !== undefined) {
            updates.joining_date = joining_date;
            updates.join_date = joining_date;
        }

        if (monthly_rent !== undefined) {
            const rent = Number(monthly_rent);

            if (!Number.isFinite(rent) || rent < 0) {
                return res.status(400).json({
                    success: false,
                    message: "Enter a valid monthly rent"
                });
            }

            updates.monthly_rent = rent;
        }

        updates.updated_at = new Date().toISOString();

        const { data, error } = await supabase
            .from("residents")
            .update(updates)
            .eq("id", resident.id)
            .eq("pg_id", req.workspace.pg_id)
            .select()
            .single();

        if (error) throw error;

        return res.json({
            success: true,
            message: "Resident updated successfully",
            resident: data
        });

    } catch (error) {
        console.error("UPDATE WORKSPACE RESIDENT ERROR:", error);
        return res.status(500).json({
            success: false,
            message: error.message || "Could not update resident"
        });
    }
});

// REMOVE RESIDENT AND RELEASE BED
router.delete("/residents/:residentId", async (req, res) => {
    try {
        const resident = await getWorkspaceResident(
            req.params.residentId,
            req.workspace.pg_id
        );

        if (!resident || resident.status !== "ACTIVE") {
            return res.status(404).json({
                success: false,
                message: "Active resident not found"
            });
        }

        // Keep the resident and payment history.
        // Setting bed_id to null permits safe bed reassignment.
        const { error: residentError } = await supabase
            .from("residents")
            .update({
                status: "REMOVED",
                leaving_date: new Date().toISOString().slice(0, 10),
                bed_id: null,
                updated_at: new Date().toISOString()
            })
            .eq("id", resident.id)
            .eq("pg_id", req.workspace.pg_id);

        if (residentError) throw residentError;

        if (resident.bed_id) {
            const { error: bedError } = await supabase
                .from("beds")
                .update({ status: "AVAILABLE" })
                .eq("id", resident.bed_id)
                .eq("room_id", resident.room_id);

            if (bedError) {
                console.error("BED RELEASE ERROR:", bedError);
                return res.status(500).json({
                    success: false,
                    message: "Resident was removed, but the bed status could not be updated. Refresh and check the bed."
                });
            }
        }

        return res.json({
            success: true,
            message: "Resident removed and bed released successfully"
        });

    } catch (error) {
        console.error("REMOVE WORKSPACE RESIDENT ERROR:", error);
        return res.status(500).json({
            success: false,
            message: error.message || "Could not remove resident"
        });
    }
});

// CREATE OR GET CURRENT MONTH PAYMENT
router.post("/payments/ensure", async (req, res) => {
    try {
        const { resident_id } = req.body;

        if (!resident_id) {
            return res.status(400).json({
                success: false,
                message: "Resident ID is required"
            });
        }

        const resident = await getWorkspaceResident(
            resident_id,
            req.workspace.pg_id
        );

        if (!resident || resident.status !== "ACTIVE") {
            return res.status(404).json({
                success: false,
                message: "Active resident not found"
            });
        }

        const today = new Date();
        const paymentMonth =
            `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-01`;

        const joiningDay = resident.joining_date
            ? Number(resident.joining_date.slice(8, 10))
            : today.getDate();

        const lastDay = new Date(
            today.getFullYear(),
            today.getMonth() + 1,
            0
        ).getDate();

        const dueDate =
            `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(Math.min(joiningDay, lastDay)).padStart(2, "0")}`;

        const { data: existing, error: findError } = await supabase
            .from("resident_payments")
            .select("*")
            .eq("resident_id", resident.id)
            .eq("payment_month", paymentMonth)
            .maybeSingle();

        if (findError) throw findError;

        if (existing) {
            return res.json({
                success: true,
                payment: existing
            });
        }

        const { data: payment, error: insertError } = await supabase
            .from("resident_payments")
            .insert({
                resident_id: resident.id,
                amount: resident.monthly_rent,
                payment_month: paymentMonth,
                due_date: dueDate,
                status: "PENDING"
            })
            .select()
            .single();

        if (insertError) throw insertError;

        return res.status(201).json({
            success: true,
            message: "Payment record created",
            payment
        });

    } catch (error) {
        console.error("ENSURE WORKSPACE PAYMENT ERROR:", error);

        return res.status(500).json({
            success: false,
            message: error.message || "Could not create payment"
        });
    }
});

// COMPLETE OR REJECT PAYMENT
async function updateWorkspacePayment(req, res, newStatus) {
    try {
        const { data: payment, error: paymentError } = await supabase
            .from("resident_payments")
            .select("*")
            .eq("id", req.params.paymentId)
            .maybeSingle();

        if (paymentError) throw paymentError;

        if (!payment) {
            return res.status(404).json({
                success: false,
                message: "Payment not found"
            });
        }

        const resident = await getWorkspaceResident(
            payment.resident_id,
            req.workspace.pg_id
        );

        if (!resident) {
            return res.status(403).json({
                success: false,
                message: "Payment does not belong to this workspace"
            });
        }

        const now = new Date().toISOString();

        const changes = {
            status: newStatus,
            marked_by: null
        };

        if (newStatus === "COMPLETED") {
            changes.paid_at = now;
            changes.completed_at = now;
            changes.rejected_at = null;
        } else {
            changes.rejected_at = now;
            changes.completed_at = null;
        }

        const { data, error } = await supabase
            .from("resident_payments")
            .update(changes)
            .eq("id", payment.id)
            .select()
            .single();

        if (error) throw error;

        return res.json({
            success: true,
            message: `Payment marked ${newStatus}`,
            payment: data
        });

    } catch (error) {
        console.error("UPDATE WORKSPACE PAYMENT ERROR:", error);
        return res.status(500).json({
            success: false,
            message: error.message || "Could not update payment"
        });
    }
}

router.post("/payments/:paymentId/complete", (req, res) =>
    updateWorkspacePayment(req, res, "COMPLETED")
);

router.post("/payments/:paymentId/reject", (req, res) =>
    updateWorkspacePayment(req, res, "REJECTED")
);

module.exports = router;
