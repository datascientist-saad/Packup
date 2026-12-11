# PackUp

B2B packaging marketplace for Qatar. NestJS API, Next.js storefront, and **Supabase Postgres** (no local database).

Project: `https://mxhjhqabomibtztchzmu.supabase.co`

## Setup

1. Copy `backend/.env.example` → `backend/.env` and set:
   - `DATABASE_URL` — Supabase **Database** connection URI (Settings → Database)
   - `SUPABASE_URL` / `SUPABASE_ANON_KEY` — Settings → API
2. Copy `web/.env.example` → `web/.env.local` with the same Supabase URL/key and `NEXT_PUBLIC_API_ORIGIN=http://localhost:3000`

```bash
cd backend
npm install
npx prisma migrate deploy
npm run seed
npm run dev
```

```bash
cd web
npm install
npm run dev
```

Open http://localhost:3001. API docs: http://localhost:3000/docs.

## Google sign-in

In Supabase → Authentication → Providers → Google, add your Google Client ID/Secret.

Redirect URLs:

- http://localhost:3001/en/auth/callback
- http://localhost:3001/ar/auth/callback

Authorized redirect in Google Cloud:

- `https://mxhjhqabomibtztchzmu.supabase.co/auth/v1/callback`

## Demo accounts

Password for every demo account: `Packup123!`

- buyer@packup.qa
- factory@packup.qa
- desert@packup.qa
- admin@packup.qa
- overdue@packup.qa
