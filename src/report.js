import { GROUPS } from './audit.js';

const host = (u) => new URL(u).hostname.replace(/^www\./, '');
const ICON = { pass: '✅', warn: '⚠️', fail: '❌', skip: '➖' };

export function headline(r) {
  if (r.partial) return `${host(r.url)} blocked our page requests, so only part of the check ran: ${r.score}/100 on robots.txt, sitemap and 404 checks.`;
  const top = r.fixes[0];
  const blocked = r.blockedEngines?.length ? ` Turned away: ${r.blockedEngines.join(', ')} search.` : '';
  return `${host(r.url)} scores ${r.score}/100 for AI search readiness (${r.grade}).${blocked}${top ? ` Biggest fix: ${top.title}.` : ' Nothing important to fix.'}`;
}

// Short plain text for a terminal or an assistant to relay.
export function summary(r) {
  const lines = [headline(r), ''];
  if (r.partial) lines.push(`Note: ${r.partial}`, '');
  for (const [g, label] of Object.entries(GROUPS)) lines.push(`${label} ${r.groups[g] ?? '-'}/100`);
  lines.push('');
  for (const c of r.checks) lines.push(`${ICON[c.status]} ${c.title}: ${c.detail}`);
  if (r.fixes.length) {
    lines.push('', 'Fix first:');
    r.fixes.slice(0, 3).forEach((f, i) => lines.push(`${i + 1}. ${f.title} (+${f.lost} pts): ${f.text}`));
  }
  return lines.join('\n');
}

export function markdown(r, { files = [] } = {}) {
  const L = [];
  L.push(`# AI readiness: ${host(r.url)}`, '');
  L.push(`**${r.score}/100, ${r.grade}.** Checked ${r.pagesChecked.length} page${r.pagesChecked.length === 1 ? '' : 's'} on ${r.checkedAt.slice(0, 10)}${r.rendered ? ', compared with a real browser' : ''}.`, '');
  if (r.partial) L.push(`> ${r.partial}`, '');
  L.push('| Area | Score |', '|---|---:|');
  for (const [g, label] of Object.entries(GROUPS)) L.push(`| ${label} | ${r.groups[g] ?? '-'} |`);
  L.push('');
  if (r.fixes.length) {
    L.push('## Fix these first', '');
    r.fixes.forEach((f, i) => {
      L.push(`${i + 1}. **${f.title}** (${f.blocks ? `hides you from ${f.blocks.join(', ')}` : `up to +${f.lost} points`}). ${f.text}${f.file && files.includes('fixes/' + f.file) ? ` Draft: \`fixes/${f.file}\`.` : ''}`);
      if (f.snippet) L.push('', '```', f.snippet, '```', '');
    });
    L.push('');
  }
  L.push('## All checks', '');
  for (const [g, label] of Object.entries(GROUPS)) {
    L.push(`### ${label}`, '');
    for (const c of r.checks.filter((x) => x.group === g)) L.push(`- ${ICON[c.status]} **${c.title}**: ${c.detail}`);
    L.push('');
  }
  const crawlers = r.checks.find((c) => c.id === 'robots-answer-bots')?.rows || [];
  const fw = Object.fromEntries((r.checks.find((c) => c.id === 'firewall')?.rows || []).map((x) => [x.token, x]));
  L.push('## Crawler by crawler', '', '| Crawler | Used for | robots.txt | Page served |', '|---|---|---|---|');
  for (const b of crawlers) {
    const f = fw[b.token];
    L.push(`| ${b.token} | ${b.owner} (${b.role === 'user' ? 'live fetch' : 'search'}) | ${b.allowed ? 'allowed' : b.partial ? 'some pages blocked' : 'blocked'} | ${f ? (f.blocked ? `no: ${f.blocked}` : 'yes') : 'not tested (checked by IP)'} |`);
  }
  L.push('');
  L.push('Training crawlers (your choice, not scored): ' + r.training.map((t) => `${t.token} ${t.allowedInRobots ? 'allowed' : 'blocked'}`).join(', ') + '.');
  if (r.contentSignals) L.push('', `Content signals in robots.txt: ${Object.entries(r.contentSignals).map(([k, v]) => `${k}=${v}`).join(', ')}.`);
  if (files.length) L.push('', `Draft fix files: ${files.join(', ')}.`);
  L.push('', '---', 'This check shows whether AI *can* read your site. Whether ChatGPT, Gemini, Perplexity and Google AI Mode actually *name* your brand is a different question: track that at [hibrandy.com](https://hibrandy.com).', '', 'Made with [AI Readiness Check](https://github.com/aliashes123/ai-ready-check), free and open source.');
  return L.join('\n') + '\n';
}

function h(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function ring(score) {
  const r = 54;
  const c = 2 * Math.PI * r;
  const color = score >= 75 ? '#6d28d9' : score >= 50 ? '#f97316' : '#0b0b0f';
  return `<svg width="140" height="140" viewBox="0 0 140 140" role="img" aria-label="Score ${score} of 100"><circle cx="70" cy="70" r="${r}" fill="none" stroke="#eee9fb" stroke-width="14"/><circle cx="70" cy="70" r="${r}" fill="none" stroke="${color}" stroke-width="14" stroke-linecap="round" stroke-dasharray="${((score / 100) * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 70 70)"/><text x="70" y="78" text-anchor="middle" font-size="38" font-weight="800" fill="#0b0b0f">${score}</text></svg>`;
}

export function html(r) {
  const groupBars = Object.entries(GROUPS)
    .map(([g, label]) => {
      const v = r.groups[g] ?? 0;
      return `<div class="g"><div class="gl"><span>${h(label)}</span><b>${r.groups[g] ?? '-'}</b></div><div class="bar"><i style="width:${v}%;background:${v >= 75 ? 'var(--purple)' : v >= 50 ? 'var(--orange)' : 'var(--ink)'}"></i></div></div>`;
    })
    .join('');
  const fixes = r.fixes
    .slice(0, 5)
    .map((f, i) => `<li><div class="fx"><b>${i + 1}. ${h(f.title)}</b><span class="pts">${f.blocks ? `Hides you from ${h(f.blocks.join(', '))}` : `+${f.lost} pts`}</span></div><p>${h(f.text)}</p>${f.snippet ? `<pre>${h(f.snippet)}</pre>` : ''}</li>`)
    .join('');
  const checks = Object.entries(GROUPS)
    .map(([g, label]) => `<h3>${h(label)}</h3><ul class="checks">${r.checks.filter((c) => c.group === g).map((c) => `<li class="${c.status}"><span class="dot"></span><div><b>${h(c.title)}</b><p>${h(c.detail)}</p></div></li>`).join('')}</ul>`)
    .join('');
  const crawlers = r.checks.find((c) => c.id === 'robots-answer-bots')?.rows || [];
  const fw = Object.fromEntries((r.checks.find((c) => c.id === 'firewall')?.rows || []).map((x) => [x.token, x]));
  const rows = crawlers
    .map((b) => {
      const f = fw[b.token];
      const rob = b.allowed ? '<span class="ok">allowed</span>' : b.partial ? '<span class="mid">partly</span>' : '<span class="no">blocked</span>';
      const srv = f ? (f.blocked ? `<span class="no">${h(f.blocked)}</span>` : '<span class="ok">served</span>') : '<span class="na">checked by IP</span>';
      return `<tr><td><b>${h(b.token)}</b></td><td>${h(b.owner)}</td><td>${rob}</td><td>${srv}</td></tr>`;
    })
    .join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>AI readiness: ${h(host(r.url))} scores ${r.score}/100</title>
<style>
:root{--ink:#0b0b0f;--muted:#5d5d6b;--line:#ebe8f3;--purple:#6d28d9;--orange:#f97316;--soft:#f6f3ff}
*{box-sizing:border-box}body{margin:0;font:15px/1.55 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--ink);background:#fff}
.wrap{max-width:880px;margin:0 auto;padding:32px 20px 48px}
.top{display:flex;gap:28px;align-items:center;border:1px solid var(--line);border-radius:20px;padding:24px 28px;background:linear-gradient(135deg,#fff 0%,var(--soft) 100%)}
.eyebrow{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--purple);font-weight:700}
h1{margin:4px 0 6px;font-size:28px;line-height:1.2}.grade{display:inline-block;padding:3px 10px;border-radius:999px;background:var(--ink);color:#fff;font-size:13px;font-weight:600}
.meta{color:var(--muted);font-size:13px;margin-top:8px}
.groups{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin:22px 0}
.g{border:1px solid var(--line);border-radius:14px;padding:12px 14px}.gl{display:flex;justify-content:space-between;font-size:13px;color:var(--muted)}.gl b{color:var(--ink);font-size:18px}
.bar{height:8px;border-radius:9px;background:#f1eef8;margin-top:8px;overflow:hidden}.bar i{display:block;height:100%;border-radius:9px}
h2{font-size:19px;margin:28px 0 10px}h3{font-size:15px;margin:20px 0 8px;color:var(--purple)}
ol.fixes{list-style:none;padding:0;margin:0}ol.fixes li{border:1px solid var(--line);border-left:4px solid var(--orange);border-radius:12px;padding:12px 16px;margin-bottom:10px}
.fx{display:flex;justify-content:space-between;gap:12px}.pts{color:var(--orange);font-weight:800;white-space:nowrap}ol.fixes p{margin:6px 0 0;color:#33333d}
pre{background:var(--ink);color:#fff;border-radius:10px;padding:10px 12px;font-size:12.5px;overflow:auto;margin:10px 0 0}
ul.checks{list-style:none;padding:0;margin:0}ul.checks li{display:flex;gap:12px;padding:10px 0;border-bottom:1px solid var(--line)}ul.checks p{margin:2px 0 0;color:#3f3f4a;font-size:14px}
.dot{flex:0 0 12px;height:12px;border-radius:50%;margin-top:5px}.pass .dot{background:var(--purple)}.warn .dot{background:var(--orange)}.fail .dot{background:var(--ink)}.skip .dot{background:#cfcbd9}
table{width:100%;border-collapse:collapse;font-size:13.5px}td,th{text-align:left;padding:8px 6px;border-bottom:1px solid var(--line)}th{color:var(--muted);font-weight:600}
.ok{color:var(--purple);font-weight:600}.mid{color:var(--orange);font-weight:600}.no{color:var(--ink);font-weight:700;text-decoration:underline;text-decoration-color:var(--orange)}.na{color:var(--muted)}
.cta{margin-top:30px;border-radius:16px;background:var(--ink);color:#fff;padding:18px 22px}.cta a{color:#fdba74;font-weight:700}
.partial{border:1px solid var(--orange);background:#fff7ed;border-radius:12px;padding:10px 14px;margin-top:16px}.foot{color:var(--muted);font-size:12.5px;margin-top:16px}
@media(max-width:640px){.top{flex-direction:column;text-align:center}.groups{grid-template-columns:1fr}}
</style></head><body><div class="wrap">
<div class="top">${ring(r.score)}<div><div class="eyebrow">AI Readiness Check</div><h1>${h(host(r.url))}</h1><span class="grade">${h(r.grade)}</span><div class="meta">${r.pagesChecked.length} page${r.pagesChecked.length === 1 ? '' : 's'} checked · ${h(r.checkedAt.slice(0, 10))}${r.rendered ? ' · compared with a real browser' : ''}</div></div></div>
${r.partial ? `<p class="partial">${h(r.partial)}</p>` : ''}<div class="groups">${groupBars}</div>
${fixes ? `<h2>Fix these first</h2><ol class="fixes">${fixes}</ol>` : '<h2>Nothing important to fix</h2>'}
<h2>All checks</h2>${checks}
<h2>AI crawlers</h2><table><thead><tr><th>Crawler</th><th>Used for</th><th>robots.txt</th><th>Page</th></tr></thead><tbody>${rows}</tbody></table>
<p class="foot">Training crawlers (your choice, not scored): ${r.training.map((t) => `${h(t.token)} ${t.allowedInRobots ? 'allowed' : 'blocked'}`).join(' · ')}</p>
<div class="cta">This shows whether AI <i>can</i> read your site. To see whether ChatGPT, Gemini, Perplexity and Google AI Mode actually <i>name</i> your brand, track it at <a href="https://hibrandy.com">hibrandy.com</a>.</div>
<p class="foot">Made with AI Readiness Check, free and open source: github.com/aliashes123/ai-ready-check</p>
</div></body></html>`;
}

// The smallest useful answer, for an assistant to relay (keeps token use low).
export function compact(r, { maxFixes = 4, drafts = {} } = {}) {
  const L = [headline(r)];
  if (r.partial) L.push(`Note: ${r.partial}`);
  L.push(Object.entries(GROUPS).map(([g, label]) => `${label} ${r.groups[g] ?? '-'}/100`).join(' · '));
  const issues = r.checks.filter((c) => c.status === 'fail' || c.status === 'warn');
  if (issues.length) {
    L.push('', 'Issues:');
    for (const c of issues) L.push(`- ${c.status === 'fail' ? 'FAIL' : 'WARN'} ${c.title}: ${c.detail}`);
  }
  if (r.fixes.length) {
    L.push('', 'Fix first:');
    r.fixes.slice(0, maxFixes).forEach((f, i) => {
      L.push(`${i + 1}. ${f.title} (${f.blocks ? `hides the site from ${f.blocks.join(', ')}` : `up to +${f.lost} points`}): ${f.text}${drafts[f.id] ? ` ${drafts[f.id]}` : ''}`);
      if (f.snippet) L.push('```', f.snippet, '```');
    });
  }
  const passed = r.checks.filter((c) => c.status === 'pass').map((c) => c.title);
  if (passed.length) L.push('', `Passed: ${passed.join('; ')}.`);
  return L.join('\n');
}
