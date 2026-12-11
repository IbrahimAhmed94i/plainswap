export type WalletConnectorDetails = {
  uid: string;
  id: string;
  name: string;
  type: string;
  rdns?: string | readonly string[];
  icon?: string;
};

export type WalletOption = {
  uid: string;
  id: string;
  type: string;
  name: string;
  icon?: string;
};

export function mapWalletConnectors(connectors: readonly WalletConnectorDetails[]): WalletOption[];
export function walletErrorMessage(error: unknown): string;
