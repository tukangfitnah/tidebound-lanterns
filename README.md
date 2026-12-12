# 🏮 Tidebound Lanterns

[![make.fun competition](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600)
[![make.fun rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/tukangfitnah/tidebound-lanterns/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600)
[![make.fun reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/tukangfitnah/tidebound-lanterns/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600)

A complete, original **roguelike deckbuilder** that plays offline in a desktop browser
from its own static files — no build step, no libraries, no network requests.

The harbour drowned, but the clocktower still tolls. You are the last lantern-keeper,
climbing **nine rooms** of flooded dark with a deck of lantern-light. Build your deck
as you climb, read every enemy's intent, spend your gold wisely, and put out
**The Hollow Keeper** at the top — or drown trying. Every run reshuffles the tower.

Entry for the make.fun bounty
[Make the best roguelike deckbuilder game](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600).

## ▶️ Play

Open `game/index.html` in Chrome (double-click works), or serve it:

```sh
node serve.ts        # then open http://localhost:8080
```

Node 22.18+ is only needed for `serve.ts` and for the entry program `main.ts`
(which copies `game/` + `screenshots/` to the output directory and writes the
judge's `dossier.json` via the vendored make.fun library):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## 🃏 How it plays

- **Branching map of rooms** — each run generates a 9-row tower: fights, elites,
  shops, rests and mystery events branch upward to the boss. The HUD always shows
  HP, gold, room progress (x/9), score, charms and deck size.
- **Turn-based card combat** — 3 Energy per turn, draw 5, click a card then its
  target. Every enemy wears an **intent badge** (⚔️ attacks 9×2, 🛡️ blocks 12,
  ⬆️ gains Strength, ⬇️ weakens you…) so every decision is informed.
- **34 cards in 5 archetypes** — 🔥 Ember (stacking Burn with payoffs like
  Backdraft and Fan the Flames), ☠️ Brine (Poison that never fades), 🐚 Shell
  (Block, Thorns, Anchor Drop turns Block into damage), 🌊 Tide (draw and Energy
  engines), 💪 Might (Strength scaling). Every card has an upgraded **+** version.
- **7 enemy types + a boss** — Kelp Lurkers, Brass Crabs that brace behind Block,
  multi-hit Gloom Gulls, debuffing Drowned Bells, Lantern Eels, Coral Brutes,
  healing Mist Sirens, and The Hollow Keeper with a six-move pattern.
- **Deckbuilding between fights** — pick 1 of 3 reward cards (or skip to stay
  lean), elites drop passive **charms**, and the Drowned Market is a real gold
  sink: buy cards and charms, heal, upgrade, or pay to remove cards.
- **Rest or upgrade**, gamble on mystery events, and finish with a victory or
  defeat screen showing score, kills, rooms and your final deck. Restart instantly.
- **Juice** — procedural SVG enemies, floating damage numbers, screen shake,
  ember particles, hover-lift cards and WebAudio sound effects. All art and
  sound are generated in code; nothing is loaded from the network.

## ⌨️ Controls

| Input | Action |
|---|---|
| Click card → click enemy | Play a targeted card |
| Click card | Play a self / all-enemies card |
| `1`–`9` | Play the card in that hand slot |
| `Space` or `E` | End turn |
| `D` / `M` / `H` | Deck viewer / tower map / help |
| `Esc` | Cancel targeting, close overlay |

Tip: add `?seed=7` to the URL for a deterministic tower, or
`?shot=combat|boss|map|shop&seed=7` to jump into a mid-run state
(the same states the screenshots were taken from).

## 🗂️ Structure

```
main.ts                  entry program (Node 22): copies game/ + screenshots/, writes dossier.json
serve.ts                 tiny static server for local play
vendor/makefun-game.ts   make.fun game library, copied from the kit unchanged
game/index.html          page shell + procedural backdrop
game/style.css           all styling (cards, HUD, map, juice)
game/src/data.js         34 cards, 8 enemies, 8 charms, 4 events, node metadata
game/src/game.js         engine: map generation, combat, shop/rest/event, rendering, input, sound
screenshots/             4 real renders of the game (combat, boss, map, shop)
shots.json               which game state each screenshot shows
```

## 📜 License

MIT — see [LICENSE](LICENSE).
