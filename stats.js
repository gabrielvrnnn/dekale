// Statistiques calculées à partir de l'historique : [{ t, mode, players: [{ name, total, bot }] }]
const id = n => n.trim().toLocaleLowerCase('fr');
export const winners = g => { const top = Math.max(...g.players.map(p => p.total)); return g.players.filter(p => p.total === top); };
export function playerStats(history) {
  const m = new Map();
  for (const g of history) {
    const win = g.players.length > 1 ? winners(g) : []; // une partie en solo ne compte pas comme une victoire
    for (const p of g.players) {
      if (p.bot) continue;
      const s = m.get(id(p.name)) ?? { games: 0, wins: 0, sum: 0, best: 0 };
      s.name = p.name; s.games++; s.sum += p.total; s.best = Math.max(s.best, p.total);
      if (win.includes(p)) s.wins++;
      m.set(id(p.name), s);
    }
  }
  return [...m.values()].map(({ sum, ...s }) => ({ ...s, average: Math.round(sum / s.games) }))
    .sort((a, b) => b.wins - a.wins || b.average - a.average);
}
export const bestScores = (history, older = []) =>
  [...older, ...history.flatMap(g => g.players.filter(p => !p.bot).map(p => ({ name: p.name, total: p.total, day: new Date(g.t).toLocaleDateString('fr-FR') })))]
    .sort((a, b) => b.total - a.total).slice(0, 10);
