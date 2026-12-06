# Pipstine — Independent Tester Evaluation Guide

**Release Version:** `v1.0.0-edu.1`  
**Build Identifier:** `PIPSTINE-20261206-EDU.1`  
**Target Audience:** Independent Forex & Multi-Asset Traders, Quantitative Analysts, QA Engineers  

---

## Overview

This guide provides an independent test matrix for validating the Pipstine position sizing and risk calculation engine. Every test case specifies exact inputs, mathematical derivations, expected outputs, and validation criteria.

---

## Test Suite Matrix

### TC-01: Major Pair (EUR/USD) — Standard Lot Profile
- **Category / Instrument:** Forex / `EUR/USD`
- **Profile:** Standard Interbank OTC Spot FX (`100,000 EUR` · `0.01` step)
- **Account Currency:** `USD`
- **Account Balance:** `$10,000.00`
- **Risk Mode:** Fixed Risk Amount = `$200.00`
- **Direction / Quotes:** Buy · Entry = `1.08500` · Stop Loss = `1.08300`
- **Trading Costs:** None (Spread = 0, Comm = 0, Slip = 0)
- **Mathematical Derivation:**
  - $\text{Pip Size} = 0.0001$
  - $\text{Pip Distance} = (1.08500 - 1.08300) / 0.0001 = 20.0\text{ pips}$
  - $\text{Pip Value per Standard Lot} = 100,000 \times 0.0001 = \$10.00\text{ USD}$
  - $\text{Risk per Lot} = 20.0 \times \$10.00 = \$200.00\text{ USD}$
  - $\text{Raw Position Size} = \$200.00 / \$200.00 = 1.00\text{ lot}$
  - $\text{Recommended Lots} = 1.00\text{ lot}$
- **Expected Results:**
  - Recommended Lots: `1.00`
  - Planned Monetary Risk: `$200.00`
  - Actual Monetary Risk: `$200.00`
  - Pip Distance: `20.0 pips`
  - Pip Value (per lot): `$10.00`
  - Issues / Warnings: None

---

### TC-02: JPY Pair (USD/JPY) — Conversion from Base Entry
- **Category / Instrument:** Forex / `USD/JPY`
- **Profile:** Standard Interbank OTC Spot FX (`100,000 USD` · `0.01` step)
- **Account Currency:** `USD`
- **Account Balance:** `$10,000.00`
- **Risk Mode:** Percentage = `1.0%` (Budget = `$100.00`)
- **Direction / Quotes:** Buy · Entry = `150.000` · Stop Loss = `149.500`
- **Mathematical Derivation:**
  - $\text{Pip Size} = 0.01$
  - $\text{Pip Distance} = (150.000 - 149.500) / 0.01 = 50.0\text{ pips}$
  - $\text{Pip Value per Lot (in JPY)} = 100,000 \times 0.01 = 1,000\text{ JPY}$
  - $\text{Conversion Rate (JPY } \to \text{ USD)} = 1 / 150.000 = 0.00666667$
  - $\text{Pip Value per Lot (in USD)} = 1,000 / 150.000 = \$6.666667\text{ USD}$
  - $\text{Risk per Lot (in USD)} = 50.0 \times \$6.666667 = \$333.333333\text{ USD}$
  - $\text{Raw Position Size} = \$100.00 / \$333.333333 = 0.3000\text{ lots}$
  - $\text{Recommended Lots} = \lfloor 0.3000 / 0.01 \rfloor \times 0.01 = 0.30\text{ lot}$
- **Expected Results:**
  - Recommended Lots: `0.30`
  - Planned Monetary Risk: `$100.00`
  - Actual Monetary Risk: `$100.00`
  - Pip Distance: `50.0 pips`
  - Pip Value (per lot): `$6.6667`

---

### TC-03: Cross-Currency Pair (EUR/GBP) — Non-USD Account (GBP)
- **Category / Instrument:** Forex / `EUR/GBP`
- **Profile:** Standard Interbank OTC Spot FX (`100,000 EUR` · `0.01` step)
- **Account Currency:** `GBP` (Profit currency = Account currency = `GBP`)
- **Account Balance:** `£20,000.00`
- **Risk Mode:** Fixed Risk Amount = `£200.00`
- **Direction / Quotes:** Buy · Entry = `0.85500` · Stop Loss = `0.85250`
- **Mathematical Derivation:**
  - $\text{Pip Distance} = (0.85500 - 0.85250) / 0.0001 = 25.0\text{ pips}$
  - $\text{Pip Value per Lot} = 100,000 \times 0.0001 = £10.00\text{ GBP}$
  - $\text{Risk per Lot} = 25.0 \times £10.00 = £250.00\text{ GBP}$
  - $\text{Raw Position Size} = £200.00 / £250.00 = 0.80\text{ lot}$
- **Expected Results:**
  - Recommended Lots: `0.80`
  - Actual Monetary Risk: `£200.00`
  - Planned Monetary Risk: `£200.00`
  - Required Currency Conversion: None (1:1 identical currency)

---

### TC-04: Cross-Currency Pair with Two-Leg Path (AUD/JPY in AUD Account)
- **Category / Instrument:** Forex / `AUD/JPY`
- **Account Currency:** `AUD`
- **Account Balance:** `$50,000.00 AUD`
- **Risk Mode:** Fixed Risk Amount = `$100.00 AUD`
- **Direction / Quotes:** Buy · Entry = `98.000` · Stop Loss = `97.600` (40 pips)
- **Conversion Setup:** Two-leg path (`JPY` $\to$ `USD` $\to$ `AUD`)
  - Leg 1: `USD/JPY = 150.000` $\implies$ 1 JPY = 0.00666667 USD
  - Leg 2: `AUD/USD = 0.6000` $\implies$ 1 USD = 1.66666667 AUD
- **Mathematical Derivation:**
  - $\text{Combined JPY } \to \text{ AUD Rate} = (1 / 150) \times (1 / 0.60) = 0.01111111\text{ AUD/JPY}$
  - $\text{Pip Value per Lot} = 1,000\text{ JPY} \times 0.01111111 = \$11.111111\text{ AUD}$
  - $\text{Risk per Lot} = 40.0\text{ pips} \times \$11.111111 = \$444.444444\text{ AUD}$
  - $\text{Raw Lots} = \$100.00 / \$444.444444 = 0.225\text{ lots}$
  - $\text{Recommended Lots (Floored 0.01)} = 0.22\text{ lots}$
  - $\text{Actual Risk} = 0.22 \times \$444.444444 = \$97.78\text{ AUD}$
- **Expected Results:**
  - Recommended Lots: `0.22`
  - Planned Risk: `$100.00 AUD`
  - Actual Risk: `~$97.78 AUD` ($\le \$100.00$)
  - Invariant Check: Actual Risk strictly less than or equal to Planned Risk

---

### TC-05: Non-ECB Currency Conversion (NGN Account)
- **Category / Instrument:** Forex / `EUR/USD`
- **Account Currency:** `NGN`
- **Account Balance:** `₦5,000,000`
- **Risk Budget:** Fixed = `₦320,000`
- **Direction / Quotes:** Buy · Entry = `1.08500` · Stop Loss = `1.08300` (20 pips)
- **Conversion Rate:** User Manual Rate = `1 USD = 1,600 NGN`
- **Mathematical Derivation:**
  - $\text{Pip Value per Lot (in USD)} = \$10.00$
  - $\text{Pip Value per Lot (in NGN)} = \$10.00 \times 1,600 = ₦16,000\text{ NGN}$
  - $\text{Risk per Lot} = 20.0 \times ₦16,000 = ₦320,000\text{ NGN}$
  - $\text{Recommended Lots} = 1.00\text{ lot}$
- **Expected Results:**
  - Recommended Lots: `1.00`
  - Actual Risk: `₦320,000.00`
  - Notice/Warning: Emits `MANUAL_CONVERSION_RATE` indicator; rejects automated ECB fetch since NGN is excluded from ECB tables.

---

### TC-06: Volume Step Rounding & Risk Ceiling Invariant
- **Scenario:** Planned Risk Budget = `$150.00`, Risk per Lot = `$400.00`, Volume Step = `0.01`
- **Mathematical Derivation:**
  - $\text{Raw Lots} = 150 / 400 = 0.375\text{ lots}$
  - $\text{Floor Rounding} = \lfloor 0.375 / 0.01 \rfloor \times 0.01 = 0.37\text{ lots}$
  - $\text{Actual Risk} = 0.37 \times \$400.00 = \$148.00\text{ USD}$
- **Validation Criteria:**
  - Application must NOT round up to `0.38` (which would cause risk to equal `$152.00 > $150.00`).
  - Recommended lots must be exactly `0.37`.

---

### TC-07: Minimum Volume Boundary Check
- **Scenario:** Balance = `$1,000.00`, Risk = `$10.00`, Stop Loss = `200 pips`, Instrument = `EUR/USD`
- **Mathematical Derivation:**
  - $\text{Risk per Lot} = 200 \times \$10.00 = \$2,000.00$
  - $\text{Raw Lots} = \$10.00 / \$2,000.00 = 0.005\text{ lots}$
  - Minimum permitted volume for Standard Lot profile is `0.01 lot`.
- **Expected Results:**
  - Calculation blocked with issue code `BELOW_MINIMUM_VOLUME`.
  - Application clearly informs tester that calculated volume (`0.005`) is below minimum (`0.01`), suggesting switching to a Mini or Micro profile.

---

### TC-08: Invalid Price & Stop Loss Direction
- **Scenario A (Inverted Stop Loss):** Direction = `Buy`, Entry = `1.08500`, Stop Loss = `1.08900`
  - Expected: Blocked with `INVALID_STOP_LOSS` error explaining Buy stop loss must be strictly below entry price.
- **Scenario B (Identical Entry and Stop Loss):** Entry = `1.08500`, Stop Loss = `1.08500`
  - Expected: Blocked with error explaining stop loss distance cannot be zero.
- **Scenario C (Negative / Zero Prices):** Entry = `-1.08500` or `0.00000`
  - Expected: Blocked with strict positive decimal validation error.

---

### TC-09: Missing Venue Specification (Coffee)
- **Category / Instrument:** Commodities / `COFFEE`
- **Initial State:** Contract size, tick size, and profit currency empty.
- **Expected Behavior:**
  - Does NOT calculate with fabricated defaults.
  - Displays message: `Coffee calculation unavailable: venue contract specifications require operator input.`
  - Opens entry fields for contract size, tick size, volume step, and profit currency.
  - Calculates accurately once user enters valid parameters.

---

### TC-10: Stale Market Quote & Conversion Rate Freshness
- **Scenario:** Price timestamp set to 30 minutes in the past (`2026-12-06T13:30:00Z` vs current `14:00:00Z`).
- **Expected Behavior:**
  - Emits `STALE_MARKET_DATA` warning notification.
  - Allows calculation while informing the operator that quotes are not live.
