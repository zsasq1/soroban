/* Обновление без переустановки. Сайт, добавленный на экран «Домой», iPhone держит в памяти днями и сам новую версию не ищет,
   поэтому проверяем её при запуске, при возвращении в приложение и раз в 10 минут */
import { FRESH, fill, type Version } from './fill.ts';

export interface Host { /** никто не занимается: открыта просто вкладка */ idle(): boolean; /** запомнить место перед перезапуском */ leave(): void }

const EVERY = 600_000, WAIT = 30_000, QUIET = 1500, DONE = 'soroban-updated';
/** версия, из которой запущена эта страница */
const mine = document.documentElement.dataset.v ?? '';
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const read = async (url: string, init?: RequestInit): Promise<Version | null> => { try { const r = await fetch(url, init); return r.ok ? await r.json() as Version : null; } catch { return null; } };

export const keepFresh = (host: Host): void => {
  const box = navigator.serviceWorker; let last = 0, busy = false, due = '', touched = 0;
  for (const t of ['pointerdown', 'pointermove', 'keydown', 'scroll']) addEventListener(t, () => { touched = Date.now(); }, { capture: true, passive: true });

  /** перезапуск только между делами: не посреди урока и не под пальцем. Страница берётся из памяти телефона, это доля секунды */
  const apply = (v: string): void => {
    if (v !== due) return; // пока ждали, вышла версия новее
    if (document.hidden || !host.idle() || Date.now() - touched < QUIET) { setTimeout(() => apply(v), 1000); return; }
    sessionStorage.setItem(DONE, v); host.leave(); location.reload();
  };
  const look = async (): Promise<void> => {
    if (busy || document.hidden || !box.controller || Date.now() - last < EVERY) return;
    busy = true;
    try {
      const now = await read(`version.json?${FRESH}=${Date.now()}`, { cache: 'no-store' }); if (!now) return;
      last = Date.now(); if (now.v === mine || now.v === due || sessionStorage.getItem(DONE) === now.v) return;
      const stored = async (): Promise<boolean> => (await read('version.json'))?.v === now.v;
      await (await box.ready).update().catch(() => {});
      const until = Date.now() + WAIT; while (!await stored() && Date.now() < until) await sleep(1000);
      // обычно новую версию ставит сам сервис-воркер; на iPhone он иногда не просыпается, тогда докачиваем без него
      if (!await stored()) await Promise.all((await caches.keys()).filter((n) => n.startsWith('soroban-')).map((n) => fill(n, now)));
      due = now.v; apply(due);
    } catch { last = 0; /* связь оборвалась: старая версия цела, попробуем ещё раз */ } finally { busy = false; }
  };
  void box.register('sw.js', { updateViaCache: 'none' }).catch(() => {}).then(look);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = Math.min(last, Date.now() - EVERY + 1); void sleep(50).then(look); } });
  for (const t of ['pageshow', 'focus', 'online']) addEventListener(t, () => void look());
  setInterval(() => void look(), 60_000);
};
