/* Demo data. Deterministic, built around the demo "today": Wed 25 Nov 2026, 9:00 AM New York.
   seedIfEmpty() runs automatically on first start; resetDemo() wipes and re-seeds (owner "Reset demo data"). */
import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import type { DB } from "./index";
import * as s from "./schema";
import { DEMO_START_ISO, addDays, addMonths, at, weekday, diffDays, dayOf as dayOfMoment } from "../lib/dates";
import { links, msg } from "../lib/messages";

const TODAY = "2026-11-25";
const NOW = new Date(DEMO_START_ISO);

type PkgKey = "monthly" | "quarterly" | "yearly" | "online";
type TrainerKey = "ryan" | "sarah" | "ben";
type Spec = {
  name: string;
  email?: string;
  type: "offline" | "online";
  pkg: PkgKey;
  join: string;
  unpaidFrom?: string; // first unpaid due date (due today / overdue scenarios)
  coach?: TrainerKey;
  pt?: { trainer: TrainerKey; days: number[]; time: string; focus: string };
  goal?: string;
  failWhatsapp?: boolean;
};

const MWF = [1, 3, 5];
const TTS = [2, 4, 6];

const SPECS: Spec[] = [
  // --- Offline, named in the brief ---
  { name: "Alex Turner", email: "alex@spotter.demo", type: "offline", pkg: "monthly", join: "2026-03-01", goal: "Lean muscle", pt: { trainer: "ryan", days: MWF, time: "19:00", focus: "Chest" } },
  { name: "Kevin Brooks", type: "offline", pkg: "monthly", join: "2026-01-12", unpaidFrom: "2026-11-12" },
  { name: "Frank Miller", type: "offline", pkg: "monthly", join: "2026-04-18", unpaidFrom: "2026-11-18" },
  { name: "Amelia Clarke", type: "offline", pkg: "quarterly", join: "2026-02-20", unpaidFrom: "2026-11-20" },
  { name: "Henry Walsh", type: "offline", pkg: "monthly", join: "2026-09-22", unpaidFrom: "2026-11-22", failWhatsapp: true },
  { name: "Blake Adams", type: "offline", pkg: "monthly", join: "2026-02-25", unpaidFrom: TODAY },
  { name: "Mia Thompson", type: "offline", pkg: "monthly", join: "2026-05-25", unpaidFrom: TODAY },
  { name: "Oliver Ford", type: "offline", pkg: "monthly", join: "2026-07-25", unpaidFrom: TODAY, goal: "Strength", pt: { trainer: "ryan", days: TTS, time: "18:00", focus: "Strength" } },
  { name: "Fiona Hayes", type: "offline", pkg: "quarterly", join: "2026-05-28" },
  { name: "Daniel Reed", type: "offline", pkg: "yearly", join: "2025-12-02" },
  { name: "Harry James", type: "offline", pkg: "quarterly", join: "2026-11-04" },
  { name: "Lucas Reid", type: "offline", pkg: "monthly", join: "2026-11-19", goal: "Build muscle", pt: { trainer: "ryan", days: TTS, time: "07:00", focus: "Full body" } },
  { name: "Sam Mills", type: "offline", pkg: "monthly", join: "2026-06-08", goal: "Leg strength", pt: { trainer: "sarah", days: MWF, time: "06:00", focus: "Legs" } },
  { name: "Nora Hughes", type: "offline", pkg: "monthly", join: "2026-08-03", goal: "Mobility", pt: { trainer: "sarah", days: MWF, time: "07:30", focus: "Mobility" } },
  { name: "Isaac Price", type: "offline", pkg: "quarterly", join: "2026-09-10", goal: "Back health", pt: { trainer: "ben", days: MWF, time: "17:00", focus: "Back" } },
  { name: "Ruby Nolan", type: "offline", pkg: "monthly", join: "2026-04-14", goal: "Fat loss", pt: { trainer: "ryan", days: MWF, time: "20:00", focus: "Cardio" } },
  { name: "Jack Archer", type: "offline", pkg: "monthly", join: "2026-03-16", goal: "Conditioning", pt: { trainer: "ben", days: TTS, time: "18:30", focus: "Conditioning" } },
  // --- Offline, others ---
  { name: "Adam Nash", type: "offline", pkg: "monthly", join: "2025-12-05" },
  { name: "Zoe Harper", type: "offline", pkg: "monthly", join: "2026-01-09" },
  { name: "William Abbott", type: "offline", pkg: "yearly", join: "2026-02-14" },
  { name: "Sophie Reynolds", type: "offline", pkg: "monthly", join: "2026-03-21" },
  { name: "Aiden King", type: "offline", pkg: "quarterly", join: "2026-04-06" },
  { name: "Maya Austin", type: "offline", pkg: "monthly", join: "2026-05-11" },
  { name: "Sean Lewis", type: "offline", pkg: "monthly", join: "2026-06-17" },
  { name: "Isla Jenkins", type: "offline", pkg: "monthly", join: "2026-07-02" },
  { name: "Noah Sullivan", type: "offline", pkg: "quarterly", join: "2026-08-13" },
  { name: "Ava Sanders", type: "offline", pkg: "monthly", join: "2026-09-04" },
  { name: "Tyler Moore", type: "offline", pkg: "monthly", join: "2026-10-07" },
  // --- Online ---
  { name: "Emma Wilson", email: "emma@spotter.demo", type: "online", pkg: "online", join: "2026-06-25", unpaidFrom: TODAY, coach: "sarah", goal: "Fat loss" },
  { name: "Sophia Ingram", type: "online", pkg: "online", join: "2026-07-15", unpaidFrom: "2026-11-15", coach: "sarah", goal: "Toning" },
  { name: "Zara Allen", type: "online", pkg: "online", join: "2026-08-23", unpaidFrom: "2026-11-23", coach: "ryan", goal: "Fat loss" },
  { name: "Megan Ashford", type: "online", pkg: "online", join: "2026-11-11", coach: "ryan", goal: "Get fit" },
  { name: "Aaron Young", type: "online", pkg: "online", join: "2026-01-19", coach: "ben", goal: "Conditioning" },
  { name: "Lily Norton", type: "online", pkg: "online", join: "2026-02-03", coach: "sarah", goal: "Fat loss" },
  { name: "Finn Russell", type: "online", pkg: "online", join: "2026-04-22", coach: "ben", goal: "Strength" },
  { name: "Chloe Shaw", type: "online", pkg: "online", join: "2026-05-06", coach: "sarah", goal: "Toning" },
  { name: "Owen Harris", type: "online", pkg: "online", join: "2026-06-12", coach: "ben", goal: "Muscle gain" },
  { name: "Grace Bennett", type: "online", pkg: "online", join: "2026-08-08", coach: "sarah", goal: "Fat loss" },
  { name: "Leo Grant", type: "online", pkg: "online", join: "2026-09-18", coach: "ben", goal: "Get fit" },
  { name: "Hannah Martin", type: "online", pkg: "online", join: "2026-10-01", coach: "sarah", goal: "Toning" },
];

const VIDEOS: { cat: string; title: string; sec: number; level: "beginner" | "intermediate" | "advanced" }[] = [
  { cat: "Chest day", title: "Barbell bench press: form basics", sec: 492, level: "intermediate" },
  { cat: "Chest day", title: "Push-up progressions", sec: 375, level: "beginner" },
  { cat: "Chest day", title: "Incline dumbbell press", sec: 410, level: "intermediate" },
  { cat: "Leg day", title: "Goblet squat for beginners", sec: 340, level: "beginner" },
  { cat: "Leg day", title: "Romanian deadlift: hinge pattern", sec: 455, level: "intermediate" },
  { cat: "Leg day", title: "Walking lunges", sec: 300, level: "beginner" },
  { cat: "Leg day", title: "Tempo split squats", sec: 520, level: "advanced" },
  { cat: "Cardio", title: "20-min fat-burn HIIT", sec: 1205, level: "intermediate" },
  { cat: "Cardio", title: "Low-impact cardio at home", sec: 900, level: "beginner" },
  { cat: "Cardio", title: "Jump rope basics", sec: 480, level: "beginner" },
  { cat: "Beginner", title: "Hip mobility flow", sec: 750, level: "beginner" },
  { cat: "Beginner", title: "Full-body starter workout", sec: 1100, level: "beginner" },
  { cat: "Beginner", title: "Plank and core basics", sec: 420, level: "beginner" },
  { cat: "Advanced", title: "Advanced push-pull supersets", sec: 960, level: "advanced" },
  { cat: "Advanced", title: "Kettlebell complex", sec: 840, level: "advanced" },
  { cat: "Advanced", title: "Pull-up strength ladder", sec: 600, level: "advanced" },
];

const slug = (name: string) => name.toLowerCase().replace(/[^a-z ]/g, "").replace(/ +/g, ".");

export async function seedIfEmpty(db: DB): Promise<void> {
  const existing = await db.select({ id: s.gyms.id }).from(s.gyms).limit(1);
  if (existing.length === 0) await seed(db);
}

export async function resetDemo(db: DB): Promise<void> {
  await db.execute(sql`TRUNCATE notifications, progress_entries, workout_items, workout_plans, video_assignments, videos,
    video_categories, diet_meals, diet_plans, pt_sessions, pt_schedules, invoices, payments, members, trainers, packages,
    gyms, users, settings RESTART IDENTITY CASCADE`);
  await seed(db);
}

export async function seed(db: DB): Promise<void> {
  const hash = bcrypt.hashSync("demo1234", 8);
  let phoneN = 7185550100;
  const phone = () => `+1${phoneN++}`;

  await db.insert(s.settings).values({ key: "demo_now", value: { iso: NOW.toISOString() } });
  const [gym] = await db.insert(s.gyms).values({ name: "Spotter Fitness", address: "Atlantic Ave, Brooklyn, NY", timezone: "America/New_York", currency: "USD" }).returning();

  const pk = await db.insert(s.packages).values([
    { name: "Monthly", duration: "monthly", months: 1, price: 60 },
    { name: "Quarterly", duration: "quarterly", months: 3, price: 165 },
    { name: "Yearly", duration: "yearly", months: 12, price: 600 },
    { name: "Online Monthly", duration: "monthly", months: 1, price: 45, isOnline: true },
  ]).returning();
  const pkgBy: Record<PkgKey, (typeof pk)[number]> = { monthly: pk[0], quarterly: pk[1], yearly: pk[2], online: pk[3] };

  // Owner + trainers
  const [owner] = await db.insert(s.users).values({ name: "Gym Owner", email: "owner@spotter.demo", passwordHash: hash, role: "owner", phone: phone() }).returning();
  const trainerDefs: { key: TrainerKey; name: string; specialty: string; bio: string }[] = [
    { key: "ryan", name: "Ryan Cooper", specialty: "Strength & PT", bio: "Head coach. 8 years of strength training and body recomposition." },
    { key: "sarah", name: "Sarah Mitchell", specialty: "Mobility & legs", bio: "Mobility, lower body and women's fitness. Runs most online clients." },
    { key: "ben", name: "Ben Carter", specialty: "Back & conditioning", bio: "Rehab-minded coach for back health and conditioning." },
  ];
  const trainerBy = {} as Record<TrainerKey, { id: number; userId: number; name: string }>;
  for (const t of trainerDefs) {
    const [u] = await db.insert(s.users).values({ name: t.name, email: `${t.name.split(" ")[0].toLowerCase()}@spotter.demo`, passwordHash: hash, role: "trainer", phone: phone() }).returning();
    const [tr] = await db.insert(s.trainers).values({ userId: u.id, specialty: t.specialty, bio: t.bio }).returning();
    trainerBy[t.key] = { id: tr.id, userId: u.id, name: t.name };
  }

  // Members + payment history
  type PaidRow = { paymentId: number; paidAt: Date };
  const paid: PaidRow[] = [];
  const memberBy: Record<string, { id: number; userId: number; spec: Spec; openPaymentId: number; openDue: string }> = {};
  let idx = 0;

  for (const sp of SPECS) {
    idx++;
    const pkg = pkgBy[sp.pkg];
    const [u] = await db.insert(s.users).values({
      name: sp.name,
      email: sp.email ?? `${slug(sp.name)}@spotter.demo`,
      passwordHash: hash,
      role: sp.type === "online" ? "client" : "member",
      phone: phone(),
    }).returning();

    // Due dates: join + k*months. Paid up to (not incl.) unpaidFrom, or everything due on/before today.
    const dues: string[] = [];
    for (let k = 0; ; k++) {
      const d = addMonths(sp.join, k * pkg.months);
      dues.push(d);
      if (sp.unpaidFrom ? d >= sp.unpaidFrom : d > TODAY) break;
    }
    const openDue = dues[dues.length - 1];

    const trainerKey = sp.pt?.trainer ?? sp.coach;
    const [m] = await db.insert(s.members).values({
      userId: u.id,
      gymId: gym.id,
      type: sp.type,
      joiningDate: sp.join,
      packageId: pkg.id,
      feeAmount: pkg.price,
      nextDueDate: openDue,
      hasPt: !!sp.pt,
      trainerId: trainerKey ? trainerBy[trainerKey].id : null,
      goal: sp.goal ?? null,
    }).returning();

    for (let i = 0; i < dues.length; i++) {
      const due = dues[i];
      const isOpen = i === dues.length - 1;
      const periodEnd = addDays(addMonths(due, pkg.months), -1);
      if (isOpen) {
        const [p] = await db.insert(s.payments).values({
          memberId: m.id, amount: pkg.price, periodStart: due, periodEnd, dueDate: due,
          status: due < TODAY ? "overdue" : "pending",
        }).returning();
        memberBy[sp.name] = { id: m.id, userId: u.id, spec: sp, openPaymentId: p.id, openDue: due };
      } else {
        const late = (idx + i) % 4 === 0 ? 2 : 0;
        let paidAt = at(addDays(due, late), `${String(10 + ((idx + i) % 9)).padStart(2, "0")}:15`);
        if (paidAt > NOW) paidAt = new Date(NOW.getTime() - 60 * 60 * 1000);
        const method = (idx + i) % 10 < 7 ? "cash" : (idx + i) % 10 < 9 ? "online" : "bank";
        const [p] = await db.insert(s.payments).values({
          memberId: m.id, amount: pkg.price, periodStart: due, periodEnd, dueDate: due,
          status: "paid", paidAt, method, markedByUserId: method === "online" ? null : owner.id,
        }).returning();
        paid.push({ paymentId: p.id, paidAt });
      }
    }
  }

  // Invoices, numbered per year in payment order, so the latest 2026 invoice is INV-2026-0412.
  paid.sort((a, b) => a.paidAt.getTime() - b.paidAt.getTime());
  const invoiceByPayment = new Map<number, { id: number; no: string }>();
  const byYear = new Map<number, PaidRow[]>();
  for (const p of paid) {
    const y = Number(dayOfMoment(p.paidAt).slice(0, 4));
    byYear.set(y, [...(byYear.get(y) ?? []), p]);
  }
  const invRows: { paymentId: number; invoiceNo: string; issuedAt: Date }[] = [];
  for (const [y, list] of byYear) {
    const last = y === 2026 ? 412 : 398;
    list.forEach((p, i) => invRows.push({ paymentId: p.paymentId, invoiceNo: `INV-${y}-${String(last - list.length + 1 + i).padStart(4, "0")}`, issuedAt: p.paidAt }));
  }
  for (let i = 0; i < invRows.length; i += 100) {
    const out = await db.insert(s.invoices).values(invRows.slice(i, i + 100)).returning();
    for (const o of out) invoiceByPayment.set(o.paymentId, { id: o.id, no: o.invoiceNo });
  }

  // PT schedules + sessions (4 weeks back, 2 weeks ahead)
  const sessionsToday: { id: number; time: string; member: string; trainer: TrainerKey; focus: string; memberUserId: number; done: boolean }[] = [];
  for (const sp of SPECS) {
    if (!sp.pt) continue;
    const mb = memberBy[sp.name];
    const [sch] = await db.insert(s.ptSchedules).values({
      memberId: mb.id, trainerId: trainerBy[sp.pt.trainer].id, days: sp.pt.days, startTime: sp.pt.time, durationMin: 60, focus: sp.pt.focus,
    }).returning();
    const rows: (typeof s.ptSessions.$inferInsert)[] = [];
    for (let d = addDays(TODAY, -28); d <= addDays(TODAY, 14); d = addDays(d, 1)) {
      if (!sp.pt.days.includes(weekday(d))) continue;
      const when = at(d, sp.pt.time);
      const ended = when.getTime() + 60 * 60 * 1000 <= NOW.getTime();
      const missed = ended && ((sp.name === "Alex Turner" && d === "2026-11-18") || (sp.name !== "Alex Turner" && d !== TODAY && (diffDays("2026-01-01", d) + sp.name.length) % 11 === 0));
      rows.push({ scheduleId: sch.id, scheduledAt: when, status: ended ? (missed ? "missed" : "done") : "scheduled", focus: sp.pt.focus });
    }
    const out = await db.insert(s.ptSessions).values(rows).returning();
    for (const o of out) {
      if (o.scheduledAt.getTime() >= at(TODAY).getTime() && o.scheduledAt.getTime() < at(addDays(TODAY, 1)).getTime()) {
        sessionsToday.push({ id: o.id, time: sp.pt.time, member: sp.name, trainer: sp.pt.trainer, focus: sp.pt.focus, memberUserId: mb.userId, done: o.status === "done" });
      }
    }
  }

  // Diet plans
  const mealSets = {
    ali: [
      { label: "Breakfast", timeOfDay: "08:00", description: "Oatmeal with milk and 3 eggs", kcal: 650, protein: 40 },
      { label: "Lunch", timeOfDay: "13:30", description: "Grilled chicken with brown rice", kcal: 750, protein: 50 },
      { label: "Snack", timeOfDay: "17:00", description: "Banana, apple and a handful of almonds", kcal: 350, protein: 8 },
      { label: "Post-workout", timeOfDay: "20:15", description: "Protein shake with water", kcal: 250, protein: 30 },
      { label: "Dinner", timeOfDay: "21:30", description: "Salmon, sweet potato and salad", kcal: 600, protein: 32 },
    ],
    hina: [
      { label: "Breakfast", timeOfDay: "08:30", description: "Greek yogurt with berries", kcal: 350, protein: 25 },
      { label: "Lunch", timeOfDay: "13:30", description: "Grilled chicken salad", kcal: 450, protein: 40 },
      { label: "Snack", timeOfDay: "17:00", description: "Apple and a few almonds", kcal: 200, protein: 6 },
      { label: "Dinner", timeOfDay: "20:30", description: "Baked salmon with roasted vegetables", kcal: 600, protein: 39 },
    ],
    standard: [
      { label: "Breakfast", timeOfDay: "08:00", description: "Scrambled eggs, whole-grain toast and black coffee", kcal: 500, protein: 30 },
      { label: "Lunch", timeOfDay: "13:30", description: "Turkey and avocado wrap", kcal: 700, protein: 45 },
      { label: "Snack", timeOfDay: "17:00", description: "Fruit and Greek yogurt", kcal: 300, protein: 15 },
      { label: "Dinner", timeOfDay: "21:00", description: "Chicken stir-fry with rice", kcal: 700, protein: 40 },
    ],
  };
  const dietMealByMember: Record<string, { id: number; label: string; timeOfDay: string; description: string }[]> = {};
  for (const sp of SPECS) {
    const trainerKey = sp.pt?.trainer ?? sp.coach;
    if (!trainerKey) continue;
    const mb = memberBy[sp.name];
    const kind = sp.name === "Alex Turner" ? "ali" : sp.name === "Emma Wilson" ? "hina" : "standard";
    const targets = kind === "ali" ? [2600, 160] : kind === "hina" ? [1600, 110] : [2200, 130];
    const [plan] = await db.insert(s.dietPlans).values({
      memberId: mb.id,
      trainerId: trainerBy[trainerKey].id,
      title: kind === "ali" ? "Lean muscle · 2,600 kcal" : kind === "hina" ? "Fat loss · 1,600 kcal" : "Balanced · 2,200 kcal",
      notes: kind === "hina" ? "Drink about 100 oz of water. Keep dinner light and early." : "Drink 100–120 oz of water a day.",
      postWorkoutNote: "Have your protein shake within 30 minutes after training.",
      kcalTarget: targets[0],
      proteinTarget: targets[1],
    }).returning();
    const meals = await db.insert(s.dietMeals).values(mealSets[kind].map((m) => ({ ...m, dietPlanId: plan.id }))).returning();
    dietMealByMember[sp.name] = meals;
  }

  // Videos
  const cats = await db.insert(s.videoCategories).values(["Chest day", "Leg day", "Cardio", "Beginner", "Advanced"].map((name) => ({ name }))).returning();
  const catId = (n: string) => cats.find((c) => c.name === n)!.id;
  const vids = await db.insert(s.videos).values(VIDEOS.map((v) => ({
    categoryId: catId(v.cat), title: v.title, durationSec: v.sec, level: v.level,
    url: `https://www.youtube.com/results?search_query=${encodeURIComponent(v.title)}`,
  }))).returning();
  const vid = (title: string) => vids.find((v) => v.title === title)!.id;
  const assign = (member: string, trainer: TrainerKey, titles: string[], day: string) =>
    db.insert(s.videoAssignments).values(titles.map((t) => ({
      videoId: vid(t), memberId: memberBy[member].id, trainerId: trainerBy[trainer].id, assignedAt: at(day, "10:00"),
    })));
  await assign("Emma Wilson", "sarah", ["20-min fat-burn HIIT", "Goblet squat for beginners", "Hip mobility flow"], "2026-11-20");
  await assign("Megan Ashford", "ryan", ["Push-up progressions", "Low-impact cardio at home"], "2026-11-12");
  await assign("Zara Allen", "ryan", ["Full-body starter workout", "Plank and core basics"], "2026-11-02");

  // Weekly workout plans (week of Mon 23 Nov)
  const WEEK = "2026-11-23";
  type Item = [day: number, title: string, exercise: string, sets: number | null, reps: string | null, video?: string];
  const plan = async (member: string, trainer: TrainerKey, items: Item[], doneDays: number[]) => {
    const [wp] = await db.insert(s.workoutPlans).values({ memberId: memberBy[member].id, trainerId: trainerBy[trainer].id, weekStart: WEEK }).returning();
    await db.insert(s.workoutItems).values(items.map(([day, title, exercise, sets, reps, video], i) => ({
      workoutPlanId: wp.id, dayOfWeek: day, dayTitle: title, exercise, sets, reps, videoId: video ? vid(video) : null, done: doneDays.includes(day), sort: i,
    })));
  };
  await plan("Emma Wilson", "sarah", [
    [1, "Lower body", "Goblet squat", 3, "12", "Goblet squat for beginners"],
    [1, "Lower body", "Romanian deadlift", 3, "10", "Romanian deadlift: hinge pattern"],
    [1, "Lower body", "Walking lunges", 3, "10 each leg", "Walking lunges"],
    [1, "Lower body", "Glute bridge", 3, "15"],
    [2, "Cardio", "Fat-burn HIIT", 1, "20 min", "20-min fat-burn HIIT"],
    [2, "Cardio", "Brisk walk", 1, "20 min"],
    [3, "Upper body", "Push-up progression", 3, "8", "Push-up progressions"],
    [3, "Upper body", "Incline dumbbell press", 3, "10", "Incline dumbbell press"],
    [3, "Upper body", "One-arm dumbbell row", 3, "12"],
    [3, "Upper body", "Dumbbell shoulder press", 3, "10"],
    [3, "Upper body", "Plank", 3, "40 sec", "Plank and core basics"],
    [3, "Upper body", "Band face pulls", 3, "15"],
    [4, "Rest", "Rest day: light 30-minute walk", null, null],
    [5, "Full body HIIT", "Fat-burn HIIT", 1, "20 min", "20-min fat-burn HIIT"],
    [5, "Full body HIIT", "Kettlebell swings", 4, "15"],
    [5, "Full body HIIT", "Mountain climbers", 3, "30 sec"],
    [6, "Mobility", "Hip mobility flow", 1, "12 min", "Hip mobility flow"],
    [6, "Mobility", "Thoracic rotations", 2, "10 each side"],
    [7, "Rest", "Rest day", null, null],
  ], [1, 2]);
  await plan("Megan Ashford", "ryan", [
    [1, "Full body", "Full-body starter workout", 1, "18 min", "Full-body starter workout"],
    [2, "Cardio", "Low-impact cardio", 1, "15 min", "Low-impact cardio at home"],
    [3, "Upper body", "Push-up progression", 3, "6", "Push-up progressions"],
    [3, "Upper body", "Plank", 3, "30 sec", "Plank and core basics"],
    [4, "Rest", "Rest day", null, null],
    [5, "Lower body", "Goblet squat", 3, "10", "Goblet squat for beginners"],
    [5, "Lower body", "Walking lunges", 2, "8 each leg", "Walking lunges"],
    [6, "Cardio", "Jump rope", 5, "1 min", "Jump rope basics"],
    [7, "Rest", "Rest day", null, null],
  ], [1, 2]);
  await plan("Zara Allen", "ryan", [
    [1, "Lower body", "Goblet squat", 3, "12", "Goblet squat for beginners"],
    [2, "Cardio", "Fat-burn HIIT", 1, "20 min", "20-min fat-burn HIIT"],
    [3, "Upper body", "Push-up progression", 3, "10", "Push-up progressions"],
    [3, "Upper body", "Incline dumbbell press", 3, "10", "Incline dumbbell press"],
    [4, "Rest", "Rest day", null, null],
    [5, "Full body", "Full-body starter workout", 1, "18 min", "Full-body starter workout"],
    [6, "Mobility", "Hip mobility flow", 1, "12 min", "Hip mobility flow"],
    [7, "Rest", "Rest day", null, null],
  ], [1, 2]);

  // Progress check-ins (weekly)
  const weeks = ["2026-10-12", "2026-10-19", "2026-10-26", "2026-11-02", "2026-11-09", "2026-11-16"];
  const progress = async (member: string, weights: number[], feedback: (string | null)[], notes: (string | null)[]) => {
    const offset = weeks.length - weights.length;
    await db.insert(s.progressEntries).values(weights.map((w, i) => {
      const wk = weeks[offset + i];
      const created = at(addDays(wk, 2), "19:30");
      return {
        memberId: memberBy[member].id, weekStart: wk, weightKg: w, photoUrls: [], clientNote: notes[i] ?? null,
        trainerFeedback: feedback[i] ?? null, reviewedAt: feedback[i] ? at(addDays(wk, 3), "11:00") : null, createdAt: created,
      };
    }));
  };
  await progress("Emma Wilson", [158.7, 157.4, 156.3, 154.5, 153.9, 153.0],
    ["Good start. Keep dinner before 9 pm.", "Nice drop. Add one more walk this week.", "Steady progress, well done.", "Great week! Your squats look much better.", "Small drop is fine. Watch weekend snacks.", "Down 5.7 lb in 5 weeks. Brilliant consistency, Emma!"],
    ["First check-in!", null, "Felt tired on Friday.", null, "Busy week, missed one walk.", "Clothes fitting better."]);
  await progress("Zara Allen", [151.9, 151.0, 149.9, 149.0, 148.4, 147.5],
    ["Welcome! Let's aim for 1 lb a week.", "Good. Keep protein up.", "Nice work on the cardio days.", "On track.", "Solid week.", null],
    [null, null, null, null, null, "Felt stronger this week, knees still sore on lunges."]);
  await progress("Megan Ashford", [172.4], [null], ["First check-in. Excited to start!"]);
  await progress("Sophia Ingram", [142.2, 141.3, 140.7], ["Good.", "Nice.", "Keep going."], [null, null, null]);

  // ---------- Message history (uses the same dedupe keys as the scheduler) ----------
  const N: (typeof s.notifications.$inferInsert)[] = [];
  const push = (o: Omit<typeof s.notifications.$inferInsert, "status" | "sentAt" | "channel"> & { channel?: "whatsapp" | "sms" | "email"; status?: "delivered" | "read" | "failed" }) => {
    const when = o.scheduledFor as Date;
    N.push({ ...o, channel: o.channel ?? "whatsapp", status: o.status ?? (when < at(TODAY) ? "read" : "delivered"), sentAt: o.status === "failed" ? null : when });
  };
  const userIdOf = (name: string) => memberBy[name].userId;
  const pkgName = (sp: Spec) => pkgBy[sp.pkg].name;

  // Fee reminders for open payments up to "now"
  for (const name of Object.keys(memberBy)) {
    const mb = memberBy[name];
    const amount = pkgBy[mb.spec.pkg].price;
    const due = mb.openDue;
    const three = addDays(due, -3);
    if (three <= TODAY) push({ recipientUserId: mb.userId, type: "fee_3day", dedupeKey: `fee_3day:${mb.openPaymentId}`, scheduledFor: at(three, "09:00"), body: msg.fee3day(name, pkgName(mb.spec), amount, due), meta: { paymentId: mb.openPaymentId } });
    if (due <= TODAY) push({ recipientUserId: mb.userId, type: "fee_due", dedupeKey: `fee_due:${mb.openPaymentId}`, scheduledFor: at(due, "09:00"), body: msg.feeDue(name, amount), meta: { paymentId: mb.openPaymentId, cta: "pay", link: links.bill(mb.openPaymentId, amount) } });
    for (let d = addDays(due, 3); d <= TODAY; d = addDays(d, 3)) {
      const key = `fee_overdue:${mb.openPaymentId}:${d}`;
      if (mb.spec.failWhatsapp && d === TODAY) {
        N.push({ recipientUserId: mb.userId, type: "fee_overdue", channel: "whatsapp", status: "failed", body: msg.feeOverdue(name, amount, due), scheduledFor: at(d, "09:00"), error: "WhatsApp: number not on WhatsApp", meta: { paymentId: mb.openPaymentId } });
        push({ recipientUserId: mb.userId, type: "fee_overdue", dedupeKey: key, channel: "sms", scheduledFor: at(d, "09:01"), body: msg.feeOverdue(name, amount, due), meta: { paymentId: mb.openPaymentId, link: links.bill(mb.openPaymentId, amount), fallback: "WhatsApp failed, sent by SMS" } });
      } else {
        push({ recipientUserId: mb.userId, type: "fee_overdue", dedupeKey: key, scheduledFor: at(d, "09:00"), body: msg.feeOverdue(name, amount, due), meta: { paymentId: mb.openPaymentId, cta: "pay", link: links.bill(mb.openPaymentId, amount) } });
      }
    }
  }

  // Invoices sent in the last 30 days
  const recentPaid = await db.execute<{ id: number; member_id: number; amount: number; due_date: string; paid_at: string }>(
    sql`select id, member_id, amount, due_date::text as due_date, paid_at from payments where status = 'paid' and paid_at >= ${at(addDays(TODAY, -30))}`,
  );
  const rowsOf = (r: unknown) => ((r as { rows?: unknown[] }).rows ?? (r as unknown[])) as { id: number; member_id: number; amount: number; due_date: string; paid_at: string }[];
  for (const p of rowsOf(recentPaid)) {
    const entry = Object.entries(memberBy).find(([, v]) => v.id === p.member_id);
    if (!entry) continue;
    const [name, mb] = entry;
    const inv = invoiceByPayment.get(p.id);
    const nextDue = addMonths(p.due_date, pkgBy[mb.spec.pkg].months);
    push({
      recipientUserId: mb.userId, type: "invoice", dedupeKey: `invoice:${p.id}`, scheduledFor: new Date(p.paid_at),
      body: msg.thanks(name, Number(p.amount), pkgName(mb.spec), nextDue, inv?.no ?? ""),
      meta: { invoiceId: inv?.id, invoiceNo: inv?.no, paymentId: p.id },
    });
  }

  // Owner daily summaries (yesterday + today)
  const dueToday = Object.values(memberBy).filter((m) => m.openDue === TODAY);
  const overdue = Object.values(memberBy).filter((m) => m.openDue < TODAY);
  const sum = (a: typeof dueToday) => a.reduce((x, m) => x + pkgBy[m.spec.pkg].price, 0);
  push({ recipientUserId: owner.id, type: "owner_summary", dedupeKey: `owner_summary:${TODAY}`, scheduledFor: at(TODAY, "09:00"), body: msg.ownerSummary(dueToday.length, sum(dueToday), overdue.length, sum(overdue), sessionsToday.length) });
  const yOver = overdue.filter((m) => m.openDue < addDays(TODAY, -1));
  push({ recipientUserId: owner.id, type: "owner_summary", dedupeKey: `owner_summary:${addDays(TODAY, -1)}`, scheduledFor: at(addDays(TODAY, -1), "09:00"), body: msg.ownerSummary(0, 0, yOver.length, sum(yOver), 3) });

  // Trainer day plans (07:00) and session reminders for sessions already started today
  for (const key of Object.keys(trainerBy) as TrainerKey[]) {
    const items = sessionsToday.filter((x) => x.trainer === key).sort((a, b) => a.time.localeCompare(b.time));
    push({ recipientUserId: trainerBy[key].userId, type: "trainer_day", dedupeKey: `trainer_day:${trainerBy[key].userId}:${TODAY}`, scheduledFor: at(TODAY, "07:00"), body: msg.trainerDay(items) });
  }
  for (const sess of sessionsToday) {
    const start = at(TODAY, sess.time);
    const remind = new Date(start.getTime() - 60 * 60 * 1000);
    if (remind <= NOW) {
      push({ recipientUserId: sess.memberUserId, type: "pt_1h", dedupeKey: `pt_1h:${sess.id}`, scheduledFor: remind, body: msg.pt1h(sess.time, trainerBy[sess.trainer].name), meta: { sessionId: sess.id, push: true, link: links.app("/member/schedule", "See your session in the app") } });
      push({ recipientUserId: trainerBy[sess.trainer].userId, type: "trainer_session", dedupeKey: `trainer_session:${sess.id}`, scheduledFor: new Date(start.getTime() - 30 * 60 * 1000), body: msg.trainerSession(sess.time, sess.member, sess.focus), meta: { sessionId: sess.id } });
    }
    if (sess.done) {
      push({ recipientUserId: sess.memberUserId, type: "diet_post", dedupeKey: `diet_post:${sess.id}`, scheduledFor: new Date(start.getTime() + 90 * 60 * 1000), body: msg.dietPost(sess.member), meta: { sessionId: sess.id, push: true, link: links.app("/member/diet", "Open your diet checklist") } });
    }
  }

  // Alex's Monday session (23 Nov): reminder, diet follow-up, and today's breakfast reminder
  const aliMon = await db.execute<{ id: number }>(sql`select s.id from pt_sessions s join pt_schedules p on p.id = s.schedule_id where p.member_id = ${memberBy["Alex Turner"].id} and s.scheduled_at = ${at("2026-11-23", "19:00")}`);
  const aliMonId = rowsOf(aliMon)[0]?.id;
  if (aliMonId) {
    push({ recipientUserId: userIdOf("Alex Turner"), type: "pt_1h", dedupeKey: `pt_1h:${aliMonId}`, scheduledFor: at("2026-11-23", "18:00"), body: msg.pt1h("19:00", trainerBy.ryan.name), meta: { sessionId: aliMonId, push: true, link: links.app("/member/schedule", "See your session in the app") } });
    push({ recipientUserId: userIdOf("Alex Turner"), type: "diet_post", dedupeKey: `diet_post:${aliMonId}`, scheduledFor: at("2026-11-23", "20:10"), body: msg.dietPost("Alex Turner"), meta: { sessionId: aliMonId, push: true, link: links.app("/member/diet", "Open your diet checklist") } });
  }
  for (const name of ["Alex Turner", "Emma Wilson"]) {
    const meals = dietMealByMember[name] ?? [];
    for (const m of meals) {
      if (at(TODAY, m.timeOfDay) <= NOW) {
        push({ recipientUserId: userIdOf(name), type: "diet_meal", dedupeKey: `diet_meal:${m.id}:${TODAY}`, scheduledFor: at(TODAY, m.timeOfDay), body: msg.dietMeal(m.label, m.description), meta: { mealId: m.id, push: true, ...(name === "Alex Turner" ? { link: links.app("/member/diet", "Open your diet checklist") } : {}) } });
      }
    }
  }

  N.sort((a, b) => (a.scheduledFor as Date).getTime() - (b.scheduledFor as Date).getTime());
  for (let i = 0; i < N.length; i += 100) await db.insert(s.notifications).values(N.slice(i, i + 100)).onConflictDoNothing();
}
