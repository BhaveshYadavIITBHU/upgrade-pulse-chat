const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('./../models/user');
const { generateOTP, sendOTPEmail, verifyOTP } = require('../services/otpService');

const getJWT = (userId) => {
    const secretKey = process.env.JWT_SECRET || 'your_super_secret_jwt_key_12345';
    return jwt.sign({ userId }, secretKey, { expiresIn: '1d' });
};

// ==========================================
// 1. SIGNUP WITH OTP
// ==========================================
router.post('/send-signup-otp', async (req, res) => {
    try {
        const { email } = req.body;
        if (!email) return res.status(400).send({ message: 'Email is required', success: false });

        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return res.status(400).send({ message: 'User already exists with this email. Please Login.', success: false });
        }

        const otp = generateOTP(email);
        await sendOTPEmail(email, otp);

        res.status(200).send({ message: 'Verification OTP sent to your email', success: true });
    } catch (error) {
        res.status(500).send({ message: error.message, success: false });
    }
});

router.post('/verify-and-signup', async (req, res) => {
    try {
        const { firstname, lastname, email, password, otp } = req.body;

        const verification = verifyOTP(email, otp);
        if (!verification.valid) {
            return res.status(400).send({ message: verification.message, success: false });
        }

        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return res.status(400).send({ message: 'User already exists', success: false });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = new User({ firstname, lastname, email, password: hashedPassword });
        const savedUser = await newUser.save();

        const token = getJWT(savedUser._id);
        res.status(201).send({ message: 'Account verified & logged in!', success: true, token });
    } catch (error) {
        res.status(500).send({ message: error.message, success: false });
    }
});

// ==========================================
// 2. PASSWORDLESS LOGIN WITH OTP
// ==========================================
router.post('/send-login-otp', async (req, res) => {
    try {
        const { email } = req.body;
        if (!email) return res.status(400).send({ message: 'Email is required', success: false });

        const user = await User.findOne({ email });
        if (!user) {
            return res.status(404).send({ message: 'No account found with this email. Please Sign Up first.', success: false });
        }

        const otp = generateOTP(email);
        await sendOTPEmail(email, otp);

        res.status(200).send({ message: 'Login OTP sent to your email', success: true });
    } catch (error) {
        res.status(500).send({ message: error.message, success: false });
    }
});

router.post('/verify-and-login', async (req, res) => {
    try {
        const { email, otp } = req.body;

        const verification = verifyOTP(email, otp);
        if (!verification.valid) {
            return res.status(400).send({ message: verification.message, success: false });
        }

        const user = await User.findOne({ email });
        if (!user) {
            return res.status(404).send({ message: 'User does not exist', success: false });
        }

        const token = getJWT(user._id);
        res.status(200).send({ message: 'Logged in successfully!', success: true, token });
    } catch (error) {
        res.status(500).send({ message: error.message, success: false });
    }
});

// Standard Password Login (Backup)
router.post('/login', async (req, res) => {
    try {
        const user = await User.findOne({ email: req.body.email });
        if (!user) return res.send({ message: 'User does not exist', success: false });

        const isValid = await bcrypt.compare(req.body.password, user.password);
        if (!isValid) return res.send({ message: 'Invalid password', success: false });

        const token = getJWT(user._id);
        res.send({ message: 'User logged in successfully', success: true, token });
    } catch (error) {
        res.send({ message: error.message, success: false });
    }
});

module.exports = router;