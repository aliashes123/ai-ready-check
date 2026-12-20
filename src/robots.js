// A small robots.txt parser that follows RFC 9309: groups by user agent,
// the most specific matching group wins, the longest matching rule wins and
// Allow wins a tie. Supports * and $ in paths.

export function parseRobots(text) {
  const groups = [];
  const sitemaps = [];
  const signals = [];
  let current = null;
  let lastWasAgent = false;
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === 'user-agent') {
      if (!lastWasAgent || !current) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (key === 'sitemap') {
      sitemaps.push(value);
    } else if (key === 'content-signal') {
      signals.push(value);
    } else if ((key === 'allow' || key === 'disallow') && current) {
      // "Disallow:" with no path allows everything, so it adds no rule.
      if (value === '' && key === 'disallow') continue;
      current.rules.push({ allow: key === 'allow', path: value });
    }
  }
  return { groups, sitemaps, signals };
}

function agentMatches(groupAgent, token) {
  if (groupAgent === '*') return false;
  const t = token.toLowerCase();
  // Crawlers match their product token; many sites write a longer or shorter
  // form ("googlebot-news", "chatgpt"), so accept either one containing the other
  // only when the group value is a full token prefix.
  return t === groupAgent || t.startsWith(groupAgent + '/') || groupAgent === t.split('/')[0];
}

export function groupFor(robots, token) {
  const specific = robots.groups.filter((g) => g.agents.some((a) => agentMatches(a, token)));
  if (specific.length) return { rules: specific.flatMap((g) => g.rules), matchedAgent: token, specific: true };
  const star = robots.groups.filter((g) => g.agents.includes('*'));
  if (star.length) return { rules: star.flatMap((g) => g.rules), matchedAgent: '*', specific: false };
  return { rules: [], matchedAgent: null, specific: false };
}

function ruleToRegex(path) {
  let anchored = false;
  let p = path;
  if (p.endsWith('$')) {
    anchored = true;
    p = p.slice(0, -1);
  }
  const body = p
    .split('*')
    .map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp('^' + body + (anchored ? '$' : ''));
}

function normalizeForMatch(path) {
  // Compare percent-encoding consistently, as crawlers do.
  try {
    return encodeURI(decodeURI(path));
  } catch {
    return path;
  }
}

// Returns { allowed, rule, matchedAgent } for one bot and one path.
export function isAllowed(robots, token, path = '/') {
  const { rules, matchedAgent } = groupFor(robots, token);
  const target = normalizeForMatch(path || '/');
  let best = null;
  for (const r of rules) {
    if (!r.path) continue;
    if (!ruleToRegex(normalizeForMatch(r.path)).test(target)) continue;
    const len = r.path.replace(/\*/g, '').length;
    if (!best || len > best.len || (len === best.len && r.allow && !best.rule.allow)) best = { len, rule: r };
  }
  return { allowed: best ? best.rule.allow : true, rule: best ? best.rule : null, matchedAgent };
}

// Content-Signal lines (e.g. "search=yes, ai-input=no, ai-train=no").
export function parseSignals(signals) {
  const out = {};
  for (const s of signals) {
    for (const part of s.split(',')) {
      const [k, v] = part.split('=').map((x) => x?.trim().toLowerCase());
      if (k && v) out[k] = v;
    }
  }
  return out;
}
