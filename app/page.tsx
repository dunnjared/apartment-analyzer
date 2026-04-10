'use client';

import { useState, useCallback } from 'react';
import {
  FinnScrapedData,
  RentEstimate,
  FinancialAnalysis,
  AnalysisParams,
  DEFAULT_PARAMS,
  RenovationItem,
} from '@/lib/types';
import { analyzeInvestment } from '@/lib/analyzer';
import { getDefaultRenovationItems, calculateRenovationSummary } from '@/lib/renovation';

type AppState = 'idle' | 'scraping' | 'scraped' | 'analyzing' | 'done';

function formatNOK(n: number): string {
  return Math.round(n).toLocaleString('nb-NO');
}

function formatPercent(n: number): string {
  return n.toFixed(1);
}

export default function Home() {
  const [finnUrl, setFinnUrl] = useState('');
  const [appState, setAppState] = useState<AppState>('idle');
  const [error, setError] = useState('');

  // Data
  const [scraped, setScraped] = useState<FinnScrapedData | null>(null);
  const [rentEstimate, setRentEstimate] = useState<RentEstimate | null>(null);
  const [analysis, setAnalysis] = useState<FinancialAnalysis | null>(null);
  const [renovationItems, setRenovationItems] = useState<RenovationItem[]>([]);

  // User overrides
  const [manualRent, setManualRent] = useState<number>(0);
  const [params, setParams] = useState<AnalysisParams>(DEFAULT_PARAMS);

  const handleScrape = useCallback(async () => {
    if (!finnUrl.trim()) {
      setError('Lim inn en Finn.no URL');
      return;
    }
    if (!finnUrl.includes('finn.no')) {
      setError('URL-en må være fra finn.no');
      return;
    }

    setAppState('scraping');
    setError('');
    setScraped(null);
    setRentEstimate(null);
    setAnalysis(null);

    try {
      // Step 1: Scrape listing
      const scrapeRes = await fetch('/api/scrape-finn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: finnUrl }),
      });
      const scrapeData = await scrapeRes.json();

      if (!scrapeRes.ok) {
        setError(scrapeData.error || 'Kunne ikke hente annonse');
        setAppState('idle');
        return;
      }

      setScraped(scrapeData);
      setRenovationItems(getDefaultRenovationItems(scrapeData.size || scrapeData.sizeInternal || 50));
      setAppState('scraped');

      // Step 2: Estimate rent (parallel, non-blocking)
      try {
        const rentRes = await fetch('/api/estimate-rent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            address: scrapeData.address,
            localArea: scrapeData.localArea,
            size: scrapeData.size || scrapeData.sizeInternal,
            rooms: scrapeData.rooms,
            bedrooms: scrapeData.bedrooms,
          }),
        });
        if (rentRes.ok) {
          const rentData = await rentRes.json();
          setRentEstimate(rentData);
        }
      } catch {
        // Rent estimate failed, will use fallback
      }

      // Step 3: Run analysis
      setAppState('analyzing');
      const analysisResult = analyzeInvestment(scrapeData, null, params);
      setAnalysis(analysisResult);
      setAppState('done');
    } catch (err) {
      console.error(err);
      setError('Noe gikk galt. Sjekk URL-en og prøv igjen.');
      setAppState('idle');
    }
  }, [finnUrl, params]);

  const rerunAnalysis = useCallback(() => {
    if (!scraped) return;
    const result = analyzeInvestment(scraped, rentEstimate, params, manualRent || undefined);
    setAnalysis(result);
  }, [scraped, rentEstimate, params, manualRent]);

  const handleReset = () => {
    setFinnUrl('');
    setAppState('idle');
    setError('');
    setScraped(null);
    setRentEstimate(null);
    setAnalysis(null);
    setRenovationItems([]);
    setManualRent(0);
    setParams(DEFAULT_PARAMS);
  };

  const toggleRenovation = (id: string) => {
    setRenovationItems(prev => prev.map(item =>
      item.id === id ? { ...item, enabled: !item.enabled } : item,
    ));
  };

  const renovationSummary = calculateRenovationSummary(renovationItems);

  return (
    <div className="container">
      {/* HEADER */}
      <div className="header">
        <h1>🏢 Boliginvestering Analyzer</h1>
        <p>Lim inn en Finn.no-lenke og få en komplett investeringsanalyse for utleie</p>
      </div>

      {/* URL INPUT */}
      <div className="card">
        <div className="finn-scraper">
          <h2>🔗 Finn.no Annonse</h2>
          <div className="scraper-group">
            <input
              type="url"
              placeholder="https://www.finn.no/realestate/homes/ad.html?finnkode=..."
              value={finnUrl}
              onChange={e => setFinnUrl(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleScrape()}
              disabled={appState === 'scraping' || appState === 'analyzing'}
            />
            <button
              className="btn-primary"
              onClick={handleScrape}
              disabled={appState === 'scraping' || appState === 'analyzing' || !finnUrl.trim()}
            >
              {appState === 'scraping' ? (
                <><span className="spinner" /> Henter data...</>
              ) : appState === 'analyzing' ? (
                <><span className="spinner" /> Analyserer...</>
              ) : (
                '🔍 Analyser'
              )}
            </button>
          </div>
          {error && <div className="error-message">{error}</div>}
          {appState === 'idle' && (
            <div className="hint">Eksempel: https://www.finn.no/realestate/homes/ad.html?finnkode=458010258</div>
          )}
        </div>
      </div>

      {/* SCRAPED DATA */}
      {scraped && (
        <div className="card" id="listing-data">
          <div className="card-header">
            <h2>📋 Annonsedata</h2>
            <button className="btn-text" onClick={handleReset}>Ny analyse</button>
          </div>

          {/* Image + Title */}
          {(scraped.title || scraped.imageUrls?.length) && (
            <div className="listing-hero">
              {scraped.imageUrls && scraped.imageUrls.length > 0 && (
                <div className="listing-images">
                  <img src={scraped.imageUrls[0]} alt={scraped.title || 'Bolig'} className="listing-main-image" />
                  {scraped.imageUrls.length > 1 && (
                    <div className="listing-thumbnails">
                      {scraped.imageUrls.slice(1, 4).map((url, i) => (
                        <img key={i} src={url} alt={`Bilde ${i + 2}`} className="listing-thumb" />
                      ))}
                    </div>
                  )}
                </div>
              )}
              <div className="listing-title-block">
                {scraped.localArea && <span className="area-badge">{scraped.localArea}</span>}
                <h3>{scraped.title}</h3>
                {scraped.address && <p className="address">📍 {scraped.address}</p>}
                {scraped.finnkode && (
                  <a
                    href={scraped.url || `https://www.finn.no/realestate/homes/ad.html?finnkode=${scraped.finnkode}`}
                    target="_blank"
                    rel="noopener"
                    className="finn-link"
                  >
                    Se på Finn.no →
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Key data grid */}
          <div className="data-grid">
            {scraped.price && (
              <div className="data-item highlight">
                <span className="data-label">Prisantydning</span>
                <span className="data-value">{formatNOK(scraped.price)} kr</span>
              </div>
            )}
            {scraped.totalPrice && (
              <div className="data-item">
                <span className="data-label">Totalpris</span>
                <span className="data-value">{formatNOK(scraped.totalPrice)} kr</span>
              </div>
            )}
            {scraped.size && (
              <div className="data-item">
                <span className="data-label">Bruksareal</span>
                <span className="data-value">{scraped.size} m²</span>
              </div>
            )}
            {scraped.sizeInternal && (
              <div className="data-item">
                <span className="data-label">Internt BRA</span>
                <span className="data-value">{scraped.sizeInternal} m²</span>
              </div>
            )}
            {scraped.propertyType && (
              <div className="data-item">
                <span className="data-label">Boligtype</span>
                <span className="data-value">{scraped.propertyType}</span>
              </div>
            )}
            {scraped.ownershipType && (
              <div className="data-item">
                <span className="data-label">Eieform</span>
                <span className="data-value">{scraped.ownershipType}</span>
              </div>
            )}
            {scraped.bedrooms !== undefined && (
              <div className="data-item">
                <span className="data-label">Soverom</span>
                <span className="data-value">{scraped.bedrooms}</span>
              </div>
            )}
            {scraped.rooms !== undefined && (
              <div className="data-item">
                <span className="data-label">Rom</span>
                <span className="data-value">{scraped.rooms}</span>
              </div>
            )}
            {scraped.floor !== undefined && (
              <div className="data-item">
                <span className="data-label">Etasje</span>
                <span className="data-value">{scraped.floor}</span>
              </div>
            )}
            {scraped.yearBuilt && (
              <div className="data-item">
                <span className="data-label">Byggeår</span>
                <span className="data-value">{scraped.yearBuilt}</span>
              </div>
            )}
            {scraped.energyRating && (
              <div className="data-item">
                <span className="data-label">Energimerking</span>
                <span className={`energy-badge energy-${scraped.energyRating.toLowerCase()}`}>
                  {scraped.energyRating}
                </span>
              </div>
            )}
            {scraped.municipalFees !== undefined && (
              <div className="data-item">
                <span className="data-label">Kommunale avg.</span>
                <span className="data-value">{formatNOK(scraped.municipalFees)} kr/år</span>
              </div>
            )}
            {scraped.estateTax !== undefined && (
              <div className="data-item">
                <span className="data-label">Eiendomsskatt</span>
                <span className="data-value">{formatNOK(scraped.estateTax)} kr/år</span>
              </div>
            )}
            {scraped.monthlyFees !== undefined && scraped.monthlyFees > 0 && (
              <div className="data-item">
                <span className="data-label">Felleskostnader</span>
                <span className="data-value">{formatNOK(scraped.monthlyFees)} kr/mnd</span>
              </div>
            )}
            {scraped.plotArea !== undefined && (
              <div className="data-item">
                <span className="data-label">Tomteareal</span>
                <span className="data-value">{scraped.plotArea} m²</span>
              </div>
            )}
          </div>

          {/* Facilities */}
          {scraped.facilities && scraped.facilities.length > 0 && (
            <div className="facilities">
              <span className="data-label">Fasiliteter:</span>
              <div className="facility-tags">
                {scraped.facilities.map((f, i) => (
                  <span key={i} className="facility-tag">{f}</span>
                ))}
              </div>
            </div>
          )}

          {/* Description excerpt */}
          {scraped.description && (
            <details className="description-block">
              <summary>📝 Om boligen</summary>
              <p>{scraped.description.substring(0, 800)}{scraped.description.length > 800 ? '...' : ''}</p>
            </details>
          )}
        </div>
      )}

      {/* RENT ESTIMATE */}
      {(rentEstimate || (analysis && scraped)) && (
        <div className="card" id="rent-estimate">
          <h2>🏠 Leieprisestimat</h2>

          {rentEstimate && (
            <>
              <div className="rent-range">
                <div className="rent-value low">
                  <span className="rent-label">Lavt</span>
                  <span className="rent-amount">{formatNOK(rentEstimate.low)} kr</span>
                </div>
                <div className="rent-value mid">
                  <span className="rent-label">Middels</span>
                  <span className="rent-amount">{formatNOK(rentEstimate.mid)} kr</span>
                </div>
                <div className="rent-value high">
                  <span className="rent-label">Høyt</span>
                  <span className="rent-amount">{formatNOK(rentEstimate.high)} kr</span>
                </div>
              </div>

              <div className="confidence-bar">
                <span className={`confidence-badge ${rentEstimate.confidence}`}>
                  Konfidens: {rentEstimate.confidence === 'high' ? 'Høy' : rentEstimate.confidence === 'medium' ? 'Middels' : 'Lav'}
                </span>
                {rentEstimate.note && <span className="confidence-note">{rentEstimate.note}</span>}
              </div>

              {/* Comparables */}
              {rentEstimate.comparables.length > 0 && (
                <details className="comparables-section">
                  <summary>📊 {rentEstimate.comparables.length} sammenlignbare annonser</summary>
                  <div className="comparables-list">
                    {rentEstimate.comparables.map((comp, i) => (
                      <div key={i} className="comparable-item">
                        <span className="comp-title">{comp.title}</span>
                        <span className="comp-price">{formatNOK(comp.price)} kr/mnd</span>
                        {comp.size && <span className="comp-size">{comp.size} m²</span>}
                        <span className="comp-source">{comp.source}</span>
                        {comp.url && (
                          <a href={comp.url} target="_blank" rel="noopener" className="comp-link">→</a>
                        )}
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </>
          )}

          {/* Manual rent override */}
          <div className="manual-rent">
            <label htmlFor="manualRent">Overstyr leiepris (kr/mnd):</label>
            <div className="manual-rent-input">
              <input
                type="number"
                id="manualRent"
                value={manualRent || ''}
                onChange={e => setManualRent(parseInt(e.target.value) || 0)}
                placeholder={analysis ? String(analysis.monthlyRent) : 'Auto'}
              />
              <button className="btn-secondary" onClick={rerunAnalysis}>
                Oppdater analyse
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FINANCIAL ANALYSIS */}
      {analysis && (
        <div className="card" id="financial-analysis">
          <h2>💰 Finansiell Analyse</h2>

          {/* Risk & Recommendation */}
          <div className="risk-row">
            <span className={`risk-badge ${analysis.riskLevel}`}>
              Risiko: {analysis.riskLevel === 'low' ? 'LAV' : analysis.riskLevel === 'medium' ? 'MODERAT' : 'HØY'}
            </span>
          </div>
          <div className={`recommendation ${analysis.riskLevel}`}>
            {analysis.recommendation}
          </div>

          {/* Key Metrics */}
          <div className="metrics-grid">
            <div className={`metric ${analysis.grossYield > 5 ? 'positive' : analysis.grossYield < 3 ? 'negative' : ''}`}>
              <span className="metric-label">Bruttoyield</span>
              <span className="metric-value">{formatPercent(analysis.grossYield)}%</span>
            </div>
            <div className={`metric ${analysis.netYield > 2 ? 'positive' : analysis.netYield < 1 ? 'negative' : ''}`}>
              <span className="metric-label">Nettoyield</span>
              <span className="metric-value">{formatPercent(analysis.netYield)}%</span>
            </div>
            <div className={`metric ${analysis.cashOnCashReturn > 5 ? 'positive' : analysis.cashOnCashReturn < 0 ? 'negative' : ''}`}>
              <span className="metric-label">Cash-on-Cash</span>
              <span className="metric-value">{formatPercent(analysis.cashOnCashReturn)}%</span>
            </div>
            <div className={`metric ${analysis.monthlyCashFlow >= 0 ? 'positive' : 'negative'}`}>
              <span className="metric-label">Cashflow/mnd</span>
              <span className="metric-value">{formatNOK(analysis.monthlyCashFlow)} kr</span>
            </div>
            <div className="metric">
              <span className="metric-label">Leie/mnd</span>
              <span className="metric-value">{formatNOK(analysis.monthlyRent)} kr</span>
            </div>
            <div className="metric">
              <span className="metric-label">Pris/m²</span>
              <span className="metric-value">{formatNOK(analysis.pricePerSqm)} kr</span>
            </div>
          </div>

          {/* Income & Expenses Breakdown */}
          <div className="breakdown-grid">
            <div className="breakdown-section income">
              <h3>📈 Inntekter</h3>
              <div className="breakdown-row">
                <span>Månedlig leie</span>
                <span>{formatNOK(analysis.monthlyRent)} kr</span>
              </div>
              <div className="breakdown-row">
                <span>Årlig leie (brutto)</span>
                <span>{formatNOK(analysis.annualRent)} kr</span>
              </div>
              <div className="breakdown-row subtle">
                <span>Vakanse ({(params.vacancyRate * 100).toFixed(0)}%)</span>
                <span className="negative-text">-{formatNOK(analysis.annualVacancyCost)} kr</span>
              </div>
              <div className="breakdown-row total">
                <span>Effektiv leie</span>
                <span>{formatNOK(analysis.effectiveRent)} kr</span>
              </div>
            </div>

            <div className="breakdown-section expenses">
              <h3>📉 Kostnader (årlig)</h3>
              {analysis.monthlyFees > 0 && (
                <div className="breakdown-row">
                  <span>Felleskostnader</span>
                  <span>{formatNOK(analysis.monthlyFees * 12)} kr</span>
                </div>
              )}
              {analysis.annualMunicipalFees > 0 && (
                <div className="breakdown-row">
                  <span>Kommunale avg.</span>
                  <span>{formatNOK(analysis.annualMunicipalFees)} kr</span>
                </div>
              )}
              {analysis.annualEstateTax > 0 && (
                <div className="breakdown-row">
                  <span>Eiendomsskatt</span>
                  <span>{formatNOK(analysis.annualEstateTax)} kr</span>
                </div>
              )}
              <div className="breakdown-row">
                <span>Forsikring</span>
                <span>{formatNOK(analysis.annualInsurance)} kr</span>
              </div>
              <div className="breakdown-row">
                <span>Vedlikehold</span>
                <span>{formatNOK(analysis.annualMaintenance)} kr</span>
              </div>
              <div className="breakdown-row total">
                <span>Totalt</span>
                <span>{formatNOK(analysis.totalAnnualExpenses)} kr</span>
              </div>
            </div>
          </div>

          {/* Mortgage Section */}
          <div className="mortgage-section">
            <h3>🏦 Lånekalkulator</h3>
            <div className="mortgage-params">
              <div className="param-group">
                <label>Belåningsgrad (%)</label>
                <input
                  type="number"
                  value={Math.round(params.mortgageLTV * 100)}
                  onChange={e => {
                    const newParams = { ...params, mortgageLTV: (parseInt(e.target.value) || 85) / 100 };
                    setParams(newParams);
                  }}
                  min={0}
                  max={95}
                />
              </div>
              <div className="param-group">
                <label>Rente (%)</label>
                <input
                  type="number"
                  step="0.1"
                  value={(params.interestRate * 100).toFixed(1)}
                  onChange={e => {
                    const newParams = { ...params, interestRate: (parseFloat(e.target.value) || 4.5) / 100 };
                    setParams(newParams);
                  }}
                />
              </div>
              <div className="param-group">
                <label>Nedbetalingstid (år)</label>
                <input
                  type="number"
                  value={params.mortgageYears}
                  onChange={e => {
                    const newParams = { ...params, mortgageYears: parseInt(e.target.value) || 25 };
                    setParams(newParams);
                  }}
                  min={5}
                  max={30}
                />
              </div>
              <button className="btn-secondary" onClick={rerunAnalysis}>
                Oppdater
              </button>
            </div>

            <div className="mortgage-results">
              <div className="data-item">
                <span className="data-label">Lånebeløp</span>
                <span className="data-value">{formatNOK(analysis.mortgageAmount)} kr</span>
              </div>
              <div className="data-item">
                <span className="data-label">Egenkapital</span>
                <span className="data-value">{formatNOK(analysis.equityRequired)} kr</span>
              </div>
              <div className="data-item">
                <span className="data-label">Månedlig lånekostnad</span>
                <span className="data-value">{formatNOK(analysis.monthlyMortgage)} kr</span>
              </div>
              <div className="data-item highlight">
                <span className="data-label">Cashflow etter lån</span>
                <span className={`data-value ${analysis.monthlyCashFlow >= 0 ? 'positive-text' : 'negative-text'}`}>
                  {formatNOK(analysis.monthlyCashFlow)} kr/mnd
                </span>
              </div>
            </div>
          </div>

          {/* Tax */}
          <div className="tax-section">
            <h3>🧾 Skatt (22% flat rate)</h3>
            <div className="data-grid compact">
              <div className="data-item">
                <span className="data-label">Netto leieinntekt</span>
                <span className="data-value">{formatNOK(analysis.netRentalIncome)} kr/år</span>
              </div>
              <div className="data-item">
                <span className="data-label">Skatt (22%)</span>
                <span className="data-value">{formatNOK(analysis.annualTax)} kr/år</span>
              </div>
              <div className="data-item">
                <span className="data-label">Etter skatt</span>
                <span className="data-value">{formatNOK(analysis.afterTaxIncome)} kr/år</span>
              </div>
              <div className="data-item">
                <span className="data-label">Break-even</span>
                <span className="data-value">{analysis.breakEvenYears} år</span>
              </div>
            </div>
          </div>

          {/* Pros & Cons */}
          <div className="pros-cons">
            <div className="pros-section">
              <h3>✅ Fordeler</h3>
              <ul>
                {analysis.pros.length > 0
                  ? analysis.pros.map((p, i) => <li key={i}>{p}</li>)
                  : <li className="muted">Ingen vesentlige fordeler identifisert</li>
                }
              </ul>
            </div>
            <div className="cons-section">
              <h3>⚠️ Ulemper</h3>
              <ul>
                {analysis.cons.length > 0
                  ? analysis.cons.map((c, i) => <li key={i}>{c}</li>)
                  : <li className="muted">Ingen vesentlige ulemper identifisert</li>
                }
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* RENOVATION PLANNER */}
      {scraped && renovationItems.length > 0 && (
        <div className="card" id="renovation">
          <h2>🔨 Oppgraderingsplanlegger</h2>
          <p className="section-desc">Velg aktuelle oppgraderinger for å se estimert kostnad og verdiøkning.</p>

          <div className="renovation-list">
            {renovationItems.map(item => (
              <div key={item.id} className={`renovation-item ${item.enabled ? 'enabled' : ''}`}>
                <label className="renovation-toggle">
                  <input
                    type="checkbox"
                    checked={item.enabled}
                    onChange={() => toggleRenovation(item.id)}
                  />
                  <div className="renovation-info">
                    <span className="renovation-name">{item.name}</span>
                    <span className="renovation-desc">{item.description}</span>
                  </div>
                </label>
                <div className="renovation-numbers">
                  <span className="reno-cost">
                    Kostnad: {formatNOK(item.costLow)}–{formatNOK(item.costHigh)} kr
                  </span>
                  <span className="reno-value">
                    Verdiøkning: {formatNOK(item.valueIncreaseLow)}–{formatNOK(item.valueIncreaseHigh)} kr
                  </span>
                </div>
              </div>
            ))}
          </div>

          {renovationItems.some(i => i.enabled) && (
            <div className="renovation-summary">
              <h3>Oppsummering</h3>
              <div className="data-grid compact">
                <div className="data-item">
                  <span className="data-label">Total kostnad</span>
                  <span className="data-value">
                    {formatNOK(renovationSummary.totalCostLow)}–{formatNOK(renovationSummary.totalCostHigh)} kr
                  </span>
                </div>
                <div className="data-item">
                  <span className="data-label">Total verdiøkning</span>
                  <span className="data-value">
                    {formatNOK(renovationSummary.totalValueIncreaseLow)}–{formatNOK(renovationSummary.totalValueIncreaseHigh)} kr
                  </span>
                </div>
                <div className={`data-item ${renovationSummary.roiHigh > 0 ? 'positive' : 'negative'}`}>
                  <span className="data-label">ROI (avkastning)</span>
                  <span className="data-value">
                    {formatPercent(renovationSummary.roiLow)}% – {formatPercent(renovationSummary.roiHigh)}%
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* EMPTY STATE */}
      {appState === 'idle' && !scraped && (
        <div className="empty-state">
          <div className="empty-icon">🏠</div>
          <h3>Klar til å analysere</h3>
          <p>Lim inn en Finn.no-lenke ovenfor for å starte investeringsanalysen.</p>
          <div className="features-grid">
            <div className="feature">
              <span className="feature-icon">📊</span>
              <span>Automatisk scraping av annonsedata</span>
            </div>
            <div className="feature">
              <span className="feature-icon">💰</span>
              <span>Leieprisestimat basert på markedet</span>
            </div>
            <div className="feature">
              <span className="feature-icon">🏦</span>
              <span>Lånekalkulator med cashflow</span>
            </div>
            <div className="feature">
              <span className="feature-icon">🔨</span>
              <span>Oppgraderingsplanlegger med ROI</span>
            </div>
            <div className="feature">
              <span className="feature-icon">🧾</span>
              <span>Norske skatteregler (22%)</span>
            </div>
            <div className="feature">
              <span className="feature-icon">📈</span>
              <span>Brutto- og nettoyield</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
