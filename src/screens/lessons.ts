/* Вкладка «Уроки»: дорожка снизу вверх. Косточка стоит у текущего урока и после сданного перепрыгивает к следующему */
import type { LessonInfo, Nav, Screen } from '../types.ts';
import { LESSONS, levelName } from '../course.ts';
import { $, el, icon, nb } from '../ui.ts';
import { bolt, held, letters, seen, smash } from '../unlock.ts';
import { SUMMIT, SWING, TALL, arcTo, levelAfter, lineOf, onArc, rest, sway, tagSide, topOf, trail } from '../road.ts';
import { art, sightAt } from '../art.ts';

/** где остановилась прокрутка: вернулись из урока, сданного ещё раз, — дорожка стоит там же */
let left: { top: number; done: number } | null = null;
/** готовая вкладка: пока новых уроков не сдано, открываем её же, а не строим заново */
let kept: { key: string; page: Screen; whole: () => void } | null = null;

const OUT = 'cubic-bezier(.22,1,.36,1)', ALL = LESSONS.length;
/** прыжок: присела, летит, стукнула по шайбе */
const CROUCH = 150, FLY = 780, FRAMES = 24;
/** косточка отталкивается быстро и к концу пути медленнее */
const along = (u: number): number => 1 - (1 - u) ** 1.75, when = (t: number): number => 1 - (1 - t) ** (1 / 1.75);

/** длина хвостика под первым уроком */
const TAIL = 105;
/** кусок дорожки от остановки n до следующей; пройденный чуть зеленее */
const bend = (n: number, walked: boolean, fresh = false): string => {
  const end = topOf(n + 1), h = n ? topOf(n) - end : TAIL, x0 = 50 + SWING * 100 * sway(n), x1 = 50 + SWING * 100 * sway(n + 1), d = `d="M${x0} ${h}C${x0} ${h * 0.48} ${x1} ${h * 0.52} ${x1} 0"`;
  const box = `style="top:${end}px;height:${h}px" viewBox="0 0 100 ${h}" preserveAspectRatio="none" aria-hidden="true"`;
  // зелень, которая сейчас проступит, лежит отдельной картинкой: меняем только её прозрачность, сама лента не перерисовывается
  return `<svg class="bend${n ? '' : ' first'}" ${box}><path class="edge" ${d}/><path class="top" ${d}/>${walked ? `<path class="walked" ${d}/>` : ''}</svg>${fresh ? `<svg class="bend over" ${box}><path class="walked" ${d}/></svg>` : ''}`;
};
export const lessonsTab = (nav: Nav): Screen => {
  const { done } = nav.store.data, calm = nav.calm(), was = seen.list, news = done > was && !calm, key = `${done} ${calm}`;
  if (kept?.key === key && !news) return kept.page;
  /** косточка ещё у прошлого урока: прыжок покажем, когда вкладка встанет на место */
  let at = news ? done : done + 1;

  const coin = (pine: boolean, on = true): string => `<i class="coin${pine ? ' pine' : ''}"${on ? '' : ' style="opacity:0"'}></i>`;
  const node = ({ n, title }: LessonInfo): string => {
    const state = n <= done ? 'done' : n === done + 1 ? 'here' : 'lock', from = news && n === done, to = news && n === done + 1, lit = state === 'here' || from;
    const draft = nav.store.data.draft, label = `Урок ${n}. ${title}. ${state === 'done' ? 'Сдан' : state === 'here' ? draft?.n === n ? 'Текущий урок, начат' : 'Текущий урок' : `Закрыт, откроется после урока ${n - 1}`}`;
    const sign = from ? `<span class="play">${icon.play}</span><span class="ok" style="opacity:0"><span class="wipe">${icon.check}</span></span>` : state === 'done' ? `<span class="ok">${icon.check}</span>` : to ? bolt(`<span class="play">${icon.play}</span>`, true) : state === 'here' ? `<span class="play">${icon.play}</span>` : icon.safe;
    return `<button type="button" class="node ${state}" data-n="${n}" data-tag="${tagSide(n)}" style="--x:${sway(n)};top:${topOf(n)}px" aria-label="${label}"${state === 'lock' ? ' aria-disabled="true" tabindex="-1"' : ''}>${lit ? `<i class="halo"${to ? ' style="opacity:0"' : ''}></i>` : ''}<span class="puck">${coin(false)}${lit ? coin(true, !to) : ''}<span class="sign">${sign}</span></span><span class="tag"><b>Урок ${n}</b><small>${nb(title)}</small>${draft?.n === n ? '<small class="go">Можно продолжить</small>' : ''}</span></button>`;
  };
  const level = (n: number): string => {
    const k = levelAfter(n); if (k === null) return '';
    const got = n <= done, bar = `style="top:${lineOf(n)}px"><i></i><span>${levelName(k)}</span><i></i>`;
    // уровень, который сейчас откроется: под зелёной чертой пока лежит серая
    return `${news && n === done ? `<div class="level was" aria-hidden="true" ${bar}</div>` : ''}<h3 class="level${got ? ' got' : ''}" ${bar}<span class="sr">${got ? ', уровень получен' : `, уровень после урока ${n}`}</span></h3>`;
  };
  const s = el(`<section class="screen tab course">
    <header class="upper"><h1>Уроки</h1><p><span class="got-n">${news ? was : done}</span> из ${ALL}</p><div class="bar" role="progressbar" aria-label="Сдано уроков" aria-valuemin="0" aria-valuemax="${ALL}" aria-valuenow="${done}"><i style="transform:translateX(${(news ? was : done) / ALL * 100 - 100}%)"></i></div></header>
    <div class="view"><div class="scrolls way"><div class="road" style="height:${TALL}px"><div class="trail" aria-hidden="true"></div><div class="hop" aria-hidden="true"><i class="shade"></i><div class="knock"><div class="spin"></div></div></div></div></div>
    <button type="button" class="home" aria-label="К текущему уроку" tabindex="-1">${icon.up}</button></div></section>`);
  const way = $(s, '.way'), road = $(s, '.road'), hop = $(s, '.hop'), line = $(s, '.trail'), home = $(s, '.home'), strip = art('bead');
  strip.classList.remove('sight'); $(s, '.spin').append(strip);

  /** первый элемент каждого построенного урока. Строим только то, что рядом с экраном, остальное достраивается, когда ничего не движется */
  const built: Element[] = [];
  const build = (n: number): void => {
    if (built[n]) return;
    const box = document.createElement('template'); box.innerHTML = (n === 1 ? bend(0, true) : '') + bend(n, n < done || n === done && !news, news && n === done) + node(LESSONS[n - 1]!) + level(n);
    const first = box.content.firstElementChild!, name = sightAt(n, done);
    if (name) { const i = art(name, n); i.style.cssText = `--up:${levelAfter(n) === null ? '-63%' : '-54%'};top:${topOf(n)}px;${tagSide(n) > 0 ? 'left' : 'right'}:var(--edge)`; first.after(i); }
    if (n === ALL) { const peak = art('fuji'); peak.classList.add('peak'); peak.style.top = `${topOf(SUMMIT)}px`; first.after(peak); }
    // в документе уроки идут по порядку: так их читает VoiceOver и обходит Tab
    let k = n + 1; while (k <= ALL && !built[k]) k++;
    road.insertBefore(box.content, built[k] ?? line); built[n] = first;
  };
  const near = (spare: number): void => { const a = way.scrollTop - spare, b = way.scrollTop + way.clientHeight + spare; for (let n = ALL; n; n--) { const y = topOf(n); if (y > a && y < b || n === ALL && a < y) build(n); } };
  /** остальное — одним разом и только в покое: каждая вставка заставляет Safari перерисовать дорожку */
  const whole = (): void => { for (let n = ALL; n; n--) build(n); };
  const finish = (): void => { if (performance.now() - moved < 300) later = setTimeout(finish, 300); else whole(); };
  /** «Можно продолжить» стоит у начатого урока: меняем только его, когда начат другой */
  let begun = nav.store.data.draft?.n;
  const drafted = (): void => { const n = nav.store.data.draft?.n; if (n === begun) return; for (const k of [begun, n]) if (k) road.querySelector(`.node[data-n="${k}"]`)?.replaceWith(el(node(LESSONS[k - 1]!))); begun = n; };

  /** ставит косточку к уроку at и рисует след от прошлого */
  const put = (): void => { const { x, y } = rest(at, road.clientWidth); hop.style.transform = `translate(${x}px,${y}px)`; };
  const place = (): void => {
    const w = road.clientWidth; put();
    line.innerHTML = at > 1 ? trail(arcTo(at - 1, w)).map(({ a, b, t }) => `<i data-t="${t}" style="left:${((a.x + b.x) / 2).toFixed(1)}px;top:${((a.y + b.y) / 2).toFixed(1)}px;rotate:${Math.atan2(b.y - a.y, b.x - a.x).toFixed(3)}rad"></i>`).join('') : '';
  };
  /** прокрутка, при которой урок n стоит чуть ниже середины: впереди видно больше, чем позади */
  const aim = (n: number): number => Math.max(0, Math.min(TALL - way.clientHeight, topOf(n) - way.clientHeight * 0.62));

  const jump = (wait: number): void => {
    const w = road.clientWidth, arc = arcTo(done, w), go = wait + CROUCH, hit = go + FLY, side = tagSide(done + 1), old = road.querySelector(`[data-n="${done}"]`)!, next = road.querySelector<HTMLElement>('.here'), end = done === ALL;
    for (const p of line.children) p.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, delay: wait, fill: 'forwards' });
    const play = (e: Element | null | undefined, frames: Keyframe[], duration: number, delay: number, easing = OUT): Animation | undefined => e?.animate(frames, { duration, delay, easing, fill: 'both' });
    // сданный урок гаснет, на нём рисуется галочка
    play(old.querySelector('.pine'), [{ opacity: 1 }, { opacity: 0 }], 320, go); play(old.querySelector('.halo'), [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.9)' }], 260, go);
    play(old.querySelector('.play'), [{ opacity: 1 }, { opacity: 0 }], 140, go); play(old.querySelector('.ok'), [{ opacity: 0 }, { opacity: 1 }], 60, go + 140);
    // окошко едет вправо, галочка в нём стоит на месте: она проявляется слева направо
    const check = old.querySelector('.ok'); play(check?.firstElementChild, [{ transform: 'translateX(-100%)' }, { transform: 'none' }], 320, go + 150, 'ease-out'); play(check?.querySelector('svg'), [{ transform: 'translateX(100%)' }, { transform: 'none' }], 320, go + 150, 'ease-out');
    play(road.querySelector('.bend.over'), [{ opacity: 0 }, { opacity: 1 }], FLY, go, 'ease-out');
    // полёт
    at = done + 1; const from = hop.style.transform; place();
    const steps = Array.from({ length: 29 }, (_, i): Keyframe => { const u = i / 28, p = onArc(arc, along(u)); return { transform: `translate(${p.x.toFixed(2)}px,${p.y.toFixed(2)}px) scale(${(1 + 0.2 * Math.sin(Math.PI * u)).toFixed(3)})` }; });
    hop.style.transform = from; const fly = play(hop, steps, FLY, go, 'linear')!; fly.onfinish = () => { put(); fly.cancel(); };
    const back = onArc(arc, 1).x < onArc(arc, 0).x;
    // кадры сменяются скачком между двумя близкими метками, а не через steps(): steps() Safari считает сам, без видеокарты
    strip.animate(Array.from({ length: FRAMES }, (_, i) => { const transform = `translateX(${-i / FRAMES * 100}%)`; return [{ transform, offset: i / FRAMES }, { transform, offset: i === FRAMES - 1 ? 1 : (i + 1) / FRAMES - 1e-6 }]; }).flat(), { duration: FLY, delay: go, direction: back ? 'reverse' : 'normal' });
    const knock = $(hop, '.knock'); play(knock, [{ transform: 'none' }, { transform: 'translateY(5px) scale(1.1,.84)', offset: 0.7 }, { transform: 'none' }], CROUCH + 60, wait, 'ease-in-out');
    if (!end) knock.animate([{ transform: 'none', easing: 'ease-out' }, { transform: `translateX(${side * 9}px) rotate(${side * 7}deg)`, offset: 0.24, easing: 'ease-in-out' }, { transform: `translateX(${side * -2}px)`, offset: 0.66 }, { transform: 'none' }], { duration: 420, delay: hit - 50 });
    else knock.animate([{ transform: 'none' }, { transform: 'translateY(3px) scale(1.1,.86)', offset: 0.3 }, { transform: 'none' }], { duration: 320, delay: hit, easing: 'ease-out' });
    play(hop.querySelector('.shade'), [{ opacity: 1 }, { opacity: 0, offset: 0.15 }, { opacity: 0, offset: 0.8 }, { opacity: 1 }], FLY, go, 'linear');
    for (const p of line.children) play(p, [{ opacity: 0 }, { opacity: 1 }], 160, go + FLY * when(Number((p as HTMLElement).dataset.t)) + 40);
    // перелетела черту уровня: она загорается от середины к краям
    const past = road.querySelector('.level.was');
    if (past) { const t = go + FLY * 0.34, [a, name, b] = past.nextElementSibling!.children; play(past.children[1], [{ opacity: 1 }, { opacity: 0 }], 160, t); play(name, [{ opacity: 0, transform: 'none' }, { opacity: 1, transform: 'scale(1.16)', offset: 0.4 }, { opacity: 1, transform: 'none' }], 620, t); for (const e of [a, b]) play(e, [{ transform: 'scaleX(0)' }, { transform: 'none' }], 620, t + 80); }
    // стук: замок лопается, шайба проседает и зеленеет, по земле расходится круг
    if (next) {
      const b = next.querySelector<HTMLElement>('.bolt'); if (b) smash(b, hit - 340);
      play(next.querySelector('.puck'), [{ transform: 'none' }, { transform: 'translateY(5px)', offset: 0.28 }, { transform: 'none' }], 420, hit, 'ease-out'); play(next.querySelector('.pine'), [{ opacity: 0 }, { opacity: 1 }], 300, hit + 20);
      play(next.querySelector('.halo'), [{ opacity: 0, transform: 'scale(.84)' }, { opacity: 1, transform: 'none' }], 460, hit + 120);
      for (const [i, late] of [0, 170].entries()) { const r = el('<i class="ripple-ring"></i>'); next.prepend(r); r.animate([{ opacity: 0, transform: 'scale(.9)' }, { opacity: 0.75 - i * 0.3, offset: 0.12 }, { opacity: 0, transform: `scale(${2.5 - i * 0.5})` }], { duration: 900, delay: hit + late, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'both' }).onfinish = () => r.remove(); }
      const text = letters(next.querySelector('.tag b')!), row = side > 0 ? text : [...text].reverse();
      row.forEach((c, i) => c.animate([{ transform: 'none', easing: 'ease-out' }, { transform: 'translateY(-4px)', offset: 0.38, easing: 'ease-in-out' }, { transform: 'none' }], { duration: 440, delay: hit + 90 + i * 26 }));
    }
    const bar = s.querySelector<HTMLElement>('.bar i')!, x = `translateX(${done / ALL * 100 - 100}%)`; play(bar, [{ transform: bar.style.transform }, { transform: x }], 620, hit);
    const count = $(s, '.got-n'); count.innerHTML = `<i>${was}</i><i>${done}</i>`; play(count.firstElementChild, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-60%)' }], 220, hit); play(count.lastElementChild, [{ opacity: 0, transform: 'translateY(60%)' }, { opacity: 1, transform: 'none' }], 320, hit + 60)!.onfinish = () => { count.textContent = String(done); };
    follow = setTimeout(() => way.scrollTo({ top: aim(at), behavior: 'smooth' }), go);
  };
  let follow: ReturnType<typeof setTimeout> | undefined, later: ReturnType<typeof setTimeout> | undefined, wide = 0, moved = 0;
  way.addEventListener('scroll', () => { moved = performance.now(); near(700); }, { passive: true });

  const size = new ResizeObserver(() => { const w = road.clientWidth; if (!w || w === wide) return; wide = w; place(); if (!home.classList.contains('on')) way.scrollTop = aim(at); });
  const eye = new IntersectionObserver(([e]) => { if (!e) return; const off = !e.isIntersecting; home.classList.toggle('on', off); home.tabIndex = off ? 0 : -1; if (off) home.classList.toggle('down', e.boundingClientRect.top > e.rootBounds!.top); }, { root: way });
  const goHome = (): void => way.scrollTo({ top: aim(at), behavior: nav.calm() ? 'auto' : 'smooth' });

  s.addEventListener('click', (e) => {
    const t = e.target as Element; if (t.closest('.home')) { goHome(); return; }
    const b = t.closest<HTMLElement>('.node'); if (!b) return;
    if (b.classList.contains('lock')) { if (!nav.calm()) held(b); } else nav.open({ id: 'lesson', n: Number(b.dataset.n) }, b.querySelector('.puck'));
  });

  const page: Screen = {
    el: s,
    start() {
      drafted();
      const back = !!s.closest('.quiet'), box = way.getBoundingClientRect(), w = road.clientWidth; if (w !== wide) { wide = w; place(); }
      build(Math.min(at, ALL)); way.scrollTop = back && left && (left.done === done || news) ? left.top : aim(at); near(240);
      // вернулись из урока, а косточки не видно: сначала показываем, откуда она прыгнет
      if (news) { const y = topOf(at) - way.scrollTop; if (y < 60 || y > way.clientHeight - 30) { way.scrollTop = aim(at); near(240); } jump(back ? 520 : 560); }
      seen.list = done; seen.lock = done + 1; later = setTimeout(finish, news ? 3400 : 900); size.observe(road); const mark = road.querySelector('.here') ?? hop; eye.observe(mark);
      if (back || calm) return;
      // появляется по ходу дорожки: от нижних уроков к верхним, и только то, что на экране
      let i = 0;
      for (const x of road.querySelectorAll<HTMLElement>('.node,.sight,.level')) { const r = x.getBoundingClientRect(); if (r.bottom < box.top || r.top > box.bottom) continue; if (!x.matches('.node')) { x.classList.add('enter'); continue; } x.classList.add('pop'); x.style.setProperty('--i', String(i++)); }
      hop.classList.add('enter'); line.classList.add('enter');
    },
    again: goHome,
    stop() { left = { top: way.scrollTop, done }; clearTimeout(follow); clearTimeout(later); size.disconnect(); eye.disconnect(); for (const x of road.querySelectorAll('.pop,.enter')) x.classList.remove('pop', 'enter'); },
  };
  kept = news ? null : { key, page, whole };
  return page;
};
/** построить дорожку заранее, пока открыта другая вкладка: первое открытие тогда такое же ровное, как следующие */
export const warmLessons = (nav: Nav): void => { lessonsTab(nav); kept?.whole(); };
