/* ЗАГОТОВКА. Субагент «Прогресс» */
import type { Nav, Screen } from '../types.ts'; import { el } from '../ui.ts';
export const todayTab = (_nav: Nav): Screen => ({ el: el('<section class="screen tab"><h1>Сегодня</h1></section>') });
