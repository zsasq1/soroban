/* Цифровая панель и блок «пример + ответ + панель». Этим же пользуется экран урока */
import type { Nav, Problem } from '../types.ts';
import { PAIR, fitOf } from '../hear.ts';
import { REST, answerText } from '../tasks.ts';
import { $, MINUS, el, expr, icon, nb, num } from '../ui.ts';
import { createAloud } from './aloud.ts';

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

/** Кнопки на месте панели, первая главная. Первые 300 мс глухие: второе касание двойного нажатия не должно попасть в них */
export interface Choice { el: HTMLElement; ready(): boolean }
export const createChoice = (...list: [string, () => void][]): Choice => {
  const t0 = performance.now(), ready = () => performance.now() - t0 > 300;
  const box = el('<div class="choice swap"></div>');
  for (const [i, [name, on]] of list.entries()) { const b = el(`<button type="button" class="${i ? 'txt' : 'cap'}">${name}</button>`); b.addEventListener('click', () => { if (ready()) on(); }); box.append(b); }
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

/** чек: что купили, сколько дали */
export const billView = (rows: readonly (readonly [string, string])[]): string => `<div class="bill group plain">${rows.map(([a, b]) => `<div class="row"><span class="grow">${a}</span><b>${b}</b></div>`).join('')}</div>`;
/** задание второй части: «47 × 8» строкой, задача — чеком и вопросом; под ним бледнеющая подсказка */
const taskView = (p: Problem, hint: boolean): HTMLElement => {
  const { text, rows, why } = p.task!, lines = p.task!.hint ?? why.slice(0, -1).map(([l]) => l), tip = hint && lines.length ? `<div class="tips" role="note">${lines.map((l) => `<span>${nb(l)}</span>`).join('')}</div>` : '';
  return rows ? el(`<div class="story swap">${billView(rows)}<p class="q">${nb(text)}</p>${tip}</div>`) : el(`<div class="line1 swap"><div class="sum" style="--em:${emOf(text).toFixed(2)}">${nb(text)}</div>${tip}</div>`);
};
/** как прочитать пример вслух */
const spoken = (p: Problem): string => p.task ? `${(p.task.rows ?? []).map((r) => r.join(' ')).concat(p.task.text).join(', ')}` : expr(p.terms);

/** пример с вводом ответа: сам рисует пример, ввод, галочку, зачёркивание и верный ответ */
export interface Quiz {
  /** пример и ответ, ставится в .mid */
  el: HTMLElement;
  /** панель или кнопки «Разобрать» / «Дальше», ставится в .under */
  under: HTMLElement;
  ask(p: Problem): void;
  /** включить микрофон ещё до первого вопроса; иначе он включится вместе с ним */
  wake(): void;
  key(e: KeyboardEvent): boolean;
  stop(): void;
}
export interface QuizEvents {
  /** Ответ дан: ms — время от появления примера. Ошибку в ответе голосом записываем, только когда человек выбрал кнопку: его могли не так расслышать */
  answer(p: Problem, given: number, ok: boolean, ms: number): void;
  /** можно показывать следующий: после верного — сразу, после ошибки — по кнопке «Дальше» */
  next(): void;
  /** кнопка «Разобрать»; нет — кнопку не показывать (зачёт) */
  explain?(p: Problem, given: number): void;
  /** после ошибки сразу показать, как запомнить: вместо «Разобрать» */
  tip?(p: Problem): string | undefined;
  /** ответ неверный: показать это на экране сразу, не дожидаясь записи */
  miss?(): void;
}
/** Голос. quick — число читают, а не считают: неверный ответ принимаем сразу. ahead — экран спрашивает раньше, чем quiz: сколько цифр ждём и можно ли ответить */
export interface QuizVoice { nav: Nav; quick?: boolean; ahead?: { digits(): number; open(n: number | 'again', end: boolean): boolean } }
/** неверное число, названное вслух, ждёт столько: человек мог считать вслух или оговориться */
const HOLD = 1600;
/** blind — примера на экране нет, только ответ (вспышки); hint — под заданием строки подсказки, их яркость --tip */
export const createQuiz = (e: QuizEvents, { blind = false, hint = false, voice }: { blind?: boolean; hint?: boolean; voice?: QuizVoice } = {}): Quiz => {
  const box = el(`<div class="quiz${blind ? ' blind' : ''}${hint ? ' hinted' : ''}"><div class="ans"><span class="given"><span class="mine"></span><span class="tick">${icon.tick}</span></span><span class="unit"></span><span class="right"></span><span class="tell" role="status"></span></div><span class="sr" role="status"></span></div>`);
  const under = el('<div class="under"></div>'), ans = $(box, '.ans'), given = $(box, '.given'), mine = $(box, '.mine'), unit = $(box, '.unit'), right = $(box, '.right'), live = $(box, '.sr'), note = $(box, '.tell');
  const watch = new Watch();
  let state: 'off' | 'ask' | 'good' | 'wrong' | 'idle' = 'off', cur: Problem | null = null, sum: HTMLElement | null = null, text = '', early = '', timer: ReturnType<typeof setTimeout> | undefined, choice: Choice | null = null;
  /** ответ пришёл голосом; его ошибка ещё не записана; неверное число ждёт до этого таймера */
  let voiced = false, owed: ((good: boolean) => void) | null = null, hold: ReturnType<typeof setTimeout> | undefined, telling: ReturnType<typeof setTimeout> | undefined;

  /** у деления с остатком два числа: «7r1» — частное 7, остаток 1 */
  const two = () => !!cur?.task?.rest, parts = (): string[] => text.split('r');
  const show = () => { const [q = '', r] = parts(); mine.textContent = (q && num(+q)) + (r === undefined ? '' : ` ост. ${r}`); mine.classList.toggle('more', r === ''); ans.style.setProperty('--now', Math.max(1, emOf(mine.textContent + unit.textContent)).toFixed(2)); if (text) tell(''); };
  const type = (k: string) => { const last = parts().at(-1)!; text = k === 'del' ? text.slice(0, -1) : last === '0' ? text.slice(0, -1) + k : last.length < (two() ? 3 : 6) ? text + k : text; show(); };
  const settle = (good = false) => { owed?.(good); owed = null; };
  const go = () => { clearTimeout(timer); settle(); state = 'idle'; choice = null; e.next(); };
  const tell = (t: string, keep = false) => { if (t ? text : !note.firstChild) return; clearTimeout(telling); note.replaceChildren(...t ? [el(`<span class="swap">${nb(t)}</span>`)] : []); if (t && !keep) telling = setTimeout(() => note.replaceChildren(), 2600); };
  /** «Готово» заполняется и сработает само */
  const wait = (on: boolean) => { clearTimeout(hold); pad.el.lastElementChild!.classList.toggle('auto', on); if (on) hold = setTimeout(() => { if (state === 'ask' && cur) check(cur); }, HOLD); };
  const fit = (s: string) => ans.style.setProperty('--em', emOf(s).toFixed(2));

  const value = () => { const [q = '0', r = '0'] = parts(); return two() ? +q * REST + +r : +text; };
  const check = (p: Problem) => {
    const n = value(), ok = n === p.answer, ms = Math.round(watch.ms); watch.pause(); wait(false); tell('');
    if (ok) { state = 'good'; ans.classList.add('good'); live.textContent = 'Верно'; timer = setTimeout(go, 400); }
    else {
      state = 'wrong'; const from = given.getBoundingClientRect(); right.textContent = answerText(p); unit.textContent = ''; fit(answerText(p, n) + '00' + answerText(p)); ans.classList.add('wrong');
      // ответ отъезжает влево, освобождая место верному, а не прыгает
      const to = given.getBoundingClientRect(), dx = from.left + from.width / 2 - to.left - to.width / 2;
      if (!matchMedia('(prefers-reduced-motion:reduce)').matches && !document.documentElement.classList.contains('calm')) given.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' });
      if (voiced) owed = (good) => e.answer(p, good ? p.answer : n, good, ms);
      const why = e.explain && (() => { settle(); e.explain!(p, n); }), tip = e.tip?.(p), held = under.contains(document.activeElement);
      live.textContent = `Неверно. Ваш ответ ${answerText(p, n)}, верный ${answerText(p)}. ${tip ?? ''}`;
      choice = createChoice(...why && !tip ? [['Разобрать', why] as [string, () => void]] : [], ['Дальше', go], ...voiced ? [[`Было сказано ${answerText(p)}`, () => { settle(true); go(); }] as [string, () => void]] : []);
      if (tip) choice.el.prepend(el(`<p class="tip">${nb(tip)}</p>`));
      // панель убрали вместе с фокусом: отдаём его кнопке «Дальше»
      under.replaceChildren(choice.el); if (held) choice.el.querySelectorAll<HTMLElement>('button')[why && !tip ? 1 : 0]!.focus({ preventScroll: true });
      e.miss?.();
    }
    if (!owed) e.answer(p, n, ok, ms);
  };
  const pad = createPad((k) => {
    if (state === 'ask' && cur) {
      wait(false);
      // набирают вместо услышанного, а не вдогонку ему
      if (k !== 'ok') { if (voiced && !text.endsWith('r')) text = ''; voiced = false; type(k); }
      else if (two() && text && !text.includes('r')) { text += 'r'; show(); }
      else if (text && !text.endsWith('r')) check(cur);
      return;
    }
    if (k === 'del') return;
    // цифра во время зелёного — уже ответ на следующий пример
    if (state === 'good') { go(); if (k === 'ok') return; if (now() === 'ask') return type(k); }
    if (state === 'idle' && k !== 'ok' && !blind && early.length < 6) early += k;
  });
  const now = () => state; // состояние меняется внутри go(), TypeScript этого не видит
  if (blind) pad.el.classList.add('up-in');

  /* ---------- Голос ---------- */
  /** «одиннадцать тысяч… девяносто два»: число разорвала пауза. Складываем, если вышел верный ответ или впереди были тысячи */
  const joined = (n: number, right: number): number => { const was = voiced ? +text : 0, len = 10 ** String(n).length; return was && was % len === 0 && (was + n === right || (was % 1000 === 0 && n < 1000 && n > 0)) ? was + n : n; };
  const heard = (x: number | 'again', end: boolean, old: boolean) => {
    if (voice!.ahead && !voice!.ahead.open(x, end)) return; const p = cur; if (state !== 'ask' || !p) return;
    if (x === 'again') { if (end && !text) tell('Не\u00A0расслышано. Повторите'); return; }
    let t: string, full = true;
    // «семь остаток один» сразу или по очереди: «семь», потом «один»
    if (two()) { const [q, r] = parts(); full = x >= PAIR || r === '' || (!!r && +q! * REST + x === p.answer); t = x >= PAIR ? `${x % PAIR}r${Math.floor(x / PAIR) - 1}` : full ? `${q}r${x}` : `${x}r`; }
    else t = String(joined(x, p.answer));
    const was = text, by = voiced; text = t; const ok = full && value() === p.answer;
    // «сорок…» может оказаться началом «сорок семь»: пока человек не договорил, засчитываем только верное. Начатое ещё до вопроса — счёт вслух
    if (!ok && (!end || (old && !voice!.quick))) { text = was; voiced = by; return; }
    voiced = true; show(); ear!.skip(); if (ok || (full && voice!.quick)) check(p); else wait(full);
  };
  const ear = voice ? createAloud(voice.nav, {
    // вторая половина разорванного числа короче ответа, но она к месту
    fit: (v) => state === 'ask' && cur && !two() && joined(v, cur.answer) === cur.answer ? 0 : fitOf(voice.ahead?.digits() ?? (cur ? String(cur.answer).length : 1), two())(v), heard, tell, live: () => state === 'ask',
    // заговорил снова — поправляется или считает дальше: ждём, пока договорит
    talk(on) { if (state === 'ask' && voiced && text && !text.endsWith('r')) wait(!on); },
    offer(mb, take) {
      if (state !== 'ask') return; const back = (f?: () => void) => () => { f?.(); if (state === 'ask') under.replaceChildren(pad.el); };
      const c = createChoice(['Скачать', back(take)], ['Не сейчас', back()]); c.el.prepend(el(`<p class="tip">${nb(`Чтобы отвечать вслух, нужна нейросеть: ${mb} МБ, один раз. Голос никуда не отправляется.`)}</p>`)); under.replaceChildren(c.el);
    },
  }) : null;
  if (ear) { ans.prepend(ear.el); ans.classList.toggle('talks', !ear.el.hidden); }

  return {
    el: box, under,
    ask(p) {
      clearTimeout(timer); wait(false); settle(); cur = p; state = 'ask'; text = ''; voiced = false; choice = null; mine.textContent = ''; mine.classList.remove('more'); right.textContent = ''; ans.className = ear && !ear.el.hidden ? 'ans talks' : 'ans'; fit(two() ? '00 ост. 000' : p.task?.unit ? '000000' + p.task.unit : '000000');
      const u = p.task?.unit ?? ''; unit.textContent = u && (u === '%' ? u : `\u00A0${u}`); unit.className = u.length > 1 ? 'unit word' : 'unit'; show(); ear?.mark(); ear?.wake();
      if (!blind) { const s = p.task ? taskView(p, hint) : sumView(p.terms); if (sum) sum.replaceWith(s); else box.prepend(s); sum = s; box.classList.toggle('long', p.terms.length > 2); box.classList.toggle('tale', !!p.task?.rows); }
      if (blind || under.firstChild !== pad.el) under.replaceChildren(pad.el);
      live.textContent = blind ? 'Введите ответ' : spoken(p);
      for (const k of early) type(k);
      early = ''; watch.start();
    },
    wake() { ear?.wake(); },
    key(ev) {
      // Enter на кнопке, выбранной с клавиатуры, нажимает саму кнопку
      if (ev.key === 'Enter' && ev.target instanceof HTMLButtonElement) return false;
      if (ev.repeat && ev.key !== 'Backspace') return /^(\d|Enter)$/.test(ev.key);
      if (state === 'wrong') { if (ev.key !== 'Enter') return false; if (choice?.ready()) go(); return true; }
      return state !== 'off' && pad.press(ev.key);
    },
    stop() { clearTimeout(timer); clearTimeout(telling); wait(false); ear?.stop(); settle(); state = 'off'; early = ''; watch.end(); },
  };
};
