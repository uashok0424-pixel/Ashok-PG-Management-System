const express = require("express");
const router = express.Router();

const supabase = require("../config/supabase");

// =====================================================
// HELPER
// =====================================================

function getTodayDate() {
    const now = new Date();

    const year = now.getFullYear();

    const month =
        String(now.getMonth() + 1)
            .padStart(2, "0");

    const day =
        String(now.getDate())
            .padStart(2, "0");

    return `${year}-${month}-${day}`;
}


// =====================================================
// CALCULATE PAYMENT DUE MONTHS
// =====================================================

function getPaymentMonths(joinDate) {

    const result = [];

    const join =
        new Date(`${joinDate}T00:00:00`);

    const today =
        new Date();

    const firstPayment =
        new Date(join);

    // First payment is one month after joining
    firstPayment.setMonth(
        firstPayment.getMonth() + 1
    );

    while (firstPayment <= today) {

        const year =
            firstPayment.getFullYear();

        const month =
            String(
                firstPayment.getMonth() + 1
            ).padStart(2, "0");

        const day =
            String(
                firstPayment.getDate()
            ).padStart(2, "0");

        result.push(
            `${year}-${month}-${day}`
        );

        firstPayment.setMonth(
            firstPayment.getMonth() + 1
        );
    }

    return result;
}


// =====================================================
// GET ROOM DETAILS
// =====================================================

router.get(
    "/:room_id",
    async (req, res) => {

        try {

            const {
                room_id
            } = req.params;

            if (!room_id) {

                return res.status(400).json({
                    success: false,
                    message:
                        "Room ID is required"
                });

            }


            // =================================================
            // ROOM
            // =================================================

            const {
                data: room,
                error: roomError
            } = await supabase
                .from("rooms")
                .select(`
                    id,
                    floor_id,
                    room_number,
                    sharing_capacity
                `)
                .eq("id", room_id)
                .single();


            if (
                roomError ||
                !room
            ) {

                return res.status(404).json({
                    success: false,
                    message:
                        "Room not found"
                });

            }


            // =================================================
            // FLOOR
            // =================================================

            const {
                data: floor,
                error: floorError
            } = await supabase
                .from("floors")
                .select(`
                    id,
                    floor_number,
                    floor_name
                `)
                .eq(
                    "id",
                    room.floor_id
                )
                .single();


            if (floorError) {

                return res.status(500).json({
                    success: false,
                    message:
                        floorError.message
                });

            }


            // =================================================
            // BEDS
            // =================================================

            const {
                data: beds,
                error: bedsError
            } = await supabase
                .from("beds")
                .select(`
                    id,
                    bed_number,
                    status
                `)
                .eq(
                    "room_id",
                    room_id
                )
                .order(
                    "bed_number",
                    {
                        ascending: true
                    }
                );


            if (bedsError) {

                return res.status(500).json({
                    success: false,
                    message:
                        bedsError.message
                });

            }


            // =================================================
            // BED IDS
            // =================================================

            const bedIds =
                (beds || []).map(
                    bed => bed.id
                );


            // =================================================
            // RESIDENTS
            // =================================================

            let residents = [];

            if (
                bedIds.length > 0
            ) {

                const {
                    data,
                    error
                } = await supabase
                    .from("residents")
                    .select(`
                        id,
                        bed_id,
                        full_name,
                        phone,
                        join_date,
                        joining_date,
                        monthly_rent,
                        status,
                        created_at
                    `)
                    .in(
                        "bed_id",
                        bedIds
                    );


                if (error) {

                    return res.status(500).json({
                        success: false,
                        message:
                            error.message
                    });

                }

                residents =
                    data || [];
            }


            // =================================================
            // PAYMENT DATA
            // =================================================

            const residentIds =
                residents.map(
                    resident =>
                        resident.id
                );


            let payments = [];

            if (
                residentIds.length > 0
            ) {

                const {
                    data,
                    error
                } = await supabase
                    .from(
                        "resident_payments"
                    )
                    .select(`
                        id,
                        resident_id,
                        payment_month,
                        amount,
                        status,
                        completed_at
                    `)
                    .in(
                        "resident_id",
                        residentIds
                    );


                if (error) {

                    return res.status(500).json({
                        success: false,
                        message:
                            error.message
                    });

                }

                payments =
                    data || [];
            }


            // =================================================
            // RESIDENTS + PAYMENTS
            // =================================================

            const residentsWithPayments =
                residents.map(
                    resident => {

                        const joinDate =
                            resident.join_date ||
                            resident.joining_date;


                        const dueMonths =
                            joinDate
                                ? getPaymentMonths(
                                    joinDate
                                )
                                : [];


                        const residentPayments =
                            payments.filter(
                                payment =>
                                    payment.resident_id ===
                                    resident.id
                            );


                        const paymentList =
                            dueMonths.map(
                                paymentMonth => {

                                    const existing =
                                        residentPayments.find(
                                            payment =>
                                                payment.payment_month ===
                                                paymentMonth
                                        );


                                    return {

                                        id:
                                            existing?.id ||
                                            null,

                                        resident_id:
                                            resident.id,

                                        payment_month:
                                            paymentMonth,

                                        amount:
                                            existing?.amount ??
                                            Number(
                                                resident.monthly_rent ||
                                                0
                                            ),

                                        status:
                                            existing?.status ||
                                            "PENDING",

                                        completed_at:
                                            existing?.completed_at ||
                                            null
                                    };

                                }
                            );


                        return {
                            ...resident,

                            payments:
                                paymentList
                        };

                    }
                );


            // =================================================
            // IMPORTANT:
            // ATTACH RESIDENT TO CORRECT BED
            // =================================================

            const bedsWithResidents =
                (beds || []).map(
                    bed => {

                        const resident =
                            residentsWithPayments.find(
                                r =>
                                    r.bed_id ===
                                    bed.id
                            );


                        // Get the latest/current
                        // payment cycle
                        const paymentList =
                            resident?.payments ||
                            [];

                        const latestPayment =
                            paymentList.length > 0
                                ? paymentList[
                                    paymentList.length - 1
                                ]
                                : null;


                        return {

                            ...bed,

                            resident_id:
                                resident?.id ||
                                null,

                            resident_name:
                                resident?.full_name ||
                                null,

                            phone:
                                resident?.phone ||
                                null,

                            join_date:
                                resident?.join_date ||
                                resident?.joining_date ||
                                null,

                            joining_date:
                                resident?.joining_date ||
                                resident?.join_date ||
                                null,

                            monthly_rent:
                                resident?.monthly_rent ||
                                0,

                            resident_status:
                                resident?.status ||
                                null,

                            payment_status:
                                latestPayment?.status ||
                                null,

                            payment_month:
                                latestPayment?.payment_month ||
                                null,

                            payment_amount:
                                latestPayment?.amount ||
                                Number(
                                    resident?.monthly_rent ||
                                    0
                                ),

                            payment_id:
                                latestPayment?.id ||
                                null,

                            payment_completed_at:
                                latestPayment?.completed_at ||
                                null,

                            payments:
                                paymentList
                        };

                    }
                );


            // =================================================
            // FINAL RESPONSE
            // =================================================

            return res.json({

                success: true,

                room: {

                    id:
                        room.id,

                    room_number:
                        room.room_number,

                    sharing_capacity:
                        room.sharing_capacity,

                    floor_id:
                        floor.id,

                    floor_number:
                        floor.floor_number,

                    floor_name:
                        floor.floor_name,

                    // IMPORTANT:
                    // Send residents directly
                    // inside beds
                    beds:
                        bedsWithResidents,

                    // Keep this also for
                    // future use
                    residents:
                        residentsWithPayments
                }

            });

        } catch (error) {

            console.error(
                "GET ROOM ERROR:",
                error
            );

            return res.status(500).json({

                success: false,

                message:
                    error.message ||
                    "Failed to load room"

            });

        }

    }
);


// =====================================================
// MARK PAYMENT COMPLETED
// =====================================================

router.post(
    "/payment/complete",
    async (req, res) => {

        try {

            const {
                resident_id,
                payment_month,
                amount,
                owner_user_id
            } = req.body;


            if (
                !resident_id ||
                !payment_month ||
                !owner_user_id
            ) {

                return res.status(400).json({
                    success: false,
                    message:
                        "Resident, payment month and owner are required"
                });

            }


            // =================================================
            // VERIFY OWNER
            // =================================================

            const {
                data: owner,
                error: ownerError
            } = await supabase
                .from("users")
                .select(`
                    id,
                    role,
                    status
                `)
                .eq(
                    "id",
                    owner_user_id
                )
                .single();


            if (
                ownerError ||
                !owner ||
                owner.role !== "PG_OWNER" ||
                owner.status !== "ACTIVE"
            ) {

                return res.status(403).json({
                    success: false,
                    message:
                        "Unauthorized owner"
                });

            }


            // =================================================
            // CHECK RESIDENT
            // =================================================

            const {
                data: resident,
                error: residentError
            } = await supabase
                .from("residents")
                .select(`
                    id,
                    monthly_rent
                `)
                .eq(
                    "id",
                    resident_id
                )
                .single();


            if (
                residentError ||
                !resident
            ) {

                return res.status(404).json({
                    success: false,
                    message:
                        "Resident not found"
                });

            }


            const paymentAmount =
                amount !== undefined
                    ? Number(amount)
                    : Number(
                        resident.monthly_rent ||
                        0
                    );


            // =================================================
            // SAVE COMPLETED
            // =================================================

            const {
                data,
                error
            } = await supabase
                .from(
                    "resident_payments"
                )
                .upsert(
                    {
                        resident_id,

                        payment_month,

                        amount:
                            paymentAmount,

                        status:
                            "COMPLETED",

                        completed_at:
                            new Date()
                                .toISOString(),

                        completed_by:
                            owner_user_id,

                        updated_at:
                            new Date()
                                .toISOString()
                    },
                    {
                        onConflict:
                            "resident_id,payment_month"
                    }
                )
                .select()
                .single();


            if (error) {

                return res.status(500).json({
                    success: false,
                    message:
                        error.message
                });

            }


            return res.json({

                success: true,

                message:
                    "Payment marked as completed",

                payment:
                    data

            });

        } catch (error) {

            console.error(
                "COMPLETE PAYMENT ERROR:",
                error
            );

            return res.status(500).json({

                success: false,

                message:
                    error.message

            });

        }

    }
);


// =====================================================
// MARK PAYMENT REJECTED / PENDING
// =====================================================

router.post(
    "/payment/pending",
    async (req, res) => {

        try {

            const {
                resident_id,
                payment_month,
                amount,
                owner_user_id
            } = req.body;


            if (
                !resident_id ||
                !payment_month ||
                !owner_user_id
            ) {

                return res.status(400).json({
                    success: false,
                    message:
                        "Resident, payment month and owner are required"
                });

            }


            // =================================================
            // VERIFY OWNER
            // =================================================

            const {
                data: owner,
                error: ownerError
            } = await supabase
                .from("users")
                .select(`
                    id,
                    role,
                    status
                `)
                .eq(
                    "id",
                    owner_user_id
                )
                .single();


            if (
                ownerError ||
                !owner ||
                owner.role !== "PG_OWNER" ||
                owner.status !== "ACTIVE"
            ) {

                return res.status(403).json({
                    success: false,
                    message:
                        "Unauthorized owner"
                });

            }


            // =================================================
            // CHECK RESIDENT
            // =================================================

            const {
                data: resident,
                error: residentError
            } = await supabase
                .from("residents")
                .select(`
                    id,
                    monthly_rent
                `)
                .eq(
                    "id",
                    resident_id
                )
                .single();


            if (
                residentError ||
                !resident
            ) {

                return res.status(404).json({
                    success: false,
                    message:
                        "Resident not found"
                });

            }


            // =================================================
            // SAVE REJECTED
            // =================================================

            const {
                data,
                error
            } = await supabase
                .from(
                    "resident_payments"
                )
                .upsert(
                    {
                        resident_id,

                        payment_month,

                        amount:
                            amount !== undefined
                                ? Number(amount)
                                : Number(
                                    resident.monthly_rent ||
                                    0
                                ),

                        // IMPORTANT:
                        // Rejected is NOT completed.
                        // It remains visible until
                        // owner confirms completion.
                        status:
                            "REJECTED",

                        completed_at:
                            null,

                        completed_by:
                            null,

                        updated_at:
                            new Date()
                                .toISOString()
                    },
                    {
                        onConflict:
                            "resident_id,payment_month"
                    }
                )
                .select()
                .single();


            if (error) {

                return res.status(500).json({
                    success: false,
                    message:
                        error.message
                });

            }


            return res.json({

                success: true,

                message:
                    "Payment marked as rejected",

                payment:
                    data

            });

        } catch (error) {

            console.error(
                "REJECT PAYMENT ERROR:",
                error
            );

            return res.status(500).json({

                success: false,

                message:
                    error.message

            });

        }

    }
);


module.exports = router;