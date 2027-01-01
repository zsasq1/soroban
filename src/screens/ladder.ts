/* Показ второй части без соробана: лесенка строк, целое из десяти косточек, подписи под делением */
import type { Task } from '../types.ts';
import type { Tenth } from '../lessons2.ts';
import { $, el, nb } from '../ui.ts';
import { billView, emOf } from './pad.ts';

/** Строки встают одна под другой, последняя крупная. Прежние плавно уезжают вверх и уменьшаются, а не прыгают */
export interface Ladder { el: HTMLElement; show(lines: readonly string[], rows?: Task['rows']): void }
export const createLadder = (calm: () => boolean): Ladder => {
  const box = el('<div class="climb"><div class="lad"></div></div>'), lad = $(box, '.lad'); let was: readonly string[] = [], bill: Task['rows'];
  return {
    el: box,
    show(lines, rows) {
      if (rows !== bill) { box.querySelector('.bill')?.remove(); if (rows) box.prepend(el(billView(rows))); bill = rows; }
      // другой пример — строки меняются целиком
      if (!lines.every((l, i) => i >= was.length || l === was[i])) lad.replaceChildren();
      while (lad.children.length > lines.length) lad.lastElementChild!.remove();
      const old = [...lad.children].map((x) => [x, x.getBoundingClientRect()] as const);
      for (const l of lines.slice(lad.children.length)) { const t = nb(l); lad.append(el(`<div style="--em:${emOf(t).toFixed(2)}">${t}</div>`)); }
      if (!calm()) for (const [x, a] of old) { const b = x.getBoundingClientRect(); if (a.height && b.height) x.animate([{ transform: `translateY(${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.height / b.height})` }, { transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.22,1,.36,1)' }); }
      was = lines;
    },
  };
};

/** Целое — десять косточек по 10%. Взятые встают к верху рамы, начатая видна частью */
export interface Ten { el: HTMLElement; show(x: Tenth): void }
export const createTen = (): Ten => {
  const box = el(`<div class="ten" aria-hidden="true"><div class="frame"><div class="hole"><div class="rod"></div>${'<div class="bead"></div>'.repeat(10)}<div class="bead part"></div></div></div><ul></ul></div>`), beads = [...box.querySelectorAll<HTMLElement>('.bead')], ul = $(box, 'ul'), part = beads.pop()!;
  const put = (b: HTMLElement, at: number, up: boolean, o: number): void => { b.style.transform = `translate3d(0,calc(var(--u)*${at + (up ? 0 : 0.83)}),0)`; b.style.setProperty('--o', String(o)); };
  return {
    el: box,
    show({ on, list, total }) {
      const full = Math.floor(on + 1e-6), rest = on - full > 1e-6 ? on - full : 0;
      beads.forEach((b, k) => put(b, k, k < full || (!!rest && k === full), !on || k < full ? 1 : 0.34));
      put(part, full, true, rest ? 1 : 0); part.style.clipPath = `inset(0 ${Math.round(100 - rest * 100)}% 0 0)`;
      const rows = list.map(([p, v], i) => `<li${total && i === list.length - 1 ? ' class="total"' : ''} style="--at:${i + (total && i === list.length - 1 ? 0.2 : 0)}"><span>${p}%</span><b>${v}</b></li>`);
      // уже показанные строки не появляются заново
      while (ul.children.length && ul.children[ul.children.length - 1]!.outerHTML !== rows[ul.children.length - 1]) ul.lastElementChild!.remove();
      for (const r of rows.slice(ul.children.length)) ul.append(el(r));
    },
  };
};

/** Подписи под соробаном в делении: слева q столбиков ответа, пустой, справа b столбиков остатка */
export interface Marks { el: HTMLElement; set(answer: string, left: string): void }
export const createMarks = (q: number, b: number): Marks => {
  const box = el(`<div class="marks" aria-hidden="true" style="--q:${q};--b:${b}"><span><b></b>ответ</span><span><b></b>осталось</span></div>`), [a, r] = box.querySelectorAll('b');
  return { el: box, set(answer, left) { a!.textContent = answer || '\u00A0'; r!.textContent = left || '\u00A0'; } };
};
