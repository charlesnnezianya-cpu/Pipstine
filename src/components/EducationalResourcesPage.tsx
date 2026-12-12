import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calculator,
  Search,
  X,
} from 'lucide-react';
import { AppRoute } from '../config/seo.ts';
import {
  EDUCATIONAL_ARTICLES,
  EDITORIAL_REVIEW_DATE,
  EducationalArticle,
  getArticleBySlug,
  getRelatedArticles,
  RESOURCE_CATEGORIES,
  ResourceCategory,
} from '../content/educationalResources.ts';

export function EducationalResourcesHubPage({
  onNavigate,
}: {
  onNavigate: (route: AppRoute) => void;
}) {
  const [selectedCategory, setSelectedCategory] = useState<'all' | ResourceCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return EDUCATIONAL_ARTICLES.filter((article) => {
      const catMatch =
        selectedCategory === 'all' || article.category === selectedCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        article.title.toLowerCase().includes(q) ||
        article.shortTitle.toLowerCase().includes(q) ||
        article.slug.toLowerCase().includes(q) ||
        article.summary.toLowerCase().includes(q) ||
        article.category.toLowerCase().includes(q) ||
        article.keywords.some((k) => k.toLowerCase().includes(q)) ||
        article.sections.some(
          (s) =>
            s.heading.toLowerCase().includes(q) ||
            s.paragraphs.some((p) => p.toLowerCase().includes(q))
        )
      );
    });
  }, [selectedCategory, searchQuery]);

  return (
    <div className="space-y-8 max-w-5xl">
      <div className="space-y-3 border-b border-[var(--pipstine-border)] pb-6">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/');
          }}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--pipstine-accent-text)] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Calculator</span>
        </a>

        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--pipstine-text-main)]">
          Position Sizing &amp; Risk Education
        </h1>

        <p className="text-xs sm:text-sm text-[var(--pipstine-text-secondary)] leading-relaxed max-w-3xl">
          Original technical guides explaining Forex pip valuation, multi-asset contract specifications, universal currency conversion, drawdown mathematics, and worked position sizing examples aligned with Pipstine&apos;s calculation engine.
        </p>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--pipstine-text-muted)] pt-1">
          <span>{EDUCATIONAL_ARTICLES.length} Original Guides</span>
          <span aria-hidden="true">·</span>
          <span>Engine-Verified Math</span>
          <span aria-hidden="true">·</span>
          <span>Reviewed {EDITORIAL_REVIEW_DATE}</span>
          <span aria-hidden="true">·</span>
          <a
            href="/methodology"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/methodology');
            }}
            className="text-[var(--pipstine-accent-text)] hover:underline font-medium"
          >
            View Calculation Methodology
          </a>
        </div>
      </div>

      {/* Filter & Search Controls */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search
              className="h-4 w-4 text-[var(--pipstine-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search guides, instruments, or formulas..."
              aria-label="Search educational guides"
              className="w-full h-10 pl-9 pr-9 rounded-lg border border-[var(--pipstine-border)] bg-[var(--pipstine-control-bg)] text-sm text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--pipstine-text-muted)] hover:text-[var(--pipstine-text-main)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <span className="text-xs text-[var(--pipstine-text-muted)] tabular-nums">
            Showing {filteredArticles.length} of {EDUCATIONAL_ARTICLES.length} guides
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Filter educational articles by topic"
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'all'}
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
              selectedCategory === 'all'
                ? 'bg-[#2475F5] text-white border-[#2475F5]'
                : 'bg-[var(--pipstine-control-bg)] text-[var(--pipstine-text-secondary)] border-[var(--pipstine-border)] hover:text-[var(--pipstine-text-main)]'
            }`}
          >
            All Topics
          </button>
          {RESOURCE_CATEGORIES.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(category)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
                  active
                    ? 'bg-[#2475F5] text-white border-[#2475F5]'
                    : 'bg-[var(--pipstine-control-bg)] text-[var(--pipstine-text-secondary)] border-[var(--pipstine-border)] hover:text-[var(--pipstine-text-main)]'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
      </div>

      {/* Article Grid */}
      {filteredArticles.length === 0 ? (
        <div className="p-6 rounded-xl border border-[var(--pipstine-border)] space-y-3">
          <p className="text-sm font-semibold text-[var(--pipstine-text-main)]">
            No guides match your current filter.
          </p>
          <p className="text-xs text-[var(--pipstine-text-secondary)]">
            Try clearing your search term or selecting All Topics to browse the full library.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setSearchQuery('');
            }}
            className="h-9 px-4 bg-[#2475F5] hover:bg-[#1E64D4] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredArticles.map((article) => (
            <article
              key={article.slug}
              className="p-5 rounded-xl border border-[var(--pipstine-border)] flex flex-col justify-between space-y-4 hover:border-[var(--pipstine-border-strong)] transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--pipstine-text-muted)]">
                  <span className="text-[var(--pipstine-accent-text)] font-medium">
                    {article.category}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{article.readingTime}</span>
                  <span aria-hidden="true">·</span>
                  <span>Updated {article.lastReviewed}</span>
                </div>

                <h2 className="text-base sm:text-lg font-bold text-[var(--pipstine-text-main)] leading-snug">
                  <a
                    href={`/resources/${article.slug}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(`/resources/${article.slug}`);
                    }}
                    className="hover:text-[var(--pipstine-accent-text)] transition-colors"
                  >
                    {article.title}
                  </a>
                </h2>

                <p className="text-xs sm:text-sm text-[var(--pipstine-text-secondary)] leading-relaxed">
                  {article.summary}
                </p>
              </div>

              <div className="pt-2 border-t border-[var(--pipstine-border)] flex items-center justify-between gap-3">
                <a
                  href={`/resources/${article.slug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(`/resources/${article.slug}`);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--pipstine-accent-text)] hover:underline"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Read Full Guide</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Editorial Standards Notice */}
      <section className="pt-6 border-t border-[var(--pipstine-border)] space-y-2 text-xs text-[var(--pipstine-text-secondary)] leading-relaxed max-w-3xl">
        <h2 className="text-sm font-bold text-[var(--pipstine-text-main)]">
          Editorial Accuracy &amp; Educational Scope
        </h2>
        <p>
          Every worked numerical example in Pipstine&apos;s educational library is verified directly against Pipstine&apos;s calculation engine (<code className="font-mono">calculatePositionSizing</code>) and Decimal.js precision logic. Guides are strictly educational—not personalized financial advice—and contract multipliers should always be verified against your live broker before execution.
        </p>
      </section>
    </div>
  );
}

export function EducationalArticlePage({
  slug,
  onNavigate,
}: {
  slug: string;
  onNavigate: (route: AppRoute) => void;
}) {
  const article: EducationalArticle | undefined = getArticleBySlug(slug);
  if (!article) {
    return null;
  }

  const related = getRelatedArticles(slug, 3);

  return (
    <article className="space-y-8 max-w-4xl">
      <div className="space-y-3 border-b border-[var(--pipstine-border)] pb-6">
        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
          <a
            href="/resources"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/resources');
            }}
            className="inline-flex items-center gap-1.5 text-[var(--pipstine-accent-text)] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>All Educational Resources</span>
          </a>
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="inline-flex items-center gap-1.5 text-[var(--pipstine-text-secondary)] hover:text-[var(--pipstine-text-main)] hover:underline"
          >
            <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Open Calculator</span>
          </a>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--pipstine-text-muted)]">
          <span className="text-[var(--pipstine-accent-text)] font-medium">
            {article.category}
          </span>
          <span aria-hidden="true">·</span>
          <span>{article.readingTime}</span>
          <span aria-hidden="true">·</span>
          <span>Reviewed {article.lastReviewed}</span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--pipstine-text-main)] leading-tight">
          {article.title}
        </h1>

        <p className="text-sm text-[var(--pipstine-text-secondary)] leading-relaxed max-w-3xl">
          {article.summary}
        </p>
      </div>

      {/* Key Takeaways */}
      <section className="p-4 sm:p-5 rounded-xl border border-[var(--pipstine-border)] space-y-2.5">
        <h2 className="text-sm font-bold text-[var(--pipstine-text-main)]">
          Key Takeaways
        </h2>
        <ul className="space-y-1.5 text-xs sm:text-sm text-[var(--pipstine-text-secondary)] list-disc pl-5">
          {article.keyTakeaways.map((point) => (
            <li key={point} className="leading-relaxed">
              {point}
            </li>
          ))}
        </ul>
      </section>

      {/* Main Content Sections */}
      <div className="space-y-8">
        {article.sections.map((sec) => (
          <section key={sec.heading} className="space-y-3">
            <h2 className="text-lg sm:text-xl font-bold text-[var(--pipstine-text-main)]">
              {sec.heading}
            </h2>

            {sec.paragraphs.map((para, idx) => (
              <p
                key={idx}
                className="text-sm text-[var(--pipstine-text-secondary)] leading-relaxed"
              >
                {para}
              </p>
            ))}

            {sec.formula && (
              <div className="p-4 rounded-lg border border-[var(--pipstine-border)] bg-[var(--pipstine-control-bg)] font-mono text-xs sm:text-sm text-[var(--pipstine-accent-text)] overflow-x-auto">
                {sec.formula}
              </div>
            )}

            {sec.bullets && sec.bullets.length > 0 && (
              <ul className="space-y-2 text-xs sm:text-sm text-[var(--pipstine-text-secondary)] list-disc pl-5">
                {sec.bullets.map((b) => (
                  <li key={b} className="leading-relaxed">
                    {b}
                  </li>
                ))}
              </ul>
            )}

            {sec.table && (
              <div className="overflow-x-auto rounded-lg border border-[var(--pipstine-border)]">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-[var(--pipstine-border)] bg-[var(--pipstine-control-bg)]">
                      {sec.table.headers.map((head) => (
                        <th
                          key={head}
                          className="py-2.5 px-3 font-semibold text-[var(--pipstine-text-main)] whitespace-nowrap"
                        >
                          {head}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sec.table.rows.map((row, rIdx) => (
                      <tr
                        key={rIdx}
                        className="border-b last:border-b-0 border-[var(--pipstine-border)]"
                      >
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className="py-2.5 px-3 text-[var(--pipstine-text-secondary)] tabular-nums"
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ))}
      </div>

      {/* Action Link into Calculator & Methodology */}
      <section className="p-5 rounded-xl border border-[var(--pipstine-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-sm font-bold text-[var(--pipstine-text-main)]">
            Apply These Rules in Real Time
          </h2>
          <p className="text-xs text-[var(--pipstine-text-secondary)]">
            Verify exact lot sizes, cross-currency pip values, and spread-adjusted risk in Pipstine&apos;s calculator or audit the full math specification.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <a
            href="/methodology"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/methodology');
            }}
            className="h-9 px-3.5 inline-flex items-center justify-center rounded-lg border border-[var(--pipstine-border)] text-xs font-semibold text-[var(--pipstine-text-main)] hover:bg-[var(--pipstine-control-hover)] transition-colors whitespace-nowrap"
          >
            Methodology
          </a>
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="h-9 px-4 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2475F5] hover:bg-[#1E64D4] text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{article.calculatorPresetLabel}</span>
          </a>
        </div>
      </section>

      {/* Related Guides */}
      <section className="pt-6 border-t border-[var(--pipstine-border)] space-y-4">
        <h2 className="text-base font-bold text-[var(--pipstine-text-main)]">
          Related Educational Guides
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {related.map((item) => (
            <a
              key={item.slug}
              href={`/resources/${item.slug}`}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(`/resources/${item.slug}`);
              }}
              className="p-4 rounded-xl border border-[var(--pipstine-border)] hover:border-[var(--pipstine-border-strong)] transition-colors space-y-1.5 block"
            >
              <div className="text-[11px] text-[var(--pipstine-text-muted)]">
                {item.category} · {item.readingTime}
              </div>
              <div className="text-xs font-bold text-[var(--pipstine-text-main)] leading-snug">
                {item.shortTitle}
              </div>
            </a>
          ))}
        </div>
      </section>
    </article>
  );
}
