import axios from 'axios';

// Use /api to route through Vite's proxy (works over HTTPS on mobile without mixed-content errors)
const getBaseUrl = () => {
    return import.meta.env.VITE_API || '/api';
};

const api = axios.create({
    baseURL: getBaseUrl(),
    withCredentials: true, // Important for cookies
    headers: {
        'Content-Type': 'application/json',
    },
});

export default api;

