// Les quiz enregistrés : mise en forme, questions jouables et fichier sur le disque.
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const TYPES = ['vf', 'choix', 'buzzer'];
const MAX_QUIZ = 200;
const MAX_QUESTIONS = 100;
const nouvelId = () => randomBytes(6).toString('hex');
const texte = (v, max) => (typeof v === 'string' ? v.replace(/[\p{Cc}\s]+/gu, ' ').trim().slice(0, max) : '');
const idValide = (v) => (typeof v === 'string' && /^[0-9a-f]{12}$/.test(v) ? v : nouvelId());

export class Refus extends Error {
  constructor(statut, message) { super(message); this.statut = statut; }
}

function nettoyerQuestion(q = {}) {
  const choix = (Array.isArray(q?.choix) ? q.choix : []).slice(0, 4).map((c) => ({ texte: texte(c?.texte, 60), image: texte(c?.image, 16) }));
  while (choix.length < 2) choix.push({ texte: '', image: '' });
  const notes = Array.isArray(q?.notes) ? q.notes.slice(0, 64).filter((n) => Array.isArray(n) && n.length === 2 && n[0] >= 30 && n[0] <= 100 && n[1] > 0 && n[1] <= 8) : [];
  return {
    id: idValide(q?.id),
    type: TYPES.includes(q?.type) ? q.type : 'choix',
    texte: texte(q?.texte, 160),
    image: texte(q?.image, 16),
    photo: typeof q?.photo === 'string' && /^[0-9a-f]{24}\.(webp|jpg|png)$/.test(q.photo) ? q.photo : '',
    flou: q?.flou === true,
    notes: notes.map(([n, d]) => [Number(n), Number(d)]),
    explication: texte(q?.explication, 160),
    reponse: texte(q?.reponse, 80),
    vrai: q?.vrai !== false,
    choix,
    bonne: Number.isInteger(q?.bonne) && q.bonne >= 0 && q.bonne < choix.length ? q.bonne : 0,
  };
}

const MOTS = { fr: { vrai: 'Vrai', faux: 'Faux', ou: 'ou', fin: ' ?' }, en: { vrai: 'True', faux: 'False', ou: 'or', fin: '?' } };
const langueValide = (l) => (Object.hasOwn(MOTS, l) ? l : 'fr');

// Transforme une question enregistrée en question prête à jouer, ou null s'il manque quelque chose.
export function jouable(q, langue = 'fr') {
  const mots = MOTS[langue];
  if (!q.texte) return null;
  const base = { texte: q.texte, image: q.image, photo: q.photo, explication: q.explication };
  if (q.type === 'buzzer') return q.reponse ? { ...base, type: 'buzzer', reponse: q.reponse, flou: q.flou, notes: q.notes.length ? q.notes : undefined, lecture: q.texte } : null;
  let { choix, bonne } = q;
  if (q.type === 'vf') {
    choix = [{ texte: mots.vrai, image: '👍', couleur: 2 }, { texte: mots.faux, image: '👎', couleur: 0 }];
    bonne = q.vrai ? 0 : 1;
  } else {
    const juste = choix[bonne];
    choix = choix.filter((c) => c.texte);
    bonne = choix.indexOf(juste);
    if (choix.length < 2 || bonne < 0) return null;
  }
  const t = choix.map((c) => c.texte);
  return { ...base, type: 'choix', choix, bonne, lecture: `${q.texte} ${t.slice(0, -1).join(', ')}, ${mots.ou} ${t.at(-1)}${mots.fin}` };
}

export class Quiz {
  constructor(dossier, departs) {
    this.fichier = join(dossier, 'quiz.json');
    mkdirSync(dossier, { recursive: true });
    const neuf = (d) => ({ id: nouvelId(), version: 1, titre: d.titre, langue: d.langue, questions: d.questions.map(nettoyerQuestion) });
    if (!existsSync(this.fichier)) {
      this.liste = departs.map(neuf);
      this.ecrire();
      return;
    }
    this.liste = JSON.parse(readFileSync(this.fichier, 'utf8')).quiz;
    // Fichier d'avant les langues : tout était en français. On ajoute une seule fois le quiz de départ anglais.
    if (this.liste.some((q) => q.langue) || !this.liste.length) return;
    for (const q of this.liste) q.langue = 'fr';
    this.liste.push(...departs.filter((d) => d.langue !== 'fr').map(neuf));
    this.ecrire();
  }

  ecrire() {
    const tmp = `${this.fichier}.tmp`;
    writeFileSync(tmp, JSON.stringify({ quiz: this.liste }, null, 1));
    if (existsSync(this.fichier)) copyFileSync(this.fichier, `${this.fichier}.bak`);
    renameSync(tmp, this.fichier);
  }

  trouver(id) { return this.liste.find((q) => q.id === id); }
  resume() { return this.liste.map((q) => ({ id: q.id, titre: q.titre, langue: q.langue, total: q.questions.filter((x) => jouable(x)).length })); }

  // Ce que la partie utilise : seulement les questions complètes. Sans quiz demandé, on prend le premier dans la langue voulue.
  aJouer(id, langue) {
    const q = this.trouver(id) ?? this.liste.find((x) => x.langue === langue) ?? this.liste[0];
    return q ? { id: q.id, titre: q.titre, langue: q.langue, questions: q.questions.map((x) => jouable(x, q.langue)).filter(Boolean) } : { id: null, titre: '', langue: 'fr', questions: [] };
  }

  creer({ titre, questions, langue } = {}) {
    if (this.liste.length >= MAX_QUIZ) throw new Refus(409, 'Il y a trop de quiz. Supprimes-en un d\'abord.');
    const copies = (Array.isArray(questions) ? questions : []).slice(0, MAX_QUESTIONS).map((q) => nettoyerQuestion({ ...q, id: null }));
    const q = { id: nouvelId(), version: 1, titre: texte(titre, 60) || 'Nouveau quiz', langue: langueValide(langue), questions: copies };
    this.liste.push(q);
    this.ecrire();
    return q;
  }

  modifier(id, { titre, questions, version, langue } = {}) {
    const q = this.trouver(id);
    if (!q) throw new Refus(404, 'Ce quiz n\'existe plus.');
    if (version !== q.version) throw new Refus(409, 'Ce quiz a été modifié ailleurs.');
    if (!Array.isArray(questions) || questions.length > MAX_QUESTIONS) throw new Refus(400, `Un quiz peut contenir ${MAX_QUESTIONS} questions au plus.`);
    q.titre = texte(titre, 60) || 'Sans titre';
    q.questions = questions.map(nettoyerQuestion);
    q.langue = langueValide(langue ?? q.langue);
    q.version++;
    this.ecrire();
    return q;
  }

  supprimer(id) {
    if (!this.trouver(id)) throw new Refus(404, 'Ce quiz n\'existe plus.');
    this.liste = this.liste.filter((q) => q.id !== id);
    this.ecrire();
  }
}
