import http from 'node:http';
import dgram from 'node:dgram';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { WebSocketServer } from 'ws';
import QRCode from 'qrcode';
import { Partie } from './game.js';
import { Quiz, Refus } from './quiz.js';
import { Voix } from './voix.js';

const DEPARTS = ['questions.json', 'questions.en.json'].map((f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8')));
const DUREE_VIE = 4 * 3600e3; // une partie sans activité est oubliée après 4 h
const PAGES = { '/': 'index.html', '/animer': 'animer.html', '/jouer': 'jouer.html', '/telecommande': 'telecommande.html', '/editeur': 'editeur.html' };
const FICHIERS = ['style.css', 'editeur.css', 'commun.js', 'langues.js', 'accueil.js', 'animer.js', 'jouer.js', 'telecommande.js', 'editeur.js', 'logo.svg', 'fonts/atkinson-400.woff2', 'fonts/atkinson-700.woff2'];
const MIME = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', svg: 'image/svg+xml', woff2: 'font/woff2', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', wav: 'audio/wav' };
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const MAX_PARTIES = 200;
const LOCAUX = ['localhost', '127.0.0.1', '[::1]'];

// Adresse du PC sur le réseau local. « connect » en UDP n'envoie rien : il fait seulement choisir la bonne carte réseau.
function adresseLocale() {
  return new Promise((ok) => {
    const s = dgram.createSocket('udp4');
    const fin = (a) => { try { s.close(); } catch { /* déjà fermé */ } ok(a); };
    s.once('error', () => fin('localhost'));
    s.connect(53, '192.0.2.1', () => fin(s.address().address));
  });
}

// Les scripts et styles sont servis sous /v/<version>/ : un cache (Cloudflare…) ne peut jamais mélanger deux versions.
const PUBLIC = new URL('./public/', import.meta.url);
const VERSION = readdirSync(PUBLIC).filter((f) => /\.(js|css|html)$/.test(f)).sort()
  .reduce((h, f) => h.update(readFileSync(new URL(f, PUBLIC))), createHash('sha256')).digest('hex').slice(0, 12);

// Compte les erreurs (mauvais code, mauvais mot de passe) par adresse : 20 par minute au plus.
class Frein {
  constructor() { this.essais = new Map(); }
  bloque(ip) { const e = this.essais.get(ip); return !!e && e.fin > Date.now() && e.n >= 20; }
  noter(ip) {
    const e = this.essais.get(ip);
    if (e && e.fin > Date.now()) e.n++; else this.essais.set(ip, { n: 1, fin: Date.now() + 60e3 });
  }
  menage() { for (const [ip, e] of this.essais) if (e.fin <= Date.now()) this.essais.delete(ip); }
}
const adresseDe = (req) => String(req.headers['cf-connecting-ip'] ?? req.headers['x-forwarded-for']?.split(',').at(-1).trim() ?? req.socket.remoteAddress);
const TROP = 'Trop d\'essais. Attends une minute.';

const empreinte = (v) => createHash('sha256').update(String(v ?? '')).digest();
const egal = (a, b) => typeof a === 'string' && timingSafeEqual(empreinte(a), empreinte(b));

async function lireCorps(req, max) {
  const morceaux = [];
  let taille = 0;
  for await (const m of req) {
    taille += m.length;
    if (taille > max) throw new Refus(413, 'C\'est trop lourd.');
    morceaux.push(m);
  }
  return Buffer.concat(morceaux);
}

function typeImage(b) {
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  return null;
}

export function creerServeur({
  urlPublique = process.env.BUZZY_URL,
  motDePasse = process.env.BUZZY_MOT_DE_PASSE,
  dossier = process.env.BUZZY_DATA || fileURLToPath(new URL('./data', import.meta.url)),
  voix = new Voix({ cache: join(dossier, 'voix-cache') }),
} = {}) {
  const parties = new Map(); // code → { partie, clients, minuteur, vu }
  const quiz = new Quiz(dossier, DEPARTS);
  const images = join(dossier, 'images');
  const frein = new Frein();

  const estSurPlace = (req) => {
    const hote = new URL(`http://${req.headers.host}`).hostname;
    return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) && LOCAUX.includes(hote) && !req.headers['x-forwarded-for'];
  };

  // ---------- qui peut modifier les questions ? ----------
  // Sans mot de passe : seulement depuis l'ordinateur qui fait tourner Buzzy (sinon les joueurs verraient les réponses).
  function verifierAcces(req) {
    const hote = new URL(`http://${req.headers.host}`);
    // Une autre page web ouverte dans le même navigateur ne doit pas pouvoir agir ici.
    if (req.headers.origin && new URL(req.headers.origin).host !== hote.host) throw new Refus(403, 'Accès refusé.');
    if (estSurPlace(req)) return;
    if (!motDePasse) throw new Refus(403, 'Les questions se modifient depuis l\'ordinateur qui fait tourner Buzzy.');
    if (frein.bloque(adresseDe(req))) throw new Refus(429, TROP);
    let recu = '';
    try { recu = decodeURIComponent(req.headers['x-buzzy-mot-de-passe'] ?? ''); } catch { /* illisible : refusé plus bas */ }
    if (egal(recu, motDePasse)) return;
    if (recu) frein.noter(adresseDe(req));
    throw new Refus(401, 'Mot de passe demandé.');
  }

  async function api(req, res, url) {
    verifierAcces(req);
    const [, , ressource, id] = url.pathname.split('/');
    const json = async () => {
      try { const o = JSON.parse(await lireCorps(req, 1e6)); if (o && typeof o === 'object') return o; } catch (e) { if (e instanceof Refus) throw e; }
      throw new Refus(400, 'Demande illisible.');
    };
    const rendre = (o) => res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(o));
    const route = `${req.method} ${ressource}${id ? '/:id' : ''}`;
    if (route === 'GET quiz') return rendre({ quiz: quiz.liste, voix: !!voix.essais() });
    if (route === 'POST quiz') { const q = quiz.creer(await json()); annoncerQuiz(); return rendre(q); }
    if (route === 'PUT quiz/:id') { const q = quiz.modifier(id, await json()); annoncerQuiz(); return rendre(q); }
    if (route === 'DELETE quiz/:id') { quiz.supprimer(id); annoncerQuiz(); return rendre({}); }
    if (route === 'POST voix') { const { texte, vitesse, langue } = await json(); return rendre({ url: voix.adresse(String(texte ?? '').slice(0, 500), vitesse, langue) }); }
    if (route === 'POST images') {
      const b = await lireCorps(req, 6e6);
      const ext = typeImage(b);
      if (!ext) throw new Refus(415, 'Ce fichier n\'est pas une image.');
      const nom = `${empreinteFichier(b)}.${ext}`;
      await mkdir(images, { recursive: true });
      await writeFile(join(images, nom), b);
      return rendre({ photo: nom });
    }
    throw new Refus(404, 'Introuvable.');
  }
  const empreinteFichier = (b) => createHash('sha256').update(b).digest('hex').slice(0, 24);

  const serveur = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', CSP);
    try {
      const url = new URL(req.url, 'http://x');
      if (url.pathname === '/api/sante') return res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"ok":true}');
      if (url.pathname.startsWith('/api/')) return await api(req, res, url);
      if (!['GET', 'HEAD'].includes(req.method)) throw new Refus(404, 'Page introuvable');
      let m;
      if ((m = url.pathname.match(/^\/images\/([0-9a-f]{24}\.(webp|jpg|png))$/))) {
        const image = await readFile(join(images, m[1]));
        return res.writeHead(200, { 'Content-Type': MIME[m[2]], 'Cache-Control': 'public, max-age=31536000, immutable' }).end(image);
      }
      if ((m = url.pathname.match(/^\/voix\/([0-9a-f]{24})\.wav$/))) {
        const son = await voix.son(m[1]);
        if (!son) throw new Refus(404, 'Son introuvable');
        return res.writeHead(200, { 'Content-Type': MIME.wav, 'Content-Length': son.length, 'Cache-Control': 'public, max-age=31536000, immutable' }).end(son);
      }
      const fichier = url.pathname.replace(/^\/(v\/[0-9a-f]{12}\/)?/, '');
      const nom = PAGES[url.pathname] ?? (FICHIERS.includes(fichier) ? fichier : null);
      if (!nom) throw new Refus(404, 'Page introuvable');
      let corps = await readFile(new URL(nom, PUBLIC));
      if (PAGES[url.pathname]) corps = corps.toString().replace(/(src|href)="\/([\w-]+\.(?:js|css|svg))"/g, `$1="/v/${VERSION}/$2"`);
      const fige = process.env.NODE_ENV === 'production' && url.pathname.startsWith(`/v/${VERSION}/`);
      res.writeHead(200, { 'Content-Type': MIME[nom.split('.').pop()], 'Cache-Control': fige ? 'public, max-age=31536000, immutable' : 'no-cache' }).end(corps);
    } catch (e) {
      const statut = e instanceof Refus ? e.statut : e.code === 'ENOENT' ? 404 : 500;
      if (statut === 500) console.error(e);
      if (res.headersSent) return res.end();
      if (statut === 401) await new Promise((ok) => setTimeout(ok, 400)); // freine les essais de mots de passe
      res.writeHead(statut, { 'Content-Type': 'application/json; charset=utf-8', Connection: 'close' }).end(JSON.stringify({ erreur: statut === 500 ? 'Erreur du serveur.' : e.message }));
    }
  });

  // L'adresse à mettre dans le QR code : celle du réseau local si l'animateur a ouvert « localhost ».
  async function base(req) {
    if (urlPublique) return urlPublique.replace(/\/+$/, '');
    const hote = new URL(`http://${req.headers.host}`);
    if (LOCAUX.includes(hote.hostname)) hote.hostname = await adresseLocale();
    const https = String(req.headers['x-forwarded-proto'] ?? '').startsWith('https');
    return `${https ? 'https' : 'http'}://${hote.host}`;
  }

  const envoyer = (ws, t, d) => { if (ws.readyState === 1) ws.send(JSON.stringify({ t, d })); };

  function diffuser(salle) {
    const { partie, clients } = salle;
    salle.vu = Date.now();
    clearTimeout(salle.minuteur);
    if (partie.fin !== null) salle.minuteur = setTimeout(() => { partie.tic(); diffuser(salle); }, Math.max(20, partie.fin - Date.now() + 20));
    for (const ws of clients) {
      if (ws.role === 'joueur') {
        if (partie.joueurs.has(ws.joueur)) envoyer(ws, 'etat', partie.vueJoueur(ws.joueur));
        else { envoyer(ws, 'retire'); clients.delete(ws); ws.role = null; }
      } else envoyer(ws, 'etat', partie.vueAnimateur(ws.role === 'telecommande'));
    }
  }

  // Un quiz a changé : les grands écrans qui attendent à l'accueil se mettent à jour.
  function annoncerQuiz() {
    for (const salle of parties.values()) {
      if (salle.partie.phase === 'salon') salle.partie.charger(quiz.aJouer(salle.partie.quiz.id));
      for (const ws of salle.clients) if (ws.role === 'ecran') envoyer(ws, 'quiz', quiz.resume());
      diffuser(salle);
    }
  }

  // Fabrique les voix d'avance, pour qu'aucune question n'attende.
  function preparerVoix(partie, combien = Infinity) {
    if (partie.reglages.voix) for (const q of partie.questions.slice(0, combien)) voix.preparer(q.lecture, partie.reglages.vitesse, partie.quiz.langue);
  }

  function entrer(ws, salle, role, joueur) {
    quitter(ws);
    Object.assign(ws, { salle, role, joueur });
    salle.clients.add(ws);
    if (role === 'joueur') salle.partie.joueurs.get(joueur).present = true;
  }

  function quitter(ws) {
    const { salle, joueur } = ws;
    if (!salle) return;
    salle.clients.delete(ws);
    const j = salle.partie.joueurs.get(joueur);
    if (j && ![...salle.clients].some((c) => c.joueur === joueur)) j.present = false;
    ws.salle = ws.role = ws.joueur = null;
    diffuser(salle);
  }

  const actionsAnimateur = {
    regler: (p, m) => { p.regler(m.reglages); preparerVoix(p, 2); },
    quiz: (p, m) => { if (quiz.trouver(m.id)) p.charger(quiz.aJouer(m.id)); preparerVoix(p, 2); },
    suivante: (p, m) => { p.suivante(m.index); if (p.index === 0) preparerVoix(p); },
    reveler: (p) => p.reveler(),
    montrer: (p) => p.montrer(),
    juger: (p, m) => p.juger(m.juste === true),
    retirer: (p, m) => p.retirer(m.id),
    accueil: (p) => { p.accueil(); p.charger(quiz.aJouer(p.quiz.id)); preparerVoix(p, 2); },
  };
  const actionsJoueur = {
    buzzer: (p, m, id) => p.buzzer(id),
    repondre: (p, m, id) => p.repondre(id, m.choix),
    equipe: (p, m, id) => p.changerEquipe(id, m.equipe),
  };

  async function traiter(ws, m, req) {
    const ip = adresseDe(req);
    if (['creer', 'rejoindre', 'animer', 'revenir', 'langue'].includes(m.t) && frein.bloque(ip)) return envoyer(ws, m.t === 'creer' ? 'porte' : 'erreur', TROP);
    if (m.t === 'creer') {
      // Avec un mot de passe, seuls les animateurs lancent des parties. Les joueurs n'en ont jamais besoin.
      if (motDePasse && !estSurPlace(req) && !egal(m.motDePasse, motDePasse)) {
        if (m.motDePasse) frein.noter(ip);
        return envoyer(ws, 'porte', m.motDePasse ? 'Ce n\'est pas le bon mot de passe.' : '');
      }
      if (parties.size >= MAX_PARTIES) return envoyer(ws, 'porte', 'Il y a trop de parties en cours. Réessaie plus tard.');
      let code;
      do code = String(randomInt(1000, 10000)); while (parties.has(code));
      const partie = new Partie(code, quiz.aJouer(m.quiz, m.langue));
      partie.adresseVoix = (q) => voix.adresse(q.lecture, partie.reglages.vitesse, partie.quiz.langue);
      partie.regler({ vitesse: m.vitesse, langue: m.langue });
      preparerVoix(partie, 2);
      parties.set(code, { partie, clients: new Set(), vu: Date.now() });
      m = { t: 'animer', code, jeton: partie.jeton };
    }
    const salle = parties.get(String(m.code ?? '')) ?? null;
    if (m.t === 'animer') {
      if (!salle || !egal(m.jeton, salle.partie.jeton)) { frein.noter(ip); return envoyer(ws, 'inconnue'); }
      const b = await base(req);
      const lien = `${b}/jouer?partie=${m.code}`;
      const telecommande = `${b}/telecommande#${m.code}.${m.jeton}`;
      const qr = (t) => QRCode.toString(t, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
      entrer(ws, salle, m.telecommande ? 'telecommande' : 'ecran');
      envoyer(ws, 'quiz', quiz.resume());
      envoyer(ws, 'animateur', { code: m.code, jeton: m.jeton, adresse: b.replace(/^https?:\/\//, ''), lien, qr: await qr(lien), telecommande, qrTelecommande: await qr(telecommande), essais: voix.essais() });
      return diffuser(salle);
    }
    // Le formulaire d'entrée s'affiche dans la langue de la partie, avant même de la rejoindre.
    if (m.t === 'langue') {
      if (!salle) return frein.noter(ip);
      return envoyer(ws, 'langue', salle.partie.reglages.langue);
    }
    if (m.t === 'rejoindre') {
      if (!salle) frein.noter(ip);
      if (!salle) return envoyer(ws, 'erreur', 'Ce code n\'existe pas. Regarde bien le grand écran.');
      let j;
      try { j = salle.partie.rejoindre(m); } catch (e) { return envoyer(ws, 'erreur', e.message); }
      entrer(ws, salle, 'joueur', j.id);
      envoyer(ws, 'joueur', { code: m.code, id: j.id, secret: j.secret });
      return diffuser(salle);
    }
    if (m.t === 'revenir') {
      const j = salle?.partie.joueurs.get(m.id);
      if (!j || !egal(m.secret, j.secret)) return envoyer(ws, 'inconnue');
      entrer(ws, salle, 'joueur', j.id);
      return diffuser(salle);
    }
    const actions = ws.role === 'joueur' ? actionsJoueur : ws.role ? actionsAnimateur : {};
    if (!ws.salle || !Object.hasOwn(actions, m.t)) return;
    actions[m.t](ws.salle.partie, m, ws.joueur);
    diffuser(ws.salle);
  }

  const wss = new WebSocketServer({ server: serveur, path: '/ws', maxPayload: 4096 });
  wss.on('error', () => {}); // déjà signalée par le serveur HTTP
  wss.on('connection', (ws, req) => {
    ws.vivant = true;
    ws.on('pong', () => { ws.vivant = true; });
    ws.on('error', () => {});
    ws.on('close', () => quitter(ws));
    ws.on('message', (brut) => {
      let m;
      try { m = JSON.parse(brut); } catch { return; }
      if (m && typeof m === 'object') traiter(ws, m, req).catch((e) => console.error(e));
    });
  });

  const battement = setInterval(() => {
    for (const ws of wss.clients) { if (!ws.vivant) ws.terminate(); else { ws.vivant = false; ws.ping(); } }
    frein.menage();
    for (const [code, s] of parties) if (!s.clients.size && Date.now() - s.vu > DUREE_VIE) parties.delete(code);
  }, 10e3);
  serveur.on('close', () => { clearInterval(battement); for (const s of parties.values()) clearTimeout(s.minuteur); });
  return { serveur, wss, parties, quiz, voix };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT) || 3210;
  const { serveur, voix } = creerServeur();
  for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => process.exit(0)); // arrêt immédiat dans Docker
  serveur.on('error', (e) => {
    console.error(e.code === 'EADDRINUSE' ? `Buzzy tourne déjà : ouvre http://localhost:${port}\n(Sinon, une autre application utilise le port ${port}.)` : e);
    process.exit(1);
  });
  serveur.listen(port, async () => {
    console.log(`Buzzy est prêt.\n  Sur ce PC       : http://localhost:${port}\n  Sur le réseau   : http://${await adresseLocale()}:${port}\n  Voix naturelle  : ${voix.moteur ? 'oui' : 'non, lance « npm run voix » pour l\'installer'}\n  Mot de passe    : ${process.env.BUZZY_MOT_DE_PASSE ? 'demandé aux animateurs' : 'aucun (à définir avant une mise en ligne)'}`);
  });
}
