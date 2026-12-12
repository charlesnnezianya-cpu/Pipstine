import { PipstineLogo } from '../components/PipstineLogo.tsx';
import {
  EducationalArticlePage,
  EducationalResourcesHubPage,
} from '../components/EducationalResourcesPage.tsx';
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
} from '../components/PublisherPages.tsx';
import { AppRoute } from '../config/seo.ts';
import { createDefaultConsentState } from '../utils/consent.ts';

const noopNavigate = (_route: AppRoute) => {};
const noopAction = () => {};

export function StaticRouteShell({ route }: { route: AppRoute }) {
  const defaultConsent = createDefaultConsentState();
  const isResourceRoute = route === '/resources' || route.startsWith('/resources/');
  const activeArticleSlug = route.startsWith('/resources/')
    ? route.slice('/resources/'.length)
    : null;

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

  return (
    <div className="min-h-screen text-[var(--pipstine-text-main)] flex flex-col">
      <header className="border-b border-[var(--pipstine-border)] bg-[var(--pipstine-header-bg)] sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a href="/" className="flex items-center gap-3 shrink-0">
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
                  aria-current={active ? 'page' : undefined}
                  className={
                    active
                      ? 'text-[var(--pipstine-accent-text)] font-semibold'
                      : undefined
                  }
                >
                  {item.label}
                </a>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {route === '/' && (
          <>
            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--pipstine-text-main)]">
                Position Sizing &amp; Risk Calculator
              </h1>
              <p className="text-xs sm:text-sm text-[var(--pipstine-text-secondary)] leading-relaxed max-w-3xl">
                Deterministic, decimal-safe position sizing and risk verification across Forex, Metals, Indices, Energy, and Commodities.
              </p>
            </div>
            <CalculatorEditorialGuide
              consentState={defaultConsent}
              onNavigate={noopNavigate}
            />
          </>
        )}

        {route === '/resources' && (
          <EducationalResourcesHubPage onNavigate={noopNavigate} />
        )}

        {activeArticleSlug && (
          <EducationalArticlePage slug={activeArticleSlug} onNavigate={noopNavigate} />
        )}

        {route === '/guide' && (
          <TradingGuidePage consentState={defaultConsent} onNavigate={noopNavigate} />
        )}

        {route === '/methodology' && <MethodologyPage onNavigate={noopNavigate} />}

        {route === '/about' && <AboutPage onNavigate={noopNavigate} />}

        {route === '/privacy' && (
          <PrivacyPolicyPage
            consentState={defaultConsent}
            onOpenConsentModal={noopAction}
            onNavigate={noopNavigate}
          />
        )}

        {route === '/terms' && <TermsPage onNavigate={noopNavigate} />}

        {route === '/disclaimer' && <DisclaimerPage onNavigate={noopNavigate} />}

        {route === '/contact' && <ContactPage onNavigate={noopNavigate} />}

        {route === '/404' && <NotFoundPage onNavigate={noopNavigate} />}
      </main>

      <footer className="border-t border-[var(--pipstine-border)] py-5">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-3 text-[11px] text-[var(--pipstine-text-muted)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-[var(--pipstine-text-secondary)] font-medium">
                Pipstine
              </span>
              <span>·</span>
              <span>Precision in Every Position.</span>
            </div>

            <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              {footerNavItems.map((link) => (
                <a key={link.route} href={link.route}>
                  {link.label}
                </a>
              ))}
            </nav>
          </div>

          <p className="text-[var(--pipstine-text-secondary)] leading-relaxed">
            Educational tool only — not investment advice. Strict downward volume rounding applies; verify live market conditions and broker contract specifications before execution.
          </p>
        </div>
      </footer>
    </div>
  );
}
