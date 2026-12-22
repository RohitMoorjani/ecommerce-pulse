"use client";

import { Fragment, useMemo, useState, type ReactNode } from "react";
import { BUSINESSES, COMPANIES, calendarKey, endedLabel, type Company, type Period } from "@/lib/financials";

const COLORS: Record<Company, string> = { Apple: "bg-[#8a8f98]", Dell: "bg-[#3b78b5]", HP: "bg-[#c4862f]" };
/** A fiscal year is named after the calendar year it ends in. */
const FISCAL_YEAR_END: Record<Company, string> = { Apple: "September", Dell: "January", HP: "October" };
const ALL = "all";
const STATEMENT_KEYS = [
  "researchDevelopment",
  "sellingAdmin",
  "otherOperating",
  "interestOther",
  "incomeTax",
  "operatingCashFlow",
] as const;
type StatementKey = (typeof STATEMENT_KEYS)[number];

const usd = (m: number) => {
  const a = Math.abs(m);
  const text = a >= 1000 ? `$${(Math.round(a / 100) / 10).toFixed(1)}B` : `$${Math.round(a).toLocaleString("en-US")}M`;
  return m < 0 ? `-${text}` : text;
};
const date = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const pct = (n: number) => `${n.toFixed(1)}%`;
const ratio = (a: number, b: number) => (b ? (a / b) * 100 : 0);
const signed = (n: number) => `${n >= 0 ? "+" : ""}${pct(n)}`;

/** Sum that is null as soon as one value is missing. */
const sumOrNull = (values: (number | undefined)[]) =>
  values.length > 0 && values.every((v) => v !== undefined) ? values.reduce<number>((s, v) => s + v!, 0) : null;

interface Amount {
  revenue: number;
  growth: number | null;
  operatingMargin: number | null;
}

type Line = Period["lines"][number];

function amount(lines: Line[]): Amount | null {
  if (lines.length === 0) return null;
  const revenue = lines.reduce((s, l) => s + l.revenue, 0);
  const prior = sumOrNull(lines.map((l) => l.priorRevenue));
  const operating = sumOrNull(lines.map((l) => l.operatingIncome));
  return {
    revenue,
    growth: prior ? ((revenue - prior) / prior) * 100 : null,
    operatingMargin: operating === null ? null : ratio(operating, revenue),
  };
}

function rollup(company: Company, periods: Period[]) {
  if (periods.length === 0) return null;
  const sum = (f: (p: Period) => number) => periods.reduce((s, p) => s + f(p), 0);
  const revenue = sum((p) => p.totals.revenue);
  const prior = sumOrNull(periods.map((p) => p.prior?.revenue));
  return {
    company,
    periods,
    revenue,
    grossProfit: sum((p) => p.totals.grossProfit),
    operatingIncome: sum((p) => p.totals.operatingIncome),
    netIncome: sum((p) => p.totals.netIncome),
    growth: prior ? ((revenue - prior) / prior) * 100 : null,
    statement: Object.fromEntries(
      STATEMENT_KEYS.map((k) => [k, sumOrNull(periods.map((p) => p.statement?.[k]))]),
    ) as Record<StatementKey, number | null>,
    lines: periods.flatMap((p) => p.lines),
  };
}
type Rollup = NonNullable<ReturnType<typeof rollup>>;

/** Shared three-company table shell, so every section has the same columns. */
function CompanyTable({ first, children }: { first: string; children: ReactNode }) {
  return (
    <div className="mt-3 overflow-x-auto rounded-xl border border-zinc-200 bg-white">
      <table className="w-full min-w-[640px] table-fixed text-sm">
        <thead>
          <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500">
            <th className="w-[34%] px-4 py-2">{first}</th>
            {COMPANIES.map((c) => (
              <th key={c} className="px-4 py-2 text-right">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Cell({ main, notes = [], bold, empty = "—" }: { main: string | null; notes?: (string | null)[]; bold?: boolean; empty?: string }) {
  const shown = notes.filter(Boolean);
  return (
    <td className="px-4 py-2 text-right align-top tabular-nums">
      {main === null ? (
        <span className="text-zinc-400">{empty}</span>
      ) : (
        <>
          <div className={bold ? "font-semibold" : ""}>{main}</div>
          {shown.length > 0 && <div className="text-[11px] text-zinc-500">{shown.join(" · ")}</div>}
        </>
      )}
    </td>
  );
}

export default function FinancialsDashboard({ periods }: { periods: Period[] }) {
  const keys = useMemo(() => [...new Set(periods.map((p) => calendarKey(p.periodEnd)))].sort().reverse(), [periods]);
  const [sel, setSel] = useState<string>(keys[0] ?? ALL);

  if (periods.length === 0) {
    return (
      <p className="mt-10 rounded-lg border border-zinc-200 bg-white p-6 text-sm text-zinc-600">
        No earnings data yet. New Apple, Dell and HP results appear here once reviewed.
      </p>
    );
  }

  const chosen = sel === ALL ? keys : [sel];
  const rolls = COMPANIES.map((c) =>
    rollup(c, periods.filter((p) => p.company === c && chosen.includes(calendarKey(p.periodEnd)))),
  );
  const present = rolls.filter((r): r is Rollup => r !== null);
  const maxRev = Math.max(...present.map((r) => r.revenue), 1);

  const statement: { label: string; value: (r: Rollup) => number | null; bold?: boolean; margin?: string }[] = [
    { label: "Revenue", value: (r) => r.revenue, bold: true },
    { label: "Cost of revenue", value: (r) => r.revenue - r.grossProfit },
    { label: "Gross profit", value: (r) => r.grossProfit, bold: true, margin: "gross margin" },
    { label: "Research and development", value: (r) => r.statement.researchDevelopment },
    { label: "Selling, general and admin", value: (r) => r.statement.sellingAdmin },
    { label: "Restructuring, amortization, other", value: (r) => r.statement.otherOperating },
    { label: "Operating income", value: (r) => r.operatingIncome, bold: true, margin: "operating margin" },
    { label: "Interest and other, net", value: (r) => r.statement.interestOther },
    { label: "Income tax", value: (r) => r.statement.incomeTax },
    { label: "Net income", value: (r) => r.netIncome, bold: true, margin: "net margin" },
    { label: "Operating cash flow", value: (r) => r.statement.operatingCashFlow },
  ];

  const noteFor = (row: (typeof statement)[number], r: Rollup, v: number) => {
    if (row.label === "Revenue") return r.growth === null ? null : `${signed(r.growth)} YoY`;
    return `${pct(ratio(v, r.revenue))} ${row.margin ?? "of revenue"}`;
  };

  const linesOf = (r: Rollup | null, test: (l: Line) => boolean) => (r ? r.lines.filter(test) : []);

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
            <option key={k} value={k}>
              {k === keys[0] ? "Latest quarter: ended " : "Quarter ended "}
              {endedLabel(periods.filter((p) => calendarKey(p.periodEnd) === k).map((p) => p.periodEnd))}
            </option>
          ))}
          {keys.length > 1 && <option value={ALL}>All {keys.length} quarters combined</option>}
        </select>
        <span className="text-xs text-zinc-500">
          Fiscal calendars differ, so the months do not match exactly. Each card shows the dates covered. Worldwide results, USD, GAAP.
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
                  Total worldwide revenue
                </div>
                <div className="mt-3 h-2 rounded bg-zinc-100">
                  <div className={`h-2 rounded ${COLORS[COMPANIES[i]]}`} style={{ width: `${(r.revenue / maxRev) * 100}%` }} />
                </div>
                <ul className="mt-3 space-y-2 text-xs text-zinc-600">
                  {r.periods.map((p) => (
                    <li key={p.id}>
                      <span className="font-semibold text-zinc-800">
                        Fiscal {p.fiscalYear}, Q{p.fiscalQuarter}
                      </span>{" "}
                      (fiscal year ends {FISCAL_YEAR_END[p.company]} {p.fiscalYear})
                      <br />
                      Covers {date(p.periodStart)} – {date(p.periodEnd)}
                      <br />
                      Reported {date(p.filedAt)}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="mt-2 text-xs text-zinc-500">No report for this period.</p>
            )}
          </div>
        ))}
      </div>

      <h2 className="mt-8 text-lg font-bold">PCs: commercial vs consumer</h2>
      <p className="text-xs text-zinc-500">
        Dell is its Client Solutions Group and HP is Personal Systems, as each company reports them. Apple is Mac plus
        iPad, so its total covers commercial and consumer together. Apple does not publish that split or a PC operating margin.
      </p>
      <CompanyTable first="PC revenue">
        {(["commercial", "consumer"] as const).map((customer) => (
          <tr key={customer} className="border-b border-zinc-100">
            <td className="px-4 py-2 align-top font-semibold capitalize">{customer}</td>
            {rolls.map((r, i) => {
              const a = amount(linesOf(r, (l) => l.customer === customer));
              const pc = amount(linesOf(r, (l) => l.business === "pc" && l.level === "segment"));
              const share = a && pc ? ratio(a.revenue, pc.revenue) : 0;
              return (
                <td key={COMPANIES[i]} className="px-4 py-2 text-right align-top tabular-nums">
                  {a ? (
                    <>
                      <div className="font-semibold">{usd(a.revenue)}</div>
                      <div className="mt-1 h-1.5 rounded bg-zinc-100">
                        <div className={`h-1.5 rounded ${COLORS[COMPANIES[i]]}`} style={{ width: `${share}%` }} />
                      </div>
                      <div className="mt-1 text-[11px] text-zinc-500">
                        {pct(share)} of PCs{a.growth !== null && ` · ${signed(a.growth)} YoY`}
                      </div>
                    </>
                  ) : (
                    <span className="text-xs text-zinc-400">Not reported</span>
                  )}
                </td>
              );
            })}
          </tr>
        ))}
        <tr>
          <td className="px-4 py-2 align-top font-semibold">Total PC business</td>
          {rolls.map((r, i) => {
            const a = amount(linesOf(r, (l) => l.business === "pc" && l.level === "segment"));
            return (
              <Cell
                key={COMPANIES[i]}
                bold
                main={a && usd(a.revenue)}
                notes={a ? [
                  a.growth === null ? null : `${signed(a.growth)} YoY`,
                  a.operatingMargin === null ? "op. margin not reported" : `${pct(a.operatingMargin)} op. margin`,
                ] : []}
              />
            );
          })}
        </tr>
      </CompanyTable>

      <h2 className="mt-8 text-lg font-bold">Income statement</h2>
      <p className="text-xs text-zinc-500">
        Whole company, GAAP. Apple and HP both said tariff refunds lifted this quarter: about 1 point of Apple&apos;s
        gross margin and $0.15 of HP&apos;s earnings per share. Apple and HP operating cash flow are rounded figures.
      </p>
      <CompanyTable first="Line">
        {statement.map((row) => (
          <tr key={row.label} className={`border-b border-zinc-100 last:border-0 ${row.bold ? "bg-zinc-50" : ""}`}>
            <td className={`px-4 py-2 align-top ${row.bold ? "font-semibold" : "text-zinc-700"}`}>{row.label}</td>
            {rolls.map((r, i) => {
              const v = r ? row.value(r) : null;
              return (
                <Cell key={COMPANIES[i]} bold={row.bold} main={v === null || v === 0 ? null : usd(v)} notes={r && v ? [noteFor(row, r, v)] : []} />
              );
            })}
          </tr>
        ))}
      </CompanyTable>

      <h2 className="mt-8 text-lg font-bold">Full business portfolio</h2>
      <p className="text-xs text-zinc-500">
        Each row is the same type of business across all three companies. A dash means the company does not report that
        business. HP&apos;s former server business is now a separate company, Hewlett Packard Enterprise, since 2015. HP supplies
        and commercial printing are rounded to the nearest $10M.
      </p>
      <CompanyTable first="Business">
        {BUSINESSES.map((b) => {
          const totals = rolls.map((r) => amount(linesOf(r, (l) => l.business === b.id && l.level === "segment")));
          if (totals.every((t) => t === null)) return null;
          // Commercial and consumer PCs have their own table above.
          const details = present.flatMap((r) => {
            const own = r.lines.filter((l) => l.business === b.id && !l.customer);
            const products = own.filter((l) => l.level === "product");
            const parts = products.length ? products : own.filter((l) => l.level === "segment");
            const names = [...new Set(parts.map((l) => l.name))];
            return names.length > 1 ? names.map((name) => ({ company: r.company, name })) : [];
          });
          return (
            <Fragment key={b.id}>
              <tr className="border-t border-zinc-200 first:border-0">
                <td className="px-4 py-2 align-top font-semibold">{b.label}</td>
                {rolls.map((r, i) => {
                  const t = totals[i];
                  return (
                    <Cell
                      key={COMPANIES[i]}
                      bold
                      main={t && usd(t.revenue)}
                      notes={t && r ? [
                        `${pct(ratio(t.revenue, r.revenue))} of total`,
                        t.growth === null ? null : `${signed(t.growth)} YoY`,
                        t.operatingMargin === null ? (b.id === "pc" ? "op. margin not reported" : null) : `${pct(t.operatingMargin)} op. margin`,
                      ] : []}
                    />
                  );
                })}
              </tr>
              {details.map((d) => (
                <tr key={`${d.company}-${d.name}`} className="text-zinc-600">
                  <td className="py-1 pr-4 pl-8 align-top">{d.name}</td>
                  {rolls.map((r, i) => {
                    const a = r?.company === d.company ? amount(linesOf(r, (l) => l.name === d.name)) : null;
                    return (
                      <Cell key={COMPANIES[i]} empty="" main={a && usd(a.revenue)} notes={a && a.growth !== null ? [`${signed(a.growth)} YoY`] : []} />
                    );
                  })}
                </tr>
              ))}
            </Fragment>
          );
        })}
        <tr className="border-t-2 border-zinc-300 bg-zinc-50">
          <td className="px-4 py-2 font-bold">Total reported revenue</td>
          {rolls.map((r, i) => <Cell key={COMPANIES[i]} bold main={r && usd(r.revenue)} notes={["100%"]} />)}
        </tr>
      </CompanyTable>

      <p className="mt-6 text-xs text-zinc-500">
        Sources:{" "}
        {present.flatMap((r) => r.periods).map((p, i) => {
          const label = `${p.company} FY${String(p.fiscalYear).slice(-2)} Q${p.fiscalQuarter} (ended ${p.periodEnd})`;
          return (
            <span key={p.id}>
              {i > 0 && " · "}
              {p.sourceUrl ? (
                <a href={p.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">{label}</a>
              ) : (
                label
              )}
            </span>
          );
        })}
      </p>
    </div>
  );
}
