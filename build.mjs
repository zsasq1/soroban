// node build.mjs [--serve] [--out папка] — собирает сайт в docs/
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { extname, join } from 'node:path';

const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
const out = arg('--out') ?? 'docs';
const loader = { '.svg': 'dataurl', '.webp': 'dataurl', '.bin': 'base64' };
const common = { bundle: true, minify: true, charset: 'utf8', target: ['safari16.4', 'chrome111'], loader, legalComments: 'none', logLevel: 'warning' };

export async function make() {
  await rm(out, { recursive: true, force: true }); await mkdir(out, { recursive: true });
  await Promise.all([
    build({ ...common, entryPoints: ['src/app.ts'], outfile: join(out, 'app.js'), format: 'iife' }),
    build({ ...common, entryPoints: ['src/hand.ts'], outfile: join(out, 'hand.js'), format: 'iife' }),
    build({ ...common, entryPoints: ['src/style.css'], outfile: join(out, 'style.css') }),
    cp('public', out, { recursive: true }), cp('src/index.html', join(out, 'index.html')), writeFile(join(out, '.nojekyll'), ''),
  ]);
  const files = (await readdir(out)).filter((f) => !f.startsWith('.') && f !== 'index.html').sort(), h = createHash('sha256');
  for (const f of [...files, 'index.html']) h.update(await readFile(join(out, f)));
  await build({ ...common, entryPoints: ['src/sw.ts'], outfile: join(out, 'sw.js'), format: 'iife', define: { FILES: JSON.stringify(['./', ...files]), VERSION: JSON.stringify(h.digest('hex').slice(0, 10)) } });
  const kb = async (f) => +(gzipSync(await readFile(join(out, f))).length / 1024).toFixed(1);
  const a = await kb('app.js'), c = await kb('style.css'), hand = await kb('hand.js');
  console.log(`собрано в ${out}: код ${a} + стили ${c} = ${(a + c).toFixed(1)} КБ сжато (бюджет 80); рука отдельно ${hand} КБ`);
}
await make();
if (process.argv.includes('--serve')) {
  const type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
  const port = +(arg('--port') ?? 5173);
  createServer(async (q, r) => {
    const p = new URL(q.url, 'http://x').pathname; if (p === '/' || p === '/index.html') { try { await make(); } catch (e) { r.writeHead(500); return r.end(String(e)); } }
    try { const f = join(out, p === '/' ? 'index.html' : decodeURIComponent(p).replaceAll('..', '')); const b = await readFile(f); r.writeHead(200, { 'content-type': type[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); r.end(b); } catch { r.writeHead(404); r.end('нет такого файла'); }
  }).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/?dev`));
}
