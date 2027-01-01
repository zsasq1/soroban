/** Разгон и торможение живой руки. Общая для руки (hand.ts) и косточек (abacus.ts), чтобы палец не отрывался от дерева */
export const ease = (x: number): number => { const t = Math.min(1, Math.max(0, x)) ** 0.88; return t * t * t * (10 + t * (6 * t - 15)); };
