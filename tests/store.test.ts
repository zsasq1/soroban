import test from 'node:test';
import assert from 'node:assert/strict';
import type { Answer, RuleId, SessionResult, Store } from '../src/types.ts';
import { BROKEN, KEY, MAX_FILE, OLD, createStore, empty, readCopy, shift, weekday, type Saved } from '../src/store.ts';
import { makeTask, tableTask } from '../src/tasks.ts';

const disk = (start?: string) => { const m = new Map<string, string>(start === undefined ? [] : [[KEY, start]]); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
const noon = (date: string) => () => new Date(`${date}T12:00:00`);
const tick = () => new Promise((ok) => setTimeout(ok, 5));
const answer = (ok = true, ms = 4000, rules: RuleId[] = ['direct+2', 'five+3'], terms = [4, 3]): Answer => ({ problem: { terms, answer: 7, rules }, given: ok ? 7 : 1, ok, ms });
const set = (n: number, ok = n, ms = 4000): Answer[] => Array.from({ length: n }, (_, i) => answer(i < ok, ms));
const session = (p: Partial<SessionResult> = {}): SessionResult => ({ mode: 'examples', amount: 10, signs: '±', answers: set(10), ...p });
const saved = (s: Store) => s.data as Saved;

/** хранилище, где занимались в дни days, а сегодня today */
const practised = (days: string[], today: string): Store => {
  let now = ''; const s = createStore(disk(), () => noon(now)());
  for (now of days) s.finish(session());
  now = today; return s;
};
const streak = (days: string[], today: string): number => practised(days, today).streak();

/* 2027-01-04 — понедельник */
test('серия: дни подряд, сегодня ещё не занимались', () => {
  assert.equal(weekday('2027-01-04'), 0);
  assert.equal(streak([], '2027-01-08'), 0);
  assert.equal(streak(['2027-01-08'], '2027-01-08'), 1);
  assert.equal(streak(['2027-01-05', '2027-01-06', '2027-01-07'], '2027-01-07'), 3);
  assert.equal(streak(['2027-01-05', '2027-01-06', '2027-01-07'], '2027-01-08'), 3);
  assert.equal(streak(['2027-01-07', '2027-01-07'], '2027-01-07'), 1, 'два подхода в день — один день');
});
test('серия: один пропуск в неделю прощается и не считается днём', () => {
  assert.equal(streak(['2027-01-04', '2027-01-06', '2027-01-07'], '2027-01-07'), 3);
  assert.equal(streak(['2027-01-04', '2027-01-05', '2027-01-06'], '2027-01-08'), 3, 'вчера пропустили, сегодня ещё не занимались');
});
test('серия: два пропуска в одной неделе обрывают', () => {
  assert.equal(streak(['2027-01-04', '2027-01-05', '2027-01-08'], '2027-01-08'), 1);
  assert.equal(streak(['2027-01-04', '2027-01-05', '2027-01-06'], '2027-01-09'), 0);
  assert.equal(streak(['2027-01-04', '2027-01-06', '2027-01-08'], '2027-01-08'), 2, 'пн и ср, ср и пт: прощён только последний');
});
test('серия: граница недель — воскресенье и понедельник прощаются оба', () => {
  assert.equal(streak(['2027-01-08', '2027-01-09', '2027-01-12'], '2027-01-12'), 3);
  assert.equal(streak(['2027-01-09', '2027-01-12'], '2027-01-14'), 1, 'пн и ср — одна неделя, остаётся один вторник');
  assert.equal(streak(['2027-01-08', '2027-01-11'], '2027-01-11'), 1, 'сб и вс — одна неделя');
});
test('серия: через Новый год', () => assert.equal(streak(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'], '2027-01-02'), 4));

const inZone = (tz: string, f: () => void) => { const was = process.env.TZ; process.env.TZ = tz; try { f(); } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; } };
test('серия: перевод часов весной и осенью, поздний вечер и раннее утро', () => {
  for (const [tz, month, days] of [['Europe/Berlin', 2, [27, 28, 29]], ['Europe/Berlin', 9, [30, 31, 32]], ['America/New_York', 2, [13, 14, 15]]] as const) inZone(tz, () => {
    for (const hour of [0, 2, 23]) {
      let now = new Date(0); const s = createStore(disk(), () => now);
      for (const d of days) { now = new Date(2027, month, d, hour, 30); s.finish(session()); }
      assert.equal(s.streak(), 3, `${tz} ${month} ${hour}`);
    }
  });
});
test('серия: перелёт на запад и на восток не обрывает', () => {
  let now = new Date(0); const s = createStore(disk(), () => now);
  inZone('Asia/Tokyo', () => { for (const t of ['2027-01-05T03:00Z', '2027-01-06T03:00Z', '2027-01-07T03:00Z']) { now = new Date(t); s.finish(session()); } assert.equal(s.streak(), 3); });
  inZone('America/Los_Angeles', () => { now = new Date('2027-01-07T05:00Z'); assert.equal(s.today(), '2027-01-06'); assert.equal(s.streak(), 3); s.finish(session()); assert.equal(s.streak(), 3); });
  inZone('Pacific/Auckland', () => { now = new Date('2027-01-08T20:00Z'); assert.equal(s.today(), '2027-01-09'); assert.equal(s.streak(), 3); });
  assert.deepEqual(s.data.days.map((d) => d.date), ['2027-01-05', '2027-01-06', '2027-01-07']);
});
test('серия: история не длиннее 400 дней, а серия и её рекорд считаются дальше', () => {
  const start = '2027-01-04', days = Array.from({ length: 450 }, (_, i) => shift(start, i)), s = practised(days, days[449]!);
  assert.equal(s.data.days.length, 400); assert.equal(s.data.days[0]!.date, days[50]);
  assert.equal(s.streak(), 450); assert.equal(s.data.records.streak, 450);
  const later = createStore(disk(JSON.stringify(s.data)), noon(shift(start, 470)));
  assert.equal(later.streak(), 0); later.finish(session());
  assert.equal(later.streak(), 1); assert.equal(later.data.records.streak, 450);
});

test('приёмы: верный ответ всем, ошибка не засчитывается прямым, если были другие', () => {
  const s = createStore(null, noon('2027-01-04'));
  s.noteAnswer(answer(true)); s.noteAnswer(answer(false)); s.noteAnswer(answer(false, 4000, ['direct+2']));
  const r = s.data.rules; assert.deepEqual([r['direct+2']!.ok, r['direct+2']!.bad, r['five+3']!.ok, r['five+3']!.bad], [1, 1, 1, 1]);
  assert.deepEqual(r['direct+2']!.last, [1, 0]);
  for (let i = 0; i < 30; i++) s.noteAnswer(answer(i > 25));
  assert.equal(r['five+3']!.last.length, 20); assert.deepEqual(r['five+3']!.last.slice(-5), [0, 1, 1, 1, 1]);
  assert.equal(s.data.days.length, 0, 'упражнения урока днём не считаются');
});
test('подход: день, время не больше минуты, прошлое среднее, отметки', () => {
  const s = createStore(null, noon('2027-01-04'));
  const a = s.finish(session({ answers: [answer(true, 500_000), ...set(9, 9, 4000)] }));
  assert.deepEqual([a.ok, a.all, a.avgMs, a.prevAvgMs, a.streak], [10, 10, 9600, null, 1]);
  assert.equal(s.finish(session()).prevAvgMs, 9600);
  assert.equal(s.finish(session({ amount: 20 })).prevAvgMs, null, 'другое количество — другой подход');
  assert.equal(s.finish(session({ signs: '+' })).prevAvgMs, null);
  assert.deepEqual([s.data.trainDay, s.data.warmupDay], ['2027-01-04', null]);
  s.finish(session({ mode: 'warmup' })); assert.equal(s.data.warmupDay, '2027-01-04');
  const d = saved(s).days[0]!; assert.deepEqual([d.sessions, d.all, d.ok, d.timed], [5, 50, 50, 50]);
  s.finish(session({ mode: 'flash' })); assert.deepEqual([d.all, d.timed], [60, 50], 'время вспышек в скорость счёта не входит');
});
test('подход без ответов не засчитывается', () => {
  const s = createStore(null, noon('2027-01-04')), r = s.finish(session({ answers: [] }));
  assert.deepEqual([r.all, r.avgMs, r.streak, s.data.days.length, s.data.trainDay], [0, 0, 0, 0, null]);
});
test('очки: по самому трудному приёму, зачёт урока +50', () => {
  const s = createStore(null, noon('2027-01-04')), one = (...rules: RuleId[]) => s.finish(session({ answers: [answer(true, 4000, rules)] })).points;
  assert.deepEqual([one(), one('direct+1'), one('five-4', 'direct+1'), one('ten+9'), one('mixed+6'), one('chain+1', 'ten+1')], [1, 1, 2, 3, 4, 5]);
  assert.equal(s.finish(session({ answers: [answer(false)] })).points, 0);
  assert.equal(s.data.points, 16);
  assert.equal(s.finish(session({ mode: 'lesson', lesson: 7 })).points, 70);
  assert.equal(s.finish(session({ mode: 'lesson', lesson: 7, answers: set(10, 8) })).points, 16, 'зачёт не сдан');
});
test('рекорды примеров: от 90% и от 10 ответов, первый рекордом не называем', () => {
  const s = createStore(null, noon('2027-01-04'));
  assert.equal(s.finish(session({ answers: set(9, 9, 1000) })).record, null); assert.equal(s.data.records.examples['10'], undefined);
  assert.equal(s.finish(session({ answers: set(10, 8, 1000) })).record, null); assert.equal(s.data.records.examples['10'], undefined);
  assert.equal(s.finish(session({ answers: set(10, 9, 4800) })).record, null); assert.equal(s.data.records.examples['10'], 4800);
  assert.equal(s.finish(session({ answers: set(10, 10, 4200) })).record, 'На 0,6 секунды быстрее прошлого рекорда.');
  assert.equal(s.finish(session({ answers: set(10, 10, 4200) })).record, null, 'повтор — не рекорд');
  assert.equal(s.finish(session({ answers: set(10, 10, 4180) })).record, 'Чуть быстрее прошлого рекорда.');
  assert.equal(s.finish(session({ answers: set(10, 10, 3180) })).record, 'На 1 секунду быстрее прошлого рекорда.');
  assert.equal(s.finish(session({ mode: 'warmup', answers: set(10, 10, 100) })).record, null); assert.equal(s.data.records.examples['10'], 3180);
});
test('рекорды вспышек: самый быстрый показ для своего числа чисел', () => {
  const s = createStore(null, noon('2027-01-04')), go = (ms: number, count: number) => s.finish(session({ mode: 'flash', bestFlash: { ms, count, digits: 1, ups: 0, fails: 0 } })).record;
  assert.deepEqual([go(1800, 5), go(1600, 5), go(1400, 6), go(1700, 5)], [null, 'На 0,2 секунды быстрее прошлого рекорда.', null, null]);
  assert.deepEqual(s.data.records.flash, { 5: 1600, 6: 1400 });
  assert.equal(s.finish(session({ mode: 'flash', bestFlash: null })).record, null);
  const two = (ms: number) => s.finish(session({ mode: 'flash', bestFlash: { ms, count: 5, digits: 2, ups: 0, fails: 0 } })).record;
  assert.deepEqual([two(3000), two(2800)], [null, 'На 0,2 секунды быстрее прошлого рекорда.'], 'у двузначных свои рекорды');
  assert.deepEqual(s.data.records.flash, { 5: 1600, 6: 1400, '5:2': 2800 }); assert.deepEqual(readCopy(s.exportText()), { data: s.data, date: '2027-01-04' });
});

test('время сравнивается только с такими же примерами', () => {
  const s = createStore(null, noon('2027-01-04')), go = (ms: number, more: Partial<SessionResult> = {}) => { const r = s.finish(session({ answers: set(10, 10, ms), ops: '+-', ...more })); return [r.prevAvgMs, r.record !== null]; }, to = (n: number) => { while (s.data.done < n) s.passLesson(s.data.done + 1); };
  to(5); assert.deepEqual([go(2000), go(1800)], [[null, false], [2000, true]]);
  to(6); assert.deepEqual([go(7000), go(6000)], [[null, false], [7000, true]], 'появились двузначные');
  to(7); assert.deepEqual(go(5000), [6000, true], 'числа те же — сравниваем дальше');
  to(30); go(20000); assert.deepEqual([go(9000, { ops: '*' }), go(8000, { ops: '*' })], [[null, false], [9000, true]]);
  to(31); assert.deepEqual(go(19000), [20000, true]); assert.deepEqual(go(15000, { ops: '*' }), [null, false], 'умножение вышло за таблицу');
  assert.deepEqual(s.data.records.examples, { '10:4': 1800, '10:6': 5000, '10:30': 19000, '10x': 8000, '10x:31': 15000 });
  assert.deepEqual(go(3000, { mode: 'warmup' }), [null, false]); assert.deepEqual(go(2500, { mode: 'warmup' }), [3000, false]);
  assert.deepEqual(readCopy(s.exportText()), { data: s.data, date: '2027-01-04' });
});

test('пройденные действия сами входят в «Примеры», но суженный выбор не меняется', () => {
  const run = (ops: string) => { const s = createStore(null, noon('2027-01-04')), at: string[] = []; s.setSettings({ setup: { ...s.data.settings.setup, ops } }); for (let n = 1; n <= 60; n++) { s.passLesson(n); if (at.at(-1) !== s.data.settings.setup.ops) at.push(s.data.settings.setup.ops); } return at; };
  assert.deepEqual(run('+-'), ['+-', '+-*', '+-*/', '+-*/%']); assert.deepEqual(run('+-*'), ['+-*', '+-*/', '+-*/%']);
  for (const ops of ['+', '-', '*', '+*']) assert.deepEqual(run(ops), [ops]);
  const s = createStore(null, noon('2027-01-04')); for (let n = 1; n <= 31; n++) s.passLesson(n);
  s.setSettings({ setup: { ...s.data.settings.setup, ops: '+-' } }); s.passLesson(31); assert.equal(s.data.settings.setup.ops, '+-', 'повтор сданного урока ничего не меняет');
  for (let n = 32; n <= 35; n++) s.passLesson(n); assert.equal(s.data.settings.setup.ops, '+-', 'умножение убрали — деление не навязываем');
});

test('уроки: только по порядку, черновик чистится, кю — когда блок закрыт впервые', () => {
  const s = createStore(null, noon('2027-01-04')), draft = (n: number) => s.saveDraft({ n, stage: 'hands', step: 3, ok: 1, bad: 0, fade: 0 });
  assert.equal(s.passLesson(2), null); assert.equal(s.data.done, 0); assert.equal(s.kyu(), null);
  for (const bad of [0, -1, 1.5, NaN, 31]) { s.passLesson(bad); assert.equal(s.data.done, 0); }
  draft(1); assert.equal(s.passLesson(1), null); assert.equal(s.data.draft, null); assert.equal(saved(s).lessonDay, '2027-01-04');
  s.passLesson(2); assert.equal(s.passLesson(3), 10); assert.equal(s.kyu(), 10);
  assert.equal(s.passLesson(3), null, 'повтор кю не выдаёт'); assert.equal(s.data.done, 3);
  draft(4); s.passLesson(1); assert.equal(saved(s).draft?.n, 4, 'повтор старого урока не стирает начатый новый');
  const levels: Record<number, number> = {}; for (let n = 4; n <= 60; n++) { const k = s.passLesson(n); if (k !== null) levels[n] = k; }
  assert.deepEqual(levels, { 6: 9, 11: 8, 19: 7, 23: 6, 30: 5, 34: 4, 39: 3, 45: 2, 51: 1, 56: 0, 60: -1 }, 'последние два — даны');
  assert.equal(s.kyu(), -1); assert.equal(s.passLesson(61), null); assert.equal(s.data.done, 60);
});

const rich = (): Store => {
  const s = practised(['2027-01-04', '2027-01-05', '2027-01-07'], '2027-01-07');
  for (let n = 1; n <= 7; n++) s.passLesson(n);
  s.finish(session({ mode: 'flash', amount: 'time', bestFlash: { ms: 1600, count: 5, digits: 1, ups: 1, fails: 0 } })); s.finish(session({ mode: 'lesson', lesson: 7 }));
  s.setFlash('+', { ms: 1400, count: 6, digits: 1, ups: 3, fails: 0 }); s.saveDraft({ n: 8, stage: 'fade', step: 2, ok: 3, bad: 1, fade: 2 }); s.setSettings({ motion: false, setup: { amount: 50, signs: '+', ops: '+*', voice: true, tongue: 'uz' } }); s.setLook({ digits: 3, ms: 900, ups: 1, fails: 0 });
  return s;
};
test('запись: одна за ход событий, читается обратно без потерь', async () => {
  const d = disk(); let writes = 0; const s = createStore({ getItem: d.getItem, setItem: (k, v) => { writes++; d.setItem(k, v); } }, noon('2027-01-04'));
  s.finish(session()); s.passLesson(1); s.setSettings({ motion: false }); assert.equal(writes, 0); await tick(); assert.equal(writes, 1);
  assert.deepEqual(createStore(d, noon('2027-01-04')).data, s.data); assert.equal(JSON.parse(d.m.get(KEY)!).v, 1);
});
test('починка: испорченная часть не уничтожает остальное', () => {
  const good = JSON.parse(JSON.stringify(rich().data)) as Saved;
  const fix = (change: (x: any) => void): Saved => { const x = structuredClone(good); change(x); return createStore(disk(JSON.stringify(x)), noon('2027-01-07')).data as Saved; };
  const same = (got: Saved, ...except: (keyof Saved)[]) => { for (const k of Object.keys(good) as (keyof Saved)[]) if (!except.includes(k)) assert.deepEqual(got[k], good[k], k); };
  same(fix(() => {}));
  let p = fix((x) => { x.points = -5; }); assert.equal(p.points, 0); same(p, 'points');
  p = fix((x) => { x.done = 'семь'; x.draft = null; }); assert.equal(p.done, 0); same(p, 'done', 'draft');
  p = fix((x) => { x.draft.stage = '<b>'; }); assert.equal(p.draft, null); same(p, 'draft');
  p = fix((x) => { x.rules['five+3'].last = [2]; x.rules['<img>'] = x.rules['direct+2']; }); assert.deepEqual(Object.keys(p.rules), ['direct+2']); same(p, 'rules');
  p = fix((x) => { x.days[1].date = '2027-02-31'; x.days.push(null, { ...x.days[0] }); }); assert.deepEqual(p.days, [good.days[0], good.days[2]]); same(p, 'days');
  p = fix((x) => { x.days = {}; }); assert.deepEqual(p.days, []); same(p, 'days');
  p = fix((x) => { x.flash['+'].ms = null; }); assert.deepEqual(p.flash, { '+': null, '±': null }); same(p, 'flash');
  p = fix((x) => { x.records.flash['5'] = -1; }); assert.deepEqual(p.records, { ...good.records, flash: {} }); same(p, 'records');
  p = fix((x) => { x.settings.setup = 7; }); assert.deepEqual(p.settings, { ...good.settings, setup: { amount: 10, signs: '±', ops: '+-', voice: false, tongue: 'ru' } }); same(p, 'settings');
  p = fix((x) => { x.settings.setup.ops = '*+'; }); assert.equal(p.settings.setup.ops, '+-', 'знаки только по порядку');
  p = fix((x) => { x.skills = { 31: x.rules['five+3'], 30: x.rules['five+3'], 61: 1 }; x.table = { 78: x.rules['five+3'], 87: x.rules['five+3'], 19: 2 }; }); assert.deepEqual([Object.keys(p.skills), Object.keys(p.table)], [['31'], ['78']]); same(p, 'skills', 'table');
  p = fix((x) => { x.lastAvg = null; x.warmupDay = 5; x.extra = 1; }); assert.deepEqual(p.lastAvg, {}); assert.equal(p.warmupDay, null); assert.ok(!('extra' in p)); same(p, 'lastAvg', 'warmupDay');
  for (const k of Object.keys(good)) fix((x) => { delete x[k]; });
});
test('нечитаемые данные сохраняются под отдельным ключом', () => {
  for (const text of ['{"v":1,', 'null', '[]', '""']) { const d = disk(text), s = createStore(d, noon('2027-01-04')); assert.deepEqual(s.data, empty()); assert.equal(d.m.get(BROKEN), text); }
  const d = disk(JSON.stringify(empty())); createStore(d); assert.equal(d.m.has(BROKEN), false);
});

test('копия: сохранить и загрузить — то же самое', () => {
  const a = rich(), text = a.exportText(), b = createStore(null, noon('2027-01-07')); b.finish(session({ answers: set(3) }));
  assert.match(text, /^\{\n/); assert.equal(JSON.parse(text).site, 'Соробан'); assert.equal(JSON.parse(text).date, '2027-01-07');
  let hits = 0; b.onchange(() => hits++); assert.equal(b.importText(text), null); assert.equal(hits, 1);
  assert.deepEqual(b.data, a.data); assert.equal(b.streak(), a.streak()); assert.equal(b.exportText(), text);
});
test('копия: отказы понятны и ничего не меняют', () => {
  const a = rich(), was = a.exportText(), bad = (change: (x: any) => void): string => { const x = JSON.parse(was); change(x); return JSON.stringify(x); };
  const cases: [string, RegExp][] = [
    ['', /не читается/], ['{"site":', /не читается/], ['[1]', /не читается/], ['null', /не читается/], ['{"name":"chess"}', /не копия прогресса/],
    [bad((x) => { x.site = 'Шахматы'; }), /не копия прогресса/], [bad((x) => { x.data = null; }), /не копия прогресса/],
    [bad((x) => { x.data.v = 2; }), /более новой версии/], [bad((x) => { delete x.data.v; }), /повреждена/],
    [bad((x) => { x.data.points = -1; }), /очки/], [bad((x) => { x.data.points = 1e300; }), /очки/], [bad((x) => { x.data.done = 99; }), /уроки/], [bad((x) => { x.data.days[0].ok = 1e9; }), /дни/],
    [bad((x) => { x.data.rules['five+3'].ms = -4; }), /приёмы/], [bad((x) => { x.data.records.flash['5'] = '<b>1</b>'; }), /рекорды/], [bad((x) => { delete x.data.settings; }), /настройки/],
    [' '.repeat(MAX_FILE + 1), /большой/],
  ];
  for (const [text, why] of cases) { const r = a.importText(text); assert.match(r ?? '', why); assert.equal(a.exportText(), was); }
});
test('копия: лишние поля отбрасываются, прототип не портится', () => {
  const x = JSON.parse(rich().exportText()); x.data.evil = '<script>'; x.data.days[0].evil = 1; x.data.records.evil = 1;
  const r = readCopy(JSON.stringify(x).replace('"lastAvg":{', '"lastAvg":{"__proto__":5,'));
  assert.ok('error' in r, 'чужой ключ в словаре — порча'); const c = readCopy(JSON.stringify(x)); assert.ok('data' in c);
  assert.ok(!JSON.stringify(c.data).includes('evil')); assert.deepEqual(c.data, rich().data);
});

test('запрет хранилища: всё работает в памяти', async () => {
  const no = () => { throw new DOMException('нельзя', 'SecurityError'); };
  for (const d of [null, { getItem: no, setItem: no }, { getItem: () => null, setItem: no }]) {
    const s = createStore(d, noon('2027-01-04')); s.passLesson(1); s.finish(session()); await tick(); assert.equal(s.data.done, 1); assert.equal(s.streak(), 1);
  }
  const was = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: no });
  try { createStore().passLesson(1); } finally { if (was) Object.defineProperty(globalThis, 'localStorage', was); else delete (globalThis as { localStorage?: unknown }).localStorage; }
});

/** страница с событиями окна и документа */
const withPage = async (f: (fire: (type: string, x?: object) => void, doc: { visibilityState: string }) => Promise<void> | void) => {
  const on: Record<string, ((e: unknown) => void)[]> = {}, add = (t: string, g: (e: unknown) => void) => { (on[t] ??= []).push(g); }, doc = { visibilityState: 'visible', addEventListener: add }, g = globalThis as Record<string, unknown>;
  const was = [g.addEventListener, g.document]; g.addEventListener = add; g.document = doc;
  try { await f((t, x = {}) => on[t]?.forEach((h) => h({ type: t, ...x })), doc); } finally { [g.addEventListener, g.document] = was; }
};
test('уход со страницы сбрасывает запись на диск сразу', () => withPage((fire, doc) => {
  const d = disk(), s = createStore(d, noon('2027-01-04'));
  s.passLesson(1); fire('pagehide'); assert.equal(JSON.parse(d.m.get(KEY)!).done, 1);
  s.passLesson(2); doc.visibilityState = 'hidden'; fire('visibilitychange'); assert.equal(JSON.parse(d.m.get(KEY)!).done, 2);
}));
test('две вкладки: новое подхватывается, старое не затирает', () => withPage(async (fire) => {
  const d = disk(), a = createStore(d, noon('2027-01-04')), b = createStore(d, noon('2027-01-04')); let hits = 0; b.onchange(() => hits++);
  const old = d.m.get(KEY); a.passLesson(1); a.finish(session()); await tick(); fire('storage', { key: KEY }); assert.equal(b.data.done, 1); assert.equal(hits, 1); assert.equal(b.data.days.length, 1);
  a.passLesson(2); await tick(); b.finish(session()); await tick(); assert.deepEqual([b.data.done, b.data.days[0]!.sessions], [2, 2], 'вкладка не получила события, но перед записью прочла диск');
  const fresh = d.m.get(KEY)!; d.m.set(KEY, old ?? JSON.stringify({ ...empty(), rev: 1 })); fire('storage', { key: KEY }); assert.equal(b.data.done, 2, 'старое не берём');
  d.m.set(KEY, '{'); fire('storage', { key: KEY }); assert.equal(b.data.done, 2); b.setSettings({ motion: false }); await tick(); assert.equal(JSON.parse(d.m.get(KEY)!).done, JSON.parse(fresh).done);
  d.m.delete(KEY); fire('storage', { key: null }); assert.equal(b.data.done, 2);
}));
test('копия, загруженная в одной вкладке, видна в другой', () => withPage(async (fire) => {
  const d = disk(), a = createStore(d, noon('2027-01-04')), b = createStore(d, noon('2027-01-04'));
  for (let n = 1; n < 6; n++) a.passLesson(n); await tick(); fire('storage', { key: KEY }); assert.equal(b.data.done, 5);
  assert.equal(b.importText(createStore(null, noon('2027-01-04')).exportText()), null); await tick(); fire('storage', { key: KEY }); assert.equal(a.data.done, 0);
}));
test('новый день, пока вкладка спала: экраны перерисовываются', () => withPage((fire) => {
  let now = '2027-01-04'; const s = createStore(disk(), () => noon(now)()); let hits = 0; s.onchange(() => hits++);
  fire('visibilitychange'); assert.equal(hits, 0); now = '2027-01-05'; fire('visibilitychange'); assert.equal(hits, 1);
}));

/* ---------- Вторая часть ---------- */

test('прогресс и копия, записанные до второй части, читаются целиком', () => {
  const now = JSON.parse(JSON.stringify(rich().data)), old = structuredClone(now);
  delete old.skills; delete old.table; delete old.tableDay; delete old.settings.setup.ops; delete old.look; delete old.settings.setup.voice; delete old.settings.setup.tongue;
  const want = (signs: '+' | '±') => ({ ...now, look: null, skills: {}, table: {}, tableDay: null, settings: { ...now.settings, setup: { ...now.settings.setup, signs, ops: signs === '+' ? '+' : '+-', voice: false, tongue: 'ru' } } });
  const d = disk(JSON.stringify(old)), s = createStore(d, noon('2027-01-07')); assert.deepEqual(s.data, want('+')); assert.equal(d.m.has(BROKEN), false);
  const r = readCopy(JSON.stringify({ site: 'Соробан', date: '2027-01-07', data: { ...old, settings: { ...old.settings, setup: { amount: 50, signs: '±' } } } })); assert.ok('data' in r); assert.deepEqual(r.data, want('±'));
});

test('вторая часть: темы, клетки таблицы, очки, рекорды, дни', () => {
  const s = createStore(null, noon('2027-01-04')), a = (p: Answer['problem'], ok = true, ms = 2000): Answer => ({ problem: p, given: ok ? p.answer : 1, ok, ms });
  const r = s.finish({ mode: 'table', amount: 10, signs: '±', answers: [a(tableTask(8, 7)), a(tableTask(7, 8), false, 9000), a(tableTask(2, 3))] });
  assert.deepEqual(s.data.table, { '78': { ok: 1, bad: 1, last: [1, 0], ms: 2000 }, '23': { ok: 1, bad: 0, last: [1], ms: 2000 } }, 'порядок множителей не важен, время ошибки не считается');
  assert.equal(r.points, 2); assert.equal(s.data.tableDay, '2027-01-04'); assert.equal(s.data.trainDay, null); assert.match(r.advice, /7\u00A0×\u00A08/); assert.equal(r.record, null);
  const ten = (ms: number): Answer[] => Array.from({ length: 10 }, () => a(makeTask(32), true, ms));
  s.finish({ mode: 'examples', amount: 10, signs: '+', ops: '*', answers: ten(9000) }); const again = s.finish({ mode: 'examples', amount: 10, signs: '+', ops: '*', answers: ten(8000) });
  assert.deepEqual(s.data.records.examples, { '10x': 8000 }); assert.equal(again.prevAvgMs, 9000); assert.match(again.record!, /^На 1 секунду/); assert.equal(s.data.skills['32']!.ok, 20); assert.equal(again.points, 50);
  assert.equal(s.data.trainDay, '2027-01-04'); assert.equal(s.data.days[0]!.ms, 0, 'график скорости — только про сложение и вычитание'); assert.equal(s.data.days[0]!.all, 23);
  s.finish({ mode: 'tasks', amount: 10, signs: '±', answers: [a(makeTask(57), true, 120_000)] }); assert.equal(s.data.skills['57']!.ms, 120_000, 'длинная задача не обрезается до минуты');
  const b = createStore(null, noon('2027-01-04')); assert.equal(b.importText(s.exportText()), null); assert.deepEqual(b.data, s.data);
});

test('прогресс первой части переезжает, а старая версия сайта в соседней вкладке его не портит', async () => {
  const first = { ...empty(), done: 30, points: 900, rev: 40 }, d = disk(); d.m.set(OLD, JSON.stringify(first));
  const s = createStore(d, noon('2027-01-04')); assert.deepEqual([s.data.done, s.data.points], [30, 900]);
  s.passLesson(31); await tick(); assert.equal(JSON.parse(d.m.get(KEY)!).done, 31); assert.equal(d.m.get(OLD), JSON.stringify(first), 'прежняя запись цела');
  // старая версия не знает урока 31 и записала бы ноль
  d.m.set(OLD, JSON.stringify({ ...empty(), rev: 999 })); assert.equal(createStore(d, noon('2027-01-04')).data.done, 31); s.passLesson(32); await tick(); assert.equal(JSON.parse(d.m.get(KEY)!).done, 32);
});
