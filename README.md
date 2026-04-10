# Apartment Investment Analyzer

A Next.js web app to analyze Finn.no apartment listings for rental yield and investment potential.

## Features

- **Yield Calculation**: Automatically calculates gross and net rental yields
- **Smart Rent Estimation**: Uses municipal market data to estimate realistic monthly rent
- **Investment Analysis**: Generates pros/cons based on key investment metrics
- **Risk Assessment**: Classifies investments as low, medium, or high risk
- **Break-Even Analysis**: Estimates years to break even considering appreciation

## How It Works

1. Enter apartment details (price, size, rooms, location)
2. Optionally provide expected monthly expenses and rent
3. Click "Analyze Investment"
4. Get detailed yield metrics, pros/cons, and investment recommendation

## Rent Estimation

Default market rates (monthly rent per m²):
- **Oslo**: 0.15 NOK/m²
- **Bergen**: 0.12 NOK/m²
- **Trondheim**: 0.10 NOK/m²
- **Stavanger**: 0.11 NOK/m²
- **Drammen**: 0.095 NOK/m²
- **Other**: 0.09 NOK/m² (conservative)

These are estimates and should be validated against actual market data.

## Installation

```bash
npm install
```

## Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view it in the browser.

## Build

```bash
npm run build
npm start
```

## Metrics Explained

- **Gross Yield**: Annual rent / Purchase price (ignores expenses)
- **Net Yield**: (Annual rent - Annual expenses) / Purchase price
- **Price per m²**: Total price divided by apartment size
- **Break-Even Years**: Estimated time to recover investment through rental income + appreciation

## Typical Yield Benchmarks

- **> 6%**: Strong cash flow investment
- **4-6%**: Good investment with decent yields
- **2-4%**: Moderate investment, focus on appreciation
- **< 2%**: Weak cash flow, primarily appreciation-based

## Disclaimer

This tool provides estimates based on market assumptions. Actual returns depend on many factors including:
- Actual rental rates in your specific area/building
- Vacancy rates
- Maintenance costs and building condition
- Property tax and insurance
- Market appreciation/depreciation
- Interest rates and financing costs

Always conduct thorough due diligence and consult with local real estate professionals before investing.

## License

MIT
