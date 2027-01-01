/* Вкладка «Уроки»: блоки по кю, сданные, текущий, закрытые */
import type { LessonInfo, Nav, Screen } from '../types.ts';
import { BLOCKS, PART1, levelName } from '../course.ts';
import { el, icon } from '../ui.ts';

/** где остановилась прокрутка: вернулись из урока, сданного ещё раз, — список стоит там же */
let left: { top: number; done: number } | null = null;

export const lessonsTab = (nav: Nav): Screen => {
  const { done, draft } = nav.store.data;
  const row = ({ n, title, formula }: LessonInfo): string => {
    const state = n <= done ? 'done' : n === done + 1 ? 'here' : 'lock', note = draft?.n === n ? '<small>Начат, можно продолжить</small>' : n > PART1 ? `<small>${formula}</small>` : '';
    const label = `Урок ${n}. ${title}. ${state === 'done' ? 'Сдан' : state === 'here' ? 'Текущий урок' : `Закрыт, откроется после урока ${n - 1}`}`;
    return `<button type="button" class="row ${state}" data-n="${n}" aria-label="${label}"${state === 'lock' ? ' disabled' : ''}><span class="n">${n}</span><span class="grow">${title}${note}</span>${state === 'done' ? `<span class="ok">${icon.check}</span>` : state === 'here' ? icon.chev : icon.lock}</button>`;
  };
  const s = el(`<section class="screen tab scroll course"><h1>Уроки</h1>${BLOCKS.map((b) => `<h3${b.about ? ' class="lvl"' : ''}><span>${levelName(b.kyu)}</span>${b.about ? `<span>${b.about}</span>` : ''}</h3><div class="group">${b.lessons.map(row).join('')}</div>`).join('')}</section>`);
  s.addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLElement>('.row'); if (b) nav.open({ id: 'lesson', n: Number(b.dataset.n) }, b); });

  return {
    el: s,
    start() {
      const back = !!s.closest('.quiet'), box = s.getBoundingClientRect(), bottom = innerHeight - parseFloat(getComputedStyle(s).paddingBottom);
      if (back && left?.done === done) s.scrollTop = left.top;
      else {
        // текущий урок ставим посередине, но только если он не виден и так вместе со следующим
        const here = s.querySelector('.here')?.getBoundingClientRect();
        if (here && here.bottom + here.height > bottom) s.scrollTop = here.top - box.top - (bottom - box.top - here.height) / 2;
      }
      if (back) return;
      // каскад только у того, что на экране: размытие у шестидесяти строк сразу дорого
      let i = 0;
      for (const x of s.querySelectorAll<HTMLElement>('h3,.group,.row')) {
        const r = x.getBoundingClientRect(); if (r.bottom < box.top || r.top > innerHeight) continue;
        x.classList.add(x.matches('.group') ? 'up' : 'lit'); x.style.setProperty('--i', String(x.matches('.group') ? i : i++));
      }
    },
    stop() { left = { top: s.scrollTop, done }; },
  };
};
