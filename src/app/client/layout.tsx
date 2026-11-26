import { getDb } from "@/db";
import { getActing } from "@/lib/acting";
import MobileShell from "@/components/MobileShell";

export const dynamic = "force-dynamic";

export default async function ClientLayout({ children }: { children: React.ReactNode }) {
  const acting = await getActing(await getDb(), "client");
  return (
    <MobileShell acting={acting} tabs={[
      { href: "/client", label: "Home", icon: "home", exact: true },
      { href: "/client/videos", label: "Videos", icon: "videos" },
      { href: "/client/plan", label: "Plan", icon: "plan" },
      { href: "/client/progress", label: "Progress", icon: "progress" },
    ]}>{children}</MobileShell>
  );
}
