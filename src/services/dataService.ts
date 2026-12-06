import crypto from 'crypto';
import Decimal from 'decimal.js';
import {
  CalculationInput,
  CalculationResult,
  CurrencyRateRecord,
  InstrumentSpecification,
  SavedCalculationRecord,
  VerificationReport,
} from '../domain/types.ts';
import { INITIAL_EXNESS_SPECS } from '../registry/exnessSpecs.ts';
import { calculatePositionSizing } from '../engine/calculator.ts';
import { getServerSupabaseClient, getSupabaseStatus } from './supabaseClient.ts';

// Local in-memory session stores used when Supabase PostgreSQL credentials are not yet configured.
const specStore: InstrumentSpecification[] = structuredClone(INITIAL_EXNESS_SPECS);
const memoryCalculationHistory: SavedCalculationRecord[] = [];

const ALLOWLISTED_FX_HOSTS = new Set(['api.frankfurter.app']);

export function getAllSpecs(): InstrumentSpecification[] {
  return specStore;
}

export function updateSpecVerification(params: {
  specId: string;
  status: InstrumentSpecification['status'];
  source: string;
  sourceUrl?: string;
  verificationNotes: string;
  contractSize?: string | null;
  tickSize?: string | null;
  minVolume?: string | null;
  maxVolume?: string | null;
  volumeStep?: string | null;
  defaultSpreadTicks?: string | null;
  commissionAmount?: string;
}): InstrumentSpecification | null {
  const idx = specStore.findIndex((s) => s.id === params.specId);
  if (idx === -1) return null;

  const current = specStore[idx];
  const updated: InstrumentSpecification = {
    ...current,
    status: params.status,
    source: params.source,
    sourceUrl: params.sourceUrl || current.sourceUrl,
    verificationNotes: params.verificationNotes,
    lastCheckedAt: new Date().toISOString(),
    version:
      params.status === 'verified'
        ? `verified-${new Date().toISOString().slice(0, 10)}`
        : current.version,
    contractSize:
      params.contractSize !== undefined ? params.contractSize : current.contractSize,
    tickSize: params.tickSize !== undefined ? params.tickSize : current.tickSize,
    minVolume: params.minVolume !== undefined ? params.minVolume : current.minVolume,
    maxVolume: params.maxVolume !== undefined ? params.maxVolume : current.maxVolume,
    volumeStep: params.volumeStep !== undefined ? params.volumeStep : current.volumeStep,
    defaultSpreadTicks:
      params.defaultSpreadTicks !== undefined
        ? params.defaultSpreadTicks
        : current.defaultSpreadTicks,
    commissionRule:
      params.commissionAmount !== undefined
        ? { ...current.commissionRule, amount: params.commissionAmount }
        : current.commissionRule,
  };

  specStore[idx] = updated;
  return updated;
}

export async function saveCalculationRecord(
  input: CalculationInput,
  notes?: string
): Promise<{ record: SavedCalculationRecord; result: CalculationResult }> {
  const result = calculatePositionSizing(input, specStore);
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  const supabase = getServerSupabaseClient();
  if (supabase) {
    const { error } = await supabase.from('calculation_records').insert({
      id,
      broker_id: input.brokerId,
      account_type_id: input.accountTypeId,
      platform_id: input.platformId,
      instrument_id: input.instrumentId,
      direction: input.direction,
      input_payload: input,
      result_payload: result,
      recommended_lots: result.output ? Number(result.output.recommendedLots) : null,
      final_estimated_loss: result.output
        ? Number(result.output.finalEstimatedLossAtSlAccount)
        : null,
      account_currency: input.accountCurrency,
      spec_version: result.specificationSnapshot.version,
      notes: notes ?? null,
      created_at: createdAt,
    });

    if (!error) {
      const record: SavedCalculationRecord = {
        id,
        createdAt,
        input,
        result,
        notes,
        storageBackend: 'supabase_postgres',
      };
      return { record, result };
    }
  }

  const localRecord: SavedCalculationRecord = {
    id,
    createdAt,
    input,
    result,
    notes,
    storageBackend: 'local_memory',
  };
  memoryCalculationHistory.unshift(localRecord);
  if (memoryCalculationHistory.length > 100) {
    memoryCalculationHistory.pop();
  }
  return { record: localRecord, result };
}

export async function listCalculationRecords(): Promise<{
  records: SavedCalculationRecord[];
  supabaseStatus: ReturnType<typeof getSupabaseStatus>;
}> {
  const supabaseStatus = getSupabaseStatus();
  const supabase = getServerSupabaseClient();

  if (supabase) {
    const { data, error } = await supabase
      .from('calculation_records')
      .select('id, created_at, input_payload, result_payload, notes')
      .order('created_at', { ascending: false })
      .limit(50);

    if (!error && Array.isArray(data)) {
      const records: SavedCalculationRecord[] = data.map((row) => ({
        id: String(row.id),
        createdAt: String(row.created_at),
        input: row.input_payload as CalculationInput,
        result: row.result_payload as CalculationResult,
        notes: row.notes ? String(row.notes) : undefined,
        storageBackend: 'supabase_postgres',
      }));
      return { records, supabaseStatus };
    }
  }

  return {
    records: memoryCalculationHistory,
    supabaseStatus,
  };
}

export async function deleteCalculationRecord(id: string): Promise<boolean> {
  const supabase = getServerSupabaseClient();
  if (supabase) {
    const { error } = await supabase
      .from('calculation_records')
      .delete()
      .eq('id', id);
    if (!error) return true;
  }

  const idx = memoryCalculationHistory.findIndex((r) => r.id === id);
  if (idx !== -1) {
    memoryCalculationHistory.splice(idx, 1);
    return true;
  }
  return false;
}

export async function persistVerificationReport(
  report: VerificationReport
): Promise<boolean> {
  const supabase = getServerSupabaseClient();
  if (!supabase) return false;

  const rows = report.results.map((r) => ({
    test_code: r.id,
    category: r.category,
    test_name: r.testName,
    expected_summary: r.expectedSummary,
    actual_summary: r.actualSummary,
    passed: r.passed,
    specification_version: r.specificationVersion,
    engine_version: report.engineVersion,
    details: r.details ?? null,
    executed_at: r.timestamp,
  }));

  const { error } = await supabase.from('verification_tests').insert(rows);
  return !error;
}

const CENT_CURRENCY_PARENT: Record<string, { parent: string; factor: number }> = {
  USC: { parent: 'USD', factor: 100 },
  EUC: { parent: 'EUR', factor: 100 },
  GBC: { parent: 'GBP', factor: 100 },
};

/**
 * Queries ECB reference rates via allowlisted api.frankfurter.app.
 * Strictly validates currency codes and handles unsupported currencies (e.g. NGN)
 * by returning an explicit unavailable reason instead of fabricating rates.
 */
export async function fetchDelayedFxRate(
  fromCurrency: string,
  toCurrency: string
): Promise<
  | { ok: true; rate: CurrencyRateRecord }
  | { ok: false; reason: string }
> {
  const rawFrom = fromCurrency.trim().toUpperCase();
  const rawTo = toCurrency.trim().toUpperCase();

  if (!/^[A-Z]{3,5}$/.test(rawFrom) || !/^[A-Z]{3,5}$/.test(rawTo)) {
    return { ok: false, reason: 'Invalid currency code format.' };
  }

  const toCent = CENT_CURRENCY_PARENT[rawTo];
  const apiFrom = CENT_CURRENCY_PARENT[rawFrom]?.parent ?? rawFrom;
  const apiTo = toCent?.parent ?? rawTo;

  if (apiFrom === apiTo) {
    const scale = toCent ? new Decimal(toCent.factor) : new Decimal(1);
    const invScale = CENT_CURRENCY_PARENT[rawFrom]
      ? new Decimal(1).div(CENT_CURRENCY_PARENT[rawFrom].factor)
      : new Decimal(1);
    return {
      ok: true,
      rate: {
        fromCurrency: rawFrom,
        toCurrency: rawTo,
        rate: scale.mul(invScale).toString(),
        provider: 'Exact unit definition',
        sourceMode: 'identity',
        timestamp: new Date().toISOString(),
      },
    };
  }

  const targetUrl = new URL('https://api.frankfurter.app/latest');
  targetUrl.searchParams.set('from', apiFrom);
  targetUrl.searchParams.set('to', apiTo);

  if (!ALLOWLISTED_FX_HOSTS.has(targetUrl.hostname) || targetUrl.protocol !== 'https:') {
    return { ok: false, reason: 'Blocked FX provider host.' };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(targetUrl.toString(), {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timer);

    if (!response.ok) {
      return {
        ok: false,
        reason: `ECB reference feed (Frankfurter) does not publish ${apiFrom} → ${apiTo} (HTTP ${response.status}). Enter a manual rate from your broker or FX desk.`,
      };
    }

    const data = (await response.json()) as {
      date?: string;
      rates?: Record<string, number>;
    };

    const rawRate = data.rates?.[apiTo];
    if (typeof rawRate !== 'number' || !Number.isFinite(rawRate) || rawRate <= 0) {
      return {
        ok: false,
        reason: `Pair ${apiFrom} → ${apiTo} is unavailable in the ECB reference feed. Enter a manual rate.`,
      };
    }

    let finalRate = new Decimal(rawRate);
    if (toCent) {
      finalRate = finalRate.mul(toCent.factor);
    }
    if (CENT_CURRENCY_PARENT[rawFrom]) {
      finalRate = finalRate.div(CENT_CURRENCY_PARENT[rawFrom].factor);
    }

    return {
      ok: true,
      rate: {
        fromCurrency: rawFrom,
        toCurrency: rawTo,
        rate: finalRate.toSignificantDigits(8).toString(),
        provider: `ECB Reference Rate via Frankfurter (${data.date ?? 'latest'})`,
        sourceMode: 'delayed_api',
        timestamp: new Date().toISOString(),
      },
    };
  } catch {
    return {
      ok: false,
      reason: `Could not reach external FX feed for ${rawFrom} → ${rawTo}. Enter a manual conversion rate.`,
    };
  }
}
