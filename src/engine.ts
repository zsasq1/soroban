/* ЗАГОТОВКА. Субагент «Счёт» заменит содержимое, подписи функций сохранить */
import type { Digit, Move, Problem, RuleId, Sign, Step } from './types.ts';
/** 47, 3 → [0, 4, 7] */
export const digitsOf = (value: number, cols: number): number[] => [...String(value).padStart(cols, '0')].map(Number);
/** столько столбиков нужно, чтобы решить пример, с учётом переносов */
export const colsFor = (terms: readonly number[]): number => { let s = 0, m = 0; for (const t of terms) { s += t; m = Math.max(m, s); } return String(m).length; };
/** приём для одной цифры в одном разряде, если в разряде сейчас d */
export const ruleFor = (d: number, sign: Sign, n: Digit): RuleId => `direct${sign > 0 ? '+' : '-'}${n}` as RuleId + (d < 0 ? '' : '') as RuleId;
/** формула для экрана: five+4 → «+4 = +5 − 1», direct+2 → «+2» */
export const formulaOf = (r: RuleId): string => r;
/** применить ходы к цифрам; бросает ошибку, если ход невозможен */
export const applyMoves = (digits: readonly number[], moves: readonly Move[]): number[] => { const v = [...digits]; for (const m of moves) v[m.col]! += m.part === 'heaven' ? m.n * 5 : m.n; return v; };
/** разобрать прибавление числа term (со знаком) к start по шагам, начиная со старшего разряда */
export const explain = (start: number, term: number, cols = String(Math.max(start, start + term)).length): Step[] => { void cols; return [{ sign: term < 0 ? -1 : 1, digit: 1, place: 0, rule: 'direct+1', formula: '+1', moves: [], before: start, after: start + term }]; };
/** ходы, чтобы набрать число на пустом соробане, слева направо */
export const movesToSet = (value: number, cols: number): Move[] => digitsOf(value, cols).flatMap((d, col) => { const r: Move[] = []; if (d >= 5) r.push({ col, part: 'heaven', n: 1 }); if (d % 5) r.push({ col, part: 'earth', n: d % 5 }); return r; });
export const rulesOf = (_terms: readonly number[]): RuleId[] => ['direct+1'];
export const problem = (terms: number[]): Problem => ({ terms, answer: terms.reduce((a, b) => a + b, 0), rules: rulesOf(terms) });
