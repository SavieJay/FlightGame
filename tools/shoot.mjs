// Takes the game's screenshots in headless Chromium: serves game/ on a local port, opens
// index.html?shot=<scene> for each scene, waits for the scene to settle and saves a JPEG.
// Usage: node tools/shoot.mjs <outdir> <scene>[:<file>] ... [--size 1280x800] [--quality 86]
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = resolve(fileURLToPath(new URL('../game', import.meta.url)));
const args = process.argv.slice(2);
const outDir = args.shift() ?? 'screenshots';
let size = [1280, 800];
let quality = 86;
const scenes = [];
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--size') size = args[++i].split('x').map(Number);
  else if (args[i] === '--quality') quality = Number(args[++i]);
  else scenes.push(args[i]);
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.txt': 'text/plain' };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = join(root, normalize(path.endsWith('/') ? `${path}index.html` : path));
  if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const port = server.address().port;

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1 });
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
page.on('request', (r) => { if (!r.url().startsWith(`http://127.0.0.1:${port}/`)) problems.push(`network: ${r.url()}`); });
await mkdir(outDir, { recursive: true });
for (const entry of scenes) {
  const [scene, name] = entry.split(':');
  const started = Date.now();
  await page.goto(`http://127.0.0.1:${port}/index.html?shot=${scene}`);
  await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 240000 });
  await page.waitForTimeout(300);
  const image = await page.screenshot({ type: 'jpeg', quality });
  const file = join(outDir, name ?? `${scene}.jpg`);
  await writeFile(file, image);
  console.log(`${file}: ${image.length} bytes in ${((Date.now() - started) / 1000).toFixed(1)} s`);
}
if (problems.length) console.log(problems.slice(0, 30).join('\n'));
await browser.close();
server.close();
