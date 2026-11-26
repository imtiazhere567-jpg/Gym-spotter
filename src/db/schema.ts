import {
  pgTable, serial, text, integer, boolean, date, timestamp, real, jsonb, uniqueIndex,
} from "drizzle-orm/pg-core";

/* All dates that are "calendar days" (joining, due dates) are stored as 'YYYY-MM-DD' strings.
   All moments (sent_at, scheduled_at) are timestamptz. Gym timezone: America/New_York. */

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").$type<"owner" | "trainer" | "member" | "client">().notNull(),
  phone: text("phone"), // WhatsApp number, e.g. +17185550100
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const gyms = pgTable("gyms", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  address: text("address").notNull(),
  timezone: text("timezone").notNull().default("Asia/Karachi"),
  currency: text("currency").notNull().default("PKR"),
});

export const packages = pgTable("packages", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  duration: text("duration").$type<"monthly" | "quarterly" | "yearly">().notNull(),
  months: integer("months").notNull(),
  price: integer("price").notNull(),
  isOnline: boolean("is_online").notNull().default(false),
});

export const trainers = pgTable("trainers", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  specialty: text("specialty").notNull(),
  bio: text("bio"),
});

export const members = pgTable("members", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  gymId: integer("gym_id").notNull().references(() => gyms.id),
  type: text("type").$type<"offline" | "online">().notNull(),
  joiningDate: date("joining_date", { mode: "string" }).notNull(),
  packageId: integer("package_id").notNull().references(() => packages.id),
  feeAmount: integer("fee_amount").notNull(),
  nextDueDate: date("next_due_date", { mode: "string" }).notNull(),
  status: text("status").$type<"active" | "expired" | "frozen">().notNull().default("active"),
  hasPt: boolean("has_pt").notNull().default(false),
  trainerId: integer("trainer_id").references(() => trainers.id), // PT trainer or online coach
  goal: text("goal"),
});

/* One row per billing period. The open row (pending/overdue) is the member's current fee. */
export const payments = pgTable("payments", {
  id: serial("id").primaryKey(),
  memberId: integer("member_id").notNull().references(() => members.id),
  amount: integer("amount").notNull(),
  periodStart: date("period_start", { mode: "string" }).notNull(),
  periodEnd: date("period_end", { mode: "string" }).notNull(),
  dueDate: date("due_date", { mode: "string" }).notNull(),
  status: text("status").$type<"pending" | "paid" | "overdue">().notNull().default("pending"),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  method: text("method").$type<"cash" | "card" | "online" | "bank">(),
  markedByUserId: integer("marked_by_user_id").references(() => users.id),
  providerRef: text("provider_ref"),
});

export const invoices = pgTable("invoices", {
  id: serial("id").primaryKey(),
  paymentId: integer("payment_id").notNull().references(() => payments.id),
  invoiceNo: text("invoice_no").notNull().unique(),
  issuedAt: timestamp("issued_at", { withTimezone: true }).notNull(),
});

export const ptSchedules = pgTable("pt_schedules", {
  id: serial("id").primaryKey(),
  memberId: integer("member_id").notNull().references(() => members.id),
  trainerId: integer("trainer_id").notNull().references(() => trainers.id),
  days: jsonb("days").$type<number[]>().notNull(), // 0=Sun..6=Sat
  startTime: text("start_time").notNull(), // "19:00"
  durationMin: integer("duration_min").notNull().default(60),
  focus: text("focus"),
  active: boolean("active").notNull().default(true),
});

export const ptSessions = pgTable("pt_sessions", {
  id: serial("id").primaryKey(),
  scheduleId: integer("schedule_id").notNull().references(() => ptSchedules.id),
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }).notNull(),
  status: text("status").$type<"scheduled" | "done" | "missed" | "cancelled">().notNull().default("scheduled"),
  focus: text("focus"),
  notes: text("notes"),
}, (t) => [uniqueIndex("pt_sessions_sched_at").on(t.scheduleId, t.scheduledAt)]);

export const dietPlans = pgTable("diet_plans", {
  id: serial("id").primaryKey(),
  memberId: integer("member_id").notNull().references(() => members.id),
  trainerId: integer("trainer_id").notNull().references(() => trainers.id),
  title: text("title").notNull(),
  notes: text("notes"),
  postWorkoutNote: text("post_workout_note"),
  kcalTarget: integer("kcal_target"),
  proteinTarget: integer("protein_target"),
  active: boolean("active").notNull().default(true),
});

export const dietMeals = pgTable("diet_meals", {
  id: serial("id").primaryKey(),
  dietPlanId: integer("diet_plan_id").notNull().references(() => dietPlans.id, { onDelete: "cascade" }),
  label: text("label").notNull(), // Breakfast, Lunch...
  timeOfDay: text("time_of_day").notNull(), // "08:00"
  description: text("description").notNull(),
  kcal: integer("kcal"),
  protein: integer("protein"),
});

export const videoCategories = pgTable("video_categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
});

export const videos = pgTable("videos", {
  id: serial("id").primaryKey(),
  categoryId: integer("category_id").notNull().references(() => videoCategories.id),
  title: text("title").notNull(),
  url: text("url").notNull(),
  level: text("level").$type<"beginner" | "intermediate" | "advanced">().notNull(),
  durationSec: integer("duration_sec").notNull(),
});

export const videoAssignments = pgTable("video_assignments", {
  id: serial("id").primaryKey(),
  videoId: integer("video_id").notNull().references(() => videos.id),
  memberId: integer("member_id").notNull().references(() => members.id),
  trainerId: integer("trainer_id").notNull().references(() => trainers.id),
  assignedAt: timestamp("assigned_at", { withTimezone: true }).notNull(),
  note: text("note"),
}, (t) => [uniqueIndex("video_assign_uniq").on(t.videoId, t.memberId)]);

export const workoutPlans = pgTable("workout_plans", {
  id: serial("id").primaryKey(),
  memberId: integer("member_id").notNull().references(() => members.id),
  trainerId: integer("trainer_id").notNull().references(() => trainers.id),
  weekStart: date("week_start", { mode: "string" }).notNull(), // Monday
}, (t) => [uniqueIndex("workout_plan_week").on(t.memberId, t.weekStart)]);

export const workoutItems = pgTable("workout_items", {
  id: serial("id").primaryKey(),
  workoutPlanId: integer("workout_plan_id").notNull().references(() => workoutPlans.id, { onDelete: "cascade" }),
  dayOfWeek: integer("day_of_week").notNull(), // 1=Mon..7=Sun
  dayTitle: text("day_title"), // "Upper body" / "Rest"
  exercise: text("exercise").notNull(),
  sets: integer("sets"),
  reps: text("reps"),
  videoId: integer("video_id").references(() => videos.id),
  done: boolean("done").notNull().default(false),
  sort: integer("sort").notNull().default(0),
});

export const progressEntries = pgTable("progress_entries", {
  id: serial("id").primaryKey(),
  memberId: integer("member_id").notNull().references(() => members.id),
  weekStart: date("week_start", { mode: "string" }).notNull(),
  weightKg: real("weight_kg").notNull(),
  photoUrls: jsonb("photo_urls").$type<string[]>().notNull().default([]),
  clientNote: text("client_note"),
  trainerFeedback: text("trainer_feedback"),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});

/* Every outgoing (and, in the simulator, incoming) message. dedupe_key guarantees a reminder is never sent twice. */
export const notifications = pgTable("notifications", {
  id: serial("id").primaryKey(),
  recipientUserId: integer("recipient_user_id").notNull().references(() => users.id),
  type: text("type").notNull(), // fee_3day | fee_due | fee_overdue | invoice | pt_1h | trainer_session | trainer_day | diet_post | diet_meal | owner_summary | expiry | test | reply
  channel: text("channel").$type<"whatsapp" | "sms" | "email">().notNull().default("whatsapp"),
  direction: text("direction").$type<"out" | "in">().notNull().default("out"),
  body: text("body").notNull(),
  meta: jsonb("meta").$type<Record<string, unknown>>(), // e.g. { invoiceId, paymentId, cta: "pay" }
  status: text("status").$type<"queued" | "sent" | "delivered" | "read" | "failed">().notNull().default("queued"),
  dedupeKey: text("dedupe_key").unique(),
  scheduledFor: timestamp("scheduled_for", { withTimezone: true }).notNull(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  error: text("error"),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});
