# Inkbound Atlas

[![Make the best turn-based tactics game](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![Rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/armin-arlert-win/tactics-game-20261213/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![Reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/armin-arlert-win/tactics-game-20261213/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

Cartographers defending a living atlas against ink creatures. A turn-based tactics game on a 12×9 parchment map: four heroes with distinct classes and abilities, three campaign maps, terrain that changes the odds, and a boss — The Eraser — waiting on the last page.

## How to play

- **Click** a cartographer, then a **blue tile** to move, a **red-outlined enemy** to attack.
- Each unit moves once and acts once per turn. **Space** ends the turn.
- **Forest and ruins** give cover (−20% to be hit). **Hills** give +1 damage and +10% hit. **Flanking** from the side or behind gives +15% hit. **Rivers** block movement — cross at fords. **Ink pools** deal 2 damage at turn start.
- Every unit has one ability with a cooldown: Quillblade's **Ink Cleave** hits all adjacent enemies, Wayfinder's **True Shot** never misses, Inkmage's **Blot Burst** splashes a 3×3 area, Binder's **Mend** heals an ally.
- Enemy intent is shown above each ink creature so you can read its next move.
- **Tab** cycles units · **Arrows** move the cursor · **Enter** confirms · **Esc** cancels · **M** mutes · **R** restarts after a win or loss.
- Clear all three maps to save the atlas — or try **Skirmish** for a single random page.

## Run it

Serve with `node serve.ts` and open http://localhost:8080. No libraries, no network, no external assets — all art is drawn in code and all sounds are synthesised with WebAudio.

Built for the make.fun bounty — https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600
