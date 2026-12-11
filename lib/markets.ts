import { useQuery } from "@tanstack/react-query";
import type { CoinSearchResult, MarketCoin } from "@/lib/marketTypes";

type ApiResponse<T> = { coins?: T[]; error?: string };

async function readCoins<T>(response: Response): Promise<T[]> {
  const data = (await response.json()) as ApiResponse<T>;
  if (!response.ok) throw new Error(data.error ?? "Could not load coin data.");
  if (!Array.isArray(data.coins)) throw new Error("The coin data response was invalid.");
  return data.coins;
}

export async function fetchMarketCoins(): Promise<MarketCoin[]> {
  return readCoins<MarketCoin>(await fetch("/api/markets"));
}

export async function fetchCoinSearch(query: string, signal?: AbortSignal): Promise<CoinSearchResult[]> {
  const params = new URLSearchParams({ q: query });
  return readCoins<CoinSearchResult>(await fetch(`/api/search?${params}`, { signal }));
}

export function useMarkets() {
  return useQuery({
    queryKey: ["market-coins"],
    queryFn: fetchMarketCoins,
    staleTime: 60_000,
  });
}
