// node build.mjs [--serve] [--out папка] — собирает сайт в docs/
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { gunzipSync, gzipSync } from 'node:zlib';
import { extname, join } from 'node:path';

const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
const out = arg('--out') ?? 'docs';
const loader = { '.svg': 'dataurl', '.webp': 'dataurl', '.bin': 'base64' };
const common = { bundle: true, minify: true, charset: 'utf8', target: ['safari16.4', 'chrome111'], loader, legalComments: 'none', logLevel: 'warning' };

/** нейросеть для ответа голосом: страница качает её только по просьбе, в офлайн-список она не входит. Имя по содержимому: обновление сайта не заставит качать её снова */
const pack = await Promise.all(['ear', 'voice', 'words', 'uz'].map(async (n) => { const from = `speech/pack/${n}.gz`, b = await readFile(from), hash = createHash('sha256').update(b).digest('hex'); return { from, file: `speech/${n}-${hash.slice(0, 8)}.gz`, zip: b.length, raw: gunzipSync(b).length, hash }; }));
/** порядок частей: модуль, слова, детектор речи. Модуль и детектор у обеих нейросетей общие */
const [ear, voice, ru, uz] = pack.map(({ from, ...f }) => f), PACKS = JSON.stringify({ ru: [ear, ru, voice], uz: [ear, uz, voice] });

/** картинки дорожки: имя по содержимому, чтобы при обновлении сайта телефон не качал их заново */
const pics = await Promise.all((await readdir('src/assets/path')).filter((f) => f.endsWith('.avif')).sort().map(async (f) => { const from = `src/assets/path/${f}`, hash = createHash('sha256').update(await readFile(from)).digest('hex').slice(0, 8); return { name: f.slice(0, -5), from, file: `art/${f.slice(0, -5)}-${hash}.avif` }; }));
const ART = JSON.stringify(Object.fromEntries(pics.map((p) => [p.name, p.file])));

export async function make() {
  await rm(out, { recursive: true, force: true }); await mkdir(out, { recursive: true });
  await Promise.all([
    build({ ...common, entryPoints: ['src/app.ts'], outfile: join(out, 'app.js'), format: 'iife', define: { PACKS, ART } }),
    build({ ...common, entryPoints: ['src/voice.ts'], outfile: join(out, 'voice.js'), format: 'iife' }),
    build({ ...common, entryPoints: ['src/mic.ts'], outfile: join(out, 'mic.js'), format: 'iife' }),
    build({ ...common, entryPoints: ['src/hand.ts'], outfile: join(out, 'hand.js'), format: 'iife' }),
    build({ ...common, entryPoints: ['src/fps.ts'], outfile: join(out, 'fps.js'), format: 'iife' }),
    build({ ...common, entryPoints: ['src/style.css'], outfile: join(out, 'style.css') }),
    cp('public', out, { recursive: true }), cp('src/index.html', join(out, 'index.html')), writeFile(join(out, '.nojekyll'), ''),
  ]);
  const files = (await readdir(out)).filter((f) => !f.startsWith('.') && f !== 'index.html').sort(), h = createHash('sha256');
  // sw.ts и fill.ts тоже часть версии: правка в них должна дойти до телефонов
  for (const f of [...files, 'index.html'].map((f) => join(out, f)).concat('src/sw.ts', 'src/fill.ts')) h.update(await readFile(f));
  // версию знают страница, список version.json и сервис-воркер; по ней сайт понимает, что пора обновиться
  const v = h.digest('hex').slice(0, 10), page = join(out, 'index.html'), list = ['./', ...files, ...pics.map((p) => p.file), 'version.json'], d = new Date(), built = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-');
  await writeFile(page, (await readFile(page, 'utf8')).replace('<html lang="ru">', `<html lang="ru" data-v="${v}" data-built="${built}">`)
    // номер версии в адресе: Safari держит файлы в памяти и к новой странице мог подставить старый скрипт
    .replace('src="app.js"', `src="app.js?v=${v}"`).replace('href="style.css"', `href="style.css?v=${v}"`));
  await mkdir(join(out, 'art'), { recursive: true }); await Promise.all(pics.map((p) => cp(p.from, join(out, p.file))));
  await mkdir(join(out, 'speech'), { recursive: true }); await Promise.all([...pack.map((f) => cp(f.from, join(out, f.file))), ...['LICENSE', 'LICENSE-silero'].map((f) => cp(`speech/${f}`, join(out, `speech/${f}.txt`)))]);
  await writeFile(join(out, 'version.json'), JSON.stringify({ v, files: list }));
  await build({ ...common, entryPoints: ['src/sw.ts'], outfile: join(out, 'sw.js'), format: 'iife', define: { FILES: JSON.stringify(list), VERSION: JSON.stringify(v) } });
  const kb = async (f) => +(gzipSync(await readFile(join(out, f))).length / 1024).toFixed(1);
  const a = await kb('app.js'), c = await kb('style.css'), hand = await kb('hand.js');
  console.log(`собрано в ${out}: код ${a} + стили ${c} = ${(a + c).toFixed(1)} КБ сжато (бюджет 80); рука отдельно ${hand} КБ`);
}
await make();
if (process.argv.includes('--serve')) {
  const type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.avif': 'image/avif', '.webmanifest': 'application/manifest+json' };
  const port = +(arg('--port') ?? 5173);
  createServer(async (q, r) => {
    const p = new URL(q.url, 'http://x').pathname; if (p === '/' || p === '/index.html') { try { await make(); } catch (e) { r.writeHead(500); return r.end(String(e)); } }
    try { const f = join(out, p === '/' ? 'index.html' : decodeURIComponent(p).replaceAll('..', '')); const b = await readFile(f); r.writeHead(200, { 'content-type': type[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); r.end(b); } catch { r.writeHead(404); r.end('нет такого файла'); }
  }).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/?dev`));
}
