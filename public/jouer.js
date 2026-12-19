import { h, zone, oublierZones, couleur, connexion, reveillerSon, sons, taire, boutonEcouter } from './commun.js';
import { langueAppareil, traducteur, traduirePage } from './langues.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
// « essai » : chaque onglet est un joueur différent, pour tester sur un seul ordinateur.
const memoire = params.has('essai') ? sessionStorage : localStorage;
const CLE = 'buzzy-joueur';
const NOMS = ['Rouge', 'Bleu', 'Vert', 'Violet', 'Rose', 'Turquoise', 'Marron', 'Gris'];
const f = $('formulaire');
let cles = JSON.parse(memoire.getItem(CLE) ?? 'null');
let avant = null;
let t = traducteur(langueAppareil()); // puis la langue de la partie, dès qu'on la connaît
const parler = (langue) => { if (langue !== t.langue) { t = traducteur(langue); oublierZones(); traduirePage(t); } };
if (cles && params.get('partie') && params.get('partie') !== cles.code) cles = null;

const tirage = Math.floor(Math.random() * NOMS.length);
$('couleurs').append(...NOMS.map((nom, i) => h('label', { style: couleur(i) }, h('input', { type: 'radio', name: 'couleur', value: i, checked: i === tirage, 'aria-label': nom }))));
if (/^\d{4}$/.test(params.get('partie') ?? '')) { f.code.value = params.get('partie'); $('champ-code').hidden = true; }

function montrerEntree(message = '') {
  cles = null; avant = null;
  memoire.removeItem(CLE);
  $('jeu').hidden = true;
  $('entree').hidden = false;
  $('erreur').textContent = t(message);
}
const demander = () => (/^\d{4}$/.test(f.code.value) ? { t: 'langue', code: f.code.value } : null);
const envoyer = connexion(() => (cles ? { t: 'revenir', ...cles } : demander()), {
  langue: parler,
  joueur(d) { cles = d; memoire.setItem(CLE, JSON.stringify(d)); },
  erreur(m) { $('erreur').textContent = t(m); $('champ-code').hidden = false; },
  inconnue: () => montrerEntree(),
  retire: () => montrerEntree('Tu n\'es plus dans la partie. Tu peux revenir si tu veux.'),
  etat: dessiner,
});
traduirePage(t);
if (!cles) montrerEntree();
f.code.oninput = () => { const d = demander(); if (d) envoyer('langue', d); };
f.onsubmit = (ev) => {
  ev.preventDefault();
  reveillerSon();
  envoyer('rejoindre', { code: f.code.value, nom: f.nom.value, couleur: Number(f.couleur.value) });
};
document.addEventListener('pointerdown', reveillerSon);

const message = (gros, titre, texte) => h('div', { class: 'message' }, gros && h('span', { class: 'gros', 'aria-hidden': 'true' }, gros), h('h2', {}, titre), texte && h('p', {}, texte));

function dessiner(e) {
  parler(e.reglages.langue);
  const { moi, question: q, phase } = e;
  const enJeu = q && phase !== 'fin';
  const aMoi = phase === 'buzz' && e.main.id === moi.id;
  $('entree').hidden = true;
  $('jeu').hidden = false;
  $('jeu').style.setProperty('--ma', `var(--c${moi.couleur})`);
  zone($('haut'), [moi.nom, moi.couleur, moi.score, phase === 'salon'], () => [
    h('span', { class: 'jeton', style: couleur(moi.couleur) }, moi.nom),
    phase !== 'salon' && h('strong', {}, t.points(moi.score))]);
  zone($('enonce'), [enJeu, e.index], () => (enJeu ? [h('h1', { lang: q.langue }, q.texte), boutonEcouter(q, t)] : []));

  if (avant && (avant.phase !== phase || avant.index !== e.index)) {
    taire();
    if (aMoi) { navigator.vibrate?.([60, 40, 160]); sons.buzz(moi.id); }
    if (phase === 'reponse' && moi.gagne) navigator.vibrate?.(200);
  }
  avant = e;

  const z = $('zone');
  z.className = 'zone' + (aMoi ? ' pleine' : phase === 'reponse' ? (moi.gagne ? ' pleine juste' : ' neutre') : '');
  z.style.cssText = aMoi ? couleur(moi.couleur) : '';
  zone(z, [phase, e.index, e.main, e.equipes, moi.equipe, moi.bloque, moi.choix, phase === 'fin' && moi], () => contenu(e, aMoi));
}

function contenu({ moi, question: q, phase, equipes, main, reponse }, aMoi) {
  if (phase === 'salon') {
    if (!equipes.length) return message('🐝', t('C\'est bon, {nom} !', { nom: moi.nom }), t('Regarde le grand écran. La partie va commencer.'));
    return h('div', { class: 'touches' }, h('h2', { style: 'align-self:center;text-align:center' }, t('Choisis ton équipe')),
      equipes.map((nom, i) => h('button', { class: 'touche', style: couleur(i), 'aria-pressed': String(i === moi.equipe), onclick: () => envoyer('equipe', { equipe: i }) }, h('span', { class: `forme f${i}` }), t(nom))));
  }
  if (phase === 'fin') {
    const premier = moi.rang === 1 && moi.score > 0;
    const score = moi.rang <= 3 && moi.score ? t('{rang} avec {score}', { rang: t.rang(moi.rang), score: t.points(moi.score) }) : t.points(moi.score);
    return message(premier ? '🏆' : '🎉', premier ? t('Bravo, 1re place !') : t('Bien joué !'),
      equipes.length ? t('{equipe} : {score}.', { equipe: t(equipes[moi.equipe]), score }) : `${score}.`);
  }
  if (phase === 'reponse') return message(moi.gagne ? '👏' : null, moi.gagne ? t('Bonne réponse !') : t('La bonne réponse'), reponse.texte);
  if (phase === 'buzz') return aMoi ? message('🐝', t('À toi !'), t('Dis ta réponse à voix haute.')) : message(null, t('{nom} a buzzé', { nom: main.nom }), t('On écoute sa réponse.'));
  if (q.type === 'choix') {
    return h('div', { class: `touches${moi.choix !== null ? ' choisi' : ''}` }, q.choix.map((c, i) =>
      h('button', { class: 'touche', style: couleur(c.couleur ?? i), 'aria-pressed': String(moi.choix === i), onclick: () => envoyer('repondre', { choix: i }) },
        h('span', { class: `forme f${i}` }), c.texte, c.image && h('span', { class: 'ico', 'aria-hidden': 'true' }, c.image))));
  }
  if (moi.bloque) return message(null, t('Pas cette fois'), t('Les autres peuvent essayer.'));
  // « pointerdown » part dès que le doigt touche l'écran ; « click » sert au clavier et aux lecteurs d'écran.
  const buzz = () => envoyer('buzzer');
  return h('button', { class: 'buzzer', 'aria-label': t('Buzzer'), onpointerdown: buzz, onclick: (ev) => { if (ev.detail === 0) buzz(); } }, h('span', {}, 'BZZZ'));
}
