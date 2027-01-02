/* Дорожка уроков: где стоит каждый урок, где ждёт косточка и по какой дуге она прыгает. Только числа, рисует screens/lessons.ts.
   Высоты считаются снизу: первый урок внизу, вершина наверху */
import { BLOCKS, LESSONS } from './course.ts';

export interface Spot { x: number; y: number }
export type Arc = readonly [Spot, Spot, Spot, Spot];

/** точек между уроками, добавка на границе уровня, место под первым уроком и над вершиной */
const STEP = 105, GAP = 36, FOOT = 92, SKY = 176;
/** вершина: сюда косточка прыгает после последнего урока */
export const SUMMIT = LESSONS.length + 1;
/** доля ширины, на которую дорожка отходит от середины */
export const SWING = 0.255;
/** −1 слева, 0 посередине, 1 справа. Четыре урока — одна волна */
export const sway = (n: number): number => [-1, 0, 1, 0][n % 4]!;
/** с какой стороны от шайбы подпись: 1 справа, −1 слева. С другой стороны стоят косточка и картинка, поэтому они не спорят с текстом */
export const tagSide = (n: number): number => n % 4 < 2 ? 1 : -1;

const last = BLOCKS.map((b) => b.lessons.at(-1)!.n);
/** уровень получают после этого урока */
export const levelAfter = (n: number): number | null => { const i = last.indexOf(n); return i < 0 ? null : BLOCKS[i]!.kyu; };
const climb = (n: number): number => FOOT + (n - 1) * STEP + GAP * last.filter((l) => l < n).length;
export const TALL = climb(SUMMIT) + SKY;
/** середина шайбы от верхнего края дорожки */
export const topOf = (n: number): number => TALL - climb(n);
/** черта уровня между уроком n и следующим */
export const lineOf = (n: number): number => (topOf(n) + topOf(n + 1)) / 2;
/** где стоит косточка у урока n, когда ширина дорожки w */
export const rest = (n: number, w: number): Spot => n === SUMMIT ? { x: w / 2, y: topOf(n) } : { x: Math.max(24, Math.min(w - 24, w * (0.5 + SWING * sway(n)) - tagSide(n) * 59)), y: topOf(n) + 19 };

/** Дуга прыжка от урока n к следующему. К середине косточка летит снаружи дорожки, от середины перепрыгивает шайбу и проходит между ней и следующей */
export const arcTo = (n: number, w: number): Arc => {
  const a = rest(n, w), b = rest(n + 1, w), d = Math.sign(b.x - a.x) || 1, k = (a.y - b.y) / STEP;
  return sway(n) ? [a, { x: a.x, y: a.y - 57 * k }, { x: b.x - 43 * d, y: b.y + 36 }, b] : [a, { x: a.x + 12 * d, y: a.y - 117 * k }, { x: b.x - 25 * d, y: b.y + 63 * k }, b];
};
export const onArc = ([a, b, c, d]: Arc, t: number): Spot => {
  const s = 1 - t, p = s * s * s, q = 3 * s * s * t, r = 3 * s * t * t, u = t * t * t;
  return { x: a.x * p + b.x * q + c.x * r + d.x * u, y: a.y * p + b.y * q + c.y * r + d.y * u };
};
/** Чёрточки следа ровной длины: начало, конец и доля пути, на которой их оставляет косточка */
export const trail = (arc: Arc, from = 0.27, to = 0.86, dash = 6.5, space = 6.5): { a: Spot; b: Spot; t: number }[] => {
  const N = 160, out: { a: Spot; b: Spot; t: number }[] = []; let prev = onArc(arc, from), run = 0, open: Spot | null = prev;
  for (let i = 1; i <= N; i++) {
    const t = from + (to - from) * i / N, p = onArc(arc, t); run += Math.hypot(p.x - prev.x, p.y - prev.y); prev = p;
    if (open && run >= dash) { out.push({ a: open, b: p, t }); open = null; run = 0; } else if (!open && run >= space) { open = p; run = 0; }
  }
  return out;
};
