/* Урок: показ → образы → косточки руками → бледнеющий соробан → зачёт; после несданного зачёта — работа над ошибками.
   Во второй части (с урока 31) образов нет, а вместо бледнеющего соробана под примером бледнеют строки подсказки */
import type { AbacusView, Answer, LessonDraft, LessonStage, Nav, Problem, Route, RuleId, Screen, SessionReport } from '../types.ts';
import { createAbacus } from '../abacus.ts';
import { LESSONS, PART1, lesson, rulesAfter } from '../course.ts';
import { colsFor, problem } from '../engine.ts';
import { lessonSpec, makeProblem, makeSet, readNumbers } from '../generator.ts';
import { goalOf, lessonSize, lessonText, movesOf, showCols, type LessonStep } from '../lessons.ts';
import { beadsOf, fits, isDiv, rungsOf, slot2, slotOf, tenthsOf, text2 } from '../lessons2.ts';
import { REST, answerText, makeTask, makeTasks } from '../tasks.ts';
import { $, Life, el, expr, icon, nb, num, setProgress, topBar } from '../ui.ts';
import { nextCard, seen, unlock } from '../unlock.ts';
import { createLadder, createMarks, createTen } from './ladder.ts';
import { Watch, createQuiz, emOf, type Quiz, type QuizEvents } from './pad.ts';
import { arrows, wrongRow } from './results.ts';
import { secWords } from './train.ts';

/** emOf считает все знаки шириной с цифру, а стрелка в «47 → 77 → 85» почти вдвое шире */
const wideOf = (s: string): number => emOf(s) + 0.4 * (s.split('→').length - 1);

const PASS = 0.9;
/** до этого урока неактивные косточки бледнее: глаз учится смотреть на те, что у планки */
const HINT = 11;

/** Расположение: show — показ; hands — косточки на весь экран; side — соробан рядом с ответом; stack — над ответом (широкие числа); quiz — без соробана; text — переход; end — итог */
type Lay = 'show' | 'hands' | 'side' | 'stack' | 'quiz' | 'text' | 'end';
/** То, что сейчас под верхней строкой. Новый этап — новый View, внутри этапа соробан один и тот же */
interface View { lay: Lay; nodes: HTMLElement[]; start?(): void; stop?(): void; key?(e: KeyboardEvent): boolean }

const isEnter = (e: KeyboardEvent): boolean => e.key === 'Enter' && !(e.target instanceof HTMLButtonElement);
const button = (name: string, cls: string, on: () => void): HTMLButtonElement => { const b = el<HTMLButtonElement>(`<button type="button" class="${cls}">${name}</button>`); b.addEventListener('click', on); return b; };
/** деление на соробане: что стоит слева от пустого столбика и что справа */
const splitUp = (v: number, b: number): [answer: string, left: string] => { const q = Math.floor(v / 10 ** (b + 1)); return [q ? num(q) : '', num(v % 10 ** b)]; };
/** Касание сразу после смены экрана — хвост двойного нажатия по прежней кнопке */
const guard = (): (() => boolean) => { const t0 = performance.now(); return () => performance.now() - t0 > 300; };
/** Стрелки на Mac: вверх и вниз двигают косточки, влево и вправо переводят на соседний столбик */
const beadKeys = (ab: AbacusView, e: KeyboardEvent): boolean => {
  const cols = [...ab.el.querySelectorAll<HTMLElement>('[role=slider]')]; if (!cols.length || !e.key.startsWith('Arrow')) return false;
  const i = cols.indexOf(document.activeElement as HTMLElement), at = i < 0 ? cols.length - 1 : i, by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
  const c = cols[Math.min(cols.length - 1, Math.max(0, at + by))]!; c.focus();
  if (!by && i < 0) c.dispatchEvent(new KeyboardEvent('keydown', { key: e.key }));
  return true;
};

/** Пример или число набирает на соробане сам ученик. Договор тот же, что у createQuiz. split — деление: столько столбиков справа отдано делимому, ответ растёт слева */
const createBuild = (ab: AbacusView, e: QuizEvents, split = 0): Quiz => {
  const box = el('<div class="task"><div class="sum"></div><div class="note" role="status"></div></div>'), sum = $(box, '.sum'), note = $(box, '.note'), under = el('<div class="pair"></div>'), watch = new Watch();
  let cur: Problem | null = null, state: 'off' | 'ask' | 'good' | 'wrong' = 'off', timer: ReturnType<typeof setTimeout> | undefined, ready = guard();
  const span = (p: Problem): { from: number; to: number } => p.task ? beadsOf(p, split) : { from: p.terms.length > 1 ? p.terms[0]! : 0, to: p.answer }, big = 10 ** (split + 1);
  /** что стоит на соробане, тем же числом, что и ответ */
  const read = (p: Problem, v: number): number => !split ? v : p.task?.rest ? Math.floor(v / big) * REST + v % big : Math.floor(v / big);
  const wrong = (p: Problem, v: number): string => {
    if (split) return `Верно <b>${answerText(p)}</b>, у вас ${num(Math.floor(v / big))}${v % big === span(p).to % big ? '' : `, справа ${num(v % big)}`}`;
    return p.task || p.terms.length > 1 ? `Верно <b>${num(p.answer)}</b>, у вас ${num(v)}` : `У вас ${num(v)}`;
  };
  const go = () => { clearTimeout(timer); state = 'off'; e.next(); };
  const check = () => {
    if (state !== 'ask' || !cur || !ready()) return;
    const p = cur, v = ab.value, given = read(p, v), ok = v === span(p).to, ms = Math.round(watch.ms); watch.pause(); ab.setTouch(false); ready = guard();
    state = ok ? 'good' : 'wrong'; note.className = 'note ' + state;
    if (ok) { note.innerHTML = `<span>${answerText(p)}</span>${icon.tick}<span class="sr">, верно</span>`; timer = setTimeout(go, 500); }
    else {
      note.innerHTML = `<span>${wrong(p, v)}</span>`;
      const safe = (f: () => void) => () => { if (ready()) f(); };
      under.replaceChildren(...e.explain ? [button('Разобрать', 'cap quiet', safe(() => e.explain!(p, given)))] : [], button('Дальше', 'cap', safe(go)));
    }
    e.answer(p, given, ok, ms);
  };
  const again = () => { if (state === 'ask' && cur) ab.set(span(cur).from); };
  return {
    el: box, under,
    ask(p) {
      clearTimeout(timer); cur = p; state = 'ask'; ready = guard(); ab.set(span(p).from); ab.setTouch(true);
      const t = p.task ? nb(p.task.text) : expr(p.terms), line = el(`<div class="sum swap" style="--em:${emOf(t).toFixed(2)}">${t}</div>`); box.replaceChild(line, box.querySelector('.sum') ?? sum);
      note.className = 'note'; note.textContent = '';
      under.replaceChildren(button('Сначала', 'cap quiet', again), button('Готово', 'cap', check)); watch.start();
    },
    wake() {},
    key(ev) {
      if (isEnter(ev)) { if (!ev.repeat) { if (state === 'ask') check(); else if (state === 'wrong' && ready()) go(); } return true; }
      return state === 'ask' && (ev.key === 'Backspace' || ev.key === 'Delete' ? (again(), true) : beadKeys(ab, ev));
    },
    stop() { clearTimeout(timer); state = 'off'; watch.end(); },
  };
};

type Exercise = Exclude<LessonStage, 'show'>;

export const lessonScreen = (nav: Nav, r: Extract<Route, { id: 'lesson' }>): Screen => {
  const { store } = nav, { n } = r, l = lesson(n), two = n > PART1 ? text2(n) : null, size = lessonSize(n), read = l.kind === 'read', hint = n <= HINT;
  /** показ косточками; во второй части бывает ещё лесенкой и десятью косточками-процентами */
  const { steps, done: learned } = two && two.look !== 'beads' ? { steps: [], done: two.done } : lessonText(n);
  const rungs = two?.look === 'lad' ? two.samples.flatMap((x) => rungsOf(...x)) : [], tenths = two?.look === 'ten' ? two.samples.flatMap((x) => tenthsOf(...x)) : [], shown = steps.length + rungs.length + tenths.length;
  const split = !!two && two.look === 'beads' && isDiv(n), story = n > 56, many = story ? 'задач' : 'примеров', one = read ? 'число' : story ? 'задачу' : 'пример';
  const s = el(`<section class="screen full les" aria-label="Урок ${n}. ${l.title}">${topBar({ progress: 0, sheet: true })}</section>`), top = $(s, '.top'), sheet = $(top, '[data-sheet]');
  let view: View | null = null, slow = true;
  /** приёмы и числа, на которых сорвался зачёт */
  let faults: RuleId[] = [], missed: number[] = [], redo: Problem[] = [], fixed = false;

  /* ---------- Полоса и черновик ---------- */
  const order: [LessonStage, number][] = [['show', shown], ['image', size.image], ['hands', size.hands], ['fade', size.fade], ['test', size.test]], total = order.reduce((a, [, k]) => a + k, 0);
  /** что идёт за этим этапом; этапы без упражнений пропускаем */
  const after = (stage: LessonStage): Exercise => stage === 'fix' ? 'test' : order.slice(order.findIndex(([id]) => id === stage) + 1).find(([, k]) => k)![0] as Exercise;
  /** работа над ошибками занимает первую треть отрезка зачёта, повторный зачёт — остальное: полоса не бегает назад */
  const bar = (stage: LessonStage, part: number): void => {
    let from = 0; for (const [id, k] of order) { if (id === (stage === 'fix' ? 'test' : stage)) break; from += k; }
    const whole = order.find(([id]) => id === (stage === 'fix' ? 'test' : stage))![1], x = Math.min(1, part);
    setProgress(top, (from + whole * (stage === 'fix' ? x / 3 : stage === 'test' && fixed ? (1 + 2 * x) / 3 : x)) / total);
  };
  const save = (stage: LessonStage, step = 0, ok = 0, bad = 0, fade = 0): void => {
    // повторяем старый урок, а новый начат: его место важнее
    const { done, draft } = store.data; if (n <= done && draft && draft.n > done) return;
    store.saveDraft({ n, stage, step, ok, bad, fade });
  };

  const open = (v: View, stage: LessonStage | null = null): void => {
    view?.stop?.(); while (top.nextSibling) top.nextSibling.remove();
    view = v; s.dataset.lay = v.lay; s.classList.toggle('split', v.lay === 'quiz');
    // во время образов и зачёта подсмотреть нельзя
    sheet.style.visibility = stage === 'image' || stage === 'test' ? 'hidden' : '';
    s.append(...v.nodes); s.focus({ preventScroll: true }); v.start?.();
  };
  /** кнопки внизу экрана-перехода или итога; первая главная, её же нажимает Enter */
  const ends = (...list: [name: string, on: () => void][]): { el: HTMLElement; key(e: KeyboardEvent): boolean } => {
    const ready = guard(), box = el('<div class="ends"></div>'), first = list[0]![1];
    list.forEach(([name, on], i) => box.append(button(name, i ? 'txt' : 'cap', () => { if (ready()) on(); })));
    return { el: box, key(e) { if (!isEnter(e)) return false; if (!e.repeat && ready()) first(); return true; } };
  };
  const page = (title: string, text: string, foot: ReturnType<typeof ends>, more: Partial<View> = {}): View => ({ lay: 'text', nodes: [el(`<div class="mid say swap"><h2 class="eq">${title}</h2><p>${text}</p></div>`), foot.el], key: foot.key, ...more });

  /* ---------- Переход между этапами ---------- */
  const fixCount = (): number => Math.max(new Set(faults).size > 3 ? 8 : 6, redo.length), mine = split ? ['Делим косточками', 'Справа стоит число, которое делим. Ответ набирайте слева, его единицы — в столбике с крупной точкой. Справа убирайте то, что уже разделили.'] : ['Умножаем косточками', 'Соробан пустой. Наберите первое произведение и прибавляйте к нему следующие.'];
  const WORDS: Record<Exercise, [title: string, text: () => string]> = {
    image: ['Образы', () => 'Соробан покажется на секунду и исчезнет. Введите число, которое увидели.'],
    hands: read ? ['Наберите числа', () => 'На экране число. Наберите его косточками и нажмите «Готово».'] : two ? [mine[0]!, () => mine[1]!] : ['Считаем косточками', () => 'Первое число уже стоит на соробане. Остальное прибавьте или вычтите сами.'],
    fade: read ? ['Читаем быстрее', () => 'Снова числа. С каждым верным ответом соробан виден всё меньше времени.'] : two ? [story ? 'Решаем с подсказкой' : 'Считаем с подсказкой', () => `Под ${story ? 'задачей' : 'примером'} стоят строки решения, последнюю досчитайте сами. С каждым верным ответом они бледнеют, пока не исчезнут.`] : ['Считаем в уме', () => 'Представьте косточки на тех же местах и двигайте их в уме. С каждым верным ответом соробан бледнеет, пока не исчезнет.'],
    test: ['Зачёт', () => read ? '10 чисел: одни прочитать, другие набрать. Нужно 9 верных.' : two ? `10 ${many} без подсказок. Нужно 9 верных.` : '10 примеров без соробана и без формул. Нужно 9 верных.'],
    fix: ['Работа над ошибками', () => `${fixCount()} ${read ? 'чисел, среди них те, где вы ошиблись' : two ? `${many} с подсказкой: ${redo.length ? `те, где вы ошиблись${redo.length < 6 ? ', и похожие' : ''}` : 'на ту же тему'}` : 'примеров на то, что не получилось'}. Потом новый зачёт.`],
  };
  const build = (stage: Exercise, d?: LessonDraft): View => stage === 'image' ? blinkView(stage, d) : stage === 'hands' ? handsView(d) : stage === 'fade' ? (read ? blinkView(stage, d) : padView(stage, d)) : read ? examView(stage, d) : padView(stage, d);
  const intro = (stage: Exercise, d?: LessonDraft): void => {
    const life = new Life(), [title, text] = WORDS[stage]; let ready: View | null = null;
    save(stage, d?.step, d?.ok, d?.bad, d?.fade); bar(stage, 0);
    // примеры и соробан следующего этапа готовим, пока человек читает
    const make = (): View => ready ??= build(stage, d);
    const foot = ends([d && (d.step || d.fade) ? 'Продолжить' : 'Начать', () => { const v = make(); ready = null; open(v, stage); }]);
    open(page(title, text(), foot, { start() { void life.sleep(250).then(make); }, stop() { life.end(); ready?.stop?.(); } }));
  };

  /* ---------- 1. Показ ---------- */
  /** сколько столбиков справа отдано делимому */
  const slots = split ? slot2(n) : 0;
  const showView = (from: number): View => {
    if (!steps.length) return slideView(from);
    const life = new Life(), cols = showCols(n), ab = createAbacus({ cols, hint, labels: read, split: slots, onchange: (v) => moved(v) });
    // деление: под соробаном подписаны ответ и остаток
    const q = cols - 1 - slots, marks = split ? createMarks(q, slots) : null; if (marks) ab.el.append(marks.el);
    const mid = el(`<div class="mid${split ? ' low' : ''}"></div>`), acts = el('<div class="mini-acts"></div>'), say = el('<div class="say"><div class="now-step" aria-live="polite"></div></div>'), pair = el('<div class="pair"></div>'), now = $(say, '.now-step');
    const back = button('Назад', 'cap quiet', () => tap(-1)), next = button('Дальше', 'cap', () => tap(1));
    // когда крупно стоит формула, над ней мелко сам пример
    const about = (x: LessonStep): string => !two && x.add && x.eq !== expr([x.at, ...x.add]) ? `<p class="of">${expr([x.at, ...x.add])} = ${num(goalOf(x))}</p>` : '';
    const html = (eq: string, text: string, ok = false, rich = eq): string => `<p class="eq${ok ? ' ok' : ''}" style="--em:${wideOf(eq).toFixed(2)}">${rich}</p><p>${nb(text)}</p>`, task = (x: LessonStep): string => about(x) + html(x.eq, x.text, false, x.rich), good = (x: LessonStep): string => html(two ? 'Верно' : `${num(goalOf(x))}, верно`, x.done ?? '', true);
    // место под самый длинный текст урока занято заранее: между шагами соробан не сдвигается и не меняет размер
    for (const x of steps) for (const t of [task(x), ...(x.done ? [good(x)] : [])]) say.prepend(el(`<div class="sizer" aria-hidden="true">${t}</div>`));
    mid.append(ab.el); pair.append(back, next);
    /** turn меняется с каждым шагом и нажатием: прежний показ узнаёт по нему, что он больше не нужен */
    let at = Math.min(from, steps.length - 1), turn = 0, made = 0, resets = 0, jumped = -1e4;
    const solved = new Set(Array.from({ length: at }, (_, i) => i)), cur = (): LessonStep => steps[at]!;
    const text = (h: string) => now.replaceChildren(el(`<div class="swap">${h}</div>`));

    const play = async (wait: number) => {
      const my = ++turn, x = cur(), moves = movesOf(x, cols), put = x.put ? movesOf({ ...x, add: x.add!.slice(0, x.put) }, cols).length : 0, was = steps[at - 1]?.marks, how = { slow, hand: true };
      ab.stop(); ab.set(x.at); if (was) marks?.set(...was); await life.sleep(wait); if (my !== turn) return;
      // цифра ответа подписывается сразу, как встала на место, остаток — когда убрали вычтенное
      if (put) { if (!await ab.play(moves.slice(0, put), how) || my !== turn) return; marks?.set(x.marks![0], was![1]); }
      if (await ab.play(moves.slice(put), how) && my === turn && x.marks) marks?.set(...x.marks);
    };
    /** подсказка в задании: показали и вернули как было, дальше снова сам ученик */
    const help = async () => {
      const my = ++turn, x = cur(); ab.setTouch(false); ab.set(x.at); marks?.set('', '');
      await life.sleep(350); if (my !== turn || !await ab.play(movesOf(x, cols), { slow: true, hand: true })) return;
      live(); await life.sleep(900); if (my === turn) again();
    };
    const again = () => { turn++; made = 0; ab.set(cur().at); live(); ab.setTouch(true); tryActs(); };
    const tryActs = () => acts.replaceChildren(...ab.value === cur().at && !resets ? [] : [button('Сначала', '', () => { resets++; again(); })], ...resets > 1 || made > movesOf(cur(), cols).length + 4 ? [button('Показать', '', () => void help())] : []);
    const live = () => marks?.set(...splitUp(ab.value, slots));
    function moved(v: number): void {
      const x = cur(); if (x.do !== 'try') return; made++; live();
      if (v !== goalOf(x)) return tryActs();
      turn++; solved.add(at); ab.setTouch(false); acts.replaceChildren(); text(good(x)); next.disabled = false; void onward(x);
    }
    /** верно: дальше само, «Дальше» тем временем заполняется. Где есть что прочитать, ждём дольше */
    const onward = async (x: LessonStep) => {
      const my = turn, wait = 1100 + 55 * (x.done?.length ?? 0); if (!nav.calm()) { next.style.setProperty('--wait', `${wait}ms`); next.classList.add('auto'); }
      await life.sleep(wait); if (my === turn) { jumped = performance.now(); go(1); }
    };
    const draw = () => {
      const x = cur(); turn++; made = resets = 0; ab.stop(); text(task(x)); ab.setTouch(x.do === 'try');
      back.disabled = !at; next.disabled = x.do === 'try' && !solved.has(at); next.classList.remove('auto'); acts.replaceChildren();
      if (x.do === 'show') {
        const fast = button('Быстрее', '', () => { slow = !slow; fast.setAttribute('aria-pressed', String(!slow)); void play(150); }); fast.setAttribute('aria-pressed', String(!slow));
        acts.append(button('Показать ещё раз', '', () => void play(150)), fast); void play(450);
      } else { ab.set(x.at); if (x.do === 'try') live(); else if (x.marks) marks?.set(...x.marks); }
      save('show', at); bar('show', at / shown);
    };
    const go = (by: number) => { if (at + by < 0) return; if (at + by >= steps.length) return intro(after('show')); at += by; draw(); };
    /** палец мог опоздать к шагу, который только что сменился сам: такое нажатие не считаем */
    const tap = (by: number) => { if (performance.now() - jumped > 500) go(by); };
    return {
      lay: 'show', nodes: [mid, acts, say, pair], start: draw, stop() { turn++; life.end(); ab.stop(); ab.destroy(); },
      key(e) {
        if (cur().do === 'try' && (/Up|Down/.test(e.key) || ab.el.contains(document.activeElement)) && beadKeys(ab, e)) return true;
        return arrows(e, (by) => { if (by < 0 || !next.disabled) tap(by); });
      },
    };
  };

  /** показ без соробана: строки лесенки или проценты из десяти косточек */
  const slideView = (from: number): View => {
    const lad = rungs.length ? createLadder(() => nav.calm()) : null, ten = lad ? null : createTen(), mid = el(`<div class="mid${lad ? '' : ' whole'}"></div>`), say = el('<div class="say"><div class="now-step" aria-live="polite"></div></div>'), pair = el('<div class="pair"></div>'), now = $(say, '.now-step');
    const back = button('Назад', 'cap quiet', () => go(-1)), next = button('Дальше', 'cap', () => go(1));
    const html = (i: number): string => { if (lad) { const x = rungs[i]!; return `<p><span class="sr">${nb(x.lines.at(-1)!)}. </span>${nb(x.text)}</p>`; } const x = tenths[i]!; return `<p class="eq" style="--em:${emOf(x.eq).toFixed(2)}">${nb(x.eq)}</p><p>${nb(x.text)}</p>`; };
    for (let i = 0; i < shown; i++) say.prepend(el(`<div class="sizer" aria-hidden="true">${html(i)}</div>`));
    mid.append((lad ?? ten!).el); pair.append(back, next); let at = Math.min(from, shown - 1);
    const draw = () => {
      if (lad) lad.show(rungs[at]!.lines, rungs[at]!.rows); else ten!.show(tenths[at]!);
      now.replaceChildren(el(`<div class="swap">${html(at)}</div>`)); back.disabled = !at; save('show', at); bar('show', at / shown);
    };
    const go = (by: number) => { if (at + by < 0) return; if (at + by >= shown) return intro(after('show')); at += by; draw(); };
    return { lay: 'show', nodes: [mid, say, pair], start: draw, key: (e) => arrows(e, go) };
  };

  /* ---------- 2. Соробан мелькает: образы и, в уроках чтения, всё более короткий показ ---------- */
  const blinkView = (stage: 'image' | 'fade', d?: LessonDraft): View => {
    const life = new Life(), cols = l.digits[1], ab = createAbacus({ cols, hint }), need = size[stage], nums = readNumbers(n, need * 3);
    // четыре столбика за то же время не прочитать, поэтому длинные числа видны дольше
    const long = Math.max(1, 1 + (cols - 2) * 0.35), [first, last] = stage === 'image' ? [1200, 400] : n === 3 ? [1300, 500] : [1000, 300], time = (level: number): number => first! * long * (last! / first!) ** (Math.min(level, need - 1) / (need - 1));
    const mid = el('<div class="mid blank" aria-hidden="true"></div>'), cell = el('<div class="cell wait"></div>'); mid.append(ab.el);
    let step = d?.step ?? 0, ok = d?.ok ?? 0, bad = d?.bad ?? 0, level = d?.fade ?? 0, turn = 0, k = 0, x = 0, seen = false, live = false;
    const over = (): boolean => (stage === 'image' ? step : level) >= need;

    const reveal = () => { turn++; live = false; mid.classList.add('blank'); seen = true; cell.classList.remove('wait'); quiz.ask(problem([x])); };
    const flash = async (wait: number) => {
      const my = ++turn, ms = time(level); seen = false; live = true; mid.classList.add('blank'); cell.classList.add('wait'); ab.set(x, true); await life.sleep(wait); if (my !== turn) return;
      // появляемся и исчезаем строго в кадрах, без переходов
      let t0 = -1; await life.frames(Infinity, (t) => { if (my !== turn) return true; if (t0 < 0) { t0 = t; mid.classList.remove('blank'); return false; } if (t - t0 < ms - 8) return false; return true; });
      if (my === turn) reveal();
    };
    const next = () => { if (over()) return intro(after(stage)); x = nums[k++ % nums.length]!; void flash(step ? 350 : 500); };
    const quiz = createQuiz({
      answer(_p, _given, good) {
        step++; if (good) { ok++; level++; } else { bad++; level = Math.max(0, level - 1); }
        save(stage, step, ok, bad, level); bar(stage, (stage === 'image' ? step : level) / need);
      }, next, miss() { mid.classList.remove('blank'); },
      // назвали верно, пока соробан ещё виден, — показ окончен
    }, { blind: true, voice: { nav, quick: true, ahead: { digits: () => String(x).length, open(n, end) { if (live && n !== 'again' && (end || n === x)) reveal(); return seen; } } } });
    cell.append(quiz.el);
    // ушли из Safari посреди показа: число показываем заново
    const see = () => { if (seen || !k) return; if (document.hidden) { turn++; mid.classList.add('blank'); } else void flash(600); };
    const begin = async () => {
      // панель стоит с самого начала, чтобы ничего не выезжало; до первого показа она глухая
      quiz.ask(problem([0]));
      if (!nav.calm()) { const lamps = el('<div class="lamps"><i></i><i></i><i></i></div>'); cell.append(lamps); await life.sleep(350); for (const i of lamps.children) { i.classList.add('off'); await life.sleep(330); } lamps.remove(); }
      next();
    };
    return {
      // рядом с узким соробаном осталось бы пустое место, поэтому он стоит посередине, как в «Образах». На низком экране так он стал бы вдвое мельче
      lay: cols > 2 || innerHeight > 620 ? 'stack' : 'side', nodes: [mid, cell, quiz.under], start() { s.style.setProperty('--cols', String(cols)); bar(stage, (stage === 'image' ? step : level) / need); document.addEventListener('visibilitychange', see); void begin(); },
      stop() { turn++; life.end(); quiz.stop(); ab.stop(); ab.destroy(); document.removeEventListener('visibilitychange', see); }, key: (e) => seen && quiz.key(e),
    };
  };

  /* ---------- 3. Косточки двигает ученик ---------- */
  /** числа для набора: ноль набирать нечего */
  const toBuild = (count: number): number[] => readNumbers(n, count * 2 + 4).filter(Boolean).filter((x, i, a) => x !== a[i - 1]).slice(0, count);
  const handsView = (d?: LessonDraft): View => {
    const need = size.hands, half = Math.ceil(need / 2), short = (p: Problem) => String(p.answer).length, spec = two ? null : lessonSpec(n);
    // первая половина — самые короткие цепочки: сначала освоить сам приём
    const set = !spec ? makeTasks(n, need, Math.random, fits).sort((a, b) => short(a) - short(b)) : read ? toBuild(need).map((x) => problem([x])) : [...makeSet({ ...spec, terms: [spec.terms[0], spec.terms[0]] }, half), ...makeSet(spec, need - half)];
    const b = split ? Math.max(...set.map((p) => slotOf(p.task!.calc![0]))) : 0, cols = Math.max(...set.map((p) => two ? String(Math.max(...Object.values(beadsOf(p, b)))).length : colsFor(p.terms)));
    const live = () => marks?.set(...splitUp(ab.value, b)), ab = createAbacus({ cols, touch: true, hint, split: b, onchange: live }), marks = split ? createMarks(cols - 1 - b, b) : null, mid = el(`<div class="mid${split ? ' low' : ''}"></div>`); mid.append(ab.el); if (marks) ab.el.append(marks.el);
    let step = d?.step ?? 0, ok = d?.ok ?? 0, bad = d?.bad ?? 0, last: Answer | null = null;
    const next = () => { if (step >= need) return intro(after('hands')); task.ask(set[step]!); live(); };
    const task = createBuild(ab, {
      answer(p, given, good, ms) { last = { problem: p, given, ok: good, ms }; step++; if (good) ok++; else bad++; if (!read) store.noteAnswer(last); save('hands', step, ok, bad); bar('hands', step / need); },
      next, ...(read ? {} : { explain: () => nav.over({ id: 'explain', answer: last! }, next) }),
    }, b);
    task.under.addEventListener('click', live);
    return { lay: 'hands', nodes: [task.el, mid, task.under], start() { bar('hands', step / need); next(); }, stop() { task.stop(); ab.stop(); ab.destroy(); }, key(e) { const used = task.key(e); live(); return used; } };
  };

  /* ---------- 4–5. Примеры с панелью: бледнеющий соробан, зачёт, работа над ошибками ---------- */
  /** ошибки из статистики, если работу над ошибками закрыли и вернулись к ней позже */
  const recent = (): RuleId[] => rulesAfter(n).filter((x) => !x.startsWith('direct') && store.data.rules[x]?.last.slice(-10).includes(0));
  const padView = (stage: 'fade' | 'test' | 'fix', d?: LessonDraft): View => {
    const exam = stage === 'test', life = new Life(), need = stage === 'fix' ? fixCount() : size[stage], must = stage === 'fix' && !two ? (faults.length ? faults : recent()) : [], spec = two ? null : { ...lessonSpec(n), ...(must.length && { must }) };
    const asked: Problem[] = [], answers: Answer[] = [], make = (): Problem => spec ? makeProblem(spec, Math.random, asked) : makeTask(n, Math.random, asked), stock = spec ? makeSet(spec, need + 1) : [...stage === 'fix' ? redo : [], ...makeTasks(n, need + 1)].slice(0, need + 1);
    const cols = spec ? Math.max(...stock.map((p) => colsFor(p.terms))) : 0, ab = exam || two ? null : createAbacus({ cols });
    let step = exam ? 0 : d?.step ?? 0, ok = d?.ok ?? 0, bad = d?.bad ?? 0, level = d?.fade ?? 0, finished = false;
    /** бледнеет соробан, а во второй части — строки подсказки */
    const pale = () => { const x = stage === 'fade' ? Math.max(0, 1 - level / need) : 1; ab?.fade(x); quiz.el.style.setProperty('--tip', String(x)); }, part = (): number => (stage === 'fade' ? level : step) / need;

    const next = () => {
      if (part() >= 1) { finished = true; return exam ? finish(answers) : intro('test'); }
      const p = stock.shift() ?? make(); asked.push(p); quiz.ask(p);
      if (!stock.length) void life.sleep(250).then(() => { if (!stock.length) stock.push(make()); });
    };
    const quiz = createQuiz({
      answer(p, given, good, ms) {
        answers.push({ problem: p, given, ok: good, ms }); step++; if (good) { ok++; level++; } else { bad++; level = Math.max(0, level - 1); }
        pale(); bar(stage, part()); if (!exam) { store.noteAnswer(answers.at(-1)!); save(stage, step, ok, bad, stage === 'fade' ? level : 0); }
      },
      next, ...(exam ? {} : { explain: () => nav.over({ id: 'explain', answer: answers.at(-1)! }, next) }),
    }, { hint: !!two && !exam, voice: { nav } });
    const mid = el('<div class="mid"></div>'), cell = el('<div class="cell"></div>'); mid.append(ab ? ab.el : quiz.el); if (ab) cell.append(quiz.el); pale();
    return {
      lay: !ab ? 'quiz' : l.digits[1] > 2 || cols > 3 ? 'stack' : 'side', nodes: ab ? [mid, cell, quiz.under] : [mid, quiz.under], start() { s.style.setProperty('--cols', String(cols)); bar(stage, part()); next(); }, key: (e) => quiz.key(e),
      stop() {
        life.end(); quiz.stop(); ab?.stop(); ab?.destroy();
        // зачёт бросили: он не засчитан, но ответы в статистику попадают
        if (exam && !finished) for (const a of answers) store.noteAnswer(a);
      },
    };
  };

  /** Зачёт и работа над ошибками в уроках чтения: одни числа прочитать, другие набрать */
  const examView = (stage: 'test' | 'fix', d?: LessonDraft): View => {
    const exam = stage === 'test', need = exam ? size.test : fixCount(), again = exam ? [] : missed, half = need / 2;
    const reads = [...again, ...readNumbers(n, half)].slice(0, half), builds = [...again.filter(Boolean), ...toBuild(half)].slice(0, half), swap = Math.random() < 0.5;
    // вперемешку, но не больше двух одинаковых заданий подряд
    const items = [0, 1, 1, 0, 1, 0, 0, 1, 1, 0].slice(0, need).map((kind, i, a) => ({ kind: swap ? 1 - kind : kind, k: a.slice(0, i).filter((y) => y === kind).length })).map(({ kind, k }) => ({ kind, x: (kind ? builds : reads)[k] ?? reads[0]! }));
    const cols = n < 3 ? 1 : 2, ab = createAbacus({ cols }), mid = el('<div class="mid"></div>'), cell = el('<div class="cell"><p class="cue"></p></div>'), foot = el('<div class="foot-cell"></div>'), cue = $(cell, '.cue'), answers: Answer[] = [];
    mid.append(ab.el); let step = exam ? 0 : d?.step ?? 0, ok = d?.ok ?? 0, bad = d?.bad ?? 0;
    const events: QuizEvents = {
      answer(p, given, good, ms) { answers.push({ problem: p, given, ok: good, ms }); step++; if (good) ok++; else bad++; bar(stage, step / need); if (!exam) save(stage, step, ok, bad); },
      next: () => next(),
    };
    const quiz = createQuiz(events, { blind: true, voice: { nav, quick: true } }), task = createBuild(ab, events); let now: Quiz = quiz;
    const next = () => {
      if (step >= need) return exam ? finish(answers) : intro('test');
      const { kind, x } = items[step]!; now = kind ? task : quiz; cue.textContent = kind ? 'Наберите' : 'Прочитайте';
      if (now.el.parentNode !== cell) { cell.replaceChildren(cue, now.el); foot.replaceChildren(now.under); }
      if (!kind) { ab.setTouch(false); ab.set(x); } now.ask(problem([x]));
    };
    return { lay: 'side', nodes: [mid, cell, foot], start() { s.style.setProperty('--cols', String(cols)); bar(stage, step / need); next(); }, stop() { quiz.stop(); task.stop(); ab.stop(); ab.destroy(); }, key: (e) => now.key(e) };
  };

  /* ---------- Итог зачёта ---------- */
  let fresh = false;
  const finish = (answers: Answer[]): void => {
    const report = store.finish({ mode: 'lesson', amount: 10, signs: l.signs === '+' ? '+' : '±', answers, lesson: n }), wrong = answers.filter((a) => !a.ok);
    if (report.ok / report.all >= PASS) {
      // замок открываем здесь, если урок сдан впервые; перед экраном нового уровня — уже там
      fresh = n === store.data.done + 1 && !nav.calm(); const kyu = store.passLesson(n); bar('test', 1); return open(endView(report, wrong, true, kyu));
    }
    const rules = [...new Set(wrong.flatMap((a) => a.problem.rules))], hard = rules.filter((x) => !x.startsWith('direct'));
    faults = hard.length ? hard : rules; missed = [...new Set(wrong.map((a) => a.problem.answer))]; if (two) redo = wrong.map((a) => a.problem); fixed = true;
    save('fix'); bar('fix', 0); open(endView(report, wrong, false));
  };
  const endView = (report: SessionReport, wrong: Answer[], passed: boolean, kyu: number | null = null): View => {
    const box = el('<div class="res scrolls cascade"></div>'); let i = 0;
    const line = (html: string, cls = ''): HTMLElement => { const x = el(`<div class="${cls}" style="--i:${i++}">${html}</div>`); box.append(x); return x; };
    line(`<h1 class="huge">${report.ok} <small>из ${report.all}</small></h1>`);
    line(`<span class="mid2">${passed ? `Урок ${n} сдан` : 'Зачёт пока не сдан'}</span>`);
    line(passed ? `<span>${learned}</span>` : '<span>Нужно 9 верных. Сначала повторим то, что не получилось, потом ещё один зачёт.</span>');
    if (wrong.length && !read) {
      const list = el('<div class="group plain scrolls"></div>'); line('', 'list').append(list);
      for (const a of wrong) { const b = button(wrongRow(a), 'row', () => nav.over({ id: 'explain', answer: a })); list.append(b); }
    }
    if (passed) line(`<span class="dim">${secWords(report.avgMs)} на ${one}</span>`);
    const foot = kyu !== null ? ends(['Дальше', () => nav.open({ id: 'kyu', kyu })]) : passed ? ends(['Готово', () => nav.close()])
      : ends(['Повторить ошибки', () => open(build('fix'), 'fix')], ['Позже', () => nav.close()]);
    if (!passed || kyu !== null || n >= LESSONS.length) return { lay: 'end', nodes: [box, foot.el], key: foot.key };
    const ready = guard(), next = nextCard(n + 1, fresh, () => { if (ready()) nav.open({ id: 'lesson', n: n + 1 }); }); foot.el.prepend(next);
    return { lay: 'end', nodes: [box, foot.el], key: foot.key, start() { if (fresh) { unlock(next.firstElementChild as HTMLElement, { wait: 700 }); seen.lock = n + 1; } } };
  };

  /* ---------- С чего начать ---------- */
  const begin = (): void => {
    const { done, draft } = store.data, d = draft?.n === n ? draft : null;
    if (d?.stage === 'show') return open(showView(d.step));
    if (d) {
      // закрыли сразу после последнего ответа этапа: он уже пройден
      const full = d.stage === 'test' ? false : (d.stage === 'fade' ? d.fade : d.step) >= (d.stage === 'fix' ? fixCount() : size[d.stage]);
      if (d.stage === 'fix') fixed = true;
      return full ? intro(after(d.stage)) : intro(d.stage, d.stage === 'test' ? undefined : d);
    }
    if (n > done) return open(showView(0));
    const foot = ends(['Повторить показ', () => open(showView(0))], ['Сразу к зачёту', () => intro('test')]);
    open(page(l.title, `Урок ${n} уже сдан. Его можно пройти ещё раз, прогресс не изменится.`, foot));
  };
  return { el: s, start: begin, stop() { view?.stop?.(); view = null; }, key: (e) => view?.key?.(e) ?? false };
};
