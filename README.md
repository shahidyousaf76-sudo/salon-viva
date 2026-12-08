# Salon Viva

Booking site for Salon Viva.

- `backend/`: API (Node, TypeScript, Prisma, PostgreSQL). See `backend/README.md`.
- `frontend/`: website (Vite). See `frontend/README.md`.

## Run locally

```sh
cd backend && docker compose up -d db && npm install && npm run dev   # http://localhost:4000
cd frontend && npm install && npm run dev                              # http://localhost:3000
```

Copy `backend/.env.example` to `backend/.env` and fill it in first.
