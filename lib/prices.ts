import { useCallback, useEffect, useState } from "react";
import { TOKENS } from "@/lib/tokens";

const HOSTS = ["https://api.binance.com", "https://data-api.binance.vision"];

export function usePrices() {
  const [prices, setPrices] = useState<Record<string, number>>({ USDC: 1, DAI: 1 });
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  const load = useCallback(async () => {
    const pairs = TOKENS.flatMap((t) => (t.pair ? [t.pair] : []));
    const q = encodeURIComponent(JSON.stringify(pairs));
    for (const host of HOSTS) {
      try {
        const res = await fetch(`${host}/api/v3/ticker/price?symbols=${q}`);
        if (!res.ok) continue;
        const rows = (await res.json()) as { symbol: string; price: string }[];
        setPrices((prev) => {
          const next = { ...prev };
          for (const t of TOKENS) {
            const r = t.pair ? rows.find((x) => x.symbol === t.pair) : undefined;
            if (r) next[t.symbol] = Number(r.price);
          }
          return next;
        });
        setStatus("ready");
        return;
      } catch {
        /* try the next host */
      }
    }
    setStatus((s) => (s === "ready" ? "ready" : "error"));
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Begin initial price polling when the hook mounts.
    load();
    const id = setInterval(load, 10000);
    return () => clearInterval(id);
  }, [load]);

  const retry = () => {
    setStatus("loading");
    load();
  };

  return { prices, status, retry };
}
