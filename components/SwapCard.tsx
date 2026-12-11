"use client";
import { useEffect, useState } from "react";
import { useAccount, useBalance, useConnect, useGasPrice, useSwitchChain } from "wagmi";
import { formatUnits } from "viem";
import { config } from "@/lib/wagmi";
import { TOKENS } from "@/lib/tokens";
import { usePrices } from "@/lib/prices";

const FEE = 0.003;
const SLIPPAGE = 0.005;
const GAS_UNITS = BigInt(150000);

function fmt(n: number): string {
  if (!Number.isFinite(n)) return "0";
  if (n >= 1000) return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (n >= 1) return n.toLocaleString("en-US", { maximumFractionDigits: 4 });
  return String(Number(n.toPrecision(4)));
}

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

  const [from, setFrom] = useState("ETH");
  const [to, setTo] = useState("USDC");
  const [amount, setAmount] = useState("");
  const [flips, setFlips] = useState(0);
  const [phase, setPhase] = useState<"form" | "review" | "running" | "done">("form");
  const [step, setStep] = useState(0);

  const amt = parseFloat(amount) || 0;
  const pIn = prices[from];
  const pOut = prices[to];
  const out = pIn && pOut ? ((amt * pIn) / pOut) * (1 - FEE) : 0;
  const minOut = out * (1 - SLIPPAGE);
  const ethBal = balance ? Number(formatUnits(balance.value, balance.decimals)) : null;
  const insufficient = from === "ETH" && ethBal !== null && amt > ethBal;
  const feeEth = gasPrice ? Number(formatUnits(gasPrice * GAS_UNITS, 18)) : null;
  const needsApproval = from !== "ETH";
  const steps = needsApproval ? [`Approve ${from}`, "Swap"] : ["Swap"];

  useEffect(() => {
    if (phase !== "running") return;
    if (step >= steps.length) {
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
  function pickFrom(sym: string) {
    if (sym === to) setTo(from);
    setFrom(sym);
  }
  function pickTo(sym: string) {
    if (sym === from) setFrom(to);
    setTo(sym);
  }
  function flip() {
    setFrom(to);
    setTo(from);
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
  const select: React.CSSProperties = { height: 44, minWidth: 110, background: "var(--surface)" };

  const summary = `You pay ${fmt(amt)} ${from} and get about ${fmt(out)} ${to}. You will get at least ${fmt(minOut)} ${to}, even if the price moves ${SLIPPAGE * 100}%.`;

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
            <select aria-label="Token to pay with" className="btn" style={select} value={from} onChange={(e) => pickFrom(e.target.value)}>
              {TOKENS.map((t) => <option key={t.symbol} value={t.symbol}>{t.symbol}</option>)}
            </select>
          </div>
          <div className="muted mono" style={{ fontSize: 13, marginTop: 8, display: "flex", justifyContent: "space-between" }}>
            <span>{pIn ? `≈ $${fmt(amt * pIn)}` : "—"}</span>
            {from === "ETH" && ethBal !== null && (
              <button
                className="muted"
                style={{ background: "none", border: 0, cursor: "pointer", font: "inherit" }}
                onClick={() => onAmount(String(Math.max(ethBal - (feeEth ?? 0) * 2, 0)))}
              >
                Balance: {fmt(ethBal)} · Max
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
            <div className="mono" style={{ flex: 1, minWidth: 0, fontSize: 28, color: amt > 0 ? "var(--text)" : "var(--muted)", overflow: "hidden", textOverflow: "ellipsis" }}>
              {amt > 0 ? fmt(out) : "0"}
            </div>
            <select aria-label="Token to receive" className="btn" style={select} value={to} onChange={(e) => pickTo(e.target.value)}>
              {TOKENS.map((t) => <option key={t.symbol} value={t.symbol}>{t.symbol}</option>)}
            </select>
          </div>
          <div className="muted mono" style={{ fontSize: 13, marginTop: 8 }}>{pOut ? `≈ $${fmt(out * pOut)}` : "—"}</div>
        </div>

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
                  <Row label="Rate" value={`1 ${from} ≈ ${fmt(pIn / pOut)} ${to}`} />
                  <Row label="Service fee (0.3%)" value={`${fmt(amt * FEE)} ${from}`} />
                  <Row label="Network fee" value={feeEth !== null ? `≈ ${fmt(feeEth)} ETH` : "—"} />
                  <Row label="Minimum received" value={`${fmt(minOut)} ${to}`} />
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
                <p style={{ margin: 0, textAlign: "center", lineHeight: 1.6 }}>You swapped {fmt(amt)} {from} for about {fmt(out)} {to}.</p>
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
