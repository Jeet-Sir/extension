const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

// We first check if the variable was passed directly (e.g. via env-cmd or CI pipeline)
let rawApiUrl = process.env.REACT_APP_DJANGO_API_URL;
let rawNodeApiUrl = process.env.REACT_APP_NODE_API_URL;

const isProd = process.argv.includes('--production') || process.env.NODE_ENV === 'production';

// If not provided in the environment, fallback to reading the appropriate .env file
if (!rawApiUrl) {
  const envPath = isProd 
    ? path.join(__dirname, '../.env.production') 
    : path.join(__dirname, '../.env');
  
  if (fs.existsSync(envPath)) {
    const envConfig = dotenv.parse(fs.readFileSync(envPath));
    rawApiUrl = envConfig.REACT_APP_DJANGO_API_URL;
    rawNodeApiUrl = rawNodeApiUrl || envConfig.REACT_APP_NODE_API_URL;
  }
}

// Ensure we have a valid API URL, strip trailing slash/api
const apiUrl = rawApiUrl ? rawApiUrl.replace(/\/api\/?$/, '') : (isProd ? 'https://api.sabapplier.com' : 'http://localhost:4000');
const nodeApiUrl = rawNodeApiUrl
  ? rawNodeApiUrl.replace(/\/api\/?$/, '/api')
  : (isProd ? 'https://sabapplier.com/node-api/api' : 'http://localhost:4002/api');

const backgroundPath = path.join(__dirname, '../build/background.js');

if (fs.existsSync(backgroundPath)) {
  let content = fs.readFileSync(backgroundPath, 'utf8');
  
  // Replace the placeholder with the actual API URL
  content = content.replace(/__API_BASE_URL__/g, apiUrl);
  content = content.replace(/__NODE_API_BASE_URL__/g, nodeApiUrl);
  
  fs.writeFileSync(backgroundPath, content);
  console.log(`✅ Patched build/background.js with API_BASE_URL = ${apiUrl}`);
  console.log(`✅ Patched build/background.js with NODE_API_BASE_URL = ${nodeApiUrl}`);
} else {
  console.warn(`⚠️ build/background.js not found. Cannot patch.`);
}


