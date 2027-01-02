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
const getPack = async (tongue: Tongue, on: (part: number) => void): Promise<void> => {
  const c = await caches.open(CACHE), have = await Promise.all(PACKS[tongue].map((f) => c.match(f.file))), left = PACKS[tongue].filter((_, i) => !have[i]), all = left.reduce((s, f) => s + f.zip, 0); let got = 0;
  for (const f of left) {
    const r = await fetch(f.file, { cache: 'no-store' }); if (!r.ok || !r.body) throw new Error(`${f.file}: ${r.status}`);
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

/** Загрузка, которая идёт прямо сейчас. Она одна на весь сайт: с экрана можно уйти, она продолжится */
export interface Pull { tongue: Tongue; part: number; done: Promise<void>; watch(f: (part: number) => void): () => void }
let pull: Pull | null = null;
export const pulling = (): Pull | null => pull;
export const pullPack = (tongue: Tongue): Pull => {
  if (pull) return pull; const all = new Set<(part: number) => void>();
  const p: Pull = { tongue, part: 0, watch(f) { all.add(f); return () => { all.delete(f); }; }, done: getPack(tongue, (x) => { p.part = x; for (const f of all) f(x); }).finally(() => { pull = null; }) };
  return pull = p;
};

export interface EarEvents {
  /** поправка к вероятности услышанного числа: что сейчас к месту, см. fitOf */
  fit(v: number): number;
  /** громкость 0–1, примерно 30 раз в секунду */
  level(v: number): void;
  ready(): void;
  /** человек заговорил или договорил */
  talk(on: boolean): void;
  /** Услышано число или 'again'. end — человек договорил; до этого можно принять только верный ответ. old — начал говорить ещё до mark() */
  heard(x: number | 'again', end: boolean, old: boolean): void;
  /** denied — микрофон не разрешили; none — нейросеть не скачана; broken — не получилось по другой причине */
  fail(why: 'denied' | 'none' | 'broken'): void;
}
export interface Ear { /** всё, что начали говорить до этого мига, больше не слушать */ skip(): void; /** начался новый вопрос */ mark(): void; stop(): void }

/* Нейросеть загружается заметную долю секунды, поэтому между экранами поток остаётся: микрофон при этом выключен. Через минуту без дела память освобождаем */
const IDLE = 60_000;
interface Brain { w: Worker; tongue: Tongue; run: number; rest?: ReturnType<typeof setTimeout> | undefined }
let brain: Brain | null = null;
const drop = (): void => { clearTimeout(brain?.rest); brain?.w.terminate(); brain = null; };
const wakeBrain = (tongue: Tongue): Brain => {
  if (brain?.tongue !== tongue) { drop(); brain = { w: new Worker(`voice.js?v=${document.documentElement.dataset.v ?? ''}`), tongue, run: 0 }; }
  clearTimeout(brain!.rest); brain!.run++; return brain!;
};

/** вызывать прямо из нажатия: иначе iPhone не даст включить звук */
export const listen = (tongue: Tongue, on: EarEvents): Ear => {
  let live = true, last = 0, from = 0, begun = 0, off: (() => void) | null = null, turn = 0;
  const open = async (): Promise<void> => {
    const my = ++turn, ctx = new AudioContext(), b = wakeBrain(tongue), { w, run } = b, pipe = new MessageChannel(); let mic: MediaStream | null = null;
    const end = (): void => {
      mic?.getTracks().forEach((t) => t.stop()); pipe.port1.close(); void ctx.close().catch(() => {}); if (off === end) off = null;
      if (brain === b && b.run === run) { w.onmessage = w.onerror = null; clearTimeout(b.rest); b.rest = setTimeout(drop, IDLE); }
    }; off = end;
    const gone = (): boolean => !live || my !== turn;
    const fail = (e: unknown): void => { if (gone()) return; end(); if (brain === b) drop(); live = false; document.removeEventListener('visibilitychange', see); on.fail(e === 'none' ? e : (e as Error)?.name === 'NotAllowedError' ? 'denied' : 'broken'); };
    w.onerror = fail;
    w.onmessage = ({ data: d }: MessageEvent<{ run?: number; level?: number; talk?: number; id?: number; heard?: Heard; end?: boolean; ready?: true; fail?: string }>) => {
      if (gone() || d.run !== run) return;
      if (d.level !== undefined) on.level(Math.min(1, d.level * 7));
      else if (d.talk) { last = d.talk; on.talk(true); }
      else if (d.heard) { const id = d.id!, x = id > from ? judge(d.heard, tongue, (v) => on.fit(v)) : null; if (x !== null) on.heard(x, !!d.end, id <= begun); if (d.end && !gone()) on.talk(false); }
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
      ctx.createMediaStreamSource(mic).connect(node).connect(ctx.destination); last = from = begun = 0;
      w.postMessage({ run, pack: PACKS[tongue].map((f) => ({ ...f, file: new URL(f.file, location.href).href })), cache: CACHE, port: pipe.port2, rate: ctx.sampleRate }, [pipe.port2]);
    } catch (e) { fail(e); }
  };
  // в фоне микрофон выключен: iPhone всё равно его отберёт, а огонёк записи никому не нужен
  const see = (): void => { if (document.hidden) { turn++; off?.(); drop(); } else if (!off) void open(); };
  document.addEventListener('visibilitychange', see); void open();
  return { skip() { from = last; }, mark() { begun = last; }, stop() { live = false; document.removeEventListener('visibilitychange', see); off?.(); } };
};
