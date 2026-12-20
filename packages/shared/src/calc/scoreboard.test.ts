import { describe, expect, it } from "vitest";
import { reviewBoardPoints, salesBoardPoints, scoreboardPoints } from "./scoreboard.js";

describe("scoreboard", () => {
  it("weights discipline 25, reviews 25 and sales 50", () => {
    expect(scoreboardPoints({ discipline: 100, reviews: 100, sales: 100 })).toBe(100);
    expect(scoreboardPoints({ discipline: 80, reviews: 40, sales: 50 })).toBe(55);
    expect(scoreboardPoints({ discipline: 0, reviews: 0, sales: 0 })).toBe(0);
  });

  it("caps each part at 100 so the board cannot pass 100", () => {
    expect(scoreboardPoints({ discipline: 200, reviews: 200, sales: 200 })).toBe(100);
  });

  it("turns target achievement into the sales part", () => {
    expect(salesBoardPoints(150_000, 300_000)).toBe(50);
    expect(salesBoardPoints(300_000, 300_000)).toBe(100);
    expect(salesBoardPoints(450_000, 300_000)).toBe(100);
    expect(salesBoardPoints(100_000, null)).toBe(0);
    expect(salesBoardPoints(0, 300_000)).toBe(0);
  });

  it("scores reviews against the best person in the unit", () => {
    expect(reviewBoardPoints(4, 8)).toBe(50);
    expect(reviewBoardPoints(8, 8)).toBe(100);
    expect(reviewBoardPoints(0, 8)).toBe(0);
    expect(reviewBoardPoints(3, 0)).toBe(0);
  });
});
