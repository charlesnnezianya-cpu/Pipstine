# Pipstine Release Notes

## Version `1.0.0-rc.1` (2026-12-06) — Controlled Release Candidate

### Summary
Initial controlled public release candidate of **Pipstine** (*Precision in Every Position*), focused on single-page multi-asset position sizing, risk calculation, specification transparency, and calculation reporting.

### Included Capabilities
- **Multi-Asset Sizing Engine (`Decimal.js` + `Zod`)**:
  - **Forex (19 pairs)**: Standard (100,000), Mini (10,000), and Micro (1,000) lot profiles with pip- and tick-based calculations, including JPY quoting and Quote-to-Base entry-price derivation.
  - **Precious Metals (3 instruments)**: `XAU/USD` (100 oz, 10 oz, 1 oz), `XAG/USD` (5,000 oz, 1,000 oz), and `XPT/USD` (NYMEX PL 50 oz) sized using troy ounce contract sizes and tick values without Forex pip assumptions.
  - **Equity Indices (5 instruments)**: `US30`, `US500`, `NAS100`, `GER40` (EUR), and `UK100` (GBP) with Cash CFD and exchange futures profiles (`YM`/`MYM`, `ES`/`MES`, `NQ`/`MNQ`, `FDAX`/`FDXM`, `ICE Z`).
  - **Energy & Commodities (5 instruments)**: `WTI`, `BRENT`, `NATGAS`, `COPPER` (with standard and mini/micro profiles), plus `COFFEE` (explicit manual specification entry required).
- **Risk Rounding & Cost Accounting**:
  - Strict downward (`floor`) rounding to venue volume step with post-rounding check ensuring `actualMonetaryRisk <= plannedMonetaryRisk`.
  - Optional spread (`additive_cost` vs `included_in_entry_sl`), round-turn commission (with separate commission currency conversion), and slippage inputs.
- **Currency Conversion Transparency**:
  - Supports `USD`, `EUR`, `GBP`, `NGN`, `JPY`, `CHF`, `CAD`, `AUD`, and `NZD`.
  - Direct/inverse rates, 2-leg cross-currency paths, and delayed ECB reference lookups via `/api/rates` (`api.frankfurter.app`). `NGN` is excluded from ECB lookups and requires manual or cross-path entry.
  - Explicit warnings for unverified specs, delayed FX feeds, user-provided rates, stale FX timestamps (> 24 hours), stale market prices (> 15 minutes), and invalid timestamps.
- **Reporting & Exports**:
  - On-screen full preview, Copy Summary, browser Print view, and client-side PDF 1.4 export populated from the active calculation result.
- **Reliability & Security Hardening**:
  - React Error Boundary around the calculator view, hardened `/api/*` Express routes (`x-powered-by` disabled, `nosniff`, strict currency regex, HTTPS allowlist, 5s timeout, JSON 404/502 handling), and local-only browser storage for saved specification profiles.

### Known Limitations
- Built-in instrument profiles are labeled `provider_published_unverified` and are **not** automatically verified against live user broker accounts.
- Automated FX lookups use delayed ECB reference data (not live streaming execution quotes).
- `COFFEE` requires operator entry of `Contract Size`, `Tick Size`, `Volume Increment`, `Minimum Volume`, and `Profit Currency` before calculation.
- Intended for controlled educational testing and independent verification; not trading advice and not certified for unattended live order sizing.
