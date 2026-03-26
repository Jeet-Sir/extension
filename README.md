
# You can now use:

npm run build:dev 

for a local development build (uses .env)


npm run build 

for a production-ready build (uses .env.production)


# SabApplier AI - Chrome Extension (The Agent)

The active agent of the SabApplier ecosystem. This React-based Chrome extension lives in the browser, interacting with external websites to automate form filling and capture data. It features a powerful Chat Side Panel for real-time assistance.

## 🌟 Key Features

*   **Intelligent Autofill**: Automatically detects and fills forms on any website using AI.
*   **Chat Side Panel**:
    *   **Chat**: Talk to the AI to query your vault or update your profile.
    *   **Vault**: Drag-and-drop access to your stored documents.
    *   **Form Analyzer**: "Map with AI" feature to intelligently map your data to the current page's form.
*   **Data Capture**: Learns from your manual inputs to improve future autofills.
*   **Dual-Backend Bridge**:
    *   **Reads** from Django (Port 8000) to get the "Source of Truth" profile.
    *   **Sends** to Node.js (Port 4000) for AI processing and context storage (MongoDB).
    *   **Syncs** updates back to Django when the AI extracts new data.

## 🛠️ Tech Stack

*   **Framework**: React (Custom Build for Extension)
*   **Build Tool**: Webpack / CRA
*   **Communication**: Chrome Runtime Messaging
*   **Styling**: CSS Modules / Global CSS

## 📂 Project Structure

```
src/
├── components/
│   ├── ChatSidePanel.jsx   # Main Side Panel UI (Chat, Vault, Form)
│   ├── Dashboard.jsx       # Popup UI
│   └── ...
├── services/API/
│   ├── EmailLogin.js       # Core Autofill Logic (calls Node API)
│   └── JWTAuthService.js   # Auth Logic (calls Django API)
public/
├── content-script.js       # DOM interaction & Form extraction
├── background.js           # Event handling & API routing
└── manifest.json           # Extension Config
```

## 🚀 Installation & Usage

1.  **Build the Extension**
    ```bash
    npm install
    npm run build
    ```

2.  **Load in Chrome**
    *   Go to `chrome://extensions`
    *   Enable **Developer Mode**
    *   Click **Load unpacked**
    *   Select the `build` folder

3.  **Configuration**
    *   Ensure the **Node Backend** is running on port `4000`.
    *   Ensure the **Django Backend** is running on port `8000`.

## 🔄 Workflow

1.  **Login**: Authenticates via Django (`localhost:8000`).
2.  **Analyze**: On a form page, `content-script.js` extracts form data.
3.  **Map**: Sends data to Node (`localhost:4000/api/intelligent-fill`) for AI mapping.
4.  **Fill**: Receives mapped data and injects it into the page.
