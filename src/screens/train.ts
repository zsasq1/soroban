/* Вкладка «Тренировка», экран перед стартом и свободный соробан */
import type { Amount, FlashLevel, Nav, Ops, Route, Screen, SignChoice, Tongue } from '../types.ts';
import { createAbacus } from '../abacus.ts';
import { flashNow, tableCount, tableLevel } from '../adaptive.ts';
import { digitsAfter } from '../generator.ts';
import { PAIRS, pairOf, storyTopics, topicsOf } from '../tasks.ts';
import { canHear, packLeft, pullPack, pulling } from '../ear.ts';
import { $, MINUS, cap, el, icon, num, plural, sec, topBar } from '../ui.ts';
import { lookLevel, lookWords } from './look.ts';
import { bolt, held, seen, unlock } from '../unlock.ts';

type Forms = readonly [one: string, few: string, many: string];
/** «1 секунда», «на 1 секунду», «с 1 секунды», «по 1 секунде» */
export const SEC = { is: ['секунда', 'секунды', 'секунд'], by: ['секунду', 'секунды', 'секунд'], from: ['секунды', 'секунд', 'секунд'], per: ['секунде', 'секунды', 'секунд'] } as const;
/** «1,8 секунды», «2 секунды», «0,25 секунды» */
export const secWords = (ms: number, forms: Forms = SEC.is): string => { const s = tempo(ms); return `${s}\u00A0${s.includes(',') ? 'секунды' : plural(+s, ...forms)}`; };
/** sec() округляет до десятых, а у быстрых вспышек бывает 0,25 и 0,35 */
export const tempo = (ms: number): string => ms < 1000 && ms % 100 ? (ms / 1000).toFixed(2).replace('.', ',') : sec(ms);
const LONG = ['', '', 'двузначн', 'трёхзначн', 'четырёхзначн'];
/** «5 чисел», «5 двузначных» */
export const countWords = (n: number, digits = 1): string => `${n}\u00A0${digits > 1 ? LONG[digits] + plural(n, 'ое', 'ых', 'ых') : plural(n, 'число', 'числа', 'чисел')}`;
/** «5 чисел, по 1,8 секунды» */
export const levelWords = (l: FlashLevel): string => `${countWords(l.count, l.digits)}, по\u00A0${secWords(l.ms, SEC.per)}`;

/** вычитание проходят в уроке 5: до него примеры только на сложение, что бы ни было выбрано */
const MINUS_LESSON = 5;
export const signsFor = (done: number, signs: SignChoice): SignChoice => done < MINUS_LESSON ? '+' : signs;
/** Сколько чисел складывается из одних плюсов: до «друзей 10» (урок 12) сумма упирается в 9, до переноса дальше (урок 25) — в 99. Дальше растёт только скорость */
export const flashTop = (done: number, signs: SignChoice): number => signs === '±' || done >= 25 ? Infinity : done < 12 ? 5 : 30;
export const flashLevel = (nav: Nav, signs: SignChoice): FlashLevel => {
  const { flash, done } = nav.store.data, l = flashNow(flash, signs, done);
  return { ...l, count: Math.min(l.count, flashTop(done, signs)) };
};
/** уровень, с которого начнутся вспышки прямо сейчас */
export const flashNext = (nav: Nav): FlashLevel => { const { done, settings } = nav.store.data; return flashLevel(nav, signsFor(done, settings.setup.signs)); };

/** Проценты открывает урок 52, остальные действия есть всегда: без уроков умножение и деление берут числа из таблицы */
const PERCENT = 52;
const KNOWN: readonly [op: string, sign: string, name: string][] = [['+', '+', 'сложение'], ['-', MINUS, 'вычитание'], ['*', '×', 'умножение'], ['/', '÷', 'деление'], ['%', '%', 'проценты и дроби']];
export const opsFor = (done: number, ops: Ops): Ops => [...ops].filter((o) => o === '-' ? done >= MINUS_LESSON : o !== '%' || done >= PERCENT).join('') || '+';
export const opsAfter = (done: number): Ops => opsFor(done, '+-*/%');
/** «+ и −», «+, × и ÷» */
export const opsWords = (ops: Ops): string => KNOWN.filter(([o]) => ops.includes(o)).map(([, sign]) => sign).join(', ').replace(/, (\S)$/, ' и\u00A0$1');

/** под этим числом вопросов записан подход по всей таблице, подход по пробелам — под 10 */
export const WHOLE = 50;
/** карта таблицы 8 × 8 */
export const TABLE = [2, 3, 4, 5, 6, 7, 8, 9] as const;
export const pairsWords = (n: number): string => `${n}\u00A0${plural(n, 'пара', 'пары', 'пар')} из\u00A0${PAIRS.length}`;

export const trainTab = (nav: Nav): Screen => {
  const { done, settings, table } = nav.store.data, { known, asked } = tableCount(table);
  const peek = `<span class="peek" aria-hidden="true">${TABLE.flatMap((a) => TABLE.map((b) => `<i class="k${tableLevel(table[pairOf(a, b)])}"></i>`)).join('')}</span>`, far = !storyTopics(done).length, opens = !far && !seen.tasks && !nav.calm();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const rows: [string, string, Route, (string | false)?][] = [
    ['Вспышки', levelWords(flashNext(nav)), { id: 'setup', mode: 'flash' }],
    ['Примеры', `${opsWords(opsFor(done, settings.setup.ops))}, без спешки`, { id: 'setup', mode: 'examples' }],
    ['Образы', cap(lookWords(lookLevel(nav))), { id: 'setup', mode: 'look' }],
    ['Таблица', asked ? `Умножение, ${pairsWords(known)}` : 'Умножение от 2 до\u00A09', { id: 'table' }, peek],
    ['Задачи', far ? `Откроются после урока ${STORY_LESSON}` : ['', 'Магазин и сдача', 'Магазин и скидки'][storyTopics(done).length] ?? 'Магазин, скидки, дорога', { id: 'tasks' }, far ? icon.lock : opens && bolt()],
    ['Соробан', 'Свободная практика', { id: 'free' }],
  ];
  const s = el('<section class="screen tab five scrolls"><h1>Тренировка</h1><div class="cascade"></div></section>');
  rows.forEach(([name, about, route, more], i) => {
    const shut = more === icon.lock, b = el(`<button class="big" style="--i:${i}"${shut ? ' aria-disabled="true"' : ''}><span class="grow"><strong>${name}</strong><small>${about}</small></span>${more || ''}${shut || (opens && route.id === 'tasks') ? '' : icon.chev}</button>`);
    if (opens && route.id === 'tasks') b.classList.add('closed');
    b.addEventListener('click', () => { if (!shut) nav.open(route, b); else if (!nav.calm()) held(b); }); $(s, '.cascade').append(b);
  });
  return {
    el: s,
    // ждём, пока строки встанут: волну меряем по готовому месту
    start() { const b = s.querySelector<HTMLElement>('.closed'); if (b) timer = setTimeout(() => { unlock(b, { wait: 0 }); seen.tasks = true; }, 520); },
    stop() { clearTimeout(timer); },
  };
};

/** какие числа в примерах на сложение и вычитание */
const SIZE = ['однозначные', 'до двузначных', 'до трёхзначных', 'до четырёхзначных'];
const AMOUNTS: [Amount, string][] = [[10, '10'], [20, '20'], [50, '50'], ['time', 'Время']];
/** задачи на сдачу — после двузначных с переходом */
const STORY_LESSON = 24;
const SIGNS: [SignChoice, string][] = [['+', 'Только +'], ['±', `+ и ${MINUS}`]];

/** ряд вариантов: один выбран, светлая плашка едет от прежнего выбора к новому */
const choices = (nav: Nav) => <T,>(box: HTMLElement, list: [T, string][], now: T, pick: (v: T) => void): void => list.forEach(([v, name]) => {
  const b = el(`<button type="button" aria-pressed="${v === now}">${name}</button>`);
  b.addEventListener('click', () => {
    const was = box.querySelector<HTMLElement>('[aria-pressed=true]'); for (const x of box.children) x.setAttribute('aria-pressed', String(x === b));
    if (was && was !== b && !nav.calm()) b.animate([{ transform: `translateX(${was.offsetLeft - b.offsetLeft}px)` }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.32,.72,0,1)', pseudoElement: '::before' });
    pick(v);
  });
  box.append(b);
});

const TONGUES: [Tongue, string][] = [['ru', 'Русский'], ['uz', 'Русский и\u00A0узбекский']];

/** Образы: сколько чисел, голос и его язык. Нейросеть скачивается здесь, один раз и только по просьбе */
const lookSetup = (nav: Nav): Screen => {
  const { store } = nav, setup = { ...store.data.settings.setup }; let gone = false, off = (): void => {};
  const s = el(`<section class="screen full narrow tight">${topBar()}<h1>Образы</h1><h3 style="margin-top:0">Сколько чисел</h3><div class="opts" role="group" aria-label="Сколько чисел"></div>
    <h3>Ответ</h3><div class="reply"><div class="group plain"><div class="voice"></div></div><div class="opts langs" role="group" aria-label="Язык ответа" hidden></div></div><p class="dim note"></p><button class="cap foot">Начать</button></section>`);
  const box = $(s, '.voice'), langs = $(s, '.langs'), save = () => store.setSettings({ setup: { ...setup } });
  $(s, '.note').textContent = `Соробан появится на мгновение, запомните его как картинку. Сейчас ${lookWords(lookLevel(nav))}, дальше сложность подстроится сама.`;
  choices(nav)($(s, '.opts'), AMOUNTS, setup.amount, (v) => { setup.amount = v; save(); });

  const row = (title: string, about: string, end: string, tag = 'div', more = ''): HTMLElement => { const b = el(`<${tag} class="row"${tag === 'button' ? ' type="button"' : ''}${more}><span class="grow">${title}<small>${about}</small></span>${end}</${tag}>`); box.replaceChildren(b); return b; };
  const toggle = () => {
    const b = row('Голосом и цифрами', setup.tongue === 'uz' ? 'По\u2011русски или по\u2011узбекски' : 'Назовите число вслух или наберите', '<span class="sw"></span>', 'button', ` role="switch" aria-checked="${setup.voice}"`);
    b.addEventListener('click', () => { setup.voice = !setup.voice; b.setAttribute('aria-checked', String(setup.voice)); save(); });
  };
  /** выбранный язык; в настройки попадает, только когда его нейросеть в телефоне: до этого работает прежний */
  let tongue = pulling()?.tongue ?? setup.tongue, mb = 0;
  const offer = (say = `${mb}\u00A0МБ, один раз. Голос никуда не\u00A0отправляется`) => { row('Отвечать голосом', say, '<span class="get">Скачать</span>', 'button').addEventListener('click', () => void load()); };
  const load = async () => {
    const p = pullPack(tongue), b = row('Скачиваем нейросеть', `0 из ${mb}\u00A0МБ`, '<span class="bar" aria-hidden="true"><i></i></span>'), say = $(b, 'small'), fill = $(b, 'i');
    langs.inert = true; const draw = (part: number) => { fill.style.transform = `scaleX(${part})`; say.textContent = `${Math.round(part * mb)} из ${mb}\u00A0МБ`; }; off = p.watch(draw); draw(p.part);
    // с экрана могли уйти: голос всё равно включится, его просили
    try { await p.done; store.setSettings({ setup: { ...store.data.settings.setup, voice: true, tongue } }); if (gone) return; setup.voice = true; setup.tongue = tongue; toggle(); }
    catch { if (gone) return; offer('Не скачалось. Проверьте интернет и\u00A0место в\u00A0телефоне, потом попробуйте ещё раз'); }
    langs.inert = false;
  };
  const show = async () => {
    const t = tongue, left = await packLeft(t); if (t !== tongue || gone) return;
    // загрузку могли начать раньше, на другом экране
    if ((mb = left)) { if (pulling()) void load(); else offer(); } else { if (setup.tongue !== t) { setup.tongue = t; save(); } toggle(); }
  };
  if (!canHear()) row('Цифрами', 'Микрофон здесь недоступен', '');
  else { langs.hidden = false; choices(nav)(langs, TONGUES, tongue, (t) => { tongue = t; void show(); }); void show(); }

  const go = () => nav.open({ id: 'look', amount: setup.amount });
  $(s, '.cap').addEventListener('click', go);
  return { el: s, stop() { gone = true; off(); }, key(e) { if (e.key !== 'Enter' || e.target instanceof HTMLButtonElement) return false; go(); return true; } };
};

export const setupScreen = (nav: Nav, r: Extract<Route, { id: 'setup' }>): Screen => {
  if (r.mode === 'look') return lookSetup(nav);
  const flash = r.mode === 'flash', { store } = nav, { done } = store.data, setup = { ...store.data.settings.setup };
  const s = el(`<section class="screen full narrow">${topBar()}<h1>${flash ? 'Вспышки' : 'Примеры'}</h1>
    <h3 style="margin-top:0">${flash ? 'Сколько серий' : 'Сколько примеров'}</h3><div class="opts" role="group" aria-label="${flash ? 'Сколько серий' : 'Сколько примеров'}"></div>
    <h3>${flash ? 'Знаки' : 'Действия, можно несколько'}</h3><div class="opts${flash ? '' : ' many'}" role="group" aria-label="${flash ? 'Знаки' : 'Действия'}"></div>
    <p class="dim note" aria-live="polite"></p><button class="cap foot">Начать</button></section>`);
  const [amounts, signs] = s.querySelectorAll<HTMLElement>('.opts'), note = $(s, '.note');

  const draw = () => {
    const say: string[] = [];
    if (setup.amount === 'time') say.push(`Три минуты. ${flash ? 'Последнюю серию' : 'Последний пример'} можно спокойно закончить.`);
    if (flash) say.push(`Числа появятся по одному. Считайте их в уме, в конце назовите или наберите ответ. Начнём с ${secWords(flashLevel(nav, signsFor(done, setup.signs)).ms, SEC.from)} на число, дальше скорость и длина подстроятся сами.`);
    else {
      const ops = opsFor(done, setup.ops), plain = /[+-]/.test(ops), fresh = (['*', '/'] as const).filter((o) => ops.includes(o) && !topicsOf(o, done).length), names = { '*': 'умножение', '/': 'деление' };
      if (plain || fresh.length < ops.length) say.push(done < 4 ? 'Начнём с самых простых примеров.' : plain ? `${ops.length > 1 ? 'В сложении и вычитании числа' : 'Числа'} ${SIZE[digitsAfter(done) - 1]}. Чаще будут попадаться ваши слабые места.` : 'Числа подберём из пройденных уроков и слабых мест.');
      if (fresh.length) { const t = fresh.map((o) => names[o]).join(' и '); say.push(`${t[0]!.toUpperCase()}${t.slice(1)} пока в пределах таблицы, числа вырастут после ${fresh.length > 1 ? 'уроков 31 и\u00A035' : `урока\u00A0${fresh[0] === '*' ? 31 : 35}`}.`); }
    }
    if (flash ? setup.signs !== signsFor(done, setup.signs) : setup.ops.includes('-') && done < MINUS_LESSON) say.push(`Вычитание вы пройдёте в уроке\u00A0${MINUS_LESSON}, до него примеры будут только на сложение.`);
    note.textContent = say.join(' ');
  };
  const group = choices(nav);
  const save = () => { store.setSettings({ setup: { ...setup } }); draw(); };
  group(amounts!, AMOUNTS, setup.amount, (v) => { setup.amount = v; save(); });
  if (flash) group(signs!, SIGNS, setup.signs, (v) => { setup.signs = v; save(); });
  else for (const [o, sign, name] of KNOWN) if (o !== '%' || done >= PERCENT) {
    const b = el(`<button type="button" aria-label="${name}" aria-pressed="${setup.ops.includes(o)}">${sign}</button>`);
    b.addEventListener('click', () => {
      // хотя бы одно действие остаётся выбранным
      const ops = KNOWN.map(([x]) => x).filter((x) => x === o ? !setup.ops.includes(o) : setup.ops.includes(x)).join(''); if (!ops) return;
      setup.ops = ops; b.setAttribute('aria-pressed', String(ops.includes(o))); store.setSettings({ setup: { ...setup } }); draw();
    });
    signs!.append(b);
  }
  draw();
  const go = () => nav.open(flash ? { id: 'flash', amount: setup.amount, signs: signsFor(done, setup.signs) } : { id: 'examples', amount: setup.amount, ops: opsFor(done, setup.ops) });
  $(s, '.cap').addEventListener('click', go);
  return { el: s, key(e) { if (e.key !== 'Enter' || e.target instanceof HTMLButtonElement) return false; go(); return true; } };
};

export const freeScreen = (_nav: Nav): Screen => {
  const s = el(`<section class="screen full free">${topBar()}<div class="sum" role="status">0</div><div class="mid"></div><button class="cap quiet">Сбросить</button></section>`), out = $(s, '.sum');
  const show = (v: number) => { out.textContent = num(v); };
  const ab = createAbacus({ cols: matchMedia('(min-width:900px)').matches ? 7 : 5, touch: true, onchange: show });
  const reset = () => { void ab.clear(); show(0); };
  $(s, '.mid').append(ab.el); $(s, '.cap').addEventListener('click', reset);
  return { el: s, stop() { ab.stop(); ab.destroy(); }, key(e) { if (e.key !== 'Backspace' && e.key !== 'Delete') return false; reset(); return true; } };
};
