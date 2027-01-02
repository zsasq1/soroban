/* Подход: примеры, разминка, таблица умножения, задачи */
import type { Amount, Answer, Nav, Problem, Route, Screen, SessionResult } from '../types.ts';
import { tableSet, warmupSet, weakSpots, weakTopics } from '../adaptive.ts';
import { LESSONS } from '../course.ts';
import { makeProblem, shuffle, trainSpec } from '../generator.ts';
import { keyOf, opTask, storyTask } from '../tasks.ts';
import { $, Life, el, setProgress, topBar } from '../ui.ts';
import { Watch, createQuiz } from './pad.ts';
import { WHOLE, opsFor } from './train.ts';

/** сколько длится подход «Время» */
export const TIME = 180_000;

/** Конец подхода и полоска сверху: по числу ответов или по времени. Время в фоне и на паузе не идёт.
 *  Отсчёт начинает первый resume(), и только когда экран уже в документе: у оторванного элемента Safari анимацию не запускает */
export interface Limit { step(answered: number): void; over(answered: number): boolean; pause(): void; resume(): void; end(): void }
/** amount функцией — когда вопросов по ходу подхода становится больше */
export const createLimit = (root: HTMLElement, amount: Amount | (() => number)): Limit => {
  if (amount !== 'time') { const all = typeof amount === 'number' ? () => amount : amount; return { step: (n) => setProgress(root, Math.min(1, n / all())), over: (n) => n >= all(), pause() {}, resume() {}, end() {} }; }
  const track = $(root, '.track'), fill = $(track, 'i'), part = () => Math.min(1, watch.ms / TIME); fill.style.transition = 'none';
  // одна анимация до самого конца: полоску двигает видеокарта, скрипт не просыпается
  let bar: Animation | null = null;
  const watch: Watch = new Watch((run) => {
    fill.style.transform = `scaleX(${part()})`; bar?.cancel(); bar = null;
    if (run && part() < 1) bar = fill.animate([{ transform: `scaleX(${part()})` }, { transform: 'scaleX(1)' }], { duration: TIME - watch.ms, fill: 'forwards' });
  });
  return { step() { track.setAttribute('aria-valuenow', String(Math.round(part() * 100))); }, over: () => watch.ms >= TIME, pause: () => watch.pause(), resume: () => watch.resume(), end: () => watch.end() };
};

/** пара, в которой ошиблись, вернётся через столько вопросов */
const AGAIN = 3;

export const sessionScreen = (nav: Nav, r: Extract<Route, { id: 'examples' | 'warmup' | 'drill' | 'tasks' }>): Screen => {
  const { store } = nav, { done, rules, skills, table } = store.data, warm = r.id === 'warmup', drill = r.id === 'drill', life = new Life();
  const set = warm ? warmupSet(store.data) : drill ? tableSet(table, r.all) : null, amount: Amount = r.id === 'examples' ? r.amount : drill && r.all ? WHOLE : 10, ops = r.id === 'examples' ? opsFor(done, r.ops) : '+-', signs = ops.includes('-') ? '±' : '+';
  const spec = trainSpec(done, signs === '+' || ops.includes('+') ? signs : '-'), weak = weakSpots(rules, 5).map((w) => w.rule).filter((x) => spec.allowed.includes(x) && ops.includes(x.includes('+') ? '+' : '-')), topics = weakTopics(skills, 5).map((w) => w.n);
  const answers: Answer[] = [], asked: Problem[] = [];
  let ready: Problem | null = null, finished = false, deck: string[] = [], sums = 0;

  const s = el(`<section class="screen full split">${topBar({ progress: 0 })}<div class="mid"></div></section>`);
  if (warm && done < LESSONS.length) {
    const b = el('<button type="button" class="skip">Сразу к уроку</button>'); $(s, '.top').firstElementChild!.replaceWith(b);
    b.addEventListener('click', () => nav.open({ id: 'lesson', n: done + 1 }));
  }
  const limit = createLimit(s, set ? () => set.length : amount);

  const make = (): Problem => {
    if (set) return set[asked.length]!;
    if (r.id === 'tasks') return storyTask(done, topics, Math.random, asked);
    // действия идут вперемешку, но поровну
    if (!deck.length) deck = shuffle([...ops], Math.random);
    const op = deck.pop()!; if (!'+-'.includes(op)) return opTask(op, done, topics, Math.random, asked);
    // каждый третий пример на сложение и вычитание — на слабое место
    return makeProblem(weak.length && sums++ % 3 === 1 ? { ...spec, must: weak } : spec, Math.random, asked.filter((p) => !p.task));
  };
  const next = () => {
    if (limit.over(answers.length)) return finish();
    const p = ready ?? make(); ready = null; asked.push(p); quiz.ask(p);
    // следующий считаем, когда смена примера уже нарисована, а человек ещё думает
    if (!set && !limit.over(answers.length + 1)) void life.sleep(250).then(() => { ready ??= make(); });
  };
  const finish = () => {
    finished = true; const result: SessionResult = { mode: drill ? 'table' : r.id, amount, signs, answers, ...(r.id === 'examples' && { ops }) };
    nav.open({ id: 'results', result, report: store.finish(result) });
  };
  const quiz = createQuiz({
    answer(problem, given, ok, ms) {
      answers.push({ problem, given, ok, ms });
      if (drill && !ok && set!.filter((p) => keyOf(p) === keyOf(problem)).length < 4) set!.splice(asked.length + AGAIN, 0, problem);
      limit.step(answers.length);
    },
    next,
    explain() { limit.pause(); nav.over({ id: 'explain', answer: answers.at(-1)! }, () => { limit.resume(); next(); }); },
    // клетку таблицы разбирать нечего: сразу показываем, как её запомнить
    tip: (p) => p.task?.n === 0 ? p.task.why[0]![1] : undefined,
  }, { voice: { nav } });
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
