// Caps de vie : la page. Les calculs sont dans caps.js (partagé avec le script de notification).
import * as C from './caps.js?v=8'; // changer le numéro (ici et dans index.html) à chaque mise à jour

const DAY = C.DAY, fmt = C.fmt, pad = C.pad;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const longD = d => d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const midD = d => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const shortD = d => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const MOIS = ['Jan', 'Fév', 'Mars', 'Avr', 'Mai', 'Juin', 'Juill', 'Août', 'Sept', 'Oct', 'Nov', 'Déc'];
const cardD = (d, t) => d.getDate() + ' ' + MOIS[d.getMonth()] + (d.getFullYear() !== t.getFullYear() ? ' ' + String(d.getFullYear()).slice(2) : '');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const ls = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { } } };

/* ---------- état ---------- */
let state = { settings: { ...C.DEFAULT_SETTINGS }, people: [] };
let cfg = ls.get('caps-gh', null);          // {owner, repo, token}
let sha = null, online = false, connecting = false, syncErr = '', dirty = false, savedAt = null;
const allTypes = C.ALL_TYPES;
const settings = () => ({ ...C.DEFAULT_SETTINGS, ...state.settings });
const types = () => settings().types || allTypes;

/* ---------- GitHub ---------- */
const API = 'https://api.github.com';
async function gh(path, opt = {}) {
  const r = await fetch(API + path, { ...opt, headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + cfg.token, 'X-GitHub-Api-Version': '2022-11-28', ...(opt.headers || {}) } });
  if (r.status === 401) throw new Error('Jeton refusé par GitHub (expiré ou incorrect).');
  if (r.status === 403) throw new Error('Le jeton n\u2019a pas les droits nécessaires sur ce dépôt.');
  return r;
}
const b64e = s => { const b = new TextEncoder().encode(s); let t = ''; for (const x of b) t += String.fromCharCode(x); return btoa(t) };
const b64d = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
const repoPath = () => '/repos/' + encodeURIComponent(cfg.owner) + '/' + encodeURIComponent(cfg.repo);

async function pull() {
  const r = await gh(repoPath() + '/contents/people.json');
  if (r.status === 404) {
    const rr = await gh(repoPath());
    if (rr.status === 404) throw new Error('Dépôt introuvable : vérifie l\u2019identifiant et le nom du dépôt.');
    sha = null; return null;                // dépôt sans fichier : il sera créé
  }
  if (!r.ok) throw new Error('Lecture impossible (' + r.status + ').');
  const j = await r.json(); sha = j.sha;
  const data = JSON.parse(b64d(j.content));
  return { settings: { ...C.DEFAULT_SETTINGS, ...(data.settings || {}) }, people: data.people || [] };
}
async function push(retry = true) {
  const body = JSON.stringify({ settings: state.settings, people: state.people.map(({ id, name, birth, fete, hidden }) => ({ id, name, birth, fete: fete || '', hidden: !!hidden })) }, null, 2) + '\n';
  const r = await gh(repoPath() + '/contents/people.json', { method: 'PUT', body: JSON.stringify({ message: 'Mise à jour depuis la page', content: b64e(body), ...(sha ? { sha } : {}) }) });
  if ((r.status === 409 || r.status === 422) && retry) { await pull().catch(() => { }); return push(false); }
  if (!r.ok) throw new Error('Enregistrement refusé (' + r.status + ').');
  sha = (await r.json()).content.sha;
}
let saveT, saving = Promise.resolve();
function save() {
  ls.set('caps-proches', state.people); ls.set('caps-prefs2', state.settings);   // copie locale, toujours
  if (!online) return;
  dirty = true; clearTimeout(saveT); renderStore();
  saveT = setTimeout(() => { saving = saving.then(() => push()).then(() => { dirty = false; syncErr = ''; savedAt = new Date(); renderStore() }).catch(e => { syncErr = e.message; renderStore() }) }, 500);
}
// Connexion : on reprend la liste de GitHub et on y ajoute les fiches créées sur cet appareil
// sans connexion (marquées _local), ou toutes celles de l'appareil s'il se connecte pour la première fois.
// Renvoie le nombre de fiches envoyées.
async function connect(mergeAll = false) {
  const local = state.people, remote = await pull();
  const strip = ({ _local, ...p }) => p;
  let extra = [];
  if (remote) {
    extra = local.filter(p => (mergeAll || p._local) && !remote.people.some(r => r.id === p.id || (norm(r.name) === norm(p.name) && r.birth === p.birth)));
    state = { ...remote, people: [...remote.people, ...extra.map(strip)] };
  } else {
    extra = local; state = { ...state, people: local.map(strip) };
  }
  online = true;
  if (!remote || extra.length) await push();
  ls.set('caps-proches', state.people); ls.set('caps-prefs2', state.settings);
  return extra.length;
}
const norm = s => String(s).trim().toLowerCase();
function reconnect() {
  if (!cfg || connecting) return;
  connecting = true; syncErr = ''; render();
  connect(false).then(n => { connecting = false; syncErr = ''; fillSettings(); render(); loadRuns(); if (n) flash(n + (n > 1 ? ' fiches ajoutées hors connexion ont été envoyées' : ' fiche ajoutée hors connexion a été envoyée') + ' sur GitHub.') })
    .catch(e => { connecting = false; syncErr = e.message || 'Connexion impossible.'; render() });
}

/* ---------- notifications : statut et test ---------- */
let lastRun = null, testing = false;
async function loadRuns() {
  if (!online) return;
  try {
    const r = await gh(repoPath() + '/actions/runs?per_page=10');
    if (!r.ok) throw new Error();
    const runs = (await r.json()).workflow_runs || [];
    lastRun = runs[0] || null;
  } catch { lastRun = null }
  renderGh();
}
async function sendTest() {
  testing = true; renderGh();
  try {
    const before = lastRun?.id;
    const r = await gh(repoPath() + '/actions/workflows/rappels.yml/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: { mode: 'test' } }) });
    if (r.status === 404) throw new Error('Le programme « rappels.yml » est introuvable dans le dépôt.');
    if (!r.ok) throw new Error('GitHub a refusé le lancement (' + r.status + ').');
    flash('Test lancé : la notification arrive d\u2019ici une minute.');
    for (let i = 0; i < 18; i++) {             // suivi jusqu'à 3 min
      await new Promise(res => setTimeout(res, 10000));
      await loadRuns();
      if (lastRun && lastRun.id !== before && lastRun.status === 'completed') {
        flash(lastRun.conclusion === 'success' ? 'Notification de test envoyée.' : 'Le test a échoué : regarde le détail sur GitHub.');
        break;
      }
    }
  } catch (e) { flash(e.message) }
  testing = false; renderGh();
}

/* ---------- rendu ---------- */
const relDays = d => { const n = C.utcDay(d) - C.utcDay(C.today()); return n === 0 ? "Aujourd'hui" : n === 1 ? 'Demain' : 'Dans ' + fmt(n) + ' jours' };
const remTxt = c => { const s = settings(), r = C.remDays(c, s), d = C.plusDays(c.date, -r), h = ' à ' + s.checkHour + ' h'; return r === 0 ? 'Rappel le jour même' + h : 'Rappel le ' + d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) + h };
const tagHtml = c => c.k === 'years' ? '<span class="tag y">Anniversaire</span>' : c.k === 'fete' ? '<span class="tag y">Fête</span>' : '<span class="tag">' + (c.rep ? 'Chiffres répétés' : { days: 'Jours', weeks: 'Semaines', months: 'Mois' }[c.k]) + '</span>';
const rowHtml = r => '<div class="row"><div class="d">' + esc(shortD(r.date)) + '<small>' + r.date.getFullYear() + '</small></div><div><div class="t">' + esc(r.p.name) + ' · ' + esc(C.capTitle(r)) + '</div><div class="s">' + tagHtml(r) + '<span>' + esc(relDays(r.date)) + '</span></div></div></div>';
let showAll = false, tickTimer;

function renderHero() {
  const next = $('next'), tl = $('tl'), people = state.people;
  clearInterval(tickTimer);
  if (!people.length) {
    next.innerHTML = '<div class="empty"><div class="big">Ajoute un premier proche</div><p>Un prénom et une date de naissance suffisent. Ses prochains caps apparaîtront ici, avec le compte à rebours et la date du rappel.</p><div class="acts" style="margin-top:18px"><button class="sun" id="goAdd" type="button">Ajouter quelqu\u2019un</button></div></div>';
    tl.innerHTML = '<h3>Ce que la page repère</h3>' + [['Chaque millier de jours', '10 000 jours vers 27 ans, 20 000 vers 54 ans'], ['Jours aux chiffres répétés', '11, 22… 111… 1 111… 11 111 jours'], ['500 semaines et chiffres répétés', '1 000 semaines vers 19 ans, 2 222 vers 42 ans'], ['100 mois et chiffres répétés', '300 mois à 25 ans, 333 mois à 27 ans et 9 mois'], ['Anniversaires et fêtes', 'chaque année']].map(([a, b]) => '<div class="row"><div class="d">·</div><div><div class="t">' + a + '</div><div class="s">' + b + '</div></div></div>').join('');
    $('goAdd').onclick = () => { $('proches').scrollIntoView(); $('nName').focus({ preventScroll: true }) };
    return;
  }
  const vis = people.filter(p => !p.hidden);
  if (!vis.length) {
    next.innerHTML = '<div class="empty"><div class="big">Tout est masqué</div><p>' + people.length + (people.length > 1 ? ' personnes sont masquées' : ' personne est masquée') + '. Leurs rappels restent actifs.</p><div class="acts" style="margin-top:18px"><button class="sun" id="showAll" type="button">Tout afficher</button></div></div>';
    tl.innerHTML = '<h3>Les suivants</h3><p class="s">Rien à afficher.</p>';
    $('showAll').onclick = () => setAllHidden(false);
    return;
  }
  const list = C.upcoming(vis, allTypes, 40), c = list[0];
  if (!c) { next.innerHTML = '<div class="empty"><div class="big">Aucun cap à venir</div></div>'; tl.innerHTML = ''; return }
  next.innerHTML = '<div class="next"><div class="when">' + relDays(c.date) + '</div><div class="big">' + esc(C.capTitle(c)) + '</div><div class="who">pour ' + esc(c.p.name) + (c.rep ? ' · chiffres répétés' : '') + '</div><div class="date">' + esc(longD(c.date)) + (c.k !== 'years' ? ' · ' + C.ageAt(c.p, c.date) + ' ans' : '') + '</div><div class="dial" id="dial"></div><div class="rem">' + esc(remTxt(c)) + '</div></div>';
  const draw = () => { const el = $('dial'); if (!el) return; let ms = Math.max(0, c.date - new Date()); const d = Math.floor(ms / DAY); ms -= d * DAY; const h = Math.floor(ms / 36e5); ms -= h * 36e5; const m = Math.floor(ms / 6e4); el.innerHTML = [[d, 'jours'], [h, 'heures'], [m, 'minutes']].map(([v, l]) => '<div><b>' + fmt(v) + '</b><span>' + l + '</span></div>').join('') };
  draw(); tickTimer = setInterval(draw, 30000);
  const rows = list.slice(1, showAll ? 21 : 7);
  tl.innerHTML = '<h3>Les suivants</h3>' + (rows.length ? rows.map(rowHtml).join('') + (list.length > 7 ? '<button type="button" class="more" id="more">' + (showAll ? 'Voir moins' : 'Voir les 20 suivants') + '</button>' : '') : '<p class="s">Rien d\u2019autre pour le moment.</p>');
  if ($('more')) $('more').onclick = () => { showAll = !showAll; renderHero() };
}

function renderCards() {
  const t = C.today(), far = new Date(t.getFullYear() + 40, 0, 1);
  const cards = state.people.map(p => ({ p, ev: C.caps(p, t, far, allTypes).sort((a, b) => a.date - b.date || (a.k === 'years' ? -1 : 1)).slice(0, 3) }));
  cards.sort((a, b) => (!!a.p.hidden - !!b.p.hidden) || (a.ev[0]?.date || far) - (b.ev[0]?.date || far));
  $('cards').innerHTML = cards.map(({ p, ev }) => {
    if (p.hidden) return '<article class="card masked"><div class="nm">••••••</div><div class="bd">Personne masquée</div><div class="acts"><button class="mini" data-hide="' + esc(p.id) + '" type="button">Afficher</button></div></article>';
    const b = C.parseD(p.birth), d = C.utcDay(t) - C.utcDay(b), fv = C.feteOf(p);
    const mo = (t.getFullYear() - b.getFullYear()) * 12 + t.getMonth() - b.getMonth() - (t.getDate() < b.getDate() ? 1 : 0);
    return '<article class="card"><div class="nm">' + esc(p.name) + '</div><div class="bd">Né(e) le ' + esc(midD(b)) + ' · ' + (fv ? 'fête le ' + esc(C.feteTxt(fv)) + (p.fete && p.fete !== '-' ? '' : ' (auto)') : 'pas de fête') + '</div>' +
      '<div class="stats"><div><b>' + fmt(d) + '</b><span>jours</span></div><div><b>' + fmt(Math.floor(d / 7)) + '</b><span>semaines</span></div><div><b>' + fmt(mo) + '</b><span>mois</span></div><div><b>' + C.ageAt(p, t) + '</b><span>ans</span></div></div>' +
      '<ul>' + ev.map(c => '<li><b>' + esc(cardD(c.date, t)) + '</b><span>' + esc(C.capLong(c)) + '</span></li>').join('') + '</ul>' +
      '<div class="acts"><button class="mini" data-hide="' + esc(p.id) + '" type="button">Masquer</button><button class="mini" data-ed="' + esc(p.id) + '" type="button">Modifier</button><button class="mini" data-rm="' + esc(p.id) + '" type="button">Retirer</button></div></article>'
  }).join('');
}

function renderCal() {
  const people = state.people, list = people.length ? C.upcoming(people, types(), +$('horizon').value) : [], n = list.length;
  $('evCount').textContent = fmt(n) + ' rappel' + (n > 1 ? 's' : '');
  $('evSub').textContent = people.length > 1 ? 'pour tes ' + people.length + ' proches' : people.length ? 'pour 1 proche' : 'ajoute un proche pour commencer';
  const groups = [['Milliers de jours', c => c.k === 'days' && !c.rep], ['Jours répétés', c => c.k === 'days' && c.rep], ['500 semaines', c => c.k === 'weeks' && !c.rep], ['Semaines répétées', c => c.k === 'weeks' && c.rep], ['100 mois', c => c.k === 'months' && !c.rep], ['Mois répétés', c => c.k === 'months' && c.rep], ['Anniversaires', c => c.k === 'years'], ['Fêtes', c => c.k === 'fete']].map(([l, f]) => [l, list.filter(f).length]).filter(g => g[1]);
  const max = Math.max(1, ...groups.map(g => g[1]));
  $('mix').innerHTML = groups.map(([l, v]) => '<div><span>' + l + '</span><i class="' + (/Anniv|Fêtes/.test(l) ? 'y' : '') + '" style="width:' + (v / max * 100).toFixed(1) + '%"></i><b>' + v + '</b></div>').join('');
}

function renderGh() {
  const el = $('gh');
  if (!online) {
    el.innerHTML = '<div class="st off"><b>Notifications pas encore branchées</b><span>' + (cfg ? esc(syncErr || 'Connexion impossible.') : 'Pour l\u2019instant, la liste reste dans ce navigateur et aucune notification ne part.') + '</span></div><div class="acts"><button type="button" id="ghCo">' + (cfg ? 'Vérifier la connexion' : 'Connecter GitHub') + '</button></div>';
  } else {
    let line = 'Aucune vérification lancée pour l\u2019instant.', cls = '';
    if (lastRun) {
      const d = new Date(lastRun.created_at), when = (C.utcDay(d) === C.utcDay(C.today()) ? 'aujourd\u2019hui' : d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })) + ' à ' + d.getHours() + ' h ' + pad(d.getMinutes());
      const what = lastRun.event === 'workflow_dispatch' ? 'Dernier test' : 'Dernière vérification';
      if (lastRun.status !== 'completed') { line = what + ' en cours (lancé ' + when + ')'; }
      else if (lastRun.conclusion === 'success') { line = what + ' : ' + when + ', réussi.'; cls = 'ok' }
      else { line = what + ' : ' + when + ', échoué.'; cls = 'ko' }
    }
    el.innerHTML = '<div class="st ' + cls + '"><b>Notifications actives</b><span>' + esc(line) + (lastRun && lastRun.conclusion && lastRun.conclusion !== 'success' ? ' <a href="' + esc(lastRun.html_url) + '" target="_blank" rel="noopener">Voir le détail</a>' : '') + '</span></div><div class="acts"><button type="button" id="ghTest"' + (testing ? ' disabled' : '') + '>' + (testing ? 'Test en cours…' : 'Envoyer une notification de test') + '</button><button type="button" class="ghost" id="ghCo">Connexion</button></div>';
  }
  $('ghCo').onclick = openCx;
  if ($('ghTest')) $('ghTest').onclick = sendTest;
}

function renderStore() {
  const n = state.people.length, nh = state.people.filter(p => p.hidden).length, el = $('store');
  const count = n ? (n > 1 ? n + ' personnes, triées par prochain événement' : '1 personne') + (nh ? ', dont ' + nh + (nh > 1 ? ' masquées' : ' masquée') : '') + '. ' : '';
  el.classList.remove('err', 'warn');
  if (online) {
    el.textContent = count + (syncErr ? 'Pas pu enregistrer sur GitHub : ' + syncErr : dirty ? 'Enregistrement sur GitHub…' : savedAt ? 'Enregistré sur GitHub à ' + savedAt.getHours() + ' h ' + pad(savedAt.getMinutes()) + ', pris en compte par les notifications.' : 'Enregistré sur GitHub, lu chaque matin par le programme de notification.');
    el.classList.toggle('err', !!syncErr);
  } else if (connecting) {
    el.textContent = count + 'Connexion à GitHub…';
  } else {
    el.classList.add('warn');
    el.innerHTML = cfg
      ? '<b>Pas connecté à GitHub.</b> ' + esc(syncErr || 'Connexion impossible.') + ' Ce que tu ajoutes reste sur cet appareil pour l\u2019instant et sera envoyé à la reconnexion. <button type="button" class="mini" id="stRetry">Réessayer</button> <button type="button" class="mini" id="stCo">Connexion</button>'
      : '<b>Cet appareil n\u2019est pas connecté à GitHub.</b> Ce que tu ajoutes ici reste sur cet appareil et ne déclenche aucune notification. <button type="button" class="mini" id="stCo">Connecter cet appareil</button>';
    if ($('stRetry')) $('stRetry').onclick = reconnect;
    $('stCo').onclick = openCx;
  }
}
function render() {
  renderHero(); renderCards(); renderCal(); renderGh(); renderStore();
  $('hideAll').hidden = !state.people.length;
  $('hideAll').textContent = state.people.length && state.people.every(p => p.hidden) ? 'Tout afficher' : 'Tout masquer';
}

/* ---------- actions ---------- */
function savePerson(p) { const i = state.people.findIndex(x => x.id === p.id); if (i >= 0) state.people[i] = p; else state.people.push(p); save(); render() }
function removePerson(id) { state.people = state.people.filter(x => x.id !== id); save(); render() }
function setAllHidden(h) { state.people = state.people.map(p => ({ ...p, hidden: h })); save(); render() }
$('hideAll').onclick = () => setAllHidden(!state.people.every(p => p.hidden));

const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && C.parseD(s) <= C.today() && C.parseD(s).getFullYear() > 1900;
const cleanFete = s => { s = s.trim(); if (!s) return ''; if (/^[-–—]$/.test(s)) return '-'; const m = /^(\d{1,2})\s*[\/.,:\-\s]\s*(\d{1,2})$/.exec(s) || /^(\d{2})(\d{2})$/.exec(s); if (!m) return null; const d = +m[1], mo = +m[2]; if (mo < 1 || mo > 12 || d < 1 || d > new Date(2000, mo, 0).getDate()) return null; return pad(d) + '/' + pad(mo) };
const showAuto = (nameEl, feteEl) => { const v = C.feteAuto(nameEl.value); feteEl.placeholder = v ? 'auto : ' + v.slice(0, 2) + '/' + v.slice(2) : 'aucune trouvée' };
$('nName').addEventListener('input', () => showAuto($('nName'), $('nFete')));
$('eName').addEventListener('input', () => showAuto($('eName'), $('eFete')));
$('add').addEventListener('submit', e => {
  e.preventDefault(); const name = $('nName').value.trim(), birth = $('nBirth').value, fete = cleanFete($('nFete').value);
  if (!name || !validDate(birth)) { flash('Vérifie le prénom et la date.'); return }
  if (fete === null) { flash('La fête s\u2019écrit jj/mm, par exemple 13/12.'); return }
  savePerson({ id: uid(), name, birth, fete, hidden: false, ...(online ? {} : { _local: true }) }); e.target.reset(); $('nFete').placeholder = 'auto'; $('nName').focus()
});
let editing = null;
$('cards').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  const { ed, rm, hide } = t.dataset;
  if (hide) { const p = state.people.find(x => x.id === hide); if (p) savePerson({ ...p, hidden: !p.hidden }); return }
  if (rm) {
    if (t.dataset.sure) removePerson(rm);
    else { t.dataset.sure = 1; t.classList.add('warn'); t.textContent = 'Confirmer le retrait'; setTimeout(() => { if (t.isConnected) { delete t.dataset.sure; t.classList.remove('warn'); t.textContent = 'Retirer' } }, 4000) }
  }
  if (ed) { editing = state.people.find(x => x.id === ed); $('eName').value = editing.name; $('eBirth').value = editing.birth; $('eFete').value = editing.fete || ''; showAuto($('eName'), $('eFete')); $('ed').showModal() }
});
$('edf').addEventListener('submit', e => { const birth = $('eBirth').value, name = $('eName').value.trim(), fete = cleanFete($('eFete').value); if (!name || !validDate(birth) || fete === null) { e.preventDefault(); return } savePerson({ ...editing, name, birth, fete }) });
$('eCancel').onclick = () => $('ed').close();

/* connexion */
function openCx() { $('cOwner').value = cfg?.owner || ''; $('cRepo').value = cfg?.repo || 'caps-de-vie-data'; $('cToken').value = cfg?.token || ''; $('cErr').textContent = ''; $('cOff').hidden = !cfg; $('cx').showModal() }
$('cxf').addEventListener('submit', async e => {
  e.preventDefault();
  const prev = cfg;
  cfg = { owner: $('cOwner').value.trim(), repo: $('cRepo').value.trim(), token: $('cToken').value.trim() };
  $('cSave').disabled = true; $('cErr').textContent = 'Connexion…';
  try { const n = await connect(!prev); ls.set('caps-gh', cfg); syncErr = ''; connecting = false; $('cx').close(); fillSettings(); render(); loadRuns(); flash('Connecté : la liste est enregistrée sur GitHub.' + (n ? ' ' + n + (n > 1 ? ' fiches de cet appareil ont été ajoutées.' : ' fiche de cet appareil a été ajoutée.') : '')) }
  catch (err) { cfg = prev; $('cErr').textContent = err.message || 'Connexion impossible.' }
  $('cSave').disabled = false;
});
$('cCancel').onclick = () => $('cx').close();
$('cOff').onclick = () => { try { localStorage.removeItem('caps-gh') } catch { } cfg = null; online = false; lastRun = null; $('cx').close(); render() };

/* réglages des rappels */
const REM = [[0, 'Le jour même'], [1, 'La veille'], [2, '2 jours avant'], [3, '3 jours avant'], [7, '1 semaine avant']];
for (const id of ['remCap', 'remYear']) $(id).innerHTML = REM.map(([v, l]) => '<option value="' + v + '">' + l + '</option>').join('');
const HOURS = Array.from({ length: 17 }, (_, i) => i + 6).map(h => '<option value="' + h + '">' + h + ' h</option>').join('');
$('checkHour').innerHTML = HOURS; $('testHour').innerHTML = HOURS;
$('testDay').innerHTML = [1, 2, 3, 4, 5, 6, 0].map(d => '<option value="' + d + '">Le ' + C.DAYS[d] + '</option>').join('');
function fillSettings() {
  const s = settings();
  $('types').innerHTML = C.TYPES.map(t => '<label class="chip"><input type="checkbox" id="ty-' + t.k + '"' + (s.types?.[t.k] !== false ? ' checked' : '') + '>' + t.label + '</label>').join('');
  $('remCap').value = String(s.remCap); $('remYear').value = String(s.remYear);
  $('checkHour').value = String(s.checkHour); $('testDay').value = String(s.testDay); $('testHour').value = String(s.testHour);
  $('rapSub').textContent = 'Chaque jour à ' + s.checkHour + ' h, un petit programme vérifie les dates et t\u2019envoie une notification Pushover quand un rappel tombe. Chaque ' + C.DAYS[s.testDay] + ' à ' + s.testHour + ' h, une notification de test te confirme que tout marche : si elle n\u2019arrive pas, c\u2019est qu\u2019il y a un souci.';
}
$('rappels').addEventListener('change', e => {
  if (e.target.id === 'horizon') { renderCal(); return }
  if (!/^(ty-|rem|check|test)/.test(e.target.id)) return;
  state.settings = { remCap: +$('remCap').value, remYear: +$('remYear').value, checkHour: +$('checkHour').value, testDay: +$('testDay').value, testHour: +$('testHour').value, types: Object.fromEntries(C.TYPES.map(t => [t.k, $('ty-' + t.k).checked])) };
  save(); fillSettings(); render();
});

/* export calendrier */
const icsEsc = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const fold = l => { let o = ''; while (l.length > 74) { o += l.slice(0, 74) + '\r\n '; l = l.slice(74) } return o + l };
const icsDate = d => d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
const trig = (r, h) => r === 0 ? 'PT' + h + 'H' : '-P' + (r - 1) + 'DT' + (24 - h) + 'H';
function buildIcs() {
  const list = C.upcoming(state.people, types(), +$('horizon').value), now = new Date(), s = settings();
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Caps de vie//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Caps de vie'];
  for (const c of list) {
    const title = c.k === 'fete' ? 'Bonne fête ' + c.p.name : c.k === 'years' ? 'Anniversaire de ' + c.p.name + ' (' + c.n + ' ans)' : c.p.name + ' : ' + fmt(c.n) + ' ' + C.UNIT[c.k];
    L.push('BEGIN:VEVENT', 'UID:' + c.p.id + '-' + c.k + '-' + (c.k === 'fete' ? c.date.getFullYear() : c.n) + '@caps-de-vie', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + icsDate(c.date), 'DTEND;VALUE=DATE:' + icsDate(C.plusDays(c.date, 1)),
      'SUMMARY:' + icsEsc(title), 'DESCRIPTION:' + icsEsc(C.capSentence(c) + '. Pense à lui écrire !'), 'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(title), 'TRIGGER;RELATED=START:' + trig(C.remDays(c, s), +s.checkHour), 'END:VALARM', 'END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return { text: L.map(fold).join('\r\n') + '\r\n', n: list.length };
}
$('dl').onclick = () => {
  if (!state.people.length) { flash('Ajoute d\u2019abord un proche.'); return }
  const { text, n } = buildIcs(), a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar' })); a.download = 'caps-de-vie.ics'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000); flash(fmt(n) + ' dates exportées. Ouvre le fichier pour les importer.');
};
$('cp').onclick = async () => {
  if (!state.people.length) { flash('Ajoute d\u2019abord un proche.'); return }
  const { text, n } = buildIcs();
  try { await navigator.clipboard.writeText(text); flash('Copié (' + fmt(n) + ' dates).') } catch { flash('La copie a été refusée par le navigateur.') }
};

let flashT; function flash(m) { $('msg').textContent = m; clearTimeout(flashT); flashT = setTimeout(() => $('msg').textContent = '', 8000) }

/* ---------- démarrage ---------- */
state = { settings: { ...C.DEFAULT_SETTINGS, ...ls.get('caps-prefs2', {}) }, people: ls.get('caps-proches', []) };
fillSettings(); render();
reconnect();
// À la réouverture de l'onglet (ou au changement de jour), on recalcule et on relit GitHub.
let lastDay = C.utcDay(C.today());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || $('ed').open || $('cx').open) return;
  if (online && !dirty) pull().then(r => { if (r) { state = r; fillSettings() } render(); loadRuns() }).catch(() => render());
  else if (cfg && !online) reconnect();
  else render();
});
setInterval(() => { const d = C.utcDay(C.today()); if (d !== lastDay) { lastDay = d; render() } }, 60000);
window.__caps = { state: () => state, buildIcs };
