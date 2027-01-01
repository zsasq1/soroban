/* ЗАГОТОВКА. Субагент «Тренировка» заменит содержимое, подписи сохранить: этим же пользуется экран урока */
import type { Problem } from '../types.ts';
import { el } from '../ui.ts';
/** цифровая панель: 1 2 3 сверху, «Стереть» и «Готово». press(key) — для клавиатуры Mac, вернёт true, если клавиша подошла */
export interface Pad { el: HTMLElement; press(key: string): boolean }
export const createPad = (_on: (k: string) => void): Pad => ({ el: el('<div class="pad"></div>'), press: () => false });
/** пример с вводом ответа: сам рисует пример, ввод, галочку, зачёркивание и верный ответ */
export interface Quiz {
  /** пример и ответ, ставится в .mid */
  el: HTMLElement;
  /** панель или кнопки «Разобрать» / «Дальше», ставится в .under */
  under: HTMLElement;
  ask(p: Problem): void;
  key(e: KeyboardEvent): boolean;
  stop(): void;
}
export interface QuizEvents {
  /** ответ дан: ms — время от появления примера */
  answer(p: Problem, given: number, ok: boolean, ms: number): void;
  /** можно показывать следующий: после верного — сразу, после ошибки — по кнопке «Дальше» */
  next(): void;
  /** кнопка «Разобрать»; нет — кнопку не показывать (зачёт) */
  explain?(p: Problem, given: number): void;
}
export const createQuiz = (_e: QuizEvents): Quiz => ({ el: el('<div></div>'), under: el('<div class="under"></div>'), ask() {}, key: () => false, stop() {} });
