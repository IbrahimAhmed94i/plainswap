import SwapCard from "@/components/SwapCard";

export const metadata = { title: "Swap · Plainswap" };

export default function Page() {
  return (
    <main className="container" style={{ paddingTop: 32, paddingBottom: 96 }}>
      <SwapCard />
    </main>
  );
}
