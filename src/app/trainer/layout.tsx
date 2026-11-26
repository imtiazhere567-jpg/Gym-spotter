import { getDb } from "@/db";
import { getActing } from "@/lib/acting";
import MobileShell from "@/components/MobileShell";

export const dynamic = "force-dynamic";

export default async function TrainerLayout({ children }: { children: React.ReactNode }) {
  const acting = await getActing(await getDb(), "trainer");
  return (
    <MobileShell acting={acting} tabs={[
      { href: "/trainer", label: "Today", icon: "home", exact: true },
      { href: "/trainer/clients", label: "Clients", icon: "clients" },
      { href: "/trainer/plans", label: "Plans", icon: "plans" },
      { href: "/trainer/reviews", label: "Reviews", icon: "reviews" },
    ]}>{children}</MobileShell>
  );
}
