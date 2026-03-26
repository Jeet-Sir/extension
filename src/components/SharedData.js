// src/components/SharedData.js
import React, { useState, useEffect, useRef } from "react";
import { useSharedData } from "../context/SharedDataContext";
import { useNavigate } from "react-router-dom";
import { Eye, Download, ChevronDown } from "lucide-react";

/** Labels shown for each doc key (fallbacks if API lacks names) */
const DOCUMENT_FIELDS = {
    aadhaarFront: "Aadhaar Front",
    aadhaarBack: "Aadhaar Back",
    panCard: "PAN",
    passport: "Passport",
    resume: "Resume",
    photo: "Photo",
    markSheet10: "10th Marksheet",
    markSheet12: "12th Marksheet",
    degree: "Degree",
    offerLetter: "Offer Letter",
    bankPassbook: "Bank Passbook",
};

export default function SharedData({ user }) {
    const {
        selectedPerson, selectPerson, sharedUsers, loading, fetchSharedUsers,
        // NEW from context
        docsByShareId, docsLoading, docsError,
        fetchSharedDocuments, downloadAllDocuments, downloadDocument,
    } = useSharedData();

    const [searchTerm, setSearchTerm] = useState("");
    const [openDropdownId, setOpenDropdownId] = useState(null);
    const dropdownRefs = useRef({});
    const navigate = useNavigate();

    // Fetch shared users
    useEffect(() => {
        if (user?.email) fetchSharedUsers(user.email);
    }, [user, fetchSharedUsers]);

    // Close dropdown on outside click (per-row)
    useEffect(() => {
        function onDocClick(e) {
            const openId = openDropdownId;
            if (!openId) return;
            const node = dropdownRefs.current[openId];
            if (node && !node.contains(e.target)) {
                setOpenDropdownId(null);
            }
        }
        document.addEventListener("mousedown", onDocClick);
        return () => document.removeEventListener("mousedown", onDocClick);
    }, [openDropdownId]);

    // Filter by name/email/phone
    // Filter by name/email/phone (check many candidate fields)
    const filteredUsers = sharedUsers.filter((u) => {
        const lower = (s) => (s || "").toString().toLowerCase();
        const check = [
            u.name,
            u.email,
            u.phone,
            u.mobile,
            u.raw?.phone,
            u.raw?.mobile,
            u.raw?.phone_number,
            u.raw?.contact_number,
            u.raw?.contact?.phone,
            u.raw?.profile?.phone,
        ].map(lower);

        return check.some((c) => c.includes(searchTerm.toLowerCase()));
    });

    // In the render: show a tolerant phone line
    const getDisplayPhone = (u) => {
        // Collect all possible phone candidates
        const candidates = [
            u.phone,
            u.mobile,
            u.phone_number,        
            u.alt_phone_number,
            u.raw?.phone,
            u.raw?.mobile,
            u.raw?.phone_number,
            u.raw?.contact_number,
            typeof u.raw?.contact === "string" ? u.raw.contact : u.raw?.contact?.phone,
    
        ];

        // Find the first valid phone number (8–15 digits only)
        const validPhone = candidates.find((num) => {
            if (!num) return false;
            const digits = String(num).replace(/\D/g, ""); // remove non-digits
            return /^\d{8,15}$/.test(digits);
        });

        return validPhone ? String(validPhone).replace(/\D/g, "") : "N/A";
    };



    const handleSelect = (u) => {
        selectPerson(u);
        navigate("/dashboard");
    };

    // Open viewer: fetch docs (if not cached) then toggle dropdown
    const handleViewAll = async (rowId, shareId) => {
        await fetchSharedDocuments(shareId);
        setOpenDropdownId((prev) => (prev === rowId ? null : rowId));
    };

    // Bulk download: fetch if needed and download all
    const handleDownloadAll = async (shareId) => {
        await downloadAllDocuments(shareId);
    };

    return (
        <div className="p-6">
            <div className="flex items-center justify-between mb-4">
                <h1 className="text-xl font-bold">Shared Data</h1>
                <button
                    onClick={() => fetchSharedUsers(user?.email)}
                    className="px-3 py-1 text-sm bg-blue-600 text-white rounded"
                >
                    Refresh
                </button>
            </div>

            <input
                type="text"
                placeholder="Search..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full border px-3 py-2 mb-4 rounded"
            />

            {loading && <p className="text-gray-500">Loading shared data...</p>}

            {!loading && (
                <ul className="space-y-3">
                    {filteredUsers.map((u) => {
                        const shareId = u.shareId || u.id || u.email; // stable key
                        const rowId = shareId;
                        const docs = docsByShareId[shareId] || [];
                        const isLoadingDocs = !!docsLoading[shareId];
                        const errorDocs = docsError[shareId];

                        return (
                            <li
                                key={rowId}
                                className="border rounded p-3 bg-white"
                                ref={(el) => (dropdownRefs.current[rowId] = el)}
                            >
                                <div className="flex items-start gap-3">
                                    <input
                                        type="radio"
                                        name="selectedUser"
                                        checked={
                                            (selectedPerson?.shareId || selectedPerson?.email) ===
                                            (u.shareId || u.email)
                                        }
                                        onChange={() => handleSelect(u)}
                                        className="mt-1"
                                    />

                                    <div className="flex-1 min-w-0">
                                        <p className="font-semibold truncate">{u.name || "—"}</p>
                                        <p className="text-sm text-gray-600 truncate">{u.email || "—"}</p>
                                        {getDisplayPhone(u) !== "N/A" && (
                                            <p className="text-sm text-gray-600 truncate">{getDisplayPhone(u)}</p>
                                        )}
                                        {/* === Actions after phone number === */}
                                        <div className="mt-2 flex items-center gap-2">
                                            <button
                                                type="button"
                                                className="inline-flex items-center px-3 py-1.5 border rounded-md text-sm border-blue-300 text-blue-700 bg-blue-50 hover:bg-blue-100 disabled:opacity-50"
                                                onClick={() => handleViewAll(rowId, shareId)}
                                                title="Open document viewer"
                                                disabled={isLoadingDocs}
                                            >
                                                <Eye className="w-4 h-4 mr-1" />
                                                {isLoadingDocs ? "Loading…" : "View Documents"}
                                                <ChevronDown className="w-4 h-4 ml-1" />
                                            </button>

                                            {/*<button
                                                type="button"
                                                className="inline-flex items-center px-3 py-1.5 rounded-md text-sm bg-black text-white hover:opacity-90 disabled:opacity-50"
                                                onClick={() => handleDownloadAll(shareId)}
                                                title="Download all documents"
                                                disabled={isLoadingDocs}
                                            >
                                                <Download className="w-4 h-4 mr-1" />
                                                Download Documents
                                            </button> */}
                                        </div>

                                        {/* === Viewer dropdown === */}
                                        {openDropdownId === rowId && (
                                            <div className="mt-2 relative">
                                                <div className="absolute left-0 mt-2 w-full max-w-md bg-white border border-blue-200 rounded shadow z-20">
                                                    <ul className="py-1 max-h-64 overflow-y-auto">
                                                        {isLoadingDocs ? (
                                                            <li className="px-3 py-2 text-gray-500 text-xs">Loading…</li>
                                                        ) : errorDocs ? (
                                                            <li className="px-3 py-2 text-red-600 text-xs">{errorDocs}</li>
                                                        ) : docs.length ? (
                                                            docs.map((doc) => (
                                                                <li
                                                                    key={doc.id}
                                                                    className="flex items-center px-2 py-1 hover:bg-blue-50 text-xs"
                                                                    onClick={(e) => e.stopPropagation()}
                                                                >
                                                                    <a
                                                                        href={doc.viewUrl || doc.downloadUrl || "#"}
                                                                        target="_blank"
                                                                        rel="noopener noreferrer"
                                                                        className="flex-1 text-blue-700 hover:underline truncate"
                                                                        title={`View ${doc.name}`}
                                                                    >
                                                                        {doc.name}
                                                                    </a>
                                                                    <button
                                                                        className="ml-2 text-blue-600 hover:text-blue-800"
                                                                        title={`Download ${doc.name}`}
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            downloadDocument(doc);
                                                                        }}
                                                                    >
                                                                        <Download className="w-3.5 h-3.5" />
                                                                    </button>
                                                                </li>
                                                            ))
                                                        ) : (
                                                            <li className="px-3 py-2 text-gray-500 text-xs">
                                                                No documents available
                                                            </li>
                                                        )}
                                                    </ul>
                                                </div>
                                            </div>
                                        )}
                                        {/* === /Viewer === */}
                                    </div>
                                </div>
                            </li>
                        );
                    })}

                    {filteredUsers.length === 0 && !loading && (
                        <li className="text-gray-500 text-sm">No shared users found</li>
                    )}
                </ul>
            )}
        </div>
    );
}
