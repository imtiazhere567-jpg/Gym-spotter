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

## Use Neon (Vercel Postgres)

1. In Vercel, go to your project, then **Storage**, then **Create** and choose **Neon**. Copy the `DATABASE_URL`.
2. Put it in `spotter/.env.local`:
   ```
   DATABASE_URL=postgres://...neon.tech/neondb?sslmode=require
   AUTH_SECRET=<a long random string>
   CRON_SECRET=<a random string>
   ```
3. Run `npm run dev` again. The app runs its migrations on Neon and fills in the demo data the first time.

## Deploy to Vercel

Push the `spotter` folder to GitHub and import it in Vercel (the root directory is `spotter`). Then:
- Connect Neon through Storage.
- Add `AUTH_SECRET` and `CRON_SECRET`.

`vercel.json` runs the scheduler once a day, which is the limit on the Hobby plan. For reminders every 15 minutes, you need the Pro plan or an external pinger that calls `/api/cron/scheduler` with `Authorization: Bearer <CRON_SECRET>`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server on port 3456 |
| `npm run build && npm start` | Production build on port 3456 |
| `npm run db:reset` | Delete the local database. It's recreated with fresh demo data on the next start. Stop the server first. |
