const express = require("express");
const router = express.Router();

const supabase = require("../config/supabase");

/*
=========================================================
HELPERS
=========================================================
*/

/*
Convert any valid date into YYYY-MM-DD.
*/
function toDateOnly(value) {
    if (!value) {
        return null;
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return null;
    }

    const year = date.getUTCFullYear();

    const month = String(
        date.getUTCMonth() + 1
    ).padStart(2, "0");

    const day = String(
        date.getUTCDate()
    ).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

/*
Convert YYYY-MM-DD into YYYY-MM.
*/
function getPaymentMonth(dateString) {
    if (!dateString) {
        return null;
    }

    return dateString.slice(0, 7);
}

/*
Get today's date in YYYY-MM-DD.
*/
function getTodayDate() {
    const now = new Date();

    const year = now.getFullYear();

    const month = String(
        now.getMonth() + 1
    ).padStart(2, "0");

    const day = String(
        now.getDate()
    ).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

/*
Calculate monthly due date.

Example:

Joining date:
2026-10-10

First payment:
2026-11-10

Next:
2026-12-10

Next:
2027-01-10
*/
function addOneMonth(dateString) {
    const date = new Date(`${dateString}T00:00:00`);

    if (Number.isNaN(date.getTime())) {
        return null;
    }

    const originalDay = date.getDate();

    /*
     * Move to first day of next month first.
     * This prevents problems with dates such as 31st.
     */
    date.setDate(1);
    date.setMonth(date.getMonth() + 1);

    /*
     * Find last day of target month.
     */
    const lastDayOfMonth =
        new Date(
            date.getFullYear(),
            date.getMonth() + 1,
            0
        ).getDate();

    /*
     * Keep same day when possible.
     * Example:
     * Jan 31 -> Feb 28
     */
    date.setDate(
        Math.min(
            originalDay,
            lastDayOfMonth
        )
    );

    const year =
        date.getFullYear();

    const month =
        String(
            date.getMonth() + 1
        ).padStart(2, "0");

    const day =
        String(
            date.getDate()
        ).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

/*
=========================================================
GET RESIDENT
=========================================================
*/

async function getResident(residentId) {
    const {
        data,
        error
    } = await supabase
        .from("residents")
        .select(`
            id,
            user_id,
            pg_id,
            room_id,
            bed_id,
            full_name,
            phone,
            join_date,
            leaving_date,
            monthly_rent,
            status
        `)
        .eq("id", residentId)
        .maybeSingle();

    if (error) {
        return {
            resident: null,
            error
        };
    }

    return {
        resident: data,
        error: null
    };
}

/*
=========================================================
FIND LATEST COMPLETED PAYMENT
=========================================================
*/

async function getLatestCompletedPayment(
    residentId
) {
    const {
        data,
        error
    } = await supabase
        .from("resident_payments")
        .select("*")
        .eq("resident_id", residentId)
        .eq("status", "COMPLETED")
        .order("due_date", {
            ascending: false
        })
        .limit(1);

    if (error) {
        return {
            payment: null,
            error
        };
    }

    return {
        payment:
            data && data.length > 0
                ? data[0]
                : null,
        error: null
    };
}

/*
=========================================================
CALCULATE CURRENT PAYMENT CYCLE
=========================================================
*/

function calculateNextDueDate(
    resident,
    latestCompletedPayment
) {
    const joinDate =
        toDateOnly(
            resident.join_date
        );

    if (!joinDate) {
        return null;
    }

    /*
     * If a payment has already been completed,
     * next due date is one month after
     * that completed payment.
     */
    if (
        latestCompletedPayment &&
        latestCompletedPayment.due_date
    ) {
        return addOneMonth(
            toDateOnly(
                latestCompletedPayment.due_date
            )
        );
    }

    /*
     * No payment completed yet.
     *
     * First payment is exactly one month
     * after joining date.
     */
    return addOneMonth(
        joinDate
    );
}

/*
=========================================================
ENSURE CURRENT PAYMENT
=========================================================
*/

async function ensureCurrentPayment(
    resident
) {
    try {
        if (
            !resident ||
            !resident.id ||
            !resident.join_date
        ) {
            return {
                success: false,
                payment: null,
                paymentDue: false,
                message:
                    "Resident joining date is missing."
            };
        }

        /*
         * Find latest completed payment.
         */
        const {
            payment: latestCompletedPayment,
            error: completedError
        } =
            await getLatestCompletedPayment(
                resident.id
            );

        if (completedError) {
            console.error(
                "Completed payment lookup error:",
                completedError
            );

            return {
                success: false,
                payment: null,
                paymentDue: false,
                message:
                    "Unable to check completed payments."
            };
        }

        /*
         * Calculate current cycle due date.
         */
        const dueDate =
            calculateNextDueDate(
                resident,
                latestCompletedPayment
            );

        if (!dueDate) {
            return {
                success: false,
                payment: null,
                paymentDue: false,
                message:
                    "Unable to calculate payment due date."
            };
        }

        const paymentMonth =
            getPaymentMonth(
                dueDate
            );

        const today =
            getTodayDate();

        /*
         * Check whether this exact
         * payment cycle already exists.
         */
        const {
            data: existingPayment,
            error: existingError
        } =
            await supabase
                .from("resident_payments")
                .select("*")
                .eq(
                    "resident_id",
                    resident.id
                )
                .eq(
                    "due_date",
                    dueDate
                )
                .maybeSingle();

        if (existingError) {
            console.error(
                "Existing payment lookup error:",
                existingError
            );

            return {
                success: false,
                payment: null,
                paymentDue: false,
                message:
                    "Unable to check current payment."
            };
        }

        /*
         * Payment already exists.
         */
        if (existingPayment) {
            return {
                success: true,
                payment:
                    existingPayment,
                paymentDue:
                    existingPayment.status !==
                    "COMPLETED",
                dueDate,
                paymentMonth
            };
        }

        /*
         * Payment is not due yet.
         *
         * IMPORTANT:
         * Do NOT create the row before the
         * due date.
         */
        if (today < dueDate) {
            return {
                success: true,
                payment: null,
                paymentDue: false,
                dueDate,
                paymentMonth
            };
        }

        /*
         * Payment is now due.
         *
         * payment_month:
         * YYYY-MM
         *
         * due_date:
         * YYYY-MM-DD
         */
        const {
            data: newPayment,
            error: insertError
        } =
            await supabase
                .from("resident_payments")
                .insert({
                    resident_id:
                        resident.id,

                    amount:
                        Number(
                            resident.monthly_rent ||
                            0
                        ),

                    payment_month:
                        paymentMonth,

                    status:
                        "PENDING",

                    due_date:
                        dueDate
                })
                .select("*")
                .single();

        if (insertError) {
            console.error(
                "Payment creation error:",
                insertError
            );

            /*
             * Another request may have
             * created the same payment.
             *
             * Try fetching it again.
             */
            const {
                data: retryPayment
            } =
                await supabase
                    .from("resident_payments")
                    .select("*")
                    .eq(
                        "resident_id",
                        resident.id
                    )
                    .eq(
                        "due_date",
                        dueDate
                    )
                    .maybeSingle();

            if (retryPayment) {
                return {
                    success: true,
                    payment:
                        retryPayment,
                    paymentDue:
                        retryPayment.status !==
                        "COMPLETED",
                    dueDate,
                    paymentMonth
                };
            }

            return {
                success: false,
                payment: null,
                paymentDue: false,
                message:
                    insertError.message
            };
        }

        return {
            success: true,
            payment:
                newPayment,
            paymentDue: true,
            dueDate,
            paymentMonth
        };

    } catch (error) {
        console.error(
            "ensureCurrentPayment error:",
            error
        );

        return {
            success: false,
            payment: null,
            paymentDue: false,
            message:
                error.message
        };
    }
}

/*
=========================================================
GET PAYMENT DETAILS
=========================================================
*/

function formatPayment(
    payment
) {
    if (!payment) {
        return null;
    }

    return {
        id:
            payment.id,

        amount:
            payment.amount,

        payment_month:
            payment.payment_month,

        status:
            payment.status,

        due_date:
            payment.due_date,

        paid_at:
            payment.paid_at,

        completed_at:
            payment.completed_at,

        rejected_at:
            payment.rejected_at,

        marked_by:
            payment.marked_by
    };
}

/*
=========================================================
GET PAYMENT FOR RESIDENT
=========================================================

GET:
 /api/owner/payments/resident/:resident_id
*/

router.get(
    "/resident/:resident_id",
    async (req, res) => {
        try {
            const {
                resident_id
            } = req.params;

            const {
                resident,
                error
            } =
                await getResident(
                    resident_id
                );

            if (error) {
                return res.status(500).json({
                    success: false,
                    message:
                        "Failed to load resident.",
                    error:
                        error.message
                });
            }

            if (!resident) {
                return res.status(404).json({
                    success: false,
                    message:
                        "Resident not found."
                });
            }

            const result =
                await ensureCurrentPayment(
                    resident
                );

            return res.json({
                success:
                    result.success,

                resident: {
                    id:
                        resident.id,

                    full_name:
                        resident.full_name,

                    phone:
                        resident.phone,

                    join_date:
                        resident.join_date,

                    monthly_rent:
                        resident.monthly_rent,

                    status:
                        resident.status
                },

                payment:
                    formatPayment(
                        result.payment
                    ),

                paymentDue:
                    result.paymentDue,

                dueDate:
                    result.dueDate ||
                    null,

                paymentMonth:
                    result.paymentMonth ||
                    null
            });

        } catch (error) {
            console.error(
                "GET resident payment error:",
                error
            );

            return res.status(500).json({
                success: false,
                message:
                    "Failed to load payment.",
                error:
                    error.message
            });
        }
    }
);

/*
=========================================================
GET PAYMENT BY RESIDENT ID
=========================================================

Compatibility route.

GET:
 /api/owner/payments/:resident_id
*/

router.get(
    "/:resident_id",
    async (req, res) => {
        try {
            const {
                resident_id
            } = req.params;

            const {
                resident,
                error
            } =
                await getResident(
                    resident_id
                );

            if (error) {
                return res.status(500).json({
                    success: false,
                    message:
                        "Failed to load resident.",
                    error:
                        error.message
                });
            }

            if (!resident) {
                return res.status(404).json({
                    success: false,
                    message:
                        "Resident not found."
                });
            }

            const result =
                await ensureCurrentPayment(
                    resident
                );

            return res.json({
                success:
                    result.success,

                resident: {
                    id:
                        resident.id,

                    full_name:
                        resident.full_name,

                    phone:
                        resident.phone,

                    join_date:
                        resident.join_date,

                    monthly_rent:
                        resident.monthly_rent,

                    status:
                        resident.status
                },

                payment:
                    formatPayment(
                        result.payment
                    ),

                paymentDue:
                    result.paymentDue,

                dueDate:
                    result.dueDate ||
                    null,

                paymentMonth:
                    result.paymentMonth ||
                    null
            });

        } catch (error) {
            console.error(
                "GET payment error:",
                error
            );

            return res.status(500).json({
                success: false,
                message:
                    "Failed to load payment.",
                error:
                    error.message
            });
        }
    }
);

/*
=========================================================
CONFIRM / COMPLETE PAYMENT
=========================================================

POST:
 /api/owner/payments/:payment_id/complete
*/

router.post(
    "/:payment_id/complete",
    async (req, res) => {
        try {
            const {
                payment_id
            } = req.params;

            const {
                marked_by
            } = req.body || {};

            const {
                data: payment,
                error: paymentError
            } =
                await supabase
                    .from("resident_payments")
                    .select("*")
                    .eq(
                        "id",
                        payment_id
                    )
                    .maybeSingle();

            if (paymentError) {
                return res.status(500).json({
                    success: false,
                    message:
                        "Failed to find payment.",
                    error:
                        paymentError.message
                });
            }

            if (!payment) {
                return res.status(404).json({
                    success: false,
                    message:
                        "Payment not found."
                });
            }

            /*
             * Already completed.
             */
            if (
                payment.status ===
                "COMPLETED"
            ) {
                return res.json({
                    success: true,
                    message:
                        "Payment is already completed.",
                    payment:
                        formatPayment(
                            payment
                        )
                });
            }

            const updateData = {
                status:
                    "COMPLETED",

                completed_at:
                    new Date().toISOString(),

                rejected_at:
                    null,

                paid_at:
                    new Date().toISOString()
            };

            if (marked_by) {
                updateData.marked_by =
                    marked_by;
            }

            const {
                data: updatedPayment,
                error: updateError
            } =
                await supabase
                    .from("resident_payments")
                    .update(
                        updateData
                    )
                    .eq(
                        "id",
                        payment_id
                    )
                    .select("*")
                    .single();

            if (updateError) {
                console.error(
                    "Complete payment error:",
                    updateError
                );

                return res.status(500).json({
                    success: false,
                    message:
                        "Failed to complete payment.",
                    error:
                        updateError.message
                });
            }

            return res.json({
                success: true,

                message:
                    "Payment completed successfully.",

                payment:
                    formatPayment(
                        updatedPayment
                    )
            });

        } catch (error) {
            console.error(
                "Complete payment exception:",
                error
            );

            return res.status(500).json({
                success: false,
                message:
                    "Failed to complete payment.",
                error:
                    error.message
            });
        }
    }
);

/*
=========================================================
REJECT PAYMENT
=========================================================

POST:
 /api/owner/payments/:payment_id/reject
*/

router.post(
    "/:payment_id/reject",
    async (req, res) => {
        try {
            const {
                payment_id
            } = req.params;

            const {
                marked_by
            } = req.body || {};

            const {
                data: payment,
                error: paymentError
            } =
                await supabase
                    .from("resident_payments")
                    .select("*")
                    .eq(
                        "id",
                        payment_id
                    )
                    .maybeSingle();

            if (paymentError) {
                return res.status(500).json({
                    success: false,
                    message:
                        "Failed to find payment.",
                    error:
                        paymentError.message
                });
            }

            if (!payment) {
                return res.status(404).json({
                    success: false,
                    message:
                        "Payment not found."
                });
            }

            /*
             * Completed payment cannot
             * be rejected.
             */
            if (
                payment.status ===
                "COMPLETED"
            ) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Completed payment cannot be rejected."
                });
            }

            const updateData = {
                status:
                    "REJECTED",

                rejected_at:
                    new Date().toISOString(),

                completed_at:
                    null,

                paid_at:
                    null
            };

            if (marked_by) {
                updateData.marked_by =
                    marked_by;
            }

            const {
                data: updatedPayment,
                error: updateError
            } =
                await supabase
                    .from("resident_payments")
                    .update(
                        updateData
                    )
                    .eq(
                        "id",
                        payment_id
                    )
                    .select("*")
                    .single();

            if (updateError) {
                console.error(
                    "Reject payment error:",
                    updateError
                );

                return res.status(500).json({
                    success: false,
                    message:
                        "Failed to reject payment.",
                    error:
                        updateError.message
                });
            }

            return res.json({
                success: true,

                message:
                    "Payment rejected.",

                payment:
                    formatPayment(
                        updatedPayment
                    )
            });

        } catch (error) {
            console.error(
                "Reject payment exception:",
                error
            );

            return res.status(500).json({
                success: false,
                message:
                    "Failed to reject payment.",
                error:
                    error.message
            });
        }
    }
);
/*
=========================================================
ENSURE CURRENT PAYMENT ROUTE
=========================================================

POST:
 /api/owner/payments/ensure

Body:
{
    resident_id: "..."
}
*/

router.post(
    "/ensure",
    async (req, res) => {
        try {
            const { resident_id } = req.body || {};

            if (!resident_id) {
                return res.status(400).json({
                    success: false,
                    message: "Resident ID is required."
                });
            }

            const {
                resident,
                error: residentError
            } = await getResident(resident_id);

            if (residentError) {
                return res.status(500).json({
                    success: false,
                    message: "Failed to load resident.",
                    error: residentError.message
                });
            }

            if (!resident) {
                return res.status(404).json({
                    success: false,
                    message: "Resident not found."
                });
            }

            const result = await ensureCurrentPayment(resident);
            return res.json({
                success: result.success,

                resident: {
                    id: resident.id,
                    full_name: resident.full_name,
                    phone: resident.phone,
                    join_date: resident.join_date,
                    monthly_rent: resident.monthly_rent,
                    status: resident.status
                },

                payment: formatPayment(result.payment),

payment_id:
    result.payment?.id || null,

paymentDue: result.paymentDue,

dueDate:
    result.dueDate || null,

paymentMonth:
    result.paymentMonth || null,

message:
    result.message || null
            });

        } catch (error) {
            console.error(
                "Ensure payment error:",
                error
            );

            return res.status(500).json({
                success: false,
                message:
                    "Failed to ensure payment.",
                error:
                    error.message
            });
        }
    }
);
/*
=========================================================
COMPATIBILITY ROUTE
=========================================================

If frontend currently calls:

POST /api/owner/room/payment/complete

this route will also work.

Body:
{
    payment_id: "..."
}
*/

router.post(
    "/complete",
    async (req, res) => {
        try {
            const {
                payment_id
            } = req.body || {};

            if (!payment_id) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Payment ID is required."
                });
            }

            const {
                marked_by
            } = req.body || {};

            const {
                data: payment,
                error: paymentError
            } =
                await supabase
                    .from("resident_payments")
                    .select("*")
                    .eq(
                        "id",
                        payment_id
                    )
                    .maybeSingle();

            if (paymentError) {
                return res.status(500).json({
                    success: false,
                    message:
                        "Failed to find payment.",
                    error:
                        paymentError.message
                });
            }

            if (!payment) {
                return res.status(404).json({
                    success: false,
                    message:
                        "Payment not found."
                });
            }

            const updateData = {
                status:
                    "COMPLETED",

                completed_at:
                    new Date().toISOString(),

                rejected_at:
                    null,

                paid_at:
                    new Date().toISOString()
            };

            if (marked_by) {
                updateData.marked_by =
                    marked_by;
            }

            const {
                data: updatedPayment,
                error: updateError
            } =
                await supabase
                    .from("resident_payments")
                    .update(
                        updateData
                    )
                    .eq(
                        "id",
                        payment_id
                    )
                    .select("*")
                    .single();

            if (updateError) {
                return res.status(500).json({
                    success: false,
                    message:
                        "Failed to complete payment.",
                    error:
                        updateError.message
                });
            }

            return res.json({
                success: true,
                message:
                    "Payment completed successfully.",
                payment:
                    formatPayment(
                        updatedPayment
                    )
            });

        } catch (error) {
            console.error(
                "Compatibility complete error:",
                error
            );

            return res.status(500).json({
                success: false,
                message:
                    "Failed to complete payment.",
                error:
                    error.message
            });
        }
    }
);

/*
=========================================================
COMPATIBILITY REJECT ROUTE
=========================================================

If frontend currently calls:

POST /api/owner/room/payment/reject

this route will also work.
*/

router.post(
    "/reject",
    async (req, res) => {
        try {
            const {
                payment_id
            } = req.body || {};

            if (!payment_id) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Payment ID is required."
                });
            }

            const {
                marked_by
            } = req.body || {};

            const {
                data: payment,
                error: paymentError
            } =
                await supabase
                    .from("resident_payments")
                    .select("*")
                    .eq(
                        "id",
                        payment_id
                    )
                    .maybeSingle();

            if (paymentError) {
                return res.status(500).json({
                    success: false,
                    message:
                        "Failed to find payment.",
                    error:
                        paymentError.message
                });
            }

            if (!payment) {
                return res.status(404).json({
                    success: false,
                    message:
                        "Payment not found."
                });
            }

            if (
                payment.status ===
                "COMPLETED"
            ) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Completed payment cannot be rejected."
                });
            }

            const updateData = {
                status:
                    "REJECTED",

                rejected_at:
                    new Date().toISOString(),

                completed_at:
                    null,

                paid_at:
                    null
            };

            if (marked_by) {
                updateData.marked_by =
                    marked_by;
            }

            const {
                data: updatedPayment,
                error: updateError
            } =
                await supabase
                    .from("resident_payments")
                    .update(
                        updateData
                    )
                    .eq(
                        "id",
                        payment_id
                    )
                    .select("*")
                    .single();

            if (updateError) {
                return res.status(500).json({
                    success: false,
                    message:
                        "Failed to reject payment.",
                    error:
                        updateError.message
                });
            }

            return res.json({
                success: true,
                message:
                    "Payment rejected.",
                payment:
                    formatPayment(
                        updatedPayment
                    )
            });

        } catch (error) {
            console.error(
                "Compatibility reject error:",
                error
            );

            return res.status(500).json({
                success: false,
                message:
                    "Failed to reject payment.",
                error:
                    error.message
            });
        }
    }
);

/*
=========================================================
GET PAYMENT HISTORY
=========================================================

GET:
 /api/owner/payments/history/:resident_id
*/

router.get(
    "/history/:resident_id",
    async (req, res) => {
        try {
            const {
                resident_id
            } = req.params;

            const {
                data,
                error
            } =
                await supabase
                    .from("resident_payments")
                    .select("*")
                    .eq(
                        "resident_id",
                        resident_id
                    )
                    .order(
                        "due_date",
                        {
                            ascending:
                                false
                        }
                    );

            if (error) {
                return res.status(500).json({
                    success: false,
                    message:
                        "Failed to load payment history.",
                    error:
                        error.message
                });
            }

            return res.json({
                success: true,
                payments:
                    data || []
            });

        } catch (error) {
            console.error(
                "Payment history error:",
                error
            );

            return res.status(500).json({
                success: false,
                message:
                    "Failed to load payment history.",
                error:
                    error.message
            });
        }
    }
);

module.exports = router;