import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { audit, normalizeUrl } from '../src/audit.js';
import { compact, markdown, html } from '../src/report.js';
import { llmsTxt, organizationJsonLd } from '../src/fixes.js';

const words = (n) => Array.from({ length: n }, (_, i) => `word${i % 50}`).join(' ');
const good = (path) => `<!doctype html><html lang="en"><head><title>Acme ${path}</title><meta name="description" content="Acme does things.">
<link rel="canonical" href="BASE${path}"><script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Acme","sameAs":["https://x.com/acme"]}</script></head>
<body><h1>Acme</h1><p>${words(400)}</p>${Array.from({ length: 12 }, (_, i) => `<a href="/p${i}">p${i}</a>`).join('')}</body></html>`;
const shell = '<!doctype html><html><head><title>App</title></head><body><div id="root"></div><noscript>You need to enable JavaScript to run this app.</noscript><script src="/app.js"></script></body></html>';

// Each "site" is a path prefix on one local server: /good, /spa, /blocked.
let server;
let base;
before(async () => {
  server = http.createServer((req, res) => {
    const ua = req.headers['user-agent'] || '';
    const host = req.headers.host;
    const site = req.url.split('/')[1];
    const rest = '/' + req.url.split('/').slice(2).join('/');
    const send = (status, body, type = 'text/html') => {
      res.writeHead(status, { 'content-type': type });
      res.end(body.replaceAll('BASE', `http://${host}/${site}`));
    };
    // robots.txt and friends live at the server root, keyed by a query-free rule:
    if (req.url === '/robots.txt') return send(200, 'User-agent: GPTBot\nDisallow: /\n\nUser-agent: PerplexityBot\nDisallow: /blocked\n\nUser-agent: *\nAllow: /\nSitemap: BASE/sitemap.xml'.replace('BASE', `http://${host}`), 'text/plain');
    if (req.url === '/sitemap.xml') return send(200, `<urlset><url><loc>http://${host}/good/</loc><lastmod>2026-12-01</lastmod></url><url><loc>http://${host}/good/pricing</loc><lastmod>2026-12-01</lastmod></url><url><loc>http://${host}/good/blog/post</loc></url></urlset>`, 'application/xml');
    if (req.url === '/llms.txt') return send(404, 'no');
    if (site === 'good') {
      if (/OAI-SearchBot/.test(ua)) return send(403, '<title>403 Forbidden</title>');
      if (['/', '/pricing', '/blog/post'].includes(rest)) return send(200, good(rest));
      return send(404, 'not found');
    }
    if (site === 'spa') return send(200, shell);
    return send(404, 'not found');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  delete process.env.HTTPS_PROXY;
});
after(() => server.close());

test('refuses private addresses unless allowed', () => {
  assert.throws(() => normalizeUrl('http://localhost:3000'), /not a public website/);
  assert.throws(() => normalizeUrl('http://192.168.1.4/'), /not a public website/);
  assert.equal(normalizeUrl('example.com'), 'https://example.com/');
});

test('a healthy site, with one crawler blocked by robots.txt and one by the firewall', async () => {
  const r = await audit(`${base}/good/`, { allowPrivate: true, pages: 3 });
  const by = Object.fromEntries(r.checks.map((c) => [c.id, c]));
  assert.equal(by['raw-content'].status, 'pass');
  assert.equal(by['basics'].status, 'pass');
  assert.equal(by['links'].status, 'pass');
  assert.equal(by['real-404'].status, 'pass');
  assert.equal(by['identity'].status, 'pass');
  assert.equal(by['sitemap'].status, 'pass');
  // GPTBot is a training crawler: blocked, but not scored.
  assert.equal(r.training.find((t) => t.token === 'GPTBot').allowedInRobots, false);
  // PerplexityBot is only blocked on /blocked, which isn't a sampled page.
  assert.equal(by['robots-answer-bots'].status, 'pass');
  // The firewall refuses OAI-SearchBot.
  assert.equal(by['firewall'].status, 'fail');
  assert.match(by['firewall'].detail, /OAI-SearchBot \(got (HTTP 403|a block page)\)/);
  assert.equal(r.fixes[0].id, 'firewall');
  assert.ok(r.score >= 80 && r.score < 100, `score ${r.score}`);
  // Reports render without throwing and carry the headline.
  assert.match(compact(r), /scores \d+\/100/);
  assert.match(markdown(r), /Crawler by crawler/);
  assert.match(html(r), /<svg/);
  assert.match(llmsTxt(r), /^# Acme/);
  assert.match(organizationJsonLd(r), /"@type": "Organization"/);
});

test('an empty JavaScript app shell fails the reading checks', async () => {
  const r = await audit(`${base}/spa/`, { allowPrivate: true, pages: 1 });
  const by = Object.fromEntries(r.checks.map((c) => [c.id, c]));
  assert.equal(by['raw-content'].status, 'fail');
  assert.match(by['raw-content'].detail, /empty app shell/);
  assert.equal(by['links'].status, 'fail');
  assert.equal(by['schema'].status, 'fail');
  assert.ok(r.score < 75, `score ${r.score}`);
});

test('a browser comparison changes the reading score', async () => {
  const render = async () => ({ ok: true, html: `<html><body>${words(500)}</body></html>` });
  const r = await audit(`${base}/spa/`, { allowPrivate: true, pages: 1, render });
  const c = r.checks.find((x) => x.id === 'raw-content');
  assert.equal(r.rendered, true);
  assert.ok(c.coverage < 0.1);
  assert.match(c.detail, /AI crawlers see \d+% of the words/);
});
