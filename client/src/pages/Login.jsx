
import { useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";

const API = `${import.meta.env.VITE_API_URL}/api/auth`;

function Login() {
  const navigate = useNavigate();

  // Login states
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Forgot password states
  const [mode, setMode] = useState("login");
  const [otp, setOtp] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [devOtp, setDevOtp] = useState("");
  const [message, setMessage] = useState("");

  // =====================================================
  // LOGIN
  // =====================================================

  const handleLogin = async (e) => {
    e.preventDefault();

    setError("");
    setLoading(true);

    localStorage.removeItem("adminToken");
    localStorage.removeItem("admin");
    localStorage.removeItem("ownerToken");
    localStorage.removeItem("owner");

    try {
      // Try Admin Login
      try {
        const adminResponse = await axios.post(
          `${API}/admin/login`,
          {
            email: email.trim(),
            password,
          }
        );

        if (adminResponse.data.success) {
          localStorage.setItem(
            "adminToken",
            adminResponse.data.token
          );

          localStorage.setItem(
            "admin",
            JSON.stringify(adminResponse.data.admin)
          );

          navigate("/admin/dashboard");
          return;
        }
      } catch (adminError) {
        // Continue to Owner Login
      }

      // Try PG Owner Login
      try {
        const ownerResponse = await axios.post(
          `${API}/owner/login`,
          {
            email: email.trim(),
            password,
          }
        );

        if (ownerResponse.data.success) {
          const ownerData = ownerResponse.data.owner;

          localStorage.setItem(
            "ownerToken",
            ownerResponse.data.token
          );

          localStorage.setItem(
            "owner",
            JSON.stringify({
              ...ownerData,
              setup_completed:
                ownerResponse.data.setup_completed,
            })
          );

          if (ownerResponse.data.setup_completed === false) {
            navigate("/owner/setup");
            return;
          }

          navigate("/owner/dashboard");
          return;
        }
      } catch (ownerError) {
        // Both login attempts failed
      }

      setError("Invalid email or password.");
    } catch (err) {
      console.error("Login error:", err);
      setError("Cannot connect to server.");
    } finally {
      setLoading(false);
    }
  };

  // =====================================================
  // STEP 1: SEND FORGOT PASSWORD OTP
  // =====================================================

  const handleSendOtp = async (e) => {
    e.preventDefault();

    setError("");
    setMessage("");
    setDevOtp("");
    setLoading(true);

    try {
      const response = await axios.post(
        `${API}/forgot-password`,
        {
          email: email.trim(),
        }
      );

      if (response.data.success) {
        setMessage(response.data.message);
        setDevOtp(response.data.dev_otp || "");
        setMode("verify");
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to send OTP. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // =====================================================
  // STEP 2: VERIFY OTP
  // =====================================================

  const handleVerifyOtp = async (e) => {
    e.preventDefault();

    setError("");
    setMessage("");
    setLoading(true);

    try {
      const response = await axios.post(
        `${API}/verify-otp`,
        {
          email: email.trim(),
          otp: otp.trim(),
        }
      );

      if (response.data.success) {
        setResetToken(response.data.reset_token);
        setMessage("OTP verified successfully.");
        setMode("reset");
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Invalid or expired OTP."
      );
    } finally {
      setLoading(false);
    }
  };

  // =====================================================
  // STEP 3: RESET PASSWORD
  // =====================================================

  const handleResetPassword = async (e) => {
    e.preventDefault();

    setError("");
    setMessage("");

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (newPassword.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    setLoading(true);

    try {
      const response = await axios.post(
        `${API}/reset-password`,
        {
          email: email.trim(),
          reset_token: resetToken,
          new_password: newPassword,
        }
      );

      if (response.data.success) {
        setMessage(
          "Password reset successfully! You can now login."
        );

        setPassword("");
        setOtp("");
        setNewPassword("");
        setConfirmPassword("");
        setResetToken("");
        setDevOtp("");

        setMode("login");
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to reset password. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // =====================================================
  // BACK TO LOGIN
  // =====================================================

  const backToLogin = () => {
    setMode("login");
    setError("");
    setMessage("");
    setOtp("");
    setResetToken("");
    setNewPassword("");
    setConfirmPassword("");
    setDevOtp("");
  };

  // =====================================================
  // UI
  // =====================================================

  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center px-4 py-8">

      <div className="w-full max-w-md bg-white shadow-lg rounded-xl p-8">

        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-800">
            PG Management System
          </h1>

          <p className="text-gray-500 mt-2">
            {mode === "login" && "Admin / PG Owner Login"}
            {mode === "forgot" && "Forgot Password"}
            {mode === "verify" && "Verify OTP"}
            {mode === "reset" && "Create New Password"}
          </p>
        </div>

        {error && (
          <div className="bg-red-100 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-5">
            {error}
          </div>
        )}

        {message && (
          <div className="bg-green-100 border border-green-200 text-green-700 px-4 py-3 rounded-lg mb-5">
            {message}
          </div>
        )}

        {/* LOGIN FORM */}

        {mode === "login" && (
          <>
            <form onSubmit={handleLogin} className="space-y-5">

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Email
                </label>

                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email"
                  required
                  autoComplete="email"
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Password
                </label>

                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                  autoComplete="current-password"
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-lg transition disabled:opacity-60"
              >
                {loading ? "Logging in..." : "Login"}
              </button>

            </form>

            <div className="text-center mt-6">
              <button
                type="button"
                onClick={() => {
                  setMode("forgot");
                  setError("");
                  setMessage("");
                }}
                className="text-blue-600 hover:underline font-medium"
              >
                Forgot Password?
              </button>
            </div>

            <div className="mt-6 bg-blue-50 border border-blue-100 rounded-lg p-4">
              <p className="text-xs text-blue-700 text-center">
                Use your registered Admin or PG Owner credentials to continue.
              </p>
            </div>
          </>
        )}

        {/* FORGOT PASSWORD FORM */}

        {mode === "forgot" && (
          <form onSubmit={handleSendOtp} className="space-y-5">

            <p className="text-sm text-gray-600">
              Enter your registered email address. We will generate a password reset OTP.
            </p>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Registered Email
              </label>

              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your registered email"
                required
                className="w-full border border-gray-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-lg disabled:opacity-60"
            >
              {loading ? "Generating OTP..." : "Send OTP"}
            </button>

            <button
              type="button"
              onClick={backToLogin}
              className="w-full text-gray-600 hover:text-blue-600"
            >
              Back to Login
            </button>

          </form>
        )}

        {/* OTP VERIFICATION FORM */}

        {mode === "verify" && (
          <form onSubmit={handleVerifyOtp} className="space-y-5">

            <p className="text-sm text-gray-600">
              Enter the six-digit OTP for {email}.
            </p>

            {devOtp && (
              <div className="bg-yellow-50 border border-yellow-300 rounded-lg p-3">
                <p className="text-xs text-yellow-800 font-semibold">
                  Development OTP
                </p>
                <p className="text-xl font-bold tracking-widest text-center text-yellow-900">
                  {devOtp}
                </p>
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Enter OTP
              </label>

              <input
                type="text"
                value={otp}
                onChange={(e) =>
                  setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="Enter 6-digit OTP"
                maxLength={6}
                required
                className="w-full border border-gray-300 rounded-lg px-4 py-3 text-center text-xl tracking-widest outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <button
              type="submit"
              disabled={loading || otp.length !== 6}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-lg disabled:opacity-60"
            >
              {loading ? "Verifying..." : "Verify OTP"}
            </button>

            <button
              type="button"
              onClick={backToLogin}
              className="w-full text-gray-600 hover:text-blue-600"
            >
              Back to Login
            </button>

          </form>
        )}

        {/* RESET PASSWORD FORM */}

        {mode === "reset" && (
          <form onSubmit={handleResetPassword} className="space-y-5">

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                New Password
              </label>

              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
                minLength={8}
                required
                autoComplete="new-password"
                className="w-full border border-gray-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Confirm New Password
              </label>

              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                minLength={8}
                required
                autoComplete="new-password"
                className="w-full border border-gray-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-green-600 hover:bg-green-700 text-white font-semibold py-3 rounded-lg disabled:opacity-60"
            >
              {loading ? "Resetting Password..." : "Reset Password"}
            </button>

            <button
              type="button"
              onClick={backToLogin}
              className="w-full text-gray-600 hover:text-blue-600"
            >
              Back to Login
            </button>

          </form>
        )}

      </div>
    </div>
  );
}

export default Login;
