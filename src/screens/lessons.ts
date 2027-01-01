/* ЗАГОТОВКА. Субагент «Уроки» */
import type { Nav, Screen } from '../types.ts'; import { el } from '../ui.ts';
export const lessonsTab = (_nav: Nav): Screen => ({ el: el('<section class="screen tab"><h1>Уроки</h1></section>') });
