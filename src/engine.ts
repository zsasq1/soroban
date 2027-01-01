/* Соробан: как рука прибавляет и вычитает. Цифра d = 5·верхняя + нижние (0–4). */
import type { Digit, Kind, Move, Problem, RuleId, Sign, Step } from './types.ts';
import { MINUS } from './course.ts';

const id = (kind: Kind, sign: Sign, n: number): RuleId => `${kind}${sign > 0 ? '+' : '-'}${n}` as RuleId;

/** 47, 3 → [0, 4, 7] */
export const digitsOf = (value: number, cols: number): number[] => [...String(value).padStart(cols, '0')].map(Number);

/** столько столбиков нужно, чтобы решить пример, с учётом переносов */
export const colsFor = (terms: readonly number[]): number => {
  let sum = 0, top = 0;
  for (const t of terms) { sum += t; top = Math.max(top, sum); }
  return String(top).length;
};

/** приём для одной цифры в одном разряде, если в разряде сейчас d */
export const ruleFor = (d: number, sign: Sign, n: Digit): RuleId => {
  const low = d % 5, k = 10 - n;
  if (sign > 0) {
    if (d + n <= 9) return id(n >= 5 || low + n <= 4 ? 'direct' : 'five', 1, n);
    return id(k >= 5 || low >= k ? 'ten' : 'mixed', 1, n);
  }
  if (d >= n) return id(n >= 5 || low >= n ? 'direct' : 'five', -1, n);
  return id(k >= 5 || low + k <= 4 ? 'ten' : 'mixed', -1, n);
};

/** приём для единицы переноса (+1) или займа (−1), если в разряде сейчас d */
export const carryRule = (d: number, sign: Sign): RuleId => (d === (sign > 0 ? 9 : 0) ? id('chain', sign, 1) : ruleFor(d, sign, 1));

/** формула для экрана: five+4 → «+4 = +5 − 1», direct+2 → «+2» */
export const formulaOf = (r: RuleId): string => {
  const n = Number(r.slice(-1)), plus = r.at(-2) === '+', kind = r.slice(0, -2) as Kind;
  const head = (plus ? '+' : MINUS) + n;
  if (kind === 'direct') return head;
  if (kind === 'five') return plus ? `${head} = +5 ${MINUS} ${5 - n}` : `${head} = +${5 - n} ${MINUS} 5`;
  if (kind === 'mixed') return plus ? `${head} = +${n - 5} ${MINUS} 5 + 10` : `${head} = ${MINUS}10 + 5 ${MINUS} ${n - 5}`;
  return plus ? `${head} = ${MINUS}${10 - n} + 10` : `${head} = ${MINUS}10 + ${10 - n}`;
};

/** применить ходы к цифрам; бросает ошибку, если ход невозможен */
export const applyMoves = (digits: readonly number[], moves: readonly Move[]): number[] => {
  const v = [...digits];
  for (const { col, part, n } of moves) {
    const d = v[col];
    if (d === undefined) throw new Error(`Нет столбика ${col}`);
    const now = part === 'heaven' ? Math.floor(d / 5) : d % 5, next = now + n;
    if (!Number.isInteger(n) || n === 0 || next < 0 || next > (part === 'heaven' ? 1 : 4)) throw new Error(`Невозможный ход: столбик ${col}, ${part} ${n}, цифра ${d}`);
    v[col] = d + (part === 'heaven' ? 5 * n : n);
  }
  return v;
};

interface Work { digits: number[]; moves: Move[]; rules: RuleId[] }

/** внутри одного разряда, без переноса: сразу или через 5 */
const inside = (w: Work, col: number, sign: Sign, n: number): void => {
  const low = w.digits[col]! % 5;
  const push = (part: Move['part'], k: number): void => { w.moves.push({ col, part, n: k }); };
  if (n >= 5) { push('heaven', sign); if (n > 5) push('earth', sign * (n - 5)); }
  else if (sign > 0 ? low + n <= 4 : low >= n) push('earth', sign * n);
  else if (sign > 0) { push('heaven', 1); push('earth', n - 5); }
  else { push('earth', 5 - n); push('heaven', -1); }
  w.digits[col]! += sign * n;
};

const turn = (w: Work, col: number, sign: Sign, n: Digit, carry: boolean): void => {
  const d = w.digits[col];
  if (d === undefined) throw new Error(sign > 0 ? 'Не хватает столбиков для переноса' : 'Занять не у кого: сумма меньше нуля');
  w.rules.push(carry ? carryRule(d, sign) : ruleFor(d, sign, n));
  if (d + sign * n >= 0 && d + sign * n <= 9) inside(w, col, sign, n);
  // сложение: сначала убрать дополнение, потом перенос; вычитание: сначала заём, потом вернуть дополнение
  else if (sign > 0) { inside(w, col, -1, 10 - n); turn(w, col - 1, 1, 1, true); }
  else { turn(w, col - 1, -1, 1, true); inside(w, col, 1, 10 - n); }
};

const solve = (start: number, term: number, cols: number): { step: Step; rules: RuleId[] }[] => {
  if (!Number.isInteger(start) || !Number.isInteger(term) || start < 0 || start + term < 0) throw new Error(`Нельзя посчитать: ${start} и ${term}`);
  const sign: Sign = term < 0 ? -1 : 1, text = String(Math.abs(term));
  const out: { step: Step; rules: RuleId[] }[] = [];
  let digits = digitsOf(start, cols), before = start;
  for (let i = 0; i < text.length; i++) {
    const digit = Number(text[i]), place = text.length - 1 - i;
    if (!digit) continue;
    const w: Work = { digits, moves: [], rules: [] };
    turn(w, digits.length - 1 - place, sign, digit as Digit, false);
    const rule = w.rules[0]!, after = before + sign * digit * 10 ** place;
    out.push({ rules: w.rules, step: { sign, digit: digit as Digit, place, rule, formula: formulaOf(rule), moves: w.moves, before, after } });
    digits = w.digits; before = after;
  }
  return out;
};

/** разобрать прибавление числа term (со знаком) к start по шагам, начиная со старшего разряда */
export const explain = (start: number, term: number, cols = String(Math.max(start, start + term)).length): Step[] => solve(start, term, cols).map((s) => s.step);

/** все приёмы шага: сначала приём самой цифры, за ним приёмы переноса или займа */
export const rulesInStep = (s: Step): RuleId[] => {
  const w: Work = { digits: digitsOf(s.before, String(Math.max(s.before, s.after)).length), moves: [], rules: [] };
  turn(w, w.digits.length - 1 - s.place, s.sign, s.digit, false);
  return w.rules;
};

/** ходы, чтобы набрать число на пустом соробане, слева направо */
export const movesToSet = (value: number, cols: number): Move[] => digitsOf(value, cols).flatMap((d, col) => {
  const r: Move[] = [];
  if (d >= 5) r.push({ col, part: 'heaven', n: 1 });
  if (d % 5) r.push({ col, part: 'earth', n: d % 5 });
  return r;
});

/** все приёмы цепочки вместе с переносами, без повторов */
export const rulesOf = (terms: readonly number[]): RuleId[] => {
  const seen = new Set<RuleId>();
  let sum = terms[0] ?? 0;
  for (const t of terms.slice(1)) {
    for (const s of solve(sum, t, String(Math.max(sum, sum + t)).length)) for (const r of s.rules) seen.add(r);
    sum += t;
  }
  return [...seen];
};

export const problem = (terms: number[]): Problem => ({ terms, answer: terms.reduce((a, b) => a + b, 0), rules: rulesOf(terms) });
