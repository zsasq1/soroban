/* Слух: что решить по тому, что нейросеть услышала. Без браузера, чтобы проверять тестами */
import type { Tongue } from './types.ts';

/** values — числа и их log-вероятности, лучшее первым; nothing — что числа не было */
export interface Heard { values: readonly (readonly [value: number, logp: number])[]; nothing: number }

/** Насколько число может быть менее вероятно, чем «ничего не сказано». Проверено на 443 числах и сотне посторонних слов от разных людей:
 *  «семья» и «стол» отстают на 8, обычная речь на 11 и больше, числа чаще всего не дальше 4. Между NEAR и FAR просим повторить.
 *  У узбекской сети порог строже: она выбирает из двух языков и чаще ошибается на невнятном */
const NEAR = { ru: -6.5, uz: -5.5 }, FAR = -10;
/** второе число почти так же вероятно: лучше переспросить, чем засчитать ошибку за человека */
const CLOSE = 1;
/** сеть иногда колеблется между «47» и «407», «5009» и «59»: число не той длины менее вероятно */
const LENGTH = 3;

/** «семь остаток один» модуль отдаёт одним числом: 7 + (1 + 1) · миллион */
export const PAIR = 1e6;
/** Какие числа сейчас к месту: поправка к вероятности. digits — сколько цифр в ответе, pair — ждём два числа, частное и остаток */
export const fitOf = (digits: number, pair = false) => (v: number): number => v >= PAIR ? pair ? 0 : Infinity : pair || String(v).length === digits ? 0 : LENGTH;

/** число; 'again' — было похоже на число, но какое, непонятно; null — это не число */
export const judge = ({ values, nothing }: Heard, tongue: Tongue, fit: (v: number) => number): number | 'again' | null => {
  const [a, b] = values.map(([v, p]) => [v, p - fit(v)] as const).filter(([, p]) => p > -Infinity).sort((x, y) => y[1] - x[1]);
  return !a || a[1] - nothing < FAR ? null : a[1] - nothing < NEAR[tongue] || b && a[1] - b[1] < CLOSE ? 'again' : a[0];
};

/** ответ модуля: «47 -1.93;470 -9.08;|-2.45|47.|-0.61» */
export const readHeard = (s: string): Heard => {
  const [list = '', nothing = ''] = s.split('|');
  return { values: list.split(';').filter(Boolean).map((v) => { const [n, p] = v.split(' '); return [Number(n), Number(p)] as const; }), nothing: nothing === '' ? 0 : Number(nothing) };
};

/** Звук с любой частоты в 16 кГц: окно Ханна на sinc, срез чуть ниже 8 кГц, чтобы шипение не сложилось в слова */
export const createDown = (rate: number): (x: Float32Array) => Float32Array => {
  const ratio = rate / 16000, half = Math.ceil(16 * Math.max(1, ratio)), fine = 64, cut = 0.94 / Math.max(1, ratio);
  const table = Float32Array.from({ length: half * fine + 2 }, (_, i) => { const t = i / fine; return t >= half ? 0 : cut * (t ? Math.sin(Math.PI * cut * t) / (Math.PI * cut * t) : 1) * (0.5 + 0.5 * Math.cos(Math.PI * t / half)); });
  let buf = new Float32Array(half), at = half; // место следующего отсчёта внутри buf; перед первым звуком — тишина
  return (x) => {
    const b = new Float32Array(buf.length + x.length); b.set(buf); b.set(x, buf.length);
    const out = new Float32Array(Math.max(0, Math.ceil((b.length - half - at) / ratio))); let n = 0;
    for (; at + half < b.length; at += ratio) {
      let s = 0; const from = Math.ceil(at - half), to = Math.floor(at + half);
      for (let k = Math.max(0, from); k <= to; k++) { const t = Math.abs(k - at) * fine, i = t | 0; s += b[k]! * (table[i]! + (table[i + 1]! - table[i]!) * (t - i)); }
      out[n++] = s;
    }
    const keep = Math.max(0, Math.floor(at) - half); buf = b.slice(keep); at -= keep;
    return out.subarray(0, n);
  };
};
