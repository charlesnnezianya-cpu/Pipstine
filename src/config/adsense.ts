export const ADSENSE_CLIENT_PATTERN = /^ca-pub-\d{16}$/;
export const ADSENSE_SLOT_PATTERN = /^\d{8,14}$/;
export const ADSENSE_CERT_AUTHORITY_ID = 'f08c47fec0942fa0';

export type AdPlacementKey =
  | 'below_calculator'
  | 'guide_mid'
  | 'editorial_bottom';

export interface AdSenseConfig {
  clientId: string | null;
  approved: boolean;
  verificationEnabled: boolean;
  canInjectVerificationTag: boolean;
  canServeAds: boolean;
  slots: Record<AdPlacementKey, string | null>;
}

function normalizeOptionalString(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim() : '';
}

function parseSlotId(raw: unknown): string | null {
  const val = normalizeOptionalString(raw);
  return ADSENSE_SLOT_PATTERN.test(val) ? val : null;
}

export function isValidAdSenseClientId(raw: unknown): raw is string {
  const val = normalizeOptionalString(raw);
  return ADSENSE_CLIENT_PATTERN.test(val);
}

export function parseAdSenseConfig(
  env: Record<string, unknown> = (import.meta.env ?? {}) as Record<string, unknown>
): AdSenseConfig {
  const rawClient = normalizeOptionalString(
    env.VITE_ADSENSE_CLIENT_ID ?? env.ADSENSE_CLIENT_ID
  );
  const clientId = ADSENSE_CLIENT_PATTERN.test(rawClient) ? rawClient : null;

  const approved =
    normalizeOptionalString(env.VITE_ADSENSE_APPROVED ?? env.ADSENSE_APPROVED).toLowerCase() ===
    'true';
  const verificationEnabled =
    normalizeOptionalString(
      env.VITE_ADSENSE_VERIFICATION_ENABLED ?? env.ADSENSE_VERIFICATION_ENABLED
    ).toLowerCase() === 'true';

  const slots: Record<AdPlacementKey, string | null> = {
    below_calculator: parseSlotId(env.VITE_ADSENSE_SLOT_BELOW_CALCULATOR),
    guide_mid: parseSlotId(env.VITE_ADSENSE_SLOT_GUIDE_MID),
    editorial_bottom: parseSlotId(env.VITE_ADSENSE_SLOT_EDITORIAL_BOTTOM),
  };

  return {
    clientId,
    approved,
    verificationEnabled,
    canInjectVerificationTag: Boolean(clientId) && (verificationEnabled || approved),
    canServeAds: Boolean(clientId) && approved,
    slots,
  };
}

/**
 * Returns the numeric AdSense slot ID ONLY when the publisher account & site
 * are approved, clientId is valid, and the specific slot ID is configured.
 * Otherwise returns null so zero unapproved or placeholder ad units render.
 */
export function resolveAdSlotId(
  config: AdSenseConfig,
  placement: AdPlacementKey
): string | null {
  if (!config.canServeAds || !config.clientId) return null;
  return config.slots[placement] ?? null;
}

/**
 * Generates an IAB-compliant ads.txt line for a verified Google AdSense publisher ID.
 * Returns null if the client ID is missing or invalid.
 */
export function buildAdsTxtLine(clientId: unknown): string | null {
  if (!isValidAdSenseClientId(clientId)) return null;
  const pubId = clientId.trim().replace(/^ca-/, '');
  return `google.com, ${pubId}, DIRECT, ${ADSENSE_CERT_AUTHORITY_ID}\n`;
}

export const ADSENSE_CONFIG = parseAdSenseConfig();
