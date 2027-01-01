/* Шпаргалка: раскрывается как меню из левого верхнего угла, чёрточки складываются в крестик */
import type { Kind, Nav, RuleId } from '../types.ts';
import { MINUS as M, PART1, rulesAfter } from '../course.ts';
import { formulaOf } from '../engine.ts';
import { el } from '../ui.ts';

const PARTS: [title: string, kind: Kind, digits: number[]][] = [['Друзья 5', 'five', [4, 3, 2, 1]], ['Друзья 10', 'ten', [9, 8, 7, 6, 5, 4, 3, 2, 1]], ['Через 5 и 10', 'mixed', [6, 7, 8, 9]]];
/** вторая часть: формула и урок, в котором она появляется */
const MORE: [title: string, list: [formula: string, lesson: number][]][] = [
  ['Быстрые приёмы', [['× 5 = × 10 ÷ 2', 41], ['÷ 5 = × 2 ÷ 10', 42], ['× 50 = × 100 ÷ 2', 41], ['÷ 50 = × 2 ÷ 100', 42], ['× 25 = × 100 ÷ 4', 41], ['÷ 25 = × 4 ÷ 100', 42], [`× 99 = × 100 ${M} × 1`, 43], [`× 98 = × 100 ${M} × 2`, 43], ['× 11 = × 10 + × 1', 44], ['× 15 = × 10 + × 5', 44]]],
  ['Проценты', [['10% = ÷ 10', 52], ['1% = ÷ 100', 52], ['5% = 10% ÷ 2', 52], ['50% = ÷ 2', 52], ['25% = ÷ 4', 53], ['20% = ÷ 5', 53], ['15% = 10% + 5%', 53], ['75% = ÷ 4 × 3', 53]]],
];

export const sheetView = (nav: Nav): HTMLElement => {
  const { done, draft } = nav.store.data, upto = Math.max(done, draft?.n ?? 0), known = new Set(rulesAfter(upto));
  /* каскад с размытием у строк, которые помещаются на экран; нижние просто проявляются */
  const fit = Math.ceil(innerHeight / 36) - 1; let i = 0;
  const line = (cls: string, a: string, b = ''): string => `<div class="${i < fit ? 'unfold' : 'late'}" style="--i:${i++}"><div class="f2${cls}">${a}${b}</div></div>`;
  const span = (text: string, on: boolean): string => on ? `<span>${text}</span>` : `<span class="far">${text}<i class="sr">, ещё не пройдено</i></span>`;
  const cell = (kind: Kind, sign: '+' | '-', n: number): string => { const r = `${kind}${sign}${n}` as RuleId; return span(formulaOf(r), known.has(r)); };
  // вторая часть стоит первой: когда она начата, нужнее её формулы
  const more = upto > PART1 ? MORE.map(([title, list]) => line(' t', `<span>${title}</span>`) + list.flatMap(([a, n], k) => k % 2 ? [] : [line(' s', span(a, n <= upto), list[k + 1] ? span(list[k + 1]![0], list[k + 1]![1] <= upto) : '')]).join('')).join('') : '';
  const rows = more + PARTS.map(([title, kind, digits]) => line(' t', `<span>${title}</span>`) + digits.map((n) => line('', cell(kind, '+', n), cell(kind, '-', n))).join('')).join('');
  return el(`<div class="sheet" role="dialog" aria-modal="true" aria-label="Формулы"><div class="veil"></div><span class="bloom"></span><div class="in"><div class="top"><button type="button" class="round" data-unsheet aria-label="Закрыть"><span class="menu"><i></i><i></i><i></i></span></button></div><div class="fx scrolls">${rows}</div></div></div>`);
};
