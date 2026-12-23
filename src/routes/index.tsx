import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({ component: Home });

const HOURS = 8;
const PAY = 45;
const THEIRS = 175;

type StepKey = "people" | "hours" | "pay" | "finished";

const STEPS: { key: StepKey; label: string; min: number; max: number; prefix?: string }[] = [
  { key: "people", label: "People", min: 1, max: 20 },
  { key: "hours", label: "Hours", min: 4, max: 12 },
  { key: "pay", label: "Pay", min: 45, max: 80, prefix: "$" },
  { key: "finished", label: "Finished", min: 1, max: 40 },
];

function money(value: number) {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

function Home() {
  const [round, setRound] = useState<1 | 2 | 3 | 4>(1);
  const [people, setPeople] = useState(8);
  const [finished, setFinished] = useState(16);
  const [shown, setShown] = useState(false);

  const day = people * HOURS * PAY;
  const each = day / finished;
  const cheaper = each < THEIRS;
  const values: Record<StepKey, number> = { people, hours: HOURS, pay: PAY, finished };

  function setStep(key: StepKey, value: number) {
    if (key === "people") setPeople(value);
    if (key === "finished") setFinished(value);
  }

  function unlocked(key: StepKey) {
    if (round === 2 && key === "finished") return true;
    if (round === 3 && key === "people") return true;
    return false;
  }

  const prompt =
    round === 1
      ? "8 people work 8 hours at $45. They finish 16. What does one cost?"
      : round === 2
        ? "Someone else charges $175 each. Change how many get finished until you cost less."
        : round === 3
          ? "Finished is stuck at 16. Use fewer people until you cost less."
          : "The day has a price. How many you finish splits it. Fewer people does too.";

  return (
    <main className="grid min-h-screen place-items-center bg-[#111] px-5 py-8 text-[#f4f4f4]">
      <div className="w-full max-w-md">
        <p className="text-center text-xs tracking-[0.18em] text-[#9a9a9a] uppercase">
          {round < 4 ? `Round ${round} of 3` : "Done"}
        </p>
        <h1 className="mt-3 text-center font-display text-4xl font-medium tracking-tight sm:text-5xl">Price one</h1>
        <p className="mt-4 text-center text-sm leading-6 text-[#d0d0d0]">{prompt}</p>

        <div className="mt-8 space-y-4">
          {STEPS.map((step) => {
            const open = unlocked(step.key);
            return (
              <label key={step.key} className={open ? "block" : "block opacity-40"}>
                <span className="flex items-baseline justify-between text-sm">
                  <span>{step.label}</span>
                  <span className="tabular-nums">
                    {step.prefix}
                    {values[step.key]}
                  </span>
                </span>
                <input
                  className="mt-2 w-full accent-white disabled:cursor-not-allowed"
                  type="range"
                  min={step.min}
                  max={step.max}
                  step={1}
                  value={values[step.key]}
                  disabled={!open}
                  aria-label={step.label}
                  onChange={(event) => setStep(step.key, Number(event.target.value))}
                />
              </label>
            );
          })}
        </div>

        <div className="mt-8 text-center">
          {round === 1 && !shown ? (
            <button
              type="button"
              className="rounded-full bg-white px-5 py-2 text-sm font-medium text-[#111]"
              onClick={() => setShown(true)}
            >
              What does one cost?
            </button>
          ) : null}

          {round === 1 && shown ? (
            <>
              <p className="font-display text-4xl tabular-nums">{money(180)}</p>
              <p className="mt-2 text-sm text-[#c8c8c8]">8 × 8 × $45 = $2,880. $2,880 ÷ 16 = $180 each.</p>
              <button
                type="button"
                className="mt-5 rounded-full bg-white px-5 py-2 text-sm font-medium text-[#111]"
                onClick={() => setRound(2)}
              >
                Next
              </button>
            </>
          ) : null}

          {round === 2 || round === 3 ? (
            <>
              <p className={`font-display text-4xl tabular-nums ${cheaper ? "text-[#9ddeb5]" : "text-[#e07a7a]"}`}>{money(each)}</p>
              <p className="mt-2 text-sm text-[#c8c8c8]">
                {money(day)} for the day. Theirs is {money(THEIRS)}. {cheaper ? "You cost less." : "Still theirs."}
              </p>
              {cheaper ? (
                <button
                  type="button"
                  className="mt-5 rounded-full bg-white px-5 py-2 text-sm font-medium text-[#111]"
                  onClick={() => {
                    if (round === 2) {
                      setFinished(16);
                      setPeople(8);
                      setRound(3);
                    } else {
                      setRound(4);
                    }
                  }}
                >
                  Next
                </button>
              ) : null}
            </>
          ) : null}

          {round === 4 ? (
            <>
              <p className="font-display text-4xl tabular-nums text-[#9ddeb5]">{money(each)} each</p>
              <p className="mt-2 text-sm text-[#c8c8c8]">Theirs is {money(THEIRS)}.</p>
              <button
                type="button"
                className="mt-5 rounded-full border border-white/30 px-5 py-2 text-sm"
                onClick={() => {
                  setPeople(8);
                  setFinished(16);
                  setShown(false);
                  setRound(1);
                }}
              >
                Play again
              </button>
            </>
          ) : null}
        </div>
      </div>
    </main>
  );
}
