import {
  assets,
  BASE_DIALS,
  BASE_PLAN,
  claims,
  type Plan,
  type PlanDials,
  PLAN_MONTHS,
  PLAN_YEARS,
  PYTHON_BASE_CASE,
  planWith,
  runPlan,
} from '@game/records';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

const NOTHING = 1e-6;
const rounded = (values: number[]) => values.map((value) => Number(value.toFixed(1)) + 0);

describe('The finance model', () => {
  const base = runPlan(BASE_PLAN);

  it('gives the figures of the Python base case', () => {
    expect(rounded(base.years.map((year) => year.revenue))).toEqual(PYTHON_BASE_CASE.revenue);
    expect(rounded(base.years.map((year) => year.ebitda))).toEqual(PYTHON_BASE_CASE.ebitda);
    expect(rounded([base.peakNeed])).toEqual([PYTHON_BASE_CASE.peakNeed]);
    expect(rounded([base.npv])).toEqual([PYTHON_BASE_CASE.npv]);
  });

  it('has a balance sheet that ties in every year', () => {
    for (const { balance } of base.years) expect(assets(balance)).toBeCloseTo(claims(balance), 6);
    expect(base.gap).toBeLessThan(NOTHING);
  });

  it('puts in exactly the peak need, and never leaves the company owing its bank', () => {
    const { balance } = base.years[PLAN_YEARS - 1]!;
    expect(balance.moneyIn).toBeCloseTo(base.peakNeed, 6);
    expect(base.cash).toHaveLength(PLAN_MONTHS);
    expect(base.cash[base.peakMonth - 1]).toBeCloseTo(-base.peakNeed, 9);
    for (const year of base.years) expect(year.balance.cash).toBeGreaterThan(-NOTHING);
  });

  it('starts the sliders at the base case', () => {
    expect(runPlan(planWith(BASE_DIALS))).toEqual(base);
  });

  it('works out one small plan the way a person would', () => {
    // One copy a month from the first month, sold for 100 and made for 40, with nothing else going on.
    const plan: Plan = {
      copies: [12, 12, 12, 12, 12],
      price: 100_000,
      kept: 1,
      copyCost: 40_000,
      marketing: 0.1,
      overheads: [6, 6, 6, 6, 6],
      delay: 0,
      tooling: 4,
      toolingMonths: 1,
      toolingLife: 48,
      stockMonths: 2,
      creditMonths: 1,
      tax: 0.25,
      discount: 0,
      endMultiple: 0,
    };
    const { years, cash, npv, peakNeed, peakMonth } = runPlan(plan);
    const [first, second] = years as [(typeof years)[0], (typeof years)[0]];
    expect(first.revenue).toBeCloseTo(12);
    expect(first.copyCosts).toBeCloseTo(4.8);
    expect(first.ebitda).toBeCloseTo(12 - 4.8 - 1.2 - 6);
    // A loss-free first year: nothing before profit is taxed at a quarter.
    expect(first.writtenOff).toBeCloseTo((4 * 11) / 48);
    expect(first.tax).toBe(0);
    expect(first.profit).toBeCloseTo(0 - (4 * 11) / 48);
    // The first month pays for three copies, the tools, marketing and overheads, and nobody has paid yet.
    expect(cash[0]).toBeCloseTo(-1.2 - 4 - 0.1 - 0.5);
    expect(first.balance.stock).toBeCloseTo(0.8);
    expect(first.balance.owedByShops).toBeCloseTo(1);
    expect(second.cashFlow).toBeCloseTo(0);
    expect(peakNeed).toBeCloseTo(5.8);
    expect(peakMonth).toBe(1);
    expect(npv).toBeCloseTo(cash[PLAN_MONTHS - 1]!);
  });

  it('taxes profit only once earlier losses are used up, and pays in the month after the year', () => {
    const { years } = runPlan({ ...BASE_PLAN, copies: [0, 20_000, 20_000, 20_000, 20_000] });
    const results = years.map((year) => year.ebitda - year.writtenOff);
    let losses = 0;
    results.forEach((result, y) => {
      expect(years[y]!.tax).toBeCloseTo(Math.max(0, result - losses) * BASE_PLAN.tax, 6);
      losses = Math.max(0, losses - result);
    });
    expect(years[0]!.tax).toBe(0);
    expect(years[2]!.tax).toBeGreaterThan(0);
    for (const year of years) expect(year.balance.taxOwed).toBeCloseTo(year.tax, 6);
  });
});

const dials: fc.Arbitrary<PlanDials> = fc.record({
  volume: fc.double({ min: 0, max: 3, noNaN: true }),
  price: fc.integer({ min: 500, max: 9000 }),
  copyCost: fc.integer({ min: 200, max: 4000 }),
  marketing: fc.double({ min: 0, max: 0.6, noNaN: true }),
  overhead: fc.double({ min: 0, max: 3, noNaN: true }),
  delay: fc.integer({ min: 0, max: 24 }),
});

describe('Whatever the sliders say', () => {
  it('the balance sheet ties', () => {
    const plans = fc.record({
      dials,
      tooling: fc.double({ min: 0, max: 100, noNaN: true }),
      stock: fc.integer({ min: 0, max: 9 }),
      credit: fc.integer({ min: 0, max: 9 }),
    });
    fc.assert(
      fc.property(plans, (plan) => {
        const result = runPlan({ ...planWith(plan.dials), tooling: plan.tooling, stockMonths: plan.stock, creditMonths: plan.credit });
        return (
          result.gap < NOTHING &&
          result.years.every((year) => year.balance.cash > -NOTHING && year.balance.stock > -NOTHING && year.balance.owedByShops > -NOTHING)
        );
      }),
      { numRuns: 400 },
    );
  });

  it('money put in is the peak need, whatever happens', () => {
    fc.assert(
      fc.property(dials, (chosen) => {
        const { years, peakNeed } = runPlan(planWith(chosen));
        return Math.abs(years[PLAN_YEARS - 1]!.balance.moneyIn - peakNeed) < NOTHING;
      }),
      { numRuns: 200 },
    );
  });

  it('a later start never brings in more revenue, and dearer copies never leave more over', () => {
    fc.assert(
      fc.property(dials, (chosen) => {
        const revenue = (each: PlanDials) => runPlan(planWith(each)).years.reduce((sum, year) => sum + year.revenue, 0);
        const left = (each: PlanDials) => runPlan(planWith(each)).years.reduce((sum, year) => sum + year.ebitda, 0);
        return (
          revenue({ ...chosen, delay: chosen.delay + 3 }) <= revenue(chosen) + NOTHING &&
          left({ ...chosen, copyCost: chosen.copyCost + 100 }) <= left(chosen) + NOTHING
        );
      }),
      { numRuns: 200 },
    );
  });
});
