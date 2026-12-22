import { useEffect, useMemo, useState } from "react";
import {
  applyProjectOverrides,
  blendedWage,
  buildDashboard,
  headcountOf,
  includedCostLabels,
  modelProject,
  MIN_LABOR_RATE,
  normalizeState,
  paidHoursOf,
  projectSizeFromField,
  projectSizeFromSlider,
  PROJECT_SIZE_MAX,
  PROJECT_SIZE_MIN,
  PROJECT_SIZE_STEP,
  scheduleSummary,
  unconfirmedRetiredCosts,
  type DashboardState,
  type ProjectModel,
} from "@/lib/dashboard-model";

const PRESETS = [250, 500, 1000];

type SavedProject = {
  id: string;
  name: string;
  savedAt: string;
  quantity: number;
  state: DashboardState;
};

const money = (value: number) =>
  Number.isFinite(value) ? value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2, minimumFractionDigits: 2 }) : "—";

const rate = (value: number) => (Number.isFinite(value) ? `${money(value)}/SQ` : "—");

function dayText(value: number) {
  if (!Number.isFinite(value)) return "—";
  const whole = Math.abs(value - Math.round(value)) < 0.001;
  return `${value.toLocaleString("en-US", { maximumFractionDigits: whole ? 0 : 2, minimumFractionDigits: whole ? 0 : 2 })} days`;
}

function countText(value: number, suffix: string) {
  if (!Number.isFinite(value)) return "—";
  return `${value.toLocaleString("en-US", { maximumFractionDigits: 1 })} ${suffix}`;
}

function loadProjects(): SavedProject[] {
  try {
    const raw = localStorage.getItem("workforce-iq-projects");
    return raw ? (JSON.parse(raw) as SavedProject[]) : [];
  } catch {
    return [];
  }
}

export function ProjectModeler({ state, onState, onClose, onAdvanced }: { state: DashboardState; onState: (state: DashboardState) => void; onClose: () => void; onAdvanced: () => void }) {
  const [saved, setSaved] = useState<SavedProject[]>([]);
  const [name, setName] = useState("Project 1");
  const [rateNote, setRateNote] = useState("");
  const quantity = state.projectQuantity;
  const model = useMemo(() => modelProject(state, quantity), [state, quantity]);
  const live = useMemo(() => buildDashboard(state), [state]);
  const comparisons = useMemo(() => {
    const amounts = PRESETS.includes(quantity) ? PRESETS : [...PRESETS, quantity];
    return amounts.map((amount) => ({ amount, model: modelProject(state, amount) }));
  }, [state, quantity]);

  useEffect(() => {
    setSaved(loadProjects());
  }, []);

  const store = (next: SavedProject[]) => {
    setSaved(next);
    localStorage.setItem("workforce-iq-projects", JSON.stringify(next));
  };

  const setQuantity = (projectQuantity: number) => onState({ ...state, projectQuantity });

  const save = () => {
    const project: SavedProject = {
      id: `prj-${Math.random().toString(36).slice(2, 8)}`,
      name: name.trim() || "Untitled project",
      savedAt: new Date().toISOString(),
      quantity,
      state: structuredClone(state),
    };
    store([project, ...saved]);
    setName(project.name);
  };

  const lowerLabel = model.lower === "self" ? "In-house workforce" : model.lower === "sub" ? "Subcontract" : model.lower === "tie" ? "Same cost" : "Not calculated";
  const inclusions = includedCostLabels(state);
  const retired = unconfirmedRetiredCosts(state);

  return (
    <section className="mx-auto max-w-[1240px] px-4 py-4 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Project Cost Modeler</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">This is the same scenario as the labor screen. A change here changes that comparison. Saved copies stay put until you open one.</p>
        </div>
        <button type="button" onClick={onClose} className="min-h-11 rounded-lg border border-line bg-surface px-3 text-sm font-medium">Back to rate model</button>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-2">
        <span className="w-full text-xs font-semibold tracking-wide text-muted uppercase">Project quantity</span>
        {PRESETS.map((preset) => (
          <button key={preset} type="button" aria-pressed={quantity === preset} onClick={() => setQuantity(preset)} className={`min-h-11 rounded-lg px-3 text-sm font-semibold ${quantity === preset ? "bg-ink text-surface" : "border border-line bg-surface"}`}>
            {preset.toLocaleString("en-US")} SQ
          </button>
        ))}
        <label className="min-w-36 text-sm font-medium">
          Custom
          <span className="mt-1 flex min-h-11 items-center rounded-lg border border-line bg-surface">
            <input
              aria-label="Custom project quantity"
              type="number"
              inputMode="decimal"
              min={PROJECT_SIZE_MIN}
              step={1}
              value={Number.isFinite(quantity) ? quantity : ""}
              onChange={(event) => {
                const next = projectSizeFromField(event.target.value === "" ? Number.NaN : event.target.valueAsNumber);
                if (next != null) setQuantity(next);
              }}
              className="min-h-11 w-full bg-transparent px-3 text-sm outline-none"
            />
            <span className="pr-3 text-xs text-muted">SQ</span>
          </span>
        </label>
      </div>
      <input
        aria-label="Project size"
        type="range"
        min={quantity >= PROJECT_SIZE_STEP && quantity <= PROJECT_SIZE_MAX && quantity % PROJECT_SIZE_STEP === 0 ? PROJECT_SIZE_STEP : PROJECT_SIZE_MIN}
        max={PROJECT_SIZE_MAX}
        step={quantity >= PROJECT_SIZE_STEP && quantity <= PROJECT_SIZE_MAX && quantity % PROJECT_SIZE_STEP === 0 ? PROJECT_SIZE_STEP : 1}
        value={Math.min(PROJECT_SIZE_MAX, Math.max(PROJECT_SIZE_MIN, Number.isFinite(quantity) ? quantity : 500))}
        onChange={(event) => setQuantity(projectSizeFromSlider(Number(event.target.value)))}
        className="mt-3 h-12 w-full accent-[var(--color-good)]"
      />

      {model.blocked ? <p className="mt-4 text-sm font-medium text-bad">{model.blocked}</p> : null}
      {model.warnings.map((warning) => (
        <p key={warning} className="mt-2 text-sm text-muted">{warning}</p>
      ))}

      <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Kpi label="Total in-house cost" value={money(model.inHouse.total)} />
        <Kpi label="Total subcontract cost" value={money(model.subcontract.total)} />
        <Kpi label="Total cost difference" value={Number.isFinite(model.difference) ? money(Math.abs(model.difference)) : "—"} tone={model.lower === "tie" || model.lower == null ? "ink" : "good"} />
        <Kpi label="Lower-cost strategy" value={lowerLabel} tone={model.lower === "tie" || model.lower == null ? "ink" : "good"} />
      </div>
      {inclusions.length ? <p className="mt-3 text-sm">The lower-cost strategy uses the totals above, including {inclusions.join("; ")}.</p> : null}
      {retired.overhead || retired.supervision ? (
        <p className="mt-2 text-sm">
          {retired.overhead ? "Overhead of $1.00/SQ" : ""}
          {retired.overhead && retired.supervision ? " and " : ""}
          {retired.supervision ? "subcontract supervision of $500.00/day" : ""}
          {" "}
          {retired.overhead && retired.supervision ? "are" : "is"} retained from an older default and included in the strategy above. Nothing was deleted. Confirm on the project comparison before removing {retired.overhead && retired.supervision ? "them" : "it"}.
        </p>
      ) : null}
      {model.lower != null && model.shorter != null && model.lower !== "tie" && model.shorter !== "tie" && model.lower !== model.shorter ? (
        <p className="mt-3 text-sm">Lower cost and shorter duration are not the same here. {model.lower === "self" ? "In-house costs less." : "Subcontract costs less."} {model.shorter === "self" ? "In-house finishes sooner." : "Subcontract finishes sooner."}</p>
      ) : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <SideCard title="In-house workforce" side={model.inHouse} extra={[
          ["Cost per SQ", rate(model.inHouse.perSq)],
          ["Production", Number.isFinite(model.inHouseProduction) ? `${model.inHouseProduction.toLocaleString("en-US")} SQ/day` : "—"],
          ["Paid labor-hours", countText(model.inHouse.paidLaborHours, "man-hours")],
          ["Productive labor-hours", countText(model.inHouse.productiveLaborHours, "man-hours")],
          ["Crew-hours", countText(model.inHouse.crewHours, "crew-hours")],
        ]} />
        <SideCard title="Subcontract" side={model.subcontract} extra={[
          ["Adjusted cost per SQ", rate(model.subcontract.perSq)],
          ["Production", Number.isFinite(model.subcontractProduction) ? `${model.subcontractProduction.toLocaleString("en-US")} SQ/day` : "—"],
          ["Retained contractor costs", money(model.retained)],
          ["Duration versus in-house", Number.isFinite(model.durationGap) ? `${model.durationGap > 0 ? "In-house is shorter by" : model.durationGap < 0 ? "Subcontract is shorter by" : "Same duration"} ${Math.abs(model.durationGap).toLocaleString("en-US", { maximumFractionDigits: 2 })} days` : "—"],
        ]} />
      </div>
      <p className="mt-2 text-xs text-muted">Production days stay exact in the cost. Scheduling days are rounded up and are not used to calculate the total. Paid labor-hours are man-hours paid. Crew-hours are the crew's paid clock time, not multiplied by headcount.</p>

      <div className="mt-4 overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <caption className="sr-only">Same assumptions at other quantities</caption>
          <thead className="text-xs tracking-wide text-muted uppercase">
            <tr>
              <th className="px-3 py-2 font-medium">Quantity</th>
              <th className="px-3 py-2 font-medium">In-house</th>
              <th className="px-3 py-2 font-medium">Subcontract</th>
              <th className="px-3 py-2 font-medium">Difference</th>
              <th className="px-3 py-2 font-medium">In-house days</th>
            </tr>
          </thead>
          <tbody>
            {comparisons.map((row) => (
              <tr key={row.amount} className={`border-t border-line ${row.amount === quantity ? "bg-bg font-semibold" : ""}`}>
                <th className="px-3 py-2 font-medium">
                  <button type="button" onClick={() => setQuantity(row.amount)} className="min-h-11 text-left">{row.amount.toLocaleString("en-US")} SQ</button>
                </th>
                <td className="px-3 py-2 tabular-nums">{money(row.model.inHouse.total)}</td>
                <td className="px-3 py-2 tabular-nums">{money(row.model.subcontract.total)}</td>
                <td className="px-3 py-2 tabular-nums">{Number.isFinite(row.model.difference) ? money(Math.abs(row.model.difference)) : "—"}</td>
                <td className="px-3 py-2 tabular-nums">{dayText(row.model.inHouse.productionDays)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <details className="mt-4 rounded-xl border border-line bg-surface p-4">
        <summary className="cursor-pointer text-sm font-semibold">Cost breakdown</summary>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Breakdown title="In-house" lines={model.inHouse.lines} total={model.inHouse.total} perSq={model.inHouse.perSq} />
          <Breakdown title="Subcontract" lines={model.subcontract.lines} total={model.subcontract.total} perSq={model.subcontract.perSq} />
        </div>
      </details>

      <div className="mt-4 rounded-xl border border-line bg-surface p-4 shadow-sm">
        <h3 className="font-bold">Same scenario</h3>
        <p className="mt-1 text-sm text-muted">These change the open scenario, including the labor screen. Paid hours do not add squares. Subcontract production stays at {Number.isFinite(model.subcontractProduction) ? `${model.subcontractProduction.toLocaleString("en-US")} SQ/day` : "its own rate"}.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Crew size" suffix="workers" value={headcountOf(state.positions)} step={1} onChange={(crewSize) => onState(applyProjectOverrides(state, { crewSize }))} />
          <Field label="Labor rate" suffix="$/hr" value={Number.isFinite(live.burdenedRate) ? live.burdenedRate : blendedWage(state.positions)} step={0.25} onChange={(wage) => {
            if (!Number.isFinite(wage) || wage < MIN_LABOR_RATE) {
              setRateNote("Labor rate cannot be below $45.00. The entered rate was not changed.");
              return;
            }
            setRateNote("");
            onState(applyProjectOverrides(state, { wage }));
          }} />
          {rateNote ? <p className="text-xs font-medium text-bad sm:col-span-2 lg:col-span-5">{rateNote}</p> : null}
          <Field label="Paid hours per day" suffix="hr" value={paidHoursOf(state)} step={0.5} onChange={(paidHours) => onState(applyProjectOverrides(state, { paidHours }))} />
          <Field label="Crew production" suffix="SQ/day" value={state.crewProduction} step={0.5} onChange={(crewProduction) => onState(applyProjectOverrides(state, { crewProduction }))} />
          <Field label="Subcontract rate" suffix="$/SQ" value={state.subRate} step={1} onChange={(subRate) => onState(applyProjectOverrides(state, { subRate }))} />
        </div>
        <p className="mt-3 text-xs text-muted">{scheduleSummary(state)} Labor rate {Number.isFinite(live.burdenedRate) ? `${money(live.burdenedRate)}/hr` : "—"}.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={onAdvanced} className="min-h-11 rounded-lg border border-line px-3 text-sm font-semibold">Advanced modeling</button>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-line bg-surface p-4">
        <h3 className="font-bold">Saved projects</h3>
        <p className="mt-1 text-sm text-muted">Saving stores this quantity and a copy of the assumptions. Rate profiles are not edited.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <input aria-label="Project name" value={name} onChange={(event) => setName(event.target.value)} className="min-h-11 min-w-48 flex-1 rounded-lg border border-line bg-surface px-3 text-sm" />
          <button type="button" onClick={save} className="min-h-11 rounded-lg bg-ink px-3 text-sm font-semibold text-surface">Save project</button>
        </div>
        <div className="mt-4 grid gap-3 lg:grid-cols-3">
          {saved.map((project) => {
            const priced = modelProject(project.state, project.quantity);
            return (
              <article key={project.id} className="rounded-xl border border-line p-3">
                <h4 className="font-semibold">{project.name}</h4>
                <p className="text-sm text-muted">{project.quantity.toLocaleString("en-US")} SQ · {priced.lower === "self" ? "In-house lower" : priced.lower === "sub" ? "Subcontract lower" : "Not compared"}</p>
                <p className="mt-2 text-sm tabular-nums">{money(priced.inHouse.total)} in-house · {money(priced.subcontract.total)} subcontract</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => { onState(normalizeState({ ...structuredClone(project.state), projectQuantity: project.quantity })); setName(`${project.name} copy`); }} className="min-h-11 rounded-lg border border-line px-3 text-sm font-semibold">Open</button>
                  <button
                    type="button"
                    onClick={() => {
                      const copy = { ...project, id: `prj-${Math.random().toString(36).slice(2, 8)}`, name: `${project.name} copy`, savedAt: new Date().toISOString(), state: structuredClone(project.state) };
                      store([copy, ...saved]);
                    }}
                    className="min-h-11 rounded-lg border border-line px-3 text-sm font-semibold"
                  >
                    Clone
                  </button>
                  <button type="button" onClick={() => store(saved.filter((item) => item.id !== project.id))} className="min-h-11 rounded-lg border border-line px-3 text-sm font-semibold">Remove</button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Kpi({ label, value, tone = "ink" }: { label: string; value: string; tone?: "ink" | "good" }) {
  return (
    <article className="rounded-xl border border-line bg-surface px-4 py-3 shadow-sm">
      <p className="text-sm text-muted">{label}</p>
      <p className={`mt-2 text-xl font-bold tracking-tight tabular-nums sm:text-2xl ${tone === "good" ? "text-good" : ""}`}>{value}</p>
    </article>
  );
}

function SideCard({ title, side, extra }: { title: string; side: ProjectModel["inHouse"]; extra: Array<[string, string]> }) {
  const rows: Array<[string, string]> = [
    ["Production days", dayText(side.productionDays)],
    ["Scheduling days", dayText(side.scheduleDays)],
    ["Workweeks", Number.isFinite(side.workweeks) ? side.workweeks.toLocaleString("en-US", { maximumFractionDigits: 2 }) : "—"],
    ...extra,
  ];
  return (
    <article className="rounded-xl border border-line bg-surface p-4 shadow-sm">
      <h3 className="font-bold">{title}</h3>
      <p className="mt-2 text-2xl font-bold tabular-nums">{money(side.total)}</p>
      <dl className="mt-3 space-y-2 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-3">
            <dt className="text-muted">{label}</dt>
            <dd className="text-right font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}

function Breakdown({ title, lines, total, perSq }: { title: string; lines: ProjectModel["inHouse"]["lines"]; total: number; perSq: number }) {
  const sum = lines.reduce((acc, line) => acc + (Number.isFinite(line.total) ? line.total : 0), 0);
  const reconciles = Number.isFinite(total) && Math.abs(sum - total) < 0.02;
  const message = !Number.isFinite(total) ? "Not calculated." : reconciles ? "Lines add up to the total." : "Lines do not add up to the total.";
  return (
    <div>
      <h4 className="font-semibold">{title}</h4>
      <table className="mt-2 w-full text-sm">
        <thead className="text-xs tracking-wide text-muted uppercase">
          <tr>
            <th className="py-1 text-left font-medium">Cost</th>
            <th className="py-1 text-right font-medium">Total</th>
            <th className="py-1 text-right font-medium">$/SQ</th>
          </tr>
        </thead>
        <tbody>
          {lines.filter((line) => !(line.id === "burden" && Math.abs(line.total) < 0.005)).map((line) => (
            <tr key={line.id} className="border-t border-line">
              <th className="py-2 text-left font-medium">{line.label}{line.note ? <span className="mt-0.5 block text-xs font-normal text-muted">{line.note}</span> : null}</th>
              <td className="py-2 text-right tabular-nums">{money(line.total)}</td>
              <td className="py-2 text-right tabular-nums">{rate(line.perSq)}</td>
            </tr>
          ))}
          <tr className="border-t border-line font-semibold">
            <th className="py-2 text-left">Total</th>
            <td className="py-2 text-right tabular-nums">{money(total)}</td>
            <td className="py-2 text-right tabular-nums">{rate(perSq)}</td>
          </tr>
        </tbody>
      </table>
      <p className={`mt-1 text-xs ${reconciles || !Number.isFinite(total) ? "text-muted" : "text-bad"}`}>{message}</p>
    </div>
  );
}

function Field({ label, suffix, value, step, onChange }: { label: string; suffix: string; value: number; step: number; onChange: (value: number) => void }) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <span className="mt-1 flex min-h-11 items-center rounded-lg border border-line bg-surface">
        <input
          aria-label={label}
          type="number"
          inputMode="decimal"
          step={step}
          value={Number.isFinite(value) ? value : ""}
          onChange={(event) => {
            if (event.target.value === "") return;
            if (Number.isFinite(event.target.valueAsNumber)) onChange(event.target.valueAsNumber);
          }}
          className="min-h-11 w-full bg-transparent px-3 text-sm outline-none"
        />
        <span className="pr-3 text-xs whitespace-nowrap text-muted">{suffix}</span>
      </span>
    </label>
  );
}
