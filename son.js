// Petites retouches du son des voix, sans dépendance : égalisation, ralentissement, fichier WAV.

export function lireWav(b) {
  let i = 12, format = null;
  while (i + 8 <= b.length) {
    const nom = b.toString('latin1', i, i + 4), taille = b.readUInt32LE(i + 4);
    if (nom === 'fmt ') format = { canaux: b.readUInt16LE(i + 10), frequence: b.readUInt32LE(i + 12), bits: b.readUInt16LE(i + 22) };
    if (nom === 'data') {
      if (format?.bits !== 16 || format.canaux !== 1) throw new Error('Son inattendu');
      // En diffusion continue, la taille annoncée peut être fausse : on s'arrête à la fin réelle.
      const n = Math.min(taille, b.length - i - 8) >> 1, sons = new Float32Array(n);
      for (let k = 0; k < n; k++) sons[k] = b.readInt16LE(i + 8 + 2 * k) / 32768;
      return { sons, frequence: format.frequence };
    }
    i += 8 + taille + (taille & 1);
  }
  throw new Error('Son illisible');
}

export function enWav(sons, frequence) {
  let crete = 0.01;
  for (const v of sons) crete = Math.max(crete, Math.abs(v));
  const gain = 0.9 / crete; // toutes les voix au même volume
  const b = Buffer.alloc(44 + sons.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + sons.length * 2, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(frequence, 24); b.writeUInt32LE(frequence * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(sons.length * 2, 40);
  for (let i = 0; i < sons.length; i++) b.writeInt16LE(Math.round(sons[i] * gain * 32767), 44 + i * 2);
  return b;
}

// Filtres classiques (formules « RBJ ») : { type: 'cloche' | 'aigus', f: fréquence, db: gain, q }
export function egaliser(sons, frequence, filtres) {
  let x = sons;
  for (const { type, f, db, q = 0.7 } of filtres) {
    const A = 10 ** (db / 40), w = (2 * Math.PI * f) / frequence, c = Math.cos(w), al = Math.sin(w) / (2 * q), r = 2 * Math.sqrt(A) * al;
    const [b0, b1, b2, a0, a1, a2] = type === 'cloche'
      ? [1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A]
      : [A * (A + 1 + (A - 1) * c + r), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - r), A + 1 - (A - 1) * c + r, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - r];
    const y = new Float32Array(x.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) {
      const v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
    }
    x = y;
  }
  return x;
}

// Change la vitesse sans changer la hauteur (méthode WSOLA) : vitesse 0,9 = 10 % plus lent.
export function changerVitesse(sons, frequence, vitesse) {
  if (vitesse === 1 || sons.length < frequence / 5) return sons;
  const pas = Math.round(frequence * 0.015), bloc = 2 * pas, marge = Math.round(frequence * 0.008);
  const fen = Float32Array.from({ length: bloc }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / bloc));
  const n = Math.floor(sons.length / vitesse), y = new Float32Array(n + bloc), poids = new Float32Array(n + bloc);
  let suite = 0; // où le bloc précédent se prolongerait naturellement
  for (let s = 0; s < n; s += pas) {
    const vise = Math.round(s * vitesse);
    let debut = vise;
    if (s > 0 && suite + bloc < sons.length) {
      let mieux = -Infinity;
      for (let d = Math.max(0, vise - marge); d <= vise + marge && d + bloc < sons.length; d++) {
        let c = 0, e = 1e-6;
        for (let i = 0; i < pas; i += 2) { c += sons[suite + i] * sons[d + i]; e += sons[d + i] ** 2; }
        c /= Math.sqrt(e);
        if (c > mieux) { mieux = c; debut = d; }
      }
    }
    for (let i = 0; i < bloc && debut + i < sons.length; i++) { y[s + i] += sons[debut + i] * fen[i]; poids[s + i] += fen[i]; }
    suite = debut + pas;
  }
  for (let i = 0; i < n; i++) if (poids[i] > 0.05) y[i] /= poids[i];
  return y.subarray(0, n);
}
