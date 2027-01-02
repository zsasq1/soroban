/* Задания второй части: уроки 31–60 и таблица умножения.
   У каждого сразу готов разбор по строкам: из него показ в уроке, бледнеющая подсказка и «Разобрать» */
import type { Ladder, Problem, Task } from './types.ts';
import { MINUS as M } from './course.ts';
import { expr, num as x, plural } from './ui.ts';

type Rnd = () => number;
type Line = [line: string, text: string];
const int = (rnd: Rnd, lo: number, hi: number): number => lo + Math.min(hi - lo, Math.floor(rnd() * (hi - lo + 1)));
const pick = <T>(rnd: Rnd, list: readonly T[]): T => list[int(rnd, 0, list.length - 1)]!;
/** тянуть, пока не подойдёт. Все условия ниже выполнимы, предел — чтобы ошибка в условии не повесила страницу */
const until = <T>(make: () => T, good: (v: T) => boolean): T => { let v = make(); for (let i = 0; i < 5000 && !good(v); i++) v = make(); return v; };

/** ответ с остатком хранится одним числом: частное · REST + остаток */
export const REST = 1000;
/** ответ словами: «47», «7 ост. 1», «45 ₽», «25%» */
export const answerText = (p: Problem, v = p.answer): string => {
  const t = p.task; if (t?.rest) return `${Math.floor(v / REST)} ост. ${v % REST}`;
  return x(v) + (!t?.unit ? '' : t.unit === '%' ? '%' : `\u00A0${t.unit}`);
};
/** пример с ответом одной строкой: в списке ошибок и в разборе */
export const lineOf = (p: Problem): string => p.task ? `${p.task.text}${p.task.rows ? ' ' : ' = '}${answerText(p)}` : p.terms.length < 2 ? x(p.answer) : `${expr(p.terms)} = ${x(p.answer)}`;
/** по этой строке узнаём повтор */
export const keyOf = (p: Problem): string => p.task ? p.task.text + (p.task.rows ?? []).join() : p.terms.join();

const task = (n: number, text: string, answer: number, why: Ladder, more: Partial<Task> = {}): Problem => ({ terms: [], answer, rules: [], task: { n, text, why, ...more } });
const times = (n: number): string => `${n}\u00A0${plural(n, 'раз', 'раза', 'раз')}`;
/** 236 → [200, 30, 6] */
export const partsOf = (a: number): number[] => [...String(a)].map((d, i, s) => +d * 10 ** (s.length - 1 - i)).filter(Boolean);
const placeOf = (p: number): string => p >= 100 ? 'сотни' : p >= 10 ? 'десятки' : 'единицы';

/* ---------- Таблица умножения ---------- */

export const PAIRS: readonly string[] = [2, 3, 4, 5, 6, 7, 8, 9].flatMap((a, i, all) => all.slice(i).map((b) => `${a}${b}`));
export const pairOf = (a: number, b: number): string => `${Math.min(a, b)}${Math.max(a, b)}`;
const ONE = ['', '', 'двойку', 'тройку', 'четвёрку', 'пятёрку', 'шестёрку', 'семёрку', 'восьмёрку', 'девятку'];
/** как запомнить клетку таблицы */
export const trick = (p: number, q: number): string => {
  const a = Math.min(p, q), b = Math.max(p, q), r = a * b;
  if (a === 7 && b === 8) return 'Цифры идут подряд: 5, 6, 7, 8. То есть 56 = 7 × 8.';
  if (a === 7 && b === 7) return 'Запомните как есть: семью семь — сорок девять.';
  if (a === 8 && b === 8) return 'Шестьдесят четыре — это 32 и ещё раз 32.';
  if (b === 9) return `Десять раз по ${a} — это ${a * 10}. Уберите одну ${ONE[a]}: ${a * 10} ${M} ${a} = ${r}.`;
  if (a === 2) return `Удвойте ${b}: ${b} + ${b} = ${r}.`;
  if (a === 3) return `Удвойте ${b} и добавьте ещё раз: ${b * 2} + ${b} = ${r}.`;
  if (a === 4) return `Удвойте ${b} дважды: ${b * 2}, потом ${r}.`;
  if (a === 5) return `Половина от ${b * 10} — это ${r}.`;
  return `Пять раз по ${b} — это ${b * 5}, и ещё раз: ${b * 5} + ${b} = ${r}.`;
};
export const tableTask = (a: number, b: number): Problem => task(0, `${a} × ${b}`, a * b, [[`${a} × ${b} = ${a * b}`, trick(a, b)]], { calc: [a, '×', b] });
/** та же таблица задом наперёд: 56 ÷ 8 */
const tableBack = (a: number, b: number): Problem => task(0, `${a * b} ÷ ${b}`, a, [[`${a} × ${b} = ${a * b}`, `Ищем в таблице, сколько раз по ${b} будет ${a * b}.`]], { calc: [a * b, '÷', b], hint: [`таблица на ${b}`] });

/* ---------- Умножение ---------- */

/** по разрядам: 40 × 8, 7 × 8, сложить */
const byParts = (a: number, b: number): Ladder => {
  const ps = partsOf(a); let sum = 0;
  const out = ps.map((p, i): Line => { const was = sum; sum += p * b; return [`${x(p)} × ${x(b)} = ${x(p * b)}`, !i ? `Сначала ${placeOf(p)}.` : `Потом ${placeOf(p)}.${i < ps.length - 1 ? ` Вместе ${x(was)} + ${x(p * b)} = ${x(sum)}.` : ''}`]; });
  const last = ps.at(-1)! * b; if (ps.length > 1) out.push([`${x(sum - last)} + ${x(last)} = ${x(sum)}`, 'Складываем.']);
  return out;
};
export const mul = (n: number, a: number, b: number, why: Ladder = byParts(a, b)): Problem => task(n, `${x(a)} × ${x(b)}`, a * b, why, { calc: [a, '×', b] });

const half = (n: number, a: number, m: 5 | 50 | 25): Problem => {
  const [part, tens, zero, name] = m === 5 ? [2, 10, 'Дописываем ноль.', 'Пять — это половина от десяти.'] as const : m === 50 ? [2, 100, 'Дописываем два нуля.', 'Пятьдесят — это половина от ста.'] as const : [4, 100, 'Дописываем два нуля.', 'Двадцать пять — это четверть от ста.'] as const;
  const cut = part === 2 ? 'Берём половину.' : 'Делим на 4: пополам и ещё раз пополам.';
  return mul(n, a, m, a % part === 0
    ? [[`${a} ÷ ${part} = ${a / part}`, `${name} ${cut}`], [`${a / part} × ${tens} = ${x(a * m)}`, zero]]
    : [[`${a} × ${tens} = ${x(a * tens)}`, `${name} ${zero}`], [`${x(a * tens)} ÷ ${part} = ${x(a * m)}`, cut]]);
};
const NEAR: Record<number, string> = { 1: 'одного', 2: 'двух' };
/** 47 × 99 = 4 700 − 47 */
const near = (n: number, a: number, m: number): Problem => {
  const round = Math.ceil(m / 10) * 10, k = round - m, all = a * round, over = a * k;
  return mul(n, a, m, [[`${a} × ${round} = ${x(all)}`, `${m} — это ${round} без ${NEAR[k]}.`], ...(k > 1 ? [[`${a} × ${k} = ${over}`, 'Столько взяли лишнего.'] as Line] : []), [`${x(all)} ${M} ${over} = ${x(a * m)}`, k > 1 ? 'Убираем лишнее.' : `Одно лишнее ${a} убираем.`]]);
};
const eleven = (n: number, a: number): Problem => {
  const t = Math.floor(a / 10), u = a % 10, s = t + u;
  return mul(n, a, 11, [[`${t} + ${u} = ${s}`, 'Складываем цифры числа.'], [`${a} × 11 = ${x(a * 11)}`, s < 10 ? `Ставим ${s} между ${t} и ${u}.` : `${s % 10} ставим в середину, 1 прибавляем к ${t}.`]]);
};
const fifteen = (n: number, a: number): Problem => mul(n, a, 15, [[`${a} × 10 = ${a * 10}`, '15 — это 10 и ещё половина от десяти.'], [`${a * 10} ÷ 2 = ${a * 5}`, 'Берём эту половину.'], [`${a * 10} + ${a * 5} = ${x(a * 15)}`, 'Складываем.']]);
/** 35 × 35 и соседи вроде 32 × 38: десятки одинаковые, единицы вместе дают 10 */
const twin = (n: number, t: number, u: number): Problem => {
  const a = t * 10 + u, b = t * 10 + 10 - u, tail = u * (10 - u), head: Line = [`${t} × ${t + 1} = ${t * (t + 1)}`, `${u === 5 ? '' : 'Десятки одинаковые, единицы вместе дают 10. '}Десятки умножаем на следующее число.`], sum = `${a} × ${b} = ${x(a * b)}`;
  return mul(n, a, b, u === 5 ? [head, [sum, 'Приписываем 25.']] : [head, [`${u} × ${10 - u} = ${tail}`, 'Перемножаем единицы.'], [sum, `Приписываем ${tail < 10 ? `0${tail}` : tail}.`]]);
};
const tens = (n: number, a: number, b: number): Problem => mul(n, a, b, [[`${a} × ${b / 10} = ${a * b / 10}`, 'Ноль пока убираем.'], [`${a * b / 10} × 10 = ${x(a * b)}`, 'Возвращаем ноль.']]);
const long = (n: number, a: number, b: number): Problem => {
  const u = b % 10, t = b - u;
  return mul(n, a, b, [[`${a} × ${t} = ${x(a * t)}`, 'Сначала на десятки.'], [`${a} × ${u} = ${x(a * u)}`, 'Потом на единицы.'], [`${x(a * t)} + ${x(a * u)} = ${x(a * b)}`, 'Складываем.']]);
};
/** почти круглое число удобнее округлить, остальные делим на десятки и единицы */
const inMind = (n: number, a: number, b: number): Problem => b % 10 > 7 ? near(n, a, b) : long(n, a, b);

/* ---------- Деление ---------- */

const div = (n: number, a: number, b: number): Problem => {
  const q = a / b, ps = partsOf(q), digits = [...String(q)]; let left = a;
  const out = ps.map((p, i): Line => { const was = left, take = p * b; left -= take; return [`${x(take)} ÷ ${b} = ${x(p)}`, (i ? `Осталось ${x(was)}. ` : '') + (take === was ? `Это ${times(b)} по ${p}.` : `Из ${x(was)} берём ${x(take)}: это ${times(b)} по ${p}.`)]; });
  const zero = n !== 37 ? '' : digits.slice(1, -1).includes('0') ? ' Десятков в ответе нет, на их месте 0.' : q % 10 === 0 ? ' Единиц в ответе нет, в конце 0.' : '';
  if (ps.length > 1) out.push([`${ps.map(x).join(' + ')} = ${x(q)}`, `Складываем части ответа.${zero}`]); else if (zero) out[0]![1] += zero;
  return task(n, `${x(a)} ÷ ${b}`, q, out, { calc: [a, '÷', b] });
};
/** на 4 в уме делят дважды пополам */
const divMind = (n: number, a: number, b: number): Problem => b === 4 ? task(n, `${x(a)} ÷ 4`, a / 4, [[`${x(a)} ÷ 2 = ${x(a / 2)}`, 'Разделить на 4 — значит дважды взять половину.'], [`${x(a / 2)} ÷ 2 = ${x(a / 4)}`, 'И ещё раз пополам.']], { calc: [a, '÷', b] }) : div(n, a, b);
const withRest = (n: number, a: number, b: number): Problem => {
  const q = Math.floor(a / b), r = a % b;
  return task(n, `${a} ÷ ${b}`, q * REST + r, [[`${q} × ${b} = ${q * b}`, `В таблице на ${b} это ближайшее число, которое не больше ${a}.`], [`${a} ${M} ${q * b} = ${r}`, `Это остаток. Он всегда меньше делителя: ${r} меньше ${b}.`], [`${q}, остаток ${r}`, 'Сначала называем частное, потом остаток.']], { calc: [a, '÷', b], rest: true, hint: [`${q} × ${b} = ${q * b}`] });
};
const unhalf = (n: number, q: number, m: 5 | 50 | 25): Problem => {
  const a = q * m, k = m === 25 ? 4 : 2, cut = m === 5 ? 10 : 100;
  return task(n, `${x(a)} ÷ ${m}`, q, [[`${x(a)} × ${k} = ${x(a * k)}`, m === 25 ? 'В сотне четыре раза по 25. Поэтому удваиваем дважды.' : `${m === 5 ? 'Пять — это половина от десяти.' : 'Пятьдесят — это половина от ста.'} Поэтому удваиваем.`], [`${x(a * k)} ÷ ${cut} = ${q}`, cut > 10 ? 'Убираем два нуля.' : 'Убираем ноль.']], { calc: [a, '÷', m] });
};
/** прикидка: делитель округляем до десятков и смотрим, сколько раз он помещается */
const guess = (left: number, b: number, unit: number): number => Math.min(9, Math.floor(left / (Math.round(b / 10) * 10 * unit)));
/** на сколько прикидка промахивается в каждой цифре ответа */
const misses = (a: number, b: number): number[] => { let left = a; return partsOf(a / b).map((p) => { const unit = 10 ** (String(p).length - 1), g = guess(left, b, unit); left -= p * b; return Math.abs(g - p / unit); }); };
const divLong = (n: number, a: number, b: number): Problem => {
  const q = a / b, ps = partsOf(q), round = Math.round(b / 10) * 10; let left = a;
  const out = ps.map((p, i): Line => {
    const was = left, unit = 10 ** (String(p).length - 1), g = guess(was, b, unit) * unit, take = p * b, start = i ? `Осталось ${x(was)}. ` : ''; left -= take;
    const why = take === was ? 'Подходит точно.' : `${b} × ${p + unit} — уже больше, чем ${x(was)}.`;
    return [`${b} × ${p} = ${x(take)}`, start + (n === 49 || round === b ? `${unit > 1 ? 'Ищем десятки. ' : ''}${why}`
      : `Считаем ${b} за ${round}, выходит ${g}. ` + (g === p ? why
      : g < p ? `Но останется ${x(was - g * b)}, там ${b} войдёт ещё ${unit > 1 ? times(unit) : 'раз'}. Берём ${p}.`
      : `Но ${b} × ${g} = ${x(b * g)}, это много. Берём ${p}.`))];
  });
  if (ps.length > 1) out.push([`${ps.join(' + ')} = ${q}`, 'Складываем части ответа.']);
  return task(n, `${x(a)} ÷ ${b}`, q, out, { calc: [a, '÷', b] });
};

/* ---------- На 10, 100 и 1 000 ---------- */
const dec = (m: number, f: number): string => String(m / 10 ** f).replace('.', ',');
const ZEROS = ['', 'ноль', 'два нуля', 'три нуля'];
/** m / 10^f умножить на 10^k */
const shiftUp = (n: number, m: number, f: number, k: number): Problem => {
  const by = 10 ** k, r = m * 10 ** (k - f), text = !f ? `Дописываем ${ZEROS[k]}.` : `Запятая уходит вправо на ${k}\u00A0${plural(k, 'знак', 'знака', 'знаков')}.${k > f ? ` Где цифр не хватило, дописываем ${ZEROS[k - f]}.` : ''}`, l = f ? dec(m, f) : x(m);
  return task(n, `${l} × ${x(by)}`, r, [[`${l} × ${x(by)} = ${x(r)}`, text]], { hint: [text.replace(/\.$/, '')] });
};
const shiftDown = (n: number, q: number, k: number): Problem => { const by = 10 ** k, text = `Убираем ${ZEROS[k]}.`; return task(n, `${x(q * by)} ÷ ${x(by)}`, q, [[`${x(q * by)} ÷ ${x(by)} = ${x(q)}`, text]], { hint: [text.replace('.', '')] }); };

/* ---------- Проценты и дроби ---------- */

/** Из каких кусков складывается процент: [процент, его часть от числа, пояснение]. Последний — весь ответ */
export const percentParts = (p: number, a: number): [percent: number, value: number, text: string][] => {
  const of = (q: number): number => q * a / 100, T = Math.floor(p / 10), F = p % 10 >= 5, O = p % 5, out: [number, number, string][] = [];
  if (T || F) out.push([10, of(10), 'Десятая часть числа.']);
  if (T > 1) out.push([T * 10, of(T * 10), `Десятую часть берём ${times(T)}.`]);
  if (F) out.push([5, of(5), 'Половина от десяти процентов.']);
  if (O) out.push([O, of(O), O > 1 ? `1% — это ${x(of(1))}. Берём ${times(O)}.` : 'Сотая часть числа.']);
  const sum = [T && T * 10, F && 5, O].filter((v): v is number => !!v);
  if (sum.length > 1) out.push([p, of(p), `Складываем: ${sum.map((v) => x(of(v))).join(' + ')} = ${x(of(p))}.`]);
  return out;
};
const pctWhy = (p: number, a: number): Ladder => {
  if (p === 50) return [[`${x(a)} ÷ 2 = ${x(a / 2)}`, '50% — это половина.']];
  if (p === 25 || p === 75) return [[`${x(a)} ÷ 4 = ${x(a / 4)}`, '25% — это четверть.'], ...(p === 75 ? [[`${x(a / 4)} × 3 = ${x(a / 4 * 3)}`, '75% — это три четверти.'] as Line] : [])];
  if (p === 90) return [[`10% = ${x(a / 10)}`, 'Десятая часть числа.'], [`${x(a)} ${M} ${x(a / 10)} = ${x(a * 0.9)}`, '90% — это всё число без десятой части.']];
  return percentParts(p, a).map(([q, v, t]): Line => [`${q}% = ${x(v)}`, t]);
};
export const percent = (n: number, p: number, a: number): Problem => task(n, `${p}% от ${x(a)}`, Math.round(p * a / 100), pctWhy(p, a), p === 10 ? { hint: ['10% — это десятая часть'] } : p === 50 ? { hint: ['50% — это половина'] } : p === 25 ? { hint: ['25% — это четверть'] } : p === 1 ? { hint: ['1% — это сотая часть'] } : p < 5 ? { hint: [`1% = ${x(a / 100)}`] } : {});
const saleWhy = (p: number, a: number, sign: 1 | -1): Ladder => { const part = Math.round(a * p / 100); return [...pctWhy(p, a), [`${x(a)} ${sign > 0 ? '+' : M} ${x(part)} = ${x(a + sign * part)}`, sign > 0 ? 'Надбавку прибавляем.' : 'Скидку вычитаем.']]; };
const sale = (n: number, p: number, a: number, sign: 1 | -1): Problem => task(n, `${x(a)} ${sign > 0 ? '+' : M} ${p}%`, a + sign * Math.round(a * p / 100), saleWhy(p, a, sign), p === 50 && sign < 0 ? { hint: ['50% — это половина'] } : {});

const FRACTIONS: [up: number, down: number, sign: string, part: string][] = [
  [1, 3, '⅓', 'треть'], [2, 3, '⅔', 'треть'], [1, 4, '¼', 'четверть'], [3, 4, '¾', 'четверть'], [1, 5, '⅕', 'пятая часть'], [2, 5, '⅖', 'пятая часть'], [3, 5, '⅗', 'пятая часть'], [4, 5, '⅘', 'пятая часть'],
  [5, 6, '⅚', 'шестая часть'], [3, 8, '⅜', 'восьмая часть'], [5, 8, '⅝', 'восьмая часть'], [7, 8, '⅞', 'восьмая часть']];
const fraction = (n: number, [up, down, sign, part]: typeof FRACTIONS[number], a: number): Problem => task(n, `${sign} от ${x(a)}`, a / down * up, [[`${x(a)} ÷ ${down} = ${x(a / down)}`, `Это одна ${part}.`], ...(up > 1 ? [[`${x(a / down)} × ${up} = ${x(a / down * up)}`, `Таких частей нужно ${up}.`] as Line] : [])], up > 1 ? {} : { hint: [`разделите на ${down}`] });
const share = (n: number, p: number, a: number): Problem => {
  const part = a * p / 100, by = p % 10 ? 5 : 10, unit = a * by / 100, k = p / by;
  const why: Line[] = p === 25 || p === 50 ? [[`${x(a)} ÷ ${x(part)} = ${100 / p}`, `${x(part)} помещается в ${x(a)} ровно ${times(100 / p)}.`], [`100% ÷ ${100 / p} = ${p}%`, p === 50 ? 'Это половина.' : 'Это четверть.']]
    : p === 75 ? [[`${x(a)} ÷ 4 = ${x(a / 4)}`, 'Четверть числа, это 25%.'], [`${x(part)} ÷ ${x(a / 4)} = 3`, 'Таких четвертей три.'], ['25% × 3 = 75%', 'Значит, 75%.']]
    : [[`10% = ${x(a / 10)}`, `Десятая часть от ${x(a)}.`], ...(by === 5 ? [[`5% = ${x(unit)}`, 'Половина от неё.'] as Line] : []), ...(k > 1 ? [[`${x(part)} ÷ ${x(unit)} = ${k}`, `${x(unit)} помещается ${times(k)}.`], [`${by}% × ${k} = ${p}%`, 'Это ответ.']] as Line[] : [])];
  return task(n, `${x(part)} от ${x(a)}`, p, why, { unit: '%', ...(why.length < 2 ? { hint: ['это десятая часть'] } : {}) });
};

/* ---------- Задачи ---------- */

type Row = readonly [name: string, value: string];
const rub = (v: number): string => `${x(v)}\u00A0₽`;
const story = (n: number, q: string, answer: number, unit: string, rows: readonly Row[], why: Ladder, hint?: string): Problem => task(n, q, answer, why, { rows, unit, ...(hint && { hint: [hint] }) });
const hours = (h: number): string => `${h}\u00A0${plural(h, 'час', 'часа', 'часов')}`, days = (d: number): string => `${d}\u00A0${plural(d, 'день', 'дня', 'дней')}`;
/** купюра, которой хватает: следующая после суммы */
const note = (sum: number): number => [100, 200, 500, 1000, 2000, 5000].find((v) => v > sum)!;

type Good = readonly [name: string, price: number];
const change = (...list: Good[]): Problem => {
  let sum = list[0]![1]; const why: Line[] = [];
  list.slice(1).forEach(([name, v], i) => { why.push([`${sum} + ${v} = ${sum + v}`, (i ? `Добавили: ${name.toLowerCase()}.` : `${list[0]![0]} и ${name.toLowerCase()}.`) + (i === list.length - 2 ? ' Это вся покупка.' : '')]); sum += v; });
  const paid = note(sum); why.push([`${x(paid)} ${M} ${sum} = ${x(paid - sum)}`, `Столько не хватает от ${sum} до ${x(paid)}. Это сдача.`]);
  return story(57, 'Сколько сдачи?', paid - sum, '₽', [...list.map(([name, v]) => [name, rub(v)] as const), ['Вы дали', rub(paid)]], why);
};
const many = ([name, v]: Good, k: number, back: boolean): Problem => {
  const all = v * k, why = byParts(v, k), rows: Row[] = [[name, rub(v)], ['Берёте', `${k}\u00A0шт.`]], paid = note(all);
  return back ? story(57, 'Сколько сдачи?', paid - all, '₽', [...rows, ['Вы дали', rub(paid)]], [...why, [`${x(paid)} ${M} ${x(all)} = ${x(paid - all)}`, 'Из того, что дали, вычитаем покупку.']]) : story(57, 'Сколько стоит покупка?', all, '₽', rows, why);
};
const cheaper = ([name, a]: Good, p: number): Problem => story(58, 'Сколько заплатить?', a - a * p / 100, '₽', [[name, rub(a)], ['Скидка', `${p}%`]], saleWhy(p, a, -1));
const kilo = ([name, v]: Good, g: number): Problem => {
  const k = 1000 / g;
  return story(58, 'Сколько стоит килограмм?', v * k, '₽', [[`${name}, ${g}\u00A0г`, rub(v)]], [[`${g} × ${k} = 1\u00A0000`, `В килограмме 1\u00A0000 граммов, это ${times(k)} по ${g}.`],
    [`${v} × ${k} = ${x(v * k)}`, k === 4 ? `Удваиваем дважды: сначала ${v * 2}, потом ${x(v * 4)}.` : k === 5 ? `Это половина от ${x(v * 10)}.` : k === 10 ? 'Дописываем ноль.' : 'Удваиваем цену.']]);
};
const weigh = ([name, kg]: Good, k: number): Problem => story(58, 'Сколько заплатить?', kg / 10 * k, '₽', [[`${name}, за килограмм`, rub(kg)], ['Берёте', `${k * 100}\u00A0г`]], [[`${x(kg)} ÷ 10 = ${kg / 10}`, 'Столько стоят 100 граммов: это десятая часть килограмма.'], [`${kg / 10} × ${k} = ${x(kg / 10 * k)}`, `Берём ${times(k)} по 100 граммов.`]]);

const ride = (where: string, way: number, k: number): Problem => story(59, 'Сколько минут ехать?', 60 / k, 'мин', [[where, `${way}\u00A0км`], ['Скорость', `${way * k}\u00A0км/ч`]], [[`${way * k} ÷ ${way} = ${k}`, `За 60 минут вы проехали бы ${way * k}\u00A0км. Ваша дорога в ${times(k)} короче.`], [`60 ÷ ${k} = ${60 / k}`, `Значит, и времени нужно в ${times(k)} меньше.`]]);
const clock = (m: number): string => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
/** a минут до ровного часа и b после */
const wait = (top: number, a: number, b: number): Problem => story(59, 'Сколько минут в пути?', a + b, 'мин', [['Выезд', clock(top - a)], ['Прибытие', clock(top + b)]], [[`до ${clock(top)} — ${a} мин`, 'Сначала до ровного часа.'], [`до ${clock(top + b)} — ${b} мин`, b > 60 ? `Час и ещё ${b - 60}\u00A0мин, это ${b} минут.` : 'Потом до прибытия.'], [`${a} + ${b} = ${a + b}`, 'Складываем.']]);
const far = (v: number, h: number): Problem => story(59, 'Сколько километров?', v * h, 'км', [['Скорость', `${v}\u00A0км/ч`], ['В пути', hours(h)]], byParts(v, h));
const speed = (where: string, v: number, h: number): Problem => story(59, 'С какой скоростью вы ехали?', v, 'км/ч', [[where, `${v * h}\u00A0км`], ['В пути', hours(h)]], div(0, v * h, h).task!.why);

const pills = (t: number, k: number): Problem => story(60, 'Сколько таблеток за приём?', k, 'табл.', [['Назначено', `${x(t * k)}\u00A0мг`], ['В одной таблетке', `${t}\u00A0мг`]], [[`${x(t * k)} ÷ ${t} = ${k}`, `${t} помещается в ${x(t * k)} ровно ${times(k)}.`]], `${x(t * k)} ÷ ${t}`);
const byWeight = (d: number, w: number): Problem => story(60, 'Сколько миллиграммов?', d * w, 'мг', [['Доза', `${d}\u00A0мг на 1\u00A0кг`], ['Вес', `${w}\u00A0кг`]], (w % 10 === 0 ? tens(0, d, w) : d % 10 ? mul(0, w, d) : d === 10 ? shiftUp(0, w, 0, 1) : tens(0, w, d)).task!.why, d === 10 ? `${w} × 10` : undefined);
const fill = (c: number, k: number): Problem => story(60, 'Сколько миллилитров набрать?', k, 'мл', [['Нужно', `${c * k}\u00A0мг`], ['В 1\u00A0мл', `${c}\u00A0мг`]], [[`${c * k} ÷ ${c} = ${k}`, `В ${k}\u00A0мл как раз ${times(k)} по ${c}\u00A0мг.`]], `${c * k} ÷ ${c}`);
const drip = (v: number, h: number): Problem => story(60, 'Сколько миллилитров в час?', v / h, 'мл/ч', [['Раствор', `${x(v)}\u00A0мл`], ['Ввести за', hours(h)]], h === 2 ? [[`${x(v)} ÷ 2 = ${v / 2}`, 'Делим объём на число часов.']] : h === 4 ? divMind(0, v, 4).task!.why : div(0, v, h).task!.why, `${x(v)} ÷ ${h}`);
const course = (a: number, b: number, d: number): Problem => story(60, 'Сколько таблеток на весь курс?', a * b * d, 'табл.', [['За один приём', `${a}\u00A0табл.`], ['Приёмов в день', String(b)], ['Курс', days(d)]], [[`${a} × ${b} = ${a * b}`, 'Столько таблеток в день.'], [`${a * b} × ${d} = ${a * b * d}`, `Умножаем на ${days(d)}.`]]);

type Range = readonly [name: string, lo: number, hi: number];
const GOODS: Range[] = [['Молоко', 74, 109], ['Хлеб', 42, 69], ['Сыр', 240, 390], ['Яблоки', 95, 180], ['Чай', 120, 260], ['Яйца', 89, 140], ['Масло', 170, 260], ['Кефир', 72, 99], ['Рис', 85, 140], ['Печенье', 78, 160], ['Макароны', 62, 110], ['Творог', 90, 150]];
const PACKS: Range[] = [['Йогурт', 38, 79], ['Тетрадь', 24, 68], ['Вода', 29, 65], ['Батарейки', 110, 190], ['Корм для кошки', 31, 59], ['Билет', 46, 75]];
const THINGS: Range[] = [['Куртка', 36, 98], ['Кроссовки', 42, 96], ['Рюкзак', 18, 48], ['Наушники', 16, 78], ['Лампа', 12, 36], ['Чайник', 15, 42]];
const FOOD: Range[] = [['Сыр', 11, 24], ['Орехи', 12, 29], ['Кофе', 14, 31], ['Конфеты', 9, 19], ['Рыба', 11, 27]];
const PLACES = ['До вокзала', 'До дачи', 'До города', 'До работы', 'До аэропорта'];
/** дорога на несколько часов */
const FAR = ['До дачи', 'До города', 'До моря'];
const shop = (r: Rnd): Problem => {
  if (r() < 0.5) { const deck = [...GOODS]; return change(...Array.from({ length: int(r, 2, 3) }, (): Good => { const [name, lo, hi] = deck.splice(int(r, 0, deck.length - 1), 1)[0]!; return [name, int(r, lo, hi)]; })); }
  const [name, lo, hi] = pick(r, PACKS); return many([name, until(() => int(r, lo, hi), (v) => v % 10 > 0)], int(r, 3, 8), r() < 0.5);
};
const deal = (r: Rnd): Problem => {
  const kind = int(r, 0, 2), [name, lo, hi] = pick(r, kind ? FOOD : THINGS), v = int(r, lo, hi);
  if (!kind) return cheaper([name, v * 100], pick(r, [5, 10, 15, 20, 25, 30]));
  if (kind > 1) return weigh([name, v * 50], int(r, 2, 9));
  const g = pick(r, [100, 200, 250, 500]); return kilo([name, Math.round(v * g / 20) + int(r, 0, 4)], g);
};
const road = (r: Rnd): Problem => {
  const kind = int(r, 0, 3), h = int(r, 2, 6), v = until(() => int(r, 42, 98), (q) => q % 10 > 0);
  if (kind === 1) return far(v, h);
  if (kind === 2) return speed(pick(r, FAR), v, h);
  if (!kind) return ride(pick(r, PLACES), until(() => int(r, 6, 45), (d) => d * h >= 30 && d * h <= 120 && d * h % 2 === 0), h);
  return wait(int(r, 8, 20) * 60, int(r, 1, 11) * 5, until(() => int(r, 3, 22) * 5, (m) => m !== 60));
};
const medicine = (r: Rnd): Problem => {
  const kind = int(r, 0, 4);
  if (!kind) return pills(pick(r, [50, 100, 125, 150, 200, 250, 500]), int(r, 2, 4));
  if (kind === 1) return byWeight(pick(r, [5, 10, 15, 20, 25, 30]), int(r, 12, 38));
  if (kind === 2) return fill(pick(r, [5, 10, 20, 25, 50]), int(r, 2, 9));
  if (kind === 3) { const h = pick(r, [2, 4, 5, 8]); return drip(pick(r, [200, 400, 500, 800, 1000].filter((v) => v % h === 0)), h); }
  return course(int(r, 1, 3), int(r, 2, 4), pick(r, [5, 7, 10, 14]));
};
/** задачи с заданными числами — для показа в уроках */
export const STORY = { change, many, cheaper, kilo, ride, wait, pills, byWeight, drip };

/* ---------- Какие задания даёт каждый урок ---------- */

/** круглые числа для процентов: 640, 1 200, 4 800 */
const nice = (rnd: Rnd, step: number, lo: number, hi: number): number => int(rnd, Math.ceil(lo / step), Math.floor(hi / step)) * step;
const noZero = (v: number): boolean => !String(v).includes('0');
const two = (rnd: Rnd, lo = 12, hi = 98): number => until(() => int(rnd, lo, hi), (v) => v % 10 > 0);

const MAKE: Record<number, (rnd: Rnd) => Problem> = {
  31: (r) => { const [a, b] = until(() => [two(r, 11), int(r, 2, 9)] as const, ([p, q]) => p % 10 * q < 10); return mul(31, a, b); },
  32: (r) => { const [a, b] = until(() => [two(r), int(r, 2, 9)] as const, ([p, q]) => p % 10 * q > 9); return mul(32, a, b); },
  33: (r) => mul(33, until(() => int(r, 112, 989), (v) => v % 10 > 0 && (noZero(v) || r() < 0.3)), int(r, 2, 9)),
  34: (r) => mul(34, two(r, 23), int(r, 3, 9)),
  35: (r) => { const [q, b] = until(() => [r() < 0.5 ? two(r, 11, 49) : int(r, 111, 444), int(r, 2, 9)] as const, ([p, d]) => noZero(p) && [...String(p)].every((c) => +c * d < 10)); return div(35, q * b, b); },
  36: (r) => { const [q, b] = until(() => [two(r), int(r, 3, 9)] as const, ([p, d]) => p % 10 * d > 9); return div(36, q * b, b); },
  37: (r) => { const q = r() < 0.6 ? int(r, 1, 4) * 100 + int(r, 2, 9) : two(r, 11, 49) * 10, b = int(r, 3, 9); return div(37, q * b, b); },
  38: (r) => { const b = int(r, 3, 9), q = int(r, 2, 9); return withRest(38, q * b + int(r, 1, b - 1), b); },
  39: (r) => divMind(39, ...((): [number, number] => { const q = two(r), b = int(r, 3, 9); return [q * b, b]; })()),
  40: (r) => { const k = int(r, 1, 3); if (r() < 0.4) return shiftDown(40, two(r, 4, 99), k); const f = r() < 0.6 ? int(r, 1, Math.min(2, k)) : 0; return shiftUp(40, f === 2 ? until(() => int(r, 12, 975), (v) => v % 10 > 0) : until(() => int(r, 3, 99), (v) => v % 10 > 0), f, k); },
  41: (r) => { const m = pick(r, [5, 5, 50, 25] as const); return half(41, m === 25 && r() < 0.75 ? int(r, 3, 24) * 4 : m === 5 && r() < 0.3 ? int(r, 51, 240) * 2 : two(r), m); },
  42: (r) => unhalf(42, two(r), pick(r, [5, 5, 50, 25] as const)),
  43: (r) => near(43, two(r, 12, 79), pick(r, [99, 99, 98, 19, 19, 29, 39])),
  44: (r) => r() < 0.5 ? eleven(44, two(r, 12, 97)) : fifteen(44, until(() => int(r, 12, 88), (v) => v % 2 === 0 ? v % 10 > 0 : r() < 0.3)),
  45: (r) => r() < 0.6 ? twin(45, int(r, 1, 9), 5) : twin(45, int(r, 2, 9), until(() => int(r, 1, 9), (u) => u !== 5)),
  46: (r) => tens(46, two(r), int(r, 2, 9) * 10),
  47: (r) => long(47, two(r, 12, 89), two(r, 12, 69)),
  48: (r) => inMind(48, two(r, 12, 89), r() < 0.5 ? int(r, 2, 6) * 10 - int(r, 1, 2) : two(r, 12, 47)),
  49: (r) => { const [q, b] = until(() => [two(r, 12, 89), two(r, 12, 79)] as const, ([p, d]) => misses(p * d, d).every((m) => !m)); return divLong(49, q * b, b); },
  50: (r) => { const [q, b] = until(() => [two(r, 12, 98), two(r, 23, 89)] as const, ([p, d]) => Math.max(...misses(p * d, d)) === 1); return divLong(50, q * b, b); },
  51: (r) => long(51, until(() => int(r, 112, 689), (v) => v % 10 > 0), two(r, 12, 69)),
  52: (r) => { const p = pick(r, [10, 5, 5, 1]); return percent(52, p, p === 1 ? nice(r, 100, 300, 9800) : nice(r, 20, 60, 1900)); },
  53: (r) => { const p = pick(r, [15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 75, 80, 90, 2, 3, 12, 16]); return percent(53, p, p % 5 ? nice(r, 100, 200, 2400) : p === 75 || p === 25 ? nice(r, 40, 80, 2000) : nice(r, 20, 80, 2400)); },
  54: (r) => sale(54, pick(r, [5, 10, 15, 20, 25, 30, 50]), nice(r, 200, 400, 9800), r() < 0.7 ? -1 : 1),
  55: (r) => { const f = pick(r, FRACTIONS); return fraction(55, f, f[1] * int(r, 4, 24) * pick(r, [1, 1, 10])); },
  56: (r) => share(56, pick(r, [10, 20, 25, 25, 30, 40, 50, 60, 75, 75, 5, 15, 35]), int(r, 2, 40) * 20),
  57: shop, 58: deal, 59: road, 60: medicine,
};
/** пример с заданными числами: те же приёмы и тот же разбор, что у случайных */
export const sample = (n: number, a: number, b: number): Problem => {
  if (n < 35) return mul(n, a, b);
  if (n < 38) return div(n, a, b);
  switch (n) {
    case 38: return withRest(n, a, b);
    case 39: return divMind(n, a, b);
    // a ÷ b здесь пишется как a × 1/b
    case 40: return b < 1 ? shiftDown(n, a * b, Math.round(-Math.log10(b))) : Number.isInteger(a) ? shiftUp(n, a, 0, Math.log10(b)) : shiftUp(n, a * 10, 1, Math.log10(b));
    case 41: return half(n, a, b as 5);
    case 42: return unhalf(n, a / b, b as 5);
    case 43: return near(n, a, b);
    case 44: return b === 11 ? eleven(n, a) : fifteen(n, a);
    case 45: return twin(n, Math.floor(a / 10), a % 10);
    case 46: return tens(n, a, b);
    case 48: return inMind(n, a, b);
    case 49: case 50: return divLong(n, a, b);
    case 54: return sale(n, Math.abs(b), a, b < 0 ? -1 : 1);
    case 56: return share(n, a / b * 100, b);
    default: return long(n, a, b);
  }
};
/** три четверти от 640: sampleOf('¾', 640) */
export const sampleOf = (sign: string, a: number): Problem => fraction(55, FRACTIONS.find((f) => f[2] === sign)!, a);
export const LESSON_TASKS = Object.keys(MAKE).map(Number);

/** Темы для «Примеров»: какие уроки какое действие тренируют */
const TOPICS: Record<string, readonly number[]> = { '*': [31, 32, 33, 34, 40, 41, 43, 44, 45, 46, 47, 48, 51], '/': [35, 36, 37, 38, 39, 40, 42, 49, 50], '%': [52, 53, 54, 55, 56] };
export const topicsOf = (op: string, done: number): number[] => (TOPICS[op] ?? []).filter((n) => n <= done);
/** действия второй части, у которых уже сдан хотя бы один урок */
export const opsLearned = (done: number): string[] => Object.keys(TOPICS).filter((op) => topicsOf(op, done).length);
/** Задание на действие: чаще свежие темы, каждое третье — на слабую. Пока уроков нет, берём таблицу */
export const opTask = (op: string, done: number, weak: readonly number[], rnd: Rnd = Math.random, avoid: readonly Problem[] = []): Problem => {
  const all = topicsOf(op, done), bad = all.filter((n) => weak.includes(n));
  if (!all.length) { const was = new Set(avoid.slice(-12).map(keyOf)); return until(() => { const a = int(rnd, 2, 9), b = int(rnd, 2, 9); return op === '/' ? tableBack(a, b) : tableTask(a, b); }, (p) => !was.has(keyOf(p))); }
  const n = pick(rnd, bad.length && rnd() < 1 / 3 ? bad : rnd() < 0.6 ? all.slice(-4) : all), sign = op === '*' ? '×' : op === '/' ? '÷' : '';
  return makeTask(n, rnd, avoid, (p) => p.task!.text.includes(sign));
};
/** Какие задачи уже по силам: магазин после двузначных с переходом, остальное после своего урока */
export const storyTopics = (done: number): number[] => [57, 58, 59, 60].filter((n, i) => done >= (i ? n : 24));
export const storyTask = (done: number, weak: readonly number[], rnd: Rnd = Math.random, avoid: readonly Problem[] = []): Problem => {
  const all = storyTopics(done), bad = all.filter((n) => weak.includes(n)), n = pick(rnd, bad.length && rnd() < 1 / 3 ? bad : all);
  // до уроков умножения — только сдача, до урока 33 — только двузначные цены
  return makeTask(n, rnd, avoid, (p) => done > 32 || !p.task!.rows!.some(([name]) => name === 'Берёте') || (done > 31 && !/^\d{3}/.test(p.task!.rows![0]![1])));
};

/** новое задание урока; avoid — недавние, их не повторять */
export const makeTask = (n: number, rnd: Rnd = Math.random, avoid: readonly Problem[] = [], good: (p: Problem) => boolean = () => true): Problem => {
  const was = new Set(avoid.slice(-12).map(keyOf)); let p = MAKE[n]!(rnd);
  for (let i = 0; i < 200 && (!good(p) || (i < 60 && was.has(keyOf(p)))); i++) p = MAKE[n]!(rnd);
  return p;
};
export const makeTasks = (n: number, count: number, rnd: Rnd = Math.random, good?: (p: Problem) => boolean): Problem[] => { const out: Problem[] = []; while (out.length < count) out.push(makeTask(n, rnd, out, good)); return out; };
