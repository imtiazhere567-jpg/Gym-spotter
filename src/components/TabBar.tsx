"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Clapperboard, ClipboardList, Home, LineChart, Receipt, Salad, Users, ListChecks } from "lucide-react";

const ICONS = { home: Home, fees: Receipt, schedule: CalendarDays, diet: Salad, videos: Clapperboard, plan: ListChecks, progress: LineChart, clients: Users, plans: ClipboardList, reviews: LineChart };
export type Tab = { href: string; label: string; icon: keyof typeof ICONS; exact?: boolean };

export default function TabBar({ tabs }: { tabs: Tab[] }) {
  const path = usePathname();
  return (
    <nav className="m-tabbar" aria-label="App">
      {tabs.map((t) => {
        const Icon = ICONS[t.icon];
        const on = t.exact ? path === t.href : path === t.href || path.startsWith(t.href + "/");
        return (
          <Link key={t.href} href={t.href} className={on ? "on" : ""} aria-current={on ? "page" : undefined}>
            <Icon size={20} strokeWidth={1.75} />
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
