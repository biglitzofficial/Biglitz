import type { FastifyInstance } from "fastify";
import { Timestamp } from "firebase-admin/firestore";
import { z } from "zod";
import { dateIST, reviewEntryInput, SCOREBOARD_WEIGHTS } from "@biglitz/shared";
import type { AppContext } from "../context.js";
import { isAdminOf } from "../access.js";
import { forbidden } from "../http.js";
import type { ReviewDoc } from "../types.js";
import { assertMonthUnlocked } from "../services/lock.js";
import { buildScoreboard, reviewId } from "../services/scoreboard.js";
import { guard } from "./guard.js";

export function registerScoreboardRoutes(app: FastifyInstance, ctx: AppContext): void {
  const pre = { preHandler: guard(ctx) };

  // Own unit for staff. An admin may pass another unit they manage.
  app.get("/api/scoreboard", pre, async (req) => {
    const q = z.object({ unit: z.string().optional() }).parse(req.query);
    const unit = q.unit ?? req.actor.emp.businessId;
    if (unit !== req.actor.emp.businessId && !(req.actor.emp.managerBusinessIds ?? []).includes(unit) && !isAdminOf(req.actor, unit)) {
      throw forbidden("You can only see your own unit's scoreboard.");
    }
    const today = dateIST(ctx.clock());
    const board = await buildScoreboard(ctx, unit, today);
    const mine = await ctx.db.collection("reviews").doc(reviewId(req.actor.id, today)).get();
    return {
      month: board.month,
      dateIST: today,
      weights: {
        discipline: SCOREBOARD_WEIGHTS.discipline * 100,
        reviews: SCOREBOARD_WEIGHTS.reviews * 100,
        sales: SCOREBOARD_WEIGHTS.sales * 100,
      },
      todayReviews: mine.exists ? (mine.data() as ReviewDoc).count : 0,
      entries: board.rows,
    };
  });

  app.post("/api/reviews/today", pre, async (req) => {
    const input = reviewEntryInput.parse(req.body);
    const today = dateIST(ctx.clock());
    const emp = req.actor.emp;
    const ref = ctx.db.collection("reviews").doc(reviewId(req.actor.id, today));
    await ctx.db.runTransaction(async (tx) => {
      await assertMonthUnlocked(ctx, emp.businessId, today, tx);
      const doc: ReviewDoc = { employeeId: req.actor.id, businessId: emp.businessId, dateIST: today, count: input.count };
      tx.set(ref, { ...doc, updatedAt: Timestamp.fromDate(ctx.clock()) });
    });
    return { dateIST: today, count: input.count };
  });
}
