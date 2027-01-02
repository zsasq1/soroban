/* Ответ голосом: круглый микрофон рядом с ответом, один и тот же на всех экранах. Включён на одном — слушает на всех: settings.setup.voice */
import type { Nav } from '../types.ts';
import { type Ear, type EarEvents, canHear, listen, packLeft, pullPack, pulling } from '../ear.ts';
import { $, el, icon } from '../ui.ts';

export interface AloudEvents extends Pick<EarEvents, 'fit' | 'talk' | 'heard'> {
  /** сейчас ждём ответ: кольцо показывает громкость */
  live(): boolean;
  /** короткая подпись на месте пустого ответа; keep — пока не сменится */
  tell(text: string, keep?: boolean): void;
  /** нейросети в телефоне нет: предложить скачать, mb — сколько */
  offer(mb: number, take: () => void): void;
}
export interface Aloud { el: HTMLButtonElement; /** включить, если голос включён в настройках; вызывать из нажатия */ wake(): void; mark(): void; skip(): void; stop(): void }

/** микрофон не включился — сами больше не пробуем, пока на него не нажмут; подсказку показываем один раз за запуск */
let refused = false, told = false;

export const createAloud = ({ store }: Nav, on: AloudEvents): Aloud => {
  const b = el<HTMLButtonElement>(`<button type="button" class="ear" aria-pressed="false"><i></i>${icon.mic}</button>`), ring = $(b, 'i'), setup = () => store.data.settings.setup;
  let ear: Ear | null = null, loud = 0, left: number | null = null, off: (() => void) | null = null, dead = false;
  const save = (voice: boolean) => { if (setup().voice !== voice) store.setSettings({ setup: { ...setup(), voice } }); };
  const face = (state: 'on' | 'off' | 'wait' | 'pull') => {
    const heard = state === 'on' || state === 'wait'; b.setAttribute('aria-pressed', String(heard)); b.classList.toggle('wait', state === 'wait'); b.classList.toggle('pull', state === 'pull'); ring.style.transform = '';
    b.setAttribute('aria-label', state === 'pull' ? 'Голос скачивается' : heard ? 'Микрофон включён' : 'Микрофон выключен');
  };
  const look = () => { left = null; void packLeft(setup().tongue).then((n) => { left = n; }); };
  const hear = () => {
    face('wait');
    ear = listen(setup().tongue, {
      fit: on.fit, talk: on.talk, heard: on.heard,
      level(v) { loud = Math.max(v, loud * 0.82); ring.style.transform = `scale(${(1 + (on.live() ? loud : 0) * 0.7).toFixed(3)})`; },
      ready() { face('on'); if (!told) { told = true; on.tell('Назовите число или наберите'); } },
      fail(why) {
        ear = null; refused = true; face('off'); look();
        on.tell(why === 'denied' ? 'Микрофон не разрешён. Набирайте' : why === 'none' ? 'Голос не скачан. Нажмите на микрофон' : 'Микрофон не включился. Набирайте');
      },
    });
  };
  /** загрузка идёт дальше, даже если экран сменился: новый экран подхватывает её здесь */
  const follow = () => {
    const p = pulling(); if (!p) return; const draw = (x: number) => b.style.setProperty('--p', x.toFixed(3));
    face('pull'); draw(p.part); off = p.watch(draw);
    p.done.then(() => { if (dead) return; face('off'); look(); on.tell('Голос скачан. Нажмите на микрофон'); }, () => { if (dead) return; face('off'); look(); on.tell('Не скачалось. Проверьте интернет'); });
  };
  // фокус не забираем: с клавиатуры Enter должен отвечать, а не выключать микрофон
  b.addEventListener('mousedown', (e) => e.preventDefault());
  b.addEventListener('click', () => {
    if (pulling()) return on.tell('Голос скачивается. Пока набирайте');
    if (ear) { ear.stop(); ear = null; face('off'); save(false); on.tell('Микрофон выключен'); return; }
    if (left) return on.offer(left, () => { void pullPack(setup().tongue).done.catch(() => {}); follow(); });
    told = true; refused = false; save(true); hear(); on.tell('Назовите число или наберите');
  });
  b.hidden = !canHear(); if (!b.hidden) { look(); follow(); }
  return {
    el: b, wake() { if (!b.hidden && !ear && !refused && !pulling() && setup().voice) hear(); },
    mark() { ear?.mark(); }, skip() { ear?.skip(); }, stop() { dead = true; off?.(); ear?.stop(); ear = null; },
  };
};
