import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { calculate, priceFromCost, pricingSignal } from "./calc.ts";
import { exampleById } from "./examples.ts";
import type { EstimateInput } from "./types.ts";

function cents(n: number): number {
  const sign = n < 0 ? -1 : 1;
  return (sign * Math.round((Math.abs(n) + Number.EPSILON) * 100)) / 100;
}

function inputOf(id: string): EstimateInput {
  const example = exampleById(id);
  assert.ok(example, id);
  return example.input;
}

function expectQuote(cost: number, marginPct: number) {
  const quote = priceFromCost(cost, marginPct);
  const price = cents(cost / (1 - marginPct / 100));
  const profit = cents(price - cost);
  assert.equal(quote.sellingPrice, price);
  assert.equal(quote.grossProfit, profit);
  assert.ok(Math.abs(quote.grossMargin - profit / price) < 1e-12);
  const markup = cents(cost * (1 + marginPct / 100));
  assert.notEqual(quote.sellingPrice, markup);
  if (marginPct >= 20) {
    assert.ok(Math.abs(quote.grossMargin - profit / cost) > 0.05);
  }
  return quote;
}

describe("margin identity", () => {
  it("uses cost ÷ (1 − margin), never markup, at every standard target", () => {
    for (const pct of [40, 45, 50, 55, 60]) {
      expectQuote(5788.9, pct);
    }
  });

  it("holds at the custom bounds and an awkward cost", () => {
    expectQuote(1000, 1);
    expectQuote(1000, 90);
    expectQuote(1234.56, 33);
    assert.equal(priceFromCost(1000, 90).sellingPrice, 10000);
    assert.equal(priceFromCost(1000, 1).sellingPrice, cents(1000 / 0.99));
  });

  it("clamps a margin that would divide by zero", () => {
    const low = priceFromCost(100, 0);
    const high = priceFromCost(100, 100);
    assert.equal(low.marginPct, 1);
    assert.equal(high.marginPct, 90);
    assert.ok(Number.isFinite(low.sellingPrice));
    assert.ok(Number.isFinite(high.sellingPrice));
  });

  it("prices a zero-cost job at zero without inventing profit", () => {
    const quote = priceFromCost(0, 50);
    assert.equal(quote.sellingPrice, 0);
    assert.equal(quote.grossProfit, 0);
  });
});

describe("service scenarios", () => {
  it("costs a single-technician short repair and prices 50% margin", () => {
    const result = calculate(inputOf("single-tech"));
    assert.equal(result.totalLaborCost, 130);
    assert.equal(result.materialCost, 40);
    assert.equal(result.serviceOverhead, 17);
    assert.equal(result.totalCost, 187);
    assert.equal(result.target.sellingPrice, 374);
    assert.equal(result.target.grossProfit, 187);
    assert.equal(result.target.grossMargin, 0.5);
    assert.notEqual(result.markupPrice, result.target.sellingPrice);
    assert.equal(result.markupPrice, cents(187 * 1.5));
    assert.ok(Math.abs(result.materialShare - 40 / 187) < 1e-12);
    assert.notEqual(cents(result.materialShare), cents(0.2));
    assert.equal(result.perSquare, null);
    assert.equal(result.workingLaborCost / 2, 65);
  });

  it("keeps travel on a two-technician call", () => {
    const result = calculate(inputOf("two-tech"));
    assert.equal(result.workingLaborCost, 520);
    assert.equal(result.travelLaborCost, 65);
    assert.equal(result.totalLaborCost, 585);
    assert.equal(result.materialCost, 180);
    assert.equal(result.serviceOverhead, 76.5);
    assert.equal(result.totalCost, 841.5);
    assert.equal(result.target.sellingPrice, 1683);
    assert.equal(result.target.grossProfit, 841.5);
    assert.equal(
      result.totalCost,
      result.totalLaborCost + result.materialCost + result.otherDirectCost + result.serviceOverhead,
    );
  });

  it("costs a four-technician multiday repair without a preset mix", () => {
    const result = calculate(inputOf("four-tech"));
    assert.equal(result.workingLaborCost, 4160);
    assert.equal(result.travelLaborCost, 260);
    assert.equal(result.mobilizationLaborCost, 130);
    assert.equal(result.totalLaborCost, 4550);
    assert.equal(result.materialCost, 549);
    assert.equal(result.otherDirectCost, 80);
    assert.equal(result.overheadFixed, 100);
    assert.equal(result.overheadPercentAmount, 509.9);
    assert.equal(result.serviceOverhead, 609.9);
    assert.equal(result.totalCost, 5788.9);
    assert.equal(result.target.sellingPrice, 11577.8);
    assert.equal(result.standardQuotes.find((quote) => quote.marginPct === 40)?.sellingPrice, 9648.17);
    assert.equal(result.standardQuotes.find((quote) => quote.marginPct === 60)?.sellingPrice, 14472.25);
    assert.ok(result.perSquare);
    assert.ok(Math.abs(result.perSquare.cost - 5788.9 / 12) < 1e-9);
    assert.ok(Math.abs(result.perSquare.price - 11577.8 / 12) < 1e-9);
    const mix = result.laborShare + result.materialShare + result.otherShare + result.overheadShare;
    assert.ok(Math.abs(mix - 1) < 1e-9);
    assert.equal(result.overheadBaseLabel, "direct labor + materials");
    assert.equal(result.overheadIsProvisionalDefault, false);
  });

  it("lets a labor-heavy job stay labor-heavy", () => {
    const result = calculate(inputOf("labor-heavy"));
    assert.equal(result.totalLaborCost, 1950);
    assert.equal(result.materialCost, 75);
    assert.equal(result.serviceOverhead, 202.5);
    assert.equal(result.totalCost, 2227.5);
    assert.ok(result.laborShare > 0.8);
    assert.ok(result.materialShare < 0.05);
  });

  it("lets a material-heavy job stay material-heavy and wastes only the material", () => {
    const result = calculate(inputOf("material-heavy"));
    assert.equal(result.totalLaborCost, 195);
    assert.equal(result.materialLines[0]?.amount, 840);
    assert.equal(result.materialLines[1]?.amount, 220);
    assert.equal(result.materialCost, 1120);
    assert.equal(result.serviceOverhead, 131.5);
    assert.equal(result.totalCost, 1446.5);
    assert.ok(result.materialShare > 0.7);
    assert.ok(result.laborShare < 0.2);
  });

  it("keeps a return trip's mobilization and extra hours", () => {
    const result = calculate(inputOf("return-trip"));
    assert.equal(result.workingLaborCost, 390);
    assert.equal(result.travelLaborCost, 130);
    assert.equal(result.mobilizationLaborCost, 130);
    assert.equal(result.additionalLaborCost, 130);
    assert.equal(result.totalLaborCost, 780);
    assert.equal(result.materialCost, 90);
    assert.equal(result.serviceOverhead, 87);
    assert.equal(result.totalCost, 957);
    assert.equal(result.hours.total, 2 * 3 + 2 * 1 + 2 * 1 + 2);
  });

  it("allows zero material without inventing a 20% allowance", () => {
    const result = calculate(inputOf("zero-material"));
    assert.equal(result.materialCost, 0);
    assert.equal(result.materialShare, 0);
    assert.equal(result.totalLaborCost, 260);
    assert.equal(result.serviceOverhead, 26);
    assert.equal(result.totalCost, 286);
    assert.equal(result.target.sellingPrice, 572);
  });

  it("prices with zero squares and does not divide by them", () => {
    const result = calculate(inputOf("zero-squares"));
    assert.equal(result.projectSquares, null);
    assert.equal(result.perSquare, null);
    assert.ok(result.totalCost > 0);
    assert.equal(result.target.sellingPrice, cents(result.totalCost / 0.5));
  });

  it("flags a proposed price below cost and below the target margin", () => {
    const result = calculate(inputOf("below-cost"));
    assert.equal(result.totalCost, 286);
    assert.equal(result.target.sellingPrice, 572);
    assert.equal(result.proposedPrice, 200);
    assert.equal(result.proposedProfit, -86);
    assert.ok(result.proposedMargin != null);
    assert.ok(Math.abs(result.proposedMargin - -86 / 200) < 1e-12);
    assert.equal(result.proposedVsRequired, cents(200 - 572));
    assert.equal(result.proposedBelowCost, true);
    assert.equal(result.proposedBelowTarget, true);
    assert.equal(result.estimatedRevenue, 200);
    assert.equal(result.estimatedProfit, -86);
  });

  it("reconciles an overrun from entered actuals, not from the estimate", () => {
    const result = calculate(inputOf("overrun"));
    assert.equal(result.totalCost, 187);
    assert.equal(result.target.sellingPrice, 374);
    assert.equal(result.actualLaborHours, 3);
    assert.equal(result.actualTotalCost, 295);
    assert.equal(result.actualRevenue, 374);
    assert.equal(result.actualProfit, 79);
    assert.ok(result.actualMargin != null);
    assert.ok(Math.abs(result.actualMargin - 79 / 374) < 1e-12);
    assert.notEqual(result.actualMargin, result.target.grossMargin);
    assert.equal(result.totalCostVariance?.dollars, 108);
    assert.ok(result.totalCostVariance?.ratio != null);
    assert.ok(Math.abs(result.totalCostVariance.ratio - 108 / 187) < 1e-12);
    assert.equal(result.hourVariance?.dollars, 1);
    assert.ok(result.notices.some((notice) => notice.includes("Actual cost is higher")));
  });
});

describe("no double count", () => {
  it("does not put overhead back into the hourly rate", () => {
    const result = calculate(inputOf("single-tech"));
    assert.equal(result.loadedHourlyRate, 65);
    assert.equal(result.workingLaborCost, 1 * 2 * 65);
    assert.ok(result.serviceOverhead > 0);
    assert.equal(result.totalLaborCost + result.serviceOverhead > result.totalLaborCost, true);
  });

  it("ignores fixed overhead in percent mode and ignores the percent in fixed mode", () => {
    const percent = calculate({
      ...inputOf("single-tech"),
      overheadMode: "percent",
      overheadPercent: 10,
      overheadFixedAmount: 50,
    });
    assert.equal(percent.serviceOverhead, 17);
    assert.ok(percent.notices.some((notice) => notice.includes("Fixed overhead")));

    const fixed = calculate({
      ...inputOf("single-tech"),
      overheadMode: "fixed",
      overheadPercent: 10,
      overheadFixedAmount: 50,
    });
    assert.equal(fixed.serviceOverhead, 50);
    assert.equal(fixed.totalCost, 130 + 40 + 50);
  });

  it("adds fixed and percent only in combined mode", () => {
    const both = calculate({
      ...inputOf("single-tech"),
      overheadMode: "both",
      overheadPercent: 10,
      overheadFixedAmount: 50,
    });
    assert.equal(both.overheadFixed, 50);
    assert.equal(both.overheadPercentAmount, 17);
    assert.equal(both.serviceOverhead, 67);
  });

  it("keeps other direct costs out of the default overhead base", () => {
    const excluded = calculate({
      ...inputOf("single-tech"),
      otherDirect: [{ id: "permit", description: "Permit", amount: 20 }],
    });
    assert.equal(excluded.overheadBase, 170);
    assert.equal(excluded.serviceOverhead, 17);
    assert.equal(excluded.totalCost, 207);

    const included = calculate({
      ...inputOf("single-tech"),
      otherDirect: [{ id: "permit", description: "Permit", amount: 20 }],
      overheadIncludeOtherDirect: true,
    });
    assert.equal(included.overheadBase, 190);
    assert.equal(included.serviceOverhead, 19);
    assert.equal(included.totalCost, 209);
  });

  it("does not waste freight or consumables", () => {
    const result = calculate({
      ...inputOf("zero-material"),
      materialLumpSum: 100,
      materialLumpWastePct: 10,
      freight: 5,
      consumables: 2,
      hoursPerTechnician: 0,
    });
    assert.equal(result.materialCost, 117);
    assert.equal(result.totalLaborCost, 0);
  });

  it("pays overtime at the OT rate only, not also at straight time", () => {
    const result = calculate({
      ...inputOf("zero-material"),
      technicians: 2,
      hoursPerTechnician: 8,
      overtimeHours: 4,
      overtimeLoadedRate: 97.5,
      materialLumpSum: 0,
    });
    assert.equal(result.workingLaborCost, 1040);
    assert.equal(result.overtimeLaborCost, 390);
    assert.equal(result.totalLaborCost, 1430);
    assert.notEqual(result.totalLaborCost, 2 * 10 * 65);
  });

  it("clamps negative inputs instead of producing a credit", () => {
    const result = calculate({
      ...inputOf("single-tech"),
      technicians: -3,
      hoursPerTechnician: -4,
      loadedHourlyRate: -10,
      materialLumpSum: -50,
    });
    assert.equal(result.totalLaborCost, 0);
    assert.equal(result.materialCost, 0);
    assert.equal(result.totalCost, 0);
  });
});

describe("reverse pricing", () => {
  it("prices the short repair at the target as green, with no cost allowance left", () => {
    const result = calculate({ ...inputOf("single-tech"), proposedPrice: 374, pricingMode: "reverse" });
    assert.equal(result.loadedHourlyRate, 65);
    assert.equal(result.totalCost, 187);
    assert.equal(result.proposedProfit, 187);
    assert.equal(result.proposedMargin, 0.5);
    assert.equal(result.pricingSignal, "green");
    assert.equal(result.target.sellingPrice, 374);
    assert.equal(result.proposedVsRequired, 0);
    assert.equal(result.breakEvenPrice, 187);
    assert.equal(result.maxAllowableCost, 187);
    assert.equal(result.costAllowance, 0);
    assert.equal(result.nonlaborCost, 44);
    assert.equal(result.maxLaborDollars, 130);
    assert.equal(result.maxAffordableHours, 2);
    assert.notEqual(result.markupPrice, result.target.sellingPrice);
  });

  it("turns yellow within 5 points and red beyond that, without touching the rate", () => {
    const yellow = calculate({ ...inputOf("single-tech"), proposedPrice: 346.3 });
    assert.equal(yellow.loadedHourlyRate, 65);
    assert.ok(yellow.proposedMargin != null);
    assert.ok(Math.abs(yellow.proposedMargin - (346.3 - 187) / 346.3) < 1e-12);
    assert.equal(yellow.pricingSignal, "yellow");
    assert.equal(pricingSignal(346.3, (346.3 - 187) / 346.3, false, 0.5), "yellow");

    const red = calculate({ ...inputOf("single-tech"), proposedPrice: 300 });
    assert.equal(red.proposedProfit, 113);
    assert.ok(Math.abs((red.proposedMargin ?? 0) - 113 / 300) < 1e-12);
    assert.equal(red.pricingSignal, "red");
    assert.equal(red.maxAllowableCost, 150);
    assert.equal(red.costAllowance, -37);
    assert.equal(red.proposedVsRequired, -74);
    assert.equal(red.loadedHourlyRate, 65);
    assert.equal(red.totalLaborCost, 130);
  });

  it("flags a price below cost in red and keeps break-even at cost", () => {
    const result = calculate(inputOf("below-cost"));
    assert.equal(result.pricingSignal, "red");
    assert.equal(result.proposedBelowCost, true);
    assert.equal(result.breakEvenPrice, 286);
    assert.equal(result.maxAllowableCost, 100);
    assert.equal(result.costAllowance, -186);
    assert.equal(result.proposedMargin != null && result.proposedMargin < 0, true);
  });

  it("refuses a zero or negative selling price instead of inventing a margin", () => {
    const zero = calculate({ ...inputOf("single-tech"), proposedPrice: 0 });
    assert.equal(zero.proposedPrice, 0);
    assert.equal(zero.proposedMargin, null);
    assert.equal(zero.pricingSignal, "red");
    assert.equal(zero.maxAllowableCost, 0);
    assert.equal(zero.costAllowance, -187);
    assert.equal(zero.proposedProfit, -187);

    const negative = calculate({ ...inputOf("single-tech"), proposedPrice: -80 });
    assert.equal(negative.proposedPrice, 0);
    assert.equal(negative.proposedMargin, null);
    assert.equal(negative.pricingSignal, "red");
  });

  it("shows the cost of extra hours without changing the estimate", () => {
    const result = calculate({ ...inputOf("single-tech"), proposedPrice: 374 });
    const plusOne = result.hourShocks.find((row) => row.id === "plus-1");
    assert.ok(plusOne);
    assert.equal(plusOne.addedCost, 71.5);
    assert.equal(plusOne.totalCost, 258.5);
    assert.equal(plusOne.profit, 115.5);
    assert.ok(Math.abs((plusOne.margin ?? 0) - 115.5 / 374) < 1e-12);
    assert.equal(plusOne.signal, "red");
    assert.equal(result.hours.total, 2);
    assert.equal(result.totalCost, 187);
    assert.equal(result.hourShocks.some((row) => row.id === "plus-each"), false);
    const plusFour = result.hourShocks.find((row) => row.id === "plus-4");
    assert.ok(plusFour);
    assert.equal(plusFour.addedHours, 4);
  });

  it("counts an hour per technician when the crew is larger than one", () => {
    const result = calculate({ ...inputOf("two-tech"), proposedPrice: 1683 });
    const each = result.hourShocks.find((row) => row.id === "plus-each");
    assert.ok(each);
    assert.equal(each.addedHours, 2);
    assert.equal(each.addedCost, cents(130 + 13));
    assert.equal(result.pricingSignal, "green");
  });

  it("does not apply a percent overhead to the labor budget when overhead is fixed", () => {
    const result = calculate({
      ...inputOf("single-tech"),
      overheadMode: "fixed",
      overheadFixedAmount: 50,
      overheadPercent: 10,
      proposedPrice: 440,
    });
    assert.equal(result.serviceOverhead, 50);
    assert.equal(result.totalCost, 220);
    assert.equal(result.nonlaborCost, 90);
    assert.equal(result.maxAllowableCost, 220);
    assert.equal(result.maxLaborDollars, 130);
    assert.equal(result.maxAffordableHours, 2);
  });
});
