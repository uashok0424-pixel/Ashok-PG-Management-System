const supabase = require("../config/supabase");

/*
=========================================================
GET PG
=========================================================
*/
async function getPG(req, res) {
    try {
        const { owner_user_id } = req.params;

        const { data, error } = await supabase
            .from("pgs")
            .select("*")
            .eq("owner_user_id", owner_user_id)
            .maybeSingle();

        if (error) {
            console.error("GET PG ERROR:", error);

            return res.status(500).json({
                success: false,
                message: error.message
            });
        }

        if (!data) {
            return res.status(404).json({
                success: false,
                message: "PG not found"
            });
        }

        return res.json({
            success: true,
            pg: data
        });

    } catch (error) {
        console.error("GET PG ERROR:", error);

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
}


/*
=========================================================
GET FLOORS
=========================================================
*/
async function getFloors(req, res) {
    try {
        const { owner_user_id } = req.params;

        const { data: pg, error: pgError } =
            await supabase
                .from("pgs")
                .select("id")
                .eq("owner_user_id", owner_user_id)
                .maybeSingle();

        if (pgError) {
            return res.status(500).json({
                success: false,
                message: pgError.message
            });
        }

        if (!pg) {
            return res.status(404).json({
                success: false,
                message: "PG not found"
            });
        }

        const { data: floors, error } =
            await supabase
                .from("floors")
                .select("*")
                .eq("pg_id", pg.id)
                .order("floor_number", {
                    ascending: true
                });

        if (error) {
            return res.status(500).json({
                success: false,
                message: error.message
            });
        }

        return res.json({
            success: true,
            floors: floors || []
        });

    } catch (error) {
        console.error("GET FLOORS ERROR:", error);

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
}


/*
=========================================================
CREATE FLOOR
=========================================================
*/
async function createFloor(req, res) {
    try {
        const {
            owner_user_id,
            floor_number,
            floor_name
        } = req.body;

        if (!owner_user_id) {
            return res.status(400).json({
                success: false,
                message: "owner_user_id is required"
            });
        }

        if (!floor_number) {
            return res.status(400).json({
                success: false,
                message: "floor_number is required"
            });
        }

        const { data: pg, error: pgError } =
            await supabase
                .from("pgs")
                .select("id")
                .eq("owner_user_id", owner_user_id)
                .maybeSingle();

        if (pgError) {
            return res.status(500).json({
                success: false,
                message: pgError.message
            });
        }

        if (!pg) {
            return res.status(404).json({
                success: false,
                message: "PG not found"
            });
        }

        const { data: floor, error } =
            await supabase
                .from("floors")
                .insert({
                    pg_id: pg.id,
                    floor_number: Number(floor_number),
                    floor_name:
                        floor_name || `Floor ${floor_number}`
                })
                .select("*")
                .single();

        if (error) {
            return res.status(500).json({
                success: false,
                message: error.message
            });
        }

        return res.status(201).json({
            success: true,
            message: "Floor created successfully",
            floor
        });

    } catch (error) {
        console.error("CREATE FLOOR ERROR:", error);

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
}


/*
=========================================================
HELPER
Calculate monthly due date from joining date.

Example:
Joining: 10/10/2026

First due:
10/11/2026

Next:
10/12/2026

Next:
10/01/2027
=========================================================
*/
function calculateNextDueDate(joinDate, completedPayments) {

    if (!joinDate) {
        return null;
    }

    const join = new Date(joinDate);

    if (Number.isNaN(join.getTime())) {
        return null;
    }

    const today = new Date();

    let dueDate = new Date(
        join.getFullYear(),
        join.getMonth() + 1,
        join.getDate()
    );

    const completed =
        (completedPayments || [])
            .filter(
                (payment) =>
                    payment.status === "COMPLETED" &&
                    payment.due_date
            )
            .map(
                (payment) =>
                    payment.due_date
            );

    while (
        dueDate.toISOString().slice(0, 10) <=
        today.toISOString().slice(0, 10)
    ) {

        const currentDue =
            dueDate.toISOString().slice(0, 10);

        if (!completed.includes(currentDue)) {
            break;
        }

        dueDate = new Date(
            dueDate.getFullYear(),
            dueDate.getMonth() + 1,
            dueDate.getDate()
        );
    }

    return dueDate
        .toISOString()
        .slice(0, 10);
}


/*
=========================================================
GET ROOM DETAILS

THIS IS THE IMPORTANT FIX.

- Never use .single() for residents.
- Never use .single() for payments.
- Every bed is returned.
- Every resident is matched using bed_id.
- Every occupied bed gets resident details.
- Payment information is returned safely.
=========================================================
*/
async function getRoomDetails(req, res) {

    try {

        const { room_id } = req.params;

        console.log(
            "GET ROOM DETAILS:",
            room_id
        );

        /*
        -------------------------------------------------
        1. GET ROOM
        -------------------------------------------------
        */
        const { data: room, error: roomError } =
            await supabase
                .from("rooms")
                .select(`
                    id,
                    room_number,
                    sharing_capacity,
                    floor_id,
                    floors (
                        id,
                        floor_number,
                        floor_name,
                        pg_id
                    )
                `)
                .eq("id", room_id)
                .maybeSingle();

        if (roomError) {

            console.error(
                "ROOM QUERY ERROR:",
                roomError
            );

            return res.status(500).json({
                success: false,
                message:
                    roomError.message
            });
        }

        if (!room) {

            return res.status(404).json({
                success: false,
                message:
                    "Room not found"
            });
        }


        /*
        -------------------------------------------------
        2. GET ALL BEDS
        -------------------------------------------------
        */
        const { data: beds, error: bedsError } =
            await supabase
                .from("beds")
                .select("*")
                .eq("room_id", room_id)
                .order("bed_number", {
                    ascending: true
                });

        if (bedsError) {

            console.error(
                "BEDS QUERY ERROR:",
                bedsError
            );

            return res.status(500).json({
                success: false,
                message:
                    bedsError.message
            });
        }


        /*
        -------------------------------------------------
        3. GET ALL RESIDENTS FOR THIS ROOM
        -------------------------------------------------

        IMPORTANT:
        No .single()
        because a room can have many residents.
        -------------------------------------------------
        */
        const { data: residents, error: residentsError } =
            await supabase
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
                .eq("room_id", room_id)
                .neq("status", "REMOVED");

        if (residentsError) {

            console.error(
                "RESIDENTS QUERY ERROR:",
                residentsError
            );

            return res.status(500).json({
                success: false,
                message:
                    residentsError.message
            });
        }


        /*
        -------------------------------------------------
        4. GET PAYMENTS FOR ALL RESIDENTS
        -------------------------------------------------
        */

        const residentIds =
            (residents || []).map(
                (resident) =>
                    resident.id
            );

        let payments = [];

        if (residentIds.length > 0) {

            const {
                data: paymentData,
                error: paymentsError
            } = await supabase
                .from("resident_payments")
                .select(`
                    id,
                    resident_id,
                    amount,
                    payment_month,
                    status,
                    paid_at,
                    created_at,
                    marked_by,
                    due_date,
                    rejected_at,
                    completed_at
                `)
                .in(
                    "resident_id",
                    residentIds
                )
                .order("due_date", {
                    ascending: false
                });

            if (paymentsError) {

                console.error(
                    "PAYMENTS QUERY ERROR:",
                    paymentsError
                );

                return res.status(500).json({
                    success: false,
                    message:
                        paymentsError.message
                });
            }

            payments =
                paymentData || [];
        }


        /*
        -------------------------------------------------
        5. BUILD EVERY BED
        -------------------------------------------------
        */
        const formattedBeds =
            (beds || []).map((bed) => {

                const resident =
                    (residents || []).find(
                        (r) =>
                            r.bed_id ===
                            bed.id
                    );

                let residentPayments = [];

                if (resident) {

                    residentPayments =
                        payments.filter(
                            (payment) =>
                                payment.resident_id ===
                                resident.id
                        );
                }


                /*
                Find latest completed payments.
                */
                const completedPayments =
                    residentPayments.filter(
                        (payment) =>
                            payment.status ===
                            "COMPLETED"
                    );


                /*
                Calculate next monthly due date.
                */
                let nextDueDate = null;

                if (
                    resident &&
                    resident.join_date
                ) {

                    nextDueDate =
                        calculateNextDueDate(
                            resident.join_date,
                            completedPayments
                        );
                }


                /*
                Find payment record
                for the current due date.
                */
                let currentPayment = null;

                if (
                    nextDueDate
                ) {

                    currentPayment =
                        residentPayments.find(
                            (payment) =>
                                payment.due_date ===
                                nextDueDate
                        );
                }


                /*
                Is payment currently due?
                */
                const today =
                    new Date()
                        .toISOString()
                        .slice(0, 10);

                const paymentDue =
                    nextDueDate &&
                    nextDueDate <=
                    today;


                /*
                Final bed object.
                */
                return {

                    id: bed.id,

                    bed_number:
                        bed.bed_number,

                    status:
                        bed.status,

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
                        null,

                    monthly_rent:
                        resident?.monthly_rent ||
                        null,

                    resident_status:
                        resident?.status ||
                        null,

                    payment_id:
                        currentPayment?.id ||
                        null,

                    payment_status:
                        currentPayment?.status ||
                        (paymentDue
                            ? "PENDING"
                            : null),

                    payment_due_date:
                        nextDueDate,

                    payment_amount:
                        currentPayment?.amount ||
                        resident?.monthly_rent ||
                        null,

                    payment_completed_at:
                        currentPayment?.completed_at ||
                        null,

                    payment_rejected_at:
                        currentPayment?.rejected_at ||
                        null,

                    payment_due:
                        Boolean(paymentDue),

                    payment_action_required:
                        Boolean(
                            paymentDue &&
                            (
                                !currentPayment ||
                                currentPayment.status ===
                                    "PENDING" ||
                                currentPayment.status ===
                                    "REJECTED"
                            )
                        )
                };
            });


        /*
        -------------------------------------------------
        6. RETURN COMPLETE ROOM
        -------------------------------------------------
        */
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
                    room.floor_id,

                floor_number:
                    room.floors?.floor_number ||
                    null,

                floor_name:
                    room.floors?.floor_name ||
                    null,

                pg_id:
                    room.floors?.pg_id ||
                    null
            },

            beds:
                formattedBeds,

            residents:
                residents || []
        });

    } catch (error) {

        console.error(
            "GET ROOM DETAILS FATAL ERROR:",
            error
        );

        return res.status(500).json({
            success: false,
            message:
                error.message ||
                "Failed to load room details"
        });
    }
}


module.exports = {
    getPG,
    getFloors,
    createFloor,
    getRoomDetails
};