/**
 * Finds each company's most recent earnings releases on SEC EDGAR (8-K, item
 * 2.02, Exhibit 99.1) that are not yet in data/financials.json and stores the
 * release text in data/financials-pending.json for Claude to extract.
 * Runs in GitHub Actions (it needs web access). Set SEC_CONTACT_EMAIL.
 *
 *   npm run financials:fetch            # latest 3 releases per company
 *   npm run financials:fetch -- --latest=5
 *   npm run financials:fetch -- --refetch   # also releases already loaded, to verify them
 */
import { readFileSync, writeFileSync } from "node:fs";

const COMPANIES = [
  { company: "Apple", cik: "0000320193" },
  { company: "Dell", cik: "0001571996" },
  { company: "HP", cik: "0000047217" },
];
const latestArg = process.argv.find((a) => a.startsWith("--latest="));
const LATEST = latestArg ? Number(latestArg.split("=")[1]) : 3;
const UA = `ecommerce-pulse financials fetcher ${process.env.SEC_CONTACT_EMAIL ?? "contact-not-set"}`;

async function get(url: string) {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "*/*" } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  await new Promise((r) => setTimeout(r, 250)); // stay well under SEC's rate limit
  return res;
}

function htmlToText(html: string) {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(tr|p|div|h\d|li)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/t[dh]>/gi, " | ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#8217;|&#146;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/[ \t]+/g, " ")
    .replace(/(\s*\|\s*)+\n/g, "\n")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

const store = JSON.parse(readFileSync("data/financials.json", "utf8"));
const pending = JSON.parse(readFileSync("data/financials-pending.json", "utf8"));
const known = new Set<string>([
  ...(process.argv.includes("--refetch") ? [] : store.periods.map((p: { accession: string }) => p.accession)),
  ...pending.filings.map((f: { accession: string }) => f.accession),
]);

let added = 0;
for (const { company, cik } of COMPANIES) {
  try {
    const sub = await (await get(`https://data.sec.gov/submissions/CIK${cik}.json`)).json();
    const r = sub.filings.recent;
    const releases = r.accessionNumber
      .map((acc: string, i: number) => ({ acc, form: r.form[i], items: r.items[i] ?? "", date: r.filingDate[i], doc: r.primaryDocument[i] }))
      .filter((f: { form: string; items: string }) => f.form === "8-K" && f.items.split(",").includes("2.02"))
      .slice(0, LATEST);
    for (const f of releases) {
      if (known.has(f.acc)) continue;
      const base = `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${f.acc.replace(/-/g, "")}`;
      const index = await (await get(`${base}/index.json`)).json();
      const files: { name: string; size: string | number }[] = index.directory.item.filter(
        (x: { name: string }) => /\.html?$/i.test(x.name) && x.name !== f.doc && !/^R\d+/i.test(x.name),
      );
      const ex =
        files.find((x) => /ex.?99.?1/i.test(x.name)) ??
        files.sort((a, b) => Number(b.size) - Number(a.size))[0];
      if (!ex) { console.warn(`No exhibit found for ${company} ${f.acc}`); continue; }
      const text = htmlToText(await (await get(`${base}/${ex.name}`)).text()).slice(0, 120_000);
      pending.filings.push({ company, accession: f.acc, filedAt: f.date, url: `${base}/${ex.name}`, text });
      added++;
      console.log(`Added ${company} ${f.acc} filed ${f.date}`);
    }
  } catch (e) {
    console.error(`${company}: ${(e as Error).message}`);
  }
}
if (added) {
  pending.fetchedAt = new Date().toISOString();
  writeFileSync("data/financials-pending.json", JSON.stringify(pending, null, 1) + "\n");
}
console.log(`${added} new release(s) stored.`);
