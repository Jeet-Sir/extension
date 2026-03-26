/* global chrome */
import { useState, useEffect, useCallback } from 'react';

const EXTENSION_JWT_KEY = 'sabapplier_extension_jwt';
const EXTENSION_USER_KEY = 'sabapplier_extension_user';
const EXTENSION_SYNC_TS_KEY = 'sabapplier_extension_sync_timestamp';
const EXTENSION_SYNC_ATTEMPT_KEY = 'sabapplier_extension_auth_sync_attempt';
const WEBSITE_SYNC_COOLDOWN_MS = 10 * 1000;
const SIGNED_OUT_ERRORS = new Set([
  'not_logged_in',
  'No session cookie',
  'Invalid session cookie',
  'account_deleted'
]);

const isSignedOutError = (value) => {
  if (typeof value !== 'string' || !value) {
    return false;
  }

  if (SIGNED_OUT_ERRORS.has(value)) {
    return true;
  }

  return /^refresh_failed_(401|403|404)$/.test(value) || /^Profile request failed \((401|403|404)\)$/.test(value);
};

const isTransientSyncError = (value) => {
  if (typeof value !== 'string' || !value) {
    return false;
  }

  return value === 'refresh_failed_429' || value === 'Failed to fetch';
};

// Custom hook for JWT authentication in the extension
export const useJWTAuth = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [userData, setUserData] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const syncLocalStorageAuth = useCallback((nextToken, nextUserData) => {
    if (typeof window === 'undefined') return;

    if (nextToken) {
      localStorage.setItem(EXTENSION_JWT_KEY, nextToken);
      localStorage.setItem(EXTENSION_USER_KEY, JSON.stringify(nextUserData || null));
      localStorage.setItem(EXTENSION_SYNC_TS_KEY, Date.now().toString());
      return;
    }

    localStorage.removeItem(EXTENSION_JWT_KEY);
    localStorage.removeItem(EXTENSION_USER_KEY);
    localStorage.removeItem(EXTENSION_SYNC_TS_KEY);
  }, []);

  const shouldAttemptWebsiteSync = useCallback(() => {
    if (typeof window === 'undefined') return true;

    const lastAttempt = Number(localStorage.getItem(EXTENSION_SYNC_ATTEMPT_KEY) || '0');
    return !lastAttempt || (Date.now() - lastAttempt) > WEBSITE_SYNC_COOLDOWN_MS;
  }, []);

  const markWebsiteSyncAttempt = useCallback(() => {
    if (typeof window === 'undefined') return;
    localStorage.setItem(EXTENSION_SYNC_ATTEMPT_KEY, Date.now().toString());
  }, []);

  // Load authentication status from background script
  const loadAuthStatus = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Check if chrome runtime is available
      if (!chrome?.runtime?.sendMessage) {
        throw new Error('Chrome runtime not available');
      }
      
      let response = await chrome.runtime.sendMessage({
        action: 'GET_AUTH_STATUS'
      });

      const shouldSyncFromWebsite = (!response || !response.isAuthenticated) && shouldAttemptWebsiteSync();

      if (shouldSyncFromWebsite && chrome?.runtime?.sendMessage) {
        markWebsiteSyncAttempt();
        const syncResponse = await chrome.runtime.sendMessage({
          action: 'SYNC_AUTH_FROM_WEBSITE'
        });

        if (
          syncResponse?.success ||
          ((!response || !response.isAuthenticated) && syncResponse && !isTransientSyncError(syncResponse.error)) ||
          (response?.isAuthenticated && isSignedOutError(syncResponse?.error))
        ) {
          response = syncResponse;
        }
      }
      
      if (response && !response.error) {
        setIsAuthenticated(response.isAuthenticated);
        setUserData(response.userData);
        setToken(response.token);
        setError(null);
        syncLocalStorageAuth(
          response.isAuthenticated ? response.token : null,
          response.isAuthenticated ? response.userData : null
        );
      } else {
        setIsAuthenticated(false);
        setUserData(null);
        setToken(null);
        syncLocalStorageAuth(null, null);
        if (
          response?.error &&
          !isSignedOutError(response.error) &&
          !isTransientSyncError(response.error)
        ) {
          setError(response.error);
        } else {
          setError(null);
        }
      }
    } catch (error) {
      console.error('Error loading auth status:', error);
      setError(
        isSignedOutError(error.message) || isTransientSyncError(error.message)
          ? null
          : error.message
      );
      setIsAuthenticated(false);
      setUserData(null);
      setToken(null);
      syncLocalStorageAuth(null, null);
    } finally {
      setLoading(false);
    }
  }, [markWebsiteSyncAttempt, shouldAttemptWebsiteSync, syncLocalStorageAuth]);

  // Listen for authentication changes
  useEffect(() => {
    // Initial load
    loadAuthStatus();

    // Listen for auth state changes
    const handleAuthStateChange = (message) => {
      if (message.action === 'AUTH_STATE_CHANGED') {
        console.log('Auth state changed:', message.type);
        
        setIsAuthenticated(message.isAuthenticated);
        setUserData(message.userData);
        
        if (message.type === 'logout') {
          setToken(null);
          syncLocalStorageAuth(null, null);
        } else if (message.type === 'login') {
          // Refresh to get the latest token
          loadAuthStatus();
        }
      }
    };

    // Add message listener only if chrome runtime is available
    if (chrome?.runtime?.onMessage) {
      chrome.runtime.onMessage.addListener(handleAuthStateChange);
    }

    // Cleanup listener
    return () => {
      if (chrome?.runtime?.onMessage) {
        chrome.runtime.onMessage.removeListener(handleAuthStateChange);
      }
    };
  }, [loadAuthStatus, syncLocalStorageAuth]);

  // Refresh authentication status
  const refreshAuth = useCallback(() => {
    loadAuthStatus();
  }, [loadAuthStatus]);

  // Logout function
  const logout = useCallback(async () => {
    try {
      // Clear extension storage
      if (chrome?.storage?.local) {
        await chrome.storage.local.remove(['jwt_token', 'user_data', 'auth_timestamp']);
      }
      
      // Update local state
      setIsAuthenticated(false);
      setUserData(null);
      setToken(null);
      syncLocalStorageAuth(null, null);
      
      // Notify background script
      if (chrome?.runtime?.sendMessage) {
        chrome.runtime.sendMessage({
          action: 'JWT_TOKEN_CLEARED',
          timestamp: Date.now()
        }).catch(error => {
          console.log('Background script notification failed (this is normal if extension is reloading)');
        });
      }
        
    } catch (error) {
      console.error('Error during logout:', error);
      setError(error.message);
    }
  }, [syncLocalStorageAuth]);

  // Make authenticated API request
  const makeAuthenticatedRequest = useCallback(async (url, options = {}) => {
    if (!isAuthenticated || !token) {
      throw new Error('Not authenticated');
    }

    const defaultOptions = {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        ...options.headers
      }
    };

    const response = await fetch(url, { ...options, ...defaultOptions });

    // If unauthorized, refresh auth status
    if (response.status === 401) {
      await refreshAuth();
      throw new Error('Token expired or invalid');
    }

    return response;
  }, [isAuthenticated, token, refreshAuth]);

  return {
    isAuthenticated,
    userData,
    token,
    loading,
    error,
    refreshAuth,
    logout,
    makeAuthenticatedRequest
  };
};

export default useJWTAuth;
