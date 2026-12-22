import { Timestamp } from "firebase-admin/firestore";
import {
  applyGymMisses,
  assignedGymSlots,
  evaluateGymDay,
  gymPunchInOpensAt,
  gymSalesRequiredBeforePunchOut,
  gymShiftOf,
  gymShiftsOrDefault,
  minutesOfDayIST,
  parseTimeOfDay,
  primaryShiftOf,
  type GymDayInput,
  type GymShiftPattern,
  type GymSlot,
  type GymSlotPunch,
} from "@biglitz/shared";
import type { AttendanceDoc, EmployeeDoc, GymAttendance, GymSlotAttendance } from "../types.js";

export function emptyGymSlot(): GymSlotAttendance {
  return { punchInAt: null, punchOutAt: null, punchIn: null, punchOut: null, missed: false, missingPunchOut: false };
}

export function gymConfigOf(emp: EmployeeDoc): { pattern: GymShiftPattern; shifts: ReturnType<typeof gymShiftsOrDefault> } {
  return {
    pattern: emp.gymShiftPattern ?? "both",
    shifts: gymShiftsOrDefault(emp.gymShifts),
  };
}

export function newGymAttendance(emp: EmployeeDoc): GymAttendance {
  const cfg = gymConfigOf(emp);
  return { pattern: cfg.pattern, shifts: cfg.shifts, morning: emptyGymSlot(), evening: emptyGymSlot() };
}

function slotPlain(slot: GymSlotAttendance): GymSlotPunch {
  return {
    punchIn: slot.punchInAt ? slot.punchInAt.toDate() : null,
    punchOut: slot.punchOutAt ? slot.punchOutAt.toDate() : null,
    missed: slot.missed,
    missingPunchOut: slot.missingPunchOut,
  };
}

export function gymDayInput(att: AttendanceDoc, today: string, now: Date): GymDayInput | null {
  if (!att.gym) return null;
  return {
    pattern: att.gym.pattern,
    shifts: att.gym.shifts,
    morning: slotPlain(att.gym.morning),
    evening: slotPlain(att.gym.evening),
    closed: att.dateIST < today,
    nowMin: att.dateIST < today ? 24 * 60 : minutesOfDayIST(now),
  };
}

export function applyGymMissesToDoc(att: AttendanceDoc, today: string, now: Date): AttendanceDoc {
  if (!att.gym) return att;
  const input = gymDayInput(att, today, now);
  if (!input) return att;
  const next = applyGymMisses(input);
  const gym: GymAttendance = {
    ...att.gym,
    morning: { ...att.gym.morning, missed: next.morning.missed, missingPunchOut: next.morning.missingPunchOut },
    evening: { ...att.gym.evening, missed: next.evening.missed, missingPunchOut: next.evening.missingPunchOut },
  };
  const result = evaluateGymDay(next);
  return { ...att, gym, halfDay: result.halfDay, punchInAt: firstPunchIn(gym), punchOutAt: lastPunchOutIfDone(gym, result) };
}

function firstPunchIn(gym: GymAttendance): Timestamp | null {
  const times = [gym.morning.punchInAt, gym.evening.punchInAt].filter((t): t is Timestamp => !!t);
  if (times.length === 0) return null;
  return times.reduce((a, b) => (a.toMillis() <= b.toMillis() ? a : b));
}

function lastPunchOutIfDone(gym: GymAttendance, result: { status: string }): Timestamp | null {
  if (result.status === "present") return null;
  const times = [gym.morning.punchOutAt, gym.evening.punchOutAt].filter((t): t is Timestamp => !!t);
  if (times.length === 0) return null;
  return times.reduce((a, b) => (a.toMillis() >= b.toMillis() ? a : b));
}

export function openGymSlot(gym: GymAttendance): GymSlot | null {
  if (gym.morning.punchInAt && !gym.morning.punchOutAt && !gym.morning.missingPunchOut) return "morning";
  if (gym.evening.punchInAt && !gym.evening.punchOutAt && !gym.evening.missingPunchOut) return "evening";
  return null;
}

export function nextGymPunchInSlot(gym: GymAttendance, now: Date): GymSlot | null {
  const nowMin = minutesOfDayIST(now);
  for (const slot of assignedGymSlots(gym.pattern)) {
    const punch = slot === "morning" ? gym.morning : gym.evening;
    const shift = gymShiftOf(gym.shifts, slot);
    if (punch.punchInAt || punch.missed) continue;
    if (nowMin < gymPunchInOpensAt(shift.start)) return null;
    return slot;
  }
  return null;
}

export function gymSalesNeeded(gym: GymAttendance, slot: GymSlot, now: Date, today: string, dateIST: string): boolean {
  const evening = gym.evening;
  const eveningEnded = dateIST < today || minutesOfDayIST(now) >= parseTimeOfDay(gym.shifts.evening.end);
  const eveningMissed = evening.missed || (eveningEnded && !evening.punchInAt);
  return gymSalesRequiredBeforePunchOut(gym.pattern, slot, eveningMissed);
}

export function remainingGymPunchInSlots(gym: GymAttendance): GymSlot[] {
  return assignedGymSlots(gym.pattern).filter((slot) => {
    const punch = slot === "morning" ? gym.morning : gym.evening;
    return !punch.punchInAt && !punch.missed;
  });
}

export function syncPrimaryShift(emp: EmployeeDoc): EmployeeDoc {
  if (!emp.gymShiftPattern) return emp;
  const shifts = gymShiftsOrDefault(emp.gymShifts);
  return { ...emp, gymShifts: shifts, shift: primaryShiftOf(emp.gymShiftPattern, shifts) };
}
