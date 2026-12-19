import { h, zone, oublierZones, couleur, connexion, reveillerSon, sons, jouerAir, arreterAir, lire, taire } from './commun.js';
import { LANGUES, choixLangue, langueAppareil, traducteur, traduirePage } from './langues.js';

const $ = (id) => document.getElementById(id);
const CLE = 'buzzy-animateur';
let cles = JSON.parse(localStorage.getItem(CLE) ?? 'null');
let infos, etat, avant, quiz = [], finChrono = null, lance = false;
let t = traducteur(langueAppareil()); // la langue de l'animateur : commandes et réglages
let tj = t;                           // la langue des joueurs : ce qu'ils lisent sur le grand écran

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
    $('porte-erreur').textContent = t(message);
    $('mdp').focus();
  },
  erreur(m) { $('porte-erreur').textContent = t(m); },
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
    if (tj.langue !== d.reglages.langue || !avant) { tj = traducteur(d.reglages.langue); $('scene').lang = $('etat').lang = tj.langue; oublierZones(); }
    ambiance();
    dessiner();
    localStorage.setItem('buzzy-langue-joueurs', d.reglages.langue);
    if (d.phase === 'salon') localStorage.setItem('buzzy-vitesse', d.reglages.vitesse);
  },
});
traduirePage(t);
choixLangue((l) => { t = traducteur(l); traduirePage(t); if (etat) { oublierZones(); dessiner(); } });
$('reprendre').hidden = !cles;
$('reprendre').onclick = () => { reveillerSon(); lance = true; envoyer('animer', cles); };
const creer = () => { reveillerSon(); lance = true; envoyer('creer', { motDePasse: sessionStorage.getItem('buzzy-mdp') ?? '', quiz: new URLSearchParams(location.search).get('quiz'), vitesse: Number(localStorage.getItem('buzzy-vitesse') ?? 90), langue: localStorage.getItem('buzzy-langue-joueurs') ?? t.langue }); };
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
// Seuls les noms d'équipe se traduisent : un joueur peut s'appeler « Rose ».
const nomDe = (l, dansPhrase) => (typeof l.id === 'number' ? l.nom : dansPhrase ? tj.enPhrase(l.nom) : tj(l.nom));
const suivante = () => envoyer('suivante', { index: etat.index });

function dessiner() {
  const e = etat, jeu = e.question && e.phase !== 'fin';
  zone($('etat'), [e.phase, e.index, e.ontRepondu, e.presents, e.reste !== null], () => [
    jeu && e.phase === 'ouverte' && e.question.type === 'choix'
      && h('span', {}, e.presents && e.ontRepondu === e.presents ? tj('Tout le monde a répondu') : tj('{n} sur {total} ont répondu', { n: e.ontRepondu, total: e.presents })),
    jeu && h('span', {}, tj('Question {n} sur {total}', { n: e.index + 1, total: e.total })),
    e.phase !== 'salon' && h('span', {}, tj('Code {code}', { code: e.code })),
    e.reste !== null && h('span', { class: 'chrono', id: 'chrono' }),
  ]);
  if (e.phase === 'salon') salon();
  else if (e.phase === 'fin') fin();
  else question();
  const lignes = e.phase === 'reponse' ? e.classement.slice(0, 8) : [];
  zone($('podium'), lignes, () => lignes.map((l) => jeton({ ...l, nom: nomDe(l) }, h('b', {}, String(l.score)))));
  commandes();
}

function salon() {
  const e = etat, r = e.reglages;
  zone($('scene'), ['salon', e.code], () => {
    const qr = h('div');
    qr.innerHTML = infos.qr;
    return h('div', { class: 'salon' },
      h('div', { class: 'entree' }, qr, h('p', { class: 'adresse' }, tj('ou {adresse}', { adresse: `${infos.adresse}/jouer` })), h('p', { class: 'code' }, e.code)),
      h('div', {},
        h('h1', {}, tj('Scanne le code pour jouer')),
        h('div', { class: 'arrivees', id: 'arrivees', 'aria-live': 'polite' }),
        h('div', { class: 'reglages', id: 'reglages' })));
  });
  zone($('arrivees'), e.joueurs, () => (e.joueurs.length
    ? e.joueurs.map((j) => jeton(j, h('button', { 'aria-label': t('Retirer {nom}', { nom: j.nom }), title: t('Retirer'), onclick: () => envoyer('retirer', { id: j.id }) }, '×')))
    : h('p', {}, tj('En attente des premiers joueurs…'))));
  const groupe = (nom, cle, options, ...suite) => h('fieldset', { class: 'reglage' }, h('legend', {}, t(nom)),
    options.map(([v, texte]) => h('button', { type: 'button', 'aria-pressed': String(r[cle] === v), onclick: () => envoyer('regler', { reglages: { [cle]: v } }) }, texte)), ...suite);
  const choisi = quiz.find((q) => q.id === e.quiz.id);
  const essayer = (v) => lire({ lecture: '', voix: infos.essais[e.quiz.langue][v] });
  const actif = $('reglages').contains(document.activeElement) ? document.activeElement : null; // à retrouver après le changement
  zone($('reglages'), [r, quiz, e.quiz, e.total], () => [
    h('div', { class: 'reglage' }, h('label', { class: 'nom', for: 'quiz' }, t('Quiz')),
      h('select', { id: 'quiz', onchange: (ev) => envoyer('quiz', { id: ev.target.value }) },
        !choisi && h('option', { value: '' }, t('Aucun quiz')),
        quiz.map((q) => h('option', { value: q.id, selected: q === choisi }, `${t.n(q.total, '{titre} ({n} question)', '{titre} ({n} questions)', { titre: q.titre })} · ${q.langue.toUpperCase()}`))),
      h('a', { class: 'lien', href: `/editeur#${e.quiz.id ?? ''}`, target: '_blank' }, t('Modifier les questions'))),
    groupe('Langue des joueurs', 'langue', Object.entries(LANGUES),
      choisi && choisi.langue !== r.langue && h('span', { class: 'note' }, t(choisi.langue === 'en' ? 'Ce quiz est écrit en anglais.' : 'Ce quiz est écrit en français.'))),
    groupe('On joue', 'equipes', [[0, t('Chacun pour soi')], ...[2, 3, 4].map((n) => [n, t('{n} équipes', { n })])]),
    groupe('Temps', 'chrono', [[0, t('Sans chrono')], [30, t('30 secondes')], [60, t('1 minute')]]),
    groupe('Lecture', 'voix', [[true, t('À voix haute')], [false, t('Sans voix')]],
      r.voix && infos.essais && [
        h('select', { id: 'vitesse', 'aria-label': t('Vitesse de lecture'), onchange: (ev) => { const v = Number(ev.target.value); envoyer('regler', { reglages: { vitesse: v } }); essayer(v); } },
          [[100, t('Vitesse normale')], [90, t('Un peu plus lent')], [80, t('Lent')]].map(([v, nom]) => h('option', { value: v, selected: v === r.vitesse }, nom))),
        h('button', { type: 'button', onclick: () => essayer(r.vitesse) }, t('Écouter'))]),
  ]);
  if (actif && !actif.isConnected) [...$('reglages').querySelectorAll('select, button, a')].find((x) => (actif.id ? x.id === actif.id : x.textContent === actif.textContent))?.focus();
}

function question() {
  const e = etat, q = e.question;
  zone($('scene'), ['question', e.index], () => h('div', { class: 'question' },
    h('h1', { lang: q.langue }, q.texte),
    h('div', { class: `corps${q.choix ? ' avec-choix' : ''}${q.image || q.photo ? '' : ' sans-image'}` },
      h('div', { class: `visuel${q.flou ? ' flou' : ''}`, id: 'visuel', 'aria-hidden': 'true' }, q.photo ? h('img', { src: `/images/${q.photo}`, alt: '' }) : q.image),
      q.choix && h('div', { class: 'liste-choix', id: 'liste', lang: q.langue }),
      h('div', { id: 'bandeau', 'aria-live': 'assertive' }))));
  $('visuel').classList.toggle('pause', e.phase === 'buzz');
  $('visuel').classList.toggle('fini', !!e.reponse);
  if (q.choix) zone($('liste'), [e.phase, e.votes], () => q.choix.map((c, i) =>
    h('div', { class: `choix${e.reponse ? (i === e.reponse.bonne ? ' bonne' : ' mauvaise') : ''}` },
      h('span', { class: `forme f${i}`, style: `color: var(--c${c.couleur ?? i})` }), c.texte,
      e.votes && h('span', { class: 'votes', lang: tj.langue }, tj.n(e.votes[i], '{n} réponse', '{n} réponses')),
      c.image && h('span', { class: 'ico', 'aria-hidden': 'true' }, c.image))));
  zone($('bandeau'), [e.phase, e.main, e.reponse], () => {
    if (e.phase === 'buzz') return h('div', { class: 'bandeau arrive', style: couleur(e.main.couleur) }, h('strong', {}, e.main.nom),
      e.reponse ? tj('Réponse : {reponse}', { reponse: e.reponse.texte }) : e.main.equipe ? tj('répond pour {equipe}', { equipe: tj.enPhrase(e.main.equipe) }) : tj('À toi de répondre !'));
    if (e.phase === 'reponse') return h('div', { class: 'bandeau reponse arrive' }, (!q.choix || !e.reponse.explication) ? h('strong', {}, e.reponse.texte) : h('span', { class: 'sr' }, `${e.reponse.texte}. `), e.reponse.explication);
  });
}

function fin() {
  const e = etat, tetes = e.classement.filter((l) => l.rang === 1 && l.score > 0);
  zone($('scene'), ['fin', e.classement], () => h('div', { class: 'fin' },
    h('h1', {}, !tetes.length ? tj('Merci d\'avoir joué !') : tetes.length === 1 ? tj('Bravo {nom} !', { nom: nomDe(tetes[0], true) }) : tj('Égalité, bravo !')),
    h('ol', { class: 'marches' }, e.classement.map((l) =>
      h('li', { class: l.rang === 1 ? 'premier' : '', style: couleur(l.couleur) }, h('b', {}, String(l.rang)), nomDe(l), h('b', {}, tj.points(l.score)))))));
}

function commandes() {
  const e = etat, vide = () => h('span', { class: 'vide' });
  zone($('commandes'), [e.phase, e.index, !!e.reponse, e.phase === 'salon' && e.joueurs.length > 0 && e.total > 0], () => {
    if (e.phase === 'salon') return [
      bouton(t('Télécommande'), '', () => $('tele').showModal()),
      h('a', { class: 'bouton', href: `/jouer?partie=${e.code}&essai`, target: '_blank', rel: 'noopener' }, t('Ouvrir un téléphone d\'essai')),
      vide(), bouton(t('Commencer'), '→', suivante, 'fort', !e.joueurs.length || !e.total)];
    if (e.phase === 'fin') return [vide(), bouton(t('Nouvelle série, mêmes joueurs'), '', () => envoyer('accueil'), 'fort')];
    const accueil = bouton(t('Accueil'), '', () => $('accueil').showModal());
    if (e.phase === 'ouverte') return [accueil,
      bouton(t('Relire'), 'L', lireQuestion),
      e.question.notes && bouton(t('Réécouter l\'air'), 'M', () => { taire(); jouerAir(e.question.notes); }),
      vide(), bouton(t('Donner la réponse'), '→', () => envoyer('reveler'), 'fort')];
    if (e.phase === 'buzz') return [accueil,
      !e.reponse && bouton(t('Voir la réponse'), 'R', () => envoyer('montrer')),
      vide(), bouton(t('Faux'), 'F', () => envoyer('juger', { juste: false }), 'faux'), bouton(t('Juste'), 'J', () => envoyer('juger', { juste: true }), 'juste')];
    return [accueil, vide(), bouton(e.index + 1 === e.total ? t('Voir le podium') : t('Question suivante'), '→', suivante, 'fort')];
  });
}

document.addEventListener('keydown', (ev) => {
  if (!etat || $('ecran').hidden || ev.repeat || ev.ctrlKey || ev.altKey || ev.metaKey || document.querySelector('dialog[open]') || ev.target.tagName === 'SELECT') return;
  const p = etat.phase, touche = ev.key.toLowerCase();
  if ((touche === 'arrowright' || touche === 'pagedown') && p === 'ouverte') envoyer('reveler');
  else if ((touche === 'arrowright' || touche === 'pagedown') && (p === 'salon' || p === 'reponse')) suivante();
  else if (p === 'buzz' && touche === 'j') envoyer('juger', { juste: true });
  else if (p === 'buzz' && touche === 'f') envoyer('juger', { juste: false });
  else if (p === 'buzz' && touche === 'r') envoyer('montrer');
  else if (p === 'ouverte' && touche === 'l') lireQuestion();
  else if (p === 'ouverte' && touche === 'm' && etat.question.notes) { taire(); jouerAir(etat.question.notes); }
  else return;
  ev.preventDefault();
});

setInterval(() => {
  const c = $('chrono');
  if (c && finChrono !== null) c.textContent = Math.max(0, Math.ceil((finChrono - performance.now()) / 1000));
}, 200);
