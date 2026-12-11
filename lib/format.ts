const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const tokenFormatter = new Intl.NumberFormat("en-US", {
  maximumSignificantDigits: 6,
});

export function formatUsd(value: number): string {
  if (value !== 0 && Math.abs(value) < 0.01) return "<$0.01";
  return usdFormatter.format(value);
}

export function formatToken(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return tokenFormatter.format(value);
}
