"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchCoinSearch, useMarkets } from "@/lib/markets";
import type { CoinSearchResult, MarketCoin } from "@/lib/marketTypes";
import { formatUsd } from "@/lib/format";
import { saveWatchlist, useWatchlist } from "@/lib/watchlist";

type LivePrice = { price: number; change24h: number };
type Filter = "all" | "gainers" | "losers" | "watchlist";
type SortKey = "watchlist" | "rank" | "name" | "price" | "change24" | "change7" | "marketCap" | "volume" | "sparkline";
type SortState = { key: SortKey; direction: "asc" | "desc" };
type RemoteSearch = { query: string; status: "loading" } | { query: string; status: "ready"; coins: CoinSearchResult[] } | { query: string; status: "error"; message: string };
const EMPTY_COINS: MarketCoin[] = [];

function Sparkline({ coin }: { coin: MarketCoin }) {
  const prices = coin.sparkline_in_7d?.price;
  if (!prices || prices.length < 2) return <span className="muted">—</span>;

  const points = prices.filter((_, index) => index % 4 === 0);
  const min = Math.min(...points);
  const range = Math.max(...points) - min || 1;
  const coords = points.map((price, index) =>
    `${(index / (points.length - 1)) * 100},${30 - ((price - min) / range) * 28}`,
  ).join(" ");
  const trend = (coin.price_change_percentage_7d_in_currency ?? 0) >= 0;

  return (
    <svg className="market-sparkline" viewBox="0 0 100 32" aria-label={`7-day ${trend ? "upward" : "downward"} price trend`} role="img">
      <polyline points={coords} fill="none" stroke={trend ? "var(--up)" : "var(--down)"} strokeWidth="2" />
    </svg>
  );
}

function CoinLogo({ coin, size = 32 }: { coin: Pick<MarketCoin, "image" | "symbol">; size?: number }) {
  const [failedImage, setFailedImage] = useState("");

  return (
    <span className="coin-logo" style={{ width: size, height: size }} aria-hidden="true">
      <span>{coin.symbol.charAt(0).toUpperCase()}</span>
      {coin.image && failedImage !== coin.image && (
        <Image
          src={coin.image}
          alt=""
          width={size}
          height={size}
          onError={() => setFailedImage(coin.image)}
        />
      )}
    </span>
  );
}

function asMarketCoin(coin: CoinSearchResult): MarketCoin {
  return {
    id: coin.id,
    symbol: coin.symbol,
    name: coin.name,
    image: coin.large || coin.thumb,
    current_price: null,
    market_cap_rank: coin.market_cap_rank,
    market_cap: null,
    total_volume: null,
    price_change_percentage_24h: null,
    price_change_percentage_7d_in_currency: null,
  };
}

function marketValue(coin: MarketCoin, key: SortKey, live: Record<string, LivePrice>, watched: Set<string>): string | number | null {
  switch (key) {
    case "watchlist": return watched.has(coin.id) ? 1 : 0;
    case "rank": return coin.market_cap_rank;
    case "name": return coin.name;
    case "price": return live[coin.id]?.price ?? coin.current_price;
    case "change24": return live[coin.id]?.change24h ?? coin.price_change_percentage_24h;
    case "change7":
    case "sparkline": return coin.price_change_percentage_7d_in_currency;
    case "marketCap": return coin.market_cap;
    case "volume": return coin.total_volume;
  }
}

function SortHeader({
  label,
  sortKey,
  sort,
  onSort,
}: {
  label: string;
  sortKey: SortKey;
  sort: SortState;
  onSort: (key: SortKey) => void;
}) {
  const active = sort.key === sortKey;
  return (
    <button type="button" className="market-sort-button" aria-label={`Sort by ${sortKey === "watchlist" ? "watchlist" : label}`} onClick={() => onSort(sortKey)}>
      {label}<span aria-hidden="true">{active ? (sort.direction === "asc" ? " ↑" : " ↓") : ""}</span>
    </button>
  );
}

function Change({ value, live }: { value: number | null; live?: boolean }) {
  if (value === null) return <span className="muted">—</span>;
  return (
    <span className="mono" style={{ color: value >= 0 ? "var(--up)" : "var(--down)" }}>
      {value >= 0 ? "▲" : "▼"} {Math.abs(value).toFixed(2)}%{live ? " · Live" : ""}
    </span>
  );
}

function MarketPrice({ price }: { price: number | null }) {
  const previous = useRef(price);
  const [flash, setFlash] = useState("");

  useEffect(() => {
    if (price === previous.current) return;
    if (price !== null && previous.current !== null) {
      setFlash(price > previous.current ? "flash-up" : "flash-down");
    }
    previous.current = price;
    const timer = setTimeout(() => setFlash(""), 600);
    return () => clearTimeout(timer);
  }, [price]);

  return <span className={`mono market-price ${flash}`}>{price === null ? "—" : formatUsd(price)}</span>;
}

function MarketName({ coin }: { coin: MarketCoin }) {
  return (
    <div className="market-coin-name">
      <CoinLogo coin={coin} />
      <span className="market-coin-label">
        <Link href={`/markets/${encodeURIComponent(coin.symbol.toUpperCase())}`} className="market-coin-title">{coin.name}</Link>
        <span className="muted market-coin-symbol">{coin.symbol.toUpperCase()}</span>
      </span>
    </div>
  );
}

export default function MarketsTable() {
  const { data: marketData, error: marketError, isPending, refetch } = useMarkets();
  const coins = marketData ?? EMPTY_COINS;
  const { watchlist, watchlistCoins, hasError: watchlistError } = useWatchlist();
  const [page, setPage] = useState(0);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<SortState>({ key: "rank", direction: "asc" });
  const [live, setLive] = useState<Record<string, LivePrice>>({});
  const [connection, setConnection] = useState<"live" | "offline">("offline");
  const [remoteSearch, setRemoteSearch] = useState<RemoteSearch | null>(null);
  const [watchlistSaveError, setWatchlistSaveError] = useState("");

  const search = query.trim().toLowerCase();
  const localMatches = useMemo(() => {
    if (!search) return coins;
    return coins.filter((coin) => coin.name.toLowerCase().includes(search) || coin.symbol.toLowerCase().includes(search));
  }, [coins, search]);

  useEffect(() => {
    if (!search || localMatches.length > 0) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setRemoteSearch({ query: search, status: "loading" });
      try {
        const results = await fetchCoinSearch(search, controller.signal);
        setRemoteSearch({ query: search, status: "ready", coins: results });
      } catch (error) {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : "Coin search is unavailable. Try again shortly.";
        setRemoteSearch({ query: search, status: "error", message });
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [localMatches.length, search]);

  const searchState = remoteSearch?.query === search ? remoteSearch : null;
  const searchedCoins = search && localMatches.length === 0 && searchState?.status === "ready"
    ? searchState.coins.map(asMarketCoin)
    : localMatches;

  const coinBySymbol = useMemo(() => {
    const index = new Map<string, MarketCoin[]>();
    const seen = new Set<string>();
    for (const coin of [...coins, ...searchedCoins]) {
      if (seen.has(coin.id)) continue;
      seen.add(coin.id);
      const symbol = coin.symbol.toUpperCase();
      index.set(symbol, [...(index.get(symbol) ?? []), coin]);
    }
    return index;
  }, [coins, searchedCoins]);
  const coinBySymbolRef = useRef(coinBySymbol);

  useEffect(() => {
    coinBySymbolRef.current = coinBySymbol;
  }, [coinBySymbol]);

  useEffect(() => {
    const hosts = ["wss://stream.binance.com:9443", "wss://data-stream.binance.vision"];
    let ws: WebSocket | null = null;
    let attempt = 0;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;

    const connect = () => {
      ws = new WebSocket(`${hosts[attempt % hosts.length]}/ws/!miniTicker@arr`);
      ws.onopen = () => setConnection("live");
      ws.onmessage = (event) => {
        const tickers = JSON.parse(event.data) as { s: string; c: string; o: string }[];
        const updates: Record<string, LivePrice> = {};
        for (const ticker of tickers) {
          if (!ticker.s.endsWith("USDT")) continue;
          const symbol = ticker.s.slice(0, -4);
          const matchingCoins = coinBySymbolRef.current.get(symbol);
          if (!matchingCoins) continue;
          const price = Number(ticker.c);
          const open = Number(ticker.o);
          const change24h = open ? ((price - open) / open) * 100 : 0;
          for (const coin of matchingCoins) updates[coin.id] = { price, change24h };
        }
        if (Object.keys(updates).length) setLive((previous) => ({ ...previous, ...updates }));
      };
      ws.onclose = () => {
        setConnection("offline");
        if (stopped) return;
        attempt++;
        timer = setTimeout(connect, 3000);
      };
      ws.onerror = () => ws?.close();
    };

    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      ws?.close();
    };
  }, []);

  const source = useMemo(() => {
    if (filter === "watchlist") {
      const visibleIds = new Set(searchedCoins.map((coin) => coin.id));
      const savedOutsideResults = search
        ? watchlistCoins.filter((coin) => (
          coin.name.toLowerCase().includes(search) || coin.symbol.toLowerCase().includes(search)
        ))
        : watchlistCoins;
      return [...searchedCoins, ...savedOutsideResults.filter((coin) => !visibleIds.has(coin.id))]
        .filter((coin) => watchlist.has(coin.id));
    }
    if (filter === "gainers") return searchedCoins.filter((coin) => (live[coin.id]?.change24h ?? coin.price_change_percentage_24h ?? 0) > 0);
    if (filter === "losers") return searchedCoins.filter((coin) => (live[coin.id]?.change24h ?? coin.price_change_percentage_24h ?? 0) < 0);
    return searchedCoins;
  }, [filter, live, search, searchedCoins, watchlist, watchlistCoins]);

  const sortedCoins = useMemo(() => {
    return [...source].sort((a, b) => {
      const left = marketValue(a, sort.key, live, watchlist);
      const right = marketValue(b, sort.key, live, watchlist);
      if (left === null || left === undefined) return right === null || right === undefined ? 0 : 1;
      if (right === null || right === undefined) return -1;
      const order = typeof left === "string" && typeof right === "string"
        ? left.localeCompare(right)
        : Number(left) - Number(right);
      return sort.direction === "asc" ? order : -order;
    });
  }, [live, sort, source, watchlist]);

  const pageCount = Math.max(1, Math.ceil(sortedCoins.length / 100));
  const visiblePage = Math.min(page, pageCount - 1);
  const visibleCoins = sortedCoins.slice(visiblePage * 100, (visiblePage + 1) * 100);
  const searchPending = !!search && localMatches.length === 0 && (!searchState || searchState.status === "loading");

  const toggleWatchlist = useCallback((coin: MarketCoin) => {
    const next = new Map(watchlistCoins.map((item) => [item.id, item]));
    if (next.has(coin.id)) next.delete(coin.id);
    else next.set(coin.id, coin);
    try {
      saveWatchlist([...next.values()]);
      setWatchlistSaveError("");
    } catch {
      setWatchlistSaveError("Could not save your watchlist. Check your browser storage settings.");
    }
  }, [watchlistCoins]);

  function changeSort(key: SortKey) {
    setPage(0);
    setSort((current) => ({
      key,
      direction: current.key === key ? (current.direction === "asc" ? "desc" : "asc") : key === "name" ? "asc" : "desc",
    }));
  }

  function toggleFilter(next: Filter) {
    setFilter(next);
    setPage(0);
  }

  function renderCoinRow(coin: MarketCoin) {
    const liveCoin = live[coin.id];
    const price = liveCoin?.price ?? coin.current_price;
    const change24h = liveCoin?.change24h ?? coin.price_change_percentage_24h;
    const starred = watchlist.has(coin.id);
    return (
      <tr key={coin.id}>
        <td>
          <button type="button" className={`market-star${starred ? " is-starred" : ""}`} aria-label={`${starred ? "Remove" : "Add"} ${coin.name} ${starred ? "from" : "to"} watchlist`} aria-pressed={starred} onClick={() => toggleWatchlist(coin)}>
            {starred ? "★" : "☆"}
          </button>
        </td>
        <td className="muted mono">{coin.market_cap_rank ?? "—"}</td>
        <td><MarketName coin={coin} /></td>
        <td><MarketPrice price={price} /></td>
        <td><Change value={change24h} live={!!liveCoin} /></td>
        <td><Change value={coin.price_change_percentage_7d_in_currency} /></td>
        <td className="mono muted">{coin.market_cap === null ? "—" : formatUsd(coin.market_cap)}</td>
        <td className="mono muted">{coin.total_volume === null ? "—" : formatUsd(coin.total_volume)}</td>
        <td><Sparkline coin={coin} /></td>
      </tr>
    );
  }

  return (
    <section className="markets-experience" aria-label="Cryptocurrency markets">
      <div className="markets-controls">
        <label className="sr-only" htmlFor="market-search">Search coins by name or symbol</label>
        <input
          id="market-search"
          className="input markets-search"
          placeholder="Search any coin by name or symbol"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(0);
          }}
        />
        <span className={`pill markets-connection${connection === "live" ? " is-live" : ""}`}>
          {connection === "live" ? "● Binance live" : "○ Connecting to Binance"}
        </span>
      </div>

      <div className="markets-toolbar">
        <div className="markets-filters" role="group" aria-label="Filter markets">
          {(["all", "gainers", "losers", "watchlist"] as const).map((item) => (
            <button key={item} type="button" className={`btn market-filter${filter === item ? " is-active" : ""}`} aria-pressed={filter === item} onClick={() => toggleFilter(item)}>
              {item === "all" ? "All" : item === "gainers" ? "Gainers" : item === "losers" ? "Losers" : "Watchlist"}
            </button>
          ))}
        </div>
        <span className="muted markets-count">{sortedCoins.length.toLocaleString("en-US")} coins</span>
      </div>

      {(marketError || watchlistError || watchlistSaveError || (searchState?.status === "error" && searchState.message)) && (
        <div className="card markets-error" role="status">
          <span>
            {marketError instanceof Error ? marketError.message : null}
            {watchlistError ? "Watchlist storage is unavailable or contains invalid data." : null}
            {watchlistSaveError || null}
            {searchState?.status === "error" ? searchState.message : null}
          </span>
          {marketError && <button className="btn" onClick={() => void refetch()}>Try again</button>}
        </div>
      )}

      <div className="markets-table-wrap">
        <table className="table markets-table">
          <thead>
            <tr>
              <th><SortHeader label="★" sortKey="watchlist" sort={sort} onSort={changeSort} /></th>
              <th><SortHeader label="#" sortKey="rank" sort={sort} onSort={changeSort} /></th>
              <th><SortHeader label="Coin" sortKey="name" sort={sort} onSort={changeSort} /></th>
              <th><SortHeader label="Price" sortKey="price" sort={sort} onSort={changeSort} /></th>
              <th><SortHeader label="24h" sortKey="change24" sort={sort} onSort={changeSort} /></th>
              <th><SortHeader label="7d" sortKey="change7" sort={sort} onSort={changeSort} /></th>
              <th><SortHeader label="Market cap" sortKey="marketCap" sort={sort} onSort={changeSort} /></th>
              <th><SortHeader label="24h volume" sortKey="volume" sort={sort} onSort={changeSort} /></th>
              <th><SortHeader label="7-day trend" sortKey="sparkline" sort={sort} onSort={changeSort} /></th>
            </tr>
          </thead>
          <tbody>
            {isPending && Array.from({ length: 10 }, (_, index) => (
              <tr className="market-skeleton-row" key={`skeleton-${index}`}>
                <td colSpan={9}><span /></td>
              </tr>
            ))}
            {!isPending && visibleCoins.map(renderCoinRow)}
            {!isPending && !visibleCoins.length && !searchPending && !marketError && (
              <tr><td className="markets-empty" colSpan={9}>No coins match this search or filter.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="markets-mobile-list">
        {isPending && Array.from({ length: 8 }, (_, index) => <div className="market-mobile-skeleton" key={`mobile-skeleton-${index}`} />)}
        {!isPending && visibleCoins.map((coin) => {
          const liveCoin = live[coin.id];
          const price = liveCoin?.price ?? coin.current_price;
          const change24h = liveCoin?.change24h ?? coin.price_change_percentage_24h;
          const starred = watchlist.has(coin.id);
          return (
            <article className="market-mobile-card" key={coin.id}>
              <div className="market-mobile-top">
                <MarketName coin={coin} />
                <button type="button" className={`market-star${starred ? " is-starred" : ""}`} aria-label={`${starred ? "Remove" : "Add"} ${coin.name} ${starred ? "from" : "to"} watchlist`} aria-pressed={starred} onClick={() => toggleWatchlist(coin)}>
                  {starred ? "★" : "☆"}
                </button>
              </div>
              <div className="market-mobile-stats">
                <MarketPrice price={price} />
                <Change value={change24h} live={!!liveCoin} />
              </div>
              <Sparkline coin={coin} />
            </article>
          );
        })}
        {!isPending && !visibleCoins.length && !searchPending && !marketError && (
          <p className="muted markets-empty">No coins match this search or filter.</p>
        )}
      </div>

      {searchPending && <p className="muted markets-search-status">Searching CoinGecko beyond the top 500…</p>}
      {pageCount > 1 && (
        <nav className="markets-pagination" aria-label="Market pages">
          <button className="btn market-page-button" disabled={visiblePage === 0} onClick={() => setPage((current) => Math.max(current - 1, 0))}>Previous</button>
          {Array.from({ length: pageCount }, (_, index) => (
            <button key={index} className={`btn market-page-button${index === visiblePage ? " is-active" : ""}`} aria-current={index === visiblePage ? "page" : undefined} onClick={() => setPage(index)}>
              {index + 1}
            </button>
          ))}
          <button className="btn market-page-button" disabled={visiblePage >= pageCount - 1} onClick={() => setPage((current) => Math.min(current + 1, pageCount - 1))}>Next</button>
        </nav>
      )}
      <p className="muted markets-footnote">
        Showing {Math.min(visibleCoins.length, 100)} of {sortedCoins.length.toLocaleString("en-US")} coins. Market data refreshes every minute; Binance USDT pairs stream live.
      </p>
    </section>
  );
}
