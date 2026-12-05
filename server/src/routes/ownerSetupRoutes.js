const express = require("express");
const bcrypt = require("bcryptjs");

const router = express.Router();

const supabase = require("../config/supabase");

// =====================================================
// OWNER FIRST-TIME PG SETUP
// POST /api/owner/setup
// =====================================================

router.post("/", async (req, res) => {
    try {
        const {
            owner_user_id,
            pg_name,
            address,
            floors
        } = req.body;

        // =================================================
        // 1. VALIDATE BASIC DATA
        // =================================================

        if (!owner_user_id) {
            return res.status(400).json({
                success: false,
                message: "Owner user ID is required"
            });
        }

        if (!pg_name || !pg_name.trim()) {
            return res.status(400).json({
                success: false,
                message: "PG name is required"
            });
        }

        if (!address || !address.trim()) {
            return res.status(400).json({
                success: false,
                message: "PG address is required"
            });
        }

        if (!Array.isArray(floors) || floors.length === 0) {
            return res.status(400).json({
                success: false,
                message: "At least one floor is required"
            });
        }

        // =================================================
        // 2. CHECK OWNER
        // =================================================

        const {
            data: owner,
            error: ownerError
        } = await supabase
            .from("users")
            .select("id, full_name, email, role, status")
            .eq("id", owner_user_id)
            .single();

        if (ownerError || !owner) {
            console.error("OWNER LOOKUP ERROR:", ownerError);

            return res.status(404).json({
                success: false,
                message: "PG Owner not found"
            });
        }

        // =================================================
        // 3. CHECK ROLE
        // =================================================

        if (owner.role !== "PG_OWNER") {
            return res.status(403).json({
                success: false,
                message: "Invalid PG Owner account"
            });
        }

        // =================================================
        // 4. CHECK OWNER STATUS
        // =================================================

        if (owner.status !== "ACTIVE") {
            return res.status(403).json({
                success: false,
                message: "PG Owner account is not active"
            });
        }

        // =================================================
        // 5. CHECK EXISTING PG
        // =================================================

        const {
            data: existingPg,
            error: existingPgError
        } = await supabase
            .from("pgs")
            .select("*")
            .eq("owner_user_id", owner_user_id)
            .maybeSingle();

        if (existingPgError) {
            console.error("EXISTING PG ERROR:", existingPgError);

            return res.status(500).json({
                success: false,
                message: "Unable to check existing PG",
                error: existingPgError.message
            });
        }

        // =================================================
        // 6. PREVENT SECOND SETUP
        // =================================================

        if (
            existingPg &&
            existingPg.setup_completed === true
        ) {
            return res.status(409).json({
                success: false,
                message:
                    "PG setup is already completed. Use Edit PG Setup instead."
            });
        }

        // =================================================
        // 7. CREATE OR UPDATE PG
        // =================================================

        let pgId;

        if (existingPg) {
            const {
                data: updatedPg,
                error: updatePgError
            } = await supabase
                .from("pgs")
                .update({
                    name: pg_name.trim(),
                    address: address.trim(),
                    setup_completed: false
                })
                .eq("id", existingPg.id)
                .select()
                .single();

            if (updatePgError) {
                console.error("PG UPDATE ERROR:", updatePgError);

                return res.status(500).json({
                    success: false,
                    message: "Unable to update PG",
                    error: updatePgError.message
                });
            }

            pgId = updatedPg.id;

        } else {
            const {
                data: newPg,
                error: createPgError
            } = await supabase
                .from("pgs")
                .insert({
                    owner_user_id: owner_user_id,
                    name: pg_name.trim(),
                    address: address.trim(),
                    setup_completed: false
                })
                .select()
                .single();

            if (createPgError) {
                console.error("PG CREATE ERROR:", createPgError);

                return res.status(500).json({
                    success: false,
                    message: "Unable to create PG",
                    error: createPgError.message
                });
            }

            pgId = newPg.id;
        }

        // =================================================
        // 8. CREATE FLOORS
        // =================================================

        for (const floor of floors) {

            // ---------------------------------------------
            // Validate floor
            // ---------------------------------------------

            if (!floor.floor_number) {
                return res.status(400).json({
                    success: false,
                    message: "Floor number is required"
                });
            }

            if (
                !Array.isArray(floor.rooms) ||
                floor.rooms.length === 0
            ) {
                return res.status(400).json({
                    success: false,
                    message:
                        `At least one room is required for floor ${floor.floor_number}`
                });
            }

            // ---------------------------------------------
            // Check duplicate floor
            // ---------------------------------------------

            const {
                data: existingFloor,
                error: existingFloorError
            } = await supabase
                .from("floors")
                .select("id")
                .eq("pg_id", pgId)
                .eq("floor_number", floor.floor_number)
                .maybeSingle();

            if (existingFloorError) {
                console.error(
                    "EXISTING FLOOR CHECK ERROR:",
                    existingFloorError
                );

                return res.status(500).json({
                    success: false,
                    message:
                        `Unable to check floor ${floor.floor_number}`,
                    error: existingFloorError.message
                });
            }

            if (existingFloor) {
                return res.status(400).json({
                    success: false,
                    message:
                        `Floor ${floor.floor_number} already exists`
                });
            }

            // ---------------------------------------------
            // Insert floor
            // ---------------------------------------------

            const {
                data: createdFloor,
                error: floorError
            } = await supabase
                .from("floors")
                .insert({
                    pg_id: pgId,
                    floor_number: floor.floor_number,
                    floor_name:
                        floor.floor_name ||
                        `Floor ${floor.floor_number}`
                })
                .select()
                .single();

            if (floorError) {
                console.error("FLOOR CREATE ERROR:", floorError);

                return res.status(500).json({
                    success: false,
                    message:
                        `Unable to create floor ${floor.floor_number}`,
                    error: floorError.message
                });
            }

            // =================================================
            // 9. CREATE ROOMS
            // =================================================

            for (const room of floor.rooms) {

                // ---------------------------------------------
                // Validate room number
                // ---------------------------------------------

                if (
                    !room.room_number ||
                    !room.room_number.toString().trim()
                ) {
                    return res.status(400).json({
                        success: false,
                        message:
                            `Room number is required for floor ${floor.floor_number}`
                    });
                }

                // ---------------------------------------------
                // Validate room password
                // ---------------------------------------------

                if (
                    !room.room_password ||
                    !room.room_password.trim()
                ) {
                    return res.status(400).json({
                        success: false,
                        message:
                            `Room password is required for room ${room.room_number}`
                    });
                }

                // ---------------------------------------------
                // Validate sharing capacity
                // ---------------------------------------------

                if (
                    !Number.isInteger(
                        Number(room.sharing_capacity)
                    ) ||
                    Number(room.sharing_capacity) <= 0
                ) {
                    return res.status(400).json({
                        success: false,
                        message:
                            `Invalid sharing capacity for room ${room.room_number}`
                    });
                }

                // ---------------------------------------------
                // Check duplicate room
                // ---------------------------------------------

                const {
                    data: existingRoom,
                    error: existingRoomError
                } = await supabase
                    .from("rooms")
                    .select("id")
                    .eq("floor_id", createdFloor.id)
                    .eq(
                        "room_number",
                        room.room_number.toString().trim()
                    )
                    .maybeSingle();

                if (existingRoomError) {
                    console.error(
                        "EXISTING ROOM CHECK ERROR:",
                        existingRoomError
                    );

                    return res.status(500).json({
                        success: false,
                        message:
                            `Unable to check room ${room.room_number}`,
                        error: existingRoomError.message
                    });
                }

                if (existingRoom) {
                    return res.status(400).json({
                        success: false,
                        message:
                            `Room ${room.room_number} already exists`
                    });
                }

                // ---------------------------------------------
                // Hash room password
                // ---------------------------------------------

                const hashedRoomPassword =
                    await bcrypt.hash(
                        room.room_password.trim(),
                        10
                    );

                // ---------------------------------------------
                // Create room
                // IMPORTANT:
                // Database column = room_password_hash
                // ---------------------------------------------

                const {
                    data: createdRoom,
                    error: roomError
                } = await supabase
                    .from("rooms")
                    .insert({
                        floor_id: createdFloor.id,
                        room_number:
                            room.room_number.toString().trim(),

                        // FIXED COLUMN NAME
                        room_password_hash:
                            hashedRoomPassword,

                        sharing_capacity:
                            Number(room.sharing_capacity)
                    })
                    .select()
                    .single();

                if (roomError) {
                    console.error(
                        "ROOM CREATE ERROR:",
                        roomError
                    );

                    return res.status(500).json({
                        success: false,
                        message:
                            `Unable to create room ${room.room_number}`,
                        error: roomError.message
                    });
                }

                // =================================================
                // 10. CREATE BEDS AUTOMATICALLY
                // =================================================

                const beds = [];

                for (
                    let i = 1;
                    i <= Number(room.sharing_capacity);
                    i++
                ) {
                    beds.push({
                        room_id: createdRoom.id,
                        bed_number: i,
                        status: "AVAILABLE"
                    });
                }

                const {
                    error: bedsError
                } = await supabase
                    .from("beds")
                    .insert(beds);

                if (bedsError) {
                    console.error(
                        "BED CREATE ERROR:",
                        bedsError
                    );

                    return res.status(500).json({
                        success: false,
                        message:
                            `Unable to create beds for room ${room.room_number}`,
                        error: bedsError.message
                    });
                }
            }
        }

        // =================================================
        // 11. MARK SETUP AS COMPLETED
        // =================================================

        const {
            data: completedPg,
            error: completeError
        } = await supabase
            .from("pgs")
            .update({
                setup_completed: true
            })
            .eq("id", pgId)
            .select()
            .single();

        if (completeError) {
            console.error(
                "SETUP COMPLETE ERROR:",
                completeError
            );

            return res.status(500).json({
                success: false,
                message:
                    "PG created but setup could not be marked as completed",
                error: completeError.message
            });
        }

        // =================================================
        // 12. SUCCESS
        // =================================================

        return res.status(201).json({
            success: true,
            message:
                "PG setup completed successfully",

            pg: {
                id: completedPg.id,
                owner_user_id:
                    completedPg.owner_user_id,
                name: completedPg.name,
                address: completedPg.address,
                setup_completed:
                    completedPg.setup_completed
            }
        });

    } catch (error) {

        console.error(
            "PG SETUP ERROR:",
            error
        );

        return res.status(500).json({
            success: false,
            message:
                "Internal server error during PG setup",
            error: error.message
        });
    }
});

module.exports = router;