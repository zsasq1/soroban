import test from 'node:test';
import assert from 'node:assert/strict';
import type { Digit, Move, RuleId, Sign, Step } from '../src/types.ts';
import { applyMoves, carryRule, colsFor, digitsOf, explain, formulaOf, movesToSet, problem, ruleFor, rulesInStep, rulesOf } from '../src/engine.ts';

const seeded = (s: number) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** «+6 = +1 − 5 + 10» → [1, −5, 10] */
const parts = (formula: string): number[] => (formula.split(' = ')[1] ?? formula).replace(/ /g, '').match(/[+−]\d+/g)!.map((x) => Number(x.replace('−', '-')));
const worth = (m: Move): number => (m.part === 'heaven' ? 5 * m.n : m.n);

/** Проверка без assert внутри: пар полтора миллиона */
const walk = (start: number, term: number): void => {
  const fail = (why: string): never => { throw new Error(`${start} ${term}: ${why}`); };
  const cols = String(Math.max(start, start + term)).length, size = String(Math.abs(term)), steps = explain(start, term);
  let digits = digitsOf(start, cols), value = start, seen = 0, lastPlace = size.length;
  for (const s of steps) {
    if (s.before !== value) fail('before');
    if (s.place >= lastPlace) fail('порядок разрядов');
    lastPlace = s.place;
    digits = applyMoves(digits, s.moves);
    value = Number(digits.join(''));
    if (s.after !== value) fail(`after ${s.after}, на соробане ${value}`);
    if (String(s.digit) !== size[size.length - 1 - s.place]) fail('цифра');
    if (s.sign !== (term < 0 ? -1 : 1)) fail('знак');
    if (s.formula !== formulaOf(s.rule) || !s.formula.startsWith((term < 0 ? '−' : '+') + s.digit)) fail('формула');
    seen++;
  }
  if (value !== start + term) fail(`итог ${value}`);
  if (seen !== size.replace(/0/g, '').length) fail('число шагов');
};

test('сложение: все пары 0–999', () => { for (let a = 0; a < 1000; a++) for (let b = 0; b < 1000; b++) walk(a, b); });
test('вычитание: все пары 0–999 с неотрицательным итогом', () => { for (let a = 0; a < 1000; a++) for (let b = 1; b <= a; b++) walk(a, -b); });
test('20 000 случайных четырёхзначных', () => {
  const rnd = seeded(20270101), four = () => 1000 + Math.floor(rnd() * 9000);
  for (let i = 0; i < 20000; i++) { const a = four(), b = four(); walk(a, b); walk(Math.max(a, b), -Math.min(a, b)); }
});

const show = (a: number, b: number): string => explain(a, b).map((s) => `${s.rule}: ${s.moves.map((m) => `${m.col}${m.part === 'heaven' ? 'в' : 'н'}${m.n > 0 ? '+' : ''}${m.n}`).join(' ')}`).join(' | ');
test('разобранные руками случаи', () => {
  const cases: [number, number, string, RuleId[]][] = [
    [3, 4, 'five+4: 0в+1 0н-1', ['five+4']],
    [7, -4, 'five-4: 0н+1 0в-1', ['five-4']],
    [4, 1, 'five+1: 0в+1 0н-4', ['five+1']],
    [5, -1, 'five-1: 0н+4 0в-1', ['five-1']],
    [5, 6, 'mixed+6: 1н+1 1в-1 0н+1', ['mixed+6', 'direct+1']],
    [11, -6, 'mixed-6: 0н-1 1в+1 1н-1', ['mixed-6', 'direct-1']],
    [99, 1, 'ten+1: 2в-1 2н-4 1в-1 1н-4 0н+1', ['ten+1', 'chain+1', 'direct+1']],
    [100, -1, 'ten-1: 0н-1 1в+1 1н+4 2в+1 2н+4', ['ten-1', 'chain-1', 'direct-1']],
    [999, 1, 'ten+1: 3в-1 3н-4 2в-1 2н-4 1в-1 1н-4 0н+1', ['ten+1', 'chain+1', 'direct+1']],
    [1000, -1, 'ten-1: 0н-1 1в+1 1н+4 2в+1 2н+4 3в+1 3н+4', ['ten-1', 'chain-1', 'direct-1']],
    [47, 38, 'five+3: 0в+1 0н-2 | ten+8: 1н-2 0н+1', ['five+3', 'ten+8', 'direct+1']],
    [2, 7, 'direct+7: 0в+1 0н+2', ['direct+7']],
    [48, 5, 'ten+5: 1в-1 0в+1 0н-4', ['ten+5', 'five+1']],
  ];
  for (const [a, b, moves, rules] of cases) {
    assert.equal(show(a, b), moves, `${a} ${b}`);
    assert.deepEqual(rulesOf([a, b]), rules, `${a} ${b}`);
  }
});

test('формулы как на экране', () => {
  const want: Partial<Record<RuleId, string>> = {
    'direct+2': '+2', 'direct-7': '−7', 'five+4': '+4 = +5 − 1', 'five-4': '−4 = +1 − 5', 'ten+9': '+9 = −1 + 10', 'ten-9': '−9 = −10 + 1',
    'mixed+6': '+6 = +1 − 5 + 10', 'mixed-6': '−6 = −10 + 5 − 1', 'chain+1': '+1 = −9 + 10', 'chain-1': '−1 = −10 + 9',
  };
  for (const [r, f] of Object.entries(want)) assert.equal(formulaOf(r as RuleId), f);
});

test('приём, формула и ходы говорят об одном: все цифры и знаки', () => {
  for (const sign of [1, -1] as Sign[]) for (let d = 0; d < 10; d++) for (let n = 1; n < 10; n++) {
    // слева стоит 2: её хватает и на перенос, и на заём
    const s = explain(20 + d, sign * n)[0]!, name = `${d} ${sign * n} ${s.rule}`, list = parts(s.formula);
    assert.equal(s.rule, ruleFor(d, sign, n as Digit), name);
    assert.equal(list.reduce((a, b) => a + b, 0), sign * n, name);
    const own = s.moves.filter((m) => m.col === 1).map(worth), other = s.moves.filter((m) => m.col === 0).map(worth);
    const small = list.filter((x) => Math.abs(x) !== 10);
    const through5 = new Set(own.map(Math.sign)).size > 1;
    const kind = other.length ? (through5 ? 'mixed' : 'ten') : through5 ? 'five' : 'direct';
    assert.ok(s.rule.startsWith(kind), name);
    if (through5) assert.deepEqual(own, small, name);
    else assert.equal(own.reduce((a, b) => a + b, 0), small.reduce((a, b) => a + b, 0), name);
    assert.deepEqual(other, list.length > small.length ? [sign] : [], name);
    // перенос делают в конце, заём — в начале, и формула записана так же
    if (other.length) { assert.equal(s.moves.at(sign > 0 ? -1 : 0)!.col, 0, name); assert.equal(list.at(sign > 0 ? -1 : 0), 10 * sign, name); }
  }
});

test('rulesInStep: сам приём и переносы', () => {
  const at = (a: number, b: number, i = 0): RuleId[] => rulesInStep(explain(a, b)[i] as Step);
  assert.deepEqual(at(999, 1), ['ten+1', 'chain+1', 'chain+1', 'direct+1']);
  assert.deepEqual(at(47, 5), ['ten+5', 'five+1']);
  assert.deepEqual(at(50, -3), ['ten-3', 'five-1']);
  assert.deepEqual(at(47, 38, 0), ['five+3']);
  const rnd = seeded(5);
  for (let i = 0; i < 2000; i++) {
    const a = Math.floor(rnd() * 5000), b = Math.floor(rnd() * 5000);
    assert.deepEqual([...new Set(explain(a, b).flatMap(rulesInStep))], rulesOf([a, b]));
  }
  assert.equal(carryRule(9, 1), 'chain+1'); assert.equal(carryRule(0, -1), 'chain-1'); assert.equal(carryRule(4, 1), 'five+1'); assert.equal(carryRule(5, -1), 'five-1');
});

test('набор числа, столбики, пример целиком', () => {
  for (let v = 0; v < 10000; v += 7) assert.deepEqual(applyMoves([0, 0, 0, 0], movesToSet(v, 4)), digitsOf(v, 4));
  assert.equal(colsFor([99, 1, -50]), 3);
  assert.equal(colsFor([7]), 1);
  assert.deepEqual(problem([56, -27, 8]).answer, 37);
  assert.deepEqual(explain(5, 0), []);
  assert.equal(explain(3, 4, 5)[0]!.moves[0]!.col, 4);
});

test('невозможное — ошибка', () => {
  const bad: [number[], Move[]][] = [
    [[4], [{ col: 0, part: 'earth', n: 1 }]], [[0], [{ col: 0, part: 'earth', n: -1 }]], [[5], [{ col: 0, part: 'heaven', n: 1 }]],
    [[4], [{ col: 0, part: 'heaven', n: -1 }]], [[1], [{ col: 1, part: 'earth', n: 1 }]], [[1], [{ col: 0, part: 'earth', n: 0 }]], [[1], [{ col: 0, part: 'earth', n: 0.5 }]],
  ];
  for (const [d, m] of bad) assert.throws(() => applyMoves(d, m));
  assert.throws(() => explain(3, -4));
  assert.throws(() => explain(99, 1, 2));
});
