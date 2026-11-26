"use client";
import { createContext, useContext, useRef, useTransition } from "react";
import { useToast } from "@/components/Toast";

export type ActionResult = { ok: boolean; message: string };

const Pending = createContext(false);

/**
 * A form that runs a server action, then shows its message as a toast.
 * Uses onSubmit (not <form action>) so React doesn't reset controlled editors after saving.
 */
export function ToastForm({
  action, children, className, resetOnSuccess, onDone, "aria-label": ariaLabel,
}: {
  action: (fd: FormData) => Promise<ActionResult>;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  onDone?: (r: ActionResult) => void;
  "aria-label"?: string;
}) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={ref}
      className={className}
      aria-label={ariaLabel}
      onSubmit={(e) => {
        e.preventDefault();
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        const fd = new FormData(e.currentTarget, submitter);
        start(async () => {
          const r = await action(fd);
          if (r?.message) toast(r.message);
          if (r?.ok && resetOnSuccess) ref.current?.reset();
          onDone?.(r);
        });
      }}
    >
      <Pending.Provider value={pending}>{children}</Pending.Provider>
    </form>
  );
}

/** Submit button that disables itself while the surrounding ToastForm is saving. */
export function SubmitButton({ children, className = "btn btn-p", name, value, pendingText }: {
  children: React.ReactNode; className?: string; name?: string; value?: string; pendingText?: string;
}) {
  const pending = useContext(Pending);
  return (
    <button type="submit" className={className} name={name} value={value} disabled={pending} aria-busy={pending}>
      {pending && pendingText ? pendingText : children}
    </button>
  );
}
