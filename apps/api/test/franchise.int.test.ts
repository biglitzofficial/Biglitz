import { beforeEach, describe, expect, it } from "vitest";
import { createHarness, seedBasics } from "./harness.js";
import { createStaff } from "./flows.js";

const h = createHarness();

beforeEach(async () => {
  await h.reset();
  h.setNow("2026-11-16 09:00:00");
  await seedBasics(h);
});

describe("Boys Mobiles franchises", () => {
  it("lets only the Super Admin create a franchise under BM", async () => {
    const admin = await createStaff(h, { name: "Adm", mobile: "9876500010", roles: ["admin"], adminBusinessIds: ["BM"] });
    expect((await h.call("POST", "/api/units", { as: admin, body: { name: "Boys Mobiles Franchise 1", code: "BM01", businessKind: "boysMobiles", parentCode: "BM" } })).status).toBe(403);
    const created = await h.call("POST", "/api/units", {
      as: "SA001",
      body: { name: "Boys Mobiles Franchise 1", code: "BM01", businessKind: "boysMobiles", parentCode: "BM" },
    });
    expect(created.status).toBe(200);
    expect(created.body.unit.parentCode).toBe("BM");
    expect(created.body.unit.salesCategories).toEqual([]);
    expect((await h.call("POST", "/api/units", { as: "SA001", body: { name: "Nope", code: "GZ9", businessKind: "gyrozStudio", parentCode: "GZ" } })).status).toBe(400);
    const gym = await h.call("POST", "/api/units", { as: "SA001", body: { name: "FITO6 Gym 3", code: "F6G3", businessKind: "gym", parentCode: "F6G1" } });
    expect(gym.status).toBe(200);
    expect(gym.body.unit.parentCode).toBe("F6G1");
    expect(gym.body.unit.businessKind).toBe("gym");
    expect(gym.body.unit.salesStyle).toBe("package");
  });

  it("gives a franchise hire the ID 26BM01001", async () => {
    expect((await h.call("POST", "/api/units", { as: "SA001", body: { name: "Boys Mobiles Franchise 1", code: "BM01", businessKind: "boysMobiles", parentCode: "BM" } })).status).toBe(200);
    const id = await createStaff(h, { name: "Fran", mobile: "9876500202", businessId: "BM01", joiningDate: "2026-03-01" });
    expect(id).toBe("26BM01001");
  });

  it("lets a BM Admin open franchise staff, and blocks other Admins and the franchise Admin from BM", async () => {
    expect((await h.call("POST", "/api/units", { as: "SA001", body: { name: "Boys Mobiles Franchise 1", code: "BM01", businessKind: "boysMobiles", parentCode: "BM" } })).status).toBe(200);
    expect((await h.call("POST", "/api/units", { as: "SA001", body: { name: "Boys Mobiles Franchise 2", code: "BM02", businessKind: "boysMobiles", parentCode: "BM" } })).status).toBe(200);
    const bmAdmin = await createStaff(h, { name: "BmAdm", mobile: "9876500011", roles: ["admin"], adminBusinessIds: ["BM"] });
    const gymAdmin = await createStaff(h, { name: "GymAdm", mobile: "9876500012", businessId: "F6G1", roles: ["admin"], adminBusinessIds: ["F6G1"] });
    const franAdmin = await createStaff(h, { name: "FranAdm", mobile: "9876500013", businessId: "BM01", roles: ["admin"], adminBusinessIds: ["BM01"] });
    const franStaff = await createStaff(h, { name: "FranStaff", mobile: "9876500014", businessId: "BM01" });
    const bmStaff = await createStaff(h, { name: "BmStaff", mobile: "9876500015", businessId: "BM" });

    expect((await h.call("GET", `/api/employees/${franStaff}`, { as: bmAdmin })).status).toBe(200);
    expect((await h.call("GET", `/api/employees/${franStaff}`, { as: gymAdmin })).status).toBe(403);
    expect((await h.call("GET", `/api/employees/${bmStaff}`, { as: franAdmin })).status).toBe(403);
    expect((await h.call("GET", `/api/employees/${franStaff}`, { as: franAdmin })).status).toBe(200);
    const other = await createStaff(h, { name: "OtherFran", mobile: "9876500016", businessId: "BM02" });
    expect((await h.call("GET", `/api/employees/${other}`, { as: franAdmin })).status).toBe(403);

    const units = await h.call("GET", "/api/units", { as: bmAdmin });
    expect(units.status).toBe(200);
    expect((units.body.units as Array<{ code: string }>).map((u) => u.code).sort()).toEqual(["BM", "BM01", "BM02"]);
  });

  it("groups Super Admin overview under Boys Mobiles and FITO6 and still lists the other units", async () => {
    expect((await h.call("POST", "/api/units", { as: "SA001", body: { name: "Boys Mobiles Franchise 1", code: "BM01", businessKind: "boysMobiles", parentCode: "BM" } })).status).toBe(200);
    expect((await h.call("POST", "/api/units", { as: "SA001", body: { name: "FITO6 Gym 3", code: "F6G3", businessKind: "gym", parentCode: "F6G1" } })).status).toBe(200);
    const overview = await h.call("GET", "/api/dashboard/overview", { as: "SA001" });
    expect(overview.status).toBe(200);
    const groups = overview.body.groups as Array<{ parentCode: string | null; name: string; units: Array<{ unit: string }> }>;
    const boys = groups.find((g) => g.parentCode === "BM");
    expect(boys?.name).toBe("Boys Mobiles");
    expect(boys?.units.map((u) => u.unit)).toEqual(["BM", "BM01"]);
    const fito = groups.find((g) => g.parentCode === "F6G1");
    expect(fito?.name).toBe("FITO6");
    expect(fito?.units.map((u) => u.unit)).toEqual(["F6G1", "F6G3"]);
    expect(groups.some((g) => g.units.some((u) => u.unit === "F6G2"))).toBe(true);
    expect(groups.some((g) => g.units.some((u) => u.unit === "GZ"))).toBe(true);
    expect(groups.some((g) => g.units.some((u) => u.unit === "FB"))).toBe(true);
  });
});
