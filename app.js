import { UPPER, LOWER, CATS, PRIME, earnsPrime, cat, totals, isDone, rollDie, botHold, botCategory } from './rules.js';
import { playerStats, bestScores } from './stats.js';

const $ = s => document.querySelector(s);
const app = $('#app'), dlg = $('#dlg');
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('dekale.' + k)) ?? d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem('dekale.' + k, JSON.stringify(v)); } catch { /* stockage indisponible */ } };
const wait = ms => new Promise(r => setTimeout(r, ms));
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter(k => k != null && k !== false));
  return e;
}

let setup = load('setup', [{ name: 'Joueur 1', bot: false }, { name: 'Joueur 2', bot: false }]);
let mode = load('mode', 'sheet'); // 'sheet' : vrais dés, on note les scores. 'dice' : dés de l'appli.
let game = load('game', null);
let mask = load('mask', false); // scores cachés jusqu'à la fin
let review = false; // relecture de la feuille après la fin
let screen = 'home', view = 0, sel = null, rolling = false, session = 0;

function draw(...kids) {
  const k = document.activeElement?.dataset?.k;
  app.replaceChildren(...kids.filter(Boolean));
  if (k) app.querySelector(`[data-k="${k}"]`)?.focus({ preventScroll: true });
}
const isOver = g => g.mode === 'sheet' ? !!g.closed : isDone(g.players.at(-1).scores);
const render = () => { keepAwake(); paint(); };
const paint = () => screen === 'home' ? home() : review ? sheet() : isOver(game) ? end() : game.mode === 'sheet' ? sheet() : board();

// ---- Écran allumé pendant la partie ----
let lock = null, asking = false;
async function keepAwake() {
  const want = () => screen === 'game' && !isOver(game) && document.visibilityState === 'visible';
  if (!want()) { lock?.release(); lock = null; return; }
  if (lock || asking || !navigator.wakeLock) return;
  asking = true;
  try {
    const l = await navigator.wakeLock.request('screen');
    l.addEventListener('release', () => { if (lock === l) lock = null; });
    if (want()) lock = l; else l.release();
  } catch { /* refusé (économie d'énergie) : on réessaie au prochain toucher */ }
  asking = false;
}
document.addEventListener('visibilitychange', keepAwake);
addEventListener('pointerup', keepAwake);

// ---- Scores masqués ----
const setMask = v => { mask = v; store('mask', v); render(); };
const EYE = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>';
function eye() {
  const b = h('button', { class: 'eye', 'data-k': 'eye', 'aria-label': mask ? 'Afficher les scores' : 'Masquer les scores', onclick: () => {
    if (!mask) return setMask(true);
    open('Afficher les scores ?', h('p', {}, 'Tout le monde verra les points avant la fin de la partie.'),
      h('button', { class: 'btn main wide', onclick: () => { dlg.close(); setMask(false); } }, 'Afficher'));
  } });
  b.innerHTML = EYE + (mask ? '<path d="M4 20 20 4"/>' : '') + '</svg>';
  return b;
}
const say = t => { $('#live').textContent = t; };

// ---- Accueil ----
function home() {
  app.className = 'home';
  const live = game && !isOver(game);
  const saveSetup = () => store('setup', setup);
  draw(
    h('h1', { class: 'logo', 'aria-label': 'Dékalé' }, [...'Dékalé'].map(c => h('span', { 'aria-hidden': 'true' }, c))),
    h('div', { class: 'modes' }, [['sheet', 'Nos vrais dés', 'On note juste les scores'], ['dice', 'Dés de l’appli', 'Le jeu lance pour nous']].map(([id, t, sub]) =>
      h('button', { 'aria-pressed': String(mode === id), 'data-k': 'm' + id, onclick: () => { mode = id; store('mode', id); home(); } }, h('b', {}, t), h('span', {}, sub)))),
    h('div', { class: 'players' }, setup.map((p, i) => h('div', { class: 'player' },
      h('input', { value: p.name, maxlength: 14, 'aria-label': `Nom du joueur ${i + 1}`, 'data-k': 'n' + i, oninput: e => { p.name = e.target.value; saveSetup(); } }),
      mode === 'dice' && h('button', { 'aria-pressed': String(p.bot), 'data-k': 'b' + i, onclick: () => {
        p.bot = !p.bot;
        if (p.bot && /^Joueur \d$/.test(p.name)) p.name = 'Robot'; else if (!p.bot && p.name === 'Robot') p.name = 'Joueur ' + (i + 1);
        saveSetup(); home();
      } }, 'Robot'),
      setup.length > 1 && h('button', { 'aria-label': `Retirer ${p.name || 'ce joueur'}`, onclick: () => { setup.splice(i, 1); saveSetup(); home(); } }, '×'))),
      setup.length < 6 && h('button', { class: 'link', onclick: () => { setup.push({ name: 'Joueur ' + (setup.length + 1), bot: false }); saveSetup(); home(); } }, 'Ajouter un joueur')),
    h('button', { class: 'switch', role: 'switch', 'aria-checked': String(mask), 'data-k': 'mask', onclick: () => setMask(!mask) },
      h('span', {}, 'Masquer les scores jusqu’à la fin'), h('i', {})),
    h('div', { class: 'stack' },
      live && h('button', { class: 'btn main', onclick: () => enter() }, 'Reprendre la partie'),
      h('button', { class: 'btn' + (live ? '' : ' main'), onclick: start }, live ? 'Nouvelle partie' : 'Jouer'),
      h('div', { class: 'row' }, h('button', { class: 'link', onclick: rules }, 'Règles'), h('button', { class: 'link', onclick: records }, 'Historique et stats'))));
}
function start() {
  game = {
    mode,
    players: setup.map((p, i) => ({ name: p.name.trim() || 'Joueur ' + (i + 1), bot: mode === 'dice' && p.bot, scores: {} })),
    turn: 0, dice: [0, 0, 0, 0, 0], held: Array(5).fill(false), rolls: 0,
  };
  store('game', game); enter();
}
function enter() { screen = 'game'; review = false; view = game.turn; sel = null; session++; render(); bot(); }
function leave() { screen = 'home'; review = false; session++; rolling = false; render(); }

// ---- Partie ----
const PIPS = { 0: [], 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const pips = v => `<svg viewBox="0 0 60 60" aria-hidden="true">${PIPS[v].map(p => `<circle cx="${15 + p % 3 * 15}" cy="${15 + (p / 3 | 0) * 15}" r="5.2" fill="currentColor"/>`).join('')}</svg>`;

function die(v, i, mine) {
  const b = h('button', {
    class: `die${game.held[i] ? ' held' : ''}${v ? '' : ' blank'}${rolling && !game.held[i] ? ' roll' : ''}`,
    disabled: !mine || !game.rolls || game.rolls === 3 || rolling, 'aria-pressed': String(game.held[i]), 'data-k': 'd' + i,
    'aria-label': v ? `Dé ${i + 1} : ${v}${game.held[i] ? ', gardé' : ''}` : `Dé ${i + 1}, pas encore lancé`,
    onclick: () => hold(i),
  });
  b.innerHTML = pips(v); return b;
}
function board() {
  app.className = '';
  const cur = game.players[game.turn], shown = game.players[view], t = totals(shown.scores);
  const mine = !cur.bot, active = view === game.turn && game.rolls > 0 && !rolling;
  const cell = c => {
    const done = shown.scores[c.id], pts = active && done === undefined ? c.score(game.dice) : null;
    return h('button', {
      class: `cell${done === undefined ? ' open' : ''}${pts ? ' good' : ''}${sel === c.id && active ? ' sel' : ''}`,
      disabled: !(active && mine && done === undefined), title: c.hint, 'data-k': c.id,
      'aria-label': `${c.name} : ${(done !== undefined && mask ? 'remplie' : done) ?? (pts === null ? 'libre' : pts + ' points possibles')}`,
      'aria-pressed': String(sel === c.id), onclick: () => { sel = sel === c.id ? null : c.id; render(); },
    }, h('span', {}, c.id === 'yams' && shown.scores.prime && !mask ? `Yams +${shown.scores.prime}` : c.name), h('b', {}, String(done !== undefined && mask ? '•' : done ?? pts ?? '')));
  };
  const all = game.held.every(Boolean), left = 3 - game.rolls;
  const msg = rolling ? 'Les dés roulent…' : cur.bot ? `${cur.name} réfléchit…`
    : !game.rolls ? `À toi, ${cur.name}` : left ? 'Touche les dés à garder, ou choisis une case' : 'Choisis une case';
  draw(
    h('div', { class: 'top' }, h('button', { class: 'link', onclick: leave }, 'Quitter'),
      h('span', {}, `Tour ${Math.min(13, Object.keys(cur.scores).length + 1)} sur 13`), h('div', { class: 'tools' }, eye(), h('button', { class: 'link', onclick: rules }, 'Règles'))),
    h('div', { class: 'tabs' }, game.players.map((p, i) => h('button', {
      class: 'tab' + (i === game.turn ? ' turn' : ''), 'aria-pressed': String(i === view), 'data-k': 't' + i, onclick: () => { view = i; sel = null; render(); },
    }, h('span', {}, p.name), h('b', {}, mask ? '•••' : String(totals(p.scores).total))))),
    h('div', { class: 'sheet' },
      h('div', {}, UPPER.map(cell), h('div', { class: 'cell bonus' }, h('span', {}, 'Bonus +35'), h('b', {}, mask ? '•' : t.bonus ? '+35' : `${t.upper}/63`))),
      h('div', {}, LOWER.map(cell))),
    h('div', { class: 'tray' },
      h('p', { class: 'say' }, msg),
      h('div', { class: 'dice' }, game.dice.map((v, i) => die(v, i, mine))),
      sel && active
        ? h('button', { class: 'btn main', 'data-k': 'go', onclick: () => place(sel) }, `Inscrire ${cat(sel).score(game.dice)} en ${cat(sel).name}${earnsPrime(game.dice, cur.scores) ? ' + prime 100' : ''}`)
        : h('button', { class: 'btn main', 'data-k': 'go', disabled: !mine || rolling || !left || all, onclick: roll },
          !game.rolls ? 'Lancer les dés' : left ? `Relancer (${left} restant${left > 1 ? 's' : ''})` : 'Plus de lancer')));
}
function hold(i) { game.held[i] = !game.held[i]; sel = null; store('game', game); render(); }
async function roll() {
  if (rolling || game.rolls >= 3) return;
  // Le résultat est enregistré avant l'animation : recharger la page ne permet pas de rejouer.
  const s = session, result = game.dice.map((v, i) => game.held[i] ? v : rollDie());
  sel = null; view = game.turn;
  game.rolls++;
  store('game', { ...game, dice: result });
  rolling = true;
  const g = game;
  for (let n = 0; n < (calm ? 1 : 7); n++) {
    g.dice = result.map((v, i) => g.held[i] ? v : rollDie());
    if (s === session) render();
    await wait(80);
  }
  g.dice = result;
  if (s !== session) { if (!rolling) render(); return; }
  rolling = false; navigator.vibrate?.(20);
  say('Dés : ' + result.join(', ')); render();
}
function place(id) {
  const p = game.players[game.turn], pts = cat(id).score(game.dice);
  if (p.scores[id] !== undefined || !game.rolls || rolling) return;
  const prime = earnsPrime(game.dice, p.scores);
  p.scores[id] = pts;
  if (prime) p.scores.prime = (p.scores.prime ?? 0) + 100;
  say(mask ? `${p.name} a joué` : `${p.name} inscrit ${pts} en ${cat(id).name}${prime ? ', plus 100 de prime' : ''}`);
  Object.assign(game, { turn: (game.turn + 1) % game.players.length, dice: [0, 0, 0, 0, 0], held: Array(5).fill(false), rolls: 0 });
  view = game.turn; sel = null; store('game', game);
  if (isOver(game)) saveBest();
  render(); bot();
}
function saveBest() {
  const players = game.players.map(p => ({ name: p.name, bot: p.bot, total: totals(p.scores).total }));
  store('history', [...load('history', []), { t: Date.now(), mode: game.mode ?? 'dice', players }].slice(-500));
}

// ---- Feuille de score (vrais dés) ----
// Brelan et carré : selon les tables, on compte les 5 dés ou seulement les dés identiques.
const range = min => [0, ...Array.from({ length: 31 - min }, (_, i) => i + min)];
const FIXED = { full: 25, petite: 30, grande: 40, yams: 50 };
const choices = id => id === 'prime' ? Array.from({ length: 13 }, (_, i) => i * 100) : id[0] === 'n' ? [0, 1, 2, 3, 4, 5].map(n => n * +id[1]) : FIXED[id] ? [0, FIXED[id]] : range({ brelan: 3, carre: 4 }[id] ?? 5);

function sheet() {
  app.className = 'wide' + (game.players.length > 3 ? ' many' : '');
  const hide = mask && !review, ps = game.players, all = ps.map(p => totals(p.scores));
  const rows = list => list.map(c => h('tr', {}, h('th', { scope: 'row' }, c.name), ps.map((p, i) => {
    const v = p.scores[c.id];
    return h('td', {}, h('button', { disabled: review, class: 'slot' + (v === undefined ? '' : v || hide ? ' full' : ' zero'), 'data-k': `s${i}${c.id}`,
      'aria-label': `${c.name}, ${p.name} : ${v === undefined ? 'à remplir' : hide ? 'remplie' : v}`, onclick: () => pick(i, c) }, v !== undefined && hide ? '•' : String(v ?? '')));
  })));
  const line = (name, f, cls = '') => h('tr', { class: 'sum ' + cls }, h('th', { scope: 'row' }, name), all.map(t => h('td', {}, String(f(t)))));
  const missing = ps.reduce((n, p) => n + CATS.filter(c => p.scores[c.id] === undefined).length, 0);
  const { scrollLeft: x = 0, scrollTop: y = 0 } = app.querySelector('.pad') ?? {};
  draw(
    h('div', { class: 'top' }, h('button', { class: 'link', onclick: leave }, 'Accueil'), review ? h('button', { class: 'btn main small', onclick: () => { review = false; render(); } }, 'Voir le résultat')
      : missing ? h('span', {}, 'Touche une case')
      : h('button', { class: 'btn main small', onclick: () => { game.closed = true; store('game', game); saveBest(); render(); } }, 'Voir le résultat'), h('div', { class: 'tools' }, missing > 0 && !review && eye(), h('button', { class: 'link', onclick: rules }, 'Règles'))),
    h('div', { class: 'pad' }, h('table', {},
      h('thead', {}, h('tr', {}, h('td', {}), ps.map(p => h('th', { scope: 'col' }, p.name)))),
      h('tbody', {}, rows(UPPER), line('Bonus +35', t => hide ? '•' : t.bonus ? '+35' : `${t.upper}/63`), rows(LOWER), rows([PRIME]), line('Total', t => hide ? '•••' : t.total, 'total')))));
  app.querySelector('.pad').scrollTo(x, y);
}
function pick(i, c) {
  const p = game.players[i], cur = p.scores[c.id];
  const set = v => {
    if (v === undefined) delete p.scores[c.id]; else p.scores[c.id] = v;
    store('game', game); dlg.close(); render();
    say(mask ? `${p.name}, ${c.name} : ${v === undefined ? 'effacé' : 'noté'}` : `${p.name}, ${c.name} : ${v ?? 'effacé'}. Total ${totals(p.scores).total}`);
  };
  open(`${c.name}, ${p.name}`, h('p', {}, mask && cur !== undefined ? 'Case déjà remplie. Choisis une valeur pour la remplacer.' : c.hint),
    h('div', { class: 'keys' }, choices(c.id).map(v => h('button', { 'aria-pressed': String(v === cur && !mask), onclick: () => set(v) }, v ? String(v) : c.id === 'prime' ? 'Aucune (0)' : 'Barré (0)'))),
    cur !== undefined && h('button', { class: 'link', onclick: () => set(undefined) }, 'Effacer la case'));
}
async function bot() {
  if (game.mode === 'sheet') return;
  const s = session, p = game.players[game.turn];
  if (!p.bot || isDone(p.scores)) return;
  const ok = async ms => { await wait(ms); return s === session; };
  if (!await ok(600)) return;
  while (game.rolls < 3) {
    if (game.rolls) {
      game.held = botHold(game.dice, 3 - game.rolls, p.scores); store('game', game); render();
      if (!await ok(900)) return;
      if (game.held.every(Boolean)) break;
    }
    await roll();
    if (!await ok(500)) return;
  }
  sel = botCategory(game.dice, p.scores); view = game.turn; render();
  if (!await ok(1100)) return;
  place(botCategory(game.dice, p.scores));
}
function end() {
  app.className = 'home end';
  const r = game.players.map(p => ({ name: p.name, total: totals(p.scores).total })).sort((a, b) => b.total - a.total);
  const win = r.filter(p => p.total === r[0].total);
  draw(
    h('h1', {}, r.length === 1 ? `${r[0].total} points` : win.length > 1 ? 'Égalité !' : `Victoire : ${win[0].name}`),
    h('ol', { class: 'rank' }, r.map(p => h('li', {}, h('span', {}, p.name), h('b', {}, String(p.total))))),
    h('div', { class: 'stack' }, h('button', { class: 'btn main', onclick: start }, 'Rejouer'),
      game.mode === 'sheet' && h('button', { class: 'btn', onclick: () => { review = true; render(); } }, 'Revoir la feuille'),
      h('button', { class: 'btn', onclick: records }, 'Historique et stats'), h('button', { class: 'btn', onclick: leave }, 'Accueil')));
}

// ---- Dialogues ----
function open(title, ...kids) {
  dlg.replaceChildren(h('h2', {}, title), ...kids.filter(Boolean), h('button', { class: 'btn', style: 'width:100%', onclick: () => dlg.close() }, 'Fermer'));
  dlg.showModal();
}
function rules() {
  open('Règles',
    h('p', {}, 'À ton tour, lance les cinq dés jusqu’à trois fois en gardant ceux que tu veux. Inscris ensuite le résultat dans une case libre, même si elle vaut zéro.'),
    h('dl', {}, [...CATS, PRIME].flatMap(c => [h('dt', {}, c.name), h('dd', {}, c.hint)]), h('dt', {}, 'Bonus'), h('dd', {}, '+35 dès 63 points dans la colonne des chiffres')),
    mode === 'dice' && h('p', {}, 'Au clavier : 1 à 5 pour garder un dé, L pour lancer.'));
}
function records() {
  const hist = load('history', []), stats = playerStats(hist), best = bestScores(hist, load('best', []));
  if (!best.length && !hist.length) return open('Historique et stats', h('p', {}, 'Termine une partie pour la retrouver ici.'));
  const date = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  const remove = g => e => {
    if (!e.target.dataset.sure) { e.target.dataset.sure = 1; e.target.textContent = 'Confirmer la suppression'; return; }
    store('history', load('history', []).filter(x => x.t !== g.t)); dlg.close(); records();
  };
  open('Historique et stats',
    stats.length > 0 && h('table', { class: 'stats' },
      h('thead', {}, h('tr', {}, ['Joueur', 'Parties', 'Victoires', 'Moyenne', 'Record'].map(t => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, stats.map(p => h('tr', {}, h('th', { scope: 'row' }, p.name), [p.games, p.wins, p.average, p.best].map(v => h('td', {}, String(v))))))),
    hist.length > 0 && h('h3', {}, 'Parties jouées'),
    ...hist.slice(-30).reverse().map(g => h('details', { class: 'past' },
      h('summary', {}, h('span', {}, date(g.t)), h('b', {}, [...g.players].sort((a, b) => b.total - a.total).map(p => `${p.name} ${p.total}`).join(', '))),
      h('button', { class: 'link', onclick: remove(g) }, 'Supprimer cette partie'))),
    h('h3', {}, 'Meilleurs scores'),
    h('ol', { class: 'rank', style: 'padding:0;margin-bottom:14px' }, best.map(x => h('li', {}, h('span', {}, `${x.name}, ${x.day}`), h('b', {}, String(x.total))))));
}
addEventListener('keydown', e => {
  if (screen !== 'game' || game.mode === 'sheet' || dlg.open || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^[1-5]$/.test(e.key)) app.querySelector(`[data-k=d${e.key - 1}]`)?.click();
  if (e.key.toLowerCase() === 'l' && !sel) app.querySelector('[data-k=go]')?.click();
});

render();
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => { /* le jeu marche sans, mais pas hors ligne */ });
