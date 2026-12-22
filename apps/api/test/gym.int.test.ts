import { beforeEach, describe, expect, it } from "vitest";
import { createHarness, gpsAt, ist, seedBasics, BM_LOC } from "./harness.js";
import { createStaff, punch, submitNoSales } from "./flows.js";

const h = createHarness();

beforeEach(async () => {
  await h.reset();
  h.setNow("2026-11-16 09:00:00");
  await seedBasics(h);
  const marked = await h.call("PATCH", "/api/units/F6G1", {
    as: "SA001",
    body: { businessKind: "gym", location: { ...BM_LOC, radiusMeters: 100 }, reason: "Mark as gym for dual shifts" },
  });
  if (marked.status !== 200) throw new Error(`mark gym failed: ${marked.status} ${marked.raw}`);
});

async function gymStaff(name: string, mobile: string, extra: { managerId?: string; gymShiftPattern?: "both" | "morning" | "evening" } = {}) {
  const id = await createStaff(h, { name, mobile, businessId: "F6G1", managerId: extra.managerId ?? null });
  if (extra.gymShiftPattern && extra.gymShiftPattern !== "both") {
    const r = await h.call("PUT", `/api/employees/${id}/gym-shift`, {
      as: "SA001",
      body: {
        gymShiftPattern: extra.gymShiftPattern,
        gymShifts: { morning: { start: "06:00", end: "10:00" }, evening: { start: "17:00", end: "22:00" } },
        reason: "Set pattern",
      },
    });
    if (r.status !== 200) throw new Error(`gym-shift failed: ${r.status} ${r.raw}`);
  }
  return id;
}

const dayStatus = async (id: string) =>
  (await h.call("GET", `/api/attendance/calendar?month=2026-11`, { as: id })).body.days.find((d: { date: string }) => d.date === "2026-11-16") as {
    status: string;
    present: number;
  };

describe("gym dual-shift attendance", () => {
  it("non-gym units still allow only one punch-in per day", async () => {
    const id = await createStaff(h, { name: "A", mobile: "9876500001" });
    expect((await punch(h, id, "in", gpsAt(10))).status).toBe(200);
    const again = await punch(h, id, "in", gpsAt(10));
    expect(again.status).toBe(409);
    expect(again.body.code).toBe("ALREADY_PUNCHED_IN");
  });

  it("punch-in opens 10 minutes before start; 06:15 is on time and 06:16 is late", async () => {
    const onTime = await gymStaff("On", "9876500101");
    const late = await gymStaff("Late", "9876500102");
    h.setNow(ist("2026-11-16 05:49:00"));
    expect((await punch(h, onTime, "in", gpsAt(10))).body.code).toBe("TOO_EARLY");
    h.setNow(ist("2026-11-16 06:15:00"));
    expect((await punch(h, onTime, "in", gpsAt(10))).status).toBe(200);
    h.setNow(ist("2026-11-16 10:00:00"));
    expect((await punch(h, onTime, "out", gpsAt(10))).status).toBe(200);
    h.setNow(ist("2026-11-16 17:00:00"));
    expect((await punch(h, onTime, "in", gpsAt(10))).status).toBe(200);
    await submitNoSales(h, onTime);
    h.setNow(ist("2026-11-16 22:00:00"));
    expect((await punch(h, onTime, "out", gpsAt(10))).status).toBe(200);

    h.setNow(ist("2026-11-16 06:16:00"));
    expect((await punch(h, late, "in", gpsAt(10))).status).toBe(200);
    h.setNow(ist("2026-11-16 10:00:00"));
    expect((await punch(h, late, "out", gpsAt(10))).status).toBe(200);
    h.setNow(ist("2026-11-16 17:00:00"));
    expect((await punch(h, late, "in", gpsAt(10))).status).toBe(200);
    await submitNoSales(h, late);
    h.setNow(ist("2026-11-16 22:00:00"));
    expect((await punch(h, late, "out", gpsAt(10))).status).toBe(200);

    h.setNow("2026-11-17 08:00:00");
    expect((await dayStatus(onTime)).status).toBe("onTime");
    expect((await dayStatus(late)).status).toBe("late");
  });

  it("morning punch-out does not need sales; evening punch-out does; late morning punch-out warns", async () => {
    const id = await gymStaff("G", "9876500103");
    h.setNow(ist("2026-11-16 06:00:00"));
    expect((await punch(h, id, "in", gpsAt(10))).status).toBe(200);
    h.setNow(ist("2026-11-16 10:20:00"));
    const morningOut = await punch(h, id, "out", gpsAt(10));
    expect(morningOut.status).toBe(200);
    expect(morningOut.body.warning).toMatch(/Late punch-out/);
    expect(morningOut.body.attendance.state).toBe("notPunchedIn");

    h.setNow(ist("2026-11-16 17:00:00"));
    expect((await punch(h, id, "in", gpsAt(10))).status).toBe(200);
    h.setNow(ist("2026-11-16 22:00:00"));
    const blocked = await punch(h, id, "out", gpsAt(10));
    expect(blocked.status).toBe(409);
    expect(blocked.body.code).toBe("SALES_REQUIRED");
    await submitNoSales(h, id);
    expect((await punch(h, id, "out", gpsAt(10))).status).toBe(200);
  });

  it("missed morning and present evening is a half day; missed both is absent", async () => {
    const half = await gymStaff("Half", "9876500104");
    const none = await gymStaff("None", "9876500105");
    h.setNow(ist("2026-11-16 17:00:00"));
    expect((await punch(h, half, "in", gpsAt(10))).status).toBe(200);
    await submitNoSales(h, half);
    h.setNow(ist("2026-11-16 22:00:00"));
    expect((await punch(h, half, "out", gpsAt(10))).status).toBe(200);

    h.setNow("2026-11-17 08:00:00");
    expect(await dayStatus(half)).toMatchObject({ status: "halfDay", present: 0.5 });
    expect(await dayStatus(none)).toMatchObject({ status: "absent", present: 0 });
  });

  it("morning-only miss is a full-day absence", async () => {
    const id = await gymStaff("Part", "9876500106", { gymShiftPattern: "morning" });
    h.setNow("2026-11-17 08:00:00");
    expect(await dayStatus(id)).toMatchObject({ status: "absent", present: 0 });
  });

  it("evening late alert fires at start + 16 min if evening punch-in is missing", async () => {
    const mgr = await createStaff(h, { name: "Mgr", mobile: "9876500109", businessId: "F6G1", roles: ["manager"] });
    const id = await gymStaff("A", "9876500107", { managerId: mgr });
    const { buildHandlers } = await import("../src/cron/jobs.js");
    const handlers = buildHandlers(h.ctx);
    h.setNow(ist("2026-11-16 06:00:00"));
    await punch(h, id, "in", gpsAt(10));
    h.setNow(ist("2026-11-16 10:00:00"));
    await punch(h, id, "out", gpsAt(10));
    h.setNow(ist("2026-11-16 17:15:00"));
    await handlers["lateAlerts"]?.({ slot: "x", now: h.now() });
    expect(h.notifier.events.filter((e) => e.template === "late_punch_in")).toHaveLength(0);
    h.setNow(ist("2026-11-16 17:16:00"));
    await handlers["lateAlerts"]?.({ slot: "y", now: h.now() });
    expect(h.notifier.events.filter((e) => e.template === "late_punch_in" && e.toEmployeeId === mgr)).toHaveLength(1);
  });
});
