import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  applyRate,
  applyUnionScale,
  blendedWage,
  buildDashboard,
  crewName,
  defaultCrews,
  defaultLibrary,
  defaultState,
  hoursForSchedule,
  headcountOf,
  MARKETS,
  LABOR_CLASSES,
  referenceScenarios,
  SCHEDULES,
  UNION_SCALES,
  unionScaleForMarket,
  WORK_TYPES,
  type CrewTemplate,
  type DashboardState,
  type LibraryRate,
  type SavedScenario,
} from "@/lib/dashboard-model";

const money = (value: number, digits = 2) =>
  Number.isFinite(value)
    ? value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: digits, minimumFractionDigits: digits })
    : "—";

const rateText = (value: number) => `${money(value)}/SQ`;

const sqText = (value: number) =>
  Number.isFinite(value) ? `${value.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: Math.abs(value % 1) > 0.001 ? 2 : 0 })} SQ/day` : "—";

const cell = (value: number | null) => (value === null ? "—" : `${money(value)}/SQ`);

const SUB_RATES = [
  { value: 400, label: "$400/SQ · low quote" },
  { value: 450, label: "$450/SQ · midpoint" },
  { value: 500, label: "$500/SQ · high quote" },
  { value: 350, label: "$350/SQ" },
  { value: 550, label: "$550/SQ" },
  { value: 600, label: "$600/SQ" },
  { value: 650, label: "$650/SQ" },
];

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function save<T>(key: string, value: T) {
  localStorage.setItem(key, JSON.stringify(value));
}

function uid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

export function Dashboard() {
  const [state, setState] = useState<DashboardState>(defaultState);
  const [scenarios, setScenarios] = useState<SavedScenario[]>([]);
  const [library, setLibrary] = useState<LibraryRate[]>(defaultLibrary);
  const [crews, setCrews] = useState<CrewTemplate[]>(defaultCrews);
  const [help, setHelp] = useState(false);
  const [compare, setCompare] = useState(false);
  const [saving, setSaving] = useState(false);
  const [scenarioName, setScenarioName] = useState("");
  const [editingCrew, setEditingCrew] = useState(false);
  const [subCustom, setSubCustom] = useState(false);
  const [night, setNight] = useState(false);

  useEffect(() => {
    setScenarios(load("workforce-iq-scenarios", []));
    setLibrary(load("workforce-iq-rates", defaultLibrary()));
    setCrews([...defaultCrews(), ...load<CrewTemplate[]>("workforce-iq-crews", [])]);
    const theme = localStorage.getItem("workforce-theme");
    const dark = theme === "night" || (!theme && window.matchMedia("(prefers-color-scheme: dark)").matches);
    setNight(dark);
    document.documentElement.dataset.theme = dark ? "night" : "day";
  }, []);

  const result = useMemo(() => buildDashboard(state), [state]);
  const references = useMemo(() => referenceScenarios(), []);
  const crewLabel = crewName(crews, state.positions);

  const touch = (partial: Partial<DashboardState>) =>
    setState((current) => ({ ...current, ...partial, rateStatus: current.rateStatus === "verified" ? "custom" : "custom" }));

  const tag = (partial: Partial<DashboardState>) => setState((current) => ({ ...current, ...partial }));

  const reset = () => {
    setSubCustom(false);
    setState(defaultState());
  };

  const persistScenarios = (next: SavedScenario[]) => {
    setScenarios(next);
    save("workforce-iq-scenarios", next);
  };

  const storeScenario = (name: string, source = state) => {
    const next = [{ id: uid("scn"), name: name.trim() || "Untitled scenario", savedAt: new Date().toISOString(), state: structuredClone(source) }, ...scenarios];
    persistScenarios(next);
    return next[0];
  };

  return (
    <main className="min-h-screen overflow-x-clip bg-bg text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-surface pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="text-2xl font-black tracking-tight">GRG</span>
            <span className="h-8 w-px bg-line" />
            <div className="min-w-0">
              <h1 className="truncate text-lg leading-none font-bold tracking-tight sm:text-xl">WORKFORCE IQ</h1>
              <p className="mt-1 truncate text-xs text-muted">Workforce vs. Subcontractor Cost</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" onClick={() => setHelp((open) => !open)} className="min-h-11 rounded-lg border border-line px-3 text-sm font-medium">
              How to use
            </button>
            <button type="button" onClick={() => { setScenarioName(`Scenario ${scenarios.length + 1}`); setSaving(true); }} className="min-h-11 rounded-lg border border-line bg-surface px-3 text-sm font-medium">
              Save Scenario
            </button>
            <button type="button" onClick={() => setCompare(true)} className="min-h-11 rounded-lg bg-ink px-3 text-sm font-semibold text-surface">
              Compare
            </button>
            <button type="button" onClick={reset} className="min-h-11 rounded-lg border border-line bg-surface px-3 text-sm font-medium">
              Reset
            </button>
            <button
              type="button"
              aria-label={night ? "Switch to day" : "Switch to night"}
              aria-pressed={night}
              onClick={() => {
                const next = !night;
                setNight(next);
                document.documentElement.dataset.theme = next ? "night" : "day";
                localStorage.setItem("workforce-theme", next ? "night" : "day");
              }}
              className="min-h-11 min-w-11 rounded-lg border border-line text-sm"
            >
              {night ? "Day" : "Night"}
            </button>
          </div>
        </div>
        {help ? (
          <div className="mx-auto max-w-[1240px] px-4 pb-4 sm:px-6">
            <ol className="list-decimal space-y-1 rounded-xl border border-line bg-bg p-4 pl-8 text-sm">
              <li>The cards answer which option costs less, by how much per square, and what production flips it.</li>
              <li>The six controls on the right update every number immediately.</li>
              <li>Market, labor class, and work type tag the scenario. They do not invent a labor rate.</li>
              <li>Open Advanced cost settings for burden, overtime, travel, equipment, and exclusions.</li>
              <li>Save keeps a snapshot. Compare reads snapshots and does not change the one you are editing.</li>
            </ol>
          </div>
        ) : null}
      </header>

      <div className="border-b border-line bg-bg">
        <div className="mx-auto grid max-w-[1240px] gap-3 px-4 py-3 sm:grid-cols-2 sm:px-6 xl:grid-cols-4">
          <Filter
            label="Market"
            value={state.market}
            options={MARKETS}
            onChange={(market) => {
              const scale = unionScaleForMarket(market);
              if (state.laborClass === "Union" && scale && state.rateStatus !== "custom") setState(applyUnionScale(state, scale.id));
              else tag({ market });
            }}
          />
          <Filter
            label="Labor classification"
            value={state.laborClass}
            options={LABOR_CLASSES}
            onChange={(laborClass) => {
              const scale = unionScaleForMarket(state.market);
              if (laborClass === "Union" && scale && state.rateStatus !== "custom") setState(applyUnionScale(state, scale.id));
              else tag({ laborClass });
            }}
          />
          <Filter label="Work type" value={state.workType} options={WORK_TYPES} onChange={(workType) => tag({ workType })} />
          <Filter
            label="Schedule"
            value={state.schedule}
            options={SCHEDULES.map((item) => item.id)}
            labels={SCHEDULES.map((item) => item.label)}
            onChange={(schedule) => {
              const next = schedule as DashboardState["schedule"];
              const hours = hoursForSchedule(next);
              tag({ schedule: next, hoursPerDay: hours ?? state.hoursPerDay });
            }}
          />
        </div>
      </div>

      <div className="mx-auto grid max-w-[1240px] gap-4 px-4 py-4 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6 lg:grid-cols-[minmax(0,7fr)_minmax(18rem,3fr)]">
        <section className="min-w-0 space-y-4">
          <p className="text-xs text-muted">Estimating assumptions. Not a verified GRG cost. No project selected.</p>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Kpi label="Self-Perform" value={rateText(result.selfPerSq)} />
            <Kpi label="Subcontract" value={rateText(result.subPerSq)} />
            <Kpi
              label={result.cheaper === "sub" ? "Subcontract advantage" : "Self-Perform advantage"}
              value={result.cheaper === "tie" ? rateText(0) : rateText(Math.abs(result.advantage))}
              tone={result.cheaper === "tie" ? "ink" : "good"}
            />
            <Kpi label="Break-Even" value={sqText(result.breakEven)} />
          </div>

          <article className="rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
            <h2 className="text-lg font-bold">Cost per Installed Square</h2>
            <CostBars self={result.selfPerSq} sub={result.subPerSq} cheaper={result.cheaper} />
            <p className="mt-4 text-sm font-medium">{result.decision}</p>
          </article>

          <article className="rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
            <h2 className="text-lg font-bold">Production vs. Break-Even</h2>
            <p className="mt-1 text-sm text-muted">Crew squares for the day, not squares per worker. Modeled {sqText(result.crewSquares)}{Math.abs(result.crewSquares - result.straightCrewSquares) > 0.05 ? ` after overtime, from ${sqText(result.straightCrewSquares)} straight time` : ""}.</p>
            <BreakEvenTrack modeled={result.crewSquares} breakEven={result.breakEven} above={result.aboveBreakEven} />
            <p className={`mt-3 text-sm font-medium ${result.aboveBreakEven ? "text-good" : "text-bad"}`}>
              {result.productionGap === null
                ? "Break-even is not defined for these rates."
                : result.aboveBreakEven
                  ? `${sqText(result.productionGap)} above break-even.`
                  : `${sqText(Math.abs(result.productionGap))} below break-even.`}
            </p>
          </article>

          <details className="rounded-xl border border-line bg-surface shadow-sm">
            <summary className="cursor-pointer px-4 py-3 text-base font-bold sm:px-5">Cost Breakdown</summary>
            <div className="fold">
              <div className="px-4 pb-4 sm:px-5">
                <p className="text-sm text-muted">One crew-day. Totals match the cards. {result.exclusionsApplied ? "Excluded costs are in the subcontract total." : "Excluded costs are listed, and stay out of the total until Include excluded costs is on."}</p>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[28rem] text-left text-sm">
                    <thead className="text-xs tracking-wide text-muted uppercase">
                      <tr>
                        <th className="py-2 font-medium">Component</th>
                        <th className="py-2 font-medium">Self-perform</th>
                        <th className="py-2 font-medium">Subcontract</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.parts.map((part) => (
                        <tr key={part.label} className="border-t border-line">
                          <th className="py-2 pr-3 font-medium">{part.label}</th>
                          <td className="py-2 tabular-nums">{cell(part.self)}</td>
                          <td className="py-2 tabular-nums">{cell(part.sub)}</td>
                        </tr>
                      ))}
                      <tr className="border-t border-line font-semibold">
                        <th className="py-2">Total</th>
                        <td className="py-2 tabular-nums">{rateText(result.selfPerSq)} · {money(result.selfDay)}/day</td>
                        <td className="py-2 tabular-nums">{rateText(result.subPerSq)} · {money(result.subDay)}/day</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </details>
        </section>

        <aside className="h-fit rounded-xl border border-line bg-surface p-4 shadow-sm lg:sticky lg:top-24">
          <h2 className="text-lg font-bold">Scenario Controls</h2>
          <div className="mt-4 space-y-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="crew" className="text-sm font-medium">Crew preset</label>
                <button type="button" onClick={() => setEditingCrew(true)} className="min-h-11 px-2 text-sm font-semibold text-good">Edit</button>
              </div>
              <select
                id="crew"
                className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm"
                value={crews.find((crew) => crew.name === crewLabel)?.id ?? "custom"}
                onChange={(event) => {
                  const crew = crews.find((item) => item.id === event.target.value);
                  if (crew) touch({ positions: crew.positions.map((position) => ({ ...position })) });
                }}
              >
                {crews.map((crew) => (
                  <option key={crew.id} value={crew.id}>{crew.name}</option>
                ))}
                <option value="custom">Custom crew</option>
              </select>
              <p className="mt-1 text-xs text-muted">{result.headcount} people · blended wage {money(result.blendedWage)}/hr</p>
            </div>

            <label className="block text-sm font-medium">
              Union wage scale
              <select
                className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal"
                value={selectedUnion(state)}
                onChange={(event) => setState(applyUnionScale(state, event.target.value))}
              >
                <option value="baseline">Open shop baseline · $37.75</option>
                {UNION_SCALES.map((scale) => (
                  <option key={scale.id} value={scale.id}>
                    {scale.market} · {scale.local} · {money(scale.wage)}
                    {scale.fringe === null ? " base" : ` · ${money(scale.wage + scale.fringe)} package`}
                  </option>
                ))}
                <option value="custom">Custom wages</option>
              </select>
              <span className="mt-1 block text-xs font-normal text-muted">
                {selectedUnion(state) === "custom"
                  ? "These wages are not one of the published roofers-union scales."
                  : selectedUnion(state) === "baseline"
                    ? "Phoenix and Atlanta have no published roofers-union scale, so they stay on this baseline until you enter one."
                    : UNION_SCALES.find((scale) => scale.id === selectedUnion(state))?.source}
              </span>
            </label>

            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium" title="Weighted crew wage times one plus payroll burden, then the regional factor.">Burdened rate</p>
                <span className="rounded-full bg-bg px-2 py-1 text-[11px] font-medium text-muted">{result.statusLabel}</span>
              </div>
              <div className="mt-1 flex min-h-11 items-center justify-between rounded-lg border border-line bg-bg px-3 text-sm">
                <span className="font-medium tabular-nums">{money(result.burdenedRate)} / worker-hour</span>
                <span className="text-xs text-muted">Calculated</span>
              </div>
            </div>

            <NumberField
              label="Crew production"
              hint="Whole crew, straight time"
              value={state.crewProduction}
              suffix="SQ/day"
              min={0.5}
              step={0.5}
              onChange={(crewProduction) => touch({ crewProduction })}
            />
            <input
              aria-label="Crew production slider"
              type="range"
              min={4}
              max={48}
              step={0.5}
              value={Math.min(48, Math.max(4, state.crewProduction))}
              onChange={(event) => touch({ crewProduction: Number(event.target.value) })}
              className="w-full accent-[var(--color-good)]"
            />

            <label className="block text-sm font-medium">
              Subcontract pricing
              <select
                className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal"
                value={subCustom || !SUB_RATES.some((item) => item.value === state.subRate) ? "custom" : String(state.subRate)}
                onChange={(event) => {
                  if (event.target.value === "custom") {
                    setSubCustom(true);
                    return;
                  }
                  setSubCustom(false);
                  touch({ subRate: Number(event.target.value) });
                }}
              >
                {SUB_RATES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
                <option value="custom">Custom amount</option>
              </select>
            </label>
            <NumberField label="Amount" value={state.subRate} suffix="$/SQ" min={0} step={1} onChange={(subRate) => touch({ subRate })} />

            <fieldset>
              <legend className="text-sm font-medium">Deployment</legend>
              <div className="mt-1 grid grid-cols-3 gap-1 rounded-lg bg-bg p-1">
                {(["local", "traveling", "hybrid"] as const).map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={state.deployment === id}
                    onClick={() => tag({ deployment: id })}
                    className={`min-h-11 rounded-md text-sm font-semibold capitalize ${state.deployment === id ? "bg-good text-accent-ink" : "text-ink"}`}
                  >
                    {id}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-xs text-muted">{state.deployment === "local" ? "Travel costs are off." : state.deployment === "hybrid" ? "Half of the travel assumptions, unless you change the share below." : "Lodging, per diem, mileage, vehicles, paid travel, and mobilization are on."}</p>
            </fieldset>

            <NumberField
              label="Sub supervision"
              hint="Not charged to the crew"
              value={state.subSupervision}
              suffix="$/day"
              min={0}
              step={25}
              onChange={(subSupervision) => touch({ subSupervision })}
            />
          </div>

          <details className="mt-5 border-t border-line pt-3">
            <summary className="cursor-pointer text-sm font-semibold">Advanced cost settings</summary>
            <div className="fold">
              <div className="space-y-5 pt-4 text-sm">
                <Group title="Labor">
                  <NumberField label="Hours per day" value={state.hoursPerDay} min={1} step={0.5} onChange={(hoursPerDay) => tag({ hoursPerDay, schedule: "custom" })} />
                  <NumberField label="Employer taxes" suffix="%" value={pct(state.burdenTax)} step={0.1} onChange={(value) => touch({ burdenTax: value / 100 })} />
                  <NumberField label="Workers' compensation" suffix="%" value={pct(state.burdenComp)} step={0.1} onChange={(value) => touch({ burdenComp: value / 100 })} />
                  <NumberField label="Benefits" suffix="%" value={pct(state.burdenBenefits)} step={0.1} onChange={(value) => touch({ burdenBenefits: value / 100 })} />
                  <NumberField label="Other payroll burden" suffix="%" value={pct(state.burdenOther)} step={0.1} onChange={(value) => touch({ burdenOther: value / 100 })} />
                  <p className="text-xs text-muted">Burden parts add up to {(result.burden * 100).toFixed(2)}%. The burdened rate is the blended wage times that factor.</p>
                  <NumberField label="Regional factor" value={state.regional} min={0.5} step={0.05} onChange={(regional) => touch({ regional })} />
                  <label className="block text-sm font-medium">
                    Overtime
                    <select className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal" value={state.ot} onChange={(event) => tag({ ot: event.target.value as DashboardState["ot"] })}>
                      <option value="base">Straight time</option>
                      <option value="current">Current overtime</option>
                      <option value="high">Long day</option>
                    </select>
                  </label>
                  <NumberField label="Overtime hours" value={state.otHours} min={0} step={0.5} onChange={(otHours) => tag({ otHours })} />
                  <NumberField label="Long-day overtime hours" value={state.highOtHours} min={0} step={0.5} onChange={(highOtHours) => tag({ highOtHours })} />
                  <NumberField label="OT multiplier" value={state.otMultiplier} min={1} step={0.25} onChange={(otMultiplier) => tag({ otMultiplier })} />
                  <button type="button" aria-pressed={state.burdenOnOt} onClick={() => tag({ burdenOnOt: !state.burdenOnOt })} className="min-h-11 rounded-lg border border-line px-3 text-left">
                    Burden on overtime: {state.burdenOnOt ? "On" : "Off"}
                  </button>
                </Group>
                <Group title="Travel">
                  <p className="text-xs text-muted">Used by Traveling, and by Hybrid at the share below. Local leaves these at zero in the total. Per diem starts at $50 as an estimating assumption.</p>
                  <NumberField label="Hybrid share" value={state.hybridShare} min={0} max={1} step={0.05} onChange={(hybridShare) => tag({ hybridShare })} />
                  <NumberField label="Lodging" suffix="$/worker-day" value={state.lodging} min={0} step={5} onChange={(lodging) => touch({ lodging })} />
                  <NumberField label="Per diem" suffix="$/worker-day" value={state.perDiem} min={0} step={5} onChange={(perDiem) => touch({ perDiem })} />
                  <NumberField label="Mileage" suffix="$/crew-day" value={state.mileage} min={0} step={5} onChange={(mileage) => touch({ mileage })} />
                  <NumberField label="Vehicles" suffix="$/crew-day" value={state.vehicles} min={0} step={5} onChange={(vehicles) => touch({ vehicles })} />
                  <NumberField label="Paid travel time" suffix="hr/worker" value={state.paidTravelHours} min={0} step={0.5} onChange={(paidTravelHours) => touch({ paidTravelHours })} />
                  <NumberField label="Mobilization" suffix="$/crew-day" value={state.mobilization} min={0} step={25} onChange={(mobilization) => touch({ mobilization })} />
                </Group>
                <Group title="Equipment">
                  <NumberField label="Rental" suffix="$/crew-day" value={state.equipRental} min={0} step={10} onChange={(equipRental) => touch({ equipRental })} />
                  <NumberField label="Ownership" suffix="$/crew-day" value={state.equipOwnership} min={0} step={10} onChange={(equipOwnership) => touch({ equipOwnership })} />
                  <NumberField label="Fuel" suffix="$/crew-day" value={state.equipFuel} min={0} step={5} onChange={(equipFuel) => touch({ equipFuel })} />
                  <NumberField label="Maintenance" suffix="$/crew-day" value={state.equipMaintenance} min={0} step={5} onChange={(equipMaintenance) => touch({ equipMaintenance })} />
                  <NumberField label="Consumables" suffix="$/SQ" value={state.consumables} min={0} step={0.25} onChange={(consumables) => touch({ consumables })} />
                  <NumberField label="Other overhead" suffix="$/SQ" value={state.otherOverhead} step={0.25} onChange={(otherOverhead) => touch({ otherOverhead })} />
                </Group>
                <Group title="Supervision">
                  <NumberField label="Self-perform supervision" suffix="$/day" value={state.selfSupervision} min={0} step={25} onChange={(selfSupervision) => touch({ selfSupervision })} />
                  <p className="text-xs text-muted">This is separate from subcontract supervision. It is not added on top of the sub figure.</p>
                </Group>
                <Group title="Subcontractor">
                  <button type="button" aria-pressed={state.includeExclusions} onClick={() => tag({ includeExclusions: !state.includeExclusions })} className="min-h-11 rounded-lg border border-line px-3 text-left">
                    Include excluded costs in the comparison: {state.includeExclusions ? "On" : "Off"}
                  </button>
                  <NumberField label="Excluded costs" suffix="$/SQ" value={state.hiddenCost} min={0} step={1} onChange={(hiddenCost) => touch({ hiddenCost })} />
                  <NumberField label="Sub mobilization" suffix="$/SQ" value={state.subMobilization} min={0} step={1} onChange={(subMobilization) => touch({ subMobilization })} />
                  <NumberField label="GRG-provided equipment" suffix="$/SQ" value={state.subEquipment} min={0} step={1} onChange={(subEquipment) => touch({ subEquipment })} />
                  <NumberField label="Additional oversight" suffix="$/SQ" value={state.subOversight} min={0} step={1} onChange={(subOversight) => touch({ subOversight })} />
                  <NumberField label="Contingency" suffix="$/SQ" value={state.subContingency} min={0} step={1} onChange={(subContingency) => touch({ subContingency })} />
                </Group>
                <Group title="Rate library">
                  <p className="text-xs text-muted">Actual cost, estimating, and production rates stay separate. Nothing here is applied until you choose Apply.</p>
                  <ul className="space-y-2">
                    {library.map((rate) => (
                      <li key={rate.id} className="rounded-lg border border-line p-3">
                        <p className="font-medium">{rate.name}</p>
                        <p className="text-xs text-muted">{money(rate.value)} {rate.unit} · {rate.kind} · {rate.status} · {rate.market} · {rate.laborClass}</p>
                        <p className="text-xs text-muted">{rate.source}</p>
                        <button
                          type="button"
                          className="mt-2 min-h-11 text-sm font-semibold text-good"
                          onClick={() => {
                            const scale = UNION_SCALES.find((item) => rate.id === `union-${item.id}`);
                            setState(scale ? applyUnionScale(state, scale.id) : applyRate(state, rate));
                          }}
                        >
                          Apply
                        </button>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    className="min-h-11 rounded-lg border border-line px-3"
                    onClick={() => {
                      const next: LibraryRate[] = [
                        {
                          id: uid("rate"),
                          name: "Saved burdened rate",
                          value: Math.round(result.burdenedRate * 100) / 100,
                          unit: "$/worker-hour",
                          market: state.market,
                          laborClass: state.laborClass,
                          workType: state.workType,
                          effectiveDate: new Date().toISOString().slice(0, 10),
                          source: "Saved from the active scenario.",
                          status: state.rateStatus === "verified" ? "verified" : "assumption",
                          kind: "estimating",
                        },
                        ...library,
                      ];
                      setLibrary(next);
                      save("workforce-iq-rates", next);
                    }}
                  >
                    Save current burdened rate
                  </button>
                </Group>
              </div>
            </div>
          </details>
        </aside>
      </div>

      {saving ? (
        <Dialog title="Save scenario" onClose={() => setSaving(false)}>
          <label className="block text-sm font-medium">
            Name
            <input value={scenarioName} onChange={(event) => setScenarioName(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-line px-3" />
          </label>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={() => setSaving(false)} className="min-h-11 rounded-lg border border-line px-3">Cancel</button>
            <button
              type="button"
              onClick={() => {
                storeScenario(scenarioName);
                setSaving(false);
              }}
              className="min-h-11 rounded-lg bg-ink px-3 font-semibold text-surface"
            >
              Save
            </button>
          </div>
        </Dialog>
      ) : null}

      {compare ? (
        <Dialog title="Compare scenarios" onClose={() => setCompare(false)}>
          <p className="text-sm text-muted">Reference rows stay on the baseline. Loading a saved scenario copies it into the editor and leaves the saved copy alone.</p>
          <ScenarioTable
            rows={[...references, ...scenarios]}
            locked={references.length}
            onLoad={(scenario) => {
              setSubCustom(false);
              setState(structuredClone(scenario.state));
              setCompare(false);
            }}
            onClone={(scenario) => {
              const copy = storeScenario(`${scenario.name} copy`, scenario.state);
              setSubCustom(false);
              setState(structuredClone(copy.state));
              setCompare(false);
            }}
            onDelete={(id) => persistScenarios(scenarios.filter((scenario) => scenario.id !== id))}
          />
        </Dialog>
      ) : null}

      {editingCrew ? (
        <Dialog title="Crew builder" onClose={() => setEditingCrew(false)}>
          <CrewEditor
            positions={state.positions}
            onChange={(positions) => touch({ positions })}
            onSaveTemplate={(name) => {
              const next = [...crews, { id: uid("crew"), name, positions: state.positions.map((position) => ({ ...position })) }];
              setCrews(next);
              save("workforce-iq-crews", next.filter((crew) => !crew.locked));
            }}
          />
        </Dialog>
      ) : null}
    </main>
  );
}

function selectedUnion(state: DashboardState) {
  const wage = blendedWage(state.positions);
  const match = UNION_SCALES.find((scale) => state.laborClass === "Union" && scale.market === state.market && Math.abs(wage - scale.wage) < 0.001);
  if (match) return match.id;
  const baseline = defaultState();
  if (state.laborClass === "Open Shop" && Math.abs(wage - baseline.positions[0].wage) < 0.001) return "baseline";
  return "custom";
}

function pct(value: number) {
  return Math.round(value * 10000) / 100;
}

function Filter({ label, value, options, labels, onChange }: { label: string; value: string; options: string[]; labels?: string[]; onChange: (value: string) => void }) {
  return (
    <label className="block text-xs font-semibold tracking-wide text-muted uppercase">
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm font-medium tracking-normal text-ink normal-case">
        {options.map((option, index) => (
          <option key={option} value={option}>{labels?.[index] ?? option}</option>
        ))}
      </select>
    </label>
  );
}

function Kpi({ label, value, tone = "ink" }: { label: string; value: string; tone?: "ink" | "good" }) {
  return (
    <article className="rounded-xl border border-line bg-surface px-4 py-3 shadow-sm">
      <p className="text-sm text-muted">{label}</p>
      <p className={`mt-2 text-2xl font-bold tracking-tight tabular-nums sm:text-3xl ${tone === "good" ? "text-good" : "text-ink"}`}>{value}</p>
    </article>
  );
}

function CostBars({ self, sub, cheaper }: { self: number; sub: number; cheaper: "self" | "sub" | "tie" }) {
  const raw = Math.max(self, sub, 1) * 1.12;
  const step = raw > 400 ? 100 : raw > 160 ? 40 : 20;
  const scale = Math.ceil(raw / step) * step;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  return (
    <div className="mt-5">
      <BarRow label="Self-Perform" value={self} scale={scale} hot={cheaper !== "sub"} />
      <BarRow label="Subcontract" value={sub} scale={scale} hot={cheaper === "sub"} />
      <div className="relative mt-2 ml-28 h-6 sm:ml-36">
        {ticks.map((tick) => (
          <span key={tick} className="absolute text-[11px] text-muted tabular-nums" style={{ left: `${tick * 100}%`, transform: "translateX(-50%)" }}>
            {Math.round(scale * tick)}
          </span>
        ))}
      </div>
      <p className="mt-6 text-center text-xs text-muted">Cost per installed square (USD)</p>
    </div>
  );
}

function BarRow({ label, value, scale, hot }: { label: string; value: number; scale: number; hot: boolean }) {
  const width = Math.max(2, Math.min(100, (value / scale) * 100));
  return (
    <div className="mt-3 grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[8rem_minmax(0,1fr)_auto] sm:gap-3">
      <p className="text-sm">{label}</p>
      <div className="h-8 rounded-r-md bg-bg">
        <div className={`h-full rounded-r-md ${hot ? "bg-good" : "bg-muted/35"}`} style={{ width: `${width}%` }} />
      </div>
      <p className="w-20 text-right text-sm font-bold tabular-nums">{money(value)}</p>
    </div>
  );
}

function BreakEvenTrack({ modeled, breakEven, above }: { modeled: number; breakEven: number; above: boolean | null }) {
  const max = Math.max(modeled, Number.isFinite(breakEven) ? breakEven : 0, 1) * 1.25;
  const spot = (value: number) => `${Math.max(0, Math.min(100, (value / max) * 100))}%`;
  return (
    <div className="mt-8 mb-10">
      <div className="relative h-2 rounded-full bg-[#d5dde5]">
        <span className={`absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full ${above ? "bg-good" : "bg-bad"}`} style={{ left: spot(modeled) }} />
        {Number.isFinite(breakEven) ? <span className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#7d8b99]" style={{ left: spot(breakEven) }} /> : null}
      </div>
      <div className="relative mt-3 h-10 text-xs text-muted">
        <span className="absolute -translate-x-1/2 text-center" style={{ left: spot(modeled) }}>{sqText(modeled)} modeled</span>
        {Number.isFinite(breakEven) ? <span className="absolute -translate-x-1/2 text-center" style={{ left: spot(breakEven) }}>{sqText(breakEven)} break-even</span> : null}
      </div>
    </div>
  );
}

function NumberField({ label, hint, value, onChange, suffix, min, max, step }: { label: string; hint?: string; value: number; onChange: (value: number) => void; suffix?: string; min?: number; max?: number; step?: number }) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-2 text-sm font-medium">
        {label}
        {hint ? <span className="text-xs font-normal text-muted">{hint}</span> : null}
      </span>
      <span className="mt-1 flex min-h-11 items-center rounded-lg border border-line bg-surface">
        <input
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={Number.isFinite(value) ? value : 0}
          onChange={(event) => {
            const next = event.target.valueAsNumber;
            if (Number.isFinite(next)) onChange(next);
          }}
          className="min-h-11 w-full bg-transparent px-3 text-sm outline-none"
        />
        {suffix ? <span className="pr-3 text-xs whitespace-nowrap text-muted">{suffix}</span> : null}
      </span>
    </label>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">{title}</h3>
      {children}
    </section>
  );
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-3 sm:items-center" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className="max-h-[85vh] w-full max-w-2xl overflow-auto rounded-2xl bg-surface p-5 shadow-xl" onMouseDown={(event) => event.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">{title}</h2>
          <button type="button" onClick={onClose} className="min-h-11 px-3 text-sm">Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ScenarioTable({ rows, locked, onLoad, onClone, onDelete }: { rows: SavedScenario[]; locked: number; onLoad: (scenario: SavedScenario) => void; onClone: (scenario: SavedScenario) => void; onDelete: (id: string) => void }) {
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full min-w-[36rem] text-left text-sm">
        <thead className="text-xs tracking-wide text-muted uppercase">
          <tr>
            <th className="py-2 font-medium">Scenario</th>
            <th className="py-2 font-medium">Self-perform</th>
            <th className="py-2 font-medium">Subcontract</th>
            <th className="py-2 font-medium" />
          </tr>
        </thead>
        <tbody>
          {rows.map((scenario, index) => {
            const result = buildDashboard(scenario.state);
            const isLocked = index < locked;
            return (
              <tr key={scenario.id} className="border-t border-line">
                <th className="py-2 pr-3 font-medium">{scenario.name}</th>
                <td className="py-2 tabular-nums">{rateText(result.selfPerSq)}</td>
                <td className="py-2 tabular-nums">{rateText(result.subPerSq)}</td>
                <td className="py-2 text-right">
                  {isLocked ? null : (
                    <button type="button" className="min-h-11 px-2 font-semibold text-good" onClick={() => onLoad(scenario)}>Load</button>
                  )}
                  <button type="button" className="min-h-11 px-2 font-semibold" onClick={() => onClone(scenario)}>Clone</button>
                  {isLocked ? null : (
                    <button type="button" className="min-h-11 px-2 text-bad" onClick={() => onDelete(scenario.id)}>Delete</button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function CrewEditor({ positions, onChange, onSaveTemplate }: { positions: DashboardState["positions"]; onChange: (positions: DashboardState["positions"]) => void; onSaveTemplate: (name: string) => void }) {
  const [name, setName] = useState("Custom crew");
  const update = (id: string, partial: Partial<DashboardState["positions"][number]>) =>
    onChange(positions.map((position) => (position.id === id ? { ...position, ...partial } : position)));
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">{headcountOf(positions)} people. Wages are straight-time base rates, before burden. The blended rate updates from headcount, not from an unconnected override.</p>
      {positions.map((position) => (
        <div key={position.id} className="grid grid-cols-[minmax(0,1fr)_5rem_6rem_auto] gap-2">
          <input aria-label="Role" value={position.role} onChange={(event) => update(position.id, { role: event.target.value })} className="min-h-11 rounded-lg border border-line px-2 text-sm" />
          <input aria-label="Headcount" type="number" min={0} step={1} value={position.headcount} onChange={(event) => update(position.id, { headcount: event.target.valueAsNumber || 0 })} className="min-h-11 rounded-lg border border-line px-2 text-sm" />
          <input aria-label="Hourly wage" type="number" min={0} step={0.25} value={position.wage} onChange={(event) => update(position.id, { wage: event.target.valueAsNumber || 0 })} className="min-h-11 rounded-lg border border-line px-2 text-sm" />
          <button type="button" className="min-h-11 px-2 text-sm text-bad" disabled={positions.length === 1} onClick={() => onChange(positions.filter((item) => item.id !== position.id))}>Remove</button>
        </div>
      ))}
      <button type="button" className="min-h-11 rounded-lg border border-line px-3" onClick={() => onChange([...positions, { id: uid("pos"), role: "New role", headcount: 1, wage: 30 }])}>
        Add position
      </button>
      <div className="flex gap-2">
        <input aria-label="Crew template name" value={name} onChange={(event) => setName(event.target.value)} className="min-h-11 flex-1 rounded-lg border border-line px-3 text-sm" />
        <button type="button" className="min-h-11 rounded-lg bg-ink px-3 text-sm font-semibold text-surface" onClick={() => onSaveTemplate(name.trim() || "Custom crew")}>Save crew</button>
      </div>
    </div>
  );
}
