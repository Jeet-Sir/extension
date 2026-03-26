import axios from 'axios';
import { FILE_EDIT_API_URL } from '../config';

// Base URL handled centrally in config.js
const API_BASE_URL = FILE_EDIT_API_URL;

// Create axios instance with config
const api = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'multipart/form-data',
    },
});

// File compression API
export const compressFile = async (formData) => {
    const response = await api.post('/compress', formData);
    return response.data;
};

// File conversion API
export const convertFile = async (formData) => {
    const response = await api.post('/convert', formData);
    return response.data;
};

// Image resize API
export const resizeImage = async (formData) => {
    const response = await api.post('/resize', formData);
    return response.data;
};

// Generate unique job ID for progress tracking
export const generateJobId = () => {
    return `job_${Date.now()}_${Math.random().toString(36).slice(2)}`;
};

// Subscribe to video compression progress via SSE
export const subscribeToProgress = (jobId, onProgress, onError) => {
    const eventSource = new EventSource(`${API_BASE_URL}/video/progress/${jobId}`);

    eventSource.onmessage = (event) => {
        try {
            const progress = JSON.parse(event.data);
            if (onProgress) onProgress(progress);

            // Close connection if complete or error
            if (progress.stage === 'complete' || progress.stage === 'error') {
                eventSource.close();
            }
        } catch (e) {
            console.error('Error parsing progress:', e);
        }
    };

    eventSource.onerror = (error) => {
        console.error('SSE Error:', error);
        if (onError) onError(error);
        eventSource.close();
    };

    return eventSource;
};

// Video compression API with progress tracking
export const compressVideo = async (formData, onUploadProgress, jobId) => {
    // Add jobId to formData for progress tracking
    if (jobId) {
        formData.append('jobId', jobId);
    }

    const response = await api.post('/video/compress', formData, {
        timeout: 600000, // 10 minutes timeout for large videos
        onUploadProgress: onUploadProgress
    });
    return response.data;
};
