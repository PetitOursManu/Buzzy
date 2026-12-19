// Règles du jeu, sans réseau : tout ce qui change l'état d'une partie passe par ici.
import { randomBytes } from 'node:crypto';

export const POINTS = 10;
export const COULEURS = 8; // palette définie dans public/style.css (--c0 à --c7)
export const EQUIPES = ['Les Rouges', 'Les Bleus', 'Les Verts', 'Les Violets'];
const CHRONOS = [0, 30, 60];
const MAX_JOUEURS = 60;
const jeton = () => randomBytes(16).toString('hex');

export class Partie {
  constructor(code, quiz, horloge = Date.now) {
    Object.assign(this, { code, quiz, horloge, adresseVoix: () => null, jeton: jeton(), joueurs: new Map(), suivant: 1 });
    this.reglages = { equipes: 0, chrono: 0, voix: true, timbre: 0, langue: 'fr' };
    this.raz();
  }

  raz() {
    this.phase = 'salon'; // salon → ouverte ⇄ buzz → reponse → … → fin
    this.index = -1;
    this.scoresEquipes = EQUIPES.map(() => 0);
    for (const j of this.joueurs.values()) j.score = 0;
    this.razQuestion();
  }

  razQuestion() {
    this.main = null;         // joueur qui a la main
    this.bloques = new Set(); // joueurs qui ont déjà donné une mauvaise réponse
    this.reponses = new Map();
    this.gagnants = new Set();
    this.montree = false;     // réponse affichée pendant un buzz
    this.fin = null;          // heure de fin du chrono
    this.reste = null;        // temps restant pendant un buzz
  }

  get questions() { return this.quiz.questions; }
  get question() { return this.questions[this.index] ?? null; }

  // ---------- joueurs ----------
  rejoindre({ nom, couleur }) {
    nom = String(nom ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 16);
    if (!nom) throw new Error('Écris ton prénom.');
    if (this.joueurs.size >= MAX_JOUEURS) throw new Error('La partie est complète.');
    const pris = new Set([...this.joueurs.values()].map((j) => j.nom.toLowerCase()));
    let libre = nom;
    for (let n = 2; pris.has(libre.toLowerCase()); n++) libre = `${nom} ${n}`;
    const j = {
      id: this.suivant++, secret: jeton(), nom: libre, score: 0, present: true, equipe: 0,
      couleur: Number.isInteger(couleur) && couleur >= 0 && couleur < COULEURS ? couleur : 0,
    };
    j.equipe = this.equipeLaPlusPetite();
    this.joueurs.set(j.id, j);
    return j;
  }

  equipeLaPlusPetite() {
    const n = this.reglages.equipes || 1;
    const tailles = Array(n).fill(0);
    for (const j of this.joueurs.values()) if (j.equipe < n) tailles[j.equipe]++;
    return tailles.indexOf(Math.min(...tailles));
  }

  changerEquipe(id, equipe) {
    const j = this.joueurs.get(id);
    if (j && this.phase === 'salon' && Number.isInteger(equipe) && equipe >= 0 && equipe < this.reglages.equipes) j.equipe = equipe;
  }

  retirer(id) {
    this.joueurs.delete(id);
    this.bloques.delete(id); this.reponses.delete(id); this.gagnants.delete(id);
    if (this.main === id) this.rouvrir();
  }

  // ---------- réglages (au salon seulement) ----------
  charger(quiz) { if (this.phase === 'salon') this.quiz = quiz; }

  regler({ equipes, chrono, voix, timbre, langue } = {}) {
    if (['fr', 'en'].includes(langue)) this.reglages.langue = langue;
    if (typeof voix === 'boolean') this.reglages.voix = voix;
    if (Number.isInteger(timbre) && timbre >= 0 && timbre < 100) this.reglages.timbre = timbre;
    if (this.phase !== 'salon') return;
    if (CHRONOS.includes(chrono)) this.reglages.chrono = chrono;
    if ([0, 2, 3, 4].includes(equipes) && equipes !== this.reglages.equipes) {
      this.reglages.equipes = equipes;
      [...this.joueurs.values()].forEach((j, i) => { j.equipe = equipes ? i % equipes : 0; });
    }
  }

  // ---------- déroulé ----------
  // `depuis` = numéro de la question vue par l'animateur : un double clic ne saute pas une question.
  suivante(depuis) {
    if (depuis !== undefined && depuis !== this.index) return;
    if (this.phase === 'salon' ? !this.joueurs.size || !this.questions.length : this.phase !== 'reponse') return;
    this.index++;
    this.razQuestion();
    if (!this.question) { this.phase = 'fin'; return; }
    this.phase = 'ouverte';
    if (this.reglages.chrono) this.fin = this.horloge() + this.reglages.chrono * 1000;
  }

  memeCamp(a, b) { return a.id === b.id || (this.reglages.equipes > 0 && a.equipe === b.equipe); }
  estBloque(j) { return [...this.bloques].some((id) => { const b = this.joueurs.get(id); return b && this.memeCamp(b, j); }); }

  buzzer(id) {
    const j = this.joueurs.get(id);
    if (!j || this.phase !== 'ouverte' || this.question.type !== 'buzzer' || this.estBloque(j)) return false;
    this.main = id;
    this.phase = 'buzz';
    if (this.fin !== null) { this.reste = Math.max(0, this.fin - this.horloge()); this.fin = null; }
    return true;
  }

  montrer() { if (this.phase === 'buzz') this.montree = true; }

  juger(juste) {
    if (this.phase !== 'buzz') return;
    const j = this.joueurs.get(this.main);
    if (juste) {
      j.score += POINTS;
      this.scoresEquipes[j.equipe] += POINTS;
      this.gagnants.add(j.id);
      this.phase = 'reponse';
      return;
    }
    this.bloques.add(j.id);
    if (this.montree) { this.main = null; this.phase = 'reponse'; } else this.rouvrir();
  }

  // Rend la main aux autres après une mauvaise réponse ; s'il n'y a plus personne, on donne la réponse.
  rouvrir() {
    this.main = null;
    this.phase = 'ouverte';
    if (this.montree || ![...this.joueurs.values()].some((j) => j.present && !this.estBloque(j))) { this.phase = 'reponse'; return; }
    if (this.reste !== null) { this.fin = this.horloge() + Math.max(this.reste, 5000); this.reste = null; }
  }

  // On peut changer d'avis tant que la réponse n'est pas donnée (un doigt qui glisse, ça arrive).
  repondre(id, choix) {
    if (this.phase !== 'ouverte' || this.question.type !== 'choix' || !this.joueurs.has(id)) return;
    if (Number.isInteger(choix) && this.question.choix[choix]) this.reponses.set(id, choix);
  }

  reveler() {
    if (this.phase !== 'ouverte') return;
    this.phase = 'reponse';
    this.fin = null;
    const q = this.question;
    if (q.type !== 'choix') return;
    for (const [id, choix] of this.reponses) {
      if (choix !== q.bonne) continue;
      this.joueurs.get(id).score += POINTS;
      this.gagnants.add(id);
    }
    // Une équipe marque selon la part de ses joueurs qui ont trouvé : les petites équipes ne sont pas pénalisées.
    for (let e = 0; e < this.reglages.equipes; e++) {
      const membres = [...this.joueurs.values()].filter((j) => j.equipe === e && (j.present || this.reponses.has(j.id)));
      const bons = membres.filter((j) => this.gagnants.has(j.id)).length;
      if (membres.length) this.scoresEquipes[e] += Math.round((POINTS * bons) / membres.length);
    }
  }

  tic() { if (this.phase === 'ouverte' && this.fin !== null && this.horloge() >= this.fin) { this.reveler(); return true; } return false; }

  // Retour à l'accueil à tout moment : les joueurs et les équipes restent, les scores repartent à zéro.
  accueil() { if (this.phase !== 'salon') this.raz(); }

  // ---------- ce que voit chaque écran ----------
  classement() {
    const lignes = this.reglages.equipes
      ? EQUIPES.slice(0, this.reglages.equipes).map((nom, e) => ({ id: `e${e}`, nom, couleur: e, score: this.scoresEquipes[e] }))
      : [...this.joueurs.values()].map((j) => ({ id: j.id, nom: j.nom, couleur: j.couleur, score: j.score }));
    lignes.sort((a, b) => b.score - a.score || a.nom.localeCompare(b.nom, 'fr'));
    for (const l of lignes) l.rang = 1 + lignes.filter((m) => m.score > l.score).length;
    return lignes;
  }

  couleurDe(j) { return this.reglages.equipes ? j.equipe : j.couleur; }

  vueCommune() {
    const q = this.question;
    const main = this.joueurs.get(this.main);
    const donnee = this.phase === 'reponse';
    return {
      code: this.code, quiz: { id: this.quiz.id, titre: this.quiz.titre, langue: this.quiz.langue }, phase: this.phase, index: this.index, total: this.questions.length, reglages: this.reglages,
      reste: this.fin !== null ? Math.max(0, this.fin - this.horloge()) : null,
      question: q && { type: q.type, texte: q.texte, image: q.image, photo: q.photo, flou: !!q.flou, notes: q.notes, choix: q.choix, lecture: q.lecture, langue: this.quiz.langue, voix: this.adresseVoix(q) },
      main: main && { id: main.id, nom: main.nom, couleur: this.couleurDe(main), equipe: this.reglages.equipes ? EQUIPES[main.equipe] : null },
      reponse: donnee || (this.phase === 'buzz' && this.montree)
        ? { texte: q.type === 'choix' ? q.choix[q.bonne].texte : q.reponse, bonne: q.bonne, explication: donnee ? q.explication : null } : null,
    };
  }

  vueAnimateur(telecommande = false) {
    const presents = [...this.joueurs.values()].filter((j) => j.present);
    const q = this.question;
    return {
      ...this.vueCommune(),
      joueurs: [...this.joueurs.values()].map((j) => ({ id: j.id, nom: j.nom, couleur: this.couleurDe(j), equipe: j.equipe, present: j.present })),
      equipes: EQUIPES.slice(0, this.reglages.equipes),
      ontRepondu: presents.filter((j) => this.reponses.has(j.id)).length,
      presents: presents.length,
      votes: this.phase === 'reponse' && q.type === 'choix' ? q.choix.map((_, i) => [...this.reponses.values()].filter((c) => c === i).length) : null,
      gagnants: [...this.gagnants].map((id) => this.joueurs.get(id).nom),
      classement: this.classement(),
      ...(telecommande && q ? { secret: q.type === 'choix' ? q.choix[q.bonne].texte : q.reponse } : {}),
    };
  }

  vueJoueur(id) {
    const j = this.joueurs.get(id);
    const cl = this.classement();
    const ligne = cl.find((l) => l.id === (this.reglages.equipes ? `e${j.equipe}` : j.id));
    return {
      ...this.vueCommune(),
      equipes: EQUIPES.slice(0, this.reglages.equipes),
      moi: {
        id, nom: j.nom, couleur: this.couleurDe(j), equipe: j.equipe, score: ligne.score, rang: ligne.rang, sur: cl.length,
        bloque: this.estBloque(j), choix: this.reponses.get(id) ?? null, gagne: this.gagnants.has(id),
      },
    };
  }
}
