import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRobots, isAllowed, parseSignals } from '../src/robots.js';

test('specific group beats *', () => {
  const r = parseRobots('User-agent: *\nDisallow: /\n\nUser-agent: OAI-SearchBot\nAllow: /\n');
  assert.equal(isAllowed(r, 'OAI-SearchBot', '/').allowed, true);
  assert.equal(isAllowed(r, 'GPTBot', '/').allowed, false);
});

test('longest rule wins and Allow wins a tie', () => {
  const r = parseRobots('User-agent: *\nDisallow: /blog\nAllow: /blog/public\nDisallow: /x\nAllow: /x\n');
  assert.equal(isAllowed(r, 'Claude-User', '/blog/secret').allowed, false);
  assert.equal(isAllowed(r, 'Claude-User', '/blog/public/post').allowed, true);
  assert.equal(isAllowed(r, 'Claude-User', '/x').allowed, true);
});

test('wildcards and $', () => {
  const r = parseRobots('User-agent: *\nDisallow: /*.pdf$\nDisallow: /*?q=\n');
  assert.equal(isAllowed(r, 'PerplexityBot', '/a/file.pdf').allowed, false);
  assert.equal(isAllowed(r, 'PerplexityBot', '/a/file.pdf.html').allowed, true);
  assert.equal(isAllowed(r, 'PerplexityBot', '/search?q=x').allowed, false);
});

test('consecutive user-agent lines share a group; empty Disallow allows all', () => {
  const r = parseRobots('User-agent: GPTBot\nUser-agent: ClaudeBot\nDisallow: /\n\nUser-agent: Googlebot\nDisallow:\n');
  assert.equal(isAllowed(r, 'GPTBot', '/').allowed, false);
  assert.equal(isAllowed(r, 'ClaudeBot', '/').allowed, false);
  assert.equal(isAllowed(r, 'Googlebot', '/').allowed, true);
});

test('agent names match case-insensitively, comments ignored, no robots = allowed', () => {
  const r = parseRobots('# hi\nuser-agent: gptbot # bot\ndisallow: / \n');
  assert.equal(isAllowed(r, 'GPTBot', '/').allowed, false);
  assert.equal(isAllowed(parseRobots(''), 'GPTBot', '/').allowed, true);
});

test('sitemaps and content signals are read', () => {
  const r = parseRobots('Sitemap: https://a.com/s.xml\nUser-agent: *\nContent-Signal: search=yes, ai-train=no\nAllow: /\n');
  assert.deepEqual(r.sitemaps, ['https://a.com/s.xml']);
  assert.deepEqual(parseSignals(r.signals), { search: 'yes', 'ai-train': 'no' });
});
