/* ЗАГОТОВКА. Субагент «Уроки» */
import type { Nav } from '../types.ts'; import { el } from '../ui.ts';
/** шпаргалка: раскрывается как меню из левого верхнего угла; внутри кнопка data-unsheet */
export const sheetView = (_nav: Nav): HTMLElement => el('<div class="sheet" role="dialog" aria-label="Формулы"><div class="veil"></div><span class="bloom"></span><div class="in"><div class="top"><button class="round" data-unsheet aria-label="Закрыть"><span class="menu"><i></i><i></i><i></i></span></button></div><div class="fx scrolls"></div></div></div>');
