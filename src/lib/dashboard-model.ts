import { evaluate, type ModelInputs, type OtCase } from "./workforce.ts";

export type Deployment = "local" | "traveling" | "hybrid";
export type Schedule = "5x8" | "4x10" | "5x10" | "6x10" | "custom";
export type RateStatus = "verified" | "assumption" | "custom" | "published";
export type RateKind = "actual" | "estimating" | "production";

export type RoleClass = "Foreman" | "Lead Installer" | "Installer" | "Other";

export type Position = {
  id: string;
  role: string;
  headcount: number;
  wage: number;
  /** Saved label only. It does not change wages, production, or eligibility. */
  classification?: RoleClass | "";
  /** Kept for older scenarios. A foreman is priced like any other position. */
  countsAsForeman?: boolean;
  /** Kept for older scenarios. It does not change how many squares the crew installs. */
  countsAsProduction?: boolean;
};

export type BurdenGroup = "tax" | "comp" | "benefits" | "pto" | "other";
export type BurdenBasis = "percent" | "hourly";

export type BurdenLine = {
  id: string;
  group: BurdenGroup;
  label: string;
  /** Only the selected basis is added. The other number is kept but not counted. */
  basis: BurdenBasis;
  /** Decimal of straight-time wage. 0.0765 means 7.65%. */
  percent: number;
  /** Dollars added to each straight-time hour. */
  hourly: number;
  /** Shown for reference, but left out of the rate because the cost is already elsewhere. */
  excluded: boolean;
  /** Annual taxable wage base. Null means this line is uncapped. */
  wageBase: number | null;
  /** Year and publication for a wage base. Empty when no base is set. */
  wageBaseSource: string;
};

export type BurdenProfile = {
  id: string;
  name: string;
  market: string;
  laborClass: string;
  effectiveDate: string;
  source: string;
  status: RateStatus;
  lines: BurdenLine[];
};

export type TravelPay = "regular" | "overtime" | "none";
export type TravelClass = "commute" | "between" | "special" | "overnight" | "other";

export type TravelCompensation = {
  driverWages: number;
  passengerWages: number;
  overtimePremium: number;
  payrollBurden: number;
  driverHours: number;
  passengerHours: number;
  warnings: string[];
  active: boolean;
};

export type ManualUnion = {
  wage: number | null;
  benefit: number | null;
  source: string;
  effectiveDate: string;
  laborClass: string;
  jurisdiction: string;
};

export type TaxContext = { annualHours: number; ytdWages: number };

export type PositionBurden = {
  id: string;
  role: string;
  headcount: number;
  wage: number;
  burdenDollars: number;
  burdenPercent: number;
  burdenedRate: number;
};

export type RateCategory = "wage" | "burden" | "crew" | "production" | "travel" | "lodging" | "per-diem" | "equipment" | "supervision" | "subcontract";

export type LibraryRate = {
  id: string;
  name: string;
  value: number;
  unit: string;
  market: string;
  laborClass: string;
  workType: string;
  effectiveDate: string;
  source: string;
  status: RateStatus;
  kind: RateKind;
  category?: RateCategory;
  familyId?: string;
  version?: number;
  /** "burdened" keeps the older fully loaded hourly rate. "base" is the wage before burden. */
  basis?: "base" | "burdened";
  burdenLineId?: string;
  supervision?: "self" | "sub";
  positions?: Position[];
};

export const RATE_UNITS: Record<RateCategory, string[]> = {
  wage: ["$/worker-hour"],
  burden: ["%", "$/hour"],
  crew: ["workers"],
  production: ["SQ/day", "SQ/worker-day"],
  travel: ["%"],
  lodging: ["$/person-day"],
  "per-diem": ["$/person-day"],
  equipment: ["$/crew-day"],
  supervision: ["$/day"],
  subcontract: ["$/SQ"],
};

export type DashboardState = {
  market: string;
  laborClass: string;
  workType: string;
  schedule: Schedule;
  hoursPerDay: number;
  positions: Position[];
  /** Kept so older saved scenarios still load. It does not reject a crew. */
  minForemen: number;
  /** Kept so older saved scenarios still load. It does not reject a crew. */
  minForemenConfirmed: boolean;
  burdenLines: BurdenLine[];
  burdenTax: number;
  burdenComp: number;
  burdenBenefits: number;
  burdenOther: number;
  regional: number | null;
  /** Straight-time squares for the whole in-house crew. Overtime does not change this. */
  crewProduction: number;
  /** Squares per day used only for subcontract duration costs. Independent of crewProduction. */
  subcontractProduction: number | null;
  /** Illustrative means the rate was supplied for an older scenario, not verified. */
  subcontractProductionSource: "illustrative" | "entered";
  /** 100 uses the crew production as entered. The sensitivity view reads this. The dashboard does not. */
  efficiencyPercent: number;
  /** Null means every paid hour produces. A number scales output and leaves the paid hours on the cost. */
  productiveHours: number | null;
  /** When true, a production change spreads the same crew-day cost. It does not change the dashboard by itself. */
  holdCrewCost: boolean;
  subRate: number;
  /** Squares on the open project. The dashboard, project screen, optimizer, and saved scenarios all read this. */
  projectQuantity: number;
  deployment: Deployment;
  hybridShare: number;
  selfSupervision: number;
  subSupervision: number;
  /** "entered" means a person set subcontract supervision. Old saves omit it. */
  subSupervisionEntry?: "entered";
  includeExclusions: boolean;
  hiddenCost: number;
  subMobilization: number;
  subEquipment: number;
  subOversight: number;
  subContingency: number;
  /** Null keeps the original subcontract fields. A list replaces those adders and is what the comparison uses. */
  subLines: SubCostLine[] | null;
  lodging: number;
  perDiem: number;
  mileage: number;
  vehicles: number;
  paidTravelHours: number;
  mobilization: number;
  equipRental: number;
  equipOwnership: number;
  equipFuel: number;
  equipMaintenance: number;
  consumables: number;
  otherOverhead: number;
  /** "entered" means a person set this amount. Old saves omit it, so a retired default is kept and disclosed. */
  overheadEntry?: "entered";
  ot: OtCase;
  otHours: number;
  highOtHours: number;
  otMultiplier: number;
  burdenOnOt: boolean;
  rateStatus: RateStatus;
  /** Record of the library profile last applied. The scenario keeps its own numbers. */
  rateProfileId: string | null;
  rateProfileName: string;
  rateProfileEdited: boolean;
  /** How paid travel hours are compensated. Expenses stay separate in every mode. */
  travelPay: TravelPay;
  travelClass: TravelClass;
  driverCount: number;
  driverHours: number;
  /** Share of the regular hourly wage. 1 means 100 percent. */
  driverPayPercent: number;
  passengerCount: number;
  passengerHours: number;
  passengerPayPercent: number;
  /** Overnight passengers traveling outside normal work hours can be noncompensable. */
  passengerOutsideNormalHours: boolean;
  /** Hours that replace the normal commute on a special one-day assignment. */
  normalCommuteHours: number;
  minimumWage: number | null;
  /** Weekly hours after which overtime is required. */
  weeklyOtAfter: number;
  /** Daily hours after which overtime is required. Null means no daily rule is applied. */
  dailyOtAfter: number | null;
  /** Null uses the schedule: 5×8 and 5×10 are 5, 4×10 is 4, 6×10 is 6. */
  daysPerWeek: number | null;
  /** Kept so older saves still load. Schedule changes do not scale the entered squares. */
  productionBasis?: "held" | "paid-hours" | "profile";
  travelJurisdiction: string;
  annualHours: number;
  ytdWages: number;
  taxYear: number;
  taxJurisdiction: string;
  manualUnion: ManualUnion;
};

export type SubCostBasis = "sq" | "day" | "fixed" | "percent";
export type SubCostBucket = "quoted" | "retained" | "excluded";
export type SubCostQuality = "known" | "allowance";

export type SubCostLine = {
  id: string;
  label: string;
  basis: SubCostBasis;
  amount: number;
  bucket: SubCostBucket;
  quality: SubCostQuality;
  /** Shown, but not added, because the cost is already in the quote or another line. */
  alreadyIncluded: boolean;
  /** Squares a fixed amount covers. Null leaves a fixed amount out of the rate. */
  coversSquares: number | null;
};

export type PricedSubLine = {
  id: string;
  label: string;
  bucket: SubCostBucket;
  quality: SubCostQuality;
  basis: SubCostBasis;
  amount: number;
  perSq: number;
  applied: number;
  note: string | null;
};

export function legacySubLines(state: Pick<DashboardState, "subRate" | "subSupervision" | "subMobilization" | "subEquipment" | "subOversight" | "hiddenCost" | "subContingency">): SubCostLine[] {
  return [
    { id: "sub-labor", label: "Subcontract labor price", basis: "sq", amount: num(state.subRate), bucket: "quoted", quality: "known", alreadyIncluded: false, coversSquares: null },
    { id: "sub-supervision", label: "Supervision", basis: "day", amount: num(state.subSupervision), bucket: "retained", quality: "known", alreadyIncluded: false, coversSquares: null },
    { id: "sub-mobilization", label: "Mobilization", basis: "sq", amount: num(state.subMobilization), bucket: "excluded", quality: "allowance", alreadyIncluded: false, coversSquares: null },
    { id: "sub-equipment", label: "Equipment supplied by contractor", basis: "sq", amount: num(state.subEquipment), bucket: "excluded", quality: "allowance", alreadyIncluded: false, coversSquares: null },
    { id: "sub-travel", label: "Travel allowances", basis: "sq", amount: 0, bucket: "excluded", quality: "allowance", alreadyIncluded: false, coversSquares: null },
    { id: "sub-admin", label: "Administrative coordination", basis: "sq", amount: num(state.subOversight), bucket: "excluded", quality: "allowance", alreadyIncluded: false, coversSquares: null },
    { id: "sub-scope", label: "Excluded scope", basis: "sq", amount: num(state.hiddenCost), bucket: "excluded", quality: "allowance", alreadyIncluded: false, coversSquares: null },
    { id: "sub-direct", label: "Additional direct expenses", basis: "sq", amount: 0, bucket: "excluded", quality: "allowance", alreadyIncluded: false, coversSquares: null },
    { id: "sub-contingency", label: "Contingency", basis: "sq", amount: num(state.subContingency), bucket: "excluded", quality: "allowance", alreadyIncluded: false, coversSquares: null },
  ];
}

export type CostPart = { label: string; self: number | null; sub: number | null };

export type TravelSplit = {
  driverWages: number;
  passengerWages: number;
  overtimePremium: number;
  payrollBurden: number;
  expenses: number;
  otherWages: number;
  total: number;
};

export type DashboardResult = {
  headcount: number;
  blendedWage: number;
  burden: number;
  burdenDollars: number;
  burdenedRate: number;
  positionRates: PositionBurden[];
  burdenWarnings: string[];
  selfPerSq: number;
  subPerSq: number;
  /** Subcontract minus self-perform. Positive means self-perform costs less. */
  advantage: number;
  cheaper: "self" | "sub" | "tie";
  decision: string;
  crewSquares: number;
  straightCrewSquares: number;
  /** Squares used to price subcontract day costs. Not the in-house production rate. */
  subcontractSquares: number;
  breakEven: number;
  aboveBreakEven: boolean | null;
  productionGap: number | null;
  parts: CostPart[];
  selfDay: number;
  /** Combined modeled subcontract cost for one subcontract production day. Not an in-house crew-day. */
  subDay: number;
  /** Quote per square times subcontract production. This is the payment for the subcontracted work. */
  subContractDay: number;
  /** Contractor-paid subcontract costs for one subcontract production day. Not a payment to the subcontractor. */
  subRetainedDay: number;
  /** Excluded costs included in the comparison, priced for one subcontract production day. */
  subExcludedDay: number;
  statusLabel: string;
  exclusionsApplied: boolean;
  /** Set when an input is invalid and the costs were not calculated from a substitute. */
  blocked: string | null;
  travel: TravelCompensation;
  /** Production wages and payroll burden divided by paid production hours. */
  laborCostPerHour: number;
  /** Paid production hours divided by squares installed that day. */
  laborHoursPerSq: number;
  paidHours: number;
  productionNote: string | null;
  /** Why a subcontract day cost or break-even figure was not calculated. */
  subProductionNote: string | null;
  subQuote: number;
  subRetained: number;
  subExcluded: number;
  subAdjusted: number;
  subWarnings: string[];
  subCostLines: PricedSubLine[];
  /** Dollars that are inside the in-house total. */
  travelIncluded: TravelSplit;
  /** Dollars calculated but left out of the in-house total. */
  travelExcluded: TravelSplit;
  /** Crew-day dollars, plus consumables and overhead per square. Sums to the in-house rate. */
  dayParts: DayParts;
};

export type DayParts = {
  straightWages: number;
  straightBurden: number;
  overtime: number;
  travel: number;
  equipment: number;
  consumables: number;
  supervision: number;
  overhead: number;
};

export const MARKETS = ["All markets", "Phoenix", "Chicago", "Dallas", "Atlanta", "Denver", "Custom"];
export const LABOR_CLASSES = ["Open Shop", "Union", "Prevailing Wage"];
export const WORK_TYPES = ["TPO", "PVC", "EPDM", "Modified Bitumen", "Coatings", "Other"];
export const SCHEDULES: { id: Schedule; label: string; days: number | null; paidHours: number | null }[] = [
  { id: "5x8", label: "5×8", days: 5, paidHours: 8 },
  { id: "4x10", label: "4×10", days: 4, paidHours: 10 },
  { id: "5x10", label: "5×10", days: 5, paidHours: 10 },
  { id: "6x10", label: "6×10", days: 6, paidHours: 10 },
  { id: "custom", label: "Custom", days: null, paidHours: null },
];

const WAGE = 45;
const BURDENED = 45;
/** The labor rate is the full worker-hour cost. Payroll burden is not added on top. */
export const MIN_LABOR_RATE = 45;
export const QUICK_BURDEN = 0;
/** Retired application defaults. A saved scenario may still contain them. They are not removed without confirmation. */
export const RETIRED_OVERHEAD_PER_SQ = 1;
export const RETIRED_SUB_SUPERVISION_PER_DAY = 500;
const LEGACY_BURDEN = QUICK_BURDEN;

export const PROJECT_SIZE_MIN = 1;
export const PROJECT_SIZE_MAX = 5000;
export const PROJECT_SIZE_STEP = 25;

/** Slider stops are 25 SQ from 25 through 5,000. A drag at the bottom lands on 1 SQ. */
export function projectSizeFromSlider(value: number) {
  if (!Number.isFinite(value)) return 500;
  const stepped = Math.round(value / PROJECT_SIZE_STEP) * PROJECT_SIZE_STEP;
  if (stepped < PROJECT_SIZE_STEP) return PROJECT_SIZE_MIN;
  return Math.min(PROJECT_SIZE_MAX, Math.max(PROJECT_SIZE_STEP, stepped));
}

/** Typed sizes can be any quantity of at least 1 SQ, including above the slider. */
export function projectSizeFromField(value: number): number | null {
  if (!Number.isFinite(value) || value < PROJECT_SIZE_MIN) return null;
  return value;
}

export function subcontractTransparency(result: Pick<DashboardResult, "subQuote" | "subPerSq">) {
  const quote = result.subQuote;
  const adjusted = result.subPerSq;
  const additional = Number.isFinite(quote) && Number.isFinite(adjusted) ? adjusted - quote : Number.NaN;
  return { quote, additional, adjusted, hasAdditional: Number.isFinite(additional) && additional > 0.005 };
}

const SS_WAGE_BASE_2026 = {
  year: 2026,
  amount: 184_500,
  source: "SSA contribution and benefit base for 2026 is $184,500. IRS Publication 15 (2026). The percent is not filled in.",
};
const FUTA_WAGE_BASE_2026 = {
  year: 2026,
  amount: 7_000,
  source: "IRS FUTA wage base is the first $7,000 of wages. The net rate depends on the state credit and is not filled in.",
};

export function defaultManualUnion(): ManualUnion {
  return { wage: null, benefit: null, source: "", effectiveDate: "", laborClass: "Union", jurisdiction: "" };
}

function blankBase(line: Omit<BurdenLine, "wageBase" | "wageBaseSource">): BurdenLine {
  return { ...line, wageBase: null, wageBaseSource: "" };
}

export function defaultBurdenLines(): BurdenLine[] {
  return [
    blankBase({ id: "tax-ss", group: "tax", label: "Social Security", basis: "percent", percent: 0, hourly: 0, excluded: false }),
    blankBase({ id: "tax-med", group: "tax", label: "Medicare", basis: "percent", percent: 0, hourly: 0, excluded: false }),
    blankBase({ id: "tax-futa", group: "tax", label: "Federal unemployment", basis: "percent", percent: 0, hourly: 0, excluded: false }),
    blankBase({ id: "tax-suta", group: "tax", label: "State unemployment", basis: "percent", percent: 0, hourly: 0, excluded: false }),
    blankBase({ id: "comp", group: "comp", label: "Workers' compensation", basis: "percent", percent: 0, hourly: 0, excluded: false }),
    blankBase({ id: "benefits-health", group: "benefits", label: "Health and welfare", basis: "hourly", percent: 0, hourly: 0, excluded: false }),
    blankBase({ id: "benefits-retirement", group: "benefits", label: "Retirement", basis: "percent", percent: 0, hourly: 0, excluded: false }),
    blankBase({ id: "pto", group: "pto", label: "Paid time off", basis: "percent", percent: 0, hourly: 0, excluded: false }),
    blankBase({ id: "other", group: "other", label: "Other employment cost", basis: "percent", percent: LEGACY_BURDEN, hourly: 0, excluded: false }),
  ];
}

export function burdenFactors(lines: BurdenLine[]) {
  return burdenSplit(lines, 1, { annualHours: 0, ytdWages: 0 });
}

export function taxableShare(line: BurdenLine, wage: number, tax: TaxContext) {
  if (line.group !== "tax" || line.id === "tax-med") return 1;
  if (line.wageBase == null) return 1;
  const limit = Math.max(0, num(line.wageBase));
  const annualHours = num(tax.annualHours);
  const pay = Math.max(0, num(wage));
  if (!(annualHours > 0) || !(pay > 0)) return 0;
  const room = Math.max(0, limit - Math.max(0, num(tax.ytdWages)));
  return Math.min(1, room / (pay * annualHours));
}

export function burdenSplit(lines: BurdenLine[], wage: number, tax: TaxContext) {
  const base = Math.max(0, num(wage));
  let percentDollars = 0;
  let hourly = 0;
  for (const line of lines) {
    if (line.excluded) continue;
    if (line.basis === "hourly") hourly += Math.max(0, num(line.hourly));
    else percentDollars += Math.max(0, num(line.percent)) * taxableShare(line, base, tax) * base;
  }
  return { percent: base > 0 ? percentDollars / base : 0, hourly, dollars: percentDollars + hourly };
}

export function crewBurdenSplit(positions: Position[], lines: BurdenLine[], tax: TaxContext) {
  const counted = headcountOf(positions);
  const wage = blendedWage(positions);
  if (counted <= 0) return { percent: 0, hourly: 0, dollars: 0 };
  let percentDollars = 0;
  let hourly = 0;
  for (const position of positions) {
    const people = Math.max(0, num(position.headcount));
    const split = burdenSplit(lines, position.wage, tax);
    percentDollars += people * split.percent * Math.max(0, num(position.wage));
    hourly += people * split.hourly;
  }
  percentDollars /= counted;
  hourly /= counted;
  return { percent: wage > 0 ? percentDollars / wage : 0, hourly, dollars: percentDollars + hourly };
}

export function burdenForWage(lines: BurdenLine[], wage: number, regional = 1, tax: TaxContext = { annualHours: 0, ytdWages: 0 }) {
  const base = Math.max(0, num(wage));
  const split = burdenSplit(lines, base, tax);
  const burdenPercent = base > 0 ? split.dollars / base : 0;
  return {
    burdenDollars: split.dollars,
    burdenPercent,
    burdenedRate: (base + split.dollars) * regional,
  };
}

export function burdenWarnings(lines: BurdenLine[]) {
  const active = lines.filter((line) => !line.excluded && (line.basis === "hourly" ? num(line.hourly) > 0 : num(line.percent) > 0));
  const warnings: string[] = [];
  if (active.some((line) => line.group === "other") && active.some((line) => line.group !== "other")) {
    warnings.push("Other employment cost is still in the total. Reduce it or mark it already included, or the detailed lines are counted on top of it.");
  }
  if (active.filter((line) => line.group === "benefits").length > 1) {
    warnings.push("More than one benefit line is in the total. A published fringe package already includes health and retirement.");
  }
  if (active.some((line) => line.group === "benefits") && active.some((line) => line.group === "pto")) {
    warnings.push("Paid time off is in the total along with benefits. Mark it already included if vacation is inside the wage or the fringe package.");
  }
  return warnings;
}

export function defaultPositions(): Position[] {
  return [{ id: "installers", role: "Installer", headcount: 8, wage: WAGE }];
}

export function defaultState(): DashboardState {
  return {
    market: "All markets",
    laborClass: "Open Shop",
    workType: "TPO",
    schedule: "5x8",
    hoursPerDay: 8,
    positions: defaultPositions(),
    minForemen: 1,
    minForemenConfirmed: false,
    burdenLines: defaultBurdenLines(),
    burdenTax: 0,
    burdenComp: 0,
    burdenBenefits: 0,
    burdenOther: QUICK_BURDEN,
    regional: 1,
    crewProduction: 16,
    subcontractProduction: 16,
    subcontractProductionSource: "illustrative",
    efficiencyPercent: 100,
    productiveHours: null,
    holdCrewCost: true,
    subRate: 175,
    projectQuantity: 500,
    deployment: "local",
    hybridShare: 0.5,
    selfSupervision: 0,
    subSupervision: 0,
    includeExclusions: false,
    hiddenCost: 0,
    subMobilization: 0,
    subEquipment: 0,
    subOversight: 0,
    subContingency: 0,
    subLines: null,
    lodging: 0,
    perDiem: 0,
    mileage: 0,
    vehicles: 0,
    paidTravelHours: 0,
    mobilization: 0,
    equipRental: 0,
    equipOwnership: 0,
    equipFuel: 0,
    equipMaintenance: 0,
    consumables: 0,
    otherOverhead: 0,
    ot: "base",
    otHours: 2,
    highOtHours: 4,
    otMultiplier: 1.5,
    burdenOnOt: false,
    rateStatus: "assumption",
    rateProfileId: null,
    rateProfileName: "",
    rateProfileEdited: false,
    travelPay: "regular",
    travelClass: "between",
    driverCount: 0,
    driverHours: 0,
    driverPayPercent: 1,
    passengerCount: 0,
    passengerHours: 0,
    passengerPayPercent: 0.5,
    passengerOutsideNormalHours: false,
    normalCommuteHours: 0,
    minimumWage: null,
    weeklyOtAfter: 40,
    dailyOtAfter: null,
    daysPerWeek: null,
    travelJurisdiction: "",
    annualHours: 2080,
    ytdWages: 0,
    taxYear: 2026,
    taxJurisdiction: "",
    manualUnion: defaultManualUnion(),
  };
}

export function defaultLibrary(): LibraryRate[] {
  return [
    {
      id: "est-burdened",
      name: "Straight-time burdened rate",
      value: BURDENED,
      unit: "$/worker-hour",
      market: "Custom",
      laborClass: "Open Shop",
      workType: "TPO",
      effectiveDate: "2026-01-01",
      source: "Existing model default. Not a verified company cost.",
      status: "assumption",
      kind: "estimating",
      category: "wage",
      familyId: "est-burdened",
      version: 1,
      basis: "burdened",
    },
    {
      id: "prod-crew",
      name: "Crew production",
      value: 16,
      unit: "SQ/day",
      market: "Custom",
      laborClass: "Open Shop",
      workType: "TPO",
      effectiveDate: "2026-01-01",
      source: "Existing model default, 2 SQ per installer.",
      status: "assumption",
      kind: "production",
      category: "production",
      familyId: "prod-crew",
      version: 1,
    },
    {
      id: "est-sub",
      name: "Subcontract price",
      value: 175,
      unit: "$/SQ",
      market: "Custom",
      laborClass: "Open Shop",
      workType: "TPO",
      effectiveDate: "2026-01-01",
      source: "Dashboard comparison quote. Additional subcontract costs are not included.",
      status: "assumption",
      kind: "estimating",
      category: "subcontract",
      familyId: "est-sub",
      version: 1,
    },
  ];
}

export type CrewTemplate = { id: string; name: string; positions: Position[]; locked?: boolean };

export function defaultCrews(): CrewTemplate[] {
  return [{ id: "crew-8", name: "8-person crew", positions: defaultPositions(), locked: true }];
}

export function chargeableWage(wage: number) {
  const rate = num(wage);
  return rate >= MIN_LABOR_RATE ? rate : MIN_LABOR_RATE;
}

export function blendedWage(positions: Position[]) {
  const heads = positions.reduce((sum, position) => sum + Math.max(0, num(position.headcount)), 0);
  if (heads <= 0) return 0;
  const pay = positions.reduce((sum, position) => sum + Math.max(0, num(position.headcount)) * Math.max(0, num(position.wage)), 0);
  return pay / heads;
}

export function headcountOf(positions: Position[]) {
  return positions.reduce((sum, position) => sum + Math.max(0, num(position.headcount)), 0);
}

export function statusLabel(status: RateStatus) {
  if (status === "verified") return "Verified rate";
  if (status === "published") return "Saved rate";
  if (status === "custom") return "Custom scenario rate";
  return "Estimating assumption";
}

export function assumptionStatus(state: DashboardState) {
  if (state.rateStatus === "verified") {
    return { label: "Verified rate", detail: "Marked verified in this scenario. No source was added by the app." };
  }
  if (state.rateStatus === "published") {
    return { label: "Saved rate", detail: "A previously saved rate is on this scenario. It is not a verified company cost." };
  }
  if (state.rateProfileId && !state.rateProfileEdited) {
    return { label: "Saved rate profile", detail: `${state.rateProfileName || "Saved profile"} is applied. This scenario keeps its own copy.` };
  }
  if (state.rateStatus === "custom" || state.rateProfileEdited) {
    return {
      label: "User-entered assumptions",
      detail: state.rateProfileName ? `Edited after ${state.rateProfileName}. Not a verified company cost.` : "Edited in this scenario. Not a verified company cost.",
    };
  }
  return {
    label: "Illustrative starting assumptions",
    detail: "Open-shop default. Effective 2026-01-01. Source: existing model defaults. Not a verified company cost.",
  };
}

export function scenarioProblems(state: DashboardState) {
  const problems: string[] = [];
  const production = num(state.crewProduction);
  const hours = num(state.hoursPerDay);
  const heads = headcountOf(state.positions);
  if (!(production > 0)) problems.push("Crew production must be greater than zero. The entered value was not replaced.");
  else if (heads > 0 && production / heads < 0.05) problems.push("Production is below 0.05 SQ per worker-day. The entered value was not replaced.");
  if (!(hours > 0)) problems.push("Paid hours must be greater than zero. The entered value was not replaced.");
  else if (hours < 0.5) problems.push("Paid hours are below 0.5. The entered value was not replaced.");
  if (state.positions.some((position) => num(position.wage) < 0)) problems.push("A wage is negative. It was not changed to zero.");
  if ((state.burdenLines ?? []).some((line) => num(line.percent) < 0 || num(line.hourly) < 0)) problems.push("A burden amount is negative. It was not changed to zero.");
  if (num(state.otherOverhead) < 0) problems.push("Overhead cannot be negative. The entered value was not changed.");
  if (num(state.consumables) < 0) problems.push("Consumables cannot be negative. The entered value was not changed.");
  if ([state.equipRental, state.equipOwnership, state.equipFuel, state.equipMaintenance].some((value) => num(value) < 0)) {
    problems.push("An equipment cost cannot be negative. The entered value was not changed.");
  }
  const lines = state.subLines ?? [];
  if (num(state.subEquipment) < 0 || lines.some((line) => line.id === "sub-equipment" && num(line.amount) < 0)) {
    problems.push("An equipment allowance cannot be negative. The entered value was not changed.");
  }
  if (
    [state.subRate, state.subSupervision, state.hiddenCost, state.subMobilization, state.subOversight, state.subContingency].some((value) => num(value) < 0) ||
    lines.some((line) => line.id !== "sub-equipment" && num(line.amount) < 0)
  ) {
    problems.push("A subcontract cost is negative. It was not changed to zero.");
  }
  const paidWages = state.positions.reduce((sum, position) => sum + Math.max(0, num(position.headcount)) * num(position.wage), 0);
  if (heads < 1 || !(paidWages > 0) || !(production > 0) || !(hours >= 0.5)) problems.unshift("INCOMPLETE WORKFORCE SCENARIO");
  return problems;
}

function num(value: unknown) {
  const next = typeof value === "number" ? value : Number(value);
  return Number.isFinite(next) ? next : 0;
}

function deploymentFactor(state: DashboardState) {
  if (state.deployment === "traveling") return 1;
  if (state.deployment === "hybrid") return Math.min(1, Math.max(0, num(state.hybridShare)));
  return 0;
}

export type UnionScale = {
  id: string;
  market: string;
  local: string;
  wage: number;
  fringe: number | null;
  effective: string;
  source: string;
  note: string;
};

/** Published roofers-union journeyman scales. Cities without a roofers sheet are omitted on purpose. */
export const UNION_SCALES: UnionScale[] = [
  {
    id: "chicago-local-11",
    market: "Chicago",
    local: "Roofers Local 11",
    wage: 53.75,
    fringe: 33.17,
    effective: "2026-06-01",
    source: "CISCO 2026 Wage and Benefit Update, Roofers & Waterproofers Local 11, June 1–November 30, 2026. Journeyman $53.75, fringes $33.17, package $86.92.",
    note: "Local commercial scale. Foreman premium is not included.",
  },
  {
    id: "denver-local-58",
    market: "Denver",
    local: "Roofers Local 58",
    wage: 33.05,
    fringe: 6.43,
    effective: "2026-01-01",
    source: "Davis-Bacon ROOF0058-001 on Colorado building determination CO20260001 rev. 4: $33.05 plus $6.43 fringe. Denver’s own building line is a 2013 survey at $16.56 with no fringe, so this is the higher current roofers-union scale for Colorado.",
    note: "Colorado union scale, not the stale Denver survey rate.",
  },
  {
    id: "dallas-local-123",
    market: "Dallas",
    local: "Roofers Local 123",
    wage: 29.71,
    fringe: null,
    effective: "2025-04-24",
    source: "United Union of Roofers, Waterproofers & Allied Workers, April 24, 2025: journeyman $29.71 for Houston, San Antonio, and Dallas. Health insurance and pension are named, but no fringe dollars were published.",
    note: "Base wage only. A later maintenance-tech posting at $33.07 was not used.",
  },
];

export function unionScaleForMarket(market: string) {
  return UNION_SCALES.find((scale) => scale.market === market) ?? null;
}

const UNION_ASSUMPTION_IDS = new Set(UNION_SCALES.flatMap((scale) => [`union-${scale.id}`, `profile-${scale.id}`]));

/** Union scales are not part of this version. Saved copies of those ids are dropped. */
export function withoutUnionAssumptions<T extends { id: string }>(items: T[]): T[] {
  return items.filter((item) => !UNION_ASSUMPTION_IDS.has(item.id));
}

export function burdenLinesForFringe(fringe: number | null) {
  return defaultBurdenLines().map((line) => {
    const cleared = { ...line, percent: 0, hourly: 0, excluded: false, label: line.id === "benefits-health" ? "Health and welfare" : line.label };
    if (line.id === "benefits-health" && fringe !== null && fringe > 0) {
      return { ...cleared, basis: "hourly" as const, hourly: fringe, label: "Published fringe package" };
    }
    if (line.id === "other") return { ...cleared, basis: "percent" as const, percent: 0 };
    return cleared;
  });
}

export function applyUnionScale(state: DashboardState, id: string): DashboardState {
  if (id === "baseline") {
    const baseline = defaultState();
    return {
      ...state,
      laborClass: "Open Shop",
      positions: baseline.positions.map((position) => ({ ...position })),
      burdenLines: baseline.burdenLines.map((line) => ({ ...line })),
      burdenTax: 0,
      burdenComp: 0,
      burdenBenefits: 0,
      burdenOther: baseline.burdenOther,
      rateStatus: "assumption",
    };
  }
  const scale = UNION_SCALES.find((item) => item.id === id);
  if (!scale) return state;
  const lines = burdenLinesForFringe(scale.fringe);
  const legacy = legacyBurdenFields(lines);
  return {
    ...state,
    market: scale.market,
    laborClass: "Union",
    positions: state.positions.map((position) => ({ ...position, wage: chargeableWage(scale.wage) })),
    burdenLines: lines,
    ...legacy,
    rateStatus: "published",
  };
}

export function withLaborClass(state: DashboardState, laborClass: string): DashboardState {
  return selectLaborClass(state, laborClass);
}

/** Changes only the selected classification. Wages stay until a rate profile is applied. */
export function selectLaborClass(state: DashboardState, laborClass: string): DashboardState {
  return { ...state, laborClass, positions: state.positions.map((position) => ({ ...position })) };
}

/** Changes only the market. A published scale is not substituted for the current wage. */
export function selectMarket(state: DashboardState, market: string): DashboardState {
  return { ...state, market, positions: state.positions.map((position) => ({ ...position })) };
}

export function rateTransparency(state: DashboardState) {
  const status = assumptionStatus(state);
  return { source: status.detail, classification: state.laborClass, status: status.label, warning: null as string | null, unavailable: null as string | null, apply: null as null };
}

export function withMarket(state: DashboardState, market: string): DashboardState {
  return selectMarket(state, market);
}

export function applyManualUnion(state: DashboardState): DashboardState {
  const entry = state.manualUnion ?? defaultManualUnion();
  if (entry.wage == null || !Number.isFinite(entry.wage) || entry.wage < 0) return state;
  const benefit = entry.benefit == null || !Number.isFinite(entry.benefit) ? 0 : Math.max(0, entry.benefit);
  const lines = burdenLinesForFringe(benefit > 0 ? benefit : null);
  const verified = entry.source.trim().length > 0 && entry.effectiveDate.trim().length > 0;
  return {
    ...state,
    laborClass: entry.laborClass.trim() || "Union",
    market: entry.jurisdiction.trim() || state.market,
    positions: state.positions.map((position) => ({ ...position, wage: chargeableWage(entry.wage as number) })),
    burdenLines: lines,
    ...legacyBurdenFields(lines),
    rateStatus: verified ? "verified" : "custom",
  };
}

export function applyFederalWageBases(lines: BurdenLine[]) {
  return lines.map((line) => {
    if (line.id === "tax-ss") return { ...line, wageBase: SS_WAGE_BASE_2026.amount, wageBaseSource: SS_WAGE_BASE_2026.source };
    if (line.id === "tax-futa") return { ...line, wageBase: FUTA_WAGE_BASE_2026.amount, wageBaseSource: FUTA_WAGE_BASE_2026.source };
    if (line.id === "tax-med") return { ...line, wageBase: null, wageBaseSource: "Medicare has no wage base. IRS Publication 15 (2026)." };
    if (line.id === "tax-suta") return { ...line, wageBaseSource: line.wageBaseSource || "No state unemployment wage base is assumed. Enter the jurisdiction and its published base." };
    return line;
  });
}

export function wagesAreUniform(positions: Position[]) {
  const active = positions.filter((position) => num(position.headcount) > 0);
  if (active.length <= 1) return true;
  const wage = num(active[0].wage);
  return active.every((position) => Math.abs(num(position.wage) - wage) < 0.001);
}

/** Changes headcount only. Wages and crew production stay as entered. */
export function withCrewSize(state: DashboardState, headcount: number): DashboardState {
  if (!Number.isFinite(headcount)) return state;
  const positions = state.positions.map((position) => ({ ...position }));
  if (!positions.length) {
    return { ...state, positions: [{ id: "installers", role: "Installer", headcount, wage: WAGE }], crewProduction: state.crewProduction };
  }
  const current = positions.reduce((sum, position) => sum + num(position.headcount), 0);
  const delta = headcount - current;
  if (delta === 0) return { ...state, positions, crewProduction: state.crewProduction };
  const ordered = [...positions].sort((left, right) => num(right.headcount) - num(left.headcount));
  if (delta > 0) ordered[0].headcount = num(ordered[0].headcount) + delta;
  else {
    let remaining = -delta;
    for (const position of ordered) {
      if (remaining <= 0) break;
      const people = Math.max(0, num(position.headcount));
      const cut = Math.min(people, remaining);
      position.headcount = people - cut;
      remaining -= cut;
    }
    if (remaining > 0) ordered[0].headcount = num(ordered[0].headcount) - remaining;
  }
  return { ...state, positions, crewProduction: state.crewProduction };
}

/** Applies one labor rate to every position. A rate below $45 is refused. */
export function withUniformWage(state: DashboardState, wage: number): DashboardState {
  if (!Number.isFinite(wage) || wage < MIN_LABOR_RATE) return state;
  return { ...state, positions: state.positions.map((position) => ({ ...position, wage })), crewProduction: state.crewProduction };
}

export function travelWagePerHour(state: DashboardState, wage: number, percent: number, hourly: number, regional: number) {
  if (state.travelPay === "none") return 0;
  const base = Math.max(0, wage) * regional;
  if (state.travelPay === "overtime") {
    const premium = base * (num(state.otMultiplier) || 1.5);
    const taxed = state.burdenOnOt ? premium * Math.max(0, percent) : 0;
    const flat = state.burdenOnOt ? Math.max(0, hourly) * regional : 0;
    return premium + taxed + flat;
  }
  return (Math.max(0, wage) * (1 + Math.max(0, percent)) + Math.max(0, hourly)) * regional;
}

export function workweekDays(state: DashboardState) {
  if (state.schedule !== "custom") {
    const named = SCHEDULES.find((item) => item.id === state.schedule);
    if (named?.days) return named.days;
  }
  if (state.daysPerWeek != null && state.daysPerWeek > 0) return state.daysPerWeek;
  return 5;
}

/** Paid hours split into regular and overtime. Daily premium is counted first so it is not paid again as weekly overtime. */
export function overtimeSplit(paidHours: number, days: number, weeklyOtAfter: number, dailyOtAfter: number | null) {
  const paid = Math.max(0, paidHours);
  const dayCount = days > 0 ? days : 0;
  const dailyOt = dailyOtAfter != null && dailyOtAfter > 0 ? Math.min(paid, Math.max(0, paid - dailyOtAfter)) : 0;
  const weeklyExtra = weeklyOtAfter > 0 && dayCount > 0 ? Math.max(0, paid * dayCount - weeklyOtAfter - dailyOt * dayCount) / dayCount : 0;
  const overtime = Math.min(paid, dailyOt + weeklyExtra);
  return { regular: paid - overtime, overtime };
}

export function paidHoursOf(state: DashboardState) {
  const overtime = state.ot === "high" ? num(state.highOtHours) : state.ot === "current" ? num(state.otHours) : 0;
  return num(state.hoursPerDay) + Math.max(0, overtime);
}

export function applySchedule(state: DashboardState, schedule: Schedule): DashboardState {
  if (schedule === "custom") return { ...state, schedule: "custom" };
  const named = SCHEDULES.find((item) => item.id === schedule);
  if (!named || named.days == null || named.paidHours == null) return { ...state, schedule };
  const split = overtimeSplit(named.paidHours, named.days, num(state.weeklyOtAfter), state.dailyOtAfter);
  return {
    ...state,
    schedule,
    daysPerWeek: named.days,
    hoursPerDay: split.regular,
    ot: split.overtime > 0 ? "current" : "base",
    otHours: split.overtime,
    productionBasis: state.productionBasis === "profile" ? "profile" : "held",
  };
}

export function refreshSchedulePay(state: DashboardState): DashboardState {
  return state.schedule === "custom" ? state : applySchedule(state, state.schedule);
}

export function scheduleSummary(state: DashboardState) {
  const label = SCHEDULES.find((item) => item.id === state.schedule)?.label ?? "Custom";
  const days = workweekDays(state);
  const overtime = state.ot === "high" ? num(state.highOtHours) : state.ot === "current" ? num(state.otHours) : 0;
  const regular = num(state.hoursPerDay);
  const hours = (value: number) => (Math.abs(value - Math.round(value)) < 0.05 ? String(Math.round(value)) : value.toFixed(1));
  const production =
    state.productionBasis === "profile"
      ? "Production came from a saved profile."
      : "Production stays at the entered squares.";
  return `${label} · ${hours((regular + overtime) * days)} hours/week · ${hours(regular * days)} regular + ${hours(overtime * days)} overtime. ${production}`;
}

export function selectWorkType(state: DashboardState, workType: string): DashboardState {
  return { ...state, workType };
}

export function withWorkweek(state: DashboardState, days: number): DashboardState {
  const paid = paidHoursOf(state);
  const split = overtimeSplit(paid, days, num(state.weeklyOtAfter), state.dailyOtAfter);
  return {
    ...state,
    schedule: "custom",
    daysPerWeek: days,
    hoursPerDay: split.regular,
    ot: split.overtime > 0 ? "current" : "base",
    otHours: split.overtime,
  };
}

export function emptyTravel(): TravelCompensation {
  return { driverWages: 0, passengerWages: 0, overtimePremium: 0, payrollBurden: 0, driverHours: 0, passengerHours: 0, warnings: [], active: false };
}

function compensableTravel(state: DashboardState, role: "driver" | "passenger") {
  if (state.travelClass === "commute") return false;
  if (role === "passenger" && state.travelClass === "overnight" && state.passengerOutsideNormalHours) return false;
  return true;
}

function splitRoleHours(state: DashboardState, productionHours: number, productionOt: number, enteredHours: number, compensable: boolean) {
  const days = workweekDays(state);
  const entered = Math.max(0, enteredHours);
  const deductible = state.travelClass === "special" ? Math.min(entered, Math.max(0, num(state.normalCommuteHours))) : 0;
  const compensableHours = compensable ? Math.max(0, entered - deductible) : 0;
  let weeklyPremiumPerDay = 0;
  if (num(state.weeklyOtAfter) > 0 && days > 0) {
    const room = Math.max(0, num(state.weeklyOtAfter) - (productionHours + productionOt) * days);
    weeklyPremiumPerDay = Math.max(0, compensableHours * days - room) / days;
  }
  let dailyPremium = 0;
  if (state.dailyOtAfter != null && num(state.dailyOtAfter) > 0) {
    const room = Math.max(0, num(state.dailyOtAfter) - productionHours - productionOt);
    dailyPremium = Math.max(0, compensableHours - room);
  }
  const premium = Math.min(compensableHours, Math.max(weeklyPremiumPerDay, dailyPremium));
  return { straight: compensableHours - premium, premium, unpaid: entered - compensableHours };
}

export function travelCompensation(state: DashboardState, wage: number, burdenPercent: number, hourlyBurden: number, regional: number, productionOt: number): TravelCompensation {
  const drivers = Math.max(0, num(state.driverCount));
  const passengers = Math.max(0, num(state.passengerCount));
  if (drivers <= 0 && passengers <= 0) return emptyTravel();
  const warnings: string[] = [];
  const hours = Math.max(0.5, num(state.hoursPerDay) || 8);
  const multiplier = num(state.otMultiplier) || 1.5;
  const price = (count: number, roleHours: number, percent: number, role: "driver" | "passenger") => {
    const compensable = compensableTravel(state, role);
    const split = splitRoleHours(state, hours, productionOt, roleHours, compensable);
    const share = Math.max(0, num(percent));
    const rate = Math.max(0, wage) * regional * share;
    const wages = rate * (split.straight + split.premium) * count;
    const premiumPay = rate * Math.max(0, multiplier - 1) * split.premium * count;
    const burdenedHours = split.straight + (state.burdenOnOt ? split.premium : 0);
    const burden = Math.max(0, burdenPercent) * (wages + (state.burdenOnOt ? premiumPay : 0)) + count * Math.max(0, hourlyBurden) * regional * burdenedHours;
    if (compensable && count > 0 && roleHours > 0 && share <= 0) {
      warnings.push(`${role === "driver" ? "Driver" : "Passenger"} pay is zero on compensable travel. The entered rate was not changed.`);
    }
    if (compensable && count > 0 && roleHours > 0 && share > 0 && state.minimumWage != null) {
      const effective = Math.max(0, wage) * regional * share;
      if (effective + 0.0001 < state.minimumWage) warnings.push(`${role === "driver" ? "Driver" : "Passenger"} travel pay is ${effective.toFixed(2)} per hour, below the entered minimum wage of ${state.minimumWage.toFixed(2)}. The rate was not changed.`);
    }
    if (role === "driver" && share > 1) warnings.push("Driver pay is above 100% of the regular wage. That percentage is used as entered, and legally required overtime is still calculated separately.");
    return { wages, premium: premiumPay, burden, compensableHours: (split.straight + split.premium) * count };
  };
  if (!(num(state.weeklyOtAfter) > 0) && !(state.dailyOtAfter != null && num(state.dailyOtAfter) > 0)) {
    warnings.push("No weekly or daily overtime threshold is set. Legally required overtime was not applied, and 40 hours was not assumed.");
  }
  if (state.travelClass === "commute") warnings.push("Ordinary commuting is not compensable. Entered pay percentages were not used.");
  if (state.travelClass === "overnight" && state.passengerOutsideNormalHours) warnings.push("Overnight passenger hours outside the normal workday are not compensable. Driver hours are still paid.");
  if (state.minimumWage == null && (drivers > 0 || passengers > 0) && state.travelClass !== "commute") {
    warnings.push("Minimum wage is not entered. Travel rates were not checked and were not changed.");
  }
  if (drivers + passengers > headcountOf(state.positions)) warnings.push("Drivers plus passengers exceed the crew. Their hours are priced separately and were not reduced.");
  if (num(state.paidTravelHours) > 0) warnings.push("The older paid-travel hours are not added on top of driver and passenger hours.");
  const driver = price(drivers, num(state.driverHours), state.driverPayPercent, "driver");
  const passenger = price(passengers, num(state.passengerHours), state.passengerPayPercent, "passenger");
  return {
    driverWages: driver.wages,
    passengerWages: passenger.wages,
    overtimePremium: driver.premium + passenger.premium,
    payrollBurden: driver.burden + passenger.burden,
    driverHours: driver.compensableHours,
    passengerHours: passenger.compensableHours,
    warnings,
    active: true,
  };
}

export function hoursForSchedule(schedule: Schedule) {
  return SCHEDULES.find((item) => item.id === schedule)?.paidHours ?? null;
}

function emptyTravelSplit(): TravelSplit {
  return { driverWages: 0, passengerWages: 0, overtimePremium: 0, payrollBurden: 0, expenses: 0, otherWages: 0, total: 0 };
}

function emptyDayParts(): DayParts {
  return { straightWages: Number.NaN, straightBurden: Number.NaN, overtime: Number.NaN, travel: Number.NaN, equipment: Number.NaN, consumables: Number.NaN, supervision: Number.NaN, overhead: Number.NaN };
}

function blockedResult(state: DashboardState, message: string): DashboardResult {
  const lines = state.burdenLines?.length ? state.burdenLines : defaultBurdenLines();
  return {
    headcount: headcountOf(state.positions),
    blendedWage: blendedWage(state.positions),
    burden: 0,
    burdenDollars: 0,
    burdenedRate: NaN,
    positionRates: [],
    burdenWarnings: burdenWarnings(lines),
    selfPerSq: NaN,
    subPerSq: NaN,
    advantage: NaN,
    cheaper: "tie",
    decision: message,
    crewSquares: NaN,
    straightCrewSquares: NaN,
    subcontractSquares: NaN,
    breakEven: NaN,
    aboveBreakEven: null,
    productionGap: null,
    selfDay: NaN,
    subDay: NaN,
    subContractDay: NaN,
    subRetainedDay: NaN,
    subExcludedDay: NaN,
    statusLabel: statusLabel(state.rateStatus),
    exclusionsApplied: state.includeExclusions,
    blocked: message,
    travel: emptyTravel(),
    laborCostPerHour: NaN,
    laborHoursPerSq: NaN,
    paidHours: NaN,
    productionNote: message,
    subProductionNote: null,
    subQuote: NaN,
    subRetained: NaN,
    subExcluded: NaN,
    subAdjusted: NaN,
    subWarnings: [],
    subCostLines: [],
    parts: [],
    travelIncluded: emptyTravelSplit(),
    travelExcluded: emptyTravelSplit(),
    dayParts: emptyDayParts(),
  };
}

type PricedSubcontract = {
  quoted: number;
  retainedDay: number;
  excludedDay: number;
  retainedPerSq: number;
  excludedPerSq: number;
  retained: number;
  excluded: number;
  adjusted: number;
  warnings: string[];
  lines: PricedSubLine[];
};

function lineDollars(line: SubCostLine, squares: number | null, quoted: number) {
  if (line.id !== "sub-labor" && line.alreadyIncluded) return { perSq: 0, day: 0, note: "Not added. Marked as already included." };
  if (!Number.isFinite(num(line.amount)) || num(line.amount) < 0) return { perSq: 0, day: 0, note: "The amount is blank or negative. It was kept and not applied." };
  if (num(line.amount) === 0) return { perSq: 0, day: 0, note: null };
  if (line.basis === "day") {
    if (!(squares != null && squares > 0)) return { perSq: Number.NaN, day: num(line.amount), note: "Subcontract production is required. In-house production was not used." };
    return { perSq: 0, day: num(line.amount), note: null };
  }
  if (line.basis === "percent") {
    if (line.id === "sub-labor") return { perSq: 0, day: 0, note: "The quoted rate cannot be a percentage of itself. It was not applied." };
    return { perSq: (num(line.amount) / 100) * Math.max(0, quoted), day: 0, note: "Percentage of the quoted subcontract rate only." };
  }
  if (line.basis === "fixed") {
    if (!(num(line.coversSquares) > 0)) return { perSq: 0, day: 0, note: "Fixed amount was not spread. Enter the squares it covers. The amount was kept." };
    return { perSq: num(line.amount) / num(line.coversSquares), day: 0, note: null };
  }
  return { perSq: num(line.amount), day: 0, note: null };
}

function perSquare(day: number, perSq: number, squares: number | null) {
  if (!Number.isFinite(perSq)) return Number.NaN;
  if (!(day > 0)) return perSq;
  if (!(squares != null && squares > 0)) return Number.NaN;
  return perSq + day / squares;
}

function subcontractProductionProblem(state: DashboardState) {
  const value = state.subcontractProduction;
  if (value == null || !Number.isFinite(value)) return "Subcontract production is missing. Day-based subcontract costs were not priced, and in-house production was not used.";
  if (value < 0) return "Subcontract production cannot be negative. The entered value was not changed.";
  if (!(value > 0)) return "Subcontract production must be greater than zero. The entered value was not replaced.";
  return null;
}

function needsSubcontractProduction(state: DashboardState) {
  const lines = state.subLines ?? legacySubLines(state);
  return lines.some((line) => line.basis === "day" && num(line.amount) > 0 && !line.alreadyIncluded && !(line.bucket === "excluded" && !state.includeExclusions));
}

function priceSubcontract(state: DashboardState, squares: number | null): PricedSubcontract {
  const problem = needsSubcontractProduction(state) ? subcontractProductionProblem(state) : null;
  if (!state.subLines) {
    const quoted = num(state.subRate);
    const retainedDay = num(state.subSupervision);
    const excludedPerSq = state.includeExclusions
      ? Math.max(0, num(state.hiddenCost)) + Math.max(0, num(state.subMobilization)) + Math.max(0, num(state.subEquipment)) + Math.max(0, num(state.subOversight)) + Math.max(0, num(state.subContingency))
      : 0;
    const retained = retainedDay > 0 ? (squares != null && squares > 0 ? retainedDay / squares : Number.NaN) : 0;
    const lines = legacySubLines(state).map((line) => {
      const dollars = lineDollars(line, squares, quoted);
      const entered = perSquare(dollars.day, dollars.perSq, squares);
      const applied = line.bucket === "excluded" && !state.includeExclusions ? 0 : line.id === "sub-labor" ? quoted : entered;
      return { id: line.id, label: line.label, bucket: line.bucket, quality: line.quality, basis: line.basis, amount: line.amount, perSq: entered, applied, note: line.bucket === "excluded" && !state.includeExclusions && entered > 0 ? "Not applied." : dollars.note };
    });
    return {
      quoted,
      retainedDay: retainedDay > 0 ? retainedDay : 0,
      excludedDay: 0,
      retainedPerSq: 0,
      excludedPerSq,
      retained,
      excluded: excludedPerSq,
      adjusted: Number.isFinite(retained) ? quoted + retained + excludedPerSq : Number.NaN,
      warnings: problem ? [problem] : [],
      lines,
    };
  }
  const labor = state.subLines.find((line) => line.id === "sub-labor");
  const laborDollars = labor ? lineDollars({ ...labor, alreadyIncluded: false }, squares, 0) : { perSq: num(state.subRate), day: 0, note: null };
  const quoted = perSquare(laborDollars.day, laborDollars.perSq, squares);
  let retainedDay = 0;
  let excludedDay = 0;
  let retainedPerSq = 0;
  let excludedPerSq = 0;
  const warnings: string[] = problem ? [problem] : [];
  const seen = new Set<string>();
  const lines = state.subLines.map((line) => {
    const dollars = line.id === "sub-labor" ? laborDollars : lineDollars(line, squares, Number.isFinite(quoted) ? quoted : 0);
    const entered = perSquare(dollars.day, dollars.perSq, squares);
    let applied = 0;
    if (line.id === "sub-labor") applied = quoted;
    else if (line.bucket === "excluded" && !state.includeExclusions) applied = 0;
    else if (line.bucket === "quoted") {
      applied = 0;
      if (!line.alreadyIncluded && Number.isFinite(entered) && entered > 0) warnings.push(`${line.label} is not inside the quoted rate, so it was not added. Mark it as a retained or excluded cost if the contractor still pays it.`);
    } else if (!Number.isFinite(entered)) applied = Number.NaN;
    else {
      applied = entered;
      if (line.bucket === "excluded" && state.includeExclusions) {
        excludedDay += dollars.day;
        excludedPerSq += dollars.perSq;
      } else if (line.bucket === "retained") {
        retainedDay += dollars.day;
        retainedPerSq += dollars.perSq;
      }
    }
    if (applied > 0 && line.quality === "allowance") warnings.push(`${line.label} is an estimated allowance, not a known cost.`);
    if (applied > 0 && seen.has(line.label)) warnings.push(`${line.label} is entered more than once. Only leave one line applied.`);
    if (applied > 0) seen.add(line.label);
    return { id: line.id, label: line.label, bucket: line.bucket, quality: line.quality, basis: line.basis, amount: line.amount, perSq: entered, applied, note: line.bucket === "excluded" && !state.includeExclusions && entered > 0 ? "Not applied." : dollars.note };
  });
  const retained = perSquare(retainedDay, retainedPerSq, squares);
  const excluded = perSquare(excludedDay, excludedPerSq, squares);
  const adjusted = Number.isFinite(quoted) && Number.isFinite(retained) && Number.isFinite(excluded) ? quoted + retained + excluded : Number.NaN;
  return { quoted, retainedDay, excludedDay, retainedPerSq, excludedPerSq, retained, excluded, adjusted, warnings, lines };
}

export function editSubAmount(
  state: DashboardState,
  id: string,
  basis: SubCostBasis,
  legacyKey: "subRate" | "subSupervision" | "hiddenCost" | "subMobilization" | "subEquipment" | "subOversight" | "subContingency",
  amount: number,
): DashboardState {
  const line = state.subLines?.find((item) => item.id === id);
  if (line && line.basis !== basis) return updateSubLine(state, id, { amount });
  return updateSubLine(state, id, { amount, basis });
}

export function updateSubLine(state: DashboardState, id: string, partial: Partial<SubCostLine>): DashboardState {
  const lines = (state.subLines ?? legacySubLines(state)).map((line) => (line.id === id ? { ...line, ...partial, id: line.id } : line));
  const labor = lines.find((line) => line.id === "sub-labor");
  const supervision = lines.find((line) => line.id === "sub-supervision");
  const amountOf = (lineId: string) => lines.find((line) => line.id === lineId);
  const sq = (lineId: string, fallback: number) => {
    const line = amountOf(lineId);
    return line?.basis === "sq" ? num(line.amount) : fallback;
  };
  return {
    ...state,
    subLines: lines,
    subRate: labor?.basis === "sq" ? num(labor.amount) : state.subRate,
    subSupervision: supervision?.basis === "day" ? num(supervision.amount) : state.subSupervision,
    subMobilization: sq("sub-mobilization", state.subMobilization),
    subEquipment: sq("sub-equipment", state.subEquipment),
    subOversight: sq("sub-admin", state.subOversight),
    hiddenCost: sq("sub-scope", state.hiddenCost),
    subContingency: sq("sub-contingency", state.subContingency),
  };
}

export function buildDashboard(state: DashboardState): DashboardResult {
  const problems = scenarioProblems(state);
  if (problems.length) return blockedResult(state, problems.join(" "));
  const counted = headcountOf(state.positions);
  const pricedPositions = state.positions.map((position) => ({ ...position, wage: chargeableWage(position.wage) }));
  const wage = blendedWage(pricedPositions);
  const lines = state.burdenLines?.length ? state.burdenLines : defaultBurdenLines();
  const regional = 1;
  const percent = 0;
  const hourly = 0;
  const burdenDollars = 0;
  const burden = 0;
  const burdenedHourly = wage;
  const positionRates = pricedPositions.map((position) => ({
    id: position.id,
    role: position.role,
    headcount: Math.max(0, num(position.headcount)),
    wage: num(position.wage),
    burdenDollars: 0,
    burdenPercent: 0,
    burdenedRate: num(position.wage),
  }));
  const perMan = num(state.crewProduction) / counted;
  const model: ModelInputs = {
    burdenedRate: wage * (1 + percent),
    hoursPerDay: num(state.hoursPerDay),
    production: perMan,
    conservativeProd: perMan,
    aggressiveProd: perMan,
    otherOverhead: 0,
    subLow: num(state.subRate),
    subHigh: num(state.subRate),
    hiddenCost: num(state.hiddenCost),
    crewBaseWage: wage,
    crewBurden: percent,
    otHours: Math.max(0, num(state.otHours)),
    otMultiplier: num(state.otMultiplier) || 1.5,
    highOtHours: Math.max(0, num(state.highOtHours)),
    burdenOnOt: false,
    regional,
    supervisorDay: 0,
    crewSize: Math.max(counted, 1),
  };
  const pay = evaluate(model, state.ot, "base", "quote", false);
  const enteredSquares = num(state.crewProduction);
  let crewSquares = enteredSquares;
  let straightCrewSquares = enteredSquares;
  let productionNote: string | null = "Production stays at the entered squares. Overtime does not change it.";
  if (state.productiveHours != null) {
    if (!(num(state.productiveHours) > 0) || !(pay.paidHours > 0)) {
      crewSquares = Number.NaN;
      straightCrewSquares = Number.NaN;
      productionNote = "Productive hours must be greater than zero. Cost per square was not calculated, and the entered value was not replaced.";
    } else {
      const scale = num(state.productiveHours) / pay.paidHours;
      crewSquares = enteredSquares * scale;
      straightCrewSquares = enteredSquares * scale;
      if (scale > 1) productionNote = "Productive hours exceed paid hours. The crew-day cost was not increased.";
      else productionNote = "Productive hours are separate from paid hours. Squares follow that entry, not the overtime hours.";
    }
  }
  const hourlyHours = pay.regularHours + (state.burdenOnOt ? pay.otHours : 0);
  const hourlyCrew = Math.max(0, hourly) * hourlyHours * counted * regional;
  const laborCrew = pay.manDay * counted + hourlyCrew;
  const directCrew = (wage * regional * pay.regularHours + pay.otWage) * counted;
  const burdenCrew = laborCrew - directCrew;
  const factor = deploymentFactor(state);
  const travelExpenses =
    Math.max(0, num(state.lodging)) * counted +
    Math.max(0, num(state.perDiem)) * counted +
    Math.max(0, num(state.mileage)) +
    Math.max(0, num(state.vehicles)) +
    Math.max(0, num(state.mobilization));
  const compensation = travelCompensation(state, wage, percent, hourly, regional, pay.otHours);
  const legacyTravelWages = compensation.active ? 0 : Math.max(0, num(state.paidTravelHours)) * counted * travelWagePerHour(state, wage, percent, hourly, regional);
  const travelWages = legacyTravelWages + compensation.driverWages + compensation.passengerWages + compensation.overtimePremium + compensation.payrollBurden;
  const travelGross = travelExpenses + travelWages;
  const travelIncluded = scaleTravel(compensation, travelExpenses, legacyTravelWages, factor);
  const travelExcluded = scaleTravel(compensation, travelExpenses, legacyTravelWages, Math.max(0, 1 - factor));
  const travelCrew = factor * travelGross;
  const equipCrew = num(state.equipRental) + num(state.equipOwnership) + num(state.equipFuel) + num(state.equipMaintenance);
  const selfSuperCrew = Math.max(0, num(state.selfSupervision));
  const subSquares = state.subcontractProduction != null && state.subcontractProduction > 0 ? state.subcontractProduction : null;
  const priced = priceSubcontract(state, subSquares);
  const subProductionNote = priced.warnings.find((warning) => warning.includes("Subcontract production")) ?? null;
  const overhead = num(state.otherOverhead);
  const consumables = num(state.consumables);
  const daily = laborCrew + travelCrew + equipCrew + selfSuperCrew;
  const selfPerSq = daily / crewSquares + consumables + overhead;
  const subReady = Number.isFinite(priced.adjusted);
  const subPerSq = subReady ? priced.adjusted : Number.NaN;
  const advantage = subReady ? subPerSq - selfPerSq : Number.NaN;
  const cheaper: DashboardResult["cheaper"] = !Number.isFinite(advantage) || Math.abs(advantage) < 0.005 ? "tie" : advantage > 0 ? "self" : "sub";
  const decision = !subReady
    ? (subProductionNote ?? "Subcontract cost is not calculated.")
    : cheaper === "tie"
      ? "In-house workforce and subcontracting cost the same per square."
      : cheaper === "self"
        ? `In-house workforce is ${moneyPlain(advantage)}/SQ less expensive.`
        : `Subcontracting is ${moneyPlain(Math.abs(advantage))}/SQ less expensive.`;
  const paidCrewHours = pay.paidHours * counted;
  const laborCostPerHour = paidCrewHours > 0 ? laborCrew / paidCrewHours : Number.NaN;
  const laborHoursPerSq = crewSquares > 0 ? paidCrewHours / crewSquares : Number.NaN;
  const perSqFloor = consumables + overhead;
  const denom = subReady ? subPerSq - perSqFloor : Number.NaN;
  let breakEven = Number.NaN;
  if (subReady && daily <= 0 && denom > 0) breakEven = 0;
  else if (subReady && denom > 0.0001 && daily > 0) breakEven = daily / denom;
  const aboveBreakEven = Number.isFinite(breakEven) ? crewSquares > breakEven + 0.01 : null;
  const excludedListed = priced.excluded;
  const per = (crew: number) => crew / crewSquares;
  const subPart = (value: number) => (subReady && Number.isFinite(value) ? value : null);
  const straightWages = wage * regional * pay.regularHours * counted;
  const overtime = (pay.otWage + pay.otBurden) * counted + (state.burdenOnOt ? Math.max(0, hourly) * pay.otHours * counted * regional : 0);
  const dayParts: DayParts = {
    straightWages,
    straightBurden: laborCrew - straightWages - overtime,
    overtime,
    travel: travelCrew,
    equipment: equipCrew,
    consumables,
    supervision: selfSuperCrew,
    overhead,
  };

  return {
    headcount: counted,
    blendedWage: wage,
    burden,
    burdenDollars,
    burdenedRate: burdenedHourly,
    positionRates,
    burdenWarnings: [
      ...burdenWarnings(lines),
      ...(lines.some((line) => line.group === "tax" && line.id !== "tax-med" && line.wageBase != null && !line.excluded && line.basis === "percent" && num(line.percent) > 0) && !(num(state.annualHours) > 0)
        ? ["Annual hours must be greater than zero before a wage base can limit a tax. Those capped taxes are not applied."]
        : []),
    ],
    selfPerSq,
    subPerSq,
    advantage,
    cheaper,
    decision,
    crewSquares,
    straightCrewSquares,
    subcontractSquares: subSquares ?? Number.NaN,
    breakEven,
    aboveBreakEven,
    productionGap: Number.isFinite(breakEven) ? crewSquares - breakEven : null,
    selfDay: selfPerSq * crewSquares,
    subContractDay: subReady && subSquares != null ? priced.quoted * subSquares : Number.NaN,
    subRetainedDay: subReady && subSquares != null ? priced.retained * subSquares : Number.NaN,
    subExcludedDay: subReady && subSquares != null ? priced.excluded * subSquares : Number.NaN,
    subDay: subReady && subSquares != null ? priced.adjusted * subSquares : Number.NaN,
    statusLabel: statusLabel(state.rateStatus),
    exclusionsApplied: state.includeExclusions,
    blocked: null,
    travel: compensation,
    laborCostPerHour,
    laborHoursPerSq,
    paidHours: pay.paidHours,
    productionNote,
    subProductionNote,
    subQuote: priced.quoted,
    subRetained: priced.retained,
    subExcluded: priced.excluded,
    subAdjusted: priced.adjusted,
    subWarnings: priced.warnings,
    subCostLines: priced.lines,
    travelIncluded,
    travelExcluded,
    dayParts,
    parts: [
      { label: "Labor cost", self: per(directCrew), sub: null },
      { label: "Payroll burden", self: per(burdenCrew), sub: null },
      { label: "Travel", self: per(travelCrew), sub: null },
      { label: "Equipment", self: per(equipCrew) + consumables, sub: null },
      { label: priced.lines.some((line) => line.id !== "sub-supervision" && line.bucket === "retained" && line.applied > 0) ? "Retained costs" : "Supervision", self: per(selfSuperCrew), sub: subPart(priced.retained) },
      { label: "Subcontract labor", self: null, sub: subPart(priced.quoted) },
      { label: state.includeExclusions ? "Excluded costs" : "Excluded costs · Not Applied", self: null, sub: state.includeExclusions ? subPart(excludedListed) : 0 },
      { label: "Other overhead", self: overhead, sub: null },
    ],
  };
}

function scaleTravel(compensation: TravelCompensation, expenses: number, otherWages: number, factor: number): TravelSplit {
  const share = Math.min(1, Math.max(0, factor));
  const driverWages = compensation.driverWages * share;
  const passengerWages = compensation.passengerWages * share;
  const overtimePremium = compensation.overtimePremium * share;
  const payrollBurden = compensation.payrollBurden * share;
  const expenseShare = Math.max(0, expenses) * share;
  const other = Math.max(0, otherWages) * share;
  return {
    driverWages,
    passengerWages,
    overtimePremium,
    payrollBurden,
    expenses: expenseShare,
    otherWages: other,
    total: driverWages + passengerWages + overtimePremium + payrollBurden + expenseShare + other,
  };
}

function moneyPlain(value: number) {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2, minimumFractionDigits: 2 });
}

/** Costs already inside the comparison. Empty when the quote and labor rate are the whole price. */
export function includedCostLabels(state: DashboardState): string[] {
  const labels: string[] = [];
  if (num(state.otherOverhead) > 0.0001) labels.push(`In-house overhead ${moneyPlain(state.otherOverhead)}/SQ`);
  if (num(state.selfSupervision) > 0.0001) labels.push(`Company supervision ${moneyPlain(state.selfSupervision)}/day`);
  if (num(state.consumables) > 0.0001) labels.push(`Consumables ${moneyPlain(state.consumables)}/SQ`);
  const equipment = num(state.equipRental) + num(state.equipOwnership) + num(state.equipFuel) + num(state.equipMaintenance);
  if (equipment > 0.0001) labels.push(`Equipment ${moneyPlain(equipment)}/day`);
  if (num(state.subSupervision) > 0.0001) labels.push(`Subcontract supervision ${moneyPlain(state.subSupervision)}/day`);
  return labels;
}

/**
 * Old saves have no record of who entered overhead or supervision.
 * A retired default without that record is kept and named. A marked entry, or any other amount, is left alone.
 */
export function unconfirmedRetiredCosts(state: DashboardState) {
  return {
    overhead: state.overheadEntry !== "entered" && Math.abs(num(state.otherOverhead) - RETIRED_OVERHEAD_PER_SQ) < 0.001,
    supervision: state.subSupervisionEntry !== "entered" && Math.abs(num(state.subSupervision) - RETIRED_SUB_SUPERVISION_PER_DAY) < 0.001,
  };
}

/** Keep the dollars and record that a person chose to keep them. */
export function keepRetiredCosts(state: DashboardState): DashboardState {
  const retired = unconfirmedRetiredCosts(state);
  return {
    ...state,
    overheadEntry: retired.overhead ? "entered" : state.overheadEntry,
    subSupervisionEntry: retired.supervision ? "entered" : state.subSupervisionEntry,
  };
}

/** Remove only unconfirmed retired defaults. Every other amount stays. */
export function removeRetiredDefaults(state: DashboardState): DashboardState {
  const retired = unconfirmedRetiredCosts(state);
  let next = state;
  if (retired.overhead) next = { ...next, otherOverhead: 0 };
  if (retired.supervision) next = editSubAmount(next, "sub-supervision", "day", "subSupervision", 0);
  return next;
}

export type ProjectOverrides = {
  crewProduction?: number;
  paidHours?: number;
  crewSize?: number;
  wage?: number;
  subRate?: number;
};

export type ProjectCostLine = {
  id: string;
  label: string;
  total: number;
  perSq: number;
  note: string | null;
};

export type ProjectSide = {
  total: number;
  perSq: number;
  productionDays: number;
  scheduleDays: number;
  workweeks: number;
  paidLaborHours: number;
  productiveLaborHours: number;
  crewHours: number;
  lines: ProjectCostLine[];
};

export type ProjectModel = {
  quantity: number;
  blocked: string | null;
  inHouse: ProjectSide;
  subcontract: ProjectSide;
  /** Subcontract total minus in-house total. Positive means self-performing costs less. */
  difference: number;
  lower: "self" | "sub" | "tie" | null;
  /** Subcontract production days minus in-house production days. Positive means in-house finishes sooner. */
  durationGap: number;
  shorter: "self" | "sub" | "tie" | null;
  inHouseProduction: number;
  subcontractProduction: number;
  retained: number;
  fixedOnce: number;
  warnings: string[];
};

/** Project adjustments do not change subcontract production, and they do not write the rate library. */
export function applyProjectOverrides(state: DashboardState, overrides: ProjectOverrides): DashboardState {
  let next = state;
  if (overrides.crewSize != null && Number.isFinite(overrides.crewSize)) next = withCrewSize(next, overrides.crewSize);
  if (overrides.wage != null && Number.isFinite(overrides.wage)) next = withUniformWage(next, overrides.wage);
  if (overrides.paidHours != null && Number.isFinite(overrides.paidHours)) next = withPaidHours(next, overrides.paidHours);
  if (overrides.crewProduction != null && Number.isFinite(overrides.crewProduction)) {
    next = { ...next, crewProduction: overrides.crewProduction, productiveHours: null, productionBasis: "held" };
  }
  if (overrides.subRate != null && Number.isFinite(overrides.subRate)) next = editSubAmount(next, "sub-labor", "sq", "subRate", overrides.subRate);
  return next;
}

function scheduleDaysOf(days: number) {
  if (!Number.isFinite(days)) return Number.NaN;
  const nearest = Math.round(days);
  if (Math.abs(days - nearest) < 1e-6) return nearest;
  return Math.ceil(days - 1e-9);
}

function emptySide(): ProjectSide {
  return {
    total: Number.NaN,
    perSq: Number.NaN,
    productionDays: Number.NaN,
    scheduleDays: Number.NaN,
    workweeks: Number.NaN,
    paidLaborHours: Number.NaN,
    productiveLaborHours: Number.NaN,
    crewHours: Number.NaN,
    lines: [],
  };
}

function blockedProject(quantity: number, message: string): ProjectModel {
  return {
    quantity,
    blocked: message,
    inHouse: emptySide(),
    subcontract: emptySide(),
    difference: Number.NaN,
    lower: null,
    durationGap: Number.NaN,
    shorter: null,
    inHouseProduction: Number.NaN,
    subcontractProduction: Number.NaN,
    retained: Number.NaN,
    fixedOnce: 0,
    warnings: [],
  };
}

function projectGroup(line: SubCostLine) {
  if (line.id === "sub-labor") return "labor";
  if (line.id === "sub-supervision") return "supervision";
  if (line.id === "sub-equipment") return "equipment";
  if (line.bucket === "excluded") return "exclusions";
  return "other";
}

/**
 * Prices one project quantity from the dashboard engine.
 * Duration stays fractional. Scheduling days are rounded only for display.
 * Fixed subcontract amounts are added once. Day-based subcontract costs use subcontract production.
 */
export function modelProject(state: DashboardState, quantity: number): ProjectModel {
  if (!Number.isFinite(quantity) || !(quantity > 0)) {
    return blockedProject(quantity, "Project quantity must be greater than zero. The entered value was not replaced.");
  }
  const result = buildDashboard(state);
  if (result.blocked || !(result.crewSquares > 0) || !Number.isFinite(result.selfPerSq)) {
    return blockedProject(quantity, result.blocked ?? "In-house cost was not calculated. The entered values were not replaced.");
  }
  const daysPerWeek = workweekDays(state);
  const inHouseDays = quantity / result.crewSquares;
  const scaleDay = (amount: number) => amount * inHouseDays;
  const inHouseLines: ProjectCostLine[] = [
    { id: "wages", label: "Direct wages", total: scaleDay(result.dayParts.straightWages), perSq: 0, note: null },
    { id: "burden", label: "Payroll burden", total: scaleDay(result.dayParts.straightBurden), perSq: 0, note: null },
    { id: "overtime", label: "Overtime", total: scaleDay(result.dayParts.overtime), perSq: 0, note: null },
    { id: "travel", label: "Travel", total: scaleDay(result.dayParts.travel), perSq: 0, note: null },
    { id: "equipment", label: "Equipment", total: scaleDay(result.dayParts.equipment) + result.dayParts.consumables * quantity, perSq: 0, note: null },
    { id: "supervision", label: "Supervision", total: scaleDay(result.dayParts.supervision), perSq: 0, note: null },
    { id: "other", label: "Other costs", total: result.dayParts.overhead * quantity, perSq: 0, note: null },
  ].map((line) => ({ ...line, perSq: line.total / quantity }));
  const inHouseTotal = inHouseLines.reduce((sum, line) => sum + line.total, 0);
  const paidHours = result.paidHours;
  const productivePerWorker = state.productiveHours != null && state.productiveHours > 0 ? state.productiveHours : paidHours;
  const inHouse: ProjectSide = {
    total: inHouseTotal,
    perSq: inHouseTotal / quantity,
    productionDays: inHouseDays,
    scheduleDays: scheduleDaysOf(inHouseDays),
    workweeks: daysPerWeek > 0 ? inHouseDays / daysPerWeek : Number.NaN,
    paidLaborHours: paidHours * result.headcount * inHouseDays,
    productiveLaborHours: productivePerWorker * result.headcount * inHouseDays,
    crewHours: paidHours * inHouseDays,
    lines: inHouseLines,
  };

  const lines = state.subLines ?? legacySubLines(state);
  const subProduction = state.subcontractProduction != null && state.subcontractProduction > 0 ? state.subcontractProduction : null;
  const subDays = subProduction != null ? quantity / subProduction : null;
  const warnings: string[] = [];
  const laborLine = lines.find((line) => line.id === "sub-labor");
  let laborTotal = 0;
  let laborProblem: string | null = null;
  if (laborLine) {
    const priced = priceProjectLine(laborLine, quantity, subDays, 0, state.includeExclusions);
    laborTotal = priced.total;
    laborProblem = priced.problem;
  }
  const pricedLines = lines.map((line) => {
    const priced = line.id === "sub-labor" ? { total: laborTotal, problem: laborProblem, once: laborLine?.basis === "fixed" } : priceProjectLine(line, quantity, subDays, laborTotal, state.includeExclusions);
    return { line, ...priced };
  });
  const problem = pricedLines.find((line) => line.problem)?.problem ?? null;
  if (problem) warnings.push(problem);
  const subReady = pricedLines.every((line) => Number.isFinite(line.total));
  const buckets = [
    { id: "labor", label: "Contract labor" },
    { id: "supervision", label: "Retained supervision" },
    { id: "equipment", label: "Equipment" },
    { id: "exclusions", label: "Exclusions" },
    { id: "other", label: "Other costs" },
  ];
  const subLines = buckets.map((bucket) => {
    const members = pricedLines.filter((line) => projectGroup(line.line) === bucket.id);
    const total = members.reduce((sum, line) => sum + (Number.isFinite(line.total) ? line.total : 0), 0);
    const notApplied = members.some((line) => line.line.bucket === "excluded" && !state.includeExclusions && num(line.line.amount) > 0);
    const once = members.some((line) => line.once && line.total > 0);
    const note = notApplied ? "Not applied." : once ? "Charged once. Not multiplied by the quantity." : null;
    return { id: bucket.id, label: bucket.label, total: subReady ? total : Number.NaN, perSq: subReady ? total / quantity : Number.NaN, note };
  });
  const subTotal = subReady ? subLines.reduce((sum, line) => sum + line.total, 0) : Number.NaN;
  const fixedOnce = pricedLines.reduce((sum, line) => sum + (line.once && Number.isFinite(line.total) ? line.total : 0), 0);
  if (fixedOnce > 0) warnings.push("A fixed subcontract cost is charged once on this project. It is not doubled when the quantity changes.");
  const subcontract: ProjectSide = {
    total: subTotal,
    perSq: subReady ? subTotal / quantity : Number.NaN,
    productionDays: subDays ?? Number.NaN,
    scheduleDays: subDays != null ? scheduleDaysOf(subDays) : Number.NaN,
    workweeks: subDays != null && daysPerWeek > 0 ? subDays / daysPerWeek : Number.NaN,
    paidLaborHours: Number.NaN,
    productiveLaborHours: Number.NaN,
    crewHours: Number.NaN,
    lines: subLines,
  };
  const retained = subReady ? subLines.filter((line) => line.id === "supervision" || line.id === "equipment" || line.id === "other").reduce((sum, line) => sum + line.total, 0) : Number.NaN;
  const comparable = subReady && Number.isFinite(inHouse.total);
  const difference = comparable ? subTotal - inHouse.total : Number.NaN;
  const lower: ProjectModel["lower"] = !comparable ? null : Math.abs(difference) < 0.005 ? "tie" : difference > 0 ? "self" : "sub";
  const durationReady = Number.isFinite(inHouse.productionDays) && Number.isFinite(subcontract.productionDays);
  const durationGap = durationReady ? subcontract.productionDays - inHouse.productionDays : Number.NaN;
  const shorter: ProjectModel["shorter"] = !durationReady ? null : Math.abs(durationGap) < 0.001 ? "tie" : durationGap > 0 ? "self" : "sub";
  return {
    quantity,
    blocked: null,
    inHouse,
    subcontract,
    difference,
    lower,
    durationGap,
    shorter,
    inHouseProduction: result.crewSquares,
    subcontractProduction: subProduction ?? Number.NaN,
    retained,
    fixedOnce,
    warnings,
  };
}

function priceProjectLine(line: SubCostLine, quantity: number, subDays: number | null, laborTotal: number, includeExclusions: boolean) {
  if (line.id !== "sub-labor" && line.alreadyIncluded) return { total: 0, problem: null as string | null, once: false };
  if (!(num(line.amount) > 0)) return { total: 0, problem: null, once: false };
  if (num(line.amount) < 0) return { total: Number.NaN, problem: "A subcontract cost is negative. It was not changed to zero.", once: false };
  if (line.bucket === "excluded" && !includeExclusions) return { total: 0, problem: null, once: false };
  if (line.bucket === "quoted" && line.id !== "sub-labor") return { total: 0, problem: null, once: false };
  if (line.basis === "sq") return { total: num(line.amount) * quantity, problem: null, once: false };
  if (line.basis === "percent") {
    if (line.id === "sub-labor") return { total: 0, problem: "The quoted rate cannot be a percentage of itself. It was not applied.", once: false };
    return { total: (num(line.amount) / 100) * laborTotal, problem: null, once: false };
  }
  if (line.basis === "day") {
    if (!(subDays != null && Number.isFinite(subDays))) return { total: Number.NaN, problem: "Subcontract production is required. In-house production was not used.", once: false };
    return { total: num(line.amount) * subDays, problem: null, once: false };
  }
  return { total: num(line.amount), problem: null, once: true };
}

export type Strategy = "self" | "sub";

export type SavedScenario = {
  id: string;
  name: string;
  savedAt: string;
  state: DashboardState;
  strategy?: Strategy;
  profileId?: string | null;
  profileName?: string;
  profileEdited?: boolean;
};

export function referenceScenarios(): SavedScenario[] {
  const local = defaultState();
  const travel = defaultState();
  travel.deployment = "traveling";
  const sub = defaultState();
  return [
    { id: "ref-local", name: "Local in-house workforce", savedAt: "baseline", strategy: "self", state: local },
    { id: "ref-travel", name: "Traveling in-house workforce", savedAt: "baseline", strategy: "self", state: travel },
    { id: "ref-sub", name: "Subcontractor", savedAt: "baseline", strategy: "sub", state: sub },
  ];
}

export type ComparedScenario = SavedScenario & {
  result: DashboardResult;
  unitCost: number;
  dayCost: number;
  delta: number;
  lowest: boolean;
};

export function compareScenarios(rows: SavedScenario[]): ComparedScenario[] {
  const picked = rows.slice(0, 3).map((row) => {
    const state = normalizeState(structuredClone(row.state));
    const strategy: Strategy = row.strategy === "sub" ? "sub" : "self";
    const result = buildDashboard(state);
    const unitCost = strategy === "sub" ? result.subPerSq : result.selfPerSq;
    const dayCost = strategy === "sub" ? result.subDay : result.selfDay;
    return { ...row, state, strategy, result, unitCost, dayCost, delta: Number.NaN, lowest: false };
  });
  const finite = picked.map((row) => row.unitCost).filter((cost) => Number.isFinite(cost));
  const lowest = finite.length ? Math.min(...finite) : Number.NaN;
  return picked.map((row) => ({
    ...row,
    delta: Number.isFinite(row.unitCost) && Number.isFinite(lowest) ? row.unitCost - lowest : Number.NaN,
    lowest: Number.isFinite(row.unitCost) && row.unitCost === lowest,
  }));
}

export type CostSlice = { key: string; label: string; perSq: number };

export function strategySlices(result: DashboardResult, strategy: Strategy): CostSlice[] {
  if (!Number.isFinite(strategy === "sub" ? result.subPerSq : result.selfPerSq)) return [];
  const part = (label: string) => result.parts.find((item) => item.label === label || item.label.startsWith(label));
  const side = strategy === "sub" ? "sub" : "self";
  const supervision = result.parts.find((item) => item.label === "Supervision" || item.label === "Retained costs");
  const excluded = result.parts.find((item) => item.label.startsWith("Excluded"));
  if (strategy === "sub") {
    return [
      { key: "labor", label: "Direct labor", perSq: 0 },
      { key: "burden", label: "Payroll burden", perSq: 0 },
      { key: "travel", label: "Travel and deployment", perSq: 0 },
      { key: "equipment", label: "Equipment", perSq: 0 },
      { key: "supervision", label: "Supervision", perSq: supervision?.sub ?? 0 },
      { key: "subcontract", label: "Subcontract costs", perSq: (part("Subcontract labor")?.sub ?? 0) + (excluded?.sub ?? 0) },
      { key: "other", label: "Other costs", perSq: 0 },
    ];
  }
  return [
    { key: "labor", label: "Direct labor", perSq: part("Labor cost")?.[side] ?? 0 },
    { key: "burden", label: "Payroll burden", perSq: part("Payroll burden")?.[side] ?? 0 },
    { key: "travel", label: "Travel and deployment", perSq: part("Travel")?.[side] ?? 0 },
    { key: "equipment", label: "Equipment", perSq: part("Equipment")?.[side] ?? 0 },
    { key: "supervision", label: "Supervision", perSq: supervision?.[side] ?? 0 },
    { key: "subcontract", label: "Subcontract costs", perSq: 0 },
    { key: "other", label: "Other costs", perSq: part("Other overhead")?.[side] ?? 0 },
  ];
}

export type CostGap = {
  summary: string;
  lines: string[];
  total: number;
  reconciled: boolean;
};

export function explainCostGap(
  base: { name: string; strategy?: Strategy; result: DashboardResult; unitCost: number },
  other: { name: string; strategy?: Strategy; result: DashboardResult; unitCost: number },
): CostGap {
  const baseStrategy: Strategy = base.strategy === "sub" ? "sub" : "self";
  const otherStrategy: Strategy = other.strategy === "sub" ? "sub" : "self";
  if (!Number.isFinite(base.unitCost) || !Number.isFinite(other.unitCost)) {
    return { summary: "The cost difference is not calculated until both scenarios are valid.", lines: [], total: Number.NaN, reconciled: false };
  }
  const left = strategySlices(base.result, baseStrategy);
  const right = strategySlices(other.result, otherStrategy);
  const lines: string[] = [];
  let accounted = 0;
  for (let index = 0; index < left.length; index += 1) {
    const total = right[index].perSq - left[index].perSq;
    accounted += total;
    if (Math.abs(total) < 0.005) continue;
    const sameCrew = baseStrategy === "self" && otherStrategy === "self";
    const squaresDiffer = Math.abs(base.result.crewSquares - other.result.crewSquares) > 0.001;
    let productivity = 0;
    if (sameCrew && squaresDiffer && base.result.crewSquares > 0 && other.result.crewSquares > 0 && Math.abs(left[index].perSq) > 0.001) {
      const daily = left[index].perSq * base.result.crewSquares;
      productivity = daily / other.result.crewSquares - daily / base.result.crewSquares;
    }
    const rate = total - productivity;
    if (Math.abs(productivity) >= 0.005 && Math.abs(rate) < 0.005) {
      lines.push(`${right[index].label} changes by ${moneyPlain(total)}/SQ because production is ${other.result.crewSquares.toFixed(2)} SQ/day instead of ${base.result.crewSquares.toFixed(2)} SQ/day. This is not a wage-rate change.`);
    } else if (Math.abs(productivity) >= 0.005) {
      lines.push(`${right[index].label} differs by ${moneyPlain(total)}/SQ. ${moneyPlain(productivity)}/SQ comes from production of ${base.result.crewSquares.toFixed(2)} versus ${other.result.crewSquares.toFixed(2)} SQ/day, not from a wage-rate change. ${moneyPlain(rate)}/SQ is a different daily cost.`);
    } else if (total > 0) {
      const verb = /s$/.test(right[index].label) && !/ss$/.test(right[index].label) ? "add" : "adds";
      lines.push(`${right[index].label} ${verb} ${moneyPlain(total)}/SQ to ${other.name}.`);
    } else {
      const verb = /s$/.test(right[index].label) && !/ss$/.test(right[index].label) ? "are" : "is";
      lines.push(`${right[index].label} ${verb} ${moneyPlain(Math.abs(total))}/SQ lower on ${other.name}.`);
    }
  }
  const gap = other.unitCost - base.unitCost;
  const cheaper = gap > 0.005 ? base.name : gap < -0.005 ? other.name : "";
  const summary = cheaper
    ? `${cheaper} is ${moneyPlain(Math.abs(gap))}/SQ less expensive under the current assumptions.`
    : `${base.name} and ${other.name} cost the same per square under the current assumptions.`;
  return { summary, lines, total: gap, reconciled: Math.abs(accounted - gap) < 0.05 };
}

export type CrewSizeId = "current" | "smaller" | "larger";

export type ProductionAssumptionStatus = "Verified historical" | "User-entered" | "Illustrative" | "Missing";

export type CrewConstraints = {
  minCrew: number;
  maxCrew: number;
  minForemen: number;
  required: { id: string; role: string; minHeadcount: number }[];
};

export type CrewSizeCard = {
  id: CrewSizeId;
  title: string;
  composition: string;
  positions: Position[];
  headcount: number;
  production: number | null;
  /** Squares per person. Not a measured productivity gain. */
  perWorker: number | null;
  productivityNote: string | null;
  assumptionStatus: ProductionAssumptionStatus;
  feasible: boolean;
  /** False when the cost must not be treated as a better crew. */
  ranked: boolean;
  selfPerSq: number;
  selfDay: number;
  /** In-house labor for the open project quantity. Not a per-square figure. */
  projectTotal: number;
  burdenedRate: number;
  laborHoursPerSq: number;
  delta: number;
  missing: string | null;
  foremen: number;
  productionWorkers: number;
  participation: string;
  eligibility: "ELIGIBLE" | "NOT ELIGIBLE" | "PRODUCTION ASSUMPTION REQUIRED";
};

const ROLE_CLASSES = new Set<RoleClass>(["Foreman", "Lead Installer", "Installer", "Other"]);

export function roleClassOf(position: Position): RoleClass | "" {
  return position.classification && ROLE_CLASSES.has(position.classification) ? position.classification : "";
}

/** Supervision is never inferred from the job title. */
export function positionCountsAsForeman(position: Position) {
  return position.countsAsForeman === true;
}

/** Production participation is never inferred from the job title and does not change squares. */
export function positionCountsAsProduction(position: Position) {
  return position.countsAsProduction === true;
}

export function classificationConfirmed(positions: Position[]) {
  return positions.some((position) => roleClassOf(position) !== "" || typeof position.countsAsForeman === "boolean" || typeof position.countsAsProduction === "boolean");
}

export function foremanCount(positions: Position[]) {
  return positions.reduce((sum, position) => sum + (positionCountsAsForeman(position) ? Math.max(0, num(position.headcount)) : 0), 0);
}

export function productionCount(positions: Position[]) {
  return positions.reduce((sum, position) => sum + (positionCountsAsProduction(position) ? Math.max(0, num(position.headcount)) : 0), 0);
}

export function participationSummary(positions: Position[]) {
  if (!classificationConfirmed(positions)) return "Unconfirmed";
  let supervisors = 0;
  let producers = 0;
  let both = 0;
  for (const position of positions) {
    const people = Math.max(0, num(position.headcount));
    const foreman = positionCountsAsForeman(position);
    const production = positionCountsAsProduction(position);
    if (foreman && production) both += people;
    else if (foreman) supervisors += people;
    else if (production) producers += people;
  }
  const parts = [
    supervisors ? `${supervisors} supervisor` : "",
    both ? `${both} both` : "",
    producers ? `${producers} production` : "",
  ].filter(Boolean);
  return parts.join(", ") || "Classified, not assigned";
}

/** A job title is not a staffing rule. Classification is a saved label only. */
export function classifyPosition(position: Position, classification: RoleClass | ""): Position {
  const next: Position = { ...position };
  if (!classification) delete next.classification;
  else next.classification = classification;
  return next;
}

/** Titles are not used to require a foreman. */
export function isForemanRole(_role: string) {
  return false;
}

export function crewConstraintProblem(
  positions: Position[],
  constraints: CrewConstraints,
  _isForeman: (position: Position) => boolean,
): string | null {
  const heads = headcountOf(positions);
  if (!(heads >= constraints.minCrew)) return `NOT ELIGIBLE. Crew size is ${heads}, below the minimum of ${constraints.minCrew}.`;
  if (heads > constraints.maxCrew) return `NOT ELIGIBLE. Crew size is ${heads}, above the maximum of ${constraints.maxCrew}.`;
  return null;
}

export function crewEligibility(
  positions: Position[],
  constraints: CrewConstraints,
  isForeman: (position: Position) => boolean,
): { status: "ELIGIBLE" | "NOT ELIGIBLE"; message: string | null } {
  const message = crewConstraintProblem(positions, constraints, isForeman);
  return message ? { status: "NOT ELIGIBLE", message } : { status: "ELIGIBLE", message: null };
}

export function productivityComparison(currentPerWorker: number, alternativePerWorker: number) {
  if (!(currentPerWorker > 0) || !(alternativePerWorker > 0)) return null;
  const change = ((alternativePerWorker - currentPerWorker) / currentPerWorker) * 100;
  const currentText = currentPerWorker.toFixed(2);
  const nextText = alternativePerWorker.toFixed(2);
  if (Math.abs(change) < 0.05) return `Current productivity is ${currentText} SQ per worker per day. This crew requires ${nextText} SQ per worker per day.`;
  const higher = change > 0;
  return `Current productivity is ${currentText} SQ per worker per day. This crew requires ${nextText} SQ per worker per day. ${higher ? "Requires" : "Uses"} ${Math.abs(change).toFixed(1)}% ${higher ? "higher" : "lower"} productivity per worker.`;
}

function adjustCrew(positions: Position[], delta: number, constraints: CrewConstraints) {
  const next = positions.map((position) => ({ ...position }));
  const ordered = [...next].sort((left, right) => num(right.headcount) - num(left.headcount));
  if (delta > 0) {
    const host = ordered[0];
    if (!host) return null;
    host.headcount = num(host.headcount) + 1;
  } else {
    if (headcountOf(next) <= 1) return null;
    const host = ordered.find((position) => num(position.headcount) > 0);
    if (!host) return null;
    host.headcount = num(host.headcount) - 1;
  }
  const sized = next.filter((position) => num(position.headcount) > 0);
  return sized.length && crewConstraintProblem(sized, constraints, () => false) == null ? sized : null;
}

export function compareCrewSizes(
  state: DashboardState,
  presets: CrewTemplate[],
  assumption: { mode: "same" | "per-worker"; squaresPerWorker: number | null },
) {
  void presets;
  const currentHeads = headcountOf(state.positions);
  const pricedWages = state.positions.map((position) => ({ ...position, wage: chargeableWage(position.wage) }));
  const blended = blendedWage(pricedWages);
  const activeRate = blended >= MIN_LABOR_RATE ? blended : MIN_LABOR_RATE;
  const atActiveRate = (positions: Position[] | null) => (positions ? positions.map((position) => ({ ...position, wage: activeRate })) : null);
  const constraints: CrewConstraints = {
    minCrew: 1,
    maxCrew: Math.max(1, currentHeads + 1),
    minForemen: 0,
    required: [],
  };
  const smallerCrew = atActiveRate(adjustCrew(state.positions, -1, constraints));
  const largerCrew = atActiveRate(adjustCrew(state.positions, 1, constraints));
  const options: Array<{ id: CrewSizeId; title: string; positions: Position[] | null; blocked: string | null }> = [
    { id: "current", title: "Current crew", positions: atActiveRate(state.positions), blocked: null },
    {
      id: "smaller",
      title: "Smaller crew",
      positions: smallerCrew,
      blocked: smallerCrew ? null : "No crew of this size can be built from the current positions.",
    },
    {
      id: "larger",
      title: "Larger crew",
      positions: largerCrew,
      blocked: largerCrew ? null : `NOT ELIGIBLE. A larger crew would exceed the maximum crew size of ${constraints.maxCrew}.`,
    },
  ];
  const current = buildDashboard(state);
  const baselinePerWorker = currentHeads > 0 && num(state.crewProduction) > 0 ? num(state.crewProduction) / currentHeads : Number.NaN;
  const assumptionStatus: ProductionAssumptionStatus = assumption.mode === "per-worker" ? (num(assumption.squaresPerWorker) > 0 ? "User-entered" : "Missing") : "Illustrative";
  const productionFor = (id: CrewSizeId, heads: number) => {
    if (id !== "current" && assumption.mode === "per-worker") return num(assumption.squaresPerWorker) > 0 ? num(assumption.squaresPerWorker) * heads : null;
    return num(state.crewProduction) > 0 ? num(state.crewProduction) : null;
  };
  const cards: CrewSizeCard[] = options.map((option) => {
    const positions = option.positions ?? [];
    const headcount = headcountOf(positions);
    const production = option.positions ? productionFor(option.id, headcount) : null;
    const perWorker = production != null && headcount > 0 ? production / headcount : null;
    const blank = {
      id: option.id,
      title: option.title,
      composition: option.positions ? option.positions.filter((position) => position.headcount > 0).map((position) => `${position.headcount} ${position.role}`).join(", ") : "Not available",
      positions,
      headcount,
      production,
      perWorker,
      productivityNote: option.id === "current" && Number.isFinite(baselinePerWorker) ? `Current productivity is ${baselinePerWorker.toFixed(2)} SQ per worker per day.` : null,
      assumptionStatus: option.id === "current" ? ("Illustrative" as const) : assumptionStatus,
      feasible: false,
      ranked: false,
      selfPerSq: Number.NaN,
      selfDay: Number.NaN,
      burdenedRate: Number.NaN,
      projectTotal: Number.NaN,
      laborHoursPerSq: Number.NaN,
      delta: Number.NaN,
      missing: option.blocked ?? "Production assumption required.",
      foremen: foremanCount(positions),
      productionWorkers: productionCount(positions),
      participation: participationSummary(option.positions ?? []),
      eligibility: (option.blocked ? "NOT ELIGIBLE" : assumptionStatus === "Missing" && option.id !== "current" ? "PRODUCTION ASSUMPTION REQUIRED" : "NOT ELIGIBLE") as CrewSizeCard["eligibility"],
    };
    if (!option.positions || production == null) return { ...blank, eligibility: option.blocked ? "NOT ELIGIBLE" : "PRODUCTION ASSUMPTION REQUIRED" };
    const eligibility = crewEligibility(positions, constraints, () => false);
    if (eligibility.status !== "ELIGIBLE") return { ...blank, missing: eligibility.message, eligibility: "NOT ELIGIBLE" };
    const result = buildDashboard({ ...state, positions, crewProduction: production });
    if (!Number.isFinite(result.selfPerSq)) return { ...blank, production: result.crewSquares, missing: result.blocked ?? "This crew cannot be priced." };
    const project = modelProject({ ...state, positions, crewProduction: result.crewSquares }, num(state.projectQuantity));
    const higherProductivity = option.id !== "current" && perWorker != null && Number.isFinite(baselinePerWorker) && perWorker > baselinePerWorker + 0.001;
    const ranked = option.id === "current" || assumption.mode === "per-worker" || !higherProductivity;
    return {
      ...blank,
      production: result.crewSquares,
      perWorker: result.crewSquares / headcount,
      productivityNote: option.id === "current" ? blank.productivityNote : productivityComparison(baselinePerWorker, result.crewSquares / headcount),
      feasible: true,
      ranked,
      eligibility: "ELIGIBLE",
      selfPerSq: result.selfPerSq,
      selfDay: result.selfDay,
      burdenedRate: result.burdenedRate,
      projectTotal: project.inHouse.total,
      laborHoursPerSq: result.laborHoursPerSq,
      delta: Number.isFinite(current.selfPerSq) ? result.selfPerSq - current.selfPerSq : Number.NaN,
      missing: ranked ? null : "Not ranked. Higher productivity was not assumed to be achievable.",
    };
  });
  const assumptionText =
    assumption.mode === "per-worker"
      ? num(assumption.squaresPerWorker) > 0
        ? "Production assumption: User-entered. The entered squares per worker-day are not a measured productivity gain."
        : "Production assumption: Missing. No benchmark was invented."
      : "Production assumption: Illustrative. Every crew installs the current crew's squares. A larger crew does not produce more.";
  return {
    cards,
    assumption: assumptionText,
    disclaimer: `Crews are the current crew, one worker fewer, and one worker more. They are priced at the open labor rate of ${moneyPlain(activeRate)} per hour and at ${num(state.projectQuantity).toLocaleString("en-US")} SQ. Template crew sizes and wages are not used. A lower modeled cost is not an operational recommendation. A lower cost that needs higher productivity per worker is not ranked.`,
  };
}

export const SENSITIVITY_BANDS = [
  { label: "25% below", factor: 0.75 },
  { label: "15% below", factor: 0.85 },
  { label: "Baseline", factor: 1 },
  { label: "15% above", factor: 1.15 },
  { label: "25% above", factor: 1.25 },
];

export type SensitivityPoint = { label: string; factor: number; production: number; selfPerSq: number; subPerSq: number };

export function workerProduction(state: DashboardState) {
  const heads = headcountOf(state.positions);
  return heads > 0 ? num(state.crewProduction) / heads : Number.NaN;
}

export function withWorkerProduction(state: DashboardState, perWorker: number): DashboardState {
  const heads = headcountOf(state.positions);
  if (!(heads > 0) || !Number.isFinite(perWorker)) return state;
  return { ...state, crewProduction: perWorker * heads, positions: state.positions.map((position) => ({ ...position })) };
}

export type CrewPace = "day" | "man";

/** Changes headcount. A day pace keeps the crew's squares. A man pace keeps each worker's squares and the crew total follows. */
export function applyCrewCount(state: DashboardState, headcount: number, pace: CrewPace): DashboardState {
  if (!Number.isFinite(headcount)) return state;
  const count = Math.max(1, Math.round(headcount));
  if (pace === "man") {
    const per = workerProduction(state);
    const sized = withCrewSize(state, count);
    return per > 0 ? withWorkerProduction(sized, per) : sized;
  }
  return withCrewSize(state, count);
}

export function withPaidHours(state: DashboardState, paid: number): DashboardState {
  const days = workweekDays(state);
  const split = overtimeSplit(paid, days, num(state.weeklyOtAfter), state.dailyOtAfter);
  const named = SCHEDULES.find((item) => item.days === days && item.paidHours != null && Math.abs(item.paidHours - paid) < 0.001);
  const nextOt = state.ot === "high" ? "high" : split.overtime > 0 ? "current" : "base";
  return {
    ...state,
    hoursPerDay: split.regular,
    ot: nextOt,
    otHours: state.ot === "high" ? state.otHours : split.overtime,
    highOtHours: state.ot === "high" ? split.overtime : state.highOtHours,
    schedule: named?.id ?? "custom",
  };
}

function sensitivityState(state: DashboardState, factor: number): DashboardState {
  const baseline = num(state.crewProduction);
  if (state.holdCrewCost !== false) return { ...state, crewProduction: baseline * factor };
  const paidNow = paidHoursOf(state);
  return withPaidHours(state, paidNow * factor);
}

export function productionSensitivity(state: DashboardState) {
  const baseline = num(state.crewProduction);
  if (!(baseline > 0)) {
    return { points: [] as SensitivityPoint[], curve: [] as SensitivityPoint[], savingsPerSq: null as number | null, note: "Crew production must be greater than zero. The entered value was not replaced." };
  }
  if (state.productiveHours != null && !(num(state.productiveHours) > 0)) {
    return { points: [] as SensitivityPoint[], curve: [] as SensitivityPoint[], savingsPerSq: null as number | null, note: "Productive hours must be greater than zero. The entered value was not replaced." };
  }
  if (!(num(state.hoursPerDay) > 0)) {
    return { points: [] as SensitivityPoint[], curve: [] as SensitivityPoint[], savingsPerSq: null as number | null, note: "Paid hours must be greater than zero. The entered value was not replaced." };
  }
  const run = (label: string, factor: number): SensitivityPoint => {
    const result = buildDashboard(sensitivityState(state, factor));
    return { label, factor, production: result.crewSquares, selfPerSq: result.selfPerSq, subPerSq: result.subPerSq };
  };
  const points = SENSITIVITY_BANDS.map((band) => run(band.label, band.factor));
  const current = buildDashboard(state);
  let low = 0.5;
  let high = 1.5;
  if (state.holdCrewCost !== false && Number.isFinite(current.breakEven) && current.breakEven > 0) {
    const breakFactor = current.breakEven / baseline;
    if (breakFactor > 0.2 && breakFactor < 4) {
      low = Math.min(low, breakFactor);
      high = Math.max(high, breakFactor);
    }
  }
  const curve = Array.from({ length: 21 }, (_, index) => run("", low + (index * (high - low)) / 20));
  const step = buildDashboard(sensitivityState(state, (baseline + 1) / baseline));
  const gained = step.crewSquares - current.crewSquares;
  const savingsPerSq = gained > 0.001 && Number.isFinite(current.selfPerSq) && Number.isFinite(step.selfPerSq) ? (current.selfPerSq - step.selfPerSq) / gained : null;
  return { points, curve, savingsPerSq, note: current.productionNote };
}

export function sensitivityNarrative(state: DashboardState) {
  const result = buildDashboard(state);
  const sensitivity = productionSensitivity(state);
  const subs = sensitivity.points.map((point) => point.subPerSq).filter((value) => Number.isFinite(value));
  const subMoves = subs.length > 1 && Math.max(...subs) - Math.min(...subs) > 0.01;
  if (result.blocked || !Number.isFinite(result.selfPerSq) || !(result.crewSquares > 0)) {
    return { at: null as string | null, crossover: result.blocked ?? "Crew production must be greater than zero. The entered value was not replaced.", subMoves };
  }
  const at = `At ${result.crewSquares.toFixed(2)} SQ/day, self-performing costs ${moneyPlain(result.selfPerSq)}/SQ.`;
  const crossover =
    state.holdCrewCost === false
      ? "Break-even is not shown while paid hours change with production."
      : Number.isFinite(result.breakEven)
        ? `Self-performing becomes less expensive above ${result.breakEven.toFixed(2)} SQ/day.`
        : "Self-performing does not become less expensive at a higher production rate. Costs that remain on every square are at or above the subcontract price.";
  return { at, crossover, subMoves };
}

/** Paid-hour rows and production columns for the hours-versus-production matrix. */
export const HOUR_STEPS = [8, 9, 10, 11, 12] as const;
export const PRODUCTION_STEPS = [10, 12, 14, 16, 18, 20, 24] as const;

export type HoursProductionCell = {
  paidHours: number;
  production: number;
  selfPerSq: number;
  subPerSq: number;
  breakEven: number;
  laborHoursPerSq: number;
  regularHours: number;
  overtimeHours: number;
  blocked: string | null;
  current: boolean;
};

/**
 * Applies one paid-hour and production pair.
 * Production is the entered squares. Paid hours do not scale it.
 * Overtime is the existing weekly and daily split for this workweek.
 * Saved scenarios are not involved.
 */
export function applyHoursProduction(state: DashboardState, paidHours: number, production: number): DashboardState {
  const days = workweekDays(state);
  const scheduled = withPaidHours(state, paidHours);
  return {
    ...scheduled,
    daysPerWeek: days,
    crewProduction: production,
    productiveHours: null,
    productionBasis: "held",
  };
}

function overtimeHoursOf(state: DashboardState) {
  if (state.ot === "high") return Math.max(0, num(state.highOtHours));
  if (state.ot === "current") return Math.max(0, num(state.otHours));
  return 0;
}

export function hoursProductionMatrix(state: DashboardState) {
  const live = buildDashboard(state);
  const cells: HoursProductionCell[] = [];
  for (const paidHours of HOUR_STEPS) {
    for (const production of PRODUCTION_STEPS) {
      const next = applyHoursProduction(state, paidHours, production);
      const result = buildDashboard(next);
      cells.push({
        paidHours,
        production,
        selfPerSq: result.selfPerSq,
        subPerSq: result.subPerSq,
        breakEven: result.breakEven,
        laborHoursPerSq: result.laborHoursPerSq,
        regularHours: next.hoursPerDay,
        overtimeHours: overtimeHoursOf(next),
        blocked: result.blocked,
        current: !live.blocked && Math.abs(live.paidHours - paidHours) < 0.001 && Math.abs(live.crewSquares - production) < 0.001,
      });
    }
  }
  return {
    hours: [...HOUR_STEPS],
    production: [...PRODUCTION_STEPS],
    cells,
    days: workweekDays(state),
    weeklyOtAfter: num(state.weeklyOtAfter),
    dailyOtAfter: state.dailyOtAfter,
  };
}

export type CrewProductivity = "fixed" | "per-worker";

export type OptimizerRole = {
  id: string;
  role: string;
  wage: number;
  minHeadcount: number;
  maxHeadcount: number;
  supervisor: boolean;
  classification?: RoleClass | "";
  countsAsForeman?: boolean;
  countsAsProduction?: boolean;
};

export type OptimizerRequest = {
  minCrew: number;
  maxCrew: number;
  minSupervisors: number;
  productivity: CrewProductivity;
  fixedSquares: number | null;
  squaresPerWorker: number | null;
  schedule: Schedule;
  deployment: Deployment;
  hoursPerDay: number;
  roles: OptimizerRole[];
};

export type OptimizedCrew = {
  positions: Position[];
  composition: string;
  headcount: number;
  supervisors: number;
  crewProduction: number;
  selfPerSq: number;
  selfDay: number;
  laborCostPerHour: number;
  laborHoursPerSq: number;
  burdenedRate: number;
  delta: number;
};

const OPTIMIZER_ASSUMPTIONS = [
  "Adding people does not add squares unless the per-worker model is selected and a rate is entered.",
  "The labor rate is the full worker-hour cost. Payroll burden is not added, including on overtime.",
  "Travel, equipment, overtime, supervision pay, and the subcontract price stay on the active scenario.",
  "Saved scenarios are not changed until a configuration is applied to the one on screen.",
];

export function optimizerRequestFromState(state: DashboardState): OptimizerRequest {
  const heads = Math.max(1, headcountOf(state.positions));
  return {
    minCrew: heads,
    maxCrew: heads,
    minSupervisors: 0,
    productivity: "fixed",
    fixedSquares: num(state.crewProduction) > 0 ? num(state.crewProduction) : null,
    squaresPerWorker: null,
    schedule: state.schedule,
    deployment: state.deployment,
    hoursPerDay: paidHoursOf(state),
    roles: state.positions.map((position) => ({
      id: position.id,
      role: position.role,
      wage: position.wage,
      minHeadcount: position.headcount,
      maxHeadcount: position.headcount,
      supervisor: position.countsAsForeman === true,
      classification: roleClassOf(position),
      countsAsForeman: position.countsAsForeman,
      countsAsProduction: position.countsAsProduction,
    })),
  };
}

export function optimizeCrews(state: DashboardState, request: OptimizerRequest) {
  const assumptions = [...OPTIMIZER_ASSUMPTIONS];
  const empty = (note: string) => ({ crews: [] as OptimizedCrew[], note, assumptions });
  if (!(num(request.minCrew) >= 1) || !(num(request.maxCrew) >= num(request.minCrew))) return empty("Minimum crew size must be at least 1 and no larger than the maximum. No crews were priced.");
  if (!request.roles.length) return empty("Add at least one position. No crews were priced.");
  if (request.roles.some((role) => !(num(role.wage) >= 0) || !Number.isFinite(num(role.wage)))) return empty("A wage is blank or negative. The entered wage was not replaced.");
  if (request.roles.some((role) => num(role.minHeadcount) > num(role.maxHeadcount) || num(role.minHeadcount) < 0)) return empty("A position has a headcount range that starts above its maximum. No crews were priced.");
  if (request.productivity === "per-worker") {
    if (!(num(request.squaresPerWorker) > 0)) return empty("The per-worker model needs a squares-per-worker rate. None was invented, and no crews were priced.");
    assumptions.push("Daily production is the entered squares per worker-day times headcount. That rate is an assumption, not a measured gain.");
  } else if (!(num(request.fixedSquares) > 0)) return empty("Fixed production must be greater than zero. No crews were priced.");
  else assumptions.push("Every configuration uses the same entered crew squares. A larger crew does not produce more.");
  const constraints: CrewConstraints = {
    minCrew: num(request.minCrew),
    maxCrew: num(request.maxCrew),
    minForemen: 0,
    required: [],
  };
  let combinations = 1;
  for (const role of request.roles) {
    combinations *= Math.floor(num(role.maxHeadcount)) - Math.floor(num(role.minHeadcount)) + 1;
    if (combinations > 400) return empty("More than 400 configurations were found. Narrow the headcount ranges. None were ranked.");
  }
  const counts = request.roles.reduce<number[][]>((partials, role) => {
    const next: number[][] = [];
    for (const partial of partials) {
      for (let count = Math.floor(num(role.minHeadcount)); count <= Math.floor(num(role.maxHeadcount)); count += 1) next.push([...partial, count]);
    }
    return next.length ? next : partials;
  }, [[]]);
  const current = buildDashboard(state);
  const crews: OptimizedCrew[] = [];
  for (const headcounts of counts) {
    const positions = request.roles.map((role, index) => ({
      id: role.id,
      role: role.role || "Position",
      headcount: headcounts[index] ?? 0,
      wage: num(role.wage) > 0 ? chargeableWage(num(role.wage)) : num(role.wage),
      ...(role.classification ? { classification: role.classification } : {}),
      ...(typeof role.countsAsForeman === "boolean" ? { countsAsForeman: role.countsAsForeman } : {}),
      ...(typeof role.countsAsProduction === "boolean" ? { countsAsProduction: role.countsAsProduction } : {}),
    }));
    const headcount = headcountOf(positions);
    const supervisors = request.roles.reduce((sum, role, index) => sum + (role.supervisor ? headcounts[index] ?? 0 : 0), 0);
    if (crewEligibility(positions, constraints, () => false).status !== "ELIGIBLE") continue;
    const crewProduction = request.productivity === "per-worker" ? num(request.squaresPerWorker) * headcount : num(request.fixedSquares);
    const scheduled = withPaidHours({ ...state, schedule: request.schedule, deployment: request.deployment }, num(request.hoursPerDay));
    const result = buildDashboard({
      ...scheduled,
      positions,
      crewProduction,
    });
    if (!Number.isFinite(result.selfPerSq)) continue;
    crews.push({
      positions,
      composition: positions.filter((position) => position.headcount > 0).map((position) => `${position.headcount} ${position.role}`).join(", "),
      headcount,
      supervisors,
      crewProduction: result.crewSquares,
      selfPerSq: result.selfPerSq,
      selfDay: result.selfDay,
      laborCostPerHour: result.laborCostPerHour,
      laborHoursPerSq: result.laborHoursPerSq,
      burdenedRate: result.burdenedRate,
      delta: Number.isFinite(current.selfPerSq) ? result.selfPerSq - current.selfPerSq : Number.NaN,
    });
  }
  crews.sort((a, b) => a.selfPerSq - b.selfPerSq);
  if (!crews.length) return empty("No configuration met the crew size. None were priced.");
  return { crews, note: null as string | null, assumptions };
}

export function rateUnitProblem(rate: LibraryRate) {
  if (!rate.source?.trim()) return "This rate has no source. It was not applied.";
  if (!Number.isFinite(num(rate.value)) || num(rate.value) < 0) return "The rate value is blank or negative. It was not applied.";
  if (!rate.category) {
    const legacy = rate.unit === "$/worker-hour" || rate.unit.includes("SQ") || rate.unit.includes("man");
    return legacy ? null : "This rate has no category and its unit cannot be applied.";
  }
  if (!RATE_UNITS[rate.category].includes(rate.unit)) return `${rate.unit} is not a ${rate.category} unit. It was not converted.`;
  if (rate.category === "production" && !(num(rate.value) > 0)) return "Production must be greater than zero. It was not applied.";
  if (rate.category === "burden" && !rate.burdenLineId) return "Choose the burden line. A new line was not created.";
  if (rate.category === "crew" && !rate.positions?.length) return "A crew rate needs positions. None were added.";
  if (rate.category === "supervision" && rate.supervision !== "self" && rate.supervision !== "sub") return "Choose company supervision or subcontract supervision.";
  return null;
}

export function rateFlag(rate: LibraryRate, today = new Date().toISOString().slice(0, 10)) {
  const unverified = rate.status === "assumption" || rate.status === "custom";
  const dated = Date.parse(rate.effectiveDate);
  const outdated = Number.isFinite(dated) && Date.parse(today) - dated > 1000 * 60 * 60 * 24 * 365;
  if (!Number.isFinite(dated)) return unverified ? "Unverified. No effective date." : "No effective date.";
  if (outdated && unverified) return "Outdated and unverified.";
  if (outdated) return "Outdated.";
  if (unverified) return "Unverified.";
  if (rate.status === "published") return "Published source. Not a verified company rate.";
  return null;
}

export function normalizeLibraryRate(raw: Partial<LibraryRate> | null | undefined): LibraryRate | null {
  if (!raw || typeof raw.name !== "string" || !raw.name.trim() || !raw.unit || !Number.isFinite(num(raw.value))) return null;
  const status = raw.status === "verified" || raw.status === "published" || raw.status === "custom" || raw.status === "assumption" ? raw.status : "assumption";
  return {
    id: raw.id || "rate",
    name: raw.name.trim(),
    value: num(raw.value),
    unit: raw.unit,
    market: raw.market || "Custom",
    laborClass: raw.laborClass || "Open Shop",
    workType: raw.workType || "TPO",
    effectiveDate: raw.effectiveDate || "",
    source: raw.source || "",
    status,
    kind: raw.kind === "actual" || raw.kind === "production" || raw.kind === "estimating" ? raw.kind : "estimating",
    category: raw.category,
    familyId: raw.familyId || raw.id || "rate",
    version: raw.version == null ? 1 : num(raw.version),
    basis: raw.basis === "base" || raw.basis === "burdened" ? raw.basis : undefined,
    burdenLineId: raw.burdenLineId,
    supervision: raw.supervision === "self" || raw.supervision === "sub" ? raw.supervision : undefined,
    positions: raw.positions?.map((position) => ({ ...position })),
  };
}

export function compareRateVersions(left: LibraryRate, right: LibraryRate) {
  const sameUnit = left.unit === right.unit && (left.category ?? "") === (right.category ?? "");
  return {
    sameUnit,
    delta: sameUnit ? num(right.value) - num(left.value) : null,
    newer: left.effectiveDate === right.effectiveDate ? null : left.effectiveDate > right.effectiveDate ? left.id : right.id,
    flags: [rateFlag(left), rateFlag(right)],
  };
}

export type RateProfile = {
  id: string;
  name: string;
  market: string;
  laborClass: string;
  effectiveDate: string;
  source: string;
  status: RateStatus;
  rateIds: string[];
  savedAt: string;
};

export function defaultRateProfiles(): RateProfile[] {
  return [
    {
      id: "profile-open-assumptions",
      name: "Open-shop estimating assumptions",
      market: "Custom",
      laborClass: "Open Shop",
      effectiveDate: "2026-01-01",
      source: "Existing model defaults. Not a verified company cost.",
      status: "assumption",
      rateIds: ["est-burdened", "prod-crew", "est-sub"],
      savedAt: "2026-01-01",
    },
  ];
}

export function duplicateRateProfile(profile: RateProfile, id: string, savedAt: string): RateProfile {
  return { ...profile, id, name: `${profile.name} copy`, savedAt, rateIds: [...profile.rateIds] };
}

export function applyRate(state: DashboardState, rate: LibraryRate): DashboardState {
  if (rateUnitProblem(rate)) return state;
  const next: DashboardState = {
    ...state,
    positions: state.positions.map((position) => ({ ...position })),
    burdenLines: state.burdenLines.map((line) => ({ ...line })),
    rateStatus: rate.status,
    rateProfileEdited: Boolean(state.rateProfileId),
  };
  if (rate.category === "wage" && (rate.basis === "base" || (rate.basis == null && rate.kind === "actual"))) {
    next.positions = next.positions.map((position) => ({ ...position, wage: chargeableWage(rate.value) }));
    return next;
  }
  if (rate.category === "burden") {
    const line = next.burdenLines.find((item) => item.id === rate.burdenLineId);
    if (!line) return state;
    if (rate.unit === "%") {
      line.basis = "percent";
      line.percent = num(rate.value) / 100;
    } else {
      line.basis = "hourly";
      line.hourly = num(rate.value);
    }
    return next;
  }
  if (rate.category === "crew" && rate.positions) {
    next.positions = rate.positions.map((position) => ({ ...position }));
    return next;
  }
  if (rate.category === "production") {
    if (rate.unit === "SQ/worker-day") {
      const heads = headcountOf(next.positions);
      if (!(heads > 0)) return state;
      next.crewProduction = num(rate.value) * heads;
      next.productionBasis = "profile";
      return next;
    }
    next.crewProduction = num(rate.value);
    next.productionBasis = "profile";
    return next;
  }
  if (rate.category === "travel") {
    next.driverPayPercent = num(rate.value) / 100;
    return next;
  }
  if (rate.category === "lodging") {
    next.lodging = num(rate.value);
    return next;
  }
  if (rate.category === "per-diem") {
    next.perDiem = num(rate.value);
    return next;
  }
  if (rate.category === "equipment") {
    next.equipRental = num(rate.value);
    return next;
  }
  if (rate.category === "supervision") {
    if (rate.supervision === "self") next.selfSupervision = num(rate.value);
    else next.subSupervision = num(rate.value);
    return next;
  }
  if (rate.category === "subcontract") return { ...editSubAmount(next, "sub-labor", "sq", "subRate", num(rate.value)), rateStatus: rate.status, rateProfileEdited: next.rateProfileEdited };
  if (rate.kind === "production") {
    const crew = rate.unit.includes("man") ? rate.value * headcountOf(state.positions) : rate.value;
    next.crewProduction = Math.max(0.25, crew);
    next.productionBasis = "profile";
    return next;
  }
  if (rate.unit.includes("SQ")) {
    next.subRate = rate.value;
    return next;
  }
  const { percent, hourly } = burdenSplit(state.burdenLines?.length ? state.burdenLines : defaultBurdenLines(), blendedWage(state.positions), {
    annualHours: num(state.annualHours),
    ytdWages: num(state.ytdWages),
  });
  const wage = (rate.value - hourly) / Math.max(0.0001, 1 + percent);
  next.positions = next.positions.map((position) => ({ ...position, wage: chargeableWage(wage) }));
  return next;
}

export function applyRateProfile(state: DashboardState, profile: RateProfile, rates: LibraryRate[]) {
  let next: DashboardState = { ...state, positions: state.positions.map((position) => ({ ...position })), burdenLines: state.burdenLines.map((line) => ({ ...line })) };
  const refused: string[] = [];
  const used: RateStatus[] = [];
  for (const id of profile.rateIds) {
    const rate = rates.find((item) => item.id === id);
    if (!rate) {
      refused.push(`${id} is not in the library. It was not invented.`);
      continue;
    }
    const problem = rateUnitProblem(rate);
    if (problem) {
      refused.push(`${rate.name}: ${problem}`);
      continue;
    }
    const applied = applyRate(next, rate);
    if (applied === next) {
      refused.push(`${rate.name} was not applied.`);
      continue;
    }
    next = applied;
    used.push(rate.status);
  }
  const unverified = used.some((status) => status === "assumption" || status === "custom");
  next = {
    ...next,
    rateProfileId: profile.id,
    rateProfileName: profile.name,
    rateProfileEdited: false,
    rateStatus: unverified ? "assumption" : profile.status,
  };
  return { state: next, refused };
}

export function crewName(templates: CrewTemplate[], positions: Position[]) {
  const key = JSON.stringify(positions.map((position) => [position.role, position.headcount, position.wage]));
  const match = templates.find((template) => JSON.stringify(template.positions.map((position) => [position.role, position.headcount, position.wage])) === key);
  return match?.name ?? "Custom crew";
}

const BURDEN_GROUPS = new Set<BurdenGroup>(["tax", "comp", "benefits", "pto", "other"]);

export function legacyBurdenFields(lines: BurdenLine[]) {
  const sum = (group: BurdenGroup) =>
    lines.filter((line) => line.group === group && !line.excluded && line.basis === "percent").reduce((total, line) => total + Math.max(0, num(line.percent)), 0);
  return {
    burdenTax: sum("tax"),
    burdenComp: sum("comp"),
    burdenBenefits: sum("benefits"),
    burdenOther: sum("other") + sum("pto"),
  };
}

export function defaultBurdenProfiles(): BurdenProfile[] {
  return [
    {
      id: "profile-open-baseline",
      name: "Open-shop baseline",
      market: "All markets",
      laborClass: "Open Shop",
      effectiveDate: "2026-01-01",
      source: "Existing model default. The full amount sits in Other employment cost. It is not a verified split of taxes, compensation, or benefits.",
      status: "assumption",
      lines: defaultBurdenLines(),
    },
  ];
}

export function applyBurdenProfile(state: DashboardState, profile: BurdenProfile): DashboardState {
  const lines = profile.lines.map((line) => ({ ...line }));
  return {
    ...state,
    market: profile.market === "All markets" ? state.market : profile.market,
    laborClass: profile.laborClass,
    burdenLines: lines,
    ...legacyBurdenFields(lines),
    rateStatus: profile.status,
  };
}

export function normalizeState(raw: Partial<DashboardState> | null | undefined): DashboardState {
  const base = defaultState();
  if (!raw) return base;
  const positions =
    Array.isArray(raw.positions) && raw.positions.length
      ? raw.positions.map((position, index) => cleanPosition(position, index))
      : base.positions;
  const burdenLines =
    Array.isArray(raw.burdenLines) && raw.burdenLines.length
      ? raw.burdenLines.map((line, index) => cleanBurdenLine(line, index))
      : defaultBurdenLines().map((line) => {
          if (line.id === "tax-ss") return { ...line, basis: "percent" as const, percent: Math.max(0, num(raw.burdenTax)) };
          if (line.id === "comp") return { ...line, basis: "percent" as const, percent: Math.max(0, num(raw.burdenComp)) };
          if (line.id === "benefits-health") return { ...line, basis: "percent" as const, percent: Math.max(0, num(raw.burdenBenefits)) };
          if (line.id === "other") return { ...line, basis: "percent" as const, percent: Math.max(0, num(raw.burdenOther ?? line.percent)) };
          return { ...line, percent: 0, hourly: 0 };
        });
  const manual = raw.manualUnion;
  return {
    ...base,
    ...raw,
    schedule: raw.schedule === "4x10" || raw.schedule === "5x10" || raw.schedule === "6x10" || raw.schedule === "custom" ? raw.schedule : "5x8",
    productionBasis: raw.productionBasis === "held" || raw.productionBasis === "paid-hours" || raw.productionBasis === "profile" ? raw.productionBasis : undefined,
    regional: raw.regional == null ? null : Number(raw.regional),
    travelPay: raw.travelPay === "overtime" || raw.travelPay === "none" || raw.travelPay === "regular" ? raw.travelPay : "regular",
    travelClass: raw.travelClass === "commute" || raw.travelClass === "special" || raw.travelClass === "overnight" || raw.travelClass === "other" || raw.travelClass === "between" ? raw.travelClass : "between",
    driverCount: Math.max(0, num(raw.driverCount)),
    driverHours: Math.max(0, num(raw.driverHours)),
    driverPayPercent: raw.driverPayPercent == null ? 1 : Math.max(0, num(raw.driverPayPercent)),
    passengerCount: Math.max(0, num(raw.passengerCount)),
    passengerHours: Math.max(0, num(raw.passengerHours)),
    passengerPayPercent: raw.passengerPayPercent == null ? 0.5 : Math.max(0, num(raw.passengerPayPercent)),
    passengerOutsideNormalHours: Boolean(raw.passengerOutsideNormalHours),
    normalCommuteHours: Math.max(0, num(raw.normalCommuteHours)),
    minimumWage: raw.minimumWage == null ? null : num(raw.minimumWage),
    weeklyOtAfter: raw.weeklyOtAfter == null ? 40 : num(raw.weeklyOtAfter),
    dailyOtAfter: raw.dailyOtAfter == null ? null : num(raw.dailyOtAfter),
    daysPerWeek: raw.daysPerWeek == null ? null : num(raw.daysPerWeek),
    travelJurisdiction: typeof raw.travelJurisdiction === "string" ? raw.travelJurisdiction : "",
    annualHours: raw.annualHours == null ? base.annualHours : num(raw.annualHours),
    efficiencyPercent: raw.efficiencyPercent == null ? 100 : num(raw.efficiencyPercent),
    productiveHours: raw.productiveHours == null ? null : num(raw.productiveHours),
    holdCrewCost: raw.holdCrewCost !== false,
    subcontractProduction: raw != null && Object.prototype.hasOwnProperty.call(raw, "subcontractProduction") ? (raw.subcontractProduction == null || !Number.isFinite(Number(raw.subcontractProduction)) ? null : Number(raw.subcontractProduction)) : 16,
    subcontractProductionSource: raw != null && Object.prototype.hasOwnProperty.call(raw, "subcontractProduction") && raw.subcontractProductionSource === "entered" ? "entered" : "illustrative",
    rateProfileId: typeof raw.rateProfileId === "string" ? raw.rateProfileId : null,
    rateProfileName: typeof raw.rateProfileName === "string" ? raw.rateProfileName : "",
    rateProfileEdited: Boolean(raw.rateProfileEdited),
    subLines: Array.isArray(raw.subLines) ? raw.subLines.map((line, index) => cleanSubLine(line, index)) : null,
    projectQuantity: raw.projectQuantity == null || !Number.isFinite(Number(raw.projectQuantity)) ? base.projectQuantity : Number(raw.projectQuantity),
    overheadEntry: raw.overheadEntry === "entered" ? "entered" : undefined,
    subSupervisionEntry: raw.subSupervisionEntry === "entered" ? "entered" : undefined,
    ytdWages: Math.max(0, num(raw.ytdWages)),
    taxYear: raw.taxYear == null ? base.taxYear : num(raw.taxYear),
    taxJurisdiction: typeof raw.taxJurisdiction === "string" ? raw.taxJurisdiction : "",
    manualUnion: {
      ...defaultManualUnion(),
      ...(manual ?? {}),
      wage: manual?.wage == null ? null : num(manual.wage),
      benefit: manual?.benefit == null ? null : num(manual.benefit),
    },
    positions,
    minForemen: raw.minForemen == null || !Number.isFinite(Number(raw.minForemen)) ? 1 : Math.max(0, Number(raw.minForemen)),
    minForemenConfirmed: raw.minForemenConfirmed === true,
    burdenLines,
    ...legacyBurdenFields(burdenLines),
  };
}

function cleanPosition(raw: Partial<Position> | undefined, index: number): Position {
  const classification = raw?.classification && ROLE_CLASSES.has(raw.classification) ? raw.classification : "";
  const position: Position = {
    id: raw?.id || `pos-${index}`,
    role: raw?.role || "Installer",
    headcount: Math.max(0, num(raw?.headcount)),
    wage: chargeableWage(num(raw?.wage)),
  };
  if (classification) position.classification = classification;
  if (typeof raw?.countsAsForeman === "boolean") position.countsAsForeman = raw.countsAsForeman;
  if (typeof raw?.countsAsProduction === "boolean") position.countsAsProduction = raw.countsAsProduction;
  return position;
}

function cleanSubLine(raw: Partial<SubCostLine> | undefined, index: number): SubCostLine {
  const basis = raw?.basis === "day" || raw?.basis === "fixed" || raw?.basis === "percent" || raw?.basis === "sq" ? raw.basis : "sq";
  const bucket = raw?.bucket === "quoted" || raw?.bucket === "retained" || raw?.bucket === "excluded" ? raw.bucket : "excluded";
  return {
    id: raw?.id || `sub-line-${index}`,
    label: raw?.label?.trim() || "Subcontract cost",
    basis,
    amount: num(raw?.amount),
    bucket,
    quality: raw?.quality === "known" ? "known" : "allowance",
    alreadyIncluded: Boolean(raw?.alreadyIncluded),
    coversSquares: raw?.coversSquares == null ? null : num(raw.coversSquares),
  };
}

function cleanBurdenLine(raw: Partial<BurdenLine> | undefined, index: number): BurdenLine {
  const group = raw && BURDEN_GROUPS.has(raw.group as BurdenGroup) ? (raw.group as BurdenGroup) : "other";
  return {
    id: raw?.id || `line-${index}`,
    group,
    label: raw?.label?.trim() || "Employment cost",
    basis: raw?.basis === "hourly" ? "hourly" : "percent",
    percent: Math.max(0, num(raw?.percent)),
    hourly: Math.max(0, num(raw?.hourly)),
    excluded: Boolean(raw?.excluded),
    wageBase: raw?.wageBase == null ? null : Math.max(0, num(raw.wageBase)),
    wageBaseSource: typeof raw?.wageBaseSource === "string" ? raw.wageBaseSource : "",
  };
}
