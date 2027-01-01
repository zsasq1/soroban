/* Подстройка под ученика: скорость вспышек, слабые места, разминка, совет. */
import type { Answer, FlashLevel, Problem, Progress, RuleId, SignChoice, Spec } from './types.ts';
import { LESSONS } from './course.ts';
import { formulaOf } from './engine.ts';
import { findProblem, flashDigits, makeProblem, trainSpec, type Rnd } from './generator.ts';

/* ---------- Вспышки ---------- */

const FASTEST = 250, SLOWEST = 4000, SHORTEST = 2;
const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
/** шаг скорости: заметный глазу, но всё мельче у самой границы */
const faster = (ms: number): number => Math.max(FASTEST, ms - (ms > 1200 ? 200 : ms > 500 ? 100 : 50));
const slower = (ms: number): number => Math.min(SLOWEST, ms + (ms >= 1200 ? 200 : ms >= 500 ? 100 : 50));

/** стартовый уровень вспышек, когда сдано done уроков */
export const firstFlash = (done: number): FlashLevel => {
  const part = clamp(done / 24, 0, 1);
  return { ms: 2400 - 200 * Math.floor(part * 3), count: 3 + Math.floor(part * 2), digits: 1, ups: 0, fails: 0 };
};

/** Уровень после ответа, когда сдано done уроков: по очереди растут скорость и длина, после ошибки легче.
 *  ups — сколько раз уровень рос: после чётного числа очередь скорости, после нечётного очередь длины.
 *  fails — ошибок подряд: первая возвращает на шаг скорости и на одно число, следующие сильнее. */
export const nextFlashAt = (l: FlashLevel, ok: boolean, done: number): FlashLevel => {
  if (!ok) {
    const fails = l.fails + 1, count = Math.max(SHORTEST, l.count - 1);
    // длинные числа не идут даже медленно: вернуться к числам покороче
    if (fails > 2 && l.digits > 1 && l.ms >= 2400) return { ms: 1000, count: Math.max(5, count), digits: l.digits - 1, ups: l.ups, fails: 0 };
    return { ...l, ms: fails > 1 ? slower(slower(l.ms)) : slower(l.ms), count, fails };
  }
  const up = { ...l, ups: l.ups + 1, fails: 0 };
  // уже быстро и длинно: числа на разряд больше, зато снова медленнее и короче
  if (l.digits < flashDigits(done) && l.ms <= 500 && l.count >= 12) return { ...up, ms: 1600, count: 5, digits: l.digits + 1 };
  return l.ups % 2 === 0 && l.ms > FASTEST ? { ...up, ms: faster(l.ms) } : { ...up, count: l.count + 1 };
};

/** то же без оглядки на уроки: числа могут вырасти до четырёхзначных */
export const nextFlash = (l: FlashLevel, ok: boolean): FlashLevel => nextFlashAt(l, ok, LESSONS.length);

/** серия чисел для вспышек на пройденных приёмах, ровно l.count чисел */
export const flashProblem = (l: FlashLevel, done: number, signs: SignChoice, rnd: Rnd = Math.random): Problem => {
  const hi = clamp(l.digits, 1, flashDigits(done)), count = Math.max(1, Math.round(l.count));
  const spec = { allowed: trainSpec(done, signs).allowed, digits: [Math.max(1, hi - 1), hi] as const, terms: [count, count] as const };
  // пока переносы не пройдены, длинной цепочки из одних плюсов не бывает: сумма упирается в 9
  return findProblem({ ...spec, signs }, rnd) ?? makeProblem({ ...spec, signs: '±' }, rnd);
};

/* ---------- Слабые места ---------- */

export interface Weak { rule: RuleId; formula: string; /** доля верных, 0–1 */ accuracy: number; ms: number }

const ENOUGH = 5;

/** слабые места, худшие первыми; только приёмы, по которым хватает ответов */
export const weakSpots = (rules: Progress['rules'], max = 3): Weak[] => {
  const known: Weak[] = [], errors = new Map<RuleId, number>();
  for (const [key, s] of Object.entries(rules)) {
    if (!s || s.ok + s.bad < ENOUGH) continue;
    const rule = key as RuleId, recent = s.last.length >= ENOUGH;
    const ok = recent ? s.last.filter(Boolean).length : s.ok, all = recent ? s.last.length : s.ok + s.bad;
    errors.set(rule, all - ok);
    known.push({ rule, formula: formulaOf(rule), accuracy: ok / all, ms: s.ms });
  }
  const times = known.map((w) => w.ms).sort((a, b) => a - b), usual = times[Math.floor(times.length / 2)] ?? 0;
  // время сравнивается с обычным для этого ученика, а не с нормой; на двух-трёх приёмах сравнивать не с чем
  const lag = (w: Weak): number => (times.length >= 4 && usual > 0 ? Math.max(0, w.ms / usual - 1) : 0);
  const score = (w: Weak): number => 1 - w.accuracy + 0.25 * Math.min(1, lag(w));
  return known
    // одна случайная ошибка — ещё не слабое место
    .filter((w) => (w.accuracy < 0.85 && errors.get(w.rule)! > 1) || lag(w) >= 0.6)
    .sort((a, b) => score(b) - score(a))
    .slice(0, max);
};

/** 10 примеров разминки: слабые места, а если их нет — недавние приёмы */
export const warmupSet = (p: Readonly<Progress>, rnd: Rnd = Math.random): Problem[] => {
  // вычитание впервые в уроке 5, поэтому после четвёртого одни плюсы; трёхзначным числам в разминке рано
  const all = trainSpec(p.done, p.done < 5 ? '+' : '±'), base: Spec = { ...all, digits: [1, Math.min(2, all.digits[1])] }, allowed = new Set(base.allowed);
  const weak = weakSpots(p.rules, 5).map((w) => w.rule).filter((r) => allowed.has(r));
  const recent = LESSONS.slice(0, Math.max(0, p.done)).filter((l) => l.teaches.length).slice(-3).flatMap((l) => l.teaches);
  const focus = weak.length ? weak : recent;
  const out: Problem[] = [];
  for (let i = 0; i < 10; i++) out.push(makeProblem(focus.length ? { ...base, must: [focus[i % focus.length]!] } : base, rnd, out));
  return out;
};

/* ---------- Совет ---------- */

const mean = (list: readonly Answer[]): number => list.reduce((s, a) => s + a.ms, 0) / list.length;

/** Приём, который чаще других попадал в ошибки этого подхода; null, если явного нет */
const hardest = (answers: readonly Answer[], weak: readonly RuleId[]): RuleId | null => {
  const seen = new Map<RuleId, { bad: number; all: number }>();
  for (const a of answers) for (const r of a.problem.rules) {
    const s = seen.get(r) ?? { bad: 0, all: 0 };
    seen.set(r, { bad: s.bad + (a.ok ? 0 : 1), all: s.all + 1 });
  }
  const rate = (r: RuleId): number => { const s = seen.get(r)!; return s.bad / s.all + (weak.includes(r) ? 0.2 : 0); };
  // прямые ходы есть почти в каждом примере и сами по себе ошибку не объясняют
  const list = [...seen.keys()].filter((r) => seen.get(r)!.bad > 1 && !r.startsWith('direct')).sort((a, b) => rate(b) - rate(a));
  return list[0] ?? null;
};

/** Приём, с которым верные ответы заметно дольше остальных */
const slowest = (answers: readonly Answer[]): RuleId | null => {
  const usual = mean(answers), by = new Map<RuleId, Answer[]>();
  for (const a of answers) for (const r of a.problem.rules) if (!r.startsWith('direct')) by.set(r, [...(by.get(r) ?? []), a]);
  const list = [...by].filter(([, l]) => l.length > 2 && mean(l) > usual * 1.4).sort((a, b) => mean(b[1]) - mean(a[1]));
  return list[0]?.[0] ?? null;
};

/** совет в итогах: одна-две фразы на «вы»; longer — можно ли выбрать подход длиннее */
export const advice = (answers: readonly Answer[], rules: Progress['rules'], longer = true): string => {
  if (!answers.length) return 'Ответов пока нет.';
  const bad = answers.filter((a) => !a.ok), good = answers.filter((a) => a.ok);
  if (!bad.length) {
    const slow = slowest(answers);
    if (slow) return `Без ошибок. Дольше всего вы считали с формулой ${formulaOf(slow)}.`;
    return !longer || answers.length < 10 || answers.length >= 50 ? 'Без ошибок.' : 'Без ошибок. Можно взять подход длиннее.';
  }
  const weak = weakSpots(rules, 5).map((w) => w.rule), rule = hardest(answers, weak);
  if (rule) return `Труднее всего далась формула ${formulaOf(rule)}. ${weak.includes(rule) ? 'Завтра в разминке её будет больше.' : 'Разберите её ещё раз.'}`;
  if (bad.length === 1) return 'Одна ошибка. Посмотрите её разбор.';
  if (good.length > 1 && mean(bad) < mean(good) * 0.75) return 'Ошибались вы там, где отвечали быстрее обычного. Не торопитесь.';
  if (bad.length / answers.length > 0.4) return 'Ошибок пока много. Считайте медленнее, скорость придёт позже.';
  return 'Одной трудной формулы нет, ошибки в разных местах. Посмотрите их разбор.';
};
