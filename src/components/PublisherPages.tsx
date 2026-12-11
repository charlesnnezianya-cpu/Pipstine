import { ArrowLeft, BookOpen, CheckCircle2, Mail, Scale, ShieldAlert, ShieldCheck } from 'lucide-react';
import { AdUnit } from './AdUnit.tsx';
import { PrivacyConsentState } from '../utils/consent.ts';

export type AppRoute = '/' | '/guide' | '/about' | '/privacy' | '/terms' | '/contact';

export const PUBLISHER_CONTACT_EMAIL = 'charlesnnezianya@gmail.com';
export const POLICY_LAST_UPDATED = 'December 11, 2026';

export function CalculatorEditorialGuide({
  consentState,
  onNavigate,
}: {
  consentState: PrivacyConsentState;
  onNavigate: (route: AppRoute) => void;
}) {
  return (
    <section
      aria-label="Position sizing methodology and educational reference"
      className="mt-10 pt-8 border-t border-[var(--pipstine-border)] space-y-8 print:hidden"
    >
      <AdUnit placement="below_calculator" consentState={consentState} />

      <div className="space-y-2 max-w-3xl">
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--pipstine-text-main)]">
          Position Sizing Methodology &amp; Risk Discipline
        </h2>
        <p className="text-xs sm:text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
          Consistent risk per trade is the foundation of capital preservation. Rather than picking arbitrary lot volumes, Pipstine computes exact position sizes from your account equity, stop-loss distance, contract specifications, and validated currency conversion rates.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <article className="space-y-2 border-t border-[var(--pipstine-border)] pt-4">
          <h3 className="text-sm font-bold text-[var(--pipstine-text-main)]">
            01. Fixed-Fractional Risk Budget
          </h3>
          <p className="text-xs text-[var(--pipstine-text-secondary)] leading-relaxed">
            Risking a fixed percentage (commonly 0.5% to 2.0%) or fixed monetary budget prevents any single stop-out from damaging long-term expectancy. When your account balance fluctuates, position volume scales proportionally.
          </p>
        </article>

        <article className="space-y-2 border-t border-[var(--pipstine-border)] pt-4">
          <h3 className="text-sm font-bold text-[var(--pipstine-text-main)]">
            02. Strict Downward Volume Rounding
          </h3>
          <p className="text-xs text-[var(--pipstine-text-secondary)] leading-relaxed">
            Brokers enforce discrete volume increments such as 0.01 lots or whole index contracts. Rounding upward can silently breach your risk limit; Pipstine always floors downward to your broker&apos;s exact step size and reports actual post-rounding risk.
          </p>
        </article>

        <article className="space-y-2 border-t border-[var(--pipstine-border)] pt-4">
          <h3 className="text-sm font-bold text-[var(--pipstine-text-main)]">
            03. Verified Multi-Currency Conversion
          </h3>
          <p className="text-xs text-[var(--pipstine-text-secondary)] leading-relaxed">
            When an instrument&apos;s settlement denomination differs from your account currency, pip or point value must be converted using an accurate exchange rate. Pipstine flags live, delayed, cached, or stale quotes transparently and never fabricates unavailable prices.
          </p>
        </article>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-[var(--pipstine-text-main)]">
            How Spread &amp; Commission Affect Sizing
          </h3>
          <p className="text-xs text-[var(--pipstine-text-secondary)] leading-relaxed">
            Tight stop-loss trades are sensitive to bid-ask spreads and per-lot commissions. Under Trading Costs &amp; Custom Options, you can budget spread ticks and round-turn broker commissions directly into the calculation so net risk stays inside your limit.
          </p>
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-bold text-[var(--pipstine-text-main)]">
            Forex, Metals, Indices &amp; Energy Specs
          </h3>
          <p className="text-xs text-[var(--pipstine-text-secondary)] leading-relaxed">
            Currency pairs use 0.0001 or 0.01 pip conventions, whereas Gold (XAU/USD), equity indices (US30, US500, NAS100, GER40, UK100), and crude oil rely on instrument-specific contract sizes and tick steps. Always verify your broker&apos;s contract specs before execution.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs">
        <span className="text-[var(--pipstine-text-secondary)]">
          Want worked examples for cross-currency pairs, Gold, and index contracts?
        </span>
        <button
          type="button"
          onClick={() => onNavigate('/guide')}
          className="inline-flex items-center gap-1.5 font-semibold text-[var(--pipstine-accent-text)] hover:underline cursor-pointer"
        >
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Read the Full Position Sizing Guide</span>
        </button>
      </div>

      <AdUnit placement="editorial_bottom" consentState={consentState} />
    </section>
  );
}

function SubpageHeader({
  title,
  subtitle,
  onBack,
}: {
  title: string;
  subtitle: string;
  onBack: () => void;
}) {
  return (
    <div className="space-y-3 border-b border-[var(--pipstine-border)] pb-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--pipstine-accent-text)] hover:underline cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Back to Calculator</span>
      </button>
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--pipstine-text-main)]">
        {title}
      </h1>
      <p className="text-xs sm:text-sm text-[var(--pipstine-text-secondary)] leading-relaxed max-w-3xl">
        {subtitle}
      </p>
    </div>
  );
}

export function TradingGuidePage({
  consentState,
  onNavigate,
}: {
  consentState: PrivacyConsentState;
  onNavigate: (route: AppRoute) => void;
}) {
  return (
    <article className="space-y-8 max-w-4xl">
      <SubpageHeader
        title="Position Sizing & Risk Management Guide"
        subtitle="Practical formulas, multi-currency conversion rules, and worked examples across Forex, Metals, Indices, and Commodities."
        onBack={() => onNavigate('/')}
      />

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--pipstine-text-main)]">
          1. The Core Position Sizing Formula
        </h2>
        <p className="text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
          Every trade starts with defining the maximum monetary loss you are willing to accept if price reaches your stop-loss level. Once your risk budget is fixed, lot size is derived mathematically rather than guessed:
        </p>
        <div className="p-4 rounded-lg border border-[var(--pipstine-border)] bg-[var(--pipstine-control-bg)] font-mono text-xs sm:text-sm text-[var(--pipstine-accent-text)]">
          Recommended Volume = floor_step( Risk Budget ÷ (Stop-Loss Ticks × Tick Value × Conversion Rate) )
        </div>
        <p className="text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
          Notice the downward floor operation: if a strict calculation yields 0.348 standard lots at a 0.01 step broker, Pipstine outputs 0.34 lots so your realized risk stays strictly at or below your planned budget.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--pipstine-text-main)]">
          2. Worked Multi-Asset Examples
        </h2>
        <div className="space-y-4">
          <div className="p-4 rounded-lg border border-[var(--pipstine-border)] space-y-1.5">
            <h3 className="text-sm font-bold text-[var(--pipstine-text-main)]">
              Forex Pair (EUR/USD · 100,000 units/lot)
            </h3>
            <p className="text-xs text-[var(--pipstine-text-secondary)] leading-relaxed">
              Account: $10,000 USD · Risk: 1% ($100) · Entry: 1.08500 · Stop Loss: 1.08300 (20.0 pips). At $10 per pip per standard lot, 1.00 lot risks $200. Dividing $100 by $200 yields 0.50 standard lots with exact $100.00 exposure.
            </p>
          </div>

          <div className="p-4 rounded-lg border border-[var(--pipstine-border)] space-y-1.5">
            <h3 className="text-sm font-bold text-[var(--pipstine-text-main)]">
              Cross-Currency Forex (GBP/JPY in USD Account)
            </h3>
            <p className="text-xs text-[var(--pipstine-text-secondary)] leading-relaxed">
              Profit and loss on GBP/JPY settle in Japanese Yen (JPY), not USD. Pipstine retrieves or applies the JPY-to-USD conversion rate (for example, 1 JPY = 0.00625 USD), converting 1,000 JPY per pip/lot into $6.25/pip before solving volume. For accounts funded in EUR, GBP, NGN, CAD, AUD, CHF, or NZD, Pipstine supports both direct and two-leg cross conversion.
            </p>
          </div>

          <div className="p-4 rounded-lg border border-[var(--pipstine-border)] space-y-1.5">
            <h3 className="text-sm font-bold text-[var(--pipstine-text-main)]">
              Precious Metals &amp; Stock Indices (XAU/USD &amp; US30)
            </h3>
            <p className="text-xs text-[var(--pipstine-text-secondary)] leading-relaxed">
              Spot Gold (XAU/USD) at 100 troy oz per lot moves $100 per $1.00 price move ($1.00 per 0.01 tick), while Micro Gold futures (MGC) represent 10 troy oz per whole-integer contract. Index CFDs like US30 or NAS100 scale by $1 per point per contract unless specified otherwise by your broker. Never apply Forex pip formulas to metals or indices.
            </p>
          </div>
        </div>
      </section>

      <AdUnit placement="guide_mid" consentState={consentState} />

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--pipstine-text-main)]">
          3. Market Data Integrity &amp; Execution Safeguards
        </h2>
        <p className="text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
          Pipstine automatically fetches public FX and multi-asset quotes with source attribution, UTC timestamps, and explicit freshness states (Live, Delayed, Cached, Stale, or Unavailable). During market closures or provider outages, stale quotes are clearly flagged so you can verify live bid/ask pricing on your execution platform before placing orders.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--pipstine-text-main)]">
          4. Risk-to-Reward &amp; Trading Cost Accounting
        </h2>
        <p className="text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
          Optional Take-Profit prices allow Pipstine to compare gross versus net Reward-to-Risk ratios after spread and commission deductions. Budgeting trading friction ahead of entry highlights setups where spread erosion would distort your effective expectancy.
        </p>
      </section>

      <AdUnit placement="editorial_bottom" consentState={consentState} />
    </article>
  );
}

export function AboutPage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  return (
    <article className="space-y-6 max-w-3xl">
      <SubpageHeader
        title="About Pipstine"
        subtitle="Deterministic, transparent position sizing built for disciplined multi-asset traders."
        onBack={() => onNavigate('/')}
      />

      <section className="space-y-3 text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)]">
          Our Engineering Philosophy
        </h2>
        <p>
          Pipstine was engineered to eliminate silent rounding errors, floating-point drift, and opaque currency assumptions found in typical web trading calculators. Every calculation executes using arbitrary-precision decimal arithmetic (Decimal.js), separates Forex pip conventions from non-Forex contract mechanics, and strictly floors order volumes so realized risk never exceeds your budget.
        </p>
      </section>

      <section className="space-y-3 text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)]">
          Key Standards &amp; Independence
        </h2>
        <ul className="space-y-2">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#2475F5] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong className="text-[var(--pipstine-text-main)]">No Broker Bias:</strong> Pipstine is an independent financial utility and does not sell trading signals, broker referrals, or account management services.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#2475F5] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong className="text-[var(--pipstine-text-main)]">Zero Fabricated Data:</strong> Unavailable market rates or broker contract specifications are flagged clearly for manual entry rather than silently guessed.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#2475F5] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong className="text-[var(--pipstine-text-main)]">Privacy-First Architecture:</strong> Trade sizes, account balances, and custom broker parameters remain in your browser.
            </span>
          </li>
        </ul>
      </section>
    </article>
  );
}

export function PrivacyPolicyPage({
  consentState,
  onOpenConsentModal,
  onNavigate,
}: {
  consentState: PrivacyConsentState;
  onOpenConsentModal: () => void;
  onNavigate: (route: AppRoute) => void;
}) {
  return (
    <article className="space-y-6 max-w-3xl">
      <SubpageHeader
        title="Privacy Policy & Cookie Disclosures"
        subtitle={`Effective & Last Updated: ${POLICY_LAST_UPDATED}. This policy explains how Pipstine handles local browser storage, market data requests, and Google AdSense advertising.`}
        onBack={() => onNavigate('/')}
      />

      <section className="space-y-2 text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)]">
          1. Information We Handle (Zero Account Data Collected)
        </h2>
        <p>
          Pipstine does not require user registration and does not store your account balance, entry price, stop-loss levels, or position sizing reports on our servers. All calculator values remain exclusively inside your browser session, and optional user preferences (saved contract customizations, background color theme, and privacy consent selection) are stored locally via browser <code className="font-mono text-xs">localStorage</code>.
        </p>
      </section>

      <section className="space-y-2 text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)]">
          2. Market Data Feeds &amp; Technical Server Logs
        </h2>
        <p>
          When you request live or delayed quotes (<code className="font-mono text-xs">/api/quote</code> and <code className="font-mono text-xs">/api/rates</code>), Pipstine&apos;s server queries public third-party financial market feeds using only the requested currency or instrument symbol. Standard transient HTTP request metadata (such as IP headers needed for routing and caching) is not sold or used for user profiling.
        </p>
      </section>

      <section className="space-y-2 text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)]">
          3. Google AdSense, Third-Party Vendors &amp; Advertising Cookies
        </h2>
        <p>
          When Google AdSense is active on an approved deployment of Pipstine, third-party vendors, including Google, use cookies to serve ads based on a user&apos;s prior visits to this website or other websites on the internet.
        </p>
        <p>
          Google&apos;s use of advertising cookies enables it and its partners to serve ads to you based on your visit to Pipstine and/or other sites across the web. Pipstine honors Google Consent Mode v2 signals: personalized advertising cookies are only enabled if you explicitly grant consent; otherwise, Pipstine signals non-personalized ad delivery (<code className="font-mono text-xs">ad_storage: denied</code>).
        </p>
        <p>
          You may opt out of personalized advertising at any time by visiting{' '}
          <a
            href="https://adssettings.google.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--pipstine-accent-text)] hover:underline"
          >
            Google Ads Settings
          </a>
          , reviewing{' '}
          <a
            href="https://policies.google.com/technologies/ads"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--pipstine-accent-text)] hover:underline"
          >
            How Google uses information from sites that use its services
          </a>
          , or adjusting your consent preference below.
        </p>
      </section>

      <section className="space-y-3 p-4 rounded-lg border border-[var(--pipstine-border)] bg-[var(--pipstine-control-bg)]/50">
        <div className="flex items-center gap-2 text-sm font-bold text-[var(--pipstine-text-main)]">
          <ShieldCheck className="h-4 w-4 text-[#2475F5]" aria-hidden="true" />
          <span>Manage Your Consent Status</span>
        </div>
        <p className="text-xs text-[var(--pipstine-text-secondary)]">
          Current status:{' '}
          <span className="font-semibold text-[var(--pipstine-text-main)]">
            {consentState.status === 'accepted_all'
              ? 'Personalized advertising cookies allowed'
              : consentState.status === 'non_personalized'
                ? 'Non-personalized ads only (advertising cookies denied)'
                : 'Not yet selected (default denied)'}
          </span>
        </p>
        <button
          type="button"
          onClick={onOpenConsentModal}
          className="h-9 px-4 bg-[#2475F5] hover:bg-[#1E64D4] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
        >
          Update Privacy &amp; Ad Consent
        </button>
      </section>

      <section className="space-y-2 text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)]">
          4. Regional Rights (EEA, UK, Switzerland &amp; California)
        </h2>
        <p>
          Visitors in the European Economic Area, United Kingdom, Switzerland, and California have the right to withdraw consent, opt out of personalized advertising, and clear local browser storage at any time without affecting access to the position sizing calculator. For privacy requests, contact{' '}
          <a
            href={`mailto:${PUBLISHER_CONTACT_EMAIL}`}
            className="text-[var(--pipstine-accent-text)] hover:underline"
          >
            {PUBLISHER_CONTACT_EMAIL}
          </a>
          .
        </p>
      </section>
    </article>
  );
}

export function TermsPage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  return (
    <article className="space-y-6 max-w-3xl">
      <SubpageHeader
        title="Terms of Use & Risk Disclaimer"
        subtitle={`Last Updated: ${POLICY_LAST_UPDATED}. Please read these terms carefully before using Pipstine.`}
        onBack={() => onNavigate('/')}
      />

      <section className="p-4 rounded-lg border border-[#E9B949]/50 bg-[#E9B949]/10 space-y-2">
        <div className="flex items-center gap-2 text-sm font-bold text-[var(--pipstine-text-main)]">
          <ShieldAlert className="h-4 w-4 text-[#E9B949]" aria-hidden="true" />
          <span>Educational &amp; Informational Risk Notice</span>
        </div>
        <p className="text-xs sm:text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
          Trading leveraged Forex, CFDs, metals, indices, and commodities carries a high level of risk and may not be suitable for all investors. Pipstine is strictly an educational calculation tool and does not provide financial, investment, tax, or legal advice.
        </p>
      </section>

      <section className="space-y-2 text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)]">
          1. Verify Broker Specifications Prior to Trade Execution
        </h2>
        <p>
          Contract sizes, tick values, minimum volumes, margin rules, and swaps vary across brokers and account types (Standard, Raw, Pro, Cent, Micro). While Pipstine provides industry-standard baselines and live/delayed market reference quotes, you remain solely responsible for confirming exact contract specifications inside your live trading platform prior to executing any order.
        </p>
      </section>

      <section className="space-y-2 text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)]">
          2. Acceptable Use &amp; Service Availability
        </h2>
        <p>
          You agree to use Pipstine lawfully and not to automate excessive scraping of market quote endpoints, tamper with ad delivery, or generate invalid advertising traffic. Pipstine is provided &ldquo;as is&rdquo; without warranties of uninterrupted feed availability or trading profitability.
        </p>
      </section>

      <section className="space-y-2 text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)]">
          3. Limitation of Liability
        </h2>
        <p>
          To the fullest extent permitted by applicable law, Pipstine and its publisher shall not be liable for any direct, indirect, incidental, or consequential trading losses resulting from reliance on calculated outputs, delayed market feeds, or third-party data interruptions.
        </p>
      </section>
    </article>
  );
}

export function ContactPage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  return (
    <article className="space-y-6 max-w-3xl">
      <SubpageHeader
        title="Contact Pipstine"
        subtitle="Questions about calculation formulas, instrument specifications, privacy requests, or advertising compliance."
        onBack={() => onNavigate('/')}
      />

      <section className="p-5 rounded-lg border border-[var(--pipstine-border)] space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[var(--pipstine-text-main)]">
          <Mail className="h-4 w-4 text-[#2475F5]" aria-hidden="true" />
          <span>Direct Publisher Contact</span>
        </div>
        <p className="text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
          For support, specification corrections, privacy inquiries, or compliance questions, reach the Pipstine publisher directly by email:
        </p>
        <p className="text-sm font-mono">
          <a
            href={`mailto:${PUBLISHER_CONTACT_EMAIL}`}
            className="text-[var(--pipstine-accent-text)] hover:underline font-semibold"
          >
            {PUBLISHER_CONTACT_EMAIL}
          </a>
        </p>
      </section>

      <section className="space-y-2 text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)] flex items-center gap-1.5">
          <Scale className="h-4 w-4 text-[#2475F5]" aria-hidden="true" />
          <span>Reporting Calculation or Instrument Issues</span>
        </h2>
        <p>
          When reporting a broker contract specification discrepancy, please include the instrument symbol, account type, contract size, minimum step increment, and link to your broker&apos;s published specification sheet so we can review and verify it cleanly.
        </p>
      </section>
    </article>
  );
}
