// Runs every check for one site and returns a score, the checks and the fixes.
// Pure fetch-based so the same code runs in the CLI and in a hosted server.

import { BOTS, ANSWER_BOTS, TRAINING_BOTS, BROWSER_UA, engineCredits, engineScore } from './bots.js';
import { get, challengeSign } from './fetch.js';
import { parseRobots, isAllowed, parseSignals } from './robots.js';
import { analyzeHtml, coverage, wordCount, visibleText } from './html.js';
import { loadSitemap, samplePages } from './sitemap.js';

export const GROUPS = {
  reach: 'Can AI reach it?',
  read: 'Can AI read it?',
  understand: 'Can AI understand it?',
};


export function normalizeUrl(input, { allowPrivate = false } = {}) {
  let s = String(input ?? '').trim();
  if (!s) throw new Error('Give a website address, such as example.com');
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  const u = new URL(s);
  if (!/^https?:$/.test(u.protocol)) throw new Error('Only http and https addresses can be checked.');
  if (!allowPrivate && isPrivateHost(u.hostname)) throw new Error('That address is not a public website.');
  u.hash = '';
  return u.href;
}

function isPrivateHost(h) {
  const host = h.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return true;
  if (/^(127\.|10\.|0\.|169\.254\.|192\.168\.)/.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
  if (host.includes(':')) return host === '::1' || /^(fc|fd|fe80)/.test(host);
  return false;
}

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k], k);
      }
    }),
  );
  return out;
}

const groupBy = (arr, key) => {
  const m = new Map();
  for (const x of arr) {
    const k = key(x);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(x);
  }
  return m;
};
const listJoin = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const pct = (x) => `${Math.round(x * 100)}%`;
const plural = (n, w, p = w + 's') => `${n} ${n === 1 ? w : p}`;

function check(id, group, title, weight, fraction, detail, fix = null, extra = {}) {
  let status;
  if (fraction === null) status = 'skip';
  else if (extra.forceFail) status = 'fail';
  else if (fraction >= 0.999) status = 'pass';
  else if (fraction >= 0.5) status = 'warn';
  else status = 'fail';
  delete extra.forceFail;
  return { ...extra, id, group, title, weight, fraction, status, detail, fix };
}

function noindexOf(page) {
  const sources = [page.analysis?.robotsMeta || '', page.res?.headers?.['x-robots-tag'] || ''].join(', ').toLowerCase();
  return {
    noindex: /\b(noindex|none)\b/.test(sources),
    nosnippet: /\bnosnippet\b/.test(sources) || /max-snippet\s*:\s*0\b/.test(sources),
    raw: sources.replace(/^[,\s]+|[,\s]+$/g, ''),
  };
}

export async function audit(input, { pages: pageCount = 5, render = null, timeoutMs = 15000, onProgress = () => {}, allowPrivate = false } = {}) {
  const startUrl = normalizeUrl(input, { allowPrivate });
  onProgress('Fetching the page');
  const home = await get(startUrl, { timeoutMs });
  if (!home.status) {
    const why = home.error === 'timeout' ? 'it did not answer within 15 seconds' : `the connection failed (${home.detail || home.error})`;
    throw new Error(`Could not reach ${startUrl}: ${why}.`);
  }
  const finalUrl = home.url;
  const origin = new URL(finalUrl).origin;
  const homePath = new URL(finalUrl).pathname + new URL(finalUrl).search;

  onProgress('Reading robots.txt, sitemap and llms.txt');
  const probePath = `/ai-ready-check-${Math.random().toString(36).slice(2, 10)}-not-a-real-page`;
  const [robotsRes, llmsRes, llmsFullRes, probeRes] = await Promise.all([
    get(`${origin}/robots.txt`, { timeoutMs, accept: 'text/plain,*/*;q=0.5' }),
    get(`${origin}/llms.txt`, { timeoutMs, accept: 'text/plain,text/markdown,*/*;q=0.5' }),
    get(`${origin}/llms-full.txt`, { timeoutMs, accept: 'text/plain,text/markdown,*/*;q=0.5' }),
    get(`${origin}${probePath}`, { timeoutMs }),
  ]);
  const robotsIsText = robotsRes.ok && !/<html\b/i.test((robotsRes.body || '').slice(0, 500));
  const robots = parseRobots(robotsIsText ? robotsRes.body : '');
  const robotsServerError = robotsRes.status >= 500 || robotsRes.status === 0;
  const sitemap = await loadSitemap(origin, robots.sitemaps.filter((s) => /^https?:\/\//i.test(s)), { timeoutMs });

  onProgress('Asking for the page as each AI crawler');
  const fetchers = BOTS.filter((b) => b.fetches && !b.verifiedByIp);
  const botRes = await pool(fetchers, 4, (b) => get(finalUrl, { ua: b.ua, timeoutMs }));

  const sampleUrls = samplePages(sitemap.pages, origin, finalUrl, Math.max(0, pageCount - 1));
  onProgress(`Reading ${plural(sampleUrls.length + 1, 'page')}`);
  const sampleRes = await pool(sampleUrls, 3, (u) => get(u, { timeoutMs }));
  const pages = [{ url: finalUrl, res: home }, ...sampleUrls.map((u, i) => ({ url: u, res: sampleRes[i] }))]
    .filter((p) => p.res.ok && !challengeSign(p.res) && /html/i.test(p.res.headers?.['content-type'] || 'text/html'))
    .map((p) => ({ ...p, analysis: analyzeHtml(p.res.body, p.url) }));
  const homeBlocked = challengeSign(home) || !home.ok;
  const homePage = pages[0]?.url === finalUrl ? pages[0] : null;

  let rendered = null;
  if (render && homePage) {
    onProgress('Loading the page in your browser to compare');
    const r = await render(finalUrl);
    if (r.ok) rendered = { text: visibleText(r.html), words: wordCount(visibleText(r.html)) };
    else rendered = { error: r.error };
  }

  const checks = [];

  // ---- Can AI reach it?
  {
    const rows = ANSWER_BOTS.map((b) => {
      const r = robotsServerError ? { allowed: false, rule: { path: '(robots.txt error)' } } : isAllowed(robots, b.token, homePath);
      const sections = robotsServerError ? [] : pages.slice(1).filter((p) => !isAllowed(robots, b.token, new URL(p.url).pathname).allowed).map((p) => new URL(p.url).pathname);
      return { bot: b, allowed: r.allowed, rule: r.rule, sections };
    });
    // Blocked on the home page = no credit; blocked only on some sampled pages = most of it.
    const credits = engineCredits(Object.fromEntries(rows.map((r) => [r.bot.token, r.allowed ? (r.sections.length ? 0.75 : 1) : 0])));
    const lostKey = Object.values(credits).filter((e) => e.key && e.searchBlocked).map((e) => e.name);
    const blocked = rows.filter((r) => !r.allowed);
    const partial = rows.filter((r) => r.allowed && r.sections.length);
    let detail;
    if (robotsServerError) detail = `robots.txt answered with ${robotsRes.status || 'no response'}. Crawlers treat that as "keep out of the whole site".`;
    else if (!blocked.length && !partial.length) detail = `All ${ANSWER_BOTS.length} AI search and answer crawlers are allowed in robots.txt.`;
    else {
      const parts = [];
      if (blocked.length) parts.push(`Blocked: ${blocked.map((r) => `${r.bot.token} (${r.bot.owner})`).join(', ')}.`);
      if (partial.length) parts.push(`Blocked on some pages: ${partial.map((r) => `${r.bot.token} on ${r.sections.slice(0, 2).join(', ')}`).join('; ')}.`);
      detail = parts.join(' ');
    }
    const fix = blocked.length || partial.length || robotsServerError
      ? {
          text: robotsServerError
            ? 'Make /robots.txt return 200 (or 404 if you have none). A server error tells every crawler to stay out.'
            : `Allow the AI search crawlers you want to be cited by. Add this to robots.txt above your other rules${blocked.some((r) => r.rule?.path === '/') ? ', and remove the "Disallow: /" lines for these bots' : ''}:`,
          snippet: robotsServerError ? null : [...blocked, ...partial].map((r) => `User-agent: ${r.bot.token}\nAllow: /`).join('\n\n'),
        }
      : null;
    if (lostKey.length && !robotsServerError) detail = `Invisible to ${listJoin(lostKey)} search. ` + detail;
    checks.push(check('robots-answer-bots', 'reach', 'AI search crawlers allowed in robots.txt', 15, robotsServerError ? 0 : engineScore(credits), detail, fix, { forceFail: robotsServerError || lostKey.length > 0, blockedEngines: lostKey, rows: rows.map((r) => ({ token: r.bot.token, owner: r.bot.owner, role: r.bot.role, allowed: r.allowed && !r.sections.length, partial: r.allowed && r.sections.length > 0, rule: r.rule ? `${r.rule.allow ? 'Allow' : 'Disallow'}: ${r.rule.path}` : null })) }));
  }

  {
    const baseWords = homePage ? homePage.analysis.words : 0;
    const results = fetchers.map((b, i) => {
      const r = botRes[i];
      const sign = challengeSign(r);
      const words = r.ok ? wordCount(visibleText(r.body)) : 0;
      let blocked = null;
      if (!r.status) blocked = r.error === 'timeout' ? 'no answer (timed out)' : 'connection refused';
      else if (sign) blocked = sign;
      else if ([401, 403, 406, 429, 451, 503].includes(r.status)) blocked = `HTTP ${r.status}`;
      else if (!r.ok) blocked = `HTTP ${r.status}`;
      else if (baseWords >= 80 && words < baseWords * 0.25) blocked = `a much shorter page (${words} words vs ${baseWords})`;
      return { bot: b, status: r.status, blocked };
    });
    const answer = results.filter((r) => r.bot.role !== 'training');
    let fraction;
    let detail;
    let fix = null;
    let fwKeyLost = [];
    if (homeBlocked) {
      fraction = null;
      detail = `The site also refused a normal browser request (${challengeSign(home) || 'HTTP ' + home.status}), so this test couldn't tell bots apart. Run it from your own computer, or check your firewall's bot settings by hand.`;
    } else {
      const bad = answer.filter((r) => r.blocked);
      const credits = engineCredits(Object.fromEntries(answer.map((r) => [r.bot.token, r.blocked ? 0 : 1])));
      fraction = engineScore(credits);
      fwKeyLost = Object.values(credits).filter((e) => e.key && e.searchBlocked).map((e) => e.name);
      detail = bad.length
        ? `When we asked as ${bad.map((r) => `${r.bot.token} (got ${r.blocked})`).join(', ')}, the site did not serve the page. A browser got it fine.`
        : `The page loads for all ${answer.length} AI answer crawlers we tried, the same as for a browser.`;
      if (fwKeyLost.length) detail = `Your firewall keeps ${listJoin(fwKeyLost)} search out. ` + detail;
      if (bad.length)
        fix = {
          text: 'Your firewall, bot protection or hosting blocks these crawlers even if robots.txt allows them. In your CDN or host\'s bot settings, allow "AI search" / "verified bots", or add an exception for the user agents above. Then re-run this check.',
        };
    }
    const trainingBlocked = results.filter((r) => r.bot.role === 'training' && r.blocked).map((r) => r.bot.token);
    checks.push(check('firewall', 'reach', 'Firewall lets AI crawlers in', 15, fraction, detail, fix, { forceFail: fwKeyLost.length > 0, blockedEngines: fwKeyLost, rows: results.map((r) => ({ token: r.bot.token, role: r.bot.role, status: r.status, blocked: r.blocked })), trainingBlocked, note: 'This sends the request with each crawler\'s name. Some firewalls also check the crawler\'s network address, so a pass here is a good sign, not a guarantee.' }));
  }

  {
    const flagged = pages.map((p) => ({ url: p.url, ...noindexOf(p) })).filter((p) => p.noindex || p.nosnippet);
    const homeFlag = flagged.find((p) => p.url === finalUrl);
    const fraction = homeFlag?.noindex ? 0 : flagged.length ? 1 - flagged.length / Math.max(1, pages.length) : 1;
    checks.push(
      check(
        'noindex',
        'reach',
        'Pages allowed in search and snippets',
        5,
        pages.length ? fraction : null,
        flagged.length ? `${flagged.map((p) => `${new URL(p.url).pathname} has "${p.raw}"`).join('; ')}. noindex keeps a page out of search indexes, and nosnippet stops AI answers from quoting it.` : 'No noindex or nosnippet found on the pages checked.',
        flagged.length ? { text: 'Remove noindex / nosnippet from pages you want AI answers to use (meta robots tag or X-Robots-Tag header).' } : null,
      ),
    );
  }

  {
    let fraction;
    let detail;
    let fix = null;
    if (robotsRes.status === 200 && robotsIsText) {
      fraction = 1;
      detail = `robots.txt found (${plural(robots.groups.length, 'rule group')}${robots.sitemaps.length ? ', lists your sitemap' : ''}).`;
      if (!robots.sitemaps.length) {
        fraction = 0.75;
        detail += ' It does not list your sitemap.';
        fix = { text: 'Add your sitemap to robots.txt so every crawler finds all your pages:', snippet: `Sitemap: ${sitemap.found || origin + '/sitemap.xml'}` };
      }
    } else if (robotsRes.status === 200) {
      fraction = 0.5;
      detail = '/robots.txt returns a web page instead of a text file, so crawlers ignore it.';
      fix = { text: 'Serve a plain-text robots.txt at /robots.txt.' };
    } else if (robotsRes.status >= 400 && robotsRes.status < 500) {
      fraction = 1;
      detail = `No robots.txt (HTTP ${robotsRes.status}). That's fine: crawlers treat it as "everything allowed".`;
    } else {
      fraction = 0;
      detail = `/robots.txt answered with ${robotsRes.status || robotsRes.error}. Crawlers treat a server error as "stay out of the whole site".`;
      fix = { text: 'Make /robots.txt return 200 or 404, never a server error.' };
    }
    checks.push(check('robots-health', 'reach', 'robots.txt works', 5, fraction, detail, fix));
  }

  // ---- Can AI read it?
  {
    let fraction = null;
    let detail = 'Could not read any page.';
    let fix = null;
    const per = pages.map((p) => {
      const a = p.analysis;
      const f = a.words >= 250 ? 1 : a.words >= 80 ? 0.6 : 0;
      return { url: p.url, words: a.words, f, shell: a.shellRoot, jsNotice: a.jsNotice };
    });
    let cov = null;
    if (rendered?.words && homePage) {
      cov = coverage(homePage.analysis.text, rendered.text);
      if (rendered.words < 30) cov = null; // the browser saw a near-empty page too
    }
    if (per.length) {
      const avg = per.reduce((s, p) => s + p.f, 0) / per.length;
      // With a browser to compare against, the share of visible words counts most.
      const covScore = cov === null ? null : cov >= 0.7 ? 1 : cov >= 0.3 ? 0.5 : 0;
      fraction = covScore === null ? avg : covScore * 0.6 + avg * 0.4;
      const hp = per[0];
      const thin = per.filter((p) => p.f < 1);
      const parts = [];
      if (cov !== null) parts.push(`Without JavaScript, AI crawlers see ${pct(cov)} of the words a person sees on your home page (${hp.words} of about ${rendered.words}).`);
      else parts.push(`Your home page has ${hp.words} words in its raw HTML, which is what most AI crawlers read (they don't run JavaScript).`);
      if (hp.shell) parts.push('The page is an empty app shell that JavaScript fills in.');
      if (hp.jsNotice) parts.push('It shows a "please enable JavaScript" message to crawlers.');
      if (thin.length && per.length > 1) parts.push(`${thin.length} of ${per.length} pages checked have little text without JavaScript: ${thin.slice(0, 3).map((p) => `${new URL(p.url).pathname} (${p.words})`).join(', ')}.`);
      detail = parts.join(' ');
      if (fraction < 0.999)
        fix = {
          text: 'Send your main content in the HTML itself: turn on server-side rendering or static pre-rendering for these pages (most frameworks have a switch for it), or use a pre-render service for crawlers. Check by opening the page with JavaScript turned off.',
        };
    }
    checks.push(check('raw-content', 'read', 'Content readable without JavaScript', 15, fraction, detail, fix, { perPage: per, coverage: cov, renderedWords: rendered?.words ?? null, rendered: Boolean(rendered?.words) }));
  }

  {
    const per = pages.map((p) => {
      const a = p.analysis;
      const miss = [];
      if (!a.title) miss.push('title');
      if (!a.description) miss.push('meta description');
      if (!a.h1s.length) miss.push('H1 heading');
      return { url: p.url, miss };
    });
    const fraction = per.length ? per.reduce((s, p) => s + (3 - p.miss.length) / 3, 0) / per.length : null;
    const bad = per.filter((p) => p.miss.length);
    checks.push(
      check(
        'basics',
        'read',
        'Title, description and H1 in the HTML',
        5,
        fraction,
        bad.length
          ? [...groupBy(bad, (p) => p.miss.join(', no '))].map(([miss, ps]) => `${ps.length === per.length && ps.length > 1 ? `All ${ps.length} pages` : ps.slice(0, 3).map((p) => new URL(p.url).pathname).join(', ') + (ps.length > 3 ? ` and ${ps.length - 3} more` : '')}: no ${miss}`).join('; ') + '.' : `All ${plural(per.length, 'page')} checked have a title, a meta description and an H1 in the raw HTML.`,
        bad.length ? { text: 'Give every page a unique <title>, a meta description that says what the page answers, and one <h1>, in the HTML the server sends.' } : null,
      ),
    );
  }

  {
    const n = homePage ? homePage.analysis.internalLinks.length : 0;
    const fraction = homePage ? (n >= 10 ? 1 : n >= 3 ? 0.5 : 0) : null;
    checks.push(
      check(
        'links',
        'read',
        'Links crawlers can follow',
        5,
        fraction,
        homePage ? `The home page's raw HTML has ${plural(n, 'link')} to other pages on your site.${n < 10 ? ' Crawlers that don\'t run JavaScript find your other pages through these links (and your sitemap).' : ''}` : 'Could not read the home page.',
        fraction !== null && fraction < 1 ? { text: 'Use real <a href="/page"> links for your menu and key pages, not buttons or click handlers.' } : null,
        { count: n },
      ),
    );
  }

  {
    const ms = home.ms;
    const hops = home.chain.length;
    const big = home.bytes > 2_500_000;
    let fraction = ms <= 1500 ? 1 : ms <= 4000 ? 0.5 : 0;
    if (hops > 2 || big) fraction = Math.min(fraction, 0.5);
    const parts = [`The home page took ${(ms / 1000).toFixed(1)}s to download${hops ? ` after ${plural(hops, 'redirect')}` : ''} (${home.bytes < 1024 ? 'under 1' : Math.round(home.bytes / 1024)} KB).`];
    const host = (u) => new URL(u).hostname.replace(/^www\./, '');
    if (host(startUrl) !== host(finalUrl)) parts.push(`Note: ${host(startUrl)} redirected to ${host(finalUrl)}, so that is what was checked.`);
    if (ms > 4000) parts.push('Assistants that fetch pages live give up on slow pages.');
    if (big) parts.push('The HTML is very large; some crawlers stop reading partway.');
    if (hops > 2) parts.push('Long redirect chains waste crawl time.');
    checks.push(check('speed', 'read', 'Fast enough for live fetches', 5, fraction, parts.join(' '), fraction < 1 ? { text: 'Cache the HTML at the edge, cut redirect hops to one, and keep HTML under about 1 MB.' } : null, { ms, hops, bytes: home.bytes }));
  }

  {
    const s = probeRes.status;
    let fraction;
    let detail;
    let fix = null;
    if (s === 404 || s === 410) {
      fraction = 1;
      detail = `A made-up URL returns ${s}, as it should.`;
    } else if (s === 200) {
      fraction = 0;
      detail = 'A made-up URL returns 200 OK (a "soft 404"). AI assistants often invent URLs; when those look like real pages, crawlers index junk and you can\'t see the broken links.';
      fix = { text: 'Return a real 404 status for pages that don\'t exist. Then find and redirect the URLs AI assistants invent with Ghost URLs (github.com/aliashes123/ghost-urls).' };
    } else if (!s) {
      fraction = null;
      detail = 'The test request for a made-up URL got no answer.';
    } else {
      fraction = 0.5;
      detail = `A made-up URL returns ${s}${probeRes.chain.length ? ` after redirecting to ${probeRes.url}` : ''}. Use 404 (or 410) so crawlers know the page doesn't exist.`;
      fix = { text: 'Return 404 for unknown URLs instead of redirecting them all to one page.' };
    }
    checks.push(check('real-404', 'read', 'Missing pages return a real 404', 5, fraction, detail, fix, { httpStatus: s }));
  }

  // ---- Can AI understand it?
  {
    const per = pages.map((p) => {
      const a = p.analysis;
      const f = a.jsonld.length && !a.jsonldErrors.length ? 1 : a.jsonld.length || a.microdata ? 0.5 : 0;
      return { url: p.url, types: a.schemaTypes, errors: a.jsonldErrors, f };
    });
    const fraction = per.length ? per.reduce((s, p) => s + p.f, 0) / per.length : null;
    const none = per.filter((p) => !p.types.length);
    const errs = per.filter((p) => p.errors.length);
    const allTypes = [...new Set(per.flatMap((p) => p.types))];
    const parts = [];
    if (allTypes.length) parts.push(`Found schema types: ${allTypes.slice(0, 10).join(', ')}.`);
    if (none.length) parts.push(`${none.length} of ${per.length} pages have no structured data${none.length < per.length ? ` (${none.slice(0, 3).map((p) => new URL(p.url).pathname).join(', ')})` : ''}.`);
    if (errs.length) parts.push(`Broken JSON-LD on ${errs.map((p) => new URL(p.url).pathname).join(', ')}: ${errs[0].errors[0]}.`);
    checks.push(
      check('schema', 'understand', 'Structured data (schema.org)', 8, fraction, parts.join(' ') || 'No pages read.', fraction !== null && fraction < 1 ? { text: 'Add JSON-LD that matches what each page shows: Organization on the home page, Product or SoftwareApplication on product pages, Article on posts, FAQPage where you answer questions. Fix any JSON that fails to parse.' } : null, { perPage: per.map(({ url, types, errors }) => ({ url, types, errors })) }),
    );
  }

  {
    const nodes = pages.flatMap((p) => p.analysis.schemaNodes);
    const ID_TYPES = /^(Organization|Corporation|LocalBusiness|OnlineStore|OnlineBusiness|Person|NGO|EducationalOrganization|MedicalOrganization|Restaurant|Store|ProfessionalService)$/;
    const ids = nodes.filter((n) => [].concat(n['@type']).some((t) => ID_TYPES.test(String(t))));
    const withSameAs = ids.find((n) => n.sameAs && [].concat(n.sameAs).length);
    const named = ids.find((n) => n.name);
    let fraction;
    let detail;
    if (withSameAs) {
      fraction = 1;
      detail = `Your ${[].concat(withSameAs['@type'])[0]} schema names "${withSameAs.name || '?'}" and links ${plural([].concat(withSameAs.sameAs).length, 'profile')} (sameAs), which helps AI match your site to your brand.`;
    } else if (named) {
      fraction = 0.5;
      detail = `Your ${[].concat(named['@type'])[0]} schema names "${named.name}" but has no sameAs links to your official profiles.`;
    } else {
      fraction = 0;
      detail = 'No Organization (or Person / LocalBusiness) schema found. AI systems use it to know who runs the site and which profiles are really yours.';
    }
    checks.push(check('identity', 'understand', 'Brand identity in schema', 4, pages.length ? fraction : null, detail, fraction < 1 ? { text: 'Add Organization JSON-LD to the home page with your name, logo, URL and sameAs links to your official profiles.', file: 'organization.jsonld' } : null));
  }

  {
    let fraction;
    let detail;
    let fix = null;
    if (sitemap.found && sitemap.pages.length) {
      fraction = 1;
      detail = `Sitemap found at ${sitemap.found}${sitemap.index ? ` (index of ${sitemap.children})` : ''} with ${sitemap.pages.length >= 5000 ? '5,000+' : sitemap.pages.length.toLocaleString('en-US')} URLs${sitemap.lastmods ? ', with last-modified dates' : ''}.`;
      if (!sitemap.lastmods) {
        fraction = 0.75;
        detail += ' It has no <lastmod> dates, so crawlers can\'t tell what changed.';
        fix = { text: 'Add accurate <lastmod> dates to your sitemap so crawlers revisit updated pages first.' };
      }
    } else if (sitemap.found) {
      fraction = 0.5;
      detail = `Sitemap at ${sitemap.found} has no page URLs.`;
      fix = { text: 'Make sure your sitemap lists your public pages.' };
    } else {
      fraction = 0;
      detail = 'No XML sitemap found (checked robots.txt, /sitemap.xml and /sitemap_index.xml).';
      fix = { text: 'Publish an XML sitemap of your public pages and list it in robots.txt.' };
    }
    checks.push(check('sitemap', 'understand', 'XML sitemap', 5, fraction, detail, fix, { url: sitemap.found, count: sitemap.pages.length }));
  }

  {
    const isText = (r) => r.ok && !/<html\b|<!doctype html/i.test((r.body || '').slice(0, 300)) && (r.body || '').trim().length > 20;
    const has = isText(llmsRes);
    const hasFull = isText(llmsFullRes);
    const looksRight = has && /^#\s+\S/m.test(llmsRes.body);
    checks.push(
      check(
        'llms-txt',
        'understand',
        'llms.txt',
        3,
        has ? (looksRight ? 1 : 0.75) : 0.5,
        has
          ? `llms.txt found${hasFull ? ', plus llms-full.txt' : ''}${looksRight ? '' : ', but it doesn\'t start with a "# Site name" heading as the format expects'}.`
          : 'No llms.txt. It\'s a short markdown guide to your site for AI tools. It\'s optional and cheap, but no major AI search engine has said it uses it, so it counts for little here.',
        has && looksRight ? null : { text: has ? 'Start llms.txt with "# Your site name", then a "> one-line summary", then sections of links.' : 'Optional: add /llms.txt, a short markdown guide to your key pages.', file: has ? null : 'llms.txt' },
      ),
    );
  }

  {
    const per = pages.map((p) => {
      const a = p.analysis;
      let canon = 'missing';
      if (a.canonical) {
        try {
          const c = new URL(a.canonical, p.url);
          const self = new URL(p.url);
          if (c.origin !== self.origin) canon = 'other-site';
          else if (c.pathname.replace(/\/$/, '') === self.pathname.replace(/\/$/, '')) canon = 'self';
          else canon = 'other-page';
        } catch {
          canon = 'invalid';
        }
      }
      const f = (canon === 'self' || canon === 'other-page' ? 0.5 : 0) + (a.lang ? 0.5 : 0);
      return { url: p.url, canon, canonical: a.canonical, lang: a.lang, f };
    });
    const fraction = per.length ? per.reduce((s, p) => s + p.f, 0) / per.length : null;
    const issues = [];
    const miss = per.filter((p) => p.canon === 'missing');
    const other = per.filter((p) => p.canon === 'other-site');
    const noLang = per.filter((p) => !p.lang);
    if (miss.length) issues.push(`no canonical tag on ${plural(miss.length, 'page')}`);
    if (other.length) issues.push(`canonical points to another site on ${other.map((p) => new URL(p.url).pathname).join(', ')} (${other[0].canonical})`);
    if (per.some((p) => p.canon === 'invalid')) issues.push('an invalid canonical URL');
    if (noLang.length) issues.push(`no lang attribute on ${plural(noLang.length, 'page')}`);
    checks.push(
      check('canonical', 'understand', 'Canonical URL and language', 5, fraction, issues.length ? `Found ${issues.join('; ')}.` : 'Every page checked has a canonical URL and a language.', issues.length ? { text: 'Add <link rel="canonical" href="(the page\'s own URL)"> and <html lang="en"> (or your language) to every page.' } : null),
    );
  }

  if (!homePage) for (const c of checks) if (c.status === 'skip' && c.id !== 'firewall') c.detail = 'Skipped: the site refused our requests for its pages, so this could not be checked.';

  // ---- Score
  const scored = checks.filter((c) => c.status !== 'skip');
  const max = scored.reduce((s, c) => s + c.weight, 0);
  const got = scored.reduce((s, c) => s + c.weight * c.fraction, 0);
  const score = max ? Math.round((got / max) * 100) : 0;
  const groups = Object.fromEntries(
    Object.keys(GROUPS).map((g) => {
      const cs = scored.filter((c) => c.group === g);
      const m = cs.reduce((s, c) => s + c.weight, 0);
      return [g, m ? Math.round((cs.reduce((s, c) => s + c.weight * c.fraction, 0) / m) * 100) : null];
    }),
  );
  const fixes = scored
    .filter((c) => c.fix && c.fraction < 0.999)
    .map((c) => ({ id: c.id, title: c.title, lost: Math.round(c.weight * (1 - c.fraction) * 10) / 10, severity: c.status === 'fail' && c.group === 'reach' ? 2 : c.status === 'fail' ? 1 : 0, blocks: c.blockedEngines?.length ? c.blockedEngines : null, ...c.fix }))
    .sort((a, b) => (b.severity - a.severity) || (b.lost - a.lost));

  const blockedEngines = [...new Set(checks.filter((c) => c.blockedEngines).flatMap((c) => c.blockedEngines))];
  let gradeText = grade(score);
  if (blockedEngines.length && score >= 90) gradeText = grade(89);
  if (!homePage) gradeText = 'Partial check';
  const signals = parseSignals(robots.signals);
  const training = TRAINING_BOTS.map((b) => ({ token: b.token, owner: b.owner, allowedInRobots: robotsServerError ? false : isAllowed(robots, b.token, homePath).allowed }));

  const site = {
    name: guessName(homePage, origin),
    description: homePage?.analysis.description || homePage?.analysis.ogDescription || null,
    logo: homePage?.analysis.ogImage || null,
  };

  return {
    tool: 'ai-ready-check',
    version: '0.1.0',
    checkedAt: new Date().toISOString(),
    url: finalUrl,
    origin,
    score,
    grade: gradeText,
    blockedEngines,
    groups,
    checks,
    fixes,
    pagesChecked: pages.map((p) => p.url),
    partial: !homePage
      ? `The site refused our requests for its pages (${challengeSign(home) || 'HTTP ' + home.status}), so only the robots.txt, sitemap and 404 checks ran. Run the check from your own computer, or allow it in your firewall, for a full result.`
      : null,
    rendered: Boolean(rendered?.words),
    training,
    contentSignals: Object.keys(signals).length ? signals : null,
    sitemapPages: sitemap.pages.slice(0, 200),
    site,
  };
}

export function grade(score) {
  if (score >= 90) return 'Ready for AI search';
  if (score >= 75) return 'Mostly ready';
  if (score >= 50) return 'Needs work';
  return 'Hard for AI to use';
}

function guessName(page, origin) {
  const a = page?.analysis;
  const named = a?.schemaNodes.find((n) => /Organization|WebSite|Corporation|LocalBusiness/.test([].concat(n['@type']).join(' ')) && typeof n.name === 'string');
  if (named) return named.name;
  if (a?.siteName) return a.siteName;
  if (a?.title) {
    const parts = a.title.split(/\s[|\-–—:·]\s/);
    return (parts.length > 1 ? parts[parts.length - 1] : parts[0]).trim();
  }
  return new URL(origin).hostname.replace(/^www\./, '');
}

export { BROWSER_UA };
