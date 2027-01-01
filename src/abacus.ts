/* ЗАГОТОВКА. Субагент «Соробан» заменит содержимое, подпись функции сохранить */
import type { AbacusOptions, AbacusView } from './types.ts';
import { el } from './ui.ts';
export const createAbacus = (o: AbacusOptions): AbacusView => { const e = el(`<div class="ab" style="width:${o.cols * 60}px;height:300px"></div>`); let v = 0; return { el: e, get value() { return v; }, set(x) { v = x; }, async clear() { v = 0; }, async play() { return true; }, stop() {}, setTouch() {}, fade(x) { e.style.opacity = String(x); }, destroy() { e.remove(); } }; };
