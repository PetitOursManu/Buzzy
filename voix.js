// Voix naturelle (Pocket TTS, de Kyutai), fabriquée sur le serveur : aucun texte ne part sur Internet.
// Si elle n'est pas installée, tout rend « null » et les écrans utilisent la voix de l'appareil.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { changerVitesse, egaliser, enWav, lireWav } from './son.js';

export const DOSSIER_MODELE = fileURLToPath(new URL('./modele-voix', import.meta.url));
export const VITESSES = [100, 90, 80]; // en % : Estelle parle vite, 90 par défaut
const REPOS = 10 * 60e3;               // sans lecture pendant 10 minutes, la voix libère la mémoire
const ESSAI = { fr: 'Bonjour ! Voici ma voix. Je vais lire les questions.', en: 'Hello! This is my voice. I will read the questions.' };

// Estelle (français) a été créée à partir d'un enregistrement étouffé : on enlève des graves et on rend les aigus.
// Alba (anglais) est déjà claire.
const RETOUCHES = {
  fr: [{ type: 'cloche', f: 270, db: -6, q: 0.8 }, { type: 'cloche', f: 1200, db: 4, q: 0.9 }, { type: 'aigus', f: 1300, db: 7.5, q: 0.6 }],
  en: [],
};

const portLibre = () => new Promise((ok, non) => {
  const s = createServer().once('error', non).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); });
});

// Un programme par langue, démarré à la première lecture et arrêté quand il ne sert plus.
class Lecteur {
  constructor(programme, dossier, config) { Object.assign(this, { programme, dossier, config, adresse: null, processus: null, minuteur: null }); }

  async demarrer() {
    if (this.processus) return;
    const chemin = (f) => JSON.stringify(join(this.dossier, f).replaceAll('\\', '/'));
    writeFileSync(this.config, readFileSync(join(this.dossier, 'config.yaml'), 'utf8')
      .replace(/^(weights_path|weights_path_without_voice_cloning):.*$/gm, (_, k) => `${k}: ${chemin('model.safetensors')}`)
      .replace(/^(\s+tokenizer_path):.*$/m, (_, k) => `${k}: ${chemin('tokenizer.json')}`));
    const port = await portLibre();
    const p = spawn(this.programme, ['serve', '--host', '127.0.0.1', '--port', String(port), '--quantize', '--config', this.config, '--default-voice', join(this.dossier, 'voix.safetensors')],
      { env: { ...process.env, HF_HUB_OFFLINE: '1' }, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
    let journal = '';
    p.stderr.on('data', (d) => { journal = (journal + d).slice(-600); });
    const fini = new Promise((ok) => { p.once('error', ok); p.once('exit', ok); });
    fini.then(() => { if (this.processus === p) this.processus = null; });
    this.processus = p;
    this.adresse = `http://127.0.0.1:${port}`;
    for (const limite = Date.now() + 60e3; ;) {
      if (this.processus !== p) throw new Error(`le programme de voix s'est arrêté. ${journal.trim()}`);
      if (await fetch(this.adresse, { signal: AbortSignal.timeout(2000) }).then((x) => x.ok, () => false)) return;
      if (Date.now() > limite) { this.arreter(); throw new Error('le programme de voix ne répond pas.'); }
      await new Promise((ok) => setTimeout(ok, 150));
    }
  }

  async lire(texte) {
    clearTimeout(this.minuteur);
    await this.demarrer();
    const corps = new FormData();
    corps.set('text', texte);
    const rep = await fetch(`${this.adresse}/tts`, { method: 'POST', body: corps, signal: AbortSignal.timeout(60e3) });
    if (!rep.ok) throw new Error(`lecture refusée (${rep.status})`);
    const son = Buffer.from(await rep.arrayBuffer());
    this.minuteur = setTimeout(() => this.arreter(), REPOS);
    this.minuteur.unref();
    return son;
  }

  arreter() { const p = this.processus; this.processus = null; p?.kill(); }
}

export function chargerMoteur(dossier = DOSSIER_MODELE) {
  const programme = join(dossier, process.platform === 'win32' ? 'pocket-tts.exe' : 'pocket-tts');
  const complet = [programme, ...['fr', 'en'].flatMap((l) => ['config.yaml', 'model.safetensors', 'tokenizer.json', 'voix.safetensors'].map((f) => join(dossier, l, f)))].every((f) => existsSync(f));
  if (process.env.BUZZY_VOIX === 'non' || !complet) return null;
  const lecteurs = {};
  process.on('exit', () => { for (const l of Object.values(lecteurs)) l.arreter(); });
  return {
    async dire(texte, langue, vitesse, cache) {
      lecteurs[langue] ??= new Lecteur(programme, join(dossier, langue), join(cache, `${langue}.yaml`));
      const { sons, frequence } = lireWav(await lecteurs[langue].lire(texte));
      return enWav(changerVitesse(egaliser(sons, frequence, RETOUCHES[langue]), frequence, vitesse / 100), frequence);
    },
  };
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
    // Les sons anciens se refont en une seconde : on ne les garde pas plus de 60 jours.
    for (const f of readdirSync(cache)) {
      const chemin = join(cache, f);
      if (/^[0-9a-f]{24}\.wav(\.tmp)?$/.test(f) && Date.now() - statSync(chemin).mtimeMs > 60 * 864e5) unlinkSync(chemin);
    }
  }

  // Une phrase d'essai par langue et par vitesse, ou null sans voix naturelle.
  essais() {
    if (!this.moteur) return null;
    return Object.fromEntries(['fr', 'en'].map((l) => [l, Object.fromEntries(VITESSES.map((v) => [v, this.adresse(ESSAI[l], v, l)]))]));
  }

  // Adresse du son d'un texte. Le son n'est fabriqué que s'il est demandé ou préparé.
  adresse(texte, vitesse, langue) {
    langue = langue === 'en' ? 'en' : 'fr';
    const propre = aDire(texte ?? '', langue);
    if (!this.moteur || !propre) return null;
    if (!VITESSES.includes(vitesse)) vitesse = 90;
    const cle = createHash('sha256').update(JSON.stringify([propre, langue, vitesse, 'pocket-tts', RETOUCHES[langue]])).digest('hex').slice(0, 24);
    this.textes.delete(cle);
    this.textes.set(cle, { propre, vitesse, langue });
    if (this.textes.size > 5000) this.textes.delete(this.textes.keys().next().value);
    return `/voix/${cle}.wav`;
  }

  // D'avance et en arrière-plan : passe après ce qu'on demande à écouter tout de suite.
  preparer(texte, vitesse, langue) {
    const a = this.adresse(texte, vitesse, langue);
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
        const son = await this.moteur.dire(t.propre, t.langue, t.vitesse, this.cache);
        await writeFile(`${t.fichier}.tmp`, son);
        await rename(`${t.fichier}.tmp`, t.fichier);
        t.ok(son);
      } catch (e) { t.non(e); }
      this.travaux.delete(t.cle);
    }
    this.occupe = false;
  }
}
