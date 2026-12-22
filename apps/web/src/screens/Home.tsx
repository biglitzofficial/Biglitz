import { useState } from "react";
import { get, post } from "../lib/api";
import { inr, prettyDate, timeIST } from "../lib/format";
import type { AttendanceSummary, Home as HomeData } from "../lib/types";
import { go } from "../router";
import { useMe } from "../auth";
import { Async, Btn, Card, ErrorBox, Field, Input, Notice, PageTitle, Stat, useAction, useLoad } from "../ui";

export function Home() {
  const me = useMe();
  const home = useLoad(() => get<HomeData>("/api/me/home"), []);
  const today = useLoad(() => get<{ attendance: AttendanceSummary }>("/api/attendance/today"), []);
  const salesOn = me.unit.hasSales && me.employee.requiresSalesEntry;

  return (
    <div className="space-y-3">
      <PageTitle>Hi, {me.employee.name.split(" ")[0]}</PageTitle>
      <p className="-mt-2 text-xs text-muted">
        {me.unit.name} · {home.data ? prettyDate(home.data.dateIST) : ""}
      </p>

      <Async state={today}>
        {(t) => {
          const a = t.attendance;
          return (
            <Card>
              <div className="text-xs text-muted">Attendance</div>
              {a.state === "notPunchedIn" && (
                <>
                  <div className="mb-3 text-lg font-semibold">{a.gym ? a.gymAction ?? "Punch in for your next shift" : "You have not punched in"}</div>
                  {a.halfDay && <p className="mb-2 text-sm text-amber-700">One shift was missed. This day is a half day if you complete the other shift.</p>}
                  <Btn onClick={() => go("/punch/in")} className="w-full">
                    {a.gymAction ?? "Punch in"}
                  </Btn>
                </>
              )}
              {a.state === "punchedIn" && (
                <>
                  <div className="mb-3 text-lg font-semibold">
                    {a.gymAction ?? "Punched in"} {a.punchInAt ? `at ${timeIST(a.punchInAt)}` : ""}
                  </div>
                  <Btn kind="success" onClick={() => go("/punch/out")} className="w-full">
                    {a.gymAction ?? "Punch out"}
                  </Btn>
                </>
              )}
              {a.state === "punchedOut" && (
                <div className="text-lg font-semibold">
                  {timeIST(a.punchInAt ?? null)} → {timeIST(a.punchOutAt ?? null)}
                  {a.halfDay ? " · Half day" : ""}
                </div>
              )}
            </Card>
          );
        }}
      </Async>

      <Async state={home}>
        {(h) => (
          <>
            {h.leave.overFree && <Notice tone="warn">You have used {h.leave.used} leave days this month. Only 2 are free; extra days reduce your salary.</Notice>}
            <MonthProgress h={h} salesOn={salesOn} />
            <Scoreboard />
            <div className="grid grid-cols-2 gap-3">
              <Stat label="Tasks today" value={`${h.tasks.done}/${h.tasks.total}`} sub={h.tasks.overdue ? `${h.tasks.overdue} overdue` : `${h.tasks.pending} pending`} tone={h.tasks.overdue ? "red" : undefined} onClick={() => go("/tasks")} />
              <Stat label="Follow-ups today" value={h.followUps.today} sub={h.followUps.overdue ? `${h.followUps.overdue} overdue` : "none overdue"} tone={h.followUps.overdue ? "red" : undefined} onClick={() => go("/leads?view=today")} />
              {salesOn && <Stat label="Sales today" value={inr(h.salesTodayPaise)} onClick={() => go("/sales")} />}
              <Stat
                label="Projected salary"
                value={inr(h.projectedSalaryPaise)}
                sub={h.pendingDeductionPaise ? `after −${inr(h.pendingDeductionPaise)} deduction` : "if you stay present"}
                tone={h.pendingDeductionPaise ? "red" : undefined}
              />
              <Stat label="Leave used" value={`${h.leave.used} / ${h.leave.free} free`} tone={h.leave.overFree ? "red" : undefined} onClick={() => go("/leave")} />
              <Stat
                label="Discipline rank"
                value={h.rank ? `#${h.rank.unit}` : "—"}
                sub={h.rank ? (h.rank.gap ? `${h.rank.gap.points} pts to #${h.rank.gap.toRank}` : "You lead your unit") : "after first day close"}
                onClick={() => go("/achievements")}
              />
              <Stat label="On-time streak" value={`${h.streak} day${h.streak === 1 ? "" : "s"}`} onClick={() => go("/achievements")} />
            </div>
          </>
        )}
      </Async>
    </div>
  );
}

function money(label: string, value: string, sub?: string) {
  return (
    <div>
      <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/45">{label}</div>
      <div className="text-xl font-bold text-ink">{value}</div>
      {sub && <div className="text-xs text-ink/50">{sub}</div>}
    </div>
  );
}

/** Own target, sales so far, what's left, salary and incentive. Never another person's numbers. */
function MonthProgress({ h, salesOn }: { h: HomeData; salesOn: boolean }) {
  const p = h.progress;
  const pct = p && p.targetPaise ? Math.min(100, Math.round(p.achievementPct)) : 0;
  return (
    <Card>
      <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/45">This month</div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {money("Salary so far", inr(h.salarySoFarPaise), h.pendingDeductionPaise ? `after −${inr(h.pendingDeductionPaise)} deduction` : "from days present")}
        {money("Incentive so far", inr(p?.incentivePaise ?? 0), "estimated · paid on the 10th")}
      </div>
      {p && (salesOn || p.targetPaise || p.achievedPaise > 0 || p.categories.length > 0) && (
        <div className="mt-4 border-t border-line pt-3">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/45">Target</div>
              <div className="text-sm font-bold text-ink">{p.targetPaise ? inr(p.targetPaise) : "Not set"}</div>
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/45">Achieved</div>
              <div className="text-sm font-bold text-ink">{inr(p.achievedPaise)}</div>
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/45">Left</div>
              <div className="text-sm font-bold text-ink">{p.remainingPaise === null ? "—" : p.remainingPaise === 0 ? "Done" : inr(p.remainingPaise)}</div>
            </div>
          </div>
          {p.targetPaise !== null && (
            <div className="mt-4 text-center">
              <div className="text-4xl font-bold tracking-tight text-ink">{Math.round(p.achievementPct)}%</div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink/50">{p.achievementPct >= 100 ? "Target reached" : "of your target"}</div>
              <div className="mt-2 h-4 overflow-hidden rounded-full border border-line bg-surface">
                <div key={pct} className="motivate-fill h-full" style={{ width: `${pct}%` }} />
              </div>
              <div className="mt-1 text-xs font-semibold text-ink/60">{p.achievementPct >= 100 ? "Keep going" : `${Math.max(0, Math.round(100 - p.achievementPct))}% still to go`}</div>
            </div>
          )}
          {p.categories.length > 0 && (
            <div className="mt-3 space-y-2">
              {p.categories.map((c) => {
                const catPct = c.targetPaise ? Math.min(100, Math.round((c.achievedPaise / c.targetPaise) * 100)) : 0;
                return (
                  <div key={c.id}>
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-semibold text-ink">{c.name}</span>
                      <span className="text-xs text-ink/60">
                        {inr(c.achievedPaise)}
                        {c.targetPaise ? ` / ${inr(c.targetPaise)}` : ""}
                        {c.remainingPaise !== null && c.remainingPaise > 0 ? ` · ${inr(c.remainingPaise)} left` : ""}
                      </span>
                    </div>
                    {c.targetPaise !== null && (
                      <div className="mt-1 h-2 overflow-hidden rounded-full border border-line bg-surface">
                        <div className="motivate-fill h-full" style={{ width: `${catPct}%` }} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

interface BoardEntry {
  employeeId: string;
  name: string;
  rank: number;
  score: number;
  discipline: number;
  reviews: number;
  sales: number;
  reviewCount: number;
}

interface Board {
  month: string;
  weights: { discipline: number; reviews: number; sales: number };
  todayReviews: number;
  entries: BoardEntry[];
}

const medal = (rank: number): string => (rank === 1 ? "bg-accent text-ink" : rank === 2 ? "bg-surface" : rank === 3 ? "bg-brand text-white" : "bg-surface");

/** Live unit ranking. Names and points only — never another person's salary. */
function Scoreboard() {
  const me = useMe();
  const board = useLoad(() => get<Board>("/api/scoreboard"), []);
  const [draft, setDraft] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  return (
    <Async state={board}>
      {(b) => {
        const mine = b.entries.find((e) => e.employeeId === me.employee.employeeId);
        const count = draft ?? String(b.todayReviews);
        return (
          <Card>
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/45">Scoreboard</div>
              {mine && <div className="text-sm font-bold text-ink">You are #{mine.rank}</div>}
            </div>
            <p className="mt-1 text-xs text-ink/55">
              Discipline {b.weights.discipline}% · Reviews {b.weights.reviews}% · Sales {b.weights.sales}%
            </p>
            <ol className="mt-3 space-y-2">
              {b.entries.map((e) => {
                const self = e.employeeId === me.employee.employeeId;
                return (
                  <li key={e.employeeId} className={`rounded-xl border-2 px-2 py-2 ${self ? "border-line bg-brand/10" : "border-line"}`}>
                    <div className="flex items-center gap-2">
                      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line text-xs font-bold ${medal(e.rank)}`}>{e.rank}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-sm font-semibold text-ink">{e.name}</span>
                          <span className="text-sm font-bold text-ink">{e.score}</span>
                        </div>
                        <div className="mt-1 h-2 overflow-hidden rounded-full border border-line bg-surface">
                          <div className="motivate-fill h-full" style={{ width: `${Math.min(100, e.score)}%` }} />
                        </div>
                        <div className="mt-1 text-[11px] text-ink/55">
                          Discipline {e.discipline} · Reviews {e.reviews} ({e.reviewCount}) · Sales {e.sales}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
              {b.entries.length === 0 && <li className="text-sm text-ink/50">No one to rank in this unit yet.</li>}
            </ol>
            <form
              className="mt-3 border-t border-line pt-3"
              onSubmit={(ev) => {
                ev.preventDefault();
                void run(async () => {
                  await post("/api/reviews/today", { count: Number(count || 0) });
                  setDraft(null);
                  board.reload();
                });
              }}
            >
              <Field label="Reviews you collected today">
                <Input inputMode="numeric" value={count} onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))} placeholder="0" />
              </Field>
              <ErrorBox message={error} />
              <Btn disabled={busy} type="submit" className="mt-2 w-full">
                Save reviews
              </Btn>
            </form>
          </Card>
        );
      }}
    </Async>
  );
}
