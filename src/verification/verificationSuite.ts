import {
  CalculationInput,
  InstrumentSpecification,
  VerificationReport,
  VerificationTestCaseResult,
} from '../domain/types.ts';
import { calculatePositionSizing } from '../engine/calculator.ts';
import { INITIAL_EXNESS_SPECS } from '../registry/exnessSpecs.ts';

export const ENGINE_VERSION = '1.0.0-decimal';

function baseInput(overrides: Partial<CalculationInput> = {}): CalculationInput {
  return {
    brokerId: 'exness',
    accountTypeId: 'exness_standard',
    platformId: 'MT5',
    instrumentId: 'EUR/USD',
    direction: 'long',
    accountBalance: '10000',
    accountCurrency: 'USD',
    accountLeverage: 500,
    riskMode: 'percentage',
    riskPercent: '1',
    fixedRiskAmount: '100',
    entryPrice: '1.08500',
    stopLossPrice: '1.08300',
    takeProfitPrice: '',
    priceSourceMode: 'manual',
    spreadTicks: '0',
    spreadApplicationMode: 'additive_cost',
    commissionOverridePerLot: '',
    slippageTicks: '0',
    quoteToAccountRate: null,
    commissionToAccountRate: null,
    strictVerifiedOnly: false,
    ...overrides,
  };
}

interface VerificationCaseDefinition {
  id: string;
  category: string;
  testName: string;
  description: string;
  input: CalculationInput;
  expectedSummary: string;
  specs?: InstrumentSpecification[];
  evaluate: (
    res: ReturnType<typeof calculatePositionSizing>
  ) => { passed: boolean; actualSummary: string; details?: string };
}

export const VERIFICATION_CASES: VerificationCaseDefinition[] = [
  {
    id: 'FX-01',
    category: 'Forex',
    testName: 'EUR/USD Standard Long (Percentage Risk + Take Profit)',
    description:
      'Independent hand math: $10,000 × 1% = $100 risk. 20 pips SL ($200/lot) => 0.50 lots, $54,250 notional, $108.50 margin at 1:500, 60 pips TP => 3.00 R:R.',
    input: baseInput({
      takeProfitPrice: '1.09100',
    }),
    expectedSummary:
      'Lots: 0.50 | Loss: 100.00 USD | PipVal: 10.0000 USD | Margin: 108.50 USD | R:R: 3.00',
    evaluate: (res) => {
      const o = res.output;
      const passed =
        res.valid &&
        o !== null &&
        o.recommendedLots === '0.50' &&
        o.finalEstimatedLossAtSlAccount === '100.00' &&
        o.pipValuePerLotAccount === '10.0000' &&
        o.estimatedMarginAccount === '108.50' &&
        o.grossRiskRewardRatio === '3.00';
      return {
        passed,
        actualSummary: o
          ? `Lots: ${o.recommendedLots} | Loss: ${o.finalEstimatedLossAtSlAccount} USD | PipVal: ${o.pipValuePerLotAccount} USD | Margin: ${o.estimatedMarginAccount} USD | R:R: ${o.grossRiskRewardRatio}`
          : 'No output produced',
      };
    },
  },
  {
    id: 'JPY-01',
    category: 'JPY Currency Pairs',
    testName: 'USD/JPY Standard Short (Derived Quote->Base Rate)',
    description:
      'Independent math: $5,000 × 2% = $100 risk. Entry 150.000, SL 150.500 (50 pips). Pip value/lot = 100,000×0.01/150 = $6.6667. Loss/lot = $333.3333 => 0.30 lots, $150.00 margin at 1:200.',
    input: baseInput({
      instrumentId: 'USD/JPY',
      direction: 'short',
      accountBalance: '5000',
      riskPercent: '2',
      accountLeverage: 200,
      entryPrice: '150.000',
      stopLossPrice: '150.500',
    }),
    expectedSummary:
      'Lots: 0.30 | Loss: 100.00 USD | PipDist: 50.00 | PipVal/Lot: 6.6667 USD | Margin: 150.00 USD',
    evaluate: (res) => {
      const o = res.output;
      const passed =
        res.valid &&
        o !== null &&
        o.recommendedLots === '0.30' &&
        o.finalEstimatedLossAtSlAccount === '100.00' &&
        o.pipDistance === '50.00' &&
        o.pipValuePerLotAccount === '6.6667' &&
        o.estimatedMarginAccount === '150.00';
      return {
        passed,
        actualSummary: o
          ? `Lots: ${o.recommendedLots} | Loss: ${o.finalEstimatedLossAtSlAccount} USD | PipDist: ${o.pipDistance} | PipVal/Lot: ${o.pipValuePerLotAccount} USD | Margin: ${o.estimatedMarginAccount} USD`
          : 'No output produced',
      };
    },
  },
  {
    id: 'CENT-01',
    category: 'Broker Account Scaling',
    testName: 'Exness Standard Cent EUR/USD (USC Account, 1,000 Contract Size)',
    description:
      'Independent math: 10,000 USC × 2% = 200 USC. 1 cent lot = 1,000 EUR => 1 pip = 10 USC. 25 pips SL = 250 USC/cent-lot => 0.80 cent lots, 200.00 USC loss.',
    input: baseInput({
      accountTypeId: 'exness_standard_cent',
      platformId: 'MT4',
      accountBalance: '10000',
      accountCurrency: 'USC',
      riskPercent: '2',
      entryPrice: '1.10000',
      stopLossPrice: '1.09750',
    }),
    expectedSummary:
      'Lots: 0.80 | Units: 800 | Loss: 200.00 USC | PipVal/Lot: 10.0000 USC',
    evaluate: (res) => {
      const o = res.output;
      const passed =
        res.valid &&
        o !== null &&
        o.recommendedLots === '0.80' &&
        o.positionUnits === '800' &&
        o.finalEstimatedLossAtSlAccount === '200.00' &&
        o.pipValuePerLotAccount === '10.0000';
      return {
        passed,
        actualSummary: o
          ? `Lots: ${o.recommendedLots} | Units: ${o.positionUnits} | Loss: ${o.finalEstimatedLossAtSlAccount} USC | PipVal/Lot: ${o.pipValuePerLotAccount} USC`
          : 'No output produced',
      };
    },
  },
  {
    id: 'METAL-01',
    category: 'Metals',
    testName: 'XAU/USD Gold Long (100 oz Contract, Tick Size 0.01)',
    description:
      'Independent math: $20,000 × 1.5% = $300. Entry 2650.00, SL 2642.50 ($7.50 move = 750 ticks). Loss/lot = 7.50×100 = $750 => 0.40 lots, Notional $106,000, Margin at 1:1000 = $106.00.',
    input: baseInput({
      instrumentId: 'XAU/USD',
      accountBalance: '20000',
      riskPercent: '1.5',
      accountLeverage: 1000,
      entryPrice: '2650.00',
      stopLossPrice: '2642.50',
    }),
    expectedSummary:
      'Lots: 0.40 | Loss: 300.00 USD | TickDist: 750.0 | TickVal/Lot: 1.0000 USD | Margin: 106.00 USD',
    evaluate: (res) => {
      const o = res.output;
      const passed =
        res.valid &&
        o !== null &&
        o.recommendedLots === '0.40' &&
        o.finalEstimatedLossAtSlAccount === '300.00' &&
        o.tickDistance === '750.0' &&
        o.tickValuePerLotAccount === '1.0000' &&
        o.estimatedMarginAccount === '106.00';
      return {
        passed,
        actualSummary: o
          ? `Lots: ${o.recommendedLots} | Loss: ${o.finalEstimatedLossAtSlAccount} USD | TickDist: ${o.tickDistance} | TickVal/Lot: ${o.tickValuePerLotAccount} USD | Margin: ${o.estimatedMarginAccount} USD`
          : 'No output produced',
      };
    },
  },
  {
    id: 'METAL-02',
    category: 'Metals & Margin Cap',
    testName: 'XAG/USD Silver Short (Fixed Risk + Margin Leverage Cap at 1:1000)',
    description:
      'Independent math: Fixed $250 risk. Entry 31.500, SL 31.750 (0.250 move × 5,000 oz = $1,250/lot) => 0.20 lots. Account leverage 1:2000 capped to 1:1000 => Margin = $31,500/1000 = $31.50.',
    input: baseInput({
      accountTypeId: 'exness_pro',
      instrumentId: 'XAG/USD',
      direction: 'short',
      accountBalance: '10000',
      accountLeverage: 2000,
      riskMode: 'fixed',
      fixedRiskAmount: '250',
      entryPrice: '31.500',
      stopLossPrice: '31.750',
    }),
    expectedSummary:
      'Lots: 0.20 | Loss: 250.00 USD | EffLev: 1:1000 | Margin: 31.50 USD',
    evaluate: (res) => {
      const o = res.output;
      const passed =
        res.valid &&
        o !== null &&
        o.recommendedLots === '0.20' &&
        o.finalEstimatedLossAtSlAccount === '250.00' &&
        o.effectiveLeverage === 1000 &&
        o.estimatedMarginAccount === '31.50';
      return {
        passed,
        actualSummary: o
          ? `Lots: ${o.recommendedLots} | Loss: ${o.finalEstimatedLossAtSlAccount} USD | EffLev: 1:${o.effectiveLeverage} | Margin: ${o.estimatedMarginAccount} USD`
          : 'No output produced',
      };
    },
  },
  {
    id: 'INDEX-01',
    category: 'Indices',
    testName: 'US30 Long (Point-Based Pricing, No FX Pips, 1:400 Margin Cap)',
    description:
      'Independent math: $15,000 × 1% = $150. Entry 44000.00, SL 43925.00 (75 points, contract 1 => $75/lot) => 2.00 lots. pipDistance must be null. Account leverage 1:2000 capped to 1:400 => Margin = $88,000/400 = $220.00.',
    input: baseInput({
      instrumentId: 'US30',
      accountBalance: '15000',
      riskPercent: '1',
      accountLeverage: 2000,
      entryPrice: '44000.00',
      stopLossPrice: '43925.00',
    }),
    expectedSummary:
      'Lots: 2.00 | PipDist: null | PointDist: 75.0 | EffLev: 1:400 | Margin: 220.00 USD',
    evaluate: (res) => {
      const o = res.output;
      const passed =
        res.valid &&
        o !== null &&
        o.recommendedLots === '2.00' &&
        o.pipDistance === null &&
        o.pointDistance === '75.0' &&
        o.effectiveLeverage === 400 &&
        o.estimatedMarginAccount === '220.00';
      return {
        passed,
        actualSummary: o
          ? `Lots: ${o.recommendedLots} | PipDist: ${String(o.pipDistance)} | PointDist: ${o.pointDistance} | EffLev: 1:${o.effectiveLeverage} | Margin: ${o.estimatedMarginAccount} USD`
          : 'No output produced',
      };
    },
  },
  {
    id: 'COMM-01',
    category: 'Commodities',
    testName: 'USOIL Short (1,000 bbl Contract, 1:200 Energy Margin Cap)',
    description:
      'Independent math: $10,000 × 1% = $100. Entry 70.500, SL 70.750 (0.250 × 1,000 = $250/lot) => 0.40 lots. Leverage 1:2000 capped to 1:200 => Margin = $28,200/200 = $141.00.',
    input: baseInput({
      instrumentId: 'USOIL',
      direction: 'short',
      accountBalance: '10000',
      riskPercent: '1',
      accountLeverage: 2000,
      entryPrice: '70.500',
      stopLossPrice: '70.750',
    }),
    expectedSummary:
      'Lots: 0.40 | Loss: 100.00 USD | EffLev: 1:200 | Margin: 141.00 USD',
    evaluate: (res) => {
      const o = res.output;
      const passed =
        res.valid &&
        o !== null &&
        o.recommendedLots === '0.40' &&
        o.finalEstimatedLossAtSlAccount === '100.00' &&
        o.effectiveLeverage === 200 &&
        o.estimatedMarginAccount === '141.00';
      return {
        passed,
        actualSummary: o
          ? `Lots: ${o.recommendedLots} | Loss: ${o.finalEstimatedLossAtSlAccount} USD | EffLev: 1:${o.effectiveLeverage} | Margin: ${o.estimatedMarginAccount} USD`
          : 'No output produced',
      };
    },
  },
  {
    id: 'FXCONV-01',
    category: 'Currency Conversion & Rounding',
    testName: 'EUR/USD on NGN Account (Manual 1600 Rate + Downward Volume Step)',
    description:
      'Independent math: 5,000,000 NGN × 1% = 50,000 NGN. 50 pips SL = $500/lot = 800,000 NGN/lot. Raw = 0.0625 -> floored to 0.06 lots. Final loss = 48,000.00 NGN (0.960%).',
    input: baseInput({
      accountBalance: '5000000',
      accountCurrency: 'NGN',
      riskPercent: '1',
      entryPrice: '1.08000',
      stopLossPrice: '1.07500',
      quoteToAccountRate: {
        fromCurrency: 'USD',
        toCurrency: 'NGN',
        rate: '1600',
        provider: 'Manual Desk Rate',
        sourceMode: 'manual',
        timestamp: '2026-12-06T00:00:00Z',
      },
    }),
    expectedSummary:
      'Raw: 0.0625 | Lots: 0.06 | Loss: 48000.00 NGN (0.960%)',
    evaluate: (res) => {
      const o = res.output;
      const passed =
        res.valid &&
        o !== null &&
        o.rawUnroundedLots === '0.0625' &&
        o.recommendedLots === '0.06' &&
        o.finalEstimatedLossAtSlAccount === '48000.00' &&
        o.actualRiskPercent === '0.960';
      return {
        passed,
        actualSummary: o
          ? `Raw: ${o.rawUnroundedLots} | Lots: ${o.recommendedLots} | Loss: ${o.finalEstimatedLossAtSlAccount} NGN (${o.actualRiskPercent}%)`
          : 'No output produced',
      };
    },
  },
  {
    id: 'COST-01',
    category: 'Trading Costs & Fixed Risk',
    testName: 'Exness Raw Spread (Fixed $150 Risk + Additive Spread + Slippage + $7 Comm)',
    description:
      'Independent math: 20 pips SL ($200/lot) + 2 ticks spread ($2/lot) + 1 tick slippage ($1/lot) + $7/lot round-turn comm = $210/lot. $150 / $210 = 0.7143 -> 0.71 lots; SL=$142, Spread=$1.42, Slip=$0.71, Comm=$4.97, Total=$149.10.',
    input: baseInput({
      accountTypeId: 'exness_raw_spread',
      riskMode: 'fixed',
      fixedRiskAmount: '150',
      entryPrice: '1.10000',
      stopLossPrice: '1.09800',
      spreadTicks: '2',
      spreadApplicationMode: 'additive_cost',
      slippageTicks: '1',
    }),
    expectedSummary:
      'Lots: 0.71 | Spread: 1.42 | Comm: 4.97 | Slip: 0.71 | TotalLoss: 149.10 USD',
    evaluate: (res) => {
      const o = res.output;
      const passed =
        res.valid &&
        o !== null &&
        o.recommendedLots === '0.71' &&
        o.estimatedSpreadCostAccount === '1.42' &&
        o.estimatedCommissionAccount === '4.97' &&
        o.estimatedSlippageCostAccount === '0.71' &&
        o.finalEstimatedLossAtSlAccount === '149.10';
      return {
        passed,
        actualSummary: o
          ? `Lots: ${o.recommendedLots} | Spread: ${o.estimatedSpreadCostAccount} | Comm: ${o.estimatedCommissionAccount} | Slip: ${o.estimatedSlippageCostAccount} | TotalLoss: ${o.finalEstimatedLossAtSlAccount} USD`
          : 'No output produced',
      };
    },
  },
  {
    id: 'COST-02',
    category: 'Anti-Double-Counting',
    testName: 'Spread Included in Entry/SL Mode (No Double Subtraction)',
    description:
      'Independent math: With spread mode = included_in_entry_sl, 2 ticks spread ($1.44) is reported for transparency without adding to $207/lot risk ($200 SL + $7 comm). $150/$207 = 0.7246 -> 0.72 lots, TotalLoss = $149.04.',
    input: baseInput({
      accountTypeId: 'exness_raw_spread',
      riskMode: 'fixed',
      fixedRiskAmount: '150',
      entryPrice: '1.10000',
      stopLossPrice: '1.09800',
      spreadTicks: '2',
      spreadApplicationMode: 'included_in_entry_sl',
      slippageTicks: '0',
    }),
    expectedSummary:
      'Lots: 0.72 | InfoSpread: 1.44 | Comm: 5.04 | TotalLoss: 149.04 USD',
    evaluate: (res) => {
      const o = res.output;
      const passed =
        res.valid &&
        o !== null &&
        o.recommendedLots === '0.72' &&
        o.estimatedSpreadCostAccount === '1.44' &&
        o.estimatedCommissionAccount === '5.04' &&
        o.finalEstimatedLossAtSlAccount === '149.04';
      return {
        passed,
        actualSummary: o
          ? `Lots: ${o.recommendedLots} | InfoSpread: ${o.estimatedSpreadCostAccount} | Comm: ${o.estimatedCommissionAccount} | TotalLoss: ${o.finalEstimatedLossAtSlAccount} USD`
          : 'No output produced',
      };
    },
  },
  {
    id: 'ROUND-01',
    category: 'Position Rounding',
    testName: 'Strict Floor Rounding (0.0196 Lots Floors to 0.01, Never 0.02)',
    description:
      'Independent math: $1,000 × 1% = $10 budget. 51 pips SL ($510/lot) => 10/510 = 0.0196 lots. Must floor to 0.01 lots ($5.10 loss), never round up to 0.02 ($10.20 > budget).',
    input: baseInput({
      accountBalance: '1000',
      riskPercent: '1',
      entryPrice: '1.10510',
      stopLossPrice: '1.10000',
    }),
    expectedSummary: 'Raw: 0.0196 | Lots: 0.01 | FinalLoss: 5.10 USD',
    evaluate: (res) => {
      const o = res.output;
      const passed =
        res.valid &&
        o !== null &&
        o.rawUnroundedLots === '0.0196' &&
        o.recommendedLots === '0.01' &&
        o.finalEstimatedLossAtSlAccount === '5.10';
      return {
        passed,
        actualSummary: o
          ? `Raw: ${o.rawUnroundedLots} | Lots: ${o.recommendedLots} | FinalLoss: ${o.finalEstimatedLossAtSlAccount} USD`
          : 'No output produced',
      };
    },
  },
  {
    id: 'ROUND-02',
    category: 'Position Rounding',
    testName: 'Below Minimum Volume Prevention (0.005 Lots < 0.01 Min)',
    description:
      'Independent math: $500 × 0.5% = $2.50 budget. 50 pips SL ($500/lot) => 0.005 lots < 0.01 minVolume. Must reject with BELOW_MINIMUM_VOLUME and 0.00 lots.',
    input: baseInput({
      accountBalance: '500',
      riskPercent: '0.5',
      entryPrice: '1.10500',
      stopLossPrice: '1.10000',
    }),
    expectedSummary:
      'valid: false | Lots: 0.00 | Issue: BELOW_MINIMUM_VOLUME',
    evaluate: (res) => {
      const hasCode = res.issues.some((i) => i.code === 'BELOW_MINIMUM_VOLUME');
      const passed =
        !res.valid &&
        res.output?.recommendedLots === '0.00' &&
        hasCode;
      return {
        passed,
        actualSummary: `valid: ${res.valid} | Lots: ${res.output?.recommendedLots ?? 'null'} | BELOW_MINIMUM_VOLUME: ${hasCode}`,
      };
    },
  },
  {
    id: 'MARGIN-01',
    category: 'Margin Validation',
    testName: 'Insufficient Margin Flagged When Margin > Balance',
    description:
      'Independent math: $100 balance, $90 risk, 10 pips SL => 0.90 lots ($99,000 notional). At 1:50 leverage, margin = $1,980.00 > $100 balance => INSUFFICIENT_MARGIN error.',
    input: baseInput({
      accountBalance: '100',
      accountLeverage: 50,
      riskMode: 'fixed',
      fixedRiskAmount: '90',
      entryPrice: '1.10000',
      stopLossPrice: '1.09900',
    }),
    expectedSummary:
      'valid: false | Margin: 1980.00 USD | Issue: INSUFFICIENT_MARGIN',
    evaluate: (res) => {
      const hasCode = res.issues.some((i) => i.code === 'INSUFFICIENT_MARGIN');
      const passed =
        !res.valid &&
        res.output?.estimatedMarginAccount === '1980.00' &&
        hasCode;
      return {
        passed,
        actualSummary: `valid: ${res.valid} | Margin: ${res.output?.estimatedMarginAccount ?? 'null'} USD | INSUFFICIENT_MARGIN: ${hasCode}`,
      };
    },
  },
  {
    id: 'GUARD-01',
    category: 'Specifications & Governance',
    testName: 'Unsupported Instrument Blocked (US30 on Standard Cent)',
    description:
      'US30 is unsupported on Exness Standard Cent; calculation must be prevented with UNSUPPORTED_BROKER_INSTRUMENT.',
    input: baseInput({
      accountTypeId: 'exness_standard_cent',
      platformId: 'MT4',
      instrumentId: 'US30',
      accountCurrency: 'USC',
      entryPrice: '44000',
      stopLossPrice: '43900',
    }),
    expectedSummary:
      'canCalculate: false | Issue: UNSUPPORTED_BROKER_INSTRUMENT',
    evaluate: (res) => {
      const hasCode = res.issues.some(
        (i) => i.code === 'UNSUPPORTED_BROKER_INSTRUMENT'
      );
      const passed = !res.canCalculate && res.output === null && hasCode;
      return {
        passed,
        actualSummary: `canCalculate: ${res.canCalculate} | UNSUPPORTED_BROKER_INSTRUMENT: ${hasCode}`,
      };
    },
  },
  {
    id: 'GUARD-02',
    category: 'Specifications & Governance',
    testName: 'Missing Specification Blocked (US2000)',
    description:
      'US2000 lacks a broker specification record; calculation must be prevented with MISSING_SPECIFICATION.',
    input: baseInput({
      instrumentId: 'US2000',
      entryPrice: '2200.00',
      stopLossPrice: '2180.00',
    }),
    expectedSummary: 'canCalculate: false | Issue: MISSING_SPECIFICATION',
    evaluate: (res) => {
      const hasCode = res.issues.some((i) => i.code === 'MISSING_SPECIFICATION');
      const passed = !res.canCalculate && res.output === null && hasCode;
      return {
        passed,
        actualSummary: `canCalculate: ${res.canCalculate} | MISSING_SPECIFICATION: ${hasCode}`,
      };
    },
  },
  {
    id: 'GUARD-03',
    category: 'Input & Rate Validation',
    testName: 'Invalid Long Stop-Loss & Missing Cross Conversion Rate Blocked',
    description:
      'Long trade with SL above Entry AND EUR/GBP on USD account without GBP->USD rate must both fail validation with explicit diagnostic codes.',
    input: baseInput({
      instrumentId: 'EUR/GBP',
      direction: 'long',
      entryPrice: '0.85000',
      stopLossPrice: '0.85500',
    }),
    expectedSummary:
      'canCalculate: false | INVALID_LONG_STOP_LOSS & MISSING_QUOTE_CONVERSION_RATE',
    evaluate: (res) => {
      const hasSl = res.issues.some((i) => i.code === 'INVALID_LONG_STOP_LOSS');
      const hasRate = res.issues.some(
        (i) => i.code === 'MISSING_QUOTE_CONVERSION_RATE'
      );
      const passed = !res.canCalculate && res.output === null && hasSl && hasRate;
      return {
        passed,
        actualSummary: `canCalculate: ${res.canCalculate} | INVALID_LONG_STOP_LOSS: ${hasSl} | MISSING_QUOTE_CONVERSION_RATE: ${hasRate}`,
      };
    },
  },
  {
    id: 'GUARD-04',
    category: 'Specifications & Governance',
    testName: 'Strict Verified-Only Mode Blocks Unverified Specs',
    description:
      'When strictVerifiedOnly is true, pending_verification specs must be blocked from calculating until verified with an authoritative source.',
    input: baseInput({
      strictVerifiedOnly: true,
    }),
    expectedSummary:
      'canCalculate: false | Issue: PENDING_VERIFICATION_SPECIFICATION (error)',
    evaluate: (res) => {
      const hasBlocking = res.issues.some(
        (i) =>
          i.code === 'PENDING_VERIFICATION_SPECIFICATION' &&
          i.severity === 'error'
      );
      const passed = !res.canCalculate && res.output === null && hasBlocking;
      return {
        passed,
        actualSummary: `canCalculate: ${res.canCalculate} | StrictBlockingError: ${hasBlocking}`,
      };
    },
  },
];

export function runVerificationSuite(
  specs: InstrumentSpecification[] = INITIAL_EXNESS_SPECS
): VerificationReport {
  const now = new Date().toISOString();
  const results: VerificationTestCaseResult[] = VERIFICATION_CASES.map((tc) => {
    const calcResult = calculatePositionSizing(
      tc.input,
      tc.specs ?? specs,
      now
    );
    const evaluation = tc.evaluate(calcResult);

    return {
      id: tc.id,
      category: tc.category,
      testName: tc.testName,
      description: tc.description,
      expectedSummary: tc.expectedSummary,
      actualSummary: evaluation.actualSummary,
      passed: evaluation.passed,
      specificationVersion: calcResult.specificationSnapshot.version,
      timestamp: now,
      details: evaluation.details,
    };
  });

  const passedTests = results.filter((r) => r.passed).length;
  return {
    generatedAt: now,
    engineVersion: ENGINE_VERSION,
    totalTests: results.length,
    passedTests,
    failedTests: results.length - passedTests,
    results,
  };
}
