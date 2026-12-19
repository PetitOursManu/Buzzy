// Télécharge la voix naturelle (Supertonic 3, 122 Mo) dans « modele-voix ». À lancer une seule fois : npm run voix
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DOSSIER_MODELE = fileURLToPath(new URL('../modele-voix', import.meta.url)); // même dossier que dans voix.js
const NOM = 'sherpa-onnx-supertonic-3-tts-int8-2026-05-11';
const ADRESSE = `https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/${NOM}.tar.bz2`;
const EMPREINTE = '82fa96f91c4ef8abaae3a14a3f4153facf88bed821d1f7331cec2700f432c427';

if (existsSync(DOSSIER_MODELE)) { console.log('La voix est déjà installée.'); process.exit(0); }
console.log('Téléchargement de la voix (122 Mo)…');
const r = await fetch(ADRESSE);
if (!r.ok) throw new Error(`Téléchargement impossible (${r.status}).`);
const archive = Buffer.from(await r.arrayBuffer());
const empreinte = createHash('sha256').update(archive).digest('hex');
if (EMPREINTE && empreinte !== EMPREINTE) throw new Error('Le fichier reçu n\'est pas celui attendu : rien n\'est installé.');

const temp = mkdtempSync(`${DOSSIER_MODELE}-`);
try {
  writeFileSync(join(temp, 'voix.tar.bz2'), archive);
  mkdirSync(join(temp, 'sortie'));
  // Windows 10 et 11 ont leur propre « tar », qui sait lire ce format.
  const tar = process.platform === 'win32' ? join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar';
  execFileSync(tar, ['-xf', 'voix.tar.bz2', '-C', 'sortie'], { cwd: temp, stdio: 'inherit' });
  renameSync(join(temp, 'sortie', NOM), DOSSIER_MODELE);
} finally { rmSync(temp, { recursive: true, force: true }); }
console.log(`Voix installée (sha256 ${empreinte}) :`, readdirSync(DOSSIER_MODELE).join(', '));
