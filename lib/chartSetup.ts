import { ColorType, CrosshairMode, LineStyle, createChart, type ChartOptions, type DeepPartial, type IChartApi, type LogicalRange } from "lightweight-charts";
import { bollinger, ema, macd, pad, rsi, sma, type Candle } from "@/lib/indicators";

const base = {
  autoSize: true,
  layout: { background: { type: ColorType.Solid, color: "#141619" }, textColor: "#9BA1AB", fontFamily: "Inter, system-ui, sans-serif" },
  grid: { vertLines: { color: "#1C1F24" }, horzLines: { color: "#1C1F24" } },
  rightPriceScale: { borderColor: "#2A2E35", minimumWidth: 84 },
  timeScale: { borderColor: "#2A2E35", timeVisible: true, rightOffset: 6 },
  crosshair: { mode: CrosshairMode.Normal },
} as DeepPartial<ChartOptions>;

export function buildCharts(mainEl: HTMLElement, rsiEl: HTMLElement, macdEl: HTMLElement) {
  const main = createChart(mainEl, base);
  const rsiChart = createChart(rsiEl, base);
  const macdChart = createChart(macdEl, base);

  const line = (chart: IChartApi, color: string, width: 1 | 2 = 2, dashed = false) =>
    chart.addLineSeries({ color, lineWidth: width, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, lineStyle: dashed ? LineStyle.Dashed : LineStyle.Solid });

  main.priceScale("right").applyOptions({ scaleMargins: { top: 0.08, bottom: 0.25 } });
  const candle = main.addCandlestickSeries({ upColor: "#2BD9A0", downColor: "#FF5A6E", borderVisible: false, wickUpColor: "#2BD9A0", wickDownColor: "#FF5A6E" });
  const volume = main.addHistogramSeries({ priceFormat: { type: "volume" }, priceScaleId: "", lastValueVisible: false, priceLineVisible: false });
  volume.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });

  const smaS = line(main, "#D4FF3F");
  const emaS = line(main, "#5BA8FF");
  const bbU = line(main, "#9BA1AB", 1, true);
  const bbM = line(main, "#9BA1AB", 1);
  const bbL = line(main, "#9BA1AB", 1, true);

  const rsiS = rsiChart.addLineSeries({ color: "#D4FF3F", lineWidth: 2, priceLineVisible: false, autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }) });
  for (const p of [70, 30]) rsiS.createPriceLine({ price: p, color: "#5c6370", lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: "" });

  const hist = macdChart.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false });
  const macdLine = line(macdChart, "#5BA8FF");
  const signal = line(macdChart, "#FFB020");

  const charts = [main, rsiChart, macdChart];
  let lock = false;
  const unsubs = charts.map((src) => {
    const handler = (r: LogicalRange | null) => {
      if (!r || lock) return;
      lock = true;
      charts.forEach((dst) => {
        if (dst !== src) dst.timeScale().setVisibleLogicalRange(r);
      });
      lock = false;
    };
    src.timeScale().subscribeVisibleLogicalRangeChange(handler);
    return () => src.timeScale().unsubscribeVisibleLogicalRangeChange(handler);
  });

  return {
    charts,
    series: { candle, volume, sma: smaS, ema: emaS, bbU, bbM, bbL, rsi: rsiS, hist, macdLine, signal },
    destroy() {
      unsubs.forEach((u) => u());
      charts.forEach((c) => c.remove());
    },
  };
}

export type Built = ReturnType<typeof buildCharts>;

export function applyData(b: Built, c: Candle[], fit: boolean, tick: boolean) {
  if (c.length === 0) return;
  const s = b.series;
  const last = c[c.length - 1];
  const ohlc = (k: Candle) => ({ time: k.time, open: k.open, high: k.high, low: k.low, close: k.close });
  const vol = (k: Candle) => ({ time: k.time, value: k.volume, color: k.close >= k.open ? "rgba(43,217,160,.45)" : "rgba(255,90,110,.45)" });
  if (tick) {
    s.candle.update(ohlc(last));
    s.volume.update(vol(last));
  } else {
    s.candle.setData(c.map(ohlc));
    s.volume.setData(c.map(vol));
  }
  const bb = bollinger(c);
  const m = macd(c);
  s.sma.setData(pad(c, sma(c, 20)));
  s.ema.setData(pad(c, ema(c, 50)));
  s.bbU.setData(pad(c, bb.upper));
  s.bbM.setData(pad(c, bb.mid));
  s.bbL.setData(pad(c, bb.lower));
  s.rsi.setData(pad(c, rsi(c)));
  s.hist.setData(pad(c, m.hist));
  s.macdLine.setData(pad(c, m.line));
  s.signal.setData(pad(c, m.signal));
  if (fit) {
    const r = { from: Math.max(0, c.length - 120), to: c.length + 5 };
    b.charts.forEach((ch) => ch.timeScale().setVisibleLogicalRange(r));
  }
}
