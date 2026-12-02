// Typed answers (src/lib/answer.js): when a typed text counts as one of a question's keys.
// The keys here are made up for the tests; none is from a real bank.
// Run: node --test tests/answer.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { normName, answerForm, keyForms, answerOk, answerOkBefore, answerHints } from '../src/lib/answer.js';

const right = (key, ...typed) => { for (const t of typed) assert.equal(answerOk([key], t), true, `${JSON.stringify(t)} for ${JSON.stringify(key)}`); };
const wrong = (key, ...typed) => { for (const t of typed) assert.equal(answerOk([key], t), false, `${JSON.stringify(t)} for ${JSON.stringify(key)}`); };

test('case, accents, punctuation and spacing do not count', () => {
  right('Mitokondria', 'mitokondria', 'MITOKONDRIA', '  mitokondria. ', 'Mitokóndria', '"Mitokondria"');
  right('Nucleus pulposus(?)', 'nucleus pulposus', 'Nucleus  pulposus');
  right('Corpus vitreum', 'corpus-vitreum', 'corpus_vitreum');
  wrong('Incus', 'inkus', 'incu', 'incus s');
  wrong('Mitokondria', 'mito kondria', 'ribosom');
});

test('a leading os, m., n., a., v. or regio is left out on both sides, only in front of a name', () => {
  right('M. masseter', 'masseter', 'musculus masseter', 'm masseter', 'M.masseter');
  right('Masseter', 'M. masseter', 'mm. masseter');
  right('N. facialis', 'facialis', 'nervus facialis', 'n.facialis');
  right('A. maxillaris', 'maxillaris', 'arteria maxillaris');
  right('Vena lingualis', 'v. lingualis', 'lingualis');
  right('Regio frontalis', 'frontalis');
  right('Os frontale', 'frontale', 'ossa frontale');
  wrong('M. masseter', 'm', 'musculus', 'm.');
  assert.equal(normName('M.'), 'm', 'a word alone stays');
  assert.equal(normName('Os os sphenoidale'), 'sphenoidale');
  assert.equal(normName('Musculus'), 'musculus');
});

test('a key that lists several things takes them in any order, with any of the separators', () => {
  const k = 'Malleus dan incus';
  right(k, 'malleus dan incus', 'Incus, malleus', 'incus & malleus', 'malleus + incus', 'malleus; incus', 'malleus\nincus', 'malleus serta incus', 'incus and malleus', 'os incus, os malleus');
  wrong(k, 'malleus', 'incus', 'malleus, incus, stapes', 'malleus, malleus', 'malleusdanincus');
  right('Sudan', 'sudan', 'SUDAN');
  wrong('Sudan', 'su dan');
  assert.equal(answerForm('B, a dan C'), 'a\nb\nc');
  assert.equal(answerForm(' , ; '), '');
});

test('a key written "X atau Y" takes X, Y, or the two with atau between them either way round', () => {
  const k = 'Temporalis atau masseter';
  right(k, 'temporalis', 'Masseter', 'm. masseter', 'temporalis atau masseter', 'masseter atau temporalis', 'M. masseter atau m. temporalis');
  wrong(k, 'pterygoideus lateralis', 'temporal', 'temporalis dan masseter', 'temporalis atau buccinator', 'temporalis atau masseter atau buccinator');
  assert.deepEqual(keyForms(k), ['temporalis atau masseter', 'temporalis', 'masseter', 'atau:masseter|temporalis']);
  assert.deepEqual(keyForms('Incus'), ['incus'], 'one form when there is no "atau"');
  wrong('Masseter', 'masseter atau temporalis', 'temporalis atau masseter');
});

test('any of several keys will do; nothing typed or no keys is never right', () => {
  assert.equal(answerOk(['Mitokondria', 'Mitochondria'], 'mitochondria'), true);
  assert.equal(answerOk(['Mitokondria', 'Mitochondria'], 'mitokondria'), true);
  assert.equal(answerOk(['Mitokondria'], 'mitochondria'), false);
  for (const t of ['', '   ', '...', '\n', null, undefined]) assert.equal(answerOk(['Mitokondria'], t), false, JSON.stringify(t));
  assert.equal(answerOk([], 'mitokondria'), false);
  assert.equal(answerOk(undefined, 'mitokondria'), false);
  assert.equal(answerOk('Mitokondria', 'mitokondria'), false, 'the keys are a list');
});

test('the things of a list may also be written one after another, with nothing between them', () => {
  right('Malleus dan incus', 'malleus incus', 'incus malleus', 'os malleus os incus', 'Malleus Incus.');
  right('Stapes, malleus dan incus', 'stapes malleus, incus', 'malleus incus stapes', 'incus, stapes malleus');
  const k = 'Arteria carotis interna dan vena jugularis externa';
  right(k, 'carotis interna jugularis externa', 'a. carotis interna v. jugularis externa', 'interna carotis, externa jugularis');
  wrong(k, 'carotis externa jugularis interna', 'carotis externa, jugularis interna', 'carotis interna', 'carotis jugularis interna externa');
  wrong('Malleus dan incus', 'malleus incus stapes', 'malleus malleus', 'malleusincus', 'malleus, incus incus');
  wrong('Nucleus pulposus', 'nucleus, pulposus', 'nucleus pulposus nucleus');
});

test('where both sides name the kind of structure, they must agree', () => {
  right('A. radialis', 'radialis', 'arteria radialis', 'aa. radialis', 'A radialis');
  wrong('A. radialis', 'v. radialis', 'vena radialis', 'n. radialis', 'm radialis');
  right('Radialis', 'v. radialis', 'n. radialis');
  wrong('Arteria carotis interna dan vena jugularis externa', 'v. carotis interna, a. jugularis externa');
  right('Hepatitis A virus', 'hepatitis a virus', 'Hepatitis-A virus');
  wrong('Hepatitis A virus', 'hepatitis virus', 'hepatitis b virus');
});

test('answerOkBefore keeps the rules runs were scored with before', () => {
  assert.equal(answerOkBefore(['Malleus dan incus'], 'malleus incus'), false);
  assert.equal(answerOkBefore(['Malleus dan incus'], 'incus, malleus'), true);
  assert.equal(answerOkBefore(['A. radialis'], 'v. radialis'), true);
  assert.equal(answerOkBefore(['Temporalis atau masseter'], 'masseter atau temporalis'), true);
  assert.equal(answerOkBefore(['Cruris posterior'], 'posterior cruris'), false);
  assert.equal(answerOkBefore(['Mitokondria'], ''), false);
  assert.equal(answerOkBefore(undefined, 'mitokondria'), false);
});

test('answerHints says what a wrong answer has in common with the closest key', () => {
  const none = { near: [], miss: [], extra: [], kind: null };
  assert.equal(answerHints(['M. masseter'], 'masseter'), null, 'nothing for a right answer');
  assert.equal(answerHints(['Mitokondria'], 'ribosom'), null, 'nothing when no word is close');
  assert.equal(answerHints(['Mitokondria'], ''), null);
  assert.equal(answerHints(undefined, 'mitokondria'), null);
  assert.deepEqual(answerHints(['M. masseter'], 'masetter'), { ...none, n: 1, got: 0, near: [['masetter', 'masseter']] });
  assert.deepEqual(answerHints(['Extensor digitorum'], 'ekstensor digitorum'), { ...none, n: 1, got: 0, near: [['ekstensor', 'extensor']] }, 'Latin and Indonesian spellings');
  assert.deepEqual(answerHints(['Thorax'], 'toraks').near, [['toraks', 'thorax']]);
  assert.equal(answerHints(['Inferior'], 'anterior'), null, 'another first letter is another word');
  assert.deepEqual(answerHints(['Biceps brachii'], 'biceps'), { ...none, n: 1, got: 0, miss: ['brachii'] });
  assert.deepEqual(answerHints(['Biceps femoris'], 'bisep femoris').near, [['bisep', 'biceps']], 'a soft c written s');
  assert.deepEqual(answerHints(['Caecum'], 'sekum').near, [['sekum', 'caecum']]);
  assert.deepEqual(answerHints(['Plantaris'], 'plantar').near, [['plantar', 'plantaris']], 'the same word cut short');
  assert.deepEqual(answerHints(['Nucleus pulposus'], 'nucleus pulposus anterior'), { ...none, n: 1, got: 1, extra: ['anterior'] });
  assert.deepEqual(answerHints(['A. radialis'], 'v. radialis'), { ...none, n: 1, got: 0, kind: ['v', 'a'] });
  assert.deepEqual(answerHints(['Malleus, incus dan stapes'], 'malleus, inkus'), { ...none, n: 3, got: 1, near: [['inkus', 'incus']], miss: ['stapes'] });
  assert.deepEqual(answerHints(['Temporalis atau masseter'], 'temporalis dan masseter'), { ...none, n: 1, got: 1 }, 'the other side of an atau is not extra');
  assert.deepEqual(answerHints(['Arteria carotis interna dan vena jugularis externa'], 'carotis externa, jugularis interna'), { ...none, n: 2, got: 0 });
  assert.deepEqual(answerHints(['Hepatitis B virus'], 'hepatitis a virus'), { ...none, n: 1, got: 0, miss: ['b'], extra: ['a'] });
  assert.deepEqual(answerHints(['Mitokondria', 'Masseter'], 'masetter').near, [['masetter', 'masseter']], 'the closest of several keys');
});
