import { describe, it, expect } from 'vitest';
import {
  applyBrackets,
  calculatePayrollContributions,
  calculateTax,
  federalBasicPersonalAmount,
  marginalRate,
  FEDERAL_BRACKETS,
  BC_BRACKETS,
  FEDERAL_BPA,
  CPP,
  EI,
} from './tax';

/**
 * The bug this file exists to prevent: hardcoded cumulative bracket bases that
 * disagree with the marginal rates around them. Two of them were wrong, which
 * overstated tax by roughly $4,338/yr for every path in the model and created
 * jump discontinuities at the bracket edges.
 */

const noPayroll = {
  cppBase: 0,
  cppEnhanced: 0,
  cpp2: 0,
  ei: 0,
  total: 0,
  deductible: 0,
  creditable: 0,
};

/** Tax before credits, which is what the bracket table alone produces. */
const beforeCredits = (income: number) =>
  applyBrackets(income, FEDERAL_BRACKETS) + applyBrackets(income, BC_BRACKETS);

describe('applyBrackets', () => {
  it('taxes each band at its own rate', () => {
    expect(applyBrackets(0, FEDERAL_BRACKETS)).toBe(0);
    expect(applyBrackets(50000, FEDERAL_BRACKETS)).toBeCloseTo(50000 * 0.14, 6);
  });

  it('matches hand-computed cumulative totals at every federal bracket edge', () => {
    let expected = 0;
    let lower = 0;
    for (const b of FEDERAL_BRACKETS) {
      if (!Number.isFinite(b.upTo)) break;
      expected += (b.upTo - lower) * b.rate;
      expect(applyBrackets(b.upTo, FEDERAL_BRACKETS)).toBeCloseTo(expected, 6);
      lower = b.upTo;
    }
  });

  it('matches hand-computed cumulative totals at every BC bracket edge', () => {
    let expected = 0;
    let lower = 0;
    for (const b of BC_BRACKETS) {
      if (!Number.isFinite(b.upTo)) break;
      expected += (b.upTo - lower) * b.rate;
      expect(applyBrackets(b.upTo, BC_BRACKETS)).toBeCloseTo(expected, 6);
      lower = b.upTo;
    }
  });

  it('is continuous across bracket boundaries', () => {
    // The old implementation jumped by thousands of dollars here. A single
    // extra dollar of income must never cost more than the top marginal rate.
    const edges = [...FEDERAL_BRACKETS, ...BC_BRACKETS]
      .map((b) => b.upTo)
      .filter((v) => Number.isFinite(v));

    for (const edge of edges) {
      const step = beforeCredits(edge + 1) - beforeCredits(edge);
      expect(step).toBeGreaterThanOrEqual(0);
      expect(step).toBeLessThanOrEqual(0.535 + 1e-9);
    }
  });

  it('is monotonic and never exceeds the top combined marginal rate', () => {
    let previous = 0;
    for (let income = 0; income <= 400000; income += 250) {
      const tax = beforeCredits(income);
      const step = tax - previous;
      expect(step).toBeGreaterThanOrEqual(-1e-9);
      expect(step / 250).toBeLessThanOrEqual(0.535 + 1e-9);
      previous = tax;
    }
  });

  it('tops out at the published 53.5% combined marginal rate', () => {
    expect(marginalRate(300000)).toBeCloseTo(0.535, 10);
  });
});

describe('federalBasicPersonalAmount', () => {
  it('gives the enhanced amount below the phase-out', () => {
    expect(federalBasicPersonalAmount(100000)).toBe(FEDERAL_BPA.enhanced);
  });

  it('gives the base amount above the phase-out', () => {
    expect(federalBasicPersonalAmount(300000)).toBe(FEDERAL_BPA.base);
  });

  it('interpolates linearly through the phase-out', () => {
    const mid = (FEDERAL_BPA.phaseOutStart + FEDERAL_BPA.phaseOutEnd) / 2;
    expect(federalBasicPersonalAmount(mid)).toBeCloseTo(
      (FEDERAL_BPA.enhanced + FEDERAL_BPA.base) / 2,
      6,
    );
  });
});

describe('calculatePayrollContributions', () => {
  it('matches the published 2026 maximums', () => {
    const c = calculatePayrollContributions(200000);
    expect(c.cppBase + c.cppEnhanced).toBeCloseTo(4230.45, 2);
    expect(c.cpp2).toBeCloseTo(416.0, 2);
    expect(c.ei).toBeCloseTo(1123.07, 2);
  });

  it('splits contributions by tax treatment', () => {
    const c = calculatePayrollContributions(200000);
    expect(c.deductible).toBeCloseTo(c.cppEnhanced + c.cpp2, 10);
    expect(c.creditable).toBeCloseTo(c.cppBase + c.ei, 10);
    expect(c.total).toBeCloseTo(c.deductible + c.creditable, 10);
  });

  it('respects the basic exemption and the ceilings', () => {
    expect(calculatePayrollContributions(CPP.basicExemption).cppBase).toBe(0);
    expect(calculatePayrollContributions(0).total).toBe(0);
    // Above every ceiling, contributions stop growing.
    const a = calculatePayrollContributions(CPP.yampe + 50000);
    const b = calculatePayrollContributions(CPP.yampe + 90000);
    expect(a.total).toBeCloseTo(b.total, 10);
    expect(a.ei).toBeCloseTo(EI.maxInsurableEarnings * EI.rate, 6);
  });
});

describe('calculateTax', () => {
  it('applies the basic personal amount', () => {
    // Someone earning exactly the BPA should owe essentially no tax.
    const tax = calculateTax({ grossSalary: 13216, payroll: noPayroll });
    expect(tax.total).toBe(0);
  });

  it('is lower than the same brackets without credits', () => {
    const withCredits = calculateTax({ grossSalary: 250000, payroll: noPayroll }).total;
    expect(withCredits).toBeLessThan(beforeCredits(250000));
  });

  it('subtracts pension and RRSP contributions from taxable income', () => {
    const base = calculateTax({ grossSalary: 200000, payroll: noPayroll });
    const withRpp = calculateTax({
      grossSalary: 200000,
      pensionContribution: 17000,
      payroll: noPayroll,
    });
    expect(withRpp.taxableIncome).toBe(183000);
    expect(withRpp.total).toBeLessThan(base.total);

    const withRrsp = calculateTax({
      grossSalary: 200000,
      rrspDeduction: 17000,
      payroll: noPayroll,
    });
    // A dollar of RRSP room and a dollar of pension room are worth the same.
    expect(withRrsp.total).toBeCloseTo(withRpp.total, 6);
  });

  it('never returns negative tax', () => {
    for (const income of [0, 1000, 10000, 13216, 20000]) {
      expect(calculateTax({ grossSalary: income }).total).toBeGreaterThanOrEqual(0);
    }
  });

  it('keeps the average rate below the top marginal rate', () => {
    for (const income of [60000, 120000, 250000, 500000, 1000000]) {
      expect(calculateTax({ grossSalary: income }).averageRateOnGross).toBeLessThan(0.535);
    }
  });

  it('produces a plausible total for a mid-career public sector salary', () => {
    // $222,523 is the top of the Crown level 2 grid. Hand-computed federal +
    // BC tax at that income is about $68,550, or 30.8% of gross -- well below
    // the 53.5% top marginal rate, which is the distinction the old model's
    // "cap total tax at 53.5% of gross" hack confused.
    const result = calculateTax({ grossSalary: 222523.21 });
    expect(result.total).toBeCloseTo(68548, -2);
    expect(result.averageRateOnGross).toBeGreaterThan(0.28);
    expect(result.averageRateOnGross).toBeLessThan(0.34);
  });
});
