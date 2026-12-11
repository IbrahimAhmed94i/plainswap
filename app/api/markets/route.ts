import { cacheLife } from "next/cache";
import type { MarketCoin } from "@/lib/marketTypes";

const COINGECKO_MARKETS = "https://api.coingecko.com/api/v3/coins/markets";

async function getTopMarkets(): Promise<MarketCoin[]> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 60, expire: 3600 });

  const pages = await Promise.all([1, 2].map(async (page) => {
    const url = new URL(COINGECKO_MARKETS);
    url.search = new URLSearchParams({
      vs_currency: "usd",
      order: "market_cap_desc",
      per_page: "250",
      page: String(page),
      sparkline: "true",
      price_change_percentage: "24h,7d",
    }).toString();
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(response.status === 429
        ? "CoinGecko rate limit reached. Try again shortly."
        : "CoinGecko could not provide market data.");
    }
    return response.json() as Promise<MarketCoin[]>;
  }));

  return pages.flat();
}

export async function GET() {
  try {
    return Response.json({ coins: await getTopMarkets() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load market data.";
    return Response.json({ error: message }, { status: 502 });
  }
}
