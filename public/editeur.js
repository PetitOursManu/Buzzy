import { h, zone, reveillerSon, jouerAir, arreterAir, lire, taire, oublierZones } from './commun.js';
import { choixLangue, langueAppareil, traducteur, traduirePage } from './langues.js';

const $ = (id) => document.getElementById(id);
const TYPES = { vf: 'Vrai ou faux', choix: 'Choix', buzzer: 'Buzzer' };
const EMOJIS = {
  'Travail et sécurité': '🧤 🥽 🦺 👷 🧯 🔥 ⚠️ 🩹 🚑 🧹 🧽 🧼 💦 🔧 🔨 📦 🚚 ♻️ 🗑️ 🪴',
  'Cuisine': '👨‍🍳 🍳 🔪 🥕 🍅 🥖 🧀 🍎 🍌 🍓 🍋 🍍 🍰 🍫 🍯 🍕 ☕ 🍽️ 🧂 🥗',
  'Vie de tous les jours': '💶 🏠 📅 ⏰ 📄 ✉️ 📱 💻 🚌 🚗 🚲 🏖️ 💊 👕 🛒 🔑 ☂️ 💡 🛏️ 🚿',
  'Nature et animaux': '🐝 🐶 🐱 🐴 🐮 🐔 🐟 🦋 🌳 🌻 🌷 🍂 ❄️ ☀️ 🌧️ 🌈 🌍 🌙 ⛰️ 🌊',
  'Loisirs et fêtes': '🎵 🎤 🎬 📺 📷 🎨 ⚽ 🏀 🏊 🚴 🎲 🎁 🎂 🎄 🎃 🎉 🏆 📚 ✈️ 🏰',
  'Personnes et signes': '👍 👎 👏 🤝 👐 😀 😢 😡 😴 🤒 👩‍⚕️ 👩‍🌾 🧑‍💼 ❤️ ✅ ❌ ❓ ⬅️ ➡️ 🛑',
};

let t = traducteur(langueAppareil());
let liste = [];       // tous les quiz
let quiz = null;      // celui qu'on modifie
let choisie = null;   // identifiant de la question ouverte
let mdp = sessionStorage.getItem('buzzy-mdp') ?? '';
let modifie = false, envoi = null, minuteur = null;

// ---------- échanges avec le serveur ----------
async function api(methode, chemin, corps) {
  const brut = corps instanceof Blob;
  const r = await fetch(`/api/${chemin}`, {
    method: methode,
    headers: { ...(mdp ? { 'X-Buzzy-Mot-De-Passe': encodeURIComponent(mdp) } : {}), ...(corps && !brut ? { 'Content-Type': 'application/json' } : {}) },
    body: corps && !brut ? JSON.stringify(corps) : corps,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(t(d.erreur ?? 'Le serveur ne répond pas.')), { statut: r.status });
  return d;
}

const etat = (texte, probleme = false) => { $('etat').textContent = texte; $('etat').classList.toggle('probleme', probleme); };

function changement() {
  modifie = true;
  etat(t('Enregistrement…'));
  clearTimeout(minuteur);
  minuteur = setTimeout(enregistrer, 600);
  dessinerListe();
}
async function enregistrer() {
  clearTimeout(minuteur);
  if (envoi) { await envoi; if (modifie) return enregistrer(); return; }
  if (!modifie || !quiz) return;
  modifie = false;
  const cible = quiz;
  envoi = api('PUT', `quiz/${cible.id}`, cible).then((r) => {
    cible.version = r.version;
    if (!modifie) etat(t('Enregistré'));
  }, (e) => {
    modifie = true;
    if (e.statut === 409) { etat(e.message, true); $('conflit').showModal(); return; }
    etat(t('Pas enregistré : {erreur}', { erreur: e.message }), true);
    minuteur = setTimeout(enregistrer, 4000);
  });
  await envoi;
  envoi = null;
}
window.addEventListener('beforeunload', (ev) => { if (modifie || envoi) ev.preventDefault(); });
$('recharger').onclick = () => { modifie = false; location.reload(); };

// ---------- quiz ----------
async function charger() {
  try {
    ({ quiz: liste } = await api('GET', 'quiz'));
  } catch (e) {
    $('porte').hidden = false;
    $('atelier').hidden = true;
    $('porte-texte').textContent = e.statut === 401 ? (mdp ? t('Ce n\'est pas le bon mot de passe.') : t('Entre le mot de passe pour modifier les questions.')) : e.message;
    $('porte-form').hidden = ![401, 429].includes(e.statut);
    return;
  }
  $('porte').hidden = true;
  $('atelier').hidden = false;
  const voulu = location.hash.slice(1);
  ouvrir(liste.find((q) => q.id === voulu) ?? liste[0] ?? null);
}
$('porte-form').onsubmit = (ev) => { ev.preventDefault(); mdp = $('mdp').value; sessionStorage.setItem('buzzy-mdp', mdp); charger(); };

function ouvrir(q) {
  quiz = q;
  choisie = q?.questions[0]?.id ?? null;
  history.replaceState(null, '', q ? `#${q.id}` : location.pathname);
  etat('');
  dessiner();
}
async function changerDeQuiz(action) {
  await enregistrer();
  if (modifie) return; // l'enregistrement a échoué : on ne perd rien
  try { await action(); } catch (e) { etat(e.message, true); }
}
const ajouterQuiz = (corps) => changerDeQuiz(async () => {
  const q = await api('POST', 'quiz', corps);
  liste.push(q);
  ouvrir(q);
  $('titre').focus(); $('titre').select();
});
$('nouveau').onclick = () => ajouterQuiz({ titre: t('Nouveau quiz'), langue: t.langue });
$('copier').onclick = () => ajouterQuiz({ titre: t('{titre} (copie)', { titre: quiz.titre.slice(0, 50) }), langue: quiz.langue, questions: quiz.questions });
$('choix-quiz').onchange = (ev) => { const id = ev.target.value; changerDeQuiz(() => ouvrir(liste.find((q) => q.id === id))); };
$('titre').oninput = (ev) => { quiz.titre = ev.target.value; changement(); };
$('langue-quiz').onchange = (ev) => { quiz.langue = ev.target.value; changement(); };
$('supprimer').onclick = () => { $('a-supprimer').textContent = t('« {titre} » et toutes ses questions seront supprimés pour de bon.', { titre: quiz.titre }); $('confirmer').showModal(); };
$('oui-supprimer').onclick = () => {
  const id = quiz.id;
  changerDeQuiz(async () => { await api('DELETE', `quiz/${id}`); liste = liste.filter((q) => q.id !== id); ouvrir(liste[0] ?? null); });
};

// ---------- questions ----------
const nouvelId = () => [...crypto.getRandomValues(new Uint8Array(6))].map((n) => n.toString(16).padStart(2, '0')).join('');
const questionVide = (type) => ({ id: nouvelId(), type, texte: '', image: '', photo: '', flou: false, notes: [], explication: '', reponse: '', vrai: true, choix: [{ texte: '', image: '' }, { texte: '', image: '' }, { texte: '', image: '' }], bonne: 0 });

// Ce qui manque pour que la question soit posée pendant la partie.
function manque(q) {
  if (!q.texte.trim()) return t('Écris la question.');
  if (q.type === 'buzzer' && !q.reponse.trim()) return t('Écris la réponse attendue.');
  if (q.type === 'choix') {
    if (q.choix.filter((c) => c.texte.trim()).length < 2) return t('Écris au moins deux réponses.');
    if (!q.choix[q.bonne]?.texte.trim()) return t('Coche la bonne réponse.');
  }
  return null;
}
function ajouterQuestion(type) {
  const q = questionVide(type), i = quiz.questions.findIndex((x) => x.id === choisie);
  quiz.questions.splice(i < 0 ? quiz.questions.length : i + 1, 0, q);
  choisie = q.id;
  changement();
  dessiner();
  $('q-texte').focus();
}
function deplacer(id, vers) {
  const de = quiz.questions.findIndex((q) => q.id === id);
  if (de < 0 || vers < 0 || vers >= quiz.questions.length || de === vers) return;
  quiz.questions.splice(vers, 0, ...quiz.questions.splice(de, 1));
  changement();
  garderPlace($('fiche'), dessiner);
}
function retirer(q) {
  const i = quiz.questions.indexOf(q), dans = quiz;
  quiz.questions.splice(i, 1);
  choisie = (quiz.questions[i] ?? quiz.questions[i - 1])?.id ?? null;
  changement();
  dessiner();
  const toast = $('toast');
  toast.replaceChildren(t('Question supprimée.'), h('button', { class: 'bouton', onclick: () => {
    toast.replaceChildren();
    if (quiz !== dans) return;
    quiz.questions.splice(i, 0, q); choisie = q.id; changement(); dessiner();
  } }, t('Annuler')));
  clearTimeout(toast.minuteur);
  toast.minuteur = setTimeout(() => toast.replaceChildren(), 8000);
}

// ---------- affichage ----------
// Redessiner fait perdre la place au clavier : on la rend au même bouton.
function garderPlace(conteneur, faire) {
  const a = document.activeElement, dedans = conteneur.contains(a);
  const signe = (e) => [e.tagName, e.name, e.getAttribute('aria-label') ?? (e.tagName === 'BUTTON' ? e.textContent : e.parentElement.textContent)].join('|');
  const s = dedans && signe(a);
  faire();
  if (dedans) (conteneur.querySelector('[aria-current]') ?? [...conteneur.querySelectorAll('button, input')].find((e) => signe(e) === s))?.focus();
}
function dessiner() {
  $('choix-quiz').replaceChildren(...liste.map((q) => h('option', { value: q.id, selected: q === quiz }, q.titre)));
  for (const id of ['copier', 'supprimer', 'titre', 'choix-quiz', 'langue-quiz']) $(id).disabled = !quiz;
  $('titre').value = quiz?.titre ?? '';
  $('langue-quiz').value = quiz?.langue ?? 'fr';
  $('jouer').hidden = !quiz;
  if (quiz) $('jouer').href = `/animer?quiz=${quiz.id}`;
  dessinerListe();
  dessinerFiche();
}

let glissee = null;
function dessinerListe() {
  const option = [...$('choix-quiz').options].find((o) => o.value === quiz?.id);
  if (option) option.textContent = quiz.titre;
  $('ajouts').hidden = !quiz;
  garderPlace($('questions'), () => zone($('questions'), [choisie, quiz?.questions.map((q) => [q.id, q.texte, q.image, q.photo, q.type, manque(q)])], () => (quiz?.questions ?? []).map((q, i) =>
    h('li', {
      draggable: 'true', 'data-id': q.id,
      ondragstart: (ev) => { glissee = q.id; ev.dataTransfer.effectAllowed = 'move'; },
      ondragover: (ev) => { if (glissee) { ev.preventDefault(); ev.currentTarget.classList.add('cible'); } },
      ondragleave: (ev) => ev.currentTarget.classList.remove('cible'),
      ondrop: (ev) => { ev.preventDefault(); const g = glissee; glissee = null; deplacer(g, i); },
      ondragend: () => { glissee = null; },
    },
    h('button', { class: 'ligne', 'aria-current': q.id === choisie ? 'true' : null, onclick: () => { choisie = q.id; dessiner(); } },
      h('span', { class: 'numero' }, String(i + 1)),
      q.photo ? h('img', { src: `/images/${q.photo}`, alt: '' }) : h('span', { class: 'ico', 'aria-hidden': 'true' }, q.image || '·'),
      h('span', { class: 'resume' }, q.texte || t('Question sans texte'), h('small', { class: manque(q) ? 'attention' : '' }, manque(q) ? t('À compléter') : t(TYPES[q.type]))))))));
}

function champ(q, cle, label, aide, max, suite) {
  const id = `q-${cle}`;
  return h('div', { class: 'bloc' }, h('label', { for: id }, label), aide && h('p', { class: 'aide', id: `${id}-aide` }, aide),
    h('input', { id, value: q[cle], maxlength: max, 'aria-describedby': aide ? `${id}-aide` : null, oninput: (ev) => { q[cle] = ev.target.value; changement(); verifier(q); } }), suite);
}
function verifier(q) { const m = manque(q); $('manque').textContent = m ? t('{manque} En attendant, elle ne sera pas posée.', { manque: m }) : ''; }

function dessinerFiche() {
  taire();
  arreterAir();
  const q = quiz?.questions.find((x) => x.id === choisie);
  if (!q) {
    $('fiche').replaceChildren(h('p', { class: 'vide-fiche' }, quiz ? t('Ajoute une première question avec les boutons de la liste.') : t('Crée un quiz pour commencer.')));
    return;
  }
  const i = quiz.questions.indexOf(q);
  const maj = () => { changement(); garderPlace($('fiche'), dessinerFiche); };
  const corps = [];

  if (q.type === 'vf') corps.push(h('fieldset', { class: 'bloc' }, h('legend', {}, t('La bonne réponse')),
    h('div', { class: 'deux' }, [[true, t('👍 Vrai')], [false, t('👎 Faux')]].map(([v, texte]) => h('label', { class: 'option' }, h('input', { type: 'radio', name: 'vrai', checked: q.vrai === v, onchange: () => { q.vrai = v; changement(); } }), texte)))));
  if (q.type === 'buzzer') corps.push(champ(q, 'reponse', t('La réponse attendue'), t('Seul l\'animateur la voit, jusqu\'à la fin de la question.'), 80));
  if (q.type === 'choix') corps.push(h('fieldset', { class: 'bloc' }, h('legend', {}, t('Les réponses')), h('p', { class: 'aide' }, t('Coche la bonne. Une case vide n\'est pas affichée.')),
    q.choix.map((c, n) => h('div', { class: 'reponse' },
      h('input', { type: 'radio', name: 'bonne', checked: q.bonne === n, 'aria-label': t('La réponse {n} est la bonne', { n: n + 1 }), onchange: () => { q.bonne = n; changement(); verifier(q); } }),
      h('input', { value: c.texte, maxlength: 60, 'aria-label': t('Réponse {n}', { n: n + 1 }), placeholder: t('Réponse {n}', { n: n + 1 }), oninput: (ev) => { c.texte = ev.target.value; changement(); verifier(q); } }),
      h('button', { type: 'button', class: 'carre', 'aria-label': t('Image de la réponse {n}', { n: n + 1 }), title: t('Choisir une image'), onclick: () => choisirEmoji((e) => { c.image = e; maj(); }) }, c.image || '＋'),
      q.choix.length > 2 && h('button', { type: 'button', class: 'carre discret', 'aria-label': t('Enlever la réponse {n}', { n: n + 1 }), title: t('Enlever'), onclick: () => { q.choix.splice(n, 1); if (q.bonne === n) q.bonne = 0; else if (q.bonne > n) q.bonne--; maj(); } }, '×'))),
    q.choix.length < 4 && h('button', { type: 'button', class: 'bouton petit', onclick: () => { q.choix.push({ texte: '', image: '' }); maj(); } }, t('Ajouter une réponse'))));

  const fichier = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (ev) => {
    const f = ev.target.files[0];
    if (!f) return;
    etat(t('Envoi de la photo…'));
    try { q.photo = (await api('POST', 'images', await reduire(f))).photo; maj(); } catch (e) { etat(e.message, true); }
  } });
  corps.push(h('fieldset', { class: 'bloc' }, h('legend', {}, t('L\'image sur le grand écran')),
    h('div', { class: 'image' },
      h('div', { class: 'apercu' }, q.photo ? h('img', { src: `/images/${q.photo}`, alt: t('Photo choisie') }) : q.image || h('small', {}, t('Aucune'))),
      h('div', { class: 'boutons' },
        h('button', { type: 'button', class: 'bouton petit', onclick: () => choisirEmoji((e) => { q.image = e; q.photo = ''; maj(); }) }, t('Choisir un dessin')),
        h('button', { type: 'button', class: 'bouton petit', onclick: () => fichier.click() }, t('Mettre une photo')),
        (q.photo || q.image) && h('button', { type: 'button', class: 'bouton petit', onclick: () => { q.photo = ''; q.image = ''; maj(); } }, t('Enlever')), fichier)),
    q.type === 'buzzer' && (q.photo || q.image) && h('label', { class: 'option simple' }, h('input', { type: 'checkbox', checked: q.flou, onchange: (ev) => { q.flou = ev.target.checked; changement(); } }), t('Image floue au début, de plus en plus nette'))));

  if (q.type === 'buzzer' && q.notes.length) corps.push(h('div', { class: 'bloc' }, h('strong', {}, t('Un air est joué avec cette question')),
    h('div', { class: 'boutons' }, h('button', { type: 'button', class: 'bouton petit', onclick: () => { reveillerSon(); setTimeout(() => jouerAir(q.notes), 60); } }, t('Écouter l\'air')),
      h('button', { type: 'button', class: 'bouton petit', onclick: () => { q.notes = []; maj(); } }, t('Enlever l\'air')))));
  corps.push(champ(q, 'explication', t('L\'explication (facultatif)'), t('Une phrase courte, affichée avec la bonne réponse.'), 160));

  $('fiche').replaceChildren(
    h('div', { class: 'fiche-haut' }, h('h2', {}, t('Question {n}', { n: i + 1 })),
      h('div', { class: 'boutons' },
        h('button', { class: 'carre', 'aria-label': t('Monter la question'), title: t('Monter'), disabled: i === 0, onclick: () => deplacer(q.id, i - 1) }, '↑'),
        h('button', { class: 'carre', 'aria-label': t('Descendre la question'), title: t('Descendre'), disabled: i === quiz.questions.length - 1, onclick: () => deplacer(q.id, i + 1) }, '↓'),
        h('button', { class: 'bouton petit', onclick: () => { const c = { ...structuredClone(q), id: nouvelId() }; quiz.questions.splice(i + 1, 0, c); choisie = c.id; changement(); dessiner(); } }, t('Dupliquer')),
        h('button', { class: 'bouton petit', onclick: () => retirer(q) }, t('Supprimer')))),
    h('p', { class: 'attention', id: 'manque', role: 'status' }),
    h('fieldset', { class: 'bloc' }, h('legend', {}, t('Comment on répond')),
      h('div', { class: 'deux' }, Object.entries(TYPES).map(([type, nom]) => h('label', { class: 'option' }, h('input', { type: 'radio', name: 'type', checked: q.type === type, onchange: () => { q.type = type; maj(); } }), t(nom))))),
    champ(q, 'texte', t('La question'), t('Une phrase courte, avec des mots simples.'), 160,
      h('button', { type: 'button', class: 'bouton petit', onclick: () => ecouter(q) }, t('Écouter'))),
    ...corps);
  verifier(q);
}

async function ecouter(q) {
  const en = quiz.langue === 'en';
  const rep = q.type === 'vf' ? (en ? ['True', 'False'] : ['Vrai', 'Faux']) : q.type === 'choix' ? q.choix.map((c) => c.texte.trim()).filter(Boolean) : [];
  const texte = rep.length > 1 ? `${q.texte} ${rep.slice(0, -1).join(', ')}, ${en ? 'or' : 'ou'} ${rep.at(-1)}${en ? '?' : ' ?'}` : q.texte;
  if (!texte.trim()) return;
  const timbre = Number(localStorage.getItem('buzzy-timbre') ?? 0);
  const { url } = await api('POST', 'voix', { texte, voix: timbre, langue: quiz.langue }).catch(() => ({ url: null }));
  lire({ lecture: texte, langue: quiz.langue, voix: url });
}

// Réduit la photo avant l'envoi. La redessiner efface aussi le lieu et la date cachés dans le fichier.
async function reduire(f) {
  let image;
  try { image = await createImageBitmap(f); } catch { throw new Error(t('Cette photo ne s\'ouvre pas. Essaie avec un fichier JPG ou PNG.')); }
  const k = Math.min(1, 1400 / Math.max(image.width, image.height));
  const c = h('canvas', { width: Math.round(image.width * k), height: Math.round(image.height * k) });
  c.getContext('2d').drawImage(image, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob(ok, 'image/webp', 0.85));
}

// ---------- choix d'un dessin ----------
let surChoix = null;
$('liste-emojis').append(...Object.entries(EMOJIS).map(([nom, e]) => h('section', {}, h('h3', {}, nom), h('div', { class: 'emojis' }, e.split(' ').map((x) => h('button', { type: 'button', onclick: () => prendre(x) }, x))))));
function choisirEmoji(f) { surChoix = f; $('autre-emoji').value = ''; $('emojis').showModal(); }
function prendre(e) { $('emojis').close(); surChoix?.(e); }
$('emoji-form').onsubmit = (ev) => { ev.preventDefault(); const v = $('autre-emoji').value.trim(); if (v) prendre(v); };
for (const b of document.querySelectorAll('[data-fermer]')) b.onclick = () => b.closest('dialog').close();

function dessinerAjouts() {
  $('ajouts').replaceChildren(...Object.entries(TYPES).map(([type, nom]) => h('button', { class: 'bouton petit', onclick: () => ajouterQuestion(type) }, `+ ${t(nom)}`)));
}
dessinerAjouts();
traduirePage(t);
choixLangue((l) => {
  t = traducteur(l);
  traduirePage(t);
  dessinerAjouts();
  oublierZones();
  if (!$('atelier').hidden) { if (!modifie && !envoi) etat(''); dessiner(); }
});
charger();
