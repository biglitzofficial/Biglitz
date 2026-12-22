import { useState } from "react";
import { get } from "../lib/api";
import { inr, monthLabel, prettyDate, timeIST } from "../lib/format";
import { Async, useLoad } from "../ui";
import { UnitPicker } from "./Team";

type DayState = "present" | "onLeave" | "absent" | "notYet";

interface ArrivalUnit {
  code: string;
  name: string;
  first: { name: string; punchInAt: string | null } | null;
  present: number;
  late: number;
  absent: number;
  onLeave: number;
  notYet: number;
  rows: Array<{ employeeId: string; name: string; state: DayState; late: boolean; punchInAt: string | null; place: number | null }>;
}

interface PerfPerson {
  employeeId: string;
  name: string;
  rank: number | null;
  score: number | null;
  monthSalesPaise: number;
  monthQty: number;
  yesterday: { state: DayState; late: boolean; salesPaise: number; qty: number; leadsTaken: number; leadsOpen: number };
}

function arrivalNote(r: ArrivalUnit["rows"][number]): string {
  if (r.place === 1) return r.late ? "First, but late" : "First";
  if (r.late) return "Late";
  if (r.state === "present") return "On time";
  if (r.state === "onLeave") return "Leave";
  if (r.state === "absent") return "Absent";
  return "Not in yet";
}

function barColor(state: DayState, late: boolean): string {
  if (late) return "#ffe14a";
  if (state === "present") return "#6fce57";
  if (state === "onLeave") return "#00a3e8";
  if (state === "absent") return "#ff5d73";
  return "rgba(255,255,255,0.35)";
}

function Ring({ value }: { value: number }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="poster-ring" style={{ background: `conic-gradient(#7ad4ff ${pct * 3.6}deg, rgba(255,255,255,0.12) 0)` }}>
      <div className="poster-ring-hole">
        <div className="text-3xl font-bold leading-none">{Math.round(pct)}</div>
        <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/55">score</div>
      </div>
    </div>
  );
}

function performanceNote(p: PerfPerson): string {
  const rank = p.rank === 1 ? "1st this month" : p.rank ? `#${p.rank} this month` : "No rank yet";
  const day = p.yesterday.late ? "Came late" : p.yesterday.state === "present" ? "On time" : p.yesterday.state === "onLeave" ? "On leave" : p.yesterday.state === "absent" ? "Absent" : "No punch";
  const sold = p.yesterday.salesPaise > 0 ? `Sold ${inr(p.yesterday.salesPaise)}` : "No sales";
  const leads =
    p.yesterday.leadsTaken === 0
      ? ""
      : p.yesterday.leadsOpen === p.yesterday.leadsTaken
        ? `${p.yesterday.leadsTaken} lead${p.yesterday.leadsTaken === 1 ? "" : "s"} opened`
        : `${p.yesterday.leadsTaken} taken, ${p.yesterday.leadsOpen} still open`;
  return [rank, day, sold, leads].filter(Boolean).join(". ") + ".";
}

/** Single sheets a team leader or admin can screenshot into the group. */
export function TeamReports() {
  const [unit, setUnit] = useState("");
  const arrival = useLoad(() => get<{ dateIST: string; units: ArrivalUnit[] }>("/api/dashboard/arrival", { unit: unit || undefined }), [unit]);
  const perf = useLoad(
    () => get<{ yesterday: string; month: string; units: Array<{ code: string; name: string; people: PerfPerson[] }> }>("/api/dashboard/performance", { unit: unit || undefined }),
    [unit],
  );
  return (
    <div className="space-y-3">
      <UnitPicker value={unit} onChange={setUnit} />
      <Async state={arrival}>
        {(a) => (
          <div className="space-y-3">
            {a.units.length === 0 && <div className="poster text-sm text-white/70">No one to list for this unit.</div>}
            {a.units.map((u) => (
              <section key={u.code} className="poster">
                <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">Arrival</div>
                <h2 className="mt-1 text-2xl font-bold tracking-tight">{u.name}</h2>
                <p className="text-xs text-white/55">{prettyDate(a.dateIST)}</p>
                <div className="mt-4 grid grid-cols-3 gap-2">
                  <div className="poster-stat">
                    <div className="text-2xl font-bold text-[#6fce57]">{u.present}</div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-white/55">Present</div>
                  </div>
                  <div className="poster-stat">
                    <div className="text-2xl font-bold text-accent">{u.late}</div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-white/55">Late</div>
                  </div>
                  <div className="poster-stat">
                    <div className="text-2xl font-bold text-[#ff5d73]">{u.absent}</div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-white/55">Absent</div>
                  </div>
                </div>
                <div className="mt-4 rounded-2xl bg-surface/8 px-3 py-3">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/50">Who came first</div>
                  <div className="mt-1 text-lg font-bold">{u.first ? u.first.name : "Nobody yet"}</div>
                  <div className="text-sm text-[#7ad4ff]">{u.first ? timeIST(u.first.punchInAt) : "Waiting for the first punch"}</div>
                </div>
                {(u.onLeave > 0 || u.notYet > 0) && (
                  <p className="mt-2 text-xs text-white/55">
                    Leave {u.onLeave}
                    {u.notYet > 0 ? ` · Not in yet ${u.notYet}` : ""}
                  </p>
                )}
                <div className="mt-3 space-y-2">
                  {u.rows.map((r) => (
                    <div key={r.employeeId} className="poster-row" style={{ ["--bar" as string]: barColor(r.state, r.late) }}>
                      <div className="w-6 text-sm font-bold text-white/80">{r.place ?? "–"}</div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold">{r.name}</div>
                        <div className="text-xs text-white/55">{r.punchInAt ? timeIST(r.punchInAt) : "No punch"} · {arrivalNote(r)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </Async>

      <Async state={perf}>
        {(p) => (
          <div className="space-y-3">
            {p.units.map((u) => {
              const scored = u.people.filter((person) => person.score !== null);
              const avg = scored.length ? scored.reduce((s, person) => s + (person.score ?? 0), 0) / scored.length : 0;
              const maxMonth = Math.max(1, ...u.people.map((person) => person.monthSalesPaise));
              return (
                <section key={u.code} className="poster">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">Performance</div>
                      <h2 className="mt-1 text-2xl font-bold tracking-tight">{u.name}</h2>
                      <p className="text-xs text-white/55">Yesterday {prettyDate(p.yesterday)} · {monthLabel(p.month)}</p>
                    </div>
                    <Ring value={avg} />
                  </div>
                  <div className="mt-4 space-y-2">
                    {u.people.map((person) => (
                      <div key={person.employeeId} className="poster-row" style={{ ["--bar" as string]: person.rank === 1 ? "#ffe14a" : "#00a3e8" }}>
                        <div className="w-8 text-sm font-bold text-[#7ad4ff]">{person.rank ? `#${person.rank}` : "–"}</div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="truncate font-semibold">{person.name}</span>
                            <span className="text-xs text-white/70">{person.score ?? "—"}</span>
                          </div>
                          <div className="poster-track mt-2">
                            <span style={{ width: `${Math.round((person.monthSalesPaise / maxMonth) * 100)}%`, ["--bar" as string]: "#00a3e8" }} />
                          </div>
                          <p className="mt-1 text-xs text-white/70">
                            Yesterday {person.yesterday.qty} qty · {inr(person.yesterday.salesPaise)}
                            {" · "}
                            Month {person.monthQty} qty · {inr(person.monthSalesPaise)}
                          </p>
                          <p className="text-xs text-white/50">{performanceNote(person)}</p>
                        </div>
                      </div>
                    ))}
                    {u.people.length === 0 && <p className="text-sm text-white/60">No one to list.</p>}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </Async>
    </div>
  );
}
