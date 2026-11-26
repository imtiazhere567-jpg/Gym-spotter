import Link from "next/link";
import type { Acting } from "@/lib/acting";
import TabBar, { type Tab } from "./TabBar";

/** Dark mobile app frame for /trainer, /member and /client. Shows a "Viewing as" strip when the owner is previewing. */
export default function MobileShell({ acting, tabs, children }: { acting: Acting; tabs: Tab[]; children: React.ReactNode }) {
  return (
    <div className="m-app">
      {acting.viewingAsOwner && (
        <div className="m-viewas">
          <span>Owner preview · viewing as <b>{acting.name}</b></span>
          <Link href="/owner/simulator">Back to simulator</Link>
        </div>
      )}
      {children}
      <TabBar tabs={tabs} />
    </div>
  );
}
