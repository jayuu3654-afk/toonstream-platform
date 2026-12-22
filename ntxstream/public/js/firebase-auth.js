import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/12.8.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.8.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyCN6EIzkf8Rwve1IyaUcqTWjPdisEGmojA",
  authDomain: "studio-2080995534-31954.firebaseapp.com",
  projectId: "studio-2080995534-31954",
  storageBucket: "studio-2080995534-31954.firebasestorage.app",
  messagingSenderId: "1055630539793",
  appId: "1:1055630539793:web:798a129bbe2b57977b45b0"
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: "select_account" });

function esc(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderAuthUI(user) {
  let mount = document.getElementById("ts-auth-dock");
  if (!mount) {
    mount = document.createElement("div");
    mount.id = "ts-auth-dock";
    mount.style.cssText = `
      position:fixed;left:16px;bottom:18px;z-index:99990;
      display:flex;align-items:center;gap:8px;
      font-family:system-ui,-apple-system,sans-serif;
    `;
    document.body.appendChild(mount);
  }

  if (user) {
    window.__tsFirebaseUser = {
      uid: user.uid,
      displayName: user.displayName || "User",
      email: user.email || "",
      photoURL: user.photoURL || ""
    };
    mount.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;background:rgba(15,23,42,.92);border:1px solid rgba(255,255,255,.14);color:#f8fafc;padding:6px 10px 6px 6px;border-radius:999px;box-shadow:0 8px 24px rgba(0,0,0,.38);backdrop-filter:blur(8px);">
        ${user.photoURL ? `<img src="${esc(user.photoURL)}" alt="" style="width:26px;height:26px;border-radius:50%;object-fit:cover;">` : ""}
        <span style="font-size:12px;font-weight:600;max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(user.displayName || user.email || "Signed in")}</span>
        <button id="tsGoogleSignOut" type="button" style="background:#334155;color:#f8fafc;border:none;border-radius:999px;padding:5px 10px;font-size:11px;font-weight:600;cursor:pointer;">Sign out</button>
      </div>
    `;
    mount.querySelector("#tsGoogleSignOut").addEventListener("click", async () => {
      try {
        await signOut(auth);
      } catch (err) {
        console.error("[Auth] Sign-out error:", err);
      }
    });
  } else {
    window.__tsFirebaseUser = null;
    mount.innerHTML = `
      <button id="tsGoogleSignIn" type="button" style="display:flex;align-items:center;gap:8px;background:#fff;color:#0f172a;border:1px solid rgba(0,0,0,.12);padding:8px 14px;border-radius:999px;font-size:12px;font-weight:700;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.32);">
        <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.7-.4-3.9z"/>
          <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4c-7.7 0-14.3 4.3-17.7 10.7z"/>
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
          <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.7-.4-3.9z"/>
        </svg>
        Sign in with Google
      </button>
    `;
    mount.querySelector("#tsGoogleSignIn").addEventListener("click", async () => {
      try {
        await signInWithPopup(auth, provider);
      } catch (err) {
        if (err?.code === "auth/unauthorized-domain") {
          alert("Firebase Console > Authentication > Settings > Authorized domains me 'localhost' add karein.");
        } else if (err?.code !== "auth/popup-closed-by-user") {
          alert("Google Sign-In failed: " + (err?.message || err?.code || "Unknown error"));
        }
        console.error("[Auth] Sign-in error:", err);
      }
    });
  }
}

onAuthStateChanged(auth, (user) => {
  renderAuthUI(user);
});

export { app, auth };
