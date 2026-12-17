"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import Dropdown from "./Dropdown";

export type ChoiceOption = { value: string; label: string; count?: number; hint?: string; href?: string; icon?: React.ReactNode };

/**
 * Phone-only dropdown that stands in for a row of chips or tabs (the same pattern as our other systems).
 * Put it next to the chip row and give the chip row the `hide-m` class: below 640px the chips hide and this shows.
 * Options with `href` navigate; otherwise `onChange` is called.
 */
export default function MobileChoice({ label, options, value, onChange, className = "" }: {
  label: string;
  options: ChoiceOption[];
  value: string;
  onChange?: (v: string) => void;
  className?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className={`m-only m-choice${pending ? " is-busy" : ""} ${className}`}>
      <Dropdown
        block size="md" label={label} value={value} searchable={false}
        options={options.map((o) => ({ value: o.value, label: o.count == null ? o.label : `${o.label} (${o.count})`, hint: o.hint, icon: o.icon }))}
        onChange={(v) => {
          const href = options.find((o) => o.value === v)?.href;
          if (href) start(() => router.push(href, { scroll: false }));
          else onChange?.(v);
        }}
      />
    </div>
  );
}
