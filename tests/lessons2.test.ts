import test from 'node:test';
import assert from 'node:assert/strict';
import type { Problem } from '../src/types.ts';
import { LESSONS, PART1 } from '../src/course.ts';
import { applyMoves, digitsOf } from '../src/engine.ts';
import { goalOf, lessonSize, lessonText, movesOf, showCols } from '../src/lessons.ts';
import { HANDS, beadsOf, fits, isDiv, rungsOf, slot2, slotOf, tenthsOf, text2 } from '../src/lessons2.ts';
import { REST, answerText, makeTask, makeTasks } from '../src/tasks.ts';
import { nb } from '../src/ui.ts';

const all = LESSONS.slice(PART1).map((l) => ({ l, t: text2(l.n) })), beads = all.filter((x) => x.t.look === 'beads'), lad = all.filter((x) => x.t.look === 'lad'), ten = all.filter((x) => x.t.look === 'ten');
const plain = (s: string): string => s.replace(/\u00A0(?=\d{3}(\D|$))/g, '').replace(/\u00A0/g, ' ');

test('у каждого урока 31–60 есть показ, итог и упражнения', () => {
  assert.deepEqual([beads.length + lad.length + ten.length, beads.length], [30, 9]);
  for (const { l, t } of all) {
    assert.ok(t.samples.length >= (t.look === 'beads' ? 1 : 2) && t.samples.length <= 3, `урок ${l.n}`); for (const [p] of t.samples) assert.equal(p.task!.n, l.n, `урок ${l.n}`);
    const z = lessonSize(l.n); assert.ok(z.image === 0 && z.test === 10 && z.fade >= 5 && z.hands <= 5, `урок ${l.n}`);
    const steps = t.look === 'beads' ? lessonText(l.n).steps.length : t.samples.reduce((a, [p, intro]) => a + (t.look === 'lad' ? rungsOf(p, intro) : tenthsOf(p, intro)).length, 0);
    assert.ok(steps >= 5 && steps <= 16, `урок ${l.n}: шагов ${steps}`);
  }
});

test('косточки: ходы возможны, числа сходятся, соробан помещается на телефон', () => {
  for (const { l } of beads) {
    const { steps } = lessonText(l.n), cols = showCols(l.n); assert.ok(cols >= 2 && cols <= 7, `урок ${l.n}: ${cols} столбиков`);
    steps.forEach((s, i) => {
      const where = `урок ${l.n}, шаг ${i + 1} (${s.eq})`, moves = movesOf(s, cols); assert.equal(Number(applyMoves(digitsOf(s.at, cols), moves).join('')), goalOf(s), where); assert.equal(moves.length > 0, s.do !== 'say', where);
      const prev = steps[i - 1]; if (s.do === 'show') assert.equal(goalOf(prev!), s.at, `${where}: показ не продолжает предыдущий`);
      if (s.rich) assert.equal(plain(s.rich.replace(/<[^>]+>/g, '')), plain(s.eq), where);
      // итог в крупной строке — то, что стоит на соробане
      const m = plain(s.eq).match(/^(\d+) ([×÷]) (\d+) = (\d+)(?:, остаток (\d+))?$/); if (m && s.do === 'say') { const [, a, op, b, c, r] = m; assert.equal(op === '×' ? +a! * +b! : Math.floor(+a! / +b!), +c!, where); if (r) assert.equal(+a! % +b!, +r, where); if (op === '×') assert.equal(s.at, +c!, where); }
    });
  }
});

test('деление на соробане: справа остаток, слева ответ, между ними пустой столбик', () => {
  for (const { l } of beads.filter((x) => isDiv(x.l.n))) {
    const b = slot2(l.n), big = 10 ** (b + 1); let seen = 0;
    for (const s of lessonText(l.n).steps) {
      const end = goalOf(s); assert.equal(Math.floor(end / 10 ** b) % 10, 0, `урок ${l.n}: середина занята`);
      if (!s.marks || s.do === 'try') continue; seen++; assert.equal(plain(s.marks[1]), String(end % big), `урок ${l.n} (${s.eq}): остаток`);
      // пока ответ не закончен, его цифры стоят в старших столбиках; нулевую цифру косточками не видно
      const q = String(Math.floor(end / big)); assert.ok(s.marks[0] === '' ? q === '0' : (q.startsWith(plain(s.marks[0])) || q === plain(s.marks[0])), `урок ${l.n} (${s.eq}): ответ ${s.marks[0]} при ${q}`);
    }
    assert.ok(seen > 3, `урок ${l.n}: ${seen}`);
  }
});

test('«руками»: начало и конец верны для любого задания', () => {
  for (const n of Object.keys(HANDS).map(Number)) {
    assert.equal(text2(n).look, n === 51 ? 'lad' : 'beads', `урок ${n}`);
    for (let k = 0; k < 40; k++) {
      const set = makeTasks(n, HANDS[n]!, Math.random, fits), div = set[0]!.task!.calc![1] === '÷', b = div ? Math.max(...set.map((p) => slotOf(p.task!.calc![0]))) : 0;
      for (const p of set) { const { from, to } = beadsOf(p, b), [a, , d] = p.task!.calc!; if (div) { assert.equal(from, a); assert.equal(Math.floor(to / 10 ** (b + 1)) * d + to % 10 ** b, a); assert.ok(String(to).length <= 7, p.task!.text); } else assert.deepEqual([from, to], [0, a * d]); }
    }
  }
});

test('лесенка: первая строка — сам пример, последняя даёт ответ', () => {
  for (const { l, t } of lad) for (const [p, intro] of t.samples) {
    const r = rungsOf(p, intro); assert.equal(r[0]!.lines[0], p.task!.text); assert.equal(r.at(-1)!.lines.length, p.task!.why.length + 1); r.forEach((x, i) => assert.equal(x.lines.length, i + 1));
    assert.ok(plain(r.at(-1)!.lines.at(-1)!).includes(plain(answerText(p)).split(' ')[0]!.replace('%', '')), `урок ${l.n}: ${r.at(-1)!.lines.at(-1)}`);
  }
});

test('проценты: горит столько косточек, сколько процентов', () => {
  for (const { l, t } of ten) for (const [p, intro] of t.samples) {
    const list = tenthsOf(p, intro), last = list.at(-1)!, [, P, A] = plain(p.task!.text).match(/^(\d+)% от (\d+)$/)!; assert.equal(list[0]!.on, 0);
    assert.ok(Math.abs(last.on * 10 - +P!) < 1e-9, `урок ${l.n}: ${P}% и ${last.on}`);
    for (const x of list) for (const [q, v] of x.list) assert.equal(+plain(v).replace(',', '.'), q * +A! / 100, `урок ${l.n}: ${q}%`);
  }
});

const texts = (): [string, string][] => [
  ...all.flatMap(({ l, t }): [string, string][] => [[`урок ${l.n}, итог`, t.done], ...t.samples.map(([, x], i): [string, string] => [`урок ${l.n}, пример ${i + 1}`, x]), ...(t.you ? [[`урок ${l.n}, вы`, t.you[1]] as [string, string]] : [])]),
  ...beads.flatMap(({ l }) => lessonText(l.n).steps.map((s, i): [string, string] => [`урок ${l.n}, шаг ${i + 1}`, s.text])),
  ...all.flatMap(({ l }) => Array.from({ length: 60 }, () => makeTask(l.n)).flatMap((p: Problem) => p.task!.why.map(([, x]): [string, string] => [`урок ${l.n}, разбор ${p.task!.text}`, x]))),
];
test('тексты короткие, на «вы», без восклицаний, с настоящим минусом', () => {
  for (const [where, t] of texts()) {
    assert.ok(t.length >= 4 && t.length <= 120, `${where}: ${t.length} знаков «${t}»`);
    assert.ok(!/!|…|\.\./.test(t), `${where}: знаки «${t}»`);
    assert.ok(!/(^|[^а-яё])(ты|тебе|тебя|твой|твоя|твоё|твои|давай|молодец|супер|отлично|легко|просто)([^а-яё]|$)/i.test(t), `${where}: слова «${t}»`);
    assert.ok(!/-\d|\d-| - |–/.test(t), `${where}: дефис вместо минуса «${t}»`);
    assert.ok(/[.?]$/.test(t) && !/ {2}|\s$/.test(t) && /^[А-ЯЁ\d]/.test(t), `${where}: «${t}»`);
    assert.ok(!/\d{4}/.test(t), `${where}: у тысяч нужен пробел «${t}»`);
    assert.ok(!/бусин|колонк|абакус|стержен|undefined|NaN/i.test(t), `${where}: «${t}»`);
  }
});

test('nb: равенства и короткие слова не рвутся, сами слова не меняются', () => {
  for (const [, t] of texts()) assert.equal(nb(t).replace(/\u00A0/g, ' '), t.replace(/\u00A0/g, ' '));
  assert.equal(nb('40 × 8 = 320 и на 3 раза'), '40\u00A0×\u00A08\u00A0=\u00A0320 и\u00A0на\u00A03\u00A0раза'); assert.equal(REST, 1000);
});
