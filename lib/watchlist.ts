"use client";

import { useSyncExternalStore } from "react";
import type { MarketCoin } from "@/lib/marketTypes";

const STORAGE_KEY = "plainswap:markets:watchlist";
const STORAGE_ERROR = "__watchlist_storage_error__";
const listeners = new Set<() => void>();

function isMarketCoin(value: unknown): value is MarketCoin {
  if (typeof value !== "object" || value === null) return false;
  const coin = value as Record<string, unknown>;
  const isNullableNumber = (field: unknown) => field === null || typeof field === "number";
  return typeof coin.id === "string"
    && typeof coin.name === "string"
    && typeof coin.symbol === "string"
    && typeof coin.image === "string"
    && isNullableNumber(coin.current_price)
    && isNullableNumber(coin.market_cap_rank)
    && isNullableNumber(coin.market_cap)
    && isNullableNumber(coin.total_volume)
    && isNullableNumber(coin.price_change_percentage_24h)
    && isNullableNumber(coin.price_change_percentage_7d_in_currency);
}

function getSnapshot(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? "[]";
  } catch {
    return STORAGE_ERROR;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useWatchlist() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => "[]");
  let coins: MarketCoin[] = [];
  let hasError = snapshot === STORAGE_ERROR;

  if (!hasError) {
    try {
      const parsed: unknown = JSON.parse(snapshot);
      if (Array.isArray(parsed) && parsed.every(isMarketCoin)) {
        coins = parsed;
      } else {
        hasError = true;
      }
    } catch {
      hasError = true;
    }
  }

  return { watchlist: new Set(coins.map((coin) => coin.id)), watchlistCoins: coins, hasError };
}

export function saveWatchlist(coins: MarketCoin[]) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(coins));
  for (const listener of listeners) listener();
}
