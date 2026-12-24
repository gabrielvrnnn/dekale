import test from 'node:test';
import assert from 'node:assert/strict';
import { playerStats, bestScores } from './stats.js';
const g = (...p) => ({ t: 0, mode: 'sheet', players: p.map(([name, total, bot]) => ({ name, total, bot: !!bot })) });
const H = [g(['Gab', 200], ['Léa', 250]), g(['gab ', 301], ['Léa', 100]), g(['Gab', 150], ['Léa', 150]), g(['Gab', 400]), g(['Gab', 100], ['Robot', 300, true])];
test('stats par joueur', () => {
  const [a, b] = playerStats(H);
  assert.deepEqual(a, { games: 5, wins: 2, best: 400, name: 'Gab', average: 230 });
  assert.deepEqual(b, { games: 3, wins: 2, best: 250, name: 'Léa', average: 167 });
  assert.equal(playerStats(H).length, 2);
  assert.deepEqual(playerStats([]), []);
});
test('meilleurs scores, anciens compris, sans robot', () => {
  const b = bestScores(H, [{ name: 'Tom', total: 999, day: 'x' }]);
  assert.equal(b[0].name, 'Tom'); assert.equal(b[1].total, 400); assert.ok(b.every(x => x.name !== 'Robot'));
});
