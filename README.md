# StayNest — PG / Hostel Management System

A multi-property PG/hostel management app for owners, managers and tenants.

**Live demo:** https://staynest-pg-ten.vercel.app

I built this after seeing how PG owners in Pune still track rent, beds and
complaints in notebooks and WhatsApp chats. The hard part is not CRUD — it is
the rent maths: pro-rata rent for mid-month joining, grace period, late fee,
partial payments and last month's balance carrying into the next bill.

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


Note: the backend runs on Render's free tier, so the first request after
some idle time can take 30–60 seconds while the server wakes up.

## Key decisions

- **Bed-level allocation, not room-level.** A 3-sharing room has 3 beds with
  separate status and rent, so occupancy and vacant-bed counts stay accurate.
- **Atomic bed claim.** Allocating a tenant only succeeds if the bed is still
  vacant at write time, which prevents double allocation.
- **Billing rules live in one pure module** (`server/src/utils/billing.ts`)
  with integration tests, because rent calculation mistakes cost real money.
- **Permissions are checked on the backend.** Hiding a button in the UI is
  not security; managers cannot delete payments and tenants only ever see
  their own data.
- **Refresh tokens are stored hashed and rotated** on every use.

## Known limitations

- Reminder emails need SMTP credentials; without them reminders stay queued
  in the app instead of pretending to be sent.
- Online rent payment (Razorpay) and WhatsApp reminders are planned next.
- No file upload for tenant ID proof yet.
