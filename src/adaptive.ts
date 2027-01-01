/* ЗАГОТОВКА. Субагент «Счёт» заменит содержимое, подписи функций сохранить */
import type { Answer, FlashLevel, Problem, Progress, RuleId, SignChoice } from './types.ts';
import { makeSet, trainSpec, type Rnd } from './generator.ts';
/** стартовый уровень вспышек, когда сдано done уроков */
export const firstFlash = (_done: number): FlashLevel => ({ ms: 1800, count: 5, digits: 1, ups: 0, fails: 0 });
/** уровень после ответа: по очереди растут скорость и длина, после двух ошибок подряд легче */
export const nextFlash = (l: FlashLevel, ok: boolean): FlashLevel => ({ ...l, ms: ok ? l.ms - 200 : l.ms + 100 });
/** серия чисел для вспышек на пройденных приёмах */
export const flashProblem = (l: FlashLevel, done: number, signs: SignChoice, rnd: Rnd = Math.random): Problem => makeSet({ ...trainSpec(done, signs), terms: [l.count, l.count], digits: [1, l.digits] }, 1, rnd)[0]!;
export interface Weak { rule: RuleId; formula: string; accuracy: number; ms: number }
/** слабые места, худшие первыми; только приёмы, по которым хватает ответов */
export const weakSpots = (_rules: Progress['rules'], _max = 3): Weak[] => [];
/** 10 примеров разминки: слабые места, затем недавние приёмы */
export const warmupSet = (p: Readonly<Progress>, rnd: Rnd = Math.random): Problem[] => makeSet(trainSpec(p.done, '±'), 10, rnd);
/** совет в итогах: одна-две фразы на «вы» */
export const advice = (_answers: readonly Answer[], _rules: Progress['rules']): string => 'Так держать.';
