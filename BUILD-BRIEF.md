# Build brief for Spotter AI: real app, shared by all builders

The repo is at `c:\Users\DELL\Downloads\Gym Ai System\spotter`. It uses Next.js 15.5 (App Router, React 19, TypeScript), Drizzle ORM and Postgres. Locally the database is PGlite; on Vercel it is Neon.

**Product spec:** `../PLAN.md`, `../BRAND.md` and the source doc. **Visual reference:** the HTML mockups in `../designs/*.html`. Match them closely, but use real data from the database instead of the mockup's hard-coded data.

## Foundation (already built; read it and do not rewrite it)

### Database
- `src/db/schema.ts` defines all the tables.
- `src/db/index.ts` exports `getDb()`, which always awaits it.
- `src/db/seed.ts` holds the demo data. Read it to learn the people and scenarios.

### Shared helpers
- `src/lib/dates.ts`:
  - The gym runs on New York time.
  - Days are `'YYYY-MM-DD'` strings.
  - Main helpers: `dayOf`, `timeOf`, `at`, `addDays`, `addMonths`, `diffDays`, `weekday`, `mondayOf`.
  - Formatting: `fmtDay` "1 Dec", `fmtDayLong`, `fmtDayWeek`, `fmtTime` "7:00 pm", `fmtMoney` "$60", `fmtClock`.
- `src/lib/clock.ts` has the demo clock. **Never use `new Date()` for business logic.** Use `await getNow(db)` or `await getToday(db)`.
- `src/lib/fees.ts`:
  - `markPaid(db, paymentId, {method, byUserId, now})` creates the invoice, sends it on WhatsApp and opens the next period.
  - `openPayment(db, memberId)`
  - `refreshFeeStatuses`
- `src/lib/notify.ts`:
  - `queueMessage`, `sendNow` and `deliverDue`.
  - **Dedupe key formats are documented at the top of the file.**
- `src/lib/messages.ts` holds the WhatsApp message templates in the brand voice.

### Auth and roles
- `src/lib/auth.ts` and `src/lib/session.ts`: `requireRole("owner")` goes at the top of owner pages and owner server actions.
- `src/lib/acting.ts`: in `/trainer`, `/member` and `/client`, ALWAYS use `getActing(db, role)` to get the user whose app is shown. The owner can preview these apps ("View as"). This applies to pages **and** server actions.

### Layouts and components
- **Owner layout:** `src/app/owner/layout.tsx` provides the sidebar, `OwnerNav` and the `DemoBar`. Owner pages render only their content: start with `<div className="pagehead">…</div>`, then panels.
- **Mobile layouts:** `src/app/{trainer,member,client}/layout.tsx` wrap pages in `MobileShell` (the dark `.m-app` and the bottom tab bar). Pages render a `.m-top` header plus a `.m-body` column of `.m-card`s.
- **Components:**
  - `src/components/Toast.tsx`: `useToast()` returns a function; call it with a message string to show a toast.
  - `src/components/Logo.tsx`: `LogoMark`, `Wordmark` and `initials()`.

### Styles
- `src/app/globals.css` holds the tokens and shared classes. Use these classes:
  - Buttons: `.btn .btn-p .btn-s .btn-ink .btn-sm`
  - Badges: `.badge .b-paid .b-pend .b-over .b-info .b-muted`
  - Owner layout: `.panel .panel-h .panel-b .kpis .kpi .grid12 .c8 …`, `.tbl`, `.tabs`, `.chips/.chip`, `.drawer`, `.field .input .select .textarea .form-grid`
  - Mobile: `.m-card .m-row .m-big .bar`, `.sheet`
  - Utilities: `.label .muted .num`
- **Do not edit globals.css.** Put page-specific CSS in a `*.module.css` next to your page.

## Rules
- **Next 15:** `params` and `searchParams` are Promises (`const { id } = await params`). Pages are async server components, and mutations are server actions (`"use server"`) in an `actions.ts` next to the page. Client components get `"use client"` and stay small.
- **Revalidation:** after a mutation, call `revalidatePath(...)`. To refresh everything, use `revalidatePath("/", "layout")`.
- **Database access:**
  - Use the Drizzle query builder or `db.query.*`.
  - **Do not use `db.transaction`**: Neon HTTP doesn't support it.
  - Avoid `db.execute` with raw SQL, because its result shape differs between drivers.
  - Aggregate with `sql<number>\`count(*)::int\``.
- **Icons:** use `lucide-react` (pinned to 0.460.0).
- **Money:** amounts are integers in PKR. Format them with `fmtMoney`.
- **Copy:** plain, friendly English in the brand voice (see `BRAND.md`), with no lorem ipsum.
- **Empty states:** every list needs a designed empty state.
- **Accessibility:** forms have labels, buttons say what they do, and focus is visible.
- **File ownership:** ONLY create or edit files inside the folders you were assigned. Treat foundation files as read-only. If you truly need a foundation change, don't make it; describe it in your final report.

## Testing (required before you finish)
- **Dev server:** one is already running at http://localhost:3456 with hot reload. **Do not start another one, and do not stop it.**
- **Log in with curl:**
  ```
  C=$(curl -s "http://localhost:3456/api/dev-login?email=owner@spotter.demo")
  curl -s -H "cookie: $C" http://localhost:3456/owner/...
  ```
  Each page should return 200, and its HTML should contain your real data.
- **Demo users:**
  - owner@spotter.demo
  - ryan@spotter.demo, sarah@spotter.demo, ben@spotter.demo (trainers)
  - alex@spotter.demo (member)
  - emma@spotter.demo (client)
  - Other members are `first.last@spotter.demo`.
- **Server log:** `/tmp/dev.log`. Check it for errors after hitting your pages.
- **Type check:** run `npx tsc --noEmit -p .` and fix every error in your files. Also run `npx eslint <your folders>`.
- **Server actions:** you can't easily call them with curl. Make sure they type-check, and where practical test their logic with a small `npx tsx` script against an in-memory PGlite. See `scripts/check-seed.ts` for the pattern. Put such scripts in `scripts/` with your area's name as a prefix.
- **Don't:** run `next build`, reset the shared database, or move the demo clock. Other builders are testing against the same server at the same time. The engine builder is the only exception, as noted in its own task.

## Final report
List the files you created, what works and what you tested (with results), plus anything left undone or any foundation change you need.
