import test from 'node:test';
import assert from 'node:assert/strict';
import { Partie } from '../game.js';

const QUESTIONS = [
  { type: 'buzzer', texte: 'Qui ?', reponse: 'Moi', explication: 'e' },
  { type: 'choix', texte: 'Quoi ?', choix: [{ texte: 'a' }, { texte: 'b' }], bonne: 1, explication: 'e' },
];
function partie(noms, reglages = {}) {
  const p = new Partie('1234', { id: 'q', titre: 'Essai', questions: QUESTIONS }, () => p.heure);
  p.heure = 1000;
  p.regler(reglages);
  const ids = noms.map((nom, i) => p.rejoindre({ nom, couleur: i }).id);
  return [p, ...ids];
}

test('le premier buzz prend la main, les suivants sont ignorés', () => {
  const [p, a, b] = partie(['Ana', 'Bob']);
  p.suivante();
  assert.equal(p.buzzer(b), true);
  assert.equal(p.buzzer(a), false);
  assert.equal(p.vueAnimateur().main.nom, 'Bob');
  p.juger(true);
  assert.equal(p.phase, 'reponse');
  assert.equal(p.vueJoueur(b).moi.score, 10);
  assert.equal(p.vueJoueur(a).moi.score, 0);
});

test('mauvaise réponse : le joueur est bloqué, les autres peuvent buzzer, puis la réponse tombe', () => {
  const [p, a, b] = partie(['Ana', 'Bob']);
  p.suivante();
  p.buzzer(a); p.juger(false);
  assert.equal(p.phase, 'ouverte');
  assert.equal(p.buzzer(a), false);
  assert.equal(p.buzzer(b), true);
  p.juger(false);
  assert.equal(p.phase, 'reponse');
});

test('en équipe, une erreur bloque toute l\'équipe', () => {
  const [p, a, b, c] = partie(['Ana', 'Bob', 'Cléo'], { equipes: 2 });
  assert.deepEqual([a, b, c].map((id) => p.joueurs.get(id).equipe), [0, 1, 0]);
  p.suivante();
  p.buzzer(a); p.juger(false);
  assert.equal(p.buzzer(c), false);
  assert.equal(p.buzzer(b), true);
  p.juger(true);
  assert.equal(p.vueJoueur(b).moi.score, 10);
});

test('si la réponse a été montrée, une erreur ne rouvre pas la question', () => {
  const [p, a] = partie(['Ana', 'Bob']);
  p.suivante(); p.buzzer(a); p.montrer(); p.juger(false);
  assert.equal(p.phase, 'reponse');
});

test('choix : on peut changer d\'avis avant la réponse, plus après', () => {
  const [p, a, b] = partie(['Ana', 'Bob']);
  p.suivante(); p.reveler(); p.suivante();
  p.repondre(a, 0); p.repondre(a, 1); p.repondre(b, 7);
  assert.equal(p.vueAnimateur().ontRepondu, 1);
  p.reveler();
  p.repondre(b, 1);
  assert.equal(p.vueJoueur(a).moi.score, 10);
  assert.equal(p.vueJoueur(b).moi.score, 0);
  assert.deepEqual(p.vueAnimateur().votes, [0, 1]);
});

test('choix en équipe : les points suivent la part de bonnes réponses', () => {
  const [p, a, b, c] = partie(['Ana', 'Bob', 'Cléo'], { equipes: 2 });
  p.suivante(); p.reveler(); p.suivante();
  p.repondre(a, 1); p.repondre(b, 1); p.repondre(c, 0);
  p.reveler();
  assert.deepEqual(p.scoresEquipes.slice(0, 2), [5, 10]);
});

test('la réponse n\'est jamais envoyée aux joueurs ni au grand écran avant l\'heure', () => {
  const [p, a] = partie(['Ana']);
  p.suivante();
  const fuite = (v) => /"reponse":"|"bonne"|"secret"|Moi/.test(JSON.stringify(v));
  assert.equal(fuite(p.vueJoueur(a)), false);
  assert.equal(fuite(p.vueAnimateur()), false);
  assert.equal(p.vueAnimateur(true).secret, 'Moi');
});

test('chrono : il s\'arrête pendant un buzz, puis donne la réponse à la fin', () => {
  const [p, a] = partie(['Ana', 'Bob'], { chrono: 30 });
  p.suivante();
  p.heure += 20e3; p.buzzer(a);
  p.heure += 60e3;
  assert.equal(p.tic(), false);
  p.juger(false);
  assert.equal(p.vueAnimateur().reste, 10e3);
  p.heure += 10e3;
  assert.equal(p.tic(), true);
  assert.equal(p.phase, 'reponse');
});

test('un double clic ne saute pas de question ; fin, ex æquo et nouvelle partie', () => {
  const [p, a] = partie(['Ana', 'Bob', 'Cléo']);
  p.suivante(-1); p.suivante(-1);
  assert.equal(p.index, 0);
  p.buzzer(a); p.juger(true);
  p.suivante(0); p.reveler(); p.suivante(1);
  assert.equal(p.phase, 'fin');
  assert.deepEqual(p.classement().map((l) => l.rang), [1, 2, 2]);
  p.accueil();
  assert.equal(p.phase, 'salon');
  assert.equal(p.classement()[0].score, 0);
});

test('prénoms : nettoyés, obligatoires, jamais en double', () => {
  const [p] = partie(['Marie']);
  assert.equal(p.rejoindre({ nom: '  marie\n' }).nom, 'marie 2');
  assert.throws(() => p.rejoindre({ nom: '   ' }));
});

test('retirer le joueur qui a la main rend la question aux autres', () => {
  const [p, a] = partie(['Ana', 'Bob']);
  p.suivante(); p.buzzer(a); p.retirer(a);
  assert.equal(p.phase, 'ouverte');
  assert.equal(p.main, null);
});

test('retour à l\'accueil en pleine question : mêmes joueurs et mêmes équipes, scores à zéro', () => {
  const [p, a, b] = partie(['Ana', 'Bob'], { equipes: 2, chrono: 30 });
  p.suivante(); p.buzzer(b); p.juger(true); p.suivante(0); p.repondre(a, 1);
  p.accueil();
  assert.equal(p.phase, 'salon');
  assert.equal(p.vueAnimateur().reste, null);
  assert.deepEqual([...p.joueurs.values()].map((j) => [j.nom, j.equipe, j.score]), [['Ana', 0, 0], ['Bob', 1, 0]]);
  p.charger({ id: 'r', titre: 'Autre', questions: [QUESTIONS[1]] });
  p.suivante(-1);
  assert.equal(p.vueJoueur(a).question.texte, 'Quoi ?');
  assert.equal(p.vueJoueur(a).moi.choix, null);
  p.charger({ id: 'x', titre: '', questions: [] }); // ignoré en cours de partie
  assert.equal(p.quiz.id, 'r');
});

test('un quiz sans question ne démarre pas', () => {
  const [p] = partie(['Ana']);
  p.charger({ id: 'v', titre: 'Vide', questions: [] });
  p.suivante();
  assert.equal(p.phase, 'salon');
});
