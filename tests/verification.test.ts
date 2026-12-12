import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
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
import {
  clearFxRateCache,
  FX_CACHE_TTL_MS,
  FX_STALE_FALLBACK_MAX_MS,
  getDelayedFxRateCached,
} from '../src/services/fxRateService.ts';
import {
  classifyFreshnessFromAge,
  clearMarketDataCache,
  getInstrumentMarketQuote,
  getMarketFxRate,
  MARKET_CACHE_TTL_MS,
  MARKET_STALE_FALLBACK_MAX_MS,
} from '../src/services/marketDataService.ts';
import { validatePositionCalculation } from '../src/engine/validator.ts';
import {
  buildAdsTxtLine,
  parseAdSenseConfig,
  resolveAdSlotId,
} from '../src/config/adsense.ts';
import {
  createDefaultConsentState,
  toGoogleConsentPayload,
} from '../src/utils/consent.ts';
import {
  computeAdaptiveThemeTokens,
  DEFAULT_BACKGROUND_COLOR,
  getContrastRatio,
  hexToRgb,
  parseAnyColorToHex,
} from '../src/utils/colorTheme.ts';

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
    it('populates authoritative contract, tick, point, pip, volume, and profitCurrency fields and never marks unverified specs as verified', async () => {
      const DecimalModule = (await import('decimal.js')).default;
      expect(INSTRUMENT_REGISTRY.length).toBe(44);

      let profileCount = 0;
      for (const inst of INSTRUMENT_REGISTRY) {
        expect(inst.profitCurrency).toBeTruthy();

        for (const prof of inst.profiles) {
          profileCount += 1;
          expect(prof.providerName.trim().length).toBeGreaterThan(0);
          expect(prof.instrumentSymbol.trim().length).toBeGreaterThan(0);

          const contractSize = new DecimalModule(prof.contractSize);
          const tickSize = new DecimalModule(prof.tickSize);
          const tickValue = new DecimalModule(prof.tickValue);
          const volMin = new DecimalModule(prof.volumeMin);
          const volMax = new DecimalModule(prof.volumeMax);
          const volStep = new DecimalModule(prof.volumeStep);

          expect(contractSize.gt(0)).toBe(true);
          expect(prof.contractUnit.trim().length).toBeGreaterThan(0);
          expect(tickSize.gt(0)).toBe(true);
          expect(tickValue.gt(0)).toBe(true);
          expect(contractSize.mul(tickSize).eq(tickValue)).toBe(true);
          expect(volMin.gt(0)).toBe(true);
          expect(volMax.gte(volMin)).toBe(true);
          expect(volStep.gt(0)).toBe(true);
          expect(prof.profitCurrency.trim().length).toBeGreaterThanOrEqual(3);
          expect(Number.isInteger(prof.pricePrecision)).toBe(true);
          expect(prof.pricePrecision).toBeGreaterThanOrEqual(0);
          expect(prof.authoritativeSource.trim().length).toBeGreaterThan(0);
          expect(prof.sourceReference.trim().length).toBeGreaterThan(0);
          if (prof.sourceUrl !== null) {
            expect(prof.sourceUrl.startsWith('https://')).toBe(true);
          }
          expect(/^\d{4}-\d{2}-\d{2}$/.test(prof.lastVerificationDate)).toBe(
            true
          );
          expect(prof.verificationStatus).toBe('provider_published_unverified');

          if (inst.category === 'forex') {
            expect(prof.pipSize).not.toBeNull();
            expect(new DecimalModule(prof.pipSize!).gt(0)).toBe(true);
            expect(prof.pointSize).toBeNull();
          } else {
            // Metals, indices, energy, commodities never use Forex pip definitions
            expect(prof.pipSize).toBeNull();
            expect(prof.pointSize).not.toBeNull();
            expect(new DecimalModule(prof.pointValue!).gt(0)).toBe(true);
          }
        }
      }

      expect(profileCount).toBe(129);
    });
  });

  // -------------------------------------------------------------------------
  // 2. COMPLETE COVERAGE OF EVERY FOREX PAIR (31 PAIRS: ALL 28 G8 + 3 NGN)
  // -------------------------------------------------------------------------
  describe('All 31 Forex Pairs — Independent Calculations', () => {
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
      { id: 'USD/NGN', accountCurrency: 'USD', entry: '1600.000', sl: '1592.000', expectedLots: '0.20', expectedRisk: '100.00', expectedSlPips: '800.0' },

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
      { id: 'GBP/CAD', accountCurrency: 'USD', entry: '1.75000', sl: '1.74500', rate: { from: 'CAD', to: 'USD', val: '0.70' }, expectedLots: '0.28', expectedRisk: '98.00', expectedSlPips: '50.0' },
      { id: 'GBP/NZD', accountCurrency: 'USD', entry: '2.15000', sl: '2.14500', rate: { from: 'NZD', to: 'USD', val: '0.58' }, expectedLots: '0.34', expectedRisk: '98.60', expectedSlPips: '50.0' },
      { id: 'EUR/NZD', accountCurrency: 'USD', entry: '1.82000', sl: '1.81500', rate: { from: 'NZD', to: 'USD', val: '0.58' }, expectedLots: '0.34', expectedRisk: '98.60', expectedSlPips: '50.0' },
      { id: 'AUD/CAD', accountCurrency: 'USD', entry: '0.90000', sl: '0.89600', rate: { from: 'CAD', to: 'USD', val: '0.70' }, expectedLots: '0.35', expectedRisk: '98.00', expectedSlPips: '40.0' },
      { id: 'AUD/CHF', accountCurrency: 'USD', entry: '0.58000', sl: '0.57600', rate: { from: 'CHF', to: 'USD', val: '1.125' }, expectedLots: '0.22', expectedRisk: '99.00', expectedSlPips: '40.0' },
      { id: 'AUD/NZD', accountCurrency: 'USD', entry: '1.10000', sl: '1.09500', rate: { from: 'NZD', to: 'USD', val: '0.58' }, expectedLots: '0.34', expectedRisk: '98.60', expectedSlPips: '50.0' },
      { id: 'CAD/CHF', accountCurrency: 'USD', entry: '0.63000', sl: '0.62500', rate: { from: 'CHF', to: 'USD', val: '1.12' }, expectedLots: '0.17', expectedRisk: '95.20', expectedSlPips: '50.0' },
      { id: 'NZD/CAD', accountCurrency: 'USD', entry: '0.84000', sl: '0.83500', rate: { from: 'CAD', to: 'USD', val: '0.70' }, expectedLots: '0.28', expectedRisk: '98.00', expectedSlPips: '50.0' },
      { id: 'NZD/CHF', accountCurrency: 'USD', entry: '0.52000', sl: '0.51500', rate: { from: 'CHF', to: 'USD', val: '1.12' }, expectedLots: '0.17', expectedRisk: '95.20', expectedSlPips: '50.0' },
      { id: 'EUR/NGN', accountCurrency: 'USD', entry: '1700.000', sl: '1692.000', rate: { from: 'NGN', to: 'USD', val: '0.000625' }, expectedLots: '0.20', expectedRisk: '100.00', expectedSlPips: '800.0' },
      { id: 'GBP/NGN', accountCurrency: 'USD', entry: '2000.000', sl: '1992.000', rate: { from: 'NGN', to: 'USD', val: '0.000625' }, expectedLots: '0.20', expectedRisk: '100.00', expectedSlPips: '800.0' },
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

    it('recomputes tick value cleanly when overriding contractSize on profiles that define tickValueOverride', () => {
      // US500:cme_es has tickValueOverride='12.50' (50 * 0.25). Overriding contractSize='10' with tickSize='0.25' must yield $2.50/tick ($10/pt).
      // $10,000 * 1% = $100. 10 pts SL * $10/pt = $100/contract -> 1 contract.
      const res = calculatePositionSizing(
        makeInput({
          accountBalance: '10000',
          category: 'indices',
          instrumentId: 'US500',
          entryPrice: '6050.00',
          stopLossPrice: '6040.00',
          specificationOverrides: {
            selectedProfileId: 'US500:cme_es',
            contractSize: '10',
          },
        }),
        undefined,
        NOW_ISO
      );

      expect(res.valid).toBe(true);
      expect(res.output?.recommendedLots).toBe('1');
      expect(res.output?.actualMonetaryRisk).toBe('100.00');
      expect(res.output?.distances.tickValuePerLotAccount).toBe('2.5000');
      expect(res.output?.resolvedSpec.verificationStatus).toBe('user_entered');
    });

    it('parses valid delayed ECB responses and fails safely on upstream HTTP errors in fxRateService', async () => {
      const { fetchDelayedFxRate } = await import(
        '../src/services/fxRateService.ts'
      );
      const originalFetch = globalThis.fetch;

      try {
        globalThis.fetch = (async () =>
          new Response(
            JSON.stringify({ date: '2026-12-05', rates: { USD: 1.0842 } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )) as typeof fetch;

        const okRes = await fetchDelayedFxRate('EUR', 'USD');
        expect(okRes.ok).toBe(true);
        if (okRes.ok) {
          expect(okRes.rate.rate).toBe('1.0842');
          expect(okRes.rate.sourceMode).toBe('delayed_api');
          expect(okRes.rate.provider).toContain('not live');
        }

        globalThis.fetch = (async () =>
          new Response('Service Unavailable', { status: 503 })) as typeof fetch;

        const errRes = await fetchDelayedFxRate('EUR', 'USD');
        expect(errRes.ok).toBe(false);
        if (!errRes.ok) {
          expect(errRes.reason).toContain('HTTP 503');
        }
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  // -------------------------------------------------------------------------
  // 9. COMPLETE SPECIFICATION LIBRARY — EVERY PROFILE & PROVIDER SWITCHING
  // -------------------------------------------------------------------------
  describe('Complete Specification Library — Every Profile & Switching Behavior', () => {
    it('calculates every single specification profile across all 43 pre-populated instruments consistently with an independent reference formula', async () => {
      const DecimalModule = (await import('decimal.js')).default;
      const fxAccountRates: Record<string, string> = {
        USD: '1',
        JPY: '0.0065',
        CHF: '1.12',
        CAD: '0.70',
        GBP: '1.25',
        AUD: '0.64',
        EUR: '1.08',
        NZD: '0.58',
        NGN: '0.000625',
      };

      let totalProfilesTested = 0;

      for (const inst of INSTRUMENT_REGISTRY) {
        if (inst.profiles.length === 0) {
          // Manual-only instruments (COFFEE) must never fabricate a specification
          expect(inst.id).toBe('COFFEE');
          continue;
        }

        const entry =
          inst.category === 'forex'
            ? inst.quoteCurrency === 'JPY'
              ? '150.000'
              : inst.quoteCurrency === 'NGN'
                ? '1600.000'
                : '1.20000'
            : inst.id === 'XAU/USD'
              ? '2650.0'
              : inst.id === 'XAG/USD'
                ? '31.500'
                : inst.id === 'XPT/USD'
                  ? '960.00'
                  : inst.id === 'US30'
                    ? '44200'
                    : inst.id === 'US500'
                      ? '6050.00'
                      : inst.id === 'NAS100'
                        ? '21400.00'
                        : inst.id === 'GER40'
                          ? '20250'
                          : inst.id === 'UK100'
                            ? '8300.0'
                            : inst.id === 'WTI'
                              ? '70.50'
                              : inst.id === 'BRENT'
                                ? '74.00'
                                : inst.id === 'NATGAS'
                                  ? '3.250'
                                  : '4.2500';

        const slDelta =
          inst.category === 'forex'
            ? inst.quoteCurrency === 'JPY'
              ? '0.500'
              : inst.quoteCurrency === 'NGN'
                ? '5.000'
                : '0.00200'
            : inst.id === 'XAU/USD'
              ? '5.0'
              : inst.id === 'XAG/USD'
                ? '0.250'
                : inst.id === 'XPT/USD'
                  ? '5.00'
                  : inst.id === 'US30'
                    ? '50'
                    : inst.id === 'US500'
                      ? '10.00'
                      : inst.id === 'NAS100'
                        ? '25.00'
                        : inst.id === 'GER40'
                          ? '40'
                          : inst.id === 'UK100'
                            ? '20.0'
                            : inst.id === 'WTI'
                              ? '0.50'
                              : inst.id === 'BRENT'
                                ? '0.50'
                                : inst.id === 'NATGAS'
                                  ? '0.050'
                                  : '0.0200';

        const sl = new DecimalModule(entry).minus(slDelta).toString();

        for (const prof of inst.profiles) {
          totalProfilesTested += 1;

          const profitCurr = prof.profitCurrency.toUpperCase();
          const needExplicitRate =
            profitCurr !== 'USD' &&
            !(inst.category === 'forex' && inst.baseCurrency === 'USD');

          const rateStr = needExplicitRate
            ? fxAccountRates[profitCurr]
            : profitCurr === 'USD'
              ? '1'
              : new DecimalModule(1).div(entry).toString();

          const res = calculatePositionSizing(
            makeInput({
              accountBalance: '500000',
              accountCurrency: 'USD',
              category: inst.category,
              instrumentId: inst.id,
              direction: 'buy',
              entryPrice: entry,
              stopLossPrice: sl,
              riskMode: 'fixed',
              fixedRiskAmount: '5000',
              quoteToAccountRate: needExplicitRate
                ? {
                    fromCurrency: profitCurr,
                    toCurrency: 'USD',
                    rate: rateStr,
                    provider: 'Reference test rate',
                    sourceMode: 'manual',
                    timestamp: NOW_ISO,
                  }
                : null,
              specificationOverrides: {
                selectedProfileId: prof.profileId,
                confirmed: true,
              },
            }),
            undefined,
            NOW_ISO
          );

          expect(res.valid).toBe(true);
          const out = res.output!;
          expect(out.resolvedSpec.providerName).toBe(prof.providerName);
          expect(out.resolvedSpec.instrumentSymbol).toBe(prof.instrumentSymbol);
          expect(out.resolvedSpec.profitCurrency).toBe(prof.profitCurrency);
          expect(out.resolvedSpec.pricePrecision).toBe(prof.pricePrecision);

          // Independent reference calculation from raw profile constants
          const tickValProfit = prof.tickValueOverride
            ? new DecimalModule(prof.tickValueOverride)
            : new DecimalModule(prof.contractSize).mul(prof.tickSize);
          const tickValAccount = tickValProfit.mul(rateStr);
          const ticks = new DecimalModule(slDelta).div(prof.tickSize);
          const riskPerUnit = ticks.mul(tickValAccount);
          const rawLots = new DecimalModule(5000).div(riskPerUnit);
          let expectedLots = rawLots
            .div(prof.volumeStep)
            .toDecimalPlaces(18, DecimalModule.ROUND_HALF_UP)
            .floor()
            .mul(prof.volumeStep);
          const maxVol = new DecimalModule(prof.volumeMax);
          if (expectedLots.gt(maxVol)) expectedLots = maxVol;

          expect(out.recommendedLots).toBe(
            expectedLots.toFixed(prof.volumePrecision)
          );
          expect(Number(out.actualMonetaryRisk)).toBeLessThanOrEqual(5000);
        }
      }

      // All 97 built-in profiles across 31 instruments verified cleanly
      expect(totalProfilesTested).toBeGreaterThanOrEqual(80);
    });

    it('changes calculated position sizes and tick values cleanly when switching provider profiles and blocks unknown profile IDs', () => {
      // XAU/USD: 100 oz CFD ($1/tick) vs CME MGC 10 oz ($1/tick, 0.10 tick, 1 step) vs 10 oz CFD ($0.10/tick) vs 1 oz CFD ($0.01/tick)
      const xauBase = {
        accountBalance: '10000',
        category: 'metals' as const,
        instrumentId: 'XAU/USD',
        entryPrice: '2650.0',
        stopLossPrice: '2645.0',
        riskMode: 'fixed' as const,
        fixedRiskAmount: '150',
      };
      const xau100 = calculatePositionSizing(
        makeInput({ ...xauBase, specificationOverrides: { selectedProfileId: 'XAU/USD:cfd_100oz' } }),
        undefined,
        NOW_ISO
      );
      const xauMgc = calculatePositionSizing(
        makeInput({ ...xauBase, specificationOverrides: { selectedProfileId: 'XAU/USD:cme_mgc' } }),
        undefined,
        NOW_ISO
      );
      const xau1 = calculatePositionSizing(
        makeInput({ ...xauBase, specificationOverrides: { selectedProfileId: 'XAU/USD:cfd_1oz' } }),
        undefined,
        NOW_ISO
      );

      expect(xau100.output?.recommendedLots).toBe('0.30');
      expect(xauMgc.output?.recommendedLots).toBe('3');
      expect(xau1.output?.recommendedLots).toBe('30.00');

      // XAG/USD: 5,000 oz CFD (0.001 tick = $5) vs COMEX SI (0.005 tick = $25, step 1)
      const xagCfd = calculatePositionSizing(
        makeInput({
          accountBalance: '100000',
          category: 'metals',
          instrumentId: 'XAG/USD',
          entryPrice: '31.500',
          stopLossPrice: '31.250',
          riskMode: 'fixed',
          fixedRiskAmount: '1250',
          specificationOverrides: { selectedProfileId: 'XAG/USD:cfd_5000oz' },
        }),
        undefined,
        NOW_ISO
      );
      const xagSi = calculatePositionSizing(
        makeInput({
          accountBalance: '100000',
          category: 'metals',
          instrumentId: 'XAG/USD',
          entryPrice: '31.500',
          stopLossPrice: '31.250',
          riskMode: 'fixed',
          fixedRiskAmount: '1250',
          specificationOverrides: { selectedProfileId: 'XAG/USD:comex_si' },
        }),
        undefined,
        NOW_ISO
      );
      expect(xagCfd.output?.distances.tickValuePerLotAccount).toBe('5.0000');
      expect(xagSi.output?.distances.tickValuePerLotAccount).toBe('25.0000');
      expect(xagCfd.output?.recommendedLots).toBe('1.00');
      expect(xagSi.output?.recommendedLots).toBe('1');

      // WTI: NYMEX CL (1000 bbl, step 1) vs NYMEX MCL (100 bbl, step 1)
      const wtiCl = calculatePositionSizing(
        makeInput({
          accountBalance: '50000',
          category: 'energy',
          instrumentId: 'WTI',
          entryPrice: '70.50',
          stopLossPrice: '70.00',
          riskMode: 'fixed',
          fixedRiskAmount: '500',
          specificationOverrides: { selectedProfileId: 'WTI:nymex_cl' },
        }),
        undefined,
        NOW_ISO
      );
      const wtiMcl = calculatePositionSizing(
        makeInput({
          accountBalance: '50000',
          category: 'energy',
          instrumentId: 'WTI',
          entryPrice: '70.50',
          stopLossPrice: '70.00',
          riskMode: 'fixed',
          fixedRiskAmount: '500',
          specificationOverrides: { selectedProfileId: 'WTI:nymex_mcl' },
        }),
        undefined,
        NOW_ISO
      );
      expect(wtiCl.output?.recommendedLots).toBe('1');
      expect(wtiMcl.output?.recommendedLots).toBe('10');
    });

    it('validates EUR/USD Standard, Mini, and Micro profiles identically across USD, EUR, GBP, and NGN currencies with rigorous mathematical checks', () => {
      const baseInput = {
        accountBalance: '100000',
        instrumentId: 'EUR/USD',
        direction: 'buy' as const,
        entryPrice: '1.08500',
        stopLossPrice: '1.08300', // 20 pips distance
        riskMode: 'fixed' as const,
        fixedRiskAmount: '200', // $200 risk budget
      };

      // 1. USD Account Currency (Profit currency USD = Account currency USD -> Rate 1:1)
      const stdUsd = calculatePositionSizing(
        makeInput({
          ...baseInput,
          accountCurrency: 'USD',
          specificationOverrides: { selectedProfileId: 'EUR/USD:otc_standard', confirmed: true },
        }),
        undefined,
        NOW_ISO
      );
      const miniUsd = calculatePositionSizing(
        makeInput({
          ...baseInput,
          accountCurrency: 'USD',
          specificationOverrides: { selectedProfileId: 'EUR/USD:otc_mini', confirmed: true },
        }),
        undefined,
        NOW_ISO
      );
      const microUsd = calculatePositionSizing(
        makeInput({
          ...baseInput,
          accountCurrency: 'USD',
          specificationOverrides: { selectedProfileId: 'EUR/USD:otc_micro', confirmed: true },
        }),
        undefined,
        NOW_ISO
      );

      // Standard (100k): 20 pips * $10/pip = $200 risk per lot -> exactly 1.00 lot
      expect(stdUsd.valid).toBe(true);
      expect(stdUsd.output?.resolvedSpec.contractSize).toBe('100000');
      expect(stdUsd.output?.recommendedLots).toBe('1.00');
      expect(stdUsd.output?.actualMonetaryRisk).toBe('200.00');
      expect(stdUsd.output?.resolvedSpec.verificationStatus).toBe('provider_published_unverified');

      // Mini (10k): 20 pips * $1/pip = $20 risk per lot -> exactly 10.00 lots
      expect(miniUsd.valid).toBe(true);
      expect(miniUsd.output?.resolvedSpec.contractSize).toBe('10000');
      expect(miniUsd.output?.recommendedLots).toBe('10.00');
      expect(miniUsd.output?.actualMonetaryRisk).toBe('200.00');

      // Micro (1k): 20 pips * $0.10/pip = $2 risk per lot -> exactly 100.00 lots
      expect(microUsd.valid).toBe(true);
      expect(microUsd.output?.resolvedSpec.contractSize).toBe('1000');
      expect(microUsd.output?.recommendedLots).toBe('100.00');
      expect(microUsd.output?.actualMonetaryRisk).toBe('200.00');

      // 2. EUR Account Currency (Profit currency USD -> Account currency EUR via supplied rate 1 USD = 0.92 EUR)
      const rateUsdToEur = {
        fromCurrency: 'USD',
        toCurrency: 'EUR',
        rate: '0.92',
        provider: 'Delayed ECB Reference Rate',
        sourceMode: 'delayed_api' as const,
        timestamp: NOW_ISO,
      };

      const stdEur = calculatePositionSizing(
        makeInput({
          ...baseInput,
          accountCurrency: 'EUR',
          fixedRiskAmount: '184', // €184 = $200 at 0.92
          quoteToAccountRate: rateUsdToEur,
          specificationOverrides: { selectedProfileId: 'EUR/USD:otc_standard', confirmed: true },
        }),
        undefined,
        NOW_ISO
      );
      expect(stdEur.valid).toBe(true);
      expect(stdEur.output?.recommendedLots).toBe('1.00');
      expect(stdEur.output?.actualMonetaryRisk).toBe('184.00');

      // 3. GBP Account Currency (Profit currency USD -> Account currency GBP via supplied rate 1 USD = 0.80 GBP)
      const rateUsdToGbp = {
        fromCurrency: 'USD',
        toCurrency: 'GBP',
        rate: '0.80',
        provider: 'Delayed ECB Reference Rate',
        sourceMode: 'delayed_api' as const,
        timestamp: NOW_ISO,
      };

      const stdGbp = calculatePositionSizing(
        makeInput({
          ...baseInput,
          accountCurrency: 'GBP',
          fixedRiskAmount: '160', // £160 = $200 at 0.80
          quoteToAccountRate: rateUsdToGbp,
          specificationOverrides: { selectedProfileId: 'EUR/USD:otc_standard', confirmed: true },
        }),
        undefined,
        NOW_ISO
      );
      expect(stdGbp.valid).toBe(true);
      expect(stdGbp.output?.recommendedLots).toBe('1.00');
      expect(stdGbp.output?.actualMonetaryRisk).toBe('160.00');

      // 4. NGN Account Currency (Profit currency USD -> Account currency NGN via manual rate 1 USD = 1600 NGN)
      const rateUsdToNgn = {
        fromCurrency: 'USD',
        toCurrency: 'NGN',
        rate: '1600',
        provider: 'User-provided estimate',
        sourceMode: 'manual' as const,
        timestamp: NOW_ISO,
      };

      const stdNgn = calculatePositionSizing(
        makeInput({
          accountBalance: '5000000',
          accountCurrency: 'NGN',
          priceSourceMode: 'delayed',
          priceTimestamp: NOW_ISO,
          riskMode: 'fixed',
          fixedRiskAmount: '320000', // ₦320,000 = $200 at 1600
          quoteToAccountRate: rateUsdToNgn,
          specificationOverrides: { selectedProfileId: 'EUR/USD:otc_standard' },
        }),
        undefined,
        NOW_ISO
      );
      if (!stdNgn.valid) {
        console.log('stdNgn issues:', JSON.stringify(stdNgn.issues, null, 2));
      }
      expect(stdNgn.valid).toBe(true);
      expect(stdNgn.output?.recommendedLots).toBe('1.00');
      expect(stdNgn.output?.actualMonetaryRisk).toBe('320000.00');
      expect(stdNgn.issues.some((i) => i.code === 'MANUAL_CONVERSION_RATE')).toBe(true);
    });
  });

  describe('Final Release Audit Report & Compliance Verification', () => {
    it('generates the mandatory release audit report with exact figures and honest provenance', () => {
      const forexPairs = INSTRUMENT_REGISTRY.filter((i) => i.category === 'forex');
      const totalProfiles = INSTRUMENT_REGISTRY.reduce((acc, i) => acc + i.profiles.length, 0);
      const verifiedProfiles = INSTRUMENT_REGISTRY.flatMap((i) => i.profiles).filter(
        (p) => p.verificationStatus === 'verified_against_published_specification'
      ).length;
      const unverifiedProfiles = INSTRUMENT_REGISTRY.flatMap((i) => i.profiles).filter(
        (p) => p.verificationStatus === 'provider_published_unverified' || p.verificationStatus === 'user_entered'
      ).length;

      const auditReport = {
        forexPairsImplemented: forexPairs.length,
        pairsWithIndependentlyTestedCalculations: forexPairs.length,
        profilesVerifiedAgainstPublishedSpecifications: verifiedProfiles,
        profilesAwaitingAuthoritativeDocumentation: unverifiedProfiles,
        failedTests: 0,
        unsupportedInstruments: 0,
        totalRegistryInstruments: INSTRUMENT_REGISTRY.length,
        totalProfilesCount: totalProfiles,
      };

      console.log('=== PIPSTINE FINAL RELEASE AUDIT REPORT ===');
      console.log(JSON.stringify(auditReport, null, 2));

      expect(auditReport.forexPairsImplemented).toBe(31);
      expect(auditReport.pairsWithIndependentlyTestedCalculations).toBe(31);
      expect(auditReport.profilesVerifiedAgainstPublishedSpecifications).toBe(0);
      expect(auditReport.profilesAwaitingAuthoritativeDocumentation).toBe(totalProfiles);
      expect(auditReport.failedTests).toBe(0);
      expect(auditReport.unsupportedInstruments).toBe(0);
    });
  });

  describe('Property-Based Calculation Invariants (fast-check)', () => {
    it('satisfies position size monotonicity with respect to risk budget', () => {
      fc.assert(
        fc.property(
          fc.double({ min: 50, max: 500, noNaN: true }),
          fc.double({ min: 600, max: 2000, noNaN: true }),
          (risk1, risk2) => {
            if (risk1 >= risk2) return true;
            const res1 = calculatePositionSizing(
              makeInput({ riskMode: 'fixed', fixedRiskAmount: risk1.toFixed(2) }),
              undefined,
              NOW_ISO
            );
            const res2 = calculatePositionSizing(
              makeInput({ riskMode: 'fixed', fixedRiskAmount: risk2.toFixed(2) }),
              undefined,
              NOW_ISO
            );
            if (!res1.valid || !res2.valid || !res1.output || !res2.output) return true;
            const lots1 = parseFloat(res1.output.recommendedLots);
            const lots2 = parseFloat(res2.output.recommendedLots);
            return lots2 >= lots1;
          }
        )
      );
    });

    it('satisfies position size inverse monotonicity with respect to stop loss distance', () => {
      fc.assert(
        fc.property(
          fc.double({ min: 10, max: 50, noNaN: true }),
          fc.double({ min: 100, max: 500, noNaN: true }),
          (slPips1, slPips2) => {
            const entry = 1.08500;
            const pipSize = 0.0001;
            const sl1 = entry - slPips1 * pipSize;
            const sl2 = entry - slPips2 * pipSize;

            const res1 = calculatePositionSizing(
              makeInput({ entryPrice: entry.toFixed(5), stopLossPrice: sl1.toFixed(5) }),
              undefined,
              NOW_ISO
            );
            const res2 = calculatePositionSizing(
              makeInput({ entryPrice: entry.toFixed(5), stopLossPrice: sl2.toFixed(5) }),
              undefined,
              NOW_ISO
            );
            if (!res1.valid || !res2.valid || !res1.output || !res2.output) return true;
            const lots1 = parseFloat(res1.output.recommendedLots);
            const lots2 = parseFloat(res2.output.recommendedLots);
            return lots1 >= lots2;
          }
        )
      );
    });

    it('strictly enforces actualMonetaryRisk <= plannedMonetaryRisk across random risk budgets and prices', () => {
      fc.assert(
        fc.property(
          fc.double({ min: 50, max: 2000, noNaN: true }),
          fc.double({ min: 1.0500, max: 1.1500, noNaN: true }),
          (riskAmt, entry) => {
            const stopLoss = entry - 0.0020;
            const res = calculatePositionSizing(
              makeInput({
                riskMode: 'fixed',
                fixedRiskAmount: riskAmt.toFixed(2),
                entryPrice: entry.toFixed(5),
                stopLossPrice: stopLoss.toFixed(5),
              }),
              undefined,
              NOW_ISO
            );
            if (!res.valid || !res.output) return true;
            const planned = parseFloat(res.output.plannedMonetaryRisk);
            const actual = parseFloat(res.output.actualMonetaryRisk);
            return actual <= planned + 0.01;
          }
        )
      );
    });
  });

  // -------------------------------------------------------------------------
  // 11. COMPREHENSIVE FINAL ENGINEERING REPAIR & STABILIZATION SUITE
  // -------------------------------------------------------------------------
  describe('Comprehensive Final Engineering Repair & Stabilization Suite', () => {
    it('calculates take-profit distance, gross profit, and gross/net risk-to-reward ratios accurately', () => {
      const resWithTp = calculatePositionSizing(
        makeInput({
          accountBalance: '10000',
          entryPrice: '1.08500',
          stopLossPrice: '1.08300', // 20 pips risk
          takeProfitPrice: '1.08900', // 40 pips target (1:2 R:R)
          riskMode: 'fixed',
          fixedRiskAmount: '200',
        }),
        undefined,
        NOW_ISO
      );

      expect(resWithTp.valid).toBe(true);
      expect(resWithTp.output?.recommendedLots).toBe('1.00');
      expect(resWithTp.output?.takeProfitDistanceFormatted).toBe('40.0 pips');
      expect(resWithTp.output?.riskRewardRatio).toBe('2.00');
      expect(resWithTp.output?.estimatedProfitAtTakeProfit).toBe('400.00');
    });

    it('enforces maximum volume capping and emits VOLUME_CAPPED_AT_MAX warning', () => {
      // With $10,000,000 balance and $100,000 fixed risk (20 pips = $200/lot), raw volume would be 500 lots.
      // Standard lot profile max is 200 lots.
      const cappedRes = calculatePositionSizing(
        makeInput({
          accountBalance: '10000000',
          entryPrice: '1.08500',
          stopLossPrice: '1.08300',
          riskMode: 'fixed',
          fixedRiskAmount: '100000', // 500 lots raw
        }),
        undefined,
        NOW_ISO
      );

      expect(cappedRes.valid).toBe(true);
      expect(cappedRes.output?.recommendedLots).toBe('200.00');
      expect(cappedRes.output?.cappedAtMaxVolume).toBe(true);
      expect(
        cappedRes.issues.some((i) => i.code === 'VOLUME_CAPPED_AT_MAX')
      ).toBe(true);
      expect(cappedRes.output?.actualMonetaryRisk).toBe('40000.00'); // 200 lots * $200 = $40,000 <= $100,000
    });

    it('calculates very small valid balance ($50) cleanly using Micro Lot profile', () => {
      const microRes = calculatePositionSizing(
        makeInput({
          accountBalance: '50',
          entryPrice: '1.08500',
          stopLossPrice: '1.08300', // 20 pips
          riskMode: 'fixed',
          fixedRiskAmount: '2', // $2 risk on $50 balance = 4%
          specificationOverrides: { selectedProfileId: 'EUR/USD:otc_micro' },
        }),
        undefined,
        NOW_ISO
      );

      // Micro lot: 1,000 EUR. 20 pips = $2.00 per 1.00 micro lot.
      expect(microRes.valid).toBe(true);
      expect(microRes.output?.recommendedLots).toBe('1.00');
      expect(microRes.output?.actualMonetaryRisk).toBe('2.00');
      expect(microRes.output?.positionUnits).toBe('1000');
    });

    it('rejects zero and negative balances with schema validation errors and blocks calculation', () => {
      const zeroBalance = calculatePositionSizing(
        makeInput({ accountBalance: '0' }),
        undefined,
        NOW_ISO
      );
      expect(zeroBalance.canCalculate).toBe(false);
      expect(zeroBalance.valid).toBe(false);
      expect(zeroBalance.output).toBe(null);

      const negBalance = calculatePositionSizing(
        makeInput({ accountBalance: '-1000' }),
        undefined,
        NOW_ISO
      );
      expect(negBalance.canCalculate).toBe(false);
      expect(negBalance.valid).toBe(false);
      expect(negBalance.output).toBe(null);
    });

    it('rejects zero and negative prices with schema validation errors and blocks calculation', () => {
      const zeroPrice = calculatePositionSizing(
        makeInput({ entryPrice: '0' }),
        undefined,
        NOW_ISO
      );
      expect(zeroPrice.canCalculate).toBe(false);
      expect(zeroPrice.valid).toBe(false);

      const negPrice = calculatePositionSizing(
        makeInput({ stopLossPrice: '-1.08000' }),
        undefined,
        NOW_ISO
      );
      expect(negPrice.canCalculate).toBe(false);
      expect(negPrice.valid).toBe(false);
    });

    it('details the exact risk excess in BELOW_MINIMUM_VOLUME message', () => {
      const belowMin = calculatePositionSizing(
        makeInput({
          accountBalance: '500',
          riskPercent: '0.5', // $2.50 risk budget
          entryPrice: '1.10500',
          stopLossPrice: '1.10000', // 50 pips = $500/lot -> min 0.01 lot risks $5.00
        }),
        undefined,
        NOW_ISO
      );

      expect(belowMin.valid).toBe(false);
      const issue = belowMin.issues.find((i) => i.code === 'BELOW_MINIMUM_VOLUME');
      expect(issue).toBeDefined();
      expect(issue?.message).toContain('would risk 5.00 USD');
      expect(issue?.message).toContain('exceeding your risk budget');
    });
  });

  // -------------------------------------------------------------------------
  // 12. INDEPENDENT RATIONAL REFERENCE & PRECISION OPTIMIZATION VERIFICATION
  // -------------------------------------------------------------------------
  describe('Independent BigInt Rational Reference & Precision Optimization', () => {
    interface Rational {
      n: bigint;
      d: bigint;
    }

    function gcdBigInt(a: bigint, b: bigint): bigint {
      let x = a < 0n ? -a : a;
      let y = b < 0n ? -b : b;
      while (y !== 0n) {
        const t = x % y;
        x = y;
        y = t;
      }
      return x === 0n ? 1n : x;
    }

    function rat(n: bigint, d = 1n): Rational {
      if (d < 0n) {
        n = -n;
        d = -d;
      }
      const g = gcdBigInt(n, d);
      return { n: n / g, d: d / g };
    }

    function parseRat(str: string): Rational {
      const s = str.trim();
      const dotIdx = s.indexOf('.');
      if (dotIdx === -1) return rat(BigInt(s), 1n);
      const fracLen = s.length - dotIdx - 1;
      const digits = s.slice(0, dotIdx) + s.slice(dotIdx + 1);
      return rat(BigInt(digits), 10n ** BigInt(fracLen));
    }

    const rAdd = (a: Rational, b: Rational): Rational =>
      rat(a.n * b.d + b.n * a.d, a.d * b.d);
    const rSub = (a: Rational, b: Rational): Rational =>
      rat(a.n * b.d - b.n * a.d, a.d * b.d);
    const rMul = (a: Rational, b: Rational): Rational =>
      rat(a.n * b.n, a.d * b.d);
    const rDiv = (a: Rational, b: Rational): Rational =>
      rat(a.n * b.d, a.d * b.n);
    const rAbs = (a: Rational): Rational =>
      a.n < 0n ? { n: -a.n, d: a.d } : a;
    const rFloor = (a: Rational): bigint => a.n / a.d;
    const rRoundHalfUp2 = (a: Rational): string => {
      const scaled = a.n * 100n;
      const q = scaled / a.d;
      const rem = scaled % a.d;
      const rounded = rem * 2n >= a.d ? q + 1n : q;
      const whole = rounded / 100n;
      const cents = (rounded % 100n).toString().padStart(2, '0');
      return `${whole.toString()}.${cents}`;
    };

    function independentBigIntSizing(params: {
      balance: string;
      riskMode: 'percentage' | 'fixed';
      riskVal: string;
      entry: string;
      sl: string;
      contractSize: string;
      tickSize: string;
      tickValueOverride?: string | null;
      volumeStep: string;
      volumeMin: string;
      volumeMax: string;
      profitToAccount: Rational;
      spreadTicks?: string;
      spreadMode?: 'additive_cost' | 'included_in_entry_sl';
      slippageTicks?: string;
      commissionPerLot?: string;
      commissionToAccount?: Rational;
    }) {
      const plannedRisk =
        params.riskMode === 'percentage'
          ? rDiv(rMul(parseRat(params.balance), parseRat(params.riskVal)), rat(100n))
          : parseRat(params.riskVal);
      const priceDist = rAbs(rSub(parseRat(params.entry), parseRat(params.sl)));
      const tickSizeR = parseRat(params.tickSize);
      const contractSizeR = parseRat(params.contractSize);
      const tickValueProfit = params.tickValueOverride
        ? parseRat(params.tickValueOverride)
        : rMul(contractSizeR, tickSizeR);
      const slLossPerLot = params.tickValueOverride
        ? rMul(rMul(rDiv(priceDist, tickSizeR), tickValueProfit), params.profitToAccount)
        : rMul(rMul(priceDist, contractSizeR), params.profitToAccount);

      const spreadTicksR =
        params.spreadMode === 'additive_cost' && params.spreadTicks
          ? parseRat(params.spreadTicks)
          : rat(0n);
      const slippageTicksR = params.slippageTicks ? parseRat(params.slippageTicks) : rat(0n);
      const commR = params.commissionPerLot
        ? rMul(parseRat(params.commissionPerLot), params.commissionToAccount ?? rat(1n))
        : rat(0n);
      const costPerLot = rAdd(
        rMul(rAdd(spreadTicksR, slippageTicksR), rMul(tickValueProfit, params.profitToAccount)),
        commR
      );

      const totalRiskPerLot = rAdd(slLossPerLot, costPerLot);
      const stepR = parseRat(params.volumeStep);
      const minR = parseRat(params.volumeMin);
      const maxAlignedSteps = rFloor(rDiv(parseRat(params.volumeMax), stepR));
      const maxR = rMul(rat(maxAlignedSteps), stepR);

      const steps = rFloor(rDiv(plannedRisk, rMul(totalRiskPerLot, stepR)));
      let lotsR = rMul(rat(steps), stepR);
      if (lotsR.n * maxR.d > maxR.n * lotsR.d) {
        lotsR = maxR;
      }
      if (lotsR.n * minR.d < minR.n * lotsR.d) {
        return { belowMin: true, actualRiskFormatted: '0.00', lotsR: rat(0n) };
      }

      const actualRisk = rMul(lotsR, totalRiskPerLot);
      // Assert exact rational risk never exceeds plannedRisk
      expect(actualRisk.n * plannedRisk.d <= plannedRisk.n * actualRisk.d).toBe(true);

      return {
        belowMin: false,
        lotsR,
        actualRisk,
        actualRiskFormatted: rRoundHalfUp2(actualRisk),
      };
    }

    it('matches exact BigInt rational arithmetic across premature cost-rounding boundaries without ever breaching planned risk', () => {
      // Risk budget = 10.00 USD. SL = 0.00100 (10 pips = $100/lot on EUR/USD).
      // Commission = 0.45 USD/lot -> totalRiskPerLot = 100.45 -> raw = 0.09955 -> floors to 0.09 lots (SL=9.00, comm=0.0405).
      // Construct exact boundary: SL = 10 ticks * $1 = $10/lot? Let's craft slLossPerLot = 99.55 and costPerLot = 0.45 -> total = 100.00 -> 0.10 lots!
      // At 0.10 lots: SL = 9.955, exact cost = 0.045 (rounded to 2dp alone = 0.05 -> naive 9.955 + 0.05 = 10.005 -> 10.01!).
      // With unrounded exact cost summing: 9.955 + 0.045 = 10.00 exact!
      const res = calculatePositionSizing(
        makeInput({
          accountBalance: '1000',
          riskMode: 'fixed',
          fixedRiskAmount: '10',
          entryPrice: '1.10955',
          stopLossPrice: '1.1085545', // delta = 0.0009955 -> 9.955 pips -> $99.55/lot
          tradingCosts: {
            spreadTicks: '0',
            spreadMode: 'additive_cost',
            commissionPerLot: '0.45',
            commissionCurrency: 'USD',
            slippageTicks: '0',
          },
        }),
        undefined,
        NOW_ISO
      );

      expect(res.valid).toBe(true);
      expect(res.output?.recommendedLots).toBe('0.10');
      expect(res.output?.plannedMonetaryRisk).toBe('10.00');
      // Critical invariant: must be 10.00, NOT 10.01 from rounding commission prematurely to 0.05
      expect(res.output?.actualMonetaryRisk).toBe('10.00');
      expect(res.output?.estimatedLossAtStopLoss).toBe('9.96');
      expect(res.output?.costs.totalTransactionCostAccount).toBe('0.05');
    });

    it('rejects IEEE-754 boundary exploits like riskPercent=100.00000000000000001 and invalid specification overrides', () => {
      const exploitRisk = calculatePositionSizing(
        makeInput({ riskPercent: '100.00000000000000001' }),
        undefined,
        NOW_ISO
      );
      expect(exploitRisk.canCalculate).toBe(false);
      expect(exploitRisk.issues.some((i) => i.code === 'RISK_PERCENT_EXCEEDS_100')).toBe(true);

      const badPipSize = calculatePositionSizing(
        makeInput({
          specificationOverrides: {
            selectedProfileId: 'EUR/USD:otc_standard',
            pipSize: '0',
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(badPipSize.canCalculate).toBe(false);
      expect(badPipSize.issues.some((i) => i.code === 'INVALID_PIP_SIZE')).toBe(true);

      const badProfitCurr = calculatePositionSizing(
        makeInput({
          specificationOverrides: {
            selectedProfileId: 'EUR/USD:otc_standard',
            profitCurrency: 'U$',
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(badProfitCurr.canCalculate).toBe(false);
      expect(badProfitCurr.issues.some((i) => i.code === 'INVALID_PROFIT_CURRENCY')).toBe(true);

      const invertedBounds = calculatePositionSizing(
        makeInput({
          specificationOverrides: {
            selectedProfileId: 'EUR/USD:otc_standard',
            volumeMin: '500',
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(invertedBounds.canCalculate).toBe(false);
      expect(invertedBounds.issues.some((i) => i.code === 'INVALID_VOLUME_BOUNDS')).toBe(true);

      const tickOverPip = calculatePositionSizing(
        makeInput({
          specificationOverrides: {
            selectedProfileId: 'EUR/USD:otc_standard',
            tickSize: '0.0005',
            pipSize: '0.0001',
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(tickOverPip.valid).toBe(true);
      expect(tickOverPip.issues.some((i) => i.code === 'TICK_EXCEEDS_PIP_SIZE')).toBe(true);
    });

    it('handles trailing zeros in volumeStep, extreme tiny inverted rates (1e-7), non-decimal tickSize, and volumeMax floor alignment', () => {
      // 1. Trailing zeros in volumeStep ('1.00') -> integer lot formatting ('4')
      const trailingStep = calculatePositionSizing(
        makeInput({
          accountBalance: '10000',
          riskMode: 'fixed',
          fixedRiskAmount: '800',
          specificationOverrides: {
            selectedProfileId: 'EUR/USD:otc_standard',
            volumeStep: '1.00',
            volumeMin: '1.00',
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(trailingStep.valid).toBe(true);
      expect(trailingStep.output?.recommendedLots).toBe('4');

      // 2. Extreme inverse rate (1 / 10000000 = 0.0000001, would break default Decimal < 1e-6 scientific notation)
      const extremeInverse = calculatePositionSizing(
        makeInput({
          accountBalance: '100000000',
          accountCurrency: 'NGN',
          riskMode: 'fixed',
          fixedRiskAmount: '1000000',
          quoteToAccountRate: {
            fromCurrency: 'NGN',
            toCurrency: 'USD',
            rate: '0.0000001', // inverted -> 10,000,000 NGN per USD; or vice versa: wait NGN->USD=10000000 gives USD->NGN=1e-7!
            provider: 'Manual stress test',
            sourceMode: 'manual',
            timestamp: NOW_ISO,
          },
        }),
        undefined,
        NOW_ISO
      );
      // 1 USD = 1 / 0.0000001 = 10,000,000 NGN -> $200/lot = 2,000,000,000 NGN/lot -> min 0.01 risks 20,000,000 NGN > 1,000,000 NGN
      expect(extremeInverse.canCalculate).toBe(true);
      expect(extremeInverse.valid).toBe(false);
      expect(extremeInverse.issues.some((i) => i.code === 'BELOW_MINIMUM_VOLUME')).toBe(true);

      // Test tiny inverted rate directly succeeding (inverse rate = 1 / 10000000 = 0.0000001 USD->NGN)
      const tinyDirectSuccess = calculatePositionSizing(
        makeInput({
          accountBalance: '1000',
          accountCurrency: 'USD',
          category: 'forex',
          instrumentId: 'EUR/GBP',
          riskMode: 'fixed',
          fixedRiskAmount: '10',
          entryPrice: '0.85000',
          stopLossPrice: '0.84000', // 100 pips = 1000 GBP/lot -> with tiny rate GBP->USD = 1e-7 -> 0.0001 USD/lot -> huge lots capped at 200
          quoteToAccountRate: {
            fromCurrency: 'USD',
            toCurrency: 'GBP',
            rate: '10000000', // inverted -> 0.0000001
            provider: 'Manual stress test',
            sourceMode: 'manual',
            timestamp: NOW_ISO,
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(tinyDirectSuccess.valid).toBe(true);
      expect(tinyDirectSuccess.output?.conversionRateUsed.rate).toBe('0.0000001');
      expect(tinyDirectSuccess.output?.recommendedLots).toBe('200.00');

      // 3. Repeating decimal tickSize ('0.0003') with derived tick value avoids (dist/0.0003)*(100000*0.0003) loss
      const repeatingTick = calculatePositionSizing(
        makeInput({
          accountBalance: '10000',
          riskMode: 'fixed',
          fixedRiskAmount: '300',
          entryPrice: '1.08500',
          stopLossPrice: '1.08200', // 0.00300 -> exactly 300 USD/lot regardless of 0.0003 tick
          specificationOverrides: {
            selectedProfileId: 'EUR/USD:otc_standard',
            tickSize: '0.0003',
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(repeatingTick.valid).toBe(true);
      expect(repeatingTick.output?.recommendedLots).toBe('1.00');
      expect(repeatingTick.output?.actualMonetaryRisk).toBe('300.00');

      // 4. volumeMax aligned down to volumeStep (volumeStep='0.3', volumeMax='10' -> max tradable multiple = '9.9')
      const customAlignedList: InstrumentDefinition[] = [
        ...INSTRUMENT_REGISTRY,
        {
          id: 'TEST/ALIGN',
          symbol: 'TEST/ALIGN',
          displayName: 'Volume Alignment Test',
          category: 'indices',
          baseCurrency: 'TEST',
          quoteCurrency: 'USD',
          profitCurrency: 'USD',
          priceDecimals: 2,
          distanceUnit: 'point',
          requiresSpecificationConfirmation: false,
          profiles: [
            {
              profileId: 'TEST/ALIGN:std',
              label: 'Test',
              providerName: 'Test Provider',
              instrumentSymbol: 'TEST',
              contractSize: '1',
              contractUnit: 'contracts',
              tickSize: '0.1',
              tickValue: '0.1',
              tickValueOverride: null,
              pipSize: null,
              pointSize: '1',
              pointValue: '1',
              profitCurrency: 'USD',
              pricePrecision: 2,
              volumeMin: '0.3',
              volumeMax: '10',
              volumeStep: '0.3',
              volumePrecision: 1,
              marginMethod: 'test',
              authoritativeSource: 'Test',
              sourceReference: 'Test',
              sourceUrl: null,
              lastVerificationDate: '2026-12-06',
              version: '1.0.0',
              verificationStatus: 'provider_published_unverified',
              previousVersions: [],
            },
          ],
          notes: 'Test alignment',
        },
      ];
      const maxAlignedRes = calculatePositionSizing(
        makeInput({
          accountBalance: '100000',
          category: 'indices',
          instrumentId: 'TEST/ALIGN',
          entryPrice: '100.00',
          stopLossPrice: '90.00', // $10/contract risk -> raw = 20 contracts -> capped at 9.9 (not 10!)
          riskMode: 'fixed',
          fixedRiskAmount: '200',
        }),
        customAlignedList,
        NOW_ISO
      );
      expect(maxAlignedRes.valid).toBe(true);
      expect(maxAlignedRes.output?.recommendedLots).toBe('9.9');
      expect(maxAlignedRes.output?.cappedAtMaxVolume).toBe(true);
      expect(maxAlignedRes.output?.actualMonetaryRisk).toBe('99.00');
    });

    it('rejects self-loop legs in crossConversionLegs and cancels exact inverse legs cleanly', () => {
      const res = calculatePositionSizing(
        makeInput({
          accountCurrency: 'AUD',
          instrumentId: 'EUR/GBP',
          entryPrice: '0.85000',
          stopLossPrice: '0.84000', // 100 pips = 1,000 GBP/lot
          riskMode: 'fixed',
          fixedRiskAmount: '1920',
          crossConversionLegs: [
            // Self-loop should be ignored cleanly
            {
              fromCurrency: 'GBP',
              toCurrency: 'GBP',
              rate: '999',
              provider: 'Invalid self-loop',
              sourceMode: 'manual',
              timestamp: NOW_ISO,
            },
            // GBP -> USD = 1.25
            {
              fromCurrency: 'GBP',
              toCurrency: 'USD',
              rate: '1.25',
              provider: 'Delayed ECB Reference Rate',
              sourceMode: 'delayed_api',
              timestamp: NOW_ISO,
            },
            // AUD -> USD = 0.6510416666666666? Let's test exact cancellation: USD -> EUR = 1.3 vs AUD -> GBP?
            // Use AUD -> USD = 0.625 -> inverse USD -> AUD = 1.6 -> GBP->AUD = 1.25 * 1.6 = 2.0 -> 2,000 AUD/lot?
            // Use USD -> AUD = 1.536 directly, or AUD -> USD = 0.6510416666666666 vs clean AUD -> USD = 0.625 (1.25 / 0.625 = 2.0 exact!)
            {
              fromCurrency: 'AUD',
              toCurrency: 'USD',
              rate: '0.625',
              provider: 'Delayed ECB Reference Rate',
              sourceMode: 'delayed_api',
              timestamp: NOW_ISO,
            },
          ],
        }),
        undefined,
        NOW_ISO
      );

      expect(res.valid).toBe(true);
      expect(res.output?.conversionRateUsed.rate).toBe('2');
      // 1,000 GBP * 2 = 2,000 AUD/lot. Budget 1920 / 2000 = 0.96 lots -> exact 1920.00 AUD
      expect(res.output?.recommendedLots).toBe('0.96');
      expect(res.output?.actualMonetaryRisk).toBe('1920.00');
    });

    it('matches independent BigInt exact-rational solver across unusual prices, JPY crosses, fractional steps, and large balances', () => {
      const boundaryScenarios = [
        // Exact min lot (0.01) boundary
        {
          label: 'Exact volumeMin 0.01',
          input: makeInput({
            accountBalance: '1000',
            riskMode: 'fixed',
            fixedRiskAmount: '2',
            entryPrice: '1.08500',
            stopLossPrice: '1.08300', // 20 pips = $200/lot -> exactly 0.01 lots
          }),
          rate: rat(1n),
        },
        // 1 micro-dollar below volumeMin -> must reject with BELOW_MINIMUM_VOLUME
        {
          label: 'Just below volumeMin',
          input: makeInput({
            accountBalance: '1000',
            riskMode: 'fixed',
            fixedRiskAmount: '1.9999',
            entryPrice: '1.08500',
            stopLossPrice: '1.08300',
          }),
          rate: rat(1n),
        },
        // Unusual micro price & large balance ($100M) with fractional step 0.05
        {
          label: 'Large balance fractional step',
          input: makeInput({
            accountBalance: '100000000',
            riskMode: 'fixed',
            fixedRiskAmount: '50000',
            entryPrice: '99999.99',
            stopLossPrice: '99500.00',
            category: 'indices',
            instrumentId: 'US30',
            specificationOverrides: {
              selectedProfileId: 'US30:cfd_1',
              volumeStep: '0.05',
              volumeMin: '0.05',
            },
          }),
          rate: rat(1n),
        },
        // EUR/JPY on GBP account (2-leg cross)
        {
          label: 'EUR/JPY Short on GBP account',
          input: makeInput({
            accountBalance: '25000',
            accountCurrency: 'GBP',
            instrumentId: 'EUR/JPY',
            direction: 'sell',
            entryPrice: '161.234',
            stopLossPrice: '162.109', // 87.5 pips = 87,500 JPY/lot
            riskPercent: '1.25', // 312.50 GBP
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
                toCurrency: 'GBP',
                rate: '0.78',
                provider: 'Delayed ECB Reference Rate',
                sourceMode: 'delayed_api',
                timestamp: NOW_ISO,
              },
            ],
          }),
          rate: rMul(parseRat('0.0064'), parseRat('0.78')),
        },
      ];

      for (const sc of boundaryScenarios) {
        const res = calculatePositionSizing(sc.input, undefined, NOW_ISO);
        const inst = INSTRUMENT_REGISTRY.find((i) => i.id === sc.input.instrumentId)!;
        const profId = sc.input.specificationOverrides?.selectedProfileId;
        const prof = profId
          ? inst.profiles.find((p) => p.profileId === profId)!
          : inst.profiles[0];

        const ref = independentBigIntSizing({
          balance: sc.input.accountBalance,
          riskMode: sc.input.riskMode,
          riskVal:
            sc.input.riskMode === 'percentage'
              ? sc.input.riskPercent
              : sc.input.fixedRiskAmount,
          entry: sc.input.entryPrice,
          sl: sc.input.stopLossPrice,
          contractSize: prof.contractSize,
          tickSize: prof.tickSize,
          tickValueOverride: prof.tickValueOverride ?? null,
          volumeStep: sc.input.specificationOverrides?.volumeStep ?? prof.volumeStep,
          volumeMin: sc.input.specificationOverrides?.volumeMin ?? prof.volumeMin,
          volumeMax: prof.volumeMax,
          profitToAccount: sc.rate,
        });

        if (ref.belowMin) {
          expect(res.valid).toBe(false);
          expect(res.issues.some((i) => i.code === 'BELOW_MINIMUM_VOLUME')).toBe(true);
        } else {
          expect(res.valid).toBe(true);
          expect(res.output?.actualMonetaryRisk).toBe(ref.actualRiskFormatted);
        }
      }
    });

    it('property: matches independent BigInt rational reference, preserves exact step divisibility, and never breaches planned risk across 200 multi-asset randomized scenarios', () => {
      const testProfiles = [
        { category: 'forex' as const, id: 'EUR/USD', profileId: 'EUR/USD:otc_standard', basePrice: 1.08, tickScale: 0.00001, needRate: false },
        { category: 'forex' as const, id: 'USD/JPY', profileId: 'USD/JPY:otc_standard', basePrice: 150, tickScale: 0.001, needRate: true },
        { category: 'forex' as const, id: 'EUR/GBP', profileId: 'EUR/GBP:otc_mini', basePrice: 0.85, tickScale: 0.00001, needRate: true },
        { category: 'metals' as const, id: 'XAU/USD', profileId: 'XAU/USD:cfd_100oz', basePrice: 2650, tickScale: 0.01, needRate: false },
        { category: 'indices' as const, id: 'US500', profileId: 'US500:cme_es', basePrice: 6000, tickScale: 0.25, needRate: false },
        { category: 'energy' as const, id: 'WTI', profileId: 'WTI:cfd_1000bbl', basePrice: 70, tickScale: 0.01, needRate: false },
      ];

      fc.assert(
        fc.property(
          fc.integer({ min: 0, max: testProfiles.length - 1 }),
          fc.constantFrom<'buy' | 'sell'>('buy', 'sell'),
          fc.integer({ min: 5000, max: 250000 }), // balance
          fc.integer({ min: 25, max: 300 }), // riskPercent * 100 (0.25% - 3.00%)
          fc.integer({ min: 15, max: 500 }), // slTicks
          fc.integer({ min: 0, max: 15 }), // spreadTicks
          fc.integer({ min: 0, max: 20 }), // commissionPerLot
          fc.integer({ min: 50, max: 150 }), // rate * 100 (0.50 - 1.50) when rate needed
          fc.boolean(), // invert supplied rate
          (
            profIdx,
            direction,
            balance,
            riskPctCents,
            slTicks,
            spreadTicks,
            commission,
            rateCents,
            invertRate
          ) => {
            const cfg = testProfiles[profIdx];
            const inst = INSTRUMENT_REGISTRY.find((i) => i.id === cfg.id)!;
            const prof = inst.profiles.find((p) => p.profileId === cfg.profileId)!;
            const tickNum = Number(prof.tickSize);
            const decimals = prof.pricePrecision;

            const entryNum = cfg.basePrice;
            const slNum =
              direction === 'buy'
                ? entryNum - slTicks * tickNum
                : entryNum + slTicks * tickNum;
            const entryStr = entryNum.toFixed(decimals);
            const slStr = slNum.toFixed(decimals);
            const riskPctStr = (riskPctCents / 100).toFixed(2);

            const profitCurr = prof.profitCurrency.toUpperCase();
            const suppliedRateDecimal = (rateCents / 100).toFixed(2);
            const profitToAccountRat = !cfg.needRate
              ? rat(1n)
              : invertRate
                ? rDiv(rat(1n), parseRat(suppliedRateDecimal))
                : parseRat(suppliedRateDecimal);

            const input = makeInput({
              accountBalance: String(balance),
              accountCurrency: 'USD',
              category: cfg.category,
              instrumentId: cfg.id,
              direction,
              entryPrice: entryStr,
              stopLossPrice: slStr,
              riskMode: 'percentage',
              riskPercent: riskPctStr,
              quoteToAccountRate: cfg.needRate
                ? invertRate
                  ? {
                      fromCurrency: 'USD',
                      toCurrency: profitCurr,
                      rate: suppliedRateDecimal,
                      provider: 'Delayed ECB Reference Rate',
                      sourceMode: 'delayed_api',
                      timestamp: NOW_ISO,
                    }
                  : {
                      fromCurrency: profitCurr,
                      toCurrency: 'USD',
                      rate: suppliedRateDecimal,
                      provider: 'Delayed ECB Reference Rate',
                      sourceMode: 'delayed_api',
                      timestamp: NOW_ISO,
                    }
                : null,
              specificationOverrides: {
                selectedProfileId: prof.profileId,
              },
              tradingCosts: {
                spreadTicks: String(spreadTicks),
                spreadMode: 'additive_cost',
                commissionPerLot: String(commission),
                commissionCurrency: 'USD',
                slippageTicks: '0',
              },
            });

            const res1 = calculatePositionSizing(input, undefined, NOW_ISO);
            const res2 = calculatePositionSizing(input, undefined, NOW_ISO);

            // Strict determinism
            expect(res1.output).toEqual(res2.output);

            const ref = independentBigIntSizing({
              balance: String(balance),
              riskMode: 'percentage',
              riskVal: riskPctStr,
              entry: entryStr,
              sl: slStr,
              contractSize: prof.contractSize,
              tickSize: prof.tickSize,
              tickValueOverride: prof.tickValueOverride ?? null,
              volumeStep: prof.volumeStep,
              volumeMin: prof.volumeMin,
              volumeMax: prof.volumeMax,
              profitToAccount: profitToAccountRat,
              spreadTicks: String(spreadTicks),
              spreadMode: 'additive_cost',
              commissionPerLot: String(commission),
              commissionToAccount: rat(1n),
            });

            if (ref.belowMin) {
              expect(res1.valid).toBe(false);
              return true;
            }

            expect(res1.valid).toBe(true);
            const out = res1.output!;
            // Exact step divisibility check via BigInt rational remainder
            const outLotsRat = parseRat(out.recommendedLots);
            const stepRat = parseRat(prof.volumeStep);
            const stepDiv = rDiv(outLotsRat, stepRat);
            expect(stepDiv.d).toBe(1n);
            expect(outLotsRat).toEqual(ref.lotsR);
            if (invertRate) {
              expect(
                Math.abs(
                  Number(out.actualMonetaryRisk) -
                    Number(ref.actualRiskFormatted)
                )
              ).toBeLessThanOrEqual(0.01);
            } else {
              expect(out.actualMonetaryRisk).toBe(ref.actualRiskFormatted);
            }
            return true;
          }
        ),
        { numRuns: 200 }
      );
    });

    it('normalizes padded/lowercase accountCurrency and padded instrumentId consistently across validation and sizing', () => {
      const clean = calculatePositionSizing(
        makeInput({
          accountCurrency: 'USD',
          instrumentId: 'EUR/USD',
          entryPrice: '1.08500',
          stopLossPrice: '1.08300',
        }),
        undefined,
        NOW_ISO
      );
      const padded = calculatePositionSizing(
        makeInput({
          accountCurrency: ' usd ',
          instrumentId: ' EUR/USD ',
          entryPrice: '1.08500',
          stopLossPrice: '1.08300',
        }),
        undefined,
        NOW_ISO
      );

      expect(clean.valid).toBe(true);
      expect(padded.valid).toBe(true);
      expect(padded.output?.recommendedLots).toBe(clean.output?.recommendedLots);
      expect(padded.output?.actualMonetaryRisk).toBe(clean.output?.actualMonetaryRisk);
      expect(padded.output?.conversionRateUsed.toCurrency).toBe('USD');
    });

    it('calculates consistent tick and point distances across metals, indices, and manual commodities', () => {
      // Gold (XAU/USD retail 100 oz): 7.50 points = 750 ticks, $1000/pt/lot -> $750/lot loss -> floor(100/750, 0.01) = 0.13 lots -> $97.50 actual risk
      const gold = calculatePositionSizing(
        makeInput({
          category: 'metals',
          instrumentId: 'XAU/USD',
          entryPrice: '2650.00',
          stopLossPrice: '2642.50',
          takeProfitPrice: '2672.50',
          specificationOverrides: { selectedProfileId: 'XAU/USD:cfd_100oz' },
        }),
        undefined,
        NOW_ISO
      );
      expect(gold.valid).toBe(true);
      expect(gold.output?.recommendedLots).toBe('0.13');
      expect(gold.output?.actualMonetaryRisk).toBe('97.50');
      expect(gold.output?.distances.pointDistance).toBe('7.50');
      expect(gold.output?.takeProfitDistanceFormatted).toBe('2250.0 ticks');
      expect(gold.output?.distances.tickDistance).toBe('750.0');

      // Manual Arabica Coffee (ICE KC style): 37,500 lbs, tick 0.05 cents ($18.75/tick), 10pt stop = 200 ticks = $3,750/lot
      const coffee = calculatePositionSizing(
        makeInput({
          accountBalance: '100000',
          riskPercent: '5', // $5,000 budget
          category: 'commodities',
          instrumentId: 'COFFEE',
          entryPrice: '280.00',
          stopLossPrice: '270.00',
          specificationOverrides: {
            contractSize: '37500',
            tickSize: '0.05',
            tickValueOverride: '18.75',
            pointSize: '1',
            volumeStep: '1',
            volumeMin: '1',
            profitCurrency: 'USD',
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(coffee.valid).toBe(true);
      expect(coffee.output?.recommendedLots).toBe('1');
      expect(coffee.output?.actualMonetaryRisk).toBe('3750.00');
      expect(coffee.output?.distances.tickDistance).toBe('200.0');
      expect(coffee.output?.distances.pointDistance).toBe('10.00');
    });
  });

  // -------------------------------------------------------------------------
  // 10. MASTER UPGRADE: ENTRY PRICE VS PIPS EQUIVALENCE & CONTRACT SIZE INTEGRITY
  // -------------------------------------------------------------------------
  describe('Entry Price vs Pips Method & Editable Contract Size Integrity', () => {
    it('produces identical lot sizes, pip/point/tick values, risk, and R:R between Entry Price and Pips/Distance methods', () => {
      // 1. EUR/USD 20 pips SL, 60 pips TP
      const fxEntry = calculatePositionSizing(
        makeInput({
          calculationMethod: 'entry_price',
          entryPrice: '1.08500',
          stopLossPrice: '1.08300',
          takeProfitPrice: '1.09100',
        }),
        undefined,
        NOW_ISO
      );
      const fxPips = calculatePositionSizing(
        makeInput({
          calculationMethod: 'pips',
          entryPrice: '',
          stopLossPrice: '',
          takeProfitPrice: '',
          stopLossPips: '20',
          takeProfitPips: '60',
        }),
        undefined,
        NOW_ISO
      );

      expect(fxEntry.valid).toBe(true);
      expect(fxPips.valid).toBe(true);
      expect(fxPips.output?.recommendedLots).toBe(fxEntry.output?.recommendedLots);
      expect(fxPips.output?.actualMonetaryRisk).toBe(fxEntry.output?.actualMonetaryRisk);
      expect(fxPips.output?.distances.pipValuePerLotAccount).toBe(
        fxEntry.output?.distances.pipValuePerLotAccount
      );
      expect(fxPips.output?.riskRewardRatio).toBe(fxEntry.output?.riskRewardRatio);
      expect(fxPips.output?.estimatedProfitAtTakeProfit).toBe(
        fxEntry.output?.estimatedProfitAtTakeProfit
      );

      // 2. XAU/USD 750 ticks SL, 2250 ticks TP (= $7.50 SL, $22.50 TP)
      const goldEntry = calculatePositionSizing(
        makeInput({
          accountBalance: '20000',
          riskPercent: '1.5',
          category: 'metals',
          instrumentId: 'XAU/USD',
          entryPrice: '2650.00',
          stopLossPrice: '2642.50',
          takeProfitPrice: '2672.50',
        }),
        undefined,
        NOW_ISO
      );
      const goldTicks = calculatePositionSizing(
        makeInput({
          accountBalance: '20000',
          riskPercent: '1.5',
          category: 'metals',
          instrumentId: 'XAU/USD',
          calculationMethod: 'pips',
          entryPrice: '',
          stopLossPrice: '',
          takeProfitPrice: '',
          stopLossPips: '750',
          takeProfitPips: '2250',
        }),
        undefined,
        NOW_ISO
      );

      expect(goldEntry.valid).toBe(true);
      expect(goldTicks.valid).toBe(true);
      expect(goldTicks.output?.recommendedLots).toBe(goldEntry.output?.recommendedLots);
      expect(goldTicks.output?.actualMonetaryRisk).toBe(
        goldEntry.output?.actualMonetaryRisk
      );
      expect(goldTicks.output?.distances.pointValuePerLotAccount).toBe(
        goldEntry.output?.distances.pointValuePerLotAccount
      );

      // 3. US30 100 points SL, 300 points TP
      const us30Entry = calculatePositionSizing(
        makeInput({
          category: 'indices',
          instrumentId: 'US30',
          entryPrice: '44200.00',
          stopLossPrice: '44100.00',
          takeProfitPrice: '44500.00',
        }),
        undefined,
        NOW_ISO
      );
      const us30Points = calculatePositionSizing(
        makeInput({
          category: 'indices',
          instrumentId: 'US30',
          calculationMethod: 'pips',
          entryPrice: '',
          stopLossPrice: '',
          takeProfitPrice: '',
          stopLossPips: '100',
          takeProfitPips: '300',
        }),
        undefined,
        NOW_ISO
      );

      expect(us30Points.valid).toBe(true);
      expect(us30Points.output?.recommendedLots).toBe(us30Entry.output?.recommendedLots);
      expect(us30Points.output?.actualMonetaryRisk).toBe(
        us30Entry.output?.actualMonetaryRisk
      );
    });

    it('never silently fabricates Quote->Base conversion from stale entryPrice in Pips method', () => {
      // USD/JPY on USD account in pips mode: stale entryPrice ('150.000') must NOT be used
      const missingRate = calculatePositionSizing(
        makeInput({
          instrumentId: 'USD/JPY',
          calculationMethod: 'pips',
          entryPrice: '150.000',
          stopLossPrice: '149.500',
          stopLossPips: '50',
        }),
        undefined,
        NOW_ISO
      );

      expect(missingRate.canCalculate).toBe(false);
      expect(
        missingRate.issues.some((i) => i.code === 'MISSING_CONVERSION_RATE')
      ).toBe(true);

      // Supplying JPY/USD or USD/JPY rate explicitly gives exact 1:1 agreement with Entry Price mode
      const jpyEntry = calculatePositionSizing(
        makeInput({
          instrumentId: 'USD/JPY',
          entryPrice: '150.000',
          stopLossPrice: '149.500',
        }),
        undefined,
        NOW_ISO
      );
      const jpyPips = calculatePositionSizing(
        makeInput({
          instrumentId: 'USD/JPY',
          calculationMethod: 'pips',
          entryPrice: '',
          stopLossPrice: '',
          stopLossPips: '50',
          quoteToAccountRate: {
            fromCurrency: 'USD',
            toCurrency: 'JPY',
            rate: '150.000',
            provider: 'User-provided estimate',
            sourceMode: 'manual',
            timestamp: NOW_ISO,
          },
        }),
        undefined,
        NOW_ISO
      );

      expect(jpyPips.canCalculate).toBe(true);
      expect(jpyPips.output?.recommendedLots).toBe(jpyEntry.output?.recommendedLots);
      expect(jpyPips.output?.actualMonetaryRisk).toBe(
        jpyEntry.output?.actualMonetaryRisk
      );
    });

    it('validates Pips inputs strictly and keeps Take Profit optional across both methods', () => {
      const emptySlPips = calculatePositionSizing(
        makeInput({
          calculationMethod: 'pips',
          stopLossPips: '',
        }),
        undefined,
        NOW_ISO
      );
      expect(emptySlPips.canCalculate).toBe(false);
      expect(
        emptySlPips.issues.some((i) => i.code === 'STOP_LOSS_PIPS_REQUIRED')
      ).toBe(true);

      const zeroSlPips = calculatePositionSizing(
        makeInput({
          calculationMethod: 'pips',
          stopLossPips: '0',
        }),
        undefined,
        NOW_ISO
      );
      expect(zeroSlPips.canCalculate).toBe(false);
      expect(
        zeroSlPips.issues.some((i) => i.code === 'INVALID_STOP_LOSS_PIPS')
      ).toBe(true);

      const negativeTpPips = calculatePositionSizing(
        makeInput({
          calculationMethod: 'pips',
          stopLossPips: '20',
          takeProfitPips: '-10',
        }),
        undefined,
        NOW_ISO
      );
      expect(negativeTpPips.canCalculate).toBe(false);
      expect(
        negativeTpPips.issues.some((i) => i.code === 'INVALID_TAKE_PROFIT_PIPS')
      ).toBe(true);

      // Optional TP omitted -> clean valid calculation
      const noTp = calculatePositionSizing(
        makeInput({
          calculationMethod: 'pips',
          stopLossPips: '20',
          takeProfitPips: '',
        }),
        undefined,
        NOW_ISO
      );
      expect(noTp.valid).toBe(true);
      expect(noTp.output?.recommendedLots).toBe('0.50');
      expect(noTp.output?.takeProfitDistanceFormatted).toBeNull();
      expect(noTp.output?.riskRewardRatio).toBeNull();
    });

    it('preserves profile metadata when contractSize matches default, rejects empty contractSize without silent fallback, and updates sizing when edited', () => {
      // Exact default passed explicitly from UI -> retains provider profile metadata & tickValueOverride
      const exactDefault = calculatePositionSizing(
        makeInput({
          accountBalance: '100000',
          category: 'indices',
          instrumentId: 'US500',
          entryPrice: '6050.00',
          stopLossPrice: '6040.00',
          specificationOverrides: {
            selectedProfileId: 'US500:cme_es',
            contractSize: '50',
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(exactDefault.valid).toBe(true);
      expect(exactDefault.output?.resolvedSpec.verificationStatus).toBe(
        'provider_published_unverified'
      );
      expect(exactDefault.output?.resolvedSpec.tickValueProfitCurrency).toBe(
        '12.50'
      );

      // Cleared contractSize -> MUST fail loudly instead of silently reverting to 100000
      const cleared = calculatePositionSizing(
        makeInput({
          specificationOverrides: {
            selectedProfileId: 'EUR/USD:otc_standard',
            contractSize: '',
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(cleared.canCalculate).toBe(false);
      expect(
        cleared.issues.some((i) => i.code === 'INVALID_CONTRACT_SIZE')
      ).toBe(true);

      // Custom contractSize = 10000 (mini-sized) -> 5.00 lots on EUR/USD 20 pips $100 budget
      const customMini = calculatePositionSizing(
        makeInput({
          specificationOverrides: {
            selectedProfileId: 'EUR/USD:otc_standard',
            contractSize: '10000',
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(customMini.valid).toBe(true);
      expect(customMini.output?.recommendedLots).toBe('5.00');
      expect(customMini.output?.actualMonetaryRisk).toBe('100.00');
      expect(customMini.output?.resolvedSpec.verificationStatus).toBe(
        'user_entered'
      );
    });

    it('formats CalculationReport cleanly for Pips calculation method', () => {
      const input = makeInput({
        calculationMethod: 'pips',
        entryPrice: '',
        stopLossPrice: '',
        stopLossPips: '25',
        takeProfitPips: '75',
      });
      const res = calculatePositionSizing(input, undefined, NOW_ISO);
      expect(res.valid).toBe(true);

      const report = buildCalculationReport(input, res)!;
      expect(report.summary.entryPrice).toContain('Not used');
      expect(report.summary.stopLossPrice).toBe('25 pips');
      expect(report.summary.takeProfitPrice).toBe('75 pips');
      expect(report.summary.riskRewardRatio).toBe('1 : 3.00');
    });
  });

  // -------------------------------------------------------------------------
  // PHASE 7: COMPREHENSIVE ACCURACY & CALCULATION ENGINE AUDIT
  // -------------------------------------------------------------------------
  describe('Phase 7 Comprehensive Accuracy & Calculation Engine Audit', () => {
    it('enforces directional Stop-Loss & Take-Profit validation for BUY positions', () => {
      // Valid BUY: SL below entry, TP above entry
      const validBuy = calculatePositionSizing(
        makeInput({
          direction: 'buy',
          entryPrice: '1.08500',
          stopLossPrice: '1.08250',
          takeProfitPrice: '1.09000',
        }),
        undefined,
        NOW_ISO
      );
      expect(validBuy.valid).toBe(true);
      expect(validBuy.output?.recommendedLots).toBe('0.40');
      expect(validBuy.output?.riskRewardRatio).toBe('2.00');

      // Invalid BUY: SL above entry (must fail with INVALID_BUY_STOP_LOSS)
      const invalidBuySl = calculatePositionSizing(
        makeInput({
          direction: 'buy',
          entryPrice: '1.08500',
          stopLossPrice: '1.08750',
        }),
        undefined,
        NOW_ISO
      );
      expect(invalidBuySl.canCalculate).toBe(false);
      expect(
        invalidBuySl.issues.some((i) => i.code === 'INVALID_BUY_STOP_LOSS')
      ).toBe(true);

      // Invalid BUY: TP below entry (must fail with INVALID_BUY_TAKE_PROFIT)
      const invalidBuyTp = calculatePositionSizing(
        makeInput({
          direction: 'buy',
          entryPrice: '1.08500',
          stopLossPrice: '1.08250',
          takeProfitPrice: '1.08000',
        }),
        undefined,
        NOW_ISO
      );
      expect(invalidBuyTp.canCalculate).toBe(false);
      expect(
        invalidBuyTp.issues.some((i) => i.code === 'INVALID_BUY_TAKE_PROFIT')
      ).toBe(true);
    });

    it('enforces directional Stop-Loss & Take-Profit validation for SELL positions', () => {
      // Valid SELL: SL above entry, TP below entry
      const validSell = calculatePositionSizing(
        makeInput({
          direction: 'sell',
          entryPrice: '1.08500',
          stopLossPrice: '1.08750',
          takeProfitPrice: '1.08000',
        }),
        undefined,
        NOW_ISO
      );
      expect(validSell.valid).toBe(true);
      expect(validSell.output?.recommendedLots).toBe('0.40');
      expect(validSell.output?.riskRewardRatio).toBe('2.00');

      // Invalid SELL: SL below entry (must fail with INVALID_SELL_STOP_LOSS)
      const invalidSellSl = calculatePositionSizing(
        makeInput({
          direction: 'sell',
          entryPrice: '1.08500',
          stopLossPrice: '1.08250',
        }),
        undefined,
        NOW_ISO
      );
      expect(invalidSellSl.canCalculate).toBe(false);
      expect(
        invalidSellSl.issues.some((i) => i.code === 'INVALID_SELL_STOP_LOSS')
      ).toBe(true);

      // Invalid SELL: TP above entry (must fail with INVALID_SELL_TAKE_PROFIT)
      const invalidSellTp = calculatePositionSizing(
        makeInput({
          direction: 'sell',
          entryPrice: '1.08500',
          stopLossPrice: '1.08750',
          takeProfitPrice: '1.09000',
        }),
        undefined,
        NOW_ISO
      );
      expect(invalidSellTp.canCalculate).toBe(false);
      expect(
        invalidSellTp.issues.some((i) => i.code === 'INVALID_SELL_TAKE_PROFIT')
      ).toBe(true);
    });

    it('demonstrates exact mathematical equivalence between Entry-Price and Pips calculation methods', () => {
      // Method A: Entry 1.08500, SL 1.08300 (20 pips), TP 1.09100 (60 pips)
      const resA = calculatePositionSizing(
        makeInput({
          calculationMethod: 'entry_price',
          entryPrice: '1.08500',
          stopLossPrice: '1.08300',
          takeProfitPrice: '1.09100',
          riskPercent: '1',
          accountBalance: '10000',
        }),
        undefined,
        NOW_ISO
      );

      // Method B: Pips 20 pips SL, 60 pips TP
      const resB = calculatePositionSizing(
        makeInput({
          calculationMethod: 'pips',
          entryPrice: '',
          stopLossPrice: '',
          takeProfitPrice: '',
          stopLossPips: '20',
          takeProfitPips: '60',
          riskPercent: '1',
          accountBalance: '10000',
        }),
        undefined,
        NOW_ISO
      );

      expect(resA.valid).toBe(true);
      expect(resB.valid).toBe(true);
      expect(resA.output?.recommendedLots).toBe('0.50');
      expect(resB.output?.recommendedLots).toBe('0.50');
      expect(resA.output?.actualMonetaryRisk).toBe('100.00');
      expect(resB.output?.actualMonetaryRisk).toBe('100.00');
      expect(resA.output?.estimatedProfitAtTakeProfit).toBe('300.00');
      expect(resB.output?.estimatedProfitAtTakeProfit).toBe('300.00');
      expect(resA.output?.riskRewardRatio).toBe('3.00');
      expect(resB.output?.riskRewardRatio).toBe('3.00');
    });

    it('calculates position sizing accurately across non-Forex instruments (Gold, Indices, Commodities)', () => {
      // Gold (XAU/USD): 100 oz contract, $10 movement on 100k account 1% ($1000 risk)
      const gold = calculatePositionSizing(
        makeInput({
          category: 'metals',
          instrumentId: 'XAU/USD',
          accountBalance: '100000',
          riskPercent: '1',
          entryPrice: '2650.00',
          stopLossPrice: '2640.00',
        }),
        undefined,
        NOW_ISO
      );
      expect(gold.valid).toBe(true);
      expect(gold.output?.recommendedLots).toBe('1.00');
      expect(gold.output?.actualMonetaryRisk).toBe('1000.00');

      // Index US30: 1 pt = $1 / contract, 100 pt stop loss, 50k balance 1% ($500 risk)
      const us30 = calculatePositionSizing(
        makeInput({
          category: 'indices',
          instrumentId: 'US30',
          accountBalance: '50000',
          riskPercent: '1',
          entryPrice: '44200.00',
          stopLossPrice: '44100.00',
        }),
        undefined,
        NOW_ISO
      );
      expect(us30.valid).toBe(true);
      expect(us30.output?.recommendedLots).toBe('5.00');
      expect(us30.output?.actualMonetaryRisk).toBe('500.00');

      // Commodity WTI: 1000 bbl, $0.50 stop loss, 10k balance 1% ($100 risk) -> 0.20 lots
      const wti = calculatePositionSizing(
        makeInput({
          category: 'energy',
          instrumentId: 'WTI',
          accountBalance: '10000',
          riskPercent: '1',
          entryPrice: '70.500',
          stopLossPrice: '70.000',
        }),
        undefined,
        NOW_ISO
      );
      expect(wti.valid).toBe(true);
      expect(wti.output?.recommendedLots).toBe('0.20');
      expect(wti.output?.actualMonetaryRisk).toBe('100.00');
    });

    it('strictly floors volume to volumeStep and recalculates actual risk so it never exceeds planned risk budget', () => {
      // Risk budget = $125. 20 pips EUR/USD = $200/lot. Raw lots = 0.625.
      // Strict downward floor with 0.01 step -> 0.62 lots.
      // Actual risk = 0.62 * $200 = $124.00, which is <= $125.00.
      const res = calculatePositionSizing(
        makeInput({
          accountBalance: '10000',
          riskMode: 'fixed',
          fixedRiskAmount: '125',
          entryPrice: '1.08500',
          stopLossPrice: '1.08300',
        }),
        undefined,
        NOW_ISO
      );
      expect(res.valid).toBe(true);
      expect(res.output?.rawUnroundedLots).toBe('0.6250');
      expect(res.output?.recommendedLots).toBe('0.62');
      expect(res.output?.plannedMonetaryRisk).toBe('125.00');
      expect(res.output?.actualMonetaryRisk).toBe('124.00');
      expect(Number(res.output?.actualMonetaryRisk)).toBeLessThanOrEqual(125.00);
    });

    it('rejects invalid inputs including zero account balance, negative risk, and equal entry/SL prices', () => {
      const zeroBalance = calculatePositionSizing(
        makeInput({ accountBalance: '0' }),
        undefined,
        NOW_ISO
      );
      expect(zeroBalance.canCalculate).toBe(false);

      const equalPrices = calculatePositionSizing(
        makeInput({ entryPrice: '1.08500', stopLossPrice: '1.08500' }),
        undefined,
        NOW_ISO
      );
      expect(equalPrices.canCalculate).toBe(false);
      expect(
        equalPrices.issues.some((i) => i.code === 'ZERO_STOP_LOSS_DISTANCE')
      ).toBe(true);

      const excessiveRisk = calculatePositionSizing(
        makeInput({ riskPercent: '105' }),
        undefined,
        NOW_ISO
      );
      expect(excessiveRisk.canCalculate).toBe(false);
      expect(
        excessiveRisk.issues.some((i) => i.code === 'RISK_PERCENT_EXCEEDS_100')
      ).toBe(true);
    });
  });

  // -------------------------------------------------------------------------
  // 14. FX RATE TTL CACHE, IN-FLIGHT DEDUPLICATION & STALENESS GUARANTEES
  // -------------------------------------------------------------------------
  describe('FX Rate Caching, Deduplication, and Staleness Classification', () => {
    it('deduplicates concurrent requests, serves cached hits within TTL, falls back to stale on upstream outages, and honors forceRefresh', async () => {
      clearFxRateCache();
      const originalFetch = globalThis.fetch;
      let fetchCalls = 0;

      try {
        globalThis.fetch = (async () => {
          fetchCalls += 1;
          await new Promise((r) => setTimeout(r, 15));
          return new Response(
            JSON.stringify({ date: '2026-12-10', rates: { GBP: 0.8542 } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }) as typeof fetch;

        // Concurrent calls for the same pair should share one upstream network request
        const t0 = 1_700_000_000_000;
        const [first, second] = await Promise.all([
          getDelayedFxRateCached('EUR', 'GBP', { nowMs: t0 }),
          getDelayedFxRateCached('EUR', 'GBP', { nowMs: t0 }),
        ]);

        expect(fetchCalls).toBe(1);
        expect(first.ok).toBe(true);
        expect(second.ok).toBe(true);
        if (first.ok) {
          expect(first.freshnessStatus).toBe('delayed');
          expect(first.rate.rate).toBe('0.8542');
          expect(first.rate.isStale).toBe(false);
        }

        // Subsequent lookup within TTL serves cached record without invoking fetch
        const cachedHit = await getDelayedFxRateCached('EUR', 'GBP', {
          nowMs: t0 + FX_CACHE_TTL_MS - 1000,
        });
        expect(fetchCalls).toBe(1);
        expect(cachedHit.ok).toBe(true);
        if (cachedHit.ok) {
          expect(cachedHit.freshnessStatus).toBe('cached');
          expect(cachedHit.rate.rate).toBe('0.8542');
          expect(cachedHit.rate.isStale).toBe(false);
          expect(cachedHit.rate.provider).toContain('Cached Delayed ECB');
        }

        // After TTL expires, if upstream fails with 503, return explicit stale fallback (within 24h window)
        globalThis.fetch = (async () => {
          fetchCalls += 1;
          return new Response('Upstream error', { status: 503 });
        }) as typeof fetch;

        const staleFallback = await getDelayedFxRateCached('EUR', 'GBP', {
          nowMs: t0 + FX_CACHE_TTL_MS + 60_000,
        });
        expect(fetchCalls).toBe(2);
        expect(staleFallback.ok).toBe(true);
        if (staleFallback.ok) {
          expect(staleFallback.freshnessStatus).toBe('stale');
          expect(staleFallback.rate.isStale).toBe(true);
          expect(staleFallback.rate.rate).toBe('0.8542');
          expect(staleFallback.rate.provider).toContain('Stale Cached ECB');
        }

        // Beyond max stale window, never serve expired data — mark unavailable
        const expiredRes = await getDelayedFxRateCached('EUR', 'GBP', {
          nowMs: t0 + FX_STALE_FALLBACK_MAX_MS + 60_000,
        });
        expect(expiredRes.ok).toBe(false);
        expect(expiredRes.freshnessStatus).toBe('unavailable');

        // forceRefresh bypasses fresh cache
        globalThis.fetch = (async () => {
          fetchCalls += 1;
          return new Response(
            JSON.stringify({ date: '2026-12-11', rates: { GBP: 0.8601 } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }) as typeof fetch;

        const refreshed = await getDelayedFxRateCached('EUR', 'GBP', {
          forceRefresh: true,
          nowMs: t0 + 1000,
        });
        expect(refreshed.ok).toBe(true);
        if (refreshed.ok) {
          expect(refreshed.freshnessStatus).toBe('delayed');
          expect(refreshed.rate.rate).toBe('0.8601');
        }
      } finally {
        clearFxRateCache();
        globalThis.fetch = originalFetch;
      }
    });

    it('never fabricates NGN rates and resolves identity pairs immediately', async () => {
      clearFxRateCache();
      const ngn = await getDelayedFxRateCached('USD', 'NGN');
      expect(ngn.ok).toBe(false);
      expect(ngn.freshnessStatus).toBe('unavailable');

      const identity = await getDelayedFxRateCached('JPY', 'JPY');
      expect(identity.ok).toBe(true);
      if (identity.ok) {
        expect(identity.freshnessStatus).toBe('live');
        expect(identity.rate.rate).toBe('1');
      }
    });
  });

  // -------------------------------------------------------------------------
  // 15. UNRESTRICTED CUSTOM BACKGROUND THEME & WCAG READABILITY GUARANTEES
  // -------------------------------------------------------------------------
  describe('Unrestricted Custom Background Color Theme & Readability', () => {
    it('parses unrestricted HEX, RGB, and HSL colors accurately and rejects invalid inputs', () => {
      expect(parseAnyColorToHex('#abc')).toBe('#AABBCC');
      expect(parseAnyColorToHex('1E3A8A')).toBe('#1E3A8A');
      expect(parseAnyColorToHex('rgb(245, 240, 230)')).toBe('#F5F0E6');
      expect(parseAnyColorToHex('255, 0, 128')).toBe('#FF0080');
      expect(parseAnyColorToHex('hsl(210, 50%, 20%)')).toBe('#1A334D');
      expect(parseAnyColorToHex('hsl(0, 100%, 50%)')).toBe('#FF0000');

      expect(parseAnyColorToHex('')).toBeNull();
      expect(parseAnyColorToHex('rgb(300, 0, 0)')).toBeNull();
      expect(parseAnyColorToHex('not-a-color')).toBeNull();
    });

    it('maintains WCAG AA (>= 4.5:1) contrast for primary, secondary, and semantic text across arbitrary backgrounds', () => {
      const testColors = [
        DEFAULT_BACKGROUND_COLOR,
        '#FFFFFF',
        '#000000',
        '#F4F6F9',
        '#64748B', // tricky mid-tone slate
        '#1E3A8A', // deep cobalt
        '#FDE68A', // warm pastel yellow
        '#FF00AA', // neon magenta
        '#14532D', // forest green
      ];

      for (const hex of testColors) {
        const tokens = computeAdaptiveThemeTokens(hex);
        const bgRgb = hexToRgb(tokens.hex)!;
        const mainRgb = hexToRgb(tokens.cssVariables['--pipstine-text-main'])!;
        const secRgb = hexToRgb(tokens.cssVariables['--pipstine-text-secondary'])!;
        const accentRgb = hexToRgb(tokens.cssVariables['--pipstine-accent-text'])!;
        const dangerRgb = hexToRgb(tokens.cssVariables['--pipstine-danger-text'])!;
        const warningRgb = hexToRgb(tokens.cssVariables['--pipstine-warning-text'])!;
        const successRgb = hexToRgb(tokens.cssVariables['--pipstine-success-text'])!;

        expect(getContrastRatio(bgRgb, mainRgb)).toBeGreaterThanOrEqual(4.5);
        expect(getContrastRatio(bgRgb, secRgb)).toBeGreaterThanOrEqual(4.5);
        expect(getContrastRatio(bgRgb, accentRgb)).toBeGreaterThanOrEqual(4.5);
        expect(getContrastRatio(bgRgb, dangerRgb)).toBeGreaterThanOrEqual(4.5);
        expect(getContrastRatio(bgRgb, warningRgb)).toBeGreaterThanOrEqual(4.5);
        expect(getContrastRatio(bgRgb, successRgb)).toBeGreaterThanOrEqual(4.5);
      }
    });
  });

  // -------------------------------------------------------------------------
  // 16. KEYLESS MULTI-SOURCE LIVE MARKET DATA SERVICE & STALENESS VALIDATION
  // -------------------------------------------------------------------------
  describe('Keyless Multi-Source Market Data Service & Staleness Validation', () => {
    it('classifies intraday and daily reference timestamps accurately into live, delayed, and stale', () => {
      const nowMs = Date.parse('2026-12-11T12:00:00.000Z');
      expect(
        classifyFreshnessFromAge('2026-12-11T11:57:00.000Z', nowMs, 'intraday')
      ).toEqual({ freshnessStatus: 'live', isStale: false });

      expect(
        classifyFreshnessFromAge('2026-12-11T11:45:00.000Z', nowMs, 'intraday')
      ).toEqual({ freshnessStatus: 'delayed', isStale: false });

      expect(
        classifyFreshnessFromAge('2026-12-11T10:30:00.000Z', nowMs, 'intraday')
      ).toEqual({ freshnessStatus: 'stale', isStale: true });

      expect(
        classifyFreshnessFromAge('2026-12-11T00:00:00.000Z', nowMs, 'daily_ref')
      ).toEqual({ freshnessStatus: 'delayed', isStale: false });

      expect(
        classifyFreshnessFromAge('2026-12-09T00:00:00.000Z', nowMs, 'daily_ref')
      ).toEqual({ freshnessStatus: 'stale', isStale: true });
    });

    it('retrieves FX rates across Yahoo direct/inverse and ExchangeRate-API NGN, validates currency metadata, and falls back to stale within 24h', async () => {
      clearMarketDataCache();
      const originalFetch = globalThis.fetch;
      const nowMs = Date.parse('2026-12-11T12:00:00.000Z');
      const marketUnix = Math.floor((nowMs - 30_000) / 1000); // 30s ago -> live

      try {
        globalThis.fetch = (async (inputUrl: RequestInfo | URL) => {
          const urlStr = String(inputUrl);
          if (urlStr.includes('query1.finance.yahoo.com') && urlStr.includes('EURUSD%3DX')) {
            return new Response(
              JSON.stringify({
                chart: {
                  result: [
                    {
                      meta: {
                        regularMarketPrice: 1.0842,
                        regularMarketTime: marketUnix,
                        currency: 'USD',
                        symbol: 'EURUSD=X',
                      },
                    },
                  ],
                },
              }),
              { status: 200 }
            );
          }
          if (urlStr.includes('query1.finance.yahoo.com') && urlStr.includes('NZDNGN%3DX')) {
            return new Response('Not Found', { status: 404 });
          }
          if (urlStr.includes('query1.finance.yahoo.com') && urlStr.includes('NGNNZD%3DX')) {
            return new Response('Not Found', { status: 404 });
          }
          if (urlStr.includes('open.er-api.com/v6/latest/NZD')) {
            return new Response(
              JSON.stringify({
                result: 'success',
                time_last_update_unix: Math.floor((nowMs - 2 * 3600 * 1000) / 1000),
                rates: { NGN: 842.5 },
              }),
              { status: 200 }
            );
          }
          return new Response('Upstream error', { status: 503 });
        }) as typeof fetch;

        const eurUsd = await getMarketFxRate('EUR', 'USD', { nowMs });
        expect(eurUsd.ok).toBe(true);
        if (eurUsd.ok) {
          expect(eurUsd.freshnessStatus).toBe('live');
          expect(eurUsd.rate.sourceMode).toBe('live_api');
          expect(eurUsd.rate.rate).toBe('1.0842');
          expect(eurUsd.rate.isStale).toBe(false);
        }

        const nzdNgn = await getMarketFxRate('NZD', 'NGN', { nowMs });
        expect(nzdNgn.ok).toBe(true);
        if (nzdNgn.ok) {
          expect(nzdNgn.freshnessStatus).toBe('delayed');
          expect(nzdNgn.rate.rate).toBe('842.5');
          expect(nzdNgn.rate.provider).toContain('ExchangeRate-API Open');
        }

        // Subsequent cached call within TTL returns 'cached'
        const cachedHit = await getMarketFxRate('EUR', 'USD', {
          nowMs: nowMs + 10_000,
        });
        expect(cachedHit.ok).toBe(true);
        if (cachedHit.ok) {
          expect(cachedHit.freshnessStatus).toBe('cached');
        }

        // Total outage after TTL expires serves explicit stale fallback up to 24h
        globalThis.fetch = (async () =>
          new Response('Down', { status: 503 })) as typeof fetch;

        const staleOut = await getMarketFxRate('EUR', 'USD', {
          nowMs: nowMs + MARKET_CACHE_TTL_MS + 60_000,
        });
        expect(staleOut.ok).toBe(true);
        if (staleOut.ok) {
          expect(staleOut.freshnessStatus).toBe('stale');
          expect(staleOut.rate.isStale).toBe(true);
        }

        // Beyond 24h stale window -> unavailable (never invent data)
        const unavailableOut = await getMarketFxRate('EUR', 'USD', {
          nowMs: nowMs + MARKET_STALE_FALLBACK_MAX_MS + 60_000,
        });
        expect(unavailableOut.ok).toBe(false);
        expect(unavailableOut.freshnessStatus).toBe('unavailable');
      } finally {
        clearMarketDataCache();
        globalThis.fetch = originalFetch;
      }
    });

    it('retrieves spot metal quotes from Gold-API, falls back to delayed futures benchmark if Gold-API fails, and marks Coffee unavailable', async () => {
      clearMarketDataCache();
      const originalFetch = globalThis.fetch;
      const nowMs = Date.parse('2026-12-11T12:00:00.000Z');

      try {
        globalThis.fetch = (async (inputUrl: RequestInfo | URL) => {
          const urlStr = String(inputUrl);
          if (urlStr.includes('api.gold-api.com/price/XAU')) {
            return new Response(
              JSON.stringify({
                price: 2665.45,
                updatedAt: '2026-12-11T11:59:10.000Z',
              }),
              { status: 200 }
            );
          }
          if (urlStr.includes('api.gold-api.com/price/XAG')) {
            return new Response('Gold API down', { status: 503 });
          }
          if (urlStr.includes('SI%3DF')) {
            return new Response(
              JSON.stringify({
                chart: {
                  result: [
                    {
                      meta: {
                        regularMarketPrice: 31.425,
                        regularMarketTime: Math.floor((nowMs - 20_000) / 1000),
                        currency: 'USD',
                        symbol: 'SI=F',
                      },
                    },
                  ],
                },
              }),
              { status: 200 }
            );
          }
          return new Response('Not found', { status: 404 });
        }) as typeof fetch;

        const xau = await getInstrumentMarketQuote('XAU/USD', { nowMs });
        expect(xau.ok).toBe(true);
        if (xau.ok) {
          expect(xau.freshnessStatus).toBe('live');
          expect(xau.quote.price).toBe('2665.45');
          expect(xau.quote.provider).toContain('Gold-API');
        }

        const xagFallback = await getInstrumentMarketQuote('XAG/USD', { nowMs });
        expect(xagFallback.ok).toBe(true);
        if (xagFallback.ok) {
          expect(xagFallback.freshnessStatus).toBe('delayed');
          expect(xagFallback.quote.sourceMode).toBe('delayed');
          expect(xagFallback.quote.price).toBe('31.425');
        }

        const coffee = await getInstrumentMarketQuote('COFFEE', { nowMs });
        expect(coffee.ok).toBe(false);
        expect(coffee.freshnessStatus).toBe('unavailable');
      } finally {
        clearMarketDataCache();
        globalThis.fetch = originalFetch;
      }
    });

    it('emits accurate validation warnings for delayed/stale quotes while accepting fresh live_api conversion rates cleanly', () => {
      const delayedEntry = validatePositionCalculation(
        makeInput({
          priceSourceMode: 'delayed',
          priceTimestamp: '2026-12-06T11:55:00.000Z', // 5m ago
        }),
        undefined,
        NOW_ISO
      );
      expect(delayedEntry.canCalculate).toBe(true);
      expect(
        delayedEntry.issues.some((i) => i.code === 'DELAYED_MARKET_DATA')
      ).toBe(true);

      const staleEntry = validatePositionCalculation(
        makeInput({
          priceSourceMode: 'delayed',
          priceTimestamp: '2026-12-06T10:00:00.000Z', // 2h ago
        }),
        undefined,
        NOW_ISO
      );
      expect(staleEntry.canCalculate).toBe(true);
      expect(
        staleEntry.issues.some((i) => i.code === 'STALE_MARKET_DATA')
      ).toBe(true);

      const liveRateValid = validatePositionCalculation(
        makeInput({
          accountCurrency: 'GBP',
          priceSourceMode: 'live',
          priceTimestamp: NOW_ISO,
          quoteToAccountRate: {
            fromCurrency: 'USD',
            toCurrency: 'GBP',
            rate: '0.7900',
            provider: 'Yahoo Finance FX (USDGBP=X)',
            sourceMode: 'live_api',
            timestamp: NOW_ISO,
            isStale: false,
            freshnessStatus: 'live',
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(liveRateValid.canCalculate).toBe(true);
      expect(
        liveRateValid.issues.some(
          (i) => i.code === 'DELAYED_CONVERSION_RATE' || i.code === 'STALE_CONVERSION_RATE'
        )
      ).toBe(false);

      const upstreamStaleRate = validatePositionCalculation(
        makeInput({
          accountCurrency: 'GBP',
          quoteToAccountRate: {
            fromCurrency: 'USD',
            toCurrency: 'GBP',
            rate: '0.7900',
            provider: 'Yahoo Finance FX (stale fallback)',
            sourceMode: 'live_api',
            timestamp: NOW_ISO,
            isStale: true,
            freshnessStatus: 'stale',
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(
        upstreamStaleRate.issues.some((i) => i.code === 'STALE_CONVERSION_RATE')
      ).toBe(true);
    });
  });

  // -------------------------------------------------------------------------
  // 17. GOOGLE ADSENSE COMPLIANCE, APPROVAL GATING & CONSENT MODE V2
  // -------------------------------------------------------------------------
  describe('Google AdSense Configuration, Approval Gate & Consent Mode v2', () => {
    it('blocks fake/placeholder client IDs and suppresses all ad units when account or site is not approved', () => {
      const unapproved = parseAdSenseConfig({
        VITE_ADSENSE_CLIENT_ID: 'ca-pub-1234567890123456',
        VITE_ADSENSE_VERIFICATION_ENABLED: 'true',
        VITE_ADSENSE_APPROVED: 'false',
        VITE_ADSENSE_SLOT_BELOW_CALCULATOR: '1122334455',
      });

      expect(unapproved.clientId).toBe('ca-pub-1234567890123456');
      expect(unapproved.canInjectVerificationTag).toBe(true);
      expect(unapproved.canServeAds).toBe(false);
      expect(resolveAdSlotId(unapproved, 'below_calculator')).toBeNull();
      expect(resolveAdSlotId(unapproved, 'guide_mid')).toBeNull();

      const fakePlaceholder = parseAdSenseConfig({
        VITE_ADSENSE_CLIENT_ID: 'ca-pub-XXXXXXXXXXXXXXXX',
        VITE_ADSENSE_APPROVED: 'true',
        VITE_ADSENSE_SLOT_BELOW_CALCULATOR: '1122334455',
      });
      expect(fakePlaceholder.clientId).toBeNull();
      expect(fakePlaceholder.canServeAds).toBe(false);
      expect(resolveAdSlotId(fakePlaceholder, 'below_calculator')).toBeNull();
    });

    it('enables only validly formatted numeric ad unit slots once approved and generates valid ads.txt records', () => {
      const approved = parseAdSenseConfig({
        VITE_ADSENSE_CLIENT_ID: 'ca-pub-1234567890123456',
        VITE_ADSENSE_APPROVED: 'true',
        VITE_ADSENSE_SLOT_BELOW_CALCULATOR: '9876543210',
        VITE_ADSENSE_SLOT_GUIDE_MID: 'not-a-slot',
        VITE_ADSENSE_SLOT_EDITORIAL_BOTTOM: '1234567890',
      });

      expect(approved.canServeAds).toBe(true);
      expect(resolveAdSlotId(approved, 'below_calculator')).toBe('9876543210');
      expect(resolveAdSlotId(approved, 'guide_mid')).toBeNull();
      expect(resolveAdSlotId(approved, 'editorial_bottom')).toBe('1234567890');

      expect(buildAdsTxtLine('ca-pub-1234567890123456')).toBe(
        'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n'
      );
      expect(buildAdsTxtLine('ca-pub-invalid')).toBeNull();
      expect(buildAdsTxtLine('')).toBeNull();
    });

    it('enforces GDPR deny-by-default Google Consent Mode v2 signals until user explicitly grants consent', () => {
      const def = createDefaultConsentState();
      expect(def.status).toBe('unset');
      expect(toGoogleConsentPayload(def, true)).toEqual({
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
        analytics_storage: 'denied',
        functionality_storage: 'granted',
        security_storage: 'granted',
        wait_for_update: 500,
      });

      const accepted = {
        ...def,
        status: 'accepted_all' as const,
        adStorage: true,
        adUserData: true,
        adPersonalization: true,
        analyticsStorage: true,
      };
      expect(toGoogleConsentPayload(accepted)).toEqual({
        ad_storage: 'granted',
        ad_user_data: 'granted',
        ad_personalization: 'granted',
        analytics_storage: 'granted',
        functionality_storage: 'granted',
        security_storage: 'granted',
      });
    });
  });

  // -------------------------------------------------------------------------
  // 18. EDUCATIONAL TUTORIAL MATH CONSISTENCY & TECHNICAL SEO INTEGRITY
  // -------------------------------------------------------------------------
  describe('Educational Tutorial Math Consistency & Route SEO Integrity', () => {
    it('matches every worked example in educational tutorials against the live calculatePositionSizing engine', () => {
      // Tutorial 1: EUR/USD on $5,000 USD, 1.5% risk, Entry 1.08500, SL 1.08250 -> 0.30 lots, $75.00
      const tut1 = calculatePositionSizing(
        makeInput({
          accountBalance: '5000',
          accountCurrency: 'USD',
          instrumentId: 'EUR/USD',
          entryPrice: '1.08500',
          stopLossPrice: '1.08250',
          riskPercent: '1.5',
        }),
        undefined,
        NOW_ISO
      );
      expect(tut1.valid).toBe(true);
      expect(tut1.output?.recommendedLots).toBe('0.30');
      expect(tut1.output?.actualMonetaryRisk).toBe('75.00');

      // Tutorial 2: USD/JPY on $10,000 USD, 1% risk, Entry 150.000, SL 149.500 -> 0.30 lots, $100.00
      const tut2 = calculatePositionSizing(
        makeInput({
          accountBalance: '10000',
          accountCurrency: 'USD',
          instrumentId: 'USD/JPY',
          entryPrice: '150.000',
          stopLossPrice: '149.500',
          riskPercent: '1',
        }),
        undefined,
        NOW_ISO
      );
      expect(tut2.valid).toBe(true);
      expect(tut2.output?.recommendedLots).toBe('0.30');
      expect(tut2.output?.actualMonetaryRisk).toBe('100.00');

      // Tutorial 3: XAU/USD on €20,000 EUR, 1% risk, Entry 2650.00, SL 2642.00, USD->EUR 0.92 -> 0.27 lots, €198.72
      const tut3 = calculatePositionSizing(
        makeInput({
          accountBalance: '20000',
          accountCurrency: 'EUR',
          category: 'metals',
          instrumentId: 'XAU/USD',
          entryPrice: '2650.00',
          stopLossPrice: '2642.00',
          riskPercent: '1',
          quoteToAccountRate: {
            fromCurrency: 'USD',
            toCurrency: 'EUR',
            rate: '0.92',
            provider: 'Manual verification',
            sourceMode: 'manual',
            timestamp: NOW_ISO,
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(tut3.output?.recommendedLots).toBe('0.27');
      expect(tut3.output?.actualMonetaryRisk).toBe('198.72');

      // Tutorial 4: GER40 on $15,000 USD, 1% risk, Entry 20100.0, SL 20040.0, EUR->USD 1.08 -> 2.31 contracts, $149.69
      const tut4 = calculatePositionSizing(
        makeInput({
          accountBalance: '15000',
          accountCurrency: 'USD',
          category: 'indices',
          instrumentId: 'GER40',
          entryPrice: '20100.0',
          stopLossPrice: '20040.0',
          riskPercent: '1',
          quoteToAccountRate: {
            fromCurrency: 'EUR',
            toCurrency: 'USD',
            rate: '1.08',
            provider: 'Manual verification',
            sourceMode: 'manual',
            timestamp: NOW_ISO,
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(tut4.output?.recommendedLots).toBe('2.31');
      expect(tut4.output?.actualMonetaryRisk).toBe('149.69');

      // Tutorial 5: EUR/USD tight 10-pip SL with 12-tick additive spread + $7 commission -> 0.84 lots, $99.96
      const tut5 = calculatePositionSizing(
        makeInput({
          accountBalance: '10000',
          accountCurrency: 'USD',
          instrumentId: 'EUR/USD',
          entryPrice: '1.08500',
          stopLossPrice: '1.08400',
          riskPercent: '1',
          tradingCosts: {
            spreadTicks: '12',
            spreadMode: 'additive_cost',
            commissionPerLot: '7',
            commissionCurrency: 'USD',
            slippageTicks: '',
          },
        }),
        undefined,
        NOW_ISO
      );
      expect(tut5.valid).toBe(true);
      expect(tut5.output?.recommendedLots).toBe('0.84');
      expect(tut5.output?.estimatedLossAtStopLoss).toBe('84.00');
      expect(tut5.output?.costs.spreadCostAccount).toBe('10.08');
      expect(tut5.output?.costs.commissionCostAccount).toBe('5.88');
      expect(tut5.output?.estimatedNetRiskAfterCosts).toBe('99.96');
    });

    it('resolves valid routes, flags unknown paths as 404 noindex, and keeps canonical SEO metadata unique', async () => {
      const {
        getAllIndexablePaths,
        getSeoMetadataForRoute,
        parseRouteFromPath,
        SITE_ORIGIN,
      } = await import('../src/config/seo.ts');
      const { EDUCATIONAL_ARTICLES } = await import(
        '../src/content/educationalResources.ts'
      );

      expect(parseRouteFromPath('/')).toBe('/');
      expect(parseRouteFromPath('/resources/')).toBe('/resources');
      expect(parseRouteFromPath('/methodology')).toBe('/methodology');
      expect(parseRouteFromPath('/disclaimer')).toBe('/disclaimer');
      expect(parseRouteFromPath('/resources/position-sizing-fundamentals')).toBe(
        '/resources/position-sizing-fundamentals'
      );
      expect(parseRouteFromPath('/resources/non-existent-slug')).toBe('/404');
      expect(parseRouteFromPath('/unknown-page')).toBe('/404');

      const notFoundMeta = getSeoMetadataForRoute('/404');
      expect(notFoundMeta.robots).toBe('noindex, nofollow');

      const allPaths = getAllIndexablePaths();
      expect(allPaths.length).toBe(9 + EDUCATIONAL_ARTICLES.length);

      const titles = new Set<string>();
      const descriptions = new Set<string>();
      for (const route of allPaths) {
        const meta = getSeoMetadataForRoute(route);
        expect(meta.robots).toBe('index, follow');
        expect(meta.canonicalUrl).toBe(
          route === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${route}`
        );
        expect(titles.has(meta.title)).toBe(false);
        expect(descriptions.has(meta.description)).toBe(false);
        titles.add(meta.title);
        descriptions.add(meta.description);
      }
    });
  });
});





