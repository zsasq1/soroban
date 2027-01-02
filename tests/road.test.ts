import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { LESSONS, levelName } from '../src/course.ts';
import { SUMMIT, TALL, arcTo, levelAfter, lineOf, onArc, rest, sway, tagSide, topOf, trail } from '../src/road.ts';
import { sightAt } from '../src/art.ts';

test('уроки идут снизу вверх и не наезжают друг на друга', () => {
  for (let n = 1; n < SUMMIT; n++) { const gap = topOf(n) - topOf(n + 1); assert.ok(gap === (levelAfter(n) === null ? 105 : 141), `${n}: ${gap}`); assert.ok(Math.abs(sway(n) - sway(n + 1)) === 1); }
  assert.ok(topOf(SUMMIT) > 100 && topOf(1) < TALL - 60);
});
test('черта уровня стоит после последнего урока блока', () => {
  const got = LESSONS.flatMap(({ n }) => { const k = levelAfter(n); return k === null ? [] : [`${levelName(k)} после ${n}`]; });
  assert.equal(got.length, 12); assert.equal(got[0], '10 кю после 3'); assert.equal(got.at(-1), '2 дан после 60'); assert.ok(lineOf(3) < topOf(3) && lineOf(3) > topOf(4));
});
test('косточка на любом экране остаётся внутри дорожки, не на подписи, и летит от урока к уроку', () => {
  for (const w of [320, 360, 393, 430, 460]) for (let n = 1; n <= LESSONS.length; n++) {
    const p = rest(n, w); assert.ok(p.x >= 24 && p.x <= w - 24); assert.ok(Math.sign(p.x - w * (0.5 + 0.255 * sway(n))) === -tagSide(n));
    const a = arcTo(n, w); assert.deepEqual(onArc(a, 0), rest(n, w)); assert.deepEqual(onArc(a, 1), rest(n + 1, w));
    for (let i = 0; i <= 50; i++) { const q = onArc(a, i / 50); assert.ok(q.x > 10 && q.x < w - 10, `${w} ${n} ${q.x}`); }
    const d = trail(a); assert.ok(d.length >= 5 && d.length <= 20, `${w} ${n} ${d.length}`); for (let i = 1; i < d.length; i++) assert.ok(d[i]!.t > d[i - 1]!.t);
  }
});
test('у каждой картинки есть файл, и каждый файл где-то стоит', async () => {
  const files = (await readdir('src/assets/path')).map((f) => f.replace('.avif', '')).sort(), used = new Set(['bead', 'fuji']);
  for (const done of [0, 60]) for (const { n } of LESSONS) { const s = sightAt(n, done); if (s) used.add(s); else assert.ok(n % 2 === 0 || n === 59, String(n)); }
  assert.deepEqual([...used].sort(), files); let all = 0; for (const f of files) all += (await readFile(`src/assets/path/${f}.avif`)).length; assert.ok(all < 400_000, String(all));
});
test('дарума получает второй глаз, когда цель достигнута', () => { assert.equal(sightAt(11, 10), 'daruma'); assert.equal(sightAt(11, 11), 'wish'); assert.equal(sightAt(57, 59), 'daruma'); assert.equal(sightAt(57, 60), 'wish'); });
