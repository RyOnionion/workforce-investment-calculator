import { useEffect, useMemo, useRef, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  defaultInputs,
  evaluate,
  hourPhrase,
  type CaseResult,
  type ModelInputs,
  type OtCase,
  type ProdCase,
  type SubBasis,
} from "@/lib/workforce";

const money = (n: number, digits = 0) =>
  Number.isFinite(n)
    ? n.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: digits,
        minimumFractionDigits: digits,
      })
    : "—";

const num = (n: number, digits = 2) =>
  Number.isFinite(n) ? n.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits }) : "—";

function choices(values: number[], label: (n: number) => string) {
  return values.map((value) => ({ value: String(value), label: label(value) }));
}

const dollars = (n: number, digits = 0) => money(n, digits);
const hours = (n: number) => `${num(n, n % 1 ? 1 : 0)} hr`;
const squares = (n: number) => `${num(n, 2)} sq`;

const OPTIONS = {
  burdenedRate: choices([32, 36, 40, 42.5, 44.5, 47.5, 50, 55, 60, 65, 70, 75], (n) => `${dollars(n, 2)}/hr`),
  regional: choices([0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.15, 1.25], (n) => `${num(n, 2)}×`),
  hoursPerDay: choices([6, 7, 8, 9, 10, 12], (n) => hours(n)),
  production: choices([1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 3, 3.5, 4], squares),
  overhead: choices([0, 0.5, 1, 1.5, 2, 3, 5], (n) => `${dollars(n, 2)}/sq`),
  quote: choices([250, 300, 350, 400, 450, 500, 550, 600, 650], (n) => `${dollars(n)}/sq`),
  hiddenCost: choices([0, 15, 25, 35, 45.7624, 50, 60, 75, 100], (n) => `${dollars(n, 2)}/sq`),
  otHours: choices([0, 1, 1.5, 2, 2.5, 3, 4, 5, 6], hours),
  multiplier: choices([1.5, 1.75, 2], (n) => `${num(n, 2)}×`),
  crewWage: choices([28, 32, 35, 37.75, 40, 42.5, 45, 50], (n) => `${dollars(n, 2)}/hr`),
  burden: choices([0.3, 0.4, 0.45, 0.5, 0.55, 0.6, 0.7], (n) => `${num(n * 100, 0)}%`),
  supervisor: choices([0, 250, 400, 500, 600, 750, 1000], (n) => `${dollars(n)}/day`),
  crewSize: choices([4, 6, 8, 10, 12], (n) => `${n} men`),
};

function SimpleDial({
  label,
  value,
  options,
  hint,
  live = true,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  hint?: string;
  live?: boolean;
  onChange: (value: string) => void;
}) {
  const face = useRef<HTMLDivElement>(null);
  const list = options.some((option) => option.value === value) ? options : [{ value, label: value }, ...options];
  const count = list.length;
  const found = list.findIndex((option) => option.value === value);
  const index = found < 0 ? 0 : found;
  const span = count > 6 ? 74 : 58;
  const angleFor = (i: number) => (count <= 1 ? 0 : -span + (i / (count - 1)) * span * 2);
  const angle = angleFor(index);

  const point = (deg: number, radius: number) => {
    const rad = (deg * Math.PI) / 180;
    return [50 + Math.sin(rad) * radius, 58 - Math.cos(rad) * radius];
  };

  const arc = (from: number, to: number) => {
    const [x1, y1] = point(from, 34);
    const [x2, y2] = point(to, 34);
    return `M ${x1} ${y1} A 34 34 0 ${Math.abs(to - from) > 180 ? 1 : 0} 1 ${x2} ${y2}`;
  };

  const pick = (clientX: number, clientY: number) => {
    const el = face.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = clientX - (rect.left + rect.width / 2);
    const y = clientY - (rect.top + rect.height * 0.58);
    const deg = (Math.atan2(x, -y) * 180) / Math.PI;
    let best = 0;
    let dist = Infinity;
    for (let i = 0; i < count; i += 1) {
      const gap = Math.abs(angleFor(i) - deg);
      if (gap < dist) {
        dist = gap;
        best = i;
      }
    }
    onChange(list[best].value);
  };

  const go = (dir: number) => onChange(list[Math.min(count - 1, Math.max(0, index + dir))].value);
  const [tipX, tipY] = point(angle, 26);

  return (
    <div className={`rounded-card border bg-surface px-3 py-3 ${live ? "border-accent" : "border-line opacity-45"}`}>
      <p className="text-center text-xs font-medium tracking-wide text-muted uppercase">{label}</p>
      <div
        ref={face}
        role="slider"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={Math.max(count - 1, 0)}
        aria-valuenow={index}
        aria-valuetext={list[index].label}
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight" || event.key === "ArrowUp") {
            event.preventDefault();
            go(1);
          }
          if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
            event.preventDefault();
            go(-1);
          }
        }}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          pick(event.clientX, event.clientY);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) pick(event.clientX, event.clientY);
        }}
        className="relative mx-auto mt-1 h-24 w-24 touch-none cursor-grab"
      >
        <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
          <path d={arc(-span, span)} fill="none" stroke="var(--color-line)" strokeWidth="3" strokeLinecap="round" />
          <path d={arc(-span, angle)} fill="none" stroke="var(--color-accent)" strokeWidth="3" strokeLinecap="round" />
          {list.map((option, i) => {
            const [x, y] = point(angleFor(i), 34);
            return <circle key={option.value} cx={x} cy={y} r={i === index ? 2.4 : 1.3} fill={i === index ? "var(--color-accent)" : "var(--color-ink)"} opacity={i === index ? 1 : 0.35} />;
          })}
          <line x1="50" y1="58" x2={tipX} y2={tipY} stroke="var(--color-accent)" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="50" cy="58" r="3" fill="var(--color-ink)" />
        </svg>
      </div>
      <p className="text-center text-sm font-medium tabular-nums text-ink">{list[index].label}</p>
      <div className="mt-1 flex justify-center gap-8">
        <button type="button" aria-label={`Lower ${label}`} disabled={index === 0} onClick={() => go(-1)} className="min-h-11 min-w-11 text-lg text-ink disabled:text-muted/40">
          −
        </button>
        <button type="button" aria-label={`Raise ${label}`} disabled={index === count - 1} onClick={() => go(1)} className="min-h-11 min-w-11 text-lg text-ink disabled:text-muted/40">
          +
        </button>
      </div>
      {hint ? <p className="mt-1 text-center text-xs leading-snug text-muted">{hint}</p> : null}
    </div>
  );
}

function hourCount(n: number) {
  const digits = Math.abs(n % 1) > 0.001 ? 1 : 0;
  return n.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { id: T; label: string; detail?: string }[];
  onChange: (id: T) => void;
}) {
  return (
    <fieldset>
      <legend className="text-xs font-medium tracking-wide text-muted uppercase">{label}</legend>
      <div
        className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-[var(--cols)]"
        style={{ ["--cols" as string]: `repeat(${options.length}, minmax(0, 1fr))` }}
      >
        {options.map((option) => {
          const on = option.id === value;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(option.id)}
              className={`flex min-h-12 items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm sm:block sm:min-h-11 sm:px-2 sm:text-center ${
                on ? "bg-ink font-semibold text-accent-ink" : "border border-line text-ink"
              }`}
            >
              <span className="block">{option.label}</span>
              {option.detail ? (
                <span className={`shrink-0 text-xs sm:mt-0.5 sm:block ${on ? "text-accent-ink/70" : "text-muted"}`}>{option.detail}</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

const ROOF_SIZES = [10, 20, 40, 60, 80, 100, 150, 200, 300, 500];

const HOW_TO = [
  "Set the squares on this roof.",
  "Pick overtime. Extra hours raise the pay and the squares at the same pace.",
  "Pick production: low, usual, or fast.",
  "Compare the quote, or the true cost with hidden extras.",
  "The supervisor starts on the sub. Put it on the crew only when the in-house job uses one.",
  "The bar is the answer. Green means the crew costs less.",
  "Open Inputs to change wages, burden, and rates.",
];

function HowTo() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="min-h-11 rounded-full border border-line bg-surface px-3 text-sm font-medium text-ink"
      >
        How to use
      </button>
      {open ? (
        <div className="absolute right-0 z-40 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-card border border-line bg-surface p-4 shadow-lg max-sm:fixed max-sm:inset-x-4 max-sm:top-[4.75rem] max-sm:mt-0 max-sm:w-auto">
          <p className="font-display text-lg text-ink">How to use</p>
          <ol className="mt-2 list-decimal space-y-2 pl-4 text-sm leading-snug text-ink">
            {HOW_TO.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      ) : null}
    </div>
  );
}

function ThemeToggle() {
  const [night, setNight] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("workforce-theme");
    const next = saved === "night" || (!saved && window.matchMedia("(prefers-color-scheme: dark)").matches);
    setNight(next);
    document.documentElement.dataset.theme = next ? "night" : "day";
  }, []);

  const toggle = () => {
    const next = !night;
    setNight(next);
    document.documentElement.dataset.theme = next ? "night" : "day";
    localStorage.setItem("workforce-theme", next ? "night" : "day");
  };

  return (
    <button
      type="button"
      aria-pressed={night}
      aria-label={night ? "Switch to day" : "Switch to night"}
      onClick={toggle}
      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-3 text-sm font-medium text-ink"
    >
      {night ? (
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
          <circle cx="12" cy="12" r="4" fill="currentColor" />
          <path
            d="M12 2v2.5M12 19.5V22M4.2 4.2l1.8 1.8M18 18l1.8 1.8M2 12h2.5M19.5 12H22M4.2 19.8 6 18M18 6l1.8-1.8"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
          <path d="M16.5 14.5A6.5 6.5 0 0 1 9.5 7.5 6.5 6.5 0 1 0 16.5 14.5Z" fill="currentColor" />
        </svg>
      )}
      <span className="hidden sm:inline">{night ? "Day" : "Night"}</span>
    </button>
  );
}

function GapBar({
  crew,
  sub,
  squares,
  verdict,
  verdictClass,
}: {
  crew: number;
  sub: number;
  squares: number;
  verdict: string;
  verdictClass: string;
}) {
  const scale = Math.max(crew, sub, 0.01);
  const crewPct = Math.min(100, (crew / scale) * 100);
  const subPct = Math.min(100, (sub / scale) * 100);
  const gap = sub - crew;
  const over = gap < -0.005;
  const fill = over ? "var(--color-bad)" : Math.abs(gap) < 0.005 ? "var(--color-warn)" : "var(--color-good)";
  const job = Math.abs(gap) * squares;
  const caption =
    Math.abs(gap) < 0.005
      ? `Same cost · ${squares} squares`
      : gap > 0
        ? `Saves ${money(gap, 2)}/sq · ${money(job, 0)} on ${squares} squares`
        : `Costs ${money(Math.abs(gap), 2)}/sq more · ${money(job, 0)} more on ${squares} squares`;

  return (
    <figure>
      <div className="flex items-baseline justify-between gap-3">
        <p className={`font-display text-2xl ${verdictClass}`}>{verdict}</p>
        <p className="text-sm tabular-nums text-muted">
          {money(crew, 2)} vs {money(sub, 2)}
        </p>
      </div>
      <div className="relative mt-3 h-14 overflow-hidden rounded-xl bg-line" aria-hidden="true">
        <div className="absolute inset-y-0 left-0" style={{ width: `${crewPct}%`, background: fill }} />
        {over ? <div className="absolute inset-y-0 left-0 bg-ink/25" style={{ width: `${subPct}%` }} /> : null}
        {subPct > 1.5 && subPct < 98.5 ? (
          <div className="absolute inset-y-1 w-0.5 bg-ink" style={{ left: `calc(${subPct}% - 1px)` }} />
        ) : null}
      </div>
      <figcaption className="mt-2 text-sm text-ink">{caption}</figcaption>
    </figure>
  );
}

function DayStack({
  parts,
  total,
}: {
  parts: { label: string; value: number; color: string }[];
  total: number;
}) {
  const sum = parts.reduce((totalValue, part) => totalValue + Math.max(0, part.value), 0) || 1;
  const shown = parts.filter((part) => part.value > 0.005);
  return (
    <figure>
      <div className="flex h-12 overflow-hidden rounded-xl" aria-hidden="true">
        {shown.map((part) => (
          <div key={part.label} className="min-w-1" style={{ width: `${(part.value / sum) * 100}%`, background: part.color }} />
        ))}
      </div>
      <ul className="mt-3 space-y-1.5 text-sm">
        {shown.map((part) => (
          <li key={part.label} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-muted">
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: part.color }} />
              {part.label}
            </span>
            <span className="tabular-nums text-ink">{money(part.value, 2)}/sq</span>
          </li>
        ))}
      </ul>
      <figcaption className="mt-3 text-right font-medium text-ink">{money(total, 2)} all-in per square</figcaption>
    </figure>
  );
}

export function Calculator() {
  const [inputs, setInputs] = useState<ModelInputs>(defaultInputs);
  const [ot, setOt] = useState<OtCase>("base");
  const [prod, setProd] = useState<ProdCase>("base");
  const [basis, setBasis] = useState<SubBasis>("quote");
  const [crewSupervisor, setCrewSupervisor] = useState(false);
  const [squares, setSquares] = useState(80);
  const [showMath, setShowMath] = useState(true);

  const set = <K extends keyof ModelInputs>(key: K, value: ModelInputs[K]) =>
    setInputs((prev) => ({ ...prev, [key]: value }));

  const result = useMemo(
    () => evaluate(inputs, ot, prod, basis, crewSupervisor),
    [inputs, ot, prod, basis, crewSupervisor],
  );

  const curve = useMemo(() => {
    const points = [];
    for (let p = 0.5; p <= 4.001; p += 0.25) {
      const probe = evaluate({ ...inputs, production: p }, ot, "base", basis, crewSupervisor);
      points.push({
        allIn: Math.round(probe.allIn),
        quote: Math.round(probe.quotedCompare),
        trueCost: Math.round(probe.trueCompare),
        p: Number(probe.production.toFixed(2)),
      });
    }
    return points;
  }, [inputs, ot, basis, crewSupervisor]);

  return (
    <main className="overflow-x-clip">
      <header className="masthead sticky top-0 z-30 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5 sm:px-6">
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-xl leading-none tracking-tight sm:text-2xl">Workforce vs sub</h1>
            <p className="mt-1 text-xs font-medium text-accent">Single-ply roofing</p>
          </div>
          <HowTo />
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 pt-5 pb-[max(3rem,env(safe-area-inset-bottom))] sm:px-6">
      <section className="dock relative z-10 mb-6 rounded-card border border-line p-4 sm:p-5">
        <GapBar
          crew={result.allIn}
          sub={result.compareRate}
          squares={squares}
          verdict={verdictLabel[result.recommendation]}
          verdictClass={
            result.recommendation === "FAVORABLE" ? "text-good" : result.recommendation === "NEUTRAL" ? "text-warn" : "text-bad"
          }
        />
        <div className="mt-4 flex min-h-12 items-center justify-between gap-3">
          <p className="text-sm font-medium text-ink">Show the math</p>
          <button
            type="button"
            role="switch"
            aria-checked={showMath}
            aria-label="Show the math"
            onClick={() => setShowMath((on) => !on)}
            className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${showMath ? "bg-accent" : "bg-line"}`}
          >
            <span
              className={`absolute top-1 h-6 w-6 rounded-full bg-surface shadow transition-transform ${showMath ? "translate-x-7" : "translate-x-1"}`}
            />
          </button>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">Squares on this roof</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Fewer squares"
              disabled={squares <= ROOF_SIZES[0]}
              onClick={() => setSquares((current) => ROOF_SIZES[Math.max(0, ROOF_SIZES.indexOf(current) - 1)] ?? current)}
              className="min-h-11 min-w-11 rounded-full border border-line text-lg text-ink disabled:text-muted/40"
            >
              −
            </button>
            <span className="min-w-16 text-center text-sm font-medium tabular-nums">{squares}</span>
            <button
              type="button"
              aria-label="More squares"
              disabled={squares >= ROOF_SIZES[ROOF_SIZES.length - 1]}
              onClick={() =>
                setSquares((current) => ROOF_SIZES[Math.min(ROOF_SIZES.length - 1, ROOF_SIZES.indexOf(current) + 1)] ?? current)
              }
              className="min-h-11 min-w-11 rounded-full border border-line text-lg text-ink disabled:text-muted/40"
            >
              +
            </button>
          </div>
        </div>
        <div className="mt-5 flex flex-col gap-5">
          <Choice
            label="Overtime"
            value={ot}
            onChange={setOt}
            options={[
              { id: "base", label: "Straight time", detail: "No overtime" },
              { id: "current", label: hourPhrase(inputs.otHours), detail: "Overtime" },
              { id: "high", label: hourPhrase(inputs.highOtHours), detail: "Long day" },
            ]}
          />
          <Choice
            label="Production"
            value={prod}
            onChange={setProd}
            options={[
              { id: "conservative", label: "Low", detail: `${hourCount(inputs.conservativeProd)} sq/day` },
              { id: "base", label: "Usual", detail: `${hourCount(inputs.production)} sq/day` },
              { id: "aggressive", label: "Fast", detail: `${hourCount(inputs.aggressiveProd)} sq/day` },
            ]}
          />
          <Choice
            label="Compare with"
            value={basis}
            onChange={setBasis}
            options={[
              { id: "quote", label: "Quote", detail: `${money(result.quotedCompare, 0)}/sq` },
              { id: "true", label: "True cost", detail: `${money(result.trueCompare, 0)}/sq` },
            ]}
          />
          <Choice
            label="Supervisor"
            value={crewSupervisor ? "crew" : "sub"}
            onChange={(id) => setCrewSupervisor(id === "crew")}
            options={[
              { id: "sub", label: "On the sub", detail: `${money(inputs.supervisorDay, 0)}/day` },
              { id: "crew", label: "On the crew", detail: "In-house" },
            ]}
          />
        </div>
      </section>

      <div className="grid min-w-0 gap-6 lg:grid-cols-2">
        <section className="min-w-0 rounded-card border border-line bg-surface p-4 sm:p-5">
            <h2 className="font-display text-2xl">The day</h2>
            <p className="mt-1 text-sm text-muted">
              {num(result.production)} sq this day
              {result.otHours > 0 ? `, up from ${num(result.pace)} sq on straight time at the same pace` : ""}.
            </p>
            <DayStack
              total={result.allIn}
              parts={[
                { label: "Straight time", value: result.straightCost / result.production, color: "var(--color-ink)" },
                { label: "Overtime wages", value: result.otWage / result.production, color: "var(--color-accent)" },
                { label: "Overtime burden", value: result.otBurden / result.production, color: "#d8a07a" },
                { label: "Supervisor", value: crewSupervisor ? result.supervisorPerSq : 0, color: "#8a5a10" },
                { label: "Overhead", value: inputs.otherOverhead, color: "var(--color-muted)" },
              ]}
            />
            {showMath ? (
              <>
            <h3 className="mt-5 font-display text-xl">Breakdown</h3>
            <dl className="mt-2 space-y-2 text-sm">
              <Row label="Straight time" value={money(result.straightCost, 2)} />
              <Row label="Overtime wages" value={money(result.otWage, 2)} />
              <Row label="Overtime burden" value={money(result.otBurden, 2)} />
              <Row label="Paid hours" value={`${num(result.regularHours, 1)} + ${num(result.otHours, 1)} OT`} />
              <Row label="Blended rate" value={`${money(result.rate, 2)} / hr`} />
              <Row label="Cost per man-day" value={money(result.manDay, 2)} />
              <Row
                label="Supervisor"
                value={
                  crewSupervisor
                    ? `${money(inputs.supervisorDay, 0)} / day on the crew`
                    : `${money(inputs.supervisorDay, 0)} / day on the sub`
                }
              />
              <Row label="Production" value={`${num(result.production)} sq / man / day`} />
              <Row label="Labor before overhead" value={`${money(result.wagePerSq, 2)} / sq`} />
              <Row label="Other overhead" value={`${money(inputs.otherOverhead, 2)} / sq`} />
              <Row label="All-in labor cost" value={`${money(result.allIn, 2)} / sq`} strong />
            </dl>
              </>
            ) : null}
        </section>

        <section className="min-w-0 rounded-card border border-line bg-surface p-4 sm:p-5">
            <h2 className="font-display text-2xl">Cost vs production</h2>
            <p className="mb-2 text-sm text-muted">All-in cost as the day’s squares change. The dot is this day.</p>
            <div className="h-56 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={curve} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="var(--color-line)" vertical={false} />
                  <XAxis dataKey="p" minTickGap={28} tick={{ fill: "var(--color-muted)", fontSize: 11 }} />
                  <YAxis width={44} tick={{ fill: "var(--color-muted)", fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      background: "var(--color-surface)",
                      border: "1px solid var(--color-line)",
                      borderRadius: 8,
                    }}
                  />
                  <Line type="monotone" dataKey="allIn" name="All-in" stroke="var(--color-accent)" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="quote" name="Quote" stroke="var(--color-ink)" strokeWidth={1.5} dot={false} />
                  <Line type="monotone" dataKey="trueCost" name="True cost" stroke="var(--color-muted)" strokeDasharray="4 4" dot={false} />
                  <ReferenceDot
                    x={Number(result.production.toFixed(2))}
                    y={Math.round(result.allIn)}
                    r={5}
                    fill="var(--color-ink)"
                    stroke="var(--color-surface)"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
        </section>
      </div>

      <details className="mt-8 rounded-card border border-line bg-surface p-4 sm:p-5">
        <summary className="cursor-pointer font-display text-2xl">Inputs</summary>
        <div className="fold">
        <div>
        <p className="mt-3 text-sm text-muted">These set the numbers behind the choices above. Dim dials are not used by the choice you have selected.</p>
        <h3 className="mt-6 text-sm font-medium tracking-wide text-muted uppercase">Labor</h3>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <SimpleDial label="Burdened rate" value={String(inputs.burdenedRate)} options={OPTIONS.burdenedRate} hint="Straight time." live={ot === "base"} onChange={(v) => set("burdenedRate", Number(v))} />
          <SimpleDial label="Regional" value={String(inputs.regional)} options={OPTIONS.regional} live onChange={(v) => set("regional", Number(v))} />
          <SimpleDial label="Hours per day" value={String(inputs.hoursPerDay)} options={OPTIONS.hoursPerDay} live onChange={(v) => set("hoursPerDay", Number(v))} />
          <SimpleDial label="Base production" value={String(inputs.production)} options={OPTIONS.production} live={prod === "base"} onChange={(v) => set("production", Number(v))} />
          <SimpleDial label="Overhead" value={String(inputs.otherOverhead)} options={OPTIONS.overhead} live onChange={(v) => set("otherOverhead", Number(v))} />
          <SimpleDial label="Supervisor day" value={String(inputs.supervisorDay)} options={OPTIONS.supervisor} live onChange={(v) => set("supervisorDay", Number(v))} />
          <SimpleDial label="Crew size" value={String(inputs.crewSize)} options={OPTIONS.crewSize} live onChange={(v) => set("crewSize", Number(v))} />
          <SimpleDial label="Low production" value={String(inputs.conservativeProd)} options={OPTIONS.production} live={prod === "conservative"} onChange={(v) => set("conservativeProd", Number(v))} />
          <SimpleDial label="Fast production" value={String(inputs.aggressiveProd)} options={OPTIONS.production} live={prod === "aggressive"} onChange={(v) => set("aggressiveProd", Number(v))} />
        </div>
        <h3 className="mt-6 text-sm font-medium tracking-wide text-muted uppercase">Subcontractor</h3>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <SimpleDial label="Low quote" value={String(inputs.subLow)} options={OPTIONS.quote} live onChange={(v) => set("subLow", Number(v))} />
          <SimpleDial label="High quote" value={String(inputs.subHigh)} options={OPTIONS.quote} live onChange={(v) => set("subHigh", Number(v))} />
          <SimpleDial label="Hidden cost" value={String(inputs.hiddenCost)} options={OPTIONS.hiddenCost} live={basis === "true"} onChange={(v) => set("hiddenCost", Number(v))} />
        </div>
        <h3 className="mt-6 text-sm font-medium tracking-wide text-muted uppercase">Overtime</h3>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <SimpleDial label="Overtime hours" value={String(inputs.otHours)} options={OPTIONS.otHours} live={ot === "current"} onChange={(v) => set("otHours", Number(v))} />
          <SimpleDial label="Longer overtime" value={String(inputs.highOtHours)} options={OPTIONS.otHours} live={ot === "high"} onChange={(v) => set("highOtHours", Number(v))} />
          <SimpleDial label="OT multiplier" value={String(inputs.otMultiplier)} options={OPTIONS.multiplier} live={ot !== "base"} onChange={(v) => set("otMultiplier", Number(v))} />
          <SimpleDial label="Crew wage" value={String(inputs.crewBaseWage)} options={OPTIONS.crewWage} live={ot !== "base"} onChange={(v) => set("crewBaseWage", Number(v))} />
          <SimpleDial label="Crew burden" value={String(inputs.crewBurden)} options={OPTIONS.burden} live={ot !== "base"} onChange={(v) => set("crewBurden", Number(v))} />
          <SimpleDial
            label="Burden on OT"
            value={inputs.burdenOnOt ? "yes" : "no"}
            options={[
              { value: "no", label: "Off" },
              { value: "yes", label: "On" },
            ]}
            live={ot !== "base"}
            onChange={(v) => set("burdenOnOt", v === "yes")}
          />
        </div>
        </div>
        </div>
      </details>
      </div>
    </main>
  );
}

const verdictLabel: Record<CaseResult["recommendation"], string> = {
  FAVORABLE: "Favorable",
  NEUTRAL: "Neutral",
  "NOT FAVORABLE": "Unfavorable",
};

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 border-t border-line pt-2 ${strong ? "font-medium text-ink" : ""}`}>
      <dt className="text-muted">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
