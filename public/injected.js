// Injected script for SabApplier
// Runs in the page context (not extension context)

console.log("✅ SabApplier injected.js loaded");

// Listen for custom login event from website
window.addEventListener("sabapplier_jwt_login", function (event) {
    if (!event?.detail) return;

    console.log("[Injected] sabapplier_jwt_login event received:", event.detail);

    window.postMessage(
        {
            type: "SABAPPLIER_JWT_TOKEN",
            token: event.detail.token,
            userData: event.detail.userData,
        },
        window.location.origin
    );
});

// Listen for custom logout event from website
window.addEventListener("sabapplier_jwt_logout", function () {
    console.log("[Injected] sabapplier_jwt_logout event received");

    window.postMessage(
        {
            type: "SABAPPLIER_JWT_LOGOUT",
        },
        window.location.origin
    );
});
