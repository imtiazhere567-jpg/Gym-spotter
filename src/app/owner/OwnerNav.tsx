"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarClock, Clapperboard, Dumbbell, LayoutDashboard, MessageSquareText, MonitorSmartphone, Package, Receipt, Smartphone, Plug, Settings, TabletSmartphone, Users } from "lucide-react";

const MAIN = [
  { href: "/owner", label: "Dashboard", Icon: LayoutDashboard, exact: true },
  { href: "/owner/members", label: "Members", Icon: Users },
  { href: "/owner/fees", label: "Fees & invoices", Icon: Receipt, countKey: "overdue" as const },
  { href: "/owner/sessions", label: "PT sessions", Icon: CalendarClock },
  { href: "/owner/trainers", label: "Trainers", Icon: Dumbbell },
  { href: "/owner/online", label: "Online clients", Icon: MonitorSmartphone },
  { href: "/owner/videos", label: "Video library", Icon: Clapperboard },
  { href: "/owner/packages", label: "Packages", Icon: Package },
];
const AUTO = [
  { href: "/owner/messages", label: "Messages", Icon: MessageSquareText },
  { href: "/owner/simulator", label: "Simulator", Icon: Smartphone },
  { href: "/phone", label: "Mobile simulator", Icon: TabletSmartphone },
];
const SETUP = [
  { href: "/owner/integrations", label: "Connect apps", Icon: Plug },
  { href: "/owner/settings", label: "Settings", Icon: Settings },
];

export default function OwnerNav({ overdue }: { overdue: number }) {
  const path = usePathname();
  const on = (href: string, exact?: boolean) => (exact ? path === href : path === href || path.startsWith(href + "/"));
  return (
    <nav className="owner-nav" aria-label="Main">
      {MAIN.map(({ href, label, Icon, exact, countKey }) => (
        <Link key={href} href={href} className={on(href, exact) ? "on" : ""}>
          <Icon size={18} strokeWidth={1.75} />{label}
          {countKey && overdue > 0 && <span className="count">{overdue}</span>}
        </Link>
      ))}
      <span className="navlabel">Automation</span>
      {AUTO.map(({ href, label, Icon }) => (
        <Link key={href} href={href} className={on(href) ? "on" : ""}><Icon size={18} strokeWidth={1.75} />{label}</Link>
      ))}
      <span className="navlabel">Setup</span>
      {SETUP.map(({ href, label, Icon }) => (
        <Link key={href} href={href} className={on(href) ? "on" : ""}><Icon size={18} strokeWidth={1.75} />{label}</Link>
      ))}
    </nav>
  );
}
