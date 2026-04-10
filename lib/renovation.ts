import { RenovationItem, RenovationSummary } from './types';

// Norwegian market renovation costs (2024/2025 estimates in NOK)
// Based on typical prices from Norwegian contractors and byggmax.no type estimates

export function getDefaultRenovationItems(sizeM2: number): RenovationItem[] {
  return [
    {
      id: 'kitchen-simple',
      name: 'Kjøkken — enkel oppfriskning',
      description: 'Nye fronter, benkeplate, maling. Beholde eksisterende rør og oppsett.',
      costLow: 40000,
      costHigh: 80000,
      valueIncreaseLow: 50000,
      valueIncreaseHigh: 120000,
      enabled: false,
      level: 'simple',
    },
    {
      id: 'kitchen-full',
      name: 'Kjøkken — totalrenovering',
      description: 'Helt nytt kjøkken med hvitevarer, nytt rør og elektro.',
      costLow: 150000,
      costHigh: 350000,
      valueIncreaseLow: 150000,
      valueIncreaseHigh: 400000,
      enabled: false,
      level: 'full',
    },
    {
      id: 'bathroom-simple',
      name: 'Bad — enkel oppfriskning',
      description: 'Nye overflater, maling, ny dusj/armatur. Beholde membran.',
      costLow: 30000,
      costHigh: 70000,
      valueIncreaseLow: 40000,
      valueIncreaseHigh: 100000,
      enabled: false,
      level: 'simple',
    },
    {
      id: 'bathroom-full',
      name: 'Bad — totalrenovering',
      description: 'Rives til stubb, ny membran, fliser, sanitær, varmekabler.',
      costLow: 200000,
      costHigh: 450000,
      valueIncreaseLow: 200000,
      valueIncreaseHigh: 500000,
      enabled: false,
      level: 'full',
    },
    {
      id: 'flooring',
      name: 'Gulv — nytt',
      description: `Nytt gulv i hele boligen (~${sizeM2} m²). Parkett, laminat eller vinyl.`,
      costLow: Math.round(sizeM2 * 400),
      costHigh: Math.round(sizeM2 * 1200),
      valueIncreaseLow: Math.round(sizeM2 * 300),
      valueIncreaseHigh: Math.round(sizeM2 * 800),
      enabled: false,
      level: 'simple',
    },
    {
      id: 'painting',
      name: 'Maling — komplett',
      description: `Maling av alle vegger og tak (~${sizeM2} m²).`,
      costLow: Math.round(sizeM2 * 150),
      costHigh: Math.round(sizeM2 * 400),
      valueIncreaseLow: Math.round(sizeM2 * 200),
      valueIncreaseHigh: Math.round(sizeM2 * 500),
      enabled: false,
      level: 'simple',
    },
    {
      id: 'windows',
      name: 'Vinduer — utskifting',
      description: 'Nye energieffektive vinduer. Typisk 5–10 vinduer.',
      costLow: 80000,
      costHigh: 200000,
      valueIncreaseLow: 60000,
      valueIncreaseHigh: 150000,
      enabled: false,
      level: 'full',
    },
    {
      id: 'general',
      name: 'Generell modernisering',
      description: 'Ny belysning, listverk, dører, garderobe, småutbedringer.',
      costLow: 20000,
      costHigh: 80000,
      valueIncreaseLow: 30000,
      valueIncreaseHigh: 100000,
      enabled: false,
      level: 'simple',
    },
  ];
}

export function calculateRenovationSummary(items: RenovationItem[]): RenovationSummary {
  const enabledItems = items.filter(i => i.enabled);

  const totalCostLow = enabledItems.reduce((sum, i) => sum + i.costLow, 0);
  const totalCostHigh = enabledItems.reduce((sum, i) => sum + i.costHigh, 0);
  const totalValueIncreaseLow = enabledItems.reduce((sum, i) => sum + i.valueIncreaseLow, 0);
  const totalValueIncreaseHigh = enabledItems.reduce((sum, i) => sum + i.valueIncreaseHigh, 0);

  const avgCost = (totalCostLow + totalCostHigh) / 2;
  const avgValue = (totalValueIncreaseLow + totalValueIncreaseHigh) / 2;

  return {
    totalCostLow,
    totalCostHigh,
    totalValueIncreaseLow,
    totalValueIncreaseHigh,
    roiLow: avgCost > 0 ? ((totalValueIncreaseLow - totalCostHigh) / totalCostHigh) * 100 : 0,
    roiHigh: avgCost > 0 ? ((totalValueIncreaseHigh - totalCostLow) / totalCostLow) * 100 : 0,
    items,
  };
}
