# Plainswap

**Swap tokens without the confusion.**

Plainswap is a Web3 app that explains every swap in plain English: what you pay, what you get and what it costs, before you sign anything.

**Live demo:** https://plainswap.vercel.app

> Status: in active development. Swaps run on testnets only (Sepolia, Base Sepolia). No real funds are used.

## Progress

- [x] **Step 1: Foundation.** Next.js app, design system, landing page and deployment on Vercel.
  - Built the responsive app shell, landing page, and shared design tokens for color, type and surfaces.
  - Rebuilt the home page as a Noise to Clarity landing page with a live ticker, transaction translator, and market pulse.
- [x] **Step 2: Wallet connection.** Connect a browser wallet (MetaMask, Coinbase Wallet), show balance and address, switch networks, and handle rejected requests and wrong networks.
  - Added wallet connection, native balance and address display, and Sepolia/Base Sepolia network switching.
- [x] **Step 3: Live markets.** Real-time prices streamed from Binance, market data from CoinGecko, search, pagination and 7-day sparklines. Per-coin candlestick charts with live updates, MA, EMA, Bollinger Bands, volume, RSI and MACD.
  - Added live prices from Binance WebSocket and CoinGecko market data, plus search, pagination and 7-day sparklines.
  - Added price charts with live candles, moving averages, Bollinger Bands, volume, RSI and MACD.
  - Upgraded Markets with the top 500 coins, fast search, sortable filters, saved watchlists, mobile cards and live price flashes.
- [x] **Step 4: Swap screen.** Token pickers, live quotes, plain-English summary, balance check, review dialog and step-by-step progress. Every state is designed: disconnected, wrong network, loading, error, insufficient balance and success. Execution is simulated until Step 5.
  - Built the swap card with token selection, live quotes, balance checks, plain-English summaries and review/progress dialogs.
- [x] **Step 5a: First real on-chain transactions.** Wrap and unwrap ETH/WETH on Sepolia and Base Sepolia with wallet confirmation, receipt tracking, explorer links and handling for rejected, failed and reverted transactions.
  - Built the wrap card for real ETH/WETH deposits and withdrawals with receipt status and explorer links.
- [ ] **Step 5b: Uniswap swaps.** On-chain quotes, token approval and swaps on Base Sepolia, once a pool with liquidity is verified.
- [ ] **Step 6: Portfolio and activity.** Holdings, allocation chart and transaction history.
- [ ] **Step 7: Quality.** Tests, CI and a full design case study.

## Design

A calm, high-contrast dark interface with one strong accent color.

| Token | Value | Use |
|---|---|---|
| Background | `#0B0C0E` | Page |
| Surface | `#141619` | Cards |
| Accent | `#D4FF3F` | Primary actions and logo |
| Up / Down | `#2BD9A0` / `#FF5A6E` | Price changes |

Typefaces: **Unbounded** for headings, **Inter** for text, **JetBrains Mono** with tabular numbers for prices, so live numbers never jump.

### Design concept

Noise to Clarity turns crypto’s dense jargon into one clear sentence: the intro visualizes the confusion, then resolves into a plain-English swap preview—the promise of Plainswap.

## Tech stack

- Next.js (App Router), React and TypeScript
- wagmi, viem and TanStack Query for wallet and blockchain access
- Vercel for hosting and automatic deployments

## Getting started

```bash
npm install
npm run dev
```

Open http://localhost:3000. To connect a wallet, install the MetaMask browser extension, or open the site inside the MetaMask mobile app browser.

### WalletConnect

To enable WalletConnect, add a WalletConnect Cloud project ID to your local `.env.local` file:

```env
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=your_project_id
```

The project ID is public configuration, not a private key. Do not commit `.env.local`.

## Project structure

```
app/          Pages: home, markets, portfolio, swap; cached markets and search API routes; shared styles
components/   Navbar, wallet button, token selector, swap, wrap and chart UI
lib/          Formatting, market data, prices, charts, tokens and wagmi configuration
```

## Author

Built by Ibrahim Ahmed Ibrahim Eissa · [LinkedIn](https://www.linkedin.com/in/ibrahim-ahmed-a277a337b/)
