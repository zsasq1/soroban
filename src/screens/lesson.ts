/* ЗАГОТОВКА. Субагент «Уроки» */
import type { Nav, Route, Screen } from '../types.ts'; import { el, icon } from '../ui.ts';
const plain = (t: string): Screen => ({ el: el(`<section class="screen full"><div class="top" style="justify-content:flex-end"><button class="round" data-close aria-label="Закрыть">${icon.x}</button></div><h1>${t}</h1></section>`) });
export const lessonScreen = (_nav: Nav, r: Extract<Route, { id: 'lesson' }>): Screen => plain('Урок ' + r.n);
