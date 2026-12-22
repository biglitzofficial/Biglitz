import type { AttendanceStatus } from "./attendance.js";
import { minutesOfDayIST, parseTimeOfDay } from "./time.js";

export const GYM_EARLY_PUNCH_MINUTES = 10;
export const GYM_ON_TIME_GRACE_MINUTES = 15;
export const GYM_LATE_ALERT_MINUTES = 16;

export const GYM_DEFAULT_MORNING = { start: "06:00", end: "10:00" };
export const GYM_DEFAULT_EVENING = { start: "17:00", end: "22:00" };

export const GYM_SHIFT_PATTERNS = ["both", "morning", "evening"] as const;
export type GymShiftPattern = (typeof GYM_SHIFT_PATTERNS)[number];
export type GymSlot = "morning" | "evening";
export type ShiftTimes = { start: string; end: string };
export type GymShifts = { morning: ShiftTimes; evening: ShiftTimes };

export interface GymSlotPunch {
  punchIn: Date | null;
  punchOut: Date | null;
  missed: boolean;
  missingPunchOut: boolean;
}

export interface GymDayInput {
  pattern: GymShiftPattern;
  shifts: GymShifts;
  morning: GymSlotPunch;
  evening: GymSlotPunch;
  /** Day is over (past date, or after 23:59 IST). */
  closed: boolean;
  nowMin: number;
}

export function gymShiftsOrDefault(shifts?: Partial<GymShifts> | null): GymShifts {
  return {
    morning: shifts?.morning ?? { ...GYM_DEFAULT_MORNING },
    evening: shifts?.evening ?? { ...GYM_DEFAULT_EVENING },
  };
}

export function assignedGymSlots(pattern: GymShiftPattern): GymSlot[] {
  if (pattern === "morning") return ["morning"];
  if (pattern === "evening") return ["evening"];
  return ["morning", "evening"];
}

export function gymShiftOf(shifts: GymShifts, slot: GymSlot): ShiftTimes {
  return slot === "morning" ? shifts.morning : shifts.evening;
}

/** Primary `shift` stored on the employee for non-gym screens. */
export function primaryShiftOf(pattern: GymShiftPattern, shifts: GymShifts): ShiftTimes {
  if (pattern === "evening") return shifts.evening;
  return shifts.morning;
}

export function gymPunchInOpensAt(shiftStart: string): number {
  return parseTimeOfDay(shiftStart) - GYM_EARLY_PUNCH_MINUTES;
}

export function gymIsOnTimePunchIn(punchIn: Date, shiftStart: string): boolean {
  return minutesOfDayIST(punchIn) <= parseTimeOfDay(shiftStart) + GYM_ON_TIME_GRACE_MINUTES;
}

export function gymIsLatePunchIn(punchIn: Date, shiftStart: string): boolean {
  return !gymIsOnTimePunchIn(punchIn, shiftStart);
}

export function gymShiftOnTime(punchIn: Date, punchOut: Date | null, shift: ShiftTimes): boolean {
  if (!punchOut) return false;
  return gymIsOnTimePunchIn(punchIn, shift.start) && minutesOfDayIST(punchOut) >= parseTimeOfDay(shift.end);
}

export function gymLateAlertDue(nowMin: number, shiftStart: string): boolean {
  return nowMin >= parseTimeOfDay(shiftStart) + GYM_LATE_ALERT_MINUTES;
}

function slotEnded(slot: GymSlotPunch, shift: ShiftTimes, closed: boolean, nowMin: number): boolean {
  return closed || nowMin >= parseTimeOfDay(shift.end);
}

/** Mark a slot missed if it ended with no punch-in. Does not change a slot that was punched. */
export function applyGymMisses(input: GymDayInput): GymDayInput {
  const next = {
    ...input,
    morning: { ...input.morning },
    evening: { ...input.evening },
  };
  for (const slot of assignedGymSlots(input.pattern)) {
    const punch = slot === "morning" ? next.morning : next.evening;
    const shift = gymShiftOf(input.shifts, slot);
    if (!punch.punchIn && slotEnded(punch, shift, input.closed, input.nowMin)) punch.missed = true;
    if (punch.punchIn && !punch.punchOut && (input.closed || (slot === "morning" && input.pattern === "both" && input.nowMin >= parseTimeOfDay(input.shifts.evening.start)))) {
      punch.missingPunchOut = true;
    }
    if (punch.punchIn && !punch.punchOut && input.closed) punch.missingPunchOut = true;
  }
  return next;
}

export interface GymDayResult {
  status: AttendanceStatus;
  present: number;
  onTime: boolean;
  late: boolean;
  halfDay: boolean;
  missedSlots: GymSlot[];
}

export function evaluateGymDay(raw: GymDayInput): GymDayResult {
  const day = applyGymMisses(raw);
  const slots = assignedGymSlots(day.pattern);
  const punches = slots.map((slot) => (slot === "morning" ? day.morning : day.evening));
  const missedSlots = slots.filter((slot) => (slot === "morning" ? day.morning.missed : day.evening.missed) && !(slot === "morning" ? day.morning.punchIn : day.evening.punchIn));
  const punched = punches.filter((p) => p.punchIn);
  const pending = slots.filter((slot) => {
    const punch = slot === "morning" ? day.morning : day.evening;
    const shift = gymShiftOf(day.shifts, slot);
    return !punch.punchIn && !punch.missed && !slotEnded(punch, shift, day.closed, day.nowMin);
  });

  const late = punched.some((p) => {
    const slot = p === day.morning ? "morning" : "evening";
    return p.punchIn ? gymIsLatePunchIn(p.punchIn, gymShiftOf(day.shifts, slot).start) : false;
  });

  if (punched.length === 0 && pending.length > 0 && !day.closed) {
    return { status: "absent", present: 0, onTime: false, late: false, halfDay: false, missedSlots };
  }
  if (punched.length === 0) {
    return { status: "absent", present: 0, onTime: false, late: false, halfDay: false, missedSlots };
  }

  const half = missedSlots.length > 0 && punched.length < slots.length;
  if (pending.length > 0 && !day.closed) {
    const open = punched.find((p) => !p.punchOut && !p.missingPunchOut);
    if (open) return { status: half ? "halfDay" : "present", present: half ? 0.5 : 1, onTime: false, late, halfDay: half, missedSlots };
    if (punched.some((p) => !p.punchOut)) {
      return { status: "missingPunchOut", present: half ? 0.5 : 1, onTime: false, late, halfDay: half, missedSlots };
    }
    return { status: half ? "halfDay" : "present", present: half ? 0.5 : 1, onTime: false, late, halfDay: half, missedSlots };
  }
  if (half) {
    return { status: "halfDay", present: 0.5, onTime: false, late, halfDay: true, missedSlots };
  }

  const open = punched.find((p) => !p.punchOut);
  if (open && !day.closed && !open.missingPunchOut) {
    return { status: "present", present: 1, onTime: false, late, halfDay: false, missedSlots };
  }
  if (punched.some((p) => !p.punchOut)) {
    return { status: "missingPunchOut", present: 1, onTime: false, late, halfDay: false, missedSlots };
  }

  const early = slots.some((slot) => {
    const punch = slot === "morning" ? day.morning : day.evening;
    return punch.punchOut && minutesOfDayIST(punch.punchOut) < parseTimeOfDay(gymShiftOf(day.shifts, slot).end);
  });
  if (early) return { status: "earlyLeave", present: 1, onTime: false, late, halfDay: false, missedSlots };

  const onTime = slots.every((slot) => {
    const punch = slot === "morning" ? day.morning : day.evening;
    return punch.punchIn && gymShiftOnTime(punch.punchIn, punch.punchOut, gymShiftOf(day.shifts, slot));
  });
  if (late || !onTime) return { status: "late", present: 1, onTime: false, late: true, halfDay: false, missedSlots };
  return { status: "onTime", present: 1, onTime: true, late: false, halfDay: false, missedSlots };
}

export function gymSalesRequiredBeforePunchOut(pattern: GymShiftPattern, slot: GymSlot, eveningMissedOrDone: boolean): boolean {
  if (pattern === "morning") return slot === "morning";
  if (pattern === "evening") return slot === "evening";
  if (slot === "evening") return true;
  return eveningMissedOrDone;
}
