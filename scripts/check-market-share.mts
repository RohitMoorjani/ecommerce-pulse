/**
 * Checks data/market-share.json: shares add up to 100% and match the units or
 * revenue they come from, and an IDC source is linked first.
 *
 *   npm run market:check
 */
import { readFileSync } from "node:fs";

interface Row {
  name: string;
  share: number;
  units?: number;
  revenue?: number;
}
const data = JSON.parse(readFileSync("data/market-share.json", "utf8"));
const problems: string[] = [];

function check(label: string, rows: Row[], total: number, value: (r: Row) => number | undefined, tolerance: number) {
  const shares = rows.reduce((s, r) => s + r.share, 0);
  if (Math.abs(shares - 100) > 0.5) problems.push(`${label}: shares add up to ${shares.toFixed(1)}%`);
  for (const r of rows) {
    const v = value(r);
    if (v === undefined) problems.push(`${label}: ${r.name} has no value`);
    else if (Math.abs((v / total) * 100 - r.share) > tolerance)
      problems.push(`${label}: ${r.name} is ${((v / total) * 100).toFixed(1)}% of the total, not ${r.share}%`);
  }
}

// Units are published in 0.1M steps, so their shares are only this exact.
check("pcUnits", data.pcUnits.rows, data.pcUnits.totalUnits, (r) => r.units, 0.2);
check("serverRevenue", data.serverRevenue.rows, data.serverRevenue.totalRevenue * 1000, (r) => r.revenue, 0.1);
for (const key of ["pcUnits", "serverRevenue"]) {
  if (!/^IDC /.test(data[key].sources[0]?.label ?? "")) problems.push(`${key}: the first source must be IDC`);
}

if (problems.length) {
  console.error("Problems:\n- " + problems.join("\n- "));
  process.exit(1);
}
console.log(`Market share OK: PCs ${data.pcUnits.period}, servers ${data.serverRevenue.period}.`);
