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
        <div className="flex items-end justify-center gap-6">
          <Donkey className="h-28 w-28 sm:h-36 sm:w-36" />
          <Melon className="h-28 w-28 sm:h-36 sm:w-36" />
        </div>
        <h1 className="mt-4 text-center font-display text-4xl font-medium tracking-tight sm:text-5xl">Cantaloupe counter</h1>
        <div className="mt-5 flex items-center justify-center gap-3">
          <PictureStack picture="donkey" count={Math.min(donkeys, 8)} />
          <PictureStack picture="melon" count={Math.min(Math.round(fruit), 12)} />
        </div>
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

function Donkey({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label="A donkey">
      <rect width="120" height="120" rx="18" fill="#2a2118" />
      <path d="M38 28 L44 8 L52 30" fill="#8d8a84" />
      <path d="M70 30 L78 8 L84 28" fill="#8d8a84" />
      <ellipse cx="62" cy="58" rx="28" ry="16" fill="#b7b1a8" />
      <circle cx="86" cy="50" r="14" fill="#c4beb4" />
      <circle cx="91" cy="48" r="1.6" fill="#1a140c" />
      <ellipse cx="96" cy="54" rx="5" ry="3" fill="#d8c7b4" />
      <path d="M34 62c-8 2-14 10-12 14" fill="none" stroke="#8d8a84" strokeWidth="3" strokeLinecap="round" />
      <path d="M46 72v22M58 72v22M74 70v24M86 70v24" stroke="#6f6a64" strokeWidth="4" strokeLinecap="round" />
      <path d="M48 46c6-8 16-8 22 0" fill="#6f6a64" />
    </svg>
  );
}

function Melon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label="A cantaloupe">
      <rect width="120" height="120" rx="18" fill="#2a2118" />
      <circle cx="52" cy="62" r="28" fill="#d7a441" />
      <path d="M32 50c8 6 16 6 24 0M34 62c8 7 18 7 28 0M36 74c6 6 14 6 22 0" fill="none" stroke="#e7d7a2" strokeWidth="1.4" />
      <path d="M74 40a30 30 0 0 1 18 40L74 80Z" fill="#f0a35a" />
      <path d="M74 48c8 6 12 14 12 22" fill="none" stroke="#f6d7b0" strokeWidth="1.2" />
      <circle cx="86" cy="66" r="1.2" fill="#c4742a" />
      <circle cx="90" cy="72" r="1.2" fill="#c4742a" />
      <circle cx="82" cy="74" r="1.2" fill="#c4742a" />
    </svg>
  );
}

function PictureStack({ picture, count }: { picture: "donkey" | "melon"; count: number }) {
  if (count < 1) return null;
  const Art = picture === "donkey" ? Donkey : Melon;
  return (
    <div className="flex">
      {Array.from({ length: count }, (_, index) => (
        <Art key={index} className={`h-10 w-10 rounded-full ${index > 0 ? "-ml-3" : ""}`} />
      ))}
    </div>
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
