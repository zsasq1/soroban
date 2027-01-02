/* «Сегодня»: список дня и приглашение поставить сайт на экран «Домой» */
import type { Nav, Progress, Route, Screen } from '../types.ts';
import { $, el, icon, num, plural } from '../ui.ts';
import { LESSONS, PART1, lesson } from '../course.ts';
import { firstFlash, tableCount } from '../adaptive.ts';
import { shift, type Saved } from '../store.ts';
import { PAIRS } from '../tasks.ts';
import { seen } from '../unlock.ts';
import { opsAfter, pairsWords, tempo } from './train.ts';

const FLASH: Route = { id: 'setup', mode: 'flash' }, MIXED: Route = { id: 'examples', amount: 20, ops: opsAfter(LESSONS.length) };
/** отметки дня, которые человек ещё не видел, рисуются на глазах */
let marks = new Set<string>();
const done = (i: number, name: string, note: string): string => `<div class="line dim${marks.add(name), seen.day && !seen.day.has(name) ? ' fresh' : ''}" style="--i:${i}"><span class="dot ok" role="img" aria-label="Сделано">${icon.check}</span><span class="grow">${name}</span><span>${note}</span></div>`;
const todo = (i: number, id: string, name: string, note: string): string => `<button class="line" style="--i:${i}" data-do="${id}"><span class="dot"></span><span class="grow">${name}</span><span class="dim">${note}</span></button>`;
const card = (i: number, id: string, top: string, title: string, eq: string): string => `<button class="now" style="--i:${i}" data-do="${id}"><span class="dim">${top}</span><strong>${title}</strong><span class="eq">${eq}</span></button>`;

/** число серии и слово при нём: выросли с прошлого раза — перелистываются, но только то, что изменилось */
const turn = (was: number | null, n: number, say: (n: number) => string): string => was === null || was >= n || (was && say(was) === say(n)) ? say(n) : `<span class="roll">${was ? `<i aria-hidden="true">${say(was)}</i>` : ''}<span>${say(n)}</span></span>`;

/** Что показать и куда ведёт «Продолжить» */
const plan = (p: Readonly<Saved>, today: string): { html: string; go: Record<string, Route>; next: string | null } => {
  marks = new Set();
  const go: Record<string, Route> = {}, all = p.done >= LESSONS.length, learned = p.lessonDay === today, trained = p.trainDay === today;
  let html = '', i = 0, next: string | null = null;
  const started = p.draft?.n === p.done + 1;
  const add = (id: string, r: Route): string => { go[id] = r; next ??= id; return id; };
  if (p.done >= 4) html += p.warmupDay === today ? done(i++, 'Разминка', '10 примеров') : todo(i++, add('warmup', { id: 'warmup' }), 'Разминка', '10 примеров');
  if (learned) html += done(i++, `Урок ${p.done}`, lesson(p.done).title);
  else if (!all) {
    /* начатый заново старый урок не заслоняет следующий: его можно продолжить из списка уроков */
    const l = lesson(p.done + 1), id = add('lesson', { id: 'lesson', n: l.n });
    html += card(i++, id, started ? `Продолжить урок ${l.n}` : `Урок ${l.n}, около 8 минут`, l.title, l.formula);
  }
  // таблица нужна ко второй части. Закрытую целиком предлагаем раз в неделю, чтобы не забылась
  const { known, gaps, asked } = tableCount(p.table), fresh = p.tableDay !== null && p.tableDay > shift(today, -7);
  if (p.tableDay === today) html += done(i++, 'Таблица умножения', pairsWords(known));
  else if ((p.done >= PART1 || asked) && !(known === PAIRS.length && fresh)) html += todo(i++, add('table', { id: 'table' }), 'Таблица умножения', !asked ? 'проверка' : gaps ? `${gaps} ${plural(gaps, 'пробел', 'пробела', 'пробелов')}` : pairsWords(known));
  if (trained) html += done(i++, 'Тренировка', '');
  else if (all) html += card(i++, add('train', MIXED), `Все ${LESSONS.length} уроков пройдены`, 'Смешанная тренировка', '20 разных примеров');
  else if (learned) { const f = p.flash[p.settings.setup.signs] ?? firstFlash(p.done); html += card(i++, add('train', FLASH), 'Тренировка', 'Вспышки', `${f.count} ${plural(f.count, 'число', 'числа', 'чисел')} по ${tempo(f.ms)} с`); }
  else html += todo(i++, add('train', FLASH), 'Тренировка', 'Вспышки');
  // начатый урок важнее разминки: «Продолжить» ведёт к нему
  if (started && go.lesson) next = 'lesson';
  if (!next) {
    go.more = all ? MIXED : { id: 'lesson', n: p.done + 1 };
    html += `<div class="rest" style="--i:${i}"><strong>На сегодня всё</strong><span class="dim">${all ? 'Можно отдохнуть или взять ещё подход.' : `Можно отдохнуть или начать урок ${p.done + 1}.`}</span></div>`;
  }
  return { html, go, next };
};

const share = '<svg width="17" height="21" viewBox="0 0 17 21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 7.5H3A1.5 1.5 0 0 0 1.5 9v9A1.5 1.5 0 0 0 3 19.5h11a1.5 1.5 0 0 0 1.5-1.5V9A1.5 1.5 0 0 0 14 7.5h-2.5M8.5 13V1.5M5 5l3.5-3.5L12 5"/></svg>';
const step = (n: number, text: string, hint = ''): string => `<li class="row"><span class="n" aria-hidden="true">${n}</span><span class="grow">${text}${hint && `<small>${hint}</small>`}</span></li>`;
/* Названия пунктов сверены с iOS 18.6, 26.1 и 27.2: в 18 «На экран „Домой“», дальше «Добавить на экран „Домой“» */
const install = (adding: boolean): string => `<h1>Добавьте значок</h1>
  <p class="lead">С экрана «Домой» Соробан открывается без интернета, и прогресс не пропадёт.</p>
  <ol class="group howto">${step(1, `Нажмите <b>Поделиться</b> ${share}`, 'Если кнопки нет, она в меню «…».')}${step(2, 'Выберите <b>На экран «Домой»</b>', 'Если строки не видно, листайте вниз или нажмите «Показать больше».')}${step(3, 'Нажмите <b>Добавить</b>')}</ol>
  <p class="lead dim">У значка своё хранилище: пройденное здесь туда не перейдёт. Поэтому уроки лучше начинать уже там.</p>
  <div class="foot">${adding ? '<p class="lead" role="status">Когда значок появится, откройте Соробан с него. Эту страницу можно закрыть.</p>' : '<button class="cap" data-add>Добавлю</button>'}<button class="txt" data-here>Продолжить здесь</button></div>`;
/* в Safari на Mac standalone тоже false, поэтому смотрим ещё и на сенсорный экран */
const phoneSafari = (): boolean => (navigator as Navigator & { standalone?: boolean }).standalone === false && matchMedia('(pointer:coarse)').matches;
const fresh = (p: Readonly<Progress>): boolean => !p.done && !p.draft && !p.days.length;

export const todayTab = (nav: Nav): Screen => {
  const s = el('<section class="screen tab scrolls today"></section>'), { store } = nav;
  let go: Record<string, Route> = {}, adding = false, off = (): void => {};
  const draw = (first: boolean): void => {
    const p = store.data as Readonly<Saved>;
    if (phoneSafari() && !p.settings.installSeen && fresh(p)) { s.innerHTML = install(adding); return; }
    const d = plan(p, store.today()), n = store.streak(), was = seen.streak; go = d.go; seen.day = marks; seen.streak = n;
    s.innerHTML = `<h1>Сегодня</h1><div class="day${first ? ' cascade' : ''}">${d.html}</div><div class="foot">
      <div class="streak">${n ? `<b>${turn(was, n, num)}</b><span>${turn(was, n, (x) => plural(x, 'день', 'дня', 'дней'))} подряд</span>` : '<span class="dim">Серия начнётся с любого подхода.</span>'}</div>
      <button class="cap${d.next ? '' : ' quiet'}" data-do="${d.next ?? 'more'}">${fresh(p) ? 'Начать' : 'Продолжить'}</button></div>`;
  };
  s.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('button'); if (!b) return;
    if ('add' in b.dataset) { adding = true; draw(false); $(s, '[data-here]').focus({ preventScroll: true }); return; }
    if ('here' in b.dataset) { store.setSettings({ installSeen: true }); return; }
    const id = b.dataset.do, r = id && go[id]; if (!r) return;
    nav.open(r, b.classList.contains('cap') ? s.querySelector(`.day [data-do="${id}"]`) ?? b : b);
  });
  draw(true);
  return {
    el: s,
    /* под открытым уроком не перерисовываем: при возврате вкладка строится заново */
    start() { off = store.onchange(() => { if (!s.closest('[inert]')) draw(false); }); },
    stop() { off(); },
  };
};
