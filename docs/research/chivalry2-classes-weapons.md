# Chivalry 2: classes and weapons (reference)

Research for adding classes and weapons to Tiltyard. Collected December 2026.

## Sources

- **Classes:** the Chivalry Wiki class pages
  ([Archer](<https://chivalry.wiki.gg/wiki/Archer_(Chivalry_II)>),
  [Footman](https://chivalry.wiki.gg/wiki/Footman),
  [Knight](<https://chivalry.wiki.gg/wiki/Knight_(Chivalry_II)>),
  [Vanguard](<https://chivalry.wiki.gg/wiki/Vanguard_(Chivalry_II)>)). Archer and Footman were
  edited in July 2026; Knight and Vanguard date from May 2022 and may be out of date. Weapon lists
  there may be partial (weapons unlock with level, and some links are missing).
- **Weapon numbers:** the community data set behind polehammer.net,
  [Chiv2-Community/chivalry2-weapons](https://github.com/Chiv2-Community/chivalry2-weapons)
  (updated December 2025, extracted from game assets). It is **GPL-3.0**: we use its numbers as
  facts, but must not copy its files or code into Tiltyard.

## Classes

| Class    | Health | Speed | Stamina | Extra damage taken                | Class ability                                      |
| -------- | ------ | ----- | ------- | --------------------------------- | -------------------------------------------------- |
| Archer   | 90     | 100   | 50–70   | –                                 | Ranged Headhunter: +25% projectile headshot damage |
| Vanguard | 130    | 120   | 100     | none                              | Leaping Strike (while running)                     |
| Footman  | 150    | 100   | 80      | +17.5% from chop, +35% from blunt | Sprint Charge (while running)                      |
| Knight   | 175    | 80    | 80      | +25% from chop, +50% from blunt   | Tackle (knocks down)                               |

Knight blunt: the class page says +35%, the wiki's combat page and the weapon data say +50%; the
newer sources are more likely right. Speeds are unitless (100 = Footman/Archer). Tiltyard today
gives every fighter 120 health and 100 stamina (the Champion 145).

## Subclasses

| Class    | Subclass       | Special / item                    | Primary weapons                                                                       | Secondary weapons                   | Shield / perks                                                |
| -------- | -------------- | --------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------- |
| Archer   | Longbowman     | Brazier (fire arrows); Spike Wall | Bow, War Bow                                                                          | Knife, Hatchet, Short Sword, Cudgel | Variable draw strength                                        |
| Archer   | Crossbowman    | Banner (heals allies); Pavise     | Crossbow                                                                              | Knife, Short Sword, Cudgel, Axe     | Extra effective vs Footman and Knight                         |
| Archer   | Skirmisher     | Quiver (restock); Bear Trap       | Javelin, Throwing Axe                                                                 | Knife, Falchion, Mace, Axe          | Light Shield                                                  |
| Vanguard | Devastator     | Oil Pot; Mallet                   | Battle Axe, War Club, Executioner's Axe, Greatsword, Maul (data also: Highland Sword) | Knife                               | Largest weapons with no speed penalty                         |
| Vanguard | Raider         | Trumpet; Knife                    | Dane Axe, Messer, Two-Handed Hammer, Glaive                                           | (two primary slots)                 | Two primaries                                                 |
| Vanguard | Ambusher       | Quiver; Throwing Knife            | Dagger, Short Sword, Hatchet, Cudgel (data also: Katars)                              | (repeats primaries)                 | +35% damage from behind                                       |
| Footman  | Poleman        | Bandage Kit; Spike Wall           | Halberd, Polehammer, Spear, Glaive (data also: Quarterstaff, Goedendag)               | Knife, Hatchet, Short Sword, Cudgel | +25% sprint-attack damage                                     |
| Footman  | Man-at-Arms    | Bandage Kit                       | Sword, Morning Star, Falchion, One-Handed Spear, Rapier                               | Knife, Axe, Short Sword, Mace       | Medium Shield; 10% faster with one-handed; dash cooldown -50% |
| Footman  | Field Engineer | Bandage Kit; Barricade            | Sledgehammer, Shovel, Pickaxe (data also: Goedendag)                                  | Spike Trap, Bear Trap               | Revive heals 25%; +100% vs breakables                         |
| Knight   | Officer        | Trumpet (health regen)            | Longsword, War Axe, Heavy Mace, Pole Axe (data also: Greatsword)                      | Sword, Axe, Mace                    | Throwing Knife                                                |
| Knight   | Guardian       | Banner                            | Warhammer, Axe, Falchion, One-Handed Spear                                            | Hatchet, Short Sword, Mace          | Heavy Shield                                                  |
| Knight   | Crusader       | Oil Pot; Throwing Axe             | Messer, Battle Axe, Two-Handed Hammer, Executioner's Axe (data also: Quarterstaff)    | Axe, Falchion, Morning Star         | Maximum offence                                               |

All Knights also have "Unbreakable" (absorbed damage charges the special) and a 50% longer dash
cooldown. The wiki lists the same specials on several subclasses (Banner, Oil Pot, Trumpet) and
all three Footman subclasses with the Bandage Kit; some of that may be copy-paste on the wiki.

## Melee weapons

Timings are the light (normal) slash; the 350 ms "holding" lift that starts every attack is not
included (Tiltyard adds it as `HOLD`). Damage is light (heavy). Reach is the data's range figure;
Tiltyard's `rg` uses the same scale.

| Weapon              | Hands | Type               | Damage type | Slash windup / release / recovery (ms) | Damage: slash · overhead · stab (heavy) | Reach: slash · overhead · stab (cm) | Special | Subclasses                                                        |
| ------------------- | ----- | ------------------ | ----------- | -------------------------------------- | --------------------------------------- | ----------------------------------- | ------- | ----------------------------------------------------------------- |
| Axe                 | 1H    | Axe                | Chop        | 175 / 450 / 850                        | 50 (65) · 55 (65) · 35 (50)             | 154 · 148 · 175                     | 75      | Crossbowman, Skirmisher, Man at Arms, Officer, Guardian, Crusader |
| Battle Axe          | 2H    | Axe                | Chop        | 326 / 550 / 900                        | 55 (75) · 65 (85) · 40 (60)             | 182 · 179 · 170                     | 100     | Devastator, Crusader                                              |
| Cudgel              | 1H    | Club               | Blunt       | 125 / 400 / 700                        | 30 (45) · 30 (45) · 25 (35)             | 148 · 146 · 170                     | 55      | Longbowman, Crossbowman, Ambusher, Poleman                        |
| Dagger              | 1H    | Dagger             | Cut         | 100 / 400 / 750                        | 30 (40) · 40 (50) · 50 (70)             | 143 · 140 · 164                     | 100     | Ambusher                                                          |
| Dane Axe            | 2H    | Axe                | Chop        | 275 / 500 / 800                        | 50 (70) · 60 (80) · 40 (60)             | 190 · 182 · 179                     | 85      | Raider                                                            |
| Executioners Axe    | 2H    | Axe                | Chop        | 326 / 600 / 1100                       | 45 (70) · 60 (70) · 30 (50)             | 220 · 204 · 210                     | 80      | Devastator, Crusader                                              |
| Falchion            | 1H    | Sword              | Cut         | 200 / 475 / 800                        | 50 (65) · 55 (70) · 40 (60)             | 173 · 165 · 193                     | 80      | Skirmisher, Man at Arms, Crusader, Guardian                       |
| Glaive              | 2H    | Polearm, Axe       | Chop        | 200 / 550 / 850                        | 30 (50) · 40 (60) · 40 (60)             | 247 · 259 · 254                     | 60      | Raider, Poleman                                                   |
| Goedendag           | 2H    | Mace, Club         | Blunt       | 400 / 475 / 1300                       | 45 (65) · 55 (75) · 60 (80)             | 192 · 174 · 182                     | 90      | Engineer, Poleman                                                 |
| Greatsword          | 2H    | Sword              | Cut         | 325 / 550 / 1100                       | 50 (70) · 70 (90) · 50 (70)             | 234 · 214 · 205                     | 100     | Devastator, Officer                                               |
| Halberd             | 2H    | Axe, Polearm       | Chop        | 350 / 600 / 1050                       | 45 (60) · 55 (70) · 55 (70)             | 241 · 255 · 249                     | 85      | Poleman                                                           |
| Hatchet             | 1H    | Axe                | Chop        | 125 / 450 / 800                        | 40 (60) · 55 (70) · 30 (40)             | 130 · 128 · 151                     | 70      | Longbowman, Ambusher, Poleman, Guardian                           |
| Heavy Cavalry Sword | 1H    | Sword, Man At Arms | Cut         | 250 / 500 / 900                        | 45 (60) · 50 (65) · 40 (55)             | 199 · 195 · 222                     | 75      | Guardian, Man at Arms                                             |
| Heavy Mace          | 2H    | Club               | Blunt       | 285 / 550 / 950                        | 40 (60) · 50 (70) · 40 (60)             | 206 · 198 · 197                     | 80      | Officer                                                           |
| Highland Sword      | 2H    | Sword              | Cut         | 425 / 650 / 1400                       | 55 (75) · 70 (100) · 45 (65)            | 229 · 215 · 203                     | 60      | Devastator                                                        |
| Javelin             | 1H    | Spear              | Cut         | 250 / 350 / 850                        | 30 (50) · 35 (55) · 40 (60)             | 216 · 214 · 240                     | 50      | Skirmisher                                                        |
| Katars              | 2H    | Sword              | Cut         | 100 / 200 / 750                        | 40 (50) · 30 (45) · 45 (55)             | 157 · 156 · 161                     | 30      | Ambusher                                                          |
| Knife               | 1H    | Dagger             | Cut         | 100 / 400 / 750                        | 35 (45) · 45 (55) · 40 (50)             | 131 · 130 · 152                     | 60      | Crossbowman, Skirmisher, Devastator, Raider, Poleman, Man at Arms |
| Longsword           | 2H    | Sword              | Cut         | 225 / 475 / 800                        | 40 (60) · 50 (70) · 55 (65)             | 196 · 186 · 206                     | 80      | Officer                                                           |
| Mace                | 1H    | Club               | Blunt       | 150 / 475 / 750                        | 40 (55) · 40 (60) · 35 (45)             | 170 · 163 · 191                     | 65      | Skirmisher, Man at Arms, Officer, Guardian                        |
| Maul                | 2H    | Hammer             | Blunt       | 375 / 550 / 1150                       | 50 (70) · 60 (80) · 30 (40)             | 186 · 181 · 176                     | 120     | Devastator                                                        |
| Messer              | 2H    | Sword              | Cut         | 325 / 525 / 950                        | 55 (70) · 70 (80) · 40 (55)             | 206 · 199 · 217                     | 90      | Raider, Crusader                                                  |
| Morning Star        | 1H    | Club               | Blunt       | 150 / 475 / 750                        | 40 (55) · 40 (60) · 35 (45)             | 167 · 164 · 188                     | 65      | Man at Arms, Crusader                                             |
| One Handed Spear    | 1H    | Spear              | Cut         | 250 / 375 / 900                        | 40 (60) · 30 (65) · 50 (70)             | 250 · 249 · 257                     | 80      | Man at Arms, Guardian                                             |
| Pickaxe             | 1H    | Tool, Axe          | Chop        | 125 / 450 / 800                        | 40 (60) · 50 (70) · 35 (55)             | 154 · 151 · 175                     | 70      | Engineer                                                          |
| Pole Axe            | 2H    | Axe, Polearm       | Chop        | 350 / 500 / 850                        | 45 (60) · 50 (70) · 50 (70)             | 209 · 220 · 214                     | 70      | Officer                                                           |
| Polehammer          | 2H    | Hammer, Polearm    | Blunt       | 300 / 575 / 1000                       | 45 (60) · 50 (70) · 40 (60)             | 218 · 231 · 225                     | 100     | Poleman                                                           |
| Quarterstaff        | 2H    | Polearm            | Blunt       | 125 / 400 / 700                        | 35 (50) · 45 (60) · 30 (40)             | 165 · 249 · 204                     | 30      | Crusader, Poleman                                                 |
| Rapier              | 1H    | Sword              | Cut         | 120 / 425 / 750                        | 30 (50) · 35 (55) · 50 (70)             | 183 · 183 · 201                     | 55      | Man at Arms                                                       |
| Short Sword         | 1H    | Sword              | Cut         | 125 / 400 / 650                        | 35 (50) · 40 (55) · 40 (55)             | 175 · 170 · 195                     | 65      | Longbowman, Crossbowman, Ambusher, Poleman, Man at Arms, Guardian |
| Shovel              | 2H    | Tool               | Blunt       | 175 / 475 / 800                        | 30 (50) · 45 (65) · 45 (55)             | 163 · 161 · 153                     | 70      | Engineer                                                          |
| Sledgehammer        | 2H    | Hammer, Tool       | Blunt       | 200 / 525 / 900                        | 40 (60) · 50 (70) · 30 (45)             | 164 · 161 · 153                     | 70      | Engineer                                                          |
| Spear               | 2H    | Spear              | Cut         | 350 / 350 / 900                        | 40 (60) · 30 (50) · 50 (70)             | 284 · 242 · 288                     | 70      | Poleman                                                           |
| Sword               | 1H    | Sword              | Cut         | 150 / 425 / 750                        | 40 (60) · 50 (65) · 45 (60)             | 184 · 179 · 204                     | 70      | Man at Arms, Officer                                              |
| Throwing Axe        | 1H    | Axe                | Chop        | 150 / 400 / 800                        | 35 (55) · 40 (50) · 35 (45)             | 126 · 124 · 147                     | 60      | Skirmisher, Crusader                                              |
| Throwing Mallet     | 1H    | Hammer             | Blunt       | 200 / 400 / 800                        | 35 (55) · 40 (50) · 35 (45)             | 121 · 120 · 142                     | 50      | Devastator                                                        |
| Two Handed Hammer   | 2H    | Hammer             | Blunt       | 275 / 525 / 900                        | 40 (60) · 50 (70) · 35 (55)             | 204 · 195 · 195                     | 80      | Raider, Crusader                                                  |
| War Axe             | 2H    | Axe                | Chop        | 326 / 550 / 1000                       | 50 (70) · 60 (80) · 35 (55)             | 201 · 192 · 191                     | 90      | Officer                                                           |
| War Club            | 2H    | Club               | Blunt       | 200 / 500 / 800                        | 30 (50) · 45 (60) · 35 (45)             | 231 · 215 · 222                     | 65      | Devastator                                                        |
| Warhammer           | 1H    | Hammer             | Blunt       | 200 / 500 / 900                        | 45 (65) · 50 (70) · 30 (45)             | 155 · 149 · 176                     | 80      | Guardian                                                          |

Katars are listed as two-handed (a pair of punch daggers). Spears and the Lance replace the slash
with a low stab in the game.

## Ranged weapons, shields and throwables

- **Bows:** Bow, War Bow (Longbowman). **Crossbows:** Crossbow (Crossbowman), Heavy Crossbow. Their
  melee is a weak bash; the data's shot damage is not in these files.
- **Shields:** Light (Skirmisher), Medium (Man-at-Arms), Heavy (Guardian), plus the Pavise, a
  planted cover (Crossbowman). Shields cost far less stamina to block with than weapons.
- **Throwables:** Throwing Knife (40), Javelin (85 thrown), Throwing Axe (55), Throwing Mallet (45).
  Every melee weapon can also be thrown (the data gives a throw damage for each).

## What this means for Tiltyard

- **Already matching:** our Longsword, War Axe, Sword (with shield), Short Sword and Hatchet use
  these exact light timings and damage.
- **In the data, not used yet:** heavy-attack timings and damage per attack (we add a flat bonus),
  a combo time per attack (150 ms for the longsword), riposte windups, stamina damage per hit,
  stamina-damage negation, and turn limits per attack.
- **New mechanics these classes need:** damage types (cut, chop, blunt) with class armour
  multipliers; per-class health, speed and stamina; spears' low stab; shields of three sizes;
  throwing; class abilities (Sprint Charge, Leaping Strike, Tackle) and items.
