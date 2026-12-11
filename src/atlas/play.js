/** Play session rules, independent of the DOM and WebGL. All clocks are elapsed-time based (monotonic `now`), never frame counts. */
export const QUESTION_SECONDS = 60;
export const PAUSE_BUDGET_MS = 20000;   // total time one question may be paused by tracking/system interruptions (prevents unlimited pausing)

export class PlaySession {
  /** opts: { questions, timed, evaluate:(q,guess)=>result, bankVersion, date?, onAnswer? } */
  constructor(opts) {
    Object.assign(this, { timed: true, date: null, bankVersion: 0 }, opts);
    this.i = 0; this.state = 'question'; this.answers = []; this.stats = { discovered: 0, wishlisted: 0 };
    this.#startQuestion(0);
  }
  get q() { return this.questions[this.i] ?? null; }
  get total() { return this.questions.length; }
  get finished() { return this.state === 'results'; }
  /** Resume after a reload: answers already recorded are replayed as done. */
  resume(answers, stats, cur) { this.answers = answers.slice(0, this.total); this.i = this.answers.length; if (stats) this.stats = { ...stats }; if (this.i >= this.total) { this.state = 'results'; return; } this.state = 'question'; this.#startQuestion(this.i); if (cur && cur.i === this.i) { this.t.usedMs = cur.usedMs; this.t.remaining = Math.max(1, QUESTION_SECONDS - cur.usedMs / 1000); this.t.started = cur.usedMs > 0; if (cur.hint) { this.hintUsed = true; this.hints = 1; } } }
  #startQuestion(i) { this.i = i; this.t = { remaining: QUESTION_SECONDS, started: false, running: false, paused: false, pauseLeft: PAUSE_BUDGET_MS, usedMs: 0 }; this.hintUsed = false; this.hints = 0; this.last = null; this.lastNow = null; }
  /** Call every frame. ready = clue shown and (hand tracking ready or no camera); healthy = no genuine interruption. Returns 'timeout' once when time runs out. */
  tick(now, { ready, healthy }) {
    const el = this.lastNow == null ? 0 : Math.min(5000, Math.max(0, now - this.lastNow)); this.lastNow = now; const t = this.t;
    if (this.state !== 'question') { t.running = false; return null; }
    t.running = false; t.paused = false;
    if (!ready) return null;
    t.started = true;
    if (!healthy && t.pauseLeft > 0) { t.paused = true; t.pauseLeft -= el; return null; }
    t.running = true; t.usedMs += el;
    if (this.timed) { t.remaining = Math.max(0, t.remaining - el / 1000); if (t.remaining <= 0) { this.#finish({ timedOut: true, guess: null }); return 'timeout'; } }
    return null;
  }
  hint() { if (this.state !== 'question' || this.hintUsed) return false; this.hintUsed = true; this.hints = 1; return true; }
  /** Evaluate a frozen guess. Stops the timer. Returns the answer record. */
  submit(guess) {
    if (this.state !== 'question') return null;
    const res = this.evaluate(this.q, guess); return this.#finish({ timedOut: false, guess, res });
  }
  #finish({ timedOut, guess, res }) {
    const q = this.q, rec = { qid: q.id, category: q.category, correct: !!res?.correct && !timedOut, ms: Math.round(this.t.usedMs), hints: this.hints, timedOut, dist: res && !res.correct ? res.distanceKm : res ? res.distanceKm : null, guess: guess ? { lat: guess.lat, lng: guess.lng } : null, hit: res?.label ?? null };
    this.t.running = false; this.state = 'reveal'; this.last = rec; this.answers.push(rec); this.onAnswer?.(rec, this); return rec;
  }
  /** Explicit "Next question": returns 'question' | 'results'. */
  next() { if (this.state !== 'reveal') return this.state; if (this.i + 1 >= this.total) { this.state = 'results'; return 'results'; } this.state = 'question'; this.#startQuestion(this.i + 1); return 'question'; }
  summary() {
    const correct = this.answers.filter((a) => a.correct).length;
    return { date: this.date, bankVersion: this.bankVersion, correct, total: this.total, ms: this.answers.reduce((s, a) => s + a.ms, 0), hints: this.answers.reduce((s, a) => s + a.hints, 0),
      categories: this.answers.map((a) => ({ category: a.category, correct: a.correct })), discovered: this.stats.discovered, wishlisted: this.stats.wishlisted };
  }
}
