//! Addition to tinyasr (not in the original library): recognition of one spoken number, 0..=999999, in Russian or Uzbek.
//! A division with a remainder is two numbers, "семь остаток один": see REST.
//!
//! The usual beam compares whole texts, so on one short word ("два", "сто") writing nothing beats every single spelling
//! ("два", "Два.", "2"). Here the same beam may only write a number, in words or digits; the probabilities of all
//! spellings of one value are added up, and the value is compared with writing nothing and with the free text.

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec::Vec;

use super::*;

/// word, value, class: 0 zero, 1 units, 2 teens, 3 tens, 4 hundreds, 5 "thousand", 6 feminine units (only before 5 or alone),
/// 7 "hundred" said after its units ("uch yuz"), 8 "remainder": another number follows,
/// 9 what is counted ("рублей"): nothing follows but 10 "в" 11 "час"
type Words = &'static [(&'static str, u32, u8)];

const RU: Words = &[
    ("ноль", 0, 0), ("нуль", 0, 0),
    ("один", 1, 1), ("два", 2, 1), ("три", 3, 1), ("четыре", 4, 1), ("пять", 5, 1), ("шесть", 6, 1), ("семь", 7, 1), ("восемь", 8, 1), ("девять", 9, 1),
    ("одна", 1, 6), ("две", 2, 6),
    ("десять", 10, 2), ("одиннадцать", 11, 2), ("двенадцать", 12, 2), ("тринадцать", 13, 2), ("четырнадцать", 14, 2), ("пятнадцать", 15, 2),
    ("шестнадцать", 16, 2), ("семнадцать", 17, 2), ("восемнадцать", 18, 2), ("девятнадцать", 19, 2),
    ("двадцать", 20, 3), ("тридцать", 30, 3), ("сорок", 40, 3), ("пятьдесят", 50, 3), ("шестьдесят", 60, 3), ("семьдесят", 70, 3),
    ("восемьдесят", 80, 3), ("девяносто", 90, 3),
    ("сто", 100, 4), ("двести", 200, 4), ("триста", 300, 4), ("четыреста", 400, 4), ("пятьсот", 500, 4), ("шестьсот", 600, 4),
    ("семьсот", 700, 4), ("восемьсот", 800, 4), ("девятьсот", 900, 4),
    ("тысяча", 1000, 5), ("тысячи", 1000, 5), ("тысяч", 1000, 5), ("тыща", 1000, 5), ("тыщи", 1000, 5), ("тыщ", 1000, 5),
    ("остаток", 0, 8),
    ("рубль", 0, 9), ("рубля", 0, 9), ("рублей", 0, 9), ("процент", 0, 9), ("процента", 0, 9), ("процентов", 0, 9), ("минута", 0, 9), ("минуты", 0, 9), ("минут", 0, 9),
    ("километр", 0, 9), ("километра", 0, 9), ("километров", 0, 9), ("миллиграмм", 0, 9), ("миллиграмма", 0, 9), ("миллиграммов", 0, 9),
    ("миллилитр", 0, 9), ("миллилитра", 0, 9), ("миллилитров", 0, 9), ("таблетка", 0, 9), ("таблетки", 0, 9), ("таблеток", 0, 9),
    ("км/ч", 0, 9), ("км", 0, 9), ("мл", 0, 9), ("мг", 0, 9), ("в", 0, 10), ("час", 0, 11),
];

/// The model writes Uzbek with ö, ş, ç for oʻ, sh, ch.
const UZ: Words = &[
    ("nol", 0, 0),
    ("bir", 1, 1), ("ikki", 2, 1), ("uç", 3, 1), ("tört", 4, 1), ("beş", 5, 1), ("olti", 6, 1), ("yetti", 7, 1), ("sakkiz", 8, 1), ("töqqiz", 9, 1),
    ("ön", 10, 3), ("yigirma", 20, 3), ("öttiz", 30, 3), ("qirq", 40, 3), ("ellik", 50, 3), ("oltmiş", 60, 3), ("yetmiş", 70, 3), ("sakson", 80, 3), ("töqson", 90, 3),
    ("yuz", 100, 7), ("ming", 1000, 5), ("qoldiq", 0, 8),
    ("rubl", 0, 9), ("foiz", 0, 9), ("daqiqa", 0, 9), ("minut", 0, 9), ("kilometr", 0, 9), ("milligramm", 0, 9), ("millilitr", 0, 9), ("tabletka", 0, 9), ("ta", 0, 9),
];

/// "7 remainder 1" is the value 7 + (1 + 1) * REST: the sum stays apart from every single number.
const REST: u32 = 1_000_000;

/// What has been said so far: thousands (None: not yet), the rest, and the smallest class still allowed.
#[derive(Clone, Copy)]
struct Part {
    th: Option<u32>,
    v: u32,
    below: u32, // the next word's value must be below this (1000 at the start of a group)
    any: bool,
    fem: bool, // "одна", "две": only "тысяча" may follow
    zero: bool,
    digits: bool, // the last word was digits
    whole: Option<u32>, // the number before "остаток"
    of: u8, // the class of the word that closed the number: 9, 10 or 11
}

const START: Part = Part { th: None, v: 0, below: 1000, any: false, fem: false, zero: false, digits: false, whole: None, of: 0 };

fn add_word(p: Part, v: u32, class: u8) -> Option<Part> {
    if class == 8 {
        // after a pause "остаток один" comes as a phrase of its own: a plain 1
        let whole = if p.any { Some(value(p)) } else { None };
        return if !p.fem && p.of == 0 && p.whole.is_none() { Some(Part { whole, ..START }) } else { None };
    }
    if class > 8 {
        return if p.any && p.of == [0, 9, 10][class as usize - 9] { Some(Part { of: class, ..p }) } else { None };
    }
    if p.zero || p.of > 0 || (p.fem && class != 5) {
        return None;
    }
    Some(match class {
        0 if !p.any => Part { zero: true, any: true, ..p },
        5 if p.th.is_none() && p.v < 1000 => Part { th: Some(p.v.max(1)), v: 0, below: 1000, any: true, fem: false, zero: false, digits: false, ..p },
        1 | 2 | 6 if p.below > 10 && (class != 2 || p.below > 20) && !p.digits => Part { v: p.v + v, below: 0, any: true, fem: class == 6, ..p },
        3 if p.below > 99 && !p.digits => Part { v: p.v + v, below: 20, any: true, ..p },
        4 if p.below == 1000 && !p.digits => Part { v: v, below: 100, any: true, ..p },
        7 if !p.digits && (p.below == 1000 || (p.v > 0 && p.v < 10)) => Part { v: p.v.max(1) * v, below: 100, any: true, ..p },
        _ => return None,
    })
}

/// Without the remainder.
fn value(p: Part) -> u32 {
    p.th.unwrap_or(0) * 1000 + p.v
}

fn add_digits(p: Part, w: &str) -> Option<Part> {
    let v: u32 = w.parse().ok()?;
    if p.zero || p.fem || p.of > 0 || (w.len() > 1 && w.starts_with('0') && !(p.digits || p.th.is_some()) ) {
        return None;
    }
    if p.digits && p.th.is_none() {
        // "4 056", "45 144"
        return if w.len() == 3 && p.v < 1000 && p.v > 0 { Some(Part { th: Some(p.v), v, below: 0, any: true, digits: true, ..p }) } else { None };
    }
    if p.th.is_some() {
        return if p.below == 1000 && w.len() <= 3 && !p.digits { Some(Part { v, below: 0, any: true, digits: true, ..p }) } else { None };
    }
    if p.any || w.len() > 6 {
        return None;
    }
    Some(Part { v, below: 0, any: true, zero: v == 0, digits: true, ..p })
}

/// The value of a whole text; None: not a number. With `prefix`, Some also for the beginning of one.
fn read(text: &str, prefix: bool, tables: &[Words]) -> Option<u32> {
    tables.iter().find_map(|t| read_in(text, prefix, t))
}

fn read_in(text: &str, prefix: bool, words: Words) -> Option<u32> {
    let t = text.trim_start_matches([' ', '\u{2581}']);
    let low: String = t.chars().flat_map(|c| c.to_lowercase()).map(|c| if c == '\u{2581}' || c == '\u{a0}' { ' ' } else { c }).collect();
    let body = low.trim_end_matches(['.', '!', '?', '…', ',', '%']);
    if body.len() != low.len() {
        // only marks may follow: a closed text
        return if body.is_empty() || low.len() - body.len() > 3 { None } else { read_in(body, false, words) };
    }
    if body.is_empty() {
        return if prefix { Some(0) } else { None };
    }
    let mut p = START;
    let said: Vec<&str> = body.split(' ').collect();
    for (i, w) in said.iter().enumerate() {
        let last = i + 1 == said.len();
        if w.is_empty() {
            if last && prefix { return Some(0) }
            return None;
        }
        // "семь, остаток один": the comma may stand only there
        let (w, comma) = if last { (*w, false) } else { w.strip_suffix(',').map_or((*w, false), |w| (w, true)) };
        if comma && !words.iter().any(|&(x, _, c)| c == 8 && (x == said[i + 1] || i + 2 == said.len() && prefix && x.starts_with(said[i + 1]))) {
            return None;
        }
        if w.bytes().all(|b| b.is_ascii_digit()) {
            if last && prefix {
                // the beginning of a longer one
                let open = w.len() <= if p.any { 3 } else { 6 };
                let after = !p.any || (p.digits && p.th.is_none() && p.v > 0 && p.v < 1000) || (p.th.is_some() && p.below == 1000 && !p.digits);
                return if open && after && !p.zero && !p.fem && p.of == 0 { Some(0) } else { None };
            }
            p = add_digits(p, w)?;
            continue;
        }
        if last && prefix {
            return if words.iter().any(|&(x, v, c)| x.starts_with(w) && add_word(p, v, c).is_some()) { Some(0) } else { None };
        }
        let &(_, v, c) = words.iter().find(|&&(x, _, _)| x == w)?;
        p = add_word(p, v, c)?;
    }
    if p.of == 10 && !prefix {
        return None;
    }
    match p.whole {
        None if p.any || prefix => Some(value(p)),
        None => None,
        // nothing said after "остаток" yet
        Some(_) if !p.any => if prefix { Some(0) } else { None },
        Some(q) if value(p) < 1000 => Some(q + (value(p) + 1) * REST),
        Some(_) => None,
    }
}

/// How far (log-probability) behind the best a hypothesis is given up.
const DROP: f32 = 9.0;

fn lse2(a: f32, b: f32) -> f32 {
    let (hi, lo) = (a.max(b), a.min(b));
    hi + (1.0 + exp(lo - hi)).ln()
}

/// A hypothesis with the text it has written.
#[derive(Clone)]
struct H {
    h: Hyp,
    text: String,
}

/// The result: values, best first, with the log-probability of each (all its spellings), that of writing nothing, and
/// the free text with its own.
pub struct Heard {
    pub values: Vec<(u32, f32)>,
    pub nothing: f32,
    pub free: String,
    pub free_logp: f32,
}

impl Model {
    /// The tokens that may ever be a part of a number.
    fn number_pieces(&self, ids: &[u32], tables: &[Words]) -> Vec<(usize, String)> {
        let mut out = Vec::new();
        for (k, &id) in ids.iter().enumerate() {
            let Some(p) = self.pieces.get(id as usize) else { continue };
            if id == 0 || p.is_empty() {
                continue;
            }
            let low: String = p.chars().flat_map(|c| c.to_lowercase()).collect();
            let core = low.trim_matches(['\u{2581}', '.', '!', '?', '…', ',', '%']);
            let ok = core.is_empty() && !low.is_empty()
                || core.bytes().all(|b| b.is_ascii_digit())
                || !core.contains('\u{2581}') && tables.iter().any(|t| t.iter().any(|w| w.0.contains(core)));
            if ok {
                out.push((k, p.clone()));
            }
        }
        out
    }

    /// `uzbek`: the number may be said in Uzbek as well as in Russian.
    pub fn number(&self, audio: &[f32], lang: usize, beam: usize, uzbek: bool) -> Option<Heard> {
        let tables: &[Words] = if uzbek { &[UZ, RU] } else { &[RU] };
        let (enc, t) = self.encode_audio(audio, lang)?;
        let ep = self.joiner.enc.apply(&enc, t);
        let (out, ids) = &self.joiner.out[lang];
        let cand = self.number_pieces(ids, tables);
        let blank = ids.iter().position(|&i| i == 0)?;
        let mut next: BTreeMap<String, Vec<usize>> = BTreeMap::new(); // text -> places in `cand` that may follow
        let mut ihc = IhCache::default();
        let tdt = self.dur.is_some();
        let mut buckets: Vec<Vec<H>> = (0..=t).map(|_| Vec::new()).collect(); // [t]: done
        buckets[0] = self.start_beam(lang).into_iter().map(|h| H { h, text: String::new() }).collect();
        let push = |l: &mut Vec<H>, x: H| match l.iter_mut().find(|o| o.h.toks.len() == x.h.toks.len() && o.h.toks.iter().zip(&x.h.toks).all(|(a, b)| a.id == b.id)) {
            Some(o) => o.h.logp = lse2(o.h.logp, x.h.logp),
            None => l.push(x),
        };
        let (mut lt, mut ld) = (Vec::<f32>::new(), Vec::<f32>::new());
        let lsm = |v: &[f32], dst: &mut Vec<f32>| {
            let l = crate::kernels::log_sum_exp(v, v.iter().cloned().fold(f32::MIN, f32::max));
            dst.clear();
            dst.extend(v.iter().map(|x| x - l));
        };
        for i in 0..t {
            let mut cur = core::mem::take(&mut buckets[i]);
            for _ in 0..=TDT_MAX_SYM {
                if cur.is_empty() {
                    break;
                }
                // the best ones; the one that has written nothing always stays (its probability is compared at the end)
                cur.sort_by(|a, b| b.h.logp.total_cmp(&a.h.logp));
                if cur.len() > beam {
                    if let Some(e) = cur.iter().position(|x| x.text.is_empty()).filter(|&e| e >= beam) {
                        cur.swap(beam - 1, e);
                    }
                    cur.truncate(beam);
                }
                let least = cur.iter().map(|x| x.h.logp).fold(f32::MIN, f32::max) - DROP;
                cur.retain(|x| x.h.logp > least || x.text.is_empty());
                let pend: Vec<u32> = cur.iter().filter(|x| x.h.pending).map(|x| x.h.toks.last().unwrap().id).collect();
                let mut decs: Vec<&mut Decoding> = cur.iter_mut().filter(|x| x.h.pending).map(|x| { x.h.pending = false; &mut x.h.dec }).collect();
                self.advance_batch(&mut decs, &pend, &mut ihc);
                let n = cur.len();
                let rows = self.joint_rows(&ep, i, &cur.iter().map(|x| &x.h.dec).collect::<Vec<_>>());
                let la = out.apply(&rows, n);
                let da = self.dur.as_ref().map(|d| d.apply(&rows, n));
                let vn = la.len() / n;
                let mut stay = Vec::new();
                for (j, x) in cur.iter().enumerate() {
                    lsm(&la[j * vn..(j + 1) * vn], &mut lt);
                    ld.clear();
                    match &da {
                        Some(d) => { let dn = d.len() / n; lsm(&d[j * dn..(j + 1) * dn], &mut ld) }
                        None => ld.extend([0.0, f32::NEG_INFINITY]),
                    }
                    let mut put = |x: H, d: usize, stay: &mut Vec<H>| if d == 0 { push(stay, x) } else { push(&mut buckets[(i + d).min(t)], x) };
                    // nothing here: on by 1..
                    if tdt {
                        for (d, &l) in ld.iter().enumerate().skip(1) {
                            let mut y = x.clone();
                            y.h.logp += lt[blank] + l;
                            put(y, d, &mut stay);
                        }
                    } else {
                        let mut y = x.clone();
                        y.h.logp += lt[blank];
                        put(y, 1, &mut stay);
                    }
                    let follow = next.entry(x.text.clone()).or_insert_with(|| {
                        (0..cand.len()).filter(|&c| { let mut s = x.text.clone(); s.push_str(&cand[c].1); read(&s, true, tables).is_some() }).collect()
                    });
                    let mut top: Vec<(f32, usize)> = follow.iter().map(|&c| (lt[cand[c].0], c)).collect();
                    top.sort_by(|a, b| b.0.total_cmp(&a.0));
                    // (a hypothesis still without a word keeps its likeliest beginnings, however unlikely)
                    let far = top.first().map_or(0.0, |t| t.0) - DROP;
                    for &(l, c) in top.iter().take(beam).filter(|t| t.0 > far && (x.text.is_empty() || t.0 > -2.0 * DROP)) {
                        for (d, &m) in ld.iter().enumerate() {
                            if m < -DROP { continue }
                            let mut y = x.clone();
                            y.h.logp += l + m;
                            y.h.toks.push(Token { id: ids[cand[c].0], frame: i as u32, logp: l });
                            y.h.pending = true;
                            y.text.push_str(&cand[c].1);
                            put(y, d, &mut stay);
                        }
                    }
                }
                cur = stay;
            }
            for x in cur {
                push(&mut buckets[i + 1], x);
            }
        }
        let mut nothing = f32::NEG_INFINITY;
        let mut values: Vec<(u32, f32)> = Vec::new();
        for x in &buckets[t] {
            if x.text.is_empty() {
                nothing = lse2(nothing.max(-1e9), x.h.logp);
            } else if let Some(v) = read(&x.text, false, tables) {
                match values.iter_mut().find(|o| o.0 == v) {
                    Some(o) => o.1 = lse2(o.1, x.h.logp),
                    None => values.push((v, x.h.logp)),
                }
            }
        }
        values.sort_by(|a, b| b.1.total_cmp(&a.1));
        let mut dec = Decoding::new(self, lang);
        let g = match &self.dur {
            Some(d) => self.greedy_tdt(d, &enc, t, lang, &mut dec, 0),
            None => self.greedy(&enc, t, lang, &mut dec, 0),
        };
        let free: String = g.iter().filter_map(|k| self.pieces.get(k.id as usize)).map(|s| s.as_str()).collect::<String>().replace('\u{2581}', " ");
        Some(Heard { values, nothing, free, free_logp: g.iter().map(|k| k.logp).sum() })
    }
}

#[cfg(test)]
mod tests {
    use super::{REST, RU, UZ, Words, read};

    fn check(t: &[Words], yes: &[(&str, u32)], no: &[&str]) {
        for &(s, v) in yes {
            assert_eq!(read(s, false, t), Some(v), "{s}");
            let c: Vec<char> = s.chars().collect();
            for k in 0..=c.len() { let p: String = c[..k].iter().collect(); assert!(read(&p, true, t).is_some(), "{p}"); }
        }
        for s in no {
            assert_eq!(read(s, false, t), None, "{s}");
        }
    }

    #[test]
    fn numbers() {
        check(&[RU], &[("Сорок семь.", 47), ("47", 47), ("▁47.", 47), ("сто", 100), ("Тысяча", 1000), ("одна тысяча пять", 1005), ("4 056", 4056), ("4▁тысячи▁56", 4056),
            ("девять тысяч девятьсот девяносто девять", 9999), ("двести", 200), ("две", 2), ("ноль", 0), ("0.", 0), ("100...", 100), ("двенадцать", 12), ("сто десять", 110), ("две тысячи", 2000),
            ("сорок тысяч", 40000), ("Одиннадцать тысяч девяносто два.", 11092), ("двадцать одна тысяча сто", 21100), ("девятьсот девяносто девять тысяч девятьсот девяносто девять", 999999), ("45 144", 45144), ("45144", 45144), ("12▁тысяч▁5", 12005),
            ("семь остаток один", 7 + 2 * REST), ("Семь, остаток один.", 7 + 2 * REST), ("7, остаток 1.", 7 + 2 * REST), ("сорок два остаток ноль", 42 + REST), ("1 200 остаток 5", 1200 + 6 * REST), ("остаток один", 1),
            ("сорок семь рублей.", 47), ("15%.", 15), ("две таблетки", 2), ("двадцать одна минута", 21), ("80 километров в час.", 80), ("1 250 рублей", 1250), ("ноль рублей", 0), ("сорок тысяч рублей", 40000)],
            &["", "сорок десять", "семь сорок", "пять шесть", "47 47", "047", "двадцать двенадцать", "привет", "две семь", "ноль пять", "1234567", "4567 тысяч", "47 семь", "десять пять", "qirq", "остаток", "семь остаток", "семь, один", "семь остаток один остаток два", "две остаток один", "рублей", "пять рублей семь", "80 километров в", "пять в час", "семь рублей остаток один", "пять час"]);
    }

    #[test]
    fn uzbek() {
        check(&[UZ], &[("Qirq yetti.", 47), ("47", 47), ("▁Ön▁bir", 11), ("ön", 10), ("yuz", 100), ("bir yuz", 100), ("uç yuz beş", 305), ("yuz ön", 110), ("ming", 1000), ("bir ming beş", 1005),
            ("töqqiz ming töqqiz yuz töqson töqqiz", 9999), ("ikki ming", 2000), ("ming yuz", 1100), ("4 056", 4056), ("nol", 0), ("sakson sakkiz", 88), ("ming töqqiz yuz sakson", 1980), ("qirq ming", 40000), ("bir yuz ming", 100000), ("ön bir ming töqson ikki", 11092), ("yetti qoldiq bir", 7 + 2 * REST), ("qirq yetti rubl", 47), ("ön beş foiz", 15)],
            &["", "qirq ön", "yetti qirq", "beş olti", "ön ikki yuz", "yuz yuz", "yuz ikki yuz", "ming ming", "nol beş", "salom", "47 yetti", "сорок", "qoldiq"]);
        // either language, one at a time
        check(&[UZ, RU], &[("qirq yetti", 47), ("сорок семь", 47), ("47", 47)], &["qirq семь", "сорок yetti"]);
    }
}
