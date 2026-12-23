import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({ component: Home });

const EACH = 2;
const BUCKS = 400;

function Home() {
  const [donkeys, setDonkeys] = useState(8);
  const total = donkeys * EACH;
  const bucks = donkeys * BUCKS;
  const rate = bucks / total;

  return (
    <main className="grid min-h-screen place-items-center bg-[#1a140c] px-5 py-10 text-[#f6efe4]">
      <div className="w-full max-w-md text-center">
        <h1 className="font-display text-4xl font-medium tracking-tight sm:text-5xl">Cantaloupe counter</h1>
        <p className="mt-4 text-sm leading-6 text-[#d9cbb8]">Each donkey needs two cantaloupes a day and costs 400 Donkey Bucks.</p>

        <label className="mt-10 block text-left">
          <span className="flex items-baseline justify-between text-sm">
            <span>Donkeys</span>
            <span className="tabular-nums text-base">{donkeys}</span>
          </span>
          <input
            className="mt-2 w-full accent-[#e7a04a]"
            type="range"
            min={1}
            max={40}
            step={1}
            value={donkeys}
            aria-label="Donkeys"
            onChange={(event) => setDonkeys(Number(event.target.value))}
          />
        </label>

        <p className="mt-10 font-display text-6xl tabular-nums text-[#e7a04a]">{total}</p>
        <p className="mt-3 text-sm text-[#d9cbb8]">
          {donkeys} {donkeys === 1 ? "donkey" : "donkeys"} × {EACH} = {total} cantaloupes a day.
        </p>
        <p className="mt-8 font-display text-4xl tabular-nums">{bucks.toLocaleString("en-US")}</p>
        <p className="mt-2 text-sm text-[#d9cbb8]">
          {donkeys} × {BUCKS} = {bucks.toLocaleString("en-US")} Donkey Bucks a day.
        </p>
        <p className="mt-8 font-display text-5xl tabular-nums text-[#f3d7a1]">{rate.toLocaleString("en-US")}</p>
        <p className="mt-2 text-sm text-[#d9cbb8]">
          {bucks.toLocaleString("en-US")} ÷ {total} = {rate.toLocaleString("en-US")} Donkey Bucks per cantaloupe.
        </p>
        <p className="mt-1 text-xs tracking-[0.14em] text-[#b9a88f] uppercase">Cash rate</p>
      </div>
    </main>
  );
}
