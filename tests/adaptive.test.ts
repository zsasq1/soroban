import test from 'node:test';
import assert from 'node:assert/strict';
import type { Answer, FlashLevel, Progress, RuleId, RuleStat, SignChoice } from '../src/types.ts';
import { rulesAfter } from '../src/course.ts';
import { problem } from '../src/engine.ts';
import { advice, firstFlash, flashProblem, nextFlash, nextFlashAt, warmupSet, weakSpots } from '../src/adaptive.ts';

const seeded = (s: number) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const level = (p: Partial<FlashLevel> = {}): FlashLevel => ({ ms: 2000, count: 4, digits: 1, ups: 0, fails: 0, ...p });
const stat = (ok: number, bad: number, ms = 3000): RuleStat => ({ ok, bad, last: [...Array<0>(bad).fill(0), ...Array<1>(ok).fill(1)].slice(-20), ms });
const progress = (done: number, rules: Progress['rules'] = {}): Progress => ({
  v: 1, done, draft: null, rules, days: [], points: 0, flash: { '+': null, '±': null }, records: { flash: {}, examples: {}, streak: 0 },
  lastAvg: {}, warmupDay: null, trainDay: null, settings: { motion: true, installSeen: false, setup: { amount: 10, signs: '+' } },
});

test('старт вспышек', () => {
  for (let d = 0; d <= 30; d++) {
    const l = firstFlash(d);
    assert.ok(l.ms >= 1800 && l.ms <= 2500 && l.count >= 3 && l.count <= 5 && l.digits === 1 && !l.ups && !l.fails);
    if (d) assert.ok(l.ms <= firstFlash(d - 1).ms && l.count >= firstFlash(d - 1).count);
  }
});

test('скорость и длина растут по очереди, у скорости есть граница, у длины нет', () => {
  let l = level();
  const turns: string[] = [];
  for (let i = 0; i < 10; i++) { const n = nextFlash(l, true); turns.push(n.ms < l.ms && n.count === l.count ? 'скорость' : n.ms === l.ms && n.count === l.count + 1 ? 'длина' : '?'); l = n; }
  assert.deepEqual(turns, Array.from({ length: 10 }, (_, i) => (i % 2 ? 'длина' : 'скорость')));
  let step = Infinity;
  for (l = level({ ms: 4000, digits: 4 }); l.ms > 250;) { const n = nextFlash({ ...l, ups: 0 }, true); assert.ok(n.ms < l.ms && l.ms - n.ms <= step); step = l.ms - n.ms; l = n; }
  l = level({ digits: 4 });
  for (let i = 0; i < 400; i++) { l = nextFlash(l, true); assert.ok(l.ms >= 250 && l.digits === 4); }
  assert.equal(l.ms, 250);
  assert.ok(l.count > 300);
});

test('цифр в числе больше, только когда уже быстро, длинно и пройдено', () => {
  let l = level(), before = l;
  while (l.digits === 1) { before = l; l = nextFlash(l, true); }
  assert.ok(before.ms <= 500 && before.count >= 12 && l.digits === 2 && l.ms > before.ms && l.count < before.count);
  for (const [done, top] of [[0, 1], [23, 1], [24, 2], [28, 2], [29, 3], [30, 4]] as const) {
    l = firstFlash(done);
    for (let i = 0; i < 300; i++) l = nextFlashAt(l, true, done);
    assert.equal(l.digits, top, `done ${done}`);
  }
});

test('после ошибок легче, одна случайная почти не отбрасывает', () => {
  const l = level({ ms: 1000, count: 9, ups: 11 }), one = nextFlash(l, false), two = nextFlash(one, false);
  assert.deepEqual(one, { ms: 1100, count: 8, digits: 1, ups: 11, fails: 1 });
  assert.ok(two.ms > one.ms && two.count < one.count && two.fails === 2);
  let back = one;
  for (let i = 0; i < 2; i++) back = nextFlash(back, true);
  assert.ok(back.ms === l.ms && back.count === l.count && back.fails === 0, 'двух верных хватает, чтобы вернуться');
  let low = l;
  for (let i = 0; i < 50; i++) low = nextFlash(low, false);
  assert.ok(low.ms === 4000 && low.count === 2);
  low = level({ digits: 3, ms: 1600, count: 5 });
  for (let i = 0; i < 50; i++) low = nextFlash(low, false);
  assert.equal(low.digits, 1);
});

test('уровень сам находит посильную сложность', () => {
  // ученик, которому тем труднее, чем длиннее цепочка и короче показ
  const rnd = seeded(8);
  for (const skill of [4, 8, 16]) {
    let l = firstFlash(6), ok = 0, hard = 0;
    for (let i = 0; i < 3000; i++) {
      const load = l.count * Math.sqrt(1000 / l.ms), right = rnd() < 1 / (1 + Math.exp((load - skill) * (6 / skill)));
      if (i >= 1000) { ok += right ? 1 : 0; hard += load; }
      l = nextFlashAt(l, right, 5);
    }
    assert.ok(ok / 2000 > 0.6 && ok / 2000 < 0.9, `умение ${skill}: верных ${ok / 2000}`);
    assert.ok(hard / 2000 > skill * 0.5 && hard / 2000 < skill * 1.3, `умение ${skill}: сложность ${hard / 2000}`);
  }
});

test('серии вспышек: ровно count чисел на пройденных приёмах', (t) => {
  const rnd = seeded(11);
  let worst = 0;
  for (let done = 0; done <= 30; done++) for (const signs of ['+', '±'] as SignChoice[]) for (const count of [2, 3, 5, 8, 12, 20, 40]) for (const digits of [1, 2, 4]) for (let k = 0; k < 5; k++) {
    const at = performance.now(), p = flashProblem(level({ count, digits }), done, signs, rnd);
    worst = Math.max(worst, performance.now() - at);
    const name = `done ${done} ${signs} ${count}×${digits}: ${p.terms.join(' ')}`, known = rulesAfter(Math.max(5, done));
    assert.equal(p.terms.length, count, name);
    assert.ok(p.rules.every((r) => known.includes(r)), name);
    assert.ok(p.terms.every((x) => String(Math.abs(x)).length <= Math.min(digits, done < 24 ? 1 : done < 29 ? 2 : done < 30 ? 3 : 4)), name);
    let sum = 0;
    for (const x of p.terms) { sum += x; assert.ok(sum >= 0 && sum <= 99999, name); }
    // минус при выборе «только +» — лишь там, где одни плюсы невозможны
    if (signs === '+' && (count <= 3 || (done >= 15 && count <= 20))) assert.ok(p.terms.every((x) => x > 0), name);
  }
  t.diagnostic(`самая долгая серия ${worst.toFixed(2)} мс`);
  assert.ok(worst < 200, `${worst} мс`);
});

test('слабые места', () => {
  assert.deepEqual(weakSpots({}), []);
  const good: Progress['rules'] = { 'five+4': stat(20, 0), 'five+3': stat(19, 1), 'ten+9': stat(10, 0, 3300), 'ten+8': stat(9, 1, 2800) };
  assert.deepEqual(weakSpots(good), []);
  assert.deepEqual(weakSpots({ 'five+4': stat(0, 4) }), [], 'четырёх ответов мало');
  const list = weakSpots({ ...good, 'five+2': stat(6, 4), 'mixed+6': stat(3, 7), 'five-1': stat(7, 3), 'ten-4': stat(5, 5) });
  assert.deepEqual(list.map((w) => w.rule), ['mixed+6', 'ten-4', 'five+2']);
  assert.deepEqual(list[0], { rule: 'mixed+6', formula: '+6 = +1 − 5 + 10', accuracy: 0.3, ms: 3000 });
  assert.equal(weakSpots({ 'five+2': stat(1, 9), 'mixed+6': stat(3, 7) }, 1).length, 1);
  assert.deepEqual(weakSpots({ ...good, 'mixed+7': stat(12, 0, 9000) }).map((w) => w.rule), ['mixed+7'], 'верно, но втрое дольше обычного');
  const mended: RuleStat = { ok: 25, bad: 15, last: Array<1>(20).fill(1), ms: 3000 };
  assert.deepEqual(weakSpots({ 'five+4': mended }), [], 'старые ошибки забываются');
});

test('разминка', () => {
  for (let done = 0; done <= 30; done++) {
    const set = warmupSet(progress(done), seeded(done)), known = rulesAfter(Math.max(5, done));
    assert.equal(set.length, 10);
    assert.ok(set.every((p) => p.terms.length > 1 && p.answer >= 0 && p.rules.every((r) => known.includes(r))), `done ${done}`);
    assert.ok(new Set(set.map((p) => p.terms.join())).size >= 9, `done ${done}: повторы`);
    // 100–199 бывает только первым числом: занять через ноль иначе не у кого
    assert.ok(set.every((p) => p.terms.every((t, i) => Math.abs(t) < 100 || (!i && t < 200))), `done ${done}: трёхзначные`);
    if (done < 5) assert.ok(set.every((p) => p.terms.every((t) => t > 0)), `done ${done}: вычитание ещё не пройдено`);
  }
  const weak: RuleId[] = ['five+3', 'ten-8'];
  const set = warmupSet(progress(20, { 'five+3': stat(4, 6), 'ten-8': stat(5, 5), 'five+4': stat(20, 0), 'chain+1': stat(0, 9) }), seeded(2));
  assert.ok(set.every((p) => p.rules.some((r) => weak.includes(r))));
  assert.ok(weak.every((r) => set.some((p) => p.rules.includes(r))));
  assert.ok(set.every((p) => !p.rules.includes('chain+1')), 'непройденное не попадает, даже если есть в статистике');
});

test('совет', () => {
  const a = (terms: number[], ok: boolean, ms = 4000): Answer => ({ problem: problem(terms), given: 0, ok, ms });
  const many = (n: number, f: (i: number) => Answer): Answer[] => Array.from({ length: n }, (_, i) => f(i));
  assert.equal(advice(many(10, () => a([3, 4], true)), {}), 'Без ошибок. Можно взять подход длиннее.');
  assert.equal(advice(many(10, () => a([3, 4], true)), {}, false), 'Без ошибок.', 'у разминки длины нет');
  assert.equal(advice([...many(8, () => a([1, 1], true)), ...many(3, () => a([5, 6], true, 15000))], {}), 'Без ошибок. Дольше всего вы считали с формулой +6 = +1 − 5 + 10.');
  const trouble = [...many(7, () => a([11, 22], true)), ...many(3, () => a([4, 3], false))];
  assert.equal(advice(trouble, { 'five+3': stat(5, 5) }), 'Труднее всего далась формула +3 = +5 − 2. Завтра в разминке её будет больше.');
  assert.equal(advice(trouble, {}), 'Труднее всего далась формула +3 = +5 − 2. Разберите её ещё раз.');
  assert.equal(advice([...many(9, () => a([1, 1], true)), a([4, 3], false)], {}), 'Одна ошибка. Посмотрите её разбор.');
  assert.equal(advice([...many(8, () => a([1, 1], true)), ...many(2, () => a([1, 2], false, 1500))], {}), 'Ошибались вы там, где отвечали быстрее обычного. Не торопитесь.');
  assert.equal(advice(many(6, () => a([1, 1], false)), {}), 'Ошибок пока много. Считайте медленнее, скорость придёт позже.');
  for (const s of [advice([], {}), advice([a([1, 1], false)], {}), advice([a([1, 1], true)], {})]) assert.match(s, /^[А-Я].*\.$/);
  for (const list of [trouble, many(6, () => a([1, 1], false))]) assert.doesNotMatch(advice(list, {}), /[!-]/);
});
