import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({ component: Home });

const STEPS = [
  { key: "men", label: "Men", min: 1, max: 20, step: 1, value: 8 },
  { key: "hours", label: "Hours", min: 4, max: 12, step: 1, value: 8 },
  { key: "pay", label: "Pay", min: 45, max: 80, step: 1, value: 45, prefix: "$" },
  { key: "squares", label: "Squares", min: 1, max: 40, step: 1, value: 16 },
] as const;

function Home() {
  const [values, setValues] = useState<Record<(typeof STEPS)[number]["key"], number>>({
    men: 8,
    hours: 8,
    pay: 45,
    squares: 16,
  });

  return (
    <main className="grid min-h-screen place-items-center bg-[#111] px-5 py-10 text-[#f4f4f4]">
      <div className="w-full max-w-md">
        <h1 className="text-center font-display text-5xl font-medium tracking-tight sm:text-6xl">Sorry - I Died</h1>
        <div className="mt-10 space-y-5">
          {STEPS.map((step) => (
            <label key={step.key} className="block">
              <span className="flex items-baseline justify-between text-sm text-[#c8c8c8]">
                <span>{step.label}</span>
                <span className="tabular-nums text-base text-white">
                  {"prefix" in step ? step.prefix : ""}
                  {values[step.key]}
                </span>
              </span>
              <input
                className="mt-2 w-full accent-[#f4f4f4]"
                type="range"
                min={step.min}
                max={step.max}
                step={step.step}
                value={values[step.key]}
                aria-label={step.label}
                onChange={(event) => setValues((current) => ({ ...current, [step.key]: Number(event.target.value) }))}
              />
            </label>
          ))}
        </div>
        <p className="mt-10 text-center font-display text-3xl tabular-nums">$0.00</p>
        <p className="mt-2 text-center text-sm text-[#c8c8c8]">This copy is dead.</p>
        <p className="mt-6 text-center text-sm">Your copy still works.</p>
      </div>
    </main>
  );
}
