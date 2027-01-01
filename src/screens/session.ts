/* Подход: примеры и разминка */
import type { Amount, Answer, Nav, Problem, Route, Screen } from '../types.ts';
import { weakSpots, warmupSet } from '../adaptive.ts';
import { LESSONS } from '../course.ts';
import { makeProblem, trainSpec } from '../generator.ts';
import { $, Life, el, setProgress, topBar } from '../ui.ts';
import { Watch, createQuiz } from './pad.ts';
import { signsFor } from './train.ts';

/** сколько длится подход «Время» */
export const TIME = 180_000;

/** Конец подхода и полоска сверху: по числу ответов или по времени. Время в фоне и на паузе не идёт.
 *  Отсчёт начинает первый resume(), и только когда экран уже в документе: у оторванного элемента Safari анимацию не запускает */
export interface Limit { step(answered: number): void; over(answered: number): boolean; pause(): void; resume(): void; end(): void }
export const createLimit = (root: HTMLElement, amount: Amount): Limit => {
  if (amount !== 'time') return { step: (n) => setProgress(root, Math.min(1, n / amount)), over: (n) => n >= amount, pause() {}, resume() {}, end() {} };
  const track = $(root, '.track'), fill = $(track, 'i'), part = () => Math.min(1, watch.ms / TIME); fill.style.transition = 'none';
  // одна анимация до самого конца: полоску двигает видеокарта, скрипт не просыпается
  let bar: Animation | null = null;
  const watch: Watch = new Watch((run) => {
    fill.style.transform = `scaleX(${part()})`; bar?.cancel(); bar = null;
    if (run && part() < 1) bar = fill.animate([{ transform: `scaleX(${part()})` }, { transform: 'scaleX(1)' }], { duration: TIME - watch.ms, fill: 'forwards' });
  });
  return { step() { track.setAttribute('aria-valuenow', String(Math.round(part() * 100))); }, over: () => watch.ms >= TIME, pause: () => watch.pause(), resume: () => watch.resume(), end: () => watch.end() };
};

export const sessionScreen = (nav: Nav, r: Extract<Route, { id: 'examples' | 'warmup' }>): Screen => {
  const { store } = nav, { done } = store.data, warm = r.id === 'warmup', life = new Life();
  const set = warm ? warmupSet(store.data) : null, amount: Amount = warm ? 10 : r.amount, signs = signsFor(done, warm ? '±' : r.signs);
  const spec = trainSpec(done, signs), weak = weakSpots(store.data.rules, 5).map((w) => w.rule).filter((x) => spec.allowed.includes(x) && (signs === '±' || x.includes('+')));
  const answers: Answer[] = [], asked: Problem[] = [];
  let ready: Problem | null = null, finished = false;

  const s = el(`<section class="screen full split">${topBar({ progress: 0 })}<div class="mid"></div></section>`);
  if (warm && done < LESSONS.length) {
    const b = el('<button type="button" class="skip">Сразу к уроку</button>'); $(s, '.top').firstElementChild!.replaceWith(b);
    b.addEventListener('click', () => nav.open({ id: 'lesson', n: done + 1 }));
  }
  const limit = createLimit(s, set ? set.length as Amount : amount);

  // каждый третий пример — на слабое место
  const make = (): Problem => set ? set[asked.length]! : makeProblem(weak.length && asked.length % 3 === 1 ? { ...spec, must: weak } : spec, Math.random, asked);
  const next = () => {
    if (limit.over(answers.length)) return finish();
    const p = ready ?? make(); ready = null; asked.push(p); quiz.ask(p);
    // следующий считаем, когда смена примера уже нарисована, а человек ещё думает
    if (!limit.over(answers.length + 1)) void life.sleep(250).then(() => { ready ??= make(); });
  };
  const finish = () => {
    finished = true; const result = { mode: r.id, amount, signs, answers };
    nav.open({ id: 'results', result, report: store.finish(result) });
  };
  const quiz = createQuiz({
    answer(problem, given, ok, ms) { answers.push({ problem, given, ok, ms }); limit.step(answers.length); },
    next,
    explain() { limit.pause(); nav.over({ id: 'explain', answer: answers.at(-1)! }, () => { limit.resume(); next(); }); },
  });
  $(s, '.mid').append(quiz.el); s.append(quiz.under);

  return {
    el: s, start() { limit.resume(); next(); }, key: (e) => quiz.key(e),
    stop() {
      life.end(); quiz.stop(); limit.end();
      // закрыли посреди подхода: подход не засчитан, но ответы в статистику попадают
      if (!finished) for (const a of answers) store.noteAnswer(a);
    },
  };
};
