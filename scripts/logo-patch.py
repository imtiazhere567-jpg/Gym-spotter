"""One-off: custom gym logo (Settings → Branding) shown in sidebar, login, bill, receipt and /phone."""
import os
os.chdir(os.path.join(os.path.dirname(__file__), ".."))

def edit(p, pairs):
    s = open(p, encoding="utf8").read()
    for a, b in pairs:
        if a not in s:
            print("NO MATCH", p, a[:80])
        s = s.replace(a, b, 1)
    open(p, "w", encoding="utf8").write(s)

# settings: branding.logo
edit("src/lib/settings.ts", [
    ("export type Branding = { senderName: string };", "export type Branding = { senderName: string; logo: string };"),
    ('  branding: { senderName: "Spotter Fitness" },', '  branding: { senderName: "Spotter Fitness", logo: "" },'),
    ('''    return { senderName: str(o.senderName, d.senderName, 40) || d.senderName };''',
     '''    const logo = typeof o.logo === "string" && /^data:image\\/(png|jpeg|webp|svg\\+xml);base64,[A-Za-z0-9+/=]+$/.test(o.logo) && o.logo.length <= 400_000 ? o.logo : "";
    return { senderName: str(o.senderName, d.senderName, 40) || d.senderName, logo };'''),
])
s = open("src/lib/settings.ts", encoding="utf8").read()
s += '''
/** The gym's uploaded logo (data URL) or "" for the Spotter mark. */
export async function getLogo(db: DB): Promise<string> {
  return (await getSetting(db, "branding")).logo;
}
'''
open("src/lib/settings.ts", "w", encoding="utf8").write(s)

edit("src/app/owner/settings/actions.ts", [
    ('''  const prev = await getSetting(db, "branding");
  await saveSetting(db, "branding", { ...prev, senderName });''', '''  const prev = await getSetting(db, "branding");
  const logo = txt(f, "logo");
  if (logo && (!/^data:image\\/(png|jpeg|webp|svg\\+xml);base64,/.test(logo) || logo.length > 400_000)) return { error: "The logo must be a PNG, JPG, WebP or SVG under 300 KB." };
  await saveSetting(db, "branding", { ...prev, senderName, logo });
  revalidatePath("/", "layout");'''),
])

# Logo component
s = open("src/components/Logo.tsx", encoding="utf8").read()
s += '''
/** The gym's own logo if one was uploaded in Settings → Branding, otherwise the Spotter mark. */
export function GymLogo({ logo, size = 30, radius = 9 }: { logo?: string | null; size?: number; radius?: number }) {
  if (!logo) return <LogoMark size={size} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={logo} alt="Gym logo" width={size} height={size} style={{ width: size, height: size, objectFit: "contain", borderRadius: radius, background: "#fff", flex: "none" }} />;
}
'''
open("src/components/Logo.tsx", "w", encoding="utf8").write(s)

# Owner sidebar
edit("src/app/owner/layout.tsx", [
    ('import { LogoMark } from "@/components/Logo";', 'import { GymLogo } from "@/components/Logo";\nimport { getLogo } from "@/lib/settings";'),
    ('  const gym = await db.query.gyms.findFirst();', '  const gym = await db.query.gyms.findFirst();\n  const logo = await getLogo(db);'),
    ('<Link href="/owner" className="brand"><LogoMark /><b>spotter</b><span className="pill">AI</span></Link>',
     '<Link href="/owner" className="brand"><GymLogo logo={logo} />{logo ? <b style={{ fontSize: 17 }}>{gym?.name ?? "Spotter Fitness"}</b> : <><b>spotter</b><span className="pill">AI</span></>}</Link>'),
])

# Login page (now reads the logo, so it renders on request)
edit("src/app/login/page.tsx", [
    ('import { LogoMark, Wordmark } from "@/components/Logo";', 'import { GymLogo, Wordmark } from "@/components/Logo";\nimport { getDb } from "@/db";\nimport { getLogo } from "@/lib/settings";'),
    ('export default function LoginPage() {', 'export const dynamic = "force-dynamic";\n\nexport default async function LoginPage() {\n  const db = await getDb();\n  const logo = await getLogo(db);\n  const gym = await db.query.gyms.findFirst();'),
    ('<div className={s.brandTop}><LogoMark size={36} /><Wordmark /></div>',
     '<div className={s.brandTop}><GymLogo logo={logo} size={40} radius={12} />{logo ? <b style={{ font: "700 22px var(--f-display)" }}>{gym?.name ?? "Spotter Fitness"}</b> : <Wordmark />}</div>'),
])

# /phone header
edit("src/app/phone/page.tsx", [
    ('import { LogoMark } from "@/components/Logo";', 'import { GymLogo } from "@/components/Logo";\nimport { getLogo } from "@/lib/settings";'),
    ('  const now = await getNow(db);', '  const now = await getNow(db);\n  const logo = await getLogo(db);'),
    ('<LogoMark size={28} /><b>spotter</b><span className="pill">AI</span>', '<GymLogo logo={logo} size={28} /><b>spotter</b><span className="pill">AI</span>'),
])

# Bill page
edit("src/app/bill/[id]/page.tsx", [
    ('import { Wordmark } from "@/components/Logo";', 'import { GymLogo, Wordmark } from "@/components/Logo";'),
    ('          <Wordmark dark={false} />', '          {cfg.branding.logo ? <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><GymLogo logo={cfg.branding.logo} size={32} /><b>{gym?.name ?? "Spotter Fitness"}</b></span> : <Wordmark dark={false} />}'),
])

# Receipt: logo in the data + header
edit("src/app/invoice/data.ts", [
    ("  gymAddress: string;", "  gymAddress: string;\n  logo: string;"),
    ('    gymAddress: gym?.address ?? "Atlantic Ave, Brooklyn, NY",', '    gymAddress: gym?.address ?? "Atlantic Ave, Brooklyn, NY",\n    logo: await (await import("@/lib/settings")).getLogo(db),'),
])
edit("src/app/invoice/Receipt.tsx", [
    ('''          <div className={styles.wm}>
            <svg width="28" height="28" viewBox="0 0 64 64" aria-hidden="true">''', '''          {r.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <div className={styles.wm}><img src={r.logo} alt="Gym logo" width={28} height={28} style={{ objectFit: "contain", borderRadius: 7 }} /><b>{r.gymName}</b></div>
          ) : (
          <div className={styles.wm}>
            <svg width="28" height="28" viewBox="0 0 64 64" aria-hidden="true">'''),
    ('''            <b>spotter</b><span className="pill">AI</span>
          </div>''', '''            <b>spotter</b><span className="pill">AI</span>
          </div>
          )}'''),
])

# Branding form: upload
edit("src/app/owner/settings/SettingsForms.tsx", [
    ('''export function BrandingForm({ value }: { value: Branding }) {
  const { state, formAction, pending } = useSave(saveBrandingAction);
  const [sender, setSender] = useState(value.senderName);''', '''/** Read an image file, shrink it to fit 256×256 (SVG kept as is) and return a data URL. */
async function toLogoDataUrl(file: File): Promise<string> {
  const raw = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(file); });
  if (file.type === "image/svg+xml") return raw;
  const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = raw; });
  const scale = Math.min(1, 256 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * scale)); c.height = Math.max(1, Math.round(img.height * scale));
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}

export function BrandingForm({ value }: { value: Branding }) {
  const { state, formAction, pending } = useSave(saveBrandingAction);
  const [sender, setSender] = useState(value.senderName);
  const [logo, setLogo] = useState(value.logo);
  const [logoErr, setLogoErr] = useState("");
  const pick = async (file?: File | null) => {
    setLogoErr("");
    if (!file) return;
    if (!/^image\\/(png|jpeg|webp|svg\\+xml)$/.test(file.type)) return setLogoErr("Use a PNG, JPG, WebP or SVG image.");
    if (file.size > 5_000_000) return setLogoErr("That image is over 5 MB. Try a smaller one.");
    try {
      const url = await toLogoDataUrl(file);
      if (url.length > 400_000) return setLogoErr("That logo is still too big after resizing. Try a simpler image.");
      setLogo(url);
    } catch { setLogoErr("Couldn't read that image. Try another file."); }
  };'''),
    ('''        <span className={s.groupT}>Logo</span>
        <div className={s.logoBox}>
          <div className={s.logoDark}><LogoMark size={36} /><Wordmark /></div>
          <div className={s.logoLight}><LogoMark size={36} /><Wordmark dark={false} /></div>
        </div>''', '''        <span className={s.groupT}>Logo</span>
        <input type="hidden" name="logo" value={logo} />
        <div className={s.logoBox}>
          <div className={s.logoDark}>{logo ? <GymLogo logo={logo} size={40} /> : <><LogoMark size={36} /><Wordmark /></>}</div>
          <div className={s.logoLight}>{logo ? <GymLogo logo={logo} size={40} /> : <><LogoMark size={36} /><Wordmark dark={false} /></>}</div>
        </div>
        <label className={s.drop} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void pick(e.dataTransfer.files?.[0]); }}>
          <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={(e) => void pick(e.target.files?.[0])} />
          <span className={s.swIc}><Palette size={18} /></span>
          <span><b>{logo ? "Change logo" : "Upload your logo"}</b><small>PNG, JPG, WebP or SVG · square works best · resized to 256 px</small></span>
        </label>
        {logoErr && <span className="error">{logoErr}</span>}
        {logo && <button type="button" className="btn btn-s btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => setLogo("")}>Remove logo · use the Spotter mark</button>}
        <span className={s.hint}>Shows in the sidebar, login page, invoices, receipts and the mobile simulator. Remember to save.</span>'''),
    ('import { LogoMark, Wordmark } from "@/components/Logo";', 'import { GymLogo, LogoMark, Wordmark } from "@/components/Logo";'),
])
css = open("src/app/owner/settings/settings.module.css", encoding="utf8").read()
if ".drop" not in css:
    css += """
.drop { position: relative; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 12px; align-items: center; padding: 14px; border: 1.5px dashed #C9D1BE; border-radius: 12px; background: var(--bg); cursor: pointer; }
.drop:hover, .drop:focus-within { border-color: var(--volt-700); background: var(--volt-50); }
.drop input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.drop small { display: block; font-size: 12px; color: var(--muted); }
"""
    open("src/app/owner/settings/settings.module.css", "w", encoding="utf8").write(css)
print("done")
