import { initializeApp } from "https://www.gstatic.com/firebasejs/12.8.0/firebase-app.js";
import {
  getMessaging,
  getToken,
  onMessage
} from "https://www.gstatic.com/firebasejs/12.8.0/firebase-messaging.js";

const firebaseConfig = {
  apiKey: "AIzaSyCN6EIzkf8Rwve1IyaUcqTWjPdisEGmojA",
  authDomain: "studio-2080995534-31954.firebaseapp.com",
  projectId: "studio-2080995534-31954",
  storageBucket: "studio-2080995534-31954.firebasestorage.app",
  messagingSenderId: "1055630539793",
  appId: "1:1055630539793:web:798a129bbe2b57977b45b0"
};

const app = initializeApp(firebaseConfig);
const messaging = getMessaging(app);

async function initPush() {
  if (!("Notification" in window)) return;

  // Register Service Worker
  const registration = await navigator.serviceWorker.register("/public/js/firebase-messaging-sw.js");

  // Ask permission
  const permission = await Notification.requestPermission();

  if (permission !== "granted") {
    console.log("Notification permission denied");
    return;
  }
 // Get FCM Token
  const token = await getToken(messaging, {
    vapidKey: "BBE5XSUn4kxaXL2Ci2P6D3ElhNcY7O59Ax4PO7v6ypeFj6eVz-oVmSdNou_AWlk-y-69bxwBfFlgR2FlvmXDQUM",
    serviceWorkerRegistration: registration
  });

  if (!token) return;

  console.log("FCM Token:", token);

  // Save token
  await fetch("/api/push/register", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ token })
  });

  console.log("Token saved");

  // Foreground notifications
  onMessage(messaging, (payload) => {

      console.log(payload);

      const data = payload.data || {};

      if (Notification.permission === "granted") {

          new Notification(
              data.title || "Notification",
              {
                  body: data.body || "",
                  icon: data.icon || "/public/logo.png",
                  badge: data.badge || "/public/logo.png"
              }
          );

      }

  });
}

window.addEventListener("load", () => {
  initPush().catch(console.error);
});
const notifyBtn = document.getElementById("enableNotifications");

function updateNotificationButton() {

    if (!("Notification" in window)) {
        notifyBtn.style.display = "none";
        return;
    }

    switch (Notification.permission) {

        case "default":
            notifyBtn.style.display = "flex";
            notifyBtn.title = "Enable Notifications";
            notifyBtn.classList.remove("blocked");
            break;

        case "denied":
            notifyBtn.style.display = "flex";
            notifyBtn.title = "Notifications Blocked";
            notifyBtn.classList.add("blocked");
            break;

        case "granted":
            notifyBtn.style.display = "none";
            break;

    }

}

updateNotificationButton();

notifyBtn.addEventListener("click", async () => {

    if (Notification.permission === "default") {

        const permission = await Notification.requestPermission();

        updateNotificationButton();

        if (permission === "granted") {
            await initPush();
        }

        return;
    }

    if (Notification.permission === "denied") {

        const isChrome = /Chrome/i.test(navigator.userAgent);

        alert(
            isChrome
                ? "Latest anime Notifications are blocked.\n\nClick the 🔒 icon next to the address bar → Site settings → Allow Notifications."
                : "Latest anime notifications are blocked.\n\nPlease enable them from your browser's site settings → Allow Notifications."
        );

    }

});