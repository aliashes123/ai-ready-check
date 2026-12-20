#!/usr/bin/env node
// AI Readiness Check (MIT, Brandilite LLC). https://github.com/aliashes123/ai-ready-check

// bin/ai-ready-check.js
import http from "node:http";
import { spawnSync } from "node:child_process";

// src/cli.js
import { mkdir, writeFile } from "node:fs/promises";
import { join as join2, resolve } from "node:path";

// src/bots.js
var UA = (token, ver, url) => `Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ${token}/${ver}; +${url})`;
var BOTS = [
  { token: "OAI-SearchBot", engine: "chatgpt", owner: "ChatGPT", role: "search", fetches: true, ua: UA("OAI-SearchBot", "1.3", "https://openai.com/searchbot") },
  { token: "ChatGPT-User", engine: "chatgpt", owner: "ChatGPT", role: "user", fetches: true, ua: UA("ChatGPT-User", "1.0", "https://openai.com/bot") },
  { token: "GPTBot", engine: "chatgpt", owner: "ChatGPT", role: "training", fetches: true, ua: UA("GPTBot", "1.2", "https://openai.com/gptbot") },
  { token: "Claude-SearchBot", engine: "claude", owner: "Claude", role: "search", fetches: true, ua: UA("Claude-SearchBot", "1.0", "https://www.anthropic.com") },
  { token: "Claude-User", engine: "claude", owner: "Claude", role: "user", fetches: true, ua: UA("Claude-User", "1.0", "https://www.anthropic.com") },
  { token: "ClaudeBot", engine: "claude", owner: "Claude", role: "training", fetches: true, ua: UA("ClaudeBot", "1.0", "claudebot@anthropic.com") },
  { token: "PerplexityBot", engine: "perplexity", owner: "Perplexity", role: "search", fetches: true, ua: UA("PerplexityBot", "1.0", "https://perplexity.ai/perplexitybot") },
  { token: "Perplexity-User", engine: "perplexity", owner: "Perplexity", role: "user", fetches: true, ua: UA("Perplexity-User", "1.0", "https://perplexity.ai/perplexity-user") },
  { token: "Googlebot", engine: "google", owner: "Google Search, AI Overviews and AI Mode", role: "search", fetches: true, verifiedByIp: true, ua: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Googlebot/2.1; +http://www.google.com/bot.html) Chrome/131.0.0.0 Safari/537.36" },
  { token: "Google-Extended", engine: "google", owner: "Gemini", role: "training", fetches: false },
  { token: "Bingbot", engine: "bing", owner: "Bing, Copilot and assistants that search Bing", role: "search", fetches: true, verifiedByIp: true, ua: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/131.0.0.0 Safari/537.36" },
  { token: "Applebot", engine: "apple", owner: "Siri and Spotlight", role: "search", fetches: true, ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)" },
  { token: "Applebot-Extended", engine: "apple", owner: "Apple Intelligence", role: "training", fetches: false },
  { token: "DuckAssistBot", engine: "duckduckgo", owner: "DuckDuckGo AI answers", role: "search", fetches: true, ua: "DuckAssistBot/1.2; (+http://duckduckgo.com/duckassistbot.html)" },
  { token: "MistralAI-User", engine: "mistral", owner: "Le Chat", role: "user", fetches: true, ua: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; MistralAI-User/1.0; +https://docs.mistral.ai/robots)" },
  { token: "Meta-ExternalAgent", engine: "meta", owner: "Meta AI", role: "training", fetches: true, ua: "meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)" },
  { token: "CCBot", engine: "commoncrawl", owner: "Common Crawl (used to train many models)", role: "training", fetches: true, ua: "CCBot/2.0 (https://commoncrawl.org/faq/)" },
  { token: "Bytespider", engine: "bytedance", owner: "ByteDance", role: "training", fetches: true, ua: "Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; spider-feedback@bytedance.com)" }
];
var BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
var ANSWER_BOTS = BOTS.filter((b) => b.role !== "training");
var TRAINING_BOTS = BOTS.filter((b) => b.role === "training");
var ENGINES = {
  chatgpt: { name: "ChatGPT", weight: 0.27, key: true },
  google: { name: "Google AI Overviews and AI Mode", weight: 0.27, key: true },
  perplexity: { name: "Perplexity", weight: 0.13, key: true },
  bing: { name: "Copilot and Bing", weight: 0.13, key: true },
  claude: { name: "Claude", weight: 0.13, key: true },
  apple: { name: "Siri and Spotlight", weight: 0.03 },
  duckduckgo: { name: "DuckDuckGo", weight: 0.02 },
  mistral: { name: "Le Chat", weight: 0.02 }
};
function engineCredits(values) {
  const out = {};
  for (const [id, e] of Object.entries(ENGINES)) {
    const bots = BOTS.filter((b) => b.engine === id && b.role !== "training");
    const s = bots.find((b) => b.role === "search");
    const u = bots.find((b) => b.role === "user");
    const sv = s ? values[s.token] : void 0;
    const uv = u ? values[u.token] : void 0;
    if (sv === void 0 && uv === void 0) continue;
    let credit;
    if (sv !== void 0 && uv !== void 0) credit = 0.75 * sv + 0.25 * uv;
    else credit = sv ?? uv;
    out[id] = { ...e, credit, searchBlocked: sv === 0 };
  }
  return out;
}
function engineScore(credits) {
  const list = Object.values(credits);
  const total = list.reduce((s, e) => s + e.weight, 0);
  return total ? list.reduce((s, e) => s + e.weight * e.credit, 0) / total : null;
}

// src/fetch.js
var MAX_BYTES = 3e6;
async function get(url, opts = {}) {
  const r = await getOnce(url, opts);
  if (r.status === 0 && r.error === "network") return getOnce(url, opts);
  return r;
}
async function getOnce(url, { ua = BROWSER_UA, timeoutMs = 15e3, maxRedirects = 6, accept = "text/html,application/xhtml+xml,*/*;q=0.8" } = {}) {
  const chain = [];
  let current = url;
  const started = Date.now();
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let res;
    try {
      res = await fetch(current, {
        method: "GET",
        redirect: "manual",
        signal: ctrl.signal,
        headers: { "user-agent": ua, accept, "accept-language": "en-US,en;q=0.8" }
      });
    } catch (e) {
      clearTimeout(timer);
      const timedOut = e?.name === "AbortError";
      return { ok: false, url: current, status: 0, error: timedOut ? "timeout" : "network", detail: String(e?.cause?.code || e?.message || e), chain, ms: Date.now() - started };
    }
    const status = res.status;
    if (status >= 300 && status < 400 && res.headers.get("location")) {
      clearTimeout(timer);
      const next = new URL(res.headers.get("location"), current).href;
      chain.push({ url: current, status, to: next });
      try {
        await res.body?.cancel();
      } catch {
      }
      current = next;
      continue;
    }
    let body = "";
    let bytes = 0;
    let truncated = false;
    try {
      if (res.body && typeof res.body.getReader === "function") {
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        for (; ; ) {
          const { done, value } = await reader.read();
          if (done) break;
          bytes += value.byteLength;
          if (bytes > MAX_BYTES) {
            truncated = true;
            try {
              await reader.cancel();
            } catch {
            }
            break;
          }
          body += dec.decode(value, { stream: true });
        }
        body += dec.decode();
      } else {
        body = await res.text();
        bytes = body.length;
      }
    } catch (e) {
      clearTimeout(timer);
      return { ok: false, url: current, status, error: e?.name === "AbortError" ? "timeout" : "read", detail: String(e?.message || e), chain, ms: Date.now() - started };
    }
    clearTimeout(timer);
    const headers = {};
    res.headers.forEach((v, k) => headers[k.toLowerCase()] = v);
    return { ok: status >= 200 && status < 300, url: current, status, headers, body, bytes, truncated, chain, ms: Date.now() - started };
  }
  return { ok: false, url: current, status: 0, error: "redirect-loop", chain, ms: Date.now() - started };
}
function challengeSign(res) {
  if (!res) return null;
  const h2 = res.headers || {};
  if (h2["cf-mitigated"] === "challenge") return "a bot challenge page";
  if (res.status === 202 && (res.body || "").length < 2e4) return "a bot check page";
  const b = (res.body || "").slice(0, 2e4).toLowerCase();
  if (/<title>\s*just a moment/.test(b) || b.includes("challenges.cloudflare.com") || b.includes("cf-chl-")) return "a bot challenge page";
  if (b.includes("captcha-delivery.com") || b.includes("px-captcha") || b.includes("perimeterx")) return "a captcha page";
  if (/<title>\s*(access denied|attention required|403 forbidden|request blocked|you have been blocked)/.test(b)) return "a block page";
  if (b.includes("vercel security checkpoint") || b.includes("x-vercel-challenge")) return "a security checkpoint page";
  if (b.includes("_incapsula_resource") || b.includes("pardon our interruption") || b.includes("sucuri website firewall") || b.includes("sgcaptcha") || b.includes("checking your browser before") || b.includes("ddos-guard")) return "a bot challenge page";
  if (b.includes("blocked by network security") || b.includes("whoa there, pardner")) return "a block page";
  return null;
}

// src/robots.js
function parseRobots(text) {
  const groups = [];
  const sitemaps = [];
  const signals = [];
  let current = null;
  let lastWasAgent = false;
  for (const raw of String(text ?? "").split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) continue;
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === "user-agent") {
      if (!lastWasAgent || !current) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (key === "sitemap") {
      sitemaps.push(value);
    } else if (key === "content-signal") {
      signals.push(value);
    } else if ((key === "allow" || key === "disallow") && current) {
      if (value === "" && key === "disallow") continue;
      current.rules.push({ allow: key === "allow", path: value });
    }
  }
  return { groups, sitemaps, signals };
}
function agentMatches(groupAgent, token) {
  if (groupAgent === "*") return false;
  const t = token.toLowerCase();
  return t === groupAgent || t.startsWith(groupAgent + "/") || groupAgent === t.split("/")[0];
}
function groupFor(robots, token) {
  const specific = robots.groups.filter((g) => g.agents.some((a) => agentMatches(a, token)));
  if (specific.length) return { rules: specific.flatMap((g) => g.rules), matchedAgent: token, specific: true };
  const star = robots.groups.filter((g) => g.agents.includes("*"));
  if (star.length) return { rules: star.flatMap((g) => g.rules), matchedAgent: "*", specific: false };
  return { rules: [], matchedAgent: null, specific: false };
}
function ruleToRegex(path) {
  let anchored = false;
  let p = path;
  if (p.endsWith("$")) {
    anchored = true;
    p = p.slice(0, -1);
  }
  const body = p.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp("^" + body + (anchored ? "$" : ""));
}
function normalizeForMatch(path) {
  try {
    return encodeURI(decodeURI(path));
  } catch {
    return path;
  }
}
function isAllowed(robots, token, path = "/") {
  const { rules, matchedAgent } = groupFor(robots, token);
  const target = normalizeForMatch(path || "/");
  let best = null;
  for (const r of rules) {
    if (!r.path) continue;
    if (!ruleToRegex(normalizeForMatch(r.path)).test(target)) continue;
    const len = r.path.replace(/\*/g, "").length;
    if (!best || len > best.len || len === best.len && r.allow && !best.rule.allow) best = { len, rule: r };
  }
  return { allowed: best ? best.rule.allow : true, rule: best ? best.rule : null, matchedAgent };
}
function parseSignals(signals) {
  const out = {};
  for (const s of signals) {
    for (const part of s.split(",")) {
      const [k, v] = part.split("=").map((x) => x?.trim().toLowerCase());
      if (k && v) out[k] = v;
    }
  }
  return out;
}

// src/html.js
var ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'", mdash: "-", ndash: "-", hellip: "...", rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', copy: "(c)" };
function decode(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (m, e) => {
    const k = e.toLowerCase();
    if (k.startsWith("#x")) return safeChar(parseInt(k.slice(2), 16));
    if (k.startsWith("#")) return safeChar(parseInt(k.slice(1), 10));
    return ENTITIES[k] ?? m;
  });
}
function safeChar(n) {
  try {
    return String.fromCodePoint(n);
  } catch {
    return " ";
  }
}
function attr(tag, name) {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return m ? decode(m[2] ?? m[3] ?? m[4] ?? "").trim() : null;
}
function visibleText(html2) {
  const s = String(html2).replace(/<!--[\s\S]*?-->/g, " ").replace(/<(script|style|template|svg|head|iframe|object|canvas)\b[\s\S]*?<\/\1\s*>/gi, " ").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|h[1-6]|section|article|tr|td|th|header|footer|nav|main)>/gi, "\n").replace(/<[^>]+>/g, " ");
  return decode(s).replace(/[ \t\f\v\u00a0]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
}
function wordCount(text) {
  const m = String(text).match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu);
  return m ? m.length : 0;
}
function analyzeHtml(html2, pageUrl) {
  const h2 = String(html2 ?? "");
  const head = (h2.match(/<head\b[\s\S]*?<\/head>/i) || [""])[0];
  const metas = [...h2.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]);
  const meta = (name) => {
    const t = metas.find((tag) => (attr(tag, "name") || attr(tag, "property") || "").toLowerCase() === name);
    return t ? attr(t, "content") : null;
  };
  const titleM = h2.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleM ? decode(titleM[1].replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim() : null;
  const h1s = [...h2.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => decode(m[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim()).filter(Boolean);
  const htmlTag = (h2.match(/<html\b[^>]*>/i) || [""])[0];
  const lang = attr(htmlTag, "lang");
  const links = [...head.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]);
  const canonicalTag = links.find((t) => (attr(t, "rel") || "").toLowerCase().split(/\s+/).includes("canonical"));
  const canonical = canonicalTag ? attr(canonicalTag, "href") : null;
  let origin = null;
  try {
    origin = new URL(pageUrl).origin;
  } catch {
  }
  const anchors = [...h2.matchAll(/<a\b[^>]*>/gi)].map((m) => attr(m[0], "href")).filter(Boolean);
  const internal = /* @__PURE__ */ new Set();
  let external = 0;
  for (const href of anchors) {
    if (/^(#|javascript:|mailto:|tel:|data:)/i.test(href)) continue;
    try {
      const u = new URL(href, pageUrl);
      if (!/^https?:$/.test(u.protocol)) continue;
      if (origin && u.origin === origin) internal.add(u.pathname + u.search);
      else external++;
    } catch {
    }
  }
  const jsonld = [];
  const jsonldErrors = [];
  for (const m of h2.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    const raw = m[1].trim().replace(/^<!\[CDATA\[|\]\]>$/g, "");
    if (!raw) continue;
    try {
      jsonld.push(JSON.parse(raw));
    } catch (e) {
      jsonldErrors.push(String(e.message).slice(0, 120));
    }
  }
  const types = /* @__PURE__ */ new Set();
  const nodes = [];
  const walk = (n) => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!n || typeof n !== "object") return;
    if (n["@type"]) {
      [].concat(n["@type"]).forEach((t) => types.add(String(t).replace(/^https?:\/\/schema\.org\//, "")));
      nodes.push(n);
    }
    if (n["@graph"]) walk(n["@graph"]);
    for (const [k, v] of Object.entries(n)) if (k !== "@graph" && v && typeof v === "object") walk(v);
  };
  walk(jsonld);
  const microdata = /\sitemtype\s*=\s*["']https?:\/\/schema\.org\//i.test(h2);
  const scripts = [...h2.matchAll(/<script\b[^>]*>/gi)];
  const scriptSrcCount = scripts.filter((m) => /\ssrc\s*=/.test(m[0])).length;
  const text = visibleText(h2);
  const words = wordCount(text);
  const noscript = [...h2.matchAll(/<noscript\b[^>]*>([\s\S]*?)<\/noscript>/gi)].map((m) => visibleText(m[1])).join(" ");
  const shellRoot = /<(div|main)\b[^>]*id\s*=\s*["'](root|app|__next|__nuxt|svelte|___gatsby)["'][^>]*>\s*<\/\1>/i.test(h2);
  const jsNotice = /(enable|turn on)\s+javascript|you need to enable javascript|requires javascript/i.test(noscript + " " + text.slice(0, 2e3));
  const robotsMeta = [meta("robots"), ...["gptbot", "oai-searchbot", "googlebot", "bingbot", "claudebot", "perplexitybot"].map((b) => meta(b) ? `${b}: ${meta(b)}` : null)].filter(Boolean).join(", ");
  return {
    title,
    description: meta("description"),
    ogTitle: meta("og:title"),
    ogDescription: meta("og:description"),
    ogImage: meta("og:image"),
    siteName: meta("og:site_name") || meta("application-name"),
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
    htmlBytes: h2.length
  };
}
function coverage(rawText, renderedText) {
  const bag = (t) => {
    const m = /* @__PURE__ */ new Map();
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

// src/sitemap.js
function parseSitemap(xml) {
  const s = String(xml ?? "");
  const locs = [...s.matchAll(/<loc>\s*([\s\S]*?)\s*<\/loc>/gi)].map((m) => decode(m[1].replace(/^<!\[CDATA\[|\]\]>$/g, "").trim()));
  const isIndex = /<sitemapindex\b/i.test(s);
  const lastmods = (s.match(/<lastmod>/gi) || []).length;
  return { isIndex, locs, lastmods };
}
async function loadSitemap(origin, robotsSitemaps = [], { limit = 5e3, timeoutMs = 15e3 } = {}) {
  const tried = [];
  const candidates = [.../* @__PURE__ */ new Set([...robotsSitemaps, `${origin}/sitemap.xml`, `${origin}/sitemap_index.xml`])].slice(0, 5);
  for (const url of candidates) {
    const res = await get(url, { timeoutMs, accept: "application/xml,text/xml,*/*;q=0.5" });
    tried.push({ url, status: res.status });
    if (!res.ok || !/<(urlset|sitemapindex)\b/i.test(res.body || "")) continue;
    const top = parseSitemap(res.body);
    if (!top.isIndex) return { found: url, fromRobots: robotsSitemaps.includes(url), pages: top.locs.slice(0, limit), lastmods: top.lastmods, tried };
    const pages = [];
    let lastmods = 0;
    for (const child of top.locs.slice(0, 3)) {
      const c = await get(child, { timeoutMs, accept: "application/xml,text/xml,*/*;q=0.5" });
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
function samplePages(pages, origin, homeUrl, n) {
  const out = [];
  if (n <= 0) return out;
  const seenSection = /* @__PURE__ */ new Set();
  const home = new URL(homeUrl).pathname;
  const usable = pages.filter((p) => {
    try {
      const u = new URL(p);
      return u.origin === origin && u.pathname !== home && !/\.(pdf|jpe?g|png|gif|webp|svg|zip|xml|txt|mp4)$/i.test(u.pathname) && // Boilerplate pages don't show how the site's real content is built.
      !/(^|\/)(legal|privacy|terms|tos|cookies?|cookie-policy|gdpr|imprint|impressum|login|log-in|signin|sign-in|signup|sign-up|register|cart|checkout|account|search|tag|tags|author|page)(\/|$|-|\.)/i.test(u.pathname);
    } catch {
      return false;
    }
  });
  for (const p of usable) {
    const sec = new URL(p).pathname.split("/").filter(Boolean)[0] || "";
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

// src/audit.js
var GROUPS = {
  reach: "Can AI reach it?",
  read: "Can AI read it?",
  understand: "Can AI understand it?"
};
function normalizeUrl(input, { allowPrivate = false } = {}) {
  let s = String(input ?? "").trim();
  if (!s) throw new Error("Give a website address, such as example.com");
  if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  const u = new URL(s);
  if (!/^https?:$/.test(u.protocol)) throw new Error("Only http and https addresses can be checked.");
  if (!allowPrivate && isPrivateHost(u.hostname)) throw new Error("That address is not a public website.");
  u.hash = "";
  return u.href;
}
function isPrivateHost(h2) {
  const host2 = h2.toLowerCase().replace(/^\[|\]$/g, "");
  if (host2 === "localhost" || host2.endsWith(".localhost") || host2.endsWith(".local") || host2.endsWith(".internal")) return true;
  if (/^(127\.|10\.|0\.|169\.254\.|192\.168\.)/.test(host2)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host2)) return true;
  if (host2.includes(":")) return host2 === "::1" || /^(fc|fd|fe80)/.test(host2);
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
    })
  );
  return out;
}
var groupBy = (arr, key) => {
  const m = /* @__PURE__ */ new Map();
  for (const x of arr) {
    const k = key(x);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(x);
  }
  return m;
};
var listJoin = (a) => a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`;
var pct = (x) => `${Math.round(x * 100)}%`;
var plural = (n, w, p = w + "s") => `${n} ${n === 1 ? w : p}`;
function check(id, group, title, weight, fraction, detail, fix = null, extra = {}) {
  let status;
  if (fraction === null) status = "skip";
  else if (extra.forceFail) status = "fail";
  else if (fraction >= 0.999) status = "pass";
  else if (fraction >= 0.5) status = "warn";
  else status = "fail";
  delete extra.forceFail;
  return { ...extra, id, group, title, weight, fraction, status, detail, fix };
}
function noindexOf(page) {
  const sources = [page.analysis?.robotsMeta || "", page.res?.headers?.["x-robots-tag"] || ""].join(", ").toLowerCase();
  return {
    noindex: /\b(noindex|none)\b/.test(sources),
    nosnippet: /\bnosnippet\b/.test(sources) || /max-snippet\s*:\s*0\b/.test(sources),
    raw: sources.replace(/^[,\s]+|[,\s]+$/g, "")
  };
}
async function audit(input, { pages: pageCount = 5, render = null, timeoutMs = 15e3, onProgress = () => {
}, allowPrivate = false } = {}) {
  const startUrl = normalizeUrl(input, { allowPrivate });
  onProgress("Fetching the page");
  const home = await get(startUrl, { timeoutMs });
  if (!home.status) {
    const why = home.error === "timeout" ? "it did not answer within 15 seconds" : `the connection failed (${home.detail || home.error})`;
    throw new Error(`Could not reach ${startUrl}: ${why}.`);
  }
  const finalUrl = home.url;
  const origin = new URL(finalUrl).origin;
  const homePath = new URL(finalUrl).pathname + new URL(finalUrl).search;
  onProgress("Reading robots.txt, sitemap and llms.txt");
  const probePath = `/ai-ready-check-${Math.random().toString(36).slice(2, 10)}-not-a-real-page`;
  const [robotsRes, llmsRes, llmsFullRes, probeRes] = await Promise.all([
    get(`${origin}/robots.txt`, { timeoutMs, accept: "text/plain,*/*;q=0.5" }),
    get(`${origin}/llms.txt`, { timeoutMs, accept: "text/plain,text/markdown,*/*;q=0.5" }),
    get(`${origin}/llms-full.txt`, { timeoutMs, accept: "text/plain,text/markdown,*/*;q=0.5" }),
    get(`${origin}${probePath}`, { timeoutMs })
  ]);
  const robotsIsText = robotsRes.ok && !/<html\b/i.test((robotsRes.body || "").slice(0, 500));
  const robots = parseRobots(robotsIsText ? robotsRes.body : "");
  const robotsServerError = robotsRes.status >= 500 || robotsRes.status === 0;
  const sitemap = await loadSitemap(origin, robots.sitemaps.filter((s) => /^https?:\/\//i.test(s)), { timeoutMs });
  onProgress("Asking for the page as each AI crawler");
  const fetchers = BOTS.filter((b) => b.fetches && !b.verifiedByIp);
  const botRes = await pool(fetchers, 4, (b) => get(finalUrl, { ua: b.ua, timeoutMs }));
  const sampleUrls = samplePages(sitemap.pages, origin, finalUrl, Math.max(0, pageCount - 1));
  onProgress(`Reading ${plural(sampleUrls.length + 1, "page")}`);
  const sampleRes = await pool(sampleUrls, 3, (u) => get(u, { timeoutMs }));
  const pages = [{ url: finalUrl, res: home }, ...sampleUrls.map((u, i) => ({ url: u, res: sampleRes[i] }))].filter((p) => p.res.ok && !challengeSign(p.res) && /html/i.test(p.res.headers?.["content-type"] || "text/html")).map((p) => ({ ...p, analysis: analyzeHtml(p.res.body, p.url) }));
  const homeBlocked = challengeSign(home) || !home.ok;
  const homePage = pages[0]?.url === finalUrl ? pages[0] : null;
  let rendered = null;
  if (render && homePage) {
    onProgress("Loading the page in your browser to compare");
    const r = await render(finalUrl);
    if (r.ok) rendered = { text: visibleText(r.html), words: wordCount(visibleText(r.html)) };
    else rendered = { error: r.error };
  }
  const checks = [];
  {
    const rows = ANSWER_BOTS.map((b) => {
      const r = robotsServerError ? { allowed: false, rule: { path: "(robots.txt error)" } } : isAllowed(robots, b.token, homePath);
      const sections = robotsServerError ? [] : pages.slice(1).filter((p) => !isAllowed(robots, b.token, new URL(p.url).pathname).allowed).map((p) => new URL(p.url).pathname);
      return { bot: b, allowed: r.allowed, rule: r.rule, sections };
    });
    const credits = engineCredits(Object.fromEntries(rows.map((r) => [r.bot.token, r.allowed ? r.sections.length ? 0.75 : 1 : 0])));
    const lostKey = Object.values(credits).filter((e) => e.key && e.searchBlocked).map((e) => e.name);
    const blocked = rows.filter((r) => !r.allowed);
    const partial = rows.filter((r) => r.allowed && r.sections.length);
    let detail;
    if (robotsServerError) detail = `robots.txt answered with ${robotsRes.status || "no response"}. Crawlers treat that as "keep out of the whole site".`;
    else if (!blocked.length && !partial.length) detail = `All ${ANSWER_BOTS.length} AI search and answer crawlers are allowed in robots.txt.`;
    else {
      const parts = [];
      if (blocked.length) parts.push(`Blocked: ${blocked.map((r) => `${r.bot.token} (${r.bot.owner})`).join(", ")}.`);
      if (partial.length) parts.push(`Blocked on some pages: ${partial.map((r) => `${r.bot.token} on ${r.sections.slice(0, 2).join(", ")}`).join("; ")}.`);
      detail = parts.join(" ");
    }
    const fix = blocked.length || partial.length || robotsServerError ? {
      text: robotsServerError ? "Make /robots.txt return 200 (or 404 if you have none). A server error tells every crawler to stay out." : `Allow the AI search crawlers you want to be cited by. Add this to robots.txt above your other rules${blocked.some((r) => r.rule?.path === "/") ? ', and remove the "Disallow: /" lines for these bots' : ""}:`,
      snippet: robotsServerError ? null : [...blocked, ...partial].map((r) => `User-agent: ${r.bot.token}
Allow: /`).join("\n\n")
    } : null;
    if (lostKey.length && !robotsServerError) detail = `Invisible to ${listJoin(lostKey)} search. ` + detail;
    checks.push(check("robots-answer-bots", "reach", "AI search crawlers allowed in robots.txt", 15, robotsServerError ? 0 : engineScore(credits), detail, fix, { forceFail: robotsServerError || lostKey.length > 0, blockedEngines: lostKey, rows: rows.map((r) => ({ token: r.bot.token, owner: r.bot.owner, role: r.bot.role, allowed: r.allowed && !r.sections.length, partial: r.allowed && r.sections.length > 0, rule: r.rule ? `${r.rule.allow ? "Allow" : "Disallow"}: ${r.rule.path}` : null })) }));
  }
  {
    const baseWords = homePage ? homePage.analysis.words : 0;
    const results = fetchers.map((b, i) => {
      const r = botRes[i];
      const sign = challengeSign(r);
      const words = r.ok ? wordCount(visibleText(r.body)) : 0;
      let blocked = null;
      if (!r.status) blocked = r.error === "timeout" ? "no answer (timed out)" : "connection refused";
      else if (sign) blocked = sign;
      else if ([401, 403, 406, 429, 451, 503].includes(r.status)) blocked = `HTTP ${r.status}`;
      else if (!r.ok) blocked = `HTTP ${r.status}`;
      else if (baseWords >= 80 && words < baseWords * 0.25) blocked = `a much shorter page (${words} words vs ${baseWords})`;
      return { bot: b, status: r.status, blocked };
    });
    const answer = results.filter((r) => r.bot.role !== "training");
    let fraction;
    let detail;
    let fix = null;
    let fwKeyLost = [];
    if (homeBlocked) {
      fraction = null;
      detail = `The site also refused a normal browser request (${challengeSign(home) || "HTTP " + home.status}), so this test couldn't tell bots apart. Run it from your own computer, or check your firewall's bot settings by hand.`;
    } else {
      const bad = answer.filter((r) => r.blocked);
      const credits = engineCredits(Object.fromEntries(answer.map((r) => [r.bot.token, r.blocked ? 0 : 1])));
      fraction = engineScore(credits);
      fwKeyLost = Object.values(credits).filter((e) => e.key && e.searchBlocked).map((e) => e.name);
      detail = bad.length ? `When we asked as ${bad.map((r) => `${r.bot.token} (got ${r.blocked})`).join(", ")}, the site did not serve the page. A browser got it fine.` : `The page loads for all ${answer.length} AI answer crawlers we tried, the same as for a browser.`;
      if (fwKeyLost.length) detail = `Your firewall keeps ${listJoin(fwKeyLost)} search out. ` + detail;
      if (bad.length)
        fix = {
          text: `Your firewall, bot protection or hosting blocks these crawlers even if robots.txt allows them. In your CDN or host's bot settings, allow "AI search" / "verified bots", or add an exception for the user agents above. Then re-run this check.`
        };
    }
    const trainingBlocked = results.filter((r) => r.bot.role === "training" && r.blocked).map((r) => r.bot.token);
    checks.push(check("firewall", "reach", "Firewall lets AI crawlers in", 15, fraction, detail, fix, { forceFail: fwKeyLost.length > 0, blockedEngines: fwKeyLost, rows: results.map((r) => ({ token: r.bot.token, role: r.bot.role, status: r.status, blocked: r.blocked })), trainingBlocked, note: "This sends the request with each crawler's name. Some firewalls also check the crawler's network address, so a pass here is a good sign, not a guarantee." }));
  }
  {
    const flagged = pages.map((p) => ({ url: p.url, ...noindexOf(p) })).filter((p) => p.noindex || p.nosnippet);
    const homeFlag = flagged.find((p) => p.url === finalUrl);
    const fraction = homeFlag?.noindex ? 0 : flagged.length ? 1 - flagged.length / Math.max(1, pages.length) : 1;
    checks.push(
      check(
        "noindex",
        "reach",
        "Pages allowed in search and snippets",
        5,
        pages.length ? fraction : null,
        flagged.length ? `${flagged.map((p) => `${new URL(p.url).pathname} has "${p.raw}"`).join("; ")}. noindex keeps a page out of search indexes, and nosnippet stops AI answers from quoting it.` : "No noindex or nosnippet found on the pages checked.",
        flagged.length ? { text: "Remove noindex / nosnippet from pages you want AI answers to use (meta robots tag or X-Robots-Tag header)." } : null
      )
    );
  }
  {
    let fraction;
    let detail;
    let fix = null;
    if (robotsRes.status === 200 && robotsIsText) {
      fraction = 1;
      detail = `robots.txt found (${plural(robots.groups.length, "rule group")}${robots.sitemaps.length ? ", lists your sitemap" : ""}).`;
      if (!robots.sitemaps.length) {
        fraction = 0.75;
        detail += " It does not list your sitemap.";
        fix = { text: "Add your sitemap to robots.txt so every crawler finds all your pages:", snippet: `Sitemap: ${sitemap.found || origin + "/sitemap.xml"}` };
      }
    } else if (robotsRes.status === 200) {
      fraction = 0.5;
      detail = "/robots.txt returns a web page instead of a text file, so crawlers ignore it.";
      fix = { text: "Serve a plain-text robots.txt at /robots.txt." };
    } else if (robotsRes.status >= 400 && robotsRes.status < 500) {
      fraction = 1;
      detail = `No robots.txt (HTTP ${robotsRes.status}). That's fine: crawlers treat it as "everything allowed".`;
    } else {
      fraction = 0;
      detail = `/robots.txt answered with ${robotsRes.status || robotsRes.error}. Crawlers treat a server error as "stay out of the whole site".`;
      fix = { text: "Make /robots.txt return 200 or 404, never a server error." };
    }
    checks.push(check("robots-health", "reach", "robots.txt works", 5, fraction, detail, fix));
  }
  {
    let fraction = null;
    let detail = "Could not read any page.";
    let fix = null;
    const per = pages.map((p) => {
      const a = p.analysis;
      const f = a.words >= 250 ? 1 : a.words >= 80 ? 0.6 : 0;
      return { url: p.url, words: a.words, f, shell: a.shellRoot, jsNotice: a.jsNotice };
    });
    let cov = null;
    if (rendered?.words && homePage) {
      cov = coverage(homePage.analysis.text, rendered.text);
      if (rendered.words < 30) cov = null;
    }
    if (per.length) {
      const avg = per.reduce((s, p) => s + p.f, 0) / per.length;
      const covScore = cov === null ? null : cov >= 0.7 ? 1 : cov >= 0.3 ? 0.5 : 0;
      fraction = covScore === null ? avg : covScore * 0.6 + avg * 0.4;
      const hp = per[0];
      const thin = per.filter((p) => p.f < 1);
      const parts = [];
      if (cov !== null) parts.push(`Without JavaScript, AI crawlers see ${pct(cov)} of the words a person sees on your home page (${hp.words} of about ${rendered.words}).`);
      else parts.push(`Your home page has ${hp.words} words in its raw HTML, which is what most AI crawlers read (they don't run JavaScript).`);
      if (hp.shell) parts.push("The page is an empty app shell that JavaScript fills in.");
      if (hp.jsNotice) parts.push('It shows a "please enable JavaScript" message to crawlers.');
      if (thin.length && per.length > 1) parts.push(`${thin.length} of ${per.length} pages checked have little text without JavaScript: ${thin.slice(0, 3).map((p) => `${new URL(p.url).pathname} (${p.words})`).join(", ")}.`);
      detail = parts.join(" ");
      if (fraction < 0.999)
        fix = {
          text: "Send your main content in the HTML itself: turn on server-side rendering or static pre-rendering for these pages (most frameworks have a switch for it), or use a pre-render service for crawlers. Check by opening the page with JavaScript turned off."
        };
    }
    checks.push(check("raw-content", "read", "Content readable without JavaScript", 15, fraction, detail, fix, { perPage: per, coverage: cov, renderedWords: rendered?.words ?? null, rendered: Boolean(rendered?.words) }));
  }
  {
    const per = pages.map((p) => {
      const a = p.analysis;
      const miss = [];
      if (!a.title) miss.push("title");
      if (!a.description) miss.push("meta description");
      if (!a.h1s.length) miss.push("H1 heading");
      return { url: p.url, miss };
    });
    const fraction = per.length ? per.reduce((s, p) => s + (3 - p.miss.length) / 3, 0) / per.length : null;
    const bad = per.filter((p) => p.miss.length);
    checks.push(
      check(
        "basics",
        "read",
        "Title, description and H1 in the HTML",
        5,
        fraction,
        bad.length ? [...groupBy(bad, (p) => p.miss.join(", no "))].map(([miss, ps]) => `${ps.length === per.length && ps.length > 1 ? `All ${ps.length} pages` : ps.slice(0, 3).map((p) => new URL(p.url).pathname).join(", ") + (ps.length > 3 ? ` and ${ps.length - 3} more` : "")}: no ${miss}`).join("; ") + "." : `All ${plural(per.length, "page")} checked have a title, a meta description and an H1 in the raw HTML.`,
        bad.length ? { text: "Give every page a unique <title>, a meta description that says what the page answers, and one <h1>, in the HTML the server sends." } : null
      )
    );
  }
  {
    const n = homePage ? homePage.analysis.internalLinks.length : 0;
    const fraction = homePage ? n >= 10 ? 1 : n >= 3 ? 0.5 : 0 : null;
    checks.push(
      check(
        "links",
        "read",
        "Links crawlers can follow",
        5,
        fraction,
        homePage ? `The home page's raw HTML has ${plural(n, "link")} to other pages on your site.${n < 10 ? " Crawlers that don't run JavaScript find your other pages through these links (and your sitemap)." : ""}` : "Could not read the home page.",
        fraction !== null && fraction < 1 ? { text: 'Use real <a href="/page"> links for your menu and key pages, not buttons or click handlers.' } : null,
        { count: n }
      )
    );
  }
  {
    const ms = home.ms;
    const hops = home.chain.length;
    const big = home.bytes > 25e5;
    let fraction = ms <= 1500 ? 1 : ms <= 4e3 ? 0.5 : 0;
    if (hops > 2 || big) fraction = Math.min(fraction, 0.5);
    const parts = [`The home page took ${(ms / 1e3).toFixed(1)}s to download${hops ? ` after ${plural(hops, "redirect")}` : ""} (${home.bytes < 1024 ? "under 1" : Math.round(home.bytes / 1024)} KB).`];
    const host2 = (u) => new URL(u).hostname.replace(/^www\./, "");
    if (host2(startUrl) !== host2(finalUrl)) parts.push(`Note: ${host2(startUrl)} redirected to ${host2(finalUrl)}, so that is what was checked.`);
    if (ms > 4e3) parts.push("Assistants that fetch pages live give up on slow pages.");
    if (big) parts.push("The HTML is very large; some crawlers stop reading partway.");
    if (hops > 2) parts.push("Long redirect chains waste crawl time.");
    checks.push(check("speed", "read", "Fast enough for live fetches", 5, fraction, parts.join(" "), fraction < 1 ? { text: "Cache the HTML at the edge, cut redirect hops to one, and keep HTML under about 1 MB." } : null, { ms, hops, bytes: home.bytes }));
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
      detail = `A made-up URL returns 200 OK (a "soft 404"). AI assistants often invent URLs; when those look like real pages, crawlers index junk and you can't see the broken links.`;
      fix = { text: "Return a real 404 status for pages that don't exist. Then find and redirect the URLs AI assistants invent with Ghost URLs (github.com/aliashes123/ghost-urls)." };
    } else if (!s) {
      fraction = null;
      detail = "The test request for a made-up URL got no answer.";
    } else {
      fraction = 0.5;
      detail = `A made-up URL returns ${s}${probeRes.chain.length ? ` after redirecting to ${probeRes.url}` : ""}. Use 404 (or 410) so crawlers know the page doesn't exist.`;
      fix = { text: "Return 404 for unknown URLs instead of redirecting them all to one page." };
    }
    checks.push(check("real-404", "read", "Missing pages return a real 404", 5, fraction, detail, fix, { httpStatus: s }));
  }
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
    if (allTypes.length) parts.push(`Found schema types: ${allTypes.slice(0, 10).join(", ")}.`);
    if (none.length) parts.push(`${none.length} of ${per.length} pages have no structured data${none.length < per.length ? ` (${none.slice(0, 3).map((p) => new URL(p.url).pathname).join(", ")})` : ""}.`);
    if (errs.length) parts.push(`Broken JSON-LD on ${errs.map((p) => new URL(p.url).pathname).join(", ")}: ${errs[0].errors[0]}.`);
    checks.push(
      check("schema", "understand", "Structured data (schema.org)", 8, fraction, parts.join(" ") || "No pages read.", fraction !== null && fraction < 1 ? { text: "Add JSON-LD that matches what each page shows: Organization on the home page, Product or SoftwareApplication on product pages, Article on posts, FAQPage where you answer questions. Fix any JSON that fails to parse." } : null, { perPage: per.map(({ url, types, errors }) => ({ url, types, errors })) })
    );
  }
  {
    const nodes = pages.flatMap((p) => p.analysis.schemaNodes);
    const ID_TYPES = /^(Organization|Corporation|LocalBusiness|OnlineStore|OnlineBusiness|Person|NGO|EducationalOrganization|MedicalOrganization|Restaurant|Store|ProfessionalService)$/;
    const ids = nodes.filter((n) => [].concat(n["@type"]).some((t) => ID_TYPES.test(String(t))));
    const withSameAs = ids.find((n) => n.sameAs && [].concat(n.sameAs).length);
    const named = ids.find((n) => n.name);
    let fraction;
    let detail;
    if (withSameAs) {
      fraction = 1;
      detail = `Your ${[].concat(withSameAs["@type"])[0]} schema names "${withSameAs.name || "?"}" and links ${plural([].concat(withSameAs.sameAs).length, "profile")} (sameAs), which helps AI match your site to your brand.`;
    } else if (named) {
      fraction = 0.5;
      detail = `Your ${[].concat(named["@type"])[0]} schema names "${named.name}" but has no sameAs links to your official profiles.`;
    } else {
      fraction = 0;
      detail = "No Organization (or Person / LocalBusiness) schema found. AI systems use it to know who runs the site and which profiles are really yours.";
    }
    checks.push(check("identity", "understand", "Brand identity in schema", 4, pages.length ? fraction : null, detail, fraction < 1 ? { text: "Add Organization JSON-LD to the home page with your name, logo, URL and sameAs links to your official profiles.", file: "organization.jsonld" } : null));
  }
  {
    let fraction;
    let detail;
    let fix = null;
    if (sitemap.found && sitemap.pages.length) {
      fraction = 1;
      detail = `Sitemap found at ${sitemap.found}${sitemap.index ? ` (index of ${sitemap.children})` : ""} with ${sitemap.pages.length >= 5e3 ? "5,000+" : sitemap.pages.length.toLocaleString("en-US")} URLs${sitemap.lastmods ? ", with last-modified dates" : ""}.`;
      if (!sitemap.lastmods) {
        fraction = 0.75;
        detail += " It has no <lastmod> dates, so crawlers can't tell what changed.";
        fix = { text: "Add accurate <lastmod> dates to your sitemap so crawlers revisit updated pages first." };
      }
    } else if (sitemap.found) {
      fraction = 0.5;
      detail = `Sitemap at ${sitemap.found} has no page URLs.`;
      fix = { text: "Make sure your sitemap lists your public pages." };
    } else {
      fraction = 0;
      detail = "No XML sitemap found (checked robots.txt, /sitemap.xml and /sitemap_index.xml).";
      fix = { text: "Publish an XML sitemap of your public pages and list it in robots.txt." };
    }
    checks.push(check("sitemap", "understand", "XML sitemap", 5, fraction, detail, fix, { url: sitemap.found, count: sitemap.pages.length }));
  }
  {
    const isText = (r) => r.ok && !/<html\b|<!doctype html/i.test((r.body || "").slice(0, 300)) && (r.body || "").trim().length > 20;
    const has = isText(llmsRes);
    const hasFull = isText(llmsFullRes);
    const looksRight = has && /^#\s+\S/m.test(llmsRes.body);
    checks.push(
      check(
        "llms-txt",
        "understand",
        "llms.txt",
        3,
        has ? looksRight ? 1 : 0.75 : 0.5,
        has ? `llms.txt found${hasFull ? ", plus llms-full.txt" : ""}${looksRight ? "" : `, but it doesn't start with a "# Site name" heading as the format expects`}.` : "No llms.txt. It's a short markdown guide to your site for AI tools. It's optional and cheap, but no major AI search engine has said it uses it, so it counts for little here.",
        has && looksRight ? null : { text: has ? 'Start llms.txt with "# Your site name", then a "> one-line summary", then sections of links.' : "Optional: add /llms.txt, a short markdown guide to your key pages.", file: has ? null : "llms.txt" }
      )
    );
  }
  {
    const per = pages.map((p) => {
      const a = p.analysis;
      let canon = "missing";
      if (a.canonical) {
        try {
          const c = new URL(a.canonical, p.url);
          const self = new URL(p.url);
          if (c.origin !== self.origin) canon = "other-site";
          else if (c.pathname.replace(/\/$/, "") === self.pathname.replace(/\/$/, "")) canon = "self";
          else canon = "other-page";
        } catch {
          canon = "invalid";
        }
      }
      const f = (canon === "self" || canon === "other-page" ? 0.5 : 0) + (a.lang ? 0.5 : 0);
      return { url: p.url, canon, canonical: a.canonical, lang: a.lang, f };
    });
    const fraction = per.length ? per.reduce((s, p) => s + p.f, 0) / per.length : null;
    const issues = [];
    const miss = per.filter((p) => p.canon === "missing");
    const other = per.filter((p) => p.canon === "other-site");
    const noLang = per.filter((p) => !p.lang);
    if (miss.length) issues.push(`no canonical tag on ${plural(miss.length, "page")}`);
    if (other.length) issues.push(`canonical points to another site on ${other.map((p) => new URL(p.url).pathname).join(", ")} (${other[0].canonical})`);
    if (per.some((p) => p.canon === "invalid")) issues.push("an invalid canonical URL");
    if (noLang.length) issues.push(`no lang attribute on ${plural(noLang.length, "page")}`);
    checks.push(
      check("canonical", "understand", "Canonical URL and language", 5, fraction, issues.length ? `Found ${issues.join("; ")}.` : "Every page checked has a canonical URL and a language.", issues.length ? { text: `Add <link rel="canonical" href="(the page's own URL)"> and <html lang="en"> (or your language) to every page.` } : null)
    );
  }
  if (!homePage) {
    for (const c of checks) if (c.status === "skip" && c.id !== "firewall") c.detail = "Skipped: the site refused our requests for its pages, so this could not be checked.";
  }
  const scored = checks.filter((c) => c.status !== "skip");
  const max = scored.reduce((s, c) => s + c.weight, 0);
  const got = scored.reduce((s, c) => s + c.weight * c.fraction, 0);
  const score = max ? Math.round(got / max * 100) : 0;
  const groups = Object.fromEntries(
    Object.keys(GROUPS).map((g) => {
      const cs = scored.filter((c) => c.group === g);
      const m = cs.reduce((s, c) => s + c.weight, 0);
      return [g, m ? Math.round(cs.reduce((s, c) => s + c.weight * c.fraction, 0) / m * 100) : null];
    })
  );
  const fixes = scored.filter((c) => c.fix && c.fraction < 0.999).map((c) => ({ id: c.id, title: c.title, lost: Math.round(c.weight * (1 - c.fraction) * 10) / 10, severity: c.status === "fail" && c.group === "reach" ? 2 : c.status === "fail" ? 1 : 0, blocks: c.blockedEngines?.length ? c.blockedEngines : null, ...c.fix })).sort((a, b) => b.severity - a.severity || b.lost - a.lost);
  const blockedEngines = [...new Set(checks.filter((c) => c.blockedEngines).flatMap((c) => c.blockedEngines))];
  let gradeText = grade(score);
  if (blockedEngines.length && score >= 90) gradeText = grade(89);
  if (!homePage) gradeText = "Partial check";
  const signals = parseSignals(robots.signals);
  const training = TRAINING_BOTS.map((b) => ({ token: b.token, owner: b.owner, allowedInRobots: robotsServerError ? false : isAllowed(robots, b.token, homePath).allowed }));
  const site = {
    name: guessName(homePage, origin),
    description: homePage?.analysis.description || homePage?.analysis.ogDescription || null,
    logo: homePage?.analysis.ogImage || null
  };
  return {
    tool: "ai-ready-check",
    version: "0.1.0",
    checkedAt: (/* @__PURE__ */ new Date()).toISOString(),
    url: finalUrl,
    origin,
    score,
    grade: gradeText,
    blockedEngines,
    groups,
    checks,
    fixes,
    pagesChecked: pages.map((p) => p.url),
    partial: !homePage ? `The site refused our requests for its pages (${challengeSign(home) || "HTTP " + home.status}), so only the robots.txt, sitemap and 404 checks ran. Run the check from your own computer, or allow it in your firewall, for a full result.` : null,
    rendered: Boolean(rendered?.words),
    training,
    contentSignals: Object.keys(signals).length ? signals : null,
    sitemapPages: sitemap.pages.slice(0, 200),
    site
  };
}
function grade(score) {
  if (score >= 90) return "Ready for AI search";
  if (score >= 75) return "Mostly ready";
  if (score >= 50) return "Needs work";
  return "Hard for AI to use";
}
function guessName(page, origin) {
  const a = page?.analysis;
  const named = a?.schemaNodes.find((n) => /Organization|WebSite|Corporation|LocalBusiness/.test([].concat(n["@type"]).join(" ")) && typeof n.name === "string");
  if (named) return named.name;
  if (a?.siteName) return a.siteName;
  if (a?.title) {
    const parts = a.title.split(/\s[|\-–—:·]\s/);
    return (parts.length > 1 ? parts[parts.length - 1] : parts[0]).trim();
  }
  return new URL(origin).hostname.replace(/^www\./, "");
}

// src/report.js
var host = (u) => new URL(u).hostname.replace(/^www\./, "");
var ICON = { pass: "\u2705", warn: "\u26A0\uFE0F", fail: "\u274C", skip: "\u2796" };
function headline(r) {
  if (r.partial) return `${host(r.url)} blocked our page requests, so only part of the check ran: ${r.score}/100 on robots.txt, sitemap and 404 checks.`;
  const top = r.fixes[0];
  const blocked = r.blockedEngines?.length ? ` Turned away: ${r.blockedEngines.join(", ")} search.` : "";
  return `${host(r.url)} scores ${r.score}/100 for AI search readiness (${r.grade}).${blocked}${top ? ` Biggest fix: ${top.title}.` : " Nothing important to fix."}`;
}
function summary(r) {
  const lines = [headline(r), ""];
  if (r.partial) lines.push(`Note: ${r.partial}`, "");
  for (const [g, label] of Object.entries(GROUPS)) lines.push(`${label} ${r.groups[g] ?? "-"}/100`);
  lines.push("");
  for (const c of r.checks) lines.push(`${ICON[c.status]} ${c.title}: ${c.detail}`);
  if (r.fixes.length) {
    lines.push("", "Fix first:");
    r.fixes.slice(0, 3).forEach((f, i) => lines.push(`${i + 1}. ${f.title} (+${f.lost} pts): ${f.text}`));
  }
  return lines.join("\n");
}
function markdown(r, { files = [] } = {}) {
  const L = [];
  L.push(`# AI readiness: ${host(r.url)}`, "");
  L.push(`**${r.score}/100, ${r.grade}.** Checked ${r.pagesChecked.length} page${r.pagesChecked.length === 1 ? "" : "s"} on ${r.checkedAt.slice(0, 10)}${r.rendered ? ", compared with a real browser" : ""}.`, "");
  if (r.partial) L.push(`> ${r.partial}`, "");
  L.push("| Area | Score |", "|---|---:|");
  for (const [g, label] of Object.entries(GROUPS)) L.push(`| ${label} | ${r.groups[g] ?? "-"} |`);
  L.push("");
  if (r.fixes.length) {
    L.push("## Fix these first", "");
    r.fixes.forEach((f, i) => {
      L.push(`${i + 1}. **${f.title}** (${f.blocks ? `hides you from ${f.blocks.join(", ")}` : `up to +${f.lost} points`}). ${f.text}${f.file && files.includes("fixes/" + f.file) ? ` Draft: \`fixes/${f.file}\`.` : ""}`);
      if (f.snippet) L.push("", "```", f.snippet, "```", "");
    });
    L.push("");
  }
  L.push("## All checks", "");
  for (const [g, label] of Object.entries(GROUPS)) {
    L.push(`### ${label}`, "");
    for (const c of r.checks.filter((x) => x.group === g)) L.push(`- ${ICON[c.status]} **${c.title}**: ${c.detail}`);
    L.push("");
  }
  const crawlers = r.checks.find((c) => c.id === "robots-answer-bots")?.rows || [];
  const fw = Object.fromEntries((r.checks.find((c) => c.id === "firewall")?.rows || []).map((x) => [x.token, x]));
  L.push("## Crawler by crawler", "", "| Crawler | Used for | robots.txt | Page served |", "|---|---|---|---|");
  for (const b of crawlers) {
    const f = fw[b.token];
    L.push(`| ${b.token} | ${b.owner} (${b.role === "user" ? "live fetch" : "search"}) | ${b.allowed ? "allowed" : b.partial ? "some pages blocked" : "blocked"} | ${f ? f.blocked ? `no: ${f.blocked}` : "yes" : "not tested (checked by IP)"} |`);
  }
  L.push("");
  L.push("Training crawlers (your choice, not scored): " + r.training.map((t) => `${t.token} ${t.allowedInRobots ? "allowed" : "blocked"}`).join(", ") + ".");
  if (r.contentSignals) L.push("", `Content signals in robots.txt: ${Object.entries(r.contentSignals).map(([k, v]) => `${k}=${v}`).join(", ")}.`);
  if (files.length) L.push("", `Draft fix files: ${files.join(", ")}.`);
  L.push("", "---", "This check shows whether AI *can* read your site. Whether ChatGPT, Gemini, Perplexity and Google AI Mode actually *name* your brand is a different question: track that at [hibrandy.com](https://hibrandy.com).", "", "Made with [AI Readiness Check](https://github.com/aliashes123/ai-ready-check), free and open source.");
  return L.join("\n") + "\n";
}
function h(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
function ring(score) {
  const r = 54;
  const c = 2 * Math.PI * r;
  const color = score >= 75 ? "#6d28d9" : score >= 50 ? "#f97316" : "#0b0b0f";
  return `<svg width="140" height="140" viewBox="0 0 140 140" role="img" aria-label="Score ${score} of 100"><circle cx="70" cy="70" r="${r}" fill="none" stroke="#eee9fb" stroke-width="14"/><circle cx="70" cy="70" r="${r}" fill="none" stroke="${color}" stroke-width="14" stroke-linecap="round" stroke-dasharray="${(score / 100 * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 70 70)"/><text x="70" y="78" text-anchor="middle" font-size="38" font-weight="800" fill="#0b0b0f">${score}</text></svg>`;
}
function html(r) {
  const groupBars = Object.entries(GROUPS).map(([g, label]) => {
    const v = r.groups[g] ?? 0;
    return `<div class="g"><div class="gl"><span>${h(label)}</span><b>${r.groups[g] ?? "-"}</b></div><div class="bar"><i style="width:${v}%;background:${v >= 75 ? "var(--purple)" : v >= 50 ? "var(--orange)" : "var(--ink)"}"></i></div></div>`;
  }).join("");
  const fixes = r.fixes.slice(0, 5).map((f, i) => `<li><div class="fx"><b>${i + 1}. ${h(f.title)}</b><span class="pts">${f.blocks ? `Hides you from ${h(f.blocks.join(", "))}` : `+${f.lost} pts`}</span></div><p>${h(f.text)}</p>${f.snippet ? `<pre>${h(f.snippet)}</pre>` : ""}</li>`).join("");
  const checks = Object.entries(GROUPS).map(([g, label]) => `<h3>${h(label)}</h3><ul class="checks">${r.checks.filter((c) => c.group === g).map((c) => `<li class="${c.status}"><span class="dot"></span><div><b>${h(c.title)}</b><p>${h(c.detail)}</p></div></li>`).join("")}</ul>`).join("");
  const crawlers = r.checks.find((c) => c.id === "robots-answer-bots")?.rows || [];
  const fw = Object.fromEntries((r.checks.find((c) => c.id === "firewall")?.rows || []).map((x) => [x.token, x]));
  const rows = crawlers.map((b) => {
    const f = fw[b.token];
    const rob = b.allowed ? '<span class="ok">allowed</span>' : b.partial ? '<span class="mid">partly</span>' : '<span class="no">blocked</span>';
    const srv = f ? f.blocked ? `<span class="no">${h(f.blocked)}</span>` : '<span class="ok">served</span>' : '<span class="na">checked by IP</span>';
    return `<tr><td><b>${h(b.token)}</b></td><td>${h(b.owner)}</td><td>${rob}</td><td>${srv}</td></tr>`;
  }).join("");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>AI readiness: ${h(host(r.url))} scores ${r.score}/100</title>
<style>
:root{--ink:#0b0b0f;--muted:#5d5d6b;--line:#ebe8f3;--purple:#6d28d9;--orange:#f97316;--soft:#f6f3ff}
*{box-sizing:border-box}body{margin:0;font:15px/1.55 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--ink);background:#fff}
.wrap{max-width:880px;margin:0 auto;padding:32px 20px 48px}
.top{display:flex;gap:28px;align-items:center;border:1px solid var(--line);border-radius:20px;padding:24px 28px;background:linear-gradient(135deg,#fff 0%,var(--soft) 100%)}
.eyebrow{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--purple);font-weight:700}
h1{margin:4px 0 6px;font-size:28px;line-height:1.2}.grade{display:inline-block;padding:3px 10px;border-radius:999px;background:var(--ink);color:#fff;font-size:13px;font-weight:600}
.meta{color:var(--muted);font-size:13px;margin-top:8px}
.groups{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin:22px 0}
.g{border:1px solid var(--line);border-radius:14px;padding:12px 14px}.gl{display:flex;justify-content:space-between;font-size:13px;color:var(--muted)}.gl b{color:var(--ink);font-size:18px}
.bar{height:8px;border-radius:9px;background:#f1eef8;margin-top:8px;overflow:hidden}.bar i{display:block;height:100%;border-radius:9px}
h2{font-size:19px;margin:28px 0 10px}h3{font-size:15px;margin:20px 0 8px;color:var(--purple)}
ol.fixes{list-style:none;padding:0;margin:0}ol.fixes li{border:1px solid var(--line);border-left:4px solid var(--orange);border-radius:12px;padding:12px 16px;margin-bottom:10px}
.fx{display:flex;justify-content:space-between;gap:12px}.pts{color:var(--orange);font-weight:800;white-space:nowrap}ol.fixes p{margin:6px 0 0;color:#33333d}
pre{background:var(--ink);color:#fff;border-radius:10px;padding:10px 12px;font-size:12.5px;overflow:auto;margin:10px 0 0}
ul.checks{list-style:none;padding:0;margin:0}ul.checks li{display:flex;gap:12px;padding:10px 0;border-bottom:1px solid var(--line)}ul.checks p{margin:2px 0 0;color:#3f3f4a;font-size:14px}
.dot{flex:0 0 12px;height:12px;border-radius:50%;margin-top:5px}.pass .dot{background:var(--purple)}.warn .dot{background:var(--orange)}.fail .dot{background:var(--ink)}.skip .dot{background:#cfcbd9}
table{width:100%;border-collapse:collapse;font-size:13.5px}td,th{text-align:left;padding:8px 6px;border-bottom:1px solid var(--line)}th{color:var(--muted);font-weight:600}
.ok{color:var(--purple);font-weight:600}.mid{color:var(--orange);font-weight:600}.no{color:var(--ink);font-weight:700;text-decoration:underline;text-decoration-color:var(--orange)}.na{color:var(--muted)}
.cta{margin-top:30px;border-radius:16px;background:var(--ink);color:#fff;padding:18px 22px}.cta a{color:#fdba74;font-weight:700}
.partial{border:1px solid var(--orange);background:#fff7ed;border-radius:12px;padding:10px 14px;margin-top:16px}.foot{color:var(--muted);font-size:12.5px;margin-top:16px}
@media(max-width:640px){.top{flex-direction:column;text-align:center}.groups{grid-template-columns:1fr}}
</style></head><body><div class="wrap">
<div class="top">${ring(r.score)}<div><div class="eyebrow">AI Readiness Check</div><h1>${h(host(r.url))}</h1><span class="grade">${h(r.grade)}</span><div class="meta">${r.pagesChecked.length} page${r.pagesChecked.length === 1 ? "" : "s"} checked \xB7 ${h(r.checkedAt.slice(0, 10))}${r.rendered ? " \xB7 compared with a real browser" : ""}</div></div></div>
${r.partial ? `<p class="partial">${h(r.partial)}</p>` : ""}<div class="groups">${groupBars}</div>
${fixes ? `<h2>Fix these first</h2><ol class="fixes">${fixes}</ol>` : "<h2>Nothing important to fix</h2>"}
<h2>All checks</h2>${checks}
<h2>AI crawlers</h2><table><thead><tr><th>Crawler</th><th>Used for</th><th>robots.txt</th><th>Page</th></tr></thead><tbody>${rows}</tbody></table>
<p class="foot">Training crawlers (your choice, not scored): ${r.training.map((t) => `${h(t.token)} ${t.allowedInRobots ? "allowed" : "blocked"}`).join(" \xB7 ")}</p>
<div class="cta">This shows whether AI <i>can</i> read your site. To see whether ChatGPT, Gemini, Perplexity and Google AI Mode actually <i>name</i> your brand, track it at <a href="https://hibrandy.com">hibrandy.com</a>.</div>
<p class="foot">Made with AI Readiness Check, free and open source: github.com/aliashes123/ai-ready-check</p>
</div></body></html>`;
}
function compact(r, { maxFixes = 4, drafts = {} } = {}) {
  const L = [headline(r)];
  if (r.partial) L.push(`Note: ${r.partial}`);
  L.push(Object.entries(GROUPS).map(([g, label]) => `${label} ${r.groups[g] ?? "-"}/100`).join(" \xB7 "));
  const issues = r.checks.filter((c) => c.status === "fail" || c.status === "warn");
  if (issues.length) {
    L.push("", "Issues:");
    for (const c of issues) L.push(`- ${c.status === "fail" ? "FAIL" : "WARN"} ${c.title}: ${c.detail}`);
  }
  if (r.fixes.length) {
    L.push("", "Fix first:");
    r.fixes.slice(0, maxFixes).forEach((f, i) => {
      L.push(`${i + 1}. ${f.title} (${f.blocks ? `hides the site from ${f.blocks.join(", ")}` : `up to +${f.lost} points`}): ${f.text}${drafts[f.id] ? ` ${drafts[f.id]}` : ""}`);
      if (f.snippet) L.push("```", f.snippet, "```");
    });
  }
  const passed = r.checks.filter((c) => c.status === "pass").map((c) => c.title);
  if (passed.length) L.push("", `Passed: ${passed.join("; ")}.`);
  return L.join("\n");
}

// src/fixes.js
function titleFromPath(path) {
  const last = decodeURIComponent(path.replace(/\/$/, "").split("/").pop() || "").replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").trim();
  if (!last) return "Home";
  const ACR = /* @__PURE__ */ new Set(["ai", "api", "faq", "faqs", "seo", "ui", "ux", "crm", "sdk", "cli", "pdf", "llm", "aeo", "geo", "b2b", "hr", "uk", "eu"]);
  const words = last.split(" ").map((w) => ACR.has(w.toLowerCase()) ? w.toUpperCase() : w);
  const t = words.join(" ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}
function llmsTxt(result) {
  const { site, origin, sitemapPages } = result;
  const bySection = /* @__PURE__ */ new Map();
  for (const u of sitemapPages.slice(0, 150)) {
    let p;
    try {
      p = new URL(u);
    } catch {
      continue;
    }
    if (p.origin !== origin) continue;
    const seg = p.pathname.split("/").filter(Boolean);
    const section = seg.length > 1 ? titleFromPath("/" + seg[0]) : "Pages";
    if (!bySection.has(section)) bySection.set(section, []);
    const list = bySection.get(section);
    if (list.length < 15) list.push(`- [${titleFromPath(p.pathname)}](${u})`);
  }
  const lines = [`# ${site.name}`, "", `> ${site.description || "One sentence on what you do and who it is for."}`, ""];
  lines.push(`<!-- Draft from your sitemap. Rewrite the link names, add a short note after each (": what this page answers"), and drop pages that don't help someone understand your business. -->`, "");
  if (!bySection.size) lines.push("## Pages", "", `- [Home](${origin}/)`, "");
  for (const [section, items] of bySection) lines.push(`## ${section}`, "", ...items, "");
  return lines.join("\n");
}
function organizationJsonLd(result) {
  const { site, origin } = result;
  const data = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: site.name,
    url: origin + "/",
    logo: site.logo || `${origin}/logo.png`,
    description: site.description || "One sentence on what you do.",
    sameAs: ["https://www.linkedin.com/company/YOUR-COMPANY", "https://x.com/YOUR-HANDLE"]
  };
  return `<script type="application/ld+json">
${JSON.stringify(data, null, 2)}
</script>
`;
}
function robotsSnippet(result) {
  const c = result.checks.find((x) => x.id === "robots-answer-bots");
  return c?.fix?.snippet ? `# Let AI search and answer crawlers read the site
${c.fix.snippet}
` : null;
}

// src/render.js
import { existsSync } from "node:fs";
import { execFile } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
var CANDIDATES = {
  win32: [
    `${process.env["PROGRAMFILES"] || "C:\\Program Files"}\\Google\\Chrome\\Application\\chrome.exe`,
    `${process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)"}\\Google\\Chrome\\Application\\chrome.exe`,
    `${process.env["LOCALAPPDATA"] || ""}\\Google\\Chrome\\Application\\chrome.exe`,
    `${process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)"}\\Microsoft\\Edge\\Application\\msedge.exe`,
    `${process.env["PROGRAMFILES"] || "C:\\Program Files"}\\Microsoft\\Edge\\Application\\msedge.exe`
  ],
  darwin: [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"
  ],
  linux: [
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/snap/bin/chromium",
    "/usr/bin/microsoft-edge",
    "/opt/pw-browsers/chromium"
  ]
};
function findBrowser() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  for (const p of CANDIDATES[process.platform] || CANDIDATES.linux) if (p && existsSync(p)) return p;
  return null;
}
function renderPage(url, { browser = findBrowser(), timeoutMs = 45e3 } = {}) {
  if (!browser) return Promise.resolve({ ok: false, error: "no-browser" });
  const args = [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--mute-audio",
    "--no-first-run",
    "--no-default-browser-check",
    `--user-data-dir=${join(tmpdir(), "ai-ready-check-profile")}`,
    "--virtual-time-budget=8000",
    "--dump-dom",
    url
  ];
  if (process.platform === "linux" && process.getuid?.() === 0) args.unshift("--no-sandbox");
  if (process.env.HTTPS_PROXY && process.env.AI_READY_BROWSER_PROXY !== "0") args.unshift(`--proxy-server=${process.env.HTTPS_PROXY}`);
  return new Promise((resolve2) => {
    execFile(browser, args, { timeout: timeoutMs, maxBuffer: 40 * 1024 * 1024, windowsHide: true }, (err, stdout) => {
      if (err && !stdout) return resolve2({ ok: false, error: err.killed ? "timeout" : "failed", detail: String(err.message).slice(0, 200) });
      resolve2({ ok: true, html: String(stdout) });
    });
  });
}

// src/cli.js
var HELP = `AI Readiness Check: can AI search engines find, read and understand your site?

Usage:
  ai-ready-check <url> [options]

Options:
  --pages <n>      Pages to check, the home page plus samples from your sitemap (default 5, max 25)
  --out <dir>      Folder for report.html, report.md, result.json and draft fix files
                   (default: ai-ready-report)
  --no-render      Don't compare with your browser. By default, if Chrome, Edge or
                   Chromium is installed, the home page is also loaded headless to see
                   how much text needs JavaScript.
  --json           Print the full result as JSON (nothing else on stdout)
  --brief          Print only the score, the issues and the fixes (for AI assistants)
  --quiet          Print only the one-line headline
  -h, --help       Show this help

Only your public pages are requested, from your computer. Nothing is sent anywhere else.`;
function parseArgs(argv) {
  const o = { pages: 5, out: "ai-ready-report", render: true, json: false, quiet: false, url: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-h" || a === "--help") o.help = true;
    else if (a === "--pages") o.pages = Number(argv[++i]);
    else if (a === "--out") o.out = argv[++i];
    else if (a === "--no-render") o.render = false;
    else if (a === "--json") o.json = true;
    else if (a === "--quiet") o.quiet = true;
    else if (a === "--brief") o.brief = true;
    else if (a.startsWith("--")) throw new Error(`Unknown option ${a}. Run with --help.`);
    else if (!o.url) o.url = a;
    else throw new Error(`Unexpected argument "${a}".`);
  }
  if (!Number.isInteger(o.pages) || o.pages < 1 || o.pages > 25) throw new Error("--pages must be a whole number from 1 to 25.");
  return o;
}
function draftNotes(files) {
  const n = {};
  if (files.includes("fixes/llms.txt")) n["llms-txt"] = "Draft: fixes/llms.txt.";
  if (files.includes("fixes/organization.jsonld")) n.identity = "Draft: fixes/organization.jsonld.";
  return n;
}
async function main(argv = process.argv.slice(2)) {
  let o;
  try {
    o = parseArgs(argv);
  } catch (e) {
    console.error(e.message);
    return 2;
  }
  if (o.help || !o.url) {
    console.log(HELP);
    return o.url || o.help ? 0 : 2;
  }
  const browser = o.render ? findBrowser() : null;
  const progress = o.json || o.quiet || o.brief ? () => {
  } : (m) => process.stderr.write(`  ${m}...
`);
  let result;
  try {
    result = await audit(o.url, { pages: o.pages, render: browser ? (u) => renderPage(u, { browser }) : null, onProgress: progress });
  } catch (e) {
    console.error(e.message);
    return 1;
  }
  const outDir = resolve(o.out);
  await mkdir(join2(outDir, "fixes"), { recursive: true });
  const files = [];
  const write = async (name, content) => {
    await writeFile(join2(outDir, name), content);
    files.push(name);
  };
  const needs = new Set(result.fixes.map((f) => f.id));
  if (needs.has("llms-txt")) await write("fixes/llms.txt", llmsTxt(result));
  if (needs.has("identity")) await write("fixes/organization.jsonld", organizationJsonLd(result));
  const rs = robotsSnippet(result);
  if (rs) await write("fixes/robots-ai.txt", rs);
  await writeFile(join2(outDir, "report.md"), markdown(result, { files }));
  await writeFile(join2(outDir, "report.html"), html(result));
  await writeFile(join2(outDir, "result.json"), JSON.stringify(result, null, 2));
  if (o.json) console.log(JSON.stringify(result, null, 2));
  else if (o.quiet) console.log(headline(result));
  else if (o.brief) console.log(`${compact(result, { drafts: draftNotes(files) })}

Report: ${join2(outDir, "report.html")}${files.length ? `
Draft fixes: ${files.map((f) => join2(outDir, f)).join(", ")}` : ""}`);
  else {
    console.log("\n" + summary(result));
    console.log(`
Report: ${join2(outDir, "report.html")}${files.length ? `
Draft fixes: ${files.map((f) => join2(outDir, f)).join(", ")}` : ""}`);
    if (o.render && !browser) console.log("Tip: install Chrome or Edge to also compare against a real browser.");
  }
  return 0;
}

// bin/ai-ready-check.js
if (http.maxHeaderSize < 65536 && !process.env.AI_READY_CHECK_CHILD) {
  const r = spawnSync(process.execPath, ["--max-http-header-size=131072", ...process.execArgv, process.argv[1], ...process.argv.slice(2)], {
    stdio: "inherit",
    env: { ...process.env, AI_READY_CHECK_CHILD: "1" }
  });
  process.exit(r.status ?? 1);
} else {
  main().then((code) => process.exit(code ?? 0));
}
