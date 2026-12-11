import type { UTCTimestamp } from "lightweight-charts";

export type Candle = { time: UTCTimestamp; open: number; high: number; low: number; close: number; volume: number };
export type Point = { time: UTCTimestamp; value: number };
export type Bar = Point & { color: string };

function emaArr(v: number[], n: number): number[] {
  const k = 2 / (n + 1);
  const out: number[] = [];
  let prev = 0;
  for (let i = 0; i < v.length; i++) {
    if (i < n - 1) {
      out.push(NaN);
      continue;
    }
    prev = i === n - 1 ? v.slice(0, n).reduce((a, b) => a + b, 0) / n : v[i] * k + prev * (1 - k);
    out.push(prev);
  }
  return out;
}

export function pad<T extends Point>(c: Candle[], pts: T[]): (T | { time: UTCTimestamp })[] {
  const lead = c.length - pts.length;
  return [...c.slice(0, lead).map((x) => ({ time: x.time })), ...pts];
}

export function sma(c: Candle[], n: number): Point[] {
  const out: Point[] = [];
  let sum = 0;
  for (let i = 0; i < c.length; i++) {
    sum += c[i].close;
    if (i >= n) sum -= c[i - n].close;
    if (i >= n - 1) out.push({ time: c[i].time, value: sum / n });
  }
  return out;
}

export function ema(c: Candle[], n: number): Point[] {
  const e = emaArr(c.map((x) => x.close), n);
  return c.flatMap((x, i) => (Number.isFinite(e[i]) ? [{ time: x.time, value: e[i] }] : []));
}

export function bollinger(c: Candle[], n = 20, k = 2) {
  const upper: Point[] = [];
  const mid: Point[] = [];
  const lower: Point[] = [];
  for (let i = n - 1; i < c.length; i++) {
    const w = c.slice(i - n + 1, i + 1).map((x) => x.close);
    const m = w.reduce((a, b) => a + b, 0) / n;
    const sd = Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / n);
    const t = c[i].time;
    mid.push({ time: t, value: m });
    upper.push({ time: t, value: m + k * sd });
    lower.push({ time: t, value: m - k * sd });
  }
  return { upper, mid, lower };
}

export function rsi(c: Candle[], n = 14): Point[] {
  const out: Point[] = [];
  if (c.length <= n) return out;
  const val = (ag: number, al: number) => (al === 0 ? 100 : 100 - 100 / (1 + ag / al));
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= n; i++) {
    const d = c[i].close - c[i - 1].close;
    if (d >= 0) gain += d;
    else loss -= d;
  }
  let ag = gain / n;
  let al = loss / n;
  out.push({ time: c[n].time, value: val(ag, al) });
  for (let i = n + 1; i < c.length; i++) {
    const d = c[i].close - c[i - 1].close;
    ag = (ag * (n - 1) + Math.max(d, 0)) / n;
    al = (al * (n - 1) + Math.max(-d, 0)) / n;
    out.push({ time: c[i].time, value: val(ag, al) });
  }
  return out;
}

export function macd(c: Candle[]) {
  const closes = c.map((x) => x.close);
  const e12 = emaArr(closes, 12);
  const e26 = emaArr(closes, 26);
  const start = 25;
  const raw: number[] = [];
  for (let i = start; i < c.length; i++) raw.push(e12[i] - e26[i]);
  const sig = emaArr(raw, 9);
  const line: Point[] = [];
  const signal: Point[] = [];
  const hist: Bar[] = [];
  for (let j = 0; j < raw.length; j++) {
    const t = c[start + j].time;
    line.push({ time: t, value: raw[j] });
    if (Number.isFinite(sig[j])) {
      signal.push({ time: t, value: sig[j] });
      const h = raw[j] - sig[j];
      hist.push({ time: t, value: h, color: h >= 0 ? "rgba(43,217,160,.6)" : "rgba(255,90,110,.6)" });
    }
  }
  return { line, signal, hist };
}
