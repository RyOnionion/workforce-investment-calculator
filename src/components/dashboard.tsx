import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  applyFederalWageBases,
  applyManualUnion,
  applyBurdenProfile,
  applyRate,
  applyRateProfile,
  applyUnionScale,
  assumptionStatus,
  blendedWage,
  buildDashboard,
  classifyPosition,
  compareCrewSizes,
  compareScenarios,
  compareRateVersions,
  crewName,
  defaultBurdenProfiles,
  defaultCrews,
  defaultLibrary,
  defaultRateProfiles,
  defaultState,
  duplicateRateProfile,
  editSubAmount,
  explainCostGap,
  hoursForSchedule,
  headcountOf,
  legacyBurdenFields,
  MARKETS,
  LABOR_CLASSES,
  legacySubLines,
  normalizeLibraryRate,
  normalizeState,
  productionSensitivity,
  rateFlag,
  rateTransparency,
  rateUnitProblem,
  referenceScenarios,
  RATE_UNITS,
  SCHEDULES,
  selectLaborClass,
  selectMarket,
  sensitivityNarrative,
  strategySlices,
  UNION_SCALES,
  unionNotice,
  unionScaleForMarket,
  updateSubLine,
  withPaidHours,
  withWorkerProduction,
  workerProduction,
  workweekDays,
  WORK_TYPES,
  type BurdenBasis,
  type BurdenGroup,
  type BurdenLine,
  type BurdenProfile,
  type CrewTemplate,
  type DashboardResult,
  type DashboardState,
  type Deployment,
  type LibraryRate,
  type PositionBurden,
  type RateCategory,
  type RateProfile,
  type RateStatus,
  type RoleClass,
  type SavedScenario,
  type Strategy,
  type SubCostBasis,
  type SubCostBucket,
  type SubCostQuality,
  type TravelClass,
  type TravelPay,
} from "@/lib/dashboard-model";

const money = (value: number, digits = 2) =>
  Number.isFinite(value)
    ? value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: digits, minimumFractionDigits: digits })
    : "—";

const rateText = (value: number) => (Number.isFinite(value) ? `${money(value)}/SQ` : "—");

const sqText = (value: number) =>
  Number.isFinite(value) ? `${value.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: Math.abs(value % 1) > 0.001 ? 2 : 0 })} SQ/day` : "—";

const cell = (value: number | null) => (value === null ? "—" : `${money(value)}/SQ`);

function lineAmount(state: DashboardState, id: string, fallback: number) {
  const line = state.subLines?.find((item) => item.id === id);
  return line ? line.amount : fallback;
}

function lineSuffix(state: DashboardState, id: string, fallback: "sq" | "day") {
  const basis = state.subLines?.find((item) => item.id === id)?.basis ?? fallback;
  if (basis === "day") return "$/day";
  if (basis === "fixed") return "fixed $";
  if (basis === "percent") return "% of quote";
  return "$/SQ";
}

function TravelLines({ split }: { split: DashboardResult["travelIncluded"] }) {
  const rows = [
    ["Driver base wages", split.driverWages],
    ["Passenger base wages", split.passengerWages],
    ["Overtime premium", split.overtimePremium],
    ["Employer payroll burden", split.payrollBurden],
    ["Travel expenses", split.expenses],
  ] as const;
  return (
    <div>
      {rows.map(([label, value]) => (
        <p key={label} className="mt-1 flex justify-between gap-3"><span>{label}</span><span className="tabular-nums">{money(value)}</span></p>
      ))}
      {split.otherWages > 0 ? <p className="mt-1 flex justify-between gap-3"><span>Other paid travel wages</span><span className="tabular-nums">{money(split.otherWages)}</span></p> : null}
      <p className="mt-1 flex justify-between gap-3 font-semibold"><span>Total</span><span className="tabular-nums">{money(split.total)}</span></p>
    </div>
  );
}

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
  const [rateProfiles, setRateProfiles] = useState<RateProfile[]>(defaultRateProfiles);
  const [profiles, setProfiles] = useState<BurdenProfile[]>(defaultBurdenProfiles);
  const [crews, setCrews] = useState<CrewTemplate[]>(defaultCrews);
  const [help, setHelp] = useState(false);
  const [compare, setCompare] = useState(false);
  const [slots, setSlots] = useState(["ref-local", "ref-travel", "ref-sub"]);
  const [slotStrategy, setSlotStrategy] = useState<Array<Strategy | null>>([null, null, null]);
  const [saving, setSaving] = useState(false);
  const [scenarioName, setScenarioName] = useState("");
  const [editingCrew, setEditingCrew] = useState(false);
  const [subCustom, setSubCustom] = useState(false);
  const [night, setNight] = useState(false);
  const [assumptionsOpen, setAssumptionsOpen] = useState(false);

  useEffect(() => {
    setScenarios(load("workforce-iq-scenarios", []));
    setLibrary(load<Partial<LibraryRate>[]>("workforce-iq-rates", defaultLibrary()).map((rate) => normalizeLibraryRate(rate)).filter((rate): rate is LibraryRate => rate != null));
    const savedRateProfiles = load<RateProfile[]>("workforce-iq-rate-profiles", []);
    const rateSeeds = defaultRateProfiles();
    const rateIds = new Set(savedRateProfiles.map((profile) => profile.id));
    setRateProfiles([...savedRateProfiles, ...rateSeeds.filter((profile) => !rateIds.has(profile.id))]);
    const savedProfiles = load<BurdenProfile[]>("workforce-iq-burden-profiles", []);
    const seeded = defaultBurdenProfiles();
    const ids = new Set(savedProfiles.map((profile) => profile.id));
    setProfiles([...savedProfiles, ...seeded.filter((profile) => !ids.has(profile.id))]);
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
    setState((current) => ({
      ...current,
      ...partial,
      rateStatus: "custom",
      rateProfileEdited: partial.rateProfileEdited ?? (current.rateProfileId ? true : current.rateProfileEdited),
    }));

  const tag = (partial: Partial<DashboardState>) => setState((current) => ({ ...current, ...partial }));

  const reset = () => {
    setSubCustom(false);
    setState(defaultState());
  };

  const persistScenarios = (next: SavedScenario[]) => {
    setScenarios(next);
    save("workforce-iq-scenarios", next);
  };

  const persistLibrary = (next: LibraryRate[]) => {
    setLibrary(next);
    save("workforce-iq-rates", next);
  };

  const persistRateProfiles = (next: RateProfile[]) => {
    setRateProfiles(next);
    save("workforce-iq-rate-profiles", next);
  };

  const storeScenario = (name: string, source = state, strategy?: Strategy) => {
    const next = [{
      id: uid("scn"),
      name: name.trim() || "Untitled scenario",
      savedAt: new Date().toISOString(),
      state: structuredClone(source),
      strategy,
      profileId: source.rateProfileId,
      profileName: source.rateProfileName,
      profileEdited: source.rateProfileEdited,
    }, ...scenarios];
    persistScenarios(next);
    return next[0];
  };

  return (
    <main className="min-h-screen overflow-x-clip bg-bg text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-surface pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="min-w-0">
              <h1 className="truncate text-lg leading-none font-bold tracking-tight sm:text-xl">WORKFORCE IQ</h1>
              <p className="mt-1 truncate text-xs text-muted">by Ryan McCutchan · In-house workforce vs. subcontract labor</p>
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
              Compare Scenarios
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
              <li>The rate library changes the open scenario only when you choose Apply. Saved scenarios keep the numbers they were stored with.</li>
            </ol>
          </div>
        ) : null}
      </header>

      {compare ? (
        <CompareView
          catalog={[...references, ...scenarios]}
          slots={slots}
          strategies={slotStrategy}
          onSlot={(index, id) => setSlots((current) => current.map((slot, slotIndex) => (slotIndex === index ? id : slot)))}
          onStrategy={(index, strategy) => setSlotStrategy((current) => current.map((item, slotIndex) => (slotIndex === index ? strategy : item)))}
          onEdit={(scenario) => {
            setSubCustom(false);
            setState(normalizeState(structuredClone(scenario.state)));
            setCompare(false);
          }}
          onClone={(scenario) => storeScenario(`${scenario.name} copy`, scenario.state, scenario.strategy)}
          onSave={(scenario, index) => {
            const saved = storeScenario(scenario.name, scenario.state, scenario.strategy);
            setSlots((current) => current.map((slot, slotIndex) => (slotIndex === index ? saved.id : slot)));
          }}
          onClose={() => setCompare(false)}
        />
      ) : null}

      <div className={`border-b border-line bg-bg ${compare ? "hidden" : ""}`}>
        <div className="mx-auto grid max-w-[1240px] gap-3 px-4 py-3 sm:grid-cols-2 sm:px-6 xl:grid-cols-4">
          <Filter
            label="Market"
            value={state.market}
            options={MARKETS}
            onChange={(market) => setState((current) => selectMarket(current, market))}
          />
          <Filter
            label="Labor classification"
            value={state.laborClass}
            options={LABOR_CLASSES}
            onChange={(laborClass) => setState((current) => selectLaborClass(current, laborClass))}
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
        <div className="mx-auto flex max-w-[1240px] justify-end px-4 sm:px-6">
          <button
            type="button"
            aria-expanded={assumptionsOpen}
            title={assumptionStatus(state).detail}
            onClick={() => setAssumptionsOpen((open) => !open)}
            className="min-h-11 text-xs font-semibold text-muted"
          >
            {assumptionStatus(state).label}
          </button>
        </div>
        {assumptionsOpen ? <p className="mx-auto max-w-[1240px] px-4 pb-2 text-xs text-muted sm:px-6">{assumptionStatus(state).detail} No project selected.</p> : null}
        <ProductionBar state={state} onChange={(crewProduction) => touch({ crewProduction })} />
        <RateNotice state={state} onApply={(next) => setState(next)} />
      </div>

      <div className={`mx-auto grid max-w-[1240px] gap-4 px-4 py-4 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6 lg:grid-cols-[minmax(0,7fr)_minmax(18rem,3fr)] ${compare ? "hidden" : ""}`}>
        <section className="min-w-0 space-y-4">
          {result.blocked ? <p className="text-sm font-medium text-bad">{result.blocked}</p> : null}
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Kpi label="In-House Workforce" value={rateText(result.selfPerSq)} />
            <Kpi label="Subcontract" value={rateText(result.subPerSq)} />
            <Kpi
              label={result.blocked ? "Advantage" : result.cheaper === "sub" ? "Subcontract advantage" : "In-house advantage"}
              value={result.blocked || !Number.isFinite(result.advantage) ? "—" : result.cheaper === "tie" ? rateText(0) : rateText(Math.abs(result.advantage))}
              tone={result.blocked || result.cheaper === "tie" ? "ink" : "good"}
            />
            <Kpi label="Break-Even" value={sqText(result.breakEven)} />
          </div>

          <article className="rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
            <h2 className="text-lg font-bold">Cost per Installed Square</h2>
            <CostBars self={result.selfPerSq} sub={result.subPerSq} cheaper={result.cheaper} />
            <p className="mt-4 text-sm font-medium">{result.decision}</p>
          </article>

          <TrueSubcontract state={state} result={result} onChange={touch} />
          <RateLibrary
            library={library}
            profiles={rateProfiles}
            state={state}
            onApply={(rate) => {
              const problem = rateUnitProblem(rate);
              if (problem) return;
              const scale = UNION_SCALES.find((item) => rate.id === `union-${item.id}` && rate.version === 1 && rate.value === item.wage);
              setState(scale ? { ...applyUnionScale(state, scale.id), rateProfileEdited: Boolean(state.rateProfileId) } : applyRate(state, rate));
            }}
            onLibrary={persistLibrary}
            onProfiles={persistRateProfiles}
            onApplyProfile={(profile) => {
              const applied = applyRateProfile(state, profile, library);
              setState(applied.state);
              return applied.refused;
            }}
          />

          <article className="rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
            <h2 className="text-lg font-bold">Production vs. Break-Even</h2>
            <p className="mt-1 text-sm text-muted">Crew squares for the day, not squares per worker. Modeled {sqText(result.crewSquares)}{Math.abs(result.crewSquares - result.straightCrewSquares) > 0.05 ? ` after overtime, from ${sqText(result.straightCrewSquares)} straight time` : ""}.</p>
            <BreakEvenTrack modeled={result.crewSquares} breakEven={result.breakEven} above={result.aboveBreakEven} />
            <p className={`mt-3 text-sm font-medium ${result.aboveBreakEven ? "text-good" : "text-bad"}`}>
              {result.subProductionNote
                ? result.subProductionNote
                : result.productionGap === null
                ? "Break-even is not defined for these rates."
                : result.aboveBreakEven
                  ? `${sqText(result.productionGap)} above break-even.`
                  : `${sqText(Math.abs(result.productionGap))} below break-even.`}
            </p>
          </article>

          <SensitivityPanel state={state} result={result} onChange={touch} />
          <CrewOptimizer state={state} presets={crews} onApply={touch} onMin={(minForemen) => touch({ minForemen, minForemenConfirmed: true })} />

          <details className="rounded-xl border border-line bg-surface shadow-sm">
            <summary className="cursor-pointer px-4 py-3 text-base font-bold sm:px-5">Cost Breakdown</summary>
            <div className="fold">
              <div className="px-4 pb-4 sm:px-5">
                <p className="text-sm text-muted">In-house totals are one crew-day. Subcontract day totals use subcontract production. {result.exclusionsApplied ? "Excluded costs are in the combined modeled cost." : "Excluded costs stay visible and are labeled Not Applied. Their contribution is $0 until Include excluded costs is on. Entered amounts are kept."}</p>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[28rem] text-left text-sm">
                    <thead className="text-xs tracking-wide text-muted uppercase">
                      <tr>
                        <th className="py-2 font-medium">Component</th>
                        <th className="py-2 font-medium">In-house workforce</th>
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
                        <td className="py-2 tabular-nums">{rateText(result.subPerSq)}{Number.isFinite(result.subDay) ? ` · ${money(result.subDay)} combined modeled / day` : ""}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <dl className="mt-3 space-y-1 text-sm">
                  <div className="flex justify-between gap-3"><dt>Subcontract contract value / day</dt><dd className="tabular-nums">{money(result.subContractDay)}</dd></div>
                  <div className="flex justify-between gap-3"><dt>Retained contractor costs / day</dt><dd className="tabular-nums">{money(result.subRetainedDay)}</dd></div>
                  <div className="flex justify-between gap-3"><dt>Excluded costs / day</dt><dd className="tabular-nums">{result.exclusionsApplied ? money(result.subExcludedDay) : "$0.00 · Not Applied"}</dd></div>
                  <div className="flex justify-between gap-3 font-semibold"><dt>Combined modeled cost / day</dt><dd className="tabular-nums">{money(result.subDay)}</dd></div>
                </dl>
                <p className="mt-2 text-xs text-muted">The contract value is the subcontract price. Retained costs are paid by the contractor, not to the subcontractor. Combined modeled cost equals the adjusted subcontract rate times subcontract production.</p>
                {result.subCostLines.some((line) => line.note?.includes("Fixed amount was not spread")) ? <p className="mt-2 text-xs text-bad">A fixed subcontract cost has no quantity, so it was not added to the day total.</p> : null}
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
                <option value="custom" disabled>Custom crew</option>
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
                <option value="custom" disabled>Custom wages</option>
              </select>
              <span className="mt-1 block text-xs font-normal text-muted">
                {unionNotice(state) ??
                  (selectedUnion(state) === "custom"
                    ? "These wages are not one of the published roofers-union scales."
                    : selectedUnion(state) === "baseline"
                      ? "Phoenix and Atlanta have no published roofers-union scale, so they stay on this baseline until you enter one."
                      : UNION_SCALES.find((scale) => scale.id === selectedUnion(state))?.source)}
              </span>
              {unionNotice(state) ? (
                <div className="mt-3 space-y-2 rounded-lg border border-line bg-bg p-3">
                  <p className="text-sm font-semibold">Verified union rate unavailable.</p>
                  <p className="text-xs text-muted">Open-shop wages are not used as a union rate. Enter a wage and benefit only when you have a source.</p>
                  <NumberField label="Wage" suffix="$/hr" value={state.manualUnion.wage ?? 0} min={0} step={0.01} onChange={(wage) => tag({ manualUnion: { ...state.manualUnion, wage } })} />
                  <NumberField label="Benefit" suffix="$/hr" value={state.manualUnion.benefit ?? 0} min={0} step={0.01} onChange={(benefit) => tag({ manualUnion: { ...state.manualUnion, benefit } })} />
                  <label className="block text-sm font-medium">
                    Source
                    <input value={state.manualUnion.source} onChange={(event) => tag({ manualUnion: { ...state.manualUnion, source: event.target.value } })} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal" />
                  </label>
                  <label className="block text-sm font-medium">
                    Effective date
                    <input type="date" value={state.manualUnion.effectiveDate} onChange={(event) => tag({ manualUnion: { ...state.manualUnion, effectiveDate: event.target.value } })} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal" />
                  </label>
                  <label className="block text-sm font-medium">
                    Labor classification
                    <input value={state.manualUnion.laborClass} onChange={(event) => tag({ manualUnion: { ...state.manualUnion, laborClass: event.target.value } })} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal" />
                  </label>
                  <label className="block text-sm font-medium">
                    Jurisdiction
                    <input value={state.manualUnion.jurisdiction} onChange={(event) => tag({ manualUnion: { ...state.manualUnion, jurisdiction: event.target.value } })} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal" />
                  </label>
                  <button type="button" className="min-h-11 rounded-lg border border-line px-3" onClick={() => setState(applyManualUnion(state))}>
                    Use entered union rate
                  </button>
                </div>
              ) : null}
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

            <label className="block text-sm font-medium">
              Subcontract pricing
              <select
                className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal"
                value={subCustom || lineBasis(state) !== "sq" || !SUB_RATES.some((item) => item.value === lineAmount(state, "sub-labor", state.subRate)) ? "custom" : String(lineAmount(state, "sub-labor", state.subRate))}
                onChange={(event) => {
                  if (event.target.value === "custom") {
                    setSubCustom(true);
                    return;
                  }
                  setSubCustom(false);
                  touch(updateSubLine(state, "sub-labor", { amount: Number(event.target.value), basis: "sq" }));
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
            <NumberField label="Amount" value={lineAmount(state, "sub-labor", state.subRate)} suffix={lineSuffix(state, "sub-labor", "sq")} min={0} step={1} onChange={(subRate) => touch(editSubAmount(state, "sub-labor", "sq", "subRate", subRate))} />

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
              <p className="mt-1 text-xs text-muted">{state.deployment === "local" ? "Calculated travel wages stay out of the total." : state.deployment === "hybrid" ? `${Math.round(Math.min(1, Math.max(0, state.hybridShare)) * 100)}% of lodging, per diem, mileage, vehicles, paid travel, and mobilization is included.` : "Lodging, per diem, mileage, vehicles, paid travel, and mobilization are included."}</p>
            </fieldset>

            <NumberField
              label="Sub supervision"
              hint="Not charged to the crew"
              value={lineAmount(state, "sub-supervision", state.subSupervision)}
              suffix={lineSuffix(state, "sub-supervision", "day")}
              min={0}
              step={25}
              onChange={(subSupervision) => touch(editSubAmount(state, "sub-supervision", "day", "subSupervision", subSupervision))}
            />
          </div>

          <details className="mt-5 border-t border-line pt-3">
            <summary className="cursor-pointer text-sm font-semibold">Advanced cost settings</summary>
            <div className="fold">
              <div className="space-y-5 pt-4 text-sm">
                <Group title="Labor">
                  <NumberField label="Hours per day" value={state.hoursPerDay} min={1} step={0.5} onChange={(hoursPerDay) => tag({ hoursPerDay, schedule: "custom" })} />
                  <BurdenEditor
                    state={state}
                    profiles={profiles}
                    rates={result.positionRates}
                    warnings={result.burdenWarnings}
                    onLines={(burdenLines) => touch({ burdenLines, ...legacyBurdenFields(burdenLines) })}
                    onTax={(patch) => touch(patch)}
                    onApplyProfile={(profile) => setState(applyBurdenProfile(state, profile))}
                    onSaveProfile={(profile) => {
                      const next = [profile, ...profiles.filter((item) => item.id !== profile.id)];
                      setProfiles(next);
                      save("workforce-iq-burden-profiles", next);
                    }}
                  />
                  <p className="text-xs text-muted">Blended wage {money(result.blendedWage)} · burden {money(result.burdenDollars)} ({(result.burden * 100).toFixed(2)}%) · burdened {money(result.burdenedRate)}/hr. The blend is weighted by headcount.</p>
                  <RegionalFactor value={state.regional} warning={result.blocked} onChange={(regional) => tag({ regional })} />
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
                  <label className="block text-sm font-medium">
                    Paid travel
                    <select className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal" value={state.travelPay} onChange={(event) => tag({ travelPay: event.target.value as TravelPay })}>
                      <option value="regular">Regular-rate paid travel</option>
                      <option value="overtime">Count travel hours as overtime</option>
                      <option value="none">Noncompensable travel</option>
                    </select>
                  </label>
                  <p className="text-xs text-muted">Lodging, per diem, mileage, vehicles, and mobilization stay separate from wages. Travel hours are not also added to the production day.</p>
                  <NumberField label="Paid travel time" suffix="hr/worker" value={state.paidTravelHours} min={0} step={0.5} onChange={(paidTravelHours) => touch({ paidTravelHours })} />
                  <NumberField label="Mobilization" suffix="$/crew-day" value={state.mobilization} min={0} step={25} onChange={(mobilization) => touch({ mobilization })} />
                </Group>
                <Group title="Travel compensation">
                  <p className="text-xs text-muted">Drivers default to 100% of the regular wage, with no extra premium unless the workweek requires overtime. Passengers default to 50%. A rate is never raised or lowered to meet a rule.</p>
                  <label className="block text-sm font-medium">
                    Travel classification
                    <select className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal" value={state.travelClass} onChange={(event) => tag({ travelClass: event.target.value as TravelClass })}>
                      <option value="commute">Ordinary commuting</option>
                      <option value="between">Travel between jobsites</option>
                      <option value="special">Special one-day assignment</option>
                      <option value="overnight">Overnight travel</option>
                      <option value="other">Other compensable business travel</option>
                    </select>
                  </label>
                  <label className="block text-sm font-medium">
                    Jurisdiction
                    <input value={state.travelJurisdiction} onChange={(event) => tag({ travelJurisdiction: event.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal" />
                  </label>
                  <NumberField label="Days in the workweek" value={state.daysPerWeek ?? workweekDays(state)} min={1} step={1} onChange={(daysPerWeek) => tag({ daysPerWeek })} />
                  <NumberField label="Weekly overtime after" hint="FLSA uses 40. Not a state rule." suffix="hr" value={state.weeklyOtAfter} min={0} step={1} onChange={(weeklyOtAfter) => tag({ weeklyOtAfter })} />
                  <label className="block text-sm font-medium">
                    Daily overtime after
                    <input
                      type="text"
                      inputMode="decimal"
                      value={state.dailyOtAfter == null ? "" : String(state.dailyOtAfter)}
                      onChange={(event) => {
                        const text = event.target.value.trim();
                        tag({ dailyOtAfter: text === "" ? null : Number(text) });
                      }}
                      className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal"
                    />
                  </label>
                  <p className="text-xs text-muted">Leave daily overtime blank to apply no daily rule. Federal minimum wage is $7.25 under the FLSA and has not changed since 2009. It is not used unless you enter a minimum wage.</p>
                  <label className="block text-sm font-medium">
                    Minimum wage
                    <input
                      type="text"
                      inputMode="decimal"
                      value={state.minimumWage == null ? "" : String(state.minimumWage)}
                      onChange={(event) => {
                        const text = event.target.value.trim();
                        tag({ minimumWage: text === "" ? null : Number(text) });
                      }}
                      className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal"
                    />
                  </label>
                  <NumberField label="Normal commute to exclude" hint="Special one-day assignment" suffix="hr" value={state.normalCommuteHours} min={0} step={0.25} onChange={(normalCommuteHours) => tag({ normalCommuteHours })} />
                  <button type="button" aria-pressed={state.passengerOutsideNormalHours} onClick={() => tag({ passengerOutsideNormalHours: !state.passengerOutsideNormalHours })} className="min-h-11 rounded-lg border border-line px-3 text-left">
                    Overnight passengers outside normal hours: {state.passengerOutsideNormalHours ? "Not paid" : "Paid"}
                  </button>
                  <p className="pt-2 text-sm font-medium">Driver</p>
                  <NumberField label="Number of drivers" value={state.driverCount} min={0} step={1} onChange={(driverCount) => tag({ driverCount })} />
                  <NumberField label="Driver travel hours" hint="Per driver, not production" suffix="hr" value={state.driverHours} min={0} step={0.25} onChange={(driverHours) => tag({ driverHours })} />
                  <NumberField label="Driver pay" suffix="%" value={state.driverPayPercent * 100} min={0} step={1} onChange={(value) => tag({ driverPayPercent: value / 100 })} />
                  <p className="pt-2 text-sm font-medium">Passengers</p>
                  <NumberField label="Number of passengers" value={state.passengerCount} min={0} step={1} onChange={(passengerCount) => tag({ passengerCount })} />
                  <NumberField label="Passenger travel hours" hint="Per passenger, not production" suffix="hr" value={state.passengerHours} min={0} step={0.25} onChange={(passengerHours) => tag({ passengerHours })} />
                  <NumberField label="Passenger pay" suffix="%" value={state.passengerPayPercent * 100} min={0} step={1} onChange={(value) => tag({ passengerPayPercent: value / 100 })} />
                  <div className="rounded-lg border border-line bg-bg p-3 text-sm">
                    <p className="font-medium">Travel compensation breakdown</p>
                    <p className="mt-1 text-xs text-muted">{result.travelIncluded.total > 0 ? "Included in the in-house total." : "Included in the in-house total: none."}</p>
                    <TravelLines split={result.travelIncluded} />
                    {result.travelExcluded.total > 0 ? (
                      <>
                        <p className="mt-3 text-xs font-medium text-bad">{state.deployment === "local" ? "Excluded from the total. Local deployment does not add these wages or expenses." : "Excluded from the total. Outside this deployment's share."}</p>
                        <TravelLines split={result.travelExcluded} />
                      </>
                    ) : null}
                    <p className="mt-2 text-xs text-muted">{result.travel.driverHours.toLocaleString("en-US", { maximumFractionDigits: 2 })} driver hours and {result.travel.passengerHours.toLocaleString("en-US", { maximumFractionDigits: 2 })} passenger hours are compensable. They are not included in production squares. Overtime premiums stay in the lines above.</p>
                  </div>
                  {result.travel.warnings.map((warning) => (
                    <p key={warning} className="rounded-lg border border-line bg-surface px-3 py-2 text-xs">{warning}</p>
                  ))}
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
                  <NumberField label="Company supervision" suffix="$/day" value={state.selfSupervision} min={0} step={25} onChange={(selfSupervision) => touch({ selfSupervision })} />
                  <p className="text-xs text-muted">This is separate from subcontract supervision. It is not added on top of the sub figure.</p>
                </Group>
                <Group title="Subcontractor">
                  <button type="button" aria-pressed={state.includeExclusions} onClick={() => tag({ includeExclusions: !state.includeExclusions })} className="min-h-11 rounded-lg border border-line px-3 text-left">
                    Include excluded costs in the comparison: {state.includeExclusions ? "On" : "Off"}
                  </button>
                  <p className="text-xs text-muted">The suffix is the unit on the subcontract line. Changing the amount here updates that same line.</p>
                  <NumberField label="Excluded costs" suffix={lineSuffix(state, "sub-scope", "sq")} value={lineAmount(state, "sub-scope", state.hiddenCost)} min={0} step={1} onChange={(hiddenCost) => touch(editSubAmount(state, "sub-scope", "sq", "hiddenCost", hiddenCost))} />
                  <NumberField label="Sub mobilization" suffix={lineSuffix(state, "sub-mobilization", "sq")} value={lineAmount(state, "sub-mobilization", state.subMobilization)} min={0} step={1} onChange={(subMobilization) => touch(editSubAmount(state, "sub-mobilization", "sq", "subMobilization", subMobilization))} />
                  <NumberField label="Company-provided equipment" suffix={lineSuffix(state, "sub-equipment", "sq")} value={lineAmount(state, "sub-equipment", state.subEquipment)} min={0} step={1} onChange={(subEquipment) => touch(editSubAmount(state, "sub-equipment", "sq", "subEquipment", subEquipment))} />
                  <NumberField label="Additional oversight" suffix={lineSuffix(state, "sub-admin", "sq")} value={lineAmount(state, "sub-admin", state.subOversight)} min={0} step={1} onChange={(subOversight) => touch(editSubAmount(state, "sub-admin", "sq", "subOversight", subOversight))} />
                  <NumberField label="Contingency" suffix={lineSuffix(state, "sub-contingency", "sq")} value={lineAmount(state, "sub-contingency", state.subContingency)} min={0} step={1} onChange={(subContingency) => touch(editSubAmount(state, "sub-contingency", "sq", "subContingency", subContingency))} />
                </Group>
                <Group title="Rate library">
                  <p className="text-xs text-muted">Actual cost, estimating, and production rates stay separate. Nothing here is applied until you choose Apply.</p>
                  <ul className="space-y-2">
                    {library.map((rate) => (
                      <li key={rate.id} className="rounded-lg border border-line p-3">
                        <p className="font-medium">{rate.name}</p>
                        <p className="text-xs text-muted">{money(rate.value)} {rate.unit} · {rate.category ?? rate.kind} · {rate.status} · {rate.market} · {rate.laborClass}</p>
                        <p className="text-xs text-muted">{rate.effectiveDate} · {rate.source}</p>
                        {rateFlag(rate) ? <p className="text-xs text-bad">{rateFlag(rate)}</p> : null}
                        {rateUnitProblem(rate) ? <p className="text-xs text-bad">{rateUnitProblem(rate)}</p> : null}
                        <button
                          type="button"
                          disabled={Boolean(rateUnitProblem(rate))}
                          className="mt-2 min-h-11 text-sm font-semibold text-good disabled:text-muted"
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
                          category: "wage",
                          basis: "burdened",
                          familyId: uid("family"),
                          version: 1,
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

const BURDEN_SECTIONS: { id: BurdenGroup; title: string; note: string }[] = [
  { id: "tax", title: "Statutory payroll taxes", note: "Percent of straight-time wage. Social Security, federal unemployment, and state unemployment can use a wage base. Medicare stays uncapped." },
  { id: "comp", title: "Workers' compensation", note: "Payroll compensation insurance only. General liability is not entered here." },
  { id: "benefits", title: "Employee benefits", note: "Use dollars per hour for a fringe package, or a percent of wage. Do not enter the same benefit both ways." },
  { id: "pto", title: "Paid time off", note: "Extra cost on hours worked. It does not also reduce the production day." },
  { id: "other", title: "Other employment costs", note: "Travel, per diem, lodging, supervision, and equipment stay in their own sections." },
];

function BurdenEditor({
  state,
  profiles,
  rates,
  warnings,
  onLines,
  onTax,
  onApplyProfile,
  onSaveProfile,
}: {
  state: DashboardState;
  profiles: BurdenProfile[];
  rates: PositionBurden[];
  warnings: string[];
  onLines: (lines: BurdenLine[]) => void;
  onTax: (patch: Partial<DashboardState>) => void;
  onApplyProfile: (profile: BurdenProfile) => void;
  onSaveProfile: (profile: BurdenProfile) => void;
}) {
  const [name, setName] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [source, setSource] = useState("");
  const [status, setStatus] = useState<RateStatus>("assumption");
  const ordered = [...profiles].sort((a, b) => profileRank(b, state) - profileRank(a, state));
  const edit = (id: string, patch: Partial<BurdenLine>) => onLines(state.burdenLines.map((line) => (line.id === id ? { ...line, ...patch } : line)));

  return (
    <div className="space-y-3 rounded-lg border border-line bg-bg p-3">
      <div>
        <p className="font-medium">Payroll burden</p>
        <p className="mt-1 text-xs text-muted">Each line counts once, as either a percent or dollars per hour. Mark a line already included when that cost is inside the wage, a fringe package, or another section.</p>
      </div>
      <label className="block text-sm font-medium">
        Saved burden profile
        <select
          className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal"
          defaultValue=""
          onChange={(event) => {
            const profile = profiles.find((item) => item.id === event.target.value);
            if (profile) onApplyProfile(profile);
            event.target.value = "";
          }}
        >
          <option value="">Choose a profile</option>
          {ordered.map((profile) => (
            <option key={profile.id} value={profile.id}>
              {profile.name} · {profile.market} · {profile.laborClass} · {profile.effectiveDate}
            </option>
          ))}
        </select>
      </label>
      {BURDEN_SECTIONS.map((section) => (
        <div key={section.id}>
          <p className="font-medium">{section.title}</p>
          <p className="text-xs text-muted">{section.note}</p>
          {section.id === "tax" ? (
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <NumberField label="Tax year" value={state.taxYear} min={2000} step={1} onChange={(taxYear) => onTax({ taxYear })} />
              <label className="text-sm font-medium">
                Jurisdiction
                <input value={state.taxJurisdiction} onChange={(event) => onTax({ taxJurisdiction: event.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-2 font-normal" />
              </label>
              <NumberField label="Year-to-date taxable wages" suffix="$" value={state.ytdWages} min={0} step={100} onChange={(ytdWages) => onTax({ ytdWages })} />
              <NumberField label="Annual hours" hint="Not a tax threshold" value={state.annualHours} min={0} step={1} onChange={(annualHours) => onTax({ annualHours })} />
              <button
                type="button"
                className="min-h-11 rounded-lg border border-line px-3 text-left sm:col-span-2"
                onClick={() => {
                  onLines(applyFederalWageBases(state.burdenLines));
                  onTax({ taxYear: 2026 });
                }}
              >
                Fill 2026 federal wage bases
              </button>
              <p className="text-xs text-muted sm:col-span-2">Social Security $184,500 and FUTA $7,000 for 2026, with the publication named on the line. Percents stay at whatever you entered. State bases are not filled in.</p>
            </div>
          ) : null}
          <div className="mt-2 space-y-2">
            {state.burdenLines.filter((line) => line.group === section.id).map((line) => (
              <div key={line.id} className={`rounded-lg border border-line bg-surface p-2 ${line.excluded ? "opacity-60" : ""}`}>
                <div className="flex items-center gap-2">
                  <input
                    aria-label={`${line.label} name`}
                    value={line.label}
                    onChange={(event) => edit(line.id, { label: event.target.value })}
                    className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-transparent px-2 text-sm"
                  />
                  <button type="button" onClick={() => onLines(state.burdenLines.filter((item) => item.id !== line.id))} className="min-h-11 px-2 text-xs font-semibold text-muted">
                    Remove
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <div className="flex rounded-lg border border-line p-0.5">
                    {(["percent", "hourly"] as BurdenBasis[]).map((basis) => (
                      <button
                        key={basis}
                        type="button"
                        aria-pressed={line.basis === basis}
                        onClick={() => edit(line.id, { basis })}
                        className={`min-h-11 rounded-md px-3 text-sm font-semibold ${line.basis === basis ? "bg-good text-accent-ink" : ""}`}
                      >
                        {basis === "percent" ? "%" : "$/hr"}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step={line.basis === "percent" ? 0.01 : 0.05}
                    aria-label={`${line.label} amount`}
                    value={line.basis === "percent" ? Math.round(line.percent * 10000) / 100 : line.hourly}
                    onChange={(event) => {
                      const next = event.target.valueAsNumber;
                      if (!Number.isFinite(next)) return;
                      edit(line.id, line.basis === "percent" ? { percent: next / 100 } : { hourly: next });
                    }}
                    className="min-h-11 w-28 rounded-lg border border-line bg-transparent px-2 text-sm"
                  />
                  <button
                    type="button"
                    aria-pressed={line.excluded}
                    onClick={() => edit(line.id, { excluded: !line.excluded })}
                    className="min-h-11 rounded-lg border border-line px-3 text-left text-sm"
                  >
                    {line.excluded ? "Already included" : "Counts in the rate"}
                  </button>
                </div>
                {line.group === "tax" && line.id !== "tax-med" ? (
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <label className="text-sm font-medium">
                      Wage base
                      <input
                        type="text"
                        inputMode="decimal"
                        value={line.wageBase == null ? "" : String(line.wageBase)}
                        onChange={(event) => {
                          const text = event.target.value.trim();
                          edit(line.id, { wageBase: text === "" ? null : Math.max(0, Number(text) || 0) });
                        }}
                        className="mt-1 min-h-11 w-full rounded-lg border border-line bg-transparent px-2 font-normal"
                      />
                    </label>
                    <label className="text-sm font-medium">
                      Wage-base source
                      <input value={line.wageBaseSource} onChange={(event) => edit(line.id, { wageBaseSource: event.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-transparent px-2 font-normal" />
                    </label>
                  </div>
                ) : null}
              </div>
            ))}
            <button
              type="button"
              className="min-h-11 text-sm font-semibold text-good"
              onClick={() =>
                onLines([
                  ...state.burdenLines,
                  {
                    id: uid("burden"),
                    group: section.id,
                    label: "Custom cost",
                    basis: section.id === "benefits" ? "hourly" : "percent",
                    percent: 0,
                    hourly: 0,
                    excluded: false,
                    wageBase: null,
                    wageBaseSource: "",
                  },
                ])
              }
            >
              Add line
            </button>
          </div>
        </div>
      ))}
      {warnings.map((warning) => (
        <p key={warning} className="rounded-lg border border-line bg-surface px-3 py-2 text-xs">{warning}</p>
      ))}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="text-muted">
            <tr>
              <th className="py-1 font-medium">Position</th>
              <th className="py-1 font-medium">People</th>
              <th className="py-1 font-medium">Wage</th>
              <th className="py-1 font-medium">Burden</th>
              <th className="py-1 font-medium">Burdened</th>
            </tr>
          </thead>
          <tbody>
            {rates.map((rate) => (
              <tr key={rate.id} className="border-t border-line">
                <td className="py-1">{rate.role}</td>
                <td className="py-1 tabular-nums">{rate.headcount}</td>
                <td className="py-1 tabular-nums">{money(rate.wage)}</td>
                <td className="py-1 tabular-nums">{money(rate.burdenDollars)} · {(rate.burdenPercent * 100).toFixed(2)}%</td>
                <td className="py-1 tabular-nums">{money(rate.burdenedRate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-sm font-medium">
          Profile name
          <input value={name} onChange={(event) => setName(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-2 font-normal" />
        </label>
        <label className="text-sm font-medium">
          Effective date
          <input type="date" value={effectiveDate} onChange={(event) => setEffectiveDate(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-2 font-normal" />
        </label>
        <label className="text-sm font-medium sm:col-span-2">
          Source
          <input value={source} onChange={(event) => setSource(event.target.value)} placeholder="Where this burden came from" className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-2 font-normal" />
        </label>
        <label className="text-sm font-medium sm:col-span-2">
          Verification
          <select value={status} onChange={(event) => setStatus(event.target.value as RateStatus)} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-2 font-normal">
            <option value="assumption">Estimating assumption</option>
            <option value="verified">Verified rate</option>
            <option value="published">Published union scale</option>
          </select>
        </label>
      </div>
      <button
        type="button"
        className="min-h-11 rounded-lg border border-line px-3"
        onClick={() => {
          onSaveProfile({
            id: uid("burden-profile"),
            name: name.trim() || `${state.market} ${state.laborClass} burden`,
            market: state.market,
            laborClass: state.laborClass,
            effectiveDate: effectiveDate || new Date().toISOString().slice(0, 10),
            source: source.trim() || "Saved from the active scenario. Not a verified cost unless marked that way.",
            status,
            lines: state.burdenLines.map((line) => ({ ...line })),
          });
          setName("");
          setSource("");
        }}
      >
        Save burden profile
      </button>
    </div>
  );
}

function profileRank(profile: BurdenProfile, state: DashboardState) {
  return (profile.market === state.market ? 2 : profile.market === "All markets" ? 1 : 0) + (profile.laborClass === state.laborClass ? 1 : 0);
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
  if (!Number.isFinite(self) || !Number.isFinite(sub)) {
    return <p className="mt-4 text-sm text-muted">Costs stay blank until the inputs are valid.</p>;
  }
  const raw = Math.max(self, sub, 1) * 1.12;
  const step = raw > 400 ? 100 : raw > 160 ? 40 : 20;
  const scale = Math.ceil(raw / step) * step;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  return (
    <div className="mt-5">
      <BarRow label="In-House Workforce" value={self} scale={scale} hot={cheaper !== "sub"} />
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
  if (!Number.isFinite(modeled)) return <p className="mt-4 text-sm text-muted">Break-even is not calculated for an incomplete or invalid scenario.</p>;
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

function RegionalFactor({ value, warning, onChange }: { value: number | null; warning: string | null; onChange: (value: number | null) => void }) {
  const [text, setText] = useState(value == null ? "" : String(value));
  useEffect(() => {
    if (value == null || !Number.isFinite(value)) return;
    if (Number(text) === value) return;
    setText(String(value));
  }, [value, text]);
  return (
    <label className="block text-sm font-medium">
      Regional factor
      <input
        type="text"
        inputMode="decimal"
        aria-invalid={warning != null}
        value={text}
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          const trimmed = next.trim();
          if (trimmed === "") onChange(null);
          else onChange(Number(trimmed));
        }}
        className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal"
      />
      {warning ? <p className="mt-1 text-xs font-normal text-bad">{warning}</p> : null}
    </label>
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

function RateLibrary({
  library,
  profiles,
  state,
  onApply,
  onLibrary,
  onProfiles,
  onApplyProfile,
}: {
  library: LibraryRate[];
  profiles: RateProfile[];
  state: DashboardState;
  onApply: (rate: LibraryRate) => void;
  onLibrary: (rates: LibraryRate[]) => void;
  onProfiles: (profiles: RateProfile[]) => void;
  onApplyProfile: (profile: RateProfile) => string[];
}) {
  const blank = (): LibraryRate => ({
    id: uid("rate"),
    name: "",
    value: 0,
    unit: RATE_UNITS.wage[0],
    market: state.market,
    laborClass: state.laborClass,
    workType: state.workType,
    effectiveDate: new Date().toISOString().slice(0, 10),
    source: "",
    status: "assumption",
    kind: "estimating",
    category: "wage",
    familyId: uid("family"),
    version: 1,
    basis: "base",
  });
  const [draft, setDraft] = useState<LibraryRate | null>(null);
  const [notice, setNotice] = useState("");
  const [leftId, setLeftId] = useState(library[0]?.id ?? "");
  const [rightId, setRightId] = useState(library[1]?.id ?? "");
  const [picked, setPicked] = useState<string[]>([]);
  const [profileName, setProfileName] = useState("");
  const left = library.find((rate) => rate.id === leftId);
  const right = library.find((rate) => rate.id === rightId);
  const compared = left && right ? compareRateVersions(left, right) : null;
  const fill = (category: RateCategory) => {
    const next = blank();
    next.category = category;
    next.unit = RATE_UNITS[category][0];
    if (category === "wage") next.value = state.positions[0]?.wage ?? 0;
    if (category === "production") next.value = state.crewProduction;
    if (category === "travel") {
      next.value = state.driverPayPercent * 100;
      next.unit = "%";
    }
    if (category === "lodging") next.value = state.lodging;
    if (category === "per-diem") next.value = state.perDiem;
    if (category === "equipment") next.value = state.equipRental;
    if (category === "supervision") {
      next.value = state.subSupervision;
      next.supervision = "sub";
    }
    if (category === "subcontract") next.value = state.subRate;
    if (category === "crew") {
      next.value = headcountOf(state.positions);
      next.positions = state.positions.map((position) => ({ ...position }));
    }
    if (category === "burden") {
      next.unit = "%";
      next.burdenLineId = "comp";
      next.value = 0;
    }
    setDraft(next);
    setNotice("");
  };
  const saveDraft = () => {
    if (!draft) return;
    if (!draft.name.trim() || !draft.source.trim() || !draft.effectiveDate) {
      setNotice("Name, source, and effective date are required. The rate was not saved.");
      return;
    }
    const problem = rateUnitProblem(draft);
    if (problem) {
      setNotice(problem);
      return;
    }
    const next = library.some((rate) => rate.id === draft.id) ? library.map((rate) => (rate.id === draft.id ? draft : rate)) : [draft, ...library];
    onLibrary(next);
    setDraft(null);
    setNotice("Saved in the library. The open scenario was not changed.");
  };
  return (
    <details className="rounded-xl border border-line bg-surface shadow-sm">
      <summary className="cursor-pointer px-4 py-3 text-base font-bold sm:px-5">Rate library</summary>
      <div className="space-y-4 px-4 pb-4 sm:px-5">
        <p className="text-sm text-muted">Rates stay in the library until you apply them. Applying changes only the scenario on screen. Saved scenarios keep their own numbers and the profile they were stored with.</p>
        {notice ? <p className="text-sm">{notice}</p> : null}
        <div className="flex flex-wrap gap-2">
          {(Object.keys(RATE_UNITS) as RateCategory[]).map((category) => (
            <button key={category} type="button" onClick={() => fill(category)} className="min-h-11 rounded-lg border border-line px-3 text-sm capitalize">{category}</button>
          ))}
        </div>
        {draft ? (
          <div className="grid gap-2 rounded-lg border border-line p-3 sm:grid-cols-2">
            <label className="text-sm font-medium">Name<input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-line px-2 font-normal" /></label>
            <label className="text-sm font-medium">Value<input type="number" value={draft.value} onChange={(event) => setDraft({ ...draft, value: event.target.valueAsNumber, status: draft.status === "published" ? "assumption" : draft.status })} className="mt-1 min-h-11 w-full rounded-lg border border-line px-2 font-normal" /></label>
            <label className="text-sm font-medium">Unit
              <select value={draft.unit} onChange={(event) => setDraft({ ...draft, unit: event.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-2 font-normal">
                {(draft.category ? RATE_UNITS[draft.category] : [draft.unit]).map((unit) => <option key={unit}>{unit}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium">Status
              <select value={draft.status === "published" ? "assumption" : draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value as RateStatus })} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-2 font-normal">
                <option value="assumption">Assumed</option>
                <option value="verified">Verified</option>
              </select>
            </label>
            <label className="text-sm font-medium">Market<input value={draft.market} onChange={(event) => setDraft({ ...draft, market: event.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-line px-2 font-normal" /></label>
            <label className="text-sm font-medium">Labor class<input value={draft.laborClass} onChange={(event) => setDraft({ ...draft, laborClass: event.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-line px-2 font-normal" /></label>
            <label className="text-sm font-medium">Effective date<input type="date" value={draft.effectiveDate} onChange={(event) => setDraft({ ...draft, effectiveDate: event.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-line px-2 font-normal" /></label>
            <label className="text-sm font-medium sm:col-span-2">Source<input value={draft.source} onChange={(event) => setDraft({ ...draft, source: event.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-line px-2 font-normal" /></label>
            {draft.category === "burden" ? (
              <label className="text-sm font-medium">Burden line
                <select value={draft.burdenLineId ?? ""} onChange={(event) => setDraft({ ...draft, burdenLineId: event.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-2 font-normal">
                  {state.burdenLines.map((line) => <option key={line.id} value={line.id}>{line.label}</option>)}
                </select>
              </label>
            ) : null}
            {draft.category === "supervision" ? (
              <label className="text-sm font-medium">Which supervision
                <select value={draft.supervision ?? "sub"} onChange={(event) => setDraft({ ...draft, supervision: event.target.value as "self" | "sub" })} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-2 font-normal">
                  <option value="sub">Subcontract supervision</option>
                  <option value="self">Company supervision</option>
                </select>
              </label>
            ) : null}
            <div className="flex gap-2 sm:col-span-2">
              <button type="button" onClick={saveDraft} className="min-h-11 rounded-lg bg-ink px-3 text-sm font-semibold text-surface">Save rate</button>
              <button type="button" onClick={() => setDraft(null)} className="min-h-11 rounded-lg border border-line px-3 text-sm">Cancel</button>
            </div>
          </div>
        ) : null}
        <ul className="space-y-2">
          {library.map((rate) => (
            <li key={rate.id} className="rounded-lg border border-line p-3 text-sm">
              <p className="font-medium">{rate.name} <span className="font-normal text-muted">v{rate.version ?? 1}</span></p>
              <p className="text-xs text-muted">{rate.category ?? "Uncategorized"} · {money(rate.value)} {rate.unit} · {rate.market} · {rate.laborClass} · {rate.effectiveDate}</p>
              <p className="text-xs text-muted">{rate.source || "No source."}</p>
              {rateFlag(rate) ? <p className="text-xs text-bad">{rateFlag(rate)}</p> : null}
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" disabled={Boolean(rateUnitProblem(rate))} onClick={() => onApply(rate)} className="min-h-11 rounded-lg border border-line px-3 disabled:text-muted">Apply</button>
                <button type="button" onClick={() => { setDraft({ ...rate, positions: rate.positions?.map((position) => ({ ...position })) }); setNotice(""); }} className="min-h-11 rounded-lg border border-line px-3">Edit</button>
                <button type="button" onClick={() => onLibrary([{ ...rate, id: uid("rate"), version: (rate.version ?? 1) + 1, familyId: rate.familyId || rate.id, status: "assumption", source: "" }, ...library])} className="min-h-11 rounded-lg border border-line px-3">New version</button>
              </div>
            </li>
          ))}
        </ul>
        <div className="rounded-lg border border-line p-3">
          <p className="font-medium">Compare versions</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <select value={leftId} onChange={(event) => setLeftId(event.target.value)} className="min-h-11 rounded-lg border border-line bg-surface px-2">{library.map((rate) => <option key={rate.id} value={rate.id}>{rate.name} v{rate.version ?? 1}</option>)}</select>
            <select value={rightId} onChange={(event) => setRightId(event.target.value)} className="min-h-11 rounded-lg border border-line bg-surface px-2">{library.map((rate) => <option key={rate.id} value={rate.id}>{rate.name} v{rate.version ?? 1}</option>)}</select>
          </div>
          {compared && left && right ? (
            <p className="mt-2 text-sm">{compared.sameUnit ? `Difference: ${money(compared.delta ?? 0)} ${right.unit}.` : "Units do not match, so the values were not subtracted."} {left.effectiveDate === right.effectiveDate ? "" : `Newer effective date: ${compared.newer === left.id ? left.name : right.name}.`}</p>
          ) : null}
        </div>
        <div className="rounded-lg border border-line p-3">
          <p className="font-medium">Rate profiles</p>
          <p className="mt-1 text-xs text-muted">A profile is a list of library rates. Duplicate keeps the same rates. Apply does not change saved scenarios.</p>
          <ul className="mt-2 space-y-2">
            {profiles.map((profile) => (
              <li key={profile.id} className="rounded-lg bg-bg p-3">
                <p className="font-medium">{profile.name}</p>
                <p className="text-xs text-muted">{profile.market} · {profile.laborClass} · {profile.effectiveDate} · {profile.status}</p>
                <p className="text-xs text-muted">{profile.source}</p>
                {rateFlag({ id: profile.id, name: profile.name, value: 1, unit: "$/SQ", market: profile.market, laborClass: profile.laborClass, workType: state.workType, effectiveDate: profile.effectiveDate, source: profile.source, status: profile.status, kind: "estimating" }) ? <p className="text-xs text-bad">{rateFlag({ id: profile.id, name: profile.name, value: 1, unit: "$/SQ", market: profile.market, laborClass: profile.laborClass, workType: state.workType, effectiveDate: profile.effectiveDate, source: profile.source, status: profile.status, kind: "estimating" })}</p> : null}
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" onClick={() => setNotice(onApplyProfile(profile).join(" ") || `Applied ${profile.name} to this scenario.`)} className="min-h-11 rounded-lg border border-line px-3">Apply to this scenario</button>
                  <button type="button" onClick={() => onProfiles([duplicateRateProfile(profile, uid("profile"), new Date().toISOString()), ...profiles])} className="min-h-11 rounded-lg border border-line px-3">Duplicate</button>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-3 space-y-2">
            {library.map((rate) => (
              <label key={rate.id} className="flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" checked={picked.includes(rate.id)} onChange={() => setPicked((current) => current.includes(rate.id) ? current.filter((id) => id !== rate.id) : [...current, rate.id])} />
                {rate.name}
              </label>
            ))}
            <input value={profileName} onChange={(event) => setProfileName(event.target.value)} placeholder="Profile name" className="min-h-11 w-full rounded-lg border border-line px-2" />
            <button
              type="button"
              onClick={() => {
                if (!profileName.trim() || !picked.length) {
                  setNotice("A profile needs a name and at least one rate. None was saved.");
                  return;
                }
                onProfiles([{ id: uid("profile"), name: profileName.trim(), market: state.market, laborClass: state.laborClass, effectiveDate: new Date().toISOString().slice(0, 10), source: "Saved from selected library rates.", status: "assumption", rateIds: picked, savedAt: new Date().toISOString() }, ...profiles]);
                setProfileName("");
                setPicked([]);
                setNotice("Profile saved. The open scenario was not changed.");
              }}
              className="min-h-11 rounded-lg bg-ink px-3 text-sm font-semibold text-surface"
            >
              Save profile
            </button>
          </div>
        </div>
      </div>
    </details>
  );
}

function TrueSubcontract({ state, result, onChange }: { state: DashboardState; result: ReturnType<typeof buildDashboard>; onChange: (partial: DashboardState) => void }) {
  const lines = state.subLines ?? legacySubLines(state);
  const gap = result.subAdjusted - result.subQuote;
  const edit = (id: string, partial: Partial<(typeof lines)[number]>) => onChange(updateSubLine(state, id, partial));
  return (
    <details className="rounded-xl border border-line bg-surface shadow-sm">
      <summary className="cursor-pointer px-4 py-3 text-base font-bold sm:px-5">True subcontract cost</summary>
      <div className="space-y-4 px-4 pb-4 sm:px-5">
        <p className="text-sm text-muted">Blank costs stay at zero. Nothing here is added just because a subcontractor is used. Day costs use subcontract production, not the in-house slider. Known costs and estimated allowances are labeled.</p>
        <label className="block max-w-xs text-sm font-medium">
          Subcontract production
          <span className="mt-1 flex min-h-11 items-center rounded-lg border border-line bg-surface">
            <input
              aria-label="Subcontract production"
              type="number"
              inputMode="decimal"
              step={0.5}
              value={state.subcontractProduction ?? ""}
              onChange={(event) => {
                const text = event.target.value.trim();
                const next = text === "" ? null : event.target.valueAsNumber;
                onChange({ ...state, subcontractProduction: text !== "" && !Number.isFinite(next) ? state.subcontractProduction : next, subcontractProductionSource: "entered" });
              }}
              className="min-h-11 w-full bg-transparent px-3 font-normal"
            />
            <span className="pr-3 text-xs whitespace-nowrap text-muted">SQ/day</span>
          </span>
        </label>
        {state.subcontractProductionSource === "illustrative" ? <p className="text-xs text-muted">Illustrative default, 16 SQ/day. Not a verified subcontract production rate.</p> : null}
        {result.subProductionNote ? <p className="text-sm text-bad">{result.subProductionNote}</p> : null}
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <Row label="Quoted subcontract rate" value={rateText(result.subQuote)} />
          <Row label="Retained costs" value={rateText(result.subRetained)} />
          <Row label={state.includeExclusions ? "Excluded costs" : "Excluded costs · Not Applied"} value={state.includeExclusions ? rateText(result.subExcluded) : "$0.00/SQ"} />
          <Row label="Adjusted subcontract cost" value={rateText(result.subAdjusted)} />
        </dl>
        <p className="text-sm font-medium">
          {Number.isFinite(gap) ? `Adjusted cost is ${money(Math.abs(gap))} per square ${gap > 0.005 ? "more" : gap < -0.005 ? "less" : "the same as"} the quoted rate.` : "Adjusted cost is not calculated until production is valid."}
          {Math.abs(result.subAdjusted - result.subPerSq) > 0.02 ? " The adjusted cost does not match the dashboard." : ""}
        </p>
        <button type="button" aria-pressed={state.includeExclusions} onClick={() => onChange({ ...state, includeExclusions: !state.includeExclusions })} className="min-h-11 rounded-lg border border-line px-3 text-left text-sm">
          Include excluded costs in the comparison: {state.includeExclusions ? "On" : "Off"}. Entered amounts are kept either way.
        </button>
        <div className="space-y-3">
          {lines.map((line) => {
            const priced = result.subCostLines.find((item) => item.id === line.id);
            return (
              <div key={line.id} className="rounded-lg border border-line p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{line.label}</p>
                  <p className="text-sm tabular-nums">{priced && priced.applied > 0 ? rateText(priced.applied) : "$0.00/SQ"}{priced?.note ? ` · ${priced.note}` : ""}</p>
                </div>
                <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="text-sm font-medium">
                    Unit
                    <select className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-2 font-normal" value={line.basis} onChange={(event) => edit(line.id, { basis: event.target.value as SubCostBasis })}>
                      <option value="sq">$ per square</option>
                      <option value="day">$ per day</option>
                      <option value="fixed">Fixed amount</option>
                      <option value="percent">Percent of quoted rate</option>
                    </select>
                  </label>
                  <label className="text-sm font-medium">
                    Amount
                    <input type="number" value={line.amount} step={line.basis === "percent" ? 0.5 : 1} onChange={(event) => edit(line.id, { amount: event.target.value === "" ? Number.NaN : event.target.valueAsNumber })} className="mt-1 min-h-11 w-full rounded-lg border border-line px-2 font-normal" />
                  </label>
                  <label className="text-sm font-medium">
                    Who pays
                    <select className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-2 font-normal" value={line.id === "sub-labor" ? "quoted" : line.bucket} disabled={line.id === "sub-labor"} onChange={(event) => edit(line.id, { bucket: event.target.value as SubCostBucket })}>
                      <option value="quoted">Inside the quoted price</option>
                      <option value="retained">Contractor still pays</option>
                      <option value="excluded">Excluded until included</option>
                    </select>
                  </label>
                  <label className="text-sm font-medium">
                    Quality
                    <select className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-2 font-normal" value={line.quality} onChange={(event) => edit(line.id, { quality: event.target.value as SubCostQuality })}>
                      <option value="known">Known cost</option>
                      <option value="allowance">Estimated allowance</option>
                    </select>
                  </label>
                </div>
                {line.basis === "fixed" ? (
                  <label className="mt-2 block text-sm font-medium">
                    Squares this amount covers
                    <input type="number" value={line.coversSquares ?? ""} placeholder="Required" onChange={(event) => edit(line.id, { coversSquares: event.target.value === "" ? null : event.target.valueAsNumber })} className="mt-1 min-h-11 w-full rounded-lg border border-line px-2 font-normal" />
                  </label>
                ) : null}
                {line.id === "sub-labor" ? null : (
                  <button type="button" aria-pressed={line.alreadyIncluded} onClick={() => edit(line.id, { alreadyIncluded: !line.alreadyIncluded })} className="mt-2 min-h-11 rounded-lg border border-line px-3 text-sm">
                    {line.alreadyIncluded ? "Already included. Not added again." : "Add this cost. It is not inside another line."}
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {result.subWarnings.map((warning, index) => (
          <p key={`${warning}-${index}`} className="rounded-lg border border-line bg-bg px-3 py-2 text-xs">{warning}</p>
        ))}
      </div>
    </details>
  );
}

function ProductionBar({ state, onChange }: { state: DashboardState; onChange: (crewProduction: number) => void }) {
  const perWorker = workerProduction(state);
  const production = Number.isFinite(state.crewProduction) ? state.crewProduction : 0;
  return (
    <div className="mx-auto max-w-[1240px] px-4 pb-3 sm:px-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <p className="text-xs font-semibold tracking-wide text-muted uppercase md:w-40 md:shrink-0">Crew production</p>
        <input
          aria-label="Crew production slider"
          type="range"
          min={Math.min(4, production)}
          max={Math.max(48, production)}
          step={0.5}
          value={production}
          onChange={(event) => onChange(Number(event.target.value))}
          className="h-11 w-full min-w-0 flex-1 accent-[var(--color-good)]"
        />
        <label className="flex items-center gap-2 md:ml-auto">
          <span className="sr-only">Crew production amount</span>
          <input
            aria-label="Crew production"
            type="number"
            inputMode="decimal"
            step={0.5}
            value={Number.isFinite(state.crewProduction) ? state.crewProduction : ""}
            onChange={(event) => {
              const next = event.target.valueAsNumber;
              if (Number.isFinite(next)) onChange(next);
            }}
            className="min-h-11 w-24 rounded-lg border border-line bg-surface px-3 text-sm tabular-nums"
          />
          <span className="text-sm whitespace-nowrap text-muted">SQ/day</span>
        </label>
      </div>
      <p className="mt-1 text-xs text-muted md:pl-40">{Number.isFinite(perWorker) ? `${perWorker.toFixed(2)} SQ per worker per day` : "SQ per worker per day needs a crew and a numeric production rate."}</p>
    </div>
  );
}

function RateNotice({ state, onApply }: { state: DashboardState; onApply: (state: DashboardState) => void }) {
  const notice = rateTransparency(state);
  if (!notice.warning && !notice.unavailable) return null;
  const apply = () => {
    if (notice.apply === "union") {
      const scale = unionScaleForMarket(state.market);
      if (scale) onApply(applyUnionScale(state, scale.id));
      return;
    }
    if (notice.apply === "open-shop") onApply(applyUnionScale(state, "baseline"));
  };
  return (
    <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-x-4 gap-y-2 px-4 pb-3 sm:px-6">
      <p className="text-sm">
        <span className="font-semibold">{notice.classification}</span>
        <span className="text-muted"> · {notice.status}. {notice.source}</span>
      </p>
      {notice.unavailable ? <p className="text-sm font-semibold">Verified rate unavailable.</p> : null}
      {notice.warning ? <p className="text-sm">{notice.warning}</p> : null}
      {notice.apply ? (
        <button type="button" onClick={apply} className="min-h-11 rounded-lg bg-ink px-3 text-sm font-semibold text-surface">
          Apply Available Rate Profile
        </button>
      ) : null}
    </div>
  );
}

function CrewOptimizer({ state, presets, onApply, onMin }: { state: DashboardState; presets: CrewTemplate[]; onApply: (partial: Partial<DashboardState>) => void; onMin: (minForemen: number) => void }) {
  const [mode, setMode] = useState<"same" | "per-worker">("same");
  const [squaresPerWorker, setSquaresPerWorker] = useState<number | null>(null);
  const compared = useMemo(() => compareCrewSizes(state, presets, { mode, squaresPerWorker }), [state, presets, mode, squaresPerWorker]);
  const priced = compared.cards.filter((card) => card.ranked && Number.isFinite(card.selfPerSq));
  const lowest = priced.length ? Math.min(...priced.map((card) => card.selfPerSq)) : Number.NaN;
  return (
    <article className="rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
      <h2 className="text-lg font-bold">Crew optimizer</h2>
      <p className="mt-1 text-sm text-muted">{compared.assumption} {compared.disclaimer}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          Production assumption
          <select className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal" value={mode} onChange={(event) => setMode(event.target.value as "same" | "per-worker")}>
            <option value="same">Same squares as the current crew</option>
            <option value="per-worker">Entered squares per worker-day</option>
          </select>
        </label>
        {mode === "per-worker" ? (
          <NumberField label="Squares per worker-day" suffix="SQ" value={squaresPerWorker ?? 0} step={0.05} onChange={(value) => setSquaresPerWorker(value)} />
        ) : null}
        <div>
          <p className="text-sm font-medium">Minimum required foremen</p>
          <div className="mt-1 flex items-center gap-2">
            <div className="grid flex-1 grid-cols-3 gap-1 rounded-lg bg-bg p-1">
              {[0, 1, 2].map((count) => (
                <button key={count} type="button" aria-pressed={state.minForemen === count && state.minForemenConfirmed} onClick={() => onMin(count)} className={`min-h-11 rounded-md text-sm font-semibold ${state.minForemen === count && state.minForemenConfirmed ? "bg-good text-accent-ink" : ""}`}>
                  {count}
                </button>
              ))}
            </div>
            <label className="text-xs font-semibold text-muted">
              Custom
              <input
                type="number"
                inputMode="numeric"
                step={1}
                aria-label="Custom foreman minimum"
                value={Number.isFinite(state.minForemen) ? state.minForemen : 0}
                onChange={(event) => {
                  const next = event.target.valueAsNumber;
                  if (Number.isFinite(next)) onMin(next);
                }}
                className="mt-1 min-h-11 w-20 rounded-lg border border-line bg-surface px-2 text-sm font-normal text-ink"
              />
            </label>
          </div>
        </div>
      </div>
      <div className="mt-4 grid gap-3 lg:grid-cols-3">
        {compared.cards.map((card) => {
          const best = card.ranked && card.id !== "current" && Number.isFinite(card.selfPerSq) && card.selfPerSq === lowest;
          return (
            <div key={card.id} className={`rounded-xl border p-3 ${best ? "border-good" : "border-line"}`}>
              <p className="text-xs font-semibold tracking-wide text-muted uppercase">{card.eligibility}</p>
              {best ? <p className="text-xs font-semibold text-good">Lowest modeled cost</p> : null}
              <p className="mt-1 font-bold">{card.title}</p>
              <p className="text-sm text-muted">{card.composition}</p>
              <p className="mt-1 text-xs text-muted">{card.assumptionStatus}</p>
              {card.feasible ? (
                <dl className="mt-3 space-y-1 text-sm">
                  <Row label="Headcount" value={String(card.headcount)} />
                  <Row label="Foremen" value={String(card.foremen)} />
                  <Row label="Production participation" value={card.participation} />
                  <Row label="SQ per worker per day" value={card.perWorker == null ? "—" : card.perWorker.toFixed(2)} />
                  <Row label="Burdened rate" value={`${money(card.burdenedRate)}/hr`} />
                  <Row label="Daily crew cost" value={money(card.selfDay)} />
                  <Row label="Production per day" value={sqText(card.production ?? Number.NaN)} />
                  <Row label="Labor-hours per square" value={Number.isFinite(card.laborHoursPerSq) ? card.laborHoursPerSq.toFixed(2) : "—"} />
                  <Row label="Cost per square" value={rateText(card.selfPerSq)} />
                  <Row label="Versus current" value={card.id === "current" ? "Current" : `${card.delta > 0 ? "+" : card.delta < 0 ? "−" : ""}${money(Math.abs(card.delta))}/SQ`} />
                </dl>
              ) : (
                <div className="mt-3">
                  <p className="text-sm text-muted">Foremen {card.foremen} · {card.participation}</p>
                  <p className="mt-1 text-sm font-medium">{card.missing}</p>
                </div>
              )}
              {card.productivityNote ? <p className="mt-3 text-sm">{card.productivityNote}</p> : null}
              {card.feasible && !card.ranked ? <p className="mt-2 text-sm font-medium">{card.missing}</p> : null}
              <button
                type="button"
                disabled={!card.ranked || card.id === "current"}
                onClick={() => onApply({ positions: card.positions.map((position) => ({ ...position })), crewProduction: card.production ?? state.crewProduction })}
                className="mt-3 min-h-11 rounded-lg bg-ink px-3 text-sm font-semibold text-surface disabled:opacity-40"
              >
                Apply to Scenario
              </button>
            </div>
          );
        })}
      </div>
    </article>
  );
}

function lineBasis(state: DashboardState) {
  return state.subLines?.find((item) => item.id === "sub-labor")?.basis ?? "sq";
}

function SensitivityPanel({ state, result, onChange }: { state: DashboardState; result: ReturnType<typeof buildDashboard>; onChange: (partial: Partial<DashboardState>) => void }) {
  const sensitivity = productionSensitivity(state);
  const narrative = sensitivityNarrative(state);
  const perWorker = workerProduction(state);
  return (
    <article className="rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
      <h2 className="text-lg font-bold">Production sensitivity</h2>
      <p className="mt-1 text-sm text-muted">
        {state.holdCrewCost
          ? "Crew size, wages, burden, schedule, and deployment stay constant. Only production changes."
          : "Paid hours change with the bands, so the crew-day cost changes. Crew size and wage rates stay the same."}
      </p>
      {narrative.at ? <p className="mt-3 text-sm font-medium">{narrative.at}</p> : null}
      <p className="mt-1 text-sm">{narrative.crossover}</p>
      {narrative.subMoves ? <p className="mt-1 text-xs text-muted">The subcontract line changed because subcontract production changed. The in-house slider does not move it.</p> : <p className="mt-1 text-xs text-muted">The subcontract line stays at the subcontract production rate. It does not follow the in-house slider.</p>}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <NumberField label="Production per worker-day" suffix="SQ" value={Number.isFinite(perWorker) ? perWorker : 0} step={0.05} onChange={(value) => onChange(withWorkerProduction(state, value))} />
        <NumberField label="Paid hours per day" suffix="hr" value={Number.isFinite(result.paidHours) ? result.paidHours : state.hoursPerDay} step={0.5} onChange={(paid) => onChange(withPaidHours(state, paid))} />
        <label className="block text-sm font-medium">
          Productive hours per day
          <input
            type="text"
            inputMode="decimal"
            value={state.productiveHours == null ? "" : String(state.productiveHours)}
            onChange={(event) => {
              const text = event.target.value.trim();
              onChange({ productiveHours: text === "" ? null : Number(text) });
            }}
            className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal"
          />
        </label>
        <button type="button" aria-pressed={state.holdCrewCost} onClick={() => onChange({ holdCrewCost: !state.holdCrewCost })} className="min-h-11 rounded-lg border border-line px-3 text-left">
          Hold crew-day cost constant: {state.holdCrewCost ? "On" : "Off"}
        </button>
      </div>
      {headcountOf(state.positions) <= 0 ? <p className="mt-2 text-xs text-muted">Add crew members before production per worker can be set. The crew was not changed.</p> : null}
      {sensitivity.note ? <p className="mt-3 text-sm text-bad">{sensitivity.note}</p> : null}
      <SensitivityChart curve={sensitivity.curve} breakEven={state.holdCrewCost ? result.breakEven : Number.NaN} current={result.crewSquares} currentCost={result.selfPerSq} />
      <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
        <Row label="Current production" value={sqText(result.crewSquares)} />
        <Row label="Break-even production" value={state.holdCrewCost ? sqText(result.breakEven) : "—"} />
        <Row label="Cost per square" value={Number.isFinite(result.selfPerSq) ? rateText(result.selfPerSq) : "—"} />
        <Row label="Savings per additional SQ" value={sensitivity.savingsPerSq == null ? "—" : `${money(sensitivity.savingsPerSq)} /SQ`} />
      </dl>
      {sensitivity.points.length ? (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[28rem] text-left text-sm">
            <thead className="text-xs tracking-wide text-muted uppercase">
              <tr>
                <th className="py-2 font-medium">Production</th>
                <th className="py-2 font-medium">SQ/day</th>
                <th className="py-2 font-medium">In-house</th>
                <th className="py-2 font-medium">Subcontract</th>
              </tr>
            </thead>
            <tbody>
              {sensitivity.points.map((point) => (
                <tr key={point.label} className={`border-t border-line ${point.factor === 1 ? "font-semibold" : ""}`}>
                  <th className="py-2 font-medium">{point.label}</th>
                  <td className="py-2 tabular-nums">{Number.isFinite(point.production) ? point.production.toFixed(2) : "—"}</td>
                  <td className="py-2 tabular-nums">{rateText(point.selfPerSq)}</td>
                  <td className="py-2 tabular-nums">{rateText(point.subPerSq)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </article>
  );
}

function SensitivityChart({ curve, breakEven, current, currentCost }: { curve: { production: number; selfPerSq: number; subPerSq: number }[]; breakEven: number; current: number; currentCost: number }) {
  const points = curve.filter((point) => Number.isFinite(point.production) && Number.isFinite(point.selfPerSq) && Number.isFinite(point.subPerSq));
  if (points.length < 2) return <p className="mt-4 text-sm text-muted">The chart is hidden until production and hours are greater than zero.</p>;
  const width = 640;
  const height = 220;
  const pad = { left: 48, right: 12, top: 16, bottom: 32 };
  const xMin = Math.min(...points.map((point) => point.production));
  const xMax = Math.max(...points.map((point) => point.production));
  const yValues = points.flatMap((point) => [point.selfPerSq, point.subPerSq]);
  if (Number.isFinite(currentCost)) yValues.push(currentCost);
  const yMin = Math.min(...yValues);
  const yMax = Math.max(...yValues);
  const xSpan = xMax - xMin || 1;
  const ySpan = yMax - yMin || 1;
  const xOf = (value: number) => pad.left + ((value - xMin) / xSpan) * (width - pad.left - pad.right);
  const yOf = (value: number) => pad.top + (1 - (value - yMin) / ySpan) * (height - pad.top - pad.bottom);
  const selfLine = points.map((point) => `${xOf(point.production)},${yOf(point.selfPerSq)}`).join(" ");
  const subLine = points.map((point) => `${xOf(point.production)},${yOf(point.subPerSq)}`).join(" ");
  const lower = points.slice(0, -1).flatMap((point, index) => {
    const next = points[index + 1];
    if (point.selfPerSq > point.subPerSq || next.selfPerSq > next.subPerSq) return [];
    return [`${xOf(point.production)},${yOf(point.selfPerSq)} ${xOf(next.production)},${yOf(next.selfPerSq)} ${xOf(next.production)},${yOf(next.subPerSq)} ${xOf(point.production)},${yOf(point.subPerSq)}`];
  });
  const showBreak = Number.isFinite(breakEven) && breakEven >= xMin && breakEven <= xMax;
  const showCurrent = Number.isFinite(current) && Number.isFinite(currentCost) && current >= xMin && current <= xMax;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Production sensitivity chart" className="mt-4 h-56 w-full">
      <line x1={pad.left} y1={height - pad.bottom} x2={width - pad.right} y2={height - pad.bottom} stroke="currentColor" strokeOpacity="0.2" />
      <line x1={pad.left} y1={pad.top} x2={pad.left} y2={height - pad.bottom} stroke="currentColor" strokeOpacity="0.2" />
      {lower.map((points) => <polygon key={points} points={points} fill="var(--color-good)" opacity="0.16" />)}
      <polyline fill="none" stroke="currentColor" strokeOpacity="0.45" strokeDasharray="4 4" strokeWidth="2" points={subLine} />
      <polyline fill="none" stroke="var(--color-good)" strokeWidth="2.5" points={selfLine} />
      {showBreak ? <line x1={xOf(breakEven)} y1={pad.top} x2={xOf(breakEven)} y2={height - pad.bottom} stroke="var(--color-good)" strokeDasharray="2 3" /> : null}
      {showBreak ? <text x={xOf(breakEven) + 4} y={pad.top + 12} fill="currentColor" fontSize="11">Break-even</text> : null}
      {showCurrent ? <circle cx={xOf(current)} cy={yOf(currentCost)} r="4" fill="currentColor" /> : null}
      {showCurrent ? <text x={Math.min(xOf(current) + 6, width - 70)} y={yOf(currentCost) - 6} fill="currentColor" fontSize="11">Current</text> : null}
      <text x={pad.left} y={height - 8} fill="currentColor" fontSize="11">SQ/day. Solid in-house. Dashed subcontract. Shaded area is the lower in-house cost.</text>
    </svg>
  );
}

function CompareView({
  catalog,
  slots,
  strategies,
  onSlot,
  onStrategy,
  onEdit,
  onClone,
  onSave,
  onClose,
}: {
  catalog: SavedScenario[];
  slots: string[];
  strategies: Array<Strategy | null>;
  onSlot: (index: number, id: string) => void;
  onStrategy: (index: number, strategy: Strategy) => void;
  onEdit: (scenario: SavedScenario) => void;
  onClone: (scenario: SavedScenario) => void;
  onSave: (scenario: SavedScenario, index: number) => void;
  onClose: () => void;
}) {
  const chosen: SavedScenario[] = slots.map((id, index) => {
    const found = catalog.find((scenario) => scenario.id === id) ?? catalog[index] ?? catalog[0];
    return { ...found, strategy: strategies[index] ?? found.strategy ?? "self" };
  });
  const compared = compareScenarios(chosen);
  return (
    <section className="mx-auto max-w-[1240px] px-4 py-4 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Compare scenarios</h2>
          <p className="mt-1 text-sm text-muted">Three independent strategies. Editing one does not change the others. Costs come from the same dashboard engine.</p>
        </div>
        <button type="button" onClick={onClose} className="min-h-11 rounded-lg border border-line bg-surface px-3 text-sm font-medium">Return to dashboard</button>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {compared.map((scenario, index) => (
          <article key={`${scenario.id}-${index}`} className={`rounded-xl border bg-surface p-4 shadow-sm ${scenario.lowest ? "border-good" : "border-line"}`}>
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-bold">{scenario.name}</h3>
              {scenario.lowest ? <span className="rounded-full bg-good px-2 py-1 text-xs font-semibold text-accent-ink">Lowest</span> : null}
            </div>
            {chosen[index].profileName ? <p className="mt-1 text-xs text-muted">Rate profile: {chosen[index].profileName}{chosen[index].profileEdited ? ". Edited after it was applied. Saved numbers were not changed." : ""}</p> : null}
            <label className="mt-3 block text-sm font-medium">
              Scenario
              <select className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal" value={slots[index]} onChange={(event) => onSlot(index, event.target.value)}>
                {catalog.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </label>
            <div className="mt-3 grid grid-cols-2 gap-1 rounded-lg bg-bg p-1">
              {(["self", "sub"] as const).map((strategy) => (
                <button key={strategy} type="button" aria-pressed={scenario.strategy === strategy} onClick={() => onStrategy(index, strategy)} className={`min-h-11 rounded-md text-sm font-semibold ${scenario.strategy === strategy ? "bg-good text-accent-ink" : ""}`}>
                  {strategy === "self" ? "In-house" : "Subcontract"}
                </button>
              ))}
            </div>
            <dl className="mt-4 space-y-2 text-sm">
              <Row label={scenario.strategy === "sub" ? "Combined modeled cost / day" : "Crew cost per day"} value={money(scenario.dayCost)} />
              {scenario.strategy === "sub" ? (
                <>
                  <Row label="Subcontract contract value / day" value={money(scenario.result.subContractDay)} />
                  <Row label="Retained contractor costs / day" value={money(scenario.result.subRetainedDay)} />
                </>
              ) : null}
              <Row label="Labor cost per hour" value={scenario.strategy === "self" ? money(scenario.result.laborCostPerHour) : "—"} />
              <Row label="Cost per square" value={Number.isFinite(scenario.unitCost) ? rateText(scenario.unitCost) : "—"} />
              <Row label="Labor-hours per square" value={scenario.strategy === "self" && Number.isFinite(scenario.result.laborHoursPerSq) ? scenario.result.laborHoursPerSq.toFixed(2) : "—"} />
              <Row label="Production per day" value={sqText(scenario.result.crewSquares)} />
              <Row label="Break-even production" value={sqText(scenario.result.breakEven)} />
              <Row label="Difference from lowest" value={scenario.lowest ? "Lowest" : Number.isFinite(scenario.delta) ? `${money(scenario.delta)} /SQ` : "—"} />
            </dl>
            {scenario.strategy === "sub" ? <p className="mt-2 text-xs text-muted">The subcontract price is not an hourly crew rate, so labor hours stay blank.</p> : null}
            {scenario.result.blocked ? <p className="mt-2 text-xs text-bad">{scenario.result.blocked}</p> : null}
            <details className="mt-4 border-t border-line pt-3">
              <summary className="cursor-pointer text-sm font-semibold">Cost comparison</summary>
              <div className="mt-3 space-y-2">
                {scenario.result.parts.map((part) => (
                  <div key={part.label} className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-2 text-xs">
                    <span>{part.label}</span>
                    <span className="tabular-nums">{part.self == null ? "—" : money(part.self)}</span>
                    <span className="tabular-nums">{part.sub == null ? "—" : money(part.sub)}</span>
                  </div>
                ))}
                <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-2 border-t border-line pt-2 text-xs font-semibold">
                  <span>Total</span>
                  <span className="tabular-nums">{rateText(scenario.result.selfPerSq)}</span>
                  <span className="tabular-nums">{rateText(scenario.result.subPerSq)}</span>
                </div>
              </div>
            </details>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => onEdit(scenario)} className="min-h-11 rounded-lg border border-line px-3 text-sm font-semibold">Edit</button>
              <button type="button" onClick={() => onClone(scenario)} className="min-h-11 rounded-lg border border-line px-3 text-sm font-semibold">Clone</button>
              <button type="button" onClick={() => onSave(scenario, index)} className="min-h-11 rounded-lg bg-ink px-3 text-sm font-semibold text-surface">Save</button>
            </div>
          </article>
        ))}
      </div>
      <CostDifference compared={compared} />
    </section>
  );
}

function CostDifference({ compared }: { compared: ReturnType<typeof compareScenarios> }) {
  const finite = compared.filter((scenario) => Number.isFinite(scenario.unitCost));
  const lowest = finite.find((scenario) => scenario.lowest) ?? finite[0];
  if (!lowest) return null;
  const max = Math.max(...finite.map((scenario) => scenario.unitCost), 1);
  return (
    <section className="mt-4 rounded-xl border border-line bg-surface p-4 shadow-sm">
      <h3 className="font-bold">Why the costs differ</h3>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {compared.map((scenario, index) => {
          const slices = strategySlices(scenario.result, scenario.strategy ?? "self").filter((slice) => slice.perSq > 0.005);
          return (
            <div key={`${scenario.id}-bar-${index}`}>
              <p className="text-sm font-semibold">{scenario.name}</p>
              <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-bg" aria-hidden="true">
                {slices.map((slice) => (
                  <span key={slice.key} className="h-full bg-good" style={{ width: `${(slice.perSq / max) * 100}%`, opacity: 0.35 + (slices.indexOf(slice) % 3) * 0.2 }} />
                ))}
              </div>
              <ul className="mt-2 space-y-1 text-xs">
                {slices.map((slice) => (
                  <li key={slice.key} className="flex justify-between gap-3"><span>{slice.label}</span><span className="tabular-nums">{rateText(slice.perSq)}</span></li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <div className="mt-4 space-y-3">
        {finite.filter((scenario) => scenario !== lowest).map((scenario) => {
          const gap = explainCostGap(lowest, scenario);
          return (
            <div key={scenario.id}>
              <p className="text-sm font-medium">{gap.summary}</p>
              {gap.lines.map((line) => <p key={line} className="mt-1 text-sm text-muted">{line}</p>)}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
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

function CrewEditor({ positions, onChange, onSaveTemplate }: { positions: DashboardState["positions"]; onChange: (positions: DashboardState["positions"]) => void; onSaveTemplate: (name: string) => void }) {
  const [name, setName] = useState("Custom crew");
  const update = (id: string, partial: Partial<DashboardState["positions"][number]>) =>
    onChange(positions.map((position) => (position.id === id ? { ...position, ...partial } : position)));
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">{headcountOf(positions)} people. Wages are straight-time base rates, before burden. The blended rate updates from headcount, not from an unconnected override.</p>
      {positions.map((position, index) => (
        <div key={position.id} className="space-y-2 rounded-lg border border-line p-2">
          <div className="grid grid-cols-[minmax(0,1fr)_5rem_6rem_auto] gap-2">
            <input aria-label="Role" value={position.role} onChange={(event) => update(position.id, { role: event.target.value })} className="min-h-11 rounded-lg border border-line px-2 text-sm" />
            <input aria-label="Headcount" type="number" min={0} step={1} value={position.headcount} onChange={(event) => update(position.id, { headcount: event.target.valueAsNumber || 0 })} className="min-h-11 rounded-lg border border-line px-2 text-sm" />
            <input aria-label="Hourly wage" type="number" min={0} step={0.25} value={position.wage} onChange={(event) => update(position.id, { wage: event.target.valueAsNumber || 0 })} className="min-h-11 rounded-lg border border-line px-2 text-sm" />
            <button type="button" className="min-h-11 px-2 text-sm text-bad" disabled={positions.length === 1} onClick={() => onChange(positions.filter((item) => item.id !== position.id))}>Remove</button>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="text-xs font-semibold text-muted">
              Role classification
              <select aria-label={`Role classification ${index + 1}`} value={position.classification || ""} onChange={(event) => onChange(positions.map((item) => (item.id === position.id ? classifyPosition(item, event.target.value as RoleClass | "") : item)))} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-2 text-sm font-normal text-ink">
                <option value="">Unconfirmed</option>
                <option value="Foreman">Foreman</option>
                <option value="Lead Installer">Lead Installer</option>
                <option value="Installer">Installer</option>
                <option value="Other">Other</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-muted">
              Counts toward supervision
              <select aria-label={`Counts toward supervision ${index + 1}`} value={position.countsAsForeman == null ? "unconfirmed" : position.countsAsForeman ? "yes" : "no"} onChange={(event) => update(position.id, event.target.value === "unconfirmed" ? { countsAsForeman: undefined } : { countsAsForeman: event.target.value === "yes" })} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-2 text-sm font-normal text-ink">
                <option value="unconfirmed">Unconfirmed</option>
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-muted">
              Counts toward production
              <select aria-label={`Counts toward production ${index + 1}`} value={position.countsAsProduction == null ? "unconfirmed" : position.countsAsProduction ? "yes" : "no"} onChange={(event) => update(position.id, event.target.value === "unconfirmed" ? { countsAsProduction: undefined } : { countsAsProduction: event.target.value === "yes" })} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-2 text-sm font-normal text-ink">
                <option value="unconfirmed">Unconfirmed</option>
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </select>
            </label>
          </div>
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
