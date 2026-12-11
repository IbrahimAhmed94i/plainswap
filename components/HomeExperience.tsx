"use client";

import Image from "next/image";
import Link from "next/link";
import { cloneElement, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactElement } from "react";
import { useMarkets } from "@/lib/markets";
import type { MarketCoin } from "@/lib/marketTypes";
import { formatToken, formatUsd } from "@/lib/format";

const HEADLINE = "Swap tokens without the confusion.";
const INTRO_KEY = "plainswap_intro_seen";
const SCRAMBLE_CHARACTERS = "0123456789abcdef!<>[]{}#$%";
const TRANSLATOR_SAMPLE_QUOTE = "1,459.41";
const STABLECOINS = new Set([
  "AUSD", "BUSD", "CRVUSD", "DAI", "DOLA", "FDUSD", "FRAX", "GHO", "LUSD",
  "PYUSD", "SUSD", "TUSD", "USDB", "USDC", "USDD", "USDE", "USDF", "USD0",
  "USD1", "USDS", "USDP", "USDT", "USDT0", "USDTB", "UST", "USTC",
]);
const TRANSLATIONS = [
  { field: "amountIn", raw: "1000000000000000000", plain: "You pay 1 ETH." },
  {
    field: "amountOutMinimum",
    raw: "1452116000",
    plain: `At a sample quote of ${TRANSLATOR_SAMPLE_QUOTE} USDC, you get at least 1,452.11 USDC.`,
  },
  { field: "fee", raw: "3000", plain: "The pool charges a 0.3% fee." },
  { field: "deadline", raw: "1765400000", plain: "If it is not done in 20 minutes, it is cancelled." },
  { field: "priceImpact", raw: "0.04%", plain: "Your trade moves the price by just 0.04%." },
];

type LivePrice = { price: number; change24h: number };

function isStablecoin(coin: MarketCoin) {
  return STABLECOINS.has(coin.symbol.toUpperCase());
}

function scrambleText(text: string, progress: number) {
  const resolvedCharacters = Math.floor(text.length * progress);
  return [...text].map((character, index) => {
    if (character === " " || index < resolvedCharacters) return character;
    return SCRAMBLE_CHARACTERS[Math.floor(Math.random() * SCRAMBLE_CHARACTERS.length)];
  }).join("");
}

function setIntroSeen() {
  try {
    window.localStorage.setItem(INTRO_KEY, "true");
  } catch (error) {
    console.error("Could not save the landing-page intro preference.", error);
  }
}

function getIntroSeen() {
  try {
    return window.localStorage.getItem(INTRO_KEY) === "true";
  } catch (error) {
    console.error("Could not read the landing-page intro preference.", error);
    return true;
  }
}

function CoinLogo({ coin }: { coin: MarketCoin }) {
  return (
    <span className="coin-logo home-coin-logo" aria-hidden="true">
      <span>{coin.symbol.charAt(0).toUpperCase()}</span>
      <Image src={coin.image} alt="" width={24} height={24} />
    </span>
  );
}

function PriceValue({ value }: { value: number }) {
  const previous = useRef(value);
  const [flash, setFlash] = useState<"up" | "down" | "">("");

  useEffect(() => {
    if (previous.current === value) return;
    if (value !== previous.current) setFlash(value > previous.current ? "up" : "down");
    previous.current = value;
    const timer = setTimeout(() => setFlash(""), 600);
    return () => clearTimeout(timer);
  }, [value]);

  return (
    <span className={`home-ticker-price ${flash ? `is-${flash}` : ""}`}>
      {formatUsd(value)}
    </span>
  );
}

function LiveTicker({
  coins,
  live,
  isPending,
  error,
}: {
  coins: MarketCoin[];
  live: Record<string, LivePrice>;
  isPending: boolean;
  error: Error | null;
}) {
  const topCoins = useMemo(() => coins.filter((coin) => !isStablecoin(coin)).slice(0, 15), [coins]);

  function renderItems(items: MarketCoin[], duplicate = false) {
    return items.map((coin) => {
      const price = live[coin.id]?.price ?? coin.current_price;
      const change = live[coin.id]?.change24h ?? coin.price_change_percentage_24h;
      return (
        <li className="home-ticker-item" key={`${coin.id}${duplicate ? "-copy" : ""}`}>
          <Link
            href={`/markets/${encodeURIComponent(coin.symbol.toUpperCase())}`}
            tabIndex={duplicate ? -1 : undefined}
            aria-hidden={duplicate || undefined}
            className="home-ticker-link"
          >
            <CoinLogo coin={coin} />
            <span className="home-ticker-symbol">{coin.symbol.toUpperCase()}</span>
            {price === null ? (
              <span className="home-ticker-skeleton" aria-label="Price loading" />
            ) : (
              <PriceValue value={price} />
            )}
            {change !== null && change !== undefined && (
              <span className={change >= 0 ? "home-change-up" : "home-change-down"}>
                {change >= 0 ? "+" : ""}
                {change.toFixed(2)}%
              </span>
            )}
          </Link>
        </li>
      );
    });
  }

  return (
    <section className="home-ticker home-reveal" aria-label="Live cryptocurrency prices">
      <div className="home-ticker-window">
        <div className="home-ticker-track">
          {isPending ? (
            <>
              <ul className="home-ticker-list" aria-hidden="true">
                {Array.from({ length: 15 }, (_, index) => (
                  <li className="home-ticker-item" key={index}><span className="home-ticker-skeleton" /></li>
                ))}
              </ul>
              <ul className="home-ticker-list" aria-hidden="true">
                {Array.from({ length: 15 }, (_, index) => (
                  <li className="home-ticker-item" key={index}><span className="home-ticker-skeleton" /></li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <ul className="home-ticker-list">{renderItems(topCoins)}</ul>
              <ul className="home-ticker-list" aria-hidden="true">{renderItems(topCoins, true)}</ul>
            </>
          )}
        </div>
      </div>
      {error && <p className="home-data-error" role="status">{error.message}</p>}
    </section>
  );
}

function useRevealInView() {
  const rowRef = useRef<HTMLDivElement>(null);
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setEntered(true);
      observer.disconnect();
    }, { threshold: 0.35 });
    observer.observe(row);
    return () => observer.disconnect();
  }, []);

  return { rowRef, entered };
}

function TranslationRow({ field, raw, plain, index }: (typeof TRANSLATIONS)[number] & { index: number }) {
  const { rowRef, entered } = useRevealInView();
  const [scrambledText, setScrambledText] = useState("");
  const [resolved, setResolved] = useState(false);

  useEffect(() => {
    if (!entered) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const delay = media.matches ? 0 : index * 110;
    let frame = 0;
    const resolve = () => {
      setScrambledText("");
      setResolved(true);
    };
    const timer = setTimeout(() => {
      if (media.matches) {
        resolve();
        return;
      }

      setScrambledText(scrambleText(plain, 0));
      const start = performance.now();
      let lastUpdate = 0;
      const animate = (now: number) => {
        const progress = Math.min(1, (now - start) / 420);
        if (progress === 1) {
          resolve();
          return;
        }
        if (now - lastUpdate >= 38) {
          lastUpdate = now;
          setScrambledText(scrambleText(plain, progress));
        }
        frame = requestAnimationFrame(animate);
      };
      frame = requestAnimationFrame(animate);
    }, delay);
    const finish = () => {
      if (!media.matches) return;
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      resolve();
    };
    media.addEventListener("change", finish);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      media.removeEventListener("change", finish);
    };
  }, [entered, index, plain]);

  return (
    <div className={`home-translation-row${resolved || scrambledText ? " is-visible" : ""}`} ref={rowRef}>
      <code className="home-translation-raw">{field}: {raw}</code>
      <p className="home-translation-plain">
        <span className="sr-only">{plain}</span>
        {resolved
          ? <span aria-hidden="true">{plain}</span>
          : scrambledText && <span className="home-translation-scramble" aria-hidden="true">{scrambledText}</span>}
      </p>
    </div>
  );
}

function PriceChart({ prices }: { prices: number[] }) {
  if (prices.length < 2) {
    return <div className="home-chart-skeleton" role="img" aria-label="ETH price chart loading" />;
  }
  const minimum = Math.min(...prices);
  const range = Math.max(...prices) - minimum || 1;
  const points = prices.map((price, index) => (
    `${(index / (prices.length - 1)) * 100},${56 - ((price - minimum) / range) * 50}`
  )).join(" ");

  return (
    <svg className="home-price-chart" viewBox="0 0 100 60" preserveAspectRatio="none" role="img" aria-label="ETH price over the last 24 hours">
      <polyline points={points} fill="none" stroke="var(--accent)" strokeWidth="1.25" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function MoversList({ title, coins, direction, isPending }: { title: string; coins: MarketCoin[]; direction: "up" | "down"; isPending: boolean }) {
  return (
    <div className="home-movers-list">
      <h3>{title}</h3>
      {isPending ? (
        <ul className="home-movers-skeleton" aria-label="Market changes loading">
          {Array.from({ length: 3 }, (_, index) => <li key={index}><span /></li>)}
        </ul>
      ) : coins.length === 0 ? (
        <p className="muted">Market changes are unavailable.</p>
      ) : (
        <ul>
          {coins.map((coin) => {
            const change = coin.price_change_percentage_24h ?? 0;
            return (
              <li key={coin.id}>
                <Link href={`/markets/${encodeURIComponent(coin.symbol.toUpperCase())}`}>
                  <span>{coin.symbol.toUpperCase()}</span>
                  <span className={direction === "up" ? "home-change-up" : "home-change-down"}>
                    {change >= 0 ? "+" : ""}{change.toFixed(2)}%
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function HomeExperience({ children }: { children: ReactElement<{ "aria-label"?: string }> }) {
  const mainRef = useRef<HTMLElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const [introPlaying, setIntroPlaying] = useState(false);
  const [scrambledTitle, setScrambledTitle] = useState(HEADLINE);
  const [amount, setAmount] = useState("1");
  const [typedCharacters, setTypedCharacters] = useState(0);
  const { data: marketData, error: marketError, isPending } = useMarkets();
  const coins = useMemo(() => marketData ?? [], [marketData]);
  const [live, setLive] = useState<Record<string, LivePrice>>({});

  const symbolIndex = useMemo(() => {
    const index: Record<string, string[]> = {};
    for (const coin of coins) {
      const symbol = coin.symbol.toUpperCase();
      index[symbol] = [...(index[symbol] ?? []), coin.id];
    }
    return index;
  }, [coins]);
  const symbolIndexRef = useRef(symbolIndex);

  useEffect(() => {
    symbolIndexRef.current = symbolIndex;
  }, [symbolIndex]);

  useEffect(() => {
    const root = mainRef.current;
    if (!root) return;
    const targets = root.querySelectorAll<HTMLElement>(".home-reveal");
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.12 });
    targets.forEach((target) => observer.observe(target));
    root.classList.add("home-motion-ready");
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let socket: WebSocket | null = null;
    let attempt = 0;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const hosts = ["wss://stream.binance.com:9443", "wss://data-stream.binance.vision"];

    const connect = () => {
      socket = new WebSocket(`${hosts[attempt % hosts.length]}/ws/!miniTicker@arr`);
      socket.onmessage = (event) => {
        const tickers = JSON.parse(event.data) as { s: string; c: string; o: string }[];
        const updates: Record<string, LivePrice> = {};
        for (const ticker of tickers) {
          if (!ticker.s.endsWith("USDT")) continue;
          const symbol = ticker.s.slice(0, -4);
          const matchingCoins = symbolIndexRef.current[symbol];
          if (!matchingCoins) continue;
          const price = Number(ticker.c);
          const open = Number(ticker.o);
          const change24h = open ? ((price - open) / open) * 100 : 0;
          for (const id of matchingCoins) updates[id] = { price, change24h };
        }
        if (Object.keys(updates).length === 0) return;
        setLive((previous) => {
          let changed = false;
          const next = { ...previous };
          for (const [id, update] of Object.entries(updates)) {
            if (previous[id]?.price === update.price && previous[id]?.change24h === update.change24h) continue;
            next[id] = update;
            changed = true;
          }
          return changed ? next : previous;
        });
      };
      socket.onclose = () => {
        if (stopped) return;
        attempt++;
        timer = setTimeout(connect, 3000);
      };
      socket.onerror = () => socket?.close();
    };

    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      socket?.close();
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (getIntroSeen()) return;
    if (media.matches) {
      setIntroSeen();
      return;
    }

    let finished = false;
    let frame = 0;
    let lastUpdate = 0;
    setIntroSeen();
    let started = 0;
    let deadlineTimer: ReturnType<typeof setTimeout> | undefined;

    const finish = () => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(frame);
      clearTimeout(deadlineTimer);
      setIntroPlaying(false);
      setScrambledTitle(HEADLINE);
    };
    const onKeyDown = () => finish();
    const animateTitle = (now: number) => {
      const elapsed = now - started;
      if (elapsed >= 600 && now - lastUpdate >= 38) {
        lastUpdate = now;
        setScrambledTitle(scrambleText(HEADLINE, Math.min(1, (elapsed - 600) / 1000)));
      }
      if (elapsed < 1880) frame = requestAnimationFrame(animateTitle);
      else finish();
    };
    const startIntro = () => {
      if (finished) return;
      started = performance.now();
      deadlineTimer = setTimeout(finish, 2000);
      setIntroPlaying(true);
      setScrambledTitle(scrambleText(HEADLINE, 0));
      frame = requestAnimationFrame(animateTitle);
    };
    const onMotionChange = (event: MediaQueryListEvent) => {
      if (event.matches) finish();
    };

    document.addEventListener("pointerdown", finish, { once: true });
    document.addEventListener("keydown", onKeyDown, { once: true });
    media.addEventListener("change", onMotionChange);
    frame = requestAnimationFrame(startIntro);
    return () => {
      finished = true;
      cancelAnimationFrame(frame);
      clearTimeout(deadlineTimer);
      document.removeEventListener("pointerdown", finish);
      document.removeEventListener("keydown", onKeyDown);
      media.removeEventListener("change", onMotionChange);
    };
  }, []);

  useLayoutEffect(() => {
    if (!introPlaying) return;
    const hero = heroRef.current;
    const headline = hero?.querySelector<HTMLElement>(".home-title-stage");
    if (!hero || !headline) return;
    const target = headline.getBoundingClientRect();
    const targetX = target.left + target.width / 2;
    const targetY = target.top + target.height / 2;
    hero.querySelectorAll<HTMLElement>(".home-noise-fragment").forEach((fragment) => {
      const bounds = fragment.getBoundingClientRect();
      fragment.style.setProperty("--target-x", `${targetX - (bounds.left + bounds.width / 2)}px`);
      fragment.style.setProperty("--target-y", `${targetY - (bounds.top + bounds.height / 2)}px`);
    });
  }, [introPlaying]);

  const ethCoin = coins.find((coin) => coin.symbol.toUpperCase() === "ETH");
  const ethPrice = live[ethCoin?.id ?? ""]?.price ?? ethCoin?.current_price ?? null;
  const numericAmount = Number(amount);
  const safeAmount = Number.isFinite(numericAmount) && numericAmount > 0 ? numericAmount : 0;
  const outputAmount = ethPrice === null ? null : safeAmount * ethPrice;
  const sentence = outputAmount === null
    ? ""
    : `You pay ${formatToken(safeAmount)} ETH and get about ${formatToken(outputAmount)} USDC.`;
  const sentenceRef = useRef(sentence);
  useEffect(() => {
    sentenceRef.current = sentence;
  }, [sentence]);
  const fallbackSentence = marketError ? "Live estimate unavailable right now." : "Loading live ETH price…";
  const visibleSentence = sentence ? sentence.slice(0, typedCharacters) : fallbackSentence;
  const hasSentence = Boolean(sentence);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!hasSentence) return;
    let frame = 0;
    let completionTimer: ReturnType<typeof setTimeout>;
    let startedAt = 0;
    const finishTyping = () => {
      cancelAnimationFrame(frame);
      clearTimeout(completionTimer);
      setTypedCharacters(Number.MAX_SAFE_INTEGER);
    };

    const animate = (now: number) => {
      if (!startedAt) startedAt = now;
      const progress = Math.min(1, (now - startedAt) / 900);
      setTypedCharacters(Math.ceil(sentenceRef.current.length * progress));
      if (progress < 1) frame = requestAnimationFrame(animate);
      else finishTyping();
    };
    const startTyping = () => {
      cancelAnimationFrame(frame);
      startedAt = 0;
      completionTimer = setTimeout(finishTyping, 1200);
      frame = requestAnimationFrame(animate);
    };
    const onMotionChange = (event: MediaQueryListEvent) => {
      if (event.matches) finishTyping();
      else startTyping();
    };

    if (!media.matches) startTyping();
    media.addEventListener("change", onMotionChange);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(completionTimer);
      media.removeEventListener("change", onMotionChange);
    };
  }, [hasSentence]);

  const topCoins = useMemo(() => coins.filter((coin) => !isStablecoin(coin)), [coins]);
  const gainers = useMemo(() => [...topCoins]
    .filter((coin) => coin.price_change_percentage_24h !== null)
    .sort((a, b) => (b.price_change_percentage_24h ?? 0) - (a.price_change_percentage_24h ?? 0))
    .slice(0, 3), [topCoins]);
  const losers = useMemo(() => [...topCoins]
    .filter((coin) => coin.price_change_percentage_24h !== null)
    .sort((a, b) => (a.price_change_percentage_24h ?? 0) - (b.price_change_percentage_24h ?? 0))
    .slice(0, 3), [topCoins]);
  const ethHistory = ethCoin?.sparkline_in_7d?.price ?? [];
  const dayHistory = ethHistory.slice(-Math.max(2, Math.ceil(ethHistory.length / 7)));
  if (ethPrice !== null && dayHistory.length > 1) dayHistory[dayHistory.length - 1] = ethPrice;

  const jargon = useMemo(() => {
    const priceFragment = ethPrice === null ? "ETH / USDC" : formatUsd(ethPrice);
    return [
      "slippage", "price impact", "gwei", "minAmountOut", "sqrtPriceX96",
      "deadline", "approve", "0x7a3f…c91e", priceFragment,
    ];
  }, [ethPrice]);
  const fragments = Array.from({ length: 40 }, (_, index) => ({
    text: jargon[index % jargon.length],
    style: {
      left: `${(index * 37 + 13) % 97}%`,
      top: `${(index * 53 + 7) % 92}%`,
      animationDelay: `${(index % 8) * 12}ms`,
    } satisfies CSSProperties,
  }));

  return (
    <main className="container home-page" ref={mainRef}>
      <section className={`home-hero${introPlaying ? " home-intro-playing" : ""}`} ref={heroRef}>
        <div className="home-hero-copy home-reveal">
          <span className="pill home-kicker">Noise to Clarity</span>
          <div className="home-title-stage">
            {cloneElement(children, { "aria-label": HEADLINE })}
            {introPlaying && <span className="home-scramble-overlay display" aria-hidden="true">{scrambledTitle}</span>}
          </div>
          <p className="muted home-hero-description">
            Crypto is complicated enough. See what you pay, what you get, and what it costs—in one clear sentence.
          </p>
          <Link href="/swap" className="btn btn-primary home-hero-link">Try the real swap</Link>
        </div>

        <article className="card home-demo-card home-reveal">
          <div className="home-demo-heading">
            <span className="home-card-label">A clear preview</span>
            <span className="home-demo-network">Demo · no transaction</span>
          </div>
          <h2>Swap preview</h2>
          <label className="home-amount-label" htmlFor="home-demo-amount">You pay</label>
          <div className="home-amount-control">
            <input
              id="home-demo-amount"
              type="number"
              min="0"
              step="any"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              aria-describedby="home-demo-summary"
            />
            <span className="home-token-tag"><span className="home-token-mark">◆</span> ETH</span>
          </div>
          <div className="home-demo-divider" aria-hidden="true"><span>↓</span></div>
          <div className="home-demo-receive">
            <div className="home-demo-output">
              <span className="home-amount-label">You get about</span>
              <strong>{outputAmount === null ? "—" : formatToken(outputAmount)}</strong>
            </div>
            <span className="home-token-tag"><span className="home-token-mark home-usdc-mark">$</span> USDC</span>
          </div>
          <p className="home-live-rate">
            {ethPrice === null ? "Live ETH price loading" : `1 ETH ≈ ${formatUsd(ethPrice)}`}
          </p>
          <div className="home-demo-summary" id="home-demo-summary" role="note" aria-label={sentence || fallbackSentence}>
            <span className="home-demo-summary-motion" aria-hidden="true">{visibleSentence}</span>
            <span className="home-demo-summary-reduced" aria-hidden="true">{sentence || fallbackSentence}</span>
          </div>
          <Link href="/swap" className="btn btn-primary home-demo-button">Try the real swap</Link>
        </article>

        <div className="home-noise-field" aria-hidden="true">
          {introPlaying && fragments.map((fragment, index) => (
            <span className="home-noise-fragment" style={fragment.style} key={index}>{fragment.text}</span>
          ))}
        </div>
      </section>

      <LiveTicker coins={coins} live={live} isPending={isPending} error={marketError} />

      <section className="home-section home-translator home-reveal">
        <header className="home-section-heading">
          <span className="home-section-label">Static example transaction</span>
          <h2>Other apps show you this. Plainswap tells you this.</h2>
        </header>
        <div className="home-translation-table">
          {TRANSLATIONS.map((row, index) => <TranslationRow {...row} index={index} key={row.field} />)}
        </div>
      </section>

      <section className="home-section home-pulse home-reveal">
        <header className="home-section-heading home-pulse-heading">
          <div>
            <span className="home-section-label">Market pulse</span>
            <h2>Markets, made legible.</h2>
          </div>
          <Link href="/markets" className="home-text-link">Explore all markets <span aria-hidden="true">→</span></Link>
        </header>
        <div className="home-pulse-content">
          <div className="home-chart-panel">
            <div className="home-chart-heading">
              <div><span className="home-chart-symbol">ETH</span><span className="muted"> · 24 hours</span></div>
              {ethPrice === null ? <span className="home-ticker-skeleton" /> : <strong>{formatUsd(ethPrice)}</strong>}
            </div>
            <PriceChart prices={dayHistory} />
            {marketError && <p className="home-data-error" role="status">{marketError.message}</p>}
          </div>
          <div className="home-movers">
            <MoversList title="Top gainers · 24h" coins={gainers} direction="up" isPending={isPending} />
            <MoversList title="Top losers · 24h" coins={losers} direction="down" isPending={isPending} />
          </div>
        </div>
      </section>

      <section className="home-section home-facts home-reveal">
        <header className="home-section-heading">
          <span className="home-section-label">Built like a product</span>
          <h2>Clarity is a feature.</h2>
        </header>
        <div className="home-fact-grid">
          <article className="home-fact"><span>01</span><h3>500 coins, live</h3><p>Market data from CoinGecko with prices streamed from Binance.</p></article>
          <article className="home-fact"><span>02</span><h3>Plain-English swaps</h3><p>See what you pay, receive, and the minimum you’ll get before review.</p></article>
          <article className="home-fact"><span>03</span><h3>Testnet only</h3><p>On-chain transactions are limited to Sepolia and Base Sepolia.</p></article>
          <article className="home-fact"><span>04</span><h3>Keyboard ready</h3><p>Clear labels, screen-reader text, and visible keyboard focus throughout.</p></article>
        </div>
      </section>

      <section className="home-final-cta home-reveal">
        <span className="home-section-label">One clear step</span>
        <h2 className="display">Swap tokens without the confusion.</h2>
        <p className="muted">Your next swap, in plain English.</p>
        <Link href="/swap" className="btn btn-primary">Start swapping</Link>
      </section>
    </main>
  );
}
