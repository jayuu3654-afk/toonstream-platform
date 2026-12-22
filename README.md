# ToonStream Platform

Full-stack anime & cartoon streaming platform built with **Fastify 5**, **EJS**, **MongoDB**, **Redis (with in-memory fallback)**, and **Firebase (Google Sign-In & FCM Web Push)**.

## Structure

- **`ntxstream/`** — Public streaming site, JSON API (`/aaip/*`), Smart Search, Trending, Watchlist/Continue Watching, Reports/Requests, SEO (`/sitemap.xml`, `/robots.txt`), PWA shell (`manifest.json`, `sw.js`), and Firebase Google Sign-In.
- **`npxstream/`** — Role-protected Admin Panel for series/movies/episodes CRUD, TMDB importer, servers, download providers, categories, languages, schedule, comments moderation, ads management, bulk link replace, broken-link checker, audit logs, local image uploads, scheduled publishing, JSON DB export, and FCM push sender.
- **`firestore.rules`** — Prototype default-deny, owner-only Firestore Security Rules.
- **`firebase.json` / `.firebaserc`** — Firebase project configuration.

## Key Features

- **Smart Search** — Typo-tolerant fuzzy search (Levenshtein + prefix/token scoring), recent searches, and fallback popular suggestions (`/api/smart-search`).
- **Views & Trending** — Rate-limited atomic view counter (`POST /api/view`) and day/week/all-time trending endpoint (`GET /api/trending`).
- **Watchlist & Continue Watching** — Client-side library hub drawer with instant resume and `+ Watchlist` toggle.
- **Broken Link Reports & Content Requests** — Public submission modals wired directly to Admin Panel management views (`/reports`, `/requests`).
- **Admin Tools** — Real dead-link checker (`/link-checker`), activity audit logs (`/audit-logs`), local image upload (`POST /api/upload-image`), scheduled page publishing, cache flush, and JSON backups.
- **Clean Player** — Embed player without fake overlay popups or redirect ads, with strict `http:`/`https:` URL validation.
- **Security Hardening** — Session-based RBAC on all admin routes, `x-api-secret` protection on internal write APIs, HTML escaping on comments, escaped MongoDB regexes, and env-based secrets.

## Setup

1. Copy `.env.example` to `.env` in both `ntxstream/` and `npxstream/` and fill in your credentials.
2. Add your own `npxstream/firebase-admin.json` (never commit it).
3. Install dependencies and start:

```bash
cd ntxstream && npm install && npm start
cd npxstream && npm install && npm start
```

## Live Deployments (Railway)

- **Public Site:** https://ntxstream-production.up.railway.app/home
- **Admin Panel:** https://npxstream-production.up.railway.app
