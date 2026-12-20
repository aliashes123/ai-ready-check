// One HTTP GET with a timeout, a size cap and the redirect chain recorded.
// Works in Node 18+ and in edge runtimes that have fetch.

import { BROWSER_UA } from './bots.js';

const MAX_BYTES = 3_000_000;

// One retry on a dropped connection: flaky networks shouldn't fail a check.
export async function get(url, opts = {}) {
  const r = await getOnce(url, opts);
  if (r.status === 0 && r.error === 'network') return getOnce(url, opts);
  return r;
}

async function getOnce(url, { ua = BROWSER_UA, timeoutMs = 15000, maxRedirects = 6, accept = 'text/html,application/xhtml+xml,*/*;q=0.8' } = {}) {
  const chain = [];
  let current = url;
  const started = Date.now();
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let res;
    try {
      res = await fetch(current, {
        method: 'GET',
        redirect: 'manual',
        signal: ctrl.signal,
        headers: { 'user-agent': ua, accept, 'accept-language': 'en-US,en;q=0.8' },
      });
    } catch (e) {
      clearTimeout(timer);
      const timedOut = e?.name === 'AbortError';
      return { ok: false, url: current, status: 0, error: timedOut ? 'timeout' : 'network', detail: String(e?.cause?.code || e?.message || e), chain, ms: Date.now() - started };
    }
    const status = res.status;
    if (status >= 300 && status < 400 && res.headers.get('location')) {
      clearTimeout(timer);
      const next = new URL(res.headers.get('location'), current).href;
      chain.push({ url: current, status, to: next });
      try { await res.body?.cancel(); } catch {}
      current = next;
      continue;
    }
    let body = '';
    let bytes = 0;
    let truncated = false;
    try {
      if (res.body && typeof res.body.getReader === 'function') {
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          bytes += value.byteLength;
          if (bytes > MAX_BYTES) {
            truncated = true;
            try { await reader.cancel(); } catch {}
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
      return { ok: false, url: current, status, error: e?.name === 'AbortError' ? 'timeout' : 'read', detail: String(e?.message || e), chain, ms: Date.now() - started };
    }
    clearTimeout(timer);
    const headers = {};
    res.headers.forEach((v, k) => (headers[k.toLowerCase()] = v));
    return { ok: status >= 200 && status < 300, url: current, status, headers, body, bytes, truncated, chain, ms: Date.now() - started };
  }
  return { ok: false, url: current, status: 0, error: 'redirect-loop', chain, ms: Date.now() - started };
}

// Signs that a response is a bot challenge or block page, not the real page.
export function challengeSign(res) {
  if (!res) return null;
  const h = res.headers || {};
  if (h['cf-mitigated'] === 'challenge') return 'a bot challenge page';
  // An empty "202 Accepted" for a normal page is a bot check, not the page.
  if (res.status === 202 && (res.body || '').length < 20000) return 'a bot check page';
  const b = (res.body || '').slice(0, 20000).toLowerCase();
  if (/<title>\s*just a moment/.test(b) || b.includes('challenges.cloudflare.com') || b.includes('cf-chl-')) return 'a bot challenge page';
  if (b.includes('captcha-delivery.com') || b.includes('px-captcha') || b.includes('perimeterx')) return 'a captcha page';
  if (/<title>\s*(access denied|attention required|403 forbidden|request blocked|you have been blocked)/.test(b)) return 'a block page';
  if (b.includes('vercel security checkpoint') || b.includes('x-vercel-challenge')) return 'a security checkpoint page';
  if (b.includes('_incapsula_resource') || b.includes('pardon our interruption') || b.includes('sucuri website firewall') || b.includes('sgcaptcha') || b.includes('checking your browser before') || b.includes('ddos-guard')) return 'a bot challenge page';
  if (b.includes('blocked by network security') || b.includes('whoa there, pardner')) return 'a block page';
  return null;
}
