import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyBurdenProfile, applyFederalWageBases, applyManualUnion, applyRate, applyRateProfile, applyUnionScale, assumptionStatus, blendedWage, buildDashboard, burdenWarnings, classifyPosition, classificationConfirmed, compareCrewSizes, compareRateVersions, compareScenarios, defaultBurdenProfiles, defaultCrews, defaultLibrary, defaultRateProfiles, defaultState, editSubAmount, explainCostGap, foremanCount, normalizeState, optimizeCrews, optimizerRequestFromState, positionCountsAsForeman, productionSensitivity, rateFlag, rateTransparency, referenceScenarios, regionalProblem, scenarioProblems, selectLaborClass, selectMarket, sensitivityNarrative, strategySlices, unionNotice, updateSubLine, withLaborClass, withMarket, withWorkerProduction } from "./dashboard-model.ts";

describe("workforce iq dashboard", () => {
  it("keeps the straight-time quote comparison from the existing model", () => {
    const result = buildDashboard(defaultState());
    assert.ok(Math.abs(result.selfPerSq - 179) < 0.02, String(result.selfPerSq));
    assert.ok(Math.abs(result.subPerSq - 481.25) < 0.02, String(result.subPerSq));
    assert.equal(result.cheaper, "self");
    assert.ok(Math.abs(result.burdenedRate - 44.5) < 0.01);
    assert.equal(result.statusLabel, "Estimating assumption");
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

  it("adds per diem for a traveling crew and not for a local crew", () => {
    const local = buildDashboard(defaultState());
    const travel = buildDashboard({ ...defaultState(), deployment: "traveling" });
    const hybrid = buildDashboard({ ...defaultState(), deployment: "hybrid" });
    assert.ok(Math.abs(travel.selfPerSq - local.selfPerSq - (50 * 8) / 16) < 0.02);
    assert.ok(Math.abs(hybrid.selfPerSq - local.selfPerSq - (50 * 8) / 32) < 0.02);
    assert.ok(Math.abs(local.subPerSq - travel.subPerSq) < 0.001);
  });

  it("puts self-perform above break-even at the default pace", () => {
    const result = buildDashboard(defaultState());
    assert.equal(result.crewSquares, 16);
    assert.ok(result.breakEven < result.crewSquares);
    assert.equal(result.aboveBreakEven, true);
    assert.ok(result.productionGap !== null && result.productionGap > 0);
  });

  it("does not double-count supervision or exclusions", () => {
    const withSelf = buildDashboard({ ...defaultState(), selfSupervision: 400 });
    const base = buildDashboard(defaultState());
    assert.ok(withSelf.selfPerSq > base.selfPerSq);
    assert.ok(Math.abs(withSelf.subPerSq - base.subPerSq) < 0.001);
    const withExclusions = buildDashboard({ ...defaultState(), includeExclusions: true });
    assert.ok(Math.abs(withExclusions.subPerSq - base.subPerSq - 45.7624) < 0.02);
    assert.ok(Math.abs(withExclusions.selfPerSq - base.selfPerSq) < 0.001);
  });

  it("applies a library rate only when asked", () => {
    const [estimating] = defaultLibrary();
    const changed = applyRate(defaultState(), { ...estimating, value: 60, status: "verified" });
    assert.equal(changed.rateStatus, "verified");
    assert.ok(Math.abs(buildDashboard(changed).burdenedRate - 60) < 0.05);
    assert.ok(Math.abs(buildDashboard(defaultState()).burdenedRate - 44.5) < 0.01);
  });

  it("loads the Chicago roofers package without marking it a verified company rate", () => {
    const chicago = buildDashboard(applyUnionScale(defaultState(), "chicago-local-11"));
    assert.ok(Math.abs(chicago.blendedWage - 53.75) < 0.001);
    assert.ok(Math.abs(chicago.burdenedRate - 86.92) < 0.02);
    assert.equal(chicago.statusLabel, "Published union scale");
    const dallas = buildDashboard(applyUnionScale(defaultState(), "dallas-local-123"));
    assert.ok(Math.abs(dallas.blendedWage - 29.71) < 0.001);
    assert.ok(Math.abs(dallas.burdenedRate - 29.71) < 0.001);
  });

  it("scales crew squares when overtime hours are paid", () => {
    const result = buildDashboard({ ...defaultState(), ot: "current", otHours: 2 });
    assert.ok(Math.abs(result.crewSquares - 20) < 0.05, String(result.crewSquares));
    assert.ok(Math.abs(result.straightCrewSquares - 16) < 0.05);
  });

  it("prices each position and weights the blended burdened rate", () => {
    const state = defaultState();
    state.burdenLines = state.burdenLines.map((line) => (line.id === "other" ? { ...line, excluded: true } : line.id === "benefits-health" ? { ...line, basis: "hourly", hourly: 4 } : line));
    state.positions = [
      { id: "foreman", role: "Foreman", headcount: 1, wage: 40 },
      { id: "installer", role: "Installer", headcount: 3, wage: 30 },
    ];
    const result = buildDashboard(state);
    assert.ok(Math.abs(result.positionRates[0].burdenedRate - 44) < 0.001);
    assert.ok(Math.abs(result.positionRates[1].burdenedRate - 34) < 0.001);
    assert.ok(Math.abs(result.burdenedRate - 36.5) < 0.001);
  });

  it("leaves an excluded line out of the rate", () => {
    const state = defaultState();
    state.burdenLines = state.burdenLines.map((line) => (line.group === "other" ? { ...line, excluded: true } : line));
    const result = buildDashboard(state);
    assert.ok(Math.abs(result.burdenedRate - 37.75) < 0.001);
    assert.equal(burdenWarnings(state.burdenLines).length, 0);
  });

  it("warns when detailed lines sit on top of the other-cost bucket", () => {
    const lines = defaultState().burdenLines.map((line) => (line.id === "tax-ss" ? { ...line, percent: 0.062 } : line));
    assert.equal(burdenWarnings(lines).length, 1);
  });

  it("keeps an older saved burden percent when the scenario has no lines", () => {
    const legacy = defaultState();
    const { burdenLines, ...rest } = legacy;
    const restored = normalizeState({ ...rest, burdenTax: 0.05, burdenOther: 0.1, burdenLines: undefined });
    const result = buildDashboard(restored);
    assert.ok(Math.abs(result.burden - 0.15) < 0.0001);
    assert.ok(burdenLines);
  });

  it("applies a published fringe profile without adding the open-shop bucket", () => {
    const profile = defaultBurdenProfiles().find((item) => item.id === "profile-chicago-local-11");
    assert.ok(profile);
    const result = buildDashboard(applyBurdenProfile({ ...defaultState(), positions: defaultState().positions.map((position) => ({ ...position, wage: 53.75 })) }, profile!));
    assert.ok(Math.abs(result.burdenedRate - 86.92) < 0.02);
    assert.equal(result.burdenWarnings.length, 0);
  });

  it("keeps the cost rows in the same unit as the totals", () => {
    const result = buildDashboard(defaultState());
    const self = result.parts.reduce((sum, part) => sum + (part.self ?? 0), 0);
    const sub = result.parts.reduce((sum, part) => sum + (part.sub ?? 0), 0);
    assert.ok(Math.abs(self - result.selfPerSq) < 0.02, String(self));
    assert.ok(Math.abs(sub - result.subPerSq) < 0.02, String(sub));
  });

  it("prices a long day with burden once and scales squares with the extra hours", () => {
    const result = buildDashboard({ ...defaultState(), ot: "high", highOtHours: 4 });
    const burden = 44.5 / 37.75 - 1;
    const manDay = 44.5 * 8 + 37.75 * 1.5 * 4 * (1 + burden);
    const squares = 16 * (12 / 8);
    assert.ok(Math.abs(result.crewSquares - squares) < 0.05);
    assert.ok(Math.abs(result.selfPerSq - (manDay * 8) / squares - 1) < 0.05, String(result.selfPerSq));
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
    const labor = (40 + 5) * 8 + 40 * 1.5 * 2 + 5 * 2;
    const squares = 10 * (10 / 8);
    assert.ok(Math.abs(result.selfPerSq - labor / squares) < 0.02, String(result.selfPerSq));
  });

  it("keeps company equipment out of the in-house total until excluded costs are included", () => {
    const off = buildDashboard({ ...defaultState(), subEquipment: 12 });
    const on = buildDashboard({ ...defaultState(), subEquipment: 12, includeExclusions: true });
    assert.ok(Math.abs(off.subPerSq - buildDashboard(defaultState()).subPerSq) < 0.001);
    assert.ok(Math.abs(on.subPerSq - off.subPerSq - 12 - 45.7624) < 0.02);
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
    const regularWage = (44.5 * 2 * 8) / 16;
    const overtimeWage = (44.5 * 1.5 * 2 * 8) / 16;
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
    const annual = 37.75 * 2080;
    const expected = 37.75 * (1 + 0.062 * Math.min(1, 184500 / annual) + 0.0145 + 0.006 * Math.min(1, 7000 / annual));
    assert.ok(Math.abs(under.burdenedRate - expected) < 0.02, `${under.burdenedRate} vs ${expected}`);
    const capped = buildDashboard({ ...state, ytdWages: 184500 });
    const futaOnly = 37.75 * (1 + 0.0145);
    assert.ok(Math.abs(capped.burdenedRate - futaOnly) < 0.02, String(capped.burdenedRate));
    assert.equal(state.burdenLines.find((line) => line.id === "tax-ss")?.wageBaseSource.includes("2026"), true);
  });

  it("does not treat the open-shop wage as a Phoenix or Atlanta union rate", () => {
    const phoenix = withLaborClass({ ...defaultState(), market: "Phoenix" }, "Union");
    const atlanta = withMarket({ ...defaultState(), laborClass: "Union" }, "Atlanta");
    assert.equal(unionNotice(phoenix), "Verified union rate unavailable.");
    assert.equal(unionNotice(atlanta), "Verified union rate unavailable.");
    assert.equal(phoenix.positions[0].wage, 37.75);
    assert.equal(phoenix.rateStatus, "assumption");
    const chicago = withLaborClass({ ...defaultState(), market: "Chicago" }, "Union");
    assert.equal(chicago.market, "Chicago");
    assert.ok(Math.abs(chicago.positions[0].wage - 53.75) < 0.001);
    const manual = applyManualUnion({
      ...phoenix,
      manualUnion: { wage: 41, benefit: 9, source: "Local dispatch sheet", effectiveDate: "2026-06-01", laborClass: "Union", jurisdiction: "Phoenix" },
    });
    assert.equal(manual.positions[0].wage, 41);
    assert.ok(Math.abs(buildDashboard(manual).burdenedRate - 50) < 0.02);
    assert.equal(manual.rateStatus, "verified");
    assert.equal(regionalProblem(0), regionalProblem(0));
  });

  it("rejects a regional factor of zero instead of treating it as one", () => {
    const valid = buildDashboard(defaultState());
    const zeroState = { ...defaultState(), regional: 0 as number | null };
    const zero = buildDashboard(zeroState);
    const blank = buildDashboard({ ...defaultState(), regional: null });
    const negative = buildDashboard({ ...defaultState(), regional: -1 });
    assert.equal(regionalProblem(0), "Regional factor must be greater than zero. This value is not used.");
    assert.equal(zero.blocked, regionalProblem(0));
    assert.ok(!Number.isFinite(zero.selfPerSq));
    assert.ok(!Number.isFinite(blank.selfPerSq));
    assert.ok(!Number.isFinite(negative.selfPerSq));
    assert.ok(Math.abs(valid.selfPerSq - 179) < 0.02);
    assert.equal(zeroState.regional, 0);
    assert.equal(burdenWarnings(defaultState().burdenLines).length >= 0, true);
  });

  it("prices drivers and passengers separately and does not change a rate that is below minimum wage", () => {
    const traveling = { ...defaultState(), deployment: "traveling" as const, perDiem: 0 };
    const drivers = buildDashboard({ ...traveling, driverCount: 1, driverHours: 2, driverPayPercent: 1, passengerCount: 0 });
    const passengers = buildDashboard({ ...traveling, passengerCount: 1, passengerHours: 2, passengerPayPercent: 0.5, driverCount: 0 });
    const both = buildDashboard({ ...traveling, driverCount: 1, driverHours: 2, passengerCount: 1, passengerHours: 2, passengerPayPercent: 0.5 });
    const quiet = buildDashboard(traveling);
    const burden = 44.5 / 37.75 - 1;
    const driverCost = 37.75 * 2 + 37.75 * 0.5 * 2 + burden * (37.75 * 2 + 37.75 * 0.5 * 2);
    const passengerCost = driverCost * 0.5;
    assert.ok(Math.abs(drivers.travel.driverWages - 75.5) < 0.02);
    assert.ok(Math.abs(drivers.travel.overtimePremium - 37.75) < 0.02);
    assert.ok(Math.abs(drivers.selfPerSq - quiet.selfPerSq - driverCost / 16) < 0.05);
    assert.equal(drivers.crewSquares, 16);
    assert.equal(passengers.travel.driverWages, 0);
    assert.ok(Math.abs(passengers.travel.passengerWages - 37.75) < 0.02);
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
    assert.equal(rows[0].state.positions[0].wage, 37.75);
    assert.ok(Math.abs(first[0].unitCost - local.selfPerSq) < 0.001);
    assert.ok(Math.abs(first[0].dayCost - local.selfDay) < 0.001);
    assert.ok(Math.abs(first[0].result.laborCostPerHour - 44.5) < 0.02);
    assert.ok(Math.abs(first[0].result.laborHoursPerSq - 4) < 0.001);
    assert.ok(Math.abs(first[2].unitCost - sub.subPerSq) < 0.001);
    assert.notEqual(first[0].unitCost, second[0].unitCost);
    assert.equal(first[1].unitCost, second[1].unitCost);
    assert.equal(first[2].unitCost, second[2].unitCost);
    assert.equal(first[0].lowest, true);
    assert.ok(first[2].delta > 0);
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
    const uncovered = optimizeCrews(state, { ...request, minSupervisors: 1 });
    assert.equal(uncovered.crews.length, 0);
    const stated = optimizeCrews(state, { ...request, productivity: "per-worker", squaresPerWorker: 2 });
    assert.equal(stated.crews.find((crew) => crew.headcount === 6)?.crewProduction, 12);
    assert.equal(stated.crews.find((crew) => crew.headcount === 8)?.crewProduction, 16);
  });

  it("keeps job titles separate from foreman and production rules", () => {
    const state = { ...defaultState(), otherOverhead: 0, selfSupervision: 0, consumables: 0 };
    const legacy = normalizeState({ positions: [{ id: "a", role: "Lead Foreman", headcount: 3, wage: 40 }] });
    assert.equal(legacy.positions[0].role, "Lead Foreman");
    assert.equal(legacy.positions[0].headcount, 3);
    assert.equal(legacy.positions[0].wage, 40);
    assert.equal(legacy.positions[0].classification, undefined);
    assert.equal(legacy.positions[0].countsAsForeman, undefined);
    assert.equal(positionCountsAsForeman(legacy.positions[0]), false);
    assert.equal(classificationConfirmed(legacy.positions), false);
    assert.equal(legacy.minForemen, 1);
    assert.equal(legacy.minForemenConfirmed, false);
    const titled = compareCrewSizes({ ...state, positions: [{ id: "l", role: "Lead Roofer", headcount: 4, wage: 32 }, { id: "r", role: "Roofer", headcount: 4, wage: 27 }] }, defaultCrews(), { mode: "same", squaresPerWorker: null });
    assert.equal(titled.cards.map((card) => card.headcount).join(","), "8,7,9");
    assert.match(titled.assumption, /unconfirmed/i);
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
    assert.equal(leadOnly.countsAsForeman, false);
    assert.equal(leadOnly.countsAsProduction, true);

    const open = { ...crew, minForemen: 0, minForemenConfirmed: true, positions: [crew.positions[0], { ...crew.positions[2], headcount: 1 }] };
    const dropped = compareCrewSizes(open, [], { mode: "same", squaresPerWorker: null });
    assert.equal(dropped.cards[1].foremen, 0);
    assert.equal(dropped.cards[1].feasible, true);

    const strict = compareCrewSizes({ ...crew, minForemen: 2 }, [], { mode: "same", squaresPerWorker: null });
    assert.equal(strict.cards[0].feasible, false);
    assert.match(strict.cards[0].missing ?? "", /NOT ELIGIBLE: SUPERVISION REQUIREMENT/);
    assert.match(strict.cards[0].missing ?? "", /minimum is 2/);
    assert.equal(strict.cards[1].ranked, false);
    assert.equal(strict.cards[2].ranked, false);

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
    assert.equal(Math.round(live.selfDay * 100) / 100, 2527.2);
    assert.equal(Math.round(live.selfPerSq * 100) / 100, 157.95);
    assert.equal(Math.round((35 + 64 + 135) * 1.35 * 100) / 100, 315.9);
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
    assert.equal(Math.round(smaller.selfDay * 100) / 100, 2235.6);
    assert.equal(Math.round(smaller.selfPerSq * 1000) / 1000, 139.725);
    assert.equal(Math.round(current.selfDay * 100) / 100, 2527.2);
    assert.equal(Math.round(current.selfPerSq * 100) / 100, 157.95);
    assert.equal(Math.round(larger.selfDay * 100) / 100, 2818.8);
    assert.equal(Math.round(larger.selfPerSq * 1000) / 1000, 176.175);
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
    const blocked = compareCrewSizes({ ...crew, minForemen: 2 }, [], { mode: "same", squaresPerWorker: null });
    assert.equal(blocked.cards[0].eligibility, "NOT ELIGIBLE");
    assert.match(blocked.cards[0].missing ?? "", /NOT ELIGIBLE: SUPERVISION REQUIREMENT/);
    const negative = compareCrewSizes({ ...crew, minForemen: -1 }, [], { mode: "same", squaresPerWorker: null });
    assert.equal(negative.cards[0].eligibility, "NOT ELIGIBLE");
    assert.equal(crew.minForemen, 1);
  });

  it("converts subcontract costs into the dashboard rate without assuming extras", () => {
    const current = buildDashboard(defaultState());
    assert.ok(Math.abs(current.subAdjusted - current.subPerSq) < 0.001);
    assert.ok(Math.abs(current.subQuote - 450) < 0.001);
    assert.ok(Math.abs(current.subRetained - 500 / 16) < 0.001);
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
    assert.ok(Math.abs(on.subPerSq - off.subPerSq - 12 - 45.7624) < 0.02);
    const fixed = buildDashboard(updateSubLine({ ...defaultState(), includeExclusions: true, hiddenCost: 0 }, "sub-direct", { basis: "fixed", amount: 800, coversSquares: 100, bucket: "excluded", quality: "known" }));
    const unpriced = buildDashboard(updateSubLine({ ...defaultState(), includeExclusions: true, hiddenCost: 0 }, "sub-direct", { basis: "fixed", amount: 800, coversSquares: null, bucket: "excluded" }));
    assert.ok(Math.abs(fixed.subExcluded - 8) < 0.001);
    assert.equal(unpriced.subExcluded, 0);
    assert.match(unpriced.subCostLines.find((line) => line.id === "sub-direct")?.note ?? "", /not spread/);
    const percent = buildDashboard(updateSubLine({ ...defaultState(), includeExclusions: true, hiddenCost: 0 }, "sub-contingency", { basis: "percent", amount: 10, bucket: "excluded", quality: "allowance" }));
    assert.ok(Math.abs(percent.subExcluded - 45) < 0.001);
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
    assert.equal(snapshot.subRate, 450);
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
    assert.ok(Math.abs(a.selfDay - 2592) < 0.001);
    assert.ok(Math.abs(a.selfPerSq - 162) < 0.001);
    const mixed = clean(0.35);
    mixed.positions = [
      { id: "f", role: "Foreman", headcount: 1, wage: 35 },
      { id: "l", role: "Lead", headcount: 2, wage: 32 },
      { id: "r", role: "Roofer", headcount: 5, wage: 27 },
    ];
    mixed.crewProduction = 16;
    const b = buildDashboard(mixed);
    assert.ok(Math.abs(b.blendedWage - 29.25) < 0.001);
    assert.ok(Math.abs(b.burdenedRate - 39.4875) < 0.001);
    assert.ok(Math.abs(b.selfDay - 2527.2) < 0.001);
    for (const squares of [12, 16, 20]) {
      const next = clean(0.35);
      next.positions = [{ id: "w", role: "Roofer", headcount: 8, wage: 30 }];
      next.crewProduction = squares;
      const expected = 2592 / squares;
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
    assert.ok(Math.abs(buildDashboard({ ...regional, regional: 1.2 }).selfDay - 288) < 0.001);
    const zeroRegional = { ...regional, regional: 0 };
    assert.equal(buildDashboard(zeroRegional).blocked, regionalProblem(0));
    assert.equal(zeroRegional.regional, 0);
    const first = clean(0);
    first.positions = [{ id: "w", role: "Roofer", headcount: 8, wage: 30 }];
    const second = structuredClone(first);
    second.positions[0].wage = 99;
    second.crewProduction = 10;
    assert.equal(first.positions[0].wage, 30);
    assert.ok(Math.abs(buildDashboard(first).selfPerSq - 120) < 0.001);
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
    assert.ok(Math.abs(local.travelExcluded.driverWages - 120) < 0.001);
    assert.ok(Math.abs(local.travelExcluded.passengerWages - 420) < 0.001);
    assert.equal(local.travelExcluded.overtimePremium, 0);
    assert.ok(Math.abs(local.selfDay - 1920) < 0.001);
    const traveling = buildDashboard({ ...localTravel, deployment: "traveling" });
    assert.equal(traveling.travelExcluded.total, 0);
    assert.ok(Math.abs(traveling.travelIncluded.driverWages - 120) < 0.001);
    assert.ok(Math.abs(traveling.travelIncluded.passengerWages - 420) < 0.001);
    assert.ok(Math.abs(traveling.travelIncluded.total - 540) < 0.001);
    assert.ok(Math.abs((traveling.parts.find((part) => part.label === "Travel")?.self ?? 0) * traveling.crewSquares - traveling.travelIncluded.total) < 0.001);
    const hybrid = buildDashboard({ ...localTravel, deployment: "hybrid", hybridShare: 0.5 });
    assert.ok(Math.abs(hybrid.travelIncluded.total - 270) < 0.001);
    assert.ok(Math.abs(hybrid.travelExcluded.total - 270) < 0.001);
    assert.ok(Math.abs(hybrid.selfDay - 2190) < 0.001);

    const supervision = updateSubLine(defaultState(), "sub-supervision", { basis: "sq", amount: 10 });
    const edited = editSubAmount(supervision, "sub-supervision", "day", "subSupervision", 12);
    assert.equal(edited.subLines?.find((line) => line.id === "sub-supervision")?.basis, "sq");
    assert.equal(edited.subLines?.find((line) => line.id === "sub-supervision")?.amount, 12);
    assert.ok(Math.abs(buildDashboard(edited).subPerSq - 462) < 0.02);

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
    assert.match(narrative.at ?? "", /\$179\.00\/SQ/);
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
    assert.equal(guarded.cards[1].composition, "2 Foreman");
    assert.equal(guarded.cards[2].composition, "2 Foreman, 2 Installer");
    assert.doesNotMatch(guarded.cards[2].composition, /8 Installer/);
    const lone = compareCrewSizes({ ...state, minForemen: 1, minForemenConfirmed: true, positions: [{ id: "f", role: "Foreman", headcount: 1, wage: 45, classification: "Foreman", countsAsForeman: true, countsAsProduction: false }] }, defaultCrews(), { mode: "same", squaresPerWorker: null });
    assert.match(lone.cards[1].missing ?? "", /NOT ELIGIBLE: SUPERVISION REQUIREMENT/);
    assert.equal(lone.cards[1].ranked, false);
    assert.equal(lone.cards[1].feasible, false);

    const rows = referenceScenarios();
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
    assert.match(rateTransparency(moved).warning ?? "", /was not replaced/);
    assert.equal(rateTransparency(moved).apply, "union");
    const applied = applyUnionScale(moved, "chicago-local-11");
    assert.ok(Math.abs(applied.positions[0].wage - 53.75) < 0.001);
    assert.equal(rateTransparency(applied).warning, null);
    const prevailing = selectLaborClass(custom, "Prevailing Wage");
    assert.equal(prevailing.positions[0].wage, 41);
    assert.equal(rateTransparency(prevailing).unavailable, "Verified rate unavailable.");
    assert.equal(rateTransparency(prevailing).apply, null);
    const blocked = buildDashboard({ ...defaultState(), positions: [{ id: "w", role: "Roofer", headcount: 8, wage: -10 }] });
    assert.match(blocked.blocked ?? "", /not changed to zero/);
  });

  it("keeps subcontract day costs on subcontract production when in-house production changes", () => {
    const state = { ...defaultState(), subcontractProduction: 20, subcontractProductionSource: "entered" as const };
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
    assert.ok(Math.abs(low.breakEven - daily / (475 - floor)) < 0.02);
    const moved = { ...state, subcontractProduction: 10 };
    assert.ok(Math.abs(buildDashboard(moved).subPerSq - 500) < 0.001);
    assert.equal(state.subcontractProduction, 20);
    const migrated = normalizeState({ market: "Phoenix" });
    assert.equal(migrated.subcontractProduction, 16);
    assert.equal(migrated.subcontractProductionSource, "illustrative");
    assert.equal(migrated.market, "Phoenix");
    const kept = { ...defaultState(), subcontractProduction: null, subcontractProductionSource: "entered" as const, crewProduction: 12 };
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
    const state = { ...defaultState(), subcontractProduction: 20, subcontractProductionSource: "entered" as const };
    for (const crewProduction of [12, 16, 20]) {
      const result = buildDashboard({ ...state, crewProduction });
      assert.ok(Math.abs(result.subPerSq - 475) < 0.001, String(result.subPerSq));
      assert.ok(Math.abs(result.subContractDay - 9000) < 0.001, String(result.subContractDay));
      assert.ok(Math.abs(result.subRetainedDay - 500) < 0.001, String(result.subRetainedDay));
      assert.ok(Math.abs(result.subExcludedDay) < 0.001);
      assert.ok(Math.abs(result.subDay - 9500) < 0.001, String(result.subDay));
      assert.ok(Math.abs(result.subDay - result.subAdjusted * result.subcontractSquares) < 0.02);
      assert.ok(Math.abs(result.breakEven - 2848 / (475 - 1)) < 0.001);
    }
    const slower = buildDashboard({ ...state, crewProduction: 16, subcontractProduction: 10 });
    assert.ok(Math.abs(slower.subDay - 5000) < 0.001);
    assert.ok(Math.abs(slower.subPerSq - 500) < 0.001);
    assert.ok(Math.abs(slower.selfPerSq - 179) < 0.001);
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
});
