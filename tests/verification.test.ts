import { describe, expect, it } from 'vitest';
import { calculatePositionSizing } from '../src/engine/calculator.ts';
import { INITIAL_EXNESS_SPECS } from '../src/registry/exnessSpecs.ts';
import { VERIFICATION_CASES } from '../src/verification/verificationSuite.ts';

describe('Pipstine Independent Verification Suite', () => {
  for (const tc of VERIFICATION_CASES) {
    it(`[${tc.id}] ${tc.testName}`, () => {
      const result = calculatePositionSizing(
        tc.input,
        tc.specs ?? INITIAL_EXNESS_SPECS,
        '2026-12-06T00:00:00Z'
      );
      const evaluation = tc.evaluate(result);
      expect(evaluation.passed, `${tc.expectedSummary} vs ${evaluation.actualSummary}`).toBe(
        true
      );
    });
  }
});

describe('Pipstine Additional Regression & Edge Case Tests', () => {
  it('Rejects negative or zero account balance', () => {
    const res = calculatePositionSizing(
      {
        brokerId: 'exness',
        accountTypeId: 'exness_standard',
        platformId: 'MT5',
        instrumentId: 'EUR/USD',
        direction: 'long',
        accountBalance: '0',
        accountCurrency: 'USD',
        accountLeverage: 500,
        riskMode: 'percentage',
        riskPercent: '1',
        fixedRiskAmount: '100',
        entryPrice: '1.08500',
        stopLossPrice: '1.08300',
        priceSourceMode: 'manual',
        spreadTicks: '0',
        spreadApplicationMode: 'additive_cost',
        slippageTicks: '0',
        strictVerifiedOnly: false,
      },
      INITIAL_EXNESS_SPECS
    );

    expect(res.canCalculate).toBe(false);
    expect(res.issues.some((i) => i.code === 'SCHEMA_VALIDATION_ERROR')).toBe(true);
  });

  it('Prevents short position when stop loss is below entry price', () => {
    const res = calculatePositionSizing(
      {
        brokerId: 'exness',
        accountTypeId: 'exness_pro',
        platformId: 'MT5',
        instrumentId: 'GBP/USD',
        direction: 'short',
        accountBalance: '10000',
        accountCurrency: 'USD',
        accountLeverage: 500,
        riskMode: 'percentage',
        riskPercent: '1',
        fixedRiskAmount: '100',
        entryPrice: '1.27000',
        stopLossPrice: '1.26500',
        priceSourceMode: 'manual',
        spreadTicks: '0',
        spreadApplicationMode: 'additive_cost',
        slippageTicks: '0',
        strictVerifiedOnly: false,
      },
      INITIAL_EXNESS_SPECS
    );

    expect(res.canCalculate).toBe(false);
    expect(res.issues.some((i) => i.code === 'INVALID_SHORT_STOP_LOSS')).toBe(true);
  });

  it('Handles Exness Zero account distinct per-instrument commission in non-USD account with conversion', () => {
    // Exness Zero EUR/USD commission = $2.25/side = $4.50 round-turn USD/lot
    // Account = EUR, Balance = 10,000 EUR, Risk = 1% = 100 EUR
    // EUR/USD Entry = 1.10000, SL = 1.09500 (50 pips -> $500 USD/lot)
    // Conversion USD -> EUR = 0.90 (1 USD = 0.90 EUR)
    // SL loss/lot in EUR = 500 * 0.90 = 450 EUR/lot
    // Comm/lot in EUR = 4.50 * 0.90 = 4.05 EUR/lot
    // Total risk/lot = 454.05 EUR/lot
    // Raw lots = 100 / 454.05 = 0.22024... -> floored to 0.22 lots
    // Final loss = 0.22 * 454.05 = 99.891 -> 99.89 EUR
    const res = calculatePositionSizing(
      {
        brokerId: 'exness',
        accountTypeId: 'exness_zero',
        platformId: 'MT5',
        instrumentId: 'EUR/USD',
        direction: 'long',
        accountBalance: '10000',
        accountCurrency: 'EUR',
        accountLeverage: 500,
        riskMode: 'percentage',
        riskPercent: '1',
        fixedRiskAmount: '100',
        entryPrice: '1.10000',
        stopLossPrice: '1.09500',
        priceSourceMode: 'manual',
        spreadTicks: '0',
        spreadApplicationMode: 'additive_cost',
        slippageTicks: '0',
        quoteToAccountRate: {
          fromCurrency: 'USD',
          toCurrency: 'EUR',
          rate: '0.90',
          provider: 'Manual ECB reference',
          sourceMode: 'manual',
          timestamp: '2026-12-06T00:00:00Z',
        },
        strictVerifiedOnly: false,
      },
      INITIAL_EXNESS_SPECS
    );

    expect(res.valid).toBe(true);
    expect(res.output?.recommendedLots).toBe('0.22');
    expect(res.output?.estimatedCommissionAccount).toBe('0.89'); // 0.22 * 4.05 = 0.891 -> 0.89
    expect(res.output?.actualSlLossOnlyAccount).toBe('99.00'); // 0.22 * 450 = 99.00
    expect(res.output?.finalEstimatedLossAtSlAccount).toBe('99.89');
  });

  it('Flags outdated specifications in non-strict mode and blocks them in strict mode', () => {
    // AUD/JPY on Standard Cent is marked outdated
    const nonStrict = calculatePositionSizing(
      {
        brokerId: 'exness',
        accountTypeId: 'exness_standard_cent',
        platformId: 'MT4',
        instrumentId: 'AUD/JPY',
        direction: 'long',
        accountBalance: '10000',
        accountCurrency: 'USC',
        accountLeverage: 500,
        riskMode: 'percentage',
        riskPercent: '1',
        fixedRiskAmount: '100',
        entryPrice: '98.000',
        stopLossPrice: '97.500',
        priceSourceMode: 'manual',
        spreadTicks: '0',
        spreadApplicationMode: 'additive_cost',
        slippageTicks: '0',
        quoteToAccountRate: {
          fromCurrency: 'JPY',
          toCurrency: 'USC',
          rate: '0.666667',
          provider: 'Manual JPY->USC',
          sourceMode: 'manual',
          timestamp: '2026-12-06T00:00:00Z',
        },
        strictVerifiedOnly: false,
      },
      INITIAL_EXNESS_SPECS
    );

    expect(nonStrict.canCalculate).toBe(true);
    expect(
      nonStrict.issues.some(
        (i) => i.code === 'OUTDATED_SPECIFICATION' && i.severity === 'warning'
      )
    ).toBe(true);

    const strict = calculatePositionSizing(
      {
        brokerId: 'exness',
        accountTypeId: 'exness_standard_cent',
        platformId: 'MT4',
        instrumentId: 'AUD/JPY',
        direction: 'long',
        accountBalance: '10000',
        accountCurrency: 'USC',
        accountLeverage: 500,
        riskMode: 'percentage',
        riskPercent: '1',
        fixedRiskAmount: '100',
        entryPrice: '98.000',
        stopLossPrice: '97.500',
        priceSourceMode: 'manual',
        spreadTicks: '0',
        spreadApplicationMode: 'additive_cost',
        slippageTicks: '0',
        quoteToAccountRate: {
          fromCurrency: 'JPY',
          toCurrency: 'USC',
          rate: '0.666667',
          provider: 'Manual JPY->USC',
          sourceMode: 'manual',
          timestamp: '2026-12-06T00:00:00Z',
        },
        strictVerifiedOnly: true,
      },
      INITIAL_EXNESS_SPECS
    );

    expect(strict.canCalculate).toBe(false);
    expect(
      strict.issues.some(
        (i) => i.code === 'OUTDATED_SPECIFICATION' && i.severity === 'error'
      )
    ).toBe(true);
  });

  it('Allows calculation in strictVerifiedOnly mode once specification is verified with source', () => {
    const modifiedSpecs = INITIAL_EXNESS_SPECS.map((s) =>
      s.id === 'exness:exness_standard:EUR/USD'
        ? {
            ...s,
            status: 'verified' as const,
            source: 'Exness Official Contract Specifications PDF',
            lastCheckedAt: '2026-12-06T12:00:00Z',
            version: 'verified-2026-12-06',
          }
        : s
    );

    const res = calculatePositionSizing(
      {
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
        priceSourceMode: 'manual',
        spreadTicks: '0',
        spreadApplicationMode: 'additive_cost',
        slippageTicks: '0',
        strictVerifiedOnly: true,
      },
      modifiedSpecs
    );

    expect(res.valid).toBe(true);
    expect(res.output?.recommendedLots).toBe('0.50');
  });
});
