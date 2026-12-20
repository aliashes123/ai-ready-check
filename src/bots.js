// The crawlers and fetchers that decide whether AI answers can use a site.
//
// role:
//   search   - builds the index an AI answer engine searches. Blocking it
//              means the site can't be cited.
//   user     - fetches a page live when a person asks an assistant about it.
//   training - collects data for model training. Blocking it is a valid
//              choice and does not stop citations, so it is never scored.
// fetches: false for robots.txt-only tokens (no crawler ever sends that UA).
// verifiedByIp: big search crawlers that firewalls check by IP, so a request
//              that only borrows their user agent proves nothing.

const UA = (token, ver, url) =>
  `Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ${token}/${ver}; +${url})`;

export const BOTS = [
  { token: 'OAI-SearchBot', engine: 'chatgpt', owner: 'ChatGPT', role: 'search', fetches: true, ua: UA('OAI-SearchBot', '1.3', 'https://openai.com/searchbot') },
  { token: 'ChatGPT-User', engine: 'chatgpt', owner: 'ChatGPT', role: 'user', fetches: true, ua: UA('ChatGPT-User', '1.0', 'https://openai.com/bot') },
  { token: 'GPTBot', engine: 'chatgpt', owner: 'ChatGPT', role: 'training', fetches: true, ua: UA('GPTBot', '1.2', 'https://openai.com/gptbot') },
  { token: 'Claude-SearchBot', engine: 'claude', owner: 'Claude', role: 'search', fetches: true, ua: UA('Claude-SearchBot', '1.0', 'https://www.anthropic.com') },
  { token: 'Claude-User', engine: 'claude', owner: 'Claude', role: 'user', fetches: true, ua: UA('Claude-User', '1.0', 'https://www.anthropic.com') },
  { token: 'ClaudeBot', engine: 'claude', owner: 'Claude', role: 'training', fetches: true, ua: UA('ClaudeBot', '1.0', 'claudebot@anthropic.com') },
  { token: 'PerplexityBot', engine: 'perplexity', owner: 'Perplexity', role: 'search', fetches: true, ua: UA('PerplexityBot', '1.0', 'https://perplexity.ai/perplexitybot') },
  { token: 'Perplexity-User', engine: 'perplexity', owner: 'Perplexity', role: 'user', fetches: true, ua: UA('Perplexity-User', '1.0', 'https://perplexity.ai/perplexity-user') },
  { token: 'Googlebot', engine: 'google', owner: 'Google Search, AI Overviews and AI Mode', role: 'search', fetches: true, verifiedByIp: true, ua: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Googlebot/2.1; +http://www.google.com/bot.html) Chrome/131.0.0.0 Safari/537.36' },
  { token: 'Google-Extended', engine: 'google', owner: 'Gemini', role: 'training', fetches: false },
  { token: 'Bingbot', engine: 'bing', owner: 'Bing, Copilot and assistants that search Bing', role: 'search', fetches: true, verifiedByIp: true, ua: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/131.0.0.0 Safari/537.36' },
  { token: 'Applebot', engine: 'apple', owner: 'Siri and Spotlight', role: 'search', fetches: true, ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)' },
  { token: 'Applebot-Extended', engine: 'apple', owner: 'Apple Intelligence', role: 'training', fetches: false },
  { token: 'DuckAssistBot', engine: 'duckduckgo', owner: 'DuckDuckGo AI answers', role: 'search', fetches: true, ua: 'DuckAssistBot/1.2; (+http://duckduckgo.com/duckassistbot.html)' },
  { token: 'MistralAI-User', engine: 'mistral', owner: 'Le Chat', role: 'user', fetches: true, ua: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; MistralAI-User/1.0; +https://docs.mistral.ai/robots)' },
  { token: 'Meta-ExternalAgent', engine: 'meta', owner: 'Meta AI', role: 'training', fetches: true, ua: 'meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)' },
  { token: 'CCBot', engine: 'commoncrawl', owner: 'Common Crawl (used to train many models)', role: 'training', fetches: true, ua: 'CCBot/2.0 (https://commoncrawl.org/faq/)' },
  { token: 'Bytespider', engine: 'bytedance', owner: 'ByteDance', role: 'training', fetches: true, ua: 'Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; spider-feedback@bytedance.com)' },
];

export const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Bots whose access is scored: they decide whether answers can cite the site.
export const ANSWER_BOTS = BOTS.filter((b) => b.role !== 'training');
export const TRAINING_BOTS = BOTS.filter((b) => b.role === 'training');

// How much each answer engine counts toward the access score (sums to 1).
export const ENGINES = {
  chatgpt: { name: 'ChatGPT', weight: 0.27, key: true },
  google: { name: 'Google AI Overviews and AI Mode', weight: 0.27, key: true },
  perplexity: { name: 'Perplexity', weight: 0.13, key: true },
  bing: { name: 'Copilot and Bing', weight: 0.13, key: true },
  claude: { name: 'Claude', weight: 0.13, key: true },
  apple: { name: 'Siri and Spotlight', weight: 0.03 },
  duckduckgo: { name: 'DuckDuckGo', weight: 0.02 },
  mistral: { name: 'Le Chat', weight: 0.02 },
};

// Credit for one engine from per-bot values (1 = fine, 0 = blocked):
// the search crawler decides most of it, the live-fetch agent the rest.
export function engineCredits(values) {
  const out = {};
  for (const [id, e] of Object.entries(ENGINES)) {
    const bots = BOTS.filter((b) => b.engine === id && b.role !== 'training');
    const s = bots.find((b) => b.role === 'search');
    const u = bots.find((b) => b.role === 'user');
    const sv = s ? values[s.token] : undefined;
    const uv = u ? values[u.token] : undefined;
    if (sv === undefined && uv === undefined) continue;
    let credit;
    if (sv !== undefined && uv !== undefined) credit = 0.75 * sv + 0.25 * uv;
    else credit = sv ?? uv;
    out[id] = { ...e, credit, searchBlocked: sv === 0 };
  }
  return out;
}

export function engineScore(credits) {
  const list = Object.values(credits);
  const total = list.reduce((s, e) => s + e.weight, 0);
  return total ? list.reduce((s, e) => s + e.weight * e.credit, 0) / total : null;
}
