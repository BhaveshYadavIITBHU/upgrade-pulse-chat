import { axiosInstance } from './index';

// Signup OTP calls
export const sendSignupOtp = async (email) => {
    try {
        const response = await axiosInstance.post('/api/auth/send-signup-otp', { email });
        return response.data;
    } catch (error) {
        return error.response ? error.response.data : error;
    }
};

export const verifyAndSignup = async (userData) => {
    try {
        const response = await axiosInstance.post('/api/auth/verify-and-signup', userData);
        return response.data;
    } catch (error) {
        return error.response ? error.response.data : error;
    }
};

// Login OTP calls
export const sendLoginOtp = async (email) => {
    try {
        const response = await axiosInstance.post('/api/auth/send-login-otp', { email });
        return response.data;
    } catch (error) {
        return error.response ? error.response.data : error;
    }
};

export const verifyAndLogin = async (loginData) => {
    try {
        const response = await axiosInstance.post('/api/auth/verify-and-login', loginData);
        return response.data;
    } catch (error) {
        return error.response ? error.response.data : error;
    }
};

export const loginUser = async (user) => {
    try {
        const response = await axiosInstance.post('/api/auth/login', user);
        return response.data;
    } catch (error) {
        return error.response ? error.response.data : error;
    }
};