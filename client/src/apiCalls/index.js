import axios from "axios";

export const BASE_URL = 'http://localhost:5000';
export const url = BASE_URL; // exported in case needed elsewhere

export const axiosInstance = axios.create({
    baseURL: BASE_URL
});

// Attach token dynamically to every request
axiosInstance.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) {
        config.headers.authorization = `Bearer ${token}`;
    }
    return config;
});