import { Suspense } from "react";
import Link from "next/link";
import PriceChart from "@/components/PriceChart";

export const metadata = { title: "Chart · Plainswap" };

type Params = Promise<{ symbol: string }>;

async function Chart({ params }: { params: Params }) {
  const { symbol } = await params;
  const s = symbol.toUpperCase();
  if (!/^[A-Z0-9]{1,15}$/.test(s)) return <p className="muted">This coin symbol is not valid.</p>;
  return <PriceChart symbol={s} />;
}

export default function Page({ params }: { params: Params }) {
  return (
    <main className="container" style={{ paddingTop: 32, paddingBottom: 96 }}>
      <Link href="/markets" className="muted" style={{ display: "inline-block", marginBottom: 20 }}>← All markets</Link>
      <Suspense fallback={<p className="muted">Loading chart…</p>}>
        <Chart params={params} />
      </Suspense>
    </main>
  );
}
