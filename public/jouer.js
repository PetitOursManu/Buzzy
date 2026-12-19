import { h, zone, couleur, connexion, reveillerSon, sons, taire, boutonEcouter, points, rang } from './commun.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
// « essai » : chaque onglet est un joueur différent, pour tester sur un seul ordinateur.
const memoire = params.has('essai') ? sessionStorage : localStorage;
const CLE = 'buzzy-joueur';
const NOMS = ['Rouge', 'Bleu', 'Vert', 'Violet', 'Rose', 'Turquoise', 'Marron', 'Gris'];
const f = $('formulaire');
let cles = JSON.parse(memoire.getItem(CLE) ?? 'null');
let avant = null;
if (cles && params.get('partie') && params.get('partie') !== cles.code) cles = null;

const tirage = Math.floor(Math.random() * NOMS.length);
$('couleurs').append(...NOMS.map((nom, i) => h('label', { style: couleur(i) }, h('input', { type: 'radio', name: 'couleur', value: i, checked: i === tirage, 'aria-label': nom }))));
if (/^\d{4}$/.test(params.get('partie') ?? '')) { f.code.value = params.get('partie'); $('champ-code').hidden = true; }

function montrerEntree(message = '') {
  cles = null; avant = null;
  memoire.removeItem(CLE);
  $('jeu').hidden = true;
  $('entree').hidden = false;
  $('erreur').textContent = message;
}
const envoyer = connexion(() => (cles ? { t: 'revenir', ...cles } : null), {
  joueur(d) { cles = d; memoire.setItem(CLE, JSON.stringify(d)); },
  erreur(m) { $('erreur').textContent = m; $('champ-code').hidden = false; },
  inconnue: () => montrerEntree(),
  retire: () => montrerEntree('Tu n\'es plus dans la partie. Tu peux revenir si tu veux.'),
  etat: dessiner,
});
if (!cles) montrerEntree();
f.onsubmit = (ev) => {
  ev.preventDefault();
  reveillerSon();
  envoyer('rejoindre', { code: f.code.value, nom: f.nom.value, couleur: Number(f.couleur.value) });
};
document.addEventListener('pointerdown', reveillerSon);

const message = (gros, titre, texte) => h('div', { class: 'message' }, gros && h('span', { class: 'gros', 'aria-hidden': 'true' }, gros), h('h2', {}, titre), texte && h('p', {}, texte));

function dessiner(e) {
  const { moi, question: q, phase } = e;
  const enJeu = q && phase !== 'fin';
  const aMoi = phase === 'buzz' && e.main.id === moi.id;
  $('entree').hidden = true;
  $('jeu').hidden = false;
  $('jeu').style.setProperty('--ma', `var(--c${moi.couleur})`);
  zone($('haut'), [moi.nom, moi.couleur, moi.score, phase === 'salon'], () => [
    h('span', { class: 'jeton', style: couleur(moi.couleur) }, moi.nom),
    phase !== 'salon' && h('strong', {}, points(moi.score))]);
  zone($('enonce'), [enJeu, e.index], () => (enJeu ? [h('h1', {}, q.texte), boutonEcouter(q)] : []));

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
    if (!equipes.length) return message('🐝', `C'est bon, ${moi.nom} !`, 'Regarde le grand écran. La partie va commencer.');
    return h('div', { class: 'touches' }, h('h2', { style: 'align-self:center;text-align:center' }, 'Choisis ton équipe'),
      equipes.map((nom, i) => h('button', { class: 'touche', style: couleur(i), 'aria-pressed': String(i === moi.equipe), onclick: () => envoyer('equipe', { equipe: i }) }, h('span', { class: `forme f${i}` }), nom)));
  }
  if (phase === 'fin') {
    const premier = moi.rang === 1 && moi.score > 0;
    return message(premier ? '🏆' : '🎉', premier ? 'Bravo, 1re place !' : 'Bien joué !',
      `${equipes.length ? `${equipes[moi.equipe]} : ` : ''}${moi.rang <= 3 && moi.score ? `${rang(moi.rang)} avec ` : ''}${points(moi.score)}.`);
  }
  if (phase === 'reponse') return message(moi.gagne ? '👏' : null, moi.gagne ? 'Bonne réponse !' : 'La bonne réponse', reponse.texte);
  if (phase === 'buzz') return aMoi ? message('🐝', 'À toi !', 'Dis ta réponse à voix haute.') : message(null, `${main.nom} a buzzé`, 'On écoute sa réponse.');
  if (q.type === 'choix') {
    return h('div', { class: `touches${moi.choix !== null ? ' choisi' : ''}` }, q.choix.map((c, i) =>
      h('button', { class: 'touche', style: couleur(c.couleur ?? i), 'aria-pressed': String(moi.choix === i), onclick: () => envoyer('repondre', { choix: i }) },
        h('span', { class: `forme f${i}` }), c.texte, c.image && h('span', { class: 'ico', 'aria-hidden': 'true' }, c.image))));
  }
  if (moi.bloque) return message(null, 'Pas cette fois', 'Les autres peuvent essayer.');
  // « pointerdown » part dès que le doigt touche l'écran ; « click » sert au clavier et aux lecteurs d'écran.
  const buzz = () => envoyer('buzzer');
  return h('button', { class: 'buzzer', 'aria-label': 'Buzzer', onpointerdown: buzz, onclick: (ev) => { if (ev.detail === 0) buzz(); } }, h('span', {}, 'BZZZ'));
}
