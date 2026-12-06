# Security Summary

| Category | Count |
| :--- | :---: |
| Files Reviewed | 21 |
| Issues Resolved | 5 |
| Dependencies Checked | 287 (0 known vulnerabilities) |

## Issues Resolved

| File | Finding | Fix Applied |
| :--- | :--- | :--- |
| `server.ts` | Missing error wrapper around `/api/rates`, exposed Express server header, and un-trimmed query inputs. | Disabled `x-powered-by`, added `X-Content-Type-Options: nosniff` and `Referrer-Policy` headers, trimmed query params, and wrapped the route handler in `try/catch` returning a generic 502 error. |
| `src/engine/costCalculator.ts` | Leading or trailing whitespace on trading-cost fields caused the numeric guard to silently treat valid entries as zero. | Trimmed `spreadTicks`, `commissionPerLot`, and `slippageTicks` before regex validation and decimal math. |
| `src/engine/validator.ts` | Padded numeric strings (`entryPrice`, `stopLossPrice`, `takeProfitPrice`, `accountBalance`, `fixedRiskAmount`) could trigger an unhandled `DecimalError` during validation comparisons. | Trimmed all validated numeric strings prior to creating `Decimal` values. |
| `src/engine/currency.ts` & `src/validation/schemas.ts` | Sparse or empty entries inside `crossConversionLegs` could fail schema checks or raise a runtime error when resolving cross-currency legs. | Filtered out empty slots and trimmed currency codes and rates before computing conversion factors. |
| `src/components/LotSizeCalculator.tsx` | Updating or clearing two-leg cross conversion rates by raw array index could create sparse holes or swap Leg 2 into Leg 1. | Replaced raw index lookups with currency-pair matching (`fromCurrency` + `toCurrency`) when reading, fetching, or clearing cross legs. |

## Safeguards Verified

| Area | Verification Status |
| :--- | :--- |
| Outbound FX Rate Requests (`src/services/fxRateService.ts`) | Verified strict currency code regex (`^[A-Z]{3,5}$`), HTTPS-only URL construction, allowlisted host check (`api.frankfurter.app`), and 5-second `AbortController` timeout. |
| Client Input Validation (`src/validation/schemas.ts`, `src/engine/validator.ts`) | Verified Zod schema parsing, strict numeric and price-relationship checks, `NGN` non-ECB rejection, stale quote/rate warnings, and invalid timestamp warnings. |
| Safe Rendering & Export (`src/components/`, `src/report/`) | Verified React JSX auto-escaping, PDF string literal escaping, zero `window.alert`/`window.open` usage, and zero HTML injection patterns. |
| Dependency Security (`package.json`, `bun.lock`) | Ran package audit across 287 dependencies with 0 known vulnerabilities reported. |

## PoC Verification

- **Server Rate Proxy Hardening (`server.ts`)**: Checked `/api/rates?from=USD&to=EUR` input sanitization via `fetchDelayedFxRate` allowlist tests (`fetchDelayedFxRate('US$', 'EUR')` returns `{ ok: false }`) and verified `/api/rates` catches unexpected internal errors and returns a safe `502` JSON payload without stack traces or `X-Powered-By` headers.
- **Whitespace & Sparse Cross-Leg Edge Cases (`src/engine/costCalculator.ts`, `src/engine/currency.ts`, `src/components/LotSizeCalculator.tsx`)**: Executed Vitest cases passing padded trading cost inputs (`" 10 "`, `" 7 "`, `" 5 "`) and sparse out-of-order `crossConversionLegs` (`[undefined, leg2, leg1]`), confirming identical outputs (`0.45` lots / `99.90` risk and `0.25` lots / `100.00` risk) with no runtime exceptions.
- **Report Export Long-Token Wrapping (`src/report/pdfGenerator.ts`)**: Verified PDF export with an unbroken 120-character rate provider string produces a valid `%PDF-1.4` ... `%%EOF` document without clipped page lines.
