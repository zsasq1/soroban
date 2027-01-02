/* Подстройка под ученика: скорость вспышек, слабые места, разминка, совет. */
import type { Answer, FlashLevel, LookLevel, Problem, Progress, RuleId, RuleStat, SignChoice, Spec } from './types.ts';
import { LESSONS, PART1, lesson } from './course.ts';
import { formulaOf } from './engine.ts';
import { findProblem, flashDigits, makeProblem, trainSpec, shuffle, type Rnd } from './generator.ts';
import { PAIRS, makeTask, tableTask } from './tasks.ts';

/* ---------- Вспышки ---------- */

const FASTEST = 250, SLOWEST = 4000, SHORTEST = 2;
const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
/** шаг скорости: заметный глазу, но всё мельче у самой границы */
const faster = (ms: number): number => Math.max(FASTEST, ms - (ms > 1200 ? 200 : ms > 500 ? 100 : 50));
const slower = (ms: number): number => Math.min(SLOWEST, ms + (ms >= 1200 ? 200 : ms >= 500 ? 100 : 50));

/** с чего начинаются числа на разряд длиннее: медленно и коротко, дальше подстроится */
const WIDER = { ms: 3000, count: 3 };
/** двузначные в уме проходят в уроке 27: после него серии только из однозначных не бывает */
export const flashLeast = (done: number): number => done < 27 ? 1 : 2;

/** стартовый уровень вспышек, когда сдано done уроков */
export const firstFlash = (done: number): FlashLevel => {
  if (flashLeast(done) > 1) return { ...WIDER, digits: flashLeast(done), ups: 0, fails: 0 };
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
    if (fails > 2 && l.digits > flashLeast(done) && l.ms >= 2400) return { ms: 1600, count: Math.max(5, count), digits: l.digits - 1, ups: l.ups, fails: 0 };
    return { ...l, ms: fails > 1 ? slower(slower(l.ms)) : slower(l.ms), count, fails };
  }
  const up = { ...l, ups: l.ups + 1, fails: 0 };
  // такие числа уже идут уверенно, а длиннее пройдены: числа на разряд больше, зато снова медленнее и короче
  if (l.digits < flashDigits(done) && l.ms <= 1600 && l.count >= 8) return { ...up, ...WIDER, digits: l.digits + 1 };
  return l.ups % 2 === 0 && l.ms > FASTEST ? { ...up, ms: faster(l.ms) } : { ...up, count: l.count + 1 };
};

/** то же без оглядки на уроки: числа могут вырасти до четырёхзначных */
export const nextFlash = (l: FlashLevel, ok: boolean): FlashLevel => nextFlashAt(l, ok, LESSONS.length);

/** Уровень для выбранных знаков. С такими знаками ещё не играли — начинаем не с нуля, а с достигнутого на других: к плюсам добавился минус, поэтому числа видны в полтора раза дольше.
 *  Записанный до урока 27 уровень с однозначными уступает новому начальному */
export const flashNow = (flash: Progress['flash'], signs: SignChoice, done: number): FlashLevel => {
  const first = firstFlash(done), fit = (l: FlashLevel | null): l is FlashLevel => !!l && l.digits >= flashLeast(done) && l.digits <= flashDigits(done), own = flash[signs], other = flash[signs === '+' ? '±' : '+'];
  if (fit(own)) return own;
  if (own || !fit(other)) return first;
  const ms = signs === '+' ? other.ms : Math.round(other.ms * 1.5 / 50) * 50;
  return { ms: Math.min(first.ms, ms), count: Math.max(first.count, other.count), digits: other.digits, ups: 0, fails: 0 };
};

/** серия чисел для вспышек на пройденных приёмах: ровно l.count чисел, все одной длины, как и обещает подпись */
export const flashProblem = (l: FlashLevel, done: number, signs: SignChoice, rnd: Rnd = Math.random): Problem => {
  const hi = clamp(l.digits, 1, flashDigits(done)), count = Math.max(1, Math.round(l.count));
  const spec = { allowed: trainSpec(done, signs).allowed, digits: [hi, hi] as const, terms: [count, count] as const };
  // пока переносы не пройдены, длинной цепочки из одних плюсов не бывает: сумма упирается в 9
  return findProblem({ ...spec, signs }, rnd) ?? makeProblem({ ...spec, signs: '±' }, rnd);
};

/* ---------- Образы ---------- */

/** с чего начинается показ при таком числе столбиков; меньше 0,3 с глаз уже не успевает */
const lookStart = (digits: number): number => 900 + 400 * digits;
const LOOK_FAST = 300;
/** двузначные проходят в уроке 3, больше четырёх столбиков взглядом не взять */
export const lookDigits = (done: number): number => done < 3 ? 1 : 4;
/** после урока 3 меньше двух столбиков не бывает: один уже слишком лёгкий */
export const lookLeast = (done: number): number => Math.min(2, lookDigits(done));
export const firstLook = (done: number): LookLevel => { const digits = lookLeast(done); return { digits, ms: lookStart(digits), ups: 0, fails: 0 }; };
/** Два верных подряд — показ короче на пятую часть, на пределе — на столбик больше. Ошибка удлиняет показ, две подряд на самом медленном убирают столбик */
export const nextLook = (l: LookLevel, ok: boolean, done: number): LookLevel => {
  const top = lookStart(l.digits), round = (ms: number): number => Math.round(ms / 50) * 50;
  if (!ok) return l.fails && l.ms >= top && l.digits > lookLeast(done) ? { digits: l.digits - 1, ms: round(lookStart(l.digits - 1) * 0.7), ups: 0, fails: 0 } : { ...l, ms: Math.min(top, round(l.ms * 1.25)), ups: 0, fails: l.fails + 1 };
  if (l.ups < 1) return { ...l, ups: l.ups + 1, fails: 0 };
  // к концу двузначных полсекунды уже хватает: дальше полезнее третий столбик, чем ещё более короткий показ
  const enough = l.digits < lookDigits(done) ? 250 + 150 * l.digits : LOOK_FAST;
  return l.ms <= enough && l.digits < lookDigits(done) ? { digits: l.digits + 1, ms: lookStart(l.digits + 1), ups: 0, fails: 0 } : { ...l, ms: Math.max(LOOK_FAST, round(l.ms * 0.8)), ups: 0, fails: 0 };
};
/** число ровно из стольких цифр; пустых столбиков внутри бывает столько же, сколько у обычных чисел. was — недавние, их не повторяем */
export const lookNumber = (digits: number, was: readonly number[], rnd: Rnd = Math.random): number => {
  const lo = digits < 2 ? 0 : 10 ** (digits - 1), hi = 10 ** digits;
  for (let i = 0; i < 40; i++) { const x = lo + Math.floor(rnd() * (hi - lo)); if (!was.slice(-4).includes(x)) return x; }
  return lo;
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

/* ---------- Темы второй части и таблица умножения ---------- */

/** темы, где за последние десять ответов больше одной ошибки; худшие первыми */
export const weakTopics = (skills: Progress['skills'], max = 3): { n: number; accuracy: number }[] => Object.entries(skills).flatMap(([n, s]) => {
  const last = s?.last.slice(-10) ?? [], ok = last.filter(Boolean).length;
  return last.length >= ENOUGH && last.length - ok > 1 && ok / last.length < 0.85 ? [{ n: +n, accuracy: ok / last.length }] : [];
}).sort((a, b) => a.accuracy - b.accuracy).slice(0, max);

/** быстрее — значит вспомнили, а не сосчитали; сюда входит и набор ответа */
const RECALL = 4000;
/** клетка таблицы: 0 — ещё не спрашивали, 1 — пробел, 2 — почти, 3 — знаете */
export const tableLevel = (s: RuleStat | undefined): 0 | 1 | 2 | 3 => !s?.last.length ? 0 : !s.last.at(-1) ? 1 : s.last.slice(-3).includes(0) || s.ms > RECALL ? 2 : 3;
export const tableCount = (t: Progress['table']): { known: number; gaps: number; asked: number } => { const l = PAIRS.map((k) => tableLevel(t[k])); return { known: l.filter((v) => v === 3).length, gaps: l.filter((v) => v === 1).length, asked: l.filter(Boolean).length }; };
const ask = (k: string, rnd: Rnd): Problem => rnd() < 0.5 ? tableTask(+k[0]!, +k[1]!) : tableTask(+k[1]!, +k[0]!);
/** all — вся таблица вразброс. Иначе 12 вопросов: до пяти трудных пар по два раза, между ними знакомые */
export const tableSet = (t: Progress['table'], all: boolean, rnd: Rnd = Math.random): Problem[] => {
  const mix = shuffle(PAIRS, rnd); if (all) return mix.map((k) => ask(k, rnd));
  // сначала пробелы, потом ещё не проверенные, потом «почти»
  const rank = (k: string): number => [1, 0, 2, 3][tableLevel(t[k])]!, hard = mix.filter((k) => rank(k) < 3).sort((a, b) => rank(a) - rank(b));
  const five = hard.slice(0, 5), rest = mix.filter((k) => !five.includes(k)), easy = rest.sort((a, b) => tableLevel(t[b]) - tableLevel(t[a])), pad = easy.slice(0, 12 - five.length * 2), half = Math.ceil(pad.length / 2);
  // одна и та же пара не стоит дважды подряд
  const first = shuffle([...five, ...pad.slice(0, half)], rnd), second = shuffle([...five, ...pad.slice(half)], rnd); if (first.at(-1) === second[0]) second.reverse();
  return [...first, ...second].map((k) => ask(k, rnd));
};

/** 10 примеров разминки: слабые места, а если их нет — недавние приёмы */
export const warmupSet = (p: Readonly<Progress>, rnd: Rnd = Math.random): Problem[] => {
  // вычитание впервые в уроке 5, поэтому после четвёртого одни плюсы; трёхзначным числам в разминке рано
  const all = trainSpec(p.done, p.done < 5 ? '+' : '±'), base: Spec = { ...all, digits: [1, Math.min(2, all.digits[1])] }, allowed = new Set(base.allowed);
  const weak = weakSpots(p.rules, 5).map((w) => w.rule).filter((r) => allowed.has(r));
  const recent = LESSONS.slice(0, Math.max(0, p.done)).filter((l) => l.teaches.length).slice(-3).flatMap((l) => l.teaches);
  const focus = weak.length ? weak : recent;
  const out: Problem[] = [];
  // пробелы таблицы и темы второй части чередуются со сложением. Большие числа сюда не берём: разминка должна быть короткой
  const gaps = shuffle(PAIRS.filter((k) => tableLevel(p.table[k]) === 1), rnd).slice(0, 2), bad = weakTopics(p.skills, 5).map((w) => w.n).filter((n) => n <= p.done), topics = [...new Set([...bad, ...LESSONS.slice(PART1, p.done).map((l) => l.n).reverse()])].filter((n) => n < 47 || n > 51).slice(0, 4);
  const extra = topics.length ? 6 - gaps.length : 0;
  for (let i = 0, g = 0, e = 0; i < 10; i++) {
    if (i % 2 && e < extra) out.push(makeTask(topics[e++ % topics.length]!, rnd, out));
    else if (i % 4 === 2 && gaps[g]) out.push(ask(gaps[g++]!, rnd));
    else out.push(makeProblem(focus.length ? { ...base, must: [focus[i % focus.length]!] } : base, rnd, out.filter((x) => !x.task)));
  }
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
  const by = new Map<number, number>(); for (const a of bad) if (a.problem.task?.n) by.set(a.problem.task.n, (by.get(a.problem.task.n) ?? 0) + 1);
  const worst = [...by].sort((a, b) => b[1] - a[1])[0]; if (worst && worst[1] > 1 && by.size > 1) return `Труднее всего далась тема «${lesson(worst[0]).title}». Она будет попадаться чаще.`;
  if (bad.length === 1) return 'Одна ошибка. Посмотрите её разбор.';
  if (good.length > 1 && mean(bad) < mean(good) * 0.75) return 'Ошибались вы там, где отвечали быстрее обычного. Не торопитесь.';
  if (bad.length / answers.length > 0.4) return 'Ошибок пока много. Считайте медленнее, скорость придёт позже.';
  return 'Одной трудной формулы нет, ошибки в разных местах. Посмотрите их разбор.';
};

/** совет после таблицы: что осталось закрыть */
export const tableAdvice = (t: Progress['table']): string => {
  const gaps = PAIRS.filter((k) => tableLevel(t[k]) === 1), { known } = tableCount(t);
  if (gaps.length) return `Остались пробелы: ${gaps.slice(0, 4).map((k) => `${k[0]}\u00A0×\u00A0${k[1]}`).join(', ')}${gaps.length > 4 ? ` и ещё ${gaps.length - 4}` : ''}.`;
  return known === PAIRS.length ? 'Вся таблица закрыта. Возвращайтесь к ней раз в неделю, чтобы не забылась.' : `Пробелов нет. Уверенно вы знаете ${known} из ${PAIRS.length} пар.`;
};

const COLUMN = ['единицах', 'десятках', 'сотнях', 'тысячах'];
/** в каком столбике чаще ошибаются и на сколько: пять — это верхняя косточка */
export const lookAdvice = (answers: readonly Answer[]): string => {
  const bad = answers.filter((a) => !a.ok && a.given !== null); if (!bad.length) return answers.length ? 'Ни одной ошибки.' : '';
  const by = [0, 0, 0, 0]; let five = 0;
  for (const { problem: { answer }, given } of bad) for (let p = 0, a = answer, g = given!; p < 4; p++, a = Math.floor(a / 10), g = Math.floor(g / 10)) if (a % 10 !== g % 10) { by[p]!++; if (Math.abs(a % 10 - g % 10) === 5) five++; }
  if (five * 2 >= bad.length) return 'Чаще всего теряется верхняя косточка. Она опущена к планке — значит, в столбике есть пять.';
  const worst = by.indexOf(Math.max(...by));
  return bad.length > 1 && by[worst]! * 2 > bad.length ? `Чаще всего ошибка в ${COLUMN[worst]}. Задержите взгляд на этом столбике.` : 'Вспоминайте картинку целиком, а потом читайте её слева направо.';
};
