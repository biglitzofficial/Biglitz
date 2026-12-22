import { useState } from "react";
import { post } from "../lib/api";
import { useAuth } from "../auth";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "../theme";
import { Btn, ErrorBox, Field, Input, Notice, useAction } from "../ui";

function BrandPanel({ title, line }: { title: string; line: string }) {
  return (
    <section className="relative overflow-hidden bg-[#0B1020] px-8 py-8 text-white sm:px-10 sm:py-10">
      <div className="absolute -right-16 -top-16 h-40 w-40 rounded-full bg-brand/40" />
      <div className="absolute -bottom-20 -left-10 h-44 w-44 rounded-full bg-accent/30" />
      <div className="relative flex items-center gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand text-xl font-bold text-white">B</span>
        <div>
          <div className="text-sm font-semibold tracking-wide text-white/70">Biglitz</div>
          <div className="text-lg font-semibold leading-none">Team</div>
        </div>
      </div>
      <div className="relative mt-8 max-w-sm">
        <h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-3 text-sm leading-relaxed text-white/75">{line}</p>
      </div>
    </section>
  );
}

export function Login() {
  const { login } = useAuth();
  const [mobile, setMobile] = useState("");
  const [pin, setPin] = useState("");
  const { busy, error, run } = useAction();
  const admin = window.location.pathname.startsWith("/admin");
  const { theme, toggle } = useTheme();

  return (
    <main className="relative flex min-h-screen items-center justify-center bg-canvas p-4 text-ink sm:p-8">
      <button type="button" onClick={toggle} className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-lg border border-line bg-surface text-muted" aria-label="Toggle theme">
        {theme === "dark" ? <Sun size={18} strokeWidth={1.5} /> : <Moon size={18} strokeWidth={1.5} />}
      </button>
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-lift)] md:grid-cols-[1.05fr_1fr]">
        <BrandPanel
          title={admin ? "Admin portal." : "Good to see you."}
          line="Punch in, track sales, tasks and salary. One login for the whole team."
        />
        <form
          className="flex flex-col justify-center gap-4 px-6 py-8 sm:px-10"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => login(mobile.trim(), pin));
          }}
        >
          <div>
            <h2 className="text-xl font-semibold tracking-tight">Sign in</h2>
            <p className="mt-1 text-sm text-ink/60">Mobile number and 4-digit PIN.</p>
          </div>
          <Field label="Mobile number">
            <Input inputMode="numeric" autoComplete="username" maxLength={10} value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, ""))} placeholder="10-digit mobile" className="h-12 bg-surface text-base" />
          </Field>
          <Field label="4-digit PIN">
            <Input type="password" inputMode="numeric" autoComplete="current-password" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="••••" className="h-12 bg-surface text-base tracking-[0.4em]" />
          </Field>
          <ErrorBox message={error} />
          <Btn type="submit" disabled={busy || mobile.length !== 10 || pin.length !== 4} className="mt-1 h-12 w-full text-base">
            {busy ? "Signing in…" : "Sign in"}
          </Btn>
          <p className="text-xs text-ink/50">Forgot your PIN? Ask your Admin to reset it.</p>
        </form>
      </div>
    </main>
  );
}

export function ChangePin({ forced }: { forced: boolean }) {
  const { refresh, logout } = useAuth();
  const [currentPin, setCurrent] = useState("");
  const [newPin, setNew] = useState("");
  const [again, setAgain] = useState("");
  const [done, setDone] = useState(false);
  const { busy, error, run, setError } = useAction();

  const submit = async () => {
    if (newPin !== again) return setError("The two new PINs do not match.");
    await run(async () => {
      await post("/api/auth/change-pin", { currentPin, newPin });
      await refresh();
      setDone(true);
      setCurrent("");
      setNew("");
      setAgain("");
    });
  };

  const pinInput = (v: string, set: (s: string) => void) => (
    <Input type="password" inputMode="numeric" maxLength={4} value={v} onChange={(e) => set(e.target.value.replace(/\D/g, ""))} />
  );

  const form = (
    <form
      className={forced ? "space-y-4" : "space-y-3 rounded-2xl bg-surface p-4 text-ink"}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {forced && <Notice tone="warn">Your PIN was set by your Admin. Please choose your own PIN to continue.</Notice>}
      <Field label="Current PIN">{pinInput(currentPin, setCurrent)}</Field>
      <Field label="New PIN" hint="4 digits. Not 1234, 0000, repeated digits or your mobile's last 4.">
        {pinInput(newPin, setNew)}
      </Field>
      <Field label="New PIN again">{pinInput(again, setAgain)}</Field>
      <ErrorBox message={error} />
      {done && !forced && <Notice tone="ok">PIN changed.</Notice>}
      <Btn type="submit" disabled={busy || currentPin.length !== 4 || newPin.length !== 4} className="w-full">
        {busy ? "Saving…" : "Change PIN"}
      </Btn>
    </form>
  );

  if (!forced) return form;
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-4 sm:p-8">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-lift)] md:grid-cols-[1.05fr_1fr]">
        <BrandPanel title="Choose your PIN." line="Your admin set a temporary PIN. Pick your own before you continue." />
        <div className="px-6 py-8 sm:px-10">
          {form}
          <button type="button" onClick={() => void logout()} className="mt-4 text-sm font-semibold text-brand">
            Sign out
          </button>
        </div>
      </div>
    </main>
  );
}
