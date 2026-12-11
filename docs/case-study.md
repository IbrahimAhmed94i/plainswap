# Plainswap: From DeFi Noise to Clarity

## The problem

Swapping tokens can ask users to make decisions in a language they do not speak. A review screen may expose raw values such as `amountOutMinimum`, fee tiers, slippage, and deadlines without explaining what those fields mean for the person signing. Users must also move between wallet prompts, market pages, and explorers to understand a trade. That complexity makes it difficult to judge whether a transaction is reasonable before approving it.

Plainswap explores a simpler promise: show the expected price, minimum received, and transaction costs in plain English before the wallet confirmation. It is intentionally a testnet product, so the interface and execution can be explored without real funds.

## Design decisions

**Noise to Clarity.** The landing page opens with familiar crypto jargon and resolves it into a readable swap statement. This frames the product around comprehension rather than adding another trading dashboard.

**Plain-English transaction review.** The swap flow separates market price from the on-chain quote, calculates minimum received from the selected slippage tolerance, and summarizes the expected trade before prompting for wallet confirmation. The wording describes an expectation, not a guaranteed execution price.

**Curated wallet selection.** A stable list of popular wallets is shown even when a browser extension is not detected. EIP-6963-discovered wallets connect directly; wallets that are not installed link to their official download pages. This makes wallet choice visible and consistent across desktop and mobile.

**Testnet-first execution.** The application uses Sepolia and Base Sepolia only. The real Uniswap flow is deliberately scoped to the verified WETH/USDC Base Sepolia route. Token approvals request the exact USDC input amount instead of unlimited allowance, and the UI tracks the transaction receipt and links to Basescan.

## Hardest technical problems

**Getting a useful on-chain quote.** Market prices are not executable pool quotes. Plainswap calls Uniswap V3 QuoterV2 for the selected amount and direction, then keeps that result distinct from Binance market pricing. Slippage is applied to the integer quote amount to produce the router's minimum-output constraint. This avoids deriving transaction protection from a rounded display number.

**Handling approvals and native ETH correctly.** The USDC route first checks allowance for SwapRouter02 and requests approval for the exact six-decimal input amount. ETH input uses the router's payable exact-input path; USDC-to-ETH sends the WETH output to the router and unwraps it to native ETH in a multicall. Balance and gas checks, wallet rejection, pending confirmation, and reverted receipts each need clear handling so a testnet transaction is never presented as a successful swap before confirmation.

## What I would do next

First, I would expand transaction-history indexing and portfolio coverage, including allocation views and supported-token balances. That requires an address-aware indexer or a carefully designed event-scanning service rather than assuming a basic public RPC can enumerate a wallet's history.

Mainnet support would come later and only after route discovery, production liquidity checks, security review, chain-specific configuration, and stronger end-to-end testing. The interface should continue to distinguish expected prices from guaranteed outcomes and present approvals and transaction risks in language users can understand.
