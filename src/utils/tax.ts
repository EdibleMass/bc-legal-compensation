/**
 * Canadian personal income tax for a BC-resident salaried employee.
 *
 * Everything here is expressed as bracket *tables* rather than hardcoded
 * cumulative bases. The previous implementation carried a precomputed "tax owed
 * at the bottom of this bracket" constant for every band, two of which were
 * wrong; because those constants are pure arithmetic on the other constants,
 * accumulating them in a loop makes the whole class of error impossible.
 *
 * Parameters are for the 2026 tax year, chosen to match the April 2026 salary
 * grids in src/data/salaryGrids.ts. Mixing grid years and tax years is the kind
 * of quiet incoherence that makes a model wrong by a few thousand dollars a
 * year, so both are pinned to the same year and both carry their source.
 */

export interface TaxBracket {
  /** Upper bound of this band of taxable income. */
  upTo: number;
  /** Marginal rate applied to income between the previous bound and `upTo`. */
  rate: number;
}

/** Federal brackets, 2026. Lowest rate is 14% (reduced from 15% on 2025-07-01). */
export const FEDERAL_BRACKETS: TaxBracket[] = [
  { upTo: 58523, rate: 0.14 },
  { upTo: 117045, rate: 0.205 },
  { upTo: 181440, rate: 0.26 },
  { upTo: 258482, rate: 0.29 },
  { upTo: Infinity, rate: 0.33 },
];

/** BC brackets, 2026. Lowest rate rose from 5.06% to 5.60% for 2026. */
export const BC_BRACKETS: TaxBracket[] = [
  { upTo: 50363, rate: 0.056 },
  { upTo: 100728, rate: 0.077 },
  { upTo: 115648, rate: 0.105 },
  { upTo: 140430, rate: 0.1229 },
  { upTo: 190405, rate: 0.147 },
  { upTo: 265545, rate: 0.168 },
  { upTo: Infinity, rate: 0.205 },
];

/**
 * Federal basic personal amount, 2026. The enhancement above `base` is clawed
 * back linearly across the second-highest bracket, so top-bracket earners get
 * only the base amount.
 */
export const FEDERAL_BPA = {
  base: 14829,
  enhanced: 16452,
  phaseOutStart: 181440,
  phaseOutEnd: 258482,
};

/** BC basic personal amount, 2026. No phase-out. */
export const BC_BPA = 13216;

/** CPP, 2026. Max employee base+enhanced $4,230.45; max CPP2 $416.00. */
export const CPP = {
  ympe: 74600,
  yampe: 85000,
  basicExemption: 3500,
  /** Non-refundable credit portion. */
  baseRate: 0.0495,
  /** Deductible portion (the 2019+ CPP enhancement). */
  enhancedRate: 0.01,
  /** Deductible "CPP2" on earnings between YMPE and YAMPE. */
  cpp2Rate: 0.04,
};

/** EI, 2026. Max employee premium $1,123.07. */
export const EI = {
  maxInsurableEarnings: 68900,
  rate: 0.0163,
};

/** Registered plan limits, 2026. */
export const REGISTERED_LIMITS = {
  rrspDollarLimit: 33810,
  rrspEarnedIncomeRate: 0.18,
  tfsaAnnualLimit: 7000,
};

/** The rate at which non-refundable credits are valued. */
const FEDERAL_CREDIT_RATE = FEDERAL_BRACKETS[0].rate;
const BC_CREDIT_RATE = BC_BRACKETS[0].rate;

/**
 * Walk the bracket table, taxing each band at its own marginal rate.
 * This is the whole point of the rewrite: no cumulative constants to get wrong.
 */
export function applyBrackets(taxableIncome: number, brackets: TaxBracket[]): number {
  let tax = 0;
  let lowerBound = 0;

  for (const bracket of brackets) {
    if (taxableIncome <= lowerBound) break;
    const bandTop = Math.min(taxableIncome, bracket.upTo);
    tax += (bandTop - lowerBound) * bracket.rate;
    lowerBound = bracket.upTo;
  }

  return tax;
}

/** Federal BPA including the linear claw-back of the enhancement. */
export function federalBasicPersonalAmount(netIncome: number): number {
  const { base, enhanced, phaseOutStart, phaseOutEnd } = FEDERAL_BPA;
  if (netIncome <= phaseOutStart) return enhanced;
  if (netIncome >= phaseOutEnd) return base;

  const clawedBack =
    (enhanced - base) * ((netIncome - phaseOutStart) / (phaseOutEnd - phaseOutStart));
  return enhanced - clawedBack;
}

export interface PayrollContributions {
  /** CPP portion claimed as a non-refundable credit. */
  cppBase: number;
  /** CPP enhancement, deductible from income. */
  cppEnhanced: number;
  /** CPP2 on earnings above YMPE, deductible from income. */
  cpp2: number;
  ei: number;
  /** Total cash out of pocket. */
  total: number;
  /** Reduces taxable income. */
  deductible: number;
  /** Generates a non-refundable credit at the lowest bracket rate. */
  creditable: number;
}

/**
 * CPP and EI are split by tax treatment, not lumped together: the base CPP
 * contribution and EI premiums are non-refundable credits, while the CPP
 * enhancement and CPP2 are deductions from income. Treating all of it one way
 * misstates tax for exactly the high earners this model is about.
 */
export function calculatePayrollContributions(grossSalary: number): PayrollContributions {
  const pensionable = Math.max(0, Math.min(grossSalary, CPP.ympe) - CPP.basicExemption);
  const cppBase = pensionable * CPP.baseRate;
  const cppEnhanced = pensionable * CPP.enhancedRate;
  const cpp2 = Math.max(0, Math.min(grossSalary, CPP.yampe) - CPP.ympe) * CPP.cpp2Rate;
  const ei = Math.min(Math.max(grossSalary, 0), EI.maxInsurableEarnings) * EI.rate;

  return {
    cppBase,
    cppEnhanced,
    cpp2,
    ei,
    total: cppBase + cppEnhanced + cpp2 + ei,
    deductible: cppEnhanced + cpp2,
    creditable: cppBase + ei,
  };
}

export interface TaxResult {
  federal: number;
  bc: number;
  total: number;
  /** Income after deductions, i.e. the base the brackets were applied to. */
  taxableIncome: number;
  averageRateOnGross: number;
}

export interface TaxInput {
  /** Employment income before any deductions. */
  grossSalary: number;
  /** Registered pension plan contributions (deductible). */
  pensionContribution?: number;
  /** RRSP contributions claimed this year (deductible). */
  rrspDeduction?: number;
  /**
   * Payroll contributions. Passed in rather than recomputed so callers that
   * already have them (to compute net cash) don't pay for it twice.
   */
  payroll?: PayrollContributions;
}

/**
 * Federal + BC tax for a salaried employee, net of the basic personal amount
 * and the CPP/EI credits.
 *
 * Deliberately omitted: the Canada Employment Amount (worth roughly $210/yr
 * federally), the BC tax reduction credit (fully phased out well below the
 * salaries modelled here), and any credit for a spouse, dependants, donations
 * or tuition. The first slightly overstates tax; the rest are person-specific.
 */
export function calculateTax(input: TaxInput): TaxResult {
  const { grossSalary, pensionContribution = 0, rrspDeduction = 0 } = input;
  const payroll = input.payroll ?? calculatePayrollContributions(grossSalary);

  const taxableIncome = Math.max(
    0,
    grossSalary - pensionContribution - rrspDeduction - payroll.deductible,
  );

  const federalCredits =
    (federalBasicPersonalAmount(taxableIncome) + payroll.creditable) * FEDERAL_CREDIT_RATE;
  const bcCredits = (BC_BPA + payroll.creditable) * BC_CREDIT_RATE;

  const federal = Math.max(0, applyBrackets(taxableIncome, FEDERAL_BRACKETS) - federalCredits);
  const bc = Math.max(0, applyBrackets(taxableIncome, BC_BRACKETS) - bcCredits);
  const total = federal + bc;

  return {
    federal,
    bc,
    total,
    taxableIncome,
    averageRateOnGross: grossSalary > 0 ? total / grossSalary : 0,
  };
}

/** Combined federal + BC marginal rate at a given level of taxable income. */
export function marginalRate(taxableIncome: number): number {
  const rateAt = (brackets: TaxBracket[]) =>
    brackets.find((b) => taxableIncome <= b.upTo)?.rate ?? brackets[brackets.length - 1].rate;
  return rateAt(FEDERAL_BRACKETS) + rateAt(BC_BRACKETS);
}

/**
 * Average tax rate on a retirement income drawn entirely from taxable sources
 * (pension, RRIF withdrawals). Used to put registered savings and DB pensions
 * on the same after-tax footing as a TFSA.
 */
export function retirementTaxRate(taxableRetirementIncome: number): number {
  if (taxableRetirementIncome <= 0) return 0;
  // Pension and RRIF income attracts no CPP or EI, so the payroll block is zeroed
  // rather than being recomputed off the withdrawal amount.
  const noPayroll: PayrollContributions = {
    cppBase: 0,
    cppEnhanced: 0,
    cpp2: 0,
    ei: 0,
    total: 0,
    deductible: 0,
    creditable: 0,
  };
  const tax = calculateTax({ grossSalary: taxableRetirementIncome, payroll: noPayroll }).total;
  return tax / taxableRetirementIncome;
}

export const TAX_YEAR = 2026;
