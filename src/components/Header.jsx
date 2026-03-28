/* global chrome */

import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import DataSourceSelector from './DataSourceSelector';
import {
  LayoutDashboard,
  FileText,
  RefreshCw,
  Eye,
  User,
  LogOut,
  Settings,
  Menu,
  X,
  ChevronDown,
  Share2,       // good for data share
  Database,     // good if you want database/data source look
  Users,
  MessageSquare
} from 'lucide-react';
import { useSharedData } from "../context/SharedDataContext";
import SharedData from "./SharedData";
import { WEBSITE_URL, DJANGO_API_URL } from '../config';


const Header = ({ user, onLogout, newDataCount, onLoadDocuments, isSyncingDocuments = false }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { selectedPerson, selectPerson } = useSharedData();
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [notFilledCount, setNotFilledCount] = useState(0);
  const profileRef = useRef(null);
  const [savedUsers, setSavedUsers] = useState([]);
  const [currentDataSource, setCurrentDataSource] = useState(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [, setIsSwitchingDataSource] = useState(false);
  const [, setDataSourceStatus] = useState('');
  const filteredUsers = savedUsers.filter(([email, data]) =>
    (data.name || email).toLowerCase().includes(searchTerm.toLowerCase())
  );
  const normalizePhone = (obj) => {
    return (
      obj?.phone ||
      obj?.phone_number ||
      obj?.mobile ||
      obj?.contact_number ||
      obj?.contact ||
      null
    );
  };



  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 10);
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);



  useEffect(() => {
    const interval = setInterval(() => {
      chrome.storage.session.get('autoFillDataResult', (data) => {
        const notFilled = data?.autoFillDataResult?.fillResults?.notFilled || [];
        setNotFilledCount(notFilled.length);
      });
    }, 2000); // Poll every 2 seconds

    return () => clearInterval(interval);
  }, []);

  // Listen for openDataPreview message to navigate from anywhere
  useEffect(() => {
    if (!chrome?.runtime?.onMessage) return;
    const handler = (message, sender, sendResponse) => {
      if (message.action === 'openDataPreview' && location.pathname !== '/data-preview') {
        navigate('/data-preview');
      }
    };
    chrome.runtime.onMessage.addListener(handler);
    return () => chrome.runtime.onMessage.removeListener(handler);
  }, [navigate, location.pathname]);

  // Close profile menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setShowProfileMenu(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Load current data source from storage
  const loadCurrentDataSource = () => {
    if (!chrome?.storage?.local) {
      console.log('Chrome storage not available, using default data source');
      return;
    }

    chrome.storage.local.get(['sabapplier_last_user'], (result) => {
      if (chrome.runtime.lastError) {
        console.error('Error loading current data source:', chrome.runtime.lastError);
        return;
      }

      const lastUser = result.sabapplier_last_user;
      console.log('Loaded current data source:', lastUser);

      if (lastUser) {
        setCurrentDataSource(lastUser);
      }
    });
  };


  // Load saved users from chrome storage and API
  const loadSavedUsers = () => {
    console.log('Attempting to load saved users and shared accounts...');
    if (!user || !user.email) {
      setSavedUsers([]);
      return;
    }

    chrome.storage.local.get(['sabapplier_users'], (result) => {
      if (chrome.runtime.lastError) {
        console.error('Error loading saved users:', chrome.runtime.lastError);
        setSavedUsers([]);
        return;
      }

      const users = result.sabapplier_users || {};
      if (!users[user.email]) {
        users[user.email] = { name: user.name || user.email.split('@')[0] };
      }

      const apiUrl = `${DJANGO_API_URL}/users/shared-accounts/?email=${encodeURIComponent(user.email)}`;
      fetch(apiUrl)
        .then((response) => response.json())
        .then((data) => {
          console.log('Shared accounts from API:', data);

          const sharedUsers = {}; // ✅ declared only here
          if (data.accounts && Array.isArray(data.accounts)) {
            data.accounts.forEach((account) => {
              sharedUsers[account.email] = { ...account };
            });
          }
          const mergedUsers = { ...users, ...sharedUsers };
          setSavedUsers(Object.entries(mergedUsers));
        })
        .catch((error) => {
          console.error('Error fetching shared accounts:', error);
          setSavedUsers(Object.entries(users));
        });
    });
  };



  // Handle data source selection
  const handleAccountSelect = async (email, data) => {
    setIsSwitchingDataSource(true);

    const isSharedAccount = data.type === 'shared';
    const displayName = data.name || email.split('@')[0];

    setDataSourceStatus(`${isSharedAccount ? `Switching to ${displayName}'s data` : 'Using my own data'}...`);

    if (!email || !data) {
      setDataSourceStatus('Data source not found');
      setTimeout(() => setIsSwitchingDataSource(false), 3000);
      return;
    }

    try {
      // Prepare the data source object
      const dataSourceData = {
        email,
        name: displayName,
        //phone: normalizePhone(data),
        phone: isSharedAccount ? normalizePhone(data) : null,
        type: data.type || 'self',
        isShared: isSharedAccount,
        shareId: data.shareId || null
      };

      console.log('Switching data source:', dataSourceData);

      // Update the current data source state
      setCurrentDataSource(dataSourceData);
      selectPerson(dataSourceData);

      // Save selected data source to storage
      if (chrome?.storage?.local) {
        await new Promise((resolve, reject) => {
          chrome.storage.local.set({
            sabapplier_last_user: dataSourceData
          }, () => {
            if (chrome.runtime.lastError) {
              reject(chrome.runtime.lastError);
            } else {
              resolve();
            }
          });
        });
      }

      setDataSourceStatus(`Now using ${isSharedAccount ? `${displayName}'s` : 'your own'} data for autofill`);
      setTimeout(() => {
        setIsSwitchingDataSource(false);
        setDataSourceStatus('');
      }, 2000);

    } catch (err) {
      console.error('Error selecting data source:', err);
      setDataSourceStatus('Error selecting data source');
      setTimeout(() => setIsSwitchingDataSource(false), 3000);
    }
  };

  // Ensure currentDataSource is always set to a valid value
  useEffect(() => {
    if (!currentDataSource && user && user.email) {
      const selfData = {
        email: user.email,
        name: user.name || user.email.split('@')[0],
        //phone: normalizePhone(user),
        type: 'self',
        isShared: false,
        shareId: null
      };

      setCurrentDataSource(selfData);
      selectPerson(selfData);
    }
  }, [currentDataSource, user]);



  const getInitials = (name) => {
    if (!name) return 'U';
    return name
      .split(' ')
      .map(word => word.charAt(0))
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const isActive = (path) => {
    return location.pathname === path;
  };

  const navItems = [
    // Navigation items commented out to save space
  ];

  return (
    <header className={`fixed top-0 left-0 right-0 z-[9999] bg-gradient-to-r from-slate-900 via-blue-900 to-slate-800 border-b border-blue-300/20 shadow-md transition-all duration-300`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14">
          {/* Left Side - Brand */}
          <div className="flex items-center gap-2 group transition-all duration-300 hover:scale-105">
            <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center shadow-md overflow-hidden border border-blue-200/40 group-hover:border-blue-300/60 transition-all duration-300">
              <img src="/logos/logo-128.png" alt="SabApplier AI Logo" className="w-5 h-5" />
            </div>
            <div className="block">
              <h1 className="text-base font-bold text-white">SabApplier <span className="text-blue-300 font-extrabold">AI</span></h1>
              <p className="text-xs text-gray-300 hidden sm:block">Smart Form Automation</p>
            </div>
          </div>


          {/* Right Side - File Tools & User Profile */}
          <div className="relative flex items-center gap-2" ref={profileRef}>

            {/* Home/Chat Button - Shows on file-editing pages */}
            {location.pathname.startsWith('/file-editing') && (
              <button
                onClick={() => navigate('/chat')}
                className="flex items-center gap-1.5 px-2 py-1.5 text-white border border-green-400/40 rounded-md font-medium text-xs transition-all duration-300 hover:bg-green-500/20 hover:border-green-400/60 hover:shadow-sm backdrop-blur-sm mr-1"
                title="Back to Chat"
              >
                <MessageSquare className="w-4 h-4 text-green-400 flex-shrink-0" />
                <span className="whitespace-nowrap">Chat</span>
              </button>
            )}

            {/* File Editing Tools Button */}
            <button
              onClick={() => navigate('/file-editing')}
              className="flex items-center gap-1.5 px-2 py-1.5 text-white border border-blue-300/30 rounded-md font-medium text-xs transition-all duration-300 hover:bg-white/10 hover:border-blue-300/50 hover:shadow-sm backdrop-blur-sm mr-1"
              title="File Tools"
            >
              <FileText className="w-4 h-4 text-blue-300 flex-shrink-0" />
              <span className="whitespace-nowrap">File edit</span>
            </button>

            {/* Manual sync button for latest vault docs/profile */}
            <button
              onClick={onLoadDocuments}
              className="flex items-center gap-1.5 px-2 py-1.5 text-white border border-cyan-300/30 rounded-md font-medium text-xs transition-all duration-300 hover:bg-white/10 hover:border-cyan-300/60 hover:shadow-sm backdrop-blur-sm mr-1 disabled:opacity-60 disabled:cursor-not-allowed"
              title="Load latest documents from website vault"
              disabled={isSyncingDocuments}
            >
              <RefreshCw className={`w-4 h-4 text-cyan-300 flex-shrink-0 ${isSyncingDocuments ? 'animate-spin' : ''}`} />
              <span className="whitespace-nowrap">{isSyncingDocuments ? 'Loading...' : 'Load Docs'}</span>
            </button>

            {/* User Profile Menu */}
            <button
              onClick={() => setShowProfileMenu(!showProfileMenu)}
              className="flex items-center gap-2 px-2 py-1.5 text-white border border-blue-300/30 rounded-md font-medium text-xs transition-all duration-300 hover:bg-white/10 hover:border-blue-300/50 hover:shadow-sm backdrop-blur-sm"
              title="User menu"
            >
              <div className="w-6 h-6 bg-gradient-to-br from-blue-500 to-blue-600 rounded-full flex items-center justify-center border border-white/30">
                <User className="w-3 h-3 text-white" />
              </div>
              <span className="hidden sm:block">
                {user?.name?.split(' ')[0] || 'User'}
              </span>
              <ChevronDown
                className="w-3 h-3 transition-transform duration-200"
                style={{ transform: showProfileMenu ? 'rotate(180deg)' : 'rotate(0deg)' }}
              />
            </button>

            {showProfileMenu && (
              <div className="absolute top-full right-0 mt-1 w-56 bg-gradient-to-b from-slate-800 to-slate-900 rounded-lg shadow-xl border border-blue-200/20 py-2 z-50 backdrop-blur-sm">
                {/* User Info in Menu */}
                <div className="px-3 py-2 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg flex items-center justify-center border border-white/30">
                      <span className="text-white font-bold text-sm">{user?.name?.charAt(0) || 'U'}</span>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white">{user?.name || 'User'}</p>
                      <p className="text-xs text-gray-400">{user?.email || 'user@example.com'}</p>
                    </div>
                  </div>
                </div>

                {/* Menu Items */}
                <div className="py-1">
                  <a
                    href={`${WEBSITE_URL}/dashboard?tab=profile`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full px-3 py-1.5 text-left text-white/90 hover:bg-white/10 hover:text-blue-300 transition-all duration-200 flex items-center gap-2 group"
                    onClick={() => setShowProfileMenu(false)}
                  >
                    <div className="w-6 h-6 bg-blue-900/30 rounded-lg flex items-center justify-center group-hover:scale-110 transition-transform">
                      <User className="w-3 h-3 text-blue-400" />
                    </div>
                    <div>
                      <span className="font-medium text-xs">Profile Settings</span>
                      <p className="text-xs text-gray-400">Manage your account</p>
                    </div>
                  </a>

                  <a
                    href={`${WEBSITE_URL}/dashboard?tab=documents`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full px-3 py-1.5 text-left text-white/90 hover:bg-white/10 hover:text-blue-300 transition-all duration-200 flex items-center gap-2 group"
                    onClick={() => setShowProfileMenu(false)}
                  >
                    <div className="w-6 h-6 bg-green-900/30 rounded-lg flex items-center justify-center group-hover:scale-110 transition-transform">
                      <Settings className="w-3 h-3 text-green-400" />
                    </div>
                    <div>
                      <span className="font-medium text-xs">Edit Data</span>
                      <p className="text-xs text-gray-400">Update your information</p>
                    </div>
                  </a>

                  <div className="border-t border-white/10 my-1"></div>

                  <button
                    onClick={() => {
                      setShowProfileMenu(false);
                      onLogout();
                    }}
                    className="w-full px-3 py-1.5 text-left text-red-400 hover:bg-red-900/20 transition-all duration-200 flex items-center gap-2 group"
                  >
                    <div className="w-6 h-6 bg-red-900/30 rounded-lg flex items-center justify-center group-hover:scale-110 transition-transform">
                      <LogOut className="w-3 h-3 text-red-400" />
                    </div>
                    <div>
                      <span className="font-medium text-xs">Logout</span>
                      <p className="text-xs text-red-400">Sign out of your account</p>
                    </div>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Navigation - Hidden to save space */}
      </div>
    </header>
  );
};

export default Header;
