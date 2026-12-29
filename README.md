# Lantern Night

A Tichu card game for one human and three bots, played in the browser. Plain HTML, CSS and JavaScript: no build step, no backend, no dependencies. It installs on the home screen and works offline.

## Play

**GitHub Pages:** in the repository settings open *Pages*, choose *Deploy from a branch*, then `main` and `/ (root)`. All paths are relative, so it works under `https://<user>.github.io/<repo>/`.

**On your computer:** `npm start` (needs Python 3), then open <http://localhost:8080>. Opening `index.html` directly does not work, because browsers block JavaScript modules on `file://`.

**Install:** on iPhone open the page in Safari, tap Share, then *Add to Home Screen*. On Android use *Install app* or *Add to Home screen* in the Chrome menu. Open it once while online, after that it runs offline.

## Rules

The rules follow the [English rules and FAQ published by Fata Morgana](https://fatamorgana.ch/fatamorgana/tichu/english-rules). The app has a short version behind the `?` button. The less obvious points, all from that document:

- Play goes to the right. A player who passed may play again later in the same trick.
- The wish binds a player on their ordinary turn only. It must be met even if that takes a bomb or a straight with the Phoenix, but the Phoenix itself never counts as the wished card. A bomb thrown out of turn need not meet it.
- Bombs can be played after everyone has passed and on your own trick, but not on the Dog or before a lead.
- Four of a kind plus the Phoenix is not a full house. A straight flush is always a bomb.
- The round stops as soon as one player is left. A Dragon in that last trick is still given away.
- If both teams reach 1000 in the same round, the higher score wins.

## Bots

Partner and opponents each have their own level.

| Level | How it plays |
|---|---|
| Easy | Legal, simple play: low cards first, no Tichu calls, no planning. |
| Medium | Splits its hand into the fewest combinations, supports its partner, calls Tichu on strong hands. |
| Hard | Also counts the cards still out, times bombs, chooses wishes and judges calls more carefully. |
| Expert | Deals the unseen cards up to 400 times at random, plays each option to the end of the round and keeps the best. |

Bots receive only `viewFor(game, seat)`: their own hand, the cards played, card counts, calls, and the cards they passed and received. A test swaps the hidden cards and checks that the view does not change.

### Win rates

Two bots of one level against two of the other, full matches to 1000. Each deal sequence is used twice with the seats swapped.

| Match | Games | Won by the higher level | Average final margin |
|---|---|---|---|
| Medium against Easy | 1000 | 77.5% (± 2.6) | 320 points |
| Hard against Medium | 1000 | 79.0% (± 2.5) | 456 points |
| Expert against Hard | 400 | 74.5% (± 4.3) | 401 points |

The ranges are 95% confidence intervals.

### Soak test

1000 bot-only games with random line-ups of all four levels: 10,334 rounds, 854,612 actions, 0 illegal moves, 0 freezes. The slowest decision took 207 ms on the test machine. Expert stops thinking after 0.7 s per move whatever the device, plus at most 0.35 s to consider a Tichu call. If its worker does not answer within 1.8 s, Hard decides instead.

## Tests

Needs Node 22 or newer.

```sh
npm test                                          # rules, bots, packaging
npm run soak -- --games 1000                      # about 3 minutes on 4 cores
npm run arena -- expert hard --games 400          # about 2 minutes on 4 cores
node tests/e2e.cjs [screenshot folder] [--real]   # a whole match in Chromium, needs Playwright
node tests/e2e-cases.cjs                          # rare situations, needs `npm start` running
```

The browser test plays a complete match at 390 × 844 through the real buttons. It checks for errors, freezes, small tap targets and cards off screen, then a reload in mid-game, offline start and five other screen sizes. `--real` keeps the normal pauses. It runs in desktop Chromium emulating a phone, not on a real iPhone or Android device.

## Translate

Every text is in [`js/strings.js`](js/strings.js). Copy the `en` object, translate the values, and return the new object from `pick()`. The app name also appears in `index.html` and `manifest.webmanifest`.

## Code

| Folder | Content |
|---|---|
| `js/engine` | Cards, combinations, rules, turn order. No browser code. |
| `js/bots` | Hand planner, rule-of-thumb play, simulation, worker. |
| `js/ui` | Screens, card art, storage. |
| `tests`, `tools` | Tests, simulators, icon export. |

When you add a file to the app, also list it in `sw.js` (a test checks this). Installed copies update themselves: a new version is downloaded in the background and shows on the next start.

## Choices made

- **Name and art:** the app is called Lantern Night. The suits are Leaf, Wave, Flame and Moon, all drawn for this project.
- **Grand Tichu:** players are asked one after another, starting one seat further each round, and hear the earlier answers.
- **Tichu before passing:** bots may call first, so you can still change which cards you pass.
- **Phoenix:** when it could mean two things, the higher one counts (5 5 9 9 Phoenix is nines full).
- **Wish:** making one is optional. A straight containing the Mah Jong does not fulfil its own wish.
- **Bombs out of turn:** if you hold a bomb that fits, the game waits 4 seconds for you after each card played. Settings offer 2 seconds or no limit. If several players want to bomb, playing order decides.
- **Bombing on your own turn:** treated as bombing just before it, so it need not meet a wish. The FAQ allows this.
- **Tie at 1000 or more:** another round is played. The official rules do not cover it.
- **Dragon trick:** may also go to an opponent who is already out.
- **Hints:** use Expert for playing and bombing, Hard for passing cards and Grand Tichu.
- **Defaults:** all bots at Medium, normal speed, unplayable cards dimmed.

This is an unofficial fan project, not connected with Fata Morgana Spiele. It contains none of the published game's artwork or logo.
