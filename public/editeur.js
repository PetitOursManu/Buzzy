import { h, zone, reveillerSon, jouerAir, arreterAir, lire, taire } from './commun.js';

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
  if (!r.ok) throw Object.assign(new Error(d.erreur ?? 'Le serveur ne répond pas.'), { statut: r.status });
  return d;
}

const etat = (texte, probleme = false) => { $('etat').textContent = texte; $('etat').classList.toggle('probleme', probleme); };

function changement() {
  modifie = true;
  etat('Enregistrement…');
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
    if (!modifie) etat('Enregistré');
  }, (e) => {
    modifie = true;
    if (e.statut === 409) { etat(e.message, true); $('conflit').showModal(); return; }
    etat(`Pas enregistré : ${e.message}`, true);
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
    $('porte-texte').textContent = e.statut === 401 ? (mdp ? 'Ce n\'est pas le bon mot de passe.' : 'Entre le mot de passe pour modifier les questions.') : e.message;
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
$('nouveau').onclick = () => ajouterQuiz({ titre: 'Nouveau quiz' });
$('copier').onclick = () => ajouterQuiz({ titre: `${quiz.titre.slice(0, 50)} (copie)`, questions: quiz.questions });
$('choix-quiz').onchange = (ev) => { const id = ev.target.value; changerDeQuiz(() => ouvrir(liste.find((q) => q.id === id))); };
$('titre').oninput = (ev) => { quiz.titre = ev.target.value; changement(); };
$('supprimer').onclick = () => { $('a-supprimer').textContent = quiz.titre; $('confirmer').showModal(); };
$('oui-supprimer').onclick = () => {
  const id = quiz.id;
  changerDeQuiz(async () => { await api('DELETE', `quiz/${id}`); liste = liste.filter((q) => q.id !== id); ouvrir(liste[0] ?? null); });
};

// ---------- questions ----------
const nouvelId = () => [...crypto.getRandomValues(new Uint8Array(6))].map((n) => n.toString(16).padStart(2, '0')).join('');
const questionVide = (type) => ({ id: nouvelId(), type, texte: '', image: '', photo: '', flou: false, notes: [], explication: '', reponse: '', vrai: true, choix: [{ texte: '', image: '' }, { texte: '', image: '' }, { texte: '', image: '' }], bonne: 0 });

// Ce qui manque pour que la question soit posée pendant la partie.
function manque(q) {
  if (!q.texte.trim()) return 'Écris la question.';
  if (q.type === 'buzzer' && !q.reponse.trim()) return 'Écris la réponse attendue.';
  if (q.type === 'choix') {
    if (q.choix.filter((c) => c.texte.trim()).length < 2) return 'Écris au moins deux réponses.';
    if (!q.choix[q.bonne]?.texte.trim()) return 'Coche la bonne réponse.';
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
  toast.replaceChildren('Question supprimée.', h('button', { class: 'bouton', onclick: () => {
    toast.replaceChildren();
    if (quiz !== dans) return;
    quiz.questions.splice(i, 0, q); choisie = q.id; changement(); dessiner();
  } }, 'Annuler'));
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
  for (const id of ['copier', 'supprimer', 'titre', 'choix-quiz']) $(id).disabled = !quiz;
  $('titre').value = quiz?.titre ?? '';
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
      h('span', { class: 'resume' }, q.texte || 'Question sans texte', h('small', { class: manque(q) ? 'attention' : '' }, manque(q) ? 'À compléter' : TYPES[q.type])))))));
}

function champ(q, cle, label, aide, max, suite) {
  const id = `q-${cle}`;
  return h('div', { class: 'bloc' }, h('label', { for: id }, label), aide && h('p', { class: 'aide', id: `${id}-aide` }, aide),
    h('input', { id, value: q[cle], maxlength: max, 'aria-describedby': aide ? `${id}-aide` : null, oninput: (ev) => { q[cle] = ev.target.value; changement(); verifier(q); } }), suite);
}
function verifier(q) { const m = manque(q); $('manque').textContent = m ? `${m} En attendant, elle ne sera pas posée.` : ''; }

function dessinerFiche() {
  taire();
  arreterAir();
  const q = quiz?.questions.find((x) => x.id === choisie);
  if (!q) {
    $('fiche').replaceChildren(h('p', { class: 'vide-fiche' }, quiz ? 'Ajoute une première question avec les boutons de la liste.' : 'Crée un quiz pour commencer.'));
    return;
  }
  const i = quiz.questions.indexOf(q);
  const maj = () => { changement(); garderPlace($('fiche'), dessinerFiche); };
  const corps = [];

  if (q.type === 'vf') corps.push(h('fieldset', { class: 'bloc' }, h('legend', {}, 'La bonne réponse'),
    h('div', { class: 'deux' }, [[true, '👍 Vrai'], [false, '👎 Faux']].map(([v, t]) => h('label', { class: 'option' }, h('input', { type: 'radio', name: 'vrai', checked: q.vrai === v, onchange: () => { q.vrai = v; changement(); } }), t)))));
  if (q.type === 'buzzer') corps.push(champ(q, 'reponse', 'La réponse attendue', 'Seul l\'animateur la voit, jusqu\'à la fin de la question.', 80));
  if (q.type === 'choix') corps.push(h('fieldset', { class: 'bloc' }, h('legend', {}, 'Les réponses'), h('p', { class: 'aide' }, 'Coche la bonne. Une case vide n\'est pas affichée.'),
    q.choix.map((c, n) => h('div', { class: 'reponse' },
      h('input', { type: 'radio', name: 'bonne', checked: q.bonne === n, 'aria-label': `La réponse ${n + 1} est la bonne`, onchange: () => { q.bonne = n; changement(); verifier(q); } }),
      h('input', { value: c.texte, maxlength: 60, 'aria-label': `Réponse ${n + 1}`, placeholder: `Réponse ${n + 1}`, oninput: (ev) => { c.texte = ev.target.value; changement(); verifier(q); } }),
      h('button', { type: 'button', class: 'carre', 'aria-label': `Image de la réponse ${n + 1}`, title: 'Choisir une image', onclick: () => choisirEmoji((e) => { c.image = e; maj(); }) }, c.image || '＋'),
      q.choix.length > 2 && h('button', { type: 'button', class: 'carre discret', 'aria-label': `Enlever la réponse ${n + 1}`, title: 'Enlever', onclick: () => { q.choix.splice(n, 1); if (q.bonne === n) q.bonne = 0; else if (q.bonne > n) q.bonne--; maj(); } }, '×'))),
    q.choix.length < 4 && h('button', { type: 'button', class: 'bouton petit', onclick: () => { q.choix.push({ texte: '', image: '' }); maj(); } }, 'Ajouter une réponse')));

  const fichier = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (ev) => {
    const f = ev.target.files[0];
    if (!f) return;
    etat('Envoi de la photo…');
    try { q.photo = (await api('POST', 'images', await reduire(f))).photo; maj(); } catch (e) { etat(e.message, true); }
  } });
  corps.push(h('fieldset', { class: 'bloc' }, h('legend', {}, 'L\'image sur le grand écran'),
    h('div', { class: 'image' },
      h('div', { class: 'apercu' }, q.photo ? h('img', { src: `/images/${q.photo}`, alt: 'Photo choisie' }) : q.image || h('small', {}, 'Aucune')),
      h('div', { class: 'boutons' },
        h('button', { type: 'button', class: 'bouton petit', onclick: () => choisirEmoji((e) => { q.image = e; q.photo = ''; maj(); }) }, 'Choisir un dessin'),
        h('button', { type: 'button', class: 'bouton petit', onclick: () => fichier.click() }, 'Mettre une photo'),
        (q.photo || q.image) && h('button', { type: 'button', class: 'bouton petit', onclick: () => { q.photo = ''; q.image = ''; maj(); } }, 'Enlever'), fichier)),
    q.type === 'buzzer' && (q.photo || q.image) && h('label', { class: 'option simple' }, h('input', { type: 'checkbox', checked: q.flou, onchange: (ev) => { q.flou = ev.target.checked; changement(); } }), 'Image floue au début, de plus en plus nette')));

  if (q.type === 'buzzer' && q.notes.length) corps.push(h('div', { class: 'bloc' }, h('strong', {}, 'Un air est joué avec cette question'),
    h('div', { class: 'boutons' }, h('button', { type: 'button', class: 'bouton petit', onclick: () => { reveillerSon(); setTimeout(() => jouerAir(q.notes), 60); } }, 'Écouter l\'air'),
      h('button', { type: 'button', class: 'bouton petit', onclick: () => { q.notes = []; maj(); } }, 'Enlever l\'air'))));
  corps.push(champ(q, 'explication', 'L\'explication (facultatif)', 'Une phrase courte, affichée avec la bonne réponse.', 160));

  $('fiche').replaceChildren(
    h('div', { class: 'fiche-haut' }, h('h2', {}, `Question ${i + 1}`),
      h('div', { class: 'boutons' },
        h('button', { class: 'carre', 'aria-label': 'Monter la question', title: 'Monter', disabled: i === 0, onclick: () => deplacer(q.id, i - 1) }, '↑'),
        h('button', { class: 'carre', 'aria-label': 'Descendre la question', title: 'Descendre', disabled: i === quiz.questions.length - 1, onclick: () => deplacer(q.id, i + 1) }, '↓'),
        h('button', { class: 'bouton petit', onclick: () => { const c = { ...structuredClone(q), id: nouvelId() }; quiz.questions.splice(i + 1, 0, c); choisie = c.id; changement(); dessiner(); } }, 'Dupliquer'),
        h('button', { class: 'bouton petit', onclick: () => retirer(q) }, 'Supprimer'))),
    h('p', { class: 'attention', id: 'manque', role: 'status' }),
    h('fieldset', { class: 'bloc' }, h('legend', {}, 'Comment on répond'),
      h('div', { class: 'deux' }, Object.entries(TYPES).map(([t, nom]) => h('label', { class: 'option' }, h('input', { type: 'radio', name: 'type', checked: q.type === t, onchange: () => { q.type = t; maj(); } }), nom)))),
    champ(q, 'texte', 'La question', 'Une phrase courte, avec des mots simples.', 160,
      h('button', { type: 'button', class: 'bouton petit', onclick: () => ecouter(q) }, 'Écouter')),
    ...corps);
  verifier(q);
}

async function ecouter(q) {
  const rep = q.type === 'vf' ? ['Vrai', 'Faux'] : q.type === 'choix' ? q.choix.map((c) => c.texte.trim()).filter(Boolean) : [];
  const texte = rep.length > 1 ? `${q.texte} ${rep.slice(0, -1).join(', ')}, ou ${rep.at(-1)} ?` : q.texte;
  if (!texte.trim()) return;
  const timbre = Number(localStorage.getItem('buzzy-timbre') ?? 0);
  const { url } = await api('POST', 'voix', { texte, voix: timbre }).catch(() => ({ url: null }));
  lire({ lecture: texte, voix: url });
}

// Réduit la photo avant l'envoi. La redessiner efface aussi le lieu et la date cachés dans le fichier.
async function reduire(f) {
  let image;
  try { image = await createImageBitmap(f); } catch { throw new Error('Cette photo ne s\'ouvre pas. Essaie avec un fichier JPG ou PNG.'); }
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

for (const [t, nom] of Object.entries(TYPES)) $('ajouts').append(h('button', { class: 'bouton petit', onclick: () => ajouterQuestion(t) }, `+ ${nom}`));
charger();
