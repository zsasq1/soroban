/* Итоги подхода и разбор примера по шагам */
import type { Answer, Move, Nav, Route, Screen, Step } from '../types.ts';
import { createAbacus } from '../abacus.ts';
import { LESSONS } from '../course.ts';
import { colsFor, explain, formulaOf, movesToSet, rulesInStep } from '../engine.ts';
import { $, Life, MINUS, el, expr, num, sec, topBar } from '../ui.ts';
import { emOf } from './pad.ts';
import { SEC, flashLevel, levelWords, secWords } from './train.ts';

/** формулу «+3 = +5 − 2» нельзя рвать между строками */
const solid = (t: string): string => t.replace(/ ([=+−]) /g, '\u00A0$1\u00A0');

/* ---------- Итоги ---------- */

export const resultsScreen = (nav: Nav, r: Extract<Route, { id: 'results' }>): Screen => {
  const { result, report } = r, { mode, answers } = result, flash = mode === 'flash', bad = answers.filter((a) => !a.ok), { done } = nav.store.data;
  const s = el(`<section class="screen full narrow"><div class="res scrolls cascade"></div><div class="ends"><button type="button" class="cap" data-close>Готово</button></div></section>`), box = $(s, '.res'), ends = $(s, '.ends');
  let i = 0;
  const line = (html: string, cls = ''): HTMLElement => { const d = el(`<div class="${cls}" style="--i:${i++}">${html}</div>`); box.append(d); return d; };

  line(`<h1 class="huge">${report.ok} <small>из ${report.all}</small></h1>`);
  if (!flash) line(`<span class="mid2">${secWords(report.avgMs)} на пример</span>`);
  else if (result.bestFlash) line(`<span class="mid2">${levelWords(result.bestFlash)}</span>`);
  const diff = report.prevAvgMs === null ? 0 : Math.round(report.prevAvgMs / 100) - Math.round(report.avgMs / 100);
  if (report.record) line(`<span><b class="rec">Новый рекорд.</b> <span></span></span>`).querySelector('span span')!.textContent = report.record;
  else if (flash) line(`<span>${result.bestFlash ? 'Это лучшая серия подхода. Следующая' : 'Следующая серия'}: ${levelWords(flashLevel(nav, result.signs))}.</span>`);
  else if (report.prevAvgMs !== null) line(`<span>${diff ? `На ${secWords(Math.abs(diff) * 100, SEC.by)} ${diff > 0 ? 'быстрее' : 'медленнее'} прошлого раза.` : 'Так же быстро, как в прошлый раз.'}</span>`);

  const list = el('<div class="group plain scrolls"></div>');
  for (const a of bad) {
    const row = el(`<button type="button" class="row"><span class="grow">${expr(a.problem.terms)}\u00A0=\u00A0${num(a.problem.answer)}<small>Вы ответили ${a.given === null ? 'не сразу' : num(a.given)}</small></span><span class="why">Разобрать</span></button>`);
    row.addEventListener('click', () => nav.over({ id: 'explain', answer: a })); list.append(row);
  }
  // без ошибок на месте списка — чем ещё хорош подход
  if (!bad.length && answers.length) {
    const facts: [string, string][] = [[flash ? 'Самый быстрый ответ' : 'Самый быстрый пример', `${sec(Math.max(100, Math.min(...answers.map((a) => a.ms))))}\u00A0с`], ['Дней подряд', String(report.streak)], ['Очки', `+${num(report.points)}`]];
    for (const [name, value] of facts) list.append(el(`<div class="row"><span class="grow">${name}</span><span class="dim">${value}</span></div>`));
  }
  if (list.firstChild) { const w = line('', bad.length ? 'list' : 'list facts'); w.append(list); }
  line('<span class="dim"></span>').firstElementChild!.textContent = solid(report.advice);

  if (mode === 'warmup') { if (done < LESSONS.length) more('К уроку', () => nav.open({ id: 'lesson', n: done + 1 })); }
  else if (mode !== 'lesson') more('Ещё подход', () => nav.open({ id: flash ? 'flash' : 'examples', amount: result.amount, signs: result.signs }));
  function more(name: string, go: () => void): void { const b = el(`<button type="button" class="txt">${name}</button>`); b.addEventListener('click', go); ends.append(b); }

  return { el: s, key(e) { if (e.key !== 'Enter' || e.repeat || e.target instanceof HTMLButtonElement) return false; nav.close(); return true; } };
};

/* ---------- Разбор ---------- */

const PLACES = ['Единицы', 'Десятки', 'Сотни', 'Тысячи', 'Десятки тысяч'];
const LOST = ['', 'десяток', 'сотню', 'тысячу', 'десяток тысяч'];
/** какой приём работает в шаге и что с переносом */
const howTo = (s: Step): string => {
  const plus = s.sign > 0, kind = s.rule.slice(0, -2), next = rulesInStep(s).slice(1), last = next.at(-1);
  const out = [kind === 'direct' ? `${plus ? 'Прибавляем' : 'Убираем'} ${s.digit} сразу.` : `${kind === 'five' ? 'Друзья 5' : kind === 'ten' ? 'Друзья 10' : 'Через 5 и 10'}: ${solid(s.formula)}`];
  if (next.length > 1) out.push(plus ? 'Слева 9, поэтому перенос идёт дальше.' : 'Слева 0, поэтому занимаем дальше.');
  if (last?.startsWith('five')) out.push(`${plus ? 'Перенос' : 'Заём'} тоже через 5: ${solid(formulaOf(last))}`);
  return out.map((t) => `<p>${t}</p>`).join('');
};

/** Что могло случиться в этом шаге, если ответ отличается ровно на diff. Догадок нет: только забытая половина приёма */
const slip = (s: Step, diff: number): string | null => {
  const kind = s.rule.slice(0, -2), unit = 10 ** s.place, ten = kind === 'ten' || kind === 'mixed';
  if (ten && diff === -s.sign * unit * 10) return s.sign > 0 ? `забыть перенести ${LOST[s.place + 1]}` : `забыть занять ${LOST[s.place + 1]}`;
  if (s.place === 0 && ((kind === 'five' && diff === -s.sign * 5) || (kind === 'mixed' && diff === s.sign * 5))) return 'забыть про верхнюю косточку';
  return null;
};

interface Part { eq: string; text: string; before: number; moves: Move[]; slow: boolean; /** какое число примера сейчас прибавляем */ term: number }

/** Шаги разбора: набрать первое число, каждая ненулевая цифра остальных, ответ */
export const partsOf = (a: Answer, cols: number): Part[] => {
  const { terms, answer } = a.problem, first = terms[0]!, diff = a.given === null ? 0 : a.given - answer;
  const parts: Part[] = [{ eq: num(first), text: '<p>Набираем первое число.</p>', before: 0, moves: movesToSet(first, cols), slow: false, term: 0 }], hints: [number, string][] = [];
  let sum = first;
  terms.slice(1).forEach((t, k) => {
    for (const s of explain(sum, t, cols)) {
      const why = slip(s, diff); if (why) hints.push([parts.length, why]);
      parts.push({ eq: `${PLACES[s.place]}: ${s.sign > 0 ? '+' : MINUS}${s.digit}`, text: howTo(s), before: s.before, moves: s.moves, slow: true, term: k + 1 });
    }
    sum += t;
  });
  const said = a.ok || a.given === null ? '' : `Вы ответили ${num(a.given)}`, off = `${diff > 0 ? 'больше' : 'меньше'} ровно на ${num(Math.abs(diff))}`;
  const same = hints.length > 0 && hints.every((h) => h[1] === hints[0]![1]), hint = same ? `<p class="hint">${said}, это ${off}. Так бывает, если ${hints[0]![1]}.</p>` : '';
  // если подходящее место одно, подсказка стоит прямо на нём
  if (hints.length === 1) parts[hints[0]![0]]!.text += hint;
  parts.push({ eq: num(answer), text: `<p>Читаем ответ слева направо.</p>${hints.length > 1 && same ? hint : said && `<p>${said}.</p>`}`, before: answer, moves: [], slow: true, term: -1 });
  return parts;
};

export const explainScreen = (nav: Nav, r: Extract<Route, { id: 'explain' }>): Screen => {
  const { terms, answer } = r.answer.problem, cols = colsFor(terms), parts = partsOf(r.answer, cols), life = new Life();
  const words = terms.map((t, i) => `<span>${i ? expr([0, t]).slice(2) : num(t)}</span>`).join(' ');
  const s = el(`<section class="screen full exp">${topBar()}<div class="sum" role="img" aria-label="${expr(terms)} = ${num(answer)}" style="--em:${emOf(`${expr(terms)} = ${num(answer)}`).toFixed(2)}">${words} <b>=\u00A0${num(answer)}</b></div>
    <div class="mid"></div><div class="mini-acts"><button type="button">Показать ещё раз</button></div><div class="say"><div class="sizer" aria-hidden="true"></div><div class="now-step" aria-live="polite"></div></div>
    <div class="pair"><button type="button" class="cap quiet">Назад</button><button type="button" class="cap">Дальше</button></div></section>`);
  const say = $(s, '.now-step'), again = $<HTMLButtonElement>(s, '.mini-acts button'), [back, on] = s.querySelectorAll<HTMLButtonElement>('.pair .cap') as unknown as [HTMLButtonElement, HTMLButtonElement];
  const marks = [...s.querySelectorAll('.sum span')], ab = createAbacus({ cols });
  let at = 0, turn = 0;
  const html = (p: Part): string => `<p class="eq">${p.eq}</p>${p.text}`;
  // место под самый длинный текст занято заранее: между шагами соробан не сдвигается и не меняет размер
  $(s, '.sizer').innerHTML = html(parts.reduce((a, b) => b.text.length > a.text.length ? b : a));

  const play = async (wait: number) => {
    const my = ++turn, p = parts[at]!; ab.stop(); ab.set(p.before, true); if (!p.moves.length) return;
    await life.sleep(wait); if (my === turn) await ab.play(p.moves, { slow: p.slow, hand: true });
  };
  const draw = () => {
    const p = parts[at]!, end = at === parts.length - 1;
    say.replaceChildren(el(`<div class="swap">${html(p)}</div>`));
    // в длинной цепочке видно, до какого числа дошли
    if (terms.length > 2) marks.forEach((m, i) => m.classList.toggle('dim', p.term >= 0 && i !== p.term));
    back.disabled = !at; again.disabled = !p.moves.length; on.textContent = end ? 'Понятно' : 'Дальше'; void play(350);
  };
  const go = (by: number) => { if (at + by >= parts.length) return nav.closeOver(); if (at + by >= 0) { at += by; draw(); } };
  back.addEventListener('click', () => go(-1)); on.addEventListener('click', () => go(1)); again.addEventListener('click', () => void play(120));
  $(s, '.mid').append(ab.el);

  return {
    el: s, start: draw,
    stop() { turn++; life.end(); ab.stop(); ab.destroy(); },
    key(e) {
      if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'ArrowRight' || (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement))) { if (e.key !== 'ArrowRight' || at < parts.length - 1) go(1); }
      else return false;
      return true;
    },
  };
};
