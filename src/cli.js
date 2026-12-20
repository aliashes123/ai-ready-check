import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { audit } from './audit.js';
import { summary, markdown, html, headline, compact } from './report.js';
import { llmsTxt, organizationJsonLd, robotsSnippet } from './fixes.js';
import { renderPage, findBrowser } from './render.js';

const HELP = `AI Readiness Check: can AI search engines find, read and understand your site?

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
  const o = { pages: 5, out: 'ai-ready-report', render: true, json: false, quiet: false, url: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') o.help = true;
    else if (a === '--pages') o.pages = Number(argv[++i]);
    else if (a === '--out') o.out = argv[++i];
    else if (a === '--no-render') o.render = false;
    else if (a === '--json') o.json = true;
    else if (a === '--quiet') o.quiet = true;
    else if (a === '--brief') o.brief = true;
    else if (a.startsWith('--')) throw new Error(`Unknown option ${a}. Run with --help.`);
    else if (!o.url) o.url = a;
    else throw new Error(`Unexpected argument "${a}".`);
  }
  if (!Number.isInteger(o.pages) || o.pages < 1 || o.pages > 25) throw new Error('--pages must be a whole number from 1 to 25.');
  return o;
}

function draftNotes(files) {
  const n = {};
  if (files.includes('fixes/llms.txt')) n['llms-txt'] = 'Draft: fixes/llms.txt.';
  if (files.includes('fixes/organization.jsonld')) n.identity = 'Draft: fixes/organization.jsonld.';
  return n;
}

export async function main(argv = process.argv.slice(2)) {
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
  const progress = o.json || o.quiet || o.brief ? () => {} : (m) => process.stderr.write(`  ${m}...\n`);
  let result;
  try {
    result = await audit(o.url, { pages: o.pages, render: browser ? (u) => renderPage(u, { browser }) : null, onProgress: progress });
  } catch (e) {
    console.error(e.message);
    return 1;
  }

  const outDir = resolve(o.out);
  await mkdir(join(outDir, 'fixes'), { recursive: true });
  const files = [];
  const write = async (name, content) => {
    await writeFile(join(outDir, name), content);
    files.push(name);
  };
  const needs = new Set(result.fixes.map((f) => f.id));
  if (needs.has('llms-txt')) await write('fixes/llms.txt', llmsTxt(result));
  if (needs.has('identity')) await write('fixes/organization.jsonld', organizationJsonLd(result));
  const rs = robotsSnippet(result);
  if (rs) await write('fixes/robots-ai.txt', rs);
  await writeFile(join(outDir, 'report.md'), markdown(result, { files }));
  await writeFile(join(outDir, 'report.html'), html(result));
  await writeFile(join(outDir, 'result.json'), JSON.stringify(result, null, 2));

  if (o.json) console.log(JSON.stringify(result, null, 2));
  else if (o.quiet) console.log(headline(result));
  else if (o.brief) console.log(`${compact(result, { drafts: draftNotes(files) })}\n\nReport: ${join(outDir, 'report.html')}${files.length ? `\nDraft fixes: ${files.map((f) => join(outDir, f)).join(', ')}` : ''}`);
  else {
    console.log('\n' + summary(result));
    console.log(`\nReport: ${join(outDir, 'report.html')}${files.length ? `\nDraft fixes: ${files.map((f) => join(outDir, f)).join(', ')}` : ''}`);
    if (o.render && !browser) console.log('Tip: install Chrome or Edge to also compare against a real browser.');
  }
  return 0;
}
