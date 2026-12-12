import { Component, ErrorInfo, ReactNode, useEffect, useRef, useState } from 'react';
import {
  CircleHelp,
  Info,
  Menu,
  Scale,
  Shield,
  X,
} from 'lucide-react';
import { BackgroundColorPicker } from './components/BackgroundColorPicker.tsx';
import { ConsentBanner } from './components/ConsentBanner.tsx';
import {
  EducationalArticlePage,
  EducationalResourcesHubPage,
} from './components/EducationalResourcesPage.tsx';
import { LotSizeCalculator } from './components/LotSizeCalculator.tsx';
import { PipstineLogo } from './components/PipstineLogo.tsx';
import {
  AboutPage,
  CalculatorEditorialGuide,
  ContactPage,
  DisclaimerPage,
  MethodologyPage,
  NotFoundPage,
  PrivacyPolicyPage,
  TermsPage,
  TradingGuidePage,
} from './components/PublisherPages.tsx';
import {
  AppRoute,
  applySeoForRoute,
  parseRouteFromPath,
} from './config/seo.ts';
import {
  AdaptiveThemeTokens,
  applyBackgroundThemeToDocument,
  DEFAULT_BACKGROUND_COLOR,
  loadSavedBackgroundColor,
  saveBackgroundColor,
} from './utils/colorTheme.ts';
import {
  loadConsentState,
  PrivacyConsentState,
} from './utils/consent.ts';

export const APP_VERSION = 'v1.2.0-fintech.1';
export const BUILD_IDENTIFIER = 'PIPSTINE-20261212-PRO.3';

interface ErrorBoundaryState {
  hasError: boolean;
}

class CalculatorErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Handled via fallback UI without exposing stack details
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="py-6 border-t border-b border-[#E34B59]/60 space-y-3">
          <h2 className="text-base font-semibold text-[var(--pipstine-text-main)]">
            Calculation View Encountered an Unexpected Error
          </h2>
          <p className="text-sm text-[var(--pipstine-text-secondary)]">
            No calculation output was produced. Reset the calculator state to continue safely.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="h-9 px-4 bg-[#2475F5] hover:bg-[#1E64D4] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Recover Calculator
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined'
      ? parseRouteFromPath(window.location.pathname)
      : '/'
  );
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showMobileNav, setShowMobileNav] = useState(false);
  const [showConsentModal, setShowConsentModal] = useState(false);
  const [consentState, setConsentState] = useState<PrivacyConsentState>(() =>
    loadConsentState()
  );
  const [bgColorHex, setBgColorHex] = useState<string>(() =>
    loadSavedBackgroundColor()
  );
  const [themeTokens, setThemeTokens] = useState<AdaptiveThemeTokens>(() =>
    applyBackgroundThemeToDocument(loadSavedBackgroundColor())
  );

  const helpBtnRef = useRef<HTMLButtonElement>(null);
  const closeModalBtnRef = useRef<HTMLButtonElement>(null);

  const navigate = (nextRoute: AppRoute) => {
    setRoute(nextRoute);
    setShowMobileNav(false);
    if (typeof window !== 'undefined') {
      if (window.location.pathname !== nextRoute) {
        window.history.pushState({ route: nextRoute }, '', nextRoute);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  useEffect(() => {
    applySeoForRoute(route);
  }, [route]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRouteFromPath(window.location.pathname));
      setShowMobileNav(false);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleBackgroundColorChange = (nextColor: string) => {
    const normalized = saveBackgroundColor(nextColor);
    const tokens = applyBackgroundThemeToDocument(normalized);
    setBgColorHex(normalized);
    setThemeTokens(tokens);
  };

  const handleBackgroundColorReset = () => {
    handleBackgroundColorChange(DEFAULT_BACKGROUND_COLOR);
  };

  useEffect(() => {
    const tokens = applyBackgroundThemeToDocument(bgColorHex);
    setThemeTokens(tokens);
  }, [bgColorHex]);

  useEffect(() => {
    if (!showHelpModal) return;
    const rafId = requestAnimationFrame(() =>
      closeModalBtnRef.current?.focus({ preventScroll: true })
    );
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowHelpModal(false);
        requestAnimationFrame(() =>
          helpBtnRef.current?.focus({ preventScroll: true })
        );
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showHelpModal]);

  const closeHelpModal = () => {
    setShowHelpModal(false);
    requestAnimationFrame(() =>
      helpBtnRef.current?.focus({ preventScroll: true })
    );
  };

  const desktopNavItems: Array<{ label: string; route: AppRoute }> = [
    { label: 'Calculator', route: '/' },
    { label: 'Resources', route: '/resources' },
    { label: 'Methodology', route: '/methodology' },
    { label: 'About', route: '/about' },
    { label: 'Contact', route: '/contact' },
  ];

  const footerNavItems: Array<{ label: string; route: AppRoute }> = [
    { label: 'Calculator', route: '/' },
    { label: 'Resources', route: '/resources' },
    { label: 'Sizing Guide', route: '/guide' },
    { label: 'Methodology', route: '/methodology' },
    { label: 'About', route: '/about' },
    { label: 'Contact', route: '/contact' },
    { label: 'Privacy Policy', route: '/privacy' },
    { label: 'Terms of Use', route: '/terms' },
    { label: 'Risk Disclaimer', route: '/disclaimer' },
  ];

  const isResourceRoute = route === '/resources' || route.startsWith('/resources/');
  const activeArticleSlug = route.startsWith('/resources/')
    ? route.slice('/resources/'.length)
    : null;

  return (
    <div className="min-h-screen text-[var(--pipstine-text-main)] flex flex-col print:bg-white print:text-slate-900">
      {/* HEADER */}
      <header className="border-b border-[var(--pipstine-border)] bg-[var(--pipstine-header-bg)] backdrop-blur-md sticky top-0 z-30 print:hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className="flex items-center gap-3 shrink-0 cursor-pointer"
          >
            <PipstineLogo className="w-8 h-8 shrink-0" />
            <div className="flex flex-col">
              <span className="text-lg font-bold tracking-tight text-[var(--pipstine-text-main)] leading-none">
                Pipstine
              </span>
              <span className="text-[10px] font-medium tracking-wide text-[var(--pipstine-text-secondary)] mt-0.5 hidden sm:inline">
                Precision in Every Position.
              </span>
            </div>
          </a>

          <nav
            aria-label="Primary site navigation"
            className="hidden lg:flex items-center gap-5 text-xs font-medium text-[var(--pipstine-text-secondary)]"
          >
            {desktopNavItems.map((item) => {
              const active =
                item.route === '/resources' ? isResourceRoute : route === item.route;
              return (
                <a
                  key={item.route}
                  href={item.route}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(item.route);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`whitespace-nowrap shrink-0 transition-colors hover:text-[var(--pipstine-text-main)] ${
                    active
                      ? 'text-[var(--pipstine-accent-text)] font-semibold'
                      : ''
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <BackgroundColorPicker
              colorHex={bgColorHex}
              tokens={themeTokens}
              onChange={handleBackgroundColorChange}
              onReset={handleBackgroundColorReset}
            />

            <button
              ref={helpBtnRef}
              type="button"
              onClick={() => setShowHelpModal(true)}
              aria-label="View trading guide & calculation rules"
              className="inline-flex items-center gap-1.5 h-9 px-3 bg-[var(--pipstine-control-bg)] hover:bg-[var(--pipstine-control-hover)] border border-[var(--pipstine-border)] rounded-lg text-xs font-medium text-[var(--pipstine-text-secondary)] hover:text-[var(--pipstine-text-main)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <CircleHelp className="h-4 w-4 text-[var(--pipstine-accent-text)]" aria-hidden="true" />
              <span className="hidden sm:inline">Help &amp; Guide</span>
            </button>

            <button
              type="button"
              data-testid="mobile-nav-toggle"
              aria-expanded={showMobileNav}
              aria-controls="mobile-site-menu"
              aria-label={showMobileNav ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setShowMobileNav((v) => !v)}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 bg-[var(--pipstine-control-bg)] hover:bg-[var(--pipstine-control-hover)] border border-[var(--pipstine-border)] rounded-lg text-[var(--pipstine-text-secondary)] hover:text-[var(--pipstine-text-main)] transition-colors cursor-pointer"
            >
              {showMobileNav ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* MOBILE / TABLET NAVIGATION DRAWER */}
        {showMobileNav && (
          <nav
            id="mobile-site-menu"
            aria-label="Mobile navigation"
            className="lg:hidden border-t border-[var(--pipstine-border)] bg-[var(--pipstine-popover-bg)] px-4 py-3"
          >
            <div className="grid grid-cols-2 gap-2 text-xs">
              {footerNavItems.map((item) => {
                const active =
                  item.route === '/resources' ? isResourceRoute : route === item.route;
                return (
                  <a
                    key={item.route}
                    href={item.route}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(item.route);
                    }}
                    aria-current={active ? 'page' : undefined}
                    className={`py-2 px-3 rounded-lg border transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#2475F5]/60 text-[var(--pipstine-accent-text)] font-semibold bg-[#2475F5]/10'
                        : 'border-[var(--pipstine-border)] text-[var(--pipstine-text-secondary)] hover:text-[var(--pipstine-text-main)]'
                    }`}
                  >
                    {item.label}
                  </a>
                );
              })}
            </div>
          </nav>
        )}
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 print:p-0 print:max-w-none print:space-y-0">
        {route === '/' && (
          <>
            <div className="space-y-1.5 print:hidden">
              <div className="flex items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--pipstine-text-main)]">
                  Position Sizing &amp; Risk Calculator
                </h1>
              </div>
              <p className="text-xs sm:text-sm text-[var(--pipstine-text-secondary)] leading-relaxed max-w-3xl">
                Deterministic, decimal-safe position sizing and risk verification across Forex, Metals, Indices, Energy, and Commodities.
              </p>
            </div>

            <CalculatorErrorBoundary>
              <LotSizeCalculator />
            </CalculatorErrorBoundary>

            <CalculatorEditorialGuide
              consentState={consentState}
              onNavigate={navigate}
            />
          </>
        )}

        {route === '/resources' && (
          <EducationalResourcesHubPage onNavigate={navigate} />
        )}

        {activeArticleSlug && (
          <EducationalArticlePage slug={activeArticleSlug} onNavigate={navigate} />
        )}

        {route === '/guide' && (
          <TradingGuidePage consentState={consentState} onNavigate={navigate} />
        )}

        {route === '/methodology' && <MethodologyPage onNavigate={navigate} />}

        {route === '/about' && <AboutPage onNavigate={navigate} />}

        {route === '/privacy' && (
          <PrivacyPolicyPage
            consentState={consentState}
            onOpenConsentModal={() => setShowConsentModal(true)}
            onNavigate={navigate}
          />
        )}

        {route === '/terms' && <TermsPage onNavigate={navigate} />}

        {route === '/disclaimer' && <DisclaimerPage onNavigate={navigate} />}

        {route === '/contact' && <ContactPage onNavigate={navigate} />}

        {route === '/404' && <NotFoundPage onNavigate={navigate} />}
      </main>

      <ConsentBanner
        consentState={consentState}
        onConsentChange={setConsentState}
        modalOpen={showConsentModal}
        onOpenModal={() => setShowConsentModal(true)}
        onCloseModal={() => setShowConsentModal(false)}
        onNavigatePrivacy={() => navigate('/privacy')}
      />

      {/* FOOTER */}
      <footer className="border-t border-[var(--pipstine-border)] py-5 print:hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-3 text-[11px] text-[var(--pipstine-text-muted)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-[var(--pipstine-text-secondary)] font-medium">
                Pipstine {APP_VERSION}
              </span>
              <span>·</span>
              <span>Precision in Every Position.</span>
            </div>

            <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              {footerNavItems.map((link) => (
                <a
                  key={link.route}
                  href={link.route}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(link.route);
                  }}
                  className="text-[var(--pipstine-text-secondary)] hover:text-[var(--pipstine-text-main)] hover:underline whitespace-nowrap"
                >
                  {link.label}
                </a>
              ))}
              <button
                type="button"
                data-testid="footer-privacy-settings-btn"
                onClick={() => setShowConsentModal(true)}
                className="text-[var(--pipstine-accent-text)] hover:underline cursor-pointer whitespace-nowrap"
              >
                Privacy &amp; Cookie Settings
              </button>
            </nav>
          </div>

          <p className="text-[var(--pipstine-text-secondary)] leading-relaxed">
            Educational tool only — not investment advice. Strict downward volume rounding applies; verify live market conditions and broker contract specifications before execution.
          </p>
        </div>
      </footer>

      {/* HELP & REFERENCE MODAL */}
      {showHelpModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="help-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeHelpModal();
          }}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto overscroll-contain"
        >
          <div className="bg-[var(--pipstine-popover-bg)] border border-[var(--pipstine-border-strong)] rounded-xl max-w-xl w-full p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--pipstine-border)] pb-3">
              <div className="flex items-center gap-2">
                <Info className="h-5 w-5 text-[#2475F5]" aria-hidden="true" />
                <h2 id="help-modal-title" className="text-base font-bold text-[var(--pipstine-text-main)]">
                  Pipstine Calculation Intelligence &amp; Standards
                </h2>
              </div>
              <button
                ref={closeModalBtnRef}
                type="button"
                onClick={closeHelpModal}
                aria-label="Close dialog"
                className="p-1 rounded-md text-[var(--pipstine-text-secondary)] hover:text-[var(--pipstine-text-main)] hover:bg-[var(--pipstine-control-hover)] transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs text-[var(--pipstine-text-secondary)] leading-relaxed">
              <div className="py-2.5 border-b border-[var(--pipstine-border)] space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--pipstine-text-main)]">
                  <Scale className="h-3.5 w-3.5 text-[#2475F5]" />
                  <span>Position Sizing Formula</span>
                </div>
                <div className="font-mono text-[var(--pipstine-accent-text)] text-[11px]">
                  Position Size (Lots) = Risk Budget ÷ (Stop-Loss Distance × Value Per Unit × Conversion Rate)
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="font-semibold text-[var(--pipstine-text-main)] flex items-center gap-1.5">
                  <Shield className="h-3.5 w-3.5 text-[#2475F5]" />
                  <span>Strict Downward Volume Rounding</span>
                </h3>
                <p>
                  Pipstine calculates the raw position size from your requested risk, then strictly floors (rounds downward) to your broker&apos;s volume increment (e.g. 0.01 lot step). We never round upward, ensuring your actual risk never exceeds your risk budget.
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="font-semibold text-[var(--pipstine-text-main)]">
                  Permanent BUY &amp; SELL Identity
                </h3>
                <p>
                  BUY direction is permanently styled in Blue (<span className="text-[#2475F5] font-semibold">#2475F5</span>) and SELL direction in Red (<span className="text-[#E34B59] font-semibold">#E34B59</span>). Candlestick and chart diagrams strictly adhere to blue for bullish and red for bearish candles.
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="font-semibold text-[var(--pipstine-text-main)]">
                  Two Flexible Calculation Methods
                </h3>
                <p>
                  Choose between <span className="text-[var(--pipstine-text-main)] font-medium">Entry Price &amp; Stop Loss</span> or <span className="text-[var(--pipstine-text-main)] font-medium">Pips / Points / Ticks distance</span>. Both methods produce mathematically identical risk outcomes without forcing redundant data entry.
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--pipstine-border)] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-4 text-xs">
                <a
                  href="/methodology"
                  onClick={(e) => {
                    e.preventDefault();
                    closeHelpModal();
                    navigate('/methodology');
                  }}
                  className="text-[var(--pipstine-accent-text)] hover:underline font-medium"
                >
                  Full Methodology
                </a>
                <a
                  href="/resources"
                  onClick={(e) => {
                    e.preventDefault();
                    closeHelpModal();
                    navigate('/resources');
                  }}
                  className="text-[var(--pipstine-text-secondary)] hover:text-[var(--pipstine-text-main)] hover:underline"
                >
                  Educational Guides
                </a>
              </div>
              <button
                type="button"
                onClick={closeHelpModal}
                className="h-9 px-4 bg-[#2475F5] hover:bg-[#1E64D4] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
