/** Live unit scoreboard. Each part is 0–100. Together they are 100% of the board. */
export const SCOREBOARD_WEIGHTS = { discipline: 0.25, reviews: 0.25, sales: 0.5 } as const;

const clamp100 = (n: number): number => Math.max(0, Math.min(100, n));
const round1 = (n: number): number => Math.round(n * 10) / 10;

/**
 * Sales part: how much of the person's own monthly target they have sold, capped at 100.
 * No target means 0. Going past the target does not add more than 50 points to the board.
 */
export function salesBoardPoints(salesPaise: number, targetPaise: number | null): number {
  if (!targetPaise || targetPaise <= 0 || salesPaise <= 0) return 0;
  return round1(clamp100((salesPaise / targetPaise) * 100));
}

/**
 * Review part: this person's testimonials this month compared with the best in the same unit.
 * Nobody has a review yet means everyone is 0.
 */
export function reviewBoardPoints(count: number, bestInUnit: number): number {
  if (bestInUnit <= 0 || count <= 0) return 0;
  return round1(clamp100((count / bestInUnit) * 100));
}

/** 25% discipline + 25% reviews + 50% sales. Result is 0–100, one decimal. */
export function scoreboardPoints(parts: { discipline: number; reviews: number; sales: number }): number {
  const total =
    clamp100(parts.discipline) * SCOREBOARD_WEIGHTS.discipline +
    clamp100(parts.reviews) * SCOREBOARD_WEIGHTS.reviews +
    clamp100(parts.sales) * SCOREBOARD_WEIGHTS.sales;
  return round1(total);
}
