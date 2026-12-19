import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Quiz, jouable } from '../quiz.js';
import { Voix, aDire, enLettres } from '../voix.js';
import { changerVitesse, egaliser, enWav, lireWav } from '../son.js';
import { creerServeur } from '../server.js';

const DEPARTS = ['questions.json', 'questions.en.json'].map((f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')));
const temp = () => { const d = mkdtempSync(join(tmpdir(), 'buzzy-')); test.after(() => rmSync(d, { recursive: true, force: true })); return d; };

test('toutes les questions de départ sont jouables', () => {
  const q = new Quiz(temp(), DEPARTS);
  for (const d of DEPARTS) assert.equal(q.aJouer(null, d.langue).questions.length, d.questions.length);
});

test('une question incomplète est gardée, mais pas jouée', () => {
  const d = temp(), s = new Quiz(d, DEPARTS);
  const q = s.creer({ titre: ' Cuisine ' });
  s.modifier(q.id, { version: 1, titre: q.titre, questions: [
    { type: 'choix', texte: 'Quoi ?', choix: [{ texte: 'a' }, { texte: '' }, { texte: 'c' }], bonne: 2 },
    { type: 'choix', texte: 'Quoi ?', choix: [{ texte: 'a' }, { texte: '' }, { texte: 'c' }], bonne: 1 },
    { type: 'buzzer', texte: 'Qui ?' }, { type: 'vf', texte: 'Le ciel est bleu.', vrai: false }, { type: 'zzz' },
  ] });
  const relu = new Quiz(d, DEPARTS);
  assert.equal(relu.trouver(q.id).questions.length, 5);
  const jeu = relu.aJouer(q.id).questions;
  assert.deepEqual(jeu.map((x) => [x.choix.length, x.bonne]), [[2, 1], [2, 1]]);
  assert.equal(jeu[0].lecture, 'Quoi ? a, ou c ?');
  assert.ok(existsSync(join(d, 'quiz.json.bak')));
});

test('deux personnes sur le même quiz : la seconde est prévenue au lieu d\'écraser', () => {
  const s = new Quiz(temp(), DEPARTS), q = s.creer({});
  s.modifier(q.id, { version: 1, titre: 'A', questions: [] });
  assert.throws(() => s.modifier(q.id, { version: 1, titre: 'B', questions: [] }), { statut: 409 });
  assert.equal(s.trouver(q.id).titre, 'A');
});

test('les champs dangereux ou trop longs sont nettoyés', () => {
  const s = new Quiz(temp(), DEPARTS), q = s.creer({ questions: [{ texte: 'x'.repeat(999), photo: '../../server.js', notes: [['a', 1], [60, 1]], id: '"><b>' }] });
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
  assert.equal((await dire('GET', '/api/quiz')).json().quiz.length, 2);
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
  const moteur = { dire: async (t) => { appels++; if (t === 'casse') throw new Error('x'); return Buffer.from(t); } };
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
  const v = new Voix({ cache: temp(), moteur: { dire: async (t) => { ordre.push(t); return Buffer.from(t); } } });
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

test('un quiz anglais est posé et lu en anglais', async () => {
  const s = new Quiz(temp(), DEPARTS);
  const q = s.creer({ titre: 'Safety', langue: 'en', questions: [{ type: 'vf', texte: 'Run.', vrai: false }] });
  const [j] = s.aJouer(q.id).questions;
  assert.equal(j.lecture, 'Run. True, or False?');
  assert.equal(s.modifier(q.id, { version: 1, titre: 'a', questions: [] }).langue, 'en');
  assert.equal(s.creer({ langue: '__proto__' }).langue, 'fr');
  const dits = [];
  const v = new Voix({ cache: temp(), moteur: { dire: async (...a) => { dits.push(a); return Buffer.from('x'); } } });
  assert.notEqual(v.adresse('Pain 15', 90, 'en'), v.adresse('Pain 15', 90, 'fr'));
  await v.son(v.adresse('Pain 15', 90, 'en').slice(6, -4));
  assert.deepEqual(dits.map((d) => d.slice(0, 3)), [['Pain 15', 'en', 90]]);
  assert.notEqual(v.adresse('a', 100, 'fr'), v.adresse('a', 80, 'fr'));
});

test('les quiz d\'avant les langues sont gardés, en français, et le quiz anglais n\'est ajouté qu\'une fois', () => {
  const d = temp();
  writeFileSync(join(d, 'quiz.json'), JSON.stringify({ quiz: [{ id: 'a'.repeat(12), version: 3, titre: 'Le mien', questions: [] }] }));
  const s = new Quiz(d, DEPARTS);
  assert.deepEqual(s.liste.map((q) => [q.titre, q.langue]), [['Le mien', 'fr'], ['Discovery', 'en']]);
  s.supprimer(s.liste[1].id);
  assert.equal(new Quiz(d, DEPARTS).liste.length, 1);
});

test('tous les textes des écrans ont une traduction anglaise', async () => {
  const { EN, traducteur } = await import('../public/langues.js');
  const dossier = new URL('../public/', import.meta.url), manquants = new Set();
  const voir = (t) => { if (/\p{L}/u.test(t) && !Object.hasOwn(EN, t)) manquants.add(t); };
  for (const f of readdirSync(dossier).filter((n) => n.includes('.'))) {
    const s = readFileSync(new URL(f, dossier), 'utf8');
    if (f.endsWith('.html')) {
      const corps = s.replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<option[\s\S]*?<\/option>/g, '');
      for (const [, t] of corps.matchAll(/>([^<]+)</g)) if (/\p{L}/u.test(t) && t.trim() !== 'Buzzy') voir(t.replace(/\s+/g, ' ').trim());
      for (const [, t] of corps.matchAll(/(?:aria-label|title|placeholder)="([^"]+)"/g)) voir(t);
    } else if (/^(animer|jouer|editeur|telecommande|commun)\.js$/.test(f)) {
      for (const [, , t] of s.matchAll(/\b(tj?|message|montrerEntree)\('((?:\\'|[^'])+)'/g)) voir(t.replaceAll("\\'", "'"));
      for (const [, a, b] of s.matchAll(/\btj?\.n\([^,]+, '([^']+)', '([^']+)'/g)) { voir(a); voir(b); }
    }
  }
  for (const f of ['server.js', 'quiz.js', 'game.js']) {
    const s = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    for (const [, t] of s.matchAll(/new (?:Refus\(\d+, |Error\()'((?:\\'|[^'])+)'/g)) if (!/Page|Son/.test(t)) voir(t.replaceAll("\\'", "'"));
    for (const [, t] of s.matchAll(/'(Les (?:Rouges|Bleus|Verts|Violets))'/g)) voir(t);
  }
  assert.deepEqual([...manquants], []);
  for (const [fr, en] of Object.entries(EN)) assert.deepEqual(en.match(/\{\w+\}/g)?.sort(), fr.match(/\{\w+\}/g)?.sort(), fr);
  const en = traducteur('en'), fr = traducteur('fr');
  assert.deepEqual([en.points(0), en.points(1), fr.points(0), en.rang(3), fr.rang(1)], ['0 points', '1 point', '0 point', '3rd', '1er']);
  assert.deepEqual([en.enPhrase('Les Rouges'), fr.enPhrase('Les Rouges')], ['the Reds', 'les Rouges']);
});

test('son : ralentir allonge sans changer la hauteur, éclaircir monte les aigus', () => {
  const sr = 24000, ton = (f, n = sr) => Float32Array.from({ length: n }, (_, i) => 0.3 * Math.sin((2 * Math.PI * f * i) / sr));
  const passages = (x) => { let n = 0; for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) n++; return (n * sr) / x.length; };
  const force = (x) => Math.sqrt(x.slice(2000, -2000).reduce((s, v) => s + v * v, 0) / (x.length - 4000));
  const lent = changerVitesse(ton(200), sr, 0.8);
  assert.equal(lent.length, sr / 0.8);
  assert.ok(Math.abs(passages(lent) - 200) < 4, `hauteur ${passages(lent)}`);
  assert.ok(Math.abs(force(lent) / force(ton(200)) - 1) < 0.05);
  const aigus = [{ type: 'aigus', f: 1300, db: 8 }];
  assert.ok(force(egaliser(ton(6000), sr, aigus)) > 2 * force(ton(6000)));
  assert.ok(Math.abs(force(egaliser(ton(100), sr, aigus)) / force(ton(100)) - 1) < 0.1);
  const relu = lireWav(enWav(ton(200), sr));
  assert.equal(relu.frequence, sr);
  assert.ok(Math.abs(Math.max(...relu.sons) - 0.9) < 0.01);
});
