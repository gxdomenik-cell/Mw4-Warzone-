import { Viewer } from './viewer.js';

// Basis-URL der Daten. Die Einzeldatei-Version setzt window.MW4_DATA_BASE auf das GitHub-Repo.
const DATA = window.MW4_DATA_BASE || 'data/';

const SLOT_DE = {
  'Optic': 'Optik',
  'Muzzle': 'Mündung',
  'Barrel': 'Lauf',
  'Underbarrel': 'Unterlauf',
  'Magazine': 'Magazin',
  'Rear Grip': 'Hinterer Griff',
  'Stock': 'Schaft',
  'Laser': 'Laser',
  'Ammunition': 'Munition',
  'Apex': 'Apex',
  'Trigger Action': 'Abzug',
  'Bolt': 'Verschluss',
  'Comb': 'Schaftbacke',
  'Guard': 'Handschutz',
  'Cylinder': 'Trommel',
};
const SLOT_ORDER = Object.keys(SLOT_DE);

const CLASS_DE = {
  AR: 'Sturmgewehr',
  SMG: 'Maschinenpistole',
  SG: 'Schrotflinte',
  LMG: 'Leichtes MG',
  DMR: 'Präzisionsgewehr',
  SR: 'Scharfschützengewehr',
  HG: 'Pistole',
  RL: 'Werfer',
  ME: 'Nahkampf',
};
const CLASS_CHIP = {
  AR: 'AR', SMG: 'MP', SG: 'Schrot', LMG: 'LMG', DMR: 'DMR', SR: 'Sniper', HG: 'Pistole', RL: 'Werfer', ME: 'Nahkampf',
};
const RANGE_DE = {
  LongRange: 'Fernkampf',
  CloseRange: 'Nahkampf',
  Sniper: 'Sniper',
  SniperSupport: 'Sniper-Support',
};
const SOURCE_DE = {
  build: 'Meta-Build',
  community: 'Community',
  codmunity: 'codmunity',
  catalog: 'Katalog',
  event: 'Event',
};
const STATUS_DE = {
  singleRecord: 'Einzelnachweis',
  candidate: 'Kandidat',
};

const OVERVIEWS = [
  'Waffen.jpg', 'Builds.jpg',
  ...['Ammunition-1', 'Ammunition-2', 'Ammunition-3', 'Ammunition-4', 'Apex-1', 'Apex-2',
    'Barrel-1', 'Barrel-2', 'Barrel-3', 'Barrel-4', 'Bolt-1', 'Comb-1', 'Cylinder-1', 'Guard-1',
    'Laser-1', 'Magazine-1', 'Magazine-2', 'Muzzle-1', 'Muzzle-2', 'Muzzle-3', 'Muzzle-4',
    'Optic-1', 'Optic-2', 'Rear-Grip-1', 'Rear-Grip-2', 'Rear-Grip-3', 'Stock-1', 'Stock-2',
    'Stock-3', 'Trigger-Action-1', 'Underbarrel-1'].map((n) => `Uebersichten/${n}.jpg`),
];

// ---------------------------------------------------------------- Helpers

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slotDe = (slot) => SLOT_DE[slot] || slot;
const fmtDate = (iso) => {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
};
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { el.hidden = true; }, 2200);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('In die Zwischenablage kopiert');
  } catch {
    window.prompt('Zum Kopieren markieren:', text);
  }
}

// ---------------------------------------------------------------- Daten

const loadJson = (f) => fetch(DATA + f).then((r) => {
  if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`);
  return r.json();
});

let manifest, wz, unlocks;
try {
  [manifest, wz, unlocks] = await Promise.all([
    loadJson('manifest.json'), loadJson('MW4-Warzone.json'), loadJson('Freischaltungen.json'),
  ]);
} catch (err) {
  document.body.innerHTML = `<div class="fatal"><h1>Daten konnten nicht geladen werden</h1>
    <p>${esc(err.message)}</p>
    <p>${window.MW4_DATA_BASE
      ? `Die Daten werden aus dem Internet geladen (<code>${esc(DATA)}</code>). Bitte Internetverbindung prüfen.`
      : 'Die Seite muss über einen Webserver geöffnet werden (nicht per Doppelklick als Datei), z.&nbsp;B. <code>python3 -m http.server</code> im Projektordner.'}</p></div>`;
  throw err;
}

const weapons = wz.weapons.filter((w) => manifest.models[w.id]);
const weaponById = new Map(weapons.map((w) => [w.id, w]));
const nameToWeapon = new Map(weapons.map((w) => [w.name, w]));

// Meta-Platzierungen: id -> [{ range, rank }]
const metaRanks = new Map();
for (const [range, ids] of Object.entries(wz.meta?.ranges || {})) {
  ids.forEach((id, i) => {
    if (!metaRanks.has(id)) metaRanks.set(id, []);
    metaRanks.get(id).push({ range, rank: i + 1 });
  });
}

function sourceUrl(v) {
  if (!v) return null;
  if (/^https?:\/\//.test(v)) return v;
  return wz.sources?.[v] || null;
}

/** Alle Aufsätze einer Waffe, angereichert mit Katalogdaten. */
function weaponParts(wid) {
  const model = manifest.models[wid];
  return Object.entries(model.parts).map(([id, mp]) => ({ id, ...manifest.parts[id], ...mp }));
}

function weaponSlots(w) {
  const fromParts = new Set(weaponParts(w.id).map((p) => p.slot));
  const slots = [...(w.slots || [])];
  for (const s of SLOT_ORDER) if (fromParts.has(s) && !slots.includes(s)) slots.push(s);
  for (const s of fromParts) if (!slots.includes(s)) slots.push(s);
  return slots;
}

function levelOf(p) {
  return isNum(p.reportedLevel) ? p.reportedLevel : null;
}

function sortParts(a, b) {
  const la = levelOf(a), lb = levelOf(b);
  if (la !== lb) return (la ?? 999) - (lb ?? 999);
  return a.name.localeCompare(b.name, 'de');
}

// ---------------------------------------------------------------- Zustand

const state = {
  weaponId: null,
  equipped: new Map(), // slot -> partId
  openSlot: null,
  tab: 'attachments',
  filter: 'all',
  query: '',
  autoRotate: false,
};

const W = () => weaponById.get(state.weaponId);
const M = () => manifest.models[state.weaponId];

function blockedSlots() {
  const w = W();
  if (!state.equipped.has('Apex')) return new Set();
  return new Set((w.blocks || []).filter((s) => s !== 'Apex'));
}

// ---------------------------------------------------------------- Viewer

const viewer = new Viewer($('#viewport'));
const loadingEl = $('#loading');

async function updateViewer(reframe = false) {
  const model = M();
  const list = [];
  for (const [, pid] of state.equipped) {
    const mp = model.parts[pid];
    const part = manifest.parts[pid];
    if (!mp || !part) continue;
    list.push({
      url: DATA + part.glb,
      socket: mp.socket,
      offset: mp.offset,
      scale: mp.scale,
      keepDefault: mp.keepDefault === true,
      mode: mp.previewOnly ? 'preview' : 'mesh',
    });
  }
  loadingEl.textContent = 'Lade Modell …';
  loadingEl.hidden = false;
  try {
    const shown = await viewer.show(DATA + model.glb, list, { reframe });
    if (shown) loadingEl.hidden = true;
  } catch (err) {
    console.error(err);
    loadingEl.textContent = 'Modell konnte nicht geladen werden.';
    loadingEl.hidden = false;
  }
}

// ---------------------------------------------------------------- Waffenliste

function renderFilters() {
  const classes = [...new Set(weapons.map((w) => w.cl))];
  const chips = [['all', 'Alle'], ['meta', 'Meta'], ...classes.map((c) => [c, CLASS_CHIP[c] || c])];
  $('#classFilter').innerHTML = chips.map(([k, label]) =>
    `<button type="button" class="chip${state.filter === k ? ' is-active' : ''}" data-filter="${esc(k)}" aria-pressed="${state.filter === k}">${esc(label)}</button>`
  ).join('');
}

function renderWeaponList() {
  const q = state.query.trim().toLowerCase();
  const visible = weapons.filter((w) => {
    if (state.filter === 'meta' && !metaRanks.has(w.id)) return false;
    if (!['all', 'meta'].includes(state.filter) && w.cl !== state.filter) return false;
    if (q && !w.name.toLowerCase().includes(q)) return false;
    return true;
  });
  const groups = new Map();
  for (const w of visible) {
    if (!groups.has(w.cl)) groups.set(w.cl, []);
    groups.get(w.cl).push(w);
  }
  let html = '';
  for (const [cl, list] of groups) {
    html += `<div class="w-group"><div class="w-group-title">${esc(CLASS_DE[cl] || cl)}<span>${list.length}</span></div>`;
    for (const w of list) {
      const model = manifest.models[w.id];
      const ranks = metaRanks.get(w.id) || [];
      const meta = ranks.map((r) => `<span class="tag tag-meta" title="Meta laut ${esc(wz.meta?.source ? 'wzstats.gg' : '')}">${esc(RANGE_DE[r.range] || r.range)} #${r.rank}</span>`).join('');
      const n = Object.keys(model.parts).length;
      html += `<button type="button" class="w-item${w.id === state.weaponId ? ' is-active' : ''}" data-weapon="${esc(w.id)}">
        <img src="${esc(DATA + model.preview)}" alt="" loading="lazy" width="720" height="320">
        <span class="w-text">
          <span class="w-name">${esc(w.name)}</span>
          <span class="w-sub">${n ? `${n} Aufsätze` : 'keine Aufsätze'}${meta ? ' ' + meta : ''}</span>
        </span>
      </button>`;
    }
    html += '</div>';
  }
  $('#weaponList').innerHTML = html || '<p class="empty">Keine Waffe gefunden.</p>';
}

// ---------------------------------------------------------------- Kopfzeile Stage

function renderStageHead() {
  const w = W();
  $('#wClass').textContent = CLASS_DE[w.cl] || w.cl;
  $('#wName').textContent = w.name;
  const ranks = metaRanks.get(w.id) || [];
  const bits = [];
  bits.push(`<span>Freischaltung: <b>${esc(unlockText(w.unlock))}</b></span>`);
  if (isNum(w.max)) bits.push(`<span>Max. Stufe <b>${w.max}</b></span>`);
  for (const r of ranks) bits.push(`<span class="tag tag-meta">Meta ${esc(RANGE_DE[r.range] || r.range)} #${r.rank}</span>`);
  $('#wMeta').innerHTML = bits.join('');
}

function unlockText(u) {
  if (isNum(u)) return `Spielerstufe ${u}`;
  return String(u ?? '–');
}

// ---------------------------------------------------------------- Aufsätze

function renderAttachments() {
  const w = W();
  const parts = weaponParts(w.id);
  const el = $('#tab-attachments');
  if (!parts.length) {
    el.innerHTML = `<p class="empty">Für ${esc(w.name)} sind keine Aufsätze erfasst.</p>`;
    return;
  }
  const blocked = blockedSlots();
  const bySlot = new Map();
  for (const p of parts) {
    if (!bySlot.has(p.slot)) bySlot.set(p.slot, []);
    bySlot.get(p.slot).push(p);
  }
  const count = state.equipped.size;
  let html = `<div class="att-summary"><span><b>${count}</b> ${count === 1 ? 'Aufsatz' : 'Aufsätze'} ausgewählt</span>
    ${w.blocks?.length && bySlot.has('Apex') ? `<span class="muted">Apex sperrt: ${w.blocks.map(slotDe).map(esc).join(', ')}</span>` : ''}</div>`;

  for (const slot of weaponSlots(w)) {
    const list = (bySlot.get(slot) || []).sort(sortParts);
    const pid = state.equipped.get(slot);
    const sel = pid ? list.find((p) => p.id === pid) : null;
    const isBlocked = blocked.has(slot);
    const isOpen = state.openSlot === slot && !isBlocked && list.length > 0;
    const disabled = isBlocked || !list.length;
    let value;
    if (isBlocked) value = '<span class="muted">durch Apex gesperrt</span>';
    else if (sel) value = `${esc(sel.name)}${sel.type ? ` <small>${esc(sel.type)}</small>` : ''}`;
    else if (!list.length) value = '<span class="muted">keine Daten</span>';
    else value = `<span class="muted">Standard · ${list.length} ${list.length === 1 ? 'Option' : 'Optionen'}</span>`;

    html += `<div class="slot${isOpen ? ' is-open' : ''}${sel ? ' has-part' : ''}${disabled ? ' is-disabled' : ''}">
      <button type="button" class="slot-head" data-slot="${esc(slot)}" aria-expanded="${isOpen}" ${disabled ? 'disabled' : ''}>
        <span class="slot-label">${esc(slotDe(slot))}</span>
        <span class="slot-value">${value}</span>
        <span class="slot-level">${sel && levelOf(sel) !== null ? `Stufe ${levelOf(sel)}` : ''}</span>
        <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>`;
    if (isOpen) {
      html += `<div class="slot-body">${sel ? routesHtml(sel) : ''}<div class="opt-grid">
        <button type="button" class="opt opt-none${!sel ? ' is-selected' : ''}" data-pick="" data-slot="${esc(slot)}">
          <span class="opt-thumb none">–</span><span class="opt-name">Standard</span><span class="opt-meta">kein Aufsatz</span>
        </button>
        ${list.map((p) => optionHtml(p, p.id === pid)).join('')}
      </div></div>`;
    }
    html += '</div>';
  }
  el.innerHTML = html;
}

function optionHtml(p, selected) {
  const lvl = levelOf(p);
  const badges = [];
  if (p.sources?.includes('build')) badges.push('<span class="badge b-meta">Meta</span>');
  if (p.needsCheck) badges.push('<span class="badge b-warn" title="Nur eine Community-Quelle, nicht bestätigt">ungeprüft</span>');
  if (isNum(p.levelConflict)) badges.push(`<span class="badge b-warn" title="Abweichende Stufenangabe">auch Stufe ${p.levelConflict}</span>`);
  if (p.unlockHint) badges.push(`<span class="badge b-info">${esc(p.unlockHint)}</span>`);
  if (p.previewOnly) badges.push('<span class="badge" title="Wird nicht am Modell dargestellt">nur Vorschau</span>');
  const meta = [lvl !== null ? `Stufe ${lvl}` : 'Stufe unbekannt', p.type].filter(Boolean).join(' · ');
  return `<button type="button" class="opt${selected ? ' is-selected' : ''}" data-pick="${esc(p.id)}" data-slot="${esc(p.slot)}" title="${esc(p.name)}">
    <span class="opt-thumb"><img src="${esc(DATA + p.preview)}" alt="" loading="lazy" width="256" height="156"></span>
    <span class="opt-name">${esc(p.name)}${p.nameConflict && p.alternateName ? ` <small>(auch „${esc(p.alternateName)}“)</small>` : ''}</span>
    <span class="opt-meta">${esc(meta)}</span>
    ${badges.length ? `<span class="opt-badges">${badges.join('')}</span>` : ''}
  </button>`;
}

function routesHtml(p) {
  const u = unlocks[p.id];
  if (!u) return '';
  const others = u.routes.filter((r) => r.weaponId !== state.weaponId);
  const srcs = (p.sources || []).map((s) => SOURCE_DE[s] || s).join(', ');
  const otherHtml = others.length
    ? others.map((r) => {
      const ow = weaponById.get(r.weaponId);
      const lvl = isNum(r.reportedLevel) ? r.reportedLevel : '?';
      return `<button type="button" class="route" data-weapon="${esc(r.weaponId)}" title="${esc(ow?.name || r.weaponId)} öffnen">${esc(ow?.name || r.weaponId)} <b>${lvl}</b></button>`;
    }).join('')
    : '<span class="muted">nur über diese Waffe</span>';
  return `<div class="routes">
    <div><span class="muted">Quellen:</span> ${esc(srcs || '–')} · <span class="muted">Status:</span> ${esc(STATUS_DE[u.status] || u.status)}</div>
    <div class="routes-list"><span class="muted">Auch freischaltbar über:</span> ${otherHtml}</div>
  </div>`;
}

function equip(slot, pid) {
  if (blockedSlots().has(slot)) return;
  if (!pid) {
    state.equipped.delete(slot);
  } else {
    state.equipped.set(slot, pid);
    if (slot === 'Apex') {
      const removed = [];
      for (const s of W().blocks || []) {
        if (s !== 'Apex' && state.equipped.has(s)) { state.equipped.delete(s); removed.push(slotDe(s)); }
      }
      if (removed.length) toast(`Apex sperrt ${removed.join(', ')} – entfernt`);
    }
  }
  refresh();
}

// ---------------------------------------------------------------- Leiste unter der 3D-Ansicht

function renderEquippedBar() {
  const items = [...state.equipped].map(([slot, pid]) => ({ slot, p: manifest.parts[pid] }))
    .sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot));
  const hasParts = Object.keys(M().parts).length > 0;
  $('#clearBtn').disabled = !items.length;
  $('#equippedBar').innerHTML = items.length
    ? items.map(({ slot, p }) => `<span class="eq">
        <img src="${esc(DATA + p.preview)}" alt="" width="256" height="156">
        <span><small>${esc(slotDe(slot))}</small>${esc(p.name)}</span>
        <button type="button" class="eq-x" data-remove="${esc(slot)}" title="${esc(p.name)} entfernen" aria-label="${esc(p.name)} entfernen">×</button>
      </span>`).join('')
    : `<span class="muted">${hasParts
      ? 'Standard-Ausstattung – wähle rechts Aufsätze oder lade einen Build.'
      : 'Für diese Waffe sind keine Aufsätze erfasst.'}</span>`;

  const ammoId = state.equipped.get('Ammunition');
  const ammoChip = $('#ammoChip');
  const mp = ammoId ? M().parts[ammoId] : null;
  if (ammoId && mp?.previewOnly) {
    const p = manifest.parts[ammoId];
    ammoChip.innerHTML = `<img src="${esc(DATA + p.preview)}" alt="" width="256" height="156"><span><small>Munition</small>${esc(p.name)}</span>`;
    ammoChip.hidden = false;
  } else {
    ammoChip.hidden = true;
  }
}

function matchingPreset() {
  const ids = new Set(state.equipped.values());
  return (M().presets || []).find((pr) => pr.ids.length === ids.size && pr.ids.every((i) => ids.has(i))) || null;
}

function renderBuildCode() {
  const pr = matchingPreset();
  const el = $('#buildCode');
  if (pr) {
    el.innerHTML = `<span><small>${esc(pr.role)}</small><code>${esc(pr.code)}</code></span>
      <button type="button" class="btn small" data-copy="${esc(pr.code)}">Code kopieren</button>`;
    el.hidden = false;
  } else {
    el.hidden = true;
  }
}

// ---------------------------------------------------------------- Builds

function renderBuilds() {
  const w = W();
  const model = M();
  const el = $('#tab-builds');
  const presets = model.presets || [];
  if (!presets.length) {
    el.innerHTML = `<p class="empty">Für ${esc(w.name)} ist kein Meta-Build erfasst.</p>`;
    return;
  }
  const active = matchingPreset();
  el.innerHTML = presets.map((pr) => {
    const info = (w.builds || []).find((b) => b.code === pr.code);
    const rows = pr.ids.map((id) => {
      const p = manifest.parts[id];
      const mp = model.parts[id] || {};
      const lvl = isNum(mp.reportedLevel) ? mp.reportedLevel : '–';
      return `<li><span class="muted">${esc(slotDe(p.slot))}</span><span>${esc(p.name)}</span><span class="lvl">${lvl}</span></li>`;
    }).join('');
    const src = sourceUrl(w.buildSource);
    return `<article class="build${active === pr ? ' is-active' : ''}">
      <img src="${esc(DATA + pr.preview)}" alt="${esc(pr.role)}" loading="lazy" width="720" height="320">
      <div class="build-body">
        <div class="build-head">
          <h3>${esc(pr.role)}</h3>
          ${info?.date ? `<span class="muted">Stand ${esc(fmtDate(info.date))}</span>` : ''}
        </div>
        <div class="code-row"><code>${esc(pr.code)}</code><button type="button" class="btn ghost small" data-copy="${esc(pr.code)}">Kopieren</button></div>
        <ul class="build-parts"><li class="head"><span>Slot</span><span>Aufsatz</span><span class="lvl">Stufe</span></li>${rows}</ul>
        <div class="build-actions">
          <button type="button" class="btn primary" data-preset="${esc(pr.code)}">${active === pr ? 'Ist geladen' : 'In 3D laden'}</button>
          ${src ? `<a class="link" href="${esc(src)}" target="_blank" rel="noopener">Quelle</a>` : ''}
        </div>
      </div>
    </article>`;
  }).join('');
}

function applyPreset(code) {
  const pr = (M().presets || []).find((p) => p.code === code);
  if (!pr) return;
  state.equipped.clear();
  for (const id of pr.ids) {
    const p = manifest.parts[id];
    if (p && M().parts[id]) state.equipped.set(p.slot, id);
  }
  refresh();
  toast(`${pr.role} geladen`);
}

// ---------------------------------------------------------------- Tarnungen (lokal gespeichert)

const CAMO_KEY = 'mw4wz-camos-v1';
let camoStore = {};
try { camoStore = JSON.parse(localStorage.getItem(CAMO_KEY) || '{}'); } catch { camoStore = {}; }
const saveCamos = () => { try { localStorage.setItem(CAMO_KEY, JSON.stringify(camoStore)); } catch { /* privat */ } };

function camoItems(w) {
  const items = [];
  (w.military || []).forEach((lvl, i) => {
    const up = w.militaryUp?.[i];
    items.push({ key: `m${i}`, group: 'Militär', label: `Militär ${i + 1}`, note: `ab Waffenstufe ${lvl}${isNum(up) && up !== lvl ? ` (andere Angabe: ${up})` : ''}` });
  });
  (w.special || []).forEach(([name, task], i) => {
    items.push({ key: `s${i}`, group: 'Spezial', label: name, note: task });
  });
  if (wz.completion?.gold) items.push({ key: 'gold', group: 'Gold', label: 'Gold', note: wz.completion.gold });
  return items;
}

function renderCamos() {
  const w = W();
  const el = $('#tab-camos');
  const items = camoItems(w);
  const done = camoStore[w.id] || {};
  const n = items.filter((i) => done[i.key]).length;
  const pct = items.length ? Math.round((n / items.length) * 100) : 0;
  const groups = ['Militär', 'Spezial', 'Gold'];
  const rule = wz.completion?.classRules?.[w.cl];
  const src = sourceUrl(w.camoSource);

  let html = `<div class="camo-progress">
      <div class="camo-progress-top"><b>${n} / ${items.length}</b><span class="muted">${pct}% erledigt</span></div>
      <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${items.length}" aria-valuenow="${n}"><span style="width:${pct}%"></span></div>
      <p class="muted small">Haken werden nur in diesem Browser gespeichert.</p>
    </div>`;
  for (const g of groups) {
    const list = items.filter((i) => i.group === g);
    if (!list.length) continue;
    html += `<h3 class="sec-title">${esc(g)}</h3><div class="checks">`;
    html += list.map((i) => `<label class="check${done[i.key] ? ' is-done' : ''}">
        <input type="checkbox" data-camo="${esc(i.key)}" ${done[i.key] ? 'checked' : ''}>
        <span><b>${esc(i.label)}</b><small>${esc(i.note)}</small></span>
      </label>`).join('');
    html += '</div>';
  }
  if (Array.isArray(rule)) {
    html += `<h3 class="sec-title">Kategorie-Aufgaben (${esc(CLASS_DE[w.cl] || w.cl)})</h3>
      <ul class="plain">${rule.slice(1).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`;
  }
  if (wz.completion?.mastery?.length) {
    html += `<h3 class="sec-title">Meisterschaft</h3><ul class="plain">${wz.completion.mastery.map(([name, num, task]) =>
      `<li><b>${esc(name)}</b> – ${esc(num)} ${esc(task)}</li>`).join('')}</ul>`;
  }
  if (src) html += `<p class="small"><a class="link" href="${esc(src)}" target="_blank" rel="noopener">Quelle der Tarnungs-Aufgaben</a></p>`;
  el.innerHTML = html;
}

// ---------------------------------------------------------------- Daten

function renderInfo() {
  const w = W();
  const model = M();
  const el = $('#tab-info');
  const rows = [
    ['Kategorie', CLASS_DE[w.cl] || w.cl],
    ['Freischaltung', unlockText(w.unlock)],
    ['Max. Waffenstufe', w.max],
    ['Magazin', w.mag],
    ['Feuerrate', isNum(w.rpm) ? `${w.rpm} Schuss/min` : null],
    ['Apex', w.apex],
    ['Apex sperrt', w.blocks?.length ? w.blocks.map(slotDe).join(', ') : null],
    ['Aufsätze erfasst', Object.keys(model.parts).length],
  ].filter(([, v]) => v !== null && v !== undefined && v !== '');

  let html = `<dl class="stats">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;

  const p = wz.patch;
  if (p) {
    const dr = p.damageRanges?.[w.name];
    const ads = p.adsMs?.[w.name];
    const vel = p.velocityMs?.[w.name];
    if (dr || ads || vel) {
      html += `<h3 class="sec-title">Patch ${esc(fmtDate(p.date))}</h3><dl class="stats">`;
      if (Array.isArray(dr)) {
        const segs = [];
        for (let i = 0; i < dr.length; i += 2) {
          const dmg = dr[i], until = dr[i + 1];
          segs.push(isNum(until) ? `${dmg} bis ${Math.round(until * 10) / 10} m` : `${dmg} danach`);
        }
        html += `<dt>Schaden / Reichweite</dt><dd>${esc(segs.join(' · '))}</dd>`;
      }
      if (isNum(ads)) html += `<dt>Zielzeit (ADS)</dt><dd>${ads} ms</dd>`;
      if (isNum(vel)) html += `<dt>Mündungsgeschw.</dt><dd>${vel} m/s</dd>`;
      html += '</dl>';
      const ps = sourceUrl(p.source);
      if (ps) html += `<p class="small"><a class="link" href="${esc(ps)}" target="_blank" rel="noopener">Patchnotes</a></p>`;
    }
  }

  const ranks = metaRanks.get(w.id);
  if (ranks) {
    html += `<h3 class="sec-title">Meta (${esc(fmtDate(wz.meta.date))})</h3><ul class="plain">${ranks.map((r) =>
      `<li>${esc(RANGE_DE[r.range] || r.range)}: Platz ${r.rank}</li>`).join('')}</ul>`;
  }

  const links = [
    ['Builds', sourceUrl(w.buildSource)],
    ['Aufsätze', sourceUrl(model.attachmentSource)],
    ['Community', sourceUrl(model.communitySource)],
    ['Tarnungen', sourceUrl(w.camoSource)],
  ].filter(([, u]) => u);
  if (links.length) {
    html += `<h3 class="sec-title">Quellen</h3><ul class="plain links">${links.map(([k, u]) =>
      `<li><span class="muted">${esc(k)}:</span> <a class="link" href="${esc(u)}" target="_blank" rel="noopener">${esc(new URL(u).hostname)}</a></li>`).join('')}</ul>`;
  }
  html += `<p class="muted small">Datenstand ${esc(fmtDate(wz.collected))} · Season ${esc(wz.season)}. Modelle: ${esc(manifest.style)}. Freischaltstufen sind Community-Angaben.</p>`;
  el.innerHTML = html;
}

// ---------------------------------------------------------------- Ablauf

function updateHash() {
  const ids = [...state.equipped.values()];
  const hash = `#w=${encodeURIComponent(state.weaponId)}${ids.length ? `&a=${ids.map(encodeURIComponent).join(',')}` : ''}`;
  history.replaceState(null, '', hash);
}

function parseHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  const wid = params.get('w');
  if (!wid || !weaponById.has(wid)) return null;
  const ids = (params.get('a') || '').split(',').filter(Boolean);
  return { wid, ids };
}

function refresh() {
  renderAttachments();
  renderEquippedBar();
  renderBuildCode();
  renderBuilds();
  updateHash();
  updateViewer(false);
}

function selectWeapon(wid, ids = []) {
  state.weaponId = wid;
  state.equipped.clear();
  state.openSlot = null;
  const model = M();
  for (const id of ids) {
    const p = manifest.parts[id];
    if (p && model.parts[id]) state.equipped.set(p.slot, id);
  }
  // Apex-Sperren auch bei geladenen Links beachten
  for (const s of blockedSlots()) state.equipped.delete(s);

  renderWeaponList();
  renderStageHead();
  renderAttachments();
  renderEquippedBar();
  renderBuildCode();
  renderBuilds();
  renderCamos();
  renderInfo();
  updateHash();
  updateViewer(true);

  const parts = weaponParts(wid).filter((p) => !p.previewOnly && !p.hideOnly);
  viewer.preload(parts.slice(0, 12).map((p) => DATA + p.glb));
}

function setTab(tab) {
  state.tab = tab;
  for (const b of document.querySelectorAll('.tab')) {
    const on = b.dataset.tab === tab;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-selected', String(on));
  }
  for (const id of ['attachments', 'builds', 'camos', 'info']) {
    $(`#tab-${id}`).hidden = id !== tab;
  }
}

// ---------------------------------------------------------------- Events

$('#search').addEventListener('input', (e) => { state.query = e.target.value; renderWeaponList(); });

$('#classFilter').addEventListener('click', (e) => {
  const b = e.target.closest('[data-filter]');
  if (!b) return;
  state.filter = b.dataset.filter;
  renderFilters();
  renderWeaponList();
});

document.addEventListener('click', (e) => {
  const t = e.target;
  const weaponBtn = t.closest('[data-weapon]');
  if (weaponBtn) {
    selectWeapon(weaponBtn.dataset.weapon);
    if (weaponBtn.classList.contains('route')) setTab('attachments');
    return;
  }
  const slotHead = t.closest('.slot-head');
  if (slotHead) {
    const slot = slotHead.dataset.slot;
    state.openSlot = state.openSlot === slot ? null : slot;
    renderAttachments();
    return;
  }
  const pick = t.closest('[data-pick]');
  if (pick) {
    const slot = pick.dataset.slot;
    const pid = pick.dataset.pick || null;
    equip(slot, state.equipped.get(slot) === pid ? null : pid);
    return;
  }
  const rm = t.closest('[data-remove]');
  if (rm) { equip(rm.dataset.remove, null); return; }
  const preset = t.closest('[data-preset]');
  if (preset) { applyPreset(preset.dataset.preset); return; }
  const copy = t.closest('[data-copy]');
  if (copy) { copyText(copy.dataset.copy); return; }
  const tab = t.closest('.tab');
  if (tab) { setTab(tab.dataset.tab); return; }
});

$('#tab-camos').addEventListener('change', (e) => {
  const cb = e.target.closest('[data-camo]');
  if (!cb) return;
  const w = W();
  camoStore[w.id] = camoStore[w.id] || {};
  if (cb.checked) camoStore[w.id][cb.dataset.camo] = true;
  else delete camoStore[w.id][cb.dataset.camo];
  saveCamos();
  renderCamos();
});

$('#clearBtn').addEventListener('click', () => { state.equipped.clear(); refresh(); });
$('#shareBtn').addEventListener('click', () => copyText(location.href));
$('#resetViewBtn').addEventListener('click', () => viewer.resetView());
$('#rotateBtn').addEventListener('click', (e) => {
  state.autoRotate = !state.autoRotate;
  viewer.setAutoRotate(state.autoRotate);
  e.currentTarget.setAttribute('aria-pressed', String(state.autoRotate));
});

const gallery = $('#gallery');
$('#galleryBtn').addEventListener('click', () => {
  if (!$('#galleryGrid').childElementCount) {
    $('#galleryGrid').innerHTML = OVERVIEWS.map((f) => {
      const label = f.replace(/^Uebersichten\//, '').replace(/\.jpg$/, '').replace(/-/g, ' ');
      return `<a class="g-item" href="${esc(DATA + f)}" target="_blank" rel="noopener">
        <img src="${esc(DATA + f)}" alt="${esc(label)}" loading="lazy"><span>${esc(label)}</span></a>`;
    }).join('');
  }
  gallery.showModal();
});
gallery.addEventListener('click', (e) => {
  if (e.target === gallery || e.target.closest('[data-close]')) gallery.close();
});

// ---------------------------------------------------------------- Start

$('#catalogInfo').textContent = `Season ${wz.season} · Datenstand ${fmtDate(wz.collected)} · ${weapons.length} Waffen · ${Object.keys(manifest.parts).length} Aufsätze`;
renderFilters();

const fromHash = parseHash();
if (fromHash) {
  selectWeapon(fromHash.wid, fromHash.ids);
} else {
  const first = weapons.find((w) => (manifest.models[w.id].presets || []).length) || weapons[0];
  selectWeapon(first.id, manifest.models[first.id].presets?.[0]?.ids || []);
}
