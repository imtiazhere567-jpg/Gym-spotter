"use client";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search } from "lucide-react";

export type DropdownOption<V extends string> = { value: V; label: string; hint?: string; icon?: React.ReactNode; disabled?: boolean };

/**
 * Branded single-select dropdown used everywhere instead of the browser's <select>.
 * - Menu renders in a portal with fixed positioning (never clipped by tables, drawers or panels).
 * - Long lists (> 7 options, or searchable) get a search box at the top.
 * - Keyboard: ↑/↓ move, Enter chooses, Esc closes, Home/End jump, type to search.
 */
export default function Dropdown<V extends string>({
  value, options, onChange, label, disabled, size = "sm", align = "left", placeholder, searchable, invalid, block, id: idProp,
}: {
  value: V; options: DropdownOption<V>[]; onChange: (v: V) => void; label: string; disabled?: boolean;
  size?: "sm" | "md"; align?: "left" | "right"; placeholder?: string; searchable?: boolean; invalid?: boolean; block?: boolean; id?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [q, setQ] = useState("");
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxH: number; up: boolean } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const autoId = useId();
  const id = idProp ?? autoId;
  const withSearch = searchable ?? options.length > 7;
  const current = options.find((o) => o.value === value);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? options.filter((o) => o.label.toLowerCase().includes(s) || (o.hint ?? "").toLowerCase().includes(s)) : options;
  }, [q, options]);

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const want = Math.min(360, shown.length * 46 + (withSearch ? 56 : 12));
    const below = window.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    const up = below < Math.min(want, 240) && above > below;
    const maxH = Math.max(160, Math.min(360, up ? above : below));
    const width = Math.max(r.width, 240);
    const left = align === "right" ? Math.max(8, r.right - width) : Math.min(r.left, window.innerWidth - width - 8);
    setPos({ top: up ? r.top - Math.min(want, maxH) - 6 : r.bottom + 6, left, width, maxH, up });
  }, [shown.length, withSearch, align]);

  useLayoutEffect(() => { if (open) place(); }, [open, place]);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!btn.current?.contains(e.target as Node) && !menu.current?.contains(e.target as Node)) setOpen(false);
    };
    const onMove = (e: Event) => { if (!menu.current?.contains(e.target as Node)) place(); };
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", place);
    (withSearch ? search.current : menu.current)?.focus();
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", place);
    };
  }, [open, place, withSearch]);
  useEffect(() => {
    if (open) document.getElementById(`${id}-opt-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, open, id]);

  const openMenu = () => {
    if (disabled) return;
    setQ("");
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const choose = (o?: DropdownOption<V>) => {
    if (!o || o.disabled) return;
    onChange(o.value);
    setOpen(false);
    btn.current?.focus();
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(shown.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === "Home" && !withSearch) { e.preventDefault(); setActive(0); }
    else if (e.key === "End" && !withSearch) { e.preventDefault(); setActive(shown.length - 1); }
    else if (e.key === "Enter") { e.preventDefault(); choose(shown[active]); }
    else if (e.key === " " && !withSearch) { e.preventDefault(); choose(shown[active]); }
    else if (e.key === "Escape" || e.key === "Tab") { setOpen(false); btn.current?.focus(); }
  };

  return (
    <>
      <button
        ref={btn} id={id} type="button" disabled={disabled}
        className={`dd-btn dd-${size}${open ? " dd-open" : ""}${invalid ? " dd-bad" : ""}${block ? " dd-block" : ""}${current ? "" : " dd-empty"}`}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? `${id}-list` : undefined} aria-label={`${label}: ${current?.label ?? placeholder ?? "none"}`}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={(e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); openMenu(); } }}
      >
        {current?.icon && <span className="dd-ic">{current.icon}</span>}
        <span className="dd-val">{current?.label ?? placeholder ?? "Choose…"}</span>
        <ChevronDown size={15} className="dd-chev" aria-hidden="true" />
      </button>
      {open && pos && createPortal(
        <div ref={menu} className={`dd-menu ${pos.up ? "dd-up" : ""}`} style={{ top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxH }} tabIndex={-1} onKeyDown={onKey}>
          {withSearch && (
            <label className="dd-search">
              <Search size={15} aria-hidden="true" />
              <input ref={search} value={q} onChange={(e) => { setQ(e.target.value); setActive(0); }} placeholder={`Search ${label.toLowerCase()}…`} aria-label={`Search ${label}`}
                aria-controls={`${id}-list`} aria-activedescendant={shown[active] ? `${id}-opt-${active}` : undefined} />
            </label>
          )}
          <ul id={`${id}-list`} role="listbox" aria-label={label} className="dd-list">
            {shown.length === 0 && <li className="dd-none">No matches for &ldquo;{q}&rdquo;</li>}
            {shown.map((o, i) => (
              <li
                key={o.value || "__empty"} id={`${id}-opt-${i}`} role="option" aria-selected={o.value === value} aria-disabled={o.disabled}
                className={`dd-opt${i === active ? " dd-active" : ""}${o.value === value ? " dd-sel" : ""}${o.disabled ? " dd-dis" : ""}${o.icon ? "" : " dd-noicon"}`}
                onMouseEnter={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(o)}
              >
                {o.icon && <span className="dd-oic">{o.icon}</span>}
                <span className="dd-otext"><b>{o.label}</b>{o.hint && <small>{o.hint}</small>}</span>
                {o.value === value ? <Check size={16} className="dd-check" aria-hidden="true" /> : <span />}
              </li>
            ))}
          </ul>
        </div>,
        document.body,
      )}
    </>
  );
}
