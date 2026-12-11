"use client";
import Link from "next/link";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Coin, fetchCoins } from "@/lib/coingecko";
import { formatUsd } from "@/lib/format";

type Live = { price: number; change: number };

function Spark({ data, up }: { data: number[]; up: boolean }) {
  const w = 100;
  const h = 32;
  const pts = data.filter((_, i) => i % 4 === 0);
  const min = Math.min(...pts);
  const range = Math.max(...pts) - min || 1;
  const points = pts.map((v, i) => `${(i / (pts.length - 1)) * w},${h - ((v - min) / range) * h}`).join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <polyline points={points} fill="none" stroke={up ? "var(--up)" : "var(--down)"} strokeWidth="1.5" />
    </svg>
  );
}

const Row = memo(function Row({ coin, live }: { coin: Coin; live?: Live }) {
  const valid = live && coin.current_price > 0 && Math.abs(live.price / coin.current_price - 1) < 0.2;
  const price = valid ? live.price : coin.current_price;
  const change = valid ? live.change : coin.price_change_percentage_24h ?? 0;
  const prev = useRef(price);
  const [flash, setFlash] = useState("");

  useEffect(() => {
    if (price === prev.current) return;
    setFlash(price > prev.current ? "flash-up" : "flash-down");
    prev.current = price;
    const t = setTimeout(() => setFlash(""), 700);
    return () => clearTimeout(t);
  }, [price]);

  const up = change >= 0;
  const spark = coin.sparkline_in_7d?.price;
  const trendUp = spark && spark.length > 1 ? spark[spark.length - 1] >= spark[0] : up;

  return (
    <tr>
      <td className="muted mono">{coin.market_cap_rank ?? "–"}</td>
      <td>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={coin.image} alt="" width={28} height={28} style={{ borderRadius: "50%" }} />
          <Link href={`/markets/${encodeURIComponent(coin.symbol.toUpperCase())}`} style={{ fontWeight: 600, color: "var(--text)" }}>{coin.name}</Link>
          <span className="muted" style={{ textTransform: "uppercase", fontSize: 13 }}>{coin.symbol}</span>
        </div>
      </td>
      <td className={`mono ${flash}`}>{formatUsd(price)}</td>
      <td className="mono" style={{ color: up ? "var(--up)" : "var(--down)" }}>
        {up ? "▲" : "▼"} {Math.abs(change).toFixed(2)}%
      </td>
      <td className="mono muted">{formatUsd(coin.market_cap)}</td>
      <td>{spark && spark.length > 1 ? <Spark data={spark} up={trendUp} /> : null}</td>
    </tr>
  );
});

export default function MarketsTable() {
  const [coins, setCoins] = useState<Coin[]>([]);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasMore, setHasMore] = useState(true);
  const [query, setQuery] = useState("");
  const [live, setLive] = useState<Record<string, Live>>({});
  const [status, setStatus] = useState<"live" | "offline">("offline");

  const loadNext = useCallback(async (next: number) => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchCoins(next);
      setCoins((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        return [...prev, ...data.filter((c) => !seen.has(c.id))];
      });
      setPage(next);
      if (data.length < 100) setHasMore(false);
    } catch (e) {
      setError(e instanceof Error && e.message === "rate" ? "Too many requests. Wait a minute and try again." : "Could not load prices. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNext(1);
  }, [loadNext]);

  useEffect(() => {
    const hosts = ["wss://stream.binance.com:9443", "wss://data-stream.binance.vision"];
    let ws: WebSocket | null = null;
    let attempt = 0;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;

    const connect = () => {
      ws = new WebSocket(`${hosts[attempt % 2]}/ws/!miniTicker@arr`);
      ws.onopen = () => setStatus("live");
      ws.onmessage = (e) => {
        const arr = JSON.parse(e.data) as { s: string; c: string; o: string }[];
        setLive((prev) => {
          const out = { ...prev };
          for (const t of arr) {
            if (!t.s.endsWith("USDT")) continue;
            const key = t.s.slice(0, -4);
            const p = Number(t.c);
            const o = Number(t.o);
            if (!prev[key] || prev[key].price !== p) out[key] = { price: p, change: o ? ((p - o) / o) * 100 : 0 };
          }
          return out;
        });
      };
      ws.onclose = () => {
        setStatus("offline");
        if (stop) return;
        attempt++;
        timer = setTimeout(connect, 3000);
      };
      ws.onerror = () => ws?.close();
    };

    connect();
    return () => {
      stop = true;
      clearTimeout(timer);
      ws?.close();
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return coins;
    return coins.filter((c) => c.name.toLowerCase().includes(q) || c.symbol.toLowerCase().includes(q));
  }, [coins, query]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <label className="sr-only" htmlFor="search">Search coins</label>
        <input id="search" className="input" placeholder="Search by name or symbol" value={query} onChange={(e) => setQuery(e.target.value)} />
        <span className="pill" style={{ color: status === "live" ? "var(--up)" : "var(--muted)" }}>
          {status === "live" ? "● Live" : "○ Reconnecting…"}
        </span>
      </div>

      <div className="card" style={{ padding: 0, overflowX: "auto" }}>
        <table className="table">
          <thead>
            <tr>
              <th>#</th>
              <th>Coin</th>
              <th>Price</th>
              <th>24h</th>
              <th>Market cap</th>
              <th>Last 7 days</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((c) => (
              <Row key={c.id} coin={c} live={live[c.symbol.toUpperCase()]} />
            ))}
            {loading && coins.length === 0 &&
              Array.from({ length: 8 }).map((_, i) => (
                <tr key={i}>
                  <td colSpan={6}>
                    <div style={{ height: 28, borderRadius: 8, background: "var(--raised)", opacity: 0.6 }} />
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
        {!loading && !error && filtered.length === 0 && (
          <p className="muted" style={{ textAlign: "center", padding: 32, margin: 0 }}>
            No coin found{hasMore ? " in the loaded list. Load more coins to search deeper." : "."}
          </p>
        )}
      </div>

      {error && (
        <div className="card" style={{ borderColor: "var(--down)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
          <span style={{ color: "var(--down)" }}>{error}</span>
          <button className="btn" onClick={() => loadNext(page + 1)}>Try again</button>
        </div>
      )}

      {hasMore && coins.length > 0 && !error && (
        <div style={{ display: "flex", justifyContent: "center" }}>
          <button className="btn" disabled={loading} onClick={() => loadNext(page + 1)}>
            {loading ? "Loading…" : "Load 100 more coins"}
          </button>
        </div>
      )}

      <p className="muted" style={{ fontSize: 13, margin: 0 }}>
        Showing {filtered.length} coins by market cap. Prices stream live from Binance. Coins not traded there refresh when the page loads. Data: CoinGecko.
      </p>
    </div>
  );
}
