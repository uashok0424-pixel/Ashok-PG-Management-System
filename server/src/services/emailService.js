
const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD
    }
});

async function sendOtpEmail(toEmail, otp) {
    try {
        // Verify Gmail SMTP connection
        await transporter.verify();

        console.log("Gmail SMTP connection successful");

        const info = await transporter.sendMail({
            from: `"PG Management System" <${process.env.GMAIL_USER}>`,
            to: toEmail,
            subject: "PG Management System - Verification OTP",
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 500px; margin: auto;">
                    <h2>PG Management System</h2>
                    <p>Your verification OTP is:</p>
                    <h1 style="letter-spacing: 6px;">${otp}</h1>
                    <p>This OTP is valid for 10 minutes.</p>
                    <p>Please do not share this OTP with anyone.</p>
                </div>
            `
        });

        console.log("Email sent:", info.messageId);
        return info;

    } catch (error) {
        console.error("GMAIL SMTP ACTUAL ERROR:", error);
        throw error;
    }
}

module.exports = { sendOtpEmail };
