import { useRef, useState } from "react";
import { get, post, uploadToSignedUrl } from "../lib/api";
import { inr, monthIST, monthLabel, prettyDate, shiftMonth, todayIST } from "../lib/format";
import type { LeaderRow, LeaveRequest } from "../lib/types";
import { go } from "../router";
import { isAdminish, isManagerish, isSuper, useAuth, useMe } from "../auth";
import { ChangePin } from "./Login";
import { Async, Badge, Btn, Card, ErrorBox, Field, Input, Notice, PageTitle, Select, Tabs, Textarea, useAction, useLoad } from "../ui";

// ---------------- Leave ----------------
const LEAVE_TONE = { pending: "amber", approved: "green", rejected: "red" } as const;

export function Leave() {
  const mine = useLoad(() => get<{ requests: LeaveRequest[] }>("/api/leave/mine"), []);
  const [dates, setDates] = useState<string[]>([todayIST()]);
  const [type, setType] = useState("full");
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState<Array<{ date: string; lateApplication: boolean }>>([]);
  const { busy, error, run } = useAction();

  const check = (next: string[]) =>
    run(async () => {
      const valid = next.filter(Boolean);
      if (!valid.length) return setPreview([]);
      const r = await post<{ days: Array<{ date: string; lateApplication: boolean }> }>("/api/leave/preview", { dates: valid, type, reason: "x" });
      setPreview(r.days);
    });

  const setDate = (i: number, v: string) => {
    const next = dates.map((d, j) => (j === i ? v : d));
    setDates(next);
    void check(next);
  };

  const apply = () =>
    run(async () => {
      await post("/api/leave/apply", { dates: dates.filter(Boolean), type, reason });
      setReason("");
      setDates([todayIST()]);
      setPreview([]);
      mine.reload();
    });

  const late = preview.filter((p) => p.lateApplication);

  return (
    <div className="space-y-3">
      <PageTitle>Leave</PageTitle>
      <Card>
        <h2 className="mb-2 font-semibold">Apply for leave</h2>
        <div className="space-y-3">
          {dates.map((d, i) => (
            <Field key={i} label={i === 0 ? "Date" : `Date ${i + 1}`}>
              <Input type="date" min={todayIST()} value={d} onChange={(e) => setDate(i, e.target.value)} />
            </Field>
          ))}
          <button type="button" className="text-sm text-brand underline" onClick={() => setDates([...dates, ""])}>
            + Add another date
          </button>
          <Field label="Type">
            <Select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="full">Full day</option>
              <option value="half">Half day</option>
            </Select>
          </Field>
          <Field label="Reason">
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          {late.length > 0 && (
            <Notice tone="warn">
              Applied less than 2 days ahead for {late.map((l) => prettyDate(l.date)).join(", ")}. Even if approved, it counts as absent for your Discipline Score.
            </Notice>
          )}
          <ErrorBox message={error} />
          <Btn disabled={busy || !reason.trim() || !dates.some(Boolean)} onClick={() => void apply()} className="w-full">
            Submit request
          </Btn>
        </div>
      </Card>
      <Async state={mine}>
        {(d) => (
          <div className="space-y-2">
            <h2 className="font-semibold">My requests</h2>
            {d.requests.length === 0 && <p className="text-sm text-muted">No leave requests yet.</p>}
            {d.requests.map((r) => (
              <Card key={r.id}>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-medium">
                      {prettyDate(r.dateIST)} · {r.type === "half" ? "Half day" : "Full day"}
                    </div>
                    <div className="text-sm text-muted">{r.reason}</div>
                  </div>
                  <div className="text-right">
                    <Badge tone={LEAVE_TONE[r.status]}>{r.status}</Badge>
                    {r.lateApplication && <div className="mt-1 text-xs text-red-600">late application</div>}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Async>
    </div>
  );
}

// ---------------- Payslips ----------------
export function Payslips() {
  const list = useLoad(() => get<{ payslips: Array<{ month: string; netSalaryPaise: number; incentivePaise: number }> }>("/api/payslips"), []);
  const { error, run } = useAction();
  const open = (month: string) =>
    run(async () => {
      const r = await get<{ url: string }>(`/api/payslips/${month}/url`);
      window.open(r.url, "_blank", "noopener");
    });
  return (
    <div className="space-y-3">
      <PageTitle>Payslips</PageTitle>
      <ErrorBox message={error} />
      <Async state={list}>
        {(d) => (
          <>
            {d.payslips.length === 0 && <p className="p-4 text-center text-sm text-muted">Your first payslip appears after your first payroll is approved.</p>}
            {d.payslips.map((p) => (
              <Card key={p.month} onClick={() => void open(p.month)}>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-medium">{monthLabel(p.month)}</div>
                    <div className="text-sm text-muted">
                      Salary {inr(p.netSalaryPaise)} · Incentive {inr(p.incentivePaise)}
                    </div>
                  </div>
                  <span className="text-sm text-brand">Open PDF</span>
                </div>
              </Card>
            ))}
          </>
        )}
      </Async>
    </div>
  );
}

// ---------------- Achievements ----------------
const BADGE_LABEL: Record<string, string> = {
  neverLate: "🕘 Never late",
  fullAttendance: "📅 Full attendance",
  streak30: "🔥 30-day streak",
  noUnapprovedLeave100: "🛡️ 100 days, no unapproved leave",
};

interface ScoreDoc {
  score: number;
  attendancePct: number;
  punctualityPct: number;
  streak: number;
  badges: string[];
  rank: number;
  rankAll: number;
}

export function Achievements() {
  const me = useMe();
  const [scope, setScope] = useState<"unit" | "all">("unit");
  const score = useLoad(() => get<{ score: ScoreDoc | null }>("/api/me/scores"), []);
  const board = useLoad(() => get<{ month: string; entries: LeaderRow[] }>("/api/leaderboard", { scope }), [scope]);
  const lastMonth = shiftMonth(monthIST(), -1);
  const rewards = useLoad(() => get<{ rewards: { winners: Array<{ employeeId: string; name: string; rank: number; amountPaise: number }> } | null }>("/api/rewards", { month: lastMonth }), [lastMonth]);

  return (
    <div className="space-y-3">
      <PageTitle>Achievements</PageTitle>
      <Async state={score}>
        {({ score: s }) =>
          s ? (
            <Card>
              <div className="text-xs text-muted">Discipline Score</div>
              <div className="text-3xl font-bold">{s.score}</div>
              <div className="text-sm text-muted">
                Attendance {s.attendancePct}% · Punctuality {s.punctualityPct}% · Streak {s.streak}
              </div>
              <div className="mt-1 text-sm">
                Rank #{s.rank} in your unit · #{s.rankAll} overall
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {s.badges.length === 0 && <span className="text-sm text-muted">No badges yet. Keep going!</span>}
                {s.badges.map((b) => (
                  <Badge key={b} tone="amber">
                    {BADGE_LABEL[b] ?? b}
                  </Badge>
                ))}
              </div>
            </Card>
          ) : (
            <Notice>Your score appears after your first full day.</Notice>
          )
        }
      </Async>
      <Tabs<"unit" | "all">
        tabs={[
          { id: "unit", label: "My unit" },
          { id: "all", label: "All units" },
        ]}
        value={scope}
        onChange={setScope}
      />
      <Async state={board}>
        {(d) => (
          <Card>
            <div className="mb-2 text-xs text-muted">{monthLabel(d.month)}</div>
            <ol className="space-y-1">
              {d.entries.map((e) => (
                <li key={e.employeeId} className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-sm ${e.employeeId === me.employee.employeeId ? "bg-brand font-semibold text-white" : ""}`}>
                  <span>
                    #{e.rank} {e.name}
                  </span>
                  <span>{e.score}</span>
                </li>
              ))}
              {d.entries.length === 0 && <li className="text-sm text-muted">No ranking yet.</li>}
            </ol>
          </Card>
        )}
      </Async>
      <Async state={rewards}>
        {(d) =>
          d.rewards && (
            <Card>
              <h2 className="mb-1 font-semibold">🏆 {monthLabel(lastMonth)} winners</h2>
              {d.rewards.winners.map((w) => (
                <div key={w.employeeId} className="flex justify-between text-sm">
                  <span>
                    #{w.rank} {w.name}
                  </span>
                  <span>{inr(w.amountPaise)}</span>
                </div>
              ))}
            </Card>
          )
        }
      </Async>
    </div>
  );
}

// ---------------- Profile & More ----------------
function guessContentType(f: File): string | null {
  if (f.type && ["image/jpeg", "image/png", "application/pdf"].includes(f.type)) return f.type;
  const n = f.name.toLowerCase();
  if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
  if (n.endsWith(".png")) return "image/png";
  if (n.endsWith(".pdf")) return "application/pdf";
  if (!f.type && f.name) return "image/jpeg";
  return null;
}

/** Shown on a pending ID until Aadhaar front, back and last 4 digits are saved. Admin still activates the ID. */
export function AadhaarVerify() {
  const { refresh, logout } = useAuth();
  const me = useMe();
  const docs = useLoad(() => get<{ documents: Array<{ kind: string }> }>(`/api/employees/${me.employee.employeeId}/documents`), [me.employee.employeeId]);
  const pay = useLoad(() => get<{ pay: { aadhaarLast4: string | null } }>(`/api/employees/${me.employee.employeeId}/pay`), [me.employee.employeeId]);
  const [last4, setLast4] = useState("");
  const [kind, setKind] = useState<"aadhaarFront" | "aadhaarBack">("aadhaarFront");
  const [picked, setPicked] = useState<File | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const { busy, error, run } = useAction();
  const uploaded = new Set((docs.data?.documents ?? []).map((d) => d.kind));
  const savedLast4 = pay.data?.pay.aadhaarLast4 ?? "";
  const ready = uploaded.has("aadhaarFront") && uploaded.has("aadhaarBack") && savedLast4.length === 4;

  const saveLast4 = () =>
    run(async () => {
      await post("/api/me/aadhaar", { aadhaarLast4: last4 });
      pay.reload();
    });

  const upload = () =>
    run(async () => {
      const f = picked ?? file.current?.files?.[0] ?? null;
      if (!f) throw new Error("Choose a photo or PDF first.");
      const contentType = guessContentType(f);
      if (!contentType) throw new Error("Only JPG, PNG or PDF files are allowed.");
      if (f.size > 10 * 1024 * 1024) throw new Error("File must be 10 MB or smaller.");
      const slot = await post<{ docId: string; uploadUrl: string }>(`/api/employees/${me.employee.employeeId}/documents/upload-url`, {
        kind,
        remark: "",
        contentType,
        sizeBytes: f.size,
        fileName: f.name || `${kind}.jpg`,
      });
      await uploadToSignedUrl(slot.uploadUrl, f, contentType);
      await post(`/api/employees/${me.employee.employeeId}/documents/register`, { docId: slot.docId });
      setPicked(null);
      if (file.current) file.current.value = "";
      docs.reload();
    });

  return (
    <div className="mx-auto max-w-md space-y-3 p-4">
      <PageTitle>Aadhaar verification</PageTitle>
      <Card>
        <div className="text-lg font-semibold">{me.employee.name}</div>
        <div className="text-sm text-muted">{me.employee.employeeId} · {me.unit.name}</div>
        <p className="mt-2 text-sm text-muted">This ID stays pending until Aadhaar front, Aadhaar back and the last 4 digits are saved. Then an Admin activates it.</p>
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">Last 4 digits</h2>
        <Field label="Aadhaar last 4">
          <Input inputMode="numeric" maxLength={4} value={savedLast4 || last4} disabled={savedLast4.length === 4} onChange={(e) => setLast4(e.target.value.replace(/\D/g, ""))} />
        </Field>
        {savedLast4.length !== 4 && (
          <Btn className="mt-2 w-full" disabled={busy || last4.length !== 4} onClick={() => void saveLast4()}>
            Save last 4
          </Btn>
        )}
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">Upload both sides</h2>
        <p className="mb-2 text-sm text-muted">Front {uploaded.has("aadhaarFront") ? "uploaded" : "missing"}. Back {uploaded.has("aadhaarBack") ? "uploaded" : "missing"}.</p>
        <Select value={kind} onChange={(e) => setKind(e.target.value as "aadhaarFront" | "aadhaarBack")}>
          <option value="aadhaarFront">Aadhaar front</option>
          <option value="aadhaarBack">Aadhaar back</option>
        </Select>
        <input ref={file} type="file" accept="image/*,image/jpeg,image/png,application/pdf,.jpg,.jpeg,.png,.pdf" className="hidden" onChange={(e) => setPicked(e.target.files?.[0] ?? null)} />
        <div className="mt-2 space-y-2">
          <Btn kind="ghost" className="w-full" disabled={busy} onClick={() => file.current?.click()}>
            {picked ? `Selected: ${picked.name}` : "Choose photo or PDF"}
          </Btn>
          <Btn className="w-full" disabled={busy || !picked} onClick={() => void upload()}>
            {busy ? "Uploading…" : "Upload"}
          </Btn>
        </div>
      </Card>
      {ready && <Notice tone="ok">Aadhaar is saved. Ask an Admin to open this employee and tap Activate. Then sign in again.</Notice>}
      <ErrorBox message={error} />
      <Btn kind="ghost" className="w-full" onClick={() => void refresh()}>
        Check again
      </Btn>
      <Btn kind="ghost" className="w-full" onClick={() => void logout()}>
        Sign out
      </Btn>
    </div>
  );
}

export function Profile() {
  const me = useMe();
  const { logout } = useAuth();
  const e = me.employee;
  return (
    <div className="space-y-3">
      <PageTitle>Profile</PageTitle>
      <Card>
        <div className="text-lg font-semibold">{e.name}</div>
        <div className="text-sm text-muted">
          {e.employeeId} · {e.designation || e.roles.join(", ")}
        </div>
        <div className="text-sm text-muted">
          {me.unit.name} ·{" "}
          {e.gymShiftPattern
            ? e.gymShiftPattern === "morning"
              ? `Morning ${e.gymShifts?.morning.start ?? e.shift.start}–${e.gymShifts?.morning.end ?? e.shift.end}`
              : e.gymShiftPattern === "evening"
                ? `Evening ${e.gymShifts?.evening.start ?? e.shift.start}–${e.gymShifts?.evening.end ?? e.shift.end}`
                : `Morning ${e.gymShifts?.morning.start ?? "06:00"}–${e.gymShifts?.morning.end ?? "10:00"} · Evening ${e.gymShifts?.evening.start ?? "17:00"}–${e.gymShifts?.evening.end ?? "22:00"}`
            : `Shift ${e.shift.start}–${e.shift.end}`}
        </div>
        <div className="text-sm text-muted">Mobile {e.mobile}</div>
        <div className="text-sm text-muted">Joined {prettyDate(e.joiningDate)}</div>
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">Change PIN</h2>
        <ChangePin forced={false} />
      </Card>
      <Btn kind="ghost" onClick={() => void logout()} className="w-full">
        Sign out
      </Btn>
    </div>
  );
}

export function More() {
  const me = useMe();
  const items: Array<[string, string]> = [];
  if (!isSuper(me)) items.push(["/attendance", "My attendance"], ["/leave", "Leave"], ["/payslips", "Payslips"], ["/achievements", "Achievements"]);
  if (me.unit.hasSales && me.employee.requiresSalesEntry) items.push(["/sales", "Today's sales"]);
  if (isManagerish(me)) {
    items.push(
      ["/team/people", "My team"],
      ["/team/tasks", "Team tasks"],
      ["/team/leads", "Team leads"],
      ["/team/leave", "Leave approvals"],
      ["/team/pools", "Lead pools"],
      ["/team/ranking", "Team ranking"],
    );
  }
  if (isAdminish(me)) items.push(["/admin/employees", "Employees"], ["/admin/units", "Business units"], ["/admin/reports", "Reports"]);
  if (isSuper(me)) items.push(["/admin/audit", "Audit log"]);
  items.push(["/profile", "Profile & PIN"]);
  return (
    <div className="space-y-2">
      <PageTitle>More</PageTitle>
      {items.map(([path, label]) => (
        <Card key={path} onClick={() => go(path)}>
          <span className="font-medium">{label}</span>
        </Card>
      ))}
    </div>
  );
}
