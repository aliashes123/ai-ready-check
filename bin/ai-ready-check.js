#!/usr/bin/env node
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { main } from '../src/cli.js';

// Some sites send response headers bigger than Node's 16 KB default.
// Re-run once with a larger limit rather than fail on them.
if (http.maxHeaderSize < 65536 && !process.env.AI_READY_CHECK_CHILD) {
  const r = spawnSync(process.execPath, ['--max-http-header-size=131072', ...process.execArgv, process.argv[1], ...process.argv.slice(2)], {
    stdio: 'inherit',
    env: { ...process.env, AI_READY_CHECK_CHILD: '1' },
  });
  process.exit(r.status ?? 1);
} else {
  main().then((code) => process.exit(code ?? 0));
}
