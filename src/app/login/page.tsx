import type { Metadata } from "next";
import Image from "next/image";
import { GymLogo, Wordmark } from "@/components/Logo";
import { getDb } from "@/db";
import { getLogo } from "@/lib/settings";
import LoginForm from "./LoginForm";
import s from "./login.module.css";
import gym from "../../../public/images/login-gym.jpg";

export const metadata: Metadata = { title: "Log in" };

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const db = await getDb();
  const logo = await getLogo(db);
  const gymRow = await db.query.gyms.findFirst();
  return (
    <div className={s.wrap}>
      <aside className={s.brand}>
        <Image src={gym} alt="Empty gym floor with treadmills and benches by tall windows" fill priority placeholder="blur" sizes="(max-width: 900px) 100vw, 48vw" className={s.photo} />
        <div className={s.shade} aria-hidden="true" />
        <div className={s.brandTop}><GymLogo logo={logo} size={40} radius={12} />{logo ? <b style={{ font: "700 22px var(--f-display)" }}>{gymRow?.name ?? "Spotter Fitness"}</b> : <Wordmark />}</div>
        <div className={s.pitch}>
          <span className={s.eyebrow}>Spotter Fitness · Brooklyn, New York</span>
          <h1>We spot what <em>gym owners miss.</em></h1>
          <p>Fees, personal training and online clients on autopilot, with every reminder sent on WhatsApp.</p>
          <ul className={s.points}>
            <li><b>40</b><span>members</span></li>
            <li><b>3</b><span>coaches</span></li>
            <li><b>0</b><span>missed reminders</span></li>
          </ul>
        </div>
      </aside>
      <main className={s.main}>
        <LoginForm />
      </main>
    </div>
  );
}
