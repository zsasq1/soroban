/* ЗАГОТОВКА. Субагент «Тренировка» */
import type { Nav, Route, Screen } from '../types.ts'; import { el, icon } from '../ui.ts';
const plain = (t: string): Screen => ({ el: el(`<section class="screen full"><div class="top" style="justify-content:flex-end"><button class="round" data-close aria-label="Закрыть">${icon.x}</button></div><h1>${t}</h1></section>`) });
export const resultsScreen = (_nav: Nav, _r: Extract<Route, { id: 'results' }>): Screen => plain('Итоги');
export const explainScreen = (_nav: Nav, _r: Extract<Route, { id: 'explain' }>): Screen => plain('Разбор');
