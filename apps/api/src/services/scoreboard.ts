import type { DocumentReference, DocumentSnapshot } from "firebase-admin/firestore";
import { addDays, computeMonthStats, reviewBoardPoints, salesBoardPoints, scoreboardPoints } from "@biglitz/shared";
import type { AppContext } from "../context.js";
import type { DailySalesDoc, EmployeeDoc, EmployeeTargetDoc, ReviewDoc } from "../types.js";
import { salesId } from "./sales.js";
import { dateRange, eligibleDates, loadDayDetails } from "./stats.js";

export const reviewId = (empId: string, date: string): string => `${empId}_${date}`;

export interface ScoreboardRow {
  employeeId: string;
  name: string;
  rank: number;
  score: number;
  discipline: number;
  reviews: number;
  sales: number;
  reviewCount: number;
}

async function readAll(ctx: AppContext, refs: DocumentReference[]): Promise<DocumentSnapshot[]> {
  const out: DocumentSnapshot[] = [];
  for (let i = 0; i < refs.length; i += 300) {
    const chunk = refs.slice(i, i + 300);
    if (chunk.length) out.push(...(await ctx.db.getAll(...chunk)));
  }
  return out;
}

async function mapPool<T, R>(items: readonly T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const idx = next++;
      const item = items[idx];
      if (item === undefined) continue;
      out[idx] = await fn(item);
    }
  });
  await Promise.all(workers);
  return out;
}

/**
 * Live ranking for one business unit, through today.
 * Discipline uses days up to yesterday (same close as the nightly score).
 * Sales and reviews include today so the board moves when staff enter them.
 */
export async function buildScoreboard(ctx: AppContext, unit: string, today: string): Promise<{ month: string; rows: ScoreboardRow[] }> {
  const month = today.slice(0, 7);
  const yesterday = addDays(today, -1);
  const disciplineUpTo = yesterday.startsWith(month) ? yesterday : null;
  const dates = dateRange(`${month}-01`, today).filter((d) => d.startsWith(month));

  const empSnap = await ctx.db.collection("employees").where("businessId", "==", unit).get();
  const emps = empSnap.docs
    .map((d) => d.data() as EmployeeDoc)
    .filter((e) => e.status === "active" && !e.roles.includes("superAdmin") && e.joiningDate <= today && (!e.exitDate || e.exitDate >= today));
  if (emps.length === 0) return { month, rows: [] };

  const [periods, targetSnaps, saleSnaps, reviewSnaps] = await Promise.all([
    mapPool(emps, 6, (e) => loadDayDetails(ctx, e, disciplineUpTo ? eligibleDates(e, month, disciplineUpTo) : [], today, ctx.clock())),
    readAll(ctx, emps.map((e) => ctx.db.collection("employeeTargets").doc(e.employeeId))),
    readAll(ctx, emps.flatMap((e) => dates.map((d) => ctx.db.collection("dailySales").doc(salesId(e.employeeId, d))))),
    readAll(ctx, emps.flatMap((e) => dates.map((d) => ctx.db.collection("reviews").doc(reviewId(e.employeeId, d))))),
  ]);

  const salesByEmp = new Map<string, number>();
  for (const snap of saleSnaps) {
    if (!snap.exists) continue;
    const doc = snap.data() as DailySalesDoc;
    salesByEmp.set(doc.employeeId, (salesByEmp.get(doc.employeeId) ?? 0) + doc.amountTotalPaise);
  }
  const reviewsByEmp = new Map<string, number>();
  for (const snap of reviewSnaps) {
    if (!snap.exists) continue;
    const doc = snap.data() as ReviewDoc;
    reviewsByEmp.set(doc.employeeId, (reviewsByEmp.get(doc.employeeId) ?? 0) + doc.count);
  }
  const bestReviews = Math.max(0, ...emps.map((e) => reviewsByEmp.get(e.employeeId) ?? 0));

  const drafted = emps.map((emp, i) => {
    const discipline = computeMonthStats(periods[i] ?? []).score;
    const target = targetSnaps[i]?.exists ? (targetSnaps[i]?.data() as EmployeeTargetDoc) : null;
    const targetPaise = target?.targetPaise && target.targetPaise > 0 ? target.targetPaise : null;
    const reviewCount = reviewsByEmp.get(emp.employeeId) ?? 0;
    const sales = salesBoardPoints(salesByEmp.get(emp.employeeId) ?? 0, targetPaise);
    const reviews = reviewBoardPoints(reviewCount, bestReviews);
    return {
      employeeId: emp.employeeId,
      name: emp.name,
      rank: 0,
      score: scoreboardPoints({ discipline, reviews, sales }),
      discipline,
      reviews,
      sales,
      reviewCount,
    };
  });

  drafted.sort((a, b) => b.score - a.score || b.sales - a.sales || b.discipline - a.discipline || a.name.localeCompare(b.name));
  let rank = 0;
  let prev = "";
  for (let i = 0; i < drafted.length; i++) {
    const row = drafted[i];
    if (!row) continue;
    const key = `${row.score}|${row.sales}|${row.discipline}`;
    if (key !== prev) {
      rank = i + 1;
      prev = key;
    }
    row.rank = rank;
  }
  return { month, rows: drafted };
}
