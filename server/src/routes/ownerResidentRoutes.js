const express = require("express");
const bcrypt = require("bcryptjs");
const supabase = require("../config/supabase");

const router = express.Router();

/*
=====================================================
HELPERS
=====================================================
*/

async function getActiveOwner(owner_user_id) {
    const { data, error } = await supabase
        .from("users")
        .select("id, full_name, email, role, status")
        .eq("id", owner_user_id)
        .eq("role", "PG_OWNER")
        .eq("status", "ACTIVE")
        .maybeSingle();

    if (error) {
        return {
            error: {
                status: 500,
                message: error.message
            }
        };
    }

    if (!data) {
        return {
            error: {
                status: 404,
                message: "Active PG owner not found"
            }
        };
    }

    return { data };
}

async function getOwnerPg(owner_user_id) {
    const { data, error } = await supabase
        .from("pgs")
        .select("*")
        .eq("owner_user_id", owner_user_id)
        .maybeSingle();

    if (error) {
        return {
            error: {
                status: 500,
                message: error.message
            }
        };
    }

    if (!data) {
        return {
            error: {
                status: 404,
                message: "PG not found for this owner"
            }
        };
    }

    return { data };
}

/*
=====================================================
ADD RESIDENT
POST /api/owner/residents/add
=====================================================
*/

router.post("/add", async (req, res) => {
    try {
        const {
            owner_user_id,
            bed_id,
            full_name,
            phone,
            joining_date,
            monthly_rent
        } = req.body;

        if (
            !owner_user_id ||
            !bed_id ||
            !full_name ||
            !joining_date ||
            monthly_rent === undefined ||
            monthly_rent === ""
        ) {
            return res.status(400).json({
                success: false,
                message: "Required resident details are missing"
            });
        }

        const ownerResult = await getActiveOwner(owner_user_id);

        if (ownerResult.error) {
            return res.status(ownerResult.error.status).json({
                success: false,
                message: ownerResult.error.message
            });
        }

        const pgResult = await getOwnerPg(owner_user_id);

        if (pgResult.error) {
            return res.status(pgResult.error.status).json({
                success: false,
                message: pgResult.error.message
            });
        }

        const pg = pgResult.data;

        /*
        Get bed and make sure it belongs
        to this owner's PG.
        */
        const { data: bed, error: bedError } = await supabase
            .from("beds")
            .select(`
                id,
                room_id,
                status,
                rooms (
                    id,
                    floor_id,
                    floors (
                        id,
                        pg_id
                    )
                )
            `)
            .eq("id", bed_id)
            .maybeSingle();

        if (bedError) {
            return res.status(500).json({
                success: false,
                message: bedError.message
            });
        }

        if (!bed) {
            return res.status(404).json({
                success: false,
                message: "Bed not found"
            });
        }

        if (bed.rooms?.floors?.pg_id !== pg.id) {
            return res.status(403).json({
                success: false,
                message: "This bed does not belong to your PG"
            });
        }

        if (bed.status === "OCCUPIED") {
            return res.status(400).json({
                success: false,
                message: "This bed is already occupied"
            });
        }

        const rent = Number(monthly_rent);

        if (!Number.isFinite(rent) || rent < 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid monthly rent"
            });
        }

        /*
        Insert resident.
        Actual DB column is join_date.
        */
        const { data: resident, error: residentError } =
            await supabase
                .from("residents")
                .insert({
                    user_id: null,
                    pg_id: pg.id,
                    room_id: bed.room_id,
                    bed_id: bed.id,
                    full_name: full_name.trim(),
                    phone: phone ? phone.trim() : null,
                    join_date: joining_date,
                    monthly_rent: rent,
                    status: "ACTIVE"
                })
                .select()
                .single();

        if (residentError) {
            return res.status(500).json({
                success: false,
                message: residentError.message
            });
        }

        /*
        Mark bed occupied.
        */
        const { error: updateBedError } = await supabase
            .from("beds")
            .update({
                status: "OCCUPIED"
            })
            .eq("id", bed.id);

        if (updateBedError) {
            /*
            Roll back resident if bed update fails.
            */
            await supabase
                .from("residents")
                .delete()
                .eq("id", resident.id);

            return res.status(500).json({
                success: false,
                message: updateBedError.message
            });
        }

        return res.status(201).json({
            success: true,
            message: "Resident assigned successfully",
            resident
        });

    } catch (error) {
        console.error("ADD RESIDENT ERROR:", error);

        return res.status(500).json({
            success: false,
            message: error.message || "Failed to assign resident"
        });
    }
});

/*
=====================================================
UPDATE RESIDENT
PUT /api/owner/residents/:resident_id
=====================================================
*/

router.put("/:resident_id", async (req, res) => {
    try {
        const { resident_id } = req.params;

        const {
            owner_user_id,
            full_name,
            phone,
            joining_date,
            monthly_rent
        } = req.body;

        if (!owner_user_id) {
            return res.status(400).json({
                success: false,
                message: "Owner user ID is required"
            });
        }

        const ownerResult = await getActiveOwner(owner_user_id);

        if (ownerResult.error) {
            return res.status(ownerResult.error.status).json({
                success: false,
                message: ownerResult.error.message
            });
        }

        const pgResult = await getOwnerPg(owner_user_id);

        if (pgResult.error) {
            return res.status(pgResult.error.status).json({
                success: false,
                message: pgResult.error.message
            });
        }

        const pg = pgResult.data;

        const { data: existingResident, error: residentError } =
            await supabase
                .from("residents")
                .select("*")
                .eq("id", resident_id)
                .eq("pg_id", pg.id)
                .maybeSingle();

        if (residentError) {
            return res.status(500).json({
                success: false,
                message: residentError.message
            });
        }

        if (!existingResident) {
            return res.status(404).json({
                success: false,
                message: "Resident not found"
            });
        }

        const updateData = {};

        if (full_name !== undefined) {
            updateData.full_name = full_name.trim();
        }

        if (phone !== undefined) {
            updateData.phone = phone.trim();
        }

        if (joining_date !== undefined) {
            updateData.join_date = joining_date;
        }

        if (monthly_rent !== undefined) {
            const rent = Number(monthly_rent);

            if (!Number.isFinite(rent) || rent < 0) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid monthly rent"
                });
            }

            updateData.monthly_rent = rent;
        }

        const { data: updatedResident, error: updateError } =
            await supabase
                .from("residents")
                .update(updateData)
                .eq("id", resident_id)
                .select()
                .single();

        if (updateError) {
            return res.status(500).json({
                success: false,
                message: updateError.message
            });
        }

        return res.json({
            success: true,
            message: "Resident updated successfully",
            resident: updatedResident
        });

    } catch (error) {
        console.error("UPDATE RESIDENT ERROR:", error);

        return res.status(500).json({
            success: false,
            message: error.message || "Failed to update resident"
        });
    }
});

/*
=====================================================
REMOVE RESIDENT
DELETE /api/owner/residents/:resident_id
=====================================================
*/

router.delete("/:resident_id", async (req, res) => {
    try {
        const { resident_id } = req.params;
        const { owner_user_id } = req.body;

        if (!owner_user_id) {
            return res.status(400).json({
                success: false,
                message: "Owner user ID is required"
            });
        }

        const ownerResult = await getActiveOwner(owner_user_id);

        if (ownerResult.error) {
            return res.status(ownerResult.error.status).json({
                success: false,
                message: ownerResult.error.message
            });
        }

        const pgResult = await getOwnerPg(owner_user_id);

        if (pgResult.error) {
            return res.status(pgResult.error.status).json({
                success: false,
                message: pgResult.error.message
            });
        }

        const pg = pgResult.data;

        const { data: resident, error: residentError } =
            await supabase
                .from("residents")
                .select("id, bed_id, pg_id")
                .eq("id", resident_id)
                .eq("pg_id", pg.id)
                .maybeSingle();

        if (residentError) {
            return res.status(500).json({
                success: false,
                message: residentError.message
            });
        }

        if (!resident) {
            return res.status(404).json({
                success: false,
                message: "Resident not found"
            });
        }

        /*
        Mark resident removed.
        */
        const { error: removeError } = await supabase
            .from("residents")
            .update({
                status: "REMOVED",
                leaving_date: new Date().toISOString().split("T")[0]
            })
            .eq("id", resident_id);

        if (removeError) {
            return res.status(500).json({
                success: false,
                message: removeError.message
            });
        }

        /*
        Make bed available again.
        */
        if (resident.bed_id) {
            await supabase
                .from("beds")
                .update({
                    status: "AVAILABLE"
                })
                .eq("id", resident.bed_id);
        }

        return res.json({
            success: true,
            message: "Resident removed successfully"
        });

    } catch (error) {
        console.error("REMOVE RESIDENT ERROR:", error);

        return res.status(500).json({
            success: false,
            message: error.message || "Failed to remove resident"
        });
    }
});

/*
=====================================================
CONFIRM MONTHLY PAYMENT
POST /api/owner/residents/payment/complete
=====================================================
*/

router.post("/payment/complete", async (req, res) => {
    try {
        const {
            owner_user_id,
            resident_id,
            due_date,
            amount
        } = req.body;

        if (!owner_user_id || !resident_id || !due_date) {
            return res.status(400).json({
                success: false,
                message: "Owner, resident and due date are required"
            });
        }

        const ownerResult = await getActiveOwner(owner_user_id);

        if (ownerResult.error) {
            return res.status(ownerResult.error.status).json({
                success: false,
                message: ownerResult.error.message
            });
        }

        const pgResult = await getOwnerPg(owner_user_id);

        if (pgResult.error) {
            return res.status(pgResult.error.status).json({
                success: false,
                message: pgResult.error.message
            });
        }

        const pg = pgResult.data;

        const { data: resident, error: residentError } =
            await supabase
                .from("residents")
                .select("id, pg_id, monthly_rent, status")
                .eq("id", resident_id)
                .eq("pg_id", pg.id)
                .maybeSingle();

        if (residentError) {
            return res.status(500).json({
                success: false,
                message: residentError.message
            });
        }

        if (!resident) {
            return res.status(404).json({
                success: false,
                message: "Resident not found"
            });
        }

        const paymentAmount =
            amount !== undefined
                ? Number(amount)
                : Number(resident.monthly_rent || 0);

        /*
        First try to find an existing payment cycle.
        */
        const { data: existingPayment, error: findError } =
            await supabase
                .from("resident_payments")
                .select("*")
                .eq("resident_id", resident_id)
                .eq("due_date", due_date)
                .maybeSingle();

        if (findError) {
            return res.status(500).json({
                success: false,
                message: findError.message
            });
        }

        let payment;

        if (existingPayment) {
            const { data, error } =
                await supabase
                    .from("resident_payments")
                    .update({
                        amount: paymentAmount,
                        status: "COMPLETED",
                        paid_at: new Date().toISOString(),
                        completed_at: new Date().toISOString(),
                        rejected_at: null
                    })
                    .eq("id", existingPayment.id)
                    .select()
                    .single();

            if (error) {
                return res.status(500).json({
                    success: false,
                    message: error.message
                });
            }

            payment = data;

        } else {
            const { data, error } =
                await supabase
                    .from("resident_payments")
                    .insert({
                        resident_id,
                        amount: paymentAmount,
                        due_date,
                        payment_month: due_date.substring(0, 7),
                        status: "COMPLETED",
                        paid_at: new Date().toISOString(),
                        completed_at: new Date().toISOString(),
                        rejected_at: null
                    })
                    .select()
                    .single();

            if (error) {
                return res.status(500).json({
                    success: false,
                    message: error.message
                });
            }

            payment = data;
        }

        return res.json({
            success: true,
            message: "Payment marked as completed",
            payment
        });

    } catch (error) {
        console.error("COMPLETE PAYMENT ERROR:", error);

        return res.status(500).json({
            success: false,
            message: error.message || "Failed to complete payment"
        });
    }
});

/*
=====================================================
REJECT MONTHLY PAYMENT
POST /api/owner/residents/payment/reject
=====================================================
*/

router.post("/payment/reject", async (req, res) => {
    try {
        const {
            owner_user_id,
            resident_id,
            due_date,
            amount
        } = req.body;

        if (!owner_user_id || !resident_id || !due_date) {
            return res.status(400).json({
                success: false,
                message: "Owner, resident and due date are required"
            });
        }

        const ownerResult = await getActiveOwner(owner_user_id);

        if (ownerResult.error) {
            return res.status(ownerResult.error.status).json({
                success: false,
                message: ownerResult.error.message
            });
        }

        const pgResult = await getOwnerPg(owner_user_id);

        if (pgResult.error) {
            return res.status(pgResult.error.status).json({
                success: false,
                message: pgResult.error.message
            });
        }

        const pg = pgResult.data;

        const { data: resident, error: residentError } =
            await supabase
                .from("residents")
                .select("id, pg_id, monthly_rent")
                .eq("id", resident_id)
                .eq("pg_id", pg.id)
                .maybeSingle();

        if (residentError) {
            return res.status(500).json({
                success: false,
                message: residentError.message
            });
        }

        if (!resident) {
            return res.status(404).json({
                success: false,
                message: "Resident not found"
            });
        }

        const paymentAmount =
            amount !== undefined
                ? Number(amount)
                : Number(resident.monthly_rent || 0);

        const { data: existingPayment, error: findError } =
            await supabase
                .from("resident_payments")
                .select("*")
                .eq("resident_id", resident_id)
                .eq("due_date", due_date)
                .maybeSingle();

        if (findError) {
            return res.status(500).json({
                success: false,
                message: findError.message
            });
        }

        let payment;

        if (existingPayment) {
            const { data, error } =
                await supabase
                    .from("resident_payments")
                    .update({
                        amount: paymentAmount,
                        status: "REJECTED",
                        rejected_at: new Date().toISOString(),
                        completed_at: null,
                        paid_at: null
                    })
                    .eq("id", existingPayment.id)
                    .select()
                    .single();

            if (error) {
                return res.status(500).json({
                    success: false,
                    message: error.message
                });
            }

            payment = data;

        } else {
            const { data, error } =
                await supabase
                    .from("resident_payments")
                    .insert({
                        resident_id,
                        amount: paymentAmount,
                        due_date,
                        payment_month: due_date.substring(0, 7),
                        status: "REJECTED",
                        rejected_at: new Date().toISOString(),
                        completed_at: null,
                        paid_at: null
                    })
                    .select()
                    .single();

            if (error) {
                return res.status(500).json({
                    success: false,
                    message: error.message
                });
            }

            payment = data;
        }

        return res.json({
            success: true,
            message: "Payment marked as rejected",
            payment
        });

    } catch (error) {
        console.error("REJECT PAYMENT ERROR:", error);

        return res.status(500).json({
            success: false,
            message: error.message || "Failed to reject payment"
        });
    }
});

module.exports = router;