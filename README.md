# Spotter AI

Spotter AI is an automated gym management system. It handles fees, personal training and online clients, and sends reminders on WhatsApp. It's a working demo built on demo data: Spotter Fitness, Brooklyn, on Wed 25 Nov 2026 at 09:00.

## Run it on your computer

You need Node.js 20 or newer.

```bash
cd spotter
npm install
npm run dev        # → http://localhost:3456
```

No database setup is needed. On first start the app creates a local Postgres database in `.data/` using PGlite and fills it with demo data. The first request takes about 20 seconds.

### Demo logins

All demo accounts use the password `demo1234`. The login page also has one-click buttons for each role.

| Role | Email |
|---|---|
| Owner | owner@spotter.demo |
| Trainer | ryan@spotter.demo (also sarah@, ben@) |
| Member (offline, PT) | alex@spotter.demo |
| Online client | emma@spotter.demo |

### Demo controls (owner)

The dark bar at the top of every owner page lets you:
- Move the demo clock forward (+1 hour, +1 day).
- Run the reminder scheduler.
- Reset the demo data.

The **Simulator** page shows every WhatsApp message as members receive it. It also lets you open any member's, client's or trainer's app.

## Deploy to Vercel with Neon

1. **Import the repo** in Vercel (Add New → Project). Framework: Next.js. Root directory: the folder that holds `package.json`.
2. **Add environment variables** (Settings → Environment Variables):
   | Name | Value |
   |---|---|
   | `AUTH_SECRET` | a long random string (signs login sessions) |
   | `CRON_SECRET` | a random string (protects `/api/cron/scheduler`) |
   | `DEMO_MODE` | `true` for the demo (demo clock, simulators), `false` for real use |
   | `MESSAGING_MODE` | `demo` until a WhatsApp provider is connected |

   Never set `ALLOW_DEMO_LOGIN` on a live site: it allows sign-in without a password.
3. **Attach the database:** Storage → Create Database → Neon → connect it to the project. Vercel adds `DATABASE_URL` for you.
4. **Fill the database once** from your computer (copy `DATABASE_URL` from Storage → Neon → .env.local tab):
   ```powershell
   $env:DATABASE_URL="postgresql://..."; npm run db:setup
   ```
   This creates the tables and the demo data. Running it again keeps existing data.
5. **Redeploy** (Deployments → ⋯ → Redeploy) so the app picks up the new variables.

`vercel.json` runs the reminder scheduler once a day, the limit on the Hobby plan. For reminders every 15 minutes, use the Pro plan or an external pinger that calls `/api/cron/scheduler` with `Authorization: Bearer <CRON_SECRET>`.

## Use Neon locally

Put `DATABASE_URL=postgresql://...` in `.env.local` and run `npm run dev`. Without it, the app uses the built-in local database in `.data/`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server on port 3456 |
| `npm run db:setup` | Create tables and demo data in the database at `DATABASE_URL` (one time, for Neon) |
| `npm run build && npm start` | Production build on port 3456 |
| `npm run db:reset` | Delete the local database. It's recreated with fresh demo data on the next start. Stop the server first. |
