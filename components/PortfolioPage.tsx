"use client";

import Link from "next/link";
import { formatUnits } from "viem";
import { useAccount, useBalance, useSwitchChain } from "wagmi";
import WalletButton from "@/components/WalletButton";
import { formatToken, formatUsd } from "@/lib/format";
import { usePrices } from "@/lib/prices";
import styles from "@/components/PortfolioPage.module.css";

const BASE_SEPOLIA_ID = 84532;

function SkeletonRows() {
  return (
    <div className={styles.skeletonRows} aria-label="Loading portfolio holdings">
      {["eth", "usdc"].map((token) => (
        <div className={styles.skeletonRow} key={token} aria-hidden="true">
          <span className={styles.skeletonToken} />
          <span className={styles.skeletonAmount} />
          <span className={styles.skeletonValue} />
        </div>
      ))}
    </div>
  );
}

export default function PortfolioPage() {
  const { address, chain, isConnected } = useAccount();
  const { switchChain, isPending: isSwitching } = useSwitchChain();
  const isBaseSepolia = chain?.id === BASE_SEPOLIA_ID;
  const { data: nativeBalance, isPending: isNativePending, error: nativeError } = useBalance({
    address,
    chainId: BASE_SEPOLIA_ID,
    query: { enabled: Boolean(isConnected && address && isBaseSepolia) },
  });
  const { data: usdcBalance, isPending: isUsdcPending, error: usdcError } = useBalance({
    address,
    token: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
    chainId: BASE_SEPOLIA_ID,
    query: { enabled: Boolean(isConnected && address && isBaseSepolia) },
  });
  const { prices, status: priceStatus, retry } = usePrices();

  const isLoading = isNativePending || isUsdcPending || priceStatus === "loading";
  const ethAmount = nativeBalance
    ? Number(formatUnits(nativeBalance.value, nativeBalance.decimals))
    : 0;
  const usdcAmount = usdcBalance
    ? Number(formatUnits(usdcBalance.value, usdcBalance.decimals))
    : 0;
  const ethPrice = prices.ETH;
  const usdcPrice = prices.USDC;
  const totalValue = (ethPrice ? ethAmount * ethPrice : 0) +
    (usdcPrice ? usdcAmount * usdcPrice : 0);
  const hasHoldings = ethAmount > 0 || usdcAmount > 0;
  const hasUnpricedHoldings = (ethAmount > 0 && !ethPrice) || (usdcAmount > 0 && !usdcPrice);
  const balanceError = nativeError || usdcError;

  return (
    <main className={`container ${styles.page}`}>
      <header className={styles.pageHeader}>
        <div>
          <p className={styles.eyebrow}>Your assets · Base Sepolia</p>
          <h1 className="display">Portfolio</h1>
          <p className="muted">A clear view of your testnet holdings.</p>
        </div>
        {isConnected && isBaseSepolia && (
          <div className={styles.totalCard}>
            <span className={styles.totalLabel}>Total value</span>
            <strong className="mono">
              {isLoading
                ? <span className={styles.skeletonTotal} aria-label="Loading total value" />
                : hasUnpricedHoldings
                  ? "Price unavailable"
                  : formatUsd(totalValue)}
            </strong>
          </div>
        )}
      </header>

      {!isConnected ? (
        <section className={`card ${styles.stateCard}`} aria-labelledby="portfolio-connect-title">
          <span className={styles.stateIcon} aria-hidden="true">◈</span>
          <h2 className="display" id="portfolio-connect-title">Connect your wallet</h2>
          <p className="muted">Connect a wallet to see your ETH and USDC balances on Base Sepolia.</p>
          <WalletButton />
        </section>
      ) : !isBaseSepolia ? (
        <section className={`card ${styles.stateCard}`} aria-labelledby="portfolio-network-title">
          <span className={styles.stateIcon} aria-hidden="true">↗</span>
          <h2 className="display" id="portfolio-network-title">Switch to Base Sepolia</h2>
          <p className="muted">Portfolio balances are read from Base Sepolia. Switch networks to continue.</p>
          <button
            type="button"
            className="btn btn-primary"
            disabled={isSwitching}
            onClick={() => switchChain({ chainId: BASE_SEPOLIA_ID })}
          >
            {isSwitching ? "Switching…" : "Switch network"}
          </button>
        </section>
      ) : (
        <>
          <section className={styles.section} aria-labelledby="portfolio-holdings-title">
            <div className={styles.sectionHeader}>
              <div>
                <h2 className="display" id="portfolio-holdings-title">Holdings</h2>
                <p className="muted">Balances on Base Sepolia, valued in USD.</p>
              </div>
              <span className={styles.networkBadge}>Base Sepolia</span>
            </div>

            <div className={`card ${styles.holdingsCard}`}>
              <div className={styles.holdingHeader} aria-hidden="true">
                <span>Asset</span>
                <span>Amount</span>
                <span>Value</span>
              </div>
              {isLoading ? (
                <SkeletonRows />
              ) : balanceError ? (
                <div className={styles.inlineError} role="alert">
                  Could not load balances. Check your connection and try again.
                </div>
              ) : hasHoldings ? (
                <>
                  {ethAmount > 0 && (
                    <div className={styles.holdingRow}>
                      <div className={styles.asset}>
                        <span className={`${styles.tokenIcon} ${styles.ethIcon}`} aria-hidden="true">Ξ</span>
                        <span><strong>Ethereum</strong><small>ETH</small></span>
                      </div>
                      <span className={`mono ${styles.amount}`}>{formatToken(ethAmount)} ETH</span>
                      <span className={`mono ${styles.value}`}>
                        {ethPrice ? formatUsd(ethAmount * ethPrice) : "Price unavailable"}
                      </span>
                    </div>
                  )}
                  {usdcAmount > 0 && (
                    <div className={styles.holdingRow}>
                      <div className={styles.asset}>
                        <span className={`${styles.tokenIcon} ${styles.usdcIcon}`} aria-hidden="true">$</span>
                        <span><strong>USD Coin</strong><small>USDC</small></span>
                      </div>
                      <span className={`mono ${styles.amount}`}>{formatToken(usdcAmount)} USDC</span>
                      <span className={`mono ${styles.value}`}>
                        {usdcPrice ? formatUsd(usdcAmount * usdcPrice) : "Price unavailable"}
                      </span>
                    </div>
                  )}
                </>
              ) : (
                <div className={styles.emptyHoldings}>
                  <p>No tokens found on Base Sepolia.</p>
                  <Link href="/swap" className={styles.swapLink}>Go to Swap <span aria-hidden="true">→</span></Link>
                </div>
              )}
              {priceStatus === "error" && !isLoading && (
                <div className={styles.priceError} role="status">
                  Market prices are unavailable.
                  <button type="button" onClick={retry}>Try again</button>
                </div>
              )}
            </div>
          </section>

          <section className={styles.section} aria-labelledby="portfolio-history-title">
            <div className={styles.sectionHeader}>
              <div>
                <h2 className="display" id="portfolio-history-title">Transaction History</h2>
                <p className="muted">Recent activity for your connected wallet.</p>
              </div>
            </div>
            <div className={`card ${styles.historyEmpty}`}>
              <span className={styles.historyIcon} aria-hidden="true">↻</span>
              <h3>No transactions yet</h3>
              <p className="muted">Your swap history will appear here.</p>
              <Link href="/swap" className="btn btn-primary">Make your first swap</Link>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
