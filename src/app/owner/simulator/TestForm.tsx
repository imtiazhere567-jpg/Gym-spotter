"use client";
import { useActionState, useEffect, useState } from "react";
import { Send } from "lucide-react";
import { useToast } from "@/components/Toast";
import Select from "@/components/Select";
import { sendTestAction, type TestResult } from "./actions";
import styles from "./simulator.module.css";

type Person = { id: number; name: string; role: string };
const GROUPS: [string, string][] = [["member", "Members"], ["client", "Online clients"], ["trainer", "Trainers"], ["owner", "Owner"]];
const TEMPLATES: [string, string][] = [
  ["fee", "Fee reminder"],
  ["session", "Session reminder"],
  ["diet", "Diet / meal reminder"],
  ["custom", "Custom text"],
];

export default function TestForm({ people, defaultUserId }: { people: Person[]; defaultUserId?: number }) {
  const [state, action, pending] = useActionState<TestResult | null, FormData>(sendTestAction, null);
  const [template, setTemplate] = useState("fee");
  const toast = useToast();
  useEffect(() => { if (state) toast(state.message); }, [state, toast]);

  return (
    <form action={action} className="panel">
      <div className="panel-h"><h2>Send a test message</h2><span className="meta">Uses the live templates</span></div>
      <div className={`panel-b ${styles.form}`}>
        <div className="field">
          <span>Recipient</span>
          <Select name="userId" label="Recipient" placeholder="Choose a person" searchable defaultValue={defaultUserId ? String(defaultUserId) : ""}
            options={GROUPS.flatMap(([role, label]) => people.filter((p) => p.role === role).map((p) => ({ value: String(p.id), label: p.name, hint: label })))} />
        </div>
        <div className="field">
          <span>Template</span>
          <Select name="template" label="Template" value={template} onChange={setTemplate} options={TEMPLATES.map(([v, l]) => ({ value: v, label: l }))} />
        </div>
        {template === "custom" && (
          <label className={`field ${styles.full}`}>
            <span>Message</span>
            <textarea className="textarea" name="text" maxLength={600} required placeholder="Hi! The gym is closed on Sunday for maintenance." />
          </label>
        )}
        {state && !state.ok && <p className={`error ${styles.full}`} role="alert">{state.message}</p>}
        <div className={styles.formFoot}>
          <span className={styles.note}>Sent at the demo clock time. It shows up in the phone and the log.</span>
          <button className="btn btn-p" type="submit" disabled={pending}><Send size={16} />{pending ? "Sending…" : "Send test"}</button>
        </div>
      </div>
    </form>
  );
}
