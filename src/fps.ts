/* Счётчик кадров для проверки плавности на настоящем телефоне: страница с ?fps в адресе.
   Строка: кадров за последнюю секунду · самый долгий кадр, мс · пропущено кадров. Нажатие обнуляет два последних */
import { el } from './ui.ts';

const showFps = (): void => {
  const box = el(`<button type="button" tabindex="-1" aria-label="Счётчик кадров, нажмите, чтобы обнулить" style="position:fixed;z-index:99;left:0;bottom:0;padding:3px 8px;border-radius:0 8px 0 0;font:600 11px/14px ui-monospace,Menlo,monospace;color:#fff;background:#000a"></button>`);
  const text = document.createTextNode('…'); box.append(text); document.body.append(box);
  let times: number[] = [], last = 0, longest = 0, lost = 0, shown = 0;
  const reset = (): void => { longest = lost = 0; };
  box.addEventListener('pointerdown', (e) => { e.preventDefault(); reset(); text.data = '…'; });
  /* страница была в фоне — это не пропущенные кадры */
  document.addEventListener('visibilitychange', () => { last = 0; times = []; });
  const tick = (now: number): void => {
    if (last) {
      const gap = now - last; times.push(now); while (times[0] < now - 1000) times.shift();
      /* частота экрана (60 или 120) — по обычному, срединному промежутку последних кадров */
      if (times.length > 20) {
        const gaps = times.slice(-60).map((t, i, a) => i ? t - a[i - 1] : 0).slice(1).sort((a, b) => a - b), usual = gaps[gaps.length >> 1];
        if (gap > usual * 1.5) lost += Math.round(gap / usual) - 1; longest = Math.max(longest, gap);
      }
      if (now - shown > 500) { shown = now; text.data = `${times.length} к/с · ${Math.round(longest)} мс · пропущено ${lost}`; }
    }
    last = now; requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};
showFps();
