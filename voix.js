// Voix naturelle (Supertonic 3), fabriquée sur le serveur : aucun texte ne part sur Internet.
// Si le modèle n'est pas installé, tout rend « null » et les écrans utilisent la voix de l'appareil.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DOSSIER_MODELE = fileURLToPath(new URL('./modele-voix', import.meta.url));
const FICHIERS = { durationPredictor: 'duration_predictor.int8.onnx', textEncoder: 'text_encoder.int8.onnx', vectorEstimator: 'vector_estimator.int8.onnx', vocoder: 'vocoder.int8.onnx', ttsJson: 'tts.json', unicodeIndexer: 'unicode_indexer.bin', voiceStyle: 'voice.bin' };
const REGLAGE = { speed: 0.95, numSteps: 8 };
// L'ordre des voix dans le modèle : cinq de femme, puis cinq d'homme.
const TIMBRES = Array.from({ length: 10 }, (_, id) => ({ id, genre: id < 5 ? 'femme' : 'homme', numero: (id % 5) + 1 }));
const ESSAI = { fr: 'Bonjour ! Voici ma voix. Je vais lire les questions.', en: 'Hello! This is my voice. I will read the questions.' };

export function chargerMoteur(dossier = DOSSIER_MODELE) {
  if (process.env.BUZZY_VOIX === 'non' || !Object.values(FICHIERS).every((f) => existsSync(join(dossier, f)))) return null;
  let sherpa;
  try { sherpa = createRequire(import.meta.url)('sherpa-onnx-node'); } catch (e) {
    console.error('Voix naturelle indisponible :', e.message);
    return null;
  }
  // Le modèle n'est chargé en mémoire qu'à la première lecture.
  let tts = null;
  const supertonic = Object.fromEntries(Object.entries(FICHIERS).map(([k, f]) => [k, join(dossier, f)]));
  const ouvrir = () => sherpa.OfflineTts.createAsync({ model: { supertonic, numThreads: 2, provider: 'cpu', debug: false }, maxNumSentences: 1 });
  return {
    timbres: TIMBRES,
    async dire(texte, sid, langue) {
      tts ??= await ouvrir();
      const generationConfig = new sherpa.GenerationConfig({ sid, ...REGLAGE, extra: { lang: langue } });
      const { samples, sampleRate } = await tts.generateAsync({ text: texte, enableExternalBuffer: false, generationConfig });
      return enWav(samples, sampleRate);
    },
  };
}

export function enWav(sons, frequence) {
  let crete = 0.01;
  for (const v of sons) crete = Math.max(crete, Math.abs(v));
  const gain = 0.9 / crete; // toutes les voix au même volume
  const b = Buffer.alloc(44 + sons.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + sons.length * 2, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(frequence, 24); b.writeUInt32LE(frequence * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(sons.length * 2, 40);
  for (let i = 0; i < sons.length; i++) b.writeInt16LE(Math.round(sons[i] * gain * 32767), 44 + i * 2);
  return b;
}

const UNITES = 'zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf'.split(' ');
const DIZAINES = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];
export function enLettres(n) {
  if (n < 20) return UNITES[n];
  if (n < 100) {
    const d = Math.floor(n / 10), u = n % 10;
    if (d === 7 || d === 9) return `${DIZAINES[d]}${n === 71 ? ' et ' : '-'}${UNITES[10 + u]}`;
    if (!u) return d === 8 ? 'quatre-vingts' : DIZAINES[d];
    return `${DIZAINES[d]}${u === 1 && d !== 8 ? ' et ' : '-'}${UNITES[u]}`;
  }
  const [base, mot] = n < 1000 ? [100, 'cent'] : [1000, 'mille'];
  const q = Math.floor(n / base), reste = n % base;
  const tete = q === 1 ? mot : `${enLettres(q).replace(/(vingt|cent)s$/, '$1')} ${mot}${base === 100 && !reste ? 's' : ''}`;
  return reste ? `${tete} ${enLettres(reste)}` : tete;
}

// Prépare le texte : nombres en toutes lettres, pas de guillemets ni de points de suspension.
const nettoyer = (t) => t.replace(/[«»"“”]/g, ' ').replace(/…/g, '.').replace(/\s+([.,])/g, '$1').replace(/\s+/g, ' ').trim();
export const aDire = (t, langue = 'fr') => (langue === 'en' ? nettoyer(t) : nettoyer(t
  .replace(/(\d)[\s\u202f\u00a0](?=\d{3}\b)/g, '$1')
  .replace(/\b(\d{1,2})\s?h\s?(\d{2})?\b/g, (_, h, m) => `${h === '1' ? 'une heure' : `${h} heures`}${m && m !== '00' ? ` ${m}` : ''}`)
  .replace(/(\d),(\d)/g, '$1 virgule $2').replace(/€/g, ' euros').replace(/%/g, ' pour cent')
  .replace(/\b\d{1,6}\b/g, (n) => enLettres(Number(n)))));

export class Voix {
  constructor({ cache, moteur = chargerMoteur() }) {
    Object.assign(this, { cache, moteur, textes: new Map(), travaux: new Map(), file: [], occupe: false });
    if (!moteur) return;
    mkdirSync(cache, { recursive: true });
    // Les sons anciens se refont en deux secondes : on ne les garde pas plus de 60 jours.
    for (const f of readdirSync(cache)) {
      const chemin = join(cache, f);
      if (/^[0-9a-f]{24}\.wav(\.tmp)?$/.test(f) && Date.now() - statSync(chemin).mtimeMs > 60 * 864e5) unlinkSync(chemin);
    }
  }

  liste() { return (this.moteur?.timbres ?? []).map((t) => ({ ...t, essai: { fr: this.adresse(ESSAI.fr, t.id, 'fr'), en: this.adresse(ESSAI.en, t.id, 'en') } })); }

  // Adresse du son d'un texte. Le son n'est fabriqué que s'il est demandé ou préparé.
  adresse(texte, timbre, langue) {
    langue = langue === 'en' ? 'en' : 'fr';
    const propre = aDire(texte ?? '', langue);
    if (!this.moteur || !propre) return null;
    const sid = this.moteur.timbres.some((t) => t.id === timbre) ? timbre : this.moteur.timbres[0].id;
    const cle = createHash('sha256').update(JSON.stringify([propre, sid, langue, REGLAGE])).digest('hex').slice(0, 24);
    this.textes.delete(cle);
    this.textes.set(cle, { propre, sid, langue });
    if (this.textes.size > 5000) this.textes.delete(this.textes.keys().next().value);
    return `/voix/${cle}.wav`;
  }

  // D'avance et en arrière-plan : passe après ce qu'on demande à écouter tout de suite.
  preparer(texte, timbre, langue) {
    const a = this.adresse(texte, timbre, langue);
    if (a) this.son(a.slice(6, -4), false).catch((e) => console.error('Voix :', e.message));
  }

  async son(cle, presse = true) {
    const fichier = join(this.cache, `${cle}.wav`);
    if (!this.moteur) return null;
    if (existsSync(fichier)) return presse ? readFile(fichier) : null;
    let travail = this.travaux.get(cle);
    if (!travail) {
      const demande = this.textes.get(cle);
      if (!demande) return null;
      travail = { cle, fichier, ...demande };
      travail.promesse = new Promise((ok, non) => Object.assign(travail, { ok, non }));
      this.travaux.set(cle, travail);
      this.file.push(travail);
    }
    const i = this.file.indexOf(travail);
    if (presse && i > 0) this.file.unshift(...this.file.splice(i, 1));
    this.avancer();
    return travail.promesse;
  }

  // Une seule voix à la fois : le PC reste disponible pour le jeu.
  async avancer() {
    if (this.occupe) return;
    this.occupe = true;
    for (let t; (t = this.file.shift());) {
      try {
        const son = await this.moteur.dire(t.propre, t.sid, t.langue);
        await writeFile(`${t.fichier}.tmp`, son);
        await rename(`${t.fichier}.tmp`, t.fichier);
        t.ok(son);
      } catch (e) { t.non(e); }
      this.travaux.delete(t.cle);
    }
    this.occupe = false;
  }
}
