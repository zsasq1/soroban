/* ЗАГОТОВКА. Субагент «Счёт» заменит содержимое, подписи функций сохранить */
import type { Problem, SignChoice, Spec } from './types.ts';
import { lesson, rulesAfter } from './course.ts';
import { problem } from './engine.ts';
export type Rnd = () => number;
/** пример по условиям; avoid — недавние примеры, которые нельзя повторять подряд */
export const makeProblem = (_spec: Spec, _rnd: Rnd = Math.random, _avoid: readonly Problem[] = []): Problem => problem([47, 38]);
export const makeSet = (spec: Spec, count: number, rnd: Rnd = Math.random): Problem[] => Array.from({ length: count }, () => makeProblem(spec, rnd));
/** условия для упражнений и зачёта урока n */
export const lessonSpec = (n: number): Spec => { const l = lesson(n); return { allowed: rulesAfter(n), must: l.teaches, digits: l.digits, terms: l.terms, signs: l.signs }; };
/** условия для раздела «Примеры», когда сдано done уроков; работает и при done = 0 */
export const trainSpec = (done: number, signs: SignChoice): Spec => ({ allowed: rulesAfter(Math.max(5, done)), digits: [1, 2], terms: [2, 3], signs });
/** числа для чтения и набора в уроках 1–3 и в упражнении на образы */
export const readNumbers = (n: number, count: number, rnd: Rnd = Math.random): number[] => Array.from({ length: count }, () => Math.floor(rnd() * (n === 1 ? 5 : n === 2 ? 10 : 100)));
