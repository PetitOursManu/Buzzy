import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { creerServeur } from '../server.js';
import { Voix } from '../voix.js';

const dossier = mkdtempSync(join(tmpdir(), 'buzzy-'));
const voix = new Voix({ cache: join(dossier, 'voix'), moteur: null });
const { serveur, wss } = creerServeur({ urlPublique: 'http://buzzy.test', dossier, voix });
await once(serveur.listen(0, '127.0.0.1'), 'listening');
const port = serveur.address().port;
test.after(() => { for (const c of wss.clients) c.terminate(); serveur.close(); rmSync(dossier, { recursive: true, force: true }); });

async function client(surPort = port, headers = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${surPort}/ws`, { headers });
  const recus = [];
  const attentes = new Set();
  ws.on('message', (b) => { recus.push(JSON.parse(b)); for (const f of attentes) f(); });
  await once(ws, 'open');
  return {
    ws,
    recus,
    dire: (t, d = {}) => ws.send(JSON.stringify({ t, ...d })),
    // Attend un message (déjà reçu ou à venir) qui remplit la condition, puis oublie les précédents.
    attendre: (t, ok = () => true) => new Promise((res, rej) => {
      const fin = setTimeout(() => rej(new Error(`Rien reçu : ${t}`)), 3000);
      const voir = () => {
        const i = recus.findIndex((m) => m.t === t && ok(m.d));
        if (i < 0) return;
        clearTimeout(fin); attentes.delete(voir);
        const [m] = recus.splice(0, i + 1).slice(-1);
        res(m.d);
      };
      attentes.add(voir); voir();
    }),
  };
}

test('une partie à deux joueurs, du QR code à la bonne réponse', async () => {
  const ecran = await client(), ana = await client(), bob = await client(), tele = await client();
  ecran.dire('creer');
  const infos = await ecran.attendre('animateur');
  assert.equal(infos.lien, `http://buzzy.test/jouer?partie=${infos.code}`);
  assert.match(infos.qr, /^<svg/);
  tele.dire('animer', { code: infos.code, jeton: infos.jeton, telecommande: true });

  ana.dire('rejoindre', { code: infos.code, nom: 'Ana', couleur: 1 });
  bob.dire('rejoindre', { code: infos.code, nom: 'Bob', couleur: 2 });
  const clesAna = await ana.attendre('joueur');
  await ecran.attendre('etat', (e) => e.joueurs.length === 2);

  ana.dire('suivante'); // un joueur ne peut pas piloter la partie
  ana.dire('juger', { juste: true });
  ecran.dire('suivante', { index: -1 });
  assert.equal((await ana.attendre('etat', (e) => e.phase === 'ouverte')).index, 0);
  ana.dire('repondre', { choix: 0 });
  await ecran.attendre('etat', (e) => e.ontRepondu === 1);
  ecran.dire('reveler');
  assert.equal((await ana.attendre('etat', (e) => e.phase === 'reponse')).moi.score, 10);

  ecran.dire('suivante', { index: 0 });
  await bob.attendre('etat', (e) => e.index === 1);
  assert.equal((await tele.attendre('etat', (e) => e.index === 1)).secret, 'L\'abeille');
  bob.dire('buzzer'); ana.dire('buzzer');
  assert.ok((await ecran.attendre('etat', (e) => e.phase === 'buzz')).main);

  // Le téléphone d'Ana se coupe, puis revient : même joueur, même score.
  ana.ws.terminate();
  await ecran.attendre('etat', (e) => e.joueurs.some((j) => j.nom === 'Ana' && !j.present));
  const retour = await client();
  retour.dire('revenir', clesAna);
  assert.equal((await retour.attendre('etat')).moi.score, 10);
});

test('mauvais code, mauvais jeton et messages cassés sont refusés sans planter', async () => {
  const c = await client(), ecran = await client();
  c.dire('rejoindre', { code: '0000', nom: 'Ana' });
  assert.match(await c.attendre('erreur'), /code/);
  ecran.dire('creer');
  const { code } = await ecran.attendre('animateur');
  c.dire('animer', { code, jeton: 'x'.repeat(32) });
  await c.attendre('inconnue');
  c.dire('revenir', { code, id: 1, secret: 'x' });
  await c.attendre('inconnue');
  for (const brut of ['{', 'null', '[]', '{"t":"__proto__"}', '{"t":"reveler"}']) c.ws.send(brut);
  c.dire('rejoindre', { code, nom: 'Ana', couleur: 99 });
  assert.equal((await c.attendre('etat')).moi.couleur, 0);
});

test('les pages sont servies, pas les fichiers du projet', async () => {
  const statut = async (c) => (await fetch(`http://127.0.0.1:${port}${c}`)).status;
  assert.deepEqual(await Promise.all(['/', '/animer', '/jouer?partie=1234', '/telecommande', '/style.css', '/logo.svg', '/fonts/atkinson-400.woff2'].map(statut)), Array(7).fill(200));
  assert.deepEqual(await Promise.all(['/questions.json', '/server.js', '/..%2fpackage.json', '/fonts/../../game.js'].map(statut)), Array(4).fill(404));
});

test('en ligne : il faut le mot de passe pour lancer une partie, pas pour jouer, et on ne devine pas les codes', async () => {
  const d2 = mkdtempSync(join(tmpdir(), 'buzzy-'));
  const s2 = creerServeur({ dossier: d2, voix, motDePasse: 'secret' });
  await once(s2.serveur.listen(0, '127.0.0.1'), 'listening');
  const p2 = s2.serveur.address().port;
  const depuis = (ip) => client(p2, { host: 'buzzy.example', 'cf-connecting-ip': ip });
  const anim = await depuis('192.0.2.1'), joueur = await depuis('192.0.2.2'), pirate = await depuis('192.0.2.3');
  anim.dire('creer');
  assert.equal(await anim.attendre('porte'), '');
  anim.dire('creer', { motDePasse: 'non' });
  assert.match(await anim.attendre('porte'), /bon mot de passe/);
  anim.dire('creer', { motDePasse: 'secret' });
  const { code } = await anim.attendre('animateur');
  joueur.dire('rejoindre', { code, nom: 'Ana' });
  await joueur.attendre('joueur');
  for (let i = 0; i < 20; i++) pirate.dire('rejoindre', { code: '0000', nom: 'x' });
  pirate.dire('rejoindre', { code, nom: 'x' });
  await pirate.attendre('erreur', (m) => /Trop/.test(m));
  assert.equal(s2.parties.get(code).partie.joueurs.size, 1);
  for (const c of s2.wss.clients) c.terminate();
  s2.serveur.close();
  rmSync(d2, { recursive: true, force: true });
});

test('la langue des joueurs est connue avant d\'entrer, et suit le choix de l\'animateur', async () => {
  const ecran = await client(), tel = await client();
  ecran.dire('creer', { langue: 'en' });
  const { code } = await ecran.attendre('animateur');
  const e = await ecran.attendre('etat');
  assert.deepEqual([e.reglages.langue, e.quiz.langue], ['en', 'en']);
  tel.dire('langue', { code });
  assert.equal(await tel.attendre('langue'), 'en');
  tel.dire('rejoindre', { code, nom: 'Ana' });
  ecran.dire('regler', { reglages: { langue: 'fr' } });
  assert.equal((await tel.attendre('etat', (x) => x.reglages.langue === 'fr')).quiz.langue, 'en');
});
