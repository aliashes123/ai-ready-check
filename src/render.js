// Optional: load the page in the user's own Chrome or Edge (headless) to see
// what a person sees after JavaScript runs. Node only; nothing is installed.

import { existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CANDIDATES = {
  win32: [
    `${process.env['PROGRAMFILES'] || 'C:\\Program Files'}\\Google\\Chrome\\Application\\chrome.exe`,
    `${process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)'}\\Google\\Chrome\\Application\\chrome.exe`,
    `${process.env['LOCALAPPDATA'] || ''}\\Google\\Chrome\\Application\\chrome.exe`,
    `${process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)'}\\Microsoft\\Edge\\Application\\msedge.exe`,
    `${process.env['PROGRAMFILES'] || 'C:\\Program Files'}\\Microsoft\\Edge\\Application\\msedge.exe`,
  ],
  darwin: [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  ],
  linux: [
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/snap/bin/chromium',
    '/usr/bin/microsoft-edge',
    '/opt/pw-browsers/chromium',
  ],
};

export function findBrowser() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  for (const p of CANDIDATES[process.platform] || CANDIDATES.linux) if (p && existsSync(p)) return p;
  return null;
}

export function renderPage(url, { browser = findBrowser(), timeoutMs = 45000 } = {}) {
  if (!browser) return Promise.resolve({ ok: false, error: 'no-browser' });
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--mute-audio',
    '--no-first-run',
    '--no-default-browser-check',
    `--user-data-dir=${join(tmpdir(), 'ai-ready-check-profile')}`,
    '--virtual-time-budget=8000',
    '--dump-dom',
    url,
  ];
  if (process.platform === 'linux' && process.getuid?.() === 0) args.unshift('--no-sandbox');
  if (process.env.HTTPS_PROXY && process.env.AI_READY_BROWSER_PROXY !== '0') args.unshift(`--proxy-server=${process.env.HTTPS_PROXY}`);
  return new Promise((resolve) => {
    execFile(browser, args, { timeout: timeoutMs, maxBuffer: 40 * 1024 * 1024, windowsHide: true }, (err, stdout) => {
      if (err && !stdout) return resolve({ ok: false, error: err.killed ? 'timeout' : 'failed', detail: String(err.message).slice(0, 200) });
      resolve({ ok: true, html: String(stdout) });
    });
  });
}
