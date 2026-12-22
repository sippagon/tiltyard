# Changelog

## 0.0.2 Alpha

### Added

- **Village raid,** a second Team Objective map, modelled on Chivalry 2's Slaughter of Coxwell. Burn three barns in
  any order, take the bridge, then haul the gold wagon back over it. Defenders can put a fire out and pull the
  wagon back. Choose the map under Play, Team objective.
- **Bows for the Archer:** the quick Bow and the hard-hitting War Bow. Hold to draw, let go to shoot; the
  right button looks closer. Arrows drop with distance, stagger, and are stopped only by a raised shield.
  Holding a full draw tires you and the aim itself wanders, with no hidden spread. In third person the
  crosshair is true at any distance while you carry a bow.
- **Supply crates** in the team battle and the siege refill your arrows: stand still beside one for a second
  (G). Either side may use any of them. Duels have none.
- **Crossbow:** always loaded for the first shot, never tires you, and hits hardest, with extra against Knights
  and Footmen. Reloading takes 2 seconds standing still, and a hit stops it.
- **Computer archers** in the team battle and the siege, and in duels if you pick a bow as the opponent's weapon.
  They keep their distance, lead a moving target, draw a sidearm when rushed and refill at crates. Against
  bows, shield carriers raise the shield, others weave and try to catch the archer.
- **Castle siege,** modelled on Chivalry 2's Team Objective: 8 v 8, attack or defend. Push the ram to the
  gate and break it, take the courtyard, kill the lord in his hall, against the clock, with overtime.
  Fighters come back in groups at a spawn that moves with the fight. A new map with a road, curtain
  wall, courtyard and great hall; walls stop fighters, blades, throws and the camera. A panel shows
  the task, clock and progress, a marker points to the objective, and the scoreboard adds seconds on
  the objective.

### Changed

- **Castle siege** is now a map of the Team objective mode, beside the village raid.
- The picture behind the menu no longer shows a long stray line across the castle.
- **Quick loadout:** press B during a fight to change class and weapons without pausing, with the mouse
  or the keyboard. You can walk and block while choosing, not attack. The change counts from your
  next respawn, or the next round of a duel; a note by the weapon slots shows what is coming. In a
  team battle the panel opens when you die.
- **Losing an arm:** an edged swing to the body that would only just have killed takes an arm instead,
  as in Chivalry 2. Two-handed weapons and shields fall, as does whatever the sword arm held; you go on
  with a one-handed weapon in the arm you have left, and blocks cost more. You bleed out in 14 seconds unless you deal 40 damage, make a
  kill or finish a bandage. Once a life; the practice partner is spared. Opponents follow the same
  rule and attack harder while bleeding. With severed parts off in Settings the arm hangs useless.
- **New fighters:** each class has its own body: a Knight in a great helm and plate, a Footman in a
  kettle hat and mail, a Vanguard in a nasal helm with a fur mantle, an Archer in a hood and leathers.
  Shaped limbs, gauntlets that close round the grip, boots, faces under the open helms, a surcoat
  pattern per class and a skirt that sways. Hit areas are unchanged.
- **Blood:** blows spray blood that stains the ground, the surcoat and the weapon, and bodies leave a
  pool. A killing swing or thrown axe with an edge takes off the head, arm or leg it hit; stabs and blunt weapons
  never do. Settings → Blood has Full, Blood only and Off. It is drawing only: seeded fights are
  the same with it on or off.
- **Third-person camera,** modelled on Chivalry 2: closer behind the right shoulder, turned so the
  crosshair marks what you hit, trailing slightly as you move, closing in to aim a throw, stopping
  at the ground and the fence, and circling your body when you fall. New distance slider.
- **Throwing:** hold T to draw back and aim, let go to throw the weapon in your hand; it costs
  stamina, can be cancelled or blocked, and needs picking up again. Damage and windup are
  Chivalry 2's for each weapon, with extra for the head and less for the legs. Spears and javelins
  fly point first, the rest tumble; blades stick in the ground. Knights and Vanguards also carry two
  throwing knives (key 4). Opponents throw, and guard against throws. Two new practice lessons, a
  throw column in the weapon table, and an entry in the guide.
- **Disarm:** a blow you have no stamina left to block knocks the weapon from your hands, half its
  damage gets through, and the attacker keeps the initiative. You draw your other weapon, or fight
  with your fists if both are gone. Stand over your weapon and press G to pick it up. Opponents
  follow the same rules and go back for theirs. Auto-parries no longer break your guard at zero stamina.
- **A model for every weapon:** weapons that shared one shape at different sizes now each have
  their own: a double-bitted battle axe, a broad horned Dane axe, a cleaver-bladed executioner's axe,
  a francisca, a hatchet with a hammer poll and a plain woodsman's axe; a leaf-bladed short sword,
  a knuckle-bowed cavalry sword, a greatsword with a ricasso and parrying lugs, a messer with its
  nail, a rondel dagger and a knife; a spiked heavy mace, a crow's-beak warhammer, a pronged
  two-handed hammer, a drum-headed maul and mallet, a studded war club; a winged spear and a pilum
  javelin. Reach, hit areas and fights are unchanged.
- **Four classes:** Knight, Footman, Vanguard and Archer, with Chivalry 2's health, pace, stamina
  and armour (Knights and Footmen take extra damage from chop and blunt weapons). Each class has
  its own weapon lists; choose the class on the Loadout screen. Opponents and both battle teams
  get classes too. Archers fight with javelins, throwing axes and sidearms until bows are added.

- **All Chivalry 2 melee weapons:** 36 new ones (41 in all), from swords, axes, maces, hammers and
  clubs to polearms, spears, daggers, tools and throwing weapons, each with the game's timings,
  damage, special attack, reach and throw damage, a model built from parts, two-handed and
  polearm grips, and a hitting head (blows from the haft are weaker). Spears' slash is a low stab.
  Loadout lists are grouped by kind; any weapon in slot 1, one-handed ones in slot 2. Research notes in docs/research.
- Initiative stun now judges when blows connect, not just when they start, so it holds across the
  new weapons' range (141 of 144 tested pairings; the slowest two-handed swords can still be beaten
  to the punch by the quickest answers).

- Animation polish (drawing only; seeded fights are unchanged):
  - **First-person sword no longer pops** when an attack starts or ends: the eye-avoiding clamps
    are applied continuously and eased instead of switching on and off. Heavy starts, combo
    overheads and riposte starts measured smooth (no frame jumps).
  - **Readable windups:** the overhead raises the blade above the helm instead of hiding it
    behind, and the stab draws back low with the blade angled across the body instead of pointing
    straight at the viewer.
  - **Parry recoil:** a blocked or countered blow knocks the defender's guard back and rocks the
    torso, settling within about a quarter of a second.
  - **Out of breath:** below 25 stamina a knight hunches forward and pants (Chivalry 2's cue for a
    tired opponent); in first person your view sways with your breathing.

- Ripostes and counters, closer to Chivalry 2:
  - **Ripostes can be feinted** into another attack; the feint keeps the riposte's auto-parry.
  - **Auto-parry chains:** each blow a riposte or counter turns aside keeps its auto-parry up for
    another 0.3 s, so a second attacker queuing in right behind the first is turned aside too.
    Those turn-asides are perfect parries: no stamina, no push back.
  - **Counters** no longer give 25 stamina back; they are perfect parries that cost nothing.
  - **Riposte window** is 0.5 s after a block (was 0.6 s), the wiki's figure.

- Combat, closer to Chivalry 2:
  - **Initiative.** A clean hit stuns the victim long enough that the attacker's immediate combo
    always strikes before the victim's fastest attack, for every pair of weapons; the victim can
    still block it, or counter from a block. Before, fast weapons could swing straight back in
    8-10 of 25 weapon pairings.
  - **Combos** wind up exactly as fast as an opening attack (they were 0.08 s slower), and an
    attack pressed during the recovery of an unblocked swing starts the combo at once instead of
    waiting the recovery out.
  - **Counters** must start from a held block, as in Chivalry 2. Before, any attack of the same
    type started at the right moment counted, so attacking back often became an accidental
    counter. The AI raises its guard before countering. In AI battles counters fell from 14-23
    to 2-3 per 90 s, with slightly more clean hits and combos.

- Fixed: slashes swung from the left (every combo slash and riposte) drew the sword mirrored, so
  it pointed the wrong way and jumped up to 2 m between frames. The blade now matches where it
  actually hits in every view.

- Smoother play on large and high-DPI screens: High no longer uses 4× multisampling, which cost
  about a third of the frame (in a big window at 150% scaling, 18–21 ms down to 13–14 ms).
- Auto quality now aims for 60 fps: it steps down when more than one frame in eight misses 60,
  lowering the resolution to 85% and 70% before turning effects off.
- The drawing resolution follows the screen's scaling, re-checked every frame; it used to be read
  once at start-up.

- Graphics quality defaults to Auto: starts on High and steps down a level (with a notice) when
  frames stay below 45 per second during a fight.
- Fewer draw calls: each knight's rigid parts that share a material are merged into one mesh;
  a 5 v 5 battle draws 300 calls instead of 360, about 1.2 ms faster per frame.
- Loadout preview lit with a more neutral key light, so steel reads as steel.
- Fixed: toon materials were given an unsupported `flatShading` option, which logged about 500
  warnings per match. Since the cel-shading change everything is smooth-shaded, weapons included.

- Painterly world: a brush-painted sky with clouds, raked dirt with a worn track inside the
  meadow, hand-painted stripes on the pavilions and painted castle stone, all generated at
  start-up. On High a brush (Kuwahara) filter paints the whole image; every level with the
  finishing pass adds paper grain and a soft vignette. Medium no longer multisamples, so it is
  lighter than High.

- Fight and effects now draw random numbers from separate generators. three.js takes a random id
  for every object it creates, and particles and sounds draw them mid-fight, so before, any
  graphics change shifted the AI's decisions. Play is as unpredictable as before;
  `tiltyard.seed(n)` makes fights repeatable for testing.

- Cel-shaded look: toon lighting in four flat bands, crisp shadows, and ink outlines drawn in
  one full-screen pass from depth, with colour grading. New Settings → Graphics: High, Medium or
  Low (no outlines, fastest).
- First person: the sword-arm forearm is hidden while an overhead is raised, instead of hanging
  above the view as a cut-off tube.

- Slimmer knights: a torso that tapers from chest to waist, a rounded great helm, smaller
  shoulder guards, thinner arms and legs, narrower shoulders and hips, and smooth shading on the
  body (weapons stay faceted). Hit areas are unchanged, so fights play the same.

- Smooth motion on any monitor: frames are drawn between fixed fight steps, and mouse look is
  applied every frame. Before, 144 Hz screens repeated one frame in six and 240 Hz half of them.
- The mouse stays captured during a fight; if the browser refuses, the fight waits with a
  "Click to fight" prompt. Mouse input is raw (unaccelerated) where the browser supports it.

- Split the single-file `Tiltyard-0.0.1-alpha.html` into a Vite project: `index.html`, three CSS
  files and 22 ES modules under `src/`. Seeded runs of the duel, battle, outnumbered and champion
  modes give results identical to the original.
- three.js 0.160.0 is now an npm dependency instead of a CDN script.
- Fonts are self-hosted through `@fontsource` (Latin subset, weights in use only) instead of loading
  from Google Fonts.

### Fixed

- **Team battle:** fighters no longer walk through each other. They push apart, as in duels and the
  siege, and nobody comes back to life standing on top of a teammate.
- **Team battle balance:** blue used to win only about one match in four. Its archer now carries javelins
  instead of throwing axes and its second knight is more skilled, so the two sides are about even.

### Security

- Production builds carry a strict Content-Security-Policy and `no-referrer`.
- Saved key bindings are validated before they are rendered, which closes an HTML injection path
  through localStorage.
- Saved settings are range-checked, and the saved mode is checked with `Object.hasOwn`.

### Build

- three.js is built as its own chunk for caching; `.br` and `.gz` copies of every text asset are
  written to `dist/`; source maps are no longer shipped.
- Added ESLint, Prettier, `.editorconfig` and `.gitattributes` (LF line endings).

## 0.0.1 Alpha

- First playable single-file build.
