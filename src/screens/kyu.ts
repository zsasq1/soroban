/* Новый уровень: волна сброса, косточки набирают номер, из размытия появляется «9 кю» */
import type { Nav, Route, Screen } from '../types.ts';
import { createAbacus } from '../abacus.ts';
import { LESSONS, levelName } from '../course.ts';
import { KYU } from '../lessons.ts';
import { $, Life, el } from '../ui.ts';
import { nextCard, seen, unlock } from '../unlock.ts';

/** перед десятым кю и первым даном прежнего номера нет, поэтому там число из урока 3 */
const FIRST = 47;

export const kyuScreen = (nav: Nav, r: Extract<Route, { id: 'kyu' }>): Screen => {
  /** что набрать: у кю номер убывает, у данов растёт */
  const { kyu } = r, no = kyu > 0 ? kyu : 1 - kyu, words = KYU[kyu] ?? { text: '', next: '' }, life = new Life(), ab = createAbacus({ cols: 2 });
  const s = el(`<section class="screen full kyu"><div class="mid"></div><div class="say" role="status"></div><button type="button" class="cap" data-close>Дальше</button></section>`), say = $(s, '.say');
  // первый урок новой главы: его замок открывается здесь
  const n = nav.store.data.done + 1, calm = nav.calm(), card = n > LESSONS.length ? null : nextCard(n, !calm && seen.lock < n, () => { if (shown) nav.open({ id: 'lesson', n }); });
  if (card) { card.inert = true; $(s, '.cap').before(card); }
  let shown = false;
  const word = (still: boolean) => {
    shown = true; if (card) { card.inert = false; if (!still && seen.lock < n) unlock(card.firstElementChild as HTMLElement, { wait: 760 }); seen.lock = Math.max(seen.lock, n); }
    say.append(el(`<div${still ? '' : ' class="rise"'}><p class="huge">${levelName(kyu)}</p><p>${words.text}</p><p class="dim">${words.next}</p></div>`));
  };
  const skip = () => { if (shown) return; life.end(); ab.stop(); ab.set(no); word(false); };
  $(s, '.mid').append(ab.el); ab.set(kyu < 0 ? no - 1 : kyu && kyu < 10 ? kyu + 1 : FIRST, true);
  s.addEventListener('pointerdown', skip);

  return {
    el: s,
    async start() {
      if (nav.calm()) { ab.set(no, true); word(true); return; }
      await life.sleep(500); await ab.clear();
      await life.sleep(260); if (no % 10 >= 5) { ab.set(5); await life.sleep(190); }
      ab.set(no); await life.sleep(240); word(false);
    },
    stop() { life.end(); ab.stop(); ab.destroy(); },
    key(e) { if (e.key !== 'Enter' && e.key !== ' ') return false; if (e.target instanceof HTMLButtonElement) return false; if (shown) nav.close(); else skip(); return true; },
  };
};
