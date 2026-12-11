import assert from "node:assert/strict";
import test from "node:test";
import { mapWalletConnectors, walletErrorMessage } from "../lib/walletUtils.mjs";

test("maps EIP-6963 identities to familiar wallet names and suppresses generic duplicates", () => {
  const options = mapWalletConnectors([
    { uid: "generic", id: "injected", name: "Injected", type: "injected" },
    { uid: "metamask", id: "io.metamask", name: "MetaMask", type: "injected", rdns: "io.metamask" },
    { uid: "rabby", id: "io.rabby", name: "Rabby Wallet", type: "injected", rdns: "io.rabby" },
  ]);

  assert.deepEqual(options.map(({ name }) => name), ["MetaMask", "Rabby"]);
});

test("maps Trust Wallet and Rainbow EIP-6963 identities to curated names", () => {
  const options = mapWalletConnectors([
    { uid: "trust", id: "com.trustwallet.app", name: "Trust Wallet", type: "injected" },
    { uid: "rainbow", id: "me.rainbow", name: "Ethereum", type: "injected", rdns: "me.rainbow" },
  ]);

  assert.deepEqual(options.map(({ name }) => name), ["Trust Wallet", "Rainbow"]);
});

test("prefers the Coinbase SDK connector when its injected provider is also discovered", () => {
  const options = mapWalletConnectors([
    { uid: "coinbase-injected", id: "com.coinbase.wallet", name: "Coinbase Wallet", type: "injected" },
    { uid: "coinbase-sdk", id: "coinbaseWalletSDK", name: "Coinbase Wallet", type: "coinbaseWallet" },
  ]);

  assert.equal(options.length, 1);
  assert.equal(options[0].uid, "coinbase-sdk");
});

test("keeps the generic injected choice when no EIP-6963 wallet has been discovered", () => {
  const options = mapWalletConnectors([
    { uid: "generic", id: "injected", name: "Injected", type: "injected" },
    { uid: "wc", id: "walletConnect", name: "WalletConnect", type: "walletConnect" },
  ]);

  assert.deepEqual(options.map(({ name }) => name), ["Browser wallet", "WalletConnect"]);
});

test("maps rejected wallet requests to a retry-friendly message", () => {
  assert.match(walletErrorMessage({ code: 4001 }), /cancelled/i);
  assert.match(walletErrorMessage(new Error("User denied account access")), /cancelled/i);
});

test("maps unsupported networks and unknown failures", () => {
  assert.match(walletErrorMessage({ cause: { code: 4902 } }), /Sepolia or Base Sepolia/);
  assert.match(walletErrorMessage(new Error("provider unavailable")), /Could not connect/);
});
