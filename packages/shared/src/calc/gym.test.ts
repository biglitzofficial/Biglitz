import { describe, expect, it } from "vitest";
import {
  evaluateGymDay,
  gymIsLatePunchIn,
  gymIsOnTimePunchIn,
  gymPunchInOpensAt,
  gymSalesRequiredBeforePunchOut,
  gymShiftOnTime,
  GYM_DEFAULT_EVENING,
  GYM_DEFAULT_MORNING,
  type GymDayInput,
  type GymSlotPunch,
} from "./gym.js";

const ist = (hms: string): Date => {
  const [h = 0, m = 0, s = 0] = hms.split(":").map(Number);
  return new Date(Date.UTC(2026, 10, 16, h, m, s) - 330 * 60_000);
};

const empty = (): GymSlotPunch => ({ punchIn: null, punchOut: null, missed: false, missingPunchOut: false });

const day = (over: Partial<GymDayInput> = {}): GymDayInput => ({
  pattern: "both",
  shifts: { morning: GYM_DEFAULT_MORNING, evening: GYM_DEFAULT_EVENING },
  morning: empty(),
  evening: empty(),
  closed: true,
  nowMin: 23 * 60,
  ...over,
});

describe("gym punch windows and on-time", () => {
  it("opens 10 minutes before start; 15 minutes after start is still on time", () => {
    expect(gymPunchInOpensAt("06:00")).toBe(5 * 60 + 50);
    expect(gymIsOnTimePunchIn(ist("06:15:00"), "06:00")).toBe(true);
    expect(gymIsOnTimePunchIn(ist("06:15:59"), "06:00")).toBe(true);
    expect(gymIsLatePunchIn(ist("06:16:00"), "06:00")).toBe(true);
    expect(gymShiftOnTime(ist("06:15:00"), ist("10:00:00"), GYM_DEFAULT_MORNING)).toBe(true);
    expect(gymShiftOnTime(ist("06:16:00"), ist("10:00:00"), GYM_DEFAULT_MORNING)).toBe(false);
  });
});

describe("gym day result", () => {
  it("both shifts on time is a full on-time day", () => {
    const r = evaluateGymDay(
      day({
        morning: { punchIn: ist("06:00:00"), punchOut: ist("10:00:00"), missed: false, missingPunchOut: false },
        evening: { punchIn: ist("17:00:00"), punchOut: ist("22:00:00"), missed: false, missingPunchOut: false },
      }),
    );
    expect(r.status).toBe("onTime");
    expect(r.present).toBe(1);
    expect(r.onTime).toBe(true);
  });

  it("missed morning and present evening is half day", () => {
    const r = evaluateGymDay(
      day({
        evening: { punchIn: ist("17:00:00"), punchOut: ist("22:00:00"), missed: false, missingPunchOut: false },
      }),
    );
    expect(r.status).toBe("halfDay");
    expect(r.present).toBe(0.5);
    expect(r.halfDay).toBe(true);
  });

  it("missed both shifts is absent / full-day leave", () => {
    const r = evaluateGymDay(day());
    expect(r.status).toBe("absent");
    expect(r.present).toBe(0);
  });

  it("morning-only miss is a full day absent", () => {
    const r = evaluateGymDay(day({ pattern: "morning" }));
    expect(r.present).toBe(0);
    expect(r.status).toBe("absent");
  });

  it("after morning punch-out the day stays present until evening is done", () => {
    const r = evaluateGymDay(
      day({
        closed: false,
        nowMin: 12 * 60,
        morning: { punchIn: ist("06:00:00"), punchOut: ist("10:00:00"), missed: false, missingPunchOut: false },
      }),
    );
    expect(r.status).toBe("present");
    expect(r.present).toBe(1);
    expect(r.onTime).toBe(false);
  });

  it("morning punch-in without punch-out is missing punch-out, not half day", () => {
    const r = evaluateGymDay(
      day({
        morning: { punchIn: ist("06:00:00"), punchOut: null, missed: false, missingPunchOut: false },
        evening: { punchIn: ist("17:00:00"), punchOut: ist("22:00:00"), missed: false, missingPunchOut: false },
      }),
    );
    expect(r.status).toBe("missingPunchOut");
    expect(r.present).toBe(1);
    expect(r.halfDay).toBe(false);
  });
});

describe("gym sales before last punch-out", () => {
  it("asks for sales on the last punch-out of the day", () => {
    expect(gymSalesRequiredBeforePunchOut("both", "morning", false)).toBe(false);
    expect(gymSalesRequiredBeforePunchOut("both", "evening", false)).toBe(true);
    expect(gymSalesRequiredBeforePunchOut("both", "morning", true)).toBe(true);
    expect(gymSalesRequiredBeforePunchOut("morning", "morning", false)).toBe(true);
    expect(gymSalesRequiredBeforePunchOut("evening", "evening", false)).toBe(true);
  });
});
