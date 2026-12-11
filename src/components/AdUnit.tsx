import { useEffect, useRef } from 'react';
import {
  ADSENSE_CONFIG,
  AdPlacementKey,
  AdSenseConfig,
  resolveAdSlotId,
} from '../config/adsense.ts';
import { PrivacyConsentState } from '../utils/consent.ts';

interface AdUnitProps {
  placement: AdPlacementKey;
  consentState: PrivacyConsentState;
  configOverride?: AdSenseConfig;
  className?: string;
}

export function AdUnit({
  placement,
  consentState,
  configOverride,
  className = '',
}: AdUnitProps) {
  const config = configOverride ?? ADSENSE_CONFIG;
  const slotId = resolveAdSlotId(config, placement);
  const insRef = useRef<HTMLModElement>(null);
  const pushedKeyRef = useRef<string | null>(null);

  const shouldRender = Boolean(
    slotId &&
      config.canServeAds &&
      config.clientId
  );

  useEffect(() => {
    if (!shouldRender || !config.clientId || !slotId) return;
    const el = insRef.current;
    if (!el) return;

    const pushKey = `${config.clientId}:${slotId}`;
    if (pushedKeyRef.current === pushKey) return;
    if (el.getAttribute('data-adsbygoogle-status')) return;

    pushedKeyRef.current = pushKey;
    try {
      const queue = (window.adsbygoogle = window.adsbygoogle || []);
      queue.requestNonPersonalizedAds = consentState.adPersonalization ? 0 : 1;
      queue.push({});
    } catch {
      // Ignore AdSense initialization errors when blocked by extensions or offline
    }
  }, [shouldRender, config.clientId, slotId, consentState.adPersonalization]);

  if (!shouldRender || !config.clientId || !slotId) {
    return null;
  }

  return (
    <aside
      aria-label="Advertisement"
      data-testid={`ad-unit-${placement}`}
      className={`my-6 py-4 border-t border-b border-[var(--pipstine-border)] print:hidden ${className}`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--pipstine-text-muted)]">
          Advertisement
        </span>
        {!consentState.adPersonalization && (
          <span className="text-[10px] text-[var(--pipstine-text-muted)]">
            Non-personalized
          </span>
        )}
      </div>

      <div className="w-full max-w-full overflow-hidden">
        <ins
          ref={insRef}
          className="adsbygoogle"
          style={{ display: 'block' }}
          data-ad-client={config.clientId}
          data-ad-slot={slotId}
          data-ad-format="auto"
          data-full-width-responsive="true"
          data-npa={consentState.adPersonalization ? undefined : '1'}
        />
      </div>
    </aside>
  );
}
