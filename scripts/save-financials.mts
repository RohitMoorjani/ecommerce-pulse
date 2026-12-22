/**
 * Validates data/new-financials.json (an array of periods) and merges it into
 * data/financials.json, then removes the saved filings from
 * data/financials-pending.json.
 *
 *   npm run financials:save
 */
import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { PeriodSchema, FinancialsSchema, calendarKey } from "@/lib/financials";

const store = FinancialsSchema.parse(JSON.parse(readFileSync("data/financials.json", "utf8")));
const pending = JSON.parse(readFileSync("data/financials-pending.json", "utf8"));
const incoming = JSON.parse(readFileSync("data/new-financials.json", "utf8"));
const problems: string[] = [];
const saved: string[] = [];

for (const raw of Array.isArray(incoming) ? incoming : []) {
  const r = PeriodSchema.safeParse(raw);
  if (!r.success) {
    problems.push(`${raw?.id ?? "?"}: ${r.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
    continue;
  }
  const p = r.data;
  const segSum = p.lines.filter((l) => l.level === "segment").reduce((s, l) => s + l.revenue, 0);
  if (Math.abs(segSum - p.totals.revenue) > p.totals.revenue * 0.01)
    problems.push(`${p.id}: segment revenue ${segSum} does not add up to total revenue ${p.totals.revenue} (within 1%)`);
  if (p.totals.grossProfit > p.totals.revenue || p.totals.operatingIncome > p.totals.grossProfit)
    problems.push(`${p.id}: gross profit / operating income look wrong`);
  if (p.id !== `${p.company}-${p.accession}`) problems.push(`${p.id}: id must be "${p.company}-${p.accession}"`);
  if (problems.some((x) => x.startsWith(p.id))) continue;
  store.periods = store.periods.filter((x) => x.id !== p.id);
  store.periods.push(p);
  saved.push(`${p.company} FY${p.fiscalYear} Q${p.fiscalQuarter} (${calendarKey(p.periodEnd)})`);
}

if (problems.length) {
  console.error("Problems (those periods were not saved):\n- " + problems.join("\n- "));
}
if (saved.length) {
  store.periods.sort((a, b) => b.periodEnd.localeCompare(a.periodEnd) || a.company.localeCompare(b.company));
  store.updatedAt = new Date().toISOString();
  writeFileSync("data/financials.json", JSON.stringify(store, null, 1) + "\n");
  const done = new Set(store.periods.map((p) => p.accession));
  pending.filings = pending.filings.filter((f: { accession: string }) => !done.has(f.accession));
  writeFileSync("data/financials-pending.json", JSON.stringify(pending, null, 1) + "\n");
}
console.log(`Saved ${saved.length}: ${saved.join(", ") || "none"}. Still pending: ${pending.filings.length}.`);
if (!problems.length) unlinkSync("data/new-financials.json");
else process.exit(1);
