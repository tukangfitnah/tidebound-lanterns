// Tidebound Lanterns — all game data: cards, enemies, charms, events.
// Original names, art direction and numbers written for this game.
// Loaded as a classic script (no modules) so the game also runs from file://.
'use strict';

/* Card fields:
   cost, type (attack|skill|power), rarity, arch (archetype), icon,
   target: 'enemy' | 'all' | 'self', fx: effect map, desc: rules text,
   up: { cost?, fx?, desc } — the upgraded (+) version of the card.
   Effect keys understood by the engine in game.js:
   dmg, hits, block, draw, energy, burn, poison, weak, vuln, str, thorns,
   heal, loseHp, ember (burns tick harder), exhaustSelf, and the specials
   dmgPerBlock, dmgPerBurn, doubleBurn, blockPerEnemy. */
const CARDS = [
  // ---- starter cards ----
  { id:'jab', name:'Lantern Jab', cost:1, type:'attack', rarity:'starter', arch:'Might', icon:'🏮', target:'enemy',
    fx:{dmg:7}, desc:'Deal 7 damage.',
    up:{fx:{dmg:10}, desc:'Deal 10 damage.'} },
  { id:'guard', name:'Tide Guard', cost:1, type:'skill', rarity:'starter', arch:'Shell', icon:'🌊', target:'self',
    fx:{block:6}, desc:'Gain 6 Block.',
    up:{fx:{block:9}, desc:'Gain 9 Block.'} },
  { id:'kindle', name:'Kindle', cost:1, type:'skill', rarity:'starter', arch:'Ember', icon:'🕯️', target:'enemy',
    fx:{burn:3}, desc:'Apply 3 Burn — damage each turn, then it fades.',
    up:{fx:{burn:5}, desc:'Apply 5 Burn.'} },
  { id:'wind', name:'Second Wind', cost:1, type:'skill', rarity:'starter', arch:'Tide', icon:'🍃', target:'self',
    fx:{draw:2}, desc:'Draw 2 cards.',
    up:{cost:0, desc:'Draw 2 cards.'} },

  // ---- Ember: burn stacking and payoff ----
  { id:'cinderfan', name:'Cinder Fan', cost:1, type:'attack', rarity:'common', arch:'Ember', icon:'🔥', target:'all',
    fx:{dmg:4, burn:2}, desc:'Deal 4 damage to ALL enemies. Apply 2 Burn to each.',
    up:{fx:{dmg:6, burn:3}, desc:'Deal 6 damage to ALL enemies. Apply 3 Burn to each.'} },
  { id:'oilflask', name:'Oil Flask', cost:0, type:'skill', rarity:'common', arch:'Ember', icon:'🫙', target:'enemy',
    fx:{burn:4, exhaustSelf:1}, desc:'Apply 4 Burn. Exhaust.',
    up:{fx:{burn:7, exhaustSelf:1}, desc:'Apply 7 Burn. Exhaust.'} },
  { id:'backdraft', name:'Backdraft', cost:1, type:'attack', rarity:'uncommon', arch:'Ember', icon:'💨', target:'enemy',
    fx:{special:'dmgPerBurn', mult:2}, desc:'Deal damage equal to twice the target\u2019s Burn.',
    up:{fx:{special:'dmgPerBurn', mult:3}, desc:'Deal damage equal to 3× the target\u2019s Burn.'} },
  { id:'stoking', name:'Stoking the Wick', cost:1, type:'power', rarity:'uncommon', arch:'Ember', icon:'♨️', target:'self',
    fx:{ember:2}, desc:'Your Burns tick for +2 damage for the rest of this fight.',
    up:{fx:{ember:3}, desc:'Your Burns tick for +3 damage for the rest of this fight.'} },
  { id:'wildfire', name:'Harbour Wildfire', cost:2, type:'attack', rarity:'rare', arch:'Ember', icon:'🌋', target:'all',
    fx:{dmg:9, burn:4}, desc:'Deal 9 damage to ALL enemies. Apply 4 Burn to each.',
    up:{fx:{dmg:13, burn:6}, desc:'Deal 13 damage to ALL enemies. Apply 6 Burn to each.'} },
  { id:'doubleburn', name:'Fan the Flames', cost:1, type:'skill', rarity:'rare', arch:'Ember', icon:'🪭', target:'enemy',
    fx:{special:'doubleBurn', exhaustSelf:1}, desc:'Double the target\u2019s Burn. Exhaust.',
    up:{cost:0, desc:'Double the target\u2019s Burn. Exhaust.'} },

  // ---- Brine: poison that never fades ----
  { id:'needle', name:'Brine Needle', cost:1, type:'attack', rarity:'common', arch:'Brine', icon:'🧂', target:'enemy',
    fx:{dmg:3, poison:3}, desc:'Deal 3 damage. Apply 3 Poison. Poison never fades.',
    up:{fx:{dmg:5, poison:5}, desc:'Deal 5 damage. Apply 5 Poison.'} },
  { id:'saltwound', name:'Salt in the Wound', cost:1, type:'skill', rarity:'common', arch:'Brine', icon:'🧴', target:'enemy',
    fx:{poison:2, vuln:2}, desc:'Apply 2 Poison and 2 Vulnerable (takes +50% damage).',
    up:{fx:{poison:4, vuln:3}, desc:'Apply 4 Poison and 3 Vulnerable.'} },
  { id:'acidrain', name:'Acid Squall', cost:2, type:'skill', rarity:'uncommon', arch:'Brine', icon:'🌧️', target:'all',
    fx:{poison:4}, desc:'Apply 4 Poison to ALL enemies.',
    up:{fx:{poison:6}, desc:'Apply 6 Poison to ALL enemies.'} },
  { id:'venomtide', name:'Venom Tide', cost:2, type:'attack', rarity:'rare', arch:'Brine', icon:'☠️', target:'enemy',
    fx:{dmg:8, poison:6}, desc:'Deal 8 damage. Apply 6 Poison.',
    up:{fx:{dmg:11, poison:9}, desc:'Deal 11 damage. Apply 9 Poison.'} },

  // ---- Shell: block, thorns, block-as-weapon ----
  { id:'barnacle', name:'Barnacle Armour', cost:1, type:'skill', rarity:'common', arch:'Shell', icon:'🐚', target:'self',
    fx:{block:6, thorns:2}, desc:'Gain 6 Block and 2 Thorns (attackers take damage).',
    up:{fx:{block:9, thorns:3}, desc:'Gain 9 Block and 3 Thorns.'} },
  { id:'reefwall', name:'Reef Wall', cost:2, type:'skill', rarity:'common', arch:'Shell', icon:'🪸', target:'self',
    fx:{block:14}, desc:'Gain 14 Block.',
    up:{fx:{block:20}, desc:'Gain 20 Block.'} },
  { id:'riposte', name:'Riposte', cost:1, type:'attack', rarity:'common', arch:'Shell', icon:'🤺', target:'enemy',
    fx:{dmg:5, block:5}, desc:'Deal 5 damage. Gain 5 Block.',
    up:{fx:{dmg:8, block:8}, desc:'Deal 8 damage. Gain 8 Block.'} },
  { id:'spikedshell', name:'Spiked Shell', cost:1, type:'power', rarity:'uncommon', arch:'Shell', icon:'🦔', target:'self',
    fx:{thorns:4}, desc:'Gain 4 Thorns for the rest of this fight.',
    up:{fx:{thorns:6}, desc:'Gain 6 Thorns for the rest of this fight.'} },
  { id:'anchordrop', name:'Anchor Drop', cost:2, type:'attack', rarity:'uncommon', arch:'Shell', icon:'⚓', target:'enemy',
    fx:{special:'dmgPerBlock', dmg:4}, desc:'Deal 4 damage plus damage equal to your Block.',
    up:{fx:{special:'dmgPerBlock', dmg:8}, desc:'Deal 8 damage plus damage equal to your Block.'} },
  { id:'breakwater', name:'Breakwater', cost:1, type:'skill', rarity:'uncommon', arch:'Shell', icon:'🧱', target:'self',
    fx:{special:'blockPerEnemy', block:4}, desc:'Gain 4 Block for each enemy in the fight.',
    up:{fx:{special:'blockPerEnemy', block:7}, desc:'Gain 7 Block for each enemy in the fight.'} },

  // ---- Tide: draw and energy ----
  { id:'undertow', name:'Undertow', cost:1, type:'attack', rarity:'common', arch:'Tide', icon:'🌀', target:'enemy',
    fx:{dmg:5, draw:1}, desc:'Deal 5 damage. Draw 1 card.',
    up:{fx:{dmg:8, draw:1}, desc:'Deal 8 damage. Draw 1 card.'} },
  { id:'moonpool', name:'Moonpool', cost:0, type:'skill', rarity:'uncommon', arch:'Tide', icon:'🌙', target:'self',
    fx:{energy:1, draw:1, exhaustSelf:1}, desc:'Gain 1 Energy. Draw 1 card. Exhaust.',
    up:{fx:{energy:2, draw:1, exhaustSelf:1}, desc:'Gain 2 Energy. Draw 1 card. Exhaust.'} },
  { id:'riptide', name:'Riptide', cost:1, type:'attack', rarity:'common', arch:'Tide', icon:'🌪️', target:'enemy',
    fx:{dmg:3, hits:3}, desc:'Deal 3 damage 3 times.',
    up:{fx:{dmg:4, hits:3}, desc:'Deal 4 damage 3 times.'} },
  { id:'deepbreath', name:'Deep Breath', cost:0, type:'skill', rarity:'common', arch:'Tide', icon:'🫧', target:'self',
    fx:{energy:1, exhaustSelf:1}, desc:'Gain 1 Energy. Exhaust.',
    up:{fx:{energy:1, draw:1, exhaustSelf:1}, desc:'Gain 1 Energy. Draw 1 card. Exhaust.'} },
  { id:'maelstrom', name:'Maelstrom', cost:2, type:'attack', rarity:'rare', arch:'Tide', icon:'🕳️', target:'all',
    fx:{dmg:7, draw:2}, desc:'Deal 7 damage to ALL enemies. Draw 2 cards.',
    up:{fx:{dmg:10, draw:3}, desc:'Deal 10 damage to ALL enemies. Draw 3 cards.'} },
  { id:'chartcourse', name:'Chart the Course', cost:1, type:'skill', rarity:'uncommon', arch:'Tide', icon:'🧭', target:'self',
    fx:{draw:3, exhaustSelf:1}, desc:'Draw 3 cards. Exhaust.',
    up:{fx:{draw:4, exhaustSelf:1}, desc:'Draw 4 cards. Exhaust.'} },

  // ---- Might: strength scaling ----
  { id:'haulrope', name:'Haul the Rope', cost:1, type:'skill', rarity:'common', arch:'Might', icon:'🪢', target:'self',
    fx:{str:2}, desc:'Gain 2 Strength. Attacks deal +2 damage.',
    up:{fx:{str:3}, desc:'Gain 3 Strength.'} },
  { id:'heavybell', name:'Heavy Bell', cost:2, type:'attack', rarity:'common', arch:'Might', icon:'🔔', target:'enemy',
    fx:{dmg:14}, desc:'Deal 14 damage.',
    up:{fx:{dmg:20}, desc:'Deal 20 damage.'} },
  { id:'fullsail', name:'Full Sail', cost:1, type:'power', rarity:'uncommon', arch:'Might', icon:'⛵', target:'self',
    fx:{str:2, block:6}, desc:'Gain 2 Strength and 6 Block.',
    up:{fx:{str:3, block:9}, desc:'Gain 3 Strength and 9 Block.'} },
  { id:'keelbreaker', name:'Keelbreaker', cost:2, type:'attack', rarity:'rare', arch:'Might', icon:'🪓', target:'enemy',
    fx:{dmg:6, hits:2, strScale:2}, desc:'Deal 6 damage twice. Strength counts double.',
    up:{fx:{dmg:8, hits:2, strScale:2}, desc:'Deal 8 damage twice. Strength counts double.'} },
  { id:'oarswing', name:'Oar Swing', cost:1, type:'attack', rarity:'common', arch:'Might', icon:'🚣', target:'all',
    fx:{dmg:5}, desc:'Deal 5 damage to ALL enemies.',
    up:{fx:{dmg:8}, desc:'Deal 8 damage to ALL enemies.'} },

  // ---- utility ----
  { id:'dimlamp', name:'Dim Their Lamp', cost:1, type:'skill', rarity:'common', arch:'Tide', icon:'🔦', target:'enemy',
    fx:{weak:2, vuln:1}, desc:'Apply 2 Weak (deals −25% damage) and 1 Vulnerable.',
    up:{fx:{weak:3, vuln:2}, desc:'Apply 3 Weak and 2 Vulnerable.'} },
  { id:'patchsails', name:'Patch the Sails', cost:1, type:'skill', rarity:'uncommon', arch:'Shell', icon:'🩹', target:'self',
    fx:{heal:6, exhaustSelf:1}, desc:'Heal 6 HP. Exhaust.',
    up:{fx:{heal:10, exhaustSelf:1}, desc:'Heal 10 HP. Exhaust.'} },
  { id:'lanternoil', name:'Lantern Oil', cost:0, type:'skill', rarity:'uncommon', arch:'Ember', icon:'🪔', target:'self',
    fx:{heal:3, energy:1, exhaustSelf:1}, desc:'Heal 3 HP. Gain 1 Energy. Exhaust.',
    up:{fx:{heal:5, energy:1, exhaustSelf:1}, desc:'Heal 5 HP. Gain 1 Energy. Exhaust.'} },
  { id:'reckless', name:'Reckless Plunge', cost:0, type:'attack', rarity:'uncommon', arch:'Might', icon:'🤿', target:'enemy',
    fx:{dmg:9, loseHp:2}, desc:'Deal 9 damage. Lose 2 HP.',
    up:{fx:{dmg:13, loseHp:2}, desc:'Deal 13 damage. Lose 2 HP.'} },
];
const CARD_BY_ID = Object.fromEntries(CARDS.map(c => [c.id, c]));
const STARTER_DECK = ['jab','jab','jab','jab','guard','guard','guard','guard','kindle','wind'];

/* Enemy intents cycle through `pattern`. Kinds:
   atk {amt, hits} · block {amt} · buff {str} · debuff {weak|vuln on player}
   heal {amt} · summon is intentionally absent (keeps fights readable). */
const ENEMIES = {
  kelp:    { name:'Kelp Lurker',    hp:[22,28], hue:130, shape:'kelp',   gold:[10,16],
             pattern:[{k:'atk',amt:6},{k:'atk',amt:8},{k:'debuff',weak:1}] },
  crab:    { name:'Brass Crab',     hp:[30,36], hue:28,  shape:'crab',   gold:[12,18],
             pattern:[{k:'block',amt:9},{k:'atk',amt:8},{k:'atk',amt:10}] },
  gull:    { name:'Gloom Gull',     hp:[19,24], hue:210, shape:'gull',   gold:[10,15],
             pattern:[{k:'atk',amt:3,hits:3},{k:'atk',amt:7},{k:'buff',str:2}] },
  bell:    { name:'Drowned Bell',   hp:[34,42], hue:45,  shape:'bell',   gold:[14,20],
             pattern:[{k:'debuff',vuln:2},{k:'atk',amt:10},{k:'buff',str:3}] },
  eel:     { name:'Lantern Eel',    hp:[24,30], hue:180, shape:'eel',    gold:[12,18],
             pattern:[{k:'atk',amt:5,hits:2},{k:'debuff',weak:2},{k:'atk',amt:9}] },
  brute:   { name:'Coral Brute',    hp:[46,56], hue:340, shape:'brute',  gold:[16,24],
             pattern:[{k:'atk',amt:12},{k:'block',amt:12},{k:'atk',amt:15}] },
  siren:   { name:'Mist Siren',     hp:[28,35], hue:270, shape:'siren',  gold:[14,22],
             pattern:[{k:'debuff',weak:2},{k:'heal',amt:8},{k:'atk',amt:9}] },
  keeper:  { name:'The Hollow Keeper', hp:[120,120], hue:265, shape:'keeper', gold:[80,80], boss:true,
             pattern:[{k:'atk',amt:11},{k:'debuff',vuln:2},{k:'atk',amt:5,hits:3},
                      {k:'buff',str:3},{k:'atk',amt:16},{k:'block',amt:16}] },
};
const ELITE_POOL = ['brute','bell','siren'];
const NORMAL_POOL = ['kelp','crab','gull','eel','kelp','crab','gull','siren'];

/* Charms: passive run-long bonuses, shown in the HUD. */
const CHARMS = [
  { id:'brightwick', icon:'🕯️', name:'Bright Wick',    desc:'+1 Energy every turn.' },
  { id:'saltpouch',  icon:'🧂', name:'Salt Pouch',     desc:'Heal 4 HP after every fight.' },
  { id:'ironhook',   icon:'🪝', name:'Iron Hook',      desc:'Start each fight with 2 Strength.' },
  { id:'tidechart',  icon:'🗺️', name:'Tide Chart',     desc:'Draw +1 card each turn.' },
  { id:'brassheart', icon:'💛', name:'Brass Heart',    desc:'+14 Max HP (and heal 14).' },
  { id:'coinpurse',  icon:'👛', name:'Coin Purse',     desc:'+50% gold from fights.' },
  { id:'thornring',  icon:'🌹', name:'Thorn Ring',     desc:'Start each fight with 3 Thorns.' },
  { id:'emberlens',  icon:'🔍', name:'Ember Lens',     desc:'Your Burns tick for +2 damage.' },
];

const EVENTS = [
  { title:'A Shrine of Salt', icon:'⛩️',
    text:'A drowned shrine hums under the waterline. Offerings of coin glitter in the basin.',
    choices:[
      { label:'Leave 40 gold', sub:'Heal 18 HP', need:40, fx:{gold:-40, heal:18} },
      { label:'Take the offerings', sub:'Gain 70 gold, lose 6 HP', fx:{gold:70, loseHp:6} },
      { label:'Walk away', sub:'Nothing happens', fx:{} },
    ] },
  { title:'The Ferryman\u2019s Ledger', icon:'📒',
    text:'A hooded ferryman offers to strike one page from your ledger — for a price.',
    choices:[
      { label:'Pay 50 gold', sub:'Remove a card from your deck', need:50, fx:{gold:-50, removeCard:1} },
      { label:'Ask for luck instead', sub:'Gain a random charm, lose 8 HP', fx:{charm:1, loseHp:8} },
      { label:'Decline politely', sub:'Nothing happens', fx:{} },
    ] },
  { title:'A Stranded Cache', icon:'🧰',
    text:'A supply cache is wedged between the rocks, half under the tide.',
    choices:[
      { label:'Pry it open', sub:'Gain a random card and 30 gold', fx:{card:1, gold:30} },
      { label:'Rest beside it', sub:'Heal 12 HP', fx:{heal:12} },
      { label:'Leave it be', sub:'Nothing happens', fx:{} },
    ] },
  { title:'Whispering Buoy', icon:'🔔',
    text:'The buoy tolls a note that sounds almost like your name. Your lantern flares.',
    choices:[
      { label:'Listen closely', sub:'Upgrade a random card, lose 5 HP', fx:{upgradeRandom:1, loseHp:5} },
      { label:'Muffle it', sub:'Gain 45 gold', fx:{gold:45} },
      { label:'Sail on', sub:'Nothing happens', fx:{} },
    ] },
];

const NODE_META = {
  combat: { icon:'⚔️', label:'Fight',   color:'#e0655a' },
  elite:  { icon:'💀', label:'Elite',   color:'#b678e0' },
  shop:   { icon:'🛒', label:'Shop',    color:'#e8b64c' },
  rest:   { icon:'🔥', label:'Rest',    color:'#6fc46a' },
  event:  { icon:'❓', label:'Mystery', color:'#5ab0e0' },
  boss:   { icon:'👁️', label:'The Hollow Keeper', color:'#ff4d6d' },
  start:  { icon:'🏮', label:'Shore',   color:'#ffd98a' },
};
