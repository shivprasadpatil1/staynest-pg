# StayNest — PG / Hostel Management System

Advance-level multi-property PG management SaaS for owners, managers, and tenants.

## Tech Stack
- **Frontend:** React + TypeScript + Vite + Tailwind CSS, TanStack Query, Zustand
- **Backend:** Node.js + Express + TypeScript + MongoDB (Mongoose)
- **Auth:** JWT access token + rotating refresh token, role-based access (Owner / Manager / Tenant)
- **Design:** Warm off-white + deep sage + soft mint. Fonts: Plus Jakarta Sans (headings), Manrope (body)

## Project Structure
```
staynest-pg/
├── client/   # React frontend
└── server/   # Express API
```

## Run Locally
Backend:
```bash
cd server
cp .env.example .env   # fill MongoDB URI and JWT secrets
npm install
npm run dev            # http://localhost:5000
```

Frontend:
```bash
cd client
npm install
npm run dev            # http://localhost:5173
```

## Modules (Version 1)
1. Auth & roles ✅ (foundation)
2. Multi-property ✅
3. Rooms & beds ✅ (auto bed creation, vacant/occupied/maintenance)
4. Tenant management ✅
5. Move-in / transfer / move-out ✅ (atomic bed claim, allocation history)
6. Rent billing engine ✅ (pro-rata, late fee, partial payment, carry-forward)
7. Payments & receipts ✅ (receipt PDF download for owner + tenant)
8. Move-out settlement ✅ (deposit adjustment, refund/payable)
9. Expenses & profit ✅ (dashboard runs on real data)
10. Complaints ✅ (assign, comments, resolution time)
11. Notices & mess menu ✅ (pinned, all-properties, weekly menu)
12. Dashboard & reports ✅ (6 reports, CSV + PDF download, settings screen)
13. Reminders & notifications ✅ (email via SMTP, queued in-app without it)
14. Audit log ✅ (payment, transfer, move-out, settings, settlement)
15. Tenant portal ✅ (own rent, payments, notices, menu, complaints)
16. Demo data ✅ (`npm run seed:demo` in server, or DEMO_SEED=true)

## Demo Accounts
| Role | Email | Password |
|---|---|---|
| Owner | owner@staynest.demo | demo1234 |
| Manager | manager@staynest.demo | demo1234 |
| Tenant | tenant@staynest.demo | demo1234 |

## API Documentation
- Swagger UI: `GET /api/docs`
- OpenAPI JSON: `GET /api/openapi.json`

## Deploy (Render + Vercel + MongoDB Atlas)
Frontend and backend are on different domains in production, so both sides
need each other's URL — this is the step that breaks most first deploys.

1. **MongoDB Atlas** — create a free cluster, allow network access, copy the
   connection string.
2. **Backend on Render** — root directory `server`, build `npm install && npm run build`,
   start `npm start`. Environment variables:
   - `MONGODB_URI` — Atlas connection string
   - `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` — long random strings
   - `CLIENT_URL` — the Vercel frontend URL (for CORS)
   - `DEMO_SEED=true` — seeds the demo accounts/data on first start
   - SMTP variables are optional; without them reminders stay queued in-app.
3. **Frontend on Vercel** — root directory `client`, framework Vite.
   Environment variable:
   - `VITE_API_URL` — the Render backend URL, no trailing slash, no `/api`
     (e.g. `https://staynest-api.onrender.com`)
4. After the first Vercel deploy, set Render's `CLIENT_URL` to the real
   Vercel URL and redeploy the backend, then test demo login end to end.

## Deploy (free tier)
Order important hai: pehle database, phir backend, phir frontend, phir CORS update.

### 1. MongoDB Atlas
- Free cluster banao, database user banao, Network Access me `0.0.0.0/0` allow karo (Render free tier ka IP fixed nahi hota).
- Connection string copy karo: `mongodb+srv://user:password@cluster.../staynest`

### 2. Backend — Render
- Repo connect karo, `render.yaml` blueprint apne aap service bana dega.
- Env vars bharo: `MONGODB_URI` (Atlas string), `CLIENT_URL` (abhi `http://localhost:5173`, frontend ke baad badlenge). JWT secrets Render khud generate karega. `DEMO_SEED=true` demo data ke liye hai.
- Deploy ke baad check karo: `https://staynest-api.onrender.com/api/health`

### 3. Frontend — Vercel
- Repo import karo, Root Directory `client` rakho.
- Env var: `VITE_API_URL=https://staynest-api.onrender.com` (apna Render URL, peeche slash nahi).
- Deploy karo, Vercel URL milega jaise `https://staynest.vercel.app`.

### 4. CORS band karo
- Render par `CLIENT_URL` ko Vercel URL se update karo aur redeploy karo.
- Demo login se test karo: owner@staynest.demo / demo1234

Note: Render free tier par server so jata hai, pehli request me 30-60 second lag sakte hain. Ye normal hai.
