// Règles du Yams : fonctions pures, sans interface.
const sum = d => d.reduce((a, b) => a + b, 0);
const counts = d => { const c = [0, 0, 0, 0, 0, 0, 0]; for (const v of d) c[v]++; return c; };
const max = d => Math.max(...counts(d));
const run = (d, n) => { let r = 0; for (const c of counts(d).slice(1)) { r = c ? r + 1 : 0; if (r >= n) return true; } return false; };
const isFull = d => { const c = counts(d); return c.includes(3) && c.includes(2); };
const face = n => d => n * d.filter(v => v === n).length;

export const UPPER = ['As', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six'].map((name, i) =>
  ({ id: 'n' + (i + 1), name, hint: `Somme des ${i + 1}`, score: face(i + 1), par: 1.8 * (i + 1) }));
export const LOWER = [
  { id: 'brelan', name: 'Brelan', hint: '3 dés identiques : total', score: d => max(d) >= 3 ? sum(d) : 0, par: 21 },
  { id: 'carre', name: 'Carré', hint: '4 dés identiques : total', score: d => max(d) >= 4 ? sum(d) : 0, par: 13 },
  { id: 'full', name: 'Full', hint: '3 + 2 : 25 points', score: d => isFull(d) ? 25 : 0, par: 22 },
  { id: 'petite', name: 'Petite suite', hint: '4 à la suite : 30 points', score: d => run(d, 4) ? 30 : 0, par: 29 },
  { id: 'grande', name: 'Grande suite', hint: '5 à la suite : 40 points', score: d => run(d, 5) ? 40 : 0, par: 32 },
  { id: 'yams', name: 'Yams', hint: '5 dés identiques : 50 points', score: d => max(d) === 5 ? 50 : 0, par: 16 },
  { id: 'chance', name: 'Chance', hint: 'Total des dés', score: sum, par: 22 },
];
export const CATS = [...UPPER, ...LOWER];
// Prime facultative : elle ne compte pas parmi les 13 cases à remplir.
export const PRIME = { id: 'prime', name: 'Prime Yams', hint: '+100 pour chaque Yams en plus du premier, si la case Yams vaut déjà 50' };
export const earnsPrime = (d, s) => max(d) === 5 && s.yams === 50;
export const cat = id => CATS.find(c => c.id === id);

export function totals(s) {
  const add = l => l.reduce((t, c) => t + (s[c.id] ?? 0), 0);
  const upper = add(UPPER), bonus = upper >= 63 ? 35 : 0, lower = add(LOWER) + (s.prime ?? 0);
  return { upper, bonus, lower, total: upper + bonus + lower };
}
export const isDone = s => CATS.every(c => s[c.id] !== undefined);

export function rollDie() {
  const b = new Uint8Array(1);
  do crypto.getRandomValues(b); while (b[0] >= 252); // évite le biais du modulo
  return b[0] % 6 + 1;
}

// ---- Robot : espérance exacte sur les relances du tour en cours ----
const key = d => [...d].sort().join('');
const outcomes = [new Map([['', 1]])];
for (let n = 1; n <= 5; n++) {
  const m = new Map();
  for (const [k, p] of outcomes[n - 1]) for (let v = 1; v <= 6; v++) {
    const q = key(k + v); m.set(q, (m.get(q) ?? 0) + p / 6);
  }
  outcomes.push(m);
}
// Valeur d'une case par rapport à ce qu'elle rapporte d'habitude
const worth = (c, d) => {
  const s = c.score(d);
  return s - c.par + (c.id[0] === 'n' ? (s / +c.id[1] - 3) * +c.id[1] * .35 : 0);
};
export function botCategory(dice, scores) {
  return CATS.filter(c => scores[c.id] === undefined)
    .reduce((a, b) => worth(b, dice) > worth(a, dice) ? b : a).id;
}
export function botHold(dice, rollsLeft, scores) {
  const memo = new Map();
  const value = (k, left) => {
    const id = k + '/' + left;
    if (memo.has(id)) return memo.get(id);
    const d = [...k].map(Number);
    const v = left ? best(d, left).v : worth(cat(botCategory(d, scores)), d);
    memo.set(id, v); return v;
  };
  const ev = (kept, left) => {
    const id = kept + '|' + left;
    if (memo.has(id)) return memo.get(id);
    let e = 0;
    for (const [o, p] of outcomes[5 - kept.length]) e += p * value(key(kept + o), left - 1);
    memo.set(id, e); return e;
  };
  const best = (d, left) => {
    let r = { v: -Infinity, m: 31 };
    for (let m = 31; m >= 0; m--) {
      const e = ev(key(d.filter((_, i) => m >> i & 1)), left);
      if (e > r.v + 1e-9) r = { v: e, m };
    }
    return r;
  };
  const { m } = best(dice, rollsLeft);
  return dice.map((_, i) => !!(m >> i & 1));
}
