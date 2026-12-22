import { useState } from "react";
import { GYM_DEFAULT_EVENING, GYM_DEFAULT_MORNING, isGymUnit } from "@biglitz/shared";
import { get, post, put } from "../lib/api";
import { inr, monthIST, monthLabel, prettyDate, shiftMonth, timeIST, todayIST } from "../lib/format";
import type { BusinessUnit, Employee, LeaderRow, LeaveRequest, Slab, TodayRow } from "../lib/types";
import { go, useRoute } from "../router";
import { isAdminish, useMe } from "../auth";
import { Async, Badge, Btn, Card, ErrorBox, Field, Input, Modal, Notice, PageTitle, Select, Stat, Tabs, Textarea, useAction, useLoad } from "../ui";
import { CalendarView } from "./Attendance";
import { LeadList } from "./Leads";
import { AddTask, TaskList } from "./Tasks";
import { showValue } from "./Sales";
import { TeamReports } from "./TeamReports";

type TeamTab = "today" | "reports" | "people" | "tasks" | "leads" | "sales" | "leave" | "pools" | "ranking";
const TABS: Array<{ id: TeamTab; label: string }> = [
  { id: "today", label: "Today" },
  { id: "reports", label: "Reports" },
  { id: "people", label: "People" },
  { id: "tasks", label: "Tasks" },
  { id: "leads", label: "Leads" },
  { id: "sales", label: "Sales" },
  { id: "leave", label: "Leave" },
  { id: "pools", label: "Pools" },
  { id: "ranking", label: "Ranking" },
];

function useUnits() {
  return useLoad(() => get<{ units: BusinessUnit[] }>("/api/units"), []);
}

export function UnitPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const me = useMe();
  const units = useUnits();
  if (!isAdminish(me) || (units.data?.units.length ?? 0) < 2) return null;
  return (
    <div className="mb-3">
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">All my units</option>
        {units.data?.units.map((u) => (
          <option key={u.code} value={u.code}>
            {u.name} ({u.code})
          </option>
        ))}
      </Select>
    </div>
  );
}

// ---------- Today ----------
const STATE_TONE = { present: "green", onLeave: "blue", absent: "red", notYet: "slate" } as const;
type Filter = "all" | "present" | "late" | "absent" | "onLeave" | "sales";

function TeamToday() {
  const [unit, setUnit] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const d = useLoad(() => get<{ summary: { total: number; present: number; late: number; absent: number; onLeave: number; salesNotReported: number }; team: TodayRow[] }>("/api/dashboard/today", { unit: unit || undefined }), [unit]);
  return (
    <div>
      <UnitPicker value={unit} onChange={setUnit} />
      <Async state={d}>
        {({ summary: s, team }) => {
          const rows = team.filter((r) => {
            switch (filter) {
              case "present": return r.punchedIn;
              case "late": return r.late;
              case "absent": return r.state === "absent";
              case "onLeave": return r.state === "onLeave";
              case "sales": return r.requiresSales && !r.salesReported;
              default: return true;
            }
          });
          return (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <Stat label="Present" value={`${s.present}/${s.total}`} tone="green" onClick={() => setFilter("present")} />
                <Stat label="Late" value={s.late} tone={s.late ? "red" : undefined} onClick={() => setFilter("late")} />
                <Stat label="Absent" value={s.absent} tone={s.absent ? "red" : undefined} onClick={() => setFilter("absent")} />
                <Stat label="On leave" value={s.onLeave} onClick={() => setFilter("onLeave")} />
                <Stat label="Sales not in" value={s.salesNotReported} onClick={() => setFilter("sales")} />
                <Stat label="Everyone" value={s.total} onClick={() => setFilter("all")} />
              </div>
              {filter !== "all" && <Notice>Showing filtered list. Tap "Everyone" to clear.</Notice>}
              <div className="space-y-2">
                {rows.map((r) => (
                  <Card key={r.employeeId} onClick={() => go(`/team/emp/${r.employeeId}`)}>
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-medium">{r.name}</div>
                        <div className="text-xs text-muted">
                          {r.punchedIn ? `In ${timeIST(r.punchInAt)}${r.punchedOut ? " · out" : ""}` : "Not punched in"}
                          {r.requiresSales && !r.salesReported ? " · sales pending" : ""}
                        </div>
                      </div>
                      <div className="flex gap-1">
                        {r.late && <Badge tone="amber">Late</Badge>}
                        <Badge tone={STATE_TONE[r.state]}>{r.state === "notYet" ? "not yet" : r.state === "onLeave" ? "on leave" : r.state}</Badge>
                      </div>
                    </div>
                  </Card>
                ))}
                {rows.length === 0 && <p className="p-4 text-center text-sm text-muted">Nobody here.</p>}
              </div>
            </div>
          );
        }}
      </Async>
    </div>
  );
}

// ---------- People (Manager team roster — view only; create/edit is Admin) ----------
function TeamPeople() {
  const me = useMe();
  const [q, setQ] = useState("");
  const [assigning, setAssigning] = useState(false);
  const d = useLoad(() => get<{ employees: Employee[] }>("/api/employees"), []);
  return (
    <div className="space-y-3">
      <Input placeholder="Search name or ID" value={q} onChange={(e) => setQ(e.target.value)} />
      <Btn onClick={() => setAssigning(true)} className="w-full">
        + Assign task
      </Btn>
      <Async state={d}>
        {({ employees }) => {
          const needle = q.trim().toLowerCase();
          const list = employees
            .filter((e) => e.employeeId !== me.employee.employeeId && e.status !== "exited")
            .filter((e) => !needle || e.name.toLowerCase().includes(needle) || e.employeeId.toLowerCase().includes(needle) || e.designation.toLowerCase().includes(needle));
          return (
            <div className="space-y-2">
              {list.map((e) => (
                <Card key={e.employeeId} onClick={() => go(`/team/emp/${e.employeeId}`)}>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-medium">{e.name}</div>
                      <div className="text-xs text-muted">
                        {e.designation} · {e.employeeId} · {e.businessId}
                        {e.status === "pending" ? " · pending" : ""}
                      </div>
                    </div>
                    <Badge tone={e.status === "active" ? "green" : "slate"}>{e.status}</Badge>
                  </div>
                </Card>
              ))}
              {list.length === 0 && <p className="p-4 text-center text-sm text-muted">No one on your team yet.</p>}
            </div>
          );
        }}
      </Async>
      {assigning && d.data && (
        <AddTask team={d.data.employees} allowRepeat onClose={() => setAssigning(false)} onSaved={() => go("/team/tasks")} />
      )}
    </div>
  );
}

// ---------- Tasks ----------
function TeamTasks() {
  const [assigning, setAssigning] = useState(false);
  const d = useLoad(() => get<{ members: Array<{ employeeId: string; name: string; todayDone: number; todayTotal: number; pending: number; overdue: number; completedThisMonth: number }>; noTaskNow: Array<{ employeeId: string; name: string }> }>("/api/tasks/team"), []);
  const team = useLoad(() => get<{ employees: Employee[] }>("/api/employees"), []);
  return (
    <div className="space-y-3">
      <Btn onClick={() => setAssigning(true)} className="w-full">
        + Assign task
      </Btn>
      <Async state={d}>
        {({ members, noTaskNow }) => (
          <div className="space-y-3">
            {noTaskNow.length > 0 && (
              <Notice tone="warn">
                <b>No task right now:</b>{" "}
                {noTaskNow.map((n, i) => (
                  <button key={n.employeeId} type="button" className="underline" onClick={() => go(`/team/emp/${n.employeeId}`)}>
                    {n.name}
                    {i < noTaskNow.length - 1 ? ", " : ""}
                  </button>
                ))}
              </Notice>
            )}
            {members.map((m) => (
              <Card key={m.employeeId} onClick={() => go(`/team/emp/${m.employeeId}?tab=tasks`)}>
                <div className="flex items-center justify-between">
                  <div className="font-medium">{m.name}</div>
                  <div className="text-sm text-muted">
                    Today {m.todayDone}/{m.todayTotal} · Pending {m.pending} · <span className={m.overdue ? "font-semibold text-red-600" : ""}>Overdue {m.overdue}</span> · Month done {m.completedThisMonth}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Async>
      {assigning && team.data && (
        <AddTask team={team.data.employees} allowRepeat onClose={() => setAssigning(false)} onSaved={d.reload} />
      )}
    </div>
  );
}

// ---------- Leads ----------
function TeamLeads() {
  const [emp, setEmp] = useState("");
  const counts = useLoad(
    () => get<{ counts: { todayFollowUps: number; overdue: number; total: number; closedWon: number; lost: number; open: number; closedValueThisMonthPaise: number } }>("/api/leads/dashboard", { employeeId: emp || undefined }),
    [emp],
  );
  const team = useLoad(() => get<{ employees: Employee[] }>("/api/employees"), []);
  return (
    <div className="space-y-3">
      <Select value={emp} onChange={(e) => setEmp(e.target.value)}>
        <option value="">Whole team</option>
        {team.data?.employees.filter((e) => e.status === "active").map((e) => (
          <option key={e.employeeId} value={e.employeeId}>
            {e.name}
          </option>
        ))}
      </Select>
      <Async state={counts}>
        {({ counts: c }) => (
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Follow-ups today" value={c.todayFollowUps} />
            <Stat label="Overdue" value={c.overdue} tone={c.overdue ? "red" : undefined} />
            <Stat label="Open" value={c.open} />
            <Stat label="Won" value={c.closedWon} tone="green" />
            <Stat label="Lost" value={c.lost} />
            <Stat label="Won this month" value={inr(c.closedValueThisMonthPaise)} />
          </div>
        )}
      </Async>
      <LeadList key={emp} {...(emp ? { employeeId: emp } : {})} />
    </div>
  );
}

// ---------- Sales ----------
function TeamSales() {
  const [unit, setUnit] = useState("");
  const [scope, setScope] = useState<"today" | "month">("today");
  const units = useUnits();
  const team = useLoad(() => get<{ employees: Employee[] }>("/api/employees"), []);
  const d = useLoad(
    () =>
      get<{ byUnit: Record<string, Record<string, number>>; byUnitQty: Record<string, Record<string, number>>; byEmployee: Record<string, number>; byEmployeeQty: Record<string, number> }>("/api/sales/team", {
        unit: unit || undefined,
        ...(scope === "today" ? { date: todayIST() } : { month: monthIST() }),
      }),
    [unit, scope],
  );
  const name = (id: string) => team.data?.employees.find((e) => e.employeeId === id)?.name ?? id;
  return (
    <div>
      <UnitPicker value={unit} onChange={setUnit} />
      <Tabs<"today" | "month">
        tabs={[
          { id: "today", label: "Today" },
          { id: "month", label: "This month" },
        ]}
        value={scope}
        onChange={setScope}
      />
      <Async state={d}>
        {(s) => {
          const people = Object.entries(s.byEmployee).sort(([, a], [, b]) => b - a);
          const peopleQty = people.reduce((n, [id]) => n + (s.byEmployeeQty?.[id] ?? 0), 0);
          const peopleAmt = people.reduce((n, [, v]) => n + v, 0);
          return (
            <div className="space-y-3">
              {Object.entries(s.byUnit).map(([u, cats]) => {
                const unitDoc = units.data?.units.find((x) => x.code === u);
                const order = new Map((unitDoc?.salesCategories ?? []).map((c) => [c.id, c.order]));
                const rows = Object.entries(cats).sort(([a], [b]) => (order.get(a) ?? 999) - (order.get(b) ?? 999) || a.localeCompare(b));
                const amountRows = rows.filter(([cid]) => unitDoc?.salesCategories.find((c) => c.id === cid)?.type !== "count");
                const amountQty = amountRows.reduce((n, [cid]) => n + (s.byUnitQty?.[u]?.[cid] ?? 0), 0);
                const amountPaise = amountRows.reduce((n, [, v]) => n + v, 0);
                return (
                  <Card key={u}>
                    <h2 className="mb-2 text-base font-bold uppercase tracking-wide">{unitDoc?.name ?? u}</h2>
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-line text-[11px] uppercase tracking-[0.12em] text-ink/50">
                            <th className="py-1 pr-2 text-left font-semibold">Item</th>
                            <th className="px-2 py-1 text-right font-semibold">Quantity</th>
                            <th className="py-1 pl-2 text-right font-semibold">Price</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map(([cid, v]) => {
                            const c = unitDoc?.salesCategories.find((x) => x.id === cid);
                            const isCount = c?.type === "count";
                            const qty = isCount ? v : (s.byUnitQty?.[u]?.[cid] ?? 0);
                            return (
                              <tr key={cid} className="border-b border-line hover:bg-brand/5">
                                <td className="py-1.5 pr-2">{c?.name ?? cid}</td>
                                <td className="px-2 py-1.5 text-right font-semibold">{qty}</td>
                                <td className="py-1.5 pl-2 text-right font-semibold">{isCount || !c ? "—" : showValue(c, v)}</td>
                              </tr>
                            );
                          })}
                          {amountRows.length > 0 && (
                            <tr className="border-t border-line">
                              <td className="py-1.5 pr-2 font-bold">Total</td>
                              <td className="px-2 py-1.5 text-right font-bold">{amountQty}</td>
                              <td className="py-1.5 pl-2 text-right font-bold">{inr(amountPaise)}</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                );
              })}
              <Card>
                <h2 className="mb-2 text-base font-bold">By person</h2>
                {people.length === 0 && <p className="text-sm text-muted">No sales entries.</p>}
                {people.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-line text-[11px] uppercase tracking-[0.12em] text-ink/50">
                          <th className="py-1 pr-2 text-left font-semibold">Person</th>
                          <th className="px-2 py-1 text-right font-semibold">Quantity</th>
                          <th className="py-1 pl-2 text-right font-semibold">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {people.map(([id, v]) => (
                          <tr key={id} className="cursor-pointer border-b border-line hover:bg-brand/5" onClick={() => go(`/team/emp/${id}?tab=sales`)}>
                            <td className="py-1.5 pr-2">{name(id)}</td>
                            <td className="px-2 py-1.5 text-right font-semibold">{s.byEmployeeQty?.[id] ?? 0}</td>
                            <td className="py-1.5 pl-2 text-right font-semibold">{inr(v)}</td>
                          </tr>
                        ))}
                        <tr className="border-t border-line">
                          <td className="py-1.5 pr-2 font-bold">Total</td>
                          <td className="px-2 py-1.5 text-right font-bold">{peopleQty}</td>
                          <td className="py-1.5 pl-2 text-right font-bold">{inr(peopleAmt)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>
          );
        }}
      </Async>
    </div>
  );
}

// ---------- Leave approvals ----------
export function TeamLeave() {
  const d = useLoad(() => get<{ requests: LeaveRequest[] }>("/api/leave/pending"), []);
  const [note, setNote] = useState<Record<string, string>>({});
  const { busy, error, run } = useAction();
  const decide = (id: string, decision: "approved" | "rejected") =>
    run(async () => {
      await post(`/api/leave/${id}/decision`, { decision, note: note[id] ?? "" });
      d.reload();
    });
  return (
    <div className="space-y-2">
      <ErrorBox message={error} />
      <Async state={d}>
        {({ requests }) => (
          <>
            {requests.length === 0 && <p className="p-4 text-center text-sm text-muted">No pending leave requests.</p>}
            {requests.map((r) => (
              <Card key={r.id}>
                <div className="font-medium">
                  {r.employeeName} · {prettyDate(r.dateIST)} · {r.type === "half" ? "Half" : "Full"}
                </div>
                <div className="text-sm text-muted">{r.reason}</div>
                {r.lateApplication && <Notice tone="warn">Late application (under 2 days). Approving it still counts as absent for discipline.</Notice>}
                <div className="mt-2 flex gap-2">
                  <Input placeholder="Note (optional)" value={note[r.id] ?? ""} onChange={(e) => setNote({ ...note, [r.id]: e.target.value })} />
                  <Btn kind="success" disabled={busy} onClick={() => void decide(r.id, "approved")} className="!px-3">
                    Approve
                  </Btn>
                  <Btn kind="danger" disabled={busy} onClick={() => void decide(r.id, "rejected")} className="!px-3">
                    Reject
                  </Btn>
                </div>
              </Card>
            ))}
          </>
        )}
      </Async>
    </div>
  );
}

// ---------- Pools ----------
interface Pool {
  id: string;
  businessId: string;
  source: string;
  staffOrder: string[];
  skipAbsent: boolean;
}
const SOURCES = ["all", "manual", "leadSheet", "whatsapp", "ads", "other"];

function PoolEditor({ pool, units, onClose, onSaved }: { pool: Pool | null; units: BusinessUnit[]; onClose: () => void; onSaved: () => void }) {
  const me = useMe();
  const [businessId, setBusinessId] = useState(pool?.businessId ?? me.employee.businessId);
  const [source, setSource] = useState(pool?.source ?? "all");
  const [order, setOrder] = useState<string[]>(pool?.staffOrder ?? []);
  const [skipAbsent, setSkip] = useState(pool?.skipAbsent ?? true);
  const team = useLoad(() => get<{ employees: Employee[] }>("/api/employees", { unit: businessId }), [businessId]);
  const { busy, error, run } = useAction();
  const candidates = (team.data?.employees ?? []).filter((e) => e.status === "active" && e.businessId === businessId);
  const toggle = (id: string) => setOrder(order.includes(id) ? order.filter((x) => x !== id) : [...order, id]);
  const save = () =>
    run(async () => {
      const body = { businessId, source, staffOrder: order, skipAbsent };
      if (pool) await put(`/api/lead-pools/${pool.id}`, body);
      else await post("/api/lead-pools", body);
      onSaved();
      onClose();
    });
  return (
    <Modal title={pool ? "Edit pool" : "New pool"} onClose={onClose}>
      <Field label="Business unit">
        <Select value={businessId} disabled={!!pool} onChange={(e) => { setBusinessId(e.target.value); setOrder([]); }}>
          {units.map((u) => (
            <option key={u.code} value={u.code}>
              {u.name} ({u.code})
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Lead source">
        <Select value={source} onChange={(e) => setSource(e.target.value)}>
          {SOURCES.map((s) => (
            <option key={s} value={s}>
              {s === "all" ? "All sources" : s}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Staff in the pool (tap in the order for rotation)">
        <div className="space-y-1">
          {candidates.map((e) => (
            <button key={e.employeeId} type="button" onClick={() => toggle(e.employeeId)} className={`flex w-full justify-between rounded-lg px-3 py-2 text-sm ${order.includes(e.employeeId) ? "bg-brand font-semibold text-white" : "bg-surface ring-1 ring-line"}`}>
              <span>{e.name}</span>
              <span>{order.includes(e.employeeId) ? `#${order.indexOf(e.employeeId) + 1}` : ""}</span>
            </button>
          ))}
        </div>
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={skipAbsent} onChange={(e) => setSkip(e.target.checked)} /> Skip people who are absent or on leave today
      </label>
      <ErrorBox message={error} />
      <Btn disabled={busy || order.length === 0} onClick={() => void save()} className="w-full">
        Save pool
      </Btn>
    </Modal>
  );
}

export function TeamPools() {
  const pools = useLoad(() => get<{ pools: Pool[] }>("/api/lead-pools"), []);
  const units = useUnits();
  const team = useLoad(() => get<{ employees: Employee[] }>("/api/employees"), []);
  const [editing, setEditing] = useState<Pool | "new" | null>(null);
  const name = (id: string) => team.data?.employees.find((e) => e.employeeId === id)?.name ?? id;
  return (
    <div className="space-y-2">
      <Async state={pools}>
        {({ pools: list }) => (
          <>
            {list.length === 0 && <p className="p-4 text-center text-sm text-muted">No pools yet. Leads from a source with no pool stay unassigned.</p>}
            {list.map((p) => (
              <Card key={p.id} onClick={() => setEditing(p)}>
                <div className="font-medium">
                  {p.businessId} · {p.source === "all" ? "All sources" : p.source}
                </div>
                <div className="text-sm text-muted">{p.staffOrder.map(name).join(" → ")}</div>
              </Card>
            ))}
          </>
        )}
      </Async>
      <Btn onClick={() => setEditing("new")} className="w-full">
        + New pool
      </Btn>
      {editing && units.data && <PoolEditor pool={editing === "new" ? null : editing} units={units.data.units} onClose={() => setEditing(null)} onSaved={pools.reload} />}
    </div>
  );
}

// ---------- Ranking ----------
function TeamRanking() {
  const me = useMe();
  const [unit, setUnit] = useState(me.employee.businessId);
  const units = useUnits();
  const d = useLoad(() => get<{ month: string; entries: LeaderRow[] }>("/api/leaderboard", { unit }), [unit]);
  return (
    <div>
      {isAdminish(me) && (
        <div className="mb-3">
          <Select value={unit} onChange={(e) => setUnit(e.target.value)}>
            {units.data?.units.map((u) => (
              <option key={u.code} value={u.code}>
                {u.name} ({u.code})
              </option>
            ))}
          </Select>
        </div>
      )}
      <Async state={d}>
        {(r) => (
          <Card>
            <div className="mb-2 text-xs text-muted">{monthLabel(r.month)}</div>
            {r.entries.map((e) => (
              <button key={e.employeeId} type="button" onClick={() => go(`/team/emp/${e.employeeId}`)} className="flex w-full justify-between py-1 text-sm">
                <span>
                  #{e.rank} {e.name}
                </span>
                <span>
                  {e.score} · 🔥{e.streak}
                </span>
              </button>
            ))}
            {r.entries.length === 0 && <p className="text-sm text-muted">No ranking yet.</p>}
          </Card>
        )}
      </Async>
    </div>
  );
}

// ---------- Team shell ----------
export function Team({ tab }: { tab: string }) {
  const active = (TABS.some((t) => t.id === tab) ? tab : "today") as TeamTab;
  return (
    <div>
      <PageTitle>My team</PageTitle>
      <Tabs<TeamTab> tabs={TABS} value={active} onChange={(t) => go(`/team/${t}`)} />
      {active === "today" && <TeamToday />}
      {active === "reports" && <TeamReports />}
      {active === "people" && <TeamPeople />}
      {active === "tasks" && <TeamTasks />}
      {active === "leads" && <TeamLeads />}
      {active === "sales" && <TeamSales />}
      {active === "leave" && <TeamLeave />}
      {active === "pools" && <TeamPools />}
      {active === "ranking" && <TeamRanking />}
    </div>
  );
}

// ---------- Employee drill-in ----------
type EmpTab = "attendance" | "tasks" | "leads" | "sales" | "target" | "penalty";

interface SalesMonth {
  entries: Array<{ dateIST: string; values: Record<string, number>; quantities?: Record<string, number>; amountTotalPaise: number; noSales: boolean }>;
  totalsByCategory: Record<string, number>;
  quantityByCategory?: Record<string, number>;
  amountTotalPaise: number;
}

function SalesCorrection({ employee, unit, onClose, onSaved }: { employee: Employee; unit: BusinessUnit; onClose: () => void; onSaved: () => void }) {
  const [date, setDate] = useState(todayIST());
  const cats = unit.salesCategories.filter((c) => c.active);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [qtys, setQtys] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const { busy, error, run } = useAction();
  const save = () =>
    run(async () => {
      await post("/api/sales/correct", {
        employeeId: employee.employeeId,
        dateIST: date,
        values: Object.fromEntries(cats.map((c) => [c.id, Number(vals[c.id] || 0)])),
        quantities: Object.fromEntries(cats.filter((c) => c.type === "amount").map((c) => [c.id, Number(qtys[c.id] || 0)])),
        reason,
      });
      onSaved();
      onClose();
    });
  return (
    <Modal title={`Correct sales: ${employee.name}`} onClose={onClose}>
      <Field label="Date">
        <Input type="date" max={todayIST()} value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      {cats.map((c) =>
        c.type === "amount" ? (
          <div key={c.id} className="space-y-2 rounded-lg border border-line p-3">
            <div className="text-sm font-medium">{c.name}</div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Quantity">
                <Input inputMode="numeric" value={qtys[c.id] ?? ""} onChange={(e) => setQtys({ ...qtys, [c.id]: e.target.value.replace(/\D/g, "") })} />
              </Field>
              <Field label="Amount (₹)">
                <Input inputMode="numeric" value={vals[c.id] ?? ""} onChange={(e) => setVals({ ...vals, [c.id]: e.target.value.replace(/\D/g, "") })} />
              </Field>
            </div>
          </div>
        ) : (
          <Field key={c.id} label={`${c.name} (count)`}>
            <Input inputMode="numeric" value={vals[c.id] ?? ""} onChange={(e) => setVals({ ...vals, [c.id]: e.target.value.replace(/\D/g, "") })} />
          </Field>
        ),
      )}
      <Field label="Reason (required)">
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <ErrorBox message={error} />
      <Btn disabled={busy || !reason.trim()} onClick={() => void save()} className="w-full">
        Save correction
      </Btn>
    </Modal>
  );
}

function EmpSales({ employee }: { employee: Employee }) {
  const [month, setMonth] = useState(monthIST());
  const [correcting, setCorrecting] = useState(false);
  const d = useLoad(() => get<SalesMonth>("/api/sales", { employeeId: employee.employeeId, month }), [employee.employeeId, month]);
  const unit = useLoad(() => get<{ unit: BusinessUnit }>(`/api/units/${employee.businessId}`), [employee.businessId]);
  const cat = (id: string) => unit.data?.unit.salesCategories.find((c) => c.id === id);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Btn kind="ghost" onClick={() => setMonth(shiftMonth(month, -1))} className="!px-3 !py-2">‹</Btn>
        <b>{monthLabel(month)}</b>
        <Btn kind="ghost" disabled={month >= monthIST()} onClick={() => setMonth(shiftMonth(month, 1))} className="!px-3 !py-2">›</Btn>
      </div>
      <Async state={d}>
        {(s) => (
          <>
            <Card>
              <div className="text-xs text-muted">Month total (amount sales)</div>
              <div className="text-xl font-bold">{inr(s.amountTotalPaise)}</div>
              {Object.entries(s.totalsByCategory).map(([id, v]) => {
                const c = cat(id);
                const qty = s.quantityByCategory?.[id] ?? 0;
                return (
                  <div key={id} className="flex justify-between gap-3 text-sm">
                    <span>{c?.name ?? id}</span>
                    <span>{c?.type === "amount" ? `${qty} qty · ${showValue(c, v)}` : c ? showValue(c, v) : v}</span>
                  </div>
                );
              })}
            </Card>
            {s.entries.map((e) => (
              <Card key={e.dateIST}>
                <div className="flex justify-between text-sm">
                  <span>{prettyDate(e.dateIST)}</span>
                  <span className="font-semibold">{e.noSales ? "No sales" : inr(e.amountTotalPaise)}</span>
                </div>
              </Card>
            ))}
          </>
        )}
      </Async>
      <Btn kind="ghost" onClick={() => setCorrecting(true)} className="w-full">
        Correct a sales entry
      </Btn>
      {correcting && unit.data && <SalesCorrection employee={employee} unit={unit.data.unit} onClose={() => setCorrecting(false)} onSaved={d.reload} />}
    </div>
  );
}

export function SlabEditor({ slabs, onChange }: { slabs: Slab[]; onChange: (s: Slab[]) => void }) {
  const set = (i: number, patch: Partial<Slab>) => onChange(slabs.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  return (
    <div className="space-y-2">
      {slabs.map((s, i) => (
        <div key={i} className="flex items-end gap-2">
          <Field label="From achievement %">
            <Input inputMode="decimal" value={String(s.fromAchievementPct)} onChange={(e) => set(i, { fromAchievementPct: Number(e.target.value.replace(/[^\d.]/g, "")) || 0 })} />
          </Field>
          <Field label="Rate %">
            <Input inputMode="decimal" value={String(s.rateBps / 100)} onChange={(e) => set(i, { rateBps: Math.round((Number(e.target.value.replace(/[^\d.]/g, "")) || 0) * 100) })} />
          </Field>
          <button type="button" className="pb-2 text-red-600" onClick={() => onChange(slabs.filter((_, j) => j !== i))} aria-label="Remove slab">
            ✕
          </button>
        </div>
      ))}
      <button type="button" className="text-sm text-brand underline" onClick={() => onChange([...slabs, { fromAchievementPct: 0, rateBps: 0 }])}>
        + Add slab
      </button>
    </div>
  );
}

export function Penalties({ id }: { id: string }) {
  const list = useLoad(() => get<{ penalties: Array<{ id: string; amountPaise: number; recoveredPaise: number; date: string; reason: string }> }>("/api/penalties", { employeeId: id }), [id]);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const { busy, error, run } = useAction();
  return (
    <Card>
      <h2 className="mb-2 font-semibold">Salary deduction</h2>
      <p className="mb-2 text-xs text-muted">
        This amount is reduced from the staff member&apos;s next salary (not collected separately). Reason is required.
      </p>
      <Async state={list}>
        {({ penalties }) => (
          <div className="mb-3 space-y-1">
            {penalties.length === 0 && <p className="text-sm text-muted">No salary deductions yet.</p>}
            {penalties.map((p) => {
              const pending = p.amountPaise - p.recoveredPaise;
              return (
                <div key={p.id} className="flex justify-between gap-2 text-sm">
                  <span>
                    {prettyDate(p.date)} · {p.reason}
                  </span>
                  <span className="shrink-0 text-red-700">
                    −{inr(p.amountPaise)}{" "}
                    <span className="text-xs text-muted">
                      {pending > 0 ? `(pending on next salary ${inr(pending)})` : "(already deducted from salary)"}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </Async>
      <div className="space-y-2">
        <Input inputMode="numeric" placeholder="Amount to reduce from salary ₹" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} />
        <Input placeholder="Reason (required)" value={reason} onChange={(e) => setReason(e.target.value)} />
        <Btn
          disabled={busy || !amount || !reason.trim()}
          onClick={() =>
            void run(async () => {
              await post("/api/penalties", { employeeId: id, amountRupees: Number(amount), date: todayIST(), reason: reason.trim() });
              setAmount("");
              setReason("");
              list.reload();
            })
          }
          className="w-full"
        >
          Reduce from salary
        </Btn>
      </div>
      <ErrorBox message={error} />
    </Card>
  );
}

export function EmpTarget({ employee }: { employee: Employee }) {
  const t = useLoad(
    () => get<{ target: { targetPaise: number | null; categoryTargetsPaise?: Record<string, number>; slabs: Slab[] } }>(`/api/employees/${employee.employeeId}/target`),
    [employee.employeeId],
  );
  const unit = useLoad(() => get<{ unit: BusinessUnit }>(`/api/units/${employee.businessId}`), [employee.businessId]);
  const [catVals, setCatVals] = useState<Record<string, string> | null>(null);
  const [slabs, setSlabs] = useState<Slab[] | null>(null);
  const [reason, setReason] = useState("");
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(false);
  return (
    <Async state={t}>
      {({ target }) => {
        const amountCats = (unit.data?.unit.salesCategories ?? []).filter((c) => c.active && c.type === "amount").sort((a, b) => a.order - b.order);
        const vals =
          catVals ??
          Object.fromEntries(
            amountCats.map((c) => [c.id, target.categoryTargetsPaise?.[c.id] !== undefined ? String((target.categoryTargetsPaise[c.id] as number) / 100) : ""]),
          );
        const totalRupees = amountCats.reduce((s, c) => s + (Number(vals[c.id] || 0) || 0), 0);
        const sl = slabs ?? target.slabs;
        const setCat = (id: string, v: string) => setCatVals({ ...vals, [id]: v.replace(/\D/g, "") });
        return (
          <Card>
            <div className="space-y-3">
              <h2 className="font-semibold">Monthly target & incentive slabs</h2>
              <p className="text-xs text-muted">
                Set a ₹ target for each sales category. Incentive uses the total of these targets vs total amount sales for the month.
              </p>
              {unit.loading && !unit.data ? (
                <p className="text-sm text-muted">Loading categories…</p>
              ) : amountCats.length === 0 ? (
                <p className="text-sm text-muted">This unit has no amount sales categories yet.</p>
              ) : (
                <div className="space-y-2">
                  <div className="text-xs font-medium text-muted">Category targets (₹)</div>
                  {amountCats.map((c) => (
                    <Field key={c.id} label={c.name}>
                      <Input inputMode="numeric" placeholder="0" value={vals[c.id] ?? ""} onChange={(e) => setCat(c.id, e.target.value)} />
                    </Field>
                  ))}
                  <div className="rounded-lg bg-canvas px-3 py-2 text-sm">
                    Total monthly target: <b>{inr(totalRupees * 100)}</b>
                  </div>
                </div>
              )}
              <div>
                <div className="mb-1 text-xs font-medium text-muted">Incentive slabs</div>
                <p className="mb-2 text-xs text-muted">From achievement % of the total → incentive rate (% of month&apos;s amount sales). Defaults: 80%→1%, 100%→1.5%, 120%→2%.</p>
                <SlabEditor slabs={sl} onChange={setSlabs} />
              </div>
              <Field label="Reason for change (required)">
                <Textarea value={reason} onChange={(e) => setReason(e.target.value)} />
              </Field>
              <ErrorBox message={error} />
              {saved && <Notice tone="ok">Target and slabs saved.</Notice>}
              <Btn
                disabled={busy || !reason.trim() || sl.length === 0 || amountCats.length === 0}
                onClick={() =>
                  void run(async () => {
                    const categoryTargetsRupees = Object.fromEntries(amountCats.map((c) => [c.id, Number(vals[c.id] || 0)]));
                    await put(`/api/employees/${employee.employeeId}/target`, {
                      monthlyTargetRupees: totalRupees === 0 ? null : totalRupees,
                      categoryTargetsRupees,
                      slabs: sl,
                      reason,
                    });
                    setSaved(true);
                    setReason("");
                    setCatVals(null);
                    t.reload();
                  })
                }
                className="w-full"
              >
                Save target & slabs
              </Btn>
            </div>
          </Card>
        );
      }}
    </Async>
  );
}

function GymShiftEditor({ employee, onSaved }: { employee: Employee; onSaved: () => void }) {
  const [pattern, setPattern] = useState<"both" | "morning" | "evening">(employee.gymShiftPattern ?? "both");
  const [morningStart, setMorningStart] = useState(employee.gymShifts?.morning.start ?? GYM_DEFAULT_MORNING.start);
  const [morningEnd, setMorningEnd] = useState(employee.gymShifts?.morning.end ?? GYM_DEFAULT_MORNING.end);
  const [eveningStart, setEveningStart] = useState(employee.gymShifts?.evening.start ?? GYM_DEFAULT_EVENING.start);
  const [eveningEnd, setEveningEnd] = useState(employee.gymShifts?.evening.end ?? GYM_DEFAULT_EVENING.end);
  const [reason, setReason] = useState("");
  const { busy, error, run } = useAction();
  return (
    <Card>
      <h2 className="mb-2 font-semibold">Gym shifts</h2>
      <div className="space-y-3">
        <Field label="Pattern">
          <Select value={pattern} onChange={(ev) => setPattern(ev.target.value as "both" | "morning" | "evening")}>
            <option value="both">Morning and evening</option>
            <option value="morning">Morning only (one shift / part time)</option>
            <option value="evening">Evening only (one shift / part time)</option>
          </Select>
        </Field>
        {pattern !== "evening" && (
          <div className="grid grid-cols-2 gap-2">
            <Field label="Morning start">
              <Input type="time" value={morningStart} onChange={(ev) => setMorningStart(ev.target.value)} />
            </Field>
            <Field label="Morning end">
              <Input type="time" value={morningEnd} onChange={(ev) => setMorningEnd(ev.target.value)} />
            </Field>
          </div>
        )}
        {pattern !== "morning" && (
          <div className="grid grid-cols-2 gap-2">
            <Field label="Evening start">
              <Input type="time" value={eveningStart} onChange={(ev) => setEveningStart(ev.target.value)} />
            </Field>
            <Field label="Evening end">
              <Input type="time" value={eveningEnd} onChange={(ev) => setEveningEnd(ev.target.value)} />
            </Field>
          </div>
        )}
        <Field label="Reason for change (required)">
          <Input value={reason} onChange={(ev) => setReason(ev.target.value)} />
        </Field>
        <ErrorBox message={error} />
        <Btn
          disabled={busy || !reason.trim()}
          onClick={() =>
            void run(async () => {
              await put(`/api/employees/${employee.employeeId}/gym-shift`, {
                gymShiftPattern: pattern,
                gymShifts: { morning: { start: morningStart, end: morningEnd }, evening: { start: eveningStart, end: eveningEnd } },
                reason,
              });
              setReason("");
              onSaved();
            })
          }
          className="w-full"
        >
          Save gym shifts
        </Btn>
      </div>
    </Card>
  );
}

export function EmployeeDrill({ id }: { id: string }) {
  const { query } = useRoute();
  const me = useMe();
  const [tab, setTab] = useState<EmpTab>((query.get("tab") as EmpTab | null) ?? "attendance");
  const [assigning, setAssigning] = useState(false);
  const e = useLoad(() => get<{ employee: Employee }>(`/api/employees/${id}`), [id]);
  const units = useUnits();
  const employee = e.data?.employee;
  const gymUnit = !!(employee && units.data?.units.find((u) => u.code === employee.businessId && isGymUnit(u)));
  return (
    <div>
      <PageTitle right={isAdminish(me) ? <Btn kind="ghost" onClick={() => go(`/admin/employees/${id}`)} className="!px-3 !py-2">Admin</Btn> : undefined}>
        <Async state={e}>{({ employee }) => <>{employee.name}</>}</Async>
      </PageTitle>
      <div className="mb-3">
        <Btn onClick={() => setAssigning(true)} className="w-full">
          + Assign task to {e.data?.employee.name ?? "staff"}
        </Btn>
      </div>
      {e.data && gymUnit && (
        <div className="mb-3">
          <GymShiftEditor employee={e.data.employee} onSaved={e.reload} />
        </div>
      )}
      <Tabs<EmpTab>
        tabs={[
          { id: "attendance", label: "Attendance" },
          { id: "tasks", label: "Tasks" },
          { id: "leads", label: "Leads" },
          { id: "sales", label: "Sales" },
          { id: "target", label: "Target & slabs" },
          { id: "penalty", label: "Deduction" },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "attendance" && <CalendarView employeeId={id} canCorrect />}
      {tab === "tasks" && <TaskList employeeId={id} canManage allowRepeat />}
      {tab === "leads" && <LeadList employeeId={id} />}
      {e.data && tab === "sales" && <EmpSales employee={e.data.employee} />}
      {e.data && tab === "target" && <EmpTarget employee={e.data.employee} />}
      {tab === "penalty" && <Penalties id={id} />}
      {assigning && <AddTask assigneeId={id} allowRepeat onClose={() => setAssigning(false)} onSaved={() => setTab("tasks")} />}
    </div>
  );
}
