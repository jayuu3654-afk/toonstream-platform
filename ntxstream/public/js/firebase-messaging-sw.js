importScripts("https://www.gstatic.com/firebasejs/12.8.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/12.8.0/firebase-messaging-compat.js");

firebase.initializeApp({
    apiKey: "AIzaSyCN6EIzkf8Rwve1IyaUcqTWjPdisEGmojA",
    authDomain: "studio-2080995534-31954.firebaseapp.com",
    projectId: "studio-2080995534-31954",
    messagingSenderId: "1055630539793",
    appId: "1:1055630539793:web:798a129bbe2b57977b45b0"
});

const messaging = firebase.messaging();

// Automatically get current domain
const DOMAIN_URL = self.location.origin;

messaging.onBackgroundMessage((payload) => {
    const data = payload.data || {};

    const url = data.url || DOMAIN_URL;

    self.registration.showNotification(
        data.title || "Notification",
        {
            body: data.body || "",
            icon: data.icon || `${DOMAIN_URL}/public/logo.png`,
            badge: data.badge || `${DOMAIN_URL}/public/logo.png`,
            image: data.image,
            requireInteraction: true,

            data: {
                url
            },

            actions: [
                {
                    action: "watch",
                    title: "📺 Watch/Download"
                }
            ]
        }
    );
});

self.addEventListener("notificationclick", (event) => {
    event.notification.close();

    const url =
        event.notification.data?.url ||
        self.location.origin;

    event.waitUntil(
        clients.openWindow(url)
    );
});