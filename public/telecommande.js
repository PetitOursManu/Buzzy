import { h, zone, couleur, connexion } from './commun.js';

const $ = (id) => document.getElementById(id);
const [code, jeton] = location.hash.slice(1).split('.');
const envoyer = connexion(() => ({ t: 'animer', telecommande: true, code, jeton }), {
  inconnue() { zone($('zone'), 'inconnue', () => h('p', { class: 'message' }, 'Cette partie n\'existe plus. Scanne à nouveau le code du grand écran.')); },
  etat: dessiner,
});
let sur = false; // deuxième appui demandé avant d'arrêter la série
const b = (texte, classe, action, desactive) => h('button', { class: `bouton ${classe}`, onclick: action, disabled: desactive }, texte);

function dessiner(e) {
  const enJeu = e.question && e.phase !== 'fin';
  $('etat').textContent = enJeu ? `${e.index + 1} sur ${e.total}` : `Code ${e.code}`;
  zone($('info'), [e.phase, e.index, e.main, e.joueurs.length, e.ontRepondu, e.presents], () => {
    if (!enJeu) return h('p', { style: 'font-size:1.3rem' }, e.phase === 'fin' ? 'La partie est finie.' : `${e.joueurs.length} joueur${e.joueurs.length > 1 ? 's' : ''} dans la partie.`);
    return h('div', { style: 'display:grid;gap:.8rem' },
      h('h1', { style: 'font-size:1.4rem;line-height:1.25' }, e.question.texte),
      h('p', { class: 'secret' }, 'Réponse attendue', h('strong', {}, e.secret)),
      e.phase === 'ouverte' && e.question.type === 'choix' && h('p', {}, `${e.ontRepondu} sur ${e.presents} ont répondu`),
      e.main && h('p', { class: 'jeton', style: `${couleur(e.main.couleur)};font-size:1.4rem;justify-content:center` }, `${e.main.nom} a buzzé`));
  });
  zone($('zone'), [e.phase, e.index, e.joueurs.length > 0, e.total > 0], () => {
    const suivante = () => envoyer('suivante', { index: e.index });
    if (e.phase === 'salon') return b('Commencer', 'fort', suivante, !e.joueurs.length || !e.total);
    if (e.phase === 'ouverte') return b('Donner la réponse', 'fort', () => envoyer('reveler'));
    if (e.phase === 'buzz') return [b('Juste', 'juste', () => envoyer('juger', { juste: true })), b('Faux', 'faux', () => envoyer('juger', { juste: false }))];
    if (e.phase === 'reponse') return b(e.index + 1 === e.total ? 'Voir le podium' : 'Question suivante', 'fort', suivante);
    return b('Nouvelle série, mêmes joueurs', 'fort', () => envoyer('accueil'));
  });
  zone($('pied'), [enJeu], () => (enJeu ? b('Revenir à l\'accueil', 'petit', (ev) => {
    if (sur) { envoyer('accueil'); sur = false; return; }
    sur = true;
    const bouton = ev.currentTarget;
    bouton.textContent = 'Arrêter la série ? Appuie encore';
    setTimeout(() => { sur = false; bouton.textContent = 'Revenir à l\'accueil'; }, 4000);
  }) : []));
}
