/* Мелочи, общие для всех экранов */
import { MINUS } from './course.ts';
export { MINUS };

export const el = <T extends HTMLElement = HTMLElement>(html: string): T => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild as T; };
export const $ = <T extends HTMLElement = HTMLElement>(root: ParentNode, sel: string): T => { const x = root.querySelector<T>(sel); if (!x) throw new Error('Нет элемента ' + sel); return x; };

const svg = (w: number, h: number, vb: string, body: string, sw = 2, cls = '') => `<svg ${cls ? `class="${cls}" ` : ''}width="${w}" height="${h}" viewBox="0 0 ${vb}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
export const icon = {
  check: svg(15, 15, '16 16', '<path pathLength="1" d="M3 8.6 6.6 12 13 4.6"/>', 2.4),
  tick: svg(36, 36, '16 16', '<path d="M3 8.6 6.6 12 13 4.6"/>'),
  chev: svg(9, 15, '9 15', '<path d="m1.5 1.5 6 6-6 6"/>', 2, 'chev'),
  x: svg(18, 18, '18 18', '<path d="M3 3l12 12M15 3 3 15"/>', 2.2),
  del: svg(31, 24, '31 24', '<path d="M10 2h16a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H10L2 12Z"/><path d="m15 8.5 7 7m0-7-7 7"/>'),
  mic: svg(20, 24, '20 24', '<rect x="6.5" y="1.5" width="7" height="12.5" rx="3.5"/><path d="M2.5 11a7.5 7.5 0 0 0 15 0M10 18.5v4"/>'),
  arrow: svg(22, 14, '22 14', '<path d="M2 7h18M14.5 1.5 20 7l-5.5 5.5"/>', 2.2),
  safe: svg(13, 16, '13 16', '<path d="M3.1 6.8V4.9a3.4 3.4 0 0 1 6.8 0v1.9M2.3 6.8h8.4a1.5 1.5 0 0 1 1.5 1.5v5.4a1.5 1.5 0 0 1-1.5 1.5H2.3a1.5 1.5 0 0 1-1.5-1.5V8.3a1.5 1.5 0 0 1 1.5-1.5Z"/>', 1.3, 'chev'),
  play: '<svg width="19" height="19" viewBox="0 0 19 19" fill="currentColor" stroke="currentColor" stroke-width="3" stroke-linejoin="round" aria-hidden="true"><path d="M5.2 3.5v12L15.5 9.5Z"/></svg>',
  up: svg(16, 18, '16 18', '<path d="M8 16.5V2M2 7.8l6-6 6 6"/>', 2.2),
  lock: '<svg class="chev" width="13" height="16" viewBox="0 0 13 16" fill="currentColor" aria-hidden="true"><path d="M2 6.5V5a4.5 4.5 0 0 1 9 0v1.5h.5A1.5 1.5 0 0 1 13 8v6.5a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 0 14.5V8a1.5 1.5 0 0 1 1.5-1.5Zm1.8 0h5.4V5a2.7 2.7 0 0 0-5.4 0Z"/></svg>',
};

/** Значок вкладки: столбик соробана, на котором набрано v. Рисуется снизу вверх: верхняя косточка ближе к глазу */
export const mini = (v: number): string => `<i class="mini" aria-hidden="true">${[3, 2, 1, 0].map((k) => `<b class="${k < v ? 'on' : k === v ? 'lone' : ''}" style="--k:${k}"></b>`).join('')}</i>`;
/** Палец прижимает косточки к планке сразу, не дожидаясь смены раздела. Если раздел не открылся, они опускаются обратно */
export const pressMini = (bar: HTMLElement): void => {
  bar.addEventListener('pointerdown', (e) => {
    const b = (e.target as Element).closest('button'); if (!b || e.button) return;
    const id = b.dataset.down = String(e.timeStamp), off = new AbortController();
    // click приходит чуть позже pointerup: до него косточки держим, иначе они дёрнутся вниз и снова вверх
    const up = (): void => { off.abort(); setTimeout(() => { if (b.dataset.down === id) delete b.dataset.down; }, 60); };
    for (const n of ['pointerup', 'pointercancel', 'blur']) addEventListener(n, up, { signal: off.signal });
  });
};

/** Верхняя строка внутреннего экрана. data-close и data-sheet обрабатывает app.ts */
export const topBar = ({ progress, sheet, close = true }: { progress?: number; sheet?: boolean; close?: boolean } = {}): string =>
  `<div class="top">${sheet ? '<button class="round" data-sheet aria-label="Формулы"><span class="menu"><i></i><i></i><i></i></span></button>' : '<span style="width:10px"></span>'}` +
  (progress === undefined ? '<span style="flex:1"></span>' : `<span class="track" role="progressbar" aria-label="Пройдено" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(progress * 100)}"><i style="transform:scaleX(${progress})"></i></span>`) +
  (close ? `<button class="round" data-close aria-label="Закрыть">${icon.x}</button>` : '<span style="width:44px"></span>') + '</div>';
export const setProgress = (root: ParentNode, x: number): void => { const t = $(root, '.track'); t.setAttribute('aria-valuenow', String(Math.round(x * 100))); $(t, 'i').style.transform = `scaleX(${x})`; };

/** 2 708, −12 */
export const num = (n: number): string => (n < 0 ? MINUS : '') + String(Math.abs(n)).replace(/\B(?=(\d{3})+$)/g, '\u00A0');
/** с прописной буквы */
export const cap = (t: string): string => t[0]!.toUpperCase() + t.slice(1);
/** 47 + 38 − 6 */
export const expr = (terms: readonly number[]): string => terms.map((t, i) => i ? `${t < 0 ? MINUS : '+'}\u00A0${num(Math.abs(t))}` : num(t)).join(' ');
/** числа, равенства и короткие слова не рвутся между строками */
export const nb = (t: string): string => t.replace(/ ([×÷=+−]) /g, '\u00A0$1\u00A0').replace(/(^|[\s(])((?:[а-яё]{1,2} )+)(?=\S)/gi, (_, a: string, b: string) => a + b.replaceAll(' ', '\u00A0')).replace(/(\d) (?=(раз|минут|рубл|десят|сот|мин|г)[а-я]*)/g, '$1\u00A0');
/** 4200 → «4,2» */
export const sec = (ms: number): string => (Math.round(ms / 100) / 10).toFixed(1).replace('.', ',').replace(',0', '');
/** plural(5, 'день', 'дня', 'дней') → «дней» */
export const plural = (n: number, one: string, few: string, many: string): string => { const a = Math.abs(n) % 100, b = a % 10; return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many; };

/** Время экрана. После end() ни одно ожидание не продолжится: показ не «догонит» пользователя на другом экране */
export class Life {
  private alive = true;
  get on(): boolean { return this.alive; }
  sleep(ms: number): Promise<void> { return new Promise((ok) => setTimeout(() => { if (this.alive) ok(); }, ms)); }
  /** вызывать fn(мс с начала) каждый кадр, пока не пройдёт total или fn не вернёт true */
  frames(total: number, fn: (ms: number) => boolean | void): Promise<void> {
    return new Promise((ok) => { const t0 = performance.now(); const tick = () => { if (!this.alive) return; const d = performance.now() - t0; if (d >= total || fn(d)) return ok(); requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  }
  end(): void { this.alive = false; }
}
