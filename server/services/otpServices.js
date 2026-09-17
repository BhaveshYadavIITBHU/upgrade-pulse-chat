const nodemailer = require('nodemailer');
const crypto = require('crypto');

// In-memory store: email -> { otp, expiresAt }
const otpStore = new Map();

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

function generateOTP(email) {
    const otp = crypto.randomInt(100000, 999999).toString();
    const expiresAt = Date.now() + 5 * 60 * 1000; // 5 min TTL
    otpStore.set(email.toLowerCase(), { otp, expiresAt });
    return otp;
}

async function sendOTPEmail(email, otp) {
    const mailOptions = {
        from: `"Pulse Chat" <${process.env.EMAIL_USER}>`,
        to: email,
        subject: 'Pulse Chat - Your Verification Code',
        html: `
            <div style="font-family: Arial, sans-serif; padding: 24px; background: #f8fafc; border-radius: 12px; max-width: 480px; margin: auto;">
                <h2 style="color: #4f46e5; margin-bottom: 8px;">Verify Your Email</h2>
                <p style="color: #475569; font-size: 15px;">Use the verification code below to complete your registration on Pulse Chat:</p>
                <div style="background: #ffffff; border: 2px dashed #6366f1; border-radius: 8px; padding: 16px; text-align: center; margin: 20px 0;">
                    <span style="font-size: 32px; font-weight: 700; letter-spacing: 6px; color: #1e1b4b;">${otp}</span>
                </div>
                <p style="color: #64748b; font-size: 13px;">This code will expire in <b>5 minutes</b>. If you didn't request this code, please ignore this email.</p>
            </div>
        `
    };
    return await transporter.sendMail(mailOptions);
}

function verifyOTP(email, userOtp) {
    const record = otpStore.get(email.toLowerCase());
    if (!record) return { valid: false, message: 'OTP expired or never requested.' };

    if (Date.now() > record.expiresAt) {
        otpStore.delete(email.toLowerCase());
        return { valid: false, message: 'OTP has expired. Please request a new one.' };
    }

    if (record.otp !== String(userOtp).trim()) {
        return { valid: false, message: 'Incorrect OTP entered.' };
    }

    otpStore.delete(email.toLowerCase());
    return { valid: true };
}

module.exports = {
    generateOTP,
    sendOTPEmail,
    verifyOTP
};