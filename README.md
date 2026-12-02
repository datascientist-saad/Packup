# PackUp

B2B packaging marketplace for Qatar. NestJS API on port 3000, Next.js storefront on port 3001, PostgreSQL 16.

```bash
cd backend
npm install
npm run db:start
```

In a second terminal:

```bash
cd backend
npx prisma migrate deploy
npm run seed
npm run dev
```

In a third:

```bash
cd web
npm install
npm run dev
```

Open http://localhost:3001. API docs: http://localhost:3000/docs.

New accounts sign up with email or Google, then a short setup: buyers enter a company name, factories enter a factory name and can list a first product. Demo accounts skip that setup.

Google sign-in uses your existing Supabase project. In the Supabase dashboard, enable the Google provider and add these redirect URLs:

- http://localhost:3001/en/auth/callback
- http://localhost:3001/ar/auth/callback

Put the project URL and anon key in `web/.env.local` as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and the same values in `backend/.env` as `SUPABASE_URL` and `SUPABASE_ANON_KEY`.

Demo password for every account is `Packup123!`

- buyer@packup.qa
- factory@packup.qa
- desert@packup.qa
- admin@packup.qa
- overdue@packup.qa
