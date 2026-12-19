// Français et anglais. Le texte français sert de clé ; sa traduction est dans EN.
// Deux langues vivent côte à côte : celle de l'animateur (son navigateur) et celle des joueurs (la partie).
export const LANGUES = { fr: 'Français', en: 'English' };

export const EN = {
  // pages
  'Buzzy : grand écran': 'Buzzy: big screen',
  'Buzzy : je joue': 'Buzzy: play',
  'Buzzy : télécommande': 'Buzzy: remote',
  'Buzzy : mes questions': 'Buzzy: my questions',
  'Le quiz où chaque téléphone devient un buzzer.': 'The quiz that turns every phone into a buzzer.',
  'Je joue': 'Play',
  'J\'anime une partie': 'Host a game',
  'Je prépare les questions': 'Write questions',
  'Langue': 'Language',
  'Connexion perdue. On réessaie…': 'Connection lost. Trying again…',
  'Écouter la question': 'Listen to the question',

  // animateur
  'Mets cette page sur le grand écran. Les joueurs la rejoindront avec leur téléphone.': 'Put this page on the big screen. Players will join with their phones.',
  'Reprendre la partie': 'Resume the game',
  'Créer une partie': 'Create a game',
  'Mot de passe des animateurs': 'Host password',
  'Classement': 'Ranking',
  'Commandes de l\'animateur': 'Host controls',
  'Télécommande': 'Remote',
  'Scanne ce code avec ton téléphone : la réponse s\'y affiche en secret. Ne le montre pas aux joueurs.': 'Scan this code with your own phone: it shows you the answer in secret. Don\'t let the players see it.',
  'Fermer': 'Close',
  'Revenir à l\'accueil ?': 'Back to the lobby?',
  'Cette série s\'arrête et les scores repartent à zéro. Les joueurs restent dans la partie.': 'This round stops and scores go back to zero. Players stay in the game.',
  'Continuer la série': 'Keep playing',
  'Revenir à l\'accueil': 'Back to the lobby',
  'Retirer {nom}': 'Remove {nom}',
  'Retirer': 'Remove',
  'Quiz': 'Quiz',
  'Aucun quiz': 'No quiz',
  '{titre} ({n} question)': '{titre} ({n} question)',
  '{titre} ({n} questions)': '{titre} ({n} questions)',
  'Modifier les questions': 'Edit questions',
  'Ce quiz est écrit en français.': 'This quiz is written in French.',
  'Ce quiz est écrit en anglais.': 'This quiz is written in English.',
  'Langue des joueurs': 'Players\' language',
  'On joue': 'Play as',
  'Chacun pour soi': 'Individuals',
  '{n} équipes': '{n} teams',
  'Temps': 'Time',
  'Sans chrono': 'No timer',
  '30 secondes': '30 seconds',
  '1 minute': '1 minute',
  'Lecture': 'Reading',
  'À voix haute': 'Aloud',
  'Sans voix': 'No voice',
  'Vitesse de lecture': 'Reading speed',
  'Vitesse normale': 'Normal speed',
  'Un peu plus lent': 'A little slower',
  'Lent': 'Slow',
  'Écouter': 'Listen',
  'Ouvrir un téléphone d\'essai': 'Open a test phone',
  'Commencer': 'Start',
  'Nouvelle série, mêmes joueurs': 'New round, same players',
  'Accueil': 'Lobby',
  'Relire': 'Read again',
  'Réécouter l\'air': 'Play the tune again',
  'Donner la réponse': 'Show the answer',
  'Voir la réponse': 'See the answer',
  'Faux': 'Wrong',
  'Juste': 'Correct',
  'Voir le podium': 'See the podium',
  'Question suivante': 'Next question',

  // grand écran, côté joueurs
  'Tout le monde a répondu': 'Everyone has answered',
  '{n} sur {total} ont répondu': '{n} of {total} answered',
  'Question {n} sur {total}': 'Question {n} of {total}',
  'Code {code}': 'Code {code}',
  'ou {adresse}': 'or {adresse}',
  'Scanne le code pour jouer': 'Scan the code to play',
  'En attente des premiers joueurs…': 'Waiting for the first players…',
  '{n} réponse': '{n} answer',
  '{n} réponses': '{n} answers',
  'Réponse : {reponse}': 'Answer: {reponse}',
  'répond pour {equipe}': 'answers for {equipe}',
  'À toi de répondre !': 'Your turn to answer!',
  'Merci d\'avoir joué !': 'Thanks for playing!',
  'Bravo {nom} !': 'Well done, {nom}!',
  'Égalité, bravo !': 'It\'s a tie, well done!',
  '{n} point': '{n} point',
  '{n} points': '{n} points',
  'Les Rouges': 'The Reds',
  'Les Bleus': 'The Blues',
  'Les Verts': 'The Greens',
  'Les Violets': 'The Purples',

  // téléphone
  'Le code du grand écran': 'The code on the big screen',
  'Mon prénom': 'My first name',
  'Ma couleur': 'My colour',
  'Rouge': 'Red', 'Bleu': 'Blue', 'Vert': 'Green', 'Violet': 'Purple', 'Rose': 'Pink', 'Turquoise': 'Teal', 'Marron': 'Brown', 'Gris': 'Grey',
  'Tu n\'es plus dans la partie. Tu peux revenir si tu veux.': 'You are no longer in the game. You can join again if you want.',
  'C\'est bon, {nom} !': 'You\'re in, {nom}!',
  'Regarde le grand écran. La partie va commencer.': 'Look at the big screen. The game is about to start.',
  'Choisis ton équipe': 'Choose your team',
  'Bravo, 1re place !': 'Well done, 1st place!',
  'Bien joué !': 'Good game!',
  '{equipe} : {score}.': '{equipe}: {score}.',
  '{rang} avec {score}': '{rang} with {score}',
  'Bonne réponse !': 'Correct!',
  'La bonne réponse': 'The correct answer',
  'À toi !': 'Your turn!',
  'Dis ta réponse à voix haute.': 'Say your answer out loud.',
  '{nom} a buzzé': '{nom} buzzed',
  'On écoute sa réponse.': 'Let\'s hear the answer.',
  'Pas cette fois': 'Not this time',
  'Les autres peuvent essayer.': 'The others can try.',
  'Buzzer': 'Buzzer',

  // télécommande
  'Cette partie n\'existe plus. Scanne à nouveau le code du grand écran.': 'This game no longer exists. Scan the code on the big screen again.',
  '{n} sur {total}': '{n} of {total}',
  'La partie est finie.': 'The game is over.',
  '{n} joueur dans la partie.': '{n} player in the game.',
  '{n} joueurs dans la partie.': '{n} players in the game.',
  'Réponse attendue': 'Expected answer',
  'Arrêter la série ? Appuie encore': 'Stop this round? Press again',

  // éditeur
  'Mes questions': 'My questions',
  'Mot de passe': 'Password',
  'Entrer': 'Enter',
  'Quiz à modifier': 'Quiz to edit',
  'Nouveau quiz': 'New quiz',
  'Dupliquer': 'Duplicate',
  'Supprimer': 'Delete',
  'Jouer ce quiz': 'Play this quiz',
  'Liste des questions': 'Question list',
  'Nom du quiz': 'Quiz name',
  'Langue du quiz': 'Quiz language',
  'Ajouter une question': 'Add a question',
  'Question ouverte': 'Open question',
  'Supprimer ce quiz ?': 'Delete this quiz?',
  '« {titre} » et toutes ses questions seront supprimés pour de bon.': '“{titre}” and all its questions will be deleted for good.',
  'Garder le quiz': 'Keep the quiz',
  'Modifié ailleurs': 'Changed elsewhere',
  'Ce quiz a été changé dans une autre fenêtre. Recharge la page pour voir la dernière version. Ta dernière modification ici ne sera pas gardée.': 'This quiz was changed in another window. Reload the page to see the latest version. Your last change here will not be kept.',
  'Recharger': 'Reload',
  'Rester ici': 'Stay here',
  'Choisir un dessin': 'Choose a picture',
  'Un autre emoji (touches Windows et point)': 'Another emoji (Windows key and full stop)',
  'Utiliser': 'Use',
  'Vrai ou faux': 'True or false',
  'Choix': 'Choice',
  'Travail et sécurité': 'Work and safety',
  'Cuisine': 'Cooking',
  'Vie de tous les jours': 'Everyday life',
  'Nature et animaux': 'Nature and animals',
  'Loisirs et fêtes': 'Leisure and celebrations',
  'Personnes et signes': 'People and signs',
  'Le serveur ne répond pas.': 'The server is not responding.',
  'Enregistrement…': 'Saving…',
  'Enregistré': 'Saved',
  'Pas enregistré : {erreur}': 'Not saved: {erreur}',
  'Entre le mot de passe pour modifier les questions.': 'Enter the password to edit questions.',
  '{titre} (copie)': '{titre} (copy)',
  'Écris la question.': 'Write the question.',
  'Écris la réponse attendue.': 'Write the expected answer.',
  'Écris au moins deux réponses.': 'Write at least two answers.',
  'Coche la bonne réponse.': 'Tick the correct answer.',
  '{manque} En attendant, elle ne sera pas posée.': '{manque} Until then, this question will not be asked.',
  'Question supprimée.': 'Question deleted.',
  'Annuler': 'Undo',
  'Question sans texte': 'Question without text',
  'À compléter': 'Incomplete',
  'Ajoute une première question avec les boutons de la liste.': 'Add a first question with the buttons in the list.',
  'Crée un quiz pour commencer.': 'Create a quiz to get started.',
  '👍 Vrai': '👍 True',
  '👎 Faux': '👎 False',
  'La réponse attendue': 'The expected answer',
  'Seul l\'animateur la voit, jusqu\'à la fin de la question.': 'Only the host sees it, until the question ends.',
  'Les réponses': 'The answers',
  'Coche la bonne. Une case vide n\'est pas affichée.': 'Tick the correct one. Empty boxes are not shown.',
  'La réponse {n} est la bonne': 'Answer {n} is correct',
  'Réponse {n}': 'Answer {n}',
  'Image de la réponse {n}': 'Picture for answer {n}',
  'Choisir une image': 'Choose a picture',
  'Enlever la réponse {n}': 'Remove answer {n}',
  'Enlever': 'Remove',
  'Ajouter une réponse': 'Add an answer',
  'Envoi de la photo…': 'Uploading the photo…',
  'L\'image sur le grand écran': 'The picture on the big screen',
  'Photo choisie': 'Chosen photo',
  'Aucune': 'None',
  'Mettre une photo': 'Use a photo',
  'Image floue au début, de plus en plus nette': 'Blurred at first, then clearer and clearer',
  'Un air est joué avec cette question': 'A tune plays with this question',
  'Écouter l\'air': 'Play the tune',
  'Enlever l\'air': 'Remove the tune',
  'L\'explication (facultatif)': 'The explanation (optional)',
  'Une phrase courte, affichée avec la bonne réponse.': 'A short sentence, shown with the correct answer.',
  'Question {n}': 'Question {n}',
  'Monter la question': 'Move the question up',
  'Monter': 'Move up',
  'Descendre la question': 'Move the question down',
  'Descendre': 'Move down',
  'Comment on répond': 'How to answer',
  'La question': 'The question',
  'Une phrase courte, avec des mots simples.': 'A short sentence, in simple words.',
  'Cette photo ne s\'ouvre pas. Essaie avec un fichier JPG ou PNG.': 'This photo can\'t be opened. Try a JPG or PNG file.',

  // messages du serveur
  'Écris ton prénom.': 'Write your first name.',
  'La partie est complète.': 'The game is full.',
  'Ce code n\'existe pas. Regarde bien le grand écran.': 'This code doesn\'t exist. Check the big screen.',
  'Trop d\'essais. Attends une minute.': 'Too many attempts. Wait a minute.',
  'Ce n\'est pas le bon mot de passe.': 'That\'s not the right password.',
  'Il y a trop de parties en cours. Réessaie plus tard.': 'Too many games are running. Try again later.',
  'Mot de passe demandé.': 'Password required.',
  'Accès refusé.': 'Access denied.',
  'Les questions se modifient depuis l\'ordinateur qui fait tourner Buzzy.': 'Questions can only be edited on the computer running Buzzy.',
  'C\'est trop lourd.': 'That\'s too large.',
  'Demande illisible.': 'Unreadable request.',
  'Ce fichier n\'est pas une image.': 'This file is not a picture.',
  'Introuvable.': 'Not found.',
  'Erreur du serveur.': 'Server error.',
  'Il y a trop de quiz. Supprimes-en un d\'abord.': 'There are too many quizzes. Delete one first.',
  'Ce quiz n\'existe plus.': 'This quiz no longer exists.',
  'Ce quiz a été modifié ailleurs.': 'This quiz was changed elsewhere.',
  'Un quiz peut contenir 100 questions au plus.': 'A quiz can have 100 questions at most.',
};

export function traducteur(langue) {
  const t = (texte, v = {}) => ((langue === 'en' ? EN[texte] : null) ?? texte).replace(/\{(\w+)\}/g, (tout, k) => v[k] ?? tout);
  t.langue = langue;
  t.n = (n, un, plusieurs, v) => t((langue === 'en' ? n !== 1 : n > 1) ? plusieurs : un, { n, ...v });
  t.points = (n) => t.n(n, '{n} point', '{n} points');
  t.rang = (n) => (langue === 'en' ? (['1st', '2nd', '3rd'][n - 1] ?? `${n}th`) : n === 1 ? '1er' : `${n}e`);
  t.enPhrase = (nom) => t(nom).replace(/^(Les|The) (?=\p{Lu})/u, (m) => m.toLowerCase()); // « Bravo les Rouges »
  return t;
}

// Langue de cet appareil : celle choisie, sinon celle du navigateur.
const CLE = 'buzzy-langue';
export const langueAppareil = () => {
  const l = localStorage.getItem(CLE);
  return LANGUES[l] ? l : (navigator.language ?? 'fr').toLowerCase().startsWith('fr') ? 'fr' : 'en';
};

// Traduit ce qui est écrit dans la page HTML elle-même (relevé une fois, au premier appel).
let fixes = null;
export function traduirePage(t) {
  if (!fixes) {
    fixes = [];
    const marche = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
    for (let n; (n = marche.nextNode());) {
      const cle = n.data.replace(/\s+/g, ' ').trim();
      if (Object.hasOwn(EN, cle)) fixes.push((tr) => { n.data = n.data.replace(n.data.trim(), () => tr(cle)); });
    }
    for (const a of ['aria-label', 'title', 'placeholder']) for (const e of document.querySelectorAll(`[${a}]`)) {
      const cle = e.getAttribute(a);
      if (Object.hasOwn(EN, cle)) fixes.push((tr) => e.setAttribute(a, tr(cle)));
    }
  }
  for (const f of fixes) f(t);
  document.documentElement.lang = t.langue;
}

// Les boutons « FR / EN » du bandeau, pour l'animateur.
export function choixLangue(changer) {
  const dessiner = () => {
    for (const el of document.querySelectorAll('.choix-langue')) {
      el.replaceChildren(...Object.entries(LANGUES).map(([l, nom]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = l.toUpperCase();
        b.lang = l;
        b.setAttribute('aria-label', nom);
        b.title = nom;
        b.setAttribute('aria-pressed', String(l === langueAppareil()));
        b.onclick = () => { localStorage.setItem(CLE, l); dessiner(); el.querySelector('[aria-pressed=true]').focus(); changer(l); };
        return b;
      }));
    }
  };
  dessiner();
}
