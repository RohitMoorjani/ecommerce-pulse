import type { Metadata } from "next";
import Link from "next/link";
import FinancialsDashboard from "@/components/FinancialsDashboard";
import MarketShare from "@/components/MarketShare";
import { financials } from "@/lib/financials";

export const metadata: Metadata = {
  title: "Financials · E-Commerce Pulse",
  description: "Apple, Dell and HP quarterly results side by side.",
};

export default function FinancialsPage() {
  const updated = financials.updatedAt
    ? new Date(financials.updatedAt).toLocaleString("en-US", { dateStyle: "medium", timeZone: "UTC" })
    : null;
  return (
    <>
      <div className="bg-utility text-xs text-zinc-600">
        <div className="mx-auto flex max-w-5xl justify-end px-4 py-2">
          {updated ? `Financials updated ${updated}` : "Awaiting first earnings data"}
        </div>
      </div>
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto max-w-5xl px-4 pt-6 pb-3">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">E-Commerce Pulse</h1>
          <nav className="mt-3 flex gap-5 text-sm font-semibold">
            <Link href="/" className="text-zinc-500 hover:text-zinc-900">News</Link>
            <span className="border-b-2 border-zinc-900 pb-1">Financials</span>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl px-4 pb-12">
        <FinancialsDashboard periods={financials.periods} />
        <MarketShare />
      </main>
    </>
  );
}
