# CarePulse HMS

[![CI](https://github.com/CodeWithMunnaX/HMS/actions/workflows/ci.yml/badge.svg)](https://github.com/CodeWithMunnaX/HMS/actions/workflows/ci.yml)

A hospital management system for a small Indian hospital: patients book visits and
see their medicines and bills, doctors work through the day's queue and write
prescriptions, and the front desk handles registration, beds and billing.

**Live demo:** https://hms.codewithmunnax.com (press a "Quick demo" button on the sign-in page; no account needed)

The screens are written for people who are not used to computers: plain words
("My Medicines", "Give bed", "Patient going home"), a numbered "what to do" guide on
every home page, and clear messages when something is missing.

## What each person can do

| Role | Main jobs |
| --- | --- |
| **Patient** | Book a visit (doctor → day → free time → problem), get a token number, cancel a visit, join a video call with the doctor, see and print medicines, see bills and reports, ask the help chat |
| **Doctor** | See today's patients in token order, call the next one, see a patient on video and save consultation notes, write medicines (the visit is then marked done), look at scans and reports |
| **Front desk** | Register patients, book visits for them, make itemised bills and record payments, give beds and free them when a patient goes home |
| **Admin** | Everything the front desk does, plus doctors, revenue and occupancy |

## Architecture

```
React 19 + Vite (Vercel)  ──HTTPS/JSON──►  Express 5 API (Render)  ──►  MongoDB Atlas
   role-based portals                       JWT auth, RBAC, rate limits     Mongoose models
   history-based routing                    helmet, CORS allow-list
                                                    │
                                                    ├─► Socket.IO signaling for video calls
                                                    ├─► Cloudinary (scans, reports)
                                                    └─► Gemini (help chat, scan reading; optional)
```

- `BACKEND/app.js` builds the Express app; `server.js` only connects and listens, so tests
  run the real app in-process.
- `BACKEND/middlewares/access.js` holds the one rule every patient-facing endpoint uses:
  a patient can only read or change records that belong to them.
- The help chat works without any AI key: it answers from the database (doctors, free
  beds, your next visit, your unpaid bills). With `GEMINI_API_KEY` set it answers in the
  user's own language (English, Hindi or Hinglish).

## Engineering decisions worth a look

- **Authorisation, not just authentication.** Every per-record endpoint (patient, history,
  appointment, prescription, bill, file) checks ownership, and list filters such as
  `?patientId=` cannot widen what a patient sees. Public sign-up can only create patients.
- **No double booking.** The API refuses a second booking for the same doctor, day and
  time (HTTP 409), and the booking form reloads the free times when that happens.
- **Honest AI.** If the scan reader has no AI model available it says so (HTTP 503)
  instead of returning a made-up report. It only fetches images from Cloudinary or the
  fixed sample-image hosts, with redirects off, so it cannot be used to reach internal
  addresses (SSRF).
- **Real video consultations.** Each appointment is a private call room for its doctor
  and patient only (checked on the server with the same JWT). Video and audio go
  browser-to-browser over WebRTC using free public STUN servers; the API only passes the
  connection details and in-call chat along, and records nothing. Screen sharing swaps
  the video track without reconnecting. Very strict networks would also need a TURN relay.
- **Privacy on a public demo.** The demo staff passwords are public, so on a hosted demo
  staff cannot see or change people who signed up there; they work with the sample
  patients. A patient sees which beds are free, never who is in the others.
- **Privacy in the chat.** Visitors and patients never get other patients' data in the
  chat's context; staff get hospital-wide data they can already see in the app.
- **Abuse limits.** Rate limits on sign-in, sign-up, chat and scan reading; `helmet`
  headers; production errors never leak stack traces; demo-account passwords cannot be
  changed.

## Tests

| Suite | What it covers | Run |
| --- | --- | --- |
| API (38 tests, `node:test` + supertest + socket.io-client, real MongoDB) | sign-in, role rules, patient data isolation, privacy on a public demo, booking and double booking, cancel rules, prescriptions, bills and payments, beds, chat privacy, scan reader safety, who may join a video call | `cd BACKEND && npm test` |
| Browser (9 tests, Playwright) | a patient books and cancels a visit, a doctor writes medicines that the patient then sees, doctor and patient connect on a video call in two browsers (fake camera), chat and save notes, the front desk makes a bill and takes payment, gives and frees a bed, sign-up, chat | `cd FRONTEND && npm run e2e` |

GitHub Actions runs both suites, the linter and the production build on every pull request.

## Run it locally

Needs Node 20+ and MongoDB (local or Atlas).

```bash
# API: seeds demo data on first start
cd BACKEND
cp .env.example .env        # set MONGODB_URI; the rest is optional locally
npm ci
npm run dev                 # http://localhost:5000/api/health

# Web app
cd ../FRONTEND
npm ci
npm run dev                 # http://localhost:5173
```

On Windows use `copy` instead of `cp`. The first start finds an empty database and fills it with a demo hospital: doctors, patients, visits, medicines, bills and beds. Sign in with one of the demo accounts below.

A database that already has its own data is never wiped or filled. For a real hospital, start with `SEED_DEMO=false` in `.env`, so that no demo accounts with public passwords exist.

Browser tests expect both to be running on a fresh database:

```bash
cd FRONTEND && npx playwright install chromium && npm run e2e
```

### Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@carepulse.com` | `Admin@123` |
| Doctor | `priya.sharma@carepulse.com` | `Doctor@123` |
| Front desk | `reception@carepulse.com` | `Staff@123` |
| Patient | `rahul.verma@example.com` | `Patient@123` |

### Environment variables (BACKEND)

| Name | Needed | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | yes | MongoDB connection string |
| `JWT_SECRET` | in production | Signs sign-in tokens (the server refuses to start without it in production) |
| `CORS_ORIGIN` | recommended | Comma-separated sites allowed to call the API, e.g. `https://hms.codewithmunnax.com` |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | optional | File storage; without them files are kept as data URLs |
| `SEED_DEMO` | optional | `false` keeps an empty database empty (use it for a real hospital) |
| `PUBLIC_DEMO` | optional | `true` hides people who sign up from staff accounts, `false` shows them. Empty: hidden only on a production server that holds the demo hospital |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | optional | AI answers in the help chat and scan reading |

The web app reads `VITE_API_URL` (default `http://localhost:5000/api`).

## API overview

All routes start with `/api`. Send `Authorization: Bearer <token>` for private routes.

| Area | Routes | Who |
| --- | --- | --- |
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `PUT /auth/profile` | public / signed in |
| Doctors | `GET /doctors`, `GET /doctors/:id`, `POST /doctors`, `PUT /doctors/:id` | public read, admin write |
| Patients | `GET /patients`, `GET /patients/:id`, `GET /patients/:id/history`, `POST`, `PUT /patients/:id` | staff; a patient only their own record |
| Appointments | `GET /appointments/slots/:doctorId?date=`, `GET /appointments`, `POST /appointments`, `PUT /appointments/:id` | signed in; patients book for themselves and may only cancel |
| Prescriptions | `GET /prescriptions`, `GET /prescriptions/:id`, `POST /prescriptions`, `POST /prescriptions/:id/dispense` | doctors write; patients read their own |
| Bills | `GET /billing/invoices`, `GET /billing/invoices/:id`, `POST /billing/invoices`, `PUT /billing/invoices/:id/pay`, `GET /billing/stats` | front desk / admin; patients read their own |
| Beds | `GET /beds`, `GET /beds/stats`, `PUT /beds/:id/allocate`, `PUT /beds/:id/discharge` | staff and doctors; patients see only which beds are free |
| Files | `POST /upload`, `GET /upload/files`, `DELETE /upload/files/:id` | signed in; patients only their own |
| Help chat | `POST /chatbot/query` | public, richer when signed in |
| Scan reader | `POST /ai/analyze-scan` | doctors and staff |
| Video calls | Socket.IO at `/socket.io`: `join`, `signal`, `chat`, `leave` | the appointment's doctor and patient |

## Project layout

```
BACKEND/
  app.js, server.js       Express app and process entry
  config/                 database, JWT, Cloudinary
  controllers/ routes/    one pair per area (auth, appointments, billing, ...)
  middlewares/            protect/authorize, patient ownership, optional auth, errors
  lib/gemini.js           small Gemini client (key sent in a header, never in the URL)
  models/ seeders/        Mongoose schemas and demo data
  tests/                  API tests
FRONTEND/
  src/pages/              role portals and shared pages
  src/components/         UI pieces (guide, modals, chat, scan reader, ...)
  e2e/                    Playwright browser tests
```

## License

ISC
