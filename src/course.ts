/* Программа этапа 1: 30 уроков. Тексты уроков лежат в lessons.ts. */
import type { Kind, LessonInfo, RuleId, Sign } from './types.ts';

export const MINUS = '−';
const R = (kind: Kind, sign: Sign, ...n: number[]): RuleId[] => n.map((x) => `${kind}${sign > 0 ? '+' : '-'}${x}` as RuleId);
const ALL9 = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const one = [1, 1] as const, two = [2, 2] as const;

type Row = [title: string, teaches: RuleId[], formula: string, digits: readonly [number, number], terms: readonly [number, number], signs: LessonInfo['signs'], simple?: boolean];
const blocks: [kyu: number, rows: Row[]][] = [
  [10, [
    ['Косточки от 1 до 4', [], '1, 2, 3, 4', one, [1, 1], '+'],
    ['Пятёрка и числа до 9', [], '7 = 5 + 2', one, [1, 1], '+'],
    ['Десятки и единицы', [], '47 = 40 + 7', two, [1, 1], '+'],
  ]],
  [9, [
    ['Прямое сложение', R('direct', 1, ...ALL9), '2 + 6 = 8', one, [2, 3], '+'],
    ['Прямое вычитание', R('direct', -1, ...ALL9), `8 ${MINUS} 6 = 2`, one, [2, 3], '-'],
    ['Двузначные числа', [], '21 + 57 = 78', two, [2, 2], '±'],
  ]],
  [8, [
    ['Друзья 5: +4 и +3', R('five', 1, 4, 3), `+4 = +5 ${MINUS} 1`, one, [2, 3], '+'],
    ['Друзья 5: +2 и +1', R('five', 1, 2, 1), `+2 = +5 ${MINUS} 3`, one, [2, 3], '+'],
    [`Друзья 5: ${MINUS}4 и ${MINUS}3`, R('five', -1, 4, 3), `${MINUS}4 = +1 ${MINUS} 5`, one, [2, 3], '±'],
    [`Друзья 5: ${MINUS}2 и ${MINUS}1`, R('five', -1, 2, 1), `${MINUS}2 = +3 ${MINUS} 5`, one, [2, 3], '±'],
    ['Друзья 5 вместе', [], '43 + 24 = 67', [1, 2], [2, 3], '±'],
  ]],
  [7, [
    ['Друзья 10: +9 и +8', R('ten', 1, 9, 8), `+9 = ${MINUS}1 + 10`, one, [2, 3], '+'],
    ['Друзья 10: +7 и +6', R('ten', 1, 7, 6), `+7 = ${MINUS}3 + 10`, one, [2, 3], '+'],
    ['Друзья 10: +5 и +4', R('ten', 1, 5, 4), `+5 = ${MINUS}5 + 10`, one, [2, 3], '+'],
    ['Друзья 10: +3, +2, +1', R('ten', 1, 3, 2, 1), `+3 = ${MINUS}7 + 10`, one, [2, 3], '+'],
    [`Друзья 10: ${MINUS}9 и ${MINUS}8`, R('ten', -1, 9, 8), `${MINUS}9 = ${MINUS}10 + 1`, [1, 2], [2, 3], '±', true],
    [`Друзья 10: ${MINUS}7 и ${MINUS}6`, R('ten', -1, 7, 6), `${MINUS}7 = ${MINUS}10 + 3`, [1, 2], [2, 3], '±', true],
    [`Друзья 10: ${MINUS}5 и ${MINUS}4`, R('ten', -1, 5, 4), `${MINUS}5 = ${MINUS}10 + 5`, [1, 2], [2, 3], '±', true],
    [`Друзья 10: ${MINUS}3, ${MINUS}2, ${MINUS}1`, R('ten', -1, 3, 2, 1), `${MINUS}3 = ${MINUS}10 + 7`, [1, 2], [2, 3], '±', true],
  ]],
  [6, [
    ['Через 5 и 10: +6 и +7', R('mixed', 1, 6, 7), `+6 = +1 ${MINUS} 5 + 10`, one, [2, 3], '+'],
    ['Через 5 и 10: +8 и +9', R('mixed', 1, 8, 9), `+8 = +3 ${MINUS} 5 + 10`, one, [2, 3], '+'],
    [`Через 5 и 10: ${MINUS}6 и ${MINUS}7`, R('mixed', -1, 6, 7), `${MINUS}6 = ${MINUS}10 + 5 ${MINUS} 1`, [1, 2], [2, 3], '±', true],
    [`Через 5 и 10: ${MINUS}8 и ${MINUS}9`, R('mixed', -1, 8, 9), `${MINUS}8 = ${MINUS}10 + 5 ${MINUS} 3`, [1, 2], [2, 3], '±', true],
  ]],
  [5, [
    ['Двузначные с переходом', [], '47 + 38 = 85', two, [2, 2], '±'],
    ['Перенос дальше: 99 + 1', [...R('chain', 1, 1), ...R('chain', -1, 1)], '99 + 1 = 100', [1, 2], [2, 2], '±'],
    ['Длинные цепочки', [], '5 чисел подряд', [1, 2], [4, 5], '±'],
    ['Двузначные в уме', [], '64 + 29 = 93', two, [2, 3], '±'],
    ['Трёхзначные', [], '248 + 375 = 623', [3, 3], [2, 2], '±'],
    ['Трёхзначные в уме', [], `512 ${MINUS} 187 = 325`, [3, 3], [2, 2], '±'],
    ['Четырёхзначные в уме', [], '2 480 + 1 375', [4, 4], [2, 2], '±'],
  ]],
];

export const LESSONS: readonly LessonInfo[] = blocks.flatMap(([kyu, rows]) => rows.map((r) => ({ kyu, r }))).map(({ kyu, r }, i) => ({
  n: i + 1, title: r[0], kyu, kind: i < 3 ? 'read' as const : 'count' as const, teaches: r[1], formula: r[2], digits: r[3], terms: r[4], signs: r[5], simple: r[6] ?? false,
}));
export const BLOCKS: readonly { kyu: number; lessons: readonly LessonInfo[] }[] = blocks.map(([kyu]) => ({ kyu, lessons: LESSONS.filter((l) => l.kyu === kyu) }));
export const lesson = (n: number): LessonInfo => { const l = LESSONS[n - 1]; if (!l) throw new Error(`Нет урока ${n}`); return l; };

/** Приёмы, которые уже можно давать, когда сдано done уроков */
export const rulesAfter = (done: number): RuleId[] => LESSONS.slice(0, Math.max(0, done)).flatMap((l) => l.teaches);
/** Кю после done сданных уроков; null, пока первый блок не закрыт */
export const kyuAfter = (done: number): number | null => { let k: number | null = null; for (const b of BLOCKS) if (b.lessons[b.lessons.length - 1]!.n <= done) k = b.kyu; return k; };
