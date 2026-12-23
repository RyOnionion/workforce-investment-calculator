import { useState, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({ component: Home });

type Pace = "each" | "day";

function Home() {
  const [donkeys, setDonkeys] = useState(8);
  const [pace, setPace] = useState<Pace>("each");
  const [perDonkey, setPerDonkey] = useState(2);
  const [dayPile, setDayPile] = useState(16);
  const [bucks, setBucks] = useState(400);

  const fruit = pace === "each" ? donkeys * perDonkey : dayPile;
  const share = donkeys > 0 ? fruit / donkeys : 0;
  const dayBucks = donkeys * bucks;
  const rate = fruit > 0 ? dayBucks / fruit : Number.NaN;
  const paceNote =
    pace === "each"
      ? "Adding a donkey keeps each donkey's cantaloupes, so the day's pile rises. The cash rate stays put."
      : "Adding a donkey keeps the day's pile. Each donkey's share falls, and the cash rate rises.";

  function useEach() {
    setPerDonkey(donkeys > 0 && dayPile > 0 ? dayPile / donkeys : perDonkey);
    setPace("each");
  }

  function useDay() {
    setDayPile(donkeys * perDonkey);
    setPace("day");
  }

  return (
    <main className="min-h-screen bg-[#1a140c] px-5 py-8 text-[#f6efe4]">
      <div className="mx-auto w-full max-w-3xl">
        <h1 className="text-center font-display text-4xl font-medium tracking-tight sm:text-5xl">Cantaloupe counter</h1>
        <p className="mt-6 text-center font-display text-6xl tabular-nums text-[#f3d7a1]">{Number.isFinite(rate) ? trim(rate) : "—"}</p>
        <p className="mt-1 text-center text-xs tracking-[0.16em] text-[#b9a88f] uppercase">Donkey Bucks per cantaloupe</p>

        <div className="mt-8 grid gap-6 md:grid-cols-3">
          <Field label="Donkeys" note={paceNote}>
            <Control label="Donkeys" value={donkeys} min={1} max={40} step={1} presets={[4, 8, 12]} onChange={setDonkeys} />
          </Field>
          <Field label="Cantaloupes">
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Toggle pressed={pace === "each"} onClick={useEach}>Each donkey</Toggle>
              <Toggle pressed={pace === "day"} onClick={useDay}>Whole day</Toggle>
            </div>
            {pace === "each" ? (
              <Control label="Cantaloupes per donkey" value={perDonkey} min={1} max={12} step={1} suffix="each" presets={[1, 2, 4]} onChange={setPerDonkey} />
            ) : (
              <Control label="Cantaloupes a day" value={dayPile} min={1} max={200} step={1} suffix="a day" presets={[8, 16, 32]} onChange={setDayPile} />
            )}
            <p className="mt-1 text-xs text-[#b9a88f]">{trim(share)} each · {trim(fruit)} a day</p>
          </Field>
          <Field label="Donkey Bucks" note="What one donkey costs for the day.">
            <Control label="Donkey Bucks per donkey" value={bucks} min={0} max={2000} step={25} suffix="a day" presets={[200, 400, 800]} onChange={setBucks} />
          </Field>
        </div>

        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          <Result label="Cantaloupes a day" value={trim(fruit)} note={`${trim(donkeys)} × ${trim(share)}`} />
          <Result label="Donkey Bucks a day" value={trim(dayBucks)} note={`${trim(donkeys)} × ${trim(bucks)}`} />
          <Result
            label="Cash rate"
            value={Number.isFinite(rate) ? trim(rate) : "—"}
            note={Number.isFinite(rate) ? `${trim(dayBucks)} ÷ ${trim(fruit)}` : "Add at least one cantaloupe."}
          />
        </div>
      </div>
    </main>
  );
}

function Field({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-sm font-medium">{label}</h2>
      {children}
      {note ? <p className="mt-1 text-xs leading-5 text-[#b9a88f]">{note}</p> : null}
    </section>
  );
}

function Toggle({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`min-h-11 rounded-lg px-2 text-sm font-medium ${pressed ? "bg-[#f3d7a1] text-[#1a140c]" : "border border-[#6b5a45]"}`}
    >
      {children}
    </button>
  );
}

function Result({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-xl border border-[#6b5a45] px-4 py-3">
      <p className="text-xs text-[#b9a88f]">{label}</p>
      <p className="mt-1 text-2xl font-medium tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-[#b9a88f]">{note}</p>
    </div>
  );
}

function Control({
  label,
  value,
  min,
  max,
  step,
  suffix,
  presets,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  presets: number[];
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = Number.isFinite(value) ? value : min;
  const display = trim(shown);
  const ceiling = Math.max(max, shown);

  return (
    <div className="mt-2">
      <input
        aria-label={`${label} slider`}
        type="range"
        min={min}
        max={ceiling}
        step={step}
        value={Math.min(ceiling, Math.max(min, shown))}
        onChange={(event) => {
          setDraft(null);
          onChange(Number(event.target.value));
        }}
        className="h-10 w-full accent-[#e7a04a]"
      />
      <label className="mt-2 flex min-h-11 items-center rounded-lg border border-[#6b5a45]">
        <span className="sr-only">{label}</span>
        <input
          aria-label={label}
          type="number"
          inputMode="decimal"
          min={min}
          step="any"
          value={draft ?? display}
          onFocus={() => setDraft(display)}
          onBlur={() => setDraft(null)}
          onChange={(event) => {
            const text = event.target.value;
            setDraft(text);
            const next = Number(text);
            if (text.trim() !== "" && Number.isFinite(next) && next >= min) onChange(next);
          }}
          className="min-h-11 w-full bg-transparent px-3 text-center text-base font-medium outline-none"
        />
        {suffix ? <span className="pr-3 text-xs whitespace-nowrap text-[#b9a88f]">{suffix}</span> : null}
      </label>
      <div className="mt-2 flex flex-wrap gap-2">
        {presets.map((preset) => (
          <button
            key={preset}
            type="button"
            aria-pressed={Math.abs(shown - preset) < 0.001}
            onClick={() => {
              setDraft(null);
              onChange(preset);
            }}
            className={`min-h-10 rounded-lg px-3 text-sm ${Math.abs(shown - preset) < 0.001 ? "bg-[#f3d7a1] text-[#1a140c]" : "border border-[#6b5a45]"}`}
          >
            {preset.toLocaleString("en-US")}
          </button>
        ))}
      </div>
    </div>
  );
}

function trim(value: number) {
  return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
}
