import { describe, expect, it } from 'vitest';
import { LotCalculationInput } from '../src/domain/types.ts';
import { calculateLotSize } from '../src/engine/calculator.ts';
import { INSTRUMENT_REGISTRY } from '../src/registry/instruments.ts';

function makeInput(
  overrides: Partial<LotCalculationInput> = {}
): LotCalculationInput {
  return {
    accountBalance: '10000',
    accountCurrency: 'USD',
    instrumentId: 'EUR/USD',
    direction: 'buy',
    entryPrice: '1.08500',
    stopLossPrice: '1.08300',
    takeProfitPrice: '',
    riskMode: 'percentage',
    riskPercent: '1',
    fixedRiskAmount: '100',
    quoteToAccountRate: null,
    confirmedSpecs: null,
    ...overrides,
  };
}

describe('Pipstine Lot Size Calculation & Transparency Engine', () => {
  it('Calculates Buy EUR/USD and labels standard 100,000-unit FX assumptions as Estimated', () => {
    // Independent math: $10,000 * 1% = $100. 20 pips SL ($200/lot) -> 0.50 lots.
    // 60 pips TP -> 3.00 R:R. USD->USD rate = 1 (Verified). Contract/pip/step = Estimated.
    const res = calculateLotSize(
      makeInput({
        takeProfitPrice: '1.09100',
      })
    );

    expect(res.valid).toBe(true);
    expect(res.output?.recommendedLots).toBe('0.50');
    expect(res.output?.moneyAtRisk).toBe('100.00');
    expect(res.output?.actualRiskPercent).toBe('1.00');
    expect(res.output?.stopLossPips).toBe('20.0');
    expect(res.output?.takeProfitPips).toBe('60.0');
    expect(res.output?.riskRewardRatio).toBe('3.00');
    expect(res.output?.transparency.contractSizeUsed).toBe('100000 EUR/lot');
    expect(res.output?.transparency.contractSizeProvenance).toBe('Estimated');
    expect(res.output?.transparency.pipSizeProvenance).toBe('Estimated');
    expect(res.output?.transparency.volumeStepProvenance).toBe('Estimated');
    expect(res.output?.transparency.conversionRateProvenance).toBe('Verified');
    expect(res.issues.some((i) => i.code === 'STANDARD_FX_ASSUMPTION')).toBe(true);
  });

  it('Blocks unconfirmed XAU/USD with exact verification-required message', () => {
    const res = calculateLotSize(
      makeInput({
        instrumentId: 'XAU/USD',
        entryPrice: '2650.00',
        stopLossPrice: '2642.50',
        confirmedSpecs: null,
      })
    );

    expect(res.canCalculate).toBe(false);
    expect(res.output).toBeNull();
    expect(res.issues.some((i) => i.code === 'GOLD_SPECS_UNVERIFIED')).toBe(true);
    expect(
      res.issues.some(
        (i) =>
          i.message ===
          'Gold calculation unavailable: contract specifications require verification.'
      )
    ).toBe(true);
  });

  it('Blocks XAU/USD when fields are filled but confirmation checkbox is false', () => {
    const res = calculateLotSize(
      makeInput({
        instrumentId: 'XAU/USD',
        entryPrice: '2650.00',
        stopLossPrice: '2642.50',
        confirmedSpecs: {
          contractSize: '100',
          pipSize: '0.10',
          tickSize: '0.01',
          volumeStep: '0.01',
          minVolume: '0.01',
          confirmed: false,
        },
      })
    );

    expect(res.canCalculate).toBe(false);
    expect(
      res.issues.some(
        (i) =>
          i.message ===
          'Gold calculation unavailable: contract specifications require verification.'
      )
    ).toBe(true);
  });

  it('Enables XAU/USD when specs are confirmed (100 oz contract and 10 oz mini contract)', () => {
    // Case A: 100 oz contract, $0.10 pip, $7.50 SL = 75 pips -> $750/lot. $300 / $750 = 0.40 lots.
    const res100 = calculateLotSize(
      makeInput({
        accountBalance: '20000',
        instrumentId: 'XAU/USD',
        riskPercent: '1.5',
        entryPrice: '2650.00',
        stopLossPrice: '2642.50',
        takeProfitPrice: '2672.50',
        confirmedSpecs: {
          contractSize: '100',
          pipSize: '0.10',
          tickSize: '0.01',
          volumeStep: '0.01',
          minVolume: '0.01',
          confirmed: true,
        },
      })
    );

    expect(res100.valid).toBe(true);
    expect(res100.output?.recommendedLots).toBe('0.40');
    expect(res100.output?.moneyAtRisk).toBe('300.00');
    expect(res100.output?.stopLossPips).toBe('75.0');
    expect(res100.output?.pipValuePerLotAccount).toBe('10.0000');
    expect(res100.output?.transparency.contractSizeProvenance).toBe('User-confirmed');

    // Case B: Non-standard 10 oz contract, $0.01 pip, $7.50 SL = 750 pips -> $75/lot. $300 / $75 = 4.00 lots.
    const res10 = calculateLotSize(
      makeInput({
        accountBalance: '20000',
        instrumentId: 'XAU/USD',
        riskPercent: '1.5',
        entryPrice: '2650.00',
        stopLossPrice: '2642.50',
        confirmedSpecs: {
          contractSize: '10',
          pipSize: '0.01',
          tickSize: '0.01',
          volumeStep: '0.01',
          minVolume: '0.01',
          confirmed: true,
        },
      })
    );

    expect(res10.valid).toBe(true);
    expect(res10.output?.recommendedLots).toBe('4.00');
    expect(res10.output?.stopLossPips).toBe('750.0');
    expect(res10.output?.pipValuePerLotAccount).toBe('0.1000');
  });

  it('Calculates USD/JPY Sell with entry-derived Quote->Base rate and exact rounding', () => {
    const res = calculateLotSize(
      makeInput({
        accountBalance: '5000',
        instrumentId: 'USD/JPY',
        direction: 'sell',
        riskPercent: '2',
        entryPrice: '150.000',
        stopLossPrice: '150.500',
      })
    );

    expect(res.valid).toBe(true);
    expect(res.output?.recommendedLots).toBe('0.30');
    expect(res.output?.moneyAtRisk).toBe('100.00');
    expect(res.output?.pipValuePerLotAccount).toBe('6.6667');
    expect(res.output?.transparency.accountDiffersFromQuoteCurrency).toBe(true);
    expect(res.output?.transparency.conversionRateProvenance).toBe('Verified');
  });

  it('Labels delayed ECB reference rates as Estimated (not live) with source and timestamp', () => {
    // EUR/GBP SL 25 pips = £250/lot. Delayed ECB GBP->USD = 1.25 -> $312.50/lot. $100 / $312.50 = 0.32 lots.
    const res = calculateLotSize(
      makeInput({
        instrumentId: 'EUR/GBP',
        entryPrice: '0.85000',
        stopLossPrice: '0.84750',
        quoteToAccountRate: {
          fromCurrency: 'GBP',
          toCurrency: 'USD',
          rate: '1.25',
          provider: 'Delayed ECB Reference Rate via Frankfurter (date: 2026-12-04 — not live)',
          sourceMode: 'delayed_api',
          timestamp: '2026-12-06T12:00:00Z',
        },
      })
    );

    expect(res.valid).toBe(true);
    expect(res.output?.recommendedLots).toBe('0.32');
    expect(res.output?.transparency.conversionRateProvenance).toBe('Estimated');
    expect(res.output?.transparency.conversionRateSource).toContain('Delayed ECB');
    expect(res.output?.transparency.conversionRateTimestamp).toBe('2026-12-06T12:00:00Z');
    expect(res.issues.some((i) => i.code === 'DELAYED_CONVERSION_RATE')).toBe(true);
  });

  it('Requires manual/verified rate for NGN and labels manual rate as User-provided estimate', () => {
    const missingNgn = calculateLotSize(
      makeInput({
        accountCurrency: 'NGN',
        quoteToAccountRate: null,
      })
    );
    expect(missingNgn.canCalculate).toBe(false);
    expect(missingNgn.issues.some((i) => i.code === 'MISSING_CONVERSION_RATE')).toBe(true);

    // 5,000,000 NGN * 1% = 50,000 NGN budget. 50 pips SL ($500) * 1600 = 800,000 NGN/lot.
    // Raw = 0.0625 -> floored to 0.06 lots -> 48,000.00 NGN (never exceeds 50,000 NGN budget).
    const withManualNgn = calculateLotSize(
      makeInput({
        accountBalance: '5000000',
        accountCurrency: 'NGN',
        riskPercent: '1',
        entryPrice: '1.08000',
        stopLossPrice: '1.07500',
        quoteToAccountRate: {
          fromCurrency: 'USD',
          toCurrency: 'NGN',
          rate: '1600',
          provider: 'User-provided estimate',
          sourceMode: 'manual',
          timestamp: '2026-12-06T13:00:00Z',
        },
      })
    );

    expect(withManualNgn.valid).toBe(true);
    expect(withManualNgn.output?.recommendedLots).toBe('0.06');
    expect(withManualNgn.output?.moneyAtRisk).toBe('48000.00');
    expect(
      Number(withManualNgn.output?.moneyAtRisk) <=
        Number(withManualNgn.output?.requestedRiskBudget)
    ).toBe(true);
    expect(withManualNgn.output?.transparency.conversionRateProvenance).toBe(
      'User-provided estimate'
    );
    expect(withManualNgn.issues.some((i) => i.code === 'MANUAL_CONVERSION_RATE')).toBe(
      true
    );
  });

  it('Never exceeds selected risk budget after downward volume-step rounding', () => {
    const scenarios = [
      makeInput({
        accountBalance: '1000',
        riskPercent: '1',
        entryPrice: '1.10510',
        stopLossPrice: '1.10000',
      }),
      makeInput({
        accountBalance: '3333.33',
        riskPercent: '1.5',
        entryPrice: '1.08735',
        stopLossPrice: '1.08412',
      }),
      makeInput({
        accountBalance: '7500',
        instrumentId: 'USD/JPY',
        direction: 'sell',
        riskPercent: '1',
        entryPrice: '151.234',
        stopLossPrice: '151.901',
      }),
    ];

    for (const scenario of scenarios) {
      const res = calculateLotSize(scenario);
      expect(res.valid).toBe(true);
      expect(
        Number(res.output!.moneyAtRisk) <= Number(res.output!.requestedRiskBudget)
      ).toBe(true);
    }
  });

  it('Blocks calculation below minimum 0.01 volume and on invalid inputs', () => {
    const belowMin = calculateLotSize(
      makeInput({
        accountBalance: '500',
        riskPercent: '0.5',
        entryPrice: '1.10500',
        stopLossPrice: '1.10000',
      })
    );
    expect(belowMin.valid).toBe(false);
    expect(belowMin.issues.some((i) => i.code === 'BELOW_MINIMUM_VOLUME')).toBe(true);

    const zeroBalance = calculateLotSize(makeInput({ accountBalance: '0' }));
    expect(zeroBalance.canCalculate).toBe(false);

    const badSl = calculateLotSize(
      makeInput({
        direction: 'buy',
        entryPrice: '1.08500',
        stopLossPrice: '1.08900',
      })
    );
    expect(badSl.canCalculate).toBe(false);
    expect(badSl.issues.some((i) => i.code === 'INVALID_BUY_STOP_LOSS')).toBe(true);
  });

  it('Blocks calculation when registry entry has missing contract specifications', () => {
    const customList = [
      ...INSTRUMENT_REGISTRY,
      {
        id: 'TEST/USD',
        displayName: 'Missing Spec Test',
        category: 'cross' as const,
        baseCurrency: 'TEST',
        quoteCurrency: 'USD',
        priceDecimals: 5,
        contractSize: null,
        pipSize: null,
        tickSize: null,
        minVolume: null,
        maxVolume: null,
        volumeStep: null,
        volumePrecision: 2,
        verificationState: 'missing' as const,
        specificationNote: 'Missing',
      },
    ];

    const res = calculateLotSize(
      makeInput({
        instrumentId: 'TEST/USD',
      }),
      customList
    );

    expect(res.canCalculate).toBe(false);
    expect(res.issues.some((i) => i.code === 'MISSING_SPECIFICATION')).toBe(true);
  });
});
