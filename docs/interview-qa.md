# Plainswap: Interview Preparation & Architecture Q&A

The answers below describe the current testnet implementation. I focus on the decisions behind the design, what the code guarantees, and where the boundaries are.

## Architecture & State Management

### Why separate “Market Price” (Binance) from “Actual Swap Price” (Uniswap Quoter)?

I use Binance prices as a fast, public market reference for USD estimates and market context. The app polls those prices separately from the transaction flow. That feed does not know the state of the Base Sepolia WETH/USDC pool, and it cannot tell me the executable output for a particular trade size.

For that, I query Uniswap V3 QuoterV2 with the selected input amount and direction. Its result reflects the selected pool’s current on-chain state and fee tier. I show the two values separately so users can compare a broad market reference with the route-specific quote. The quote is still an estimate, not a guarantee: pool state can change before the transaction is mined.

### How is application state managed during a swap, from quote to receipt?

I keep form state—amount, token direction, slippage, and the review/running/done/error phase—in `SwapCard`. wagmi provides the connected account and chain, token balances, USDC allowance, wallet write status, transaction hash, and receipt; TanStack Query is used for asynchronous data elsewhere in the app.

When the amount or route changes, the card waits 300 ms and requests a QuoterV2 exact-input quote. Each result is keyed by chain, tokens, amount, and retry count, so a response for an old input cannot be used as the current quote. I apply the selected slippage to the quote using integer arithmetic to derive `amountOutMinimum`.

The user reviews the transaction before signing. If the route is USDC-to-ETH and the allowance is too low, the app requests approval for the exact USDC input and refreshes the allowance after the approval receipt. Before the swap, it rechecks the input balance, estimates gas, and verifies that the native balance covers the transaction value and estimated fee. After submission, the hash and receipt drive the progress state; success is shown only when the receipt reports success.

### How do you keep an old quote from being used after the user edits the trade?

I associate each quote with a key built from the current chain, token direction, amount, and retry count. The UI only treats a quote as current when its key matches the current form state, and it disables review/confirmation until that matching quote is ready. The quote effect also cancels its pending timer and ignores a response after its inputs have changed.

## Web3 & Smart Contracts

### Why use Uniswap V3 QuoterV2 instead of calculating a price from pool reserves?

Uniswap V3 is not a constant-product pool with one pair of global reserves. Liquidity is concentrated across price ranges, and a swap can cross initialized ticks and encounter different active liquidity along the route. A simple reserve ratio would not reliably represent the output for a specific trade size.

I call `quoteExactInputSingle` on QuoterV2 through the Base Sepolia public client. It simulates the exact input against the selected V3 pool state and returns an output amount (along with additional quote data). This is a read-only RPC call, not the user’s swap transaction. The current implementation is intentionally scoped to the WETH/USDC pool with a 0.3% fee tier.

### Why implement exact-amount ERC-20 approvals instead of infinite approvals?

I request the minimum allowance needed for the current USDC input, rather than granting the router an unlimited allowance. This follows least privilege: if the router or another part of the user’s environment were compromised, the approval would not authorize spending an arbitrarily large USDC balance.

The app reads the allowance for the specific SwapRouter02 spender, compares it with the parsed six-decimal input amount, submits `approve(router, amount)` when needed, and waits for confirmation before re-reading the allowance. The trade cannot proceed until the allowance covers that input.

### How did you handle WETH unwrapping when swapping USDC to native ETH?

The V3 pool returns WETH, not native ETH. For a USDC-to-ETH swap, I set the swap recipient to SwapRouter02, encode an `exactInputSingle` call followed by `unwrapWETH9(minimumOut, userAddress)`, and submit both calls together through the router’s `multicall`.

That makes the swap and unwrap atomic: either the route produces at least the minimum output and the router sends native ETH to the user, or the transaction reverts as a whole. It avoids leaving the user with WETH when the interface promised native ETH. For ETH-to-USDC, the router’s payable exact-input call receives the native ETH value and swaps through WETH.

### How is the minimum received protected against slippage?

I convert the selected percentage to integer basis points and calculate the minimum as `quotedAmountOut × (10,000 − slippageBps) / 10,000` using `bigint`. The same minimum is passed to the router as `amountOutMinimum`; the USDC-to-ETH multicall also passes it to `unwrapWETH9`. Integer math avoids using a rounded display value as transaction protection.

## UX/UI & Edge Cases

### Why combine a curated wallet list with EIP-6963 detection?

EIP-6963 lets multiple injected wallets announce themselves with provider identity metadata, but the raw connector names and IDs are inconsistent, and generic injected connectors can duplicate a named wallet. I normalize identities using connector names, IDs, and reverse-DNS metadata, remove the redundant generic option when a named wallet is present, and prefer the Coinbase SDK connector when both Coinbase choices appear.

The modal presents a stable set of familiar wallet choices whether or not each one is installed. Detected connectors are usable directly; unavailable curated choices link to their official download pages. This makes wallet discovery clearer without pretending that an undetected extension is available.

### How does the UI handle rejection, reverts, wrong networks, and insufficient gas?

- **Wallet rejection:** I classify the standard code `4001` and common rejection messages. The user sees that the transaction was rejected and no swap was sent; the flow remains retryable.
- **Wrong network:** Swaps require Base Sepolia. The form gates unsupported chains, the execution function checks the chain again before sending, and the error state offers a direct switch action.
- **Insufficient token balance:** The form checks the displayed balance, and execution re-reads the on-chain token balance before submitting. If it is below the input amount, the swap does not proceed.
- **Insufficient ETH for gas:** Before opening the wallet transaction, execution estimates gas and compares the native balance with transaction value plus estimated gas cost. This catches both an ETH input that leaves too little for fees and a USDC input whose account cannot pay the network fee. Gas prices can change after this check, so the wallet or node may still reject a transaction later.
- **Reverted transaction:** I derive the final state from the mined receipt and classify revert errors separately from submission failures. The UI does not claim success; it offers the Basescan link when there is a transaction hash. A reverted on-chain transaction may still consume gas.

### Why does the app show a review step before opening the wallet?

The review step puts the expected output, minimum received, slippage tolerance, market reference, route quote, and approximate network fee together before the user signs. I want the wallet prompt to be the final authorization step, not the first place the user learns what the transaction is expected to do.

## Testing & CI

### What exactly is covered by the 10 unit tests?

The current Node test suite has four tests for swap utilities and six for wallet utilities:

- **Swap utilities (4):** slippage-adjusted minimum output with integer precision; invalid slippage input ranges; classification of rejected, wrong-network, insufficient-token/gas, and reverted errors; and derivation of idle, submitting, pending, confirming, success, reverted, and rejected transaction states.
- **Wallet utilities (6):** EIP-6963 name mapping and generic-connector suppression; Trust Wallet and Rainbow identity mapping; Coinbase SDK preference when connectors are duplicated; generic injected fallback when no named wallet is detected; rejection-message mapping; and unsupported-network plus unknown-error mapping.

### Why extract this logic into pure functions?

I extracted quote math, error classification, transaction-state derivation, and wallet connector mapping into small functions that do not depend on React, a browser wallet, or an RPC. That makes edge cases deterministic and cheap to test, and keeps component rendering separate from rules that affect transaction safety and user messaging. These are unit tests—not live-contract, RPC integration, or browser end-to-end tests.

The CI workflow runs linting, TypeScript checking, this unit suite, and a production build on Node.js 22.
