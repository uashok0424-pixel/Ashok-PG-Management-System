const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const supabase = require("../config/supabase");

const adminLogin = async (req, res) => {
  try {
    const { email, password } = req.body;

    console.log("========== ADMIN LOGIN ==========");
    console.log("EMAIL:", email);

    // Check whether the user exists at all
    const { data: user, error: userError } = await supabase
      .from("users")
      .select("id, email, full_name, role, status, password_hash")
      .eq("email", email.trim().toLowerCase())
      .maybeSingle();

    console.log("USER FOUND:", user ? "YES" : "NO");
    console.log("USER ERROR:", userError);

    if (userError) {
      return res.status(500).json({
        success: false,
        message: "Database error while finding user",
        error: userError.message,
      });
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User not found",
      });
    }

    console.log("USER EMAIL:", user.email);
    console.log("USER ROLE:", user.role);
    console.log("USER STATUS:", user.status);

    // Check admin role/status separately
    if (user.role !== "ADMIN") {
      return res.status(401).json({
        success: false,
        message: "User is not an admin",
      });
    }

    if (user.status !== "ACTIVE") {
      return res.status(401).json({
        success: false,
        message: "Admin account is not active",
      });
    }

    // Check password
    const passwordMatch = await bcrypt.compare(
      password,
      user.password_hash
    );

    console.log("PASSWORD MATCH:", passwordMatch);

    if (!passwordMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid password",
      });
    }

    // JWT secret check
    if (!process.env.JWT_SECRET) {
      console.error("JWT_SECRET is missing");

      return res.status(500).json({
        success: false,
        message: "JWT configuration error",
      });
    }

    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        role: user.role,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "1d",
      }
    );

    console.log("LOGIN SUCCESS");

    return res.status(200).json({
      success: true,
      message: "Admin login successful",
      token,
      admin: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
        status: user.status,
      },
    });

  } catch (error) {
    console.error("Admin login error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

module.exports = {
  adminLogin,
};