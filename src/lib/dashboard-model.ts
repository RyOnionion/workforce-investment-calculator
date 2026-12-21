import { evaluate, type ModelInputs, type OtCase } from "./workforce.ts";

export type Deployment = "local" | "traveling" | "hybrid";
export type Schedule = "5x8" | "4x10" | "6x10" | "custom";
export type RateStatus = "verified" | "assumption" | "custom" | "published";
export type RateKind = "actual" | "estimating" | "production";

export type Position = { id: string; role: string; headcount: number; wage: number };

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
};

export type DashboardState = {
  market: string;
  laborClass: string;
  workType: string;
  schedule: Schedule;
  hoursPerDay: number;
  positions: Position[];
  burdenTax: number;
  burdenComp: number;
  burdenBenefits: number;
  burdenOther: number;
  regional: number;
  /** Straight-time squares for the whole crew, before overtime hours. */
  crewProduction: number;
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
};

export type CostPart = { label: string; self: number | null; sub: number | null };

export type DashboardResult = {
  headcount: number;
  blendedWage: number;
  burden: number;
  burdenedRate: number;
  selfPerSq: number;
  subPerSq: number;
  /** Subcontract minus self-perform. Positive means self-perform costs less. */
  advantage: number;
  cheaper: "self" | "sub" | "tie";
  decision: string;
  crewSquares: number;
  straightCrewSquares: number;
  breakEven: number;
  aboveBreakEven: boolean | null;
  productionGap: number | null;
  parts: CostPart[];
  selfDay: number;
  subDay: number;
  statusLabel: string;
  exclusionsApplied: boolean;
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
    burdenTax: 0,
    burdenComp: 0,
    burdenBenefits: 0,
    burdenOther: BURDENED / WAGE - 1,
    regional: 1,
    crewProduction: 16,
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
      source: "Existing model default. Not a verified GRG cost.",
      status: "assumption",
      kind: "estimating",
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
      source: "Midpoint of the $400–$500 quote band. Not a verified GRG cost.",
      status: "assumption",
      kind: "estimating",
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
  return Math.max(1, positions.reduce((sum, position) => sum + Math.max(0, num(position.headcount)), 0));
}

export function statusLabel(status: RateStatus) {
  if (status === "verified") return "Verified GRG rate";
  if (status === "published") return "Published union scale";
  if (status === "custom") return "Custom scenario rate";
  return "Estimating assumption";
}

function num(value: number) {
  return Number.isFinite(value) ? value : 0;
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

export function applyUnionScale(state: DashboardState, id: string): DashboardState {
  if (id === "baseline") {
    const baseline = defaultState();
    return {
      ...state,
      laborClass: "Open Shop",
      positions: baseline.positions.map((position) => ({ ...position })),
      burdenTax: 0,
      burdenComp: 0,
      burdenBenefits: 0,
      burdenOther: baseline.burdenOther,
      rateStatus: "assumption",
    };
  }
  const scale = UNION_SCALES.find((item) => item.id === id);
  if (!scale) return state;
  const fringe = scale.fringe === null ? 0 : scale.fringe / scale.wage;
  return {
    ...state,
    market: scale.market,
    laborClass: "Union",
    positions: state.positions.map((position) => ({ ...position, wage: scale.wage })),
    burdenTax: 0,
    burdenComp: 0,
    burdenBenefits: 0,
    burdenOther: fringe,
    rateStatus: "published",
  };
}

export function hoursForSchedule(schedule: Schedule) {
  return SCHEDULES.find((item) => item.id === schedule)?.hours ?? null;
}

export function buildDashboard(state: DashboardState): DashboardResult {
  const heads = headcountOf(state.positions);
  const wage = blendedWage(state.positions);
  const burden = Math.max(0, num(state.burdenTax) + num(state.burdenComp) + num(state.burdenBenefits) + num(state.burdenOther));
  const regional = num(state.regional) || 1;
  const perMan = Math.max(0.05, num(state.crewProduction) / heads);
  const model: ModelInputs = {
    burdenedRate: wage * (1 + burden),
    hoursPerDay: Math.max(0.5, num(state.hoursPerDay) || 8),
    production: perMan,
    conservativeProd: perMan,
    aggressiveProd: perMan,
    otherOverhead: 0,
    subLow: num(state.subRate),
    subHigh: num(state.subRate),
    hiddenCost: num(state.hiddenCost),
    crewBaseWage: wage,
    crewBurden: burden,
    otHours: Math.max(0, num(state.otHours)),
    otMultiplier: num(state.otMultiplier) || 1.5,
    highOtHours: Math.max(0, num(state.highOtHours)),
    burdenOnOt: state.burdenOnOt,
    regional,
    supervisorDay: 0,
    crewSize: heads,
  };
  const pay = evaluate(model, state.ot, "base", "quote", false);
  const crewSquares = Math.max(0.05, pay.production * heads);
  const straightCrewSquares = Math.max(0.05, pay.pace * heads);
  const laborCrew = pay.manDay * heads;
  const directCrew = (wage * regional * pay.regularHours + pay.otWage) * heads;
  const burdenCrew = laborCrew - directCrew;
  const factor = deploymentFactor(state);
  const burdenedHourly = wage * (1 + burden) * regional;
  const travelCrew =
    factor *
    (Math.max(0, num(state.lodging)) * heads +
      Math.max(0, num(state.perDiem)) * heads +
      Math.max(0, num(state.mileage)) +
      Math.max(0, num(state.vehicles)) +
      Math.max(0, num(state.mobilization)) +
      Math.max(0, num(state.paidTravelHours)) * heads * burdenedHourly);
  const equipCrew =
    Math.max(0, num(state.equipRental)) +
    Math.max(0, num(state.equipOwnership)) +
    Math.max(0, num(state.equipFuel)) +
    Math.max(0, num(state.equipMaintenance));
  const selfSuperCrew = Math.max(0, num(state.selfSupervision));
  const subSuperCrew = Math.max(0, num(state.subSupervision));
  const excludedPerSq = state.includeExclusions
    ? Math.max(0, num(state.hiddenCost)) +
      Math.max(0, num(state.subMobilization)) +
      Math.max(0, num(state.subEquipment)) +
      Math.max(0, num(state.subOversight)) +
      Math.max(0, num(state.subContingency))
    : 0;
  const overhead = num(state.otherOverhead);
  const consumables = Math.max(0, num(state.consumables));
  const selfPerSq = (laborCrew + travelCrew + equipCrew + selfSuperCrew) / crewSquares + consumables + overhead;
  const subPerSq = num(state.subRate) + subSuperCrew / crewSquares + excludedPerSq;
  const advantage = subPerSq - selfPerSq;
  const cheaper: DashboardResult["cheaper"] = Math.abs(advantage) < 0.005 ? "tie" : advantage > 0 ? "self" : "sub";
  const decision =
    cheaper === "tie"
      ? "Self-performing and subcontracting cost the same per square."
      : cheaper === "self"
        ? `Self-performing is ${moneyPlain(advantage)}/SQ less expensive.`
        : `Subcontracting is ${moneyPlain(Math.abs(advantage))}/SQ less expensive.`;
  const fixed = laborCrew + travelCrew + equipCrew + selfSuperCrew - subSuperCrew;
  const denom = num(state.subRate) + excludedPerSq - consumables - overhead;
  let breakEven = Number.POSITIVE_INFINITY;
  if (fixed <= 0) breakEven = 0;
  else if (denom > 0.0001) breakEven = fixed / denom;
  const aboveBreakEven = Number.isFinite(breakEven) ? crewSquares > breakEven + 0.01 : null;
  const excludedRest =
    Math.max(0, num(state.hiddenCost)) +
    Math.max(0, num(state.subMobilization)) +
    Math.max(0, num(state.subOversight)) +
    Math.max(0, num(state.subContingency));
  const grgEquipment = Math.max(0, num(state.subEquipment));
  const per = (crew: number) => crew / crewSquares;

  return {
    headcount: heads,
    blendedWage: wage,
    burden,
    burdenedRate: burdenedHourly,
    selfPerSq,
    subPerSq,
    advantage,
    cheaper,
    decision,
    crewSquares,
    straightCrewSquares,
    breakEven,
    aboveBreakEven,
    productionGap: Number.isFinite(breakEven) ? crewSquares - breakEven : null,
    selfDay: selfPerSq * crewSquares,
    subDay: subPerSq * crewSquares,
    statusLabel: statusLabel(state.rateStatus),
    exclusionsApplied: state.includeExclusions,
    parts: [
      { label: "Direct labor", self: per(directCrew), sub: null },
      { label: "Payroll burden", self: per(burdenCrew), sub: null },
      { label: "Travel", self: per(travelCrew), sub: null },
      { label: "Equipment", self: per(equipCrew) + consumables, sub: grgEquipment > 0 ? grgEquipment : null },
      { label: "Supervision", self: per(selfSuperCrew), sub: per(subSuperCrew) },
      { label: "Subcontract labor", self: null, sub: num(state.subRate) },
      { label: "Excluded costs", self: null, sub: excludedRest },
      { label: "Other overhead", self: overhead, sub: null },
    ],
  };
}

function moneyPlain(value: number) {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2, minimumFractionDigits: 2 });
}

export type SavedScenario = { id: string; name: string; savedAt: string; state: DashboardState };

export function referenceScenarios(): SavedScenario[] {
  const base = defaultState();
  const stamp = "baseline";
  return [
    { id: "ref-local", name: "Local GRG workforce", savedAt: stamp, state: { ...base, deployment: "local" } },
    { id: "ref-travel", name: "Traveling GRG workforce", savedAt: stamp, state: { ...base, deployment: "traveling" } },
    { id: "ref-sub", name: "Subcontractor", savedAt: stamp, state: { ...base, deployment: "local" } },
  ];
}

export function applyRate(state: DashboardState, rate: LibraryRate): DashboardState {
  const next: DashboardState = { ...state, positions: state.positions.map((position) => ({ ...position })), rateStatus: rate.status };
  if (rate.kind === "production") {
    const crew = rate.unit.includes("man") ? rate.value * headcountOf(state.positions) : rate.value;
    next.crewProduction = Math.max(0.25, crew);
    return next;
  }
  if (rate.unit.includes("SQ")) {
    next.subRate = rate.value;
    return next;
  }
  const burden = Math.max(0, state.burdenTax + state.burdenComp + state.burdenBenefits + state.burdenOther);
  const regional = state.regional || 1;
  const wage = rate.value / ((1 + burden) * regional);
  next.positions = next.positions.map((position) => ({ ...position, wage }));
  return next;
}

export function crewName(templates: CrewTemplate[], positions: Position[]) {
  const key = JSON.stringify(positions.map((position) => [position.role, position.headcount, position.wage]));
  const match = templates.find((template) => JSON.stringify(template.positions.map((position) => [position.role, position.headcount, position.wage])) === key);
  return match?.name ?? "Custom crew";
}
