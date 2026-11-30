// Logiktests: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../js/logic.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i + 1}` }));
const load = (f) => JSON.parse(readFileSync(new URL(`../content/${f}.json`, import.meta.url)));

test('ShuffleBag: keine Wiederholung pro Durchlauf, nie direkt doppelt', () => {
  const bag = new L.ShuffleBag([...Array(25).keys()], L.RandomSource.seeded(1));
  assert.equal(new Set(Array.from({ length: 25 }, () => bag.draw())).size, 25);
  for (let seed = 0; seed < 200; seed++) {
    const b = new L.ShuffleBag([1, 2, 3], L.RandomSource.seeded(seed));
    let last = null;
    for (let i = 0; i < 30; i++) { const v = b.draw(); assert.notEqual(v, last); last = v; }
  }
});

test('Zufall ist gleichmäßig', () => {
  const r = L.RandomSource.seeded(42); const c = [0, 0, 0, 0];
  for (let i = 0; i < 40000; i++) c[r.int(4)]++;
  c.forEach((x) => assert.ok(Math.abs(x - 10000) < 600));
});

test('Spielerprüfung', () => {
  const g = L.gameInfo('imposter');
  assert.deepEqual(L.rosterIssues(players(2), g), [{ type: 'tooFew', min: 3, have: 2 }]);
  const ps = [{ id: 1, name: 'Anna' }, { id: 2, name: '  ' }, { id: 3, name: 'anna ' }, { id: 4, name: 'Ben' }];
  assert.deepEqual(L.rosterIssues(ps, g), [{ type: 'emptyName', index: 1 }, { type: 'duplicate', name: 'anna' }]);
});

test('Imposter: Verteilung, Weitergabe-Schutz, Auflösung', () => {
  const ps = players(7);
  const term = { word: 'Pizza', category: 'Essen', hint: 'rund' };
  assert.throws(() => new L.SecretRoleRound({ mode: 'imposter', players: ps, secretCount: 4, content: term, random: L.RandomSource.seeded(1) }));
  const r = new L.SecretRoleRound({ mode: 'imposter', players: ps, secretCount: 2, showHint: true, content: term, random: L.RandomSource.seeded(9) });
  assert.equal(r.secretPlayers.length, 2);
  r.hideAndPass(); assert.deepEqual(r.phase, { name: 'dealing', index: 0, revealed: false });
  for (let i = 0; i < ps.length; i++) { r.reveal(); r.reveal(); r.hideAndPass(); r.hideAndPass(); }
  assert.equal(r.phase.name, 'discussion');
  r.startVoting(); r.accuse(r.secretPlayers[0].id);
  assert.equal(r.accusationWasCorrect, true);
});

test('Lügner bekommt andere Frage, Spion-Rollen verschieden', () => {
  const r = new L.SecretRoleRound({ mode: 'liar', players: players(5), secretCount: 1, content: { question: 'A', liarQuestion: 'B' }, random: L.RandomSource.seeded(4) });
  assert.equal(r.cards.filter((c) => c.text === 'B').length, 1);
  const s = new L.SecretRoleRound({ mode: 'spy', players: players(5), secretCount: 1, content: { name: 'Zoo', roles: ['a', 'b', 'c', 'd'] }, random: L.RandomSource.seeded(5) });
  assert.equal(new Set(s.cards.filter((c) => c.type === 'location').map((c) => c.role)).size, 4);
});

test('Faire Rollenverteilung', () => {
  const ps = players(4); const random = L.RandomSource.seeded(77); const count = {};
  for (let i = 0; i < 4000; i++) {
    const r = new L.SecretRoleRound({ mode: 'imposter', players: ps, secretCount: 1, content: { word: 'x', category: 'y', hint: 'z' }, random });
    count[r.secretPlayers[0].id] = (count[r.secretPlayers[0].id] ?? 0) + 1;
  }
  ps.forEach((p) => assert.ok(Math.abs(count[p.id] - 1000) < 120));
});

test('Werwölfe: Arzt rettet, Seherin, Siegbedingungen', () => {
  const g = new L.WerewolfGame({ players: players(6), random: L.RandomSource.seeded(11) });
  while (g.phase.name === 'dealing') { g.reveal(); g.hideAndPass(); }
  const villager = g.players.find((p) => g.role(p.id) === 'villager');
  g.startNight();
  g.reveal(); g.hideAndPass(); assert.equal(g.phase.revealed, true, 'ohne Eingabe kein Weitergeben');
  while (g.phase.name === 'night') {
    const a = g.currentPlayer; if (!g.phase.revealed) g.reveal();
    const role = g.role(a.id);
    if (role === 'werewolf' || role === 'doctor') g.nightAction(villager.id);
    else if (role === 'seer') { const wolf = g.players.find((p) => g.role(p.id) === 'werewolf'); g.nightAction(wolf.id); assert.equal(g.seerResult.isWerewolf, true); }
    else g.nightAction(g.nightTargets(a.id)[0].id);
    g.hideAndPass();
  }
  assert.deepEqual(g.phase, { name: 'morning', victimId: null });
  g.continueFromMorning();
  const wolf = g.players.find((p) => g.role(p.id) === 'werewolf');
  g.eliminate(wolf.id); g.continueFromDayResult();
  assert.deepEqual(g.phase, { name: 'gameOver', winner: 'village' });
});

test('Bombe: Explosion im Zeitfenster, Verlierer beginnt', () => {
  const b = new L.BombSession({ players: players(3), prompts: [{ id: 1, text: 'x' }], fuse: [10, 20], random: L.RandomSource.seeded(2) });
  b.startRound(); b.pass(); const holder = b.holder;
  let t = 0; while (!b.advance(0.5)) { t += 0.5; assert.ok(t < 21); }
  assert.ok(t + 0.5 >= 10);
  assert.equal(b.explosions.score(holder.id), 1);
  b.pass(); assert.equal(b.holder, holder);
});

test('Scharade und Tabu', () => {
  const ps = players(4);
  const c = new L.CharadesSession({ players: ps, prompts: [...Array(10).keys()].map((i) => ({ id: i, text: `B${i}` })), secondsPerTurn: 30, random: L.RandomSource.seeded(8) });
  c.startTurn(); c.mark('correct'); c.mark('skipped'); c.mark('correct');
  assert.equal(c.correctThisTurn, 2); assert.ok(c.tick(31)); c.mark('correct'); assert.equal(c.scores.score(ps[0].id), 2);
  const t = new L.TabooSession({ players: ps, cards: [...Array(20).keys()].map((i) => ({ id: i, term: `T${i}`, forbidden: [] })), targetScore: 1, random: L.RandomSource.seeded(3) });
  t.startTurn(); t.mark('correct'); t.endTurn(); t.nextTurn();
  t.startTurn(); t.mark('correct'); t.endTurn(); t.nextTurn();
  assert.equal(t.phase.name, 'ready', 'Gleichstand → Verlängerung');
  t.startTurn(); t.mark('correct'); t.mark('foul'); t.mark('correct'); t.endTurn(); t.nextTurn();
  t.startTurn(); t.endTurn(); t.nextTurn();
  assert.deepEqual(t.phase, { name: 'gameOver', winnerTeam: 0 });
});

test('Abstimmungen, Wahrheit oder Pflicht, Fakt oder Fake', () => {
  const ps = players(3);
  const m = new L.MostLikelySession({ players: ps, prompts: [{ id: 1, text: 'a' }, { id: 2, text: 'b' }], random: L.RandomSource.seeded(1) });
  m.record(ps[1].id); m.record(ps[1].id); assert.equal(m.tally.score(ps[1].id), 1);
  const d = new L.DilemmaTally(5); d.setA(4); d.setB(4); assert.equal(d.b, 1); assert.equal(d.percentA, 80);
  const tod = new L.TruthOrDareSession({ players: ps, prompts: [{ kind: 'truth', text: 'T1' }, { kind: 'truth', text: 'T2' }, { kind: 'dare', text: 'D' }], random: L.RandomSource.seeded(1) });
  tod.choose('truth'); const first = tod.current; tod.choose('dare'); assert.equal(tod.current, first);
  tod.skip(); assert.notEqual(tod.current, first); tod.done(); assert.equal(tod.currentPlayer, ps[1]);
  const f = new L.FactSession({ prompts: [{ statement: 'a', isTrue: true }, { statement: 'b', isTrue: false }], random: L.RandomSource.seeded(2) });
  f.guess(f.current.isTrue); f.guess(!f.current.isTrue); assert.equal(f.correct, 1);
});

test('Finger-Chooser', () => {
  const c = new L.FingerChooser(2); const r = L.RandomSource.seeded(1);
  c.update([1]); assert.equal(c.tick(5, r), null);
  c.update([1, 2]); assert.equal(c.tick(1.5, r), null);
  c.update([1, 2, 3]); assert.equal(c.tick(1.5, r), null);
  const w = c.tick(0.6, r); assert.ok([1, 2, 3].includes(w));
  c.update([2]); assert.equal(c.phase.name, 'chosen');
  c.update([]); c.update([7, 8]); assert.equal(c.phase.name, 'countingDown');
});

test('Inhalte vollständig und sauber', () => {
  for (const [key, file] of Object.entries(L.CONTENT_FILES)) {
    const items = load(file); assert.ok(items.length >= 30, key);
    const ids = items.map((i) => i.id); assert.equal(new Set(ids).size, ids.length, `${key}: doppelte IDs`);
    items.forEach((i) => assert.ok(['family', 'party'].includes(i.level), `${key}: Stufe`));
  }
  assert.equal(load('hundred_questions').length, 100);
});
