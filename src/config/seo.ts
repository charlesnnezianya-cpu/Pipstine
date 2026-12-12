import { EDUCATIONAL_ARTICLES, getArticleBySlug } from '../content/educationalResources.ts';

export const SITE_ORIGIN = 'https://pipstine.vercel.app';
export const SITE_NAME = 'Pipstine';

export type StaticRoute =
  | '/'
  | '/resources'
  | '/guide'
  | '/methodology'
  | '/about'
  | '/contact'
  | '/privacy'
  | '/terms'
  | '/disclaimer'
  | '/404';

export type AppRoute = StaticRoute | `/resources/${string}`;

export interface RouteSeoMetadata {
  route: AppRoute;
  title: string;
  description: string;
  canonicalUrl: string;
  ogType: 'website' | 'article';
  robots: 'index, follow' | 'noindex, nofollow';
  jsonLd: Record<string, unknown>;
}

const VALID_STATIC_ROUTES = new Set<StaticRoute>([
  '/',
  '/resources',
  '/guide',
  '/methodology',
  '/about',
  '/contact',
  '/privacy',
  '/terms',
  '/disclaimer',
]);

export function parseRouteFromPath(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (VALID_STATIC_ROUTES.has(clean as StaticRoute)) {
    return clean as AppRoute;
  }
  if (clean.startsWith('/resources/')) {
    const slug = clean.slice('/resources/'.length);
    if (slug && !slug.includes('/') && getArticleBySlug(slug)) {
      return `/resources/${slug}`;
    }
  }
  return '/404';
}

export function getAllIndexablePaths(): AppRoute[] {
  return [
    '/',
    '/resources',
    ...EDUCATIONAL_ARTICLES.map((a) => `/resources/${a.slug}` as AppRoute),
    '/guide',
    '/methodology',
    '/about',
    '/contact',
    '/privacy',
    '/terms',
    '/disclaimer',
  ];
}

export function getSeoMetadataForRoute(route: AppRoute): RouteSeoMetadata {
  const canonicalUrl =
    route === '/'
      ? `${SITE_ORIGIN}/`
      : route === '/404'
        ? `${SITE_ORIGIN}/404`
        : `${SITE_ORIGIN}${route}`;

  if (route.startsWith('/resources/')) {
    const slug = route.slice('/resources/'.length);
    const article = getArticleBySlug(slug);
    if (article) {
      return {
        route,
        title: `${article.shortTitle} — Pipstine Resources`,
        description: article.metaDescription,
        canonicalUrl,
        ogType: 'article',
        robots: 'index, follow',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: article.title,
          description: article.metaDescription,
          url: canonicalUrl,
          dateModified: '2026-12-12',
          author: {
            '@type': 'Organization',
            name: 'Pipstine',
            url: `${SITE_ORIGIN}/`,
          },
          publisher: {
            '@type': 'Organization',
            name: 'Pipstine',
            url: `${SITE_ORIGIN}/`,
          },
          mainEntityOfPage: {
            '@type': 'WebPage',
            '@id': canonicalUrl,
          },
        },
      };
    }
  }

  switch (route) {
    case '/resources':
      return {
        route,
        title: 'Trading Risk & Position Sizing Resources — Pipstine',
        description:
          'Original educational guides on Forex lot sizing, pip value math, currency conversion, Gold and index specifications, drawdown discipline, and worked examples.',
        canonicalUrl,
        ogType: 'website',
        robots: 'index, follow',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: 'Pipstine Educational Resources',
          description:
            'Structured position sizing, multi-asset contract specification, and trading risk management guides.',
          url: canonicalUrl,
        },
      };

    case '/guide':
      return {
        route,
        title: 'Position Sizing & Risk Management Guide — Pipstine',
        description:
          'Overview of core position sizing formulas, cross-currency conversion rules, Gold and index contract specs, and market data freshness safeguards.',
        canonicalUrl,
        ogType: 'article',
        robots: 'index, follow',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: 'Position Sizing & Risk Management Guide',
          description:
            'Practical formulas, multi-currency conversion rules, and worked examples across Forex, Metals, Indices, and Commodities.',
          url: canonicalUrl,
          dateModified: '2026-12-12',
          publisher: {
            '@type': 'Organization',
            name: 'Pipstine',
            url: `${SITE_ORIGIN}/`,
          },
        },
      };

    case '/methodology':
      return {
        route,
        title: 'Calculation Methodology & Engine Transparency — Pipstine',
        description:
          'Exact formulas, Decimal.js precision rules, 4-tier currency conversion, downward volume step rounding, and live/delayed market data handling in Pipstine.',
        canonicalUrl,
        ogType: 'website',
        robots: 'index, follow',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'TechArticle',
          headline: 'Pipstine Calculation Methodology & Market Data Rules',
          description:
            'Technical documentation of Pipstine arithmetic precision, asset engines, currency conversion hierarchy, and rounding safeguards.',
          url: canonicalUrl,
        },
      };

    case '/about':
      return {
        route,
        title: 'About Pipstine — Precision Position Sizing & Risk Utility',
        description:
          'Learn how Pipstine helps multi-asset traders calculate lot sizes transparently with decimal precision, multi-currency conversion, and strict risk ceilings.',
        canonicalUrl,
        ogType: 'website',
        robots: 'index, follow',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'AboutPage',
          name: 'About Pipstine',
          url: canonicalUrl,
          description:
            'Independent multi-asset position sizing and risk management utility.',
        },
      };

    case '/contact':
      return {
        route,
        title: 'Contact Pipstine — Support, Spec Reports & Compliance',
        description:
          'Contact the Pipstine publisher regarding broker contract specification corrections, calculation inquiries, privacy requests, or advertising compliance.',
        canonicalUrl,
        ogType: 'website',
        robots: 'index, follow',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'ContactPage',
          name: 'Contact Pipstine',
          url: canonicalUrl,
          email: 'charlesnnezianya@gmail.com',
        },
      };

    case '/privacy':
      return {
        route,
        title: 'Privacy Policy & Cookie Disclosures — Pipstine',
        description:
          'How Pipstine handles browser localStorage preferences, public market quote API requests, Google Consent Mode v2, and Google AdSense cookies.',
        canonicalUrl,
        ogType: 'website',
        robots: 'index, follow',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: 'Privacy Policy & Cookie Disclosures — Pipstine',
          url: canonicalUrl,
        },
      };

    case '/terms':
      return {
        route,
        title: 'Terms of Use — Pipstine',
        description:
          'Terms of use governing access to Pipstine position sizing calculations, broker specification verification obligations, and service limitations.',
        canonicalUrl,
        ogType: 'website',
        robots: 'index, follow',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: 'Terms of Use — Pipstine',
          url: canonicalUrl,
        },
      };

    case '/disclaimer':
      return {
        route,
        title: 'Trading Risk Disclaimer — Pipstine',
        description:
          'Important risk disclaimer covering leveraged Forex, CFD, precious metals, indices, and commodity calculations and indicative market data feeds.',
        canonicalUrl,
        ogType: 'website',
        robots: 'index, follow',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: 'Trading Risk Disclaimer — Pipstine',
          url: canonicalUrl,
        },
      };

    case '/404':
      return {
        route,
        title: 'Page Not Found (404) — Pipstine',
        description:
          'The requested page on Pipstine could not be found. Return to the position sizing calculator, educational resources, or methodology documentation.',
        canonicalUrl,
        ogType: 'website',
        robots: 'noindex, nofollow',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: '404 Not Found — Pipstine',
          url: canonicalUrl,
        },
      };

    default:
      return {
        route: '/',
        title: 'Pipstine — Multi-Asset Position Sizing & Risk Calculator',
        description:
          'Precision in Every Position. Deterministic multi-asset position sizing and risk calculator for Forex, Metals, Indices, Energy, and Commodities.',
        canonicalUrl: `${SITE_ORIGIN}/`,
        ogType: 'website',
        robots: 'index, follow',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: 'Pipstine',
          url: `${SITE_ORIGIN}/`,
          applicationCategory: 'FinanceApplication',
          operatingSystem: 'All',
          description:
            'Deterministic multi-asset position sizing and risk management calculator for Forex, Metals, Indices, Energy, and Commodities.',
          offers: {
            '@type': 'Offer',
            price: '0',
            priceCurrency: 'USD',
          },
        },
      };
  }
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

function upsertCanonical(href: string): void {
  let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.rel = 'canonical';
    document.head.appendChild(link);
  }
  link.href = href;
}

function upsertJsonLd(data: Record<string, unknown>): void {
  let script = document.getElementById('pipstine-structured-data') as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = 'pipstine-structured-data';
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(data);
}

export function applySeoForRoute(route: AppRoute): void {
  if (typeof document === 'undefined') return;
  const meta = getSeoMetadataForRoute(route);
  document.title = meta.title;
  upsertMeta('name', 'description', meta.description);
  upsertMeta('name', 'robots', meta.robots);
  upsertMeta('property', 'og:title', meta.title);
  upsertMeta('property', 'og:description', meta.description);
  upsertMeta('property', 'og:type', meta.ogType);
  upsertMeta('property', 'og:url', meta.canonicalUrl);
  upsertMeta('property', 'og:site_name', SITE_NAME);
  upsertMeta('name', 'twitter:title', meta.title);
  upsertMeta('name', 'twitter:description', meta.description);
  upsertCanonical(meta.canonicalUrl);
  upsertJsonLd(meta.jsonLd);
}
