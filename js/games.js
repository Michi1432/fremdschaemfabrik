// Oberflächen aller Spiele. Jede Fabrik liefert { id, view(), dispose(), conceal() }.
import * as L from './logic.js';
import { narratorText, speak, stopSpeaking, canSpeak } from './narrator.js';
import { t, h, btn, card, promptCard, ranking, ring, fmtTime, secretHandoff, haptic, COLORS, PALETTE } from './ui.js';

export function createGame(ctx) {
  const factory = FACTORIES[ctx.game];
  const game = factory(ctx);
  const inner = game.view;
  // Gemeinsamer Rahmen: Kopfzeile mit Beenden.
  game.view = () => {
    const content = inner();
    if (game.fullscreen?.()) return h('div', { class: 'play' }, content, closeButton(ctx, true));
    return h('div', { class: 'play', style: { display: 'flex', flexDirection: 'column', minHeight: '100dvh' } },
      h('div', { class: 'topbar', style: { padding: 'calc(var(--safe-top) + 10px) 16px 0' } },
        closeButton(ctx), h('span', { class: 't' }, t(`game.${ctx.game}.title`)), h('span', { style: { width: '46px' } })),
      content);
  };
  game.id = ctx.game;
  return game;
}

function closeButton(ctx, floating = false) {
  return h('button', { class: 'icon-btn', 'aria-label': t('play.exit.title'), onclick: ctx.askExit,
    style: floating ? { position: 'fixed', top: 'calc(var(--safe-top) + 10px)', left: '16px', zIndex: 10 } : undefined }, '✕');
}

/** Hilfsfunktion: Intervall, das beim Beenden aufgeräumt wird. */
function timers() {
  const ids = new Set();
  return {
    every(ms, fn) { const id = setInterval(fn, ms); ids.add(id); return () => { clearInterval(id); ids.delete(id); }; },
    clear() { ids.forEach(clearInterval); ids.clear(); },
  };
}
const active = () => !document.hidden;
const $ = (sel) => document.querySelector(sel);

// ================================================================ Imposter / Spion / Lügner
function secretRoleGame(ctx) {
  const { players, options: o, random } = ctx;
  const mode = ctx.game;
  const color = COLORS.bluff;
  const bag = new L.ShuffleBag(ctx.pool, random); // bereits nach Kategorie/Schwierigkeit gefiltert
  const tm = timers();
  let round = null; let error = null; let rounds = 0; let caught = 0; let questionShown = false; let remaining = 0; let stopTimer = null;

  function newRound() {
    questionShown = false;
    try { round = new L.SecretRoleRound({ mode, players, secretCount: o.secretCount, showHint: o.showHint, content: bag.draw(), random }); error = null; }
    catch (e) { round = null; error = e; }
  }
  newRound();

  function secretContent(c) {
    if (c.type === 'word') return [h('p', { class: 'muted bold' }, t('imposter.yourWord')), h('div', { class: 'big-word' }, c.word), h('p', { class: 'muted' }, t('imposter.category', c.category))];
    if (c.type === 'imposter') return [h('div', { class: 'emoji-xl' }, '🎭'), h('div', { class: 'big-word' }, t('imposter.youAre')),
      c.hint ? h('div', { class: 'title-m', style: { color: 'var(--secret-accent)' } }, t('imposter.hint', c.hint)) : null, h('p', { class: 'muted' }, t('imposter.youAre.text'))];
    if (c.type === 'location') return [h('p', { class: 'muted bold' }, t('spy.location')), h('div', { class: 'big-word' }, c.location), h('div', { class: 'title-m', style: { color: 'var(--secret-accent)' } }, t('spy.role', c.role))];
    if (c.type === 'spy') return [h('div', { class: 'emoji-xl' }, '🕵️'), h('div', { class: 'big-word' }, t('spy.youAre')), h('p', { class: 'muted' }, t('spy.youAre.text'))];
    // Lügner und alle anderen sehen dieselbe Aufmachung – niemand merkt, wer lügt.
    return [h('p', { class: 'muted bold' }, t('liar.yourQuestion')), h('div', { class: 'title-l' }, c.text), h('p', { class: 'muted' }, t('liar.remember'))];
  }

  function startDiscussionTimer() {
    stopTimer?.();
    remaining = o.discussionMinutes * 60;
    if (!remaining) return;
    stopTimer = tm.every(1000, () => {
      if (!active() || round?.phase.name !== 'discussion') return;
      remaining = Math.max(0, remaining - 1);
      const el = $('.ring'); if (el) el.replaceWith(ring(remaining / (o.discussionMinutes * 60), remaining ? color : 'var(--blush)', remaining ? fmtTime(remaining) : t('secret.timeUp')));
      if (!remaining) { haptic([80, 60, 80]); stopTimer(); }
    });
  }

  function view() {
    if (error) return h('div', { class: 'screen center' }, h('div', { class: 'emoji-xl' }, '⚠️'),
      h('p', { class: 'title-m' }, error.code === 'invalidSecretCount' ? t('secret.error.count', error.max) : t('setup.noContent')), btn(t('common.back'), ctx.exit));
    const p = round.phase;
    if (p.name === 'dealing') {
      return secretHandoff({ name: round.players[p.index].name, step: p.index + 1, total: players.length, revealed: p.revealed,
        isLast: p.index === players.length - 1, onReveal: () => { haptic(); round.reveal(); ctx.rerender(); },
        onHide: () => { haptic(); round.hideAndPass(); if (round.phase.name === 'discussion') startDiscussionTimer(); ctx.rerender(); },
        secret: secretContent(round.cards[p.index]) });
    }
    if (p.name === 'discussion') {
      return h('div', { class: 'screen center' },
        h('div', { class: 'emoji-xl' }, '💬'), h('h1', { class: 'title-xl' }, t('secret.discussion.title')),
        h('p', { class: 'muted' }, t(`${mode}.discussion.text`, round.startingPlayer?.name ?? '')),
        mode === 'liar' ? (questionShown
          ? card(h('p', { class: 'muted small bold' }, t('liar.realQuestion')), h('p', { class: 'title-m' }, round.answer))
          : btn(t('liar.revealQuestion'), () => { questionShown = true; ctx.rerender(); }, { variant: 'outline' })) : null,
        o.discussionMinutes ? ring(remaining / (o.discussionMinutes * 60), color, fmtTime(remaining)) : null,
        h('div', { class: 'grow' }),
        btn(`✋ ${t('secret.toVoting')}`, () => { haptic(); round.startVoting(); ctx.rerender(); }, { color }));
    }
    if (p.name === 'voting') {
      const accuse = (id) => { if (round.phase.name !== 'voting') return; round.accuse(id); rounds++; if (round.accusationWasCorrect) { caught++; haptic([30, 40, 30]); } else haptic(120); ctx.rerender(); };
      return h('div', { class: 'screen' }, h('h1', { class: 'title-l' }, t('secret.voting.title')), h('p', { class: 'muted' }, t(`${mode}.voting.text`)),
        h('div', { class: 'grid', style: { gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' } }, players.map((pl) => btn(pl.name, () => accuse(pl.id), { color }))),
        btn(t('secret.noAgreement'), () => accuse(null), { variant: 'outline' }));
    }
    const ok = round.accusationWasCorrect === true;
    const accused = players.find((x) => x.id === p.accusedId);
    return h('div', { class: 'screen center' },
      h('div', { class: 'emoji-xl' }, ok ? '✅' : '🎭'), h('h1', { class: 'title-xl' }, t(ok ? 'secret.caught' : 'secret.escaped')),
      accused ? h('p', { class: 'muted bold' }, t('secret.accused', accused.name)) : null,
      card(h('p', { class: 'title-m' }, t(`${mode}.reveal.who`, round.secretPlayers.map((x) => x.name).join(', '))),
        h('p', { class: 'title-m', style: { color } }, t(`${mode}.reveal.answer`, round.answer)),
        round.alternateAnswer ? h('p', { class: 'bold' }, t('liar.reveal.liarQuestion', round.alternateAnswer)) : null,
        h('p', { class: 'muted small' }, t(`${mode}.lastChance`))),
      h('p', { class: 'muted bold small' }, t('secret.stats', caught, rounds)),
      btn(`↻ ${t('common.playAgain')}`, () => { newRound(); ctx.rerender(); }, { color }),
      btn(t('common.finish'), ctx.exit, { variant: 'outline' }));
  }

  return { view, dispose: tm.clear, conceal: () => round?.conceal() };
}

// ================================================================ Werwölfe
function werewolfGame(ctx) {
  const { players, options: o, random } = ctx;
  const color = COLORS.bluff; const tm = timers();
  let game; let error = null; let remaining = 0;
  const roleName = (r) => t(`werewolf.role.${r}`);
  const roleEmoji = { werewolf: '🐺', villager: '🏠', seer: '🔮', doctor: '🩺' };
  function newGame() {
    try { game = new L.WerewolfGame({ players, wolfCount: o.wolfCount, seer: o.seer, doctor: o.doctor, random }); error = null; }
    catch (e) { error = e; }
    lastKey = null; narration = '';
  }
  // ---- Erzähler: spricht bei jedem neuen öffentlichen Moment einen (zufälligen) sarkastischen Satz.
  let lastKey = null; let narration = ''; let voiceOn = o.narrator !== false;
  function narrate(p) {
    let key = null; let event = null; const vars = {};
    if (p.name === 'dealing' && p.index === 0 && !p.revealed) { key = 'start'; event = 'start'; }
    else if (p.name === 'nightIntro') { key = `night${game.nightNumber}`; event = 'night'; vars.n = game.nightNumber; }
    else if (p.name === 'morning') { key = `morning${game.nightNumber}`; const v = game.player(p.victimId); event = v ? 'victim' : 'saved'; vars.name = v?.name; }
    else if (p.name === 'day') { key = `day${game.nightNumber}`; event = 'day'; }
    else if (p.name === 'dayResult') { key = `result${game.nightNumber}`; const v = game.player(p.eliminatedId); event = v ? 'banished' : 'noBanish'; vars.name = v?.name; }
    else if (p.name === 'gameOver') { key = 'over'; event = p.winner === 'village' ? 'village' : 'wolves'; }
    if (!key || key === lastKey) return;
    lastKey = key;
    narration = narratorText(event, vars, random);
    if (event === 'banished' && o.revealRoles) narration += ' ' + narratorText('banishedRole', { name: vars.name, role: roleName(game.role(p.eliminatedId)) }, random);
    if (voiceOn) speak(narration);
  }
  const narratorBox = () => (narration ? h('div', { class: 'narrator' },
    h('div', { class: 'narrator-head' }, h('span', {}, '🎙️ Der Erzähler'),
      canSpeak() ? h('button', { class: 'narrator-mute', 'aria-label': voiceOn ? 'Erzählerstimme aus' : 'Erzählerstimme an',
        onclick: () => { voiceOn = !voiceOn; if (voiceOn) speak(narration); else stopSpeaking(); ctx.rerender(); } }, voiceOn ? '🔊' : '🔇') : null),
    h('p', {}, narration)) : null);
  newGame();

  const roleLine = (id) => (o.revealRoles && id ? h('p', { class: 'muted bold' }, t('werewolf.wasRole', roleName(game.role(id)))) : null);
  const announce = (emoji, title, text, id, label, action) => h('div', { class: 'screen center' },
    h('div', { class: 'emoji-xl' }, emoji), h('h1', { class: 'title-xl' }, title), h('p', { class: 'title-m' }, text), roleLine(id), narratorBox(),
    h('div', { class: 'grow' }), btn(`→ ${label}`, () => { haptic(); action(); ctx.rerender(); }, { color }));

  function startDayTimer() {
    remaining = o.discussionMinutes * 60;
    if (!remaining) return;
    const stop = tm.every(1000, () => {
      if (!active() || game.phase.name !== 'day') { if (game.phase.name !== 'day') stop(); return; }
      remaining = Math.max(0, remaining - 1);
      const el = $('#day-timer'); if (el) el.textContent = remaining ? `⏱ ${fmtTime(remaining)}` : `⏱ ${t('secret.timeUp')}`;
      if (!remaining) { haptic([80, 60, 80]); stop(); }
    });
  }

  function view() {
    if (error) return h('div', { class: 'screen center' }, h('p', { class: 'title-m' }, error.code === 'invalidWolfCount' ? t('werewolf.error.count', error.max) : t('roster.tooFew', error.min, players.length)), btn(t('common.back'), ctx.exit));
    const p = game.phase;
    narrate(p);
    if (p.name === 'dealing' && p.index === 0 && !p.revealed && narration) {
      return h('div', { class: 'screen center' }, h('div', { class: 'emoji-xl' }, '🐺'), h('h1', { class: 'title-xl' }, t('game.werewolf.title')), narratorBox(),
        h('div', { class: 'grow' }), btn(`→ ${t('werewolf.dealRoles')}`, () => { haptic(); narration = ''; stopSpeaking(); ctx.rerender(); }, { color }));
    }
    if (p.name === 'dealing') {
      const pl = players[p.index]; const role = game.role(pl.id);
      const others = game.fellowWolves(pl.id).map((x) => x.name);
      return secretHandoff({ name: pl.name, step: p.index + 1, total: players.length, revealed: p.revealed, isLast: p.index === players.length - 1,
        onReveal: () => { haptic(); game.reveal(); ctx.rerender(); }, onHide: () => { haptic(); game.hideAndPass(); ctx.rerender(); },
        secret: [h('div', { class: 'emoji-xl' }, roleEmoji[role]), h('div', { class: 'big-word' }, t('werewolf.youAre', roleName(role))),
          h('p', { class: 'muted' }, t(`werewolf.role.${role}.text`)),
          role === 'werewolf' ? h('p', { class: 'bold', style: { color: 'var(--secret-accent)' } }, others.length ? t('werewolf.fellowWolves', others.join(', ')) : t('werewolf.aloneWolf')) : null] });
    }
    if (p.name === 'nightIntro') return h('div', { class: 'screen center' }, h('div', { class: 'emoji-xl' }, '🌙'),
      h('h1', { class: 'title-xl' }, t('werewolf.night.title', game.nightNumber)), h('p', { class: 'muted' }, t('werewolf.night.text')),
      h('p', { class: 'bold', style: { color } }, t('werewolf.aliveCount', game.alivePlayers.length)), narratorBox(), h('div', { class: 'grow' }),
      btn(`🌙 ${t('werewolf.night.start')}`, () => { haptic(); game.startNight(); ctx.rerender(); }, { color: 'var(--grape)' }));
    if (p.name === 'night') {
      const actor = game.currentPlayer; const role = game.role(actor.id); const step = game.nightStep;
      const others = role === 'werewolf' ? game.fellowWolves(actor.id).filter((x) => game.isAlive(x.id)).map((x) => x.name) : [];
      let body;
      if (game.actionDone) {
        const sr = game.seerResult;
        body = [h('div', { class: 'emoji-xl' }, '✅'), role === 'seer' && sr
          ? h('div', { class: 'title-m', style: { color: sr.isWerewolf ? 'var(--accent)' : '#fff' } }, t(sr.isWerewolf ? 'werewolf.seer.isWolf' : 'werewolf.seer.notWolf', game.player(sr.targetId).name))
          : h('p', { class: 'bold' }, t('werewolf.action.saved'))];
      } else {
        body = h('div', { class: 'grid', style: { gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', width: '100%' } },
          game.nightTargets(actor.id).map((x) => btn(x.name, () => { haptic(); game.nightAction(x.id); ctx.rerender(); }, { variant: 'secret' })));
      }
      return secretHandoff({ name: actor.name, step: step.current, total: step.total, revealed: p.revealed, isLast: step.current === step.total,
        canHide: game.actionDone, onReveal: () => { haptic(); game.reveal(); ctx.rerender(); }, onHide: () => { haptic(); game.hideAndPass(); ctx.rerender(); },
        secret: [h('p', { class: 'muted bold small' }, t('werewolf.yourRole', roleName(role))), h('div', { class: 'title-l' }, t(`werewolf.action.${role}`)),
          others.length ? h('p', { class: 'small bold', style: { color: 'var(--secret-accent)' } }, t('werewolf.fellowWolves', others.join(', '))) : null, body] });
    }
    if (p.name === 'morning') {
      const v = game.player(p.victimId);
      return announce(v ? '🌅' : '☀️', t('werewolf.morning.title'), v ? t('werewolf.morning.victim', v.name) : t('werewolf.morning.none'), p.victimId, t('werewolf.toDay'),
        () => { game.continueFromMorning(); if (game.phase.name === 'day') startDayTimer(); });
    }
    if (p.name === 'day') {
      return h('div', { class: 'screen' }, h('h1', { class: 'title-l' }, t('werewolf.day.title')), narratorBox(), h('p', { class: 'muted' }, t('werewolf.day.text')),
        o.discussionMinutes ? h('div', { id: 'day-timer', class: 'title-m', style: { color } }, `⏱ ${fmtTime(remaining)}`) : null,
        h('div', { class: 'grid', style: { gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' } },
          game.alivePlayers.map((x) => btn(x.name, () => { haptic(120); game.eliminate(x.id); ctx.rerender(); }, { color }))),
        btn(t('werewolf.day.nobody'), () => { game.eliminate(null); ctx.rerender(); }, { variant: 'outline' }));
    }
    if (p.name === 'dayResult') {
      const v = game.player(p.eliminatedId);
      return announce('⚖️', t('werewolf.dayResult.title'), v ? t('werewolf.dayResult.banished', v.name) : t('werewolf.dayResult.none'), p.eliminatedId, t('werewolf.toNight'), () => game.continueFromDayResult());
    }
    return h('div', { class: 'screen center' }, h('div', { class: 'emoji-xl' }, p.winner === 'village' ? '🏠' : '🐺'),
      h('h1', { class: 'title-xl' }, t(p.winner === 'village' ? 'werewolf.win.village' : 'werewolf.win.wolves')), narratorBox(),
      h('div', { style: { width: '100%', textAlign: 'left' } }, ranking(t('werewolf.allRoles'), players.map((x) => ({ name: x.name + (game.isAlive(x.id) ? '' : ' ✝'), value: roleName(game.role(x.id)) })))),
      btn(`↻ ${t('common.playAgain')}`, () => { newGame(); ctx.rerender(); }, { color }), btn(t('common.finish'), ctx.exit, { variant: 'outline' }));
  }
  return { view, dispose: () => { tm.clear(); stopSpeaking(); }, conceal: () => { game?.conceal(); stopSpeaking(); } };
}

// ================================================================ Bombe
function bombGame(ctx) {
  const { players, options: o, random } = ctx;
  const color = COLORS.words; const tm = timers();
  const s = new L.BombSession({ players, prompts: ctx.pool, fuse: L.BOMB_FUSES[o.bombFuse], random });
  let sinceTick = 0;
  function start() {
    s.acknowledgeExplosion(); s.startRound(); sinceTick = 0; haptic(); ctx.rerender();
    const stop = tm.every(50, () => {
      if (s.phase.name !== 'ticking') { stop(); return; }
      if (!active()) return;
      if (s.advance(0.05)) { haptic([200, 80, 200]); stop(); ctx.rerender(); return; }
      sinceTick += 0.05;
      if (sinceTick >= 0.9 - 0.65 * s.tension) { sinceTick = 0; haptic(10 + Math.round(30 * s.tension)); $('.bomb')?.classList.toggle('pulse'); }
    });
  }
  const rank = () => ranking(t('bomb.ranking'), players.map((p, i) => ({ player: p, points: s.explosions.score(p.id), i })).sort((a, b) => (a.points - b.points) || (a.i - b.i)).map((r) => ({ name: r.player.name, value: t('bomb.explosions', r.points) })));
  function view() {
    if (s.phase.name === 'ticking') {
      return h('div', { class: 'screen center' }, h('p', { class: 'muted bold' }, t('bomb.task')), h('div', { class: 'title-xl' }, s.prompt.text),
        h('div', { class: 'grow' }), h('div', { class: 'bomb', 'aria-hidden': 'true' }, '💣'),
        h('p', { class: 'title-m' }, t('bomb.holder', s.holder.name)), h('div', { class: 'grow' }),
        h('button', { class: 'pass-btn', style: { background: color }, 'aria-label': t('bomb.pass.hint'),
          onclick: () => { haptic(); s.pass(); const el = $('.screen .title-m'); if (el) el.textContent = t('bomb.holder', s.holder.name); } }, '➡️ ', t('bomb.pass')));
    }
    if (s.phase.name === 'exploded') {
      const loser = players.find((x) => x.id === s.phase.loserId);
      return h('div', { class: 'screen center' }, h('div', { class: 'huge', style: { color: 'var(--blush)' } }, t('bomb.boom')),
        h('p', { class: 'title-m' }, t('bomb.loser', loser.name)), h('p', { class: 'muted bold' }, t('bomb.passes', s.passesThisRound)),
        h('div', { style: { width: '100%', textAlign: 'left' } }, rank()),
        btn(`↻ ${t('bomb.nextRound')}`, start, { color, disabled: !s.hasContent }), btn(t('common.finish'), ctx.exit, { variant: 'outline' }));
    }
    return h('div', { class: 'screen center' }, h('div', { class: 'emoji-xl' }, '💣'), h('h1', { class: 'title-xl' }, t('bomb.ready.title')),
      h('p', { class: 'muted' }, t('bomb.ready.text', s.holder?.name ?? '')),
      s.roundsPlayed ? h('div', { style: { width: '100%', textAlign: 'left' } }, rank()) : null,
      s.hasContent ? null : h('p', { class: 'issue' }, t('setup.noContent')),
      h('div', { class: 'grow' }), btn(`🔥 ${t('bomb.start')}`, start, { color, disabled: !s.hasContent }));
  }
  return { view, dispose: tm.clear };
}

// ================================================================ Wer bin ich? / Scharade
function charadesGame(ctx) {
  const { players, options: o, random } = ctx;
  const color = COLORS.guessing; const tm = timers();
  const s = new L.CharadesSession({ players, prompts: ctx.pool, secondsPerTurn: o.charadesSeconds, random });
  let countdown = null;
  function startCountdown() {
    if (countdown !== null) return;
    countdown = 3; haptic(); ctx.rerender();
    const stop = tm.every(1000, () => {
      countdown--;
      if (countdown > 0) { haptic(); ctx.rerender(); return; }
      stop(); countdown = null; s.startTurn(); ctx.rerender();
      const stopTick = tm.every(100, () => {
        if (s.phase !== 'playing') { stopTick(); return; }
        if (!active()) return;
        if (s.tick(0.1)) { haptic([100, 50, 100]); stopTick(); ctx.rerender(); return; }
        const el = $('.timer-pill'); if (el) el.textContent = Math.ceil(s.remaining);
      });
    });
  }
  const mark = (outcome) => { haptic(outcome === 'correct' ? [20, 30, 20] : 60); s.mark(outcome); if (s.phase !== 'playing') { ctx.rerender(); return; }
    $('#term').textContent = s.current.text; $('#cat').textContent = s.current.category ?? ''; $('#score').textContent = t('charades.score', s.correctThisTurn); };
  const nextName = () => players[(s.turnIndex + 1) % players.length].name;
  return {
    fullscreen: () => s.phase === 'playing',
    dispose: tm.clear,
    view() {
      if (countdown !== null) return h('div', { class: 'screen center' }, h('div', { class: 'countdown', style: { color } }, countdown));
      if (s.phase === 'playing') {
        return h('div', {},
          h('div', { class: 'split' },
            h('button', { style: { background: 'var(--tangerine)' }, onclick: () => mark('skipped') }, '← ', t('charades.skip')),
            h('button', { style: { background: 'var(--mint)' }, onclick: () => mark('correct') }, '✓ ', t('charades.correct'))),
          h('div', { class: 'overlay-info' }, h('div', { class: 'timer-pill' }, Math.ceil(s.remaining)), h('div', { class: 'grow' }),
            h('div', { id: 'term', class: 'huge' }, s.current.text), h('div', { id: 'cat', class: 'bold' }, s.current.category ?? ''), h('div', { class: 'grow' }),
            h('div', { id: 'score', class: 'title-m' }, t('charades.score', s.correctThisTurn))));
      }
      if (s.phase === 'turnOver') {
        return h('div', { class: 'screen' }, h('h1', { class: 'title-xl', style: { textAlign: 'center' } }, t('charades.timeUp')),
          h('p', { class: 'title-m', style: { textAlign: 'center' } }, t('charades.result', s.currentPlayer.name, s.correctThisTurn)),
          s.deckExhausted ? h('p', { class: 'muted small' }, t('charades.deckExhausted')) : null,
          card(s.entries.length ? s.entries.map((e) => h('div', { class: 'list-row' }, e.outcome === 'correct' ? '✅' : '↩️', ' ', e.prompt.text)) : h('p', { class: 'muted' }, t('charades.none'))),
          ranking(t('common.ranking'), s.scores.ranking(players).map((r) => ({ name: r.player.name, value: r.points }))),
          btn(`→ ${t('charades.next', nextName())}`, () => { s.nextPlayer(); ctx.rerender(); }, { color }), btn(t('common.finish'), ctx.exit, { variant: 'outline' }));
      }
      return h('div', { class: 'screen center' }, h('h1', { class: 'title-xl' }, t('charades.turn', s.currentPlayer.name)),
        h('p', { class: 'muted' }, t('charades.instructions')),
        h('div', { class: 'row', style: { width: '100%' } },
          h('div', { class: 'act', style: { background: 'var(--tangerine)' } }, h('span', {}, '←'), t('charades.skip')),
          h('div', { class: 'act', style: { background: 'var(--mint)' } }, h('span', {}, '✓'), t('charades.correct'))),
        h('div', { class: 'grow' }), btn(`▶ ${t('charades.start')}`, startCountdown, { color }));
    },
  };
}

// ================================================================ Tabu-Blitz
function tabooGame(ctx) {
  const { players, options: o, random } = ctx;
  const tm = timers(); const teamColors = ['var(--accent)', 'var(--strong)', '#8C8794'];
  const s = new L.TabooSession({ players, teamCount: o.tabooTeams, cards: ctx.pool, secondsPerTurn: o.tabooSeconds, targetScore: o.tabooTarget, random });
  const teamName = (i) => t('taboo.team', i + 1);
  const scoreBar = () => h('div', { class: 'score-bar' }, s.teams.map((_, i) => h('div', { style: { background: teamColors[i], opacity: i === s.teamIndex ? 1 : 0.5 } }, h('span', { class: 'tiny bold' }, teamName(i)), h('b', {}, s.scores[i]))));
  function start() {
    s.startTurn(); haptic(); ctx.rerender();
    const stop = tm.every(100, () => {
      if (s.phase.name !== 'playing') { stop(); return; }
      if (!active()) return;
      if (s.tick(0.1)) { haptic([100, 50, 100]); stop(); ctx.rerender(); return; }
      const el = $('#taboo-time'); if (el) { el.textContent = Math.ceil(s.remaining); el.style.color = s.remaining <= 10 ? 'var(--blush)' : ''; }
    });
  }
  const mark = (o2) => { haptic(o2 === 'correct' ? [20, 30, 20] : o2 === 'foul' ? 120 : 15); s.mark(o2); ctx.rerender(); };
  return {
    dispose: tm.clear,
    view() {
      const c = teamColors[s.teamIndex];
      if (s.phase.name === 'playing') {
        const k = s.current;
        return h('div', { class: 'screen' },
          h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } }, h('span', { id: 'taboo-time', class: 'title-l' }, Math.ceil(s.remaining)), h('span', { class: 'bold' }, t('taboo.turnPoints', s.turnPoints))),
          k ? h('div', { class: 'taboo-card', style: { background: c } }, h('div', { class: 'title-xl' }, k.term), h('hr'), h('div', { class: 'tiny bold', style: { opacity: 0.8 } }, t('taboo.forbidden')), k.forbidden.map((w) => h('div', { class: 'title-m' }, w)))
            : h('p', { class: 'title-m' }, t('taboo.deckEmpty')),
          h('div', { class: 'grow' }),
          h('div', { class: 'row' },
            h('button', { class: 'act', style: { background: 'var(--strong)' }, disabled: !k, onclick: () => mark('foul') }, h('span', {}, '✋'), t('taboo.foul')),
            h('button', { class: 'act', style: { background: '#8C8794' }, disabled: !k, onclick: () => mark('skipped') }, h('span', {}, '⏭'), t('taboo.skip')),
            h('button', { class: 'act', style: { background: 'var(--mint)' }, disabled: !k, onclick: () => mark('correct') }, h('span', {}, '✓'), t('taboo.correct'))));
      }
      if (s.phase.name === 'turnOver') {
        return h('div', { class: 'screen' }, h('h1', { class: 'title-xl', style: { textAlign: 'center' } }, t('charades.timeUp')),
          h('p', { class: 'title-m', style: { textAlign: 'center' } }, t('taboo.turnResult', teamName(s.teamIndex), s.turnPoints)),
          card(s.entries.length ? s.entries.map((e) => h('div', { class: 'list-row' }, e.outcome === 'correct' ? '✅' : e.outcome === 'foul' ? '✋' : '⏭', ' ', e.card.term)) : h('p', { class: 'muted' }, t('charades.none'))),
          scoreBar(), btn(`→ ${t('taboo.nextTeam')}`, () => { s.nextTurn(); ctx.rerender(); }, { color: c }), btn(t('common.finish'), ctx.exit, { variant: 'outline' }));
      }
      if (s.phase.name === 'gameOver') {
        const w = s.phase.winnerTeam;
        return h('div', { class: 'screen center' }, h('div', { class: 'emoji-xl' }, '🏆'), h('h1', { class: 'title-xl' }, t('taboo.winner', teamName(w))), scoreBar(),
          s.teams.map((team, i) => h('div', { class: 'card', style: { width: '100%', textAlign: 'left' } }, h('div', { class: 'headline', style: { color: teamColors[i] } }, teamName(i)), h('p', {}, team.map((x) => x.name).join(', ')))),
          btn(t('common.finish'), ctx.exit, { color: COLORS.words }));
      }
      const explainer = s.currentExplainer;
      return h('div', { class: 'screen center' }, scoreBar(), h('div', { class: 'title-m', style: { color: c } }, teamName(s.teamIndex)),
        h('h1', { class: 'title-xl' }, t('taboo.explainer', explainer.name)),
        h('p', { class: 'muted' }, t('taboo.ready.text', explainer.name, s.currentTeam.filter((x) => x !== explainer).map((x) => x.name).join(', '))),
        h('p', { class: 'bold', style: { color: COLORS.words } }, t('taboo.target', s.targetScore)),
        h('div', { class: 'grow' }), btn(`▶ ${t('taboo.start')}`, start, { color: c, disabled: !s.hasContent }));
    },
  };
}

// ================================================================ Wer würde eher …?
function mostLikelyGame(ctx) {
  const { players, random } = ctx;
  const color = COLORS.voting; const tm = timers();
  const s = new L.MostLikelySession({ players, prompts: ctx.pool, random });
  let countdown = null; let showResults = false;
  function cd() {
    if (countdown !== null) return;
    countdown = 3; haptic(); ctx.rerender();
    const stop = tm.every(1000, () => { countdown--; haptic(countdown ? 15 : [30, 30, 30]); if (countdown <= 0) stop(); ctx.rerender(); });
  }
  return {
    dispose: tm.clear,
    view() {
      if (showResults) return h('div', { class: 'screen' }, h('p', { class: 'muted bold' }, t('common.cardsPlayed', s.deck.cardsPlayed)),
        ranking(t('mostLikely.results'), s.tally.ranking(players).map((r) => ({ name: r.player.name, value: r.points }))), btn(t('common.back'), () => { showResults = false; ctx.rerender(); }, { color }));
      return h('div', { class: 'screen' },
        promptCard(t('mostLikely.kicker'), s.current?.text ?? t('setup.noContent'), color),
        countdown !== null ? h('div', { class: 'huge', style: { textAlign: 'center', color } }, countdown > 0 ? countdown : t('mostLikely.point'))
          : btn(`👉 ${t('mostLikely.countdown')}`, cd, { variant: 'outline' }),
        h('div', { class: 'headline' }, t(s.recorded ? 'mostLikely.recorded' : 'mostLikely.whoWon')),
        h('div', { class: 'grid', style: { gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))' } },
          players.map((p) => btn(p.name, () => { haptic(); s.record(p.id); ctx.rerender(); }, { color, disabled: s.recorded }))),
        btn(`→ ${t('common.nextCard')}`, () => { countdown = null; s.next(); ctx.rerender(); }, { color: 'var(--text)', disabled: !s.current }),
        h('div', { class: 'row' }, btn(t('common.results'), () => { showResults = true; ctx.rerender(); }, { variant: 'outline' }), btn(t('common.finish'), ctx.exit, { variant: 'outline' })));
    },
  };
}

// ================================================================ Würdest du eher …?
function wouldRatherGame(ctx) {
  const { players, random } = ctx;
  const color = COLORS.voting;
  const s = new L.WouldRatherSession({ players, prompts: ctx.pool, random });
  function option(text, letter, which, c) {
    const votes = which === 'a' ? s.tally.a : s.tally.b; const other = which === 'a' ? s.tally.b : s.tally.a;
    const pct = which === 'a' ? s.tally.percentA : s.tally.percentB;
    const set = (v) => { which === 'a' ? s.tally.setA(v) : s.tally.setB(v); ctx.rerender(); };
    return card(h('div', { style: { display: 'flex', gap: '12px', alignItems: 'flex-start' } },
      h('span', { class: 'game-icon', style: { background: c, width: '38px', height: '38px', fontSize: '18px', color: '#fff', fontWeight: 900, borderRadius: '50%' } }, letter),
      h('span', { class: 'title-m' }, text)),
      s.revealed
        ? [h('div', { class: 'bar', style: { '--c': c, marginTop: '12px' } }, h('div', { style: { width: `${pct}%` } })), h('div', { class: 'headline' }, t('wouldRather.percent', pct, votes))]
        : h('div', { class: 'field' }, h('span', { class: 'bold' }, t('wouldRather.hands', votes)),
          h('div', { class: 'stepper' }, h('button', { 'aria-label': `${letter} weniger`, disabled: votes <= 0, onclick: () => set(votes - 1) }, '−'),
            h('button', { 'aria-label': `${letter} mehr`, disabled: votes + other >= players.length, onclick: () => set(votes + 1) }, '+'))));
  }
  return {
    view() {
      const p = s.current;
      return h('div', { class: 'screen' }, h('h1', { class: 'title-l', style: { textAlign: 'center' } }, t('wouldRather.kicker')),
        p ? [option(p.optionA, 'A', 'a', 'var(--sky)'), h('p', { class: 'bold muted', style: { textAlign: 'center' } }, t('wouldRather.or')), option(p.optionB, 'B', 'b', 'var(--blush)')] : h('p', {}, t('setup.noContent')),
        h('p', { class: 'muted small', style: { textAlign: 'center' } }, t('wouldRather.instructions')),
        s.revealed ? btn(`→ ${t('common.nextCard')}`, () => { s.next(); ctx.rerender(); }, { color })
          : btn(`📊 ${t('wouldRather.reveal')}`, () => { haptic([20, 30, 20]); s.reveal(); ctx.rerender(); }, { color, disabled: !s.tally.total || !p }),
        s.unanimous ? h('p', { class: 'muted small bold', style: { textAlign: 'center' } }, t('wouldRather.unanimous', s.unanimous)) : null,
        btn(t('common.finish'), ctx.exit, { variant: 'outline' }));
    },
  };
}

// ================================================================ Wahrheit oder Pflicht
function truthOrDareGame(ctx) {
  const { players, random } = ctx;
  const s = new L.TruthOrDareSession({ players, prompts: ctx.pool, random });
  return {
    view() {
      const c = s.current;
      if (c) return h('div', { class: 'screen' }, h('h1', { class: 'title-xl', style: { textAlign: 'center' } }, t('tod.turn', s.currentPlayer.name)),
        h('div', { class: 'grow' }), promptCard(t(c.kind === 'truth' ? 'tod.truth' : 'tod.dare'), c.text, c.kind === 'truth' ? 'var(--sky)' : 'var(--blush)'), h('div', { class: 'grow' }),
        btn(`✓ ${t('tod.done')}`, () => { haptic([20, 30, 20]); s.done(); ctx.rerender(); }, { color: COLORS.questions }),
        btn(t('tod.skip'), () => { s.skip(); ctx.rerender(); }, { variant: 'outline' }));
      const choice = (kind, emoji, color) => h('button', { class: 'choice', style: { background: color }, disabled: !s.hasContent(kind), onclick: () => { haptic(); s.choose(kind); ctx.rerender(); } },
        h('span', { 'aria-hidden': 'true' }, emoji), t(kind === 'truth' ? 'tod.truth' : 'tod.dare'));
      return h('div', { class: 'screen' }, h('h1', { class: 'title-xl', style: { textAlign: 'center' } }, t('tod.turn', s.currentPlayer.name)),
        h('p', { class: 'muted bold', style: { textAlign: 'center' } }, t('tod.choose')),
        h('div', { class: 'row' }, choice('truth', '❓', 'var(--sky)'), choice('dare', '⚡', 'var(--blush)')),
        h('div', { class: 'grow' }), btn(t('common.finish'), ctx.exit, { variant: 'outline' }));
    },
  };
}

// ================================================================ 100 Fragen & 10/10, aber …
function turnCardGame(ctx) {
  const { players, game: id } = ctx; const { random } = ctx;
  const ten = id === 'tenOutOfTen'; const color = COLORS.questions; const tm = timers();
  const s = new L.TurnCardSession({ players, prompts: ctx.pool, random });
  let countdown = null;
  function cd() {
    if (countdown !== null) return;
    countdown = 3; haptic(); ctx.rerender();
    const stop = tm.every(1000, () => { countdown--; haptic(countdown ? 15 : [30, 30, 30]); if (countdown <= 0) stop(); ctx.rerender(); });
  }
  return {
    dispose: tm.clear,
    view() {
      const c = s.current;
      return h('div', { class: 'screen' }, h('h1', { class: 'title-l', style: { textAlign: 'center' } }, t(ten ? 'ten.turn' : 'hundred.turn', s.currentPlayer.name)),
        c ? promptCard(ten ? t('ten.kicker') : (c.category ?? t('game.hundredQuestions.title')), c.text, color) : h('p', { class: 'issue' }, t('setup.noContent')),
        ten ? [h('p', { class: 'muted small', style: { textAlign: 'center' } }, t('ten.instructions')),
          countdown !== null ? h('div', { class: 'huge', style: { textAlign: 'center', color } }, countdown > 0 ? countdown : t('ten.show')) : btn(`🖐 ${t('ten.countdown')}`, cd, { variant: 'outline' })] : null,
        btn(`→ ${t(ten ? 'common.nextCard' : 'hundred.next')}`, () => { haptic(); countdown = null; s.next(); ctx.rerender(); }, { color, disabled: !c }),
        btn(t('tod.skip'), () => { countdown = null; s.skip(); ctx.rerender(); }, { variant: 'outline', disabled: !c }),
        h('p', { class: 'muted small bold', style: { textAlign: 'center' } }, t('common.cardsPlayed', s.deck.cardsPlayed)),
        btn(t('common.finish'), ctx.exit, { variant: 'outline' }));
    },
  };
}

// ================================================================ Fakt oder Fake
function factGame(ctx) {
  const { random } = ctx;
  const color = COLORS.guessing;
  const s = new L.FactSession({ prompts: ctx.pool, random });
  return {
    view() {
      const f = s.current;
      if (!f) return h('div', { class: 'screen' }, h('p', { class: 'issue' }, t('setup.noContent')), btn(t('common.finish'), ctx.exit, { variant: 'outline' }));
      const guess = (v) => { haptic(f.isTrue === v ? [20, 30, 20] : 120); s.guess(v); ctx.rerender(); };
      const pick = (v, emoji, c) => h('button', { class: 'choice', style: { background: c, minHeight: '130px' }, onclick: () => guess(v) }, h('span', { 'aria-hidden': 'true' }, emoji), t(v ? 'fact.true' : 'fact.false'));
      return h('div', { class: 'screen' }, h('p', { class: 'muted bold', style: { textAlign: 'center' } }, t('fact.score', s.correct, s.rounds)),
        promptCard(t('fact.kicker'), f.statement, color),
        s.phase.name === 'guessing'
          ? [h('p', { class: 'muted small', style: { textAlign: 'center' } }, t('fact.instructions')), h('div', { class: 'row' }, pick(true, '✔️', 'var(--accent)'), pick(false, '❌', 'var(--strong)'))]
          : [h('div', { class: 'card', style: { border: `3px solid ${s.phase.correct ? 'var(--accent)' : 'var(--text2)'}` } },
            h('div', { class: 'title-m' }, t(s.phase.correct ? 'fact.right' : 'fact.wrong')),
            h('div', { class: 'headline', style: { color: 'var(--accent)' } }, t(f.isTrue ? 'fact.answer.true' : 'fact.answer.false')),
            h('p', { style: { marginTop: '6px' } }, f.explanation)),
          btn(`→ ${t('common.nextCard')}`, () => { s.next(); ctx.rerender(); }, { color })],
        h('div', { class: 'grow' }), btn(t('common.finish'), ctx.exit, { variant: 'outline' }));
    },
  };
}

// ================================================================ Chooser
function chooserGame(ctx) {
  const { players, random } = ctx;
  const color = COLORS.tools; const tm = timers();
  let mode = 'fingers'; let picked = null; let spinning = false; let teamCount = 2; let teams = [];
  const chooser = new L.FingerChooser(2.5);
  const touches = new Map(); // pointerId -> {x, y, id}
  let nextId = 0; let area = null; let lastStep = 0;

  function drawFingers() {
    if (!area) return;
    area.querySelectorAll('.finger').forEach((el) => el.remove());
    const hint = area.querySelector('.hint');
    const winner = chooser.phase.name === 'chosen' ? chooser.phase.touchId : null;
    if (hint) hint.style.display = touches.size ? 'none' : 'flex';
    if (hint) hint.querySelector('span').textContent = t(winner !== null ? 'chooser.again' : 'chooser.instructions');
    for (const tch of touches.values()) {
      const el = h('div', { class: `finger ${winner === null ? '' : winner === tch.id ? 'win' : 'lose'}`, style: { left: `${tch.x}px`, top: `${tch.y}px`, background: PALETTE[tch.id % PALETTE.length] } });
      if (chooser.phase.name === 'countingDown') el.style.boxShadow = `0 0 0 ${4 + Math.round(chooser.progress * 14)}px rgba(255,255,255,.85)`;
      area.append(el);
    }
  }
  function sync() { chooser.update([...touches.values()].map((x) => x.id)); drawFingers(); }
  function attach(el) {
    area = el;
    const pos = (e) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture?.(e.pointerId); touches.set(e.pointerId, { ...pos(e), id: nextId++ }); haptic(10); sync(); });
    el.addEventListener('pointermove', (e) => { const tch = touches.get(e.pointerId); if (tch) { Object.assign(tch, pos(e)); drawFingers(); } });
    const up = (e) => { if (touches.delete(e.pointerId)) sync(); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  tm.every(50, () => {
    if (mode !== 'fingers' || !active()) return;
    if (chooser.phase.name === 'countingDown') {
      const step = Math.floor(chooser.progress * 5); if (step !== lastStep) { lastStep = step; haptic(10); }
      if (chooser.tick(0.05, random) !== null) haptic([40, 40, 120]);
      drawFingers();
    } else lastStep = 0;
  });

  function spin() {
    if (spinning || !players.length) return;
    const winner = random.element(players); spinning = true; let n = 0;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { picked = winner; spinning = false; ctx.rerender(); return; }
    const stop = tm.every(90, () => {
      n++; picked = random.element(players); haptic(8);
      const el = $('#picked'); if (el) el.textContent = picked.name;
      if (n >= 14) { stop(); picked = winner; spinning = false; haptic([30, 30, 60]); ctx.rerender(); }
    });
  }

  return {
    dispose: tm.clear,
    view() {
      const tabs = h('div', { class: 'segmented', style: { margin: '0 16px' } }, [['fingers', t('chooser.mode.fingers')], ['names', t('chooser.mode.names')], ['teams', t('chooser.mode.teams')]].map(([m, l]) =>
        h('button', { 'aria-pressed': String(mode === m), onclick: () => { mode = m; touches.clear(); chooser.reset(); ctx.rerender(); } }, l)));
      if (mode === 'fingers') {
        const el = h('div', { class: 'touch-area', role: 'application', 'aria-label': t('chooser.instructions') },
          h('div', { class: 'hint' }, h('div', { style: { fontSize: '54px' } }, '👆'), h('span', {}, t('chooser.instructions'))));
        attach(el);
        queueMicrotask(drawFingers);
        return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px', flex: 1, padding: '12px 0 calc(var(--safe-bottom) + 12px)' } }, tabs, h('div', { style: { flex: 1, display: 'flex', padding: '0 12px' } }, el));
      }
      if (mode === 'names') {
        return h('div', { class: 'screen', style: { paddingTop: '12px' } }, tabs, h('div', { class: 'grow' }),
          h('div', { id: 'picked', class: 'huge', style: { textAlign: 'center', color: spinning ? 'var(--text2)' : 'var(--blush)' }, 'aria-live': 'polite' }, picked?.name ?? t('chooser.names.placeholder')),
          h('div', { class: 'grow' }), btn(`🎲 ${t('chooser.names.spin')}`, spin, { disabled: spinning }));
      }
      const maxTeams = Math.max(2, Math.min(6, players.length));
      return h('div', { class: 'screen', style: { paddingTop: '12px' } }, tabs,
        h('div', { class: 'field' }, h('span', { class: 'bold' }, t('chooser.teams.count', teamCount)),
          h('div', { class: 'stepper' }, h('button', { disabled: teamCount <= 2, onclick: () => { teamCount--; ctx.rerender(); } }, '−'), h('button', { disabled: teamCount >= maxTeams, onclick: () => { teamCount++; ctx.rerender(); } }, '+'))),
        btn(`🔀 ${t('chooser.teams.make')}`, () => { haptic([20, 30, 20]); teams = L.makeTeams(players, teamCount, random); ctx.rerender(); }, { color, disabled: players.length < 2 }),
        teams.map((team, i) => card(h('div', { class: 'headline', style: { color: PALETTE[i % PALETTE.length] } }, t('chooser.teams.team', i + 1)), h('p', { class: 'bold' }, team.map((x) => x.name).join(', ')))));
    },
  };
}

const FACTORIES = {
  imposter: secretRoleGame, spy: secretRoleGame, liar: secretRoleGame, werewolf: werewolfGame, bomb: bombGame,
  charades: charadesGame, taboo: tabooGame, mostLikely: mostLikelyGame, wouldRather: wouldRatherGame,
  truthOrDare: truthOrDareGame, hundredQuestions: turnCardGame, tenOutOfTen: turnCardGame, factOrFake: factGame, chooser: chooserGame,
};
