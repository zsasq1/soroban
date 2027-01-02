/* Хранение прогресса: localStorage, серия дней, очки, рекорды, копия в файл */
import type { Amount, Answer, DayStat, FlashLevel, Kind, LessonDraft, LessonStage, LookLevel, Mode, Ops, Progress, RuleStat, SessionReport, SessionResult, SignChoice, Store, Tongue } from './types.ts';
import { LESSONS, kyuAfter } from './course.ts';
import { advice, lookAdvice, tableAdvice } from './adaptive.ts';
import { opsLearned, pairOf } from './tasks.ts';
import { plural, sec } from './ui.ts';

/** Ключ сменился вместе со второй частью: прежняя версия сайта, оставшаяся в соседней вкладке, не понимает уроков после 30-го и стёрла бы прогресс.
 *  Прежний прогресс берём один раз и не трогаем. Появится третья часть — снова новый ключ */
export const KEY = 'soroban2', OLD = 'soroban';
export const BROKEN = 'soroban-broken';
export const MAX_FILE = 2 * 1024 * 1024;
export const TOO_BIG = 'Файл слишком большой: копия прогресса занимает меньше 2 МБ.';
const SITE = 'Соробан', MAX_DAYS = 400, MAX_MS = 60_000, /** двузначное на двузначное в уме бывает дольше минуты */ LONG = 300_000, PASS = 0.9;

/** timed — сколько ответов вошло в ms. Вспышки и чтение чисел сюда не входят: их время не про скорость счёта */
export interface Day extends DayStat { timed?: number }
/** Поля сверх общих договорённостей, нужны только «Сегодня» и серии */
export interface Saved extends Progress {
  days: Day[];
  /** день, когда сдан последний новый урок */
  lessonDay: string | null;
  /** сколько дней текущей серии уже не помещается в историю */
  older: number;
}
export const empty = (): Saved => ({
  v: 1, done: 0, draft: null, rules: {}, skills: {}, table: {}, days: [], points: 0, flash: { '+': null, '±': null }, look: null, records: { flash: {}, examples: {}, streak: 0 },
  lastAvg: {}, warmupDay: null, trainDay: null, tableDay: null, settings: { motion: true, installSeen: false, setup: { amount: 10, signs: '±', ops: '+-', voice: false, tongue: 'ru' } }, lessonDay: null, older: 0,
});

/* ---------- Даты: только строки «2027-01-31», поэтому перевод часов ничего не сдвигает ---------- */
export const localDate = (d: Date): string => `${String(d.getFullYear()).padStart(4, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const shift = (date: string, by: number): string => new Date(Date.parse(date) + by * 864e5).toISOString().slice(0, 10);
/** 0 — понедельник */
export const weekday = (date: string): number => (new Date(date).getUTCDay() + 6) % 7;
const isDate = (x: unknown): x is string => typeof x === 'string' && /^[12]\d{3}-\d\d-\d\d$/.test(x) && !Number.isNaN(Date.parse(x)) && shift(x, 0) === x;

/** Идём от сегодня назад. В каждой неделе прощаем один пропуск, на втором серия кончается.
 *  whole — серия дошла до начала истории */
const run = (days: readonly DayStat[], today: string): { n: number; whole: boolean } => {
  const on = new Set(days.map((d) => d.date)), first = days[0]?.date, forgiven = new Set<string>();
  /* после перелёта на запад последний подход может оказаться «завтра» */
  let d = on.has(shift(today, 1)) ? shift(today, 1) : on.has(today) ? today : shift(today, -1), n = 0;
  for (; first && d >= first; d = shift(d, -1)) {
    if (on.has(d)) { n++; continue; }
    const week = shift(d, -weekday(d)); if (forgiven.has(week)) return { n, whole: false };
    forgiven.add(week);
  }
  return { n, whole: n > 0 };
};

/* ---------- Проверка данных ---------- */
type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj | null => x !== null && typeof x === 'object' && !Array.isArray(x) ? x as Obj : null;
const within = (x: unknown, min: number, max: number): x is number => typeof x === 'number' && x >= min && x <= max;
const int = (x: unknown, min: number, max: number): x is number => within(x, min, max) && Number.isInteger(x);
const BIG = 1e9, RULE = /^(direct|five|ten|mixed|chain)[+-][1-9]$/, AVG = /^[a-z]+:(10|20|50|time):[-+±*/%]{1,5}(:\d\d?)?$/, OPS = /^(?=.)\+?-?\*?\/?%?$/, TOPIC = /^(3[1-9]|[45]\d|60)$/, PAIR = /^([2-9])([2-9])$/;
const isAmount = (x: unknown): x is Amount => x === 10 || x === 20 || x === 50 || x === 'time';
const isSigns = (x: unknown): x is SignChoice => x === '+' || x === '±';
const STAGES: readonly LessonStage[] = ['show', 'image', 'hands', 'fade', 'test', 'fix'];

/** Собирает прогресс заново из проверенных полей; лишнее отбрасывает. bad — названия испорченных частей */
const check = (x: Obj): { data: Saved; bad: string[] } => {
  const p = empty(), lost = new Set<string>();
  const need = <T>(name: string, ok: boolean, set: () => T): void => { if (ok) set(); else lost.add(name); };
  /** каждую запись словаря проверяем отдельно: плохая не тянет за собой хорошие */
  const dict = (name: string, v: unknown, key: RegExp, good: (x: unknown) => boolean, put: (k: string, x: never) => void): void => {
    const o = obj(v); if (!o) { lost.add(name); return; }
    for (const [k, y] of Object.entries(o)) need(name, key.test(k) && good(y), () => put(k, y as never));
  };
  need('уроки', int(x.done, 0, LESSONS.length), () => p.done = x.done as number);
  need('очки', int(x.points, 0, BIG), () => p.points = x.points as number);
  if (x.draft !== null) {
    const d = obj(x.draft) ?? {};
    need('незаконченный урок', int(d.n, 1, Math.min(p.done + 1, LESSONS.length)) && STAGES.includes(d.stage as LessonStage) && ['step', 'ok', 'bad', 'fade'].every((k) => int(d[k], 0, BIG)),
      () => p.draft = { n: d.n, stage: d.stage, step: d.step, ok: d.ok, bad: d.bad, fade: d.fade } as LessonDraft);
  }
  const stat = (y: unknown): boolean => { const r = obj(y); return !!r && int(r.ok, 0, BIG) && int(r.bad, 0, BIG) && within(r.ms, 0, LONG) && Array.isArray(r.last) && r.last.length <= 20 && r.last.every((b) => b === 0 || b === 1); };
  const into = (to: Partial<Record<string, RuleStat>>) => (k: string, { ok, bad, last, ms }: RuleStat): void => { to[k] = { ok, bad, last: [...last], ms }; };
  dict('приёмы', x.rules, RULE, stat, into(p.rules));
  // этих частей нет в прогрессе, записанном до второй части
  if (x.skills !== undefined) dict('темы', x.skills, TOPIC, stat, into(p.skills));
  if (x.table !== undefined) dict('таблица', x.table, PAIR, stat, (k: string, s: RuleStat) => { if (k[0]! <= k[1]!) into(p.table)(k, s); });
  if (Array.isArray(x.days)) {
    const by = new Map<string, Day>();
    for (const y of x.days as unknown[]) {
      const d = obj(y) ?? {};
      need('дни', isDate(d.date) && !by.has(d.date) && int(d.all, 0, BIG) && int(d.ok, 0, d.all) && int(d.sessions, 1, BIG) && (d.timed === undefined || int(d.timed, 0, d.all)) && within(d.ms, 0, d.all * MAX_MS), () => {
        const { date, ok, all, ms, sessions, timed } = d as unknown as Day; by.set(date, { date, ok, all, ms, sessions, ...(timed === undefined ? {} : { timed }) });
      });
    }
    p.days = [...by.values()].sort((a, b) => a.date < b.date ? -1 : 1).slice(-MAX_DAYS);
  } else lost.add('дни');
  const fl = obj(x.flash);
  for (const s of ['+', '±'] as const) {
    const l = obj(fl?.[s]);
    if (!fl || fl[s] !== null) need('вспышки', !!l && within(l.ms, 1, MAX_MS) && int(l.count, 1, 1000) && int(l.digits, 1, 9) && int(l.ups, 0, BIG) && int(l.fails, 0, BIG),
      () => { const { ms, count, digits, ups, fails } = l as unknown as FlashLevel; p.flash[s] = { ms, count, digits, ups, fails }; });
  }
  // образов нет в прогрессе, записанном до них
  if (x.look !== undefined && x.look !== null) { const l = obj(x.look); need('образы', !!l && within(l.ms, 1, MAX_MS) && int(l.digits, 1, 4) && int(l.ups, 0, BIG) && int(l.fails, 0, BIG), () => { const { digits, ms, ups, fails } = l as unknown as LookLevel; p.look = { digits, ms, ups, fails }; }); }
  const rec = obj(x.records) ?? {}, time = (y: unknown): boolean => within(y, 1, LONG);
  dict('рекорды', rec.flash, /^[1-9]\d{0,2}(:[2-4])?$/, time, (k, y) => p.records.flash[k] = y);
  dict('рекорды', rec.examples, /^(10|20|50|time)x?(:\d\d?)?$/, time, (k, y) => p.records.examples[k] = y);
  need('рекорды', int(rec.streak, 0, BIG), () => p.records.streak = rec.streak as number);
  dict('прошлые подходы', x.lastAvg, AVG, (y) => within(y, 0, LONG), (k, y) => p.lastAvg[k] = y);
  for (const k of ['warmupDay', 'trainDay', 'tableDay', 'lessonDay'] as const) if (x[k] !== null && x[k] !== undefined) need('дни', isDate(x[k]), () => p[k] = x[k] as string);
  if (x.older !== undefined) need('дни', int(x.older, 0, BIG), () => p.older = x.older as number);
  const s = obj(x.settings) ?? {}, setup = obj(s.setup) ?? {};
  need('настройки', typeof s.motion === 'boolean', () => p.settings.motion = s.motion as boolean);
  need('настройки', typeof s.installSeen === 'boolean', () => p.settings.installSeen = s.installSeen as boolean);
  need('настройки', isAmount(setup.amount), () => p.settings.setup.amount = setup.amount as Amount);
  need('настройки', isSigns(setup.signs), () => p.settings.setup.signs = setup.signs as SignChoice);
  if (setup.ops === undefined) p.settings.setup.ops = p.settings.setup.signs === '+' ? '+' : '+-';
  else need('настройки', typeof setup.ops === 'string' && OPS.test(setup.ops), () => p.settings.setup.ops = setup.ops as Ops);
  if (setup.voice !== undefined) need('настройки', typeof setup.voice === 'boolean', () => p.settings.setup.voice = setup.voice as boolean);
  if (setup.tongue !== undefined) need('настройки', setup.tongue === 'ru' || setup.tongue === 'uz', () => p.settings.setup.tongue = setup.tongue as Tongue);
  return { data: p, bad: [...lost] };
};
const parse = (text: string): Obj | null => { try { return obj(JSON.parse(text)); } catch { return null; } };

/** Проверить копию, ничего не меняя: «Я» спрашивает подтверждение уже после проверки */
export const readCopy = (text: string): { data: Saved; date: string | null } | { error: string } => {
  if (text.length > MAX_FILE) return { error: TOO_BIG };
  const file = parse(text); if (!file) return { error: 'Файл не читается. Он повреждён, или это не копия прогресса.' };
  const x = obj(file.data); if (file.site !== SITE || !x) return { error: 'Это не копия прогресса «Соробана».' };
  if (typeof x.v === 'number' && x.v > 1) return { error: 'Копия сделана в более новой версии сайта. Закройте сайт, откройте его снова и повторите.' };
  const { data, bad } = check(x);
  if (x.v !== 1 || bad.length) return { error: `Копия повреждена${bad.length ? `, не читается часть: ${bad.join(', ')}` : ''}. Ваш прогресс не изменился.` };
  return { data, date: isDate(file.date) ? file.date : null };
};

/* ---------- Очки ---------- */
/** Верный ответ даёт от 1 до 5 очков по самому трудному приёму в примере:
 *  прямой 1, друзья 5 — 2, друзья 10 — 3, через 5 и 10 — 4, перенос дальше — 5. Клетка таблицы 1, темы второй части 5–7.
 *  Сданный зачёт урока даёт ещё 50. */
const PRICE: Record<Kind, number> = { direct: 1, five: 2, ten: 3, mixed: 4, chain: 5 };
const price = (a: Answer): number => !a.ok ? 0 : a.problem.task ? (a.problem.task.n ? 4 + Math.ceil((a.problem.task.n - 30) / 10) : 1) : Math.max(1, ...a.problem.rules.map((r) => PRICE[r.slice(0, -2) as Kind]));

const capped = (a: Answer): number => Math.min(a.problem.task ? LONG : MAX_MS, Math.max(0, a.ms || 0));
const faster = (ms: number): string => { const s = sec(ms); return s === '0' ? 'Чуть быстрее прошлого рекорда.' : `На ${s} ${s.includes(',') ? 'секунды' : plural(+s, 'секунду', 'секунды', 'секунд')} быстрее прошлого рекорда.`; };

type Disk = Pick<Storage, 'getItem' | 'setItem'>;
const local = (): Disk | null => { try { return globalThis.localStorage ?? null; } catch { return null; } };

export const createStore = (storage?: Disk | null, now: () => Date = () => new Date()): Store => {
  const disk = storage === undefined ? local() : storage, subs = new Set<() => void>(), hit = (): void => { for (const f of [...subs]) f(); };
  const data = empty(), today = (): string => localDate(now());
  /* rev растёт с каждым изменением: по нему видно, чей прогресс новее, если открыты две вкладки */
  let rev = 0, raw: string | null = null, dirty = false, timer: ReturnType<typeof setTimeout> | undefined, seen = today();
  const read = (): string | null => { try { return disk?.getItem(KEY) ?? disk?.getItem(OLD) ?? null; } catch { return null; } };
  const write = (key: string, text: string): boolean => { try { disk?.setItem(key, text); return true; } catch { return false; } };
  const revOf = (x: Obj): number => int(x.rev, 0, Number.MAX_SAFE_INTEGER - 1) ? x.rev : 0;

  raw = read();
  if (raw !== null) {
    const x = parse(raw);
    if (!x || x.v !== 1) write(BROKEN, raw);
    if (x) { Object.assign(data, check(x).data); rev = revOf(x); }
  }

  const flush = (): void => {
    clearTimeout(timer); timer = undefined; if (!dirty) return;
    const text = JSON.stringify({ ...data, rev }); if (write(KEY, text)) { raw = text; dirty = false; }
  };
  /** взять с диска то, что за это время записала другая вкладка */
  const pull = (): boolean => {
    const text = read(); if (text === null || text === raw) return false;
    const x = parse(text); if (!x || revOf(x) <= rev) return false;
    raw = text; rev = revOf(x); dirty = false; Object.assign(data, check(x).data); return true;
  };
  const change = (f: () => void): void => { pull(); f(); rev++; dirty = true; timer ??= setTimeout(flush, 0); hit(); };
  /** вернулись на страницу: мог наступить новый день, а замороженная вкладка не получает событие storage */
  const wake = (): void => { const d = today(), fresh = pull(); if (fresh || d !== seen) { seen = d; hit(); } };

  const page = globalThis as Partial<Pick<Window, 'addEventListener' | 'document'>>;
  page.addEventListener?.('storage', (e) => { if ((e as StorageEvent).key === KEY && pull()) hit(); });
  page.addEventListener?.('pagehide', flush);
  page.addEventListener?.('pageshow', wake);
  page.document?.addEventListener('visibilitychange', () => { if (page.document!.visibilityState === 'hidden') flush(); else wake(); });

  const streak = (): number => { const r = run(data.days, today()); return r.n + (r.whole ? data.older : 0); };

  const bump = (book: Partial<Record<string, RuleStat>>, id: string, ok: boolean, ms: number, pace: number): void => {
    const s = book[id] ??= { ok: 0, bad: 0, last: [], ms: 0 };
    if (ok) s.ok++; else s.bad++;
    s.last = [...s.last, ok ? 1 as const : 0 as const].slice(-20);
    if (pace) s.ms = Math.round(s.ms ? s.ms + (ms - s.ms) * pace : ms);
  };
  const note = (a: Answer, timed: boolean): void => {
    const t = a.problem.task;
    if (t) {
      if (t.n) bump(data.skills, String(t.n), a.ok, capped(a), 0.2);
      // 56 ÷ 8 — та же клетка, что 7 × 8. Время ошибки ничего не говорит о том, помнит ли человек ответ
      else if (t.calc) bump(data.table, t.calc[1] === '×' ? pairOf(t.calc[0], t.calc[2]) : pairOf(a.problem.answer, t.calc[2]), a.ok, capped(a), a.ok ? 0.5 : 0);
      return;
    }
    const hard = a.problem.rules.some((r) => !r.startsWith('direct')), ms = capped(a);
    for (const id of a.problem.rules) {
      if (!a.ok && hard && id.startsWith('direct')) continue;
      bump(data.rules, id, a.ok, ms, timed ? 0.2 : 0);
    }
  };

  const addDay = (r: SessionResult, ok: number): void => {
    const date = today(), timed = r.mode === 'flash' || r.mode === 'look' ? [] : r.answers.filter((a) => a.problem.terms.length > 1);
    let d = data.days.find((x) => x.date === date);
    if (!d) { d = { date, ok: 0, all: 0, ms: 0, sessions: 0, timed: 0 }; data.days = [...data.days, d].sort((a, b) => a.date < b.date ? -1 : 1); }
    d.timed = (d.timed ?? d.all) + timed.length; d.ok += ok; d.all += r.answers.length; d.sessions++;
    d.ms += Math.round(timed.reduce((s, a) => s + capped(a), 0));
    if (data.days.length > MAX_DAYS) {
      const full = streak(); data.days = data.days.slice(-MAX_DAYS);
      const left = run(data.days, date); data.older = left.whole ? full - left.n : 0;
    }
  };

  const record = (r: SessionResult, ok: number, avg: number): string | null => {
    let book: Record<string, number> | null = null, key = '', ms = 0;
    if (r.mode === 'examples' && r.answers.length >= 10 && ok / r.answers.length >= 0.9) { book = data.records.examples; key = r.amount + (/[*/%]/.test(r.ops ?? '') ? 'x' : '') + tail(stageOf(r, data.done)); ms = avg; }
    if (r.mode === 'flash' && r.bestFlash) { book = data.records.flash; key = r.bestFlash.count + tail(r.bestFlash.digits > 1 ? r.bestFlash.digits : 0); ms = r.bestFlash.ms; }
    if (!book || ms <= 0) return null;
    const was = book[key]; if (was !== undefined && ms >= was) return null;
    book[key] = ms; return was === undefined ? null : faster(was - ms);
  };

  return {
    data, streak, today,
    kyu: () => kyuAfter(data.done),
    passLesson(n) {
      let kyu: number | null = null;
      change(() => {
        if (!int(n, 1, Math.min(data.done + 1, LESSONS.length))) return;
        if (data.draft?.n === n) data.draft = null;
        if (n <= data.done) return;
        const was = kyuAfter(data.done); data.done = n; data.lessonDay = today();
        // новое действие само входит в «Примеры», если до этого были выбраны все пройденные
        const { setup } = data.settings, had = opsLearned(n - 1), add = opsLearned(n).filter((o) => !had.includes(o));
        if (add.length && ['+', '-', ...had].every((o) => setup.ops.includes(o))) data.settings = { ...data.settings, setup: { ...setup, ops: [...'+-*/%'].filter((o) => setup.ops.includes(o) || add.includes(o)).join('') } };
        const is = kyuAfter(n); if (is !== was) kyu = is;
      });
      return kyu;
    },
    saveDraft(d) { change(() => { data.draft = d && { ...d }; }); },
    noteAnswer(a) { change(() => note(a, a.problem.terms.length > 1)); },
    setFlash(signs, l) { change(() => { data.flash[signs] = { ...l }; }); },
    setLook(l) { change(() => { data.look = { ...l }; }); },
    setSettings(p) { change(() => { data.settings = { ...data.settings, ...p }; }); },
    finish(r) {
      const all = r.answers.length, ok = r.answers.filter((a) => a.ok).length;
      if (!all) return { ok, all, avgMs: 0, prevAvgMs: null, record: null, points: 0, streak: streak(), advice: 'В этом подходе не было ответов, он не засчитан.' };
      const avgMs = Math.round(r.answers.reduce((s, a) => s + capped(a), 0) / all);
      let report = {} as SessionReport;
      change(() => {
        const key = avgKey(r.mode, r.amount, r.ops === undefined ? r.signs : r.ops === '+-' ? '±' : r.ops, r.lesson ?? stageOf(r, data.done)), prevAvgMs = data.lastAvg[key] ?? null;
        for (const a of r.answers) note(a, r.mode !== 'flash' && a.problem.terms.length > 1);
        addDay(r, ok);
        const points = r.answers.reduce((s, a) => s + price(a), 0) + (r.mode === 'lesson' && ok / all >= PASS ? 50 : 0);
        data.points = Math.min(BIG, data.points + points); if (r.mode !== 'look') data.lastAvg[key] = avgMs;
        if (r.mode === 'warmup') data.warmupDay = today();
        if (r.mode === 'examples' || r.mode === 'flash' || r.mode === 'tasks' || r.mode === 'look') data.trainDay = today();
        if (r.mode === 'table') data.tableDay = today();
        data.records.streak = Math.max(data.records.streak, streak());
        report = { ok, all, avgMs, prevAvgMs, record: record(r, ok, avgMs), points, streak: streak(), advice: r.mode === 'table' ? tableAdvice(data.table) : r.mode === 'look' ? lookAdvice(r.answers) : advice(r.answers, data.rules, (r.mode === 'examples' || r.mode === 'flash') && r.amount !== 'time') };
      });
      return report;
    },
    exportText: () => JSON.stringify({ site: SITE, date: today(), data }, null, 2),
    importText(text) { const r = readCopy(text); if ('error' in r) return r.error; change(() => { Object.assign(data, r.data); }); return null; },
    onchange(f) { subs.add(f); return () => { subs.delete(f); }; },
  };
};
const tail = (n: number): string => n ? `:${n}` : '';
/** После этих уроков задания заметно труднее: длиннее числа и цепочки, новые действия, новые задачи */
const PLAIN = [4, 6, 12, 15, 24, 26, 27, 29, 30], HARD = [31, 35, 40, 46, 52], STORY = [32, 33, 57, 58, 59, 60];
/** С какого урока задания такие, как сейчас. Время сравниваем только внутри одного отрезка: двузначные после однозначных всегда дольше */
const stageOf = ({ mode, ops = '+-*' }: SessionResult, done: number): number => {
  const list = mode === 'tasks' ? STORY : mode === 'examples' || mode === 'warmup' ? [...(/[+-]/.test(ops) ? PLAIN : []), ...(/[*/%]/.test(ops) ? HARD : [])] : [];
  return Math.max(0, ...list.filter((n) => n <= done));
};
/** У зачётов в конце номер урока, у остальных — отрезок курса */
const avgKey = (mode: Mode, amount: Amount, signs: SignChoice | Ops, from: number): string => `${mode}:${amount}:${signs}${tail(from)}`;
