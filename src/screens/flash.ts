/* Вспышки: числа по одному, ответ, смена скорости */
import type { Answer, FlashLevel, Nav, Problem, Route, Screen, SignChoice } from '../types.ts';
import { flashProblem, nextFlashAt } from '../adaptive.ts';
import { $, Life, el, icon, num, topBar } from '../ui.ts';
import { createChoice, createQuiz, emOf } from './pad.ts';
import { createLimit } from './session.ts';
import { countWords, flashLevel, flashTop, signsFor, tempo } from './train.ts';

/** пауза между числами: одинаковые подряд должны различаться даже при 30 кадрах в секунду */
export const gapOf = (ms: number): number => Math.round(Math.min(160, Math.max(70, ms * 0.15)));

/** Показать элементы по одному, каждый ровно ms. Переключаем в кадре, который ближе всего к нужному моменту.
 *  Появление считается от начала серии, поэтому ошибка не копится; исчезновение — от настоящего появления, чтобы все числа были видны одинаково.
 *  Если телефон задумался, сдвигается остаток серии, число не пропадает */
export const showSeries = (life: Life, items: readonly HTMLElement[], ms: number): Promise<void> => {
  const gap = gapOf(ms); let i = 0, base = -1, shown = 0, last = 0, frame = 1000 / 60;
  return life.frames(Infinity, (t) => {
    if (base < 0) base = t; else frame += (Math.min(50, t - last) - frame) * 0.2;
    last = t;
    const at = i & 1 ? shown + ms : base + (i >> 1) * (ms + gap); if (t < at - frame / 2) return false;
    if (!(i & 1)) shown = t;
    if (t - at > 50) base += t - at;
    items[i >> 1]?.classList.toggle('on', !(i & 1));
    return ++i > items.length * 2;
  });
};

/** следующий уровень; если длине расти некуда, её очередь достаётся скорости */
export const levelAfter = (l: FlashLevel, ok: boolean, done: number, signs: SignChoice): FlashLevel => {
  const top = flashTop(done, signs), n = nextFlashAt(l, ok, done); if (n.count <= top) return n;
  const quick = nextFlashAt({ ...l, ups: l.ups + 1 }, ok, done); return { ...quick, count: Math.min(quick.count, top) };
};

const better = (a: FlashLevel, b: FlashLevel | null): boolean => !b || (a.digits - b.digits || a.count - b.count || b.ms - a.ms) > 0;
const DIGITS = ['', 'однозначные', 'двузначные', 'трёхзначные', 'четырёхзначные'];
/** что изменилось: «1,8 с → 1,6 с», «5 чисел → 6 чисел» */
const changes = (a: FlashLevel, b: FlashLevel): [string, string][] => a.digits !== b.digits ? [[DIGITS[a.digits]!, DIGITS[b.digits]!]] : [
  ...(a.ms === b.ms ? [] : [[`${tempo(a.ms)}\u00A0с`, `${tempo(b.ms)}\u00A0с`] as [string, string]]),
  ...(a.count === b.count ? [] : [[countWords(a.count), countWords(b.count)] as [string, string]]),
];

export const flashScreen = (nav: Nav, r: Extract<Route, { id: 'flash' }>): Screen => {
  const { store } = nav, { done } = store.data, signs = signsFor(done, r.signs), answers: Answer[] = [];
  let level = flashLevel(nav, signs), was = level, best: FlashLevel | null = null, cur: Problem | null = null, ready: Problem | null = null;
  let run = new Life(), skip: (() => void) | null = null, again: (() => void) | null = null;

  const s = el(`<section class="screen full split vsp">${topBar({ progress: 0 })}<div class="mid"></div><div class="flash" aria-hidden="true"></div><div class="between"></div></section>`);
  const box = $(s, '.flash'), between = $(s, '.between'), limit = createLimit(s, r.amount);
  /** show — числа; ask — ответ; between — смена уровня; halt — остановили */
  const phase = (p: 'show' | 'ask' | 'between' | 'halt') => { s.dataset.phase = p; skip = again = null; };
  const fresh = () => { run.end(); run = new Life(); return run; };

  const series = async (p: Problem) => {
    const my = fresh(); cur = p;
    const items = p.terms.map((t) => el(`<span style="--em:${emOf(num(t)).toFixed(2)}">${num(t)}</span>`)), lamps = el('<div class="lamps"><i></i><i></i><i></i></div>');
    const calm = nav.calm(); box.replaceChildren(...calm ? items : [lamps, ...items]); phase('show');
    if (calm) await my.sleep(1200);
    else { await my.sleep(500); for (const l of lamps.children) { l.classList.add('off'); await my.sleep(380); } lamps.remove(); }
    await showSeries(my, items, level.ms);
    phase('ask'); quiz.ask(p);
  };
  const begin = () => { const p = ready ?? flashProblem(level, done, signs); ready = null; was = level; void series(p); };

  const halt = () => {
    fresh(); limit.pause(); phase('halt');
    again = () => { limit.resume(); void series(cur!); };
    between.replaceChildren(el('<p class="mid2">Серия остановлена</p>'), createChoice(['Ещё раз эту серию', again], ['Закончить', () => answers.length ? finish() : nav.close()]).el);
  };
  box.addEventListener('pointerdown', (e) => { e.preventDefault(); if (s.dataset.phase === 'show') halt(); });

  const next = () => {
    if (limit.over(answers.length)) return finish();
    const list = changes(was, level); if (!list.length) return begin();
    const my = fresh(); phase('between'); skip = begin;
    between.replaceChildren(...list.map(([a, b]) => el(`<div class="tempo swap"><span class="dim">${a}</span>${icon.arrow}<span class="flip">${b}</span></div>`)));
    void my.sleep(60).then(() => { ready ??= flashProblem(level, done, signs); });
    void my.sleep(1400).then(begin);
  };
  between.addEventListener('pointerdown', () => skip?.());

  const quiz = createQuiz({
    answer(problem, given, ok, ms) {
      answers.push({ problem, given, ok, ms }); if (ok && better(level, best)) best = level;
      level = levelAfter(level, ok, done, signs); store.setFlash(signs, level); limit.step(answers.length);
    },
    next,
    explain() { limit.pause(); nav.over({ id: 'explain', answer: answers.at(-1)! }, () => { limit.resume(); next(); }); },
  }, { blind: true, voice: { nav } });
  $(s, '.mid').append(quiz.el); $(s, '.mid').after(quiz.under);

  const finish = () => {
    const result = { mode: 'flash' as const, amount: r.amount, signs, answers, bestFlash: best };
    nav.open({ id: 'results', result, report: store.finish(result) });
  };
  // ушли из Safari посреди серии: показ прячем сразу, по возвращении начинаем её сначала
  const see = () => { if (s.dataset.phase !== 'show' || !cur) return; if (document.hidden) { fresh(); box.replaceChildren(); } else void series(cur); };

  return {
    el: s,
    start() { document.addEventListener('visibilitychange', see); limit.resume(); quiz.wake(); begin(); },
    stop() { run.end(); quiz.stop(); limit.end(); document.removeEventListener('visibilitychange', see); },
    key(e) {
      if (s.dataset.phase === 'ask') return quiz.key(e);
      if ((e.key !== 'Enter' && e.key !== ' ') || e.target instanceof HTMLButtonElement) return false;
      if (!e.repeat) { if (s.dataset.phase === 'show') halt(); else (again ?? skip)?.(); }
      return true;
    },
  };
};
