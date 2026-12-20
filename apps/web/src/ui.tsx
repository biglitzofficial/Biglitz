import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ApiError, screenCache } from "./lib/api";

export const errMsg = (e: unknown): string => (e instanceof Error ? e.message : "Something went wrong.");

export function Card({ children, className = "", onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  const base = `rounded-2xl border-2 border-ink bg-white p-4 ${className}`;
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
    primary: "border-2 border-ink bg-brand text-white hover:bg-brand-dark",
    ghost: "border-2 border-ink bg-white text-ink hover:bg-sun/50",
    danger: "border-2 border-ink bg-white font-semibold text-red-600 hover:bg-red-50",
    success: "border-2 border-ink bg-white text-emerald-700 hover:bg-emerald-50",
  }[kind];
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:opacity-40 ${colors} ${className}`}
    >
      {children}
    </button>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/70">{label}</span>
      {children}
      {hint && <span className="block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export const inputCls = "w-full rounded-xl border-2 border-ink bg-white px-3 py-2.5 text-sm text-ink outline-none focus:border-brand";

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${inputCls} ${props.className ?? ""}`} />;
}
export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${inputCls} ${props.className ?? ""}`} />;
}
export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${inputCls} ${props.className ?? ""}`} rows={props.rows ?? 3} />;
}

export function ErrorBox({ message }: { message: string | null }) {
  if (!message) return null;
  return <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700 ring-1 ring-red-200">{message}</div>;
}
export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" | "ok" }) {
  const c = { info: "bg-sky-50 text-sky-800 ring-sky-200", warn: "bg-amber-50 text-amber-900 ring-amber-200", ok: "bg-emerald-50 text-emerald-800 ring-emerald-200" }[tone];
  return <div className={`rounded-xl p-3 text-sm ring-1 ${c}`}>{children}</div>;
}

export function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: "slate" | "green" | "red" | "amber" | "blue" }) {
  const c = {
    slate: "bg-slate-100 text-slate-700",
    green: "border border-emerald-600 bg-white text-emerald-700",
    red: "bg-red-100 text-red-800",
    amber: "bg-amber-100 text-amber-900",
    blue: "bg-brand/10 text-brand-dark",
  }[tone];
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${c}`}>{children}</span>;
}

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label={label}>
      <div className="h-20 animate-pulse rounded-2xl bg-white/80" />
      <div className="h-20 animate-pulse rounded-2xl bg-white/70" />
    </div>
  );
}

export function PageTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h1 className="text-3xl font-bold tracking-tight text-ink">{children}</h1>
      {right}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: Array<{ id: T; label: string }>; value: T; onChange: (t: T) => void }) {
  return (
    <div className="mb-4 flex gap-1 overflow-x-auto rounded-2xl border-2 border-ink bg-white p-1">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onChange(t.id)}
          className={`whitespace-nowrap rounded-xl px-3 py-1.5 text-sm font-semibold transition ${value === t.id ? "bg-ink text-white" : "text-ink/55 hover:bg-canvas"}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value, sub, onClick, tone }: { label: string; value: ReactNode; sub?: string; onClick?: () => void; tone?: "red" | "green" }) {
  const color = tone === "red" ? "text-red-600" : tone === "green" ? "text-emerald-600" : "text-slate-900";
  return (
    <Card onClick={onClick}>
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`text-xl font-bold ${color}`}>{value}</div>
      {sub && <div className="text-xs text-slate-500">{sub}</div>}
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
    setData(hit ?? null);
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
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 backdrop-blur-[2px] sm:items-center" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold tracking-tight">{title}</h2>
          <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full text-ink/50 hover:bg-canvas" aria-label="Close">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
