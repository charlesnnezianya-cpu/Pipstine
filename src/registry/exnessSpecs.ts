import {
  AccountTypeId,
  AccountTypeProfile,
  BrokerProfile,
  CommissionRule,
  InstrumentSpecification,
  MarginRule,
  PlatformId,
  PlatformProfile,
  SpecificationStatus,
} from '../domain/types.ts';
import { INSTRUMENT_REGISTRY } from './instruments.ts';

export const PLATFORMS: Record<PlatformId, PlatformProfile> = {
  MT4: {
    id: 'MT4',
    name: 'MetaTrader 4',
    shortName: 'MT4',
    vendor: 'MetaQuotes',
  },
  MT5: {
    id: 'MT5',
    name: 'MetaTrader 5',
    shortName: 'MT5',
    vendor: 'MetaQuotes',
  },
  EXNESS_TERMINAL: {
    id: 'EXNESS_TERMINAL',
    name: 'Exness Terminal',
    shortName: 'Exness Terminal',
    vendor: 'Exness',
  },
  WEB_TERMINAL: {
    id: 'WEB_TERMINAL',
    name: 'MetaTrader WebTerminal',
    shortName: 'WebTerminal',
    vendor: 'MetaQuotes',
  },
};

export const EXNESS_BROKER: BrokerProfile = {
  id: 'exness',
  name: 'Exness',
  website: 'https://www.exness.com/contract-specifications/',
  supportedAccountTypes: [
    'exness_standard',
    'exness_standard_cent',
    'exness_pro',
    'exness_raw_spread',
    'exness_zero',
  ],
};

export const EXNESS_ACCOUNT_TYPES: Record<AccountTypeId, AccountTypeProfile> = {
  exness_standard: {
    id: 'exness_standard',
    brokerId: 'exness',
    name: 'Standard',
    isCentAccount: false,
    defaultAccountCurrency: 'USD',
    supportedAccountCurrencies: ['USD', 'EUR', 'GBP', 'NGN', 'JPY'],
    supportedPlatforms: ['MT4', 'MT5', 'EXNESS_TERMINAL', 'WEB_TERMINAL'],
    executionType: 'Market execution',
    commissionModelSummary: 'No trading commission ($0); costs embedded in floating spread.',
    description:
      'All-purpose standard lot account (100,000 units per 1.00 FX lot) with spread-only pricing.',
  },
  exness_standard_cent: {
    id: 'exness_standard_cent',
    brokerId: 'exness',
    name: 'Standard Cent',
    isCentAccount: true,
    defaultAccountCurrency: 'USC',
    supportedAccountCurrencies: ['USC', 'EUC', 'GBC', 'USD'],
    supportedPlatforms: ['MT4', 'MT5'],
    executionType: 'Market execution',
    commissionModelSummary: 'No trading commission ($0); cent-lot contract scaling (1,000 FX units per 1.00 cent lot).',
    description:
      'Cent-denominated account where 1.00 cent lot equals 1,000 base units (0.01 of a standard lot). Indices and energies are unsupported.',
  },
  exness_pro: {
    id: 'exness_pro',
    brokerId: 'exness',
    name: 'Pro',
    isCentAccount: false,
    defaultAccountCurrency: 'USD',
    supportedAccountCurrencies: ['USD', 'EUR', 'GBP', 'NGN', 'JPY'],
    supportedPlatforms: ['MT4', 'MT5', 'EXNESS_TERMINAL', 'WEB_TERMINAL'],
    executionType: 'Instant / Market execution',
    commissionModelSummary: 'No trading commission ($0) with tighter floating spreads than Standard.',
    description:
      'Spread-only professional account featuring lower floating spreads and standard contract sizes.',
  },
  exness_raw_spread: {
    id: 'exness_raw_spread',
    brokerId: 'exness',
    name: 'Raw Spread',
    isCentAccount: false,
    defaultAccountCurrency: 'USD',
    supportedAccountCurrencies: ['USD', 'EUR', 'GBP', 'NGN', 'JPY'],
    supportedPlatforms: ['MT4', 'MT5', 'EXNESS_TERMINAL', 'WEB_TERMINAL'],
    executionType: 'Market execution',
    commissionModelSummary: 'Raw interbank-style spreads + fixed per-side commission (reference assumption: up to $3.50/side, $7.00 round-turn per FX lot).',
    description:
      'Raw spread account separating tight spreads from explicit per-lot commission charges.',
  },
  exness_zero: {
    id: 'exness_zero',
    brokerId: 'exness',
    name: 'Zero',
    isCentAccount: false,
    defaultAccountCurrency: 'USD',
    supportedAccountCurrencies: ['USD', 'EUR', 'GBP', 'NGN', 'JPY'],
    supportedPlatforms: ['MT4', 'MT5', 'EXNESS_TERMINAL', 'WEB_TERMINAL'],
    executionType: 'Market execution',
    commissionModelSummary: '0.0 spread on core symbols for most trading hours + variable instrument-specific commission per side.',
    description:
      'Zero-spread account where commission schedule varies by instrument; requires instrument-level commission verification.',
  },
};

const REFERENCE_SOURCE =
  'Exness Reference Specification Template (awaiting live verification against Exness Contract Specifications portal)';
const REFERENCE_URL = 'https://www.exness.com/contract-specifications/';
const REFERENCE_CHECKED_AT = '2026-12-06T00:00:00Z';
const REFERENCE_VERSION = '2026.12.0-ref';

function getPlatformSymbolMap(
  instrumentId: string,
  accountTypeId: AccountTypeId
): Partial<Record<PlatformId, string>> {
  const clean = instrumentId.replace('/', '');

  if (accountTypeId === 'exness_standard_cent') {
    const centSym = `${clean}c`;
    return {
      MT4: centSym,
      MT5: centSym,
    };
  }

  // Exness maps indices with distinct ticker names on some servers (e.g. USTEC for NAS100, US500, US30)
  const baseTicker =
    instrumentId === 'NAS100'
      ? 'USTEC'
      : instrumentId === 'USOIL'
        ? 'USOIL'
        : instrumentId === 'UKOIL'
          ? 'UKOIL'
          : clean;

  return {
    MT4: `${baseTicker}m`,
    MT5: baseTicker,
    EXNESS_TERMINAL: baseTicker,
    WEB_TERMINAL: baseTicker,
  };
}

function getStandardContractSize(instrumentId: string, isCent: boolean): string | null {
  const inst = INSTRUMENT_REGISTRY.find((i) => i.id === instrumentId);
  if (!inst) return null;

  if (isCent) {
    if (inst.assetClass === 'forex') return '1000';
    if (instrumentId === 'XAU/USD') return '1';
    if (instrumentId === 'XAG/USD') return '50';
    return null;
  }

  if (inst.assetClass === 'forex') return '100000';
  if (instrumentId === 'XAU/USD') return '100';
  if (instrumentId === 'XAG/USD') return '5000';
  if (inst.assetClass === 'indices') return '1';
  if (inst.assetClass === 'commodities') return '1000';
  return null;
}

function getTickSize(instrumentId: string): string | null {
  const inst = INSTRUMENT_REGISTRY.find((i) => i.id === instrumentId);
  if (!inst) return null;
  if (inst.assetClass === 'forex') {
    return inst.quoteCurrency === 'JPY' ? '0.001' : '0.00001';
  }
  if (instrumentId === 'XAU/USD') return '0.01';
  if (instrumentId === 'XAG/USD') return '0.001';
  if (inst.assetClass === 'indices') return '0.01';
  if (inst.assetClass === 'commodities') return '0.001';
  return null;
}

function getMarginRule(instrumentId: string, accountTypeId: AccountTypeId): MarginRule {
  const inst = INSTRUMENT_REGISTRY.find((i) => i.id === instrumentId);
  if (!inst) {
    return { mode: 'leverage_capped', maxLeverage: 100, notes: 'Conservative fallback cap.' };
  }

  if (inst.assetClass === 'indices') {
    return {
      mode: 'leverage_capped',
      maxLeverage: 400,
      notes: 'Indices are subject to instrument-specific margin caps (reference max 1:400, lower during news/market close).',
    };
  }
  if (inst.assetClass === 'commodities') {
    return {
      mode: 'leverage_capped',
      maxLeverage: 200,
      notes: 'Energy CFDs carry tighter margin caps than FX majors (reference max 1:200).',
    };
  }
  if (instrumentId === 'XAG/USD') {
    return {
      mode: 'leverage_capped',
      maxLeverage: 1000,
      notes: 'Silver margin rules differ from Gold and FX; verify dynamic equity tiers.',
    };
  }
  if (accountTypeId === 'exness_standard_cent') {
    return {
      mode: 'leverage_capped',
      maxLeverage: 2000,
      notes: 'Subject to Exness dynamic equity-based leverage rules on Standard Cent.',
    };
  }
  return {
    mode: 'leverage_capped',
    maxLeverage: 2000,
    notes: 'Subject to dynamic equity-based margin tiers and pre-news margin increases.',
  };
}

function getCommissionRule(instrumentId: string, accountTypeId: AccountTypeId): CommissionRule {
  if (
    accountTypeId === 'exness_standard' ||
    accountTypeId === 'exness_standard_cent' ||
    accountTypeId === 'exness_pro'
  ) {
    return {
      mode: 'none',
      amount: '0',
      currency: 'USD',
      notes: 'Spread-only account model (no explicit ticket commission).',
    };
  }

  if (accountTypeId === 'exness_raw_spread') {
    const inst = INSTRUMENT_REGISTRY.find((i) => i.id === instrumentId);
    if (inst?.assetClass === 'indices') {
      return {
        mode: 'per_lot_per_side',
        amount: '0.25',
        currency: 'USD',
        notes: 'Reference estimate per index lot per side; verify exact Exness Raw Spread index schedule.',
      };
    }
    return {
      mode: 'per_lot_per_side',
      amount: '3.50',
      currency: 'USD',
      notes: 'Reference assumption: $3.50 per side ($7.00 round-turn) per 1.00 lot.',
    };
  }

  // exness_zero: varies heavily by instrument
  const zeroPerSideBySymbol: Record<string, string> = {
    'EUR/USD': '2.25',
    'GBP/USD': '3.50',
    'USD/JPY': '3.25',
    'XAU/USD': '8.00',
    US30: '0.50',
    NAS100: '0.50',
    USOIL: '3.50',
  };
  return {
    mode: 'per_lot_per_side',
    amount: zeroPerSideBySymbol[instrumentId] ?? '3.50',
    currency: 'USD',
    notes:
      'Exness Zero commissions vary per symbol and liquidity tier. Verify live symbol table before live execution.',
  };
}

function getDefaultSpreadTicks(instrumentId: string, accountTypeId: AccountTypeId): string {
  if (accountTypeId === 'exness_zero') return '0';
  if (accountTypeId === 'exness_raw_spread') {
    if (instrumentId.startsWith('EUR/USD') || instrumentId.startsWith('USD/JPY')) return '1';
    if (instrumentId === 'XAU/USD') return '5';
    return '3';
  }
  if (accountTypeId === 'exness_pro') {
    if (instrumentId === 'EUR/USD') return '6';
    if (instrumentId === 'XAU/USD') return '13';
    if (instrumentId === 'US30') return '150';
    return '9';
  }
  // Standard / Standard Cent
  if (instrumentId === 'EUR/USD') return '10';
  if (instrumentId === 'USD/JPY') return '11';
  if (instrumentId === 'XAU/USD') return '20';
  if (instrumentId === 'US30') return '250';
  if (instrumentId === 'NAS100') return '180';
  if (instrumentId === 'USOIL') return '25';
  return '14';
}

export function buildInitialExnessSpecs(): InstrumentSpecification[] {
  const specs: InstrumentSpecification[] = [];
  const accountTypeIds = Object.keys(EXNESS_ACCOUNT_TYPES) as AccountTypeId[];

  for (const accountTypeId of accountTypeIds) {
    const account = EXNESS_ACCOUNT_TYPES[accountTypeId];

    for (const inst of INSTRUMENT_REGISTRY) {
      // US2000 intentionally omitted to demonstrate Missing Specification detection
      if (inst.id === 'US2000') continue;

      const isCentUnsupported =
        account.isCentAccount &&
        (inst.assetClass === 'indices' || inst.assetClass === 'commodities');

      const isOutdatedExample =
        accountTypeId === 'exness_standard_cent' && inst.id === 'AUD/JPY';

      let status: SpecificationStatus = 'pending_verification';
      if (isCentUnsupported) {
        status = 'unsupported';
      } else if (isOutdatedExample) {
        status = 'outdated';
      }

      const contractSize = isCentUnsupported
        ? null
        : getStandardContractSize(inst.id, account.isCentAccount);
      const tickSize = isCentUnsupported ? null : getTickSize(inst.id);

      specs.push({
        id: `exness:${accountTypeId}:${inst.id}`,
        brokerId: 'exness',
        accountTypeId,
        instrumentId: inst.id,
        status,
        platformSymbols: isCentUnsupported ? {} : getPlatformSymbolMap(inst.id, accountTypeId),
        contractSize,
        tickSize,
        tickValueOverrideQuote: null,
        minVolume: isCentUnsupported ? null : '0.01',
        maxVolume: isCentUnsupported ? null : account.isCentAccount ? '200' : '200',
        volumeStep: isCentUnsupported ? null : '0.01',
        volumePrecision: 2,
        defaultSpreadTicks: isCentUnsupported
          ? null
          : getDefaultSpreadTicks(inst.id, accountTypeId),
        commissionRule: getCommissionRule(inst.id, accountTypeId),
        marginRule: getMarginRule(inst.id, accountTypeId),
        source: isCentUnsupported
          ? 'Exness Account Coverage Rules (Standard Cent does not offer this asset class)'
          : isOutdatedExample
            ? 'Archived 2024 Exness Cent Cross Reference (requires re-verification)'
            : REFERENCE_SOURCE,
        sourceUrl: REFERENCE_URL,
        lastCheckedAt: isOutdatedExample ? '2024-01-15T00:00:00Z' : REFERENCE_CHECKED_AT,
        version: isOutdatedExample ? '2024.01.0-archived' : REFERENCE_VERSION,
        verificationNotes: isCentUnsupported
          ? `${inst.id} is not available on Exness ${account.name}.`
          : isOutdatedExample
            ? 'Marked outdated to illustrate stale specification detection; re-verify contract terms before trading.'
            : 'Reference model unverified against live Exness contract table. Never treat as authoritative without live confirmation.',
      });
    }
  }

  return specs;
}

export const INITIAL_EXNESS_SPECS: InstrumentSpecification[] = buildInitialExnessSpecs();

export function findInstrumentSpec(
  specs: InstrumentSpecification[],
  brokerId: string,
  accountTypeId: AccountTypeId,
  instrumentId: string
): InstrumentSpecification | undefined {
  return specs.find(
    (s) =>
      s.brokerId === brokerId &&
      s.accountTypeId === accountTypeId &&
      s.instrumentId === instrumentId
  );
}
