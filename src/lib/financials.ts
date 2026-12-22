import { z } from "zod";
import stored from "../../data/financials.json";

export const COMPANIES = ["Apple", "Dell", "HP"] as const;
export type Company = (typeof COMPANIES)[number];

/**
 * One company's earnings for one fiscal quarter. All money is USD millions,
 * exactly as reported in the earnings release (GAAP).
 *
 * `lines` holds the reported business units (level "segment") and, where the
 * release discloses them, product lines or sub-splits (level "product").
 * group: pcsd = PC / client business (Dell CSG, HP Personal Systems, Apple
 * Mac + iPad), isg = infrastructure / servers (Dell ISG), other = everything
 * else (Apple iPhone/Wearables/Services, HP Printing, ...).
 */
export const PeriodSchema = z.object({
  id: z.string(),
  company: z.enum(COMPANIES),
  accession: z.string(),
  filedAt: z.string(),
  /** The earnings release the figures come from. */
  sourceUrl: z.string().url().optional(),
  periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  fiscalYear: z.number().int(),
  fiscalQuarter: z.number().int().min(1).max(4),
  totals: z.object({
    revenue: z.number(),
    grossProfit: z.number(),
    operatingIncome: z.number(),
    netIncome: z.number(),
  }),
  /** Same quarter a year earlier, when the release states it. */
  prior: z.object({ revenue: z.number(), netIncome: z.number().optional() }).optional(),
  lines: z.array(
    z.object({
      name: z.string(),
      level: z.enum(["segment", "product"]),
      group: z.enum(["pcsd", "isg", "other"]),
      revenue: z.number(),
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
 * calendar quarter that most of the fiscal quarter falls in (the period end
 * moved back one month: Jan 31 -> Q4, Oct 31 -> Q3, Sep 27 -> Q3).
 */
export function calendarQuarter(periodEnd: string) {
  const d = new Date(`${periodEnd}T00:00:00Z`);
  d.setUTCDate(1); // avoid day overflow (Oct 31 minus a month must be Sep, not Oct 1)
  d.setUTCMonth(d.getUTCMonth() - 1);
  return { year: d.getUTCFullYear(), q: Math.floor(d.getUTCMonth() / 3) + 1 };
}
export const calendarKey = (periodEnd: string) => {
  const { year, q } = calendarQuarter(periodEnd);
  return `${year}-Q${q}`;
};
const QUARTER_MONTHS = ["Jan–Mar", "Apr–Jun", "Jul–Sep", "Oct–Dec"];
export function calendarLabel(key: string) {
  const [year, q] = key.split("-Q");
  return `${QUARTER_MONTHS[Number(q) - 1]} ${year}`;
}
