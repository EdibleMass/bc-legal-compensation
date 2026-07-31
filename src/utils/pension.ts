/**
 * BC Public Service Pension Plan (PSPP) benefit model.
 *
 * Source: https://pspp.pensionsbc.ca/how-we-calculate-your-pension-for-regular-members
 *
 * The accrual rate the previous model used, 1.85%, is a real PSPP rate but it
 * is the rate for service earned between April 1, 2018 and March 31, 2022. For
 * service earned on or after April 1, 2022 the rate is a flat 1.95% of highest
 * average salary per year of service, and that is the only rate anyone starting
 * their career today will ever accrue at. Using 1.85% understated the pension
 * by about 5%.
 *
 * The same date boundary disposes of the bridge benefit: the bridge applies
 * only to service earned before April 1, 2018. A lawyer called today accrues
 * none of it, so there is no bridge to add. (The pre-2018 formula was the
 * split-rate one -- 1.35% below the YMPE average plus 2% above, with a 0.65%
 * or 0.35% bridge to 65 -- which is what the flat rates replaced.)
 */

/** Flat accrual rate for service on or after April 1, 2022. */
export const ACCRUAL_RATE = 0.0195;

/** Member contribution rate on salary. */
export const MEMBER_CONTRIBUTION_RATE = 0.085;

/** The Income Tax Act caps a registered DB plan at 35 years of service. */
export const MAX_PENSIONABLE_SERVICE = 35;

/** Highest average salary is over the five highest years. */
export const HAS_YEARS = 5;

export const NORMAL_RETIREMENT_AGE = 65;
export const EARLIEST_RETIREMENT_AGE = 55;

/**
 * Reduction applied per year that retirement precedes the earliest date an
 * unreduced pension is payable. PSPP publishes the eligibility rules but not a
 * single headline reduction factor; 5%/yr is the conventional actuarial
 * approximation and is labelled as an estimate in the UI.
 */
export const EARLY_RETIREMENT_REDUCTION_PER_YEAR = 0.05;

/**
 * Average of the highest `HAS_YEARS` salaries. The previous implementation kept
 * a trailing five-year window, which is only the same thing because salaries
 * never decrease in this model. Taking the actual highest five costs nothing
 * and stops the number being quietly wrong the moment someone models a step
 * down, a ceiling change or a move to part time.
 */
export function highestAverageSalary(salaryHistory: number[]): number {
  if (salaryHistory.length === 0) return 0;
  const sorted = [...salaryHistory].sort((a, b) => b - a);
  const window = sorted.slice(0, HAS_YEARS);
  return window.reduce((sum, s) => sum + s, 0) / window.length;
}

/**
 * Unreduced pension is payable at 65, at 60 with 2+ years of service, or at 55
 * with 35 years of service (rules for post-April 2018 service). Returns the
 * earliest age at which this member qualifies for an unreduced pension.
 */
export function unreducedRetirementAge(startAge: number, yearsOfService: number): number {
  if (yearsOfService >= MAX_PENSIONABLE_SERVICE) {
    return Math.max(EARLIEST_RETIREMENT_AGE, startAge + MAX_PENSIONABLE_SERVICE);
  }
  if (yearsOfService >= 2) return 60;
  return NORMAL_RETIREMENT_AGE;
}

export function earlyRetirementFactor(retirementAge: number, unreducedAge: number): number {
  if (retirementAge >= unreducedAge) return 1;
  const yearsEarly = unreducedAge - retirementAge;
  return Math.max(0, 1 - yearsEarly * EARLY_RETIREMENT_REDUCTION_PER_YEAR);
}

/**
 * PSPP indexation is not guaranteed. The base pension is guaranteed for life;
 * cost-of-living adjustments are paid only to the extent the plan's inflation
 * adjustment account can fund them. Because this whole model is in constant
 * dollars, a pension indexed at less than full CPI shrinks in real terms every
 * year of retirement.
 *
 * Returns the average real value of the pension over `retirementYears`,
 * expressed as a fraction of its value at retirement. Full indexation returns 1.
 */
export function indexationFactor(
  indexationShare: number,
  inflationRate: number,
  retirementYears: number,
): number {
  if (retirementYears <= 0) return 1;
  const realGrowth = (1 + indexationShare * inflationRate) / (1 + inflationRate);
  if (Math.abs(realGrowth - 1) < 1e-12) return 1;
  // Mean of a geometric series over the retirement horizon.
  const sum = (1 - Math.pow(realGrowth, retirementYears)) / (1 - realGrowth);
  return sum / retirementYears;
}

/**
 * Age the pension can actually start. Leaving the public service at 50 does not
 * start a PSPP pension at 50: the benefit is deferred to the plan's earliest
 * retirement age. Without this, a model with a long career and an early call
 * date happily paid a pension from age 52 and applied an eight-year reduction
 * to it, neither of which the plan allows.
 */
export function pensionCommencementAge(retirementAge: number): number {
  return Math.max(retirementAge, EARLIEST_RETIREMENT_AGE);
}

export interface PensionInput {
  yearsOfService: number;
  salaryHistory: number[];
  startAge: number;
  retirementAge: number;
  /** Fraction of CPI the plan is assumed to pass through, 0-1. */
  indexationShare: number;
  inflationRate: number;
  retirementYears: number;
}

export interface PensionResult {
  /** Highest average salary over the five highest years. */
  has: number;
  /** Service actually credited, after the 35-year cap. */
  creditedService: number;
  /** Years of service the cap discarded. */
  serviceLostToCap: number;
  /** Annual pension before any early-retirement reduction. */
  unreducedAnnual: number;
  /** Annual pension once it starts, after reduction. */
  annualAtRetirement: number;
  earlyReductionFactor: number;
  unreducedAge: number;
  /** Age the pension actually begins, never earlier than 55. */
  commencementAge: number;
  /** Years between leaving and the pension starting. */
  deferralYears: number;
  /** Average real annual pension across retirement, after indexation erosion. */
  averageRealAnnual: number;
  indexationFactor: number;
}

export function calculatePension(input: PensionInput): PensionResult {
  const {
    yearsOfService,
    salaryHistory,
    startAge,
    retirementAge,
    indexationShare,
    inflationRate,
    retirementYears,
  } = input;

  const has = highestAverageSalary(salaryHistory);
  const creditedService = Math.min(yearsOfService, MAX_PENSIONABLE_SERVICE);
  const unreducedAnnual = ACCRUAL_RATE * creditedService * has;

  const unreducedAge = unreducedRetirementAge(startAge, yearsOfService);
  const commencementAge = pensionCommencementAge(retirementAge);
  const deferralYears = commencementAge - retirementAge;

  // The reduction is measured from the age the pension actually starts, not the
  // age the member walked out the door.
  const earlyReduction = earlyRetirementFactor(commencementAge, unreducedAge);
  const annualAtRetirement = unreducedAnnual * earlyReduction;

  const indexFactor = indexationFactor(indexationShare, inflationRate, retirementYears);

  // Years spent waiting for the pension to start are years it pays nothing, so
  // they dilute its average value across the retirement horizon.
  const payingYears = Math.max(0, retirementYears - deferralYears);
  const deferralFactor = retirementYears > 0 ? payingYears / retirementYears : 0;

  return {
    has,
    creditedService,
    serviceLostToCap: Math.max(0, yearsOfService - MAX_PENSIONABLE_SERVICE),
    unreducedAnnual,
    annualAtRetirement,
    earlyReductionFactor: earlyReduction,
    unreducedAge,
    commencementAge,
    deferralYears,
    averageRealAnnual: annualAtRetirement * indexFactor * deferralFactor,
    indexationFactor: indexFactor,
  };
}

/**
 * Pension adjustment: the amount a DB plan member's RRSP room is reduced by.
 * Standard formula is 9 x benefit accrual - $600. A 1.95% accrual consumes
 * 17.55% of salary in PA, against RRSP room of 18% of salary, so a PSPP member
 * has almost no RRSP room left. This is why the public-sector paths in this
 * model save into a TFSA and a non-registered account rather than an RRSP.
 */
export function pensionAdjustment(salary: number): number {
  return Math.max(0, 9 * ACCRUAL_RATE * salary - 600);
}
