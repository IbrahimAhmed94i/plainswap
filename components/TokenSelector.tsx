"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatToken } from "@/lib/format";
import type { Token } from "@/lib/tokens";

type Props = {
  value: Token;
  tokens: Token[];
  isConnected: boolean;
  balances: Partial<Record<string, number | null>>;
  onChange: (symbol: string) => void;
};

function TokenLogo({ token }: { token: Token }) {
  return (
    <span className="token-logo" style={{ background: token.color }} aria-hidden="true">
      {token.symbol.charAt(0)}
    </span>
  );
}

export default function TokenSelector({ value, tokens, isConnected, balances, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const buttonRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const filteredTokens = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return tokens;
    return tokens.filter((token) =>
      token.symbol.toLowerCase().includes(search) || token.name.toLowerCase().includes(search),
    );
  }, [query, tokens]);

  useEffect(() => {
    if (!open) return;

    const trigger = buttonRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    searchRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      trigger?.focus();
    };
  }, [open]);

  function close() {
    setOpen(false);
    setQuery("");
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="btn token-selector-button"
        aria-label={`Select token, currently ${value.name}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <TokenLogo token={value} />
        <span>{value.symbol}</span>
        <span className="muted" aria-hidden="true">⌄</span>
      </button>

      {open && (
        <div
          className="token-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Select a token"
          onClick={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <div className="card token-dialog">
            <div className="token-dialog-header">
              <h2 className="display">Select a token</h2>
              <button type="button" className="btn token-close" aria-label="Close token selector" onClick={close}>×</button>
            </div>
            <label className="sr-only" htmlFor="token-search">Search tokens</label>
            <input
              ref={searchRef}
              id="token-search"
              className="input token-search"
              type="search"
              placeholder="Search by name or symbol"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <div className="token-list" aria-label="Tokens">
              {filteredTokens.map((token) => (
                <button
                  type="button"
                  className="token-row"
                  key={token.symbol}
                  onClick={() => {
                    onChange(token.symbol);
                    close();
                  }}
                >
                  <TokenLogo token={token} />
                  <span className="token-row-name">
                    <span>{token.name}</span>
                    <span className="muted">{token.symbol}</span>
                  </span>
                  {isConnected && (
                    <span className="token-row-balance mono">
                      {balances[token.symbol] == null
                        ? "—"
                        : formatToken(balances[token.symbol] ?? 0)}
                    </span>
                  )}
                </button>
              ))}
              {filteredTokens.length === 0 && <p className="muted token-empty">No matching tokens.</p>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
