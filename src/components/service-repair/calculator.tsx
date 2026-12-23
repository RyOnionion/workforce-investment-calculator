import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import {
  ILLUSTRATIVE_LOADED_RATE,
  OVERHEAD_BUCKETS,
  STANDARD_MARGIN_PCTS,
  calculate,
} from "@/lib/service-repair/calc";
import { EXAMPLES } from "@/lib/service-repair/examples";
import {
  formatMoney,
  formatPlain,
  formatRatio,
  formatSignedMoney,
  formatSignedRatio,
} from "@/lib/service-repair/money";
import { useEstimateStore } from "@/lib/service-repair/store";
import type { EstimateResult, Variance } from "@/lib/service-repair/types";
import { NumberField, TextField } from "./number-field";

function useHydrateEstimate() {
  useEffect(() => {
    const persist = useEstimateStore.persist;
    if (persist.hasHydrated()) return;
    void persist.rehydrate();
  }, []);
}

export function Calculator() {
  const input = useEstimateStore((state) => state.input);
  const result = useMemo(() => calculate(input), [input]);
  useHydrateEstimate();

  return (
    <div className="min-h-screen bg-paper text-ink">
      <Masthead />
      <div className="sticky top-0 z-30 bg-paper">
        <PricingTabs />
        <div className="border-b border-line lg:hidden">
          <CompactResult result={result} />
        </div>
      </div>
      <main
        id="pricing-panel"
        role="tabpanel"
        aria-labelledby={input.pricingMode === "reverse" ? "mode-reverse" : "mode-cost-first"}
        className="mx-auto grid max-w-6xl gap-6 px-4 py-5 pb-24 lg:grid-cols-5 lg:px-6 lg:py-8"
      >
        <div className="flex flex-col gap-5 lg:col-span-3">
          <Worksheet result={result} />
        </div>
        <aside className="hidden lg:col-span-2 lg:block">
          <div className="sticky top-14 max-h-[calc(100dvh-3.5rem)] overflow-y-auto pb-8">
            <Results result={result} />
          </div>
        </aside>
      </main>
    </div>
  );
}

function Masthead() {
  return (
    <header className="bg-mast text-mast-fg">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 sm:py-8 lg:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <p className="text-xs font-semibold tracking-widest text-mast-muted uppercase">
            Workforce IQ
          </p>
          <p className="text-sm text-mast-muted">Ryan McCutchan</p>
        </div>
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            Service & Repair
          </h1>
          <p className="mt-2 max-w-xl text-base text-mast-muted">
            Commercial roofing service, leak repair, maintenance, and small repairs. Cost the work,
            or test the price you can sell it for.
          </p>
        </div>
        <p className="text-sm font-medium text-mast-fg">
          Cost first. Price second. Margin third.
        </p>
      </div>
    </header>
  );
}

function CompactResult({ result }: { result: EstimateResult }) {
  const ready = result.totalCost > 0;
  const reverse = result.pricingMode === "reverse";
  return (
    <div className="mx-auto flex max-w-6xl items-end justify-between gap-4 px-4 py-2" aria-live="polite">
      <div>
        <p className="text-xs text-muted">Job cost</p>
        <p data-testid="job-cost-compact" className="font-display text-lg font-semibold tabular-nums">
          {ready ? formatMoney(result.totalCost) : "—"}
        </p>
      </div>
      <div className="text-right">
        {reverse ? (
          <>
            <p className="text-xs text-muted">{signalLabel(result)}</p>
            <p className={"font-display text-lg font-semibold tabular-nums " + signalTone(result.pricingSignal)}>
              {result.proposedMargin == null ? "—" : formatRatio(result.proposedMargin)}
            </p>
          </>
        ) : (
          <>
            <p className="text-xs text-muted">Required price · {formatPlain(result.target.marginPct)}%</p>
            <p className="font-display text-lg font-semibold tabular-nums">
              {ready ? formatMoney(result.target.sellingPrice) : "—"}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function PricingTabs() {
  const mode = useEstimateStore((state) => state.input.pricingMode);
  const patch = useEstimateStore((state) => state.patch);
  const reverse = mode === "reverse";

  function select(next: "cost-first" | "reverse") {
    if (next !== mode) patch({ pricingMode: next });
    const id = next === "reverse" ? "mode-reverse" : "mode-cost-first";
    requestAnimationFrame(() => document.getElementById(id)?.focus());
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft" && event.key !== "Home" && event.key !== "End") {
      return;
    }
    event.preventDefault();
    if (event.key === "Home") select("cost-first");
    else if (event.key === "End") select("reverse");
    else select(reverse ? "cost-first" : "reverse");
  }

  return (
    <div className="border-b border-line bg-paper">
      <div
        className="mx-auto grid max-w-6xl grid-cols-2"
        role="tablist"
        aria-label="Pricing"
        onKeyDown={onKeyDown}
      >
        <PricingTab id="mode-cost-first" selected={!reverse} onClick={() => select("cost-first")}>
          Cost first
        </PricingTab>
        <PricingTab id="mode-reverse" selected={reverse} onClick={() => select("reverse")}>
          Reverse price
        </PricingTab>
      </div>
    </div>
  );
}

function PricingTab({
  id,
  selected,
  onClick,
  children,
}: {
  id: string;
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      id={id}
      data-testid={id}
      aria-selected={selected}
      aria-controls="pricing-panel"
      tabIndex={selected ? 0 : -1}
      onClick={onClick}
      className={
        "-mb-px h-12 border-b-2 text-sm font-semibold " +
        (selected ? "border-ink text-ink" : "border-transparent text-muted")
      }
    >
      {children}
    </button>
  );
}

function Worksheet({ result }: { result: EstimateResult }) {
  const [open, setOpen] = useState({
    labor: false,
    materials: false,
    other: false,
    overhead: false,
    squares: false,
    actuals: false,
    saved: false,
    assumptions: false,
    examples: false,
  });

  function toggle(key: keyof typeof open) {
    setOpen((current) => ({ ...current, [key]: !current[key] }));
  }

  function show(key: keyof typeof open) {
    setOpen((current) => ({ ...current, [key]: true }));
    requestAnimationFrame(() => {
      document.getElementById(key)?.scrollIntoView({ block: "start" });
    });
  }

  return (
    <>
      <Primary result={result} onShow={show} examplesOpen={open.examples} onToggleExamples={() => toggle("examples")} />
      <div className="lg:hidden">
        <Results result={result} />
      </div>
      <Disclosure
        id="labor"
        title="Labor detail"
        summary="Travel, mobilization, extra hours, overtime"
        open={open.labor}
        onToggle={() => toggle("labor")}
      >
        <LaborDetail />
      </Disclosure>
      <Disclosure
        id="materials"
        title="Materials"
        summary="Line items, waste, freight, consumables"
        open={open.materials}
        onToggle={() => toggle("materials")}
      >
        <MaterialsDetail />
      </Disclosure>
      <Disclosure
        id="other"
        title="Other direct costs"
        summary="Permits, disposal, rental, subcontract"
        open={open.other}
        onToggle={() => toggle("other")}
      >
        <OtherDetail />
      </Disclosure>
      <Disclosure
        id="overhead"
        title="Service overhead"
        summary="Percent, fixed dollars, or both"
        open={open.overhead}
        onToggle={() => toggle("overhead")}
      >
        <OverheadDetail result={result} />
      </Disclosure>
      <Disclosure
        id="squares"
        title="Price per square"
        summary="Optional. Does not set the price."
        open={open.squares}
        onToggle={() => toggle("squares")}
      >
        <SquaresDetail result={result} />
      </Disclosure>
      <Disclosure
        id="actuals"
        title="Estimated vs actual"
        summary="Enter completed-job costs. Estimates stay labeled as estimates."
        open={open.actuals}
        onToggle={() => toggle("actuals")}
      >
        <Actuals result={result} />
      </Disclosure>
      <Disclosure
        id="saved"
        title="Saved jobs"
        summary="Kept in this browser for the next estimate."
        open={open.saved}
        onToggle={() => toggle("saved")}
      >
        <SavedJobs />
      </Disclosure>
      <Disclosure
        id="assumptions"
        title="Assumptions"
        summary="What is illustrative, provisional, or calculated."
        open={open.assumptions}
        onToggle={() => toggle("assumptions")}
      >
        <Assumptions result={result} />
      </Disclosure>
    </>
  );
}

function ResetWorksheet() {
  const reset = useEstimateStore((state) => state.reset);
  const [armReset, setArmReset] = useState(false);

  if (armReset) {
    return (
      <div className="flex shrink-0 gap-2">
        <button
          type="button"
          className="h-11 rounded-sm px-3 text-sm font-medium text-ink"
          onClick={() => setArmReset(false)}
        >
          Cancel
        </button>
        <button
          type="button"
          className="h-11 rounded-sm bg-ink px-3 text-sm font-semibold text-paper"
          onClick={() => {
            reset();
            setArmReset(false);
          }}
        >
          Confirm reset
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      className="h-11 shrink-0 rounded-sm px-3 text-sm font-medium text-muted"
      onClick={() => setArmReset(true)}
    >
      Reset
    </button>
  );
}

function Primary({
  result,
  onShow,
  examplesOpen,
  onToggleExamples,
}: {
  result: EstimateResult;
  onShow: (key: "labor" | "materials" | "overhead" | "squares") => void;
  examplesOpen: boolean;
  onToggleExamples: () => void;
}) {
  const input = useEstimateStore((state) => state.input);
  const patch = useEstimateStore((state) => state.patch);
  const loadExample = useEstimateStore((state) => state.loadExample);
  const presets = STANDARD_MARGIN_PCTS as readonly number[];
  const reverse = input.pricingMode === "reverse";
  const originLabel = useEstimateStore((state) => state.originLabel);

  return (
    <section className="rounded-xl border border-line bg-sheet p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-xl font-semibold">{reverse ? "Reverse price" : "Estimate"}</h2>
        <ResetWorksheet />
      </div>
      <p className="mt-1 text-sm text-muted">
        {reverse
          ? "If this is what we can sell the repair for, can we perform the work at the target margin?"
          : "Six figures produce a cost, a required price, and a margin. Everything else is optional."}
      </p>
      {originLabel ? (
        <p className="mt-3 text-sm text-ink-soft">
          Illustrative example: {originLabel}. Not a verified GRG cost. Replace any figure that does
          not belong in this calculation.
        </p>
      ) : null}
      {reverse ? (
        <div className="mt-4 max-w-sm">
          <ProposedPriceField />
        </div>
      ) : null}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <NumberField
          label="Technicians"
          value={input.technicians}
          onValue={(value) => patch({ technicians: Math.round(value ?? 0) })}
          testId="technicians"
          placeholder="1"
        />
        <NumberField
          label="Working hours each"
          hint="On the repair. Travel and setup are separate."
          value={input.hoursPerTechnician}
          onValue={(value) => patch({ hoursPerTechnician: value ?? 0 })}
          suffix="h"
          blankZero
          testId="hours"
        />
        <NumberField
          label="Loaded hourly rate"
          hint={
            result.rateIsIllustrativeDefault
              ? "Illustrative $65 until GRG verifies the service rate. Already loaded."
              : "Already loaded. No second payroll burden is added."
          }
          value={input.loadedHourlyRate}
          onValue={(value) => patch({ loadedHourlyRate: value ?? 0 })}
          prefix="$"
          testId="rate"
        />
        <div>
          {input.useDetailedMaterials ? (
            <div>
              <p className="mb-1 text-sm font-medium">Material cost</p>
              <p className="text-xs leading-5 text-muted">
                Itemized purchase cost, including waste, freight, and consumables.
              </p>
              <p data-testid="materials" className="mt-2 font-display text-2xl font-semibold tabular-nums">
                {formatMoney(result.materialCost)}
              </p>
            </div>
          ) : (
            <NumberField
              label="Material purchase cost"
              hint="What you expect to pay. Not a selling price, and not 20% of the job."
              value={input.materialLumpSum}
              onValue={(value) => patch({ materialLumpSum: value ?? 0 })}
              prefix="$"
              blankZero
              testId="materials"
            />
          )}
        </div>
      </div>

      <div className="mt-4">
        <OverheadPrimary result={result} onEdit={() => onShow("overhead")} />
      </div>

      <div className="mt-5">
        <p className="text-sm font-medium" id="margin-label">
          Target gross margin
        </p>
        <p className="mt-1 text-xs leading-5 text-muted">
          Margin, not markup. Required price = cost ÷ (1 − margin).
        </p>
        <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-labelledby="margin-label">
          {presets.map((pct) => {
            const selected = input.targetMarginPct === pct;
            return (
              <button
                key={pct}
                type="button"
                role="radio"
                aria-checked={selected}
                data-testid={`margin-${pct}`}
                onClick={() => patch({ targetMarginPct: pct })}
                className={
                  "h-11 min-w-14 rounded-sm px-3 text-sm font-semibold tabular-nums " +
                  (selected ? "bg-ink text-paper" : "border border-line bg-sheet text-ink")
                }
              >
                {pct}%
              </button>
            );
          })}
        </div>
        <div className="mt-3 max-w-xs">
          <NumberField
            label="Custom margin"
            hint="From 1% to 90%."
            nullable
            suffix="%"
            placeholder="1–90"
            value={presets.includes(input.targetMarginPct) ? null : input.targetMarginPct}
            onValue={(value) =>
              patch({
                targetMarginPct: value == null ? 50 : Math.min(90, Math.max(1, value)),
              })
            }
            testId="margin-custom"
          />
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <TextButton onClick={() => onShow("labor")}>Travel, mobilization, overtime</TextButton>
        <TextButton onClick={() => onShow("materials")}>Itemize materials</TextButton>
        <TextButton onClick={() => onShow("squares")}>Add squares</TextButton>
      </div>

      <div className="mt-4 border-t border-line pt-3">
        <button
          type="button"
          className="flex min-h-11 w-full items-center justify-between text-left text-sm font-medium"
          aria-expanded={examplesOpen}
          onClick={onToggleExamples}
        >
          Illustrative examples
          <ChevronDown className={"size-4 text-muted " + (examplesOpen ? "rotate-180" : "")} />
        </button>
        {examplesOpen ? (
          <ul className="mt-2 flex flex-col">
            {EXAMPLES.map((example) => (
              <li key={example.id} className="border-t border-line">
                <button
                  type="button"
                  data-testid={`example-${example.id}`}
                  className="flex min-h-11 w-full flex-col items-start justify-center py-2 text-left"
                  onClick={() => loadExample(example.id)}
                >
                  <span className="text-sm font-medium">{example.name}</span>
                  <span className="text-xs text-muted">{example.summary}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted">Not verified GRG costs. For learning the model only.</p>
        )}
      </div>
    </section>
  );
}

function OverheadPrimary({ result, onEdit }: { result: EstimateResult; onEdit: () => void }) {
  const input = useEstimateStore((state) => state.input);
  const patch = useEstimateStore((state) => state.patch);
  const simple = !input.useDetailedOverhead && input.overheadMode !== "both";

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <p className="text-sm font-medium">Service overhead</p>
        {result.overheadIsProvisionalDefault ? (
          <p className="text-xs text-muted">Provisional 10%, not a verified GRG rate</p>
        ) : null}
      </div>
      {simple ? (
        <>
          <div className="mt-2 flex gap-2" role="radiogroup" aria-label="Overhead method">
            <ModeButton
              pressed={input.overheadMode === "percent"}
              onClick={() => patch({ overheadMode: "percent" })}
            >
              Percent
            </ModeButton>
            <ModeButton
              pressed={input.overheadMode === "fixed"}
              onClick={() => patch({ overheadMode: "fixed" })}
            >
              Fixed dollars
            </ModeButton>
          </div>
          <div className="mt-3 max-w-xs">
            {input.overheadMode === "fixed" ? (
              <NumberField
                label="Fixed overhead"
                hint="Vehicle, fuel, dispatch, and the rest as one number."
                value={input.overheadFixedAmount}
                onValue={(value) => patch({ overheadFixedAmount: value ?? 0 })}
                prefix="$"
                blankZero
                testId="overhead-fixed"
              />
            ) : (
              <NumberField
                label="Percent of direct labor and materials"
                hint="Default basis. Other direct costs are excluded unless you include them."
                value={input.overheadPercent}
                onValue={(value) => patch({ overheadPercent: value ?? 0 })}
                suffix="%"
                testId="overhead-percent"
              />
            )}
          </div>
        </>
      ) : (
        <p className="mt-2 text-sm font-medium text-ink-soft">
          {formatMoney(result.serviceOverhead)} on a custom basis.
        </p>
      )}
      <p className="mt-3 font-display text-2xl font-semibold tabular-nums" data-testid="overhead-amount">
        {formatMoney(result.serviceOverhead)}
      </p>
      <p className="mt-1 text-xs leading-5 text-muted">{overheadSentence(result)}</p>
      <TextButton onClick={onEdit}>Change basis or split the dollars</TextButton>
    </div>
  );
}

function overheadSentence(result: EstimateResult): string {
  if (result.overheadMode === "fixed") {
    return `Fixed ${formatMoney(result.overheadFixed)}. The percentage is not applied.`;
  }
  const percent = `${formatPlain(result.overheadPercentRate)}% of ${result.overheadBaseLabel} (${formatMoney(result.overheadBase)}) = ${formatMoney(result.overheadPercentAmount)}`;
  if (result.overheadMode === "both") {
    return `Fixed ${formatMoney(result.overheadFixed)} plus ${percent}.`;
  }
  return percent + ".";
}

function LaborDetail() {
  const input = useEstimateStore((state) => state.input);
  const patch = useEstimateStore((state) => state.patch);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <NumberField
        label="Travel hours per technician"
        hint="Multiplied by the crew. Paid at the loaded rate."
        value={input.travelHoursPerTechnician}
        onValue={(value) => patch({ travelHoursPerTechnician: value ?? 0 })}
        suffix="h"
        blankZero
      />
      <NumberField
        label="Mob / demob hours per technician"
        hint="Setup, cleanup, and return-trip mobilization. Multiplied by the crew."
        value={input.mobilizationHoursPerTechnician}
        onValue={(value) => patch({ mobilizationHoursPerTechnician: value ?? 0 })}
        suffix="h"
        blankZero
      />
      <NumberField
        label="Additional labor hours"
        hint="Total hours, not per technician. A return visit can go here."
        value={input.additionalLaborHours}
        onValue={(value) => patch({ additionalLaborHours: value ?? 0 })}
        suffix="h"
        blankZero
      />
      <NumberField
        label="Overtime hours"
        hint="Total extra hours. Not included in working hours, and not paid twice."
        value={input.overtimeHours}
        onValue={(value) => patch({ overtimeHours: value ?? 0 })}
        suffix="h"
        blankZero
      />
      <NumberField
        label="Overtime loaded rate"
        hint="Illustrative $97.50 is 1.5× the $65 starting rate. Already loaded."
        value={input.overtimeLoadedRate}
        onValue={(value) => patch({ overtimeLoadedRate: value ?? 0 })}
        prefix="$"
      />
      <div className="flex items-end">
        <button
          type="button"
          className="h-11 text-sm font-medium text-ink underline decoration-line-strong underline-offset-4"
          onClick={() =>
            patch({
              loadedHourlyRate: ILLUSTRATIVE_LOADED_RATE,
              overtimeLoadedRate: 97.5,
            })
          }
        >
          Restore illustrative $65 and $97.50
        </button>
      </div>
    </div>
  );
}

function MaterialsDetail() {
  const input = useEstimateStore((state) => state.input);
  const patch = useEstimateStore((state) => state.patch);
  const addMaterial = useEstimateStore((state) => state.addMaterial);
  const updateMaterial = useEstimateStore((state) => state.updateMaterial);
  const removeMaterial = useEstimateStore((state) => state.removeMaterial);

  return (
    <div className="flex flex-col gap-4">
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-ink"
          checked={input.useDetailedMaterials}
          onChange={(event) => patch({ useDetailedMaterials: event.target.checked })}
        />
        Itemize materials. The lump sum is ignored while this is on.
      </label>
      {input.useDetailedMaterials ? (
        <div className="flex flex-col gap-4">
          {input.materials.map((line, index) => (
            <div key={line.id} className="rounded-sm border border-line p-3">
              <div className="mb-3 flex items-center justify-between gap-3">
                <p className="text-sm font-medium">Line {index + 1}</p>
                <button
                  type="button"
                  className="inline-flex h-11 items-center gap-1 px-2 text-sm text-muted"
                  onClick={() => removeMaterial(line.id)}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  Remove
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField
                  label="Description"
                  value={line.description}
                  onValue={(description) => updateMaterial(line.id, { description })}
                  placeholder="Membrane, sealant, fasteners"
                />
                <TextField
                  label="Unit"
                  value={line.unit}
                  onValue={(unit) => updateMaterial(line.id, { unit })}
                  placeholder="roll, tube, lb"
                />
                <NumberField
                  label="Quantity"
                  value={line.quantity}
                  onValue={(quantity) => updateMaterial(line.id, { quantity: quantity ?? 0 })}
                  blankZero
                />
                <NumberField
                  label="Unit cost"
                  value={line.unitCost}
                  onValue={(unitCost) => updateMaterial(line.id, { unitCost: unitCost ?? 0 })}
                  prefix="$"
                  blankZero
                />
                <NumberField
                  label="Waste"
                  value={line.wastePct}
                  onValue={(wastePct) => updateMaterial(line.id, { wastePct: wastePct ?? 0 })}
                  suffix="%"
                  blankZero
                />
              </div>
            </div>
          ))}
          <button
            type="button"
            className="inline-flex h-11 items-center gap-2 self-start rounded-sm border border-line px-3 text-sm font-medium"
            onClick={addMaterial}
          >
            <Plus className="size-4" aria-hidden="true" />
            Add material
          </button>
        </div>
      ) : (
        <div className="max-w-xs">
          <NumberField
            label="Waste on the lump sum"
            hint="Leave at zero if the purchase cost you typed already includes waste."
            value={input.materialLumpWastePct}
            onValue={(value) => patch({ materialLumpWastePct: value ?? 0 })}
            suffix="%"
            blankZero
          />
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField
          label="Freight or delivery"
          hint="Not increased by material waste."
          value={input.freight}
          onValue={(value) => patch({ freight: value ?? 0 })}
          prefix="$"
          blankZero
        />
        <NumberField
          label="Consumables"
          hint="Not increased by material waste."
          value={input.consumables}
          onValue={(value) => patch({ consumables: value ?? 0 })}
          prefix="$"
          blankZero
        />
      </div>
    </div>
  );
}

function OtherDetail() {
  const lines = useEstimateStore((state) => state.input.otherDirect);
  const addOther = useEstimateStore((state) => state.addOther);
  const updateOther = useEstimateStore((state) => state.updateOther);
  const removeOther = useEstimateStore((state) => state.removeOther);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        Direct job costs that are not labor, material, or service overhead. They are excluded from
        the default 10% overhead base.
      </p>
      {lines.map((line, index) => (
        <div key={line.id} className="grid gap-3 border-t border-line pt-3 sm:grid-cols-2">
          <TextField
            label={`Item ${index + 1}`}
            value={line.description}
            onValue={(description) => updateOther(line.id, { description })}
            placeholder="Disposal, permit, crane"
          />
          <NumberField
            label="Amount"
            value={line.amount}
            onValue={(amount) => updateOther(line.id, { amount: amount ?? 0 })}
            prefix="$"
            blankZero
          />
          <button
            type="button"
            className="inline-flex h-11 items-center gap-1 px-2 text-sm text-muted"
            onClick={() => removeOther(line.id)}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Remove
          </button>
        </div>
      ))}
      <button
        type="button"
        className="inline-flex h-11 items-center gap-2 self-start rounded-sm border border-line px-3 text-sm font-medium"
        onClick={addOther}
      >
        <Plus className="size-4" aria-hidden="true" />
        Add direct cost
      </button>
    </div>
  );
}

function OverheadDetail({ result }: { result: EstimateResult }) {
  const input = useEstimateStore((state) => state.input);
  const patch = useEstimateStore((state) => state.patch);
  const setBucket = useEstimateStore((state) => state.setBucket);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        Do not put costs here that are already inside the loaded labor rate. Overhead sits on top of
        direct cost. It is not a second burden.
      </p>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Overhead basis">
        <ModeButton pressed={input.overheadMode === "percent"} onClick={() => patch({ overheadMode: "percent" })}>
          Percent
        </ModeButton>
        <ModeButton pressed={input.overheadMode === "fixed"} onClick={() => patch({ overheadMode: "fixed" })}>
          Fixed
        </ModeButton>
        <ModeButton pressed={input.overheadMode === "both"} onClick={() => patch({ overheadMode: "both" })}>
          Both
        </ModeButton>
      </div>
      {input.overheadMode !== "fixed" ? (
        <div className="max-w-xs">
          <NumberField
            label="Overhead percent"
            value={input.overheadPercent}
            onValue={(value) => patch({ overheadPercent: value ?? 0 })}
            suffix="%"
          />
        </div>
      ) : null}
      <label className="flex min-h-11 items-start gap-3 text-sm">
        <input
          type="checkbox"
          className="mt-1 size-4 accent-ink"
          checked={input.overheadIncludeOtherDirect}
          onChange={(event) => patch({ overheadIncludeOtherDirect: event.target.checked })}
        />
        <span>
          Include other direct costs in the percentage base. Off by default, so the 10% applies to
          labor and materials only.
        </span>
      </label>
      <label className="flex min-h-11 items-start gap-3 text-sm">
        <input
          type="checkbox"
          className="mt-1 size-4 accent-ink"
          checked={input.useDetailedOverhead}
          onChange={(event) => patch({ useDetailedOverhead: event.target.checked })}
        />
        <span>Split fixed overhead into categories. The single dollar field is ignored while this is on.</span>
      </label>
      {input.useDetailedOverhead ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {OVERHEAD_BUCKETS.map((bucket) => (
            <NumberField
              key={bucket.key}
              label={bucket.label}
              value={input.overheadBuckets[bucket.key]}
              onValue={(value) => setBucket(bucket.key, value ?? 0)}
              prefix="$"
              blankZero
            />
          ))}
        </div>
      ) : (
        <div className="max-w-xs">
          <NumberField
            label="Fixed overhead dollars"
            value={input.overheadFixedAmount}
            onValue={(value) => patch({ overheadFixedAmount: value ?? 0 })}
            prefix="$"
            blankZero
          />
        </div>
      )}
      <p className="rounded-sm bg-paper px-3 py-3 text-sm text-ink-soft">{overheadSentence(result)}</p>
    </div>
  );
}

function SquaresDetail({ result }: { result: EstimateResult }) {
  const squares = useEstimateStore((state) => state.input.projectSquares);
  const patch = useEstimateStore((state) => state.patch);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        One square is 100 square feet. Per-square figures are outputs. The selling price does not
        come from a price-per-square guess, and the calculator works with this blank.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField
          label="Roofing squares"
          nullable
          placeholder="Optional"
          value={squares}
          onValue={(value) => patch({ projectSquares: value })}
          testId="squares"
        />
        <NumberField
          label="Square feet"
          hint="Writes the square field. 100 sq ft = 1 square."
          nullable
          placeholder="Optional"
          value={squares == null ? null : squares * 100}
          onValue={(value) => patch({ projectSquares: value == null ? null : value / 100 })}
        />
      </div>
      {result.perSquare ? (
        <dl className="grid gap-3 sm:grid-cols-3">
          <Stat label="Cost / square" value={formatMoney(result.perSquare.cost)} />
          <Stat label="Price / square" value={formatMoney(result.perSquare.price)} />
          <Stat label="Profit / square" value={formatMoney(result.perSquare.profit)} />
        </dl>
      ) : (
        <p className="text-sm text-muted">No squares. Cost and price are unchanged.</p>
      )}
    </div>
  );
}

function Results({ result }: { result: EstimateResult }) {
  const ready = result.totalCost > 0;
  const shares = [
    { label: "Labor", ratio: result.laborShare, amount: result.totalLaborCost, className: "bg-ink" },
    { label: "Material", ratio: result.materialShare, amount: result.materialCost, className: "bg-ink/60" },
    { label: "Other direct", ratio: result.otherShare, amount: result.otherDirectCost, className: "bg-ink/35" },
    { label: "Overhead", ratio: result.overheadShare, amount: result.serviceOverhead, className: "bg-ink/20" },
  ];

  const reverse = result.pricingMode === "reverse";

  return (
    <section className="rounded-xl border border-line bg-sheet p-4" aria-live="polite">
      {reverse ? <ReverseReadout result={result} /> : null}
      <p className="text-xs font-semibold tracking-widest text-muted uppercase">1 · Cost</p>
      <h2 className="mt-1 font-display text-base font-semibold">Total estimated job cost</h2>
      <p data-testid="job-cost" className={"mt-2 font-display font-semibold tabular-nums " + (reverse ? "text-2xl" : "text-4xl")}>
        {ready ? formatMoney(result.totalCost) : "No cost yet"}
      </p>
      {!ready ? (
        <p className="mt-2 text-sm text-muted">Enter crew hours or a material cost.</p>
      ) : null}

      <div className="mt-5 flex h-2 overflow-hidden rounded-sm bg-line" aria-hidden="true">
        {ready
          ? shares.map((share) => (
              <div key={share.label} className={share.className} style={{ width: `${share.ratio * 100}%` }} />
            ))
          : null}
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3">
        {shares.map((share) => (
          <div key={share.label}>
            <dt className="text-xs text-muted">{share.label}</dt>
            <dd className="text-sm font-medium tabular-nums">
              {formatMoney(share.amount)}
              <span className="ml-2 text-muted">{ready ? formatRatio(share.ratio, 1) : "—"}</span>
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-5 border-t border-line pt-4">
        <h3 className="font-display text-base font-semibold">Cost build-up</h3>
        <BuildList lines={result.laborLines} />
        <TotalLine label="Direct labor" amount={result.totalLaborCost} />
        <BuildList lines={result.materialLines} />
        <TotalLine label="Materials" amount={result.materialCost} />
        {result.otherLines.length > 0 ? <BuildList lines={result.otherLines} /> : null}
        <TotalLine label="Other direct" amount={result.otherDirectCost} />
        <div className="mt-3 flex items-baseline justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium">Service overhead</p>
            <p className="text-xs text-muted">{overheadSentence(result)}</p>
          </div>
          <p className="shrink-0 text-sm font-medium tabular-nums">{formatMoney(result.serviceOverhead)}</p>
        </div>
      </div>

      {reverse ? null : (
        <>
          <div className="mt-5 border-t border-line pt-4">
            <p className="text-xs font-semibold tracking-widest text-muted uppercase">2 · Price</p>
            <h3 className="mt-1 font-display text-base font-semibold">Required selling price</h3>
            <p data-testid="selling-price" className="mt-2 font-display text-4xl font-semibold tabular-nums">
              {ready ? formatMoney(result.target.sellingPrice) : "—"}
            </p>
            {ready ? (
              <p className="mt-2 text-sm text-ink-soft">
                {formatMoney(result.totalCost)} ÷ (1 − {formatPlain(result.target.marginPct)}%) ={" "}
                {formatMoney(result.target.sellingPrice)}, rounded to the cent.
              </p>
            ) : null}
            {ready ? (
              <p className="mt-2 text-sm text-muted">
                A {formatPlain(result.target.marginPct)}% markup would be {formatMoney(result.markupPrice)}.
                That number is not the selling price.
              </p>
            ) : null}
          </div>

          <div className="mt-5 border-t border-line pt-4">
            <p className="text-xs font-semibold tracking-widest text-muted uppercase">3 · Margin</p>
            <dl className="mt-2 grid grid-cols-2 gap-3">
              <div>
                <dt className="text-xs text-muted">Gross profit</dt>
                <dd data-testid="gross-profit" className="font-display text-2xl font-semibold tabular-nums">
                  {ready ? formatMoney(result.target.grossProfit) : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Gross margin</dt>
                <dd data-testid="gross-margin" className="font-display text-2xl font-semibold tabular-nums">
                  {ready ? formatRatio(result.target.grossMargin) : "—"}
                </dd>
              </div>
            </dl>
            <p className="mt-2 text-xs text-muted">Gross profit ÷ selling price. Not profit ÷ cost.</p>
          </div>
        </>
      )}

      <div className="mt-5 border-t border-line pt-4">
        <h3 className="font-display text-base font-semibold">Price at every standard margin</h3>
        <div className="mt-3 flex flex-col">
          <div className="grid grid-cols-3 gap-2 px-2 pb-1 text-xs text-muted">
            <p>Margin</p>
            <p>Selling price</p>
            <p className="text-right">Gross profit</p>
          </div>
          {result.standardQuotes.map((quote) => {
            const selected = quote.marginPct === result.target.marginPct;
            return (
              <div
                key={quote.marginPct}
                data-testid={`quote-${quote.marginPct}`}
                className={
                  "grid grid-cols-3 gap-2 rounded-sm px-2 py-2 text-sm tabular-nums " +
                  (selected ? "bg-ink text-paper" : "")
                }
              >
                <p className="font-semibold">{formatPlain(quote.marginPct)}%</p>
                <p>{formatMoney(quote.sellingPrice)}</p>
                <p className="text-right">{formatMoney(quote.grossProfit)}</p>
              </div>
            );
          })}
        </div>
      </div>

      {reverse ? null : (
        <div className="mt-5 border-t border-line pt-4">
          <ProposedPriceField />
          {result.proposedPrice != null ? (
            <div className="mt-4">
              <ReverseReadout result={result} embedded />
            </div>
          ) : null}
        </div>
      )}

      {result.notices.length > 0 ? (
        <ul className="mt-4 flex flex-col gap-1 border-t border-line pt-3">
          {result.notices.map((notice) => (
            <li key={notice} className="text-sm text-bad">
              {notice}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-4 border-t border-line pt-3">
        {result.perSquare ? (
          <p className="text-sm text-ink-soft">
            Output only: {formatMoney(result.perSquare.cost)} cost, {formatMoney(result.perSquare.price)}{" "}
            price, {formatMoney(result.perSquare.profit)} profit per square on{" "}
            {formatPlain(result.projectSquares ?? 0)} squares.
          </p>
        ) : (
          <p className="text-sm text-muted">No squares entered. The price does not depend on them.</p>
        )}
      </div>
    </section>
  );
}

function ProposedPriceField() {
  const proposedPrice = useEstimateStore((state) => state.input.proposedPrice);
  const patch = useEstimateStore((state) => state.patch);
  return (
    <NumberField
      label="Proposed customer price"
      hint="What you can sell the repair for. This does not change labor rates or costs."
      nullable
      prefix="$"
      placeholder="Customer price"
      value={proposedPrice}
      onValue={(value) => patch({ proposedPrice: value })}
      testId="proposed-price"
    />
  );
}

function signalTone(signal: EstimateResult["pricingSignal"]): string {
  if (signal === "green") return "text-ok";
  if (signal === "yellow") return "text-warn";
  if (signal === "red") return "text-bad";
  return "text-muted";
}

function signalLabel(result: EstimateResult): string {
  if (result.proposedPrice == null) return "Enter a price";
  if (result.proposedPrice === 0) return "Price must be above zero";
  if (result.proposedBelowCost) return "Below cost";
  if (result.pricingSignal === "green") return "Meets target";
  if (result.pricingSignal === "yellow") return "Within 5 points";
  return "More than 5 points below";
}

function ReverseReadout({ result, embedded = false }: { result: EstimateResult; embedded?: boolean }) {
  const priced = result.proposedPrice != null && result.proposedPrice > 0;
  const allowance = result.costAllowance;
  const straightHours =
    result.hours.working + result.hours.travel + result.hours.mobilization + result.hours.additional;
  return (
    <div className={embedded ? "" : "mb-5 border-b border-line pb-5"} data-testid="reverse-readout">
      <p className="text-xs font-semibold tracking-widest text-muted uppercase">
        {result.pricingMode === "reverse" ? "Reverse price" : "Price test"}
      </p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-display text-base font-semibold">Can we perform it at this price?</h2>
        <p className="flex flex-wrap items-center gap-2" data-testid="pricing-signal">
          <span
            className={
              "inline-flex h-7 items-center rounded-sm border px-2 text-xs font-semibold " +
              (result.pricingSignal === "green"
                ? "border-ok text-ok"
                : result.pricingSignal === "yellow"
                  ? "border-warn text-warn"
                  : result.pricingSignal === "red"
                    ? "border-bad text-bad"
                    : "border-line text-muted")
            }
          >
            {signalLabel(result)}
          </span>
          <span className={"text-sm font-semibold tabular-nums " + signalTone(result.pricingSignal)} data-testid="expected-margin">
            {result.proposedMargin == null ? "— margin" : `${formatRatio(result.proposedMargin)} margin`}
          </span>
        </p>
      </div>
      {embedded ? null : (
        <p className="mt-2 font-display text-4xl font-semibold tabular-nums" data-testid="proposed-readout">
          {result.proposedPrice == null ? "Enter a price" : formatMoney(result.proposedPrice)}
        </p>
      )}

      <dl className="mt-4 flex flex-col">
        <ReadoutRow label="Proposed selling price" value={result.proposedPrice == null ? "—" : formatMoney(result.proposedPrice)} />
        <ReadoutRow label="Total estimated job cost" value={formatMoney(result.totalCost)} />
        <ReadoutRow
          label="Expected gross profit"
          value={result.proposedProfit == null ? "—" : formatMoney(result.proposedProfit)}
          testId="expected-profit"
        />
        <ReadoutRow
          label="Expected gross margin"
          value={result.proposedMargin == null ? "—" : formatRatio(result.proposedMargin)}
        />
        <ReadoutRow label="Target gross margin" value={formatPlain(result.target.marginPct) + "%"} />
        <ReadoutRow
          label="Required price at target"
          value={formatMoney(result.target.sellingPrice)}
          testId={result.pricingMode === "reverse" ? "selling-price" : undefined}
        />
        <ReadoutRow
          label="Difference from target price"
          value={result.proposedVsRequired == null ? "—" : formatSignedMoney(result.proposedVsRequired)}
        />
        <ReadoutRow
          label="Maximum allowable cost"
          value={result.maxAllowableCost == null ? "—" : formatMoney(result.maxAllowableCost)}
          testId="max-cost"
        />
        <ReadoutRow
          label={allowance != null && allowance < 0 ? "Cost overrun" : "Remaining cost allowance"}
          value={allowance == null ? "—" : formatSignedMoney(allowance)}
          testId="allowance"
          tone={allowance == null ? undefined : allowance < 0 ? "text-bad" : allowance > 0 ? "text-ok" : undefined}
        />
      </dl>
      <p className="mt-2 text-xs text-muted">
        Expected profit = proposed price − cost. Expected margin = profit ÷ price. Maximum allowable
        cost = proposed price × (1 − target margin). A {formatPlain(result.target.marginPct)}% markup
        would be {formatMoney(result.markupPrice)}, which is not the required price.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <p className="text-xs text-muted">Break-even selling price</p>
          <p className="text-sm font-semibold tabular-nums" data-testid="break-even">
            {formatMoney(result.breakEvenPrice)}
          </p>
          <p className="text-xs text-muted">Profit is zero here. This recovers cost. It is not the target margin.</p>
        </div>
        <div>
          <p className="text-xs text-muted">Maximum labor hours</p>
          <p className="text-sm font-semibold tabular-nums" data-testid="max-hours">
            {result.maxAffordableHours == null ? "—" : `${formatPlain(result.maxAffordableHours)} h`}
          </p>
          <p className="text-xs text-muted">
            {result.maxLaborDollars != null && result.maxLaborDollars < 0
              ? `Nonlabor costs of ${formatMoney(result.nonlaborCost)} already exceed the cap. No labor hours fit. The estimate is not changed.`
              : `At ${formatMoney(result.loadedHourlyRate)} after ${formatMoney(result.nonlaborCost)} of nonlabor cost. The estimate uses ${formatPlain(straightHours)} h at that rate${
                  result.hours.overtime > 0 ? ` plus ${formatPlain(result.hours.overtime)} h of overtime` : ""
                }. Rates stay as entered.`}
          </p>
        </div>
      </div>

      {priced ? (
        <div className="mt-4">
          <h3 className="font-display text-base font-semibold">If the job takes more hours</h3>
          <p className="mt-1 text-xs text-muted">
            Extra hours are paid at the loaded rate, plus overhead on that labor only. Nothing here rewrites the estimate.
          </p>
          <ul className="mt-2">
            {result.hourShocks.map((row) => (
              <li key={row.id} className="border-t border-line py-2" data-testid={`shock-${row.id}`}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-sm font-medium">{row.label}</p>
                  <p className={"text-sm font-semibold tabular-nums " + signalTone(row.signal)}>
                    {row.margin == null ? "—" : `${formatRatio(row.margin)} margin`}
                  </p>
                </div>
                <p className="text-xs text-muted tabular-nums">
                  Adds {formatMoney(row.addedCost)}. New cost {formatMoney(row.totalCost)}. Profit{" "}
                  {row.profit == null ? "—" : formatMoney(row.profit)}.
                </p>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted">Enter a price above zero to test the margin and the hour limit.</p>
      )}
    </div>
  );
}

function ReadoutRow({
  label,
  value,
  testId,
  tone,
}: {
  label: string;
  value: string;
  testId?: string;
  tone?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-line py-2 first:border-t-0">
      <dt className="text-sm">{label}</dt>
      <dd className={"shrink-0 text-sm font-semibold tabular-nums " + (tone ?? "")} data-testid={testId}>
        {value}
      </dd>
    </div>
  );
}
function BuildList({ lines }: { lines: EstimateResult["laborLines"] }) {
  return (
    <ul className="mt-2">
      {lines.map((line) => (
        <li key={line.id} className="py-1">
          <div className="flex items-baseline justify-between gap-3">
            <p className="min-w-0 text-sm">{line.label}</p>
            <p className={"shrink-0 text-sm tabular-nums " + (line.amount === 0 ? "text-faint" : "")}>
              {formatMoney(line.amount)}
            </p>
          </div>
          <p className="text-xs text-muted">{line.formula}</p>
        </li>
      ))}
    </ul>
  );
}

function TotalLine({ label, amount }: { label: string; amount: number }) {
  return (
    <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-line pt-1">
      <p className="text-sm font-semibold">{label}</p>
      <p className="text-sm font-semibold tabular-nums">{formatMoney(amount)}</p>
    </div>
  );
}

function Actuals({ result }: { result: EstimateResult }) {
  const input = useEstimateStore((state) => state.input);
  const patch = useEstimateStore((state) => state.patch);

  const rows: {
    label: string;
    estimated: string;
    actual: ReactNode;
    variance: Variance | null;
    kind: "money" | "hours" | "points";
    tone: "higher-worse" | "higher-better";
  }[] = [
    {
      label: "Crew size",
      estimated: formatPlain(result.technicians),
      actual: <span className="text-sm text-muted">Not tracked</span>,
      variance: null,
      kind: "hours",
      tone: "higher-worse",
    },
    {
      label: "Labor hours",
      estimated: formatPlain(result.hours.total),
      actual: (
        <NumberField
          label="Actual labor hours"
          hideLabel
          nullable
          placeholder="Not entered"
          value={input.actualLaborHours}
          onValue={(value) => patch({ actualLaborHours: value })}
        />
      ),
      variance: result.hourVariance,
      kind: "hours",
      tone: "higher-worse",
    },
    {
      label: "Labor cost",
      estimated: formatMoney(result.totalLaborCost),
      actual: (
        <NumberField
          label="Actual loaded labor cost"
          hideLabel
          nullable
          prefix="$"
          placeholder="Not entered"
          value={input.actualLaborCost}
          onValue={(value) => patch({ actualLaborCost: value })}
        />
      ),
      variance: result.laborCostVariance,
      kind: "money",
      tone: "higher-worse",
    },
    {
      label: "Material cost",
      estimated: formatMoney(result.materialCost),
      actual: (
        <NumberField
          label="Actual material cost"
          hideLabel
          nullable
          prefix="$"
          placeholder="Not entered"
          value={input.actualMaterialCost}
          onValue={(value) => patch({ actualMaterialCost: value })}
        />
      ),
      variance: result.materialVariance,
      kind: "money",
      tone: "higher-worse",
    },
    {
      label: "Other direct",
      estimated: formatMoney(result.otherDirectCost),
      actual: (
        <NumberField
          label="Actual other direct costs"
          hideLabel
          nullable
          prefix="$"
          placeholder="Not entered"
          value={input.actualOtherDirect}
          onValue={(value) => patch({ actualOtherDirect: value })}
        />
      ),
      variance: result.otherVariance,
      kind: "money",
      tone: "higher-worse",
    },
    {
      label: "Service overhead",
      estimated: formatMoney(result.serviceOverhead),
      actual: (
        <NumberField
          label="Actual service overhead"
          hideLabel
          nullable
          prefix="$"
          placeholder="Not entered"
          value={input.actualOverhead}
          onValue={(value) => patch({ actualOverhead: value })}
        />
      ),
      variance: result.overheadVariance,
      kind: "money",
      tone: "higher-worse",
    },
    {
      label: "Total cost",
      estimated: formatMoney(result.totalCost),
      actual: (
        <p className="text-sm font-semibold tabular-nums">
          {result.actualTotalCost == null ? "—" : formatMoney(result.actualTotalCost)}
        </p>
      ),
      variance: result.totalCostVariance,
      kind: "money",
      tone: "higher-worse",
    },
    {
      label: "Selling price",
      estimated: formatMoney(result.estimatedRevenue),
      actual: (
        <div className="flex flex-col gap-2">
          <NumberField
            label="Actual revenue"
            hideLabel
            hint="Amount billed or collected. Nothing is copied here until you say so."
            nullable
            prefix="$"
            placeholder="Not entered"
            value={input.actualRevenue}
            onValue={(value) => patch({ actualRevenue: value })}
          />
          <div className="flex flex-wrap gap-2">
            <TextButton onClick={() => patch({ actualRevenue: result.target.sellingPrice })}>
              Use required price
            </TextButton>
            {result.proposedPrice != null ? (
              <TextButton onClick={() => patch({ actualRevenue: result.proposedPrice })}>
                Use proposed price
              </TextButton>
            ) : null}
          </div>
        </div>
      ),
      variance: result.revenueVariance,
      kind: "money",
      tone: "higher-better",
    },
    {
      label: "Gross profit",
      estimated: formatMoney(result.estimatedProfit),
      actual: (
        <p className="text-sm font-semibold tabular-nums">
          {result.actualProfit == null ? "—" : formatMoney(result.actualProfit)}
        </p>
      ),
      variance: result.profitVariance,
      kind: "money",
      tone: "higher-better",
    },
    {
      label: "Gross margin",
      estimated: formatRatio(result.estimatedMargin),
      actual: (
        <p className="text-sm font-semibold tabular-nums">
          {result.actualMargin == null ? "—" : formatRatio(result.actualMargin)}
        </p>
      ),
      variance: result.marginVariance,
      kind: "points",
      tone: "higher-better",
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        Estimated selling price is the proposed price when you entered one. Otherwise it is the
        required price at the target margin. Actual margin is (actual revenue − actual cost) ÷
        actual revenue.
      </p>
      {rows.map((row) => (
        <div key={row.label} className="border-t border-line pt-3">
          <p className="text-sm font-semibold">{row.label}</p>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs text-muted">Estimated</p>
              <p className="text-sm tabular-nums">{row.estimated}</p>
            </div>
            <div>
              <p className="text-xs text-muted">Actual</p>
              {row.actual}
            </div>
            <div>
              <p className="text-xs text-muted">Change</p>
              <p className={varianceClass(row.variance, row.tone)}>
                {formatVariance(row.variance, row.kind)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted">Percent change</p>
              <p className={varianceClass(row.variance, row.tone)}>
                {row.kind === "points" ? "—" : formatSignedRatio(row.variance?.ratio ?? null)}
              </p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function formatVariance(variance: Variance | null, kind: "money" | "hours" | "points"): string {
  if (!variance) return "—";
  if (kind === "money") return formatSignedMoney(variance.dollars);
  if (kind === "hours") {
    const rounded = variance.dollars;
    if (rounded > 0) return `+${formatPlain(rounded)}`;
    if (rounded < 0) return `−${formatPlain(Math.abs(rounded))}`;
    return formatPlain(0);
  }
  return formatSignedRatio(variance.dollars);
}

function varianceClass(
  variance: Variance | null,
  tone: "higher-worse" | "higher-better",
): string {
  const base = "text-sm font-medium tabular-nums";
  if (!variance || Math.abs(variance.dollars) < 0.0000001) return base;
  const favorable = tone === "higher-better" ? variance.dollars > 0 : variance.dollars < 0;
  return base + (favorable ? " text-ok" : " text-bad");
}

function SavedJobs() {
  const saved = useEstimateStore((state) => state.saved);
  const saveJob = useEstimateStore((state) => state.saveJob);
  const deleteJob = useEstimateStore((state) => state.deleteJob);
  const loadJob = useEstimateStore((state) => state.loadJob);
  const [savedFlash, setSavedFlash] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        Save the worksheet, including any actuals you entered, and open it later beside the next
        estimate. This stays in this browser only.
      </p>
      <button
        type="button"
        className="h-11 self-start rounded-sm bg-ink px-4 text-sm font-semibold text-paper"
        onClick={() => {
          saveJob();
          setSavedFlash(true);
        }}
      >
        {savedFlash ? "Saved" : "Save this estimate"}
      </button>
      {saved.length === 0 ? (
        <p className="text-sm text-muted">No saved jobs yet.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {saved.map((job) => {
            const priced = calculate(job.input);
            return (
              <li key={job.id} className="rounded-sm border border-line p-3">
                <p className="text-sm font-semibold">
                  {new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(
                    new Date(job.savedAt),
                  )}
                </p>
                <p className="mt-2 text-sm tabular-nums">
                  Estimated cost {formatMoney(priced.totalCost)} · required price{" "}
                  {formatMoney(priced.target.sellingPrice)} · target {formatPlain(priced.target.marginPct)}%
                </p>
                {priced.actualMargin != null ? (
                  <p className="text-sm tabular-nums">
                    Realized margin {formatRatio(priced.actualMargin)}
                    {priced.totalCostVariance
                      ? ` · cost change ${formatSignedMoney(priced.totalCostVariance.dollars)}`
                      : ""}
                  </p>
                ) : null}
                {job.originLabel ? (
                  <p className="mt-1 text-xs text-muted">Started from an illustrative example.</p>
                ) : null}
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="h-11 rounded-sm border border-line px-3 text-sm font-medium"
                    onClick={() => loadJob(job.id)}
                  >
                    Open
                  </button>
                  {pendingDelete === job.id ? (
                    <button
                      type="button"
                      className="h-11 rounded-sm px-3 text-sm font-semibold text-bad"
                      onClick={() => {
                        deleteJob(job.id);
                        setPendingDelete(null);
                      }}
                    >
                      Confirm delete
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="h-11 rounded-sm px-3 text-sm text-muted"
                      onClick={() => setPendingDelete(job.id)}
                    >
                      Delete
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Assumptions({ result }: { result: EstimateResult }) {
  return (
    <div>
      <p className="text-sm text-muted">
        Separate from the production labor calculator. Service work uses this loaded rate only.
      </p>
      <ol className="mt-3 flex list-decimal flex-col gap-2 pl-5 text-sm text-ink-soft">
        {result.assumptions.map((assumption) => (
          <li key={assumption}>{assumption}</li>
        ))}
      </ol>
    </div>
  );
}

function Disclosure({
  id,
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-28 rounded-xl border border-line bg-sheet">
      <h2>
        <button
          type="button"
          className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-3 text-left"
          aria-expanded={open}
          onClick={onToggle}
        >
          <span>
            <span className="block font-display text-base font-semibold">{title}</span>
            {open ? null : <span className="mt-0.5 block text-sm text-muted">{summary}</span>}
          </span>
          <ChevronDown className={"size-4 shrink-0 text-muted " + (open ? "rotate-180" : "")} />
        </button>
      </h2>
      {open ? <div className="border-t border-line px-4 py-4">{children}</div> : null}
    </section>
  );
}

function ModeButton({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={pressed}
      onClick={onClick}
      className={
        "h-11 rounded-sm px-3 text-sm font-semibold " +
        (pressed ? "bg-ink text-paper" : "border border-line text-ink")
      }
    >
      {children}
    </button>
  );
}

function TextButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      className="inline-flex h-11 items-center text-sm font-medium text-ink underline decoration-line-strong underline-offset-4"
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-sm bg-paper px-3 py-2">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-sm font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
