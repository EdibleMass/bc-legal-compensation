import { describe, it, expect } from 'vitest';
import {
  ACCRUAL_RATE,
  MAX_PENSIONABLE_SERVICE,
  calculatePension,
  earlyRetirementFactor,
  highestAverageSalary,
  indexationFactor,
  pensionAdjustment,
  unreducedRetirementAge,
} from './pension';

const base = {
  startAge: 27,
  retirementAge: 62,
  indexationShare: 1,
  inflationRate: 0.02,
  retirementYears: 25,
};

describe('highestAverageSalary', () => {
  it('averages the five highest years, not the last five', () => {
    // Salary peaks then drops: a trailing window would understate this.
    const history = [100, 200, 300, 400, 500, 100, 100, 100];
    expect(highestAverageSalary(history)).toBe(300);
  });

  it('agrees with a trailing window when salaries never decrease', () => {
    const history = [100, 200, 300, 400, 500, 600];
    expect(highestAverageSalary(history)).toBe((200 + 300 + 400 + 500 + 600) / 5);
  });

  it('handles careers shorter than the averaging window', () => {
    expect(highestAverageSalary([100, 200])).toBe(150);
    expect(highestAverageSalary([])).toBe(0);
  });
});

describe('calculatePension', () => {
  it('uses the current 1.95% accrual rate', () => {
    const result = calculatePension({
      ...base,
      yearsOfService: 25,
      salaryHistory: Array(25).fill(250000),
    });
    expect(ACCRUAL_RATE).toBe(0.0195);
    expect(result.unreducedAnnual).toBeCloseTo(0.0195 * 25 * 250000, 6);
  });

  it('caps credited service at 35 years', () => {
    const result = calculatePension({
      ...base,
      startAge: 25,
      retirementAge: 65,
      yearsOfService: 40,
      salaryHistory: Array(40).fill(200000),
    });
    expect(result.creditedService).toBe(MAX_PENSIONABLE_SERVICE);
    expect(result.serviceLostToCap).toBe(5);
    expect(result.unreducedAnnual).toBeCloseTo(0.0195 * 35 * 200000, 6);
  });

  it('reduces the pension for early retirement', () => {
    const early = calculatePension({
      ...base,
      startAge: 30,
      retirementAge: 55,
      yearsOfService: 25,
      salaryHistory: Array(25).fill(200000),
    });
    // 25 years of service at 55 does not reach the unreduced thresholds.
    expect(early.unreducedAge).toBe(60);
    expect(early.earlyReductionFactor).toBeCloseTo(0.75, 10);
    expect(early.annualAtRetirement).toBeCloseTo(early.unreducedAnnual * 0.75, 6);
  });

  it('cannot start the pension before 55, however early you leave', () => {
    const result = calculatePension({
      ...base,
      startAge: 27,
      retirementAge: 52,
      yearsOfService: 25,
      salaryHistory: Array(25).fill(230000),
    });
    expect(result.commencementAge).toBe(55);
    expect(result.deferralYears).toBe(3);
    // The reduction runs from 55 to 60, not from 52 to 60.
    expect(result.earlyReductionFactor).toBeCloseTo(0.75, 10);
    // And the three unpaid years dilute its average value across retirement.
    expect(result.averageRealAnnual).toBeCloseTo(
      result.annualAtRetirement * ((base.retirementYears - 3) / base.retirementYears),
      6,
    );
  });

  it('does not defer for someone who works past 55', () => {
    const result = calculatePension({
      ...base,
      startAge: 30,
      retirementAge: 58,
      yearsOfService: 28,
      salaryHistory: Array(28).fill(230000),
    });
    expect(result.commencementAge).toBe(58);
    expect(result.deferralYears).toBe(0);
    expect(result.averageRealAnnual).toBeCloseTo(result.annualAtRetirement, 6);
  });

  it('pays an unreduced pension at 60 with enough service', () => {
    const result = calculatePension({
      ...base,
      startAge: 30,
      retirementAge: 60,
      yearsOfService: 30,
      salaryHistory: Array(30).fill(200000),
    });
    expect(result.earlyReductionFactor).toBe(1);
    expect(result.annualAtRetirement).toBeCloseTo(result.unreducedAnnual, 6);
  });
});

describe('unreducedRetirementAge', () => {
  it('allows an unreduced pension at 55 with 35 years of service', () => {
    expect(unreducedRetirementAge(22, 35)).toBe(57);
    expect(unreducedRetirementAge(18, 35)).toBe(55);
  });

  it('otherwise allows an unreduced pension at 60 with 2+ years', () => {
    expect(unreducedRetirementAge(30, 20)).toBe(60);
  });

  it('requires 65 with less than 2 years of service', () => {
    expect(unreducedRetirementAge(30, 1)).toBe(65);
  });
});

describe('earlyRetirementFactor', () => {
  it('never reduces below zero or above full value', () => {
    expect(earlyRetirementFactor(65, 60)).toBe(1);
    expect(earlyRetirementFactor(60, 60)).toBe(1);
    expect(earlyRetirementFactor(30, 60)).toBe(0);
  });
});

describe('indexationFactor', () => {
  it('is exactly 1 with full indexation', () => {
    expect(indexationFactor(1, 0.02, 25)).toBeCloseTo(1, 12);
  });

  it('erodes the real pension when indexation is partial', () => {
    const half = indexationFactor(0.5, 0.02, 25);
    const none = indexationFactor(0, 0.02, 25);
    expect(half).toBeLessThan(1);
    expect(none).toBeLessThan(half);
    // With no indexation and 2% inflation over 25 years, the average real value
    // of the pension is about 80% of its value at retirement.
    expect(none).toBeCloseTo(0.7966, 3);
  });

  it('is 1 when there is no inflation to erode it', () => {
    expect(indexationFactor(0, 0, 25)).toBeCloseTo(1, 12);
  });
});

describe('pensionAdjustment', () => {
  it('consumes almost all of a DB member RRSP room', () => {
    const salary = 200000;
    const room = salary * 0.18;
    const pa = pensionAdjustment(salary);
    expect(pa).toBeCloseTo(9 * 0.0195 * salary - 600, 6);
    // 17.55% of salary in PA against 18% of salary in room leaves a sliver.
    expect(room - pa).toBeLessThan(salary * 0.01);
    expect(room - pa).toBeGreaterThan(0);
  });
});
