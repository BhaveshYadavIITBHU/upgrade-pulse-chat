require('dotenv').config({ path: './config.env' });
const { generateOTP, sendOTPEmail, verifyOTP } = require('./services/otpService');

async function testFullOTPFlow() {
    const testEmail = process.env.EMAIL_USER;

    console.log("--- 1. Generating 6-Digit Numeric OTP ---");
    const otp = generateOTP(testEmail);
    console.log(`Generated OTP: ${otp} (Type: ${typeof otp}, Length: ${otp.length})`);

    console.log("\n--- 2. Sending OTP to Email ---");
    try {
        await sendOTPEmail(testEmail, otp);
        console.log(`OTP successfully emailed to ${testEmail}! Check your inbox.`);
    } catch (err) {
        console.error("Failed to send OTP email:", err);
        return;
    }

    console.log("\n--- 3. Testing Verification Matching ---");
    const wrongAttempt = verifyOTP(testEmail, "000000");
    console.log("Testing with wrong OTP (000000) -> Valid:", wrongAttempt.valid);

    const correctAttempt = verifyOTP(testEmail, otp);
    console.log("Testing with generated OTP (" + otp + ") -> Valid:", correctAttempt.valid);

    const replayAttempt = verifyOTP(testEmail, otp);
    console.log("Testing Replay (Same OTP again) -> Valid:", replayAttempt.valid);
}

testFullOTPFlow();