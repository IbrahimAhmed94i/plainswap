import MarketsTable from "@/components/MarketsTable";

export default function Page() {
  return (
    <main className="container markets-page">
      <header className="markets-page-heading">
        <div>
          <h1 className="display">Markets</h1>
          <p className="muted">Explore the top 500 cryptocurrencies by market capitalization.</p>
        </div>
        <span className="pill">Live market data · CoinGecko</span>
      </header>
      <MarketsTable />
    </main>
  );
}
