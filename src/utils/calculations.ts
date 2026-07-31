import {
  CROWN_COUNSEL_GRID,
  LEGAL_COUNSEL_GRID,
  LEGAL_COUNSEL_ADD_TO_PAY,
  BIG_LAW_BASE,
  BIG_LAW_BONUS,
  BIG_LAW_PARTNER_GROWTH,
  type Level,
  type SalaryGrid,
} from '../data/salaryGrids';
import {
  calculateTax,
  calculatePayrollContributions,
  retirementTaxRate,
  REGISTERED_LIMITS,
} from './tax';
import {
  calculatePension,
  pensionAdjustment,
  MEMBER_CONTRIBUTION_RATE,
  type PensionResult,
} from './pension';

/**
 * All figures are in constant (real) dollars. The salary grids are flat because
 * they are stated in today's dollars, and the market return input is a real,
 * post-inflation return. Nothing here is a nominal projection.
 */

export const SAFE_WITHDRAWAL_RATE = 0.04;
export const DEFAULT_RETIREMENT_YEARS = 25;

// ---------------------------------------------------------------------------
// Salary paths
// ---------------------------------------------------------------------------

/**
 * Walk a published grid by year of call. Levels 1 and 2 are tied to year of
 * call; the higher levels are step grids entered after year 11, one step per
 * year, holding at the top step. `ceiling` is the highest level this lawyer is
 * assumed to reach.
 */
export function getGridSalary(grid: SalaryGrid, year: number, ceiling: Level): number {
  if (year <= 5) return grid.L1[Math.min(year, grid.L1.length) - 1];
  if (ceiling === 'L1') return grid.L1[grid.L1.length - 1];

  if (year <= 11) return grid.L2[Math.min(year - 5, grid.L2.length) - 1];
  if (ceiling === 'L2') return grid.L2[grid.L2.length - 1];

  const steps = grid[ceiling];
  const stepIndex = Math.min(year - 12, steps.length - 1);
  return steps[stepIndex];
}

export function getCrownSalary(year: number, ceiling: Level): number {
  return getGridSalary(CROWN_COUNSEL_GRID, year, ceiling);
}

/** Legal counsel salary including the 7% biweekly add to pay. */
export function getLegalCounselSalary(year: number, ceiling: Level): number {
  return getGridSalary(LEGAL_COUNSEL_GRID, year, ceiling) * (1 + LEGAL_COUNSEL_ADD_TO_PAY);
}

/** Total associate compensation (base + bonus) in a given year. */
export function getAssociateComp(year: number): number {
  const index = Math.min(year, BIG_LAW_BASE.length) - 1;
  return BIG_LAW_BASE[index] * (1 + BIG_LAW_BONUS[index]);
}

/** Top of the associate scale: what a lawyer who never makes partner earns. */
export const ASSOCIATE_PLATEAU = getAssociateComp(BIG_LAW_BASE.length);

export function getBigLawSalary(
  year: number,
  partnerTarget: number,
  partnerYear: number,
  makesPartner: boolean,
): number {
  if (!makesPartner || year < partnerYear) return getAssociateComp(year);
  const yearsAsPartner = year - partnerYear;
  return partnerTarget * Math.pow(1 + BIG_LAW_PARTNER_GROWTH, yearsAsPartner);
}

// ---------------------------------------------------------------------------
// Savings: registered account allocation
// ---------------------------------------------------------------------------

interface Accounts {
  rrsp: number;
  tfsa: number;
  taxable: number;
}

const emptyAccounts = (): Accounts => ({ rrsp: 0, tfsa: 0, taxable: 0 });

/**
 * Big Law's portfolio used to behave like an infinite TFSA: no deduction going
 * in, no tax on growth, no tax coming out. That understated Big Law on the way
 * in and overstated it on the way out, in unknown net proportion. Savings are
 * now allocated to real account types with real tax treatment:
 *
 *   RRSP  - deductible on the way in, taxed on withdrawal, room is 18% of
 *           salary capped at the annual dollar limit and reduced by the pension
 *           adjustment (which is why the pensioned paths get almost none).
 *   TFSA  - no deduction, no tax on growth or withdrawal, $7,000/yr of room.
 *   Other - no deduction, growth taxed annually, withdrawals treated as
 *           tax-free (an approximation: it ignores accrued capital gains, which
 *           slightly favours the non-registered account).
 */
function allocateSavings(
  amount: number,
  rrspRoom: number,
  tfsaRoom: number,
): { rrsp: number; tfsa: number; taxable: number } {
  const rrsp = Math.max(0, Math.min(amount, rrspRoom));
  const tfsa = Math.max(0, Math.min(amount - rrsp, tfsaRoom));
  const taxable = Math.max(0, amount - rrsp - tfsa);
  return { rrsp, tfsa, taxable };
}

function growAccounts(accounts: Accounts, realReturn: number, taxableDrag: number): void {
  accounts.rrsp *= 1 + realReturn;
  accounts.tfsa *= 1 + realReturn;
  accounts.taxable *= 1 + realReturn * (1 - taxableDrag);
}

// ---------------------------------------------------------------------------
// Per-path simulation
// ---------------------------------------------------------------------------

export interface PathYear {
  year: number;
  gross: number;
  pensionContribution: number;
  cppEi: number;
  tax: number;
  /** Cash left after tax, payroll and pension contributions, before saving. */
  netCash: number;
  /** Amount saved this year, including any RRSP refund reinvested. */
  saved: number;
  /** Cash actually available to spend. */
  spendable: number;
  portfolio: number;
  cumulativeNetCash: number;
  cumulativeSaved: number;
}

interface PathParams {
  years: number;
  salaryFor: (year: number) => number;
  hasPension: boolean;
  savingsRate: number;
  realReturn: number;
  taxableDrag: number;
}

interface PathResult {
  yearly: PathYear[];
  accounts: Accounts;
  salaryHistory: number[];
  totalNetCash: number;
  totalSaved: number;
  totalTax: number;
  totalGross: number;
  totalPensionContributions: number;
}

function simulatePath(params: PathParams): PathResult {
  const { years, salaryFor, hasPension, savingsRate, realReturn, taxableDrag } = params;

  const accounts = emptyAccounts();
  const yearly: PathYear[] = [];
  const salaryHistory: number[] = [];

  let totalNetCash = 0;
  let totalSaved = 0;
  let totalTax = 0;
  let totalGross = 0;
  let totalPensionContributions = 0;

  for (let year = 1; year <= years; year++) {
    const gross = salaryFor(year);
    salaryHistory.push(gross);

    const pensionContribution = hasPension ? gross * MEMBER_CONTRIBUTION_RATE : 0;
    const payroll = calculatePayrollContributions(gross);

    // Tax before any RRSP deduction, used to size the savings pot.
    const taxBeforeRrsp = calculateTax({
      grossSalary: gross,
      pensionContribution,
      payroll,
    }).total;

    const netBeforeRrsp = gross - pensionContribution - payroll.total - taxBeforeRrsp;
    const intendedSavings = Math.max(0, netBeforeRrsp * savingsRate);

    // RRSP room is 18% of salary up to the dollar limit, less the pension
    // adjustment. A PSPP member's PA consumes almost all of it.
    const pa = hasPension ? pensionAdjustment(gross) : 0;
    const rrspRoom = Math.max(
      0,
      Math.min(gross * REGISTERED_LIMITS.rrspEarnedIncomeRate, REGISTERED_LIMITS.rrspDollarLimit) -
        pa,
    );

    const first = allocateSavings(intendedSavings, rrspRoom, REGISTERED_LIMITS.tfsaAnnualLimit);

    // The RRSP deduction generates a refund. Treat it the way someone actually
    // running this strategy would: reinvest it, into whatever room is left.
    const taxAfterRrsp = calculateTax({
      grossSalary: gross,
      pensionContribution,
      rrspDeduction: first.rrsp,
      payroll,
    }).total;
    const refund = Math.max(0, taxBeforeRrsp - taxAfterRrsp);

    const refundAlloc = allocateSavings(
      refund,
      Math.max(0, rrspRoom - first.rrsp),
      Math.max(0, REGISTERED_LIMITS.tfsaAnnualLimit - first.tfsa),
    );

    growAccounts(accounts, realReturn, taxableDrag);
    accounts.rrsp += first.rrsp + refundAlloc.rrsp;
    accounts.tfsa += first.tfsa + refundAlloc.tfsa;
    accounts.taxable += first.taxable + refundAlloc.taxable;

    const saved = intendedSavings + refund;
    const netCash = gross - pensionContribution - payroll.total - taxAfterRrsp;

    totalNetCash += netCash;
    totalSaved += saved;
    totalTax += taxAfterRrsp;
    totalGross += gross;
    totalPensionContributions += pensionContribution;

    yearly.push({
      year,
      gross,
      pensionContribution,
      cppEi: payroll.total,
      tax: taxAfterRrsp,
      netCash,
      saved,
      spendable: netCash - saved,
      portfolio: accounts.rrsp + accounts.tfsa + accounts.taxable,
      cumulativeNetCash: totalNetCash,
      cumulativeSaved: totalSaved,
    });
  }

  return {
    yearly,
    accounts,
    salaryHistory,
    totalNetCash,
    totalSaved,
    totalTax,
    totalGross,
    totalPensionContributions,
  };
}

// ---------------------------------------------------------------------------
// Retirement outcome
// ---------------------------------------------------------------------------

export interface RetirementOutcome {
  /** Pre-tax portfolio balance. */
  portfolio: number;
  accounts: Accounts;
  /** Annual DB pension, real, averaged over retirement. 0 for Big Law. */
  pensionIncome: number;
  /** Gross annual retirement income from all sources. */
  grossIncome: number;
  /** After-tax annual retirement income. This is the comparable number. */
  afterTaxIncome: number;
  /** Portfolio value after netting out embedded tax on registered money. */
  afterTaxPortfolio: number;
}

/**
 * Convert accumulated wealth and any pension into after-tax retirement income.
 *
 * Pension and RRIF withdrawals are taxable; TFSA and (approximately)
 * non-registered withdrawals are not. Comparing after-tax income is the only
 * way a DB pension, an RRSP and a TFSA can be put on the same footing.
 */
export function retirementOutcome(
  accounts: Accounts,
  pensionIncome: number,
  withdrawalRate: number,
): RetirementOutcome {
  const portfolio = accounts.rrsp + accounts.tfsa + accounts.taxable;

  const taxableDraw = accounts.rrsp * withdrawalRate;
  const taxFreeDraw = (accounts.tfsa + accounts.taxable) * withdrawalRate;

  const taxableIncome = pensionIncome + taxableDraw;
  const rate = retirementTaxRate(taxableIncome);
  const afterTaxIncome = taxableIncome * (1 - rate) + taxFreeDraw;

  return {
    portfolio,
    accounts: { ...accounts },
    pensionIncome,
    grossIncome: taxableIncome + taxFreeDraw,
    afterTaxIncome,
    afterTaxPortfolio: accounts.rrsp * (1 - rate) + accounts.tfsa + accounts.taxable,
  };
}

// ---------------------------------------------------------------------------
// Top level
// ---------------------------------------------------------------------------

export interface ModelInputs {
  years: number;
  crownCeiling: Level;
  legalCeiling: Level;
  /**
   * Voluntary savings rates are set separately per track, because the pension
   * changes savings behaviour rather than just savings capacity. A PSPP member
   * already has 8.5% of gross going into a defined benefit before they decide
   * anything; someone with no pension is doing all of their own retirement
   * saving voluntarily. Forcing both to the same voluntary rate assumes away
   * the behavioural difference the pension exists to create.
   *
   * Crown and legal counsel share one rate: both are PSPP members on identical
   * contribution and accrual terms, so nothing distinguishes their saving.
   */
  publicSavingsRate: number;
  bigLawSavingsRate: number;
  marketReturn: number;
  taxableDrag: number;
  partnerTarget: number;
  partnerYear: number;
  /** Probability of actually making partner, 0-1. */
  partnerProbability: number;
  startAge: number;
  indexationShare: number;
  inflationRate: number;
  retirementYears: number;
  sanityTaxAmount: number;
  sanityTaxType: 'fixed' | 'percentage';
}

export interface PathSummary {
  key: string;
  label: string;
  yearly: PathYear[];
  totalNetCash: number;
  totalSaved: number;
  totalTax: number;
  /**
   * Everything set aside for retirement as a share of gross pay: voluntary
   * savings plus, for the pensioned paths, the 8.5% member contribution. This
   * is the number that makes the two savings sliders comparable -- a 10%
   * voluntary rate on top of a pension is not the same commitment as 10% with
   * no pension behind it.
   */
  effectiveSavingsRateOfGross: number;
  retirement: RetirementOutcome;
  pension?: PensionResult;
}

export interface BigLawExpected {
  afterTaxIncome: number;
  portfolio: number;
  afterTaxPortfolio: number;
  totalNetCash: number;
  totalSanityTax: number;
}

export interface ModelResult {
  /** Row per year, merged across all paths, for charting. */
  data: Array<Record<string, number>>;
  crown: PathSummary;
  legal: PathSummary;
  bigLawPartner: PathSummary;
  bigLawNoPartner: PathSummary;
  /** Probability-weighted blend of the two Big Law branches. */
  bigLawExpected: BigLawExpected;
  retirementAge: number;
  totalSanityTaxPartner: number;
  totalSanityTaxNoPartner: number;
  /** Portfolio needed to match each public path's after-tax retirement income. */
  crownTargetPortfolio: number;
  legalTargetPortfolio: number;
}

function sanityTaxTotal(inputs: ModelInputs, yearly: PathYear[]): number {
  return yearly.reduce(
    (sum, y) =>
      sum +
      (inputs.sanityTaxType === 'percentage'
        ? y.gross * (inputs.sanityTaxAmount / 100)
        : inputs.sanityTaxAmount),
    0,
  );
}

export function runModel(inputs: ModelInputs): ModelResult {
  const {
    years,
    crownCeiling,
    legalCeiling,
    publicSavingsRate,
    bigLawSavingsRate,
    marketReturn,
    taxableDrag,
    partnerTarget,
    partnerYear,
    partnerProbability,
    startAge,
    indexationShare,
    inflationRate,
    retirementYears,
  } = inputs;

  const retirementAge = startAge + years;

  const common = { years, realReturn: marketReturn, taxableDrag };
  const publicCommon = { ...common, savingsRate: publicSavingsRate, hasPension: true };
  const bigLawCommon = { ...common, savingsRate: bigLawSavingsRate, hasPension: false };

  const crownPath = simulatePath({
    ...publicCommon,
    salaryFor: (y) => getCrownSalary(y, crownCeiling),
  });
  const legalPath = simulatePath({
    ...publicCommon,
    salaryFor: (y) => getLegalCounselSalary(y, legalCeiling),
  });
  const partnerPath = simulatePath({
    ...bigLawCommon,
    salaryFor: (y) => getBigLawSalary(y, partnerTarget, partnerYear, true),
  });
  const noPartnerPath = simulatePath({
    ...bigLawCommon,
    salaryFor: (y) => getBigLawSalary(y, partnerTarget, partnerYear, false),
  });

  const pensionCommon = {
    yearsOfService: years,
    startAge,
    retirementAge,
    indexationShare,
    inflationRate,
    retirementYears,
  };

  const crownPension = calculatePension({
    ...pensionCommon,
    salaryHistory: crownPath.salaryHistory,
  });
  const legalPension = calculatePension({
    ...pensionCommon,
    salaryHistory: legalPath.salaryHistory,
  });

  const crownRetirement = retirementOutcome(
    crownPath.accounts,
    crownPension.averageRealAnnual,
    SAFE_WITHDRAWAL_RATE,
  );
  const legalRetirement = retirementOutcome(
    legalPath.accounts,
    legalPension.averageRealAnnual,
    SAFE_WITHDRAWAL_RATE,
  );
  const partnerRetirement = retirementOutcome(partnerPath.accounts, 0, SAFE_WITHDRAWAL_RATE);
  const noPartnerRetirement = retirementOutcome(noPartnerPath.accounts, 0, SAFE_WITHDRAWAL_RATE);

  const totalSanityTaxPartner = sanityTaxTotal(inputs, partnerPath.yearly);
  const totalSanityTaxNoPartner = sanityTaxTotal(inputs, noPartnerPath.yearly);

  const p = Math.min(1, Math.max(0, partnerProbability));
  const blend = (a: number, b: number) => p * a + (1 - p) * b;

  const bigLawExpected: BigLawExpected = {
    afterTaxIncome: blend(partnerRetirement.afterTaxIncome, noPartnerRetirement.afterTaxIncome),
    portfolio: blend(partnerRetirement.portfolio, noPartnerRetirement.portfolio),
    afterTaxPortfolio: blend(
      partnerRetirement.afterTaxPortfolio,
      noPartnerRetirement.afterTaxPortfolio,
    ),
    totalNetCash: blend(partnerPath.totalNetCash, noPartnerPath.totalNetCash),
    totalSanityTax: blend(totalSanityTaxPartner, totalSanityTaxNoPartner),
  };

  /**
   * The capital a portfolio-only path needs to produce the same after-tax
   * retirement income as a pensioned path. Because the comparison portfolio is
   * a mix of registered and unregistered money, the target is expressed on the
   * same after-tax basis rather than as a naive 25x the gross pension.
   */
  const targetPortfolio = (afterTaxIncome: number) => afterTaxIncome / SAFE_WITHDRAWAL_RATE;

  const data: Array<Record<string, number>> = [];
  for (let i = 0; i < years; i++) {
    const c = crownPath.yearly[i];
    const l = legalPath.yearly[i];
    const bp = partnerPath.yearly[i];
    const bn = noPartnerPath.yearly[i];

    data.push({
      year: i + 1,
      crownGross: c.gross,
      legalGross: l.gross,
      partnerGross: bp.gross,
      noPartnerGross: bn.gross,
      expectedBlGross: blend(bp.gross, bn.gross),
      crownNet: c.netCash,
      legalNet: l.netCash,
      partnerNet: bp.netCash,
      noPartnerNet: bn.netCash,
      expectedBlNet: blend(bp.netCash, bn.netCash),
      crownTax: c.tax,
      legalTax: l.tax,
      partnerTax: bp.tax,
      noPartnerTax: bn.tax,
      crownPensionContrib: c.pensionContribution,
      legalPensionContrib: l.pensionContribution,
      crownCppEi: c.cppEi,
      legalCppEi: l.cppEi,
      partnerCppEi: bp.cppEi,
      crownPortfolio: c.portfolio,
      legalPortfolio: l.portfolio,
      partnerPortfolio: bp.portfolio,
      noPartnerPortfolio: bn.portfolio,
      expectedBlPortfolio: blend(bp.portfolio, bn.portfolio),
      crownCumulativeNet: c.cumulativeNetCash,
      legalCumulativeNet: l.cumulativeNetCash,
      partnerCumulativeNet: bp.cumulativeNetCash,
      expectedBlCumulativeNet: blend(bp.cumulativeNetCash, bn.cumulativeNetCash),
    });
  }

  const summary = (
    key: string,
    label: string,
    path: PathResult,
    retirement: RetirementOutcome,
    pension?: PensionResult,
  ): PathSummary => ({
    key,
    label,
    yearly: path.yearly,
    totalNetCash: path.totalNetCash,
    totalSaved: path.totalSaved,
    totalTax: path.totalTax,
    effectiveSavingsRateOfGross:
      path.totalGross > 0
        ? (path.totalSaved + path.totalPensionContributions) / path.totalGross
        : 0,
    retirement,
    pension,
  });

  return {
    data,
    crown: summary('crown', 'Crown Counsel', crownPath, crownRetirement, crownPension),
    legal: summary('legal', 'Legal Counsel (LSB)', legalPath, legalRetirement, legalPension),
    bigLawPartner: summary('partner', 'Big Law (partner)', partnerPath, partnerRetirement),
    bigLawNoPartner: summary(
      'noPartner',
      'Big Law (never partner)',
      noPartnerPath,
      noPartnerRetirement,
    ),
    bigLawExpected,
    retirementAge,
    totalSanityTaxPartner,
    totalSanityTaxNoPartner,
    crownTargetPortfolio: targetPortfolio(crownRetirement.afterTaxIncome),
    legalTargetPortfolio: targetPortfolio(legalRetirement.afterTaxIncome),
  };
}
