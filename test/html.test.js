import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeHtml, coverage, wordCount, visibleText } from '../src/html.js';

const page = `<!doctype html><html lang="en"><head><title>Acme | Plans</title>
<meta name="description" content="Plans &amp; pricing"><meta name="robots" content="noindex">
<link rel="canonical" href="https://acme.test/plans">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Organization","name":"Acme","sameAs":["https://x.com/acme"]},{"@type":"WebSite","name":"Acme"}]}</script>
<script type="application/ld+json">{bad json}</script>
<style>.x{color:red}</style></head><body><h1>Our plans</h1><p>Hello world, this is Acme.</p>
<a href="/a">A</a><a href="https://acme.test/b">B</a><a href="https://other.test/">O</a><a href="#top">T</a><script>var x = "not text";</script></body></html>`;

test('reads the basics from raw HTML', () => {
  const a = analyzeHtml(page, 'https://acme.test/plans');
  assert.equal(a.title, 'Acme | Plans');
  assert.equal(a.description, 'Plans & pricing');
  assert.deepEqual(a.h1s, ['Our plans']);
  assert.equal(a.lang, 'en');
  assert.equal(a.canonical, 'https://acme.test/plans');
  assert.equal(a.robotsMeta, 'noindex');
  assert.deepEqual(a.internalLinks.sort(), ['/a', '/b']);
  assert.equal(a.externalLinks, 1);
  assert.deepEqual(a.schemaTypes.sort(), ['Organization', 'WebSite']);
  assert.equal(a.jsonldErrors.length, 1);
  assert.ok(!a.text.includes('not text'));
  assert.ok(!a.text.includes('color'));
});

test('spots an empty app shell', () => {
  const a = analyzeHtml('<html><head><title>App</title></head><body><div id="root"></div><noscript>You need to enable JavaScript to run this app.</noscript><script src="/main.js"></script></body></html>', 'https://x.test/');
  assert.equal(a.shellRoot, true);
  assert.equal(a.jsNotice, true);
  assert.ok(a.words < 15);
});

test('word count and coverage', () => {
  assert.equal(wordCount("It's a fine-day, 2026!"), 4);
  assert.equal(coverage('alpha beta', 'alpha beta gamma delta'), 0.5);
  assert.equal(visibleText('<p>a&nbsp;b</p>'), 'a b');
});
