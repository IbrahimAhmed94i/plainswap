export type Token = { symbol: string; name: string; color: string; pair: string | null };

export const TOKENS: Token[] = [
  { symbol: "ETH", name: "Ether", color: "#627EEA", pair: "ETHUSDT" },
  { symbol: "USDC", name: "USD Coin", color: "#2775CA", pair: null },
  { symbol: "DAI", name: "Dai", color: "#F5AC37", pair: null },
  { symbol: "LINK", name: "Chainlink", color: "#2A5ADA", pair: "LINKUSDT" },
  { symbol: "UNI", name: "Uniswap", color: "#FF007A", pair: "UNIUSDT" },
];
