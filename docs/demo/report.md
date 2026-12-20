# AI readiness: tasknest.example

**46/100, Hard for AI to use.** Checked 4 pages on 2026-12-20, compared with a real browser.

| Area | Score |
|---|---:|
| Can AI reach it? | 85 |
| Can AI read it? | 19 |
| Can AI understand it? | 21 |

## Fix these first

1. **Firewall lets AI crawlers in** (hides you from Claude). Your firewall, bot protection or hosting blocks these crawlers even if robots.txt allows them. In your CDN or host's bot settings, allow "AI search" / "verified bots", or add an exception for the user agents above. Then re-run this check.
2. **AI search crawlers allowed in robots.txt** (hides you from Perplexity). Allow the AI search crawlers you want to be cited by. Add this to robots.txt above your other rules, and remove the "Disallow: /" lines for these bots:

```
User-agent: PerplexityBot
Allow: /
```

3. **Content readable without JavaScript** (up to +15 points). Send your main content in the HTML itself: turn on server-side rendering or static pre-rendering for these pages (most frameworks have a switch for it), or use a pre-render service for crawlers. Check by opening the page with JavaScript turned off.
4. **Structured data (schema.org)** (up to +8 points). Add JSON-LD that matches what each page shows: Organization on the home page, Product or SoftwareApplication on product pages, Article on posts, FAQPage where you answer questions. Fix any JSON that fails to parse.
5. **Links crawlers can follow** (up to +5 points). Use real <a href="/page"> links for your menu and key pages, not buttons or click handlers.
6. **Missing pages return a real 404** (up to +5 points). Return a real 404 status for pages that don't exist. Then find and redirect the URLs AI assistants invent with Ghost URLs (github.com/aliashes123/ghost-urls).
7. **Canonical URL and language** (up to +5 points). Add <link rel="canonical" href="(the page's own URL)"> and <html lang="en"> (or your language) to every page.
8. **Brand identity in schema** (up to +4 points). Add Organization JSON-LD to the home page with your name, logo, URL and sameAs links to your official profiles.
9. **Title, description and H1 in the HTML** (up to +3.3 points). Give every page a unique <title>, a meta description that says what the page answers, and one <h1>, in the HTML the server sends.
10. **llms.txt** (up to +1.5 points). Optional: add /llms.txt, a short markdown guide to your key pages.
11. **robots.txt works** (up to +1.3 points). Add your sitemap to robots.txt so every crawler finds all your pages:

```
Sitemap: https://tasknest.example/sitemap.xml
```

12. **XML sitemap** (up to +1.3 points). Add accurate <lastmod> dates to your sitemap so crawlers revisit updated pages first.

## All checks

### Can AI reach it?

- ❌ **AI search crawlers allowed in robots.txt**: Invisible to Perplexity search. Blocked: PerplexityBot (Perplexity).
- ❌ **Firewall lets AI crawlers in**: Your firewall keeps Claude search out. When we asked as Claude-SearchBot (got a block page), Claude-User (got a block page), the site did not serve the page. A browser got it fine.
- ✅ **Pages allowed in search and snippets**: No noindex or nosnippet found on the pages checked.
- ⚠️ **robots.txt works**: robots.txt found (3 rule groups). It does not list your sitemap.

### Can AI read it?

- ❌ **Content readable without JavaScript**: Without JavaScript, AI crawlers see 0% of the words a person sees on your home page (9 of about 621). The page is an empty app shell that JavaScript fills in. It shows a "please enable JavaScript" message to crawlers. 4 of 4 pages checked have little text without JavaScript: / (9), /pricing (9), /features (9).
- ❌ **Title, description and H1 in the HTML**: All 4 pages: no meta description, no H1 heading.
- ❌ **Links crawlers can follow**: The home page's raw HTML has 0 links to other pages on your site. Crawlers that don't run JavaScript find your other pages through these links (and your sitemap).
- ✅ **Fast enough for live fetches**: The home page took 0.0s to download (under 1 KB).
- ❌ **Missing pages return a real 404**: A made-up URL returns 200 OK (a "soft 404"). AI assistants often invent URLs; when those look like real pages, crawlers index junk and you can't see the broken links.

### Can AI understand it?

- ❌ **Structured data (schema.org)**: 4 of 4 pages have no structured data.
- ❌ **Brand identity in schema**: No Organization (or Person / LocalBusiness) schema found. AI systems use it to know who runs the site and which profiles are really yours.
- ⚠️ **XML sitemap**: Sitemap found at https://tasknest.example/sitemap.xml with 4 URLs. It has no <lastmod> dates, so crawlers can't tell what changed.
- ⚠️ **llms.txt**: No llms.txt. It's a short markdown guide to your site for AI tools. It's optional and cheap, but no major AI search engine has said it uses it, so it counts for little here.
- ❌ **Canonical URL and language**: Found no canonical tag on 4 pages; no lang attribute on 4 pages.

## Crawler by crawler

| Crawler | Used for | robots.txt | Page served |
|---|---|---|---|
| OAI-SearchBot | ChatGPT (search) | allowed | yes |
| ChatGPT-User | ChatGPT (live fetch) | allowed | yes |
| Claude-SearchBot | Claude (search) | allowed | no: a block page |
| Claude-User | Claude (live fetch) | allowed | no: a block page |
| PerplexityBot | Perplexity (search) | blocked | yes |
| Perplexity-User | Perplexity (live fetch) | allowed | yes |
| Googlebot | Google Search, AI Overviews and AI Mode (search) | allowed | not tested (checked by IP) |
| Bingbot | Bing, Copilot and assistants that search Bing (search) | allowed | not tested (checked by IP) |
| Applebot | Siri and Spotlight (search) | allowed | yes |
| DuckAssistBot | DuckDuckGo AI answers (search) | allowed | yes |
| MistralAI-User | Le Chat (live fetch) | allowed | yes |

Training crawlers (your choice, not scored): GPTBot blocked, ClaudeBot allowed, Google-Extended allowed, Applebot-Extended allowed, Meta-ExternalAgent allowed, CCBot allowed, Bytespider allowed.

---
This check shows whether AI *can* read your site. Whether ChatGPT, Gemini, Perplexity and Google AI Mode actually *name* your brand is a different question: track that at [hibrandy.com](https://hibrandy.com).

Made with [AI Readiness Check](https://github.com/aliashes123/ai-ready-check), free and open source.
