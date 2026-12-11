"use client";
import { useAccount, useBalance, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { formatUnits } from "viem";
import { config } from "@/lib/wagmi";
import { formatToken } from "@/lib/format";

type ChainId = (typeof config.chains)[number]["id"];
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export default function WalletButton() {
  const { address, chain, isConnected } = useAccount();
  const { connect, connectors, isPending, error } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();
  const { data: balance } = useBalance({ address, query: { enabled: !!address && !!chain } });

  function handleConnect() {
    if (!("ethereum" in window)) {
      window.open("https://metamask.io/download/", "_blank", "noopener");
      return;
    }
    connect({ connector: connectors[0] });
  }

  if (!isConnected || !address) {
    return (
      <div className="wallet-control">
        {error && (
          <span style={{ color: "var(--down)", fontSize: 13 }}>
            {error.message.toLowerCase().includes("reject") ? "Request rejected" : "Could not connect"}
          </span>
        )}
        <button className="btn btn-primary" disabled={isPending} onClick={handleConnect}>
          {isPending ? "Check your wallet…" : "Connect wallet"}
        </button>
      </div>
    );
  }

  if (!chain) {
    return (
      <div className="wallet-control">
        <button className="btn" style={{ borderColor: "var(--warn)", color: "var(--warn)" }} onClick={() => switchChain({ chainId: config.chains[0].id })}>
          Wrong network · Switch
        </button>
      </div>
    );
  }

  return (
    <div className="wallet-control">
      <label className="sr-only" htmlFor="network">Network</label>
      <select id="network" className="btn" value={chain.id} onChange={(e) => switchChain({ chainId: Number(e.target.value) as ChainId })}>
        {config.chains.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </select>
      <span className="btn mono" style={{ cursor: "default", gap: 10 }}>
        {balance && <span>{formatToken(Number(formatUnits(balance.value, balance.decimals)))} {balance.symbol}</span>}
        <span className="muted">{short(address)}</span>
      </span>
      <button className="btn" aria-label="Disconnect wallet" onClick={() => disconnect()}>✕</button>
    </div>
  );
}
