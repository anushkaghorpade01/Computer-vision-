import './atlas.css';
import { CATEGORY_LABEL } from './questions.js';
import { TUTORIAL } from './tutorial.js';
import { qrCanvas } from './qr.js';
import { mapsQrUrl } from './links.js';

const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); }
  for (const k of kids.flat(2)) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
};
const safe = (u) => { try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : null; } catch { return null; } };
const link = (href, text) => { const u = safe(href); return u ? h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, text) : text; };
export const fmtTime = (ms) => { const s = Math.round(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
export const fmtCoord = (lat, lng) => `${Math.abs(lat).toFixed(3)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lng).toFixed(3)}° ${lng >= 0 ? 'E' : 'W'}`;
const km = (n) => `${n.toLocaleString('en')} km`;
export const FLAG_COLORS = ['#e8b93a', '#e5534b', '#4aa3ff', '#46c37b', '#c07cf0', '#ffffff'];
const COLOR_NAMES = ['Gold', 'Red', 'Blue', 'Green', 'Violet', 'White'];

/** All presentation. Behaviour is reached through the `a` actions object; nothing here touches the Earth, camera or tracker. Every control is a real button so mouse, keyboard, touch and the finger-dwell pointer all work. */
export class AtlasUI {
  constructor(a, { assetUrl = (f) => f } = {}) {
    this.a = a; this.assetUrl = assetUrl; this.toastT = 0; this.screen = 'home';
    this.root = h('div', { id: 'atlas' });
    this.top = h('div', { id: 'at-top' }, this.backBtn = h('button', { class: 'quiet', onclick: () => a.home() }, '‹ Home'), this.titleEl = h('span', { id: 'at-title' }), h('span', { class: 'topr' }, h('button', { class: 'quiet help', 'aria-label': 'Gesture guide', title: 'Gesture guide', onclick: () => this.gestureGuide() }, '?'), h('button', { class: 'quiet', 'aria-label': 'Settings', title: 'Settings', onclick: () => a.settings() }, 'Settings')));
    this.hud = h('div', { id: 'at-hud' }); this.side = h('div', { id: 'at-side' }); this.bottom = h('div', { id: 'at-bottom' }); this.hintEl = h('div', { id: 'at-hint' }); this.center = h('div', { id: 'at-center' });
    this.toastEl = h('div', { id: 'at-toast', role: 'status' }); this.banner = h('div', { id: 'at-banner', hidden: true }); this.modal = h('div', { id: 'at-modal', hidden: true });
    this.ringEl = h('div', { id: 'at-ring' }); this.ringEl.innerHTML = '<svg viewBox="0 0 84 84" width="84" height="84"><circle class="bg" cx="42" cy="42" r="36"/><circle class="fg" cx="42" cy="42" r="36" transform="rotate(-90 42 42)" stroke-dasharray="226.2" stroke-dashoffset="226.2"/></svg>';
    this.fg = this.ringEl.querySelector('.fg'); this.stage = h('canvas', { id: 'at-stage' });
    this.cursor = h('div', { id: 'at-cursor' }); this.cursor.innerHTML = '<svg viewBox="0 0 48 48" width="48" height="48"><circle class="bg" cx="24" cy="24" r="18"/><circle class="fg" cx="24" cy="24" r="18" transform="rotate(-90 24 24)" stroke-dasharray="113.1" stroke-dashoffset="113.1"/><circle class="dot" cx="24" cy="24" r="3.5"/></svg>'; this.cfg = this.cursor.querySelector('.fg');
    this.peekEl = h('div', { id: 'at-peek', hidden: true }); this.root.append(this.top, this.center, this.hud, this.side, this.peekEl, this.bottom, this.toastEl, this.banner, this.modal);
    document.body.append(this.stage, this.root, this.ringEl, this.cursor);
    // the mouse wheel zooms the Earth even over the side panels (the page-level handler does the zoom); hold Shift to scroll a panel instead
    this.root.addEventListener('wheel', (e) => { if (!e.shiftKey && e.target.closest?.('#at-side, #at-peek')) e.preventDefault(); }, { passive: false });
    this.bottom.append(this.hintEl);
    addEventListener('keydown', (e) => {
      if (e.target.closest?.('input, textarea')) return;
      if (e.key === 'Enter' && !e.repeat) a.key?.('enter'); if (e.key === 'Escape') { a.key?.('escape'); this.closeModal(); } if ((e.key === 'n' || e.key === 'N')) a.key?.('next');
    });
    addEventListener('pointerdown', () => a.userGesture?.(), { capture: true });
    addEventListener('keydown', () => a.userGesture?.(), { capture: true });
  }
  setScreen(s, title = '') { this.screen = s; document.body.dataset.atlas = s; this.backBtn.hidden = s === 'home'; this.titleEl.textContent = title; this.top.classList.toggle('home', s === 'home'); }
  clear() { this.side.textContent = ''; this.center.textContent = ''; this.bottom.textContent = ''; this.bottom.append(this.hintEl); this.hud.textContent = ''; this.hint(''); this.hudEl = null; }
  gestureGuide() {
    const extra = [['Zoom out of the Earth', 'Pinch with your left hand and move away from the camera to zoom out, towards it to zoom in.'], ['Point to choose', 'Point one finger at any button and hold for a second.'], ['Mouse and touch', 'Drag to turn, scroll or pinch to zoom, tap buttons.']];
    this.#modal(h('h3', {}, 'Gesture guide'), h('div', { class: 'guide' }, [...TUTORIAL.map((t) => [t.title, t.text]).filter(([n]) => !/^Point/.test(n)), ...extra.slice(1)].map(([t, x]) => h('div', { class: 'grow' }, h('b', {}, t), h('span', { class: 'dim sm' }, x)))), h('div', { class: 'row' }, h('button', { onclick: () => this.a.replayTutorial() }, 'Replay the tutorial'), h('button', { class: 'main', onclick: () => this.closeModal() }, 'Close')));
  }
  /** A light, read-only card about whatever place is under the crosshair or was clicked (Wikipedia text, cached). It saves nothing. */
  peek(d) {
    if (!d) { this.peekEl.hidden = true; this.peekEl.textContent = ''; return; }
    const loading = d.loading;
    this.peekEl.textContent = ''; this.peekEl.hidden = false;
    this.peekEl.append(...[h('button', { class: 'x', 'aria-label': 'Close', onclick: () => this.a.closePeek() }, '×'),
      h('h3', {}, loading ? 'Looking up this place…' : d.name), loading ? null : h('div', { class: 'sub' }, [d.region, d.country].filter(Boolean).join(' · ') || 'Open water'),
      loading ? null : h('div', { class: 'coord' }, fmtCoord(d.lat, d.lng)),
      !loading && d.desc ? h('p', {}, d.desc) : null, !loading && !d.desc ? h('p', { class: 'dim sm' }, d.offline ? 'Wikipedia is not reachable right now.' : 'No Wikipedia summary for this spot.') : null,
      !loading && d.nearby ? h('div', { class: 'dim sm' }, 'This describes a nearby place, not the exact spot.') : null,
      !loading && d.descSource ? h('div', { class: 'src' }, link(d.descSource.url, 'Wikipedia'), ' (CC BY-SA)') : null,
      ...(loading ? [] : [this.#actions({ inWishlist: !!d.inWishlist }, d.place), this.#qr(d.place),
        this.a.canPlant() ? h('div', { class: 'row' }, h('button', { class: 'main', onclick: () => this.a.plantAt(d.place) }, 'Plant a flag here')) : null])].filter(Boolean));
  }
  showHint(t) { const slot = this.side.querySelector('.hintslot'); if (slot) slot.replaceChildren(h('div', { class: 'hintbox' }, 'Hint: ', t)); }
  hint(t) { this.hintEl.textContent = t ?? ''; }
  toast(t, undo) { clearTimeout(this.toastT); this.toastEl.textContent = t; if (undo) this.toastEl.append(' ', h('button', { class: 'tbtn', onclick: () => { this.toastEl.classList.remove('on'); undo(); } }, 'Undo')); this.toastEl.classList.add('on'); this.toastT = setTimeout(() => this.toastEl.classList.remove('on'), undo ? 6500 : 2600); }
  ring(p, on, x, y) { this.ringEl.style.opacity = on && p > 0 ? '1' : '0'; this.fg.style.strokeDashoffset = String(226.2 * (1 - p)); if (x != null) this.ringEl.style.transform = `translate(${x}px, ${y}px)`; }
  closeModal() { this.modal.hidden = true; this.modal.textContent = ''; }
  #modal(...kids) { this.modal.textContent = ''; this.modal.append(h('div', { class: 'card' }, ...kids)); this.modal.hidden = false; }
  banner_(text, btnText, fn) { this.banner.hidden = !text; this.banner.textContent = ''; if (text) this.banner.append(h('span', {}, text), btnText ? h('button', { onclick: fn }, btnText) : null); }

  /* ------------------------------------------------------------------ shared pieces */
  /** links=false while a question is open: Commons file pages and titles can name the answer, so credit is plain text until the reveal. */
  #photo(p, alt, extra = '', links = true) {
    if (!p) return null; const img = h('img', { src: this.assetUrl(p.file), alt, draggable: 'false' }), box = h('figure', { class: 'ph ' + extra }, img, h('figcaption', {}, 'Photo: ', p.author, ' · ', links ? link(p.licenceUrl ?? p.sourceUrl, p.licence) : p.licence, ' · ', links ? link(p.sourceUrl, 'Wikimedia Commons') : 'Wikimedia Commons'));
    img.addEventListener('click', () => box.classList.toggle('big')); return box;
  }
  /** The QR block: a scannable Google Maps link for the exact coordinates, generated locally. */
  #qr(place) {
    const url = mapsQrUrl(place.lat, place.lng), cv = qrCanvas(url, 380); cv.className = 'qr'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'QR code that opens this place in Google Maps');
    return h('div', { class: 'qrbox' }, cv, h('div', { class: 'qrtxt' }, h('b', {}, 'Take this little corner of Earth with you.'), h('span', {}, 'Scan to open in Google Maps.'), h('button', { class: 'sm', onclick: () => this.a.qrDownload(place) }, 'Download QR code')));
  }
  #actions(ctx, place) {
    const wish = ctx.inWishlist;
    return h('div', { class: 'acts grid' },
      h('button', { class: wish ? 'on' : '', 'aria-pressed': wish ? 'true' : 'false', onclick: () => this.a.wishlist(place) }, wish ? '♥ Saved to wishlist' : "♡ I'd love to go here"),
      h('button', { onclick: () => this.a.flights(place) }, 'Check flight prices'), h('button', { onclick: () => this.a.airbnb(place) }, 'Find Airbnbs nearby'),
      h('button', { onclick: () => this.a.share(place) }, 'Share on WhatsApp'), h('button', { onclick: () => this.a.maps(place) }, 'Open in Google Maps'), h('button', { onclick: () => this.a.copyLink(place) }, 'Copy link'));
  }

  /* ------------------------------------------------------------------ home + settings + gate + tutorial */
  home({ cameraNote = '', weather = false, touch = false } = {}) {
    this.clear(); this.setScreen('home'); if (weather) this.hint("Blow like blowing out a candle to make clouds. Point up, then trace your finger down for rain.");
    this.center.append(h('div', { class: 'home' }, h('h1', {}, 'Where on earth is this?'), h('p', { class: 'how' }, touch ? 'Drag to turn the Earth, pinch to zoom, tap to explore.' : 'Gesture-controlled. Your webcam tracks your hands on this device, and nothing is uploaded.'), cameraNote ? h('p', { class: 'how dim' }, cameraNote) : null));
    this.bottom.prepend(h('div', { class: 'homeopts' },
      h('button', { class: 'opt', onclick: () => this.a.explore() }, h('b', {}, 'Explore'), h('span', {}, 'Get lost somewhere on Earth.')),
      h('button', { class: 'opt', onclick: () => this.a.footprint() }, h('b', {}, 'My footprint'), h('span', {}, 'Places discovered, visited and yet to visit.'))));
  }
  settings(d) {
    const seg = (cur, items, fn) => h('div', { class: 'seg' }, items.map(([v, t]) => h('button', { class: cur === v ? 'on' : '', 'aria-pressed': cur === v ? 'true' : 'false', onclick: () => fn(v) }, t)));
    this.#modal(h('h3', {}, 'Settings'),
      h('div', { class: 'srow' }, h('b', {}, 'Sound'), h('div', { class: 'seg' }, h('button', { class: d.muted ? 'on' : '', onclick: () => this.a.setMuted(!d.muted) }, d.muted ? 'Muted' : 'Mute'), h('button', { onclick: () => this.a.setVolume(Math.max(0, d.volume - 0.15)) }, 'Quieter'), h('button', { onclick: () => this.a.setVolume(Math.min(1, d.volume + 0.15)) }, 'Louder'), h('span', { class: 'dim sm' }, `${Math.round(d.volume * 100)}%`)), d.audioNote ? h('div', { class: 'dim sm' }, d.audioNote) : null),
      h('div', { class: 'srow' }, h('b', {}, 'Camera'), h('div', { class: 'dim sm' }, d.camera), h('button', { onclick: () => this.a.retryCamera() }, 'Retry camera')),
      h('div', { class: 'srow' }, h('b', {}, 'Home-screen weather'), h('div', { class: 'seg' }, h('button', { class: d.weather ? 'on' : '', onclick: () => this.a.setWeather(true) }, 'On'), h('button', { class: d.weather ? '' : 'on', onclick: () => this.a.setWeather(false) }, 'Off')), h('div', { class: 'dim sm' }, 'Blow like blowing out a candle to make clouds; point up and trace your finger down for rain. Only on the home screen.')),
      h('div', { class: 'srow' }, h('b', {}, 'Rain sound'), h('div', { class: 'seg' }, h('button', { class: d.weatherSound ? 'on' : '', onclick: () => this.a.setWeatherSound(true) }, 'On'), h('button', { class: d.weatherSound ? '' : 'on', onclick: () => this.a.setWeatherSound(false) }, 'Off'))),
      h('div', { class: 'srow' }, h('b', {}, 'Breath microphone'), h('div', { class: 'seg' }, h('button', { class: d.weatherMic ? 'on' : '', onclick: () => this.a.setWeatherMic(true) }, 'On'), h('button', { class: d.weatherMic ? '' : 'on', onclick: () => this.a.setWeatherMic(false) }, 'Off')), h('div', { class: 'dim sm' }, 'Optional. Only used to help recognise blowing on the home screen. Audio is analysed on this device and never recorded or sent.')),
      h('div', { class: 'srow' }, h('b', {}, 'Hand tracking'), h('div', { class: 'seg' }, h('button', { class: d.handViz ? 'on' : '', onclick: () => this.a.setHandViz(true) }, 'Show points'), h('button', { class: d.handViz ? '' : 'on', onclick: () => this.a.setHandViz(false) }, 'Hide'))),
      h('div', { class: 'srow' }, h('b', {}, 'Gestures'), h('button', { onclick: () => this.a.replayTutorial() }, 'Show gesture instructions')),
            h('div', { class: 'row' }, h('button', { class: 'main', onclick: () => this.closeModal() }, 'Done')));
    if (d.noCV) for (const r of this.modal.querySelectorAll('.srow')) if (/^(Camera|Gestures|Hand tracking|Home-screen weather|Rain sound|Breath microphone)/.test(r.querySelector('b')?.textContent ?? '')) r.remove();   // phones: no camera features
  }
  gate(s) {
    this.clear(); this.setScreen('gate', 'Checking your device'); const p = s.phase; let body;
    const bar = (v) => h('div', { class: 'bar' }, h('i', { style: `width:${Math.round(v * 100)}%` }));
    if (p === 'loading') body = [h('h2', {}, 'Starting your game…'), h('p', { class: 'dim' }, 'Loading the map data.')];
    else if (p === 'waiting') body = [h('h2', {}, 'Checking your device'), h('p', { class: 'dim' }, `Allow the camera if asked, then keep this tab in front. Starting hand tracking… (camera: ${s.status ?? '…'}${s.summoned === false ? ', waiting for the Earth' : ''}, ${s.waited ?? 0}s)`), (s.waited ?? 0) > 12 ? h('div', { class: 'row' }, h('button', { class: 'main', onclick: () => this.a.retryCamera() }, 'Retry the camera'), h('button', { onclick: () => this.a.explore() }, 'Explore without the game')) : null];
    else if (p === 'measuring') body = [h('h2', {}, 'Checking your device'), h('p', { class: 'dim' }, `Measuring hand tracking under the full Earth load: ${s.hz ? s.hz.toFixed(0) : '…'} Hz (needs ${s.minHz}+). Keep your hand in view if you like.`), bar(s.progress ?? 0)];
    else if (p === 'fail-perf') body = [h('h2', {}, "Your device isn't supported."), h('p', { class: 'dim' }, `Insufficient device performance: hand tracking ran at ${(s.hz ?? 0).toFixed(1)} Hz and the experience needs ${s.minHz}+ Hz.`), h('div', { class: 'row' }, h('button', { class: 'main', onclick: () => this.a.retryGate() }, 'Retry'), h('button', { onclick: () => this.a.explore() }, 'Explore without the game'))];
    else if (p === 'camera-denied') body = [h('h2', {}, "Your device isn't supported yet."), h('p', { class: 'dim' }, 'Camera permission was denied. Allow camera access for this site in the browser address bar, then retry. Nothing is uploaded.'), h('div', { class: 'row' }, h('button', { class: 'main', onclick: () => this.a.retryCamera() }, 'Retry'), h('button', { onclick: () => this.a.explore() }, 'Explore with mouse or touch'))];
    else if (p === 'camera-missing') body = [h('h2', {}, "Your device isn't supported yet."), h('p', { class: 'dim' }, 'No camera was found. Connect a webcam and retry.'), h('div', { class: 'row' }, h('button', { class: 'main', onclick: () => this.a.retryCamera() }, 'Retry'), h('button', { onclick: () => this.a.explore() }, 'Explore with mouse or touch'))];
    else if (p === 'tracker-failed') body = [h('h2', {}, "Your device isn't supported yet."), h('p', { class: 'dim' }, `Hand tracking could not start${s.detail ? ' (' + s.detail + ')' : ''}.`), h('div', { class: 'row' }, h('button', { class: 'main', onclick: () => this.a.retryCamera() }, 'Retry'), h('button', { onclick: () => this.a.explore() }, 'Explore with mouse or touch'))];
    else body = [h('h2', {}, "Your device isn't supported yet."), h('p', { class: 'dim' }, `The camera could not be started${s.detail ? ' (' + s.detail + ')' : ''}. Close other apps using it, then retry.`), h('div', { class: 'row' }, h('button', { class: 'main', onclick: () => this.a.retryCamera() }, 'Retry'))];
    this.center.append(h('section', { class: 'panel gate' }, body));
  }
  tutorial(step, total, s) {
    this.tut?.remove(); if (!s) { this.tut = null; return; }
    const demo = h('div', { class: 'demo' }); demo.innerHTML = s.demo;
    this.tut = h('section', { class: 'tutorial panel', 'aria-live': 'polite' }, demo, h('div', {}, h('div', { class: 'chip' }, `Step ${step + 1} of ${total}`), h('h3', {}, s.title), h('p', {}, s.text), s.done ? h('div', { class: 'tick' }, '✓ Nice') : h('div', { class: 'dim sm' }, 'Do it now, or skip ahead.')),
      h('div', { class: 'acts' }, h('button', { onclick: () => this.a.tutorialNext() }, step + 1 === total ? 'Finish' : 'Next'), h('button', { class: 'quiet', onclick: () => this.a.tutorialSkip() }, 'Skip tutorial')));
    this.root.append(this.tut);
  }

  /* ------------------------------------------------------------------ Play */
  categories({ photos, locked, doneToday, resumeCat, date, reset, note }) {
    this.clear(); this.setScreen('play', 'Play the game');
    const cards = [['geoguessr', 'GeoGuessr', 'Streets, landscapes, monuments, villages and cities.'], ['cuisine', 'Cuisine', 'Traditional dishes and regional food.'], ['nature', 'Nature and wildlife', 'Animals, natural wonders and habitats.'], ['mix', 'Mix', 'One from each of the three.']];
    this.side.append(h('section', { class: 'panel menu' }, h('div', { class: 'chip' }, `Daily edition · ${date}`), h('h2', {}, 'What do you know best?'),
      h('p', { class: 'dim sm' }, 'Three questions per game, 60 seconds each. Pick a category, then find the place on the globe with your hands.'), note ? h('div', { class: 'notice' }, note) : null,
      h('div', { class: 'cats' }, cards.map(([id, t, sub]) => { const off = !!locked && locked !== id, mine = locked === id;
        return h('button', { class: 'cat' + (off ? ' off' : ''), disabled: off || doneToday, onclick: () => this.a.chooseCategory(id), 'aria-label': `${t}. ${sub}` }, photos[id] ? h('img', { src: this.assetUrl(photos[id]), alt: '', draggable: 'false' }) : h('i'), h('b', {}, t), h('span', {}, off ? 'Locked for today' : mine ? (doneToday ? 'Completed' : resumeCat ? 'Resume' : 'Locked in for today') : sub)); })),
      doneToday ? h('div', { class: 'done' }, h('b', {}, "That's it for today."), h('span', {}, 'Come back tomorrow for three new questions.'), h('span', { class: 'dim sm' }, `Next edition in ${reset.in} (${reset.utc}).`), h('button', { onclick: () => this.a.showResults() }, "See today's results"))
        : h('div', { class: 'dim sm' }, 'Each game is three new questions. Play as many games as you like.')));
    this.hint('Point at a card and hold for one second to choose it');
  }
  question(s, { camera = true } = {}) {
    const q = s.q; this.clear(); this.setScreen('quiz', CATEGORY_LABEL[q.category]); this.qParts = {};
    this.side.append(h('section', { class: 'panel clue' }, h('div', { class: 'chip' }, CATEGORY_LABEL[q.category], ' · ', `Question ${s.i + 1} of ${s.total}`), h('h2', {}, q.text), h('div', { class: 'dim sm' }, this.a.granularity(q)),
      this.#photo(q.photo, 'Clue photograph', '', false), h('div', { class: 'hintslot' }, s.hintUsed ? h('div', { class: 'hintbox' }, 'Hint: ', q.hint.text) : h('button', { class: 'hintbtn', onclick: () => this.a.hint() }, 'Show hint'))));
    this.hudEl = h('div', { class: 'timer' }); this.hud.append(this.hudEl);
    this.bottom.prepend(h('div', { class: 'row' }, h('button', { class: 'main', onclick: () => this.a.submit() }, 'Submit answer')));
    this.hint(matchMedia('(pointer: coarse) and (hover: none)').matches ? 'Drag to turn the Earth, pinch to zoom, then tap Submit answer' : camera ? 'Aim the crosshair, then hold a right-hand thumbs-up for 1 s to answer' : 'Drag to turn the Earth, scroll to zoom, Enter to submit');
    return this.side.querySelector('img');
  }
  timer(rem, { running, paused, started }) {
    if (!this.hudEl) return; const sec = Math.ceil(rem), t = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`, label = paused ? 'tracking paused' : !started ? 'getting ready' : '', key = t + label;
    if (this.hudEl.dataset.k !== key) { this.hudEl.dataset.k = key; this.hudEl.textContent = ''; this.hudEl.append(t); if (label) this.hudEl.append(h('small', {}, label)); }
    this.hudEl.classList.toggle('low', rem <= 10 && started); this.hudEl.classList.toggle('pause', !running && started);
  }
  reveal(s, rec, ctx) {
    const q = s.q, dest = this.a.destOf(q); this.clear(); this.setScreen('quiz', CATEGORY_LABEL[q.category]); const last = s.i + 1 >= s.total;
    const verdict = rec.timedOut ? "Time's up" : rec.correct ? 'Correct' : 'Not quite';
    const how = rec.timedOut ? 'No answer was submitted, so this counts as unanswered.' : rec.guess ? `You pointed at ${rec.hit}${rec.correct ? '.' : ` · ${km(rec.dist)} from the answer.`}` : '';
    this.side.append(h('section', { class: 'panel reveal' }, this.#photo(q.revealPhoto ?? q.photo, q.dest.name, 'wide'),
      h('div', { class: 'verdict ' + (rec.correct ? 'ok' : 'no') }, verdict), h('h2', {}, q.dest.name), h('div', { class: 'sub' }, [q.dest.region, q.dest.country].filter(Boolean).join(' · ')), how ? h('div', { class: 'dim sm' }, how) : null,
      h('p', {}, q.explanation), h('div', { class: 'src' }, 'Sources: ', q.sources.slice(0, 2).map((x, i) => [i ? ' · ' : '', link(x.url, x.title)])),
      this.#actions(ctx, dest), this.#qr(dest)));
    this.bottom.prepend(h('div', { class: 'row' }, h('button', { class: 'main', onclick: () => this.a.next() }, last ? 'See my results' : 'Next question')));
    this.hint('Take your time. Choose Next question when you are ready');
  }
  results(sum, ctx) {
    this.clear(); this.setScreen('results', 'Results'); const lab = CATEGORY_LABEL[sum.cat] ?? sum.cat;
    this.side.append(h('section', { class: 'panel results' }, h('div', { class: 'chip' }, `Game results · ${sum.date}`), h('h2', {}, 'Where on earth is this?'), h('div', { class: 'score' }, `${sum.correct}/${sum.total} correct`),
      h('div', { class: 'dim' }, `Category: ${lab}`), h('div', { class: 'dim' }, `Time taken: ${fmtTime(sum.ms)}`),
      ctx.past ? null : h('div', { class: 'acts col', style: 'margin:12px 0 4px' }, h('button', { class: 'main', onclick: () => this.a.play() }, 'Play again with three new questions')),
      h('p', {}, `${sum.discovered} place${sum.discovered === 1 ? '' : 's'} discovered.`, h('br'), `${sum.wishlisted} added to my travel wishlist.`),
      h('div', { class: 'acts col' }, h('button', { class: 'main', onclick: () => this.a.challenge() }, 'Challenge a friend'), h('button', { onclick: () => this.a.downloadResults() }, 'Download results'), h('button', { onclick: () => this.a.explore() }, 'Keep exploring Earth'))));
  }

  /* ------------------------------------------------------------------ Explore: flags and discoveries */
  explore({ busy = false, camera = true } = {}) {
    this.clear(); this.setScreen('explore', 'Explore');
    this.bottom.prepend(h('div', { class: 'row' }, h('button', { class: 'main', disabled: busy, onclick: () => this.a.plant() }, busy ? 'Planting…' : 'Drop a flag here'), h('button', { onclick: () => this.a.takeMe() }, 'Take me somewhere')));
    this.hint(camera ? 'Found somewhere interesting? Give a thumbs-up to leave a flag.' : (matchMedia('(pointer: coarse) and (hover: none)').matches ? 'Found somewhere interesting? Tap Drop a flag here. Drag to turn the Earth, pinch to zoom.' : 'Found somewhere interesting? Press Enter or use Drop a flag. Drag to turn the Earth, scroll to zoom.'));
  }
  loadingInfo() { this.side.textContent = ''; this.side.append(h('section', { class: 'panel info' }, h('div', { class: 'dim' }, 'Planting a flag and looking up this place…'))); }
  #desc(info) {
    return [info.desc ? h('p', {}, info.desc) : h('p', { class: 'dim' }, info.offline ? 'Could not reach Wikipedia, so only the location is shown.' : 'No reliable short description was found for this spot.'),
      info.descSource ? h('div', { class: 'src' }, info.nearby ? `This describes a nearby place, not the exact spot: ${info.descSource.title}. ` : '', link(info.descSource.url, 'Wikipedia'), ' (CC BY-SA)') : null];
  }
  /** Panel for a planted flag: rename, colour, note, wishlist, delete (with undo), plus travel actions and QR. */
  flag(f, ctx) {
    this.side.textContent = ''; const place = this.a.placeOfFlag(f);
    const name = h('input', { type: 'text', value: f.name, maxlength: 80, 'aria-label': 'Flag name' }), note = h('input', { type: 'text', value: f.note, maxlength: 240, placeholder: 'Add a short note (optional)', 'aria-label': 'Note' });
    const save = () => this.a.flagUpdate(f.id, { name: name.value.trim() || f.name, note: note.value.trim() });
    name.addEventListener('change', save); note.addEventListener('change', save);
    this.side.append(h('section', { class: 'panel info flag' }, h('button', { class: 'x', 'aria-label': 'Close', onclick: () => this.a.closePanel() }, '×'),
      h('div', { class: 'chip', style: `color:${f.color}` }, '⚑ Flag planted'), name, h('div', { class: 'sub' }, [f.region, f.country].filter(Boolean).join(' · ') || 'Open water'), h('div', { class: 'coord' }, `${fmtCoord(f.lat, f.lng)} · ${new Date(f.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`),
      h('div', { class: 'swatches', role: 'group', 'aria-label': 'Flag colour' }, FLAG_COLORS.map((c, i) => h('button', { class: 'sw' + (c === f.color ? ' on' : ''), style: `background:${c}`, 'aria-label': COLOR_NAMES[i], 'aria-pressed': c === f.color ? 'true' : 'false', onclick: () => this.a.flagUpdate(f.id, { color: c }) }))),
      note, this.#desc(f), this.#actions(ctx, place), this.#qr(place),
      h('div', { class: 'row' }, h('button', { class: 'danger', onclick: () => this.a.flagDelete(f.id) }, 'Delete flag'), h('button', { onclick: () => this.a.closePanel() }, 'Done')),
      h('div', { class: 'dim sm' }, 'Typing needs a keyboard. Flags are saved on this device.')));
  }
  /** Panel for a saved place (wishlist / discovery) or a place reached by Take me somewhere / a shared link. */
  place(info, ctx) {
    this.side.textContent = ''; const place = { id: info.id, name: info.name, country: info.country, region: info.region, lat: info.lat, lng: info.lng, desc: info.desc, gateway: info.gateway, stay: info.stay, viewKm: info.viewKm ?? 30, qid: info.qid, photo: info.photo };
    this.side.append(h('section', { class: 'panel info' }, h('button', { class: 'x', 'aria-label': 'Close', onclick: () => this.a.closePanel() }, '×'), ctx.kicker ? h('div', { class: 'chip' }, ctx.kicker) : null,
      info.photo ? this.#photo(info.photo, info.name, 'wide') : null, h('h2', {}, info.name), h('div', { class: 'sub' }, [info.region, info.country].filter(Boolean).join(' · ') || 'Open water'), h('div', { class: 'coord' }, fmtCoord(info.lat, info.lng)),
      this.#desc(info), ctx.source ? h('div', { class: 'src' }, link(ctx.source, 'Source')) : null, this.#actions(ctx, place), this.#qr(place),
      ctx.plant ? h('div', { class: 'row' }, h('button', { class: 'main', onclick: () => this.a.plantAt(place) }, 'Plant a flag here'), ctx.another ? h('button', { onclick: () => this.a.takeMe() }, 'Take me somewhere else') : null) : null));
  }

  /* ------------------------------------------------------------------ My footprint */
  footprint(d) {
    this.clear(); this.setScreen('footprint', 'My footprint'); const tab = d.tab, T = (id, t) => h('button', { class: tab === id ? 'on' : '', onclick: () => this.a.tab(id) }, t);
    const body = h('div', { class: 'body' });
    if (tab === 'layers') {
      body.append(...[['discovered', 'My discoveries', 'gold', d.counts.discovered], ['flags', 'My flags', 'flag', d.counts.flags], ['wishlist', 'My wishlist', 'blue', d.counts.wishlist], ['visited', 'My travels', 'green', d.counts.visited]].map(([k, t, c, n]) =>
        h('label', { class: 'layer ' + c }, h('input', { type: 'checkbox', checked: d.layers[k] ? true : null, onchange: (e) => this.a.layer(k, e.target.checked) }), h('i'), ` ${t} · ${n}`)),
        h('div', { class: 'dim sm' }, 'Gold and flags are places you found in the app. Blue is where you would like to go. Green is only for countries you mark as really visited.'), h('div', { class: 'notice' }, 'Your discoveries and wishlist are saved on this device.'));
    } else if (tab === 'places') {
      const q = (d.query ?? '').toLowerCase(), match = (p) => !q || `${p.name} ${p.country}`.toLowerCase().includes(q);
      const item = (p, kind) => h('li', {}, h('button', { class: 'lnk', onclick: () => this.a.goto(p, kind) }, h('b', {}, p.name), h('span', {}, p.country)), kind === 'wish' ? h('button', { class: 'x2', title: 'Remove from wishlist', 'aria-label': 'Remove ' + p.name, onclick: () => this.a.removeWish(p.id) }, '×') : null);
      const sec = (t, list, kind, empty) => [h('h3', {}, `${t} (${list.length})`), list.length ? h('ul', { class: 'list' }, list.filter(match).slice(0, 80).map((p) => item(p, kind))) : h('div', { class: 'dim sm' }, empty)];
      const search = h('input', { type: 'search', value: d.query ?? '', placeholder: 'Search saved places', 'aria-label': 'Search saved places', oninput: (e) => this.a.search(e.target.value) });
      body.append(search, ...sec('Wishlist', d.wishlist, 'wish', "Nothing saved yet. Use \"I'd love to go here\" on any place."), ...sec('Flags', d.flags, 'flag', 'Plant flags in Explore with a thumbs-up.'), ...sec('Discoveries', [...d.history].reverse(), 'disc', 'Answer questions in Play to discover places.'));
    } else if (tab === 'countries') {
      const list = h('ul', { class: 'list countries' }), render = (q) => { list.textContent = ''; for (const c of d.countryNames.filter((n) => n.toLowerCase().includes(q.toLowerCase())).slice(0, 80)) list.append(h('li', {}, h('label', {}, h('input', { type: 'checkbox', checked: d.visited.has(c) ? true : null, onchange: (e) => this.a.visit(c, e.target.checked) }), ' ', c))); };
      const search = h('input', { type: 'search', placeholder: 'Search countries', 'aria-label': 'Search countries', oninput: (e) => render(e.target.value) }); render('');
      body.append(h('div', { class: 'dim sm' }, 'Tick the countries you have really visited. No dates or itineraries needed.'), search, h('div', { class: 'row' }, h('button', { class: d.picking ? 'on' : '', onclick: () => this.a.pick() }, d.picking ? 'Picking: thumbs-up adds the country under the crosshair' : 'Pick on the globe')), list);
    } else if (tab === 'stats') {
      const st = d.stats, row = (k, v) => v == null ? [] : [h('dt', {}, k), h('dd', {}, v)], sec = (t, ...rows) => [h('h3', {}, t), h('dl', {}, rows.flat())];
      const g = st.game;
      body.append(...(st.lines.length ? [h('ul', { class: 'facts' }, st.lines.map((l) => h('li', {}, l)))] : []),
        ...sec('Wishlist', row('Saved destinations', st.wish.saved), row('Countries', st.wish.countries), row('Continents', st.wish.continents), row('Top continent', st.wish.topRegion?.name), row('UNESCO sites saved', st.wish.unesco == null ? null : st.wish.unesco)),
        ...sec('Actually travelled', row('Countries visited', `${st.trav.visited} of ${st.trav.total}`), row('Of the world', `${st.trav.percent.toFixed(1)}%`), row('Remaining', st.trav.remaining), row('Next milestone', st.trav.nextMilestone ? `${st.trav.nextMilestone.left} more to reach ${st.trav.nextMilestone.at}` : null), row('Territories visited', st.trav.territories), row('Continents', `${st.trav.continentCount} of 6`),
          row('Island nations', st.trav.islands), row('Landlocked countries', st.trav.landlocked), row('Official languages', st.trav.languages), row('Writing systems', st.trav.scripts), row('Currencies', st.trav.currencies), row('World population in them', `${st.trav.populationPercent.toFixed(1)}%`), row('Share of world land area', st.trav.areaPercent == null ? null : `${st.trav.areaPercent.toFixed(1)}%`),
          row('Largest', st.trav.largest), row('Smallest', st.trav.smallest), row('Furthest apart (capitals)', st.trav.furthest ? `${st.trav.furthest.a} – ${st.trav.furthest.b}, ${km(st.trav.furthest.km)}` : null)),
        h('div', { class: 'dim sm' }, '195 countries = 193 UN members + 2 UN observer states. Territories are counted separately. Population: World Bank 2025. Languages and currencies are those of the countries, not of you.'));
    } else if (tab === 'share') {
      const c = d.shareOpts, ck = (k, t) => h('label', { class: 'layer' }, h('input', { type: 'checkbox', checked: c[k] ? true : null, onchange: (e) => this.a.shareOpt(k, e.target.checked) }), h('i'), ` ${t}`);
      body.append(h('div', { class: 'dim sm' }, 'Choose what to include. Discoveries and real travel are kept separate. The webcam is never included.'), ck('discoveries', 'Virtual discoveries'), ck('wishlist', 'Travel wishlist'), ck('travels', 'Actual travel footprint'),
        h('div', { class: 'acts col' }, h('button', { onclick: () => this.a.shareImage('square') }, 'Download square image (1080×1080)'), h('button', { onclick: () => this.a.shareImage('story') }, 'Download story image (1080×1920)'), h('button', { disabled: !d.videoOk, onclick: () => this.a.shareVideo() }, d.videoOk ? 'Create animated globe video' : 'Video export is not supported in this browser'), d.videoNote ? h('div', { class: 'dim sm' }, d.videoNote) : null));
    } else {
      const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: (e) => this.a.importFile(e.target.files?.[0]) });
      body.append(h('div', { class: 'notice' }, 'Your discoveries and wishlist are saved on this device.'), d.persistent ? null : h('div', { class: 'warn' }, 'Storage is unavailable in this browser, so nothing will be kept after you close the tab. Use Export to keep a copy.'), d.corrupt ? h('div', { class: 'warn' }, 'Saved data could not be read and was set aside. You are starting fresh.') : null,
        h('div', { class: 'acts col' }, h('button', { onclick: () => this.a.exportProfile() }, 'Export My footprint'), h('button', { onclick: () => file.click() }, 'Import My footprint'), file, h('button', { onclick: () => this.a.departure() }, `Departure city: ${d.departure || 'not set'}`), h('button', { class: 'danger', onclick: () => this.a.clearAll() }, 'Clear my footprint')));
    }
    this.side.append(h('section', { class: 'panel myearth' }, h('div', { class: 'tabs2' }, T('layers', 'Layers'), T('places', 'Places'), T('countries', 'Visited'), T('stats', 'Stats'), T('share', 'Share'), T('data', 'Data')), body));
    this.hint(d.picking ? 'Aim the crosshair at a country, then hold a right-hand thumbs-up for 1 s' : '');
  }

  /* ------------------------------------------------------------------ modals */
  askDeparture(current, ok) {
    const input = h('input', { type: 'text', value: current ?? '', placeholder: 'e.g. Mumbai', maxlength: 60, 'aria-label': 'Departure city' }), go = () => { const v = input.value.trim(); if (v) { this.closeModal(); ok(v); } };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    queueMicrotask(() => { input.focus(); input.select(); });
    this.#modal(h('h3', {}, 'Where would you fly from?'), h('div', { class: 'dim sm' }, 'Typing needs a keyboard. Saved on this device only; you can change it any time in My footprint.'), input, h('div', { class: 'row' }, h('button', { class: 'main', onclick: go }, 'Search flights'), h('button', { onclick: () => this.closeModal() }, 'Cancel'))); input.focus();
  }
  confirmClear(ok) { this.#modal(h('h3', {}, 'Clear my footprint?'), h('p', {}, 'This removes your flags, wishlist, discoveries, visited countries, results and settings from this browser. It cannot be undone. Export first if you want a backup.'), h('div', { class: 'row' }, h('button', { class: 'danger', onclick: () => { this.closeModal(); ok(); } }, 'Yes, clear it'), h('button', { onclick: () => this.closeModal() }, 'Cancel'))); }
  message(title, text) { this.#modal(h('h3', {}, title), h('p', {}, text), h('div', { class: 'row' }, h('button', { class: 'main', onclick: () => this.closeModal() }, 'OK'))); }
  /** Browsers block window.open() unless it follows a real click, so a gesture-activated link is shown here as an ordinary link to click. */
  externalLink(title, url, text, fallback) {
    this.#modal(h('h3', {}, title), h('p', { class: 'dim' }, 'Your browser only opens other sites after a real click or tap.'), h('div', { class: 'acts col' }, h('a', { class: 'btn main', href: url, target: '_blank', rel: 'noopener noreferrer', onclick: () => setTimeout(() => this.closeModal(), 200) }, text), fallback ? h('a', { class: 'btn', href: fallback.url, target: '_blank', rel: 'noopener noreferrer' }, fallback.text) : null), h('div', { class: 'row' }, h('button', { onclick: () => this.closeModal() }, 'Close')));
  }
}
