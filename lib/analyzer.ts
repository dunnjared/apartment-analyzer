import {
  FinnScrapedData,
  RentEstimate,
  FinancialAnalysis,
  AnalysisParams,
  DEFAULT_PARAMS,
} from './types';

// Fallback rent estimates per m² by city (monthly NOK/m²)
const RENT_PER_SQM: Record<string, { low: number; mid: number; high: number }> = {
  oslo:       { low: 180, mid: 220, high: 280 },
  bergen:     { low: 140, mid: 175, high: 220 },
  trondheim:  { low: 130, mid: 165, high: 210 },
  stavanger:  { low: 135, mid: 170, high: 215 },
  tromsø:     { low: 130, mid: 160, high: 200 },
  drammen:    { low: 120, mid: 150, high: 190 },
  fredrikstad:{ low: 100, mid: 130, high: 170 },
  kristiansand:{ low: 110, mid: 140, high: 180 },
  skien:      { low: 90, mid: 120, high: 160 },
  porsgrunn:  { low: 90, mid: 120, high: 155 },
  default:    { low: 100, mid: 130, high: 170 },
};

export function detectCity(address?: string, localArea?: string): string {
  const text = `${address || ''} ${localArea || ''}`.toLowerCase();
  const cities = Object.keys(RENT_PER_SQM).filter(c => c !== 'default');
  for (const city of cities) {
    if (text.includes(city)) return city;
  }
  // Check postal codes for major cities
  const postalMatch = text.match(/(\d{4})/);
  if (postalMatch) {
    const postal = parseInt(postalMatch[1]);
    if (postal >= 0 && postal <= 1299) return 'oslo';
    if (postal >= 5000 && postal <= 5999) return 'bergen';
    if (postal >= 7000 && postal <= 7999) return 'trondheim';
    if (postal >= 4000 && postal <= 4099) return 'stavanger';
    if (postal >= 3000 && postal <= 3099) return 'drammen';
    if (postal >= 3700 && postal <= 3749) return 'skien';
    if (postal >= 3900 && postal <= 3999) return 'porsgrunn';
    if (postal >= 4600 && postal <= 4699) return 'kristiansand';
    if (postal >= 9000 && postal <= 9099) return 'tromsø';
    if (postal >= 1600 && postal <= 1699) return 'fredrikstad';
  }
  return 'default';
}

export function estimateRentFallback(
  sizeM2: number,
  bedrooms: number,
  city: string,
): { low: number; mid: number; high: number } {
  const rates = RENT_PER_SQM[city] || RENT_PER_SQM.default;

  // Adjust for size (smaller = higher per m², larger = lower per m²)
  let sizeFactor = 1;
  if (sizeM2 < 30) sizeFactor = 1.3;
  else if (sizeM2 < 50) sizeFactor = 1.15;
  else if (sizeM2 > 100) sizeFactor = 0.9;
  else if (sizeM2 > 150) sizeFactor = 0.8;

  // Adjust for bedrooms (more rooms = slightly higher total rent)
  let roomFactor = 1;
  if (bedrooms >= 3) roomFactor = 1.05;
  if (bedrooms >= 4) roomFactor = 1.1;

  return {
    low: Math.round(sizeM2 * rates.low * sizeFactor * roomFactor),
    mid: Math.round(sizeM2 * rates.mid * sizeFactor * roomFactor),
    high: Math.round(sizeM2 * rates.high * sizeFactor * roomFactor),
  };
}

function calculateMonthlyMortgage(
  principal: number,
  annualRate: number,
  years: number,
): number {
  const monthlyRate = annualRate / 12;
  const n = years * 12;
  if (monthlyRate === 0) return principal / n;
  return principal * (monthlyRate * Math.pow(1 + monthlyRate, n)) /
    (Math.pow(1 + monthlyRate, n) - 1);
}

export function analyzeInvestment(
  data: FinnScrapedData,
  rentEstimate: RentEstimate | null,
  params: AnalysisParams = DEFAULT_PARAMS,
  manualRent?: number,
): FinancialAnalysis {
  const price = data.price || 0;
  const size = data.size || data.sizeInternal || 50;
  const bedrooms = data.bedrooms || data.rooms || 1;
  const city = detectCity(data.address, data.localArea);

  // Determine rent
  let monthlyRent: number;
  if (manualRent && manualRent > 0) {
    monthlyRent = manualRent;
  } else if (rentEstimate) {
    monthlyRent = rentEstimate.mid;
  } else {
    const fallback = estimateRentFallback(size, bedrooms, city);
    monthlyRent = fallback.mid;
  }

  const annualRent = monthlyRent * 12;
  const annualVacancyCost = annualRent * params.vacancyRate;
  const effectiveRent = annualRent - annualVacancyCost;

  // Expenses
  const monthlyFees = data.monthlyFees || 0;
  const annualMunicipalFees = data.municipalFees || 0;
  const annualEstateTax = data.estateTax || 0;
  const annualInsurance = params.insuranceAnnual;
  const annualMaintenance = price * params.maintenanceRate;
  const annualManagement = annualRent * params.managementRate;

  const totalAnnualExpenses =
    (monthlyFees * 12) +
    annualMunicipalFees +
    annualEstateTax +
    annualInsurance +
    annualMaintenance +
    annualManagement;

  // Yields
  const grossYield = price > 0 ? (annualRent / price) * 100 : 0;
  const netOperatingIncome = effectiveRent - totalAnnualExpenses;
  const netYield = price > 0 ? (netOperatingIncome / price) * 100 : 0;

  // Tax (22% flat rate on net rental income in Norway)
  const netRentalIncome = Math.max(0, netOperatingIncome);
  const annualTax = netRentalIncome * 0.22;
  const afterTaxIncome = netRentalIncome - annualTax;

  // Mortgage
  const mortgageAmount = price * params.mortgageLTV;
  const equityRequired = price - mortgageAmount;
  const monthlyMortgage = calculateMonthlyMortgage(
    mortgageAmount,
    params.interestRate,
    params.mortgageYears,
  );
  const annualMortgage = monthlyMortgage * 12;

  // Interest portion for first year (for tax deduction - simplified)
  const firstYearInterest = mortgageAmount * params.interestRate;

  // Cash flow
  const monthlyCashFlow = (effectiveRent / 12) - (totalAnnualExpenses / 12) - monthlyMortgage;
  const annualCashFlow = effectiveRent - totalAnnualExpenses - annualMortgage;

  // After-tax cash flow (interest is deductible, so actual tax is on net income minus interest)
  const taxableIncomeWithMortgage = Math.max(0, netOperatingIncome - firstYearInterest);
  const taxWithMortgage = taxableIncomeWithMortgage * 0.22;
  const monthlyCashFlowAfterTax = (annualCashFlow - taxWithMortgage + annualTax) / 12;
  // Correction: annualCashFlow already doesn't include tax, so:
  const actualMonthlyCashFlowAfterTax = (effectiveRent - totalAnnualExpenses - annualMortgage - taxWithMortgage) / 12;

  // Cash-on-cash return (return on actual money invested)
  const totalInvestment = equityRequired + (data.costs || price * 0.025); // equity + omkostninger
  const cashOnCashReturn = totalInvestment > 0
    ? ((annualCashFlow - taxWithMortgage) / totalInvestment) * 100
    : 0;

  // Price per sqm
  const pricePerSqm = size > 0 ? Math.round(price / size) : 0;

  // Break-even (simplified: years until cumulative cash flow covers equity + costs)
  const annualAppreciation = price * params.appreciationRate;
  const annualBenefit = afterTaxIncome + annualAppreciation;
  const breakEvenYears = annualBenefit > 0
    ? Math.round(totalInvestment / annualBenefit)
    : 99;

  // Risk assessment
  const pros: string[] = [];
  const cons: string[] = [];

  if (grossYield > 6) pros.push(`Sterk bruttoyield på ${grossYield.toFixed(1)}% — godt cashflow-potensial`);
  else if (grossYield > 4) pros.push(`Akseptabel bruttoyield på ${grossYield.toFixed(1)}%`);

  if (netYield > 3) pros.push(`God nettoyield på ${netYield.toFixed(1)}% etter kostnader`);
  else if (netYield > 1.5) pros.push(`Moderat nettoyield på ${netYield.toFixed(1)}%`);

  if (pricePerSqm < 40000) pros.push(`Lav m²-pris (${pricePerSqm.toLocaleString('nb-NO')} kr/m²) — potensial for verdistigning`);
  else if (pricePerSqm < 60000) pros.push(`Konkurransedyktig m²-pris (${pricePerSqm.toLocaleString('nb-NO')} kr/m²)`);

  if (size >= 60) pros.push('Romslig bolig — bred utleiemarked');
  if (bedrooms >= 3) pros.push('Flere soverom — appellerer til familier');
  if (data.ownershipType?.toLowerCase().includes('selveier')) pros.push('Selveier — ingen fellesgjeld, full kontroll');
  if (data.yearBuilt && data.yearBuilt >= 2010) pros.push('Nyere bygg — lavere vedlikeholdsrisiko');
  if (monthlyCashFlow > 0) pros.push(`Positiv cashflow fra dag 1 (${Math.round(monthlyCashFlow).toLocaleString('nb-NO')} kr/mnd)`);
  if (data.facilities?.some(f => f.toLowerCase().includes('balkong') || f.toLowerCase().includes('terrasse'))) {
    pros.push('Balkong/terrasse — øker utleieverdien');
  }

  if (grossYield < 3) cons.push(`Lav bruttoyield (${grossYield.toFixed(1)}%) — primært verdistigningsspill`);
  if (netYield < 1) cons.push(`Svak nettoyield (${netYield.toFixed(1)}%) — marginalene er tynne`);
  if (pricePerSqm > 80000) cons.push(`Høy m²-pris (${pricePerSqm.toLocaleString('nb-NO')} kr/m²) — begrenset oppsidepotensial`);
  if (size < 30) cons.push('Veldig liten bolig — nisjemarket, begrenset etterspørsel');
  if (bedrooms <= 1) cons.push('Kun ett soverom — smalere utleiemarked');
  if (data.yearBuilt && data.yearBuilt < 1970) cons.push(`Eldre bygg (${data.yearBuilt}) — høyere vedlikeholdsrisiko`);
  if (monthlyCashFlow < 0) cons.push(`Negativt cashflow (${Math.round(monthlyCashFlow).toLocaleString('nb-NO')} kr/mnd) — krever tilskudd`);
  if (monthlyFees > monthlyRent * 0.25) cons.push(`Høye felleskostnader (${Math.round(monthlyFees).toLocaleString('nb-NO')} kr/mnd)`);
  if (data.ownershipType?.toLowerCase().includes('borettslag')) cons.push('Borettslag — kan ha utleierestrikasjoner');

  // Risk level
  let riskLevel: 'low' | 'medium' | 'high' = 'medium';
  if (grossYield > 5 && netYield > 2.5 && monthlyCashFlow >= 0) riskLevel = 'low';
  else if (grossYield < 2.5 || netYield < 0 || monthlyCashFlow < -3000) riskLevel = 'high';

  // Recommendation
  let recommendation: string;
  if (riskLevel === 'low' && netYield > 2) {
    recommendation = '✅ Sterk investeringskandidat — god yield og håndterbar risiko. Verifiser leieprisnivå og vurder eventuelle oppgraderinger.';
  } else if (riskLevel === 'medium' && netYield > 1) {
    recommendation = '⚠️ Moderat investering — akseptabel yield, men vurder om du kan forbedre cashflow gjennom oppgraderinger eller bedre leiepris.';
  } else if (riskLevel === 'medium') {
    recommendation = '📊 Marginal investering — kan fungere med verdistigning og skattefordeler, men cashflow er stramt.';
  } else {
    recommendation = '❌ Svak investeringscase — bedre muligheter finnes sannsynligvis. Kun aktuelt om du forventer sterk verdistigning i området.';
  }

  return {
    monthlyRent,
    annualRent,
    effectiveRent,
    monthlyFees,
    annualMunicipalFees,
    annualEstateTax,
    annualInsurance,
    annualMaintenance,
    annualVacancyCost,
    annualManagement,
    totalAnnualExpenses,
    grossYield,
    netYield,
    cashOnCashReturn,
    netRentalIncome,
    annualTax,
    afterTaxIncome,
    mortgageAmount,
    monthlyMortgage,
    annualMortgage,
    equityRequired,
    interestRate: params.interestRate,
    monthlyCashFlow,
    annualCashFlow,
    monthlyCashFlowAfterTax: actualMonthlyCashFlowAfterTax,
    pricePerSqm,
    breakEvenYears,
    totalInvestment,
    riskLevel,
    recommendation,
    pros,
    cons,
  };
}
