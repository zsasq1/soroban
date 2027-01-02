/* Образы: соробан виден мгновение, число называют вслух или набирают */
import type { Answer, LookLevel, Nav, Problem, Route, Screen, SessionResult } from '../types.ts';
import { createAbacus } from '../abacus.ts';
import { firstLook, lookDigits, lookLeast, lookNumber, nextLook } from '../adaptive.ts';
import { type Ear, listen } from '../ear.ts';
import { $, Life, el, icon, topBar } from '../ui.ts';
import { createQuiz } from './pad.ts';
import { createLimit } from './session.ts';
import { SEC, secWords } from './train.ts';

const SIZES = ['', 'однозначные', 'двузначные', 'трёхзначные', 'четырёхзначные'];
export const lookLevel = (nav: Nav): LookLevel => { const { look, done } = nav.store.data, l = look ?? firstLook(done); return l.digits > lookDigits(done) || l.digits < lookLeast(done) ? firstLook(done) : l; };
/** «двузначные, по 1,7 секунды» */
export const lookWords = (l: LookLevel): string => `${SIZES[l.digits]}, по\u00A0${secWords(l.ms, SEC.per)}`;

export const lookScreen = (nav: Nav, r: Extract<Route, { id: 'look' }>): Screen => {
  const { store } = nav, { done } = store.data, life = new Life(), answers: Answer[] = [], past: number[] = [];
  let level = lookLevel(nav), best: LookLevel | null = null, before = level, finished = false;
  /** show — косточки видны или вот-вот появятся, ask — ждём ответ, idle — ответ дан */
  let state: 'show' | 'ask' | 'idle' = 'idle', turn = 0, x = 0;

  const s = el(`<section class="screen full les look" data-lay="stack">${topBar({ progress: 0 })}<div class="mid blank" aria-hidden="true"></div>
    <div class="cell wait"><button type="button" class="ear" hidden><i></i>${icon.mic}</button><p class="heard" role="status"></p></div></section>`);
  const mid = $(s, '.mid'), cell = $(s, '.cell'), mic = $<HTMLButtonElement>(s, '.ear'), ring = $(mic, 'i'), note = $(s, '.heard'), limit = createLimit(s, r.amount);
  const board = () => { const a = createAbacus({ cols: level.digits }); a.el.dataset.cols = String(level.digits); return a; };
  let ab = board(); mid.append(ab.el);

  let told: ReturnType<typeof setTimeout> | undefined;
  /** короткая подпись под ответом; keep — пока не сменится */
  const tell = (t: string, keep = false) => { clearTimeout(told); note.replaceChildren(...t ? [el(`<span class="swap">${t}</span>`)] : []); if (t && !keep) told = setTimeout(() => note.replaceChildren(), 2600); };

  /* ---------- показ ---------- */
  const reveal = () => { turn++; mid.classList.add('blank'); cell.classList.remove('wait'); state = 'ask'; quiz.ask({ terms: [x], answer: x, rules: [] }); };
  const flash = async (wait: number) => {
    const my = ++turn, { ms } = level; state = 'show'; mid.classList.add('blank'); cell.classList.add('wait'); ear?.skip();
    if (ab.el.dataset.cols !== String(level.digits)) { ab.destroy(); ab = board(); mid.replaceChildren(ab.el); }
    ab.set(x, true); await life.sleep(wait); if (my !== turn) return;
    // появляемся и исчезаем строго в кадрах, без переходов
    let t0 = -1; await life.frames(Infinity, (t) => { if (my !== turn) return true; if (t0 < 0) { t0 = t; mid.classList.remove('blank'); return false; } return t - t0 >= ms - 8; });
    if (my === turn) reveal();
  };
  const next = () => {
    if (limit.over(answers.length)) return finish();
    if (before.digits !== level.digits) tell(`Теперь ${SIZES[level.digits]}`); else if (before.ms !== level.ms) tell(`Показ ${before.ms > level.ms ? 'короче' : 'дольше'}: ${secWords(level.ms)}`);
    before = level; x = lookNumber(level.digits, past); past.push(x); void flash(answers.length ? 450 : 500);
  };
  const score = (ok: boolean) => { if (ok && (!best || (level.digits - best.digits || best.ms - level.ms) > 0)) best = level; level = nextLook(level, ok, done); store.setLook(level); };
  let held: LookLevel | null = null;
  const quiz = createQuiz({
    answer(problem: Problem, given, ok, ms) {
      state = 'idle'; answers.push({ problem, given, ok, ms }); held = level; score(ok); limit.step(answers.length);
      // после ошибки соробан возвращается: видно, где взгляд ошибся
      if (!ok) { tell(''); mid.classList.remove('blank'); }
    },
    next,
    mend() { const a = answers.at(-1)!; a.ok = true; a.given = a.problem.answer; level = held!; score(true); },
  }, { blind: true });
  cell.prepend(quiz.el); s.append(quiz.under);

  /* ---------- голос ---------- */
  let ear: Ear | null = null, loud = 0;
  const face = (on: boolean, wait = false) => { mic.setAttribute('aria-pressed', String(on)); mic.setAttribute('aria-label', on ? 'Микрофон включён' : 'Микрофон выключен'); mic.classList.toggle('wait', wait); if (!on) ring.style.transform = ''; };
  const hear = () => {
    face(true, true);
    ear = listen(store.data.settings.setup.tongue, {
      digits: () => String(x).length,
      level(v) { loud = Math.max(v, loud * 0.82); ring.style.transform = `scale(${(1 + (state === 'idle' ? 0 : loud) * 0.7).toFixed(3)})`; },
      ready() { face(true); if (!answers.length) tell('Назовите число или наберите'); },
      heard(n, end) {
        if (state === 'idle') return;
        if (n === 'again') { if (end && state === 'ask') tell('Не расслышано. Повторите или наберите'); return; }
        // «сорок…» может оказаться началом «сорок семь»: пока человек не договорил, засчитываем только верное
        if (!end && n !== x) return;
        if (state === 'show') reveal();
        ear?.skip(); tell(''); quiz.say(n);
      },
      fail(why) { ear = null; face(false); if (why === 'none') { mic.hidden = true; return; } tell(why === 'denied' ? 'Микрофон не разрешён. Набирайте цифрами' : 'Микрофон не включился. Набирайте цифрами', true); },
    });
  };
  const hush = () => { ear?.stop(); ear = null; face(false); };
  mic.addEventListener('click', () => { if (ear) { hush(); tell('Микрофон выключен'); } else { tell(''); hear(); } });

  const finish = () => {
    finished = true; const result: SessionResult = { mode: 'look', amount: r.amount, signs: '+', answers, bestLook: best };
    nav.open({ id: 'results', result, report: store.finish(result) });
  };
  // ушли из Safari посреди показа: число показываем заново
  const see = () => { if (state !== 'show' || !x && !past.length) return; if (document.hidden) { turn++; mid.classList.add('blank'); } else void flash(600); };

  return {
    el: s,
    start() {
      document.addEventListener('visibilitychange', see);
      // микрофон просим сразу, пока действует нажатие «Начать»; если нейросети нет, останутся цифры
      if (store.data.settings.setup.voice) { mic.hidden = false; hear(); }
      void (async () => {
        quiz.ask({ terms: [0], answer: 0, rules: [] });
        if (!nav.calm()) { const lamps = el('<div class="lamps"><i></i><i></i><i></i></div>'); cell.append(lamps); await life.sleep(350); for (const i of lamps.children) { i.classList.add('off'); await life.sleep(330); } lamps.remove(); }
        limit.resume(); next();
      })();
    },
    stop() {
      turn++; life.end(); clearTimeout(told); quiz.stop(); limit.end(); hush(); ab.stop(); ab.destroy(); document.removeEventListener('visibilitychange', see);
      if (!finished) for (const a of answers) store.noteAnswer(a);
    },
    key: (e) => state !== 'show' && quiz.key(e),
  };
};
