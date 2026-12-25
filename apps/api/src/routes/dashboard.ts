import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  computeIncentive,
  daysInMonth,
  dateIST,
  DEFAULT_SLABS,
  eligibleDays,
  monthKeyIST,
  projectedSalary,
  addDays,
  minutesOfDayIST,
  parseTimeOfDay,
  salarySoFar,
  gymIsLatePunchIn,
  type BusinessUnit,
} from "@biglitz/shared";
import type { AppContext } from "../context.js";
import { isAdminOf, isAnyAdmin, isManager, isSuperAdmin } from "../access.js";
import { forbidden } from "../http.js";
import type { AttendanceDoc, DailySalesDoc, EmployeeDoc, EmployeePayDoc, EmployeeTargetDoc, LeaveDoc } from "../types.js";
import { attendanceId, eligibleDates, loadDayDetails, streakAsOf } from "../services/stats.js";
import { monthSales, salesId } from "../services/sales.js";
import type { LeadDoc } from "../services/leads.js";
import type { TaskDoc } from "../services/recurring.js";
import type { ScoreDoc, LeaderboardEntry } from "../services/scores.js";
import type { PayrollRun } from "../services/payroll.js";
import { summarizeTasks } from "./tasks.js";
import { counts } from "./leads.js";
import { listScopedEmployees } from "./employees.js";
import { performancePoster } from "../services/posters.js";
import { guard } from "./guard.js";

export function registerDashboardRoutes(app: FastifyInstance, ctx: AppContext): void {
  const pre = { preHandler: guard(ctx) };

  // Staff Home (spec 11.1.1).
  app.get("/api/me/home", pre, async (req) => {
    const emp = req.actor.emp;
    const now = ctx.clock();
    const today = dateIST(now);
    const month = monthKeyIST(now);
    const yesterday = addDays(today, -1);

    const D = daysInMonth(month);
    const E = eligibleDays(month, emp.joiningDate, emp.exitDate);
    const [attSnap, taskSnaps, leadSnaps, salesSnap, paySnap, scoreSnap, throughToday, penSnap, targetSnap, unitSnap, monthSoFar] = await Promise.all([
      ctx.db.collection("attendance").doc(attendanceId(emp.employeeId, today)).get(),
      ctx.db.collection("tasks").where("assigneeId", "==", emp.employeeId).get(),
      ctx.db.collection("leads").where("assigneeId", "==", emp.employeeId).get(),
      ctx.db.collection("dailySales").doc(salesId(emp.employeeId, today)).get(),
      ctx.db.collection("employeePay").doc(emp.employeeId).get(),
      ctx.db.collection("scores").doc(`${emp.employeeId}_${month}`).get(),
      loadDayDetails(ctx, emp, eligibleDates(emp, month, today), today, now),
      ctx.db.collection("penalties").where("employeeId", "==", emp.employeeId).get(),
      ctx.db.collection("employeeTargets").doc(emp.employeeId).get(),
      ctx.db.collection("businessUnits").doc(emp.businessId).get(),
      monthSales(ctx, emp.employeeId, month, today),
    ]);
    const att = attSnap.exists ? (attSnap.data() as AttendanceDoc) : null;
    const tasks = summarizeTasks(taskSnaps.docs.map((d) => d.data() as TaskDoc).filter((t) => !t.isTemplate), now);
    const leadCounts = counts(leadSnaps.docs.map((d) => d.data() as LeadDoc), today, month);
    const salesToday = salesSnap.exists ? (salesSnap.data() as DailySalesDoc).amountTotalPaise : 0;
    const pay = paySnap.data() as EmployeePayDoc;
    const presentSoFar = throughToday.reduce((s, d) => s + d.present, 0);
    const prior = eligibleDates(emp, month, yesterday);
    const todayCounted = throughToday.find((d) => d.date === today)?.present ?? (att?.punchInAt ? 1 : 0);
    const remaining = Math.max(0, E - prior.length - todayCounted);
    const priorPresent = throughToday.filter((d) => d.date <= yesterday).reduce((s, d) => s + d.present, 0);
    const leaveUsed = Math.max(0, prior.length - priorPresent);
    // Outstanding salary deductions (penalties) reduce what the staff sees and what the next salary draft pays.
    const pendingDeductionPaise = penSnap.docs.reduce((s, d) => {
      const p = d.data() as { amountPaise: number; recoveredPaise: number; date: string };
      const left = p.amountPaise - p.recoveredPaise;
      return left > 0 && p.date <= today ? s + left : s;
    }, 0);

    const score = scoreSnap.exists ? (scoreSnap.data() as ScoreDoc) : null;
    let gap: { toRank: number; points: number } | null = null;
    if (score && score.rank > 1) {
      const lb = await ctx.db.collection("leaderboards").doc(`${emp.businessId}_${month}`).get();
      const entries = lb.exists ? ((lb.data() as { entries: LeaderboardEntry[] }).entries) : [];
      const above = entries.find((e) => e.rank === score.rank - 1);
      if (above) gap = { toRank: above.rank, points: Math.round((above.score - score.score) * 10) / 10 };
    }
    const streak = score ? score.streak : await streakAsOf(ctx, emp, yesterday, today);

    const grossSoFar = salarySoFar(pay.committedPaise, presentSoFar);
    const grossProjected = projectedSalary({ committedPaise: pay.committedPaise, D, E, presentSoFar, remainingEligibleDays: remaining });
    const target = targetSnap.exists ? (targetSnap.data() as EmployeeTargetDoc) : null;
    const targetPaise = target?.targetPaise && target.targetPaise > 0 ? target.targetPaise : null;
    const incentive = computeIncentive({
      monthlySalesPaise: monthSoFar.amountTotalPaise,
      targetPaise,
      slabs: target?.slabs?.length ? target.slabs : DEFAULT_SLABS,
    });
    const unit = unitSnap.exists ? (unitSnap.data() as BusinessUnit) : null;
    const cats = (target?.categoryTargetsPaise ?? {});
    const categories = (unit?.salesCategories ?? [])
      .filter((c) => c.type === "amount" && c.active)
      .sort((a, b) => a.order - b.order)
      .map((c) => {
        const set = cats[c.id];
        const catTarget = set !== undefined && set > 0 ? set : null;
        const achievedPaise = monthSoFar.byCategory[c.id] ?? 0;
        return {
          id: c.id,
          name: c.name,
          targetPaise: catTarget,
          achievedPaise,
          remainingPaise: catTarget === null ? null : Math.max(0, catTarget - achievedPaise),
        };
      })
      .filter((c) => c.targetPaise !== null || c.achievedPaise > 0);
    return {
      dateIST: today,
      attendance: att ? { punchedIn: !!att.punchInAt, punchedOut: !!att.punchOutAt } : { punchedIn: false, punchedOut: false },
      tasks: { done: tasks.todayDone, total: tasks.todayTotal, pending: tasks.pending, overdue: tasks.overdue },
      followUps: { today: leadCounts.todayFollowUps, overdue: leadCounts.overdue },
      salesTodayPaise: salesToday,
      salarySoFarPaise: Math.max(0, grossSoFar - pendingDeductionPaise),
      projectedSalaryPaise: Math.max(0, grossProjected - pendingDeductionPaise),
      pendingDeductionPaise,
      progress: {
        targetPaise,
        achievedPaise: monthSoFar.amountTotalPaise,
        remainingPaise: targetPaise === null ? null : Math.max(0, targetPaise - monthSoFar.amountTotalPaise),
        achievementPct: incentive.achievementPct,
        incentivePaise: incentive.incentivePaise,
        categories,
      },
      leave: { used: leaveUsed, free: 2, overFree: leaveUsed > 2 },
      rank: score ? { unit: score.rank, all: score.rankAll, score: score.score, gap } : null,
      streak,
    };
  });

  app.get("/api/me/scores", pre, async (req) => {
    const month = monthKeyIST(ctx.clock());
    const snap = await ctx.db.collection("scores").doc(`${req.actor.id}_${month}`).get();
    return { score: snap.exists ? snap.data() : null };
  });

  // Leaderboard: rank + name + score only. Own unit, or all units.
  app.get("/api/leaderboard", pre, async (req) => {
    const q = z.object({ scope: z.enum(["unit", "all"]).default("unit"), unit: z.string().optional(), month: z.string().regex(/^\d{4}-\d{2}$/).optional() }).parse(req.query);
    const month = q.month ?? monthKeyIST(ctx.clock());
    const unit = q.unit ?? req.actor.emp.businessId;
    if (unit !== req.actor.emp.businessId && !(req.actor.emp.managerBusinessIds ?? []).includes(unit) && !isAdminOf(req.actor, unit)) {
      throw forbidden("You can only see your own unit's ranking.");
    }
    const id = q.scope === "all" ? `ALL_${month}` : `${unit}_${month}`;
    const snap = await ctx.db.collection("leaderboards").doc(id).get();
    const entries = snap.exists ? ((snap.data() as { entries: LeaderboardEntry[] }).entries) : [];
    return {
      month,
      entries: entries.map((e) => ({ employeeId: e.employeeId, name: e.name, photoPath: e.photoPath, rank: e.rank, score: e.score, streak: e.streak, badges: e.badges })),
    };
  });

  app.get("/api/rewards", pre, async (req) => {
    const { month } = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }).parse(req.query);
    const snap = await ctx.db.collection("rewards").doc(month).get();
    return { rewards: snap.exists ? snap.data() : null };
  });

  // Team Today (Manager / Admin): who is in, late, absent, on leave, sales reported.
  app.get("/api/dashboard/today", pre, async (req) => {
    const a = req.actor;
    if (!isManager(a) && !isAnyAdmin(a)) throw forbidden("Only Managers and Admins can see the team view.");
    const q = z.object({ unit: z.string().optional() }).parse(req.query);
    const now = ctx.clock();
    const today = dateIST(now);
    const nowMin = minutesOfDayIST(now);
    const team = (await listScopedEmployees(ctx, a, q.unit)).filter((e) => e.employeeId !== a.id && e.status === "active" && e.joiningDate <= today);
    const rows = await todayRows(ctx, team, today, nowMin);
    const summary = {
      total: rows.length,
      present: rows.filter((r) => r.punchedIn).length,
      late: rows.filter((r) => r.late).length,
      absent: rows.filter((r) => r.state === "absent").length,
      onLeave: rows.filter((r) => r.state === "onLeave").length,
      salesNotReported: rows.filter((r) => r.requiresSales && !r.salesReported).length,
    };
    return { dateIST: today, summary, team: rows };
  });

  // Super Admin overview: all units on one screen (spec 11.4).
  app.get("/api/dashboard/overview", pre, async (req) => {
    const a = req.actor;
    if (!isSuperAdmin(a)) throw forbidden("Only the Super Admin can see the overview.");
    const now = ctx.clock();
    const today = dateIST(now);
    const nowMin = minutesOfDayIST(now);
    const month = monthKeyIST(now);
    const units = (await ctx.db.collection("businessUnits").get()).docs.map((d) => d.data() as BusinessUnit);
    const emps = (await ctx.db.collection("employees").get()).docs.map((d) => d.data() as EmployeeDoc).filter((e) => e.status === "active" && !e.roles.includes("superAdmin") && e.joiningDate <= today);
    const prevMonthKey = monthKeyIST(new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 2, 15)));
    const out = await Promise.all(units.map(async (u) => {
      const list = emps.filter((e) => e.businessId === u.code);
      const ids = new Set(list.map((e) => e.employeeId));
      const [rows, taskSnap, leadSnap, saleSnaps, run] = await Promise.all([
        todayRows(ctx, list, today, nowMin),
        ctx.db.collection("tasks").where("businessId", "==", u.code).get(),
        ctx.db.collection("leads").where("businessId", "==", u.code).get(),
        list.length ? ctx.db.getAll(...list.map((e) => ctx.db.collection("dailySales").doc(salesId(e.employeeId, today)))) : Promise.resolve([]),
        ctx.db.collection("payrollRuns").doc(`${u.code}_${prevMonthKey}`).get(),
      ]);
      const tasksByEmp = new Map<string, TaskDoc[]>();
      for (const d of taskSnap.docs) {
        const t = d.data() as TaskDoc;
        if (t.isTemplate || !ids.has(t.assigneeId)) continue;
        const arr = tasksByEmp.get(t.assigneeId) ?? [];
        arr.push(t);
        tasksByEmp.set(t.assigneeId, arr);
      }
      const leadsByEmp = new Map<string, LeadDoc[]>();
      for (const d of leadSnap.docs) {
        const l = d.data() as LeadDoc;
        if (!l.assigneeId || !ids.has(l.assigneeId)) continue;
        const arr = leadsByEmp.get(l.assigneeId) ?? [];
        arr.push(l);
        leadsByEmp.set(l.assigneeId, arr);
      }
      let assigned = 0;
      let done = 0;
      let followUps = 0;
      for (const e of list) {
        const tasks = summarizeTasks(tasksByEmp.get(e.employeeId) ?? [], now);
        const leads = counts(leadsByEmp.get(e.employeeId) ?? [], today, month);
        assigned += tasks.todayTotal;
        done += tasks.todayDone;
        followUps += leads.todayFollowUps + leads.overdue;
      }
      const salesByCategory: Record<string, number> = {};
      for (const sale of saleSnaps) {
        if (sale.exists) for (const [k, v] of Object.entries((sale.data() as DailySalesDoc).values)) salesByCategory[k] = (salesByCategory[k] ?? 0) + v;
      }
      return {
        unit: u.code,
        name: u.name,
        present: rows.filter((r) => r.punchedIn).length,
        late: rows.filter((r) => r.late).length,
        absent: rows.filter((r) => r.state === "absent").length,
        onLeave: rows.filter((r) => r.state === "onLeave").length,
        tasks: { assigned, done },
        followUpsDue: followUps,
        salesByCategory,
        payroll: run.exists ? { month: prevMonthKey, salary: (run.data() as PayrollRun).salaryStatus, incentive: (run.data() as PayrollRun).incentiveStatus } : null,
      };
    }));
    const byCode = new Map(out.map((row) => [row.unit, row]));
    const groups: Array<{
      parentCode: string | null;
      name: string;
      totals: { present: number; late: number; absent: number; onLeave: number; tasks: { assigned: number; done: number }; followUpsDue: number } | null;
      units: typeof out;
    }> = [];
    for (const u of units.filter((x) => !x.parentCode)) {
      const children = units.filter((x) => x.parentCode === u.code).sort((a, b) => a.code.localeCompare(b.code));
      const members = [u, ...children].map((x) => byCode.get(x.code)).filter((row): row is (typeof out)[number] => !!row);
      const grouped = u.code === "BM" || children.length > 0;
      groups.push({
        parentCode: grouped ? u.code : null,
        name: grouped ? (u.code === "BM" ? "Boys Mobiles" : u.code === "F6G1" || u.code === "F6G2" ? "FITO6" : u.name) : u.name,
        totals: grouped
          ? {
              present: members.reduce((n, r) => n + r.present, 0),
              late: members.reduce((n, r) => n + r.late, 0),
              absent: members.reduce((n, r) => n + r.absent, 0),
              onLeave: members.reduce((n, r) => n + r.onLeave, 0),
              tasks: {
                assigned: members.reduce((n, r) => n + r.tasks.assigned, 0),
                done: members.reduce((n, r) => n + r.tasks.done, 0),
              },
              followUpsDue: members.reduce((n, r) => n + r.followUpsDue, 0),
            }
          : null,
        units: members,
      });
    }
    return { dateIST: today, units: out, groups };
  });

  const teamOnly = (actor: Parameters<typeof isManager>[0]) => {
    if (!isManager(actor) && !isAnyAdmin(actor)) throw forbidden("Only a team leader or an admin can see this report.");
  };

  // One arrival sheet for the group: who came first, who is late, who is absent.
  app.get("/api/dashboard/arrival", pre, async (req) => {
    teamOnly(req.actor);
    const q = z.object({ unit: z.string().optional() }).parse(req.query);
    const now = ctx.clock();
    const today = dateIST(now);
    const nowMin = minutesOfDayIST(now);
    const team = (await listScopedEmployees(ctx, req.actor, q.unit)).filter((e) => onDay(e, today));
    const rows = await todayRows(ctx, team, today, nowMin);
    const codes = [...new Set(rows.map((r) => r.businessId))];
    const unitSnaps = codes.length ? await ctx.db.getAll(...codes.map((c) => ctx.db.collection("businessUnits").doc(c))) : [];
    const names = new Map(codes.map((c, i) => [c, unitSnaps[i]?.exists ? (unitSnaps[i]?.data() as { name: string }).name : c]));
    const units = codes.sort().map((code) => {
      const list = rows.filter((r) => r.businessId === code);
      const arrived = list.filter((r) => r.punchedIn && r.punchInAt).sort((a, b) => (a.punchInAt ?? "").localeCompare(b.punchInAt ?? ""));
      const rest = list.filter((r) => !r.punchedIn).sort((a, b) => a.name.localeCompare(b.name));
      const first = arrived[0];
      return {
        code,
        name: names.get(code) ?? code,
        first: first ? { employeeId: first.employeeId, name: first.name, punchInAt: first.punchInAt } : null,
        present: list.filter((r) => r.punchedIn).length,
        late: list.filter((r) => r.late).length,
        absent: list.filter((r) => r.state === "absent").length,
        onLeave: list.filter((r) => r.state === "onLeave").length,
        notYet: list.filter((r) => r.state === "notYet").length,
        rows: [...arrived, ...rest].map((r) => ({
          employeeId: r.employeeId,
          name: r.name,
          state: r.state,
          late: r.late,
          punchInAt: r.punchInAt,
          place: r.punchedIn ? arrived.findIndex((a) => a.employeeId === r.employeeId) + 1 : null,
        })),
      };
    });
    return { dateIST: today, units };
  });

  // Next-morning sheet from yesterday's attendance, sales and leads, plus this month and rank.
  app.get("/api/dashboard/performance", pre, async (req) => {
    teamOnly(req.actor);
    const q = z.object({ unit: z.string().optional() }).parse(req.query);
    const today = dateIST(ctx.clock());
    const yesterday = addDays(today, -1);
    const through = yesterday.slice(0, 7) === today.slice(0, 7) ? today : yesterday;
    const team = (await listScopedEmployees(ctx, req.actor, q.unit)).filter((e) => onDay(e, yesterday));
    const days = await todayRows(ctx, team, yesterday, 24 * 60);
    const units = await performancePoster(ctx, team, yesterday, through, days);
    return { yesterday, month: through.slice(0, 7), units };
  });

}

function onDay(e: EmployeeDoc, day: string): boolean {
  return e.status === "active" && !e.roles.includes("superAdmin") && e.joiningDate <= day && (!e.exitDate || e.exitDate >= day);
}

export type TodayState = "present" | "onLeave" | "absent" | "notYet";

/** `notYet` = hasn't punched in but the shift start has not passed yet; `absent` = shift started, no punch, no leave. */
export async function todayRow(ctx: AppContext, e: EmployeeDoc, today: string, nowMin: number) {
  const rows = await todayRows(ctx, [e], today, nowMin);
  return rows[0] as TodayRow;
}

export type TodayRow = ReturnType<typeof buildTodayRow>;

/** Batched: 3 Firestore round trips total regardless of team size. */
export async function todayRows(ctx: AppContext, emps: EmployeeDoc[], today: string, nowMin: number): Promise<TodayRow[]> {
  if (emps.length === 0) return [];
  const col = (name: string) => ctx.db.collection(name);
  const [attSnaps, leaveSnaps, salesSnaps] = await Promise.all([
    ctx.db.getAll(...emps.map((e) => col("attendance").doc(attendanceId(e.employeeId, today)))),
    ctx.db.getAll(...emps.map((e) => col("leaveRequests").doc(attendanceId(e.employeeId, today)))),
    ctx.db.getAll(...emps.map((e) => col("dailySales").doc(salesId(e.employeeId, today)))),
  ]);
  return emps.map((e, i) =>
    buildTodayRow(e, today, nowMin, attSnaps[i]?.data() as AttendanceDoc | undefined, leaveSnaps[i]?.data() as LeaveDoc | undefined, salesSnaps[i]?.exists ?? false),
  );
}

function buildTodayRow(e: EmployeeDoc, _today: string, nowMin: number, att: AttendanceDoc | undefined, leave: LeaveDoc | undefined, salesExists: boolean) {
  const sales = { exists: salesExists };
  const punchedIn = !!att?.punchInAt;
  const shiftStart = parseTimeOfDay(e.shift.start);
  const gym = att?.gym;
  const late = gym
    ? (["morning", "evening"] as const).some((slot) => {
        const punchIn = gym[slot].punchInAt;
        return !!punchIn && gymIsLatePunchIn(punchIn.toDate(), gym.shifts[slot].start);
      })
    : punchedIn && att?.punchInAt
      ? e.gymShiftPattern
        ? gymIsLatePunchIn(att.punchInAt.toDate(), e.shift.start)
        : minutesOfDayIST(att.punchInAt.toDate()) > shiftStart
      : false;
  let state: TodayState = "notYet";
  if (punchedIn) state = "present";
  else if (leave?.status === "approved") state = "onLeave";
  else if (nowMin > shiftStart) state = "absent";
  return {
    employeeId: e.employeeId,
    name: e.name,
    businessId: e.businessId,
    state,
    punchedIn,
    punchedOut: !!att?.punchOutAt,
    punchInAt: att?.punchInAt?.toDate().toISOString() ?? null,
    late,
    requiresSales: e.requiresSalesEntry,
    salesReported: sales.exists,
  };
}
