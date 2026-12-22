import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyBurdenProfile, applyCrewCount, applyFederalWageBases, applyHoursProduction, applyManualUnion, applyProjectOverrides, applyRate, applyRateProfile, applySchedule, applyUnionScale, assumptionStatus, blendedWage, buildDashboard, burdenWarnings, burdenLinesForFringe, chargeableWage, classifyPosition, classificationConfirmed, compareCrewSizes, compareRateVersions, compareScenarios, defaultBurdenProfiles, defaultCrews, defaultLibrary, defaultRateProfiles, defaultState, editSubAmount, explainCostGap, foremanCount, headcountOf, hoursProductionMatrix, includedCostLabels, keepRetiredCosts, MIN_LABOR_RATE, modelProject, normalizeState, optimizeCrews, optimizerRequestFromState, positionCountsAsForeman, productionSensitivity, projectSizeFromField, projectSizeFromSlider, QUICK_BURDEN, rateFlag, rateTransparency, referenceScenarios, removeRetiredDefaults, scenarioProblems, scheduleSummary, selectLaborClass, selectMarket, selectWorkType, sensitivityNarrative, strategySlices, subcontractTransparency, unconfirmedRetiredCosts, updateSubLine, withCrewSize, withLaborClass, withMarket, withPaidHours, withUniformWage, withWorkerProduction, wagesAreUniform, withoutUnionAssumptions } from "./dashboard-model.ts";

describe("fixed labor rate", () => {
  it("prices $45 as the full rate with no payroll burden", () => {
    const state = defaultState();
    const result = buildDashboard(state);
    const project = modelProject(state, 500);
    assert.equal(MIN_LABOR_RATE, 45);
    assert.equal(QUICK_BURDEN, 0);
    assert.equal(result.burden, 0);
    assert.equal(result.burdenedRate, 45);
    assert.equal(result.selfDay, 2880);
    assert.equal(result.selfPerSq, 180);
    assert.equal(result.crewSquares, 16);
    assert.equal(project.inHouse.productionDays, 31.25);
    assert.equal(project.inHouse.paidLaborHours, 2000);
    assert.equal(project.inHouse.total, 90000);
    assert.equal(project.inHouse.perSq, 180);
    assert.equal(project.inHouse.lines.find((line) => line.id === "burden")?.total, 0);
    assert.equal(state.subRate, 175);
    assert.equal(state.subSupervision, 0);
    assert.equal(state.hiddenCost, 0);
    assert.equal(state.perDiem, 0);
    assert.equal(state.otherOverhead, 0);
    assert.equal(state.selfSupervision, 0);
    assert.equal(state.projectQuantity, 500);
    assert.equal(project.subcontract.total, 87500);
    assert.equal(project.subcontract.perSq, 175);
    assert.equal(project.difference, -2500);
    assert.equal(project.lower, "sub");
  });

  it("rejects a labor rate below $45 and applies overtime to the selected rate", () => {
    const state = defaultState();
    assert.equal(withUniformWage(state, 40), state);
    const fifty = withUniformWage(state, 50);
    const sixty = withUniformWage(state, 60);
    assert.equal(buildDashboard(fifty).selfDay, 3200);
    assert.equal(modelProject(fifty, 500).inHouse.total, 100000);
    assert.equal(buildDashboard(sixty).selfPerSq, 240);
    const ten = withPaidHours(state, 10);
    const day = buildDashboard(ten);
    assert.equal(day.crewSquares, 16);
    assert.equal(day.dayParts.straightWages, 2880);
    assert.equal(day.dayParts.straightBurden, 0);
    assert.equal(day.dayParts.overtime, 1080);
    assert.equal(day.selfDay, 3960);
    assert.equal(modelProject(ten, 500).inHouse.total, 123750);
    assert.equal(modelProject(state, 250).inHouse.total, 45000);
    assert.equal(modelProject(state, 1000).inHouse.total, 180000);
    const loaded = normalizeState({ positions: [{ id: "installers", role: "Installer", headcount: 8, wage: 30 }], burdenOther: 0.4 });
    assert.equal(loaded.positions[0].wage, 45);
    assert.equal(buildDashboard(loaded).burden, 0);
    assert.equal(chargeableWage(12), 45);
  });
});

describe("workforce iq dashboard", () => {
  it("keeps the straight-time quote comparison from the existing model", () => {
    const result = buildDashboard(defaultState());
    assert.equal(QUICK_BURDEN, 0);
    assert.equal(result.burden, 0);
    assert.equal(result.burdenedRate, 45);
    assert.equal(result.selfPerSq, 180);
    assert.equal(result.subPerSq, 175);
    assert.equal(result.cheaper, "sub");
    assert.equal(result.statusLabel, "Estimating assumption");
  });

  it("changes crew size and a uniform wage without moving production", () => {
    const start = defaultState();
    const mixed = {
      ...start,
      positions: [
        { id: "f", role: "Foreman", headcount: 1, wage: 40 },
        { id: "i", role: "Installer", headcount: 7, wage: 30 },
      ],
      crewProduction: 16,
    };
    assert.equal(wagesAreUniform(mixed.positions), false);
    const sized = withCrewSize(mixed, 6);
    assert.equal(sized.positions[0].wage, 40);
    assert.equal(sized.positions[1].wage, 30);
    assert.equal(sized.positions[0].headcount + sized.positions[1].headcount, 6);
    assert.equal(sized.crewProduction, 16);
    assert.equal(mixed.positions[1].headcount, 7);
    const refused = withUniformWage(sized, 32);
    assert.equal(refused, sized);
    const flat = withUniformWage(sized, 50);
    assert.equal(wagesAreUniform(flat.positions), true);
    assert.ok(flat.positions.every((position) => position.wage === 50));
    assert.equal(flat.positions[0].headcount + flat.positions[1].headcount, 6);
    assert.equal(flat.crewProduction, 16);
    assert.equal(sized.positions[0].wage, 40);
    const priced = buildDashboard(flat);
    assert.ok(Math.abs(priced.blendedWage - 50) < 0.001);
    assert.equal(priced.burden, 0);
    assert.ok(Math.abs(priced.burdenedRate - 50) < 0.01);
    assert.equal(priced.crewSquares, 16);
    const hours = { ...flat, hoursPerDay: 10, ot: "current" as const, otHours: 2 };
    assert.equal(buildDashboard(hours).crewSquares, 16);
    assert.ok(buildDashboard(hours).selfDay > priced.selfDay);
  });

  it("builds the day's squares from men times squares per man and leaves hours on the cost", () => {
    const start = defaultState();
    const more = applyCrewCount(start, 10, "man");
    assert.equal(headcountOf(more.positions), 10);
    assert.equal(more.crewProduction, 20);
    const held = applyCrewCount(start, 10, "day");
    assert.equal(headcountOf(held.positions), 10);
    assert.equal(held.crewProduction, 16);
    const longer = withPaidHours(more, 10);
    assert.equal(longer.crewProduction, 20);
    const priced = buildDashboard(longer);
    const straight = priced.dayParts.straightWages + priced.dayParts.straightBurden;
    const withOt = straight + priced.dayParts.overtime;
    assert.ok(priced.dayParts.overtime > 1000);
    assert.ok(Math.abs(straight - 3600) < 1);
    assert.ok(Math.abs(withOt + priced.dayParts.overhead * priced.crewSquares - priced.selfDay) < 0.05);
  });

  it("weights wages by headcount", () => {
    assert.equal(
      blendedWage([
        { id: "a", role: "A", headcount: 1, wage: 10 },
        { id: "b", role: "B", headcount: 3, wage: 20 },
      ]),
      17.5,
    );
  });

  it("moves the burdened rate when crew wages change", () => {
    const base = buildDashboard(defaultState());
    const state = defaultState();
    const raised = buildDashboard({
      ...state,
      positions: state.positions.map((position) => ({ ...position, wage: position.wage + 2 })),
    });
    assert.ok(raised.burdenedRate > base.burdenedRate + 1);
    assert.ok(raised.selfPerSq > base.selfPerSq);
  });

  it("adds per diem for a traveling crew only when a per diem is entered", () => {
    const local = buildDashboard(defaultState());
    const travelPlain = buildDashboard({ ...defaultState(), deployment: "traveling" });
    assert.equal(defaultState().perDiem, 0);
    assert.ok(Math.abs(travelPlain.selfPerSq - local.selfPerSq) < 0.001);
    const travel = buildDashboard({ ...defaultState(), deployment: "traveling", perDiem: 50 });
    const hybrid = buildDashboard({ ...defaultState(), deployment: "hybrid", perDiem: 50 });
    assert.ok(Math.abs(travel.selfPerSq - local.selfPerSq - (50 * 8) / 16) < 0.02);
    assert.ok(Math.abs(hybrid.selfPerSq - local.selfPerSq - (50 * 8) / 32) < 0.02);
    assert.ok(Math.abs(local.subPerSq - travel.subPerSq) < 0.001);
  });

  it("puts the default pace below break-even when the subcontract price is lower", () => {
    const result = buildDashboard(defaultState());
    assert.equal(result.crewSquares, 16);
    assert.ok(result.breakEven > result.crewSquares);
    assert.equal(result.aboveBreakEven, false);
    assert.ok(result.productionGap !== null && result.productionGap < 0);
    const higherQuote = buildDashboard({ ...defaultState(), subRate: 450 });
    assert.ok(higherQuote.breakEven < higherQuote.crewSquares);
    assert.equal(higherQuote.aboveBreakEven, true);
  });

  it("does not double-count supervision or exclusions", () => {
    const withSelf = buildDashboard({ ...defaultState(), selfSupervision: 400 });
    const base = buildDashboard(defaultState());
    assert.ok(withSelf.selfPerSq > base.selfPerSq);
    assert.ok(Math.abs(withSelf.subPerSq - base.subPerSq) < 0.001);
    const withExclusions = buildDashboard({ ...defaultState(), includeExclusions: true, hiddenCost: 45.7624 });
    assert.ok(Math.abs(withExclusions.subPerSq - base.subPerSq - 45.7624) < 0.02);
    const untouched = buildDashboard({ ...defaultState(), includeExclusions: true });
    assert.ok(Math.abs(untouched.subPerSq - base.subPerSq) < 0.001);
    assert.ok(Math.abs(withExclusions.selfPerSq - base.selfPerSq) < 0.001);
  });

  it("prices a foreman as ordinary crew labor and leaves company supervision separate", () => {
    const fresh = defaultState();
    assert.equal(buildDashboard(fresh).burdenedRate, 45);
    const state = {
      ...fresh,
      otherOverhead: 0,
      consumables: 0,
      selfSupervision: 500,
      positions: [
        { id: "f", role: "Foreman", headcount: 1, wage: 40 },
        { id: "i", role: "Installer", headcount: 3, wage: 30 },
      ],
      crewProduction: 16,
    };
    const withForeman = buildDashboard(state);
    const withoutForeman = buildDashboard({ ...state, positions: [state.positions[1]] });
    const foremanDay = 45 * 8;
    assert.ok(Math.abs(withForeman.selfDay - withoutForeman.selfDay - foremanDay) < 0.05);
    assert.equal(withForeman.crewSquares, 16);
    assert.equal(withoutForeman.crewSquares, 16);
    const supervision = withForeman.parts.find((part) => part.label === "Supervision")?.self ?? 0;
    const supervisionWithout = withoutForeman.parts.find((part) => part.label === "Supervision")?.self ?? 0;
    assert.ok(Math.abs(supervision - 500 / 16) < 0.001);
    assert.ok(Math.abs(supervisionWithout - supervision) < 0.001);
    const labor = withForeman.parts.find((part) => part.label === "Labor cost")?.self ?? 0;
    assert.ok(labor > 0);
    assert.ok(Math.abs(labor * 16 - 45 * 4 * 8) < 0.05);
    const noForeman = compareCrewSizes({ ...state, positions: [{ id: "i", role: "Installer", headcount: 4, wage: 30 }], minForemen: 2, minForemenConfirmed: true }, [], { mode: "same", squaresPerWorker: null });
    assert.equal(noForeman.cards[0].eligibility, "ELIGIBLE");
    assert.equal(noForeman.cards[0].production, 16);
    assert.equal(noForeman.cards[1].production, 16);
    assert.ok(Math.abs(noForeman.cards[0].selfPerSq - buildDashboard({ ...state, positions: noForeman.cards[0].positions }).selfPerSq) < 0.001);
    const saved = normalizeState(state);
    assert.equal(saved.positions[0].role, "Foreman");
    assert.equal(saved.positions[0].wage, 45);
    assert.equal(saved.selfSupervision, 500);
    assert.equal(saved.crewProduction, 16);
    assert.ok(Math.abs(buildDashboard(saved).selfPerSq - withForeman.selfPerSq) < 0.001);
  });

  it("applies a library rate only when asked", () => {
    const [estimating] = defaultLibrary();
    const changed = applyRate(defaultState(), { ...estimating, value: 60, status: "verified" });
    assert.equal(changed.rateStatus, "verified");
    assert.ok(Math.abs(buildDashboard(changed).burdenedRate - 60) < 0.05);
    assert.equal(buildDashboard(defaultState()).burdenedRate, 45);
  });

  it("loads the Chicago roofers package without marking it a verified company rate", () => {
    const chicago = buildDashboard(applyUnionScale(defaultState(), "chicago-local-11"));
    assert.ok(Math.abs(chicago.blendedWage - 53.75) < 0.001);
    assert.ok(Math.abs(chicago.burdenedRate - 53.75) < 0.02);
    assert.equal(chicago.burden, 0);
    assert.equal(chicago.statusLabel, "Saved rate");
    const dallas = buildDashboard(applyUnionScale(defaultState(), "dallas-local-123"));
    assert.equal(dallas.burdenedRate, 45);
    assert.equal(dallas.burden, 0);
  });

  it("does not scale crew squares when overtime hours are paid", () => {
    const base = buildDashboard(defaultState());
    const result = buildDashboard({ ...defaultState(), ot: "current", otHours: 2 });
    assert.equal(result.crewSquares, 16);
    assert.equal(result.straightCrewSquares, 16);
    assert.ok(result.selfDay > base.selfDay);
    assert.match(result.productionNote ?? "", /does not change/);
  });

  it("prices each position and weights the blended burdened rate", () => {
    const state = defaultState();
    state.burdenLines = state.burdenLines.map((line) => (line.id === "other" ? { ...line, excluded: true } : line.id === "benefits-health" ? { ...line, basis: "hourly", hourly: 4 } : line));
    state.positions = [
      { id: "foreman", role: "Foreman", headcount: 1, wage: 40 },
      { id: "installer", role: "Installer", headcount: 3, wage: 30 },
    ];
    const result = buildDashboard(state);
    assert.equal(result.positionRates[0].burdenedRate, 45);
    assert.equal(result.positionRates[1].burdenedRate, 45);
    assert.equal(result.burdenedRate, 45);
    assert.equal(result.burden, 0);
  });

  it("leaves an excluded line out of the rate", () => {
    const state = defaultState();
    state.burdenLines = state.burdenLines.map((line) => (line.group === "other" ? { ...line, excluded: true } : line));
    const result = buildDashboard(state);
    assert.equal(result.burdenedRate, 45);
    assert.equal(result.burden, 0);
    assert.equal(burdenWarnings(state.burdenLines).length, 0);
  });

  it("warns when detailed lines sit on top of the other-cost bucket", () => {
    const lines = defaultState().burdenLines.map((line) => (line.id === "tax-ss" ? { ...line, percent: 0.062 } : line.id === "other" ? { ...line, percent: 0.4 } : line));
    assert.equal(burdenWarnings(lines).length, 1);
  });

  it("keeps an older saved burden percent when the scenario has no lines", () => {
    const legacy = defaultState();
    const { burdenLines, ...rest } = legacy;
    const restored = normalizeState({ ...rest, burdenTax: 0.05, burdenOther: 0.1, burdenLines: undefined });
    const result = buildDashboard(restored);
    assert.equal(result.burden, 0);
    assert.equal(result.burdenedRate, 45);
    assert.ok(burdenLines);
  });

  it("applies a fringe package without adding it to the labor rate", () => {
    const profile = {
      id: "fringe-check",
      name: "Fringe check",
      market: "Chicago",
      laborClass: "Open Shop",
      effectiveDate: "2026-06-01",
      source: "Test only. Not offered in the app.",
      status: "assumption" as const,
      lines: burdenLinesForFringe(33.17),
    };
    const result = buildDashboard(applyBurdenProfile({ ...defaultState(), positions: defaultState().positions.map((position) => ({ ...position, wage: 53.75 })) }, profile));
    assert.ok(Math.abs(result.burdenedRate - 53.75) < 0.02);
    assert.equal(result.burden, 0);
    assert.equal(defaultLibrary().some((rate) => rate.id.startsWith("union-")), false);
    assert.equal(defaultBurdenProfiles().some((item) => item.id.includes("chicago")), false);
    assert.deepEqual(withoutUnionAssumptions([{ id: "union-chicago-local-11" }, { id: "est-sub" }]).map((item) => item.id), ["est-sub"]);
  });

  it("keeps the cost rows in the same unit as the totals", () => {
    const result = buildDashboard(defaultState());
    const self = result.parts.reduce((sum, part) => sum + (part.self ?? 0), 0);
    const sub = result.parts.reduce((sum, part) => sum + (part.sub ?? 0), 0);
    assert.ok(Math.abs(self - result.selfPerSq) < 0.02, String(self));
    assert.ok(Math.abs(sub - result.subPerSq) < 0.02, String(sub));
  });

  it("prices a long day with burden once and does not scale squares", () => {
    const result = buildDashboard({ ...defaultState(), ot: "high", highOtHours: 4 });
    const wage = 45;
    const manDay = wage * 8 + wage * 1.5 * 4;
    assert.equal(result.crewSquares, 16);
    assert.ok(Math.abs(result.selfPerSq - (manDay * 8) / 16) < 0.05, String(result.selfPerSq));
  });

  it("does not mark up a flat hourly benefit by the overtime premium", () => {
    const state = defaultState();
    state.positions = [{ id: "one", role: "Installer", headcount: 1, wage: 40 }];
    state.burdenLines = state.burdenLines.map((line) =>
      line.id === "other" ? { ...line, excluded: true } : line.id === "benefits-health" ? { ...line, basis: "hourly", hourly: 5 } : line,
    );
    state.crewProduction = 10;
    state.otherOverhead = 0;
    state.subSupervision = 0;
    state.ot = "current";
    state.otHours = 2;
    const result = buildDashboard(state);
    const labor = 45 * 8 + 45 * 1.5 * 2;
    assert.equal(result.crewSquares, 10);
    assert.ok(Math.abs(result.selfPerSq - labor / 10) < 0.02, String(result.selfPerSq));
    assert.ok(Math.abs(result.selfPerSq - (labor + 50) / 10) > 1);
  });

  it("keeps company equipment out of the in-house total until excluded costs are included", () => {
    const off = buildDashboard({ ...defaultState(), subEquipment: 12 });
    const on = buildDashboard({ ...defaultState(), subEquipment: 12, includeExclusions: true });
    assert.ok(Math.abs(off.subPerSq - buildDashboard(defaultState()).subPerSq) < 0.001);
    assert.ok(Math.abs(on.subPerSq - off.subPerSq - 12) < 0.02);
    assert.equal(off.parts.find((part) => part.label === "Equipment")?.sub, null);
  });

  it("shows excluded costs as not applied and restores them without losing the entry", () => {
    const entered = { ...defaultState(), hiddenCost: 20, subEquipment: 5 };
    const off = buildDashboard(entered);
    const on = buildDashboard({ ...entered, includeExclusions: true });
    const row = off.parts.find((part) => part.label.includes("Not Applied"));
    assert.equal(row?.sub, 0);
    assert.equal(entered.hiddenCost, 20);
    assert.ok(Math.abs(on.subPerSq - off.subPerSq - 25) < 0.02);
    assert.equal(on.parts.find((part) => part.label === "Excluded costs")?.sub, 25);
  });

  it("pays travel at the selected rate and keeps expenses separate", () => {
    const base = { ...defaultState(), deployment: "traveling" as const, paidTravelHours: 2, perDiem: 50 };
    const regular = buildDashboard({ ...base, travelPay: "regular" });
    const overtime = buildDashboard({ ...base, travelPay: "overtime" });
    const unpaid = buildDashboard({ ...base, travelPay: "none" });
    const noHours = buildDashboard({ ...base, travelPay: "regular", paidTravelHours: 0 });
    const rate = buildDashboard(defaultState()).burdenedRate;
    const regularWage = (rate * 2 * 8) / 16;
    const overtimeWage = (rate * 1.5 * 2 * 8) / 16;
    const perDiem = (50 * 8) / 16;
    assert.ok(Math.abs(regular.selfPerSq - noHours.selfPerSq - regularWage) < 0.05, String(regular.selfPerSq));
    assert.ok(Math.abs(overtime.selfPerSq - noHours.selfPerSq - overtimeWage) < 0.05, String(overtime.selfPerSq));
    assert.ok(Math.abs(unpaid.selfPerSq - noHours.selfPerSq) < 0.05);
    assert.ok(Math.abs(unpaid.selfPerSq - buildDashboard(defaultState()).selfPerSq - perDiem) < 0.05);
    assert.equal(regular.crewSquares, 16);
  });

  it("limits Social Security and FUTA to the 2026 wage bases and leaves Medicare uncapped", () => {
    const state = defaultState();
    state.burdenLines = applyFederalWageBases(state.burdenLines).map((line) => {
      if (line.id === "other") return { ...line, excluded: true };
      if (line.id === "tax-ss") return { ...line, percent: 0.062 };
      if (line.id === "tax-med") return { ...line, percent: 0.0145, wageBase: 184500 };
      if (line.id === "tax-futa") return { ...line, percent: 0.006 };
      return line;
    });
    state.annualHours = 2080;
    state.ytdWages = 0;
    state.taxYear = 2026;
    const under = buildDashboard(state);
    assert.equal(under.burdenedRate, 45);
    assert.equal(under.burden, 0);
    const capped = buildDashboard({ ...state, ytdWages: 184500 });
    assert.equal(capped.burdenedRate, 45);
    assert.equal(state.burdenLines.find((line) => line.id === "tax-ss")?.wageBaseSource.includes("2026"), true);
  });

  it("does not treat the open-shop wage as a Phoenix or Atlanta union rate", () => {
    const open = defaultState();
    const phoenix = withLaborClass({ ...open, market: "Phoenix" }, "Union");
    const atlanta = withMarket({ ...open, laborClass: "Union" }, "Atlanta");
    assert.equal(phoenix.positions[0].wage, 45);
    assert.equal(atlanta.positions[0].wage, 45);
    assert.equal(phoenix.rateStatus, "assumption");
    assert.equal(phoenix.laborClass, "Union");
    assert.equal(atlanta.market, "Atlanta");
    assert.equal(atlanta.laborClass, "Union");
    const chicago = withLaborClass({ ...open, market: "Chicago" }, "Union");
    assert.equal(chicago.market, "Chicago");
    assert.equal(chicago.laborClass, "Union");
    assert.equal(chicago.positions[0].wage, 45);
    assert.ok(Math.abs(buildDashboard(chicago).selfPerSq - buildDashboard(open).selfPerSq) < 0.001);
    const manual = applyManualUnion({
      ...phoenix,
      manualUnion: { wage: 41, benefit: 9, source: "Local dispatch sheet", effectiveDate: "2026-06-01", laborClass: "Union", jurisdiction: "Phoenix" },
    });
    assert.equal(manual.positions[0].wage, 45);
    assert.equal(buildDashboard(manual).burdenedRate, 45);
    assert.equal(manual.rateStatus, "verified");
  });

  it("ignores a stored regional factor instead of changing the wage", () => {
    const valid = buildDashboard(defaultState());
    const zeroState = { ...defaultState(), regional: 0 as number | null };
    const zero = buildDashboard(zeroState);
    const blank = buildDashboard({ ...defaultState(), regional: null });
    const negative = buildDashboard({ ...defaultState(), regional: -1 });
    const boosted = buildDashboard({ ...defaultState(), regional: 1.2 });
    assert.equal(zero.blocked, null);
    assert.equal(blank.blocked, null);
    assert.equal(negative.blocked, null);
    assert.ok(Math.abs(zero.selfPerSq - valid.selfPerSq) < 0.001);
    assert.ok(Math.abs(blank.selfPerSq - valid.selfPerSq) < 0.001);
    assert.ok(Math.abs(negative.selfPerSq - valid.selfPerSq) < 0.001);
    assert.ok(Math.abs(boosted.selfPerSq - valid.selfPerSq) < 0.001);
    assert.equal(zeroState.regional, 0);
    assert.equal(valid.selfPerSq, 180);
  });

  it("prices drivers and passengers separately and does not change a rate that is below minimum wage", () => {
    const traveling = { ...defaultState(), deployment: "traveling" as const, perDiem: 0 };
    const drivers = buildDashboard({ ...traveling, driverCount: 1, driverHours: 2, driverPayPercent: 1, passengerCount: 0 });
    const passengers = buildDashboard({ ...traveling, passengerCount: 1, passengerHours: 2, passengerPayPercent: 0.5, driverCount: 0 });
    const both = buildDashboard({ ...traveling, driverCount: 1, driverHours: 2, passengerCount: 1, passengerHours: 2, passengerPayPercent: 0.5 });
    const quiet = buildDashboard(traveling);
    const wage = 45;
    const driverWages = wage * 2;
    const driverPremium = wage * 0.5 * 2;
    const driverCost = driverWages + driverPremium;
    const passengerWages = wage * 0.5 * 2;
    const passengerPremium = passengerWages * 0.5;
    const passengerCost = passengerWages + passengerPremium;
    assert.ok(Math.abs(drivers.travel.driverWages - driverWages) < 0.02);
    assert.ok(Math.abs(drivers.travel.overtimePremium - driverPremium) < 0.02);
    assert.equal(drivers.travel.payrollBurden, 0);
    assert.ok(Math.abs(drivers.selfPerSq - quiet.selfPerSq - driverCost / 16) < 0.05);
    assert.equal(drivers.crewSquares, 16);
    assert.equal(passengers.travel.driverWages, 0);
    assert.ok(Math.abs(passengers.travel.passengerWages - passengerWages) < 0.02);
    assert.ok(Math.abs(both.selfPerSq - quiet.selfPerSq - (driverCost + passengerCost) / 16) < 0.05);
    const underpaid = buildDashboard({ ...traveling, passengerCount: 1, passengerHours: 2, passengerPayPercent: 0.5, minimumWage: 30 });
    assert.ok(underpaid.travel.warnings.some((warning) => warning.includes("was not changed")));
    assert.ok(Math.abs(underpaid.travel.passengerWages - passengers.travel.passengerWages) < 0.001);
    const zeroed = buildDashboard({ ...traveling, passengerCount: 1, passengerHours: 2, passengerPayPercent: 0, minimumWage: 7.25 });
    assert.equal(zeroed.travel.passengerWages, 0);
    assert.ok(zeroed.travel.warnings.some((warning) => warning.includes("zero on compensable travel")));
    const commute = buildDashboard({ ...traveling, travelClass: "commute", driverCount: 1, driverHours: 2, driverPayPercent: 0, passengerCount: 1, passengerHours: 2, passengerPayPercent: 0 });
    assert.equal(commute.travel.driverWages, 0);
    assert.equal(commute.travel.passengerWages, 0);
    assert.ok(!commute.travel.warnings.some((warning) => warning.includes("zero on compensable travel")));
  });

  it("keeps compared scenarios independent and reconciled with the dashboard", () => {
    const rows = referenceScenarios();
    const first = compareScenarios(rows);
    const edited = structuredClone(rows);
    edited[0].state.positions[0].wage = 50;
    const second = compareScenarios(edited);
    const local = buildDashboard(rows[0].state);
    const sub = buildDashboard(rows[2].state);
    assert.equal(rows[0].state.positions[0].wage, 45);
    assert.ok(Math.abs(first[0].unitCost - local.selfPerSq) < 0.001);
    assert.ok(Math.abs(first[0].dayCost - local.selfDay) < 0.001);
    assert.ok(Math.abs(first[0].result.laborCostPerHour - 45) < 0.02);
    assert.ok(Math.abs(first[0].result.laborHoursPerSq - 4) < 0.001);
    assert.ok(Math.abs(first[2].unitCost - sub.subPerSq) < 0.001);
    assert.notEqual(first[0].unitCost, second[0].unitCost);
    assert.equal(first[1].unitCost, second[1].unitCost);
    assert.equal(first[2].unitCost, second[2].unitCost);
    assert.equal(first[2].lowest, true);
    assert.ok(first[0].delta > 0);
  });

  it("matches the dashboard across the production bands and rejects invalid production", () => {
    const state = defaultState();
    const live = buildDashboard(state);
    const bands = productionSensitivity(state);
    const baseline = bands.points.find((point) => point.label === "Baseline");
    const below = bands.points.find((point) => point.label === "25% below");
    const above = bands.points.find((point) => point.label === "25% above");
    assert.ok(Math.abs((baseline?.selfPerSq ?? 0) - live.selfPerSq) < 0.001);
    assert.ok(Math.abs((baseline?.production ?? 0) - live.crewSquares) < 0.001);
    assert.ok(Math.abs((below?.selfPerSq ?? 0) - buildDashboard({ ...state, crewProduction: 12 }).selfPerSq) < 0.001);
    assert.ok(Math.abs((above?.selfPerSq ?? 0) - buildDashboard({ ...state, crewProduction: 20 }).selfPerSq) < 0.001);
    assert.ok(Math.abs((below?.subPerSq ?? 0) - buildDashboard({ ...state, crewProduction: 12 }).subPerSq) < 0.001);
    const sized = withWorkerProduction(state, 3);
    assert.equal(sized.positions[0].headcount, 8);
    assert.equal(sized.crewProduction, 24);
    const zero = productionSensitivity({ ...state, crewProduction: 0 });
    const negative = productionSensitivity({ ...state, crewProduction: -4 });
    const extreme = buildDashboard({ ...state, crewProduction: 10000 });
    assert.equal(zero.points.length, 0);
    assert.match(zero.note ?? "", /not replaced/);
    assert.equal(negative.points.length, 0);
    assert.ok(extreme.selfPerSq < live.selfPerSq);
    const hoursMove = productionSensitivity({ ...state, holdCrewCost: false });
    const held = productionSensitivity(state);
    assert.notEqual(hoursMove.points.find((point) => point.label === "25% above")?.selfPerSq, held.points.find((point) => point.label === "25% above")?.selfPerSq);
    const impossible = buildDashboard({ ...state, subRate: 1, subSupervision: 0, otherOverhead: 5 });
    assert.equal(Number.isFinite(impossible.breakEven), false);
    const halfDay = buildDashboard({ ...state, productiveHours: 4 });
    const overhead = live.parts.find((part) => part.label === "Other overhead")?.self ?? 0;
    assert.equal(halfDay.crewSquares, 8);
    assert.ok(Math.abs(halfDay.selfPerSq - ((live.selfPerSq - overhead) * 2 + overhead)) < 0.05);
    assert.equal(halfDay.paidHours, 8);
  });

  it("ranks explicit crew configurations with the dashboard engine", () => {
    const state = defaultState();
    const request = optimizerRequestFromState(state);
    request.minCrew = 6;
    request.maxCrew = 8;
    request.roles[0].minHeadcount = 6;
    request.roles[0].maxHeadcount = 8;
    const ranked = optimizeCrews(state, request);
    const six = buildDashboard({ ...state, positions: [{ ...state.positions[0], headcount: 6 }], crewProduction: 16 });
    assert.equal(state.positions[0].headcount, 8);
    assert.deepEqual(ranked.crews.map((crew) => crew.headcount), [6, 7, 8]);
    assert.equal(ranked.crews[0].crewProduction, 16);
    assert.ok(Math.abs(ranked.crews[0].selfPerSq - six.selfPerSq) < 0.001);
    assert.ok(Math.abs(ranked.crews[0].burdenedRate - six.burdenedRate) < 0.001);
    const unapproved = optimizeCrews(state, { ...request, productivity: "per-worker", squaresPerWorker: null });
    assert.equal(unapproved.crews.length, 0);
    assert.match(unapproved.note ?? "", /None was invented/);
    const uncovered = optimizeCrews(state, { ...request, minSupervisors: 1, roles: request.roles.map((role) => ({ ...role, supervisor: false })) });
    assert.deepEqual(uncovered.crews.map((crew) => crew.headcount), [6, 7, 8]);
    assert.equal(uncovered.note, null);
    const stated = optimizeCrews(state, { ...request, productivity: "per-worker", squaresPerWorker: 2 });
    assert.equal(stated.crews.find((crew) => crew.headcount === 6)?.crewProduction, 12);
    assert.equal(stated.crews.find((crew) => crew.headcount === 8)?.crewProduction, 16);
  });

  it("keeps job titles separate from foreman and production rules", () => {
    const state = { ...defaultState(), otherOverhead: 0, selfSupervision: 0, consumables: 0 };
    const legacy = normalizeState({ positions: [{ id: "a", role: "Lead Foreman", headcount: 3, wage: 40 }] });
    assert.equal(legacy.positions[0].role, "Lead Foreman");
    assert.equal(legacy.positions[0].headcount, 3);
    assert.equal(legacy.positions[0].wage, 45);
    assert.equal(legacy.positions[0].classification, undefined);
    assert.equal(legacy.positions[0].countsAsForeman, undefined);
    assert.equal(positionCountsAsForeman(legacy.positions[0]), false);
    assert.equal(classificationConfirmed(legacy.positions), false);
    assert.equal(legacy.minForemen, 1);
    assert.equal(legacy.minForemenConfirmed, false);
    const titled = compareCrewSizes({ ...state, positions: [{ id: "l", role: "Lead Roofer", headcount: 4, wage: 32 }, { id: "r", role: "Roofer", headcount: 4, wage: 27 }] }, defaultCrews(), { mode: "same", squaresPerWorker: null });
    assert.equal(titled.cards.map((card) => card.headcount).join(","), "8,7,9");
    assert.match(titled.assumption, /Illustrative/);
    assert.doesNotMatch(titled.assumption, /foreman minimum|supervision requirement/i);
    assert.equal(foremanCount(titled.cards[1].positions), 0);

    const crew = {
      ...state,
      minForemen: 1,
      minForemenConfirmed: true,
      positions: [
        { id: "f", role: "Working Foreman", headcount: 1, wage: 40, classification: "Foreman" as const, countsAsForeman: true, countsAsProduction: true },
        { id: "l", role: "Lead Roofer", headcount: 2, wage: 32, classification: "Lead Installer" as const, countsAsForeman: false, countsAsProduction: true },
        { id: "r", role: "Roofer", headcount: 5, wage: 27, classification: "Installer" as const, countsAsForeman: false, countsAsProduction: true },
      ],
    };
    const reduced = compareCrewSizes(crew, defaultCrews(), { mode: "same", squaresPerWorker: null });
    assert.equal(reduced.cards[1].composition, "1 Working Foreman, 2 Lead Roofer, 4 Roofer");
    assert.equal(reduced.cards[1].foremen, 1);
    assert.equal(reduced.cards[2].composition, "1 Working Foreman, 2 Lead Roofer, 6 Roofer");
    assert.equal(reduced.cards[0].productionWorkers, 8);
    assert.equal(reduced.cards[0].participation, "1 both, 7 production");
    const priced = buildDashboard(crew);
    assert.ok(Math.abs(reduced.cards[0].selfPerSq - priced.selfPerSq) < 0.001);
    assert.equal(priced.crewSquares, 16);
    const leadOnly = classifyPosition({ id: "l", role: "Lead Roofer", headcount: 2, wage: 32 }, "Lead Installer");
    assert.equal(leadOnly.classification, "Lead Installer");
    assert.equal(leadOnly.countsAsForeman, undefined);
    assert.equal(leadOnly.countsAsProduction, undefined);
    assert.equal(leadOnly.wage, 32);

    const open = { ...crew, minForemen: 0, minForemenConfirmed: true, positions: [crew.positions[0], { ...crew.positions[2], headcount: 1 }] };
    const dropped = compareCrewSizes(open, [], { mode: "same", squaresPerWorker: null });
    assert.equal(dropped.cards[1].foremen, 0);
    assert.equal(dropped.cards[1].feasible, true);

    const strict = compareCrewSizes({ ...crew, minForemen: 2 }, [], { mode: "same", squaresPerWorker: null });
    assert.equal(strict.cards[0].feasible, true);
    assert.equal(strict.cards[0].eligibility, "ELIGIBLE");
    assert.doesNotMatch(strict.cards[0].missing ?? "", /SUPERVISION/);
    assert.equal(strict.cards[1].feasible, true);
    assert.ok(Math.abs(strict.cards[0].selfPerSq - priced.selfPerSq) < 0.001);

    const traveling = { ...crew, deployment: "traveling" as const, lodging: 0, mileage: 0, vehicles: 0, mobilization: 0, perDiem: 50 };
    const away = compareCrewSizes(traveling, [], { mode: "same", squaresPerWorker: null });
    assert.equal(Math.round((away.cards[0].selfDay - reduced.cards[0].selfDay) * 100) / 100, 400);
    assert.equal(Math.round((away.cards[1].selfDay - reduced.cards[1].selfDay) * 100) / 100, 350);
    assert.equal(buildDashboard(traveling).subcontractSquares, buildDashboard(crew).subcontractSquares);
    const perWorker = compareCrewSizes(crew, [], { mode: "per-worker", squaresPerWorker: 2 });
    assert.equal(perWorker.cards[1].production, 14);
    assert.equal(perWorker.cards[2].production, 18);
    const missing = compareCrewSizes(crew, [], { mode: "per-worker", squaresPerWorker: null });
    assert.match(missing.cards[1].missing ?? "", /Production assumption required/);

    const saved = normalizeState(crew);
    assert.equal(saved.positions[1].role, "Lead Roofer");
    assert.equal(saved.positions[1].countsAsForeman, false);
    assert.equal(saved.minForemen, 1);
    assert.equal(saved.minForemenConfirmed, true);
    assert.equal(buildDashboard(saved).selfPerSq, priced.selfPerSq);
  });

  it("prices the controlled 7, 8, and 9 person crews without reading job titles", () => {
    const base = defaultState();
    const lines = base.burdenLines.map((line) => ({ ...line, percent: line.id === "other" ? 0.35 : 0, hourly: 0 }));
    const crew = {
      ...base,
      positions: [
        { id: "f", role: "Foreman", headcount: 1, wage: 35, classification: "Foreman" as const, countsAsForeman: true, countsAsProduction: true },
        { id: "l", role: "Lead Installer", headcount: 2, wage: 32, classification: "Lead Installer" as const, countsAsForeman: false, countsAsProduction: true },
        { id: "i", role: "Installer", headcount: 5, wage: 27, classification: "Installer" as const, countsAsForeman: false, countsAsProduction: true },
      ],
      burdenLines: lines,
      otherOverhead: 0,
      consumables: 0,
      selfSupervision: 0,
      equipRental: 0,
      equipOwnership: 0,
      equipFuel: 0,
      equipMaintenance: 0,
      lodging: 0,
      mileage: 0,
      vehicles: 0,
      mobilization: 0,
      ot: "base" as const,
      hoursPerDay: 8,
      crewProduction: 16,
      deployment: "local" as const,
      minForemen: 1,
      minForemenConfirmed: true,
    };
    const live = buildDashboard(crew);
    assert.equal(Math.round(live.selfDay * 100) / 100, 2880);
    assert.equal(Math.round(live.selfPerSq * 100) / 100, 180);
    const titled = [
      { id: "s", role: "Senior Foreman", headcount: 1, wage: 35 },
      { id: "u", role: "Supervisor", headcount: 1, wage: 35 },
      { id: "l", role: "Lead", headcount: 1, wage: 32 },
    ];
    assert.equal(foremanCount(titled), 0);
    const cards = compareCrewSizes(crew, [], { mode: "same", squaresPerWorker: null });
    const [current, smaller, larger] = cards.cards;
    assert.equal(smaller.composition, "1 Foreman, 2 Lead Installer, 4 Installer");
    assert.equal(larger.composition, "1 Foreman, 2 Lead Installer, 6 Installer");
    assert.equal(smaller.foremen, 1);
    assert.equal(current.foremen, 1);
    assert.equal(larger.foremen, 1);
    assert.equal(Math.round(smaller.selfDay * 100) / 100, 2520);
    assert.equal(Math.round(smaller.selfPerSq * 1000) / 1000, 157.5);
    assert.equal(Math.round(current.selfDay * 100) / 100, 2880);
    assert.equal(Math.round(current.selfPerSq * 100) / 100, 180);
    assert.equal(Math.round(larger.selfDay * 100) / 100, 3240);
    assert.equal(Math.round(larger.selfPerSq * 1000) / 1000, 202.5);
    assert.ok(Math.abs(smaller.selfPerSq - buildDashboard({ ...crew, positions: smaller.positions, crewProduction: 16 }).selfPerSq) < 0.001);
    assert.equal(smaller.production, 16);
    assert.equal(larger.production, 16);
    assert.equal(Math.round(smaller.perWorker! * 10000) / 10000, 2.2857);
    assert.equal(current.perWorker, 2);
    assert.equal(Math.round(larger.perWorker! * 10000) / 10000, 1.7778);
    assert.match(smaller.productivityNote ?? "", /14\.3% higher/);
    assert.match(larger.productivityNote ?? "", /11\.1% lower/);
    assert.equal(smaller.assumptionStatus, "Illustrative");
    assert.equal(smaller.eligibility, "ELIGIBLE");
    assert.equal(smaller.ranked, false);
    assert.equal(current.eligibility, "ELIGIBLE");
    assert.equal(larger.eligibility, "ELIGIBLE");
    assert.equal(larger.ranked, true);
    const missing = compareCrewSizes(crew, [], { mode: "per-worker", squaresPerWorker: null });
    assert.equal(missing.cards[1].eligibility, "PRODUCTION ASSUMPTION REQUIRED");
    const ignored = compareCrewSizes({ ...crew, minForemen: 2 }, [], { mode: "same", squaresPerWorker: null });
    assert.equal(ignored.cards[0].eligibility, "ELIGIBLE");
    assert.ok(Math.abs(ignored.cards[0].selfPerSq - live.selfPerSq) < 0.001);
    assert.doesNotMatch(ignored.cards[0].missing ?? "", /SUPERVISION/);
    const negative = compareCrewSizes({ ...crew, minForemen: -1 }, [], { mode: "same", squaresPerWorker: null });
    assert.equal(negative.cards[0].eligibility, "ELIGIBLE");
    assert.equal(crew.minForemen, 1);
  });

  it("converts subcontract costs into the dashboard rate without assuming extras", () => {
    const current = buildDashboard(defaultState());
    assert.ok(Math.abs(current.subAdjusted - current.subPerSq) < 0.001);
    assert.ok(Math.abs(current.subQuote - 175) < 0.001);
    assert.ok(Math.abs(current.subRetained) < 0.001);
    assert.equal(current.subExcluded, 0);
    const day = updateSubLine(defaultState(), "sub-mobilization", { basis: "day", amount: 200, bucket: "retained", quality: "known" });
    const priced = buildDashboard(day);
    assert.equal(day.subMobilization, 0);
    assert.ok(Math.abs(priced.subPerSq - (current.subPerSq + 200 / 16)) < 0.001);
    assert.ok(Math.abs(priced.subAdjusted - priced.subPerSq) < 0.001);
    const kept = updateSubLine(defaultState(), "sub-equipment", { basis: "sq", amount: 12 });
    const off = buildDashboard(kept);
    const on = buildDashboard(updateSubLine({ ...defaultState(), includeExclusions: true }, "sub-equipment", { basis: "sq", amount: 12 }));
    assert.equal(off.subCostLines.find((line) => line.id === "sub-equipment")?.applied, 0);
    assert.equal(kept.subLines?.find((line) => line.id === "sub-equipment")?.amount, 12);
    assert.ok(Math.abs(on.subPerSq - off.subPerSq - 12) < 0.02);
    const fixed = buildDashboard(updateSubLine({ ...defaultState(), includeExclusions: true, hiddenCost: 0 }, "sub-direct", { basis: "fixed", amount: 800, coversSquares: 100, bucket: "excluded", quality: "known" }));
    const unpriced = buildDashboard(updateSubLine({ ...defaultState(), includeExclusions: true, hiddenCost: 0 }, "sub-direct", { basis: "fixed", amount: 800, coversSquares: null, bucket: "excluded" }));
    assert.ok(Math.abs(fixed.subExcluded - 8) < 0.001);
    assert.equal(unpriced.subExcluded, 0);
    assert.match(unpriced.subCostLines.find((line) => line.id === "sub-direct")?.note ?? "", /not spread/);
    const percent = buildDashboard(updateSubLine({ ...defaultState(), includeExclusions: true, hiddenCost: 0 }, "sub-contingency", { basis: "percent", amount: 10, bucket: "excluded", quality: "allowance" }));
    assert.ok(Math.abs(percent.subExcluded - 17.5) < 0.001);
    assert.ok(percent.subWarnings.some((warning) => warning.includes("allowance")));
    const inside = buildDashboard(updateSubLine(defaultState(), "sub-travel", { basis: "sq", amount: 9, bucket: "quoted", alreadyIncluded: false }));
    assert.equal(inside.subCostLines.find((line) => line.id === "sub-travel")?.applied, 0);
    assert.ok(Math.abs(inside.subPerSq - current.subPerSq) < 0.001);
    const negativeState = updateSubLine(defaultState(), "sub-admin", { amount: -25, bucket: "retained" });
    const negative = buildDashboard(negativeState);
    assert.match(negative.blocked ?? "", /subcontract cost is negative/);
    assert.ok(!Number.isFinite(negative.selfPerSq));
    assert.equal(negativeState.subLines?.find((line) => line.id === "sub-admin")?.amount, -25);
  });

  it("keeps saved scenario results when library rates change", () => {
    const snapshot = structuredClone(defaultState());
    const before = buildDashboard(snapshot).subPerSq;
    const changed = applyRate(defaultState(), { ...defaultLibrary()[2], value: 10 });
    const bad = applyRate(defaultState(), { ...defaultLibrary()[0], category: "wage", basis: "base", unit: "$/SQ" });
    const crew = applyRate(defaultState(), {
      ...defaultLibrary()[0],
      id: "crew-test",
      name: "Two-person crew",
      category: "crew",
      unit: "workers",
      value: 2,
      kind: "actual",
      basis: "base",
      positions: [{ id: "a", role: "Installer", headcount: 2, wage: 30 }],
    });
    assert.equal(changed.subRate, 10);
    assert.equal(buildDashboard(snapshot).subPerSq, before);
    assert.equal(bad.positions[0].wage, defaultState().positions[0].wage);
    assert.equal(bad.rateStatus, "assumption");
    assert.equal(crew.crewProduction, 16);
    assert.equal(crew.positions[0].headcount, 2);
    const compared = compareRateVersions(defaultLibrary()[0], { ...defaultLibrary()[2], category: "subcontract" });
    assert.equal(compared.sameUnit, false);
    assert.equal(compared.delta, null);
    assert.match(rateFlag({ ...defaultLibrary()[0], effectiveDate: "2020-01-01" }, "2026-12-21") ?? "", /Outdated/);
    const profile = defaultRateProfiles()[0];
    const applied = applyRateProfile(snapshot, { ...profile, rateIds: [...profile.rateIds, "missing-rate"] }, defaultLibrary());
    assert.equal(snapshot.subRate, 175);
    assert.equal(applied.state.rateProfileId, profile.id);
    assert.ok(applied.refused.some((note) => note.includes("not invented")));
  });

  it("blocks invalid inputs instead of replacing them and keeps a real crew comparable", () => {
    const clean = (percent = 0) => {
      const state = defaultState();
      state.burdenLines = state.burdenLines.map((line) => ({ ...line, excluded: line.id !== "other", basis: "percent" as const, percent: line.id === "other" ? percent : 0, hourly: 0 }));
      state.otherOverhead = 0;
      state.consumables = 0;
      state.selfSupervision = 0;
      state.subSupervision = 0;
      state.ot = "base";
      state.deployment = "local";
      state.hiddenCost = 0;
      state.includeExclusions = false;
      state.productiveHours = null;
      state.regional = 1;
      state.hoursPerDay = 8;
      return state;
    };
    const labor = clean(0.35);
    labor.positions = [{ id: "w", role: "Roofer", headcount: 8, wage: 30 }];
    labor.crewProduction = 16;
    const a = buildDashboard(labor);
    assert.equal(a.blocked, null);
    assert.ok(Math.abs(a.selfDay - 2880) < 0.001);
    assert.ok(Math.abs(a.selfPerSq - 180) < 0.001);
    const mixed = clean(0.35);
    mixed.positions = [
      { id: "f", role: "Foreman", headcount: 1, wage: 35 },
      { id: "l", role: "Lead", headcount: 2, wage: 32 },
      { id: "r", role: "Roofer", headcount: 5, wage: 27 },
    ];
    mixed.crewProduction = 16;
    const b = buildDashboard(mixed);
    assert.equal(b.blendedWage, 45);
    assert.equal(b.burdenedRate, 45);
    assert.equal(b.burden, 0);
    assert.ok(Math.abs(b.selfDay - 2880) < 0.001);
    for (const squares of [12, 16, 20]) {
      const next = clean(0.35);
      next.positions = [{ id: "w", role: "Roofer", headcount: 8, wage: 30 }];
      next.crewProduction = squares;
      const expected = 2880 / squares;
      assert.ok(Math.abs(buildDashboard(next).selfPerSq - expected) < 0.001);
    }
    const even = clean(0);
    even.positions = [{ id: "w", role: "Roofer", headcount: 8, wage: 46.875 }];
    even.subRate = 150;
    even.crewProduction = 16;
    const d = buildDashboard(even);
    assert.ok(Math.abs(d.selfDay - 3000) < 0.001);
    assert.ok(Math.abs(d.breakEven - 20) < 0.001);
    const exclusions = clean(0);
    exclusions.positions = [{ id: "w", role: "Roofer", headcount: 8, wage: 30 }];
    exclusions.subRate = 150;
    exclusions.hiddenCost = 20;
    exclusions.crewProduction = 16;
    assert.ok(Math.abs(buildDashboard(exclusions).subPerSq - 150) < 0.001);
    assert.ok(Math.abs(buildDashboard({ ...exclusions, includeExclusions: true }).subPerSq - 170) < 0.001);
    const regional = clean(0);
    regional.positions = [{ id: "w", role: "Roofer", headcount: 1, wage: 30 }];
    regional.crewProduction = 8;
    assert.ok(Math.abs(buildDashboard({ ...regional, regional: 1.2 }).selfDay - 360) < 0.001);
    const zeroRegional = { ...regional, regional: 0 };
    assert.equal(buildDashboard(zeroRegional).blocked, null);
    assert.ok(Math.abs(buildDashboard(zeroRegional).selfDay - 360) < 0.001);
    assert.equal(zeroRegional.regional, 0);
    const first = clean(0);
    first.positions = [{ id: "w", role: "Roofer", headcount: 8, wage: 30 }];
    const second = structuredClone(first);
    second.positions[0].wage = 99;
    second.crewProduction = 10;
    assert.equal(first.positions[0].wage, 30);
    assert.ok(Math.abs(buildDashboard(first).selfPerSq - 180) < 0.001);
    assert.notEqual(buildDashboard(second).selfPerSq, buildDashboard(first).selfPerSq);
    assert.equal(second.positions[0].wage, 99);

    const tiny = clean(0.35);
    tiny.positions = [{ id: "w", role: "Roofer", headcount: 8, wage: 30 }];
    tiny.crewProduction = 0.2;
    const tinyResult = buildDashboard(tiny);
    assert.match(tinyResult.blocked ?? "", /0\.05/);
    assert.equal(tiny.crewProduction, 0.2);
    assert.ok(!Number.isFinite(tinyResult.selfPerSq));
    assert.ok(!Number.isFinite(tinyResult.breakEven));
    const exact = clean(0);
    exact.positions = [{ id: "w", role: "Roofer", headcount: 8, wage: 30 }];
    exact.crewProduction = 0.4;
    assert.equal(buildDashboard(exact).blocked, null);
    assert.ok(Math.abs(buildDashboard(exact).crewSquares - 0.4) < 0.001);

    const short = clean(0);
    short.positions = [{ id: "w", role: "Roofer", headcount: 8, wage: 30 }];
    short.hoursPerDay = 0.25;
    short.crewProduction = 16;
    assert.match(buildDashboard(short).blocked ?? "", /0\.5/);
    assert.equal(short.hoursPerDay, 0.25);
    short.hoursPerDay = 0.5;
    assert.equal(buildDashboard(short).blocked, null);

    const empty = clean(0);
    empty.positions = [{ id: "w", role: "Roofer", headcount: 0, wage: 30 }];
    empty.crewProduction = 16;
    const emptyResult = buildDashboard(empty);
    assert.match(emptyResult.blocked ?? "", /INCOMPLETE WORKFORCE SCENARIO/);
    assert.notEqual(emptyResult.cheaper, "self");
    assert.ok(!Number.isFinite(emptyResult.selfPerSq));
    assert.ok(!Number.isFinite(emptyResult.breakEven));

    const unpaid = clean(0);
    unpaid.positions = [{ id: "w", role: "Roofer", headcount: 8, wage: 0 }];
    unpaid.crewProduction = 16;
    assert.match(buildDashboard(unpaid).blocked ?? "", /INCOMPLETE WORKFORCE SCENARIO/);
    assert.equal(unpaid.positions[0].wage, 0);

    const negativeWage = clean(0);
    negativeWage.positions = [{ id: "w", role: "Roofer", headcount: 8, wage: -10 }];
    negativeWage.crewProduction = 16;
    assert.match(buildDashboard(negativeWage).blocked ?? "", /not changed to zero/);
    assert.equal(negativeWage.positions[0].wage, -10);
    assert.ok(!Number.isFinite(buildDashboard(negativeWage).advantage));

    const negativeBurden = clean(0);
    negativeBurden.positions = [{ id: "w", role: "Roofer", headcount: 8, wage: 30 }];
    negativeBurden.burdenLines[0].percent = -0.5;
    assert.match(buildDashboard(negativeBurden).blocked ?? "", /burden/);
    assert.equal(negativeBurden.burdenLines[0].percent, -0.5);
    negativeBurden.burdenLines = negativeBurden.burdenLines.map((line) => ({ ...line, percent: 0, hourly: 0 }));
    assert.equal(buildDashboard(negativeBurden).blocked, null);

    const negativeOverhead = clean(0);
    negativeOverhead.positions = [{ id: "w", role: "Roofer", headcount: 8, wage: 30 }];
    negativeOverhead.otherOverhead = -5;
    assert.match(buildDashboard(negativeOverhead).blocked ?? "", /Overhead/);
    assert.equal(negativeOverhead.otherOverhead, -5);

    const zeroProduction = clean(0);
    zeroProduction.positions = [{ id: "w", role: "Roofer", headcount: 8, wage: 30 }];
    zeroProduction.crewProduction = 0;
    assert.match(scenarioProblems(zeroProduction).join(" "), /INCOMPLETE WORKFORCE SCENARIO/);
    assert.equal(zeroProduction.crewProduction, 0);

    const localTravel = clean(0);
    localTravel.positions = [{ id: "w", role: "Roofer", headcount: 8, wage: 30 }];
    localTravel.deployment = "local";
    localTravel.driverCount = 1;
    localTravel.driverHours = 4;
    localTravel.driverPayPercent = 1;
    localTravel.passengerCount = 7;
    localTravel.passengerHours = 4;
    localTravel.passengerPayPercent = 0.5;
    localTravel.weeklyOtAfter = 80;
    localTravel.perDiem = 0;
    const local = buildDashboard(localTravel);
    assert.equal(local.travelIncluded.total, 0);
    assert.ok(Math.abs(local.travelExcluded.driverWages - 180) < 0.001);
    assert.ok(Math.abs(local.travelExcluded.passengerWages - 630) < 0.001);
    assert.equal(local.travelExcluded.overtimePremium, 0);
    assert.ok(Math.abs(local.selfDay - 2880) < 0.001);
    const traveling = buildDashboard({ ...localTravel, deployment: "traveling" });
    assert.equal(traveling.travelExcluded.total, 0);
    assert.ok(Math.abs(traveling.travelIncluded.driverWages - 180) < 0.001);
    assert.ok(Math.abs(traveling.travelIncluded.passengerWages - 630) < 0.001);
    assert.ok(Math.abs(traveling.travelIncluded.total - 810) < 0.001);
    assert.ok(Math.abs((traveling.parts.find((part) => part.label === "Travel")?.self ?? 0) * traveling.crewSquares - traveling.travelIncluded.total) < 0.001);
    const hybrid = buildDashboard({ ...localTravel, deployment: "hybrid", hybridShare: 0.5 });
    assert.ok(Math.abs(hybrid.travelIncluded.total - 405) < 0.001);
    assert.ok(Math.abs(hybrid.travelExcluded.total - 405) < 0.001);
    assert.ok(Math.abs(hybrid.selfDay - 3285) < 0.001);

    const supervision = updateSubLine(defaultState(), "sub-supervision", { basis: "sq", amount: 10 });
    const edited = editSubAmount(supervision, "sub-supervision", "day", "subSupervision", 12);
    assert.equal(edited.subLines?.find((line) => line.id === "sub-supervision")?.basis, "sq");
    assert.equal(edited.subLines?.find((line) => line.id === "sub-supervision")?.amount, 12);
    assert.ok(Math.abs(buildDashboard(edited).subPerSq - 187) < 0.02);

    const efficient = buildDashboard({ ...defaultState(), efficiencyPercent: 50 });
    assert.ok(Math.abs(efficient.selfPerSq - buildDashboard(defaultState()).selfPerSq) < 0.001);
    assert.equal(assumptionStatus(defaultState()).label, "Illustrative starting assumptions");

    const zeroCosts = clean(0);
    zeroCosts.positions = [{ id: "w", role: "Roofer", headcount: 8, wage: 30 }];
    zeroCosts.consumables = 0;
    zeroCosts.equipRental = 0;
    zeroCosts.equipFuel = 0;
    zeroCosts.subEquipment = 0;
    zeroCosts.subRate = 0;
    assert.equal(buildDashboard(zeroCosts).blocked, null);
    const negativeConsumable = { ...zeroCosts, consumables: -1 };
    assert.match(buildDashboard(negativeConsumable).blocked ?? "", /Consumables/);
    assert.equal(negativeConsumable.consumables, -1);
    assert.ok(!Number.isFinite(buildDashboard(negativeConsumable).selfPerSq));
    const negativeEquipment = { ...zeroCosts, equipRental: -20, equipFuel: -5 };
    assert.match(buildDashboard(negativeEquipment).blocked ?? "", /equipment cost/i);
    assert.equal(negativeEquipment.equipRental, -20);
    const negativeAllowance = { ...zeroCosts, subEquipment: -8 };
    assert.match(buildDashboard(negativeAllowance).blocked ?? "", /equipment allowance/i);
    assert.equal(negativeAllowance.subEquipment, -8);
    const negativeQuote = { ...zeroCosts, subRate: -1 };
    assert.match(buildDashboard(negativeQuote).blocked ?? "", /subcontract cost is negative/);
    assert.equal(negativeQuote.subRate, -1);
  });

  it("explains production, crew size, and rate changes without replacing assumptions", () => {
    const state = defaultState();
    const live = buildDashboard(state);
    const narrative = sensitivityNarrative(state);
    assert.match(narrative.at ?? "", /16\.00 SQ\/day/);
    assert.match(narrative.at ?? "", /\$180\.00\/SQ/);
    assert.match(narrative.crossover ?? "", new RegExp(live.breakEven.toFixed(2)));
    assert.equal(narrative.subMoves, false);
    assert.ok(productionSensitivity(state).points.every((point) => Math.abs(point.subPerSq - live.subPerSq) < 0.001));
    const below = productionSensitivity(state).points.find((point) => point.label === "25% below");
    assert.ok(Math.abs((below?.subPerSq ?? 0) - buildDashboard({ ...state, crewProduction: 12 }).subPerSq) < 0.001);
    const impossible = sensitivityNarrative({ ...state, subRate: 1, subSupervision: 0, otherOverhead: 5 });
    assert.match(impossible.crossover, /does not become less expensive/);
    assert.equal(sensitivityNarrative({ ...state, crewProduction: 0 }).at, null);

    const crews = compareCrewSizes(state, defaultCrews(), { mode: "same", squaresPerWorker: null });
    assert.deepEqual(crews.cards.map((card) => card.headcount), [8, 7, 9]);
    assert.equal(crews.cards[1].production, 16);
    const seven = buildDashboard({ ...state, positions: [{ ...state.positions[0], headcount: 7 }] });
    assert.ok(Math.abs(crews.cards[1].selfPerSq - seven.selfPerSq) < 0.001);
    assert.equal(state.positions[0].headcount, 8);
    const missing = compareCrewSizes(state, defaultCrews(), { mode: "per-worker", squaresPerWorker: null });
    assert.match(missing.cards[1].missing ?? "", /Production assumption required/);
    assert.ok(!Number.isFinite(missing.cards[1].selfPerSq));
    assert.equal(missing.cards[0].production, 16);
    const rated = compareCrewSizes(state, defaultCrews(), { mode: "per-worker", squaresPerWorker: 2 });
    assert.equal(rated.cards[1].production, 14);
    assert.equal(rated.cards[2].production, 18);
    assert.equal(rated.cards[1].assumptionStatus, "User-entered");
    assert.equal(rated.cards[1].ranked, true);

    const same = compareCrewSizes(state, defaultCrews(), { mode: "same", squaresPerWorker: null });
    assert.equal(same.cards[1].ranked, false);
    assert.match(same.cards[1].productivityNote ?? "", /Requires 14\.3% higher productivity per worker/);
    assert.match(same.cards[1].missing ?? "", /Not ranked/);
    assert.equal(same.cards[0].ranked, true);
    assert.match(same.cards[0].productivityNote ?? "", /2\.00 SQ per worker per day/);
    const foremen = {
      ...state,
      minForemen: 2,
      minForemenConfirmed: true,
      positions: [
        { id: "f", role: "Foreman", headcount: 2, wage: 45, classification: "Foreman" as const, countsAsForeman: true, countsAsProduction: false },
        { id: "i", role: "Installer", headcount: 1, wage: 37.75, classification: "Installer" as const, countsAsForeman: false, countsAsProduction: true },
      ],
    };
    const guarded = compareCrewSizes(foremen, defaultCrews(), { mode: "same", squaresPerWorker: null });
    assert.equal(guarded.cards[1].composition, "1 Foreman, 1 Installer");
    assert.equal(guarded.cards[2].composition, "3 Foreman, 1 Installer");
    assert.equal(guarded.cards[1].feasible, true);
    assert.doesNotMatch(guarded.cards[2].composition, /8 Installer/);
    const lone = compareCrewSizes({ ...state, minForemen: 1, minForemenConfirmed: true, positions: [{ id: "f", role: "Foreman", headcount: 1, wage: 45, classification: "Foreman", countsAsForeman: true, countsAsProduction: false }] }, defaultCrews(), { mode: "same", squaresPerWorker: null });
    assert.match(lone.cards[1].missing ?? "", /No crew of this size can be built/);
    assert.doesNotMatch(lone.cards[1].missing ?? "", /SUPERVISION/);
    assert.equal(lone.cards[1].ranked, false);
    assert.equal(lone.cards[1].feasible, false);
    assert.equal(lone.cards[2].composition, "2 Foreman");
    assert.equal(lone.cards[2].feasible, true);

    const rows = referenceScenarios();
    rows[1].state.perDiem = 50;
    const compared = compareScenarios(rows);
    const localSlices = strategySlices(compared[0].result, "self");
    const travelSlices = strategySlices(compared[1].result, "self");
    assert.ok(Math.abs(localSlices.reduce((sum, slice) => sum + slice.perSq, 0) - compared[0].unitCost) < 0.02);
    assert.ok(Math.abs(strategySlices(compared[2].result, "sub").reduce((sum, slice) => sum + slice.perSq, 0) - compared[2].unitCost) < 0.02);
    const travelGap = explainCostGap(compared[0], compared[1]);
    assert.equal(travelGap.reconciled, true);
    assert.match(travelGap.summary, /less expensive under the current assumptions/);
    assert.ok(travelGap.lines.some((line) => line.includes("Travel and deployment adds") && line.includes("$25.00")));
    assert.equal(travelGap.lines.some((line) => line.includes("wage-rate")), false);
    const slow = buildDashboard(state);
    const fast = buildDashboard({ ...state, crewProduction: 20 });
    const productionGap = explainCostGap(
      { name: "Faster crew", strategy: "self", result: fast, unitCost: fast.selfPerSq },
      { name: "Slower crew", strategy: "self", result: slow, unitCost: slow.selfPerSq },
    );
    assert.equal(productionGap.reconciled, true);
    assert.ok(productionGap.lines.some((line) => line.includes("not a wage-rate change")));

    const custom = defaultState();
    custom.positions[0].wage = 41;
    custom.rateStatus = "custom";
    const classified = selectLaborClass(custom, "Union");
    const moved = selectMarket(classified, "Chicago");
    assert.equal(custom.positions[0].wage, 41);
    assert.equal(moved.positions[0].wage, 41);
    assert.equal(moved.laborClass, "Union");
    assert.equal(rateTransparency(moved).warning, null);
    assert.equal(rateTransparency(moved).unavailable, null);
    assert.equal(rateTransparency(moved).apply, null);
    const beforeCost = buildDashboard(custom).selfPerSq;
    assert.ok(Math.abs(buildDashboard(moved).selfPerSq - beforeCost) < 0.001);
    const applied = applyUnionScale(moved, "chicago-local-11");
    assert.ok(Math.abs(applied.positions[0].wage - 53.75) < 0.001);
    assert.equal(rateTransparency(applied).warning, null);
    const prevailing = selectLaborClass(custom, "Prevailing Wage");
    assert.equal(prevailing.positions[0].wage, 41);
    assert.equal(rateTransparency(prevailing).unavailable, null);
    assert.equal(rateTransparency(prevailing).apply, null);
    assert.ok(Math.abs(buildDashboard(prevailing).selfPerSq - beforeCost) < 0.001);
    const blocked = buildDashboard({ ...defaultState(), positions: [{ id: "w", role: "Roofer", headcount: 8, wage: -10 }] });
    assert.match(blocked.blocked ?? "", /not changed to zero/);
  });

  it("keeps subcontract day costs on subcontract production when in-house production changes", () => {
    const state = { ...defaultState(), subRate: 450, subcontractProduction: 20, subcontractProductionSource: "entered" as const, subSupervision: 500 };
    const priced = buildDashboard(state);
    assert.ok(Math.abs(priced.subPerSq - 475) < 0.001, String(priced.subPerSq));
    assert.ok(Math.abs(priced.subRetained - 25) < 0.001);
    for (const crewProduction of [12, 16, 20]) {
      const next = buildDashboard({ ...state, crewProduction });
      assert.ok(Math.abs(next.subPerSq - 475) < 0.001, `${crewProduction}: ${next.subPerSq}`);
      assert.equal(next.subcontractSquares, 20);
    }
    const low = buildDashboard({ ...state, crewProduction: 12 });
    const mid = buildDashboard({ ...state, crewProduction: 16 });
    const high = buildDashboard({ ...state, crewProduction: 20 });
    assert.ok(Math.abs(low.selfPerSq - high.selfPerSq) > 1);
    assert.ok(Math.abs(mid.selfPerSq - priced.selfPerSq) < 0.001);
    assert.equal(low.subcontractSquares, high.subcontractSquares);
    const bands = productionSensitivity(state);
    assert.ok(bands.points.every((point) => Math.abs(point.subPerSq - 475) < 0.001));
    assert.ok(bands.points.some((point) => Math.abs(point.selfPerSq - low.selfPerSq) < 0.001));
    const daily = low.selfDay - low.crewSquares * (low.parts.find((part) => part.label === "Other overhead")?.self ?? 0);
    const floor = low.parts.find((part) => part.label === "Other overhead")?.self ?? 0;
    assert.ok(Math.abs(low.breakEven - 2880 / 475) < 0.02);
    const moved = { ...state, subcontractProduction: 10 };
    assert.ok(Math.abs(buildDashboard(moved).subPerSq - 500) < 0.001);
    assert.equal(state.subcontractProduction, 20);
    const migrated = normalizeState({ market: "Phoenix" });
    assert.equal(migrated.subcontractProduction, 16);
    assert.equal(migrated.subcontractProductionSource, "illustrative");
    assert.equal(migrated.market, "Phoenix");
    const kept = { ...defaultState(), subcontractProduction: null, subcontractProductionSource: "entered" as const, crewProduction: 12, subSupervision: 500 };
    assert.equal(kept.subcontractProduction, null);
    assert.equal(kept.crewProduction, 12);
    const missing = buildDashboard(kept);
    assert.ok(!Number.isFinite(missing.subPerSq));
    assert.ok(!Number.isFinite(missing.breakEven));
    assert.ok(Number.isFinite(missing.selfPerSq));
    assert.match(missing.subProductionNote ?? "", /in-house production was not used/i);
    const negative = { ...state, subcontractProduction: -4 };
    assert.equal(negative.subcontractProduction, -4);
    assert.match(buildDashboard(negative).subProductionNote ?? "", /not changed/);
    const saved = structuredClone(state);
    saved.crewProduction = 12;
    const clone = structuredClone(saved);
    clone.positions[0].wage = 40;
    assert.equal(saved.subcontractProduction, 20);
    assert.equal(saved.crewProduction, 12);
    assert.equal(clone.subcontractProduction, 20);
  });

  it("prices the subcontract day from subcontract production", () => {
    const state = { ...defaultState(), subRate: 450, subcontractProduction: 20, subcontractProductionSource: "entered" as const, subSupervision: 500 };
    for (const crewProduction of [12, 16, 20]) {
      const result = buildDashboard({ ...state, crewProduction });
      assert.ok(Math.abs(result.subPerSq - 475) < 0.001, String(result.subPerSq));
      assert.ok(Math.abs(result.subContractDay - 9000) < 0.001, String(result.subContractDay));
      assert.ok(Math.abs(result.subRetainedDay - 500) < 0.001, String(result.subRetainedDay));
      assert.ok(Math.abs(result.subExcludedDay) < 0.001);
      assert.ok(Math.abs(result.subDay - 9500) < 0.001, String(result.subDay));
      assert.ok(Math.abs(result.subDay - result.subAdjusted * result.subcontractSquares) < 0.02);
      assert.ok(Math.abs(result.breakEven - 2880 / 475) < 0.001);
    }
    const slower = buildDashboard({ ...state, crewProduction: 16, subcontractProduction: 10 });
    assert.ok(Math.abs(slower.subDay - 5000) < 0.001);
    assert.ok(Math.abs(slower.subPerSq - 500) < 0.001);
    assert.ok(Math.abs(slower.selfPerSq - 180) < 0.02);
    const faster = buildDashboard({ ...state, subcontractProduction: 25 });
    assert.ok(Math.abs(faster.subDay - 11750) < 0.001);
    assert.ok(Math.abs(faster.subPerSq - 470) < 0.001);
    const included = buildDashboard({ ...state, includeExclusions: true, hiddenCost: 12 });
    assert.ok(Math.abs(included.subPerSq - 487) < 0.02);
    assert.ok(Math.abs(included.subExcludedDay - 240) < 0.02);
    assert.ok(Math.abs(included.subDay - included.subPerSq * 20) < 0.02);
    const fixed = updateSubLine({ ...state, subSupervision: 0 }, "sub-supervision", { amount: 0 });
    const unallocated = buildDashboard(updateSubLine(fixed, "sub-direct", { basis: "fixed", amount: 1000, bucket: "retained", coversSquares: null }));
    assert.ok(Math.abs(unallocated.subDay - 9000) < 0.001);
    assert.match(unallocated.subCostLines.find((line) => line.id === "sub-direct")?.note ?? "", /not spread/);
  });

  it("prices a 5x10 week with weekly overtime and does not invent production", () => {
    const base = defaultState();
    const lines = base.burdenLines.map((line) => ({ ...line, percent: line.id === "other" ? 0.35 : 0, hourly: 0 }));
    const crew = {
      ...base,
      positions: [{ id: "crew", role: "Installer", headcount: 8, wage: 30 }],
      burdenLines: lines,
      otherOverhead: 0,
      consumables: 0,
      selfSupervision: 0,
      subSupervision: 0,
      lodging: 0,
      perDiem: 0,
      mileage: 0,
      vehicles: 0,
      mobilization: 0,
      equipRental: 0,
      equipOwnership: 0,
      equipFuel: 0,
      equipMaintenance: 0,
      deployment: "local" as const,
      crewProduction: 16,
      otMultiplier: 1.5,
      burdenOnOt: true,
      weeklyOtAfter: 40,
      dailyOtAfter: null,
    };
    const wages = selectMarket(crew, "Phoenix").positions[0].wage;
    assert.equal(wages, 30);
    const phoenix = selectMarket(crew, "Phoenix");
    const union = selectLaborClass(crew, "Union");
    const prevailing = selectLaborClass(crew, "Prevailing Wage");
    assert.equal(union.positions[0].wage, 30);
    assert.equal(prevailing.positions[0].wage, 30);
    assert.equal(rateTransparency(prevailing).warning, null);
    assert.equal(rateTransparency(union).unavailable, null);
    assert.equal(rateTransparency(union).apply, null);
    assert.ok(Math.abs(buildDashboard(phoenix).selfDay - buildDashboard(crew).selfDay) < 0.001);
    assert.ok(Math.abs(buildDashboard(union).selfDay - buildDashboard(crew).selfDay) < 0.001);
    const typed = selectWorkType(crew, "EPDM");
    assert.equal(typed.workType, "EPDM");
    assert.equal(typed.crewProduction, 16);
    assert.equal(buildDashboard(typed).crewSquares, 16);
    const week = applySchedule(typed, "5x10");
    assert.equal(week.schedule, "5x10");
    assert.equal(week.daysPerWeek, 5);
    assert.equal(week.hoursPerDay, 8);
    assert.equal(week.otHours, 2);
    assert.equal(week.ot, "current");
    assert.equal(week.crewProduction, 16);
    assert.equal(week.weeklyOtAfter, 40);
    assert.equal(week.otMultiplier, 1.5);
    assert.match(scheduleSummary(week), /5×10 · 50 hours\/week · 40 regular \+ 10 overtime/);
    const result = buildDashboard(week);
    assert.equal(result.crewSquares, 16);
    assert.ok(Math.abs(result.selfDay - 3960) < 0.02, String(result.selfDay));
    assert.ok(Math.abs(result.selfDay * 5 - 19800) < 0.05);
    const cards = compareCrewSizes(week, [], { mode: "same", squaresPerWorker: null });
    assert.ok(Math.abs(cards.cards[0].selfPerSq - result.selfPerSq) < 0.001);
    assert.equal(cards.cards[0].production, 16);
    const six = applySchedule(crew, "6x10");
    assert.equal(six.daysPerWeek, 6);
    assert.ok(Math.abs(six.otHours * 6 - 20) < 0.001);
    assert.equal(applySchedule(crew, "4x10").otHours, 0);
    assert.equal(applySchedule(crew, "4x10").hoursPerDay, 10);
    assert.equal(applySchedule(crew, "5x8").ot, "base");
    const reloaded = normalizeState(week);
    assert.equal(reloaded.schedule, "5x10");
    assert.equal(reloaded.workType, "EPDM");
    assert.equal(reloaded.productionBasis, "held");
    assert.ok(Math.abs(buildDashboard(reloaded).selfDay - result.selfDay) < 0.001);
    const open = selectLaborClass(selectMarket(week, "Chicago"), "Open Shop");
    assert.equal(open.positions[0].wage, 30);
    assert.equal(open.crewProduction, 16);
    assert.ok(Math.abs(buildDashboard(open).selfDay - result.selfDay) < 0.001);
    const stored = normalizeState({ ...open, market: "Phoenix", laborClass: "Union", workType: "EPDM", crewProduction: 16 });
    assert.equal(stored.market, "Phoenix");
    assert.equal(stored.laborClass, "Union");
    assert.equal(stored.workType, "EPDM");
    assert.equal(stored.schedule, "5x10");
    assert.equal(stored.positions[0].wage, 45);
    assert.equal(stored.crewProduction, 16);
    assert.ok(Math.abs(buildDashboard(stored).selfDay - result.selfDay) < 0.001);
    assert.ok(Math.abs(compareCrewSizes(stored, [], { mode: "same", squaresPerWorker: null }).cards[0].selfPerSq - result.selfPerSq) < 0.001);
  });

  it("prices hours and production independently and reconciles with the dashboard", () => {
    const state = laborBoard();
    const before = structuredClone(state);
    const saved = { id: "saved", name: "Saved", savedAt: "2026-01-01", state: structuredClone(state) };
    const matrix = hoursProductionMatrix(state);
    const cell = (hours: number, production: number) => {
      const found = matrix.cells.find((item) => item.paidHours === hours && item.production === production);
      if (!found) throw new Error(`missing ${hours}h ${production} SQ`);
      return found;
    };
    const eight = cell(8, 16);
    const nine = cell(9, 16);
    const ten = cell(10, 16);
    const twelve = cell(12, 16);
    const low = cell(8, 10);
    const high = cell(8, 24);
    assert.equal(eight.production, 16);
    assert.equal(twelve.production, 16);
    assert.equal(low.paidHours, 8);
    assert.equal(high.paidHours, 8);
    assert.equal(eight.overtimeHours, 0);
    assert.equal(nine.overtimeHours, 1);
    assert.equal(ten.overtimeHours, 2);
    assert.equal(twelve.overtimeHours, 4);
    assert.ok(Math.abs(eight.selfPerSq - 180) < 0.001, String(eight.selfPerSq));
    assert.ok(Math.abs(nine.selfPerSq - 213.75) < 0.001, String(nine.selfPerSq));
    assert.ok(Math.abs(ten.selfPerSq - 247.5) < 0.001, String(ten.selfPerSq));
    assert.ok(Math.abs(twelve.selfPerSq - 315) < 0.001, String(twelve.selfPerSq));
    assert.ok(twelve.selfPerSq > eight.selfPerSq);
    assert.ok(Math.abs(low.selfPerSq - 288) < 0.001, String(low.selfPerSq));
    assert.ok(Math.abs(high.selfPerSq - 120) < 0.001, String(high.selfPerSq));
    assert.ok(low.selfPerSq > high.selfPerSq);
    assert.equal(state.crewProduction, 16);
    assert.equal(state.hoursPerDay, 8);
    assert.deepEqual(state, before);
    assert.equal(saved.state.crewProduction, 16);
    assert.equal(saved.state.hoursPerDay, 8);

    for (const item of matrix.cells) {
      const priced = buildDashboard(applyHoursProduction(state, item.paidHours, item.production));
      assert.ok(Math.abs(priced.selfPerSq - item.selfPerSq) < 0.001);
      assert.ok(Math.abs(priced.subPerSq - item.subPerSq) < 0.001);
      assert.equal(priced.crewSquares, item.production);
      assert.ok(Math.abs(priced.paidHours - item.paidHours) < 0.001);
      assert.equal(priced.subcontractSquares, 20);
    }
    const live = buildDashboard(state);
    assert.equal(eight.current, true);
    assert.ok(Math.abs(eight.selfPerSq - live.selfPerSq) < 0.001);
    assert.ok(Math.abs(eight.laborHoursPerSq - live.laborHoursPerSq) < 0.001);
    assert.ok(Math.abs(eight.breakEven - live.breakEven) < 0.001);
    assert.ok(matrix.cells.filter((item) => item.paidHours === 8).every((item) => Math.abs(item.subPerSq - 475) < 0.001));
    assert.ok(matrix.cells.filter((item) => item.production === 24).every((item) => Math.abs(item.subPerSq - 475) < 0.001));
    assert.equal(state.subcontractProduction, 20);

    const applied = applyHoursProduction(state, 12, 24);
    assert.equal(state.crewProduction, 16);
    assert.equal(state.hoursPerDay, 8);
    assert.equal(applied.crewProduction, 24);
    assert.equal(applied.productiveHours, null);
    assert.equal(applied.subcontractProduction, 20);
    assert.equal(saved.state.subcontractProduction, 20);
    const appliedResult = buildDashboard(applied);
    assert.ok(Math.abs(appliedResult.selfPerSq - cell(12, 24).selfPerSq) < 0.001);
    assert.equal(appliedResult.crewSquares, 24);
    assert.ok(Math.abs(appliedResult.paidHours - 12) < 0.001);

    const home = defaultState();
    const homeLive = buildDashboard(home);
    const homeCell = hoursProductionMatrix(home).cells.find((item) => item.paidHours === 8 && item.production === 16);
    assert.equal(homeCell?.current, true);
    assert.ok(Math.abs((homeCell?.selfPerSq ?? 0) - homeLive.selfPerSq) < 0.001);
    assert.ok(Math.abs((homeCell?.subPerSq ?? 0) - homeLive.subPerSq) < 0.001);
    assert.ok(Math.abs((homeCell?.breakEven ?? 0) - homeLive.breakEven) < 0.001);
    assert.ok(Math.abs((homeCell?.laborHoursPerSq ?? 0) - homeLive.laborHoursPerSq) < 0.001);

    const scaled = hoursProductionMatrix({ ...state, productiveHours: 4 });
    const scaledCell = scaled.cells.find((item) => item.paidHours === 8 && item.production === 16);
    assert.equal(scaled.cells.some((item) => item.current), false);
    assert.equal(buildDashboard({ ...state, productiveHours: 4 }).crewSquares, 8);
    assert.ok(Math.abs((scaledCell?.selfPerSq ?? 0) - 180) < 0.001);
    assert.equal(state.productiveHours, null);
  });

  it("crosses weekly and daily overtime thresholds without inventing production", () => {
    const week = laborBoard();
    const four = hoursProductionMatrix(applySchedule(week, "4x10"));
    const fourTen = four.cells.find((cell) => cell.paidHours === 10 && cell.production === 16);
    const fourTwelve = four.cells.find((cell) => cell.paidHours === 12 && cell.production === 16);
    assert.equal(fourTen?.overtimeHours, 0);
    assert.ok(Math.abs((fourTen?.selfPerSq ?? 0) - 225) < 0.001);
    assert.equal(fourTwelve?.overtimeHours, 2);
    assert.equal(fourTwelve?.production, 16);
    assert.equal(applySchedule(week, "4x10").crewProduction, 16);

    const six = hoursProductionMatrix(applySchedule(week, "6x10"));
    const sixTen = six.cells.find((cell) => cell.paidHours === 10 && cell.production === 16);
    assert.ok(sixTen != null && Math.abs(sixTen.overtimeHours * 6 - 20) < 0.001);
    assert.equal(sixTen?.production, 16);
    assert.ok(Math.abs((sixTen?.selfPerSq ?? 0) - buildDashboard(applySchedule(week, "6x10")).selfPerSq) < 0.001);

    const daily = hoursProductionMatrix({ ...applySchedule(week, "4x10"), dailyOtAfter: 8 });
    const dailyTen = daily.cells.find((cell) => cell.paidHours === 10 && cell.production === 16);
    assert.equal(dailyTen?.overtimeHours, 2);
    assert.ok(Math.abs((dailyTen?.selfPerSq ?? 0) - 247.5) < 0.001);
    assert.ok((dailyTen?.selfPerSq ?? 0) > (fourTen?.selfPerSq ?? 0));
  });

  it("follows crew size, burden, subcontract price, travel, equipment, and supervision", () => {
    const state = laborBoard();
    const base = hoursProductionMatrix(state).cells.find((cell) => cell.paidHours === 8 && cell.production === 16);
    const smaller = hoursProductionMatrix(withCrewSize(state, 7)).cells.find((cell) => cell.paidHours === 8 && cell.production === 16);
    assert.equal(withCrewSize(state, 7).crewProduction, 16);
    assert.ok(Math.abs((smaller?.selfPerSq ?? 0) - 157.5) < 0.001, String(smaller?.selfPerSq));
    assert.ok((smaller?.selfPerSq ?? 0) < (base?.selfPerSq ?? 0));

    const heavier = {
      ...state,
      burdenLines: state.burdenLines.map((line) => ({ ...line, percent: line.id === "other" ? 0.5 : 0, hourly: 0 })),
    };
    const burdened = hoursProductionMatrix(heavier).cells.find((cell) => cell.paidHours === 8 && cell.production === 16);
    assert.ok(Math.abs((burdened?.selfPerSq ?? 0) - (base?.selfPerSq ?? 0)) < 0.001, String(burdened?.selfPerSq));
    assert.ok(Math.abs((burdened?.selfPerSq ?? 0) - buildDashboard({ ...heavier, crewProduction: 16 }).selfPerSq) < 0.001);

    const quoted = hoursProductionMatrix({ ...state, subRate: 500 }).cells.find((cell) => cell.paidHours === 8 && cell.production === 16);
    assert.ok(Math.abs((quoted?.subPerSq ?? 0) - 525) < 0.001, String(quoted?.subPerSq));
    assert.ok(Math.abs((quoted?.selfPerSq ?? 0) - (base?.selfPerSq ?? 0)) < 0.001);
    assert.equal(state.subcontractProduction, 20);

    const loaded = {
      ...state,
      deployment: "traveling" as const,
      perDiem: 50,
      equipRental: 80,
      selfSupervision: 500,
    };
    const full = hoursProductionMatrix(loaded).cells.find((cell) => cell.paidHours === 8 && cell.production === 16);
    assert.ok(Math.abs((full?.selfPerSq ?? 0) - 241.25) < 0.001, String(full?.selfPerSq));
    assert.ok(Math.abs((full?.selfPerSq ?? 0) - buildDashboard(loaded).selfPerSq) < 0.001);
    assert.ok(Math.abs((full?.subPerSq ?? 0) - 475) < 0.001);

    const localTravel = hoursProductionMatrix({ ...state, perDiem: 50 }).cells.find((cell) => cell.paidHours === 8 && cell.production === 16);
    assert.ok(Math.abs((localTravel?.selfPerSq ?? 0) - 180) < 0.001);

    const blocked = hoursProductionMatrix({ ...state, positions: state.positions.map((position) => ({ ...position, wage: -5 })) });
    assert.ok(blocked.cells.every((item) => item.blocked != null && !Number.isFinite(item.selfPerSq)));
    assert.equal(blocked.cells[0].selfPerSq === 0, false);
  });

  it("TEST A and B: project duration follows in-house production and is not rounded before use", () => {
    const state = projectBoard();
    const fiveHundred = modelProject(state, 500);
    const thousand = modelProject(state, 1000);
    assert.equal(fiveHundred.inHouse.productionDays, 25);
    assert.equal(fiveHundred.inHouse.scheduleDays, 25);
    assert.equal(thousand.inHouse.productionDays, 50);
    assert.equal(thousand.inHouse.scheduleDays, 50);
    const fractional = modelProject({ ...state, crewProduction: 30 }, 500);
    assert.ok(Math.abs(fractional.inHouse.productionDays - 500 / 30) < 1e-9);
    assert.equal(fractional.inHouse.scheduleDays, 17);
    assert.ok(Math.abs(fractional.inHouse.total - 3000 * (500 / 30)) < 0.02);
    assert.ok(Math.abs(fractional.inHouse.total - 3000 * 17) > 1);
  });

  it("TEST C D E: project totals use daily cost times fractional days and subcontract duration", () => {
    const state = projectBoard();
    const before = structuredClone(state);
    const profiles = defaultRateProfiles();
    const profileCopy = structuredClone(profiles);
    const project = modelProject(state, 500);
    assert.equal(project.inHouse.productionDays, 25);
    assert.ok(Math.abs(project.inHouse.total - 75000) < 0.02, String(project.inHouse.total));
    assert.ok(Math.abs(project.inHouse.perSq - 150) < 0.02);
    assert.ok(Math.abs(project.inHouse.total - buildDashboard(state).selfPerSq * 500) < 0.02);
    assert.ok(Math.abs(project.inHouse.lines.reduce((sum, line) => sum + line.total, 0) - project.inHouse.total) < 0.02);
    assert.equal(project.subcontract.productionDays, 20);
    const labor = project.subcontract.lines.find((line) => line.id === "labor");
    const supervision = project.subcontract.lines.find((line) => line.id === "supervision");
    assert.ok(Math.abs((labor?.total ?? 0) - 87500) < 0.02);
    assert.ok(Math.abs((supervision?.total ?? 0) - 10000) < 0.02);
    assert.ok(Math.abs(project.subcontract.total - 97500) < 0.02, String(project.subcontract.total));
    assert.ok(Math.abs(project.subcontract.perSq - 195) < 0.02);
    assert.ok(Math.abs(project.subcontract.lines.reduce((sum, line) => sum + line.total, 0) - project.subcontract.total) < 0.02);
    assert.ok(Math.abs(project.retained - 10000) < 0.02);
    assert.ok(Math.abs(project.difference - 22500) < 0.02);
    assert.equal(project.lower, "self");
    assert.equal(project.inHouse.paidLaborHours, 8 * 1 * 25);
    assert.equal(project.inHouse.crewHours, 8 * 25);
    assert.deepEqual(state, before);
    assert.deepEqual(profiles, profileCopy);
  });

  it("TEST F and G: quantity scales variable costs, fixed costs stay once, and productions stay independent", () => {
    const state = projectBoard();
    const fixed = updateSubLine(state, "sub-direct", { basis: "fixed", amount: 1000, bucket: "retained", coversSquares: null });
    const small = modelProject(fixed, 500);
    const large = modelProject(fixed, 1000);
    assert.equal(large.inHouse.productionDays, small.inHouse.productionDays * 2);
    assert.equal(large.subcontract.productionDays, small.subcontract.productionDays * 2);
    assert.ok(Math.abs(large.inHouse.total - small.inHouse.total * 2) < 0.02);
    assert.ok(Math.abs(small.subcontract.total - 98500) < 0.02, String(small.subcontract.total));
    assert.ok(Math.abs(large.subcontract.total - 196000) < 0.02, String(large.subcontract.total));
    assert.equal(small.fixedOnce, 1000);
    assert.equal(large.fixedOnce, 1000);
    assert.equal(fixed.crewProduction, 20);
    assert.equal(fixed.subcontractProduction, 25);
    const slower = modelProject({ ...fixed, crewProduction: 10 }, 500);
    assert.equal(slower.inHouse.productionDays, 50);
    assert.ok(Math.abs(slower.inHouse.total - 150000) < 0.02);
    assert.ok(Math.abs(slower.subcontract.total - small.subcontract.total) < 0.02);
    assert.equal(slower.subcontractProduction, 25);
    assert.equal(slower.inHouseProduction, 10);
    const hours = applyProjectOverrides(state, { paidHours: 10 });
    assert.equal(state.crewProduction, 20);
    assert.equal(hours.crewProduction, 20);
    assert.equal(hours.subcontractProduction, 25);
    const longerDay = modelProject(hours, 500);
    const straight = modelProject(state, 500);
    assert.equal(longerDay.inHouse.productionDays, straight.inHouse.productionDays);
    assert.ok(longerDay.inHouse.total > straight.inHouse.total);
    assert.ok(Math.abs(longerDay.subcontract.total - straight.subcontract.total) < 0.02);
    const blocked = modelProject(state, 0);
    assert.match(blocked.blocked ?? "", /not replaced/);
    assert.equal(blocked.lower, null);
    assert.equal(state.crewProduction, 20);
  });
});

function laborBoard() {
  const base = defaultState();
  return {
    ...base,
    positions: [{ id: "crew", role: "Installer", headcount: 8, wage: 30 }],
    burdenLines: base.burdenLines.map((line) => ({ ...line, percent: line.id === "other" ? 0.35 : 0, hourly: 0 })),
    otherOverhead: 0,
    consumables: 0,
    selfSupervision: 0,
    subSupervision: 500,
    subRate: 450,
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
    mobilization: 0,
    paidTravelHours: 0,
    equipRental: 0,
    equipOwnership: 0,
    equipFuel: 0,
    equipMaintenance: 0,
    deployment: "local" as const,
    crewProduction: 16,
    subcontractProduction: 20,
    subcontractProductionSource: "entered" as const,
    productiveHours: null,
    ot: "base" as const,
    otHours: 0,
    highOtHours: 0,
    otMultiplier: 1.5,
    burdenOnOt: true,
    weeklyOtAfter: 40,
    dailyOtAfter: null,
    schedule: "5x8" as const,
    hoursPerDay: 8,
    daysPerWeek: 5,
  };
}

function projectBoard() {
  const base = defaultState();
  return {
    ...base,
    positions: [{ id: "crew", role: "Installer", headcount: 1, wage: 375 }],
    burdenLines: base.burdenLines.map((line) => ({ ...line, percent: 0, hourly: 0 })),
    hoursPerDay: 8,
    ot: "base" as const,
    otHours: 0,
    highOtHours: 0,
    otherOverhead: 0,
    consumables: 0,
    selfSupervision: 0,
    subSupervision: 500,
    subRate: 175,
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
    mobilization: 0,
    paidTravelHours: 0,
    equipRental: 0,
    equipOwnership: 0,
    equipFuel: 0,
    equipMaintenance: 0,
    deployment: "local" as const,
    crewProduction: 20,
    subcontractProduction: 25,
    subcontractProductionSource: "entered" as const,
    productiveHours: null,
    burdenOnOt: true,
    otMultiplier: 1.5,
    weeklyOtAfter: 40,
    dailyOtAfter: null,
    schedule: "5x8" as const,
    daysPerWeek: 5,
    includeExclusions: false,
  };
}

describe("single-screen comparison", () => {
  it("prices the open project from one labor rate and a clean subcontract quote", () => {
    const state = defaultState();
    for (const quantity of [250, 500, 1000, 5000]) {
      const project = modelProject({ ...state, projectQuantity: quantity }, quantity);
      const days = quantity / 16;
      assert.equal(project.inHouse.productionDays, days);
      assert.equal(project.inHouse.paidLaborHours, 8 * 8 * days);
      assert.equal(project.inHouse.total, 2880 * days);
      assert.equal(project.inHouse.perSq, 180);
      assert.equal(project.subcontract.total, 175 * quantity);
      assert.equal(project.subcontract.perSq, 175);
      assert.equal(project.difference, 175 * quantity - 2880 * days);
      assert.equal(project.lower, "sub");
    }
  });

  it("follows the selected rate, crew, production, and workday without a hidden burden", () => {
    const base = defaultState();
    for (const rate of [45, 50, 60]) {
      const state = withUniformWage(base, rate);
      const day = buildDashboard(state);
      assert.equal(day.burdenedRate, rate);
      assert.equal(day.burden, 0);
      assert.equal(day.selfDay, 8 * rate * 8);
      assert.equal(modelProject(state, 500).inHouse.total, 8 * rate * 8 * (500 / 16));
    }
    for (const crew of [5, 6, 7, 8, 9, 10]) {
      const state = withCrewSize(base, crew);
      assert.equal(state.crewProduction, 16);
      assert.equal(buildDashboard(state).selfDay, crew * 45 * 8);
    }
    for (const production of [8, 12, 16, 20, 24, 32]) {
      const state = { ...base, crewProduction: production };
      const project = modelProject(state, 500);
      assert.equal(project.inHouse.productionDays, 500 / production);
      assert.equal(project.inHouse.total, 2880 * (500 / production));
      assert.equal(project.subcontract.total, 87500);
    }
    const ten = withPaidHours(base, 10);
    const priced = buildDashboard(ten);
    assert.equal(priced.crewSquares, 16);
    assert.equal(priced.dayParts.overtime, 8 * 45 * 2 * 1.5);
    assert.equal(modelProject(ten, 500).inHouse.total, priced.selfDay * (500 / 16));
    assert.equal(modelProject(ten, 500).subcontract.total, 87500);
  });

  it("keeps a subcontract quote equal to the price until an extra cost is entered", () => {
    const clean = modelProject(defaultState(), 500);
    assert.equal(clean.subcontract.total, 87500);
    assert.equal(clean.retained, 0);
    const supervision = { ...defaultState(), subSupervision: 500, subcontractProduction: 16 };
    const withDay = modelProject(supervision, 500);
    assert.ok(Math.abs(withDay.subcontract.total - (87500 + 500 * (500 / 16))) < 0.02);
    assert.ok(Math.abs(withDay.subcontract.perSq - (175 + 500 / 16)) < 0.02);
    const plain = subcontractTransparency(buildDashboard(defaultState()));
    assert.equal(plain.hasAdditional, false);
    const extra = subcontractTransparency(buildDashboard({ ...defaultState(), includeExclusions: true, hiddenCost: 12 }));
    assert.equal(extra.hasAdditional, true);
    assert.ok(Math.abs(extra.quote - 175) < 0.001);
    assert.ok(Math.abs(extra.additional - 12) < 0.001);
    assert.ok(Math.abs(extra.adjusted - 187) < 0.001);
  });

  it("prices optimizer crews at the open rate and project size, and skips a missing production assumption", () => {
    const state = withUniformWage({ ...defaultState(), projectQuantity: 500 }, 50);
    const template = { id: "old", name: "Old template", positions: [{ id: "i", role: "Installer", headcount: 6, wage: 37.75 }], locked: true };
    const compared = compareCrewSizes(state, [template], { mode: "same", squaresPerWorker: null });
    const smaller = compared.cards.find((card) => card.id === "smaller");
    assert.ok(smaller);
    assert.equal(smaller?.headcount, 7);
    assert.equal(smaller?.burdenedRate, 50);
    assert.ok(smaller?.positions.every((position) => position.wage === 50));
    assert.ok(Math.abs((smaller?.projectTotal ?? 0) - 7 * 50 * 8 * (500 / 16)) < 0.02);
    assert.match(compared.disclaimer, /50/);
    assert.doesNotMatch(compared.disclaimer, /37\.75/);
    const missing = compareCrewSizes(state, [], { mode: "per-worker", squaresPerWorker: null });
    assert.equal(missing.cards[1].eligibility, "PRODUCTION ASSUMPTION REQUIRED");
    assert.equal(missing.cards[1].ranked, false);
    assert.ok(!Number.isFinite(missing.cards[1].projectTotal));
    const request = optimizerRequestFromState(state);
    assert.equal(request.roles[0].wage, 50);
    const ranked = optimizeCrews(state, { ...request, minCrew: 8, maxCrew: 8 });
    assert.equal(ranked.crews[0]?.burdenedRate, 50);
  });

  it("keeps the slider and the typed project size on the same quantity", () => {
    assert.equal(projectSizeFromSlider(500), 500);
    assert.equal(projectSizeFromSlider(510), 500);
    assert.equal(projectSizeFromSlider(1), 1);
    assert.equal(projectSizeFromSlider(0), 1);
    assert.equal(projectSizeFromSlider(5000), 5000);
    assert.equal(projectSizeFromSlider(9000), 5000);
    assert.equal(projectSizeFromField(510), 510);
    assert.equal(projectSizeFromField(8000), 8000);
    assert.equal(projectSizeFromField(0), null);
    assert.equal(projectSizeFromField(Number.NaN), null);
    const saved = normalizeState({ projectQuantity: 1250, subRate: 175 });
    assert.equal(saved.projectQuantity, 1250);
    assert.equal(modelProject(saved, saved.projectQuantity).quantity, 1250);
    assert.equal(normalizeState({}).projectQuantity, 500);
  });
});

describe("defect corrections", () => {
  it("keeps retired defaults until a person confirms, and does not treat an entered amount as inherited", () => {
    const legacy = normalizeState({
      positions: [{ id: "installers", role: "Installer", headcount: 8, wage: 37.75 }],
      burdenOther: 0.4,
      otherOverhead: 1,
      subSupervision: 500,
      subRate: 175,
      projectQuantity: 500,
    });
    assert.equal(legacy.positions[0].wage, 45);
    assert.equal(legacy.otherOverhead, 1);
    assert.equal(legacy.subSupervision, 500);
    assert.equal(legacy.overheadEntry, undefined);
    assert.deepEqual(unconfirmedRetiredCosts(legacy), { overhead: true, supervision: true });
    assert.equal(buildDashboard(legacy).burden, 0);
    const priced = modelProject(legacy, 500);
    assert.equal(priced.inHouse.total, 90500);
    assert.equal(priced.subcontract.total, 103125);
    assert.equal(priced.lower, priced.difference > 0 ? "self" : "sub");
    assert.equal(priced.lower, "self");
    assert.ok(includedCostLabels(legacy).length >= 2);
    assert.ok(includedCostLabels(legacy).some((label) => label.includes("$1.00/SQ")));
    assert.ok(includedCostLabels(legacy).some((label) => label.includes("$500.00/day")));

    const kept = keepRetiredCosts(legacy);
    assert.equal(kept.otherOverhead, 1);
    assert.equal(kept.subSupervision, 500);
    assert.equal(kept.overheadEntry, "entered");
    assert.equal(kept.subSupervisionEntry, "entered");
    assert.deepEqual(unconfirmedRetiredCosts(kept), { overhead: false, supervision: false });
    const reloaded = normalizeState(JSON.parse(JSON.stringify(kept)));
    assert.equal(reloaded.overheadEntry, "entered");
    assert.equal(reloaded.subSupervisionEntry, "entered");
    assert.equal(modelProject(reloaded, 500).inHouse.total, priced.inHouse.total);
    assert.equal(modelProject(reloaded, 500).subcontract.total, priced.subcontract.total);
    assert.equal(modelProject(reloaded, 500).lower, priced.lower);

    const intentional = normalizeState({ otherOverhead: 1, overheadEntry: "entered", subSupervision: 200, subSupervisionEntry: "entered" });
    assert.deepEqual(unconfirmedRetiredCosts(intentional), { overhead: false, supervision: false });
    const untouched = removeRetiredDefaults(intentional);
    assert.equal(untouched.otherOverhead, 1);
    assert.equal(untouched.subSupervision, 200);

    const otherAmounts = normalizeState({ otherOverhead: 2, subSupervision: 125 });
    assert.deepEqual(unconfirmedRetiredCosts(otherAmounts), { overhead: false, supervision: false });
    assert.equal(removeRetiredDefaults(otherAmounts).otherOverhead, 2);
    assert.equal(removeRetiredDefaults(otherAmounts).subSupervision, 125);

    const cleared = removeRetiredDefaults(legacy);
    assert.equal(cleared.otherOverhead, 0);
    assert.equal(cleared.subSupervision, 0);
    const fresh = modelProject(cleared, 500);
    assert.equal(fresh.inHouse.total, 90000);
    assert.equal(fresh.subcontract.total, 87500);
    assert.equal(fresh.lower, "sub");
    assert.equal(fresh.difference, -2500);
    const clearedAgain = normalizeState(JSON.parse(JSON.stringify(cleared)));
    assert.equal(modelProject(clearedAgain, 500).inHouse.total, 90000);
    assert.equal(modelProject(clearedAgain, 500).subcontract.total, 87500);
  });

  it("compares one worker down and one worker up at the open rate", () => {
    const template = { id: "old", name: "Old template", positions: [{ id: "i", role: "Installer", headcount: 6, wage: 37.75 }], locked: true };
    for (const heads of [6, 7, 8, 9, 10, 11]) {
      const state = withCrewSize(withUniformWage(defaultState(), 60), heads);
      const cards = compareCrewSizes(state, [template, ...defaultCrews()], { mode: "same", squaresPerWorker: null });
      assert.deepEqual(cards.cards.map((card) => card.id), ["current", "smaller", "larger"]);
      assert.deepEqual(cards.cards.map((card) => card.headcount), [heads, heads - 1, heads + 1]);
      for (const card of cards.cards) {
        assert.equal(card.burdenedRate, 60);
        assert.ok(card.positions.every((position) => position.wage === 60));
        assert.equal(card.production, 16);
      }
      assert.ok(Math.abs(cards.cards[0].selfDay - heads * 60 * 8) < 0.02);
      assert.ok(Math.abs((cards.cards[1].projectTotal ?? 0) - (heads - 1) * 60 * 8 * (500 / 16)) < 0.02);
    }
    const missing = compareCrewSizes(defaultState(), defaultCrews(), { mode: "per-worker", squaresPerWorker: null });
    assert.equal(missing.cards[1].ranked, false);
    assert.equal(missing.cards[1].eligibility, "PRODUCTION ASSUMPTION REQUIRED");
    assert.equal(missing.cards[1].headcount, 7);
  });

  it("prices optimizer crews with the same weekly overtime as the dashboard", () => {
    const state = defaultState();
    const request = optimizerRequestFromState(applySchedule(state, "5x10"));
    assert.equal(request.hoursPerDay, 10);
    const ranked = optimizeCrews(applySchedule(state, "5x10"), { ...request, minCrew: 8, maxCrew: 8 });
    assert.equal(ranked.crews.length, 1);
    assert.ok(Math.abs(ranked.crews[0].selfDay - 3960) < 0.02);
    assert.equal(ranked.crews[0].burdenedRate, 45);
    const forced = optimizeCrews(state, {
      ...optimizerRequestFromState(state),
      hoursPerDay: 10,
      schedule: "5x8",
      minCrew: 8,
      maxCrew: 8,
    });
    assert.ok(Math.abs(forced.crews[0].selfDay - 3960) < 0.02);
    assert.notEqual(forced.crews[0].selfDay, 3600);
  });

  it("stores a union scale at the labor-rate floor and does not add fringe", () => {
    const dallas = applyUnionScale(defaultState(), "dallas-local-123");
    assert.equal(dallas.positions[0].wage, 45);
    assert.equal(blendedWage(dallas.positions), 45);
    assert.equal(buildDashboard(dallas).burdenedRate, 45);
    assert.equal(buildDashboard(dallas).burden, 0);
    assert.equal(buildDashboard(dallas).selfDay, 2880);
    const denver = applyUnionScale(defaultState(), "denver-local-58");
    assert.equal(denver.positions[0].wage, 45);
    assert.ok(Math.abs(buildDashboard(denver).burdenedRate - 45) < 0.001);
    const chicago = applyUnionScale(defaultState(), "chicago-local-11");
    assert.ok(Math.abs(chicago.positions[0].wage - 53.75) < 0.001);
    assert.ok(Math.abs(buildDashboard(chicago).burdenedRate - 53.75) < 0.001);
    assert.ok(buildDashboard(chicago).burdenedRate < 60);
    const saved = normalizeState(JSON.parse(JSON.stringify(dallas)));
    assert.equal(saved.positions[0].wage, 45);
    assert.equal(buildDashboard(saved).selfDay, buildDashboard(dallas).selfDay);
    assert.equal(modelProject(saved, 500).inHouse.total, modelProject(dallas, 500).inHouse.total);
    assert.equal(modelProject(saved, 500).lower, modelProject(dallas, 500).lower);
  });
});
