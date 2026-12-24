import { UPPER, LOWER, CATS, cat, totals, isDone, rollDie, botHold, botCategory } from './rules.js';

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

let setup = load('setup', [{ name: 'Joueur 1', bot: false }, { name: 'Robot', bot: true }]);
let game = load('game', null);
let screen = 'home', view = 0, sel = null, rolling = false, session = 0;

function draw(...kids) {
  const k = document.activeElement?.dataset?.k;
  app.replaceChildren(...kids);
  if (k) app.querySelector(`[data-k="${k}"]`)?.focus({ preventScroll: true });
}
const render = () => screen === 'home' ? home() : isDone(game.players.at(-1).scores) ? end() : board();
const say = t => { $('#live').textContent = t; };

// ---- Accueil ----
function home() {
  app.className = 'home';
  const live = game && !isDone(game.players.at(-1).scores);
  const saveSetup = () => store('setup', setup);
  draw(
    h('h1', { class: 'logo', 'aria-label': 'Dékalé' }, [...'Dékalé'].map(c => h('span', { 'aria-hidden': 'true' }, c))),
    h('p', {}, 'Cinq dés, trois lancers, treize cases. À plusieurs sur le même écran ou contre le robot.'),
    h('div', { class: 'players' }, setup.map((p, i) => h('div', { class: 'player' },
      h('input', { value: p.name, maxlength: 14, 'aria-label': `Nom du joueur ${i + 1}`, 'data-k': 'n' + i, oninput: e => { p.name = e.target.value; saveSetup(); } }),
      h('button', { 'aria-pressed': String(p.bot), 'data-k': 'b' + i, onclick: () => {
        p.bot = !p.bot;
        if (p.bot && /^Joueur \d$/.test(p.name)) p.name = 'Robot'; else if (!p.bot && p.name === 'Robot') p.name = 'Joueur ' + (i + 1);
        saveSetup(); home();
      } }, 'Robot'),
      setup.length > 1 && h('button', { 'aria-label': `Retirer ${p.name || 'ce joueur'}`, onclick: () => { setup.splice(i, 1); saveSetup(); home(); } }, '×'))),
      setup.length < 6 && h('button', { class: 'link', onclick: () => { setup.push({ name: 'Joueur ' + (setup.length + 1), bot: false }); saveSetup(); home(); } }, 'Ajouter un joueur')),
    h('div', { class: 'stack' },
      live && h('button', { class: 'btn main', onclick: () => enter() }, 'Reprendre la partie'),
      h('button', { class: 'btn' + (live ? '' : ' main'), onclick: start }, live ? 'Nouvelle partie' : 'Jouer'),
      h('div', { class: 'row' }, h('button', { class: 'link', onclick: rules }, 'Règles'), h('button', { class: 'link', onclick: records }, 'Meilleurs scores'))));
}
function start() {
  game = {
    players: setup.map((p, i) => ({ name: p.name.trim() || 'Joueur ' + (i + 1), bot: p.bot, scores: {} })),
    turn: 0, dice: [0, 0, 0, 0, 0], held: Array(5).fill(false), rolls: 0,
  };
  store('game', game); enter();
}
function enter() { screen = 'game'; view = game.turn; sel = null; session++; render(); bot(); }
function leave() { screen = 'home'; session++; rolling = false; render(); }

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
      'aria-label': `${c.name} : ${done ?? (pts === null ? 'libre' : pts + ' points possibles')}`,
      'aria-pressed': String(sel === c.id), onclick: () => { sel = sel === c.id ? null : c.id; render(); },
    }, h('span', {}, c.name), h('b', {}, String(done ?? pts ?? '')));
  };
  const all = game.held.every(Boolean), left = 3 - game.rolls;
  const msg = rolling ? 'Les dés roulent…' : cur.bot ? `${cur.name} réfléchit…`
    : !game.rolls ? `À toi, ${cur.name}` : left ? 'Touche les dés à garder, ou choisis une case' : 'Choisis une case';
  draw(
    h('div', { class: 'top' }, h('button', { class: 'link', onclick: leave }, 'Quitter'),
      h('span', {}, `Tour ${Math.min(13, Object.keys(cur.scores).length + 1)} sur 13`), h('button', { class: 'link', onclick: rules }, 'Règles')),
    h('div', { class: 'tabs' }, game.players.map((p, i) => h('button', {
      class: 'tab' + (i === game.turn ? ' turn' : ''), 'aria-pressed': String(i === view), 'data-k': 't' + i, onclick: () => { view = i; sel = null; render(); },
    }, h('span', {}, p.name), h('b', {}, String(totals(p.scores).total))))),
    h('div', { class: 'sheet' },
      h('div', {}, UPPER.map(cell), h('div', { class: 'cell bonus' }, h('span', {}, 'Bonus +35'), h('b', {}, t.bonus ? '+35' : `${t.upper}/63`))),
      h('div', {}, LOWER.map(cell))),
    h('div', { class: 'tray' },
      h('p', { class: 'say' }, msg),
      h('div', { class: 'dice' }, game.dice.map((v, i) => die(v, i, mine))),
      sel && active
        ? h('button', { class: 'btn main', 'data-k': 'go', onclick: () => place(sel) }, `Inscrire ${cat(sel).score(game.dice)} en ${cat(sel).name}`)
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
  p.scores[id] = pts; say(`${p.name} inscrit ${pts} en ${cat(id).name}`);
  Object.assign(game, { turn: (game.turn + 1) % game.players.length, dice: [0, 0, 0, 0, 0], held: Array(5).fill(false), rolls: 0 });
  view = game.turn; sel = null; store('game', game);
  if (isDone(game.players.at(-1).scores)) {
    const day = new Date().toLocaleDateString('fr-FR');
    store('best', [...load('best', []), ...game.players.filter(q => !q.bot).map(q => ({ name: q.name, total: totals(q.scores).total, day }))]
      .sort((a, b) => b.total - a.total).slice(0, 10));
  }
  render(); bot();
}
async function bot() {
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
    h('div', { class: 'stack' }, h('button', { class: 'btn main', onclick: start }, 'Rejouer'), h('button', { class: 'btn', onclick: leave }, 'Accueil')));
}

// ---- Dialogues ----
function open(title, ...kids) {
  dlg.replaceChildren(h('h2', {}, title), ...kids, h('button', { class: 'btn main', style: 'width:100%', onclick: () => dlg.close() }, 'Fermer'));
  dlg.showModal();
}
function rules() {
  open('Règles',
    h('p', {}, 'À ton tour, lance les cinq dés jusqu’à trois fois en gardant ceux que tu veux. Inscris ensuite le résultat dans une case libre, même si elle vaut zéro.'),
    h('dl', {}, CATS.flatMap(c => [h('dt', {}, c.name), h('dd', {}, c.hint)]), h('dt', {}, 'Bonus'), h('dd', {}, '+35 dès 63 points dans la colonne des chiffres')),
    h('p', {}, 'Au clavier : 1 à 5 pour garder un dé, L pour lancer.'));
}
function records() {
  const b = load('best', []);
  open('Meilleurs scores', b.length
    ? h('ol', { class: 'rank', style: 'padding:0;margin-bottom:14px' }, b.map(x => h('li', {}, h('span', {}, `${x.name}, ${x.day}`), h('b', {}, String(x.total)))))
    : h('p', {}, 'Termine une partie pour voir ton score ici.'));
}
addEventListener('keydown', e => {
  if (screen !== 'game' || dlg.open || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^[1-5]$/.test(e.key)) app.querySelector(`[data-k=d${e.key - 1}]`)?.click();
  if (e.key.toLowerCase() === 'l' && !sel) app.querySelector('[data-k=go]')?.click();
});

render();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
