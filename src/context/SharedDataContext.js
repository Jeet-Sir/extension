/* global chrome */

// src/context/SharedDataContext.js
import React, { createContext, useContext, useEffect, useState, useCallback } from "react";

const SharedDataContext = createContext();

// --- Doc labels (same as your web app Docs.js map) ---
const DOC_LABELS = {
    passport_size_photo_file_url: "Passport Size Photo",
    aadhaar_card_file_url: "Aadhaar Card",
    pan_card_file_url: "PAN Card",
    signature_file_url: "Signature",
    _10th_certificate_file_url: "10th Certificate",
    _12th_certificate_file_url: "12th Certificate",
    graduation_certificate_file_url: "Graduation Certificate",
    left_thumb_file_url: "Left Thumb",
    caste_certificate_file_url: "Caste Certificate",
    pwd_certificate_file_url: "PWD Certificate",
    domicile_certificate_file_url: "Domicile Certificate",
};

// --- Dropbox URL fixers (match your webpage helpers) ---
const isDropbox = (url) => typeof url === "string" && url.includes("dropbox.com");
const toDropboxView = (url) => {
    if (!url) return url;
    if (url.includes(".pdf")) return url.replace("dl=0", "raw=1");
    return url.replace("www.dropbox.com", "dl.dropboxusercontent.com");
};
const toDropboxDownload = (url) => {
    if (!url) return url;
    return url
        .replace("www.dropbox.com", "dl.dropboxusercontent.com")
        .replace("&dl=0", "&dl=1");
};

// --- Normalize ANY payload to an array the UI understands ---
function normalizeDocsPayload(payload, shareId) {
    // Case A: array payload { documents: [ ... ] }
    if (Array.isArray(payload?.documents)) {
        return payload.documents.map((d, idx) => ({
            id: d.id ?? d.name ?? d.filename ?? d.url ?? `doc_${idx}`,
            name: d.name || d.filename || "document",
            mime: d.mime || "application/octet-stream",
            size: d.size ?? null,
            viewUrl: d.view_url || d.url || null,
            downloadUrl: d.download_url || d.url || null,
            updatedAt: d.updated_at || null,
            shareId,
        }));
    }

    // Case B: map payload { documents: { key: url } }
    if (payload?.documents && typeof payload.documents === "object") {
        return Object.entries(payload.documents)
            .filter(([, url]) => !!url)
            .map(([key, url], idx) => {
                const viewUrl = isDropbox(url) ? toDropboxView(url) : url;
                const downloadUrl = isDropbox(url) ? toDropboxDownload(url) : url;
                return {
                    id: `${key}_${idx}`,
                    name: DOC_LABELS[key] || key,
                    mime: null,
                    size: null,
                    viewUrl,
                    downloadUrl,
                    updatedAt: null,
                    shareId,
                };
            });
    }

    // Case C: some APIs put the map at `documentUrls` or `docs` or top-level
    const obj = payload?.documentUrls || payload?.docs || payload;
    if (obj && typeof obj === "object") {
        return Object.entries(obj)
            .filter(([, url]) => !!url)
            .map(([key, url], idx) => {
                const viewUrl = isDropbox(url) ? toDropboxView(url) : url;
                const downloadUrl = isDropbox(url) ? toDropboxDownload(url) : url;
                return {
                    id: `${key}_${idx}`,
                    name: DOC_LABELS[key] || key,
                    mime: null,
                    size: null,
                    viewUrl,
                    downloadUrl,
                    updatedAt: null,
                    shareId,
                };
            });
    }

    return [];
}

export const SharedDataProvider = ({ children }) => {
    const [sharedUsers, setSharedUsers] = useState([]);
    const [selectedPerson, setSelectedPerson] = useState(null);
    const [loading, setLoading] = useState(false);

    // docs cache & loading/error per shareId
    const [docsByShareId, setDocsByShareId] = useState({}); // { [shareId]: Array<Doc> }
    const [docsLoading, setDocsLoading] = useState({});      // { [shareId]: boolean }
    const [docsError, setDocsError] = useState({});          // { [shareId]: string|null }

    //const API_BASE = "https://api.sabapplier.com/api";
    const API_BASE = "https://api.sabapplier.com/api";

    // ---------------- Fetch shared accounts ----------------
    const fetchSharedUsers = useCallback(async (userEmail) => {
        if (!userEmail) return;

        try {
            setLoading(true);

            const apiUrl = `${API_BASE}/users/shared-accounts/?email=${encodeURIComponent(userEmail)}`;
            console.log("🔗 Fetching shared accounts:", apiUrl);

            const res = await fetch(apiUrl, {
                method: "GET",
                credentials: "include", // include cookies if your API uses session auth
                // headers: { Authorization: `Bearer ${token}` }, // uncomment if you use tokens
            });
            if (!res.ok) throw new Error(`Failed: ${res.status}`);
            const data = await res.json();

            console.log("Shared accounts API response:", data);

            let accounts = [];
            if (Array.isArray(data.accounts)) {
                // inside fetchSharedUsers mapping
                accounts = data.accounts.map((acc) => {
                    const shareId = acc.share_id ?? acc.shareId ?? acc.id;

                    // Gather candidates from many common fields & nested objects
                    const rawPhoneCandidates = [
                        acc.phone,
                        acc.mobile,
                        acc.phone_number,
                        acc.alt_phone_number,
                        acc.phoneNo,
                        acc.phone_no,
                        acc.phoneNumber,
                        acc.contact,
                        acc.contact_number,
                        acc.contact_number?.phone,
                        acc.contact?.phone,
                        acc?.profile?.phone,
                        acc?.profile?.mobile,
                        acc?.contact_info?.phone,
                        acc?.contact_info?.mobile,
                        acc?.telephone,
                        acc?.tel,
                        // ensure strings are trimmed when checking below
                    ];

                    // pick first non-empty string-like value
                    const phoneNormalized = (rawPhoneCandidates.find((v) => {
                        if (v === undefined || v === null) return false;
                        if (typeof v === "string") return v.trim() !== "";
                        // if object (e.g. { number: '...' }) try common props
                        if (typeof v === "object") {
                            return (
                                (v.number && String(v.number).trim()) ||
                                (v.value && String(v.value).trim()) ||
                                (v.phone && String(v.phone).trim())
                            );
                        }
                        return String(v).trim() !== "";
                    }) ?? "") || "";

                    // Normalize if it's an object (extract number)
                    let phoneVal = "";
                    if (phoneNormalized && typeof phoneNormalized === "object") {
                        phoneVal = phoneNormalized.number || phoneNormalized.phone || phoneNormalized.value || "";
                    } else {
                        phoneVal = String(phoneNormalized || "").trim();
                    }

                    //  Validation: only keep if it looks like a real phone number (8–15 digits)
                    if (!/^\d{8,15}$/.test(phoneVal)) {
                        phoneVal = "";
                    }

                    // seed doc map if present (your existing logic)
                    const docMap = acc.documentUrls || acc.documents || acc.docs || acc.shared_documents || null;
                    if (shareId && docMap && typeof docMap === "object") {
                        const normalized = normalizeDocsPayload({ documents: docMap }, shareId);
                        if (normalized?.length) {
                            setDocsByShareId((prev) => ({ ...prev, [shareId]: normalized }));
                            chrome?.storage?.session?.set?.({ [`docs_${shareId}`]: normalized });
                        }
                    }

                    return {
                        raw: acc, // keep the whole object for debugging
                        shareId,
                        name: acc.name || acc.full_name || acc.displayName || acc.email?.split?.("@")?.[0] || "—",
                        email: acc.email || acc.email_address || acc.contact_email || "",
                        phone: phoneVal,      // canonical field used throughout UI
                        mobile: phoneVal,     // alias
                        type: "shared",
                        isShared: true,
                        docsCount: acc.docs_count ?? acc.documents_count ?? undefined,
                    };
                });


            }

            setSharedUsers(accounts);
            chrome?.storage?.local?.set?.({ sharedUsers: accounts });
        } catch (err) {
            console.error("❌ Error fetching shared users:", err);
        } finally {
            setLoading(false);
        }
    }, [API_BASE]);

    // ---------------- Select a user ----------------
    const selectPerson = (user) => {
        if (!user) {
            setSelectedPerson(null);
            chrome?.storage?.local?.set?.({ selectedPerson: null });
            return;
        }

        // Ensure phone/mobile keys exist on the object we store
        const phone = user.phone || user.mobile || user?.raw?.phone || user?.raw?.mobile ||
            user?.raw?.phone_number || user?.raw?.contact_number || "";

        const normalized = { ...user, phone: phone || "", mobile: phone || "" };
        setSelectedPerson(normalized);
        chrome?.storage?.local?.set?.({ selectedPerson: normalized });
    };


    // ---------------- Fetch documents for a shareId (robust, 404-safe) ----------------
    const fetchSharedDocuments = useCallback(async (shareId) => {
        if (!shareId) return [];

        // serve cached list if present
        if (Array.isArray(docsByShareId[shareId]) && docsByShareId[shareId].length) {
            return docsByShareId[shareId];
        }

        const candidates = [
            `${API_BASE}/users/shared-documents?share_id=${encodeURIComponent(shareId)}`,
            `${API_BASE}/users/shared-documents/?share_id=${encodeURIComponent(shareId)}`,
            // add other real endpoints here if your backend uses them:
            // `${API_BASE}/users/${encodeURIComponent(shareId)}/shared-documents`,
            // `${API_BASE}/shared-documents/${encodeURIComponent(shareId)}`,
        ];

        try {
            setDocsLoading((s) => ({ ...s, [shareId]: true }));
            setDocsError((s) => ({ ...s, [shareId]: null }));

            let data = null;
            let lastStatus = 0;

            for (const url of candidates) {
                try {
                    console.log("📄 Trying docs endpoint:", url);
                    const res = await fetch(url, {
                        method: "GET",
                        credentials: "include",
                        // headers: { Authorization: `Bearer ${token}` },
                    });
                    lastStatus = res.status;
                    if (res.ok) {
                        data = await res.json();
                        break;
                    }
                    if (res.status === 404) {
                        // try next candidate
                        continue;
                    }
                    // other non-OK -> stop and surface
                    throw new Error(`Failed: ${res.status}`);
                } catch (inner) {
                    console.warn("Docs fetch attempt failed:", inner);
                    // keep trying the next candidate
                }
            }

            // No network data? Fall back to any map on the user row
            if (!data) {
                const row = sharedUsers.find((u) => u.shareId === shareId);
                const fallbackMap =
                    row && (row.documentUrls || row.documents || row.docs || row.shared_documents);

                if (fallbackMap && typeof fallbackMap === "object") {
                    const normalized = normalizeDocsPayload({ documents: fallbackMap }, shareId);
                    setDocsByShareId((prev) => ({ ...prev, [shareId]: normalized }));
                    chrome?.storage?.session?.set?.({ [`docs_${shareId}`]: normalized });
                    return normalized;
                }

                // Nothing found -> treat 404 as "no docs"
                if (lastStatus === 404) {
                    setDocsByShareId((prev) => ({ ...prev, [shareId]: [] }));
                    setDocsError((s) => ({ ...s, [shareId]: "No documents available for this share." }));
                    return [];
                }
                throw new Error(`Failed: ${lastStatus || "network error"}`);
            }

            // Normalize network payload (array or map) with labels & Dropbox conversion
            const docs = normalizeDocsPayload(data, shareId);

            setDocsByShareId((prev) => ({ ...prev, [shareId]: docs }));
            chrome?.storage?.session?.set?.({ [`docs_${shareId}`]: docs });

            return docs;
        } catch (err) {
            console.error("❌ Error fetching documents:", err);
            const message = /404/.test(String(err?.message))
                ? "No documents available for this share."
                : (err?.message || "Failed to load documents");
            setDocsError((s) => ({ ...s, [shareId]: message }));
            return [];
        } finally {
            setDocsLoading((s) => ({ ...s, [shareId]: false }));
        }
    }, [API_BASE, docsByShareId, sharedUsers]);

    // ---------------- Download helpers ----------------
    const downloadDocument = useCallback(async (doc) => {
        if (!doc?.downloadUrl) return;

        try {
            // Prefer chrome.downloads if running in extension with "downloads" permission
            if (chrome?.downloads?.download) {
                chrome.downloads.download({
                    url: doc.downloadUrl,
                    filename: `Shared/${doc.shareId}/${doc.name}`, // nice folder structure
                    conflictAction: "uniquify",
                    saveAs: false,
                });
            } else {
                // Fallback for web: open in a new tab (browser will download)
                window.open(doc.downloadUrl, "_blank", "noopener,noreferrer");
            }
        } catch (e) {
            console.error("❌ downloadDocument error:", e);
        }
    }, []);

    const downloadAllDocuments = useCallback(async (shareId) => {
        const docs = (await fetchSharedDocuments(shareId)) || [];
        for (const doc of docs) {
            await downloadDocument(doc);
            // optional: small delay to avoid throttling
            // await new Promise(r => setTimeout(r, 150));
        }
    }, [fetchSharedDocuments, downloadDocument]);

    // ---------------- Load from storage on mount ----------------
    useEffect(() => {
        chrome?.storage?.local?.get?.(["sharedUsers", "selectedPerson"], (result) => {
            if (result?.sharedUsers) setSharedUsers(result.sharedUsers);
            if (result?.selectedPerson) setSelectedPerson(result.selectedPerson);
        });

        // load any session-cached docs (optional)
        chrome?.storage?.session?.get?.(null, (all) => {
            if (!all) return;
            const seed = {};
            Object.keys(all).forEach((k) => {
                if (k.startsWith("docs_")) {
                    const shareId = k.slice("docs_".length);
                    seed[shareId] = all[k];
                }
            });
            if (Object.keys(seed).length) setDocsByShareId((prev) => ({ ...seed, ...prev }));
        });
    }, []);

    // ---------------- Listen for storage changes ----------------
    useEffect(() => {
        if (!chrome?.storage?.onChanged) return;

        const handleStorageChange = (changes, area) => {
            if (area !== "local" && area !== "session") return;

            if (changes.sharedUsers) {
                console.log("🔄 Shared users updated:", changes.sharedUsers.newValue);
                setSharedUsers(changes.sharedUsers.newValue || []);
            }

            if (changes.selectedPerson) {
                console.log("🔄 Selected person updated:", changes.selectedPerson.newValue);
                setSelectedPerson(changes.selectedPerson.newValue || null);
            }

            // reflect docs session cache
            Object.keys(changes).forEach((key) => {
                if (key.startsWith("docs_")) {
                    const shareId = key.slice("docs_".length);
                    setDocsByShareId((prev) => ({ ...prev, [shareId]: changes[key].newValue || [] }));
                }
            });
        };

        chrome.storage.onChanged.addListener(handleStorageChange);
        return () => chrome.storage.onChanged.removeListener(handleStorageChange);
    }, []);

    return (
        <SharedDataContext.Provider
            value={{
                sharedUsers,
                selectedPerson,
                loading,

                // exports for documents
                docsByShareId,
                docsLoading,
                docsError,
                fetchSharedDocuments,
                downloadDocument,
                downloadAllDocuments,

                fetchSharedUsers,
                selectPerson,
            }}
        >
            {children}
        </SharedDataContext.Provider>
    );
};

export const useSharedData = () => useContext(SharedDataContext);
