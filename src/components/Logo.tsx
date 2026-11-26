export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#161B22" stroke="#30363D" />
      <path d="M16 30a16 16 0 0 1 32 0" fill="none" stroke="#C5F82A" strokeWidth="5" strokeLinecap="round" />
      <circle cx="32" cy="40" r="8" fill="#C5F82A" />
    </svg>
  );
}

export function Wordmark({ dark = true }: { dark?: boolean }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontFamily: "var(--f-display)", fontWeight: 700, fontSize: 22, letterSpacing: "-0.04em", color: dark ? "#fff" : "var(--ink-950)" }}>
      spotter<span className="pill">AI</span>
    </span>
  );
}

export function initials(name: string) {
  return name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
}

/** The gym's own logo if one was uploaded in Settings → Branding, otherwise the Spotter mark. */
export function GymLogo({ logo, size = 30, radius = 9 }: { logo?: string | null; size?: number; radius?: number }) {
  if (!logo) return <LogoMark size={size} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={logo} alt="Gym logo" width={size} height={size} style={{ width: size, height: size, objectFit: "contain", borderRadius: radius, background: "#fff", flex: "none" }} />;
}
