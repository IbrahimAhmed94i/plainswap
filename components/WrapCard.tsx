"use client";
import { useEffect, useState } from "react";
import { useAccount, useBalance, useReadContract, useSwitchChain, useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { formatUnits, parseAbi, parseEther } from "viem";
import { config } from "@/lib/wagmi";

const WETH: Record<number, `0x${string}`> = {
  11155111: "0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14",
  84532: "0x4200000000000000000000000000000000000006",
};

const ABI = parseAbi([
  "function deposit() payable",
  "function withdraw(uint256 wad)",
  "function balanceOf(address owner) view returns (uint256)",
]);

const fmt = (n: number) => (n >= 1 ? n.toLocaleString("en-US", { maximumFractionDigits: 4 }) : String(Number(n.toPrecision(4))));

export default function WrapCard() {
  const { address, chain, isConnected } = useAccount();
  const { switchChain } = useSwitchChain();
  const [mode, setMode] = useState<"wrap" | "unwrap">("wrap");
  const [amount, setAmount] = useState("");

  const weth = chain ? WETH[chain.id] : undefined;
  const eth = useBalance({ address, query: { enabled: !!address && !!weth } });
  const wb = useReadContract({ address: weth, abi: ABI, functionName: "balanceOf", args: address ? [address] : undefined, query: { enabled: !!address && !!weth } });
  const { writeContract, data: hash, isPending, error, reset } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash });

  const ethBal = eth.data ? Number(formatUnits(eth.data.value, 18)) : null;
  const wethBal = wb.data !== undefined ? Number(formatUnits(wb.data, 18)) : null;
  const available = mode === "wrap" ? ethBal : wethBal;
  const amt = parseFloat(amount) || 0;
  const tooMuch = available !== null && amt > available;
  const confirming = !!hash && receipt.isLoading;
  const success = !!hash && receipt.isSuccess && receipt.data?.status === "success";
  const reverted = !!hash && receipt.isSuccess && receipt.data?.status === "reverted";
  const busy = isPending || confirming;
  const [from, to] = mode === "wrap" ? ["ETH", "WETH"] : ["WETH", "ETH"];

  useEffect(() => {
    if (success) {
      eth.refetch();
      wb.refetch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [success]);

  function onAmount(v: string) {
    const clean = v.replace(",", ".");
    if (/^\d*\.?\d{0,18}$/.test(clean)) {
      setAmount(clean);
      if (hash || error) reset();
    }
  }

  function changeMode(m: "wrap" | "unwrap") {
    setMode(m);
    setAmount("");
    reset();
  }

  function submit() {
    if (!weth) return;
    let value: bigint;
    try {
      value = parseEther(amount);
    } catch {
      return;
    }
    reset();
    if (mode === "wrap") writeContract({ address: weth, abi: ABI, functionName: "deposit", value });
    else writeContract({ address: weth, abi: ABI, functionName: "withdraw", args: [value] });
  }

  let label = `${mode === "wrap" ? "Wrap" : "Unwrap"} ${from}`;
  let disabled = false;
  let action: () => void = submit;
  if (!isConnected) {
    label = "Connect wallet in the top bar";
    disabled = true;
  } else if (!chain || !weth) {
    label = "Wrong network · Switch";
    action = () => switchChain({ chainId: config.chains[0].id });
  } else if (isPending) {
    label = "Confirm in your wallet…";
    disabled = true;
  } else if (confirming) {
    label = "Waiting for the network…";
    disabled = true;
  } else if (amt <= 0) {
    label = "Enter an amount";
    disabled = true;
  } else if (tooMuch) {
    label = `Not enough ${from}`;
    disabled = true;
  }

  const rejected = !!error && /reject|denied/i.test(error.message);
  const explorer = chain?.blockExplorers?.default.url;
  const box: React.CSSProperties = { background: "var(--raised)", border: "1px solid var(--border)", borderRadius: 16, padding: 16 };

  return (
    <div style={{ maxWidth: 480, margin: "48px auto 0", display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <h2 className="display" style={{ fontSize: 22, margin: 0 }}>Wrap ETH</h2>
        <span className="pill" style={{ color: "var(--up)", borderColor: "var(--up)" }}>Real transaction · testnet</span>
      </div>

      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12, padding: 16 }}>
        <div style={{ display: "flex", gap: 8 }}>
          {(["wrap", "unwrap"] as const).map((m) => (
            <button
              key={m}
              className="btn"
              aria-pressed={mode === m}
              onClick={() => changeMode(m)}
              style={{ flex: 1, height: 40, ...(mode === m ? { background: "var(--accent)", borderColor: "var(--accent)", color: "var(--bg)" } : {}) }}
            >
              {m === "wrap" ? "Wrap" : "Unwrap"}
            </button>
          ))}
        </div>

        <div style={box}>
          <div className="muted" style={{ fontSize: 13, marginBottom: 8 }}>You send</div>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <input
              className="mono"
              aria-label="Amount"
              inputMode="decimal"
              placeholder="0"
              value={amount}
              disabled={busy}
              onChange={(e) => onAmount(e.target.value)}
              style={{ flex: 1, minWidth: 0, background: "transparent", border: 0, outline: "none", color: "var(--text)", fontSize: 28 }}
            />
            <span className="mono" style={{ fontWeight: 600 }}>{from}</span>
          </div>
          {available !== null && (
            <button
              className="muted mono"
              disabled={busy}
              style={{ background: "none", border: 0, cursor: "pointer", font: "inherit", fontSize: 13, marginTop: 8, padding: 0 }}
              onClick={() => onAmount(String(mode === "wrap" ? Math.max(available - 0.002, 0) : available))}
            >
              Balance: {fmt(available)} {from} · Max
            </button>
          )}
        </div>

        <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>
          {amt > 0
            ? `You send ${fmt(amt)} ${from} and get exactly ${fmt(amt)} ${to}. The only extra cost is the network fee.`
            : "WETH is ETH wrapped as a token so apps like Uniswap can trade it. It is always 1:1 and you can unwrap anytime."}
        </p>

        <button className="btn btn-primary" style={{ height: 56, width: "100%", fontSize: 17 }} disabled={disabled} onClick={action}>
          {label}
        </button>

        {rejected && <p style={{ margin: 0, color: "var(--warn)", fontSize: 14 }}>You rejected the request in your wallet. Nothing was sent.</p>}
        {error && !rejected && <p style={{ margin: 0, color: "var(--down)", fontSize: 14 }}>Could not send the transaction. Check your balance and network, then try again.</p>}
        {confirming && hash && <p className="muted" style={{ margin: 0, fontSize: 14 }}>Transaction sent. Waiting for confirmation…</p>}
        {reverted && <p style={{ margin: 0, color: "var(--down)", fontSize: 14 }}>The transaction failed on-chain. The network fee was spent, but your {from} was not moved.</p>}
        {success && (
          <div style={{ ...box, borderColor: "var(--up)", display: "flex", flexDirection: "column", gap: 8 }}>
            <span style={{ color: "var(--up)", fontWeight: 600 }}>✓ Done. You now have more {to}.</span>
            {explorer && (
              <a href={`${explorer}/tx/${hash}`} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent)", fontSize: 14 }}>
                View transaction on the block explorer ↗
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
