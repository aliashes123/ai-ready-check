// node examples/make-demo.mjs  ->  writes the demo report to docs/demo/
import { startDemo } from './demo-server.mjs';
import { audit } from '../src/audit.js';
import { html, markdown } from '../src/report.js';
import { mkdir, writeFile } from 'node:fs/promises';

delete process.env.HTTPS_PROXY;
const server = await startDemo();
const local = `http://127.0.0.1:${server.address().port}`;
const words = (n) => Array.from({ length: n }, (_, i) => ['plan', 'your', 'team', 'launch', 'tasks', 'board', 'sprint', 'goals'][i % 8]).join(' ');
const render = async () => ({ ok: true, html: `<html><body><h1>TaskNest</h1><p>${words(620)}</p></body></html>` });
const r = await audit(local + '/', { allowPrivate: true, pages: 4, render });
server.close();
// Show the made-up name instead of the local address.
const json = JSON.stringify(r).replaceAll(local, 'https://tasknest.example').replaceAll('127.0.0.1', 'tasknest.example');
const demo = JSON.parse(json);
demo.checkedAt = r.checkedAt;
await mkdir('docs/demo', { recursive: true });
await writeFile('docs/demo/report.html', html(demo));
await writeFile('docs/demo/report.md', markdown(demo));
console.log(demo.score, demo.grade);
