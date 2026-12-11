"use client";

import { useCallback, useState } from "react";
import { useAccount, useBalance, useDisconnect, useSwitchChain } from "wagmi";
import { formatUnits } from "viem";
import WalletModal from "@/components/WalletModal";
import { config } from "@/lib/wagmi";
import { formatToken } from "@/lib/format";
import { walletErrorMessage } from "@/lib/walletUtils.mjs";

type ChainId = (typeof config.chains)[number]["id"];
const short = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;

export default function WalletButton() {
  const [modalOpen, setModalOpen] = useState(false);
  const closeModal = useCallback(() => setModalOpen(false), []);
  const { address, chain, chainId, isConnected } = useAccount();
  const { disconnect, error: disconnectError, isPending: disconnectPending } = useDisconnect();
  const { switchChain, error: switchError, isPending: switchPending } = useSwitchChain();
  const { data: balance } = useBalance({ address, query: { enabled: !!address && !!chain } });
  const supportedChain = config.chains.some((configuredChain) => configuredChain.id === chainId);

  if (!isConnected || !address) {
    return (
      <>
        <div className="wallet-control">
          <button
            type="button"
            className="btn btn-primary"
            aria-haspopup="dialog"
            aria-expanded={modalOpen}
            onClick={() => setModalOpen(true)}
          >
            Connect wallet
          </button>
        </div>
        {modalOpen && <WalletModal onClose={closeModal} />}
      </>
    );
  }

  if (!chain || !supportedChain) {
    return (
      <div className="wallet-control wallet-connection-status">
        <span className="wallet-network-warning">Wrong network</span>
        <button
          type="button"
          className="btn"
          disabled={switchPending}
          onClick={() => switchChain({ chainId: config.chains[0].id })}
        >
          {switchPending ? "Switching…" : `Switch to ${config.chains[0].name}`}
        </button>
        {switchError && <span className="wallet-error" role="alert">{walletErrorMessage(switchError)}</span>}
        <button
          type="button"
          className="btn wallet-disconnect"
          disabled={disconnectPending}
          aria-label="Disconnect wallet"
          onClick={() => disconnect()}
        >
          {disconnectPending ? "Disconnecting…" : "Disconnect"}
        </button>
        {disconnectError && <span className="wallet-error" role="alert">{walletErrorMessage(disconnectError)}</span>}
      </div>
    );
  }

  return (
    <div className="wallet-control wallet-connection-status">
      <label className="sr-only" htmlFor="network">Network</label>
      <select
        id="network"
        className="btn"
        value={chain.id}
        onChange={(event) => switchChain({ chainId: Number(event.target.value) as ChainId })}
      >
        {config.chains.map((configuredChain) => (
          <option key={configuredChain.id} value={configuredChain.id}>{configuredChain.name}</option>
        ))}
      </select>
      <span className="btn mono wallet-account-display" aria-label={`Connected wallet ${short(address)}`}>
        {balance && <span>{formatToken(Number(formatUnits(balance.value, balance.decimals)))} {balance.symbol}</span>}
        <span className="muted">{short(address)}</span>
      </span>
      <button
        type="button"
        className="btn wallet-disconnect"
        disabled={disconnectPending}
        aria-label="Disconnect wallet"
        onClick={() => disconnect()}
      >
        {disconnectPending ? "Disconnecting…" : "Disconnect"}
      </button>
      {(switchError || disconnectError) && (
        <span className="wallet-error" role="alert">
          {walletErrorMessage(switchError ?? disconnectError)}
        </span>
      )}
    </div>
  );
}
