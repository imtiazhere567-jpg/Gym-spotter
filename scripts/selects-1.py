"""One-off: sessions + videos forms → branded Select; confirm() → branded confirm pop-up."""
import os
os.chdir(os.path.join(os.path.dirname(__file__), "..", "src", "app"))

def edit(p, pairs):
    s = open(p, encoding="utf8").read()
    for a, b in pairs:
        if a not in s:
            print("NO MATCH", p, a[:70])
        s = s.replace(a, b, 1)
    open(p, "w", encoding="utf8").write(s)

edit("owner/sessions/ScheduleControls.tsx", [
    ('import { useActionState, useEffect, useRef, useTransition } from "react";\nimport { CalendarPlus } from "lucide-react";\nimport { useToast } from "@/components/Toast";',
     'import { useActionState, useEffect, useState, useTransition } from "react";\nimport { CalendarPlus, Clock } from "lucide-react";\nimport { useToast } from "@/components/Toast";\nimport { useConfirm } from "@/components/Confirm";\nimport Select from "@/components/Select";\nimport { initials } from "@/components/Logo";'),
    ('  const formRef = useRef<HTMLFormElement>(null);\n  useEffect(() => {\n    if (state.ok && state.message) {\n      toast(state.message);\n      formRef.current?.reset();\n    }\n  }, [state, toast]);',
     '  const [formKey, setFormKey] = useState(0);\n  useEffect(() => {\n    if (state.ok && state.message) {\n      toast(state.message);\n      setFormKey((k) => k + 1);\n    }\n  }, [state, toast]);'),
    ('    <form ref={formRef} action={action} className={styles.form}>', '    <form key={formKey} action={action} className={styles.form}>'),
    ('''      <label className="field">
        <span>Member</span>
        <select name="memberId" className="select" required defaultValue="">
          <option value="" disabled>Choose a gym member…</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
      </label>
      <label className="field">
        <span>Trainer</span>
        <select name="trainerId" className="select" required defaultValue="">
          <option value="" disabled>Choose a trainer…</option>
          {trainers.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
      </label>''', '''      <div className="field">
        <span>Member</span>
        <Select name="memberId" label="Member" placeholder="Choose a gym member…" searchable
          options={members.map((m) => ({ value: String(m.id), label: m.label, icon: <span className="dd-av">{initials(m.label)}</span> }))} />
      </div>
      <div className="field">
        <span>Trainer</span>
        <Select name="trainerId" label="Trainer" placeholder="Choose a trainer…"
          options={trainers.map((t) => { const [n, sp] = t.label.split(" · "); return { value: String(t.id), label: n, hint: sp, icon: <span className="dd-av dd-av-ink">{initials(n)}</span> }; })} />
      </div>'''),
    ('''        <label className="field">
          <span>Length</span>
          <select name="duration" className="select" defaultValue="60">
            <option value="45">45 min</option>
            <option value="60">60 min</option>
            <option value="90">90 min</option>
          </select>
        </label>''', '''        <div className="field">
          <span>Length</span>
          <Select name="duration" label="Length" defaultValue="60" options={["45", "60", "90"].map((m) => ({ value: m, label: `${m} min`, icon: <Clock size={16} /> }))} />
        </div>'''),
    ('''      onClick={() => {
        if (!confirm(`Stop ${name}'s PT schedule? Upcoming sessions will be cancelled.`)) return;
        start(async () => toast((await deactivateScheduleAction(scheduleId)).message));
      }}''', '''      onClick={async () => {
        const ok = await confirm({
          title: `Stop ${name}'s PT schedule?`,
          message: "Their upcoming sessions will be cancelled and no more session reminders will go out. You can add a new schedule any time.",
          confirmLabel: "Stop schedule",
          danger: true,
        });
        if (ok) start(async () => toast((await deactivateScheduleAction(scheduleId)).message));
      }}'''),
    ('''export function DeactivateButton({ scheduleId, name }: { scheduleId: number; name: string }) {
  const [pending, start] = useTransition();
  const toast = useToast();''', '''export function DeactivateButton({ scheduleId, name }: { scheduleId: number; name: string }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  const confirm = useConfirm();'''),
])

edit("owner/videos/VideoControls.tsx", [
    ('import { useActionState, useEffect, useRef, useState, useTransition } from "react";\nimport { Plus, Trash2 } from "lucide-react";\nimport { useToast } from "@/components/Toast";',
     'import { useActionState, useEffect, useState, useTransition } from "react";\nimport { BarChart3, Folder, FolderPlus, Plus, Trash2 } from "lucide-react";\nimport { useToast } from "@/components/Toast";\nimport { useConfirm } from "@/components/Confirm";\nimport Select from "@/components/Select";'),
    ('  const ref = useRef<HTMLFormElement>(null);\n  useEffect(() => {\n    if (state.ok && state.message) {\n      toast(state.message);\n      ref.current?.reset();\n    }\n  }, [state, toast]);',
     '  const [formKey, setFormKey] = useState(0);\n  useEffect(() => {\n    if (state.ok && state.message) {\n      toast(state.message);\n      setFormKey((k) => k + 1);\n    }\n  }, [state, toast]);'),
    ('    <form ref={ref} action={action} style={{ display: "flex", flexDirection: "column", gap: 12 }}>',
     '    <form key={formKey} action={action} style={{ display: "flex", flexDirection: "column", gap: 12 }}>'),
    ('''      <label className="field">
        <span>Category</span>
        <select name="categoryId" className="select" value={cat} onChange={(e) => setCat(e.target.value)}>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          <option value="new">+ New category…</option>
        </select>
      </label>''', '''      <div className="field">
        <span>Category</span>
        <Select name="categoryId" label="Category" value={cat} onChange={setCat} options={[
          ...categories.map((c) => ({ value: String(c.id), label: c.name, icon: <Folder size={16} /> })),
          { value: "new", label: "New category…", hint: "Type a name below", icon: <FolderPlus size={16} /> },
        ]} />
      </div>'''),
    ('''        <label className="field">
          <span>Level</span>
          <select name="level" className="select" defaultValue="beginner">
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>
        </label>''', '''        <div className="field">
          <span>Level</span>
          <Select name="level" label="Level" defaultValue="beginner" options={[
            { value: "beginner", label: "Beginner", icon: <BarChart3 size={16} /> },
            { value: "intermediate", label: "Intermediate", icon: <BarChart3 size={16} /> },
            { value: "advanced", label: "Advanced", icon: <BarChart3 size={16} /> },
          ]} />
        </div>'''),
    ('''export function DeleteVideoButton({ videoId, title }: { videoId: number; title: string }) {
  const [pending, start] = useTransition();
  const toast = useToast();''', '''export function DeleteVideoButton({ videoId, title }: { videoId: number; title: string }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  const confirm = useConfirm();'''),
    ('''      onClick={() => {
        if (!confirm(`Delete "${title}" from the library?`)) return;
        start(async () => toast((await deleteVideoAction(videoId)).message));
      }}''', '''      onClick={async () => {
        const ok = await confirm({ title: "Delete this video?", message: `"${title}" will be removed from the library. This can't be undone.`, confirmLabel: "Delete video", danger: true });
        if (ok) start(async () => toast((await deleteVideoAction(videoId)).message));
      }}'''),
])

css = open("globals.css", encoding="utf8").read()
if ".dd-av {" not in css:
    css += """
.dd-av { width: 22px; height: 22px; border-radius: 7px; display: grid; place-items: center; font: 700 10px var(--f-body); background: var(--soft); color: var(--text); }
.dd-av-ink { background: var(--ink-950); color: var(--volt-400); }
.dd-oic .dd-av { width: 32px; height: 32px; border-radius: 9px; font-size: 11.5px; background: transparent; color: inherit; }
"""
    open("globals.css", "w", encoding="utf8").write(css)
print("ok")
