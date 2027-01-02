/* Предметы вдоль дорожки. Рисует tools/path.py, имена с отпечатком подставляет build.mjs */
declare const ART: Record<string, string>;

/** что стоит у нечётных уроков, снизу вверх */
const ORDER = ['rod', 'pouch', 'soroban', 'torii', 'tea', 'daruma', 'koma', 'lantern', 'stones', 'kokeshi', 'bonsai', 'geta', 'goban', 'fan', 'kendama', 'bridge', 'bamboo', 'drum', 'matcha', 'wagasa', 'furin', 'sakura', 'tansu', 'andon', 'crane', 'ink', 'pagoda', 'scroll', 'daruma'];
/** дарума получает второй глаз, когда цель достигнута: первая — за 8 кю, вторая — за всю дорожку */
export const sightAt = (n: number, done: number): string | undefined => { const name = n % 2 ? ORDER[(n - 1) / 2] : undefined; return name === 'daruma' && done >= (n === 11 ? 11 : 60) ? 'wish' : name; };

/** картинки живут между открытиями вкладки: при возврате из урока они уже раскодированы и не мигают */
const kept = new Map<string, HTMLImageElement>();
export const art = (name: string, n = 0): HTMLImageElement => {
  const key = name + n; let i = kept.get(key);
  if (!i) {
    i = new Image(); kept.set(key, i); i.alt = ''; i.draggable = false; i.decoding = 'async'; i.className = 'sight wait'; if (name !== 'bead') i.loading = 'lazy';
    const shown = i; i.onload = () => shown.classList.remove('wait'); i.src = ART[name]!;
  }
  return i;
};
