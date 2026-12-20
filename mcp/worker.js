// AI Readiness Check as a remote MCP server: stateless and read-only, at /mcp.
// It runs the same checks as the CLI, from the server, on public pages only.
// Nothing is stored: each request is answered and forgotten.

import { audit } from '../src/audit.js';
import { compact } from '../src/report.js';
import { llmsTxt } from '../src/fixes.js';

const SERVER = { name: 'ai-ready-check', title: 'AI Readiness Check', version: '0.1.0' };
const PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

const TOOLS = [
  {
    name: 'check_ai_readiness',
    title: 'Check AI readiness',
    description:
      'Check whether AI search and answer engines can find, read and understand a public website. ' +
      'Tests robots.txt rules for each AI crawler, whether the firewall serves pages to them, whether content is readable without JavaScript, titles and headings, links, speed, real 404s, structured data, brand schema, sitemap, llms.txt, canonical tags and language. ' +
      'Returns a 0-100 score, three area scores, every issue found and the fixes in order of impact.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'The website to check, such as example.com or https://example.com/pricing.' },
        pages: { type: 'integer', minimum: 1, maximum: 10, default: 5, description: 'How many pages to read: the given page plus samples from the sitemap.' },
      },
      required: ['url'],
      additionalProperties: false,
    },
    annotations: { title: 'Check AI readiness', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  },
  {
    name: 'draft_llms_txt',
    title: 'Draft an llms.txt file',
    description: 'Build a draft llms.txt for a public website from its sitemap and home page, for the owner to edit and publish at /llms.txt.',
    inputSchema: {
      type: 'object',
      properties: { url: { type: 'string', description: 'The website, such as example.com.' } },
      required: ['url'],
      additionalProperties: false,
    },
    annotations: { title: 'Draft an llms.txt file', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  },
];

async function checkReadiness(args) {
  const pages = Math.min(10, Math.max(1, Number.isInteger(args.pages) ? args.pages : 5));
  const r = await audit(String(args.url ?? ''), { pages, timeoutMs: 12000 });
  return {
    text: compact(r, { drafts: { 'llms-txt': 'The draft_llms_txt tool can write a first draft.' } }) + '\n\nThis shows whether AI can read the site. To see whether AI answers actually name the brand, the owner can track it at hibrandy.com.',
    structured: {
      url: r.url,
      score: r.score,
      grade: r.grade,
      groups: r.groups,
      partial: r.partial,
      checks: r.checks.map((c) => ({ id: c.id, title: c.title, status: c.status, detail: c.detail })),
      fixes: r.fixes.map(({ id, title, lost, text, snippet }) => ({ id, title, points: lost, text, snippet: snippet ?? null })),
      pagesChecked: r.pagesChecked,
    },
  };
}

async function draftLlms(args) {
  const r = await audit(String(args.url ?? ''), { pages: 1, timeoutMs: 12000 });
  const file = llmsTxt(r);
  return { text: `Draft llms.txt for ${r.origin} (edit it, then publish it at ${r.origin}/llms.txt):\n\n\`\`\`markdown\n${file}\`\`\``, structured: { url: r.origin, content: file } };
}

const HANDLERS = { check_ai_readiness: checkReadiness, draft_llms_txt: draftLlms };

async function rpc(msg) {
  const { id, method, params } = msg ?? {};
  const isNote = id === undefined || id === null;
  const ok = (result) => (isNote ? null : { jsonrpc: '2.0', id, result });
  const fail = (code, message) => (isNote ? null : { jsonrpc: '2.0', id, error: { code, message } });
  if (!msg || msg.jsonrpc !== '2.0' || typeof method !== 'string') return fail(-32600, 'Invalid request');
  switch (method) {
    case 'initialize': {
      const asked = params?.protocolVersion;
      return ok({
        protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER,
        instructions: 'AI Readiness Check scores how well AI search engines can find, read and understand a public website. Call check_ai_readiness with the site address, then explain the top fixes plainly. Use draft_llms_txt when the user wants an llms.txt file.',
      });
    }
    case 'ping':
      return ok({});
    case 'tools/list':
      return ok({ tools: TOOLS });
    case 'tools/call': {
      const fn = HANDLERS[params?.name];
      if (!fn) return fail(-32602, `Unknown tool: ${params?.name}`);
      try {
        const out = await fn(params.arguments ?? {});
        return ok({ content: [{ type: 'text', text: out.text }], structuredContent: out.structured, isError: false });
      } catch (e) {
        const message = /^(Could not reach|Give a website|Only http|That address)/.test(e?.message || '') ? e.message : 'The check could not finish for that site. Try again, or check the address.';
        return ok({ content: [{ type: 'text', text: message }], isError: true });
      }
    }
    case 'resources/list':
      return ok({ resources: [] });
    case 'prompts/list':
      return ok({ prompts: [] });
    default:
      if (method.startsWith('notifications/')) return null;
      return fail(-32601, `Method not found: ${method}`);
  }
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, GET, OPTIONS',
  'access-control-allow-headers': 'content-type, accept, mcp-protocol-version, mcp-session-id, authorization',
  'access-control-expose-headers': 'mcp-protocol-version',
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...CORS } });

const HOME = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>AI Readiness Check MCP server</title><meta name="description" content="Can AI search engines find, read and understand your website? A 0-100 score with the fixes.">
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:640px;margin:48px auto;padding:0 20px;color:#111}code{background:#f3f0ff;padding:2px 6px;border-radius:4px}a{color:#5b3df5}</style></head>
<body><h1>AI Readiness Check</h1><p>Can AI search engines find, read and understand your website? Get a 0-100 score, crawler by crawler, with the fixes.</p>
<p>MCP endpoint: <code>/mcp</code> (Streamable HTTP, no sign-in). It reads only public pages of the site you name. Nothing is stored.</p>
<p>Free and open source: <a href="https://github.com/aliashes123/ai-ready-check">github.com/aliashes123/ai-ready-check</a>. Made by <a href="https://hibrandy.com">Brandy</a>.</p></body></html>`;

export default {
  async fetch(request, env = {}) {
    const url = new URL(request.url);
    if (url.pathname === '/.well-known/openai-apps-challenge') {
      return env.OPENAI_APPS_CHALLENGE ? new Response(env.OPENAI_APPS_CHALLENGE, { headers: { 'content-type': 'text/plain' } }) : new Response('Not found', { status: 404 });
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (url.pathname === '/' && request.method === 'GET') return new Response(HOME, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    if (url.pathname === '/health') return json({ ok: true, version: SERVER.version });
    if (url.pathname !== '/mcp') return new Response('Not found', { status: 404 });
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { allow: 'POST', ...CORS } });
    if (Number(request.headers.get('content-length') || 0) > 100_000) return json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Request too large.' } }, 413);
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400);
    }
    if (Array.isArray(body)) {
      const out = (await Promise.all(body.slice(0, 10).map(rpc))).filter(Boolean);
      return out.length ? json(out) : new Response(null, { status: 202, headers: CORS });
    }
    const out = await rpc(body);
    return out ? json(out) : new Response(null, { status: 202, headers: CORS });
  },
};

export { rpc };
