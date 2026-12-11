"use client";
import { useEffect, useMemo, useState } from "react";
import {
  useAccount,
  useBalance,
  useConnect,
  useGasPrice,
  usePublicClient,
  useReadContract,
  useSwitchChain,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { encodeFunctionData, formatUnits, parseUnits } from "viem";
import { TOKENS } from "@/lib/tokens";
import { usePrices } from "@/lib/prices";
import { formatToken, formatUsd } from "@/lib/format";
import TokenSelector, { type SelectableToken } from "@/components/TokenSelector";
import { useMarkets } from "@/lib/markets";
import {
  calculateMinimumOut,
  classifySwapError,
  getSwapTransactionState,
} from "@/lib/swapUtils.mjs";

const FEE = 0.003;
const GAS_UNITS = BigInt(150000);
const BASE_SEPOLIA_ID = 84532;
const WETH_ADDRESS = "0x4200000000000000000000000000000000000006";
const USDC_ADDRESS = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";
const QUOTER_V2_ADDRESS = "0xC5290058841028F1614F3A6F0F5816cAd0df5E27";
const SWAP_ROUTER_ADDRESS = "0x94cC0AaC535CCDB3C01d6787D6413C739ae12bc4";
const POOL_FEE = 3000;

const ERC20_APPROVAL_ABI = [
  {
    type: "function",
    name: "allowance",
    stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "approve",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "value", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const;

const SWAP_ROUTER_ABI = [
  {
    type: "function",
    name: "exactInputSingle",
    stateMutability: "payable",
    inputs: [{
      name: "params",
      type: "tuple",
      components: [
        { name: "tokenIn", type: "address" },
        { name: "tokenOut", type: "address" },
        { name: "fee", type: "uint24" },
        { name: "recipient", type: "address" },
        { name: "amountIn", type: "uint256" },
        { name: "amountOutMinimum", type: "uint256" },
        { name: "sqrtPriceLimitX96", type: "uint160" },
      ],
    }],
    outputs: [{ name: "amountOut", type: "uint256" }],
  },
  {
    type: "function",
    name: "multicall",
    stateMutability: "payable",
    inputs: [{ name: "data", type: "bytes[]" }],
    outputs: [{ name: "results", type: "bytes[]" }],
  },
  {
    type: "function",
    name: "unwrapWETH9",
    stateMutability: "payable",
    inputs: [
      { name: "amountMinimum", type: "uint256" },
      { name: "recipient", type: "address" },
    ],
    outputs: [],
  },
] as const;

const QUOTER_V2_ABI = [
  {
    type: "function",
    name: "quoteExactInputSingle",
    stateMutability: "nonpayable",
    inputs: [
      {
        name: "params",
        type: "tuple",
        components: [
          { name: "tokenIn", type: "address" },
          { name: "tokenOut", type: "address" },
          { name: "amountIn", type: "uint256" },
          { name: "fee", type: "uint24" },
          { name: "sqrtPriceLimitX96", type: "uint160" },
        ],
      },
    ],
    outputs: [
      { name: "amountOut", type: "uint256" },
      { name: "sqrtPriceX96After", type: "uint160" },
      { name: "initializedTicksCrossed", type: "uint32" },
      { name: "gasEstimate", type: "uint256" },
    ],
  },
] as const;

type OnChainQuote =
  | { key: string; status: "ready"; amountOut: bigint }
  | { key: string; status: "error"; message: string }
  | { key: string; status: "loading" };

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 16, fontSize: 14 }}>
      <span className="muted">{label}</span>
      <span className="mono" style={{ textAlign: "right" }}>{value}</span>
    </div>
  );
}

export default function SwapCard() {
  const { address, chain, isConnected } = useAccount();
  const { connect, connectors, isPending } = useConnect();
  const { switchChain } = useSwitchChain();
  const { data: balance, isPending: isNativeBalancePending } = useBalance({
    address,
    query: { enabled: !!address && !!chain },
  });
  const {
    data: usdcBalance,
    isPending: isUsdcBalancePending,
  } = useBalance({
    address,
    token: USDC_ADDRESS,
    chainId: BASE_SEPOLIA_ID,
    query: { enabled: Boolean(address && chain?.id === BASE_SEPOLIA_ID) },
  });
  const { data: gasPrice } = useGasPrice({ query: { enabled: !!chain } });
  const { prices, status, retry } = usePrices();
  const { data: marketCoins = [], isPending: marketCoinsLoading } = useMarkets();
  const publicClient = usePublicClient({ chainId: BASE_SEPOLIA_ID });
  const {
    data: usdcAllowance,
    isPending: isAllowancePending,
    refetch: refetchUsdcAllowance,
  } = useReadContract({
    address: USDC_ADDRESS,
    abi: ERC20_APPROVAL_ABI,
    functionName: "allowance",
    args: address ? [address, SWAP_ROUTER_ADDRESS] : undefined,
    chainId: BASE_SEPOLIA_ID,
    query: { enabled: Boolean(address && chain?.id === BASE_SEPOLIA_ID) },
  });
  const {
    writeContract: writeApproval,
    data: approvalHash,
    error: approvalError,
    isPending: isApprovalPending,
    reset: resetApproval,
  } = useWriteContract();
  const {
    error: approvalReceiptError,
    isLoading: isApprovalConfirming,
    isSuccess: isApprovalConfirmed,
  } = useWaitForTransactionReceipt({
    chainId: BASE_SEPOLIA_ID,
    hash: approvalHash,
    query: { enabled: Boolean(approvalHash) },
  });
  const {
    writeContractAsync: writeSwap,
    data: swapHash,
    error: swapWriteError,
    isPending: isSwapSubmitting,
    reset: resetSwapWrite,
  } = useWriteContract();
  const {
    data: swapReceipt,
    error: swapReceiptError,
    isLoading: isSwapConfirming,
  } = useWaitForTransactionReceipt({
    chainId: BASE_SEPOLIA_ID,
    hash: swapHash,
    query: { enabled: Boolean(swapHash) },
  });

  const [fromKey, setFromKey] = useState("ETH");
  const [toKey, setToKey] = useState("USDC");
  const [amount, setAmount] = useState("");
  const [flips, setFlips] = useState(0);
  const [phase, setPhase] = useState<"form" | "review" | "running" | "done" | "error">("form");
  const [swapError, setSwapError] = useState<unknown>(null);
  const [quoteRetry, setQuoteRetry] = useState(0);
  const [onChainQuote, setOnChainQuote] = useState<OnChainQuote | null>(null);
  const [slippageSelection, setSlippageSelection] = useState("0.5");
  const [customSlippage, setCustomSlippage] = useState("0.75");

  useEffect(() => {
    if (isApprovalConfirmed) void refetchUsdcAllowance();
  }, [isApprovalConfirmed, refetchUsdcAllowance]);

  const selectorTokens = useMemo(() => {
    const firstCoinBySymbol = new Map<string, (typeof marketCoins)[number]>();
    for (const coin of marketCoins) {
      const symbol = coin.symbol.toUpperCase();
      if (!firstCoinBySymbol.has(symbol)) firstCoinBySymbol.set(symbol, coin);
    }

    const availableTokens: SelectableToken[] = TOKENS.map((token) => {
      const marketCoin = firstCoinBySymbol.get(token.symbol);
      return {
        key: token.symbol,
        symbol: token.symbol,
        name: marketCoin?.name ?? token.name,
        color: token.color,
        image: marketCoin?.image,
        availableOnTestnet: true,
      };
    });
    const primaryCoinIds = new Set([...firstCoinBySymbol.values()].map((coin) => coin.id));
    const viewOnlyTokens: SelectableToken[] = marketCoins
      .filter((coin) => {
        const available = TOKENS.some((token) => token.symbol === coin.symbol.toUpperCase());
        return !available || !primaryCoinIds.has(coin.id);
      })
      .map((coin) => ({
        key: coin.id,
        symbol: coin.symbol.toUpperCase(),
        name: coin.name,
        color: "#59616C",
        image: coin.image,
        availableOnTestnet: false,
      }));

    return [...availableTokens, ...viewOnlyTokens];
  }, [marketCoins]);
  const selectedFrom = selectorTokens.find((token) => token.key === fromKey) ?? selectorTokens[0];
  const selectedTo = selectorTokens.find((token) => token.key === toKey) ?? selectorTokens[1];
  const from = selectedFrom.symbol;
  const to = selectedTo.symbol;
  const unsupportedToken = !selectedFrom.availableOnTestnet || !selectedTo.availableOnTestnet;

  const amt = parseFloat(amount) || 0;
  const isUsdcEthPair = from === "USDC" && to === "ETH";
  const isUsdcApprovalRoute = isUsdcEthPair && chain?.id === BASE_SEPOLIA_ID;
  const usdcHasValidPrecision = (amount.split(".")[1]?.length ?? 0) <= 6;
  const isEthUsdcPair = (from === "ETH" && to === "USDC") || isUsdcEthPair;
  const approvalAmount = isUsdcApprovalRoute && amt > 0 && usdcHasValidPrecision
    ? parseUnits(amount, 6)
    : undefined;
  const allowanceSufficient = approvalAmount !== undefined &&
    usdcAllowance !== undefined &&
    usdcAllowance >= approvalAmount;
  const approvalInProgress = isApprovalPending || isApprovalConfirming;
  const approvalStatus = allowanceSufficient
    ? "Approved"
    : approvalInProgress
      ? "Approving…"
      : approvalReceiptError || approvalError
        ? "Approval failed"
        : isAllowancePending
          ? "Checking approval…"
          : "Needs Approval";
  const amountInRaw = isEthUsdcPair && amt > 0 && (from === "ETH" || usdcHasValidPrecision)
    ? parseUnits(amount, from === "ETH" ? 18 : 6)
    : undefined;
  const quoteAmountKey = `${chain?.id ?? "no-chain"}:${from}:${to}:${amount}:${quoteRetry}`;

  useEffect(() => {
    if (
      !chain ||
      chain.id !== BASE_SEPOLIA_ID ||
      !publicClient ||
      !isEthUsdcPair ||
      !amount ||
      !Number.isFinite(amt) ||
      amt <= 0
    ) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      setOnChainQuote({ key: quoteAmountKey, status: "loading" });
      try {
        const tokenIn = from === "ETH" ? WETH_ADDRESS : USDC_ADDRESS;
        const tokenOut = to === "ETH" ? WETH_ADDRESS : USDC_ADDRESS;
        const tokenInDecimals = from === "ETH" ? 18 : 6;
        const amountIn = parseUnits(amount, tokenInDecimals);
        const quote = await publicClient.readContract({
          address: QUOTER_V2_ADDRESS,
          abi: QUOTER_V2_ABI,
          functionName: "quoteExactInputSingle",
          args: [{
            tokenIn,
            tokenOut,
            amountIn,
            fee: POOL_FEE,
            sqrtPriceLimitX96: BigInt(0),
          }],
        });
        if (cancelled) return;
        setOnChainQuote({ key: quoteAmountKey, status: "ready", amountOut: quote[0] });
      } catch (error) {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : "The on-chain quote is unavailable.";
        setOnChainQuote({ key: quoteAmountKey, status: "error", message });
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [amount, amt, chain, from, isEthUsdcPair, publicClient, quoteAmountKey, to]);

  const pIn = selectedFrom.availableOnTestnet ? prices[from] : 0;
  const pOut = selectedTo.availableOnTestnet ? prices[to] : 0;
  const out = !unsupportedToken && pIn && pOut ? ((amt * pIn) / pOut) * (1 - FEE) : 0;
  const matchingOnChainQuote = onChainQuote?.key === quoteAmountKey ? onChainQuote : null;
  const actualOutDecimals = to === "ETH" ? 18 : 6;
  const actualOut = matchingOnChainQuote?.status === "ready"
    ? Number(formatUnits(matchingOnChainQuote.amountOut, actualOutDecimals))
    : null;
  const slippageInput = slippageSelection === "custom" ? customSlippage : slippageSelection;
  const slippagePercent = Number(slippageInput);
  const slippageValid = Number.isFinite(slippagePercent) && slippagePercent >= 0.01 && slippagePercent <= 50;
  const slippageBps = slippageValid ? Math.round(slippagePercent * 100) : 0;
  const minimumOutRaw = slippageValid && matchingOnChainQuote?.status === "ready"
    ? calculateMinimumOut(matchingOnChainQuote.amountOut, slippageBps)
    : null;
  const minimumReceived = !slippageValid
    ? null
    : isEthUsdcPair && chain?.id === BASE_SEPOLIA_ID
      ? minimumOutRaw === null ? null : Number(formatUnits(minimumOutRaw, actualOutDecimals))
      : out * (1 - slippagePercent / 100);
  const actualSwapPrice = actualOut !== null && amt > 0
    ? actualOut / amt
    : null;
  const marketPrice = pIn && pOut ? pIn / pOut : null;
  const ethBal = balance ? Number(formatUnits(balance.value, balance.decimals)) : null;
  const usdcBal = usdcBalance ? Number(formatUnits(usdcBalance.value, usdcBalance.decimals)) : null;
  const inputBalancePending = from === "ETH" ? isNativeBalancePending : isUsdcBalancePending;
  const insufficientTokenBalance = amountInRaw !== undefined && (
    from === "ETH"
      ? balance !== undefined && amountInRaw > balance.value
      : usdcBalance !== undefined && amountInRaw > usdcBalance.value
  );
  const insufficient = insufficientTokenBalance;
  const feeEth = gasPrice ? Number(formatUnits(gasPrice * GAS_UNITS, 18)) : null;
  const transactionState = getSwapTransactionState({
    isSubmitting: isSwapSubmitting,
    hash: swapHash,
    isConfirming: isSwapConfirming,
    receiptStatus: swapReceipt?.status,
    error: swapError ?? swapWriteError ?? swapReceiptError ?? undefined,
  });
  const transactionFailed = [
    "rejected",
    "wrong-network",
    "insufficient-balance",
    "reverted",
    "failed",
  ].includes(transactionState);
  const displayPhase = phase === "running"
    ? transactionState === "success"
      ? "done"
      : transactionFailed
        ? "error"
        : "running"
    : phase;
  const transactionErrorMessage = swapError || swapWriteError || swapReceiptError
    ? classifySwapError(swapError ?? swapWriteError ?? swapReceiptError).message
    : transactionState === "reverted"
      ? classifySwapError(new Error("transaction reverted")).message
      : "Could not submit or confirm the swap. Please try again.";

  function onAmount(v: string) {
    const clean = v.replace(",", ".");
    if (/^\d*\.?\d{0,8}$/.test(clean)) setAmount(clean);
  }
  function pickFrom(key: string) {
    if (key === toKey) setToKey(fromKey);
    setFromKey(key);
  }
  function pickTo(key: string) {
    if (key === fromKey) setFromKey(toKey);
    setToKey(key);
  }
  function flip() {
    setFromKey(toKey);
    setToKey(fromKey);
    setFlips((n) => n + 1);
  }
  function handleConnect() {
    if (!("ethereum" in window)) {
      window.open("https://metamask.io/download/", "_blank", "noopener");
      return;
    }
    connect({ connector: connectors[0] });
  }
  function approveUsdcExactAmount() {
    if (!isUsdcApprovalRoute || approvalAmount === undefined || approvalInProgress) return;
    resetApproval();
    writeApproval({
      address: USDC_ADDRESS,
      abi: ERC20_APPROVAL_ABI,
      functionName: "approve",
      args: [SWAP_ROUTER_ADDRESS, approvalAmount],
      chainId: BASE_SEPOLIA_ID,
    });
  }
  async function executeSwap() {
    if (!address || !isConnected) {
      setSwapError(new Error("Wallet not connected"));
      setPhase("error");
      return;
    }
    if (chain?.id !== BASE_SEPOLIA_ID) {
      setSwapError(new Error("Wrong network"));
      setPhase("error");
      return;
    }
    if (
      !publicClient ||
      !isEthUsdcPair ||
      amountInRaw === undefined ||
      minimumOutRaw === null ||
      matchingOnChainQuote?.status !== "ready"
    ) {
      setSwapError(new Error("The current on-chain quote is unavailable"));
      setPhase("error");
      return;
    }
    if (isUsdcApprovalRoute && !allowanceSufficient) {
      setSwapError(new Error("USDC approval is required"));
      setPhase("error");
      return;
    }

    setSwapError(null);
    resetSwapWrite();
    setPhase("running");

    try {
      const swapParams = {
        tokenIn: from === "ETH" ? WETH_ADDRESS : USDC_ADDRESS,
        tokenOut: to === "ETH" ? WETH_ADDRESS : USDC_ADDRESS,
        fee: POOL_FEE,
        recipient: to === "ETH" ? SWAP_ROUTER_ADDRESS : address,
        amountIn: amountInRaw,
        amountOutMinimum: minimumOutRaw,
        sqrtPriceLimitX96: BigInt(0),
      } as const;
      const swapCall = encodeFunctionData({
        abi: SWAP_ROUTER_ABI,
        functionName: "exactInputSingle",
        args: [swapParams],
      });
      const unwrapCall = encodeFunctionData({
        abi: SWAP_ROUTER_ABI,
        functionName: "unwrapWETH9",
        args: [minimumOutRaw, address],
      });
      const multicallCalls = [swapCall, unwrapCall] as const;
      const value = from === "ETH" ? amountInRaw : BigInt(0);
      const data = to === "ETH"
        ? encodeFunctionData({
            abi: SWAP_ROUTER_ABI,
            functionName: "multicall",
            args: [multicallCalls],
          })
        : swapCall;

      const nativeBalance = await publicClient.getBalance({ address });
      const tokenBalance = from === "ETH"
        ? nativeBalance
        : await publicClient.readContract({
            address: USDC_ADDRESS,
            abi: ERC20_APPROVAL_ABI,
            functionName: "balanceOf",
            args: [address],
          });
      if (tokenBalance < amountInRaw) {
        throw new Error("Insufficient token balance");
      }

      const [estimatedGas, currentGasPrice] = await Promise.all([
        publicClient.estimateGas({
          account: address,
          to: SWAP_ROUTER_ADDRESS,
          data,
          value,
        }),
        publicClient.getGasPrice(),
      ]);
      const requiredNativeBalance = value + estimatedGas * currentGasPrice;
      if (nativeBalance < requiredNativeBalance) {
        throw new Error("Insufficient funds for gas and transaction value");
      }

      if (to === "ETH") {
        await writeSwap({
          address: SWAP_ROUTER_ADDRESS,
          abi: SWAP_ROUTER_ABI,
          functionName: "multicall",
          args: [multicallCalls],
          chainId: BASE_SEPOLIA_ID,
        });
      } else {
        await writeSwap({
          address: SWAP_ROUTER_ADDRESS,
          abi: SWAP_ROUTER_ABI,
          functionName: "exactInputSingle",
          args: [swapParams],
          chainId: BASE_SEPOLIA_ID,
          value,
        });
      }
    } catch (error) {
      setSwapError(error);
      setPhase("error");
    }
  }
  function reset() {
    resetSwapWrite();
    setSwapError(null);
    setPhase("form");
    setAmount("");
  }

  let label = "Review swap";
  let disabled = false;
  let action: () => void = () => setPhase("review");
  if (!isConnected) {
    label = isPending ? "Check your wallet…" : "Connect wallet";
    disabled = isPending;
    action = handleConnect;
  } else if (unsupportedToken) {
    label = "Mainnet only · View only";
    disabled = true;
  } else if (!isEthUsdcPair) {
    label = "WETH/USDC only · Base Sepolia";
    disabled = true;
  } else if (!chain || chain.id !== BASE_SEPOLIA_ID) {
    label = "Switch to Base Sepolia";
    action = () => switchChain({ chainId: BASE_SEPOLIA_ID });
  } else if (status === "error") {
    label = "Prices unavailable";
    disabled = true;
  } else if (status === "loading") {
    label = "Loading prices…";
    disabled = true;
  } else if (!slippageValid) {
    label = "Check slippage tolerance";
    disabled = true;
  } else if (amt <= 0) {
    label = "Enter an amount";
    disabled = true;
  } else if (matchingOnChainQuote?.status !== "ready") {
    label = matchingOnChainQuote?.status === "error"
      ? "On-chain quote unavailable"
      : "Loading on-chain quote…";
    disabled = true;
  } else if (inputBalancePending) {
    label = "Checking balance…";
    disabled = true;
  } else if (insufficient) {
    label = `Not enough ${from}`;
    disabled = true;
  } else if (isUsdcApprovalRoute && !allowanceSufficient) {
    label = approvalInProgress
      ? "Approving…"
      : isAllowancePending
        ? "Checking approval…"
        : "Needs Approval";
    disabled = approvalInProgress || isAllowancePending || approvalAmount === undefined;
    action = approveUsdcExactAmount;
  }

  const box: React.CSSProperties = { background: "var(--raised)", border: "1px solid var(--border)", borderRadius: 16, padding: 16 };
  const tokenBalances = { ETH: ethBal, USDC: usdcBal };

  const summary = minimumReceived === null
    ? `You pay ${formatToken(amt)} ${from}. The minimum received is waiting for the on-chain quote.`
    : `You pay ${formatToken(amt)} ${from} and get about ${formatToken(actualOut ?? out)} ${to}. You will get at least ${formatToken(minimumReceived)} ${to}, with ${slippagePercent}% slippage tolerance.`;

  return (
    <div style={{ maxWidth: 480, margin: "0 auto", display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <h1 className="display" style={{ fontSize: 28, margin: 0 }}>Swap</h1>
        <span className="pill" style={{ color: "var(--warn)", borderColor: "var(--warn)" }}>Testnet · no real funds</span>
      </div>

      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 8, padding: 16 }}>
        <div style={box}>
          <div className="muted" style={{ fontSize: 13, marginBottom: 8 }}>You pay</div>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <input
              className="mono"
              aria-label="Amount to pay"
              inputMode="decimal"
              placeholder="0"
              value={amount}
              onChange={(e) => onAmount(e.target.value)}
              style={{ flex: 1, minWidth: 0, background: "transparent", border: 0, outline: "none", color: "var(--text)", fontSize: 28 }}
            />
            <TokenSelector value={selectedFrom} tokens={selectorTokens} isConnected={isConnected} isLoadingTokens={marketCoinsLoading} balances={tokenBalances} onChange={pickFrom} />
          </div>
          <div className="muted mono" style={{ fontSize: 13, marginTop: 8, display: "flex", justifyContent: "space-between" }}>
            <span>{!unsupportedToken && pIn ? `≈ ${formatUsd(amt * pIn)}` : "—"}</span>
            {fromKey === "ETH" && ethBal !== null && (
              <button
                className="muted"
                style={{ background: "none", border: 0, cursor: "pointer", font: "inherit" }}
                onClick={() => onAmount(String(Math.max(ethBal - (feeEth ?? 0) * 2, 0)))}
              >
                Balance: {formatToken(ethBal)} · Max
              </button>
            )}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "center", margin: "-22px 0", position: "relative", zIndex: 1 }}>
          <button
            className="btn"
            aria-label="Flip tokens"
            onClick={flip}
            style={{ width: 44, height: 44, padding: 0, background: "var(--surface)", borderRadius: 14, transition: "transform .25s ease", transform: `rotate(${flips * 180}deg)` }}
          >
            ↓
          </button>
        </div>

        <div style={box}>
          <div className="muted" style={{ fontSize: 13, marginBottom: 8 }}>You get (estimated)</div>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            {unsupportedToken ? (
              <p className="token-unavailable-note">This coin is mainnet-only, so it has no testnet quote.</p>
            ) : (
              <div className="mono" style={{ flex: 1, minWidth: 0, fontSize: 28, color: amt > 0 ? "var(--text)" : "var(--muted)", overflow: "hidden", textOverflow: "ellipsis" }}>
                {amt > 0 ? formatToken(out) : "0"}
              </div>
            )}
            <TokenSelector value={selectedTo} tokens={selectorTokens} isConnected={isConnected} isLoadingTokens={marketCoinsLoading} balances={tokenBalances} onChange={pickTo} />
          </div>
          <div className="muted mono" style={{ fontSize: 13, marginTop: 8 }}>{!unsupportedToken && pOut ? `≈ ${formatUsd(out * pOut)}` : "—"}</div>
        </div>

        {isEthUsdcPair && chain?.id === BASE_SEPOLIA_ID && (
          <div style={{ ...box, display: "flex", flexDirection: "column", gap: 10 }}>
            <Row
              label="Market Price"
              value={marketPrice !== null
                ? `1 ${from} ≈ ${formatToken(marketPrice)} ${to}`
                : "Loading market price…"}
            />
            <Row
              label="Actual Swap Price"
              value={actualSwapPrice !== null
                ? `1 ${from} ≈ ${formatToken(actualSwapPrice)} ${to}`
                : matchingOnChainQuote?.status === "error"
                  ? "Unavailable"
                  : amt > 0
                    ? "Loading on-chain quote…"
                    : "Enter an amount"}
            />
            {matchingOnChainQuote?.status === "error" && (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <span style={{ color: "var(--down)", fontSize: 13 }}>
                  Could not fetch the on-chain quote.
                </span>
                <button
                  type="button"
                  className="btn"
                  style={{ height: 36, flex: "none" }}
                  onClick={() => setQuoteRetry((value) => value + 1)}
                >
                  Try quote again
                </button>
              </div>
            )}
          </div>
        )}

        <fieldset style={{ ...box, display: "flex", flexDirection: "column", gap: 10, margin: 0 }}>
          <legend className="muted" style={{ padding: "0 6px", fontSize: 13 }}>Slippage tolerance</legend>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            {["0.1", "0.5", "1"].map((value) => (
              <button
                type="button"
                key={value}
                className={`btn${slippageSelection === value ? " market-filter is-active" : ""}`}
                aria-pressed={slippageSelection === value}
                onClick={() => setSlippageSelection(value)}
                style={{ height: 36, padding: "0 14px", fontSize: 13 }}
              >
                {value}%
              </button>
            ))}
            <button
              type="button"
              className={`btn${slippageSelection === "custom" ? " market-filter is-active" : ""}`}
              aria-pressed={slippageSelection === "custom"}
              onClick={() => setSlippageSelection("custom")}
              style={{ height: 36, padding: "0 14px", fontSize: 13 }}
            >
              Custom
            </button>
            {slippageSelection === "custom" && (
              <label className="mono" style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--text)", fontSize: 13 }}>
                <span className="sr-only">Custom slippage percentage, 0.01 to 50</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  max="50"
                  step="0.01"
                  value={customSlippage}
                  aria-invalid={!slippageValid}
                  onChange={(event) => setCustomSlippage(event.target.value)}
                  style={{ width: 76, height: 36, padding: "0 8px", border: "1px solid var(--border)", borderRadius: 8, background: "var(--surface)", color: "var(--text)", font: "inherit" }}
                />
                %
              </label>
            )}
          </div>
          {!slippageValid && (
            <span role="alert" style={{ color: "var(--down)", fontSize: 12 }}>
              Enter a slippage tolerance from 0.01% to 50%.
            </span>
          )}
          <Row
            label="Minimum Received"
            value={minimumReceived !== null
              ? `${formatToken(minimumReceived)} ${to}`
              : matchingOnChainQuote?.status === "error"
                ? "On-chain quote unavailable"
                : isEthUsdcPair && chain?.id === BASE_SEPOLIA_ID
                  ? "Waiting for on-chain quote…"
                  : "—"}
          />
        </fieldset>

        {isUsdcEthPair && (
          <div style={{ ...box, display: "flex", flexDirection: "column", gap: 10 }}>
            <Row label="Token approval" value={isUsdcApprovalRoute ? approvalStatus : "Base Sepolia required"} />
            {isUsdcApprovalRoute && approvalAmount !== undefined && (
              <p className="muted" style={{ margin: 0, fontSize: 12, lineHeight: 1.5 }}>
                Approves exactly {amount} USDC for the Uniswap router. No unlimited allowance.
              </p>
            )}
            {isUsdcApprovalRoute && amount && !usdcHasValidPrecision && (
              <p role="alert" style={{ margin: 0, color: "var(--down)", fontSize: 12 }}>
                USDC supports up to 6 decimal places.
              </p>
            )}
            {!isUsdcApprovalRoute && (
              <p className="muted" style={{ margin: 0, fontSize: 12, lineHeight: 1.5 }}>
                The USDC/WETH route and its token approval are available on Base Sepolia.
              </p>
            )}
            {isUsdcApprovalRoute && isApprovalConfirmed && !allowanceSufficient && (
              <p className="muted" role="status" style={{ margin: 0, fontSize: 12 }}>
                Approval confirmed. Refreshing allowance…
              </p>
            )}
            {(approvalError || approvalReceiptError) && (
              <p role="alert" style={{ margin: 0, color: "var(--down)", fontSize: 12, lineHeight: 1.5 }}>
                {approvalError?.message ?? approvalReceiptError?.message ?? "USDC approval failed."}
              </p>
            )}
          </div>
        )}

        {status === "error" && (
          <div style={{ ...box, borderColor: "var(--down)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <span style={{ color: "var(--down)", fontSize: 14 }}>Could not load prices.</span>
            <button className="btn" style={{ height: 36 }} onClick={retry}>Try again</button>
          </div>
        )}

        <button className="btn btn-primary" style={{ height: 56, width: "100%", marginTop: 8, fontSize: 17 }} disabled={disabled} onClick={action}>
          {label}
        </button>
      </div>

      {amt > 0 && !insufficient && status === "ready" && (
        <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>{summary}</p>
      )}

      {displayPhase !== "form" && (
        <div role="dialog" aria-modal="true" aria-label="Swap review" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.65)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 50 }}>
          <div className="card" style={{ width: "100%", maxWidth: 440, display: "flex", flexDirection: "column", gap: 16 }}>
            {displayPhase === "review" && (
              <>
                <h2 className="display" style={{ margin: 0, fontSize: 22 }}>Review swap</h2>
                <p style={{ margin: 0, lineHeight: 1.6 }}>{summary}</p>
                {chain?.id !== BASE_SEPOLIA_ID && (
                  <div role="alert" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: 12, border: "1px solid var(--warn)", borderRadius: 12 }}>
                    <span style={{ color: "var(--warn)", fontSize: 13 }}>Wrong network. Switch to Base Sepolia to swap.</span>
                    <button className="btn" style={{ height: 36, flex: "none" }} onClick={() => switchChain({ chainId: BASE_SEPOLIA_ID })}>
                      Switch
                    </button>
                  </div>
                )}
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <Row label="Rate" value={`1 ${from} ≈ ${formatToken(pIn / pOut)} ${to}`} />
                  {isEthUsdcPair && (
                    <>
                      <Row
                        label="Market Price"
                        value={marketPrice !== null
                          ? `1 ${from} ≈ ${formatToken(marketPrice)} ${to}`
                          : "Unavailable"}
                      />
                      <Row
                        label="Actual Swap Price"
                        value={actualSwapPrice !== null
                          ? `1 ${from} ≈ ${formatToken(actualSwapPrice)} ${to}`
                          : "Unavailable"}
                      />
                    </>
                  )}
                  <Row label="Service fee (0.3%)" value={`${formatToken(amt * FEE)} ${from}`} />
                  <Row label="Network fee" value={feeEth !== null ? `≈ ${formatToken(feeEth)} ETH` : "—"} />
                  <Row
                    label="Minimum received"
                    value={minimumReceived !== null
                      ? `${formatToken(minimumReceived)} ${to}`
                      : matchingOnChainQuote?.status === "error"
                        ? "On-chain quote unavailable"
                        : "Waiting for on-chain quote"}
                  />
                </div>
                <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                  This sends a real testnet transaction on Base Sepolia. Confirm the exact-input swap in your wallet.
                </p>
                <div style={{ display: "flex", gap: 12 }}>
                  <button className="btn" style={{ flex: 1 }} onClick={() => setPhase("form")}>Cancel</button>
                  <button
                    className="btn btn-primary"
                    style={{ flex: 1 }}
                    disabled={
                      chain?.id !== BASE_SEPOLIA_ID ||
                      !isConnected ||
                      !isEthUsdcPair ||
                      amountInRaw === undefined ||
                      minimumOutRaw === null ||
                      matchingOnChainQuote?.status !== "ready" ||
                      inputBalancePending ||
                      insufficient ||
                      (isUsdcApprovalRoute && !allowanceSufficient)
                    }
                    onClick={() => void executeSwap()}
                  >
                    Confirm swap
                  </button>
                </div>
              </>
            )}

            {displayPhase === "running" && (
              <>
                <h2 className="display" style={{ margin: 0, fontSize: 22 }}>
                  {transactionState === "submitting" ? "Confirm in your wallet" : "Swap in progress"}
                </h2>
                <p className="muted" role="status" style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>
                  {transactionState === "submitting"
                    ? "Waiting for your wallet to submit the transaction…"
                    : swapHash
                      ? "Transaction submitted. Waiting for Base Sepolia to confirm it…"
                      : "Checking balances and estimating the network fee…"}
                </p>
                {swapHash && (
                  <a
                    className="wallet-get-wallet"
                    href={`https://sepolia.basescan.org/tx/${swapHash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    View transaction on Basescan ↗
                  </a>
                )}
              </>
            )}

            {displayPhase === "done" && (
              <>
                <div style={{ width: 56, height: 56, borderRadius: "50%", background: "var(--up)", color: "var(--bg)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 28, alignSelf: "center" }}>✓</div>
                <h2 className="display" style={{ margin: 0, fontSize: 22, textAlign: "center" }}>Swap confirmed</h2>
                <p style={{ margin: 0, textAlign: "center", lineHeight: 1.6 }}>Your transaction was confirmed on Base Sepolia.</p>
                {swapHash && (
                  <a
                    className="wallet-get-wallet"
                    href={`https://sepolia.basescan.org/tx/${swapHash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ textAlign: "center" }}
                  >
                    View transaction on Basescan ↗
                  </a>
                )}
                <button className="btn btn-primary" onClick={reset}>Swap again</button>
              </>
            )}

            {displayPhase === "error" && (
              <>
                <h2 className="display" style={{ margin: 0, fontSize: 22 }}>Swap not completed</h2>
                <p role="alert" style={{ margin: 0, color: "var(--down)", lineHeight: 1.6 }}>{transactionErrorMessage}</p>
                {swapHash && (
                  <a
                    className="wallet-get-wallet"
                    href={`https://sepolia.basescan.org/tx/${swapHash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    View transaction on Basescan ↗
                  </a>
                )}
                {transactionState === "wrong-network" && (
                  <button className="btn" onClick={() => switchChain({ chainId: BASE_SEPOLIA_ID })}>
                    Switch to Base Sepolia
                  </button>
                )}
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    if (swapHash) {
                      reset();
                    } else {
                      resetSwapWrite();
                      setSwapError(null);
                      setPhase("review");
                    }
                  }}
                >
                  {swapHash ? "Close" : "Try again"}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
