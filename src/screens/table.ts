/* Таблица умножения: карта 8 × 8, насколько выучена каждая клетка, и подсказка по нажатию */
import type { Nav, Screen } from '../types.ts';
import { tableCount, tableLevel } from '../adaptive.ts';
import { PAIRS, pairOf, trick } from '../tasks.ts';
import { $, el, nb, topBar } from '../ui.ts';
import { seen } from '../unlock.ts';
import { TABLE, pairsWords } from './train.ts';

const LEVEL = ['ещё не спрашивали', 'пробел', 'почти', 'знаете'];

export const tableScreen = (nav: Nav): Screen => {
  const { table } = nav.store.data, level = (a: number, b: number) => tableLevel(table[pairOf(a, b)]), { known, gaps, asked } = tableCount(table);
  /** клетка закрылась с прошлого раза: закрашивается на глазах, волной от угла, поверх прежнего цвета --was */
  const was = (a: number, b: number) => seen.table[pairOf(a, b)] ?? 0, grew = (a: number, b: number) => level(a, b) > was(a, b);
  const s = el(`<section class="screen full tbl">${topBar()}<h1>Таблица умножения</h1>
    <div class="grid"><span class="h"></span>${TABLE.map((b) => `<span class="h" data-c="${b}">${b}</span>`).join('')}${TABLE.map((a) => `<span data-r="${a}">${a}</span>${TABLE.map((b) => `<button type="button" class="k${level(a, b)}${grew(a, b) ? ` grew" style="--d:${a + b - 4};--was:var(--l${was(a, b)})` : ''}" data-a="${a}" data-b="${b}" aria-label="${a} на ${b}, ${a * b}, ${LEVEL[level(a, b)]}">${a * b}</button>`).join('')}`).join('')}</div>
    <div class="key" aria-hidden="true">${[3, 2, 1, 0].filter((k) => k || asked < PAIRS.length).map((k) => `<span><i class="k${k}"></i>${k ? LEVEL[k] : 'не было'}</span>`).join('')}</div><div class="tip" role="status"></div>
    <div class="ends"><button type="button" class="cap">${gaps || !asked ? asked ? 'Закрыть пробелы' : 'Проверить себя' : known < PAIRS.length ? 'Двенадцать вопросов' : 'Повторить'}</button><button type="button" class="txt">Вся таблица вразброс</button></div></section>`);
  for (const k of PAIRS) seen.table[k] = tableLevel(table[k]);
  const tip = $(s, '.tip'), grid = $(s, '.grid'); let cur = '';
  const say = (h: string) => tip.replaceChildren(el(`<div class="swap">${h}</div>`));
  const plain = () => say(asked ? `<p class="eq">${pairsWords(known)}</p><p class="dim">Нажмите на клетку, чтобы увидеть, как её запомнить.</p>` : '<p class="eq">36 пар</p><p class="dim">Проверьте, что вы уже помните, или нажмите на клетку.</p>');
  const pick = (a: number, b: number) => {
    const k = `${a}${b}`; cur = cur === k ? '' : k; grid.classList.toggle('picked', !!cur);
    for (const x of grid.children) { const d = (x as HTMLElement).dataset; x.classList.toggle('sel', !!cur && ((+d.a! === a && +d.b! === b) || (+d.a! === b && +d.b! === a))); x.classList.toggle('hot', !!cur && (+d.r! === a || +d.c! === b)); if (d.a) x.setAttribute('aria-pressed', String(cur === d.a + d.b!)); }
    if (cur) say(`<p class="eq">${a} × ${b} = ${a * b}</p><p>${nb(trick(a, b))}</p>`); else plain();
  };
  grid.addEventListener('click', (e) => { const d = (e.target as Element).closest<HTMLElement>('button')?.dataset; if (d) pick(+d.a!, +d.b!); });
  const go = (all: boolean) => () => nav.open({ id: 'drill', all });
  $(s, '.cap').addEventListener('click', go(false)); $(s, '.txt').addEventListener('click', go(true));
  plain();
  return { el: s, key(e) { if (e.key !== 'Enter' || e.target instanceof HTMLButtonElement) return false; go(false)(); return true; } };
};
