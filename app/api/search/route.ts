import { cacheLife } from "next/cache";
import type { CoinSearchResult } from "@/lib/marketTypes";

type CoinGeckoSearchResponse = { coins: CoinSearchResult[] };

async function searchCoins(query: string): Promise<CoinSearchResult[]> {
  "use cache";
  cacheLife({ stale: 600, revalidate: 600, expire: 86_400 });

  const response = await fetch(`https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(query)}`);
  if (!response.ok) {
    throw new Error(response.status === 429
      ? "CoinGecko search rate limit reached. Try again shortly."
      : "CoinGecko search is temporarily unavailable.");
  }
  const data = (await response.json()) as CoinGeckoSearchResponse;
  return data.coins;
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q")?.trim();
  if (!query || query.length > 100) {
    return Response.json({ error: "Enter a coin name or symbol (up to 100 characters)." }, { status: 400 });
  }

  try {
    return Response.json({ coins: await searchCoins(query) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "CoinGecko search is temporarily unavailable.";
    return Response.json({ error: message }, { status: 502 });
  }
}
