// Outils partagés par tous les écrans : éléments, connexion, sons, voix.
export function h(nom, attrs = {}, ...enfants) {
  const e = document.createElement(nom);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.style.cssText = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...enfants.flat().filter((x) => x != null && x !== false));
  return e;
}

// Ne reconstruit une zone que si ce qu'elle montre a changé (garde le focus et les animations).
export function zone(el, cle, construire) {
  cle = JSON.stringify(cle) ?? '';
  if (el.dataset.cle === cle) return;
  el.dataset.cle = cle;
  el.replaceChildren(...[construire()].flat().filter(Boolean));
}

// Oublie ce qui est affiché : tout sera redessiné (changement de langue).
export function oublierZones() { for (const e of document.querySelectorAll('[data-cle]')) delete e.dataset.cle; }

export const couleur = (n) => `background: var(--c${n})`;

// Connexion qui se rétablit seule : un téléphone qui se met en veille retrouve sa place au réveil.
export function connexion(bonjour, recevoir) {
  const alerte = h('div', { class: 'hors-ligne', role: 'status', hidden: true }, 'Connexion perdue. On réessaie…');
  document.body.append(alerte);
  let ws, essai = 0, minuteur;
  const ouvrir = () => {
    clearTimeout(minuteur);
    const s = ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    s.onopen = () => { essai = 0; alerte.hidden = true; const m = bonjour(); if (m) s.send(JSON.stringify(m)); };
    s.onmessage = (e) => { const { t, d } = JSON.parse(e.data); recevoir[t]?.(d); };
    s.onclose = () => { if (s !== ws) return; alerte.hidden = false; minuteur = setTimeout(ouvrir, Math.min(4000, 400 * 2 ** essai++)); };
  };
  ouvrir();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ws.readyState > 1) ouvrir(); });
  return (t, d = {}) => { if (ws.readyState === 1) ws.send(JSON.stringify({ t, ...d })); };
}

// ---------- sons, fabriqués sur place (aucun fichier) ----------
let ctx;
export function reveillerSon() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
}
const pret = () => ctx?.state === 'running';
const midi = (n) => 440 * 2 ** ((n - 69) / 12);
function note(freq, debut, duree, { type = 'triangle', volume = 0.25 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + debut;
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(volume, t + 0.015);
  g.gain.setValueAtTime(volume, t + duree * 0.6);
  g.gain.linearRampToValueAtTime(0, t + duree);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + duree);
  return o;
}
export const sons = {
  buzz(n = 0) { // l'abeille : un bourdonnement, un peu plus grave ou aigu selon le joueur
    if (!pret()) return;
    const o = note(150 + (n % 8) * 14, 0, 0.6, { type: 'sawtooth', volume: 0.22 });
    const v = ctx.createOscillator(), g = ctx.createGain();
    v.frequency.value = 28;
    g.gain.value = 22;
    v.connect(g).connect(o.frequency);
    v.start();
    v.stop(ctx.currentTime + 0.7);
  },
  juste() { if (pret()) [72, 76, 79, 84].forEach((n, i) => note(midi(n), i * 0.09, 0.3)); },
  faux() { if (pret()) [58, 53].forEach((n, i) => note(midi(n), i * 0.18, 0.3)); },
};
let air = [];
export function jouerAir(notes) {
  arreterAir();
  if (!pret()) return;
  let t = 0.1;
  air = notes.map(([n, temps]) => { const o = note(midi(n), t, temps * 0.42, { volume: 0.3 }); t += temps * 0.45; return o; });
}
export function arreterAir() {
  for (const o of air) try { o.stop(); } catch { /* déjà fini */ }
  air = [];
}

// ---------- lecture à voix haute ----------
// D'abord la voix naturelle du serveur (q.voix) ; sinon la meilleure voix de l'appareil dans la langue du quiz.
const voixPossible = 'speechSynthesis' in window;
const NATURELLE = /natural|online|google|siri|premium|enhanced|améliorée/i;
let tour = 0, lecteur = null;
export function lire(q, apres) {
  taire();
  const moi = tour;
  const fini = () => { if (moi === tour) { tour++; apres?.(); } };
  if (!q.voix) { lireAvecAppareil(q, fini); return; }
  lecteur = new Audio(q.voix);
  let secours = false;
  const echec = () => { if (!secours && moi === tour) { secours = true; lireAvecAppareil(q, fini); } };
  lecteur.onended = fini;
  lecteur.onerror = echec;
  lecteur.play().catch(echec);
}
function lireAvecAppareil({ lecture, langue = 'fr' }, fini) {
  if (!voixPossible || !lecture) { fini(); return; }
  const p = new SpeechSynthesisUtterance(lecture);
  p.lang = langue === 'en' ? 'en-GB' : 'fr-FR';
  p.rate = 0.9;
  const voix = speechSynthesis.getVoices().filter((x) => x.lang.startsWith(langue));
  const v = voix.find((x) => NATURELLE.test(x.name) && x.lang === p.lang) ?? voix.find((x) => NATURELLE.test(x.name)) ?? voix[0];
  if (v) p.voice = v;
  p.onend = p.onerror = fini;
  speechSynthesis.speak(p);
}
export function taire() {
  tour++;
  if (lecteur) { lecteur.onended = lecteur.onerror = null; lecteur.pause(); lecteur = null; }
  if (voixPossible) speechSynthesis.cancel();
}
export function boutonEcouter(q, t) {
  const b = h('button', { class: 'ecouter', type: 'button', 'aria-label': t('Écouter la question'), onclick: () => lire(q) });
  b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/></svg>';
  return b;
}
