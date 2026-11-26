import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { sql } from "drizzle-orm";
import * as schema from "../src/db/schema";
import { seed } from "../src/db/seed";

(async () => {
  const db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: "src/db/migrations" });
  const t = Date.now();
  await seed(db as never);
  console.log("seeded in", Date.now() - t, "ms");
  const q = async (s: string) => (await db.execute(sql.raw(s))).rows;
  console.log(await q(`select type, count(*) from members group by type`));
  console.log(await q(`select status, count(*), sum(amount) from payments where status<>'paid' group by status`));
  console.log(await q(`select sum(amount) collected_nov from payments where status='paid' and paid_at >= '2026-11-01T00:00:00+05:00'`));
  console.log(await q(`select max(invoice_no), min(invoice_no), count(*) from invoices`));
  console.log(await q(`select type, channel, status, count(*) from notifications group by 1,2,3 order by 1`));
  console.log(await q(`select u.name, to_char(s.scheduled_at at time zone 'Asia/Karachi','HH24:MI') t, s.status from pt_sessions s join pt_schedules p on p.id=s.schedule_id join members m on m.id=p.member_id join users u on u.id=m.user_id where (s.scheduled_at at time zone 'Asia/Karachi')::date='2026-11-25' order by 2`));
})().catch((e) => { console.error(e); process.exit(1); });
