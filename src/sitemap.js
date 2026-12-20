import { get } from './fetch.js';
import { decode } from './html.js';

export function parseSitemap(xml) {
  const s = String(xml ?? '');
  const locs = [...s.matchAll(/<loc>\s*([\s\S]*?)\s*<\/loc>/gi)].map((m) => decode(m[1].replace(/^<!\[CDATA\[|\]\]>$/g, '').trim()));
  const isIndex = /<sitemapindex\b/i.test(s);
  const lastmods = (s.match(/<lastmod>/gi) || []).length;
  return { isIndex, locs, lastmods };
}

// Finds the sitemap (robots.txt Sitemap lines first, then /sitemap.xml) and
// returns up to `limit` page URLs. Follows one level of sitemap index.
export async function loadSitemap(origin, robotsSitemaps = [], { limit = 5000, timeoutMs = 15000 } = {}) {
  const tried = [];
  const candidates = [...new Set([...robotsSitemaps, `${origin}/sitemap.xml`, `${origin}/sitemap_index.xml`])].slice(0, 5);
  for (const url of candidates) {
    const res = await get(url, { timeoutMs, accept: 'application/xml,text/xml,*/*;q=0.5' });
    tried.push({ url, status: res.status });
    if (!res.ok || !/<(urlset|sitemapindex)\b/i.test(res.body || '')) continue;
    const top = parseSitemap(res.body);
    if (!top.isIndex) return { found: url, fromRobots: robotsSitemaps.includes(url), pages: top.locs.slice(0, limit), lastmods: top.lastmods, tried };
    const pages = [];
    let lastmods = 0;
    for (const child of top.locs.slice(0, 3)) {
      const c = await get(child, { timeoutMs, accept: 'application/xml,text/xml,*/*;q=0.5' });
      tried.push({ url: child, status: c.status });
      if (!c.ok) continue;
      const p = parseSitemap(c.body);
      pages.push(...p.locs);
      lastmods += p.lastmods;
      if (pages.length >= limit) break;
    }
    return { found: url, fromRobots: robotsSitemaps.includes(url), index: true, children: top.locs.length, pages: pages.slice(0, limit), lastmods, tried };
  }
  return { found: null, pages: [], tried };
}

// Picks a few pages from different sections so one template doesn't hide another.
export function samplePages(pages, origin, homeUrl, n) {
  const out = [];
  if (n <= 0) return out;
  const seenSection = new Set();
  const home = new URL(homeUrl).pathname;
  const usable = pages.filter((p) => {
    try {
      const u = new URL(p);
      return (
        u.origin === origin &&
        u.pathname !== home &&
        !/\.(pdf|jpe?g|png|gif|webp|svg|zip|xml|txt|mp4)$/i.test(u.pathname) &&
        // Boilerplate pages don't show how the site's real content is built.
        !/(^|\/)(legal|privacy|terms|tos|cookies?|cookie-policy|gdpr|imprint|impressum|login|log-in|signin|sign-in|signup|sign-up|register|cart|checkout|account|search|tag|tags|author|page)(\/|$|-|\.)/i.test(u.pathname)
      );
    } catch {
      return false;
    }
  });
  for (const p of usable) {
    const sec = new URL(p).pathname.split('/').filter(Boolean)[0] || '';
    if (seenSection.has(sec)) continue;
    seenSection.add(sec);
    out.push(p);
    if (out.length >= n) return out;
  }
  for (const p of usable) {
    if (out.length >= n) break;
    if (!out.includes(p)) out.push(p);
  }
  return out;
}
