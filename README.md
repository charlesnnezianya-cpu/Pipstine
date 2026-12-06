# Pipstine — Precision in Every Position

**Multi-Asset Position Sizing & Risk Analysis Engine**  
*Controlled Educational Release: `v1.0.0-edu.1` · Release Identifier: `PIPSTINE-20261206-EDU.1`*

---

## 1. Project Overview

**Pipstine** is a high-precision, multi-asset position-sizing and financial risk calculation engine developed for independent evaluation and testing by professional traders, risk analysts, and financial software engineers.

Unlike generic web calculators that assume uniform $10/pip values across all instruments or silently round lots upward, Pipstine uses exact arbitrary-precision arithmetic (`Decimal.js`), honest venue specification profiles, transparent currency conversion routing, and strict risk-budget ceilings (`actualMonetaryRisk <= plannedMonetaryRisk`).

---

## 2. Mathematical Foundation & Calculation Formulas

All calculations execute through a single authoritative calculation path (`src/engine/positionEngine.ts`).

### A. Distance Calculation
For pip-denominated instruments (Forex):
$$\text{Pip Distance} = \frac{|\text{Entry Price} - \text{Stop Loss Price}|}{\text{Pip Size}}$$

For tick- or point-denominated instruments (Metals, Indices, Energy, Commodities):
$$\text{Tick Distance} = \frac{|\text{Entry Price} - \text{Stop Loss Price}|}{\text{Tick Size}}$$

### B. Risk per Unit / Lot (in Profit Currency)
$$\text{Risk per Lot}_{\text{profit}} = \text{Tick Distance} \times \text{Tick Value per Lot}$$

### C. Account Currency Conversion Factor
When Account Currency differs from Profit Currency:
1. **Direct Pair Available**: $\text{Factor} = \text{Rate}(\text{Profit} \to \text{Account})$
2. **Inverse Pair Available**: $\text{Factor} = \frac{1}{\text{Rate}(\text{Account} \to \text{Profit})}$
3. **Derived from Entry (Base = Account)**: $\text{Factor} = \frac{1}{\text{Entry Price}}$
4. **Two-Leg Cross Path**: $\text{Factor} = \text{Rate}(\text{Profit} \to \text{Bridge}) \times \text{Rate}(\text{Bridge} \to \text{Account})$

$$\text{Risk per Lot}_{\text{account}} = \text{Risk per Lot}_{\text{profit}} \times \text{Conversion Factor}$$

### D. Trading Cost Adjustments (Optional)
When additive costs are enabled:
$$\text{Effective Risk per Lot} = \text{Risk per Lot}_{\text{account}} + \text{Spread Cost} + \text{Commission Cost} + \text{Slippage Cost}$$

### E. Position Sizing & Floor Rounding
$$\text{Raw Position Size} = \frac{\text{Planned Risk Budget}}{\text{Effective Risk per Lot}}$$
$$\text{Recommended Lots} = \left\lfloor \frac{\text{Raw Position Size}}{\text{Volume Step}} \right\rfloor \times \text{Volume Step}$$

### F. Post-Rounding Actual Risk & Invariant Check
$$\text{Actual Monetary Risk} = \text{Recommended Lots} \times \text{Effective Risk per Lot}$$
$$\text{Invariant Enforced}: \quad \text{Actual Monetary Risk} \le \text{Planned Risk Budget}$$

---

## 3. Supported Instruments & Specification Library

Pipstine includes **32 instruments** spanning **93 venue-specific specification profiles**:

### A. Forex (19 Pairs · 57 Profiles)
Each pair supports **Standard (100,000)**, **Mini (10,000)**, and **Micro (1,000)** contract profiles:
- **Majors (7)**: EUR/USD, GBP/USD, USD/JPY, USD/CHF, AUD/USD, NZD/USD, USD/CAD.
- **Crosses (12)**: EUR/GBP, EUR/JPY, GBP/JPY, EUR/AUD, GBP/AUD, AUD/JPY, CAD/JPY, CHF/JPY, NZD/JPY, EUR/CAD, EUR/CHF, GBP/CHF.

### B. Precious Metals (3 Instruments · 9 Profiles)
- **XAU/USD (Gold)**: Retail CFD (100 oz · $1/tick), CME Micro Gold MGC (10 oz · $1/tick), Retail Micro (10 oz), Retail Unit (1 oz).
- **XAG/USD (Silver)**: Retail CFD (5,000 oz · $5/tick), COMEX Silver SI (5,000 oz · $25/tick), Retail Mini (1,000 oz · $1/tick).
- **XPT/USD (Platinum)**: NYMEX Platinum PL (50 oz · $5/tick), Retail CFD (100 oz · $1/tick).

### C. Equity Indices (5 Instruments · 13 Profiles)
- **US30 (Dow Jones)**: Cash CFD ($1/pt), CBOT E-mini YM ($5/pt), CBOT Micro MYM ($0.50/pt).
- **US500 (S&P 500)**: Cash CFD ($1/pt), CME E-mini ES ($50/pt), CME Micro MES ($5/pt).
- **NAS100 (Nasdaq 100)**: Cash CFD ($1/pt), CME E-mini NQ ($20/pt), CME Micro MNQ ($2/pt).
- **GER40 (DAX 40, EUR)**: Cash CFD (€1/pt), Eurex FDAX (€25/pt), Eurex Mini-DAX FDXM (€5/pt).
- **UK100 (FTSE 100, GBP)**: Cash CFD (£1/pt), ICE Futures Europe Z (£10/pt).

### D. Energy & Commodities (5 Instruments · 14 Profiles)
- **WTI Crude Oil**: Retail CFD (1,000 bbl), NYMEX CL (1,000 bbl), Mini CFD (100 bbl), NYMEX Micro MCL (100 bbl).
- **Brent Crude Oil**: Retail CFD (1,000 bbl), ICE Brent Futures B (1,000 bbl), Mini CFD (100 bbl).
- **NATGAS (Natural Gas)**: Retail CFD (10,000 MMBtu), NYMEX NG (10,000 MMBtu), Mini CFD (1,000 MMBtu).
- **COPPER**: Retail CFD (25,000 lbs), COMEX HG (25,000 lbs).
- **COFFEE**: Venue-specific manual specification required (contract size, tick size, volume step, profit currency).

---

## 4. Honest Data Provenance & Verification Policy

1. **Separation of Mathematical and Specification Verification**:
   - Passing mathematical tests does *not* prove that an external broker uses that contract size.
   - All built-in profiles are marked `provider_published_unverified` with published source citations.
   - The status `verified_against_published_specification` is reserved exclusively for specifications independently confirmed against verified broker account terms.
2. **No Fake Defaults**:
   - Instruments lacking authoritative baseline parameters (e.g. `COFFEE`) cannot calculate until the tester enters verified venue specifications.
3. **Currency Conversion Transparency**:
   - Automated FX lookups utilize delayed European Central Bank (ECB) reference data (Frankfurter API).
   - Stale market quotes (> 15 minutes) or stale conversion rates (> 24 hours) trigger explicit warning badges.
   - Non-ECB currencies (e.g. `NGN`) require manual or cross-path rate entry with explicit provenance labeling.

---

## 5. Known Limitations

- **Not Live Trading Advice**: Pipstine is an analytical calculation tool for testing and education.
- **Venue Discrepancies**: Different brokers configure differing contract multipliers, minimum volumes, and tick values for CFDs. Testers must verify their specific broker contract details using the Advanced Details drawer.
- **Exchange Fees & Financing**: Swap/overnight financing rates and exchange clearing fees are not currently calculated.

---

## 6. How to Reproduce & Run Tests

```bash
# Install dependencies
npm install

# Run Vitest automated unit, mathematical, and property-based test suites
npm run test

# Run Playwright E2E browser test suite (Chromium headless)
npx playwright test

# Build production bundle
npm run build

# TypeScript compilation check
npm run lint
```
