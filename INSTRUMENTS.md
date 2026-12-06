# Pipstine — Instrument Specification Library & Data Provenance

**Release:** `v1.0.0-edu.1` (`PIPSTINE-20261206-EDU.1`)  
**Specification Count:** 32 Instruments · 93 Venue Profiles  

---

## 1. Forex Currency Pairs (19 Instruments · 57 Profiles)
All 19 pairs provide three distinct specification profiles:
1. **Standard Lot**: Contract Size = `100,000` base currency units · Pip Size = `0.0001` (`0.01` for JPY) · Volume Step = `0.01` · Min Vol = `0.01` · Max Vol = `200`
2. **Mini Lot**: Contract Size = `10,000` base currency units · Pip Size = `0.0001` (`0.01` for JPY) · Volume Step = `0.01` · Min Vol = `0.01` · Max Vol = `200`
3. **Micro Lot**: Contract Size = `1,000` base currency units · Pip Size = `0.0001` (`0.01` for JPY) · Volume Step = `0.01` · Min Vol = `0.01` · Max Vol = `200`

### Major Pairs
| Symbol | Base | Quote | Profit Currency | Price Precision | Tick Size | Standard Lot Tick Value | Source Reference |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **EUR/USD** | EUR | USD | USD | 5 dp | 0.00001 | $1.00 ($10/pip) | ISO 4217 & Interbank OTC Spot Convention |
| **GBP/USD** | GBP | USD | USD | 5 dp | 0.00001 | $1.00 ($10/pip) | ISO 4217 & Interbank OTC Spot Convention |
| **USD/JPY** | USD | JPY | JPY | 3 dp | 0.001 | ¥100 (¥1,000/pip) | ISO 4217 & Interbank OTC Spot Convention |
| **USD/CHF** | USD | CHF | CHF | 5 dp | 0.00001 | 1 CHF (10 CHF/pip) | ISO 4217 & Interbank OTC Spot Convention |
| **AUD/USD** | AUD | USD | USD | 5 dp | 0.00001 | $1.00 ($10/pip) | ISO 4217 & Interbank OTC Spot Convention |
| **NZD/USD** | NZD | USD | USD | 5 dp | 0.00001 | $1.00 ($10/pip) | ISO 4217 & Interbank OTC Spot Convention |
| **USD/CAD** | USD | CAD | CAD | 5 dp | 0.00001 | 1 CAD (10 CAD/pip) | ISO 4217 & Interbank OTC Spot Convention |

### Cross-Currency Pairs
| Symbol | Base | Quote | Profit Currency | Price Precision | Tick Size | Standard Lot Tick Value | Source Reference |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **EUR/GBP** | EUR | GBP | GBP | 5 dp | 0.00001 | £1.00 (£10/pip) | ISO 4217 & Interbank OTC Spot Convention |
| **EUR/JPY** | EUR | JPY | JPY | 3 dp | 0.001 | ¥100 (¥1,000/pip) | ISO 4217 & Interbank OTC Spot Convention |
| **GBP/JPY** | GBP | JPY | JPY | 3 dp | 0.001 | ¥100 (¥1,000/pip) | ISO 4217 & Interbank OTC Spot Convention |
| **EUR/AUD** | EUR | AUD | AUD | 5 dp | 0.00001 | $1.00 AUD | ISO 4217 & Interbank OTC Spot Convention |
| **GBP/AUD** | GBP | AUD | AUD | 5 dp | 0.00001 | $1.00 AUD | ISO 4217 & Interbank OTC Spot Convention |
| **AUD/JPY** | AUD | JPY | JPY | 3 dp | 0.001 | ¥100 (¥1,000/pip) | ISO 4217 & Interbank OTC Spot Convention |
| **CAD/JPY** | CAD | JPY | JPY | 3 dp | 0.001 | ¥100 (¥1,000/pip) | ISO 4217 & Interbank OTC Spot Convention |
| **CHF/JPY** | CHF | JPY | JPY | 3 dp | 0.001 | ¥100 (¥1,000/pip) | ISO 4217 & Interbank OTC Spot Convention |
| **NZD/JPY** | NZD | JPY | JPY | 3 dp | 0.001 | ¥100 (¥1,000/pip) | ISO 4217 & Interbank OTC Spot Convention |
| **EUR/CAD** | EUR | CAD | CAD | 5 dp | 0.00001 | 1 CAD (10 CAD/pip) | ISO 4217 & Interbank OTC Spot Convention |
| **EUR/CHF** | EUR | CHF | CHF | 5 dp | 0.00001 | 1 CHF (10 CHF/pip) | ISO 4217 & Interbank OTC Spot Convention |
| **GBP/CHF** | GBP | CHF | CHF | 5 dp | 0.00001 | 1 CHF (10 CHF/pip) | ISO 4217 & Interbank OTC Spot Convention |

---

## 2. Precious Metals (3 Instruments · 9 Profiles)

### XAU/USD (Gold)
1. **Retail CFD — 100 Troy Oz**: Contract = `100 oz` · Tick = `0.01` · Tick Val = `$1.00` · Point Val = `$100.00` · Step = `0.01`
2. **CME Micro Gold Futures (MGC)**: Contract = `10 oz` · Tick = `0.10` · Tick Val = `$1.00` · Point Val = `$10.00` · Step = `1` · [CME MGC Specs](https://www.cmegroup.com/markets/metals/precious/e-micro-gold.contractSpecs.html)
3. **Retail CFD — 10 Troy Oz Micro**: Contract = `10 oz` · Tick = `0.01` · Tick Val = `$0.10` · Point Val = `$10.00` · Step = `0.01`
4. **Retail CFD — 1 Troy Oz Unit**: Contract = `1 oz` · Tick = `0.01` · Tick Val = `$0.01` · Point Val = `$1.00` · Step = `0.01`

### XAG/USD (Silver)
1. **Retail CFD — 5,000 Troy Oz**: Contract = `5,000 oz` · Tick = `0.001` · Tick Val = `$5.00` · Step = `0.01`
2. **COMEX Silver Futures (SI)**: Contract = `5,000 oz` · Tick = `0.005` · Tick Val = `$25.00` · Step = `1` · [COMEX SI Specs](https://www.cmegroup.com/markets/metals/precious/silver.contractSpecs.html)
3. **Retail CFD — 1,000 Troy Oz Mini**: Contract = `1,000 oz` · Tick = `0.001` · Tick Val = `$1.00` · Step = `0.01`

### XPT/USD (Platinum)
1. **NYMEX Platinum Futures (PL)**: Contract = `50 oz` · Tick = `0.10` · Tick Val = `$5.00` · Step = `1` · [NYMEX PL Specs](https://www.cmegroup.com/markets/metals/precious/platinum.contractSpecs.html)
2. **Retail CFD — 100 Troy Oz**: Contract = `100 oz` · Tick = `0.01` · Tick Val = `$1.00` · Step = `0.01`

---

## 3. Equity Indices (5 Instruments · 13 Profiles)

### US30 (Dow Jones 30)
1. **Cash CFD ($1/pt)**: Contract = `1` · Tick = `0.01` ($0.01) · Point Val = `$1.00` · Step = `0.01`
2. **CBOT E-mini Dow (YM)**: Contract = `5` · Tick = `1.0` ($5.00) · Point Val = `$5.00` · Step = `1` · [CBOT YM Specs](https://www.cmegroup.com/markets/equities/dow-jones/e-mini-dow.contractSpecs.html)
3. **CBOT Micro E-mini Dow (MYM)**: Contract = `0.5` · Tick = `1.0` ($0.50) · Point Val = `$0.50` · Step = `1` · [CBOT MYM Specs](https://www.cmegroup.com/markets/equities/dow-jones/micro-e-mini-dow.contractSpecs.html)

### US500 (S&P 500)
1. **Cash CFD ($1/pt)**: Contract = `1` · Tick = `0.01` ($0.01) · Point Val = `$1.00` · Step = `0.01`
2. **CME E-mini S&P 500 (ES)**: Contract = `50` · Tick = `0.25` ($12.50) · Point Val = `$50.00` · Step = `1` · [CME ES Specs](https://www.cmegroup.com/markets/equities/sp/e-mini-sandp500.contractSpecs.html)
3. **CME Micro E-mini S&P 500 (MES)**: Contract = `5` · Tick = `0.25` ($1.25) · Point Val = `$5.00` · Step = `1` · [CME MES Specs](https://www.cmegroup.com/markets/equities/sp/micro-e-mini-sandp-500.contractSpecs.html)

### NAS100 (Nasdaq 100)
1. **Cash CFD ($1/pt)**: Contract = `1` · Tick = `0.01` ($0.01) · Point Val = `$1.00` · Step = `0.01`
2. **CME E-mini Nasdaq 100 (NQ)**: Contract = `20` · Tick = `0.25` ($5.00) · Point Val = `$20.00` · Step = `1` · [CME NQ Specs](https://www.cmegroup.com/markets/equities/nasdaq/e-mini-nasdaq-100.contractSpecs.html)
3. **CME Micro E-mini Nasdaq 100 (MNQ)**: Contract = `2` · Tick = `0.25` ($0.50) · Point Val = `$2.00` · Step = `1` · [CME MNQ Specs](https://www.cmegroup.com/markets/equities/nasdaq/micro-e-mini-nasdaq-100.contractSpecs.html)

### GER40 (DAX 40 · EUR Profit Currency)
1. **Cash CFD (€1/pt)**: Contract = `1` · Tick = `0.1` (€0.10) · Point Val = `€1.00` · Step = `0.01`
2. **Eurex DAX Futures (FDAX)**: Contract = `25` · Tick = `1.0` (€25.00) · Point Val = `€25.00` · Step = `1` · [Eurex FDAX Specs](https://www.eurex.com/ex-en/markets/idx/dax/DAX-Futures-139964)
3. **Eurex Mini-DAX Futures (FDXM)**: Contract = `5` · Tick = `1.0` (€5.00) · Point Val = `€5.00` · Step = `1` · [Eurex FDXM Specs](https://www.eurex.com/ex-en/markets/idx/dax/Mini-DAX-Futures-139972)

### UK100 (FTSE 100 · GBP Profit Currency)
1. **Cash CFD (£1/pt)**: Contract = `1` · Tick = `0.1` (£0.10) · Point Val = `£1.00` · Step = `0.01`
2. **ICE FTSE 100 Futures (Z)**: Contract = `10` · Tick = `0.5` (£5.00) · Point Val = `£10.00` · Step = `1` · [ICE FTSE Z Specs](https://www.ice.com/products/38716764/FTSE-100-Index-Future/specs)

---

## 4. Energy & Commodities (5 Instruments · 14 Profiles)

### WTI Crude Oil
1. **Retail CFD — 1,000 bbl**: Contract = `1,000 bbl` · Tick = `0.01` ($10.00) · Step = `0.01`
2. **NYMEX WTI Futures (CL)**: Contract = `1,000 bbl` · Tick = `0.01` ($10.00) · Step = `1` · [NYMEX CL Specs](https://www.cmegroup.com/markets/energy/crude-oil/light-sweet-crude.contractSpecs.html)
3. **Retail CFD — 100 bbl Mini**: Contract = `100 bbl` · Tick = `0.01` ($1.00) · Step = `0.01`
4. **NYMEX Micro WTI Futures (MCL)**: Contract = `100 bbl` · Tick = `0.01` ($1.00) · Step = `1` · [NYMEX MCL Specs](https://www.cmegroup.com/markets/energy/crude-oil/micro-wti-crude-oil.contractSpecs.html)

### Brent Crude Oil
1. **Retail CFD — 1,000 bbl**: Contract = `1,000 bbl` · Tick = `0.01` ($10.00) · Step = `0.01`
2. **ICE Brent Crude Futures (B)**: Contract = `1,000 bbl` · Tick = `0.01` ($10.00) · Step = `1` · [ICE Brent Specs](https://www.ice.com/products/219/Brent-Crude-Futures/specs)
3. **Retail CFD — 100 bbl Mini**: Contract = `100 bbl` · Tick = `0.01` ($1.00) · Step = `0.01`

### Henry Hub Natural Gas (NATGAS)
1. **Retail CFD — 10,000 MMBtu**: Contract = `10,000` · Tick = `0.001` ($10.00) · Step = `0.01`
2. **NYMEX Natural Gas Futures (NG)**: Contract = `10,000` · Tick = `0.001` ($10.00) · Step = `1` · [NYMEX NG Specs](https://www.cmegroup.com/markets/energy/natural-gas/natural-gas.contractSpecs.html)
3. **Retail CFD — 1,000 MMBtu Mini**: Contract = `1,000` · Tick = `0.001` ($1.00) · Step = `0.01`

### High Grade Copper (COPPER)
1. **Retail CFD — 25,000 lbs**: Contract = `25,000` · Tick = `0.0005` ($12.50) · Step = `0.01`
2. **COMEX Copper Futures (HG)**: Contract = `25,000` · Tick = `0.0005` ($12.50) · Step = `1` · [COMEX HG Specs](https://www.cmegroup.com/markets/metals/base/copper.contractSpecs.html)

### Coffee (COFFEE)
- **Status:** Requires manual operator entry. No default profile is assumed.
- **Required Fields:** Contract Size (lbs/bags), Tick Size, Volume Step Increment, Minimum Volume, and Profit Currency.
