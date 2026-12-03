// The try out's way in, end to end, on the mock build (fake Google and a fake /api/cbt in the
// page, fixture banks from tests/fixtures/cbt), under the production headers.
//   npx vite build --mode mock --outDir dist-mock && node --test tests/tryout.e2e.mjs
// Env: CHROMIUM_PATH (default /opt/pw-browsers/chromium), SHOTS=<dir> to keep screenshots.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { serveDist } from './lib/serve-dist.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const EXE = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
const SHOTS = process.env.SHOTS;
const FIRESTORE = 'https://firestore.googleapis.com';
const AXE = readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const FORBIDDEN = /blokir|pelanggaran|banned/i;
const INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 339.0.3.12.91';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let srv, browser;
before(async () => {
  assert.ok(existsSync(join(process.env.DIST_MOCK_DIR || join(ROOT, 'dist-mock'), 'index.html')), 'run "npx vite build --mode mock --outDir dist-mock" first');
  srv = await serveDist({ dir: process.env.DIST_MOCK_DIR || join(ROOT, 'dist-mock') });
  browser = await chromium.launch({ executablePath: EXE });
});
after(async () => {
  await browser?.close();
  srv?.server.close();
});

/** The try out of the mock build, in one scenario, with everything that went wrong collected. */
async function open({ cbt = 'claim', w = 390, h = 844, ua, ch = 'tryout', ready = '.to-blk.on[data-b="b3"]' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900, isMobile: w < 900, userAgent: ua, reducedMotion: 'reduce' });
  await ctx.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));
  });
  await ctx.route(FIRESTORE + '/**', (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":{"code":404,"status":"NOT_FOUND"}}' }));
  const page = await ctx.newPage();
  const errors = [], outside = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    if (m.text().startsWith('Failed to load resource') && m.location().url.startsWith(FIRESTORE)) return;
    errors.push('console: ' + m.text());
  });
  page.on('request', (r) => {
    const u = r.url();
    if (u.startsWith(srv.url) || u.startsWith('data:') || u.startsWith('blob:')) return;
    if (u.startsWith(FIRESTORE + '/v1/projects/') && r.method() === 'GET' && /\/documents\/content\/[a-z]+\?key=/.test(u)) return;
    outside.push(u);
  });
  await page.goto(`${srv.url}/?mock&cbt=${cbt}#${ch}`, { waitUntil: 'load' });
  await page.waitForSelector(ready, { timeout: 20000 });
  const s = { ctx, page, errors, outside, ev: (f, a) => page.evaluate(f, a), tag: `${cbt}-${w}` };
  return s;
}

async function shot(s, name) {
  if (SHOTS) await s.page.screenshot({ path: join(SHOTS, `${name}-${s.page.viewportSize().width}.png`) }).catch(() => {});
}
async function axe(s, what) {
  if (!(await s.ev(() => !!window.axe))) await s.ev(AXE);
  const r = await s.ev(() => window.axe.run(document.getElementById('panel'), { resultTypes: ['violations'] }));
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id + ': ' + v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | '));
  assert.deepEqual(bad, [], 'axe on ' + what);
}
/** Words a student must never read: checked in the panel, its attributes, the toast and the title. */
async function words(s, what) {
  const text = await s.ev(() => {
    const p = document.getElementById('panel');
    const attrs = [...p.querySelectorAll('*')].flatMap((el) => [...el.attributes].map((a) => a.value));
    return [p.innerText, document.getElementById('toast').textContent, document.title, ...attrs].join('\n');
  });
  assert.doesNotMatch(text, FORBIDDEN, what);
}
async function done(s) {
  assert.deepEqual(await s.ev(() => window.__csp), [], 'CSP violations');
  assert.deepEqual(s.errors, [], 'page errors');
  assert.deepEqual(s.outside, [], 'requests to other hosts');
  await s.ctx.close();
}
const gate = (s, kind) => s.page.waitForSelector(`.to-gate[data-gate="${kind}"]`, { timeout: 10000 });
const fits = (s) => s.ev(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('panel').scrollWidth <= innerWidth);
const focusedHeading = (s) => s.ev(() => document.activeElement && document.activeElement.matches('.to-h'));
async function claim(s, nim) {
  await s.page.fill('#toNim', nim);
  await s.page.click('.to-nimf [type="submit"]');
}
async function signIn(s, kind) {
  await s.page.click('[data-act="gin"]');
  await gate(s, kind);
}
const picOk = (s, sel) => s.page.waitForFunction((q) => {
  const im = document.querySelector(q);
  return im && im.src.startsWith('blob:') && im.complete && im.naturalWidth > 0 && !im.closest('.to-fig').classList.contains('ld');
}, sel, { timeout: 10000 });

for (const [w, h] of [[390, 844], [1280, 800]]) {
  test(`a classmate signs in, matches the NIM, practises with pictures and signs out (${w}x${h})`, async () => {
    const s = await open({ w, h });
    // home: counts from the manifest, the new marker and the credit, nothing from Google yet
    const cards = await s.ev(() => [...document.querySelectorAll('.to-blk.on')].map((b) => ({ id: b.dataset.b, m: b.querySelector('.to-bm').textContent, nb: !!b.querySelector('.to-nb'), by: b.querySelector('.to-bby')?.textContent || '' })));
    assert.deepEqual(cards.map((c) => c.id), ['b2', 'b3', 'b4']);
    assert.match(cards[0].m, /^6 soal · 3 topik/);
    assert.match(cards[2].m, /^3 soal · 2 topik/);
    assert.deepEqual([cards[1].nb, cards[1].by], [true, 'Disusun Batu Alphangers']);
    assert.match(await s.ev(() => document.getElementById('toAcct').textContent), /Khusus anak Alpha/);
    assert.equal(await s.ev(() => document.querySelector('.to-blk.off .to-bs').textContent), 'Soalnya belum masuk');
    // four bloks; a credit line shows only once it has a name, and an empty note not at all
    assert.deepEqual(await s.ev(() => [...document.querySelectorAll('.to-blk')].map((b) => b.dataset.b)), ['b1', 'b2', 'b3', 'b4']);
    assert.deepEqual(await s.ev(() => [...document.querySelectorAll('.to-bby')].filter((e) => e.offsetParent).map((e) => e.closest('.to-blk').dataset.b)), ['b3']);
    assert.equal(await s.ev(() => !!document.querySelector('.to-note').offsetParent), false);
    await shot(s, 'home');

    // a bank asks for sign-in; Back goes home; the second visit still asks
    await s.page.click('.to-blk.on[data-b="b3"]');
    await gate(s, 'masuk');
    assert.ok(await focusedHeading(s), 'focus on the heading');
    assert.ok(await fits(s), 'sign-in fits');
    await words(s, 'masuk');
    await axe(s, 'masuk');
    await shot(s, 'masuk');
    await s.page.goBack();
    await s.page.waitForSelector('.to-blk.on[data-b="b3"]');
    await s.page.click('.to-blk.on[data-b="b3"]');
    await gate(s, 'masuk');

    // Google (fake), then the NIM: unknown, taken, then Dina's, with a preview and a "no"
    await signIn(s, 'nim');
    await axe(s, 'nim');
    await shot(s, 'nim');
    await claim(s, '04011000000000');
    await s.page.waitForFunction(() => /nggak ada di daftar/.test(document.getElementById('toNimE').textContent));
    assert.equal(await s.ev(() => document.getElementById('toNim').getAttribute('aria-invalid')), 'true');
    await claim(s, '04011999999002');
    await s.page.waitForFunction(() => /sudah dipakai akun Google lain/.test(document.getElementById('toNimE').textContent));
    await claim(s, '12ab');
    await s.page.waitForFunction(() => /angka aja/.test(document.getElementById('toNimE').textContent));
    await words(s, 'nim errors');
    await shot(s, 'nim-error');
    await claim(s, '04011999999001');
    await s.page.waitForSelector('.to-pv-q');
    assert.equal(await s.ev(() => document.querySelector('.to-pv-q b').textContent), 'Dina Ayu Pratiwi');
    assert.match(await s.ev(() => document.getElementById('toPassNim').textContent), /04011999999001/);
    await axe(s, 'preview');
    await shot(s, 'nim-preview');
    await s.page.click('[data-act="nimx"]');
    await s.page.waitForSelector('#toNim');
    assert.equal(await s.ev(() => document.getElementById('toNim').value), '04011999999001');
    await s.page.click('.to-nimf [type="submit"]');
    await s.page.waitForSelector('[data-act="nimok"]');
    await s.page.click('[data-act="nimok"]');

    // setup of Blok 3: credit, references (https only), no filters that would match nothing
    await s.page.waitForSelector('.to-start', { timeout: 10000 });
    assert.equal(await s.ev(() => history.state.tv), 'setup');
    assert.equal(await s.ev(() => document.querySelector('.to-by').textContent), 'Disusun Batu Alphangers');
    const secs = await s.ev(() => [...document.querySelectorAll('.to-sec-h h3')].map((x) => x.textContent));
    assert.ok(!secs.includes('Jenis soal') && !secs.includes('Topik'), 'one type and one topic: no filter for them');
    await s.page.click('.to-refs summary');
    const refs = await s.ev(() => [...document.querySelectorAll('.to-refl li')].map((li) => { const a = li.querySelector('a'); return a ? [a.href, a.target, a.rel] : [null]; }));
    assert.deepEqual(refs, [['https://example.org/alberts', '_blank', 'noopener noreferrer'], [null], [null]]);
    assert.ok(await fits(s), 'setup fits');
    await axe(s, 'setup');
    await shot(s, 'setup');

    // practice in a fixed order so the first question is the one with pictures
    await s.page.click('[data-act="sq"]');
    await s.page.click('[data-act="so"]');
    await s.page.click('.to-start');
    await s.page.waitForSelector('#toQ .to-fig img');
    await picOk(s, '#toQ .to-fig img');
    assert.deepEqual(await s.ev(() => { const im = document.querySelector('#toQ .to-fig img'); return [im.alt, im.naturalWidth, im.getAttribute('width'), im.getAttribute('height')]; }), ['Gambar soal', 640, '640', '440']);
    const wm = await s.ev(() => { const el = document.getElementById('toWm'); return { hidden: el.hidden, bg: getComputedStyle(el).backgroundImage, pe: getComputedStyle(el).pointerEvents, aria: el.getAttribute('aria-hidden') }; });
    assert.equal(wm.hidden, false);
    assert.deepEqual([wm.pe, wm.aria], ['none', 'true']);
    assert.ok(decodeURIComponent(wm.bg).includes('Dina Ayu Pratiwi ·· 9001'), 'watermark carries the name and the last four NIM digits');
    assert.ok(await s.ev(() => getComputedStyle(document.querySelector('#toQ .to-pwm')).backgroundImage.startsWith('url(')), 'pictures carry the watermark too');
    assert.equal(await s.ev(() => getComputedStyle(document.getElementById('toQt')).whiteSpace), 'pre-line');
    await axe(s, 'question with a picture');
    await shot(s, 'run-picture');

    // the picture full screen; Back closes it and keeps the question
    await s.page.click('#toQ .to-fz');
    await s.page.waitForSelector('.to-zoom.on');
    await axe(s, 'picture full screen');
    await shot(s, 'zoom');
    await s.page.goBack();
    await s.page.waitForFunction(() => !document.querySelector('.to-zoom') && document.querySelector('#toQ .to-fig img'));
    assert.equal(await s.ev(() => history.state.tv), 'run');

    // right answer with its explanation picture, then a wrong one with a note and two paragraphs
    await s.page.click('.to-o[data-o="1"]');
    await s.page.click('[data-act="check"]');
    await s.page.waitForSelector('.to-fb.ok');
    await picOk(s, '.to-fb .to-fig img');
    assert.deepEqual(await s.ev(() => { const im = document.querySelector('.to-fb .to-fig img'); return [im.alt, im.naturalWidth]; }), ['Gambar pembahasan', 560]);
    await shot(s, 'run-explanation');
    await s.page.click('#toFoot [data-act="next"]');
    await s.page.waitForFunction(() => /\n\n/.test(document.getElementById('toQt').textContent));
    await s.page.click('.to-o[data-o="0"]');
    await s.page.click('[data-act="check"]');
    await s.page.waitForSelector('.to-fb.no .to-nt');
    await s.page.click('#toFoot [data-act="next"]');
    await s.page.click('#toFoot .skip');
    await s.page.click('.to-o[data-o="1"]');
    await s.page.click('[data-act="check"]');
    await s.page.click('#toFoot [data-act="finish"]');
    await s.page.click('.to-dlg [data-dok]');
    await s.page.waitForSelector('#toScore');
    assert.equal(await s.ev(() => document.getElementById('toWm').hidden), true, 'no watermark on the result');

    // review: pictures and the watermark again
    await s.page.click('[data-act="review"]');
    await s.page.waitForSelector('.to-review');
    await s.page.click('[data-act="rf"][data-v="all"]');
    await picOk(s, '.to-rc .to-qt + .to-figs img');
    await picOk(s, '.to-rc .to-fb .to-fig img');
    assert.equal(await s.ev(() => document.getElementById('toWm').hidden), false);
    await words(s, 'review');
    await shot(s, 'review');

    // home again: signed in as Dina; signing out forgets the keys and keeps the scores
    await s.page.goBack(); await s.page.waitForSelector('#toScore');
    await s.page.goBack(); await s.page.waitForSelector('.to-start');
    await s.page.goBack(); await s.page.waitForSelector('#toAcct [data-act="gout"]');
    assert.match(await s.ev(() => document.getElementById('toAcct').textContent), /Masuk sebagai Dina Ayu Pratiwi/);
    assert.ok(await s.ev(() => !!localStorage.getItem('alpha.cbt.v1')));
    await s.page.click('#toAcct [data-act="gout"]');
    await s.page.waitForFunction(() => /Khusus anak Alpha/.test(document.getElementById('toAcct').textContent));
    assert.equal(await s.ev(() => localStorage.getItem('alpha.cbt.v1')), null, 'keys gone');
    assert.ok(await s.ev(() => JSON.parse(localStorage.getItem('alpha.to.v1.hist.b3')).length === 1), 'the score stays');
    await s.page.click('.to-blk.on[data-b="b3"]');
    await gate(s, 'masuk');
    await done(s);
  });
}

test('an account that may not take the try out: neutral words, a way to switch accounts', async () => {
  const s = await open({ cbt: 'closed', w: 1280, h: 800 });
  await s.page.click('.to-blk.on[data-b="b2"]');
  await gate(s, 'masuk');
  await signIn(s, 'tutup');
  assert.match(await s.ev(() => document.querySelector('.to-gate').innerText), /hubungi pengurus kelas/);
  await words(s, 'tutup');
  await axe(s, 'tutup');
  await shot(s, 'tutup');
  await s.page.click('[data-act="gswitch"]');
  await gate(s, 'masuk');
  assert.equal(await s.ev(() => localStorage.getItem('alpha.cbt.v1')), null);
  await done(s);
});

test('the server has no key yet; Google unreachable; too many NIM checks', async () => {
  let s = await open({ cbt: 'setup' });
  await s.page.click('.to-blk.on[data-b="b3"]');
  await gate(s, 'masuk');
  await signIn(s, 'siap');
  await words(s, 'siap');
  await axe(s, 'siap');
  await shot(s, 'siap');
  await done(s);

  s = await open({ cbt: 'offline' });
  await s.page.click('.to-blk.on[data-b="b3"]');
  await gate(s, 'masuk');
  await s.page.click('[data-act="gin"]');
  await s.page.waitForFunction(() => /Nggak bisa nyambung ke Google/.test(document.getElementById('toGErr').textContent));
  assert.equal(await s.ev(() => document.querySelector('[data-act="gin"]').disabled), false, 'the button can be tapped again');
  await words(s, 'offline');
  await shot(s, 'masuk-offline');
  await done(s);

  s = await open({ cbt: 'slow' });
  await s.page.click('.to-blk.on[data-b="b3"]');
  await gate(s, 'masuk');
  await signIn(s, 'nim');
  await claim(s, '04011999999001');
  await s.page.waitForFunction(() => /Kebanyakan percobaan/.test(document.getElementById('toNimE').textContent));
  await done(s);
});

test('a link opened inside Instagram says how to get to a real browser', async () => {
  const s = await open({ ua: INSTAGRAM });
  await s.page.click('.to-blk.on[data-b="b3"]');
  await gate(s, 'inapp');
  assert.ok((await s.ev(() => document.getElementById('toUrl').value)).includes('#tryout'));
  assert.ok(await fits(s));
  await words(s, 'inapp');
  await axe(s, 'inapp');
  await shot(s, 'inapp');
  await s.page.click('[data-act="gapp"]');
  await gate(s, 'masuk');
  await s.page.goBack();
  await s.page.waitForSelector('.to-blk.on[data-b="b3"]');
  await done(s);
});

test('signed out with an unfinished session: no resume card and no questions', async () => {
  const s = await open({ cbt: 'ok' });
  await s.ev(() => localStorage.setItem('alpha.to.v1.sess.b3', JSON.stringify({ v: 1, id: 'x', blok: 'b3', mode: 'latihan', ids: ['g01', 'g02'], perm: {}, ans: {}, chk: {}, flag: {}, cur: 1, limit: 0, used: 30, t0: Date.now(), label: '', w5: 0, w1: 0 })));
  await s.page.reload();
  await s.page.waitForSelector('.to-blk.on[data-b="b3"]');
  assert.equal(await s.ev(() => !!document.querySelector('.to-resume')), false);
  await s.page.click('.to-blk.on[data-b="b3"]');
  await gate(s, 'masuk');
  assert.doesNotMatch(await s.ev(() => document.getElementById('panel').innerText), /hemofilia|Perhatikan gambar/);
  // once signed in (already matched in this scenario) the session is there to resume
  await s.page.click('[data-act="gin"]');
  await s.page.waitForSelector('.to-start', { timeout: 10000 });
  await s.page.goBack();
  await s.page.waitForSelector('.to-resume');
  await done(s);
});

for (const [w, h] of [[390, 844], [1280, 800]]) {
  test(`Try Out OSPE: its own channel and bloks, the same sign-in, practice without explanations, a timed run (${w}x${h})`, async () => {
    const s = await open({ cbt: 'ok', w, h, ch: 'tryout-ospe', ready: '.to-blk.on[data-b="o3"]' });
    // the channel: right after Try Out CBT on the main page, a try out row with its own icon
    const rows = await s.ev(() => [...document.querySelectorAll('#rows .row-b')].map((b) => [b.dataset.id, b.querySelector('.row-a span').textContent, !!b.querySelector('.row-nb'), b.querySelector('.row-ic').innerHTML]));
    const at = rows.findIndex((r) => r[0] === 'tryout-ospe');
    assert.equal(rows[at - 1][0], 'tryout');
    assert.deepEqual(rows[at].slice(0, 3), ['tryout-ospe', 'Mulai', true]);
    assert.notEqual(rows[at][3], rows.find((r) => r[0] === 'kating')[3], 'not the fallback folder icon');
    assert.equal(await s.ev(() => document.title), 'Try Out OSPE · ALPHANGERS');
    assert.equal(await s.ev(() => document.querySelector('.p-ttl').textContent.replace(/\s+/g, ' ').trim()), 'Try Out OSPE');

    // home: newest first. Blok 4 has five banks, all numbered 04 and told apart by their title,
    // the two new ones marked Baru; Blok 3 has the OSPE credit; Blok 1 and 2 have no bank yet
    assert.deepEqual(await s.ev(() => [...document.querySelectorAll('.to-blk')].map((b) => b.dataset.b)), ['o4r1', 'o4r2', 'o4t2', 'o4h', 'o4', 'o3', 'o2', 'o1']);
    const heads = await s.ev(() => [...document.querySelectorAll('.to-blk')].map((b) => [b.dataset.b, b.querySelector('.to-bn').textContent, b.querySelector('[data-k$=".name"]').textContent, !!b.querySelector('.to-nb')]));
    assert.deepEqual(heads, [['o4r1', '04', 'Blok 4', true], ['o4r2', '04', 'Blok 4', true], ['o4t2', '04', 'Blok 4', false], ['o4h', '04', 'Blok 4', false], ['o4', '04', 'Blok 4', false], ['o3', '03', 'Blok 3', false], ['o2', '02', 'Blok 2', false], ['o1', '01', 'Blok 1', false]]);
    assert.deepEqual(await s.ev(() => ['o4r1', 'o4r2', 'o4t2', 'o4h', 'o4'].map((b) => document.querySelector(`.to-blk.on[data-b="${b}"] .to-bs`).textContent)), ['Rekap anatomi bagian 1', 'Rekap anatomi bagian 2', 'Anatomi tahap 2', 'Histologi', 'Anatomi tahap 1']);
    assert.equal(await s.ev(() => document.querySelector('.to-blk.on[data-b="o4r1"] .to-nb').textContent), 'Baru');
    assert.deepEqual(await s.ev(() => [...document.querySelectorAll('.to-blk.off')].map((b) => [b.dataset.b, b.dataset.n])), [['o2', '2'], ['o1', '1']]);
    const card = await s.ev(() => { const b = document.querySelector('.to-blk.on[data-b="o3"]'); return [b.querySelector('.to-bm').textContent, b.querySelector('.to-bby').textContent]; });
    assert.equal(card[1], 'Disusun Praktikum Alphangers');
    assert.match(card[0], /^3 soal · 2 topik/);
    assert.equal(await s.ev(() => document.querySelector('.to-note').dataset.k), 'to.ospe.note');
    assert.equal(await s.ev(() => document.querySelector('.p-next strong').textContent), 'Integrated Teaching →');
    assert.ok(await fits(s), 'home fits');
    await axe(s, 'ospe home');
    await shot(s, 'ospe-home');

    // the same sign-in as the CBT one, with this try out's name on the access card
    await s.page.click('.to-blk.on[data-b="o3"]');
    await gate(s, 'masuk');
    assert.match(await s.ev(() => document.querySelector('.to-pass-t').textContent), /Try Out OSPE/);
    assert.match(await s.ev(() => location.hash), /^#tryout-ospe$/);
    await s.page.click('[data-act="gin"]');
    await s.page.waitForSelector('.to-start', { timeout: 10000 });
    assert.equal(await s.ev(() => history.state.ch), 'tryout-ospe');
    assert.equal(await s.ev(() => document.querySelector('.p-crumb').textContent), 'Try Out OSPE · Blok 3', 'a name no other bank has shows alone');
    assert.equal(await s.ev(() => document.querySelector('[data-act="mode"][data-v="ujian"] b').textContent), 'Simulasi OSPE');
    assert.equal(await s.ev(() => document.querySelector('.to-by').textContent), 'Disusun Praktikum Alphangers');
    const secs = await s.ev(() => [...document.querySelectorAll('.to-sec-h h3')].map((x) => x.textContent));
    assert.ok(secs.includes('Topik'), 'two topics: a topic filter');
    await axe(s, 'ospe setup');

    // practice in bank order: a picture, then a question with the key only, then one with an explanation
    await s.page.click('[data-act="sq"]');
    await s.page.click('[data-act="so"]');
    await s.page.click('.to-start');
    await picOk(s, '#toQ .to-fig img');
    await s.page.click('.to-o[data-o="1"]');
    await s.page.click('[data-act="check"]');
    await s.page.waitForSelector('.to-fb.ok');
    assert.equal(await s.ev(() => !!document.querySelector('.to-fb .to-ex')), false, 'no empty explanation');
    assert.doesNotMatch(await s.ev(() => document.querySelector('.to-fb').textContent + document.getElementById('toLive').textContent), /undefined/);
    await s.page.click('#toFoot [data-act="next"]');
    await s.page.click('.to-o[data-o="0"]');
    await s.page.click('[data-act="check"]');
    await s.page.waitForSelector('.to-fb.no');
    assert.match(await s.ev(() => document.querySelector('.to-fb .to-vd').textContent), /Jawaban: B\. Interfase/);
    assert.equal(await s.ev(() => !!document.querySelector('.to-fb .to-ex')), false);
    await s.page.click('#toFoot [data-act="next"]');
    await s.page.click('.to-o[data-o="2"]');
    await s.page.click('[data-act="check"]');
    await s.page.waitForSelector('.to-fb.ok .to-ex');
    await axe(s, 'ospe feedback');
    await shot(s, 'ospe-run');
    await s.page.click('#toFoot [data-act="finish"]');
    await s.page.click('.to-dlg [data-dok]');
    await s.page.waitForSelector('#toScore');
    assert.equal(await s.ev(() => document.querySelector('.to-result .lbl').textContent), 'Latihan · Blok 3');

    // a timed run is "Simulasi OSPE" in the history
    await s.page.click('[data-act="again"]');
    await s.page.waitForSelector('.to-start');
    await s.page.click('[data-act="mode"][data-v="ujian"]');
    await s.page.click('.to-start');
    await s.page.waitForSelector('#toQ .to-o');
    await s.page.click('#toFoot [data-act="next"]');
    await s.page.click('#toFoot [data-act="next"]');
    await s.page.click('#toFoot [data-act="finish"]');
    await s.page.click('.to-dlg [data-dok]');
    await s.page.waitForSelector('#toScore');
    assert.equal(await s.ev(() => document.querySelector('.to-result .lbl').textContent), 'Simulasi OSPE · Blok 3');
    await s.page.click('[data-act="again"]');
    await s.page.waitForSelector('.to-hl');
    assert.deepEqual(await s.ev(() => [...document.querySelectorAll('.to-hr-m b')].map((b) => b.textContent.split(' · ')[0])), ['Simulasi OSPE', 'Latihan']);

    // scores under the OSPE bank, preferences of their own; the CBT try out is as it was
    assert.equal(await s.ev(() => JSON.parse(localStorage.getItem('alpha.to.v1.hist.o3')).length), 2);
    assert.equal(await s.ev(() => JSON.parse(localStorage.getItem('alpha.to.v1.pref.ospe')).mode), 'ujian');
    assert.equal(await s.ev(() => localStorage.getItem('alpha.to.v1.pref')), null, 'the CBT preferences are untouched');
    await s.page.goBack(); await s.page.waitForSelector('.to-blk.on[data-b="o3"]');
    await s.page.click('.p-bar .back');
    await s.page.waitForFunction(() => !document.getElementById('panel').classList.contains('on'));
    await s.page.click('#rows .row-b[data-id="tryout"]');
    await s.page.waitForSelector('.to-blk.on[data-b="b3"]');
    assert.deepEqual(await s.ev(() => [...document.querySelectorAll('.to-blk')].map((b) => b.dataset.b)), ['b1', 'b2', 'b3', 'b4']);
    assert.match(await s.ev(() => document.getElementById('toAcct').textContent), /Masuk sebagai Dina Ayu Pratiwi/, 'one sign-in for both');
    assert.equal(await s.ev(() => document.querySelector('[data-act="blok"][data-b="b3"] .to-bq').textContent), 'Belum pernah dikerjakan');
    await s.page.click('.to-blk.on[data-b="b3"]');
    await s.page.waitForSelector('.to-start', { timeout: 10000 });
    assert.equal(await s.ev(() => document.querySelector('[data-act="mode"][data-v="ujian"] b').textContent), 'Simulasi CBT');
    assert.match(await s.ev(() => document.querySelector('.p-crumb').textContent), /^Try Out · Blok 3/);
    await done(s);
  });
}

for (const [w, h] of [[390, 844], [1280, 800]]) {
  test(`Try Out OSPE, five banks in Blok 4: each named with its title wherever the page names it (${w}x${h})`, async () => {
    const s = await open({ cbt: 'ok', w, h, ch: 'tryout-ospe', ready: '.to-blk.on[data-b="o4t2"]' });
    const crumb = () => s.ev(() => document.querySelector('.p-crumb').textContent);
    assert.ok(await fits(s), 'eight cards fit');
    await s.page.click('.to-blk.on[data-b="o4t2"]');
    await gate(s, 'masuk');
    assert.equal(await crumb(), 'Try Out OSPE · Blok 4 · Anatomi tahap 2');
    await s.page.click('[data-act="gin"]');
    await s.page.waitForSelector('.to-start', { timeout: 10000 });
    assert.equal(await crumb(), 'Try Out OSPE · Blok 4 · Anatomi tahap 2');
    assert.deepEqual(await s.ev(() => [...document.querySelectorAll('.p-crumb [data-k]')].map((e) => e.dataset.k)), ['to.ospe.crumb', 'to.o4t2.name', 'to.o4t2.title']);
    assert.equal(await s.ev(() => document.querySelector('.to-h').textContent), 'Anatomi tahap 2');
    assert.equal(await s.ev(() => document.querySelector('[data-act="reset"]').textContent), 'Hapus semua data try out Blok 4 · Anatomi tahap 2');
    assert.ok(await fits(s), 'setup fits');
    await axe(s, 'setup of a Blok 4 bank');
    await shot(s, 'ospe-b4-setup');

    // the reset dialog names the bank the same way; cancel changes nothing
    await s.page.click('[data-act="reset"]');
    await s.page.waitForSelector('.to-dlg.on');
    assert.match(await s.ev(() => document.getElementById('toDlgD').textContent), /untuk Blok 4 · Anatomi tahap 2 dihapus/);
    await s.page.click('.to-dlg .to-btn[data-dx]');
    await s.page.waitForFunction(() => !document.querySelector('.to-dlg'));

    // practice in bank order; an unfinished session is named on its card
    await s.page.click('[data-act="sq"]');
    await s.page.click('[data-act="so"]');
    await s.page.click('.to-start');
    await s.page.waitForSelector('#toQ .to-o');
    await s.page.click('.to-o[data-o="0"]');
    await s.page.click('[data-act="check"]');
    await s.page.waitForSelector('.to-fb.ok');
    await s.page.click('#toBack');
    await s.page.waitForSelector('.to-resume');
    assert.equal(await s.ev(() => document.querySelector('.to-resume .lbl').textContent), 'Sesi belum selesai · Blok 4 · Anatomi tahap 2');
    await s.page.click('[data-act="resume"]');
    await s.page.waitForSelector('.to-fb.ok');
    await s.page.click('#toFoot [data-act="next"]');
    await s.page.click('.to-o[data-o="1"]');
    await s.page.click('[data-act="check"]');
    await s.page.waitForSelector('.to-fb.ok');
    await s.page.click('#toFoot [data-act="next"]');
    await s.page.waitForSelector('#toSa');
    await s.page.click('#toSa');
    await s.page.keyboard.type('radius');
    await s.page.click('#toFoot [data-act="check"]');
    await s.page.waitForSelector('.to-fb.ok');
    await s.page.click('#toFoot [data-act="finish"]');
    await s.page.click('.to-dlg [data-dok]');
    await s.page.waitForSelector('#toScore');
    assert.equal(await s.ev(() => document.querySelector('.to-result .lbl').textContent), 'Latihan · Blok 4 · Anatomi tahap 2');
    assert.equal(await crumb(), 'Hasil · Blok 4 · Anatomi tahap 2');
    assert.equal(await s.ev(() => document.getElementById('toScore').textContent), '100,0');
    assert.ok(await fits(s), 'result fits');
    await shot(s, 'ospe-b4-result');
    await s.page.click('[data-act="review"]');
    await s.page.waitForSelector('.to-review');
    assert.equal(await crumb(), 'Pembahasan · Blok 4 · Anatomi tahap 2');

    // the other new bank: its own title, its own scores
    await s.page.goBack(); await s.page.waitForSelector('#toScore');
    await s.page.goBack(); await s.page.waitForSelector('.to-start');
    await s.page.goBack(); await s.page.waitForSelector('.to-blk.on[data-b="o4h"]');
    await s.page.click('.to-blk.on[data-b="o4h"]');
    await s.page.waitForSelector('.to-start', { timeout: 10000 });
    assert.equal(await crumb(), 'Try Out OSPE · Blok 4 · Histologi');
    assert.equal(await s.ev(() => localStorage.getItem('alpha.to.v1.hist.o4h')), null);
    assert.equal(await s.ev(() => JSON.parse(localStorage.getItem('alpha.to.v1.hist.o4t2')).length), 1);
    await done(s);
  });
}

for (const [w, h] of [[390, 844], [1280, 800]]) {
  test(`Try Out OSPE, a table row as a question: seven options, picked by number on a keyboard (${w}x${h})`, async () => {
    const s = await open({ cbt: 'ok', w, h, ch: 'tryout-ospe', ready: '.to-blk.on[data-b="o4r1"]' });
    await s.page.click('.to-blk.on[data-b="o4r1"]');
    await gate(s, 'masuk');
    await s.page.click('[data-act="gin"]');
    await s.page.waitForSelector('.to-start', { timeout: 10000 });
    assert.equal(await s.ev(() => document.querySelector('.p-crumb').textContent), 'Try Out OSPE · Blok 4 · Rekap anatomi bagian 1');
    await s.page.click('[data-act="sq"]');
    await s.page.click('[data-act="so"]');
    await s.page.click('.to-start');
    await s.page.waitForSelector('#toQ .to-o');
    const picked = () => s.ev(() => [...document.querySelectorAll('#toQ .to-o.pick')].map((b) => b.dataset.o));
    assert.deepEqual(await s.ev(() => [...document.querySelectorAll('#toQ .to-o .to-k')].map((k) => k.textContent)), ['A', 'B', 'C', 'D', 'E', 'F', 'G']);
    assert.ok(await fits(s), 'seven options fit');
    await axe(s, 'a question with seven options');
    await shot(s, 'ospe-seven-options');
    if (w >= 900) {
      // past five options a number picks and a letter does not: F flags the question, J and K move
      assert.match(await s.ev(() => document.getElementById('toKeys').textContent), /^1-7 pilih · Enter cek/);
      await s.page.keyboard.press('c');
      assert.deepEqual(await picked(), []);
      await s.page.keyboard.press('7');
      assert.deepEqual(await picked(), ['6']);
      await s.page.keyboard.press('3');
      assert.deepEqual(await picked(), ['2']);
      await s.page.keyboard.press('Enter');
    } else {
      await s.page.click('.to-o[data-o="6"]');
      await s.page.click('.to-o[data-o="2"]');
      assert.deepEqual(await picked(), ['2']);
      await s.page.click('[data-act="check"]');
    }
    await s.page.waitForSelector('.to-fb.ok');
    assert.equal(await s.ev(() => document.querySelector('#toQ .to-o.ok .to-k').textContent), 'C');

    // the next question has four options: letters pick again
    await s.page.click('#toFoot [data-act="next"]');
    await s.page.waitForFunction(() => document.querySelectorAll('#toQ .to-o').length === 4);
    if (w >= 900) {
      assert.match(await s.ev(() => document.getElementById('toKeys').textContent), /^A-D pilih · Enter cek/);
      await s.page.keyboard.press('b');
      assert.deepEqual(await picked(), ['1']);
      await s.page.keyboard.press('Enter');
    } else {
      await s.page.click('.to-o[data-o="1"]');
      await s.page.click('[data-act="check"]');
    }
    await s.page.waitForSelector('.to-fb.ok');
    await s.page.click('#toFoot [data-act="finish"]');
    await s.page.click('.to-dlg [data-dok]');
    await s.page.waitForSelector('#toScore');
    assert.equal(await s.ev(() => document.getElementById('toScore').textContent), '100,0');
    await s.page.click('[data-act="review"]');
    await s.page.waitForSelector('.to-review');
    assert.deepEqual(await s.ev(() => [...document.querySelectorAll('.to-review .to-opts')[0].querySelectorAll('.to-k')].map((k) => k.textContent)), ['A', 'B', 'C', 'D', 'E', 'F', 'G']);
    assert.ok(await fits(s), 'review fits');
    await done(s);
  });
}

for (const [w, h] of [[390, 844], [1280, 800]]) {
  test(`Try Out OSPE, answered by typing: keys matched as written, counting an answer right, Simulasi and the review (${w}x${h})`, async () => {
    const s = await open({ cbt: 'ok', w, h, ch: 'tryout-ospe', ready: '.to-blk.on[data-b="o4"]' });
    assert.match(await s.ev(() => document.querySelector('.to-blk.on[data-b="o4"] .to-bm').textContent), /^4 soal · 3 topik/);
    await s.page.click('.to-blk.on[data-b="o4"]');
    await gate(s, 'masuk');
    await s.page.click('[data-act="gin"]');
    await s.page.waitForSelector('.to-start', { timeout: 10000 });
    const stat = (id) => s.ev((k) => JSON.parse(localStorage.getItem('alpha.to.v1.stat.o4') || '{}')[k], id);
    const verdict = () => s.ev(() => document.querySelector('.to-fb .to-vd').textContent);
    const grid = () => s.ev(() => [...document.querySelectorAll('#toGrid .to-gi')].map((b) => ['ok', 'no'].find((c) => b.classList.contains(c)) || ''));

    // the typed questions are a kind of their own in the setup
    assert.deepEqual(await s.ev(() => [...document.querySelectorAll('[data-act="ty"]')].map((b) => b.textContent.replace(/\s+/g, ' ').trim())), ['Semua', 'Pilihan ganda 1', 'Isian 3']);
    await s.page.click('[data-act="sq"]');
    await s.page.click('[data-act="so"]');
    await s.page.click('[data-act="ty"][data-v="sa"]');
    assert.match(await s.ev(() => document.querySelector('.to-start').textContent), /^Mulai latihan · 3 soal/);
    await s.page.click('.to-start');
    await s.page.waitForSelector('#toSa');

    // a box to type in instead of options; nothing to check until something is typed
    assert.deepEqual(await s.ev(() => [...document.querySelectorAll('#toQ .to-qm .to-tag')].map((t) => t.textContent)), ['Tulang & sendi', 'Isian']);
    assert.equal(await s.ev(() => document.querySelectorAll('#toQ .to-o').length), 0);
    assert.equal(await s.ev(() => document.querySelector('label[for="toSa"]').textContent), 'Jawabanmu');
    assert.equal(await s.ev(() => document.querySelector('#toFoot [data-act="check"]').disabled), true);
    if (w >= 900) assert.match(await s.ev(() => document.getElementById('toKeys').textContent), /^ketik jawaban · Enter cek/);
    await s.page.click('#toSa');
    await s.page.keyboard.type('incus & malleus');
    assert.equal(await s.ev(() => document.querySelector('#toFoot [data-act="check"]').disabled), false);
    // an answer typed and not yet checked is still there after leaving the run and coming back
    await s.page.click('#toBack');
    await s.page.waitForSelector('.to-resume');
    assert.match(await s.ev(() => document.querySelector('.to-rs-m').textContent), /^1 dijawab/);
    await s.page.click('[data-act="resume"]');
    await s.page.waitForSelector('#toSa');
    assert.equal(await s.page.inputValue('#toSa'), 'incus & malleus');
    assert.ok(await fits(s), 'typed question fits');
    await axe(s, 'typed question');

    // Enter checks; the two bones in the other order, with & for dan, match the key
    await s.page.focus('#toSa');
    await s.page.keyboard.press('End');
    await s.page.keyboard.press('Enter');
    await s.page.waitForSelector('.to-fb.ok');
    assert.equal(await verdict(), 'Benar. Jawaban: Malleus dan incus');
    assert.equal(await s.ev(() => document.querySelector('.to-sa').className), 'to-sa ok');
    assert.equal(await s.ev(() => document.getElementById('toSa').readOnly), true);
    assert.equal(await s.ev(() => !!document.querySelector('.to-sa-own')), false, 'nothing to count by hand when it matches');
    assert.equal(await s.page.inputValue('#toSa'), 'incus & malleus', 'Enter did not add a line');
    assert.match(await s.ev(() => document.getElementById('toLive').textContent), /^Benar\. Jawaban: Malleus dan incus\./);
    await shot(s, 'typed-ok');
    // the checked box, drawn again read-only, still takes Escape back to the question
    await s.page.click('#toSa');
    await s.page.keyboard.press('Escape');
    assert.equal(await s.ev(() => document.activeElement && document.activeElement.id), 'toQt');
    assert.equal(await s.ev(() => document.getElementById('toCnt').textContent), '1/3', 'still in the run');

    // typing goes into the box: k, f and j are letters there, not shortcuts
    await s.page.click('#toFoot [data-act="next"]');
    await s.page.waitForFunction(() => /otot pengunyah/.test(document.getElementById('toQt').textContent));
    await s.page.click('#toSa');
    await s.page.keyboard.type('kfj');
    assert.equal(await s.ev(() => document.getElementById('toCnt').textContent), '2/3');
    assert.equal(await s.ev(() => document.querySelector('#toQ [data-act="flag"]').getAttribute('aria-pressed')), 'false');
    // Escape leaves the box, not the run; out of the box, F flags again
    await s.page.keyboard.press('Escape');
    assert.equal(await s.ev(() => document.activeElement && document.activeElement.id), 'toQt');
    assert.equal(await s.page.inputValue('#toSa'), 'kfj');
    await s.page.keyboard.press('f');
    assert.equal(await s.ev(() => document.querySelector('#toQ [data-act="flag"]').getAttribute('aria-pressed')), 'true');
    await s.page.keyboard.press('f');
    assert.equal(await s.ev(() => document.querySelector('#toQ [data-act="flag"]').getAttribute('aria-pressed')), 'false');
    await s.page.fill('#toSa', '');
    assert.equal(await s.ev(() => document.querySelector('#toFoot [data-act="check"]').disabled), true, 'an emptied box is no answer');
    // a chewing muscle the key does not name: not the key as written, so the student judges it
    await s.page.keyboard.type('m. pterygoideus lateralis');
    await s.page.keyboard.press('Enter');
    await s.page.waitForSelector('.to-fb.no');
    assert.equal(await verdict(), 'Belum cocok dengan kunci. Jawaban: Temporalis atau masseter');
    assert.match(await s.ev(() => document.querySelector('.to-sa-own').textContent), /^Maksud jawabanmu sama dengan kunci\? Hitung benar$/);
    assert.match(await s.ev(() => document.querySelector('.to-fb .to-nt').textContent), /pterygoideus medialis dan pterygoideus lateralis/);
    assert.deepEqual(await grid(), ['ok', 'no', '']);
    const t0 = (await stat('r03'))[3];
    assert.deepEqual(await stat('r03'), [1, 1, 0, t0]);
    await axe(s, 'typed answer that does not match');
    await shot(s, 'typed-no');
    await s.page.click('[data-act="self"]');
    await s.page.waitForSelector('.to-fb.ok');
    assert.equal(await verdict(), 'Dihitung benar. Jawaban: Temporalis atau masseter');
    assert.deepEqual(await s.ev(() => { const b = document.querySelector('[data-act="self"]'); return [b.textContent, b.hasAttribute('aria-pressed'), document.activeElement === b]; }), ['Batalkan', false, true]);
    assert.equal(await s.ev(() => document.querySelector('.to-sa').className), 'to-sa ok');
    assert.equal(await s.ev(() => document.getElementById('toLive').textContent), 'Dihitung benar.');
    assert.deepEqual(await grid(), ['ok', 'ok', '']);
    assert.deepEqual(await stat('r03'), [1, 0, 1, t0], 'the stats count it right');
    await axe(s, 'typed answer counted right');
    // and taken back, and counted again
    await s.page.click('[data-act="self"]');
    await s.page.waitForSelector('.to-fb.no');
    assert.deepEqual(await stat('r03'), [1, 1, 0, t0]);
    assert.deepEqual(await grid(), ['ok', 'no', '']);
    await s.page.click('[data-act="self"]');
    await s.page.waitForSelector('.to-fb.ok');

    // under a picture, the second spelling of the key; the box keeps the student's words
    await s.page.click('#toFoot [data-act="next"]');
    await picOk(s, '#toQ .to-fig img');
    await s.page.click('#toSa');
    await s.page.keyboard.type('Mitochondria');
    await s.page.click('#toFoot [data-act="check"]');
    await s.page.waitForSelector('.to-fb.ok');
    assert.equal(await verdict(), 'Benar. Jawaban yang diterima: Mitokondria / Mitochondria');
    assert.ok(await fits(s), 'picture and box fit');
    await s.page.click('#toFoot [data-act="finish"]');
    await s.page.click('.to-dlg [data-dok]');
    await s.page.waitForSelector('#toScore');
    assert.match(await s.ev(() => document.querySelector('.to-result .lbl').textContent), /^Latihan · Blok 4 · Anatomi tahap 1 · isian$/);
    assert.equal(await s.ev(() => document.getElementById('toScore').textContent), '100,0');

    // Simulasi: answers are only typed; Enter moves on, and on the last question it asks to finish
    await s.page.click('[data-act="again"]');
    await s.page.waitForSelector('.to-start');
    await s.page.click('[data-act="mode"][data-v="ujian"]');
    await s.page.click('.to-start');
    await s.page.waitForSelector('#toSa');
    await s.page.click('#toSa');
    await s.page.keyboard.type('malleus');
    await s.page.keyboard.press('Enter');
    await s.page.waitForFunction(() => document.getElementById('toCnt').textContent === '2/3');
    assert.equal(await s.ev(() => !!document.querySelector('.to-fb')), false, 'no feedback in Simulasi');
    await s.page.click('#toFoot [data-act="next"]');
    await s.page.waitForFunction(() => document.getElementById('toCnt').textContent === '3/3');
    await s.page.click('#toSa');
    await s.page.keyboard.type('mitokondria');
    await s.page.keyboard.press('Enter');
    await s.page.click('.to-dlg [data-dok]');
    await s.page.waitForSelector('#toScore');
    assert.equal(await s.ev(() => document.getElementById('toScore').textContent), '33,3');

    // the review shows what was typed; an answer the key did not match can be counted right there
    await s.page.click('[data-act="review"]');
    await s.page.waitForSelector('.to-review');
    await s.page.click('[data-act="rf"][data-v="all"]');
    const cards = () => s.ev(() => [...document.querySelectorAll('.to-rc')].map((li) => [li.className.replace('to-rc ', ''), li.querySelector('.to-sa-v')?.textContent || '', li.querySelector('[data-act="rself"]')?.textContent || '']));
    assert.deepEqual(await cards(), [['no', 'Jawabanmu: malleus', 'Hitung benar'], ['blank', '', ''], ['ok', 'Jawabanmu: mitokondria', '']]);
    assert.equal(await s.ev(() => document.querySelector('.to-rv-s').textContent), 'Nilai 33,3 · 1/3 benar');
    await axe(s, 'review of typed answers');
    const r02 = (await stat('r02'))[3];
    assert.deepEqual(await stat('r02'), [2, 1, 0, r02]);
    await s.page.click('[data-act="rself"][data-id="r02"]');
    await s.page.waitForFunction(() => document.querySelector('.to-rv-s').textContent === 'Nilai 66,7 · 2/3 benar');
    assert.deepEqual(await cards(), [['ok', 'Jawabanmu: malleus', 'Batalkan'], ['blank', '', ''], ['ok', 'Jawabanmu: mitokondria', '']]);
    assert.equal(await s.ev(() => document.activeElement.matches('[data-act="rself"][data-id="r02"]')), true, 'focus stays on the button');
    assert.deepEqual(await stat('r02'), [2, 0, 1, r02], 'the stats of this attempt count it right');
    // taken back under the Benar filter, the card leaves the list and focus goes to the heading
    await s.page.click('[data-act="rf"][data-v="ok"]');
    await s.page.click('[data-act="rself"][data-id="r02"]');
    await s.page.waitForFunction(() => document.querySelector('.to-rv-s').textContent === 'Nilai 33,3 · 1/3 benar');
    assert.deepEqual(await cards(), [['ok', 'Jawabanmu: mitokondria', '']]);
    assert.equal(await s.ev(() => document.activeElement.matches('.to-review .to-h')), true);
    assert.deepEqual(await stat('r02'), [2, 1, 0, r02]);
    await s.page.click('[data-act="rf"][data-v="all"]');
    await s.page.click('[data-act="rself"][data-id="r02"]');
    await s.page.waitForFunction(() => document.querySelector('.to-rv-s').textContent === 'Nilai 66,7 · 2/3 benar');
    const run = await s.ev(() => JSON.parse(localStorage.getItem('alpha.to.v1.hist.o4'))[0]);
    assert.deepEqual([run.mode, run.score, run.benar, run.salah, run.kosong, run.ans.r02], ['ujian', 66.7, 2, 0, 1, { v: 'malleus', s: 1 }]);
    assert.ok(await fits(s), 'review fits');
    await shot(s, 'typed-review');
    await s.page.goBack();
    await s.page.waitForSelector('#toScore');
    assert.equal(await s.ev(() => document.getElementById('toScore').textContent), '66,7', 'the result has the new score');
    await done(s);
  });
}

for (const [w, h] of [[390, 844], [1280, 800]]) {
  test(`Try Out OSPE, typed answers: old runs brought in line, the button under the box, a phone's Enter, hints (${w}x${h})`, async () => {
    const s = await open({ cbt: 'ok', w, h, ch: 'tryout-ospe', ready: '.to-blk.on[data-b="o4"]' });
    const phone = w < 900;
    // a Simulasi run stored before the change: "malleus incus" (no comma) was wrong then
    const T = Date.UTC(2026, 10, 30, 3, 0);
    await s.ev((t) => {
      localStorage.setItem('alpha.to.v1.hist.o4', JSON.stringify([{ id: 'old1', blok: 'o4', mode: 'ujian', at: t, n: 3, benar: 1, salah: 2, kosong: 0, score: 33.3, used: 95, limit: 180,
        byTp: { tulang: [0, 1], otot: [0, 1], jar: [1, 1] }, ids: ['r02', 'r03', 'r04'], perm: {}, flag: {}, chk: {}, label: 'isian', auto: false,
        ans: { r02: { v: 'malleus incus' }, r03: { v: 'pterygoideus' }, r04: { v: 'mitokondria' } } }]));
      localStorage.setItem('alpha.to.v1.stat.o4', JSON.stringify({ r02: [1, 1, 0, t], r03: [1, 1, 0, t], r04: [1, 0, 1, t] }));
    }, T);
    await s.page.click('.to-blk.on[data-b="o4"]');
    await gate(s, 'masuk');
    await s.page.click('[data-act="gin"]');
    await s.page.waitForSelector('.to-start', { timeout: 10000 });
    const old = await s.ev(() => JSON.parse(localStorage.getItem('alpha.to.v1.hist.o4'))[0]);
    assert.deepEqual([old.benar, old.salah, old.kosong, old.score, old.byTp, old.m, old.ans.r02], [2, 1, 0, 66.7, { tulang: [1, 1], otot: [0, 1], jar: [1, 1] }, 2, { v: 'malleus incus' }]);
    assert.deepEqual(await s.ev(() => JSON.parse(localStorage.getItem('alpha.to.v1.stat.o4'))), { r02: [1, 0, 1, T], r03: [1, 1, 0, T], r04: [1, 0, 1, T] });
    assert.equal(await s.ev(() => document.querySelector('.to-hr .to-hr-s').textContent), '66,7');
    const stat = (id) => s.ev((k) => JSON.parse(localStorage.getItem('alpha.to.v1.stat.o4') || '{}')[k], id);
    const verdict = () => s.ev(() => document.querySelector('.to-fb .to-vd').textContent);
    const hints = () => s.ev(() => [...document.querySelectorAll('#toFb .to-cmp li')].map((li) => li.textContent));
    const goBtn = () => s.ev(() => { const b = document.querySelector('#toQ [data-act="sago"]'); return b && [b.textContent, b.disabled, getComputedStyle(b).display !== 'none']; });
    const beforeEnter = () => s.ev(() => {
      const e = new InputEvent('beforeinput', { inputType: 'insertLineBreak', bubbles: true, cancelable: true });
      document.getElementById('toSa').dispatchEvent(e);
      return e.defaultPrevented;
    });

    // Latihan, typed questions in order
    await s.page.click('[data-act="sq"]');
    await s.page.click('[data-act="so"]');
    await s.page.click('[data-act="ty"][data-v="sa"]');
    await s.page.click('.to-start');
    await s.page.waitForSelector('#toSa');
    // under the box, what does not count, and on a touch screen a button that checks
    assert.equal(await s.ev(() => document.getElementById('toSaTip').textContent), 'Huruf besar dan tanda baca bebas. Jawabannya lebih dari satu? Pisahkan dengan koma.');
    assert.equal(await s.ev(() => document.getElementById('toSa').getAttribute('aria-describedby')), 'toSaTip');
    assert.deepEqual(await goBtn(), ['Cek', true, phone]);
    await s.page.click('#toSa');
    await s.page.keyboard.type('malleus incus');
    assert.deepEqual(await goBtn(), ['Cek', false, phone]);
    await axe(s, 'typed question with the button under the box');
    await shot(s, 'typed-bar');
    // the two bones without a comma match the key; the button, or a phone keyboard's Enter, checks
    if (phone) await s.page.click('#toQ [data-act="sago"]');
    else assert.equal(await beforeEnter(), true, 'the line break is not added');
    await s.page.waitForSelector('.to-fb.ok');
    assert.equal(await verdict(), 'Benar. Jawaban: Malleus dan incus');
    assert.equal(await s.page.inputValue('#toSa'), 'malleus incus');
    assert.equal(await s.ev(() => !!document.querySelector('#toQ .to-sa-bar')), false, 'nothing under a checked box');
    assert.equal(await s.ev(() => document.querySelectorAll('#toFb .to-cmp').length), 0);

    // Shift+Enter is a new line, the box grows with the answer, and a phone's Enter checks
    await s.page.click('#toFoot [data-act="next"]');
    await s.page.waitForFunction(() => /otot pengunyah/.test(document.getElementById('toQt').textContent));
    const box = () => s.ev(() => { const t = document.getElementById('toSa'); return [t.offsetHeight, t.scrollHeight <= t.clientHeight + 1]; });
    const [h0] = await box();
    await s.page.click('#toSa');
    for (const [i, m] of ['masseter', 'temporalis', 'pterygoideus medialis', 'pterygoideus lateralis'].entries()) {
      if (i) await s.page.keyboard.press('Shift+Enter');
      await s.page.keyboard.type(m);
    }
    assert.equal(await s.page.inputValue('#toSa'), 'masseter\ntemporalis\npterygoideus medialis\npterygoideus lateralis');
    assert.equal(await s.ev(() => !!document.querySelector('.to-fb')), false, 'Shift+Enter did not check');
    const [h1, whole] = await box();
    assert.ok(h1 > h0 && whole, `the box grew to show it all (${h0} -> ${h1})`);
    await s.page.fill('#toSa', 'masetter');
    assert.equal((await box())[0], h0, 'and shrinks again');
    assert.equal(await beforeEnter(), true);
    await s.page.waitForSelector('.to-fb.no');
    // not the key as written: the key, what the answer has in common with it, and the choice
    assert.equal(await verdict(), 'Belum cocok dengan kunci. Jawaban: Temporalis atau masseter');
    assert.deepEqual(await hints(), ['Beda tipis: masetter → masseter']);
    assert.match(await s.ev(() => document.getElementById('toLive').textContent), /^Belum cocok dengan kunci\. Jawaban: Temporalis atau masseter\. Beda tipis: masetter → masseter\./);
    assert.match(await s.ev(() => document.querySelector('.to-sa-own').textContent), /^Maksud jawabanmu sama dengan kunci\?/);
    await axe(s, 'typed answer with hints');
    assert.ok(await fits(s), 'hints fit');
    await shot(s, 'typed-hints');
    const t2 = (await stat('r03'))[3];
    await s.page.click('[data-act="self"]');
    await s.page.waitForSelector('.to-fb.ok');
    assert.deepEqual(await hints(), [], 'no hints once counted right');
    assert.deepEqual(await stat('r03'), [2, 1, 1, t2]);

    // under the picture, a slip of the keys: the closest of the two spellings
    await s.page.click('#toFoot [data-act="next"]');
    await picOk(s, '#toQ .to-fig img');
    await s.page.click('#toSa');
    await s.page.keyboard.type('mitokondira');
    await s.page.keyboard.press('Enter');
    await s.page.waitForSelector('.to-fb.no');
    assert.deepEqual(await hints(), ['Beda tipis: mitokondira → mitokondria']);
    await s.page.click('#toFoot [data-act="finish"]');
    await s.page.click('.to-dlg [data-dok]');
    await s.page.waitForSelector('#toScore');
    assert.equal(await s.ev(() => document.getElementById('toScore').textContent), '66,7');
    const run = await s.ev(() => JSON.parse(localStorage.getItem('alpha.to.v1.hist.o4'))[0]);
    assert.deepEqual([run.benar, run.salah, run.m], [2, 1, 2], 'a new run is scored with the new rules');
    // the review shows the hints too
    await s.page.click('[data-act="review"]');
    await s.page.waitForSelector('.to-review');
    assert.deepEqual(await s.ev(() => [...document.querySelectorAll('.to-rc.no .to-cmp li')].map((li) => li.textContent)), ['Beda tipis: mitokondira → mitokondria']);
    await axe(s, 'review with hints');

    // Simulasi: the button goes on, and on the last question it asks to finish
    await s.page.goBack(); await s.page.waitForSelector('#toScore');
    await s.page.click('[data-act="again"]');
    await s.page.waitForSelector('.to-start');
    await s.page.click('[data-act="mode"][data-v="ujian"]');
    await s.page.click('.to-start');
    await s.page.waitForSelector('#toSa');
    assert.deepEqual(await goBtn(), ['Lanjut', false, phone], 'nothing typed is no reason to stop');
    await s.page.click('#toSa');
    await s.page.keyboard.type('malleus');
    if (phone) await s.page.click('#toQ [data-act="sago"]');
    else assert.equal(await beforeEnter(), true);
    await s.page.waitForFunction(() => document.getElementById('toCnt').textContent === '2/3');
    await s.page.click('#toFoot [data-act="next"]');
    await s.page.waitForFunction(() => document.getElementById('toCnt').textContent === '3/3');
    assert.deepEqual(await goBtn(), ['Selesai', false, phone]);
    await s.page.click('#toSa');
    await s.page.keyboard.type('Mitochondria');
    if (phone) await s.page.click('#toQ [data-act="sago"]');
    else await s.page.keyboard.press('Enter');
    await s.page.waitForSelector('.to-dlg [data-dok]');
    await s.page.click('.to-dlg [data-dok]');
    await s.page.waitForSelector('#toScore');
    assert.equal(await s.ev(() => document.getElementById('toScore').textContent), '33,3');
    // a list key in the review: how many of its parts the answer has, and what is missing
    await s.page.click('[data-act="review"]');
    await s.page.waitForSelector('.to-review');
    await s.page.click('[data-act="rf"][data-v="all"]');
    assert.deepEqual(await s.ev(() => [...document.querySelectorAll('.to-rc')].map((li) => [...li.querySelectorAll('.to-cmp li')].map((x) => x.textContent))),
      [['1 dari 2 bagian cocok', 'Kurang: incus'], [], []]);
    assert.ok(await fits(s), 'review fits');
    await shot(s, 'typed-review-hints');
    await done(s);
  });
}

for (const [w, h] of [[390, 844], [1280, 800]]) {
  test(`questions that ask for every right option: ticks, part of the answer, Simulasi and the review (${w}x${h})`, async () => {
    const s = await open({ cbt: 'ok', w, h, ready: '.to-blk.on[data-b="b4"]' });
    await s.page.click('.to-blk.on[data-b="b4"]');
    await gate(s, 'masuk');
    await s.page.click('[data-act="gin"]');
    await s.page.waitForSelector('.to-start', { timeout: 10000 });
    const verdict = () => s.ev(() => document.querySelector('.to-fb .to-vd').textContent);
    // each option: its role, whether it is ticked, and how it is drawn
    const opts = () => s.ev(() => [...document.querySelectorAll('#toQ .to-o')].map((b) => [b.getAttribute('role'), b.getAttribute('aria-checked'), b.className.replace(/^to-o ?/, '')]));
    const ticked = async () => (await opts()).map((o) => o[1] === 'true');
    const saved = (id) => s.ev((k) => JSON.parse(localStorage.getItem('alpha.to.v1.sess.b4')).ans[k], id);
    const stat = (id) => s.ev((k) => JSON.parse(localStorage.getItem('alpha.to.v1.stat.b4') || '{}')[k], id);
    const checkOff = () => s.ev(() => document.querySelector('#toFoot [data-act="check"]').disabled);

    // in a fixed order, options too
    await s.page.click('[data-act="sq"]');
    await s.page.click('[data-act="so"]');
    await s.page.click('.to-start');
    await s.page.waitForSelector('#toQ .to-ma');

    // checkboxes, with a line above them that says to pick every right one
    assert.equal(await s.ev(() => document.querySelector('#toQ .to-ma').textContent), 'Pilih semua jawaban yang benar.');
    assert.equal(await s.ev(() => document.querySelector('#toQ .to-ma').dataset.k), 'to.ma.hint');
    assert.deepEqual(await s.ev(() => { const g = document.querySelector('#toQ .to-opts'); return [g.getAttribute('role'), g.getAttribute('aria-label'), g.classList.contains('ma')]; }),
      ['group', 'Pilihan jawaban, pilih semua yang benar', true]);
    assert.deepEqual(await opts(), Array(5).fill(['checkbox', 'false', '']));
    assert.deepEqual(await s.ev(() => [...document.querySelectorAll('#toQ .to-o')].map((b) => b.tabIndex)), [0, 0, 0, 0, 0], 'every box in the tab order');
    assert.equal(await checkOff(), true);
    // a tap ticks, another takes it out again; with nothing ticked the question has no answer
    await s.page.click('.to-o[data-o="0"]');
    await s.page.click('.to-o[data-o="2"]');
    assert.deepEqual(await ticked(), [true, false, true, false, false]);
    assert.deepEqual(await saved('h01'), [0, 2]);
    assert.equal(await checkOff(), false);
    await s.page.click('.to-o[data-o="2"]');
    await s.page.click('.to-o[data-o="0"]');
    assert.deepEqual(await ticked(), [false, false, false, false, false]);
    assert.equal(await saved('h01'), undefined, 'nothing ticked is no answer');
    assert.equal(await checkOff(), true);
    assert.equal(await s.ev(() => document.querySelector('#toGrid .to-gi').classList.contains('a')), false);
    // one tick is kept when the run is left and taken up again
    await s.page.click('.to-o[data-o="0"]');
    await s.page.click('#toBack');
    await s.page.waitForSelector('.to-resume');
    assert.match(await s.ev(() => document.querySelector('.to-rs-m').textContent), /^1 dijawab/);
    await s.page.click('[data-act="resume"]');
    await s.page.waitForSelector('#toQ .to-ma');
    assert.deepEqual(await ticked(), [true, false, false, false, false]);
    assert.ok(await fits(s), 'checkboxes fit');
    await axe(s, 'question with checkboxes');
    await shot(s, 'ma-run');

    // one of the two right options is not the answer; the one left out is drawn dashed
    await s.page.click('#toFoot [data-act="check"]');
    await s.page.waitForSelector('.to-fb.no');
    assert.equal(await verdict(), 'Belum tepat. Jawaban: A. Vitamin A · D. Vitamin D');
    assert.deepEqual((await opts()).map((o) => o[2]), ['pick ok', 'dim', 'dim', 'ok miss', 'dim']);
    assert.match(await s.ev(() => document.getElementById('toLive').textContent), /^Belum tepat\. Jawaban: Vitamin A, Vitamin D\./);
    assert.match(await s.ev(() => document.querySelector('.to-fb .to-nt').textContent), /Ada dua jawaban benar di sini\./);
    assert.deepEqual((await stat('h01')).slice(0, 3), [1, 1, 0]);
    // checked, the boxes no longer change (marked aria-disabled, so the tap has to be forced)
    await s.page.click('.to-o[data-o="3"]', { force: true });
    assert.deepEqual(await ticked(), [true, false, false, false, false]);
    await axe(s, 'checked, part of the answer');
    await shot(s, 'ma-part');

    // three right options; the letter keys tick and untick, the arrows only move, Space ticks
    await s.page.click('#toFoot [data-act="next"]');
    await s.page.waitForFunction(() => /habis dibagi 3/.test(document.getElementById('toQt').textContent));
    if (w >= 900) {
      assert.match(await s.ev(() => document.getElementById('toKeys').textContent), /^A-E pilih · Enter cek/);
      for (const k of ['a', 'c', 'b', 'e']) await s.page.keyboard.press(k);
      assert.deepEqual(await ticked(), [true, true, true, false, true]);
      // a letter held down ticks once: the repeats of a held key change nothing
      for (let r = 0; r < 4; r++) await s.page.keyboard.down('d');
      await s.page.keyboard.up('d');
      assert.deepEqual(await ticked(), [true, true, true, true, true], 'a held key ticks once');
      await s.page.keyboard.press('d');
      assert.deepEqual(await ticked(), [true, true, true, false, true]);
      await s.page.keyboard.press('b');
      assert.deepEqual(await ticked(), [true, false, true, false, true]);
      assert.equal(await s.ev(() => document.activeElement.getAttribute('data-o')), '1');
      await s.page.keyboard.press('ArrowDown');
      assert.equal(await s.ev(() => document.activeElement.getAttribute('data-o')), '2');
      assert.deepEqual(await ticked(), [true, false, true, false, true], 'the arrows tick nothing');
      await s.page.keyboard.press('Space');
      assert.deepEqual(await ticked(), [true, false, false, false, true]);
      await s.page.keyboard.press('Space');
      await s.page.keyboard.press('Enter');
    } else {
      for (const o of [0, 2, 4]) await s.page.click(`.to-o[data-o="${o}"]`);
      await s.page.click('#toFoot [data-act="check"]');
    }
    await s.page.waitForSelector('.to-fb.ok');
    assert.equal(await verdict(), 'Benar. Jawaban: A. 9 · C. 12 · E. 21');
    assert.deepEqual((await opts()).map((o) => o[2]), ['pick ok', 'dim', 'pick ok', 'dim', 'pick ok']);

    // an ordinary question after them: radio buttons under a JPEG picture, no line above them
    await s.page.click('#toFoot [data-act="next"]');
    await picOk(s, '#toQ .to-fig img');
    assert.equal(await s.ev(() => document.querySelector('#toQ .to-fig img').naturalWidth), 640);
    assert.equal(await s.ev(() => !!document.querySelector('#toQ .to-ma')), false);
    assert.deepEqual(await s.ev(() => [document.querySelector('#toQ .to-opts').getAttribute('role'), ...[...document.querySelectorAll('#toQ .to-o')].map((b) => b.getAttribute('role'))]), ['radiogroup', 'radio', 'radio', 'radio', 'radio']);
    await s.page.click('.to-o[data-o="2"]');
    await s.page.click('#toFoot [data-act="check"]');
    await s.page.waitForSelector('.to-fb.ok');
    await s.page.click('#toFoot [data-act="finish"]');
    await s.page.click('.to-dlg [data-dok]');
    await s.page.waitForSelector('#toScore');
    assert.equal(await s.ev(() => document.getElementById('toScore').textContent), '66,7');

    // Simulasi: both right options on the first, two of three on the second, the last left empty
    await s.page.click('[data-act="again"]');
    await s.page.waitForSelector('.to-start');
    await s.page.click('[data-act="mode"][data-v="ujian"]');
    await s.page.click('.to-start');
    await s.page.waitForSelector('#toQ .to-ma');
    await s.page.click('.to-o[data-o="3"]');
    await s.page.click('.to-o[data-o="0"]');
    await s.page.click('#toFoot [data-act="next"]');
    await s.page.waitForFunction(() => document.getElementById('toCnt').textContent === '2/3');
    await s.page.click('.to-o[data-o="0"]');
    await s.page.click('.to-o[data-o="2"]');
    assert.equal(await s.ev(() => !!document.querySelector('.to-fb')), false, 'no feedback in Simulasi');
    await s.page.click('#toFoot [data-act="next"]');
    await s.page.waitForFunction(() => document.getElementById('toCnt').textContent === '3/3');
    await s.page.click('#toFoot [data-act="finish"]');
    await s.page.click('.to-dlg [data-dok]');
    await s.page.waitForSelector('#toScore');
    assert.equal(await s.ev(() => document.getElementById('toScore').textContent), '33,3');
    const run = await s.ev(() => JSON.parse(localStorage.getItem('alpha.to.v1.hist.b4'))[0]);
    assert.deepEqual([run.mode, run.benar, run.salah, run.kosong, run.ans.h01, run.ans.h02], ['ujian', 1, 1, 1, [3, 0], [0, 2]]);
    assert.deepEqual((await stat('h01')).slice(0, 3), [2, 1, 1]);

    // the review: the line again, what was ticked, the right option left out drawn dashed
    await s.page.click('[data-act="review"]');
    await s.page.waitForSelector('.to-review');
    await s.page.click('[data-act="rf"][data-v="all"]');
    const cards = await s.ev(() => [...document.querySelectorAll('.to-rc')].map((li) => [
      li.className.replace('to-rc ', ''), !!li.querySelector('.to-ma'), [...li.querySelectorAll('.to-o')].map((o) => o.className.replace(/^to-o ?/, '')),
      li.querySelector('.to-vd').textContent]));
    assert.deepEqual(cards, [
      ['ok', true, ['ok', 'dim', 'dim', 'ok', 'dim'], 'Benar. Jawaban: A. Vitamin A · D. Vitamin D'],
      ['no', true, ['ok', 'dim', 'ok', 'dim', 'ok miss'], 'Belum tepat. Jawaban: A. 9 · C. 12 · E. 21'],
      ['blank', false, ['dim', 'dim', 'ok', 'dim'], 'Kosong. Jawaban: C. Aparatus Golgi'],
    ]);
    assert.deepEqual(await s.ev(() => [...document.querySelectorAll('.to-rc')[1].querySelectorAll('.to-o .sr')].map((e) => e.textContent)),
      [' (jawabanmu, benar)', '', ' (jawabanmu, benar)', '', ' (jawaban benar)']);
    assert.ok(await fits(s), 'review fits');
    await axe(s, 'review of questions with checkboxes');
    await shot(s, 'ma-review');
    // the ones to practise again are the two not answered right
    await s.page.goBack();
    await s.page.waitForSelector('#toScore');
    assert.match(await s.ev(() => document.querySelector('[data-act="redo"]').textContent), /2 soal yang salah/);
    await done(s);
  });
}

for (const [w, h] of [[390, 844], [1280, 800]]) {
  test(`Mode Her Dini: Latihan over the Soal Herdini questions only, tagged in the run and the review (${w}x${h})`, async () => {
    const s = await open({ cbt: 'ok', w, h });
    await s.page.click('.to-blk.on[data-b="b3"]');
    await gate(s, 'masuk');
    await s.page.click('[data-act="gin"]');
    await s.page.waitForSelector('.to-start', { timeout: 10000 });

    // Blok 3 has a third mode, with the number of its questions; Latihan stays the default
    const modes = () => s.ev(() => [...document.querySelectorAll('[data-act="mode"]')].map((b) => [b.dataset.v, b.querySelector('b').textContent, b.getAttribute('aria-checked')]));
    assert.deepEqual(await modes(), [['latihan', 'Latihan', 'true'], ['ujian', 'Simulasi CBT', 'false'], ['herdini', 'Her Dini', 'false']]);
    assert.equal(await s.ev(() => document.querySelector('[data-act="mode"][data-v="herdini"] span').textContent), 'Khusus 2 soal Her Dini, dicek tiap soal kayak latihan.');
    assert.match(await s.ev(() => document.querySelector('.to-start').textContent), /^Mulai latihan · 4 soal/);
    await s.page.click('[data-act="mode"][data-v="herdini"]');
    assert.deepEqual((await modes()).map((m) => m[2]), ['false', 'false', 'true']);
    assert.match(await s.ev(() => document.querySelector('.to-start').textContent), /^Mulai Her Dini · 2 soal/);
    assert.equal(await s.ev(() => document.querySelector('[data-act="pool"][data-v="all"] em').textContent), '2', 'the pools count the Her Dini questions');
    assert.equal(await s.ev(() => !!document.querySelector('[data-act="tm"]')), false, 'no timer: it is practice');
    assert.equal(await s.ev(() => JSON.parse(localStorage.getItem('alpha.to.v1.pref')).mode), 'herdini');
    const cols = await s.ev(() => getComputedStyle(document.querySelector('.to-modes')).gridTemplateColumns.split(' ').length);
    assert.equal(cols, w < 761 ? 1 : 3);
    assert.ok(await fits(s), 'three modes fit');
    await words(s, 'setup with Her Dini');
    await axe(s, 'setup with Her Dini');
    await shot(s, 'herdini-setup');

    // the two tagged questions in bank order, each checked like in Latihan, each with the tag
    await s.page.click('[data-act="sq"]');
    await s.page.click('[data-act="so"]');
    await s.page.click('.to-start');
    await s.page.waitForSelector('#toQ .to-o');
    assert.match(await s.ev(() => document.getElementById('toQt').textContent), /hemofilia/);
    assert.equal(await s.ev(() => document.getElementById('toCnt').textContent), '1/2');
    assert.deepEqual(await s.ev(() => [...document.querySelectorAll('#toQ .to-qm .to-tag')].map((t) => [t.textContent, t.classList.contains('hd')])),
      [['Sel & genetika', false], ['Soal Herdini', true], ['Pilihan ganda', false]]);
    await s.page.click('.to-o[data-o="2"]');
    await s.page.click('[data-act="check"]');
    await s.page.waitForSelector('.to-fb.ok');
    await axe(s, 'Her Dini question');
    await shot(s, 'herdini-run');
    await s.page.click('#toFoot [data-act="next"]');
    await s.page.waitForFunction(() => /Kodon awal/.test(document.getElementById('toQt').textContent));
    assert.equal(await s.ev(() => !!document.querySelector('#toQ .to-tag.hd')), true);
    await s.page.click('.to-o[data-o="0"]');
    await s.page.click('[data-act="check"]');
    await s.page.waitForSelector('.to-fb.no');
    await s.page.click('#toFoot [data-act="finish"]');
    await s.page.click('.to-dlg [data-dok]');
    await s.page.waitForSelector('#toScore');
    assert.match(await s.ev(() => document.querySelector('.to-result .lbl').textContent), /^Latihan · Blok 3 · Her Dini$/);

    // the review tags them too
    await s.page.click('[data-act="review"]');
    await s.page.waitForSelector('.to-review');
    await s.page.click('[data-act="rf"][data-v="all"]');
    assert.deepEqual(await s.ev(() => [...document.querySelectorAll('.to-rc')].map((li) => li.querySelector('.to-tag.hd')?.textContent)), ['Soal Herdini', 'Soal Herdini']);
    assert.ok(await fits(s), 'review fits');
    await shot(s, 'herdini-review');

    // the history names the run; the choice stays on Blok 3, and Blok 2 has just the two modes
    await s.page.goBack(); await s.page.waitForSelector('#toScore');
    await s.page.goBack(); await s.page.waitForSelector('.to-start');
    assert.match(await s.ev(() => document.querySelector('.to-hr-m small').textContent), / · Her Dini$/);
    assert.equal(await s.ev(() => document.querySelector('[data-act="mode"][data-v="herdini"]').getAttribute('aria-checked')), 'true');
    await s.page.goBack(); await s.page.waitForSelector('.to-blk.on[data-b="b2"]');
    await s.page.click('.to-blk.on[data-b="b2"]');
    await s.page.waitForSelector('.to-start', { timeout: 10000 });
    assert.deepEqual((await modes()).map((m) => [m[0], m[2]]), [['latihan', 'true'], ['ujian', 'false']]);
    assert.equal(await s.ev(() => !!document.querySelector('.to-modes.three, .to-tag.hd')), false);
    assert.match(await s.ev(() => document.querySelector('.to-start').textContent), /^Mulai latihan · 6 soal/);
    await done(s);
  });
}
