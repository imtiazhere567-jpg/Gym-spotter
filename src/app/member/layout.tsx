import { getDb } from "@/db";
import { getActing } from "@/lib/acting";
import MobileShell from "@/components/MobileShell";

export const dynamic = "force-dynamic";

export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const acting = await getActing(await getDb(), "member");
  return (
    <MobileShell acting={acting} tabs={[
      { href: "/member", label: "Home", icon: "home", exact: true },
      { href: "/member/fees", label: "Fees", icon: "fees" },
      { href: "/member/schedule", label: "Schedule", icon: "schedule" },
      { href: "/member/diet", label: "Diet", icon: "diet" },
    ]}>{children}</MobileShell>
  );
}
