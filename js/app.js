// Fremdschämfabrik – Web-Version. Einstieg, Navigation, Start, Spieler, Einstellungen, Setup.
import * as L from './logic.js';
import { t, h, btn, card, chip, stepper, toggle, segmented, COLORS, EMOJI, PALETTE, haptic, setHaptics, patch } from './ui.js';
import { createGame } from './games.js';

const app = document.getElementById('app');
const random = L.RandomSource.system();

// ---------------------------------------------------------------- Kein Speichern: Jeder Aufruf startet frisch.
// Reste aus älteren Versionen (Spielernamen, Einstellungen) werden beim Start gelöscht.
try { localStorage.clear(); sessionStorage.clear(); } catch { /* egal */ }
const settings = { haptics: true };
const defaultName = (n) => t('players.defaultName', n);

const state = {
  players: [1, 2, 3, 4].map((n) => ({ id: L.newId(), name: defaultName(n) })),
  adult: false,         // 18+-Inhalte (nur nach Bestätigung, gilt bis zum Schließen)
  library: null,
  contentError: false,
  filter: null,
  modal: null,          // 'players' | 'settings'
  game: null,           // laufende Partie
};
const savePlayers = () => {}; // bewusst nichts speichern
const library = () => L.filterLibrary(state.library ?? {}, state.adult);
const LIB_KEY = { factOrFake: 'facts' };
const libKey = (id) => LIB_KEY[id] ?? id;
function selectionInfo(id, n) {
  const min = L.estimateMinutes(id, n);
  const time = min === null ? '' : min >= 120 ? ` (ca. ${Math.floor(min / 60)} Std. Spielzeit)` : ` (ca. ${min} Min. Spielzeit)`;
  return `${n} Karten in dieser Auswahl${time} – zufällig gemischt, keine Wiederholung, bis alle gespielt sind.`;
}

// ---------------------------------------------------------------- Navigation (Hash-Routen, Zurück-Taste funktioniert)
function route() {
  const [, page, id] = (location.hash || '#/').split('/');
  return { page: page || 'home', id };
}
function go(hash) { location.hash = hash; }
window.addEventListener('hashchange', () => {
  if (state.game) { history.pushState(null, '', '#/play'); askExit(); return; }
  render();
});

// ---------------------------------------------------------------- Rendern
function render() {
  const r = route();
  let screen;
  if (state.game) screen = state.game.view();
  else if (r.page === 'setup' && L.gameInfo(r.id)?.available) screen = setupScreen(r.id);
  else screen = homeScreen();
  const nodes = [screen];
  if (state.modal === 'players') nodes.push(modal(playersSheet()));
  if (state.modal === 'settings') nodes.push(modal(settingsSheet()));
  if (state.modal?.startsWith?.('video:')) nodes.push(modal(videoSheet(state.modal.slice(6))));
  if (state.dialog) nodes.push(state.dialog);
  patch(app, nodes.map((n, i) => { n.setAttribute?.('data-key', i === 0 ? `screen:${screenKey(r)}` : `layer:${i}`); return n; }));
}
// Bei Wechsel des Bildschirms (Start ↔ Setup ↔ Spiel) wird neu aufgebaut, sonst nur aktualisiert.
function screenKey(r) { return state.game ? `play:${state.game.id}:${state.game.key?.() ?? ''}` : r.page === 'setup' ? `setup:${r.id}` : 'home'; }

function modal(content) {
  return h('div', { class: 'modal-back', onclick: (e) => { if (e.target === e.currentTarget) closeModal(); } },
    h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, content));
}
function closeModal() { state.modal = null; render(); }

// ---------------------------------------------------------------- Start
function homeScreen() {
  const playable = L.GAMES.filter((g) => g.available);
  const kinds = [...new Set(playable.map((g) => g.kind))];
  const visible = playable.filter((g) => !state.filter || g.kind === state.filter);
  return h('main', { class: 'screen' },
    h('div', { class: 'sus', role: 'status', 'aria-label': `Heute verdächtig: ${L.susOfTheDay()}` },
      h('span', { class: 'sus-dot', 'aria-hidden': 'true' }), h('span', { class: 'sus-day' }, 'Heute'), h('b', {}, `${L.susOfTheDay()} ist sus`), h('span', { 'aria-hidden': 'true' }, '🔪')),
    h('div', { class: 'topbar' },
      h('div', { style: { flex: 1 } }, h('h1', { class: 'title-xl' }, t('app.name')), h('p', { class: 'muted small bold' }, t('home.subtitle'))),
      h('button', { class: 'icon-btn', 'aria-label': t('settings.title'), onclick: () => { state.modal = 'settings'; render(); } }, '⚙️')),
    state.contentError ? card(h('p', { class: 'bold' }, '⚠️ ', t('home.contentError'))) : null,
    h('section', { class: 'hero' },
      h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
        h('span', { class: 'badge' }, t('home.hero.badge')),
        h('button', { class: 'pill-btn', onclick: () => { state.modal = 'players'; render(); } }, '👥 ', t('home.playersButton', state.players.length))),
      h('h2', { class: 'title-l' }, t('home.hero.title')),
      h('p', { class: 'small' }, t('home.hero.text')),
      h('div', { class: 'row' },
        btn(`▶ ${t('home.play')}`, () => go('#/setup/imposter'), { color: '#fff', fg: 'var(--blush)' }),
        btn(`🎲 ${t('home.surprise')}`, surprise, { color: 'rgba(255,255,255,.14)', fg: '#fff' }))),
    h('div', { class: 'chips scroll', role: 'group', 'aria-label': 'Filter' },
      chip(t('kind.all'), !state.filter, () => { state.filter = null; render(); }),
      kinds.map((k) => chip(t(`kind.${k}`), state.filter === k, () => { state.filter = state.filter === k ? null : k; render(); }, COLORS[k]))),
    h('div', { class: 'grid' }, visible.map(gameCard)),
    h('h2', { class: 'title-m' }, t('home.comingSoon')),
    h('div', { class: 'soon' }, L.GAMES.filter((g) => !g.available).map((g) =>
      h('div', { 'aria-label': t('home.comingSoon.a11y', t(`game.${g.id}.title`)) },
        h('span', { style: { fontSize: '26px' } }, EMOJI[g.id]), h('span', { class: 'bold small' }, t(`game.${g.id}.title`)),
        h('span', { class: 'badge', style: { background: 'var(--raised)', color: 'var(--text2)', alignSelf: 'flex-start' } }, t('badge.soon'))))),
    card(h('div', { class: 'headline' }, '📶 ', t('online.title'), ' ', h('span', { class: 'badge', style: { background: 'var(--raised)', color: 'var(--text2)' } }, t('badge.soon'))),
      h('p', { class: 'muted small', style: { marginTop: '6px' } }, t('online.text'))));
}

function gameCard(g) {
  const color = COLORS[g.kind];
  const badge = g.isNew ? h('span', { class: 'badge' }, t('badge.new')) : g.popular ? h('span', { class: 'badge' }, t('badge.popular')) : null;
  return h('button', { class: 'game-card', onclick: () => go(`#/setup/${g.id}`), 'aria-label': `${t(`game.${g.id}.title`)}. ${t(`game.${g.id}.tagline`)}. ${t('game.playerRange', g.min, g.max)}` },
    h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' } },
      h('div', { class: 'game-icon', style: { background: color }, 'aria-hidden': 'true' }, EMOJI[g.id]), badge),
    h('div', { class: 'name' }, t(`game.${g.id}.title`)),
    h('div', { class: 'tag' }, t(`game.${g.id}.tagline`)),
    h('div', { class: 'meta', style: { color: 'var(--text2)' } }, `👥 ${t('game.playerRange', g.min, g.max)} · ${t(`kind.${g.kind}`)}`));
}

function surprise() {
  const n = state.players.length;
  const fitting = L.GAMES.filter((g) => g.available && g.id !== 'chooser' && g.min <= n && n <= g.max);
  const pick = random.element(fitting);
  if (pick) { haptic(); go(`#/setup/${pick.id}`); } else { state.modal = 'players'; render(); }
}

// ---------------------------------------------------------------- Erklärvideo
function videoSheet(id) {
  return [
    h('div', { class: 'topbar' }, h('span', { class: 't title-m' }, `🎬 ${t(`game.${id}.title`)}`), h('button', { class: 'chip', onclick: closeModal }, t('common.done'))),
    h('video', { class: 'explainer', src: `videos/${id}.mp4`, controls: true, playsinline: true, autoplay: true, muted: true, preload: 'auto', 'aria-label': `Erklärvideo: ${t(`game.${id}.title`)}` }),
    h('p', { class: 'muted tiny' }, 'Kurzes Erklärvideo ohne Ton – die Schritte stehen im Bild.'),
  ];
}

// ---------------------------------------------------------------- Spieler
function playersSheet() {
  const list = h('div', {}, state.players.map((p, i) =>
    h('div', { class: 'player-row' },
      h('span', { class: 'dot', style: { background: PALETTE[i % PALETTE.length] }, 'aria-hidden': 'true' }),
      h('input', { value: p.name, maxlength: 20, autocomplete: 'off', autocapitalize: 'words', 'aria-label': `${t('players.namePlaceholder')} ${i + 1}`, placeholder: t('players.namePlaceholder'),
        oninput: (e) => { p.name = e.target.value; savePlayers(); } }),
      h('button', { class: 'mini', 'aria-label': 'Nach oben', disabled: i === 0, onclick: () => { [state.players[i - 1], state.players[i]] = [state.players[i], state.players[i - 1]]; savePlayers(); render(); } }, '↑'),
      h('button', { class: 'mini', 'aria-label': `${p.name} entfernen`, onclick: () => { state.players.splice(i, 1); savePlayers(); render(); } }, '✕'))));
  return [
    h('div', { class: 'topbar' }, h('span', { class: 't title-m' }, t('players.title')), h('button', { class: 'chip', onclick: closeModal }, t('common.done'))),
    h('p', { class: 'muted small bold' }, t('players.count', state.players.length, L.ABSOLUTE_MAX_PLAYERS)),
    list,
    btn(`➕ ${t('players.add')}`, () => {
      let n = state.players.length + 1;
      const names = new Set(state.players.map((p) => L.normalizeName(p.name).toLowerCase()));
      while (names.has(defaultName(n).toLowerCase())) n++;
      state.players.push({ id: L.newId(), name: defaultName(n) }); savePlayers(); render();
      app.querySelectorAll('.player-row input')[state.players.length - 1]?.select();
    }, { disabled: state.players.length >= L.ABSOLUTE_MAX_PLAYERS }),
    btn(t('players.anonymous'), () => { state.players = state.players.map((p, i) => ({ ...p, name: defaultName(i + 1) })); savePlayers(); render(); }, { variant: 'outline' }),
    h('p', { class: 'muted tiny' }, 'Namen werden nicht gespeichert – beim Schließen der Seite ist alles wieder zurückgesetzt.'),
  ];
}

// ---------------------------------------------------------------- Einstellungen
function settingsSheet() {
  const lib = library();
  const counts = [['imposter', 'imposter'], ['spy', 'spy'], ['charades', 'charades'], ['bomb', 'bomb'], ['mostLikely', 'mostLikely'],
    ['wouldRather', 'wouldRather'], ['truthOrDare', 'truthOrDare'], ['taboo', 'taboo'], ['liar', 'liar'], ['hundredQuestions', 'hundredQuestions'],
    ['tenOutOfTen', 'tenOutOfTen'], ['factOrFake', 'facts']];
  return [
    h('div', { class: 'topbar' }, h('span', { class: 't title-m' }, t('settings.title')), h('button', { class: 'chip', onclick: closeModal }, t('common.done'))),
    card(toggle('18+-Inhalte freischalten', state.adult, (v) => { if (v) confirmAdult(); else { state.adult = false; render(); } }),
      h('p', { class: 'muted small' }, 'Schaltet bei vielen Spielen die Kategorie „18+“ frei: anzüglich bis eindeutig – nur für Erwachsene. Gilt nur bis zum Schließen der Seite.')),
    card(toggle(t('settings.haptics'), settings.haptics, (v) => { settings.haptics = v; setHaptics(v); render(); }),
      h('p', { class: 'muted tiny' }, 'Funktioniert nur auf Geräten, deren Browser Vibration unterstützt (z. B. Android).')),
    card(h('div', { class: 'headline' }, t('settings.content')),
      counts.map(([g, k]) => h('div', { class: 'list-row' }, h('span', {}, t(`game.${g}.title`)), h('span', { class: 'v' }, (lib[k] ?? []).length))),
      h('p', { class: 'muted tiny' }, state.adult ? 'inklusive 18+-Karten' : 'ohne 18+-Karten')),
    card(h('div', { class: 'headline' }, t('settings.privacy')), h('p', { class: 'muted small' }, 'Keine Anmeldung, keine Werbung, kein Tracking, keine Cookies. Es wird nichts gespeichert: Beim Schließen der Seite wird alles zurückgesetzt.')),
    h('p', { class: 'muted tiny', style: { textAlign: 'center' } }, t('settings.about'), ' · Web-Version 6'),
  ];
}

function confirmAdult(after) {
  state.dialog = h('div', { class: 'dialog', role: 'alertdialog', 'aria-modal': 'true' },
    h('div', {}, h('div', { class: 'title-m' }, '18+-Inhalte freischalten?'),
      h('p', { class: 'muted' }, 'Bitte nur, wenn alle Mitspielenden mindestens 18 Jahre alt sind und damit einverstanden sind.'),
      btn('Alle sind 18+ – freischalten', () => { state.adult = true; state.dialog = null; after?.(); render(); }),
      btn(t('common.cancel'), () => { state.dialog = null; render(); }, { variant: 'outline' })));
  render();
}

// ---------------------------------------------------------------- Setup
const setupOptions = {};
function defaultOptions() {
  const n = Math.max(state.players.length, 5);
  return {
    secretCount: 1, showHint: true, categories: [], difficulty: 'all', discussionMinutes: 3, charadesSeconds: 60, bombFuse: 'medium',
    wolfCount: L.recommendedWolves(n), narrator: true, seer: true, doctor: true, revealRoles: true, tabooTeams: 2, tabooSeconds: 60, tabooTarget: 20,
  };
}

/** Karten, mit denen das Spiel startet (nach Kategorie und Schwierigkeit gefiltert). */
function contentFor(id, lib, opts) {
  if (id === 'chooser' || id === 'werewolf') return [true];
  return L.filterPool(lib[libKey(id)] ?? [], opts);
}

function setupScreen(id) {
  const g = L.gameInfo(id); const color = COLORS[g.kind]; const lib = library();
  const opts = (setupOptions[id] ??= defaultOptions());
  const n = state.players.length;
  const maxSecret = L.maxSecretRoles(Math.max(n, 3)); opts.secretCount = Math.min(Math.max(1, opts.secretCount), maxSecret);
  const maxW = L.maxWolves(Math.max(n, 5)); opts.wolfCount = Math.min(Math.max(1, opts.wolfCount), maxW);
  const allItems = id === 'chooser' || id === 'werewolf' ? [] : (lib[libKey(id)] ?? []);
  const cats = L.uniqueCategories(allItems);
  opts.categories = opts.categories.filter((c) => cats.includes(c)); // z. B. 18+ wieder gesperrt
  const withDifficulty = L.hasDifficulty(allItems);
  const issues = L.rosterIssues(state.players, g);
  const noContent = contentFor(id, lib, opts).length === 0;
  const issueText = issues[0] ? issueMessage(issues[0]) : noContent ? t('setup.noContent') : null;
  const upd = (patch) => { Object.assign(opts, patch); render(); };

  const count = (c) => allItems.filter((x) => x.category === c && (opts.difficulty === 'all' || x.difficulty === undefined || x.difficulty === opts.difficulty)).length;
  const contentCard = cats.length > 1 || withDifficulty ? card(
    h('div', { class: 'headline' }, 'Inhalte'),
    withDifficulty ? [h('div', { class: 'bold', style: { margin: '6px 0 8px' } }, 'Schwierigkeit'),
      segmented([['all', 'Alle'], [1, 'Leicht'], [2, 'Mittel'], [3, 'Schwer']], opts.difficulty, (v) => upd({ difficulty: v }))] : null,
    cats.length > 1 ? [h('div', { class: 'bold', style: { margin: '12px 0 8px' } }, t('setup.categories')),
      h('div', { class: 'chips' }, chip(t('setup.categories.all'), !opts.categories.length, () => upd({ categories: [] }), color),
        cats.map((c) => chip(`${c} · ${count(c)}`, opts.categories.includes(c), () => upd({ categories: opts.categories.includes(c) ? opts.categories.filter((x) => x !== c) : [...opts.categories, c] }), color)),
        state.adult ? null : h('button', { class: 'chip', style: { opacity: 0.7 }, onclick: () => confirmAdult() }, '🔒 18+'))] : null,
    h('p', { class: 'muted tiny', style: { marginTop: '10px' } }, selectionInfo(id, contentFor(id, lib, opts).length))) : null;
  const timerPicker = () => h('div', {}, h('div', { class: 'bold', style: { marginBottom: '8px' } }, t('setup.timer')),
    segmented([[0, 'Aus'], [2, '2 min'], [3, '3 min'], [5, '5 min'], [8, '8 min']], opts.discussionMinutes, (v) => upd({ discussionMinutes: v })));

  let options = null;
  if (['imposter', 'spy', 'liar'].includes(id)) {
    const key = id === 'spy' ? 'setup.spyCount' : id === 'liar' ? 'setup.liarCount' : 'setup.imposterCount';
    options = card(h('div', { class: 'headline' }, t('setup.options')),
      stepper(t(key, opts.secretCount), opts.secretCount, 1, maxSecret, (v) => upd({ secretCount: v })),
      h('p', { class: 'muted tiny' }, t('setup.secretMax', maxSecret)),
      id === 'imposter' ? [toggle(t('setup.hint'), opts.showHint, (v) => upd({ showHint: v }), color), h('p', { class: 'muted tiny' }, t('setup.hint.footer'))] : null,
      timerPicker());
  } else if (id === 'charades') {
    options = card(h('div', { class: 'headline' }, t('setup.options')), h('div', { class: 'bold' }, t('setup.turnLength')),
      segmented([[30, '30 s'], [60, '60 s'], [90, '90 s']], opts.charadesSeconds, (v) => upd({ charadesSeconds: v })));
  } else if (id === 'bomb') {
    options = card(h('div', { class: 'headline' }, t('setup.fuse')),
      segmented([['short', t('setup.fuse.short')], ['medium', t('setup.fuse.medium')], ['long', t('setup.fuse.long')]], opts.bombFuse, (v) => upd({ bombFuse: v })),
      h('p', { class: 'muted tiny', style: { marginTop: '8px' } }, t('setup.fuse.footer')));
  } else if (id === 'werewolf') {
    options = card(h('div', { class: 'headline' }, t('setup.options')),
      stepper(t('setup.wolfCount', opts.wolfCount), opts.wolfCount, 1, maxW, (v) => upd({ wolfCount: v })),
      h('p', { class: 'muted tiny' }, t('setup.wolfMax', maxW)),
      toggle('🎙️ Erzählerstimme', opts.narrator, (v) => upd({ narrator: v }), color),
      h('p', { class: 'muted tiny' }, 'Ein sarkastischer, aber sympathischer Erzähler kommentiert das Spiel – laut über den Handy-Lautsprecher und als Text. Im Spiel jederzeit mit 🔊 stummschaltbar.'),
      toggle(t('setup.seer'), opts.seer, (v) => upd({ seer: v }), color),
      toggle(t('setup.doctor'), opts.doctor, (v) => upd({ doctor: v }), color),
      toggle(t('setup.revealRoles'), opts.revealRoles, (v) => upd({ revealRoles: v }), color),
      timerPicker());
  } else if (id === 'taboo') {
    options = card(h('div', { class: 'headline' }, t('setup.options')),
      h('div', { class: 'bold' }, t('setup.teams')), segmented([[2, t('setup.teams.count', 2)], [3, t('setup.teams.count', 3)]], opts.tabooTeams, (v) => upd({ tabooTeams: v })),
      h('div', { class: 'bold', style: { marginTop: '10px' } }, t('setup.turnLength')), segmented([[45, '45 s'], [60, '60 s'], [90, '90 s']], opts.tabooSeconds, (v) => upd({ tabooSeconds: v })),
      h('div', { class: 'bold', style: { marginTop: '10px' } }, t('setup.target')), segmented([[10, '10'], [20, '20'], [30, '30']], opts.tabooTarget, (v) => upd({ tabooTarget: v })),
      h('p', { class: 'muted tiny', style: { marginTop: '8px' } }, t('setup.taboo.footer')));
  }

  return h('main', { class: 'screen' },
    h('div', { class: 'topbar' }, h('button', { class: 'icon-btn', 'aria-label': t('common.back'), onclick: () => go('#/') }, '‹'), h('span', { class: 't' }, t(`game.${id}.title`)), h('span', { style: { width: '46px' } })),
    h('div', { style: { display: 'flex', gap: '14px', alignItems: 'center' } },
      h('div', { class: 'game-icon', style: { background: color, width: '72px', height: '72px', fontSize: '38px', borderRadius: '20px' }, 'aria-hidden': 'true' }, EMOJI[id]),
      h('div', {}, h('h1', { class: 'title-l' }, t(`game.${id}.title`)), h('p', { class: 'muted small' }, t(`game.${id}.tagline`)),
        h('p', { class: 'tiny bold', style: { color } }, t('game.playerRange', g.min, g.max)))),
    card(h('div', { class: 'headline' }, t('setup.rules')), h('ol', { class: 'rules' }, t(`game.${id}.rules`).split('|').map((r) => h('li', {}, r.trim()))),
      btn('🎬 Erklärvideo ansehen', () => { state.modal = `video:${id}`; render(); }, { variant: 'outline' })),
    h('button', { class: 'card', style: { textAlign: 'left', display: 'flex', alignItems: 'center', gap: '10px' }, onclick: () => { state.modal = 'players'; render(); } },
      h('div', { style: { flex: 1 } }, h('div', { class: 'headline' }, t('setup.players', n)), h('div', { class: 'muted small' }, state.players.map((p) => p.name).join(', '))),
      h('span', { 'aria-hidden': 'true', style: { fontSize: '22px' } }, issues.length ? '⚠️' : '✅')),
    contentCard,
    options,
    h('div', { class: 'grow' }),
    h('div', { class: 'sticky-bottom' },
      issueText ? h('p', { class: 'issue', role: 'alert' }, issueText) : null,
      btn(`▶ ${t('setup.start')}`, () => startGame(id), { color, disabled: Boolean(issues.length || noContent) })));
}

function issueMessage(i) {
  switch (i.type) {
    case 'tooFew': return t('roster.tooFew', i.min, i.have);
    case 'tooMany': return t('roster.tooMany', i.max, i.have);
    case 'emptyName': return t('roster.emptyName', i.index + 1);
    default: return t('roster.duplicate', i.name);
  }
}

// ---------------------------------------------------------------- Partie
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen');
    else { await wakeLock?.release(); wakeLock = null; }
  } catch { /* nicht unterstützt */ }
}

function startGame(id) {
  if (state.game) return;
  const players = state.players.map((p) => ({ id: p.id, name: L.normalizeName(p.name) }));
  const opts = { ...setupOptions[id] };
  const pool = random.shuffled(contentFor(id, library(), opts)); // gefilterte Karten, frisch gemischt
  state.game = createGame({ game: id, players, options: opts, library: library(), pool, random, rerender: render, exit: endGame, askExit });
  history.pushState(null, '', '#/play');
  keepAwake(true);
  render();                                   // erst den Spielbildschirm zeichnen …
  window.scrollTo({ top: 0, behavior: 'instant' }); // … dann nach oben – kein Zwischenbild mit dem Setup
}

function endGame() {
  state.game?.dispose?.();
  const id = state.game?.id;
  state.game = null; state.dialog = null;
  keepAwake(false);
  history.replaceState(null, '', `#/setup/${id}`);
  render();
}

function askExit() {
  state.dialog = h('div', { class: 'dialog', role: 'alertdialog', 'aria-modal': 'true' },
    h('div', {}, h('div', { class: 'title-m' }, t('play.exit.title')), h('p', { class: 'muted' }, t('play.exit.message')),
      btn(t('play.exit.confirm'), endGame),
      btn(t('common.cancel'), () => { state.dialog = null; render(); }, { variant: 'outline' })));
  render();
}

// Sichtschutz: Beim Verlassen der Seite/App werden Geheimnisse verdeckt.
// Länger als 30 Minuten im Hintergrund (z. B. App am iPhone nur weggewischt): komplett neu starten.
const RESET_AFTER_MS = 30 * 60 * 1000;
let hiddenSince = null;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenSince = Date.now(); document.body.classList.add('covered'); state.game?.conceal?.(); return; }
  if (hiddenSince && Date.now() - hiddenSince > RESET_AFTER_MS) { location.replace(location.pathname); return; }
  hiddenSince = null;
  document.body.classList.remove('covered'); if (state.game) { keepAwake(true); render(); }
});

// ---------------------------------------------------------------- Start
async function loadContent() {
  try {
    const entries = await Promise.all(Object.entries(L.CONTENT_FILES).map(async ([key, file]) => {
      const res = await fetch(`content/${file}.json`);
      if (!res.ok) throw new Error(file);
      return [key, await res.json()];
    }));
    state.library = Object.fromEntries(entries);
  } catch {
    state.contentError = true; state.library = {};
  }
}

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
// Immer auf der Startseite beginnen.
history.replaceState(null, '', location.pathname);
// Aus dem Browser-Zwischenspeicher wiederhergestellt (Zurück/Tab wieder geöffnet)? → frisch laden.
window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
await loadContent();
render();
