export type SwapFailureState =
  | "rejected"
  | "wrong-network"
  | "insufficient-balance"
  | "reverted"
  | "failed";

export type SwapTransactionState =
  | "idle"
  | "submitting"
  | "pending"
  | "confirming"
  | "success"
  | SwapFailureState;

export function calculateMinimumOut(amountOut: bigint, slippageBps: number): bigint;
export function classifySwapError(error: unknown): {
  state: SwapFailureState;
  message: string;
};
export function getSwapTransactionState(input: {
  isSubmitting?: boolean;
  hash?: string;
  isConfirming?: boolean;
  receiptStatus?: "success" | "reverted";
  error?: unknown;
}): SwapTransactionState;
