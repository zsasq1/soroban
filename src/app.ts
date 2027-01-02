/* Навигация: вкладки, внутренние экраны, разбор поверх, шпаргалка */
import type { Nav, Route, Screen, Store, Tab } from './types.ts';
import { $, el, mini, pressMini } from './ui.ts';
import { createStore } from './store.ts';
import { todayTab } from './screens/today.ts';
import { meTab } from './screens/me.ts';
import { freeScreen, setupScreen, trainTab } from './screens/train.ts';
import { sessionScreen } from './screens/session.ts';
import { tableScreen } from './screens/table.ts';
import { flashScreen } from './screens/flash.ts';
import { lookScreen } from './screens/look.ts';
import { explainScreen, resultsScreen } from './screens/results.ts';
import { lessonsTab, warmLessons } from './screens/lessons.ts';
import { lessonScreen } from './screens/lesson.ts';
import { kyuScreen } from './screens/kyu.ts';
import { sheetView } from './screens/sheet.ts';
import { sawAll } from './unlock.ts';
import { keepFresh } from './update.ts';

const TABS: [Tab, string][] = [['today', 'Сегодня'], ['lessons', 'Уроки'], ['train', 'Тренировка'], ['me', 'Я']];
const BACK = 'soroban-back';
const GLIDE = 'cubic-bezier(.32,.72,0,1)';

const make = (nav: Nav, r: Route): Screen => {
  switch (r.id) {
    case 'lesson': return lessonScreen(nav, r);
    case 'setup': return setupScreen(nav, r);
    case 'warmup': case 'examples': case 'drill': case 'tasks': return sessionScreen(nav, r);
    case 'flash': return flashScreen(nav, r);
    case 'look': return lookScreen(nav, r);
    case 'results': return resultsScreen(nav, r);
    case 'explain': return explainScreen(nav, r);
    case 'kyu': return kyuScreen(nav, r);
    case 'table': return tableScreen(nav);
    case 'free': return freeScreen(nav);
  }
};
const tabs: Record<Tab, (nav: Nav) => Screen> = { today: todayTab, lessons: lessonsTab, train: trainTab, me: meTab };

class App implements Nav {
  store: Store;
  private root: HTMLElement;
  private body = el('<main class="body"></main>');
  private bar = el('<nav class="tabs" aria-label="Разделы"></nav>');
  private cur: Tab = 'today';
  private page: Screen | null = null;
  private full: Screen | null = null;
  private top: { s: Screen; done?: () => void } | null = null;
  private sh: HTMLElement | null = null;
  private plate: HTMLElement | null = null;
  private shut = '';

  constructor(root: HTMLElement, store: Store) {
    this.root = root; this.store = store; sawAll(store);
    // без этого Safari на iPhone не включает :active
    document.addEventListener('touchstart', () => {}, { passive: true });
    TABS.forEach(([id, name], i) => { const b = el(`<button data-tab="${id}">${mini(i + 1)}<span>${name}</span></button>`); this.bar.append(b); });
    root.replaceChildren(this.body, this.bar); pressMini(this.bar);
    root.addEventListener('click', (e) => {
      const t = (e.target as Element).closest<HTMLElement>('[data-tab],[data-close],[data-sheet],[data-unsheet],.veil'); if (!t) return;
      if (t.dataset.tab) this.tab(t.dataset.tab as Tab);
      else if ('close' in t.dataset) { if (this.top) this.closeOver(); else this.close(); }
      else this.sheet('sheet' in t.dataset);
    });
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') { if (this.sh) this.sheet(false); else if (this.top) this.closeOver(); else if (this.full) this.close(); else return; e.preventDefault(); return; }
      if (this.sh) return;
      if ((this.top?.s ?? this.full ?? this.page)?.key?.(e)) e.preventDefault();
    });
    const motion = () => document.documentElement.classList.toggle('calm', !store.data.settings.motion);
    motion(); store.onchange(motion);
    // после обновления возвращаемся туда же, где были, и без повторного появления строк
    const back = sessionStorage.getItem(BACK); sessionStorage.removeItem(BACK);
    if (back) { const { tab, y } = JSON.parse(back) as { tab: Tab; y: number }; this.cur = tab; this.draw(true); this.scroller().scrollTop = y; } else this.tab('today');
    if (this.cur !== 'lessons') setTimeout(() => { if (this.cur !== 'lessons' && this.idle()) warmLessons(this); }, 1200);
  }

  private scroller(): HTMLElement { return this.body.querySelector<HTMLElement>('.scroll,.scrolls') ?? this.body; }
  idle(): boolean { return !this.full && !this.top && !this.sh && !document.querySelector('dialog[open]'); }
  leave(): void { sessionStorage.setItem(BACK, JSON.stringify({ tab: this.cur, y: this.scroller().scrollTop })); }

  calm(): boolean { return !this.store.data.settings.motion || matchMedia('(prefers-reduced-motion:reduce)').matches; }

  private draw(quiet: boolean): void {
    this.page?.stop?.(); this.page = tabs[this.cur](this); this.body.classList.toggle('quiet', quiet);
    if (this.body.firstChild !== this.page.el) this.body.replaceChildren(this.page.el); this.page.start?.();
    for (const b of this.bar.children as HTMLCollectionOf<HTMLElement>) if (b.dataset.tab === this.cur) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  private lock(): void { const on = !!this.full; this.body.inert = this.bar.inert = on; if (this.full) this.full.el.inert = !!this.top || !!this.sh; if (this.top) this.top.s.el.inert = !!this.sh; }
  private dialog(s: Screen): void { s.el.setAttribute('role', 'dialog'); s.el.setAttribute('aria-modal', 'true'); s.el.tabIndex = -1; }

  tab(t: Tab): void { if (this.full) this.close(); const same = this.cur === t && !!this.page; if (same && this.page!.again) { this.page!.again(); return; } this.cur = t; this.draw(same); }

  open(r: Route, from?: Element | null): void {
    const had = this.full, calm = this.calm();
    let rect: DOMRect | null = null;
    if (from && !had && this.body.contains(from)) rect = from.getBoundingClientRect();
    this.dropSheet(); this.dropOver();
    had?.stop?.();
    const s = make(this, r); this.dialog(s); this.root.append(s.el);
    if (rect) {
      const b = this.root.getBoundingClientRect(), sx = rect.width / b.width, sy = rect.height / b.height;
      this.shut = `translate(${rect.left - b.left}px,${rect.top - b.top}px) scale(${sx},${sy})`;
      this.plate?.remove(); const p = this.plate = el('<div class="plate"></div>'); p.style.borderRadius = `${22 / sx}px / ${22 / sy}px`;
      this.root.insertBefore(p, s.el);
      p.animate([{ transform: this.shut }, { transform: 'none' }], { duration: calm ? 1 : 420, easing: GLIDE });
      s.el.animate([{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1 }], { duration: calm ? 1 : 340, easing: 'ease-out' });
    } else s.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: calm ? 1 : 160, easing: 'ease-out' });
    if (had) { const old = had.el; old.inert = true; setTimeout(() => old.remove(), calm ? 0 : 160); }
    this.full = s; this.lock(); s.el.focus({ preventScroll: true }); s.start?.();
  }

  close(): void {
    const s = this.full; if (!s) return;
    const calm = this.calm(), p = this.plate; this.dropSheet(); this.dropOver(); s.stop?.(); this.full = null; this.plate = null;
    this.draw(true); this.lock(); s.el.inert = true; s.el.style.pointerEvents = 'none';
    s.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: calm ? 1 : 130, fill: 'forwards' }).onfinish = () => s.el.remove();
    if (p) { p.style.pointerEvents = 'none'; p.animate([{ transform: 'none', opacity: 1 }, { transform: this.shut, opacity: 1, offset: 0.85 }, { transform: this.shut, opacity: 0 }], { duration: calm ? 1 : 300, easing: GLIDE, fill: 'forwards' }).onfinish = () => p.remove(); }
    this.bar.querySelector<HTMLElement>('[aria-current]')?.focus({ preventScroll: true });
  }

  over(r: Route, onclose?: () => void): void {
    this.dropSheet(); this.dropOver(); const s = make(this, r); this.dialog(s); s.el.classList.add('overlay'); this.root.append(s.el);
    s.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: this.calm() ? 1 : 160, easing: 'ease-out' });
    this.top = onclose ? { s, done: onclose } : { s }; this.lock(); s.el.focus({ preventScroll: true }); s.start?.();
  }
  closeOver(): void { const t = this.top; if (!t) return; this.dropOver(); this.full?.el.focus({ preventScroll: true }); t.done?.(); }
  private dropOver(): void { const t = this.top; if (!t) return; this.top = null; t.s.stop?.(); t.s.el.remove(); this.lock(); }

  sheet(open: boolean): void {
    if (open) {
      if (this.sh) return; const s = this.sh = sheetView(this); this.root.append(s); this.lock(); s.classList.add('shown'); void s.offsetWidth; s.classList.add('open');
      $(s, '[data-unsheet]').focus({ preventScroll: true });
    } else if (this.sh) { const s = this.sh; this.sh = null; this.lock(); s.classList.remove('open'); setTimeout(() => s.remove(), this.calm() ? 0 : 220); this.root.querySelector<HTMLElement>('.full:not([inert]) [data-sheet]')?.focus({ preventScroll: true }); }
  }
  private dropSheet(): void { this.sh?.remove(); this.sh = null; }
}

const app = new App($(document, '#app'), createStore());
/* для проверок из консоли и автотестов */
(globalThis as unknown as { soroban: App }).soroban = app;
// счётчик кадров лежит отдельным файлом: он нужен только для проверки
if (new URLSearchParams(location.search).has('fps')) { const s = document.createElement('script'); s.src = `fps.js?v=${document.documentElement.dataset.v ?? ''}`; document.head.append(s); }
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !new URLSearchParams(location.search).has('dev')) addEventListener('load', () => keepFresh(app));
