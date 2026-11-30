// Fremdschämfabrik – Web-Version. Einstieg, Navigation, Start, Spieler, Einstellungen, Setup.
import * as L from './logic.js';
import { t, h, btn, card, chip, stepper, toggle, segmented, COLORS, EMOJI, PALETTE, haptic } from './ui.js';
import { createGame } from './games.js';

const app = document.getElementById('app');
const random = L.RandomSource.system();

// ---------------------------------------------------------------- Speicher (nur lokal im Browser)
const store = {
  get(key, fallback) { try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* privat-Modus o. ä. */ } },
};
const defaultName = (n) => t('players.defaultName', n);

const state = {
  players: store.get('players.v1', null) ?? [1, 2, 3, 4].map((n) => ({ id: L.newId(), name: defaultName(n) })),
  familyMode: store.get('settings.familyMode', true),
  library: null,
  contentError: false,
  filter: null,
  modal: null,          // 'players' | 'settings'
  game: null,           // laufende Partie
};
const savePlayers = () => store.set('players.v1', state.players);
const library = () => L.filterLibrary(state.library ?? {}, state.familyMode);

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
  if (state.dialog) nodes.push(state.dialog);
  app.replaceChildren(...nodes);
}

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
        btn(`🎲 ${t('home.surprise')}`, surprise, { color: 'rgba(28,18,51,.85)', fg: '#fff' }))),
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
  const badge = g.isNew ? h('span', { class: 'badge' }, t('badge.new')) : g.popular ? h('span', { class: 'badge', style: { background: 'var(--mint)', color: '#fff' } }, t('badge.popular')) : null;
  return h('button', { class: 'game-card', onclick: () => go(`#/setup/${g.id}`), 'aria-label': `${t(`game.${g.id}.title`)}. ${t(`game.${g.id}.tagline`)}. ${t('game.playerRange', g.min, g.max)}` },
    h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' } },
      h('div', { class: 'game-icon', style: { background: color }, 'aria-hidden': 'true' }, EMOJI[g.id]), badge),
    h('div', { class: 'name' }, t(`game.${g.id}.title`)),
    h('div', { class: 'tag' }, t(`game.${g.id}.tagline`)),
    h('div', { class: 'meta', style: { color } }, `👥 ${t('game.playerRange', g.min, g.max)} · ${t(`kind.${g.kind}`)}`));
}

function surprise() {
  const n = state.players.length;
  const fitting = L.GAMES.filter((g) => g.available && g.id !== 'chooser' && g.min <= n && n <= g.max);
  const pick = random.element(fitting);
  if (pick) { haptic(); go(`#/setup/${pick.id}`); } else { state.modal = 'players'; render(); }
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
    h('p', { class: 'muted tiny' }, 'Namen bleiben nur in diesem Browser auf diesem Gerät.'),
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
    card(toggle(t('settings.familyMode'), state.familyMode, (v) => { state.familyMode = v; store.set('settings.familyMode', v); render(); }),
      h('p', { class: 'muted small' }, t('settings.familyMode.footer'))),
    card(toggle(t('settings.haptics'), store.get('settings.haptics', true), (v) => { store.set('settings.haptics', v); render(); }),
      h('p', { class: 'muted tiny' }, 'Funktioniert nur auf Geräten, deren Browser Vibration unterstützt (z. B. Android).')),
    card(h('div', { class: 'headline' }, t('settings.content')),
      counts.map(([g, k]) => h('div', { class: 'list-row' }, h('span', {}, t(`game.${g}.title`)), h('span', { class: 'v' }, (lib[k] ?? []).length)))),
    card(h('div', { class: 'headline' }, t('settings.privacy')), h('p', { class: 'muted small' }, 'Keine Anmeldung, keine Werbung, kein Tracking, keine Cookies. Spielernamen und Einstellungen bleiben nur in diesem Browser.')),
    h('p', { class: 'muted tiny', style: { textAlign: 'center' } }, t('settings.about'), ' · Web-Version 1.0'),
  ];
}

// ---------------------------------------------------------------- Setup
const setupOptions = {};
function defaultOptions(id) {
  const n = Math.max(state.players.length, 5);
  return {
    secretCount: 1, showHint: true, categories: [], discussionMinutes: 3, charadesSeconds: 60, bombFuse: 'medium',
    wolfCount: L.recommendedWolves(n), seer: true, doctor: true, revealRoles: true, tabooTeams: 2, tabooSeconds: 60, tabooTarget: 20,
  };
}

function contentFor(id, lib, opts) {
  const cat = (items) => (opts.categories.length ? items.filter((i) => opts.categories.includes(i.category)) : items);
  switch (id) {
    case 'imposter': return cat(lib.imposter);
    case 'charades': return cat(lib.charades);
    case 'hundredQuestions': return cat(lib.hundredQuestions);
    case 'factOrFake': return lib.facts;
    case 'chooser': case 'werewolf': return [true];
    default: return lib[id] ?? [];
  }
}

function setupScreen(id) {
  const g = L.gameInfo(id); const color = COLORS[g.kind]; const lib = library();
  const opts = (setupOptions[id] ??= defaultOptions(id));
  const n = state.players.length;
  const maxSecret = L.maxSecretRoles(Math.max(n, 3)); opts.secretCount = Math.min(Math.max(1, opts.secretCount), maxSecret);
  const maxW = L.maxWolves(Math.max(n, 5)); opts.wolfCount = Math.min(Math.max(1, opts.wolfCount), maxW);
  const issues = L.rosterIssues(state.players, g);
  const noContent = contentFor(id, lib, opts).length === 0;
  const issueText = issues[0] ? issueMessage(issues[0]) : noContent ? t('setup.noContent') : null;
  const upd = (patch) => { Object.assign(opts, patch); render(); };

  const categoryPicker = (cats) => h('div', {}, h('div', { class: 'bold', style: { marginBottom: '8px' } }, t('setup.categories')),
    h('div', { class: 'chips' }, chip(t('setup.categories.all'), !opts.categories.length, () => upd({ categories: [] }), color),
      cats.map((c) => chip(c, opts.categories.includes(c), () => upd({ categories: opts.categories.includes(c) ? opts.categories.filter((x) => x !== c) : [...opts.categories, c] }), color))));
  const timerPicker = () => h('div', {}, h('div', { class: 'bold', style: { marginBottom: '8px' } }, t('setup.timer')),
    segmented([[0, 'Aus'], [2, '2 min'], [3, '3 min'], [5, '5 min'], [8, '8 min']], opts.discussionMinutes, (v) => upd({ discussionMinutes: v })));

  let options = null;
  if (['imposter', 'spy', 'liar'].includes(id)) {
    const key = id === 'spy' ? 'setup.spyCount' : id === 'liar' ? 'setup.liarCount' : 'setup.imposterCount';
    options = card(h('div', { class: 'headline' }, t('setup.options')),
      stepper(t(key, opts.secretCount), opts.secretCount, 1, maxSecret, (v) => upd({ secretCount: v })),
      h('p', { class: 'muted tiny' }, t('setup.secretMax', maxSecret)),
      id === 'imposter' ? [toggle(t('setup.hint'), opts.showHint, (v) => upd({ showHint: v }), color), h('p', { class: 'muted tiny' }, t('setup.hint.footer'))] : null,
      timerPicker(),
      id === 'imposter' ? h('div', { style: { marginTop: '12px' } }, categoryPicker(L.uniqueCategories(lib.imposter))) : null);
  } else if (id === 'charades') {
    options = card(h('div', { class: 'headline' }, t('setup.options')), h('div', { class: 'bold' }, t('setup.turnLength')),
      segmented([[30, '30 s'], [60, '60 s'], [90, '90 s']], opts.charadesSeconds, (v) => upd({ charadesSeconds: v })),
      h('div', { style: { marginTop: '12px' } }, categoryPicker(L.uniqueCategories(lib.charades))));
  } else if (id === 'bomb') {
    options = card(h('div', { class: 'headline' }, t('setup.fuse')),
      segmented([['short', t('setup.fuse.short')], ['medium', t('setup.fuse.medium')], ['long', t('setup.fuse.long')]], opts.bombFuse, (v) => upd({ bombFuse: v })),
      h('p', { class: 'muted tiny', style: { marginTop: '8px' } }, t('setup.fuse.footer')));
  } else if (id === 'werewolf') {
    options = card(h('div', { class: 'headline' }, t('setup.options')),
      stepper(t('setup.wolfCount', opts.wolfCount), opts.wolfCount, 1, maxW, (v) => upd({ wolfCount: v })),
      h('p', { class: 'muted tiny' }, t('setup.wolfMax', maxW)),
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
  } else if (id === 'hundredQuestions') {
    options = card(categoryPicker(L.uniqueCategories(lib.hundredQuestions)));
  }

  return h('main', { class: 'screen' },
    h('div', { class: 'topbar' }, h('button', { class: 'icon-btn', 'aria-label': t('common.back'), onclick: () => go('#/') }, '‹'), h('span', { class: 't' }, t(`game.${id}.title`)), h('span', { style: { width: '46px' } })),
    h('div', { style: { display: 'flex', gap: '14px', alignItems: 'center' } },
      h('div', { class: 'game-icon', style: { background: color, width: '72px', height: '72px', fontSize: '38px', borderRadius: '20px' }, 'aria-hidden': 'true' }, EMOJI[id]),
      h('div', {}, h('h1', { class: 'title-l' }, t(`game.${id}.title`)), h('p', { class: 'muted small' }, t(`game.${id}.tagline`)),
        h('p', { class: 'tiny bold', style: { color } }, t('game.playerRange', g.min, g.max)))),
    card(h('div', { class: 'headline' }, t('setup.rules')), h('ol', { class: 'rules' }, t(`game.${id}.rules`).split('|').map((r) => h('li', {}, r.trim())))),
    h('button', { class: 'card', style: { textAlign: 'left', display: 'flex', alignItems: 'center', gap: '10px' }, onclick: () => { state.modal = 'players'; render(); } },
      h('div', { style: { flex: 1 } }, h('div', { class: 'headline' }, t('setup.players', n)), h('div', { class: 'muted small' }, state.players.map((p) => p.name).join(', '))),
      h('span', { 'aria-hidden': 'true', style: { fontSize: '22px' } }, issues.length ? '⚠️' : '✅')),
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
  state.game = createGame({ game: id, players, options: opts, library: library(), random, rerender: render, exit: endGame, askExit });
  history.pushState(null, '', '#/play');
  keepAwake(true);
  window.scrollTo(0, 0);
  render();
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
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { document.body.classList.add('covered'); state.game?.conceal?.(); }
  else { document.body.classList.remove('covered'); if (state.game) { keepAwake(true); render(); } }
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
if (route().page === 'play') history.replaceState(null, '', '#/');
await loadContent();
render();
