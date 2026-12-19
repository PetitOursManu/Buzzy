// Télécharge la voix naturelle (Pocket TTS, environ 460 Mo) dans « modele-voix ». À lancer une seule fois : npm run voix
// Chaque fichier est contrôlé par son empreinte.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DOSSIER = fileURLToPath(new URL('../modele-voix', import.meta.url)); // même dossier que dans voix.js
const VERSION = 'pocket-tts 3.3.0';
const PROGRAMMES = 'https://github.com/kyutai-labs/pocket-tts/releases/download/v4.0.1/pocket-tts-3.3.0-';
const CONFIGS = 'https://raw.githubusercontent.com/kyutai-labs/pocket-tts/v4.0.1/pocket_tts/config';
const MODELES = 'https://huggingface.co/kyutai/pocket-tts-without-voice-cloning/resolve/0fc18535ef60b43603130f82832a2b6dbbe6b04b/languages';
const PROGRAMME = {
  'linux-x64': ['x86_64-unknown-linux-gnu.tar.gz', '9abff0aa138a804e44052952d8c3bdaae247fb267ca8f4b83fe178897d1a0559'],
  'linux-arm64': ['aarch64-unknown-linux-gnu.tar.gz', '2b9a727bffd86ea6d73370d675cbd91a7db118f11b7f5a60343c2d5da12b187a'],
  'win32-x64': ['x86_64-pc-windows-msvc.zip', '98753041f2e65744b989776f87bccb93f1f574a08afe1890c5427ec94cd6309c'],
  'darwin-arm64': ['aarch64-apple-darwin.tar.gz', 'ee9ca6c7c000ee72c5846e3a8ba01d08f56636d94a614d2259c3f12b8fd69afa'],
  'darwin-x64': ['x86_64-apple-darwin.tar.gz', 'f04baa94d4fc47a689cc9f11ca2b0ba869dc002f9e78e15d387c6ecaeb1d654b'],
}[`${process.platform}-${process.arch}`];
const LANGUES = {
  fr: { nom: 'french', voix: 'estelle', config: 'd7c7ed10ebeb43151dd129bdbf4a90fb64d151e38acc11a4254fe785ad9aaf7d', modele: '56366cfed6c25bfcd3bf4c61e66e06efaf52e78a5d06e1dcade1c588495bc699', mots: '6211acffe9cb95172f71f0051f18e26ea305b2b32ea00b331ee976551c70887f', son: 'd9efd55657f74ba9483caec23f9fd1d155e121b058feef86af3760d54ea8aa15' },
  en: { nom: 'english', voix: 'alba', config: '8d0995b68708db77558b1a385df1fca7fd2f3d240da7619f864a9d37a7154af6', modele: '4c56cbd171c63e8a26ea61f5d48b8a0cd8f3c51f4652c0ab9a19bfcced8c931d', mots: 'f498428e1eafee50492f7be13dc9bfafcfc12e508cd0eb1b01c92ecd5d8c6687', son: '5850f417028fb2bf6de31e5e395e56ee7a21ac0e52ef31aebd4a6a2847d72e9c' },
};

if (!PROGRAMME) { console.error('La voix naturelle n\'existe pas pour ce type d\'ordinateur. Buzzy utilisera la voix de l\'appareil.'); process.exit(1); }
const marque = join(DOSSIER, 'version.txt');
if (existsSync(marque) && readFileSync(marque, 'utf8') === VERSION) { console.log('La voix est déjà installée.'); process.exit(0); }

async function prendre(adresse, fichier, attendue) {
  const r = await fetch(adresse, { signal: AbortSignal.timeout(15 * 60e3) });
  if (!r.ok) throw new Error(`Téléchargement impossible (${r.status}) : ${adresse}`);
  const b = Buffer.from(await r.arrayBuffer());
  if (createHash('sha256').update(b).digest('hex') !== attendue) throw new Error(`Fichier inattendu, rien n'est installé : ${adresse}`);
  writeFileSync(fichier, b);
  console.log(`  ${fichier.slice(temp.length + 1)} (${Math.max(1, Math.round(b.length / 1e6))} Mo)`);
}

console.log('Téléchargement de la voix (environ 460 Mo)…');
const temp = mkdtempSync(`${DOSSIER}-`);
try {
  const [fin, empreinte] = PROGRAMME, archive = join(temp, fin), sortie = join(temp, 'archive'), pret = join(temp, 'pret');
  mkdirSync(sortie);
  await prendre(PROGRAMMES + fin, archive, empreinte);
  // Windows 10 et 11 ont leur propre « tar », qui sait aussi ouvrir les .zip.
  const tar = process.platform === 'win32' ? join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar';
  execFileSync(tar, ['-xf', fin, '-C', 'archive'], { cwd: temp, stdio: 'inherit' });
  const contenu = join(sortie, readdirSync(sortie)[0]), exe = process.platform === 'win32' ? 'pocket-tts.exe' : 'pocket-tts';
  mkdirSync(pret);
  for (const f of [exe, 'LICENSE']) copyFileSync(join(contenu, f), join(pret, f));
  chmodSync(join(pret, exe), 0o755);
  for (const [code, l] of Object.entries(LANGUES)) {
    const d = join(pret, code), base = `${MODELES}/${l.nom}`;
    mkdirSync(d);
    await prendre(`${CONFIGS}/${l.nom}.yaml`, join(d, 'config.yaml'), l.config);
    await prendre(`${base}/tokenizer.json`, join(d, 'tokenizer.json'), l.mots);
    await prendre(`${base}/embeddings/${l.voix}.safetensors`, join(d, 'voix.safetensors'), l.son);
    await prendre(`${base}/model.safetensors`, join(d, 'model.safetensors'), l.modele);
  }
  writeFileSync(join(pret, 'version.txt'), VERSION);
  rmSync(DOSSIER, { recursive: true, force: true }); // remplace une voix plus ancienne
  renameSync(pret, DOSSIER);
} finally { rmSync(temp, { recursive: true, force: true }); }
console.log('Voix installée.');
