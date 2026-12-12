import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  AppRoute,
  getAllIndexablePaths,
  getSeoMetadataForRoute,
  SITE_ORIGIN,
} from '../src/config/seo.ts';
import { StaticRouteShell } from '../src/static/StaticRouteShell.tsx';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildSitemapXml(routes: AppRoute[], origin: string): string {
  const lastmod = '2026-12-12';
  const urls = routes
    .map((route) => {
      const changefreq =
        route === '/' || route === '/resources' || route.startsWith('/resources/')
          ? 'weekly'
          : 'monthly';
      const priority =
        route === '/'
          ? '1.0'
          : route === '/resources' || route === '/methodology'
            ? '0.9'
            : route.startsWith('/resources/') || route === '/guide'
              ? '0.8'
              : '0.6';
      return [
        '  <url>',
        `    <loc>${origin}${route}</loc>`,
        `    <lastmod>${lastmod}</lastmod>`,
        `    <changefreq>${changefreq}</changefreq>`,
        `    <priority>${priority}</priority>`,
        '  </url>',
      ].join('\n');
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

function applyRouteMetaToHtml(templateHtml: string, route: AppRoute): string {
  const meta = getSeoMetadataForRoute(route);
  const renderedBody = renderToStaticMarkup(createElement(StaticRouteShell, { route }));

  let html = templateHtml;

  html = html.replace(
    /<title>[\s\S]*?<\/title>/,
    `<title>${escapeHtml(meta.title)}</title>`
  );
  html = html.replace(
    /<meta name="description" content="[^"]*"\s*\/>/,
    `<meta name="description" content="${escapeHtml(meta.description)}" />`
  );
  html = html.replace(
    /<meta name="robots" content="[^"]*"\s*\/>/,
    `<meta name="robots" content="${escapeHtml(meta.robots)}" />`
  );
  html = html.replace(
    /<link rel="canonical" href="[^"]*"\s*\/>/,
    `<link rel="canonical" href="${escapeHtml(meta.canonicalUrl)}" />`
  );
  html = html.replace(
    /<meta property="og:title" content="[^"]*"\s*\/>/,
    `<meta property="og:title" content="${escapeHtml(meta.title)}" />`
  );
  html = html.replace(
    /<meta property="og:description" content="[^"]*"\s*\/>/,
    `<meta property="og:description" content="${escapeHtml(meta.description)}" />`
  );
  html = html.replace(
    /<meta property="og:type" content="[^"]*"\s*\/>/,
    `<meta property="og:type" content="${escapeHtml(meta.ogType)}" />`
  );
  html = html.replace(
    /<meta property="og:url" content="[^"]*"\s*\/>/,
    `<meta property="og:url" content="${escapeHtml(meta.canonicalUrl)}" />`
  );
  html = html.replace(
    /<meta name="twitter:title" content="[^"]*"\s*\/>/,
    `<meta name="twitter:title" content="${escapeHtml(meta.title)}" />`
  );
  html = html.replace(
    /<meta name="twitter:description" content="[^"]*"\s*\/>/,
    `<meta name="twitter:description" content="${escapeHtml(meta.description)}" />`
  );
  html = html.replace(
    /<script id="pipstine-structured-data" type="application\/ld\+json">[\s\S]*?<\/script>/,
    `<script id="pipstine-structured-data" type="application/ld+json">\n${JSON.stringify(
      meta.jsonLd,
      null,
      2
    )}\n    </script>`
  );
  html = html.replace(
    '<div id="root"></div>',
    `<div id="root">${renderedBody}</div>`
  );

  return html;
}

function main() {
  const rootDir = process.cwd();
  const distDir = path.resolve(rootDir, 'dist');
  const distIndexPath = path.join(distDir, 'index.html');

  if (!fs.existsSync(distIndexPath)) {
    throw new Error('dist/index.html not found. Run vite build first.');
  }

  const templateHtml = fs.readFileSync(distIndexPath, 'utf-8');
  const indexableRoutes = getAllIndexablePaths();

  for (const route of indexableRoutes) {
    const html = applyRouteMetaToHtml(templateHtml, route);
    const outPath =
      route === '/'
        ? distIndexPath
        : path.join(distDir, route.slice(1), 'index.html');
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, html, 'utf-8');
  }

  // Generate Vercel-compatible 404.html with noindex and real 404 markup
  const notFoundHtml = applyRouteMetaToHtml(templateHtml, '/404');
  fs.writeFileSync(path.join(distDir, '404.html'), notFoundHtml, 'utf-8');

  // Synchronize public/sitemap.xml and dist/sitemap.xml
  const sitemapXml = buildSitemapXml(indexableRoutes, SITE_ORIGIN);
  fs.writeFileSync(path.resolve(rootDir, 'public/sitemap.xml'), sitemapXml, 'utf-8');
  fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemapXml, 'utf-8');

  console.log(
    `Prerendered ${indexableRoutes.length} indexable routes + 404.html and generated sitemap.xml.`
  );
}

main();
