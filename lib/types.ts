// Shared TypeScript types for the apartment analyzer

export interface FinnScrapedData {
  // Basic info
  title?: string;
  address?: string;
  localArea?: string;
  finnkode?: string;
  url?: string;

  // Pricing
  price?: number;           // Prisantydning
  totalPrice?: number;      // Totalpris inkl. omkostninger
  costs?: number;           // Omkostninger
  municipalFees?: number;   // Kommunale avgifter per year
  estateTax?: number;       // Eiendomsskatt per year
  taxValue?: number;        // Formuesverdi
  sharedDebt?: number;      // Fellesgjeld (borettslag)
  monthlyFees?: number;     // Felleskostnader/fellesutgifter per month

  // Property details
  propertyType?: string;    // Boligtype
  ownershipType?: string;   // Eieform (Selveier/Borettslag/Aksje)
  size?: number;            // Bruksareal m²
  sizeInternal?: number;    // Internt bruksareal m² (BRA-i)
  sizeExternal?: number;    // Eksternt bruksareal m² (BRA-e)
  primaryArea?: number;     // Primærrom
  rooms?: number;           // Rom
  bedrooms?: number;        // Soverom
  floor?: number;           // Etasje
  yearBuilt?: number;       // Byggeår
  plotArea?: number;        // Tomteareal
  energyRating?: string;    // Energimerking (A-G)

  // Additional
  description?: string;     // Om boligen
  facilities?: string[];    // Fasiliteter
  imageUrls?: string[];     // Gallery image URLs
}

export interface RentalComparable {
  title: string;
  address: string;
  price: number;      // monthly rent
  size?: number;       // m²
  rooms?: number;
  url: string;
  source: 'finn' | 'hybel';
  pricePerSqm?: number;
}

export interface RentEstimate {
  low: number;
  mid: number;
  high: number;
  comparables: RentalComparable[];
  estimatedPricePerSqm: number;
  confidence: 'high' | 'medium' | 'low';
  note?: string;
}

export interface RenovationItem {
  id: string;
  name: string;
  description: string;
  costLow: number;
  costHigh: number;
  valueIncreaseLow: number;
  valueIncreaseHigh: number;
  enabled: boolean;
  level: 'simple' | 'full';
}

export interface RenovationSummary {
  totalCostLow: number;
  totalCostHigh: number;
  totalValueIncreaseLow: number;
  totalValueIncreaseHigh: number;
  roiLow: number;   // percentage
  roiHigh: number;   // percentage
  items: RenovationItem[];
}

export interface FinancialAnalysis {
  // Income
  monthlyRent: number;
  annualRent: number;
  effectiveRent: number;     // after vacancy

  // Expenses
  monthlyFees: number;       // fellesutgifter
  annualMunicipalFees: number;
  annualEstateTax: number;
  annualInsurance: number;
  annualMaintenance: number;
  annualVacancyCost: number;
  annualManagement: number;
  totalAnnualExpenses: number;

  // Yields
  grossYield: number;
  netYield: number;
  cashOnCashReturn: number;

  // Tax
  netRentalIncome: number;
  annualTax: number;         // 22% flat rate
  afterTaxIncome: number;

  // Mortgage
  mortgageAmount: number;
  monthlyMortgage: number;
  annualMortgage: number;
  equityRequired: number;
  interestRate: number;

  // Cash flow
  monthlyCashFlow: number;
  annualCashFlow: number;
  monthlyCashFlowAfterTax: number;

  // Metrics
  pricePerSqm: number;
  breakEvenYears: number;
  totalInvestment: number;   // equity + costs

  // Risk assessment
  riskLevel: 'low' | 'medium' | 'high';
  recommendation: string;
  pros: string[];
  cons: string[];
}

export interface AnalysisParams {
  vacancyRate: number;       // e.g. 0.05 for 5%
  maintenanceRate: number;   // % of property value annually
  insuranceAnnual: number;
  managementRate: number;    // % of rent
  mortgageLTV: number;       // e.g. 0.85 for 85%
  interestRate: number;      // e.g. 0.045 for 4.5%
  mortgageYears: number;
  appreciationRate: number;  // annual e.g. 0.03
}

export const DEFAULT_PARAMS: AnalysisParams = {
  vacancyRate: 0.05,
  maintenanceRate: 0.005,
  insuranceAnnual: 3500,
  managementRate: 0,         // 0 if self-managed
  mortgageLTV: 0.85,
  interestRate: 0.045,
  mortgageYears: 25,
  appreciationRate: 0.03,
};
