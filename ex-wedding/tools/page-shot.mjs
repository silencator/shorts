// Screenshot a page of this project (used for the character lineup): node tools/page-shot.mjs sheet.html out.png 2560 1100
import puppeteer from 'puppeteer-core'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const [pageName, out, w = 2560, h = 1100] = process.argv.slice(2), ROOT = path.resolve('.');
const MIME = { '.js': 'text/javascript', '.html': 'text/html', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); });
await new Promise((r) => srv.listen(0, r));
const b = await puppeteer.launch({ headless: true, executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
const pg = await b.newPage(); await pg.setViewport({ width: +w, height: +h });
pg.on('pageerror', (e) => console.log('ERR', e.message));
await pg.goto(`http://127.0.0.1:${srv.address().port}/${pageName}`); await pg.waitForFunction('window.done === true', { timeout: 30000 });
await pg.screenshot({ path: out }); await b.close(); srv.close(); process.exit(0);
