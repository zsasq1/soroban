/* Примеры только на пройденных приёмах. Цепочка строится поиском с возвратом, а не перебором наугад. */
import type { Digit, Problem, RuleId, Sign, Spec } from './types.ts';
import { lesson, LESSONS, rulesAfter } from './course.ts';
import { carryRule, problem, ruleFor } from './engine.ts';

export type Rnd = () => number;

const TOP = 99999;
const POW = [1, 10, 100, 1000, 10000, 100000];
const pick = (n: number, rnd: Rnd): number => Math.min(n - 1, Math.floor(rnd() * n));
export const shuffle = <T>(list: readonly T[], rnd: Rnd): T[] => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = pick(i + 1, rnd); [a[i], a[j]] = [a[j]!, a[i]!]; }
  return a;
};
const signOf = (r: RuleId): Sign => (r.at(-2) === '+' ? 1 : -1);

/* Все приёмы заранее: OWN[знак][цифра в разряде][что прибавляем], CARRY[знак][цифра в разряде] */
const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const SIGNS: readonly Sign[] = [1, -1];
const OWN = SIGNS.map((s) => DIGITS.map((d) => DIGITS.map((n) => (n ? ruleFor(d, s, n as Digit) : null))));
const CARRY = SIGNS.map((s) => DIGITS.map((d) => carryRule(d, s)));

/** Сумма после прибавления n со знаком; −1, если она выходит за границы или нужен приём не из списка. hit — встретился ли target */
const look = { hit: false };
const add = (sum: number, n: number, sign: Sign, allowed: ReadonlySet<RuleId>, target: RuleId | null): number => {
  const s = sign > 0 ? 0 : 1, edge = sign > 0 ? 9 : 0;
  look.hit = false;
  if (sum + sign * n < 0 || sum + sign * n > TOP) return -1;
  for (let p = n > 999 ? 4 : n > 9 ? 2 : 0; p >= 0; p--) {
    const k = Math.floor(n / POW[p]!) % 10;
    if (!k) continue;
    const d = Math.floor(sum / POW[p]!) % 10, own = OWN[s]![d]![k]!;
    if (!allowed.has(own)) return -1;
    if (own === target) look.hit = true;
    if (d + sign * k < 0 || d + sign * k > 9) for (let q = p + 1; ; q++) {
      const c = Math.floor(sum / POW[q]!) % 10, rule = CARRY[s]![c]!;
      if (!allowed.has(rule)) return -1;
      if (rule === target) look.hit = true;
      if (c !== edge) break;
    }
    sum += sign * k * POW[p]!;
  }
  return sum;
};

/** Может ли target встретиться при такой сумме: отсекает заведомо пустой поиск */
const ready = (sum: number, target: RuleId, maxLen: number): boolean => {
  const s = target.at(-2) === '+' ? 0 : 1, n = Number(target.slice(-1)), chain = target.startsWith('chain');
  for (let p = 0; p < maxLen; p++) {
    const d = Math.floor(sum / POW[p]!) % 10;
    if (chain ? (s ? d < 9 && sum >= POW[Math.min(p + 2, 5)]! : d > 0) : OWN[s]![d]![n] === target) return true;
  }
  return false;
};

interface Plan {
  count: number;
  /** приём, который обязан встретиться, и номер числа, где он встретится */
  target: RuleId | null;
  at: number;
  /** без нулевых сумм, лишних круглых чисел, отмены предыдущего хода и того же первого числа */
  fussy: boolean;
  /** можно ли в этот раз сумму 0 */
  zero: boolean;
  /** недавние примеры, строкой */
  banned: ReadonlySet<string>;
  lastFirst: number;
  /** сколько чисел разрешено проверить */
  tries: number;
}

const search = (spec: Spec, allowed: ReadonlySet<RuleId>, plan: Plan, rnd: Rnd): number[] | null => {
  const [lo, hi] = spec.digits, [low, high] = spec.rest ?? spec.digits, top = spec.max ?? TOP, { target, at, fussy } = plan;
  const terms: number[] = [];
  // из этих состояний (номер числа, сумма) конца нет: второй раз не проверять
  const dead = new Set<number>();
  let left = plan.tries;
  // выше этой суммы одни плюсы не поднимутся: без переносов мешает 9 в каждом разряде, без chain+1 — 9 в следующем
  const carries = spec.allowed.some((r) => r.startsWith('ten+') || r.startsWith('mixed+'));
  const cap = Math.min(top, spec.signs !== '+' ? TOP : !carries ? POW[hi]! - 1 : allowed.has('chain+1') ? TOP : POW[hi]! * 10 - 1);
  const signsAt = (i: number): readonly Sign[] =>
    i === 0 || spec.signs === '+' ? [1] : spec.signs === '-' ? [-1] : i === at && target ? [signOf(target)] : SIGNS;

  const go = (i: number, sum: number): boolean => {
    if (i === plan.count) return !plan.banned.has(terms.join());
    const key = i * POW[5]! + sum, rest = plan.count - i, room = spec.signs === '-' && i ? sum : cap - sum;
    if (left <= 0 || (spec.signs !== '±' && rest * POW[(i ? low : lo) - 1]! > room)) return false;
    // длинной цепочке одного знака нужен запас: большие числа съели бы его в самом начале
    const pace = rest > 5 && spec.signs !== '±' ? Math.ceil((2 * room) / rest) : TOP;
    if (dead.has(key) || (i === at && target && !ready(sum, target, high))) return false;
    const ways: [Sign, number, number][] = [];
    // занять через ноль можно только из сотен, поэтому первое число тут на разряд длиннее
    if (i === 0 && target === 'chain-1' && at === 1 && hi < 3) ways.push([1, 100, 199]);
    else for (const sign of signsAt(i)) for (let len = i ? low : lo; len <= (i ? high : hi); len++) {
      const from = POW[len - 1]!, to = Math.min(POW[len]! - 1, sign > 0 ? top - sum : sum, pace);
      if (from <= to) ways.push([sign, from, to]);
    }
    for (const [sign, from, to] of shuffle(ways, rnd)) {
      // короткие числа перебираются все по разу в случайном порядке, длинных слишком много — берём наугад
      const size = to - from + 1, pool = size > 200 ? null : Array.from({ length: size }, (_, j) => from + j);
      for (let j = 0; j < (pool ? size : 400) && left > 0; j++) {
        const r = pool ? j + pick(size - j, rnd) : 0, n = pool ? pool[r]! : from + pick(size, rnd);
        if (pool) pool[r] = pool[j]!;
        left--;
        if (fussy && ((i === 0 && n === plan.lastFirst) || (i > 1 && sign * n === -terms[i - 1]!) || (n > 9 && String(n).includes('0') && rnd() < 0.7))) continue;
        const next = i === 0 ? n : add(sum, n, sign, allowed, target);
        if (next < 0 || next > top || (next === 0 && !plan.zero) || (i === at && target && !look.hit)) continue;
        terms.push(sign * n);
        if (go(i + 1, next)) return true;
        terms.pop();
      }
    }
    if (i) dead.add(key);
    return false;
  };
  return go(0, 0) ? terms : null;
};

/** Пример строго по условиям или null, если такого не нашлось (например, семь однозначных с одним плюсом без переносов) */
export const findProblem = (spec: Spec, rnd: Rnd = Math.random, avoid: readonly Problem[] = []): Problem | null => {
  const allowed = new Set(spec.allowed);
  const must = (spec.must ?? []).filter((r) => allowed.has(r) && (spec.signs === '±' || (spec.signs === '+') === (signOf(r) > 0)));
  // сначала знак, потом приём: иначе знак, у которого приёмов больше, вытеснит другой
  const groups = SIGNS.map((s) => must.filter((r) => signOf(r) === s)).filter((g) => g.length);
  const [lo, hi] = spec.terms;
  const recent = avoid.slice(-20).map((p) => p.terms.join());
  const attempt = (fussy: boolean, zero: boolean, keep: number, tries: number): number[] | null => {
    const count = lo + pick(hi - lo + 1, rnd);
    const group = count > 1 && groups.length ? groups[pick(groups.length, rnd)]! : null, target = group && group[pick(group.length, rnd)]!;
    const small = spec.short && count > spec.short && spec.digits[1] > 2;
    return search(small ? { ...spec, digits: [Math.min(2, spec.digits[0]), 2] } : spec, allowed, {
      count, target, at: 1 + pick(Math.max(1, count - 1), rnd), fussy, zero, tries: tries + 40 * count,
      banned: new Set(keep ? recent.slice(-keep) : []), lastFirst: avoid.at(-1)?.terms[0] ?? 0,
    }, rnd);
  };
  // условия ослабляются по шагам: сначала уходит придирчивость, потом запрет повторов. Длина и приём каждый раз новые
  let t: number[] | null = null;
  const zero = rnd() < 0.05, times = must.length || lo < hi ? 8 : 2;
  for (let k = 0; k < times && !t; k++) t = attempt(true, zero, 20, 1500);
  for (let k = 0; k < times && !t; k++) t = attempt(false, k > 3, 3, 3000);
  for (let k = 0; k < times && !t; k++) t = attempt(false, true, 0, 3000);
  return t && problem(t);
};

/** пример по условиям; avoid — недавние примеры, новые в конце: их не повторять. Всегда что-то возвращает */
export const makeProblem = (spec: Spec, rnd: Rnd = Math.random, avoid: readonly Problem[] = []): Problem => {
  const exact = findProblem(spec, rnd, avoid);
  if (exact) return exact;
  // условия невыполнимы: сначала без обязательного приёма, потом цепочка короче
  for (let n = spec.terms[1]; n > 0; n--) {
    const p = findProblem({ ...spec, must: [], terms: [Math.min(n, spec.terms[0]), n] }, rnd, avoid);
    if (p) return p;
  }
  return problem([1 + pick(9, rnd)]);
};

export const makeSet = (spec: Spec, count: number, rnd: Rnd = Math.random): Problem[] => {
  const out: Problem[] = [];
  while (out.length < count) out.push(makeProblem(spec, rnd, out.slice(-20)));
  return out;
};

const hard = (rules: readonly RuleId[]): RuleId[] => rules.filter((r) => !r.startsWith('direct'));

/** переход через десяток уже знаком, а складывать так двузначные учит только урок 24 */
const SIMPLE = { rest: [1, 1], max: 99 } as const;

/** условия для упражнений и зачёта урока n */
export const lessonSpec = (n: number): Spec => {
  const l = lesson(n), allowed = rulesAfter(n);
  // уроки без новых приёмов закрепляют пройденное: 11 — «друзей 5», с 24-го — все переходы
  // (chain-1 среди двузначных потребовал бы числа больше 99)
  const must = l.teaches.length ? l.teaches : n === 11 || n >= 24 ? hard(allowed).filter((r) => r !== 'chain-1' || l.digits[1] > 2) : [];
  return { allowed, must, digits: l.digits, terms: l.terms, signs: l.signs, ...(l.simple && SIMPLE) };
};

/** сколько цифр в числах уже можно давать в уме; урок 28 считает трёхзначные ещё на соробане */
export const digitsAfter = (done: number): number => (done >= 30 ? 4 : done >= 29 ? 3 : done >= 6 ? 2 : 1);
/** то же для вспышек: там двузначные все подряд, поэтому нужен урок 24 */
export const flashDigits = (done: number): number => (done >= 24 ? digitsAfter(done) : 1);

/** условия для раздела «Примеры», когда сдано done уроков; работает и при done = 0. Одни минусы — с урока 5 */
export const trainSpec = (done: number, signs: Spec['signs']): Spec => {
  // до урока 5 нужны хотя бы прямые ходы, иначе считать нечем
  const allowed = rulesAfter(Math.max(5, done)), hi = digitsAfter(done), must = hard(allowed);
  // после уроков 7 и 8 новые приёмы только с плюсом; чтобы вычитание не пропало, оно идёт прямыми ходами
  if (must.length && signs === '±' && !must.some((r) => signOf(r) < 0)) must.push(...allowed.filter((r) => signOf(r) < 0));
  return {
    allowed, must, signs,
    digits: [done >= 27 ? 2 : 1, hi],
    terms: [2, done < 4 ? 2 : done < 15 ? 3 : done < 26 ? 4 : 5], short: 3,
    ...(done >= 12 && done < 24 && SIMPLE),
  };
};

/** числа для чтения и набора в уроках 1–3 и в упражнении на образы */
export const readNumbers = (n: number, count: number, rnd: Rnd = Math.random): number[] => {
  const [lo, hi] = n === 1 ? [0, 4] : n === 2 ? [0, 9] : n === 3 ? [10, 99]
    : ((d) => [d[0] === 1 ? 0 : POW[d[0] - 1]!, POW[d[1]]! - 1])(LESSONS[Math.min(n, LESSONS.length) - 1]!.digits) as [number, number];
  const out: number[] = [];
  // как колода карт: пока все числа не вышли, повторов нет
  let deck: number[] = [];
  while (out.length < count) {
    if (!deck.length) {
      deck = hi - lo < 100 ? shuffle(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i), rnd) : Array.from({ length: 20 }, () => lo + pick(hi - lo + 1, rnd));
    }
    const x = deck.pop()!;
    if (x !== out.at(-1)) out.push(x);
  }
  return out;
};
