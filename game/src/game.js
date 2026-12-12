// Tidebound Lanterns — a complete roguelike deckbuilder.
// You are the last lantern-keeper climbing a drowned clocktower: pick a path
// up a branching map of rooms, fight with a deck you build as you go, spend
// gold in shops, rest, gamble on mysteries, and face the Hollow Keeper at the
// top. Win or drown — every run reshuffles the tower.
//
// Plain classic scripts, no libraries, no network: open game/index.html and play.
'use strict';

/* ---------------- utilities ---------------- */
const $ = s => document.querySelector(s);
const params = new URLSearchParams(location.search);
let rngState = (parseInt(params.get('seed') || '', 10) || (Math.random() * 2 ** 31)) >>> 0;
function rnd() { // mulberry32 — deterministic when ?seed= is given
  rngState = (rngState + 0x6D2B79F5) >>> 0;
  let t = rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = arr => arr[Math.floor(rnd() * arr.length)];
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let uidSeq = 1;

/* ---------------- sound (procedural WebAudio, no files) ---------------- */
let audioCtx = null, soundOn = true;
function beep(freq, dur = 0.12, type = 'sine', vol = 0.16, slide = 0) {
  if (!soundOn) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), audioCtx.currentTime + dur);
    g.gain.setValueAtTime(vol, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + dur);
  } catch (e) { /* audio is decoration; never break the game for it */ }
}
const SFX = {
  play: () => beep(520, .1, 'triangle', .14, 240),
  hit: () => beep(160, .16, 'sawtooth', .16, -90),
  block: () => beep(300, .12, 'square', .08, 60),
  hurt: () => beep(110, .22, 'sawtooth', .18, -50),
  coin: () => { beep(880, .09, 'sine', .14); setTimeout(() => beep(1320, .14, 'sine', .14), 70); },
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, .22, 'triangle', .15), i * 120)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => beep(f, .3, 'triangle', .15), i * 160)),
  turn: () => beep(440, .09, 'sine', .1, 120),
};

/* ---------------- particles (ambient embers + bursts) ---------------- */
const fxCanvas = $('#fx'), fxCtx = fxCanvas.getContext('2d');
let particles = [];
for (let i = 0; i < 42; i++) particles.push({ x: rnd() * 1280, y: rnd() * 720, r: 1 + rnd() * 2.4,
  vy: -0.18 - rnd() * 0.4, vx: (rnd() - .5) * .25, a: .25 + rnd() * .55, ambient: true });
function burst(x, y, color, n = 16) {
  for (let i = 0; i < n; i++) particles.push({ x, y, r: 2 + rnd() * 3.4, color,
    vx: (rnd() - .5) * 5.4, vy: -rnd() * 4.4, life: 34 + rnd() * 22, a: .95 });
}
(function tickFx() {
  fxCtx.clearRect(0, 0, 1280, 720);
  particles = particles.filter(p => p.ambient || --p.life > 0);
  for (const p of particles) {
    p.x += p.vx; p.y += p.vy;
    if (p.ambient) { if (p.y < -6) { p.y = 726; p.x = rnd() * 1280; } p.vy += Math.sin(p.x * .02) * .002; }
    else p.vy += .13;
    fxCtx.globalAlpha = p.ambient ? p.a * (0.7 + 0.3 * Math.sin(Date.now() / 480 + p.x)) : p.a * Math.min(1, p.life / 22);
    fxCtx.fillStyle = p.color || '#ffcf87';
    fxCtx.beginPath(); fxCtx.arc(p.x, p.y, p.r, 0, 7); fxCtx.fill();
  }
  fxCtx.globalAlpha = 1;
  requestAnimationFrame(tickFx);
})();

function floater(el, text, cls = 'dmg') {
  if (!el) return;
  const stage = $('#stage').getBoundingClientRect(), r = el.getBoundingClientRect();
  const d = document.createElement('div');
  d.className = 'floater ' + cls; d.textContent = text;
  d.style.left = ((r.left + r.width / 2 - stage.left) / stage.width * 100) + '%';
  d.style.top = ((r.top + r.height * 0.18 - stage.top) / stage.height * 100) + '%';
  $('#floaters').appendChild(d);
  setTimeout(() => d.remove(), 1100);
}
let toastTimer = 0;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, 2600);
}

/* ---------------- run state ---------------- */
const TOTAL_ROWS = 9; // 8 room rows + the boss at the top
let G = null;
function newRun() {
  G = {
    screen: 'title', hp: 80, maxHp: 80, gold: 99,
    deck: STARTER_DECK.map(id => ({ id, up: false })),
    charms: [], map: genMap(), pos: null, visited: new Set(),
    roomsCleared: 0, kills: 0, turns: 0, combat: null,
    reward: null, shop: null, event: null, over: false, won: false,
  };
  return G;
}
const hasCharm = id => G.charms.includes(id);
function score() {
  return G.roomsCleared * 120 + G.kills * 30 + G.gold + G.deck.length * 5 + (G.won ? 500 : 0);
}
function cardDef(inst) { return CARD_BY_ID[inst.id]; }
function cardCost(inst) { const c = cardDef(inst); return inst.up && c.up.cost !== undefined ? c.up.cost : c.cost; }
function cardFx(inst) { const c = cardDef(inst); return inst.up && c.up.fx ? c.up.fx : c.fx; }
function cardDesc(inst) { const c = cardDef(inst); return inst.up && c.up.desc ? c.up.desc : c.desc; }
function randomCardId(elite) {
  const pool = CARDS.filter(c => c.rarity !== 'starter');
  const roll = rnd();
  const want = elite ? (roll < .34 ? 'rare' : roll < .72 ? 'uncommon' : 'common')
                     : (roll < .12 ? 'rare' : roll < .44 ? 'uncommon' : 'common');
  const sub = pool.filter(c => c.rarity === want);
  return pick(sub.length ? sub : pool).id;
}
function gainCharm() {
  const left = CHARMS.filter(c => !G.charms.includes(c.id));
  if (!left.length) { G.gold += 60; return null; }
  const c = pick(left); G.charms.push(c.id);
  if (c.id === 'brassheart') { G.maxHp += 14; G.hp += 14; }
  return c;
}

/* ---------------- the tower map ----------------
   9 rows: shore fights at the bottom, the Hollow Keeper alone at the top.
   Each node links upward to 1–2 nodes in the next row, so every run is a
   choice between safety (rest/shop) and greed (elite). */
function genMap() {
  const rows = [];
  for (let r = 0; r < TOTAL_ROWS - 1; r++) {
    const count = r === 0 ? 3 : ri(2, 3);
    const row = [];
    for (let i = 0; i < count; i++) {
      let type = 'combat';
      if (r > 0) {
        const roll = rnd();
        type = roll < .52 ? 'combat' : roll < .66 ? 'event' : roll < .79 ? 'shop'
             : roll < .90 ? 'rest' : 'elite';
        if (r === 1 && type === 'elite') type = 'event';       // no elites too early
        if (r === TOTAL_ROWS - 2 && i === 0) type = 'rest';    // a breather before the boss
        if (r === 3 && i === 0) type = 'shop';                 // guaranteed mid-run shop
      }
      row.push({ row: r, idx: i, type, next: [] });
    }
    rows.push(row);
  }
  rows.push([{ row: TOTAL_ROWS - 1, idx: 0, type: 'boss', next: [] }]);
  for (let r = 0; r < TOTAL_ROWS - 1; r++) {
    const cur = rows[r], nxt = rows[r + 1];
    cur.forEach((node, i) => {
      const frac = cur.length === 1 ? .5 : i / (cur.length - 1);
      const near = Math.round(frac * (nxt.length - 1));
      node.next = [near];
      if (nxt.length > 1 && rnd() < .45) {
        const alt = near + (rnd() < .5 ? -1 : 1);
        if (alt >= 0 && alt < nxt.length && !node.next.includes(alt)) node.next.push(alt);
      }
    });
    // guarantee every node above is reachable from somewhere below
    nxt.forEach((node, j) => {
      if (!cur.some(n => n.next.includes(j))) {
        const frac = nxt.length === 1 ? .5 : j / (nxt.length - 1);
        cur[Math.round(frac * (cur.length - 1))].next.push(j);
      }
    });
  }
  return rows;
}
function reachableNodes() {
  if (!G.pos) return G.map[0];
  const cur = G.map[G.pos.row][G.pos.idx];
  return cur.next.map(j => G.map[G.pos.row + 1][j]);
}

/* ---------------- HUD ---------------- */
function renderHud() {
  $('#hud').hidden = G.screen === 'title';
  $('#hud-hp').textContent = `${Math.max(0, G.hp)}/${G.maxHp}`;
  $('#hud-hpfill').style.width = Math.max(0, G.hp / G.maxHp * 100) + '%';
  $('#hud-gold').textContent = G.gold;
  $('#hud-room').textContent = `${G.roomsCleared}/${TOTAL_ROWS}`;
  $('#hud-score').textContent = score();
  $('#hud-deck').textContent = G.deck.length;
  $('#hud-charms').innerHTML = G.charms.map(id => {
    const c = CHARMS.find(x => x.id === id);
    return `<span title="${esc(c.name)} — ${esc(c.desc)}">${c.icon}</span>`;
  }).join('');
}
function render() {
  renderHud();
  const s = $('#screen');
  if (G.screen === 'title') s.innerHTML = titleHtml(), bindTitle();
  else if (G.screen === 'map') s.innerHTML = mapHtml(), bindMap();
  else if (G.screen === 'combat') s.innerHTML = combatHtml(), bindCombat();
  else if (G.screen === 'reward') s.innerHTML = rewardHtml(), bindReward();
  else if (G.screen === 'shop') s.innerHTML = shopHtml(), bindShop();
  else if (G.screen === 'rest') s.innerHTML = restHtml(), bindRest();
  else if (G.screen === 'event') s.innerHTML = eventHtml(), bindEvent();
  else if (G.screen === 'end') s.innerHTML = endHtml(), bindEnd();
}

/* ---------------- card + enemy art ---------------- */
function cardHtml(inst, opts = {}) {
  const c = cardDef(inst);
  const cls = ['card', c.type, 'rarity-' + c.rarity, inst.up ? 'upgraded' : '',
               opts.small ? 'small' : '', opts.static ? 'static' : '',
               opts.unplayable ? 'unplayable' : '', opts.selected ? 'selected' : ''].join(' ');
  const rot = opts.rot ? ` style="transform:rotate(${opts.rot}deg)"` : '';
  return `<div class="${cls}" ${opts.attrs || ''}${rot} title="${esc(c.name)} — ${esc(cardDesc(inst))}">
    <div class="cost">${cardCost(inst)}</div>
    <div class="cname">${esc(c.name)}${inst.up ? ' +' : ''}</div>
    <div class="cart">${c.icon}</div>
    <div class="ctype">${c.type}</div>
    <div class="cdesc">${esc(cardDesc(inst))}</div>
    <div class="carch">${c.arch} · ${c.rarity}</div>
    ${opts.key ? `<div class="key">[${opts.key}]</div>` : ''}
  </div>`;
}
function enemySvg(shape, hue) {
  const body = `hsl(${hue} 55% 42%)`, dark = `hsl(${hue} 60% 26%)`, lite = `hsl(${hue} 80% 68%)`;
  const eyes = (x1, x2, y, r = 7) =>
    `<circle cx="${x1}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x2}" cy="${y}" r="${r}" fill="#fff"/>
     <circle cx="${x1}" cy="${y + 1}" r="${r * .45}" fill="#10131c"/><circle cx="${x2}" cy="${y + 1}" r="${r * .45}" fill="#10131c"/>`;
  const mouth = (y, w = 26) => `<path d="M${100 - w / 2} ${y} Q100 ${y + 12} ${100 + w / 2} ${y}" stroke="#10131c" stroke-width="5" fill="none" stroke-linecap="round"/>`;
  const shapes = {
    kelp: `<path d="M55 195 C40 130 70 110 58 55 C50 20 78 8 84 34 C90 62 70 90 82 128 L118 128 C130 90 110 62 116 34 C122 8 150 20 142 55 C130 110 160 130 145 195 Z" fill="${body}"/>
           <path d="M70 195 C66 150 84 130 78 96 M130 195 C134 150 116 130 122 96" stroke="${dark}" stroke-width="7" fill="none"/>
           ${eyes(84, 116, 108)}${mouth(132, 30)}`,
    crab: `<ellipse cx="100" cy="140" rx="62" ry="44" fill="${body}"/>
           <circle cx="34" cy="96" r="27" fill="${dark}"/><circle cx="166" cy="96" r="27" fill="${dark}"/>
           <path d="M34 96 L14 74 M166 96 L186 74" stroke="${dark}" stroke-width="13" stroke-linecap="round"/>
           <path d="M52 178 L30 198 M76 184 L62 202 M148 178 L170 198 M124 184 L138 202" stroke="${dark}" stroke-width="9" stroke-linecap="round"/>
           <path d="M82 104 L78 76 M118 104 L122 76" stroke="${dark}" stroke-width="7"/>
           ${eyes(78, 122, 70, 9)}${mouth(150, 34)}`,
    gull: `<ellipse cx="100" cy="132" rx="46" ry="56" fill="${lite}"/>
           <path d="M58 108 C18 88 8 52 26 30 C44 58 62 66 70 84 Z M142 108 C182 88 192 52 174 30 C156 58 138 66 130 84 Z" fill="${body}"/>
           <circle cx="100" cy="66" r="30" fill="${lite}"/>
           <path d="M100 74 L128 86 L100 96 L86 84 Z" fill="#ffb84d"/>
           ${eyes(88, 112, 60, 6)}
           <path d="M84 188 L80 204 M116 188 L120 204" stroke="#ffb84d" stroke-width="6" stroke-linecap="round"/>`,
    bell: `<path d="M100 26 C64 26 52 66 52 104 L40 150 L160 150 L148 104 C148 66 136 26 100 26Z" fill="${body}"/>
           <rect x="34" y="146" width="132" height="16" rx="8" fill="${dark}"/>
           <circle cx="100" cy="182" r="17" fill="${lite}"/>
           <path d="M66 60 C60 92 62 118 66 140 M134 60 C140 92 138 118 134 140" stroke="${dark}" stroke-width="6" fill="none" opacity=".6"/>
           ${eyes(82, 118, 104)}${mouth(128, 30)}`,
    eel: `<path d="M30 196 C30 140 84 150 84 108 C84 70 128 66 132 34 C150 52 146 84 122 96 C96 109 104 138 128 152 C156 168 172 158 176 196 Z" fill="${body}"/>
          <circle cx="138" cy="40" r="13" fill="#ffd98a"/><circle cx="138" cy="40" r="22" fill="#ffd98a" opacity=".3"/>
          <path d="M52 176 C70 164 92 166 108 178" stroke="${lite}" stroke-width="6" fill="none"/>
          ${eyes(112, 140, 78, 6)}${mouth(100, 22)}`,
    brute: `<path d="M42 196 L48 104 C50 62 74 40 100 40 C126 40 150 62 152 104 L158 196 Z" fill="${body}"/>
            <path d="M48 104 C22 96 12 66 26 44 C40 66 52 72 56 88 Z M152 104 C178 96 188 66 174 44 C160 66 148 72 144 88 Z" fill="${dark}"/>
            <circle cx="66" cy="70" r="12" fill="${lite}"/><circle cx="134" cy="66" r="15" fill="${lite}"/>
            <circle cx="100" cy="52" r="10" fill="${lite}"/>
            ${eyes(82, 118, 108, 8)}
            <path d="M76 146 L88 132 L100 146 L112 132 L124 146" stroke="#fff" stroke-width="6" fill="none" stroke-linejoin="round"/>`,
    siren: `<path d="M100 30 C70 30 58 58 62 92 L52 196 L148 196 L138 92 C142 58 130 30 100 30Z" fill="${body}"/>
            <path d="M62 70 C40 96 44 140 58 168 M138 70 C160 96 156 140 142 168" stroke="${dark}" stroke-width="11" fill="none" stroke-linecap="round"/>
            <circle cx="100" cy="72" r="27" fill="${lite}"/>
            <path d="M74 58 C84 38 116 38 126 58 C112 48 88 48 74 58Z" fill="${dark}"/>
            ${eyes(90, 110, 70, 5)}
            <ellipse cx="100" cy="90" rx="7" ry="9" fill="#5e1622"/>
            <path d="M78 140 Q100 128 122 140 M78 162 Q100 150 122 162" stroke="${lite}" stroke-width="5" fill="none" opacity=".8"/>`,
    keeper: `<path d="M100 14 C58 14 40 56 46 104 L34 200 L166 200 L154 104 C160 56 142 14 100 14Z" fill="${dark}"/>
             <ellipse cx="100" cy="76" rx="34" ry="42" fill="#0a0f1e"/>
             <circle cx="86" cy="70" r="6" fill="#ffd98a"/><circle cx="114" cy="70" r="6" fill="#ffd98a"/>
             <path d="M84 104 Q100 94 116 104" stroke="#ffd98a" stroke-width="4" fill="none"/>
             <path d="M46 118 C18 128 12 156 24 178 M154 118 C182 128 188 156 176 178" stroke="${dark}" stroke-width="17" fill="none" stroke-linecap="round"/>
             <circle cx="24" cy="186" r="15" fill="#ffd98a"/><circle cx="176" cy="186" r="15" fill="#7fd4ff"/>
             <circle cx="24" cy="186" r="26" fill="#ffd98a" opacity=".25"/><circle cx="176" cy="186" r="26" fill="#7fd4ff" opacity=".25"/>`,
  };
  return `<svg viewBox="0 0 200 210" role="img" aria-label="${shape}">${shapes[shape] || shapes.kelp}</svg>`;
}
function keeperSvg() {
  return `<svg viewBox="0 0 200 210" style="height:168px" role="img" aria-label="The lantern-keeper">
    <path d="M100 22 C66 22 52 56 56 96 L46 202 L154 202 L144 96 C148 56 134 22 100 22Z" fill="#1d4e5e"/>
    <path d="M56 96 L46 202 L78 202 L76 104 Z" fill="#173d4a"/>
    <ellipse cx="100" cy="74" rx="27" ry="33" fill="#f2c99a"/>
    <path d="M72 66 C76 38 124 38 128 66 C114 52 86 52 72 66Z" fill="#12303c"/>
    <circle cx="90" cy="72" r="4" fill="#14202e"/><circle cx="110" cy="72" r="4" fill="#14202e"/>
    <path d="M90 90 Q100 97 110 90" stroke="#8a5a34" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M144 108 C168 116 176 134 172 152" stroke="#1d4e5e" stroke-width="16" fill="none" stroke-linecap="round"/>
    <rect x="156" y="148" width="34" height="42" rx="8" fill="#3a2a12" stroke="#ffd98a" stroke-width="3"/>
    <circle cx="173" cy="169" r="11" fill="#ffd98a"/><circle cx="173" cy="169" r="24" fill="#ffd98a" opacity=".28"/>
    <path d="M70 140 L130 140" stroke="#ffd98a" stroke-width="6" stroke-linecap="round" opacity=".8"/>
  </svg>`;
}

/* ---------------- title ---------------- */
function titleHtml() {
  const demo = ['wildfire', 'maelstrom', 'anchordrop'].map((id, i) =>
    cardHtml({ id, up: i === 1 }, { static: true, small: true, rot: [-5, 0, 5][i] })).join('');
  return `<div class="title-wrap">
    <div style="font-size:54px">🏮</div>
    <h1 class="game-title">Tidebound<br>Lanterns</h1>
    <p class="tagline">The harbour drowned, the clocktower still tolls. Climb nine rooms of
      flooded dark with a deck of lantern-light — <b>build your deck as you climb</b>,
      read every enemy's intent, and put out the Hollow Keeper at the top.</p>
    <div class="title-cards">${demo}</div>
    <button class="btn" id="btn-start">▶ &nbsp;Begin the climb</button>
    <div class="howto">
      <div><b>🃏 Play cards</b> — click a card, then click its target. Energy refills each turn.</div>
      <div><b>👁️ Read intents</b> — the badge over each enemy shows exactly what it will do.</div>
      <div><b>🗺️ Choose your path</b> — fights, elites, shops, rests and mysteries branch upward.</div>
      <div><b>⌨️ Keys</b> — <kbd>1</kbd>–<kbd>9</kbd> cards · <kbd>Space</kbd> end turn · <kbd>D</kbd> deck · <kbd>M</kbd> map</div>
    </div>
  </div>`;
}
function bindTitle() {
  $('#btn-start').onclick = () => { SFX.turn(); G.screen = 'map'; render(); };
}

/* ---------------- map screen ---------------- */
function nodeXY(node) {
  const row = G.map[node.row];
  const jitter = ((node.row * 7 + node.idx * 13) % 5 - 2) * 2.4;
  const x = row.length === 1 ? 50 : 16 + (node.idx / (row.length - 1)) * 68 + jitter;
  const y = 94 - (node.row / (TOTAL_ROWS - 1)) * 86;
  return { x, y };
}
function mapHtml(viewOnly = false) {
  const reach = viewOnly ? [] : reachableNodes();
  let lines = '';
  for (const row of G.map) for (const n of row) for (const j of n.next) {
    const a = nodeXY(n), b = nodeXY(G.map[n.row + 1][j]);
    const hot = G.pos && G.pos.row === n.row && G.pos.idx === n.idx;
    lines += `<line x1="${a.x}%" y1="${a.y}%" x2="${b.x}%" y2="${b.y}%"
      stroke="${hot ? '#ffd98a' : 'rgba(185,196,214,.4)'}" stroke-width="${hot ? 4 : 2.5}" stroke-dasharray="7 6"/>`;
  }
  let nodes = '';
  for (const row of G.map) for (const n of row) {
    const { x, y } = nodeXY(n), meta = NODE_META[n.type];
    const isReach = reach.includes(n);
    const isCur = G.pos && G.pos.row === n.row && G.pos.idx === n.idx;
    const done = G.visited.has(n.row + ':' + n.idx);
    nodes += `<button class="map-node ${n.type === 'boss' ? 'boss-node' : ''} ${isReach ? 'reachable' : ''} ${done && !isCur ? 'done' : ''} ${isCur ? 'current' : ''}"
      style="left:${x}%;top:${y}%;border-color:${isReach || n.type === 'boss' ? meta.color : ''}"
      data-row="${n.row}" data-idx="${n.idx}" ${isReach ? '' : 'disabled'}
      title="${meta.label} — room ${n.row + 1} of ${TOTAL_ROWS}">${done && !isCur ? '✓' : meta.icon}
      <span class="nlabel">${n.type === 'boss' ? '👁️ BOSS' : meta.label}</span></button>`;
  }
  const legend = Object.entries(NODE_META).filter(([k]) => k !== 'start')
    .map(([, m]) => `<div>${m.icon} ${m.label}</div>`).join('');
  return `<div class="map-wrap">
    <div class="map-main">
      <div class="map-title">🗼 The Drowned Clocktower</div>
      <div class="map-sub">${viewOnly ? 'Your route so far — the glowing room is where you stand.'
        : G.pos ? 'Choose the next room above you. The Keeper waits at the top.'
                : 'Pick a shore room to begin. Every path ends at the Hollow Keeper.'}</div>
      <div class="map-field"><svg id="map-svg">${lines}</svg>${nodes}</div>
    </div>
    <aside class="map-side panel">
      <h3>🎯 The goal</h3>
      <div class="goal-box">Climb <b>${TOTAL_ROWS} rooms</b> and defeat <b>The Hollow Keeper</b>.
        You are on room <b>${G.roomsCleared}/${TOTAL_ROWS}</b> with <b>${G.hp}/${G.maxHp} HP</b>,
        <b>🪙 ${G.gold}</b> and a <b>${G.deck.length}-card deck</b>. Death ends the run.</div>
      <h3>Rooms</h3><div class="legend">${legend}</div>
      <div class="goal-box">💡 Elites drop charms. Shops sell cards, healing and card removal.
        Rest to heal or upgrade. Thin decks draw their best cards more often.</div>
    </aside>
  </div>`;
}
function bindMap() {
  document.querySelectorAll('.map-node.reachable').forEach(el => {
    el.onclick = () => enterNode(G.map[+el.dataset.row][+el.dataset.idx]);
  });
}
function enterNode(node) {
  G.pos = { row: node.row, idx: node.idx };
  G.visited.add(node.row + ':' + node.idx);
  SFX.turn();
  if (node.type === 'combat' || node.type === 'elite' || node.type === 'boss') startCombat(node.type);
  else if (node.type === 'shop') { G.shop = genShop(); G.screen = 'shop'; render(); }
  else if (node.type === 'rest') { G.screen = 'rest'; render(); }
  else { G.event = pick(EVENTS); G.screen = 'event'; render(); }
}
function completeRoom() {
  G.roomsCleared = Math.max(G.roomsCleared, G.pos.row + 1);
  if (G.pos.row >= TOTAL_ROWS - 1) return; // boss handled by victory
  G.screen = 'map'; render();
}

/* ---------------- combat ---------------- */
function makeEnemy(key, scale = 1) {
  const d = ENEMIES[key];
  const hp = Math.round(ri(d.hp[0], d.hp[1]) * scale);
  return { key, name: d.name, hp, maxHp: hp, block: 0, str: 0, weak: 0, vuln: 0,
           burn: 0, poison: 0, shape: d.shape, hue: d.hue, boss: !!d.boss,
           pattern: d.pattern, intentIdx: ri(0, d.pattern.length - 1),
           gold: ri(d.gold[0], d.gold[1]) };
}
function startCombat(kind) {
  const row = G.pos.row;
  let keys;
  if (kind === 'boss') keys = ['keeper', 'eel'];
  else if (kind === 'elite') keys = [pick(ELITE_POOL)];
  else if (row === 0) keys = [pick(['kelp', 'gull', 'crab'])];
  else if (row <= 2) keys = rnd() < .5 ? [pick(NORMAL_POOL)] : [pick(NORMAL_POOL), pick(NORMAL_POOL)];
  else if (row <= 4) keys = rnd() < .6 ? [pick(NORMAL_POOL), pick(NORMAL_POOL)] : [pick(NORMAL_POOL)];
  else keys = rnd() < .55 ? [pick(NORMAL_POOL), pick(NORMAL_POOL)]
                          : [pick(NORMAL_POOL), pick(NORMAL_POOL), pick(['gull', 'kelp', 'eel'])];
  const scale = 1 + row * 0.04;
  G.combat = {
    kind, enemies: keys.map(k => makeEnemy(k, k === 'keeper' ? 1 : kind === 'boss' ? 0.8 : kind === 'elite' ? scale * 1.3 : scale)),
    energy: 0, maxEnergy: 3 + (hasCharm('brightwick') ? 1 : 0),
    block: 0, str: hasCharm('ironhook') ? 2 : 0,
    thorns: hasCharm('thornring') ? 3 : 0,
    ember: hasCharm('emberlens') ? 2 : 0,
    weak: 0, vuln: 0, turn: 1, selected: -1, busy: false,
    hand: [], drawPile: shuffle(G.deck.map(c => ({ ...c, uid: uidSeq++ }))),
    discard: [], exhaust: [],
    banner: kind === 'boss' ? '👁️ The Hollow Keeper rises from the flooded belfry!'
          : kind === 'elite' ? '💀 An elite horror blocks the stair!'
          : '⚔️ Something stirs in the dark water…',
  };
  G.screen = 'combat';
  startPlayerTurn(true);
}
function drawCards(n) {
  const c = G.combat;
  for (let i = 0; i < n; i++) {
    if (!c.drawPile.length) {
      if (!c.discard.length) return;
      c.drawPile = shuffle(c.discard); c.discard = [];
      toast('♻️ Discard shuffled back into your deck');
    }
    if (c.hand.length < 10) c.hand.push(c.drawPile.pop());
  }
}
function startPlayerTurn(first = false) {
  const c = G.combat;
  c.block = 0;
  c.energy = c.maxEnergy;
  c.selected = -1;
  drawCards(5 + (hasCharm('tidechart') ? 1 : 0));
  if (!first) c.banner = `— Turn ${c.turn} · your move —`;
  render();
}
function intentOf(e) { return e.pattern[e.intentIdx % e.pattern.length]; }
function intentText(e) {
  const it = intentOf(e);
  if (it.k === 'atk') {
    let amt = it.amt + e.str;
    if (e.weak > 0) amt = Math.floor(amt * .75);
    return { icon: '⚔️', text: `Attacks ${amt}${it.hits ? '×' + it.hits : ''}`, cls: '' };
  }
  if (it.k === 'block') return { icon: '🛡️', text: `Blocks ${it.amt}`, cls: 'block' };
  if (it.k === 'buff') return { icon: '⬆️', text: `Gains ${it.str} Strength`, cls: 'buff' };
  if (it.k === 'heal') return { icon: '💚', text: `Heals ${it.amt}`, cls: 'heal' };
  if (it.k === 'debuff') return { icon: '⬇️', text: it.weak ? `Weakens you ${it.weak}` : `Makes you Vulnerable ${it.vuln}`, cls: 'debuff' };
  return { icon: '❓', text: 'Unknown', cls: '' };
}
function statusChips(o, isPlayer) {
  const chips = [];
  if (o.block > 0) chips.push(`<span class="chip block">🛡️ ${o.block} Block</span>`);
  if (o.str > 0) chips.push(`<span class="chip str">💪 ${o.str} Strength</span>`);
  if (isPlayer && o.thorns > 0) chips.push(`<span class="chip thorns">🌹 ${o.thorns} Thorns</span>`);
  if (isPlayer && o.ember > 0) chips.push(`<span class="chip burn">♨️ Burns +${o.ember}</span>`);
  if (o.burn > 0) chips.push(`<span class="chip burn">🔥 ${o.burn} Burn</span>`);
  if (o.poison > 0) chips.push(`<span class="chip poison">☠️ ${o.poison} Poison</span>`);
  if (o.weak > 0) chips.push(`<span class="chip weak">⬇️ ${o.weak} Weak</span>`);
  if (o.vuln > 0) chips.push(`<span class="chip vuln">🎯 ${o.vuln} Vulnerable</span>`);
  return chips.join('');
}
function combatHtml() {
  const c = G.combat;
  const alive = c.enemies.filter(e => e.hp > 0);
  const targeting = c.selected >= 0;
  const enemies = c.enemies.map((e, i) => {
    if (e.hp <= 0) return '';
    const it = intentText(e);
    return `<div class="enemy ${e.boss ? 'boss' : ''} ${targeting ? 'targetable' : ''}" data-enemy="${i}"
        title="${esc(e.name)} — intent: ${esc(it.text)}">
      <div class="intent ${it.cls}">${it.icon} ${esc(it.text)}</div>
      <div class="sprite">${enemySvg(e.shape, e.hue)}</div>
      <div class="nameplate"><div class="nm">${e.boss ? '👁️ ' : ''}${esc(e.name)}</div>
        <div class="bar"><i style="width:${e.hp / e.maxHp * 100}%"></i><span>❤️ ${e.hp}/${e.maxHp}</span></div>
        <div class="status-row">${statusChips(e, false)}</div>
      </div></div>`;
  }).join('');
  const hand = c.hand.map((inst, i) => {
    const mid = (c.hand.length - 1) / 2;
    return cardHtml(inst, { key: i + 1, rot: (i - mid) * 2.4,
      attrs: `data-hand="${i}"`,
      unplayable: cardCost(inst) > c.energy || c.busy,
      selected: c.selected === i });
  }).join('');
  return `<div class="combat">
    <div class="turn-banner">${esc(c.banner)} &nbsp;·&nbsp; Room ${G.pos.row + 1}/${TOTAL_ROWS} · Turn ${c.turn} · ${alive.length} ${alive.length === 1 ? 'enemy' : 'enemies'} left</div>
    <div class="arena">
      <div class="keeper" id="keeper">
        <div class="sprite">${keeperSvg()}</div>
        <div class="nameplate"><div class="nm">🏮 You, the Keeper</div>
          <div class="bar"><i style="width:${Math.max(0, G.hp) / G.maxHp * 100}%"></i><span>❤️ ${Math.max(0, G.hp)}/${G.maxHp}</span></div>
          <div class="status-row">${statusChips(c, true)}</div>
        </div>
      </div>
      <div class="enemies">${enemies}</div>
    </div>
    <div class="hand-row">
      <div class="energy-orb" title="Energy — refills every turn"><div class="n">${c.energy}/${c.maxEnergy}</div><div class="lbl">⚡ ENERGY</div></div>
      <div class="pile" title="Draw pile"><div class="stack">🂠</div><span class="cnt">${c.drawPile.length}</span><div class="plbl">DRAW</div></div>
      <div class="hand">${hand || '<div class="sub" style="font-size:19px;color:var(--dim);font-weight:800">No cards in hand — end your turn.</div>'}</div>
      <div class="pile" title="Discard pile"><div class="stack">🗑️</div><span class="cnt">${c.discard.length}</span><div class="plbl">DISCARD</div></div>
      <div class="endturn">
        <button class="btn" id="btn-end" ${c.busy ? 'disabled' : ''}>End Turn ⏭️</button>
        <div class="keys-hint"><kbd>Space</kbd> end · <kbd>1</kbd>–<kbd>9</kbd> play · <kbd>Esc</kbd> cancel</div>
        <div class="keys-hint">Exhausted: ${c.exhaust.length} · Deck: ${G.deck.length} cards</div>
      </div>
    </div>
  </div>`;
}
function bindCombat() {
  document.querySelectorAll('[data-hand]').forEach(el => {
    el.onclick = () => clickCard(+el.dataset.hand);
  });
  document.querySelectorAll('[data-enemy]').forEach(el => {
    el.onclick = () => {
      const c = G.combat;
      if (c.selected >= 0) playCard(c.selected, +el.dataset.enemy);
    };
  });
  const end = $('#btn-end');
  if (end) end.onclick = endTurn;
}
function clickCard(i) {
  const c = G.combat;
  if (!c || c.busy) return;
  const inst = c.hand[i];
  if (!inst) return;
  if (cardCost(inst) > c.energy) { toast(`⚡ Not enough Energy — ${cardDef(inst).name} costs ${cardCost(inst)}`); return; }
  const def = cardDef(inst);
  const aliveIdx = c.enemies.map((e, j) => e.hp > 0 ? j : -1).filter(j => j >= 0);
  if (def.target === 'enemy' && aliveIdx.length > 1) {
    c.selected = c.selected === i ? -1 : i;
    if (c.selected >= 0) toast(`🎯 Choose a target for ${def.name} (Esc to cancel)`);
    render();
  } else {
    playCard(i, aliveIdx[0]);
  }
}
function damageEnemy(e, raw, el) {
  let amt = raw;
  if (e.vuln > 0) amt = Math.floor(amt * 1.5);
  const blocked = Math.min(e.block, amt);
  e.block -= blocked; amt -= blocked;
  e.hp -= amt;
  if (el) {
    floater(el, blocked && !amt ? `🛡️ blocked` : `-${amt}`, amt ? 'dmg' : 'block');
    el.classList.add('hit');
    const r = el.getBoundingClientRect(), s = $('#stage').getBoundingClientRect();
    burst((r.left + r.width / 2 - s.left) / s.width * 1280, (r.top + r.height * .4 - s.top) / s.height * 720, '#ffb84d', 14);
  }
  if (amt > 0) SFX.hit(); else SFX.block();
  if (e.hp <= 0) { G.kills++; }
  return amt;
}
function damagePlayer(raw) {
  const c = G.combat;
  let amt = raw;
  if (c.vuln > 0) amt = Math.floor(amt * 1.5);
  const blocked = Math.min(c.block, amt);
  c.block -= blocked; amt -= blocked;
  G.hp -= amt;
  const el = $('#keeper');
  if (el) {
    floater(el, amt > 0 ? `-${amt}` : '🛡️ blocked', amt > 0 ? 'hurt' : 'block');
    if (amt > 0) { $('#stage').classList.remove('shake'); void $('#stage').offsetWidth; $('#stage').classList.add('shake'); }
  }
  if (amt > 0) SFX.hurt(); else SFX.block();
  return amt;
}
function playCard(i, targetIdx) {
  const c = G.combat;
  const inst = c.hand[i];
  if (!inst || c.busy) return;
  const def = cardDef(inst), fx = cardFx(inst);
  c.energy -= cardCost(inst);
  c.hand.splice(i, 1);
  c.selected = -1;
  SFX.play();
  const targets = def.target === 'all' ? c.enemies.filter(e => e.hp > 0)
                : def.target === 'enemy' ? [c.enemies[targetIdx]].filter(e => e && e.hp > 0) : [];
  const elFor = e => document.querySelector(`[data-enemy="${c.enemies.indexOf(e)}"]`);
  for (const e of targets) {
    const el = elFor(e);
    let dmg = 0;
    if (fx.special === 'dmgPerBurn') dmg = e.burn * (fx.mult || 2);
    else if (fx.special === 'dmgPerBlock') dmg = (fx.dmg || 0) + c.block;
    else if (fx.dmg) dmg = fx.dmg + c.str * (fx.strScale || 1);
    if (dmg > 0 && c.weak > 0) dmg = Math.floor(dmg * .75);
    const hits = fx.hits || 1;
    for (let h = 0; h < hits && e.hp > 0; h++) if (dmg > 0) damageEnemy(e, dmg, el);
    if (fx.special === 'doubleBurn' && e.burn > 0) { e.burn *= 2; floater(el, `🔥 Burn ×2 = ${e.burn}`, 'status'); }
    if (fx.burn) { e.burn += fx.burn; floater(el, `🔥 +${fx.burn} Burn`, 'status'); }
    if (fx.poison) { e.poison += fx.poison; floater(el, `☠️ +${fx.poison} Poison`, 'status'); }
    if (fx.weak) { e.weak += fx.weak; floater(el, `⬇️ Weak`, 'status'); }
    if (fx.vuln) { e.vuln += fx.vuln; floater(el, `🎯 Vulnerable`, 'status'); }
  }
  if (fx.block) {
    const gain = fx.special === 'blockPerEnemy' ? fx.block * c.enemies.filter(e => e.hp > 0).length : fx.block;
    c.block += gain; floater($('#keeper'), `🛡️ +${gain}`, 'block'); SFX.block();
  }
  if (fx.str) { c.str += fx.str; floater($('#keeper'), `💪 +${fx.str} Strength`, 'status'); }
  if (fx.thorns) { c.thorns += fx.thorns; floater($('#keeper'), `🌹 +${fx.thorns} Thorns`, 'status'); }
  if (fx.ember) { c.ember += fx.ember; floater($('#keeper'), `♨️ Burns +${fx.ember}`, 'status'); }
  if (fx.energy) { c.energy += fx.energy; floater($('#keeper'), `⚡ +${fx.energy}`, 'status'); }
  if (fx.heal) { G.hp = Math.min(G.maxHp, G.hp + fx.heal); floater($('#keeper'), `💚 +${fx.heal}`, 'heal'); }
  if (fx.loseHp) { G.hp -= fx.loseHp; floater($('#keeper'), `-${fx.loseHp}`, 'hurt'); }
  if (fx.draw) drawCards(fx.draw);
  (fx.exhaustSelf || def.type === 'power' ? c.exhaust : c.discard).push(inst);
  c.banner = `${def.icon} ${def.name}${inst.up ? ' +' : ''} played`;
  render();
  checkCombatEnd();
}
function checkCombatEnd() {
  const c = G.combat;
  if (!c) return false;
  if (G.hp <= 0) { G.hp = 0; G.over = true; G.won = false; G.screen = 'end'; SFX.lose(); render(); return true; }
  if (c.enemies.every(e => e.hp <= 0)) {
    let gold = c.enemies.reduce((s, e) => s + e.gold, 0);
    if (hasCharm('coinpurse')) gold = Math.round(gold * 1.5);
    G.gold += gold;
    G.hp = Math.min(G.maxHp, G.hp + 5 + (hasCharm('saltpouch') ? 4 : 0)); // lantern-warmth after a fight
    G.roomsCleared = Math.max(G.roomsCleared, G.pos.row + 1);
    SFX.coin();
    if (c.kind === 'boss') {
      G.over = true; G.won = true; G.screen = 'end'; SFX.win(); render(); return true;
    }
    let charm = null;
    if (c.kind === 'elite') charm = gainCharm();
    G.reward = { gold, elite: c.kind === 'elite', charm,
                 cards: [randomCardId(c.kind === 'elite'), randomCardId(c.kind === 'elite'), randomCardId(c.kind === 'elite')] };
    G.screen = 'reward';
    render();
    return true;
  }
  return false;
}
async function endTurn() {
  const c = G.combat;
  if (!c || c.busy) return;
  c.busy = true; c.selected = -1;
  c.discard.push(...c.hand); c.hand = [];
  c.banner = '🌊 The tide turns — enemies act…';
  render();
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (const e of c.enemies) {
    if (e.hp <= 0 || G.hp <= 0) continue;
    const el = () => document.querySelector(`[data-enemy="${c.enemies.indexOf(e)}"]`);
    // damage over time ticks first — burn/poison can finish an enemy before it acts
    if (e.poison > 0) { e.hp -= e.poison; floater(el(), `☠️ -${e.poison}`, 'dmg'); if (e.hp <= 0) G.kills++; await wait(420); render(); }
    if (e.hp > 0 && e.burn > 0) {
      const tick = e.burn + c.ember; e.hp -= tick; e.burn = Math.max(0, e.burn - 1);
      floater(el(), `🔥 -${tick}`, 'dmg'); if (e.hp <= 0) G.kills++;
      await wait(420); render();
    }
    if (e.hp <= 0) continue;
    const it = intentOf(e);
    e.intentIdx++;
    if (it.k === 'atk') {
      let amt = it.amt + e.str;
      if (e.weak > 0) amt = Math.floor(amt * .75);
      for (let h = 0; h < (it.hits || 1) && G.hp > 0; h++) {
        c.banner = `${e.name} attacks for ${amt}!`;
        damagePlayer(amt);
        if (c.thorns > 0 && e.hp > 0) damageEnemy(e, c.thorns, el());
        render(); await wait(460);
      }
    } else if (it.k === 'block') { e.block += it.amt; floater(el(), `🛡️ +${it.amt}`, 'block'); c.banner = `${e.name} braces behind ${it.amt} Block.`; }
    else if (it.k === 'buff') { e.str += it.str; floater(el(), `💪 +${it.str}`, 'status'); c.banner = `${e.name} grows stronger (+${it.str} Strength).`; }
    else if (it.k === 'heal') { e.hp = Math.min(e.maxHp, e.hp + it.amt); floater(el(), `💚 +${it.amt}`, 'heal'); c.banner = `${e.name} mends itself.`; }
    else if (it.k === 'debuff') {
      if (it.weak) c.weak += it.weak;
      if (it.vuln) c.vuln += it.vuln;
      floater($('#keeper'), it.weak ? '⬇️ Weakened' : '🎯 Vulnerable', 'status');
      c.banner = `${e.name} ${it.weak ? 'dims your lantern — you are Weak.' : 'marks you Vulnerable.'}`;
    }
    if (e.weak > 0) e.weak--;
    if (e.vuln > 0) e.vuln--;
    render();
    if (checkCombatEnd()) return;
    await wait(380);
  }
  if (c.weak > 0) c.weak--;
  if (c.vuln > 0) c.vuln--;
  c.turn++; G.turns++;
  c.busy = false;
  SFX.turn();
  startPlayerTurn();
  checkCombatEnd();
}

/* ---------------- reward ---------------- */
function rewardHtml() {
  const r = G.reward;
  return `<div class="center-wrap">
    <h2>${r.elite ? '💀 Elite defeated!' : '🏆 Victory!'}</h2>
    <p class="sub">You claim <b style="color:var(--gold)">🪙 ${r.gold} gold</b> and heal ${5 + (hasCharm('saltpouch') ? 4 : 0)} HP in the lantern-light${hasCharm('saltpouch') ? ' (Salt Pouch)' : ''}.
      ${r.charm ? `The elite drops a charm: <b>${r.charm.icon} ${esc(r.charm.name)}</b> — ${esc(r.charm.desc)}` : ''}
      <br>Choose <b>one card</b> to add to your deck (${G.deck.length} cards), or skip to keep it lean.</p>
    <div class="pick-row">${r.cards.map((id, i) =>
      cardHtml({ id, up: false }, { attrs: `data-reward="${i}"` })).join('')}</div>
    <button class="btn ghost" id="btn-skip">Skip — keep the deck lean</button>
  </div>`;
}
function bindReward() {
  document.querySelectorAll('[data-reward]').forEach(el => {
    el.onclick = () => {
      const id = G.reward.cards[+el.dataset.reward];
      G.deck.push({ id, up: false });
      toast(`🃏 ${CARD_BY_ID[id].name} added to your deck (${G.deck.length} cards)`);
      SFX.coin(); completeRoom();
    };
  });
  $('#btn-skip').onclick = () => completeRoom();
}

/* ---------------- shop (the gold sink) ---------------- */
function genShop() {
  const price = id => ({ common: 45, uncommon: 75, rare: 120 }[CARD_BY_ID[id].rarity] || 60);
  const cards = [randomCardId(false), randomCardId(false), randomCardId(true), randomCardId(false)]
    .map(id => ({ id, price: price(id), sold: false }));
  const charmLeft = CHARMS.filter(c => !G.charms.includes(c.id));
  return { cards, charm: charmLeft.length ? pick(charmLeft) : null, charmPrice: 130,
           removePrice: 60, healPrice: 35, upgradePrice: 70, used: {} };
}
function shopHtml() {
  const s = G.shop;
  const items = s.cards.map((it, i) => `<div class="shop-item ${it.sold ? 'sold' : ''}">
      ${cardHtml({ id: it.id, up: false }, { small: true, attrs: `data-shop="${i}"` })}
      <span class="price">🪙 ${it.sold ? 'SOLD' : it.price}</span></div>`).join('');
  const svc = (key, icon, title, desc, price) => `
    <div class="service panel ${s.used[key] || G.gold < price ? 'disabled' : ''}" data-service="${key}">
      <div class="ic">${icon}</div><h4>${title}</h4><p>${desc}</p>
      <div class="price" style="margin-top:8px">🪙 ${s.used[key] ? 'DONE' : price}</div></div>`;
  return `<div class="center-wrap" style="justify-content:flex-start;overflow-y:auto;gap:12px;padding-top:60px">
    <h2>🛒 The Drowned Market</h2>
    <p class="sub">A crab in a waistcoat clicks its claws. “Lantern-light, keeper? Everything must go — the tide insists.”
      You have <b style="color:var(--gold)">🪙 ${G.gold}</b>.</p>
    <div class="shop-grid">${items}
      ${s.charm ? `<div class="shop-item ${s.used.charm ? 'sold' : ''}">
        <div class="service panel" data-service="charm" style="width:138px;height:198px">
          <div class="ic">${s.charm.icon}</div><h4>${esc(s.charm.name)}</h4><p>${esc(s.charm.desc)}</p></div>
        <span class="price">🪙 ${s.used.charm ? 'SOLD' : s.charmPrice}</span></div>` : ''}
    </div>
    <div class="service-row">
      ${svc('remove', '✂️', 'Remove a card', 'Thin your deck so your best cards come up more often.', s.removePrice)}
      ${svc('upgrade', '⬆️', 'Upgrade a card', 'Make one card permanently stronger (+ version).', s.upgradePrice)}
      ${svc('heal', '💚', 'Hot kelp soup', 'Heal 18 HP, right now.', s.healPrice)}
    </div>
    <button class="btn" id="btn-leave">Leave the market →</button>
  </div>`;
}
function bindShop() {
  const s = G.shop;
  document.querySelectorAll('[data-shop]').forEach(el => {
    el.onclick = () => {
      const it = s.cards[+el.dataset.shop];
      if (it.sold) return;
      if (G.gold < it.price) { toast('🪙 Not enough gold'); return; }
      G.gold -= it.price; it.sold = true;
      G.deck.push({ id: it.id, up: false });
      toast(`🃏 Bought ${CARD_BY_ID[it.id].name}`); SFX.coin(); render();
    };
  });
  document.querySelectorAll('[data-service]').forEach(el => {
    el.onclick = () => {
      const key = el.dataset.service;
      if (s.used[key]) return;
      if (key === 'charm') {
        if (G.gold < s.charmPrice) return toast('🪙 Not enough gold');
        G.gold -= s.charmPrice; s.used.charm = true;
        G.charms.push(s.charm.id);
        if (s.charm.id === 'brassheart') { G.maxHp += 14; G.hp += 14; }
        toast(`${s.charm.icon} ${s.charm.name} acquired`); SFX.coin(); render();
      } else if (key === 'heal') {
        if (G.gold < s.healPrice) return toast('🪙 Not enough gold');
        G.gold -= s.healPrice; s.used.heal = true;
        G.hp = Math.min(G.maxHp, G.hp + 18); toast('💚 Healed 18 HP'); SFX.coin(); render();
      } else if (key === 'remove') {
        if (G.gold < s.removePrice) return toast('🪙 Not enough gold');
        pickFromDeck('✂️ Remove which card?', inst => {
          G.gold -= s.removePrice; s.used.remove = true;
          G.deck.splice(G.deck.indexOf(inst), 1);
          toast(`✂️ ${cardDef(inst).name} removed — deck now ${G.deck.length} cards`); render();
        });
      } else if (key === 'upgrade') {
        if (G.gold < s.upgradePrice) return toast('🪙 Not enough gold');
        pickFromDeck('⬆️ Upgrade which card?', inst => {
          G.gold -= s.upgradePrice; s.used.upgrade = true; inst.up = true;
          toast(`⬆️ ${cardDef(inst).name} +`); SFX.coin(); render();
        }, inst => !inst.up);
      }
    };
  });
  $('#btn-leave').onclick = () => completeRoom();
}

/* ---------------- rest + event ---------------- */
function restHtml() {
  const heal = Math.round(G.maxHp * .3);
  return `<div class="center-wrap">
    <div class="event-icon">🔥</div>
    <h2>A Dry Landing</h2>
    <p class="sub">For once, the floor is above the water. Your lantern steadies.
      You have <b>${G.hp}/${G.maxHp} HP</b> and room ${G.pos.row + 1} of ${TOTAL_ROWS} behind you.</p>
    <div class="choice-row">
      <div class="choice panel" id="rest-heal"><h4>🛌 Rest</h4>
        <p>Heal <b>${heal} HP</b> (30% of max). Safe, simple, alive.</p></div>
      <div class="choice panel" id="rest-upgrade"><h4>🔨 Tend the wick</h4>
        <p>Upgrade one card in your deck to its stronger <b>+</b> version, forever.</p></div>
    </div>
  </div>`;
}
function bindRest() {
  $('#rest-heal').onclick = () => {
    const heal = Math.round(G.maxHp * .3);
    G.hp = Math.min(G.maxHp, G.hp + heal);
    toast(`💚 Rested — healed ${heal} HP`); completeRoom();
  };
  $('#rest-upgrade').onclick = () => {
    if (!G.deck.some(c => !c.up)) { toast('Every card is already upgraded'); return; }
    pickFromDeck('🔨 Upgrade which card?', inst => {
      inst.up = true; toast(`⬆️ ${cardDef(inst).name} +`); SFX.coin(); completeRoom();
    }, inst => !inst.up);
  };
}
function eventHtml() {
  const ev = G.event;
  return `<div class="center-wrap">
    <div class="event-icon">${ev.icon}</div>
    <h2>${esc(ev.title)}</h2>
    <p class="sub">${esc(ev.text)}</p>
    <div class="choice-row">${ev.choices.map((ch, i) => `
      <div class="choice panel ${ch.need && G.gold < ch.need ? 'disabled' : ''}" data-choice="${i}">
        <h4>${esc(ch.label)}</h4><p>${esc(ch.sub)}${ch.need && G.gold < ch.need ? `<br>(needs 🪙 ${ch.need})` : ''}</p>
      </div>`).join('')}</div>
  </div>`;
}
function bindEvent() {
  document.querySelectorAll('[data-choice]').forEach(el => {
    el.onclick = () => {
      const ch = G.event.choices[+el.dataset.choice], fx = ch.fx || {};
      if (ch.need && G.gold < ch.need) return;
      if (fx.gold) G.gold = Math.max(0, G.gold + fx.gold);
      if (fx.heal) G.hp = Math.min(G.maxHp, G.hp + fx.heal);
      if (fx.loseHp) G.hp -= fx.loseHp;
      if (fx.card) { const id = randomCardId(false); G.deck.push({ id, up: false }); toast(`🃏 Gained ${CARD_BY_ID[id].name}`); }
      if (fx.charm) { const c = gainCharm(); if (c) toast(`${c.icon} Gained charm: ${c.name}`); }
      if (fx.upgradeRandom) {
        const cand = G.deck.filter(c => !c.up);
        if (cand.length) { const c = pick(cand); c.up = true; toast(`⬆️ ${cardDef(c).name} upgraded`); }
      }
      if (G.hp <= 0) { G.hp = 0; G.over = true; G.screen = 'end'; SFX.lose(); render(); return; }
      if (fx.removeCard) {
        pickFromDeck('📒 Strike which card from the ledger?', inst => {
          G.deck.splice(G.deck.indexOf(inst), 1);
          toast(`✂️ ${cardDef(inst).name} removed`); completeRoom();
        });
        return;
      }
      SFX.coin(); completeRoom();
    };
  });
}

/* ---------------- end screen ---------------- */
function endHtml() {
  const stats = [
    ['⭐ Score', score()], ['🗼 Rooms', `${G.roomsCleared}/${TOTAL_ROWS}`],
    ['💀 Kills', G.kills], ['🃏 Deck', G.deck.length + ' cards'],
    ['🪙 Gold', G.gold], ['🏮 Charms', G.charms.length],
  ].map(([k, v]) => `<div class="stat-box panel"><div class="v">${v}</div><div class="k">${k}</div></div>`).join('');
  return `<div class="center-wrap">
    <div class="event-icon">${G.won ? '🌅' : '🌊'}</div>
    <h2>${G.won ? 'The Light Holds!' : 'The Tide Takes You'}</h2>
    <p class="sub">${G.won
      ? 'The Hollow Keeper guttered out like a candle in a doorway. Dawn comes up over the harbour, and every lantern you carry answers it. The tower is yours, keeper.'
      : `Your lantern sank in room ${Math.min(TOTAL_ROWS, G.roomsCleared + 1)} of ${TOTAL_ROWS}. The tower reshuffles its flooded rooms — another keeper, another deck, another climb.`}</p>
    <div class="stats-grid">${stats}</div>
    <p class="sub">Your final deck: ${G.deck.map(c => esc(cardDef(c).name) + (c.up ? ' +' : '')).join(' · ')}</p>
    <button class="btn" id="btn-again">↻ &nbsp;Climb again</button>
  </div>`;
}
function bindEnd() {
  $('#btn-again').onclick = () => { newRun(); G.screen = 'map'; render(); };
}

/* ---------------- overlays: deck / map / help / pick ---------------- */
function showOverlay(html) {
  const o = $('#overlay');
  o.innerHTML = `<div class="overlay-box panel">${html}
    <div style="margin-top:16px"><button class="btn ghost" id="ov-close">Close (Esc)</button></div></div>`;
  o.hidden = false;
  $('#ov-close').onclick = hideOverlay;
  o.onclick = e => { if (e.target === o) hideOverlay(); };
}
function hideOverlay() { $('#overlay').hidden = true; $('#overlay').innerHTML = ''; }
function deckOverlay() {
  const sorted = [...G.deck].sort((a, b) => cardDef(a).name.localeCompare(cardDef(b).name));
  showOverlay(`<h2>🂠 Your deck — ${G.deck.length} cards</h2>
    <p>Archetypes: 🔥 Ember burns · ☠️ Brine poisons · 🐚 Shell blocks &amp; thorns ·
       🌊 Tide draws &amp; energises · 💪 Might scales. Mix two, not five.</p>
    <div class="deck-grid">${sorted.map(c => cardHtml(c, { static: true, small: true })).join('')}</div>`);
}
function mapOverlay() {
  showOverlay(`<h2>🗺️ Tower map</h2><div style="position:relative;height:56vh">${mapHtml(true)}</div>`);
}
function helpOverlay() {
  showOverlay(`<h2>🏮 How to play</h2><div class="left">
    <p><b>Goal:</b> climb ${TOTAL_ROWS} rooms and defeat the Hollow Keeper. If your HP hits 0, the run ends.</p>
    <p><b>Combat:</b> each turn you refill ⚡ Energy and draw 5 cards. Click a card to play it;
       attacks with several enemies ask you to click a target. The badge over each enemy is its
       <b>intent</b> — exactly what it will do when you end your turn. Block absorbs damage and
       resets each turn.</p>
    <p><b>Statuses:</b> 🔥 Burn ticks down each enemy turn · ☠️ Poison never fades ·
       🎯 Vulnerable takes +50% damage · ⬇️ Weak deals −25% · 💪 Strength adds to every hit ·
       🌹 Thorns hurts attackers.</p>
    <p><b>Between fights:</b> pick 1 of 3 reward cards (or skip — lean decks are strong decks),
       spend gold in shops on cards, charms, healing, upgrades and card removal,
       rest to heal or upgrade, and gamble on mystery rooms. Elites drop charms.</p>
    <p><b>Keys:</b> <kbd>1</kbd>–<kbd>9</kbd> play card · <kbd>Space</kbd>/<kbd>E</kbd> end turn ·
       <kbd>D</kbd> deck · <kbd>M</kbd> map · <kbd>H</kbd> help · <kbd>Esc</kbd> cancel/close.</p>
  </div>`);
}
function pickFromDeck(title, onPick, filter = () => true) {
  const cand = G.deck.filter(filter);
  showOverlay(`<h2>${esc(title)}</h2>
    <div class="deck-grid">${cand.map((c, i) =>
      cardHtml(c, { small: true, attrs: `data-pick="${i}"` })).join('')}</div>`);
  document.querySelectorAll('[data-pick]').forEach(el => {
    el.onclick = () => { hideOverlay(); onPick(cand[+el.dataset.pick]); };
  });
}

/* ---------------- input + boot ---------------- */
$('#btn-deck').onclick = deckOverlay;
$('#btn-map').onclick = mapOverlay;
$('#btn-help').onclick = helpOverlay;
$('#btn-sound').onclick = e => { soundOn = !soundOn; e.target.textContent = soundOn ? '🔊' : '🔇'; };
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (!$('#overlay').hidden) hideOverlay();
    else if (G.combat && G.combat.selected >= 0) { G.combat.selected = -1; render(); }
    return;
  }
  if (!$('#overlay').hidden) return;
  const k = e.key.toLowerCase();
  if (k === 'd') return deckOverlay();
  if (k === 'm' && G.screen !== 'title') return mapOverlay();
  if (k === 'h') return helpOverlay();
  if (G.screen === 'title' && (k === 'enter' || k === ' ')) { G.screen = 'map'; render(); return; }
  if (G.screen === 'combat' && G.combat && !G.combat.busy) {
    if (k === ' ' || k === 'e') { e.preventDefault(); endTurn(); }
    else if (/^[1-9]$/.test(k)) clickCard(+k - 1);
  }
});

/* Screenshot / demo states: ?shot=combat|boss|map|shop&seed=7
   Real game states reached through the same code paths a player uses,
   pre-advanced so a single frame shows the systems at work. */
function shotState(kind) {
  newRun();
  if (kind === 'map') {
    G.roomsCleared = 3; G.gold = 168; G.hp = 54;
    G.deck.push({ id: 'cinderfan', up: false }, { id: 'barnacle', up: true }, { id: 'undertow', up: false });
    G.charms = ['brightwick', 'saltpouch'];
    G.pos = { row: 2, idx: 0 };
    G.map[2][0].next = [0, G.map[3].length - 1];
    G.visited = new Set(['0:1', '1:0', '2:0']);
    G.screen = 'map'; render(); return;
  }
  if (kind === 'shop') {
    G.roomsCleared = 3; G.gold = 214; G.hp = 47;
    G.pos = { row: 3, idx: 0 }; G.visited = new Set(['0:1', '1:0', '2:0', '3:0']);
    G.deck.push({ id: 'needle', up: false }, { id: 'riposte', up: false });
    G.shop = genShop(); G.screen = 'shop'; render(); return;
  }
  // combat / boss: a mid-run deck so the hand shows real choices
  G.deck = ['jab', 'guard', 'kindle', 'cinderfan', 'barnacle', 'undertow', 'haulrope', 'needle', 'riptide', 'guard', 'wind', 'oilflask']
    .map(id => ({ id, up: id === 'barnacle' }));
  G.charms = ['emberlens'];
  if (kind === 'boss') {
    G.roomsCleared = 8; G.gold = 96; G.hp = 58;
    G.pos = { row: 8, idx: 0 };
    startCombat('boss');
    const c = G.combat;
    c.enemies[0].hp = 86; c.enemies[0].burn = 6; c.enemies[0].poison = 4; c.enemies[0].vuln = 2;
    c.enemies[1].burn = 3;
    c.block = 11; c.str = 3; c.thorns = 3; c.turn = 4;
    c.hand = ['wildfire', 'backdraft', 'reefwall', 'moonpool', 'keelbreaker']
      .map(id => ({ id, up: id === 'wildfire', uid: uidSeq++ }));
    c.banner = '👁️ The Hollow Keeper is burning — finish it, keeper!';
    render();
    setTimeout(() => {
      const el = document.querySelector('[data-enemy="0"]');
      if (el) { floater(el, '-18', 'dmg'); floater($('#keeper'), '🛡️ +11', 'block'); }
    }, 60);
    return;
  }
  G.roomsCleared = 2; G.gold = 141; G.hp = 63;
  G.pos = { row: 2, idx: 1 };
  startCombat('combat');
  const c = G.combat;
  c.enemies = [makeEnemy('crab', 1.1), makeEnemy('eel', 1.1)];
  c.enemies[0].burn = 4; c.enemies[0].block = 9;
  c.enemies[1].poison = 3;
  c.block = 5; c.turn = 3;
  c.hand = ['cinderfan', 'barnacle', 'undertow', 'kindle', 'heavybell']
    .map(id => ({ id, up: id === 'barnacle', uid: uidSeq++ }));
  c.banner = '⚔️ Turn 3 — the Brass Crab is burning. Read the intents!';
  render();
}

newRun();
const shot = params.get('shot');
if (shot && ['combat', 'boss', 'map', 'shop'].includes(shot)) shotState(shot);
else render();
