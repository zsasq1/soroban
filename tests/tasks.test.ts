import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LESSONS, PART1 } from '../src/course.ts';
import { LESSON_TASKS, PAIRS, REST, answerText, keyOf, makeTask, makeTasks, percentParts, tableTask, trick } from '../src/tasks.ts';
import type { Problem } from '../src/types.ts';

/** Повторяемые случайные числа */
const seeded = (seed: number) => (): number => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const plain = (s: string): string => s.replace(/\u00A0(?=\d{3}(\D|$))/g, '').replace(/\u00A0/g, ' ').replace(/−/g, '-').replace(/(\d),(\d)/g, '$1.$2');
const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;
/** «40 × 8 = 320», «25% × 3 = 75%», «1.5 + 2» → верно ли */
const holds = (line: string): boolean | null => {
  const m = plain(line).replace(/%/g, '').match(/^([\d.]+(?: [+×÷-] [\d.]+)+) = ([\d.]+)$/); if (!m) return null;
  return near(Function(`return ${m[1]!.replace(/×/g, '*').replace(/÷/g, '/')}`)() as number, +m[2]!);
};
const SEEDS = 400;
const each = (f: (p: Problem, n: number, where: string) => void): void => { for (const n of LESSON_TASKS) for (let i = 0; i < SEEDS; i++) { const p = makeTask(n, seeded(n * 1000 + i)); f(p, n, `урок ${n}: ${p.task!.text} ${JSON.stringify(p.task!.rows ?? '')}`); } };

test('задания есть для каждого урока второй части', () => assert.deepEqual(LESSON_TASKS, LESSONS.slice(PART1).map((l) => l.n)));

test('ответ целый, положительный, помещается на панель и совпадает с примером', () => each((p, _n, where) => {
  const t = p.task!, a = p.answer; assert.ok(Number.isInteger(a) && a > 0 && a < 1e6, where);
  if (t.calc) { const [x, op, y] = t.calc; if (t.rest) assert.equal(a, Math.floor(x / y) * REST + x % y, where); else assert.ok(near(op === '×' ? x * y : x / y, a), where); }
  const s = plain(t.text); let m: RegExpMatchArray | null;
  if ((m = s.match(/^([\d.]+) ([×÷]) ([\d.]+)$/)) && !t.rest) assert.ok(near(m[2] === '×' ? +m[1]! * +m[3]! : +m[1]! / +m[3]!, a), where);
  else if ((m = s.match(/^(\d+)% от (\d+)$/))) assert.ok(near(+m[1]! * +m[2]! / 100, a), where);
  else if ((m = s.match(/^(\d+) ([+-]) (\d+)%$/))) assert.ok(near(+m[1]! * (100 + (m[2] === '+' ? 1 : -1) * +m[3]!) / 100, a), where);
  else if ((m = s.match(/^(\d+) от (\d+)$/))) { assert.ok(near(+m[1]! / +m[2]! * 100, a), where); assert.equal(t.unit, '%'); }
  else if ((m = s.match(/^([⅓⅔¼¾⅕⅖⅗⅘⅚⅜⅝⅞]) от (\d+)$/))) assert.ok(near(m[1]!.normalize('NFKD').split('⁄').map(Number).reduce((u, d) => u / d) * +m[2]!, a), where);
  else if (!t.rest) assert.ok(t.rows && /\?$/.test(t.text), where);
}));

test('каждая строка разбора верна, последняя даёт ответ', () => {
  let seen = 0;
  each((p, n, where) => {
    const { why } = p.task!; assert.ok(why.length >= 1 && why.length <= 6, `${where}: строк ${why.length}`);
    for (const [line, text] of why) {
      const ok = holds(line); if (ok !== null) { seen++; assert.ok(ok, `${where}: ${line}`); } else assert.match(plain(line), /^\d+% = [\d.]+$|, остаток \d$|^до \d+:\d\d — \d+ мин$/, `${where}: ${line}`);
      // равенства внутри пояснений тоже считаем
      for (const q of plain(text).match(/\d+(?: [+×÷-] \d+)+ = \d+/g) ?? []) assert.ok(holds(q), `${where}: ${q}`);
    }
    const last = plain(why.at(-1)![0]).replace(/%/g, ''); assert.ok(last.endsWith(' ' + p.answer) || p.task!.rest || n === 56 && last.startsWith(`${p.answer} = `) || (p.task!.calc && /^\d+ × \d+ = \d+$/.test(last) && last.includes(` ${p.answer} `)), `${where}: ${last}`);
  });
  assert.ok(seen > 15000, String(seen));
});

test('числа в пояснениях взяты из примера: «8 раз по 40», «осталось 56», «не больше 50»', () => each((p, _n, where) => {
  for (const [line, text] of p.task!.why) {
    const t = plain(text); let m: RegExpMatchArray | null;
    if ((m = t.match(/берём (\d+): это (\d+) раза? по (\d+)/))) assert.equal(+m[1]!, +m[2]! * +m[3]!, where);
    if ((m = t.match(/(\d+) × (\d+) — уже больше, чем (\d+)/))) assert.ok(+m[1]! * +m[2]! > +m[3]!, where);
    if ((m = t.match(/выходит (\d+)\. Но останется (\d+), там (\d+) войдёт ещё (?:(\d+) )?раз/))) assert.ok(+m[2]! >= +m[3]! * +(m[4] ?? 1) && +m[2]! < +m[3]! * +(m[4] ?? 1) * 2, `${where}: ${t}`);
    if ((m = t.match(/(\d+) меньше (\d+)\.$/))) assert.ok(+m[1]! < +m[2]!, where);
    assert.ok(!/NaN|undefined|Infinity|\d\.\d{2,}/.test(line + t), `${where}: ${line} ${t}`);
  }
}));

test('тема урока соблюдена', () => each((p, n, where) => {
  const c = p.task!.calc, q = c && c[1] === '÷' ? Math.floor(c[0] / c[2]) : 0;
  if (n === 31) assert.ok(c![0] % 10 * c![2] < 10, where);
  if (n === 32) assert.ok(c![0] % 10 * c![2] > 9, where);
  if (n === 35) assert.ok([...String(c![0])].length >= 2 && String(q).length === String(c![0]).length && [...String(c![0])].every((d) => +d % c![2] === 0), where);
  if (n === 36) assert.ok(c![0] % 10 === q % 10 * c![2] % 10 && q % 10 * c![2] > 9, where);
  if (n === 37) assert.ok(String(q).includes('0'), where);
  if (n === 38) assert.ok(c![0] % c![2] > 0 && q < 10, where);
  if (n === 47 || n === 48) assert.ok(c![0] % 10 && c![2] % 10 && c![2] > 9, where);
  if (n === 49 || n === 50) assert.ok(c![0] % c![2] === 0 && c![2] > 11 && q > 11, where);
}));

test('в наборе из 12 заданий нет повторов', () => { for (const n of LESSON_TASKS) { const set = makeTasks(n, 12, seeded(n)).map(keyOf); assert.equal(new Set(set).size, set.length, `урок ${n}: ${set.join(' | ')}`); } });

test('проценты складываются из кусков', () => {
  for (let p = 1; p < 100; p++) { const parts = percentParts(p, 1200), last = parts.at(-1)!; assert.equal(last[0], p); assert.ok(near(last[1], p * 12), String(p)); }
});

test('таблица: 36 пар, подсказка верна', () => {
  assert.equal(PAIRS.length, 36);
  for (const k of PAIRS) { const a = +k[0]!, b = +k[1]!; assert.equal(tableTask(a, b).answer, a * b); const t = trick(a, b); assert.equal(t, trick(b, a)); for (const q of plain(t).match(/\d+ [+-] \d+ = \d+/g) ?? []) assert.ok(holds(q), t); assert.ok(t.includes(String(a * b)) || (a === 7 && b > 6) || a === 8, t); }
});

test('ответ словами', () => {
  const p = makeTask(38, seeded(1)); assert.match(answerText(p), /^\d ост\. \d$/);
  assert.match(answerText(makeTask(56, seeded(2))), /^\d+%$/); assert.match(answerText(makeTask(57, seeded(3))), /^[\d\u00A0]+\u00A0₽$/);
});

test('подсказка есть у каждого задания и не содержит всего решения', () => {
  for (const n of LESSON_TASKS) { const r = seeded(n * 31); for (let i = 0; i < SEEDS; i++) {
    const p = makeTask(n, r), { text, hint, why, rest } = p.task!, lines = hint ?? why.slice(0, -1).map(([l]) => l), last = why.at(-1)![0];
    assert.ok(lines.length, `${n}: ${text}`); if (why.length > 1) assert.ok(!lines.includes(last), `${n}: ${text}`);
    if (rest) assert.equal(lines.length, 1); if (n === 54 && text.includes('50%') && text.includes('−')) assert.ok(!lines.join().includes('='));
    for (const l of [text, ...lines, ...why.flat()]) assert.doesNotMatch(l, /\d{4}/, `${n}: ${l}`);
  } }
});
