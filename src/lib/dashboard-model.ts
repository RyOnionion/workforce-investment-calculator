import { evaluate, type ModelInputs, type OtCase } from "./workforce.ts";

export type Deployment = "local" | "traveling" | "hybrid";
export type Schedule = "5x8" | "4x10" | "6x10" | "custom";
export type RateStatus = "verified" | "assumption" | "custom" | "published";
export type RateKind = "actual" | "estimating" | "production";

export type RoleClass = "Foreman" | "Lead Installer" | "Installer" | "Other";

export type Position = {
  id: string;
  role: string;
  headcount: number;
  wage: number;
  /** Empty or omitted means the saved title was kept and not classified. */
  classification?: RoleClass | "";
  /** Explicit. A title that contains "lead" or "foreman" does not set this. */
  countsAsForeman?: boolean;
  /** Explicit. This does not change how many squares the crew installs. */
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
  /** Illustrative default is 1. It rejects crews only after a classification or an explicit selection. */
  minForemen: number;
  /** True after the user selects a minimum. A saved scenario without this flag is not rewritten. */
  minForemenConfirmed: boolean;
  burdenLines: BurdenLine[];
  burdenTax: number;
  burdenComp: number;
  burdenBenefits: number;
  burdenOther: number;
  regional: number | null;
  /** Straight-time squares for the whole in-house crew, before overtime hours. */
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
  deployment: Deployment;
  hybridShare: number;
  selfSupervision: number;
  subSupervision: number;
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
  /** Null uses the schedule: 5×8 is 5, 4×10 is 4, 6×10 is 6. */
  daysPerWeek: number | null;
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
};

export const MARKETS = ["All markets", "Phoenix", "Chicago", "Dallas", "Atlanta", "Denver", "Custom"];
export const LABOR_CLASSES = ["Open Shop", "Union", "Prevailing Wage"];
export const WORK_TYPES = ["TPO", "PVC", "EPDM", "Modified Bitumen", "Coatings", "Other"];
export const SCHEDULES: { id: Schedule; label: string; hours: number | null }[] = [
  { id: "5x8", label: "5×8", hours: 8 },
  { id: "4x10", label: "4×10", hours: 10 },
  { id: "6x10", label: "6×10", hours: 10 },
  { id: "custom", label: "Custom", hours: null },
];

const WAGE = 37.75;
const BURDENED = 44.5;
const LEGACY_BURDEN = BURDENED / WAGE - 1;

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
    burdenOther: BURDENED / WAGE - 1,
    regional: 1,
    crewProduction: 16,
    subcontractProduction: 16,
    subcontractProductionSource: "illustrative",
    efficiencyPercent: 100,
    productiveHours: null,
    holdCrewCost: true,
    subRate: 450,
    deployment: "local",
    hybridShare: 0.5,
    selfSupervision: 0,
    subSupervision: 500,
    includeExclusions: false,
    hiddenCost: 45.7624,
    subMobilization: 0,
    subEquipment: 0,
    subOversight: 0,
    subContingency: 0,
    subLines: null,
    lodging: 0,
    perDiem: 50,
    mileage: 0,
    vehicles: 0,
    paidTravelHours: 0,
    mobilization: 0,
    equipRental: 0,
    equipOwnership: 0,
    equipFuel: 0,
    equipMaintenance: 0,
    consumables: 0,
    otherOverhead: 1,
    ot: "base",
    otHours: 2,
    highOtHours: 4,
    otMultiplier: 1.5,
    burdenOnOt: true,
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
      name: "Subcontract midpoint",
      value: 450,
      unit: "$/SQ",
      market: "Custom",
      laborClass: "Open Shop",
      workType: "TPO",
      effectiveDate: "2026-01-01",
      source: "Midpoint of the $400–$500 quote band. Not a verified company cost.",
      status: "assumption",
      kind: "estimating",
      category: "subcontract",
      familyId: "est-sub",
      version: 1,
    },
    ...UNION_SCALES.map((scale) => ({
      id: `union-${scale.id}`,
      name: `${scale.local} journeyman`,
      value: scale.wage,
      unit: "$/worker-hour",
      market: scale.market,
      laborClass: "Union",
      workType: "TPO",
      effectiveDate: scale.effective,
      source: scale.source,
      status: "published" as const,
      kind: "actual" as const,
      category: "wage" as const,
      familyId: `union-${scale.id}`,
      version: 1,
      basis: "base" as const,
    })),
  ];
}

export type CrewTemplate = { id: string; name: string; positions: Position[]; locked?: boolean };

export function defaultCrews(): CrewTemplate[] {
  return [{ id: "crew-8", name: "8-person crew", positions: defaultPositions(), locked: true }];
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
  if (status === "published") return "Published union scale";
  if (status === "custom") return "Custom scenario rate";
  return "Estimating assumption";
}

export function assumptionStatus(state: DashboardState) {
  if (state.rateStatus === "verified") {
    return { label: "Verified rate", detail: "Marked verified in this scenario. No source was added by the app." };
  }
  if (state.rateStatus === "published") {
    const scale = unionScaleForMarket(state.market);
    return {
      label: "Published rate",
      detail: scale ? `${scale.local}. Effective ${scale.effective}. ${scale.source} Not a verified company cost.` : "Published union scale. Not a verified company cost.",
    };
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
  const regional = regionalProblem(state.regional);
  if (regional) problems.push(regional);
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
    positions: state.positions.map((position) => ({ ...position, wage: scale.wage })),
    burdenLines: lines,
    ...legacy,
    rateStatus: "published",
  };
}

export function regionalProblem(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return "Enter a regional factor greater than zero. This value is not used.";
  if (value <= 0) return "Regional factor must be greater than zero. This value is not used.";
  return null;
}

export function unionNotice(state: DashboardState) {
  if (state.laborClass !== "Union" || unionScaleForMarket(state.market)) return null;
  return "Verified union rate unavailable.";
}

export function withLaborClass(state: DashboardState, laborClass: string): DashboardState {
  const scale = laborClass === "Union" ? unionScaleForMarket(state.market) : null;
  if (scale && state.rateStatus !== "custom") return applyUnionScale(state, scale.id);
  return { ...state, laborClass };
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
  const scale = state.laborClass === "Union" ? unionScaleForMarket(state.market) : null;
  const wage = blendedWage(state.positions);
  let warning: string | null = null;
  let unavailable: string | null = null;
  let apply: "union" | "open-shop" | null = null;
  if (state.laborClass === "Union") {
    if (!scale) {
      unavailable = "Verified rate unavailable.";
      warning = "No published roofers-union scale is stored for this market. The current wage was not replaced.";
    } else {
      const wageMatches = Math.abs(wage - scale.wage) < 0.001;
      const statusMatches = state.rateStatus === "published" || state.rateStatus === "verified";
      if (!(wageMatches && statusMatches)) {
        warning = `The current wage does not match ${scale.local}. It was not replaced.`;
        apply = "union";
      }
    }
  } else if (state.laborClass === "Prevailing Wage") {
    unavailable = "Verified rate unavailable.";
    warning = "No prevailing-wage rate is stored. The current wage was not replaced.";
  } else if (state.rateStatus === "published" || state.rateStatus === "verified") {
    warning = "The current wage came from another classification. It was not replaced.";
    apply = "open-shop";
  }
  return { source: status.detail, classification: state.laborClass, status: status.label, warning, unavailable, apply };
}

export function withMarket(state: DashboardState, market: string): DashboardState {
  const scale = state.laborClass === "Union" ? unionScaleForMarket(market) : null;
  if (scale && state.rateStatus !== "custom") return applyUnionScale({ ...state, market }, scale.id);
  return {
    ...state,
    market,
    rateStatus: state.laborClass === "Union" && !scale && state.rateStatus === "published" ? "custom" : state.rateStatus,
  };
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
    positions: state.positions.map((position) => ({ ...position, wage: entry.wage as number })),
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
  if (state.daysPerWeek != null && state.daysPerWeek > 0) return state.daysPerWeek;
  if (state.schedule === "4x10") return 4;
  if (state.schedule === "6x10") return 6;
  return 5;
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
  return SCHEDULES.find((item) => item.id === schedule)?.hours ?? null;
}

function emptyTravelSplit(): TravelSplit {
  return { driverWages: 0, passengerWages: 0, overtimePremium: 0, payrollBurden: 0, expenses: 0, otherWages: 0, total: 0 };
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
  const wage = blendedWage(state.positions);
  const lines = state.burdenLines?.length ? state.burdenLines : defaultBurdenLines();
  const regional = state.regional as number;
  const tax = { annualHours: num(state.annualHours), ytdWages: num(state.ytdWages) };
  const { percent, hourly, dollars } = crewBurdenSplit(state.positions, lines, tax);
  const burdenDollars = dollars;
  const burden = wage > 0 ? burdenDollars / wage : 0;
  const burdenedHourly = (wage + burdenDollars) * regional;
  const positionRates = state.positions.map((position) => {
    const priced = burdenForWage(lines, position.wage, regional, tax);
    return {
      id: position.id,
      role: position.role,
      headcount: Math.max(0, num(position.headcount)),
      wage: num(position.wage),
      burdenDollars: priced.burdenDollars,
      burdenPercent: priced.burdenPercent,
      burdenedRate: priced.burdenedRate,
    };
  });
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
    burdenOnOt: state.burdenOnOt,
    regional,
    supervisorDay: 0,
    crewSize: Math.max(counted, 1),
  };
  const pay = evaluate(model, state.ot, "base", "quote", false);
  let crewSquares = pay.production * counted;
  let straightCrewSquares = pay.pace * counted;
  let productionNote: string | null = null;
  if (state.productiveHours != null) {
    if (!(num(state.productiveHours) > 0) || !(pay.paidHours > 0)) {
      crewSquares = Number.NaN;
      straightCrewSquares = Number.NaN;
      productionNote = "Productive hours must be greater than zero. Cost per square was not calculated, and the entered value was not replaced.";
    } else {
      const scale = num(state.productiveHours) / pay.paidHours;
      const rawCrew = pay.production * counted;
      const rawStraight = pay.pace * counted;
      crewSquares = rawCrew * scale;
      straightCrewSquares = rawStraight * scale;
      if (scale > 1) productionNote = "Productive hours exceed paid hours. The crew-day cost was not increased.";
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

export function classifyPosition(position: Position, classification: RoleClass | ""): Position {
  if (!classification) return { id: position.id, role: position.role, headcount: position.headcount, wage: position.wage };
  return {
    ...position,
    classification,
    countsAsForeman: classification === "Foreman",
    countsAsProduction: classification !== "Foreman",
  };
}

/** Titles are not supervisory rules. Use countsAsForeman. */
export function isForemanRole(_role: string) {
  return false;
}

export function crewConstraintProblem(
  positions: Position[],
  constraints: CrewConstraints,
  isForeman: (position: Position) => boolean,
): string | null {
  const heads = headcountOf(positions);
  const foremen = positions.reduce((sum, position) => sum + (isForeman(position) ? Math.max(0, num(position.headcount)) : 0), 0);
  if (!(heads >= constraints.minCrew)) return `NOT ELIGIBLE. Crew size is ${heads}, below the minimum of ${constraints.minCrew}.`;
  if (heads > constraints.maxCrew) return `NOT ELIGIBLE. Crew size is ${heads}, above the maximum of ${constraints.maxCrew}.`;
  if (foremen < constraints.minForemen) return `NOT ELIGIBLE: SUPERVISION REQUIREMENT. This crew has ${foremen} ${foremen === 1 ? "foreman" : "foremen"}. The minimum is ${constraints.minForemen}.`;
  for (const required of constraints.required) {
    const count = positions.reduce((sum, position) => sum + (position.id === required.id ? Math.max(0, num(position.headcount)) : 0), 0);
    if (count < required.minHeadcount) return `NOT ELIGIBLE: SUPERVISION REQUIREMENT. ${required.role} falls to ${count}. At least ${required.minHeadcount} is required.`;
  }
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

function closestPreset(presets: CrewTemplate[], heads: number, direction: "smaller" | "larger") {
  const ranked = presets
    .map((preset) => ({ preset, heads: headcountOf(preset.positions) }))
    .filter((item) => (direction === "smaller" ? item.heads < heads && item.heads >= 1 : item.heads > heads))
    .sort((left, right) => (direction === "smaller" ? right.heads - left.heads : left.heads - right.heads));
  return ranked[0]?.preset ?? null;
}

function adjustCrew(positions: Position[], delta: number, constraints: CrewConstraints, isForeman: (position: Position) => boolean) {
  const next = positions.map((position) => ({ ...position }));
  const ordered = [...next].sort((left, right) => num(right.headcount) - num(left.headcount));
  if (delta > 0) {
    const host = ordered.find((position) => positionCountsAsProduction(position) && !isForeman(position)) ?? ordered.find((position) => !isForeman(position)) ?? ordered[0];
    if (!host) return null;
    host.headcount = num(host.headcount) + 1;
  } else {
    const host = ordered.find((position) => {
      if (!(num(position.headcount) > 0)) return false;
      const trial = next
        .map((item) => (item.id === position.id ? { ...item, headcount: num(item.headcount) - 1 } : item))
        .filter((item) => num(item.headcount) > 0);
      return headcountOf(trial) >= 1 && crewConstraintProblem(trial, constraints, isForeman) == null;
    });
    if (!host) return null;
    host.headcount = num(host.headcount) - 1;
  }
  const sized = next.filter((position) => num(position.headcount) > 0);
  return sized.length && crewConstraintProblem(sized, constraints, isForeman) == null ? sized : null;
}

function constraintCrew(preset: CrewTemplate | null, constraints: CrewConstraints, isForeman: (position: Position) => boolean) {
  if (!preset) return null;
  const positions = preset.positions.map((position) => ({ ...position }));
  return crewConstraintProblem(positions, constraints, isForeman) ? null : positions;
}

export function compareCrewSizes(
  state: DashboardState,
  presets: CrewTemplate[],
  assumption: { mode: "same" | "per-worker"; squaresPerWorker: number | null },
) {
  const confirmed = state.minForemenConfirmed === true || classificationConfirmed(state.positions);
  const requestedMinimum = state.minForemen == null ? 1 : num(state.minForemen);
  const minimumProblem = confirmed && (!Number.isInteger(requestedMinimum) || requestedMinimum < 0)
    ? "NOT ELIGIBLE: SUPERVISION REQUIREMENT. The minimum must be a whole number of 0 or more. The entered value was not used."
    : null;
  const minForemen = minimumProblem ? 0 : confirmed ? Math.max(0, requestedMinimum) : 0;
  const isForeman = (position: Position) => positionCountsAsForeman(position);
  const currentHeads = headcountOf(state.positions);
  const constraints: CrewConstraints = {
    minCrew: 1,
    maxCrew: Math.max(1, currentHeads + 1),
    minForemen,
    required: [],
  };
  const smallerPreset = constraintCrew(closestPreset(presets, currentHeads, "smaller"), constraints, isForeman);
  const largerPreset = constraintCrew(closestPreset(presets, currentHeads, "larger"), constraints, isForeman);
  const smallerCrew = smallerPreset ?? adjustCrew(state.positions, -1, constraints, isForeman);
  const largerCrew = largerPreset ?? adjustCrew(state.positions, 1, constraints, isForeman);
  const options: Array<{ id: CrewSizeId; title: string; positions: Position[] | null; blocked: string | null }> = [
    { id: "current", title: "Current crew", positions: state.positions.map((position) => ({ ...position })), blocked: null },
    {
      id: "smaller",
      title: "Smaller crew",
      positions: smallerCrew,
      blocked: smallerCrew ? null : constraints.minForemen > 0 ? `NOT ELIGIBLE: SUPERVISION REQUIREMENT. A smaller crew cannot meet the minimum of ${constraints.minForemen} ${constraints.minForemen === 1 ? "foreman" : "foremen"}.` : "No crew of this size can be built from the current positions.",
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
      laborHoursPerSq: Number.NaN,
      delta: Number.NaN,
      missing: minimumProblem ?? option.blocked ?? (assumptionStatus === "Missing" ? "Production assumption required." : "Production assumption required."),
      foremen: foremanCount(positions),
      productionWorkers: productionCount(positions),
      participation: participationSummary(option.positions ?? []),
      eligibility: (minimumProblem || option.blocked ? "NOT ELIGIBLE" : assumptionStatus === "Missing" && option.id !== "current" ? "PRODUCTION ASSUMPTION REQUIRED" : "NOT ELIGIBLE") as CrewSizeCard["eligibility"],
    };
    if (minimumProblem) return blank;
    if (!option.positions || production == null) return { ...blank, eligibility: option.blocked ? "NOT ELIGIBLE" : "PRODUCTION ASSUMPTION REQUIRED" };
    const eligibility = crewEligibility(positions, constraints, isForeman);
    if (eligibility.status !== "ELIGIBLE") return { ...blank, missing: eligibility.message, eligibility: "NOT ELIGIBLE" };
    const result = buildDashboard({ ...state, positions, crewProduction: production });
    if (!Number.isFinite(result.selfPerSq)) return { ...blank, production: result.crewSquares, missing: result.blocked ?? "This crew cannot be priced." };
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
  const classificationNote = confirmed
    ? ` Foreman minimum is ${minForemen}. A lead installer is not required to stay.`
    : " Role classifications are unconfirmed. The foreman minimum is not rejecting crews until a position is classified or the minimum is selected.";
  return { cards, assumption: assumptionText + classificationNote, disclaimer: "A lower cost that needs higher productivity per worker is not ranked. It is not an operational recommendation." };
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

export function withPaidHours(state: DashboardState, paid: number): DashboardState {
  const straight = hoursForSchedule(state.schedule) ?? num(state.hoursPerDay);
  if (!(paid > straight)) return { ...state, hoursPerDay: paid, ot: "base", otHours: 0, highOtHours: 0 };
  if (state.ot === "high") return { ...state, hoursPerDay: straight, highOtHours: paid - straight };
  return { ...state, hoursPerDay: straight, ot: "current", otHours: paid - straight };
}

function sensitivityState(state: DashboardState, factor: number): DashboardState {
  const baseline = num(state.crewProduction);
  if (state.holdCrewCost !== false) return { ...state, crewProduction: baseline * factor };
  const straight = hoursForSchedule(state.schedule) ?? num(state.hoursPerDay);
  const overtime = state.ot === "base" ? 0 : state.ot === "high" ? num(state.highOtHours) : num(state.otHours);
  return withPaidHours(state, (straight + overtime) * factor);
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
  "Payroll burden is the active scenario's burden profile, priced by the existing engine on each wage. Positions do not get a second burden formula.",
  "Travel, equipment, overtime, supervision pay, and the subcontract price stay on the active scenario.",
  "Saved scenarios are not changed until a configuration is applied to the one on screen.",
];

export function optimizerRequestFromState(state: DashboardState): OptimizerRequest {
  const heads = Math.max(1, headcountOf(state.positions));
  return {
    minCrew: heads,
    maxCrew: heads,
    minSupervisors: state.minForemenConfirmed === true || classificationConfirmed(state.positions) ? Math.max(0, num(state.minForemen ?? 1)) : 0,
    productivity: "fixed",
    fixedSquares: num(state.crewProduction) > 0 ? num(state.crewProduction) : null,
    squaresPerWorker: null,
    schedule: state.schedule,
    deployment: state.deployment,
    hoursPerDay: state.hoursPerDay,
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
  const supervisorIds = new Set(request.roles.filter((role) => role.supervisor).map((role) => role.id));
  const isForeman = (position: Position) => supervisorIds.has(position.id);
  const constraints: CrewConstraints = {
    minCrew: num(request.minCrew),
    maxCrew: num(request.maxCrew),
    minForemen: num(request.minSupervisors),
    required: [],
  };
  if (num(request.minSupervisors) > request.roles.filter((role) => role.supervisor).reduce((sum, role) => sum + Math.floor(num(role.maxHeadcount)), 0)) return empty("NOT ELIGIBLE: SUPERVISION REQUIREMENT. The positions marked as supervisors cannot cover the minimum. No crews were priced.");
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
  const hours = hoursForSchedule(request.schedule);
  const crews: OptimizedCrew[] = [];
  for (const headcounts of counts) {
    const positions = request.roles.map((role, index) => ({
      id: role.id,
      role: role.role || "Position",
      headcount: headcounts[index] ?? 0,
      wage: num(role.wage),
      ...(role.classification ? { classification: role.classification } : {}),
      ...(typeof role.countsAsForeman === "boolean" ? { countsAsForeman: role.countsAsForeman } : {}),
      ...(typeof role.countsAsProduction === "boolean" ? { countsAsProduction: role.countsAsProduction } : {}),
    }));
    const headcount = headcountOf(positions);
    const supervisors = request.roles.reduce((sum, role, index) => sum + (role.supervisor ? headcounts[index] ?? 0 : 0), 0);
    if (crewEligibility(positions, constraints, isForeman).status !== "ELIGIBLE") continue;
    const crewProduction = request.productivity === "per-worker" ? num(request.squaresPerWorker) * headcount : num(request.fixedSquares);
    const result = buildDashboard({
      ...state,
      positions,
      crewProduction,
      schedule: request.schedule,
      deployment: request.deployment,
      hoursPerDay: hours ?? num(request.hoursPerDay),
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
  if (!crews.length) return empty("No configuration met the crew size and supervisory coverage. None were priced.");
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
    next.positions = next.positions.map((position) => ({ ...position, wage: num(rate.value) }));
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
      return next;
    }
    next.crewProduction = num(rate.value);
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
  const regional = state.regional;
  if (regionalProblem(regional) || regional == null) return next;
  const wage = (rate.value / regional - hourly) / Math.max(0.0001, 1 + percent);
  next.positions = next.positions.map((position) => ({ ...position, wage: Math.max(0, wage) }));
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
    ...UNION_SCALES.map((scale) => ({
      id: `profile-${scale.id}`,
      name: scale.fringe === null ? `${scale.local} wage only` : `${scale.local} fringe package`,
      market: scale.market,
      laborClass: "Union",
      effectiveDate: scale.effective,
      source: scale.source,
      status: "published" as const,
      lines: burdenLinesForFringe(scale.fringe),
    })),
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
    wage: num(raw?.wage),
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
