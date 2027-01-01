/* Вкладка «Тренировка», экран перед стартом и свободный соробан */
import type { Amount, FlashLevel, Nav, Route, Screen, SignChoice } from '../types.ts';
import { createAbacus } from '../abacus.ts';
import { firstFlash } from '../adaptive.ts';
import { digitsAfter } from '../generator.ts';
import { $, MINUS, el, icon, num, plural, sec, topBar } from '../ui.ts';

type Forms = readonly [one: string, few: string, many: string];
/** «1 секунда», «на 1 секунду», «с 1 секунды», «по 1 секунде» */
export const SEC = { is: ['секунда', 'секунды', 'секунд'], by: ['секунду', 'секунды', 'секунд'], from: ['секунды', 'секунд', 'секунд'], per: ['секунде', 'секунды', 'секунд'] } as const;
/** «1,8 секунды», «2 секунды», «0,25 секунды» */
export const secWords = (ms: number, forms: Forms = SEC.is): string => { const s = tempo(ms); return `${s}\u00A0${s.includes(',') ? 'секунды' : plural(+s, ...forms)}`; };
/** sec() округляет до десятых, а у быстрых вспышек бывает 0,25 и 0,35 */
export const tempo = (ms: number): string => ms < 1000 && ms % 100 ? (ms / 1000).toFixed(2).replace('.', ',') : sec(ms);
export const countWords = (n: number): string => `${n}\u00A0${plural(n, 'число', 'числа', 'чисел')}`;
/** «5 чисел, по 1,8 секунды» */
export const levelWords = (l: FlashLevel): string => `${countWords(l.count)}, по\u00A0${secWords(l.ms, SEC.per)}`;

/** вычитание проходят в уроке 5: до него примеры только на сложение, что бы ни было выбрано */
const MINUS_LESSON = 5;
export const signsFor = (done: number, signs: SignChoice): SignChoice => done < MINUS_LESSON ? '+' : signs;
/** Сколько чисел складывается из одних плюсов: до «друзей 10» (урок 12) сумма упирается в 9, до переноса дальше (урок 25) — в 99. Дальше растёт только скорость */
export const flashTop = (done: number, signs: SignChoice): number => signs === '±' || done >= 25 ? Infinity : done < 12 ? 5 : 30;
export const flashLevel = (nav: Nav, signs: SignChoice): FlashLevel => {
  const { flash, done } = nav.store.data, l = flash[signs] ?? firstFlash(done);
  return { ...l, count: Math.min(l.count, flashTop(done, signs)) };
};

export const trainTab = (nav: Nav): Screen => {
  const { done, settings } = nav.store.data, size = ['Однозначные', 'До двузначных', 'До трёхзначных', 'До четырёхзначных'][digitsAfter(done) - 1]!;
  const rows: [string, string, Route][] = [
    ['Вспышки', levelWords(flashLevel(nav, signsFor(done, settings.setup.signs))), { id: 'setup', mode: 'flash' }],
    ['Примеры', `${size}, без спешки`, { id: 'setup', mode: 'examples' }],
    ['Соробан', 'Свободная практика', { id: 'free' }],
  ];
  const s = el('<section class="screen tab"><h1>Тренировка</h1><div class="cascade"></div></section>');
  rows.forEach(([name, about, route], i) => {
    const b = el(`<button class="big" style="--i:${i}"><span class="grow"><strong>${name}</strong><small>${about}</small></span>${icon.chev}</button>`);
    b.addEventListener('click', () => nav.open(route, b)); $(s, '.cascade').append(b);
  });
  return { el: s };
};

const AMOUNTS: [Amount, string][] = [[10, '10'], [20, '20'], [50, '50'], ['time', 'Время']];
const SIGNS: [SignChoice, string][] = [['+', 'Только +'], ['±', `+ и ${MINUS}`]];

export const setupScreen = (nav: Nav, r: Extract<Route, { id: 'setup' }>): Screen => {
  const flash = r.mode === 'flash', { store } = nav, { done } = store.data, setup = { ...store.data.settings.setup };
  const s = el(`<section class="screen full narrow">${topBar()}<h1>${flash ? 'Вспышки' : 'Примеры'}</h1>
    <h3 style="margin-top:0">${flash ? 'Сколько серий' : 'Сколько примеров'}</h3><div class="opts" role="group" aria-label="${flash ? 'Сколько серий' : 'Сколько примеров'}"></div>
    <h3>Знаки</h3><div class="opts" role="group" aria-label="Знаки"></div>
    <p class="dim note" aria-live="polite"></p><button class="cap foot">Начать</button></section>`);
  const [amounts, signs] = s.querySelectorAll<HTMLElement>('.opts'), note = $(s, '.note');

  const draw = () => {
    const say: string[] = [];
    if (setup.amount === 'time') say.push(`Три минуты. ${flash ? 'Последнюю серию' : 'Последний пример'} можно спокойно закончить.`);
    if (flash) say.push(`Числа появятся по одному. Считайте их в уме, в конце введите ответ. Начнём с ${secWords(flashLevel(nav, signsFor(done, setup.signs)).ms, SEC.from)} на число, дальше скорость и длина подстроятся сами.`);
    else say.push(done < 4 ? 'Начнём с самых простых примеров.' : 'Числа подберём из пройденных уроков и слабых мест.');
    if (setup.signs !== signsFor(done, setup.signs)) say.push(`Вычитание вы пройдёте в уроке ${MINUS_LESSON}, до него примеры будут только на сложение.`);
    note.textContent = say.join(' ');
  };
  const group = <T,>(box: HTMLElement, list: [T, string][], now: T, pick: (v: T) => void) => list.forEach(([v, name]) => {
    const b = el(`<button type="button" aria-pressed="${v === now}">${name}</button>`);
    b.addEventListener('click', () => { for (const x of box.children) x.setAttribute('aria-pressed', String(x === b)); pick(v); store.setSettings({ setup: { ...setup } }); draw(); });
    box.append(b);
  });
  group(amounts!, AMOUNTS, setup.amount, (v) => { setup.amount = v; });
  group(signs!, SIGNS, setup.signs, (v) => { setup.signs = v; });
  draw();
  const go = () => nav.open({ id: r.mode, amount: setup.amount, signs: signsFor(done, setup.signs) });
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
