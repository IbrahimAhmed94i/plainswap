"use client";
import { useEffect, useRef, useState } from "react";
import type { UTCTimestamp } from "lightweight-charts";
import { applyData, buildCharts, type Built } from "@/lib/chartSetup";
import { INTERVALS, WS_HOSTS, fetchKlines, fetchStats, type Stats } from "@/lib/binance";
import type { Candle } from "@/lib/indicators";
import { formatUsd } from "@/lib/format";

const TOGGLES = [
  { key: "sma", label: "MA 20", color: "#D4FF3F" },
  { key: "ema", label: "EMA 50", color: "#5BA8FF" },
  { key: "bb", label: "Bollinger", color: "#9BA1AB" },
  { key: "vol", label: "Volume", color: "#2BD9A0" },
  { key: "rsi", label: "RSI 14", color: "#D4FF3F" },
  { key: "macd", label: "MACD", color: "#FFB020" },
] as const;
type Key = (typeof TOGGLES)[number]["key"];

const stat = (label: string, value: string, color?: string) => (
  <div key={label}>
    <div className="muted" style={{ fontSize: 12 }}>{label}</div>
    <div className="mono" style={{ color }}>{value}</div>
  </div>
);

export default function PriceChart({ symbol }: { symbol: string }) {
  const pair = `${symbol}USDT`;
  const mainEl = useRef<HTMLDivElement>(null);
  const rsiEl = useRef<HTMLDivElement>(null);
  const macdEl = useRef<HTMLDivElement>(null);
  const built = useRef<Built | null>(null);
  const candles = useRef<Candle[]>([]);
  const [tf, setTf] = useState("1h");
  const [retry, setRetry] = useState(0);
  const [on, setOn] = useState<Record<Key, boolean>>({ sma: true, ema: true, bb: false, vol: true, rsi: true, macd: false });
  const [state, setState] = useState<"loading" | "ready" | "error" | "nopair">("loading");
  const [last, setLast] = useState<Candle | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    if (!mainEl.current || !rsiEl.current || !macdEl.current) return;
    built.current = buildCharts(mainEl.current, rsiEl.current, macdEl.current);
    return () => {
      built.current?.destroy();
      built.current = null;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    candles.current = [];
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Reset the loading view immediately when chart inputs change.
    setState("loading");
    fetchKlines(pair, tf)
      .then((c) => {
        if (cancelled) return;
        candles.current = c;
        setLast(c[c.length - 1] ?? null);
        setState("ready");
        if (built.current) applyData(built.current, c, true, false);
      })
      .catch((e) => {
        if (!cancelled) setState(e instanceof Error && e.message === "nopair" ? "nopair" : "error");
      });
    return () => {
      cancelled = true;
    };
  }, [pair, tf, retry]);

  useEffect(() => {
    fetchStats(pair).then(setStats).catch(() => setStats(null));
  }, [pair]);

  useEffect(() => {
    if (state !== "ready") return;
    let ws: WebSocket | null = null;
    let attempt = 0;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const connect = () => {
      ws = new WebSocket(`${WS_HOSTS[attempt % 2]}/ws/${pair.toLowerCase()}@kline_${tf}`);
      ws.onmessage = (e) => {
        const k = JSON.parse(e.data).k;
        const next: Candle = { time: Math.floor(k.t / 1000) as UTCTimestamp, open: +k.o, high: +k.h, low: +k.l, close: +k.c, volume: +k.v };
        const arr = candles.current;
        const prev = arr[arr.length - 1];
        if (!prev || next.time < prev.time) return;
        if (next.time === prev.time) arr[arr.length - 1] = next;
        else arr.push(next);
        if (built.current) applyData(built.current, arr, false, true);
        setLast(next);
      };
      ws.onclose = () => {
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
  }, [pair, tf, state]);

  useEffect(() => {
    const b = built.current;
    if (!b) return;
    const s = b.series;
    s.sma.applyOptions({ visible: on.sma });
    s.ema.applyOptions({ visible: on.ema });
    [s.bbU, s.bbM, s.bbL].forEach((x) => x.applyOptions({ visible: on.bb }));
    s.volume.applyOptions({ visible: on.vol });
    const t = setTimeout(() => {
      const r = b.charts[0].timeScale().getVisibleLogicalRange();
      if (r) b.charts.forEach((c) => c.timeScale().setVisibleLogicalRange(r));
    }, 120);
    return () => clearTimeout(t);
  }, [on]);

  const chip = (active: boolean): React.CSSProperties => ({
    height: 36, padding: "0 14px", fontSize: 14,
    ...(active ? { background: "var(--accent)", borderColor: "var(--accent)", color: "var(--bg)" } : {}),
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 16 }}>
        <div>
          <div className="display" style={{ fontSize: 24 }}>{symbol} / USDT</div>
          <div className="mono" style={{ fontSize: 32 }}>{last ? formatUsd(last.close) : "—"}</div>
        </div>
        {stats && (
          <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
            {stat("24h change", `${stats.changePct >= 0 ? "+" : ""}${stats.changePct.toFixed(2)}%`, stats.changePct >= 0 ? "var(--up)" : "var(--down)")}
            {stat("24h high", formatUsd(stats.high))}
            {stat("24h low", formatUsd(stats.low))}
            {stat("24h volume", formatUsd(stats.quoteVolume))}
          </div>
        )}
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {INTERVALS.map(([label, value]) => (
          <button key={value} className="btn" style={chip(tf === value)} onClick={() => setTf(value)}>{label}</button>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {TOGGLES.map((t) => (
          <button key={t.key} className="btn" aria-pressed={on[t.key]} style={{ height: 36, padding: "0 14px", fontSize: 14, gap: 8, opacity: on[t.key] ? 1 : 0.5 }} onClick={() => setOn((p) => ({ ...p, [t.key]: !p[t.key] }))}>
            <span style={{ width: 10, height: 10, borderRadius: "50%", background: t.color }} />
            {t.label}
          </button>
        ))}
      </div>

      <div className="card" style={{ padding: 0, overflow: "hidden", position: "relative" }}>
        <div ref={mainEl} style={{ height: 420 }} />
        {state !== "ready" && (
          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, background: "rgba(20,22,25,.88)", textAlign: "center", padding: 24 }}>
            {state === "loading" && <span className="muted">Loading chart…</span>}
            {state === "nopair" && <span className="muted">No chart for {symbol}. It is not traded on Binance.</span>}
            {state === "error" && (
              <>
                <span style={{ color: "var(--down)" }}>Could not load chart data.</span>
                <button className="btn" onClick={() => setRetry((r) => r + 1)}>Try again</button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="card" style={{ padding: 0, overflow: "hidden", display: on.rsi ? "block" : "none" }}>
        <div className="muted" style={{ fontSize: 12, padding: "10px 14px 0" }}>RSI (14) · above 70 = overheated, below 30 = oversold</div>
        <div ref={rsiEl} style={{ height: 130 }} />
      </div>
      <div className="card" style={{ padding: 0, overflow: "hidden", display: on.macd ? "block" : "none" }}>
        <div className="muted" style={{ fontSize: 12, padding: "10px 14px 0" }}>MACD (12, 26, 9) · blue line crossing above orange = momentum turning up</div>
        <div ref={macdEl} style={{ height: 150 }} />
      </div>

      <div className="card">
        <h3 style={{ margin: "0 0 12px", fontSize: 18 }}>What the indicators mean, in plain English</h3>
        <ul className="muted" style={{ margin: 0, paddingLeft: 20, lineHeight: 1.7 }}>
          <li><b>MA 20 / EMA 50:</b> the average price over recent candles. Price above the line often means an uptrend.</li>
          <li><b>Bollinger Bands:</b> a band around the average. Price near the edge means it moved unusually far from normal.</li>
          <li><b>Volume:</b> how much was traded. Big moves on big volume are more meaningful.</li>
          <li><b>RSI:</b> momentum from 0 to 100. Above 70 is often called overheated, below 30 oversold.</li>
          <li><b>MACD:</b> compares a fast and a slow trend to show when momentum shifts.</li>
        </ul>
        <p className="muted" style={{ margin: "12px 0 0", fontSize: 13 }}>Indicators describe the past. They do not predict the future and are not financial advice.</p>
      </div>
    </div>
  );
}
