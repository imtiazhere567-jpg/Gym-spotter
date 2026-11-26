"use client";
import { useTransition } from "react";
import { useToast } from "@/components/Toast";
import { jumpToPt, jumpToStep, payJourney, sendDietPlan } from "./actions";

type Base = { memberId: number; label: string; variant?: "p" | "ink" | "s"; disabled?: boolean };
type Props =
  | (Base & { kind: "jump"; step: "before" | "due" | "after" })
  | (Base & { kind: "pay"; method: "cash" | "online" })
  | (Base & { kind: "diet" })
  | (Base & { kind: "pt"; which: "before" | "after" | "meal" });

export default function StepButton(props: Props) {
  const [pending, start] = useTransition();
  const toast = useToast();
  const run = () =>
    start(async () => {
      const r =
        props.kind === "jump" ? await jumpToStep(props.memberId, props.step)
        : props.kind === "pay" ? await payJourney(props.memberId, props.method)
        : props.kind === "diet" ? await sendDietPlan(props.memberId)
        : await jumpToPt(props.memberId, props.which);
      toast(r.message);
    });
  return (
    <button type="button" className={`btn btn-sm btn-${props.variant ?? "s"}`} onClick={run} disabled={pending || props.disabled}>
      {pending ? "Working…" : props.label}
    </button>
  );
}
