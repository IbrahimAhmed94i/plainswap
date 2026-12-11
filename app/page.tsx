import Link from "next/link";

const features = [
  { title: "Plain-English summaries", body: "Every swap is explained in one sentence: what you pay, what you get and the fee. No jargon." },
  { title: "Prices that update live", body: "Market prices stream in every second, so the number you see is the number you get." },
  { title: "Your wallet, your way", body: "Connect MetaMask, Coinbase Wallet or the MetaMask mobile app, and switch networks in one tap." },
];

export default function Home() {
  return (
    <main className="container" style={{ display: "flex", flexDirection: "column", gap: 96, paddingTop: 64, paddingBottom: 96 }}>
      <section style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 24 }}>
        <span className="pill">Live prices · Browser and in-app wallets · Testnet swaps</span>
        <h1 className="display" style={{ margin: 0, maxWidth: 900, fontSize: "clamp(40px, 7vw, 64px)", lineHeight: 1.08 }}>
          Swap tokens without the confusion.
        </h1>
        <p className="muted" style={{ margin: 0, maxWidth: 620, fontSize: 19, lineHeight: 1.55 }}>
          Plainswap tells you, in plain English, what you pay, what you get and what it costs, before you sign anything.
        </p>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", justifyContent: "center" }}>
          <Link href="/swap" className="btn btn-primary">Start swapping</Link>
          <Link href="/markets" className="btn">See live markets</Link>
        </div>
      </section>
      <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 16 }}>
        {features.map((f) => (
          <div key={f.title} className="card">
            <h3 style={{ margin: "0 0 12px", fontSize: 20 }}>{f.title}</h3>
            <p className="muted" style={{ margin: 0, lineHeight: 1.55 }}>{f.body}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
