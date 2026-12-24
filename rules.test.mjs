import test from 'node:test';
import assert from 'node:assert/strict';
import { cat, totals, CATS, isDone, rollDie, botHold, botCategory, earnsPrime } from './rules.js';
const s = (id, d) => cat(id).score(d);
test('combinaisons', () => {
  assert.equal(s('n3', [3, 3, 1, 3, 6]), 9);
  assert.equal(s('brelan', [2, 2, 2, 5, 6]), 17);
  assert.equal(s('brelan', [2, 2, 1, 5, 6]), 0);
  assert.equal(s('carre', [4, 4, 4, 4, 1]), 17);
  assert.equal(s('full', [2, 5, 2, 5, 5]), 25);
  assert.equal(s('full', [5, 5, 5, 5, 2]), 0);
  assert.equal(s('petite', [3, 4, 3, 5, 6]), 30);
  assert.equal(s('petite', [1, 2, 3, 5, 6]), 0);
  assert.equal(s('grande', [6, 2, 3, 5, 4]), 40);
  assert.equal(s('grande', [1, 2, 3, 4, 6]), 0);
  assert.equal(s('yams', [6, 6, 6, 6, 6]), 50);
  assert.equal(s('chance', [1, 2, 3, 4, 6]), 16);
});
test('bonus à partir de 63', () => {
  const u = { n1: 3, n2: 6, n3: 9, n4: 12, n5: 15, n6: 18 };
  assert.equal(totals(u).total, 98);
  assert.equal(totals({ ...u, n1: 2 }).total, 62);
});
test('robot garde un Yams et une grande suite', () => {
  assert.deepEqual(botHold([6, 6, 6, 6, 6], 2, {}), Array(5).fill(true));
  assert.deepEqual(botHold([2, 3, 4, 5, 6], 1, {}), Array(5).fill(true));
  assert.equal(botCategory([2, 3, 4, 5, 6], {}), 'grande');
});
test('robot : parties complètes, niveau correct', () => {
  let sum = 0; const N = 40;
  for (let g = 0; g < N; g++) {
    const sc = {};
    while (!isDone(sc)) {
      let d = Array.from({ length: 5 }, rollDie);
      for (let left = 2; left; left--) { const h = botHold(d, left, sc); d = d.map((v, i) => h[i] ? v : rollDie()); }
      const c = botCategory(d, sc); assert.equal(sc[c], undefined); sc[c] = cat(c).score(d);
    }
    assert.equal(Object.keys(sc).length, CATS.length); sum += totals(sc).total;
  }
  console.log('moyenne du robot', sum / N); assert.ok(sum / N > 180);
});
test('prime de 100 par Yams supplémentaire', () => {
  assert.equal(earnsPrime([4, 4, 4, 4, 4], { yams: 50 }), true);
  assert.equal(earnsPrime([4, 4, 4, 4, 4], {}), false);
  assert.equal(earnsPrime([4, 4, 4, 4, 4], { yams: 0 }), false);
  assert.equal(earnsPrime([4, 4, 4, 4, 1], { yams: 50 }), false);
  assert.equal(totals({ yams: 50, prime: 200 }).total, 250);
  assert.equal(isDone(Object.fromEntries(CATS.map(c => [c.id, 0]))), true);
});
