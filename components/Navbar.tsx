import Link from "next/link";
import WalletButton from "@/components/WalletButton";

export function Logo() {
  return (
    <Link href="/" style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--text)" }}>
      <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="11" fill="var(--accent)" />
        <path d="M5 19 L19 5" stroke="var(--bg)" strokeWidth="2.5" />
      </svg>
      <span className="display" style={{ fontWeight: 700, fontSize: 20 }}>plainswap</span>
    </Link>
  );
}

export default function Navbar() {
  return (
    <nav className="container navbar">
      <div className="navbar-main">
        <Logo />
        <WalletButton />
      </div>
      <div className="navbar-links">
        <Link href="/markets">Markets</Link>
        <Link href="/portfolio">Portfolio</Link>
        <Link href="/swap">Swap</Link>
      </div>
    </nav>
  );
}
