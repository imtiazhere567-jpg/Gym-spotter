"""One-off: replace the remaining native <select>s with the branded Select."""
import os, re
os.chdir(os.path.join(os.path.dirname(__file__), "..", "src", "app"))

def edit(p, pairs, imports=None):
    s = open(p, encoding="utf8").read()
    for a, b in pairs:
        if a not in s:
            print("NO MATCH", p, a[:70])
        s = s.replace(a, b, 1)
    if imports and imports[1] not in s:
        s = s.replace(imports[0], imports[0] + "\n" + imports[1], 1)
    open(p, "w", encoding="utf8").write(s)

SEL = 'import Select from "@/components/Select";'

# Edit member drawer
edit("owner/members/[id]/EditMemberDrawer.tsx", [
    ('''                  <label className="field">
                    <span>Package</span>
                    <select
                      className={bad("select", "packageId")}
                      name="packageId"
                      value={pkgId}
                      onChange={(e) => {
                        const id = Number(e.target.value);
                        setPkgId(id);
                        const p = props.packages.find((x) => x.id === id);
                        if (p) setFee(String(p.price));
                      }}
                    >
                      {pkgs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                    {errEl("packageId")}
                  </label>''', '''                  <div className="field">
                    <span>Package</span>
                    <Select name="packageId" label="Package" value={String(pkgId)} invalid={!!err.packageId}
                      onChange={(v) => {
                        const id = Number(v);
                        setPkgId(id);
                        const p = props.packages.find((x) => x.id === id);
                        if (p) setFee(String(p.price));
                      }}
                      options={pkgs.map((p) => ({ value: String(p.id), label: p.name, hint: `$${p.price}`, icon: <Package size={16} /> }))} />
                    {errEl("packageId")}
                  </div>'''),
    ('''                  <select className={bad("select", "trainerId")} name="trainerId" defaultValue={props.trainerId ?? ""}>
                    <option value="">No trainer</option>
                    {props.trainers.map((t) => <option key={t.id} value={t.id}>{t.name} · {t.specialty}</option>)}
                  </select>''', '''                  <Select name="trainerId" label="Trainer" defaultValue={props.trainerId ? String(props.trainerId) : ""} invalid={!!err.trainerId}
                    options={[
                      ...props.trainers.map((t) => ({ value: String(t.id), label: t.name, hint: t.specialty, icon: <span className="dd-av dd-av-ink">{t.name.split(" ").map((x) => x[0]).join("").slice(0, 2)}</span> })),
                      { value: "", label: "No trainer", icon: <UserX size={16} /> },
                    ]} />'''),
    ('import { Check, Pencil, X } from "lucide-react";', 'import { Check, Package, Pencil, UserX, X } from "lucide-react";'),
], ('import { useToast } from "@/components/Toast";', SEL))
s = open("owner/members/[id]/EditMemberDrawer.tsx", encoding="utf8").read()
# the trainer select sat in a <label className="field">; a label wrapping a button is fine, but keep it a div for clean semantics
s = re.sub(r'<label className="field">(\s*<span>\{props\.hasPt)', r'<div className="field">\1', s)
s = s.replace('''                    ]} />
                  {errEl("trainerId")}
                </label>''', '''                    ]} />
                  {errEl("trainerId")}
                </div>''')
open("owner/members/[id]/EditMemberDrawer.tsx", "w", encoding="utf8").write(s)

# Messages filters (server page, GET form)
edit("owner/messages/page.tsx", [
    ('''          <label className="field">
            <span>Type</span>
            <select className="select" name="type" defaultValue={type}>
              <option value="">All types</option>
              {Object.entries(TYPE_LABELS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Channel</span>
            <select className="select" name="channel" defaultValue={channel}>
              <option value="">All channels</option>
              {Object.entries(CHANNEL_LABELS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Status</span>
            <select className="select" name="status" defaultValue={status}>
              <option value="">Any status</option>
              {Object.entries(STATUS_LABELS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>''', '''          <div className="field">
            <span>Type</span>
            <Select id="mf-type" name="type" label="Type" defaultValue={type} submitOnChange
              options={[{ value: "", label: "All types" }, ...Object.entries(TYPE_LABELS).map(([k, [l]]) => ({ value: k, label: l }))]} />
          </div>
          <div className="field">
            <span>Channel</span>
            <Select id="mf-channel" name="channel" label="Channel" defaultValue={channel} submitOnChange
              options={[{ value: "", label: "All channels" }, ...Object.entries(CHANNEL_LABELS).map(([k, [l]]) => ({ value: k, label: l }))]} />
          </div>
          <div className="field">
            <span>Status</span>
            <Select id="mf-status" name="status" label="Status" defaultValue={status} submitOnChange
              options={[{ value: "", label: "Any status" }, ...Object.entries(STATUS_LABELS).map(([k, [l]]) => ({ value: k, label: l }))]} />
          </div>'''),
], ('import Link from "next/link";', SEL))

# Package form
edit("owner/packages/PackageForm.tsx", [
    ('''          <select className={bad("select", "duration")} name="duration" defaultValue={pkg?.duration ?? "monthly"}>
            <option value="monthly">Monthly · 1 month</option>
            <option value="quarterly">Quarterly · 3 months</option>
            <option value="yearly">Yearly · 12 months</option>
          </select>''', '''          <Select name="duration" label="Duration" defaultValue={pkg?.duration ?? "monthly"} invalid={!!err.duration} options={[
            { value: "monthly", label: "Monthly", hint: "1 month", icon: <CalendarDays size={16} /> },
            { value: "quarterly", label: "Quarterly", hint: "3 months", icon: <CalendarDays size={16} /> },
            { value: "yearly", label: "Yearly", hint: "12 months", icon: <CalendarDays size={16} /> },
          ]} />'''),
    ('import { Check } from "lucide-react";', 'import { CalendarDays, Check } from "lucide-react";'),
], ('import { useToast } from "@/components/Toast";', SEL))
s = open("owner/packages/PackageForm.tsx", encoding="utf8").read()
s = re.sub(r'<label className="field">(\s*<span>Duration</span>)', r'<div className="field">\1', s)
s = s.replace('''          ]} />
          {errEl("duration")}
        </label>''', '''          ]} />
          {errEl("duration")}
        </div>''')
open("owner/packages/PackageForm.tsx", "w", encoding="utf8").write(s)

# Journey (server view)
edit("owner/simulator/journey/View.tsx", [
    ('''            <label className="field" htmlFor="j-pkg"><span>Plan</span>
              <select className="select" id="j-pkg" name="packageId" defaultValue={pkgs[0]?.id}>
                {pkgs.map((p) => <option key={p.id} value={p.id}>{p.name} · {fmtMoney(p.price)}</option>)}
              </select>
            </label>
            <label className="field" htmlFor="j-due"><span>Fee due in (demo)</span>
              <select className="select" id="j-due" name="dueIn" defaultValue="5">
                {[4, 5, 7, 10, 14].map((d) => <option key={d} value={d}>{d} days</option>)}
              </select>
            </label>''', '''            <div className="field"><span>Plan</span>
              <Select id="j-pkg" name="packageId" label="Plan" defaultValue={String(pkgs[0]?.id ?? "")}
                options={pkgs.map((p) => ({ value: String(p.id), label: p.name, hint: fmtMoney(p.price) }))} />
            </div>
            <div className="field"><span>Fee due in (demo)</span>
              <Select id="j-due" name="dueIn" label="Fee due in" defaultValue="5"
                options={[4, 5, 7, 10, 14].map((d) => ({ value: String(d), label: `${d} days` }))} />
            </div>'''),
    ('''                <label className="field" htmlFor="j-trainer"><span>Personal trainer</span>
                  <select className="select" id="j-trainer" name="trainerId" defaultValue={tr[0]?.id}>
                    {tr.map((t) => <option key={t.id} value={t.id}>{t.name} · {t.specialty}</option>)}
                  </select>
                </label>''', '''                <div className="field"><span>Personal trainer</span>
                  <Select id="j-trainer" name="trainerId" label="Personal trainer" defaultValue={String(tr[0]?.id ?? "")}
                    options={tr.map((t) => ({ value: String(t.id), label: t.name, hint: t.specialty }))} />
                </div>'''),
], ('import StepButton from "./StepButton";', SEL))

# Simulator "view as" picker
edit("owner/simulator/page.tsx", [
    ('''                  <select className="select" name="userId" defaultValue={appUser?.id ?? ""} required>
                    <option value="" disabled>Choose a trainer, member or client</option>
                    {appGroups.map(([label, list]) => list.length ? (
                      <optgroup key={label} label={label}>
                        {list.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </optgroup>
                    ) : null)}
                  </select>''', '''                  <Select name="userId" label="Person" placeholder="Choose a trainer, member or client" searchable defaultValue={appUser ? String(appUser.id) : ""}
                    options={appGroups.flatMap(([label, list]) => list.map((p) => ({ value: String(p.id), label: p.name, hint: String(label) })))} />'''),
], ('import TestForm from "./TestForm";', SEL))
s = open("owner/simulator/page.tsx", encoding="utf8").read()
s = s.replace('''                <label className="field">
                  <span>Person</span>''', '''                <div className="field">
                  <span>Person</span>''')
s = s.replace('''options={appGroups.flatMap(([label, list]) => list.map((p) => ({ value: String(p.id), label: p.name, hint: String(label) })))} />
                </label>''', '''options={appGroups.flatMap(([label, list]) => list.map((p) => ({ value: String(p.id), label: p.name, hint: String(label) })))} />
                </div>''')
open("owner/simulator/page.tsx", "w", encoding="utf8").write(s)

# Test form
s = open("owner/simulator/TestForm.tsx", encoding="utf8").read()
start = s.index('          <select className="select" name="userId"')
end = s.index("</select>", start) + len("</select>")
s = s[:start] + '''          <Select name="userId" label="Recipient" placeholder="Choose a person" searchable defaultValue={defaultUserId ? String(defaultUserId) : ""}
            options={GROUPS.flatMap(([role, label]) => people.filter((p) => p.role === role).map((p) => ({ value: String(p.id), label: p.name, hint: label })))} />''' + s[end:]
s = s.replace('''          <select className="select" name="template" value={template} onChange={(e) => setTemplate(e.target.value)}>
            {TEMPLATES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>''', '''          <Select name="template" label="Template" value={template} onChange={setTemplate} options={TEMPLATES.map(([v, l]) => ({ value: v, label: l }))} />''')
s = s.replace('import { useToast } from "@/components/Toast";', 'import { useToast } from "@/components/Toast";\n' + SEL, 1)
s = re.sub(r'<label className=\{?"?field"?\}?>(\s*<span>(Recipient|Template)</span>)', r'<div className="field">\1', s)
open("owner/simulator/TestForm.tsx", "w", encoding="utf8").write(s)

# Trainer: client picker
edit("trainer/plans/ClientPicker.tsx", [
    ('''      <select id="planClient" className="select" value={value}
        onChange={(e) => router.push(`/trainer/plans?member=${e.target.value}&week=${week}`)}>
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>''', '''      <Select id="planClient" label="Client" value={String(value)} onChange={(v) => router.push(`/trainer/plans?member=${v}&week=${week}`)}
        options={options.map((o) => ({ value: String(o.id), label: o.label }))} />'''),
], ('import { useRouter } from "next/navigation";', SEL))

# Trainer: video per exercise
edit("trainer/plans/DayEditor.tsx", [
    ('''                  <select className="select" name="ex_video" value={r.videoId} onChange={(e) => setRow(r.key, "videoId", e.target.value)}>
                    <option value="">No video</option>
                    {videos.map((v) => <option key={v.id} value={v.id}>{v.category} · {v.title}</option>)}
                  </select>''', '''                  <Select name="ex_video" label="Video" size="sm" value={String(r.videoId ?? "")} onChange={(v) => setRow(r.key, "videoId", v)}
                    options={[{ value: "", label: "No video" }, ...videos.map((v) => ({ value: String(v.id), label: v.title, hint: v.category }))]} />'''),
], ('import { saveDayAction } from "./actions";', SEL))
print("done")
