// Ready-to-edit fix files built from what the check found. Nothing here
// guesses facts: anything we can't know is left as a clear placeholder.

function titleFromPath(path) {
  const last = decodeURIComponent(path.replace(/\/$/, '').split('/').pop() || '')
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim();
  if (!last) return 'Home';
  const ACR = new Set(['ai', 'api', 'faq', 'faqs', 'seo', 'ui', 'ux', 'crm', 'sdk', 'cli', 'pdf', 'llm', 'aeo', 'geo', 'b2b', 'hr', 'uk', 'eu']);
  const words = last.split(' ').map((w) => (ACR.has(w.toLowerCase()) ? w.toUpperCase() : w));
  const t = words.join(' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function llmsTxt(result) {
  const { site, origin, sitemapPages } = result;
  const bySection = new Map();
  for (const u of sitemapPages.slice(0, 150)) {
    let p;
    try {
      p = new URL(u);
    } catch {
      continue;
    }
    if (p.origin !== origin) continue;
    const seg = p.pathname.split('/').filter(Boolean);
    const section = seg.length > 1 ? titleFromPath('/' + seg[0]) : 'Pages';
    if (!bySection.has(section)) bySection.set(section, []);
    const list = bySection.get(section);
    if (list.length < 15) list.push(`- [${titleFromPath(p.pathname)}](${u})`);
  }
  const lines = [`# ${site.name}`, '', `> ${site.description || 'One sentence on what you do and who it is for.'}`, ''];
  lines.push('<!-- Draft from your sitemap. Rewrite the link names, add a short note after each (": what this page answers"), and drop pages that don\'t help someone understand your business. -->', '');
  if (!bySection.size) lines.push('## Pages', '', `- [Home](${origin}/)`, '');
  for (const [section, items] of bySection) lines.push(`## ${section}`, '', ...items, '');
  return lines.join('\n');
}

export function organizationJsonLd(result) {
  const { site, origin } = result;
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: site.name,
    url: origin + '/',
    logo: site.logo || `${origin}/logo.png`,
    description: site.description || 'One sentence on what you do.',
    sameAs: ['https://www.linkedin.com/company/YOUR-COMPANY', 'https://x.com/YOUR-HANDLE'],
  };
  return `<script type="application/ld+json">\n${JSON.stringify(data, null, 2)}\n</script>\n`;
}

export function robotsSnippet(result) {
  const c = result.checks.find((x) => x.id === 'robots-answer-bots');
  return c?.fix?.snippet ? `# Let AI search and answer crawlers read the site\n${c.fix.snippet}\n` : null;
}
