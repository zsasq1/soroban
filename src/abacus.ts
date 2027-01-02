/* Соробан: косточки, касания, показ ходов */
import type { AbacusOptions, AbacusView, Move } from './types.ts';
import type { HandView } from './hand.ts';
import { ease } from './ease.ts';
import { el, num } from './ui.ts';

const BEAM = 10, FRAME = 14, LABELS = 40, /** воздух сверху и снизу, чтобы рама не липла к соседям */ AIR = 12;
/** ширина столбика к высоте косточки: одна на всех экранах, косточки нигде не сплющены и не вытянуты */
const SHAPE = 1.45, /** просвет сбоку от косточки, в долях столбика */ SIDE = .045;
const PLACES = ['Единицы', 'Десятки', 'Сотни', 'Тысячи', 'Десятки тысяч', 'Сотни тысяч', 'Миллионы'];

/** Ход, который сейчас делает палец или показ: какие косточки едут и какая часть пути пройдена */
interface Slide { move: Move; beads: number[]; u: number }
interface Drag extends Slide { y0: number; moved: boolean; lastY: number; lastT: number; speed: number }

const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
const media = (q: string): boolean => matchMedia(q).matches;
const calm = (): boolean => document.documentElement.classList.contains('calm') || media('(prefers-reduced-motion:reduce)');
/** цифра после хода или null, если такой ход невозможен */
const after = (d: number, m: Move): number | null => {
  if (m.part === 'heaven') return m.n === (d >= 5 ? -1 : 1) ? d + m.n * 5 : null;
  const e = d % 5 + m.n; return Number.isInteger(m.n) && m.n !== 0 && e >= 0 && e <= 4 ? d + m.n : null;
};
/** куда по экрану идут косточки: 1 — вниз, −1 — вверх */
const way = (m: Move): number => (m.part === 'heaven' ? m.n : -m.n) > 0 ? 1 : -1;

/* ---------- Рука: одна на всю страницу ---------- */
let hand: HandView | null = null, handJob: Promise<HandView | null> | null = null, owner: Soroban | null = null;
const loadHand = (): Promise<HandView | null> => handJob ??= new Promise<HandView | null>((ok) => {
  const s = document.createElement('script'); s.src = `hand.js?v=${document.documentElement.dataset.v ?? ''}`;
  s.onerror = () => ok(null);
  s.onload = () => { const h = window.SorobanHand?.(); if (!h) ok(null); else void h.ready.then((good) => ok(hand = good ? h : null)); };
  document.head.append(s);
});
let asked = false;
/** Загрузить и собрать руку заранее, когда странице нечем заняться. Вызывается само при создании первого соробана */
export const prepareHand = (): void => {
  if (asked) return; asked = true;
  const go = () => void loadHand();
  if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 2000 }); else setTimeout(go, 300);
};

class Soroban implements AbacusView {
  readonly el: HTMLElement;
  private v: number[];
  private h = 45;
  private w = 65;
  private gap = 3;
  private o: AbacusOptions;
  private touch = false;
  /** по столбикам: [верхняя, нижние четыре] */
  private beads: HTMLElement[][] = [];
  private cols: HTMLElement[] = [];
  private labels: HTMLElement[] = [];
  private inner: HTMLElement;
  private drags = new Map<number, Drag>();
  /** номер текущего показа или волны; сменился — старый показ прекращается */
  private run = 0;
  private sliding: Slide | null = null;
  private busy = false;
  private withHand = false;
  private timer = 0;
  private frame = 0;
  private wake: (() => void) | null = null;
  private box: HTMLElement | null = null;
  private view = '';
  private ro: ResizeObserver;

  constructor(o: AbacusOptions) {
    this.o = o; const n = o.cols; this.v = Array<number>(n).fill(0);
    this.el = el(`<div class="ab${o.hint ? ' hint' : ''}" style="--n:${n}"><div class="ab-in"></div></div>`);
    this.inner = this.el.firstElementChild as HTMLElement;
    const beam = el('<div class="beam"></div>');
    for (let c = 0; c < n; c++) {
      this.inner.append(el(`<div class="rod" style="--c:${c}"></div>`));
      const set = Array.from({ length: 5 }, () => el('<div class="bead"></div>')); this.beads.push(set); this.inner.append(...set);
      // в делении крупная точка отмечает единицы ответа, обычная — единицы делимого
      const p = n - 1 - c; if (o.split ? !p || p === o.split + 1 : p % 3 === 0) beam.append(el(`<i${o.split && p ? ' class="unit-dot"' : ''} style="--c:${c}"></i>`));
    }
    this.inner.append(beam);
    for (let c = 0; c < n; c++) { const s = el(`<div class="col" style="--c:${c}"></div>`); s.addEventListener('keydown', (e) => this.key(e, c)); this.cols.push(s); this.inner.append(s); }
    if (o.labels) { const row = el('<div class="labels" aria-hidden="true"></div>'); for (let c = 0; c < n; c++) this.labels.push(el('<span>0</span>')); row.append(...this.labels); this.el.append(row); }
    this.el.addEventListener('pointerdown', (e) => this.down(e));
    this.el.addEventListener('pointermove', (e) => this.move(e));
    this.el.addEventListener('pointerup', (e) => this.up(e, true));
    this.el.addEventListener('pointercancel', (e) => this.up(e, false));
    this.el.addEventListener('lostpointercapture', (e) => this.up(e, false));
    this.setTouch(!!o.touch); this.draw();
    /* Родитель неизвестен, пока соробан не вставят в страницу. Точка на планке всегда 4×4, её «появление» и есть вставка */
    this.ro = new ResizeObserver(() => this.fit());
    this.ro.observe(beam.firstElementChild as HTMLElement);
    prepareHand();
  }

  /** как назвать столбик; p — место справа, с нуля */
  private name(p: number): string | undefined { const b = this.o.split; return !b ? PLACES[p] : p === b ? 'Пустой столбик' : p < b ? `Осталось: ${PLACES[p]!.toLowerCase()}` : `Ответ: ${PLACES[p - b - 1]!.toLowerCase()}`; }
  get value(): number { return Number(this.v.join('')); }

  /* ---------- Размер ---------- */
  private fit(): void {
    const p = this.el.parentElement;
    if (p !== this.box) {
      if (this.box) this.ro.unobserve(this.box);
      this.box = p; this.view = '';
      if (p) requestAnimationFrame(() => { if (this.box === p) this.ro.observe(p); });
    }
    if (!p || !p.clientWidth || !p.clientHeight) return;
    const px = (s: string): number => parseFloat(s) || 0, s = getComputedStyle(p), n = this.v.length, big = media('(min-width:900px)');
    const W = p.clientWidth - px(s.paddingLeft) - px(s.paddingRight) - 2 * FRAME;
    let H = p.clientHeight - px(s.paddingTop) - px(s.paddingBottom) - 2 * FRAME - BEAM - AIR - (this.o.labels ? LABELS : 0);
    if (s.display.includes('flex') && s.flexDirection.startsWith('column')) for (const x of p.children) {
      const c = getComputedStyle(x); if (x === this.el || c.display === 'none' || c.position === 'absolute' || c.position === 'fixed') continue;
      H -= (x as HTMLElement).offsetHeight + px(c.marginTop) + px(c.marginBottom) + px(s.rowGap);
    }
    const cap = Math.min(big ? 62 : n < 5 ? 50 : clamp(innerWidth * 46 / 390, 45, 54), this.o.maxBead ?? 99);
    const h = Math.floor(clamp(Math.min(H / 7, W / n / SHAPE), Math.min(16, cap), cap)), w = Math.floor(Math.min(W / n, h * SHAPE));
    /* Сменился текст рядом — места стало чуть больше. Не дёргаемся: растём, только если прибавка заметна или повернули экран */
    const view = `${innerWidth}×${innerHeight}×${p.clientWidth}`;
    if (view === this.view && h > this.h && h < this.h * 1.18) return;
    this.view = view;
    if (h === this.h && w === this.w) return;
    this.h = h; this.w = w; this.el.style.setProperty('--h', h + 'px'); this.gap = Math.max(1, Math.round(w * SIDE)); this.el.style.setProperty('--w', w + 'px'); this.el.style.setProperty('--gap', this.gap + 'px');
    this.still(() => { this.draw(); for (const s of [...this.drags.values(), ...(this.sliding ? [this.sliding] : [])]) this.shift(s, s.u); });
    if (this.withHand && hand) this.stage(hand);
  }

  /* ---------- Рисование ---------- */
  /** i = −1 — верхняя косточка, 0…3 — нижние сверху вниз; on — прижата к планке */
  private y(i: number, on: boolean): number { return i < 0 ? (on ? this.h : 0) : 2 * this.h + BEAM + (i + (on ? 0 : 1)) * this.h; }
  private put(c: number, i: number, y: number, on: boolean, held: boolean): void {
    const b = this.beads[c][i + 1]; b.classList.toggle('on', on); b.classList.toggle('held', held);
    b.style.transform = `translate3d(${c * this.w + this.gap}px,${y}px,0)`;
  }
  private drawCol(c: number): void {
    const d = this.v[c], e = d % 5, held = (i: number) => [...this.drags.values()].some((g) => g.move.col === c && g.beads.includes(i));
    if (!held(-1)) this.put(c, -1, this.y(-1, d >= 5), d >= 5, false);
    for (let i = 0; i < 4; i++) if (!held(i)) this.put(c, i, this.y(i, i < e), i < e, false);
    if (this.labels[c]) this.labels[c].textContent = String(d);
    this.cols[c].setAttribute('aria-valuenow', String(d));
    const b = this.o.split, v = this.value; this.el.setAttribute('aria-label', b ? `Соробан. Ответ ${num(Math.floor(v / 10 ** (b + 1)))}, осталось ${num(v % 10 ** b)}` : `Соробан, число ${num(v)}`);
  }
  private draw(): void { for (let c = 0; c < this.v.length; c++) this.drawCol(c); }
  /** поставить косточки без перехода */
  private still(f: () => void): void { this.el.classList.add('still'); f(); void this.inner.offsetWidth; this.el.classList.remove('still'); }

  private slide(move: Move): Slide {
    const e = this.v[move.col] % 5, n = move.n;
    return { move, u: 0, beads: move.part === 'heaven' ? [-1] : n > 0 ? Array.from({ length: n }, (_, k) => e + k) : Array.from({ length: -n }, (_, k) => e + n + k) };
  }
  /** сдвинуть группу косточек на долю пути u */
  private shift(s: Slide, u: number): void {
    const on = s.move.n > 0; s.u = u;
    for (const i of s.beads) { const a = this.y(i, !on); this.put(s.move.col, i, a + (this.y(i, on) - a) * u, u > 0.35 ? on : !on, true); }
  }
  private commit(m: Move): void { const d = after(this.v[m.col], m); if (d !== null) this.v[m.col] = d; }

  /* ---------- Число ---------- */
  set(value: number, still = false): void {
    this.halt(); const n = this.v.length, s = String(Math.max(0, Math.trunc(value) || 0)).padStart(n, '0').slice(-n);
    this.v = [...s].map(Number); if (still) this.still(() => this.draw()); else this.draw();
  }
  async clear(): Promise<void> {
    this.stop(); const run = this.run, quick = calm();
    for (let c = 0; c < this.v.length; c++) { this.v[c] = 0; this.drawCol(c); if (!quick) { await this.wait(45); if (run !== this.run) return; } }
    this.o.onchange?.(this.value);
  }

  /* ---------- Касания: каждый палец ведёт свою группу косточек ---------- */
  setTouch(on: boolean): void {
    if (!on && this.drags.size) { this.drags.clear(); this.draw(); }
    this.touch = on; this.el.classList.toggle('touch', on);
    /* внутри role="img" ползунки не видны программе чтения с экрана, поэтому при касаниях — группа */
    this.el.setAttribute('role', on ? 'group' : 'img');
    this.cols.forEach((s, c) => {
      const a: Record<string, string> = { role: 'slider', tabindex: '0', 'aria-orientation': 'vertical', 'aria-valuemin': '0', 'aria-valuemax': '9', 'aria-label': this.name(this.cols.length - 1 - c) ?? `Столбик ${c + 1}` };
      for (const k in a) if (on) s.setAttribute(k, a[k]); else s.removeAttribute(k);
    });
  }
  private down(ev: PointerEvent): void {
    if (!this.touch || ev.button !== 0) return;
    ev.preventDefault(); if (this.busy) this.stop();
    /* столбик ловит палец по всей ширине, вместе с рамой: на маленьком соробане в косточку трудно попасть */
    const r = this.inner.getBoundingClientRect(), c = clamp(Math.floor((ev.clientX - r.left) / this.w), 0, this.v.length - 1), y = ev.clientY - r.top;
    const d = this.v[c], e = d % 5, top = 2 * this.h + BEAM; let move: Move;
    if (y < top - BEAM / 2) move = { col: c, part: 'heaven', n: d >= 5 ? -1 : 1 };
    else {
      /* строк пять, косточек четыре: строка e пустая, в ней выбираем ближайшую косточку */
      const row = clamp((y - top) / this.h, 0, 4.99), k = Math.floor(row), i = clamp(k < e || (k === e && row - k < 0.5) ? Math.min(k, e - 1) : Math.max(k - 1, e), 0, 3);
      move = { col: c, part: 'earth', n: i < e ? i - e : i - e + 1 };
    }
    for (const g of this.drags.values()) if (g.move.col === c && g.move.part === move.part) return;
    this.el.setPointerCapture(ev.pointerId);
    this.drags.set(ev.pointerId, { ...this.slide(move), y0: ev.clientY, moved: false, lastY: ev.clientY, lastT: ev.timeStamp, speed: 0 });
  }
  private move(ev: PointerEvent): void {
    const g = this.drags.get(ev.pointerId); if (!g) return;
    const k = way(g.move), dt = ev.timeStamp - g.lastT;
    if (Math.abs(ev.clientY - g.y0) > 4) g.moved = true;
    if (dt > 0) { g.speed = g.speed * 0.4 + (ev.clientY - g.lastY) * k / dt * 0.6; g.lastY = ev.clientY; g.lastT = ev.timeStamp; }
    this.shift(g, clamp((ev.clientY - g.y0) * k / this.h, 0, 1));
  }
  private up(ev: PointerEvent, ok: boolean): void {
    const g = this.drags.get(ev.pointerId); if (!g) return; this.drags.delete(ev.pointerId);
    /* касание, свайп дальше трети пути или короткий быстрый щелчок; щелчок назад отменяет */
    const speed = ev.timeStamp - g.lastT < 60 ? g.speed : 0, done = ok && (!g.moved || (speed > 0.35 && g.u > 0.1) || (speed > -0.35 && g.u > 0.35));
    if (done) this.commit(g.move); this.drawCol(g.move.col); if (done) this.o.onchange?.(this.value);
  }
  private key(e: KeyboardEvent, c: number): void {
    const k = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0; if (!k || !this.touch || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault(); e.stopPropagation(); if (this.busy) this.stop();
    const d = clamp(this.v[c] + k, 0, 9); if (d === this.v[c] || [...this.drags.values()].some((g) => g.move.col === c)) return;
    this.v[c] = d; this.drawCol(c); this.o.onchange?.(this.value);
  }

  /* ---------- Показ ---------- */
  /** остановить всё, что движется само; недоведённый ход округляется до ближайшего целого */
  private halt(): void {
    this.run++; clearTimeout(this.timer); cancelAnimationFrame(this.frame);
    const s = this.sliding; this.sliding = null; if (s && s.u >= 0.5) this.commit(s.move);
    this.drags.clear(); this.busy = false;
    if (this.withHand) { this.withHand = false; if (owner === this) { owner = null; hand?.hide(); } }
    const w = this.wake; this.wake = null; w?.();
  }
  stop(): void { this.halt(); this.draw(); }
  private wait(ms: number): Promise<void> { clearTimeout(this.timer); return new Promise((ok) => { this.wake = ok; this.timer = window.setTimeout(ok, ms); }); }
  /** провести косточки; время берём из кадра — тем же временем живёт рука */
  private glide(s: Slide, ms: number): Promise<void> {
    this.sliding = s; const t0 = performance.now(), quick = calm();
    return new Promise((ok) => {
      this.wake = ok;
      const tick = (now: number) => { const t = quick ? 1 : (now - t0) / ms; this.shift(s, ease(t)); if (t < 1) this.frame = requestAnimationFrame(tick); else ok(); };
      this.frame = requestAnimationFrame(tick);
    });
  }
  /** холст руки: вся ширина экрана слева от соробана, чтобы предплечье уходило за край */
  private stage(H: HandView): number {
    const a = (this.el.closest('#app') ?? document.documentElement).getBoundingClientRect(), r = this.el.getBoundingClientRect(), x = r.left - a.left, y = r.top - a.top;
    /* рука растёт и уменьшается вместе с косточками; в обычных размерах (42–46) не меняется */
    const k = clamp(this.h < 42 ? this.h / 42 : this.h > 46 ? this.h / 46 : 1, 0.65, 1.35), up = Math.round(clamp(y, 0, 70 * k));
    H.stage({ host: this.el, left: -x, top: -up, width: Math.round(Math.min(a.width, x + r.width + 40)), height: Math.round(Math.min(up + r.height + 150 * k, up - y + a.height)), scale: 200 * k, dark: media('(prefers-color-scheme:dark)') });
    return k;
  }

  async play(moves: Move[], { slow = true, hand: wanted = true }: { slow?: boolean; hand?: boolean } = {}): Promise<boolean> {
    this.stop(); const run = this.run, off = () => run !== this.run;
    const v = [...this.v]; for (const m of moves) { const d = v[m.col] === undefined ? null : after(v[m.col], m); if (d === null) { console.error('Невозможный ход', m, 'на числе', v.join('')); return false; } v[m.col] = d; }
    if (!moves.length) return true;
    this.busy = true; this.fit();
    let H: HandView | null = null, k = 1;
    // ждём только в первый раз: лучше пауза, чем показ без руки
    if (wanted) { H = await Promise.race([loadHand(), this.wait(3000).then(() => null)]); if (off()) return false; }
    if (H && this.el.isConnected) {
      if (owner && owner !== this) owner.stop();
      owner = this; this.withHand = true; H.calm = calm(); k = this.stage(H);
    } else H = null;
    const pace = slow ? 1 : 0.42; let first = true, x = 0, y = 0;
    for (const m of moves) {
      const s = this.slide(m), on = m.n > 0, up = way(m) < 0, thumb = up && m.part === 'earth';
      /* палец стоит на крайней косточке группы, с той стороны, откуда её толкает */
      const lead = up ? s.beads.at(-1)! : s.beads[0], at = (state: boolean) => FRAME + this.y(lead, state) + this.h * (thumb ? 0.62 : up ? 0.6 : 0.4);
      const bend = thumb || !up ? 0 : 1; x = FRAME + (m.col + 0.5) * this.w + (thumb ? 2 : 0); y = at(!on);
      if (first) {
        first = false; if (H && !H.visible) H.place(x - 58 * k, y + 74 * k, thumb, bend);
        H?.use(thumb); H?.lift(1); H?.show(); H?.go(x, y, 620 * pace, -16 * k, bend); await this.wait(470 * pace);
      } else { H?.use(thumb); H?.go(x, y, 430 * pace, -9 * k, bend); await this.wait(330 * pace); }
      if (off()) return false;
      H?.lift(0); await this.wait(210 * pace); if (off()) return false;
      y = at(on); H?.go(x, y, 520 * pace, 0, 1 - bend); await this.glide(s, 520 * pace); if (off()) return false;
      this.sliding = null; this.commit(m); this.drawCol(m.col); H?.lift(0.55); await this.wait(slow ? 520 : 150); if (off()) return false;
    }
    if (H) { H.lift(1); H.go(x - 34 * k, y + 40 * k, 420, 8 * k, 0); await this.wait(60); if (off()) return false; H.hide(300); }
    if (owner === this) owner = null; this.withHand = this.busy = false; this.wake = null; return true;
  }

  fade(opacity: number): void { this.el.style.opacity = opacity >= 1 ? '' : String(opacity); }
  destroy(): void { this.halt(); this.touch = false; this.box = null; this.ro.disconnect(); }
}

export const createAbacus = (o: AbacusOptions): AbacusView => new Soroban(o);
