/* Открытие урока: замок напрягается, трескается и падает, от него по строке идёт волна.
   Каждую новость человек видит один раз: что уже показано, хранит seen. Живёт в памяти, после запуска всё считается показанным */
import type { Store } from './types.ts';
import { tableLevel } from './adaptive.ts';
import { lesson } from './course.ts';
import { storyTopics } from './tasks.ts';
import { el, icon } from './ui.ts';

export const seen = {
  /** последний урок, замок которого уже открыт на глазах */ lock: 0,
  /** сколько сданных уроков показал список */ list: 0,
  /** строка «Задачи» уже открыта */ tasks: false,
  /** серия и отметки дня на «Сегодня»; null — вкладку ещё не открывали */ streak: null as number | null, day: null as Set<string> | null,
  /** клетки таблицы умножения */ table: {} as Record<string, number>,
};
/** считать показанным всё, что есть в прогрессе: при запуске и после загрузки копии */
export const sawAll = (store: Store): void => {
  const { done, table } = store.data;
  seen.lock = done + 1; seen.list = done; seen.tasks = storyTopics(done).length > 0; seen.streak = seen.day = null;
  seen.table = Object.fromEntries(Object.entries(table).map(([k, v]) => [k, tableLevel(v)]));
};

const part = (cls: string, d: string): string => `<svg class="${cls}" viewBox="0 0 13 16" fill="currentColor"><path d="${d}"/></svg>`;
const BOW = 'M2 7V5a4.5 4.5 0 0 1 9 0v2H9.2V5a2.7 2.7 0 0 0-5.4 0v2Z';
const LEFT = 'M1.5 6.5h5.7L5.4 9.3l2.5 2.3-2.1 2L6.9 16H1.5A1.5 1.5 0 0 1 0 14.5V8a1.5 1.5 0 0 1 1.5-1.5Z', RIGHT = 'M7.2 6.5h4.3A1.5 1.5 0 0 1 13 8v6.5a1.5 1.5 0 0 1-1.5 1.5H6.9l-1.1-2.4 2.1-2-2.5-2.3Z';
/** крошки: куда и как далеко летят, в точках экрана */
const BITS = [[-15, -9], [-8, -17], [5, -19], [13, -12], [17, -2]] as const;
/** замок, который сейчас откроется, и стрелка, которая его сменит */
export const bolt = (): string => `<span class="bolt"><span class="safe">${icon.lock}${part('bow', BOW)}${part('left', LEFT)}${part('right', RIGHT)}${BITS.map(() => '<i></i>').join('')}</span>${icon.chev}</span>`;

const OUT = 'cubic-bezier(.22,1,.36,1)', FALL = 'cubic-bezier(.3,0,.9,.7)';
/** край волны идёт ровно по 1 − (1 − t)²: эта же кривая точно записывается как cubic-bezier */
const WAVE = 'cubic-bezier(.3333,.6667,.6667,1)', reach = (x: number): number => 1 - Math.sqrt(1 - Math.min(1, x));

/** каждую букву в свой элемент: волна поднимает их по очереди. Слова не рвутся между строками */
const letters = (root: Element): HTMLElement[] => {
  const all: HTMLElement[] = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), texts: Text[] = [];
  while (walk.nextNode()) texts.push(walk.currentNode as Text);
  for (const t of texts) t.replaceWith(...t.data.split(/( )/).filter(Boolean).map((w) => {
    if (w === ' ') return w;
    const box = el('<span class="word"></span>'); for (const c of w) { const i = document.createElement('i'); i.textContent = c; box.append(i); all.push(i); } return box;
  }));
  return all;
};

/** Волна по строке от точки x0: световой край и буквы, которые он поднимает. box — где её видно: сама строка или вся карточка */
const wave = (row: HTMLElement, box: HTMLElement, src: DOMRect, wait: number): void => {
  const r = box.getBoundingClientRect(), x = src.left + src.width / 2, y = src.top + src.height / 2;
  const far = Math.hypot(Math.max(x - r.left, r.right - x), Math.max(y - r.top, r.bottom - y)), time = 520 + far * 0.7, at = (e: Element): number => { const q = e.getBoundingClientRect(); return wait + time * reach(Math.hypot(q.left + q.width / 2 - x, q.top + q.height / 2 - y) / far); };
  // круг рисуем втрое меньше и растягиваем: свет мягкий, а картинка в памяти маленькая
  const d = far * 2 / 0.9 / 3, clip = el(`<span class="ripple"><i style="width:${d}px;height:${d}px;left:${x - r.left - d / 2}px;top:${y - r.top - d / 2}px"></i></span>`), ring = clip.firstElementChild!;
  box.classList.add('waved'); box.prepend(clip);
  ring.animate([{ transform: 'scale(.02)' }, { transform: 'scale(3)' }], { duration: time, delay: wait, easing: WAVE, fill: 'both' });
  ring.animate([{ opacity: 0 }, { opacity: 1, offset: 0.06 }, { opacity: 1, offset: 0.45 }, { opacity: 0 }], { duration: time + 420, delay: wait, fill: 'both' }).onfinish = () => clip.remove();
  row.classList.remove('closed');
  // сначала меряем, потом двигаем: иначе браузер пересчитывал бы раскладку на каждой букве
  const text = row.querySelector('.grow'), up = (text ? letters(text) : []).map((c) => [c, at(c)] as const), near = box === row ? [] : [...box.querySelectorAll('.row')].filter((n) => n !== row).flatMap((n) => [...n.children]).map((c) => [c, at(c)] as const);
  for (const [c, t] of up) c.animate([{ opacity: 0.58, transform: 'none', easing: 'ease-out' }, { opacity: 1, transform: 'translateY(-3.5px)', offset: 0.38, easing: 'ease-in-out' }, { opacity: 1, transform: 'none' }], { duration: 440, delay: t - 60, fill: 'backwards' });
  // соседние строки открывшейся главы качнутся, когда волна до них дойдёт
  for (const [c, t] of near) c.animate([{ transform: 'none', easing: 'ease-out' }, { transform: 'translateY(-3px)', offset: 0.38, easing: 'ease-in-out' }, { transform: 'none' }], { duration: 460, delay: t - 60 });
};

/** Открыть строку. В ней вместо стрелки стоит bolt(); если замок уже открывали раньше, остаётся только волна. whole — волна на всю карточку */
export const unlock = (row: HTMLElement, { wait, whole }: { wait: number; whole?: HTMLElement | null }): void => {
  const b = row.querySelector<HTMLElement>('.bolt'), from = (b ?? row.querySelector('.chev') ?? row).getBoundingClientRect(), box = whole ?? row;
  if (!b) { wave(row, box, from, wait); return; }
  const safe = b.firstElementChild!, [lock, bow, left, right, ...bits] = safe.children as unknown as SVGElement[], crack = wait + 340, go = (e: Element | undefined, frames: Keyframe[], duration: number, delay = crack): Animation | undefined => e?.animate(frames, { duration, delay, fill: 'both' });
  // напрягся: растёт и дрожит всё чаще
  go(safe, [{ transform: 'none', easing: OUT }, { transform: 'scale(1.3)', offset: 0.34 }, { transform: 'scale(1.3) rotate(-9deg)', offset: 0.5 }, { transform: 'scale(1.34) rotate(8deg)', offset: 0.66 }, { transform: 'scale(1.36) rotate(-8deg)', offset: 0.8 }, { transform: 'scale(1.38) rotate(4deg)', offset: 0.91 }, { transform: 'scale(1.4)' }], 340, wait);
  // треснул: целый замок сменяют части
  go(lock, [{ opacity: 1 }, { opacity: 0 }], 1);
  const fly = (e: Element | undefined, x: number, up: number, down: number, turn: number, ms: number): void => { go(e, [{ opacity: 1, transform: 'none', easing: OUT }, { opacity: 1, transform: `translate(${x * 0.55}px,${up}px) rotate(${turn * 0.4}deg)`, offset: 0.3, easing: FALL }, { opacity: 0, transform: `translate(${x}px,${down}px) rotate(${turn}deg)` }], ms); };
  fly(bow, 6, -8, 9, 80, 500); fly(left, -11, -3, 18, -66, 470); fly(right, 10, -2, 19, 58, 510);
  BITS.forEach(([x, y], i) => fly(bits[i], x, y * 0.8, y + 24, 160, 400 + i * 25));
  for (const e of [bow, left, right, ...bits]) go(e, [{ visibility: 'hidden' }, { visibility: 'visible' }], 1);
  // стрелка встаёт на место замка; осколков к этому времени уже не видно
  go(b.lastElementChild!, [{ opacity: 0, transform: 'translateX(-7px)', easing: OUT }, { opacity: 1, transform: 'none' }], 320, crack + 330)!.onfinish = () => safe.remove();
  wave(row, box, from, crack);
};

/** Карточка следующего урока на итоге и на экране уровня */
export const nextCard = (n: number, locked: boolean, on: () => void): HTMLElement => {
  const { title } = lesson(n), box = el(`<div class="group onward"><button type="button" class="row${locked ? ' closed' : ''}" aria-label="Следующий урок. Урок ${n}. ${title}"><span class="grow"><small>Урок ${n}</small>${title}</span>${locked ? bolt() : icon.chev}</button></div>`);
  box.firstElementChild!.addEventListener('click', on); return box;
};

/** закрытая строка отвечает на касание: замок дёргается, но держится */
export const held = (row: Element): void => { row.querySelector('.chev')?.animate([0, -11, 10, -7, 4, 0].map((a) => ({ transform: `rotate(${a}deg)` })), { duration: 340, easing: 'ease-out' }); };
