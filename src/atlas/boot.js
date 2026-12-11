import * as THREE from 'three';
import { AtlasUI, FLAG_COLORS } from './ui.js';
import { createStore } from './store.js';
import { createInfo } from './info.js';
import { makeCamera, project } from './camera.js';
import { ThumbsHold } from './thumbs.js';
import { PlaySession } from './play.js';
import { evaluate, granularityNote } from './validate.js';
import { dailyEdition, editionDate, fmtReset, CHOICES } from './daily.js';
import { QUESTIONS, BANK_VERSION, byId, CATEGORY_LABEL } from './questions.js';
import { flightsUrl, mapsUrl, whatsappUrl, placeLink, parseHash, airbnbUrl, airbnbFallbackUrl, dailyChallengeLink, challengeMessage, flagMessage } from './links.js';
import { makeMeta, discoveryStats, wishlistStats, travelStats, footprintLines } from './stats.js';
import { gameStats } from './streaks.js';
import { buildNetwork, arcPoint } from './arcs.js';
import { renderResults, renderFootprint, recordFootprintVideo, videoSupport, downloadPng, downloadBlob } from './card.js';
import { qrDownload } from './qr.js';
import { DeviceCheck } from './compat.js';
import { createWeather } from './weather.js';
import { FingerPointer } from './pointer.js';
import { createAudio } from './audio.js';
import { TUTORIAL } from './tutorial.js';
import countriesData from '../data/countries.json';
import countriesExtra from '../data/countries-extra.json';
import discoverData from '../data/discover.json';
import { CFG } from '../gestures.js';

const COL = { discovered: [242, 201, 76], wishlist: [90, 169, 255], visited: [95, 211, 138] };
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const D2R = Math.PI / 180;
const kmBetween = (a, b) => { const s = Math.sin((b.lat - a.lat) * D2R / 2) ** 2 + Math.cos(a.lat * D2R) * Math.cos(b.lat * D2R) * Math.sin((b.lng - a.lng) * D2R / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(s))); };

/** Where on earth is this?: wires the experience into the existing Earth, gestures and tracker (all owned by main.js). Screens are pure UI state: the camera and model are never restarted. */
export function bootAtlas(env) {
  const { view, T, S, gc, geoAt, geoIndex, zoomMax, params, trackingReady, trackingStatus, lastSeen, healthy } = env;
  const assetUrl = (f) => `${import.meta.env.BASE_URL}${f}`, ls = (() => { try { return localStorage; } catch { return null; } })();
  const store = createStore(), meta = makeMeta(countriesData, countriesExtra), info = createInfo({ geoIndex, storage: ls });
  const cam = makeCamera({ view, T, S, geoAt, zoomMax }), thumbs = new ThumbsHold({ holdMs: 1000 });
  const audio = createAudio({ volume: store.profile.prefs.volume, muted: store.profile.prefs.muted });
  const geoV = { countryAt: (a, b) => geoIndex.countryAt(a, b), adminAt: (a, b, c) => geoIndex.adminAt(a, b, c), countryByName: (n) => geoIndex.countryByName(n), adminByName: (n, c) => geoIndex.adminByName(n, c) };
  const origin = () => location.origin + location.pathname.replace(/\/$/, '');
  const camOff = () => ['failed', 'off'].includes(trackingStatus());
  const viewKm = () => Math.max(0.2, 6371 / S.zoom);
  const today = () => editionDate();
  const st = { screen: 'home', session: null, panel: null, frozen: null, busy: false, tab: 'layers', picking: false, imgReady: true, markers: [], rings: new Map(), net: null, pin: null, planted: new Map(), query: '', shareOpts: { discoveries: true, wishlist: true, travels: true }, shown: new Set(), gatePassed: false, date: today(), lastSum: null, cur: 0, tut: null, earthC: null, dist: [] };
  let ui, pointer, weather;

  /* ------------------------------------------------------------------ helpers */
  const countryNames = () => Object.entries(meta).filter(([, r]) => r.counts).map(([n]) => n).sort();
  const stayOf = (p) => p.stay || p.gateway?.city || p.name;
  const flagAsDisc = (f) => ({ id: f.id, name: f.name, country: f.country, region: f.region, lat: f.lat, lng: f.lng, category: 'flag' });
  const placeOfFlag = (f) => ({ id: store.placeId(f.lat, f.lng), flagId: f.id, name: f.name, country: f.country, region: f.region, lat: f.lat, lng: f.lng, desc: f.desc, gateway: f.gateway, stay: f.stay, viewKm: f.viewKm });
  const destOf = (q) => ({ id: `q:${q.id}`, qid: q.id, name: q.dest.name, country: q.dest.country, region: q.dest.region, lat: q.dest.lat, lng: q.dest.lng, desc: q.explanation, gateway: { city: q.travel.city, country: q.travel.country }, stay: q.travel.stay, viewKm: q.dest.viewKm ?? 150, photo: q.revealPhoto ?? q.photo });
  function openExternal(title, url, text, fallback) { if (navigator.userActivation?.isActive) window.open(url, '_blank', 'noopener,noreferrer'); else ui.externalLink(title, url, text, fallback); }
  const flightsFor = (p) => (from) => flightsUrl(from, p.gateway?.city ?? p.name, p.gateway?.country ?? p.country);
  const placeShareLink = (p) => placeLink(origin(), { lat: p.lat, lng: p.lng, viewKm: p.viewKm ?? 60, name: p.name, country: p.country });
  const photos = () => { const pick = (c, pref) => { const l = QUESTIONS.filter((q) => q.category === c && q.photo); return (l.find((q) => q.id.includes(pref)) ?? l[0])?.photo.file ?? null; }; return { geoguessr: pick('geoguessr', 'giza'), cuisine: pick('cuisine', 'sushi'), nature: pick('nature', 'kangaroo'), mix: pick('nature', 'lemur') ?? pick('geoguessr', 'santorini') }; };
  const profileStats = () => { const p = store.profile, disc = discoveryStats([...p.history, ...p.flags.map(flagAsDisc)], meta), wish = wishlistStats(p.wishlist, meta), trav = travelStats(p.visited, meta); wish.unesco = null; return { disc, wish, trav, game: gameStats(p.results.filter((r) => !r.past), today()), lines: footprintLines(trav, disc) }; };

  /* ------------------------------------------------------------------ actions */
  const actions = {
    granularity: granularityNote, destOf, placeOfFlag, key: (k) => keyAction(k), userGesture: () => audio.unlock(),
    home: () => goHome(), play: () => openPlay(), explore: () => openExplore(), footprint: () => openFootprint(), settings: () => showSettings(),
    hint: () => { const q = st.session; if (q?.hint()) ui.showHint(q.q.hint.text); }, chooseCategory: (c) => chooseCategory(c), showResults: () => showResults(), submit: () => submitGuess(cam.crosshair()), next: () => nextQuestion(),
    challenge() { const s = st.lastSum; if (!s) return; openExternal('Challenge a friend', whatsappUrl(challengeMessage({ correct: s.correct, total: s.total, cat: CATEGORY_LABEL[s.cat], date: s.date }, dailyChallengeLink(origin(), s.date, BANK_VERSION, s.cat))), 'Open WhatsApp'); },
    async downloadResults() { const s = st.lastSum; if (s) await downloadPng(renderResults(s, geoIndex.countries), `where-on-earth-${s.date}.png`); },
    wishlist(p) {
      if (store.inWishlist(p.id)) { store.removeWishlist(p.id); ui.toast('Removed from your wishlist'); }
      else if (store.addWishlist({ ...p })) { ui.toast('Saved to your travel wishlist'); audio.play('wish'); if (st.session && p.qid) { st.session.stats.wishlisted++; persist(st.session); } }
      if (st.screen === 'footprint') { buildOverlayData(); showFootprint(); } else rerenderPanel();
      if (peek.shown && peek.last) ui.peek({ ...peek.last, inWishlist: store.inWishlist(peek.last.place.id) });
    },
    flights(p) {
      const go = (from) => { const u = flightsFor(p)(from); openExternal('Check flight prices', u, `Search flights from ${from} on Google`); };
      ui.askDeparture(store.profile.departure ?? '', (v) => { store.setDeparture(v); go(v); });   // always ask; the last city is prefilled
    },
    airbnb(p) { const town = stayOf(p); openExternal(`Airbnb stays near ${town}`, airbnbUrl(town, p.country), `Search Airbnb in ${town}, ${p.country}`, { url: airbnbFallbackUrl(town, p.country), text: 'Or search Google for Airbnb accommodation' }); },
    share(p) { openExternal('Share on WhatsApp', whatsappUrl(flagMessage(p.name, p.country, placeShareLink(p), mapsUrl(p.lat, p.lng))), 'Open WhatsApp and choose who to send it to'); },
    async copyLink(p) { const u = placeShareLink(p); try { await navigator.clipboard.writeText(u); ui.toast('Link copied'); } catch { ui.message('Copy this link', u); } },
    maps: (p) => openExternal('Open in Google Maps', mapsUrl(p.lat, p.lng), 'Open Google Maps'),
    qrDownload: (p) => qrDownload(mapsUrlQr(p), `where-on-earth-${p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-qr.png`),
    closePanel() { st.panel = null; st.pin = null; if (st.screen === 'footprint') showFootprint(); else if (st.screen === 'explore') showExplore(); },
    closePeek: () => closePeek(), canPlant: () => st.screen === 'explore',
    plant: () => plantAt(st.frozen ?? cam.crosshair()), plantAt: (p) => plantAt({ lat: p.lat, lng: p.lng }, p), takeMe: () => takeMeSomewhere(),
    flagUpdate(id, patch) { store.updateFlag(id, patch); if (st.panel?.kind === 'flag' && patch.color) showFlag(store.profile.flags.find((f) => f.id === id), true); },
    flagDelete(id) { const f = store.removeFlag(id); if (!f) return; st.panel = null; st.pin = null; showExplore(); ui.toast('Flag removed', () => { store.restoreFlag(f); showFlag(f, true); }); },
    tab: (t) => { st.tab = t; st.picking = false; showFootprint(); }, layer: (k, on) => store.setLayer(k, on), search: (q) => { st.query = q; clearTimeout(st.qt); st.qt = setTimeout(showFootprint, 250); },
    goto: (p, kind) => gotoSaved(p, kind), removeWish: (id) => { store.removeWishlist(id); buildOverlayData(); showFootprint(); },
    visit(c, on) { const before = [...store.profile.visited]; store.setVisited(c, on); buildOverlayData(); ui.toast(on ? `${c} marked as visited` : `${c} removed`, () => { store.restoreVisited(before); buildOverlayData(); showFootprint(); }); },
    pick: () => { st.picking = !st.picking; showFootprint(); },
    departure: () => ui.askDeparture(store.profile.departure, (v) => { store.setDeparture(v); showFootprint(); }),
    shareOpt(k, on) { st.shareOpts[k] = on; }, shareImage: (kind) => shareImage(kind), shareVideo: () => shareVideo(),
    exportProfile() { downloadBlob(new Blob([store.exportJson()], { type: 'application/json' }), `my-footprint-${editionDate()}.json`); },
    async importFile(f) { if (!f) return; if (f.size > 5e6) return ui.message('Import failed', 'That file is too large to be a backup.'); const r = store.importJson(await f.text()); if (!r.ok) ui.message('Import failed', r.error); else { st.rings.clear(); buildOverlayData(); showFootprint(); ui.message('Imported', `${r.counts.wishlist} wishlist places, ${r.counts.flags} flags, ${r.counts.history} discoveries and ${r.counts.visited} visited countries restored.`); } },
    clearAll() { ui.confirmClear(() => { store.clear(); st.rings.clear(); st.planted.clear(); buildOverlayData(); showFootprint(); ui.toast('Saved information cleared'); }); },
    setWeather(v) { store.setPref('weather', v); showSettings(); }, setWeatherSound(v) { store.setPref('weatherSound', v); audio.setEnvMuted(!v); showSettings(); }, setWeatherMic(v) { store.setPref('weatherMic', v); showSettings(); },
    setHandViz(v) { store.setPref('handViz', v); showSettings(); },
    setMuted(m) { audio.setMuted(m); store.setPref('muted', m); showSettings(); }, setVolume(v) { audio.setVolume(v); store.setPref('volume', v); audio.unlock(); audio.play('tick'); showSettings(); },
    retryCamera() { env.retryTracking(); ui.toast('Retrying the camera…'); if (st.screen === 'gate') { st.check?.reset(); } ui.closeModal(); },
    replayTutorial() { ui.closeModal(); startTutorial(); }, retryGate: () => runGate(st.afterGate), tutorialNext: () => tutNext(), tutorialSkip: () => finishTutorial(),
  };
  const mapsUrlQr = (p) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.lat.toFixed(4)},${p.lng.toFixed(4)}`)}`;
  ui = new AtlasUI(actions, { assetUrl });

  /* ------------------------------------------------------------------ settings */
  function showSettings() {
    const status = trackingStatus(), cameraTxt = { ready: 'Camera on. Hand tracking is running locally.', loading: 'Starting the camera…', failed: `Camera or hand tracking is unavailable${env.trackError() ? ' (' + (env.trackError().name || env.trackError().message) + ')' : ''}.`, off: 'Camera is off (shared place link).' }[status] ?? status;
    const p = store.profile.prefs;
    ui.settings({ noCV: env.noCV, weather: p.weather !== false, weatherSound: p.weatherSound !== false, weatherMic: p.weatherMic === true, handViz: p.handViz !== false, muted: p.muted, volume: p.volume, camera: cameraTxt, audioNote: audio.started ? '' : 'Sound starts after your first click or key press: browsers do not allow gestures to unlock audio.' });
  }

  /* ------------------------------------------------------------------ screens */
  function reset() { st.panel = null; st.session = null; st.pin = null; st.picking = false; st.frozen = null; st.cur = 0; thumbs.rearm(); document.body.dataset.quiz = ''; ui.banner_(null); st.tut = null; ui.tutorial(0, 0, null); }
  function goHome() { reset(); st.screen = 'home'; cam.fly(18, 12, 9000, 1200); ui.home({ touch: env.noCV, weather: store.profile.prefs.weather !== false && !camOff(), cameraNote: camOff() && !env.noCV ? 'No camera is running. You can still use the mouse, scroll wheel and keyboard.' : '' }); }
  function openExplore() { reset(); st.screen = 'explore'; buildOverlayData(); showExplore(); }
  function showExplore() { ui.explore({ camera: !camOff() }); st.panel = null; }
  function openFootprint() { reset(); st.screen = 'footprint'; buildOverlayData(); showFootprint(); }
  function buildOverlayData() {
    const p = store.profile; st.markers = [...p.history.map((h) => ({ kind: 'discovered', ...h })), ...p.wishlist.map((w) => ({ kind: 'wishlist', ...w }))];
    for (const n of p.visited) if (!st.rings.has(n)) { const rec = geoIndex.countryByName(n); st.rings.set(n, rec ? decimate(rec.polys) : []); }
    const nodes = p.visited.map((n) => { const r = geoIndex.countryByName(n) ?? null; return r ? { name: n, lat: r.la, lng: r.lo } : null; }).filter(Boolean);
    st.net = { nodes, edges: buildNetwork(nodes) };
  }
  function decimate(polys) { const out = []; for (const p of polys) { const r = p[0], step = Math.max(1, Math.ceil(r.length / 160)); if (r.length < 4) continue; const o = []; for (let i = 0; i < r.length; i += step) o.push(r[i]); if (o.length >= 3) out.push(o); } return out.slice(0, 40); }
  function showFootprint() {
    const p = store.profile; st.screen = 'footprint'; const vs = videoSupport();
    ui.footprint({ tab: st.tab, layers: p.prefs.layers, counts: { discovered: p.history.length, flags: p.flags.length, wishlist: p.wishlist.length, visited: p.visited.length }, wishlist: p.wishlist, history: p.history, flags: p.flags, query: st.query, countryNames: countryNames(), visited: new Set(p.visited), picking: st.picking, stats: profileStats(), persistent: store.persistent, corrupt: store.corrupt, departure: p.departure, shareOpts: st.shareOpts, videoOk: vs.ok, videoNote: vs.note });
  }
  function rerenderPanel() { const v = st.panel; if (!v) return; if (v.kind === 'flag') showFlag(store.profile.flags.find((f) => f.id === v.id), true); else if (v.kind === 'place') ui.place(v.info, { inWishlist: store.inWishlist(v.info.id), ...v.ctx }); else if (v.kind === 'reveal') ui.reveal(st.session, st.session.last, { inWishlist: store.inWishlist('q:' + st.session.q.id) }); }
  function gotoSaved(p, kind) {
    cam.fly(p.lat, p.lng, p.viewKm ?? 60, 2200); st.pin = { lat: p.lat, lng: p.lng };
    if (kind === 'flag') { const f = store.profile.flags.find((x) => x.id === p.id); if (f) return showFlag(f, true); }
    const pl = { id: p.id, name: p.name, country: p.country, region: p.region ?? '', lat: p.lat, lng: p.lng, desc: p.desc ?? '', descSource: null, gateway: p.gateway ?? null, stay: p.stay, viewKm: p.viewKm ?? 60, qid: p.qid, photo: p.photo };
    st.panel = { kind: 'place', info: pl, ctx: { recorded: false } }; ui.place(pl, { inWishlist: store.inWishlist(p.id) });
  }

  /* ------------------------------------------------------------------ Explore: flags, Take me somewhere */
  function showFlag(f, quiet) { if (!f) return; st.panel = { kind: 'flag', id: f.id }; st.pin = null; ui.flag(f, { inWishlist: store.inWishlist(store.placeId(f.lat, f.lng)) }); void quiet; }
  async function plantAt(g, known) {
    if (st.busy || !g || !Number.isFinite(g.lat)) return; st.busy = true; st.frozen = null; const vk = viewKm();
    try {
      const near = store.flagNear(g.lat, g.lng, Math.max(0.05, Math.min(1.5, vk * 0.04))); if (near) { ui.toast('You already planted a flag here'); cam.fly(near.lat, near.lng, near.viewKm ?? vk, 900); return showFlag(near); }
      ui.loadingInfo(); const d = await info.describe(g.lat, g.lng, vk); if (st.screen !== 'explore') return;
      const f = store.addFlag({ name: known?.name ?? d.name, country: d.country || known?.country, region: d.region || known?.region, lat: g.lat, lng: g.lng, desc: known?.desc ?? d.desc, descSource: d.descSource, nearby: d.nearby, gateway: d.gateway ? { city: d.gateway.city, country: d.gateway.country } : known?.gateway ?? null, stay: known?.stay ?? d.stay, viewKm: Math.max(5, vk) });
      if (!f) return ui.message('Could not save the flag', 'Your flag limit has been reached.');
      st.planted.set(f.id, performance.now()); audio.play('flag'); showFlag(f);
      ui.toast('Flag planted', () => { store.removeFlag(f.id); st.panel = null; showExplore(); });
    } finally { st.busy = false; }
  }
  function takeMeSomewhere() {
    const used = [...store.profile.history, ...store.profile.flags], pool = discoverData.places.filter((p) => !st.shown.has(p.id) && !used.some((u) => kmBetween(u, p) < 25)), list = pool.length ? pool : discoverData.places.filter((p) => !st.shown.has(p.id)), pick = list[Math.floor(Math.random() * list.length)] ?? discoverData.places[Math.floor(Math.random() * discoverData.places.length)];
    st.shown.add(pick.id); if (st.shown.size >= discoverData.places.length) st.shown.clear();
    cam.fly(pick.lat, pick.lng, pick.viewKm ?? 120, 3200); st.pin = { lat: pick.lat, lng: pick.lng };
    const pl = { id: store.placeId(pick.lat, pick.lng), name: pick.name, country: pick.country, region: pick.region, lat: pick.lat, lng: pick.lng, desc: pick.blurb, descSource: null, gateway: pick.gateway, stay: pick.stay, viewKm: pick.viewKm ?? 120 };
    st.panel = { kind: 'place', info: pl, ctx: { kicker: 'Take me somewhere', source: pick.source, plant: true, another: true } }; ui.place(pl, { inWishlist: store.inWishlist(pl.id), kicker: 'Take me somewhere', source: pick.source, plant: true, another: true });
  }

  /* ------------------------------------------------------------------ Play: gate, categories, game */
  const touchOnly = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse) and (hover: none)').matches;   // phones/tablets: play by touch, no camera test
  function runGate(then) {
    if (st.gatePassed || touchOnly() || params.has('skipcompat') || camOff() && trackingStatus() === 'off' && false) return then();
    st.afterGate = then; reset(); st.screen = 'gate'; env.summon({ viaMouse: true }); if (trackingStatus() === 'off') env.enableCamera();
    st.gateT0 = null; st.check = new DeviceCheck({ stats: () => env.trackerStats(), status: () => trackingStatus(), error: () => env.trackError() }); ui.gate({ phase: 'waiting' });
  }
  function gateStep(now) {
    if (st.screen !== 'gate') return; view.lng += 0.012 * 0.016;                     // slow spin so the render load is representative
    let r = st.check.update(now, { summoned: env.summoned() }); if (r.phase === 'camera-error' && /landmark|wasm|model|worker|delegate|GPU|tflite/i.test(r.detail ?? env.trackError()?.message ?? '')) r = { ...r, phase: 'tracker-failed' };
    if (r.phase === 'pass') { st.gatePassed = true; st.screen = 'loading'; ui.gate({ phase: 'loading' }); return Promise.resolve(st.afterGate()).catch((e) => { console.error(e); ui.message('The game could not start', String(e?.message ?? e)); }); }
    if (now - (st.lastGateUI ?? 0) > 250 || r.phase !== st.lastPhase) { st.lastGateUI = now; st.lastPhase = r.phase; ui.gate({ ...r, status: trackingStatus(), waited: Math.round((now - (st.gateT0 ??= now)) / 1000), summoned: env.summoned(), err: env.trackError()?.name ?? '' }); }
  }
  if (params.has('resetdaily')) { store.clearDaily(today()); }   // testing aid: ?resetdaily clears today's saved game (and its category lock) on this browser
  function openPlay() {
    reset(); st.screen = 'play'; st.date = today(); showCategories();
  }
  function showCategories(note = null) {
    const d = st.date, rec = store.getDaily(d), reset_ = fmtReset();
    ui.categories({ photos: photos(), locked: null, doneToday: false, resumeCat: !!rec && !rec.done && rec.answers.length > 0, date: d, reset: reset_, note: note ?? st.linkNote ?? null });
  }
  function chooseCategory(cat) {
    if (!CHOICES.includes(cat)) return; const rec = store.getDaily(st.date); if (rec && (rec.done || rec.cat !== cat)) store.clearDaily(st.date);   // no daily limit: every new game is 3 fresh questions; only an unfinished game of the same category resumes
    runGate(() => startGame(cat));
  }
  async function startGame(cat, retried = false) {
    try { await startGameInner(cat); }
    catch (e) {
      console.error('startGame failed', e);
      if (!retried && store.getDaily(st.date)) { store.clearDaily(st.date); return startGame(cat, true); }   // a saved game from an older build can be unreadable: start fresh
      st.screen = 'play'; ui.message('The game could not start', `${e?.message ?? e}. Please reload the page and try again.`);
    }
  }
  async function startGameInner(cat) {
    await geoIndex.load(); st.screen = 'quiz'; let rec = store.getDaily(st.date), qs = rec?.qids?.map(byId);
    if (!rec || !qs || qs.some((q) => !q)) { qs = dailyEdition(QUESTIONS, cat, st.date, BANK_VERSION, (store.profile.results ?? []).filter((r) => r.date === st.date).length); if (qs.length < (cat === 'mix' ? 3 : 1)) return ui.message('Not enough questions', 'This category does not have enough verified questions yet.'); rec = null; }
    const s = new PlaySession({ questions: qs, timed: true, date: st.date, bankVersion: rec?.bv ?? BANK_VERSION, evaluate: (q, g) => evaluate(q, g, geoV), onAnswer: (_r, sess) => persist(sess) }); s.cat = cat; st.session = s;
    if (rec) { s.resume(rec.answers.map((a) => ({ ...a, hit: null })), { discovered: rec.discovered, wishlisted: rec.wishlisted }, rec.cur); if (s.finished) return showResults(); } else persist(s);
    showQuestion();
  }
  function persist(s) { if (!s.date) return; store.setDaily(s.date, { cat: s.cat, bv: s.bankVersion, qids: s.questions.map((q) => q.id), answers: s.answers.map(({ qid, correct, ms, hints, timedOut, category, dist, guess }) => ({ qid, correct, ms, hints, timedOut, category, dist, guess })), cur: { i: s.i, usedMs: s.t.usedMs, hint: false }, done: s.finished, discovered: s.stats.discovered, wishlisted: s.stats.wishlisted }); }
  function showQuestion() {
    const s = st.session; st.panel = { kind: 'question' }; st.frozen = null; st.pin = null; thumbs.rearm(); document.body.dataset.quiz = '1';
    const img = ui.question(s, { camera: !camOff() }); st.imgReady = !img || (img.complete && img.naturalWidth > 0); if (img && !st.imgReady) { img.addEventListener('load', () => { st.imgReady = true; }, { once: true }); img.addEventListener('error', () => { st.imgReady = true; }, { once: true }); }
    cam.fly(15, 10, 9000, 1400);
    const nx = s.questions[s.i + 1]; if (nx?.photo) { const im = new Image(); im.decoding = 'async'; im.fetchPriority = 'low'; im.src = assetUrl(nx.photo.file); st.preload = im; }
  }
  function submitGuess(g) {
    const s = st.session; if (!s || s.state !== 'question') return; if (!g || !Number.isFinite(g.lat)) return ui.toast('Aim the crosshair at the Earth first');
    st.frozen = null; audio.play('submit'); afterAnswer(s.submit(g));
  }
  function afterAnswer(rec) {
    const s = st.session, q = s.q; document.body.dataset.quiz = ''; audio.play(rec.correct ? 'correct' : 'incorrect');
    const isNew = store.addDiscovery({ qid: q.id, name: q.dest.name, country: q.dest.country, region: q.dest.region, lat: q.dest.lat, lng: q.dest.lng, desc: q.explanation, photo: q.revealPhoto ?? q.photo, category: q.category, correct: rec.correct, gateway: { city: q.travel.city, country: q.travel.country }, source: 'question' });
    if (isNew) s.stats.discovered++; persist(s);
    st.panel = { kind: 'reveal' }; st.pin = { lat: q.dest.lat, lng: q.dest.lng }; ui.reveal(s, rec, { inWishlist: store.inWishlist('q:' + q.id) }); cam.fly(q.dest.lat, q.dest.lng, q.dest.viewKm ?? 150, 2600);
  }
  function nextQuestion() { const s = st.session; if (!s || s.state !== 'reveal') return; st.pin = null; if (s.next() === 'results') showResults(); else { persist(s); showQuestion(); } }
  function showResults() {
    let s = st.session; const rec = store.getDaily(st.date);
    if (!s) { if (!rec?.done) return; st.date = st.date ?? today(); s = { date: st.date, cat: rec.cat, summary: () => ({ date: st.date, bankVersion: rec.bv, correct: rec.answers.filter((a) => a.correct).length, total: rec.answers.length, ms: rec.answers.reduce((x, a) => x + a.ms, 0), hints: 0, categories: rec.answers.map((a) => ({ category: a.category, correct: a.correct })), discovered: rec.discovered, wishlisted: rec.wishlisted }) }; }
    const sum = { ...s.summary(), cat: s.cat }, past = sum.date !== today(); st.lastSum = sum; document.body.dataset.quiz = ''; st.panel = { kind: 'results' }; st.pin = null; st.screen = 'results';
    if (st.session) { const had = store.getDaily(s.date)?.done; persist(st.session); if (!had) { store.addResult({ date: sum.date, cat: sum.cat, correct: sum.correct, total: sum.total, ms: sum.ms, hints: sum.hints, discovered: sum.discovered, wishlisted: sum.wishlisted, cats: sum.categories, past }); audio.play('complete'); } }
    cam.fly(18, 12, 9000, 1800); ui.results(sum, { past, reset: fmtReset() });
  }

  /* ------------------------------------------------------------------ Footprint: picking, sharing */
  function pickCountry(g) {
    const c = g && geoIndex.countryAt(g.lat, g.lng); if (!c) return ui.toast('That is open water. Aim at a country.');
    if (!meta[c.name]) return ui.toast(`${c.name} is not in the country list`);
    const before = [...store.profile.visited]; store.setVisited(c.name, true); audio.play('wish'); buildOverlayData(); showFootprint(); ui.toast(`${c.name} marked as visited`, () => { store.restoreVisited(before); buildOverlayData(); showFootprint(); });
  }
  const shareData = () => { const p = store.profile, o = st.shareOpts; return { opts: o, history: o.discoveries ? [...p.history, ...p.flags.map(flagAsDisc)] : [], flags: o.discoveries ? p.flags : [], wishlist: o.wishlist ? p.wishlist : [], visited: o.travels ? p.visited : [], stats: profileStats(), countries: geoIndex.countries, net: o.travels ? st.net : null, rings: st.rings }; };
  async function shareImage(kind) { await geoIndex.load(); buildOverlayData(); const cv = renderFootprint({ w: 1080, h: kind === 'square' ? 1080 : 1920, ...shareData(), decimate }); await downloadPng(cv, `my-footprint-${kind}-${editionDate()}.png`); }
  async function shareVideo() {
    await geoIndex.load(); buildOverlayData(); ui.toast('Recording the globe video…');
    try { const r = await recordFootprintVideo({ ...shareData(), decimate }); downloadBlob(r.blob, `my-footprint-${editionDate()}.${r.ext}`); ui.message('Video saved', `Saved as ${r.mime}. Compatibility with Instagram or other apps has not been tested, so check it plays where you want to post it.`); } catch (e) { ui.message('Video export failed', String(e.message ?? e)); }
  }

  /* ------------------------------------------------------------------ onboarding */
  function startTutorial() { reset(); st.screen = 'tutorial'; ui.clear(); ui.setScreen('tutorial', 'Gesture tutorial'); env.summon({ viaMouse: true }); st.tut = { i: 0, t0: performance.now(), done: false, data: {}, advanceAt: 0 }; renderTut(); }
  function renderTut() { const t = st.tut; if (!t) return; t.data = {}; t.done = false; ui.tutorial(t.i, TUTORIAL.length, { ...TUTORIAL[t.i], done: false }); }
  function tutNext() { const t = st.tut; if (!t) return; if (t.i + 1 >= TUTORIAL.length) return finishTutorial(true); t.i++; renderTut(); }
  function finishTutorial() { store.setPref('tutorialDone', true); st.tut = null; ui.tutorial(0, 0, null); goHome(); }
  function tutStep(now) {
    const t = st.tut; if (!t || t.done) { if (t?.done && now > t.advanceAt) tutNext(); return; }
    const L = gc.info.Left, R = gc.info.Right, d = t.data, id = TUTORIAL[t.i].id; let ok = false;
    const hold = (cond, ms) => { if (cond) { d.since ??= now; return now - d.since >= ms; } d.since = null; return false; };
    if (id === 'summon') ok = hold([L, R].some((i) => i.seen && i.pose === 'palm'), 350);
    else if (id === 'navigate') { d.a ??= { lat: view.lat, lng: view.lng }; ok = Math.hypot(view.lat - d.a.lat, view.lng - d.a.lng) > 0.12; }
    else if (id === 'zoom') { d.z ??= T.zoom; ok = Math.abs(Math.log(T.zoom / d.z)) > 0.4; }
    else if (id === 'resize') { d.s ??= T.size; ok = Math.abs(T.size - d.s) / d.s > 0.1; }
    else if (id === 'reposition') { d.p ??= { x: S.x, y: S.y }; ok = Math.hypot(S.x - d.p.x, S.y - d.p.y) > 70; }
    else if (id === 'lock') ok = hold([L, R].some((i) => i.seen && i.pose === 'fist'), 350);
    else if (id === 'confirm') ok = hold([L, R].some((i) => i.seen && i.pose === 'thumbs'), 900);
    if (ok) { t.done = true; t.advanceAt = now + 1100; audio.play('wish'); ui.tutorial(t.i, TUTORIAL.length, { ...TUTORIAL[t.i], done: true }); }
  }

  /* ------------------------------------------------------------------ keys */
  function keyAction(k) {
    if (st.screen === 'explore' && k === 'enter' && !st.busy) plantAt(cam.crosshair());
    else if (st.screen === 'quiz' && st.session?.state === 'question' && k === 'enter') submitGuess(cam.crosshair());
    else if ((st.screen === 'quiz' || st.screen === 'results') && k === 'next' && st.session?.state === 'reveal') nextQuestion();
    else if (st.screen === 'footprint' && st.picking && k === 'enter') pickCountry(cam.crosshair());
    else if (k === 'escape' && st.panel && st.panel.kind !== 'question') actions.closePanel();
  }

  /* ------------------------------------------------------------------ per-frame hook */
  const stage = ui.stage, sctx = stage.getContext('2d'); let lastTimerUI = 0, lastPersist = 0, wasLocked = false, lastNow = 0;
  pointer = new FingerPointer({ ui, getHands: () => env.hands(), toScreen: (x, y) => env.videoToScreen(x, y), isBlocked: () => !!cam.anim && false, onDwell: (el) => { if (st.tut && TUTORIAL[st.tut.i].id === 'point' && el.closest('.tutorial') && !st.tut.done) { st.tut.done = true; st.tut.advanceAt = performance.now() + 1; } } });
  weather = createWeather({ env, audio, prefs: () => store.profile.prefs });
  audio.setEnvMuted(store.profile.prefs.weatherSound === false);
  const hook = {
    get active() { return true; }, get hideLabels() { return false; },
    frame(now) {
      const dt = Math.min(100, now - (lastNow || now)); lastNow = now; cam.step(now); const lockedNow = !!cam.anim; if (lockedNow !== wasLocked) { wasLocked = lockedNow; gc.cancelAll?.(); }
      const i = gc.info[CFG.confirmSide], seen = !!i.seen && !i.uncertain && now - lastSeen() < 250, trackOk = trackingReady() && seen, modalOpen = !ui.modal.hidden;
      const enabled = !modalOpen && (st.screen === 'explore' ? !st.busy : st.screen === 'quiz' ? st.session?.state === 'question' : st.screen === 'footprint' ? st.picking : false);
      const r = thumbs.update(now, { thumbs: trackOk && i.pose === 'thumbs', trackOk, enabled: enabled && !lockedNow });
      ui.ring(r.progress, enabled && thumbs.t0 != null, S.x, S.y);
      if (r.event === 'start') st.frozen = cam.crosshair();                       // the coordinates are fixed when confirmation begins
      else if (r.event === 'cancel') st.frozen = null;
      else if (r.event === 'complete') { const g = st.frozen ?? cam.crosshair(); st.frozen = null; if (st.screen === 'explore') plantAt(g); else if (st.screen === 'quiz') submitGuess(g); else pickCountry(g); }
      pointer.update(now, { enabled: true }); peekStep(now);
      { const busyW = !!pointer.over || Object.values(gc.info).some((x) => x && (x.mode || x.pinch || x.engaged)); weather.update(now, dt / 1000, { active: st.screen === 'home' && !st.tut && ui.modal.hidden && !modalOpen, hands: env.hands(), busy: busyW }); }
      if (st.screen === 'home' && !st.tut && !cam.anim && dt < 80 && env.zoom() < 1.05) view.lng += 0.003 * dt / 1000;     // the Earth turns slowly while you decide
      if (st.screen === 'gate') gateStep(now); if (st.tut) tutStep(now);
      if (st.screen === 'quiz' && st.session && st.session.state === 'question') {
        const s = st.session, ready = st.imgReady && (trackingReady() || camOff()) && !lockedNow, ev = s.tick(now, { ready, healthy: (trackingStatus() === 'loading' ? false : healthy()) && document.visibilityState === 'visible' });
        if (ev === 'timeout') afterAnswer(s.last); else { if (now - lastTimerUI > 200) { lastTimerUI = now; ui.timer(s.t.remaining, { running: s.t.running, paused: s.t.paused, started: s.t.started }); } if (now - lastPersist > 1000 && s.t.running) { lastPersist = now; persist(s); } }
      }
      return lockedNow;
    },
    draw(now, ctx) {
      const W = innerWidth, H = innerHeight; if (stage.width !== W || stage.height !== H) { stage.width = W; stage.height = H; }
      const { earth, camera, toScreen, x, y, Rwin } = ctx; st.earthC = { x, y, r: Rwin };
      const quiz = st.screen === 'quiz', fp = st.screen === 'footprint', flags = store.profile.flags, layers = store.profile.prefs.layers, showFlags = !quiz && st.screen !== 'home' && st.screen !== 'gate' && layers.flags && flags.length;
      const want = fp || st.pin || st.frozen || showFlags, hv = store.profile.prefs.handViz !== false && (env.hands?.() ?? []).length > 0;
      if (!want) { if (hv) { sctx.clearRect(0, 0, W, H); st.drawnEmpty = false; drawHands(sctx, now); } else if (!st.drawnEmpty) { sctx.clearRect(0, 0, W, H); st.drawnEmpty = true; } return; }
      st.drawnEmpty = false; sctx.clearRect(0, 0, W, H); earth.updateMatrixWorld(); camera.updateMatrixWorld();
      const P = (la, lo, lift) => project(earth, camera, toScreen, la, lo, lift); sctx.save(); sctx.beginPath(); sctx.arc(x, y, Math.max(0, Rwin - 2), 0, 7); sctx.clip();
      if (fp) {
        if (layers.visited) {
          sctx.fillStyle = 'rgba(95,211,138,.20)'; sctx.strokeStyle = 'rgba(95,211,138,.8)'; sctx.lineWidth = 1.5;
          for (const n of store.profile.visited) for (const ring of st.rings.get(n) ?? []) { sctx.beginPath(); let on = false; for (const [lo, la] of ring) { const p = P(la, lo, 0); if (!p.ok) { on = false; continue; } on ? sctx.lineTo(p.x, p.y) : sctx.moveTo(p.x, p.y); on = true; } sctx.fill(); sctx.stroke(); }
          if (S.zoom < 6 && st.net?.edges.length) drawArcs(sctx, P, now, st.net);
        }
        for (const m of st.markers) { if (!layers[m.kind]) continue; const p = P(m.lat, m.lng, 0.002); if (p.ok) dot(sctx, p.x, p.y, COL[m.kind], 5); }
      }
      if (showFlags) { const sc = S.zoom < 3 ? 0.75 : 1; for (const f of flags) { const p = P(f.lat, f.lng, 0.001); if (!p.ok) continue; const a = st.planted.has(f.id) ? Math.min(1, (now - st.planted.get(f.id)) / 900) : 1; if (a >= 1) st.planted.delete(f.id); drawFlag(sctx, p.x, p.y, f.color, a, sc, now); } }
      if (st.pin) { const p = P(st.pin.lat, st.pin.lng, 0.002); if (p.ok) { dot(sctx, p.x, p.y, COL.discovered, 6); sctx.strokeStyle = 'rgba(255,255,255,.8)'; sctx.lineWidth = 1.5; sctx.beginPath(); sctx.arc(p.x, p.y, 11 + 3 * Math.sin(now / 400), 0, 7); sctx.stroke(); } }
      if (st.frozen) { const p = P(st.frozen.lat, st.frozen.lng, 0.002); if (p.ok) { sctx.strokeStyle = '#f3e7bd'; sctx.lineWidth = 2; sctx.beginPath(); sctx.arc(p.x, p.y, 9, 0, 7); sctx.stroke(); } }
      sctx.restore(); st.projected = P;
      if (store.profile.prefs.handViz !== false) drawHands(sctx, now);   // outside the Earth's clip: the hands are shown over the whole screen
      st.unproject = (px, py) => {                                  // screen px -> {lat,lng} on the visible Earth (ray against the globe sphere), or null
        const s0 = toScreen(0, 0), sx = toScreen(1, 0), sy = toScreen(0, 1); if (!s0 || Math.abs(sx.x - s0.x) < 1e-6 || Math.abs(s0.y - sy.y) < 1e-6) return null;
        const nx = (px - s0.x) / (sx.x - s0.x), ny = (s0.y - py) / (s0.y - sy.y);
        const o = new THREE.Vector3(), c = new THREE.Vector3(nx, ny, 0.5).unproject(camera); camera.getWorldPosition(o);
        const dir = c.sub(o).normalize(), ctr = new THREE.Vector3(); earth.getWorldPosition(ctr);
        const r = 100 * earth.scale.x, oc = o.clone().sub(ctr), b2 = oc.dot(dir), disc = b2 * b2 - (oc.dot(oc) - r * r); if (disc < 0) return null;
        const hit = o.clone().addScaledVector(dir, -b2 - Math.sqrt(disc)); earth.worldToLocal(hit);
        const R = hit.length() || 1; return { lat: Math.asin(hit.y / R) * 180 / Math.PI, lng: Math.atan2(hit.x, hit.z) * 180 / Math.PI };
      };
    },
  };
  /** The tracked hand landmarks, drawn over everything so the user can see what the camera sees (no blur filters: the tracker shares the GPU). */
  const LINKS = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
  const TIPS = new Set([4, 8, 12, 16, 20]);
  function drawHands(c, now) {
    const hands = env.hands?.() ?? []; if (!hands.length || trackingStatus() !== 'ready') return;
    c.save(); const e = st.earthC; if (e && e.r > 4) { c.beginPath(); c.rect(0, 0, innerWidth, innerHeight); c.moveTo(e.x + e.r, e.y); c.arc(e.x, e.y, e.r, 0, Math.PI * 2); c.closePath(); c.clip('evenodd'); }   // only outside the globe, never on top of it
    for (const h of hands) {
      if (!h?.landmarks || h.landmarks.length < 21) continue;
      const pts = h.landmarks.map((p) => env.videoToScreen(p.x, p.y)), right = (h.label ?? '') === 'Right', col = right ? '255,214,140' : '140,214,255';
      c.lineCap = 'round'; c.lineJoin = 'round';
      c.strokeStyle = `rgba(${col},.16)`; c.lineWidth = 7; c.beginPath(); for (const [i, j] of LINKS) { c.moveTo(pts[i].x, pts[i].y); c.lineTo(pts[j].x, pts[j].y); } c.stroke();   // soft glow
      c.strokeStyle = `rgba(${col},.85)`; c.lineWidth = 1.6; c.beginPath(); for (const [i, j] of LINKS) { c.moveTo(pts[i].x, pts[i].y); c.lineTo(pts[j].x, pts[j].y); } c.stroke();
      const pulse = 0.5 + 0.5 * Math.sin(now / 380);
      pts.forEach((p, i) => { const tip = TIPS.has(i); c.fillStyle = `rgba(${col},${tip ? .28 + .12 * pulse : .18})`; c.beginPath(); c.arc(p.x, p.y, tip ? 9 : 5.5, 0, 7); c.fill(); c.fillStyle = tip ? '#fff' : `rgba(${col},1)`; c.beginPath(); c.arc(p.x, p.y, tip ? 3.6 : 2.4, 0, 7); c.fill(); });
    }
    c.restore();
  }
  /** A flag planted at its coordinates: the pole rises, the cloth unfurls, a ripple spreads once. Anchored to the surface point, so it follows rotation, zoom, resize and movement. */
  function drawFlag(c, x, y, color, a, sc, now) {
    const e = a >= 1 ? 1 : 1 - Math.pow(1 - a, 3), over = a < 1 ? 1 + 0.12 * Math.sin(a * Math.PI) : 1, hgt = 34 * sc * e * over, w = 22 * sc * Math.max(0, (e - 0.35) / 0.65), wave = Math.sin(now / 260) * 1.6 * sc;
    if (a < 1) { c.strokeStyle = `rgba(255,255,255,${0.5 * (1 - a)})`; c.lineWidth = 1.5; c.beginPath(); c.ellipse(x, y, 4 + a * 18, 2 + a * 7, 0, 0, 7); c.stroke(); }
    c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(x, y, 5 * sc, 2 * sc, 0, 0, 7); c.fill();
    c.strokeStyle = '#e9e4d6'; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - hgt); c.stroke();
    if (w > 1) { c.fillStyle = color; c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y - hgt); c.quadraticCurveTo(x + w * 0.5, y - hgt + 2 + wave, x + w, y - hgt + 5 * sc); c.quadraticCurveTo(x + w * 0.5, y - hgt + 9 * sc - wave, x, y - hgt + 14 * sc); c.closePath(); c.fill(); c.stroke(); }
    c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y - hgt, 1.8, 0, 7); c.fill();
  }
  function dot(c, x, y, rgb, r) { c.fillStyle = `rgba(${rgb},.28)`; c.beginPath(); c.arc(x, y, r * 2.2, 0, 7); c.fill(); c.fillStyle = `rgb(${rgb})`; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  function drawArcs(c, P, now, net) {
    c.lineWidth = 1.2; c.strokeStyle = 'rgba(190,255,215,.45)'; const seg = 28;
    net.edges.forEach(([i, j], k) => {
      const a = net.nodes[i], b = net.nodes[j]; c.beginPath(); let on = false;
      for (let s = 0; s <= seg; s++) { const q = arcPoint(a, b, s / seg), p = P(q.lat, q.lng, q.lift); if (!p.ok) { on = false; continue; } on ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y); on = true; } c.stroke();
      const t = (now / 1000 * 0.06 + k * 0.37) % 1, q = arcPoint(a, b, t), q2 = arcPoint(a, b, Math.min(1, t + 0.01)), p = P(q.lat, q.lng, q.lift), p2 = P(q2.lat, q2.lng, q2.lift);
      if (p.ok && p2.ok) { const ang = Math.atan2(p2.y - p.y, p2.x - p.x); c.save(); c.translate(p.x, p.y); c.rotate(ang); c.fillStyle = '#eafff2'; c.beginPath(); c.moveTo(6, 0); c.lineTo(-4, -3.5); c.lineTo(-2, 0); c.lineTo(-4, 3.5); c.closePath(); c.fill(); c.restore(); }
    });
  }
  /* Wikipedia peek: any place that is clicked, or that the crosshair rests on while zoomed in. Read-only; nothing is saved. */
  const peek = { key: '', rest: null, lat: 0, lng: 0, seq: 0, shown: false };
  function closePeek() { peek.seq++; peek.shown = false; peek.key = ''; ui.peek(null); if (!st.panel) st.pin = null; }
  async function peekAt(g, viewKmHere) {
    if (!g || !Number.isFinite(g.lat)) return; const seq = ++peek.seq; peek.shown = true; peek.lat = g.lat; peek.lng = g.lng; st.pin = { lat: g.lat, lng: g.lng };
    ui.peek({ loading: true }); let d; try { d = await info.describe(g.lat, g.lng, viewKmHere); } catch { return; }
    if (seq !== peek.seq || !['explore', 'footprint'].includes(st.screen) || st.panel) return;
    const place = { id: store.placeId(g.lat, g.lng), name: d.name, country: d.country, region: d.region, lat: g.lat, lng: g.lng, desc: d.desc, descSource: d.descSource, gateway: d.gateway, stay: d.stay, viewKm: viewKmHere };
    peek.last = { ...d, lat: g.lat, lng: g.lng, place }; ui.peek({ ...peek.last, inWishlist: store.inWishlist(place.id) });
  }
  function peekStep(now) {
    if (!ui.modal.hidden) return;                                  // a link dialog is open: leave the card as it is
    const live = ['explore', 'footprint'].includes(st.screen) && !st.panel && !st.busy && !cam.anim && !st.picking && !st.tut && ui.modal.hidden;
    if (!live) { if (peek.shown) closePeek(); peek.rest = null; return; }
    const g = cam.crosshair(), vk = viewKm(); if (!g) return;
    const moved = Math.hypot(g.lat - peek.lat, (g.lng - peek.lng) * Math.cos(g.lat * Math.PI / 180)) * 111 > Math.max(0.3, vk * 0.08);   // crosshair left the previewed spot
    if (peek.shown && moved && peek.mode !== 'click') closePeek();
    if (peek.shown || vk > 2200) { peek.rest = null; return; }                            // only when zoomed in a good deal
    if (!peek.rest || Math.hypot(g.lat - peek.rest.lat, (g.lng - peek.rest.lng) * Math.cos(g.lat * Math.PI / 180)) * 111 > Math.max(0.3, vk * 0.04)) { peek.rest = { lat: g.lat, lng: g.lng, t: now }; return; }
    if (now - peek.rest.t > 1400) { peek.mode = 'rest'; peekAt(g, vk); }
  }
  addEventListener('pointerdown', (e) => { peek.down = { x: e.clientX, y: e.clientY }; });
  addEventListener('pointerup', (e) => {
    const d = peek.down; peek.down = null;
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 || !st.unproject || !['explore', 'footprint'].includes(st.screen) || st.panel || st.picking || st.busy) return;
    if (e.target.closest?.('#atlas button, #atlas input, #atlas a, #atlas .panel, #at-peek, #at-modal')) return;
    const g = st.unproject(e.clientX, e.clientY); if (!g) return;
    const layers = store.profile.prefs.layers; if (st.projected) { for (const f of layers.flags ? store.profile.flags : []) { const p = st.projected(f.lat, f.lng, 0.002); if (p.ok && Math.hypot(p.x - e.clientX, p.y + 14 - e.clientY) < 20) return; } }   // flag clicks are handled below
    peek.mode = 'click'; peekAt(g, viewKm());
  });
  // clicking a flag or marker flies there and reopens its panel (mouse/touch fallback; gestures use the saved-places list)
  addEventListener('pointerup', (e) => {
    if (!st.projected || e.target.closest?.('#atlas button, #atlas input, #atlas a, #atlas .panel, #at-modal') || !['explore', 'footprint'].includes(st.screen)) return;
    const layers = store.profile.prefs.layers; let best = null;
    const test = (m, kind) => { const p = st.projected(m.lat, m.lng, 0.002); if (!p.ok) return; const d = Math.hypot(p.x - e.clientX, p.y - (kind === 'flag' ? e.clientY + 14 : e.clientY)); if (d < 20 && (!best || d < best.d)) best = { d, m, kind }; };
    if (layers.flags) for (const f of store.profile.flags) test(f, 'flag'); if (st.screen === 'footprint') for (const m of st.markers) if (layers[m.kind]) test(m, 'disc');
    if (best) gotoSaved(best.m, best.kind);
  });

  /* ------------------------------------------------------------------ start-up: background, shared links, first screen */
  if (!store.profile.prefs.noticeSeen) setTimeout(() => { ui.toast('Your discoveries and wishlist are saved on this device.'); store.setPref('noticeSeen', true); }, 2500);
  const link = parseHash(location.hash);
  if (link?.kind === 'place') {
    st.screen = 'explore'; ui.explore({ camera: false }); ui.setScreen('explore', 'Shared place');
    ui.banner_(env.noCV ? 'Viewing a shared place.' : 'Viewing a shared place. Gesture controls are off.', env.cameraDeferred() ? 'Enable gesture controls' : null, () => { env.enableCamera(); ui.banner_(null); });
    cam.fly(link.lat, link.lng, link.viewKm, 2400); st.busy = true;
    info.describe(link.lat, link.lng, link.viewKm).then((d) => { d.viewKm = link.viewKm; d.id = store.placeId(link.lat, link.lng); if (link.name) d.name = link.name; if (link.country && !d.country) d.country = link.country; st.panel = { kind: 'place', info: d, ctx: { recorded: false } }; st.pin = { lat: link.lat, lng: link.lng }; ui.place(d, { inWishlist: store.inWishlist(d.id) }); }).finally(() => { st.busy = false; });
  } else if (params.get('screen') === 'explore' || params.get('mode') === 'explore') openExplore(); else if (params.get('screen') === 'footprint') openFootprint(); else goHome();
  if (params.has('summon') || link) env.summon({ viaMouse: true }); else if (st.screen === 'home') env.summon({ viaMouse: true });
  if (!link && !store.profile.prefs.tutorialDone && (!params.has('test') || params.has('tutorial')) && !params.has('notutorial')) { const w = setInterval(() => { if (trackingReady()) { clearInterval(w); if (st.screen === 'home' && !store.profile.prefs.tutorialDone) setTimeout(() => { if (st.screen === 'home') startTutorial(); }, 1500); } }, 500); }
  if (params.has('perf') || params.has('test')) window.__atlas = { weather, st, store, ui, cam, hook, info, actions, thumbs, meta, afterAnswer, submitGuess, audio, pointer, goHome, openPlay, openExplore, openFootprint, startGame, chooseCategory, plantAt, takeMeSomewhere, startTutorial, profileStats, runGate };
  return hook;
}
