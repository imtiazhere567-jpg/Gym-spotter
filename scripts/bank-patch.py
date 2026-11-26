"""One-off: bank transfer details (settings + pop-up) and labels."""
import os
os.chdir(os.path.join(os.path.dirname(__file__), ".."))

def edit(p, pairs):
    s = open(p, encoding="utf8").read()
    for a, b in pairs:
        if a not in s:
            print("NO MATCH", p, a[:80])
        s = s.replace(a, b, 1)
    open(p, "w", encoding="utf8").write(s)

edit("src/lib/settings.ts", [
    ('export type PaymentSettings = { methods: Record<PayMethod, boolean>; invoicePrefix: string; receiptFooter: string };',
     'export type BankDetails = { accountName: string; bankName: string; accountNumber: string; routingNumber: string; note: string };\nexport type PaymentSettings = { methods: Record<PayMethod, boolean>; invoicePrefix: string; receiptFooter: string; bank: BankDetails };'),
    ('invoicePrefix: "INV", receiptFooter: "Thanks for training with us. See you on the floor!" },',
     'invoicePrefix: "INV", receiptFooter: "Thanks for training with us. See you on the floor!", bank: { accountName: "", bankName: "", accountNumber: "", routingNumber: "", note: "" } },'),
    ('''    return { methods, invoicePrefix: prefix || d.invoicePrefix, receiptFooter: str(o.receiptFooter, d.receiptFooter, 200) };''',
     '''    const b = obj(o.bank);
    const bank = {
      accountName: str(b.accountName, "", 80), bankName: str(b.bankName, "", 80),
      accountNumber: str(b.accountNumber, "", 20).replace(/[^\\d]/g, ""), routingNumber: str(b.routingNumber, "", 12).replace(/[^\\d]/g, ""),
      note: str(b.note, "", 160),
    };
    // Bank transfer can only be on when the details are complete.
    if (methods.bank && !(bank.accountName && bank.bankName && bank.accountNumber.length >= 4)) methods.bank = false;
    return { methods, invoicePrefix: prefix || d.invoicePrefix, receiptFooter: str(o.receiptFooter, d.receiptFooter, 200), bank };'''),
])

edit("src/app/owner/settings/actions.ts", [
    ('''  const db = await getDb();
  await saveSetting(db, "payments", { methods, invoicePrefix, receiptFooter: txt(f, "receiptFooter").slice(0, 200) });''',
     '''  const bank = {
    accountName: txt(f, "bank_accountName"), bankName: txt(f, "bank_bankName"),
    accountNumber: txt(f, "bank_accountNumber").replace(/\\D/g, ""), routingNumber: txt(f, "bank_routingNumber").replace(/\\D/g, ""), note: txt(f, "bank_note"),
  };
  if (methods.bank) {
    if (bank.accountName.length < 2 || bank.bankName.length < 2) return { error: "Bank transfer: add the account name and bank name." };
    if (bank.accountNumber.length < 4 || bank.accountNumber.length > 17) return { error: "Bank transfer: the account number should be 4–17 digits." };
    if (bank.routingNumber && bank.routingNumber.length !== 9) return { error: "Bank transfer: the routing number has 9 digits." };
  }
  const db = await getDb();
  await saveSetting(db, "payments", { methods, invoicePrefix, receiptFooter: txt(f, "receiptFooter").slice(0, 200), bank });'''),
])

# Payments form: bank dialog
edit("src/app/owner/settings/SettingsForms.tsx", [
    ('''export function PaymentsForm({ value }: { value: PaymentSettings }) {
  const { state, formAction, pending } = useSave(savePaymentsAction);
  const [p, setP] = useState(value);
  return (''', '''function BankDialog({ value, onSave, onCancel }: { value: PaymentSettings["bank"]; onSave: (b: PaymentSettings["bank"]) => void; onCancel: () => void }) {
  const [b, setB] = useState(value);
  const [err, setErr] = useState("");
  const set = (k: keyof PaymentSettings["bank"], v: string) => setB((x) => ({ ...x, [k]: v }));
  const save = () => {
    const acct = b.accountNumber.replace(/\\D/g, ""), rout = b.routingNumber.replace(/\\D/g, "");
    if (b.accountName.trim().length < 2 || b.bankName.trim().length < 2) return setErr("Add the account name and bank name.");
    if (acct.length < 4 || acct.length > 17) return setErr("The account number should be 4–17 digits.");
    if (rout && rout.length !== 9) return setErr("The routing number has 9 digits.");
    onSave({ ...b, accountNumber: acct, routingNumber: rout });
  };
  return (
    <>
      <div className="scrim cf-scrim" onClick={onCancel} />
      <div className="cf" role="dialog" aria-modal="true" aria-labelledby="bank-title" style={{ width: "min(480px, calc(100vw - 32px))" }}>
        <span className="cf-ic cf-danger"><Landmark size={22} /></span>
        <h2 id="bank-title">Bank details for transfers</h2>
        <p>Members see these on their invoice when they choose bank transfer. Staff confirm the payment once it arrives.</p>
        {err && <div className={s.err} role="alert">{err}</div>}
        <div className={s.row2}>
          <label className="field"><span>Account name</span><input className="input" value={b.accountName} onChange={(e) => set("accountName", e.target.value)} placeholder="Spotter Fitness LLC" autoFocus /></label>
          <label className="field"><span>Bank name</span><input className="input" value={b.bankName} onChange={(e) => set("bankName", e.target.value)} placeholder="Chase Bank" /></label>
          <label className="field"><span>Account number</span><input className="input num" inputMode="numeric" value={b.accountNumber} onChange={(e) => set("accountNumber", e.target.value)} placeholder="000123456789" /></label>
          <label className="field"><span>Routing number <em className={s.opt}>optional</em></span><input className="input num" inputMode="numeric" value={b.routingNumber} onChange={(e) => set("routingNumber", e.target.value)} placeholder="021000021" /></label>
        </div>
        <label className="field"><span>Note for members <em className={s.opt}>optional</em></span><input className="input" value={b.note} onChange={(e) => set("note", e.target.value)} placeholder="Use your invoice number as the reference." /></label>
        <div className="cf-actions">
          <button type="button" className="btn btn-s" onClick={onCancel}>Cancel</button>
          <button type="button" className="btn btn-ink cf-go" onClick={save}>Save bank details</button>
        </div>
      </div>
    </>
  );
}

export function PaymentsForm({ value }: { value: PaymentSettings }) {
  const { state, formAction, pending } = useSave(savePaymentsAction);
  const [p, setP] = useState(value);
  const [bankOpen, setBankOpen] = useState(false);
  const bankReady = !!(p.bank.accountName && p.bank.bankName && p.bank.accountNumber);
  return ('''),
    ('''          {METHODS.map((m) => (
            <Switch key={m.key} name={`m_${m.key}`} checked={p.methods[m.key]} onChange={(v) => setP({ ...p, methods: { ...p.methods, [m.key]: v } })}
              icon={m.icon} title={m.title} desc={m.desc} />
          ))}
        </div>
      </div>''', '''          {METHODS.map((m) => (
            <Switch key={m.key} name={`m_${m.key}`} checked={p.methods[m.key]}
              onChange={(v) => { if (m.key === "bank" && v && !bankReady) { setBankOpen(true); return; } setP({ ...p, methods: { ...p.methods, [m.key]: v } }); }}
              icon={m.icon} title={m.title} desc={m.desc} />
          ))}
        </div>
        {(["accountName", "bankName", "accountNumber", "routingNumber", "note"] as const).map((k) => <input key={k} type="hidden" name={`bank_${k}`} value={p.bank[k]} />)}
        {p.methods.bank && bankReady && (
          <div className={s.bankCard}>
            <span className={s.swIc}><Landmark size={18} /></span>
            <div><b>{p.bank.bankName} · {p.bank.accountName}</b><small className="num">Account ••••{p.bank.accountNumber.slice(-4)}{p.bank.routingNumber ? ` · Routing ${p.bank.routingNumber}` : ""}</small></div>
            <button type="button" className="btn btn-s btn-sm" onClick={() => setBankOpen(true)}>Edit details</button>
          </div>
        )}
        {bankOpen && (
          <BankDialog value={p.bank} onCancel={() => setBankOpen(false)}
            onSave={(bank) => { setP({ ...p, bank, methods: { ...p.methods, bank: true } }); setBankOpen(false); }} />
        )}
      </div>'''),
])
css = open("src/app/owner/settings/settings.module.css", encoding="utf8").read()
if ".bankCard" not in css:
    css += """
.bankCard { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 12px 14px; border: 1.5px solid var(--volt-700); background: var(--volt-50); border-radius: 12px; }
.bankCard small { display: block; color: var(--muted); font-size: 12px; }
.opt { font-style: normal; font-weight: 500; font-size: 11px; color: var(--muted); background: var(--soft); border-radius: 999px; padding: 1px 7px; margin-left: 4px; }
"""
    open("src/app/owner/settings/settings.module.css", "w", encoding="utf8").write(css)

for p in ["src/app/owner/messages/labels.ts"]:
    edit(p, [('  fee_manual: ["Manual reminder", "b-pend"],', '  fee_manual: ["Manual reminder", "b-pend"],\n  fee_before: ["Fee reminder", "b-pend"],\n  bank_claim: ["Bank transfer", "b-info"],')])
edit("src/app/owner/_lib/queries.ts", [
    ('  welcome: "Welcome",\n', '  welcome: "Welcome",\n  fee_before: "Fee reminder",\n  bank_claim: "Bank transfer",\n'),
    ('  welcome: "Welcome / registration",\n', '  welcome: "Welcome / registration",\n  fee_before: "Fee reminder (days before)",\n  bank_claim: "Bank transfer sent",\n'),
])
print("done")
