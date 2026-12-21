export type OtCase = "base" | "current" | "high";
export type ProdCase = "conservative" | "base" | "aggressive";
export type SubBasis = "quote" | "true";

export type ModelInputs = {
  burdenedRate: number;
  hoursPerDay: number;
  production: number;
  conservativeProd: number;
  aggressiveProd: number;
  otherOverhead: number;
  subLow: number;
  subHigh: number;
  hiddenCost: number;
  crewBaseWage: number;
  crewBurden: number;
  otHours: number;
  otMultiplier: number;
  highOtHours: number;
  /** Apply the same burden percent to overtime wages. */
  burdenOnOt: boolean;
  regional: number;
  /** One supervisor for the crew, per day. */
  supervisorDay: number;
  /** Installers who share that supervisor day. */
  crewSize: number;
};

export const defaultInputs: ModelInputs = {
  burdenedRate: 44.5,
  hoursPerDay: 8,
  production: 2,
  conservativeProd: 1.5,
  aggressiveProd: 2.5,
  otherOverhead: 1,
  subLow: 400,
  subHigh: 500,
  hiddenCost: 45.7624,
  crewBaseWage: 37.75,
  crewBurden: 0.5,
  otHours: 2,
  otMultiplier: 1.5,
  highOtHours: 4,
  burdenOnOt: true,
  regional: 1,
  supervisorDay: 500,
  crewSize: 8,
};

export type DayPay = {
  rate: number;
  regularHours: number;
  otHours: number;
  paidHours: number;
  straightCost: number;
  otWage: number;
  otBurden: number;
  manDay: number;
  note: string;
};

export type CaseResult = DayPay & {
  production: number;
  subMid: number;
  compareRate: number;
  wagePerSq: number;
  allIn: number;
  trueSub: number;
  quotedCompare: number;
  trueCompare: number;
  premiumQuote: number;
  premiumTrue: number;
  breakEvenQuote: number;
  breakEvenTrue: number;
  winAbove: number;
  /** Squares per straight-time day, before overtime hours. */
  pace: number;
  supervisorPerSq: number;
  recommendation: "FAVORABLE" | "NEUTRAL" | "NOT FAVORABLE";
};

export function hourPhrase(n: number) {
  const value = Math.max(0, finite(n));
  const digits = Math.abs(value % 1) > 0.001 ? 1 : 0;
  const text = value.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });
  return `${text} ${Math.abs(value - 1) < 0.001 ? "hour" : "hours"}`;
}

function finite(n: number, fallback = 0) {
  return Number.isFinite(n) ? n : fallback;
}

function clampPos(n: number, floor = 0.01) {
  return Number.isFinite(n) && n > floor ? n : floor;
}

export function companyRate(inputs: ModelInputs) {
  return finite(inputs.burdenedRate) * finite(inputs.regional, 1);
}

function payDay(
  regularHours: number,
  otHours: number,
  straightRate: number,
  otWageRate: number,
  burden: number,
  burdenOnOt: boolean,
  note: string,
): DayPay {
  const reg = Math.max(0, finite(regularHours));
  const ot = Math.max(0, finite(otHours));
  const straightCost = straightRate * reg;
  const otWage = ot * otWageRate;
  const otBurden = burdenOnOt ? otWage * Math.max(0, finite(burden)) : 0;
  const manDay = straightCost + otWage + otBurden;
  const paidHours = reg + ot;
  const rate = paidHours > 0 ? manDay / paidHours : straightRate;
  return { rate, regularHours: reg, otHours: ot, paidHours, straightCost, otWage, otBurden, manDay, note };
}

/** Straight time on the company burdened rate. Overtime hours are not paid. */
export function baseDay(inputs: ModelInputs): DayPay {
  return payDay(
    inputs.hoursPerDay,
    0,
    companyRate(inputs),
    0,
    0,
    false,
    "Straight time is the company burdened rate times the regional multiplier, for the scheduled hours only.",
  );
}

/**
 * Current overtime: premium is on the crew base wage.
 * Burden on those hours is applied once when the switch is on.
 * The man-day is every dollar paid, not the blended rate times 8.
 */
export function currentOtDay(inputs: ModelInputs): DayPay {
  const ot = Math.max(0, finite(inputs.otHours));
  if (ot <= 0) return baseDay(inputs);
  const base = finite(inputs.crewBaseWage) * finite(inputs.regional, 1);
  const burden = finite(inputs.crewBurden);
  return payDay(
    inputs.hoursPerDay,
    ot,
    base * (1 + burden),
    base * finite(inputs.otMultiplier, 1.5),
    burden,
    inputs.burdenOnOt,
    `${hourPhrase(ot)} of overtime, priced on the crew base wage and scaled by the regional multiplier. Burden is added once when that switch is on.`,
  );
}

/**
 * High overtime: extra hours are priced on the already-burdened crew rate,
 * then burden is applied again when the switch is on.
 */
export function highOtDay(inputs: ModelInputs): DayPay {
  const ot = Math.max(0, finite(inputs.highOtHours));
  const base = finite(inputs.crewBaseWage) * finite(inputs.regional, 1);
  const burden = finite(inputs.crewBurden);
  const typical = base * (1 + burden);
  if (ot <= 0 || typical <= 0) return baseDay(inputs);
  return payDay(
    inputs.hoursPerDay,
    ot,
    typical,
    typical * finite(inputs.otMultiplier, 1.5),
    burden,
    inputs.burdenOnOt,
    `${hourPhrase(ot)} of overtime, priced on the crew’s already-burdened rate and scaled by the regional multiplier. Burden is applied again when that switch is on.`,
  );
}

export function dayPay(inputs: ModelInputs, ot: OtCase): DayPay {
  if (ot === "high") return highOtDay(inputs);
  if (ot === "current") return currentOtDay(inputs);
  return baseDay(inputs);
}

export function scenarioRate(inputs: ModelInputs, ot: OtCase) {
  return dayPay(inputs, ot).rate;
}

export function scenarioProduction(inputs: ModelInputs, prod: ProdCase) {
  if (prod === "conservative") return clampPos(inputs.conservativeProd);
  if (prod === "aggressive") return clampPos(inputs.aggressiveProd);
  return clampPos(inputs.production);
}

export function evaluate(
  inputs: ModelInputs,
  ot: OtCase,
  prod: ProdCase,
  basis: SubBasis,
  crewSupervisor = false,
): CaseResult {
  const pay = dayPay(inputs, ot);
  const pace = scenarioProduction(inputs, prod);
  const straightHours = Math.max(pay.regularHours, 0.01);
  const production = pace * (pay.paidHours / straightHours);
  const crew = Math.max(1, finite(inputs.crewSize, 8));
  const supervisorPerMan = Math.max(0, finite(inputs.supervisorDay)) / crew;
  const supervisorPerSq = supervisorPerMan / production;
  const onCrew = supervisorPerMan > 0 && crewSupervisor;
  const crewSuper = onCrew ? supervisorPerMan : 0;
  const subSuper = onCrew ? 0 : supervisorPerMan;
  const overhead = finite(inputs.otherOverhead);
  const wagePerSq = pay.manDay / production;
  const allIn = wagePerSq + crewSuper / production + overhead;
  const subMid = (finite(inputs.subLow) + finite(inputs.subHigh)) / 2;
  const trueSub = subMid + finite(inputs.hiddenCost);
  const quotedCompare = subMid + subSuper / production;
  const trueCompare = trueSub + subSuper / production;
  const compareRate = basis === "true" ? trueCompare : quotedCompare;
  const premiumQuote = quotedCompare - allIn;
  const premiumTrue = trueCompare - allIn;
  const gap = basis === "true" ? premiumTrue : premiumQuote;

  const breakEven = (price: number) => {
    const denom = price - overhead;
    const dayCost = pay.manDay + crewSuper - subSuper;
    if (!(denom > 0) || !(dayCost > 0)) return Number.POSITIVE_INFINITY;
    return dayCost / denom;
  };

  const close = 5;
  let recommendation: CaseResult["recommendation"] = "NEUTRAL";
  if (gap > close) recommendation = "FAVORABLE";
  else if (gap < -close) recommendation = "NOT FAVORABLE";

  return {
    ...pay,
    production,
    subMid,
    compareRate,
    wagePerSq,
    allIn,
    trueSub,
    quotedCompare,
    trueCompare,
    premiumQuote,
    premiumTrue,
    breakEvenQuote: breakEven(subMid),
    breakEvenTrue: breakEven(trueSub),
    winAbove: basis === "true" ? allIn - finite(inputs.hiddenCost) : allIn,
    pace,
    supervisorPerSq,
    recommendation,
  };
}

export const PRESETS: {
  id: string;
  label: string;
  ot: OtCase;
  prod: ProdCase;
  basis: SubBasis;
}[] = [
  { id: "base", label: "Base", ot: "base", prod: "base", basis: "quote" },
  { id: "current", label: "Current OT", ot: "current", prod: "base", basis: "quote" },
  { id: "high", label: "High OT", ot: "high", prod: "base", basis: "quote" },
  { id: "cons", label: "Conservative", ot: "base", prod: "conservative", basis: "quote" },
  { id: "aggr", label: "Aggressive", ot: "base", prod: "aggressive", basis: "quote" },
  { id: "true", label: "True cost", ot: "base", prod: "base", basis: "true" },
  { id: "stress", label: "Stress", ot: "high", prod: "conservative", basis: "quote" },
];
