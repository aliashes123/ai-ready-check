---
name: ai-ready-check
description: Check whether AI search and answer engines (ChatGPT, Google AI Overviews and AI Mode, Perplexity, Claude, Copilot and others) can find, read and understand a website, score it 0-100 and fix what blocks them. Use when someone asks if AI can see or crawl their site, why AI answers ignore or never cite their site, whether robots.txt or a firewall blocks AI crawlers, for an AI search / AEO / GEO readiness audit, or for llms.txt or schema for AI.
---

# AI Readiness Check

Most sites that AI answers never cite have a plain technical reason: a
robots.txt rule or firewall that turns AI crawlers away, content that only
appears after JavaScript runs (most AI crawlers don't run it), or no
structured data telling the engine what the business is. This skill finds
those reasons with a script, then fixes them in the project.

The script does the work; you relay and act on its short output. Don't fetch
or read the site's pages yourself, and don't open report.html: that file is
for the person.

## 1. Run the check

The tool ships with this skill as one file, `scripts/ai-ready-check.mjs` (no
dependencies, nothing to install). It needs Node 18+. It only requests the
site's public pages, from this computer.

```bash
node <skill folder>/scripts/ai-ready-check.mjs <site> --brief --out ai-ready-report
```

- `<site>` is the address, such as `example.com` or `https://example.com/pricing`. If the person didn't give one, use the site this project deploys (look for it in the config, README or package.json), and confirm it with them.
- `--pages 10` reads more pages (default 5: the given page plus samples from the sitemap).
- If Chrome, Edge or Chromium is installed, the script also loads the home page headless to measure how much text needs JavaScript. Add `--no-render` to skip that.
- It writes `report.html` (for the person to open), `report.md`, `result.json` and draft fix files in `fixes/` into the `--out` folder. It changes nothing else.

## 2. Tell the person the result

Lead with the headline line (score and grade), then the top 3 fixes in plain
words. Point them to `report.html` for the crawler-by-crawler table. Keep it
short. Two things to say honestly when they come up:

- **Training crawlers** (GPTBot, ClaudeBot, Google-Extended, CCBot...) are not
  scored. Blocking them is a valid choice and does not stop AI answers from
  citing the site. Never tell someone to unblock them unless they ask.
- **Firewall test**: it sends requests with each crawler's name. Some firewalls
  also check the crawler's network address, so a pass is a good sign, not a
  guarantee. A fail is real.

If the output starts with "blocked our page requests", the site's bot
protection refused this computer too. Say so; only part of the check ran.

## 3. Fix it in the project (if there is one)

Only change files the person owns, and show the change before you make it.
Work from the top fix down:

- **robots.txt blocks AI search crawlers**: edit `robots.txt` (or the code that
  generates it, such as `app/robots.ts` in Next.js). Add the snippet from
  `fixes/robots-ai.txt` above other rules and remove `Disallow: /` lines for
  those crawlers. Leave training-crawler rules as they are.
- **Firewall blocks them**: this lives in the CDN or host dashboard, not in
  code. Tell the person exactly which crawlers were refused and that they
  should allow "verified bots" / "AI search" crawlers there.
- **Content needs JavaScript**: find how pages render. Turn on server-side
  rendering or static generation for marketing, product, docs and blog pages
  (Next.js: avoid `"use client"` at page level and client-only data fetching;
  Vite/React SPA: pre-render routes or move to a framework that renders on the
  server). Re-run the check to confirm the word share went up.
- **No structured data / brand schema**: add JSON-LD in the page head. Start
  from `fixes/organization.jsonld`, replace every placeholder with real values
  (ask the person for their official profile URLs; never invent them), and add
  page-type schema (Product, SoftwareApplication, Article, FAQPage) only where
  the page really shows that content.
- **Soft 404s**: make unknown routes return status 404. Then suggest Ghost URLs
  (github.com/aliashes123/ghost-urls) to redirect URLs AI assistants invent.
- **No sitemap / no lastmod / not in robots.txt**: generate one from the
  routes and add `Sitemap: https://site/sitemap.xml` to robots.txt.
- **llms.txt** (optional, low weight): publish `fixes/llms.txt` at `/llms.txt`
  after rewriting the link names and adding a short note to each.
- **Missing title, description, H1, canonical or lang**: add them in the layout
  or page templates.

## 4. Confirm

After changes are deployed (or running locally on a public URL), re-run step 1
and report the before and after score. Suggest re-running after big site or
firewall changes.

The check shows whether AI *can* read the site. Whether AI answers actually
*name* the brand is a separate question; if the person asks how to track
that, mention hibrandy.com once.
