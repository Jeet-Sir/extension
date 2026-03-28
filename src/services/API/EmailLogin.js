/* global chrome */
import jwtAuth from './JWTAuthService';

// Helper to convert Django docs to Node format
const convertDjangoDocsToNodeFormat = (userProfile) => {
    const documents = [];
    if (!userProfile) return documents;

    // Example mapping - adjust based on actual Django profile structure
    // Assuming userProfile has document_texts which is a dictionary
    if (userProfile.document_texts) {
        Object.entries(userProfile.document_texts).forEach(([key, text]) => {
            documents.push({
                documentType: key, // e.g., 'aadhaar_front'
                extractedData: { text: text }, // Node expects extractedData object
                // Add other fields if available
            });
        });
    }
    return documents;
};

export const EmailLogin = async (params, onStatusUpdate) => {
    try {
        let userEmail, sharedAccountEmail, shareId;

        if (typeof params === 'string') {
            userEmail = params;
        } else if (typeof params === 'object') {
            userEmail = params.userEmail;
            sharedAccountEmail = params.sharedAccountEmail;
            shareId = params.shareId;
        } else {
            throw new Error("Invalid parameters. Please log in again.");
        }

        if (!userEmail) {
            onStatusUpdate("⚠️ Please log in to your account to continue.", "error");
            throw new Error("Email is missing. Please log in first.");
        }

        // Check if chrome API is available
        if (!chrome?.tabs?.query || !chrome?.scripting?.executeScript) {
            onStatusUpdate("⚠️ Chrome API not available.", "error");
            return { error: "Chrome API not available" };
        }

        // Get active tab
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tabs || tabs.length === 0) {
            onStatusUpdate("⚠️ No active tab found.", "error");
            return { error: "No active tab found" };
        }
        const tab = tabs[0];

        // 1. Get User Profile & Documents (Django)
        onStatusUpdate("🔄 Fetching your profile data...", "info");
        let userProfile;
        try {
            userProfile = await jwtAuth.getProfile();
        } catch (error) {
            console.error("Error fetching profile:", error);
            // Fallback to cached user data if fetch fails
            userProfile = jwtAuth.getUserData();
        }

        const userDocuments = convertDjangoDocsToNodeFormat(userProfile);

        // 2. Extract Form Fields (Content Script)
        onStatusUpdate("📄 Analyzing form fields...", "info");
        let extractedFields;
        const scoreFormData = (candidate) => Array.isArray(candidate?.fields) ? candidate.fields.length : -1;
        const fetchFormData = async (frameId = null) => {
            try {
                if (typeof frameId === 'number') {
                    return await chrome.tabs.sendMessage(tab.id, { action: 'getFormData' }, { frameId });
                }
                return await chrome.tabs.sendMessage(tab.id, { action: 'getFormData' });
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
                const frames = await chrome.webNavigation.getAllFrames({ tabId: tab.id });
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
                console.warn("Error scanning frames for form data:", error);
            }

            return bestData;
        };

        extractedFields = await fetchBestFrameData(await fetchFormData());

        // Retry once after injecting content script in all frames
        if (!extractedFields || !extractedFields.fields || extractedFields.fields.length === 0) {
            try {
                await chrome.scripting.executeScript({
                    target: { tabId: tab.id, allFrames: true },
                    files: ['content-script.js']
                });
                for (let attempt = 0; attempt < 5; attempt++) {
                    extractedFields = await fetchBestFrameData(await fetchFormData());
                    if (scoreFormData(extractedFields) > 0) {
                        break;
                    }
                    if (attempt < 4) {
                        await new Promise(resolve => setTimeout(resolve, 400));
                    }
                }
            } catch (error) {
                console.error("Error getting form data:", error);
                onStatusUpdate("⚠️ Could not analyze form. Try reloading the page.", "error");
                return { error: "Failed to analyze form" };
            }
        }

        if (!extractedFields || !extractedFields.fields || extractedFields.fields.length === 0) {
            onStatusUpdate("ℹ️ No form fields detected on this page.", "info");
            return { success: true, message: "No fields detected" };
        }

        // 3. Intelligent Autofill (Node Backend via Background)
        onStatusUpdate("🧠 AI is mapping your data to this form...", "info");

        const mappingResponse = await chrome.runtime.sendMessage({
            action: 'INTELLIGENT_AUTOFILL',
            payload: {
                page_url: tab.url,
                page_signature: extractedFields?.page_signature,
                page_title: tab.title,
                fields: extractedFields.fields,
                userDocuments: userDocuments,
                userId:
                    userProfile?.userId ||
                    userProfile?.id ||
                    userProfile?.user_id ||
                    userProfile?.user?.userId ||
                    userProfile?.user?.id ||
                    userProfile?.user?.user_id ||
                    userProfile?.email ||
                    userProfile?.user?.email ||
                    'anonymous'
            }
        });

        if (!mappingResponse || !mappingResponse.success) {
            throw new Error(mappingResponse?.error || "Failed to get intelligent mapping");
        }

        const mappedFields = mappingResponse.data.mappedFields;
        console.log("Mapped Fields:", mappedFields);

        // 4. Apply Autofill (Message to Content Script)
        if (mappedFields && mappedFields.length > 0) {
            onStatusUpdate("✅ Applying data to form...", "info");

            try {
                const fillResult = await chrome.tabs.sendMessage(tab.id, {
                    action: 'autofillForm',
                    data: mappedFields
                });

                if (fillResult && fillResult.success) {
                    onStatusUpdate(`✅ Successfully filled ${fillResult.filled} fields!`, "success");
                    return { success: true, filled: fillResult.filled, failed: fillResult.failed };
                } else {
                    onStatusUpdate(`⚠️ Autofill completed with errors: ${fillResult.error}`, "warning");
                    return { success: false, error: fillResult.error };
                }
            } catch (err) {
                console.error("Autofill message error:", err);
                onStatusUpdate("⚠️ Failed to execute autofill script.", "error");
                return { error: "Failed to execute autofill" };
            }

        } else {
            onStatusUpdate("ℹ️ AI could not match any fields.", "info");
            return { success: true, message: "No mapped fields" };
        }

    } catch (error) {
        console.error("EmailLogin error:", error);
        onStatusUpdate(`❌ Error: ${error.message}`, "error");
        return { error: error.message };
    }
};

export default EmailLogin;
