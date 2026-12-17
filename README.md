# SAHAYA — Disaster Response & Community Coordination Platform

SAHAYA is a full-stack, offline-capable disaster response and relief coordination web application built with **React (Vite PWA)**, **Python Flask**, **SQLite / MySQL (SQLAlchemy)**, **Leaflet + OpenStreetMap**, and a **Python AI triage & decision-support engine**.

> **Demonstration Data Notice:** Upon first startup, the backend seeds clearly marked `[DEMO]` records (incidents, relief supplies, shelters, warnings, and demo user accounts) so every dashboard can be explored immediately. No external third-party AI or government APIs are mocked or falsely claimed—all AI analysis runs locally in `backend/ai_engine.py`, and operational decisions require explicit human coordinator verification.

---

## Architecture & Folder Structure

```text
sahaya disaster/
├── backend/
│   ├── app.py                   # Flask app factory, CORS, DB init & healthcheck
│   ├── config.py                # SQLite default + MySQL DATABASE_URL support
│   ├── models.py                # SQLAlchemy ORM models & privacy-safe serializers
│   ├── security.py              # PBKDF2 password hashing, JWT auth, RBAC, audit logging
│   ├── ai_engine.py             # Python NLP disaster classifier, priority & duplicate detector
│   ├── seed.py                  # Clearly labeled [DEMO] sample dataset seeder
│   ├── requirements.txt         # Python dependencies
│   ├── .env.example             # Environment variable template
│   ├── routes/
│   │   ├── auth_routes.py       # /api/auth/* (register, login, profile)
│   │   ├── incident_routes.py   # /api/incidents/* (CRUD, track, human verify, assign)
│   │   ├── relief_routes.py     # /api/requests, /api/volunteers, /api/resources, /api/camps, /api/alerts
│   │   └── admin_routes.py      # /api/analytics, /api/admin/*, /api/ai/analyze, /api/sync
│   └── tests/
│       └── test_api.py          # Pytest integration suite
└── frontend/
    ├── index.html               # PWA meta & manifest links
    ├── package.json             # React, Vite, Leaflet, Chart.js, Lucide icons
    ├── vite.config.js           # Dev proxy (/api -> http://127.0.0.1:5000)
    ├── public/
    │   ├── manifest.json        # PWA Web App Manifest
    │   ├── sw.js                # Service Worker for offline shell & caching
    │   └── icon.svg             # SAHAYA emblem icon
    └── src/
        ├── main.jsx             # App mount + Service Worker registration
        ├── App.jsx              # Responsive shell, RBAC gating, offline auto-sync, bilingual toggle
        ├── styles/theme.css     # Navy, White & Emergency Red/Orange responsive UI
        ├── i18n/translations.js # English (en) & Kannada (kn) dictionary
        ├── utils/
        │   ├── api.js           # Fetch client & JWT storage
        │   ├── offlineQueue.js  # IndexedDB + localStorage offline report queue with UUID dedupe
        │   └── voiceGuide.js    # Web Speech API voice guidance helper
        └── components/
            ├── LandingPage.jsx          # Hero, awareness, public stats & live warnings
            ├── DisasterMap.jsx          # Leaflet + OpenStreetMap (incidents, shelters, coordinate picker)
            ├── CitizenDashboard.jsx     # Report incidents, request relief, track IDs, AI preview
            ├── VolunteerDashboard.jsx   # Skills/availability, accept verified tasks, status updates
            ├── CoordinatorDashboard.jsx # Human verification gate, AI triage review, volunteer dispatch
            ├── AdminDashboard.jsx       # KPIs, Chart.js analytics, user/camp/alert CRUD, audit logs
            ├── ReliefManagement.jsx     # Supplies inventory CRUD & delivery recording
            └── AuthModal.jsx            # Login, register & one-click demo account selector
```

---

## Prerequisites

- **Python 3.10+** (tested on Python 3.12.10)
- **Node.js 18+** & **npm** (tested on Node v22.14.0)

---

## Installation & Execution

### 1. Backend Setup (Flask + SQLite)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe app.py
```

The backend runs on `http://127.0.0.1:5000` and automatically creates `backend/sahaya.db` with `[DEMO]` sample data.

#### Switching to MySQL

1. Create a MySQL database (`CREATE DATABASE sahaya_db CHARACTER SET utf8mb4;`).
2. Copy `backend/.env.example` to `backend/.env` and set:
   ```env
   DATABASE_URL=mysql+pymysql://username:password@localhost:3306/sahaya_db?charset=utf8mb4
   ```
3. Restart `app.py` — SQLAlchemy creates all tables automatically.

### 2. Frontend Setup (React + Vite PWA)

Open a second terminal:

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

Open `http://localhost:5173` in your browser.

---

## Sample Demo Accounts

All `[DEMO]` accounts use password: **`Password@123`**

| Role | Email | Capabilities |
| :--- | :--- | :--- |
| **Citizen** | `citizen@sahaya.org` | Report disasters, request relief, track IDs |
| **Volunteer** | `volunteer@sahaya.org` | Set skills/availability, accept verified tasks, record deliveries |
| **Coordinator** | `coordinator@sahaya.org` | Human-verify reports, review AI triage, assign volunteers & relief |
| **Admin** | `admin@sahaya.org` | Analytics charts, user role control, camps, alerts, audit logs |

---

## Running Automated Tests

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
```
