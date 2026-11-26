"use client";
import { useRouter } from "next/navigation";
import Select from "@/components/Select";

/** Client select that navigates to that client's plan for the same week. */
export default function ClientPicker({ options, value, week }: { options: { id: number; label: string }[]; value: number; week: string }) {
  const router = useRouter();
  return (
    <>
      <label htmlFor="planClient" className="label" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Client</label>
      <Select id="planClient" label="Client" value={String(value)} onChange={(v) => router.push(`/trainer/plans?member=${v}&week=${week}`)}
        options={options.map((o) => ({ value: String(o.id), label: o.label }))} />
    </>
  );
}
