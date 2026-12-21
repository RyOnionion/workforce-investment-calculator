import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyRate, applyUnionScale, blendedWage, buildDashboard, defaultLibrary, defaultState } from "./dashboard-model.ts";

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

  it("loads the Chicago roofers package without treating it as a GRG verified rate", () => {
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
});
