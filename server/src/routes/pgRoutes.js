const express = require("express");

const {
    getPG,
    createFloor,
    getFloors,
    getRoomDetails
} = require("../controllers/pgController");

const supabase = require("../config/supabase");

const router = express.Router();

// ======================================================
// GET PG DETAILS
// ======================================================

router.get("/", getPG);

// ======================================================
// GET ALL FLOORS
// ======================================================

router.get("/floors", getFloors);

// ======================================================
// CREATE FLOOR
// ======================================================

router.post("/floors", createFloor);

// ======================================================
// GET ROOM DETAILS
// IMPORTANT:
// This route is used by OwnerRoomDetails.jsx
// ======================================================

router.get("/rooms/:room_id", getRoomDetails);

// ======================================================
// PAYMENT - CONFIRMED / COMPLETED
// ======================================================

router.post("/room/payment/complete", async (req, res) => {
    try {
        const {
            payment_id,
            resident_id,
            amount,
            due_date
        } = req.body;

        // ----------------------------------------------
        // If payment record already exists
        // ----------------------------------------------

        if (payment_id) {
            const { data, error } = await supabase
                .from("resident_payments")
                .update({
                    status: "COMPLETED",
                    completed_at: new Date().toISOString(),
                    paid_at: new Date().toISOString()
                })
                .eq("id", payment_id)
                .select()
                .single();

            if (error) {
                console.error("Complete payment error:", error);

                return res.status(500).json({
                    success: false,
                    message: error.message
                });
            }

            return res.json({
                success: true,
                message: "Payment completed successfully",
                payment: data
            });
        }

        // ----------------------------------------------
        // If payment record does not exist,
        // create it as COMPLETED
        // ----------------------------------------------

        if (!resident_id || !due_date) {
            return res.status(400).json({
                success: false,
                message: "Resident ID and due date are required"
            });
        }

        const { data, error } = await supabase
            .from("resident_payments")
            .upsert(
                {
                    resident_id,
                    amount: Number(amount || 0),
                    due_date,
                    payment_month: due_date.substring(0, 7),
                    status: "COMPLETED",
                    paid_at: new Date().toISOString(),
                    completed_at: new Date().toISOString()
                },
                {
                    onConflict: "resident_id,due_date"
                }
            )
            .select()
            .single();

        if (error) {
            console.error("Create completed payment error:", error);

            return res.status(500).json({
                success: false,
                message: error.message
            });
        }

        return res.json({
            success: true,
            message: "Payment completed successfully",
            payment: data
        });

    } catch (error) {
        console.error("PAYMENT COMPLETE ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to complete payment"
        });
    }
});

// ======================================================
// PAYMENT - REJECTED
// ======================================================

router.post("/room/payment/reject", async (req, res) => {
    try {
        const {
            payment_id,
            resident_id,
            amount,
            due_date
        } = req.body;

        // ----------------------------------------------
        // Existing payment
        // ----------------------------------------------

        if (payment_id) {
            const { data, error } = await supabase
                .from("resident_payments")
                .update({
                    status: "REJECTED",
                    rejected_at: new Date().toISOString(),
                    completed_at: null,
                    paid_at: null
                })
                .eq("id", payment_id)
                .select()
                .single();

            if (error) {
                console.error("Reject payment error:", error);

                return res.status(500).json({
                    success: false,
                    message: error.message
                });
            }

            return res.json({
                success: true,
                message: "Payment rejected",
                payment: data
            });
        }

        // ----------------------------------------------
        // Create rejected payment if it does not exist
        // ----------------------------------------------

        if (!resident_id || !due_date) {
            return res.status(400).json({
                success: false,
                message: "Resident ID and due date are required"
            });
        }

        const { data, error } = await supabase
            .from("resident_payments")
            .upsert(
                {
                    resident_id,
                    amount: Number(amount || 0),
                    due_date,
                    payment_month: due_date.substring(0, 7),
                    status: "REJECTED",
                    rejected_at: new Date().toISOString(),
                    completed_at: null,
                    paid_at: null
                },
                {
                    onConflict: "resident_id,due_date"
                }
            )
            .select()
            .single();

        if (error) {
            console.error("Create rejected payment error:", error);

            return res.status(500).json({
                success: false,
                message: error.message
            });
        }

        return res.json({
            success: true,
            message: "Payment rejected",
            payment: data
        });

    } catch (error) {
        console.error("PAYMENT REJECT ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to reject payment"
        });
    }
});

// ======================================================
// PAYMENT - PENDING
// Kept for compatibility with existing frontend
// ======================================================

router.post("/room/payment/pending", async (req, res) => {
    try {
        const {
            payment_id,
            resident_id,
            amount,
            due_date
        } = req.body;

        if (payment_id) {
            const { data, error } = await supabase
                .from("resident_payments")
                .update({
                    status: "PENDING",
                    completed_at: null,
                    rejected_at: null,
                    paid_at: null
                })
                .eq("id", payment_id)
                .select()
                .single();

            if (error) {
                return res.status(500).json({
                    success: false,
                    message: error.message
                });
            }

            return res.json({
                success: true,
                message: "Payment marked as pending",
                payment: data
            });
        }

        if (!resident_id || !due_date) {
            return res.status(400).json({
                success: false,
                message: "Resident ID and due date are required"
            });
        }

        const { data, error } = await supabase
            .from("resident_payments")
            .upsert(
                {
                    resident_id,
                    amount: Number(amount || 0),
                    due_date,
                    payment_month: due_date.substring(0, 7),
                    status: "PENDING",
                    completed_at: null,
                    rejected_at: null,
                    paid_at: null
                },
                {
                    onConflict: "resident_id,due_date"
                }
            )
            .select()
            .single();

        if (error) {
            return res.status(500).json({
                success: false,
                message: error.message
            });
        }

        return res.json({
            success: true,
            message: "Payment marked as pending",
            payment: data
        });

    } catch (error) {
        console.error("PAYMENT PENDING ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update payment"
        });
    }
});

module.exports = router;