const express = require("express");
const bcrypt = require("bcryptjs");

const router = express.Router();

const supabase = require("../config/supabase");

/*
=========================================================
HELPER: CHECK ACTIVE OWNER
=========================================================
*/
async function getActiveOwner(owner_user_id) {
  if (!owner_user_id) {
    return {
      error: {
        status: 400,
        message: "Owner user ID is required",
      },
    };
  }

  const { data: owner, error } = await supabase
    .from("users")
    .select("id, full_name, email, role, status")
    .eq("id", owner_user_id)
    .single();

  if (error || !owner) {
    return {
      error: {
        status: 404,
        message: "PG Owner not found",
      },
    };
  }

  if (owner.role !== "PG_OWNER") {
    return {
      error: {
        status: 403,
        message: "Invalid PG Owner account",
      },
    };
  }

  if (owner.status !== "ACTIVE") {
    return {
      error: {
        status: 403,
        message: "PG Owner account is not active",
      },
    };
  }

  return { owner };
}

/*
=========================================================
HELPER: GET OWNER PG
=========================================================
*/
async function getOwnerPg(owner_user_id) {
  const { data: pg, error } = await supabase
    .from("pgs")
    .select("*")
    .eq("owner_user_id", owner_user_id)
    .maybeSingle();

  if (error) {
    return {
      error: {
        status: 500,
        message: "Unable to fetch PG",
        details: error.message,
      },
    };
  }

  if (!pg) {
    return {
      error: {
        status: 404,
        message: "PG not found",
      },
    };
  }

  return { pg };
}

/*
=========================================================
GET COMPLETE PG STRUCTURE
=========================================================

GET /api/owner/pg-management/:owner_user_id
=========================================================
*/
router.get("/:owner_user_id", async (req, res) => {
  try {
    const { owner_user_id } = req.params;

    const ownerResult = await getActiveOwner(owner_user_id);

    if (ownerResult.error) {
      return res
        .status(ownerResult.error.status)
        .json({
          success: false,
          message: ownerResult.error.message,
        });
    }

    const pgResult = await getOwnerPg(owner_user_id);

    if (pgResult.error) {
      return res
        .status(pgResult.error.status)
        .json({
          success: false,
          message: pgResult.error.message,
        });
    }

    const pg = pgResult.pg;

    const { data: floors, error: floorError } =
      await supabase
        .from("floors")
        .select("*")
        .eq("pg_id", pg.id)
        .order("floor_number", {
          ascending: true,
        });

    if (floorError) {
      throw floorError;
    }

    const floorList = floors || [];

    const result = [];

    for (const floor of floorList) {
      const { data: rooms, error: roomError } =
        await supabase
          .from("rooms")
          .select(
            "id, floor_id, room_number, sharing_capacity, created_at"
          )
          .eq("floor_id", floor.id)
          .order("room_number", {
            ascending: true,
          });

      if (roomError) {
        throw roomError;
      }

      const roomList = rooms || [];

      const roomsWithBeds = [];

      for (const room of roomList) {
        const { data: beds, error: bedError } =
          await supabase
            .from("beds")
            .select(
              "id, room_id, bed_number, status, created_at"
            )
            .eq("room_id", room.id)
            .order("bed_number", {
              ascending: true,
            });

        if (bedError) {
          throw bedError;
        }

        roomsWithBeds.push({
          ...room,
          beds: beds || [],
        });
      }

      result.push({
        ...floor,
        rooms: roomsWithBeds,
      });
    }

    return res.json({
      success: true,
      pg,
      floors: result,
    });
  } catch (error) {
    console.error(
      "GET OWNER PG MANAGEMENT ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Unable to load PG structure",
      error: error.message,
    });
  }
});

/*
=========================================================
UPDATE PG DETAILS

PUT /api/owner/pg-management/:owner_user_id/pg
=========================================================
*/
router.put("/:owner_user_id/pg", async (req, res) => {
  try {
    const { owner_user_id } = req.params;

    const {
      pg_name,
      address,
    } = req.body;

    const ownerResult =
      await getActiveOwner(owner_user_id);

    if (ownerResult.error) {
      return res
        .status(ownerResult.error.status)
        .json({
          success: false,
          message: ownerResult.error.message,
        });
    }

    const pgResult =
      await getOwnerPg(owner_user_id);

    if (pgResult.error) {
      return res
        .status(pgResult.error.status)
        .json({
          success: false,
          message: pgResult.error.message,
        });
    }

    if (!pg_name || !pg_name.trim()) {
      return res.status(400).json({
        success: false,
        message: "PG name is required",
      });
    }

    const { data, error } = await supabase
      .from("pgs")
      .update({
        name: pg_name.trim(),
        address: address
          ? address.trim()
          : "",
      })
      .eq("id", pgResult.pg.id)
      .select()
      .single();

    if (error) {
      throw error;
    }

    return res.json({
      success: true,
      message: "PG details updated successfully",
      pg: data,
    });
  } catch (error) {
    console.error(
      "UPDATE PG ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Unable to update PG details",
    });
  }
});

/*
=========================================================
ADD FLOOR

POST /api/owner/pg-management/:owner_user_id/floors
=========================================================
*/
router.post(
  "/:owner_user_id/floors",
  async (req, res) => {
    try {
      const { owner_user_id } =
        req.params;

      const {
        floor_number,
        floor_name,
      } = req.body;

      const ownerResult =
        await getActiveOwner(
          owner_user_id
        );

      if (ownerResult.error) {
        return res
          .status(ownerResult.error.status)
          .json({
            success: false,
            message:
              ownerResult.error.message,
          });
      }

      const pgResult =
        await getOwnerPg(
          owner_user_id
        );

      if (pgResult.error) {
        return res
          .status(pgResult.error.status)
          .json({
            success: false,
            message:
              pgResult.error.message,
          });
      }

      const number =
        Number(floor_number);

      if (
        !Number.isInteger(number) ||
        number <= 0
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Floor number must be a positive number",
        });
      }

      const { data: existingFloor } =
        await supabase
          .from("floors")
          .select("id")
          .eq("pg_id", pgResult.pg.id)
          .eq("floor_number", number)
          .maybeSingle();

      if (existingFloor) {
        return res.status(409).json({
          success: false,
          message:
            `Floor ${number} already exists`,
        });
      }

      const { data, error } =
        await supabase
          .from("floors")
          .insert({
            pg_id: pgResult.pg.id,
            floor_number: number,
            floor_name:
              floor_name?.trim() ||
              `Floor ${number}`,
          })
          .select()
          .single();

      if (error) {
        throw error;
      }

      return res.status(201).json({
        success: true,
        message:
          "Floor added successfully",
        floor: data,
      });
    } catch (error) {
      console.error(
        "ADD FLOOR ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to add floor",
      });
    }
  }
);

/*
=========================================================
EDIT FLOOR

PUT /api/owner/pg-management/:owner_user_id/floors/:floorId
=========================================================
*/
router.put(
  "/:owner_user_id/floors/:floorId",
  async (req, res) => {
    try {
      const {
        owner_user_id,
        floorId,
      } = req.params;

      const {
        floor_number,
        floor_name,
      } = req.body;

      const ownerResult =
        await getActiveOwner(
          owner_user_id
        );

      if (ownerResult.error) {
        return res
          .status(ownerResult.error.status)
          .json({
            success: false,
            message:
              ownerResult.error.message,
          });
      }

      const pgResult =
        await getOwnerPg(
          owner_user_id
        );

      if (pgResult.error) {
        return res
          .status(pgResult.error.status)
          .json({
            success: false,
            message:
              pgResult.error.message,
          });
      }

      const number =
        Number(floor_number);

      const { data: floor } =
        await supabase
          .from("floors")
          .select("*")
          .eq("id", floorId)
          .eq("pg_id", pgResult.pg.id)
          .maybeSingle();

      if (!floor) {
        return res.status(404).json({
          success: false,
          message: "Floor not found",
        });
      }

      if (
        !Number.isInteger(number) ||
        number <= 0
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid floor number",
        });
      }

      const { data: duplicate } =
        await supabase
          .from("floors")
          .select("id")
          .eq("pg_id", pgResult.pg.id)
          .eq("floor_number", number)
          .neq("id", floorId)
          .maybeSingle();

      if (duplicate) {
        return res.status(409).json({
          success: false,
          message:
            `Floor ${number} already exists`,
        });
      }

      const { data, error } =
        await supabase
          .from("floors")
          .update({
            floor_number: number,
            floor_name:
              floor_name?.trim() ||
              `Floor ${number}`,
          })
          .eq("id", floorId)
          .select()
          .single();

      if (error) {
        throw error;
      }

      return res.json({
        success: true,
        message:
          "Floor updated successfully",
        floor: data,
      });
    } catch (error) {
      console.error(
        "EDIT FLOOR ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to update floor",
      });
    }
  }
);

/*
=========================================================
DELETE FLOOR

A floor can only be deleted when it has
NO occupied beds.

DELETE /api/owner/pg-management/:owner_user_id/floors/:floorId
=========================================================
*/
router.delete(
  "/:owner_user_id/floors/:floorId",
  async (req, res) => {
    try {
      const {
        owner_user_id,
        floorId,
      } = req.params;

      const ownerResult =
        await getActiveOwner(
          owner_user_id
        );

      if (ownerResult.error) {
        return res
          .status(ownerResult.error.status)
          .json({
            success: false,
            message:
              ownerResult.error.message,
          });
      }

      const pgResult =
        await getOwnerPg(
          owner_user_id
        );

      if (pgResult.error) {
        return res
          .status(pgResult.error.status)
          .json({
            success: false,
            message:
              pgResult.error.message,
          });
      }

      const { data: floor } =
        await supabase
          .from("floors")
          .select("id")
          .eq("id", floorId)
          .eq("pg_id", pgResult.pg.id)
          .maybeSingle();

      if (!floor) {
        return res.status(404).json({
          success: false,
          message: "Floor not found",
        });
      }

      const { data: rooms } =
        await supabase
          .from("rooms")
          .select("id")
          .eq("floor_id", floorId);

      const roomIds =
        (rooms || []).map(
          (room) => room.id
        );

      if (roomIds.length > 0) {
        const { data: occupiedBeds } =
          await supabase
            .from("beds")
            .select("id")
            .in("room_id", roomIds)
            .eq("status", "OCCUPIED");

        if (
          occupiedBeds &&
          occupiedBeds.length > 0
        ) {
          return res.status(409).json({
            success: false,
            message:
              "Cannot delete floor because it contains occupied beds.",
          });
        }
      }

      const { error } =
        await supabase
          .from("floors")
          .delete()
          .eq("id", floorId);

      if (error) {
        throw error;
      }

      return res.json({
        success: true,
        message:
          "Floor deleted successfully",
      });
    } catch (error) {
      console.error(
        "DELETE FLOOR ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to delete floor",
      });
    }
  }
);

/*
=========================================================
ADD ROOM

Automatically creates beds based on sharing_capacity.

POST /api/owner/pg-management/:owner_user_id/rooms
=========================================================
*/
router.post(
  "/:owner_user_id/rooms",
  async (req, res) => {
    try {
      const { owner_user_id } =
        req.params;

      const {
        floor_id,
        room_number,
        room_password,
        sharing_capacity,
      } = req.body;

      const ownerResult =
        await getActiveOwner(
          owner_user_id
        );

      if (ownerResult.error) {
        return res
          .status(ownerResult.error.status)
          .json({
            success: false,
            message:
              ownerResult.error.message,
          });
      }

      const pgResult =
        await getOwnerPg(
          owner_user_id
        );

      if (pgResult.error) {
        return res
          .status(pgResult.error.status)
          .json({
            success: false,
            message:
              pgResult.error.message,
          });
      }

      const capacity =
        Number(sharing_capacity);

      if (
        !Number.isInteger(capacity) ||
        capacity < 1
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Sharing capacity must be at least 1",
        });
      }

      if (
        !room_number ||
        !room_number.toString().trim()
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Room number is required",
        });
      }

      if (
        !room_password ||
        !room_password.trim()
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Room password is required",
        });
      }

      const { data: floor } =
        await supabase
          .from("floors")
          .select("id")
          .eq("id", floor_id)
          .eq("pg_id", pgResult.pg.id)
          .maybeSingle();

      if (!floor) {
        return res.status(404).json({
          success: false,
          message:
            "Floor does not belong to this PG",
        });
      }

      const { data: duplicate } =
        await supabase
          .from("rooms")
          .select("id")
          .eq("floor_id", floor_id)
          .eq(
            "room_number",
            room_number.toString().trim()
          )
          .maybeSingle();

      if (duplicate) {
        return res.status(409).json({
          success: false,
          message:
            `Room ${room_number} already exists on this floor`,
        });
      }

      const hashedPassword =
        await bcrypt.hash(
          room_password.trim(),
          10
        );

      const { data: room, error } =
        await supabase
          .from("rooms")
          .insert({
            floor_id,
            room_number:
              room_number.toString().trim(),
            room_password_hash:
              hashedPassword,
            sharing_capacity:
              capacity,
          })
          .select(
            "id, floor_id, room_number, sharing_capacity, created_at"
          )
          .single();

      if (error) {
        throw error;
      }

      const beds = [];

      for (
        let i = 1;
        i <= capacity;
        i++
      ) {
        beds.push({
          room_id: room.id,
          bed_number: i,
          status: "AVAILABLE",
        });
      }

      const {
        data: createdBeds,
        error: bedError,
      } = await supabase
        .from("beds")
        .insert(beds)
        .select();

      if (bedError) {
        // Remove room if bed creation failed
        await supabase
          .from("rooms")
          .delete()
          .eq("id", room.id);

        throw bedError;
      }

      return res.status(201).json({
        success: true,
        message:
          "Room and beds created successfully",
        room: {
          ...room,
          beds:
            createdBeds || [],
        },
      });
    } catch (error) {
      console.error(
        "ADD ROOM ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to add room",
        error: error.message,
      });
    }
  }
);

/*
=========================================================
EDIT ROOM

If capacity increases:
    create additional beds.

If capacity decreases:
    only AVAILABLE beds can be removed.

Occupied beds are NEVER automatically deleted.

PUT /api/owner/pg-management/:owner_user_id/rooms/:roomId
=========================================================
*/
router.put(
  "/:owner_user_id/rooms/:roomId",
  async (req, res) => {
    try {
      const {
        owner_user_id,
        roomId,
      } = req.params;

      const {
        room_number,
        room_password,
        sharing_capacity,
      } = req.body;

      const ownerResult =
        await getActiveOwner(
          owner_user_id
        );

      if (ownerResult.error) {
        return res
          .status(ownerResult.error.status)
          .json({
            success: false,
            message:
              ownerResult.error.message,
          });
      }

      const pgResult =
        await getOwnerPg(
          owner_user_id
        );

      if (pgResult.error) {
        return res
          .status(pgResult.error.status)
          .json({
            success: false,
            message:
              pgResult.error.message,
          });
      }

      const newCapacity =
        Number(sharing_capacity);

      if (
        !Number.isInteger(
          newCapacity
        ) ||
        newCapacity < 1
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid sharing capacity",
        });
      }

      const { data: room } =
        await supabase
          .from("rooms")
          .select(
            "id, floor_id, room_number, sharing_capacity"
          )
          .eq("id", roomId)
          .maybeSingle();

      if (!room) {
        return res.status(404).json({
          success: false,
          message:
            "Room not found",
        });
      }

      const { data: floor } =
        await supabase
          .from("floors")
          .select("id, pg_id")
          .eq("id", room.floor_id)
          .eq("pg_id", pgResult.pg.id)
          .maybeSingle();

      if (!floor) {
        return res.status(403).json({
          success: false,
          message:
            "Room does not belong to this owner's PG",
        });
      }

      const newRoomNumber =
        room_number
          ? room_number.toString().trim()
          : room.room_number;

      const { data: duplicate } =
        await supabase
          .from("rooms")
          .select("id")
          .eq("floor_id", room.floor_id)
          .eq(
            "room_number",
            newRoomNumber
          )
          .neq("id", roomId)
          .maybeSingle();

      if (duplicate) {
        return res.status(409).json({
          success: false,
          message:
            `Room ${newRoomNumber} already exists`,
        });
      }

      const { data: beds } =
        await supabase
          .from("beds")
          .select(
            "id, bed_number, status"
          )
          .eq("room_id", roomId)
          .order("bed_number", {
            ascending: true,
          });

      const currentBeds =
        beds || [];

      const currentCount =
        currentBeds.length;

      if (
        newCapacity <
        currentCount
      ) {
        const bedsToRemove =
          currentBeds
            .filter(
              (bed) =>
                bed.status ===
                "AVAILABLE"
            )
            .sort(
              (a, b) =>
                b.bed_number -
                a.bed_number
            )
            .slice(
              0,
              currentCount -
                newCapacity
            );

        if (
          bedsToRemove.length <
          currentCount -
            newCapacity
        ) {
          return res.status(409).json({
            success: false,
            message:
              "Cannot reduce sharing capacity because some beds are occupied.",
          });
        }

        const idsToDelete =
          bedsToRemove.map(
            (bed) => bed.id
          );

        if (
          idsToDelete.length > 0
        ) {
          const {
            error: deleteBedsError,
          } = await supabase
            .from("beds")
            .delete()
            .in(
              "id",
              idsToDelete
            );

          if (
            deleteBedsError
          ) {
            throw deleteBedsError;
          }
        }
      }

      const remainingCount =
        newCapacity <
        currentCount
          ? newCapacity
          : currentCount;

      if (
        newCapacity >
        currentCount
      ) {
        const bedsToCreate =
          [];

        for (
          let i =
            currentCount +
            1;
          i <= newCapacity;
          i++
        ) {
          bedsToCreate.push({
            room_id:
              roomId,
            bed_number:
              i,
            status:
              "AVAILABLE",
          });
        }

        const {
          error:
            createBedsError,
        } =
          await supabase
            .from("beds")
            .insert(
              bedsToCreate
            );

        if (
          createBedsError
        ) {
          throw createBedsError;
        }
      }

      const updateData = {
        room_number:
          newRoomNumber,
        sharing_capacity:
          newCapacity,
      };

      if (
        room_password &&
        room_password.trim()
      ) {
        updateData.room_password_hash =
          await bcrypt.hash(
            room_password.trim(),
            10
          );
      }

      const {
        data: updatedRoom,
        error: roomUpdateError,
      } =
        await supabase
          .from("rooms")
          .update(
            updateData
          )
          .eq(
            "id",
            roomId
          )
          .select(
            "id, floor_id, room_number, sharing_capacity, created_at"
          )
          .single();

      if (
        roomUpdateError
      ) {
        throw roomUpdateError;
      }

      const {
        data: updatedBeds,
      } =
        await supabase
          .from("beds")
          .select(
            "id, room_id, bed_number, status, created_at"
          )
          .eq(
            "room_id",
            roomId
          )
          .order(
            "bed_number",
            {
              ascending:
                true,
            }
          );

      return res.json({
        success: true,
        message:
          "Room updated successfully",
        room: {
          ...updatedRoom,
          beds:
            updatedBeds ||
            [],
        },
      });
    } catch (error) {
      console.error(
        "EDIT ROOM ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to update room",
        error: error.message,
      });
    }
  }
);

/*
=========================================================
DELETE ROOM

Cannot delete a room if any bed is occupied.

DELETE /api/owner/pg-management/:owner_user_id/rooms/:roomId
=========================================================
*/
router.delete(
  "/:owner_user_id/rooms/:roomId",
  async (req, res) => {
    try {
      const {
        owner_user_id,
        roomId,
      } = req.params;

      const ownerResult =
        await getActiveOwner(
          owner_user_id
        );

      if (ownerResult.error) {
        return res
          .status(ownerResult.error.status)
          .json({
            success: false,
            message:
              ownerResult.error.message,
          });
      }

      const pgResult =
        await getOwnerPg(
          owner_user_id
        );

      if (pgResult.error) {
        return res
          .status(pgResult.error.status)
          .json({
            success: false,
            message:
              pgResult.error.message,
          });
      }

      const { data: room } =
        await supabase
          .from("rooms")
          .select(
            "id, floor_id"
          )
          .eq(
            "id",
            roomId
          )
          .maybeSingle();

      if (!room) {
        return res.status(404).json({
          success: false,
          message:
            "Room not found",
        });
      }

      const { data: floor } =
        await supabase
          .from("floors")
          .select("id")
          .eq(
            "id",
            room.floor_id
          )
          .eq(
            "pg_id",
            pgResult.pg.id
          )
          .maybeSingle();

      if (!floor) {
        return res.status(403).json({
          success: false,
          message:
            "Room does not belong to this PG",
        });
      }

      const {
        data: occupiedBeds,
      } =
        await supabase
          .from("beds")
          .select("id")
          .eq(
            "room_id",
            roomId
          )
          .eq(
            "status",
            "OCCUPIED"
          );

      if (
        occupiedBeds &&
        occupiedBeds.length >
          0
      ) {
        return res.status(409).json({
          success: false,
          message:
            "Cannot delete room because it contains occupied beds.",
        });
      }

      const { error } =
        await supabase
          .from("rooms")
          .delete()
          .eq(
            "id",
            roomId
          );

      if (error) {
        throw error;
      }

      return res.json({
        success: true,
        message:
          "Room deleted successfully",
      });
    } catch (error) {
      console.error(
        "DELETE ROOM ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to delete room",
      });
    }
  }
);

/*
=========================================================
ADD BED

POST /api/owner/pg-management/:owner_user_id/rooms/:roomId/beds
=========================================================
*/
router.post(
  "/:owner_user_id/rooms/:roomId/beds",
  async (req, res) => {
    try {
      const {
        owner_user_id,
        roomId,
      } = req.params;

      const ownerResult =
        await getActiveOwner(
          owner_user_id
        );

      if (ownerResult.error) {
        return res
          .status(ownerResult.error.status)
          .json({
            success: false,
            message:
              ownerResult.error.message,
          });
      }

      const pgResult =
        await getOwnerPg(
          owner_user_id
        );

      if (pgResult.error) {
        return res
          .status(pgResult.error.status)
          .json({
            success: false,
            message:
              pgResult.error.message,
          });
      }

      const { data: room } =
        await supabase
          .from("rooms")
          .select(
            "id, floor_id, sharing_capacity"
          )
          .eq(
            "id",
            roomId
          )
          .maybeSingle();

      if (!room) {
        return res.status(404).json({
          success: false,
          message:
            "Room not found",
        });
      }

      const { data: floor } =
        await supabase
          .from("floors")
          .select("id")
          .eq(
            "id",
            room.floor_id
          )
          .eq(
            "pg_id",
            pgResult.pg.id
          )
          .maybeSingle();

      if (!floor) {
        return res.status(403).json({
          success: false,
          message:
            "Room does not belong to this PG",
        });
      }

      const { data: beds } =
        await supabase
          .from("beds")
          .select(
            "bed_number"
          )
          .eq(
            "room_id",
            roomId
          );

      const existingBeds =
        beds || [];

      const nextBedNumber =
        existingBeds.length > 0
          ? Math.max(
              ...existingBeds.map(
                (b) =>
                  Number(
                    b.bed_number
                  )
              )
            ) + 1
          : 1;

      const {
        data: newBed,
        error,
      } =
        await supabase
          .from("beds")
          .insert({
            room_id:
              roomId,
            bed_number:
              nextBedNumber,
            status:
              "AVAILABLE",
          })
          .select()
          .single();

      if (error) {
        throw error;
      }

      await supabase
        .from("rooms")
        .update({
          sharing_capacity:
            existingBeds.length +
            1,
        })
        .eq(
          "id",
          roomId
        );

      return res.status(201).json({
        success: true,
        message:
          "Bed added successfully",
        bed: newBed,
      });
    } catch (error) {
      console.error(
        "ADD BED ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to add bed",
      });
    }
  }
);

/*
=========================================================
DELETE BED

Occupied bed cannot be deleted.

DELETE /api/owner/pg-management/:owner_user_id/beds/:bedId
=========================================================
*/
router.delete(
  "/:owner_user_id/beds/:bedId",
  async (req, res) => {
    try {
      const {
        owner_user_id,
        bedId,
      } = req.params;

      const ownerResult =
        await getActiveOwner(
          owner_user_id
        );

      if (ownerResult.error) {
        return res
          .status(ownerResult.error.status)
          .json({
            success: false,
            message:
              ownerResult.error.message,
          });
      }

      const pgResult =
        await getOwnerPg(
          owner_user_id
        );

      if (pgResult.error) {
        return res
          .status(pgResult.error.status)
          .json({
            success: false,
            message:
              pgResult.error.message,
          });
      }

      const { data: bed } =
        await supabase
          .from("beds")
          .select(
            "id, room_id, bed_number, status"
          )
          .eq(
            "id",
            bedId
          )
          .maybeSingle();

      if (!bed) {
        return res.status(404).json({
          success: false,
          message:
            "Bed not found",
        });
      }

      if (
        bed.status ===
        "OCCUPIED"
      ) {
        return res.status(409).json({
          success: false,
          message:
            "Occupied bed cannot be deleted. Reassign or remove the resident first.",
        });
      }

      const { data: room } =
        await supabase
          .from("rooms")
          .select(
            "id, floor_id"
          )
          .eq(
            "id",
            bed.room_id
          )
          .maybeSingle();

      if (!room) {
        return res.status(404).json({
          success: false,
          message:
            "Room not found",
        });
      }

      const { data: floor } =
        await supabase
          .from("floors")
          .select("id")
          .eq(
            "id",
            room.floor_id
          )
          .eq(
            "pg_id",
            pgResult.pg.id
          )
          .maybeSingle();

      if (!floor) {
        return res.status(403).json({
          success: false,
          message:
            "Bed does not belong to this PG",
        });
      }

      const { error } =
        await supabase
          .from("beds")
          .delete()
          .eq(
            "id",
            bedId
          );

      if (error) {
        throw error;
      }

      const {
        count: remainingBeds,
      } =
        await supabase
          .from("beds")
          .select(
            "id",
            {
              count:
                "exact",
              head:
                true,
            }
          )
          .eq(
            "room_id",
            room.id
          );

      await supabase
        .from("rooms")
        .update({
          sharing_capacity:
            remainingBeds ||
            0,
        })
        .eq(
          "id",
          room.id
        );

      return res.json({
        success: true,
        message:
          "Bed deleted successfully",
      });
    } catch (error) {
      console.error(
        "DELETE BED ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to delete bed",
      });
    }
  }
);

module.exports = router;