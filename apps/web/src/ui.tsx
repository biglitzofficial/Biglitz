import { cloneElement, isValidElement, useCallback, useEffect, useState, type ReactElement, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, X } from "lucide-react";
import { ApiError, screenCache } from "./lib/api";

export const errMsg = (e: unknown): string => (e instanceof Error ? e.message : "Something went wrong.");

export function Card({ children, className = "", onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  const base = `card-lift rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow)] ${className}`;
  return onClick ? (
    <button type="button" onClick={onClick} className={`${base} block w-full text-left`}>
      {children}
    </button>
  ) : (
    <div className={base}>{children}</div>
  );
}

export function Btn({
  children,
  onClick,
  type = "button",
  kind = "primary",
  disabled,
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  kind?: "primary" | "ghost" | "danger" | "success";
  disabled?: boolean;
  className?: string;
}) {
  const colors = {
    primary: "btn-primary border border-transparent text-white shadow-sm",
    ghost: "border border-line bg-surface text-ink hover:bg-canvas",
    danger: "border border-danger/20 bg-surface font-semibold text-danger hover:bg-red-50 dark:hover:bg-red-950",
    success: "border border-success/20 bg-surface text-success hover:bg-emerald-50 dark:hover:bg-emerald-950",
  }[kind];
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed ${colors} ${className}`}
    >
      {children}
    </button>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  const childProps = isValidElement<{ type?: string; placeholder?: string; className?: string }>(children) ? children.props : null;
  const floating =
    isValidElement(children) &&
    (children.type === Input || children.type === Textarea) &&
    childProps?.type !== "date" &&
    childProps?.type !== "time" &&
    childProps?.type !== "datetime-local";
  const child = floating && isValidElement(children)
    ? cloneElement(children as ReactElement<{ placeholder?: string; className?: string }>, {
        placeholder: " ",
        className: `${childProps?.className ?? ""} peer pt-5 pb-2`,
      })
    : children;
  if (!floating) {
    return (
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted">{label}</span>
        {children}
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </label>
    );
  }
  return (
    <label className="relative block">
      {child}
      <span className="pointer-events-none absolute left-3 top-2 text-[11px] font-medium text-muted transition-all peer-placeholder-shown:top-3.5 peer-placeholder-shown:text-sm peer-focus:top-2 peer-focus:text-[11px]">
        {label}
      </span>
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export const inputCls =
  "min-h-11 w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20";

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${inputCls} ${props.className ?? ""}`} />;
}
export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`min-h-11 w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 ${props.className ?? ""}`} />;
}
export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${inputCls} ${props.className ?? ""}`} rows={props.rows ?? 3} />;
}

export function ErrorBox({ message }: { message: string | null }) {
  if (!message) return null;
  return <div className="rounded-lg border border-danger/20 bg-red-50 p-3 text-sm text-danger dark:bg-red-950 dark:text-red-100">{message}</div>;
}
export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" | "ok" }) {
  const c = {
    info: "border-info/20 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-100",
    warn: "border-warning/20 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100",
    ok: "border-success/20 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100",
  }[tone];
  return <div className={`rounded-lg border p-3 text-sm ${c}`}>{children}</div>;
}

export function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: "slate" | "green" | "red" | "amber" | "blue" }) {
  const c = {
    slate: "bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100",
    green: "bg-emerald-100 text-emerald-800 dark:bg-emerald-800 dark:text-emerald-50",
    red: "bg-red-100 text-red-800 dark:bg-red-800 dark:text-red-50",
    amber: "bg-amber-100 text-amber-900 dark:bg-amber-800 dark:text-amber-50",
    blue: "bg-blue-100 text-blue-800 dark:bg-blue-800 dark:text-blue-50",
  }[tone];
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${c}`}>{children}</span>;
}

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label={label}>
      <div className="skeleton h-20 rounded-2xl" />
      <div className="skeleton h-20 rounded-2xl" />
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-line bg-surface p-6 text-center text-sm text-muted">{children}</p>;
}

export function PageTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-2">
      <h1 className="text-[28px] font-semibold tracking-tight text-ink">{children}</h1>
      {right}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: Array<{ id: T; label: string }>; value: T; onChange: (t: T) => void }) {
  return (
    <div className="relative mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onChange(t.id)}
          className={`relative min-h-11 whitespace-nowrap px-3 py-2 text-sm font-medium transition ${value === t.id ? "text-brand" : "text-muted hover:text-ink"}`}
        >
          {t.label}
          {value === t.id && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-brand transition-all" />}
        </button>
      ))}
    </div>
  );
}

function CountUp({ value }: { value: number }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  useEffect(() => {
    if (reduce) {
      setShown(value);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 400);
      setShown(Math.round(value * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, reduce]);
  return <span className="tabular">{shown}</span>;
}

export function Stat({ label, value, sub, onClick, tone }: { label: string; value: ReactNode; sub?: string; onClick?: () => void; tone?: "red" | "green" }) {
  const color = tone === "red" ? "text-danger" : tone === "green" ? "text-success" : "text-ink";
  const shown = typeof value === "number" ? <CountUp value={value} /> : value;
  return (
    <Card onClick={onClick}>
      <div className="text-xs text-muted">{label}</div>
      <div className={`text-xl font-semibold tabular ${color}`}>{shown}</div>
      {sub && <div className="text-xs text-muted">{sub}</div>}
    </Card>
  );
}

/** Loads data on mount / when deps change; exposes reload. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]): { data: T | null; error: string | null; loading: boolean; reload: () => void } {
  const stable = useCallback(fn, deps);
  const key = `${fn.toString()}|${JSON.stringify(deps)}`;
  const cached = screenCache.get(key) as T | undefined;
  const [data, setData] = useState<T | null>(cached ?? null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(cached === undefined);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    const hit = screenCache.get(key) as T | undefined;
    // Writes clear the screen cache. Keep the last payload on screen so a save
    // does not unmount the form and wipe Saving / toast feedback.
    setData((prev) => hit ?? prev);
    setLoading(hit === undefined);
    stable()
      .then((d) => {
        screenCache.set(key, d);
        if (live) {
          setData(d);
          setError(null);
        }
      })
      .catch((e: unknown) => live && setError(e instanceof ApiError ? e.message : errMsg(e)))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [stable, tick, key]);
  return { data, error, loading, reload: () => setTick((t) => t + 1) };
}

/** Wraps a loaded screen body: spinner / error / content. */
export function Async<T>({ state, children }: { state: { data: T | null; error: string | null; loading: boolean }; children: (d: T) => ReactNode }) {
  if (state.error) return <ErrorBox message={state.error} />;
  if (state.loading && !state.data) return <Spinner />;
  if (!state.data) return null;
  return <>{children(state.data)}</>;
}

/** Runs an async action with busy + error state. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (e) {
      setError(errMsg(e));
      return undefined;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, run, setError };
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-md sm:items-center"
        onClick={onClose}
        initial={reduce ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
      >
        <motion.div
          className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 shadow-[var(--shadow-lift)] sm:rounded-2xl"
          onClick={(e) => e.stopPropagation()}
          initial={reduce ? false : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ type: "spring", stiffness: 380, damping: 32, duration: 0.35 }}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold tracking-tight">{title}</h2>
            <button type="button" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-lg text-muted hover:bg-canvas" aria-label="Close">
              <X size={18} strokeWidth={1.5} />
            </button>
          </div>
          {children}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

export function SuccessMark() {
  return (
    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-success text-white">
      <Check size={12} strokeWidth={2} />
    </span>
  );
}

export function Toast({ message, tone = "ok" }: { message: string | null; tone?: "ok" | "error" }) {
  const reduce = useReducedMotion();
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {message && (
        <motion.div
          role="status"
          className={`fixed bottom-24 left-1/2 z-50 w-[min(92vw,24rem)] rounded-xl px-4 py-3 text-sm font-semibold shadow-[var(--shadow-lift)] md:bottom-8 ${
            tone === "ok" ? "bg-emerald-800 text-white" : "bg-red-800 text-white"
          }`}
          initial={reduce ? false : { opacity: 0, x: "-50%", y: 12 }}
          animate={{ opacity: 1, x: "-50%", y: 0 }}
          exit={reduce ? undefined : { opacity: 0, x: "-50%", y: 8 }}
        >
          {message}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
