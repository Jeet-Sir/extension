/* global chrome */

import React, { useState, useEffect, useRef } from 'react';
import './ChatSidePanel.css';
import useJWTAuth from '../hooks/useJWTAuth';
import jwtAuthService from '../services/API/JWTAuthService';
import { Send, Paperclip, FileText, MessageSquare, Database, Play, Copy, RefreshCw, ChevronDown, ChevronUp, Sparkles, User, HelpCircle } from 'lucide-react';
import { NODE_API_URL } from '../config';

const SuggestedFillsGroup = ({ fills, onExecute, showDebug }) => {
    const [isExpanded, setIsExpanded] = useState(false);

    if (!fills || fills.length === 0) return null;

    return (
        <div className="suggested-fills-container">
            <div
                className="fills-header"
                onClick={() => setIsExpanded(!isExpanded)}
            >
                <div className="fills-title">
                    <Sparkles size={14} className="text-blue-500" />
                    <span>Suggested Fills</span>
                    <span className="fills-count">{fills.length}</span>
                </div>
                {showDebug && (
                    <button
                        className="fill-all-btn"
                        onClick={(e) => {
                            e.stopPropagation();
                            onExecute(fills);
                        }}
                        style={{ marginLeft: 'auto', marginRight: '8px', fontSize: '10px', padding: '2px 6px' }}
                    >
                        Fill All
                    </button>
                )}
                {isExpanded ? <ChevronUp size={16} className="chevron-icon" /> : <ChevronDown size={16} className="chevron-icon" />}
            </div>

            {isExpanded && (
                <div className="fills-content">
                    <div className="fills-list">
                        {fills.map((fill, i) => (
                            <div key={i} className="fill-card">
                                <div className="fill-info">
                                    <span className="fill-label">{fill.label}</span>
                                    <input
                                        className="fill-value-input"
                                        defaultValue={fill.suggested_value}
                                        readOnly
                                    />
                                </div>
                                {showDebug && (
                                    <button
                                        className="fill-btn"
                                        onClick={() => onExecute([fill])}
                                        title="Fill this field"
                                    >
                                        Fill
                                    </button>
                                )}
                            </div>
                        ))}

                    </div>
                </div>
            )}
        </div>
    );
};

const SHOW_DEBUG_CONTROLS = false;

const ChatSidePanel = () => {
    const { userData: user, token } = useJWTAuth();
    const [activeTab, setActiveTab] = useState('chat'); // chat, vault, form
    const [messages, setMessages] = useState([]);
    const [inputMessage, setInputMessage] = useState('');
    const [isTyping, setIsTyping] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [userDocuments, setUserDocuments] = useState([]);
    const [userProfile, setUserProfile] = useState({});
    const [currentFormData, setCurrentFormData] = useState(null);
    const [mappedFields, setMappedFields] = useState([]);

    const messagesEndRef = useRef(null);
    const fileInputRef = useRef(null);
    const messagesLoaded = useRef(false);

    const getCanonicalUserId = (userCandidate = user) => (
        userCandidate?.userId ||
        userCandidate?.id ||
        userCandidate?.user_id ||
        userCandidate?.user?.userId ||
        userCandidate?.user?.id ||
        userCandidate?.user?.user_id ||
        userCandidate?.email ||
        userCandidate?.user?.email ||
        'anonymous'
    );

    const normalizeDocuments = (docsCandidate) => {
        if (Array.isArray(docsCandidate)) {
            return docsCandidate;
        }
        if (!docsCandidate || typeof docsCandidate !== 'object') {
            return [];
        }

        return Object.entries(docsCandidate).map(([name, value]) => {
            const payload = value && typeof value === 'object' ? value : {};
            return {
                ...payload,
                name: payload.name || name,
                documentType: payload.documentType || name
            };
        });
    };

    const loadDocsFromSyncedProfile = (userId) => {
        try {
            const syncedProfileRaw = localStorage.getItem('sabapplier_extension_user');
            if (!syncedProfileRaw) return [];

            const syncedProfile = JSON.parse(syncedProfileRaw);
            const docs = normalizeDocuments(syncedProfile?.documents);
            if (docs.length > 0) {
                localStorage.setItem(`userDocuments_${userId}`, JSON.stringify(docs));
            }
            return docs;
        } catch (error) {
            console.error('Failed to parse synced profile documents:', error);
            return [];
        }
    };

    // Scroll to bottom of chat
    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages, isTyping]);

    // Load chat messages from storage on mount
    useEffect(() => {
        if (!chrome?.storage?.session) return;

        chrome.storage.session.get(['chatMessages'], (result) => {
            if (result.chatMessages && Array.isArray(result.chatMessages)) {
                setMessages(result.chatMessages);
                console.log('✅ Loaded', result.chatMessages.length, 'chat messages from storage');
            }
            messagesLoaded.current = true;
        });
    }, []);

    // Save chat messages to storage whenever they change
    useEffect(() => {
        if (!chrome?.storage?.session || !messagesLoaded.current) return;

        chrome.storage.session.set({ chatMessages: messages }, () => {
            if (chrome.runtime.lastError) {
                console.error('Failed to save chat messages:', chrome.runtime.lastError);
            }
        });
    }, [messages]);

    // Load initial data
    useEffect(() => {
        loadUserDocuments();
        loadUserProfile();

        // Auto-analyze form on mount
        handleAnalyzeForm();

        // Listen for form analysis results
        const messageListener = (message) => {
            if (message.action === 'formAnalyzed') {
                setCurrentFormData(message.data);
                // Don't switch tab automatically on auto-analysis to keep chat open
                // setActiveTab('form'); 
            }
            if (message.action === 'REFRESH_EXTENSION_DOCUMENTS') {
                loadUserDocuments();
                loadUserProfile();
            }
        };
        chrome.runtime.onMessage.addListener(messageListener);
        return () => chrome.runtime.onMessage.removeListener(messageListener);
    }, []);

    const loadUserDocuments = async () => {
        const userId = getCanonicalUserId();

        // 1. Try to load from local storage first (fast)
        const saved = localStorage.getItem(`userDocuments_${userId}`);
        if (saved) {
            try {
                const parsedSaved = JSON.parse(saved);
                setUserDocuments(normalizeDocuments(parsedSaved));
            } catch (error) {
                console.error('Failed to parse cached user documents:', error);
            }
        }

        // 1.5 If profile sync data is available, use it as fallback/refresh source
        const syncedDocs = loadDocsFromSyncedProfile(userId);
        if (syncedDocs.length > 0) {
            setUserDocuments(syncedDocs);
        }

        // 2. Fetch from Node backend if user is logged in
        if (user) {
            if (userId === 'anonymous') return;

            try {
                const response = await fetch(`${NODE_API_URL}/user/${userId}/documents`);
                if (response.ok) {
                    const docs = normalizeDocuments(await response.json());
                    setUserDocuments(docs);
                    localStorage.setItem(`userDocuments_${userId}`, JSON.stringify(docs));
                    console.log(`✅ Loaded ${docs.length} documents from backend for user ${userId}`);
                }
            } catch (error) {
                console.error("Failed to load documents from backend:", error);
            }
        }
    };

    // Reload docs when user changes
    useEffect(() => {
        loadUserDocuments();
        loadUserProfile();
    }, [user]);

    const loadUserProfile = () => {
        const userId = getCanonicalUserId();
        const saved = localStorage.getItem(`userProfile_${userId}`);
        if (saved) {
            setUserProfile(JSON.parse(saved));
        } else {
            setUserProfile({});
        }
    };

    const saveUserDocuments = (docs) => {
        const userId = getCanonicalUserId();
        localStorage.setItem(`userDocuments_${userId}`, JSON.stringify(docs));
        setUserDocuments(docs);
    };

    const saveUserProfile = (profile) => {
        const userId = getCanonicalUserId();
        localStorage.setItem(`userProfile_${userId}`, JSON.stringify(profile));
        setUserProfile(profile);
    };

    // --- CHAT HANDLERS ---

    const handleChipClick = (text) => {
        setMessages(prev => [...prev, { role: 'user', content: text }]);
        // Mock the typing simulation or actual send
        setInputMessage(''); // Clear if anything was typed
        // Trigger the actual send logic with this text
        handleSendMessage(text);
    };

    const handleSendMessage = async (textOverride = null) => {
        const textToSend = textOverride || inputMessage;
        if (!textToSend.trim()) return;

        if (!textOverride) {
            setMessages(prev => [...prev, { role: 'user', content: textToSend }]);
            setInputMessage('');
        }

        setIsTyping(true);
        const userMsgContent = textToSend;

        try {
            // Refresh form data to ensure we have the latest fields (e.g. if user navigated)
            const latestFormData = await handleAnalyzeForm();
            const formDataToUse = latestFormData || currentFormData;

            // Prepare minimal fields
            const fieldsMinimal = formDataToUse?.fields?.map(f => ({
                label: f.label,
                input_type: f.input_type,
                options: f.options ? f.options.map(o => o.text || o.value) : [],
                selector_css: f.selector_css,
                selector_id: f.selector_id,
                selector_name: f.selector_name,
                description: f.description || '',
                validation: f.validation || null
            })) || [];

            const userId = getCanonicalUserId();

            // Format history: exclude current message which is `userMsgContent` (sent as 'message')
            // and filter out system messages or complex objects if needed, but simple role/content is fine.
            // We want the *previous* messages.
            const chatHistory = messages
                .filter(m => m.role === 'user' || m.role === 'assistant')
                .map(m => ({
                    role: m.role,
                    content: m.content || ""
                }));

            const headers = { 'Content-Type': 'application/json' };
            if (token) {
                headers.Authorization = `Bearer ${token}`;
            }

            const response = await fetch(`${NODE_API_URL}/chat`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    message: userMsgContent,
                    userId,
                    chatHistory, // Pass history
                    userProfile: user, // Pass rich profile data directly
                    pageUrl: formDataToUse?.page_url,
                    pageTitle: formDataToUse?.page_title,
                    pageSignature: formDataToUse?.page_signature,
                    fieldsMinimal
                })
            });

            if (!response.ok) throw new Error('Chat request failed');
            const result = await response.json();

            setMessages(prev => [...prev, {
                role: 'assistant',
                content: result.aiResponse,
                suggestedFills: result.suggestedFills,
                creditInfo: result.creditInfo || null
            }]);

            // AUTO-INJECT LOGIC
            // If we have suggested fills, apply them immediately
            if (result.suggestedFills && result.suggestedFills.length > 0) {
                console.log("⚡ Auto-injecting suggested fills...");
                await handleExecuteAutofill(result.suggestedFills);
            }

        } catch (error) {
            console.error('Chat error:', error);
            setMessages(prev => [...prev, { role: 'system', content: 'Sorry, I encountered an error. Please try again.' }]);
        } finally {
            setIsTyping(false);
        }
    };

    // Unified file processor
    const processFiles = async (files) => {
        if (!files || files.length === 0) return;

        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            setMessages(prev => [...prev, { role: 'system', content: `📄 Analyzing ${file.name}...` }]);

            try {
                const base64 = await fileToBase64(file);
                const response = await fetch(`${NODE_API_URL}/process-document`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        fileName: file.name,
                        fileDataUri: base64,
                        userId: getCanonicalUserId()
                    })
                });

                if (!response.ok) throw new Error('Processing failed');
                const result = await response.json();

                if (result.duplicate) {
                    setMessages(prev => [...prev, {
                        role: 'system',
                        content: `⚠️ You already have a ${result.documentType} uploaded`,
                        creditInfo: result.creditInfo || null
                    }]);
                } else {
                    const newDocs = [...userDocuments, result];
                    saveUserDocuments(newDocs);

                    // Merge profile data
                    if (result.extractedData && result.profileSection) {
                        const newProfile = { ...userProfile };
                        if (!newProfile[result.profileSection]) newProfile[result.profileSection] = {};
                        Object.assign(newProfile[result.profileSection], result.extractedData);
                        saveUserProfile(newProfile);

                        try {
                            const partialUpdate = { [result.profileSection]: result.extractedData };
                            await jwtAuthService.updateProfile(partialUpdate);
                            console.log("✅ Document data synced to Django");
                        } catch (err) {
                            console.error("❌ Failed to sync document data to Django:", err);
                        }
                    }

                    setMessages(prev => [...prev, {
                        role: 'assistant',
                        content: `✅ Successfully analyzed and stored your ${result.documentType}`,
                        document: result,
                        creditInfo: result.creditInfo || null
                    }]);
                }

            } catch (error) {
                console.error('File upload error:', error);
                setMessages(prev => [...prev, { role: 'system', content: `❌ Failed to process ${file.name}` }]);
            }
        }
    };

    const handleFileUpload = async (e) => {
        await processFiles(e.target.files);
    };

    // Drag & Drop Handlers
    const handleDragOver = (e) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = (e) => {
        e.preventDefault();
        setIsDragging(false);
    };

    const handleDrop = async (e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            await processFiles(e.dataTransfer.files);
        }
    };

    // Paste Handler
    const handlePaste = async (e) => {
        if (e.clipboardData.files && e.clipboardData.files.length > 0) {
            e.preventDefault();
            await processFiles(e.clipboardData.files);
        }
    };

    const fileToBase64 = (file) => {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    };

    // --- FORM HANDLERS ---

    const handleAnalyzeForm = async () => {
        try {
            const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
            if (tabs.length === 0) return null;

            const url = tabs[0].url;
            if (url && (url.startsWith('chrome://') || url.startsWith('edge://') || url.startsWith('about:') || url.startsWith('chrome-extension://'))) {
                return null;
            }

            const tabId = tabs[0].id;
            let data = null;
            const scoreFormData = (candidate) => Array.isArray(candidate?.fields) ? candidate.fields.length : -1;

            // Helper to send message safely
            const fetchFormData = async (frameId = null) => {
                try {
                    if (typeof frameId === 'number') {
                        return await chrome.tabs.sendMessage(tabId, { action: 'getFormData' }, { frameId });
                    }
                    return await chrome.tabs.sendMessage(tabId, { action: 'getFormData' });
                } catch (e) {
                    return null;
                }
            };

            // For iframe-based forms (e.g. Fillout embeds), inspect every frame and keep the richest result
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
                } catch (err) {
                    console.warn("Failed to inspect subframes for form data:", err);
                }

                return bestData;
            };

            // 1. Try fetching immediately (top frame + subframes)
            data = await fetchBestFrameData(await fetchFormData());

            if (data && scoreFormData(data) > 0) {
                setCurrentFormData(data);
                // Trigger background check for form cache (logging purposes)
                chrome.runtime.sendMessage({
                    action: 'CHECK_FORM_CACHE',
                    payload: {
                        page_url: data.page_url,
                        page_signature: data.page_signature,
                        fields: data.fields
                    }
                });
                return data;
            }

            // 2. If failed, inject script and try again
            console.log("Injecting content script...");
            await chrome.scripting.executeScript({
                target: { tabId, allFrames: true },
                files: ['content-script.js']
            });

            // 3. Wait a bit and fetch again
            return new Promise(resolve => {
                const attemptFetch = async (attempt = 1) => {
                    const res = await fetchBestFrameData(await fetchFormData());
                    const score = scoreFormData(res);

                    if (res && score > 0) {
                        setCurrentFormData(res);
                        chrome.runtime.sendMessage({
                            action: 'CHECK_FORM_CACHE',
                            payload: {
                                page_url: res.page_url,
                                page_signature: res.page_signature,
                                fields: res.fields
                            }
                        });
                        resolve(res);
                        return;
                    }

                    if (attempt < 5) {
                        setTimeout(() => {
                            attemptFetch(attempt + 1);
                        }, 400);
                        return;
                    }

                    if (res) {
                        setCurrentFormData(res);
                        chrome.runtime.sendMessage({
                            action: 'CHECK_FORM_CACHE',
                            payload: {
                                page_url: res.page_url,
                                page_signature: res.page_signature,
                                fields: res.fields
                            }
                        });
                        resolve(res);
                        return;
                    }

                    resolve(null);
                };

                setTimeout(() => {
                    attemptFetch(1);
                }, 500);
            });

        } catch (error) {
            console.error("Analysis error:", error);
            return null;
        }
    };

    const [isMapping, setIsMapping] = useState(false);

    const handleMapWithLLM = async () => {
        if (!currentFormData || isMapping) return;

        setIsMapping(true);
        // Use background to call Node API (to avoid mixed content if needed, though localhost is usually fine)
        // We'll use the same flow as EmailLogin.js for consistency: send INTELLIGENT_AUTOFILL to background
        // But here we want the MAPPING back to display, not just auto-apply.

        try {
            const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
            const response = await chrome.runtime.sendMessage({
                action: 'INTELLIGENT_AUTOFILL',
                payload: {
                    page_url: currentFormData.page_url,
                    page_signature: currentFormData.page_signature,
                    page_title: currentFormData.page_title,
                    fields: currentFormData.fields,
                    userDocuments: userDocuments, // Send our local vault docs
                    userId: getCanonicalUserId()
                }
            });

            if (response && response.success) {
                const mapped = response.data.mappedFields || [];
                setMappedFields(mapped);

                // Also push a chat-style message so UI card appears like other platforms
                if (mapped.length > 0) {
                    setMessages(prev => [
                        ...prev,
                        {
                            role: 'assistant',
                            content: `I've mapped ${mapped.length} fields for you.`,
                            suggestedFills: mapped
                        }
                    ]);
                }
            } else {
                console.error("Mapping failed:", response?.error);
            }
        } catch (error) {
            console.error("Mapping error:", error);
        } finally {
            setIsMapping(false);
        }
    };

    const handleExecuteAutofill = async (fieldsToFill = null) => {
        // Use provided fields (from chat) or fallback to mappedFields (from form tab)
        const targetFields = fieldsToFill || mappedFields;

        if (!targetFields || targetFields.length === 0) {
            console.warn("No fields to autofill");
            return;
        }

        // Enrich fields with selectors if missing (Chat AI might drop them)
        const enrichedFields = targetFields.map(field => {
            // If we already have selectors, good.
            if (field.selector_css || field.selector_id) return field;

            // Otherwise, try to find the original field in currentFormData
            if (currentFormData && currentFormData.fields) {
                const original = currentFormData.fields.find(f =>
                    f.label === field.label ||
                    f.selector_name === field.selector_name
                );
                if (original) {
                    return {
                        ...field,
                        selector_css: original.selector_css,
                        selector_id: original.selector_id,
                        selector_name: original.selector_name,
                        tag_name: original.tag_name,
                        input_type: original.input_type
                    };
                }
            }
            return field;
        });

        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tabs.length === 0) return;

        const url = tabs[0].url;
        if (url && (url.startsWith('chrome://') || url.startsWith('edge://') || url.startsWith('about:') || url.startsWith('chrome-extension://'))) {
            console.warn("Cannot autofill on restricted page:", url);
            return;
        }

        // Send message to content script to execute robust autofill
        try {
            const response = await chrome.tabs.sendMessage(tabs[0].id, {
                action: 'autofillForm',
                data: enrichedFields
            });

            if (response && response.success) {
                setMessages(prev => [...prev, {
                    role: 'system',
                    content: `✅ Successfully filled ${response.filled} fields (${response.failed} failed)`
                }]);
            } else if (response && response.error) {
                console.error("Autofill error:", response.error);
            }
        } catch (error) {
            console.error("Failed to send autofill message:", error);
            // Fallback: Inject script if message fails (e.g. if content script reloaded)
            // But ideally we rely on the robust content script now.
        }
    };


    // --- RENDERERS ---

    const renderChat = () => (
        <div className="chat-container">
            <div className="chat-messages">
                {messages.length === 0 ? (
                    <div className="empty-chat-state">
                        <div className="empty-state-icon">
                            <MessageSquare size={32} />
                        </div>
                        <p className="empty-state-text">
                            <strong>I am an agentic chat assistant.</strong><br />
                            I will perform form autofilling based on your profile and uploaded documents.

                        </p>
                        <div className="suggestion-chips">
                            <button className="suggestion-chip" onClick={() => handleChipClick("Fill the form")}>
                                <div className="chip-icon"><Sparkles size={18} /></div>
                                <span className="chip-text">Fill the form</span>
                            </button>
                            <button className="suggestion-chip" onClick={() => handleChipClick("Autofill personal info from my profile")}>
                                <div className="chip-icon"><User size={18} /></div>
                                <span className="chip-text">Personal info from profile or uploaded docs</span>
                            </button>
                            <button className="suggestion-chip" onClick={() => handleChipClick("Which form is this and how many fields?")}>
                                <div className="chip-icon"><HelpCircle size={18} /></div>
                                <span className="chip-text">Ask about form fields & uploads</span>
                            </button>
                        </div>
                    </div>
                ) : (
                    messages.map((msg, idx) => (
                        <div key={idx} className={`message ${msg.role}`}>
                            <div className="message-bubble">
                                {msg.content}
                                {msg.document && (
                                    <div className="document-preview">
                                        <div className="document-icon">📄</div>
                                        <div className="document-info">
                                            <div className="document-name">{msg.document.name}</div>
                                            <div className="document-type">{msg.document.documentType}</div>
                                        </div>
                                    </div>
                                )}

                                {msg.creditInfo?.message && (
                                    <div className="message-credit-indicator">
                                        {msg.creditInfo.message}
                                    </div>
                                )}

                                {/* Suggested Fills UI */}
                                {msg.suggestedFills && msg.suggestedFills.length > 0 && (
                                    <SuggestedFillsGroup
                                        fills={msg.suggestedFills}
                                        onExecute={handleExecuteAutofill}
                                        showDebug={SHOW_DEBUG_CONTROLS}
                                    />
                                )}

                                <div className="message-time">{new Date().toLocaleTimeString()}</div>
                            </div>
                        </div>
                    ))
                )}
                {isTyping && (
                    <div className="message assistant">
                        <div className="message-bubble">Thinking...</div>
                    </div>
                )}
                <div ref={messagesEndRef} />
            </div>

            <div
                className="chat-input-container"
                onPaste={handlePaste}
            >
                <div
                    className={`input-wrapper ${isDragging ? 'drag-active' : ''}`}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    style={isDragging ? { border: '2px dashed #4285f4', background: '#e8f0fe' } : {}}
                >
                    <button className="input-btn" onClick={() => fileInputRef.current?.click()}>
                        <Paperclip size={18} />
                    </button>
                    <input
                        type="file"
                        ref={fileInputRef}
                        style={{ display: 'none' }}
                        onChange={handleFileUpload}
                        multiple
                    />
                    <textarea
                        className="chat-input"
                        placeholder={isDragging ? "Drop files here..." : "Type a message..."}
                        value={inputMessage}
                        onChange={(e) => setInputMessage(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleSendMessage();
                            }
                        }}
                    />
                    <button 
                        type="button"
                        className="input-btn send" 
                        onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleSendMessage();
                        }}
                        disabled={isTyping}
                        style={{ 
                            cursor: isTyping ? 'not-allowed' : 'pointer',
                            opacity: isTyping ? 0.6 : 1
                        }}
                    >
                        <Send size={18} />
                    </button>
                </div>
            </div>
        </div>
    );

    const renderVault = () => (
        <div className="vault-container">
            <div className="vault-header">
                <h2 className="vault-title">Document Vault</h2>
                <p className="vault-subtitle">Your secure document storage</p>
                <div className="vault-stats">
                    <div className="vault-stat">
                        <span className="vault-stat-value">{userDocuments.length}</span> Documents
                    </div>
                </div>
            </div>

            <div className="documents-grid">
                {userDocuments.length === 0 ? (
                    <div className="empty-vault">
                        <div className="empty-vault-icon">📁</div>
                        <p>No documents yet.</p>
                        <button className="upload-prompt-btn" onClick={() => setActiveTab('chat')}>
                            Upload in Chat
                        </button>
                    </div>
                ) : (
                    userDocuments.map((doc, idx) => (
                        <div key={idx} className="document-card">
                            <div className="document-card-header">
                                <div className="document-card-icon">📄</div>
                                <div className="document-card-title">
                                    <div className="document-card-name">{doc.name}</div>
                                    <div className="document-card-type">{doc.documentType}</div>
                                </div>
                            </div>
                        </div>
                    ))
                )}
            </div>
        </div>
    );

    const renderForm = () => {
        const renderSelectors = (field) => {
            const parts = [];
            if (field.selector_id) {
                parts.push(<div key="id" style={{ fontSize: '11px', color: '#059669' }}><strong>ID:</strong> {field.selector_id}</div>);
            }
            if (field.selector_name) {
                parts.push(<div key="name" style={{ fontSize: '11px', color: '#2563eb' }}><strong>Name:</strong> {field.selector_name}</div>);
            }
            if (parts.length === 0) {
                return <span style={{ color: '#999', fontSize: '11px' }}>CSS only</span>;
            }
            return parts;
        };

        const renderOptions = (field) => {
            if (field.options && field.options.length > 0) {
                return (
                    <details style={{ fontSize: '11px' }}>
                        <summary style={{ cursor: 'pointer', color: '#4285f4', fontWeight: 600 }}>
                            {field.options.length} options
                        </summary>
                        <ul style={{ margin: '4px 0 0 0', paddingLeft: '16px', maxHeight: '100px', overflowY: 'auto' }}>
                            {field.options.map((opt, idx) => (
                                <li key={idx} style={{ margin: '2px 0' }}>
                                    <strong>{opt.text}</strong>
                                    {opt.value !== opt.text && <span style={{ color: '#666' }}> ({opt.value})</span>}
                                </li>
                            ))}
                        </ul>
                    </details>
                );
            } else if (field.constraints) {
                const constraints = [];
                if (field.constraints.minLength) constraints.push(`Min: ${field.constraints.minLength}`);
                if (field.constraints.maxLength) constraints.push(`Max: ${field.constraints.maxLength}`);
                if (field.constraints.min) constraints.push(`Min: ${field.constraints.min}`);
                if (field.constraints.max) constraints.push(`Max: ${field.constraints.max}`);
                if (field.constraints.pattern) constraints.push(`Pattern: ${field.constraints.pattern}`);
                return <span style={{ fontSize: '11px', color: '#666' }}>{constraints.join(', ')}</span>;
            }
            return <span style={{ color: '#ccc' }}>-</span>;
        };

        return (
            <div className="vault-container">
                <div className="vault-header">
                    <h2 className="vault-title">Form Analyzer</h2>
                    {currentFormData ? (
                        <div>
                            <p className="vault-subtitle">{currentFormData.page_title}</p>
                            <div className="stats">
                                <span className="stat-value">{currentFormData.total_fields}</span> fields found
                            </div>
                        </div>
                    ) : (
                        <div className="empty-vault">
                            <p>No form analyzed yet.</p>
                            <button className="upload-prompt-btn" onClick={handleAnalyzeForm}>
                                Analyze Current Page
                            </button>
                        </div>
                    )}
                </div>

                {currentFormData && (
                    <div className="view-container">
                        <div className="autofill-header">
                            <h3>Intelligent Mapping</h3>
                            <button className="map-btn" onClick={handleMapWithLLM} disabled={isMapping}>
                                {isMapping ? 'Mapping...' : (mappedFields.length > 0 ? 'Re-Map' : 'Map with AI')}
                            </button>
                        </div>

                        {mappedFields.length > 0 ? (
                            <div>
                                <table className="mapping-table">
                                    <thead>
                                        <tr>
                                            <th>Field</th>
                                            <th>Suggested Value</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {mappedFields.map((field, idx) => (
                                            <tr key={idx}>
                                                <td>{field.selector_css}</td>
                                                <td>
                                                    <input
                                                        className="mapping-input"
                                                        value={field.suggested_value || ''}
                                                        readOnly
                                                    />
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                <button className="execute-btn" onClick={handleExecuteAutofill}>
                                    Autofill Form
                                </button>
                            </div>
                        ) : (
                            <div className="table-container">
                                <table>
                                    <thead>
                                        <tr>
                                            <th style={{ width: '30px' }}>#</th>
                                            <th style={{ minWidth: '150px' }}>Field Label</th>
                                            <th style={{ width: '70px' }}>Required</th>
                                            <th style={{ width: '80px' }}>Type</th>
                                            <th style={{ minWidth: '120px' }}>Selectors</th>
                                            <th style={{ minWidth: '100px' }}>Placeholder</th>
                                            <th style={{ minWidth: '150px' }}>Options/Constraints</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {currentFormData.fields.map((field, index) => (
                                            <tr key={index}>
                                                <td>{index + 1}</td>
                                                <td><strong>{field.label}</strong></td>
                                                <td>
                                                    <span className={`required-badge ${field.required ? 'required-yes' : 'required-no'}`}>
                                                        {field.required ? 'Yes' : 'No'}
                                                    </span>
                                                </td>
                                                <td>
                                                    <code style={{ fontSize: '11px', background: '#f5f5f5', padding: '2px 4px', borderRadius: '3px' }}>
                                                        {field.input_type}
                                                    </code>
                                                </td>
                                                <td>{renderSelectors(field)}</td>
                                                <td>
                                                    <span style={{ fontSize: '11px', color: '#666', fontStyle: 'italic' }}>
                                                        {field.placeholder || '-'}
                                                    </span>
                                                </td>
                                                <td>{renderOptions(field)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="chat-side-panel">
            {/* Tab navigation hidden - only one view now */}
            {/* <div className="tab-nav">
                <button
                    className={`tab-btn ${activeTab === 'chat' ? 'active' : ''}`}
                    onClick={() => setActiveTab('chat')}
                >
                    <MessageSquare size={16} /> Form Fill Assistant
                </button>
                {/* HIDDEN FOR NOW - Vault tab
                <button
                    className={`tab-btn ${activeTab === 'vault' ? 'active' : ''}`}
                    onClick={() => setActiveTab('vault')}
                >
                    <Database size={16} /> Vault
                </button>
                */}
            {/* SHOW_DEBUG_CONTROLS && (
                    <button
                        className={`tab-btn ${activeTab === 'form' ? 'active' : ''}`}
                        onClick={() => setActiveTab('form')}
                    >
                        <FileText size={16} /> Form
                    </button>
                )}
            </div> */}

            <div className="tab-content active">
                {activeTab === 'chat' && renderChat()}
                {activeTab === 'vault' && renderVault()}
                {activeTab === 'form' && renderForm()}
            </div>
        </div>
    );
};

export default ChatSidePanel;
