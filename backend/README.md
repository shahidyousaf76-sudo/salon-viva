# Salon Viva API

Node.js + TypeScript backend for Salon Viva's booking website, customer app and staff dashboard.

- **Express 5** REST API, **PostgreSQL** with **Prisma**
- Free-time calculation per stylist (opening hours, working hours, time off, 10-minute buffer, 2-hour notice)
- Double-booking protection: each booking locks the stylist row in a transaction before checking for clashes
- Staff login with JWT; stylists see only their own calendar, the owner sees everything
- SMS (Twilio) and email (SMTP) confirmations, changes, cancellations and 24-hour reminders. Without keys they print to the console.
- GDPR: privacy consent stored per client, and client data can be erased

## Run it on your computer

You need Node.js 20 or newer and Docker (for the database).

```bash
npm install
cp .env.example .env          # then edit JWT_SECRET and ADMIN_PASSWORD
docker compose up -d db       # starts PostgreSQL
npx prisma migrate dev --name init
npm run db:seed               # services, stylists, opening hours, owner login
npm run dev                   # http://localhost:4000
```

Check it works: open http://localhost:4000/api/services

Run the tests: `npm test`

## Project layout

```
prisma/schema.prisma        database tables
prisma/seed.ts              starting data
src/server.ts               starts the API and the reminder job
src/app.ts                  Express setup, security, rate limits
src/config.ts               reads and checks .env
src/routes/public.ts        booking website and app
src/routes/auth.ts          staff login
src/routes/admin.ts         staff dashboard
src/services/               availability, bookings, SMS/email
src/lib/                    time zones, slot logic, phone numbers
src/jobs/reminders.ts       24-hour reminders
tests/                      unit tests
```

## API

All dates are `YYYY-MM-DD` and times `HH:MM` in the salon's time zone (Europe/Copenhagen). Prices are whole kroner.
Errors always look like `{ "error": { "code": "slot_taken", "message": "…" } }`.

### Public (no login)

| Method | Path | What it does |
|---|---|---|
| GET | `/api/salon` | Name, address, opening hours, cancellation rule |
| GET | `/api/services` | Price list grouped by category |
| GET | `/api/stylists?serviceIds=a,b` | Stylists, optionally only those offering all the services |
| GET | `/api/availability?serviceIds=a,b&stylistId=any&date=2026-11-12` | Free times that day |
| GET | `/api/availability/days?serviceIds=a&from=2026-11-10&days=14` | How many free times each day |
| GET | `/api/account/options` | Which sign-in methods are on |
| POST | `/api/account/code` `{ email }` | Email a 6-digit code → `{ challengeId }` |
| POST | `/api/account/whatsapp-code` `{ phone }` | Send a 6-digit code by WhatsApp → `{ challengeId }` |
| POST | `/api/account/resend` `{ challengeId }` | Send a new code |
| POST | `/api/account/verify` `{ challengeId, code }` | → `{ token, account }` |
| GET | `/api/account/me` | Signed-in customer |
| GET | `/api/account/bookings` | Their upcoming bookings |
| GET | `/api/account/oauth/google`, `/facebook` | Sign in there, then the same email code |
| POST | `/api/bookings` | Book (body below). Header `Authorization: Bearer <customer token>` |
| GET | `/api/bookings/:token` | View a booking from the SMS/email link |
| PATCH | `/api/bookings/:token` | Move it `{ "date", "time" }` (until 24 h before) |
| DELETE | `/api/bookings/:token` | Cancel it (late cancellations are flagged) |
| POST | `/api/bookings/:token/checkout` | Open the Stripe payment page → `{ url }` |
| POST | `/api/bookings/:token/payment` | Check with Stripe whether it is paid |
| POST | `/api/stripe/webhook` | Events from Stripe (signed) |

```json
POST /api/bookings
{
  "serviceIds": ["<service id>"],
  "stylistId": "any",
  "date": "2026-11-12",
  "time": "14:00",
  "client": { "name": "Anna Jensen", "phone": "20 12 34 56", "email": "anna@example.com" },
  "notes": "Shoulder length, want it shorter",
  "paymentMethod": "IN_SHOP",
  "privacyConsent": true
}
```

### Staff (header `Authorization: Bearer <token>`)

| Method | Path | Who |
|---|---|---|
| POST | `/api/auth/login` `{ email, password }` → token | everyone |
| GET | `/api/auth/me`, POST `/api/auth/change-password` | everyone |
| GET | `/api/admin/calendar?date=` | day view: stylists, bookings, time off, totals |
| GET/POST | `/api/admin/bookings` | list (`from`, `to`, `stylistId`, `status`) / phone & walk-in booking |
| GET/PATCH | `/api/admin/bookings/:id` | view / change status, move, notes |
| GET/POST/DELETE | `/api/admin/time-off` | block time (one day, or several with `endDate`) |
| GET/PATCH | `/api/admin/clients`, `/api/admin/clients/:id` | search, history, notes |
| DELETE | `/api/admin/clients/:id` | owner: erase personal data (GDPR) |
| GET/POST/PATCH/DELETE | `/api/admin/services`, `/api/admin/categories` | owner: price list |
| GET/POST/PATCH | `/api/admin/stylists` | owner: team |
| PUT | `/api/admin/stylists/:id/working-hours`, `/services` | owner: weekly hours, what they offer |
| POST | `/api/admin/stylists/:id/login` | owner: give a stylist their own login |
| GET | `/api/admin/stats?from=&to=` | owner: revenue, no-shows, top services |
| GET/PUT | `/api/admin/settings`, PUT `/api/admin/opening-hours` | owner: booking rules and hours |

Stylists who log in see and change only their own appointments and time off.

## Going live

1. Create a PostgreSQL database (Neon, Supabase or Railway) and set `DATABASE_URL`.
2. Deploy this folder to Render, Railway or Fly.io. The Dockerfile runs migrations on start.
3. Set a long random `JWT_SECRET`, a strong `ADMIN_PASSWORD`, and `FRONTEND_URLS` to your real website and dashboard addresses.
4. Add `SMTP_URL` for email and the `TWILIO_*` keys for SMS.
5. Set `SMTP_URL` (customers can't sign in without it), `PUBLIC_API_URL`, and optionally the Google and Facebook keys.
6. For online payment, set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`, and add a Stripe webhook for `/api/stripe/webhook`. Refunds are made in the Stripe dashboard.
7. Run `npm run db:seed` once against the live database, then log in and change the owner password.
8. Point the website, app and dashboard at the API address instead of their demo data.

Lunch breaks are added as time off (`POST /api/admin/time-off`), or shorten a stylist's working hours.
