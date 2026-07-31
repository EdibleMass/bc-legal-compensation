import { describe, it, expect } from 'vitest';
import {
  ASSOCIATE_PLATEAU,
  getBigLawSalary,
  getCrownSalary,
  getGridSalary,
  getLegalCounselSalary,
  runModel,
  type ModelInputs,
} from './calculations';
import {
  CROWN_COUNSEL_GRID,
  LEGAL_COUNSEL_GRID,
  LEGAL_COUNSEL_ADD_TO_PAY,
} from '../data/salaryGrids';

const defaults: ModelInputs = {
  years: 25,
  crownCeiling: 'L3',
  legalCeiling: 'L3',
  publicSavingsRate: 0.1,
  bigLawSavingsRate: 0.2,
  marketReturn: 0.05,
  taxableDrag: 0.25,
  partnerTarget: 600000,
  partnerYear: 9,
  partnerProbability: 0.5,
  startAge: 27,
  indexationShare: 1,
  inflationRate: 0.02,
  retirementYears: 25,
  sanityTaxAmount: 0,
  sanityTaxType: 'fixed',
};

describe('salary grids', () => {
  it('walks levels 1 and 2 by year of call', () => {
    expect(getCrownSalary(1, 'L3')).toBe(CROWN_COUNSEL_GRID.L1[0]);
    expect(getCrownSalary(5, 'L3')).toBe(CROWN_COUNSEL_GRID.L1[4]);
    expect(getCrownSalary(6, 'L3')).toBe(CROWN_COUNSEL_GRID.L2[0]);
    expect(getCrownSalary(11, 'L3')).toBe(CROWN_COUNSEL_GRID.L2[5]);
  });

  it('steps through the Crown level 3 grid instead of jumping to the cap', () => {
    // The old model jumped straight to $263,131 in year 12 and never moved.
    expect(getCrownSalary(12, 'L3')).toBe(CROWN_COUNSEL_GRID.L3[0]);
    expect(getCrownSalary(13, 'L3')).toBe(CROWN_COUNSEL_GRID.L3[1]);
    expect(getCrownSalary(18, 'L3')).toBe(CROWN_COUNSEL_GRID.L3[6]);
    expect(getCrownSalary(12, 'L3')).toBeLessThan(getCrownSalary(18, 'L3'));
  });

  it('gives Crown a level 3B, which it previously lacked entirely', () => {
    expect(CROWN_COUNSEL_GRID.L3B).toHaveLength(6);
    expect(getCrownSalary(12, 'L3B')).toBe(CROWN_COUNSEL_GRID.L3B[0]);
    expect(getCrownSalary(20, 'L3B')).toBe(CROWN_COUNSEL_GRID.L3B[5]);
  });

  it('holds at the top step rather than running off the end', () => {
    const top = CROWN_COUNSEL_GRID.L4[CROWN_COUNSEL_GRID.L4.length - 1];
    expect(getCrownSalary(40, 'L4')).toBe(top);
    expect(Number.isFinite(getCrownSalary(100, 'L4'))).toBe(true);
  });

  it('never decreases as a career progresses', () => {
    for (const ceiling of ['L2', 'L3', 'L3B', 'L4'] as const) {
      for (let y = 2; y <= 35; y++) {
        expect(getCrownSalary(y, ceiling)).toBeGreaterThanOrEqual(getCrownSalary(y - 1, ceiling));
        expect(getLegalCounselSalary(y, ceiling)).toBeGreaterThanOrEqual(
          getLegalCounselSalary(y - 1, ceiling),
        );
      }
    }
  });

  it('respects a lower ceiling', () => {
    expect(getCrownSalary(25, 'L2')).toBe(CROWN_COUNSEL_GRID.L2[5]);
    expect(getGridSalary(CROWN_COUNSEL_GRID, 25, 'L1')).toBe(CROWN_COUNSEL_GRID.L1[4]);
  });

  it('applies the 7% add to pay to legal counsel only', () => {
    expect(getLegalCounselSalary(1, 'L3')).toBeCloseTo(
      LEGAL_COUNSEL_GRID.L1[0] * (1 + LEGAL_COUNSEL_ADD_TO_PAY),
      6,
    );
    expect(getCrownSalary(1, 'L3')).toBe(CROWN_COUNSEL_GRID.L1[0]);
  });

  it('puts Legal Counsel slightly ahead of Crown once the add to pay is counted', () => {
    // The old grid had "LSB" at Crown / 1.049275, i.e. 4.7% below Crown, because
    // it was derived from the Crown numbers rather than transcribed. The real
    // published grids sit at Crown = Legal x 1.05828 before the add to pay, and
    // the 7% add to pay more than closes that gap: Legal Counsel actually earns
    // about 1.1% more than Crown at the same year of call. The differential had
    // the wrong sign.
    for (let y = 1; y <= 20; y++) {
      expect(getLegalCounselSalary(y, 'L3')).toBeGreaterThan(getCrownSalary(y, 'L3'));
    }
    expect(getCrownSalary(1, 'L3') / getLegalCounselSalary(1, 'L3')).toBeCloseTo(0.98904, 4);
  });
});

describe('Big Law salary', () => {
  it('plateaus at the top of the associate scale when partnership never comes', () => {
    expect(getBigLawSalary(20, 600000, 9, false)).toBe(ASSOCIATE_PLATEAU);
    expect(ASSOCIATE_PLATEAU).toBeCloseTo(250000 * 1.35, 6);
  });

  it('pays the partner target in the year partnership arrives', () => {
    expect(getBigLawSalary(9, 600000, 9, true)).toBe(600000);
    expect(getBigLawSalary(10, 600000, 9, true)).toBeCloseTo(600000 * 1.05, 6);
    expect(getBigLawSalary(8, 600000, 9, true)).toBe(ASSOCIATE_PLATEAU);
  });
});

describe('runModel', () => {
  it('produces one data row per year', () => {
    const result = runModel(defaults);
    expect(result.data).toHaveLength(defaults.years);
    expect(result.data[0].year).toBe(1);
    expect(result.data[defaults.years - 1].year).toBe(defaults.years);
  });

  it('blends the two Big Law branches by the partnership probability', () => {
    const certain = runModel({ ...defaults, partnerProbability: 1 });
    const never = runModel({ ...defaults, partnerProbability: 0 });
    const even = runModel({ ...defaults, partnerProbability: 0.5 });

    expect(certain.bigLawExpected.portfolio).toBeCloseTo(
      certain.bigLawPartner.retirement.portfolio,
      6,
    );
    expect(never.bigLawExpected.portfolio).toBeCloseTo(
      never.bigLawNoPartner.retirement.portfolio,
      6,
    );
    expect(even.bigLawExpected.portfolio).toBeCloseTo(
      (certain.bigLawPartner.retirement.portfolio + never.bigLawNoPartner.retirement.portfolio) / 2,
      6,
    );
  });

  it('makes partnership the dominant variable it actually is', () => {
    const result = runModel(defaults);
    // Partnership is worth roughly half again as much portfolio by retirement,
    // which is why treating P(partner) as 1 was the model's biggest distortion.
    expect(result.bigLawPartner.retirement.portfolio).toBeGreaterThan(
      result.bigLawNoPartner.retirement.portfolio * 1.4,
    );
    expect(result.bigLawPartner.retirement.afterTaxIncome).toBeGreaterThan(
      result.bigLawNoPartner.retirement.afterTaxIncome * 1.3,
    );
  });

  it('lets the public sector paths save, which they previously could not', () => {
    const result = runModel(defaults);
    expect(result.crown.retirement.portfolio).toBeGreaterThan(0);
    expect(result.legal.retirement.portfolio).toBeGreaterThan(0);

    const noSaving = runModel({ ...defaults, publicSavingsRate: 0, bigLawSavingsRate: 0 });
    expect(noSaving.crown.retirement.portfolio).toBe(0);
    expect(result.crown.retirement.afterTaxIncome).toBeGreaterThan(
      noSaving.crown.retirement.afterTaxIncome,
    );
  });

  it('drives each track from its own savings rate', () => {
    const base = runModel(defaults);
    const publicSaves = runModel({ ...defaults, publicSavingsRate: 0.25 });
    const bigLawSaves = runModel({ ...defaults, bigLawSavingsRate: 0.35 });

    // Raising the public rate moves the public paths and leaves Big Law alone.
    expect(publicSaves.crown.retirement.portfolio).toBeGreaterThan(
      base.crown.retirement.portfolio,
    );
    expect(publicSaves.legal.retirement.portfolio).toBeGreaterThan(
      base.legal.retirement.portfolio,
    );
    expect(publicSaves.bigLawPartner.retirement.portfolio).toBeCloseTo(
      base.bigLawPartner.retirement.portfolio,
      6,
    );

    // And vice versa.
    expect(bigLawSaves.bigLawPartner.retirement.portfolio).toBeGreaterThan(
      base.bigLawPartner.retirement.portfolio,
    );
    expect(bigLawSaves.crown.retirement.portfolio).toBeCloseTo(
      base.crown.retirement.portfolio,
      6,
    );
  });

  it('counts the pension contribution in the effective savings rate', () => {
    const result = runModel(defaults);
    // Crown saves 10% of net voluntarily but also contributes 8.5% of gross to
    // the pension, so the real commitment is well above the slider value.
    expect(result.crown.effectiveSavingsRateOfGross).toBeGreaterThan(0.085);
    expect(result.crown.effectiveSavingsRateOfGross).toBeGreaterThan(defaults.publicSavingsRate);

    // Big Law has no pension, so its effective rate is voluntary saving alone
    // and stays below the share of gross the slider takes out of net pay.
    expect(result.bigLawPartner.effectiveSavingsRateOfGross).toBeLessThan(
      defaults.bigLawSavingsRate,
    );

    const noPublicSaving = runModel({ ...defaults, publicSavingsRate: 0 });
    expect(noPublicSaving.crown.effectiveSavingsRateOfGross).toBeCloseTo(0.085, 6);
  });

  it('routes pensioned savings away from the RRSP via the pension adjustment', () => {
    const result = runModel(defaults);
    // A PSPP member has almost no RRSP room, so savings land in the TFSA and
    // non-registered accounts. Big Law, with no pension adjustment, uses it.
    const crownAccounts = result.crown.retirement.accounts;
    const blAccounts = result.bigLawPartner.retirement.accounts;
    expect(crownAccounts.rrsp).toBeLessThan(crownAccounts.tfsa);
    expect(blAccounts.rrsp).toBeGreaterThan(crownAccounts.rrsp);
  });

  it('taxes registered money on the way out', () => {
    const result = runModel(defaults);
    const bl = result.bigLawPartner.retirement;
    expect(bl.afterTaxPortfolio).toBeLessThan(bl.portfolio);
    expect(bl.afterTaxIncome).toBeLessThan(bl.grossIncome);
  });

  it('gives both public paths a pension and a target portfolio', () => {
    const result = runModel(defaults);
    expect(result.crown.pension?.annualAtRetirement).toBeGreaterThan(0);
    expect(result.legal.pension?.annualAtRetirement).toBeGreaterThan(0);
    expect(result.crownTargetPortfolio).toBeGreaterThan(0);
    expect(result.legalTargetPortfolio).toBeGreaterThan(0);
  });

  it('applies the sanity tax to Big Law only', () => {
    const withTax = runModel({ ...defaults, sanityTaxAmount: 50000 });
    const without = runModel(defaults);
    expect(withTax.totalSanityTaxPartner).toBeCloseTo(50000 * defaults.years, 6);
    expect(without.totalSanityTaxPartner).toBe(0);
    // It does not touch the public paths' figures at all.
    expect(withTax.crown.totalNetCash).toBeCloseTo(without.crown.totalNetCash, 6);
  });

  it('scales the percentage sanity tax off Big Law gross pay', () => {
    const result = runModel({ ...defaults, sanityTaxAmount: 10, sanityTaxType: 'percentage' });
    const expected = result.bigLawPartner.yearly.reduce((s, y) => s + y.gross * 0.1, 0);
    expect(result.totalSanityTaxPartner).toBeCloseTo(expected, 6);
  });

  it('erodes the pension when indexation is not guaranteed', () => {
    const indexed = runModel(defaults);
    const unindexed = runModel({ ...defaults, indexationShare: 0 });
    expect(unindexed.crown.retirement.afterTaxIncome).toBeLessThan(
      indexed.crown.retirement.afterTaxIncome,
    );
  });

  it('never produces negative net cash or portfolios', () => {
    const result = runModel(defaults);
    for (const row of result.crown.yearly) {
      expect(row.netCash).toBeGreaterThan(0);
      expect(row.portfolio).toBeGreaterThanOrEqual(0);
      expect(row.spendable).toBeGreaterThanOrEqual(0);
    }
  });

  it('handles the shortest and longest careers the UI allows', () => {
    for (const years of [10, 35]) {
      const result = runModel({ ...defaults, years });
      expect(result.data).toHaveLength(years);
      expect(Number.isFinite(result.crown.retirement.afterTaxIncome)).toBe(true);
      expect(Number.isFinite(result.bigLawExpected.portfolio)).toBe(true);
    }
  });
});
