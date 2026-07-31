import { CROWN_COUNSEL_GRID, LSB_GRID, BIG_LAW_BASE, BIG_LAW_BONUS, BIG_LAW_PARTNER_GROWTH } from '../constants';

// Module A: BC & Federal Tax Calculator
export function calculateTax(grossIncome: number): number {
  // Federal 2024 brackets approx
  let fedTax = 0;
  if (grossIncome > 246752) fedTax += (grossIncome - 246752) * 0.33 + 58196;
  else if (grossIncome > 173205) fedTax += (grossIncome - 173205) * 0.29 + 36868;
  else if (grossIncome > 111733) fedTax += (grossIncome - 111733) * 0.26 + 20885;
  else if (grossIncome > 55867) fedTax += (grossIncome - 55867) * 0.205 + 8373;
  else fedTax += grossIncome * 0.15;

  // BC 2024 brackets approx
  let bcTax = 0;
  if (grossIncome > 252752) bcTax += (grossIncome - 252752) * 0.205 + 32800;
  else if (grossIncome > 181232) bcTax += (grossIncome - 181232) * 0.168 + 20785;
  else if (grossIncome > 138683) bcTax += (grossIncome - 138683) * 0.147 + 14530;
  else if (grossIncome > 114971) bcTax += (grossIncome - 114971) * 0.1229 + 11616;
  else if (grossIncome > 95812) bcTax += (grossIncome - 95812) * 0.105 + 9605;
  else if (grossIncome > 47937) bcTax += (grossIncome - 47937) * 0.077 + 2424;
  else bcTax += grossIncome * 0.0506;

  // Cap top marginal rate at 53.5%
  const totalTax = fedTax + bcTax;
  const maxTax = grossIncome * 0.535; // Rough cap
  return Math.min(totalTax, maxTax);
}

// Module B: The PSPP Pension Generator
export function calculatePension(yearsWorked: number, highest5YearAvg: number): number {
  return yearsWorked * 0.0185 * highest5YearAvg;
}

// Module C: The Big Law Equalizer
export function calculateNestEggTarget(annualPension: number): number {
  return annualPension * 25; // 4% safe withdrawal rule
}

export function getCrownSalary(year: number, ceiling: string): number {
  if (year <= 5) return CROWN_COUNSEL_GRID.L1[year - 1];
  if (year <= 11) return CROWN_COUNSEL_GRID.L2[year - 6];
  
  if (ceiling === 'L2') return CROWN_COUNSEL_GRID.L2[5];
  if (ceiling === 'L3' || ceiling === 'L3B') return CROWN_COUNSEL_GRID.L3[0];
  if (ceiling === 'L4') return CROWN_COUNSEL_GRID.L4[0];
  
  return CROWN_COUNSEL_GRID.L2[5];
}

export function getLSBSalary(year: number, ceiling: string): number {
  if (year <= 5) return LSB_GRID.L1[year - 1];
  if (year <= 11) return LSB_GRID.L2[year - 6];

  if (ceiling === 'L2') return LSB_GRID.L2[5];
  
  const yearsAfter11 = year - 11;
  if (ceiling === 'L3') {
    return LSB_GRID.L3[Math.min(yearsAfter11 - 1, LSB_GRID.L3.length - 1)];
  }
  if (ceiling === 'L3B') {
    return LSB_GRID.L3B[Math.min(yearsAfter11 - 1, LSB_GRID.L3B.length - 1)];
  }
  if (ceiling === 'L4') {
    return LSB_GRID.L4[Math.min(yearsAfter11 - 1, LSB_GRID.L4.length - 1)];
  }
  
  return LSB_GRID.L2[5];
}

export function getBigLawSalary(year: number, partnerTarget: number, partnerYear: number): number {
  if (year < partnerYear) {
    const index = Math.min(year - 1, BIG_LAW_BASE.length - 1);
    const base = BIG_LAW_BASE[index];
    const bonus = BIG_LAW_BONUS[index];
    return base * (1 + bonus);
  }
  
  const yearsAsPartner = year - partnerYear + 1;
  return partnerTarget * Math.pow(1 + BIG_LAW_PARTNER_GROWTH, yearsAsPartner - 1);
}

export function generateData(years: number, ceiling: string, bigLawSavingsRate: number, marketReturn: number, partnerTarget: number, partnerYear: number, sanityTaxAmount: number = 0, sanityTaxType: 'fixed' | 'percentage' = 'fixed') {
  const data = [];
  let bigLawPortfolio = 0;
  
  let crownHighest5: number[] = [];
  let lsbHighest5: number[] = [];

  let totalCrownNet = 0;
  let totalLsbNet = 0;
  let totalBlNet = 0;
  let totalBlSaved = 0;
  let runningSanityTax = 0;

  for (let y = 1; y <= years; y++) {
    const crownGross = getCrownSalary(y, ceiling);
    const lsbGross = getLSBSalary(y, ceiling);
    const blGross = getBigLawSalary(y, partnerTarget, partnerYear);

    crownHighest5.push(crownGross);
    if (crownHighest5.length > 5) crownHighest5.shift();
    
    lsbHighest5.push(lsbGross);
    if (lsbHighest5.length > 5) lsbHighest5.shift();

    const crownPensionContrib = crownGross * 0.085;
    const crownTaxable = crownGross - crownPensionContrib;
    const crownTax = calculateTax(crownTaxable);
    const crownNet = crownTaxable - crownTax;

    const lsbPensionContrib = lsbGross * 0.085;
    const lsbTaxable = lsbGross - lsbPensionContrib;
    const lsbTax = calculateTax(lsbTaxable);
    const lsbNet = lsbTaxable - lsbTax;

    const blTax = calculateTax(blGross);
    const blNet = blGross - blTax;
    const blSaved = blNet * bigLawSavingsRate;
    
    bigLawPortfolio = bigLawPortfolio * (1 + marketReturn) + blSaved;

    totalCrownNet += crownNet;
    totalLsbNet += lsbNet;
    totalBlNet += blNet;
    totalBlSaved += blSaved;

    const currentCrownAvg5 = crownHighest5.reduce((a, b) => a + b, 0) / crownHighest5.length;
    const currentLsbAvg5 = lsbHighest5.reduce((a, b) => a + b, 0) / lsbHighest5.length;

    const currentCrownPension = calculatePension(y, currentCrownAvg5);
    const currentLsbPension = calculatePension(y, currentLsbAvg5);

    const crownLifetimeValue = totalCrownNet + (currentCrownPension * 25);
    const lsbLifetimeValue = totalLsbNet + (currentLsbPension * 25);
    
    const yearlySanityTax = sanityTaxType === 'percentage' ? blGross * (sanityTaxAmount / 100) : sanityTaxAmount;
    runningSanityTax += yearlySanityTax;
    
    const cumulativeSanityTax = runningSanityTax;
    const blLifetimeValue = totalBlNet + (bigLawPortfolio - totalBlSaved) - cumulativeSanityTax;

    data.push({
      year: y,
      crownGross,
      lsbGross,
      blGross,
      crownPensionContrib,
      lsbPensionContrib,
      crownTax,
      lsbTax,
      blTax,
      crownNet,
      lsbNet,
      blNet,
      bigLawPortfolio,
      blSaved,
      totalCrownNet,
      totalLsbNet,
      totalBlNet,
      totalBlSaved,
      currentCrownPension,
      currentLsbPension,
      crownLifetimeValue,
      lsbLifetimeValue,
      blLifetimeValue,
      cumulativeSanityTax
    });
  }

  const crownAvg5 = crownHighest5.reduce((a, b) => a + b, 0) / crownHighest5.length;
  const lsbAvg5 = lsbHighest5.reduce((a, b) => a + b, 0) / lsbHighest5.length;

  const crownPension = calculatePension(years, crownAvg5);
  const lsbPension = calculatePension(years, lsbAvg5);

  const crownNestEgg = calculateNestEggTarget(crownPension);
  const lsbNestEgg = calculateNestEggTarget(lsbPension);

  const finalData = data.map(d => ({
    ...d,
    crownNestEggTarget: crownNestEgg
  }));

  const crownLifetimePension = crownPension * 25;
  const lsbLifetimePension = lsbPension * 25;

  const totalSanityTax = runningSanityTax;
  const finalBlLifetimeValue = totalBlNet + (bigLawPortfolio - totalBlSaved) - totalSanityTax;

  return {
    data: finalData,
    crownPension,
    lsbPension,
    crownNestEgg,
    lsbNestEgg,
    finalBigLawPortfolio: bigLawPortfolio,
    totalCrownNet,
    totalLsbNet,
    totalBlNet,
    totalBlSaved,
    crownLifetimePension,
    lsbLifetimePension,
    totalSanityTax,
    finalBlLifetimeValue
  };
}
