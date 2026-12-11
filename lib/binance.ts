import type { UTCTimestamp } from "lightweight-charts";
import type { Candle } from "@/lib/indicators";

const REST = ["https://api.binance.com", "https://data-api.binance.vision"];
export const WS_HOSTS = ["wss://stream.binance.com:9443", "wss://data-stream.binance.vision"];
export const INTERVALS = [["15m", "15m"], ["1H", "1h"], ["4H", "4h"], ["1D", "1d"], ["1W", "1w"]] as const;

async function get(path: string): Promise<unknown> {
  for (const host of REST) {
    try {
      const res = await fetch(host + path);
      if (res.status === 400) throw new Error("nopair");
      if (res.ok) return await res.json();
    } catch (e) {
      if (e instanceof Error && e.message === "nopair") throw e;
    }
  }
  throw new Error("failed");
}

export async function fetchKlines(pair: string, interval: string): Promise<Candle[]> {
  const rows = (await get(`/api/v3/klines?symbol=${pair}&interval=${interval}&limit=500`)) as (string | number)[][];
  return rows.map((k) => ({
    time: Math.floor(Number(k[0]) / 1000) as UTCTimestamp,
    open: Number(k[1]),
    high: Number(k[2]),
    low: Number(k[3]),
    close: Number(k[4]),
    volume: Number(k[5]),
  }));
}

export type Stats = { changePct: number; high: number; low: number; quoteVolume: number };

export async function fetchStats(pair: string): Promise<Stats> {
  const d = (await get(`/api/v3/ticker/24hr?symbol=${pair}`)) as Record<string, string>;
  return { changePct: Number(d.priceChangePercent), high: Number(d.highPrice), low: Number(d.lowPrice), quoteVolume: Number(d.quoteVolume) };
}
