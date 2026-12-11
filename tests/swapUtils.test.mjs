import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateMinimumOut,
  classifySwapError,
  getSwapTransactionState,
} from "../lib/swapUtils.mjs";

test("calculates a slippage-adjusted minimum with integer precision", () => {
  assert.equal(calculateMinimumOut(BigInt("1459410000"), 50), BigInt("1452112950"));
  assert.equal(calculateMinimumOut(BigInt(101), 50), BigInt(100));
});

test("rejects invalid quote math inputs", () => {
  assert.throws(() => calculateMinimumOut(BigInt(100), -1), RangeError);
  assert.throws(() => calculateMinimumOut(BigInt(100), 10001), RangeError);
});

test("classifies rejected, wrong-network, insufficient-balance, and reverted transactions", () => {
  assert.equal(classifySwapError({ code: 4001 }).state, "rejected");
  assert.equal(classifySwapError(new Error("chain mismatch")).state, "wrong-network");
  assert.equal(classifySwapError(new Error("Insufficient token balance")).state, "insufficient-balance");
  assert.equal(classifySwapError(new Error("insufficient funds for gas")).state, "insufficient-balance");
  assert.equal(classifySwapError(new Error("execution reverted: Too little received")).state, "reverted");
});

test("derives transaction state from submission, receipt, and errors", () => {
  assert.equal(getSwapTransactionState({ isSubmitting: true }), "submitting");
  assert.equal(getSwapTransactionState({ hash: "0xabc" }), "pending");
  assert.equal(getSwapTransactionState({ hash: "0xabc", isConfirming: true }), "confirming");
  assert.equal(getSwapTransactionState({ receiptStatus: "success" }), "success");
  assert.equal(getSwapTransactionState({ receiptStatus: "reverted" }), "reverted");
  assert.equal(getSwapTransactionState({ error: { code: 4001 } }), "rejected");
});
