# JedaGim — Full-Stack Multi-Game Web Portal

[![Live Demo](https://img.shields.io/badge/Live%20Demo-games.cultiv.id-f97316?style=flat-square)](https://games.cultiv.id)
[![License: MIT](https://img.shields.io/badge/License-MIT-38bdf8?style=flat-square)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A522.5-16a34a?style=flat-square)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178c6?style=flat-square)](https://www.typescriptlang.org)
[![Three.js](https://img.shields.io/badge/Three.js-0.172-000000?style=flat-square)](https://threejs.org)

A self-hosted, full-stack multi-game web portal built with **TypeScript**, **Fastify**, **SQLite (`node:sqlite`)**, **Vite**, and **Three.js**. Host your own curated arcade of HTTPS-embedded web games alongside a built-in 3D WebGL game, managed through a complete Admin CMS with bilingual **Indonesian (`id`) / English (`en`)** localization, automatic infinite scroll, dynamic SEO tooling, and non-intrusive banner ad slots.

> **Live Demo / Reference Deployment:** **[https://games.cultiv.id](https://games.cultiv.id)** — currently running **200+ live games** across 6 balanced categories in production.

---

## Screenshots

### Public Game Catalog & Infinite Scroll
![JedaGim public homepage catalog showing featured 3D game, language switcher, category pills, and game grid](docs/screenshots/homepage-catalog.png)

### Built-In 3D WebGL Game (`LEPAS LANDAS! — Kabur ke Orbit`)
![LEPAS LANDAS 3D WebGL lobby in Night Mode showing Earth city lights, aurora borealis, jetpack avatar, and UMKM rotating ad ticker](docs/screenshots/game-3d-orbit.png)

### Admin CMS — Game Management Dashboard
![Admin Dashboard showing KPI cards, search and filter toolbar, and compact game management table](docs/screenshots/admin-dashboard.png)

### Built-In SEO Audit & Google Tag Analytics Panel
![SEO and Google Tag Analytics admin panel displaying readiness score gauge, dynamic sitemap/robots links, and tag configuration](docs/screenshots/seo-analytics.png)

---

## Key Features

- **Infinite-Scroll Multi-Game Catalog (`/`)**
  - Featured spotlight banner, live title/description search, 6 customizable categories, and dense responsive game cards.
  - Automatic pagination via `IntersectionObserver` (`GET /api/games?limit=30&offset=...`) designed to scale smoothly to hundreds or 1,000+ games.
- **Built-In 3D WebGL Pilot Game (`/play/lepas-landas`)**
  - Original Three.js game **LEPAS LANDAS! — Kabur ke Orbit** playable on desktop and mobile (drag or joystick touch controls).
  - Day & Night atmosphere modes, procedural aurora borealis and clouds, Earth horizon lighting, selectable vehicles, Web Audio effects, anti-cheat server-validated leaderboard, and real-time **WebSocket Live Pilots** (`/ws/live`).
  - Integrated rotating **UMKM / SME Space Ads** ticker and in-world banners with impression tracking.
- **Universal HTTPS Web-Embed Player (`/play/:slug`)**
  - Full-viewport responsive sandboxed iframe player with reload, fullscreen, and open-in-new-tab controls.
  - Enforces `https://` URL validation for external embeds and allowlisted internal game paths (`/game-orbit.html`).
- **Complete Admin CMS (`/admin`)**
  - Protected by server-side RBAC (`admin` role required).
  - **Manage Games:** Create/edit/delete games via HTTPS embed URL, toggle visibility (`is_visible`), star featured games (`is_featured`), server-side search, category/status filters, and 25-row pagination with compact icon actions.
  - **Categories:** Create and remove unused game categories.
  - **SME Ads:** Moderate incoming submissions (new public submissions default to pending/`nonaktif`), toggle status, view impressions, or delete ads.
  - **Users:** Inspect registered users and roles.
- **Bilingual Localization (`ID | EN`)**
  - Instant header switcher toggling between **Indonesian (`id`)** and **English (`en`)** across all public, auth, profile, admin, SEO, and ads views, persisted in `localStorage` and synced to `<html lang>`.
- **Player Auth, Profile & Settings (`/login`, `/register`, `/profil`)**
  - Account registration/login, avatar color & bio editing, synced 3D game preferences (day/night, touch control, graphics quality, sound), and password updates with automatic session revocation.
- **Built-In SEO & Google Tag Injection (`/admin/seo`)**
  - Live 12-point SEO & Analytics Readiness Score audit.
  - Server-side rendered (SSR) meta tags, canonical URLs, Open Graph, Twitter Card, JSON-LD (`WebSite` & `VideoGame`), and private-route `noindex, nofollow` headers.
  - Dynamic cached **`/sitemap.xml`** and **`/robots.txt`**.
  - Zero-code injection for GA4 / Google Tag (`G-...`), Google Tag Manager (`GTM-...`), and Google Search Console verification meta tag.
- **Monetization — Banner & Monetag In-Page Push (`/admin?tab=ads`)**
  - Admin-configurable Monetag domain verification meta tag and non-popup In-Page Push script (automatically suppressed for logged-in Admins).
  - Dedicated Top Catalog Banner slot (HTML snippet rendered inside an isolated `iframe srcdoc` sandbox without `allow-same-origin`, or simple image/link sponsor card).

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | Vanilla TypeScript, HTML5, custom CSS design system (obsidian flat UI), inline SVG icons |
| **3D Engine** | [Three.js](https://threejs.org) (`0.172`) with procedural materials, particles & Web Audio API |
| **Backend API & SSR** | [Node.js](https://nodejs.org) (`>= 22.5`), [Fastify](https://fastify.dev) (`5.x`), `@fastify/cors`, `@fastify/static` |
| **Database** | Built-in **`node:sqlite`** (`DatabaseSync` in WAL mode) — zero external DB server or C++ native builds required |
| **Real-Time** | WebSockets via [`ws`](https://github.com/websockets/ws) (`/ws/live`) |
| **Build & Tooling** | [Vite](https://vite.dev) (`6.x`), TypeScript (`5.7`), `tsx`, `concurrently` |
| **Reference Hosting** | Reverse proxy HTTPS (Nginx / Cloudflare) + Node 22 process manager |

---

## Project Structure

```text
jedagim-game-platform/
├── .env.example              # Environment variable template (copy to .env)
├── LICENSE                   # MIT License
├── index.html                # Main portal SPA entry
├── game-orbit.html           # Built-in 3D WebGL game entry
├── vite.config.ts            # Vite multi-page build & dev proxy config
├── tsconfig.json             # Client TypeScript config
├── tsconfig.server.json      # Server TypeScript config
├── package.json              # Scripts & dependencies
├── docs/
│   └── screenshots/          # README screenshots
├── server/
│   ├── index.ts              # Fastify server, security headers, CSRF guard, API & SSR routes
│   ├── db.ts                 # SQLite schema, WAL setup, indexes & initial seeding
│   ├── security.ts           # Origin allowlist, proxy-aware IP helper, rate limiters, audit logger
│   ├── authService.ts        # scrypt password hashing, SHA-256 hashed session tokens & RBAC
│   ├── gameService.ts        # Categories & paginated game CRUD + HTTPS embed URL validation
│   ├── seedGames.ts          # 50 clean default seeded games (1 internal 3D + 49 HTTPS embeds)
│   ├── seoService.ts         # SSR meta/JSON-LD injection, cached sitemap.xml, robots.txt & audit
│   ├── adsService.ts         # Monetag verification/script & top banner config
│   ├── umkmService.ts        # Rotating SME space ads & moderated submissions
│   ├── scoreService.ts       # Anti-cheat session-bound leaderboard scoring
│   └── liveHub.ts            # WebSocket live pilot hub (/ws/live) with payload & IP caps
└── src/
    ├── main.ts               # Built-in 3D game entrypoint
    ├── config/               # Vehicles, atmosphere zones & defaults
    ├── engine/               # Three.js scene, sky, clouds, meshes, particles & input
    ├── audio/                # Procedural Web Audio synthesizer
    ├── network/              # WebSocket + REST client for 3D game
    ├── ui/                   # 3D game lobby & HUD controller/styles
    └── platform/             # Multi-game portal SPA
        ├── main.ts           # Router, header, locale switcher & app shell
        ├── api.ts            # Typed API client
        ├── i18n.ts           # Indonesian (id) & English (en) dictionaries
        ├── adSlot.ts         # Isolated banner ad renderer
        ├── icons.ts          # Custom crisp SVG icon set
        ├── portal.css        # Flat obsidian theme & responsive grid styles
        └── views/            # HomeView, PlayView, AuthView, ProfileView, AdminView, SeoView, AdsAdminView
```

---

## Quick Start (Local Development)

### Prerequisites
- **Node.js `>= 22.5`** (required for built-in `node:sqlite`)
- **npm** (`>= 10`)

### 1. Clone & Install
```bash
git clone https://github.com/bhottu/JedaGim-Game-Platform.git
cd JedaGim-Game-Platform
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` (never commit `.env`):

```bash
# macOS / Linux
cp .env.example .env

# Windows PowerShell
Copy-Item .env.example .env
```

Edit `.env` and set your initial Admin credentials (used **only** on first boot when the `users` table is empty):

```env
PORT=3001
HOST=0.0.0.0
SITE_URL=http://localhost:3001
ALLOWED_ORIGINS=http://localhost:3001,http://localhost:5173
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=your-strong-password-here
```

> **Note:** If `ADMIN_PASSWORD` is omitted or shorter than 10 characters on first boot, the server generates a random one-time password and prints it once in the startup console. You can change it anytime from **`/profil`**.

### 3. Run in Development Mode (Hot Reload)
Runs Vite dev server (`http://localhost:5173`) and Fastify API (`http://localhost:3001`) concurrently:

```bash
npm run dev
```

### 4. Typecheck, Build & Run Production Server
```bash
npm run typecheck
npm run build
npm start
```

Open **`http://localhost:3001`** in your browser. The SQLite database (`server/data/orbit.db`) is created and seeded automatically with 6 categories, 50 sample games, 12 sample SME ads, and leaderboard entries on first launch.

---

## Environment Variables Reference

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `3001` | HTTP & WebSocket server port |
| `HOST` | `0.0.0.0` | Network interface to bind |
| `SITE_URL` | `https://your-domain.com` | Default canonical domain for SEO settings and automatically added to the CORS/CSRF Origin allowlist |
| `ALLOWED_ORIGINS` | Built-in list (`localhost:3001/5173`, `127.0.0.1:3001/5173`) | Comma-separated additional allowed origins for CORS, CSRF Origin checks, and WebSocket handshakes |
| `ADMIN_EMAIL` | `admin@jedagim.id` | Email of the initial Admin account created when the database is empty |
| `ADMIN_PASSWORD` | Random one-time password | Password (min. 10 chars) for the initial Admin account created when the database is empty |
| `FORCE_SECURE_COOKIE` | `false` | Forces the `Secure` attribute on session cookies behind HTTPS proxies that omit `X-Forwarded-Proto` |
| `ALLOW_CUSTOM_SW_JS` | `false` | Enables serving custom service worker content saved in Admin Ads at `/sw.js` (disabled by default for security) |

---

## Production Deployment Guide

1. **Runtime:** Install **Node.js 22 LTS** on your VPS or hosting panel (systemd, PM2, Docker, or aaPanel Node.js Project).
2. **Build:** Run `npm install && npm run build` inside the deployment directory.
3. **Environment:** Set `SITE_URL=https://your-domain.com`, `ALLOWED_ORIGINS=https://your-domain.com`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `FORCE_SECURE_COOKIE=true` (if needed).
4. **Reverse Proxy & SSL:** Point Nginx / Caddy / Cloudflare HTTPS to `http://127.0.0.1:3001`, forwarding WebSocket upgrade headers for `/ws/live` plus `X-Forwarded-For` and `X-Forwarded-Proto`.
5. **SQLite Security & Backups:**
   - The live catalog, users, SEO, and ad settings live in `server/data/orbit.db` (+ `-wal` / `-shm`).
   - Restrict file permissions on Linux: `chmod 600 server/data/orbit.db*` and ensure ownership matches the Node process user.
   - Back up `server/data/` regularly and never commit `*.db*` files to Git.
6. **Post-Deploy Checklist:**
   - Sign in at **`/login`**, then open **`/admin/seo`** to configure your canonical URL, Meta Title/Description, Google Search Console verification code, and GA4 (`G-...`) or GTM (`GTM-...`) container ID.
   - Submit `https://your-domain.com/sitemap.xml` in Google Search Console.
   - Optionally configure banner ads in **`/admin?tab=ads`** and replace the default seed games with your own catalog.

---

## API & WebSocket Overview

| Group | Endpoints |
| :--- | :--- |
| **Public Portal** | `GET /api/health`, `GET /api/categories`, `GET /api/games?category=&q=&limit=&offset=`, `GET /api/games/:slug`, `POST /api/games/:slug/play` |
| **Auth & Profile** | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/profile`, `POST /api/profile/password` |
| **Admin CMS (RBAC)** | `GET /api/admin/overview`, `GET/POST /api/admin/games`, `PATCH/DELETE /api/admin/games/:id`, `POST /api/admin/categories`, `DELETE /api/admin/categories/:id`, `GET /api/admin/umkm`, `PATCH/DELETE /api/admin/umkm/:id`, `GET /api/admin/users` |
| **SEO & Ads** | `GET /robots.txt`, `GET /sitemap.xml`, `GET /api/seo/public`, `GET/PATCH /api/admin/seo`, `GET /api/ads/public`, `GET/PATCH /api/admin/ads`, `GET /sw.js` *(gated by env flag)* |
| **3D Game & Live Hub** | `GET /api/umkm/daftar`, `POST /api/umkm/impresi`, `POST /api/umkm/daftar-baru`, `POST /api/mulai`, `POST /api/skor`, `GET /api/papan-skor`, `WS /ws/live` |

---

## Security Highlights

- **Passwords & Sessions:** Async `crypto.scrypt` password hashing with random per-user salt, timing-safe comparison (plus dummy hash equalization for unknown emails), SHA-256 hashed session tokens in SQLite, `HttpOnly` + `SameSite=Lax` + `Secure` cookies, and session revocation on password change.
- **CSRF & Origin Protection:** Strict Origin allowlist and `Sec-Fetch-Site` checks on all state-changing `/api/*` routes and WebSocket upgrades.
- **Security Headers:** `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `HSTS` on HTTPS requests, `X-Frame-Options: DENY` + strict CSP on private routes (`/admin`, `/profil`, `/login`, `/register`), and `SAMEORIGIN` on public routes.
- **Rate Limiting:** Proxy-aware per-IP/account rate limits on login, register, password changes, SME submissions, score APIs, impressions, and play counters.
- **Isolation & Sandboxing:** External games require `https://` URLs and run in sandboxed iframes; custom HTML ad banners run inside isolated `iframe srcdoc` containers without `allow-same-origin`; Monetag scripts are suppressed on Admin sessions.
- **Anti-Cheat & Moderation:** Score submissions require a server-issued single-use `sessionId` and valid real elapsed flight time; public SME ad submissions enter moderation queue (`nonaktif`) by default; WebSocket enforces `maxPayload: 2048`, per-IP connection limits, and message throttling.

---

## Forking & Customization

- **Default Seed Games & Categories:** Edit `server/seedGames.ts` and `SEED_CATEGORIES` in `server/db.ts`.
- **Branding & UI Text (ID / EN):** Edit `src/platform/i18n.ts`, `index.html`, and `src/platform/portal.css`.
- **3D Game Vehicles, Sky & Ads:** Customize `src/config/vehicles.ts`, `src/config/zones.ts`, and `SEED_UMKM` in `server/db.ts`.
- **Ad / Verification Defaults:** Defaults start blank and disabled (`server/adsService.ts`), ready for your own Monetag or sponsor banners via `/admin?tab=ads`.
- **Own Domain Allowlist:** Set `SITE_URL` and `ALLOWED_ORIGINS` in `.env` — you can also update `DEFAULT_ALLOWED_ORIGINS` in `server/security.ts` for your fork.

---

## License

Released under the **[MIT License](./LICENSE)** — Copyright (c) 2026 bhottu.

Third-party embedded games linked in the sample seed list remain the property of their respective creators and hosts.
