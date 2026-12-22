import { useEffect, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { ProjectModeler } from "@/components/project-modeler";
import {
  applyFederalWageBases,
  applyRate,
  applyRateProfile,
  applySchedule,
  assumptionStatus,
  blendedWage,
  buildDashboard,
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
  headcountOf,
  hoursProductionMatrix,
  includedCostLabels,
  keepRetiredCosts,
  removeRetiredDefaults,
  unconfirmedRetiredCosts,
  modelProject,
  projectSizeFromField,
  projectSizeFromSlider,
  PROJECT_SIZE_MAX,
  PROJECT_SIZE_MIN,
  PROJECT_SIZE_STEP,
  subcontractTransparency,
  applyCrewCount,
  legacySubLines,
  normalizeLibraryRate,
  normalizeState,
  productionSensitivity,
  rateFlag,
  rateUnitProblem,
  referenceScenarios,
  RATE_UNITS,
  refreshSchedulePay,
  SCHEDULES,
  scheduleSummary,
  sensitivityNarrative,
  strategySlices,
  updateSubLine,
  QUICK_BURDEN,
  wagesAreUniform,
  withPaidHours,
  withUniformWage,
  withWorkerProduction,
  withWorkweek,
  withoutUnionAssumptions,
  workerProduction,
  workweekDays,
  type BurdenBasis,
  type BurdenGroup,
  type BurdenLine,
  type BurdenProfile,
  type CrewTemplate,
  type DashboardResult,
  type DashboardState,
  type LibraryRate,
  type PositionBurden,
  type ProjectModel,
  type RateCategory,
  type RateProfile,
  type RateStatus,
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

function TravelLines({ split }: { split: DashboardResult["travelIncluded"] }) {
  const rows = [
    ["Driver base wages", split.driverWages],
    ["Passenger base wages", split.passengerWages],
    ["Overtime premium", split.overtimePremium],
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

function entered(value: number) {
  return Number.isFinite(value) && Math.abs(value) > 0.0001;
}

/** Departures from a fresh comparison. A zero overhead line is not an extra. */
function advancedNotes(state: DashboardState, burden: number) {
  const notes: string[] = [];
  if (!Number.isFinite(burden) || Math.abs(burden - QUICK_BURDEN) >= 0.001) {
    notes.push(Number.isFinite(burden) ? `payroll burden ${(burden * 100).toFixed(1)}%` : "payroll burden incomplete");
  }
  const active = state.positions.filter((position) => Number.isFinite(position.headcount) && position.headcount > 0);
  if (active.length > 1) notes.push(wagesAreUniform(state.positions) ? "multiple positions" : "mixed wages");
  if (state.schedule !== "5x8" || state.ot !== "base") notes.push(state.schedule === "custom" ? "custom schedule" : `${state.schedule.replace("x", "×")} schedule`);
  if (state.deployment !== "local") notes.push(`${state.deployment} deployment`);
  const travelEntered =
    entered(state.lodging) ||
    entered(state.mileage) ||
    entered(state.vehicles) ||
    entered(state.paidTravelHours) ||
    entered(state.mobilization) ||
    entered(state.driverCount) ||
    entered(state.passengerCount) ||
    entered(state.driverHours) ||
    entered(state.passengerHours) ||
    (state.deployment !== "local" && entered(state.perDiem));
  if (travelEntered) notes.push(state.deployment === "local" ? "travel costs entered (not added while local)" : "travel pay or expenses");
  if (entered(state.equipRental) || entered(state.equipOwnership) || entered(state.equipFuel) || entered(state.equipMaintenance) || entered(state.consumables)) {
    notes.push("equipment or consumables");
  }
  if (entered(state.otherOverhead)) notes.push("overhead");
  if (entered(state.selfSupervision)) notes.push("company supervision");
  if (entered(state.subSupervision)) notes.push("subcontract supervision");
  const retained = (state.subLines ?? []).some((line) => line.id !== "sub-labor" && line.bucket === "retained" && entered(line.amount) && !line.alreadyIncluded);
  if (retained) notes.push("additional subcontract costs");
  if (state.includeExclusions) notes.push("excluded subcontract costs");
  if (entered(state.subMobilization) || entered(state.subEquipment) || entered(state.subOversight) || entered(state.subContingency)) notes.push("extra subcontract costs");
  if (state.productiveHours != null) notes.push("productive hours");
  if (state.subcontractProductionSource === "entered" && state.subcontractProduction != null && Math.abs(state.subcontractProduction - 16) > 0.001) {
    notes.push("subcontract production");
  }
  if (state.holdCrewCost === false) notes.push("hours change the crew-day cost");
  return notes;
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
  const [project, setProject] = useState(false);
  const [projectMounted, setProjectMounted] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [slots, setSlots] = useState(["ref-local", "ref-travel", "ref-sub"]);
  const [slotStrategy, setSlotStrategy] = useState<Array<Strategy | null>>([null, null, null]);
  const [saving, setSaving] = useState(false);
  const [scenarioName, setScenarioName] = useState("");
  const [editingCrew, setEditingCrew] = useState(false);
  const [night, setNight] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dial, setDial] = useState<CostDialId | null>(null);
  const [dialSnapshot, setDialSnapshot] = useState<DashboardState | null>(null);

  useEffect(() => {
    setScenarios(load("workforce-iq-scenarios", []));
    const loadedRates = withoutUnionAssumptions(load<Partial<LibraryRate>[]>("workforce-iq-rates", defaultLibrary()).map((rate) => normalizeLibraryRate(rate)).filter((rate): rate is LibraryRate => rate != null));
    setLibrary(loadedRates);
    save("workforce-iq-rates", loadedRates);
    const savedRateProfiles = load<RateProfile[]>("workforce-iq-rate-profiles", []);
    const rateSeeds = defaultRateProfiles();
    const rateIds = new Set(savedRateProfiles.map((profile) => profile.id));
    setRateProfiles([...savedRateProfiles, ...rateSeeds.filter((profile) => !rateIds.has(profile.id))]);
    const savedProfiles = withoutUnionAssumptions(load<BurdenProfile[]>("workforce-iq-burden-profiles", []));
    save("workforce-iq-burden-profiles", savedProfiles);
    const seeded = defaultBurdenProfiles();
    const ids = new Set(savedProfiles.map((profile) => profile.id));
    setProfiles([...savedProfiles, ...seeded.filter((profile) => !ids.has(profile.id))]);
    setCrews([...defaultCrews(), ...load<CrewTemplate[]>("workforce-iq-crews", [])]);
    const savedDashboard = load<Partial<DashboardState> | null>("workforce-iq-dashboard", null);
    const model = localStorage.getItem("workforce-iq-model");
    if (model !== "3") {
      const fresh = defaultState();
      save("workforce-iq-dashboard", fresh);
      localStorage.setItem("workforce-iq-model", "3");
      setState(fresh);
    } else if (savedDashboard) setState(normalizeState(savedDashboard));
    const theme = localStorage.getItem("workforce-theme");
    const dark = theme === "night" || (!theme && window.matchMedia("(prefers-color-scheme: dark)").matches);
    setNight(dark);
    document.documentElement.dataset.theme = dark ? "night" : "day";
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    save("workforce-iq-dashboard", state);
  }, [hydrated, state]);

  const result = useMemo(() => buildDashboard(state), [state]);
  const quantity = state.projectQuantity;
  const projectQuote = useMemo(() => modelProject(state, quantity), [state, quantity]);
  const references = useMemo(() => referenceScenarios(), []);
  const crewLabel = crewName(crews, state.positions);

  const touch = (partial: Partial<DashboardState>) =>
    setState((current) => ({
      ...current,
      ...partial,
      rateStatus: "custom",
      rateProfileEdited: partial.rateProfileEdited ?? (current.rateProfileId ? true : current.rateProfileEdited),
    }));

  const setQuantity = (projectQuantity: number) => setState((current) => ({ ...current, projectQuantity }));

  const tag = (partial: Partial<DashboardState>) => setState((current) => ({ ...current, ...partial }));

  const reset = () => {
    setState(defaultState());
  };

  const showAdvanced = () => {
    setEditingCrew(false);
    setCompare(false);
    setProject(false);
    setAdvanced(true);
    window.scrollTo(0, 0);
  };

  const showQuick = () => {
    setAdvanced(false);
    setCompare(false);
    setProject(false);
    window.scrollTo(0, 0);
  };

  const showProject = () => {
    setProjectMounted(true);
    setEditingCrew(false);
    setCompare(false);
    setAdvanced(false);
    setProject(true);
    setMenuOpen(false);
    window.scrollTo(0, 0);
  };

  const openDial = (next: CostDialId) => {
    setDialSnapshot(structuredClone(state));
    setDial(next);
    setMenuOpen(false);
  };

  const closeDial = (keep: boolean) => {
    if (!keep && dialSnapshot) setState(dialSnapshot);
    setDial(null);
    setDialSnapshot(null);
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
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-2 px-4 py-2 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="min-w-0">
              <h1 className="truncate text-lg leading-none font-bold tracking-tight sm:text-xl">WORKFORCE IQ</h1>
              <p className="mt-1 hidden truncate text-xs text-muted sm:block">by Ryan McCutchan · In-house workforce vs. subcontract labor</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => (advanced || compare || project ? showQuick() : showAdvanced())}
            className="hidden min-h-11 items-center rounded-lg border border-line bg-surface px-3 text-sm font-semibold sm:inline-flex"
          >
            {advanced || compare || project ? "Decision" : "Full model"}
          </button>
          <div className="relative">
            <button
              type="button"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              onClick={() => setMenuOpen((open) => !open)}
              className="min-h-11 rounded-lg border border-line bg-surface px-3 text-sm font-semibold"
            >
              Menu
            </button>
            {menuOpen ? (
              <>
                <button type="button" aria-label="Close menu" className="fixed inset-0 z-40 cursor-default" onClick={() => setMenuOpen(false)} />
                <div role="menu" className="absolute right-0 z-50 mt-2 w-64 rounded-xl border border-line bg-surface p-2 shadow-lg">
                  <MenuItem onClick={() => { setHelp((open) => !open); setMenuOpen(false); }}>How to use</MenuItem>
                  <MenuItem onClick={() => { setScenarioName(`Scenario ${scenarios.length + 1}`); setSaving(true); setMenuOpen(false); }}>Save Scenario</MenuItem>
                  <MenuItem pressed={advanced} onClick={() => { setMenuOpen(false); advanced ? showQuick() : showAdvanced(); }}>Full model</MenuItem>
                  <MenuItem onClick={() => { setMenuOpen(false); setAdvanced(false); setProject(false); setCompare(true); window.scrollTo(0, 0); }}>Compare Scenarios</MenuItem>
                  <MenuItem pressed={project} onClick={() => { setMenuOpen(false); showProject(); }}>Project Cost</MenuItem>
                  <MenuItem onClick={() => { setMenuOpen(false); reset(); }}>Reset</MenuItem>
                  <MenuItem
                    onClick={() => {
                      const next = !night;
                      setNight(next);
                      document.documentElement.dataset.theme = next ? "night" : "day";
                      localStorage.setItem("workforce-theme", next ? "night" : "day");
                      setMenuOpen(false);
                    }}
                  >
                    {night ? "Day theme" : "Night theme"}
                  </MenuItem>
                </div>
              </>
            ) : null}
          </div>
        </div>
        {help ? (
          <div className="mx-auto max-w-[1240px] px-4 pb-4 sm:px-6">
            <ol className="list-decimal space-y-1 rounded-xl border border-line bg-bg p-4 pl-8 text-sm">
              <li>The lower-cost option is the first thing on the screen. It is the cheaper price, not a decision to run the job that way.</li>
              <li>Six controls set it: job size, crew size, labor rate, hours, squares per day, and the subcontract price. Daily labor is shown once.</li>
              <li>The labor rate is one rate for every worker. It cannot be set below $45.</li>
              <li>The labor rate is the full cost of one worker-hour. It starts at $45. Payroll burden is not added on top, including on overtime.</li>
              <li>Save keeps a snapshot. Compare reads snapshots and does not change the one you are editing.</li>
              <li>Project Cost prices a roof quantity from this scenario. It does not change saved rate profiles.</li>
              <li>Full model opens the same scenario in detail. A change there updates the decision on the front page.</li>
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
            setState(normalizeState(structuredClone(scenario.state)));
            setCompare(false);
            setAdvanced(false);
          }}
          onClone={(scenario) => storeScenario(`${scenario.name} copy`, scenario.state, scenario.strategy)}
          onSave={(scenario, index) => {
            const saved = storeScenario(scenario.name, scenario.state, scenario.strategy);
            setSlots((current) => current.map((slot, slotIndex) => (slotIndex === index ? saved.id : slot)));
          }}
          onClose={showQuick}
        />
      ) : null}

      <div className={`mx-auto max-w-[1240px] space-y-3 px-4 py-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 ${compare || advanced || project ? "hidden" : ""}`}>
        <Verdict
          state={state}
          result={result}
          model={projectQuote}
          onRetired={(action) => setState((current) => (action === "keep" ? keepRetiredCosts(current) : removeRetiredDefaults(current)))}
        />
        <PrimaryControls
          state={state}
          result={result}
          quantity={quantity}
          onQuantity={setQuantity}
          onCrew={(headcount) => setState((current) => applyCrewCount(current, headcount, "day"))}
          onHours={(paid) => setState((current) => withPaidHours(current, paid))}
          onWage={(wage) => setState((current) => withUniformWage(current, wage))}
          onProduction={(crewProduction) => setState((current) => ({ ...current, crewProduction, productiveHours: null, productionBasis: "held" }))}
          onSubRate={(subRate) => touch(editSubAmount(state, "sub-labor", "sq", "subRate", subRate))}
          onEditCrew={() => setEditingCrew(true)}
        />
        <BreakEvenSummary result={result} />
        <button type="button" onClick={showAdvanced} className="min-h-11 w-full rounded-lg border border-line bg-surface text-sm font-semibold sm:hidden">
          Full model
        </button>
      </div>

      {dial ? (
        <CostDial
          id={dial}
          state={state}
          result={result}
          onProduction={(crewProduction) => setState((current) => ({ ...current, crewProduction, productiveHours: null, productionBasis: "held" }))}
          onHours={(paid) => setState((current) => withPaidHours(current, paid))}
          onSubRate={(subRate) => setState((current) => ({
            ...editSubAmount(current, "sub-labor", "sq", "subRate", subRate),
            rateStatus: "custom",
            rateProfileEdited: current.rateProfileId ? true : current.rateProfileEdited,
          }))}
          onClose={closeDial}
        />
      ) : null}

      {projectMounted ? (
        <div className={project && !compare ? "" : "hidden"}>
          <ProjectModeler state={state} onState={setState} onClose={showQuick} onAdvanced={showAdvanced} />
        </div>
      ) : null}

      {advanced && !compare && !project ? (
        <AdvancedModel
          state={state}
          result={result}
          crews={crews}
          crewLabel={crewLabel}
          library={library}
          rateProfiles={rateProfiles}
          profiles={profiles}
          onState={setState}
          onTouch={touch}
          onTag={tag}
          onLibrary={persistLibrary}
          onRateProfiles={persistRateProfiles}
          onBurdenProfiles={(next) => {
            setProfiles(next);
            save("workforce-iq-burden-profiles", next);
          }}
          onCrews={(next) => {
            setCrews(next);
            save("workforce-iq-crews", next.filter((crew) => !crew.locked));
          }}
          onClose={showQuick}
          onCompare={() => {
            setAdvanced(false);
            setCompare(true);
            window.scrollTo(0, 0);
          }}
          onAdjust={openDial}
        />
      ) : null}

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
        <Dialog title="Configure crew" onClose={() => setEditingCrew(false)}>
          <label className="mb-4 block text-sm font-medium">
            Saved crew
            <select
              aria-label="Saved crew"
              className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal"
              value={crews.find((crew) => crew.name === crewLabel)?.id ?? "custom"}
              onChange={(event) => {
                const crew = crews.find((item) => item.id === event.target.value);
                if (!crew) return;
                const rate = Math.max(45, blendedWage(state.positions));
                setState((current) => ({ ...current, positions: crew.positions.map((position) => ({ ...position, wage: rate })) }));
              }}
            >
              {crews.map((crew) => (
                <option key={crew.id} value={crew.id}>{crew.name}</option>
              ))}
              <option value="custom" disabled>Custom crew</option>
            </select>
          </label>
          <p className="mb-3 text-sm text-muted">The day's squares stay put. Squares per man is that total divided by the crew you pick here. The 8-man crew is the starting crew.</p>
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

function AssumptionNote({ state, result }: { state: DashboardState; result: DashboardResult }) {
  const notes = advancedNotes(state, result.burden);
  const transparency = subcontractTransparency(result);
  if (transparency.hasAdditional && !notes.some((note) => note.includes("subcontract"))) notes.push("additional subcontract costs");
  return (
    <p className="rounded-xl border border-line bg-surface px-4 py-3 text-sm">
      {notes.length ? (
        <>
          <span className="font-semibold">In the total: </span>
          {notes.join(", ")}.
        </>
      ) : (
        "No extra cost assumptions. The subcontract price is the full subcontract cost."
      )}
    </p>
  );
}

function ModelSection({ title, lede, children }: { title: string; lede: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="mt-1 text-sm text-muted">{lede}</p>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

function CostBreakdown({ result }: { result: DashboardResult }) {
  return (
    <section className="rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
      <h2 className="text-lg font-bold">Cost breakdown</h2>
      <p className="mt-1 text-sm text-muted">In-house totals are one crew-day. Subcontract day totals use subcontract production. {result.exclusionsApplied ? "Excluded costs are in the combined modeled cost." : "Excluded costs stay visible and are labeled Not Applied. Their contribution is $0 until Include excluded costs is on. Entered amounts are kept."}</p>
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
            {result.parts.filter((part) => part.label !== "Payroll burden" || Math.abs(part.self ?? 0) > 0.005 || Math.abs(part.sub ?? 0) > 0.005).map((part) => (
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
    </section>
  );
}

function AdvancedModel({
  state,
  result,
  crews,
  crewLabel,
  library,
  rateProfiles,
  profiles,
  onState,
  onTouch,
  onTag,
  onLibrary,
  onRateProfiles,
  onBurdenProfiles,
  onCrews,
  onClose,
  onCompare,
  onAdjust,
}: {
  state: DashboardState;
  result: DashboardResult;
  crews: CrewTemplate[];
  crewLabel: string;
  library: LibraryRate[];
  rateProfiles: RateProfile[];
  profiles: BurdenProfile[];
  onState: Dispatch<SetStateAction<DashboardState>>;
  onTouch: (partial: Partial<DashboardState>) => void;
  onTag: (partial: Partial<DashboardState>) => void;
  onLibrary: (rates: LibraryRate[]) => void;
  onRateProfiles: (profiles: RateProfile[]) => void;
  onBurdenProfiles: (profiles: BurdenProfile[]) => void;
  onCrews: (crews: CrewTemplate[]) => void;
  onClose: () => void;
  onCompare: () => void;
  onAdjust: (dial: CostDialId) => void;
}) {
  const [assumptionsOpen, setAssumptionsOpen] = useState(false);
  const rows = result.positionRates.length
    ? result.positionRates
    : state.positions.map((position) => ({
        id: position.id,
        role: position.role,
        headcount: position.headcount,
        wage: position.wage,
        burdenDollars: Number.NaN,
        burdenPercent: Number.NaN,
        burdenedRate: Number.NaN,
      }));
  return (
    <div className="mx-auto max-w-[1240px] space-y-4 px-4 py-4 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Full model</h2>
          <p className="mt-1 text-sm text-muted">Same scenario as the decision screen. A change here updates that result immediately.</p>
        </div>
        <button type="button" onClick={onClose} className="min-h-11 rounded-lg border border-line bg-surface px-3 text-sm font-semibold">
          Back to the decision
        </button>
      </div>
      <AssumptionNote state={state} result={result} />
      {result.blocked ? <p className="text-sm font-medium text-bad">{result.blocked}</p> : null}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Kpi label="In-House Cost/SQ" value={rateText(result.selfPerSq)} onOpen={() => onAdjust("self")} />
        <Kpi label="Subcontract Cost/SQ" value={rateText(result.subPerSq)} onOpen={() => onAdjust("sub")} />
        <Kpi
          label="Cost Advantage/SQ"
          value={result.blocked || !Number.isFinite(result.advantage) ? "—" : result.cheaper === "tie" ? rateText(0) : rateText(Math.abs(result.advantage))}
          tone={result.blocked || result.cheaper === "tie" ? "ink" : "good"}
          onOpen={() => onAdjust("advantage")}
        />
        <Kpi label="Break-Even SQ/Day" value={sqText(result.breakEven)} onOpen={() => onAdjust("break")} />
      </div>
      <dl className="grid gap-3 sm:grid-cols-3">
        <Metric label="Labor-hours per SQ" value={Number.isFinite(result.laborHoursPerSq) ? result.laborHoursPerSq.toFixed(2) : "—"} />
        <Metric label="Daily crew cost" value={money(result.selfDay)} />
        <Metric label="Labor rate" value={Number.isFinite(result.burdenedRate) ? `${money(result.burdenedRate)}/hr` : "—"} />
      </dl>

      <ModelSection title="Crew composition" lede="Set who is on the crew. Everyone is priced at the labor rate. A preset changes the people, not the rate, and it does not change production.">
        <label className="block text-sm font-medium">
          Crew preset
          <select
            aria-label="Crew preset"
            className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal"
            value={crews.find((crew) => crew.name === crewLabel)?.id ?? "custom"}
            onChange={(event) => {
              const crew = crews.find((item) => item.id === event.target.value);
              if (crew) {
                const rate = Math.max(45, blendedWage(state.positions));
                onState((current) => ({ ...current, positions: crew.positions.map((position) => ({ ...position, wage: rate })) }));
              }
            }}
          >
            {crews.map((crew) => (
              <option key={crew.id} value={crew.id}>{crew.name}</option>
            ))}
            <option value="custom" disabled>Custom crew</option>
          </select>
        </label>
        <p className="text-xs text-muted">A preset replaces the positions. It does not change production.</p>
        <CrewEditor
          positions={state.positions}
          onChange={(positions) => {
            const rate = Math.max(45, blendedWage(state.positions));
            onTouch({ positions: positions.map((position) => ({ ...position, wage: rate })) });
          }}
          onSaveTemplate={(name) => {
            onCrews([...crews, { id: uid("crew"), name, positions: state.positions.map((position) => ({ ...position })) }]);
          }}
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[28rem] text-left text-sm">
            <thead className="text-xs tracking-wide text-muted uppercase">
              <tr>
                <th className="py-2 font-medium">Position</th>
                <th className="py-2 font-medium">People</th>
                <th className="py-2 font-medium">Labor rate</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((rate) => (
                <tr key={rate.id} className="border-t border-line">
                  <th className="py-2 pr-3 font-medium">{rate.role}</th>
                  <td className="py-2 tabular-nums">{rate.headcount}</td>
                  <td className="py-2 tabular-nums">{money(rate.wage)}/hr</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm">Daily crew cost {money(result.selfDay)}. Labor is the selected rate times paid hours. Overtime premium uses that same rate. Payroll burden is not added.</p>
      </ModelSection>

      <ModelSection title="Work schedule" lede="Choose 5×8, 4×10, 5×10, 6×10, or a custom split of regular and overtime hours. A longer day does not add squares. Overtime premium is applied to the labor rate.">
        <Filter
          label="Work schedule"
          value={state.schedule}
          options={SCHEDULES.map((item) => item.id)}
          labels={SCHEDULES.map((item) => item.label)}
          onChange={(schedule) => onState((current) => applySchedule(current, schedule as DashboardState["schedule"]))}
        />
        <p className="text-xs text-muted">{scheduleSummary(state)}</p>
        <button type="button" className="min-h-11 text-left text-xs font-semibold text-muted" aria-expanded={assumptionsOpen} title={assumptionStatus(state).detail} onClick={() => setAssumptionsOpen((open) => !open)}>
          {assumptionStatus(state).label}
        </button>
        {assumptionsOpen ? <p className="text-xs text-muted">{assumptionStatus(state).detail}</p> : null}
        <NumberField label="Regular hours" value={state.hoursPerDay} min={1} step={0.5} onChange={(hoursPerDay) => onTag({ hoursPerDay, schedule: "custom" })} />
        <label className="block text-sm font-medium">
          Overtime
          <select className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal" value={state.ot} onChange={(event) => onTag({ ot: event.target.value as DashboardState["ot"], schedule: "custom" })}>
            <option value="base">Straight time</option>
            <option value="current">Current overtime</option>
            <option value="high">Long day</option>
          </select>
        </label>
        <NumberField label="Overtime hours" value={state.otHours} min={0} step={0.5} onChange={(otHours) => onTag({ otHours, schedule: "custom" })} />
        <NumberField label="Long-day overtime hours" value={state.highOtHours} min={0} step={0.5} onChange={(highOtHours) => onTag({ highOtHours, schedule: "custom" })} />
        <NumberField label="OT multiplier" value={state.otMultiplier} min={1} step={0.25} onChange={(otMultiplier) => onTag({ otMultiplier })} />
      </ModelSection>

      <ModelSection title="Travel and deployment" lede="Local, traveling, or hybrid. Driver and passenger pay, lodging, per diem, and transportation are separate from production squares. Local leaves these out of the total.">
        <fieldset>
          <legend className="text-sm font-medium">Deployment</legend>
          <div className="mt-1 grid grid-cols-3 gap-1 rounded-lg bg-bg p-1">
            {(["local", "traveling", "hybrid"] as const).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={state.deployment === id}
                onClick={() => onTag({ deployment: id })}
                className={`min-h-11 rounded-md text-sm font-semibold capitalize ${state.deployment === id ? "bg-good text-accent-ink" : "text-ink"}`}
              >
                {id}
              </button>
            ))}
          </div>
        </fieldset>
        <Group title="Travel">
          <p className="text-xs text-muted">Used by Traveling, and by Hybrid at the share below. Local leaves these at zero in the total. Per diem starts at $50 as an estimating assumption.</p>
          <NumberField label="Hybrid share" value={state.hybridShare} min={0} max={1} step={0.05} onChange={(hybridShare) => onTag({ hybridShare })} />
          <NumberField label="Lodging" suffix="$/worker-day" value={state.lodging} min={0} step={5} onChange={(lodging) => onTouch({ lodging })} />
          <NumberField label="Per diem" suffix="$/worker-day" value={state.perDiem} min={0} step={5} onChange={(perDiem) => onTouch({ perDiem })} />
          <NumberField label="Mileage" suffix="$/crew-day" value={state.mileage} min={0} step={5} onChange={(mileage) => onTouch({ mileage })} />
          <NumberField label="Vehicles" suffix="$/crew-day" value={state.vehicles} min={0} step={5} onChange={(vehicles) => onTouch({ vehicles })} />
          <label className="block text-sm font-medium">
            Paid travel
            <select className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal" value={state.travelPay} onChange={(event) => onTag({ travelPay: event.target.value as TravelPay })}>
              <option value="regular">Regular-rate paid travel</option>
              <option value="overtime">Count travel hours as overtime</option>
              <option value="none">Noncompensable travel</option>
            </select>
          </label>
          <p className="text-xs text-muted">Lodging, per diem, mileage, vehicles, and mobilization stay separate from wages. Travel hours are not also added to the production day.</p>
          <NumberField label="Paid travel time" suffix="hr/worker" value={state.paidTravelHours} min={0} step={0.5} onChange={(paidTravelHours) => onTouch({ paidTravelHours })} />
          <NumberField label="Mobilization" suffix="$/crew-day" value={state.mobilization} min={0} step={25} onChange={(mobilization) => onTouch({ mobilization })} />
        </Group>
        <Group title="Travel compensation">
          <p className="text-xs text-muted">Drivers default to 100% of the regular wage, with no extra premium unless the workweek requires overtime. Passengers default to 50%. A rate is never raised or lowered to meet a rule.</p>
          <label className="block text-sm font-medium">
            Travel classification
            <select className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal" value={state.travelClass} onChange={(event) => onTag({ travelClass: event.target.value as TravelClass })}>
              <option value="commute">Ordinary commuting</option>
              <option value="between">Travel between jobsites</option>
              <option value="special">Special one-day assignment</option>
              <option value="overnight">Overnight travel</option>
              <option value="other">Other compensable business travel</option>
            </select>
          </label>
          <label className="block text-sm font-medium">
            Jurisdiction
            <input value={state.travelJurisdiction} onChange={(event) => onTag({ travelJurisdiction: event.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal" />
          </label>
          <NumberField label="Days in the workweek" value={state.daysPerWeek ?? workweekDays(state)} min={1} step={1} onChange={(daysPerWeek) => onState((current) => withWorkweek(current, daysPerWeek))} />
          <NumberField label="Weekly overtime after" hint="FLSA uses 40. Not a state rule." suffix="hr" value={state.weeklyOtAfter} min={0} step={1} onChange={(weeklyOtAfter) => onState((current) => refreshSchedulePay({ ...current, weeklyOtAfter }))} />
          <label className="block text-sm font-medium">
            Daily overtime after
            <input
              type="text"
              inputMode="decimal"
              value={state.dailyOtAfter == null ? "" : String(state.dailyOtAfter)}
              onChange={(event) => {
                const text = event.target.value.trim();
                const dailyOtAfter = text === "" ? null : Number(text);
                onState((current) => refreshSchedulePay({ ...current, dailyOtAfter }));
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
                onTag({ minimumWage: text === "" ? null : Number(text) });
              }}
              className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal"
            />
          </label>
          <NumberField label="Normal commute to exclude" hint="Special one-day assignment" suffix="hr" value={state.normalCommuteHours} min={0} step={0.25} onChange={(normalCommuteHours) => onTag({ normalCommuteHours })} />
          <button type="button" aria-pressed={state.passengerOutsideNormalHours} onClick={() => onTag({ passengerOutsideNormalHours: !state.passengerOutsideNormalHours })} className="min-h-11 rounded-lg border border-line px-3 text-left text-sm">
            Overnight passengers outside normal hours: {state.passengerOutsideNormalHours ? "Not paid" : "Paid"}
          </button>
          <p className="pt-2 text-sm font-medium">Driver</p>
          <NumberField label="Number of drivers" value={state.driverCount} min={0} step={1} onChange={(driverCount) => onTag({ driverCount })} />
          <NumberField label="Driver travel hours" hint="Per driver, not production" suffix="hr" value={state.driverHours} min={0} step={0.25} onChange={(driverHours) => onTag({ driverHours })} />
          <NumberField label="Driver pay" suffix="%" value={state.driverPayPercent * 100} min={0} step={1} onChange={(value) => onTag({ driverPayPercent: value / 100 })} />
          <p className="pt-2 text-sm font-medium">Passengers</p>
          <NumberField label="Number of passengers" value={state.passengerCount} min={0} step={1} onChange={(passengerCount) => onTag({ passengerCount })} />
          <NumberField label="Passenger travel hours" hint="Per passenger, not production" suffix="hr" value={state.passengerHours} min={0} step={0.25} onChange={(passengerHours) => onTag({ passengerHours })} />
          <NumberField label="Passenger pay" suffix="%" value={state.passengerPayPercent * 100} min={0} step={1} onChange={(value) => onTag({ passengerPayPercent: value / 100 })} />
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
      </ModelSection>

      <ModelSection title="Equipment and supervision" lede="Company equipment, consumables, other overhead, and superintendent cost. Superintendent cost is not the wage of a foreman on the crew.">
        <Group title="Equipment">
          <NumberField label="Rental" suffix="$/crew-day" value={state.equipRental} min={0} step={10} onChange={(equipRental) => onTouch({ equipRental })} />
          <NumberField label="Ownership" suffix="$/crew-day" value={state.equipOwnership} min={0} step={10} onChange={(equipOwnership) => onTouch({ equipOwnership })} />
          <NumberField label="Fuel" suffix="$/crew-day" value={state.equipFuel} min={0} step={5} onChange={(equipFuel) => onTouch({ equipFuel })} />
          <NumberField label="Maintenance" suffix="$/crew-day" value={state.equipMaintenance} min={0} step={5} onChange={(equipMaintenance) => onTouch({ equipMaintenance })} />
          <NumberField label="Consumables" suffix="$/SQ" value={state.consumables} min={0} step={0.25} onChange={(consumables) => onTouch({ consumables })} />
          <NumberField label="Other overhead" suffix="$/SQ" value={state.otherOverhead} step={0.25} onChange={(otherOverhead) => onTouch({ otherOverhead, overheadEntry: "entered" })} />
        </Group>
        <Group title="Supervision">
          <NumberField label="Company supervision" suffix="$/day" value={state.selfSupervision} min={0} step={25} onChange={(selfSupervision) => onTouch({ selfSupervision })} />
          <p className="text-xs text-muted">This is separate from subcontract supervision. It is not added on top of the sub figure, and it is not added on top of a foreman's wage.</p>
        </Group>
      </ModelSection>

      <TrueSubcontract state={state} result={result} onChange={onTouch} />
      <RateLibrary
        library={library}
        profiles={rateProfiles}
        state={state}
        headerExtra={
          <button
            type="button"
            className="min-h-11 rounded-lg border border-line px-3 text-sm"
            onClick={() => {
              onLibrary([
                {
                  id: uid("rate"),
                  name: "Saved labor rate",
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
                  basis: "base",
                  familyId: uid("family"),
                  version: 1,
                },
                ...library,
              ]);
            }}
          >
            Save current labor rate
          </button>
        }
        onApply={(rate) => {
          const problem = rateUnitProblem(rate);
          if (problem) return;
          onState(applyRate(state, rate));
        }}
        onLibrary={onLibrary}
        onProfiles={onRateProfiles}
        onApplyProfile={(profile) => {
          const applied = applyRateProfile(state, profile, library);
          onState(applied.state);
          return applied.refused;
        }}
      />

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Analysis</h2>
            <p className="mt-1 text-sm text-muted">The optimizer, sensitivity, and cost breakdown use this scenario. Comparison reads saved snapshots and does not change this one until you choose Edit.</p>
          </div>
          <button type="button" onClick={onCompare} className="min-h-11 rounded-lg bg-ink px-3 text-sm font-semibold text-surface">
            Compare scenarios
          </button>
        </div>
        <CostBreakdown result={result} />
        <SensitivityPanel state={state} result={result} onChange={onTouch} />
        <CrewOptimizer state={state} presets={crews} onApply={onTouch} />
      </section>
    </div>
  );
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

type CostDialId = "self" | "sub" | "advantage" | "break";

function MenuItem({ children, onClick, pressed = false }: { children: ReactNode; onClick: () => void; pressed?: boolean }) {
  return (
    <button type="button" role="menuitem" aria-pressed={pressed} onClick={onClick} className={`min-h-11 w-full rounded-lg px-3 text-left text-sm font-semibold ${pressed ? "bg-ink text-surface" : ""}`}>
      {children}
    </button>
  );
}

function Kpi({ label, value, tone = "ink", onOpen }: { label: string; value: string; tone?: "ink" | "good"; onOpen?: () => void }) {
  const body = (
    <>
      <p className="text-sm text-muted">{label}</p>
      <p className={`mt-2 text-2xl font-bold tracking-tight tabular-nums sm:text-3xl ${tone === "good" ? "text-good" : "text-ink"}`}>{value}</p>
      {onOpen ? <p className="mt-2 text-xs font-semibold text-good">Slide to adjust</p> : null}
    </>
  );
  if (!onOpen) {
    return <article className="rounded-xl border border-line bg-surface px-4 py-3 shadow-sm">{body}</article>;
  }
  return (
    <button type="button" onClick={onOpen} className="rounded-xl border border-line bg-surface px-4 py-3 text-left shadow-sm">
      {body}
    </button>
  );
}

function CostDial({
  id,
  state,
  result,
  onProduction,
  onHours,
  onSubRate,
  onClose,
}: {
  id: CostDialId;
  state: DashboardState;
  result: DashboardResult;
  onProduction: (crewProduction: number) => void;
  onHours: (paid: number) => void;
  onSubRate: (subRate: number) => void;
  onClose: (keep: boolean) => void;
}) {
  const quote = lineAmount(state, "sub-labor", state.subRate);
  const production = Number.isFinite(state.crewProduction) ? state.crewProduction : 16;
  const hours = Number.isFinite(result.paidHours) && result.paidHours > 0 ? result.paidHours : Math.max(1, state.hoursPerDay);
  const controls = {
    self: {
      title: "In-house cost",
      lede: "Slide the squares this crew installs in a day. More squares lower the cost per square. Crew size, wage, and hours stay put.",
      effect: "The advantage updates. The subcontract price and the break-even point stay the same.",
      slider: "Squares per day",
      suffix: "SQ/day",
      min: Math.min(1, production),
      max: Math.max(48, production),
      step: 0.5,
      value: production,
      onChange: onProduction,
    },
    sub: {
      title: "Subcontract cost",
      lede: "Slide the subcontract price. Additional costs stay out unless you enter them.",
      effect: "The advantage and the break-even point update. The in-house cost stays the same.",
      slider: "Subcontract rate",
      suffix: "$/SQ",
      min: 0,
      max: Math.max(800, quote),
      step: 1,
      value: quote,
      onChange: onSubRate,
    },
    advantage: {
      title: "Cost advantage",
      lede: "Slide the squares per day. The advantage is the gap between the subcontract cost and the in-house cost.",
      effect: "The in-house cost updates with this pace. The subcontract price and the break-even point stay the same.",
      slider: "Squares per day",
      suffix: "SQ/day",
      min: Math.min(1, production),
      max: Math.max(48, production),
      step: 0.5,
      value: production,
      onChange: onProduction,
    },
    break: {
      title: "Break-even",
      lede: "Slide paid hours. Overtime follows this workweek. Squares per day stay put, so a longer day changes what the crew must install to match the subcontract price.",
      effect: "The in-house cost and the advantage update. Squares per day and the subcontract price stay the same.",
      slider: "Paid hours",
      suffix: "hours",
      min: Math.min(4, hours),
      max: Math.max(12, hours),
      step: 0.5,
      value: hours,
      onChange: onHours,
    },
  }[id];
  const advantageText = result.blocked || !Number.isFinite(result.advantage) ? "—" : result.cheaper === "tie" ? rateText(0) : rateText(Math.abs(result.advantage));
  const hero = id === "self" ? rateText(result.selfPerSq) : id === "sub" ? rateText(result.subPerSq) : id === "advantage" ? advantageText : sqText(result.breakEven);
  const others = [
    ["In-house", rateText(result.selfPerSq)],
    ["Subcontract", rateText(result.subPerSq)],
    ["Advantage", advantageText],
    ["Break-even", sqText(result.breakEven)],
  ].filter((_, index) => (["self", "sub", "advantage", "break"] as const)[index] !== id);

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-bg" role="dialog" aria-modal="true" aria-labelledby="cost-dial-title">
      <div className="mx-auto flex min-h-full max-w-lg flex-col px-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={() => onClose(false)} className="min-h-11 rounded-lg border border-line bg-surface px-3 text-sm font-semibold">Cancel</button>
          <h2 id="cost-dial-title" className="text-center text-lg font-bold">{controls.title}</h2>
          <button type="button" onClick={() => onClose(true)} className="min-h-11 rounded-lg bg-ink px-3 text-sm font-semibold text-surface">Use this</button>
        </div>
        <p className="mt-5 text-sm text-muted">{controls.lede}</p>
        {result.blocked ? <p className="mt-3 text-sm font-medium text-bad">{result.blocked}</p> : null}
        <p className="mt-6 text-center text-4xl font-bold tracking-tight tabular-nums">{hero}</p>
        {id === "advantage" && !result.blocked ? <p className="mt-2 text-center text-sm">{result.cheaper === "sub" ? "Subcontract costs less." : result.cheaper === "tie" ? "The two costs match." : "In-house costs less."}</p> : null}
        {id === "sub" ? <p className="mt-2 text-center text-sm text-muted">Quote {money(quote)}/SQ. The total above is the adjusted cost.</p> : null}
        {id === "break" && Number.isFinite(result.productionGap) ? <p className="mt-2 text-center text-sm">{result.aboveBreakEven ? `${sqText(result.productionGap ?? Number.NaN)} above this break-even.` : `${sqText(Math.abs(result.productionGap ?? 0))} below this break-even.`}</p> : null}
        <label className="mt-8 text-sm font-medium">
          {controls.slider}
          <input
            aria-label={controls.slider}
            type="range"
            min={controls.min}
            max={controls.max}
            step={controls.step}
            value={controls.value}
            onChange={(event) => controls.onChange(Number(event.target.value))}
            className="mt-3 h-12 w-full accent-[var(--color-good)]"
          />
        </label>
        <p className="text-center text-sm font-semibold tabular-nums">{controls.value.toLocaleString("en-US", { maximumFractionDigits: 2 })} {controls.suffix}</p>
        <div className="mt-8 grid gap-2">
          {others.map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3">
              <span className="text-sm text-muted">{label}</span>
              <span className="font-semibold tabular-nums">{value}</span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">{controls.effect}</p>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-3">
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="mt-1 text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function trimSquares(value: number) {
  return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function trimHours(value: number) {
  return Math.abs(value - Math.round(value)) < 0.05 ? String(Math.round(value)) : value.toFixed(1);
}

function Verdict({
  state,
  result,
  model,
  onRetired,
}: {
  state: DashboardState;
  result: DashboardResult;
  model: ProjectModel;
  onRetired: (action: "keep" | "remove") => void;
}) {
  const blocked = result.blocked || model.blocked;
  const lowerName = model.lower === "self" ? "In-house" : model.lower === "sub" ? "Subcontractor" : model.lower === "tie" ? "Same cost" : "Not calculated";
  const won = model.lower === "self" || model.lower === "sub";
  const advantage = Number.isFinite(model.difference) ? money(Math.abs(model.difference)) : "—";
  const perSqGap = Number.isFinite(model.inHouse.perSq) && Number.isFinite(model.subcontract.perSq) ? rateText(Math.abs(model.inHouse.perSq - model.subcontract.perSq)) : "—";
  const inclusions = includedCostLabels(state);
  const transparency = subcontractTransparency(result);
  const retired = unconfirmedRetiredCosts(state);
  const retiredOpen = retired.overhead || retired.supervision;
  const dailyLabor = result.dayParts.straightWages + result.dayParts.straightBurden + result.dayParts.overtime;
  const men = headcountOf(state.positions);
  const perMan = workerProduction(state);
  const days = Number.isFinite(model.inHouse.productionDays) ? model.inHouse.productionDays.toLocaleString("en-US", { maximumFractionDigits: 2 }) : null;
  const hours = Number.isFinite(model.inHouse.paidLaborHours) ? Math.round(model.inHouse.paidLaborHours).toLocaleString("en-US") : null;
  return (
    <section className="rounded-xl border border-line bg-surface px-4 py-3">
      {blocked ? <p className="text-sm font-medium text-bad">{blocked}</p> : (
        <>
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between sm:gap-2">
            <div>
              <p className="text-[11px] font-semibold tracking-wide text-muted">LOWER-COST OPTION</p>
              <p className={`text-2xl leading-none font-bold ${won ? "text-good" : ""}`}>{lowerName}</p>
            </div>
            <div className="sm:text-right">
              <p className={`text-3xl leading-none font-bold tabular-nums ${won ? "text-good" : ""}`}>{advantage}</p>
              <p className="mt-1 text-sm text-muted">advantage · {perSqGap} difference</p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className={`rounded-lg px-3 py-2 ${model.lower === "self" ? "bg-good/15" : "bg-bg"}`}>
              <p className="text-[11px] font-medium text-muted">In-house</p>
              <p className={`text-xl font-bold tabular-nums ${model.lower === "self" ? "text-good" : ""}`}>{money(model.inHouse.total)}</p>
            </div>
            <div className={`rounded-lg px-3 py-2 ${model.lower === "sub" ? "bg-good/15" : "bg-bg"}`}>
              <p className="text-[11px] font-medium text-muted">Subcontractor</p>
              <p className={`text-xl font-bold tabular-nums ${model.lower === "sub" ? "text-good" : ""}`}>{money(model.subcontract.total)}</p>
            </div>
          </div>
          <p className="mt-2 text-xs text-muted">Lowest price only. Not a recommendation for how to run the job.</p>
        </>
      )}
      <p className="mt-2 text-xs text-muted sm:hidden">
        Daily labor {money(dailyLabor)}{days ? ` · ${days} days` : ""}{hours ? ` · ${hours} hours` : ""}
      </p>
      <details className="mt-1 sm:hidden">
        <summary className="text-xs font-medium">How this is priced</summary>
        <p className="mt-1 text-xs text-muted">
          {Number.isFinite(perMan) ? `${perMan.toFixed(2)} SQ per man (${trimSquares(Number(state.crewProduction))} ÷ ${men}). ` : ""}
          {scheduleSummary(state)} No payroll burden.
        </p>
      </details>
      <p className="mt-2 hidden text-xs text-muted sm:block">
        Daily labor {money(dailyLabor)}, shown once.
        {Number.isFinite(perMan) ? ` ${perMan.toFixed(2)} SQ per man (${trimSquares(Number(state.crewProduction))} ÷ ${men}).` : ""}
        {days ? ` ${days} days.` : ""}
        {hours ? ` ${hours} hours.` : ""}
        {" "}{scheduleSummary(state)} No payroll burden.
      </p>
      {transparency.hasAdditional ? <p className="mt-1 text-xs">Subcontractor {money(transparency.quote)}/SQ + {money(transparency.additional)}/SQ additional costs. Adjusted {rateText(transparency.adjusted)}.</p> : null}
      {inclusions.length ? <p className="mt-1 text-xs">Included in the totals: {inclusions.join("; ")}.</p> : null}
      {retiredOpen ? (
        <div className="mt-2 text-xs">
          <p>{retired.overhead ? "Overhead $1.00/SQ" : ""}{retired.overhead && retired.supervision ? " and " : ""}{retired.supervision ? "subcontract supervision $500.00/day" : ""} kept from an older default. Nothing was deleted.</p>
          <div className="mt-1 flex flex-wrap gap-2">
            <button type="button" onClick={() => onRetired("keep")} className="min-h-9 rounded-lg border border-line px-2 font-semibold">Keep</button>
            <button type="button" onClick={() => onRetired("remove")} className="min-h-9 rounded-lg bg-ink px-2 font-semibold text-surface">Remove</button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function PrimaryControls({
  state,
  result,
  quantity,
  onQuantity,
  onCrew,
  onHours,
  onWage,
  onProduction,
  onSubRate,
  onEditCrew,
}: {
  state: DashboardState;
  result: DashboardResult;
  quantity: number;
  onQuantity: (value: number) => void;
  onCrew: (headcount: number) => void;
  onHours: (paid: number) => void;
  onWage: (wage: number) => void;
  onProduction: (crewProduction: number) => void;
  onSubRate: (subRate: number) => void;
  onEditCrew: () => void;
}) {
  const men = headcountOf(state.positions);
  const squares = Number.isFinite(state.crewProduction) ? state.crewProduction : 0;
  const hours = Number.isFinite(result.paidHours) && result.paidHours > 0 ? result.paidHours : Math.max(1, state.hoursPerDay);
  const rate = Number.isFinite(result.burdenedRate) ? result.burdenedRate : 45;
  const sub = lineAmount(state, "sub-labor", state.subRate);
  const [rateNote, setRateNote] = useState("");
  const sizeOnGrid = quantity >= PROJECT_SIZE_STEP && quantity <= PROJECT_SIZE_MAX && quantity % PROJECT_SIZE_STEP === 0;
  const subPrice = Number.isFinite(sub) && sub >= 0 ? sub : 0;
  const subOnGrid = subPrice <= 500 && subPrice % 5 === 0;
  return (
    <section className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
      <SliderField
        label="Project size"
        sliderLabel="Project size"
        min={sizeOnGrid ? PROJECT_SIZE_STEP : PROJECT_SIZE_MIN}
        max={PROJECT_SIZE_MAX}
        step={sizeOnGrid ? PROJECT_SIZE_STEP : 1}
        value={Math.min(PROJECT_SIZE_MAX, Math.max(PROJECT_SIZE_MIN, Number.isFinite(quantity) ? quantity : 500))}
        onSlide={(next) => onQuantity(projectSizeFromSlider(next))}
        numberLabel="Exact squares"
        numberValue={Number.isFinite(quantity) ? quantity : 0}
        suffix="SQ"
        minNumber={PROJECT_SIZE_MIN}
        numberStep={1}
        onNumber={(next) => {
          const sized = projectSizeFromField(next);
          if (sized != null) onQuantity(sized);
        }}
        hint={quantity > PROJECT_SIZE_MAX ? "Above 5,000. The slider stops at 5,000." : undefined}
      />
      <SliderField
        label="Crew size"
        sliderLabel="Crew size"
        min={1}
        max={Math.max(20, men)}
        step={1}
        value={Math.max(1, men)}
        onSlide={onCrew}
        numberLabel="Exact crew"
        numberValue={men}
        suffix="men"
        minNumber={1}
        numberStep={1}
        onNumber={(next) => { if (next >= 1) onCrew(next); }}
        extra={<button type="button" onClick={onEditCrew} className="min-h-9 rounded-lg border border-line px-2 text-xs font-semibold">Configure crew</button>}
      />
      <SliderField
        label="Labor rate"
        sliderLabel="Labor rate"
        min={45}
        max={Math.max(80, rate)}
        step={Math.abs(rate * 4 - Math.round(rate * 4)) < 0.001 ? 0.25 : 0.01}
        value={Math.max(45, rate)}
        onSlide={(next) => { setRateNote(""); onWage(next); }}
        numberLabel="Exact rate"
        numberValue={rate}
        suffix="$/hr"
        minNumber={45}
        numberStep={0.25}
        onNumber={(next) => {
          if (next < 45) {
            setRateNote("Labor rate cannot be below $45.00. The entered rate was not changed.");
            return;
          }
          setRateNote("");
          onWage(next);
        }}
        hint={rateNote || undefined}
        hintTone={rateNote ? "bad" : "muted"}
      />
      <SliderField
        label="Hours per day"
        sliderLabel="How many hours"
        min={Math.min(4, hours)}
        max={Math.max(12, hours)}
        step={Math.abs(hours * 2 - Math.round(hours * 2)) < 0.001 ? 0.5 : 0.1}
        value={hours}
        onSlide={onHours}
        numberLabel="Exact hours"
        numberValue={hours}
        suffix="hrs"
        minNumber={1}
        numberStep={0.5}
        onNumber={(next) => { if (next > 0) onHours(next); }}
      />
      <SliderField
        label="Production"
        sliderLabel="Squares per day"
        min={Math.min(4, squares || 4)}
        max={Math.max(48, squares)}
        step={Math.abs(squares * 2 - Math.round(squares * 2)) < 0.001 ? 0.5 : 0.1}
        value={squares}
        onSlide={onProduction}
        numberLabel="Exact squares per day"
        numberValue={squares}
        suffix="SQ/day"
        minNumber={0.25}
        numberStep={0.5}
        onNumber={(next) => { if (next > 0) onProduction(next); }}
      />
      <SliderField
        label="Subcontractor quote"
        sliderLabel="Subcontract price"
        min={0}
        max={500}
        step={subOnGrid ? 5 : 1}
        value={Math.min(500, subPrice)}
        onSlide={onSubRate}
        numberLabel="Exact quote"
        numberValue={subPrice}
        suffix="$/SQ"
        minNumber={0}
        numberStep={1}
        onNumber={(next) => { if (next >= 0) onSubRate(next); }}
        hint={subPrice > 500 ? "Above $500. The slider stops at $500." : undefined}
      />
    </section>
  );
}

function SliderField({
  label,
  sliderLabel,
  min,
  max,
  step,
  value,
  onSlide,
  numberLabel,
  numberValue,
  suffix,
  minNumber,
  numberStep,
  onNumber,
  hint,
  hintTone = "muted",
  extra,
}: {
  label: string;
  sliderLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onSlide: (value: number) => void;
  numberLabel: string;
  numberValue: number;
  suffix: string;
  minNumber: number;
  numberStep: number;
  onNumber: (value: number) => void;
  hint?: string;
  hintTone?: "muted" | "bad";
  extra?: ReactNode;
}) {
  const shown = Number.isFinite(value) ? value : min;
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">{label}</p>
        {extra}
      </div>
      <label className="mt-1 flex min-h-11 items-center rounded-lg border border-line sm:min-h-9">
        <span className="sr-only">{numberLabel}</span>
        <input
          aria-label={numberLabel}
          type="number"
          inputMode="decimal"
          min={minNumber}
          step={numberStep}
          value={Number.isFinite(numberValue) ? numberValue : ""}
          onChange={(event) => {
            const next = event.target.valueAsNumber;
            if (Number.isFinite(next)) onNumber(next);
          }}
          className="min-h-11 w-full bg-transparent px-2 text-base font-semibold tabular-nums outline-none sm:min-h-9 sm:text-sm"
        />
        <span className="pr-2 text-[11px] whitespace-nowrap text-muted">{suffix}</span>
      </label>
      <input
        aria-label={sliderLabel}
        type="range"
        min={min}
        max={Math.max(min, max)}
        step={step}
        value={shown}
        onChange={(event) => onSlide(Number(event.target.value))}
        className="mt-1 h-11 w-full accent-[var(--color-good)] sm:h-8"
      />
      {hint ? <p className={`mt-1 text-[11px] ${hintTone === "bad" ? "font-medium text-bad" : "text-muted"}`}>{hint}</p> : null}
    </div>
  );
}

function BreakEvenSummary({ result }: { result: DashboardResult }) {
  const current = result.crewSquares;
  const required = result.breakEven;
  const gap = Number.isFinite(current) && Number.isFinite(required) ? current - required : Number.NaN;
  const gapAmount = !Number.isFinite(gap) ? "—" : `${Math.abs(gap).toLocaleString("en-US", { maximumFractionDigits: 2 })} SQ/day`;
  const gapWord = !Number.isFinite(gap) ? "" : gap < -0.005 ? "short" : gap > 0.005 ? "above" : "even";
  return (
    <section className="grid grid-cols-3 gap-2 rounded-xl border border-line bg-surface px-3 py-2">
      <div>
        <p className="text-[11px] leading-tight text-muted">Current</p>
        <p className="text-sm font-bold tabular-nums">{sqText(current)}</p>
      </div>
      <div>
        <p className="text-[11px] leading-tight text-muted">Required</p>
        <p className="text-sm font-bold tabular-nums">{sqText(required)}</p>
      </div>
      <div>
        <p className="text-[11px] leading-tight text-muted">Difference</p>
        <p className="text-sm font-bold tabular-nums">{gapAmount}</p>
        {gapWord ? <p className="text-[11px] text-muted">{gapWord}</p> : null}
      </div>
    </section>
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
  headerExtra,
}: {
  library: LibraryRate[];
  profiles: RateProfile[];
  state: DashboardState;
  onApply: (rate: LibraryRate) => void;
  onLibrary: (rates: LibraryRate[]) => void;
  onProfiles: (profiles: RateProfile[]) => void;
  onApplyProfile: (profile: RateProfile) => string[];
  headerExtra?: ReactNode;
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
    <section className="rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
      <h2 className="text-lg font-bold">Rate library</h2>
      <div className="mt-4 space-y-4">
        {headerExtra}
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
    </section>
  );
}

function TrueSubcontract({ state, result, onChange }: { state: DashboardState; result: ReturnType<typeof buildDashboard>; onChange: (partial: DashboardState) => void }) {
  const lines = state.subLines ?? legacySubLines(state);
  const gap = result.subAdjusted - result.subQuote;
  const edit = (id: string, partial: Partial<(typeof lines)[number]>) => {
    const next = updateSubLine(state, id, partial);
    onChange(id === "sub-supervision" ? { ...next, subSupervisionEntry: "entered" } : next);
  };
  return (
    <section className="rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
      <h2 className="text-lg font-bold">Subcontract costs</h2>
      <div className="mt-4 space-y-4">
        <p className="text-sm text-muted">The subcontract labor price is the decision-screen subcontract rate. Blank costs stay at zero. Day costs use subcontract production, not the in-house crew production. Known costs and estimated allowances are labeled.</p>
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
    </section>
  );
}

function CrewOptimizer({ state, presets, onApply }: { state: DashboardState; presets: CrewTemplate[]; onApply: (partial: Partial<DashboardState>) => void }) {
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
                  <Row label="SQ per worker per day" value={card.perWorker == null ? "—" : card.perWorker.toFixed(2)} />
                  <Row label="Labor rate" value={`${money(card.burdenedRate)}/hr`} />
                  <Row label="Project labor" value={money(card.projectTotal)} />
                  <Row label="Daily crew cost" value={money(card.selfDay)} />
                  <Row label="Production per day" value={sqText(card.production ?? Number.NaN)} />
                  <Row label="Labor-hours per square" value={Number.isFinite(card.laborHoursPerSq) ? card.laborHoursPerSq.toFixed(2) : "—"} />
                  <Row label="Cost per square" value={rateText(card.selfPerSq)} />
                  <Row label="Versus current" value={card.id === "current" ? "Current" : `${card.delta > 0 ? "+" : card.delta < 0 ? "−" : ""}${money(Math.abs(card.delta))}/SQ`} />
                </dl>
              ) : (
                <div className="mt-3">
                  <p className="text-sm font-medium">{card.missing}</p>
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

function HoursProductionPanel({
  state,
  result,
  onApply,
}: {
  state: DashboardState;
  result: DashboardResult;
  onApply: (paidHours: number, production: number) => void;
}) {
  const matrix = useMemo(() => hoursProductionMatrix(state), [state]);
  const [selected, setSelected] = useState<{ paidHours: number; production: number } | null>(null);
  const chosen = selected ? matrix.cells.find((cell) => cell.paidHours === selected.paidHours && cell.production === selected.production) ?? null : null;
  const gaps = matrix.cells
    .filter((cell) => Number.isFinite(cell.selfPerSq) && Number.isFinite(cell.subPerSq))
    .map((cell) => Math.abs(cell.subPerSq - cell.selfPerSq));
  const span = Math.max(1, ...gaps);
  const hasSub = matrix.cells.some((cell) => Number.isFinite(cell.subPerSq));
  const finiteSelf = matrix.cells.map((cell) => cell.selfPerSq).filter((value) => Number.isFinite(value));
  const lowSelf = finiteSelf.length ? Math.min(...finiteSelf) : 0;
  const highSelf = finiteSelf.length ? Math.max(...finiteSelf) : 1;
  const dailyNote =
    matrix.dailyOtAfter != null && matrix.dailyOtAfter > 0
      ? ` Daily overtime starts after ${trimHours(matrix.dailyOtAfter)} hours.`
      : " Daily overtime is off.";

  return (
    <article className="rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
      <h2 className="text-lg font-bold">Hours vs. production</h2>
      <p className="mt-1 text-sm text-muted">
        Fully loaded cost per square. A longer day does not add squares, and more squares do not change paid hours. Overtime uses this {matrix.days}-day week and the {trimHours(matrix.weeklyOtAfter)}-hour weekly threshold.{dailyNote}
      </p>
      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <Metric label="Current hours" value={Number.isFinite(result.paidHours) ? `${trimHours(result.paidHours)} / worker` : "—"} />
        <Metric label="Current production" value={sqText(result.crewSquares)} />
        <Metric label="Current cost per SQ" value={rateText(result.selfPerSq)} />
        <Metric label="Break-even production" value={sqText(result.breakEven)} />
        <Metric label="Labor-hours per SQ" value={Number.isFinite(result.laborHoursPerSq) ? result.laborHoursPerSq.toFixed(2) : "—"} />
      </dl>
      {result.blocked ? <p className="mt-3 text-sm text-bad">{result.blocked}</p> : null}
      {!matrix.cells.some((cell) => cell.current) && !result.blocked ? (
        <p className="mt-3 text-sm text-muted">The current hours or production are not on a grid point, so no cell is marked.</p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-3 text-xs text-muted">
        <span className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded-sm bg-good" /> Lower than subcontract</span>
        <span className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded-sm bg-bad" /> Higher than subcontract</span>
        <span className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded-sm bg-warn" /> Even with subcontract</span>
        <span className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded-sm border-2 border-ink" /> Current scenario</span>
      </div>
      <p className="mt-2 text-xs text-muted">Pale cells are close to the subcontract price. Stronger color is farther from it.{hasSub ? ` Subcontract reference ${rateText(result.subPerSq)}.` : ""}</p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[40rem] border-separate border-spacing-1 text-center">
          <caption className="sr-only">Fully loaded in-house cost per square by paid hours and crew production</caption>
          <thead>
            <tr>
              <th className="sticky left-0 bg-surface p-1 text-left text-xs font-medium text-muted">Hours \ SQ/day</th>
              {matrix.production.map((production) => (
                <th key={production} scope="col" className="p-1 text-xs font-semibold">{production}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.hours.map((paidHours) => {
              const row = matrix.cells.filter((cell) => cell.paidHours === paidHours);
              const overtime = row[0]?.overtimeHours ?? 0;
              return (
                <tr key={paidHours}>
                  <th scope="row" className="sticky left-0 bg-surface p-1 text-left text-xs font-semibold">
                    <span className="block">{trimHours(paidHours)}h</span>
                    <span className="block font-normal text-muted">{trimHours(overtime)} OT</span>
                  </th>
                  {row.map((cell) => {
                    const active = chosen?.paidHours === cell.paidHours && chosen.production === cell.production;
                    return (
                      <td key={cell.production} className="p-0">
                        <button
                          type="button"
                          aria-pressed={active}
                          aria-current={cell.current ? "true" : undefined}
                          aria-label={`${trimHours(cell.paidHours)} paid hours, ${cell.production} squares per day, ${rateText(cell.selfPerSq)}`}
                          onClick={() => setSelected({ paidHours: cell.paidHours, production: cell.production })}
                          className={`min-h-11 w-full rounded-lg px-1 py-2 text-xs font-semibold tabular-nums sm:text-sm ${active ? "ring-2 ring-ink ring-offset-2 ring-offset-surface" : ""}`}
                          style={cellTone(cell, span, lowSelf, highSelf, hasSub)}
                        >
                          {gridMoney(cell.selfPerSq)}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="text-sm">
          {chosen ? (
            <>
              <p className="font-medium">
                {trimHours(chosen.paidHours)} paid hours · {trimHours(chosen.regularHours)} regular + {trimHours(chosen.overtimeHours)} overtime · {chosen.production} SQ/day
              </p>
              <p className="mt-1 text-muted">
                {chosen.blocked
                  ? chosen.blocked
                  : `${rateText(chosen.selfPerSq)} in-house · ${rateText(chosen.subPerSq)} subcontract · ${Number.isFinite(chosen.laborHoursPerSq) ? `${chosen.laborHoursPerSq.toFixed(2)} labor-hours/SQ` : "labor-hours not calculated"} · break-even at these hours ${sqText(chosen.breakEven)}`}
              </p>
              {chosen.current ? <p className="mt-1 text-muted">This is the open scenario.</p> : null}
            </>
          ) : (
            <p className="text-muted">Select a cell, then apply those hours and squares to the open scenario.</p>
          )}
        </div>
        <button
          type="button"
          disabled={!chosen || Boolean(chosen.blocked) || chosen.current}
          onClick={() => chosen && onApply(chosen.paidHours, chosen.production)}
          className="min-h-11 rounded-lg bg-ink px-3 text-sm font-semibold text-surface disabled:opacity-40"
        >
          Apply This Scenario
        </button>
      </div>
      <p className="mt-2 text-xs text-muted">Applying updates the open scenario only. Saved scenarios are not changed.</p>
      {state.productiveHours != null ? (
        <p className="mt-1 text-xs text-muted">This scenario also has productive hours. The matrix prices the column squares directly. Applying a cell clears that scaling so the selected squares stay.</p>
      ) : null}
    </article>
  );
}

function gridMoney(value: number) {
  if (!Number.isFinite(value)) return "—";
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

function cellTone(
  cell: { selfPerSq: number; subPerSq: number; current: boolean },
  span: number,
  lowSelf: number,
  highSelf: number,
  hasSub: boolean,
): { background: string; boxShadow: string } {
  const ring = cell.current ? "inset 0 0 0 2px var(--color-ink)" : "";
  if (!Number.isFinite(cell.selfPerSq)) return { background: "var(--color-bg)", boxShadow: ring };
  let name: "good" | "bad" | "warn" = "warn";
  let amount = 18;
  if (hasSub && Number.isFinite(cell.subPerSq)) {
    const gap = cell.subPerSq - cell.selfPerSq;
    if (Math.abs(gap) >= 0.01) {
      name = gap > 0 ? "good" : "bad";
      amount = 14 + Math.round(28 * Math.min(1, Math.abs(gap) / span));
    }
  } else if (highSelf > lowSelf) {
    const rank = (cell.selfPerSq - lowSelf) / (highSelf - lowSelf);
    name = rank <= 0.5 ? "good" : "bad";
    amount = 14 + Math.round(28 * Math.abs(rank - 0.5) * 2);
  }
  const color = name === "good" ? "var(--color-good)" : name === "bad" ? "var(--color-bad)" : "var(--color-warn)";
  const bar = `inset 0 -3px 0 ${color}`;
  return {
    background: `color-mix(in srgb, ${color} ${amount}%, var(--color-surface))`,
    boxShadow: ring ? `${ring}, ${bar}` : bar,
  };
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
          ? "Crew size, labor rate, schedule, and deployment stay constant. Only production changes."
          : "Paid hours change with the bands, so the crew-day cost changes. Crew size and wage rates stay the same."}
      </p>
      {narrative.at ? <p className="mt-3 text-sm font-medium">{narrative.at}</p> : null}
      <p className="mt-1 text-sm">{narrative.crossover}</p>
      {narrative.subMoves ? <p className="mt-1 text-xs text-muted">The subcontract line changed because subcontract production changed. The in-house slider does not move it.</p> : <p className="mt-1 text-xs text-muted">The subcontract line stays at the subcontract production rate. It does not follow the in-house slider.</p>}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <NumberField label="Production per worker-day" suffix="SQ" value={Number.isFinite(perWorker) ? perWorker : 0} step={0.05} onChange={(value) => onChange(withWorkerProduction(state, value))} />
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
      {sensitivity.points.length === 0 && sensitivity.note ? <p className="mt-3 text-sm text-bad">{sensitivity.note}</p> : null}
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
              <Row label="Project size" value={`${scenario.state.projectQuantity.toLocaleString("en-US")} SQ`} />
              <Row label="In-house project total" value={money(modelProject(scenario.state, scenario.state.projectQuantity).inHouse.total)} />
              <Row label="Subcontract project total" value={money(modelProject(scenario.state, scenario.state.projectQuantity).subcontract.total)} />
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
      <p className="text-sm text-muted">{headcountOf(positions)} people. Everyone is priced at the labor rate. This crew editor does not set a second rate.</p>
      {positions.map((position) => (
        <div key={position.id} className="space-y-2 rounded-lg border border-line p-2">
          <div className="grid grid-cols-[minmax(0,1fr)_5rem_auto] gap-2">
            <input aria-label="Role" value={position.role} onChange={(event) => update(position.id, { role: event.target.value })} className="min-h-11 rounded-lg border border-line px-2 text-sm" />
            <input aria-label="Headcount" type="number" min={0} step={1} value={position.headcount} onChange={(event) => update(position.id, { headcount: event.target.valueAsNumber || 0 })} className="min-h-11 rounded-lg border border-line px-2 text-sm" />
            <button type="button" className="min-h-11 px-2 text-sm text-bad" disabled={positions.length === 1} onClick={() => onChange(positions.filter((item) => item.id !== position.id))}>Remove</button>
          </div>
        </div>
      ))}
      <button type="button" className="min-h-11 rounded-lg border border-line px-3" onClick={() => onChange([...positions, { id: uid("pos"), role: "New role", headcount: 1, wage: positions[0]?.wage ?? 45 }])}>
        Add position
      </button>
      <div className="flex gap-2">
        <input aria-label="Crew template name" value={name} onChange={(event) => setName(event.target.value)} className="min-h-11 flex-1 rounded-lg border border-line px-3 text-sm" />
        <button type="button" className="min-h-11 rounded-lg bg-ink px-3 text-sm font-semibold text-surface" onClick={() => onSaveTemplate(name.trim() || "Custom crew")}>Save crew</button>
      </div>
    </div>
  );
}
