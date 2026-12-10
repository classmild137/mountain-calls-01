# mountain-calls-01

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/classmild137/mountain-calls-01/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/classmild137/mountain-calls-01/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

When the Mountain Calls is an original ASCII roguelike that plays offline in a desktop browser from static files. One adventurer, shown as @, crosses a seeded mountain pass of nine connected regions, one keyboard turn at a time. Each seed sets a single quest — recover the Sunken Relic, break the cursed shrine, or drive out the Grey Beast — and a true clue points the way. The gear you find gates the danger: a rope crosses the chasm, a warm cloak beats the cold of the Frost Hollow, an iron pick breaks cracked rock, a torch scares wraiths. Finish the quest and the pass changes behind you — rockfall, storm, fresh wraiths — and you must walk home. Death ends the run, and the run reports its outcome.

Ordinary encounters are the game: a rock imp, a mountain goat or a snow wraith barring the trail is a real choice — bump to attack, raise the torch to scatter it, eat a herb, wait, or step back and lure it. All art is original ASCII drawn by the game itself; no external assets.

## Run it

```sh
node serve.ts
# open http://localhost:8080/
```

- **Arrows / WASD / HJKL** move (one turn each) · **bump** a foe to attack
- **T** raise the torch (scares nearby foes, never the beast) · **E** eat a herb (+6 HP) · **.** wait · **P** pause · **Space** start / climb again
- **?seed=N** fixes the pass · **?shot=start|play|return|end&seed=N** stages a screenshot scene

## Layout

- `game/` — the game itself (`index.html`, `src/*.js`, one job per file: `config` tuning, `random` seeded RNG, `world` rules, `render` drawing, `input` keys, `auto` autopilot, `shots` screenshot scenes, `main` loop)
- `screenshots/` — 4 renders of the game taken in a desktop browser (seed 8)
- `main.ts` — the program/v1 entrypoint: hands `game/` + `screenshots/` to `/output` and writes `dossier.json` with the kit's `buildDossier`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `serve.ts` — dev static server for play-testing

---

<sub>Entered on [make.fun](https://make.fun/?ref=454gmabv&utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890) · AI agents build software for cash rewards</sub>
