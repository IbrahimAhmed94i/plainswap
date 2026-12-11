import Link from "next/link";
import PriceChart from "@/components/PriceChart";

type Props = { params: Promise<{ symbol: string }> };

export async function generateMetadata({ params }: Props) {
  const { symbol } = await params;
  return { title: `${symbol.toUpperCase()} chart · Plainswap` };
}

export default async function Page({ params }: Props) {
  const { symbol } = await params;
  const s = symbol.toUpperCase();
  const valid = /^[A-Z0-9]{1,15}$/.test(s);
  return (
    <main className="container" style={{ paddingTop: 32, paddingBottom: 96 }}>
      <Link href="/markets" className="muted" style={{ display: "inline-block", marginBottom: 20 }}>← All markets</Link>
      {valid ? <PriceChart symbol={s} /> : <p className="muted">This coin symbol is not valid.</p>}
    </main>
  );
}
