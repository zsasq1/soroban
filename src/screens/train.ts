/* ЗАГОТОВКА. Субагент «Тренировка» */
import type { Nav, Route, Screen } from '../types.ts'; import { el, icon } from '../ui.ts';
const plain = (t: string): Screen => ({ el: el(`<section class="screen full"><div class="top" style="justify-content:flex-end"><button class="round" data-close aria-label="Закрыть">${icon.x}</button></div><h1>${t}</h1></section>`) });
export const trainTab = (_nav: Nav): Screen => ({ el: el('<section class="screen tab"><h1>Тренировка</h1></section>') });
export const setupScreen = (_nav: Nav, _r: Extract<Route, { id: 'setup' }>): Screen => plain('Перед стартом');
export const freeScreen = (_nav: Nav): Screen => plain('Соробан');
