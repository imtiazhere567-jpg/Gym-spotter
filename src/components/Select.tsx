"use client";
import { useState } from "react";
import Dropdown, { type DropdownOption } from "./Dropdown";

/**
 * Drop-in replacement for <select> inside forms: branded dropdown + a hidden input with the same `name`,
 * so server actions and GET forms keep working. Controlled (value/onChange) or uncontrolled (defaultValue).
 * `submitOnChange` submits the surrounding form right after a pick (for filter bars).
 */
export default function Select({
  name, options, defaultValue = "", value, onChange, label, placeholder, size = "md", block = true, searchable, invalid, disabled, id, submitOnChange,
}: {
  name?: string; options: DropdownOption<string>[]; defaultValue?: string; value?: string; onChange?: (v: string) => void;
  label: string; placeholder?: string; size?: "sm" | "md"; block?: boolean; searchable?: boolean; invalid?: boolean; disabled?: boolean; id?: string; submitOnChange?: boolean;
}) {
  const [inner, setInner] = useState(defaultValue);
  const v = value ?? inner;
  return (
    <span className={`sel${block ? " sel-block" : ""}`}>
      {name && <input type="hidden" name={name} value={v} />}
      <Dropdown
        id={id} label={label} value={v} options={options} placeholder={placeholder} size={size} block={block}
        searchable={searchable} invalid={invalid} disabled={disabled}
        onChange={(nv) => {
          if (value === undefined) setInner(nv);
          onChange?.(nv);
          if (submitOnChange) {
            const btn = id ? document.getElementById(id) : null;
            setTimeout(() => (btn?.closest("form") as HTMLFormElement | null)?.requestSubmit(), 0);
          }
        }}
      />
    </span>
  );
}
