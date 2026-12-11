import { useEffect, useRef, useState } from 'react';
import { ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { PrivacyConsentState, saveConsentState } from '../utils/consent.ts';

interface ConsentBannerProps {
  consentState: PrivacyConsentState;
  onConsentChange: (next: PrivacyConsentState) => void;
  modalOpen: boolean;
  onOpenModal: () => void;
  onCloseModal: () => void;
  onNavigatePrivacy: () => void;
}

export function ConsentBanner({
  consentState,
  onConsentChange,
  modalOpen,
  onOpenModal,
  onCloseModal,
  onNavigatePrivacy,
}: ConsentBannerProps) {
  const [adPersonalization, setAdPersonalization] = useState(
    consentState.adPersonalization
  );
  const [analyticsStorage, setAnalyticsStorage] = useState(
    consentState.analyticsStorage
  );
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setAdPersonalization(consentState.adPersonalization);
    setAnalyticsStorage(consentState.analyticsStorage);
  }, [consentState.adPersonalization, consentState.analyticsStorage, modalOpen]);

  useEffect(() => {
    if (!modalOpen) return;
    const rafId = requestAnimationFrame(() =>
      closeBtnRef.current?.focus({ preventScroll: true })
    );
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseModal();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [modalOpen, onCloseModal]);

  const handleAcceptAll = () => {
    const saved = saveConsentState({
      status: 'accepted_all',
      adStorage: true,
      adUserData: true,
      adPersonalization: true,
      analyticsStorage: true,
    });
    onConsentChange(saved);
    onCloseModal();
  };

  const handleNonPersonalized = () => {
    const saved = saveConsentState({
      status: 'non_personalized',
      adStorage: false,
      adUserData: false,
      adPersonalization: false,
      analyticsStorage: false,
    });
    onConsentChange(saved);
    onCloseModal();
  };

  const handleSaveCustom = () => {
    const saved = saveConsentState({
      status: adPersonalization ? 'accepted_all' : 'non_personalized',
      adStorage: adPersonalization,
      adUserData: adPersonalization,
      adPersonalization,
      analyticsStorage,
    });
    onConsentChange(saved);
    onCloseModal();
  };

  return (
    <>
      {consentState.status === 'unset' && (
        <section
          aria-label="Privacy and advertising consent notice"
          data-testid="consent-banner"
          className="border-t border-[var(--pipstine-border)] bg-[var(--pipstine-control-bg)]/50 print:hidden"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1 max-w-3xl">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--pipstine-text-main)]">
                <ShieldCheck className="h-4 w-4 text-[#2475F5] shrink-0" aria-hidden="true" />
                <span>Your Privacy &amp; Advertising Choices</span>
              </div>
              <p className="text-xs text-[var(--pipstine-text-secondary)] leading-relaxed">
                Pipstine saves calculator preferences locally in your browser. When Google AdSense is active, Google and its partners use cookies to measure and tailor ads only with your consent, or serve non-personalized contextual ads if you decline.{' '}
                <button
                  type="button"
                  onClick={onNavigatePrivacy}
                  className="text-[var(--pipstine-accent-text)] hover:underline cursor-pointer font-medium"
                >
                  Read Privacy Policy
                </button>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="consent-manage-btn"
                onClick={onOpenModal}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 border border-[var(--pipstine-border)] hover:border-[var(--pipstine-border-strong)] bg-[var(--pipstine-control-bg)] hover:bg-[var(--pipstine-control-hover)] text-xs font-semibold text-[var(--pipstine-text-secondary)] hover:text-[var(--pipstine-text-main)] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Manage Options</span>
              </button>

              <button
                type="button"
                data-testid="consent-non-personalized-btn"
                onClick={handleNonPersonalized}
                className="min-h-[40px] px-3.5 py-2 border border-[var(--pipstine-border)] hover:border-[var(--pipstine-border-strong)] bg-[var(--pipstine-control-bg)] hover:bg-[var(--pipstine-control-hover)] text-xs font-semibold text-[var(--pipstine-text-main)] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                Non-Personalized Only
              </button>

              <button
                type="button"
                data-testid="consent-accept-all-btn"
                onClick={handleAcceptAll}
                className="min-h-[40px] px-4 py-2 bg-[#2475F5] hover:bg-[#1E64D4] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                Accept All
              </button>
            </div>
          </div>
        </section>
      )}

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="consent-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseModal();
          }}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto overscroll-contain"
        >
          <div className="bg-[var(--pipstine-popover-bg)] border border-[var(--pipstine-border-strong)] rounded-xl max-w-lg w-full p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--pipstine-border)] pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#2475F5]" aria-hidden="true" />
                <h2
                  id="consent-modal-title"
                  className="text-base font-bold text-[var(--pipstine-text-main)]"
                >
                  Privacy &amp; Ad Consent Preferences
                </h2>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={onCloseModal}
                aria-label="Close privacy preferences"
                className="p-1.5 rounded-md text-[var(--pipstine-text-secondary)] hover:text-[var(--pipstine-text-main)] hover:bg-[var(--pipstine-control-hover)] transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-[var(--pipstine-text-secondary)] leading-relaxed">
              <div className="p-3 rounded-lg border border-[var(--pipstine-border)] bg-[var(--pipstine-control-bg)]/50 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--pipstine-text-main)]">
                    Essential Local Storage
                  </span>
                  <span className="font-mono text-[11px] text-[var(--pipstine-accent-text)]">
                    Always Active
                  </span>
                </div>
                <p>
                  Stores your chosen background color, custom contract settings, and privacy choice locally in your browser. Calculator figures are never sold or sent to tracking brokers.
                </p>
              </div>

              <label className="p-3 rounded-lg border border-[var(--pipstine-border)] flex items-start justify-between gap-3 cursor-pointer">
                <div className="space-y-1">
                  <span className="font-semibold text-[var(--pipstine-text-main)] block">
                    Personalized Advertising (Google AdSense)
                  </span>
                  <span>
                    Allows Google AdSense cookies to measure ad performance and show relevant ads instead of generic non-personalized placements.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={adPersonalization}
                  onChange={(e) => setAdPersonalization(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#2475F5] cursor-pointer shrink-0"
                />
              </label>

              <label className="p-3 rounded-lg border border-[var(--pipstine-border)] flex items-start justify-between gap-3 cursor-pointer">
                <div className="space-y-1">
                  <span className="font-semibold text-[var(--pipstine-text-main)] block">
                    Aggregated Usage Measurement
                  </span>
                  <span>
                    Allows anonymized aggregate traffic measurement when advertising telemetry is enabled.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={analyticsStorage}
                  onChange={(e) => setAnalyticsStorage(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#2475F5] cursor-pointer shrink-0"
                />
              </label>
            </div>

            <div className="pt-3 border-t border-[var(--pipstine-border)] flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleNonPersonalized}
                className="min-h-[40px] px-3.5 py-2 border border-[var(--pipstine-border)] hover:border-[var(--pipstine-border-strong)] text-xs font-semibold text-[var(--pipstine-text-main)] rounded-lg transition-colors cursor-pointer"
              >
                Use Non-Personalized Only
              </button>
              <button
                type="button"
                data-testid="consent-save-preferences-btn"
                onClick={handleSaveCustom}
                className="min-h-[40px] px-4 py-2 bg-[#2475F5] hover:bg-[#1E64D4] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Save Preferences
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
