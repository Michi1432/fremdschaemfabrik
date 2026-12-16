// Kleine DOM-Helfer und gemeinsame Bausteine (ohne Framework).
import { STRINGS } from './strings.js';

/** Text holen und Platzhalter (%@, %ld, %%) der Reihe nach ersetzen. */
export function t(key, ...args) {
  const raw = STRINGS[key] ?? key;
  let i = 0;
  return raw.replace(/%(%|@|ld|d)/g, (m, p) => (p === '%' ? '%' : String(args[i++] ?? '')));
}

/** Element erzeugen: h('div', {class: 'x', onclick: fn}, kind1, kind2 …) */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') listen(el, k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

/** Ereignis-Handler über eine feste Weiche, damit patch() sie beim Aktualisieren austauschen kann. */
function listen(el, type, fn) {
  if (!el.__on) el.__on = {};
  if (!el.__on[type]) el.addEventListener(type, (e) => el.__on[type]?.(e));
  el.__on[type] = fn;
}

/**
 * Bildschirm aktualisieren, ohne alles neu aufzubauen: Vorhandene Elemente bleiben erhalten und werden nur
 * angepasst. Verhindert Flackern (v. a. auf dem iPhone bei Timern und beim Spielstart) und behält Scroll/Fokus.
 */
export function patch(parent, next) {
  const old = [...parent.childNodes];
  next.forEach((n, i) => {
    const o = old[i];
    if (!o) parent.append(n);
    else if (!same(o, n)) parent.replaceChild(n, o);
    else update(o, n);
  });
  for (let i = next.length; i < old.length; i++) old[i].remove();
}
function same(a, b) {
  return a.nodeType === b.nodeType && a.nodeName === b.nodeName && (a.nodeType !== 1 || (a.getAttribute('data-key') === b.getAttribute('data-key')));
}
function update(o, n) {
  if (o.nodeType === 3) { if (o.data !== n.data) o.data = n.data; return; }
  if (o.nodeType !== 1) return;
  for (const a of [...o.attributes]) if (!n.hasAttribute(a.name)) o.removeAttribute(a.name);
  for (const a of [...n.attributes]) if (o.getAttribute(a.name) !== a.value) o.setAttribute(a.name, a.value);
  if ('disabled' in o) o.disabled = n.disabled;
  if (o.tagName === 'INPUT' && o.value !== n.value && document.activeElement !== o) o.value = n.value;
  if (n.__on) for (const [type, fn] of Object.entries(n.__on)) listen(o, type, fn);
  if (o.__on) for (const type of Object.keys(o.__on)) if (!n.__on?.[type]) o.__on[type] = null;
  patch(o, [...n.childNodes]);
}

// Schlichtes Farbschema: alle Spiele nutzen dieselbe Akzentfarbe.
export const COLORS = { bluff: 'var(--accent)', guessing: 'var(--accent)', words: 'var(--accent)', voting: 'var(--accent)', questions: 'var(--accent)', tools: 'var(--accent)' };
export const PALETTE = ['var(--accent)', 'var(--strong)', '#8C8794', '#B9B4BF'];
export const EMOJI = {
  imposter: '🎭', spy: '🕵️', charades: '🤔', bomb: '💣', mostLikely: '👉', wouldRather: '⚖️', truthOrDare: '🎲',
  chooser: '👆', werewolf: '🐺', taboo: '🤐', liar: '🤥', hundredQuestions: '❓', factOrFake: '🧐', tenOutOfTen: '🔟', sketch: '✏️',
};

export function btn(label, onclick, { variant = '', color, fg, disabled, aria } = {}) {
  const style = {}; if (color) style.background = color; if (fg) style.color = fg;
  return h('button', { class: `btn ${variant}`, onclick, disabled, 'aria-label': aria, style }, label);
}

export function card(...children) { return h('div', { class: 'card' }, ...children); }

export function promptCard(kicker, text, color) {
  return h('div', { class: 'prompt-card', style: { background: color } }, h('div', { class: 'kicker' }, kicker), h('div', { class: 'text' }, text));
}

export function stepper(label, value, min, max, onchange) {
  return h('div', { class: 'field' }, h('span', { class: 'bold' }, label),
    h('div', { class: 'stepper' },
      h('button', { 'aria-label': `${label} verringern`, disabled: value <= min, onclick: () => onchange(value - 1) }, '−'),
      h('button', { 'aria-label': `${label} erhöhen`, disabled: value >= max, onclick: () => onchange(value + 1) }, '+')));
}

export function toggle(label, on, onchange, color) {
  return h('div', { class: 'field' }, h('span', { class: 'bold' }, label),
    h('button', { class: 'switch', role: 'switch', 'aria-checked': String(on), 'aria-label': label, style: color ? { '--sw': color } : undefined, onclick: () => onchange(!on) }));
}

export function segmented(options, value, onchange) {
  return h('div', { class: 'segmented', role: 'group' }, options.map(([v, label]) =>
    h('button', { 'aria-pressed': String(v === value), onclick: () => onchange(v) }, label)));
}

export function chip(label, selected, onclick, color) {
  return h('button', { class: 'chip', 'aria-pressed': String(selected), style: color ? { '--chip': color } : undefined, onclick }, label);
}

export function ranking(title, rows) {
  return card(h('div', { class: 'headline' }, title),
    rows.map((r, i) => h('div', { class: 'list-row' }, h('span', { class: 'n' }, `${i + 1}.`), h('span', { class: 'bold' }, r.name), h('span', { class: 'v' }, r.value))));
}

export function ring(progress, color, label) {
  const r = 66; const c = 2 * Math.PI * r;
  // SVG über innerHTML eines Containers, damit der Browser es im SVG-Namensraum anlegt.
  const el = h('div', { class: 'ring', role: 'timer', 'aria-label': label, html:
    `<svg viewBox="0 0 150 150" width="150" height="150" aria-hidden="true">` +
    `<circle cx="75" cy="75" r="${r}" fill="none" stroke="${color}" stroke-opacity=".2" stroke-width="10"/>` +
    `<circle cx="75" cy="75" r="${r}" fill="none" stroke="${color}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - Math.max(0, Math.min(1, progress)))}"/></svg>` });
  el.append(h('span', { class: 'ring-label' }, label));
  return el;
}

export const fmtTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Neutraler Übergabebildschirm + privater Bereich für geheime Infos. */
export function secretHandoff({ name, step, total, revealed, isLast, canHide = true, onReveal, onHide, secret }) {
  if (!revealed) {
    return h('div', { class: 'screen center' },
      h('div', { class: 'muted bold small' }, t('secret.step', step, total)),
      h('div', { class: 'emoji-xl', 'aria-hidden': 'true' }, '📱'),
      h('h1', { class: 'title-xl' }, t('secret.passTo', name)),
      h('p', { class: 'muted' }, t('secret.onlyYou')),
      h('div', { class: 'grow' }),
      btn(`👁 ${t('secret.reveal', name)}`, onReveal));
  }
  return h('div', { class: 'screen', style: { paddingTop: '8px' } },
    h('div', { class: 'secret-wrap' },
      h('div', { class: 'secret-label' }, '🔒 ', t('secret.privateFor', name)),
      h('div', { class: 'grow center', style: { display: 'flex', flexDirection: 'column', gap: '14px' } }, secret),
      btn(t(isLast ? 'secret.hideAndStart' : 'secret.hideAndPass'), onHide, { variant: 'secret', disabled: !canHide })));
}

let hapticsOn = true;
export function setHaptics(on) { hapticsOn = on; }
export function haptic(pattern = 15) {
  try { if (hapticsOn) navigator.vibrate?.(pattern); } catch { /* egal */ }
}
