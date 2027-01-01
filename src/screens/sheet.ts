/* Шпаргалка: раскрывается как меню из левого верхнего угла, чёрточки складываются в крестик */
import type { Kind, Nav, RuleId } from '../types.ts';
import { rulesAfter } from '../course.ts';
import { formulaOf } from '../engine.ts';
import { el } from '../ui.ts';

const PARTS: [title: string, kind: Kind, digits: number[]][] = [['Друзья 5', 'five', [4, 3, 2, 1]], ['Друзья 10', 'ten', [9, 8, 7, 6, 5, 4, 3, 2, 1]], ['Через 5 и 10', 'mixed', [6, 7, 8, 9]]];

export const sheetView = (nav: Nav): HTMLElement => {
  const { done, draft } = nav.store.data, known = new Set(rulesAfter(Math.max(done, draft?.n ?? 0)));
  /* каскад с размытием у строк, которые помещаются на экран; нижние просто проявляются */
  const fit = Math.ceil(innerHeight / 36) - 1; let i = 0;
  const line = (cls: string, a: string, b = ''): string => `<div class="${i < fit ? 'unfold' : 'late'}" style="--i:${i++}"><div class="f2${cls}">${a}${b}</div></div>`;
  const cell = (kind: Kind, sign: '+' | '-', n: number): string => { const r = `${kind}${sign}${n}` as RuleId; return known.has(r) ? `<span>${formulaOf(r)}</span>` : `<span class="far">${formulaOf(r)}<i class="sr">, ещё не пройдено</i></span>`; };
  const rows = PARTS.map(([title, kind, digits]) => line(' t', `<span>${title}</span>`) + digits.map((n) => line('', cell(kind, '+', n), cell(kind, '-', n))).join('')).join('');
  return el(`<div class="sheet" role="dialog" aria-modal="true" aria-label="Формулы"><div class="veil"></div><span class="bloom"></span><div class="in"><div class="top"><button type="button" class="round" data-unsheet aria-label="Закрыть"><span class="menu"><i></i><i></i><i></i></span></button></div><div class="fx scrolls">${rows}</div></div></div>`);
};
