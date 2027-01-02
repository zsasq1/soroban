/* Вкладка «Уроки»: дорожка снизу вверх. Косточка стоит у текущего урока и после сданного перепрыгивает к следующему */
import type { LessonInfo, Nav, Screen } from '../types.ts';
import { LESSONS, levelName } from '../course.ts';
import { $, el, icon, nb } from '../ui.ts';
import { bolt, held, letters, seen, smash } from '../unlock.ts';
import { SUMMIT, SWING, TALL, arcTo, levelAfter, lineOf, onArc, rest, sway, tagSide, topOf, trail } from '../road.ts';
import { art, sightAt } from '../art.ts';

/** где остановилась прокрутка: вернулись из урока, сданного ещё раз, — дорожка стоит там же */
let left: { top: number; done: number } | null = null;

const OUT = 'cubic-bezier(.22,1,.36,1)', ALL = LESSONS.length;
/** прыжок: присела, летит, стукнула по шайбе */
const CROUCH = 150, FLY = 780, FRAMES = 24;
/** косточка отталкивается быстро и к концу пути медленнее */
const along = (u: number): number => 1 - (1 - u) ** 1.75, when = (t: number): number => 1 - (1 - t) ** (1 / 1.75);

/** длина хвостика под первым уроком */
const TAIL = 105;
/** кусок дорожки от остановки n до следующей; пройденный чуть зеленее */
const bend = (n: number, walked: boolean): string => {
  const end = topOf(n + 1), h = n ? topOf(n) - end : TAIL, x0 = 50 + SWING * 100 * sway(n), x1 = 50 + SWING * 100 * sway(n + 1), d = `d="M${x0} ${h}C${x0} ${h * 0.48} ${x1} ${h * 0.52} ${x1} 0"`;
  return `<svg class="bend${n ? '' : ' first'}" data-from="${n}" style="top:${end}px;height:${h}px" viewBox="0 0 100 ${h}" preserveAspectRatio="none" aria-hidden="true"><path class="edge" ${d}/><path class="top" ${d}/><path class="walked" ${d}${walked ? '' : ' opacity="0"'}/></svg>`;
};
export const lessonsTab = (nav: Nav): Screen => {
  const { done, draft } = nav.store.data, calm = nav.calm(), was = seen.list, news = done > was && !calm;
  /** косточка ещё у прошлого урока: прыжок покажем, когда вкладка встанет на место */
  let at = news ? done : done + 1;

  const coin = (pine: boolean, on = true): string => `<i class="coin${pine ? ' pine' : ''}"${on ? '' : ' style="opacity:0"'}></i>`;
  const node = ({ n, title }: LessonInfo): string => {
    const state = n <= done ? 'done' : n === done + 1 ? 'here' : 'lock', from = news && n === done, to = news && n === done + 1, lit = state === 'here' || from;
    const label = `Урок ${n}. ${title}. ${state === 'done' ? 'Сдан' : state === 'here' ? draft?.n === n ? 'Текущий урок, начат' : 'Текущий урок' : `Закрыт, откроется после урока ${n - 1}`}`;
    const sign = from ? `<span class="play">${icon.play}</span><span class="ok" style="opacity:0">${icon.check}</span>` : state === 'done' ? `<span class="ok">${icon.check}</span>` : to ? bolt(`<span class="play">${icon.play}</span>`, true) : state === 'here' ? `<span class="play">${icon.play}</span>` : icon.safe;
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
    <div class="view"><div class="scrolls way"><div class="road" style="height:${TALL}px">${Array.from({ length: ALL + 1 }, (_, n) => bend(n, n <= done && !(news && n === done))).join('')}<svg class="trail" aria-hidden="true"></svg>${LESSONS.map((l) => node(l) + level(l.n)).join('')}<div class="hop" aria-hidden="true"><i class="shade"></i><div class="knock"><div class="spin"></div></div></div></div></div>
    <button type="button" class="home" aria-label="К текущему уроку" tabindex="-1">${icon.up}</button></div></section>`);
  const way = $(s, '.way'), road = $(s, '.road'), hop = $(s, '.hop'), line = road.querySelector<SVGElement>('.trail')!, home = $(s, '.home'), strip = art('bead');
  strip.classList.remove('sight'); $(s, '.spin').append(strip);
  for (const { n } of LESSONS) { const name = sightAt(n, done); if (!name) continue; const i = art(name, n); i.style.cssText = `--up:${levelAfter(n) === null ? '-63%' : '-54%'};top:${topOf(n)}px;${tagSide(n) > 0 ? 'left' : 'right'}:var(--edge)`; road.insertBefore(i, line); }
  const peak = art('fuji'); peak.classList.add('peak'); peak.style.top = `${topOf(SUMMIT)}px`; road.insertBefore(peak, line);

  /** ставит косточку к уроку at и рисует след от прошлого */
  const put = (): void => { const { x, y } = rest(at, road.clientWidth); hop.style.transform = `translate(${x}px,${y}px)`; };
  const place = (): void => {
    const w = road.clientWidth; put();
    line.innerHTML = at > 1 ? trail(arcTo(at - 1, w)).map(({ a, b, t }) => `<path data-t="${t}" d="M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}"/>`).join('') : '';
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
    const check = old.querySelector<SVGPathElement>('.ok path'); if (check) check.style.strokeDasharray = '1 2'; play(check, [{ strokeDashoffset: 1.02 }, { strokeDashoffset: 0 }], 380, go + 150);
    play(road.querySelector(`[data-from="${done}"] .walked`), [{ opacity: 0 }, { opacity: 1 }], FLY, go, 'ease-out');
    // полёт
    at = done + 1; const from = hop.style.transform; place();
    const steps = Array.from({ length: 29 }, (_, i): Keyframe => { const u = i / 28, p = onArc(arc, along(u)); return { transform: `translate(${p.x.toFixed(2)}px,${p.y.toFixed(2)}px) scale(${(1 + 0.2 * Math.sin(Math.PI * u)).toFixed(3)})` }; });
    hop.style.transform = from; const fly = play(hop, steps, FLY, go, 'linear')!; fly.onfinish = () => { put(); fly.cancel(); };
    const back = onArc(arc, 1).x < onArc(arc, 0).x;
    strip.animate([{ transform: 'none' }, { transform: 'translateX(-100%)' }], { duration: FLY, delay: go, easing: `steps(${FRAMES})`, direction: back ? 'reverse' : 'normal' });
    const knock = $(hop, '.knock'); play(knock, [{ transform: 'none' }, { transform: 'translateY(5px) scale(1.1,.84)', offset: 0.7 }, { transform: 'none' }], CROUCH + 60, wait, 'ease-in-out');
    if (!end) knock.animate([{ transform: 'none', easing: 'ease-out' }, { transform: `translateX(${side * 9}px) rotate(${side * 7}deg)`, offset: 0.24, easing: 'ease-in-out' }, { transform: `translateX(${side * -2}px)`, offset: 0.66 }, { transform: 'none' }], { duration: 420, delay: hit - 50 });
    else knock.animate([{ transform: 'none' }, { transform: 'translateY(3px) scale(1.1,.86)', offset: 0.3 }, { transform: 'none' }], { duration: 320, delay: hit, easing: 'ease-out' });
    play(hop.querySelector('.shade'), [{ opacity: 1 }, { opacity: 0, offset: 0.15 }, { opacity: 0, offset: 0.8 }, { opacity: 1 }], FLY, go, 'linear');
    for (const p of line.children) play(p, [{ opacity: 0 }, { opacity: 1 }], 160, go + FLY * when(Number((p as SVGElement).dataset.t)) + 40);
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
  let follow = 0 as unknown as ReturnType<typeof setTimeout>, wide = 0;

  const size = new ResizeObserver(() => { const w = road.clientWidth; if (!w || w === wide) return; wide = w; place(); if (!home.classList.contains('on')) way.scrollTop = aim(at); });
  const eye = new IntersectionObserver(([e]) => { if (!e) return; const off = !e.isIntersecting; home.classList.toggle('on', off); home.tabIndex = off ? 0 : -1; if (off) home.classList.toggle('down', e.boundingClientRect.top > e.rootBounds!.top); }, { root: way });
  const goHome = (): void => way.scrollTo({ top: aim(at), behavior: nav.calm() ? 'auto' : 'smooth' });

  s.addEventListener('click', (e) => {
    const t = e.target as Element; if (t.closest('.home')) { goHome(); return; }
    const b = t.closest<HTMLElement>('.node'); if (!b) return;
    if (b.classList.contains('lock')) { if (!nav.calm()) held(b); } else nav.open({ id: 'lesson', n: Number(b.dataset.n) }, b.querySelector('.puck'));
  });

  return {
    el: s,
    start() {
      const back = !!s.closest('.quiet'), box = way.getBoundingClientRect(); wide = road.clientWidth; place();
      way.scrollTop = back && left && (left.done === done || news) ? left.top : aim(at);
      // вернулись из урока, а косточки не видно: сначала показываем, откуда она прыгнет
      if (news) { const y = topOf(at) - way.scrollTop; if (y < 60 || y > way.clientHeight - 30) way.scrollTop = aim(at); jump(back ? 520 : 560); }
      seen.list = done; seen.lock = done + 1; size.observe(road); const mark = road.querySelector('.here') ?? hop; eye.observe(mark);
      if (back || calm) return;
      // появляется по ходу дорожки: от нижних уроков к верхним, и только то, что на экране
      let i = 0;
      for (const x of road.querySelectorAll<HTMLElement>('.node')) { const r = x.getBoundingClientRect(); if (r.bottom < box.top || r.top > box.bottom) continue; x.classList.add('pop'); x.style.setProperty('--i', String(i++)); }
      road.classList.add('enter');
    },
    again: goHome,
    stop() { left = { top: way.scrollTop, done }; clearTimeout(follow); size.disconnect(); eye.disconnect(); },
  };
};
