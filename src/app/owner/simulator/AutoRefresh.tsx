"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Re-fetches the simulator every few seconds so new messages appear without a reload. Pauses while the tab is hidden. */
export default function AutoRefresh({ ms = 4000 }: { ms?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, ms);
    return () => clearInterval(id);
  }, [router, ms]);
  return null;
}
