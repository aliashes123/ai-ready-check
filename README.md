# AI Readiness Check

**Can ChatGPT, Google AI Mode, Perplexity, Claude and Copilot find, read and understand your website?**
One command gives you a 0-100 score, crawler by crawler, and the fixes in order of impact.

```bash
npx ai-ready-check yoursite.com
```

![Sample report](docs/report.png)

Most sites that AI answers never cite have a plain technical reason:

- **A robots.txt rule or firewall turns AI crawlers away.** Often by accident: a "block AI bots" switch, a bot-protection setting, or an old rule.
- **The content only appears after JavaScript runs.** Most AI crawlers read the raw HTML and don't run JavaScript, so a single-page app can look empty to them.
- **Nothing tells the engine who you are.** No structured data, no brand schema, no sitemap, soft 404s.

## What it checks

| Can AI reach it? | Can AI read it? | Can AI understand it? |
|---|---|---|
| robots.txt rules for 11 AI search and answer crawlers | How much of the page is in the raw HTML (compared with your own browser if Chrome or Edge is installed) | Structured data (JSON-LD) on every page checked |
| Whether your firewall serves the page to each crawler | Title, meta description and H1 | Organization / brand schema with sameAs links |
| noindex / nosnippet | Links crawlers can follow | XML sitemap and lastmod dates |
| robots.txt health | Speed, size and redirects | llms.txt (optional, low weight) |
| | Real 404s for missing pages | Canonical URL and language |

Each engine counts by how much it matters for being cited (ChatGPT and Google most). If a robots.txt rule or firewall hides you from a major engine, the report says so first.

**Training crawlers** (GPTBot, ClaudeBot, Google-Extended, CCBot and others) are listed but **not scored**. Blocking them is a valid choice and doesn't stop AI answers from citing you.

## What you get

- A one-line headline and the top fixes in your terminal.
- `report.html`: the full report to open or share.
- `report.md` and `result.json`.
- Draft fix files in `fixes/` when relevant: `robots-ai.txt`, `organization.jsonld`, `llms.txt` (built from your sitemap; edit before publishing).

## Options

```
--pages <n>   pages to check: the home page plus samples from your sitemap (default 5, max 25)
--out <dir>   output folder (default ai-ready-report)
--no-render   don't compare with your browser
--brief       short output for AI assistants
--json        full result as JSON
--quiet       headline only
```

Needs Node 18+. No dependencies, no account, no API keys.

## Privacy

Everything runs on your computer. It requests only your site's public pages (home page, robots.txt, sitemap, llms.txt, a few sample pages and one made-up URL to test 404s). Nothing is sent anywhere else.

## Use it with an AI coding agent

The `skills/ai-ready-check` folder is an agent skill: the agent runs the check, explains the result and fixes robots.txt, rendering, schema and sitemap issues in your project. It ships the tool as one file, so nothing is downloaded.

Copy the folder into your agent's skills folder (for Claude Code: `~/.claude/skills/`), then ask: *"Can AI search engines read my site?"*

## Honest limits

- The firewall test sends requests with each crawler's name from your computer. Some firewalls also check a crawler's network address, so a pass is a good sign, not a guarantee. A fail is real.
- Google and Bing crawlers are checked in robots.txt only: firewalls verify them by network address, so borrowing their name proves nothing.
- If your site's bot protection blocks the check itself, the report says so and scores only what it could see.
- No major AI search engine has said it uses llms.txt, so it counts for little.

## Resources

- This check shows whether AI *can* read your site. Whether AI answers actually *name* your brand is a different question: [Brandy](https://hibrandy.com) tracks that across ChatGPT, Gemini, Perplexity and Google AI Mode.
- [Ghost URLs](https://github.com/aliashes123/ghost-urls): find the URLs AI assistants invent for your site and redirect them.
- Free tools: [hibrandy.com/tools](https://hibrandy.com/tools)

MIT license. Made by [Brandy](https://hibrandy.com).
