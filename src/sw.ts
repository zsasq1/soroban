/* Работа без интернета. Список файлов и версию подставляет build.mjs, обновляет страницу update.ts */
import { FRESH, fill } from './fill.ts';
declare const FILES: string[]; declare const VERSION: string;
interface Ev extends Event { waitUntil(p: Promise<unknown>): void; respondWith(p: Promise<Response>): void; request: Request }
const sw = self as unknown as { addEventListener(t: string, f: (e: Ev) => void): void; skipWaiting(): Promise<void>; clients: { claim(): Promise<void> }; registration: { scope: string } };
const NAME = 'soroban-' + VERSION;
sw.addEventListener('install', (e) => e.waitUntil(fill(NAME, { v: VERSION, files: FILES }).then(() => sw.skipWaiting())));
sw.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('soroban-') && n !== NAME).map((n) => caches.delete(n)))).then(() => sw.clients.claim())));
sw.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !e.request.url.startsWith(sw.registration.scope) || u.searchParams.has(FRESH)) return;
  const key = e.request.mode === 'navigate' ? './' : u.origin + u.pathname;
  e.respondWith(caches.open(NAME).then((c) => c.match(key)).then((r) => r ?? fetch(e.request)));
});
