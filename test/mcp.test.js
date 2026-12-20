import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rpc } from '../mcp/worker.js';

test('initialize and list tools', async () => {
  const init = await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } });
  assert.equal(init.result.protocolVersion, '2025-06-18');
  const list = await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  assert.deepEqual(list.result.tools.map((t) => t.name), ['check_ai_readiness', 'draft_llms_txt']);
  for (const t of list.result.tools) assert.equal(t.annotations.readOnlyHint, true);
});

test('bad input comes back as a tool error, not a crash', async () => {
  const r = await rpc({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'check_ai_readiness', arguments: { url: 'http://localhost:8080' } } });
  assert.equal(r.result.isError, true);
  assert.match(r.result.content[0].text, /not a public website/);
  const n = await rpc({ jsonrpc: '2.0', method: 'notifications/initialized' });
  assert.equal(n, null);
});
