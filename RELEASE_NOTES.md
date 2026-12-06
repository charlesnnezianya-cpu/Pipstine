# Pipstine Release Notes

## Version `1.0.0-edu.1` (2026-12-06) — Controlled Educational Release
**Release Identifier:** `PIPSTINE-20261206-EDU.1`  
**Classification:** `READY FOR CONTROLLED EDUCATIONAL TESTING`  

---

### Executive Summary
This release marks the transition of **Pipstine** (*Precision in Every Position*) into a controlled educational release for independent technical evaluation by Forex and multi-asset traders, quantitative developers, and risk managers.

Pipstine provides single-page, multi-asset position sizing, cost accounting, transparent contract specification selection, and risk ceiling enforcement. It replaces arbitrary defaults and hardcoded formulas with an honest, audited calculation pipeline.

---

### Key Capabilities & Specifications

#### 1. Single Authoritative Calculation Pipeline (`src/engine/positionEngine.ts`)
- Implements arbitrary-precision arithmetic (`Decimal.js`) for all pip values, conversion multipliers, and volume increments.
- Zero floating-point drift across repeating fractions (e.g. $1/3$ or $1/150$ JPY conversions).
- Enforces the universal risk-ceiling invariant:
  $$\text{Actual Monetary Risk} \le \text{Planned Risk Budget}$$
- Downward floor rounding to venue volume steps (`volumeStep`) prevents over-sizing.

#### 2. Multi-Asset Instrument Library (32 Instruments · 93 Profiles)
- **Forex (19 pairs · 57 profiles)**:
  - Supports Standard Lot (`100,000`), Mini Lot (`10,000`), and Micro Lot (`1,000`) profiles for all 7 majors and 12 crosses.
  - Correct pip sizes (`0.0001` standard, `0.01` for JPY pairs).
  - Derived Quote-to-Base rates when account currency matches base currency (e.g. USD account with USD/JPY).
- **Precious Metals (3 instruments · 9 profiles)**:
  - Gold (`XAU/USD`), Silver (`XAG/USD`), and Platinum (`XPT/USD`).
  - Sized purely in troy ounces, tick sizes, and tick values (never treated as Forex pips).
  - Supports CME/COMEX futures contracts (e.g. `MGC`, `SI`, `PL`) alongside standard CFD profiles.
- **Equity Indices (5 instruments · 13 profiles)**:
  - `US30`, `US500`, `NAS100`, `GER40` (EUR), and `UK100` (GBP).
  - Point- and tick-based valuations with Cash CFD and exchange futures profiles (`YM`/`MYM`, `ES`/`MES`, `NQ`/`MNQ`, `FDAX`/`FDXM`, `ICE Z`).
- **Energy & Commodities (5 instruments · 14 profiles)**:
  - `WTI`, `BRENT`, `NATGAS`, `COPPER`, and `COFFEE`.
  - `COFFEE` requires explicit manual specification entry, refusing to produce calculations from guessed defaults.

#### 3. Transparent Currency Conversion & Freshness Controls
- Supports 9 account currencies: `USD`, `EUR`, `GBP`, `NGN`, `JPY`, `CHF`, `CAD`, `AUD`, and `NZD`.
- Delayed ECB reference rates via `/api/rates` (`api.frankfurter.app`) with automatic 2-leg cross route generation.
- Automated warning badges for stale quotes (> 15 minutes) or stale conversion rates (> 24 hours).
- Explicit manual rate handling for non-ECB currencies (`NGN`) with mandatory user provenance tracking.

#### 4. Audit & Verification Standards
- **Zero False Certifications**: All pre-populated profiles remain labeled `provider_published_unverified` with published source documentation links.
- The label `verified_against_published_specification` is strictly withheld until independent community testers confirm specifications on their specific live accounts.

#### 5. Reporting & Export Capabilities
- Interactive in-app Calculation Report with full equation breakdown.
- Copy Summary to clipboard for trade journals.
- Standards-compliant client-side PDF 1.4 generation.
- Browser print formatting with automatic clean stylesheet adjustments.

---

### Testing & Verification Results
- **Vitest Unit & Invariant Suite**: **47 / 47 tests passing** (including property-based monotonicity and risk-ceiling invariants with `fast-check`).
- **Playwright Browser E2E Suite**: **9 / 9 tests passing** across desktop and mobile viewports.
- **TypeScript Static Verification**: `tsc --noEmit` passing with 0 errors and 0 warnings.
- **Production Build**: Vite production build compiled successfully.

---

### Known Limitations
1. Built-in profiles are based on standard interbank conventions and published exchange specifications; individual retail brokers may apply proprietary volume minimums, steps, or contract multipliers.
2. Exchange and regulatory fees (clearing fees, overnight swap/financing costs) are not modeled.
3. Automated FX rates reflect delayed European Central Bank references, not live streaming order-book quotes.
4. `COFFEE` requires manual venue specification entry prior to calculation.

---

### Defect Fixes in this Release
- **Precision Floating-Point Discrepancies**: Standardized all multiplication and division steps on `Decimal.js`.
- **Sparse Two-Leg Conversion Arrays**: Hardened array parsing to prevent index mismatch when updating cross-rate legs.
- **Strict Volume Step Floor Enforcement**: Eliminated possibility of upward lot rounding on fractional boundary scenarios.
