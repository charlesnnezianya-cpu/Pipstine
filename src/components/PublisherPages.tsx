import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calculator,
  CheckCircle2,
  Mail,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { AppRoute } from '../config/seo.ts';
import { EDUCATIONAL_ARTICLES } from '../content/educationalResources.ts';
import { PrivacyConsentState } from '../utils/consent.ts';
import { AdUnit } from './AdUnit.tsx';

export const PUBLISHER_CONTACT_EMAIL = 'charlesnnezianya@gmail.com';
export const POLICY_LAST_UPDATED = 'December 12, 2026';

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

      <div className="pt-4 border-t border-[var(--pipstine-border)] flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="space-y-1">
          <p className="font-semibold text-[var(--pipstine-text-main)]">
            Explore Original Position Sizing Guides &amp; Formula Documentation
          </p>
          <p className="text-[var(--pipstine-text-secondary)]">
            Browse worked tutorials, cross-currency conversion walkthroughs, and exact engine formulas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <a
            href="/methodology"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/methodology');
            }}
            className="inline-flex items-center gap-1.5 font-semibold text-[var(--pipstine-text-secondary)] hover:text-[var(--pipstine-text-main)] hover:underline"
          >
            <Scale className="h-3.5 w-3.5 text-[var(--pipstine-accent-text)]" aria-hidden="true" />
            <span>Calculation Methodology</span>
          </a>
          <a
            href="/resources"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/resources');
            }}
            className="inline-flex items-center gap-1.5 font-semibold text-[var(--pipstine-accent-text)] hover:underline"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Read Educational Resources ({EDUCATIONAL_ARTICLES.length} Guides)</span>
          </a>
        </div>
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
      <a
        href="/"
        onClick={(e) => {
          e.preventDefault();
          onBack();
        }}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--pipstine-accent-text)] hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Back to Calculator</span>
      </a>
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--pipstine-text-main)]">
        {title}
      </h1>
      <p className="text-xs sm:text-sm text-[var(--pipstine-text-secondary)] leading-relaxed max-w-3xl">
        {subtitle}
      </p>
    </div>
  );
}

export function MethodologyPage({
  onNavigate,
}: {
  onNavigate: (route: AppRoute) => void;
}) {
  return (
    <article className="space-y-8 max-w-4xl">
      <SubpageHeader
        title="Calculation Methodology & Engine Transparency"
        subtitle="Exact formulas, Decimal.js precision rules, universal currency conversion logic, volume rounding safeguards, and market data freshness definitions implemented in Pipstine."
        onBack={() => onNavigate('/')}
      />

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--pipstine-text-main)]">
          1. Arbitrary-Precision Decimal Arithmetic
        </h2>
        <p className="text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
          Standard JavaScript binary floating-point numbers can introduce subtle precision drift (for example, <code className="font-mono text-xs">0.1 + 0.2 !== 0.3</code> or repeating fractions when inverting JPY exchange rates). Pipstine executes every input validation, pip/tick valuation, exchange-rate inversion, trading-cost calculation, and volume division using <code className="font-mono text-xs">Decimal.js</code> configured at 40 significant digits of internal precision, rounding display metrics only at the output stage.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--pipstine-text-main)]">
          2. Risk Budget &amp; Stop-Loss Valuation
        </h2>
        <div className="p-4 rounded-lg border border-[var(--pipstine-border)] bg-[var(--pipstine-control-bg)] font-mono text-xs sm:text-sm text-[var(--pipstine-accent-text)] space-y-2 overflow-x-auto">
          <div>Planned Risk (Percentage Mode) = Account Balance × (Risk % ÷ 100)</div>
          <div>Planned Risk (Fixed Mode) = Fixed Risk Amount (validated ≤ Account Balance)</div>
          <div>SL Loss per Lot (Account) = Price Distance × Contract Size × Conversion Rate</div>
        </div>
        <p className="text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
          When an instrument profile uses an explicit non-derived broker tick value override, Pipstine computes loss per lot as <code className="font-mono text-xs">(Price Distance ÷ Tick Size) × Tick Value × Conversion Rate</code>. Entry-Price mode and Pips/Points/Ticks Distance mode both pass through this identical valuation pipeline.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--pipstine-text-main)]">
          3. Separation Between Asset Classes
        </h2>
        <ul className="space-y-2 text-sm text-[var(--pipstine-text-secondary)] list-disc pl-5">
          <li>
            <strong className="text-[var(--pipstine-text-main)]">Forex (31 pairs):</strong> Measures price distance in pips (<code className="font-mono text-xs">0.0001</code> standard, <code className="font-mono text-xs">0.01</code> for JPY and NGN quoted pairs) and fractional ticks (<code className="font-mono text-xs">0.00001</code> / <code className="font-mono text-xs">0.001</code>).
          </li>
          <li>
            <strong className="text-[var(--pipstine-text-main)]">Precious Metals (XAU/USD, XAG/USD, XPT/USD):</strong> Uses troy-ounce contract multipliers and tick sizes. Pipstine never applies Forex pip assumptions to metals.
          </li>
          <li>
            <strong className="text-[var(--pipstine-text-main)]">Equity Indices (US30, US500, NAS100, GER40, UK100):</strong> Sizes contracts in index points and ticks settled in the index&apos;s native currency (USD, EUR, or GBP) with selectable Cash CFD, E-mini, and Micro futures profiles.
          </li>
          <li>
            <strong className="text-[var(--pipstine-text-main)]">Energy &amp; Commodities (WTI, BRENT, NATGAS, COPPER, COFFEE):</strong> Sizes by barrels, MMBtu, or pounds. Instruments whose quoting units vary significantly across venues (such as Arabica Coffee) require manual broker contract entry before calculation is permitted.
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--pipstine-text-main)]">
          4. Four-Tier Currency Conversion Resolution
        </h2>
        <p className="text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
          Whenever an instrument&apos;s settlement currency differs from your selected account currency (<code className="font-mono text-xs">USD, EUR, GBP, NGN, JPY, CHF, CAD, AUD, NZD</code>), Pipstine never assumes a <code className="font-mono text-xs">1:1</code> factor. It resolves conversion in strict order:
        </p>
        <ol className="space-y-1.5 text-sm text-[var(--pipstine-text-secondary)] list-decimal pl-5">
          <li><strong className="text-[var(--pipstine-text-main)]">Exact Identity (1:1):</strong> Settlement currency equals account currency.</li>
          <li><strong className="text-[var(--pipstine-text-main)]">Direct or Inverse Rate:</strong> Verified market or user-supplied <code className="font-mono text-xs">Profit → Account</code> rate, or <code className="font-mono text-xs">1 ÷ (Account → Profit)</code>.</li>
          <li><strong className="text-[var(--pipstine-text-main)]">Two-Leg Cross Path:</strong> Combines two validated currency legs via a bridge currency (inheriting the older timestamp for staleness checks).</li>
          <li><strong className="text-[var(--pipstine-text-main)]">Quote-to-Base Entry Derivation:</strong> When Account Currency equals the pair&apos;s Base Currency (such as USD on USD/JPY), derives <code className="font-mono text-xs">1 ÷ Entry Price</code> if no external market rate is provided.</li>
        </ol>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--pipstine-text-main)]">
          5. Strict Downward Floor Rounding &amp; Trading Costs
        </h2>
        <div className="p-4 rounded-lg border border-[var(--pipstine-border)] bg-[var(--pipstine-control-bg)] font-mono text-xs sm:text-sm text-[var(--pipstine-accent-text)] space-y-2 overflow-x-auto">
          <div>Effective Risk per Lot = SL Loss per Lot + Additive Spread + Commission (Account Currency) + Slippage</div>
          <div>Recommended Volume = floor( Planned Risk ÷ Effective Risk per Lot ÷ Volume Step ) × Volume Step</div>
        </div>
        <p className="text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
          Pipstine strictly floors order volume downward to your broker&apos;s <code className="font-mono text-xs">volumeStep</code> and runs a post-rounding risk check so realized risk never exceeds your budget due to floating rounding. If computed volume falls below the broker minimum (<code className="font-mono text-xs">volumeMin</code>), Pipstine stops cleanly and reports the minimum achievable risk rather than rounding upward. When Take-Profit is entered, Pipstine displays both <strong className="text-[var(--pipstine-text-main)]">Gross R:R</strong> and <strong className="text-[var(--pipstine-text-main)]">Net R:R</strong> after spread, commission, and slippage deductions.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--pipstine-text-main)]">
          6. Live, Delayed, Cached, Stale &amp; Unavailable Data Policy
        </h2>
        <p className="text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
          Automated quotes and FX conversion feeds query allowlisted public market endpoints (Yahoo Finance public charts, Gold-API spot metals, ExchangeRate-API Open Access, and Frankfurter ECB daily references). Every retrieved quote carries its source label, UTC timestamp, and explicit freshness badge:
        </p>
        <ul className="space-y-1.5 text-sm text-[var(--pipstine-text-secondary)] list-disc pl-5">
          <li><strong className="text-[var(--pipstine-text-main)]">Live:</strong> Intraday feed timestamp age ≤ 5 minutes.</li>
          <li><strong className="text-[var(--pipstine-text-main)]">Delayed:</strong> Intraday quote aged 5–60 minutes, or daily reference FX feed within its publishing window (≤ 26 hours; up to 72 hours over weekends for ECB references).</li>
          <li><strong className="text-[var(--pipstine-text-main)]">Cached:</strong> Returned from Pipstine&apos;s 60-second short-lived server cache to prevent duplicate upstream lookups.</li>
          <li><strong className="text-[var(--pipstine-text-main)]">Stale:</strong> Intraday quote older than 60 minutes (or engine calculation warning above 15 minutes for entry price / 24 hours for conversion rate) or fallback cached feed during an upstream outage.</li>
          <li><strong className="text-[var(--pipstine-text-main)]">Unavailable:</strong> Upstream providers cannot supply a validated number; Pipstine never invents prices or assumes rates and requests manual entry instead.</li>
        </ul>
      </section>

      <section className="p-4 rounded-xl border border-[var(--pipstine-border)] space-y-2 text-xs sm:text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-sm font-bold text-[var(--pipstine-text-main)]">
          Known Calculation Scope Boundaries
        </h2>
        <p>
          Market quotes shown are indicative reference prices rather than live executable broker bid/ask quotes. Overnight financing/swaps, broker-specific tiered margin calls, account leverage caps, and weekend price gap risk are not modeled automatically and must be checked directly on your trading platform.
        </p>
        <div className="pt-2 flex flex-wrap gap-4 text-xs font-semibold">
          <a
            href="/resources"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/resources');
            }}
            className="text-[var(--pipstine-accent-text)] hover:underline inline-flex items-center gap-1"
          >
            <span>Browse Educational Guides</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
          <a
            href="/disclaimer"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/disclaimer');
            }}
            className="text-[var(--pipstine-text-secondary)] hover:text-[var(--pipstine-text-main)] hover:underline"
          >
            Read Trading Risk Disclaimer
          </a>
        </div>
      </section>
    </article>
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
          4. Go Deeper in Educational Resources &amp; Methodology
        </h2>
        <p className="text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
          Explore Pipstine&apos;s full multi-topic guide library covering drawdown math, broker contract specs, worked multi-currency examples, and full formula documentation.
        </p>
        <div className="flex flex-wrap gap-3 text-xs font-semibold">
          <a
            href="/resources"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/resources');
            }}
            className="h-9 px-4 inline-flex items-center gap-1.5 rounded-lg bg-[#2475F5] hover:bg-[#1E64D4] text-white transition-colors"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Open Educational Resources</span>
          </a>
          <a
            href="/methodology"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/methodology');
            }}
            className="h-9 px-4 inline-flex items-center gap-1.5 rounded-lg border border-[var(--pipstine-border)] text-[var(--pipstine-text-main)] hover:bg-[var(--pipstine-control-hover)] transition-colors"
          >
            <Scale className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Read Methodology</span>
          </a>
        </div>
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
        subtitle="Deterministic, transparent position sizing and risk education built for disciplined multi-asset traders."
        onBack={() => onNavigate('/')}
      />

      <section className="space-y-3 text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)]">
          What Pipstine Does
        </h2>
        <p>
          Pipstine is a browser-accessible position sizing calculator and trading risk education utility spanning 44 instruments across Forex (all 28 G8 pairs plus NGN pairs), Precious Metals, Equity Indices, Energy, and Commodities, supporting 9 account funding currencies (<code className="font-mono text-xs">USD, EUR, GBP, NGN, JPY, CHF, CAD, AUD, NZD</code>).
        </p>
      </section>

      <section className="space-y-3 text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)]">
          Engineering Philosophy &amp; Honesty Standards
        </h2>
        <p>
          Pipstine was built to eliminate silent rounding errors, IEEE-754 floating-point drift, and opaque currency assumptions common in generic web calculators. Every calculation executes using arbitrary-precision decimal arithmetic (<code className="font-mono text-xs">Decimal.js</code>), separates Forex pip conventions from non-Forex contract mechanics, and strictly floors order volumes so realized risk never exceeds your stated budget.
        </p>
        <ul className="space-y-2.5 pt-1">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#2475F5] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong className="text-[var(--pipstine-text-main)]">Independent Utility:</strong> Pipstine is purely an analytical and educational tool—it does not sell trade signals, solicit deposits, offer brokerage accounts, or push affiliate links.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#2475F5] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong className="text-[var(--pipstine-text-main)]">Zero Fabricated Data:</strong> Unavailable market rates or ambiguous contract specifications (such as Arabica Coffee quoting conventions) are flagged clearly for manual entry rather than silently guessed.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#2475F5] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong className="text-[var(--pipstine-text-main)]">Local-First Privacy:</strong> No account signup is required. Trade sizes, balances, and custom broker parameters stay in your browser.
            </span>
          </li>
        </ul>
      </section>

      <section className="pt-4 border-t border-[var(--pipstine-border)] flex flex-wrap gap-4 text-xs font-semibold">
        <a
          href="/methodology"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/methodology');
          }}
          className="text-[var(--pipstine-accent-text)] hover:underline"
        >
          Inspect Calculation Methodology
        </a>
        <a
          href="/resources"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/resources');
          }}
          className="text-[var(--pipstine-accent-text)] hover:underline"
        >
          Browse Educational Resources
        </a>
        <a
          href="/contact"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/contact');
          }}
          className="text-[var(--pipstine-text-secondary)] hover:text-[var(--pipstine-text-main)] hover:underline"
        >
          Contact Publisher
        </a>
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
        subtitle={`Effective & Last Updated: ${POLICY_LAST_UPDATED}. This policy explains accurately how Pipstine handles local browser storage, market quote requests, Google Consent Mode v2, and Google AdSense cookies.`}
        onBack={() => onNavigate('/')}
      />

      <section className="space-y-2 text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)]">
          1. Zero Accounts &amp; Zero Server-Side Trade Storage
        </h2>
        <p>
          Pipstine does not offer user accounts, logins, or cloud databases, and does not collect or store your account balance, entry prices, stop-loss levels, position sizes, or exported reports on our servers. All calculation inputs are evaluated inside your browser.
        </p>
      </section>

      <section className="space-y-2 text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)]">
          2. Browser <code className="font-mono text-xs">localStorage</code> Keys Used
        </h2>
        <p>
          Pipstine stores strictly functional preferences locally in your browser (which you can inspect or clear anytime in browser settings):
        </p>
        <ul className="space-y-1.5 list-disc pl-5 text-xs sm:text-sm">
          <li>
            <code className="font-mono text-xs">pipstine.savedSpecs.v1</code> — Custom broker contract overrides (such as contract size, volume step, or minimum volume) saved by you for quick reuse.
          </li>
          <li>
            <code className="font-mono text-xs">pipstine.backgroundColor.v1</code> — Your selected custom interface background color hex preference.
          </li>
          <li>
            <code className="font-mono text-xs">pipstine.consent.v1</code> — Your privacy and cookie consent choice for Google Consent Mode v2.
          </li>
        </ul>
      </section>

      <section className="space-y-2 text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)]">
          3. Market Data Requests &amp; Hosting Logs
        </h2>
        <p>
          When Pipstine fetches reference market quotes (<code className="font-mono text-xs">/api/quote</code>) or FX conversion rates (<code className="font-mono text-xs">/api/rates</code>), only the requested instrument symbol or 3-letter currency pair is transmitted to upstream public financial data feeds (Yahoo Finance, Gold-API, ExchangeRate-API Open Access, or Frankfurter ECB). Your account equity and trade setup parameters are never sent in API requests. Standard HTTP request logs processed transiently by hosting infrastructure (such as IP address and request path for routing and security) are not sold or used for personal profiling.
        </p>
      </section>

      <section className="space-y-2 text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)]">
          4. Google AdSense, Third-Party Vendors &amp; Advertising Cookies
        </h2>
        <p>
          Pipstine uses Google AdSense (<code className="font-mono text-xs">ca-pub-9220999015566931</code>). When advertising is enabled on an approved deployment, third-party vendors, including Google, use cookies to serve ads based on a visitor&apos;s prior visits to this website or other websites on the internet.
        </p>
        <p>
          Google&apos;s use of advertising cookies enables it and its partners to serve ads to users based on their visits to Pipstine and/or other sites across the internet. Pipstine enforces Google Consent Mode v2: <code className="font-mono text-xs">ad_storage</code>, <code className="font-mono text-xs">ad_user_data</code>, <code className="font-mono text-xs">ad_personalization</code>, and <code className="font-mono text-xs">analytics_storage</code> default to <code className="font-mono text-xs">denied</code> unless you opt in, and non-personalized ad delivery (<code className="font-mono text-xs">requestNonPersonalizedAds = 1</code>) is signaled whenever personalization is declined.
        </p>
        <p>
          You may manage or opt out of personalized advertising anytime by visiting{' '}
          <a
            href="https://adssettings.google.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--pipstine-accent-text)] hover:underline"
          >
            Google Ads Settings
          </a>
          , reading{' '}
          <a
            href="https://policies.google.com/technologies/ads"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--pipstine-accent-text)] hover:underline"
          >
            How Google uses information from sites that use its services
          </a>
          , or updating your choice below.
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
          5. Regional Privacy Rights &amp; Contact
        </h2>
        <p>
          Visitors in the European Economic Area, United Kingdom, Switzerland, California, and other jurisdictions with privacy protections may withdraw consent, decline personalized ads, and clear browser storage at any time without affecting access to Pipstine&apos;s calculator or guides. Direct privacy inquiries to{' '}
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
        subtitle={`Last Updated: ${POLICY_LAST_UPDATED}. By accessing or using Pipstine, you agree to these terms of use.`}
        onBack={() => onNavigate('/')}
      />

      <section className="p-4 rounded-lg border border-[#E9B949]/50 bg-[#E9B949]/10 space-y-2">
        <div className="flex items-center gap-2 text-sm font-bold text-[var(--pipstine-text-main)]">
          <ShieldAlert className="h-4 w-4 text-[#E9B949]" aria-hidden="true" />
          <span>Strictly Analytical &amp; Educational Utility</span>
        </div>
        <p className="text-xs sm:text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
          Pipstine provides mathematical position sizing tools and educational guides for informational purposes only. Nothing on this site constitutes financial, investment, tax, or legal advice. Read our dedicated{' '}
          <a
            href="/disclaimer"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/disclaimer');
            }}
            className="text-[var(--pipstine-accent-text)] hover:underline font-medium"
          >
            Trading Risk Disclaimer
          </a>
          .
        </p>
      </section>

      <section className="space-y-2 text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)]">
          1. User Responsibility to Confirm Broker Specifications
        </h2>
        <p>
          Contract sizes, tick sizes, point values, minimum volumes, step increments, margin tiers, spreads, and swaps vary across brokers and account classes (Standard, Raw, Pro, Cent, Micro, Futures). While Pipstine includes baseline profiles and live/delayed market reference feeds, you are solely responsible for verifying contract details on your live broker terminal prior to order submission.
        </p>
      </section>

      <section className="space-y-2 text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)]">
          2. Acceptable Use &amp; Service Availability
        </h2>
        <p>
          You agree to use Pipstine lawfully and not to disrupt upstream quote endpoints with automated scraping, reverse-engineer or interfere with security headers, or generate invalid advertising activity. Pipstine is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo; without guarantees of uninterrupted market feed uptime.
        </p>
      </section>

      <section className="space-y-2 text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)]">
          3. Intellectual Property &amp; Limitation of Liability
        </h2>
        <p>
          Pipstine&apos;s interface, educational articles, and calculation documentation may not be scraped or republished wholesale without permission. To the maximum extent permitted by law, Pipstine and its publisher are not liable for any trading losses, opportunity costs, or damages resulting from reliance on calculated figures, delayed market quotes, or third-party feed outages.
        </p>
      </section>
    </article>
  );
}

export function DisclaimerPage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  return (
    <article className="space-y-6 max-w-3xl">
      <SubpageHeader
        title="Trading Risk Disclaimer"
        subtitle={`Last Updated: ${POLICY_LAST_UPDATED}. Understand the limitations of position sizing calculations and the risks of leveraged financial trading.`}
        onBack={() => onNavigate('/')}
      />

      <section className="p-4 sm:p-5 rounded-xl border border-[#E34B59]/50 bg-[#E34B59]/10 space-y-2">
        <div className="flex items-center gap-2 text-sm font-bold text-[var(--pipstine-text-main)]">
          <ShieldAlert className="h-4 w-4 text-[#E34B59]" aria-hidden="true" />
          <span>High-Risk Investment Notice</span>
        </div>
        <p className="text-xs sm:text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
          Trading leveraged foreign exchange (Forex), Contracts for Difference (CFDs), precious metals, equity indices, energy contracts, and commodities involves a substantial risk of loss and is not suitable for every investor. Leverage can amplify losses as rapidly as gains, and you should never risk funds you cannot afford to lose.
        </p>
      </section>

      <section className="space-y-2 text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)]">
          1. No Financial or Investment Advice
        </h2>
        <p>
          All calculators, formulas, tutorials, and guides on Pipstine are published strictly for educational and analytical reference. Pipstine does not recommend specific trades, assets, directions, stop-loss levels, or brokers.
        </p>
      </section>

      <section className="space-y-2 text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)]">
          2. Execution Slippage, Gaps &amp; Unmodeled Broker Charges
        </h2>
        <p>
          Position sizing projections assume your stop-loss executes at your specified price. Real-world market volatility, weekend gaps, news spikes, dynamic widening spreads, negative balance protection rules, margin stop-outs, and overnight swap/rollover financing can cause actual realized losses to exceed theoretical stop-loss calculations.
        </p>
      </section>

      <section className="space-y-2 text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)]">
          3. Indicative Market Quotes &amp; Contract Verification
        </h2>
        <p>
          Automated prices displayed by Pipstine come from public third-party financial endpoints and may be live, delayed, cached, or stale compared to your broker&apos;s executable order book. Always verify contract multipliers, tick sizes, currency conversions, and live prices directly inside your brokerage platform before executing trades.
        </p>
      </section>

      <div className="pt-2 flex flex-wrap gap-4 text-xs font-semibold">
        <a
          href="/methodology"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/methodology');
          }}
          className="text-[var(--pipstine-accent-text)] hover:underline"
        >
          Review Exact Calculation Methodology
        </a>
        <a
          href="/terms"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/terms');
          }}
          className="text-[var(--pipstine-text-secondary)] hover:text-[var(--pipstine-text-main)] hover:underline"
        >
          View Terms of Use
        </a>
      </div>
    </article>
  );
}

export function ContactPage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  return (
    <article className="space-y-6 max-w-3xl">
      <SubpageHeader
        title="Contact Pipstine"
        subtitle="Direct publisher contact for instrument specification updates, calculation feedback, privacy requests, and advertising compliance."
        onBack={() => onNavigate('/')}
      />

      <section className="p-5 rounded-xl border border-[var(--pipstine-border)] space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[var(--pipstine-text-main)]">
          <Mail className="h-4 w-4 text-[#2475F5]" aria-hidden="true" />
          <span>Direct Publisher Email</span>
        </div>
        <p className="text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
          Reach the Pipstine publisher directly by email for support, bug reports, specification corrections, privacy questions, or compliance correspondence:
        </p>
        <p className="text-sm font-mono">
          <a
            href={`mailto:${PUBLISHER_CONTACT_EMAIL}`}
            className="text-[var(--pipstine-accent-text)] hover:underline font-semibold"
          >
            {PUBLISHER_CONTACT_EMAIL}
          </a>
        </p>
        <div className="flex flex-wrap gap-2.5 pt-2">
          <a
            href={`mailto:${PUBLISHER_CONTACT_EMAIL}?subject=${encodeURIComponent('[Pipstine] Instrument Spec or Calculation Feedback')}`}
            className="h-9 px-3.5 inline-flex items-center rounded-lg border border-[var(--pipstine-border)] text-xs font-semibold text-[var(--pipstine-text-main)] hover:bg-[var(--pipstine-control-hover)] transition-colors"
          >
            Report Spec / Formula Issue
          </a>
          <a
            href={`mailto:${PUBLISHER_CONTACT_EMAIL}?subject=${encodeURIComponent('[Pipstine] Privacy or Advertising Inquiry')}`}
            className="h-9 px-3.5 inline-flex items-center rounded-lg border border-[var(--pipstine-border)] text-xs font-semibold text-[var(--pipstine-text-main)] hover:bg-[var(--pipstine-control-hover)] transition-colors"
          >
            Privacy / Compliance Inquiry
          </a>
        </div>
      </section>

      <section className="space-y-2 text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)] flex items-center gap-1.5">
          <Scale className="h-4 w-4 text-[#2475F5]" aria-hidden="true" />
          <span>What to Include in Specification Reports</span>
        </h2>
        <p>
          When reporting a broker contract specification discrepancy, please include the instrument symbol, account class (e.g. Standard, Raw, Micro, Futures), contract size, tick size, minimum volume step, and a link to your broker&apos;s published specification sheet so we can verify and document it accurately.
        </p>
      </section>
    </article>
  );
}

export function NotFoundPage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  return (
    <section className="py-12 max-w-2xl space-y-5">
      <div className="space-y-2">
        <p className="text-xs font-mono text-[var(--pipstine-accent-text)] font-semibold">
          HTTP 404 · Page Not Found
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--pipstine-text-main)]">
          The page you requested could not be found.
        </h1>
        <p className="text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
          The link may have moved or contains a typo. You can return directly to Pipstine&apos;s position sizing calculator, educational resource library, or methodology documentation below.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/');
          }}
          className="h-10 px-4 inline-flex items-center gap-2 rounded-lg bg-[#2475F5] hover:bg-[#1E64D4] text-white text-xs font-semibold transition-colors"
        >
          <Calculator className="h-4 w-4" aria-hidden="true" />
          <span>Go to Calculator</span>
        </a>
        <a
          href="/resources"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/resources');
          }}
          className="h-10 px-4 inline-flex items-center gap-2 rounded-lg border border-[var(--pipstine-border)] text-xs font-semibold text-[var(--pipstine-text-main)] hover:bg-[var(--pipstine-control-hover)] transition-colors"
        >
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          <span>Educational Resources</span>
        </a>
        <a
          href="/methodology"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/methodology');
          }}
          className="h-10 px-4 inline-flex items-center gap-2 rounded-lg border border-[var(--pipstine-border)] text-xs font-semibold text-[var(--pipstine-text-main)] hover:bg-[var(--pipstine-control-hover)] transition-colors"
        >
          <Scale className="h-4 w-4" aria-hidden="true" />
          <span>Calculation Methodology</span>
        </a>
      </div>
    </section>
  );
}
