/* ЗАГОТОВКА. Субагент «Прогресс» */
import type { Nav, Screen } from '../types.ts'; import { el } from '../ui.ts';
export const meTab = (_nav: Nav): Screen => ({ el: el('<section class="screen tab"><h1>Я</h1></section>') });
