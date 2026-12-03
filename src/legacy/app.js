// The portal shell from v3: loader, hero, scroll-driven heart and ECG, channel list, channel panel
// with the curtain transition, the try outs (CBT and OSPE), footer and the Polyester easter egg.
// New features live in src/features and talk to this file only through the object it returns.
import { HeartGL } from './heart-gl.js';
import { RR, ecgV, ecgN, ECG3D } from './ecg.js';
import CBT from '../data/cbt.json';
// Every fixed text this file puts on screen is a page text the admin can change (src/lib/texts.js):
// declared in src/copy/shell.js and src/copy/tryout.js, written with kHTML() / kAttrs() / kSet(),
// and with tx() where only the string is needed (toasts, confirm boxes, error lines, titles).
import '../copy/shell.js';
import '../copy/tryout.js';
import { tx, kHTML, kAttrs, kText, kSet, kAttr, copyEntry } from '../lib/texts.js';
import { answerOk, answerOkBefore, answerHints } from '../lib/answer.js';

export function startPortal(boot){
var H = document.documentElement, B = document.body;
H.classList.add('js');
var RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
var FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
var TOUCH = !FINE;
if(FINE && !RM) H.classList.add('fine');
if(TOUCH) H.classList.add('touch');
if(RM) H.classList.add('static');
var LOW = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) || (navigator.deviceMemory && navigator.deviceMemory <= 3);

function $(s, r){ return (r || document).querySelector(s); }
function $$(s, r){ return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
function clamp(x, a, b){ return x < a ? a : x > b ? b : x; }
function lerp(a, b, t){ return a + (b - a) * t; }
function sstep(a, b, x){ var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
function damp(a, b, k, dt){ return lerp(a, b, 1 - Math.exp(-k * dt)); }
function bump(x, a, b, c, d){ return clamp((x - a) / (b - a), 0, 1) * (1 - clamp((x - c) / (d - c), 0, 1)); }
function hPush(st, u){ try{ history.pushState(st, '', u); }catch(e){} }
function hRepl(st, u){ try{ history.replaceState(st, '', u); }catch(e){} }
function store(k, v){ try{ if(v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); }catch(e){} return null; }
function esc(s){ return String(s).replace(/[&<>"']/g, function(ch){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]; }); }
function dprCap(max){ return Math.min(window.devicePixelRatio || 1, max); }
// a page text that is written again and again (a clock, a counter): new vars every time, but an
// element the admin is typing into is left alone until they are done
function kLive(el, key, vars){
  if(el.isContentEditable && el === document.activeElement){ el.dataset.k = key; el.dataset.kv = JSON.stringify(vars || {}); return el; }
  return kSet(el, key, vars);
}
// main loop state, declared up front because observers may call wake() before the loop is set up
var last = 0, sy = 0, sv = 0, T = 0, raf = 0, idleN = 0, loopOn = false;

// data
var ICON = {
  lobby:'<path d="M3.5 10.5 12 4l8.5 6.5"/><path d="M5.5 9v10.5h13V9"/><path d="M12 11.5v5M9.5 14h5"/>',
  batu:'<ellipse cx="12" cy="18.2" rx="7.2" ry="2.5"/><ellipse cx="11.4" cy="12.9" rx="5.2" ry="2.35"/><ellipse cx="12.3" cy="8.1" rx="3.3" ry="1.95"/>',
  tryout:'<circle cx="12" cy="13.5" r="7.5"/><path d="M9.8 3h4.4M12 3v2.8M18.2 7.2l1.3-1.3"/><path d="M6.8 13.6h2.1l1.1-2.4 1.9 4.9 1.2-2.5h2.1"/>',
  'tryout-ospe':'<circle cx="12" cy="13.5" r="7.5"/><path d="M9.8 3h4.4M12 3v2.8M18.2 7.2l1.3-1.3"/><circle cx="12" cy="13.5" r="3.3"/><circle cx="12.7" cy="12.8" r=".9"/>',
  it:'<path d="M12 6.5C10.2 5.2 7 4.6 3.5 5v13.5c3.5-.4 6.7.2 8.5 1.5 1.8-1.3 5-1.9 8.5-1.5V5c-3.5-.4-6.7.2-8.5 1.5z"/><path d="M12 6.5V20"/>',
  quiz:'<rect x="5.5" y="4.5" width="13" height="16" rx="2"/><path d="M9.5 3h5a1 1 0 0 1 1 1v1.5h-7V4a1 1 0 0 1 1-1z"/><path d="M9 12.8l2.2 2.2 4.3-4.6"/>',
  osce:'<path d="M6.5 3.5v5a5 5 0 0 0 10 0v-5"/><path d="M5.5 3.5h2M15.5 3.5h2"/><path d="M11.5 13.5v2.2a4.3 4.3 0 0 0 8.6 0v-2.4"/><circle cx="20.1" cy="11.6" r="1.9"/>',
  ospe:'<path d="M8.5 20.5h10"/><path d="M13.5 20.5a5.5 5.5 0 0 0 3.2-9.3"/><path d="M9 5.2l3-1.7 3.5 6.1-3 1.7z"/><path d="M11.5 12.2l1.2 2.1"/><path d="M6 15.5h7"/>',
  tutorial:'<path d="M4 5h10.5A1.5 1.5 0 0 1 16 6.5v6a1.5 1.5 0 0 1-1.5 1.5H9l-3.5 3v-3H4a1.5 1.5 0 0 1-1.5-1.5v-6A1.5 1.5 0 0 1 4 5z"/><path d="M18.5 9h1a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5H19v2.5L16 18h-4.5a1.5 1.5 0 0 1-1.5-1.5V16"/>',
  praktikum:'<path d="M9.5 3.5h5"/><path d="M10.5 3.5v5.2L5.3 17.6A2 2 0 0 0 7 20.5h10a2 2 0 0 0 1.7-2.9l-5.2-8.9V3.5"/><path d="M7.6 14h8.8"/>',
  kating:'<path d="M3.5 7A1.5 1.5 0 0 1 5 5.5h4.4l2 2H19A1.5 1.5 0 0 1 20.5 9v9a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18z"/><path d="M3.5 10.5h17"/>'
};
function svgI(id){ return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICON[id] || ICON.kating) + '</svg>'; }
// The kinds of try out channel (CHANNEL_KINDS in src/lib/validate.js). Each opens its own copy of
// the try out below and shows the banks of its kind (src/data/cbt.json, "kind", Try Out CBT when
// absent): its blok cards, where its preferences are kept, and the page-text keys of the few texts
// that differ between the kinds (src/copy/tryout.js): the name on the access card, the crumb in
// the bar, the name of the timed mode and the page note. Every other text is shared. The OSPE
// cards run newest first, and a blok may have more than one bank (o4r1, o4r2, o4t2 and o4h are
// Blok 4 next to o4): a card's number comes from the blok in its id.
var TKIND = {
  tryout: { bloks: ['b1', 'b2', 'b3', 'b4'], def: 'b2', name: 'to.pass', crumb: 'to.crumb', sim: 'to.sim', pref: 'pref', note: 'to.note', noteWhat: 'Catatan buat halaman try out' },
  ospe: { bloks: ['o4r1', 'o4r2', 'o4t2', 'o4h', 'o4', 'o3', 'o2', 'o1'], def: 'o4r1', name: 'to.ospe.pass', crumb: 'to.ospe.crumb', sim: 'to.ospe.sim', pref: 'pref.ospe', note: 'to.ospe.note', noteWhat: 'Catatan buat halaman try out OSPE' }
};
function isTry(c){ return !!(c && c.kind && Object.prototype.hasOwnProperty.call(TKIND, c.kind)); }
var CH = [], BY = {}, URLS = {}, TOTAL = '00';
function setChannelData(data){
  CH = ((data && data.channels) || []).map(function(c){ return Object.assign({}, c); });
  BY = {}; URLS = {};
  CH.forEach(function(c, i){ c.num = (i < 9 ? '0' : '') + (i + 1); BY[c.id] = c; URLS[c.id] = c.url || ''; });
  TOTAL = (CH.length < 10 ? '0' : '') + CH.length;
}
setChannelData(boot.links);
function linkOf(id){
  var u = String(URLS[id] || '').trim();
  if(!u || /\s/.test(u)) return '';
  if(!/^https?:\/\//i.test(u)){ if(/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$)/i.test(u)) u = 'https://' + u; else return ''; }
  return u;
}
function prettyUrl(u){ return u.replace(/^https?:\/\//i, '').replace(/[?#].*$/, '').replace(/\/$/, ''); }

// toast
var toastEl = $('#toast'), toastT = 0;
function toast(msg){
  toastEl.textContent = msg; toastEl.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(function(){ toastEl.classList.remove('on'); }, 2600);
}

// sound (Web Audio, off until the visitor turns it on)
var AC = null, master = null, soundOn = false;
function audio(){
  if(!AC){
    var C = window.AudioContext || window.webkitAudioContext; if(!C) return null;
    try{ AC = new C(); }catch(e){ return null; }
    master = AC.createGain(); master.gain.value = 0.85;
    var comp = AC.createDynamicsCompressor(); master.connect(comp); comp.connect(AC.destination);
  }
  if(AC.state === 'suspended'){ try{ AC.resume(); }catch(e){} }
  return AC;
}
function tone(t0, f0, f1, dur, g, type){
  var o = AC.createOscillator(), v = AC.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t0);
  if(f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  v.gain.setValueAtTime(0.0001, t0); v.gain.exponentialRampToValueAtTime(g, t0 + 0.012); v.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(v); v.connect(master); o.start(t0); o.stop(t0 + dur + 0.03);
}
function lubdub(){
  if(!soundOn || !AC) return;
  var t = AC.currentTime + 0.005;
  tone(t, 880, 880, 0.08, 0.04, 'sine');
  tone(t, 60, 38, 0.2, 0.55); tone(t + 0.3, 74, 48, 0.14, 0.34);
}
function swish(){
  if(!soundOn || !AC) return;
  var t = AC.currentTime, len = 0.5, buf = AC.createBuffer(1, Math.round(AC.sampleRate * len), AC.sampleRate), d = buf.getChannelData(0);
  for(var i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / d.length);
  var s = AC.createBufferSource(); s.buffer = buf;
  var f = AC.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
  f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(2600, t + len);
  var g = AC.createGain(); g.gain.value = 0.09;
  s.connect(f); f.connect(g); g.connect(master); s.start(t);
}
var sndBtn = $('#snd'), sndS = $('#sndS');
kSet(sndS, 'bar.snd.off');
sndBtn.addEventListener('click', function(){
  soundOn = !soundOn;
  if(soundOn && !audio()){ soundOn = false; toast(tx('bar.snd.none')); }
  sndBtn.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
  kSet(sndS, soundOn ? 'bar.snd.on' : 'bar.snd.off');
  if(soundOn) lubdub();
});

// heartbeat clock: drives the halo, the BPM readout and the sound
var beat = { bpm: 72, kick: 0, phase: 0.55, lastR: 0, listeners: [] };
beat.lastR = Math.floor(beat.phase - 0.282);
function beatStep(dt, sv){
  var target = 72 + clamp(Math.abs(sv) / 2600, 0, 1) * 38 + beat.kick;
  beat.kick = damp(beat.kick, 0, 0.55, dt);
  beat.bpm = damp(beat.bpm, target, 1.8, dt);
  beat.phase += dt * beat.bpm / 60;
  var r = Math.floor(beat.phase - 0.282);
  if(r > beat.lastR){ beat.lastR = r; for(var i = 0; i < beat.listeners.length; i++) beat.listeners[i](); }
}

// hero line: one of the endings, same odds on every load. The empty one is the Polyester button.
// The live editor can replace the list (text key "hero.ends", one ending per line).
var ENDS = ['And yes this website is a bit vibecoded\u00a0:D', 'Semangat belajarnya!', 'Jangan tanya apa kepanjangan Resvet.', ''], ENDS0 = ENDS;
// the page texts the admin changed (links document, site.t), for the few texts drawn as plain text
var TXT = {};
var ledeEnd = $('#ledeEnd'), endK = Math.floor(Math.random() * ENDS.length), polyBtn = null;
function setEnding(list){
  if(!ledeEnd) return;
  if(list){ ENDS = list; endK = Math.floor(Math.random() * ENDS.length); }
  if(ENDS[endK]){ ledeEnd.textContent = ENDS[endK]; polyBtn = null; }
  else { ledeEnd.innerHTML = '<span class="nw"><button class="poly" type="button" id="polyBtn">' + kHTML('hero.poly') + '</button>.</span>'; polyBtn = $('#polyBtn'); if(revealed && poly) poly.warm(); }
}
setEnding();

// hero title: one span per letter, so each can fly in on its own. The word is a page text
// (hero.ttl); a changed one is laid out again the same way, settled at once if the intro is over.
var sk = $('#ttlSk'), ttlEl = $('#ttl'), word = '', chars = [];
var TTL_MAX = 24; // letters; the title is sized to fit its line, so a longer one would turn tiny
function buildTitle(w){
  w = Array.from(String(w || '').replace(/\s+/g, ' ').trim()).slice(0, TTL_MAX).join('').trim() || copyEntry('hero.ttl').d;
  if(w === word) return false;
  word = w; chars = [];
  sk.textContent = '';
  var settled = ttlEl.classList.contains('settled');
  Array.from(w).forEach(function(ch, i){
    var s = document.createElement('span'); s.className = 'ch'; s.setAttribute('aria-hidden', 'true');
    s.style.setProperty('--cd', settled ? '0s' : (0.1 + i * 0.045) + 's');
    var it = document.createElement('i'); it.textContent = ch === ' ' ? ' ' : ch; s.appendChild(it); sk.appendChild(s); chars.push(s);
  });
  // screen readers get the word from the label (the letters are hidden from them); the shipped one reads better
  ttlEl.setAttribute('aria-label', w === copyEntry('hero.ttl').d ? 'Alphangers' : w);
  return true;
}
buildTitle(tx('hero.ttl'));

// channel rows + hover preview
var chCount = $('#chCount');
var rowsEl = $('#rows'), peek = $('#peek'), peekIn = $('#peekIn');
function renderRows(again){
  if(chCount) kSet(chCount, 'menu.count', { n: TOTAL });
  rowsEl.textContent = ''; peekIn.textContent = '';
  CH.forEach(function(c, i){
    var li = document.createElement('li'); li.className = 'row rv' + (again ? ' in' : ''); li.style.setProperty('--d', (i * 0.045) + 's');
    li.innerHTML = '<button class="row-b" type="button" data-id="' + esc(c.id) + '" data-cur="buka" data-i="' + i + '">' +
      '<span class="row-i">' + c.num + '</span><span class="row-ic">' + svgI(c.id) + '</span>' +
      '<span class="row-n">' + esc(c.name) + (isTry(c) ? kHTML('menu.row.new', null, 'em', 'row-nb') : '') + '<small>' + esc(c.tag) + '</small></span>' +
      '<span class="row-a">' + kHTML(isTry(c) ? 'menu.row.go' : 'menu.row.drive') + '<b>→</b></span></button><span class="blip" aria-hidden="true"></span>';
    rowsEl.appendChild(li);
    if(isTry(c)) li.classList.add('row-new');
    var pk = document.createElement('div'); pk.className = 'pk';
    pk.innerHTML = '<span class="pk-n">' + c.num + '</span><span class="pk-ic">' + svgI(c.id) + '</span><span class="pk-t">' + esc(c.name) + kHTML(isTry(c) ? 'menu.peek.try' : 'menu.peek.drive', null, 'small') + '</span>';
    peekIn.appendChild(pk);
  });
}
renderRows(false);
// newer channel data from the admin editor. An open panel shows its channel again when what it
// shows changed (name, label, description, link, place in the list), so an edit made from the
// panel is seen at once; otherwise it keeps what it showed.
function panelSig(c){
  var i = CH.indexOf(c), n = CH[(i + 1) % CH.length];
  return [c.num, TOTAL, c.name, c.tag, c.sub, URLS[c.id], n ? n.id + n.name : ''].join('\n');
}
function setChannels(data){
  var was = openId && BY[openId] ? panelSig(BY[openId]) : null;
  setChannelData(data);
  renderRows(true);
  var c = openId && BY[openId];
  if(!c || was === null || panelSig(c) === was || busy) return;
  if(isTry(c)){ tryOf(c).refresh(); return; }
  var y = panel.scrollTop; buildPanel(c); panel.scrollTop = y;
}

// loader
var loader = $('#loader'), ldc = $('#ldc'), ldn = $('#ldn'), lctx = ldc.getContext('2d');
var quick = RM || store('alpha_seen') === '1';
var LD = RM ? 200 : (quick ? 1000 : 2300);
var ld0 = performance.now(), ldDone = false, ldW = 0, ldH = 0;
function ldSize(){ var r = ldc.getBoundingClientRect(), d = dprCap(2); ldW = r.width; ldH = r.height; ldc.width = Math.round(ldW * d); ldc.height = Math.round(ldH * d); lctx.setTransform(d, 0, 0, d, 0, 0); }
ldSize();
function ldDraw(p){
  lctx.clearRect(0, 0, ldW, ldH);
  var mid = ldH * 0.62, amp = ldH * 0.42, hx = p * ldW;
  lctx.lineJoin = 'round'; lctx.lineCap = 'round';
  for(var pass = 0; pass < 2; pass++){
    lctx.beginPath();
    for(var x = 0; x <= hx; x += 2){
      var t = (x / ldW) * 2.3 - 1.42;
      var v = (t < 0 ? 0 : ecgV(t)) + ecgN(t) * 0.8;
      var y = mid - v * amp;
      if(x === 0) lctx.moveTo(x, y); else lctx.lineTo(x, y);
    }
    lctx.strokeStyle = pass ? 'rgba(236,255,222,.95)' : 'rgba(126,240,90,.22)';
    lctx.lineWidth = pass ? 1.6 : 7; lctx.stroke();
  }
  var th = (hx / ldW) * 2.3 - 1.42, hy = mid - (th < 0 ? 0 : ecgV(th)) * amp;
  var g = lctx.createRadialGradient(hx, hy, 0, hx, hy, 26);
  g.addColorStop(0, 'rgba(236,255,222,.95)'); g.addColorStop(.3, 'rgba(126,240,90,.35)'); g.addColorStop(1, 'rgba(126,240,90,0)');
  lctx.fillStyle = g; lctx.fillRect(hx - 26, hy - 26, 52, 52);
}
function ldTick(now){
  if(ldDone) return;
  var t = clamp((now - ld0) / LD, 0, 1), e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  var p = lerp(t, e, .5);
  ldn.textContent = ('00' + Math.round(p * 100)).slice(-3);
  ldDraw(p);
  if(t < 1) requestAnimationFrame(ldTick);
}
requestAnimationFrame(ldTick);
var fontsReady = (document.fonts && document.fonts.ready) ? Promise.race([document.fonts.ready, new Promise(function(r){ setTimeout(r, 2600); })]) : Promise.resolve();
var revealed = false;
function reveal(){
  if(revealed) return; revealed = true; ldDone = true;
  store('alpha_seen', '1');
  ldn.textContent = '100';
  loader.classList.add('flash');
  if(soundOn) lubdub();
  setTimeout(function(){ loader.classList.add('out'); }, RM ? 0 : 160);
  setTimeout(function(){
    loader.style.display = 'none';
    H.classList.remove('pre');
    B.classList.add('go');
    $$('.hero .rv').forEach(function(el){ el.classList.add('in'); });
    setTimeout(function(){ $('#totem').classList.remove('pre'); }, RM ? 0 : 380);
    setTimeout(function(){ chars.forEach(function(s){ s.style.setProperty('--cd', '0s'); }); ttlEl.classList.add('settled'); }, RM ? 0 : 2400);
    measureAll();
    if(RM) staticDraw();
    // after the title animation; this is a few ms of work, and the video loading runs off the main thread
    if(polyBtn) setTimeout(poly.warm, RM ? 200 : 2600);
  }, RM ? 60 : 900);
}
Promise.all([fontsReady, new Promise(function(r){ setTimeout(r, LD + 60); })]).then(reveal, reveal);
setTimeout(reveal, 5000);

// reveal on scroll
var io = null;
if('IntersectionObserver' in window){
  io = new IntersectionObserver(function(es){
    es.forEach(function(e){ if(e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target); } });
  }, {threshold: .14, rootMargin: '0px 0px -6% 0px'});
  $$('.rv').forEach(function(el){ if(!el.closest('.hero')) io.observe(el); });
} else { $$('.rv').forEach(function(el){ el.classList.add('in'); }); }

// visibility of the animated sections; the main loop sleeps while none of them is on screen
var vis = { hero: true, mq: true, pulse: false, foot: false };
if('IntersectionObserver' in window){
  var vo = new IntersectionObserver(function(es){
    es.forEach(function(e){ vis[e.target.getAttribute('data-vis')] = e.isIntersecting; });
    // CSS animations in a section that is off screen are paused too (see .hero-off in v3.css):
    // some of them repaint on the main thread every frame even when nobody can see them
    H.classList.toggle('hero-off', !vis.hero);
    H.classList.toggle('foot-off', !vis.foot);
    wake();
  }, {rootMargin: '80px 0px 80px 0px'});
  [['.hero','hero'],['.mq','mq'],['.foot','foot']].forEach(function(a){ var el = $(a[0]); if(!el) return; el.setAttribute('data-vis', a[1]); vo.observe(el); });
  // The heartbeat section draws a hologram and a 3D ECG every frame, so it counts as visible only
  // while its sticky stage really shows: watching the whole section with a margin kept it drawing
  // while the 3D heart explorer below it was in use, and the two fought over the GPU.
  var stageEl = $('#stage');
  if(stageEl){
    stageEl.setAttribute('data-vis', 'pulse');
    new IntersectionObserver(function(es){
      // a sliver at the screen edge (the stage ends where the next section starts) is not enough
      es.forEach(function(e){ vis.pulse = e.isIntersecting && e.intersectionRatio >= 0.05; });
      wake();
    }, { threshold: [0, 0.05] }).observe(stageEl);
  }
} else { vis.pulse = vis.foot = true; }

// Page positions the loop needs, read once per layout change instead of once per frame.
// Reading them inside the loop, after it has written styles, forced a full layout every frame.
var OFF = { docH: 0, vh: 1, pulseTop: 0, pulseRun: 1, footTop: 0, footH: 1 };
function reflow(){
  var y = window.scrollY || window.pageYOffset || 0;
  OFF.vh = window.innerHeight || 1;
  OFF.docH = document.documentElement.scrollHeight;
  var ps = $('#siklus'), st = $('#stage');
  if(ps && st){ OFF.pulseTop = ps.getBoundingClientRect().top + y; OFF.pulseRun = ps.offsetHeight - st.offsetHeight; }
  var f = $('.foot');
  if(f){ var fr = f.getBoundingClientRect(); OFF.footTop = fr.top + y; OFF.footH = fr.height; }
  pgLast = -1;
  wake();
}

// scroll progress line (ECG across the top bar)
var pgSvg = $('#progSvg'), pgB = $('#pgB'), pgF = $('#pgF'), pgLen = 1;
function progBuild(){
  var w = Math.max(320, window.innerWidth), d = 'M0 7', x = 0, gap = w < 700 ? 130 : 180;
  while(x + gap * 0.55 + 48 <= w){
    var b = x + gap * 0.55;
    d += ' H' + b + ' L' + (b + 4) + ' 5 L' + (b + 8) + ' 7 H' + (b + 14) + ' L' + (b + 16) + ' 9 L' + (b + 19) + ' 0.5 L' + (b + 22) + ' 13 L' + (b + 24) + ' 7 H' + (b + 32) +
         ' C' + (b + 36) + ' 7 ' + (b + 37) + ' 4.5 ' + (b + 40) + ' 4.5 S' + (b + 44) + ' 7 ' + (b + 48) + ' 7';
    x += gap;
  }
  d += ' H' + w;
  pgSvg.setAttribute('viewBox', '0 0 ' + w + ' 14');
  pgB.setAttribute('d', d); pgF.setAttribute('d', d);
  try{ pgLen = pgF.getTotalLength(); }catch(e){ pgLen = w * 1.4; }
  pgF.style.strokeDasharray = pgLen + ' ' + pgLen;
}
var pgLast = -1, pgOff = '';
function progFrame(y, force){
  if(y === pgLast && !force) return; pgLast = y;
  var max = OFF.docH - OFF.vh;
  var p = max > 0 ? clamp(y / max, 0, 1) : 0;
  var o = (pgLen * (1 - p)).toFixed(1);
  if(o !== pgOff){ pgOff = o; pgF.style.strokeDashoffset = o; }
}

// hero: emblem, halo, tilt
var totem = $('#totem'), tilt = $('#tilt'), halo = $('#halo'), hctx = halo.getContext('2d'), haloS = 0, haloD = 1, bezel = null;
var bpmN = $('#bpmN'), bpmH = $('#bpmH');
// The ring is redrawn every frame. On touch screens, inside the emblem's 3D layers, mobile
// Safari put each new drawing and the layer's moving 3D transform on screen in different frames,
// so the ring shivered against the emblem, worst during the tap spin. There it becomes a flat
// layer behind the emblem that bobs with it, and the emblem tilts and spins inside the ring.
if(TOUCH){
  var haloBob = document.createElement('div');
  haloBob.className = 'halo-bob'; haloBob.setAttribute('aria-hidden', 'true');
  totem.insertBefore(haloBob, totem.firstChild);
  haloBob.appendChild(halo);
}
function haloSize(){
  var r = halo.getBoundingClientRect(), d = dprCap(TOUCH ? 1.5 : 2);
  if(!r.width) return;
  if(r.width === haloS && d === haloD && bezel) return;
  haloS = r.width; haloD = d;
  halo.width = Math.round(haloS * d); halo.height = Math.round(haloS * d); hctx.setTransform(d, 0, 0, d, 0, 0);
  bezel = bezelLayer(haloS, d);
}
// The ticks and the dashed ring never move, so they are drawn once and stamped every frame.
function bezelLayer(S, d){
  var c = document.createElement('canvas'); c.width = Math.round(S * d); c.height = Math.round(S * d);
  var g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0);
  var cx = S / 2, cy = S / 2;
  g.lineCap = 'round'; g.lineWidth = 1;
  for(var pass = 0; pass < 2; pass++){
    g.beginPath();
    for(var k = 0; k < 60; k++){
      var big = k % 5 === 0; if(big !== !!pass) continue;
      var an = k / 60 * Math.PI * 2, r1 = S * 0.462, r2 = r1 + (big ? S * 0.018 : S * 0.009);
      g.moveTo(cx + Math.cos(an) * r1, cy + Math.sin(an) * r1); g.lineTo(cx + Math.cos(an) * r2, cy + Math.sin(an) * r2);
    }
    g.strokeStyle = 'rgba(238,242,232,' + (pass ? 0.16 : 0.08) + ')'; g.stroke();
  }
  g.setLineDash([2, 5]); g.strokeStyle = 'rgba(126,240,90,.12)';
  g.beginPath(); g.arc(cx, cy, S * 0.338, 0, Math.PI * 2); g.stroke();
  return c;
}
var haloFlash = 0;
function haloDraw(){
  var S = haloS; if(!S) return;
  hctx.clearRect(0, 0, S, S);
  var cx = S / 2, cy = S / 2, R0 = S * 0.338, AMP = S * 0.066, BPR = 4, SPAN = 0.9, N = TOUCH ? 180 : 240;
  var head = beat.phase, a0 = -Math.PI / 2 + (head / BPR) * Math.PI * 2;
  if(bezel) hctx.drawImage(bezel, 0, 0, S, S);
  var pts = [];
  for(var i = 0; i <= N; i++){
    var f = i / N, bt = head - (1 - f) * SPAN * BPR, t = (bt - Math.floor(bt)) * RR;
    var an2 = a0 - (1 - f) * SPAN * Math.PI * 2, rr = R0 + (ecgV(t) + ecgN(bt * RR) * 0.6) * AMP;
    pts.push([cx + Math.cos(an2) * rr, cy + Math.sin(an2) * rr, f]);
  }
  hctx.lineJoin = 'round';
  hctx.globalCompositeOperation = 'lighter';
  var CH2 = 12, seg = Math.ceil(N / CH2);
  for(var pass = 0; pass < 2; pass++){
    for(var c = 0; c < N; c += seg){
      var e = Math.min(c + seg, N), fm = pts[e][2];
      hctx.strokeStyle = pass ? 'rgba(236,255,222,' + (0.95 * fm * fm) + ')' : 'rgba(126,240,90,' + (0.2 * fm * fm * (1 + haloFlash)) + ')';
      hctx.lineWidth = pass ? 1.5 : 6 + haloFlash * 4;
      hctx.beginPath(); hctx.moveTo(pts[c][0], pts[c][1]);
      for(var j = c + 1; j <= e; j++) hctx.lineTo(pts[j][0], pts[j][1]);
      hctx.stroke();
    }
  }
  var hp = pts[N], gr = hctx.createRadialGradient(hp[0], hp[1], 0, hp[0], hp[1], S * 0.05);
  gr.addColorStop(0, 'rgba(236,255,222,1)'); gr.addColorStop(.35, 'rgba(126,240,90,.4)'); gr.addColorStop(1, 'rgba(126,240,90,0)');
  hctx.fillStyle = gr; hctx.fillRect(hp[0] - S * .05, hp[1] - S * .05, S * .1, S * .1);
  hctx.globalCompositeOperation = 'source-over';
}
beat.listeners.push(function(){
  haloFlash = 1;
  bpmN.textContent = Math.round(beat.bpm);
  bpmH.classList.remove('beat'); void bpmH.offsetWidth; bpmH.classList.add('beat');
  if(vis.hero && !pulseActive && !openId) lubdub();
});
var tl = { rx: 0, ry: 0, trx: 0, try_: 0, spin: 0, spinT: 0, gy: null, gx: null, glow: 0 };
var hero = $('.hero');
if(FINE && !RM){
  hero.addEventListener('pointermove', function(e){
    var r = totem.getBoundingClientRect();
    tl.try_ = clamp((e.clientX - (r.left + r.width / 2)) / (r.width * 1.4), -1, 1) * 14;
    tl.trx = clamp((e.clientY - (r.top + r.height / 2)) / (r.height * 1.4), -1, 1) * -11;
  });
  hero.addEventListener('pointerleave', function(){ tl.trx = 0; tl.try_ = 0; });
}
if(!RM && TOUCH && window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission !== 'function'){
  window.addEventListener('deviceorientation', function(e){
    if(e.gamma == null || e.beta == null) return;
    tl.gy = clamp(e.gamma, -30, 30) * 0.5; tl.gx = clamp(e.beta - 40, -30, 30) * -0.35;
  });
}
function assemble(){
  if(RM) return;
  if(totem.classList.contains('burst')) return;
  totem.classList.add('burst'); tl.spinT = performance.now();
  beat.kick = 58;
  if(soundOn){ audio(); lubdub(); setTimeout(lubdub, 260); }
  setTimeout(function(){ totem.classList.remove('burst'); }, 460);
}
totem.addEventListener('click', assemble);
totem.addEventListener('keydown', function(e){ if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); assemble(); } });
var ttlSkew = 0, heroW = {};
// writes a style only when its value changed, so a still hero costs no style work
function put(el, key, prop, val){
  if(heroW[key] === val) return; heroW[key] = val;
  if(prop.charAt(0) === '-') el.style.setProperty(prop, val); else el.style[prop] = val;
}
function heroFrame(dt, T, y, sv){
  ttlSkew = damp(ttlSkew, clamp(-(sv || 0) * 0.0032, -7, 7), 7, dt);
  put(sk, 'sk', 'transform', 'skewX(' + ttlSkew.toFixed(2) + 'deg)');
  var tx = tl.trx, ty = tl.try_;
  if(TOUCH){
    tx = Math.cos(T * 0.45) * 5; ty = Math.sin(T * 0.6) * 9 + y * 0.02;
    if(tl.gy !== null){ tx = tl.gx; ty = tl.gy + y * 0.02; }
  }
  tl.rx = damp(tl.rx, tx, 5, dt); tl.ry = damp(tl.ry, ty, 5, dt);
  var sp = 0;
  if(tl.spinT){ var k = (performance.now() - tl.spinT) / 1100; if(k >= 1){ tl.spinT = 0; } else { var e = 1 - Math.pow(1 - k, 3); sp = e * 360; } }
  put(tilt, 'tl', 'transform', 'rotateX(' + tl.rx.toFixed(2) + 'deg) rotateY(' + (tl.ry + sp).toFixed(2) + 'deg)');
  put(totem, 'sx', '--sx', (50 + tl.ry * 2.6).toFixed(1) + '%');
  put(totem, 'sy', '--sy', (36 - tl.rx * 2.6).toFixed(1) + '%');
  haloFlash = damp(haloFlash, 0, 6, dt);
  tl.glow = damp(tl.glow, haloFlash, 12, dt);
  put(totem, 'gl', '--gl', (0.8 + tl.glow * 0.35).toFixed(2));
  haloDraw();
}

// marquee reacts to scroll speed and direction
var mq = $('#mq'), mqX = 0, mqW = 0, mqSk = 0, mqDir = 1;
function mqSize(){ mqW = mq.firstElementChild.getBoundingClientRect().width; }
function mqFrame(dt, sv){
  if(!mqW) return;
  if(sv > 30) mqDir = 1; else if(sv < -30) mqDir = -1;
  var speed = 42 + Math.min(Math.abs(sv), 3200) * 0.07;
  mqX -= speed * dt * mqDir;
  if(mqX <= -mqW) mqX += mqW; if(mqX > 0) mqX -= mqW;
  mqSk = damp(mqSk, clamp(-sv * 0.0035, -9, 9), 6, dt);
  put(mq, 'mq', 'transform', 'translate3d(' + mqX.toFixed(1) + 'px,0,0) skewX(' + mqSk.toFixed(2) + 'deg)');
}

// the scroll-driven heart + ECG
var pulseActive = false;
var pulse = (function(){
  var sec = $('#siklus'), stage = $('#stage'), ecgC = $('#ecgc'), heartC = $('#heartc');
  var ecg = ECG3D(ecgC), heart = null;
  try{ heart = HeartGL(heartC, { steps: (LOW || TOUCH) ? 60 : 72 }); }catch(e){ heart = null; }
  if(!heart){ heartC.style.display = 'none'; $('#dragHint').style.display = 'none'; }
  var capsEl = $('#caps'), tagsEl = $('#tags'), railEl = $('#rail'), rail = $$('#rail li'), intro = $('#pIntro'), hrEl = $('#hr');
  // plain text; each piece carries a data-k key so the live editor can change it
  var CAPS = [
    {k:'Gelombang P', d:'80 ms', t:'Merepresentasikan depolarisasi atrium (kontraksi atrium kiri dan kanan). Durasi normal <0,12 detik.'},
    {k:'Interval PR', d:'160 ms', t:'Waktu dari awal depolarisasi atrium hingga awal depolarisasi ventrikel, mencerminkan konduksi impuls melalui nodus AV. Normal 0,12–0,20 detik.'},
    {k:'Kompleks QRS', d:'80 ms', t:'Merepresentasikan depolarisasi ventrikel. Durasi normal <0,12 detik; pemanjangan mengindikasikan gangguan konduksi intraventrikular.'},
    {k:'Segmen ST', d:'100 ms', t:'Periode antara depolarisasi dan repolarisasi ventrikel. Elevasi atau depresi segmen ini merupakan indikator penting iskemia atau infark miokard.'},
    {k:'Gelombang T', d:'160 ms', t:'Merepresentasikan repolarisasi ventrikel.'},
    {k:'Irama sinus', em:'normal', d:'72 bpm', t:'Irama jantung dari nodus SA dengan laju 60–100x/menit, gelombang P selalu diikuti QRS, dan interval R-R teratur.', out:true}
  ];
  function capHTML(c, i){
    var key = 'siklus.cap' + i + '.';
    return '<span class="cap-k"><span><span data-k="' + key + 'k">' + esc(c.k) + '</span>' + (c.em ? ' <em data-k="' + key + 'em">' + esc(c.em) + '</em>' : '') + '</span>' +
      '<i data-k="' + key + 'd">' + esc(c.d) + '</i></span><p data-k="' + key + 't">' + esc(c.t) + '</p>';
  }
  var MARKS = [ {t:.08,y:1.8,h:9,l:'P'}, {t:.165,y:.3,h:3.2,l:'PR'}, {t:.235,y:11.3,h:4,l:'QRS'}, {t:.33,y:.3,h:3.2,l:'ST'}, {t:.46,y:3.2,h:7,l:'T'} ];
  var capEls = CAPS.map(function(c, i){
    var d = document.createElement('div'); d.className = 'cap' + (c.out ? ' out' : '');
    d.innerHTML = capHTML(c, i);
    capsEl.appendChild(d); return d;
  });
  MARKS.forEach(function(m){ m.h0 = m.h; m.bump = 0; m.bt = 0; });
  var tagEls = MARKS.map(function(m){ var s = document.createElement('span'); s.className = 'tag'; s.textContent = m.l; tagsEl.appendChild(s); return s; });
  // labels that would sit on top of each other (PR and ST on a compressed strip): lift the later one by lengthening its leader
  function declutter(anchors){
    var vis = {}, placed = [], order = [2, 0, 4, 1, 3];
    for(var i = 0; i < MARKS.length; i++){
      var a = anchors[i], m = MARKS[i]; m.bt = 0;
      if(!(a && a.on && a.a && a.b)) continue;
      var hNow = m.h0 + m.bump, ppm = hNow > 0 ? Math.abs(a.a[1] - a.b[1]) / hNow : 0, el = tagEls[i];
      if(!el.__w){ el.__w = el.offsetWidth; el.__h = el.offsetHeight; }
      vis[i] = { x: a.b[0], y0: a.a[1] - ppm * m.h0, w: el.__w, h: el.__h, ppm: ppm };
    }
    for(var k = 0; k < order.length; k++){
      var v = vis[order[k]]; if(!v) continue;
      var y = v.y0;
      for(var tries = 0; tries < 4; tries++){
        var hit = null;
        for(var j = 0; j < placed.length; j++){ var o = placed[j]; if(Math.abs(v.x - o.x) < (v.w + o.w) / 2 + 3 && Math.abs(y - o.y) < (v.h + o.h) / 2 + 3){ hit = o; break; } }
        if(!hit) break;
        y = hit.y - (v.h + hit.h) / 2 - 4;
      }
      v.y = y; placed.push(v);
      if(v.ppm > 0 && y < v.y0) MARKS[order[k]].bt = (v.y0 - y) / v.ppm;
    }
  }

  var P0 = 0.1, P1 = 0.78;
  var KEYS = [[0.5,0,0.04],[1,0.04,0.12],[1,0.12,0.2],[1.25,0.2,0.28],[1,0.28,0.38],[1.1,0.38,0.56],[0.45,0.56,0.62]];
  var KW = 0; KEYS.forEach(function(k){ KW += k[0]; });
  function headAt(p){
    if(p <= P0) return 0;
    if(p >= P1) return 0.62 + (p - P1) / (1 - P1) * RR * 1.6;
    var u = (p - P0) / (P1 - P0) * KW;
    for(var i = 0; i < KEYS.length; i++){ var k = KEYS[i]; if(u <= k[0]) return lerp(k[1], k[2], u / k[0]); u -= k[0]; }
    return 0.62;
  }
  var st = { ps: 0, W: 0, H: 0, dpr: 1, q: 1, frames: [], downs: 0, drag: 0, dragV: 0, down: false, lx: 0, mx: 0, my: 0, tmx: 0, tmy: 0, head: 0, cap: -2, capOn: -1, tuned: 0 };
  // from the cached section offsets: no layout read inside the frame
  function progress(){
    var y = window.scrollY || window.pageYOffset || 0;
    return OFF.pulseRun > 0 ? clamp((y - OFF.pulseTop) / OFF.pulseRun, 0, 1) : 1;
  }
  function band(){
    var sr = stage.getBoundingClientRect(), L = Math.max(16, st.W * 0.05), R = st.W - L;
    if(st.W / st.H > 1.1 && heart){ var hr = heartC.getBoundingClientRect(); if(hr.width) R = Math.max(L + 200, hr.left - sr.left - 24); }
    st.bL = L; st.bR = R;
  }
  // The hologram is raymarched per pixel, so its cost is its pixel count. It starts inside a
  // pixel budget, then the frame timer below moves the scale up while frames come in fast and
  // down when they do not. The soft glow hides the difference between scales.
  var BUDGET = TOUCH ? 150000 : (LOW ? 220000 : 340000);
  function heartSize(){
    if(!heart) return;
    var hr = heartC.getBoundingClientRect(); if(!hr.width) return;
    st.hw = hr.width; st.hh = hr.height;
    st.qMax = (TOUCH ? Math.min(1.5, dprCap(2) * 0.75) : dprCap(2) * 0.9);
    var fit = Math.sqrt(BUDGET / (hr.width * hr.height));
    if(!st.q0){ st.q0 = clamp(Math.min(st.qMax, fit), 0.42, st.qMax); st.q = st.q0; }
    st.q = clamp(st.q, 0.35, st.qMax);
    heart.resize(hr.width, hr.height, st.q);
  }
  function measure(){
    var r = stage.getBoundingClientRect(); if(!r.width) return;
    st.W = r.width; st.H = r.height;
    st.dpr = dprCap(TOUCH ? 1.5 : 1.75) * (st.downs > 2 ? 0.8 : 1);
    ecg.resize(st.W, st.H, st.dpr);
    tagEls.forEach(function(el){ el.__w = 0; });
    heartSize(); band();
    if(vis.pulse || RM) frame(0.016, T || 0, true);
  }
  if(heart){
    heartC.addEventListener('pointerdown', function(e){ st.down = true; st.lx = e.clientX; heartC.classList.add('drag'); try{ heartC.setPointerCapture(e.pointerId); }catch(er){} });
    heartC.addEventListener('pointermove', function(e){ if(!st.down) return; var dx = e.clientX - st.lx; st.lx = e.clientX; st.drag += dx * 0.012; st.dragV = dx * 0.012 * 60; });
    var up = function(){ st.down = false; heartC.classList.remove('drag'); };
    heartC.addEventListener('pointerup', up); heartC.addEventListener('pointercancel', up); heartC.addEventListener('lostpointercapture', up);
  }
  if(FINE){
    stage.addEventListener('pointermove', function(e){ st.tmx = (e.clientX / window.innerWidth) * 2 - 1; st.tmy = (e.clientY / window.innerHeight) * 2 - 1; });
  }
  function capIndex(ps, head){
    if(ps < P0 + 0.004) return -1;
    if(ps >= P1 + 0.03) return 5;
    if(head < 0.034) return -1;
    if(head < 0.12) return 0; if(head < 0.2) return 1; if(head < 0.28) return 2; if(head < 0.38) return 3; return 4;
  }
  function frame(dt, T, force){
    if(st.resizeHeart){ st.resizeHeart = false; if(heart && st.hw) heart.resize(st.hw, st.hh, st.q); }
    var p = RM ? P1 + 0.12 : progress();
    st.ps = (force || RM) ? p : damp(st.ps, p, 9, dt);
    var ps = st.ps, head = headAt(ps), prevHead = st.head; st.head = head;
    pulseActive = ps > P0 && ps < 1;
    // sound on each R peak the scrub passes
    if(soundOn && !RM){
      var rNow = Math.floor((head - 0.235) / RR), rPrev = Math.floor((prevHead - 0.235) / RR);
      if(head > prevHead && rNow > rPrev && head >= 0.235) lubdub();
    }
    var land = st.W / st.H > 1.1;
    var kIn = sstep(0, P0, ps), kOut = sstep(P1 - 0.02, P1 + 0.12, ps);
    st.mx = damp(st.mx, st.tmx, 3, dt); st.my = damp(st.my, st.tmy, 3, dt);
    var headX = head * 25;
    var cyc = head - Math.floor(head / RR) * RR;
    var tR = cyc - 0.235, pulseAmt = Math.exp(-tR * tR / 0.0012);
    var focal = land ? st.H * 0.95 : st.W * 1.3;
    // resolved view: a flat strip that fits the free band (left of the heart on wide screens)
    var shortLand = land && st.H < 540;
    var spanMM = shortLand ? 84 : (land ? 56 : 46), off = spanMM / 2 - 2, endX = (0.62 + RR * 1.6) * 25;
    var bw = Math.max(200, (st.bR || st.W * 0.9) - (st.bL || st.W * 0.05));
    var distR = clamp(focal * spanMM / bw, 40, 140), cxR = ((st.bL || 0) + (st.bR || st.W)) / 2 / st.W;
    for(var mi = 0; mi < MARKS.length; mi++){ var mm = MARKS[mi]; mm.bump = (force || RM) ? mm.bt : damp(mm.bump, mm.bt, 16, dt); mm.h = mm.h0 + mm.bump; }
    var anchors = ecg.draw({
      head: head, span: land ? 2.6 : 2.1, t0: -1.4,
      yaw: lerp(lerp(0.95, 0.62, kIn), 0, kOut) + st.mx * 0.05 * (1 - kOut),
      pitch: lerp(lerp(0.32, 0.2, kIn), 0.04, kOut) + st.my * 0.03 * (1 - kOut),
      dist: lerp(lerp(78, 58, kIn), distR, kOut),
      tx: lerp(headX - 12, Math.min(headX - off, endX - off), kOut), ty: 3,
      focal: focal,
      cx: lerp(land ? 0.45 : 0.5, cxR, kOut), cy: land ? lerp(shortLand ? 0.76 : 0.72, shortLand ? 0.85 : 0.8, kOut) : clamp(0.69 - (780 - st.H) / 220 * 0.05, 0.63, 0.69),
      fade: 0.4 + 0.6 * kIn, time: T, fogNear: 50, fogFar: 170, lineScale: clamp((land ? st.H : st.W * 1.4) / 900, 0.6, 1.5),
      pulse: pulseAmt, marks: MARKS
    });
    declutter(anchors);
    for(var i = 0; i < tagEls.length; i++){
      var a = anchors[i], el = tagEls[i];
      if(a && a.on && a.b && ps > P0){
        var tf = 'translate(' + a.b[0].toFixed(1) + 'px,' + a.b[1].toFixed(1) + 'px) translate(-50%,-115%)';
        if(el.__tf !== tf){ el.__tf = tf; el.style.transform = tf; }
        if(!el.__on){ el.__on = true; el.classList.add('on'); }
      } else if(el.__on){ el.__on = false; el.classList.remove('on'); }
    }
    if(heart){
      var as = bump(cyc, .09, .14, .16, .24), vs = bump(cyc, .24, .32, .42, .56);
      if(!st.down){ st.drag += st.dragV * dt; st.dragV = damp(st.dragV, 0, 2.6, dt); }
      var yaw = st.drag + (Math.sin(T * 0.32) * 0.3 + (ps - 0.45) * 0.9) * (1 - kOut) + st.mx * 0.25;
      heart.draw({ time: T, cyc: head < 0.001 ? 0.6 : cyc, as: as, vs: vs, fade: 1, yaw: yaw, pitch: 0.06 + st.my * 0.06, zoom: 1, lift: 0, glow: 1 });
      if(!force && !RM && !st.down){
        st.frames.push(dt);
        if(st.frames.length >= 40){
          // median, so one hitch from a lazy-loaded section does not count as a slow GPU
          var fr = st.frames.slice().sort(function(a, b){ return a - b; }), med = fr[fr.length >> 1]; st.frames.length = 0;
          if(med > 0.0205 && st.q > 0.36){
            st.downs++; st.fast = 0;
            st.q = Math.max(0.35, st.q * (med > 0.034 ? 0.72 : 0.85)); st.resizeHeart = true;
          } else if(med < 0.0175 && st.q < st.qMax && st.downs < 6){
            // headroom: sharpen again, but give up after it has had to back off a few times
            st.fast = (st.fast || 0) + 1;
            if(st.fast >= 2){ st.fast = 0; st.q = Math.min(st.qMax, st.q * 1.12); st.resizeHeart = true; }
          }
        }
      }
    }
    var ci = capIndex(ps, head);
    if(ci !== st.cap){
      st.cap = ci;
      capEls.forEach(function(el, k){ el.classList.toggle('on', k === ci); el.classList.toggle('up', ci >= 0 && k < ci); });
      rail.forEach(function(li, k){ li.classList.toggle('on', k === ci); li.classList.toggle('done', ci > k); });
      railEl.classList.toggle('fin', ci === 5);
    }
    var io2 = 1 - sstep(P0 - 0.07, P0 + 0.005, ps);
    var ioS = io2.toFixed(3);
    if(ioS !== st.ioS){ st.ioS = ioS; intro.style.opacity = ioS; intro.style.transform = 'translateY(' + ((1 - io2) * -30).toFixed(1) + 'px)'; }
    var hrS = ('00' + Math.round(beat.bpm)).slice(-3); if(hrS !== st.hrS){ st.hrS = hrS; hrEl.textContent = hrS; }
  }
  // reduced motion: one annotated frame plus the captions as a list
  function still(){
    B.classList.add('pulse-static');
    var list = document.createElement('div'); list.className = 'wrap caps-static';
    CAPS.forEach(function(c, i){ var d = document.createElement('div'); d.className = 'cap-s'; d.innerHTML = capHTML(c, i); list.appendChild(d); });
    sec.appendChild(list);
    capsEl.style.display = 'none'; $('#rail').style.display = 'none'; intro.style.display = 'none';
  }
  return { frame: frame, measure: measure, still: still, stage: stage };
})();

// Try Out CBT and Try Out OSPE. Private practice exams for the class; scores and progress stay on
// this device. makeTry(kind) is one try out channel (TKIND above). The copies share the access
// module (one sign-in, one set of keys) and the stored scores, which are kept per bank id; a bank
// belongs to one kind only, so they never meet.
function makeTry(KIND){
  var K = TKIND[KIND], CHN = null;
  function chId(){ return CHN ? CHN.id : ''; }
  var NS = 'alpha.to.v1.';
  var LS = (function(){ try{ var s = window.localStorage, k = NS + 'probe'; s.setItem(k, '1'); s.removeItem(k); return s; }catch(e){ return null; } })();
  var MEM = {}, warned = false;
  // localStorage is the source of truth; MEM only holds values it could not take
  function get(k, d){
    var raw = MEM[k];
    if(raw === undefined){ raw = null; if(LS){ try{ raw = LS.getItem(NS + k); }catch(e){ raw = null; } } }
    if(raw == null) return d;
    try{ return JSON.parse(raw); }catch(e){ return d; }
  }
  function put(k, v){
    var raw = JSON.stringify(v);
    if(LS){ try{ LS.setItem(NS + k, raw); delete MEM[k]; return; }catch(e){ if(!warned){ warned = true; toast(tx('to.toast.full')); } } }
    MEM[k] = raw;
  }
  function del(k){ delete MEM[k]; if(LS){ try{ LS.removeItem(NS + k); }catch(e){} } }

  // The bank list is the public manifest (names and counts, nothing secret). The questions are
  // sealed files that open only for a signed-in classmate: the access module, its own chunk loaded
  // when the try out opens, keeps the keys and opens them. No question text is in the build.
  // The access module gets every bank (it is one object for the page); this copy shows its own kind.
  function mine(man){ return { v: man.v, banks: (man.banks || []).filter(function(m){ return m && (m.kind || 'tryout') === KIND; }) }; }
  var ALL = CBT && CBT.banks ? CBT : { v: 1, banks: [] }, MAN = mine(ALL), ACC = null, MOD = null, accP = null, BK = {};
  function access(){
    if(!accP) accP = import('../features/tryout/access.js').then(function(m){ MOD = m; return m.getAccess(ALL); }).then(function(a){
      if(!ACC){ ACC = a; if(a.banks.length) MAN = mine(a.manifest); a.onChange(onAccess); }
      return a;
    }, function(e){ accP = null; throw e; });
    return accP;
  }
  function M(id){ var l = MAN.banks; for(var i = 0; i < l.length; i++){ if(l[i] && l[i].id === id) return l[i]; } return null; }
  // an opened bank, indexed for the views; null until the access module opens it. The bank's
  // own "by" is its credit line; the views use "by" for the question index, so it moves to "credit".
  // A question's tags (tg) are keys of the bank's tags map; hd counts the ones tagged HD.
  var HD = 'herdini';
  function B(id){
    var b = BK[id];
    if(!b && ACC && M(id)){
      b = ACC.bank(id);
      if(b){
        if(!b.ix){
          b.ix = 1; b.id = id; b.credit = typeof b.by === 'string' ? b.by : ''; b.by = {}; b.hd = 0;
          b.tags = b.tags && typeof b.tags === 'object' ? b.tags : {};
          b.q.forEach(function(q, i){
            q.i = i; b.by[q.id] = q;
            q.tg = Array.isArray(q.tg) ? q.tg.filter(function(k){ return Object.prototype.hasOwnProperty.call(b.tags, k) && typeof b.tags[k] === 'string'; }) : [];
            if(q.tg.indexOf(HD) >= 0) b.hd++;
          });
          regrade(b);
        }
        BK[id] = b;
      }
    }
    return b || null;
  }
  function bloks(){ var ids = K.bloks.slice(); MAN.banks.forEach(function(m){ if(m && ids.indexOf(m.id) < 0) ids.push(m.id); }); return ids; }
  // option letters: up to seven options (a table row of seven columns), so A to G
  var TFK = ['B', 'S'], MCK = 'ABCDEFG';

  // stored data
  function stats(bid){ return get('stat.' + bid, {}); }            // id -> [seen, wrong, lastOk, ts]
  function stars(bid){ return get('star.' + bid, []); }
  function hist(bid){ return get('hist.' + bid, []); }
  function sessOf(bid){
    var b = B(bid), s = get('sess.' + bid, null);
    if(!s || s.v !== 1 || !b || !s.ids) return null;
    s.ids = s.ids.filter(function(id){ return !!b.by[id]; });
    if(!s.ids.length){ del('sess.' + bid); return null; }
    s.cur = clamp(s.cur | 0, 0, s.ids.length - 1);
    return s;
  }
  // a stored session without opening its bank (for the resume card on the home view)
  function sessRaw(bid){ var s = get('sess.' + bid, null); return s && s.v === 1 && s.ids && s.ids.length && s.ans ? s : null; }
  function bump(st, id, ok, now){
    var r = st[id] || [0, 0, 0, 0];
    st[id] = [r[0] + 1, r[1] + (ok ? 0 : 1), ok ? 1 : 0, now];
  }
  // Typed answers are compared a little differently since December 2026 (src/lib/answer.js). Runs
  // and the unfinished session stored before that ("m" below 2) are brought in line once, when the
  // bank opens: an answer the old rules took and the new ones do not stays right, as if counted
  // right by hand, and one only the new rules take now counts, in the run's numbers and the stats.
  function regrade(b){
    if(!b.q.some(function(q){ return q.t === 'sa'; })) return;
    var st = null;
    var fix = function(q, a, chk, ts){
      if(!q || q.t !== 'sa' || !a || typeof a.v !== 'string' || a.s === 1) return 0;
      var was = answerOkBefore(q.a, a.v), now = answerOk(q.a, a.v);
      if(was && !now){ if(chk) a.s = 1; return 0; }
      if(!was && now && chk){ st = st || stats(b.id); selfStat(st, q.id, true, ts); return 1; }
      return 0;
    };
    var h = hist(b.id), hc = false;
    h.forEach(function(res){
      if(!res || res.m >= 2 || !res.ans || !res.ids) return;
      res.ids.forEach(function(id){
        var q = b.by[id];
        if(fix(q, res.ans[id], true, res.chk && res.chk[id] > 1 ? res.chk[id] : res.at)){
          var t = res.byTp && res.byTp[q.tp];
          res.benar++; res.salah = Math.max(0, res.salah - 1); if(t) t[0] = Math.min(t[1], t[0] + 1);
          res.score = Math.round(res.benar / res.n * 1000) / 10;
        }
      });
      res.m = 2; hc = true;
    });
    if(hc) put('hist.' + b.id, h);
    // the unfinished session: only answers already checked in Latihan were counted
    var s = get('sess.' + b.id, null);
    if(s && s.v === 1 && s.ans && !(s.m >= 2)){
      Object.keys(s.ans).forEach(function(id){ fix(b.by[id], s.ans[id], !!(s.chk && s.chk[id]), s.chk && s.chk[id]); });
      s.m = 2; put('sess.' + b.id, s);
    }
    if(st) put('stat.' + b.id, st);
  }
  var PREF = get(K.pref, null) || {};
  function pref(){
    var d = { mode: 'latihan', n: 50, tp: [], ty: 'all', pool: 'all', sq: 1, so: 1, tm: 1 };
    Object.keys(d).forEach(function(k){ if(PREF[k] === undefined) PREF[k] = d[k]; });
    // topics are picked per bank; the old single list belonged to Blok 2
    if(!PREF.tps || typeof PREF.tps !== 'object') PREF.tps = PREF.tp && PREF.tp.length ? { b2: PREF.tp.slice() } : {};
    return PREF;
  }
  // Mode Her Dini is Latihan over the questions tagged HD only, with its own pick of topics. A bank
  // without such questions has just the two modes, and there the stored choice counts as Latihan.
  function modeOf(bid){ var m = pref().mode, b = B(bid); return m === HD && !(b && b.hd) ? 'latihan' : m; }
  function scopeOf(bid){ var b = B(bid); return modeOf(bid) === HD ? b.q.filter(function(q){ return q.tg.indexOf(HD) >= 0; }) : b.q; }
  function tpKey(bid){ return modeOf(bid) === HD ? bid + '.' + HD : bid; }
  function typesOf(l){ var t = {}; l.forEach(function(q){ t[q.t] = 1; }); return Object.keys(t); }
  function tpOf(bid){
    var l = pref().tps[tpKey(bid)], b = B(bid), have = {}; l = Array.isArray(l) ? l : [];
    if(!b) return l;
    scopeOf(bid).forEach(function(q){ have[q.tp] = 1; });
    return l.filter(function(k){ return b.topics[k] !== undefined && have[k]; });
  }
  function tyOf(bid){ var b = B(bid); return !b || typesOf(scopeOf(bid)).length < 2 ? 'all' : pref().ty; }
  function savePref(){ put(K.pref, PREF); }

  function shuffle(a){ for(var i = a.length - 1; i > 0; i--){ var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  // An answer is the index of the option picked, or for a typed-answer question ("sa") { v: the text
  // typed, s: 1 once the student counted it right themselves }. A typed text that matches a key is
  // right on its own (src/lib/answer.js). A question that asks for every right option (ma) takes
  // the list of options picked, and it is right only when that is exactly the options in a.
  function isOk(q, a){ return a != null && (q.t === 'sa' ? (a.s === 1 || saAuto(q, a)) : q.ma ? maOk(q, a) : q.a.indexOf(a) >= 0); }
  function maOk(q, a){ return Array.isArray(a) && a.length === q.a.length && q.a.every(function(o){ return a.indexOf(o) >= 0; }); }
  // whether option o is among the ones picked
  function picked(q, a, o){ return q.ma ? Array.isArray(a) && a.indexOf(o) >= 0 : a === o; }
  function saAuto(q, a){ return !!(a && answerOk(q.a, a.v)); }
  function saText(a){ return a && typeof a.v === 'string' ? a.v : ''; }
  function fmtT(sec){
    sec = Math.max(0, Math.round(sec));
    var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    return (h ? h + ':' + ('0' + m).slice(-2) : m) + ':' + ('0' + s).slice(-2);
  }
  function fmtDur(sec){
    sec = Math.round(sec); var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60);
    if(h) return h + ' j ' + m + ' mnt'; if(m) return m + ' mnt'; return sec + ' dtk';
  }
  function fmtScore(x){ return (Math.round(x * 10) / 10).toFixed(1).replace('.', ','); }
  var BULAN = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
  function fmtDate(ts){
    var d = new Date(ts);
    return d.getDate() + ' ' + BULAN[d.getMonth()] + ', ' + ('0' + d.getHours()).slice(-2) + '.' + ('0' + d.getMinutes()).slice(-2);
  }
  function plural(n, w){ return n + ' ' + w; }
  // the name of a mode as the screens show it: Latihan, or this kind's timed mode
  function modeHtml(mode){ return kHTML(mode === 'ujian' ? K.sim : 'to.lat'); }
  // the NIM as typed so far, padded with dots to its 14 digits (the access card)
  function nimVal(v){ var d = String(v || '').replace(/\D/g, '').slice(0, 20); return d + '••••••••••••••'.slice(Math.min(d.length, 14)); }

  // view state
  var V = { view: 'home', bid: K.def, rid: null, filter: 'all', open: false };
  var S = null, LAST = null, root = null, bar = null, dlgEl = null, keysOn = false;
  var WIDE = matchMedia('(min-width: 1080px)');

  function depth(){ var s = history.state; return (s && s.ch === chId() && s.d) ? s.d : 0; }
  function go(view, how, extra){
    var st = { ch: chId(), tv: view, d: depth() };
    if(extra) Object.keys(extra).forEach(function(k){ st[k] = extra[k]; });
    if(how === 'push'){ st.d = depth() + 1; hPush(st, '#' + chId()); }
    else if(how === 'replace'){ hRepl(st, '#' + chId()); }
    show(view, st);
  }
  function back(){ if(depth() > 0) history.back(); else closeViaHistory(); }

  // shell
  function mountTo(c){
    CHN = c; V.open = true;
    panel.innerHTML =
      '<div class="p-bar to-bar"><button class="back mag" type="button" id="toBack" data-cur="balik"><b>←</b> <span id="toBackT"' + kAttrs('ch.back') + '>' + kText('ch.back') + '</span></button>' +
      '<div class="to-bar-c" id="toBarC"></div><div class="to-prog" aria-hidden="true"><svg id="toProg" preserveAspectRatio="none"><path class="pg-b"/><path class="pg-f"/></svg></div></div>' +
      '<div class="to-view" id="toView"></div><div class="to-wm" id="toWm" aria-hidden="true" hidden></div><div class="sr" id="toSay" aria-live="polite"></div>';
    root = $('#toView', panel); bar = $('#toBarC', panel);
    $('#toBack', panel).addEventListener('click', onBack);
    root.addEventListener('click', onClick);
    root.addEventListener('keydown', onRadioKey);
    root.addEventListener('submit', onSubmit);
    root.addEventListener('input', onInput);
    bindKeys(true);
    var done = false;
    var first = function(){
      if(done || !V.open || !root) return;
      done = true;
      var st = history.state && history.state.ch === chId() ? history.state : null;
      show(st && st.tv ? st.tv : 'home', st || {});
      returning();
    };
    if(ACC){ first(); return; }
    // the access chunk is usually here already (it starts loading with the curtain)
    var t = setTimeout(first, 900);
    access().then(function(){ clearTimeout(t); if(done){ refreshHome(); returning(); } else first(); }, function(){ clearTimeout(t); first(); });
  }
  // back from a Google redirect: carry on to the bank the student was opening
  function returning(){
    var rb = ACC && ACC.returning; if(!rb || !V.open || !M(rb)) return;
    ACC.returning = null;
    if(V.view === 'home') go('setup', 'push', { b: rb });
  }
  function leave(){
    if(!V.open) return;
    pauseClock(); saveSess(); closeDlg(true); navOpen(false); zoomClose(true);
    gseq++; if(ACC) ACC.release();
    bindKeys(false); V.open = false; root = bar = null;
  }
  function onBack(){
    if(V.view === 'home') closeViaHistory(); else back();
  }

  var BANKV = { setup: 1, run: 1, result: 1, review: 1 };
  function show(view, st){
    if(!root) return;
    st = st || {};
    closeDlg(true); navOpen(false); zoomClose(true);
    if(view !== 'run') pauseClock();
    if(view === 'gate' || BANKV[view]){
      var bid = st.b && M(st.b) ? st.b : V.bid;
      if(!M(bid)) view = 'home';
      else {
        V.bid = bid;
        // a bank view needs its bank open: the gate opens it, or says why it can't
        if(view === 'gate' || !B(bid)){ gate(bid, view === 'gate' ? (BANKV[st.w] ? st.w : 'setup') : view, st); return; }
      }
    }
    gseq++;
    if(view === 'home' && ACC) ACC.release();
    if(view === 'run'){
      S = S && S.blok === V.bid ? S : sessOf(V.bid);
      if(!S){ view = 'setup'; hRepl({ ch: chId(), tv: 'setup', b: V.bid, d: depth() }, '#' + chId()); }
    }
    var res = null;
    if(view === 'result' || view === 'review'){
      var rid = st.rid || V.rid;
      res = (LAST && LAST.id === rid) ? LAST : hist(V.bid).filter(function(r){ return r.id === rid; })[0];
      if(!res){ view = 'setup'; hRepl({ ch: chId(), tv: 'setup', b: V.bid, d: Math.max(0, depth() - 1) }, '#' + chId()); }
      else V.rid = res.id;
    }
    V.view = view;
    panel.classList.toggle('to-running', view === 'run');
    kSet($('#toBackT', panel), view === 'run' ? 'to.exit' : 'ch.back');
    if(view === 'home') vHome();
    else if(view === 'setup') vSetup();
    else if(view === 'run') vRun();
    else if(view === 'result') vResult(res);
    else if(view === 'review') vReview(res);
    wm(view === 'run' || view === 'review');
    panel.scrollTop = 0; curReset();
    enter();
    bindCursor(panel);
    if(view !== 'home'){ try{ root.querySelector('[data-focus]').focus({ preventScroll: true }); }catch(e){} }
  }
  function enter(){ if(!RM && root){ root.classList.remove('enter'); void root.offsetWidth; root.classList.add('enter'); } }
  function pop(st){
    // Back while a picture is open closes the picture and nothing else
    if(zoomEl && !(st && st.zm)){ zoomClose(); return; }
    show(st && st.tv ? st.tv : 'home', st || {});
  }

  function setBar(html){ if(bar) bar.innerHTML = html; }
  function curReset(){ try{ if(cr) cr.classList.remove('big', 'lab'); }catch(e){} }
  function progSet(p){
    var svg = $('#toProg', panel); if(!svg) return;
    var w = Math.max(320, panel.clientWidth || window.innerWidth);
    if(svg.__w !== w){
      svg.__w = w;
      var d = 'M0 7', x = 0, gap = w < 700 ? 120 : 170;
      while(x + gap * 0.55 + 46 <= w){ var b = x + gap * 0.55; d += ' H' + b + ' L' + (b + 4) + ' 5 L' + (b + 8) + ' 7 H' + (b + 13) + ' L' + (b + 15) + ' 9 L' + (b + 18) + ' 0.5 L' + (b + 21) + ' 13 L' + (b + 23) + ' 7 H' + (b + 30) + ' C' + (b + 34) + ' 7 ' + (b + 35) + ' 4.5 ' + (b + 38) + ' 4.5 S' + (b + 42) + ' 7 ' + (b + 46) + ' 7'; x += gap; }
      d += ' H' + w;
      svg.setAttribute('viewBox', '0 0 ' + w + ' 14');
      var ps = svg.querySelectorAll('path'); ps[0].setAttribute('d', d); ps[1].setAttribute('d', d);
      try{ svg.__len = ps[1].getTotalLength(); }catch(e){ svg.__len = w * 1.4; }
      ps[1].style.strokeDasharray = svg.__len + ' ' + svg.__len;
    }
    svg.querySelectorAll('path')[1].style.strokeDashoffset = (svg.__len * (1 - clamp(p, 0, 1))).toFixed(1);
  }

  function heroHtml(c){
    var ttl = c.name.split(' ').map(function(w, k){ return '<span class="w"><i style="--cd:' + (0.14 + k * 0.08) + 's">' + esc(w) + '</i></span>'; }).join(' ');
    return '<div class="p-hero" data-ch="' + esc(c.id) + '"><span class="p-num" aria-hidden="true">' + c.num + '</span>' +
      '<p class="lbl p-rv" style="--pd:.05s">' + esc(c.tag) + '</p><h2 class="p-ttl">' + ttl + '</h2>' +
      '<p class="p-sub p-rv" style="--pd:.35s">' + esc(c.sub) + '</p></div>';
  }
  function blokStats(bid){
    var m = M(bid), b = B(bid); if(!m && !b) return null;
    var st = stats(bid), seen = 0, ok = 0, n = b ? b.q.length : (m.n | 0);
    if(b) b.q.forEach(function(q){ var r = st[q.id]; if(r && r[0]){ seen++; if(r[2]) ok++; } });
    else Object.keys(st).forEach(function(id){ var r = st[id]; if(r && r[0]){ seen++; if(r[2]) ok++; } });
    var h = hist(bid), best = 0; h.forEach(function(r){ if(r.score > best) best = r.score; });
    return { n: n, seen: Math.min(seen, n), ok: Math.min(ok, n), tries: h.length, best: h.length ? best : null, last: h[0] || null };
  }

  function resumeCard(s){
    var b = M(s.blok) || { name: '' }, done = Object.keys(s.ans).length, cur = clamp(s.cur | 0, 0, s.ids.length - 1);
    var tm = s.limit ? kHTML('to.resume.left', { t: fmtT(s.limit - s.used) }) : kHTML('to.resume.run', { t: fmtT(s.used) });
    return '<div class="to-resume p-rv" style="--pd:.3s"><div><p class="lbl">' + kHTML('to.resume.k') + ' · ' + bn(s.blok, b) + '</p>' +
      '<p class="to-rs-t">' + modeHtml(s.mode) + ', ' + kHTML('to.resume.at', { n: cur + 1, total: s.ids.length }) + '</p>' +
      '<p class="to-rs-m">' + kHTML('to.resume.done', { n: done }) + ' · ' + tm + '</p></div>' +
      '<div class="to-rs-b"><button class="to-btn pri" type="button" data-act="resume" data-b="' + s.blok + '" data-cur="lanjut">' + kHTML('to.resume.go') + '</button>' +
      '<button class="to-btn ghost" type="button" data-act="drop" data-b="' + s.blok + '">' + kHTML('to.resume.drop') + '</button></div></div>';
  }

  // A blok's name, title or semester as the page shows it: a page text (to.<blok>.name, .title,
  // .sem) the admin may change. Every place that shows one carries its key, so a change shows
  // everywhere at once (the page texts fill these in as each screen is drawn; src/main.js).
  function bt(bid, f, v){ return '<span data-k="to.' + esc(bid) + '.' + f + '">' + esc(v || '') + '</span>'; }
  // the same as plain text, for a dialog
  function btText(bid, f, v){ var k = 'to.' + bid + '.' + f; return Object.prototype.hasOwnProperty.call(TXT, k) && TXT[k] ? TXT[k] : v; }
  // The blok a bank belongs to, from the digits in its id (o4t2 is Blok 4); the card's place
  // when the id has none.
  function blokNo(bid, k){ var d = String(bid).match(/\d+/); return d ? +d[0] : k + 1; }
  // A bank named the way the page names it. Two banks of this kind with the same name (the
  // Blok 4 OSPE sets) are told apart by their title; a name no other bank has shows alone.
  function twin(bid){ var m = M(bid); return !!(m && m.name) && MAN.banks.some(function(o){ return o && o.id !== bid && o.name === m.name; }); }
  function bn(bid, b){ b = b || M(bid) || { name: '' }; return bt(bid, 'name', b.name) + (twin(bid) ? ' · ' + bt(bid, 'title', b.title) : ''); }
  // the same as plain text, for a dialog
  function bnText(bid, b){ b = b || M(bid) || { name: '' }; return btText(bid, 'name', b.name) + (twin(bid) ? ' · ' + btText(bid, 'title', b.title) : ''); }

  // "Disusun <name>": the word and the name are page texts. The line shows once it has a name
  // (data-empty, kept up to date by the page texts, hides it; src/lib/texts.js).
  function creditHtml(key, name, tag, cls){
    var n = tag === 'p' ? 'b' : 'span';
    return '<' + tag + ' class="' + cls + '" data-opt-line' + (name ? '' : ' data-empty') + '><span data-k="' + key + 'byk">Disusun</span> <' + n + ' data-k="' + key + 'by" data-opt data-ph="nama penyusun">' + esc(name || '') + '</' + n + '></' + tag + '>';
  }
  // a note the admin can add; empty, it does not show. pd: its reveal delay, on a screen that reveals
  function noteHtml(key, what, pd){
    return '<p class="to-note' + (pd ? ' p-rv" style="--pd:' + pd : '') + '" data-k="' + key + '" data-opt data-empty data-ml data-ph="' + esc(what) + ' (kosong = tidak tampil)"></p>';
  }

  // home: pick a blok
  var LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.2"/><path d="M8.5 10.5V7.8a3.5 3.5 0 0 1 7 0v2.7"/></svg>';
  function acctHtml(){
    var a = ACC ? ACC.account() : null, nm = a ? (a.who ? a.who.name : a.email) : '';
    if(nm) return '<div class="to-acct p-rv" id="toAcct" tabindex="-1" style="--pd:.38s"><span class="to-av" aria-hidden="true">' + esc(nm.charAt(0).toUpperCase()) + '</span>' +
      '<p>' + kHTML('to.acct.in', { name: nm }) + (a.who ? '' : kHTML('to.acct.nonim', null, 'small')) + '</p><button class="to-link2" type="button" data-act="gout">' + kHTML('to.acct.out') + '</button></div>';
    return '<div class="to-acct out p-rv" id="toAcct" tabindex="-1" style="--pd:.38s"><span class="to-av" aria-hidden="true">' + LOCK + '</span>' + kHTML('to.acct', null, 'p') + '</div>';
  }
  function vHome(){
    var c = BY[chId()] || CHN, i = CH.indexOf(c), nx = CH[(i + 1) % CH.length], ids = bloks();
    setBar(kHTML('ch.crumb', { n: c.num, total: TOTAL }, 'span', 'p-crumb')); progSet(0);
    // an unfinished session shows only while this account may still open its bank
    var live = null;
    ids.forEach(function(bid){ if(!live && M(bid) && ACC && ACC.has(bid)) live = sessRaw(bid); });
    // Every text on a card is a page text (to.<blok>.*), changed from the card's own form in the
    // editor; the credit line shows once it has a name.
    var cards = ids.map(function(bid, k){
      var m = M(bid), n = blokNo(bid, k), key = 'to.' + bid + '.';
      if(!m) return '<button class="to-blk off" type="button" data-act="soon" data-b="' + esc(bid) + '" data-n="' + n + '" aria-disabled="true">' +
        '<span class="to-bn" aria-hidden="true">0' + n + '</span><span class="to-bt" data-k="' + key + 'name">Blok ' + n + '</span>' +
        '<span class="to-bs" data-k="' + key + 'soon">Soalnya belum masuk</span>' + creditHtml(key, '', 'span', 'to-bby') +
        '<span class="to-bx" data-k="' + key + 'badge">Segera</span></button>';
      var s = blokStats(bid), pct = s.n ? Math.round(s.seen / s.n * 100) : 0, open = !!(ACC && ACC.has(bid));
      return '<button class="to-blk on" type="button" data-act="blok" data-b="' + esc(bid) + '" data-cur="buka">' +
        '<span class="to-bn" aria-hidden="true">0' + n + '</span><span class="to-bt"><span data-k="' + key + 'name">' + esc(m.name) + '</span>' + (m.new ? kHTML('to.card.new', null, 'span', 'to-nb') : '') + '</span>' +
        '<span class="to-bs" data-k="' + key + 'title">' + esc(m.title) + '</span>' +
        '<span class="to-bm">' + kHTML('to.card.meta', { n: s.n, tp: m.topics | 0 }) + ' · <span data-k="' + key + 'sem">' + esc(m.sem) + '</span></span>' +
        creditHtml(key, m.by, 'span', 'to-bby') +
        '<span class="to-bp" aria-hidden="true"><i style="width:' + pct + '%"></i></span>' +
        '<span class="to-bq">' + (s.seen ? kHTML('to.card.done', { seen: s.seen, n: s.n }) + (s.best != null ? ' · ' + kHTML('to.card.best', { score: fmtScore(s.best) }) : '') : kHTML('to.card.never')) + '</span>' +
        '<span class="to-bgo">' + (open ? '' : '<span class="to-lk">' + LOCK + '<span class="sr">Perlu masuk. </span></span>') + kHTML('to.card.open') + ' <b>→</b></span></button>';
    }).join('');
    root.innerHTML = '<div class="p-wrap to-wrap">' + heroHtml(c) + acctHtml() + (live ? resumeCard(live) : '') +
      '<div class="to-bloks' + (ids.length === 4 ? ' n4' : '') + ' p-rv" style="--pd:.42s">' + cards + '</div>' +
      noteHtml(K.note, K.noteWhat, '.46s') +
      (LS ? '<p class="to-priv p-rv" style="--pd:.5s"' + kAttrs('to.priv') + '>' + kText('to.priv') + '</p>' :
        '<p class="to-priv p-rv" style="--pd:.5s"' + kAttrs('to.privoff') + '>' + kText('to.privoff') + '</p>') +
      '<div class="p-next p-rv" style="--pd:.55s"><span class="lbl">' + c.num + ' / ' + TOTAL + '</span>' +
      '<button class="nextb" type="button" data-act="next" data-next="' + nx.id + '" data-cur="lanjut">' + kHTML('ch.next', null, 'span', 'lbl') + '<strong>' + esc(nx.name) + ' →</strong></button></div></div>';
  }
  function refreshHome(){
    if(!root || V.view !== 'home') return;
    var y = panel.scrollTop; vHome(); panel.scrollTop = y; bindCursor(panel);
  }

  // setup
  function chip(act, val, on, label, extra){ return '<button class="to-chip' + (on ? ' on' : '') + '" type="button" data-act="' + act + '" data-v="' + esc(val) + '" aria-pressed="' + (on ? 'true' : 'false') + '"' + (extra || '') + '>' + label + '</button>'; }
  // label: the page-text key of the switch; sub: its second line, as html (a <small>)
  function sw(act, on, label, sub){
    return '<button class="to-sw" type="button" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" data-act="' + act + '"><span class="to-sw-t">' + kHTML(label) + (sub || '') + '</span><i aria-hidden="true"></i></button>';
  }
  function poolCount(bid, pool){
    var st = stats(bid), sr = {}; stars(bid).forEach(function(id){ sr[id] = 1; });
    return scopeOf(bid).filter(function(q){ var r = st[q.id]; if(pool === 'new') return !r || !r[0]; if(pool === 'wrong') return r && r[0] && !r[2]; if(pool === 'star') return !!sr[q.id]; return true; }).length;
  }
  function candidates(bid){
    var P = pref(), st = stats(bid), sr = {}, tp = tpOf(bid), ty = tyOf(bid); stars(bid).forEach(function(id){ sr[id] = 1; });
    return scopeOf(bid).filter(function(q){
      if(tp.length && tp.indexOf(q.tp) < 0) return false;
      if(ty !== 'all' && q.t !== ty) return false;
      var r = st[q.id];
      if(P.pool === 'new') return !r || !r[0];
      if(P.pool === 'wrong') return !!(r && r[0] && !r[2]);
      if(P.pool === 'star') return !!sr[q.id];
      return true;
    }).map(function(q){ return q.id; });
  }
  function planN(avail){ var P = pref(); return P.n === 0 ? avail : Math.min(P.n, avail); }
  function vSetup(){
    var b = B(V.bid), P = pref(), s = blokStats(V.bid), live = sessOf(V.bid), h = hist(V.bid), tp = tpOf(V.bid), ty = tyOf(V.bid), mode = modeOf(V.bid);
    var key = 'to.' + V.bid + '.';
    setBar('<span class="p-crumb">' + kHTML(K.crumb) + ' · ' + bn(V.bid, b) + '</span>'); progSet(0);
    var tpCount = {}, tyCount = {}; scopeOf(V.bid).forEach(function(q){ tpCount[q.tp] = (tpCount[q.tp] || 0) + 1; tyCount[q.t] = (tyCount[q.t] || 0) + 1; });
    // a filter that would match nothing in this bank is not offered
    var tpKeys = Object.keys(b.topics).filter(function(k){ return tpCount[k]; }), nTypes = Object.keys(tyCount).length;
    var avail = candidates(V.bid).length, n = planN(avail);
    var tps = chip('tp', '*', !tp.length, kHTML('to.f.alltp')) + tpKeys.map(function(k){
      return chip('tp', k, tp.indexOf(k) >= 0, esc(b.topics[k]) + ' <em>' + tpCount[k] + '</em>');
    }).join('');
    var tys = chip('ty', 'all', ty === 'all', kHTML('to.f.all')) + ['mc', 'tf', 'sa'].map(function(t){
      return tyCount[t] ? chip('ty', t, ty === t, kHTML('to.qt.' + t) + ' <em>' + tyCount[t] + '</em>') : '';
    }).join('');
    var pools = ['all', 'new', 'wrong', 'star'].map(function(p){
      var c = poolCount(V.bid, p); return chip('pool', p, P.pool === p, kHTML('to.pool.' + p) + ' <em>' + c + '</em>');
    }).join('');
    var ns = [25, 50, 100, 0].map(function(x){ return chip('n', x, P.n === x, x ? String(x) : kHTML('to.f.all')); }).join('');
    var mins = Math.round(n * 60 / 60);
    var hl = '';
    if(h.length){
      var pts = h.slice(0, 12).reverse();
      var spark = '';
      if(pts.length > 1){
        var W = 240, Hh = 56, xs = pts.map(function(r, k){ return (k / (pts.length - 1)) * (W - 12) + 6; }), ys = pts.map(function(r){ return Hh - 6 - r.score / 100 * (Hh - 12); });
        spark = '<svg class="to-spark" viewBox="0 0 ' + W + ' ' + Hh + '" aria-hidden="true"><path class="to-sp-g" d="M6 ' + (Hh - 6) + ' H' + (W - 6) + '"/>' +
          '<polyline points="' + xs.map(function(x, k){ return x.toFixed(1) + ',' + ys[k].toFixed(1); }).join(' ') + '"/>' +
          xs.map(function(x, k){ return '<circle cx="' + x.toFixed(1) + '" cy="' + ys[k].toFixed(1) + '" r="' + (k === xs.length - 1 ? 3.5 : 2.2) + '"/>'; }).join('') + '</svg>';
      }
      hl = '<section class="to-sec to-hist p-rv" style="--pd:.2s"><div class="to-sec-h">' + kHTML('to.sec.hist', null, 'h3') + kHTML('to.hist.n', { n: h.length }, 'span', 'lbl') + '</div>' + spark +
        '<ol class="to-hl">' + h.map(function(r){
          return '<li><button type="button" class="to-hr" data-act="hist" data-rid="' + r.id + '"><span class="to-hr-s">' + fmtScore(r.score) + '</span>' +
            '<span class="to-hr-m"><b>' + modeHtml(r.mode) + ' · ' + kHTML('to.hist.ok', { ok: r.benar, n: r.n }) + '</b><small>' + fmtDate(r.at) + ' · ' + fmtDur(r.used) + (r.label ? ' · ' + esc(r.label) : '') + '</small></span><span class="to-hr-a" aria-hidden="true">→</span></button></li>';
        }).join('') + '</ol></section>';
    }
    var sec = function(k, extra){ return '<div class="to-sec-h">' + kHTML(k, null, 'h3') + (extra || '') + '</div>'; };
    root.innerHTML = '<div class="p-wrap to-wrap to-setup">' +
      '<div class="to-head"><p class="lbl"><span data-k="' + key + 'name">' + esc(b.name) + '</span> · <span data-k="' + key + 'sem">' + esc(b.sem) + '</span></p>' +
        '<h2 class="to-h" tabindex="-1" data-focus><span data-k="' + key + 'title">' + esc(b.title) + '</span></h2>' +
        creditHtml(key, b.credit, 'p', 'to-by') + noteHtml(key + 'note', 'Catatan buat ' + b.name) +
        '<div class="to-kpis"><div><b>' + s.n + '</b>' + kHTML('to.kpi.total') + '</div><div><b>' + s.seen + '</b>' + kHTML('to.kpi.seen') + '</div>' +
        '<div><b>' + s.ok + '</b>' + kHTML('to.kpi.ok') + '</div><div><b>' + (s.best != null ? fmtScore(s.best) : '-') + '</b>' + kHTML('to.kpi.best') + '</div></div></div>' +
      (live ? resumeCard(live) : '') +
      '<section class="to-sec">' + sec('to.sec.mode') + '<div class="to-modes' + (b.hd ? ' three' : '') + '" role="radiogroup" aria-label="Mode try out">' +
        '<button class="to-mode" type="button" role="radio" aria-checked="' + (mode === 'latihan') + '" data-act="mode" data-v="latihan">' + kHTML('to.lat', null, 'b') + kHTML('to.lat.d') + '</button>' +
        '<button class="to-mode" type="button" role="radio" aria-checked="' + (mode === 'ujian') + '" data-act="mode" data-v="ujian">' + kHTML(K.sim, null, 'b') + kHTML('to.sim.d') + '</button>' +
        (b.hd ? '<button class="to-mode" type="button" role="radio" aria-checked="' + (mode === HD) + '" data-act="mode" data-v="' + HD + '">' + kHTML('to.hd', null, 'b') + kHTML('to.hd.d', { n: b.hd }) + '</button>' : '') +
      '</div></section>' +
      (tpKeys.length > 1 ? '<section class="to-sec">' + sec('to.sec.topic') + '<div class="to-chips">' + tps + '</div></section>' : '') +
      (nTypes > 1 ? '<section class="to-sec">' + sec('to.sec.type') + '<div class="to-chips">' + tys + '</div></section>' : '') +
      '<section class="to-sec">' + sec('to.sec.pool') + '<div class="to-chips">' + pools + '</div></section>' +
      '<section class="to-sec">' + sec('to.sec.n', kHTML('to.avail', { n: avail }, 'span', 'lbl')) + '<div class="to-chips">' + ns + '</div></section>' +
      '<section class="to-sec">' + sec('to.sec.set') + '<div class="to-sws">' +
        sw('sq', P.sq, 'to.sw.sq') + sw('so', P.so, 'to.sw.so', kHTML('to.sw.so.d', null, 'small')) +
        (mode === 'ujian' ? sw('tm', P.tm, 'to.sw.tm', n ? kHTML('to.sw.tm.d', { dur: fmtDur(mins * 60), n: n }, 'small') : '') : '') + '</div></section>' +
      '<div class="to-go"><button class="to-start" type="button" data-act="start" data-cur="mulai"' + (n ? '' : ' disabled') + '>' +
        (n ? kHTML(mode === 'ujian' ? 'to.start.sim' : mode === HD ? 'to.start.hd' : 'to.start.lat', { n: n }) : kHTML('to.start.none')) + ' <b aria-hidden="true">→</b></button>' +
        (n ? '' : kHTML('to.start.hint', null, 'p', 'to-hint')) + '</div>' +
      hl + refsHtml(b) +
      '<div class="to-foot-links"><button type="button" class="to-link" data-act="reset">' + kHTML('to.reset') + ' ' + bn(V.bid, b) + '</button></div>' +
    '</div>';
  }

  function refsHtml(b){
    var l = (Array.isArray(b.refs) ? b.refs : []).filter(function(x){ return x && typeof x.name === 'string' && x.name.trim(); });
    if(!l.length) return '';
    return '<section class="to-sec"><details class="to-refs"><summary>' + kHTML('to.refs') + '<em>' + l.length + '</em></summary><ol class="to-refl">' + l.map(function(x){
      var u = null; try{ u = new URL(x.url); }catch(e){ u = null; }
      // only https links; anything else is shown as plain text
      if(u && u.protocol === 'https:') return '<li><a href="' + esc(u.href) + '" target="_blank" rel="noopener noreferrer"><span>' + esc(x.name) + '</span>' +
        '<small>' + esc(u.hostname.replace(/^www\./, '')) + ' <i aria-hidden="true">↗</i><span class="sr"> (tab baru)</span></small></a></li>';
      return '<li><span>' + esc(x.name) + '</span></li>';
    }).join('') + '</ol></details></section>';
  }

  function start(ids, mode, label){
    var b = B(V.bid), P = pref(), perm = {};
    ids = ids.slice();
    if(P.sq) shuffle(ids);
    ids.forEach(function(id){
      var q = b.by[id];
      if(P.so && q.t === 'mc' && !q.ns){ var p = q.o.map(function(x, k){ return k; }); shuffle(p); perm[id] = p; }
    });
    S = { v: 1, m: 2, id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), blok: V.bid, mode: mode, ids: ids, perm: perm,
      ans: {}, chk: {}, flag: {}, cur: 0, limit: (mode === 'ujian' && P.tm) ? ids.length * 60 : 0, used: 0, t0: Date.now(), label: label || '', w5: 0, w1: 0 };
    saveSess();
    if(V.view === 'setup') go('run', 'push');
    else go('run', 'replace');
  }
  function startFromSetup(){
    var P = pref(), b = B(V.bid), ids = candidates(V.bid), tp = tpOf(V.bid), ty = tyOf(V.bid), mode = modeOf(V.bid);
    if(!ids.length) return;
    shuffle(ids);
    ids = ids.slice(0, planN(ids.length));
    ids.sort(function(x, y){ return b.by[x].i - b.by[y].i; });
    // the session's label in the history, made of the filters it started with; a Her Dini run is
    // a Latihan run that says so in its label
    var parts = mode === HD ? [tx('to.lb.hd')] : [];
    if(tp.length === 1) parts.push(b.topics[tp[0]]); else if(tp.length) parts.push(tx('to.lb.tps', { n: tp.length }));
    if(ty !== 'all') parts.push(tx(ty === 'mc' ? 'to.lb.mc' : ty === 'sa' ? 'to.lb.sa' : 'to.lb.tf'));
    if(P.pool !== 'all' && copyEntry('to.lb.' + P.pool)) parts.push(tx('to.lb.' + P.pool));
    var go2 = function(){ start(ids, mode === 'ujian' ? 'ujian' : 'latihan', parts.join(', ')); };
    if(sessOf(V.bid)) confirmBox({ title: 'to.dlg.swap.h', body: 'to.dlg.swap.p', ok: 'to.dlg.swap.ok', danger: true }, function(){ del('sess.' + V.bid); S = null; go2(); });
    else go2();
  }
  function saveSess(){ if(S) put('sess.' + S.blok, S); }

  // run
  var clk = { on: false, last: 0, iv: 0, n: 0 }, paused = false;
  function startClock(){
    if(clk.on || !S || V.view !== 'run' || paused || document.hidden) return;
    clk.on = true; clk.last = performance.now(); clk.iv = setInterval(tick, 250);
  }
  function stopClock(){ clk.on = false; clearInterval(clk.iv); clk.iv = 0; }
  function pauseClock(){
    if(!clk.on) return;
    var dt = (performance.now() - clk.last) / 1000;
    stopClock();
    if(S){ if(dt > 0 && dt <= 5) S.used += dt; if(S.limit && S.used > S.limit) S.used = S.limit; saveSess(); }
  }
  function tick(){
    if(!clk.on || !S) return;
    var now = performance.now(), dt = (now - clk.last) / 1000; clk.last = now;
    if(dt > 5) dt = 0.25;
    S.used += dt; drawClock();
    if(S.limit){
      var left = S.limit - S.used;
      if(left <= 300 && !S.w5 && S.limit > 600){ S.w5 = 1; toast(tx('to.toast.w5')); }
      if(left <= 60 && !S.w1 && S.limit > 120){ S.w1 = 1; toast(tx('to.toast.w1')); }
      if(left <= 0){ S.used = S.limit; stopClock(); finish(true); return; }
    }
    if(++clk.n % 20 === 0) saveSess();
  }
  function drawClock(){
    var el = $('#toTm', panel); if(!el || !S) return;
    var t = S.limit ? S.limit - S.used : S.used, txt = fmtT(t);
    if(el.__t !== txt){ el.__t = txt; el.textContent = txt; }
    if(S.limit){ var left = S.limit - S.used; el.classList.toggle('warn', left <= 300 && left > 60); el.classList.toggle('crit', left <= 60); }
  }
  document.addEventListener('visibilitychange', function(){ if(document.hidden) pauseClock(); else if(V.open && V.view === 'run') startClock(); });
  window.addEventListener('pagehide', function(){ pauseClock(); saveSess(); });

  function vRun(){
    var b = B(S.blok);
    paused = false;
    setBar('<div class="to-run-h"><span class="to-cnt" id="toCnt"></span>' +
      '<span class="to-tm' + (S.limit ? '' : ' up') + '" id="toTm" aria-label="' + (S.limit ? 'Sisa waktu' : 'Waktu berjalan') + '"></span>' +
      (S.mode === 'ujian' ? '<button class="to-ib" type="button" data-act="pause" aria-label="Jeda"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg></button>' : '') +
      '<button class="to-ib to-navb" type="button" data-act="nav" aria-label="Daftar soal" aria-haspopup="dialog"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="6" height="6" rx="1.2"/><rect x="14" y="4" width="6" height="6" rx="1.2"/><rect x="4" y="14" width="6" height="6" rx="1.2"/><rect x="14" y="14" width="6" height="6" rx="1.2"/></svg></button></div>');
    $('#toBarC', panel).onclick = onClick;
    root.innerHTML = '<div class="to-run">' +
      '<div class="to-main"><article class="to-q" id="toQ" aria-live="off"></article>' +
        '<div class="to-foot" id="toFoot"></div>' +
        (FINE ? '<p class="to-keys" id="toKeys" aria-hidden="true"></p>' : '') +
      '</div>' +
      '<div class="to-nav" id="toNav" role="region" aria-label="Daftar soal"></div>' +
      '<div class="to-scrim" id="toScrim" data-act="navx"></div>' +
      '<div class="to-live sr" id="toLive" aria-live="polite"></div>' +
    '</div>';
    buildNav(); renderQ(false); startClock(); drawClock();
    var qEl = $('#toQ', panel), sx = 0, sy = 0, st0 = 0, sp = null;
    // a swipe moves to the next or previous question, but not one that starts in the answer box
    qEl.addEventListener('pointerdown', function(e){ if(e.pointerType !== 'touch') return; if(e.target.closest && e.target.closest('.to-sai')){ sp = null; return; } sp = e.pointerId; sx = e.clientX; sy = e.clientY; st0 = performance.now(); }, { passive: true });
    qEl.addEventListener('pointerup', function(e){
      if(e.pointerId !== sp) return; sp = null;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if(Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.8 && performance.now() - st0 < 700){ if(dx < 0) nav(1); else nav(-1); }
    }, { passive: true });
    qEl.addEventListener('pointercancel', function(){ sp = null; });
    // the answer box is drawn again when it is checked or counted right, so its typing is caught here
    qEl.addEventListener('input', function(e){ if(e.target.id === 'toSa') saInput(e); });
    qEl.addEventListener('keydown', function(e){ if(e.target.id === 'toSa') saKey(e); });
    qEl.addEventListener('beforeinput', function(e){ if(e.target.id === 'toSa') saBefore(e); });
    qEl.addEventListener('focusin', function(e){ if(e.target.id === 'toSa') setTimeout(saReveal, 350); });
    qEl.addEventListener('focusout', function(e){ if(e.target.id === 'toSa') setTimeout(saReveal, 400); });
    // the button under the box leaves the focus (and the keyboard) where it is until it acts
    qEl.addEventListener('mousedown', function(e){ if(e.target.closest && e.target.closest('[data-act="sago"]')) e.preventDefault(); });
    if(!vvOn && window.visualViewport){ vvOn = true; window.visualViewport.addEventListener('resize', function(){ requestAnimationFrame(saReveal); }); }
  }
  function qOrder(id){ var q = B(S.blok).by[id]; return S.perm[id] || (q.o || []).map(function(x, k){ return k; }); }
  function keyOf(q, d){ return q.t === 'tf' ? TFK[d] : MCK[d]; }
  // The options: radio buttons, or checkboxes on a question that asks for every right option (ma).
  // There, once checked, a right option the student left out is drawn dashed ("miss").
  function optsHtml(q, order, chosen, reveal, name){
    var ma = !!q.ma, cls0 = 'to-opts' + (q.t === 'tf' ? ' tf' : '') + (ma ? ' ma' : '');
    if(name === 'none') return '<ul class="' + cls0 + '" aria-label="Pilihan jawaban">' + order.map(function(o, d){
      var ok = q.a.indexOf(o) >= 0, pick = picked(q, chosen, o), cls = 'to-o' + (ok ? ' ok' + (ma && !pick && chosen != null ? ' miss' : '') : pick ? ' no' : ' dim');
      var sr = ok && pick ? ' (jawabanmu, benar)' : ok ? ' (jawaban benar)' : pick ? ' (jawabanmu)' : '';
      return '<li class="' + cls + '"><span class="to-k" aria-hidden="true">' + keyOf(q, d) + '</span><span class="to-ot">' + esc(q.o[o]) + '<span class="sr">' + sr + '</span></span>' +
        (ok ? '<span class="to-mk" aria-hidden="true">✓</span>' : pick ? '<span class="to-mk" aria-hidden="true">✕</span>' : '') + '</li>';
    }).join('') + '</ul>';
    return '<div class="' + cls0 + '" role="' + (ma ? 'group' : 'radiogroup') + '" aria-label="' + (ma ? 'Pilihan jawaban, pilih semua yang benar' : 'Pilihan jawaban') + '">' + order.map(function(o, d){
      var cls = 'to-o', pick = picked(q, chosen, o), mark = '';
      if(pick) cls += ' pick';
      if(reveal){ if(q.a.indexOf(o) >= 0){ cls += ' ok' + (ma && !pick ? ' miss' : ''); mark = '✓'; } else if(pick){ cls += ' no'; mark = '✕'; } else cls += ' dim'; }
      return '<button class="' + cls + '" type="button" role="' + (ma ? 'checkbox' : 'radio') + '" aria-checked="' + (pick ? 'true' : 'false') + '"' + (reveal ? ' aria-disabled="true"' : '') +
        ' tabindex="' + ((ma || pick || (chosen == null && d === 0)) ? '0' : '-1') + '" data-act="' + (name || 'pick') + '" data-o="' + o + '">' +
        '<span class="to-k" aria-hidden="true">' + keyOf(q, d) + '</span><span class="to-ot">' + esc(q.o[o]) + '</span>' + (mark ? '<span class="to-mk" aria-hidden="true">' + mark + '</span>' : '') + '</button>';
    }).join('') + '</div>';
  }
  // A typed-answer question: the box to type in, read-only once checked, green or red by then. Until
  // then a line under the box says what does not count when answers are compared, next to a button
  // that does what Enter does: on a phone the keyboard covers the footer (with a mouse, the footer
  // is there and the button is not shown).
  function saHtml(q, a, chk){
    var cls = 'to-sa' + (chk ? (isOk(q, a) ? ' ok' : ' no') : ''), lat = !!S && S.mode === 'latihan';
    var bar = chk ? '' : '<div class="to-sa-bar"><p class="to-sa-tip" id="toSaTip"' + kAttrs('to.sa.tip') + '>' + kText('to.sa.tip') + '</p>' +
      '<button class="to-btn line to-sa-go" type="button" data-act="sago"' + (lat && a == null ? ' disabled' : '') + '>' +
      kHTML(lat ? 'to.sa.go' : S && S.cur === S.ids.length - 1 ? 'to.sa.fin' : 'to.sa.next') + '</button></div>';
    return '<div class="' + cls + '"><label class="to-sa-l" for="toSa"' + kAttrs('to.sa.l') + '>' + kText('to.sa.l') + '</label>' +
      '<textarea class="to-sai" id="toSa" rows="2" maxlength="300" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="' + (lat ? 'done' : 'next') + '"' +
      kAttr('kp', 'to.sa.ph') + (chk ? ' readonly' : ' aria-describedby="toSaTip"') + '>' + esc(saText(a)) + '</textarea>' + bar + '</div>';
  }
  // On a phone the keyboard covers the lower part of the screen. While it is up over the answer
  // box, the question gets as much room below it as the keyboard takes, so the line under the box
  // (with its button) can always be scrolled above the keyboard, and it is, as long as the top of
  // the box stays in view.
  var vvOn = false;
  function saKb(px){
    var q = $('#toQ', panel), v = px ? px + 'px' : '';
    if(q && q.style.marginBottom !== v) q.style.marginBottom = v;
  }
  function saReveal(){
    var ta = document.activeElement, vv = window.visualViewport;
    var bar = TOUCH && vv && ta && ta.id === 'toSa' && panel.contains(ta) && $('#toQ .to-sa-bar', panel);
    if(!bar){ saKb(0); return; }
    var low = vv.offsetTop + vv.height, kb = Math.round(window.innerHeight - low);
    saKb(kb > 80 ? kb : 0);
    var over = bar.getBoundingClientRect().bottom - (low - 12), room = ta.getBoundingClientRect().top - vv.offsetTop - 12;
    if(over > 0 && room > 0) panel.scrollBy(0, Math.min(over, room));
  }
  // the box grows with what is typed in it, up to the CSS max-height
  function saFit(){
    var ta = $('#toSa', panel); if(!ta) return;
    ta.style.height = 'auto';
    var cs = getComputedStyle(ta), h = ta.scrollHeight + (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
    ta.style.height = Math.ceil(h) + 'px';
  }
  // What a typed answer that does not match has in common with the key (src/lib/answer.js), as
  // lines for the feedback box, or as sentences for a screen reader (say).
  var KINDN = { os: 'os', m: 'musculus', n: 'nervus', a: 'arteria', v: 'vena', regio: 'regio' };
  function hintLines(h){
    if(!h) return [];
    var l = [];
    if(h.n > 1 && h.got < h.n) l.push(['to.sa.cmp.n', { got: h.got, n: h.n }]);
    if(h.near.length) l.push(['to.sa.cmp.near', { a: h.near.map(function(p){ return p[0] + ' \u2192 ' + p[1]; }).join(', ') }]);
    if(h.miss.length) l.push(['to.sa.cmp.miss', { a: h.miss.join(', ') }]);
    if(h.extra.length) l.push(['to.sa.cmp.extra', { a: h.extra.join(', ') }]);
    if(h.kind) l.push(['to.sa.cmp.kind', { t: KINDN[h.kind[0]] || h.kind[0], k: KINDN[h.kind[1]] || h.kind[1] }]);
    return l;
  }
  function saHints(q, a){ return a && a.s !== 1 && !saAuto(q, a) ? hintLines(answerHints(q.a, saText(a))) : []; }
  // the feedback on a typed answer: the key, and when the text does not match it, a button to count
  // the answer right after all (rid: the question's id, on the review screen)
  function fbSa(q, a, blank, bid, rid){
    var auto = saAuto(q, a), self = !auto && !!a && a.s === 1, ok = auto || self;
    var v = kHTML(blank ? 'to.fb.blank' : auto ? 'to.fb.ok' : self ? 'to.fb.self' : 'to.fb.sano', null, 'b') + ' ';
    var own = !blank && !auto ? '<p class="to-sa-own">' + kHTML(self ? 'to.sa.selfd' : 'to.sa.ask') + ' <button class="to-btn line to-sa-b" type="button" data-act="' + (rid ? 'rself' : 'self') + '"' +
      (rid ? ' data-id="' + esc(rid) + '"' : '') + '>' + kHTML(self ? 'to.sa.undo' : 'to.sa.self') + '</button></p>' : '';
    var hl = blank ? [] : saHints(q, a);
    var cmp = hl.length ? '<ul class="to-cmp">' + hl.map(function(x){ return kHTML(x[0], x[1], 'li'); }).join('') + '</ul>' : '';
    return '<div class="to-fb ' + (ok ? 'ok' : 'no') + '"><p class="to-vd">' + v + kHTML(q.a.length > 1 ? 'to.fb.ans2' : 'to.fb.ans', { a: q.a.join(' / ') }) + '</p>' + cmp + own +
      (q.e ? '<p class="to-ex">' + esc(q.e) + '</p>' : '') + figsHtml(bid, q, 'ei') + (q.n ? '<p class="to-nt">' + kHTML('to.fb.note') + esc(q.n) + '</p>' : '') + '</div>';
  }
  function fbHtml(q, order, chosen, blank, bid, rid){
    if(q.t === 'sa') return fbSa(q, chosen, blank, bid, rid);
    // more than one key: any one of them counts, or on a question that asks for every right option
    // (ma) they are the answer together, named in the order they show
    var ka = q.ma ? q.a.slice().sort(function(x, y){ return order.indexOf(x) - order.indexOf(y); }) : q.a;
    var ok = isOk(q, chosen), keys = ka.map(function(o){ var d = order.indexOf(o); return (q.t === 'tf' ? '' : keyOf(q, d) + '. ') + q.o[o]; });
    var v = kHTML(blank ? 'to.fb.blank' : (ok ? 'to.fb.ok' : 'to.fb.no'), null, 'b') + ' ';
    return '<div class="to-fb ' + (ok ? 'ok' : 'no') + '"><p class="to-vd">' + v + kHTML(q.a.length > 1 && !q.ma ? 'to.fb.ans2' : 'to.fb.ans', { a: keys.join(q.ma ? ' · ' : ' / ') }) + '</p>' +
      (q.e ? '<p class="to-ex">' + esc(q.e) + '</p>' : '') + figsHtml(bid, q, 'ei') + (q.n ? '<p class="to-nt">' + kHTML('to.fb.note') + esc(q.n) + '</p>' : '') + '</div>';
  }
  // the line above the options of a question that asks for every right option
  function maHint(q){ return q.ma ? kHTML('to.ma.hint', null, 'p', 'to-ma') : ''; }
  // a question's own tags, such as Soal Herdini, named as its bank names them
  function tagsHtml(b, q){ return q.tg.map(function(k){ return '<span class="to-tag' + (k === HD ? ' hd' : '') + '">' + esc(b.tags[k]) + '</span>'; }).join(''); }
  function renderQ(focus){
    var b = B(S.blok), i = S.cur, id = S.ids[i], q = b.by[id], order = qOrder(id), a = S.ans[id];
    var chk = S.mode === 'latihan' && !!S.chk[id], st = stars(S.blok), starred = st.indexOf(id) >= 0;
    var qEl = $('#toQ', panel);
    qEl.innerHTML = '<div class="to-qm"><span class="to-tag">' + esc(b.topics[q.tp]) + '</span>' + tagsHtml(b, q) + kHTML(q.t === 'tf' ? 'to.qt.tf' : q.t === 'sa' ? 'to.qt.sa' : 'to.qt.mc', null, 'span', 'to-tag dim') +
      '<span class="to-qa"><button class="to-ib sm' + (S.flag[id] ? ' on-f' : '') + '" type="button" data-act="flag" aria-pressed="' + (!!S.flag[id]) + '"' + kAttr('kt', 'to.run.flag.t') + '><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V4M6 4h10l-2 4 2 4H6"/></svg>' + kHTML('to.run.flag') + '</button>' +
      '<button class="to-ib sm' + (starred ? ' on-s' : '') + '" type="button" data-act="star" aria-pressed="' + starred + '"' + kAttr('kt', 'to.run.star.t') + '><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>' + kHTML('to.run.star') + '</button></span></div>' +
      kHTML('to.run.no', { n: i + 1, total: S.ids.length }, 'p', 'lbl to-no') +
      '<h3 class="to-qt" id="toQt" tabindex="-1" data-focus>' + esc(q.q) + '</h3>' + figsHtml(S.blok, q, 'img') + maHint(q) +
      (q.t === 'sa' ? saHtml(q, a, chk) : optsHtml(q, order, a, chk)) +
      '<div class="to-fbw" id="toFb">' + (chk ? fbHtml(q, order, a, false, S.blok) : '') + '</div>' +
      '<div class="to-pause" id="toPause" hidden>' + kHTML('to.pause.k', null, 'p', 'lbl') + kHTML('to.pause.t', null, 'p', 'to-pz-t') + '<button class="to-btn pri" type="button" data-act="unpause">' + kHTML('to.pause.go') + '</button></div>';
    $('#toCnt', panel).innerHTML = (i + 1) + '<small>/' + S.ids.length + '</small>';
    progSet(Object.keys(S.ans).length / S.ids.length);
    renderFoot(); navSync(); hydrate(qEl);
    if(q.t === 'sa') saFit();
    var kh = $('#toKeys', panel); if(kh) kh.innerHTML = (q.t === 'tf' ? '<kbd>B</kbd> / <kbd>S</kbd> ' + kHTML('to.keys.pick') : q.t === 'sa' ? kHTML('to.keys.type') : (order.length > 5 ? '<kbd>1</kbd>-<kbd>' + order.length + '</kbd> ' : '<kbd>A</kbd>-<kbd>' + MCK[order.length - 1] + '</kbd> ') + kHTML('to.keys.pick')) + ' · <kbd>Enter</kbd> ' + kHTML(S.mode === 'latihan' ? 'to.keys.chk' : 'to.keys.next') + ' · <kbd>←</kbd> <kbd>→</kbd> ' + kHTML('to.keys.move') + ' · <kbd>F</kbd> ' + kHTML('to.keys.flag');
    if(focus){ try{ $('#toQt', panel).focus({ preventScroll: true }); }catch(e){} }
    curReset(); bindCursor(panel);
  }
  function renderFoot(){
    var id = S.ids[S.cur], chk = S.mode === 'latihan' && !!S.chk[id], a = S.ans[id], last = S.cur === S.ids.length - 1, main;
    if(S.mode === 'latihan' && !chk) main = '<button class="to-btn pri" type="button" data-act="check"' + (a == null ? ' disabled' : '') + '>' + kHTML('to.run.check') + '</button>';
    else if(last) main = '<button class="to-btn pri" type="button" data-act="finish" data-cur="selesai">' + kHTML('to.run.finish') + '</button>';
    else main = '<button class="to-btn pri" type="button" data-act="next">' + kHTML('to.run.next') + ' <b aria-hidden="true">→</b></button>';
    // the outer span (hidden on narrow screens with the word) keeps the space; the word itself is the page text
    $('#toFoot', panel).innerHTML = '<button class="to-btn ghost" type="button" data-act="prev"' + (S.cur ? '' : ' disabled') + ' aria-label="Soal sebelumnya"><b aria-hidden="true">←</b><span> ' + kHTML('to.run.prev') + '</span></button>' +
      (S.mode === 'latihan' && !chk && !last ? '<button class="to-btn ghost skip" type="button" data-act="next">' + kHTML('to.run.skip') + '</button>' : '') + main;
  }
  function buildNav(){
    var b = B(S.blok), el = $('#toNav', panel);
    var lg = function(cls, k){ return '<span><i class="lg ' + cls + '"></i>' + kHTML(k) + '</span>'; };
    el.innerHTML = '<div class="to-nav-h">' + kHTML('to.nav.k', null, 'p', 'lbl') + '<button class="to-ib sm to-navx" type="button" data-act="navx" aria-label="Tutup daftar soal"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<p class="to-nav-s" id="toNavS"></p>' +
      '<div class="to-grid" id="toGrid">' + S.ids.map(function(id, k){ return '<button class="to-gi" type="button" data-act="jump" data-i="' + k + '">' + (k + 1) + '</button>'; }).join('') + '</div>' +
      '<div class="to-legend" aria-hidden="true">' + lg('a', 'to.c.ans') + lg('f', 'to.c.flag') + (S.mode === 'latihan' ? lg('ok', 'to.c.ok') + lg('no', 'to.c.no') : '') + '</div>' +
      '<button class="to-btn pri wide" type="button" data-act="finish" data-cur="selesai">' + kHTML('to.fin.go') + '</button>';
  }
  function navSync(){
    var b = B(S.blok), g = $('#toGrid', panel); if(!g) return;
    var btns = g.children, na = 0, nf = 0;
    for(var k = 0; k < btns.length; k++){
      var id = S.ids[k], a = S.ans[id], f = !!S.flag[id], chk = S.mode === 'latihan' && S.chk[id], q = b.by[id];
      var c = 'to-gi' + (a != null ? ' a' : '') + (f ? ' f' : '') + (k === S.cur ? ' c' : '') + (chk ? (isOk(q, a) ? ' ok' : ' no') : '');
      if(btns[k].className !== c) btns[k].className = c;
      var lab = 'Soal ' + (k + 1) + (a != null ? ', dijawab' : ', kosong') + (f ? ', ragu-ragu' : '') + (chk ? (isOk(q, a) ? ', benar' : ', salah') : '');
      if(btns[k].getAttribute('aria-label') !== lab) btns[k].setAttribute('aria-label', lab);
      if(k === S.cur) btns[k].setAttribute('aria-current', 'true'); else btns[k].removeAttribute('aria-current');
      if(a != null) na++; if(f) nf++;
    }
    var s = $('#toNavS', panel); if(s) kLive(s, 'to.nav.s', { a: na, f: nf, e: S.ids.length - na });
  }
  var navIsOpen = false, navReturn = null;
  function navOpen(on){
    var el = root && $('#toNav', panel);
    if(!el){ navIsOpen = false; return; }
    if(on && WIDE.matches){ var cur = $('#toGrid .c', panel); if(cur) cur.focus(); return; }
    if(on === navIsOpen) return;
    navIsOpen = on;
    el.classList.toggle('open', on); $('#toScrim', panel).classList.toggle('on', on);
    if(!el.__trap){ el.__trap = 1; el.addEventListener('keydown', function(e){
      if(e.key !== 'Tab' || !navIsOpen) return;
      var f = $$('button', el).filter(function(x){ return x.offsetParent !== null; }), i = f.indexOf(document.activeElement);
      if(e.shiftKey && i <= 0){ e.preventDefault(); f[f.length - 1].focus(); } else if(!e.shiftKey && i === f.length - 1){ e.preventDefault(); f[0].focus(); }
    }); }
    if(on){
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
      navReturn = document.activeElement;
      var c = $('#toGrid .c', panel); if(c){ try{ c.scrollIntoView({ block: 'center' }); }catch(e){} }
      setTimeout(function(){ var f = $('#toGrid .c', panel) || $('.to-navx', panel); if(f) f.focus({ preventScroll: true }); }, 30);
    } else {
      el.setAttribute('role', 'region'); el.removeAttribute('aria-modal');
      if(navReturn && navReturn.focus && document.contains(navReturn)){ try{ navReturn.focus({ preventScroll: true }); }catch(e){} }
    }
  }
  function nav(dir){ jump(S.cur + dir); }
  function jump(k){
    if(!S || k < 0 || k >= S.ids.length || k === S.cur) return;
    S.cur = k; saveSess(); renderQ(true);
    var q = $('#toQ', panel), top = q.getBoundingClientRect().top;
    if(top < 60 || top > window.innerHeight * 0.4) panel.scrollTop = 0;
  }
  function pick(o){
    var id = S.ids[S.cur], q = B(S.blok).by[id];
    if(S.mode === 'latihan' && S.chk[id]) return;
    if(q.ma){
      // every right option has to be picked: a tap adds the option, or takes it out again, and
      // taking out the last one leaves the question unanswered
      var l = Array.isArray(S.ans[id]) ? S.ans[id].slice() : [], k = l.indexOf(o);
      if(k >= 0) l.splice(k, 1); else l.push(o);
      if(l.length) S.ans[id] = l; else delete S.ans[id];
    } else S.ans[id] = o;
    saveSess();
    var btns = $$('.to-o', panel);
    btns.forEach(function(bn){ var on = picked(q, S.ans[id], +bn.getAttribute('data-o')); bn.classList.toggle('pick', on); bn.setAttribute('aria-checked', on ? 'true' : 'false'); if(!q.ma) bn.tabIndex = on ? 0 : -1; });
    progSet(Object.keys(S.ans).length / S.ids.length);
    renderFoot(); navSync();
  }
  // typing in the answer box: the text is the answer, an empty box is no answer
  function saInput(e){
    var id = S && S.ids[S.cur];
    if(!id || (S.mode === 'latihan' && S.chk[id])) return;
    var v = String(e.target.value || '').slice(0, 300);
    if(v.trim()) S.ans[id] = { v: v }; else delete S.ans[id];
    saveSess();
    progSet(Object.keys(S.ans).length / S.ids.length);
    var cb = $('#toFoot [data-act="check"]', panel); if(cb) cb.disabled = S.ans[id] == null;
    var gb = $('#toQ [data-act="sago"]', panel); if(gb && S.mode === 'latihan') gb.disabled = S.ans[id] == null;
    saFit(); saReveal(); navSync();
  }
  // Enter in the box checks (Latihan) or goes on, as Enter does elsewhere; Shift+Enter is a new line.
  // Escape leaves the box for the question text (where the arrow keys and F work again) instead of
  // leaving the run, and does nothing while the keyboard is still composing a word.
  var saShift = 0;
  function saKey(e){
    if(e.key === 'Escape'){
      e.stopPropagation();
      if(!e.isComposing){ e.preventDefault(); var qt = $('#toQt', panel); if(qt) qt.focus({ preventScroll: true }); }
      return;
    }
    saShift = e.key === 'Enter' && e.shiftKey ? Date.now() : 0;
    if(e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229 || e.ctrlKey || e.metaKey || e.altKey || !S || paused) return;
    e.preventDefault();
    saGo();
  }
  // A phone keyboard's Enter often comes with no usable key event (it is still composing a word):
  // the line break it is about to add is what shows it, so that does what Enter does instead. The
  // line break of a Shift+Enter just pressed stays.
  function saBefore(e){
    var t = e.inputType;
    if(t !== 'insertLineBreak' && t !== 'insertParagraph') return;
    var sh = saShift && Date.now() - saShift < 1000; saShift = 0;
    if(sh || !S || paused) return;
    e.preventDefault();
    saGo();
  }
  // check in Latihan, else on to the next question, or on the last one, finish
  function saGo(){
    if(!S || paused) return;
    var id = S.ids[S.cur];
    if(S.mode === 'latihan' && !S.chk[id]){ if(S.ans[id] != null) check(); }
    else if(S.cur < S.ids.length - 1) nav(1); else askFinish();
  }
  // Counting a typed answer right (or taking that back) also corrects its count in the stats, as long
  // as the stats still hold this attempt: ts is when it was counted (checked, or the run finished).
  function selfStat(st, id, on, ts){
    var r = st[id]; if(!r || r[3] !== ts) return false;
    if(on && !r[2]){ r[1] = Math.max(0, r[1] - 1); r[2] = 1; return true; }
    if(!on && r[2]){ r[1]++; r[2] = 0; return true; }
    return false;
  }
  function selfMark(){
    var b = B(S.blok), id = S.ids[S.cur], q = b.by[id], a = S.ans[id];
    if(!q || q.t !== 'sa' || S.mode !== 'latihan' || !S.chk[id] || !a || saAuto(q, a)) return;
    var on = a.s !== 1; if(on) a.s = 1; else delete a.s;
    saveSess();
    var st = stats(S.blok); if(selfStat(st, id, on, S.chk[id])) put('stat.' + S.blok, st);
    $('.to-sa', panel).outerHTML = saHtml(q, a, true); saFit();
    $('#toFb', panel).innerHTML = fbHtml(q, [], a, false, S.blok); hydrate($('#toFb', panel));
    $('#toLive', panel).textContent = tx(on ? 'to.fb.self' : 'to.fb.sano');
    navSync(); bindCursor(panel);
    var bt = $('#toFb [data-act="self"]', panel); if(bt) bt.focus({ preventScroll: true });
  }
  // the same on the review screen, for any run in the history: the run's numbers change with it
  function rselfMark(id){
    var res = findRes(), b = res && B(res.blok), q = b && b.by[id], a = res && res.ans && res.ans[id];
    if(!q || q.t !== 'sa' || !a || saAuto(q, a)) return;
    var was = isOk(q, a), on = a.s !== 1; if(on) a.s = 1; else delete a.s;
    if(isOk(q, a) !== was){
      var d = on ? 1 : -1, t = res.byTp && res.byTp[q.tp];
      res.benar += d; res.salah -= d; if(t) t[0] += d;
      res.score = Math.round(res.benar / res.n * 1000) / 10;
    }
    var h = hist(res.blok); for(var k = 0; k < h.length; k++){ if(h[k].id === res.id){ h[k] = res; put('hist.' + res.blok, h); break; } }
    if(LAST && LAST.id === res.id) LAST = res;
    var st = stats(res.blok); if(selfStat(st, id, on, res.chk && res.chk[id] > 1 ? res.chk[id] : res.at)) put('stat.' + res.blok, st);
    keepScroll(function(){ vReview(res); });
    // the card may have left a filtered list (Salah, Benar): then focus goes to the heading
    var bt = root.querySelector('[data-act="rself"][data-id="' + id + '"]') || root.querySelector('.to-h'); if(bt) bt.focus({ preventScroll: true });
    say(tx(on ? 'to.fb.self' : 'to.fb.sano'));
  }
  function check(){
    var b = B(S.blok), id = S.ids[S.cur], q = b.by[id], a = S.ans[id];
    if(S.mode !== 'latihan' || a == null || S.chk[id]) return;
    // the time it was checked: a typed answer counted right later corrects the stats of this attempt
    var now = Date.now(); S.chk[id] = now; saveSess();
    var st = stats(S.blok), ok = isOk(q, a); bump(st, id, ok, now); put('stat.' + S.blok, st);
    var order = qOrder(id), focusWas = document.activeElement;
    if(q.t === 'sa'){ $('.to-sa', panel).outerHTML = saHtml(q, a, true); saFit(); }
    else $('.to-opts', panel).outerHTML = optsHtml(q, order, a, true);
    $('#toFb', panel).innerHTML = fbHtml(q, order, a, false, S.blok); hydrate($('#toFb', panel));
    var hs = q.t === 'sa' ? saHints(q, a).map(function(x){ return ' ' + tx(x[0], x[1]).replace(/[^.]$/, '$&.'); }).join('') : '';
    $('#toLive', panel).textContent = tx(ok ? 'to.fb.ok' : q.t === 'sa' ? 'to.fb.sano' : 'to.fb.no') + ' ' + tx('to.fb.ans', { a: q.t === 'sa' ? q.a.join(' / ') : q.a.map(function(o){ return q.o[o]; }).join(q.ma ? ', ' : ' / ') }) + '.' + hs + (q.e ? ' ' + q.e : '');
    renderFoot(); navSync();
    if(soundOn && AC){ try{ var t = AC.currentTime + 0.01; if(ok){ tone(t, 660, 990, 0.12, 0.05, 'sine'); tone(t + 0.1, 990, 990, 0.1, 0.035, 'sine'); } else tone(t, 220, 150, 0.22, 0.06, 'triangle'); }catch(e){} }
    var nb = $('#toFoot .pri', panel); if(nb && focusWas && focusWas.closest && focusWas.closest('#toFoot, .to-opts, .to-sa')) nb.focus({ preventScroll: true });
    var fb = $('#toFb', panel), r = fb.getBoundingClientRect(), foot = $('#toFoot', panel).getBoundingClientRect();
    if(r.bottom > foot.top - 8){ var d = Math.min(r.bottom - foot.top + 24, r.top - 120); if(d > 0) panel.scrollBy({ top: d, behavior: RM ? 'auto' : 'smooth' }); }
  }
  function flag(){ var id = S.ids[S.cur]; if(S.flag[id]) delete S.flag[id]; else S.flag[id] = 1; saveSess(); var btn = $('[data-act="flag"]', panel); if(btn){ btn.classList.toggle('on-f', !!S.flag[id]); btn.setAttribute('aria-pressed', !!S.flag[id]); } navSync(); }
  function starToggle(bid, id, btn){
    var st = stars(bid), k = st.indexOf(id);
    if(k >= 0) st.splice(k, 1); else st.push(id);
    put('star.' + bid, st);
    if(btn){ btn.classList.toggle('on-s', k < 0); btn.setAttribute('aria-pressed', k < 0 ? 'true' : 'false'); }
    toast(tx(k < 0 ? 'to.toast.star' : 'to.toast.unstar'));
  }
  function setPause(on){
    if(!S || S.mode !== 'ujian') return;
    paused = on; var p = $('#toPause', panel); if(p) p.hidden = !on;
    $('#toQ', panel).classList.toggle('paused', on);
    if(on){ pauseClock(); var u = $('#toPause .to-btn', panel); if(u) u.focus(); } else { startClock(); }
  }
  function askFinish(){
    var na = Object.keys(S.ans).length, blank = S.ids.length - na, nf = Object.keys(S.flag).length;
    var body = blank ? (nf ? 'to.dlg.fin.blankflag' : 'to.dlg.fin.blank') : (nf ? 'to.dlg.fin.flag' : 'to.dlg.fin.all');
    navOpen(false);
    confirmBox({ title: 'to.dlg.fin.h', body: body, vars: blank ? { n: blank, f: nf } : { f: nf }, ok: 'to.fin.go', cancel: 'to.dlg.fin.no' }, function(){ finish(false); });
  }
  function finish(auto){
    if(!S) return;
    pauseClock(); closeDlg(true); navOpen(false);
    var b = B(S.blok), r = { benar: 0, salah: 0, kosong: 0, byTp: {} }, st = stats(S.blok), now = Date.now();
    S.ids.forEach(function(id){
      var q = b.by[id], a = S.ans[id], t = r.byTp[q.tp] || (r.byTp[q.tp] = [0, 0]); t[1]++;
      if(a == null) r.kosong++; else if(isOk(q, a)){ r.benar++; t[0]++; } else r.salah++;
      if(S.mode === 'latihan'){ if(!S.chk[id] && a != null) bump(st, id, isOk(q, a), now); }
      else bump(st, id, isOk(q, a), now);
    });
    put('stat.' + S.blok, st);
    var res = { id: S.id, blok: S.blok, mode: S.mode, at: now, n: S.ids.length, benar: r.benar, salah: r.salah, kosong: r.kosong,
      score: Math.round(r.benar / S.ids.length * 1000) / 10, used: Math.round(S.used), limit: S.limit, byTp: r.byTp,
      ids: S.ids, perm: S.perm, ans: S.ans, flag: S.flag, chk: S.chk, label: S.label, auto: !!auto, m: 2 };
    var h = hist(S.blok); h.unshift(res); if(h.length > 25) h.length = 25; put('hist.' + S.blok, h);
    del('sess.' + S.blok); S = null; LAST = res;
    if(auto) toast(tx('to.toast.auto'));
    go('result', 'replace', { rid: res.id, b: res.blok });
  }

  // result
  function ecgPath(w, h, beats){
    var d = '', n = 220;
    for(var k = 0; k <= n; k++){
      var x = k / n * w, t = (k / n) * beats * RR - 0.12, tt = t - Math.floor(t / RR) * RR;
      var y = h * 0.62 - ecgV(tt) * h * 0.46;
      d += (k ? ' L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
    }
    return d;
  }
  function vResult(res){
    var b = B(res.blok);
    setBar('<span class="p-crumb">' + kHTML('to.res.crumb') + ' · ' + bn(res.blok, b) + '</span>'); progSet(1);
    var h = hist(res.blok), prev = h.filter(function(r){ return r.id !== res.id; })[0];
    var delta = prev ? res.score - prev.score : null;
    var tps = Object.keys(b.topics).filter(function(k){ return res.byTp[k]; }).map(function(k){
      var t = res.byTp[k], p = Math.round(t[0] / t[1] * 100);
      return '<li><span class="to-tp-n">' + esc(b.topics[k]) + '</span><span class="to-tp-b" aria-hidden="true"><i style="--w:' + p + '%"></i></span><span class="to-tp-v">' + t[0] + '/' + t[1] + '</span></li>';
    }).join('');
    var wrong = res.salah + res.kosong;
    root.innerHTML = '<div class="p-wrap to-wrap to-result">' +
      '<p class="lbl">' + modeHtml(res.mode) + ' · ' + bn(res.blok, b) + (res.label ? ' · ' + esc(res.label) : '') + '</p>' +
      '<div class="to-mon"><svg class="to-mon-ecg" viewBox="0 0 600 90" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="' + ecgPath(600, 90, 3.2) + '"/></svg>' +
        '<div class="to-mon-r">' + kHTML('to.res.score', null, 'span', 'lbl') + '<b class="to-score" id="toScore" tabindex="-1" data-focus data-v="' + res.score + '">' + fmtScore(res.score) + '</b>' +
        '<span class="to-mon-s">' + kHTML('to.res.ok', { ok: res.benar, n: res.n }) + (delta != null ? ' · ' + kHTML('to.res.delta', { d: (delta >= 0 ? '+' : '') + fmtScore(delta) }, 'em', delta >= 0 ? 'up' : 'down') : '') + '</span></div></div>' +
      '<div class="to-kpis four"><div><b>' + res.benar + '</b>' + kHTML('to.c.ok') + '</div><div><b>' + res.salah + '</b>' + kHTML('to.c.no') + '</div><div><b>' + res.kosong + '</b>' + kHTML('to.c.blank') + '</div><div><b>' + fmtT(res.used) + '</b>' + (res.limit ? kHTML('to.res.of', { t: fmtT(res.limit) }) : kHTML('to.res.time')) + '</div></div>' +
      '<div class="to-acts"><button class="to-btn pri" type="button" data-act="review" data-cur="bahas">' + kHTML('to.res.review') + '</button>' +
        (wrong ? '<button class="to-btn line" type="button" data-act="redo">' + kHTML('to.res.redo', { n: wrong }) + '</button>' : '') +
        '<button class="to-btn ghost" type="button" data-act="again">' + kHTML('to.res.again') + '</button></div>' +
      '<section class="to-sec"><div class="to-sec-h">' + kHTML('to.sec.tp', null, 'h3') + '</div><ul class="to-tp">' + tps + '</ul></section>' +
    '</div>';
    if(!RM){
      var el = $('#toScore', panel), target = res.score, t0 = performance.now();
      el.textContent = '0,0';
      (function run(now){ var k = clamp((now - t0) / 1100, 0, 1), e = 1 - Math.pow(1 - k, 3); el.textContent = fmtScore(target * e); if(k < 1 && document.contains(el)) requestAnimationFrame(run); })(t0);
      if(soundOn && AC){ try{ lubdub(); }catch(e){} }
    }
  }

  // review
  function vReview(res){
    var b = B(res.blok), f = V.filter || 'all', sr = {}; stars(res.blok).forEach(function(id){ sr[id] = 1; });
    setBar('<span class="p-crumb">' + kHTML('to.rev') + ' · ' + bn(res.blok, b) + '</span>'); progSet(1);
    var counts = { all: 0, no: 0, blank: 0, flag: 0, ok: 0 };
    var items = res.ids.map(function(id, k){
      var q = b.by[id]; if(!q) return null;
      var a = res.ans[id], ok = isOk(q, a), blank = a == null, fl = !!(res.flag && res.flag[id]);
      counts.all++; if(blank) counts.blank++; else if(ok) counts.ok++; else counts.no++; if(fl) counts.flag++;
      return { id: id, k: k, q: q, a: a, ok: ok, blank: blank, fl: fl };
    }).filter(Boolean);
    var show2 = items.filter(function(x){ return f === 'all' || (f === 'no' && !x.ok && !x.blank) || (f === 'blank' && x.blank) || (f === 'flag' && x.fl) || (f === 'ok' && x.ok); });
    var fl = [['all', 'to.f.all'], ['no', 'to.c.no'], ['blank', 'to.c.blank'], ['flag', 'to.c.flag'], ['ok', 'to.c.ok']].map(function(p){ return chip('rf', p[0], f === p[0], kHTML(p[1]) + ' <em>' + counts[p[0]] + '</em>'); }).join('');
    root.innerHTML = '<div class="p-wrap to-wrap to-review"><div class="to-head"><p class="lbl"><span class="to-dt">' + fmtDate(res.at) + '</span> · ' + modeHtml(res.mode) + '</p>' +
      '<h2 class="to-h" tabindex="-1" data-focus>' + kHTML('to.rev') + '</h2>' + kHTML('to.rev.s', { score: fmtScore(res.score), ok: res.benar, n: res.n }, 'p', 'to-rv-s') + '</div>' +
      '<div class="to-chips to-rf">' + fl + '</div>' +
      (show2.length ? '<ol class="to-rl">' + show2.map(function(x){
        var order = (res.perm && res.perm[x.id]) || (x.q.o || []).map(function(o, k){ return k; });
        // a typed answer shows what was typed, and its feedback can count it right
        var typed = x.q.t === 'sa' ? saText(x.a).trim() : '';
        var body = x.q.t === 'sa' ? (typed ? kHTML('to.rev.typed', { a: typed }, 'p', 'to-sa-v ' + (x.ok ? 'ok' : 'no')) : '') + fbHtml(x.q, order, x.a, x.blank, res.blok, x.id)
          : maHint(x.q) + optsHtml(x.q, order, x.a, true, 'none') + fbHtml(x.q, order, x.a, x.blank, res.blok);
        return '<li class="to-rc ' + (x.blank ? 'blank' : x.ok ? 'ok' : 'no') + '"><div class="to-qm"><span class="to-tag">' + (x.k + 1) + '</span><span class="to-tag">' + esc(b.topics[x.q.tp]) + '</span>' + tagsHtml(b, x.q) +
          (x.fl ? kHTML('to.c.flag', null, 'span', 'to-tag amb') : '') + '<span class="to-qa"><button class="to-ib sm' + (sr[x.id] ? ' on-s' : '') + '" type="button" data-act="rstar" data-id="' + x.id + '" aria-pressed="' + !!sr[x.id] + '" aria-label="Simpan soal ' + (x.k + 1) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg></button></span></div>' +
          '<p class="to-qt sm">' + esc(x.q.q) + '</p>' + figsHtml(res.blok, x.q, 'img') + body + '</li>';
      }).join('') + '</ol>' : kHTML('to.rev.empty', null, 'p', 'to-empty')) +
      '<div class="to-acts"><button class="to-btn ghost" type="button" data-act="rback"><span>← ' + kHTML('ch.back') + '</span></button></div>' +
    '</div>';
    hydrate(root);
  }

  // pictures: sealed files, opened by the access module and shown through blob: URLs. The box
  // has the picture's own size from the start, so nothing jumps when it arrives.
  function figsHtml(bid, q, k){
    var l = q[k]; if(!l || !l.length) return '';
    return '<div class="to-figs">' + l.map(function(p, i){
      var w = (p.w | 0) > 0 ? p.w | 0 : 800, h = (p.h | 0) > 0 ? p.h | 0 : 600, alt = esc(tx(picKey(k, l.length), { n: i + 1 }));
      return '<figure class="to-fig ld" style="--ar:' + w + '/' + h + ';--r:' + (w / h).toFixed(4) + ';--fw:' + w + 'px">' +
        '<button class="to-fz" type="button" data-act="zoom" aria-label="' + alt + ', buka ukuran penuh">' +
        '<img alt="' + alt + '" width="' + w + '" height="' + h + '" data-b="' + esc(bid) + '" data-q="' + esc(q.id) + '" data-pk="' + k + '" data-i="' + i + '" data-n="' + l.length + '">' +
        '<span class="to-pwm" aria-hidden="true"></span></button>' +
        '<div class="to-fst">' + kHTML('to.pic.load') + '</div></figure>';
    }).join('') + '</div>';
  }
  // the name of a picture: of the question or of the explanation, numbered when there are several
  function picKey(k, count){ return (k === 'ei' ? 'to.pic.e' : 'to.pic.q') + (count > 1 ? 'n' : ''); }
  function hydrate(scope){ if(ACC && scope) $$('.to-fig img:not([src])', scope).forEach(loadPic); }
  function loadPic(im){
    var fig = im.closest('.to-fig'), bid = im.getAttribute('data-b'), b = B(bid), q = b && b.by[im.getAttribute('data-q')];
    var l = q && q[im.getAttribute('data-pk')], p = l && l[+im.getAttribute('data-i')];
    fig.classList.add('ld'); fig.classList.remove('bad');
    $('.to-fst', fig).innerHTML = kHTML('to.pic.load');
    if(!p){ picBad(fig); return; }
    ACC.picture(bid, p).then(function(url){
      if(!document.contains(im)) return;
      im.onload = function(){ fig.classList.remove('ld'); };
      im.onerror = function(){ picBad(fig); };
      im.src = url;
    }, function(){ if(document.contains(im)) picBad(fig); });
  }
  function picBad(fig){
    fig.classList.remove('ld'); fig.classList.add('bad');
    $('.to-fst', fig).innerHTML = kHTML('to.pic.bad') + '<button class="to-btn ghost" type="button" data-act="picre">' + kHTML('to.retry') + '</button>';
  }
  // the student's name, repeated faintly over questions and pictures
  function wm(on){
    var el = $('#toWm', panel); if(!el) return;
    var css = on && ACC ? ACC.watermark() : 'none';
    el.hidden = css === 'none';
    el.style.backgroundImage = css === 'none' ? '' : css;
    if(root) root.style.setProperty('--pwm', on && ACC ? ACC.watermark('pic') : 'none');
  }
  // a picture full screen: fitted first, tap for its real size
  var zoomEl = null, zoomRet = null;
  function zoomOpen(btn){
    var fig = btn.closest('.to-fig'), im = $('img', btn);
    if(!fig || !im || !im.getAttribute('src') || fig.classList.contains('ld') || fig.classList.contains('bad')) return;
    var w = +im.getAttribute('width'), h = +im.getAttribute('height'), alt = im.getAttribute('alt');
    zoomClose(true); navOpen(false);
    zoomRet = btn;
    zoomEl = document.createElement('div'); zoomEl.className = 'to-zoom';
    zoomEl.setAttribute('role', 'dialog'); zoomEl.setAttribute('aria-modal', 'true'); zoomEl.setAttribute('aria-label', alt);
    zoomEl.style.setProperty('--pwm', ACC ? ACC.watermark('pic') : 'none');
    zoomEl.innerHTML = '<div class="to-zoom-bar"><p class="lbl">' + kHTML(picKey(im.getAttribute('data-pk'), +im.getAttribute('data-n')), +im.getAttribute('data-n') > 1 ? { n: +im.getAttribute('data-i') + 1 } : null) + ' · ' + w + ' × ' + h + '</p>' +
      '<button class="to-ib" type="button" data-zx="1" aria-label="Tutup gambar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<div class="to-zoom-s" data-zs="1"><button class="to-zoom-f" type="button" data-zf="1" aria-pressed="false" aria-label="Tampilkan ukuran asli" style="--ar:' + w + '/' + h + ';--r:' + (w / h).toFixed(4) + ';--fw:' + w + 'px">' +
      '<img src="' + esc(im.getAttribute('src')) + '" alt="' + esc(alt) + '" width="' + w + '" height="' + h + '"><span class="to-pwm" aria-hidden="true"></span></button></div>';
    panel.appendChild(zoomEl);
    var hs = history.state || {}, st = {}; for(var k in hs) st[k] = hs[k];
    st.zm = 1; st.d = depth() + 1; hPush(st, '#' + chId());
    zoomEl.addEventListener('click', function(e){
      var f = e.target.closest('[data-zf]');
      if(e.target.closest('[data-zx]') || e.target.getAttribute('data-zs')) zoomBack();
      else if(f){ var on = f.getAttribute('aria-pressed') !== 'true'; f.setAttribute('aria-pressed', on ? 'true' : 'false'); zoomEl.classList.toggle('full', on); }
    });
    zoomEl.addEventListener('keydown', function(e){
      if(e.key !== 'Tab') return;
      var f = $$('button', zoomEl), i = f.indexOf(document.activeElement);
      if(e.shiftKey && i <= 0){ e.preventDefault(); f[f.length - 1].focus(); } else if(!e.shiftKey && i === f.length - 1){ e.preventDefault(); f[0].focus(); }
    });
    requestAnimationFrame(function(){ if(zoomEl){ zoomEl.classList.add('on'); try{ $('[data-zx]', zoomEl).focus({ preventScroll: true }); }catch(e){} } });
  }
  function zoomBack(){ if(history.state && history.state.zm) history.back(); else zoomClose(); }
  function zoomClose(silent){
    if(!zoomEl) return;
    var el = zoomEl; zoomEl = null; if(el.parentNode) el.parentNode.removeChild(el);
    if(!silent && zoomRet && document.contains(zoomRet)){ try{ zoomRet.focus({ preventScroll: true }); }catch(e){} }
    zoomRet = null;
  }
  function say(msg){ var el = $('#toSay', panel); if(!el) return; el.textContent = ''; setTimeout(function(){ if(document.contains(el)) el.textContent = msg; }, 80); }

  // the gate: what stands between a bank card and its questions (sign in, the NIM, or why not)
  var gseq = 0, busyG = 0;
  var GOOGLE = '<svg class="to-gg" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
  // the line under the sign-in button when Google said no (to.inerr.<code>), and under the NIM
  // field when the check did not pass (to.nimerr.<code>)
  function inErr(code){ return code && copyEntry('to.inerr.' + code) ? tx('to.inerr.' + code) : ''; }
  function nimErr(code){ return tx(copyEntry('to.nimerr.' + code) ? 'to.nimerr.' + code : 'to.nimerr.server'); }
  // the screens for a blok that can't open: heading and text are to.gate.<code>.h / .p; [button, action]
  var GALAT = {
    offline: ['to.retry', 'gretry'],
    network: ['to.retry', 'gretry'],
    server: ['to.retry', 'gretry'],
    files: ['to.reload', 'greload'],
    nokey: ['to.retry', 'gretry'],
    account: ['to.relogin', 'gswitch'],
    missing: ['to.reload', 'greload']
  };
  function gate(bid, want, st){
    var my = ++gseq, m = M(bid);
    V.view = 'gate'; V.gb = bid; V.gw = want; V.grid = st && st.rid || null;
    panel.classList.remove('to-running'); wm(false);
    kSet($('#toBackT', panel), 'ch.back');
    setBar('<span class="p-crumb">' + kHTML(K.crumb) + ' · ' + bn(bid, m) + '</span>'); progSet(0);
    // a quick open shows no waiting screen at all
    var t = setTimeout(function(){ if(my === gseq) drawGate(bid, { s: 'wait' }); }, 140);
    busyG++;
    access().then(function(a){ return a.ensure(bid); }, function(){ return { s: 'error', code: navigator.onLine === false ? 'offline' : 'network' }; }).then(function(r){
      busyG--; clearTimeout(t);
      if(my !== gseq || !V.open) return;
      if(r.s === 'ok' && B(bid)){
        var hs = history.state || {};
        if(hs.ch === chId() && hs.tv === want && hs.b === bid) show(want, hs);
        else go(want, 'replace', { b: bid, rid: V.grid });
        return;
      }
      // one history entry for the whole way in: Back leaves to the bank list
      var cur = history.state || {};
      if(!(cur.ch === chId() && cur.tv === 'gate')) hRepl({ ch: chId(), tv: 'gate', b: bid, w: want, rid: V.grid, d: depth() }, '#' + chId());
      drawGate(bid, r);
    });
  }
  function gateKind(r){
    if(r.s === 'wait') return 'buka';
    if(r.s === 'out') return !V.skipApp && MOD && MOD.inApp(navigator.userAgent) ? 'inapp' : 'masuk';
    if(r.s === 'claim') return 'nim';
    if(r.s === 'closed') return 'tutup';
    if(r.s === 'setup') return 'siap';
    return 'galat';
  }
  // the access card: what gets matched (a Google account and one NIM)
  function passHtml(name, nim, mail){
    return '<div class="to-pass' + (name ? ' named' : '') + '" aria-hidden="true"><div class="to-pass-t">' + kHTML('to.pass.class') + kHTML(K.name) + '</div>' +
      (name ? '<p class="to-pass-n">' + esc(name) + '</p>' : kHTML('to.pass.noname', null, 'p', 'to-pass-n')) +
      '<p class="to-pass-nim" id="toPassNim"' + kAttrs('to.nim', { nim: nimVal(nim) }) + '>' + kText('to.nim', { nim: nimVal(nim) }) + '</p>' +
      '<svg class="to-pass-ecg" viewBox="0 0 300 36" preserveAspectRatio="none"><path pathLength="1" d="' + ecgPath(300, 36, 2.2) + '"/></svg>' +
      (mail ? '<p class="to-pass-e">' + esc(mail) + '</p>' : kHTML('to.pass.nomail', null, 'p', 'to-pass-e')) + '</div>';
  }
  function whoHtml(acc, sw){
    var nm = acc ? (acc.who ? acc.who.name : acc.email) : '';
    if(!nm) return '';
    return '<p class="to-who"><span class="to-av" aria-hidden="true">' + esc(nm.charAt(0).toUpperCase()) + '</span>' + kHTML('to.acct.in', { name: nm }) +
      (sw ? '<button class="to-link2" type="button" data-act="gswitch">' + kHTML('to.gate.switch') + '</button>' : '') + '</p>';
  }
  function gateHtml(kind, bid, r){
    var m = M(bid), acc = ACC ? ACC.account() : null, tag = bt(bid, 'name', m.name) + ' · ' + bt(bid, 'title', m.title), side = '', body = '', head;
    // k: the page-text key of the heading and the paragraph (to.gate.<k>.h and .p, the paragraph where
    // the screen has one); h: the heading of the waiting screen, the blok's own title
    var top = function(lbl, k, h){
      return '<p class="lbl">' + lbl + '</p><h2 class="to-h" tabindex="-1" data-focus>' + (k ? kHTML('to.gate.' + k + '.h') : h) + '</h2>' +
        (k && copyEntry('to.gate.' + k + '.p') ? kHTML('to.gate.' + k + '.p', null, 'p', 'to-gp') : '');
    };
    var btn = function(cls, act, k){ return '<button class="to-btn ' + cls + '" type="button" data-act="' + act + '">' + kHTML(k) + '</button>'; };
    var acts = function(main){ return '<div class="to-acts">' + main + btn('ghost', 'gback', 'ch.back') + '</div>'; };
    var fact = function(n){ return '<li>' + kHTML('to.gate.f' + n + '.h', null, 'b') + kHTML('to.gate.f' + n + '.p') + '</li>'; };
    if(kind === 'buka'){
      head = top(bt(bid, 'name', m.name) + ' · ' + bt(bid, 'sem', m.sem), null, bt(bid, 'title', m.title));
      body = '<p class="to-wait" role="status"><i aria-hidden="true"></i>' + kHTML('to.gate.wait') + '</p>';
    } else if(kind === 'masuk'){
      head = top(tag, 'masuk');
      side = passHtml('', '', '');
      body = '<p class="to-gerr" id="toGErr" role="alert">' + esc(inErr(r.err)) + '</p>' +
        '<div class="to-acts"><button class="to-btn pri to-gbtn" type="button" data-act="gin">' + GOOGLE + kHTML(V.again ? 'to.gate.again' : 'to.gate.gin') + '</button></div>' +
        '<p class="to-hint" id="toGHint"' + kAttrs('to.gate.hint') + (V.again ? '' : ' hidden') + '>' + kText('to.gate.hint') + '</p>' +
        '<ul class="to-facts">' + fact(1) + fact(2) + fact(3) + '</ul>';
    } else if(kind === 'inapp'){
      head = top(tag, 'inapp');
      body = '<ol class="to-steps">' + kHTML('to.gate.step1', null, 'li') + kHTML('to.gate.step2', null, 'li') + '</ol>' +
        kHTML('to.gate.copy', null, 'p', 'to-fh') +
        '<div class="to-nimr"><input class="to-in" id="toUrl" type="text" readonly value="' + esc(location.href) + '" aria-label="Link halaman ini">' + btn('pri', 'gcopy', 'to.gate.copybtn') + '</div>' +
        '<p class="to-alt"><button class="to-link2" type="button" data-act="gapp">' + kHTML('to.gate.app') + '</button></p>';
    } else if(kind === 'nim'){
      var pv = V.pv;
      head = top(bt(bid, 'name', m.name) + ' · ' + kHTML('to.gate.step'), pv ? 'pv' : 'nim');
      side = passHtml(pv ? pv.name : '', pv ? pv.nim : V.nim, acc ? acc.email : '');
      body = (pv ? '<div class="to-pv"><p class="to-pv-q"><b>' + esc(pv.name) + '</b>' + kHTML('to.nim', { nim: pv.nim }) + '</p>' +
          '<div class="to-acts">' + btn('pri', 'nimok', 'to.gate.yes') + btn('ghost', 'nimx', 'to.gate.no') + '</div>' +
          '<p class="to-gerr" id="toNimE" role="alert"></p>' + kHTML('to.gate.pvnote', null, 'p', 'to-fh') + '</div>'
        : '<form class="to-nimf" data-form="nim" novalidate><label class="to-fl" for="toNim"' + kAttrs('to.gate.niml') + '>' + kText('to.gate.niml') + '</label><div class="to-nimr">' +
          '<input class="to-in" id="toNim" name="nim" type="text" inputmode="numeric" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" maxlength="24" value="' + esc(V.nim || '') + '" aria-describedby="toNimH toNimE">' +
          '<button class="to-btn pri" type="submit">' + kHTML('to.gate.nimbtn') + '</button></div>' +
          '<p class="to-fh" id="toNimH"' + kAttrs('to.gate.nimh') + '>' + kText('to.gate.nimh') + '</p><p class="to-gerr" id="toNimE" role="alert"></p></form>') +
        whoHtml(acc, true);
    } else if(kind === 'tutup'){
      head = top(tag, 'tutup');
      body = whoHtml(acc, false) + acts(btn('line', 'gswitch', 'to.gate.switch2'));
    } else if(kind === 'siap'){
      head = top(tag, 'siap');
      body = acts(btn('pri', 'gretry', 'to.retry'));
    } else {
      var code = Object.prototype.hasOwnProperty.call(GALAT, r.code) ? r.code : 'server', g = GALAT[code];
      head = top(tag, code);
      body = acts(btn('pri', g[1], g[0]));
    }
    return '<div class="p-wrap to-wrap to-gate' + (side ? ' has-s' : '') + '" data-gate="' + kind + '" data-b="' + esc(bid) + '">' +
      '<div class="to-gh">' + head + '</div>' + (side ? '<div class="to-gs">' + side + '</div>' : '') + '<div class="to-gb">' + body + '</div></div>';
  }
  function drawGate(bid, r){
    if(!root) return;
    var kind = gateKind(r);
    V.view = 'gate'; V.gb = bid;
    if(kind !== 'nim') V.pv = null;
    root.innerHTML = gateHtml(kind, bid, r);
    panel.scrollTop = 0; curReset(); enter(); bindCursor(panel);
    if(kind !== 'buka'){ try{ root.querySelector('[data-focus]').focus({ preventScroll: true }); }catch(e){} }
  }
  function gSignIn(btn){
    if(busyG || !ACC) return;
    busyG++;
    btn.disabled = true; kSet($('span', btn), 'to.gate.waitg');
    var er = $('#toGErr', root); if(er) er.textContent = '';
    var bid = V.gb, my = gseq;
    ACC.signIn(bid).then(null, function(){ return { s: 'out', err: 'auth' }; }).then(function(r){
      busyG--;
      if(my !== gseq || !V.open || V.view !== 'gate') return;
      if(r.again){ V.again = true; patchMasuk(null); return; }
      V.again = false;
      if(r.s === 'ok') gate(bid, V.gw, { rid: V.grid });
      else if(r.s === 'out') patchMasuk(r.err);
      else drawGate(bid, r);
    });
  }
  function patchMasuk(err){
    var b = $('.to-gate[data-gate="masuk"] [data-act="gin"]', root);
    if(!b){ drawGate(V.gb, { s: 'out', err: err }); return; }
    b.disabled = false; kSet($('span', b), V.again ? 'to.gate.again' : 'to.gate.gin');
    var h = $('#toGHint', root); if(h) h.hidden = !V.again;
    var e = $('#toGErr', root); if(e) e.textContent = inErr(err);
    if(V.again){ try{ b.focus({ preventScroll: true }); }catch(x){} }
  }
  function gClaim(confirm){
    if(busyG || !ACC) return;
    var inp = $('#toNim', root), nim = confirm ? (V.pv && V.pv.nim) : (inp ? inp.value : '');
    var btn = $(confirm ? '[data-act="nimok"]' : '.to-nimf [type="submit"]', root), er = $('#toNimE', root), my = gseq;
    // the button's word while it works, and the key of its own word to put back
    var lab = btn && $('[data-k]', btn);
    if(er) er.textContent = '';
    if(btn){ btn.disabled = true; if(lab){ lab.setAttribute('data-t', lab.dataset.k); kSet(lab, confirm ? 'to.gate.matching' : 'to.gate.checking'); } }
    busyG++;
    ACC.claim(nim, confirm).then(null, function(){ return { error: 'server' }; }).then(function(r){
      busyG--;
      if(my !== gseq || !V.open || V.view !== 'gate') return;
      if(r.preview){ V.pv = { nim: String(nim).replace(/[\s.-]/g, ''), name: r.preview }; drawGate(V.gb, { s: 'claim' }); say('Ini kamu? ' + r.preview + ', NIM ' + V.pv.nim + '.'); return; }
      if(r.error){
        if(r.error === 'account'){ ACC.signOut(); drawGate(V.gb, { s: 'out', err: 'expired' }); return; }
        if(confirm){ V.pv = null; drawGate(V.gb, { s: 'claim' }); }
        else if(btn){ btn.disabled = false; if(lab && lab.getAttribute('data-t')) kSet(lab, lab.getAttribute('data-t')); }
        var e2 = $('#toNimE', root), i2 = $('#toNim', root);
        if(e2) e2.textContent = nimErr(r.error);
        if(i2){ i2.setAttribute('aria-invalid', 'true'); try{ i2.focus({ preventScroll: true }); }catch(x){} }
        return;
      }
      V.pv = null;
      if(r.s === 'ok'){ V.nim = ''; toast(tx('to.toast.nimok')); gate(V.gb, V.gw, { rid: V.grid }); return; }
      drawGate(V.gb, r);
    });
  }
  function gSwitch(){
    if(busyG || !ACC) return;
    busyG++; V.pv = null; V.nim = '';
    ACC.signOut().then(null, function(){}).then(function(){ busyG--; if(V.open && V.view === 'gate') drawGate(V.gb, { s: 'out' }); });
  }
  function copyLink(){
    var url = location.href, inp = $('#toUrl', root);
    var ok = function(){ toast(tx('to.toast.copied')); };
    var manual = function(){
      if(inp){ try{ inp.focus(); inp.select(); if(document.execCommand('copy')){ ok(); return; } }catch(e){} }
      toast(tx('to.toast.copyhint'));
    };
    if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(ok, manual); else manual();
  }
  function onSubmit(e){
    if(!e.target || e.target.getAttribute('data-form') !== 'nim') return;
    e.preventDefault(); gClaim(false);
  }
  function onInput(e){
    if(!e.target || e.target.id !== 'toNim') return;
    V.nim = e.target.value;
    var c = $('#toPassNim', root); if(c) kSet(c, 'to.nim', { nim: nimVal(V.nim) });
    var er = $('#toNimE', root); if(er && er.textContent){ er.textContent = ''; e.target.removeAttribute('aria-invalid'); }
  }
  // the access module changed its mind (a late re-check, a sign-out)
  function onAccess(st){
    var lost = st.s === 'out' || st.s === 'claim' || st.s === 'closed';
    if(lost) BK = {};
    if(!V.open || !root || busyG) return;
    if(lost && BANKV[V.view]){
      // keep the student's own answers, show no more questions
      pauseClock(); saveSess(); closeDlg(true); navOpen(false); zoomClose(true);
      S = null; LAST = null; if(ACC) ACC.release();
      var bid = V.bid;
      hRepl({ ch: chId(), tv: 'gate', b: bid, w: V.view, rid: V.rid, d: depth() }, '#' + chId());
      gseq++; V.gw = V.view; V.grid = V.rid;
      panel.classList.remove('to-running'); wm(false);
      kSet($('#toBackT', panel), 'ch.back');
      setBar('<span class="p-crumb">' + kHTML(K.crumb) + ' · ' + bn(bid) + '</span>'); progSet(0);
      drawGate(bid, st);
      return;
    }
    if(V.view === 'home') refreshHome();
  }

  // dialogs. o names the keys of the texts (title, body, ok, cancel) and the {name} values of the
  // body (vars), so in edit mode they can be typed in place like any other text.
  var dlgReturn = null;
  function confirmBox(o, onOk){
    closeDlg(true);
    dlgReturn = document.activeElement;
    dlgEl = document.createElement('div'); dlgEl.className = 'to-dlg';
    dlgEl.innerHTML = '<div class="to-dlg-s" data-dx="1"></div><div class="to-dlg-b" role="alertdialog" aria-modal="true" aria-labelledby="toDlgT" aria-describedby="toDlgD">' +
      '<h3 id="toDlgT">' + kHTML(o.title) + '</h3><p id="toDlgD">' + kHTML(o.body, o.vars) + '</p><div class="to-dlg-a">' +
      '<button class="to-btn ghost" type="button" data-dx="1">' + kHTML(o.cancel || 'to.dlg.no') + '</button>' +
      '<button class="to-btn ' + (o.danger ? 'danger' : 'pri') + '" type="button" data-dok="1">' + kHTML(o.ok) + '</button></div></div>';
    panel.appendChild(dlgEl);
    dlgEl.addEventListener('click', function(e){
      if(e.target.closest('[data-dok]')){ closeDlg(); onOk(); }
      else if(e.target.closest('[data-dx]')) closeDlg();
    });
    dlgEl.addEventListener('keydown', function(e){
      if(e.key !== 'Tab') return;
      var f = $$('button', dlgEl), i = f.indexOf(document.activeElement);
      if(e.shiftKey && i <= 0){ e.preventDefault(); f[f.length - 1].focus(); } else if(!e.shiftKey && i === f.length - 1){ e.preventDefault(); f[0].focus(); }
    });
    requestAnimationFrame(function(){ if(dlgEl){ dlgEl.classList.add('on'); var ok = $('[data-dok]', dlgEl); if(ok) ok.focus(); } });
    bindCursor(dlgEl);
  }
  function closeDlg(silent){
    if(!dlgEl) return;
    var el = dlgEl; dlgEl = null; el.parentNode && el.parentNode.removeChild(el);
    if(!silent && dlgReturn && document.contains(dlgReturn)){ try{ dlgReturn.focus({ preventScroll: true }); }catch(e){} }
  }

  // events
  function onClick(e){
    var t = e.target.closest('[data-act]'); if(!t) return;
    var act = t.getAttribute('data-act'), P = pref();
    if(t.getAttribute('aria-disabled') === 'true' && act !== 'soon') return;
    switch(act){
      case 'soon': toast(tx('to.toast.soon', { n: t.getAttribute('data-n') })); break;
      case 'blok': go('setup', 'push', { b: t.getAttribute('data-b') }); break;
      case 'next':
        if(t.hasAttribute('data-next')){ if(busy) return; var nid = t.getAttribute('data-next'); hRepl({ ch: nid }, '#' + nid); sweep(1, function(){ mount(BY[nid]); }); }
        else nav(1);
        break;
      case 'resume':
        V.bid = t.getAttribute('data-b'); S = sessOf(V.bid);
        if(V.view === 'home'){ go('setup', 'push', { b: V.bid }); }
        go('run', 'push', { b: V.bid });
        break;
      case 'drop':
        var bid = t.getAttribute('data-b');
        confirmBox({ title: 'to.dlg.drop.h', body: 'to.dlg.drop.p', ok: 'to.dlg.drop.ok', danger: true }, function(){ del('sess.' + bid); if(S && S.blok === bid) S = null; show(V.view, history.state || {}); });
        break;
      case 'mode': P.mode = t.getAttribute('data-v'); savePref(); keepScroll(vSetup); break;
      case 'tp':
        var v = t.getAttribute('data-v'), cur = tpOf(V.bid).slice(), have = {};
        scopeOf(V.bid).forEach(function(q){ have[q.tp] = 1; });
        if(v === '*') cur = []; else { var k = cur.indexOf(v); if(k >= 0) cur.splice(k, 1); else cur.push(v); if(cur.length >= Object.keys(have).length) cur = []; }
        P.tps[tpKey(V.bid)] = cur; savePref(); keepScroll(vSetup); break;
      case 'ty': P.ty = t.getAttribute('data-v'); savePref(); keepScroll(vSetup); break;
      case 'pool': P.pool = t.getAttribute('data-v'); savePref(); keepScroll(vSetup); break;
      case 'n': P.n = +t.getAttribute('data-v'); savePref(); keepScroll(vSetup); break;
      case 'sq': case 'so': case 'tm': P[act] = P[act] ? 0 : 1; savePref(); keepScroll(vSetup); break;
      case 'start': startFromSetup(); break;
      case 'hist': V.filter = 'all'; go('review', 'push', { rid: t.getAttribute('data-rid'), b: V.bid }); break;
      case 'reset':
        confirmBox({ title: 'to.dlg.reset.h', body: 'to.dlg.reset.p', vars: { blok: bnText(V.bid, B(V.bid)) }, ok: 'to.dlg.reset.ok', danger: true }, function(){
          ['sess.', 'hist.', 'stat.', 'star.'].forEach(function(p){ del(p + V.bid); }); S = null; LAST = null; vSetup(); bindCursor(panel); toast(tx('to.toast.reset'));
        });
        break;
      case 'gin': gSignIn(t); break;
      case 'gapp': V.skipApp = true; drawGate(V.gb, { s: 'out' }); break;
      case 'gcopy': copyLink(); break;
      case 'gswitch': gSwitch(); break;
      case 'gretry': gate(V.gb, V.gw, { rid: V.grid }); break;
      case 'greload': location.reload(); break;
      case 'gback': back(); break;
      case 'gout':
        if(!ACC) return;
        ACC.signOut();
        toast(tx('to.toast.out'));
        var ac = $('#toAcct', root); if(ac){ try{ ac.focus({ preventScroll: true }); }catch(x){} }
        break;
      case 'nimok': gClaim(true); break;
      case 'nimx':
        V.pv = null; drawGate(V.gb, { s: 'claim' });
        var ni = $('#toNim', root); if(ni){ try{ ni.focus(); ni.select(); }catch(x){} }
        break;
      case 'zoom': zoomOpen(t); break;
      case 'picre': var pim = $('img', t.closest('.to-fig')); if(pim){ pim.removeAttribute('src'); loadPic(pim); } break;
      case 'pick': pick(+t.getAttribute('data-o')); break;
      case 'check': check(); break;
      case 'sago': saGo(); break;
      case 'self': selfMark(); break;
      case 'rself': rselfMark(t.getAttribute('data-id')); break;
      case 'prev': nav(-1); break;
      case 'flag': flag(); break;
      case 'star': starToggle(S.blok, S.ids[S.cur], t); break;
      case 'rstar': starToggle(V.bid, t.getAttribute('data-id'), t); break;
      case 'nav': navOpen(!navIsOpen); break;
      case 'navx': navOpen(false); break;
      case 'jump': navOpen(false); jump(+t.getAttribute('data-i')); break;
      case 'finish': askFinish(); break;
      case 'pause': setPause(true); break;
      case 'unpause': setPause(false); break;
      case 'review': var rr = findRes(); V.filter = rr && rr.salah ? 'no' : (rr && rr.kosong ? 'blank' : 'all'); go('review', 'push', { rid: V.rid, b: V.bid }); break;
      case 'rf': V.filter = t.getAttribute('data-v'); keepScroll(function(){ vReview(findRes()); }, true); break;
      case 'rback': back(); break;
      case 'again': back(); break;
      case 'redo':
        var r = findRes(), bb = B(r.blok); if(!r) return;
        var ids = r.ids.filter(function(id){ var q = bb.by[id]; return q && !isOk(q, r.ans[id]); });
        ids.sort(function(x, y){ return bb.by[x].i - bb.by[y].i; });
        V.bid = r.blok; start(ids, 'latihan', tx('to.lb.redo'));
        break;
    }
  }
  function findRes(){ return (LAST && LAST.id === V.rid) ? LAST : hist(V.bid).filter(function(r){ return r.id === V.rid; })[0]; }
  function keepScroll(fn, top){
    var y = panel.scrollTop, a = document.activeElement, sel = a && a.getAttribute && a.getAttribute('data-act') ? '[data-act="' + a.getAttribute('data-act') + '"][data-v="' + (a.getAttribute('data-v') || '') + '"]' : null;
    fn(); bindCursor(panel);
    panel.scrollTop = top ? Math.min(y, (root.querySelector('.to-rf') || root).offsetTop) : y;
    if(sel){ var n = root.querySelector(sel) || root.querySelector('[data-act="' + a.getAttribute('data-act') + '"]'); if(n){ try{ n.focus({ preventScroll: true }); }catch(e){} } }
  }
  function onRadioKey(e){
    var o = e.target.closest && e.target.closest('.to-o'); if(!o || V.view !== 'run') return;
    if(e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    var list = $$('.to-o', o.parentNode), i = list.indexOf(o), n = list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length];
    // in a radio group the arrows pick as they move; checkboxes (a question that asks for every
    // right option) only move, and Space or a letter key ticks them
    e.preventDefault(); n.focus();
    if(o.getAttribute('role') !== 'checkbox' && !n.classList.contains('ok') && !n.classList.contains('no') && !n.classList.contains('dim')) pick(+n.getAttribute('data-o'));
  }
  function onKey(e){
    if(!V.open || V.view !== 'run' || !S || dlgEl || zoomEl || !B(S.blok) || e.ctrlKey || e.metaKey || e.altKey) return;
    var tg = e.target; if(tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable)) return;
    if(paused){ if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); setPause(false); } return; }
    var q = B(S.blok).by[S.ids[S.cur]], order = qOrder(S.ids[S.cur]), k = e.key, d = -1;
    if(q.t === 'tf'){ if(k === '1' || k === 'b' || k === 'B') d = 0; else if(k === '2' || k === 's' || k === 'S') d = 1; }
    // a number picks the option in that place, and so does its letter up to E; past five options
    // only numbers do, because F flags the question and J and K move
    else if(q.t !== 'sa'){ var n = '1234567'.indexOf(k); if(n < 0 && order.length <= 5) n = 'abcde'.indexOf(k.toLowerCase()); if(k.length === 1 && n >= 0 && n < order.length) d = n; }
    // a held letter key repeats; on checkboxes (ma) that would tick and untick by turns, so only
    // the first press counts there
    if(d >= 0 && !navIsOpen){ e.preventDefault(); if(e.repeat && q.ma) return; pick(order[d]); var bt = $$('.to-o', panel)[d]; if(bt) bt.focus({ preventScroll: true }); return; }
    if(k === 'ArrowRight' || k === 'j'){ if(!navIsOpen){ e.preventDefault(); nav(1); } return; }
    if(k === 'ArrowLeft' || k === 'k'){ if(!navIsOpen){ e.preventDefault(); nav(-1); } return; }
    if((k === 'f' || k === 'F') && !navIsOpen){ e.preventDefault(); flag(); return; }
    if(k === 'Enter' && !navIsOpen){
      var ae = document.activeElement;
      if(ae && ae.tagName === 'BUTTON' && !ae.classList.contains('to-o') && !ae.classList.contains('to-qt')) return;
      e.preventDefault();
      var id = S.ids[S.cur];
      if(S.mode === 'latihan' && !S.chk[id]){ if(S.ans[id] != null) check(); }
      else if(S.cur < S.ids.length - 1) nav(1); else askFinish();
    }
  }
  function bindKeys(on){
    if(on && !keysOn){ window.addEventListener('keydown', onKey); keysOn = true; }
    else if(!on && keysOn){ window.removeEventListener('keydown', onKey); keysOn = false; }
  }
  function esc2(){
    if(zoomEl){ zoomBack(); return true; }
    if(dlgEl){ closeDlg(); return true; }
    if(navIsOpen){ navOpen(false); return true; }
    if(paused && V.view === 'run'){ setPause(false); return true; }
    if(V.view !== 'home'){ back(); return true; }
    return false;
  }
  var onWide = function(){ if(navIsOpen) navOpen(false); };
  if(WIDE.addEventListener) WIDE.addEventListener('change', onWide); else if(WIDE.addListener) WIDE.addListener(onWide);

  return { preload: function(){ access().then(null, function(){}); }, mount: mountTo, leave: leave, pop: pop, esc: esc2, depth: depth, isOpen: function(){ return V.open; }, refresh: refreshHome,
    count: function(){ return MAN.banks.reduce(function(n, m){ return n + ((m && m.n) | 0); }, 0); } };
}
var TRYS = {};
Object.keys(TKIND).forEach(function(k){ TRYS[k] = makeTry(k); });
function tryOf(c){ return isTry(c) ? TRYS[c.kind] : null; }
function tryLeave(){ Object.keys(TRYS).forEach(function(k){ if(TRYS[k].isOpen()) TRYS[k].leave(); }); }


// channel list interactions
var peekOn = false, peekI = -1, pk = { x: 0, y: 0, tx: 0, ty: 0, r: 0, s: 0.6 };
if(FINE && !RM){
  rowsEl.addEventListener('pointerover', function(e){
    var b = e.target.closest('.row-b'); if(!b) return;
    var i = +b.getAttribute('data-i');
    if(i !== peekI){ peekI = i; peekIn.style.transform = 'translateY(' + (-i * 270) + 'px)'; }
    if(!peekOn){ peekOn = true; peek.classList.add('on'); wake(); }
  });
  rowsEl.addEventListener('pointerleave', function(){ peekOn = false; peek.classList.remove('on'); });
  window.addEventListener('pointermove', function(e){ pk.tx = e.clientX; pk.ty = e.clientY; }, {passive: true});
}
// true while the preview card is shown or still settling
function peekFrame(dt){
  if(!FINE || RM) return false;
  if(!peekOn && pk.s < 0.602) return false;
  var ox = pk.x; pk.x = damp(pk.x, pk.tx + 150, 9, dt); pk.y = damp(pk.y, pk.ty, 9, dt);
  pk.r = damp(pk.r, clamp((pk.x - ox) * 0.6, -12, 12), 8, dt);
  pk.s = damp(pk.s, peekOn ? 1 : 0.6, 10, dt); var sc = pk.s.toFixed(3);
  peek.style.transform = 'translate(' + pk.x.toFixed(1) + 'px,' + pk.y.toFixed(1) + 'px) translate(-50%,-50%) rotate(' + pk.r.toFixed(2) + 'deg) scale(' + sc + ')';
  return true;
}
rowsEl.addEventListener('click', function(e){
  var b = e.target.closest('.row-b'); if(!b) return;
  b.classList.add('tap'); setTimeout(function(){ b.classList.remove('tap'); }, 900);
  goChannel(b.getAttribute('data-id'), true);
});

// curtain (right to left in, left to right out)
var curtain = $('#curtain'), cs = $$('#curtain > i'), busy = false;
function setX(x, snap){
  if(snap) curtain.classList.remove('move');
  cs.forEach(function(el){ el.style.transform = 'translateX(' + x + ')'; });
  if(snap) void curtain.offsetWidth;
}
function sweep(dir, mid, done){
  busy = true;
  // without the animation, let a pending history.back() land before reconciling
  if(RM){ mid(); busy = false; if(done) done(); setTimeout(sync, 120); return; }
  swish();
  setX(dir > 0 ? '103%' : '-103%', true);
  curtain.classList.add('move');
  requestAnimationFrame(function(){ requestAnimationFrame(function(){ setX('0%'); }); });
  setTimeout(function(){
    mid();
    requestAnimationFrame(function(){ requestAnimationFrame(function(){
      setX(dir > 0 ? '-103%' : '103%');
      setTimeout(function(){
        curtain.classList.remove('move'); setX('103%', true);
        busy = false; if(done) done(); sync();
      }, 760);
    }); });
  }, 740);
}

// channel panel
var panel = $('#panel'), home = $('#home'), openId = null, internal = false, lastFocus = null, internalT = 0;
function buildPanel(c){
  tryLeave();
  if(isTry(c)){ tryOf(c).mount(c); bindCursor(panel); return; }
  var i = CH.indexOf(c), n = CH[(i + 1) % CH.length], url = linkOf(c.id);
  var ttl = c.name.split(' ').map(function(w, k){ return '<span class="w"><i style="--cd:' + (0.14 + k * 0.08) + 's">' + esc(w) + '</i></span>'; }).join(' ');
  panel.innerHTML =
    '<div class="p-bar"><button class="back mag" type="button" id="backBtn" data-cur="balik"><b>←</b> ' + kHTML('ch.back') + '</button>' + kHTML('ch.crumb', { n: c.num, total: TOTAL }, 'span', 'p-crumb') + '</div>' +
    '<div class="p-wrap">' +
      '<div class="p-hero" data-ch="' + esc(c.id) + '"><span class="p-num" aria-hidden="true">' + c.num + '</span>' +
        '<p class="lbl p-rv" style="--pd:.05s">' + esc(c.tag) + '</p>' +
        '<h2 class="p-ttl">' + ttl + '</h2>' +
        '<p class="p-sub p-rv" style="--pd:.35s">' + esc(c.sub) + '</p></div>' +
      // a note the admin can add to this channel's page; empty, it does not show
      '<p class="p-note p-rv" style="--pd:.4s" data-k="ch.' + esc(c.id) + '.note" data-opt data-empty data-ml data-ph="Catatan buat channel ini (kosong = tidak tampil)"></p>' +
      '<a class="folder p-rv' + (url ? '' : ' empty') + '" style="--pd:.45s" data-cur="buka" data-ch="' + esc(c.id) + '" ' +
        (url ? 'href="' + esc(url) + '" target="_blank" rel="noopener noreferrer"' : 'href="#" role="button" aria-disabled="true"') + '>' +
        '<span class="f-back">' + kHTML('ch.folder.tab', { n: c.num }, 'span', 'f-tab') + '</span>' +
        '<span class="f-paper f-p1" aria-hidden="true"></span>' +
        '<span class="f-paper f-p2" aria-hidden="true"><b>' + esc(c.name) + '</b><span class="f-lines"></span>' + kHTML('ch.folder.stamp', null, 'span', 'f-stamp') + '</span>' +
        '<span class="f-front">' + kHTML('ch.folder.k', null, 'span', 'f-k') +
          '<span class="f-t">' + kHTML(url ? 'ch.folder.open' : 'ch.folder.wait') + ' <i aria-hidden="true">↗</i></span>' +
          (url ? '<span class="f-u">' + esc(prettyUrl(url)) + '</span>' : kHTML('ch.folder.nourl', null, 'span', 'f-u')) + '</span>' +
      '</a>' +
      '<div class="p-next p-rv" style="--pd:.55s"><span class="lbl">' + c.num + ' / ' + TOTAL + '</span>' +
        '<button class="nextb" type="button" data-next="' + n.id + '" data-cur="lanjut">' + kHTML('ch.next', null, 'span', 'lbl') + '<strong>' + esc(n.name) + ' →</strong></button></div>' +
    '</div>';
  panel.scrollTop = 0;
  $('#backBtn', panel).addEventListener('click', closeViaHistory);
  var fo = $('.folder', panel);
  fo.addEventListener('click', function(e){ if(fo.classList.contains('empty')){ e.preventDefault(); toast(tx('ch.nolink')); } });
  $('.nextb', panel).addEventListener('click', function(){
    if(busy) return;
    var id = this.getAttribute('data-next'); hRepl({ch: id}, '#' + id);
    sweep(1, function(){ mount(BY[id]); });
  });
  bindCursor(panel);
}
function mount(c){
  buildPanel(c);
  panel.classList.remove('show');
  panel.classList.add('on');
  H.classList.add('lock');
  home.setAttribute('aria-hidden', 'true');
  openId = c.id;
  pageTitle();
  requestAnimationFrame(function(){ requestAnimationFrame(function(){ panel.classList.add('show'); }); });
}
function unmount(){
  tryLeave();
  panel.classList.remove('on', 'show', 'to-running'); panel.innerHTML = '';
  H.classList.remove('lock'); home.removeAttribute('aria-hidden');
  openId = null; pageTitle();
  if(lastFocus && lastFocus.focus){ try{ lastFocus.focus({preventScroll: true}); }catch(e){} }
}
// the tab title: the portal's own, or the open channel's
function pageTitle(){
  var c = openId && BY[openId], t = c ? tx('app.title.ch', { name: c.name }) : tx('app.title');
  if(document.title !== t) document.title = t;
}
function goChannel(id, push){
  var c = BY[id]; if(!c || busy) return;
  if(isTry(c)) tryOf(c).preload();
  if(!openId) lastFocus = document.activeElement;
  if(push) hPush({ch: id}, '#' + id);
  sweep(1, function(){ mount(c); }, function(){ try{ panel.focus({preventScroll: true}); }catch(e){} });
}
function goHome(){ if(busy || !openId) return; sweep(-1, unmount); }
function closeViaHistory(){
  if(busy) return;
  if(history.state && history.state.ch){
    var n = 1 + ((isTry(BY[history.state.ch]) && history.state.d) ? history.state.d : 0);
    internal = true; clearTimeout(internalT); internalT = setTimeout(function(){ internal = false; }, 1200);
    if(n > 1) history.go(-n); else history.back();
  }
  goHome();
}
function sync(){
  var s = history.state, want = s && s.ch && BY[s.ch] ? s.ch : null;
  if(want === openId){ var t = tryOf(BY[want]); if(t && t.isOpen()) t.pop(s); return; }
  if(want && !openId) goChannel(want, false);
  else if(!want && openId) sweep(-1, unmount);
  else if(want && openId) sweep(1, function(){ mount(BY[want]); });
}
window.addEventListener('popstate', function(){
  if(internal){ internal = false; return; }
  if(!busy) sync();
});
window.addEventListener('keydown', function(e){
  if(e.key !== 'Escape') return;
  if(!openId) return;
  var t = tryOf(BY[openId]); if(t && t.esc()) return;
  closeViaHistory();
});
// a channel hash typed or pasted into an already open tab
window.addEventListener('hashchange', function(){
  var h = location.hash.replace('#', '');
  if(!BY[h] || openId || busy) return;
  hRepl({ch: h}, '#' + h);
  goChannel(h, false);
});
var hash0 = location.hash.replace('#', '');
if(BY[hash0]){
  hRepl(null, location.href.split('#')[0]);
  hPush({ch: hash0}, '#' + hash0);
  mount(BY[hash0]);
}

// in-page jumps and the brand button
function jumpTo(el){
  var y = el.getBoundingClientRect().top + (window.scrollY || window.pageYOffset) - 40;
  window.scrollTo({ top: y, behavior: RM ? 'auto' : 'smooth' });
}
$$('[data-jump]').forEach(function(a){
  a.addEventListener('click', function(e){ e.preventDefault(); if(openId) return; jumpTo(document.getElementById(a.getAttribute('data-jump'))); });
});
$('#homeBtn').addEventListener('click', function(e){
  e.preventDefault();
  if(openId) closeViaHistory(); else window.scrollTo({ top: 0, behavior: RM ? 'auto' : 'smooth' });
});
// The section links sit centred in the bar (wide screens only, shell.css). Links the admin made
// longer could run into the brand or the buttons: then they move midway between the two
// (.nav-flow), and where even that is too narrow they step aside (.nav-tight).
var barEl = $('#bar'), navEl = $('.bar-nav'), brandEl = $('#homeBtn'), barR = $('.bar-r');
function navHits(){
  var n = navEl.getBoundingClientRect(), first = $$('.bar-r > *').filter(function(e){ return e.getClientRects().length; })[0];
  var right = first ? first.getBoundingClientRect().left : window.innerWidth;
  return n.left - 16 < brandEl.getBoundingClientRect().right || n.right + 16 > right;
}
function fitNav(){
  if(!navEl || !barR) return;
  barEl.classList.remove('nav-tight', 'nav-flow');
  if(getComputedStyle(navEl).display === 'none') return;
  if(navHits()) barEl.classList.add('nav-flow');
  if(navHits()) barEl.classList.replace('nav-flow', 'nav-tight');
}

// footer: filling wordmark and Palembang clock
var big = $('#big'), bigO = $('.big-o'), bigG = $('#bigG'), foot = $('.foot'), clock = $('#clockT') || $('#clock'), footP = 0;
beat.listeners.push(function(){
  if(RM || !vis.foot || openId || footP < 0.97 || !bigG.animate) return;
  try{ bigG.animate([{ opacity: 0 }, { opacity: 0.9, offset: 0.14 }, { opacity: 0 }], { duration: 950, easing: 'ease-out' }); }catch(e){}
});
function bigFit(){
  big.style.fontSize = '100px';
  var w = bigO.scrollWidth, cw = big.clientWidth;
  if(w > 0 && cw > 0) big.style.fontSize = Math.floor(100 * cw / w * 0.995 * 100) / 100 + 'px';
}
var fillS = '';
function footFrame(){
  var top = OFF.footTop - (window.scrollY || window.pageYOffset || 0), vh = OFF.vh;
  var p = clamp((vh - top) / Math.max(1, Math.min(OFF.footH, vh) * 0.95), 0, 1);
  footP = p;
  var f = ((1 - p) * 100).toFixed(1) + '%';
  if(f !== fillS){ fillS = f; big.style.setProperty('--fill', f); }
}
function tick(){
  var s = '';
  try{ s = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()); }
  catch(e){ var d = new Date(Date.now() + 7 * 3600e3); s = ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2); }
  // only the time changes; the words around it are a page text (left alone while the admin types in it)
  kLive(clock, 'foot.clock', { time: s });
}
tick(); setInterval(tick, 15000);

// "100% Polyester": each click drops the clip somewhere random for exactly 3.5 s, sound included.
// The windows are muted videos that ignore the pointer, so whatever sits under them stays clickable.
// The sound runs through Web Audio because iPhones let only one unmuted video play at a time,
// and spam-clicking should stack every copy.
var poly = (function(){
  var DUR = 3.5, CAP = TOUCH ? 6 : 10;
  var layer = null, C = null, ci = 0, noVideo = false, players = [], pool = [], live = [], zTop = 0, warmed = false;
  var buf = null, bufP = null, lead = 0, bus = null, busAC = null, sessPrev = null, restT = 0;

  // formats the browser claims it can play, best first
  function cands(){
    if(C) return C;
    var t = document.createElement('video'), rank = { probably: 2, maybe: 1 };
    var f = [
      { url: '/media/poly.mp4', type: 'video/mp4', r: rank[t.canPlayType('video/mp4; codecs="avc1.64001F"')] || 0 },
      { url: '/media/poly.webm', type: 'video/webm', r: rank[t.canPlayType('video/webm; codecs="vp9"')] || 0 }
    ];
    var ok = f.filter(function(x){ return x.r > 0; }); if(!ok.length) ok = f;
    ok.sort(function(a, b){ return b.r - a.r; });
    C = ok.map(function(x){ return { type: x.type, url: x.url }; });
    if(!C.length) noVideo = true;
    return C;
  }
  function urlOf(c){ return c.url; }
  function ready(){
    if(noVideo) return false;
    if(!layer){ layer = document.createElement('div'); layer.className = 'poly-l'; layer.setAttribute('aria-hidden', 'true'); B.appendChild(layer); }
    cands();
    return !noVideo;
  }

  // players are reusable video windows; an instance is one click
  function player(){
    var w = document.createElement('div'), v = document.createElement('video');
    w.className = 'poly-w';
    v.muted = true; v.defaultMuted = true; v.setAttribute('muted', '');
    v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
    v.setAttribute('disablepictureinpicture', ''); v.setAttribute('disableremoteplayback', ''); v.setAttribute('x-webkit-airplay', 'deny');
    v.preload = 'auto'; v.tabIndex = -1;
    w.appendChild(v); layer.appendChild(w);
    var P = { w: w, v: v, ci: ci, I: null, gen: 0, loaded: false, anim: null };
    v.addEventListener('loadeddata', function(){ P.loaded = true; });
    v.addEventListener('playing', function(){ if(P.I && P.I.pend) begin(P.I); });
    v.addEventListener('seeked', function(){ if(P.I && P.I.pend && !v.paused) begin(P.I); });
    v.addEventListener('error', function(){ fail(P); });
    players.push(P);
    v.src = urlOf(C[ci]);
    return P;
  }
  function kick(P){
    var I = P.I, gen = ++P.gen, pr;
    try{ pr = P.v.play(); }catch(e){}
    if(pr && pr.catch) pr.catch(function(err){
      if(P.gen !== gen || !I || P.I !== I || !I.pend) return;
      if(err && err.name === 'NotAllowedError'){ P.I = null; I.P = null; park(P); begin(I); }
    });
  }
  function park(P){
    P.gen++;
    P.w.classList.remove('on');
    if(P.anim){ try{ P.anim.cancel(); }catch(e){} P.anim = null; }
    try{ P.v.pause(); }catch(e){}
    try{ if(P.v.currentTime > 0.001) P.v.currentTime = 0; }catch(e){}
    if(players.indexOf(P) >= 0 && pool.indexOf(P) < 0) pool.push(P);
  }
  function scrap(P){
    var k = players.indexOf(P); if(k < 0) return;
    players.splice(k, 1);
    var j = pool.indexOf(P); if(j >= 0) pool.splice(j, 1);
    var I = P.I; P.I = null; P.gen++;
    try{ P.v.pause(); P.v.removeAttribute('src'); P.v.load(); }catch(e){}
    if(P.w.parentNode) P.w.parentNode.removeChild(P.w);
    if(I){ I.P = null; if(I.pend) begin(I); }
  }
  function fail(P){
    if(players.indexOf(P) < 0 || !P.v.error) return;
    // it played before, so this device ran out of decoders: keep fewer windows from now on
    if(P.loaded){ CAP = Math.max(2, Math.min(CAP, players.length - 1)); scrap(P); return; }
    if(P.ci === ci) ci++;
    if(ci >= C.length){ noVideo = true; players.slice().forEach(scrap); return; }
    P.ci = ci; P.v.src = urlOf(C[ci]);
    if(P.I && P.I.pend) kick(P);
  }
  function place(P){
    var W = layer.clientWidth || window.innerWidth, H = layer.clientHeight || window.innerHeight, cs = getComputedStyle(layer);
    var L = parseFloat(cs.paddingLeft) || 0, T = parseFloat(cs.paddingTop) || 0;
    var R = W - (parseFloat(cs.paddingRight) || 0), Bo = H - (parseFloat(cs.paddingBottom) || 0), vv = window.visualViewport;
    if(vv && vv.scale > 1.01){ L = Math.max(L, vv.offsetLeft); T = Math.max(T, vv.offsetTop); R = Math.min(R, vv.offsetLeft + vv.width); Bo = Math.min(Bo, vv.offsetTop + vv.height); }
    var m = Math.min(W, H) < 500 ? 10 : 18, aw = R - L - 2 * m, ah = Bo - T - 2 * m;
    // about 8% of the screen area: small on phones, medium on laptops and monitors
    var w = Math.max(96, Math.min(clamp(Math.sqrt(W * H) * 0.37, 150, 520), aw, ah * 16 / 9)), h = w * 9 / 16;
    var x = L + m + Math.random() * Math.max(0, aw - w), y = T + m + Math.random() * Math.max(0, ah - h);
    var s = P.w.style;
    s.width = Math.round(w) + 'px'; s.height = Math.round(h) + 'px'; s.left = Math.round(x) + 'px'; s.top = Math.round(y) + 'px';
  }
  // the window's whole life as one compositor animation: a quick pop in, then gone at exactly 3.5 s
  // even if the page is busy (the timer below only tidies up afterwards)
  function life(el){
    if(!el.animate) return null;
    var ms = DUR * 1000, k = [{ transform: 'none', offset: 0 }, { transform: 'none', offset: 1 - 0.5 / ms }, { transform: 'scale(0)', offset: 1 }];
    if(!RM) k = [{ transform: 'scale(.86)', offset: 0, easing: 'cubic-bezier(.2,.8,.3,1)' }, { transform: 'scale(1.02)', offset: 132 / ms, easing: 'cubic-bezier(.2,.8,.3,1)' }, { transform: 'none', offset: 240 / ms }].concat(k.slice(1));
    try{ return el.animate(k, { duration: ms, fill: 'forwards' }); }catch(e){ return null; }
  }
  function spawn(){
    var I = { P: null, pend: true, t0: 0, timer: 0, safe: 0, src: null, g: null }, P = null;
    live.push(I);
    if(ready()){
      P = pool.pop() || null;
      if(!P && players.length < CAP) P = player();
      // at the cap the oldest window jumps here and starts over
      for(var i = 0; !P && i < live.length - 1; i++){ if(live[i].P){ P = live[i].P; live[i].P = null; P.I = null; end(live[i], true); } }
    }
    if(!P){ begin(I); return; }
    I.P = P; P.I = I;
    P.w.classList.remove('on');
    if(P.anim){ try{ P.anim.cancel(); }catch(e){} P.anim = null; }
    place(P);
    try{ if(P.v.currentTime > 0.001) P.v.currentTime = 0; }catch(e){}
    kick(P);
    if(P.v.readyState >= 3 && !P.v.seeking) begin(I);
    else I.safe = setTimeout(function(){
      if(!I.pend) return;
      if(I.P){ var q = I.P; q.I = null; I.P = null; park(q); }
      begin(I);
    }, 1500);
  }
  function begin(I){
    if(!I.pend) return;
    I.pend = false; clearTimeout(I.safe);
    var a = null;
    if(I.P){ var P = I.P; P.w.style.zIndex = String(++zTop); P.w.classList.add('on'); a = P.anim = life(P.w); }
    I.t0 = performance.now();
    // the animation's clock starts at the first painted frame, so tidy up when it says so; the timer is a safety net
    if(a && a.finished){ a.finished.then(function(){ end(I, false); }, function(){}); I.timer = setTimeout(function(){ end(I, false); }, DUR * 1000 + 1500); }
    else I.timer = setTimeout(function(){ end(I, false); }, DUR * 1000);
    voice(I, 0); mix();
  }
  function end(I, early){
    var k = live.indexOf(I); if(k < 0) return;
    live.splice(k, 1);
    clearTimeout(I.timer); clearTimeout(I.safe); I.pend = false;
    hush(I, early);
    var P = I.P; I.P = null;
    if(P){ P.I = null; park(P); }
    mix(); rest();
  }

  // sound
  // bus -> compressor (tames stacked copies) -> soft clipper (rounds off whatever still pokes above full scale)
  function busOf(ac){
    if(bus && busAC === ac) return bus;
    busAC = ac; bus = ac.createGain(); bus.gain.value = 1;
    var lim = ac.createDynamicsCompressor(), pre = ac.createGain(), sh = ac.createWaveShaper();
    try{ lim.threshold.value = -2; lim.knee.value = 1; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.1; }catch(e){}
    pre.gain.value = 0.5; sh.curve = softCurve();
    bus.connect(lim); lim.connect(pre); pre.connect(sh); sh.connect(ac.destination);
    return bus;
  }
  // input is pre-scaled by 0.5, so the curve covers -2..2: straight up to 0.86, then eases into 1.0
  function softCurve(){
    var n = 2048, c = new Float32Array(n), K = 0.86;
    for(var i = 0; i < n; i++){
      var u = (i / (n - 1)) * 4 - 2, a = Math.abs(u), y = a <= K ? a : K + (1 - K) * Math.tanh((a - K) / (1 - K));
      c[i] = u < 0 ? -y : y;
    }
    return c;
  }
  function decodeWith(ctx, u){
    return new Promise(function(res){
      var fin = false; function d(b){ if(!fin){ fin = true; res(b || null); } }
      try{ var r = ctx.decodeAudioData(u.buffer.slice(0), d, function(){ d(null); }); if(r && r.then) r.then(d, function(){ d(null); }); }catch(e){ d(null); }
    });
  }
  function decode(){
    if(bufP) return bufP;
    bufP = fetch('/media/poly.mp3').then(function(r){ return r.ok ? r.arrayBuffer() : null; }).catch(function(){ return null; }).then(function(ab){
      if(!ab) return null;
      var u = new Uint8Array(ab), O = window.OfflineAudioContext || window.webkitOfflineAudioContext, oc = null;
      try{ if(O) oc = new O(2, 48000, 48000); }catch(e){ oc = null; }
      return (oc ? decodeWith(oc, u) : Promise.resolve(null)).then(function(b){ return b || (AC ? decodeWith(AC, u) : null); });
    }).then(function(b){ if(b) setBuf(b); else bufP = null; return b; });
    return bufP;
  }
  function setBuf(b){
    buf = b; lead = 0;
    // some MP3 decoders keep the encoder's lead-in silence; skip it so picture and sound start together
    try{
      var chs = [], n = Math.min(b.length, Math.round(b.sampleRate * 0.08));
      for(var c = 0; c < b.numberOfChannels; c++) chs.push(b.getChannelData(c));
      search: for(var i = 0; i < n; i++){ for(var k = 0; k < chs.length; k++){ if(Math.abs(chs[k][i]) > 0.02){ lead = i / b.sampleRate; break search; } } }
    }catch(e){ lead = 0; }
    // clicks that came in before the sound was ready join in at the right spot
    var now = performance.now();
    live.forEach(function(I){ if(!I.pend && !I.src) voice(I, (now - I.t0) / 1000); });
    mix();
  }
  function voice(I, off){
    if(!buf || !AC || !bus || I.src) return;
    off = off || 0;
    var from = lead + off, dur = Math.min(DUR - off, buf.duration - from);
    if(dur < 0.03) return;
    try{
      var s = AC.createBufferSource(), g = AC.createGain();
      s.buffer = buf; s.connect(g); g.connect(bus);
      s.onended = function(){ try{ s.disconnect(); g.disconnect(); }catch(e){} };
      s.start(AC.currentTime, from, dur);
      I.src = s; I.g = g;
    }catch(e){}
  }
  function hush(I, early){
    var s = I.src, g = I.g; I.src = I.g = null;
    if(!s || !early || !AC) return;
    try{ var t = AC.currentTime; g.gain.setTargetAtTime(0, t, 0.008); s.stop(t + 0.06); }catch(e){}
  }
  // scale the bus by 1/sqrt(copies) so a stack of copies stays about as loud as one
  function mix(){
    if(!bus || !AC) return;
    var n = 0; for(var i = 0; i < live.length; i++) if(live[i].src) n++;
    try{ bus.gain.setTargetAtTime(1 / Math.sqrt(Math.max(1, n)), AC.currentTime, 0.03); }catch(e){}
  }
  // iPhone: play through the silent switch like a normal video would
  function session(){
    var a = navigator.audioSession; if(!a) return;
    try{ if(sessPrev === null) sessPrev = a.type; if(a.type !== 'playback') a.type = 'playback'; }catch(e){}
  }
  // after the last clip: hand the audio session back and let the audio context sleep
  function rest(){
    clearTimeout(restT);
    if(live.length) return;
    restT = setTimeout(function(){
      if(live.length || soundOn) return;
      var a = navigator.audioSession;
      if(a && sessPrev !== null){ try{ a.type = sessPrev; }catch(e){} sessPrev = null; }
      if(AC && AC.state === 'running'){ try{ AC.suspend(); }catch(e){} }
    }, 1500);
  }

  function play(){
    session();
    var ac = audio();
    if(ac){ busOf(ac); decode(); }
    spawn();
  }
  // get the first click ready ahead of time: sound decoded, two windows loaded
  function warm(){
    if(warmed || !polyBtn) return;
    warmed = true;
    if(!ready()) return;
    decode();
    while(!noVideo && players.length < Math.min(2, CAP)) pool.push(player());
  }
  function stopAll(){ live.slice().forEach(function(I){ end(I, true); }); }
  document.addEventListener('visibilitychange', function(){ if(document.hidden) stopAll(); });
  window.addEventListener('pagehide', stopAll);
  // delegated from the lede, because the ending (and with it the button) can change after load
  if(ledeEnd){
    var onBtn = function(fn){ return function(e){ if(e.target.closest && e.target.closest('#polyBtn')) fn(e); }; };
    ledeEnd.addEventListener('click', onBtn(play));
    ledeEnd.addEventListener('mousedown', onBtn(function(e){ if(e.detail > 1) e.preventDefault(); }));
    ledeEnd.addEventListener('pointerover', onBtn(warm));
    ledeEnd.addEventListener('focusin', onBtn(warm));
    ledeEnd.addEventListener('touchstart', onBtn(warm), { passive: true });
  }
  return { warm: warm };
})();

// cursor and magnetic buttons (fine pointers only)
var cd = $('#cd'), cr = $('#cr'), crt = $('#crt'), cur = { x: -100, y: -100, rx: -100, ry: -100, seen: false };
function bindCursor(root){
  if(!FINE || RM) return;
  $$('[data-cur], a, button, .heart-c', root).forEach(function(el){
    if(el.__cur) return; el.__cur = 1;
    el.addEventListener('pointerenter', function(){
      var lab = el.getAttribute('data-cur') || (el.classList.contains('heart-c') ? 'putar' : '');
      // the word is a page text (app.cur.<word>) when one is declared for it
      if(lab && lab !== 'true'){ crt.textContent = copyEntry('app.cur.' + lab) ? tx('app.cur.' + lab) : lab; cr.classList.add('lab'); } else cr.classList.add('big');
    });
    el.addEventListener('pointerleave', function(){ cr.classList.remove('big', 'lab'); });
  });
  $$('.mag', root).forEach(function(el){
    if(el.__mag) return; el.__mag = 1;
    el.addEventListener('pointermove', function(e){
      var r = el.getBoundingClientRect();
      el.style.transform = 'translate(' + ((e.clientX - (r.left + r.width / 2)) * 0.2).toFixed(1) + 'px,' + ((e.clientY - (r.top + r.height / 2)) * 0.2).toFixed(1) + 'px)';
    });
    el.addEventListener('pointerleave', function(){ el.style.transform = ''; });
  });
}
if(FINE && !RM){
  window.addEventListener('pointermove', function(e){
    cur.x = e.clientX; cur.y = e.clientY;
    if(!cur.seen){ cur.seen = true; cur.rx = cur.x; cur.ry = cur.y; }
    cd.style.transform = 'translate(' + cur.x + 'px,' + cur.y + 'px)';
    wake();
  }, {passive: true});
  document.addEventListener('pointerleave', function(){ cd.style.opacity = cr.style.opacity = '0'; });
  document.addEventListener('pointerenter', function(){ cd.style.opacity = cr.style.opacity = '1'; });
}
bindCursor(document);
// Modal dialogs (photo viewer, lecturer card, search) and full screen live in the browser's top
// layer, above every z-index, so the cursor drawn in the page vanished behind them. The dot and
// ring are popovers instead, raised back on top whenever a dialog or full screen opens.
if(FINE && !RM && cd && cd.showPopover){
  var raiseCursor = function(){
    [cd, cr].forEach(function(e){
      try { if(e.matches(':popover-open')) e.hidePopover(); e.showPopover(); } catch(_){}
    });
  };
  cd.setAttribute('popover', 'manual'); cr.setAttribute('popover', 'manual');
  raiseCursor();
  var showModal0 = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function(){ showModal0.apply(this, arguments); raiseCursor(); };
  document.addEventListener('fullscreenchange', raiseCursor);
}
// true while the ring is still catching up with the pointer
function cursorFrame(dt){
  if(!FINE || RM) return false;
  cur.rx = damp(cur.rx, cur.x, 14, dt); cur.ry = damp(cur.ry, cur.y, 14, dt);
  var tf = 'translate(' + cur.rx.toFixed(1) + 'px,' + cur.ry.toFixed(1) + 'px)';
  if(tf !== cur.tf){ cur.tf = tf; cr.style.transform = tf; }
  return Math.abs(cur.rx - cur.x) + Math.abs(cur.ry - cur.y) > 0.3;
}

// sizing
function fitTitle(){
  ttlEl.style.fontSize = '100px';
  var w = sk.offsetWidth, cw = ttlEl.parentElement.clientWidth;
  var shortLand = window.innerWidth > window.innerHeight && window.innerHeight < 540;
  if(w > 0 && cw > 0) ttlEl.style.fontSize = (100 * cw * (shortLand ? 0.68 : 1) / w * 0.994).toFixed(2) + 'px';
}
// Everything that depends on the viewport size. Runs on resize and once fonts land, never per frame.
function measureAll(){
  try{ fitTitle(); }catch(e){}
  try{ haloSize(); }catch(e){}
  try{ mqSize(); }catch(e){}
  try{ progBuild(); }catch(e){}
  try{ bigFit(); }catch(e){}
  try{ if(!ldDone) ldSize(); }catch(e){}
  try{ fitNav(); }catch(e){}
  reflow();
  try{ pulse.measure(); }catch(e){}
  progFrame(window.scrollY || 0, true);
}
var rsT = 0, lastW = window.innerWidth, lastH = window.innerHeight;
window.addEventListener('resize', function(){
  clearTimeout(rsT);
  rsT = setTimeout(function(){
    var w = window.innerWidth, h = window.innerHeight;
    // phones fire resize when the address bar slides; svh-based layout does not change, so skip the work
    if(TOUCH && w === lastW && Math.abs(h - lastH) < 160){ lastH = h; return; }
    lastW = w; lastH = h;
    measureAll(); if(RM) staticDraw();
  }, 140);
});
if(document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ try{ fitTitle(); bigFit(); mqSize(); haloSize(); fitNav(); reflow(); pulse.measure(); }catch(e){} });
measureAll();

// main loop. It runs only while something on screen moves: the hero, the marquee, the scroll
// heart, the footer, the cursor ring or the channel preview. Between those (the schedule, the
// lecturer list, the 3D explorer) it stops, and a scroll or pointer move starts it again.
last = performance.now(); sy = window.scrollY || 0; loopOn = true;
function frame(now){
  raf = 0;
  var dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now; T += dt;
  var y = window.scrollY || window.pageYOffset || 0;
  var v = (y - sy) / dt; sy = y; sv = damp(sv, openId ? 0 : v, 8, dt);
  var busy = false;
  if(!openId){
    beatStep(dt, sv);
    progFrame(y);
    if(vis.hero){ heroFrame(dt, T, y, sv); busy = true; }
    if(vis.mq){ mqFrame(dt, sv); busy = true; }
    if(vis.pulse){ pulse.frame(dt, T); busy = true; } else pulseActive = false;
    if(vis.foot){ footFrame(); busy = true; }
    if(peekFrame(dt)) busy = true;
  }
  if(cursorFrame(dt)) busy = true;
  if(Math.abs(sv) > 4) busy = true;
  // a few spare frames after the last movement so damped values settle
  idleN = busy ? 0 : idleN + 1;
  if(idleN < 12 && !document.hidden) raf = requestAnimationFrame(frame);
}
function wake(){
  if(!loopOn || raf || RM || document.hidden) return;
  idleN = 0;
  if(performance.now() - last > 100) last = performance.now() - 16;
  raf = requestAnimationFrame(frame);
}
function staticDraw(){
  progFrame(window.scrollY || 0);
  heroFrame(0.016, 0, 0);
  pulse.frame(0.016, 1.5, true);
  footFrame();
}
if(RM){
  pulse.still();
  staticDraw();
  window.addEventListener('scroll', function(){ progFrame(window.scrollY || 0); footFrame(); }, {passive: true});
} else {
  window.addEventListener('scroll', wake, {passive: true});
  wake();
  document.addEventListener('visibilitychange', function(){
    if(document.hidden){ if(raf) cancelAnimationFrame(raf); raf = 0; }
    else { last = performance.now(); wake(); }
  });
}

return {
  toast: toast,
  jumpTo: jumpTo,
  setChannels: setChannels,
  beat: beat,
  panelOpen: function(){ return !!openId; },
  // texts from the live editor that the shell builds itself
  setTexts: function(t){
    TXT = t && typeof t === 'object' ? t : {};
    // the endings: the admin's list (one empty line at most), or the shipped one again after a reset
    var ends = t && typeof t['hero.ends'] === 'string' ? t['hero.ends'].split('\n').map(function(x){ return x.trim(); }).filter(function(x, i, a){ return x || a.indexOf('') === i; }) : ENDS0;
    if(ends.join('|') !== ENDS.join('|')) setEnding(ends);
    // the title is laid out letter by letter; the title, the marquee and the footer wordmark are
    // sized to their words, so a changed word is measured again
    buildTitle(tx('hero.ttl'));
    try{ fitTitle(); mqSize(); bigFit(); fitNav(); }catch(e){}
    pageTitle();
    wake();
  },
  // page content moved (a section mounted or grew): refresh the cached offsets only
  relayout: reflow,
  measure: measureAll,
  wake: wake,
  observeReveal: function(root){ $$('.rv', root).forEach(function(el){ if(io) io.observe(el); else el.classList.add('in'); }); },
  lubdub: lubdub
};
}
