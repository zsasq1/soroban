import test from 'node:test';
import assert from 'node:assert/strict';
import type { Problem, RuleId, SignChoice, Spec } from '../src/types.ts';
import { LESSONS, rulesAfter } from '../src/course.ts';
import { rulesOf } from '../src/engine.ts';
import { digitsAfter, findProblem, lessonSpec, makeProblem, makeSet, readNumbers, trainSpec } from '../src/generator.ts';

const seeded = (s: number) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const len = (n: number): number => String(Math.abs(n)).length;

const check = (p: Problem, spec: Spec, name: string): void => {
  const at = `${name}: ${p.terms.join(' ')}`, small = spec.short && p.terms.length > spec.short, top = spec.max ?? 99999;
  const [lo, hi] = small ? [Math.min(2, spec.digits[0]), Math.min(2, spec.digits[1])] : spec.digits, [low, high] = spec.rest ?? [lo, hi];
  let sum = 0;
  p.terms.forEach((t, i) => {
    assert.ok(Number.isInteger(t) && t !== 0, at);
    // единственное исключение: для заёма через ноль первое число трёхзначное
    const longer = i === 0 && hi < 3 && p.rules.includes('chain-1') && t >= 100 && t < 200;
    assert.ok(longer || (len(t) >= (i ? low : lo) && len(t) <= (i ? high : hi)), at);
    assert.ok(i === 0 ? t > 0 : spec.signs === '±' || (spec.signs === '+') === (t > 0), at);
    sum += t;
    assert.ok(sum >= 0 && sum <= top, at);
  });
  assert.equal(p.answer, sum, at);
  assert.ok(p.terms.length >= spec.terms[0] && p.terms.length <= spec.terms[1], at);
  assert.deepEqual(p.rules, rulesOf(p.terms), at);
  for (const r of p.rules) assert.ok(spec.allowed.includes(r), `${at} — ${r}`);
};

/** 1000 примеров подряд, как в приложении: с памятью о последних */
const run = (spec: Spec, seed: number, name: string, times: number[]): Problem[] => {
  const rnd = seeded(seed), set: Problem[] = [];
  for (let i = 0; i < 1000; i++) {
    const t = performance.now(), p = makeProblem(spec, rnd, set.slice(-20));
    times.push(performance.now() - t);
    set.push(p);
    check(p, spec, name);
    assert.notEqual(set.at(-2)?.terms.join(), p.terms.join(), `${name}: повтор подряд`);
  }
  return set;
};
/** Самый долгий вызов только печатаем: его может задержать соседняя программа. Строгое требование к остальным 99,9 % */
const speed = (times: number[]): string => {
  times.sort((a, b) => a - b);
  const avg = times.reduce((a, b) => a + b, 0) / times.length, tail = times[Math.floor(times.length * 0.999)]!;
  assert.ok(avg < 2 && tail < 10, `среднее ${avg} мс, 99,9 % быстрее ${tail} мс`);
  return `среднее ${avg.toFixed(3)} мс, 99,9 % быстрее ${tail.toFixed(2)} мс, самый долгий ${times.at(-1)!.toFixed(2)} мс`;
};
const quality = (set: Problem[], name: string): void => {
  assert.ok(set.filter((p) => p.answer === 0).length < 80, `${name}: слишком часто ответ 0`);
  assert.ok(set.filter((p, i) => i && p.terms[0] === set[i - 1]!.terms[0]).length < 150, `${name}: одно и то же первое число`);
};

test('уроки 4–30: по 1000 примеров', (t) => {
  const times: number[] = [];
  for (const l of LESSONS.slice(3)) {
    const spec = lessonSpec(l.n), name = `урок ${l.n}`, set = run(spec, l.n, name, times);
    assert.deepEqual([...spec.allowed], rulesAfter(l.n));
    if (spec.must!.length) for (const p of set) assert.ok(p.rules.some((r) => spec.must!.includes(r)), `${name}: нет нового приёма в ${p.terms.join(' ')}`);
    for (const r of l.teaches) {
      // +9 сразу возможно только из нуля, а первое число в уроке 4 от 1
      if (l.n === 4 && r === 'direct+9') continue;
      assert.ok(set.some((p) => p.rules.includes(r)), `${name}: ни разу нет ${r}`);
    }
    if (l.signs === '±') for (const s of [1, -1]) assert.ok(set.some((p) => p.terms.slice(1).some((x) => Math.sign(x) === s)), `${name}: только один знак`);
    quality(set, name);
  }
  t.diagnostic(speed(times));
});

test('раздел «Примеры»: done 0–30, оба выбора знаков', (t) => {
  const times: number[] = [];
  for (let done = 0; done <= 30; done++) for (const signs of ['+', '±'] as SignChoice[]) {
    const spec = trainSpec(done, signs), name = `done ${done} ${signs}`, set = run(spec, 100 + done, name, times);
    const known = new Set<RuleId>(rulesAfter(Math.max(5, done)));
    assert.ok(set.every((p) => p.rules.every((r) => known.has(r))), name);
    if (signs === '±') {
      const minus = set.flatMap((p) => p.terms.slice(1)).filter((x) => x < 0).length / set.flatMap((p) => p.terms.slice(1)).length;
      assert.ok(minus > 0.25 && minus < 0.75, `${name}: минусов ${minus}`);
    }
    // каждый пройденный приём, кроме самых простых, попадается в тренировке
    for (const r of spec.must!) if (signs === '±' || r.includes('+')) assert.ok(set.some((p) => p.rules.includes(r)), `${name}: ни разу нет ${r}`);
    quality(set, name);
  }
  t.diagnostic(speed(times));
});

test('условия тренировки растут и не уменьшаются', () => {
  for (let d = 1; d <= 30; d++) {
    const a = trainSpec(d - 1, '±'), b = trainSpec(d, '±');
    assert.ok(b.digits[1] >= a.digits[1] && b.terms[1] >= a.terms[1] && b.allowed.length >= a.allowed.length);
  }
  for (const d of [0, 1, 2, 3]) {
    const s = trainSpec(d, '±');
    assert.deepEqual([...s.digits, ...s.terms], [1, 1, 2, 2]);
    assert.ok(s.allowed.every((r) => r.startsWith('direct')));
  }
  assert.deepEqual([0, 5, 6, 28, 29, 30].map(digitsAfter), [1, 1, 2, 2, 3, 4]);
});

test('уроки 12–24: переноса через 9 ещё нет', () => {
  for (let n = 12; n <= 24; n++) for (const p of makeSet(lessonSpec(n), 300, seeded(n))) assert.ok(!p.rules.some((r) => r.startsWith('chain')), p.terms.join(' '));
});

test('до урока 24 два двузначных с переходом не встречаются ни в уроках, ни в тренировке', () => {
  const early = (p: Problem): boolean => p.rules.some((r) => r.startsWith('ten') || r.startsWith('mixed')) && (p.terms.slice(1).some((t) => Math.abs(t) > 9) || p.terms.reduce((s, t) => (s.push(s.at(-1)! + t), s), [0]).some((x) => x > 99));
  for (let n = 12; n < 24; n++) {
    for (const p of makeSet(lessonSpec(n), 500, seeded(n))) assert.ok(!early(p), `урок ${n}: ${p.terms.join(' ')}`);
    for (const signs of ['+', '±'] as SignChoice[]) for (const p of makeSet(trainSpec(n, signs), 500, seeded(n))) assert.ok(!early(p), `done ${n}: ${p.terms.join(' ')}`);
  }
  assert.ok(makeSet(lessonSpec(24), 100, seeded(1)).some(early), 'в уроке 24 они есть');
});

test('длинные цепочки из чисел до двузначных, трёхзначных и четырёхзначных не больше трёх подряд', () => {
  for (const done of [29, 30]) {
    const set = makeSet(trainSpec(done, '±'), 600, seeded(done)), big = (p: Problem): boolean => p.terms.some((t) => Math.abs(t) > 199);
    for (const p of set) assert.ok(p.terms.length <= 3 || !big(p), p.terms.join(' '));
    assert.ok(set.some(big) && set.some((p) => p.terms.length === 5), `done ${done}`);
  }
});

test('невыполнимые условия: всегда есть пример, и быстро', () => {
  const plus = (terms: [number, number], more: Partial<Spec> = {}): Spec => ({ allowed: rulesAfter(5), digits: [1, 1], terms, signs: '+', ...more });
  const odd: Spec[] = [
    plus([7, 7]), plus([40, 40]), plus([2, 2], { must: ['ten-9'] }), plus([2, 3], { must: ['direct+9'] }), plus([1, 1]), { ...lessonSpec(1) }, { ...lessonSpec(3) },
    plus([2, 2], { allowed: [] }), plus([2, 2], { allowed: ['ten+1'], must: ['ten+1'] }), plus([3, 3], { allowed: rulesAfter(12), must: ['ten+9'] }),
  ];
  const rnd = seeded(3);
  for (const [i, spec] of odd.entries()) for (let k = 0; k < 50; k++) {
    const t = performance.now(), p = makeProblem(spec, rnd), ms = performance.now() - t;
    assert.ok(p.terms.length > 0 && p.answer >= 0 && ms < 200, `условие ${i}: ${p.terms.join(' ')}, ${ms} мс`);
    assert.ok(p.rules.every((r) => spec.allowed.includes(r)), `условие ${i}`);
  }
  assert.equal(findProblem(plus([7, 7]), rnd), null);
  // пять однозначных без переносов: подходит только набор 1, 1, 1, 1, 5
  assert.equal(findProblem(plus([5, 5]), rnd)?.answer, 9);
});

test('набор без близких повторов', () => {
  for (const n of [4, 9, 16, 24, 30]) {
    const set = makeSet(lessonSpec(n), 50, seeded(n)).map((p) => p.terms.join());
    set.forEach((x, i) => assert.ok(!set.slice(Math.max(0, i - 3), i).includes(x), `урок ${n}: ${x}`));
  }
});

test('числа для чтения', () => {
  const range = (n: number): number[] => readNumbers(n, 500, seeded(n));
  const edge = (a: number[]): [number, number] => [Math.min(...a), Math.max(...a)];
  assert.deepEqual(edge(range(1)), [0, 4]);
  assert.deepEqual(edge(range(2)), [0, 9]);
  assert.deepEqual(edge(range(3)), [10, 99]);
  for (let n = 1; n <= 30; n++) {
    const a = range(n), d = LESSONS[n - 1]!.digits;
    a.forEach((x, i) => assert.ok(x !== a[i - 1] && Number.isInteger(x) && len(x) <= d[1] && (d[0] === 1 || len(x) >= d[0]), `урок ${n}: ${x}`));
  }
  assert.equal(new Set(readNumbers(2, 10, seeded(1))).size, 10);
  assert.deepEqual(readNumbers(5, 0), []);
});
