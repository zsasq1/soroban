/* Договорённости между частями сайта. Менять только вместе со всеми, кто их использует. */

/* ---------- Счёт ---------- */

export type Sign = 1 | -1;
/** direct — сразу; five — «друзья 5»; ten — «друзья 10»; mixed — через 5 и 10; chain — перенос через 9 или заём через 0 */
export type Kind = 'direct' | 'five' | 'ten' | 'mixed' | 'chain';
export type Digit = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
/** Приём: 'five+4', 'ten-9', 'mixed+6', 'chain+1' */
export type RuleId = `${Kind}${'+' | '-'}${Digit}`;

/** Один ход пальцем. col — столбик слева, с нуля. part: верхняя косточка или нижние.
 *  n: для верхней +1 (опустить к планке) или −1; для нижних от −4 до 4, плюс — поднять к планке */
export interface Move { col: number; part: 'heaven' | 'earth'; n: number }

/** Прибавление или вычитание одной цифры в одном разряде */
export interface Step {
  sign: Sign;
  digit: Digit;
  /** разряд: 0 единицы, 1 десятки, 2 сотни */
  place: number;
  rule: RuleId;
  /** готовая строка для экрана: «+4 = +5 − 1», у прямого приёма «+2» */
  formula: string;
  moves: Move[];
  before: number;
  after: number;
}

export interface Problem {
  /** первое число положительное, дальше со знаком: [47, 38] или [56, -27, 8]. У заданий второй части пусто */
  terms: number[];
  /** у деления с остатком — частное · REST + остаток */
  answer: number;
  /** все приёмы, которые нужны в решении, вместе с переносами, без повторов */
  rules: RuleId[];
  /** задание второй части: × ÷ %, дроби, задачи */
  task?: Task;
}

/** Разбор по строкам: «40 × 8 = 320» и пояснение к строке. Последняя строка — ответ */
export type Ladder = readonly (readonly [line: string, text: string])[];
export interface Task {
  /** урок, которому принадлежит задание; 0 — таблица умножения */
  n: number;
  /** «47 × 8», «15% от 4 800»; у задачи — вопрос */
  text: string;
  why: Ladder;
  /** строки подсказки, если не подходит разбор без последней строки */
  hint?: readonly string[];
  /** условие задачи: строки чека */
  rows?: readonly (readonly [name: string, value: string])[];
  /** ₽, %, мин */
  unit?: string;
  /** ответ с остатком */
  rest?: true;
  /** числа для соробана и таблицы */
  calc?: readonly [a: number, op: '×' | '÷', b: number];
}

/** Из чего составлять пример */
export interface Spec {
  allowed: readonly RuleId[];
  /** хотя бы один из этих приёмов обязан встретиться */
  must?: readonly RuleId[];
  /** сколько цифр в числах: [1, 2] — от одной до двух */
  digits: readonly [number, number];
  /** сколько цифр во втором и следующих числах, если не столько же, сколько в первом */
  rest?: readonly [number, number];
  /** больше этого сумма не бывает */
  max?: number;
  /** сколько чисел в цепочке: [2, 2] — ровно два */
  terms: readonly [number, number];
  /** в цепочках длиннее числа не больше двузначных: держать в уме и длину, и сотни сразу слишком трудно */
  short?: number;
  signs: '+' | '-' | '±';
}

/* ---------- Курс ---------- */

export interface LessonInfo {
  n: number;
  title: string;
  /** какой кю даёт блок, в который входит урок; 0 — первый дан, −1 — второй */
  kyu: number;
  /** read — читать и набирать числа; count — складывать и вычитать; task — вторая часть */
  kind: 'read' | 'count' | 'task';
  /** новые приёмы урока */
  teaches: readonly RuleId[];
  /** короткая формула для карточки «Сегодня» */
  formula: string;
  digits: readonly [number, number];
  /** двузначное только первое число, остальные однозначные, сумма до 99: сам переход для двузначных — урок 24 */
  simple: boolean;
  terms: readonly [number, number];
  signs: '+' | '-' | '±';
}

/* ---------- Подходы и ответы ---------- */

export type Mode = 'warmup' | 'examples' | 'flash' | 'lesson' | 'table' | 'tasks' | 'look';
export type Amount = 10 | 20 | 50 | 'time';
export type SignChoice = '+' | '±';
/** Действия в «Примерах»: знаки + - * / % подряд, именно в этом порядке */
export type Ops = string;

export interface Answer { problem: Problem; given: number | null; ok: boolean; ms: number }

/** Уровень вспышек: сколько миллисекунд на число, сколько чисел, сколько цифр в числе */
export interface FlashLevel { ms: number; count: number; digits: number; ups: number; fails: number }

/** Уровень образов: сколько столбиков и сколько миллисекунд виден соробан. ups — верных подряд, fails — ошибок подряд */
export interface LookLevel { digits: number; ms: number; ups: number; fails: number }

export interface SessionResult {
  mode: Mode;
  amount: Amount;
  signs: SignChoice;
  /** только примеры: выбранные действия */
  ops?: Ops;
  answers: Answer[];
  /** только вспышки: лучший уровень, на котором ответ был верным */
  bestFlash?: FlashLevel | null;
  /** только образы: лучший уровень, на котором ответ был верным */
  bestLook?: LookLevel | null;
  /** номер урока, если это зачёт */
  lesson?: number;
}

/** Что показать в итогах */
export interface SessionReport {
  ok: number;
  all: number;
  avgMs: number;
  /** среднее время прошлого такого же подхода */
  prevAvgMs: number | null;
  /** «Новый рекорд.» Текст готовый, например «На 0,6 секунды быстрее прошлого раза.» */
  record: string | null;
  points: number;
  streak: number;
  /** готовый совет одной-двумя фразами */
  advice: string;
}

/* ---------- Хранение ---------- */

export interface RuleStat { ok: number; bad: number; /** последние ответы, до 20, новые в конце */ last: (0 | 1)[]; /** скользящее среднее времени, мс */ ms: number }
export interface DayStat { /** 2027-01-31, по местному времени */ date: string; ok: number; all: number; /** сумма времени ответов */ ms: number; sessions: number }

/** Незаконченный урок: продолжить с того же места */
export interface LessonDraft { n: number; stage: LessonStage; step: number; ok: number; bad: number; /** сколько верных подряд на «бледном» соробане */ fade: number }
/** show — показ; image — образы; hands — сами двигаете косточки; fade — соробан бледнеет; test — зачёт; fix — работа над ошибками */
export type LessonStage = 'show' | 'image' | 'hands' | 'fade' | 'test' | 'fix';

export interface Records {
  /** самый быстрый показ при данном числе чисел: {'5': 1600} */
  flash: Record<string, number>;
  /** лучшее среднее время подхода при точности от 90%: {'10': 4200} */
  examples: Record<string, number>;
  streak: number;
}

/** какая нейросеть слушает: ru — русский, uz — узбекский и русский */
export type Tongue = 'ru' | 'uz';

export interface Progress {
  v: 1;
  /** сколько уроков сдано, 0–60 */
  done: number;
  draft: LessonDraft | null;
  rules: Partial<Record<RuleId, RuleStat>>;
  /** вторая часть: темы по номеру урока и пары таблицы умножения, меньшее число первым: '78' */
  skills: Partial<Record<string, RuleStat>>;
  table: Partial<Record<string, RuleStat>>;
  days: DayStat[];
  points: number;
  flash: Record<SignChoice, FlashLevel | null>;
  look: LookLevel | null;
  records: Records;
  lastAvg: Partial<Record<string, number>>;
  warmupDay: string | null;
  trainDay: string | null;
  tableDay: string | null;
  settings: { motion: boolean; installSeen: boolean; setup: { amount: Amount; signs: SignChoice; ops: Ops; /** отвечать голосом */ voice: boolean; /** на каком языке: uz — русский и узбекский сразу */ tongue: Tongue } };
}

export interface Store {
  readonly data: Readonly<Progress>;
  /** сдать урок n; вернёт новый кю, если урок закрыл блок, иначе null */
  passLesson(n: number): number | null;
  saveDraft(d: LessonDraft | null): void;
  /** записать законченный подход: статистика, серия, очки, рекорды */
  finish(r: SessionResult): SessionReport;
  /** записать один ответ вне подхода (упражнения урока) — только статистика приёмов */
  noteAnswer(a: Answer): void;
  setFlash(signs: SignChoice, l: FlashLevel): void;
  setLook(l: LookLevel): void;
  setSettings(p: Partial<Progress['settings']>): void;
  /** дней подряд с учётом одного прощённого пропуска в неделю */
  streak(): number;
  kyu(): number | null;
  today(): string;
  exportText(): string;
  /** null, если всё хорошо, иначе понятная человеку причина отказа */
  importText(text: string): string | null;
  onchange(f: () => void): () => void;
}

/* ---------- Экраны ---------- */

export type Tab = 'today' | 'lessons' | 'train' | 'me';

export type Route =
  | { id: 'lesson'; n: number }
  | { id: 'setup'; mode: 'examples' | 'flash' | 'look' }
  | { id: 'warmup' }
  | { id: 'examples'; amount: Amount; ops: Ops }
  | { id: 'table' }
  /** all — вся таблица, иначе только пробелы */
  | { id: 'drill'; all: boolean }
  | { id: 'tasks' }
  | { id: 'flash'; amount: Amount; signs: SignChoice }
  | { id: 'look'; amount: Amount }
  | { id: 'results'; result: SessionResult; report: SessionReport }
  | { id: 'explain'; answer: Answer }
  | { id: 'kyu'; kyu: number }
  | { id: 'free' };

export interface Nav {
  store: Store;
  tab(t: Tab): void;
  /** from — элемент, из которого «вырастает» экран */
  open(r: Route, from?: Element | null): void;
  /** закрыть внутренний экран и вернуться на вкладку */
  close(): void;
  /** показать поверх текущего экрана (разбор), onclose — когда закрыли */
  over(r: Route, onclose?: () => void): void;
  closeOver(): void;
  sheet(open: boolean): void;
  /** анимация выключена в настройках сайта или телефона */
  calm(): boolean;
}

export interface Screen {
  el: HTMLElement;
  /** после появления в документе */
  start?(): void;
  /** экран уходит: остановить показы, таймеры, слушателей */
  stop?(): void;
  /** клавиатура на Mac; true — клавиша использована */
  key?(e: KeyboardEvent): boolean;
  /** нажали на уже открытую вкладку */
  again?(): void;
}

/* ---------- Соробан ---------- */

export interface AbacusOptions {
  cols: number;
  /** можно двигать пальцем */
  touch?: boolean;
  /** неактивные косточки бледнее, активные выделены */
  hint?: boolean;
  /** числа под столбиками */
  labels?: boolean;
  /** деление: столько столбиков справа отдано делимому, левее пустой, ещё левее ответ */
  split?: number;
  /** ограничение размера; сам соробан вписывается в родителя */
  maxBead?: number;
  onchange?: (value: number) => void;
}

export interface AbacusView {
  readonly el: HTMLElement;
  readonly value: number;
  /** поставить число; still — без движения */
  set(value: number, still?: boolean): void;
  /** волна сброса слева направо */
  clear(): Promise<void>;
  /** показать ходы рукой. Обещание выполняется true, если показ дошёл до конца, false — если прервали stop() или новым play() */
  play(moves: Move[], o?: { slow?: boolean; hand?: boolean }): Promise<boolean>;
  stop(): void;
  setTouch(on: boolean): void;
  /** прозрачность всего соробана, 1 — виден полностью */
  fade(opacity: number): void;
  destroy(): void;
}
