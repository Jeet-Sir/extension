// ==============================================================================
// CONFIGURATION SETTINGS
// ==============================================================================

export const NODE_API_URL = process.env.REACT_APP_NODE_API_URL || 'http://localhost:4002/api';
export const DJANGO_API_URL = process.env.REACT_APP_DJANGO_API_URL || 'http://localhost:4000/api';
export const WEBSITE_URL = process.env.REACT_APP_WEBSITE_URL || 'http://localhost:3000';
export const FILE_EDIT_API_URL = process.env.REACT_APP_FILE_EDIT_API_URL || 'http://localhost:8002/api';

const config = {
    NODE_API_URL,
    DJANGO_API_URL,
    WEBSITE_URL,
    FILE_EDIT_API_URL
};

export default config;

