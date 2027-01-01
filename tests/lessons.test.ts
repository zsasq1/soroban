import test from 'node:test';
import assert from 'node:assert/strict';
import type { RuleId } from '../src/types.ts';
import { BLOCKS, LESSONS, PART1, rulesAfter } from '../src/course.ts';
import { applyMoves, digitsOf, explain, formulaOf, rulesOf } from '../src/engine.ts';
import { KYU, TIP, goalOf, lessonSize, lessonText, movesOf, showCols, type LessonStep } from '../src/lessons.ts';
import { expr, num } from '../src/ui.ts';

/** только первая часть: уроки 31–60 проверяет lessons2.test.ts */
const all = LESSONS.slice(0, PART1).map((l) => ({ l, t: lessonText(l.n) }));
const each = (f: (s: LessonStep, n: number, where: string) => void): void => { for (const { l, t } of all) t.steps.forEach((s, i) => f(s, l.n, `урок ${l.n}, шаг ${i + 1} (${s.eq})`)); };
const termsOf = (s: LessonStep): number[] => [s.at, ...(s.add ?? [])];
/** «2 480 + 1 375» → [2480, 1375]; не пример — null */
const parse = (eq: string): number[] | null => {
  const t = eq.replace(/(\d)\u00A0(?=\d{3})/g, '$1').replace(/[ \u00A0]/g, '');
  return /^\d+([+−]\d+)*$/.test(t) ? t.match(/[+−]?\d+/g)!.map((x) => Number(x.replace('−', '-'))) : null;
};
const sum = (list: number[]): number => list.reduce((a, b) => a + b, 0);
const LESSON_MIXED = ['mixed', 'ten', 'five', 'chain'];

test('у каждого урока 5–7 шагов, есть показ и есть «Теперь вы»', () => {
  for (const { l, t } of all) {
    assert.ok(t.steps.length >= 5 && t.steps.length <= 7, `урок ${l.n}: ${t.steps.length}`);
    assert.ok(t.steps.some((s) => s.do === 'show') && t.steps.some((s) => s.do === 'try'), `урок ${l.n}`);
    assert.ok(t.steps.filter((s) => /Теперь вы|в уме/.test(s.text) && s.do === 'try').length >= 1, `урок ${l.n}: нет приглашения`);
  }
});

test('ходы каждого шага возможны и приводят к нужному числу', () => each((s, n, where) => {
  const cols = showCols(n), moves = movesOf(s, cols), end = Number(applyMoves(digitsOf(s.at, cols), moves).join(''));
  assert.equal(end, goalOf(s), where);
  assert.equal(moves.length > 0, s.do !== 'say', where);
  assert.ok(cols <= 4 && goalOf(s) >= 0, where);
}));

test('ни один шаг не требует непройденного приёма', () => each((s, n, where) => {
  const known = new Set(rulesAfter(n));
  for (const r of rulesOf(termsOf(s))) assert.ok(known.has(r), `${where}: ${r}`);
}));

test('каждый новый приём урока показан, у показа приёма крупно его формула', () => {
  for (const { l, t } of all) {
    const shown = new Set(t.steps.filter((s) => s.do === 'show').flatMap((s) => rulesOf(termsOf(s)))), tried = new Set(t.steps.filter((s) => s.do !== 'say').flatMap((s) => rulesOf(termsOf(s))));
    for (const r of l.teaches) {
      // однозначное число ± 9 прямым ходом бывает только от нуля: 0 + 9 и 9 − 9, в упражнениях урока их нет
      if (r === 'direct+9' || r === 'direct-9') continue;
      // прямых ходов девять, но движений всего три: нижние, верхняя, обе. Остальные ученик делает сам
      assert.ok(r.startsWith('direct') ? tried.has(r) : shown.has(r), `урок ${l.n}: ${r} не показан`);
      if (!r.startsWith('direct') && !r.startsWith('chain')) assert.ok(t.steps.some((s) => s.do === 'show' && s.eq === formulaOf(r)), `урок ${l.n}: нет формулы ${formulaOf(r)}`);
    }
  }
  for (const n of [4, 5]) {
    const sign = n === 4 ? '+' : '-', shown = lessonText(n).steps.filter((s) => s.do === 'show').flatMap((s) => rulesOf(termsOf(s)));
    for (const group of ['1234', '5', '6789']) assert.ok(shown.some((r) => r.startsWith('direct' + sign) && group.includes(r.slice(-1))), `урок ${n}: ${group}`);
  }
});

test('каждый показ и задание относятся к теме урока', () => each((s, n, where) => {
  if (s.do === 'say' || n < 4) return;
  const l = LESSONS[n - 1]!, rules = rulesOf(termsOf(s));
  if (s.do === 'show' && l.teaches.length) assert.ok(rules.some((r) => l.teaches.includes(r)), `${where}: ${rules.join()}`);
  // задание без нового приёма допустимо только как сравнение, и текст об этом говорит
  if (s.do === 'try' && l.teaches.length && !rules.some((r) => l.teaches.includes(r))) assert.match(s.text, /^(А здесь|Здесь|Справа 7, этого хватает)/, where);
}));

test('крупная строка совпадает с тем, что делает соробан', () => each((s, n, where) => {
  const { eq } = s, terms = parse(eq);
  if (eq.includes('→')) return assert.deepEqual(eq.split(' → ').map((x) => parse(x)![0]), stops(s, n), where);
  if (eq.includes('=')) {
    const [left, right] = eq.split(' = ') as [string, string], signed = (x: string): number => sum(x.replace(/ /g, '').replace(/^(?=\d)/, '+').match(/[+−]\d+/g)!.map((y) => Number(y.replace('−', '-'))));
    assert.equal(signed(left), signed(right), `${where}: равенство неверно`);
    if (!/^[+−]/.test(eq)) return; // «5 = 4 + 1» — просто состав числа
    if (s.do === 'say') return assert.ok(rulesAfter(n).some((r) => formulaOf(r) === eq), where);
    return assert.ok(rulesOf(termsOf(s)).some((r) => formulaOf(r) === eq), where);
  }
  if (!terms) return assert.ok(s.do === 'say' && !/\d/.test(eq), where);
  if (s.to !== undefined) return assert.deepEqual(terms, [s.to], where);
  assert.equal(terms[0], s.at, where);
  if (s.do !== 'say') { assert.deepEqual(terms, termsOf(s), where); assert.equal(eq, expr(termsOf(s)), where); }
  else { assert.ok(sum(terms) >= 0, where); for (const r of rulesOf(terms)) assert.ok(rulesAfter(n).includes(r), `${where}: ${r}`); }
}));

/** итоги по дороге для строки «47 → 77 → 85»: по примеру из первого шага урока */
const stops = (s: LessonStep, n: number): number[] => {
  const steps = lessonText(n).steps, chain: number[] = [];
  for (const x of steps.slice(0, steps.indexOf(s)).filter((y) => y.do === 'show')) {
    if (!chain.length) chain.push(x.at);
    assert.equal(chain.at(-1), x.at, `урок ${n}: показ не продолжает предыдущий`);
    for (const t of x.add!) chain.push(chain.at(-1)! + t);
  }
  assert.equal(chain.at(-1), s.at);
  return chain;
};

/** все числа, которые честно встречаются, пока соробан делает этот шаг */
const honest = (s: LessonStep): Set<number> => {
  const ok = new Set<number>([s.at, goalOf(s)]), eq = parse(s.eq), list = s.do === 'say' && eq && eq.length > 1 ? eq : termsOf(s);
  for (const x of s.eq.replace(/(\d)\u00A0(?=\d{3})/g, '$1').match(/\d+/g) ?? []) ok.add(Number(x));
  // набираем число: в столбике верхняя косточка даёт 5, нижние остальное
  if (s.to !== undefined) for (const d of String(s.to)) if (Number(d) >= 5) { ok.add(5); ok.add(Number(d) - 5); }
  let at = list[0]!;
  for (const t of list.slice(1)) {
    for (const st of explain(at, t)) {
      for (const x of [st.before, st.after, st.digit, st.digit * 10 ** st.place]) ok.add(x);
      if (st.rule.startsWith('five') || st.rule.startsWith('mixed') || st.digit >= 5) { ok.add(5); ok.add(Math.abs(5 - st.digit)); }
      if (st.rule.startsWith('ten') || st.rule.startsWith('mixed')) { ok.add(10); ok.add(10 - st.digit); }
      // цифра, которая стоит в каком-то столбике до или после хода
      for (const d of String(st.before) + String(st.after)) ok.add(Number(d));
    }
    // два разряда сразу: 2 300 и 40
    const a = Math.abs(t); if (a > 999) { ok.add(a - a % 100); ok.add(a % 100); ok.add(at + Math.sign(t) * (a - a % 100)); }
    ok.add(a); at += t; ok.add(at);
  }
  return ok;
};
test('числа в тексте совпадают с тем, что делает соробан', () => each((s, _n, where) => {
  // «друзья 5», «не хватает до 10», «через 5», «больше 9» — про границы столбика, а не про пример
  const text = s.text.replace(/друз\S* (5|10)/g, '').replace(/(до|через|меньше|поверх) (5 и 10|5|10)/g, '').replace(/больше 9/g, '').replace(/(\d)\u00A0(?=\d{3})/g, '$1'), ok = honest(s);
  for (const x of text.match(/\d+/g) ?? []) assert.ok(ok.has(Number(x)), `${where}: откуда ${x}? «${s.text}»`);
}));

const WORDS: [RegExp, number][] = [[/^одн/, 1], [/^дв/, 2], [/^три/, 3], [/^(все )?четыр/, 4]];
const count = (w: string): number => WORDS.find(([r]) => r.test(w))![1];
test('«свободно», «занято», «у планки» сверены с косточками', () => {
  let seen = 0;
  each((s, n, where) => {
    const cols = showCols(n), right = s.at % 10, first = digitsOf(s.at, cols)[movesOf(s, cols)[0]?.col ?? cols - 1]!;
    const low = (/справа/.test(s.text) ? right : first) % 5; let m: RegExpMatchArray | null;
    if ((m = s.text.match(/свободн\S (?:только )?(одна|две|три|все четыре) косточк/))) { seen++; assert.equal(count(m[1]!), 4 - low, where); }
    if ((m = s.text.match(/[Вв]низу у планки (?:только |как раз )?(одна|две|три|все четыре) косточк/))) { seen++; assert.equal(count(m[1]!), low, where); }
    if (/у планки пусто/.test(s.text)) { seen++; assert.equal(low, 0, where); }
    if (/занят[ыо] все четыре|внизу справа всё занято/.test(s.text)) { seen++; assert.equal(low, 4, where); }
    if ((m = s.text.match(/(Осталось|Получилось|Ответ|Стало|стало|получается|остаётся|осталось) (\d[\d\u00A0]*)(?=[.]|$)/g))) { seen++; assert.equal(Number(m.at(-1)!.replace(/\D/g, '')), goalOf(s), where); }
    if ((m = s.text.match(/^.*Было (\d+)/))) { seen++; assert.equal(Number(m[1]), s.at, where); }
    if ((m = s.text.match(/(?:Слева|Из) (два|две|двух|три|четыре)[^.]* десятк/))) { seen++; assert.equal(Math.floor(s.at / 10), /^(два|две|двух)/.test(m[1]!) ? 2 : count(m[1]!), where); }
  });
  assert.ok(seen > 50, `проверок всего ${seen}`);
});

test('«не хватает»: пары друзей верны', () => {
  const NAME: Record<string, number> = { Единице: 1, Двойке: 2, Тройке: 3, тройке: 3, Четвёрке: 4, Шестёрке: 6, Семёрке: 7, Восьмёрке: 8, Девятке: 9 };
  let seen = 0;
  each((s, _n, where) => { const m = s.text.match(/(\S+) до (5|10) не хватает (\d)/); if (m) { seen++; assert.equal(NAME[m[1]!]! + Number(m[3]), Number(m[2]), where); } });
  assert.ok(seen >= 18, String(seen));
});

test('сдача, состав числа, «минус столько-то» и счёт нижних косточек верны', () => {
  const NAMES: [RegExp, number][] = [[/^двойк/i, 2], [/^тройк/i, 3], [/^четвёрк/i, 4], [/^шест/i, 6], [/^семь/i, 7], [/^восемь/i, 8], [/^девять/i, 9]];
  const named = (w: string): number => NAMES.find(([r]) => r.test(w))![1];
  const COUNT: Record<string, number> = { одну: 1, одна: 1, две: 2, три: 3, четыре: 4 };
  let seen = 0;
  each((s, n, where) => {
    const text = s.text.replace(/(\d)\u00A0(?=\d{3})/g, '$1'), eq = parse(s.eq), terms = s.do === 'say' && eq && eq.length > 1 ? eq : termsOf(s);
    const steps = terms.slice(1).flatMap((t, i) => explain(sum(terms.slice(0, i + 1)), t)), plain = s.do === 'say' && steps.length === 0;
    // дополнения до 10 и до 5 у тех ходов, где без них не обойтись
    const to10 = steps.filter((x) => /^(ten|mixed|chain)/.test(x.rule)).map((x) => 10 - x.digit), to5 = steps.filter((x) => x.rule.startsWith('five')).map((x) => 5 - x.digit);
    const among = (list: number[], x: string): void => { seen++; assert.ok(list.includes(Number(x)), `${where}: ${x} вместо ${list.join()} «${s.text}»`); };
    for (const m of text.matchAll(/(\S+) состоит из 5 и (\d)/g)) { seen++; assert.equal(named(m[1]!), 5 + Number(m[2]), where); }
    for (const m of text.matchAll(/(\S+) меньше пятёрки на (\d)/g)) { seen++; assert.equal(named(m[1]!), 5 - Number(m[2]), where); }
    for (const m of text.matchAll(/(?:сдач[аиу]|верните|возвращаем|во второй)(?: с него)? (\d)/gi)) among(plain ? [Number(s.eq.match(/\d+/g)!.at(-1))] : to10, m[1]!);
    for (const m of text.matchAll(/прибав(?:ляем|им|ить) 5 и (?:убираем|уберём|убрать) (\d)/gi)) among(plain ? [Number(s.eq.match(/\d+/g)!.at(-1))] : to5, m[1]!);
    if (to10.length) for (const m of text.matchAll(/(?:убираем|уберите(?: справа)?|справа минус) (\d)(?!\d)/gi)) among(to10, m[1]!);
    for (const m of text.matchAll(/Справа (?:только |стоит )?(\d)/g)) among([s.at % 10], m[1]!);
    for (const m of text.matchAll(/В десятках (\d)/g)) among([Math.floor(s.at / 10) % 10], m[1]!);
    // «сначала 50, потом 7»: части складываются в то, что прибавляем или вычитаем
    if (s.do === 'try') for (const m of text.matchAll(/\d+(?:, (?:потом )?(?:минус )?\d+)+/g)) { seen++; assert.equal(sum(m[0].match(/\d+/g)!.map(Number)), sum((s.add ?? []).map(Math.abs)), `${where}: ${m[0]}`); }
    const parts = text.match(/части: (\d+) и (\d+)/); if (parts) { seen++; assert.equal(Number(parts[1]) + Number(parts[2]), Math.abs(terms[1]!), where); }
    // «три нижние вверх»: столько косточек и правда двигается
    if (s.do !== 'say') {
      const cols = showCols(n), lower: number[] = []; let d = digitsOf(s.at, cols);
      for (const mv of movesOf(s, cols)) { const after = applyMoves(d, [mv]), c = mv.col; lower.push(Math.abs(after[c]! % 5 - d[c]! % 5)); d = after; }
      for (const m of text.matchAll(/(?<!заняты все |заняты |свобод\S+ |только |как раз |свободны все |у планки )(одну|две|три|четыре) (?:нижн|косточк)/g)) { seen++; assert.ok(lower.includes(COUNT[m[1]!]!), `${where}: ${m[0]}, а двигаются ${lower.join()}`); }
    }
  });
  assert.ok(seen > 70, `проверок всего ${seen}`);
});

const texts = (): [string, string][] => [
  ...all.flatMap(({ l, t }) => [...t.steps.flatMap((s, i) => [s.text, s.done ?? ''].filter(Boolean).map((x): [string, string] => [`урок ${l.n}, шаг ${i + 1}`, x])), [`урок ${l.n}, итог`, t.done] as [string, string]]),
  ...Object.entries(KYU).flatMap(([k, v]): [string, string][] => [[`${k} кю`, v.text], [`${k} кю, дальше`, v.next]]),
];
test('друзья бывают только 5 и 10, числа в итоге урока те же, что в названии', () => {
  for (const [where, t] of texts()) for (const m of t.matchAll(/(?:друз\S*|хватает до|через) (\d+)|до (\d+) (?:ей )?не хватает/gi)) assert.match(m[1] ?? m[2]!, /^(5|10)$/, `${where}: «${t}»`);
  for (const { l, t } of all) { const m = t.done.match(/^Вы (?:прибавляете|вычитаете) (\d) и (\d)/); if (m) assert.deepEqual([m[1], m[2]], l.title.split(':')[1]!.match(/\d/g), `урок ${l.n}`); }
});

test('тексты короткие, на «вы», без восклицаний, с настоящим минусом', () => {
  for (const [where, t] of texts()) {
    assert.ok(t.length >= 20 && t.length <= 112, `${where}: ${t.length} знаков`);
    assert.ok(!/!|…|\.\./.test(t), `${where}: знаки`);
    assert.ok(!/(^|[^а-яё])(ты|тебе|тебя|твой|твоя|твоё|твои|давай|молодец|супер|отлично|легко|просто)([^а-яё]|$)/i.test(t), `${where}: слова`);
    assert.ok(!/-\d|\d-| - |–/.test(t), `${where}: дефис вместо минуса`);
    assert.ok(!t.replace(/^(Прибавить|Вычесть) — значит /, '').includes('—'), `${where}: тире`);
    assert.ok(/[.?]$/.test(t) && !/ {2}|\s$/.test(t) && /^[А-ЯЁ]/.test(t), `${where}: «${t}»`);
    assert.ok(!/\d{4}/.test(t), `${where}: у тысяч нужен пробел`);
    assert.ok(!/бусин|колонк|разряде планк|абакус|фишк|стержен/i.test(t), `${where}: чужой термин`);
    assert.ok((t.match(/[.?]/g) ?? []).length <= 4, `${where}: больше четырёх предложений`);
  }
  each((s, _n, where) => assert.ok(!/[-–!]/.test(s.eq), where));
});

test('подсказка про настоящий соробан ровно одна на урок', () => {
  for (const { l, t } of all) assert.equal(t.steps.filter((s) => s.done === TIP).length, 1, `урок ${l.n}`);
});

test('у каждого блока есть слова для нового кю, числа упражнений разумны', () => {
  assert.deepEqual(Object.keys(KYU).map(Number).sort((a, b) => a - b), BLOCKS.map((b) => b.kyu).sort((a, b) => a - b));
  for (const l of LESSONS.slice(0, PART1)) {
    const z = lessonSize(l.n); assert.ok(z.image === 6 && z.test === 10 && z.hands >= 3 && z.fade >= 6, `урок ${l.n}`);
    if ([27, 29, 30].includes(l.n)) assert.ok(z.hands <= 5 && z.fade > z.hands, `урок ${l.n}`);
  }
});

test('формулы в тексте не набраны руками неверно', () => {
  const book = new Set(rulesAfter(30).filter((r: RuleId) => LESSON_MIXED.some((k) => r.startsWith(k))).map(formulaOf));
  each((s, _n, where) => { if (/^[+−]\d =/.test(s.eq)) assert.ok(book.has(s.eq), where); });
  assert.equal(num(-12), '−12');
});
