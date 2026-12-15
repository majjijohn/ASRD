# ASR Public Directory

An independent, bilingual (Telugu & English) civic information directory for **Alluri Sitharama Raju (ASR) District, Andhra Pradesh**, built from the project proposal blueprint.

> **Important Disclaimer:** This is an independent civic directory and planning implementation. It is **not** issued, approved, or endorsed by the Government of Andhra Pradesh, ASR District Administration, police, health, education, or panchayat departments. It is **not** an emergency-response system. Verify every record against official sources before public publication.

## Workspace Layout

- `apps/api` — Node.js + Express REST API (`node:sqlite` built-in zero-setup database, RBAC auth, CSV bulk import/export, correction workflow, audit trail, rate limiting, input validation).
- `apps/web` — Responsive React + Vite PWA (bilingual English/Telugu UI, mandal & category browsing, search, OpenStreetMap/Leaflet map view, tap-to-call, offline cache via Service Worker + `localStorage`, correction reporting, and role-based Admin Dashboard).
- `apps/mobile` — Flutter (Android-first) starter app with bilingual EN/TE support, offline caching, mandal/category browsing, details, and correction reporting.
- `database/postgres/001_schema.sql` — Production PostgreSQL + PostGIS schema.
- `data/templates/` — Official CSV import templates for mandals, villages/gram panchayats, and institutions.
- `data/pilot/` — Clearly marked **sample/pilot** dataset (Paderu & Araku Valley) for testing the verification workflow.
- `docs/` — Data source register, verification workflow, privacy notice, and security checklist.

## Quick Start (Windows / macOS / Linux)

Requires **Node.js 22.5+** (tested on Node v24.21.0).

```bash
# 1. Install dependencies
npm install

# 2. Seed local SQLite database with pilot structure & sample records
npm run seed

# 3. Start API (port 4000) and Web PWA (port 5173) together
npm run dev
```

Open:
- Resident Directory (Web PWA): `http://localhost:5173`
- API Health Check: `http://localhost:4000/api/v1/health`

### Default Demo Admin Accounts (Local Dev Only)
Change all passwords before any deployment:
- **Administrator:** `admin@asrdirectory.local` / `Admin@ASR2026!`
- **Reviewer:** `reviewer@asrdirectory.local` / `Reviewer@ASR2026!`
- **Data-Entry Operator:** `operator@asrdirectory.local` / `Operator@ASR2026!`

## Running Tests & Production Build

```bash
npm test
npm run build
```
