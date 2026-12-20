// Reads what a crawler that does not run JavaScript gets from raw HTML.
// Regex-based on purpose: no dependencies, and good enough for these signals.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", mdash: '-', ndash: '-', hellip: '...', rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', copy: '(c)' };

export function decode(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (m, e) => {
    const k = e.toLowerCase();
    if (k.startsWith('#x')) return safeChar(parseInt(k.slice(2), 16));
    if (k.startsWith('#')) return safeChar(parseInt(k.slice(1), 10));
    return ENTITIES[k] ?? m;
  });
}

function safeChar(n) {
  try {
    return String.fromCodePoint(n);
  } catch {
    return ' ';
  }
}

function attr(tag, name) {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return m ? decode(m[2] ?? m[3] ?? m[4] ?? '').trim() : null;
}

export function visibleText(html) {
  const s = String(html)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|template|svg|head|iframe|object|canvas)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|section|article|tr|td|th|header|footer|nav|main)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  return decode(s).replace(/[ \t\f\v\u00a0]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}

export function wordCount(text) {
  const m = String(text).match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu);
  return m ? m.length : 0;
}

export function analyzeHtml(html, pageUrl) {
  const h = String(html ?? '');
  const head = (h.match(/<head\b[\s\S]*?<\/head>/i) || [''])[0];
  const metas = [...h.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]);
  const meta = (name) => {
    const t = metas.find((tag) => (attr(tag, 'name') || attr(tag, 'property') || '').toLowerCase() === name);
    return t ? attr(t, 'content') : null;
  };
  const titleM = h.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleM ? decode(titleM[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim() : null;
  const h1s = [...h.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => decode(m[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()).filter(Boolean);
  const htmlTag = (h.match(/<html\b[^>]*>/i) || [''])[0];
  const lang = attr(htmlTag, 'lang');
  const links = [...head.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]);
  const canonicalTag = links.find((t) => (attr(t, 'rel') || '').toLowerCase().split(/\s+/).includes('canonical'));
  const canonical = canonicalTag ? attr(canonicalTag, 'href') : null;

  let origin = null;
  try {
    origin = new URL(pageUrl).origin;
  } catch {}
  const anchors = [...h.matchAll(/<a\b[^>]*>/gi)].map((m) => attr(m[0], 'href')).filter(Boolean);
  const internal = new Set();
  let external = 0;
  for (const href of anchors) {
    if (/^(#|javascript:|mailto:|tel:|data:)/i.test(href)) continue;
    try {
      const u = new URL(href, pageUrl);
      if (!/^https?:$/.test(u.protocol)) continue;
      if (origin && u.origin === origin) internal.add(u.pathname + u.search);
      else external++;
    } catch {}
  }

  const jsonld = [];
  const jsonldErrors = [];
  for (const m of h.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    const raw = m[1].trim().replace(/^<!\[CDATA\[|\]\]>$/g, '');
    if (!raw) continue;
    try {
      jsonld.push(JSON.parse(raw));
    } catch (e) {
      jsonldErrors.push(String(e.message).slice(0, 120));
    }
  }
  const types = new Set();
  const nodes = [];
  const walk = (n) => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!n || typeof n !== 'object') return;
    if (n['@type']) {
      [].concat(n['@type']).forEach((t) => types.add(String(t).replace(/^https?:\/\/schema\.org\//, '')));
      nodes.push(n);
    }
    if (n['@graph']) walk(n['@graph']);
    for (const [k, v] of Object.entries(n)) if (k !== '@graph' && v && typeof v === 'object') walk(v);
  };
  walk(jsonld);
  const microdata = /\sitemtype\s*=\s*["']https?:\/\/schema\.org\//i.test(h);

  const scripts = [...h.matchAll(/<script\b[^>]*>/gi)];
  const scriptSrcCount = scripts.filter((m) => /\ssrc\s*=/.test(m[0])).length;
  const text = visibleText(h);
  const words = wordCount(text);
  const noscript = [...h.matchAll(/<noscript\b[^>]*>([\s\S]*?)<\/noscript>/gi)].map((m) => visibleText(m[1])).join(' ');
  const shellRoot = /<(div|main)\b[^>]*id\s*=\s*["'](root|app|__next|__nuxt|svelte|___gatsby)["'][^>]*>\s*<\/\1>/i.test(h);
  const jsNotice = /(enable|turn on)\s+javascript|you need to enable javascript|requires javascript/i.test(noscript + ' ' + text.slice(0, 2000));

  const robotsMeta = [meta('robots'), ...['gptbot', 'oai-searchbot', 'googlebot', 'bingbot', 'claudebot', 'perplexitybot'].map((b) => (meta(b) ? `${b}: ${meta(b)}` : null))]
    .filter(Boolean)
    .join(', ');

  return {
    title,
    description: meta('description'),
    ogTitle: meta('og:title'),
    ogDescription: meta('og:description'),
    ogImage: meta('og:image'),
    siteName: meta('og:site_name') || meta('application-name'),
    h1s,
    lang,
    canonical,
    robotsMeta,
    internalLinks: [...internal],
    externalLinks: external,
    jsonld,
    jsonldErrors,
    schemaTypes: [...types],
    schemaNodes: nodes,
    microdata,
    scriptSrcCount,
    words,
    text,
    shellRoot,
    jsNotice,
    htmlBytes: h.length,
  };
}

// Words the two texts share, as a share of the rendered text's words.
export function coverage(rawText, renderedText) {
  const bag = (t) => {
    const m = new Map();
    for (const w of String(t).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []) m.set(w, (m.get(w) || 0) + 1);
    return m;
  };
  const a = bag(rawText);
  const b = bag(renderedText);
  let total = 0;
  let seen = 0;
  for (const [w, c] of b) {
    total += c;
    seen += Math.min(c, a.get(w) || 0);
  }
  return total ? seen / total : 1;
}
