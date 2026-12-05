const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const supabase = require("../config/supabase");
const { sendOtpEmail } = require("../services/emailService");

const router = express.Router();


// =====================================================
// SUPER ADMIN LOGIN
// =====================================================

router.post("/admin/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        // Validate input
        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        // Find admin
        const { data: admin, error } = await supabase
            .from("users")
            .select("*")
            .eq("email", normalizedEmail)
            .eq("role", "SUPER_ADMIN")
            .single();

        if (error || !admin) {
            return res.status(401).json({
                success: false,
                message: "Invalid admin email or password"
            });
        }

        // Check status
        if (admin.status !== "ACTIVE") {
            return res.status(403).json({
                success: false,
                message: "Admin account is not active"
            });
        }

        // Compare password
        const passwordMatch = await bcrypt.compare(
            password,
            admin.password_hash
        );

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid admin email or password"
            });
        }

        // Create JWT
        const token = jwt.sign(
            {
                userId: admin.id,
                email: admin.email,
                role: admin.role
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "1d"
            }
        );

        return res.status(200).json({
            success: true,
            message: "Admin login successful",
            token,
            admin: {
                id: admin.id,
                full_name: admin.full_name,
                email: admin.email,
                role: admin.role,
                status: admin.status
            }
        });

    } catch (error) {
        console.error("ADMIN LOGIN ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
});


// =====================================================
// PG OWNER REGISTRATION
// =====================================================

router.post("/owner/register", async (req, res) => {
    try {
        const {
            full_name,
            email,
            password
        } = req.body;

        // ---------------------------------------------
        // Validate input
        // ---------------------------------------------

        if (!full_name || !email || !password) {
            return res.status(400).json({
                success: false,
                message: "Full name, email and password are required"
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                message: "Password must contain at least 8 characters"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        // ---------------------------------------------
        // Check duplicate email
        // ---------------------------------------------

        const { data: existingUser, error: existingUserError } =
            await supabase
                .from("users")
                .select("id, email, role, status")
                .eq("email", normalizedEmail)
                .maybeSingle();

        if (existingUserError) {
            console.error(
                "Existing user check error:",
                existingUserError
            );

            return res.status(500).json({
                success: false,
                message: "Unable to check email"
            });
        }

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists"
            });
        }

        // ---------------------------------------------
        // Hash password
        // ---------------------------------------------

        const passwordHash = await bcrypt.hash(password, 10);

        // ---------------------------------------------
        // Create PG Owner
        // ---------------------------------------------

        const { data: owner, error: ownerError } =
            await supabase
                .from("users")
                .insert({
                    full_name: full_name.trim(),
                    email: normalizedEmail,
                    password_hash: passwordHash,
                    role: "PG_OWNER",
                    status: "PENDING"
                })
                .select(
                    "id, full_name, email, role, status, created_at"
                )
                .single();

        if (ownerError) {
            console.error(
                "Owner creation error:",
                ownerError
            );

            return res.status(500).json({
                success: false,
                message: "Unable to create PG owner account",
                error: ownerError.message
            });
        }

        // ---------------------------------------------
        // Create ₹1500 subscription record
        // ---------------------------------------------

        const { data: subscription, error: subscriptionError } =
            await supabase
                .from("owner_subscriptions")
                .insert({
                    owner_user_id: owner.id,
                    amount: 1500.00,
                    status: "PENDING"
                })
                .select(
                    "id, owner_user_id, amount, status, created_at"
                )
                .single();

        // ---------------------------------------------
        // Rollback owner if subscription creation fails
        // ---------------------------------------------

        if (subscriptionError) {
            console.error(
                "Subscription creation error:",
                subscriptionError
            );

            await supabase
                .from("users")
                .delete()
                .eq("id", owner.id);

            return res.status(500).json({
                success: false,
                message: "Unable to create subscription record",
                error: subscriptionError.message
            });
        }

        // ---------------------------------------------
        // Success
        // ---------------------------------------------

        return res.status(201).json({
            success: true,
            message:
                "PG Owner registered successfully. Please submit ₹1500 payment and receipt.",

            owner: {
                id: owner.id,
                full_name: owner.full_name,
                email: owner.email,
                role: owner.role,
                status: owner.status
            },

            subscription: {
                id: subscription.id,
                amount: subscription.amount,
                status: subscription.status,
                created_at: subscription.created_at
            }
        });

    } catch (error) {
        console.error(
            "OWNER REGISTRATION ERROR:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
});


// =====================================================
// PG OWNER LOGIN
// =====================================================

router.post("/owner/login", async (req, res) => {
    try {
        const {
            email,
            password
        } = req.body;

        // Validate
        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        // Find PG Owner
        const { data: owner, error: ownerError } =
            await supabase
                .from("users")
                .select("*")
                .eq("email", normalizedEmail)
                .eq("role", "PG_OWNER")
                .single();

        if (ownerError || !owner) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        // ---------------------------------------------
        // Check owner status
        // ---------------------------------------------

        if (owner.status === "PENDING") {
            return res.status(403).json({
                success: false,
                message:
                    "Your PG Owner account is pending Super Admin approval."
            });
        }

        if (owner.status === "REJECTED") {
            return res.status(403).json({
                success: false,
                message:
                    "Your PG Owner account has been rejected."
            });
        }

        if (owner.status !== "ACTIVE") {
            return res.status(403).json({
                success: false,
                message:
                    "Your PG Owner account is not active."
            });
        }

        // ---------------------------------------------
        // Check password
        // ---------------------------------------------

        const passwordMatch = await bcrypt.compare(
            password,
            owner.password_hash
        );

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        // ---------------------------------------------
        // Create JWT
        // ---------------------------------------------

        const token = jwt.sign(
            {
                userId: owner.id,
                email: owner.email,
                role: owner.role
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "1d"
            }
        );

        // ---------------------------------------------
        // Check PG setup
        // ---------------------------------------------

        const { data: pg, error: pgError } =
            await supabase
                .from("pgs")
                .select("id, name, address, setup_completed")
                .eq("owner_user_id", owner.id)
                .maybeSingle();

        if (pgError) {
            console.error(
                "PG check error:",
                pgError
            );

            return res.status(500).json({
                success: false,
                message: "Unable to check PG setup"
            });
        }

        return res.status(200).json({
            success: true,
            message: "PG Owner login successful",
            token,

            owner: {
                id: owner.id,
                full_name: owner.full_name,
                email: owner.email,
                role: owner.role,
                status: owner.status
            },

            pg: pg || null,

            setup_completed:
                pg ? pg.setup_completed : false
        });

    } catch (error) {
        console.error(
            "OWNER LOGIN ERROR:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
});

// ======================================================
// FORGOT PASSWORD - SEND OTP
// ======================================================

router.post("/forgot-password", async (req, res) => {
    try {
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({
                success: false,
                message: "Email is required"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        // Find registered user
        const { data: user, error: userError } = await supabase
            .from("users")
            .select("id, email, role, status")
            .eq("email", normalizedEmail)
            .single();

        if (userError || !user) {
            return res.status(404).json({
                success: false,
                message: "No registered account found with this email"
            });
        }

        // Generate 6-digit OTP
        const otp = Math.floor(
            100000 + Math.random() * 900000
        ).toString();

        // Hash OTP before storing
        const otpHash = crypto
            .createHash("sha256")
            .update(otp)
            .digest("hex");

        // OTP valid for 10 minutes
        const expiresAt = new Date(
            Date.now() + 10 * 60 * 1000
        ).toISOString();

        // Remove previous OTPs for this user
        await supabase
            .from("password_reset_otps")
            .delete()
            .eq("user_id", user.id);

        // Store new OTP
        const { error: otpError } = await supabase
            .from("password_reset_otps")
            .insert({
                user_id: user.id,
                email: user.email,
                otp_hash: otpHash,
                expires_at: expiresAt,
                verified: false
            });

       if (otpError) {
    console.error("OTP database error:", otpError);

    return res.status(500).json({
        success: false,
        message: "Unable to create password reset request",
        error: otpError.message,
        details: otpError.details,
        hint: otpError.hint
    });
}

       // DEVELOPMENT MODE
if (process.env.NODE_ENV === "development") {
    console.log("DEVELOPMENT PASSWORD RESET OTP:", otp);

    return res.json({
        success: true,
        message: "Password reset OTP generated successfully",
        dev_otp: otp
    });
}

// PRODUCTION MODE
await sendOtpEmail(user.email, otp);

return res.json({
    success: true,
    message: "OTP sent successfully to your registered email"
});

} catch (error) {
    console.error("FORGOT PASSWORD ERROR:", error);

    return res.status(500).json({
        success: false,
        message: "Failed to send password reset OTP"
    });
}
});


// ======================================================
// VERIFY OTP
// ======================================================

router.post("/verify-otp", async (req, res) => {
    try {
        const { email, otp } = req.body;

        if (!email || !otp) {
            return res.status(400).json({
                success: false,
                message: "Email and OTP are required"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const { data: resetRecord, error } = await supabase
            .from("password_reset_otps")
            .select("*")
            .eq("email", normalizedEmail)
            .eq("verified", false)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();

        if (error) {
            throw error;
        }

        if (!resetRecord) {
            return res.status(400).json({
                success: false,
                message: "Invalid or expired OTP"
            });
        }

        // Check expiry
        if (
            new Date(resetRecord.expires_at).getTime() <
            Date.now()
        ) {
            return res.status(400).json({
                success: false,
                message: "OTP has expired"
            });
        }

        // Hash entered OTP
        const enteredOtpHash = crypto
            .createHash("sha256")
            .update(otp.toString())
            .digest("hex");

        if (enteredOtpHash !== resetRecord.otp_hash) {
            return res.status(400).json({
                success: false,
                message: "Invalid OTP"
            });
        }

        // Mark OTP as verified
        const { error: updateError } = await supabase
            .from("password_reset_otps")
            .update({
                verified: true
            })
            .eq("id", resetRecord.id);

        if (updateError) {
            throw updateError;
        }

        return res.json({
            success: true,
            message: "OTP verified successfully",
            reset_token: resetRecord.id
        });

    } catch (error) {
        console.error("VERIFY OTP ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to verify OTP"
        });
    }
});


// ======================================================
// RESET PASSWORD
// ======================================================

router.post("/reset-password", async (req, res) => {
    try {
        const {
            email,
            reset_token,
            new_password
        } = req.body;

        if (!email || !reset_token || !new_password) {
            return res.status(400).json({
                success: false,
                message:
                    "Email, reset token and new password are required"
            });
        }

        if (new_password.length < 8) {
            return res.status(400).json({
                success: false,
                message:
                    "New password must be at least 8 characters"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        // Find verified reset request
        const { data: resetRecord, error: resetError } =
            await supabase
                .from("password_reset_otps")
                .select("*")
                .eq("id", reset_token)
                .eq("email", normalizedEmail)
                .eq("verified", true)
                .single();

        if (resetError || !resetRecord) {
            return res.status(400).json({
                success: false,
                message: "Invalid password reset request"
            });
        }

        // Check reset request expiry
        if (
            new Date(resetRecord.expires_at).getTime() <
            Date.now()
        ) {
            return res.status(400).json({
                success: false,
                message: "Password reset request has expired"
            });
        }

        // Hash new password
        const passwordHash = await bcrypt.hash(
            new_password,
            10
        );

        // Update user's password
        const { error: passwordError } = await supabase
            .from("users")
            .update({
                password_hash: passwordHash
            })
            .eq("id", resetRecord.user_id);

        if (passwordError) {
            throw passwordError;
        }

        // Delete used reset record
        await supabase
            .from("password_reset_otps")
            .delete()
            .eq("id", resetRecord.id);

        return res.json({
            success: true,
            message:
                "Password reset successfully. You can now login with your new password."
        });

    } catch (error) {
        console.error("RESET PASSWORD ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to reset password"
        });
    }
});
// =====================================================
// NEW USER REGISTRATION - SEND OTP
// =====================================================

router.post("/register/send-otp", async (req, res) => {
    try {
        const { full_name, email } = req.body;

        if (!full_name || !email) {
            return res.status(400).json({
                success: false,
                message: "Full name and email are required"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        // Check whether email is already registered
        const { data: existingUser, error: userError } = await supabase
            .from("users")
            .select("id, email")
            .eq("email", normalizedEmail)
            .maybeSingle();

        if (userError) {
            throw userError;
        }

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists"
            });
        }

        // Generate 6-digit OTP
        const otp = crypto
            .randomInt(100000, 1000000)
            .toString();

        // Hash OTP before storing it
        const otpHash = crypto
            .createHash("sha256")
            .update(otp)
            .digest("hex");

        // Remove previous OTPs for this email
        await supabase
            .from("registration_otps")
            .delete()
            .eq("email", normalizedEmail);

        // OTP valid for 10 minutes
        const expiresAt = new Date(
            Date.now() + 10 * 60 * 1000
        ).toISOString();

        const { error: insertError } = await supabase
            .from("registration_otps")
            .insert({
                full_name: full_name.trim(),
                email: normalizedEmail,
                otp_hash: otpHash,
                expires_at: expiresAt
            });

        if (insertError) {
            console.error(
                "REGISTRATION OTP INSERT ERROR:",
                insertError
            );

            return res.status(500).json({
                success: false,
                message: "Unable to create registration OTP",
                error: insertError.message
            });
        }

        // Send OTP through your existing email service
        // DEVELOPMENT MODE: Return OTP locally instead of sending email
if (process.env.NODE_ENV === "development") {
    console.log("DEVELOPMENT REGISTRATION OTP:", otp);

    return res.json({
        success: true,
        message: "Registration OTP generated successfully",
        dev_otp: otp
    });
}

// PRODUCTION MODE: Send OTP through email
await sendOtpEmail(normalizedEmail, otp);

return res.json({
    success: true,
    message: "Registration OTP sent successfully"
});

        } catch (error) {
        console.error("SEND REGISTRATION OTP ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to send registration OTP",
            error: error.message || String(error),
            code: error.code || null,
            details: error.details || null
        });
    }
});

// =====================================================
// NEW USER REGISTRATION - VERIFY OTP & CREATE ACCOUNT
// =====================================================

router.post("/register/verify-otp", async (req, res) => {
    try {
        const {
            full_name,
            email,
            otp,
            password
        } = req.body;

        if (!full_name || !email || !otp || !password) {
            return res.status(400).json({
                success: false,
                message:
                    "Full name, email, OTP and password are required"
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                message:
                    "Password must be at least 8 characters"
            });
        }

        const normalizedEmail =
            email.trim().toLowerCase();

        // Check whether email is already registered
        const {
            data: existingUser,
            error: existingUserError
        } = await supabase
            .from("users")
            .select("id")
            .eq("email", normalizedEmail)
            .maybeSingle();

        if (existingUserError) {
            throw existingUserError;
        }

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message:
                    "An account with this email already exists"
            });
        }

        // Find latest OTP
        const {
            data: otpRecord,
            error: otpError
        } = await supabase
            .from("registration_otps")
            .select("*")
            .eq("email", normalizedEmail)
            .eq("verified", false)
            .order("created_at", {
                ascending: false
            })
            .limit(1)
            .maybeSingle();

        if (otpError) {
            throw otpError;
        }

        if (!otpRecord) {
            return res.status(400).json({
                success: false,
                message:
                    "No valid registration OTP found"
            });
        }

        // Check OTP expiry
        if (
            new Date(otpRecord.expires_at)
            <= new Date()
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "OTP has expired. Please request a new OTP."
            });
        }

        // Hash submitted OTP
        const submittedOtpHash =
            crypto
                .createHash("sha256")
                .update(otp.toString())
                .digest("hex");

        // Compare OTP
        if (
            submittedOtpHash !==
            otpRecord.otp_hash
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid OTP"
            });
        }

        // Hash password
        const passwordHash =
            await bcrypt.hash(password, 10);

        // Create user account
        const {
            data: newUser,
            error: createUserError
        } = await supabase
            .from("users")
            .insert({
                full_name:
                    full_name.trim(),

                email:
                    normalizedEmail,

                password_hash:
                    passwordHash,

                role:
                    "PG_OWNER",

                status:
                    "PENDING"
            })
            .select(
                "id, full_name, email, role, status, created_at"
            )
            .single();

        if (createUserError) {
            throw createUserError;
        }

        // Mark OTP as verified
        await supabase
            .from("registration_otps")
            .update({
                verified: true
            })
            .eq("id", otpRecord.id);

        return res.status(201).json({
            success: true,
            message:
                "Registration successful. Your account is pending admin approval.",
            user: newUser
        });

    } catch (error) {
        console.error(
            "VERIFY REGISTRATION OTP ERROR:",
            error
        );

        return res.status(500).json({
            success: false,
            message:
                "Failed to complete registration",
            error: error.message
        });
    }
    
});
module.exports = router;