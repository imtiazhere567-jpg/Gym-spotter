"use client";
import { useActionState, useRef, useState } from "react";
import { Dumbbell, Eye, EyeOff, LayoutDashboard, MonitorSmartphone, User } from "lucide-react";
import { loginAction, type LoginState } from "./actions";
import s from "./login.module.css";

const DEMOS = [
  { role: "Owner", name: "Gym Owner", email: "owner@spotter.demo", note: "Dashboard, fees, members, simulator", Icon: LayoutDashboard },
  { role: "Trainer", name: "Ryan Cooper", email: "ryan@spotter.demo", note: "Sessions, diet plans, reviews", Icon: Dumbbell },
  { role: "Member", name: "Alex Turner", email: "alex@spotter.demo", note: "PT with Ryan, Monthly package", Icon: User },
  { role: "Online client", name: "Emma Wilson", email: "emma@spotter.demo", note: "Videos, weekly plan, progress", Icon: MonitorSmartphone },
];

export default function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {});
  const [show, setShow] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passRef = useRef<HTMLInputElement>(null);

  const pickDemo = (email: string) => {
    if (!emailRef.current || !passRef.current) return;
    emailRef.current.value = email;
    passRef.current.value = "demo1234";
    formRef.current?.requestSubmit();
  };

  return (
    <div className={s.card}>
      <div>
        <h2>Log in</h2>
        <p className="muted">One login for owners, trainers, members and online clients.</p>
      </div>
      <form ref={formRef} action={action} className={s.form}>
        <label className="field" htmlFor="email"><span>Email</span>
          <input ref={emailRef} className="input" id="email" name="email" type="email" autoComplete="username" placeholder="you@example.com" required />
        </label>
        <label className="field" htmlFor="password"><span>Password</span>
          <div className={s.pass}>
            <input ref={passRef} className="input" id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" required />
            <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
          </div>
        </label>
        {state.error && <p className="error" role="alert">{state.error}</p>}
        <button className="btn btn-p btn-block" type="submit" disabled={pending}>{pending ? "Logging in…" : "Log in"}</button>
      </form>
      <div className={s.demoHead}><span className="label">Try a demo account</span><span className="muted" style={{ fontSize: 12 }}>Password: demo1234</span></div>
      <div className={s.demos}>
        {DEMOS.map(({ role, name, email, note, Icon }) => (
          <button key={email} type="button" className={s.demo} onClick={() => pickDemo(email)} disabled={pending}>
            <span className={s.demoIc}><Icon size={18} /></span>
            <span><b>{role}</b><small>{name} · {note}</small></span>
          </button>
        ))}
      </div>
    </div>
  );
}
