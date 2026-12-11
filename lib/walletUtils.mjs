function normalizedName(connector) {
  const rdns = Array.isArray(connector.rdns) ? connector.rdns.join(" ") : connector.rdns ?? "";
  return `${connector.name} ${connector.id} ${rdns}`.toLowerCase();
}

function displayName(connector) {
  const identity = normalizedName(connector);
  if (identity.includes("metamask")) return "MetaMask";
  if (identity.includes("trustwallet") || identity.includes("trust wallet")) return "Trust Wallet";
  if (identity.includes("rabby")) return "Rabby";
  if (identity.includes("phantom")) return "Phantom";
  if (identity.includes("rainbow")) return "Rainbow";
  if (identity.includes("brave")) return "Brave Wallet";
  if (identity.includes("coinbase")) return "Coinbase Wallet";
  if (identity.includes("walletconnect") || connector.type === "walletConnect") return "WalletConnect";
  return connector.id === "injected" ? "Browser wallet" : connector.name;
}

export function mapWalletConnectors(connectors) {
  const hasNamedInjectedWallet = connectors.some(
    (connector) => connector.type === "injected" && connector.id !== "injected",
  );
  const filtered = connectors.filter(
    (connector) => !(hasNamedInjectedWallet && connector.type === "injected" && connector.id === "injected"),
  );
  const options = new Map();

  for (const connector of filtered) {
    const option = {
      uid: connector.uid,
      id: connector.id,
      type: connector.type,
      name: displayName(connector),
      ...(connector.icon ? { icon: connector.icon } : {}),
    };
    const key = option.name.toLowerCase();
    const existing = options.get(key);
    if (!existing || (option.id === "coinbaseWalletSDK" && existing.id !== option.id)) {
      options.set(key, option);
    }
  }

  return [...options.values()];
}

function errorDetails(error) {
  let current = error;
  const seen = new Set();
  const messages = [];
  let code;

  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    if (typeof current.code === "number") code ??= current.code;
    if (typeof current.message === "string") messages.push(current.message);
    if (typeof current.shortMessage === "string") messages.push(current.shortMessage);
    current = current.cause;
  }

  return { code, text: messages.join(" ").toLowerCase() };
}

export function walletErrorMessage(error) {
  const details = errorDetails(error);
  if (
    details.code === 4001 ||
    /user (rejected|denied|cancelled|canceled)|request rejected|user closed modal/.test(details.text)
  ) {
    return "Connection request cancelled. You can try again when you’re ready.";
  }
  if (details.code === 4902 || /chain not configured|unsupported chain/.test(details.text)) {
    return "This wallet is on a network Plainswap does not support. Switch to Sepolia or Base Sepolia.";
  }
  return "Could not connect to this wallet. Check the wallet and try again.";
}
