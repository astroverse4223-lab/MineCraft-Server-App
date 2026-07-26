<div align="center">

# ⛏️ MineControl Pro

### 🎮 A professional Minecraft server manager for Windows

*Create, run, monitor, and manage every Minecraft server on your machine — from one beautiful desktop app.*

![Platform](https://img.shields.io/badge/platform-Windows%2010%2F11-0078D6?style=for-the-badge&logo=windows&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-33-47848F?style=for-the-badge&logo=electron&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![FastAPI](https://img.shields.io/badge/FastAPI-Python-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-green?style=for-the-badge)

</div>

---

## ✨ What is it?

**MineControl Pro** is a desktop control panel for self-hosted Minecraft servers. Instead of juggling batch files, ZIP downloads, and a dozen console windows, you get a single frameless app with a live dashboard, one-click installs, an integrated console, plugin browsing, scheduled tasks, and automatic backups.

Everything runs **100% locally** 🔒 — a small FastAPI service bound to `127.0.0.1` does the heavy lifting, and an Electron + React UI sits on top of it. No accounts, no cloud, no telemetry.

---

## 🚀 Features

### 🧩 Server Management
| | |
|---|---|
| 🪄 **One-click install** | Paper, Purpur, Fabric, Quilt, Vanilla, Spigot, Bukkit, Forge & NeoForge — jars pulled straight from official APIs with live progress |
| ▶️ **Full lifecycle control** | Start, stop, restart, or force-kill any server, with auto-restart on crash |
| 📥 **Import existing servers** | Point at a folder — MineControl inspects it and adopts it, jar and all |
| 📑 **Duplicate & organize** | Clone a server in one click, group servers into folders, star your favorites |
| ⬆️ **In-place updates** | Check for newer builds and swap the jar without touching your configs |

### 📊 Monitoring & Console
| | |
|---|---|
| 📈 **Live dashboard** | Per-server CPU, RAM, uptime, and player count sampled continuously in the background |
| 🖥️ **Real-time console** | Streaming server output over WebSocket, with a command input wired to stdin + RCON |
| ⚡ **TPS & MSPT** | Performance metrics pulled live from Paper/Purpur via RCON |
| 💻 **System stats** | Host CPU, RAM, disk, and network throughput charted with Recharts |

### 👥 Players & Content
| | |
|---|---|
| 🧍 **Player management** | Live online list plus kick, ban, op, deop and whitelist actions over RCON |
| 🔌 **Plugins & mods** | Search and install from **Modrinth** with loader + version filtering, then enable/disable/delete installed content |
| 🌍 **World tools** | List, create, clone, rename, delete, export, and import worlds (Nether & End aware) |

### 🛠️ Files, Config & Automation
| | |
|---|---|
| 📂 **Built-in file manager** | Browse, read, edit, and delete files inside a server directory — safely sandboxed to its root |
| ⚙️ **Config editor** | A schema-driven `server.properties` editor, plus a raw text mode for everything else |
| 🖼️ **Server icon** | Upload and manage `server-icon.png` right from the UI |
| ⏰ **Cron scheduler** | Recurring restarts, stops, backups, console commands, and in-game announcements (APScheduler) |
| 💾 **Backups** | One-click zip backups with restore, pruning, and size tracking |
| 📜 **Activity log** | A searchable record of every action the app takes |

### ☕ Java, Network & Security
| | |
|---|---|
| ☕ **Java auto-detection** | Finds installed JDKs, recommends the right major version per Minecraft release, and can download one for you |
| 🌐 **Network tools** | Local & public IP lookup, port availability checks, and ping |
| 🔐 **App lock** | Optional password protection hashed with PBKDF2-HMAC-SHA256 (200k iterations), plus `owner → admin → moderator → viewer` roles |
| 🔄 **Auto-update** | Packaged builds update themselves via `electron-updater` |

---

## 🖼️ Interface

A frameless, glassmorphic dark UI with animated navigation across **14 screens**:

```
🏠 Dashboard   🗄️ Servers    ➕ New Server   🖥️ Console    👥 Players
🧩 Plugins     🌍 Worlds     📂 Files        ⚙️ Config     ⏰ Scheduler
💾 Backups     📜 Logs       🌐 Network      🔧 Settings
```

---

## 🏗️ Architecture

```
┌──────────────────────────────────────────────────────────┐
│  ⚛️  Renderer — React 18 + Vite + Framer Motion          │
│      React Router · Zustand · Recharts                   │
└───────────────────────────┬──────────────────────────────┘
                            │ contextBridge (preload)
┌───────────────────────────┴──────────────────────────────┐
│  🖥️  Electron Main — window chrome, dialogs, shell,       │
│      notifications, auto-update, backend supervision     │
└───────────────────────────┬──────────────────────────────┘
                            │ HTTP + WebSocket → 127.0.0.1:8770
┌───────────────────────────┴──────────────────────────────┐
│  🐍 FastAPI Backend                                       │
│     process · rcon · installer · content · backups       │
│     scheduler · worlds · java_manager · monitor · auth    │
│                        ↓                                 │
│                  🗃️ SQLite (minecontrol.db)               │
└──────────────────────────────────────────────────────────┘
```

The main process spawns the backend on launch, polls `/api/health` until it answers, then opens the window — and shuts the backend (and any running servers) down cleanly on quit. In packaged builds it prefers a frozen PyInstaller executable, falling back to system Python in development. Security defaults are on: `contextIsolation: true`, `nodeIntegration: false`, and external links forced out to the system browser.

---

## 📦 Tech Stack

| Layer | Tech |
|---|---|
| 🖥️ **Desktop shell** | Electron 33, electron-vite, electron-builder, electron-updater |
| 🎨 **UI** | React 18, TypeScript 5.6, React Router 6, Zustand, Framer Motion, Recharts |
| 🐍 **Backend** | Python, FastAPI, Uvicorn, APScheduler, psutil, requests, pydantic |
| 🗃️ **Storage** | SQLite (stdlib `sqlite3`) |
| 🌐 **External APIs** | PaperMC Fill v3, PurpurMC, FabricMC Meta, Mojang Manifest, Modrinth v2 |

---

## ⚡ Getting Started

### 📋 Prerequisites

- 🟢 **Node.js** 18+
- 🐍 **Python** 3.11+
- ☕ **Java** 17 / 21 (the app can install one for you if it's missing)

### 🔧 Setup

```bash
# 1️⃣ Install frontend dependencies
npm install

# 2️⃣ Install backend dependencies
pip install fastapi uvicorn[standard] apscheduler psutil requests pydantic

# 3️⃣ Run backend + Electron together 🚀
npm run dev:all
```

That's it — the app opens with the API live on `http://127.0.0.1:8770`.

### 🎛️ Scripts

| Command | What it does |
|---|---|
| `npm run dev:all` | 🚀 Backend + Electron together (recommended) |
| `npm run dev` | ⚛️ Electron + Vite renderer only |
| `npm run backend` | 🐍 FastAPI with hot reload on port `8770` |
| `npm run typecheck` | ✅ TypeScript check across main, preload, and renderer |
| `npm run lint` | 🧹 ESLint over `.ts` / `.tsx` |
| `npm run build` | 📦 Bundle main, preload, and renderer |
| `npm run build:backend` | 🧊 Freeze the backend into a standalone exe (PyInstaller) |
| `npm run dist` | 🏁 Full release: backend + app + NSIS installer & portable build |

### 🧪 Tests

```bash
pytest backend/tests
```

---

## 🌐 API Overview

The backend exposes a local REST + WebSocket API — handy if you want to script against it.

| Prefix | Purpose |
|---|---|
| `/api/health` | ❤️ Liveness + data directory |
| `/api/servers` | 🗄️ CRUD, start/stop/restart/kill, commands, import, duplicate, backups |
| `/api/servers/{id}/console` &nbsp;·&nbsp; `…/ws` | 🖥️ Console history & live stream |
| `/api/servers/{id}/players` | 👥 Online list, TPS, moderation actions |
| `/api/servers/{id}/content` | 🧩 Modrinth search, install, toggle, delete |
| `/api/servers/{id}/worlds` | 🌍 List, clone, rename, delete, export |
| `/api/servers/{id}/files` &nbsp;·&nbsp; `…/properties` &nbsp;·&nbsp; `…/icon` | 📂 File manager, config, server icon |
| `/api/install/versions/{type}` &nbsp;·&nbsp; `/api/install/ws` | 🪄 Version lists & streaming install progress |
| `/api/system` | 💻 Stats, network, port checks, ping, Java detect/install |
| `/api/tasks` | ⏰ Scheduled task CRUD |
| `/api/security` | 🔐 Password & role management |

Interactive docs are available at `http://127.0.0.1:8770/docs` while the backend is running. 📖

---

## 📁 Project Structure

```
mcserver/
├── 🖥️ src/
│   ├── main/            # Electron main process
│   ├── preload/         # contextBridge API surface
│   └── renderer/src/
│       ├── pages/       # 14 feature screens
│       ├── components/  # Sidebar, TitleBar, Toasts, Icons, Shared
│       ├── hooks/       # useServers
│       ├── store/       # Zustand UI state
│       ├── api/         # Backend client
│       └── styles/      # Global + app CSS
├── 🐍 backend/
│   ├── app/
│   │   ├── core/        # process, rcon, installer, content, backups,
│   │   │                # scheduler, worlds, java_manager, monitor,
│   │   │                # network, players, logs, auth, updates, importer
│   │   ├── routers/     # FastAPI route modules
│   │   ├── database.py  # SQLite schema & connections
│   │   └── main.py      # App entry point + lifespan
│   └── tests/
├── 📦 resources/        # Packaged assets & frozen backend
└── ⚙️ electron.vite.config.ts
```

---

## 🗂️ Where Your Data Lives

Everything is kept in **one portable folder** — servers, backups, logs, cache, and the database:

- 🪟 **Windows (packaged):** `%APPDATA%\MineControl Pro\`
- 🧪 **Development:** `./data/`
- 🎚️ **Override:** set `MINECONTROL_DATA_DIR` to any path you like

| Variable | Default | Purpose |
|---|---|---|
| `MINECONTROL_DATA_DIR` | `%APPDATA%\MineControl Pro` | Root data directory |
| `MINECONTROL_HOST` | `127.0.0.1` | Backend bind address |
| `MINECONTROL_PORT` | `8770` | Backend port |

---

## 🏁 Building a Release

```bash
npm run dist
```

Produces an **NSIS installer** (custom install path, desktop + start menu shortcuts) and a **portable x64 build** in [release/](release/). 🎉

---

## 📄 License

MIT © MineControl Pro

<div align="center">

**Made for people who run Minecraft servers on their own hardware** 🧱

</div>

