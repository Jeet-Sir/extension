import React, { useState, useEffect } from 'react';
import { Rocket, LogOut, PenSquare, MessageSquare } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import EmailLogin from '../services/API/EmailLogin';
import Footer from './Footer';
import { isValidUser, getUserDisplayName } from '../utils/userHelpers';
import { useSharedData } from "../context/SharedDataContext";

export default function Dashboard({ user, onLogout }) {
  const navigate = useNavigate();
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [error, setError] = useState(null);
  const { selectedPerson, selectPerson } = useSharedData();
  const [useMyData, setUseMyData] = useState(false);

  // Wallet state
  const [wallet, setWallet] = useState({
    balance: 0,
    totalEarned: 0,
    totalWithdrawn: 0,
  });
  const [successfulApplies, setSuccessfulApplies] = useState(0);
  const [withdrawLoading, setWithdrawLoading] = useState(false);
  const [withdrawMessage, setWithdrawMessage] = useState('');

  useEffect(() => {
    if (!isValidUser(user)) {
      setError('Invalid user information');
    }
  }, [user]);

  const handleAutoFill = async () => {
    setLoading(true);
    setStatus('Filling form data...');
    setShowSuccess(false);
    setError(null);

    try {
      if (!user || !user.email) {
        throw new Error('User email is missing. Please log in again.');
      }

      const dataSource = selectedPerson || (useMyData ? user : null);
      const isUsingSharedAccount = !!selectedPerson;

      let loginParams;
      if (isUsingSharedAccount) {
        loginParams = {
          userEmail: user.email,
          sharedAccountEmail: dataSource.email,
          shareId: dataSource.shareId || null,
          documents: dataSource.documents || {}
        };
      } else {
        loginParams = user.email;
      }

      const response = await EmailLogin(loginParams, (msg) => setStatus(msg));

      if (response.error) {
        throw new Error(response.error);
      }

      setShowSuccess(true);
      setTimeout(() => {
        setLoading(false);
        setStatus('');
      }, 3000);
    } catch (err) {
      setError(err.message || 'Something went wrong during auto-fill.');
      setTimeout(() => {
        setLoading(false);
        setStatus('');
      }, 5000);
    }
  };

  const handleWithdraw = async () => {
    setWithdrawLoading(true);
    setWithdrawMessage('');
    setTimeout(() => {
      setWallet((prev) => ({
        ...prev,
        balance: 0,
        totalWithdrawn: prev.totalWithdrawn + prev.balance,
      }));
      setWithdrawLoading(false);
      setWithdrawMessage('Withdrawal requested successfully ✅');
    }, 2000);
  };

  if (error) {
    return (
      <div className="p-8 bg-gradient-to-b from-slate-800 to-slate-900 rounded-xl shadow-lg border border-red-300/20">
        <div className="text-center mb-6">
          <h3 className="mt-4 text-xl font-bold text-white">Something went wrong</h3>
          <p className="mt-2 text-gray-400">{error}</p>
        </div>
        <div className="flex justify-center space-x-4">
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg"
          >
            Reload
          </button>
          <button
            onClick={onLogout}
            className="px-4 py-2 bg-red-900/30 hover:bg-red-800/50 text-red-400 rounded-lg flex items-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-white overflow-hidden" data-testid="dashboard">
      <div className="flex-1 bg-white py-1 overflow-hidden">
        <div className="max-w-4xl mx-auto px-3 sm:px-4 h-full">
          <div className="flex flex-col justify-center h-full text-center">
            <div className="space-y-2">

              {/* Header */}
              {!selectedPerson && (
                <>
                  <h1 className="text-lg md:text-xl font-bold text-gray-700 mb-0.1">
                    Welcome back, {getUserDisplayName(user)?.split(' ')[0] || 'User'}! 👋
                  </h1>
                  <p className="text-sm text-gray-600 mb-0.1 max-w-2xl">
                    Apply faster & easier with AI-powered automation
                  </p>
                </>
              )}

              {/* HIDDEN FOR NOW - Apply & Earn feature
              <div
                className={`mb-2 italic font-medium text-xs ${Number(wallet?.balance ?? 0) >= 500 ? "text-green-600" : "text-black-600"
                  }`}
              >
                💡 You can withdraw once you reach ₹500 or more.
              </div>
              */}

              {/* HIDDEN FOR NOW - Apply & Earn component
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg px-3 py-0.5 text-sm w-full md:w-72 mx-auto">
                ... Apply & Earn content commented out ...
              </div>
              */}

              {/* HIDDEN FOR NOW - Shared Data section
              <div className="max-w-2xl mx-auto mt-3">
                ... Using Shared Data content commented out ...
              </div>
              */}

              {/* Auto Fill Section */}
              <div className="mb-0">
                <div className="inline-block p-2">
                  <PenSquare size={15} className="mx-auto mb-0.1 text-blue-600" />
                  <h3 className="text-base font-bold text-gray-800 mb-0.5">Auto Fill Details</h3>
                  <p className="text-xs text-gray-600 mb-0.1 max-w-md mx-auto">
                    Automatically fill forms with your saved information on SabApplier
                  </p>
                </div>
              </div>

              {/* CTA */}
              <div className="mb-0 flex justify-center gap-3">
                {/* HIDDEN FOR NOW - AutoFill Form button
                <button
                  onClick={handleAutoFill}
                  disabled={loading || (!selectedPerson && !user)}
                  className="inline-flex items-center px-6 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg shadow transform hover:scale-105 transition-all duration-200 disabled:opacity-70 disabled:transform-none"
                >
                  {loading ? (
                    <>
                      <span className="mr-2">⏳</span> Filling Forms...
                    </>
                  ) : (
                    <>
                      <Rocket className="w-4 h-4 mr-0.5" /> AutoFill Form
                    </>
                  )}
                </button>
                */}

                <button
                  onClick={() => navigate('/chat')}
                  className="inline-flex items-center px-6 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg shadow transform hover:scale-105 transition-all duration-200"
                >
                  <MessageSquare className="w-4 h-4 mr-1.5" /> Chat with AI
                </button>
              </div>

              {/* Disclaimer */}
              <div className="max-w-3xl mx-auto px-4 py-0.5 text-center text-xs text-gray-500">
                <p><b>Disclaimer</b>: AI can make mistakes, please verify all information before submitting.</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Status Message */}
      {status && (
        <div className={`mx-auto max-w-2xl px-4 mb-4 ${showSuccess ? 'text-green-700 bg-green-100 border-green-200'
          : 'text-blue-700 bg-blue-100 border-blue-200'
          } rounded-lg p-4 border shadow-sm`}>
          <div className="flex items-center justify-center">
            {loading && <span className="mr-2">⏳</span>}
            <p className="font-medium">{status}</p>
          </div>
        </div>
      )}

      {/* Loading Overlay */}
      {loading && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white p-8 rounded-xl shadow-xl flex flex-col items-center">
            <div className="mb-4 w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
            <p className="text-lg font-medium text-gray-800">{status || 'Processing...'}</p>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
