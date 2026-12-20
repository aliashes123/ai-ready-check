// A made-up site ("tasknest.example") with the problems this tool finds most
// often, served locally so the demo report is reproducible.
import http from 'node:http';

const shell = (title) => `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><noscript>You need to enable JavaScript to run this app.</noscript><script src="/assets/index-4f8a.js"></script></body></html>`;

export function startDemo(port = 0) {
  const server = http.createServer((req, res) => {
    const ua = req.headers['user-agent'] || '';
    const send = (status, body, type = 'text/html') => {
      res.writeHead(status, { 'content-type': type });
      res.end(body);
    };
    const base = `http://${req.headers.host}`;
    if (req.url === '/robots.txt') return send(200, 'User-agent: GPTBot\nDisallow: /\n\nUser-agent: PerplexityBot\nDisallow: /\n\nUser-agent: *\nAllow: /\n', 'text/plain');
    if (req.url === '/sitemap.xml') return send(200, `<urlset>${['/', '/pricing', '/features', '/blog/plan-a-launch'].map((p) => `<url><loc>${base}${p}</loc></url>`).join('')}</urlset>`, 'application/xml');
    if (/ClaudeBot|Claude-SearchBot|Claude-User/.test(ua)) return send(403, '<html><head><title>403 Forbidden</title></head><body>Forbidden</body></html>');
    if (req.url === '/llms.txt' || req.url === '/llms-full.txt') return send(200, shell('TaskNest'));
    // Every route answers 200 with the app shell (a soft 404).
    return send(200, shell('TaskNest'));
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}
