import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Quiz, jouable } from '../quiz.js';
import { Voix, aDire, enLettres } from '../voix.js';
import { creerServeur } from '../server.js';

const DEPART = JSON.parse(readFileSync(new URL('../questions.json', import.meta.url), 'utf8'));
const temp = () => { const d = mkdtempSync(join(tmpdir(), 'buzzy-')); test.after(() => rmSync(d, { recursive: true, force: true })); return d; };

test('toutes les questions de départ sont jouables', () => {
  const q = new Quiz(temp(), DEPART);
  assert.equal(q.aJouer().questions.length, DEPART.questions.length);
});

test('une question incomplète est gardée, mais pas jouée', () => {
  const d = temp(), s = new Quiz(d, DEPART);
  const q = s.creer({ titre: ' Cuisine ' });
  s.modifier(q.id, { version: 1, titre: q.titre, questions: [
    { type: 'choix', texte: 'Quoi ?', choix: [{ texte: 'a' }, { texte: '' }, { texte: 'c' }], bonne: 2 },
    { type: 'choix', texte: 'Quoi ?', choix: [{ texte: 'a' }, { texte: '' }, { texte: 'c' }], bonne: 1 },
    { type: 'buzzer', texte: 'Qui ?' }, { type: 'vf', texte: 'Le ciel est bleu.', vrai: false }, { type: 'zzz' },
  ] });
  const relu = new Quiz(d, DEPART);
  assert.equal(relu.trouver(q.id).questions.length, 5);
  const jeu = relu.aJouer(q.id).questions;
  assert.deepEqual(jeu.map((x) => [x.choix.length, x.bonne]), [[2, 1], [2, 1]]);
  assert.equal(jeu[0].lecture, 'Quoi ? a, ou c ?');
  assert.ok(existsSync(join(d, 'quiz.json.bak')));
});

test('deux personnes sur le même quiz : la seconde est prévenue au lieu d\'écraser', () => {
  const s = new Quiz(temp(), DEPART), q = s.creer({});
  s.modifier(q.id, { version: 1, titre: 'A', questions: [] });
  assert.throws(() => s.modifier(q.id, { version: 1, titre: 'B', questions: [] }), { statut: 409 });
  assert.equal(s.trouver(q.id).titre, 'A');
});

test('les champs dangereux ou trop longs sont nettoyés', () => {
  const s = new Quiz(temp(), DEPART), q = s.creer({ questions: [{ texte: 'x'.repeat(999), photo: '../../server.js', notes: [['a', 1], [60, 1]], id: '"><b>' }] });
  const [r] = q.questions;
  assert.equal(r.texte.length, 160);
  assert.equal(r.photo, '');
  assert.deepEqual(r.notes, [[60, 1]]);
  assert.match(r.id, /^[0-9a-f]{12}$/);
  assert.equal(jouable(r), null);
});

async function demarrer(options) {
  const dossier = temp();
  const { serveur } = creerServeur({ dossier, voix: new Voix({ cache: join(dossier, 'v'), moteur: null }), ...options });
  await once(serveur.listen(0, '127.0.0.1'), 'listening');
  test.after(() => serveur.close());
  const { port } = serveur.address();
  return (method, path, { corps, entetes = {}, hote = `localhost:${port}` } = {}) => new Promise((ok, non) => {
    const r = http.request({ port, host: '127.0.0.1', method, path, headers: { host: hote, ...entetes } }, async (res) => {
      const b = []; for await (const m of res) b.push(m);
      const t = Buffer.concat(b);
      ok({ statut: res.statusCode, type: res.headers['content-type'], json: () => JSON.parse(t), octets: t });
    });
    r.on('error', non);
    r.end(corps && !Buffer.isBuffer(corps) ? JSON.stringify(corps) : corps);
  });
}

test('éditer depuis le PC : créer, modifier, supprimer', async () => {
  const dire = await demarrer();
  const q = (await dire('POST', '/api/quiz', { corps: { titre: 'Sécurité' } })).json();
  const m = await dire('PUT', `/api/quiz/${q.id}`, { corps: { ...q, questions: [{ type: 'vf', texte: 'Oui' }] } });
  assert.equal(m.json().version, 2);
  assert.equal((await dire('PUT', `/api/quiz/${q.id}`, { corps: q })).statut, 409);
  assert.equal((await dire('PUT', `/api/quiz/${q.id}`, { corps: Buffer.from('{') })).statut, 400);
  assert.equal((await dire('DELETE', `/api/quiz/${q.id}`)).statut, 200);
  assert.equal((await dire('GET', '/api/quiz')).json().quiz.length, 1);
});

test('les joueurs du réseau et les autres sites ne voient pas les réponses', async () => {
  const dire = await demarrer();
  assert.equal((await dire('GET', '/api/quiz', { hote: '192.0.2.10:3210' })).statut, 403);
  assert.equal((await dire('GET', '/api/quiz', { entetes: { 'x-forwarded-for': '1.2.3.4' } })).statut, 403);
  assert.equal((await dire('DELETE', '/api/quiz/x', { entetes: { origin: 'https://ailleurs.example' } })).statut, 403);
  assert.equal((await dire('GET', '/data/quiz.json')).statut, 404);
});

test('avec un mot de passe, on peut éditer à distance', async () => {
  const dire = await demarrer({ motDePasse: 'miel doré' });
  const avec = (mdp) => dire('GET', '/api/quiz', { hote: 'buzzy.example', entetes: { 'x-buzzy-mot-de-passe': encodeURIComponent(mdp) } });
  assert.equal((await avec('non')).statut, 401);
  assert.equal((await avec('miel doré')).statut, 200);
});

test('photos : une vraie image est acceptée puis servie, le reste est refusé', async () => {
  const dire = await demarrer();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const { photo } = (await dire('POST', '/api/images', { corps: png })).json();
  const r = await dire('GET', `/images/${photo}`);
  assert.equal(r.type, 'image/png');
  assert.ok(r.octets.equals(png));
  assert.equal((await dire('POST', '/api/images', { corps: Buffer.from('<svg onload=alert(1)>') })).statut, 415);
  assert.equal((await dire('GET', '/images/000000000000000000000000.png')).statut, 404);
});

test('voix : chaque texte n\'est fabriqué qu\'une fois, et un échec n\'empêche pas la suite', async () => {
  let appels = 0;
  const moteur = { timbres: [{ id: 3 }], dire: async (t) => { appels++; if (t === 'casse') throw new Error('x'); return Buffer.from(t); } };
  const v = new Voix({ cache: temp(), moteur });
  const cle = (t) => v.adresse(t, 99).slice(6, -4);
  await assert.rejects(v.son(cle('casse')));
  const [a, b] = await Promise.all([v.son(cle('« Bonjour… »')), v.son(cle('« Bonjour… »'))]);
  assert.equal(a.toString(), 'Bonjour.');
  assert.ok(a.equals(b) && (await v.son(cle('« Bonjour… »'))).equals(a));
  assert.equal(appels, 2);
  assert.equal(await v.son('0'.repeat(24)), null);
});

test('voix : nombres, heures et prix sont écrits en toutes lettres', () => {
  assert.deepEqual([0, 21, 71, 80, 81, 91, 99, 100, 112, 200, 250, 1000, 2026, 80000].map(enLettres), ['zéro', 'vingt et un', 'soixante et onze', 'quatre-vingts', 'quatre-vingt-un', 'quatre-vingt-onze', 'quatre-vingt-dix-neuf', 'cent', 'cent douze', 'deux cents', 'deux cent cinquante', 'mille', 'deux mille vingt-six', 'quatre-vingt mille']);
  assert.equal(aDire('Quel numéro ? 15, 17, ou 18 ?'), 'Quel numéro ? quinze, dix-sept, ou dix-huit ?');
  assert.equal(aDire('À 8h30, 1 500 € ou 3,5 % ?'), 'À huit heures trente, mille cinq cents euros ou trois virgule cinq pour cent ?');
});

test('voix : ce qu\'on demande à écouter passe avant les sons préparés d\'avance', async () => {
  const ordre = [];
  const v = new Voix({ cache: temp(), moteur: { timbres: [{ id: 0 }], dire: async (t) => { ordre.push(t); return Buffer.from(t); } } });
  for (const t of ['a', 'b', 'c', 'd']) v.preparer(t);
  await v.son(v.adresse('d').slice(6, -4));
  assert.deepEqual(ordre.slice(0, 2), ['a', 'd']);
  await v.son(v.adresse('c').slice(6, -4));
  await v.son(v.adresse('b').slice(6, -4));
  assert.equal(ordre.length, 4);
});

test('trop de mauvais mots de passe : on est freiné, même avec le bon', async () => {
  const dire = await demarrer({ motDePasse: 'bon' });
  const avec = (mdp, ip) => dire('GET', '/api/quiz', { hote: 'buzzy.example', entetes: { 'x-buzzy-mot-de-passe': mdp, 'cf-connecting-ip': ip } }).then((r) => r.statut);
  await Promise.all(Array.from({ length: 20 }, () => avec('non', '192.0.2.1')));
  assert.equal(await avec('bon', '192.0.2.1'), 429);
  assert.equal(await avec('bon', '192.0.2.2'), 200);
});

test('les pages pointent vers des scripts versionnés', async () => {
  const dire = await demarrer();
  const page = (await dire('GET', '/animer')).octets.toString();
  const [, script] = page.match(/src="(\/v\/[0-9a-f]{12}\/animer\.js)"/);
  assert.equal((await dire('GET', script)).statut, 200);
  assert.equal((await dire('HEAD', '/')).statut, 200);
  assert.equal((await dire('GET', script.replace('animer.js', 'commun.js'))).statut, 200);
  assert.equal((await dire('GET', script.replace('animer.js', 'fonts/atkinson-400.woff2'))).type, 'font/woff2');
  assert.doesNotMatch(page, /(src|href)="\/[\w-]+\.(js|css)"/);
  assert.deepEqual((await dire('GET', '/api/sante', { hote: 'buzzy.example' })).json(), { ok: true });
});
