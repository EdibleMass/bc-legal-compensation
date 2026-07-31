/**
 * BC public sector legal salary grids, transcribed from the Province's salary
 * look-up tool:
 * https://www2.gov.bc.ca/gov/content/careers-myhr/all-employees/pay-benefits/salaries/salarylookuptool/grids
 *
 * Two corrections to the grids this model previously used:
 *
 *  1. Crown counsel levels 3, 3B and 4 are published as full step grids
 *     (7, 6 and 6 steps). The old data kept only each level's top step and
 *     called it a "merit cap", and dropped level 3B entirely. That made a
 *     Crown lawyer jump straight to the top of level 3 in year 12 and never
 *     move again, which flattered Crown mid-career and inflated the highest
 *     average salary that drives the pension.
 *
 *  2. The old "LSB" grid was not the published Legal Counsel grid at all: every
 *     figure in it was the corresponding Crown figure divided by 1.049275. The
 *     real Legal Counsel grid is a different shape and carries a separate 7%
 *     biweekly add to pay, so the two employers were never actually being
 *     compared.
 *
 * All rates are the most recent published as of transcription. Because these
 * are bargained, they move; EFFECTIVE_DATES is surfaced in the UI so a stale
 * grid is visible rather than silently assumed.
 */

export type Level = 'L1' | 'L2' | 'L3' | 'L3B' | 'L4';

export interface SalaryGrid {
  /** Years of call 1-5. */
  L1: number[];
  /** Years of call 6-11. */
  L2: number[];
  L3: number[];
  L3B: number[];
  L4: number[];
}

/** Crown counsel, rates effective April 1, 2026. */
export const CROWN_COUNSEL_GRID: SalaryGrid = {
  L1: [124213.51, 133381.29, 142550.37, 151720.24, 160885.93],
  L2: [171585.15, 182281.24, 192974.73, 203678.9, 212164.71, 222523.21],
  L3: [229138.67, 234797.44, 240452.56, 246112.63, 252376.15, 258642.02, 263131.2],
  L3B: [246113.93, 252376.15, 258642.02, 264905.53, 274441.43, 284319.89],
  L4: [264907.36, 275946.0, 286982.82, 298020.16, 309057.24, 320097.97],
};

/**
 * Legal counsel (Legal Services Branch), base rates effective April 5, 2026.
 * These are the published annual rates *before* the add to pay below.
 */
export const LEGAL_COUNSEL_GRID: SalaryGrid = {
  L1: [117373.67, 126036.89, 134700.88, 143365.92, 152026.26],
  L2: [162136.65, 172243.12, 182347.77, 192463.38, 200481.92, 210269.84],
  L3: [216520.32, 221867.84, 227211.71, 232560.02, 238478.38, 244400.13, 248641.2],
  L3B: [232561.59, 238478.38, 244400.13, 250318.48, 259328.95, 268663.18],
  L4: [250320.05, 260750.55, 271180.27, 281608.95, 292038.93, 302471.0],
};

/**
 * Legal counsel receive a biweekly add to pay of an additional 7% per Treasury
 * Board Order No. 2025-1001. It is real compensation and is included in the
 * salaries this model uses; it is broken out here so the base grid still
 * matches the published tables line for line.
 */
export const LEGAL_COUNSEL_ADD_TO_PAY = 0.07;

export const EFFECTIVE_DATES = {
  crown: 'April 1, 2026',
  legal: 'April 5, 2026',
} as const;

/** Levels a given employer actually publishes. Both publish all five. */
export const AVAILABLE_LEVELS: Level[] = ['L1', 'L2', 'L3', 'L3B', 'L4'];

export const LEVEL_LABELS: Record<Level, string> = {
  L1: 'Level 1 (years 1-5)',
  L2: 'Level 2 (years 6-11)',
  L3: 'Level 3',
  L3B: 'Level 3B',
  L4: 'Level 4',
};

/**
 * Big Law associate scale: base plus bonus, in the same real dollars as the
 * public grids. Year 8 is the top of the associate scale; an associate who
 * never makes partner plateaus there.
 */
export const BIG_LAW_BASE = [125000, 135000, 145000, 160000, 180000, 200000, 225000, 250000];
export const BIG_LAW_BONUS = [0.1, 0.15, 0.2, 0.25, 0.3, 0.3, 0.35, 0.35];
export const BIG_LAW_PARTNER_GROWTH = 0.05;
