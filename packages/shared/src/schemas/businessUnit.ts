import { z } from "zod";

export const timeOfDaySchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be HH:mm");

export const salesCategorySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  type: z.enum(["amount", "count"]),
  active: z.boolean(),
  order: z.number().int().nonnegative(),
});
export type SalesCategory = z.infer<typeof salesCategorySchema>;

/** How staff sales entry is worded. product = mobile (product + value). package = gym (package + price). */
export const salesStyleSchema = z.enum(["product", "package", "standard"]);
export type SalesStyle = z.infer<typeof salesStyleSchema>;

/** Business type chosen when creating or editing a unit. Dual gym shifts apply only when this is `gym`. */
export const BUSINESS_KINDS = ["boysMobiles", "gym", "gyrozStudio", "fitoBowl", "other"] as const;
export const businessKindSchema = z.enum(BUSINESS_KINDS);
export type BusinessKind = z.infer<typeof businessKindSchema>;

export const BUSINESS_KIND_LABELS: Record<BusinessKind, string> = {
  boysMobiles: "Boys Mobiles",
  gym: "Gym",
  gyrozStudio: "Gyroz Studio",
  fitoBowl: "FitoBowl",
  other: "Other",
};

export function isGymUnit(unit: { businessKind?: BusinessKind | null }): boolean {
  return unit.businessKind === "gym";
}

/** Stored style wins. Otherwise a gym/fitness name or F6G code is package, a mobile name or BM is product. */
export function salesStyleOf(unit: { name: string; code: string; salesStyle?: SalesStyle | null }): SalesStyle {
  if (unit.salesStyle === "product" || unit.salesStyle === "package" || unit.salesStyle === "standard") return unit.salesStyle;
  if (/^F6G/i.test(unit.code) || /gym|fitness/i.test(unit.name)) return "package";
  if (/^BM$/i.test(unit.code) || /mobile/i.test(unit.name)) return "product";
  return "standard";
}

export const businessCodeSchema = z
  .string()
  .regex(/^[A-Z0-9]{2,6}$/, "Code must be 2-6 uppercase letters or digits");

export const businessUnitSchema = z.object({
  name: z.string().min(1),
  code: businessCodeSchema,
  active: z.boolean(),
  location: z
    .object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
      radiusMeters: z.number().int().min(100).max(200),
    })
    .nullable(),
  defaultShift: z.object({ start: timeOfDaySchema, end: timeOfDaySchema }),
  salesCategories: z.array(salesCategorySchema),
  /** Optional. Missing on older units; the app infers it from the name until an admin sets it. */
  salesStyle: salesStyleSchema.optional(),
  /** Missing on older units until an Admin sets it. Dual shifts apply only when this is `gym`. */
  businessKind: businessKindSchema.optional(),
  /** Free-text label when `businessKind` is `other`. */
  businessKindOther: z.string().min(1).nullable().optional(),
  holidays: z.array(z.object({ date: z.string(), name: z.string() })),
  idCounter: z.number().int().nonnegative(),
  admins: z.array(z.string()),
  /** Parent brand unit. Boys Mobiles franchises use `BM`. FITO6 gym franchises use the parent gym code. Missing or null on a top-level unit. */
  parentCode: businessCodeSchema.nullable().optional(),
});
export type BusinessUnit = z.infer<typeof businessUnitSchema>;
