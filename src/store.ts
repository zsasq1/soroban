/* ЗАГОТОВКА. Субагент «Прогресс» заменит содержимое, подписи функций сохранить */
import type { Progress, Store } from './types.ts';
import { kyuAfter } from './course.ts';
export const KEY = 'soroban';
export const empty = (): Progress => ({ v: 1, done: 0, draft: null, rules: {}, days: [], points: 0, flash: { '+': null, '±': null }, records: { flash: {}, examples: {}, streak: 0 }, lastAvg: {}, warmupDay: null, trainDay: null, settings: { motion: true, installSeen: false, setup: { amount: 10, signs: '±' } } });
export const createStore = (_storage?: Pick<Storage, 'getItem' | 'setItem'> | null, _now: () => Date = () => new Date()): Store => {
  const data = empty(), subs = new Set<() => void>(), hit = () => subs.forEach((f) => f());
  return { data, passLesson(n) { const a = kyuAfter(data.done); data.done = Math.max(data.done, n); hit(); const b = kyuAfter(data.done); return a === b ? null : b; }, saveDraft(d) { data.draft = d; hit(); },
    finish: (r) => ({ ok: r.answers.filter((a) => a.ok).length, all: r.answers.length, avgMs: 4200, prevAvgMs: null, record: null, points: 0, streak: 1, advice: 'Так держать.' }),
    noteAnswer() {}, setFlash(s, l) { data.flash[s] = l; }, setSettings(p) { Object.assign(data.settings, p); hit(); }, streak: () => 0, kyu: () => kyuAfter(data.done), today: () => '2027-01-01', exportText: () => '{}', importText: () => null, onchange(f) { subs.add(f); return () => subs.delete(f); } };
};
