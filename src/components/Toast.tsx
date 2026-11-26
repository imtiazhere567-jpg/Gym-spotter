"use client";
import { createContext, useCallback, useContext, useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";

/** useToast()("Saved") shows a toast for ~3 seconds. */
const Ctx = createContext<(text: string) => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [text, setText] = useState<string | null>(null);
  const t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const show = useCallback((s: string) => {
    setText(s);
    clearTimeout(t.current);
    t.current = setTimeout(() => setText(null), 3400);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      <div role="status" aria-live="polite">
        {text && (
          <div className="toast">
            <CheckCircle2 size={18} />
            <span>{text}</span>
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
