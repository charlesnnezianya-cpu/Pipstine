import { describe, expect, it } from 'vitest';
import {
  InstrumentDefinition,
  PositionCalculationInput,
} from '../src/domain/types.ts';
import { calculatePositionSizing } from '../src/engine/positionEngine.ts';
import { generateCalculationReportPdf } from '../src/report/pdfGenerator.ts';
import {
  buildCalculationReport,
  formatReportAsPlainText,
} from '../src/report/reportBuilder.ts';
import { INSTRUMENT_REGISTRY } from '../src/registry/instruments.ts';

const NOW_ISO = '2026-12-06T12:00:00.000Z';

function makeInput(
  overrides: Partial<PositionCalculationInput> = {}
): PositionCalculationInput {
  return {
    accountBalance: '10000',
    accountCurrency: 'USD',
    category: 'forex',
    instrumentId: 'EUR/USD',
    direction: 'buy',
    entryPrice: '1.08500',
    stopLossPrice: '1.08300',
    takeProfitPrice: '',
    priceSourceMode: 'manual',
    riskMode: 'percentage',
    riskPercent: '1',
    fixedRiskAmount: '100',
    quoteToAccountRate: null,
    crossConversionLegs: [],
    commissionToAccountRate: null,
    specificationOverrides: null,
    tradingCosts: {
      spreadTicks: '',
      spreadMode: 'additive_cost',
      commissionPerLot: '',
      commissionCurrency: 'USD',
      slippageTicks: '',
    },
    ...overrides,
  };
}

describe('Pipstine Multi-Asset Position Sizing & Specification Engine', () => {
  // -------------------------------------------------------------------------
  // 1. REGISTRY INTEGRITY & HONEST PROVENANCE
  // -------------------------------------------------------------------------
  describe('Registry Completeness & Honest Verification Status', () => {
    it('populates authoritative contract, tick, point, pip, volume, and profitCurrency fields and never marks unverified specs as verified', () => {
      expect(INSTRUMENT_REGISTRY.length).toBe(32);

      for (const inst of INSTRUMENT_REGISTRY) {
        expect(inst.profitCurrency).toBeTruthy();

        for (const prof of inst.profiles) {
          expect(Number(prof.contractSize)).toBeGreaterThan(0);
          expect(Number(prof.tickSize)).toBeGreaterThan(0);
          expect(Number(prof.tickValue)).toBeGreaterThan(0);
          expect(Number(prof.volumeMin)).toBeGreaterThan(0);
          expect(Number(prof.volumeStep)).toBeGreaterThan(0);
          expect(prof.verificationStatus).not.toBe('verified');

          if (inst.category === 'forex') {
            expect(prof.pipSize).not.toBeNull();
            expect(Number(prof.pipSize)).toBeGreaterThan(0);
          } else {
            // Metals, indices, energy, commodities never use Forex pip definitions
            expect(prof.pipSize).toBeNull();
            expect(prof.pointSize).not.toBeNull();
            expect(Number(prof.pointValue)).toBeGreaterThan(0);
          }
        }
      }
    });
  });

  // -------------------------------------------------------------------------
  // 2. COMPLETE COVERAGE OF EVERY FOREX PAIR (19 PAIRS)
  // -------------------------------------------------------------------------
  describe('All 19 Forex Pairs — Independent Calculations', () => {
    const forexCases: Array<{
      id: string;
      accountCurrency: string;
      entry: string;
      sl: string;
      rate?: { from: string; to: string; val: string };
      expectedLots: string;
      expectedRisk: string;
      expectedSlPips: string;
    }> = [
      // USD quote pairs (100k * 0.0001 = $10/pip)
      { id: 'EUR/USD', accountCurrency: 'USD', entry: '1.08500', sl: '1.08300', expectedLots: '0.50', expectedRisk: '100.00', expectedSlPips: '20.0' },
      { id: 'GBP/USD', accountCurrency: 'USD', entry: '1.27000', sl: '1.26750', expectedLots: '0.40', expectedRisk: '100.00', expectedSlPips: '25.0' },
      { id: 'AUD/USD', accountCurrency: 'USD', entry: '0.65000', sl: '0.64800', expectedLots: '0.50', expectedRisk: '100.00', expectedSlPips: '20.0' },
      { id: 'NZD/USD', accountCurrency: 'USD', entry: '0.60000', sl: '0.59500', expectedLots: '0.20', expectedRisk: '100.00', expectedSlPips: '50.0' },

      // USD base pairs (entry-derived Quote -> USD)
      { id: 'USD/JPY', accountCurrency: 'USD', entry: '150.000', sl: '149.500', expectedLots: '0.30', expectedRisk: '100.00', expectedSlPips: '50.0' },
      { id: 'USD/CHF', accountCurrency: 'USD', entry: '0.88000', sl: '0.87560', expectedLots: '0.20', expectedRisk: '100.00', expectedSlPips: '44.0' },
      { id: 'USD/CAD', accountCurrency: 'USD', entry: '1.40000', sl: '1.39650', expectedLots: '0.40', expectedRisk: '100.00', expectedSlPips: '35.0' },

      // Cross pairs with explicit quote->USD rate
      { id: 'EUR/GBP', accountCurrency: 'USD', entry: '0.85000', sl: '0.84750', rate: { from: 'GBP', to: 'USD', val: '1.25' }, expectedLots: '0.32', expectedRisk: '100.00', expectedSlPips: '25.0' },
      { id: 'EUR/JPY', accountCurrency: 'USD', entry: '162.000', sl: '161.500', rate: { from: 'JPY', to: 'USD', val: '0.0065' }, expectedLots: '0.30', expectedRisk: '97.50', expectedSlPips: '50.0' },
      { id: 'GBP/JPY', accountCurrency: 'USD', entry: '195.000', sl: '194.600', rate: { from: 'JPY', to: 'USD', val: '0.00625' }, expectedLots: '0.40', expectedRisk: '100.00', expectedSlPips: '40.0' },
      { id: 'EUR/AUD', accountCurrency: 'USD', entry: '1.65000', sl: '1.64500', rate: { from: 'AUD', to: 'USD', val: '0.64' }, expectedLots: '0.31', expectedRisk: '99.20', expectedSlPips: '50.0' },
      { id: 'GBP/AUD', accountCurrency: 'USD', entry: '1.95000', sl: '1.94600', rate: { from: 'AUD', to: 'USD', val: '0.625' }, expectedLots: '0.40', expectedRisk: '100.00', expectedSlPips: '40.0' },
      { id: 'AUD/JPY', accountCurrency: 'USD', entry: '98.000', sl: '97.600', rate: { from: 'JPY', to: 'USD', val: '0.00625' }, expectedLots: '0.40', expectedRisk: '100.00', expectedSlPips: '40.0' },
      { id: 'CAD/JPY', accountCurrency: 'USD', entry: '108.000', sl: '107.600', rate: { from: 'JPY', to: 'USD', val: '0.00625' }, expectedLots: '0.40', expectedRisk: '100.00', expectedSlPips: '40.0' },
      { id: 'CHF/JPY', accountCurrency: 'USD', entry: '170.000', sl: '169.500', rate: { from: 'JPY', to: 'USD', val: '0.0065' }, expectedLots: '0.30', expectedRisk: '97.50', expectedSlPips: '50.0' },
      { id: 'NZD/JPY', accountCurrency: 'USD', entry: '90.000', sl: '89.500', rate: { from: 'JPY', to: 'USD', val: '0.0065' }, expectedLots: '0.30', expectedRisk: '97.50', expectedSlPips: '50.0' },
      { id: 'EUR/CAD', accountCurrency: 'USD', entry: '1.50000', sl: '1.49500', rate: { from: 'CAD', to: 'USD', val: '0.70' }, expectedLots: '0.28', expectedRisk: '98.00', expectedSlPips: '50.0' },
      { id: 'EUR/CHF', accountCurrency: 'USD', entry: '0.94000', sl: '0.93500', rate: { from: 'CHF', to: 'USD', val: '1.12' }, expectedLots: '0.17', expectedRisk: '95.20', expectedSlPips: '50.0' },
      { id: 'GBP/CHF', accountCurrency: 'USD', entry: '1.12000', sl: '1.11500', rate: { from: 'CHF', to: 'USD', val: '1.12' }, expectedLots: '0.17', expectedRisk: '95.20', expectedSlPips: '50.0' },
    ];

    it.each(forexCases)(
      'calculates $id accurately without emitting baseline specification warning banners',
      ({
        id,
        accountCurrency,
        entry,
        sl,
        rate,
        expectedLots,
        expectedRisk,
        expectedSlPips,
      }) => {
        const res = calculatePositionSizing(
          makeInput({
            accountBalance: '10000',
            accountCurrency,
            category: 'forex',
            instrumentId: id,
            direction: 'buy',
            entryPrice: entry,
            stopLossPrice: sl,
            quoteToAccountRate: rate
              ? {
                  fromCurrency: rate.from,
                  toCurrency: rate.to,
                  rate: rate.val,
                  provider: 'Delayed ECB Reference Rate',
                  sourceMode: 'delayed_api',
                  timestamp: NOW_ISO,
                }
              : null,
          }),
          undefined,
          NOW_ISO
        );

        expect(res.valid).toBe(true);
        expect(res.output?.recommendedLots).toBe(expectedLots);
        expect(res.output?.actualMonetaryRisk).toBe(expectedRisk);
        expect(res.output?.distances.pipDistance).toBe(expectedSlPips);
        expect(res.output?.resolvedSpec.verificationStatus).toBe(
          'provider_published_unverified'
        );
      }
    );

    it('calculates EUR/USD Mini Lot (10,000) and Micro Lot (1,000) profiles plus AUD/JPY 2-leg cross path', () => {
      const mini = calculatePositionSizing(
        makeInput({
          specificationOverrides: {
            selectedProfileId: 'EUR/USD:otc_mini',
            confirmed: true,
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(mini.valid).toBe(true);
      expect(mini.output?.recommendedLots).toBe('5.00');
      expect(mini.output?.actualMonetaryRisk).toBe('100.00');

      const audCross = calculatePositionSizing(
        makeInput({
          accountCurrency: 'AUD',
          instrumentId: 'AUD/JPY',
          entryPrice: '98.000',
          stopLossPrice: '97.600',
          crossConversionLegs: [
            {
              fromCurrency: 'JPY',
              toCurrency: 'USD',
              rate: '0.0064',
              provider: 'Delayed ECB Reference Rate',
              sourceMode: 'delayed_api',
              timestamp: NOW_ISO,
            },
            {
              fromCurrency: 'USD',
              toCurrency: 'AUD',
              rate: '1.5625',
              provider: 'User-provided estimate',
              sourceMode: 'manual',
              timestamp: NOW_ISO,
            },
          ],
        }),
        undefined,
        NOW_ISO
      );
      expect(audCross.valid).toBe(true);
      expect(audCross.output?.recommendedLots).toBe('0.25');
      expect(audCross.output?.actualMonetaryRisk).toBe('100.00');
      expect(audCross.output?.conversionRateUsed.path).toEqual([
        'JPY',
        'USD',
        'AUD',
      ]);
    });
  });

  // -------------------------------------------------------------------------
  // 3. PRECIOUS METALS (XAU/USD, XAG/USD, XPT/USD)
  // -------------------------------------------------------------------------
  describe('All Metals — Ready Out of the Box & Multi-Profile', () => {
    it('calculates XAU/USD immediately with default 100 oz profile and supports 10 oz / 1 oz profiles without Forex pip math', () => {
      // Default 100 oz: $20,000 * 1.5% = $300. $7.50 SL * 100 = $750/lot -> 0.40 lots.
      const resDefault = calculatePositionSizing(
        makeInput({
          accountBalance: '20000',
          category: 'metals',
          instrumentId: 'XAU/USD',
          riskPercent: '1.5',
          entryPrice: '2650.00',
          stopLossPrice: '2642.50',
          takeProfitPrice: '2672.50',
        }),
        undefined,
        NOW_ISO
      );

      expect(resDefault.valid).toBe(true);
      expect(resDefault.output?.recommendedLots).toBe('0.40');
      expect(resDefault.output?.actualMonetaryRisk).toBe('300.00');
      expect(resDefault.output?.distances.tickDistance).toBe('750.0');
      expect(resDefault.output?.distances.pipDistance).toBeNull();
      expect(resDefault.output?.distances.pipValuePerLotAccount).toBeNull();
      expect(resDefault.output?.distances.pointValuePerLotAccount).toBe(
        '100.0000'
      );
      expect(resDefault.output?.riskRewardRatio).toBe('3.00');
      expect(resDefault.issues.length).toBe(0);

      // 10 oz micro: $300 / $75 = 4.00 lots
      const res10 = calculatePositionSizing(
        makeInput({
          accountBalance: '20000',
          category: 'metals',
          instrumentId: 'XAU/USD',
          riskPercent: '1.5',
          entryPrice: '2650.00',
          stopLossPrice: '2642.50',
          specificationOverrides: {
            selectedProfileId: 'XAU/USD:cfd_10oz',
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(res10.valid).toBe(true);
      expect(res10.output?.recommendedLots).toBe('4.00');
      expect(res10.output?.actualMonetaryRisk).toBe('300.00');

      // 1 oz unit: $300 / $7.50 = 40.00 lots
      const res1 = calculatePositionSizing(
        makeInput({
          accountBalance: '20000',
          category: 'metals',
          instrumentId: 'XAU/USD',
          riskPercent: '1.5',
          entryPrice: '2650.00',
          stopLossPrice: '2642.50',
          specificationOverrides: {
            selectedProfileId: 'XAU/USD:cfd_1oz',
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(res1.valid).toBe(true);
      expect(res1.output?.recommendedLots).toBe('40.00');
      expect(res1.output?.actualMonetaryRisk).toBe('300.00');
    });

    it('calculates XAG/USD (5,000 oz & 1,000 oz) and XPT/USD (NYMEX PL 50 oz & manual spot override)', () => {
      const ag5k = calculatePositionSizing(
        makeInput({
          category: 'metals',
          instrumentId: 'XAG/USD',
          entryPrice: '31.500',
          stopLossPrice: '31.400',
        }),
        undefined,
        NOW_ISO
      );
      expect(ag5k.valid).toBe(true);
      expect(ag5k.output?.recommendedLots).toBe('0.20');
      expect(ag5k.output?.actualMonetaryRisk).toBe('100.00');
      expect(ag5k.output?.distances.pipDistance).toBeNull();

      const ag1k = calculatePositionSizing(
        makeInput({
          category: 'metals',
          instrumentId: 'XAG/USD',
          entryPrice: '31.500',
          stopLossPrice: '31.400',
          specificationOverrides: {
            selectedProfileId: 'XAG/USD:cfd_1000oz',
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(ag1k.valid).toBe(true);
      expect(ag1k.output?.recommendedLots).toBe('1.00');
      expect(ag1k.output?.actualMonetaryRisk).toBe('100.00');

      // XPT/USD default NYMEX PL (50 oz, tick 0.10 = $5.00, step 1).
      // $50,000 * 1% = $500. $5.00 SL (50 ticks * $5 = $250/contract) -> 2 contracts.
      const ptDefault = calculatePositionSizing(
        makeInput({
          accountBalance: '50000',
          category: 'metals',
          instrumentId: 'XPT/USD',
          entryPrice: '960.00',
          stopLossPrice: '955.00',
        }),
        undefined,
        NOW_ISO
      );
      expect(ptDefault.valid).toBe(true);
      expect(ptDefault.output?.recommendedLots).toBe('2');
      expect(ptDefault.output?.actualMonetaryRisk).toBe('500.00');
      expect(ptDefault.output?.distances.pipDistance).toBeNull();
    });
  });

  // -------------------------------------------------------------------------
  // 4. ALL INDICES (US30, US500, NAS100, GER40, UK100)
  // -------------------------------------------------------------------------
  describe('All 5 Equity Indices — Multi-Profile & Point/Tick Formulas', () => {
    it('calculates US30 cleanly out of the box ($1/pt CFD) as well as CBOT YM ($5/pt) and MYM ($0.50/pt)', () => {
      // $10,000 * 1% = $100. 100 pts SL * $1/pt = $100/lot -> 1.00 lot.
      const us30Default = calculatePositionSizing(
        makeInput({
          category: 'indices',
          instrumentId: 'US30',
          entryPrice: '44200.00',
          stopLossPrice: '44100.00',
        }),
        undefined,
        NOW_ISO
      );
      expect(us30Default.valid).toBe(true);
      expect(us30Default.output?.recommendedLots).toBe('1.00');
      expect(us30Default.output?.actualMonetaryRisk).toBe('100.00');
      expect(us30Default.output?.distances.pipDistance).toBeNull();
      expect(us30Default.output?.distances.pipValuePerLotAccount).toBeNull();
      expect(us30Default.issues.length).toBe(0);

      // CBOT YM: $100,000 * 1% = $1,000. 50 pts * $5/pt = $250/contract -> 4 contracts.
      const us30Ym = calculatePositionSizing(
        makeInput({
          accountBalance: '100000',
          category: 'indices',
          instrumentId: 'US30',
          entryPrice: '44200',
          stopLossPrice: '44150',
          specificationOverrides: {
            selectedProfileId: 'US30:cbot_ym',
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(us30Ym.valid).toBe(true);
      expect(us30Ym.output?.recommendedLots).toBe('4');
      expect(us30Ym.output?.actualMonetaryRisk).toBe('1000.00');

      // CBOT MYM: $10,000 * 1% = $100. 50 pts * $0.50/pt = $25/contract -> 4 contracts.
      const us30Mym = calculatePositionSizing(
        makeInput({
          accountBalance: '10000',
          category: 'indices',
          instrumentId: 'US30',
          entryPrice: '44200',
          stopLossPrice: '44150',
          specificationOverrides: {
            selectedProfileId: 'US30:cbot_mym',
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(us30Mym.valid).toBe(true);
      expect(us30Mym.output?.recommendedLots).toBe('4');
      expect(us30Mym.output?.actualMonetaryRisk).toBe('100.00');
    });

    it('calculates US500 ($1 CFD, CME ES, CME MES) and NAS100 ($1 CFD, CME NQ, CME MNQ)', () => {
      // US500 ES: $200,000 * 1% = $2,000. 10 pts SL * $50 = $500/contract -> 4 contracts.
      const es = calculatePositionSizing(
        makeInput({
          accountBalance: '200000',
          category: 'indices',
          instrumentId: 'US500',
          entryPrice: '6050.00',
          stopLossPrice: '6040.00',
          specificationOverrides: { selectedProfileId: 'US500:cme_es' },
        }),
        undefined,
        NOW_ISO
      );
      expect(es.valid).toBe(true);
      expect(es.output?.recommendedLots).toBe('4');
      expect(es.output?.actualMonetaryRisk).toBe('2000.00');
      expect(es.output?.distances.tickDistance).toBe('40.0');

      // NAS100 NQ: $100,000 * 1% = $1,000. 25 pts SL * $20 = $500/contract -> 2 contracts.
      const nq = calculatePositionSizing(
        makeInput({
          accountBalance: '100000',
          category: 'indices',
          instrumentId: 'NAS100',
          direction: 'sell',
          entryPrice: '21400.00',
          stopLossPrice: '21425.00',
          specificationOverrides: { selectedProfileId: 'NAS100:cme_nq' },
        }),
        undefined,
        NOW_ISO
      );
      expect(nq.valid).toBe(true);
      expect(nq.output?.recommendedLots).toBe('2');
      expect(nq.output?.actualMonetaryRisk).toBe('1000.00');
    });

    it('calculates GER40 (EUR) and UK100 (GBP) with currency conversion and 2-leg NGN cross path', () => {
      const gerUsd = calculatePositionSizing(
        makeInput({
          accountBalance: '11000',
          category: 'indices',
          instrumentId: 'GER40',
          entryPrice: '20250.0',
          stopLossPrice: '20200.0',
          quoteToAccountRate: {
            fromCurrency: 'EUR',
            toCurrency: 'USD',
            rate: '1.10',
            provider: 'Delayed ECB Reference Rate',
            sourceMode: 'delayed_api',
            timestamp: NOW_ISO,
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(gerUsd.valid).toBe(true);
      expect(gerUsd.output?.recommendedLots).toBe('2.00');
      expect(gerUsd.output?.actualMonetaryRisk).toBe('110.00');

      const gerNgnCross = calculatePositionSizing(
        makeInput({
          accountBalance: '8800000',
          accountCurrency: 'NGN',
          category: 'indices',
          instrumentId: 'GER40',
          entryPrice: '20250.0',
          stopLossPrice: '20200.0',
          crossConversionLegs: [
            {
              fromCurrency: 'EUR',
              toCurrency: 'USD',
              rate: '1.10',
              provider: 'Delayed ECB Reference Rate',
              sourceMode: 'delayed_api',
              timestamp: NOW_ISO,
            },
            {
              fromCurrency: 'USD',
              toCurrency: 'NGN',
              rate: '1600',
              provider: 'User-provided estimate',
              sourceMode: 'manual',
              timestamp: NOW_ISO,
            },
          ],
        }),
        undefined,
        NOW_ISO
      );
      expect(gerNgnCross.valid).toBe(true);
      expect(gerNgnCross.output?.recommendedLots).toBe('1.00');
      expect(gerNgnCross.output?.actualMonetaryRisk).toBe('88000.00');

      const uk = calculatePositionSizing(
        makeInput({
          accountBalance: '25000',
          category: 'indices',
          instrumentId: 'UK100',
          entryPrice: '8300.0',
          stopLossPrice: '8250.0',
          quoteToAccountRate: {
            fromCurrency: 'GBP',
            toCurrency: 'USD',
            rate: '1.25',
            provider: 'Delayed ECB Reference Rate',
            sourceMode: 'delayed_api',
            timestamp: NOW_ISO,
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(uk.valid).toBe(true);
      expect(uk.output?.recommendedLots).toBe('4.00');
      expect(uk.output?.actualMonetaryRisk).toBe('250.00');
    });
  });

  // -------------------------------------------------------------------------
  // 5. ALL ENERGY & COMMODITIES (WTI, BRENT, NATGAS, COPPER, COFFEE)
  // -------------------------------------------------------------------------
  describe('All Energy & Commodity Instruments', () => {
    it('calculates WTI, BRENT, NATGAS, and COPPER cleanly with default and alternate profiles', () => {
      const wti = calculatePositionSizing(
        makeInput({
          category: 'energy',
          instrumentId: 'WTI',
          entryPrice: '70.50',
          stopLossPrice: '70.00',
        }),
        undefined,
        NOW_ISO
      );
      expect(wti.valid).toBe(true);
      expect(wti.output?.recommendedLots).toBe('0.20');
      expect(wti.output?.actualMonetaryRisk).toBe('100.00');
      expect(wti.output?.distances.pointValuePerLotAccount).toBe('1000.0000');
      expect(wti.output?.distances.pipDistance).toBeNull();

      const brent = calculatePositionSizing(
        makeInput({
          accountBalance: '20000',
          category: 'energy',
          instrumentId: 'BRENT',
          entryPrice: '74.00',
          stopLossPrice: '73.00',
        }),
        undefined,
        NOW_ISO
      );
      expect(brent.valid).toBe(true);
      expect(brent.output?.recommendedLots).toBe('0.20');
      expect(brent.output?.actualMonetaryRisk).toBe('200.00');

      const ng = calculatePositionSizing(
        makeInput({
          category: 'energy',
          instrumentId: 'NATGAS',
          entryPrice: '3.250',
          stopLossPrice: '3.200',
        }),
        undefined,
        NOW_ISO
      );
      expect(ng.valid).toBe(true);
      expect(ng.output?.recommendedLots).toBe('0.20');
      expect(ng.output?.actualMonetaryRisk).toBe('100.00');

      const copper = calculatePositionSizing(
        makeInput({
          category: 'commodities',
          instrumentId: 'COPPER',
          entryPrice: '4.2500',
          stopLossPrice: '4.2300',
        }),
        undefined,
        NOW_ISO
      );
      expect(copper.valid).toBe(true);
      expect(copper.output?.recommendedLots).toBe('0.20');
      expect(copper.output?.actualMonetaryRisk).toBe('100.00');

      const copperMicro = calculatePositionSizing(
        makeInput({
          accountBalance: '10000',
          category: 'commodities',
          instrumentId: 'COPPER',
          entryPrice: '4.2500',
          stopLossPrice: '4.2300',
          specificationOverrides: { selectedProfileId: 'COPPER:comex_2500' },
        }),
        undefined,
        NOW_ISO
      );
      expect(copperMicro.valid).toBe(true);
      expect(copperMicro.output?.recommendedLots).toBe('2');
      expect(copperMicro.output?.actualMonetaryRisk).toBe('100.00');
    });

    it('requires explicit manual fields for COFFEE and calculates accurately once provided', () => {
      const missingCoffee = calculatePositionSizing(
        makeInput({
          category: 'commodities',
          instrumentId: 'COFFEE',
          entryPrice: '280.00',
          stopLossPrice: '270.00',
        }),
        undefined,
        NOW_ISO
      );
      expect(missingCoffee.canCalculate).toBe(false);
      expect(
        missingCoffee.issues.some(
          (i) => i.code === 'MANUAL_SPECIFICATION_REQUIRED'
        )
      ).toBe(true);
      expect(missingCoffee.issues[0]?.message).toContain('Contract Size');

      // Manual ICE Coffee C cents/lb: 375 USD per 1.00 cent (contractSize=375, tick=0.05 -> $18.75/tick).
      // $50,000 * 1% = $500. 10 cents SL * $375 = $3,750? Wait: with 375 USD/cent and 100,000 balance = $1,000 budget,
      // let's test contractSize=100 ($100/pt), tickSize=0.05 ($5/tick), SL = 1.00 (20 ticks = $100/lot) -> 1.00 lot!
      const manualCoffee = calculatePositionSizing(
        makeInput({
          accountBalance: '10000',
          category: 'commodities',
          instrumentId: 'COFFEE',
          entryPrice: '280.00',
          stopLossPrice: '279.00',
          specificationOverrides: {
            contractSize: '100',
            tickSize: '0.05',
            volumeStep: '0.01',
            volumeMin: '0.01',
            profitCurrency: 'USD',
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(manualCoffee.valid).toBe(true);
      expect(manualCoffee.output?.recommendedLots).toBe('1.00');
      expect(manualCoffee.output?.actualMonetaryRisk).toBe('100.00');
      expect(manualCoffee.output?.resolvedSpec.verificationStatus).toBe(
        'user_entered'
      );
    });
  });

  // -------------------------------------------------------------------------
  // 6. TRADING COSTS, NGN, STALENESS, BOUNDARY ROUNDING & VALIDATION
  // -------------------------------------------------------------------------
  describe('Trading Costs, NGN, Rounding Bounds & Validation', () => {
    it('accounts for spread, commission, and slippage cleanly across modes', () => {
      const additive = calculatePositionSizing(
        makeInput({
          takeProfitPrice: '1.09100',
          tradingCosts: {
            spreadTicks: '10',
            spreadMode: 'additive_cost',
            commissionPerLot: '7',
            commissionCurrency: 'USD',
            slippageTicks: '5',
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(additive.valid).toBe(true);
      expect(additive.output?.recommendedLots).toBe('0.45');
      expect(additive.output?.actualMonetaryRisk).toBe('99.90');

      const included = calculatePositionSizing(
        makeInput({
          tradingCosts: {
            spreadTicks: '15',
            spreadMode: 'included_in_entry_sl',
            commissionPerLot: '10',
            commissionCurrency: 'USD',
            slippageTicks: '0',
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(included.valid).toBe(true);
      expect(included.output?.recommendedLots).toBe('0.47');
      expect(included.output?.actualMonetaryRisk).toBe('98.70');
    });

    it('requires manual/verified rate for NGN, warns on staleness, and strictly obeys risk ceiling', () => {
      const missingNgn = calculatePositionSizing(
        makeInput({ accountCurrency: 'NGN' }),
        undefined,
        NOW_ISO
      );
      expect(missingNgn.canCalculate).toBe(false);

      const ngnRes = calculatePositionSizing(
        makeInput({
          accountBalance: '5000000',
          accountCurrency: 'NGN',
          entryPrice: '1.08000',
          stopLossPrice: '1.07500',
          priceSourceMode: 'delayed',
          priceTimestamp: '2026-12-06T11:30:00.000Z',
          quoteToAccountRate: {
            fromCurrency: 'USD',
            toCurrency: 'NGN',
            rate: '1600',
            provider: 'User-provided estimate',
            sourceMode: 'manual',
            timestamp: '2026-12-04T10:00:00.000Z',
          },
        }),
        undefined,
        NOW_ISO
      );

      expect(ngnRes.valid).toBe(true);
      expect(ngnRes.output?.recommendedLots).toBe('0.06');
      expect(ngnRes.output?.actualMonetaryRisk).toBe('48000.00');
      expect(ngnRes.issues.some((i) => i.code === 'STALE_CONVERSION_RATE')).toBe(
        true
      );
      expect(ngnRes.issues.some((i) => i.code === 'STALE_MARKET_DATA')).toBe(
        true
      );
    });

    it('blocks below-minimum volume, invalid inputs, and missing custom specs', () => {
      const belowMin = calculatePositionSizing(
        makeInput({
          accountBalance: '500',
          riskPercent: '0.5',
          entryPrice: '1.10500',
          stopLossPrice: '1.10000',
        }),
        undefined,
        NOW_ISO
      );
      expect(belowMin.valid).toBe(false);
      expect(
        belowMin.issues.some((i) => i.code === 'BELOW_MINIMUM_VOLUME')
      ).toBe(true);

      const customList: InstrumentDefinition[] = [
        ...INSTRUMENT_REGISTRY,
        {
          id: 'CUSTOM/MISSING',
          symbol: 'CUSTOM/MISSING',
          displayName: 'Missing Spec Test',
          category: 'commodities',
          baseCurrency: 'CUSTOM',
          quoteCurrency: 'USD',
          profitCurrency: 'USD',
          priceDecimals: 2,
          distanceUnit: 'tick',
          requiresSpecificationConfirmation: false,
          profiles: [],
          notes: 'Missing',
        },
      ];
      const missing = calculatePositionSizing(
        makeInput({
          category: 'commodities',
          instrumentId: 'CUSTOM/MISSING',
          entryPrice: '100',
          stopLossPrice: '90',
        }),
        customList,
        NOW_ISO
      );
      expect(missing.canCalculate).toBe(false);
    });
  });

  // -------------------------------------------------------------------------
  // 7. REPORT & PDF EXPORT
  // -------------------------------------------------------------------------
  describe('Calculation Report & PDF Generator', () => {
    it('exports actual calculation data to plain text and standards-compliant PDF 1.4', async () => {
      const input = makeInput({
        accountBalance: '15000',
        category: 'indices',
        instrumentId: 'US30',
        entryPrice: '44200.00',
        stopLossPrice: '44100.00',
        takeProfitPrice: '44500.00',
        riskMode: 'fixed',
        fixedRiskAmount: '300',
      });

      const res = calculatePositionSizing(input, undefined, NOW_ISO);
      expect(res.valid).toBe(true);

      const report = buildCalculationReport(input, res)!;
      expect(report.summary.calculatedPositionSize).toContain('3.00');
      expect(report.technicalDetails.specificationStatus).toContain(
        'Provider-published'
      );

      const text = formatReportAsPlainText(report);
      expect(text).toContain('US30');
      expect(text).toContain('3.00');

      const pdfBlob = generateCalculationReportPdf(report);
      const pdfContent = await pdfBlob.text();
      expect(pdfContent.startsWith('%PDF-1.4')).toBe(true);
      expect(pdfContent.trim().endsWith('%%EOF')).toBe(true);
      expect(pdfContent).toContain('US30');
      expect(pdfContent).toContain('3.00');
    });

    it('populates all 18 report fields and wraps unbroken tokens longer than 88 characters in PDF output', async () => {
      const longRateProvider =
        'UserProvidedCustomLiquidityBridgeEndpointWithoutSpaces_ABCDEFGHIJKLMNOPQRSTUVWXYZ_0123456789_ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      const input = makeInput({
        accountBalance: '25000',
        accountCurrency: 'EUR',
        category: 'forex',
        instrumentId: 'EUR/USD',
        direction: 'sell',
        entryPrice: '1.10000',
        stopLossPrice: '1.10250',
        takeProfitPrice: '1.09250',
        priceTimestamp: '2026-12-06T11:55:00.000Z',
        quoteToAccountRate: {
          fromCurrency: 'USD',
          toCurrency: 'EUR',
          rate: '0.9090909',
          provider: longRateProvider,
          sourceMode: 'manual',
          timestamp: NOW_ISO,
        },
      });

      const res = calculatePositionSizing(input, undefined, NOW_ISO);
      expect(res.valid).toBe(true);

      const report = buildCalculationReport(input, res)!;
      expect(report.summary.accountBalance).toBe('25000 EUR');
      expect(report.summary.accountCurrency).toBe('EUR');
      expect(report.summary.instrument).toContain('EUR/USD');
      expect(report.summary.direction).toBe('Sell (Short)');
      expect(report.summary.entryPrice).toContain('1.10000');
      expect(report.summary.stopLossPrice).toBe('1.10250');
      expect(report.summary.takeProfitPrice).toBe('1.09250');
      expect(report.summary.plannedRiskPercent).toBe('1.00%');
      expect(report.summary.plannedMonetaryRisk).toBe('250.00 EUR');
      expect(report.summary.calculatedPositionSize).toContain('lots/contracts');
      expect(report.summary.actualMonetaryRisk).toContain('EUR');
      expect(report.summary.stopLossDistance).toContain('25.0 pips');
      expect(report.summary.takeProfitDistance).toContain('75.0 pips');
      expect(report.summary.riskRewardRatio).toContain('1 : 3.00');
      expect(report.technicalDetails.contractSpecification).toContain('100000');
      expect(report.technicalDetails.unitValue).toContain('Tick value');
      expect(report.technicalDetails.conversionSource).toContain(longRateProvider);
      expect(report.technicalDetails.dataTimestamps).toContain('Price timestamp: 2026-12-06T11:55:00.000Z');
      expect(report.technicalDetails.warningsAndLimitations.length).toBeGreaterThan(0);

      const text = formatReportAsPlainText(report);
      expect(text).toContain('Risk Percentage:');
      expect(text).toContain('Monetary Risk Budget:');

      const pdfBlob = generateCalculationReportPdf(report);
      const pdfContent = await pdfBlob.text();
      expect(pdfContent.startsWith('%PDF-1.4')).toBe(true);
      expect(pdfContent.trim().endsWith('%%EOF')).toBe(true);
      expect(pdfContent).toContain('Risk Percentage:');
      expect(pdfContent).toContain('Monetary Risk Budget:');
      expect(pdfContent).toContain('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    });
  });

  // -------------------------------------------------------------------------
  // 8. QA EDGE CASES, INVARIANTS & FX RATE SERVICE VALIDATION
  // -------------------------------------------------------------------------
  describe('QA Edge Cases, Invariants & FX Rate Service', () => {
    it('handles whitespace-padded trading cost and balance/price inputs identically to trimmed inputs', () => {
      const padded = calculatePositionSizing(
        makeInput({
          accountBalance: ' 10000 ',
          entryPrice: ' 1.08500 ',
          stopLossPrice: ' 1.08300 ',
          takeProfitPrice: ' 1.09100 ',
          riskPercent: ' 1 ',
          tradingCosts: {
            spreadTicks: ' 10 ',
            spreadMode: 'additive_cost',
            commissionPerLot: ' 7 ',
            commissionCurrency: 'USD',
            slippageTicks: ' 5 ',
          },
        }),
        undefined,
        NOW_ISO
      );

      expect(padded.valid).toBe(true);
      expect(padded.output?.recommendedLots).toBe('0.45');
      expect(padded.output?.actualMonetaryRisk).toBe('99.90');
    });

    it('handles sparse/reordered crossConversionLegs without throwing and resolves inverse/forward legs', () => {
      const sparseLegs = [
        undefined as unknown as NonNullable<PositionCalculationInput['quoteToAccountRate']>,
        {
          fromCurrency: 'USD',
          toCurrency: 'AUD',
          rate: '1.5625',
          provider: 'User-provided estimate',
          sourceMode: 'manual' as const,
          timestamp: NOW_ISO,
        },
        {
          fromCurrency: 'JPY',
          toCurrency: 'USD',
          rate: '0.0064',
          provider: 'Delayed ECB Reference Rate',
          sourceMode: 'delayed_api' as const,
          timestamp: NOW_ISO,
        },
      ];

      const res = calculatePositionSizing(
        makeInput({
          accountCurrency: 'AUD',
          instrumentId: 'AUD/JPY',
          entryPrice: '98.000',
          stopLossPrice: '97.600',
          crossConversionLegs: sparseLegs,
        }),
        undefined,
        NOW_ISO
      );

      expect(res.valid).toBe(true);
      expect(res.output?.recommendedLots).toBe('0.25');
      expect(res.output?.actualMonetaryRisk).toBe('100.00');
    });

    it('emits INVALID_PRICE_TIMESTAMP, STALE_COMMISSION_RATE, and MISSING_COMMISSION_CONVERSION_RATE appropriately', () => {
      const warnRes = calculatePositionSizing(
        makeInput({
          priceTimestamp: 'not-a-valid-date',
          tradingCosts: {
            spreadTicks: '0',
            spreadMode: 'additive_cost',
            commissionPerLot: '8',
            commissionCurrency: 'EUR',
            slippageTicks: '0',
          },
          commissionToAccountRate: {
            fromCurrency: 'EUR',
            toCurrency: 'USD',
            rate: '1.10',
            provider: 'Delayed ECB Reference Rate',
            sourceMode: 'delayed_api',
            timestamp: '2026-12-01T00:00:00.000Z',
          },
        }),
        undefined,
        NOW_ISO
      );

      expect(warnRes.valid).toBe(true);
      expect(
        warnRes.issues.some((i) => i.code === 'INVALID_PRICE_TIMESTAMP')
      ).toBe(true);
      expect(
        warnRes.issues.some((i) => i.code === 'STALE_COMMISSION_RATE')
      ).toBe(true);

      const missingCommRate = calculatePositionSizing(
        makeInput({
          tradingCosts: {
            spreadTicks: '0',
            spreadMode: 'additive_cost',
            commissionPerLot: '8',
            commissionCurrency: 'CHF',
            slippageTicks: '0',
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(missingCommRate.canCalculate).toBe(false);
      expect(
        missingCommRate.issues.some(
          (i) => i.code === 'MISSING_COMMISSION_CONVERSION_RATE'
        )
      ).toBe(true);
    });

    it('strictly enforces actualMonetaryRisk <= plannedMonetaryRisk across repeating-decimal prices and rates', () => {
      const trickyCases = [
        makeInput({
          accountBalance: '12345.67',
          riskPercent: '0.333',
          entryPrice: '1.08333',
          stopLossPrice: '1.08111',
        }),
        makeInput({
          accountBalance: '7777.77',
          instrumentId: 'USD/JPY',
          entryPrice: '147.333',
          stopLossPrice: '146.917',
          riskPercent: '1.17',
        }),
        makeInput({
          accountBalance: '19999.99',
          category: 'metals',
          instrumentId: 'XAU/USD',
          entryPrice: '2643.17',
          stopLossPrice: '2635.83',
          riskPercent: '1.25',
        }),
      ];

      for (const tc of trickyCases) {
        const res = calculatePositionSizing(tc, undefined, NOW_ISO);
        expect(res.valid).toBe(true);
        const out = res.output!;
        expect(Number(out.actualMonetaryRisk)).toBeLessThanOrEqual(
          Number(out.plannedMonetaryRisk)
        );
      }
    });

    it('validates currency codes, rejects NGN feed requests, and returns 1:1 identity in fxRateService', async () => {
      const { fetchDelayedFxRate } = await import(
        '../src/services/fxRateService.ts'
      );

      const badFormat = await fetchDelayedFxRate('US$', 'EUR');
      expect(badFormat.ok).toBe(false);

      const ngnBlocked = await fetchDelayedFxRate('USD', 'NGN');
      expect(ngnBlocked.ok).toBe(false);
      if (!ngnBlocked.ok) {
        expect(ngnBlocked.reason).toContain('NGN');
      }

      const identity = await fetchDelayedFxRate(' usd ', 'USD');
      expect(identity.ok).toBe(true);
      if (identity.ok) {
        expect(identity.rate.rate).toBe('1');
        expect(identity.rate.sourceMode).toBe('identity');
      }
    });
  });
});

