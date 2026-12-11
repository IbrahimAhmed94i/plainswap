export function calculateMinimumOut(amountOut, slippageBps) {
  if (typeof amountOut !== "bigint" || amountOut < BigInt(0)) {
    throw new TypeError("Quoted output must be a non-negative bigint.");
  }
  if (!Number.isInteger(slippageBps) || slippageBps < 0 || slippageBps > 10000) {
    throw new RangeError("Slippage must be an integer between 0 and 10000 basis points.");
  }

  return amountOut * BigInt(10000 - slippageBps) / BigInt(10000);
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

export function classifySwapError(error) {
  const details = errorDetails(error);
  if (
    details.code === 4001 ||
    /user (rejected|denied|cancelled|canceled)|request rejected/.test(details.text)
  ) {
    return {
      state: "rejected",
      message: "You rejected the transaction. No swap was sent.",
    };
  }
  if (
    details.code === 4902 ||
    /chain mismatch|wrong network|unsupported chain/.test(details.text)
  ) {
    return {
      state: "wrong-network",
      message: "Switch your wallet to Base Sepolia and try again.",
    };
  }
  if (
    /insufficient funds|insufficient(?:\s+\w+){0,3}\s+balance|exceeds the balance|balance too low|transfer amount exceeds balance/.test(details.text)
  ) {
    return {
      state: "insufficient-balance",
      message: "Your token balance or ETH for network fees is insufficient.",
    };
  }
  if (/execution reverted|transaction reverted|reverted|too little received/.test(details.text)) {
    return {
      state: "reverted",
      message: "The swap reverted on Base Sepolia. No tokens were swapped.",
    };
  }

  return {
    state: "failed",
    message: "Could not submit or confirm the swap. Please try again.",
  };
}

export function getSwapTransactionState({
  isSubmitting = false,
  hash,
  isConfirming = false,
  receiptStatus,
  error,
}) {
  if (receiptStatus === "success") return "success";
  if (receiptStatus === "reverted") return "reverted";
  if (error) return classifySwapError(error).state;
  if (isSubmitting) return "submitting";
  if (hash && isConfirming) return "confirming";
  if (hash) return "pending";
  return "idle";
}
