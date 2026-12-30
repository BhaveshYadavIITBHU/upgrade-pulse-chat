const nodemailer = require('nodemailer');
const crypto = require('crypto');
const { waitForRedis } = require('../config/redis');

const OTP_TTL_SECONDS = 5 * 60;
const MAX_OTP_ATTEMPTS = 5;

// Fallback in-memory store used only when REDIS_URL is not configured
const otpStore = new Map();

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

function hashOtp(otp) {
    return crypto.createHash('sha256').update(String(otp)).digest('hex');
}

function getOtpKey(email) {
    return `otp:${String(email).trim().toLowerCase()}`;
}

async function generateOTP(email) {
    // Upper bound is exclusive in crypto.randomInt -> includes 999999
    const otp = crypto.randomInt(100000, 1000000).toString();
    const record = {
        hash: hashOtp(otp),
        attempts: 0,
        expiresAt: Date.now() + OTP_TTL_SECONDS * 1000
    };
    const key = getOtpKey(email);

    const redis = await waitForRedis();
    if (redis) {
        await redis.set(key, JSON.stringify(record), { EX: OTP_TTL_SECONDS });
    } else {
        otpStore.set(key, record);
    }
    return otp;
}

async function sendOTPEmail(email, otp) {
    const mailOptions = {
        from: '"Pulse Chat" <' + process.env.EMAIL_USER + '>',
        to: email,
        subject: 'Pulse Chat - Your Verification Code',
        html:
            '<div style="font-family: Arial, sans-serif; padding: 24px; background: #f8fafc; border-radius: 12px; max-width: 480px; margin: auto;">' +
            '<h2 style="color: #4f46e5;">Verify Your Email</h2>' +
            '<p>Use the code below to complete verification:</p>' +
            '<div style="background: #ffffff; border: 2px dashed #6366f1; border-radius: 8px; padding: 16px; text-align: center; margin: 20px 0;">' +
            '<span style="font-size: 32px; font-weight: 700; letter-spacing: 6px; color: #1e1b4b;">' + otp + '</span>' +
            '</div><p>Expires in 5 minutes.</p></div>'
    };
    return await transporter.sendMail(mailOptions);
}

async function verifyOTP(email, userOtp) {
    if (!email || !userOtp) {
        return { valid: false, message: 'Email and OTP are required.' };
    }

    const key = getOtpKey(email);
    const redis = await waitForRedis();
    let record = null;

    if (redis) {
        const raw = await redis.get(key);
        record = raw ? JSON.parse(raw) : null;
    } else {
        record = otpStore.get(key) || null;
    }

    if (!record) {
        return { valid: false, message: 'OTP expired or never requested.' };
    }

    if (Date.now() > record.expiresAt) {
        if (redis) await redis.del(key);
        else otpStore.delete(key);
        return { valid: false, message: 'OTP has expired.' };
    }

    if (record.attempts >= MAX_OTP_ATTEMPTS) {
        if (redis) await redis.del(key);
        else otpStore.delete(key);
        return { valid: false, message: 'Too many invalid attempts. Please request a new OTP.' };
    }

    const providedHash = hashOtp(String(userOtp).trim());
    const hashesMatch =
        providedHash.length === record.hash.length &&
        crypto.timingSafeEqual(Buffer.from(providedHash), Buffer.from(record.hash));

    if (!hashesMatch) {
        record.attempts += 1;
        if (record.attempts >= MAX_OTP_ATTEMPTS) {
            if (redis) await redis.del(key);
            else otpStore.delete(key);
            return { valid: false, message: 'Too many invalid attempts. Please request a new OTP.' };
        }
        if (redis) {
            const remainingSec = Math.max(1, Math.ceil((record.expiresAt - Date.now()) / 1000));
            await redis.set(key, JSON.stringify(record), { EX: remainingSec });
        } else {
            otpStore.set(key, record);
        }
        return { valid: false, message: 'Incorrect OTP entered.' };
    }

    if (redis) await redis.del(key);
    else otpStore.delete(key);
    return { valid: true };
}

module.exports = { generateOTP, sendOTPEmail, verifyOTP };
