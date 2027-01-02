import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstLook, lookAdvice, lookNumber, nextLook } from '../src/adaptive.ts';
import { PAIR, createDown, fitOf, judge, readHeard } from '../src/hear.ts';
import type { LookLevel } from '../src/types.ts';
import { createStore, empty } from '../src/store.ts';

const disk = (data?: unknown) => { const m = new Map<string, string>(); if (data) m.set('soroban2', JSON.stringify(data)); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };

test('уровень растёт от двузначных до четырёхзначных и не выходит за границы', () => {
  let l = firstLook(30); const seen = new Set<number>();
  for (let i = 0; i < 200; i++) { l = nextLook(l, true, 30); seen.add(l.digits); assert.ok(l.ms >= 300 && l.ms <= 2500, String(l.ms)); assert.ok(l.digits <= 4); }
  assert.deepEqual([...seen], [2, 3, 4]); assert.equal(l.ms, 300);
  for (let i = 0; i < 200; i++) l = nextLook(l, false, 30);
  assert.equal(l.digits, 2); assert.equal(l.ms, 1700); // на один столбик не возвращаемся
});
test('до урока 3 только один столбик', () => { let l = firstLook(1); for (let i = 0; i < 100; i++) { l = nextLook(l, true, 1); assert.equal(l.digits, 1); } assert.equal(l.ms, 300); });
test('одна ошибка удлиняет показ, но не убирает столбик', () => { const a: LookLevel = { digits: 3, ms: 1000, ups: 1, fails: 0 }, b = nextLook(a, false, 30); assert.ok(b.ms > a.ms && b.digits === 3 && b.fails === 1 && b.ups === 0); });
test('числа нужной длины и без повторов подряд', () => {
  for (const d of [1, 2, 3, 4]) { const was: number[] = []; for (let i = 0; i < 500; i++) { const x = lookNumber(d, was); assert.ok(d === 1 ? x < 10 : String(x).length === d); assert.ok(!was.slice(-4).includes(x)); was.push(x); } }
});
test('совет видит верхнюю косточку и столбик', () => {
  const a = (answer: number, given: number) => ({ problem: { terms: [answer], answer, rules: [] }, given, ok: answer === given, ms: 1 });
  assert.match(lookAdvice([a(47, 42), a(63, 13)]), /верхняя косточка/); assert.match(lookAdvice([a(47, 48), a(61, 63), a(20, 20)]), /единицах/); assert.match(lookAdvice([a(20, 20)]), /Ни одной/);
});
test('образы сохраняются, копия без них читается, испорченные не тянут остальное', async () => {
  const d = disk(), s = createStore(d); s.setLook({ digits: 3, ms: 900, ups: 1, fails: 0 }); await new Promise((ok) => setTimeout(ok, 5));
  assert.deepEqual(createStore(d).data.look, { digits: 3, ms: 900, ups: 1, fails: 0 });
  const { look: _, ...old } = { ...empty(), done: 12 }; const t = createStore(disk(old)); assert.equal(t.data.done, 12); assert.equal(t.data.look, null); assert.equal(t.data.settings.setup.voice, false);
  const v = createStore(disk({ ...empty(), done: 12, settings: { ...empty().settings, setup: { ...empty().settings.setup, voice: true, tongue: 'xx' } } })); assert.equal(v.data.done, 12); assert.equal(v.data.settings.setup.voice, true); assert.equal(v.data.settings.setup.tongue, 'ru');
  const u = createStore(disk({ ...empty(), done: 12, look: { digits: 9, ms: 'x' } })); assert.equal(u.data.done, 12); assert.equal(u.data.look, null);
});
test('подход образов идёт в серию и очки, но не в скорость счёта', () => {
  const s = createStore(disk()), answers = [47, 12].map((x) => ({ problem: { terms: [x], answer: x, rules: [] }, given: x, ok: true, ms: 900 }));
  const r = s.finish({ mode: 'look', amount: 10, signs: '+', answers }); assert.equal(r.ok, 2); assert.equal(r.points, 2); assert.equal(s.data.days[0]!.ms, 0); assert.equal(s.streak(), 1); assert.deepEqual(s.data.lastAvg, {}); assert.ok(s.data.trainDay);
});

test('решение по услышанному', () => {
  const hear = (s: string, tongue: 'ru' | 'uz' = 'ru', digits = 2, pair = false) => judge(readHeard(s), tongue, fitOf(digits, pair));
  assert.equal(hear('47 -1.93;470 -9.08;|-2.45|47.|-0.61'), 47);
  assert.equal(hear('100 -10.05;7 -43.45;|-1.88|Стол.|-0.93', 'ru', 3), 'again'); // «стол» — не «сто»
  assert.equal(hear('9 -18.55;1 -19.61;|-3.54|Нет.|-0.3'), null);
  assert.equal(hear('7 -11.13;100 -17.32;|-2.92|Семья.|-1.1', 'ru', 1), 'again');
  assert.equal(hear('998 -2.89;999 -3;|-8|x|-1', 'ru', 3), 'again');
  // «бир» по-узбекски на грани: русской сети хватило бы, узбекская просит повторить
  assert.equal(hear('1 -8.0;|-2|x|-1', 'ru', 1), 1); assert.equal(hear('1 -8.0;|-2|x|-1', 'uz', 1), 'again'); assert.equal(hear('47 -3;|-8|x|-1', 'uz'), 47);
  assert.equal(hear('|-0.4||0'), null); assert.equal(hear(''), null);
  // длина числа на соробане решает спор, но не подменяет сказанное
  const close = '47 -0.46;407 -0.9;|-3.88|47.|-1'; assert.equal(hear(close, 'uz', 2), 47); assert.equal(hear(close, 'uz', 3), 407);
  assert.equal(hear('59 -0.81;5009 -2.9;|-5.31|59.|-1', 'uz', 4), 'again'); assert.equal(hear('7 -0.5;|-6|7.|-1', 'uz', 2), 7); assert.equal(hear('47 -0.1;407 -9;|-3.7|47.|-1', 'uz', 3), 47);
  // «семь остаток один» засчитывается, только когда ждём два числа
  const two = `${7 + 2 * PAIR} -0.5;71 -4;|-5|7, остаток 1.|-1`; assert.equal(hear(two, 'ru', 4, true), 7 + 2 * PAIR); assert.equal(hear(two, 'ru', 2), 71); assert.equal(hear('7 -0.5;|-6|7.|-1', 'ru', 4, true), 7);
  assert.equal(hear('45144 -0.1;|-9|45 144.|-1', 'ru', 5), 45144);
});
test('пересчёт частоты сохраняет голос и глушит то, что выше 8 кГц', () => {
  for (const rate of [48000, 44100, 24000, 16000]) {
    const rms = (hz: number): [number, number] => { const down = createDown(rate), out: number[] = []; for (let i = 0; i < 60; i++) out.push(...down(Float32Array.from({ length: 882 }, (_, k) => Math.sin(2 * Math.PI * hz * (i * 882 + k) / rate)))); const mid = out.slice(400, -400); return [Math.sqrt(mid.reduce((s, v) => s + v * v, 0) / mid.length), out.length]; };
    const [low, n] = rms(1000); assert.ok(Math.abs(low - Math.SQRT1_2) < 0.01, `${rate}: ${low}`); assert.ok(Math.abs(n - 60 * 882 * 16000 / rate) < 40, `${rate}: ${n}`);
    if (rate > 20000) assert.ok(rms(rate / 2 - 800)[0] < 0.02, String(rate));
  }
});
