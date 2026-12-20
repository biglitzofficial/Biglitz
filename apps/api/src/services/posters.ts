import type { DocumentReference, DocumentSnapshot } from "firebase-admin/firestore";
import { dateIST } from "@biglitz/shared";
import type { AppContext } from "../context.js";
import type { DailySalesDoc, EmployeeDoc } from "../types.js";
import { isOpen, type LeadDoc } from "./leads.js";
import { salesId } from "./sales.js";
import { buildScoreboard } from "./scoreboard.js";
import { dateRange } from "./stats.js";

export type DayState = "present" | "onLeave" | "absent" | "notYet";

export interface YesterdayRow {
  employeeId: string;
  state: DayState;
  late: boolean;
}

export interface PerformancePerson {
  employeeId: string;
  name: string;
  rank: number | null;
  score: number | null;
  monthSalesPaise: number;
  monthQty: number;
  yesterday: {
    state: DayState;
    late: boolean;
    salesPaise: number;
    qty: number;
    /** Leads created yesterday and assigned to this person. */
    leadsTaken: number;
    /** Of those, still not closed. */
    leadsOpen: number;
  };
}

export interface PerformanceUnit {
  code: string;
  name: string;
  people: PerformancePerson[];
}

async function readAll(ctx: AppContext, refs: DocumentReference[]): Promise<DocumentSnapshot[]> {
  const out: DocumentSnapshot[] = [];
  for (let i = 0; i < refs.length; i += 300) {
    const chunk = refs.slice(i, i + 300);
    if (chunk.length) out.push(...(await ctx.db.getAll(...chunk)));
  }
  return out;
}

const qtyOf = (doc: DailySalesDoc): number => Object.values(doc.quantities ?? {}).reduce((s, n) => s + n, 0);

/**
 * Morning sheet: what each person did yesterday, this month's sales, and their unit rank.
 * Rank is the live scoreboard (discipline 25 / reviews 25 / sales 50), not the reward ranking.
 */
export async function performancePoster(ctx: AppContext, emps: EmployeeDoc[], yesterday: string, through: string, days: YesterdayRow[]): Promise<PerformanceUnit[]> {
  const byUnit = new Map<string, EmployeeDoc[]>();
  for (const e of emps) byUnit.set(e.businessId, [...(byUnit.get(e.businessId) ?? []), e]);
  const codes = [...byUnit.keys()];
  if (codes.length === 0) return [];

  const month = through.slice(0, 7);
  const dates = dateRange(`${month}-01`, through).filter((d) => d.startsWith(month));
  const units = await Promise.all(codes.map(async (code) => {
    const list = byUnit.get(code) ?? [];
    const [unitSnap, board, saleSnaps, leadSnap] = await Promise.all([
      ctx.db.collection("businessUnits").doc(code).get(),
      buildScoreboard(ctx, code, through),
      readAll(ctx, list.flatMap((e) => dates.map((d) => ctx.db.collection("dailySales").doc(salesId(e.employeeId, d))))),
      ctx.db.collection("leads").where("businessId", "==", code).get(),
    ]);
    const rank = new Map(board.rows.map((r) => [r.employeeId, r]));
    const monthSales = new Map<string, { paise: number; qty: number }>();
    const ySales = new Map<string, { paise: number; qty: number }>();
    for (const snap of saleSnaps) {
      if (!snap.exists) continue;
      const doc = snap.data() as DailySalesDoc;
      const bucket = monthSales.get(doc.employeeId) ?? { paise: 0, qty: 0 };
      bucket.paise += doc.amountTotalPaise;
      bucket.qty += qtyOf(doc);
      monthSales.set(doc.employeeId, bucket);
      if (doc.dateIST === yesterday) ySales.set(doc.employeeId, { paise: doc.amountTotalPaise, qty: qtyOf(doc) });
    }
    const taken = new Map<string, { taken: number; open: number }>();
    for (const d of leadSnap.docs) {
      const lead = d.data() as LeadDoc;
      if (!lead.assigneeId || !lead.createdAt) continue;
      if (dateIST(lead.createdAt.toDate()) !== yesterday) continue;
      const row = taken.get(lead.assigneeId) ?? { taken: 0, open: 0 };
      row.taken += 1;
      if (isOpen(lead.status)) row.open += 1;
      taken.set(lead.assigneeId, row);
    }
    const day = new Map(days.filter((r) => list.some((e) => e.employeeId === r.employeeId)).map((r) => [r.employeeId, r]));
    const people: PerformancePerson[] = list.map((e) => {
      const y = day.get(e.employeeId);
      const leads = taken.get(e.employeeId) ?? { taken: 0, open: 0 };
      const ys = ySales.get(e.employeeId) ?? { paise: 0, qty: 0 };
      const ms = monthSales.get(e.employeeId) ?? { paise: 0, qty: 0 };
      const placed = rank.get(e.employeeId);
      return {
        employeeId: e.employeeId,
        name: e.name,
        rank: placed?.rank ?? null,
        score: placed?.score ?? null,
        monthSalesPaise: ms.paise,
        monthQty: ms.qty,
        yesterday: {
          state: y?.state ?? "absent",
          late: y?.late ?? false,
          salesPaise: ys.paise,
          qty: ys.qty,
          leadsTaken: leads.taken,
          leadsOpen: leads.open,
        },
      };
    });
    people.sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999) || a.name.localeCompare(b.name));
    return { code, name: unitSnap.exists ? (unitSnap.data() as { name: string }).name : code, people };
  }));
  return units.sort((a, b) => a.name.localeCompare(b.name));
}
