import data from "../../data/market-share.json";

const COLORS: Record<string, string> = {
  Apple: "bg-[#8a8f98]",
  Dell: "bg-[#3b78b5]",
  HP: "bg-[#c4862f]",
  Lenovo: "bg-[#b5524a]",
};
const signed = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;

interface Row {
  name: string;
  value: string;
  /** Bar length, 0-100. */
  width: number;
  note: string;
}

interface CardProps {
  title: string;
  subtitle: string;
  rows: Row[];
  sources: { label: string; url: string }[];
  footnote?: string;
}

function Card({ title, subtitle, rows, sources, footnote }: CardProps) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4">
      <h3 className="text-sm font-bold">{title}</h3>
      <p className="mt-0.5 text-xs text-zinc-500">{subtitle}</p>
      <ol className="mt-4 space-y-3">
        {rows.map((r) => (
          <li key={r.name}>
            <div className="flex justify-between gap-2 text-sm">
              <span className="font-semibold">{r.name}</span>
              <span className="tabular-nums">{r.value}</span>
            </div>
            <div className="mt-1 h-1.5 rounded bg-zinc-100">
              <div className={`h-1.5 rounded ${COLORS[r.name] ?? "bg-zinc-300"}`} style={{ width: `${r.width}%` }} />
            </div>
            {r.note && <div className="mt-0.5 text-[11px] text-zinc-500">{r.note}</div>}
          </li>
        ))}
      </ol>
      {footnote && <p className="mt-4 text-xs text-zinc-600">{footnote}</p>}
      <p className="mt-4 text-[11px] text-zinc-500">
        Source:{" "}
        {sources.map((x, i) => (
          <span key={x.url}>
            {i > 0 && " · "}
            <a href={x.url} target="_blank" rel="noopener noreferrer" className="underline">{x.label}</a>
          </span>
        ))}
      </p>
    </div>
  );
}

/** Latest worldwide market position. Independent of the period filter above it. */
export default function MarketShare() {
  const { pcUnits, pcRevenue, serverRevenue } = data;
  const maxShare = Math.max(...pcUnits.rows.map((r) => r.share));
  const maxRevenue = Math.max(...pcRevenue.rows.map((r) => r.revenue));
  const maxServer = Math.max(...serverRevenue.rows.map((r) => r.share));
  return (
    <section className="mt-10">
      <h2 className="text-lg font-bold">Worldwide market position</h2>
      <p className="text-xs text-zinc-500">Latest quarter only; the period filter above does not change this section.</p>
      <div className="mt-3 grid gap-4 lg:grid-cols-3">
        <Card
          title="PC market share by units (IDC)"
          subtitle={`${pcUnits.period}: ${pcUnits.totalUnits}M PCs shipped, ${signed(pcUnits.totalGrowth)} YoY. Excludes tablets.`}
          rows={pcUnits.rows.map((r) => ({
            name: r.name,
            value: `${r.share.toFixed(1)}%`,
            width: (r.share / maxShare) * 100,
            note: [
              `${r.units}M units`,
              `${signed(r.growth)} YoY`,
              r.priorShare === undefined ? "" : `share was ${r.priorShare.toFixed(1)}% a year ago`,
            ]
              .filter(Boolean)
              .join(" · "),
          }))}
          sources={pcUnits.sources}
        />
        <Card
          title="PC revenue reported by each company"
          subtitle={`${pcRevenue.period}. Compiled from earnings releases. Not IDC data and not market share.`}
          rows={pcRevenue.rows.map((r) => ({
            name: r.name,
            value: `$${(r.revenue / 1000).toFixed(1)}B`,
            width: (r.revenue / maxRevenue) * 100,
            note: `${r.note} · ${signed(r.growth)} YoY`,
          }))}
          sources={pcRevenue.sources}
          footnote={pcRevenue.footnote}
        />
        <Card
          title="Server market share by revenue (IDC)"
          subtitle={`${serverRevenue.period}: $${serverRevenue.totalRevenue}B market, ${signed(serverRevenue.totalGrowth)} YoY.`}
          rows={serverRevenue.rows.map((r) => ({
            name: r.name,
            value: `${r.share.toFixed(1)}%`,
            width: (r.share / maxServer) * 100,
            note: `$${(r.revenue / 1000).toFixed(1)}B · ${signed(r.growth)} YoY · share was ${r.priorShare.toFixed(1)}% a year ago`,
          }))}
          sources={serverRevenue.sources}
        />
      </div>
    </section>
  );
}
