/* global chrome */

import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import Footer from './Footer';
import { WEBSITE_URL } from '../config';

export default function Login({ onLogin }) {
  const [pendingAction, setPendingAction] = useState(null);
  const [statusText, setStatusText] = useState('');

  const syncAuthFromWebsite = async () => {
    try {
      const result = await chrome.runtime.sendMessage({ action: 'SYNC_AUTH_FROM_WEBSITE' });
      return !!result?.isAuthenticated;
    } catch (error) {
      console.error('SYNC_AUTH_FROM_WEBSITE failed:', error);
      return false;
    }
  };

  const openWebsiteAuthTab = async (path, statusMessage) => {
    setPendingAction('opening');
    setStatusText(statusMessage);

    try {
      await chrome.tabs.create({
        url: `${WEBSITE_URL}${path}`,
        active: true
      });

      setStatusText('Sign in on the website tab, then return to the extension.');
    } catch (error) {
      console.error('Failed to start Google auth from extension:', error);
      setStatusText('Unable to open website login. Please try again.');
    } finally {
      setPendingAction(null);
    }
  };


  const handleOpenWebsiteSignin = async () => {
    await openWebsiteAuthTab('/signin?source=extension', 'Opening SabApplier sign in in a new tab...');
  };

  const handleCheckSigninStatus = async () => {
    setPendingAction('checking');
    setStatusText('Checking your website session...');
    try {
      const isAuthenticated = await syncAuthFromWebsite();
      if (isAuthenticated) {
        setStatusText('Signed in from website session.');
        if (onLogin) {
          onLogin();
        }
        return;
      }

      setStatusText('You are still signed out on the website. Open the website sign-in page first.');
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <div className="h-full flex flex-col">
      <div className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md mx-auto">
          {/* Header with Logo */}
          <div className="text-center mb-8 animate-fadeIn">
            <img
              src="/logo.jpeg"
              alt="SabApplier AI Logo"
              className="w-24 h-24 mx-auto mb-4 rounded-xl object-cover"
            />
            <h1 className="text-2xl font-bold text-gray-800 mb-2">
              Sign in on the website first
            </h1>
            <p className="text-gray-600 text-sm mb-6">
              To log in on the extension, you first need to log in on the website. Once you are logged in there, the extension will work for you.
            </p>
          </div>

          {/* Simple Button Container */}
          <div className="space-y-4">
            <button
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-4 rounded-lg transition-all duration-200 flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed shadow-md"
              onClick={handleOpenWebsiteSignin}
              disabled={pendingAction !== null}
              data-testid="login-button"
            >
              <span>
                {pendingAction === 'opening' ? 'Opening...' : 'Open Website Sign In'}
              </span>
              {pendingAction === null && <ArrowRight className="ml-2 h-4 w-4" />}
            </button>

            <button
              className="w-full bg-white hover:bg-gray-100 text-gray-800 font-medium py-3 px-4 rounded-lg transition-all duration-200 flex items-center justify-center border border-gray-300 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
              onClick={handleCheckSigninStatus}
              disabled={pendingAction !== null}
              data-testid="signup-button"
            >
              <span>
                {pendingAction === 'checking' ? 'Checking...' : 'I Already Signed In'}
              </span>
              {pendingAction === null && <ArrowRight className="ml-2 h-4 w-4" />}
            </button>
          </div>
          {statusText && (
            <p className="mt-3 text-center text-xs text-gray-600">{statusText}</p>
          )}
        </div>
      </div>

      {/* Footer */}
      <Footer />
    </div>
  );
}
