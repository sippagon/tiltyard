# Tiltyard

A first-person medieval sword duel that runs in the browser. You fight one-on-one, outnumbered, or
in a 5 v 5 team battle against AI knights, using slashes, overheads, stabs, feints, ripostes,
counters, kicks and jabs. It is built with [three.js](https://threejs.org/). Fonts are self-hosted
and all sound is synthesised in code, so the game makes no third-party requests.

Version 0.0.2 Alpha.

## Getting started

Requires Node.js 18 or newer.

```sh
npm install
npm run dev       # dev server with hot reload at http://localhost:5173
npm run build     # production build into dist/
npm run preview   # serve the production build locally
npm run lint      # ESLint
npm run format    # Prettier
```

The game uses ES modules, so it must be served over HTTP (`npm run dev` or any static host serving
`dist/`). Opening `index.html` straight from disk will not work.

## Deploying

`npm run build` writes a static site to `dist/`. Upload it to any static host. The build:

- adds a strict Content-Security-Policy (`<meta>` in `index.html`): scripts, styles and fonts only from
  the game's own origin, no plugins, no forms
- writes `.br` and `.gz` copies of every text file, for hosts that serve precompressed files
- puts three.js in its own chunk so it stays cached when the game code changes
- ships no source maps (use `npx vite build --sourcemap` to debug a build)

## Project layout

```
index.html              page markup: menu screens and HUD
src/
  main.js               entry point: imports styles and fonts, runs one-time setup, starts the 3D view
  styles/               base.css, menu.css, hud.css (imported from main.js in cascade order)
  core/
    util.js             DOM lookup ($), math helpers (clamp, lerp, wrap, ease)
    settings.js         player settings (T) and slider definitions, saved to localStorage
    state.js            shared mutable game state and the event queue (emit)
  combat/
    weapons.js          all 41 weapons: timings, damage, reach, motion style, balance levers
    classes.js          the four classes: health, pace, stamina, armour, weapon lists
    foes.js             opponent difficulty profiles and modes
    poses.js            weapon poses and swing curves, hit zones
    fighter.js          Fighter: state machine, movement, attacks, blade tracing
    hits.js             parry box, blocking, counters and damage (strike)
    throw.js            thrown weapons and arrows: flight, hits, blocks, landing
  ai/brain.js           enemy AI, which plays by the same rules as the player
  ai/archer.js          how the AI fights with a bow, and what it does when shot at
  game/
    match.js            rounds, spawning, the per-tick simulation step
    world.js            the ground's shape: edges, walls, sight lines, ways round
    maps/castle.js      the castle siege's map, as data
    maps/village.js     the village raid's map, as data
    siege.js            team objectives on any map: goals, clock, respawns, where the AI goes
    loop.js             fixed-step loop (advance) and requestAnimationFrame (frame)
    flow.js             play, pause and match-over transitions
    lessons.js          training mode lessons
  audio/sound.js        Web Audio synthesis (clangs, thuds, grunts)
  render/
    scene.js            renderer, lighting, arena, crowd, particles
    build.js            pieces the maps share: stone, carts, fences, doors, onlookers
    castle.js           the castle siege's scenery, ram and doors
    village.js          the village raid's scenery, wagon, gate and fires
    model.js            posing the fighters: limb solving, weapons, severed parts, sword trails
    body.js             the bodies: helms, armour, limbs and cloth, one set per class
    gore.js             blood drops, stains, pools and severed parts lying about
    renderer.js         per-frame camera and drawing, loadout preview
    interp.js           smooth drawing between fixed fight steps at any refresh rate
    post.js             finishing pass: brush filter, ink outlines, grading, grain; quality levels
    paint.js            brush-painted textures: sky, ground, pavilion cloth, castle stone
    arms.js             weapon models built from parts, one design per weapon
    drops.js            weapons in the air and on the ground
  ui/
    menu.js             menu screens, loadout and settings
    controls.js         key rebinding screen
    hud.js              in-match HUD
    quickkit.js         changing class and weapons during a fight
    siegehud.js         the team objective panel, marker and messages
    feedback.js         turns game events into sound, particles and on-screen messages
  input/
    bindings.js         default key bindings, saved bindings, key names
    input.js            keyboard, mouse and pointer-lock handling
```

## Security

- **No third-party code or requests.** three.js comes from npm and is bundled; fonts come from
  `@fontsource` (Latin subset, only the weights in use). There is no analytics and no network
  access at runtime.
- **Content-Security-Policy.** Production builds get a strict CSP `<meta>` tag (see
  `vite.config.js`). The dev server leaves it out because hot reload needs inline styles and a
  websocket. If a host lets you set response headers, send the same policy as a header, plus
  `frame-ancestors 'none'`, which a `<meta>` tag cannot set.
- **Saved data is untrusted.** Settings (`tiltyard`) and key bindings (`tiltyard-keys`) are read
  from localStorage and validated before use. Numbers are clamped to the slider ranges, the mode is
  checked with `Object.hasOwn`, and bindings must be short alphanumeric codes, because they are
  later written into the page as HTML. Keep these checks when adding new saved values.
- **`innerHTML` only with game constants.** Never pass player-controlled or stored text to it;
  use `textContent` instead.

## Classes

Knight, Footman, Vanguard and Archer, with Chivalry 2's health (175 / 150 / 130 / 90), pace
(80 / 100 / 120 / 100) and stamina (80 / 80 / 100 / 60). Knights take +25% damage from chop
weapons and +50% from blunt ones, Footmen +17.5% and +35%; cuts are never increased. Each class
carries the weapons of its three Chivalry 2 subclasses; Archers use bows, javelins, throwing axes and
sidearms. Pick the class on the Loadout screen. Duel opponents get a class
(random with "Any weapon"), scaled in health by their level, and both battle teams field all four.
Class abilities (Leaping Strike, Sprint Charge, Tackle) and class looks are not in yet.

Press B in a fight to change class and weapons (`ui/quickkit.js`). The panel writes the same settings as
the Loadout screen, and `rearm` in `game/match.js` reads them when you respawn. While `state.kit` is
true the mouse is free but the fight goes on; releasing the mouse any other way still pauses.

## Bows

An arrow is an entry in `state.thrown` with `arrow: true` (`loose` and `pierce` in `combat/throw.js`), and a
weapon is a bow if it has `bow`, `shot`, `draw`, `v` and `ammo` in `combat/weapons.js`; `load` makes it a
crossbow. Sway moves the real aim, so arrows go where the crosshair is. Supply crates are `state.crates`:
`crate` boxes in a map, or two by the fence in the team battle. The numbers and the balance behind them are in
[docs/research/chivalry2-archery.md](docs/research/chivalry2-archery.md).

## Team objective

Two maps: the castle siege (ram, courtyard, lord) and the village raid (burn three barns, take the bridge, haul
the gold wagon away), chosen under Play.

Chivalry 2's Team Objective gives one side a series of objectives against the clock. Its timings are not
published, so all of ours are in `RULES` in `game/siege.js`, tuned on computer-only matches: on each map the attackers won 20 of 40. Castle matches took 3½ to 10 minutes (7 is typical), village ones 3 to 8½ (6 is typical).
How the village was tuned is in [docs/research/chivalry2-coxwell.md](docs/research/chivalry2-coxwell.md).

- `game/world.js` answers every question about the ground: may I stand here (`confine`), is there a wall
  between (`blocked`), how far to the wall (`reach`), which way round (`route`). With `state.map` null it is
  the round yard, with exactly the old arithmetic.
- `game/maps/castle.js` and `game/maps/village.js` are the maps as data; `render/castle.js` and
  `render/village.js` draw them. A map lists its `goals`, one for each stage: `ram`, `ring`, `lord`, `burn` or `haul`.
- To add a map: write the data, a scene, its words in `TEXT` (`ui/siegehud.js`) and its clock and respawn times in
  `RULES`, then list it in `MAPS` (`ui/menu.js`), `newRound` (`game/match.js`) and `core/settings.js`.
- A wall of height 0 is water: it stops feet, not sight or arrows.
- `game/siege.js` runs the match in `state.siege` and says where computer fighters go (`post`) and whom they
  bother with (`cares`). `Brain.march` takes them there; near an enemy the usual fighting code takes over.
- `ui/siegehud.js` draws the panel and marker and announces what `state.said` reports.

## Disarm

Blocking a blow without the stamina to pay for it drops the weapon in hand (`Fighter.disarm`, called
from `hits.js`). `state.drops` holds weapons on the ground; only the owner can pick one up. The
`fists` entry in `WEAPONS` is what an empty-handed fighter uses. Tiring out while holding a block, or
being kicked, breaks the guard but does not disarm.

## Losing an arm

`Fighter.maim` decides whether a killing blow takes an arm instead: an edged swing or thrown axe
(`severs` in `weapons.js`) to the body, by no more than `OVERKILL` damage, once a life. `armless` is the
arm that is gone and `bleed` the countdown; `Fighter.dealt` counts damage toward the second wind.
Chivalry 2 has this rule but does not publish its numbers, so the ones in `weapons.js` are ours, as
is a bandage stopping the bleeding. Losing both arms, and its headbutt, are not in.

## Throwing

`Fighter.aim` draws back and `Fighter.toss` lets go; `combat/throw.js` flies the weapon
(`state.thrown`), hits or is blocked, and then moves the same object to `state.drops`. Damage
(`throw`), windup (`tw`) and stamina cost are Chivalry 2 numbers; flight speeds, the arc and the head
and leg multipliers are our own. Throwing knives come from the belt (`knives` in `classes.js`) and
use slot -1.

## Weapons

All 40 Chivalry 2 melee weapons plus the throwing knife (a belt item, not a loadout choice) are in
`combat/weapons.js`. Timings, damage, heavy bonus, special attacks, reach and throw damage come
from the community data set ([chivalry2-weapons](https://github.com/Chiv2-Community/chivalry2-weapons),
GPL-3.0: we use its numbers, not its files); motion style and balance levers come from a few
archetypes modelled on our first five weapons. Any weapon can go in slot 1, one-handed ones in
slot 2. Spears' slash is a low stab, as in Chivalry 2. See
[docs/research/chivalry2-classes-weapons.md](docs/research/chivalry2-classes-weapons.md) for the
research behind them, classes included.

## Graphics

The look is cel-shaded and painterly:

- **Toon lighting.** Every material comes from `mat()` in `render/scene.js`, a toon material
  lit in four flat bands from one shared ramp, with hard-edged shadows.
- **Painted textures.** `render/paint.js` paints the sky, ground, pavilion cloth and castle
  stone with brush strokes on a canvas at start-up. Each uses its own seed, so the world looks the
  same on every visit. There are no image files.
- **Bodies.** `render/body.js` builds each class from parts with colours baked into the vertices, so
  a head or limb is one mesh however many pieces it has. Only the surcoat has a texture, painted
  per fighter so blood can be painted onto it.
- **Blood.** `render/gore.js` draws all drops and stains as two instanced meshes. It uses `fxRnd` and
  the fight never reads it. Heads and legs come off on killing blows only; for arms see
  Losing an arm.
- **Finishing pass.** `render/post.js` draws the scene off-screen, then one full-screen shader
  inks outlines from depth, tone-maps, grades the colour, and adds paper grain and a vignette. On
  High it first applies a brush (Kuwahara) filter.

Settings → Graphics picks the level. **Auto** is the default and aims for 60 frames a second: it
starts on High at full resolution and, if more than one frame in eight misses 60 fps over two
seconds of fighting, steps down a rung and says so: resolution 85%, then 70% (the painted look hides
the softness), then Medium, then Low. It ignores the first seconds of a fight and single stalls,
and does not step back up during the session. Choosing a level yourself turns Auto off.

| Level  | What it draws                                                |
| ------ | ------------------------------------------------------------ |
| Auto   | High; lowers resolution, then effects, if frames miss 60 fps |
| High   | Brush filter, ink outlines, grading, grain and vignette      |
| Medium | Ink outlines and lighter grading, no brush filter            |
| Low    | Toon lighting and painted textures only; no finishing pass   |

The canvas is drawn at up to 1.5 pixels per CSS pixel, re-checked every frame so it follows the
screen's scaling (it changes when the window moves to another screen), times Auto's resolution.
There is no multisampling: in a same-session test it took about 2.8 ms of a 12 ms frame, and the
ink outlines already smooth the edges that matter. A test of the postprocessing library on the
same work was about 2.4 ms slower than this pass, so it is not used.

## Performance

Measured in a 5 v 5 battle, at 1024×768:

| Per frame                        | Time    |
| -------------------------------- | ------- |
| Combat simulation (120 Hz steps) | ~0.4 ms |
| HUD                              | ~0.1 ms |
| Our own drawing code             | ~0.2 ms |

Whole frames, including GPU time, in a 5 v 5 battle at 150% screen scaling with a 2277×1873
canvas, on the development laptop: High about 13–14 ms (it was 18–21 ms with the old 4×
multisampling, which missed 60 fps), Auto at 85% resolution about 10 ms, at 70% about 7.6 ms.
GPU timings there drift between runs, so compare changes within one session.

Most of the scene's cost is draw calls. Each knight's rigid parts (the tabard and skirt, the
shoulder guards and gorget, a weapon's metal fittings) that share a material are merged into one
mesh (`mergeRigid` in `render/model.js`), which cut a battle from 360 to 300 draw calls and the
frame by about 1.2 ms in a same-session comparison. Limbs move independently, so each knight is
still 22–25 meshes; drawing all fighters' limbs as instanced meshes would be the next step if more
fighters are added.

The castle siege draws up to about 820 calls with 17 fighters: our side of a frame takes about 5 ms in the
middle and 12 ms at the 99th percentile on the same laptop, against 4 and 9 for the 5 v 5. Fighters the
camera cannot see (behind it, or behind a wall) are neither posed nor drawn.

Shadows use one 2048² map over the arena; in the siege it covers 44 m around the camera. Even in the battle arena that is 2.3 cm per shadow
texel, which is crisp enough that making the shadow area follow the player was not needed.

## Checking a change keeps the game identical

Fights are deterministic once their random numbers are seeded. The fight and the effects draw
from separate generators (`core/util.js`), so graphics, sound and particle changes never shift
an AI decision, and a seeded fight can be compared across versions. To check a change:

1. Make a copy of `index.html` named `__det.html` (git ignores it). At the top of its
   `<head>`, add `<script>window.__hold = 1; localStorage.clear()</script>`, which keeps the frame
   loop stopped and the settings at their defaults.
2. Open it from `npm run dev`. In the console, get the shared state with
   `const { state } = await import('/src/core/state.js')`. Then for each of `knight`, `battle`,
   `pair` and `champion`:
   - set `tiltyard.T.foe`, call `tiltyard.seed(7)`, and reset `state.acc`, `state.freeze` and
     `state.now` to 0 and `state.pend` to `[0, 0]`
   - call `tiltyard.newMatch()` and `tiltyard.setMode('play')`, then `tiltyard.advance(1/60)` a few
     thousand times
   - while it runs, hash every fighter's `x`, `z`, `hp` and `st` (from `tiltyard.all`); record
     `rounds` and `score` at the end
3. Do the same on the old version. The hashes must match exactly, in any order of fights.

Run the check on a fresh page load. Other scripts in the same session can leave settings changed
(for example `tiltyard.T.foew`, which fixes the opponent's weapon), and that changes the fights.

If Vite has hot-reloaded a module, import the URL the page actually uses (with its `?t=` suffix,
from `performance.getEntriesByType('resource')`); otherwise you get a second, separate copy.

### Notes for contributors

- The fight runs in fixed 1/120 s steps. Each frame is drawn part-way between the last two
  steps (`render/interp.js`), and the player's view adds the mouse turn the next step will apply.
  The blended values are put back after drawing, so drawing must never change fighter state.
  Any new fighter value that moves smoothly and is drawn should be added to that module.

- Game state that several modules both read and write (`now`, `fighters`, `me`, `mode`, `score`
  and so on) lives on the `state` object in `src/core/state.js`. Read and assign it as
  `state.now`, not through an imported `let`: ES module imports are read-only.
- Most feedback goes through events: game logic calls `emit(type, data)` and `ui/feedback.js`
  turns them into sound, particles and messages once per tick. (A few places, such as round
  banners in `game/match.js`, still touch the DOM directly.)
- `window.tiltyard` exposes the simulation for debugging and automated tests. Set
  `window.__hold = true` before the page loads to keep the frame loop stopped and drive it
  yourself with `tiltyard.advance(dt)`.
- The code was split mechanically from the original minified file, keeping its short variable
  names. Renaming them for readability is ongoing work.
