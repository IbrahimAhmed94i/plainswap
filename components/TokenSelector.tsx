"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatToken } from "@/lib/format";

export type SelectableToken = {
  key: string;
  symbol: string;
  name: string;
  color: string;
  image?: string;
  availableOnTestnet: boolean;
};

type Props = {
  value: SelectableToken;
  tokens: SelectableToken[];
  isConnected: boolean;
  isLoadingTokens: boolean;
  balances: Partial<Record<string, number | null>>;
  onChange: (key: string) => void;
};

function TokenLogo({ token }: { token: SelectableToken }) {
  const [failedImage, setFailedImage] = useState("");

  return (
    <span className="token-logo" style={{ background: token.color }} aria-hidden="true">
      <span>{token.symbol.charAt(0).toUpperCase()}</span>
      {token.image && failedImage !== token.image && (
        <Image
          src={token.image}
          alt=""
          width={36}
          height={36}
          onError={() => setFailedImage(token.image ?? "")}
        />
      )}
    </span>
  );
}

export default function TokenSelector({ value, tokens, isConnected, isLoadingTokens, balances, onChange }: Props) {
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
  const availableTokens = filteredTokens.filter((token) => token.availableOnTestnet);
  const viewOnlyTokens = filteredTokens.filter((token) => !token.availableOnTestnet);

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

  function renderToken(token: SelectableToken) {
    const balance = balances[token.symbol];
    return (
      <button
        type="button"
        className={`token-row${token.availableOnTestnet ? "" : " is-view-only"}`}
        key={token.key}
        onClick={() => {
          onChange(token.key);
          close();
        }}
      >
        <TokenLogo token={token} />
        <span className="token-row-name">
          <span>{token.name}</span>
          <span className="muted">{token.symbol}</span>
          {!token.availableOnTestnet && <span className="token-mainnet-label">Mainnet only</span>}
        </span>
        {isConnected && (
          <span className="token-row-balance mono">
            {balance == null ? "—" : formatToken(balance)}
          </span>
        )}
      </button>
    );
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
            <div className="token-list">
              {availableTokens.length > 0 && (
                <section className="token-section" aria-label="Available on testnet">
                  <h3>Available on testnet</h3>
                  {availableTokens.map(renderToken)}
                </section>
              )}
              {viewOnlyTokens.length > 0 && (
                <section className="token-section" aria-label="View only">
                  <h3>View only</h3>
                  {viewOnlyTokens.map(renderToken)}
                </section>
              )}
              {isLoadingTokens && <p className="muted token-empty">Loading market assets…</p>}
              {!isLoadingTokens && filteredTokens.length === 0 && <p className="muted token-empty">No matching tokens.</p>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
