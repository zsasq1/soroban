/* Цифровая панель и блок «пример + ответ + панель». Этим же пользуется экран урока */
import type { Problem } from '../types.ts';
import { $, MINUS, el, expr, icon, num } from '../ui.ts';

/** Секундомер, который не считает время, пока страница в фоне. onflip — пошёл или встал */
export class Watch {
  private sum = 0;
  private from: number | null = null;
  private want = false;
  private onflip: ((run: boolean) => void) | undefined;
  private see = (): void => this.sync();
  constructor(onflip?: (run: boolean) => void) { this.onflip = onflip; }
  get ms(): number { return this.sum + (this.from === null ? 0 : performance.now() - this.from); }
  /** с нуля */
  start(): void { this.sum = 0; this.from = null; this.resume(); }
  resume(): void { this.want = true; document.addEventListener('visibilitychange', this.see); this.sync(); }
  pause(): void { this.want = false; this.sync(); }
  end(): void { this.pause(); document.removeEventListener('visibilitychange', this.see); }
  private sync(): void {
    const run = this.want && !document.hidden; if (run === (this.from !== null)) return;
    if (run) this.from = performance.now(); else { this.sum = this.ms; this.from = null; }
    this.onflip?.(run);
  }
}

/** цифровая панель: 1 2 3 сверху, «Стереть» и «Готово». on получает '0'–'9', 'del' или 'ok'.
 *  press(key) — для клавиатуры Mac ('0'–'9', 'Backspace', 'Enter'), вернёт true, если клавиша подошла */
export interface Pad { el: HTMLElement; press(key: string): boolean }
export const createPad = (on: (k: string) => void): Pad => {
  const box = el('<div class="pad"></div>'), hits = new Map<string, () => void>();
  for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok']) {
    const b = el(`<button type="button" class="${/\d/.test(k) ? 'd' : k}" aria-label="${k === 'del' ? 'Стереть' : k === 'ok' ? 'Готово' : k}">${k === 'del' ? icon.del : k === 'ok' ? icon.tick : k}</button>`);
    let off: ReturnType<typeof setTimeout> | undefined, touched = -1e4;
    const hit = () => {
      b.classList.add('hit'); clearTimeout(off);
      // два кадра: подсветка успевает нарисоваться, даже если нажатие короче кадра
      requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(off); off = setTimeout(() => b.classList.remove('hit'), 60); }));
      on(k);
    };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (e.button) return; touched = performance.now(); hit(); });
    b.addEventListener('pointerup', () => { touched = performance.now(); });
    // click сразу после касания — его хвост; click без касания приходит от VoiceOver и пробела
    b.addEventListener('click', () => { if (performance.now() - touched > 600) hit(); });
    hits.set(k, hit); box.append(b);
  }
  return { el: box, press(key) { const f = hits.get(key === 'Backspace' ? 'del' : key === 'Enter' ? 'ok' : key.length === 1 ? key : ''); f?.(); return !!f; } };
};

/** Одна или две кнопки на месте панели. Первые 300 мс глухие: второе касание двойного нажатия не должно попасть в них */
export interface Choice { el: HTMLElement; ready(): boolean }
export const createChoice = (main: [string, () => void], more?: [string, () => void]): Choice => {
  const t0 = performance.now(), ready = () => performance.now() - t0 > 300;
  const box = el('<div class="choice swap"></div>');
  for (const [i, it] of [main, more].entries()) if (it) { const b = el(`<button type="button" class="${i ? 'txt' : 'cap'}">${it[0]}</button>`); b.addEventListener('click', () => { if (ready()) it[1](); }); box.append(b); }
  return { el: box, ready };
};

/** Примерная ширина строки в em: по ней подбирается размер шрифта, без замеров страницы */
export const emOf = (s: string): number => [...s].reduce((a, c) => a + (c === ' ' || c === '\u00A0' ? 0.25 : 0.62), 0);

/** Два числа в строку, три и больше столбиком, семь и больше — в два столбика */
const sumView = (terms: readonly number[]): HTMLElement => {
  const label = `role="img" aria-label="${expr(terms)}"`;
  if (terms.length < 3) return el(`<div class="sum swap" ${label} style="--em:${emOf(expr(terms)).toFixed(2)}">${expr(terms)}</div>`);
  const halves = terms.length < 7 ? 1 : 2, rows = Math.ceil(terms.length / halves);
  const wide = Math.max(...terms.map((t) => emOf(num(Math.abs(t))))) + 0.95;
  const stack = (from: number) => `<div class="stack">${terms.slice(from, from + rows).map((t, i) => `<i>${from + i ? (t < 0 ? MINUS : '+') : ''}</i><b>${num(Math.abs(t))}</b>`).join('')}</div>`;
  return el(`<div class="sum tall swap" ${label} style="--rows:${rows};--em:${(wide * halves + (halves - 1) * 0.8).toFixed(2)}">${Array.from({ length: halves }, (_, k) => stack(k * rows)).join('')}</div>`);
};

/** пример с вводом ответа: сам рисует пример, ввод, галочку, зачёркивание и верный ответ */
export interface Quiz {
  /** пример и ответ, ставится в .mid */
  el: HTMLElement;
  /** панель или кнопки «Разобрать» / «Дальше», ставится в .under */
  under: HTMLElement;
  ask(p: Problem): void;
  key(e: KeyboardEvent): boolean;
  stop(): void;
}
export interface QuizEvents {
  /** ответ дан: ms — время от появления примера */
  answer(p: Problem, given: number, ok: boolean, ms: number): void;
  /** можно показывать следующий: после верного — сразу, после ошибки — по кнопке «Дальше» */
  next(): void;
  /** кнопка «Разобрать»; нет — кнопку не показывать (зачёт) */
  explain?(p: Problem, given: number): void;
}
/** blind — примера на экране нет, только ответ (вспышки) */
export const createQuiz = (e: QuizEvents, { blind = false }: { blind?: boolean } = {}): Quiz => {
  const box = el(`<div class="quiz${blind ? ' blind' : ''}"><div class="ans"><span class="given"><span class="mine"></span><span class="tick">${icon.tick}</span></span><span class="right"></span></div><span class="sr" role="status"></span></div>`);
  const under = el('<div class="under"></div>'), ans = $(box, '.ans'), given = $(box, '.given'), mine = $(box, '.mine'), right = $(box, '.right'), live = $(box, '.sr');
  const watch = new Watch();
  let state: 'off' | 'ask' | 'good' | 'wrong' | 'idle' = 'off', cur: Problem | null = null, sum: HTMLElement | null = null, text = '', early = '', timer: ReturnType<typeof setTimeout> | undefined, choice: Choice | null = null;

  const type = (k: string) => { text = k === 'del' ? text.slice(0, -1) : text === '0' ? k : text.length < 6 ? text + k : text; mine.textContent = text && num(+text); };
  const go = () => { clearTimeout(timer); state = 'idle'; choice = null; e.next(); };
  const fit = (s: string) => ans.style.setProperty('--em', emOf(s).toFixed(2));

  const check = (p: Problem) => {
    const n = +text, ok = n === p.answer, ms = Math.round(watch.ms); watch.pause();
    if (ok) { state = 'good'; ans.classList.add('good'); live.textContent = 'Верно'; timer = setTimeout(go, 400); }
    else {
      state = 'wrong'; const from = given.getBoundingClientRect(); right.textContent = num(p.answer); fit(num(n) + '00' + num(p.answer)); ans.classList.add('wrong');
      // ответ отъезжает влево, освобождая место верному, а не прыгает
      const to = given.getBoundingClientRect(), dx = from.left + from.width / 2 - to.left - to.width / 2;
      if (!matchMedia('(prefers-reduced-motion:reduce)').matches && !document.documentElement.classList.contains('calm')) given.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' });
      live.textContent = `Неверно. Ваш ответ ${num(n)}, верный ${num(p.answer)}`;
      const why = e.explain && (() => e.explain!(p, n));
      choice = why ? createChoice(['Разобрать', why], ['Дальше', go]) : createChoice(['Дальше', go]);
      under.replaceChildren(choice.el);
    }
    e.answer(p, n, ok, ms);
  };
  const pad = createPad((k) => {
    if (state === 'ask' && cur) { if (k !== 'ok') type(k); else if (text) check(cur); return; }
    if (k === 'del') return;
    // цифра во время зелёного — уже ответ на следующий пример
    if (state === 'good') { go(); if (k === 'ok') return; if (now() === 'ask') return type(k); }
    if (state === 'idle' && k !== 'ok' && !blind && early.length < 6) early += k;
  });
  const now = () => state; // состояние меняется внутри go(), TypeScript этого не видит
  if (blind) pad.el.classList.add('up-in');

  return {
    el: box, under,
    ask(p) {
      clearTimeout(timer); cur = p; state = 'ask'; text = ''; choice = null; mine.textContent = ''; right.textContent = ''; ans.className = 'ans'; fit('000000');
      if (!blind) { const s = sumView(p.terms); if (sum) sum.replaceWith(s); else box.prepend(s); sum = s; box.classList.toggle('long', p.terms.length > 2); }
      if (blind || under.firstChild !== pad.el) under.replaceChildren(pad.el);
      live.textContent = blind ? 'Введите ответ' : expr(p.terms);
      for (const k of early) type(k);
      early = ''; watch.start();
    },
    key(ev) {
      // Enter на кнопке, выбранной с клавиатуры, нажимает саму кнопку
      if (ev.key === 'Enter' && ev.target instanceof HTMLButtonElement) return false;
      if (ev.repeat && ev.key !== 'Backspace') return /^(\d|Enter)$/.test(ev.key);
      if (state === 'wrong') { if (ev.key !== 'Enter') return false; if (choice?.ready()) go(); return true; }
      return state !== 'off' && pad.press(ev.key);
    },
    stop() { clearTimeout(timer); state = 'off'; early = ''; watch.end(); },
  };
};
