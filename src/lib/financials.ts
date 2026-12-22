import { z } from "zod";
import stored from "../../data/financials.json";

export const COMPANIES = ["Apple", "Dell", "HP"] as const;
export type Company = (typeof COMPANIES)[number];

/** Rows of the portfolio table, so the same business lines up across companies. */
export const BUSINESSES = [
  { id: "pc", label: "PC business" },
  { id: "infrastructure", label: "Servers and storage" },
  { id: "printing", label: "Printing" },
  { id: "phones", label: "Phones" },
  { id: "services", label: "Services" },
  { id: "wearables", label: "Wearables and accessories" },
  { id: "other", label: "Corporate and other" },
] as const;
export type BusinessId = (typeof BUSINESSES)[number]["id"];

/**
 * One company's earnings for one fiscal quarter. All money is USD millions,
 * GAAP, as reported in the earnings release.
 *
 * `lines`: level "segment" lines are the reported units and must add up to
 * total revenue. Level "product" lines split the segments of the same
 * `business`. `customer` marks the commercial and consumer PC split.
 */
export const PeriodSchema = z.object({
  id: z.string(),
  company: z.enum(COMPANIES),
  accession: z.string(),
  filedAt: z.string(),
  /** The earnings release the figures come from. */
  sourceUrl: z.string().url().optional(),
  /** One-time items or rounding a reader should know about, in one sentence. */
  note: z.string().optional(),
  /** First day of the fiscal quarter. */
  periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  fiscalYear: z.number().int(),
  fiscalQuarter: z.number().int().min(1).max(4),
  totals: z.object({
    revenue: z.number(),
    grossProfit: z.number(),
    operatingIncome: z.number(),
    netIncome: z.number(),
  }),
  /** Rest of the income statement. interestOther is negative when it is a cost. */
  statement: z
    .object({
      researchDevelopment: z.number(),
      sellingAdmin: z.number(),
      otherOperating: z.number(),
      interestOther: z.number(),
      incomeTax: z.number(),
      operatingCashFlow: z.number().optional(),
    })
    .optional(),
  /** Same quarter a year earlier, when the release states it. */
  prior: z.object({ revenue: z.number(), netIncome: z.number().optional() }).optional(),
  lines: z.array(
    z.object({
      name: z.string(),
      level: z.enum(["segment", "product"]),
      business: z.enum(["pc", "infrastructure", "printing", "phones", "services", "wearables", "other"]),
      customer: z.enum(["commercial", "consumer"]).optional(),
      revenue: z.number(),
      /** Same quarter a year earlier. */
      priorRevenue: z.number().optional(),
      operatingIncome: z.number().optional(),
    }),
  ),
});
export type Period = z.infer<typeof PeriodSchema>;

export const FinancialsSchema = z.object({
  updatedAt: z.string().nullable(),
  periods: z.array(PeriodSchema),
});

const parsed = FinancialsSchema.safeParse(stored);
export const financials = parsed.success ? parsed.data : { updatedAt: null, periods: [] as Period[] };

/**
 * Companies have different fiscal calendars, so quarters are lined up by the
 * calendar quarter they mostly fall in: the one containing the day 40 days
 * before the period end (May 1 -> Q1, Oct 31 -> Q3, Jan 29 -> Q4).
 */
export function calendarQuarter(periodEnd: string) {
  const d = new Date(`${periodEnd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 40);
  return { year: d.getUTCFullYear(), q: Math.floor(d.getUTCMonth() / 3) + 1 };
}
export const calendarKey = (periodEnd: string) => {
  const { year, q } = calendarQuarter(periodEnd);
  return `${year}-Q${q}`;
};
/** Label for a group of lined-up quarters by when they ended, e.g. "Sep–Oct 2026". */
export function endedLabel(periodEnds: string[]) {
  const sorted = [...periodEnds].sort();
  const part = (iso: string, options: Intl.DateTimeFormatOptions) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const end = part(last, { month: "short", year: "numeric" });
  if (first.slice(0, 7) === last.slice(0, 7)) return end;
  const sameYear = first.slice(0, 4) === last.slice(0, 4);
  return `${part(first, sameYear ? { month: "short" } : { month: "short", year: "numeric" })}–${end}`;
}
