/* Новый кю: волна сброса, косточки набирают номер, из размытия появляется «9 кю» */
import type { Nav, Route, Screen } from '../types.ts';
import { createAbacus } from '../abacus.ts';
import { KYU } from '../lessons.ts';
import { $, Life, el } from '../ui.ts';

/** с десятого кю всё начинается, поэтому перед ним стоит число из урока 3 */
const FIRST = 47;

export const kyuScreen = (nav: Nav, r: Extract<Route, { id: 'kyu' }>): Screen => {
  const { kyu } = r, words = KYU[kyu] ?? { text: '', next: '' }, life = new Life(), ab = createAbacus({ cols: 2 });
  const s = el(`<section class="screen full kyu"><div class="mid"></div><div class="say" role="status"></div><button type="button" class="cap" data-close>Дальше</button></section>`), say = $(s, '.say');
  let shown = false;
  const word = (still: boolean) => { shown = true; say.append(el(`<div${still ? '' : ' class="rise"'}><p class="huge">${kyu} кю</p><p>${words.text}</p><p class="dim">${words.next}</p></div>`)); };
  const skip = () => { if (shown) return; life.end(); ab.stop(); ab.set(kyu); word(false); };
  $(s, '.mid').append(ab.el); ab.set(kyu < 10 ? kyu + 1 : FIRST, true);
  s.addEventListener('pointerdown', skip);

  return {
    el: s,
    async start() {
      if (nav.calm()) { ab.set(kyu, true); word(true); return; }
      await life.sleep(500); await ab.clear();
      await life.sleep(260); if (kyu % 10 >= 5) { ab.set(5); await life.sleep(190); }
      ab.set(kyu); await life.sleep(240); word(false);
    },
    stop() { life.end(); ab.stop(); ab.destroy(); },
    key(e) { if (e.key !== 'Enter' && e.key !== ' ') return false; if (e.target instanceof HTMLButtonElement) return false; if (shown) nav.close(); else skip(); return true; },
  };
};
