"use client";

import { useMemo, useState } from "react";
import { COMPANIES, calendarKey, calendarLabel, type Company, type Period } from "@/lib/financials";

const COLORS: Record<Company, string> = { Apple: "bg-[#8a8f98]", Dell: "bg-[#3b78b5]", HP: "bg-[#c4862f]" };
const ALL = "all";

const usd = (m: number) =>
  Math.abs(m) >= 1000 ? `$${(Math.round(m / 100) / 10).toFixed(1)}B` : `$${Math.round(m).toLocaleString("en-US")}M`;
const pct = (n: number) => `${n.toFixed(1)}%`;
const ratio = (a: number, b: number) => (b ? (a / b) * 100 : 0);

interface Rollup {
  company: Company;
  periods: Period[];
  revenue: number;
  grossProfit: number;
  operatingIncome: number;
  netIncome: number;
  growth: number | null;
  lines: { name: string; level: string; group: string; revenue: number; operatingIncome: number | null }[];
}

/** Segments by revenue, each followed by its own product lines. */
function nestLines(lines: Rollup["lines"]) {
  const byRevenue = [...lines].sort((a, b) => b.revenue - a.revenue);
  const products = byRevenue.filter((l) => l.level === "product");
  const segments = byRevenue.filter((l) => l.level === "segment");
  return segments.flatMap((s, i) => [
    s,
    ...(segments.findIndex((x) => x.group === s.group) === i ? products.filter((p) => p.group === s.group) : []),
  ]);
}

function rollup(company: Company, periods: Period[]): Rollup | null {
  if (periods.length === 0) return null;
  const sum = (f: (p: Period) => number) => periods.reduce((s, p) => s + f(p), 0);
  const revenue = sum((p) => p.totals.revenue);
  const hasPrior = periods.every((p) => p.prior);
  const prior = hasPrior ? sum((p) => p.prior!.revenue) : 0;
  const map = new Map<string, Rollup["lines"][number]>();
  for (const p of periods)
    for (const l of p.lines) {
      const key = `${l.level}|${l.name}`;
      const cur = map.get(key);
      if (cur) {
        cur.revenue += l.revenue;
        cur.operatingIncome = cur.operatingIncome !== null && l.operatingIncome !== undefined ? cur.operatingIncome + l.operatingIncome : null;
      } else map.set(key, { name: l.name, level: l.level, group: l.group, revenue: l.revenue, operatingIncome: l.operatingIncome ?? null });
    }
  return {
    company,
    periods,
    revenue,
    grossProfit: sum((p) => p.totals.grossProfit),
    operatingIncome: sum((p) => p.totals.operatingIncome),
    netIncome: sum((p) => p.totals.netIncome),
    growth: hasPrior && prior ? ((revenue - prior) / prior) * 100 : null,
    lines: nestLines([...map.values()]),
  };
}

const GROUP_LABEL: Record<string, string> = { pcsd: "PC / client", isg: "Infrastructure (ISG)", other: "Other" };

export default function FinancialsDashboard({ periods }: { periods: Period[] }) {
  const keys = useMemo(() => [...new Set(periods.map((p) => calendarKey(p.periodEnd)))].sort().reverse(), [periods]);
  const [sel, setSel] = useState<string>(keys[0] ?? ALL);

  if (periods.length === 0) {
    return (
      <p className="mt-10 rounded-lg border border-zinc-200 bg-white p-6 text-sm text-zinc-600">
        No earnings data yet. New Apple, Dell and HP results are collected from SEC filings every day and appear here once reviewed.
      </p>
    );
  }

  const chosen = sel === ALL ? keys : [sel];
  const rolls = COMPANIES.map((c) =>
    rollup(c, periods.filter((p) => p.company === c && chosen.includes(calendarKey(p.periodEnd)))),
  );
  const present = rolls.filter((r): r is Rollup => r !== null);
  const maxRev = Math.max(...present.map((r) => r.revenue), 1);

  const rows: { label: string; value: (r: Rollup) => string }[] = [
    { label: "Revenue", value: (r) => usd(r.revenue) },
    { label: "Revenue growth (YoY)", value: (r) => (r.growth === null ? "n/a" : `${r.growth >= 0 ? "+" : ""}${pct(r.growth)}`) },
    { label: "Gross margin %", value: (r) => pct(ratio(r.grossProfit, r.revenue)) },
    { label: "Gross profit", value: (r) => usd(r.grossProfit) },
    { label: "Operating margin %", value: (r) => pct(ratio(r.operatingIncome, r.revenue)) },
    { label: "Operating income", value: (r) => usd(r.operatingIncome) },
    { label: "Net margin %", value: (r) => pct(ratio(r.netIncome, r.revenue)) },
    { label: "Net income", value: (r) => usd(r.netIncome) },
  ];

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="quarter" className="text-sm font-semibold">Period</label>
        <select
          id="quarter"
          value={sel}
          onChange={(e) => setSel(e.target.value)}
          className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm"
        >
          {keys.map((k) => (
            <option key={k} value={k}>{calendarLabel(k)}</option>
          ))}
          {keys.length > 1 && <option value={ALL}>All {keys.length} quarters combined</option>}
        </select>
        <span className="text-xs text-zinc-500">
          Quarters are lined up by calendar period because fiscal years differ. USD, GAAP, from earnings releases.
        </span>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {rolls.map((r, i) => (
          <div key={COMPANIES[i]} className="rounded-xl border border-zinc-200 bg-white p-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <span className={`h-2.5 w-2.5 rounded-full ${COLORS[COMPANIES[i]]}`} />
              {COMPANIES[i]}
            </div>
            {r ? (
              <>
                <div className="mt-2 text-2xl font-bold">{usd(r.revenue)}</div>
                <div className="text-xs text-zinc-500">
                  {r.periods.map((p) => `FY${String(p.fiscalYear).slice(-2)} Q${p.fiscalQuarter}`).join(" + ")}
                </div>
                <div className="mt-3 h-2 rounded bg-zinc-100">
                  <div className={`h-2 rounded ${COLORS[COMPANIES[i]]}`} style={{ width: `${(r.revenue / maxRev) * 100}%` }} />
                </div>
                <div className="mt-3 flex justify-between text-xs text-zinc-600">
                  <span>Op. margin {pct(ratio(r.operatingIncome, r.revenue))}</span>
                  <span>Net {usd(r.netIncome)}</span>
                </div>
              </>
            ) : (
              <p className="mt-2 text-xs text-zinc-500">No report for this period.</p>
            )}
          </div>
        ))}
      </div>

      <h2 className="mt-8 text-lg font-bold">Side by side</h2>
      <div className="mt-2 overflow-x-auto rounded-xl border border-zinc-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500">
              <th className="px-4 py-2">Metric</th>
              {COMPANIES.map((c) => <th key={c} className="px-4 py-2 text-right">{c}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-b border-zinc-100 last:border-0">
                <td className="px-4 py-2 font-medium">{row.label}</td>
                {rolls.map((r, i) => <td key={COMPANIES[i]} className="px-4 py-2 text-right tabular-nums">{r ? row.value(r) : "—"}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="mt-8 text-lg font-bold">Business units and product lines</h2>
      <p className="text-xs text-zinc-500">
        PC/client = Dell CSG, HP Personal Systems, Apple Mac and iPad. ISG = Dell Infrastructure Solutions Group. Segment operating margin is shown where the company reports it.
      </p>
      <div className="mt-3 grid gap-4 lg:grid-cols-3">
        {present.map((r) => {
          const top = r.lines[0]?.revenue ?? 1;
          return (
            <div key={r.company} className="rounded-xl border border-zinc-200 bg-white p-4">
              <div className="text-sm font-semibold">{r.company}</div>
              <ul className="mt-3 space-y-3">
                {r.lines.map((l) => (
                  <li key={`${l.level}-${l.name}`} className={l.level === "product" ? "pl-3" : ""}>
                    <div className="flex justify-between gap-2 text-sm">
                      <span className={l.level === "segment" ? "font-semibold" : "text-zinc-700"}>{l.name}</span>
                      <span className="tabular-nums">{usd(l.revenue)}</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded bg-zinc-100">
                      <div className={`h-1.5 rounded ${COLORS[r.company]}`} style={{ width: `${(l.revenue / top) * 100}%` }} />
                    </div>
                    <div className="mt-0.5 flex justify-between text-[11px] text-zinc-500">
                      <span>{GROUP_LABEL[l.group]} · {pct(ratio(l.revenue, r.revenue))} of revenue</span>
                      {l.operatingIncome !== null && <span>Op. margin {pct(ratio(l.operatingIncome, l.revenue))}</span>}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      <p className="mt-6 text-xs text-zinc-500">
        Sources:{" "}
        {present.flatMap((r) => r.periods).map((p, i) => (
          <span key={p.id}>
            {i > 0 && " · "}
            {p.sourceUrl ? (
              <a href={p.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">
                {p.company} FY{String(p.fiscalYear).slice(-2)} Q{p.fiscalQuarter} (ended {p.periodEnd})
              </a>
            ) : (
              `${p.company} FY${String(p.fiscalYear).slice(-2)} Q${p.fiscalQuarter} (ended ${p.periodEnd})`
            )}
          </span>
        ))}
      </p>
    </div>
  );
}
