/* Поток распознавания: нейросеть TinyASR слышит одно число за раз. Звук дальше этого файла не уходит */
import type { Pack } from './ear.ts';
import { createDown, readHeard } from './hear.ts';

interface Module { memory: WebAssembly.Memory; alloc(n: number): number; dealloc(p: number, n: number): void; load(a: number, an: number, v: number, vn: number): number; quiet(): void; speech(x: number): number; number(x: number, n: number, beam: number): number; out_len(): number }
interface Start { run: number; pack: Pack; cache: string; port: MessagePort; rate: number }
const me = self as unknown as { postMessage(x: unknown): void; onmessage: ((e: MessageEvent<Start>) => void) | null };

/** кусок в 32 мс: столько слушает детектор речи */
const CHUNK = 512;
/** до начала речи детектор её ещё не узнал: берём и 0,3 с перед ней */
const BEFORE = 10;
/** 0,26 с тишины — уже можно узнать верный ответ, 0,54 с — человек договорил */
const EARLY = 8, DONE = 17;
/** длиннее 6 секунд числа не говорят */
const LONG = 190;
const BEAM = 4;
/** поля до и после слова */
const HEAD = 1600, TAIL = 6400;

const load = async (pack: Pack, cache: string): Promise<Module> => {
    const c = await caches.open(cache);
    const flow = async (i: number): Promise<ReadableStream<Uint8Array>> => { const r = await c.match(pack[i]!.file); if (!r?.body) throw new Error('нет файла ' + pack[i]!.file); return r.body.pipeThrough(new DecompressionStream('gzip') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>); };
    const x = (await WebAssembly.instantiate(await new Response(await flow(0)).arrayBuffer(), {})).instance.exports as unknown as Module;
    // распаковываем сразу в память модуля: вторая копия на 38 МБ телефону ни к чему
    const pour = async (i: number): Promise<[number, number]> => {
      const n = pack[i]!.raw, p = x.alloc(n), rd = (await flow(i)).getReader(); let at = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; if (at + value.length > n) throw new Error('лишние байты'); new Uint8Array(x.memory.buffer).set(value, p + at); at += value.length; }
      if (at !== n) throw new Error('файл неполный'); return [p, n];
    };
    const words = await pour(1), voice = await pour(2);
    if (!x.load(...words, ...voice)) throw new Error('модель не загрузилась');
    x.dealloc(...words); x.dealloc(...voice); return x;
};

/** нейросеть загружается один раз, дальше к ней подключают новый микрофон: run — который по счёту */
let brain: Promise<Module> | null = null, now: MessagePort | null = null, box = 0;
me.onmessage = async ({ data: { run, pack, cache, port, rate } }) => {
  const tell = (x: object): void => me.postMessage({ run, ...x });
  try {
    const x = await (brain ??= load(pack, cache)); now?.close(); now = port; x.quiet();
    box ||= x.alloc(CHUNK * 4); const down = createDown(rate);
    const number = (parts: Float32Array[]) => {
      // по краям едва слышный шум: с полной тишиной или совсем без полей короткие слова пропадают вдвое чаще
      const n = HEAD + parts.length * CHUNK + TAIL, p = x.alloc(n * 4), m = new Float32Array(x.memory.buffer, p, n);
      for (let i = 0; i < n; i++) m[i] = (Math.random() - 0.5) * 0.0012;
      parts.forEach((a, i) => m.set(a, HEAD + i * CHUNK));
      const o = x.number(p, n, BEAM), s = new TextDecoder().decode(new Uint8Array(x.memory.buffer, o, x.out_len())); x.dealloc(p, n * 4); return readHeard(s);
    };
    let rest = new Float32Array(0), seg: Float32Array[] = [], talk = false, still = 0, id = 0, said: ReturnType<typeof number> | null = null;
    const chunk = (a: Float32Array): void => {
      let sum = 0; for (const v of a) sum += v * v;
      tell({ level: Math.sqrt(sum / CHUNK) });
      new Float32Array(x.memory.buffer, box, CHUNK).set(a); const p = x.speech(box); seg.push(a);
      if (!talk) { if (p > 0.5) { talk = true; still = 0; said = null; tell({ talk: ++id }); } else if (seg.length > BEFORE) seg.shift(); return; }
      if (p > 0.35) { still = 0; said = null; } else still++;
      if (still === EARLY) { said = number(seg); tell({ id, heard: said, end: false }); }
      if (still === DONE || seg.length > LONG) { tell({ id, heard: said ?? number(seg), end: true }); talk = false; seg = seg.slice(-BEFORE); }
    };
    port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      const y = down(data), all = new Float32Array(rest.length + y.length); all.set(rest); all.set(y, rest.length); let i = 0;
      for (; i + CHUNK <= all.length; i += CHUNK) chunk(all.slice(i, i + CHUNK));
      rest = all.slice(i);
    };
    tell({ ready: true });
  } catch (e) { tell({ fail: String(e) }); }
};
