"use client";
import { Printer } from "lucide-react";

export default function PrintButton({ className = "btn btn-ink btn-sm" }: { className?: string }) {
  return (
    <button type="button" className={className} onClick={() => window.print()}>
      <Printer size={15} aria-hidden="true" />Print receipt
    </button>
  );
}
