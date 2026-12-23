export type OverheadMode = "percent" | "fixed" | "both";

export type PricingMode = "cost-first" | "reverse";

/** Green meets target. Yellow is within 5 points below. Red is further below, or below cost. */
export type PricingSignal = "green" | "yellow" | "red" | "none";

export type OverheadBucketKey =
  | "vehicle"
  | "fuel"
  | "equipment"
  | "dispatch"
  | "admin"
  | "documentation"
  | "other";

export type OverheadBuckets = Record<OverheadBucketKey, number>;

export type MaterialLine = {
  id: string;
  description: string;
  quantity: number;
  unit: string;
  unitCost: number;
  /** Waste as a percent of extended cost. 10 means 10%. */
  wastePct: number;
};

export type DirectCostLine = {
  id: string;
  description: string;
  amount: number;
};

/**
 * Every dollar the estimator types. Actual fields stay null until entered
 * so an estimate is never presented as a completed-job result.
 */
export type EstimateInput = {
  technicians: number;
  /** Working hours on the repair, per technician. Excludes travel, mob, and overtime. */
  hoursPerTechnician: number;
  /** Already-loaded service rate. Do not add another payroll burden. */
  loadedHourlyRate: number;
  /** Travel hours per technician. Multiplied by crew size. */
  travelHoursPerTechnician: number;
  /** Mobilization and demobilization hours per technician. Multiplied by crew size. */
  mobilizationHoursPerTechnician: number;
  /** Total additional labor hours. Not multiplied by crew size. */
  additionalLaborHours: number;
  /** Total overtime hours. Not multiplied by crew size. Paid only at the OT rate. */
  overtimeHours: number;
  /** Already-loaded overtime rate. Not stacked on the straight-time rate. */
  overtimeLoadedRate: number;

  useDetailedMaterials: boolean;
  /** Purchase cost before waste, freight, and consumables. Ignored when itemizing. */
  materialLumpSum: number;
  /** Waste percent applied to the lump sum only. */
  materialLumpWastePct: number;
  materials: MaterialLine[];
  freight: number;
  consumables: number;

  otherDirect: DirectCostLine[];

  overheadMode: OverheadMode;
  /** Percent of the overhead base. 10 means 10%. */
  overheadPercent: number;
  /**
   * When false, the percent applies to direct labor + materials only.
   * Other direct costs stay out of the base.
   */
  overheadIncludeOtherDirect: boolean;
  /** Single fixed dollar amount. Ignored while detailed buckets are on. */
  overheadFixedAmount: number;
  /** When true, fixed overhead is the sum of buckets, not overheadFixedAmount. */
  useDetailedOverhead: boolean;
  overheadBuckets: OverheadBuckets;

  /** Target gross margin as a percent. 50 means 50% margin, not 50% markup. */
  targetMarginPct: number;
  /** Cost-first builds the price. Reverse tests a price the customer will pay. */
  pricingMode: PricingMode;
  /** Blank until the estimator types a customer price. */
  proposedPrice: number | null;

  /** Roofing squares. Null or 0 means "do not report per square". 1 square = 100 sq ft. */
  projectSquares: number | null;

  actualLaborHours: number | null;
  actualLaborCost: number | null;
  actualMaterialCost: number | null;
  actualOtherDirect: number | null;
  actualOverhead: number | null;
  actualRevenue: number | null;
};

export type MoneyLine = {
  id: string;
  label: string;
  formula: string;
  amount: number;
};

export type PriceQuote = {
  marginPct: number;
  /** Ratio actually used after clamping into 1%–90%. */
  marginRatio: number;
  sellingPrice: number;
  grossProfit: number;
  /** Gross profit ÷ selling price. Not profit ÷ cost. */
  grossMargin: number;
};

export type HourShock = {
  id: string;
  label: string;
  addedHours: number;
  addedCost: number;
  totalCost: number;
  profit: number | null;
  margin: number | null;
  signal: PricingSignal;
};

export type Variance = {
  dollars: number;
  /** (actual − estimated) / estimated. Null when the estimate is zero. */
  ratio: number | null;
};

export type EstimateResult = {
  technicians: number;
  loadedHourlyRate: number;
  overtimeLoadedRate: number;
  hours: {
    working: number;
    travel: number;
    mobilization: number;
    additional: number;
    overtime: number;
    total: number;
  };
  laborLines: MoneyLine[];
  workingLaborCost: number;
  travelLaborCost: number;
  mobilizationLaborCost: number;
  additionalLaborCost: number;
  overtimeLaborCost: number;
  totalLaborCost: number;

  materialLines: MoneyLine[];
  materialCost: number;
  /** Share of total estimated cost. Calculated, never assumed. */
  materialShare: number;

  otherLines: MoneyLine[];
  otherDirectCost: number;

  overheadMode: OverheadMode;
  overheadFixed: number;
  overheadPercentRate: number;
  overheadPercentAmount: number;
  overheadBase: number;
  overheadBaseLabel: string;
  /** True only for the default 10% of labor + materials, with no fixed dollars. */
  overheadIsProvisionalDefault: boolean;
  serviceOverhead: number;
  rateIsIllustrativeDefault: boolean;

  directCost: number;
  totalCost: number;
  laborShare: number;
  otherShare: number;
  overheadShare: number;

  target: PriceQuote;
  /** Markup price at the same percent. Shown only to prove it is not the selling price. */
  markupPrice: number;
  standardQuotes: PriceQuote[];

  proposedPrice: number | null;
  proposedProfit: number | null;
  proposedMargin: number | null;
  proposedVsRequired: number | null;
  proposedBelowTarget: boolean;
  proposedBelowCost: boolean;
  pricingMode: PricingMode;
  pricingSignal: PricingSignal;
  /** Selling price at which profit is zero. This is cost recovery, not the target margin. */
  breakEvenPrice: number;
  /** Proposed price × (1 − target margin). Null until a price is entered. */
  maxAllowableCost: number | null;
  /** Max allowable cost − estimated cost. Negative means the cost overruns the cap. */
  costAllowance: number | null;
  /** Materials, other direct costs, and overhead on those costs. Excludes labor. */
  nonlaborCost: number;
  /** Labor dollars the proposed price can carry at the target margin. Can be negative. */
  maxLaborDollars: number | null;
  /** Those labor dollars ÷ the loaded rate, never below zero. Null when the rate is zero. */
  maxAffordableHours: number | null;
  /** What-if rows. They do not change the estimate. */
  hourShocks: HourShock[];

  projectSquares: number | null;
  perSquare: {
    cost: number;
    price: number;
    profit: number;
  } | null;

  /** Price the estimate is taking to the customer: proposed, otherwise required. */
  estimatedRevenue: number;
  estimatedProfit: number;
  estimatedMargin: number;

  actualLaborHours: number | null;
  actualLaborCost: number | null;
  actualMaterialCost: number | null;
  actualOtherDirect: number | null;
  actualOverhead: number | null;
  actualTotalCost: number | null;
  actualRevenue: number | null;
  actualProfit: number | null;
  actualMargin: number | null;
  actualsStarted: boolean;

  hourVariance: Variance | null;
  laborCostVariance: Variance | null;
  materialVariance: Variance | null;
  otherVariance: Variance | null;
  overheadVariance: Variance | null;
  totalCostVariance: Variance | null;
  revenueVariance: Variance | null;
  profitVariance: Variance | null;
  marginVariance: Variance | null;

  notices: string[];
  assumptions: string[];
};
