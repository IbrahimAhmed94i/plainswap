"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { useConnect } from "wagmi";
import { mapWalletConnectors, walletErrorMessage } from "@/lib/walletUtils.mjs";

type Props = { onClose: () => void };

const walletConnectConfigured = Boolean(process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID);
const GET_WALLET_URL = "https://ethereum.org/en/wallets/";

function subscribeToInjectedProvider(callback: () => void) {
  window.addEventListener("eip6963:announceProvider", callback);
  return () => window.removeEventListener("eip6963:announceProvider", callback);
}

function getHasLegacyInjectedProvider() {
  return typeof window !== "undefined" && Boolean(
    (window as Window & { ethereum?: unknown }).ethereum,
  );
}

function getServerHasLegacyInjectedProvider() {
  return false;
}

export default function WalletModal({ onClose }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const { connect, connectors, error, isPending, reset } = useConnect();
  const [activeConnectorUid, setActiveConnectorUid] = useState("");
  const options = useMemo(() => mapWalletConnectors(connectors), [connectors]);
  const hasLegacyInjectedProvider = useSyncExternalStore(
    subscribeToInjectedProvider,
    getHasLegacyInjectedProvider,
    getServerHasLegacyInjectedProvider,
  );
  const activeConnector = connectors.find((connector) => connector.uid === activeConnectorUid);
  const hasDetectedInjectedWallet = options.some(
    (option) => option.type === "injected" && option.id !== "injected",
  ) || hasLegacyInjectedProvider;
  const availableOptions = options.filter(
    (option) => option.id !== "injected" || hasLegacyInjectedProvider,
  );
  const errorMessage = error ? walletErrorMessage(error) : "";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const firstOption = dialog.querySelector<HTMLElement>("[data-wallet-option]:not(:disabled)");
    (firstOption ?? dialog.querySelector<HTMLElement>("[data-wallet-close]"))?.focus();

    function getFocusableElements() {
      return [...(dialog?.querySelectorAll<HTMLElement>(
        'a[href], button:not(:disabled), [tabindex]:not([tabindex="-1"])',
      ) ?? [])];
    }

    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const walletOptions = [...(dialog?.querySelectorAll<HTMLButtonElement>("[data-wallet-option]:not(:disabled)") ?? [])];
        if (walletOptions.length < 2) return;
        const currentIndex = walletOptions.findIndex((walletOption) => walletOption === document.activeElement);
        const direction = event.key === "ArrowDown" ? 1 : -1;
        const nextIndex = currentIndex < 0
          ? 0
          : (currentIndex + direction + walletOptions.length) % walletOptions.length;
        event.preventDefault();
        walletOptions[nextIndex]?.focus();
        return;
      }

      if (event.key !== "Tab") return;
      const focusable = getFocusableElements();
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog?.contains(document.activeElement))) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog?.contains(document.activeElement))) {
        event.preventDefault();
        first?.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus();
    };
  }, [onClose]);

  function connectWallet(connectorUid: string) {
    const connector = connectors.find((item) => item.uid === connectorUid);
    if (!connector) return;
    reset();
    setActiveConnectorUid(connectorUid);
    connect({ connector }, { onSuccess: onClose });
  }

  function onBackdropClick(event: ReactMouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget) onClose();
  }

  return (
    <div className="wallet-modal-backdrop" onClick={onBackdropClick} role="presentation">
      <div
        className="card wallet-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wallet-modal-title"
        aria-describedby="wallet-modal-description"
        ref={dialogRef}
        tabIndex={-1}
      >
        <header className="wallet-modal-header">
          <div>
            <p className="wallet-modal-eyebrow">PLAIN SWAP · TESTNET ONLY</p>
            <h2 className="display" id="wallet-modal-title">Connect a wallet</h2>
          </div>
          <button
            type="button"
            className="btn wallet-modal-close"
            aria-label="Close wallet selection"
            data-wallet-close
            onClick={onClose}
          >
            ×
          </button>
        </header>
        <p className="muted wallet-modal-description" id="wallet-modal-description">
          Choose a wallet to connect. Plainswap only supports Sepolia and Base Sepolia.
        </p>

        {!hasDetectedInjectedWallet && (
          <p className="wallet-modal-notice">
            No browser wallet detected. Coinbase Wallet{walletConnectConfigured ? " or WalletConnect" : ""} can still connect.
          </p>
        )}

        <div className="wallet-option-list" role="group" aria-label="Available wallets">
          {availableOptions.map((option) => (
            <button
              type="button"
              className="wallet-option"
              key={option.uid}
              data-wallet-option
              disabled={isPending}
              aria-label={`Connect with ${option.name}`}
              onClick={() => connectWallet(option.uid)}
            >
              <span className="wallet-option-icon" aria-hidden="true">
                {option.name.charAt(0)}
              </span>
              <span className="wallet-option-name">{option.name}</span>
              <span className="wallet-option-action">
                {isPending && activeConnectorUid === option.uid ? "Connecting…" : "Connect"}
              </span>
            </button>
          ))}
          {!walletConnectConfigured && (
            <div className="wallet-option wallet-option-disabled" aria-disabled="true">
              <span className="wallet-option-icon" aria-hidden="true">W</span>
              <span className="wallet-option-name">
                WalletConnect <span className="wallet-option-note">Project ID required</span>
              </span>
              <span className="wallet-option-action">Unavailable</span>
            </div>
          )}
        </div>

        {errorMessage && (
          <div className="wallet-modal-error" role="alert">
            <p>{errorMessage}</p>
            {activeConnector && (
              <button
                type="button"
                className="btn wallet-retry"
                onClick={() => connectWallet(activeConnector.uid)}
              >
                Try again
              </button>
            )}
          </div>
        )}

        <footer className="wallet-modal-footer">
          <span className="muted">New to crypto?</span>
          <a className="wallet-get-wallet" href={GET_WALLET_URL} target="_blank" rel="noopener noreferrer">
            Get a wallet <span aria-hidden="true">↗</span>
          </a>
        </footer>
      </div>
    </div>
  );
}
