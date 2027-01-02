/* Голос на странице: один раз скачать нейросеть, включить микрофон, передать услышанное экрану */
import { type Heard, judge } from './hear.ts';
import type { Tongue } from './types.ts';

/** части набора: модуль, слова, детектор речи. zip — сколько качать, raw — сколько в памяти. Список подставляет build.mjs */
export type Pack = readonly { file: string; zip: number; raw: number; hash: string }[];
declare const PACKS: Record<Tongue, Pack>;
/** имя не начинается с «soroban-»: обновление сайта убирает свои прежние версии и не должно трогать нейросеть */
const CACHE = 'speech';

export const canHear = (): boolean => isSecureContext && location.protocol !== 'file:' && 'caches' in globalThis && !!navigator.mediaDevices?.getUserMedia && 'AudioWorkletNode' in globalThis && 'DecompressionStream' in globalThis;
/** Сколько мегабайт ещё скачать для этого языка; 0 — голос готов. Если сами слова уже в телефоне, а обновление сайта сменило мелкие части, они догружаются без вопроса */
export const packLeft = async (tongue: Tongue): Promise<number> => {
  const pack = PACKS[tongue]; let left = pack as readonly Pack[number][];
  try {
    const c = await caches.open(CACHE), have = await Promise.all(pack.map((f) => c.match(f.file))); left = pack.filter((_, i) => !have[i]);
    if (left.length && have[1]) { await getPack(tongue, () => {}); left = []; }
  } catch { /* нет места или интернета: покажем, сколько осталось */ }
  return Math.ceil(left.reduce((s, f) => s + f.zip, 0) / 1e6);
};
/** Скачать недостающее. on — доля от 0 до 1. Файл попадает в хранилище, только если сошлась контрольная сумма */
export const getPack = async (tongue: Tongue, on: (part: number) => void, stop?: AbortSignal): Promise<void> => {
  const c = await caches.open(CACHE), have = await Promise.all(PACKS[tongue].map((f) => c.match(f.file))), left = PACKS[tongue].filter((_, i) => !have[i]), all = left.reduce((s, f) => s + f.zip, 0); let got = 0;
  for (const f of left) {
    const r = await fetch(f.file, { signal: stop ?? null, cache: 'no-store' }); if (!r.ok || !r.body) throw new Error(`${f.file}: ${r.status}`);
    const rd = r.body.getReader(), parts: Uint8Array<ArrayBuffer>[] = [];
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value as Uint8Array<ArrayBuffer>); on((got += value.length) / all); }
    const blob = new Blob(parts, { type: 'application/gzip' }), sum = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
    if ([...sum].map((b) => b.toString(16).padStart(2, '0')).join('') !== f.hash) throw new Error(f.file + ': файл повреждён');
    await c.put(f.file, new Response(blob));
  }
  // части прежних наборов; второй язык остаётся, чтобы вернуться к нему без скачивания
  const keep = new Set(Object.values(PACKS).flat().map((f) => new URL(f.file, location.href).href)); for (const q of await c.keys()) if (!keep.has(q.url)) await c.delete(q);
  void navigator.storage?.persist?.();
};

export interface EarEvents {
  /** сколько цифр в числе, которого ждём */
  digits(): number;
  /** громкость 0–1, примерно 30 раз в секунду */
  level(v: number): void;
  ready(): void;
  /** услышано число или 'again'. end — человек договорил; до этого можно принять только верный ответ */
  heard(x: number | 'again', end: boolean): void;
  /** denied — микрофон не разрешили; none — нейросеть не скачана; broken — не получилось по другой причине */
  fail(why: 'denied' | 'none' | 'broken'): void;
}
export interface Ear { /** всё, что начали говорить до этого мига, больше не слушать */ skip(): void; stop(): void }

/** вызывать прямо из нажатия: иначе iPhone не даст включить звук */
export const listen = (tongue: Tongue, on: EarEvents): Ear => {
  let live = true, last = 0, from = 0, off: (() => void) | null = null, turn = 0;
  const open = async (): Promise<void> => {
    const my = ++turn, ctx = new AudioContext(), w = new Worker(`voice.js?v=${document.documentElement.dataset.v ?? ''}`), pipe = new MessageChannel(); let mic: MediaStream | null = null;
    const end = (): void => { mic?.getTracks().forEach((t) => t.stop()); w.terminate(); pipe.port1.close(); void ctx.close().catch(() => {}); if (off === end) off = null; }; off = end;
    const gone = (): boolean => !live || my !== turn;
    const fail = (e: unknown): void => { if (gone()) return; end(); live = false; on.fail(e === 'none' ? e : (e as Error)?.name === 'NotAllowedError' ? 'denied' : 'broken'); };
    w.onerror = fail;
    w.onmessage = ({ data: d }: MessageEvent<{ level?: number; talk?: number; id?: number; heard?: Heard; end?: boolean; ready?: true; fail?: string }>) => {
      if (gone()) return;
      if (d.level !== undefined) on.level(Math.min(1, d.level * 7));
      else if (d.talk) last = d.talk;
      else if (d.heard) { const x = d.id! > from ? judge(d.heard, tongue, on.digits()) : null; if (x !== null) on.heard(x, !!d.end); }
      else if (d.ready) on.ready();
      else fail(d.fail);
    };
    try {
      const wake = ctx.resume(), left = packLeft(tongue); wake.catch(() => {}); // без микрофона звук закроется раньше, чем включится
      mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); if (gone()) return end();
      await Promise.all([wake, ctx.audioWorklet.addModule(`mic.js?v=${document.documentElement.dataset.v ?? ''}`)]); if (gone()) return end();
      if (await left) return fail('none'); if (gone()) return end();
      // на выходе тишина, но без соединения с выходом Safari вправе узел не вызывать
      const node = new AudioWorkletNode(ctx, 'mic'); node.port.postMessage(pipe.port1, [pipe.port1]);
      ctx.createMediaStreamSource(mic).connect(node).connect(ctx.destination); last = from = 0;
      w.postMessage({ pack: PACKS[tongue].map((f) => ({ ...f, file: new URL(f.file, location.href).href })), cache: CACHE, port: pipe.port2, rate: ctx.sampleRate }, [pipe.port2]);
    } catch (e) { fail(e); }
  };
  // в фоне микрофон выключен: iPhone всё равно его отберёт, а огонёк записи никому не нужен
  const see = (): void => { if (document.hidden) { turn++; off?.(); } else if (!off) void open(); };
  document.addEventListener('visibilitychange', see); void open();
  return { skip() { from = last; }, stop() { live = false; document.removeEventListener('visibilitychange', see); off?.(); } };
};
