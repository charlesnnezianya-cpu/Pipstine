export const CONSENT_STORAGE_KEY = 'pipstine.consent.v1';

export type ConsentStatus = 'unset' | 'accepted_all' | 'non_personalized';

export interface PrivacyConsentState {
  version: 1;
  status: ConsentStatus;
  adStorage: boolean;
  adUserData: boolean;
  adPersonalization: boolean;
  analyticsStorage: boolean;
  updatedAt: string | null;
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    adsbygoogle?: Array<Record<string, unknown>> & {
      requestNonPersonalizedAds?: 0 | 1;
      pauseAdRequests?: 0 | 1;
    };
  }
}

export function createDefaultConsentState(): PrivacyConsentState {
  return {
    version: 1,
    status: 'unset',
    adStorage: false,
    adUserData: false,
    adPersonalization: false,
    analyticsStorage: false,
    updatedAt: null,
  };
}

export function loadConsentState(): PrivacyConsentState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultConsentState();
    }
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return createDefaultConsentState();
    const parsed = JSON.parse(raw) as Partial<PrivacyConsentState> | null;
    if (!parsed || parsed.version !== 1) return createDefaultConsentState();

    const status: ConsentStatus =
      parsed.status === 'accepted_all' || parsed.status === 'non_personalized'
        ? parsed.status
        : 'unset';

    return {
      version: 1,
      status,
      adStorage: Boolean(parsed.adStorage),
      adUserData: Boolean(parsed.adUserData),
      adPersonalization: Boolean(parsed.adPersonalization),
      analyticsStorage: Boolean(parsed.analyticsStorage),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
    };
  } catch {
    return createDefaultConsentState();
  }
}

function ensureGtag(): (...args: unknown[]) => void {
  if (typeof window === 'undefined') {
    return () => {};
  }
  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer!.push(args);
    };
  }
  return window.gtag;
}

export function toGoogleConsentPayload(
  state: PrivacyConsentState,
  includeWaitForUpdate = false
): Record<string, string | number> {
  const payload: Record<string, string | number> = {
    ad_storage: state.adStorage ? 'granted' : 'denied',
    ad_user_data: state.adUserData ? 'granted' : 'denied',
    ad_personalization: state.adPersonalization ? 'granted' : 'denied',
    analytics_storage: state.analyticsStorage ? 'granted' : 'denied',
    functionality_storage: 'granted',
    security_storage: 'granted',
  };
  if (includeWaitForUpdate) {
    payload.wait_for_update = 500;
  }
  return payload;
}

export function syncGoogleConsentMode(
  state: PrivacyConsentState,
  mode: 'default' | 'update'
): void {
  if (typeof window === 'undefined') return;
  const gtag = ensureGtag();
  gtag('consent', mode, toGoogleConsentPayload(state, mode === 'default'));

  const queue = (window.adsbygoogle = window.adsbygoogle || []);
  queue.requestNonPersonalizedAds = state.adPersonalization ? 0 : 1;
}

export function initGoogleConsentMode(): PrivacyConsentState {
  const state = loadConsentState();
  syncGoogleConsentMode(state, 'default');
  return state;
}

export function saveConsentState(
  next: Omit<PrivacyConsentState, 'version' | 'updatedAt'>
): PrivacyConsentState {
  const complete: PrivacyConsentState = {
    version: 1,
    status: next.status,
    adStorage: next.adStorage,
    adUserData: next.adUserData,
    adPersonalization: next.adPersonalization,
    analyticsStorage: next.analyticsStorage,
    updatedAt: new Date().toISOString(),
  };
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(complete));
    }
  } catch {
    // Ignore storage quota or private-mode restriction errors
  }
  syncGoogleConsentMode(complete, 'update');
  return complete;
}
