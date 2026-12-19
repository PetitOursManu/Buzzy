import { h, zone, couleur, connexion, reveillerSon, sons, jouerAir, arreterAir, lire, taire, points } from './commun.js';

const $ = (id) => document.getElementById(id);
const CLE = 'buzzy-animateur';
let cles = JSON.parse(localStorage.getItem(CLE) ?? 'null');
let infos, etat, avant, quiz = [], finChrono = null, lance = false;

const envoyer = connexion(() => (lance && cles ? { t: 'animer', ...cles } : null), {
  animateur(d) {
    infos = d;
    cles = { code: d.code, jeton: d.jeton };
    localStorage.setItem(CLE, JSON.stringify(cles));
    $('qr-tele').innerHTML = d.qrTelecommande; // SVG fabriqué par notre serveur
    $('depart').hidden = true;
    $('ecran').hidden = false;
  },
  quiz(d) { quiz = d; if (etat) dessiner(); },
  porte(message) { // mot de passe demandé aux animateurs
    $('depart-choix').hidden = true;
    $('porte').hidden = false;
    $('porte-erreur').textContent = message;
    $('mdp').focus();
  },
  erreur(m) { $('porte-erreur').textContent = m; },
  inconnue() {
    localStorage.removeItem(CLE);
    cles = null; lance = false;
    $('reprendre').hidden = true;
    $('depart').hidden = false;
    $('ecran').hidden = true;
  },
  etat(d) {
    avant = etat; etat = d;
    finChrono = d.reste === null ? null : performance.now() + d.reste;
    ambiance();
    dessiner();
    if (d.phase === 'salon') localStorage.setItem('buzzy-timbre', d.reglages.timbre);
  },
});
$('reprendre').hidden = !cles;
$('reprendre').onclick = () => { reveillerSon(); lance = true; envoyer('animer', cles); };
const creer = () => { reveillerSon(); lance = true; envoyer('creer', { motDePasse: sessionStorage.getItem('buzzy-mdp') ?? '', quiz: new URLSearchParams(location.search).get('quiz'), timbre: Number(localStorage.getItem('buzzy-timbre') ?? 0) }); };
$('creer').onclick = creer;
$('porte').onsubmit = (ev) => { ev.preventDefault(); sessionStorage.setItem('buzzy-mdp', $('mdp').value); creer(); };
document.addEventListener('pointerdown', reveillerSon);

// ---------- sons et voix, au moment où l'état change ----------
function lireQuestion() {
  const { question: q, index } = etat;
  arreterAir();
  lire(q, () => { if (q.notes && etat.index === index && etat.phase === 'ouverte') jouerAir(q.notes); });
}
function ambiance() {
  if (!avant || (etat.phase === avant.phase && etat.index === avant.index)) return;
  if (etat.phase === 'ouverte' && etat.index !== avant.index) {
    if (etat.reglages.voix) lireQuestion();
    else if (etat.question.notes) jouerAir(etat.question.notes);
    return;
  }
  taire();
  arreterAir();
  if (etat.phase === 'buzz') sons.buzz(etat.main.id);
  else if (etat.phase === 'ouverte') sons.faux();
  else if (etat.phase === 'reponse') (etat.gagnants.length ? sons.juste : sons.faux)();
  else if (etat.phase === 'fin') sons.juste();
}

// ---------- affichage ----------
const jeton = (j, ...suite) => h('span', { class: `jeton${j.present === false ? ' absent' : ''}`, style: couleur(j.couleur) }, j.nom, ...suite);
const bouton = (texte, touche, action, classe = '', desactive = false) =>
  h('button', { class: `bouton ${classe}`, onclick: action, disabled: desactive }, texte, touche && h('kbd', { 'aria-hidden': 'true' }, touche));
$('oui-accueil').onclick = () => envoyer('accueil');
const enPhrase = (nom) => nom.replace(/^Les /, 'les ');
const suivante = () => envoyer('suivante', { index: etat.index });

function dessiner() {
  const e = etat, jeu = e.question && e.phase !== 'fin';
  zone($('etat'), [e.phase, e.index, e.ontRepondu, e.presents, e.reste !== null], () => [
    jeu && e.phase === 'ouverte' && e.question.type === 'choix'
      && h('span', {}, e.presents && e.ontRepondu === e.presents ? 'Tout le monde a répondu' : `${e.ontRepondu} sur ${e.presents} ont répondu`),
    jeu && h('span', {}, `Question ${e.index + 1} sur ${e.total}`),
    e.phase !== 'salon' && h('span', {}, `Code ${e.code}`),
    e.reste !== null && h('span', { class: 'chrono', id: 'chrono' }),
  ]);
  if (e.phase === 'salon') salon();
  else if (e.phase === 'fin') fin();
  else question();
  const lignes = e.phase === 'reponse' ? e.classement.slice(0, 8) : [];
  zone($('podium'), lignes, () => lignes.map((l) => jeton(l, h('b', {}, String(l.score)))));
  commandes();
}

function salon() {
  const e = etat, r = e.reglages;
  zone($('scene'), ['salon', e.code], () => {
    const qr = h('div');
    qr.innerHTML = infos.qr;
    return h('div', { class: 'salon' },
      h('div', { class: 'entree' }, qr, h('p', { class: 'adresse' }, `ou ${infos.adresse}/jouer`), h('p', { class: 'code' }, e.code)),
      h('div', {},
        h('h1', {}, 'Scanne le code pour jouer'),
        h('div', { class: 'arrivees', id: 'arrivees', 'aria-live': 'polite' }),
        h('div', { class: 'reglages', id: 'reglages' })));
  });
  zone($('arrivees'), e.joueurs, () => (e.joueurs.length
    ? e.joueurs.map((j) => jeton(j, h('button', { 'aria-label': `Retirer ${j.nom}`, title: 'Retirer', onclick: () => envoyer('retirer', { id: j.id }) }, '×')))
    : h('p', {}, 'En attente des premiers joueurs…')));
  const groupe = (nom, cle, options) => h('fieldset', { class: 'reglage' }, h('legend', {}, nom),
    options.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(r[cle] === v), onclick: () => envoyer('regler', { reglages: { [cle]: v } }) }, t)));
  const choisi = quiz.find((q) => q.id === e.quiz.id);
  zone($('reglages'), [r, quiz, e.quiz, e.total], () => [
    h('div', { class: 'reglage' }, h('label', { class: 'nom', for: 'quiz' }, 'Quiz'),
      h('select', { id: 'quiz', onchange: (ev) => envoyer('quiz', { id: ev.target.value }) },
        !choisi && h('option', { value: '' }, 'Aucun quiz'),
        quiz.map((q) => h('option', { value: q.id, selected: q === choisi }, `${q.titre} (${q.total} question${q.total > 1 ? 's' : ''})`))),
      h('a', { class: 'lien', href: `/editeur#${e.quiz.id ?? ''}`, target: '_blank' }, 'Modifier les questions')),
    groupe('On joue', 'equipes', [[0, 'Chacun pour soi'], [2, '2 équipes'], [3, '3 équipes'], [4, '4 équipes']]),
    groupe('Temps', 'chrono', [[0, 'Sans chrono'], [30, '30 secondes'], [60, '1 minute']]),
    groupe('Lecture', 'voix', [[true, 'À voix haute'], [false, 'Sans voix']]),
    r.voix && infos.voix.length > 1 && h('div', { class: 'reglage' }, h('label', { class: 'nom', for: 'timbre' }, 'Voix'),
      h('select', { id: 'timbre', onchange: (ev) => { const v = infos.voix.find((x) => x.id === Number(ev.target.value)); envoyer('regler', { reglages: { timbre: v.id } }); lire({ lecture: '', voix: v.essai }); } },
        infos.voix.map((v) => h('option', { value: v.id, selected: v.id === r.timbre }, v.nom))),
      h('button', { type: 'button', onclick: () => lire({ lecture: '', voix: (infos.voix.find((x) => x.id === r.timbre) ?? infos.voix[0]).essai }) }, 'Écouter')),
  ]);
}

function question() {
  const e = etat, q = e.question;
  zone($('scene'), ['question', e.index], () => h('div', { class: 'question' },
    h('h1', {}, q.texte),
    h('div', { class: `corps${q.choix ? ' avec-choix' : ''}${q.image || q.photo ? '' : ' sans-image'}` },
      h('div', { class: `visuel${q.flou ? ' flou' : ''}`, id: 'visuel', 'aria-hidden': 'true' }, q.photo ? h('img', { src: `/images/${q.photo}`, alt: '' }) : q.image),
      q.choix && h('div', { class: 'liste-choix', id: 'liste' }),
      h('div', { id: 'bandeau', 'aria-live': 'assertive' }))));
  $('visuel').classList.toggle('pause', e.phase === 'buzz');
  $('visuel').classList.toggle('fini', !!e.reponse);
  if (q.choix) zone($('liste'), [e.phase, e.votes], () => q.choix.map((c, i) =>
    h('div', { class: `choix${e.reponse ? (i === e.reponse.bonne ? ' bonne' : ' mauvaise') : ''}` },
      h('span', { class: `forme f${i}`, style: `color: var(--c${c.couleur ?? i})` }), c.texte,
      e.votes && h('span', { class: 'votes' }, `${e.votes[i]} réponse${e.votes[i] > 1 ? 's' : ''}`),
      c.image && h('span', { class: 'ico', 'aria-hidden': 'true' }, c.image))));
  zone($('bandeau'), [e.phase, e.main, e.reponse], () => {
    if (e.phase === 'buzz') return h('div', { class: 'bandeau arrive', style: couleur(e.main.couleur) }, h('strong', {}, e.main.nom),
      e.reponse ? `Réponse : ${e.reponse.texte}` : e.main.equipe ? `répond pour ${enPhrase(e.main.equipe)}` : 'À toi de répondre !');
    if (e.phase === 'reponse') return h('div', { class: 'bandeau reponse arrive' }, (!q.choix || !e.reponse.explication) ? h('strong', {}, e.reponse.texte) : h('span', { class: 'sr' }, `${e.reponse.texte}. `), e.reponse.explication);
  });
}

function fin() {
  const e = etat, tetes = e.classement.filter((l) => l.rang === 1 && l.score > 0);
  zone($('scene'), ['fin', e.classement], () => h('div', { class: 'fin' },
    h('h1', {}, !tetes.length ? 'Merci d\'avoir joué !' : tetes.length === 1 ? `Bravo ${enPhrase(tetes[0].nom)} !` : 'Égalité, bravo !'),
    h('ol', { class: 'marches' }, e.classement.map((l) =>
      h('li', { class: l.rang === 1 ? 'premier' : '', style: couleur(l.couleur) }, h('b', {}, String(l.rang)), l.nom, h('b', {}, points(l.score)))))));
}

function commandes() {
  const e = etat, vide = () => h('span', { class: 'vide' });
  zone($('commandes'), [e.phase, e.index, !!e.reponse, e.phase === 'salon' && e.joueurs.length > 0 && e.total > 0], () => {
    if (e.phase === 'salon') return [
      bouton('Télécommande', '', () => $('tele').showModal()),
      h('a', { class: 'bouton', href: `/jouer?partie=${e.code}&essai`, target: '_blank', rel: 'noopener' }, 'Ouvrir un téléphone d\'essai'),
      vide(), bouton('Commencer', '→', suivante, 'fort', !e.joueurs.length || !e.total)];
    if (e.phase === 'fin') return [vide(), bouton('Nouvelle série, mêmes joueurs', '', () => envoyer('accueil'), 'fort')];
    const accueil = bouton('Accueil', '', () => $('accueil').showModal());
    if (e.phase === 'ouverte') return [accueil,
      bouton('Relire', 'L', lireQuestion),
      e.question.notes && bouton('Réécouter l\'air', 'M', () => { taire(); jouerAir(e.question.notes); }),
      vide(), bouton('Donner la réponse', '→', () => envoyer('reveler'), 'fort')];
    if (e.phase === 'buzz') return [accueil,
      !e.reponse && bouton('Voir la réponse', 'R', () => envoyer('montrer')),
      vide(), bouton('Faux', 'F', () => envoyer('juger', { juste: false }), 'faux'), bouton('Juste', 'J', () => envoyer('juger', { juste: true }), 'juste')];
    return [accueil, vide(), bouton(e.index + 1 === e.total ? 'Voir le podium' : 'Question suivante', '→', suivante, 'fort')];
  });
}

document.addEventListener('keydown', (ev) => {
  if (!etat || $('ecran').hidden || ev.repeat || ev.ctrlKey || ev.altKey || ev.metaKey || document.querySelector('dialog[open]') || ev.target.tagName === 'SELECT') return;
  const p = etat.phase, t = ev.key.toLowerCase();
  if ((t === 'arrowright' || t === 'pagedown') && p === 'ouverte') envoyer('reveler');
  else if ((t === 'arrowright' || t === 'pagedown') && (p === 'salon' || p === 'reponse')) suivante();
  else if (p === 'buzz' && t === 'j') envoyer('juger', { juste: true });
  else if (p === 'buzz' && t === 'f') envoyer('juger', { juste: false });
  else if (p === 'buzz' && t === 'r') envoyer('montrer');
  else if (p === 'ouverte' && t === 'l') lireQuestion();
  else if (p === 'ouverte' && t === 'm' && etat.question.notes) { taire(); jouerAir(etat.question.notes); }
  else return;
  ev.preventDefault();
});

setInterval(() => {
  const c = $('chrono');
  if (c && finChrono !== null) c.textContent = Math.max(0, Math.ceil((finChrono - performance.now()) / 1000));
}, 200);
