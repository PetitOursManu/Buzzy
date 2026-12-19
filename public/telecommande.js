import { h, zone, oublierZones, couleur, connexion } from './commun.js';
import { choixLangue, langueAppareil, traducteur, traduirePage } from './langues.js';

const $ = (id) => document.getElementById(id);
let t = traducteur(langueAppareil()), dernier = null;
const [code, jeton] = location.hash.slice(1).split('.');
const envoyer = connexion(() => ({ t: 'animer', telecommande: true, code, jeton }), {
  inconnue() { zone($('zone'), 'inconnue', () => h('p', { class: 'message' }, t('Cette partie n\'existe plus. Scanne à nouveau le code du grand écran.'))); },
  etat: dessiner,
});
traduirePage(t);
choixLangue((l) => { t = traducteur(l); traduirePage(t); oublierZones(); if (dernier) dessiner(dernier); });
let sur = false; // deuxième appui demandé avant d'arrêter la série
const b = (texte, classe, action, desactive) => h('button', { class: `bouton ${classe}`, onclick: action, disabled: desactive }, texte);

function dessiner(e) {
  dernier = e;
  const enJeu = e.question && e.phase !== 'fin';
  $('etat').textContent = enJeu ? t('{n} sur {total}', { n: e.index + 1, total: e.total }) : t('Code {code}', { code: e.code });
  zone($('info'), [e.phase, e.index, e.main, e.joueurs.length, e.ontRepondu, e.presents], () => {
    if (!enJeu) return h('p', { style: 'font-size:1.3rem' }, e.phase === 'fin' ? t('La partie est finie.') : t.n(e.joueurs.length, '{n} joueur dans la partie.', '{n} joueurs dans la partie.'));
    return h('div', { style: 'display:grid;gap:.8rem' },
      h('h1', { style: 'font-size:1.4rem;line-height:1.25' }, e.question.texte),
      h('p', { class: 'secret' }, t('Réponse attendue'), h('strong', {}, e.secret)),
      e.phase === 'ouverte' && e.question.type === 'choix' && h('p', {}, t('{n} sur {total} ont répondu', { n: e.ontRepondu, total: e.presents })),
      e.main && h('p', { class: 'jeton', style: `${couleur(e.main.couleur)};font-size:1.4rem;justify-content:center` }, t('{nom} a buzzé', { nom: e.main.nom })));
  });
  zone($('zone'), [e.phase, e.index, e.joueurs.length > 0, e.total > 0], () => {
    const suivante = () => envoyer('suivante', { index: e.index });
    if (e.phase === 'salon') return b(t('Commencer'), 'fort', suivante, !e.joueurs.length || !e.total);
    if (e.phase === 'ouverte') return b(t('Donner la réponse'), 'fort', () => envoyer('reveler'));
    if (e.phase === 'buzz') return [b(t('Juste'), 'juste', () => envoyer('juger', { juste: true })), b(t('Faux'), 'faux', () => envoyer('juger', { juste: false }))];
    if (e.phase === 'reponse') return b(e.index + 1 === e.total ? t('Voir le podium') : t('Question suivante'), 'fort', suivante);
    return b(t('Nouvelle série, mêmes joueurs'), 'fort', () => envoyer('accueil'));
  });
  zone($('pied'), [enJeu], () => (enJeu ? b(t('Revenir à l\'accueil'), 'petit', (ev) => {
    if (sur) { envoyer('accueil'); sur = false; return; }
    sur = true;
    const bouton = ev.currentTarget;
    bouton.textContent = t('Arrêter la série ? Appuie encore');
    setTimeout(() => { sur = false; bouton.textContent = t('Revenir à l\'accueil'); }, 4000);
  }) : []));
}
