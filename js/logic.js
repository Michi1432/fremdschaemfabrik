// Spiellogik der Fremdschämfabrik – UI-frei und mit Node testbar.
// Direkte Übertragung des Swift-Pakets „PartyKit“ aus der iOS-Version.

// ---------------------------------------------------------------- Zufall

/** Zufallsquelle. Standard: kryptografisch sicherer Browserzufall (gleichmäßig verteilt). */
export class RandomSource {
  constructor(nextUint32) { this.nextUint32 = nextUint32; }

  static system() {
    const buf = new Uint32Array(1);
    return new RandomSource(() => { globalThis.crypto.getRandomValues(buf); return buf[0]; });
  }

  /** Reproduzierbar (mulberry32) – für Tests. */
  static seeded(seed) {
    let a = seed >>> 0;
    return new RandomSource(() => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return (t ^ (t >>> 14)) >>> 0;
    });
  }

  /** Ganzzahl in [0, n) ohne Modulo-Verzerrung. */
  int(n) {
    if (n <= 0) throw new Error('n muss positiv sein');
    const limit = Math.floor(0x100000000 / n) * n;
    let x;
    do { x = this.nextUint32(); } while (x >= limit);
    return x % n;
  }

  double(min, max) { return min + (this.nextUint32() / 0x100000000) * (max - min); }

  shuffled(items) {
    const a = items.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  element(items) { return items.length ? items[this.int(items.length)] : null; }
}

/** Zieht ohne Wiederholung, bis der Pool leer ist; nie dasselbe direkt zweimal. */
export class ShuffleBag {
  constructor(items, random) {
    this.items = items.slice();
    this.random = random;
    this.order = [];
    this.lastIndex = null;
  }
  get isEmpty() { return this.items.length === 0; }
  draw() {
    if (this.isEmpty) return null;
    if (this.order.length === 0) {
      this.order = this.random.shuffled(this.items.map((_, i) => i));
      const last = this.order.length - 1;
      if (this.items.length > 1 && this.order[last] === this.lastIndex) {
        [this.order[last], this.order[0]] = [this.order[0], this.order[last]];
      }
    }
    const index = this.order.pop();
    this.lastIndex = index;
    return this.items[index];
  }
}

/** Kartenstapel mit aktueller Karte und Zähler. */
export class PromptDeck {
  constructor(prompts, random) { this.bag = new ShuffleBag(prompts, random); this.current = null; this.cardsPlayed = 0; }
  get isEmpty() { return this.bag.isEmpty; }
  get poolSize() { return this.bag.items.length; }
  next() { this.current = this.bag.draw(); if (this.current) this.cardsPlayed++; return this.current; }
}

// ---------------------------------------------------------------- Spieler, Katalog, Punkte

let idCounter = 0;
export const newId = () => (globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${++idCounter}`);

export const ABSOLUTE_MAX_PLAYERS = 20;

export const GAMES = [
  { id: 'imposter', kind: 'bluff', min: 3, max: 20, available: true, secret: true, popular: true, symbol: 'masks' },
  { id: 'spy', kind: 'bluff', min: 3, max: 20, available: true, secret: true, isNew: true, symbol: 'eyeoff' },
  { id: 'charades', kind: 'guessing', min: 2, max: 20, available: true, popular: true, symbol: 'question' },
  { id: 'bomb', kind: 'words', min: 2, max: 20, available: true, popular: true, symbol: 'bomb' },
  { id: 'mostLikely', kind: 'voting', min: 3, max: 20, available: true, symbol: 'point' },
  { id: 'wouldRather', kind: 'voting', min: 2, max: 20, available: true, isNew: true, symbol: 'arrows' },
  { id: 'truthOrDare', kind: 'questions', min: 2, max: 20, available: true, symbol: 'bubble' },
  { id: 'chooser', kind: 'tools', min: 2, max: 10, available: true, symbol: 'tap' },
  { id: 'werewolf', kind: 'bluff', min: 5, max: 20, available: true, secret: true, isNew: true, symbol: 'moon' },
  { id: 'taboo', kind: 'words', min: 4, max: 20, available: true, isNew: true, symbol: 'taboo' },
  { id: 'liar', kind: 'bluff', min: 3, max: 20, available: true, secret: true, isNew: true, symbol: 'alert' },
  { id: 'hundredQuestions', kind: 'questions', min: 2, max: 20, available: true, isNew: true, symbol: 'list' },
  { id: 'factOrFake', kind: 'guessing', min: 2, max: 20, available: true, isNew: true, symbol: 'seal' },
  { id: 'tenOutOfTen', kind: 'questions', min: 2, max: 20, available: true, isNew: true, symbol: 'star' },
  { id: 'sketch', kind: 'guessing', min: 3, max: 12, available: false, online: true, symbol: 'pencil' },
];
export const gameInfo = (id) => GAMES.find((g) => g.id === id);

export const normalizeName = (name) => (name ?? '').trim();

/** Prüft die Spielerliste. Leeres Array = alles in Ordnung. */
export function rosterIssues(players, game) {
  const issues = [];
  if (players.length < game.min) issues.push({ type: 'tooFew', min: game.min, have: players.length });
  const max = Math.min(game.max, ABSOLUTE_MAX_PLAYERS);
  if (players.length > max) issues.push({ type: 'tooMany', max, have: players.length });
  const seen = new Set(); const reported = new Set();
  players.forEach((p, index) => {
    const name = normalizeName(p.name);
    if (!name) { issues.push({ type: 'emptyName', index }); return; }
    const key = name.toLowerCase();
    if (seen.has(key)) {
      if (!reported.has(key)) { issues.push({ type: 'duplicate', name }); reported.add(key); }
    } else seen.add(key);
  });
  return issues;
}

export class Scoreboard {
  constructor() { this.points = new Map(); }
  add(id, amount = 1) { this.points.set(id, this.score(id) + amount); }
  score(id) { return this.points.get(id) ?? 0; }
  /** Absteigend; bei Gleichstand in Spielerreihenfolge. */
  ranking(players) {
    return players.map((player, i) => ({ player, points: this.score(player.id), i }))
      .sort((a, b) => (b.points - a.points) || (a.i - b.i))
      .map(({ player, points }) => ({ player, points }));
  }
}

export function makeTeams(items, count, random) {
  const teams = Array.from({ length: count }, () => []);
  random.shuffled(items).forEach((item, i) => teams[i % count].push(item));
  return teams;
}

// ---------------------------------------------------------------- Imposter / Spion / Lügner

export const maxSecretRoles = (n) => Math.max(1, Math.floor((n - 1) / 2));

/** Geheime Rollen verteilen → Diskussion → Abstimmung → Auflösung. */
export class SecretRoleRound {
  /** mode: 'imposter' | 'spy' | 'liar' */
  constructor({ mode, players, secretCount, showHint = true, content, random }) {
    if (players.length < 3) throw { code: 'tooFewPlayers', min: 3 };
    const maxS = maxSecretRoles(players.length);
    if (secretCount < 1 || secretCount > maxS) throw { code: 'invalidSecretCount', max: maxS };
    if (!content) throw { code: 'noContent' };
    this.mode = mode; this.players = players;
    const secretIds = new Set(random.shuffled(players.map((p) => p.id)).slice(0, secretCount));
    let roles = []; let roleIndex = 0;
    if (mode === 'spy') roles = random.shuffled(content.roles);
    this.cards = players.map((p) => {
      const secret = secretIds.has(p.id);
      if (mode === 'imposter') return secret
        ? { playerId: p.id, secret, type: 'imposter', hint: showHint ? content.hint : null }
        : { playerId: p.id, secret, type: 'word', word: content.word, category: content.category };
      if (mode === 'spy') return secret
        ? { playerId: p.id, secret, type: 'spy' }
        : { playerId: p.id, secret, type: 'location', location: content.name, role: roles[roleIndex++ % roles.length] };
      return secret
        ? { playerId: p.id, secret, type: 'question', text: content.liarQuestion }
        : { playerId: p.id, secret, type: 'question', text: content.question };
    });
    this.answer = mode === 'imposter' ? content.word : mode === 'spy' ? content.name : content.question;
    this.alternateAnswer = mode === 'liar' ? content.liarQuestion : null;
    this.startingPlayerId = random.element(players).id;
    this.phase = { name: 'dealing', index: 0, revealed: false };
  }
  get currentPlayer() { return this.phase.name === 'dealing' ? this.players[this.phase.index] : null; }
  get currentCard() { return this.phase.name === 'dealing' ? this.cards[this.phase.index] : null; }
  get secretPlayers() { const ids = new Set(this.cards.filter((c) => c.secret).map((c) => c.playerId)); return this.players.filter((p) => ids.has(p.id)); }
  get startingPlayer() { return this.players.find((p) => p.id === this.startingPlayerId); }
  get accusationWasCorrect() {
    if (this.phase.name !== 'resolved' || !this.phase.accusedId) return null;
    return this.secretPlayers.some((p) => p.id === this.phase.accusedId);
  }
  reveal() { if (this.phase.name === 'dealing' && !this.phase.revealed) this.phase = { ...this.phase, revealed: true }; }
  conceal() { if (this.phase.name === 'dealing' && this.phase.revealed) this.phase = { ...this.phase, revealed: false }; }
  hideAndPass() {
    if (this.phase.name !== 'dealing' || !this.phase.revealed) return;
    const next = this.phase.index + 1;
    this.phase = next < this.players.length ? { name: 'dealing', index: next, revealed: false } : { name: 'discussion' };
  }
  startVoting() { if (this.phase.name === 'discussion') this.phase = { name: 'voting' }; }
  accuse(accusedId) {
    if (this.phase.name !== 'voting' && this.phase.name !== 'discussion') return;
    if (accusedId && !this.players.some((p) => p.id === accusedId)) return;
    this.phase = { name: 'resolved', accusedId: accusedId ?? null };
  }
}

// ---------------------------------------------------------------- Werwölfe

export const maxWolves = (n) => Math.max(1, Math.floor((n - 1) / 3));
export const recommendedWolves = (n) => Math.min(maxWolves(n), Math.max(1, Math.floor(n / 5)));

export class WerewolfGame {
  constructor({ players, wolfCount = 1, seer = true, doctor = true, random }) {
    if (players.length < 5) throw { code: 'tooFewPlayers', min: 5 };
    const mw = maxWolves(players.length);
    if (wolfCount < 1 || wolfCount > mw) throw { code: 'invalidWolfCount', max: mw };
    const deck = Array(wolfCount).fill('werewolf');
    if (seer) deck.push('seer');
    if (doctor) deck.push('doctor');
    while (deck.length < players.length) deck.push('villager');
    const shuffled = random.shuffled(deck);
    this.players = players; this.random = random;
    this.roles = new Map(players.map((p, i) => [p.id, shuffled[i]]));
    this.alive = new Set(players.map((p) => p.id));
    this.nightNumber = 1;
    this.phase = { name: 'dealing', index: 0, revealed: false };
    this.nightOrder = []; this.actionDone = false; this.wolfVotes = new Map();
    this.doctorTarget = null; this.lastDoctorTarget = null; this.seerResult = null;
  }
  role(id) { return this.roles.get(id); }
  isAlive(id) { return this.alive.has(id); }
  get alivePlayers() { return this.players.filter((p) => this.alive.has(p.id)); }
  player(id) { return this.players.find((p) => p.id === id) ?? null; }
  fellowWolves(id) { return this.players.filter((p) => p.id !== id && this.role(p.id) === 'werewolf'); }
  get aliveWolfCount() { return [...this.alive].filter((id) => this.role(id) === 'werewolf').length; }
  get currentPlayer() {
    if (this.phase.name === 'dealing') return this.players[this.phase.index];
    if (this.phase.name === 'night') return this.player(this.nightOrder[this.phase.turn]);
    return null;
  }
  get nightStep() { return this.phase.name === 'night' ? { current: this.phase.turn + 1, total: this.nightOrder.length } : null; }
  nightTargets(id) {
    const role = this.role(id);
    if (role === 'werewolf') return this.alivePlayers.filter((p) => this.role(p.id) !== 'werewolf');
    if (role === 'doctor') return this.alivePlayers.filter((p) => p.id !== this.lastDoctorTarget);
    return this.alivePlayers.filter((p) => p.id !== id);
  }
  reveal() {
    if ((this.phase.name === 'dealing' || this.phase.name === 'night') && !this.phase.revealed) {
      if (this.phase.name === 'night') { this.actionDone = false; this.seerResult = null; }
      this.phase = { ...this.phase, revealed: true };
    }
  }
  conceal() { if ((this.phase.name === 'dealing' || this.phase.name === 'night') && this.phase.revealed) this.phase = { ...this.phase, revealed: false }; }
  hideAndPass() {
    if (this.phase.name === 'dealing' && this.phase.revealed) {
      const next = this.phase.index + 1;
      this.phase = next < this.players.length ? { name: 'dealing', index: next, revealed: false } : { name: 'nightIntro' };
    } else if (this.phase.name === 'night' && this.phase.revealed && this.actionDone) {
      this.seerResult = null; this.actionDone = false;
      const next = this.phase.turn + 1;
      if (next < this.nightOrder.length) this.phase = { name: 'night', turn: next, revealed: false };
      else this.resolveNight();
    }
  }
  startNight() {
    if (this.phase.name !== 'nightIntro') return;
    this.nightOrder = this.alivePlayers.map((p) => p.id);
    this.wolfVotes = new Map(); this.doctorTarget = null; this.actionDone = false; this.seerResult = null;
    this.phase = { name: 'night', turn: 0, revealed: false };
  }
  nightAction(targetId) {
    if (this.phase.name !== 'night' || !this.phase.revealed || this.actionDone) return;
    const actor = this.nightOrder[this.phase.turn];
    if (!this.nightTargets(actor).some((p) => p.id === targetId)) return;
    const role = this.role(actor);
    if (role === 'werewolf') this.wolfVotes.set(actor, targetId);
    else if (role === 'doctor') this.doctorTarget = targetId;
    else if (role === 'seer') this.seerResult = { targetId, isWerewolf: this.role(targetId) === 'werewolf' };
    this.actionDone = true;
  }
  resolveNight() {
    let victim = null;
    if (this.wolfVotes.size) {
      const tally = new Map();
      for (const t of this.wolfVotes.values()) tally.set(t, (tally.get(t) ?? 0) + 1);
      const top = Math.max(...tally.values());
      victim = this.random.element(this.players.map((p) => p.id).filter((id) => tally.get(id) === top));
    }
    if (victim && victim === this.doctorTarget) victim = null;
    this.lastDoctorTarget = this.doctorTarget;
    if (victim) this.alive.delete(victim);
    this.phase = { name: 'morning', victimId: victim };
  }
  continueFromMorning() {
    if (this.phase.name !== 'morning') return;
    const w = this.checkWinner();
    this.phase = w ? { name: 'gameOver', winner: w } : { name: 'day' };
  }
  eliminate(id) {
    if (this.phase.name !== 'day') return;
    if (id) { if (!this.alive.has(id)) return; this.alive.delete(id); }
    this.phase = { name: 'dayResult', eliminatedId: id ?? null };
  }
  continueFromDayResult() {
    if (this.phase.name !== 'dayResult') return;
    const w = this.checkWinner();
    if (w) this.phase = { name: 'gameOver', winner: w };
    else { this.nightNumber++; this.phase = { name: 'nightIntro' }; }
  }
  checkWinner() {
    const wolves = this.aliveWolfCount; const village = this.alive.size - wolves;
    if (wolves === 0) return 'village';
    if (wolves >= village) return 'wolves';
    return null;
  }
}

// ---------------------------------------------------------------- Bombe

export const BOMB_FUSES = { short: [10, 25], medium: [15, 45], long: [30, 70] };

export class BombSession {
  constructor({ players, prompts, fuse = BOMB_FUSES.medium, random }) {
    this.players = players; this.random = random; this.fuseRange = fuse;
    this.deck = new PromptDeck(prompts, random);
    this.holderIndex = players.length ? random.int(players.length) : 0;
    this.phase = { name: 'ready' }; this.explosions = new Scoreboard();
    this.roundsPlayed = 0; this.passesThisRound = 0; this.prompt = null; this.fuse = 0; this.elapsed = 0;
  }
  get holder() { return this.players[this.holderIndex] ?? null; }
  get hasContent() { return !this.deck.isEmpty; }
  get tension() { return this.phase.name === 'ticking' && this.fuse > 0 ? Math.min(1, this.elapsed / this.fuse) : 0; }
  startRound() {
    if (this.phase.name === 'ticking' || !this.players.length) return;
    const next = this.deck.next(); if (!next) return;
    this.prompt = next; this.fuse = this.random.double(this.fuseRange[0], this.fuseRange[1]);
    this.elapsed = 0; this.passesThisRound = 0; this.phase = { name: 'ticking' };
  }
  pass() { if (this.phase.name !== 'ticking') return; this.holderIndex = (this.holderIndex + 1) % this.players.length; this.passesThisRound++; }
  advance(seconds) {
    if (this.phase.name !== 'ticking' || seconds <= 0) return false;
    this.elapsed += seconds;
    if (this.elapsed >= this.fuse) {
      this.explosions.add(this.holder.id); this.roundsPlayed++;
      this.phase = { name: 'exploded', loserId: this.holder.id };
      return true;
    }
    return false;
  }
  acknowledgeExplosion() { if (this.phase.name === 'exploded') this.phase = { name: 'ready' }; }
}

// ---------------------------------------------------------------- Scharade & Tabu (Zeitrunden)

export class CharadesSession {
  constructor({ players, prompts, secondsPerTurn = 60, random }) {
    this.players = players; this.secondsPerTurn = Math.max(10, secondsPerTurn);
    this.bag = new ShuffleBag(prompts, random);
    this.phase = 'ready'; this.turnIndex = players.length ? random.int(players.length) : 0; /* zufällige Startperson */ this.remaining = 0; this.current = null;
    this.entries = []; this.scores = new Scoreboard(); this.deckExhausted = false;
  }
  get currentPlayer() { return this.players.length ? this.players[this.turnIndex % this.players.length] : null; }
  get correctThisTurn() { return this.entries.filter((e) => e.outcome === 'correct').length; }
  startTurn() {
    if (this.phase !== 'ready' || this.bag.isEmpty) return;
    this.entries = []; this.remaining = this.secondsPerTurn; this.deckExhausted = false;
    this.current = this.bag.draw(); this.phase = 'playing';
  }
  mark(outcome) {
    if (this.phase !== 'playing' || !this.current) return;
    this.entries.push({ prompt: this.current, outcome });
    if (outcome === 'correct') this.scores.add(this.currentPlayer.id);
    if (this.entries.length >= this.bag.items.length) { this.deckExhausted = true; this.endTurn(); return; }
    this.current = this.bag.draw();
  }
  tick(seconds) {
    if (this.phase !== 'playing' || seconds <= 0) return false;
    this.remaining = Math.max(0, this.remaining - seconds);
    if (this.remaining === 0) { this.endTurn(); return true; }
    return false;
  }
  endTurn() { if (this.phase === 'playing') { this.current = null; this.phase = 'turnOver'; } }
  nextPlayer() { if (this.phase === 'turnOver') { this.turnIndex++; this.phase = 'ready'; } }
}

export class TabooSession {
  constructor({ players, teamCount = 2, cards, secondsPerTurn = 60, targetScore = 20, random }) {
    const count = Math.max(2, Math.min(teamCount, Math.max(2, Math.floor(players.length / 2))));
    this.teams = makeTeams(players, count, random);
    this.secondsPerTurn = Math.max(10, secondsPerTurn); this.targetScore = Math.max(1, targetScore);
    this.scores = Array(count).fill(0);
    // Zufällig: welches Team beginnt und wer in jedem Team zuerst erklärt.
    this.explainerIndex = this.teams.map((t) => (t.length ? random.int(t.length) : 0));
    this.bag = new ShuffleBag(cards, random);
    this.startTeam = random.int(count);
    this.phase = { name: 'ready' }; this.teamIndex = this.startTeam; this.remaining = 0; this.current = null; this.entries = [];
  }
  get hasContent() { return !this.bag.isEmpty; }
  get currentTeam() { return this.teams[this.teamIndex]; }
  get currentExplainer() { const t = this.currentTeam; return t.length ? t[this.explainerIndex[this.teamIndex] % t.length] : null; }
  get turnPoints() { return this.entries.reduce((s, e) => s + (e.outcome === 'correct' ? 1 : e.outcome === 'foul' ? -1 : 0), 0); }
  startTurn() {
    if (this.phase.name !== 'ready' || this.bag.isEmpty) return;
    this.entries = []; this.remaining = this.secondsPerTurn; this.current = this.bag.draw(); this.phase = { name: 'playing' };
  }
  mark(outcome) {
    if (this.phase.name !== 'playing' || !this.current) return;
    this.entries.push({ card: this.current, outcome });
    if (outcome === 'correct') this.scores[this.teamIndex]++;
    if (outcome === 'foul') this.scores[this.teamIndex]--;
    this.current = this.bag.draw();
  }
  tick(seconds) {
    if (this.phase.name !== 'playing' || seconds <= 0) return false;
    this.remaining = Math.max(0, this.remaining - seconds);
    if (this.remaining === 0) { this.endTurn(); return true; }
    return false;
  }
  endTurn() { if (this.phase.name === 'playing') { this.current = null; this.phase = { name: 'turnOver' }; } }
  nextTurn() {
    if (this.phase.name !== 'turnOver') return;
    this.explainerIndex[this.teamIndex]++;
    const next = (this.teamIndex + 1) % this.teams.length;
    const best = Math.max(...this.scores);
    if (next === this.startTeam && best >= this.targetScore && this.scores.filter((s) => s === best).length === 1) {
      this.phase = { name: 'gameOver', winnerTeam: this.scores.indexOf(best) };
      return;
    }
    this.teamIndex = next; this.phase = { name: 'ready' };
  }
}

// ---------------------------------------------------------------- Karten- & Abstimmungsspiele

export class MostLikelySession {
  constructor({ players, prompts, random }) {
    this.players = players; this.deck = new PromptDeck(prompts, random); this.tally = new Scoreboard(); this.recorded = false;
    this.deck.next();
  }
  get current() { return this.deck.current; }
  record(id) { if (this.recorded || !this.players.some((p) => p.id === id)) return; this.tally.add(id); this.recorded = true; }
  next() { this.deck.next(); this.recorded = false; }
}

export class DilemmaTally {
  constructor(maxVoters) { this.maxVoters = Math.max(0, maxVoters); this.a = 0; this.b = 0; }
  get total() { return this.a + this.b; }
  setA(v) { this.a = Math.min(Math.max(0, v), this.maxVoters - this.b); }
  setB(v) { this.b = Math.min(Math.max(0, v), this.maxVoters - this.a); }
  get percentA() { return this.total ? Math.round((this.a / this.total) * 100) : null; }
  get percentB() { const a = this.percentA; return a === null ? null : 100 - a; }
}

export class WouldRatherSession {
  constructor({ players, prompts, random }) {
    this.players = players; this.deck = new PromptDeck(prompts, random);
    this.tally = new DilemmaTally(players.length); this.revealed = false; this.unanimous = 0;
    this.deck.next();
  }
  get current() { return this.deck.current; }
  reveal() {
    if (this.revealed) return;
    this.revealed = true;
    if (this.tally.total > 0 && (this.tally.a === 0 || this.tally.b === 0)) this.unanimous++;
  }
  next() { this.deck.next(); this.tally = new DilemmaTally(this.players.length); this.revealed = false; }
}

export class TruthOrDareSession {
  constructor({ players, prompts, random }) {
    this.players = players; this.turnIndex = players.length ? random.int(players.length) : 0; this.current = null; this.skips = new Scoreboard();
    this.truths = new PromptDeck(prompts.filter((p) => p.kind === 'truth'), random);
    this.dares = new PromptDeck(prompts.filter((p) => p.kind === 'dare'), random);
  }
  get currentPlayer() { return this.players.length ? this.players[this.turnIndex % this.players.length] : null; }
  hasContent(kind) { return !(kind === 'truth' ? this.truths : this.dares).isEmpty; }
  choose(kind) { if (!this.current) this.current = (kind === 'truth' ? this.truths : this.dares).next(); }
  skip() { if (!this.current) return; this.skips.add(this.currentPlayer.id); this.current = (this.current.kind === 'truth' ? this.truths : this.dares).next(); }
  done() { if (!this.current) return; this.current = null; this.turnIndex++; }
}

export class TurnCardSession {
  constructor({ players, prompts, random }) {
    this.players = players; this.turnIndex = players.length ? random.int(players.length) : 0; this.skipped = 0; this.deck = new PromptDeck(prompts, random); this.deck.next();
  }
  get current() { return this.deck.current; }
  get currentPlayer() { return this.players.length ? this.players[this.turnIndex % this.players.length] : null; }
  next() { if (!this.current) return; this.turnIndex++; this.deck.next(); }
  skip() { if (!this.current) return; this.skipped++; this.deck.next(); }
}

export class FactSession {
  constructor({ prompts, random }) { this.deck = new PromptDeck(prompts, random); this.phase = { name: 'guessing' }; this.correct = 0; this.rounds = 0; this.deck.next(); }
  get current() { return this.deck.current; }
  guess(isTrue) {
    if (this.phase.name !== 'guessing' || !this.current) return;
    const ok = this.current.isTrue === isTrue;
    if (ok) this.correct++;
    this.rounds++;
    this.phase = { name: 'revealed', correct: ok };
  }
  next() { if (this.phase.name === 'revealed') { this.deck.next(); this.phase = { name: 'guessing' }; } }
}

// ---------------------------------------------------------------- Chooser

/** Finger-Auswahl: Finger müssen `hold` Sekunden unverändert liegen. */
export class FingerChooser {
  constructor(hold = 2.5) { this.hold = hold; this.touches = []; this.phase = { name: 'waiting' }; this.stableFor = 0; this.awaitingRelease = false; }
  get progress() { return this.phase.name === 'countingDown' ? Math.min(1, this.stableFor / this.hold) : this.phase.name === 'waiting' ? 0 : 1; }
  update(ids) {
    if (this.phase.name === 'chosen') {
      if (!ids.length) { this.awaitingRelease = true; this.touches = []; }
      else if (this.awaitingRelease) { this.reset(); this.accept(ids); }
      return;
    }
    this.accept(ids);
  }
  accept(ids) {
    const same = ids.length === this.touches.length && ids.every((id) => this.touches.includes(id));
    this.touches = ids.slice();
    if (!same) this.stableFor = 0;
    this.phase = { name: ids.length >= 2 ? 'countingDown' : 'waiting' };
  }
  tick(seconds, random) {
    if (this.phase.name !== 'countingDown' || seconds <= 0) return null;
    this.stableFor += seconds;
    if (this.stableFor < this.hold) return null;
    const winner = random.element(this.touches);
    this.phase = { name: 'chosen', touchId: winner };
    return winner;
  }
  reset() { this.touches = []; this.phase = { name: 'waiting' }; this.stableFor = 0; this.awaitingRelease = false; }
}

// ---------------------------------------------------------------- Inhalte

export const CONTENT_FILES = {
  imposter: 'imposter', spy: 'spy', charades: 'charades', bomb: 'bomb', mostLikely: 'most_likely',
  wouldRather: 'would_rather', truthOrDare: 'truth_or_dare', taboo: 'taboo', liar: 'liar',
  hundredQuestions: 'hundred_questions', tenOutOfTen: 'ten_out_of_ten', facts: 'facts',
};

/** Tages-Verdächtige: für alle gleich, wechselt um Mitternacht (Ortszeit), per Zufall aus dem Datum. */
export const SUS_NAMES = ['Helena', 'Fynn', 'Jule', 'Stina', 'Lisa'];
export function susOfTheDay(date = new Date()) {
  const key = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
  let h = 2166136261; // FNV-1a über das Datum → Startwert für einen kleinen Zufallsgenerator
  for (const ch of key) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const rnd = RandomSource.seeded(h);
  rnd.double(); rnd.double(); // aufwärmen
  return SUS_NAMES[rnd.int(SUS_NAMES.length)];
}

/** Geschätzte Spielminuten pro Karte (inkl. Übergabe/Diskussion) – gleiche Werte wie in tools/check_playtime.py. */
export const MINUTES_PER_CARD = {
  imposter: 3, spy: 6, charades: 0.4, bomb: 1, taboo: 1 / 3, hundredQuestions: 1, tenOutOfTen: 0.5,
  mostLikely: 2 / 3, wouldRather: 0.75, truthOrDare: 1, liar: 2, factOrFake: 2 / 3,
};
export function estimateMinutes(gameId, cardCount) {
  const m = MINUTES_PER_CARD[gameId];
  return m ? Math.round(m * cardCount) : null;
}

/** 18+-Karten nur, wenn freigeschaltet. */
export function filterLibrary(library, adultUnlocked) {
  const out = {};
  for (const [k, v] of Object.entries(library)) out[k] = adultUnlocked ? v : v.filter((x) => !x.adult);
  return out;
}

/** Karten nach Kategorien (leer = alle) und Schwierigkeit ('all' | 1 | 2 | 3) filtern. */
export function filterPool(items, { categories = [], difficulty = 'all' } = {}) {
  return items.filter((x) => (!categories.length || categories.includes(x.category))
    && (difficulty === 'all' || x.difficulty === undefined || x.difficulty === difficulty));
}

export const hasDifficulty = (items) => items.some((x) => x.difficulty !== undefined);

export const uniqueCategories = (items) => [...new Set(items.map((i) => i.category).filter(Boolean))];
