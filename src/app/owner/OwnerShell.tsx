"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";

/**
 * The owner frame. On a computer the menu is a fixed sidebar. On a phone or tablet it becomes a top bar
 * (menu button + logo) and the sidebar slides in from the left, the same pattern as our other systems.
 * It closes when a page is chosen, on Escape, or when the dimmed page is tapped.
 */
export default function OwnerShell({ brand, overdue, sidebar, children }: { brand: React.ReactNode; overdue: number; sidebar: React.ReactNode; children: React.ReactNode }) {
  const path = usePathname();
  // Remember which page the menu was opened on, so choosing a page closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  const menuBtn = useRef<HTMLButtonElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);

  const close = () => { setOpenOn(null); menuBtn.current?.focus(); };

  useEffect(() => {
    if (!open) return;
    const f = requestAnimationFrame(() => closeBtn.current?.focus());
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => { cancelAnimationFrame(f); document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div className="owner">
      <header className="owner-top">
        <button ref={menuBtn} type="button" className="owner-menu-btn" aria-expanded={open} aria-controls="owner-nav" onClick={() => setOpenOn(path)}>
          <Menu size={24} aria-hidden="true" />
          <span className="sr-only">Open menu{overdue > 0 ? `, ${overdue} overdue` : ""}</span>
          {overdue > 0 && <span className="owner-menu-count" aria-hidden="true">{overdue > 99 ? "99+" : overdue}</span>}
        </button>
        <div className="owner-top-brand">{brand}</div>
      </header>

      {open && <div className="owner-scrim" aria-hidden="true" onClick={close} />}

      <aside id="owner-nav" className={`owner-side${open ? " is-open" : ""}`} aria-label="Menu">
        <button ref={closeBtn} type="button" className="owner-close-btn" onClick={close} aria-label="Close menu"><X size={20} /></button>
        {sidebar}
      </aside>
      <div className="owner-main">{children}</div>
    </div>
  );
}
