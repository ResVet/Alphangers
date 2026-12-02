// Typed answers: a try out question of type "sa" is answered by typing, and the typed text is
// checked against the question's keys (its `a`, the answers as the question writers wrote them).
// Shared by the try out page (src/legacy/app.js), the seal script and the tests.
//
// A typed answer is right when it says what one of the keys says. Case, accents, punctuation and
// spacing do not count, and neither does the order of the words in a name. A leading os, ossa, m.,
// musculus, n., nervus, a., arteria, v., vena or regio in front of a name may be left out on either
// side, but where both sides have one they must agree: "v. radialis" is not "A. radialis". A key
// written "X atau Y" takes X, Y, or the two with atau between them either way round. A key that
// lists several things, separated by commas, semicolons, &, +, new lines or the words dan, serta or
// and, takes the same things in any order, also written one after another with nothing between
// them ("malleus incus" for "Malleus dan incus"). Anything else is for the student to judge: the
// page shows the key, what the answer has in common with it (answerHints), and lets them count
// their answer right themselves.

// the words that may stand in front of a name, and the kind of structure each one names
const KIND = {
  os: 'os', ossa: 'os',
  m: 'm', mm: 'm', musculus: 'm', musculi: 'm',
  n: 'n', nn: 'n', nervus: 'n', nervi: 'n',
  a: 'a', aa: 'a', arteria: 'a', arteriae: 'a',
  v: 'v', vv: 'v', vena: 'v', venae: 'v',
  regio: 'regio',
};
const LEAD = new Set(Object.keys(KIND));
const ITEMS = /[,;&+\n\r]|\s(?:dan|serta|and)\s/i;
const OR = /\s+atau\s+/i;

/** The words of a text as compared: lower case, no accents or punctuation. */
function words(s) {
  return String(s ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

/** One name as compared: lower case, no accents or punctuation, single spaces, no leading os, m. … */
export function normName(s) {
  const w = words(s);
  while (w.length > 1 && LEAD.has(w[0])) w.shift();
  return w.join(' ');
}

/** What an answer says, as compared: its names, in order, one per line ("" when it says nothing). */
export function answerForm(s) {
  return String(s ?? '')
    .split(ITEMS)
    .map(normName)
    .filter(Boolean)
    .sort()
    .join('\n');
}

/** "X atau Y" as compared, whichever way round it is written ("" without two sides to an atau). */
function eitherForm(s) {
  const sides = String(s ?? '').split(OR).map(answerForm).filter(Boolean);
  return sides.length > 1 ? 'atau:' + sides.sort().join('|') : '';
}

/** The forms a key accepts: the key itself and, for "X atau Y", each of X and Y and the pair either way round. */
export function keyForms(key) {
  const out = [];
  for (const part of [key, ...String(key ?? '').split(OR)]) {
    const f = answerForm(part);
    if (f && !out.includes(f)) out.push(f);
  }
  const either = eitherForm(key);
  if (either) out.push(either);
  return out;
}

// One thing an answer names, from its words: the kind its leading word gives ('' without one), its
// other words, and all its words (raw).
function itemOf(raw) {
  const w = raw.slice();
  let kind = '';
  while (w.length > 1 && LEAD.has(w[0])) {
    const k = KIND[w.shift()];
    if (!kind) kind = k;
  }
  return { kind, w, raw };
}
function itemsOf(s) {
  return String(s ?? '')
    .split(ITEMS)
    .map((part) => itemOf(words(part)))
    .filter((it) => it.w.length);
}
// A text as compared: its sides (more than one when it says "X atau Y"), each a list of things.
function parse(s) {
  const sides = String(s ?? '').split(OR).map(itemsOf).filter((items) => items.length);
  return sides.length ? sides : null;
}
const fits = (k1, k2) => !k1 || !k2 || k1 === k2;
const sameWords = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const sorted = (w) => w.slice().sort();

// The typed things (t) name the key's things (k) one to one, in any order: each the same words in
// any order, with kinds that agree. One typed thing may name several of the key's things written
// one after another with nothing between them ("malleus incus" for "Malleus dan incus"), but never
// part of one, so "carotis externa jugularis interna" is not "A. carotis interna, v. jugularis externa".
function sameSide(t, k) {
  const want = k.map((it) => sorted(it.w));
  const longest = Math.max(...want.map((w) => w.length));
  const used = k.map(() => false);
  const dead = new Set();
  const from = (ti, pos) => {
    const raw = t[ti].raw;
    if (pos === raw.length) return ti + 1 === t.length ? used.every(Boolean) : from(ti + 1, 0);
    const at = ti + ':' + pos + ':' + used.map(Number).join('');
    if (dead.has(at)) return false;
    for (let end = pos + 1; end <= raw.length; end++) {
      const it = itemOf(raw.slice(pos, end));
      if (it.w.length > longest) break;
      const w = sorted(it.w);
      for (let j = 0; j < k.length; j++) {
        if (used[j] || !fits(it.kind, k[j].kind) || !sameWords(w, want[j])) continue;
        used[j] = true;
        if (from(ti, end)) return true;
        used[j] = false;
      }
    }
    dead.add(at);
    return false;
  };
  return from(0, 0);
}

function keyTakes(key, typed) {
  const k = parse(key);
  if (!k) return false;
  if (typed.length > 1) {
    // "X atau Y" typed: the key says the same two (or more) things, either way round
    if (typed.length !== k.length) return false;
    const used = new Array(k.length).fill(false);
    return typed.every((side) => {
      const j = k.findIndex((ks, n) => !used[n] && sameSide(side, ks));
      if (j < 0) return false;
      used[j] = true;
      return true;
    });
  }
  return k.some((side) => sameSide(typed[0], side));
}

/** True when the typed text matches one of the keys. */
export function answerOk(keys, typed) {
  if (!Array.isArray(keys)) return false;
  const t = parse(typed);
  return !!t && keys.some((k) => keyTakes(k, t));
}

/** The rules before December 2026, for runs scored with them (src/legacy/app.js brings those in line). */
export function answerOkBefore(keys, typed) {
  const got = answerForm(typed);
  if (!got || !Array.isArray(keys)) return false;
  const either = eitherForm(typed);
  return keys.some((k) => {
    const forms = keyForms(k);
    return forms.includes(got) || (!!either && forms.includes(either));
  });
}

// How far apart two words are: letters added, left out, changed or swapped (two next to each
// other), counted up to max + 1.
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d = [];
  for (let i = 0; i <= a.length; i++) d.push([i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let low = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2][j - 2] + 1);
      d[i][j] = v;
      if (v < low) low = v;
    }
    if (low > max) return max + 1;
  }
  return d[a.length][b.length];
}
// A word as it sounds, near enough: Latin and Indonesian spellings of a name agree ("externa",
// "eksterna"; "triceps", "trisep"; "brachii", "brakii"; "caecum", "sekum"), and so do doubled
// letters.
function spelt(w) {
  return w
    .replace(/ph/g, 'f')
    .replace(/th/g, 't')
    .replace(/ch/g, 'k')
    .replace(/qu/g, 'ku')
    .replace(/[ao]e/g, 'e')
    .replace(/x/g, 'ks')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c/g, 'k')
    .replace(/y/g, 'i')
    .replace(/([a-z])\1+/g, '$1');
}
// Another way of writing the same word, a slip of the keys, or the same word cut short or with
// another ending: the same first letter, then one letter off in a word of four or more letters,
// two in a word of eight or more, or one word the start of the other (five letters or more).
function slip(t, k) {
  const a = spelt(t);
  const b = spelt(k);
  if (a === b) return t !== k && Math.min(t.length, k.length) >= 3;
  if (a[0] !== b[0]) return false;
  const n = Math.min(a.length, b.length);
  if (n >= 5 && (a.startsWith(b) || b.startsWith(a))) return true;
  const max = n >= 8 ? 2 : n >= 4 ? 1 : 0;
  return max > 0 && distance(a, b, max) <= max;
}

// Does some typed thing say this key thing: a run of its words, the same words in any order, not
// starting just after an os, m., n. … (whose kind it would leave out).
function names(items, it) {
  const want = sorted(it.w);
  return items.some(({ raw }) => {
    for (let i = 0; i < raw.length; i++) {
      if (i > 0 && LEAD.has(raw[i - 1])) continue;
      for (let j = i + 1; j <= raw.length; j++) {
        const r = itemOf(raw.slice(i, j));
        if (r.w.length > want.length) break;
        if (fits(r.kind, it.kind) && sameWords(sorted(r.w), want)) return true;
      }
    }
    return false;
  });
}

/**
 * What a typed answer that does not match has in common with the key it comes closest to, for the
 * page to show: null when it matches, or when it has no word of any key, even misspelt. Otherwise
 * { n: the things that key lists, got: how many of them the answer says, near: [[typed word, key
 * word], …] for words one or two letters off, miss: key words it lacks, extra: its words that the
 * key does not have anywhere, kind: [typed kind, key kind] when it names another kind of structure
 * (os, m, n, a, v, regio), or null }. Words are given as compared: lower case, without accents.
 */
export function answerHints(keys, typed) {
  if (!Array.isArray(keys) || answerOk(keys, typed)) return null;
  const t = parse(typed);
  if (!t) return null;
  const items = t.flat();
  let best = null;
  for (const key of keys) {
    const sides = parse(key) || [];
    const inKey = new Set(sides.flat().flatMap((it) => it.raw));
    for (const side of sides) {
      const kw = side.flatMap((it) => it.w);
      const own = new Set(kw);
      const kinds = new Set(side.map((it) => it.kind).filter(Boolean));
      // the typed words, less an os, m., n. … in front of a name (and so naming a kind), unless the
      // key has that word in a name of its own ("Hepatitis A virus")
      const tk = new Set();
      const left = [];
      for (const it of items) {
        it.raw.forEach((x, i) => {
          if (LEAD.has(x) && !own.has(x) && (i === 0 || kinds.size)) tk.add(KIND[x]);
          else left.push(x);
        });
      }
      const miss = [];
      let ok = 0;
      for (const x of kw) {
        const i = left.indexOf(x);
        if (i >= 0) {
          left.splice(i, 1);
          ok++;
        } else miss.push(x);
      }
      const near = [];
      for (let m = 0; m < miss.length; m++) {
        const i = left.findIndex((x) => slip(x, miss[m]));
        if (i < 0) continue;
        near.push([left[i], miss[m]]);
        left.splice(i, 1);
        miss.splice(m, 1);
        m--;
      }
      if (!ok && !near.length) continue;
      const extra = left.filter((x) => !inKey.has(x));
      const score = 2 * ok + 1.5 * near.length - miss.length - 0.5 * extra.length;
      if (best && score <= best.score) continue;
      const got = side.filter((it) => names(items, it)).length;
      const ta = [...tk];
      const kind = ta.length && kinds.size && !ta.some((x) => kinds.has(x)) ? [ta[0], [...kinds][0]] : null;
      best = { score, hint: { n: side.length, got, near, miss, extra, kind } };
    }
  }
  return best ? best.hint : null;
}
