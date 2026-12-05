const express = require("express");
const bcrypt = require("bcryptjs");
const supabase = require("../config/supabase");

const router = express.Router();


// ======================================================
// GET COMPLETE PG STRUCTURE
// ======================================================

router.get("/:owner_user_id", async (req, res) => {
    try {
        const { owner_user_id } = req.params;

        // Get PG
        const { data: pg, error: pgError } = await supabase
            .from("pgs")
            .select("*")
            .eq("owner_user_id", owner_user_id)
            .maybeSingle();

        if (pgError) {
            throw pgError;
        }

        if (!pg) {
            return res.status(404).json({
                success: false,
                message: "PG not found"
            });
        }

        // Get floors
        const { data: floors, error: floorError } = await supabase
            .from("floors")
            .select("*")
            .eq("pg_id", pg.id)
            .order("floor_number", { ascending: true });

        if (floorError) {
            throw floorError;
        }

        // Get rooms
        const floorIds = floors.map(floor => floor.id);

        let rooms = [];

        if (floorIds.length > 0) {
            const { data, error } = await supabase
                .from("rooms")
                .select("*")
                .in("floor_id", floorIds)
                .order("room_number", { ascending: true });

            if (error) {
                throw error;
            }

            rooms = data || [];
        }

        // Get beds
        const roomIds = rooms.map(room => room.id);

        let beds = [];

        if (roomIds.length > 0) {
            const { data, error } = await supabase
                .from("beds")
                .select("*")
                .in("room_id", roomIds)
                .order("bed_number", { ascending: true });

            if (error) {
                throw error;
            }

            beds = data || [];
        }

        // Build nested structure
        const result = floors.map(floor => {

            const floorRooms = rooms
                .filter(room => room.floor_id === floor.id)
                .map(room => {

                    const roomBeds = beds.filter(
                        bed => bed.room_id === room.id
                    );

                    return {
                        ...room,
                        beds: roomBeds
                    };
                });

            return {
                ...floor,
                rooms: floorRooms
            };
        });

        return res.json({
            success: true,
            pg: {
                id: pg.id,
                name: pg.name,
                address: pg.address,
                setup_completed: pg.setup_completed
            },
            floors: result
        });

    } catch (error) {

        console.error("GET STRUCTURE ERROR:", error);

        return res.status(500).json({
            success: false,
            message: error.message || "Failed to load PG structure"
        });
    }
});


// ======================================================
// ADD FLOOR
// ======================================================

router.post("/floor", async (req, res) => {
    try {

        const {
            owner_user_id,
            floor_number,
            floor_name
        } = req.body;

        if (!owner_user_id || !floor_number) {
            return res.status(400).json({
                success: false,
                message: "Owner ID and floor number are required"
            });
        }

        const { data: pg, error: pgError } = await supabase
            .from("pgs")
            .select("id")
            .eq("owner_user_id", owner_user_id)
            .maybeSingle();

        if (pgError) throw pgError;

        if (!pg) {
            return res.status(404).json({
                success: false,
                message: "PG not found"
            });
        }

        const { data, error } = await supabase
            .from("floors")
            .insert({
                pg_id: pg.id,
                floor_number: Number(floor_number),
                floor_name: floor_name?.trim() || `Floor ${floor_number}`
            })
            .select()
            .single();

        if (error) throw error;

        return res.status(201).json({
            success: true,
            message: "Floor added successfully",
            floor: data
        });

    } catch (error) {

        console.error("ADD FLOOR ERROR:", error);

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
});


// ======================================================
// DELETE FLOOR
// ======================================================

router.delete("/floor/:floor_id", async (req, res) => {

    try {

        const { floor_id } = req.params;

        const { data: rooms } = await supabase
            .from("rooms")
            .select("id")
            .eq("floor_id", floor_id);

        if (rooms && rooms.length > 0) {
            return res.status(400).json({
                success: false,
                message: "Delete all rooms in this floor before deleting the floor."
            });
        }

        const { error } = await supabase
            .from("floors")
            .delete()
            .eq("id", floor_id);

        if (error) throw error;

        return res.json({
            success: true,
            message: "Floor deleted successfully"
        });

    } catch (error) {

        console.error("DELETE FLOOR ERROR:", error);

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
});


// ======================================================
// ADD ROOM
// ======================================================

router.post("/room", async (req, res) => {

    try {

        const {
            floor_id,
            room_number,
            room_password,
            sharing_capacity
        } = req.body;

        if (
            !floor_id ||
            !room_number ||
            !room_password ||
            !sharing_capacity
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "Floor, room number, room password and sharing capacity are required"
            });
        }

        // Make sure floor exists
        const { data: floor, error: floorError } = await supabase
            .from("floors")
            .select("id")
            .eq("id", floor_id)
            .maybeSingle();

        if (floorError) throw floorError;

        if (!floor) {
            return res.status(404).json({
                success: false,
                message: "Floor not found"
            });
        }

        // Hash room password
        const roomPasswordHash = await bcrypt.hash(
            room_password.trim(),
            10
        );

        // Create room
        const { data: room, error: roomError } = await supabase
            .from("rooms")
            .insert({
                floor_id,
                room_number: room_number.toString().trim(),
                room_password_hash: roomPasswordHash,
                sharing_capacity: Number(sharing_capacity)
            })
            .select()
            .single();

        if (roomError) throw roomError;

        // Create beds automatically
        const beds = [];

        for (
            let i = 1;
            i <= Number(sharing_capacity);
            i++
        ) {
            beds.push({
                room_id: room.id,
                bed_number: i,
                status: "AVAILABLE"
            });
        }

        const { data: createdBeds, error: bedError } =
            await supabase
                .from("beds")
                .insert(beds)
                .select();

        if (bedError) {

            // Rollback room if beds failed
            await supabase
                .from("rooms")
                .delete()
                .eq("id", room.id);

            throw bedError;
        }

        return res.status(201).json({
            success: true,
            message: "Room added successfully",
            room: {
                ...room,
                beds: createdBeds
            }
        });

    } catch (error) {

        console.error("ADD ROOM ERROR:", error);

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
});


// ======================================================
// DELETE ROOM
// ======================================================

router.delete("/room/:room_id", async (req, res) => {

    try {

        const { room_id } = req.params;

        // Check occupied beds
        const { data: occupiedBeds, error: occupiedError } =
            await supabase
                .from("beds")
                .select("id")
                .eq("room_id", room_id)
                .eq("status", "OCCUPIED");

        if (occupiedError) throw occupiedError;

        if (occupiedBeds && occupiedBeds.length > 0) {
            return res.status(400).json({
                success: false,
                message:
                    "This room has occupied beds. Vacate/remove the residents first."
            });
        }

        // Delete beds first
        const { error: bedDeleteError } = await supabase
            .from("beds")
            .delete()
            .eq("room_id", room_id);

        if (bedDeleteError) throw bedDeleteError;

        // Delete room
        const { error: roomDeleteError } = await supabase
            .from("rooms")
            .delete()
            .eq("id", room_id);

        if (roomDeleteError) throw roomDeleteError;

        return res.json({
            success: true,
            message: "Room deleted successfully"
        });

    } catch (error) {

        console.error("DELETE ROOM ERROR:", error);

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
});


// ======================================================
// ADD BED
// ======================================================

router.post("/bed", async (req, res) => {

    try {

        const {
            room_id,
            bed_number
        } = req.body;

        if (!room_id || !bed_number) {
            return res.status(400).json({
                success: false,
                message: "Room ID and bed number are required"
            });
        }

        const { data: room, error: roomError } =
            await supabase
                .from("rooms")
                .select("id, sharing_capacity")
                .eq("id", room_id)
                .maybeSingle();

        if (roomError) throw roomError;

        if (!room) {
            return res.status(404).json({
                success: false,
                message: "Room not found"
            });
        }

        const { data: existingBed } = await supabase
            .from("beds")
            .select("id")
            .eq("room_id", room_id)
            .eq("bed_number", Number(bed_number))
            .maybeSingle();

        if (existingBed) {
            return res.status(400).json({
                success: false,
                message: "Bed number already exists in this room"
            });
        }

        const { data, error } = await supabase
            .from("beds")
            .insert({
                room_id,
                bed_number: Number(bed_number),
                status: "AVAILABLE"
            })
            .select()
            .single();

        if (error) throw error;

        return res.status(201).json({
            success: true,
            message: "Bed added successfully",
            bed: data
        });

    } catch (error) {

        console.error("ADD BED ERROR:", error);

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
});


// ======================================================
// DELETE BED
// ======================================================

router.delete("/bed/:bed_id", async (req, res) => {

    try {

        const { bed_id } = req.params;

        // IMPORTANT:
        // Occupied beds cannot be deleted while a resident
        // is still assigned.
        const { data: bed, error: bedError } =
            await supabase
                .from("beds")
                .select("id, status")
                .eq("id", bed_id)
                .maybeSingle();

        if (bedError) throw bedError;

        if (!bed) {
            return res.status(404).json({
                success: false,
                message: "Bed not found"
            });
        }

        if (bed.status === "OCCUPIED") {
            return res.status(400).json({
                success: false,
                message:
                    "Bed is occupied. Vacate/remove the resident first."
            });
        }

        const { error } = await supabase
            .from("beds")
            .delete()
            .eq("id", bed_id);

        if (error) throw error;

        return res.json({
            success: true,
            message: "Bed deleted successfully"
        });

    } catch (error) {

        console.error("DELETE BED ERROR:", error);

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// ======================================================
// STEP 4 - CONFIRM RESIDENT PAYMENT
// ======================================================

router.patch("/resident/:resident_id/payment-confirm", async (req, res) => {
    try {
        const { resident_id } = req.params;

        if (!resident_id) {
            return res.status(400).json({
                success: false,
                message: "Resident ID is required"
            });
        }

        const { data, error } = await supabase
            .from("residents")
            .update({
                payment_confirmed: true
            })
            .eq("id", resident_id)
            .select()
            .single();

        if (error) {
            throw error;
        }

        return res.json({
            success: true,
            message: "Resident payment confirmed successfully",
            resident: data
        });

    } catch (error) {

        console.error(
            "STEP 4 PAYMENT CONFIRM ERROR:",
            error
        );

        return res.status(500).json({
            success: false,
            message:
                error.message ||
                "Failed to confirm resident payment"
        });
    }
});

// ======================================================
// STEP 4 - GET RESIDENT PAYMENT DATA
// ======================================================

router.get("/resident-payment-data/:owner_user_id", async (req, res) => {
    try {
        const { owner_user_id } = req.params;

        // 1. Get PG
        const { data: pg, error: pgError } = await supabase
            .from("pgs")
            .select("id")
            .eq("owner_user_id", owner_user_id)
            .single();

        if (pgError || !pg) {
            return res.status(404).json({
                success: false,
                message: "PG not found"
            });
        }

        // 2. Get floors
        const { data: floors, error: floorsError } = await supabase
            .from("floors")
            .select("id, floor_number, floor_name")
            .eq("pg_id", pg.id)
            .order("floor_number", { ascending: true });

        if (floorsError) {
            throw floorsError;
        }

        // 3. Get rooms
        const floorIds = floors.map(floor => floor.id);

        let rooms = [];

        if (floorIds.length > 0) {
            const { data: roomData, error: roomsError } = await supabase
                .from("rooms")
                .select("id, floor_id, room_number")
                .in("floor_id", floorIds)
                .order("room_number", { ascending: true });

            if (roomsError) {
                throw roomsError;
            }

            rooms = roomData || [];
        }

        // 4. Get beds
        const roomIds = rooms.map(room => room.id);

        let beds = [];

        if (roomIds.length > 0) {
            const { data: bedData, error: bedsError } = await supabase
                .from("beds")
                .select("id, room_id, bed_number, status")
                .in("room_id", roomIds)
                .order("bed_number", { ascending: true });

            if (bedsError) {
                throw bedsError;
            }

            beds = bedData || [];
        }

        // 5. Get residents
        const { data: residents, error: residentsError } = await supabase
            .from("residents")
            .select(`
                id,
                full_name,
                phone,
                join_date,
                bed_id,
                room_id,
                payment_confirmed,
                status
            `)
            .eq("pg_id", pg.id)
            .eq("status", "ACTIVE");

        if (residentsError) {
            throw residentsError;
        }

        // 6. Create quick lookup maps
        const floorMap = {};
        floors.forEach(floor => {
            floorMap[floor.id] = floor;
        });

        const roomMap = {};
        rooms.forEach(room => {
            roomMap[room.id] = room;
        });

        const residentMap = {};
        (residents || []).forEach(resident => {
            residentMap[resident.bed_id] = resident;
        });

        // 7. Build Step 4 response
        const result = [];

        beds.forEach(bed => {
            const room = roomMap[bed.room_id];

            if (!room) return;

            const floor = floorMap[room.floor_id];

            if (!floor) return;

            const resident = residentMap[bed.id];

            result.push({
                floor_id: floor.id,
                floor_number: floor.floor_number,

                room_id: room.id,
                room_number: room.room_number,

                bed_id: bed.id,
                bed_number: bed.bed_number,
                bed_status: bed.status,

                resident_id: resident ? resident.id : null,
                resident_name: resident ? resident.full_name : null,
                phone: resident ? resident.phone : null,
                join_date: resident ? resident.join_date : null,

                payment_confirmed:
                    resident
                        ? resident.payment_confirmed
                        : false
            });
        });

        return res.json({
            success: true,
            data: result
        });

    } catch (error) {
        console.error(
            "STEP 4 PAYMENT DATA ERROR:",
            error
        );

        return res.status(500).json({
            success: false,
            message:
                error.message ||
                "Failed to load resident payment data"
        });
    }
});
module.exports = router;