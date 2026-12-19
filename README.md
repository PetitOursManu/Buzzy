<p align="center"><img src="public/logo.svg" width="120" alt="Logo de Buzzy : une abeille"></p>

# Buzzy

Le quiz où chaque téléphone devient un buzzer. Un grand écran pour le groupe, un téléphone par joueur, sans compte ni installation.

Les quiz, photos et sons sont dans le dossier `data/` (à sauvegarder). Les parties en cours sont en mémoire : elles disparaissent si on arrête le serveur.

## Lancer

Il faut Node.js 20 ou plus.

```bash
npm install
npm run voix   # une seule fois : télécharge la voix naturelle (environ 460 Mo, facultatif)
npm start
```

1. Ouvre http://localhost:3210/animer sur l'ordinateur relié au grand écran, puis **Créer une partie**.
2. Les joueurs scannent le QR code. Leur téléphone doit être **sur le même Wi-Fi** que l'ordinateur.
3. Facultatif : **Télécommande** affiche un second QR code pour le téléphone de l'animateur, avec la réponse attendue. À scanner avant de projeter.

Si les téléphones n'arrivent pas à ouvrir la page, autorise Node.js dans le pare-feu Windows (réseau privé). Un Wi-Fi « invité » empêche souvent les appareils de se parler.

## Touches de l'animateur

| Touche | Action |
|---|---|
| → ou Page suivante | Commencer, donner la réponse, question suivante |
| J / F | Juste / Faux, après un buzz |
| R | Voir la réponse, après un buzz |
| L / M | Relire la question / réécouter l'air |

## Règles

- Une bonne réponse vaut 10 points. Seules les questions à buzzer récompensent la vitesse.
- Après une erreur au buzzer, le joueur (ou son équipe) laisse la main aux autres.
- Aux questions à choix, on peut changer d'avis jusqu'à la réponse. En équipe, les points suivent la part de bonnes réponses.

## Accueil en cours de partie

Le bouton **Accueil** (grand écran ou télécommande) arrête la série et ramène à la page de départ. Les joueurs et les équipes restent, les scores repartent à zéro, et on peut choisir un autre quiz.

## Écrire des questions

Ouvre http://localhost:3210/editeur. Tout s'enregistre au fur et à mesure. Une question incomplète est gardée, mais elle n'est pas posée.

Sans réglage, l'éditeur ne s'ouvre que **sur l'ordinateur qui fait tourner Buzzy** : sinon, les joueurs pourraient y lire les réponses. Pour l'ouvrir à distance, définis `BUZZY_MOT_DE_PASSE` (et utilise HTTPS hors de ton réseau).

## Français et anglais

- **L'animateur** choisit sa langue avec **FR / EN**, dans le bandeau du haut (grand écran, télécommande et éditeur). Elle est gardée dans son navigateur.
- **Les joueurs** voient la langue choisie à l'accueil de la partie (**Langue des joueurs**) : leurs téléphones et la partie du grand écran qui s'adresse à eux.
- **Chaque quiz** a sa propre langue, réglée dans l'éditeur : c'est celle de la voix et de « Vrai / Faux ». Les questions ne sont pas traduites.

Les textes sont dans `public/langues.js` : le texte français sert de clé.

## La voix

Après `npm run voix`, les questions sont lues par [Pocket TTS](https://github.com/kyutai-labs/pocket-tts), de Kyutai : **Estelle** pour les quiz en français, **Alba** pour les quiz en anglais. Tout est fabriqué sur le serveur : aucun texte ne part sur Internet. Sans ce téléchargement, Buzzy utilise la voix de l'appareil.

La vitesse se règle à l'accueil de la partie : normale, un peu plus lente (par défaut) ou lente. La voix d'Estelle est un peu étouffée à l'origine : Buzzy l'éclaircit (`RETOUCHES` dans `voix.js`).

Il faut un processeur x86 avec AVX2 (la plupart depuis 2013) ou ARM.

## Mettre en ligne (Docker, Coolify)

Le `Dockerfile` construit une image complète, voix naturelle comprise.

1. Dans Coolify : **+ New** → **Public Repository**, colle l'adresse du dépôt, branche `main`, **Build Pack** : `Dockerfile`.
2. **Domains** : `https://buzzy.example.com`. **Ports Exposes** : `3210` (ou la valeur proposée par Coolify : Buzzy s'y adapte).
3. **Environment Variables** :
   - `BUZZY_MOT_DE_PASSE` : un mot de passe long. Il est demandé pour lancer une partie et pour modifier les questions, jamais aux joueurs ;
   - `BUZZY_URL` : `https://buzzy.example.com`, l'adresse mise dans les QR codes.
4. **Persistent Storage** : un volume sur `/data`. Sans lui, les quiz disparaissent à chaque redéploiement.
5. **Deploy**. Le contrôle de santé est `GET /api/sante`.

Après 20 erreurs de code ou de mot de passe en une minute, une adresse doit attendre.

La voix utilise environ 300 Mo de mémoire par langue, à partir de la première lecture, et les libère après 10 minutes sans lecture. Sur un petit serveur, `BUZZY_VOIX=non` la désactive : les écrans prennent alors la voix de l'appareil.

## Le fichier questions.json

Avec `questions.en.json`, il ne sert qu'à créer les quiz de départ, au tout premier lancement :

- `"type": "vf"` : `vrai` (`true` ou `false`) ;
- `"type": "choix"` : `choix` (2 à 4, avec `texte` et si besoin `image`) et `bonne` (position de la bonne réponse, en partant de 0) ;
- `"type": "buzzer"` : `reponse`, et si besoin `"flou": true` (l'image devient nette petit à petit) ou `notes` (un air : `[note MIDI, durée]`).

## Variables d'environnement

| Variable | Rôle |
|---|---|
| `PORT` | 3210 par défaut |
| `BUZZY_URL` | Adresse publique à mettre dans les QR codes si Buzzy est hébergé |
| `BUZZY_MOT_DE_PASSE` | Demandé à distance pour lancer une partie et modifier les questions |
| `BUZZY_VOIX` | `non` pour désactiver la voix naturelle |
| `BUZZY_DATA` | Dossier des données (`data/` par défaut) |

## Code

`game.js` (règles, sans réseau), `quiz.js` (quiz enregistrés), `voix.js` et `son.js` (lecture), `server.js` (pages, API et WebSocket), `public/` (écrans, sans framework). Tests : `npm test`.
Police Atkinson Hyperlegible, licence OFL (`public/fonts/LICENCE-atkinson.txt`). Voix : Pocket TTS (programme sous licence MIT, modèles sous licence CC BY 4.0, Kyutai).
