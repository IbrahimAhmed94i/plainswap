"use client";
import { useEffect, useMemo, useState } from "react";
import { useAccount, useBalance, useConnect, useGasPrice, usePublicClient, useSwitchChain } from "wagmi";
import { formatUnits, parseUnits } from "viem";
import { config } from "@/lib/wagmi";
import { TOKENS } from "@/lib/tokens";
import { usePrices } from "@/lib/prices";
import { formatToken, formatUsd } from "@/lib/format";
import TokenSelector, { type SelectableToken } from "@/components/TokenSelector";
import { useMarkets } from "@/lib/markets";

const FEE = 0.003;
const SLIPPAGE = 0.005;
const GAS_UNITS = BigInt(150000);
const BASE_SEPOLIA_ID = 84532;
const WETH_ADDRESS = "0x4200000000000000000000000000000000000006";
const USDC_ADDRESS = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";
const QUOTER_V2_ADDRESS = "0xC5290058841028F1614F3A6F0F5816cAd0df5E27";
const POOL_FEE = 3000;

const QUOTER_V2_ABI = [
  {
    type: "function",
    name: "quoteExactInputSingle",
    stateMutability: "nonpayable",
    inputs: [
      {
        name: "params",
        type: "tuple",
        components: [
          { name: "tokenIn", type: "address" },
          { name: "tokenOut", type: "address" },
          { name: "amountIn", type: "uint256" },
          { name: "fee", type: "uint24" },
          { name: "sqrtPriceLimitX96", type: "uint160" },
        ],
      },
    ],
    outputs: [
      { name: "amountOut", type: "uint256" },
      { name: "sqrtPriceX96After", type: "uint160" },
      { name: "initializedTicksCrossed", type: "uint32" },
      { name: "gasEstimate", type: "uint256" },
    ],
  },
] as const;

type OnChainQuote =
  | { key: string; status: "ready"; amountOut: bigint }
  | { key: string; status: "error"; message: string }
  | { key: string; status: "loading" };

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 16, fontSize: 14 }}>
      <span className="muted">{label}</span>
      <span className="mono" style={{ textAlign: "right" }}>{value}</span>
    </div>
  );
}

export default function SwapCard() {
  const { address, chain, isConnected } = useAccount();
  const { connect, connectors, isPending } = useConnect();
  const { switchChain } = useSwitchChain();
  const { data: balance } = useBalance({ address, query: { enabled: !!address && !!chain } });
  const { data: gasPrice } = useGasPrice({ query: { enabled: !!chain } });
  const { prices, status, retry } = usePrices();
  const { data: marketCoins = [], isPending: marketCoinsLoading } = useMarkets();
  const publicClient = usePublicClient({ chainId: BASE_SEPOLIA_ID });

  const [fromKey, setFromKey] = useState("ETH");
  const [toKey, setToKey] = useState("USDC");
  const [amount, setAmount] = useState("");
  const [flips, setFlips] = useState(0);
  const [phase, setPhase] = useState<"form" | "review" | "running" | "done">("form");
  const [step, setStep] = useState(0);
  const [quoteRetry, setQuoteRetry] = useState(0);
  const [onChainQuote, setOnChainQuote] = useState<OnChainQuote | null>(null);

  const selectorTokens = useMemo(() => {
    const firstCoinBySymbol = new Map<string, (typeof marketCoins)[number]>();
    for (const coin of marketCoins) {
      const symbol = coin.symbol.toUpperCase();
      if (!firstCoinBySymbol.has(symbol)) firstCoinBySymbol.set(symbol, coin);
    }

    const availableTokens: SelectableToken[] = TOKENS.map((token) => {
      const marketCoin = firstCoinBySymbol.get(token.symbol);
      return {
        key: token.symbol,
        symbol: token.symbol,
        name: marketCoin?.name ?? token.name,
        color: token.color,
        image: marketCoin?.image,
        availableOnTestnet: true,
      };
    });
    const primaryCoinIds = new Set([...firstCoinBySymbol.values()].map((coin) => coin.id));
    const viewOnlyTokens: SelectableToken[] = marketCoins
      .filter((coin) => {
        const available = TOKENS.some((token) => token.symbol === coin.symbol.toUpperCase());
        return !available || !primaryCoinIds.has(coin.id);
      })
      .map((coin) => ({
        key: coin.id,
        symbol: coin.symbol.toUpperCase(),
        name: coin.name,
        color: "#59616C",
        image: coin.image,
        availableOnTestnet: false,
      }));

    return [...availableTokens, ...viewOnlyTokens];
  }, [marketCoins]);
  const selectedFrom = selectorTokens.find((token) => token.key === fromKey) ?? selectorTokens[0];
  const selectedTo = selectorTokens.find((token) => token.key === toKey) ?? selectorTokens[1];
  const from = selectedFrom.symbol;
  const to = selectedTo.symbol;
  const unsupportedToken = !selectedFrom.availableOnTestnet || !selectedTo.availableOnTestnet;

  const amt = parseFloat(amount) || 0;
  const isEthUsdcPair = (from === "ETH" && to === "USDC") || (from === "USDC" && to === "ETH");
  const quoteAmountKey = `${chain?.id ?? "no-chain"}:${from}:${to}:${amount}:${quoteRetry}`;

  useEffect(() => {
    if (
      !chain ||
      chain.id !== BASE_SEPOLIA_ID ||
      !publicClient ||
      !isEthUsdcPair ||
      !amount ||
      !Number.isFinite(amt) ||
      amt <= 0
    ) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      setOnChainQuote({ key: quoteAmountKey, status: "loading" });
      try {
        const tokenIn = from === "ETH" ? WETH_ADDRESS : USDC_ADDRESS;
        const tokenOut = to === "ETH" ? WETH_ADDRESS : USDC_ADDRESS;
        const tokenInDecimals = from === "ETH" ? 18 : 6;
        const amountIn = parseUnits(amount, tokenInDecimals);
        const quote = await publicClient.readContract({
          address: QUOTER_V2_ADDRESS,
          abi: QUOTER_V2_ABI,
          functionName: "quoteExactInputSingle",
          args: [{
            tokenIn,
            tokenOut,
            amountIn,
            fee: POOL_FEE,
            sqrtPriceLimitX96: BigInt(0),
          }],
        });
        if (cancelled) return;
        setOnChainQuote({ key: quoteAmountKey, status: "ready", amountOut: quote[0] });
      } catch (error) {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : "The on-chain quote is unavailable.";
        setOnChainQuote({ key: quoteAmountKey, status: "error", message });
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [amount, amt, chain, from, isEthUsdcPair, publicClient, quoteAmountKey, to]);

  const pIn = selectedFrom.availableOnTestnet ? prices[from] : 0;
  const pOut = selectedTo.availableOnTestnet ? prices[to] : 0;
  const out = !unsupportedToken && pIn && pOut ? ((amt * pIn) / pOut) * (1 - FEE) : 0;
  const minOut = out * (1 - SLIPPAGE);
  const matchingOnChainQuote = onChainQuote?.key === quoteAmountKey ? onChainQuote : null;
  const actualOutDecimals = to === "ETH" ? 18 : 6;
  const actualOut = matchingOnChainQuote?.status === "ready"
    ? Number(formatUnits(matchingOnChainQuote.amountOut, actualOutDecimals))
    : null;
  const actualSwapPrice = actualOut !== null && amt > 0
    ? actualOut / amt
    : null;
  const marketPrice = pIn && pOut ? pIn / pOut : null;
  const ethBal = balance ? Number(formatUnits(balance.value, balance.decimals)) : null;
  const insufficient = fromKey === "ETH" && ethBal !== null && amt > ethBal;
  const feeEth = gasPrice ? Number(formatUnits(gasPrice * GAS_UNITS, 18)) : null;
  const needsApproval = fromKey !== "ETH";
  const steps = needsApproval ? [`Approve ${from}`, "Swap"] : ["Swap"];

  useEffect(() => {
    if (phase !== "running") return;
    if (step >= steps.length) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Complete the simulated sequence as soon as its last step is reached.
      setPhase("done");
      return;
    }
    const t = setTimeout(() => setStep((s) => s + 1), 1600);
    return () => clearTimeout(t);
  }, [phase, step, steps.length]);

  function onAmount(v: string) {
    const clean = v.replace(",", ".");
    if (/^\d*\.?\d{0,8}$/.test(clean)) setAmount(clean);
  }
  function pickFrom(key: string) {
    if (key === toKey) setToKey(fromKey);
    setFromKey(key);
  }
  function pickTo(key: string) {
    if (key === fromKey) setFromKey(toKey);
    setToKey(key);
  }
  function flip() {
    setFromKey(toKey);
    setToKey(fromKey);
    setFlips((n) => n + 1);
  }
  function handleConnect() {
    if (!("ethereum" in window)) {
      window.open("https://metamask.io/download/", "_blank", "noopener");
      return;
    }
    connect({ connector: connectors[0] });
  }
  function reset() {
    setPhase("form");
    setStep(0);
    setAmount("");
  }

  let label = "Review swap";
  let disabled = false;
  let action: () => void = () => setPhase("review");
  if (!isConnected) {
    label = isPending ? "Check your wallet…" : "Connect wallet";
    disabled = isPending;
    action = handleConnect;
  } else if (!chain) {
    label = "Wrong network · Switch";
    action = () => switchChain({ chainId: config.chains[0].id });
  } else if (unsupportedToken) {
    label = "Mainnet only · View only";
    disabled = true;
  } else if (status === "error") {
    label = "Prices unavailable";
    disabled = true;
  } else if (status === "loading") {
    label = "Loading prices…";
    disabled = true;
  } else if (amt <= 0) {
    label = "Enter an amount";
    disabled = true;
  } else if (insufficient) {
    label = "Not enough ETH";
    disabled = true;
  }

  const box: React.CSSProperties = { background: "var(--raised)", border: "1px solid var(--border)", borderRadius: 16, padding: 16 };
  const tokenBalances = { ETH: ethBal };

  const summary = `You pay ${formatToken(amt)} ${from} and get about ${formatToken(out)} ${to}. You will get at least ${formatToken(minOut)} ${to}, even if the price moves ${SLIPPAGE * 100}%.`;

  return (
    <div style={{ maxWidth: 480, margin: "0 auto", display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <h1 className="display" style={{ fontSize: 28, margin: 0 }}>Swap</h1>
        <span className="pill" style={{ color: "var(--warn)", borderColor: "var(--warn)" }}>Testnet · no real funds</span>
      </div>

      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 8, padding: 16 }}>
        <div style={box}>
          <div className="muted" style={{ fontSize: 13, marginBottom: 8 }}>You pay</div>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <input
              className="mono"
              aria-label="Amount to pay"
              inputMode="decimal"
              placeholder="0"
              value={amount}
              onChange={(e) => onAmount(e.target.value)}
              style={{ flex: 1, minWidth: 0, background: "transparent", border: 0, outline: "none", color: "var(--text)", fontSize: 28 }}
            />
            <TokenSelector value={selectedFrom} tokens={selectorTokens} isConnected={isConnected} isLoadingTokens={marketCoinsLoading} balances={tokenBalances} onChange={pickFrom} />
          </div>
          <div className="muted mono" style={{ fontSize: 13, marginTop: 8, display: "flex", justifyContent: "space-between" }}>
            <span>{!unsupportedToken && pIn ? `≈ ${formatUsd(amt * pIn)}` : "—"}</span>
            {fromKey === "ETH" && ethBal !== null && (
              <button
                className="muted"
                style={{ background: "none", border: 0, cursor: "pointer", font: "inherit" }}
                onClick={() => onAmount(String(Math.max(ethBal - (feeEth ?? 0) * 2, 0)))}
              >
                Balance: {formatToken(ethBal)} · Max
              </button>
            )}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "center", margin: "-22px 0", position: "relative", zIndex: 1 }}>
          <button
            className="btn"
            aria-label="Flip tokens"
            onClick={flip}
            style={{ width: 44, height: 44, padding: 0, background: "var(--surface)", borderRadius: 14, transition: "transform .25s ease", transform: `rotate(${flips * 180}deg)` }}
          >
            ↓
          </button>
        </div>

        <div style={box}>
          <div className="muted" style={{ fontSize: 13, marginBottom: 8 }}>You get (estimated)</div>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            {unsupportedToken ? (
              <p className="token-unavailable-note">This coin is mainnet-only, so it has no testnet quote.</p>
            ) : (
              <div className="mono" style={{ flex: 1, minWidth: 0, fontSize: 28, color: amt > 0 ? "var(--text)" : "var(--muted)", overflow: "hidden", textOverflow: "ellipsis" }}>
                {amt > 0 ? formatToken(out) : "0"}
              </div>
            )}
            <TokenSelector value={selectedTo} tokens={selectorTokens} isConnected={isConnected} isLoadingTokens={marketCoinsLoading} balances={tokenBalances} onChange={pickTo} />
          </div>
          <div className="muted mono" style={{ fontSize: 13, marginTop: 8 }}>{!unsupportedToken && pOut ? `≈ ${formatUsd(out * pOut)}` : "—"}</div>
        </div>

        {isEthUsdcPair && chain?.id === BASE_SEPOLIA_ID && (
          <div style={{ ...box, display: "flex", flexDirection: "column", gap: 10 }}>
            <Row
              label="Market Price"
              value={marketPrice !== null
                ? `1 ${from} ≈ ${formatToken(marketPrice)} ${to}`
                : "Loading market price…"}
            />
            <Row
              label="Actual Swap Price"
              value={actualSwapPrice !== null
                ? `1 ${from} ≈ ${formatToken(actualSwapPrice)} ${to}`
                : matchingOnChainQuote?.status === "error"
                  ? "Unavailable"
                  : amt > 0
                    ? "Loading on-chain quote…"
                    : "Enter an amount"}
            />
            {matchingOnChainQuote?.status === "error" && (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <span style={{ color: "var(--down)", fontSize: 13 }}>
                  Could not fetch the on-chain quote.
                </span>
                <button
                  type="button"
                  className="btn"
                  style={{ height: 36, flex: "none" }}
                  onClick={() => setQuoteRetry((value) => value + 1)}
                >
                  Try quote again
                </button>
              </div>
            )}
          </div>
        )}

        {status === "error" && (
          <div style={{ ...box, borderColor: "var(--down)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <span style={{ color: "var(--down)", fontSize: 14 }}>Could not load prices.</span>
            <button className="btn" style={{ height: 36 }} onClick={retry}>Try again</button>
          </div>
        )}

        <button className="btn btn-primary" style={{ height: 56, width: "100%", marginTop: 8, fontSize: 17 }} disabled={disabled} onClick={action}>
          {label}
        </button>
      </div>

      {amt > 0 && !insufficient && status === "ready" && (
        <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>{summary}</p>
      )}

      {phase !== "form" && (
        <div role="dialog" aria-modal="true" aria-label="Swap review" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.65)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 50 }}>
          <div className="card" style={{ width: "100%", maxWidth: 440, display: "flex", flexDirection: "column", gap: 16 }}>
            {phase === "review" && (
              <>
                <h2 className="display" style={{ margin: 0, fontSize: 22 }}>Review swap</h2>
                <p style={{ margin: 0, lineHeight: 1.6 }}>{summary}</p>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <Row label="Rate" value={`1 ${from} ≈ ${formatToken(pIn / pOut)} ${to}`} />
                  {isEthUsdcPair && (
                    <>
                      <Row
                        label="Market Price"
                        value={marketPrice !== null
                          ? `1 ${from} ≈ ${formatToken(marketPrice)} ${to}`
                          : "Unavailable"}
                      />
                      <Row
                        label="Actual Swap Price"
                        value={actualSwapPrice !== null
                          ? `1 ${from} ≈ ${formatToken(actualSwapPrice)} ${to}`
                          : "Unavailable"}
                      />
                    </>
                  )}
                  <Row label="Service fee (0.3%)" value={`${formatToken(amt * FEE)} ${from}`} />
                  <Row label="Network fee" value={feeEth !== null ? `≈ ${formatToken(feeEth)} ETH` : "—"} />
                  <Row label="Minimum received" value={`${formatToken(minOut)} ${to}`} />
                </div>
                <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                  This is a simulation. Real on-chain swaps arrive in Step 5. Nothing is sent from your wallet.
                </p>
                <div style={{ display: "flex", gap: 12 }}>
                  <button className="btn" style={{ flex: 1 }} onClick={() => setPhase("form")}>Cancel</button>
                  <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => { setStep(0); setPhase("running"); }}>Confirm</button>
                </div>
              </>
            )}

            {phase === "running" && (
              <>
                <h2 className="display" style={{ margin: 0, fontSize: 22 }}>Swapping…</h2>
                <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 12 }}>
                  {steps.map((s, i) => (
                    <li key={s} style={{ display: "flex", alignItems: "center", gap: 12, color: i > step ? "var(--muted)" : "var(--text)" }}>
                      <span style={{ width: 24, height: 24, borderRadius: "50%", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 13, background: i < step ? "var(--up)" : "transparent", border: i < step ? "0" : `1px solid ${i === step ? "var(--accent)" : "var(--border)"}`, color: i < step ? "var(--bg)" : "var(--text)" }}>
                        {i < step ? "✓" : i + 1}
                      </span>
                      {s}{i === step ? "…" : ""}
                    </li>
                  ))}
                </ol>
                <p className="muted" style={{ margin: 0, fontSize: 13 }}>Simulation only.</p>
              </>
            )}

            {phase === "done" && (
              <>
                <div style={{ width: 56, height: 56, borderRadius: "50%", background: "var(--up)", color: "var(--bg)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 28, alignSelf: "center" }}>✓</div>
                <h2 className="display" style={{ margin: 0, fontSize: 22, textAlign: "center" }}>Swap complete</h2>
                <p style={{ margin: 0, textAlign: "center", lineHeight: 1.6 }}>You swapped {formatToken(amt)} {from} for about {formatToken(out)} {to}.</p>
                <p className="muted" style={{ margin: 0, fontSize: 13, textAlign: "center" }}>Simulation. No transaction was sent.</p>
                <button className="btn btn-primary" onClick={reset}>Swap again</button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
