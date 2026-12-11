# Plainswap

[![CI](https://github.com/IbrahimAhmed94i/plainswap/actions/workflows/ci.yml/badge.svg)](https://github.com/IbrahimAhmed94i/plainswap/actions/workflows/ci.yml)

**Swap tokens without the confusion.**

Plainswap is a testnet DeFi application that makes token swaps easier to understand. It combines live market data with on-chain quotes and explains what a swap is expected to cost and return before the user signs a transaction.

> **Testnet only.** Wallet connections and transactions are limited to Sepolia and Base Sepolia. Swaps are currently supported for WETH/USDC on Base Sepolia. Do not use this application with real funds.

**Live demo:** [plainswap.vercel.app](https://plainswap.vercel.app)

## Features

- Curated wallet chooser with EIP-6963 discovery for popular browser wallets.
- Live market data from CoinGecko and Binance, including streamed prices and charts.
- Uniswap V3 WETH/USDC quotes on Base Sepolia with configurable slippage and minimum received.
- Exact-amount USDC approvals, real SwapRouter02 execution, receipt tracking, and Basescan links.
- ETH/WETH wrap and unwrap on Sepolia and Base Sepolia.
- Portfolio view for native ETH and USDC balances on Base Sepolia.
- Plain-English swap summaries and responsive dark UI.

## 📚 Technical Q&A (For Recruiters & Engineers)

Explore the architecture decisions, swap lifecycle, contract interactions, edge cases, and test coverage in the [Interview Preparation & Architecture Q&A](./docs/interview-qa.md).

## Screenshots

<p align="center">
  <img src="./public/screenshots/landing.png" alt="Plainswap landing page with a live swap preview" width="100%">
</p>
<p align="center"><strong>Landing page</strong> · Noise to Clarity</p>

<table>
  <tr>
    <th align="center">Swap</th>
    <th align="center">Portfolio</th>
  </tr>
  <tr>
    <td><img src="./public/screenshots/swap.png" alt="Swap page with 1 ETH entered and a live quote" width="100%"></td>
    <td><img src="./public/screenshots/portfolio.png" alt="Portfolio page showing the disconnected wallet state" width="100%"></td>
  </tr>
</table>

## Tech stack

- **Next.js App Router**, React, and **TypeScript**
- **wagmi** and **viem** for wallet connectivity and Ethereum interactions
- **TanStack Query** through wagmi for asynchronous chain data
- **Uniswap V3** QuoterV2 and SwapRouter02 for Base Sepolia quotes and swaps
- **Binance** for live price streams and **CoinGecko** for market data
- CSS design tokens and CSS Modules for responsive styling

## Getting started

Use Node.js 20 or newer and npm.

```bash
git clone https://github.com/IbrahimAhmed94i/plainswap.git
cd plainswap
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Install a supported wallet, connect to Sepolia or Base Sepolia, and use testnet funds only.

### Environment variables

WalletConnect is optional. To enable it, create a WalletConnect Cloud project and add its public project ID to a local `.env.local` file:

```env
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=your_project_id
```

The project ID is public configuration, not a private key. Never commit `.env.local` or put private keys in application configuration. Without this variable, the other configured wallet connectors remain available.

## Development checks

```bash
npm run lint
npx tsc --noEmit
npm test
npm run build
```

GitHub Actions runs these checks on pushes to `main` and pull requests targeting `main`.

## Architecture overview

- `app/` contains the App Router pages and market/search API routes.
- `components/` contains the landing experience, wallet UI, market views, swap flow, wrap flow, and portfolio page.
- `lib/` contains wagmi configuration, price and market data helpers, token metadata, formatting, and pure wallet/swap utilities.
- `tests/` contains focused tests for wallet connector/error mapping and swap math/transaction states.

The frontend reads public market data from CoinGecko and Binance. Wallet balances, quotes, approvals, and swaps use the configured public RPCs and the connected wallet. Uniswap V3 calls are scoped to Base Sepolia.

## Known limitations

- This is a **testnet-only** project. Mainnet is not configured or supported.
- Swaps currently support only WETH/USDC on Base Sepolia. Testnet pool liquidity and prices can be thin, volatile, or unavailable.
- The portfolio currently shows native ETH and USDC balances on Base Sepolia; it does not yet include allocation charts or broader token discovery.
- Transaction history is an empty state. A public RPC does not provide a complete address-wide transaction index; an indexer or explorer API integration is still needed.
- Market prices come from external public services and may be delayed, rate-limited, or unavailable.

## Progress

- [x] **Step 1: Foundation.** Next.js app, design system, deployment, and Noise to Clarity landing page.
- [x] **Step 2: Wallet connection.** EIP-6963 discovery, curated wallet choices, connection errors, and Sepolia/Base Sepolia network switching.
- [x] **Step 3: Live markets.** CoinGecko market data, Binance price streams, search, watchlists, and charts.
- [x] **Step 4: Swap experience.** Token selection, live and on-chain quotes, slippage, minimum received, and plain-English review.
- [x] **Step 5a: Wrap and unwrap.** ETH/WETH transactions with wallet confirmation, receipt tracking, and explorer links.
- [x] **Step 5b: Uniswap swaps.** On-chain WETH/USDC quotes, exact USDC approval, and SwapRouter02 execution on Base Sepolia.
- [ ] **Step 6: Portfolio and activity.** ETH/USDC holdings and USD values are implemented; allocation visualization and indexed transaction history remain.
- [x] **Step 7: Quality and documentation.** GitHub Actions CI, focused unit tests, setup guidance, and case study.

## Case study

Read [docs/case-study.md](./docs/case-study.md) for the product problem, design and technical decisions, implementation challenges, and next steps.

## Author

Built by Ibrahim Ahmed Ibrahim Eissa · [LinkedIn](https://www.linkedin.com/in/ibrahim-ahmed-a277a337b/)
