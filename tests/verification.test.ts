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
    ...overrides,
  };
}

describe('Pipstine Lot Size Calculation Engine', () => {
  it('Calculates Buy EUR/USD with percentage risk and Take Profit', () => {
    // $10,000 * 1% = $100 risk. 20 pips SL = $200/lot -> 0.50 lots. 60 pips TP -> 3.00 R:R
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
    expect(res.output?.pipValuePerLotAccount).toBe('10.0000');
  });

  it('Calculates Sell GBP/USD with fixed monetary risk', () => {
    // Fixed $150 risk. Entry 1.27000, SL 1.27300 (30 pips = $300/lot). 150 / 300 = 0.50 lots.
    // TP 1.26250 (75 pips) -> R:R = 75 / 30 = 2.50
    const res = calculateLotSize(
      makeInput({
        instrumentId: 'GBP/USD',
        direction: 'sell',
        riskMode: 'fixed',
        fixedRiskAmount: '150',
        entryPrice: '1.27000',
        stopLossPrice: '1.27300',
        takeProfitPrice: '1.26250',
      })
    );

    expect(res.valid).toBe(true);
    expect(res.output?.recommendedLots).toBe('0.50');
    expect(res.output?.moneyAtRisk).toBe('150.00');
    expect(res.output?.actualRiskPercent).toBe('1.50');
    expect(res.output?.stopLossPips).toBe('30.0');
    expect(res.output?.takeProfitPips).toBe('75.0');
    expect(res.output?.riskRewardRatio).toBe('2.50');
  });

  it('Calculates USD/JPY Sell using derived Quote->Base conversion (1 / entryPrice)', () => {
    // $5,000 * 2% = $100. Entry 150.000, SL 150.500 (50 pips).
    // Pip val/lot = 100,000 * 0.01 / 150 = $6.6667. Loss/lot = $333.3333... -> 0.30 lots exact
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
    expect(res.output?.stopLossPips).toBe('50.0');
    expect(res.output?.pipValuePerLotAccount).toBe('6.6667');
  });

  it('Calculates Gold (XAU/USD) with 100 oz contract and $0.10 pip convention', () => {
    // $20,000 * 1.5% = $300. Entry 2650.00, SL 2642.50 ($7.50 move = 75 pips).
    // Loss/lot = 7.50 * 100 = $750 -> 0.40 lots, $10.00/pip per lot.
    const res = calculateLotSize(
      makeInput({
        accountBalance: '20000',
        instrumentId: 'XAU/USD',
        riskPercent: '1.5',
        entryPrice: '2650.00',
        stopLossPrice: '2642.50',
        takeProfitPrice: '2672.50',
      })
    );

    expect(res.valid).toBe(true);
    expect(res.output?.recommendedLots).toBe('0.40');
    expect(res.output?.moneyAtRisk).toBe('300.00');
    expect(res.output?.stopLossPips).toBe('75.0');
    expect(res.output?.takeProfitPips).toBe('225.0');
    expect(res.output?.riskRewardRatio).toBe('3.00');
    expect(res.output?.pipValuePerLotAccount).toBe('10.0000');
    expect(
      res.issues.some((i) => i.code === 'UNVERIFIED_VENUE_SPECIFICATION')
    ).toBe(true);
  });

  it('Converts EUR/USD into NGN account and rounds DOWN strictly', () => {
    // 5,000,000 NGN * 1% = 50,000 NGN. 50 pips SL ($500/lot) * 1600 = 800,000 NGN/lot.
    // Raw = 0.0625 -> floors to 0.06 lots. Final risk = 48,000.00 NGN (0.96%).
    const res = calculateLotSize(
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
          provider: 'Manual input',
          sourceMode: 'manual',
          timestamp: '2026-12-06T00:00:00Z',
        },
      })
    );

    expect(res.valid).toBe(true);
    expect(res.output?.rawUnroundedLots).toBe('0.0625');
    expect(res.output?.recommendedLots).toBe('0.06');
    expect(res.output?.moneyAtRisk).toBe('48000.00');
    expect(res.output?.actualRiskPercent).toBe('0.96');
  });

  it('Calculates cross pair EUR/GBP on USD account using supplied GBP->USD rate', () => {
    // $10,000 * 1% = $100. EUR/GBP SL = 25 pips = £250/lot.
    // With GBP/USD = 1.25 -> $312.50/lot -> 100 / 312.50 = 0.32 lots.
    const res = calculateLotSize(
      makeInput({
        instrumentId: 'EUR/GBP',
        entryPrice: '0.85000',
        stopLossPrice: '0.84750',
        quoteToAccountRate: {
          fromCurrency: 'GBP',
          toCurrency: 'USD',
          rate: '1.25',
          provider: 'Manual input',
          sourceMode: 'manual',
          timestamp: '2026-12-06T00:00:00Z',
        },
      })
    );

    expect(res.valid).toBe(true);
    expect(res.output?.recommendedLots).toBe('0.32');
    expect(res.output?.moneyAtRisk).toBe('100.00');
    expect(res.output?.pipValuePerLotAccount).toBe('12.5000');
  });

  it('Never rounds lot size upward above risk budget (0.0196 -> 0.01)', () => {
    const res = calculateLotSize(
      makeInput({
        accountBalance: '1000',
        riskPercent: '1',
        entryPrice: '1.10510',
        stopLossPrice: '1.10000',
      })
    );

    expect(res.valid).toBe(true);
    expect(res.output?.rawUnroundedLots).toBe('0.0196');
    expect(res.output?.recommendedLots).toBe('0.01');
    expect(res.output?.moneyAtRisk).toBe('5.10');
  });

  it('Blocks calculation below 0.01 minimum lot size instead of rounding up', () => {
    const res = calculateLotSize(
      makeInput({
        accountBalance: '500',
        riskPercent: '0.5',
        entryPrice: '1.10500',
        stopLossPrice: '1.10000',
      })
    );

    expect(res.valid).toBe(false);
    expect(res.output?.recommendedLots).toBe('0.00');
    expect(res.issues.some((i) => i.code === 'BELOW_MINIMUM_VOLUME')).toBe(true);
  });

  it('Rejects invalid stop-loss direction for Buy and Sell trades', () => {
    const buyBadSl = calculateLotSize(
      makeInput({
        direction: 'buy',
        entryPrice: '1.08500',
        stopLossPrice: '1.08700',
      })
    );
    expect(buyBadSl.canCalculate).toBe(false);
    expect(buyBadSl.issues.some((i) => i.code === 'INVALID_BUY_STOP_LOSS')).toBe(true);

    const sellBadSl = calculateLotSize(
      makeInput({
        direction: 'sell',
        entryPrice: '1.08500',
        stopLossPrice: '1.08200',
      })
    );
    expect(sellBadSl.canCalculate).toBe(false);
    expect(sellBadSl.issues.some((i) => i.code === 'INVALID_SELL_STOP_LOSS')).toBe(true);
  });

  it('Rejects zero or negative account balance', () => {
    const zeroRes = calculateLotSize(makeInput({ accountBalance: '0' }));
    const negRes = calculateLotSize(makeInput({ accountBalance: '-500' }));

    expect(zeroRes.canCalculate).toBe(false);
    expect(negRes.canCalculate).toBe(false);
  });

  it('Blocks calculation when required currency conversion rate is missing', () => {
    const res = calculateLotSize(
      makeInput({
        accountCurrency: 'NGN',
        quoteToAccountRate: null,
      })
    );

    expect(res.canCalculate).toBe(false);
    expect(res.issues.some((i) => i.code === 'MISSING_CONVERSION_RATE')).toBe(true);
  });

  it('Blocks calculation when instrument specifications are missing', () => {
    const customList = [
      ...INSTRUMENT_REGISTRY,
      {
        id: 'BTC/USD',
        displayName: 'Bitcoin / US Dollar',
        category: 'cross' as const,
        baseCurrency: 'BTC',
        quoteCurrency: 'USD',
        priceDecimals: 2,
        contractSize: null,
        pipSize: null,
        tickSize: null,
        minVolume: null,
        maxVolume: null,
        volumeStep: null,
        volumePrecision: 2,
        verificationState: 'missing' as const,
        specificationNote: 'Missing contract spec',
      },
    ];

    const res = calculateLotSize(
      makeInput({
        instrumentId: 'BTC/USD',
        entryPrice: '90000',
        stopLossPrice: '89000',
      }),
      customList
    );

    expect(res.canCalculate).toBe(false);
    expect(res.issues.some((i) => i.code === 'MISSING_SPECIFICATION')).toBe(true);
  });
});
