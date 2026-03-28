/* global chrome */

import React, { useState, useEffect, useCallback } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import './index.css';

import Login from './components/Login';
import Dashboard from './components/Dashboard';
import MissedFields from './components/MissedFields';
import DataPreview from './components/DataPreview';
import Header from './components/Header';
import Loader from './components/Loader';
import ToastNotification from './components/ToastNotification';
import ErrorBoundary from './components/ErrorBoundary';
import { saveLearnedFormData } from './services/API/LearningAPI';
import useJWTAuth from './hooks/useJWTAuth';
import { SharedDataProvider } from "./context/SharedDataContext";
import SharedData from "./components/SharedData";
import ChatSidePanel from "./components/ChatSidePanel";
import FileEditingDashboard from './pages/file_editing/Dashboard';
import Compress from './pages/file_editing/Compress';
import Convert from './pages/file_editing/Convert';
import Resize from './pages/file_editing/Resize';
import { WEBSITE_URL } from './config';


function AppInner() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [isSyncingDocuments, setIsSyncingDocuments] = useState(false);
  const navigate = useNavigate();
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const toastRef = React.useRef(false);
  const [savedUsers, setSavedUsers] = useState([]);
  const [adaptiveLearningData, setAdaptiveLearningData] = useState([]);
  const [newDataCount, setNewDataCount] = useState(0);
  const [loadingMessage, setLoadingMessage] = useState('Loading SabApplier AI...');
  const [onboardingStatusMessage, setOnboardingStatusMessage] = useState('');
  const onStatusUpdate = useCallback((message) => {
    setError(message || null);
  }, []);

  // Use JWT authentication hook
  const {
    isAuthenticated,
    userData,
    token,
    loading: jwtLoading,
    error: jwtError,
    refreshAuth,
    logout
  } = useJWTAuth();

  // Construct user object from JWT data
  const user =
    userData && (userData.email || userData.name)
      ? userData
      : userData && userData.user && (userData.user.email || userData.user.name)
        ? userData.user
        : null;
  const isOnboardingBlocked =
    user?.onboardingComplete === false ||
    userData?.onboardingComplete === false ||
    userData?.user?.onboardingComplete === false;

  // Load saved users from chrome storage
  const loadSavedUsers = useCallback(() => {
    if (chrome?.storage?.local) {
      chrome.storage.local.get(['sabapplier_users'], (result) => {
        if (chrome.runtime.lastError) {
          console.error('Error loading saved users:', chrome.runtime.lastError);
          return;
        }
        const users = result.sabapplier_users || {};
        console.log('Loaded saved users:', users);
        setSavedUsers(Object.entries(users));
      });
    }
  }, []);

  // Handle account selection from dropdown
  const handleAccountSelect = async (email, data) => {
    setLoading(true);
    setLoadingMessage(`Auto logging in as ${data.name || email}...`);

    if (!email || !data) {
      setError('User data not found');
      setLoading(false);
      return;
    }

    try {
      const currentUserData = {
        email,
        name: data.name || email.split('@')[0]
      };

      // Save selected user to storage
      if (chrome?.storage?.local) {
        await new Promise((resolve, reject) => {
          chrome.storage.local.set({
            sabapplier_last_user: currentUserData
          }, () => {
            if (chrome.runtime.lastError) {
              reject(chrome.runtime.lastError);
            } else {
              resolve();
            }
          });
        });
      }

      // Navigate to chat with legacy user
      navigate('/chat');
    } catch (err) {
      console.error('Error in account selection:', err);
      setError('Error selecting account');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Load saved users on component mount
    loadSavedUsers();
  }, [loadSavedUsers]);

  useEffect(() => {
    // Listen for background message to open DataPreview
    if (!chrome?.runtime?.onMessage) return;
    const handler = (message, sender, sendResponse) => {
      if (message.action === 'openDataPreview') {
        navigate('/data-preview');
      }
    };
    chrome.runtime.onMessage.addListener(handler);
    return () => chrome.runtime.onMessage.removeListener(handler);
  }, [navigate]);

  // Listen for showToast messages from background ok i am
  useEffect(() => {
    if (!chrome?.runtime?.onMessage) return;
    const handler = (message, sender, sendResponse) => {
      if (message.action === 'showToast' && message.message) {
        setToastMessage(message.message);
        setShowToast(true);
        toastRef.current = true;
      }
      // Existing openDataPreview handler
      if (message.action === 'openDataPreview') {
        navigate('/data-preview');
      }
    };
    chrome.runtime.onMessage.addListener(handler);
    return () => chrome.runtime.onMessage.removeListener(handler);
  }, [navigate]);

  useEffect(() => {
    if (userData) {
      console.log('🧪 DEBUG: User data received:', userData);
      console.log('🧪 DEBUG: Processed user object:', user);
    }
  }, [userData, user]);

  useEffect(() => {
    console.log('Auth state change detected:', {
      isAuthenticated,
      hasUserData: !!userData,
      jwtLoading,
      jwtError
    });
  }, [isAuthenticated, userData, jwtLoading, jwtError]);


  // ################### for adaptive learning data checking ###################
  useEffect(() => {
    // if (!user?.successful_referrals || user.successful_referrals < 2) return; // Only run if advanced unlocked
    const intervalId = setInterval(() => {
      chrome.storage.session.get('autoFillDataResult', (data) => {
        if (!data?.autoFillDataResult?.fillResults?.autoFillData2) return;
        checkForModifications(data.autoFillDataResult.fillResults.autoFillData2);
      });
    }, 2000);

    return () => clearInterval(intervalId); // cleanup on unmount
  }, [user?.successful_referrals]);

  const checkForModifications = async (autoFillData) => {
    let tab;

    try {
      const tabs = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });

      if (!tabs || tabs.length === 0) {
        onStatusUpdate("⚠️ No active tab found. Please refresh and try again.", "error");
        return { error: "No active tab found" };
      }

      tab = tabs[0];
    } catch (error) {
      console.error("Error querying tabs:", error);
      onStatusUpdate("⚠️ Error accessing tab. Please refresh and try again.", "error");
      return { error: "Tab query failed" };
    }

    try {
      const [result] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: (autoFillData) => {
          const allInputs = [];
          const list = document.querySelectorAll("input, textarea, select, label");

          for (const input of list) {
            try {
              const name = input?.name;
              const labelText = document.querySelector(`label[for="${input.id}"]`)?.innerText || input.placeholder || '';
              const value = input?.value;
              const type = input?.type;

              if (
                !name ||
                !value ||
                value === '' ||
                type === 'hidden' ||
                type === 'button' ||
                type === 'submit' ||
                type === 'reset'
              ) {
                continue;
              }

              // 🟡 Handle <select> field with non-default option
              if (input.tagName.toLowerCase() === 'select') {
                const selectedIndex = input.selectedIndex;
                const selectedOption = input.options[selectedIndex];
                const selectedText = selectedOption?.innerHTML?.trim();
                const storedValue = autoFillData?.[name];

                const isDefaultOption = (selectedIndex === 0);
                if (selectedText && input.value !== storedValue) {
                  allInputs.push({
                    name: name,
                    value: selectedText,
                    type: 'select'
                  });
                }
              }
              else if (input.type === 'radio') {
                // 🟢 Handle <label> field with text content
                const isChecked = input.checked;
                if (isChecked && value !== autoFillData?.[name]) {
                  allInputs.push({
                    name: name,
                    value: input.innerHTML || labelText || 'Checked',
                    type: 'radio'
                  });
                }
              }
              else if (input.type === 'checkbox') {
                const isChecked = input.checked;
                if (isChecked && !(input.value === autoFillData?.[name] || autoFillData?.[name].toLowerCase() == 'checked')) {
                  allInputs.push({
                    name: name,
                    value: input.innerHTML || labelText || 'Checked',
                    type: 'checkbox'
                  });
                }
              }
              // 🔵 Handle standard inputs (non-file)
              else if (type !== 'file') {
                if (value && value !== autoFillData?.[name]) {
                  allInputs.push({
                    name: name,
                    value: value
                  });
                }
              }
              // 🟠 Handle file input
              else if (
                type === 'file' &&
                input.files &&
                input.files.length > 0
              ) {
                const file = input.files[0];
                if (file.name !== autoFillData?.[name]?.name) {
                  allInputs.push({
                    name: name,
                    value: `${file.name}, new file detected, if you want us to save it please upload it in our website`,
                    type: 'file'
                  });
                }
              }
            } catch (err) {
              console.warn("Skipping input due to error:", input, err);
            }
          }

          return allInputs;
        },
        args: [autoFillData]
      });

      try {
        const modifiedInputs = result.result;
        setAdaptiveLearningData(modifiedInputs);
        // send new data to backend and save it
        if (modifiedInputs?.length > 0) {
          console.log("new data: ", modifiedInputs);

          // Merge modifications into autoFillData
          const updatedAutoFillData = {
            ...autoFillData, ...Object.fromEntries(
              modifiedInputs.map(item => [item.name, item.value])
            )
          };

          // Save back to session storage
          chrome.storage.session.set({
            autoFillDataResult: {
              fillResults: {
                autoFillData2: updatedAutoFillData
              }
            }
          }, () => {
            console.log('✅ autoFillData2 updated in storage:', updatedAutoFillData);
          });

          // send the new data to backend
          await saveLearnedFormData(user.email, modifiedInputs);
        }
        setNewDataCount(modifiedInputs.length);
        console.log("Modified inputs checked:", modifiedInputs);
      } catch (err) {
        console.error("Failed to update adaptive learning data:", err);
        onStatusUpdate("⚠️ Failed to update data. Please try again.", "error");
      }
    } catch (err) {
      console.error("Failed to execute content script:", err);
      onStatusUpdate("⚠️ Script execution failed", "error");
    }
  };


  // --------------------- end of adaptive learning data checking ---------------------

  const handleLogout = async () => {
    try {
      setLoading(true);
      setLoadingMessage("Logging out...");
      await logout();

      // Also clear legacy + current user data
      if (chrome?.storage?.local) {
        await new Promise((resolve) => {
          chrome.storage.local.remove(["sabapplier_last_user"], () => {
            console.log("Legacy user data cleared");
            resolve();
          });
        });

        await new Promise((resolve) => {
          localStorage.removeItem('sabapplier_extension_logout')
          chrome.storage.local.remove(
            ["jwt_token", "user_data", "auth_timestamp"],
            () => {
              console.log("Auth data cleared");
              resolve();
            }
          );
        });
      }

      navigate("/");
    } catch (error) {
      console.error("Logout error:", error);
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };


  const handleToastClick = () => {
    setShowToast(false);
    toastRef.current = false;
    navigate('/data-preview');
  };

  const handleOpenWebsiteOnboarding = async () => {
    setOnboardingStatusMessage('');

    try {
      await chrome.tabs.create({
        url: WEBSITE_URL,
        active: true
      });

      setOnboardingStatusMessage('Complete all required profile fields on the website, then come back here and click Check Again.');
    } catch (err) {
      console.error('Failed to open onboarding website:', err);
      setOnboardingStatusMessage('Unable to open the website right now. Please try again.');
    }
  };

  const handleCheckOnboardingStatus = async () => {
    if (!chrome?.runtime?.sendMessage) {
      setOnboardingStatusMessage('Extension runtime unavailable. Please reopen the extension.');
      return;
    }

    setLoading(true);
    setLoadingMessage('Checking profile completion...');
    setOnboardingStatusMessage('');

    try {
      let syncResponse = null;

      try {
        syncResponse = await chrome.runtime.sendMessage({
          action: 'FORCE_FETCH_LATEST_PROFILE'
        });
      } catch (forceSyncError) {
        console.warn('FORCE_FETCH_LATEST_PROFILE failed while checking onboarding:', forceSyncError);
      }

      if (!syncResponse || !syncResponse.success) {
        syncResponse = await chrome.runtime.sendMessage({
          action: 'SYNC_AUTH_FROM_WEBSITE'
        });
      }

      if (!syncResponse || !syncResponse.success) {
        throw new Error(syncResponse?.error || 'Could not refresh profile');
      }

      await refreshAuth();

      if (syncResponse?.userData?.onboardingComplete === false) {
        setOnboardingStatusMessage('Your website profile is still incomplete. Please finish all required fields there first.');
      }
    } catch (err) {
      console.error('Failed to check onboarding status:', err);
      setOnboardingStatusMessage('Could not verify your profile right now. Please try again in a moment.');
    } finally {
      setLoading(false);
    }
  };

  // Refresh profile/docs without forcing logout-login
  const handleRefreshProfile = async () => {
    if (!chrome?.runtime?.sendMessage) {
      setToastMessage('Extension runtime unavailable. Please reopen extension.');
      setShowToast(true);
      return;
    }

    if (!token) {
      setError('No auth token found. Please login again.');
      return;
    }

    setError(null);
    setIsSyncingDocuments(true);
    try {
      let syncResponse = null;
      try {
        syncResponse = await chrome.runtime.sendMessage({
          action: 'FORCE_FETCH_LATEST_PROFILE'
        });
      } catch (forceSyncError) {
        console.warn('FORCE_FETCH_LATEST_PROFILE failed, falling back to website storage sync:', forceSyncError);
      }

      if (!syncResponse || !syncResponse.success) {
        syncResponse = await chrome.runtime.sendMessage({
          action: 'SYNC_AUTH_FROM_WEBSITE'
        });
      }

      if (!syncResponse || !syncResponse.success) {
        throw new Error(syncResponse?.error || 'Could not sync latest profile');
      }

      const syncedToken = syncResponse?.token || token;
      const latestProfile = syncResponse?.userData || userData || user || null;

      if (latestProfile && typeof window !== 'undefined') {
        localStorage.setItem('sabapplier_extension_jwt', syncedToken);
        localStorage.setItem('sabapplier_extension_user', JSON.stringify(latestProfile));
        localStorage.setItem('sabapplier_extension_sync_timestamp', Date.now().toString());
      }

      if (chrome?.storage?.local) {
        await chrome.storage.local.set({
          jwt_token: syncedToken,
          user_data: latestProfile || null,
          auth_timestamp: Date.now()
        });
      }

      if (chrome?.runtime?.sendMessage) {
        chrome.runtime.sendMessage({
          action: 'REFRESH_EXTENSION_DOCUMENTS'
        }).catch(() => {
          // No active listener in current view is fine.
        });
      }

      await refreshAuth();

      setToastMessage('Latest documents synced from vault.');
      setShowToast(true);
    } catch (err) {
      console.error('Failed to sync documents:', err);
      setToastMessage('Sync failed. Make sure website tab is open and logged in.');
      setShowToast(true);
    } finally {
      setIsSyncingDocuments(false);
    }
  };

  // Show loading state while JWT is being checked
  if (jwtLoading || loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900/30 to-slate-800 flex items-center justify-center">
        <Loader message={loadingMessage} />
      </div>
    );
  }

  // Show error state
  if (jwtError || error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900/30 to-slate-800 flex items-center justify-center p-4">
        <div className="text-center max-w-md mx-auto">
          <div className="w-20 h-20 bg-red-900/20 rounded-3xl flex items-center justify-center mx-auto mb-6 animate-bounce-slow">
            <span className="text-red-400 text-3xl">⚠️</span>
          </div>
          <h2 className="text-2xl font-bold text-white mb-4">Authentication Error</h2>
          <p className="text-gray-300 mb-8 leading-relaxed">{jwtError || error}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-8 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold rounded-2xl transition-all duration-300 shadow-lg hover:shadow-xl transform hover:scale-105"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  // Show login screen if not authenticated
  if (!isAuthenticated || !user) {
    console.log('Not authenticated, showing login screen');
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center p-4">
        <Login />
      </div>
    );
  }

  if (isOnboardingBlocked) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl shadow-xl p-8 text-center">
          <div className="w-20 h-20 bg-amber-100 rounded-3xl flex items-center justify-center mx-auto mb-6">
            <span className="text-3xl">📝</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 mb-3">Complete Your Website Profile First</h2>
          <p className="text-slate-600 leading-relaxed mb-6">
            You can use the extension only after your website profile is 100% complete and all required onboarding fields are filled.
          </p>
          <div className="space-y-3">
            <button
              onClick={handleOpenWebsiteOnboarding}
              className="w-full px-5 py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-2xl transition-colors"
            >
              Complete Profile On Website
            </button>
            <button
              onClick={handleCheckOnboardingStatus}
              className="w-full px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-900 font-semibold rounded-2xl transition-colors"
            >
              Check Again
            </button>
          </div>
          {onboardingStatusMessage && (
            <p className="mt-4 text-sm text-slate-500 leading-relaxed">{onboardingStatusMessage}</p>
          )}
        </div>
      </div>
    );
  }

  console.log('Authenticated, rendering main UI. User:', user);

  return (
    <div className="h-screen flex flex-col bg-white overflow-hidden">
      <Header
        user={user}
        onLogout={handleLogout}
        newDataCount={adaptiveLearningData.length}
        onLoadDocuments={handleRefreshProfile}
        isSyncingDocuments={isSyncingDocuments}
      />
      {/* Main content with responsive padding for header + mobile nav */}
      <main className="flex-1 header-offset px-3 sm:px-4 bg-white overflow-y-auto">
        <div className="max-w-7xl mx-auto h-full">
          <ErrorBoundary>
            <Routes>
              <Route path="/dashboard" element={
                <ErrorBoundary>
                  <Dashboard user={user} onLogout={handleLogout} newDataCount={adaptiveLearningData.length} />
                </ErrorBoundary>
              } />
              <Route path="/your-details" element={<MissedFields user={user} />} />
              {/* <Route path="/data-preview" element={<DataPreview user={user} adaptiveLearningData={adaptiveLearningData} newDataCount={adaptiveLearningData.length} />} /> */}
              <Route path="/shared-data" element={<SharedData user={user} />} />
              <Route path="/chat" element={<ChatSidePanel />} />

              {/* File Editing Routes */}
              <Route path="/file-editing" element={<FileEditingDashboard />} />
              <Route path="/file-editing/compress" element={<Compress />} />
              <Route path="/file-editing/convert" element={<Convert />} />
              <Route path="/file-editing/resize" element={<Resize />} />

              <Route path="/" element={<Navigate to="/chat" replace />} />
            </Routes>
          </ErrorBoundary>
        </div>
      </main>
      <ToastNotification
        message={toastMessage}
        visible={showToast}
        onClick={handleToastClick}
        onClose={() => { setShowToast(false); toastRef.current = false; }}
      />
    </div>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <SharedDataProvider>   {/* ✅ wrap everything inside context provider */}
        <AppInner />
      </SharedDataProvider>
    </ErrorBoundary>
  );
}

export default App;
