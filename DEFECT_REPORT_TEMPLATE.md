# Pipstine Defect & Evaluation Report Template

**Release Evaluated:** `v1.0.0-edu.1` (`PIPSTINE-20261206-EDU.1`)  
**Tester Name / Organization:** [Enter your name or handle]  
**Evaluation Date:** [YYYY-MM-DD]  

---

## Instructions for Independent Testers
When a calculation discrepancy, boundary error, conversion anomaly, or UI issue is discovered during your evaluation, copy the template below and submit the report for engineering review.

---

```markdown
### DEFECT REPORT

1. Test Case Identifier / Summary:
   - Test Case ID: (e.g. TC-04 or Custom-01)
   - Brief Summary: (e.g. "Actual risk exceeded risk budget when using 3-decimal cross rate")

2. Environment & System Details:
   - Device: (Desktop PC / Laptop / Tablet / Smartphone)
   - Operating System: (macOS 15 / Windows 11 / Ubuntu 24.04 / iOS 18 / Android 15)
   - Browser & Version: (Chrome 131 / Firefox 133 / Safari 18 / Edge 131)
   - Viewport Resolution: (e.g. 1920x1080 or 390x844)

3. Exact Input Parameters:
   - Asset Category: (Forex / Metals / Indices / Energy / Commodities)
   - Instrument Symbol: (e.g. EUR/USD, XAU/USD, US30)
   - Active Specification Profile: (e.g. "Standard Interbank OTC Spot FX" or "CME Micro MGC")
   - Account Currency: (USD / EUR / GBP / NGN / JPY / CHF / CAD / AUD / NZD)
   - Account Balance: (e.g. 10000.00)
   - Risk Mode: (Percentage % or Fixed Amount)
   - Risk Input Value: (e.g. 1.0% or $200.00)
   - Direction: (Buy or Sell)
   - Entry Price: (e.g. 1.08500)
   - Stop Loss Price: (e.g. 1.08300)
   - Take Profit Price (if used):
   - Trading Costs (if used): Spread Ticks / Comm per Lot / Slippage
   - Currency Conversion Rates (if used): Direct or Leg 1 + Leg 2 rates

4. Observed vs Expected Behavior:
   - Expected Result: (Specify expected lot size, monetary risk, pip value, or error behavior with your mathematical derivation)
   - Actual Application Result: (Specify the displayed lot size, actual risk, and issue banners shown in Pipstine)
   - Numerical Variance: (Absolute difference and % difference, if applicable)

5. Steps to Reproduce:
   1. Navigate to Pipstine.
   2. Select instrument `...` and profile `...`.
   3. Enter balance `...` and risk `...`.
   4. Enter entry `...` and stop loss `...`.
   5. Click "Calculate Lot Size".
   6. Observe the discrepancy in `...`.

6. Supporting Evidence:
   - Exported PDF or Plaintext Calculation Report: (Paste text or attach generated PDF)
   - Screenshots / Video Recording: (Link or attach image)
   - Console Logs / Network Inspection (if applicable):
```
