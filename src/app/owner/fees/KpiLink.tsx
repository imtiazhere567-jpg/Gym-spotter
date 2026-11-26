"use client";
import { useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";

/**
 * A whole KPI card that filters the payments table below.
 * Keeps the current page on screen while loading (no full-page skeleton), shows "Loading…" in the card,
 * then scrolls the table into view.
 */
export default function KpiLink({ href, className, children }: { href: string; className: string; children: React.ReactNode }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const wanted = useRef(false);

  useEffect(() => {
    if (!pending && wanted.current) {
      wanted.current = false;
      document.getElementById("payments")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [pending]);

  return (
    <a
      href={href}
      className={`${className}${pending ? " is-loading" : ""}`}
      aria-busy={pending}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // let "open in new tab" work
        e.preventDefault();
        wanted.current = true;
        start(() => router.push(href, { scroll: false }));
      }}
    >
      {children}
      {pending && <span className="kpi-loading" aria-hidden="true">Loading…</span>}
    </a>
  );
}
