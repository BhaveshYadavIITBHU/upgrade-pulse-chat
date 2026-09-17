import { axiosInstance } from './index';

export const createNewMessage = async (message) => {
    try {
        const response = await axiosInstance.post('/api/message/new-message', message);
        return response.data;
    } catch (error) {
        return error.response ? error.response.data : error;
    }
};

export const getAllMessages = async (chatId, cursor = '') => {
    try {
        const endpoint = cursor
            ? `/api/message/get-all-messages/${chatId}?cursor=${encodeURIComponent(cursor)}`
            : `/api/message/get-all-messages/${chatId}`;
        const response = await axiosInstance.get(endpoint);
        return response.data;
    } catch (error) {
        return error.response ? error.response.data : error;
    }
};

export const markMessagesAsRead = async (chatId) => {
    try {
        const response = await axiosInstance.put('/api/message/mark-messages-as-read', { chatId });
        return response.data;
    } catch (error) {
        return error.response ? error.response.data : error;
    }
};