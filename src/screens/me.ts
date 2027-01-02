/* «Я»: кю, графики за неделю, слабые места, рекорды, копия прогресса, настройки */
import type { Nav, Screen } from '../types.ts';
import { $, el, icon, num, plural, sec } from '../ui.ts';
import { BLOCKS, LESSONS, PART1, lesson, levelName } from '../course.ts';
import { tableCount, weakSpots, weakTopics } from '../adaptive.ts';
import { MAX_FILE, TOO_BIG, readCopy, shift, weekday, type Day, type Saved } from '../store.ts';
import { sawAll } from '../unlock.ts';
import { countWords, pairsWords, tempo } from './train.ts';

const WEEK = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
const human = (date: string, year = false): string => new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', timeZone: 'UTC', ...(year ? { year: 'numeric' } : {}) }).format(new Date(date)).replace(' г.', '');
const lessons = (n: number): string => `${n}\u00A0${plural(n, 'урок', 'урока', 'уроков')}`, points = (n: number): string => `${num(n)}\u00A0${plural(n, 'очко', 'очка', 'очков')}`;

const goal = (done: number): string => {
  const last = BLOCKS.map((b) => ({ kyu: b.kyu, n: b.lessons[b.lessons.length - 1]!.n })).find((b) => b.n > done);
  return last ? `До ${last.kyu > 0 ? levelName(last.kyu) : levelName(last.kyu) + 'а'} ${plural(last.n - done, 'остался', 'осталось', 'осталось')} ${lessons(last.n - done)}.` : `Все ${LESSONS.length} уроков пройдены.`;
};

interface Graph { name: string; note?: string; /** что сказать про день без данных */ none: string; /** и про неделю без данных */ empty: string; value: (d: Day) => number | null; show: (v: number) => string; /** верх шкалы; без него — самый высокий столбик */ max?: number }
const GRAPHS: Graph[] = [
  { name: 'Точность', none: 'Занятий не было', empty: 'График появится после первого подхода.', value: (d) => d.all ? d.ok / d.all * 100 : null, show: (v) => Math.round(v) + '%', max: 100 },
  { name: 'Скорость сложения и вычитания', note: 'ниже столбик — быстрее', none: 'Примеров не было', empty: 'Скорость появится после подхода с примерами.', value: (d) => { const n = d.timed ?? d.all; return n ? d.ms / n : null; }, show: (v) => sec(v) + ' с' },
];

const PAUSE = 'За последние 7 дней занятий не было.';
const graph = (g: Graph, days: readonly Day[], today: string): HTMLElement => {
  const by = new Map(days.map((d) => [d.date, d])), week = WEEK.map((_, i) => shift(today, i - 6));
  const vals = week.map((d) => { const x = by.get(d); return x ? g.value(x) : null; }), has = vals.filter((v): v is number => v !== null);
  if (!has.length) return el(`<div class="chart"><div class="head"><span>${g.name}</span></div><p class="blank">${days.length && g.max ? PAUSE : g.empty}</p></div>`);
  const max = g.max ?? Math.max(...has), text = (i: number): string => { const v = vals[i]; return v == null ? g.none : g.show(v); };
  const c = el(`<div class="chart"><div class="head"><span>${g.name}</span><span class="d"></span></div><div class="val"><span></span>${g.note ? `<small>${g.note}</small>` : ''}</div>
    <div class="bars" role="group" aria-label="${g.name}, 7 дней">${vals.map((v, i) => `<button data-i="${i}" aria-label="${WEEK[weekday(week[i]!)]}, ${human(week[i]!)}: ${text(i).toLowerCase()}">${v === null ? '' : `<i style="height:${Math.round(v / max * 100)}%;--b:${i}"></i>`}</button>`).join('')}</div>
    <div class="days" aria-hidden="true">${week.map((d) => `<span>${WEEK[weekday(d)]}</span>`).join('')}</div></div>`);
  const bars = [...c.querySelectorAll<HTMLElement>('.bars button')], names = [...c.querySelectorAll('.days span')];
  const pick = (i: number): void => {
    bars.forEach((b, k) => { b.setAttribute('aria-pressed', String(k === i)); names[k]!.classList.toggle('on', k === i); });
    $(c, '.val span').textContent = text(i); $(c, '.val').classList.toggle('none', vals[i] === null);
    $(c, '.d').textContent = i === 6 ? 'сегодня' : i === 5 ? 'вчера' : `${WEEK[weekday(week[i]!)]}, ${human(week[i]!)}`;
  };
  /* click нужен клавиатуре и VoiceOver, у них нет pointerdown */
  for (const t of ['pointerdown', 'click']) $(c, '.bars').addEventListener(t, (e) => { const b = (e.target as Element).closest<HTMLElement>('[data-i]'); if (b) pick(+b.dataset.i!); });
  pick(vals.findLastIndex((v) => v !== null));
  return c;
};

const rows = (list: [string, string][]): string => `<div class="group plain">${list.map(([a, b]) => `<div class="row"><span class="grow">${a}</span><span class="dim">${b}</span></div>`).join('')}</div>`;
const title = (t: string): string => `<h3><span style="display:block">${t}</span></h3>`;
const records = (r: Saved['records']): [string, string][] => [
  /* длина цепочки растёт без предела, поэтому только три самые трудные: сначала по разрядам, потом по длине. «5:2» — пять двузначных */
  ...Object.keys(r.flash).map((k) => [k, ...k.split(':').map(Number)] as [string, number, number?]).sort(([, a, x = 1], [, b, y = 1]) => x - y || a - b).slice(-3).map(([k, n, digits]): [string, string] => [`Вспышки, ${countWords(n, digits)}`, `${tempo(r.flash[k]!)} с`]),
  // x — подходы, где есть умножение, деление или проценты. «10x:35» — на заданиях, какими они стали после урока 35; показываем самые трудные
  ...['', 'x'].flatMap((x) => ['10', '20', '50', 'time'].flatMap((k): [string, string][] => {
    const [from, ms] = Object.entries(r.examples).filter(([id]) => id.split(':')[0] === k + x).map(([id, v]) => [+(id.split(':')[1] ?? 0), v!] as const).sort((a, b) => b[0] - a[0])[0] ?? [0, 0];
    return ms ? [[`${x ? 'Умножение и деление' : 'Примеры'}, ${k === 'time' ? 'на время' : `${k} подряд`}${from ? `<small>после урока ${from}</small>` : ''}`, `${sec(ms)} с`]] : [];
  })),
  ...(r.streak ? [['Серия', `${num(r.streak)} ${plural(r.streak, 'день', 'дня', 'дней')}`] as [string, string]] : []),
];

export const meTab = (nav: Nav): Screen => {
  const { store } = nav, s = el('<section class="screen tab scroll me"><div></div><input type="file" accept=".json,application/json" hidden></section>');
  const box = $(s, 'div'), input = $<HTMLInputElement>(s, 'input'), status = el('<p class="status" role="status" aria-live="polite"></p>');
  let off = (): void => {}, own = false, dialog: HTMLDialogElement | null = null;
  const say = (t: string): void => { status.textContent = t; };

  const draw = (first: boolean): void => {
    const p = store.data as Readonly<Saved>, kyu = store.kyu(), weak = weakSpots(p.rules, 5).filter((w, i, all) => all.findIndex((x) => x.formula === w.formula) === i).slice(0, 3), best = records(p.records), table = tableCount(p.table), topics = weakTopics(p.skills), list = el(`<div${first ? ' class="cascade"' : ''}></div>`);
    list.append(...GRAPHS.map((g) => graph(g, p.days, store.today())));
    const right = (x: number): string => `${Math.round(x * 100)}% верно`, hard: [string, string][] = [...topics.map((t): [string, string] => [lesson(t.n).title, right(t.accuracy)]), ...weak.map((w): [string, string] => [w.formula, w.accuracy < 0.85 ? right(w.accuracy) : 'дольше обычного'])];
    if (hard.length) list.append(el(title('Слабые места')), el(rows(hard.slice(0, 4))));
    if (table.asked) list.append(el(title('Таблица умножения')), el(rows([['Знаете уверенно', pairsWords(table.known)], ...(table.gaps ? [['Пробелы', String(table.gaps)] as [string, string]] : [])])));
    if (best.length) list.append(el(title('Рекорды')), el(rows(best)));
    list.append(el(title('Настройки')), el(`<div class="group plain"><button class="row" data-save><span class="grow">Сохранить копию прогресса</span>${icon.chev}</button><button class="row" data-load><span class="grow">Загрузить копию</span>${icon.chev}</button>
      <button class="row" role="switch" aria-checked="${p.settings.motion}"><span class="grow">Анимация</span><span class="sw"></span></button></div>`), status, el(`<p class="tiny"><span>Кю — это ступени: чем меньше число, тем выше уровень.${p.done >= PART1 ? ' За первым кю идут даны, там уже наоборот.' : ''} Здесь они внутренние, не официальные.</span><span>Модель руки: MakeHuman, CC0. Распознавание речи: TinyASR, Apache\u00A02.0, и\u00A0Silero\u00A0VAD, MIT.</span></p>`));
    const built = document.documentElement.dataset.built; if (built) $(list, '.tiny').append(el(`<span>Обновляется само. Версия от ${human(built, true)}.</span>`));
    [...list.children].forEach((x, i) => (x as HTMLElement).style.setProperty('--i', String(i)));
    box.replaceChildren(el(`<div class="who"><h1>${kyu !== null ? levelName(kyu) : 'Пока без кю'}</h1><span class="dim">${points(p.points)}</span></div>`), el(`<p class="goal dim">${goal(p.done)}</p>`), list);
  };

  const ask = (text: string): Promise<boolean> => new Promise((ok) => {
    const d = dialog = el<HTMLDialogElement>(`<dialog class="ask" tabindex="-1" aria-labelledby="ask-t" aria-describedby="ask-p"><h2 id="ask-t">Заменить прогресс?</h2><p id="ask-p">${text}</p><button class="cap" value="yes">Заменить</button><button class="txt" value="no">Отмена</button></dialog>`);
    d.addEventListener('click', (e) => { const b = (e.target as Element).closest('button'); if (b) d.close(b.value); else if (e.target === d) d.close('no'); });
    d.addEventListener('close', () => { dialog = null; d.remove(); ok(d.returnValue === 'yes'); });
    s.append(d); d.showModal(); d.focus({ preventScroll: true });
  });

  const save = async (): Promise<void> => {
    const name = `soroban-${store.today()}.json`, file = new File([store.exportText()], name, { type: 'application/json' });
    /* на Mac в меню «Поделиться» нельзя выбрать папку, там файл лучше просто скачать */
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); say('Копия готова.'); return; } catch (e) { if ((e as Error).name === 'AbortError') { say('Копия не сохранена.'); return; } }
    }
    /* Safari скачивает только по ссылке, которая есть в документе */
    const url = URL.createObjectURL(file), a = el<HTMLAnchorElement>('<a hidden></a>'); a.href = url; a.download = name; s.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000); say(`Копия в загрузках: ${name}`);
  };

  const load = async (file: File): Promise<void> => {
    say('');
    if (file.size > MAX_FILE) { say(TOO_BIG); return; }
    let text: string; try { text = await file.text(); } catch { say('Файл не открылся. Попробуйте ещё раз.'); return; }
    const c = readCopy(text); if ('error' in c) { say(c.error); return; }
    const p = store.data, yes = await ask(`В копии${c.date ? ` от ${human(c.date, true)}` : ''}: ${lessons(c.data.done)}, ${points(c.data.points)}. Сейчас у вас: ${lessons(p.done)}, ${points(p.points)}. Нынешний прогресс заменится целиком.`);
    const wrong = yes ? store.importText(text) : 'Копия не загружена.'; if (!wrong) sawAll(store);
    say(wrong ?? 'Прогресс загружен из копии.');
  };

  s.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('.group button'); if (!b) return;
    if ('save' in b.dataset) void save();
    else if ('load' in b.dataset) input.click();
    /* свою правку не перерисовываем, чтобы переключатель доехал плавно */
    else { const motion = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(motion)); own = true; store.setSettings({ motion }); own = false; }
  });
  input.addEventListener('change', () => { const f = input.files?.[0]; input.value = ''; if (f) void load(f); });
  draw(true);
  return {
    el: s,
    start() {
      /* каскад только у того, что видно: размывать строки за краем экрана незачем */
      for (const x of s.querySelectorAll('.cascade>*')) if (x.getBoundingClientRect().top > innerHeight) x.classList.add('far');
      off = store.onchange(() => { if (!own && !s.closest('[inert]')) draw(false); });
    },
    stop() { off(); dialog?.close('no'); },
  };
};
