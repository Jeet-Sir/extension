// Debug logging
console.log('Background script loaded');

// Check if running in Chrome
if (typeof chrome === 'undefined' || !chrome.runtime) {
  console.error('Not running in Chrome extension context');
}

// JWT Authentication Service for Background Script
class BackgroundJWTAuth {
  constructor() {
    this.token = null;
    this.userData = null;
    this.isAuthenticated = false;
    this.init();
  }

  async init() {
    await this.loadTokenFromStorage();
  }

  async loadTokenFromStorage() {
    try {
      // Token lives in session storage for security
      const sessionResult = await chrome.storage.session.get(['extension_jwt']);
      const localResult = await chrome.storage.local.get(['user_data']);

      if (sessionResult.extension_jwt) {
        this.token = sessionResult.extension_jwt;
        this.userData = localResult.user_data || null;
        this.isAuthenticated = !this.isTokenExpired(sessionResult.extension_jwt);

        if (this.isAuthenticated && !this.userData) {
          try {
            this.userData = await this.fetchProfileByToken(sessionResult.extension_jwt);
            if (this.userData) {
              await chrome.storage.local.set({ user_data: this.userData });
            }
          } catch (error) {
            console.warn('Unable to hydrate user profile from token:', error);
          }
        }

        // Refresh proactively if close to expiry
        if (this.isAuthenticated && this.getTimeToExpiry() < 5 * 60) {
          await this.refreshToken();
        }
        return;
      }

      this.token = null;
      this.userData = null;
      this.isAuthenticated = false;
    } catch (error) {
      console.error('Error loading token from storage:', error);
    }
  }

  async saveTokenToStorage(token, userData = null) {
    try {
      await chrome.storage.session.set({ extension_jwt: token });
      if (userData) {
        await chrome.storage.local.set({ user_data: userData });
      }

      this.token = token;
      if (userData) this.userData = userData;
      this.isAuthenticated = !this.isTokenExpired(token);

      this.notifyAuthenticationChange('login');
      return true;
    } catch (error) {
      console.error('Error saving token to storage:', error);
      return false;
    }
  }

  async clearToken() {
    try {
      await chrome.storage.session.remove(['extension_jwt']);
      await chrome.storage.local.remove(['user_data', 'auth_timestamp']);

      this.token = null;
      this.userData = null;
      this.isAuthenticated = false;

      this.notifyAuthenticationChange('logout');
      return true;
    } catch (error) {
      console.error('Error clearing token from storage:', error);
      return false;
    }
  }

  decodeJWT(token) {
    try {
      const payload = token.split('.')[1];
      return JSON.parse(atob(payload));
    } catch (error) {
      return null;
    }
  }

  getTimeToExpiry(token = this.token) {
    if (!token) return 0;
    const decoded = this.decodeJWT(token);
    if (!decoded || !decoded.exp) return 0;
    return decoded.exp - (Date.now() / 1000);
  }

  isTokenExpired(token = this.token) {
    return this.getTimeToExpiry(token) <= 0;
  }

  async ensureValidToken() {
    if (!this.token) return false;
    if (this.getTimeToExpiry() < 5 * 60) {
      const refreshResult = await this.refreshToken();
      return !!refreshResult?.success;
    }
    return true;
  }

  getApiBaseUrl() {
    return '__API_BASE_URL__';
  }

  getNodeApiBaseUrl() {
    return '__NODE_API_BASE_URL__';
  }

  getWebsiteUrl() {
    const baseUrl = this.getApiBaseUrl();
    if (baseUrl.includes('localhost:4000')) {
      return 'http://localhost:3000';
    }
    if (baseUrl.includes('-4000.app.github.dev')) {
      return baseUrl.replace('-4000.', '-3000.');
    }
    return baseUrl.replace('api.sabapplier.com', 'sabapplier.com');
  }

  async fetchProfileByToken(token = this.token) {
    if (!token) return null;

    const response = await fetch(`${this.getApiBaseUrl()}/profile`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      }
    });

    if (!response.ok) {
      const error = new Error(`Profile request failed (${response.status})`);
      error.status = response.status;
      throw error;
    }

    const data = await response.json();
    return data?.user || null;
  }

  shouldClearAuthForStatus(status) {
    return status === 401 || status === 403 || status === 404;
  }

  async refreshToken(options = {}) {
    const {
      clearOnFailure = true,
      fetchProfile = false
    } = options;

    try {
      const response = await fetch(`${this.getApiBaseUrl()}/auth/extension-token/refresh`, {
        method: 'POST',
        credentials: 'include'
      });
      if (response.ok) {
        const data = await response.json();
        let nextUserData = this.userData;

        if (fetchProfile) {
          try {
            nextUserData = await this.fetchProfileByToken(data.token);
          } catch (error) {
            console.error('Failed to refresh extension profile:', error);

            if (clearOnFailure || this.shouldClearAuthForStatus(error.status)) {
              await this.clearToken();
            }

            return {
              success: false,
              isAuthenticated: false,
              error: error.status === 404 ? 'account_deleted' : error.message
            };
          }
        }

        await this.saveTokenToStorage(data.token, nextUserData);
        return {
          success: true,
          isAuthenticated: true,
          token: data.token,
          userData: nextUserData
        };
      }

      if (clearOnFailure || this.shouldClearAuthForStatus(response.status)) {
        await this.clearToken();
      }

      return {
        success: false,
        isAuthenticated: false,
        error:
          response.status === 401
            ? 'not_logged_in'
            : response.status === 404
              ? 'account_deleted'
              : `refresh_failed_${response.status}`
      };
    } catch (error) {
      console.error('Refresh failed', error);
      if (clearOnFailure || this.shouldClearAuthForStatus(error.status)) {
        await this.clearToken();
      }
      return {
        success: false,
        isAuthenticated: false,
        error: error.message
      };
    }
  }

  async syncFromWebsiteSession(options = {}) {
    return this.refreshToken({
      clearOnFailure: options.clearOnFailure === true,
      fetchProfile: true
    });
  }

  async triggerWebAuthFlow() {
    try {
      return new Promise((resolve) => {
        chrome.tabs.create({ url: `${this.getWebsiteUrl()}/login`, active: true }, () => {
          resolve({ success: true, pendingNewTab: true });
        });
      });
    } catch (error) {
      console.error('WebAuthFlow Error:', error);
      return { success: false, error: error.message };
    }
  }

  notifyAuthenticationChange(type) {
    const message = {
      action: 'AUTH_STATE_CHANGED',
      type: type,
      isAuthenticated: this.isAuthenticated,
      userData: this.userData
    };
    chrome.runtime.sendMessage(message).catch(() => {});
  }
}

// Initialize JWT Auth service
const jwtAuth = new BackgroundJWTAuth();
// When extension is installed, set up side panel behavior
chrome.runtime.onInstalled.addListener(() => {
  console.log('Extension installed/updated');
  try {
    // Initialize storage
    chrome.storage.local.get(['sabapplier_users'], (result) => {
      if (chrome.runtime.lastError) {
        console.error('Error initializing storage:', chrome.runtime.lastError);
        return;
      }
      // If no users exist, initialize with empty object
      if (!result.sabapplier_users) {
        chrome.storage.local.set({ sabapplier_users: {} }, () => {
          if (chrome.runtime.lastError) {
            console.error('Error setting initial storage:', chrome.runtime.lastError);
          } else {
            console.log('Storage initialized successfully');
          }
        });
      }
    });

    // Set initial side panel behavior
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })
      .then(() => {
        console.log('Side panel behavior set successfully');
        // Initialize side panel for all existing tabs
        return chrome.tabs.query({});
      })
      .then((tabs) => {
        const promises = tabs.map(tab =>
          chrome.sidePanel.setOptions({
            tabId: tab.id,
            path: "index.html",
            enabled: true
          })
        );
        return Promise.all(promises);
      })
      .then(() => console.log('Side panel initialized for all tabs'))
      .catch(error => console.error('Error during installation:', error));
  } catch (error) {
    console.error('Error in onInstalled:', error);
  }
});

// Handle extension icon click
chrome.action.onClicked.addListener((tab) => {
  console.log('Extension icon clicked for tab:', tab.id);
  try {
    chrome.sidePanel.open({ tabId: tab.id })
      .then(() => {
        console.log('Side panel opened for tab:', tab.id);
      })
      .catch(error => {
        console.error('Error opening side panel:', error);
      });
  } catch (error) {
    console.error('Error in action click handler:', error);
  }
});

// Enable side panel for each new tab
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  console.log('Tab updated:', tabId, changeInfo.status);
  if (changeInfo.status === 'complete') {
    try {
      chrome.sidePanel.setOptions({
        tabId,
        path: "index.html",
        enabled: true,
      }).then(() => console.log('Side panel enabled for new tab:', tabId))
        .catch(error => console.error('Error enabling side panel for new tab:', error));
        
    } catch (error) {
      console.error('Error in onUpdated:', error);
    }
  }
});

// Handle messages from the React app and content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('Message received:', message);

  // Handle JWT token from website
  // Auth Trigger via WebAuthFlow
  if (message.action === 'LOGIN_VIA_WEBAUTHFLOW') {
    jwtAuth.triggerWebAuthFlow().then(result => {
      if (sendResponse) sendResponse(result);
    });
    return true;
  }

  // Handle JWT logout from website
  if (message.action === 'JWT_TOKEN_CLEARED' || message.action === 'CLEAR_EXTENSION_AUTH') {
    jwtAuth.clearToken().then(() => {
      if (sendResponse) sendResponse({ success: true });
    });
    return true;
  }

  // Handle extension requesting auth status
  if (message.action === 'GET_AUTH_STATUS') {
    console.log('Extension requesting auth status');

    jwtAuth.loadTokenFromStorage()
      .then(() => {
        if (sendResponse) {
          sendResponse({
            isAuthenticated: jwtAuth.isAuthenticated && !jwtAuth.isTokenExpired(),
            userData: jwtAuth.userData,
            token: jwtAuth.token
          });
        }
      })
      .catch(error => {
        console.error('Error getting auth status:', error);
        if (sendResponse) {
          sendResponse({ isAuthenticated: false, error: error.message });
        }
      });

    return true; // Async response
  }

  // Trigger immediate auth sync after extension login click flow.
  if (message.action === 'SYNC_AUTH_FROM_WEBSITE') {
    jwtAuth.syncFromWebsiteSession({ clearOnFailure: false }).then(result => {
      if (sendResponse) sendResponse(result);
    });
    return true;
  }

  // Force fetch latest profile/documents from backend (without website refresh)
  if (message.action === 'FORCE_FETCH_LATEST_PROFILE') {
    jwtAuth.syncFromWebsiteSession({ clearOnFailure: false }).then(result => {
      if (sendResponse) sendResponse(result);
    });
    return true;
  }

  if (message.action === "close_panel") {
    console.log('Attempting to close side panel');
    try {
      // Get the current tab
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs.length > 0) {
          const currentTab = tabs[0];

          // Disable the side panel for the current tab
          chrome.sidePanel.setOptions({
            tabId: currentTab.id,
            enabled: false
          }).then(() => {
            console.log('Side panel disabled');
            if (sendResponse) {
              sendResponse({ success: true });
            }
          }).catch(error => {
            console.error('Error closing side panel:', error);
            if (sendResponse) {
              sendResponse({ success: false, error: error.message });
            }
          });
        } else {
          console.error('No active tab found');
          if (sendResponse) {
            sendResponse({ success: false, error: 'No active tab found' });
          }
        }
      });
      // Return true to indicate we will send a response asynchronously
      return true;
    } catch (error) {
      console.error('Error in close_panel handler:', error);
      if (sendResponse) {
        sendResponse({ success: false, error: error.message });
      }
    }
  }

  // Handle Form Cache Check (Auto-Map)
  if (message.action === 'CHECK_FORM_CACHE') {
    console.log('🔍 Background: Checking Form Cache (Auto-Map)');
    const { page_url, page_signature, fields } = message.payload;
    const headers = { 'Content-Type': 'application/json' };
    jwtAuth.ensureValidToken().then(() => {
      if (jwtAuth.token) {
        headers.Authorization = `Bearer ${jwtAuth.token}`;
      }

    fetch(`${jwtAuth.getNodeApiBaseUrl()}/auto-map`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ page_url, page_signature, fields })
    })
      .then(async response => {
        const contentType = response.headers.get('content-type') || '';

        // Server ने HTML / non‑JSON भेज दिया (जैसे error page), तो JSON.parse पर
        // "Unexpected token '<'" आता है – उससे पहले ही साफ error throw कर देते हैं।
        if (!contentType.includes('application/json')) {
          const text = await response.text().catch(() => '');
          throw new Error(
            `Auto‑map API returned non‑JSON (status ${response.status}).`
          );
        }

        return response.json();
      })
      .then(data => {
        console.log('✅ Form Cache Check Response:', data);
        if (sendResponse) sendResponse({ success: true, data });
      })
      .catch(error => {
        console.error('❌ Form Cache Check Error:', error);
        if (sendResponse) sendResponse({ success: false, error: error.message });
      });
    });

    return true; // Async response
  }

  // Handle Intelligent Autofill Request (Node.js Backend)
  if (message.action === 'INTELLIGENT_AUTOFILL') {
    console.log('🚀 Background: Processing INTELLIGENT_AUTOFILL');
    const { page_url, page_signature, page_title, fields, userDocuments } = message.payload;
    const headers = {
      'Content-Type': 'application/json'
    };
    if (jwtAuth.token) {
      headers.Authorization = `Bearer ${jwtAuth.token}`;
    }

    fetch(`${jwtAuth.getNodeApiBaseUrl()}/intelligent-fill`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        page_url,
        page_signature,
        page_title,
        fields,
        userDocuments,
        userId: message.payload.userId
      })
    })
      .then(async response => {
        const contentType = response.headers.get('content-type') || '';

        if (!contentType.includes('application/json')) {
          const text = await response.text().catch(() => '');
          throw new Error(
            `Intelligent‑fill API returned non‑JSON (status ${response.status}).`
          );
        }

        return response.json();
      })
      .then(data => {
        console.log('✅ Node Backend Response:', data);
        if (sendResponse) sendResponse({ success: true, data });
      })
      .catch(error => {
        console.error('❌ Node Backend Error:', error);
        if (sendResponse) sendResponse({ success: false, error: error.message });
      });

    return true; // Async response
  }

  // Keep existing functionality handlers
  if (message.action === "startFormMonitoring") {
    console.log('Starting form monitoring...');
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs.length > 0) {
        chrome.tabs.sendMessage(tabs[0].id, { action: 'startFormMonitoring' }, (response) => {
          console.log('Form monitoring started:', response);
          if (sendResponse) {
            sendResponse({ success: true });
          }
        });
      } else {
        if (sendResponse) {
          sendResponse({ success: false, error: 'No active tab found' });
        }
      }
    });
    return true;
  }

  if (message.action === "getFormData") {
    console.log('Getting form data...');
    (async () => {
      try {
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tabs.length) {
          if (sendResponse) {
            sendResponse({ success: false, error: 'No active tab found' });
          }
          return;
        }

        const tabId = tabs[0].id;
        const scoreFormData = (candidate) => Array.isArray(candidate?.fields) ? candidate.fields.length : -1;
        const fetchFormData = async (frameId = null) => {
          try {
            if (typeof frameId === 'number') {
              return await chrome.tabs.sendMessage(tabId, { action: 'getFormData' }, { frameId });
            }
            return await chrome.tabs.sendMessage(tabId, { action: 'getFormData' });
          } catch {
            return null;
          }
        };
        const fetchBestFrameData = async (seedData = null) => {
          let bestData = seedData;
          let bestScore = scoreFormData(seedData);

          if (!chrome.webNavigation?.getAllFrames) {
            return bestData;
          }

          try {
            const frames = await chrome.webNavigation.getAllFrames({ tabId });
            if (!Array.isArray(frames) || frames.length === 0) {
              return bestData;
            }

            const frameDataList = await Promise.all(
              frames.map(async ({ frameId }) => fetchFormData(frameId))
            );

            frameDataList.forEach((frameData) => {
              const candidateScore = scoreFormData(frameData);
              if (candidateScore > bestScore) {
                bestData = frameData;
                bestScore = candidateScore;
              }
            });
          } catch (error) {
            console.warn('Background: frame scan failed', error);
          }

          return bestData;
        };

        let response = await fetchBestFrameData(await fetchFormData());

        if (scoreFormData(response) <= 0) {
          try {
            await chrome.scripting.executeScript({
              target: { tabId, allFrames: true },
              files: ['content-script.js']
            });

            for (let attempt = 0; attempt < 5; attempt++) {
              response = await fetchBestFrameData(await fetchFormData());
              if (scoreFormData(response) > 0) {
                break;
              }
              if (attempt < 4) {
                await new Promise(resolve => setTimeout(resolve, 400));
              }
            }
          } catch (error) {
            console.warn('Background: reinjection failed', error);
          }
        }

        if (sendResponse) {
          sendResponse(response || { success: false, error: 'No form data found' });
        }
      } catch (error) {
        if (sendResponse) {
          sendResponse({ success: false, error: error.message || 'Failed to get form data' });
        }
      }
    })();
    return true;
  }

  if (message.action === "autoFillForm") {
    console.log('Auto-filling form...');
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs.length > 0) {
        chrome.tabs.sendMessage(tabs[0].id, { action: 'autoFillForm', data: message.data }, (response) => {
          if (sendResponse) {
            sendResponse(response);
          }
        });
      } else {
        if (sendResponse) {
          sendResponse({ success: false, error: 'No active tab found' });
        }
      }
    });
    return true;
  }

  if (message.action === "openDataPreview") {
    console.log('Opening data preview...');
    if (sendResponse) {
      sendResponse({ success: true });
    }
    return true;
  }

  // Data capture and preview functionality
  if (message.action === "getCapturedData") {
    console.log('Getting captured data...');
    // Get captured form data from storage or return empty array
    chrome.storage.local.get(['capturedFormData', 'capturedWebsite', 'originalAutofillData'], (result) => {
      if (sendResponse) {
        sendResponse({
          success: true,
          data: result.capturedFormData || [],
          website: result.capturedWebsite || null,
          originalData: result.originalAutofillData || []
        });
      }
    });
    return true;
  }

  if (message.action === "saveCapturedData") {
    console.log('Saving captured data...');
    const { data, website, originalData } = message;
    chrome.storage.local.set({
      capturedFormData: data,
      capturedWebsite: website,
      originalAutofillData: originalData
    }, () => {
      if (sendResponse) {
        sendResponse({ success: true });
      }
    });
    return true;
  }

  if (message.action === "clearCapturedData") {
    console.log('Clearing captured data...');
    chrome.storage.local.remove(['capturedFormData', 'capturedWebsite', 'originalAutofillData'], () => {
      if (sendResponse) {
        sendResponse({ success: true });
      }
    });
    return true;
  }

  // ✅ Handle data share acceptance
  if (message.type === "DATA_SHARE_ACCEPTED" && message.payload) {
    console.log("📥 Background: DATA_SHARE_ACCEPTED received", message.payload);

    chrome.storage.local.get(["sharedUsers"], (result) => {
      const sharedUsers = result.sharedUsers || [];

      // Prevent duplicates
      const exists = sharedUsers.some(u => u.email === message.payload.sender_email);
      if (!exists) {
        sharedUsers.push({
          name: message.payload.sender_name || "Unknown",
          email: message.payload.sender_email || "",
          phone: message.payload.sender_phone || "",
          documents: message.payload.documents || {}
        });

        chrome.storage.local.set({ sharedUsers }, () => {
          console.log("✅ Shared user saved to storage:", message.payload.sender_email);
        });
      }
    });

    return true;
  }

  // ✅ Handle share removal
  if (message.type === "DATA_SHARE_REMOVED" && message.payload?.email) {
    console.log("🗑 Background: Removing shared user", message.payload.email);
    chrome.storage.local.get(["sharedUsers"], (result) => {
      const sharedUsers = (result.sharedUsers || []).filter(
        (u) => u.email !== message.payload.email
      );
      chrome.storage.local.set({ sharedUsers }, () => {
        console.log("✅ Shared user removed:", message.payload.email);
      });
    });
    return true;
  }

});
