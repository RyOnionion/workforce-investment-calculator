import { cents, formatMoney, formatPlain, nonNeg, optNonNeg } from "./money.ts";
import type {
  EstimateInput,
  EstimateResult,
  HourShock,
  MoneyLine,
  OverheadBuckets,
  PriceQuote,
  PricingSignal,
  Variance,
} from "./types.ts";

export const STANDARD_MARGIN_PCTS = [40, 45, 50, 55, 60] as const;

export const ILLUSTRATIVE_LOADED_RATE = 65;
export const ILLUSTRATIVE_OT_RATE = 97.5;
export const PROVISIONAL_OVERHEAD_PCT = 10;

export const OVERHEAD_BUCKETS: { key: keyof OverheadBuckets; label: string }[] = [
  { key: "vehicle", label: "Service vehicle" },
  { key: "fuel", label: "Fuel" },
  { key: "equipment", label: "Equipment" },
  { key: "dispatch", label: "Dispatch and coordination" },
  { key: "admin", label: "Administrative processing" },
  { key: "documentation", label: "Documentation and reporting" },
  { key: "other", label: "Other service costs" },
];

export function emptyBuckets(): OverheadBuckets {
  return {
    vehicle: 0,
    fuel: 0,
    equipment: 0,
    dispatch: 0,
    admin: 0,
    documentation: 0,
    other: 0,
  };
}

export function defaultInput(): EstimateInput {
  return {
    technicians: 1,
    hoursPerTechnician: 0,
    loadedHourlyRate: ILLUSTRATIVE_LOADED_RATE,
    travelHoursPerTechnician: 0,
    mobilizationHoursPerTechnician: 0,
    additionalLaborHours: 0,
    overtimeHours: 0,
    overtimeLoadedRate: ILLUSTRATIVE_OT_RATE,
    useDetailedMaterials: false,
    materialLumpSum: 0,
    materialLumpWastePct: 0,
    materials: [],
    freight: 0,
    consumables: 0,
    otherDirect: [],
    overheadMode: "percent",
    overheadPercent: PROVISIONAL_OVERHEAD_PCT,
    overheadIncludeOtherDirect: false,
    overheadFixedAmount: 0,
    useDetailedOverhead: false,
    overheadBuckets: emptyBuckets(),
    targetMarginPct: 50,
    pricingMode: "cost-first",
    proposedPrice: null,
    projectSquares: null,
    actualLaborHours: null,
    actualLaborCost: null,
    actualMaterialCost: null,
    actualOtherDirect: null,
    actualOverhead: null,
    actualRevenue: null,
  };
}

function clampMarginPct(pct: number): number {
  if (!Number.isFinite(pct)) return 50;
  return Math.min(90, Math.max(1, pct));
}

/**
 * Required price = cost / (1 − margin).
 * Gross profit = price − cost.
 * Gross margin = profit / price.
 * This is not markup. Markup would be cost × (1 + margin).
 * Price is rounded to the cent; profit is the cent difference.
 */
export function priceFromCost(cost: number, marginPct: number): PriceQuote {
  const safeCost = cents(nonNeg(cost));
  const usedPct = clampMarginPct(marginPct);
  const marginRatio = usedPct / 100;
  const sellingPrice = cents(safeCost / (1 - marginRatio));
  const grossProfit = cents(sellingPrice - safeCost);
  const grossMargin = sellingPrice === 0 ? marginRatio : grossProfit / sellingPrice;
  return {
    marginPct: usedPct,
    marginRatio,
    sellingPrice,
    grossProfit,
    grossMargin,
  };
}

export function normalizeInput(partial: Partial<EstimateInput> = {}): EstimateInput {
  const base = defaultInput();
  return {
    ...base,
    ...partial,
    overheadBuckets: { ...emptyBuckets(), ...partial.overheadBuckets },
    materials: partial.materials ?? base.materials,
    otherDirect: partial.otherDirect ?? base.otherDirect,
    pricingMode: partial.pricingMode === "reverse" ? "reverse" : "cost-first",
  };
}

export function pricingSignal(
  proposedPrice: number | null,
  proposedMargin: number | null,
  belowCost: boolean,
  targetRatio: number,
): PricingSignal {
  if (proposedPrice == null) return "none";
  if (proposedPrice <= 0 || proposedMargin == null || belowCost) return "red";
  const gap = targetRatio - proposedMargin;
  if (gap <= 1e-9) return "green";
  if (gap <= 0.05 + 1e-9) return "yellow";
  return "red";
}

function share(part: number, total: number): number {
  if (total <= 0) return 0;
  return part / total;
}

function hourShockRows(args: {
  technicians: number;
  rate: number;
  applyPercent: boolean;
  overheadPercentRate: number;
  totalCost: number;
  proposedPrice: number | null;
  targetRatio: number;
}): HourShock[] {
  const rows: { id: string; label: string; hours: number }[] = [
    { id: "plus-1", label: "+1 hour", hours: 1 },
  ];
  if (args.technicians > 1) {
    rows.push({
      id: "plus-each",
      label: "+1 hour per technician",
      hours: args.technicians,
    });
  }
  rows.push({ id: "plus-4", label: "+4 hours", hours: 4 });

  return rows.map((row) => {
    const addedLabor = cents(row.hours * args.rate);
    const addedOverhead = args.applyPercent ? cents(addedLabor * (args.overheadPercentRate / 100)) : 0;
    const addedCost = cents(addedLabor + addedOverhead);
    const nextCost = cents(args.totalCost + addedCost);
    const profit = args.proposedPrice == null ? null : cents(args.proposedPrice - nextCost);
    const margin =
      profit == null || args.proposedPrice == null || args.proposedPrice <= 0
        ? null
        : profit / args.proposedPrice;
    const belowCost = args.proposedPrice != null && args.proposedPrice < nextCost;
    return {
      id: row.id,
      label: row.label,
      addedHours: row.hours,
      addedCost,
      totalCost: nextCost,
      profit,
      margin,
      signal: pricingSignal(args.proposedPrice, margin, belowCost, args.targetRatio),
    };
  });
}

function variance(actual: number | null, estimated: number): Variance | null {
  if (actual == null) return null;
  const dollars = cents(actual - estimated);
  const ratio = estimated === 0 ? null : (actual - estimated) / estimated;
  return { dollars, ratio };
}

function bucketSum(buckets: OverheadBuckets): number {
  return OVERHEAD_BUCKETS.reduce((sum, bucket) => sum + cents(nonNeg(buckets[bucket.key])), 0);
}

export function calculate(input: EstimateInput): EstimateResult {
  const technicians = nonNeg(input.technicians);
  const hoursEach = nonNeg(input.hoursPerTechnician);
  const rate = cents(nonNeg(input.loadedHourlyRate));
  const travelEach = nonNeg(input.travelHoursPerTechnician);
  const mobEach = nonNeg(input.mobilizationHoursPerTechnician);
  const additionalHours = nonNeg(input.additionalLaborHours);
  const overtimeHours = nonNeg(input.overtimeHours);
  const overtimeRate = cents(nonNeg(input.overtimeLoadedRate));

  const workingHours = technicians * hoursEach;
  const travelHours = technicians * travelEach;
  const mobilizationHours = technicians * mobEach;

  const workingLaborCost = cents(workingHours * rate);
  const travelLaborCost = cents(travelHours * rate);
  const mobilizationLaborCost = cents(mobilizationHours * rate);
  const additionalLaborCost = cents(additionalHours * rate);
  const overtimeLaborCost = cents(overtimeHours * overtimeRate);
  const totalLaborCost = cents(
    workingLaborCost +
      travelLaborCost +
      mobilizationLaborCost +
      additionalLaborCost +
      overtimeLaborCost,
  );

  const laborLines: MoneyLine[] = [
    {
      id: "working",
      label: "Working labor",
      formula: `${formatPlain(technicians)} × ${formatPlain(hoursEach)} h × ${formatMoney(rate)}`,
      amount: workingLaborCost,
    },
    {
      id: "travel",
      label: "Travel labor",
      formula: `${formatPlain(technicians)} × ${formatPlain(travelEach)} h × ${formatMoney(rate)}`,
      amount: travelLaborCost,
    },
    {
      id: "mobilization",
      label: "Mobilization and demobilization",
      formula: `${formatPlain(technicians)} × ${formatPlain(mobEach)} h × ${formatMoney(rate)}`,
      amount: mobilizationLaborCost,
    },
    {
      id: "additional",
      label: "Additional labor",
      formula: `${formatPlain(additionalHours)} h × ${formatMoney(rate)}`,
      amount: additionalLaborCost,
    },
    {
      id: "overtime",
      label: "Overtime labor",
      formula: `${formatPlain(overtimeHours)} h × ${formatMoney(overtimeRate)}`,
      amount: overtimeLaborCost,
    },
  ];

  const materialLines: MoneyLine[] = [];
  let materialCost = 0;

  if (input.useDetailedMaterials) {
    for (const line of input.materials) {
      const quantity = nonNeg(line.quantity);
      const unitCost = cents(nonNeg(line.unitCost));
      const waste = nonNeg(line.wastePct) / 100;
      const extended = cents(quantity * unitCost);
      const adjusted = cents(extended * (1 + waste));
      const name = line.description.trim() || "Material";
      const unit = line.unit.trim();
      materialLines.push({
        id: line.id,
        label: name,
        formula:
          waste > 0
            ? `${formatPlain(quantity)}${unit ? ` ${unit}` : ""} × ${formatMoney(unitCost)} + ${formatPlain(line.wastePct)}% waste`
            : `${formatPlain(quantity)}${unit ? ` ${unit}` : ""} × ${formatMoney(unitCost)}`,
        amount: adjusted,
      });
      materialCost = cents(materialCost + adjusted);
    }
  } else {
    const lump = cents(nonNeg(input.materialLumpSum));
    const waste = nonNeg(input.materialLumpWastePct) / 100;
    const adjusted = cents(lump * (1 + waste));
    materialLines.push({
      id: "lump",
      label: "Materials",
      formula:
        waste > 0
          ? `${formatMoney(lump)} + ${formatPlain(input.materialLumpWastePct)}% waste`
          : `${formatMoney(lump)} purchase cost`,
      amount: adjusted,
    });
    materialCost = adjusted;
  }

  const freight = cents(nonNeg(input.freight));
  const consumables = cents(nonNeg(input.consumables));
  if (freight !== 0 || input.useDetailedMaterials) {
    materialLines.push({
      id: "freight",
      label: "Freight and delivery",
      formula: "Not marked up by material waste",
      amount: freight,
    });
  }
  if (consumables !== 0 || input.useDetailedMaterials) {
    materialLines.push({
      id: "consumables",
      label: "Consumables",
      formula: "Not marked up by material waste",
      amount: consumables,
    });
  }
  materialCost = cents(materialCost + freight + consumables);

  const otherLines: MoneyLine[] = input.otherDirect.map((line) => ({
    id: line.id,
    label: line.description.trim() || "Other direct cost",
    formula: "Job cost, not service overhead",
    amount: cents(nonNeg(line.amount)),
  }));
  const otherDirectCost = otherLines.reduce((sum, line) => cents(sum + line.amount), 0);

  const marginPct = clampMarginPct(input.targetMarginPct);
  const mode = input.overheadMode;
  const overheadPercentRate = nonNeg(input.overheadPercent);
  const fixedSource = input.useDetailedOverhead
    ? bucketSum(input.overheadBuckets)
    : cents(nonNeg(input.overheadFixedAmount));
  const applyFixed = mode === "fixed" || mode === "both";
  const applyPercent = mode === "percent" || mode === "both";
  const overheadFixed = applyFixed ? fixedSource : 0;
  const overheadBase = cents(
    totalLaborCost + materialCost + (input.overheadIncludeOtherDirect ? otherDirectCost : 0),
  );
  const overheadBaseLabel = input.overheadIncludeOtherDirect
    ? "direct labor + materials + other direct costs"
    : "direct labor + materials";
  const overheadPercentAmount = applyPercent
    ? cents(overheadBase * (overheadPercentRate / 100))
    : 0;
  const serviceOverhead = cents(overheadFixed + overheadPercentAmount);
  const overheadIsProvisionalDefault =
    mode === "percent" &&
    overheadPercentRate === PROVISIONAL_OVERHEAD_PCT &&
    !input.overheadIncludeOtherDirect &&
    overheadFixed === 0;

  const directCost = cents(totalLaborCost + materialCost + otherDirectCost);
  const totalCost = cents(directCost + serviceOverhead);

  const target = priceFromCost(totalCost, marginPct);
  const markupPrice = cents(totalCost * (1 + target.marginRatio));
  const standardQuotes = STANDARD_MARGIN_PCTS.map((pct) => priceFromCost(totalCost, pct));
  if (!STANDARD_MARGIN_PCTS.some((pct) => pct === target.marginPct)) {
    standardQuotes.push(target);
    standardQuotes.sort((a, b) => a.marginPct - b.marginPct);
  }

  const proposedPrice =
    input.proposedPrice == null ? null : cents(nonNeg(input.proposedPrice));
  const proposedProfit = proposedPrice == null ? null : cents(proposedPrice - totalCost);
  const proposedMargin =
    proposedProfit == null || proposedPrice == null || proposedPrice === 0
      ? null
      : proposedProfit / proposedPrice;
  const proposedVsRequired =
    proposedPrice == null ? null : cents(proposedPrice - target.sellingPrice);
  const proposedBelowCost = proposedPrice != null && proposedPrice < totalCost;
  const proposedBelowTarget =
    proposedMargin != null && proposedMargin + 1e-9 < target.marginRatio;
  const pricingMode = input.pricingMode === "reverse" ? "reverse" : "cost-first";
  const signal = pricingSignal(proposedPrice, proposedMargin, proposedBelowCost, target.marginRatio);
  const breakEvenPrice = totalCost;
  const maxAllowableCost =
    proposedPrice == null ? null : cents(proposedPrice * (1 - target.marginRatio));
  const costAllowance =
    maxAllowableCost == null ? null : cents(maxAllowableCost - totalCost);
  const overheadRate = applyPercent ? overheadPercentRate / 100 : 0;
  const overheadOnNonlabor = applyPercent
    ? cents((materialCost + (input.overheadIncludeOtherDirect ? otherDirectCost : 0)) * overheadRate)
    : 0;
  const nonlaborCost = cents(materialCost + otherDirectCost + overheadFixed + overheadOnNonlabor);
  const laborFactor = 1 + overheadRate;
  const maxLaborDollars =
    maxAllowableCost == null ? null : cents((maxAllowableCost - nonlaborCost) / laborFactor);
  const maxAffordableHours =
    maxLaborDollars == null || rate <= 0 ? null : Math.max(0, maxLaborDollars) / rate;

  const hourShocks = hourShockRows({
    technicians,
    rate,
    applyPercent,
    overheadPercentRate,
    totalCost,
    proposedPrice,
    targetRatio: target.marginRatio,
  });

  const squaresRaw = optNonNeg(input.projectSquares);
  const projectSquares = squaresRaw != null && squaresRaw > 0 ? squaresRaw : null;
  const perSquare =
    projectSquares == null
      ? null
      : {
          cost: totalCost / projectSquares,
          price: target.sellingPrice / projectSquares,
          profit: target.grossProfit / projectSquares,
        };

  const estimatedRevenue = proposedPrice ?? target.sellingPrice;
  const estimatedProfit = cents(estimatedRevenue - totalCost);
  const estimatedMargin = estimatedRevenue === 0 ? 0 : estimatedProfit / estimatedRevenue;

  const actualLaborHours = optNonNeg(input.actualLaborHours);
  const actualLaborCost = optNonNeg(input.actualLaborCost);
  const actualMaterialCost = optNonNeg(input.actualMaterialCost);
  const actualOtherDirect = optNonNeg(input.actualOtherDirect);
  const actualOverhead = optNonNeg(input.actualOverhead);
  const actualRevenue = optNonNeg(input.actualRevenue);
  const actualCostParts = [actualLaborCost, actualMaterialCost, actualOtherDirect, actualOverhead];
  const actualsStarted = actualCostParts.some((part) => part != null) || actualRevenue != null || actualLaborHours != null;
  const actualTotalCost = actualCostParts.some((part) => part != null)
    ? cents(
        (actualLaborCost ?? 0) +
          (actualMaterialCost ?? 0) +
          (actualOtherDirect ?? 0) +
          (actualOverhead ?? 0),
      )
    : null;
  const actualProfit =
    actualTotalCost == null || actualRevenue == null ? null : cents(actualRevenue - actualTotalCost);
  const actualMargin =
    actualProfit == null || actualRevenue == null || actualRevenue === 0
      ? null
      : actualProfit / actualRevenue;

  const totalHours = workingHours + travelHours + mobilizationHours + additionalHours + overtimeHours;

  const notices: string[] = [];
  if (overtimeHours > 0 && overtimeRate === 0) {
    notices.push("Overtime hours are entered, but the overtime loaded rate is $0.00.");
  }
  if (input.useDetailedMaterials && input.materialLumpSum > 0) {
    notices.push("The lump-sum material field is ignored while itemized materials are on.");
  }
  if (mode === "percent" && (input.overheadFixedAmount > 0 || bucketSum(input.overheadBuckets) > 0)) {
    notices.push("Fixed overhead dollars are ignored while overhead is set to percent only.");
  }
  if (proposedPrice === 0) {
    notices.push("Proposed price is $0.00. Margin cannot be calculated, and the price is not viable.");
  } else if (proposedBelowCost) {
    notices.push("Proposed price is below estimated cost. The job would lose money.");
  } else if (signal === "red") {
    notices.push("Proposed price is more than 5 percentage points below the target margin.");
  }
  if (actualTotalCost != null && actualTotalCost > totalCost) {
    notices.push("Actual cost is higher than the estimate.");
  }
  if (clampMarginPct(input.targetMarginPct) !== input.targetMarginPct) {
    notices.push("Target margin is limited to 1% through 90%.");
  }

  const rateIsIllustrativeDefault = rate === ILLUSTRATIVE_LOADED_RATE;
  const assumptions = [
    rateIsIllustrativeDefault
      ? "Loaded rate is the $65.00 per hour illustrative starting assumption, until GRG establishes a verified service labor rate. It is not the production roofing rate."
      : `Loaded rate is ${formatMoney(rate)} per hour as entered. Confirm it is the service rate, already loaded, and not the production roofing rate.`,
    "No additional payroll burden is applied. Travel, mobilization, additional hours, and overtime are costed separately so they cannot disappear into the working-hour figure.",
    overtimeRate === ILLUSTRATIVE_OT_RATE && rate === ILLUSTRATIVE_LOADED_RATE
      ? "Overtime loaded rate is $97.50, an illustrative 1.5× of the $65.00 starting rate. It is used only when overtime hours are entered, and it does not stack on top of straight time."
      : `Overtime loaded rate is ${formatMoney(overtimeRate)} as entered, used only for overtime hours.`,
    overheadIsProvisionalDefault
      ? "Service overhead is 10% of direct labor and materials. That is a provisional modeling assumption, not a verified GRG overhead rate."
      : mode === "fixed"
        ? "Service overhead is the fixed dollar amount entered. The percentage is not applied."
        : mode === "both"
          ? `Service overhead is fixed dollars plus ${formatPlain(overheadPercentRate)}% of ${overheadBaseLabel}.`
          : `Service overhead is ${formatPlain(overheadPercentRate)}% of ${overheadBaseLabel}.`,
    "Costs already inside the loaded labor rate are not entered again as overhead.",
    "Materials are estimated purchase costs. Waste applies to material only, not to freight or consumables. Material share is calculated from those costs. It is not assumed to be 20%.",
    "Gross margin is not markup. Required selling price = total estimated job cost ÷ (1 − target margin). Gross margin = gross profit ÷ selling price.",
    "Reverse pricing does not change labor rates, hours, materials, or overhead. It only tests a proposed price against this cost.",
    "Price per square is an output. The job prices with or without squares. One square is 100 square feet.",
    "Estimated figures stay estimated. Actual margin uses only the actual revenue and actual costs you enter.",
  ];

  return {
    technicians,
    loadedHourlyRate: rate,
    overtimeLoadedRate: overtimeRate,
    hours: {
      working: workingHours,
      travel: travelHours,
      mobilization: mobilizationHours,
      additional: additionalHours,
      overtime: overtimeHours,
      total: totalHours,
    },
    laborLines,
    workingLaborCost,
    travelLaborCost,
    mobilizationLaborCost,
    additionalLaborCost,
    overtimeLaborCost,
    totalLaborCost,
    materialLines,
    materialCost,
    materialShare: share(materialCost, totalCost),
    otherLines,
    otherDirectCost,
    overheadMode: mode,
    overheadFixed,
    overheadPercentRate: applyPercent ? overheadPercentRate : 0,
    overheadPercentAmount,
    overheadBase,
    overheadBaseLabel,
    overheadIsProvisionalDefault,
    serviceOverhead,
    rateIsIllustrativeDefault,
    directCost,
    totalCost,
    laborShare: share(totalLaborCost, totalCost),
    otherShare: share(otherDirectCost, totalCost),
    overheadShare: share(serviceOverhead, totalCost),
    target,
    markupPrice,
    standardQuotes,
    proposedPrice,
    proposedProfit,
    proposedMargin,
    proposedVsRequired,
    proposedBelowTarget,
    proposedBelowCost,
    pricingMode,
    pricingSignal: signal,
    breakEvenPrice,
    maxAllowableCost,
    costAllowance,
    nonlaborCost,
    maxLaborDollars,
    maxAffordableHours,
    hourShocks,
    projectSquares,
    perSquare,
    estimatedRevenue,
    estimatedProfit,
    estimatedMargin,
    actualLaborHours,
    actualLaborCost,
    actualMaterialCost,
    actualOtherDirect,
    actualOverhead,
    actualTotalCost,
    actualRevenue,
    actualProfit,
    actualMargin,
    actualsStarted,
    hourVariance: variance(actualLaborHours, totalHours),
    laborCostVariance: variance(actualLaborCost, totalLaborCost),
    materialVariance: variance(actualMaterialCost, materialCost),
    otherVariance: variance(actualOtherDirect, otherDirectCost),
    overheadVariance: variance(actualOverhead, serviceOverhead),
    totalCostVariance: variance(actualTotalCost, totalCost),
    revenueVariance: variance(actualRevenue, estimatedRevenue),
    profitVariance: variance(actualProfit, estimatedProfit),
    marginVariance:
      actualMargin == null
        ? null
        : {
            dollars: actualMargin - estimatedMargin,
            ratio: estimatedMargin === 0 ? null : (actualMargin - estimatedMargin) / estimatedMargin,
          },
    notices,
    assumptions,
  };
}
