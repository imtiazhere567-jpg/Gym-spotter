import { NotebookPen, Salad } from "lucide-react";
import { initials } from "@/components/Logo";
import { fmtDayWeek } from "@/lib/dates";
import { loadMe } from "../_shared/data";
import { activeDiet } from "../_shared/pt";
import { DietPlanner } from "../_shared/Diet";
import { Empty } from "../_shared/ui";
import s from "../_shared/app.module.css";

export const metadata = { title: "Diet" };

export default async function MemberDiet() {
  const { db, member, trainer, today } = await loadMe("member");
  const diet = await activeDiet(db, member.id);
  const by = trainer ? trainer.first : "your trainer";

  if (!diet) {
    return (
      <>
        <header className={s.head}><div><h1>Diet</h1><p>Your meal plan</p></div></header>
        <main className="m-body">
          <section className="m-card">
            <Empty icon={<Salad size={22} />} title="No diet plan yet">
              {trainer ? `${trainer.first} will share a meal plan with you here.` : "Ask your trainer for a meal plan. It will show up here."}
            </Empty>
          </section>
        </main>
      </>
    );
  }

  const { plan, meals } = diet;
  return (
    <>
      <header className={s.head}><div><h1>Diet</h1><p>{plan.title} · by {by}</p></div></header>
      <main className="m-body">
        {meals.length > 0 ? (
          <DietPlanner memberId={member.id} day={today} dayLabel={fmtDayWeek(today)} meals={meals}
            kcalTarget={plan.kcalTarget} proteinTarget={plan.proteinTarget} />
        ) : (
          <section className="m-card">
            <Empty icon={<Salad size={22} />} title="Meals coming soon">{trainer ? trainer.first : "Your trainer"} is still adding meals to this plan.</Empty>
          </section>
        )}

        {plan.postWorkoutNote && (
          <section className={`m-card ${s.note}`} aria-labelledby="pwTitle">
            <div className={s.from}>
              <span className={`${s.av} ${s.avSm} ${s.avVolt}`} aria-hidden="true">{trainer ? initials(trainer.name) : "PT"}</span>
              <div><b id="pwTitle">Post-workout note</b><span className={s.small}>From {by}</span></div>
            </div>
            <p>{plan.postWorkoutNote}</p>
          </section>
        )}

        {plan.notes && (
          <section className="m-card" aria-labelledby="notesTitle">
            <div className={s.from}>
              <span className={`${s.av} ${s.avSm}`} aria-hidden="true"><NotebookPen size={15} /></span>
              <div><b id="notesTitle">Notes</b><span className={s.small}>Keep these in mind every day</span></div>
            </div>
            <p style={{ fontSize: 13 }}>{plan.notes}</p>
          </section>
        )}
      </main>
    </>
  );
}
