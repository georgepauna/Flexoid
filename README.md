# Flexoid

A flexible humanoid for your projects: one rigged, animated character in a hand-inked, comic-book style — heroic proportions, heavy outlines, hatched textures — whose body, face, clothes and gear are all generated from a small JSON description. Parts are real geometry, not texture swaps — boots, gloves, capes, hats, glasses, hair, tops and bottoms all have their own shapes, and all of them re-fit themselves to any body you dial in.

![Five presets, each three ways: Grower, Netrunner, Wizard, Trooper and Hauler, in three colourways, pristine, worn and torn, with a tool or a weapon in hand](docs/presets.png)

*Five of the presets, each three ways: another colourway, another wear level, another clip, something else in the hand. The sheet is `docs/presets.json`, rendered with `node scripts/shot.cjs docs/presets.json docs/presets.png`; the things held are the test props of `demo/props.ts`, not part of the library.*

It runs in three.js and exports standard **glTF / GLB** (skinned meshes, one skeleton, materials with inked textures, baked animations), so the same character works in Blender, Unity, Godot, Unreal, Babylon and the web.

```ts
import { Flexoid } from 'flexoid';

const hero = new Flexoid({
  body: { height: 1.84, shoulders: 1.1 },
  colors: { skin: '#d7a27e', hair: '#3a2618' },
  face: { stubble: 'heavy' },
  parts: { hair: 'short', top: 'jacket', bottom: 'jeans', boots: 'combat', glasses: 'aviator' },
});
scene.add(hero.object);
hero.play('Walk');
// every frame:
hero.update(deltaSeconds);
```

## What you get

- **Body** – life-size and heroic: broad shoulders, deep chest, tight waist, oversized hands, forearms and feet at the neutral sliders, hands modelled in one piece with knuckles, a ball of the thumb and fingernails that grow and take paint (`body.nails`, `colors.nails`), with 33 sliders for build, proportions, posture and face on top (and further than a person's for [a caricature](#ordinary-people)). Four words make ordinary people of it instead: an `age` (child, adult, elder), a `build` (slight, average, athletic, heavy, heroic), a `frame` (masculine, feminine) and `features` (ten kinds of face, from square to fine) set the sliders, the lines of the face, an elder's grey hair and bent back (see [Ordinary people](#ordinary-people)). Sculpted head with a modelled nose, lips, eye sockets, big readable eyes and ears; drawn muscles; hands with five jointed fingers. The body is one continuous skin: the trunk parts at the crotch into the legs and runs on down to the toes as a single surface, with a seat that has two cheeks and a fold under them (`body.seat` for how full: over 1 the cheeks round out and stand out higher up), a crease at the groin and a tendon at the heel; an arm is sewn into the trunk it comes out of, a hand into its forearm and a foot into its toes, vertex to vertex, so shoulders, hips, wrists, ankles and toes have no edge to open in any pose.
- **Skeleton** – 90 bones, 52 of them with Unity Humanoid names (`Hips`, `LeftUpperArm`, `RightIndexProximal` …), T-pose rest with identity rotations, +Y up, facing +Z, metres. Four extra `Cape` bones drive capes, two `Hem` bones carry the cloth of a long skirt, robe or coat below the knee, ten more lay the cloth of a skirt, a robe or an apron on thighs that are lifted under it and hang it plumb from the knees (`LAP_BONES`: a seat, a squat; every clip turns them, and they are still while a figure stands or walks), four keep the skin of a shoulder whole under an arm that is lifted and turned (`TURN_BONES`: `Deltoid` points where the arm points, `ArmTwist` has half of the arm's turn about its own length; the character sets them from the upper arm each frame, and every clip has them baked), seven helper bones carry what a hand moves on the body (a scabbard laid level for the draw), eleven more are what hangs by one end (`HANG_BONES`: a necklace and a tie, a pouch or a lantern at the belt, earrings, a ponytail), which gravity swings in every clip and keeps off the body, and a grip point in each hand (`LeftGrip`, `RightGrip`) takes whatever the character holds.
- **Parts** – 24 slots and 936 parts, each a swappable piece of geometry with its own colour channels. The catalogue covers six kinds of world: the stone age, the ancient world (Rome, Greece, the Nile and the villages north of them), historic and fantasy, the present day, science fiction, and the wasteland the core gear was made for.

  | Slot | Core | Stone age | Ancient world | Historic & fantasy | Present day | Sci-fi | Everyday |
  |---|---|---|---|---|---|---|---|
  | `hair` | buzz, balding, short, sidepart, undercut, quiff, spiky, flattop, bowl, pixie, curls, afro, mohawk, mullet, sidecut, tonsure, topknot, bun, chignon, spacebuns, puffs, ponytail, halfup, pigtails, braid, sidebraid, plaits, crownbraid, cornrows, locs, bob, long, ringlets, nilewig, beehive, wig, tousled, sideknot, sidelock, queue | – | – | – | – | – | – |
  | `beard` | moustache, goatee, full, long, chops | – | curledbeard, kingsbeard | plaited | – | – | – |
  | `hat` | shako, bicorne, bonnet, sunbonnet, pithhelmet, mobcap, cloche, kepi, boonie, cap, beanie, beret, tophat, bowler, cowboy, wizard, straw, campaignhat, flyingcap, crown, knight, viking, headband, party, catears, goggles, beasthelm | featherband, antlers, hidecap | laurel, nemes, galea, corinthian, pilos, cheekhelm, boarhelm, oakcrown, skincap, rollcap, conehelm, flutedcrown, leafdiadem, browcloth, warcrown, lotusband, bagkerchief, disccrown, gladiatorhelm, petasos, softcap | tricorn, turban, kerchief, coif, kettle, circlet, feathered, greathelm, liripipe, nasalhelm, morion, bascinet, sallet, wimple, pilgrimhat, jestercap, kabuto, kasa, zukin, keffiyeh, fez, sombrero, souwester, headwrap, veilturban, furcap, spectaclehelm, wolfhead, cornerhood, silkcap, lambhood, featherbonnet, flapcap, roachcrest, spikehelm, coincap, pointedcap, tallheaddress, plumehelm, herdhat, roundcap, quilthelm, beadcrown, plumeturban, studcap, tieredcrown, flowerwreath, crestedhelm, leafvisor, spinehelm, horns, chaperon, hennin, mitre, executionerhood, capotain, horsehairhat, flatbonnet, tallfurcap, grenadiercap, nurseveil | sidecap, sailorcap, hardhat, combat, fedora, pillbox, ushanka, bucket, headphones, bandana, motorcycle, giftcap, halo, mortarboard, beeveil, barwig, mascothead, ghosthood | marinehelmet, patrolhelm, spacehelmet, cyberhelm, pilot, commset, trooperhelmet, prospectorhelm, fincrest, ridgecrest, arenahelm, hivehelm | toque, scrubcap, steelhelmet, pothelmet, flatcap, minerscap, utilitycap, peaked, eyeshade, hazmathood, firehelmet, riothelmet, cyclehelmet, climbhelmet, weddingveil, custodianhelmet, judgewig, woundcap, cleanhood, ghilliehood, battinghelmet, hockeyhelmet, gridhelmet, snowhelmet, ridinghat, motohelmet, swimcap |
  | `glasses` | round, square, aviator, shades, visor, monocle, goggles, eyepatch | – | – | slitgoggles | nightvision, safety | cybervisor, hud, optics | divemask, swimgoggles |
  | `ears` | stud, hoop, drop, neuraljack, earspools | – | – | – | – | – | – |
  | `mask` | – | – | jackalmask | plague, veil, domino, faceguard | clownnose, surgical, bandit, respirator, gasmask, balaclava, weldmask, hockey, skullmask, sackmask | faceplate, rebreather, facevisor, cybermask, gillmask | fencingmask |
  | `top` | linecoat, tailcoat, empiredress, prairiedress, crinoline, bibshirt, tee, longsleeve, tank, crop, hoodie, jacket, vest, coat, duster, plate, robe, tunic, dress | hidetunic, hideshirt, furwrap | tunica, chiton, longchiton, peplos, toga, lorica, kalasiris, thorax, stola, linothorax, checkedtunic, tubedress, mailshirt, bandedtunic, seergown, fleecejerkin, tasseltunic, fringedshawl, scalecoat, flouncedgown, pleatedgown, linenshirt, leopardskin, bandcuirass, netdress, feltcoat, cottonarmour | gambeson, doublet, hauberk, peasant, smock, kimono, habit, kirtle, brigandine, witchdress, bandages, cotehardie, openshirt, buffcoat, motley, houppelande, dou, lamellar, shinobi, kurta, deel, changshan, thawb, kaftan, yelek, knotjacket, sari, wraprobe, embshirt, dirndl, breton, fringedshirt, widegown, crossrobe, haori, braidtunic, aprondress, paddedcoat, lapcoat, hidedress, warshirt, steptunic, pinneddress, mirrormail, coindress, yokedress, stripedgown, sheepcoat, ridingjacket, feltvest, stripsmock, charmshirt, quiltarmour, tiedcloth, courtcoat, studcoat, fandress, tiedjacket, barkwrap, fibrearmour, barkponcho, pinnedjacket, slashdoublet, farthingale, bellgown, cottoncoat, rivetcoat, fishersmock, cartridgecoat, furparka, panniergown, hussarjacket, redingote, bustledress, saloondress, argylevest, dufflecoat, varsityjacket, powersuit | fieldtunic, bushjacket, dresstunic, greatcoat, peacoat, sailorjumper, shirt, suit, parka, bomber, labcoat, flannel, hivis, clownsuit, scrapcuirass, ringcoat, tutu, giftcoat, skeletonsuit, zootcoat, tiedyetee, shelltop, leotard, discoshirt, beesuit, wrestlesinglet, refshirt, cheertop, mascotsuit, ghostsheet | officertunic, marinearmor, stealthsuit, tacvest, labtunic, envoyrobe, scoutarmor, medicarmor, corpsuit, lighthoodie, asymcoat, securityarmor, orderrobe, patroljacket, mercrig, pressuresuit, ensignjacket, admiralcoat, hardsuit, housegown, cultrobe, armhoodie, spacesuit, bodysuit, exo, cyberjacket, flightsuit, reclaimsuit, techfurs, patchcoat, trooperplates, machinerobe, cadettunic, tideskin, prospectorsuit, cryowraps, hivesuit | polo, rollneck, puffer, denim, chefcoat, blazer, blouse, sundress, surgeongown, raincoat, trenchcoat, cardigan, dressinggown, eveninggown, dinnerjacket, pyjamas, swimsuit, cassock, teadress, flapperdress, scrubs, jumpsuit, coverall, hazmat, dutyshirt, fieldjacket, turnout, tracktop, jersey, gi, singlet, hoopvest, wetsuit, cyclejersey, trailjacket, stripedshirt, camojacket, weddingdress, traincoat, judgerobe, openrobe, cleansuit, ghilliesuit, tennisdress, ballshirt, hockeysweater, gridjersey, anorak, fencingjacket |
  | `bottom` | briefs, shorts, jeans, cargo, skirt, longskirt, plate | hideskirt, hideleggings | shendyt, braccae, checkedtrousers, fleeceskirt, fringekilt, fieldcloth, starchedkilt, hipcloth | breeches, trousers, hitched, hose, kilt, loincloth, bandagelegs, hakama, salwar, dhoti, sarong, wrapper, boundtrousers, baggytrousers, flapleggings, bandskirt, shinbreeches, ridingtrousers, drawbreeches, fibreskirt, bunchtrousers, mirrorskirt, barkkilt, leafskirt, slashhose, stripkilt, plainstrousers, leathershorts, plusfours, tartantrousers | bellbottoms, slacks, joggers, overalls, skeletontights, pegtrousers, circleskirt, shellpants, cheerskirt, mascotlegs | eva, skinsuit, reclaimsuit, exolegs, techpants, troopergreaves, tidelegs, cryolegs, hivelegs | leggings, pencilskirt, chinos, pyjamabottoms, jumpsuit, coverall, hazmat, turnouttrousers, gipants, runshorts, hoopshorts, tights, stockings, wetsuit, cycleshorts, trailtrousers, stripedtrousers, camotrousers, cleansuit, ballpants, hockeypants, gridpants, snowtrousers, jodhpurs, waders |
  | `boots` | sneakers, ankle, tall, combat, cowboy, sandals, plate, fur, elf, pattens, digilegs | hideboots | calcei, hideshoes, heelsandals, lacedboots, reedsandals, strapsandals, openboots, pointedshoes | buckettops, buckled, clogs, lowshoes, wrapped, moccasins, clothshoes, flapshoes, highmoccasins, curlslippers, curlboots, feltboots, hidesandals, softboots, workedshoes, knobsandals, cordsandals, strawsandals, poulaines, highclogs, sealboots | oxfords, workboots, clownshoes, platforms, loafers, slippers, hightops, wellies, heels, flats, pointeshoes, mascotfeet | magboots, sabatons, runner | skiboots, skis, snowshoes, iceskates, fins, cuffedboots, flipflops |
  | `gloves` | short, long, gauntlets, fingerless, mittens, boxing, bracers, fourfingers | handwraps | cestus | hawkglove | work, tactical, latex, mascotpaws | cyberhand, eva, datagloves, powerfist | – |
  | `cape` | classic, highcape, capelet, tattered, scrimcloak, royal, woolcloak, hooded | skullmantle | mantle, pinnedcloak, checkedcloak, knottedcape | furcloak, shawl, poncho, wolfpelt, stonecloak, wovenblanket, stripedcloak, feltcloak, feathercloak, leafcloak, cope, pelisse, nursecape | gradgown | – | prayershawl |
  | `neck` | choker, scarf, tie, bowtie, stringtie, necklace, bandana | toothnecklace, shellbeads | usekh, sealstring, wingedpectoral | amulet, chain, jabot, gorget, torc, ruff, coralbeads, beadcollar, flowergarland, pearlshell, fallingband | dogtags, lanyard, shemagh, gaiter | techcollar, hoses | stethoscope, neckerchief |
  | `shoulders` | – | – | shoulderguard | pauldrons, mantle, epaulettes | pads, tire | rank, powerpads, launcher, drone, cowl | – |
  | `back` | backpack, quiver, wings, sword, shield | barkbag | longshield, lyre, wickershield, bulllyre, cowhideshield | bedroll, bow, staff, crossbow, lute, axe, furbale, packbasket, rugroll, horsefiddle, hideshield, gourdharp, bossshield, carvedpaddle, tail | rifle, messenger, scrip, skateboard, duffel, guitar, fairywings | courierbox, jetpack, tanks, breathingset, toolarms, powerpack, antenna, carbine | satchel, snowboard |
  | `belt` | utility, gunbelt, wrap, heavy, chain | – | chainbelt, broadgirdle, beadapron | sash, swordbelt, corset, obi, plaquebelt | toolbelt, dress | techbelt, bonetrophies | – |
  | `hip` | – | hidepouch | sickle, tabletpouch, hooksword | scabbard, dagger, daggers, hatchet, mace, pouches, sporran, potions, lantern, horn, seax, housekeys, beadbag, girdledagger, bowcase, gourdflask, punchdagger, wavydagger | holster, radio, canteen, tools, flashlight, fannypack, keys, wrench | blaster, cells, datapad, grenades | – |
  | `harness` | bandolier, straps, guard | – | – | baldric, cuirass, bonebreastplate, ridertabard, chestbraces | webbing, platecarrier, flakvest, tabard, suspenders, battlevest | core, exoframe, gravharness, trayrig, arenarig | apron, waistapron, smithapron, workvest, stabvest, starbadge, medals, climbharness, stripedapron, bodywarmer, motoarmour |
  | `arms` | wraps, bracer, spiked, pads, rig | bonebracelets, hidebands | manica, armlets, rosettebands | vambraces, armrings, bangles, tuskarmlet | watch, smartband, elbowpads, strawcuffs, glowbands | armband, wristcomp, exoarms, shieldgen | garters |
  | `legs` | kneepads, shinguards, thighrig, wraps, scavenger | – | anklets | greaves, chaps, anklebells, leafanklets | kneebraces, legwarmers | exostruts, thrusters | – |
  | `wear` | patched, stitched, taped, battered | – | – | – | – | – | – |
  | `falseleg` | pegleg, scrapleg, pylon, blade, cyberleg | – | – | – | – | – | – |
  | `falsehand` | hook, splithook, woodhand, ironhand, prosthand, cyberhand | – | – | – | – | – | – |
  | `aid` | cane, stick, crook, crutch, elbowcrutch | – | – | – | – | – | – |
  | `marks` | panels, joints, warpaint, growths | bodypaint | – | tusks | mimeface | glowtattoos | – |

  `mask` goes on the face, `shoulders` over the top, `hip` hangs from the belt (or brings a strap of its own). Gear (`belt`, `harness`, `arms`, `legs`, `shoulders`, `hip`) is strapped on over the clothes and measures what is worn under it, so any piece goes with any outfit; `wear` is the mending a hard life leaves behind (patches, stitches, tape), and where there is no cloth the same mends go on the skin. `falseleg`, `falsehand` and `aid` are for a limb that is missing and for leaning on: see *A limb missing*.

  The last column is everyday working dress: aprons, a flat cap and a utility cap, scrubs, a crew jumpsuit and a work coverall (each a top with legs to match), a vest of pockets.

  A part can be made **another way**, asked for by name: `{ id: 'shirt', variant: 'rolled' }` is the shirt with its sleeves rolled to the elbow, and `peasant` and `tunic` are made so too (the tunic's short sleeve is then a longer one, rolled); `{ id: 'tunica', variant: 'broad' }` has a senator's one broad stripe for its two narrow ones, and an `openshirt` can be `'tucked'` in at the belt. Colours, condition and the rest stay as they are, a name the part does not offer is dropped, and the other parts treat a rolled shirt as one with half sleeves: a watch sits on the skin and a long glove goes up to the roll. `listParts` and `describeCatalogue` say which parts have `variants`; the page shows them as "Made" on the slot's page. The roll is the first of them; a shirt worn `ragged` rolls its sleeves of itself, as it always did, and a sleeve torn off at `torn` has no roll.

  **Hairstyles have sliders of their own.** `{ id: 'long', shape: { length: 1.4, wave: 2, part: 0.6 } }` is the long hair, longer, wavier and parted to one side. Which a style has is what makes sense on it (`listParts('hair')`, `describeCatalogue` and the catalogue's text say so, with the ends of each):

  | Slider | From … to (as cut) | What it does |
  |---|---|---|
  | `length` | 0.5 … 1.6 (1) | how long it is; past the shoulders it lies on the chest and the back, over what is worn |
  | `volume` | 0.4 … 1.8 (1) | flat and thin to thick and full; the size of a bun, a puff or a plait |
  | `line` | -1 … 1 (0) | the hairline, low on the brow to well back |
  | `locks` | 0.6 … 1.6 (1) | many fine locks to a few broad ones |
  | `mess` | 0 … 2 (1) | combed smooth to just out of bed |
  | `wave` | 0 … 2.5 (1; `bob` 0) | straight to wavy; how wide the ringlets wind |
  | `part` | -1 … 1 (0) | where it is parted, or to which side it is combed |
  | `fringe` | 0.5 … 1.6 (1) | how far it comes down over the brow |
  | `tie` | -1 … 1 (0) | how high up it is tied |

  One left out stays as the style is cut, a value past its end is brought back to it, and hats, bands and straps sit on the hair as it then is. On the page they are under *Face*, *Hair*, *Shape*.

  **Earrings** are a slot of their own, `ears`: a `stud` (a stone in a round setting), a plain `hoop` and a `drop` (a stone hung under the lobe on a link), for `historic`, `modern` and `scifi`, and for the old Americas `earspools` (two discs of green stone, each as big as an eye, through a stretched lobe), with the metal on `main` and the stone on `stone`. They are worn in both ears, or in one: `{ id: 'hoop', variant: 'left' }` (the character's own left) or `'right'`. They hang from the lobe of whatever ear the sliders give (`earSize`, `earPoint`) and are one size on all of them, nothing is drawn under a helm or a hood that covers the ears, at `torn` the stone is gone from its setting, and a hoop and a drop swing in the lobe. People drawn by chance wear them from a stream of draws of their own, so every seed still gives who it gave: women more than men, gentry and performers most, a man as often in one ear as in two, and each only what somebody of that walk of life would wear. In a game build see `smallest`, below. The fifth part of the slot is not a jewel: `neuraljack` (`scifi`), a socket seated in the ear with a lit ring and a lead; people drawn by chance get the jewels only (the tag `jewel`).

  **Skin marks** are a slot too, `marks`: what is on the skin itself. `panels` (`scifi`) draws the seams of a made body, a line round every joint, down the breastbone and the back, across the belly, and from under each eye to the jaw: with a pale or a grey skin it is an android. `joints` (`scifi`) is the same body with its shells stopped short of the joints: a dark ribbed sleeve (`joint`) shows at the elbows, the wrists, the knees, the ankles and round the waist. `warpaint` (`prehistoric`, `ancient`, `historic`, `wasteland`) is two bars across each cheek, one down the brow, two bands round each upper arm and two slashes on each side of the chest, in one colour (`main`). They all lie on the bare skin, over its muscle, and stop where the clothes begin: a line that runs in under a hem ends there, and a patch that would be half covered is left out. People drawn by chance do not get them.

  Every part says **where it belongs**: its eras (`medieval`, `sail`, `modern` … ten of them), the culture whose dress it is (`europe`, `eastasia`, `frontier` … twelve; none for what anyone wears) and, for a wizard's hat or a mummy's bandages, the genre it is only found in (`fantasy`, `horror`); and the **walks of life** that wear it (`labourer`, `townsfolk`, `learned`, `gentry`, `guard`, `rogue`, `traveller`, `performer`). A **world** names a few of these together (`norse`, `sail`, `frontier`, `gothic` … twenty-three). `listParts(slot, { world: 'sail' })` narrows the catalogue to one, `randomConfig(seed, { world: 'sail' })` dresses a random character from it, and `randomConfig(seed, { world: 'sail', walk: 'guard' })` draws one of that world's ordinary people. The six **themes** the library began with (`prehistoric`, `ancient`, `historic`, `modern`, `scifi`, `wasteland`) are still taken wherever a world is; see [Worlds](#worlds).

- **Look** – inked and hand-painted, after the comic-book games: flat colour brushed on in visible washes, black pen hatching, and shading that is painted rather than lit. Every mesh carries baked vertex colours (`COLOR_0` in the export): creases, the undersides of forms and the contact shadows between pieces (under the chin, inside a collar, beneath a belt or a pauldron) are darkened and cooled, so the figure keeps its drawn look under flat lighting in any engine. One small tiling texture per material kind (cloth, denim, knit, leather, metal, skin, hair …) is generated in code and shared between parts. The face has its own painted texture with brush-pen lines: heavy lashes, solid brows, the nose and its wing, lips, optional beard shadow, and as much cheekbone, frown and furrow as `face.lines` asks for. Colours stay plain material colours, so recolouring is instant. Light it flat: a bright environment and a weak key light suit it better than a strong sun. `InkRenderer` adds the outlines on screen (see below).
- **Presets** – 59 ready-made characters in `PRESETS`, listed by world in `PRESET_GROUPS`:
  - wasteland: `Outlaw`, `Scrapper`, `Bruiser`, `Gunslinger`, `Mechanic`, `Nomad`
  - present day: `Street`, `Biker`, `Detective`, `Athlete`, `Hiker`, `Boxer`, `Cowboy`, `Office Worker`, `Agent`, `Builder`, `Operator`, `Scientist`, `Survivor`, `Farmhand`, `Courier`, `Marauder`, `Rider`
  - historic and fantasy: `Adventurer`, `Wizard`, `Knight`, `Royal`, `Viking`, `Ranger`, `Orc`, `Woodsman`, `Footman`, `Duelist`, `Reaver`, `PlagueDoctor`, `Caravaneer`
  - sci-fi: `Astronaut`, `Trooper`, `Netrunner`, `Pilot`, `Cyborg`, `Salvager`

  Fifty of them are the people who keep a place running (`EVERYDAY_PRESETS`, each with its world, walk of life and a line about it; `PRESET_GROUPS[i].everyday`): `Banker`, `Miller`, `Pitman`, `Farmer`, `Smith`, `Innkeeper`, `Carter`; `Technician`, `Tender`, `Medic`, `Clerk`, `Hauler`; `Shopkeeper`, `Doctor`, `Nurse`, `Driver`, `Schoolkid`, `Pensioner`, `Cook`, `Baker`, `Waiter`, `Watchman`, `Commuter`, `Jogger`, `Forester`, `Aviator`, `Riotguard`, `Constable`, `Firefighter`, `Paramedic`, `Soldier`, `Footballer`, `Blackbelt`, `Coach`, `Bosun`, `Rating`, `Conscript`, `Sentry`; `Trader`, `Grower`; `Potter`, `Matron`, `Philosopher`, `Weaver`; `Knapper`, `Forager`.

  `randomConfig(seed)` makes more.
- **Animations** – 739 clips, enough to cover most kinds of game: standing about, eight-way movement and turning, traversal (jump, roll, crawl, swim, ledges, ladders), conversation, feelings, handling things, a hand into a pocket, a pouch or a bag and out with what was in it, tool work, the work of a kitchen, a broom and a desk, melee from guard to knockdown and back up, drawing a sword, an axe, a mace, one dagger or two, a staff, a shield, a crossbow or a pistol and putting it away, going about with a weapon out, a canteen, a flashlight or a radio lifted off the belt and hung back, a datapad slid out of its sleeve onto the open hand, a pail, a basket or a lantern carried hanging from one hand, a sack over a shoulder, a spyglass put to the eye, a gauge held up and read, a swig from a bottle, and pistols, rifles, bows and spells (the list is under [Animations](#animations)). They are exaggerated on purpose, authored procedurally with leg and arm IK and baked per character, so feet stay planted and hands land on the chin, the knee or the floor whatever the proportions. Each clip lists its moments for a game to hang things on: every footfall, the instant a blow lands or a shot goes off, the hand closing on the thing (see [Moments in a clip](#moments-in-a-clip)). The clips that sit say what on, and where each body's seat, back, feet and hands are, for the game's chair, wheel or mount (see [Somewhere to sit](#somewhere-to-sit)). A wave, a phone call or a nod can be laid over a walk or a run (see [A gesture over a gait](#a-gesture-over-a-gait)). Capes swing with the motion; fingers relax, point and make fists.
- **A face that moves** – 166 expressions by name (`grin`, `wry`, `evasive`, `grief`, `resolve`, `stunned` …), eyes that glance about and can be kept on a point, blinks, and a mouth with teeth and a tongue in it that talks, by twenty-two shapes on the head (a brow cocked, a smirk, a wink, bared teeth and blown-out cheeks among them) and irises that turn. The body can go with the face: `f.express('ashamed', { body: true })` bows the head, `'startled'` starts back (see [Body language](#body-language)). Every clip says what its face does while it plays: a punch grits its teeth as it lands, a walk looks about and whistles, a sleeper's mouth falls open. Touch `f.expression` once and the character acts; on the page under *Face*, *Expression*, and in an exported file all the same (see [A face that moves](#a-face-that-moves)).
- **Export** – `.glb` with meshes, skeleton, textures, tangents, the animation clips you pick (all of them by default) and, if you ask, the face shapes.
- **A build for games** – the same character as one mesh with one texture, at four levels of detail: from the full build baked whole for close-ups down to 2,500 triangles for a crowd, what clothes cover left out, and clips that can be shared between bodies: see [For games](#for-games-one-mesh-one-texture).

## Try it

```bash
npm install
```

```bash
npm run dev
```

Opens the **Flexoid page**, with everything the library has: on a phone held upright, on its side, on a desk and on a handheld with a pad. The figure stays in view while you choose.

- **People**: *Who* (442 of them, or *Surprise me*), *Body*, *Face*, *Wear* (every part by slot, its colours, how it is made and how worn it is) and *Move* (the clips with the faces and the things they were drawn with, a gesture over a walk, something else in the hands, any speed). Two characters are kept, A and B, each with undo.
- **Animals**: 83 of them in 753 breeds, their shape, coat, things to wear and clips.
- **Play**: a test world to walk whoever you made through (a treadmill, a fan, a swinging ball and bars that knock them down, stairs, a ladder, ledges, a crate to push, and others to walk into); A and B face to face, their clips on one clock and the distance between their hands measured; and six short scenes, each played by its own cast in its own set and filmed shot by shot.

The three buttons at the top right **find** anything by its name, **save and load** (a GLB of the full build or any level of the game build with the clips you want, or the character's description as JSON to copy, change and paste) and set the **display**: the four styles and the dial between them, the ground behind, ink lines, a hologram, the build.

A project that keeps its people in one file can tune them all here. **Save and load**, *A cast*, opens such a file, from disk or pasted: `{ "people": [ { "name": "ana", "preset": "Mechanic", "mood": "focus", "with": { … } } ] }`, where a person is a preset by name with `with` laid over it (an object goes over an object key by key, anything else takes the place of what was there, `null` takes a key away) and `mood` is the expression they rest in; or a plain map of a name to a whole config. They are then at the top of *Who*: pick one, change them with everything there is (another person from the list is then the one they are like), and save the file again. Whoever was not changed is in it byte for byte, whoever was is their preset and the least `with` that makes them again, and whatever else the file holds stays. The file is kept in the browser's own storage until the cast is closed, and goes nowhere else.

`npm run build:preview` writes the page as static files to `dist-preview/`. `android/` wraps it as an app that fetches the latest build when it starts and takes a pad and a second screen: see [development](docs/DEVELOPMENT.md#the-page).

## Use it in three.js

```ts
import { Flexoid, PRESETS, randomConfig, exportGLB } from 'flexoid';

const f = new Flexoid(PRESETS.Biker);        // or randomConfig(seed), or your own config
f.setPart('hat', 'beanie');                  // swap a part
f.setPart('cape', null);                     // take one off
f.setPartColor('top', 'main', '#5a2a2a');    // recolour one channel
f.setBody({ height: 1.9, belly: 0.4 });      // reshape; every worn part re-fits
f.setColor('skin', '#96603f');
f.setFace({ mouth: 'smile', stubble: 'light' });
f.play('Run', { fade: 0.25 });

const json = f.toJSON();                     // the whole character, as plain JSON
const glb = await exportGLB(f);              // ArrayBuffer
```

Changes are live. A change draws again only the pieces it touches: the rest of the meshes, the skeleton and the clip playing stay as they are, and the shadows the pieces cast on each other are laid again over all of them. On a fully geared character a colour costs nothing, a hat or a belt 20–50 ms, gloves or boots 50–120 ms, a coat 0.2–0.3 s (everything strapped over it moves with it), and the body sliders or the condition of the whole outfit, which touch everything, 0.3–0.4 s.

### Animations

| Group | Clips |
| --- | --- |
| Basics | `Idle` `Sit` `SitDown` `StandUp` `Crouch` `Kneel` `KneelBoth` `Squat` `SitKnees` `SitFloorCross` `Hide` `Wake` `Sleep` `Lie` `SitGround` `Lean` `ArmsCrossed` `HandsOnHips` `Wait` `CheckWatch` `Stand` `StandEasy` `HandsClasped` `AtEase` `Captive` `Cuffed` `WarmHands` `Attention` `PresentArms` `Stretch` `Meditate` (and `TPose`) `Stasis` `Levitate` `SitCold` `SitBedside` `PlayGround` |
| Move | `WeakWalk` `HurtWalk` `Amble` `Saunter` `Walk` `Stride` `Jog` `Run` `Dash` `Sprint` `Bounding` `Soaring` `FleeRun` `Sneak` `WalkBack` `StrafeLeft` `StrafeRight` `PaceAheadLeft` `PaceAheadRight` `PaceLeft` `PaceRight` `PaceBackLeft` `PaceBackRight` `PaceBack` `JogAheadLeft` `JogAheadRight` `JogLeft` `JogRight` `JogBackLeft` `JogBackRight` `JogBack` `RunAheadLeft` `RunAheadRight` `RunLeft` `RunRight` `RunBackLeft` `RunBackRight` `RunBack` `TurnLeft` `TurnRight` `Push` `Pull` `Carry` `Limp` `Shamble` `March` `Barrow` `Wade` `Balance` `Stroll` `Wounded` `Skip` `Drunk` `Drag` `DownDrag` `Plough` `BearStretcher` `MagWalk` `SkipRope` `StarvedWalk` `StarvedRun` `WalkLaden` |
| Traverse | `Jump` `JumpHigh` `Hop` `HopHigh` `Leap` `LeapHigh` `Bound` `BoundHigh` `Soar` `SoarHigh` `Fall` `Land` `Dodge` `DodgeBack` `DodgeLeft` `DodgeRight` `DodgeBackLeft` `DodgeBackRight` `DodgeAheadLeft` `DodgeAheadRight` `DodgeRoll` `Roll` `Slide` `Vault` `Flip` `Crawl` `Climb` `ClimbRope` `Rappel` `ZipLine` `Parachute` `Hang` `Mantle` `ClimbUp` `Mount` `Dismount` `Dive` `Swim` `Tread` `Fly` `Ski` `Skate` `Float` `PushOff` `JetHover` `JetDash` |
| Talk | `Wave` `Greet` `Kowtow` `Toast` `Bless` `Bow` `Talk` `TalkLow` `TalkClasped` `Listen` `Nod` `ShakeHead` `Shrug` `Point` `Clap` `Salute` `ThumbsUp` `Beckon` `Halt` `Handshake` `HighFive` `Phone` `Argue` `Comfort` `Hug` `Whisper` `Count` `Curtsy` `BowDeep` `HandOnHeart` `FistSalute` `CountFingers` `Text` `Whistle` `Haggle` `Lecture` `Preach` `Announce` `Auction` `OpenHand` `ClaspArm` `SweepBow` `TipHat` `FistBump` `FlickSalute` |
| Feel | `HungryIdle` `Dance` `Waltz` `WaltzFollow` `RingDance` `FolkDance` `Sing` `Jeer` `Cheer` `Think` `LookAround` `Laugh` `Sad` `Angry` `Startled` `Cry` `Facepalm` `Yawn` `Scared` `Shiver` `Tired` `Flex` `Taunt` `Defeat` `HandsUp` `Pray` `TellBeads` `Shout` `Faint` `Sneeze` `Cough` `FanSelf` `MimeWall` `StarvedReturn` `StarvedDazed` `StandGrave` `LieSick` `LastBreath` |
| Act | `KneesUp` `HandUpGive` `HandUpTake` `BannerShoulder` `BannerSet` `BannerTake` `BandageArmReady` `BandageArmHold` `BandageArmEnd` `BandageSideReady` `BandageSideHold` `BandageSideEnd` `BandageThighReady` `BandageThighHold` `BandageThighEnd` `TendHold` `StitchHold` `TendStandHold` `LieStill` `HoldStill` `MendReady` `MendHold` `MendEnd` `MendStandReady` `MendStandHold` `MendStandEnd` `PickUp` `Lift` `Interact` `SearchBody` `Cuff` `Dragged` `BindHands` `WaveFlag` `BearStandard` `RollDice` `CarryTray` `BlowHorn` `BlowWhistle` `PlayPipe` `Drum` `Fiddle` `PlayLute` `Smoke` `Conduct` `Photograph` `Pet` `Lead` `ThrowHook` `Deal` `Knock` `OpenDoor` `Peek` `PressButton` `Swipe` `PullLever` `ShowPapers` `Give` `Take` `Drink` `Swig` `Pour` `PourJug` `PourOut` `OfferCup` `Spyglass` `ReadGauge` `Examine` `Inject` `Binoculars` `ReadCompass` `Throw` `Eat` `Read` `ReadMap` `Type` `Catch` `Bat` `Search` `Drive` `DriveCart` `Ride` `RidePillion` `Cycle` `Dribble` `Juggle` `Curl` `Dress` `GlovesOff` `HoldTorch` `RaiseLantern` `Umbrella` `Strum` `HoldItem` `PocketTake` `PocketPut` `BackPocketTake` `BackPocketPut` `BreastPocketTake` `BreastPocketPut` `CoatPocketTake` `CoatPocketPut` `PouchTake` `PouchPut` `BagTake` `BagPut` `PackTake` `PackPut` `BeltTake` `BeltPut` `SlateTake` `SlatePut` `CarryHung` `CarryBody` `CarriedBody` `CarryCrook` `SetDownPail` `TakeUpPail` `CarryShoulder` `CarryArms` `ShoulderSack` `SetDownSack` `TugSack` `Wash` `TieBoot` `KickBall` `ReviveGive` `ReviveTake` `HelpUpGive` `HelpUpTake` `HelpUpTakeFront` `HelpUpTakeSide` `SwapCell` `SetBeacon` `Comb` `Shave` `RingBell` `Cradle` `Stamp` `SipTea` `Falcon` `Steer` `SwingCenser` `CastLots` `Shake` `HoldRegalia` `Serve` `Swing` `PressBar` `PlayTrumpet` `PlayPanpipes` `Game` `Protest` `PlantFlag` `Teleport` `Console` `Hack` `Signal` `Plunge` `FlyKite` `PlayBagpipes` `PlayAccordion` `Dowse` `StarvedEatDown` `StarvedEat` `StarvedEatUp` `SitLap` `OnArm` `HoldChild` `InArms` `BearInArms` `BorneByTwo` `BearShoulders` `BearLegs` `LeanOn` `PropUp` `BearPole` `TakeSlow` `EatHungry` |
| Work | `ChopReady` `ChopEnd` `MineReady` `MineEnd` `GatherReady` `GatherEnd` `SkinReady` `Skin` `SkinEnd` `Chop` `ChopLog` `Mine` `Dig` `Hammer` `Chisel` `Fish` `Gather` `Water` `Spray` `StrikeLight` `Repair` `Stir` `Knead` `Grind` `Weigh` `ScrubFloor` `PickFruit` `Feed` `Slice` `Sweep` `Hoe` `Mow` `Reap` `Sow` `Plant` `Saw` `Paddle` `Haul` `Paint` `Weld` `Fry` `RollDough` `Forge` `Sew` `Row` `Wring` `Chainsaw` `Drill` `Jackhammer` `Thresh` `Lay` `Snip` `Pump` `Milk` `HangWash` `Measure` `Pitch` `Hose` `Lasso` `CastNet` `Wipe` `Write` `TakeNotes` `Lever` `Prune` `Fold` `Shear` `Iron` `Spin` `Knit` `PaintPicture` `GrindQuern` `WashClothes` `Dust` `Churn` `Winnow` `Bore` `Plane` `File` `Weave` `ThrowPot` `Pan` `SetTrap` `SetSnare` `Pole` `Drip` `Peer` `ChalkUp` `Blow` `ListenChest` `PickLitter` `BlowLeaves` `LowerRope` `PileStone` |
| Fight | `KneelArmedReady` `KneelArmedHold` `KneelArmedEnd` `Fainted` `FaintWalk` `RiseWeak` `WeakStand` `HurtStand` `HoldStiff` `HoldSide` `Attack` `Guard` `Punch` `Kick` `Uppercut` `Roundhouse` `Slash` `Stab` `Lunge` `DrawCut` `Smash` `GreatSlash` `Crack` `Block` `Parry` `CutAcross` `CutBack` `CutDown` `HewAcross` `HewBack` `HewDown` `StaffSweep` `StaffButt` `StaffDown` `BladeParry` `Riposte` `ReverseStab` `BackStab` `TwinCut` `CutQuick` `HewQuick` `StaffQuick` `StabQuick` `PunchQuick` `Lob` `CarryBlade` `CarryReversed` `CarryShield` `CarryStaff` `CarryGreat` `RaiseShield` `BraceShield` `PlantShield` `TakeUpShield` `ShieldGuard` `ShieldBlock` `ShieldBash` `SpearGuard` `SpearThrust` `StaffStrike` `Duck` `Shove` `Tackle` `SmashReady` `SmashHold` `SmashStrike` `GreatSlashReady` `GreatSlashHold` `GreatSlashStrike` `LungeReady` `LungeHold` `LungeStrike` `SpearThrustReady` `SpearThrustHold` `SpearThrustStrike` `ShieldBashReady` `ShieldBashHold` `ShieldBashStrike` `TackleReady` `TackleHold` `TackleStrike` `ThrowReady` `ThrowHold` `ThrowStrike` `Yield` `YieldHold` `YieldHard` `YieldAfraid` `YieldBound` `YieldKept` `YieldRise` `FleeCaught` `StarvedIdle` `StarvedGrab` `StarvedGrabReady` `StarvedGrabHold` `StarvedGrabStrike` `StarvedBite` `StarvedBiteReady` `StarvedBiteHold` `StarvedBiteStrike` `Hit` `HitHead` `HitGut` `HitBehind` `HitSide` `Rooted` `Dazed` `WoundedStand` `KnockedBack` `PulledIn` `Stagger` `Stumble` `StaggerSide` `Stunned` `Knockdown` `KnockdownFront` `KnockdownSide` `Fallen` `FallenFront` `FallenSide` `GetUp` `GetUpFront` `GetUpSide` `Die` `Slain` `DrawSword` `SheatheSword` `DrawDagger` `SheatheDagger` `DrawDaggers` `SheatheDaggers` `DrawAxe` `StowAxe` `DrawShield` `StowShield` `DrawStaff` `StowStaff` `DrawBack` `SheatheBack` `KickDoor` `DownFall` `DownRise` `Couch` |
| Ranged | `Cast` `CastFails` `CastStaffFails` `CastReady` `CastHold` `CastRelease` `CastHighReady` `CastHighHold` `CastHighRelease` `CastStaffReady` `CastStaffHold` `CastStaffRelease` `CastBroken` `CastGroundReady` `CastGroundHold` `CastGroundRelease` `ChargeLow` `ChargeMid` `ChargeFull` `ChargeRelease` `WardReady` `WardHold` `WardEnd` `ThrowSpear` `Sling` `SlingQuick` `BlowDart` `WandCast` `Channel` `Summon` `CastQuick` `BurstQuick` `ChannelQuick` `Shoot` `ShootReady` `ShootHold` `ShootStrike` `AimPistol` `FirePistol` `AimRifle` `AimKneel` `AimProne` `DropProne` `RiseProne` `FireRifle` `FireKneel` `FireProne` `Rack` `Reload` `Span` `Ramrod` `ReloadPistol` `DrawPistol` `HolsterPistol` `CarryCrossbow` `AimCrossbow` `ShootCrossbow` `AimBehind` `ShootBehind` `DrawCrossbow` `StowCrossbow` `AimGun` `FireGun` `LeanLeft` `LeanRight` `BlindFire` `ThrowGun` `RadioGun` `PlantCharge` `DownAim` `DownFire` `Scry` `Atlatl` `ShoulderFire` |
| View | `ViewIdle` `ViewRaise` `ViewLower` `ViewAim` `ViewUnaim` `ViewFire` `ViewFireAim` `ViewRack` `ViewRackAim` `ViewReload` `ViewReloadEmpty` `ViewShellIn` `ViewShell` `ViewShellOut` `ViewSprintIn` `ViewSprint` `ViewSprintOut` `ViewMelee` `ViewThrow` `ViewInject` `ViewPlant` (one's own hands, for [a camera at the eyes](#ones-own-arms)) |

```ts
import { Flexoid, CLIP_INFO, CLIP_GROUPS } from 'flexoid';

Flexoid.animations;            // every clip name
CLIP_INFO.Sneak;               // { label, group: 'Move', duration, loop: true, speed: 0.63 }
CLIP_INFO.StrafeLeft;          // { …, speed: 0.77, heading: 90 }
f.play('PickUp', { fade: 0.2 });
await exportGLB(f, { animations: ['Idle', 'Walk', 'Run', 'Talk', 'PickUp'] });   // only the ones you need
```

Every clip plays on the spot, and `CLIP_INFO` says how the character should travel while it does, so that the feet do not slide. All distances are for a 1.75 m figure; scale them with the character's height.

| Field | Meaning | Clips |
| --- | --- | --- |
| `speed` | Move the character at this many metres a second while the clip plays. | the gaits, the dodges, and `Roll` `Slide` `Vault` `Crawl` `Swim` `Fly` `Ride` |
| `heading` | Direction of that travel, in degrees from straight ahead: 90 is the character's left, 180 backwards. | `StrafeLeft` `StrafeRight` `WalkBack` `Pull` `DodgeBack`, and `Pace…`, `Jog…`, `Run…` with `AheadLeft` to `Back` |
| `travels` | The clip goes at that speed for this many seconds from its beginning, and then stays where it is. Without it: for as long as it plays. | the eight dodges (`DodgeBack` … `DodgeRoll`), `KnockedBack`, `PulledIn` |
| `turn` | Turn the character by this many degrees, evenly, over the clip (positive is to its left). | `TurnLeft` `TurnRight` |
| `ends` | Where the clip leaves the body, `[left, up, forward]` in metres: move the character there when it finishes. | `Mantle` `HelpUpTakeFront` |
| `holds` | A one-shot that does not come back to standing; it stays in its last pose. | `Die` `Knockdown` `Defeat` `Slain` |
| `loops` | From when to when a one-shot can go round again, in seconds, for something that lasts as long as the game says: at the second, play it again from the first (`{ at: loops[0], fade: 0 }`). | `HelpUpGive` and the three it helps |
| `with` | For one half of an act of two, begun in the same frame: each clip the other may play, and where they stand seen from this one, `{ clip, left, ahead, yaw }`, in metres and degrees (positive is to its left). | `HelpUpGive` `HelpUpTake` `ReviveGive` `ReviveTake` |

Looping clips loop cleanly. One-shots start and end standing, with three kinds of exception: the ones that `holds`, those that begin on the ground, where a fall ended (`GetUp` flat on the back as `Knockdown` and `Die` leave it, `GetUpFront` on the front, `GetUpSide` on the side, and the three that are helped up), and the pieces of a longer move: `Fall` is an airborne loop to play between `Jump` and `Land`, `Hang` a loop on a ledge that `Mantle` climbs up from, `Punch`, `Uppercut` and `Parry` start and end in `Guard`, the `Aim…` loops are what `Fire…` and `Reload` start and end in, and a draw ends in the pose its weapon is used from, where putting it away starts (`CLIP_INFO.DrawSword.into` and `CLIP_INFO.SheatheSword.from` are both `'Guard'`; see [Things kept on the body](#things-kept-on-the-body)). In the same way every take from a pocket ends in `HoldItem`, the thing held before the belly with the eyes on it, and every put starts there. `Climb` is a ladder climb in place. `FireRifle` is one round and loops, so hold it for a burst.

`Idle` is a hero's stance: one hip out, arms held off the body. A town full of it looks like a casting call, so people who only stand about have three quieter ways to do it: `Stand` (both feet under the hips, arms hanging), `StandEasy` (the weight on the left leg, where `Idle` has it on the right) and `HandsClasped` (one hand over the other, low in front). They breathe and look about and move nothing else, and beside them there are `ArmsCrossed`, `HandsOnHips`, `Wait` and `Lean`. Give a crowd a mix of them, and start each person somewhere else in the loop so that they do not breathe in step:

```ts
const stand = (['Stand', 'StandEasy', 'HandsClasped', 'ArmsCrossed'] as const)[i % 4];
f.play(stand).time = Math.random() * CLIP_INFO[stand].duration;
```

`Talk` talks with a hand up at the shoulder, which is in the edge of the picture when a camera is on the face. Two quieter ones keep both hands under the chest all the way round: `TalkLow` (one hand turning palm up at the waist, the other before the belt) and `TalkClasped` (the hands in each other before the belt, opening on a point made). `Listen` is who they are said to: the weight on the left leg, one hand over the other, the head a little on one side, and a nod now and then. All three loop and are gestures of both arms and the head, with the hands held where a lap leaves them room, so they lie over `Sit` as they do over a stance:

```ts
f.play('Sit');
f.gesture('TalkLow');                 // talking from a chair, the hands over the lap
```

`Lie` is `Sleep` awake: on the back with the eyes open and the head straight on its pillow, for one who is ill or resting and is talked with.

The clips are posed for what they hold: tools, weapons, phones, steering wheels and mounts are yours to attach, and they fit. Two hundred and eighty things (a broom, a pen, a book, a cup, a spade, a kettle, a pail, a basket, a lantern, a sack, a datapad, a cooking pot, a hand telescope, a bottle, an axe, a pickaxe, a fishing rod, a watering can, a sword, a club, a maul, a pistol, a rifle, a phone, a loaf, an apple, a ball…) come with the library, drawn the way the figures are. [Things in hands](#things-in-hands) has the grip points, what each clip holds and the props.

`Stir`, `Slice`, `Sweep`, `Wipe`, `Lever` and `Prune` are done at things that have a size of their own: a pot on a stove, a board on a table, a table top, the floor under a broom, the edge of a lid with the claw of a bar under it, two shoots of a hedge. A table is as high for a small cook as for a tall one, so these six are posed in metres where every other clip grows with the body, and `CLIP_INFO[name].world` says where the thing is:

```ts
CLIP_INFO.Stir.world;    // [{ thing: 'pot, 26 cm across: the middle of its rim', at: [0, 0.95, 0.42] }, { thing: 'the handle of the pot, at its rim', at: [0.18, 0.945, 0.42] }]
CLIP_INFO.Sweep.world;   // [{ thing: 'floor: where a stroke of the broom begins', at: [0.42, 0, 0.52] }, { thing: 'floor: where it ends', at: [-0.05, 0, 0.36] }]
CLIP_INFO.Drill.world;   // [{ thing: 'wall, post or door: where the bit goes in', at: [-0.12, 1.265, 0.5] }]; `Chainsaw` says where its log is cut the same way
```

`at` is to the left, up and ahead of the spot the figure stands on, in metres, and it is the same for every body: a child reaches up to the pot and a tall man bends his back and his knees to it, and either has the hand on its handle to a few millimetres. The tools have a size too, said in `hands`: the bowl of the spoon is 23 cm from the fist, the head of the broom 1.17 m down the stick from the upper one. A clip baked for the other hand has `at[0]` the other way round. `Write` sits at a desk that is as big as its chair, and both as who sits there ([Somewhere to sit](#somewhere-to-sit)); `TakeNotes` stands, with a board lying on the left hand and a pen in the right, and goes over a walk as well.

`Lever` bears down twice on a bar of 72 cm whose claw stays where `CLIP_INFO.Lever.world` says the edge is (`[0.36, 0.55, 0.42]`: a crate lid, a hatch, a stuck door's edge), the second time with the whole weight, and its `strike` mark is the moment the thing gives. `Prune` cuts two shoots that stick out of a hedge, a bush or a trained tree toward the figure, rising a little to their tips (they lie along `[0, -0.25, 0.97]` into the plant): the left hand takes each by its end, the shears in the right come up onto it 7.5 cm behind that hand, at `CLIP_INFO.Prune.world` (`[0.06, 1.04, 0.43]`, then `[-0.03, 1.18, 0.43]`), and close at a `strike` mark; the cutting goes with the left hand, which lets it fall to the side at a `release` mark. Nothing of the plant is nearer than its cuts, so put the hedge behind them. Four more are posed to a thing that is in the hands and has its size: `Dig` to a spade of a metre (a child holds it flatter and digs a little further out, a tall man bends to it; the point of the blade is a metre out along the right grip's +Z, 14 to 17 cm in the ground when it is driven), and `Pour` to a kettle whose spout comes over the cup in the other hand (its `launch` mark is the water beginning to run, which it does for about a second and a half), and `CarryHung` to a pail that is as wide for a child as for a tall man: the fist is held about 15 cm out past the side of the thigh on every body, so that the pail hangs clear of the leg, and `Spyglass` to a telescope whose eyepiece is 16 cm from the fist for a child as for a tall man, and has to end just before the eye. They have no place in the world to name, and say `CLIP_INFO[name].sized` instead; like the six, they are baked for each body.

A clip is a function that poses the figure at a time: hips, spine, head, arms by angle, feet by position (the legs are solved), fingers by curl. A hand can also be sent to a point in the frame of the chest, head, hips, body or the floor with `pose.reach('R', { at: [x, y, z], space: 'head' })`, and the arm is solved to put the wrist there, or with `point: 'grip'` the grip point, or with `point: 'pinch'` and a `tip` the end of what two fingers hold. A foot that leaves the ground for good (a kick, a swim stroke, a crawl) is marked `free`, so it turns with its own ankle instead of being held flat to the floor. The clips are in `src/anim`: `clips.ts` (the basics and the bake), `story.ts` (adventure and conversation), `moves.ts` (locomotion and traversal), `social.ts` (gestures, feelings, everyday and tool work), `chores.ts` (cooking, cleaning and writing) and `combat.ts` (melee and ranged). They are the place to read how the built-in ones are made and to add your own.

Clips are sampled at 30 frames a second and then thinned: a key is dropped when a player interpolating between its neighbours would land within a tenth of a degree of it. `bakeClip(name, rig, 0)` keeps every frame, and a larger number makes smaller files.

`three` is a peer dependency (r170 or newer). The character is a `THREE.Group` (`f.object`) containing one `SkinnedMesh` per material channel, named `<slot>_<channel>` (`body_skin`, `hat_main`, `boots_sole` …), all bound to one skeleton (`f.skeleton`, `f.bones.Head` …).

### Things in hands

A figure is built with empty hands: tools, weapons, cups and phones are yours, or one of the [props that come with the library](#the-props). Each hand has a **grip point** for them, an empty node riding on the hand bone: `f.grips.R` and `f.grips.L`, named `RightGrip` and `LeftGrip` in the exported file.

```ts
f.hold(hammer, 'R');                       // parented to the right grip; the fingers close round it whatever clip plays
f.hold(club, 'R', { thick: 0.05 });        // a fist as far closed as the thing is thick (round, [across, deep], or left out: measured)
f.hold(phone, 'L', { fingers: false });    // the hand left to the clip: a thing on an open palm
f.hold(coin, 'L', { fingers: 'pinch' });   // between thumb and forefinger, out at the fingertips: a coin, a key, a note
f.release('R');                            // gives the hammer back
CLIP_INFO.Chop.hands;                      // { R: { thing: 'felling axe, …', grip: 'handle' }, L: { thing: …, grip: 'support' } }
```

**The fist fits what is in it.** Each finger closes until it is on the thing: all the way round a scalpel, as a fist round a haft, half open round a bottle or a cup, and the thumb lies over the fingers or, on a thing too wide for that, on the thing. A handle is in the hollow of the fist at the grip point, where the clips have it; a thing too thick for the hollow (from about 4 cm) lies against the palm instead, so it is a little off the grip point (a cup, 2 cm). What the fist closes on is the thing's *girth* where the hand takes it: `thick` if you say it, else `object.userData.girth` (a `Girth`; a prop of the library has it), else it is measured on the thing's meshes the first time it is held (`girthIn`: what lies within 2 cm of its origin along the handle and within 5.5 cm of that line) and kept there. `fistOn(f.rig, hand, girth)` gives the finger rotations and where the thing is, for a hand you shape yourself.

A thing can also say how it is handled, and the hand goes to it instead of the thing to the hand:

```ts
import { handled } from 'flexoid';

handled(cup, {
  grasps: [{ thumb: [0, 0.03, -0.04], fingers: [0, 0, 0.04], palm: [-1, 0, 0], round: true }],   // where the pad of the thumb and the pads of the fingers lie, and the side the palm is on; the same all round
  mouth: [0, 0.19, 0],      // where it is drunk from: the end of the straw
  tip: 14,                  // degrees it is tipped at the mouth
  base: [0, -0.065, 0],     // what it stands on
  level: true,              // carried the right way up
});
handled(bat, { grasps: [{ handle: [0, 0, 0], thick: 0.038, round: true }] });   // or a handle the fist closes round
handled(burger, { grasps: [{ thumb: [-0.03, -0.034, -0.025], fingers: [-0.052, 0.036, -0.025], palm: [-1, 0, 0], round: true, flat: true }], mouth: [0, 0.004, -0.065], tip: 8, base: [0, -0.039, 0], level: true });   // flat: the four fingers laid across the top, the thumb underneath, the palm behind its edge
handled(rail, { grasps: [{ handle: [0, 0, 0], thick: 0.022, either: true }] });   // either way round: the hand takes it palm down
handled(briefcase, { grasps: [{ handle: [0, 0, 0], thick: 0.022, either: true, round: true, arc: 100 }] });   // a handle that turns in the fist, taken from above or from either side of it (the case is on its +Z side)

f.hold(cup, 'L');           // in the hand by its grasp, the fingers opened to the spots
f.hold(cup, 'L', { ease: 0.2 });   // from where it lies into the hand over that long, with no jump
```

Points are in the thing's own space, metres: +Y up, +X its left, +Z away from whoever holds it. The spots are for a right hand and mirrored for a left. A flexoid in a `Cast` (below) does the rest with them: the hand opens on its way to the spots and closes there, a `level` thing is carried upright whatever the body does, `Drink` and `Eat` go with the hand that holds it and bring its `mouth` to the lips wherever the head is turned, and `put` stands it on its `base`. Round a thing the hand is a clamp along its own length, the thumb nearer the wrist: spots up to 8 or 9 cm apart across a thing's side suit it (a cup round its side, a wide thing by a chord near its rim). With `flat` the four fingers lie across the top and the thumb is underneath: `fingers` is where the first joint of the index finger lies, the fingers run on from there away from `palm`, and `thumb` is a spot on the underside that says how thick the thing is (up to 7 or 8 cm). What lies on a table has nothing under it, so such a thing is taken and put down with the hand laid over it and the thumb beside it; the thumb comes under as it is lifted.

A thing of a usual kind need not be spelt out. `handledAs(mesh, kind)` reads the room the mesh takes up and says the rest for it, which is what a game does with the things it makes itself:

```ts
import { handledAs, handlingFor } from 'flexoid';

handledAs(mug, 'cup');                                    // from the mesh's own box
handledAs(ledger, 'book', undefined, { spots: { clasp: [0.09, 0.02, 0] } });   // and what else is to be said of it
handled(crate, handlingFor('box', { at: [0, 0.035, 0], size: [0.16, 0.07, 0.1] }));   // or from a box given (middle and size, metres)
```

| Kind | Held | Made |
| --- | --- | --- |
| `key` | pinched by its bow, between the thumb and the fingers | lying flat; the bow is the end of its longest side at the lower coordinate |
| `sheet`, `book` | the fingers across the top and the thumb underneath, by the edge turned to whoever has it or by the edge beside the hand; carried level | lying or standing: its thinnest side is its thickness |
| `bar` | in the fist at its middle, either way round | a rod, a tool, a stick: its longest side is its length |
| `cup` | round its side, the thumb towards the holder; drunk from its rim (`Drink`), carried level, stood on its foot | standing, +Y up; up to 9 cm across where the hand has it |
| `bucket` | by the top of its bail, the knuckles down; it hangs | standing, the bail up over it and crossing it along X; the box takes in the bail |
| `sack` | by the top of its neck, the fist across it as on a bail; it hangs | standing, the neck up; the top 2 cm of the neck are inside the fist, so a tuft or a knot up to about 6 cm across |
| `box` | a small one: between thumb and fingers across its narrower side up to 8.5 cm, else the fingers on its top and the thumb under its edge; carried level | standing on its bottom |

A kind takes the mesh to be at rest with +Y up and turned as its holder has it (its -Z to them). A thing that `hangs` (a bucket, a sack, or `handled(thing, { hangs: true, weight })`) hangs from the hand of a flexoid in a `Cast` without the take saying so. What a kind cannot know stays the game's to say: where a book opens, a lid, a second hand on a long bar, and anything wider than a hand.

A thing that says nothing is made the way the character is made, in metres, with its origin where the hand takes it:

| Axis | Goes | For example |
| --- | --- | --- |
| +Y | along the handle and out of the fist past the thumb | a blade, the head of an axe, the mouth of a cup |
| +Z | the way the knuckles face | a barrel, the edge that cuts |
| +X | to the thing's own left | |

With the forearm level and the thumb on top, that is the character's own up, forward and left, in either hand, so one model serves both. (Only a thing with a side that faces the palm, such as a phone, needs mirroring for the other hand.) The grip point is not scaled with the character: a hammer keeps its size in a child's hand.

The clips drawn for a tool or a weapon turn the grip point themselves, so the thing points where the work is: a pick goes back over the head and into the rock face, a blade is level through `Slash` and points at the target in `Stab`, a pistol is level and straight ahead, a long gun lies in both hands, a cup stays upright until it is tipped. That is one more track in those clips (`RightGrip.quaternion`); no bone moves for it, and with empty hands the clip is what it always was. `CLIP_INFO[name].hands` says, per hand, what the clip was drawn for and how it is held:

| `grip` | The hand | What to do |
| --- | --- | --- |
| `handle` | is a fist round a haft, a hilt or a grip | put the thing on this hand's grip point |
| `item` | has a small thing in the fingers or on the palm | the same, with `{ fingers: false }`, or `{ fingers: 'pinch' }` for a thing small enough for two fingers; `from` and `to` are the seconds at which it is taken up and let go (`PickUp`, `Gather`, `Throw`, `Give`, the arrow in `Shoot`, what comes out of a pocket) |
| `support` | steadies what the other hand holds | nothing goes on it |
| `fixed` | is on something that stays where it is: a wheel, reins, the work on a bench | nothing goes on it |

Two-handed tools go on the right hand and are held near the end of the haft (`Chop`, `Mine`, `Smash`), a spade by its top with the blade down (`Dig`), a long gun by its grip, a bow in the left hand. A load carried in both arms (`Carry`) is better hung on the `Chest` bone.

A game that plays the exported file has no Flexoid object, and needs none: the grip points and their tracks are in the file. Add the prop to the node, and keep the fingers closed with the helper the class itself uses (the closed hand is stored on the grip node: the fist on a handle 3 cm thick, which is not fitted to what you put in it; for a fitted one give `HandGrip` the `fingers` of `fistOn`, worked out where there is a Flexoid, and put the thing at its `at`):

```ts
import { HandGrip } from 'flexoid';

const grip = new HandGrip(gltf.scene, 'R');
gltf.scene.getObjectByName('RightGrip').add(hammer);
grip.apply();        // every frame, after mixer.update(dt)
grip.release();      // when the hand lets go: the fingers go back to the animation

const two = new HandGrip(gltf.scene, 'R', 'pinch');   // a small thing between thumb and forefinger instead
coin.position.copy(two.pinchAt);                      // from the palm out to the fingertips
```

#### The props

Two hundred and eighty things are made by the library itself, in the same inked style as the figures and out of nothing but code: what the clips were drawn with, and a few small things to hand over. Each says what it is for (`kind`: a tool, a weapon, a vessel, food …) and where it is at home (`eras`, `cultures` and `genres`, as a part's; none for a thing of any age), and `listProps({ kind: 'weapon', among: { world: 'eastasia' } })` picks by them (`age: 'historic'` still takes a theme, and `ages` still lists a thing's themes). [`docs/WANTED.md`](docs/WANTED.md) is the list of what is to come.

```ts
const broom = f.prop('broom');                 // a Group, made for this figure's hand, at its wear level
f.hold(broom, 'R');

for (const p of f.propsFor('TakeNotes')) f.hold(p.object, p.hand, p.hold);   // the clipboard in the left hand, the pen in the right
f.play('TakeNotes');

f.propsFor('Walk');                            // []: nothing is held
f.propsFor('Read', { colors: { book: { main: '#2f4a6b' } }, condition: 'worn' });
CLIP_INFO.Sweep.hands.R.prop;                  // 'broom': the same thing as data
clipsOf('pen');                                // [{ clip: 'Write', hand: 'R' }, { clip: 'TakeNotes', hand: 'R' }]
```

| Prop | What it is | Held | Clips |
| --- | --- | --- | --- |
| `broom` | a long-handled broom, the bristles 1.17 m down from the fist | fist | `Sweep` |
| `spoon` | a long wooden cooking spoon | fist | `Stir` |
| `ladle` | a ladle: a deep bowl on a long handle with a hook at its end | fist | `Stir`, `Eat` (`prefer`) |
| `fork` | a table fork of four tines (one bent at `torn`) | fist | `Eat` (`prefer`) |
| `fryingpan` | a black iron frying pan on a long handle, an egg in it while it is new | fist | `Fry`; `Attack` (`prefer`) |
| `rollingpin` | a wooden rolling pin by one handle, floured at the middle | fist | `RollDough` (a fist on each handle); `Attack` (`prefer`) |
| `sandwich` | a long filled roll, leaves and cheese along its sides (bitten from `worn`) | fist | `Eat` (`prefer`) |
| `fish` | a fresh fish the length of a forearm, by the tail | fist | `Examine` (`prefer`) |
| `drumstick` | a roast leg of fowl held by the knuckle of its bone (a bite out of it from `worn`, the bone bare at `torn`) | fist | `Eat` (`prefer`) |
| `knife` | a cook's knife | fist | `Slice` |
| `wrench` | a spanner, an open jaw and a ring | fist | `Repair`; `Attack` (preferred) |
| `cup` | a tin cup or a mug without an ear | round, in the clip's own fingers | `Drink`; `Pour`; `OfferCup`, held out to be filled |
| `cloth` | a folded rag or a dishcloth | flat under the palm | `Wipe` |
| `pen` | a pen or a pencil | pinched, point down | `Write`, `TakeNotes` |
| `board` | a clipboard with a sheet on it | lying on the open left hand | `TakeNotes` |
| `book` | a ledger or a logbook, open | on the left palm, the right hand under its other half | `Read` |
| `newspaper` | a newspaper held open: a headline, columns and a picture, print on the outside too (the top of one page gone at `torn`) | open on the left hand | `Read` (`prefer`) |
| `sheet` | a loose sheet, a letter or a slip | along the fingers of an open hand | to hand over (`Give`, `Take`) |
| `key` | one key | pinched by its bow | to hand over, to put in a lock |
| `keys` | a ring of keys | pinched by the ring | the same |
| `slate` | a writing slate in a wooden frame, a tally chalked on it | lying on the open left hand, as the clipboard does | `TakeNotes` (preferred) |
| `hammer` | a hammer, a round face and a cross-peen | fist | `Hammer`; `Attack` (preferred) |
| `mallet` | a heavy hammer for a village or a workshop: a block of iron 12 cm long on a handle of 36 cm, banded and wedged | fist | `Hammer`, `Attack` (preferred in both) |
| `spade` | a spade of a metre with a crossbar at its top | fist round the crossbar, the shaft out along the knuckles; the other hand on the shaft | `Dig` |
| `prybar` | an iron bar of 72 cm with a hooked claw | hand on top of it by its end, the other a forearm along | `Lever`; `Attack` (preferred) |
| `kettle` | a kettle with a handle over its top | hung from the fist by the handle | `Pour`, with a `cup` in the other hand; `PourOut`, into a cup that is somewhere else; `CarryHung` (preferred) |
| `shears` | one-hand pruning shears, a little open | both handles in the fist, the blades out past the thumb | `Prune` |
| `bucket` | a wooden pail of twelve staves and two iron hoops, 27 cm across, water in it | hung from the fist by its bail, 41 cm from the fist to its foot; it hangs straight down whatever the arm does | `CarryHung`; `SetDownPail` and `TakeUpPail` (it stands beside the foot before, or after) |
| `milkpail` | a tin pail with a rolled rim, milk in it (`milkpail_milk`) | hung from the fist by its bail | `CarryHung`, `SetDownPail`, `TakeUpPail` (`prefer`) |
| `basket` | a round wicker basket with a hoop handle, 33 cm across, apples in it | the same, 36 cm to its foot; or in no hand, its hoop over the forearm | `CarryHung` (preferred); `CarryCrook`, on the arm |
| `lantern` | a square candle lantern, four panes under a peaked roof, on a wire bail | the same, 37 cm to its foot | `CarryHung` (preferred) |
| `oillamp` | a storm lamp: a tank, a glass chimney in a frame of two tubes, a flame (`oillamp_glow`) | hung from the fist by its bail | `CarryHung` (`prefer`) |
| `hurricane` | a big brass hurricane lantern: a tank with its filler cap, a bellied glass behind a crossed wire guard, an air tube down either side, the light `hurricane_glow` | hung from the fist by its bail | `RaiseLantern`, `CarryHung` (`prefer`) |
| `poker` | an iron fire poker: a ring, a square bar, a point and a hook | fist | `Attack` (`prefer`) |
| `scissors` | a pair of scissors, a little open | both loops in the fist, the blades out past the thumb | `Prune` (`prefer`) |
| `teapot` | a round china teapot with a cane handle over its top and a band of colour (chipped at the spout when old) | hung from the fist by the handle | `Pour`, `PourOut` (`prefer`) |
| `handmirror` | an oval looking glass in a metal frame on a turned handle (cracked once dropped) | fist | `Examine` (`prefer`) |
| `brush` | a small round paint brush with a brass ferrule, loaded with paint | fingertips, hairs down | `Write` (`prefer`) |
| `beacon` | a hand beacon: a ribbed grip under a lamp in a wire cage, the lamp `beacon_glow` | fist | `HoldTorch` |
| `flare` | a hand flare: a card tube burning red and hard from its top, the flame `flare_glow` (a spent one smokes) | fist | `HoldTorch` (`prefer`) |
| `sunsymbol` | a holy symbol: a rayed disc of brass with a stone at its middle, on a short handle | fist, held up | `HoldTorch` (`prefer`) |
| `skull` | a human skull without its jaw (cracked, teeth missing when old) | held up from below on the fist | `Examine` (`prefer`) |
| `chalice` | a wide gilt cup on a knopped stem and a broad foot, four stones round the knop | fist, round the cup | `Drink` (`prefer`) |
| `sceptre` | a rod of office 60 cm long: three bands, a pommel, a great stone in four claws under a bud | fist | `HoldTorch` (`prefer`) |
| `flag` | a flag on a staff 1.7 m long: a cloth 56 cm by 36 in soft folds with a band along its middle, a ball at the top | fist, held up | `HoldTorch` (`prefer`) |
| `orb` | a crystal ball 9 cm across in a low brass ring with three feet | open hand | `Give`, `Take` (`prefer`) |
| `handcuffs` | a pair of steel handcuffs: two rings with their locks, three links of chain | open hand | `Cuff`; `Give`, `Take` (`prefer`) |
| `dice` | two bone dice of 17 mm, their pips blacked | open hand | `Throw`, `Give`, `Take` (`prefer`) |
| `pocketwatch` | a watch in a round gilt case, its dial up, the crown to the fingers and a few links of chain | open hand | `Give`, `Take` (`prefer`) |
| `cards` | a deck of playing cards, the top card turned a little and face up | open hand | `Give`, `Take` (`prefer`) |
| `badge` | a leather wallet open flat: a metal shield in its upper half, a printed card in the lower | open hand | `ShowPapers` (held up, its face to the other); `Give`, `Take` (`prefer`) |
| `towel` | a towel folded in four, a band of colour near each end | open hand, or flat under it | `Give`, `Take`, `Wipe` (`prefer`) |
| `scrubbrush` | a scrubbing brush: a wooden back 16 cm long, stiff bristles below it | flat under the hand | `ScrubFloor`, `Wipe` |
| `tincan` | an opened tin, ribbed, with a paper label and its lid bent back | fist, round the can | `Drink` (`prefer`) |
| `tray` | a round serving tray 34 cm across with a bottle and two glasses on it | flat on the open hand | `CarryTray` |
| `horn` | a signal horn curving up to a wide mouth bound with a ring, the mouthpiece 9 cm out past the thumb | fist, below the mouthpiece | `BlowHorn` |
| `pipe` | a wooden pipe 34 cm long with six finger holes, the mouthpiece 20 cm out past the thumb | right fist low on it, the left above | `PlayPipe` |
| `fiddle` | a fiddle of four strings, 55 cm from scroll to tail, a waisted body with a paler belly (a string gone at `torn`) | left fist round the neck, the body back to the collar bone under the jaw, the strings up | `Fiddle` |
| `lute` | a lute: a ribbed bowl, a soundboard with a rose, six strings, the pegbox cranked back (a string gone at `torn`) | left fist on the neck, the body across the belly, strings out ahead | `PlayLute` |
| `guitar` | an acoustic guitar: a waisted body, a sound hole and a guard, frets, six pegs (scratched when worn, a string gone at `torn`) | as the `lute` | `PlayLute` |
| `fiddlebow` | the bow of a fiddle: a thin stick of 66 cm and a ribbon of hair | fist on the frog, the hair on the strings | `Fiddle` |
| `tobaccopipe` | a briar pipe to smoke, 22 cm long, an ember in its bowl (cold and chipped at `torn`) | fist on the stem, the bowl under the little finger, the mouthpiece out past the thumb | `Smoke` |
| `prayerbeads` | a string of wooden prayer beads over the fingers, a great bead and a tassel under the loop (beads gone at `ragged`, the tassel at `torn`) | hangs from the fist | `TellBeads` |
| `whistle` | a pea whistle of plated brass on a cord, the mouthpiece 5 cm out past the thumb (the cord a frayed end at `torn`) | fist | `BlowWhistle` |
| `baton` | a conductor's baton: a thin white stick of 32 cm on a cork grip (bent at `torn`) | fist on the grip, the tip out past the thumb | `Conduct` |
| `wallbrush` | a flat brush a hand wide for walls and doors, loaded with paint (short and splayed at `torn`) | fist on the handle, the hairs out past the thumb | `Paint` |
| `paintcan` | a tin of paint with a paper label, paint in it (`paintcan_paint`) and run down its side | hung from the fist by its wire bail | `Paint` (`prefer`), `CarryHung` |
| `oar` | an oar of 2.25 m: a grip, a leather collar where it lies in the rowlock 60 cm out, a long flat blade with a painted tip (split at `torn`) | fist on the grip, the blade far out past the thumb | `Row` (one in each hand) |
| `chainsaw` | a chainsaw: a rear handle, the engine under a hoop of a front handle, a guide bar with its toothed chain out to 82 cm (the chain gone at `torn`) | fist on the rear handle, the bar out along the knuckles; the other hand on the hoop | `Chainsaw` |
| `drill` | a cordless drill: a pistol grip over a battery, the body, a chuck and a bit along the knuckles (the bit snapped short at `torn`) | fist on the pistol grip | `Drill`; `Repair` (`prefer`) |
| `jackhammer` | a road breaker: a bar across its top with a grip at each end, a heavy body with collars, a steel whose point is 95 cm under the bar, an air hose (gone at `torn`) | both fists on the bar, the backs of the hands up | `Jackhammer` |
| `plasmacutter` | a hand cutter of a later age: a block of a body with fins and a power cell, a head turned down, a short blade of light (`plasmacutter_glow`; out at `torn`) | fist on the grip, as the welding torch | `Weld` |
| `wheelbarrow` | a wheelbarrow with a tub of earth (empty at `torn`): two shafts down to one wheel 1.27 m ahead, two legs that clear the ground while it is wheeled | a fist on each handle, 56 cm apart, 0.62 m up beside the hips | `Barrow` |
| `bicycle` | a bicycle: a diamond frame, two spoked wheels 68 cm across, a saddle 0.95 m up, a chainwheel; its cranks are not drawn, the feet go round where they would be | sat on: a fist on each grip of its bar, 42 cm apart, 1.02 m up and half a metre ahead of the hips | `Cycle` |
| `ladder` | a wooden ladder of nine rungs, 2.6 m long (one rung mended at `ragged`, one lost at `torn`) | on a shoulder: one rail on it with the fist round it, the other out beyond the shoulder | `CarryShoulder` |
| `waxtablet` | a writing tablet of two wooden leaves hinged with thongs, dark wax in each with lines scratched in it | open on the left hand, as the clipboard | `TakeNotes` |
| `stylus` | a bronze stylus: a point to scratch wax with, a flat end to smooth it | in the fingertips, point down | `TakeNotes`, with the `waxtablet` |
| `rule` | a wooden rule 60 cm long with brass ends, marked every 2 cm along one edge | flat on a table under the flat of the left hand, most of it out to the right | `Measure` |
| `bindle` | a bundle tied in a spotted cloth on the end of a stick (patched when worn) | fist on the stick before the collarbone, the bundle behind the shoulder | `CarryShoulder` |
| `carrypole` | a bowed pole over one shoulder with a pail of water roped under each end, plumb at knee height (`carrypole_water`: hide it for empty pails) | fist on the pole before the collarbone, a pail ahead and a pail behind | `CarryShoulder` |
| `tongs` | a smith's tongs: two iron reins, a rivet and flat jaws 42 cm out, shut on a bar of hot iron (`tongs_glow`: hide it for bare tongs; gone at `torn`) | fist on the reins, the jaws out past the thumb | `Forge` (left hand) |
| `minelamp` | a miner's safety lamp: a brass tank, the flame behind a short glass and three pillars (`minelamp_glow`), a tall ribbed bonnet of gauze, a ring on top; it hangs 31 cm from the fist | fist on the ring's grip, hanging | `CarryHung` |
| `needle` | a sewing needle, larger than life, with an arm's length of thread trailing from its eye (a frayed stub at `torn`) | pinched | `Sew` |
| `weldtorch` | a gas torch: a ribbed grip under two valve wheels, two brass tubes to a head turned down, a blue flame (`weldtorch_glow`; out at `torn`) | fist on the grip, the head out past the thumb | `Weld` |
| `handdrum` | a shallow drum 28 cm across on a short handle, a laced skin with a painted ring (split at `torn`) | left fist on the handle, the hoop above it and the skin to the right | `Drum` |
| `scales` | a merchant's balance: a beam 22 cm long and a pan on three chains at each end, 27 cm under the fist (a chain broken at `torn`) | fist, on the stirrup at the top | `Weigh` |
| `fan` | a folding fan held open, eleven sticks and a paper leaf with a painted band, 23 cm high (torn away at one side at `torn`) | fist, on the ends of the sticks | `FanSelf` |
| `sack` | a filled sack of grain, 36 cm wide and half a metre long, striped, tied at the neck | slung over the shoulder: the fist on its neck in front of the collarbone, the sack down the back | `CarryShoulder`; `ShoulderSack` takes it up from the floor and `SetDownSack` stands it there again |
| `grainsack` | a full sack tied shut, as it stands: 37 cm wide and 61 cm to the tuft over its cord, in the same cloth and stripes | by the cord round its neck, the sack below the fist; it stands on its foot | `CarryArms` (in no hand: borne on the chest), `TugSack` (the world's: it stands before the feet) |
| `datapad` | a hand slate with a lit screen in rubber bumpers, 10 by 14 cm; the screen is a mesh of its own (`datapad_glow`) | lying on the open left hand, as the clipboard does | `TakeNotes`, `Read` (preferred); `SlateTake` and `SlatePut` take the one the hip part `datapad` keeps |
| `pot` | a deep iron cooking pot, 26 cm across and 15 cm high, with a stub handle at its rim, an ear opposite and something in it (`pot_fill`, a mesh of its own) | the world's: it stands on its stove, the left hand on its handle, palm down | `Stir`, with the `spoon` in the other hand |
| `telescope` | a stout brass spyglass of two draws, 30 cm drawn out, leather round its barrel, a glass at each end (`telescope_glass`) | fist round the barrel, the eyepiece 16 cm out past the thumb, the big glass 14 cm the other way | `Spyglass` |
| `gauge` | a hand instrument: a dial 9 cm across in a drum on a turned grip, a needle over nine marks, a capped probe on top, 27 cm from pommel to probe | fist round the grip, the dial above the thumb | `ReadGauge` |
| `bottle` | a stout dark bottle with a long neck, 32 cm, a paper label round its front and its cork hanging on a cord (a narrower label at `ragged`; a scrap of it and no cork at `torn`) | fist round the neck, the mouth 10 cm out past the thumb, the foot 22 cm the other way | `Swig` |
| `scanner` | a hand scanner: a lit screen 7 by 5 cm in a boxy head with a bumper at each corner, three keys under it, a sensor dome and a stub aerial on top, on a ribbed grip, 26 cm from butt to aerial; the screen is a mesh of its own (`scanner_glow`), a trace and a few blocks drawn on it (cracked at `ragged`; a bumper and the aerial gone at `torn`) | fist round the grip, the screen above the thumb, its middle where the gauge has its dial | `ReadGauge` with `prefer` |
| `trivet` | an iron ring on three splayed legs with a hoop round them, to stand in an open fire with a pot on it; made to measure: as high as it is told (`tall`, 0.4 m; 0.1 to 1.1) and for a pot as wide as it is told (`across`), one leg bent in at `torn` | no hand: it stands in the world (`ClipProp.world`), its origin the middle of the top of its ring | `Stir` told a `fire` |
| `loaf` | a small round loaf, 11 cm across, a cross cut in its crust (bitten into from `ragged`) | on the open fingers | `Give`, `Take` (`prefer`) |
| `apple` | an apple with its stalk and a leaf (a bite out of it from `ragged`) | round in the fingers | `Give`, `Take`, `Throw`, `Catch` (`prefer`) |
| `bowl` | a turned wooden bowl, 15 cm across; what is in it is a mesh of its own (`bowl_food`) | level on the open left hand, its foot on the fingers | `Eat` |
| `mortar` | a stone mortar 11 cm across, thick in the wall; what is ground in it is a mesh of its own (`mortar_food`) | level on the open left hand | `Grind` |
| `pestle` | a stone pestle 17 cm long, its heavy end 11 cm down past the little finger | fist, round the thin end | `Grind` |
| `coin` | one coin with a stamped boss | pinched | `Give`, `Take` (`prefer`) |
| `banknotes` | a wad of notes in a paper band | open hand | `Give`, `Take` (`prefer`) |
| `axe` | a felling axe, the head 60 cm out past the thumb, a bright ground edge (nicked from `ragged`) | fist near the end of the haft, the other hand beside it | `Chop`, `ChopLog` |
| `pickaxe` | a miner's pick, 54 cm from point to chisel end, 70 cm out past the thumb | fist near the end of the haft, the other hand beside it | `Mine` |
| `rod` | a fishing rod of split cane, 1.7 m, with brass ferrules, rings and a wooden reel; the line runs up the rod and no further | fist on the cork, the other hand at the reel | `Fish` |
| `wateringcan` | a tin watering can with a half lid, a hoop and a long spout to a rose 47 cm ahead of the fist (dented from `ragged`) | fist on the upright handle at its back | `Water` |
| `sword` | a straight one-handed sword, 73 cm of blade with a fuller, a knobbed cross and a wire-bound grip (a notch in the edge from `ragged`) | fist | `Attack`, `Slash`, `Stab` (`prefer`: a blow is struck with what the fighter has, and none is made unasked) |
| `club` | a crooked wooden club with two studded iron bands, 52 cm | fist | `Attack` (`prefer`) |
| `maul` | a two-handed war maul: an iron-bound block of a head 82 cm out past the thumb | fist, the other hand beside it on the haft | `Smash` |
| `pistol` | a self-loading pistol, the muzzle 16 cm ahead of the knuckles (`PISTOL.muzzle`) | fist, the other hand over it | `AimPistol`, `FirePistol` |
| `rifle` | a self-loading rifle with a curved magazine and a wooden stock, the muzzle 74 cm ahead of the knuckles (`RIFLE.muzzle`; taped stock from `ragged`) | fist on the pistol grip, the other hand under the fore-end | `AimRifle`, `FireRifle`, `Reload` |
| `ball` | a stitched leather ball of 9 cm | round in the fingers | `Throw`, `Catch`, `Give`, `Take` (`prefer`) |
| `phone` | a slab of a phone, 14.5 cm, a screen on one side and a lens on the other (cracked from `ragged`) | along the fingers, flat to the palm | `Phone` (at the ear, its foot towards the mouth); `Give`, `Take` (`prefer`) |
| `radio` | a handset radio with a stub aerial, a grille and a key on its side | along the fingers, flat to the palm | `Phone`, `Give`, `Take` (`prefer`) |
| `camera` | a roll-film camera 13 cm wide: leather grip, lens, a viewfinder on top, a button and a winding knob (the lens cracked at `torn`) | right fist on the grip at its end, the left on the other end | `Photograph` |
| `microphone` | a hand microphone, its round mesh head 9 cm out past the thumb | fist, round the body | `Announce` |
| `tankard` | a wooden tankard of staves with two hoops and a head of froth (`tankard_drink`) | held round | `Drink` (`prefer`) |
| `wineglass` | a glass on a thin stem and a foot, wine in it (`wineglass_drink`) | held round its bowl | `Drink`, `OfferCup` (`prefer`) |
| `papercup` | a paper cup with a lid and a sleeve | held round | `Drink` (`prefer`) |
| `hipflask` | a flat metal flask with a screw cap | fist, mouth up | `Swig` (`prefer`) |
| `jug` | an earthenware jug with a pinched lip and a band of slip, 20 cm tall, what is in it a mesh of its own (a chip out of the rim at `torn`) | fist, by the handle at its back | `PourJug`, with a `cup` in the other hand |
| `waterskin` | a leather waterskin with a horn mouth and a stopper on a thong (slack from `ragged`) | by its neck, the mouth 10 cm out past the thumb | `Swig` (`prefer`) |
| `hatchet` | a one-handed axe with a bearded head, 36 cm | fist | `Attack` (`prefer`) |
| `mace` | a flanged iron mace on a banded haft, 56 cm | fist | `Attack` (`prefer`) |
| `truncheon` | a turned wooden truncheon with a ribbed grip and a wrist cord | fist | `Attack` (`prefer`) |
| `dagger` | a double-edged dagger, 24 cm of blade | fist | `ReverseStab`, `BackStab`, `TwinCut`; `Stab`, `Slash`, `Attack` (`prefer`) |
| `sabre` | a curved single-edged sabre with a knuckle bow, 78 cm of blade | fist | `Slash`, `Attack`, `Stab` (`prefer`) |
| `machete` | a broad machete, heavy towards its tip, 47 cm of blade | fist | `Slash`, `Attack` (`prefer`) |
| `greatsword` | a two-handed sword: a long grip, a wide cross, 1.05 m of blade | both fists on the grip | `GreatSlash`, `HewAcross`, `HewBack`, `HewDown`, `Smash` (`prefer`) |
| `greataxe` | a two-handed war axe: one broad crescent blade and a spike behind it | both fists at the end of the haft | `Smash` (`prefer`) |
| `bat` | a turned wooden bat of 80 cm with a taped grip (nails through its end at `torn`) | both fists, or one | `Bat`, `Smash`, `Attack` (`prefer`) |
| `sledgehammer` | a long-hafted sledgehammer with a plain steel head | both fists at the end of the haft | `Smash` (`prefer`) |
| `screwdriver` | a screwdriver with a fluted handle, 13 cm of blade | fist | `Repair` (`prefer`) |
| `pliers` | pliers with sleeved handles and blunt ribbed jaws | fist, round both handles | `Repair` (`prefer`) |
| `multitool` | a folding tool opened out as needle pliers, one blade left out at the butt | fist, round both handles | `Repair` (`prefer`) |
| `suitcase` | a leather suitcase with two straps and capped corners, 52 cm long | hangs from the fist by its handle | `CarryHung` (`prefer`) |
| `briefcase` | a flat briefcase with a flap and two clasps | hangs from the fist | `CarryHung` (`prefer`) |
| `shoppingbag` | a paper bag with cord handles, a loaf and greens showing (`shoppingbag_goods`) | hangs from the fist | `CarryHung` (`prefer`) |
| `tote` | a slack canvas tote with webbing handles, a darker base and a print on each side (a handle torn out and the print worn off at `torn`) | hangs from the fist | `CarryHung` |
| `toolbox` | a steel toolbox with a ridged lid and two latches | hangs from the fist by its bar | `CarryHung` (`prefer`) |
| `jerrycan` | a pressed steel fuel can of 20 litres with a capped spout | hangs from the fist | `CarryHung` (`prefer`) |
| `extinguisher` | a fire extinguisher: a steel bottle under a valve and a lever, a hose round to a horn for the other hand (the horn chipped short at `torn`) | hangs from the fist by its lever | `Spray`, `CarryHung` (`prefer`) |
| `spear` | a spear of 2.2 m: a leaf blade on a socket, an iron shoe on its butt, held a third of the way up | both fists, or one | `SpearThrust`, `SpearGuard`; `Stab` (`prefer`) |
| `staff` | a quarterstaff of 1.9 m, shod with iron at both ends | both fists | `StaffStrike`, `StaffSweep`, `StaffButt`, `StaffDown`, `SpearThrust` (`prefer`) |
| `shield` | a round shield of planks 76 cm across, rimmed in hide, with an iron boss and two painted quarters | left fist, on the bar behind the boss | `ShieldGuard`, `ShieldBlock`, `RaiseShield`, `BraceShield` |
| `torch` | a burning torch: a stave with a head of bound rag, the flame a mesh of its own (`torch_glow`) | fist | `HoldTorch` |
| `candle` | a candle in a brass stick with a drip pan and a round foot (burnt down from `ragged`), the flame `candle_glow` | fist | `HoldTorch` (`prefer`) |
| `umbrella` | an open umbrella a metre across: eight panels on ribs and stretchers, a crook handle (a panel gone at `torn`) | fist | `Umbrella` |
| `stoneaxe` | a hafted stone axe: a ground flint head lashed into a wooden haft with sinew (chipped from `ragged`) | fist | `Attack` (`prefer`) |
| `firesteel` | a fire steel: a bar of steel bent into a long loop with two scrolls, its striking edge before the knuckles (one scroll rusted off at `torn`) | fist through the loop | `StrikeLight` |
| `skinningknife` | a hunter's skinning knife: a short deep-bellied blade with an upswept point in a horn grip (the point snapped at `torn`) | fist | `Slice` (`prefer`), `Stab`, `Attack` |
| `flintknife` | a leaf of knapped flint in a short wooden grip | fist | `Slice`, `Stab`, `Attack` (`prefer`) |
| `handaxe` | a teardrop of flint flaked to an edge all round, held by its butt | fist | `Hammer`, `Attack` (`prefer`) |
| `wand` | a wand of turned wood with a bound grip and a small stone at its tip, 27 cm past the thumb (crooked from `ragged`, the stone gone at `torn`) | fist | `WandCast` |
| `wizardstaff` | a gnarled staff 1.75 m long, its head a claw of root round a crystal | fist | `HoldTorch`, `SpearThrust`, `StaffStrike` (`prefer`) |
| `spellbook` | a thick book in dark leather with metal corners and a clasp, open: a drawn sign on one page, close writing on the other | left hand, open | `Read` (`prefer`) |
| `potion` | a round-bellied glass flask with a cork; what is in it is a mesh of its own (half drunk from `ragged`) | fist, by the neck | `Lob`; `Swig` (`prefer`) |
| `stone` | a rough stone that fills the hand | fingers | `Throw`, `Give` (`prefer`) |
| `grenade` | a grooved hand grenade with its lever and pin ring (the pin out at `torn`) | fingers | `Throw` (`prefer`) |
| `throwflask` | a ball of thin glass 7 cm across under a short waxed neck; what is in it is a mesh of its own (less from `ragged`) | fingers | `Throw` (`prefer`) |
| `revolver` | a six-shot revolver with a wooden grip, its muzzle where the pistol's is | fist | `AimPistol`, `FirePistol` (`prefer`) |
| `hideshield` | a tall oval shield of stiff hide in the beast's own patches, 1 m high, a tufted stick down its back and two rows of laced strips | fist, on the stick behind it | `ShieldGuard`, `ShieldBlock`, `ShieldBash` (`prefer`) |
| `signshield` | an eight-sided road sign off its post, 60 cm across, a pale border and a blank bar on its paint, a pipe bolted across its back (scraped to the metal from `ragged`, holed at `torn`) | fist, on the pipe behind it | `ShieldGuard`, `ShieldBlock`, `ShieldBash` |
| `stabspear` | a short spear for one hand, 1.2 m: a stout shaft and a long broad blade bound on with hide | fist, at its middle | `Stab` (`prefer`); beside a shield in `ShieldGuard` |
| `kiteshield` | a long shield round at the top and drawn to a point, 1 m high, a cross painted on it | fist, on the bar behind it | `ShieldGuard`, `ShieldBlock` (`prefer`) |
| `riotshield` | a tall bowed shield of clear polymer in a dark frame, a plain band across it (crazed from `ragged`, a corner gone at `torn`) | fist, by the bar behind it | `ShieldGuard`, `ShieldBlock` (`prefer`) |
| `firstaid` | a hard first aid case with a cross on both faces and two catches | fist, it hangs | `CarryHung` (`prefer`) |
| `healercase` | a healer's case of leather over boards with a sprig on it; its face falls open (part `face`) on bandages, bottles and tongs | fist, it hangs | `CarryHung` (`prefer`) |
| `purse` | a small leather purse drawn shut with a cord | open hand | `Give`, `Take` (`prefer`) |
| `gem` | a cut jewel the size of a small egg, a light in the middle of it (a corner chipped at `torn`) | fingers | `Give`, `Take` (`prefer`) |
| `egg` | a big speckled egg of 7 cm (cracked at `torn`) | fingers | `Give`, `Take`, `Throw` (`prefer`) |
| `bone` | a long bone 24 cm from knob to knob (one knob broken off at `torn`) | open hand, across it | `Give`, `Take`, `Throw` (`prefer`) |
| `powercell` | a ribbed power cell between two metal caps, a strip of four lit bars for its charge (three at `ragged`, none at `torn`) | open hand, across it | `Give`, `Take` (`prefer`) |
| `tinderbox` | a round tin 7 cm across with a ring on its lid (the lid gone at `torn`, the tinder showing) | open hand | `Give`, `Take` (`prefer`) |
| `shotgun` | a pump-action shotgun: a fat barrel over a magazine tube, a ribbed wooden slide (its stock sawn off at `torn`) | fist; other hand on the slide | `AimRifle`, `FireRifle`, `Rack` (`prefer`) |
| `huntingrifle` | a bolt-action rifle in a long wooden stock, with a sling | fist; other hand under the fore-end | `AimRifle`, `FireRifle` (`prefer`) |
| `sniperrifle` | a heavy bolt-action rifle: a straight stock with a cheek piece, a box magazine, a thick barrel with a brake, a long telescopic sight and a folded bipod (a leg of it gone from `ragged`) | fist; other hand under the fore-end | `AimProne`, `FireProne`; `AimRifle`, `FireRifle`, `AimKneel`, `FireKneel` (`prefer`) |
| `crossbow` | a crossbow spanned and loaded: a wooden tiller, a steel bow 62 cm wide, a stirrup (string and bolt gone at `torn`) | fist; other hand under the tiller | `AimCrossbow`, `ShootCrossbow`, `AimBehind`, `ShootBehind`; `AimRifle`, `FireRifle` (`prefer`) |
| `bow` | a hunting bow of 1.44 m with a leather grip and horn tips, braced; its string is drawn by the other hand, the limbs bending, with its own arrow on it (a split limb bound at `torn`) | fist, by the grip; the other hand on the string | `Shoot` |
| `longbow` | a war bow of 1.84 m, a plain round stave with horn tips, braced and drawn as the `bow` is, with its own arrow | fist, by the grip; the other hand on the string | `Shoot` |
| `arrow` | an arrow of 78 cm by itself: a shaft, three feathers, an iron head | fist round the shaft | none: from a quiver, or to hand over (the arrow that is shot is the bow's own) |
| `cutlass` | a short heavy sea sword: 58 cm of broad blade, a little curved, and a solid shell of a guard round the fist | fist | `Slash`, `Attack`, `Stab` (`prefer`) |
| `scimitar` | a long deeply curved sabre, narrow at the cross and broad before its clipped point, a straight cross and a hooked pommel | fist | `Slash`, `Attack` (`prefer`) |
| `throwknife` | a small knife all of one piece of steel: a leaf of a blade, a grip wound with cord, a ring at its end | fist | `Throw`, `Stab`, `Attack` (`prefer`) |
| `arcblade` | a cutting arc in a frame: a dark alloy spine of 62 cm with an emitter at its root and its tip and a blade of light between them (a mesh of its own; half of it out at `torn`) | fist | `Slash`, `Attack`, `Stab` (`prefer`) |
| `shockbaton` | a guard's baton of 50 cm, three contact bands and two prongs at its striking end, lit while it is charged | fist | `Attack` (`prefer`) |
| `stoneclub` | a river stone bound into the fork of a branch with rawhide | fist | `Attack` (`prefer`) |
| `raygun` | a ray pistol of the rocket age: a bulb of a body with a fin, a thin barrel through three rings, a lit emitter | fist | `AimPistol`, `FirePistol` (`prefer`) |
| `stungun` | a stun gun in the pistol's frame: a blocky body with a rail, a cartridge of two darts at its front, two prongs, a charge light (dark at `torn`) | fist | `AimPistol`, `FirePistol` (`prefer`) |
| `blowpipe` | a hunter's blowpipe: a cane tube 1.4 m long bound in three places, its mouthpiece 9 cm out past the thumb (split short at `torn`) | fist near the mouth end, the other hand further along | `BlowDart` |
| `harpoon` | a hand harpoon of 1.9 m: an iron shank in a socket, a head of one long barb, its line down the shaft to a coil at the butt (gone at `torn`) | fist a third of the way up | `ThrowSpear`, `SpearThrust`, `Stab` (`prefer`) |
| `plasmarifle` | a heavy energy rifle: a slab of a body with a lit cell, two rails with a coil between them, a shoulder brace | fist, the other hand under the fore-end | `AimRifle`, `FireRifle` (`prefer`) |
| `blaster` | a beam pistol: a blocky body, cooling fins round a short barrel, a lens at the muzzle | fist | `AimPistol`, `FirePistol` (`prefer`) |
| `blastrifle` | a beam rifle: a slab-sided body with a glowing cell, a shrouded barrel, a frame stock | fist; other hand under the fore-end | `AimRifle`, `FireRifle`, `Reload` (`prefer`) |
| `letter` | a letter folded in three and shut with a wax seal (the seal gone from `ragged`) | open hand | `Give`, `Take` (`prefer`) |
| `scroll` | a scroll unrolled between its two rods, written | left hand, open | `Read` (`prefer`) |
| `map` | a map folded once and opened out, 36 cm wide: a coast, a dotted road, a cross (rubbed out at `torn`) | left hand, open | `ReadMap`, `Read` (`prefer`) |
| `plate` | a plate 21 cm across with a meal on it (`plate_food`, `plate_greens`) | open hand, from under | `Eat` (`prefer`) |
| `goblet` | a metal goblet on a stem and a wide foot | fist, round its cup | `Drink`, `OfferCup` (`prefer`) |
| `katana` | a curved single-edged long sword: a small round guard, a grip for two hands bound in crossed cord, 72 cm of blade | fist | `Attack`, `Slash`, `Stab` (`prefer`) |
| `rapier` | a thin thrusting sword 95 cm in the blade, with a cup over the hand, long quillons and a knuckle bow | fist | `Stab`, `Attack`, `Slash` (`prefer`) |
| `warhammer` | a horseman's hammer: a square face, a long beak behind it, a spike on top, a haft with iron strips | fist | `Attack` (`prefer`) |
| `halberd` | a halberd 2.3 m long: an axe blade, a hook and a spike on a plated shaft | fist, a third of the way up; other hand behind | `SpearThrust`, `StaffStrike`, `Stab` (`prefer`) |
| `flintlock` | a single-shot flintlock pistol: a curved stock with a brass cap, cock and pan, a ramrod (the cock down from `ragged`) | fist | `AimPistol`, `FirePistol` (`prefer`) |
| `musket` | a long musket stocked to the muzzle, three brass bands, a flint lock, a ramrod | fist; other hand under the fore-end | `AimRifle`, `FireRifle` (`prefer`) |
| `smg` | a submachine gun: a tube body, a straight magazine, a perforated jacket, a wire stock (gone at `torn`) | fist; other hand on the fore grip | `AimRifle`, `FireRifle`, `Reload` (`prefer`) |
| `carbine` | a short automatic rifle of today: a stock on a tube, a slotted fore-end, a curved magazine, an open dot sight; [its parts move](#guns-that-work) | fist; other hand under the fore-end | `AimRifle`, `FireRifle`, `Reload`, `AimKneel`, `AimProne` (`prefer`) |
| `compactsmg` | a boxy submachine gun of today: a straight magazine ahead of the trigger, a folding frame of a stock (gone at `torn`), a cocking knob, an open dot sight; its parts move | fist; other hand under the fore-end | `AimRifle`, `FireRifle`, `Reload`, `AimKneel`, `AimProne` (`prefer`) |
| `lmg` | a belt-fed light machine gun: the belt in a box under it, a carrying handle, a folded bipod, an open dot sight; its parts move | fist; other hand under the fore-end | `AimRifle`, `FireRifle`, `Reload`, `AimKneel`, `AimProne` (`prefer`) |
| `pumpgun` | a pump shotgun of today in black furniture, spare cartridges in a rack on its left, a ghost ring; its parts move, and it brings a `shell` | fist; other hand on the pump | `AimRifle`, `FireRifle`, `Rack` (`prefer`) |
| `marksman` | a long self-loading rifle: a straight magazine, a raised cheek piece, a telescopic sight one looks through; its parts move | fist; other hand under the fore-end | `AimRifle`, `FireRifle`, `Reload`, `AimKneel`, `AimProne` (`prefer`) |
| `sidearm` | a self-loading pistol of today: a squared slide, a moulded frame, three dots to aim by; its parts move | fist, the other hand over it | `AimPistol`, `FirePistol`, `ReloadPistol` (`prefer`) |
| `fraggrenade` | a round steel hand grenade with a yellow band; the pin and the lever move (gone at `torn`) | fist, the fuse past the thumb | yours to throw |
| `smokegrenade` | a smoke grenade: a can with a coloured band; the pin and the lever move | fist, the fuse past the thumb | yours to throw |
| `flashgrenade` | a flash grenade in a six-sided cage with holes; the pin and the lever move | fist, the fuse past the thumb | yours to throw |
| `breachcharge` | a breaching charge: two blocks strapped to a plate with a sticky face, a box with a switch and a lamp, a handle across the back; the switch moves | fist on the handle, the face away (+Z) | yours to stick to a door |
| `cleaver` | a butcher's cleaver: a broad square blade with a hole to hang it by | fist | `Slice`, `Attack` (`prefer`) |
| `mop` | a string mop on a long stick (fewer strands as it wears) | both fists, as the broom | `Sweep` (`prefer`) |
| `quill` | a goose-feather pen cut to a nib | fingertips, point down | `Write` (`prefer`) |
| `banner` | a standard on a pole 2.2 m long: a cloth of two colours in three tails from a cross bar, a spear point | fist, held up; its cloth moves in the wind (`blow`) | `BannerShoulder`, `BannerSet`, `BannerTake`; `HoldTorch` (`prefer`), `BearStandard`, `WaveFlag` |
| `basketball` | a ball for the hoop, 24 cm across, orange with black seams (flat on one side at `torn`) | open hand | `Throw`, `Give`, `Take` |
| `football` | a ball for kicking, 22 cm across, white with dark patches (flat on one side at `torn`) | open hand | `Throw`, `Give`, `Take` (`prefer`) |
| `dumbbell` | a dumbbell: a short bar with a six-sided weight at each end, 27 cm over all | fist round the bar, one in each hand | `Curl` |
| `handbag` | a leather handbag with a flap, a clasp and two short handles | fist, it hangs | `CarryHung` (`prefer`) |
| `oxybottle` | a spare bottle of breathing air: a steel cylinder with a valve, a gauge and a carrying handle | fist, it hangs | `CarryHung` (`prefer`) |
| `fireaxe` | a fireman's axe: a painted head with a broad bit and a pick behind it, a taped haft | fist; other hand on the haft | `Chop`, `ChopLog` (`prefer`) |
| `drinkinghorn` | a horn to drink from, with a metal rim, a band and a capped tip (`drinkinghorn_drink`) | fist, round it under its mouth | `Drink` (`prefer`) |
| `flowers` | a bunch of flowers tied with a ribbon (fewer, and hanging, as it wears) | open hand | `Give`, `Take` (`prefer`) |
| `giftbox` | a present in coloured paper, a ribbon crossed over it and tied in a bow | open hand | `Give`, `Take` (`prefer`) |
| `keycard` | a pass card with a stripe and a chip | fingertips | `Swipe`, `Give`, `Take` (`prefer`) |
| `datachip` | a small slab of memory with contacts and a light | fingertips | `Give`, `Take` (`prefer`) |
| `magnifier` | a round lens 8 cm across in a brass ring on a turned handle (cracked from `ragged`) | fist | `Examine` |
| `testtube` | a glass tube with a round foot and a stopper; what is in it is a mesh of its own | fist | `Examine` (`prefer`) |
| `labflask` | a cone of glass with a flat foot, a straight neck and marks up its side; what is in it is a mesh of its own | fist, by the neck | `Examine`, `Swig` (`prefer`) |
| `medbottle` | a small brown bottle with a paper label and a stopper | fist | `Swig`, `Examine` (`prefer`) |
| `syringe` | a glass barrel with a dose in it, a steel needle and a plunger (pushed home from `ragged`) | fist | `Inject` |
| `injector` | a needleless injector: a ribbed barrel, a flat nozzle and a glass vial with a lit dose (spent from `ragged`) | fist | `Inject` |
| `scalpel` | a flat steel handle and a small blade with a curved belly | fist | `Slice` (`prefer`) |
| `bandage` | a roll of linen bandage with a hand of it loose and a pin through it | open hand | `Give`, `Take` (`prefer`) |
| `herbs` | sprigs of a healing herb tied with a cord (dry and fewer as it wears) | open hand | `Give`, `Take` (`prefer`) |
| `binoculars` | field glasses of the stepped kind: two wide barrels 11 cm apart, the eyepieces set in, a bridge with a focus wheel (one glass gone at `torn`) | fist, round the right barrel; the other hand on the left | `Binoculars` |
| `compass` | a brass pocket compass 6 cm across, its lid stood open, a needle over a marked card under glass | open hand | `ReadCompass` |
| `holoprojector` | a flat drum on the palm throwing a cone of light with a small world and its ring in it | open hand | `ReadCompass`, `Give`, `Take` |
| `laptop` | a laptop held open on the left hand and forearm, 30 cm wide, keys up and the lit screen standing at its far edge (cracked from `ragged`, keys lost at `torn`) | open hand | `TakeNotes` |
| `blanket` | a thick wool blanket folded in three fat folds, 44 by 27 by 21 cm, stripes across both ends and a fringe, in two carrying straps with a handle (a corner hangs out from `ragged`, a patch at `torn`) | both arms, against the belly; or a fist through the handle | `CarryArms` (`prefer`) |
| `parcel` | a parcel in brown paper tied with string, 36 by 32 by 24 cm, a label and two stamps on its face (the stamps gone from `ragged`) | both arms, against the belly; or a fist through the loop of its string | `CarryArms` (`prefer`) |
| `firewood` | an armful of split logs stood on end, half a metre long, bound with two cords and a loop to lift it by (two logs fewer at `torn`) | both arms, against the belly; or a fist through the loop | `CarryArms` (`prefer`) |
| `kindling` | a faggot of brushwood stood on end: thirty thin sticks half a metre long in two green withies, twigs out of the top (fewer sticks from `ragged`) | both arms, against the belly; or a fist through the loop | `CarryArms` (`prefer`) |
| `crate` | a nailed crate of rough boards with a batten up each corner and a stencilled arrow, made to the measure of the body that carries it | a palm flat on each end, against the belly | `Carry` (`prefer`) |
| `timber` | 1.9 m of squared timber with the yard's mark at each end (split from `ragged`) | fist round it before the collarbone, the timber back over the shoulder | `CarryShoulder` (`prefer`) |
| `ropecoil` | a coil of hemp rope 36 cm across, whipped at the top, an end hanging (fewer turns at `torn`) | fist, by its top: it hangs | `CarryHung` (`prefer`) |
| `cablecoil` | a coil of sheathed cable in two ties, a plug on each end | fist, by its top | `CarryHung` (`prefer`) |
| `castnet` | a round casting net gathered up and hung by its middle: folds under a mesh of cords, the lead weights of its rim together at the foot, the hand line in turns at the top (a rent in it from `ragged`, weights lost at `torn`); thrown, it spreads to 2.5 m across. The net is a cord, `net` | fist, by its top; the other has its rim | `CarryHung`, `CastNet` |
| `whip` | a drover's whip of plaited hide: a bound handle of 32 cm and a thong of 2.15 m that thins all the way to a light cord at its end. A cord, `thong` | fist | `Crack` |
| `leadrope` | a rope for a beast: 1.75 m of soft plaited cord to a brass snap, a tail past the thumb. Cords `rope`, `tail` | fist | `Lead` |
| `sling` | a shepherd's sling: two plaited strings to a leather pouch with a round stone in it, which is gone when it is let go. A cord, `strings` | fist | `Sling`, `SlingQuick` |
| `lasso` | a coil of stiff rope, and off it a line with a noose that opens as it is whirled; it runs out to 9 m. A cord, `line` | the coil in one fist, the line in the other | `Lasso`, `CarryHung` (`prefer`) |
| `grapplinghook` | an iron with four claws on a line, off a coil that runs out to 14 m. A cord, `line` | as the lasso | `ThrowHook`, `CarryHung` (`prefer`) |
| `climbingrope` | a climber's rope of bright sheathed cord, coiled and bound, a steel snap link through it | fist, by its top: it hangs | `CarryHung` (`prefer`) |
| `firehose` | a brass branch with a lever and a black nozzle, and 2.7 m of thick woven hose that lies on the ground behind. A cord, `hose` | a fist round its handle, the other hand ahead on the pipe | `Hose` |
| `reins` | a pair of leather reins, one to each side of the bit, their ends over the thumb. Cords `near`, `off`, `ends` | both hands | `Ride`, `DriveCart` |
| `bellows` | the great bellows of a forge on a frame: two pear-shaped boards a metre long with pleated leather between, an iron nozzle, and over them a pole with a bar across its end. Part `pole` moves it all | stands; both hands on the bar | `Pump` |
| `anvil` | a smith's anvil on a block cut from a trunk: a face, a step and a horn, a square heel | stands; the work of `tongs` is laid on it | `Forge` |
| `minecart` | a mine's cart: a tub of planks bound with iron on four spoked wheels, heaped with ore. Parts `back` and `front` turn them | stands; both hands on the bar at its back | `Push` |
| `cellport` | the socket of a machine for one power cell: a steel box on a wall with a cradle, two clips and a lamp (part `lamp`, on while there is a cell in it) | on a wall, 1.2 m up | `SwapCell` |
| `linen` | a towel or a small sheet spread on a table, two stripes at each end; it folds in two and in two again (parts `leftfar`, `leftnear`, `near`, `flap`) | lies on a table, both hands on its corners | `Fold` |
| `nails` | a handful of forged nails, lying every way | open hand | `Give`, `Take` (`prefer`) |
| `stonehammer` | a mason's hammer: a short haft and a square block of iron | fist | `Chisel` (`prefer`) |
| `stonechisel` | an eight-sided bar of steel with a burred head and a toothed edge | fist | `Chisel` (`prefer`) |
| `ritetorch` | a ceremonial torch: a dark staff of 1.25 m with gilt bands and a petalled bowl of flame | fist | `HoldTorch`, `BearStandard` (`prefer`) |
| `skipole` | a ski pole of 1.2 m: a grip, a strap over the fist, a basket over the point | fist, one in each hand | `Ski` |
| `gavel` | a small turned hammer of hard wood, an auctioneer's or a judge's | fist | `Auction`, `Hammer` (`prefer`) |
| `sheepshears` | hand shears of one piece of spring steel, two broad three-cornered blades | fist | `Shear` |
| `brick` | a fired clay brick with old mortar on it | open hand | `Give`, `Take`, `Throw` (`prefer`) |
| `gladius` | a short broad sword: 50 cm of blade with a long point, a wooden guard, a bone grip and a ball pommel | fist | `Stab`, `Slash`, `Attack` (`prefer`) |
| `javelin` | a heavy javelin of 2 m: a wooden shaft, a block, a long thin iron shank (bent from `ragged`) and a small barbed head | fist a third of the way up | `ThrowSpear`, `SpearThrust`, `Stab` (`prefer`) |
| `trident` | a three-tined fishing spear of 1.9 m, each tine barbed (one bent at `torn`) | fist a third of the way up | `SpearThrust`, `Stab` (`prefer`) |
| `scutum` | a tall curved shield 1.05 m high and 60 cm across, faced in painted hide, bound in bronze, with an iron boss | left fist, on the bar behind the boss | `ShieldGuard`, `ShieldBlock` (`prefer`) |
| `amphora` | a two-handled clay jar with a pointed foot, carried in a rope sling through its handles | fist, it hangs | `CarryHung` (`prefer`) |
| `lyre` | a lyre of seven strings 64 cm high: a round sound box with a skin face, two bowed arms and a cross bar (a string gone from `ragged`) | left fist, on its nearer arm | `Strum` |
| `shovel` | a round-pointed shovel of a metre with a dished blade and a crossbar grip | fist on the crossbar | `Dig` (`prefer`) |
| `pitchfork` | a hay fork of a metre with three tines (one bent from `ragged`) | fist on the crossbar | `Pitch`, `Dig` (`prefer`) |
| `rake` | a garden rake with an iron head of twelve teeth, 1.17 m from the fist | both fists | `Sweep` (`prefer`) |
| `hoe` | a draw hoe: a broad blade on a bent neck, 1.17 m from the fist | both fists | `Hoe` |
| `paddle` | a wooden paddle of 1.65 m: a shaft with a knob at the top and a long blade with a painted tip (split at `torn`) | both fists, the upper under the knob, the blade's faces fore and aft | `Paddle` |
| `scythe` | a scythe: a snath of 1.4 m with a peg for the lower hand and 74 cm of curved blade at its heel | both fists | `Mow` |
| `sickle` | a reaping sickle: half a ring of blade, broad in the middle and drawn out to a point, on a short handle | fist | `Reap`, `Slash`, `Attack` (`prefer`) |
| `flail` | a threshing flail: a staff of 1.05 m and a beater of half a metre on a thong at its end, turned so that it lies flat on the floor when the staff comes down | both fists, near the end of the staff | `Thresh` |
| `masontrowel` | a bricklayer's trowel: a cranked neck and a flat pointed blade with a little mortar on it | fist | `Lay` (with a `brick` in the other hand) |
| `trowel` | a garden trowel: a cranked neck and a pointed scoop | fist | `Attack` (`prefer`) |
| `seedbag` | a sower's bag of sackcloth, heaped with seed (`seedbag_seed`) | hung from the fist by a short strap | `Sow` (`prefer`), `CarryHung` |
| `saw` | a carpenter's hand saw, 52 cm of toothed blade out along the knuckles | fist | `Saw` |
| `chisel` | a carpenter's chisel: a wooden handle hooped at its struck end, a steel blade to a bevelled edge 13.5 cm under the fist (mushroomed from `ragged`, a corner gone at `torn`) | fist, edge down | `Chisel`, in the left hand, with the `mallet` in the right |
| `stamp` | a turned handle on a round brass die with a device cut in its face, 4.4 cm across, held by the handle with the die under the fist: 8.5 cm down from the grip, to -Y. It presses wax or prints ink | fist | `Stamp` |
| `inkwell` | a square glass inkwell with a brass collar and its lid thrown back, a quill standing in it, on the open hand or on a desk: 5.5 cm wide. The ink is a mesh of its own (`inkwell_drink`) | open hand | `Give`, `Take` (`prefer`) |
| `ledger` | a merchant's ledger open on the hand as the `book` is: columns of figures between red rules, a ribbon down its middle, brass at its corners. 34 cm wide open | open hand | `Read` (`prefer`) |
| `abacus` | a counting frame of nine rods, two beads above its bar and five below on each, set at some sum: on the open hand, its face to +Z and its top to +Y, 26 cm by 15 | open hand | `Read` (`prefer`) |
| `megaphone` | a megaphone by the grip under it: its mouthpiece where the head of a `microphone` is, 9 cm past the thumb, its horn 34 cm forward from there and 21 cm across at its mouth | fist | `Announce` (`prefer`) |
| `ticket` | a printed ticket with a stub to tear off along a row of holes, on the open hand: 5.5 by 12 cm (torn off at the stub once it has been used) | open hand | `ShowPapers`, `Give`, `Take` (`prefer`) |
| `bankcard` | a plastic card with a chip, a row of raised figures and three bars in its corner, pinched by one end as the `keycard` is: 8.6 by 5.4 cm | two fingers | `ShowPapers`, `Give`, `Take`, `Swipe` (`prefer`) |
| `chalk` | a stick of white chalk in the fingertips, worn slanting at the end that writes (a stub once it is not new). `Write`, `TakeNotes` on the `slate` | two fingers | `TakeNotes` (`prefer`) |
| `paintbrush` | a long hog-hair brush in the fingertips, a dab of colour on its point: the hairs 9 cm out past them, the handle back over the hand. `PaintPicture`, with the `palette` in the other hand | two fingers | `PaintPicture` |
| `palette` | a painter's palette on the left forearm, the thumb through its hole and two spare brushes in the fingers: a kidney of varnished wood 34 cm long, eight dabs of colour round its edge and a smear in its middle. Its face to +Z, its long end to +Y | open hand | `PaintPicture` |
| `easel` | a painter's easel on three legs with a canvas on its ledge, half a landscape on it: the canvas 62 by 50 cm, its middle 1.24 m up, leaning back 8 degrees. It stands before whoever paints, the picture to -Z | stands where it is used | `PaintPicture` |
| `claytablet` | a pillow of baked clay pressed all over with rows of wedges, on the open hand as the `book` is: 9 by 13 cm, a corner broken from an old one. `Read`, and `TakeNotes` with the `stylus` | open hand | `Read`, `TakeNotes` (`prefer`) |
| `papyrus` | a roll of papyrus opened between its two ends, columns of small signs and a painted figure on it, no rods to it: on the open hand as the `scroll` is, but unrolled from side to side, 30 cm of it | open hand | `Read` (`prefer`) |
| `cheese` | a wedge cut from a round cheese, 11 cm from its point to its rind, holes in the cut face, lying on the open hand (nibbled at the point once it is not new) | open hand | `Give`, `Take` (`prefer`) |
| `chopsticks` | two lacquered chopsticks held together near their thick ends, their points 17 cm out past the thumb and a grain apart, a morsel between them (a mesh of its own, `chopsticks_food`). `Eat`, with the `ricebowl` in the other hand | fist | `Eat` (`prefer`) |
| `teacup` | a thin china cup held by its ear, with a ring of flowers and a gilt lip: the cup is ahead of the fist, to its +Z, 8.6 cm across and as high as the fist. The tea is a mesh of its own (`teacup_drink`) | fist | `SipTea` |
| `saucer` | the saucer of the `teacup`, with its ring for the foot of the cup and a small spoon on its edge: held level from under on the open fingers as a `bowl` is, 14 cm across | open hand | `SipTea` |
| `messtin` | a soldier's mess tin with its wire handle folded round under the rim, half full of stew, level on the open fingers as a `bowl` is: 17 cm long, 5 cm deep. The stew is a mesh of its own (`messtin_food`) | open hand | `Eat` (`prefer`) |
| `rationpack` | a day's ration in a sealed pouch with a notch to tear it by, a label and a stock number on it, lying on the open hand: 12 by 17 cm (torn open and half flat once it is not new) | open hand | `Give`, `Take` (`prefer`) |
| `lunchbox` | a tin lunch box with a domed lid for its flask, two clasps and a handle, hung from the fist by it: its foot 24 cm from the fist to +Z, 26 cm long | fist; hangs from it | `CarryHung` (`prefer`) |
| `ricebowl` | a small glazed bowl on a foot ring, heaped with rice: held up on the open fingers as the `bowl` is, 12 cm across. The rice is a mesh of its own (`ricebowl_food`). `Eat`, with the `chopsticks` | open hand | `Eat` (`prefer`) |
| `skewer` | a wooden skewer with five pieces of roast meat and peppers on it, its point 25 cm out past the thumb (two pieces gone once it is not new) | fist | `Eat` (`prefer`) |
| `whisk` | a balloon whisk of eight wires on a turned handle, its round end 24 cm out past the thumb | fist | `Stir` (`prefer`) |
| `quern` | a saddle quern: a slab of rough stone hollowed along its middle, 46 cm long, its near end propped up on a cobble, meal heaped at its far end and grain at its near one; the rubbing stone is a part of its own (part `rubber`) and goes along it under both hands. It stands on the ground before whoever kneels at it, its far end to +Z | stands where it is used | `GrindQuern` |
| `gourd` | a dried gourd with two bellies, a cord round its waist and a stopper on it, held by the neck as the `bottle` is: its mouth 10 cm out past the thumb | fist | `Swig` (`prefer`) |
| `thermos` | a steel flask that keeps what is in it hot, held round its middle with its cup off: 28 cm tall, the mouth of it 10 cm out past the thumb | fist | `Swig` (`prefer`) |
| `servingdish` | a long platter with a roast fowl on a bed of greens, two lemons by it, borne level on the open hand as the `tray` is: 40 cm long, its long way along the grip's Z. The fowl is a mesh of its own (`servingdish_food`) | open hand | `CarryTray` (`prefer`) |
| `washtub` | a round tub of staves on a three-legged stool, its rim 74 cm up and 62 cm across, full of suds (`washtub_water`, `washtub_suds`), a shirt over its far side. It stands before whoever washes, who is at its -Z; the `washboard` stands in it | stands where it is used | `WashClothes` |
| `washboard` | a ribbed zinc board in a wooden frame with two feet and a rail across its top, 56 cm tall and 32 wide: it stands on its feet, its ribs to -Z and leaning back from whoever scrubs on it | stands where it is used | `WashClothes` |
| `featherduster` | a bunch of soft feathers on a turned handle, their ends 36 cm out past the thumb (thin on an old one) | fist | `Dust` |
| `matchbox` | a small box of matches on the open hand, pushed half open on a row of red heads, one match lying across it: 5 by 8 cm | open hand | `Give`, `Take` (`prefer`) |
| `chamberstick` | a candle in a broad low dish with a ring to carry it by, for the way up to bed: the fist has the ring, the dish is ahead of it to +Z, the flame 19 cm above the fist (a stub once it is not new) | fist | `HoldTorch`, `Bless` (`prefer`) |
| `pillow` | a feather pillow in a striped tick with a frill along its ends, 56 by 40 cm, borne upright against the chest: its middle 24 cm under the grip point | fist | `CarryArms` (`prefer`) |
| `clothesiron` | a flat iron with a wooden handle over it, its sole 10.5 cm from the fist to +Z and its point to +Y: turn +Z down to press with it. `Iron`, over cloth laid on a table; it hangs from the fist in `CarryHung` | fist; hangs from it | `Iron`, `CarryHung` (`prefer`) |
| `spindle` | a drop spindle on its thread: a cloud of combed wool in the fist, the thread 40 cm down from it, and the stick with the yarn wound on it and a round whorl near its foot. It hangs to +Z, its foot 68 cm from the fist | fist; hangs from it | `Spin` |
| `knitting` | a wooden knitting needle with a hand of knitting on it, ribbed and striped: the needle in the left fist, its point 15 cm out past the thumb, the piece hanging to +Z from the stitches on it, 24 cm of it, and the yarn off its end. The other needle is the `knitneedle` | fist | `Knit` |
| `knitneedle` | the second needle of the `knitting`, in the right fist: its point 15 cm out past the thumb | fist | `Knit` |
| `comb` | a comb of horn 19 cm long, held by its end: its teeth from the thumb outwards, their points to +Z (gaps in an old one) | fist | `Comb` |
| `hairbrush` | a hair brush with an oval back and a turned handle, its bristles to +Z, 10 cm out past the thumb | fist | `Comb` (`prefer`) |
| `razor` | a cut-throat razor opened out, its tang in the fist and its scales folded back over the knuckles: the blade 5 to 12 cm out past the thumb, its edge to +Z. `Shave`, with the `handmirror` | fist | `Shave` |
| `handbell` | a brass bell on a turned handle, held by the handle: its mouth 17.5 cm out past the thumb and 11 cm across, the clapper a part of its own (part `clapper`) that swings in it. A town crier's, a school's, a butler's | fist | `RingBell` |
| `parasol` | a sunshade of thin stuff with a scalloped, fringed edge on a slim shaft, a knob to its handle: 80 cm across, its top 78 cm over the fist (a panel gone from a torn one) | fist | `Umbrella` (`prefer`) |
| `baby` | a sleeping baby wrapped to the chin in a blanket, a band wound round it and a cap on its head: 50 cm long, the crown to +Y and the face to +Z, its middle at the origin. It is borne on the chest in both arms (`Cradle`), its head in the crook of the left one | open hand | `Cradle` |
| `doll` | a rag doll in an apron, wool for its hair and two buttons for its eyes, lying along the open hand with its legs over the fingertips: 26 cm long (an eye lost once it is not new) | open hand | `Give`, `Take` (`prefer`) |
| `toyhorse` | a painted wooden horse on a board with four wheels and a string to pull it by, standing on the open hand, its head to the fingertips: 13 cm long (a wheel gone once it is worn out) | open hand | `Give`, `Take` (`prefer`) |
| `twomansaw` | a cross-cut saw for two, 1.3 m of blade with an upright handle at each end: one handle in the fist, the blade out along the knuckles (+Z), its teeth down (-Y) on a belly that curves. The far handle is another's | fist | `Saw` (`prefer`) |
| `billhook` | a hedger's bill: a wooden handle and a broad blade that ends in a beak, 31 cm out past the thumb, its edge and the point of the beak to +Z. `Slash`, `Attack`; `Prune` cuts back a hedge with it | fist | `Attack`, `Prune`, `Slash` (`prefer`) |
| `winnowbasket` | a broad shallow basket of split cane, 54 cm across, held level by its rim in both fists: the right one has it here, +Y ahead along the rim and +Z up, the middle of it 27 cm to -X and the other hand as far again. The grain in it is a part of its own (part `grain`) that goes up in the air as it is tossed | fist | `Winnow` |
| `diggingstick` | a digging stick a metre long, held by the short bar across its top as a `spade` is: the bar in the fist (along Y), the stick out along the knuckles (+Z) to a point hardened in fire, a peg on it for the foot | fist | `Dig` (`prefer`) |
| `dibber` | a planting stick: a short thick peg with an iron point and a crook of a handle, held with its point down out of the bottom of the fist (-Y), 21 cm of it | fist | `Plant` (`prefer`) |
| `handfork` | a small garden fork: a wooden handle in the fist, a cranked neck and three flat tines 25 cm out past the thumb, hollow to the grip's +Z as the `trowel` is (a tine bent on an old one) | fist | `Plant` (`prefer`) |
| `splittingmaul` | a long-hafted maul for splitting logs, held near the end of its haft: a head as heavy as a hammer's and as sharp as a blunt axe's, 63 cm out past the thumb, its edge to +Z and its hammer face the other way, for a `wedge` | fist | `Chop`, `Smash` (`prefer`) |
| `wedge` | an iron wedge for splitting wood or stone, stood on its edge and held round its middle: its burred head 8 cm over the fist and its edge 13.5 cm under it, across the grip's X | fist | `Chisel` (`prefer`) |
| `milkingstool` | a low stool of a round board on three splayed legs, a hand hole through the board, as high as `tall` says (32 cm where it says nothing). Its foot at the origin, the middle under whoever sits | stands where it is used | `Milk` |
| `churn` | a tall churn of staves that narrows upward, 62 cm to its lid, and the dash that goes up and down through it: a stick with the hands on it, its top 1.0 m up when it is down (part `dash`, 24 cm of way). It stands on the floor with its foot at the origin | stands where it is used | `Churn` |
| `goad` | a drover's goad: a long light stick of 1.75 m with a small iron point, held a third of the way up, the point 1.15 m out past the thumb | fist | `SpearThrust` (`prefer`) |
| `feedbucket` | a squat rubber bucket of grain and chopped straw for a horse or a cow, hung from the fist by its wire bail: its foot 37 cm from the fist to +Z, 32 cm across. The feed is a mesh of its own (`feedbucket_feed`) | fist; hangs from it | `CarryHung` (`prefer`) |
| `eggbasket` | a round basket of wire with a dozen eggs in it on straw, hung from the fist by its wire handle: its foot 33 cm from the fist to +Z, 25 cm across. The eggs are a mesh of their own (`eggbasket_eggs`). `CarryHung`, or in the crook of an elbow, `CarryCrook` | fist; hangs from it | `CarryHung`, `CarryCrook` (`prefer`) |
| `gardenhose` | a garden hose with a watering lance on it: the grip upright in the fist with a trigger before the fingers, the lance ahead of the knuckles (+Z) to a rose 24 cm out, and 1.9 m of hose from under the fist that hangs to the ground and lies there (the cord `hose`) | fist | `Water` (`prefer`) |
| `plough` | a plough for one beast or two: a pair of long wooden handles, an iron share and a turned mouldboard behind a coulter, and a beam ahead to a hook the traces go to. It stands in its furrow with the ground under the two handle ends at the origin, whoever ploughs behind it at -Z, the beasts ahead; 92 cm to the hands, or as `tall` says | stands where it is used | `Plough` |
| `creel` | an angler's creel: a wicker basket with one flat side, a lid with a hole to drop a fish through and a strap, hung from the fist by the strap: its foot 40 cm from the fist to +Z, 30 cm long | fist; hangs from it | `CarryHung` (`prefer`) |
| `fishstring` | three fresh fish on a loop of cord through their gills, hung from the fist by a stick across the top of it: the longest tail 62 cm from the fist to +Z. `CarryHung`; `RaiseLantern` holds the catch up | fist; hangs from it | `RaiseLantern`, `CarryHung` (`prefer`) |
| `snare` | a wire snare on its peg, on the open hand: a running loop 13 cm across, a twist of wire and a notched peg with its cord wound on it. Set with `SetSnare`; handed over with `Give` and `Take` | open hand | `SetSnare`; `Give`, `Take` (`prefer`) |
| `jawtrap` | a steel trap with two toothed jaws, a spring at each end, a plate in the middle and a chain to a stake: it stands on the ground, the jaws hinged along X. They stand shut (parts `near` and `far`, each laid down flat at the end of its way: near to -Z, far to +Z) | stands where it is used | `SetTrap` |
| `gamebird` | a brace of game: one shot bird hung from the fist by its feet, its wings fallen open and its head down, a ring round its neck and a long tail up past the fist: the bill 50 cm from the fist to +Z | fist; hangs from it | `RaiseLantern`, `CarryHung` (`prefer`) |
| `rabbit` | a wild rabbit brought home from the snares, hung from the fist by its hind legs: its ears 56 cm from the fist to +Z, a white scut and a pale belly | fist; hangs from it | `RaiseLantern`, `CarryHung` (`prefer`) |
| `bola` | three stones in rawhide on three plaited cords that are knotted together in the fist, to be whirled overhead and thrown at a beast's legs: 66 cm of cord. They swing from the fist, and spread as they fly (the cord `strings`); let go (`cordOf(bola).loose()`, which `Sling` does at its `launch`) the whole of it is gone from the hand | fist | `Sling` (`prefer`) |
| `boomerang` | a throwing stick: a flat bent blade of hard wood 46 cm from tip to tip, held by one end with the bend out past the thumb and the other arm to +Z, bands painted across it. `Throw`; at close quarters `Attack` | fist | `Throw` (`prefer`) |
| `atlatl` | a board that makes an arm longer, and the light dart it throws: the board back from the fist (-Y) to a hook 46 cm behind, the dart lying along it to +Z with its butt in the hook and its point 1.2 m out past the thumb (part `dart`, which turns on the hook as the board is swung up, and is gone when it is thrown) | fist | `Atlatl` |
| `falcon` | a hunting falcon on a gloved fist: it stands on the thumb and the forefinger with its breast to +Z, 36 cm from its feet to its crown, leather jesses from its legs down into the fist and a bell on one. Its head turns (part `head`) and its wings open (parts `left` and `right`). The glove is worn: `hawkglove` | fist | `Falcon` |
| `plumbline` | a brass bob on a chalked line, hung from the fist by the reel the line is wound on: the point of the bob 62 cm from the fist to +Z. It hangs still and says what is upright | fist; hangs from it | `RaiseLantern`, `CarryHung` (`prefer`) |
| `spiritlevel` | a level 60 cm long, held by one end: a yellow bar with a vial of green spirit in its middle and one across its near end, where it is looked at 10 cm out past the thumb, all of them seen from +Z | fist | `Examine` (`prefer`) |
| `tapemeasure` | a steel tape run out of its case, flat on a table under the flat of the left hand as the `rule` is: the tape 50 cm out to the right (-X) with a hook at its end, its marked face up to the palm, the case on the table outside the hand | open hand | `Measure` (`prefer`) |
| `brace` | a carpenter's brace: a round pad in the fist that leans on it, and under that the crank (part `crank`, which goes round) with its handle 9.5 cm out to +Z and 16 cm down, a chuck and an auger bit whose point is 42 cm under the pad (-Y) | fist | `Bore` |
| `handplane` | a smoothing plane held by the handle at its back: the handle upright in the fist, the plane ahead of it (+Z) 25 cm long with a round knob for the other hand 16 cm on, its sole 7.4 cm under the fist, a shaving curling out of its mouth (`handplane_shaving`) | fist | `Plane` |
| `adze` | a carpenter's adze, held near the end of its curved haft as the `axe` is: its blade across the haft, 60 cm out past the thumb and turned to +Z, its edge along X. It hollows and squares timber | fist | `Chop` (`prefer`) |
| `broadaxe` | a hewing axe with a blade as broad as two hands, flat on one side, for squaring a log: held near the end of its haft, the head 52 cm out past the thumb, its edge to +Z and 24 cm long | fist | `Chop`, `Smash` (`prefer`) |
| `pulleyblock` | a wooden pulley block with an iron hook and a rope through it, hung from the fist by the hook: its foot 34 cm from the fist to +Z, the rope's two ends below it | fist; hangs from it | `CarryHung` (`prefer`) |
| `paintroller` | a paint roller: a ribbed handle in the fist, a bent wire frame and a woolly roller 23 cm wide across the far end of it, 19 cm out past the thumb, its side to +Z on the wall | fist | `Paint` (`prefer`) |
| `handfile` | a flat steel file with a wooden handle in the fist, its cut faces to +Z and -Z, its end 30 cm out past the thumb, where the other hand leads it | fist | `File` |
| `awl` | a saddler's awl: a pear of a handle in the fist and a steel point 11 cm out past the thumb. It makes the holes a needle goes through | fist | `Repair` (`prefer`) |
| `leatherknife` | a saddler's round knife: a short handle in the fist and a half moon of a blade 13 cm across at the end of it, its edge all round the far side, 14 cm out past the thumb | fist | `Slice` (`prefer`) |
| `loom` | a standing loom: two posts and a beam 1.75 m up with the threads of the warp hung straight down from it in one sheet at Z = 0, the finished cloth on the beam below, woven up to 1.03 m; and the rod that lifts every other thread, on two pegs (part `rod`: 10 cm out to -Z). Whoever weaves stands before it at -Z. `Weave`, with the `shuttle` | stands where it is used | `Weave` |
| `shuttle` | a boat of polished wood with a bobbin of yarn in it, held by its middle: 26 cm from point to point along Y, the bobbin seen from +Z. `Weave` passes it through the `loom` | fist | `Weave` |
| `distaff` | a distaff: a stick 88 cm long with a cone of combed wool dressed on its top half and a ribbon wound round it, its foot at the origin and its wool up +Y. It is stuck through the belt at the left side and held there by the elbow, the hands free: `Spin` has it so, with the `spindle` | fist | `Spin` |
| `potterswheel` | a kick wheel in a low frame with a pot of wet clay on it, the head of it 63 cm up: the head, the shaft and the heavy wheel for the foot go round together (part `wheel`: once), and the wall of the pot is drawn up out of it (part `wall`, 7 cm). A bowl of water and a sponge at the right. The potter sits at -Z, a knee either side | stands where it is used | `ThrowPot` |
| `solderingiron` | a soldering iron: a cork-ribbed handle in the fist, a guard and a hot copper bit 19 cm out past the thumb, a length of its cord out of the bottom | fist | `Repair`, `Weld` (`prefer`) |
| `anglegrinder` | a grinder held round its body: the motor in the fist, the head out past the thumb with a thin cutting disc that stands along the grip, its rim 24 cm out and 9 cm to +Z, half in a guard, and a side handle to -X | fist | `Weld` (`prefer`) |
| `boltcutters` | bolt cutters 80 cm long with their handles closed, both in the fist at the near end, the other hand on them a forearm on: short heavy jaws 60 to 70 cm out past the thumb. They open a lock or a fence. `Lever`; a blow with `Attack` | fist | `Attack`, `Lever` (`prefer`) |
| `drillsteel` | a miner's drill for the left hand: a bar of eight-sided steel, its burred head 8 cm over the fist and its star-shaped bit 13.5 cm under it, struck and turned, struck and turned. `Chisel`, with the `drillhammer` | fist | `Chisel` (`prefer`) |
| `drillhammer` | the miner's hammer for one hand: a short ash haft and a head of two round faces to +Z and -Z, 26 cm up from the fist as the mallet's are. `Chisel`, with the `drillsteel`; `Hammer` | fist | `Hammer`, `Chisel` (`prefer`) |
| `goldpan` | a prospector's pan of black iron, 38 cm across, held level by its rim in both fists: the right one has it here, +Y ahead along the rim and +Z up, the middle of it 19 cm to -X. Water (`goldpan_water`), gravel, and a few bright grains in the crook of it | fist | `Pan` |
| `dynamite` | a paper-wrapped stick of explosive in the fist with a short fuse alight at its top (`dynamite_glow`: hide it for one that is not lit): 20 cm long. `Throw`; put down with `Give`, handed on with `Take` | fist | `Give`, `Take`, `Throw` (`prefer`) |
| `geohammer` | a hammer all of one piece of steel with a rubber grip: a square face to +Z and a pick to -Z, 26 cm up from the fist. It breaks rock and looks inside. `Hammer`, `Chisel`; a blow with `Attack` | fist | `Attack`, `Hammer`, `Chisel` (`prefer`) |
| `sampletube` | a core of rock in a clear tube with a steel cap at each end and a label, held by its lower part: its middle 10 cm out past the thumb, 27 cm long. `Examine` holds it to the light; `Give`, `Take` | fist | `Give`, `Take`, `Examine` (`prefer`) |
| `mininglaser` | a heavy cutting laser for rock, held as a long gun is: a body in warning stripes with a cooling jacket of rings before it, a big lens where the `rifle` has its muzzle, a brace for the shoulder and a cable from its heel | fist | `AimRifle`, `AimKneel`, `FireKneel`, `FireRifle` (`prefer`) |
| `saddlebag` | a pair of leather saddlebags joined by a broad yoke, taken off the horse and hung over the fist by the yoke: a bag to each side of it, their feet 47 cm from the fist to +Z | fist; hangs from it | `CarryHung` (`prefer`) |
| `ridingcrop` | a short stiff whip for a rider: a leather grip in the fist, a loop for the wrist and 52 cm of plaited shaft past the thumb to a flat keeper | fist | `Slash` (`prefer`) |
| `puntpole` | a pole of 4.3 m to push a flat boat along with, held at its middle: 2.2 m of it below the fist (-Y) to an iron shoe with two prongs, the wet end darker | fist | `Pole` |
| `tiller` | the head of a boat's rudder with its tiller, on a piece of the stern: the bar comes ahead (+Z) 1.05 m from the rudder post to a turned end 86 cm over the boards, where the hand is (part `bar`: 24 degrees over to the left, and with a negative amount to the right). The post stands at the origin | stands where it is used | `Steer` |
| `sextant` | a brass sextant held by the handle at its back: a frame of a sixth of a circle with its arm and scale, two mirrors and dark glasses, and a small telescope along Y whose eyepiece is 16 cm out past the thumb as the spyglass's is | fist | `Spyglass` (`prefer`) |
| `hourglass` | an hourglass between two turned plates on three pillars, standing on the open hand: 16 cm tall, the sand (`hourglass_sand`) half run through | open hand | `Give`, `Take` (`prefer`) |
| `tentpole` | three ash poles 1.8 m long strapped together with brass spigots at their ends, carried on a shoulder as the `timber` is: the fist round them in front of the collarbone | fist | `CarryShoulder` (`prefer`) |
| `tentpeg` | a wooden tent peg with a notch for its rope, held upright round its middle to be driven: its struck head 8 cm over the fist and its point 13.5 cm under it, the notch to +Z. `Chisel` with a `mallet` drives it | fist | `Chisel` (`prefer`) |
| `iceaxe` | a climber's ice axe, held near the spike at its foot: a steel shaft and a head 56 cm out past the thumb with a toothed pick drooping to +Z and an adze to -Z, a loop of webbing for the wrist. `Mine` cuts ice with it; `Attack` | fist | `Attack`, `Mine` (`prefer`) |
| `passport` | a small stiff-covered booklet with a gilt device on its front and a slip looking out of its pages, on the open hand: 9 by 12.5 cm | open hand | `ShowPapers`, `Give`, `Take` (`prefer`) |
| `horsebow` | a short bow of horn and sinew for the saddle, 1.2 m from tip to tip, its ends turned forward away from the string (which lies along them until it is drawn), braced and drawn as the `bow` is and by the same hands: the grip in the fist, the string 16 cm to +Z, the arrow its own | fist | `Shoot` (`prefer`) |
| `pike` | a pike 3.7 m long for a wall of them: an ash shaft held a fifth of the way up as the `spear` is, two iron strips down from a small sharp head 3 m out past the thumb. `SpearGuard`, `SpearThrust`; upright in `BearStandard` | fist | `BearStandard`, `SpearThrust`, `SpearGuard` (`prefer`) |
| `glaive` | a blade on a pole, 2.35 m in all: a broad knife with one edge (+Z), a hook on its back for a rider's collar and a straight point above, held a third of the way up as the `halberd` is | fist | `BearStandard`, `Stab`, `GreatSlash`, `SpearThrust`, `SpearGuard`, `StaffStrike` (`prefer`) |
| `lance` | a horseman's lance 3.1 m long: thick where the hand is, a round iron plate before the fist, the butt back under the arm (-Y) and the shaft tapering to its point 2.6 m out past the thumb, painted in a spiral. `Couch`; upright in `BearStandard` | fist | `Couch`, `BearStandard` (`prefer`) |
| `falchion` | a broad single-edged sword that widens to its end, for chopping: a short guard, 62 cm of blade out past the thumb, its edge to +Z and its back clipped at the point. `Slash`, `Attack`, beside a `shield` | fist | `Attack`, `Slash`, `ShieldGuard`, `ShieldBlock`, `ShieldBash` (`prefer`) |
| `warflail` | a spiked iron ball on 27 cm of chain at the end of a bound haft 42 cm out past the thumb. The chain is a cord (`chain`) and the ball swings on it. `Attack`, beside a `shield` | fist | `Attack`, `ShieldGuard`, `ShieldBlock`, `ShieldBash` (`prefer`) |
| `morningstar` | a club with a round iron head set all over with spikes, 48 cm out past the thumb, and one long spike on top. `Attack`, beside a `shield` | fist | `Attack`, `ShieldGuard`, `ShieldBlock`, `ShieldBash` (`prefer`) |
| `fightnet` | the net of a fighter of the arena, gathered up and hung from the fist by its middle: a wide mesh of thick cord with leads round its rim, its foot 56 cm from the fist to +Z. Thrown (`cordOf(fightnet).fly(at)`, which `CastNet` does) it spreads and lies over whoever it falls on, the line still in the hand. With the `trident`; `CarryHung`, `CastNet` | fist; hangs from it | `CarryHung`, `CastNet` (`prefer`) |
| `buckler` | a small round shield of iron 32 cm across with a deep boss over the fist: held by the bar behind the boss, its face before the knuckles (+Z) | fist | `ShieldGuard`, `ShieldBlock`, `ShieldBash` (`prefer`) |
| `knuckledusters` | four iron rings in a row on a bar that lies in the palm: the fingers go through the rings, and their studs stand before the knuckles (+Z). For the right fist or the left | fist | `Punch`, `Uppercut` (`prefer`) |
| `chain` | seventy centimetres of heavy chain with a turn of it round the fist: it hangs and swings from the hand (the cord `links`). For a gate, a dog or a fight. `Attack`; `Crack` swings it low | fist | `Attack`, `CarryHung`, `Crack` (`prefer`) |
| `brokenbottle` | a bottle held by its neck with the bottom knocked off it: a ring of glass teeth 17 cm out past the thumb | fist | `Attack`, `Stab` (`prefer`) |
| `boneclub` | the thigh bone of something big: the narrow end in the fist and the two knuckles of the joint 42 cm out past the thumb | fist | `Attack`, `Smash` (`prefer`) |
| `obsidianclub` | a flat club of hard wood with blades of black volcanic glass set along both its edges (+Z and -Z): 58 cm out past the thumb, a carved band and a wrist loop at its foot | fist | `Attack`, `Slash`, `Smash` (`prefer`) |
| `khopesh` | the sickle sword of the river kingdoms, cast in one piece of bronze: a straight shank and then a deep curve, its edge on the outside of it (+Z), 52 cm out past the thumb. `Slash`, `Attack`, beside a `shield` | fist | `Attack`, `Slash`, `ShieldGuard`, `ShieldBlock`, `ShieldBash` (`prefer`) |
| `tomahawk` | a light axe for the hand or the air: a straight haft bound with hide and two feathers on a thong, a small iron head 34 cm out past the thumb, its edge to +Z and a spike behind | fist | `Attack`, `Throw`, `ShieldGuard`, `ShieldBlock`, `ShieldBash` (`prefer`) |
| `chainblade` | a sword that is a saw: an engine block with a guard over the fist, and 62 cm of bar with a toothed chain running round it, its teeth to +Z and -Z | fist | `Attack`, `Slash`, `GreatSlash` (`prefer`) |
| `vibroknife` | a fighting knife with a cell in its hilt and an edge that hums: a ribbed grip, a stub of a guard and a clipped blade 23 cm out past the thumb with a lit line along its edge (+Z) | fist | `Attack`, `Slash`, `Stab` (`prefer`) |
| `throwaxe` | a short axe made to be thrown: a haft that swells to its foot and a head that rises to its point, 32 cm out past the thumb, its curved edge to +Z | fist | `Attack`, `Throw` (`prefer`) |
| `firebottle` | a bottle of petrol with a burning rag stuffed in its neck, held round its body: the neck and the flame past the thumb (`firebottle_glow`: hide it for one that is not lit yet), 24 cm of glass. `Throw`; `Give`, `Take` | fist | `Give`, `Take`, `Throw` (`prefer`) |
| `blunderbuss` | a short flintlock gun with a brass barrel that opens like a trumpet, held as a long gun is: the wide mouth where the `rifle` has its muzzle | fist | `AimRifle`, `AimKneel`, `FireKneel`, `FireRifle` (`prefer`) |
| `rocketlauncher` | a tube a metre long for the shoulder: a trigger grip in the right fist under it and a second grip for the other hand 17 cm ahead, the tube 11.5 cm over the fist, a pad for the shoulder behind, a sight on its left side, the nose of the rocket out of its front (part `rocket`, which `ShoulderFire` sends off) and a flared vent behind | fist | `ShoulderFire` |
| `flamethrower` | the lance of a flamethrower, held as the branch of a fire hose is: a fist round its handle and the other hand on it 27 cm ahead, a pilot light under its mouth 62 cm out past the thumb (`flamethrower_glow`), a valve wheel, and an end of armoured hose behind the fist for a tank on the back | fist | `Hose` (`prefer`) |
| `flaregun` | a signal pistol with one wide barrel that breaks open, bright so that it is found in a wreck: the grip in the fist and the muzzle where the `pistol` has its own | fist | `AimPistol`, `FirePistol` (`prefer`) |
| `railgun` | a long gun that throws a dart between two charged rails: an open frame with lit coils clamped along it, a bank of capacitors under the breech and a shoulder plate, held as a long gun is, its muzzle where the `rifle`'s is | fist | `AimRifle`, `AimKneel`, `FireKneel`, `AimProne`, `FireProne`, `FireRifle` (`prefer`) |
| `censer` | a pierced brass bowl of glowing incense under a tall pierced lid, hung on three chains from a ring in the fist: its foot 62 cm from the fist to +Z, along the chains. What glows in it is a mesh of its own (`censer_glow`). It is a part (`swing`, 40 degrees ahead at 1 and as far back at -1) that goes to and fro in the fist, which `SwingCenser` does | fist; hangs from it | `SwingCenser`, `CarryHung` (`prefer`) |
| `offeringbowl` | a footed bowl of beaten metal on the open hand, heaped with fruit, flowers and coins (`offeringbowl_gift`: hide it for an empty bowl): 16 cm across | open hand | `Give`, `Take` (`prefer`) |
| `incense` | three thin sticks of incense held together by their red ends in the fist, their tips glowing 27 cm out past the thumb (`incense_glow`). `Bless`, `Pray`; `Give` | fist | `Bless` (`prefer`) |
| `ritualknife` | a knife that is not for bread: a waved double-edged blade 25 cm out past the thumb with signs cut down it, a crescent of a guard, a stone in the pommel | fist | `Bless`, `Slash`, `Stab` (`prefer`) |
| `runestones` | a handful of flat river stones with a sign cut in each, on the open hand: what is cast on the `runecloth` to be read. `CastLots`; `Give`, `Take` | open hand | `CastLots`, `Give`, `Take` (`prefer`) |
| `runecloth` | a square of cloth 44 cm across with a ring worked on it, laid on the ground or a table before whoever casts the `runestones`; the stones as they have fallen are a part of its own (part `cast`, not shown until they are thrown) | stands where it is used | `CastLots` |
| `fatecards` | three long picture cards fanned on the open hand, a sun, a tower and a moon on them, the backs of the rest of the deck under them | open hand | `Give`, `Take`, `Deal` (`prefer`) |
| `stateorb` | a golden globe 9 cm across with a jewelled band round it and another over its top, and a rayed star standing on that, on the open hand: carried before a throne beside the `sceptre` | open hand | `Give`, `Take` (`prefer`) |
| `crookofoffice` | a short shepherd's crook banded in blue and gold, 48 cm of it, held by its foot: its hook 40 cm out past the thumb and turned to +Z. A king of the river kingdoms has it in one hand and the `flailofoffice` in the other. `HoldRegalia`; `Bless` | fist | `HoldRegalia`, `Bless` (`prefer`) |
| `flailofoffice` | a short staff with three beaded strands on it, banded in blue and gold: the staff 40 cm, the strands falling from its head 30 cm out past the thumb back over the shoulder (to -Z) | fist | `HoldRegalia` |
| `heraldtrumpet` | a straight silver trumpet 1.15 m long with a fringed banner hung under it: the fist round it just under the mouthpiece, which is 9 cm out past the thumb, the tube running on through the hand (-Y) to its bell | fist | `BlowHorn` (`prefer`) |
| `laurelwreath` | a wreath of green leaves on a bent twig, open at the front, with a ribbon at the back, laid on the open hand: 21 cm across. What is set on the head of whoever has won | open hand | `Give`, `Take` (`prefer`) |
| `spiritdrum` | a shallow frame drum held from behind by a cross of thongs with a short handle: a painted skin 36 cm across with a sun, beasts and people on it, iron rings and feathers on its rim, its face to the grip's -X as the `handdrum`'s is | fist | `Drum` (`prefer`) |
| `corkscrew` | a turned wooden handle across the fist and a steel worm out between the fingers (+Z), 8 cm to its point. Somebody forgot it, and there are eleven people on the beach. `Give`, `Take`; `Stab`, in a kitchen | fist | `Give`, `Take` (`prefer`) |
| `nutcracker` | two jointed arms of plated iron, ridged where the nut goes, both in one fist with a walnut between them past the thumb. `Give`, `Take`; `Repair` when there is none and a nut has to be turned | fist | `Give`, `Take` (`prefer`) |
| `rugbeater` | a bent cane beater: 38 cm of bound handle and stem, and then a knot of loops as broad as a tray, 72 cm in all. Every child in the street knows the sound of it | fist | `Attack`, `Slash` (`prefer`) |
| `soap` | a bar of soap 9 cm long on the open palm, a word pressed into it that has nearly been washed away, some suds. `Give`, `Take`; `Wash` | open hand | `Give`, `Take` (`prefer`) |
| `chamberpot` | a glazed pot with a roll of a rim, one handle and a lid, carried hanging from the fist by the handle, a little away from oneself | fist; hangs from it | `CarryHung`, `SetDownPail` (`prefer`) |
| `typewriter` | a black office typewriter with four rows of round keys, a basket of type bars, a roller with half a letter in it and a lever to push it back with (`carriage` slides it): stood on a table with its keys to whoever types (-Z) | stands where it is used | (for a game to hold) |
| `telegraphkey` | a brass key on a board with a spring, two binding posts and a knob that is pressed down (`key`), its wires run off behind: on a table, the knob to whoever sends (-Z) | open hand | (for a game to hold) |
| `signalflag` | a hand flag 40 cm square, halved corner to corner in two colours, on a short stick: one for each hand, held out straight in the eight places that make the letters. `Signal`; `WaveFlag` | fist | `Signal`, `WaveFlag` (`prefer`) |
| `tallystick` | a squared stick of hazel 22 cm long with the sum cut across it in notches, broad ones for the pounds and fine ones for the pence, and split down its length so that each side of the bargain has the same: neither can add to it | fist | `Give`, `Take` (`prefer`) |
| `bambooslips` | a book from before there was paper: eighteen narrow slips of bamboo with a column of writing each, tied side by side with two cords, the end of it still rolled: open on the left hand as the `book` is, the writing to +Z. `Read`; `Give` | open hand | `Give`, `Take`, `Read` (`prefer`) |
| `quipu` | an account kept in knots: a thick cord over the fist with twenty-odd dyed ones hung from it, each with its knots at the heights that are its ones, tens and hundreds, and a few that hang from those. It hangs to 62 cm (+Z, straight down in the hand) | fist; hangs from it | `Give`, `Take`, `CarryHung` (`prefer`) |
| `beesmoker` | a tin can with a spout like a duck's bill, a guard of wire round it and a small bellows behind (`bellows` is pressed), the hand round the bellows and the spout ahead (+Z), smoking a little: the bees think of fire, and of packing | fist | `HoldTorch` (`prefer`) |
| `fruitpicker` | a long pole with a wire basket and a crown of bent fingers at the end of it, 2.1 m over the fist, two apples in it already: for the ones at the top, which are the best | fist | `BearStandard` (`prefer`) |
| `leafblower` | a fan in a plastic snail with an engine on it, held by the grip behind it, its tube running out ahead to 98 cm (+Z) and down: it moves the leaves to where the neighbour will move them back | fist | `BlowLeaves` |
| `hedgetrimmer` | two rows of teeth 56 cm long that run past one another, an engine behind them, a grip in this fist and a hoop for the other where the `chainsaw` has them. What it leaves of the peacock is a matter for the family | fist | `Chainsaw` (`prefer`) |
| `ard` | the plough before there were ploughs: a crooked trunk with a fire-hardened point that scratches a furrow, a cross-handle for both hands and a long beam to the yoke. It stands as the `plough` does, the ground under its handles at the origin, the beasts ahead (+Z) | stands where it is used | (for a game to hold) |
| `glasspipe` | an iron tube 1.3 m long with a wooden sleeve, its mouthpiece 20 cm out past the thumb and at the far end a bubble of glass that still glows; blown into, it grows (`bubble`) | fist | `Blow` |
| `chalkline` | a reel in a teardrop case full of blue chalk, with a crank and a string with a hook on its end: drawn tight between two nails and plucked, it leaves the only straight line on the building site | fist | `Give`, `Take` (`prefer`) |
| `nailgun` | a framing nailer: a fat barrel over the fist with a sprung foot at its nose, a slanting strip of nails, an air hose off its heel. It is no pistol, says the page in the front of the book, in red | fist | `Drill`, `AimPistol`, `FirePistol` (`prefer`) |
| `carjack` | a bottle jack to lift a car or the corner of a house with: a squat cylinder with a ram that comes up out of it (`ram`) and a long lever in a socket at its foot (`lever`). It stands on the ground, the lever to whoever works it (-Z) | stands where it is used | (for a game to hold) |
| `detonator` | a wooden box with a toothed rod standing out of it and a bar across its top for both hands (`plunger` goes down 27 cm), two brass posts on its lid and two wires that run off a very long way. It stands on the ground, whoever pushes it behind it at -Z | stands where it is used | `Plunge` |
| `crabpot` | a pot of tarred net over bent hazel on a slatted floor, 48 cm long, a funnel in its side that is easier to find from outside, and somebody in there who has just found that out: carried by the rope over its top, hanging | fist; hangs from it | `CarryHung` (`prefer`) |
| `duckcall` | a turned wooden tube with a reed in it and a brass ring round its waist, on a cord: blown into from the end that is 6 cm out past the thumb, it says what a duck says about good food. `BlowWhistle`; `PlayPipe` | fist | `BlowWhistle` (`prefer`) |
| `boathook` | a pole 2.4 m long with a brass point and a hook beside it, the hook 1.3 m out past the thumb: to fend off with, to fetch a mooring, or a hat | fist | `BearStandard`, `SpearThrust`, `SpearGuard`, `Pole` (`prefer`) |
| `anchor` | a boat's anchor of 14 kilos: an iron shank with a stock across it and two flukes, its ring in the fist and a fathom of chain wound about it, 58 cm down to its crown (it hangs, +Z to the ground) | fist; hangs from it | `CarryHung` (`prefer`) |
| `scooter` | two small wheels, a board to stand on and a bar to hold by: this fist on its right grip with the knuckles forward (+Z), the other 40 cm to the left (+Y), the ground 98 cm under them (+X), as the `bicycle` is held | fist | (for a game to hold) |
| `signallamp` | a ship's lamp with a big lens and slats before it that a trigger opens and shuts (`shutter`): a pistol grip under it, its beam ahead (+Z). Two ships can talk with it for hours without anybody hearing | fist | `AimPistol` (`prefer`) |
| `shopsign` | a carved board with a boot painted on it, 52 by 40 cm, on two rings from an iron bar: carried by the bar before it is hung over the door (`CarryHung`, to +Z), or put on its arm in the street, where it says what is sold to those who cannot read | fist; hangs from it | `CarryHung` (`prefer`) |
| `stoppaddle` | a round red board on a short handle with a white bar across it, 28 cm across and 45 cm out past the thumb, held up into the road by somebody in a yellow coat while forty children cross. `Halt` with the other hand; `HoldTorch`, `WaveFlag` | fist | `HoldTorch`, `WaveFlag` (`prefer`) |
| `litterpicker` | a light tube 86 cm long with a trigger in the grip and two rubber claws at the far end (`claw` shuts them), the claws ahead of the fist and down (+Z). A crisp packet has just been arrested | fist | `PickLitter` |
| `hairdryer` | a hair dryer: the grip in the fist, a drum over it with a grille behind and a flat nozzle ahead (+Z), a flex with a plug. Two mothers have been shot with it this week. `AimPistol`; `Comb` with the other hand | fist | `AimPistol` (`prefer`) |
| `shoebrush` | a curved wooden back with a thick pad of horsehair, 17 cm long, the back in the palm and the bristles out before the knuckles (+Z) | fist | `Give`, `Take` (`prefer`) |
| `balloon` | a balloon as big as a head on a string a metre long that is wound once about the fist: it stands up over whoever has it, and is let go of once | fist | `HoldTorch` (`prefer`) |
| `pavise` | a shield to stand behind while a crossbow is wound: painted boards 1.12 m high and 56 cm across with a ridge down the middle, a grip behind it for the fist and a stay that swings out (part `stay`) to stand it on the ground with | fist | `PlantShield`, `AimBehind`, `TakeUpShield`; `ShieldGuard`, `ShieldBlock` (`prefer`) |
| `kukri` | a broad knife from the hills that bends forward and is heavy past the bend, 31 cm of blade, a notch by the grip: as good for a branch as for the other thing. `Slash`, `Attack`, `Stab`; `Chop` | fist | `Attack`, `Slash`, `Stab` (`prefer`) |
| `swordcane` | a black walking stick with a silver knob, and in it a thin blade 48 cm long, drawn: the knob and the upper stick are the hilt, the blade is out past the thumb. The rest of the stick stays in the other hand, or on the pavement | fist | `Attack`, `Slash`, `Stab`, `Lunge` (`prefer`) |
| `handdart` | a heavy dart 34 cm long with a lead weight and three feathers, thrown from the hand: five of them hung behind a shield once; the light ones went to the taverns | fist | `Throw`, `ThrowSpear`, `Stab` (`prefer`) |
| `throwstar` | a flat star of blackened steel with four ground points and a hole in the middle, 10 cm across, held by one point between thumb and finger. Most of them end in the door | two fingers | `Give`, `Take`, `Throw` (`prefer`) |
| `matchlock` | the gun before there was a flint in it: a long heavy barrel in a plain stock and a crooked arm that holds a smouldering cord (`cock` brings it down into the pan). Held as the `rifle` is; it does not like rain, or powder, or its owner | fist | `AimRifle`, `AimKneel`, `FireRifle` (`prefer`) |
| `handcannon` | a short bronze barrel as thick as an arm on the end of a pole, a hook under it to hang it over a wall by: the tail under the arm, and somebody else to touch it off. The first gun there was, and nobody was sure about it | fist | `AimRifle`, `AimKneel`, `FireRifle` (`prefer`) |
| `pepperspray` | a small can with a flip-up guard over a red button, its nozzle ahead (+Z) over the forefinger: it lives in a coat pocket and is found there by surprise | fist | `AimPistol` (`prefer`) |
| `tranqgun` | a light air rifle with a gas cylinder under its barrel, a sight on top and a dart with a pink tuft half out of the breech: what moves a bear out of a kindergarten. Held as the `rifle` is | fist | `AimRifle`, `AimKneel`, `FireRifle` (`prefer`) |
| `harpoongun` | an underwater gun: a pistol grip at the back of a long tube with two bands of rubber, a barbed spear out of its front to 1.05 m and a line on a reel under it. The hand on the grip, the other on the tube | fist | `AimRifle`, `AimKneel`, `FireRifle` (`prefer`) |
| `netgun` | a square mouth as broad as a hand on a short gun, and in it a folded net with four weights that wait at its corners. It takes a dog, a drone or a goose, and nobody is the worse for it | fist | `AimRifle`, `AimKneel`, `FireRifle` (`prefer`) |
| `needlegun` | a thin pistol from later on with a glass magazine of a hundred steel needles over its barrel, which hardly makes a sound. The grip is where the `pistol` has it | fist | `AimPistol`, `FirePistol` (`prefer`) |
| `diviningrod` | a forked hazel twig held by its two arms, the point ahead (+Z): the right arm is in this fist, the left one 26 cm to the left (+X). Over water it dips (`point`), and has never been wrong, since one digs until it is right | fist | `Dowse` |
| `crowncushion` | a velvet cushion with a tassel at each corner, 32 cm square, and a crown on it, borne on the open hand with the palm under its middle, before somebody who has practised kneeling | open hand | `Give`, `Take`, `CarryTray` (`prefer`) |
| `prayerwheel` | a copper drum on a turned handle with a small weight on a chain that keeps it going round (`drum` turns): the words are rolled up inside it, and every turn says them once. The drum stands past the thumb | fist | `Bless`, `Shake` (`prefer`) |
| `ramshorn` | a ram's horn, straightened by steam in its narrow half and left curved in the rest, 46 cm long with nothing on it: blown on a few days in the year and before a wall. Its narrow end is out past the thumb | fist | `BlowHorn` (`prefer`) |
| `bagpipes` | a bag in a woollen cover under the left arm, a chanter down from it in both hands (this fist low on it, the other 8.5 cm above), a pipe up to the mouth and three drones over the left shoulder with a cord between them; made to the measure of whoever plays (`body`) | fist | `PlayBagpipes` |
| `accordion` | a squeeze-box before the chest: this hand at the keys of its right end, the other through the strap of its left end 30 cm to the left (+X), a bellows of twelve folds between them that opens 24 cm further (`bellows`) | fist | `PlayAccordion` |
| `hoop` | a wooden hoop 76 cm across, held by its top in the fist, the rest of it hanging (+Z): bowled down a street with a stick, or round the middle in another century | fist; hangs from it | `CarryHung` (`prefer`) |
| `skippingrope` | two turned handles and a rope between them that goes round and round (`rope` is one turn of it): this handle in the right fist with its rope's end out past the thumb, the other 84 cm to the left (-Y), and the rope from both under the feet and over the head of whoever skips, as tall as they are (`body`) | fist | `SkipRope` |
| `kite` | a paper kite of two colours 80 cm high with a tail of bows, up in the wind on its line: a reel in the fist, the kite 2.25 m over it and 1.85 m ahead. For one that is really flown the line is the game's: this is one just let up | fist | `FlyKite` |
| `discus` | a disc of wood with a bronze rim and a bronze heart, 22 cm across, flat against the palm with the last joints of the fingers over its edge. `Throw`; `Give` | open hand | `Give`, `Take`, `Throw` (`prefer`) |
| `surfboard` | a board of 1.9 m under the arm: the fingers are round its lower edge and it stands up from them on edge between the arm and the ribs (it hangs in the hand, +Z to the ground), its nose ahead (+Y), three fins behind | fist; hangs from it | `CarryHung` (`prefer`) |
| `stopwatch` | a round steel stopwatch in the palm with its face up, a crown and a button over its top under the thumb, a hand that runs (`hand` is a minute) and a cord round the wrist | open hand | `Give`, `Take` (`prefer`) |
| `puppet` | a small gentleman in a red coat on nine strings: a cross of wood in the fist, and he 52 cm under it (he hangs, +Z), with joints at the shoulders, hips and knees; one leg and one arm are drawn up when the cross is tipped (`step`). `Shake`, `Give`; `Bow` for the one who works him | fist; hangs from it | `CarryHung`, `Shake` (`prefer`) |
| `stickmask` | a half mask with gold round the eyes and a fan of feathers, on a rod held at its lower end: the mask stands 24 cm over the fist to one side, so that it comes before the face and goes away again when one is asked to dance. `Bless`, `HoldTorch`; `FanSelf`, half before the face | fist | `HoldTorch`, `Bless`, `FanSelf` (`prefer`) |
| `leechjar` | a white pharmacy jar with holes in its lid and a word round it in gold, and somebody dark who has found the way up to the rim: held round its foot | fist | `Give`, `Take`, `Examine` (`prefer`) |
| `bonesaw` | a surgeon's saw: a turned ebony handle in the fist like that of a pistol, a deep steel frame and a fine blade 24 cm long out ahead (+Z), its teeth down. It was clean when they started | fist | `Saw` (`prefer`) |
| `armillary` | the heavens in brass rings about a small earth, on a turned foot in the fist: a broad band with marks for the horizon, a meridian, two circles that turn (`heavens`), and an arrow through all of it, 24 cm across. `Examine`; `Give`, `Take` | fist | `Examine` (`prefer`) |
| `globe` | a globe 28 cm across in a brass half ring on a turned foot, its lands from no map there is, a dragon where nobody has been; it turns on its axis (`ball`). It stands on a desk, its front to whoever sits there (-Z) | stands where it is used | (for a game to hold) |
| `controlpanel` | the panel of a ship or a plant, to stand at: a sloping desk 93 cm up at its near edge with keys, a slider (`slider`), lamps and one big button on it, an upright behind that with a screen and a row of switches (`switch1`, `switch2`), its face to whoever works it (-Z) | stands where it is used | `Console` |
| `rattle` | a dried gourd full of seeds on a stick bound with cord, painted in rings, three feathers under it: its middle 17 cm out past the thumb, 12 cm across | fist | `Shake` |
| `featherfan` | a fan of long plumes set in a carved half moon on a handle, flat in the plane of the grip as the `fan` is: 36 cm out past the thumb and as wide. `FanSelf`; borne behind a throne on a longer pole, `BearStandard` | fist | `FanSelf` (`prefer`) |
| `totemstaff` | a staff as tall as its bearer, held a third of the way up as the `staff` is: carved at its top into a bird over a bear over a grinning face, painted, with a crest of feathers and two rattling hoof bells | fist | `BearStandard`, `StaffStrike` (`prefer`) |
| `tambourine` | a shallow hoop 23 cm across with a skin over one side and five pairs of brass jingles let into it, held by its rim: the hoop stands out from the knuckles (+Z), its skin to -X | fist | `Shake` (`prefer`) |
| `smallharp` | a harp for the lap or the arm, 62 cm high: its curved pillar in the left fist, the neck over it with a row of pegs, the sound box slanting away towards the palm (-Z) and twelve strings between | fist | `Strum` (`prefer`) |
| `trumpet` | a brass trumpet with three valves: the right fist round the valves with its fingers over their tops, the mouthpiece 23 cm behind it (-Z) and the bell 30 cm ahead (+Z), the tube 6 cm over the fist | fist | `PlayTrumpet` |
| `panpipes` | ten reeds from long to short, bound side by side with cord between two slats: the right hand has the longer end between its thumb and its flat fingers, the raft going on past the knuckles (+Z) to the other hand, 15 cm on, its open mouths 5 cm over the hands (+Y) and its near side to +X | fist | `PlayPanpipes` |
| `boneflute` | a flute cut from the wing bone of a great bird, 34 cm long with five holes: held as the `pipe` is, its notched mouth 20 cm out past the thumb. The first music there is | fist | `PlayPipe` (`prefer`) |
| `conch` | a great spiral shell with its point cut off to blow through: the fist round it with its fingers in the lip, the mouth end 9 cm out past the thumb, the wide pink opening to +Z | fist | `BlowHorn` (`prefer`) |
| `chesspiece` | the knight of a chess set, 9 cm tall, held by its neck between thumb and forefinger, its foot down (-Y) and its muzzle to +Z. Its square is a spot of it (`foot`) | two fingers | `Give`, `Take` (`prefer`) |
| `tennisracket` | a racket 66 cm long with a bound grip in the fist: the middle of its strings 43 cm out past the thumb, its face to +Z, which is what meets the ball. `Serve`; `Attack` | fist | `Serve`, `Attack` (`prefer`) |
| `golfclub` | an iron, 1.03 m long, swung with both hands: the lower fist here, the other on the grip above it (-Y), the head 86 cm out past the thumb with its toe to +X and its face to +Z, which is where the ball goes. `Swing`; `Attack` | fist | `Swing`, `Attack` (`prefer`) |
| `hockeystick` | a long flat stick of laminated wood with a taped blade at its foot, played with both hands: the lower fist here, the other near the top of it, 40 cm on (-Y), the blade 88 cm out past the thumb and lying to +X, its face to +Z | fist | `Attack`, `Swing` (`prefer`) |
| `foil` | a fencer's practice sword: a square slender blade 88 cm out past the thumb with a button on its point, a round guard and a cord-bound grip | fist | `Attack`, `Stab`, `Lunge` (`prefer`) |
| `barbell` | a steel bar 1.66 m long with a big and a small plate at each end, in both fists: the right one here with the bar going on past its thumb (+Y) to the other, 56 cm on | fist | `PressBar` |
| `trophy` | a tall gilt cup with two handles and a lid with a star on it, on a dark foot with a plate for the names: held round its stem, 31 cm in all, its foot 11 cm under the fist. `Toast` lifts it to the crowd; `Give`, `Take` | fist | `Give`, `Take`, `Toast` (`prefer`) |
| `pillbottle` | an amber tube of pills 8 cm high with a white cap and a label, round in the fist, its cap out past the thumb. `Examine` reads the label; `Give`, `Take` | fist | `Give`, `Take`, `Examine` (`prefer`) |
| `thermometer` | a glass thermometer 17 cm long with its scale and a red thread in it: held by the plain end, the bulb out past the thumb and the scale to +Z. `Examine` reads it; `Give`, `Take` | fist | `Give`, `Take`, `Examine` (`prefer`) |
| `stretcher` | a canvas litter between two poles for two bearers, 2.5 m long: the bearer behind has its right pole in this fist, the pole going on ahead past the thumb (+Y), the other pole 58 cm to the left (+X), the ground to +Z. Where the one ahead takes it (`front`, `frontLeft`) and where somebody lies on it (`lies`) are spots of it | fist | `BearStretcher` |
| `poulticebowl` | a healer's glazed bowl, 14 cm across, with a green paste of crushed leaves in it and a folded linen over its edge, held level on the open hand as the `mortar` is; the paste is a mesh of its own (`poulticebowl_food`). `Grind` with the `pestle`; `Give`, `Take` | open hand | `Give`, `Take`, `Grind` (`prefer`) |
| `beaker` | a glass beaker 12 cm high with a lip and a scale, held round its lower half, its rim 8 cm out past the thumb; what is in it a mesh of its own (`beaker_glow`). `Examine` (what is in it against the light); `Give`, `Take` | fist | `Give`, `Take`, `Examine`, `Drip` (`prefer`) |
| `pipette` | a laboratory pipette, held as a dagger point down: the plunger under the thumb, the finger hook over the fist, the grip in it and its tip 19 cm down past the little finger (-Y), a drop at the end of it that is a mesh of its own (`pipette_glow`) | fist | `Drip` |
| `microscope` | a microscope that stands on a table, 38 cm high: a horseshoe foot, an arm, a stage with a glass slide on it and a mirror under it, a tube leaning to whoever looks (-Z) with its eyepiece 37 cm over the table, a wheel at each side. Its origin is the middle of its foot | stands where it is used | `Peer` |
| `specimenjar` | a glass jar with a sealed lid and a label, a pale curled creature hung in the spirits inside: held round its foot, 17 cm high, the creature 6 cm over the thumb. `Examine`; `Give`, `Take` | fist | `Give`, `Take`, `Examine` (`prefer`) |
| `tweezers` | a pair of steel tweezers 11 cm long, pinched, their points down 5 cm under the fingertips (-Y), a splinter between them. `Sew`: into the cloth or the wound, and what was in it drawn out; `Give`, `Take` | two fingers | `Give`, `Take`, `Sew` (`prefer`) |
| `samplebag` | a clear bag with a sealed top and a label, a leaf and some earth in it: its top edge in the fist, the bag hanging to +Z, 21 cm to its foot. `RaiseLantern` holds it up to look at; `CarryHung`, `Give`, `Take` | fist; hangs from it | `Give`, `Take`, `RaiseLantern`, `CarryHung` (`prefer`) |
| `astrolabe` | a brass astrolabe 16 cm across hung from the finger by its ring: a plate cut into a star map over a disc of circles, and a rule turning on it: it hangs to +Z, its middle 14 cm under the fist, its face to -X. `RaiseLantern` holds it up at the eye; `CarryHung` | fist; hangs from it | `RaiseLantern`, `CarryHung` (`prefer`) |
| `measuringrod` | a surveyor's rod 2 m long, painted in red and white hands with a figure mark at every half, its foot shod with iron: held upright like a staff, the foot 1 m under the fist | fist | `BearStandard`, `StaffStrike` (`prefer`) |
| `callipers` | a pair of brass and steel callipers, 24 cm long: the hinge and its grip in the fist, two bowed legs out past the thumb to points that stand 5 cm apart (+X and -X), an arc with a screw across them. `Examine` holds them up to a thing; `Give`, `Take` | fist | `Give`, `Take`, `Examine` (`prefer`) |
| `blackboard` | a slate board in a wooden frame on two legs with cross feet, 1.3 m wide, its middle 1.45 m up and its face to whoever writes (-Z), a ledge with a rag on it: some sums and a drawing in the upper corner stay on it, and three words that are written while one looks (`word1`, `word2`, `word3`, each a part of it that is not there before) | stands where it is used | `ChalkUp` |
| `pointer` | a teacher's stick: a tapered cane with a turned grip in the fist and a rubber tip 78 cm out past the thumb. `Point`, `Conduct`; `Lecture` | fist | `Conduct`, `WandCast` (`prefer`) |
| `biocanister` | a white steel canister 34 cm high for what must be kept cold, a window in it on three lit tubes, a dial, and a stripe of warning round its foot: hung from the fist by the bar over its lid, to +Z. The light is a mesh of its own (`biocanister_glow`) | fist; hangs from it | `CarryHung` (`prefer`) |
| `menu` | the bill of fare of an inn or a restaurant: a tall folded card in a cover, open on the left hand as the `book` is, its spine on the palm, the dishes and their prices to +Z. `Read`; `Give` | open hand | `Give`, `Take`, `Read` (`prefer`) |
| `cashbox` | a shopkeeper's steel box with a slot in its lid, a lock and a folding handle on top, 26 cm long and heavy with coin: hung from the fist by the handle to +Z, 14 cm to its foot, or stood on a counter. `CarryHung`; `Give`, `Take` | fist; hangs from it | `Give`, `Take`, `CarryHung` (`prefer`) |
| `squeegee` | a window cleaner's blade: a brass handle in the fist and a rubber edge 32 cm wide on a bar 17 cm out past the thumb, its broad face to +Z as the `wallbrush` has its own | fist | `Paint` (`prefer`) |
| `vacuum` | an upright vacuum cleaner: a tube with a trigger in the fist as the stick of the `broom` is, a cloth bag swelling along it, a motor and a wide head on rollers on the floor 1.17 m down (-Y), its cord wound on two hooks | fist | `Sweep` (`prefer`) |
| `newsbundle` | a bundle of folded newspapers tied crosswise with string, 34 cm wide, 20 high and 26 deep: its grip point is the loop of its string and the papers are below it along -Y; carried in both arms against the belly as the `parcel` is | fist | `CarryArms` (`prefer`) |
| `placard` | a board on a stick to be carried in a crowd: the lower fist 20 cm over the end of the stick, the other 30 cm above it, the board 64 by 46 cm with its middle 92 cm up, painted with a raised fist and two lines of letters that say nothing, its face to +Z. `Protest`; `BearStandard` | fist | `Protest`, `BearStandard` (`prefer`) |
| `remote` | a slim remote control 17 cm long with rows of rubber keys: it lies along the fingers of the hand as the `phone` does, its keys away from the palm. `Text` presses them; `HoldItem`, `Give`, `Take` | open hand | `Give`, `Take`, `Text` (`prefer`) |
| `gamepad` | a controller for both hands: one of its two horns in the right hand, lying along the palm with the thumb over it, the other horn 11 cm to the left (+X); two thumb sticks, a cross and four round keys on its face, which is up (+Y), its front edge ahead (+Z) | fist | `Game`, `Give`, `Take` (`prefer`) |
| `dronecontroller` | a controller for something that flies: a broad case held by its two ends in both hands as the `gamepad` is, a stick under each thumb (its face up, +Y), two aerials out ahead (+Z) and a small lit screen under a hood between them (`dronecontroller_glow`) | fist | `Game` (`prefer`) |
| `fuelrod` | a rod of a reactor in its shielded holder, hung from the fist by the bar over its head: 62 cm to its foot (+Z), a cage of four steel ribs with the rod alight in it (`fuelrod_glow`: hide it for one that is spent) and a striped collar | fist; hangs from it | `CarryHung` (`prefer`) |
| `sampledrill` | a prospector's core drill: a pistol grip in the fist, the motor and a clear tube for the core along the knuckles 6.5 cm over it, a toothed hollow bit whose rim is 26 cm out (+Z), where the `drill` has its point; a dial at its back | fist | `Drill` (`prefer`) |
| `magclamp` | a magnet to hang one's weight or a load on a hull: a handle across the back in the fist, a round steel shoe 19 cm across with its face away from it (+Z, 9 cm on), three coils round it, a lever that lets go and a ring for a tether. The lamp is a mesh of its own (`magclamp_glow`: hide it for a dead one) | fist | `PlantCharge` (`prefer`) |
| `tetherreel` | a drum of safety line for outside a hull or on a cliff: hung from the fist by the bar over it, 26 cm to its foot (+Z), a crank at one side and 1.3 m of line off it to a snap hook that swings free (`cordOf(reel).tie(...)` makes it fast) | fist; hangs from it | `CarryHung` (`prefer`) |
| `foamgun` | a gun that shuts a leak: a pistol grip in the fist, a canister of foam lying over it, a hose loop and a flared nozzle 26 cm out (+Z) and 6.5 cm over the fist, where the `drill` has its point, a crust of old foam round it. `Drill` holds it to the crack; `AimPistol`. The foam is the game's | fist | `Drill`, `AimPistol` (`prefer`) |
| `creditchit` | money of the ages after ours: a clear wafer with cut corners in a metal rim, a sum alight in it (`creditchit_glow`), between thumb and forefinger by one end as the `keycard` is | two fingers | `ShowPapers`, `Give`, `Take`, `Swipe` (`prefer`) |
| `stim` | a single dose for a soldier: a stubby pen in the fist, a cap under the thumb, a window with the dose alight in it (`stim_glow`, gone once it has been used) and a broad nose 12 cm out past the thumb, where the `syringe` has its point. `Inject`; `Give`, `Take` | fist | `Give`, `Take`, `Inject` (`prefer`) |
| `artefact` | a thing nobody made: an eight-cornered body of dark stone 11 cm high with bright channels cut into it, a light in them (`artefact_glow`) and a loose ring that has no business to stay where it is, on the open hand (the ring is a part of it: it turns). `HoldItem`, `Scry`; `Give`, `Take` | open hand | `Give`, `Take`, `Scry` (`prefer`) |
| `containmentjar` | a jar for what must not get out: thick glass between two steel caps with three bolts and a lock, something alight and restless in it (`containmentjar_glow`: hide it for an empty one), hung from the fist by the bar over its lid, 33 cm to its foot (+Z) | fist; hangs from it | `CarryHung` (`prefer`) |
| `plantflag` | a flag to claim a new shore or a new world with: a light metal pole 2.1 m long with an iron point 1.2 m under the fist (-Y), a cloth 78 by 46 cm held out by a rod along its top (+Z), so that it stands where there is no wind. `PlantFlag` drives it into the ground; `BearStandard`, `HoldTorch` | fist | `PlantFlag`, `HoldTorch`, `BearStandard` (`prefer`) |
| `probe` | an instrument that is left behind: a grip over three folded feet, a drum with lit slots (`probe_glow`), a dish and a whip aerial, 38 cm in all, held as the `beacon` is and stood on the ground by its grip. `SetBeacon`, `HoldTorch`; `Give` | fist | `Give`, `Take`, `HoldTorch`, `SetBeacon` (`prefer`) |

`f.propsFor(clip)` gives one entry for each hand the clip holds a library prop in: `{ id, hand, object, hold, from?, to? }`, the object ready for `f.hold(object, hand, hold)` and `from`/`to` the seconds at which the clip takes the thing up and lets it go, where it says so. A left-hander's handed clips are mirrored, and so are their props: the pen comes for the left hand and the clipboard, made the other way round, for the right. A clip that holds something the library does not make (an axe, a pistol, a phone) gives nothing for that hand; `CLIP_INFO[clip].hands` still says what it is. A thing that is the world's, with a hand only on it (the pot of `Stir`), comes with `stands` as well: where it stands as this figure plays the clip, in the figure's own space. `f.standProp(p)` puts it there, beside the figure in whatever the figure is in, and it stays when the figure goes; so for any clip `for (const p of f.propsFor(clip)) p.stands ? f.standProp(p) : f.hold(p.object, p.hand, p.hold)`. One that is in no hand at any time says `world` beside `stands` (the trivet under the pot of `Stir` over an open fire): it is only ever stood, and `f.propAt(p)` stands it. Held instead, it stands in the same place for as long as the clip plays (the clip keeps that hand's grip level and square), but not in a hand that has a walking aid. A thing the clip takes up from the world or leaves in it (the sack of `ShoulderSack` and `SetDownSack`, with `from` or `to`) has `stands` too: where it stands before it is taken and after it is left, and the hand has it there at that moment, so `standProp` before `from`, `hold` at it, and the other way at `to`. And a thing that is in no hand but on the body with the arms round it (the tied sack of `CarryArms`) has `borne`, the bone and where on it: `f.bearProp(p)` puts it there in place of `hold`. `f.propAt(p, f.clipTime)` does whichever of the three is right at that moment, for any clip.

**Work done at a thing of the world's own height.** `Stir`, `Slice`, `Wipe`, `Write`, `Saw` and `Forge` are drawn for a stove of 0.80 m, a table of 0.90 m, a desk of the figure's own size, a board at 0.72 m and an anvil of 0.76 m; `Hammer` and `Chisel` at the height of the hands. A game whose hearth is two stones on the ground says so, and the figure does the work there:

```ts
f.workAt('Stir', { height: 0.4 });                    // a camp cauldron: the cook is down on the haunches (under 0.62 m), the spoon in the pot
f.workAt('Stir', { height: 0.66, across: 0.34, deep: 0.2, handle: false });   // a pot of the game's own on a clay stove: its width and depth, and no handle for the other hand
f.workAt('Stir', { height: 0.4, fire: 1.15 });        // over a fire pit 1.15 m across: a trivet under the pot, the cook's toes at the edge of the fire
f.workAt('Stir', { height: 0.8, ahead: 0.55 });       // the pot further off: 0.34 to 0.6 m ahead, and the cook leans out to it
f.workAt('Write', { height: 0.72 });                  // the desk that stands there; f.contacts('Write').desk is where its top is
f.workAt('Hammer', { height: 0.9 });                  // the face of the hammer comes down on a bench that high, 0.38 m ahead, whoever strikes
f.workAt('Saw', { height: 0.8, ahead: 0.6 });         // the top of the board, sawn a little further off; `Forge` and `Chisel` are told the same way
f.workAt('ChopLog', { height: 0.3 });                 // a thinner log on the ground: the edge stops 0.3 m up in it, 0.8 m ahead
f.workAt('PourOut', { height: 0.75 });                // the table the cup stands on; the spout comes over the cup's mouth there
f.workAt('SetDownPail', { height: 0.45 });            // the pail is stood on a bench that high, or a well's rim, instead of the floor
f.workAt('Stir', null);                               // as drawn again
```

`height` is from the floor to the top the work is done on, in metres: 0.35 to 1 for `Stir`, 0.7 to 1.05 for `Slice` and `Wipe`, 0.55 to 1.15 for the top under the hammer of `Hammer`, the top of the board of `Saw`, the anvil of `Forge` (the iron on it is 2 cm thick, and the library's anvil is made that high) and the struck end of the chisel of `Chisel`, 21 cm over what it cuts; 0.2 to 0.8 for where the edge stops in the log of `ChopLog` (0.4 as drawn), 0.55 to 1.15 for the foot of the cup of `PourOut` and `OfferCup`, 0 (the floor) to 0.9 for the foot of the pail of `SetDownPail` and `TakeUpPail`; for `Write` it is taken against the figure's size (0.6 to 0.9 of what a figure of 1.75 m has), so a child is not asked to write at its chin. `CLIP_INFO[name].takes` says it of every clip that can be told, and what is beyond is held to it. At the `strike` of `Hammer`, `Forge` and `Chisel` the face of the hammer is on that top, whoever strikes. Each clip is baked again for it, once for each height, and whatever plays goes on from where it was. What the clip says of the world follows: `f.getClip(name).userData.work` is what it was told, `userData.world` and `placesOf(name, work)` where the pot's rim, its handle and the top are, or where the hammer comes down, `f.propsFor('Stir')` stands the library's pot at that height, and `f.contacts('Write').desk` is the desk. A pot that is told its size or its handle is the game's own, already in the scene: `propsFor('Stir')` then gives the spoon alone and makes no pot. The pot of `Stir` is 0.42 m ahead of the cook's place as drawn, and `ahead` puts it from 0.34 to 0.6 m, which is as far as an arm has it: the cook leans out to it, the seat going back. `fire` says that the pot is over an open fire that wide (a fire pit, a ring of stones) and on no top of the game's: `propsFor('Stir')` then gives a third thing, a `trivet` as high as `height` that stands in the fire under the pot (`world: true`: stood by `propAt` or `standProp`, never held), and `placesOf('Stir', work)` names a fourth place, the middle of the fire on the ground: half its width and 0.34 m ahead of the cook, so that the toes of a tall cook who stands are still short of its edge. The pot is in that middle where an arm reaches it (a fire up to 0.52 m wide) and 0.6 m ahead otherwise, on the cook's side of the middle; put the fire where that fourth place says and the figure where it stands. A clip that came with a pack is the pack's as long as nothing is told; told a workplace, the figure bakes its own. A seated writer with no desk at all is `Sit` with `TakeNotes` laid over it (`f.gesture('TakeNotes')`): the board lies on the left hand over the lap.

Some clips can be played with another thing than the one they were drawn with, where the hand has it the same way: a hand's use lists those as `also`, and `prefer` asks for them. `f.propsFor('TakeNotes', { prefer: ['slate'] })` gives a villager a slate where a clerk has a clipboard, and `f.propsFor('Attack', { prefer: ['prybar'] })` a bar in a clip drawn for no weapon in particular (`also: ['prybar', 'wrench', 'hammer', 'mallet']`; without `prefer` it gives nothing). `f.propsFor('Hammer', { prefer: ['mallet'] })` gives the heavier hammer, which reads from further off. The first preferred prop that fits a hand is made for it, one that fits no hand of the clip is passed over, and `clipsOf('slate')` counts these clips too. A `datapad` goes where a clipboard or a book does: `{ prefer: ['datapad'] }` in `TakeNotes` has the pen on its screen, and in `Read` it lies on the left hand with the right under its other edge, the hand that turns a page coming over to swipe.

A pail, a basket or a lantern is carried by `CarryHung`, which is a stance and a gesture. Standing, the right arm hangs a little out from the side with the weight in its fist, that shoulder down, the trunk leant a few degrees the other way and the weight over the other foot. Laid over a gait it is the same arm over a walk, a run or a sneak while the other arm goes on swinging; it loops, so it stays until `f.gesture(null)`. `{ mirror: true }` has it in the left hand.

```ts
const [pail] = f.propsFor('CarryHung');        // the bucket; { prefer: ['lantern'] } for the lantern, or 'basket', 'kettle'
f.hold(pail.object, pail.hand, pail.hold);     // hold: { fingers: true, hangs: true }
f.play('Walk');
f.gesture('CarryHung');
```

A thing held with `hangs` is not fixed to the hand: every frame, once the bones are posed, the forearm is turned until the bar of the bail lies level in the fist (a lantern held up is held palm down; `levelBar`, as far as a forearm turns), and the thing is turned about that bar, and canted in the fist by 32° at most (`HANG_CANT`), so that its +Z is straight down, as a pail on a bail is. So it does not tip with the trunk that leans in a run (the fist is up to 31° off the vertical in `Run` and 45° in `Sneak`), nor with whatever else the arm does; `hangs: false` fixes it to the hand again. The bucket, the basket and the lantern say `hangs` of themselves (`describeProps()` has it), so `f.hold(f.prop('lantern'), 'R')` hangs under any clip; the kettle does not, since `Pour` tips it, and gets it from `CarryHung`'s `hold`. It is rigid: nothing swings or lags behind, and nothing knows the ground, so in the deep crouch of `Sneak` the pail's foot is at the floor. A thing that says how it is handled (`handled`) is not turned by this; a `Performer` keeps such a one hanging with `keep: hanging`. For a game that plays a loaded file through its own mixer and has put a pail on `RightGrip` itself, `levelBar(lowerArm, hand, grip, right, last)` and then `hangPlumb(pail)` after `mixer.update` do the same. What is in them is a mesh of its own to hide: `bucket_water`, `basket_fruit`, `lantern_glow` (`pail.object.getObjectByName('bucket_water')!.visible = false` for an empty pail).

A basket goes on the arm with **`CarryCrook`**, a stance and a gesture as well: the hoop over the right forearm a hand's breadth before the elbow, the elbow out from the side far enough for the basket to hang clear of the hip, the forearm up before the ribs with the hand loosely shut and free. The basket is in no hand: it is borne on the forearm and hangs plumb from it.

```ts
const [basket] = f.propsFor('CarryCrook');     // { id: 'basket', borne: { bone: 'RightLowerArm', hangs, … } }
f.propAt(basket);                              // on the forearm; it is turned plumb under its place there every frame
f.play('Walk');
f.gesture('CarryCrook');                       // { mirror: true } for the left arm, with propsFor(…, { mirror: true })
basket.object.removeFromParent();              // off the arm again
```

A bow is drawn. Its string follows the other hand while an arrow is on it, the limbs bend, and the arrow is the bow's own (`ClipProp.strung`: the seconds between the nocking and the loose). `propAt` every frame is all it asks; with a clip of your own, set `bow.object.userData.strung.on` yourself and the string goes where the other hand's grip is.

```ts
const [bow] = f.propsFor('Shoot');             // in the left hand; { mirror: true } for a left-handed archer
f.play('Shoot');
f.propAt(bow, f.clipTime);                     // every frame: braced, drawn to the corner of the mouth, loosed at the `launch` mark
```

**A rope moves.** The thong of a whip, a beast's lead rope, a sling, a lasso, the line of a grappling hook, a fire hose, a pair of reins and a casting net are made with cords in them (`PropDef.cords`): a cord hangs, swings, lies on the ground and goes round the body, because it is moved and not posed. In a hand it is moved by `f.update(dt)` with everything else, over `f.object`'s own ground, and `propAt` every frame does what the clip says of it: whirls it, throws its end, has it fast.

```ts
const [rope] = f.propsFor('Lead');
f.play('Lead');
f.propAt(rope, f.clipTime);                    // every frame; its end is where the clip has the halter, `CLIP_INFO.Lead.world`
cordOf(rope.object).tie(horse, [0, 1.3, 0.6]); // or on your own horse: a place in its frame, followed wherever it goes

const [lasso] = f.propsFor('Lasso');
lasso.cords[0].at = f.object.worldToLocal(neck).toArray(); // where the noose is to land: as the character sees it, before the throw
const line = cordOf(lasso.object);
line.points;                                   // where it is, in the scene, from the fist to its end
line.ground = (x, z) => terrain(x, z);         // where your ground is not level
line.fly([0, 4, 3], { time: 0.8, holds: true }); // thrown by the game: it is there in 0.8 s, the line running out behind it, and bites
```

`tie(null)` lets go of the end, `back()` puts the whole of it back on its coil and `settle()` lets it hang still. A thing with two cords has them by name (`cordOf(reins, 'off')`), `cordsOf(object)` has them all. Nobody's hand moves a rope that lies about: call `cord.update(dt)` for it yourself, or leave it as it is made, which is coiled. What a sling throws and what comes out of a hose are the game's, from `line.points` at the clip's `launch`.

**A thing is worked.** The bellows go down under the hands, the string of a crossbow comes back to the nut, a ramrod leaves its pipes and goes down the barrel, a cell comes out of its socket and another goes in, shears shut, a cloth is folded, the wheels of a cart turn. Some of it stands in the world and is in no hand; `propsFor` makes that too, and `propAt` puts it where the clip has it and does what is done to it, every frame:

```ts
const [bellows] = f.propsFor('Pump');          // { id: 'bellows', … }: it stands on the ground before the character
for (const p of f.propsFor('SwapCell')) scene.add(p.object); // the socket on the wall, the old cell and the new one
f.play('SwapCell');
for (const p of props) f.propAt(p, f.clipTime);
CLIP_INFO.Span.works;                          // what is done to which part, when: for a thing of your own with parts of those names
```

A thing with a place of its own in your scene (your forge, your wall) is where `CLIP_INFO[name].world` says, seen from the character: put the character so that it is there, and move your own model by `works` (`keys`: seconds and how far of its way, `held`: when a hand has the part).

**A thing is thrown and caught.** `Dribble` and `Juggle` have a ball in the air: `propsFor('Juggle')` gives three (or three apples, with `prefer`), and `propAt` every frame flies each from the hand that lets it go to the one that has it next, by gravity, over the ground for a dribbled one (`CLIP_INFO[name].tossed`).

For a file played through a mixer of the game's own, `hangPlumb(object, new Quaternion(...borne.quaternion), borne.position, borne.hangs)` after `mixer.update` does what the character does. It hangs and no more: it does not swing with the stride, rest on a lap or a table, or know a fat sleeve, into which the top of the hoop sinks.

A sack is carried by `CarryShoulder`, a stance and a gesture as `CarryHung` is: the fist in front of the collarbone on the sack's gathered neck, the neck back over the shoulder, the sack down the back, the trunk bowed a little under it and the elbow down by the ribs. Over a gait it is that arm, and the sack stays on the back, because it is fixed in the fist and the fist to the chest; `{ mirror: true }` puts it over the left shoulder.

```ts
const [sack] = f.propsFor('CarryShoulder');    // made for this body: its neck is as long as the shoulder it lies over is deep
f.hold(sack.object, sack.hand, sack.hold);
f.play('Walk');
f.gesture('CarryShoulder');
```

The sack is the one prop that is shaped by who carries it: the sack itself has its size, but how far its neck reaches over the shoulder and where it lies on the back go with the body (`makeProp('sack', { body })`, the body's size against the usual one; `f.prop` and `f.propsFor` give the figure's own). It does not hang or swing, and it knows nothing of what is on the back already: a pack, a quiver, a cape or long hair is not moved out of its way. Held in a hand that does anything else, it is a bent sack on a fist: it is made for this clip.

Three more clips are about a sack. **`ShoulderSack`** (2.6 s) goes down to one that stands before the feet, takes its neck at 0.5 s, heaves it up round the side of the arm and lands it on the shoulder, ending as `CarryShoulder` begins; **`SetDownSack`** (2.4 s) starts there, swings it down, stands it on the floor at 1.22 s and comes up without it. Where it stands is `CLIP_INFO.ShoulderSack.world[0]`, the fist on its neck 0.478 m over the floor whoever takes it: a tall body goes down further.

```ts
const [sack] = f.propsFor('ShoulderSack');
f.play('ShoulderSack');
// every frame, after f.update(dt): on the floor before the feet, then in the hand from sack.from on (it is where it stood)
f.propAt(sack, f.clipTime);
// when it is over:  f.play('CarryShoulder', { fade: 0 });
// and down again:   const [down] = f.propsFor('SetDownSack');  f.play('SetDownSack');  f.propAt(down, f.clipTime) every frame
//                   (`{ ...down, object: sack.object }` goes on with the sack that is on the shoulder already)
```

`f.propAt(p, t)` puts any clip's thing where it is `t` seconds into its clip: on its bone where it is borne, in the hand between `from` and `to`, standing before and after, and standing all through where it is the world's. It does nothing where the thing is there already, and what it has stood stays there when the figure walks off. `f.clipTime` is how far into its clip the body is.

**`CarryArms`** carries a sack upright against the belly, a forearm under its foot and the other arm round its side: a stance, and a gesture of both arms over a gait. It is drawn for the tied `grainsack` (the slung one is bent for a shoulder), and the sack is in no hand: `const [tied] = f.propsFor('CarryArms'); f.propAt(tied);` (or `f.bearProp(tied)`) puts it on the chest, where it goes as the trunk does, and `tied.object.removeFromParent()` takes it off.

**`TugSack`** is one of two who contest a sack: down behind a tied sack that stands before the feet, a fist in the cloth of its shoulder, two heaves at it that get nowhere and a breath between them. The sack is the world's, as the pot of `Stir` is (`stands`, 0.46 m before the figure), and the fist stays in its shoulder on any body. The other stands across it 0.92 m away, turned to the first, and plays the same clip 0.75 s later (`RESPONSES.TugSack`): each has a shoulder of its own, and they lean their heads to opposite sides. The sacks are stiff shapes: they do not sag, and the tugged one does not shift.

**`PourOut`** pours from the kettle into a cup that is not the pourer's own, and **`OfferCup`** holds a cup out to be filled (both 4.4 s, not loops). The pourer brings the kettle out over the cup, tips it from 1.45 s (its `launch` mark) to about 2.95 s, cuts the stream with a flick and takes the kettle back to the side; the other hand stays free. Where the cup is, the clip says: `CLIP_INFO.PourOut.world` names the middle of its mouth (`[-0.04, 1.077, 0.45]` as drawn: 4 cm to the pourer's right, 45 cm ahead) and what its foot is on (`[-0.04, 0.975, 0.45]`). A cup on a table is told by the table's height, `f.workAt('PourOut', { height: 0.75 })`, and `placesOf('PourOut', { height: 0.75 })` gives the two places for it: stand the cup with its foot on the second. The tip of the spout is then about 2 cm short of the middle of the mouth and 4 to 9 cm over it while the water runs, on any body; where it is at any moment is `kettle.localToWorld(new Vector3(...propSpots('kettle').spout))`. A second figure that holds the cup stands 0.78 m before the pourer, turned to them (`RESPONSES.PourOut`), and plays `OfferCup`: the cup is out by 0.75 s (its `reach` mark), level and still until 3.3 s, its mouth where the spout comes (`CLIP_INFO.OfferCup.world`, `propSpots('cup').mouth`), and the holder looks into it and nods as it is drawn back. As drawn the cup is held 0.975 m up, which is right between two grown bodies. Where one of the two is a child, tell both the same lower height (`workAt('PourOut', { height: 0.8 })` on the one, `workAt('OfferCup', { height: 0.8 })` on the other): a tall holder stoops to it. Neither clip makes water: the stream is the game's, from the spout's tip to the cup's mouth between the two moments. A table over about 0.95 m is out of a child's reach with a kettle.

**`SetDownPail`** and **`TakeUpPail`** (2.4 s each, not loops) are the two ends of `CarryHung`. The first starts in its stance, goes down by the knees and the back until the pail's foot is on the ground beside the foot on that side, lets go of the bail at 1.15 s (its `release` mark) and comes up empty; the second goes down to a pail that stands there, closes the fist on its bail at 0.8 s (its `reach` mark) and comes up into the stance of `CarryHung`, so play that next with no fade to speak of. Where the pail stands is `CLIP_INFO.SetDownPail.world`: the grip of its bail at `[-0.37, 0.41, 0.1]` (37 cm to the figure's right, 10 cm ahead) and what its foot is on straight under that, the same for every body. `f.propsFor('TakeUpPail')` gives the pail with `stands` and `from`, `f.propsFor('SetDownPail')` with `stands` and `to`, and `f.propAt(pail, f.clipTime)` each frame has it standing, or hanging from the fist, as the moment asks. Told a height (`workAt('SetDownPail', { height: 0.45 })`, up to 0.9), the pail is stood on a bench, a cart's bed or the rim of a well instead: the body stoops only as far as it has to, and not at all for a rim at the hip. They are drawn for the library's pail, 41 cm from the fist to its foot; a basket or a lantern, which are shorter, would be let go a few centimetres over the ground. Nothing is lowered into a well: that wants a rope.

`propSpots(id, { body })` says where a prop's named points are in its own space (a sack's `foot`, the way that is `up` when it stands, its `crest`, `middle`, and the tied one's `shoulderL` and `shoulderR`; the kettle's `spout`, the tip the water leaves it by, the cup's `mouth`, and the pail's `foot`), and `propHandling(id)` gives the same as a `Handling` for a `Cast` (`handled(tied, propHandling('grainsack')!)`: it is put down on its foot, and `spot(tied, 'crest')` is a point to look at). Both are null for a prop that says no points; the two sacks, the kettle, the cup and the pail do.

`Spyglass` puts a hand telescope to the eye: the glass comes up from the side while the other hand goes to the hip, the trunk leans into it, the look goes slowly from a little to the right to a little to the left, something is seen and leant towards, and the glass comes down again with a doubtful face (5.8 s, not a loop). The eyepiece is brought to **the body's own eye**, the one on the side of the hand, and stops 12 mm before it, or at what the figure wears before that eye: the lens of its spectacles, the cup of a goggle, a visor (`f.beforeEye` says how far that stands before the left and the right eye, in metres; the clip is baked again when it changes, and `Facepalm` lays its palm on the glasses by the same measure). The glass lies along the line the head faces, so it looks where the head looks. It is at the eye from the `reach` mark at 1.0 s until 4.5 s: what the glass shows belongs between those two. `{ mirror: true }` has it in the left hand at the left eye, as a left-hander's figure does by itself. It is a gesture as well (`'upper'`: it takes the trunk above the hips along, so the glass is level over a walk), and `eyeOf(f.rig)` says where a body's left eye is in its bind pose, for a game that wants to put something of its own there.

```ts
const [glass] = f.propsFor('Spyglass');        // the telescope, for the right hand
f.hold(glass.object, glass.hand, glass.hold);
f.play('Spyglass');                            // or f.gesture('Spyglass') over a walk
```

`ReadGauge` holds a hand gauge up and reads it: the gauge goes up over the head into whatever it measures (the wind, the air by a pipe, the sky), is watched there and turned a little to either side; it comes down before the face and is peered at, shaken once as if it had stuck, read again and nodded at, and goes back to the side (5.8 s, not a loop). The dial is turned square to the reader's eye the whole time, wherever the hand has it. Two `reach` marks: at 1.1 s the gauge is up, at 3.05 s it is before the eyes, which is where a reading belongs. It is a gesture as well (`'upper'`), for someone who reads as they walk. `GAUGE` says where the middle of the dial is from the fist (`face`), how big it is (`r`) and where the probe ends (`top`), for a readout of your own.

```ts
const [gauge] = f.propsFor('ReadGauge');
f.hold(gauge.object, gauge.hand, gauge.hold);
f.play('ReadGauge');
```

With `f.propsFor('ReadGauge', { prefer: ['scanner'] })` the same clip holds up a hand scanner and reads its screen: the screen's middle is where the dial is (`SCANNER.face` is `GAUGE.face`), so it is square to the eye as the dial is. The screen is lit (`scanner_glow`; hide it for one that is off) and what is on it does not change; a game that shows a reading draws its own over the pane, `SCANNER.w` by `SCANNER.h` at that point.

`Swig` drinks from a bottle held by the neck: the bottle hangs at the side with its mouth kept up, comes up the front with a glance down at it and goes to the lips with its belly still low; then the head goes back and the foot of the bottle up over it, the elbow rising out to the side, for two swallows. It comes down before the chest, a breath is let out, what is left is looked at, and it goes back to the side (4.1 s, not a loop). The mouth of the bottle is brought to **the body's own lips** and stops 4 mm before them, from the `reach` mark at 0.9 s until 2.3 s; from 1.1 s it is tipped foot over mouth, 45° at the most (29° for a bent back, whose head is back already), and wherever else it is its mouth is up, so that nothing would run out. The fist lies along the bottle while it is at the lips, within a degree on every body tried. `{ mirror: true }` has it in the left hand, as a left-hander's figure does by itself. It is a gesture as well (`'upper'`: the head and the back are the swig's, so the bottle is at the lips over any gait, tipped by as much less as the gait leans: 38° to 43° over `Walk`, 25° to 28° over `Run`, 22° to 24° over `Sneak`, and 56° over `Sit`, whose seat leans back). `mouthOf(f.rig)` says where a body's lips are in its bind pose (the middle of the line where they meet, on their front), and `BOTTLE` how far the bottle's mouth (`mouth`, 10 cm) and its foot (`foot`, 22 cm) are from the fist, for a flask of your own made to the same clip.

```ts
const [bottle] = f.propsFor('Swig');           // the bottle, for the right hand
f.hold(bottle.object, bottle.hand, bottle.hold);
f.play('Swig');                                // or f.gesture('Swig') over a walk
```

Held with nothing said, a prop is held its own way: `f.hold(f.prop('key'), 'R')` has it between two fingers, a sheet lies on the open hand, a wrench is in the fist. That goes for a `Cast` too (below): a prop is taken, handed over and put down as any thing is, and each hand that gets it holds it that way.

Two of them are worn as well: the hip part `keys` keeps the library's ring of keys (at `hipL`), and the hip parts `wrench` (a wrench in a ring, nothing else) and `tools` (the pouch and the hammer, with the wrench in a ring behind them) keep its wrench (at `hipR`), so `f.thing('hipR')` of a figure that wears either is the same wrench in the part's colours, `BeltTake` puts it in the right hand as `Repair` turns it, and it is in a game build and a pack with the rest of the outfit. The wrench off the belt is in the fist 5.5 cm nearer its head than the prop is, because that is as low as a child's arm reaches where it hangs; the keys off the belt are in the fist, not pinched, as everything is that `BeltTake` lifts.

Without a figure, `makeProp(id, { hand, colors, condition, mirror })` makes the same thing: `hand` is the size of the hand that will hold it against the usual adult's (`handSize(f.rig)`: 1 for the default body, 0.91 at 1.60 m, 0.71 for a child of 1.25 m; a prop follows it between 0.8 and 1.2), and only what a hand closes round follows it, so a child gets a thinner broomstick and a smaller cup, not a shorter broom. `describeProps()` is the list as plain data (label, what it is for, how it is held, channels with their default colours) for a tool or a language model to choose from, `PROP_IDS` the ids.

A prop is a `Group` of ordinary meshes, one for each colour channel and named `<prop>_<channel>` (`broom_bristle`, `book_paper`), in the library's inked materials: recolour one with `colors`, or reach its material through the mesh. It is not skinned and not part of the figure: it is not in `toGLB()`, in a game build or in a pack, and it is yours to dispose of (`geometry` and `material` of each mesh) when the hand lets go.

Flat things have a side that faces the palm, and they are made to lie on it, 1.8 cm under the grip point (`PALM`), not through it: the back of the clipboard and the spine of the book are there, the paper faces the grip's +Z with its top to +Y. `Read` and `TakeNotes` hold the palm flat under them all the way through, so a slate or a tablet of your own made to the same rule lies on the hand as theirs do (the library's `slate` is made so).

Two more rules, for things of your own that go where these go. A thing **hung** from a fist by a handle over its top (the kettle, the bucket, the lantern, the basket) is made hanging along the grip's +Z, down the forearm, with its front, the spout, to +Y: the kettle's spout is 16.5 cm out along +Y and 11 cm along +Z from the grip. A tool held by a **crossbar** at its end (the spade) has the bar along the grip's Y, in the fist, and its shaft out along +Z, with the face that carries the load to −X. The pry bar is an ordinary handle along +Y, 72 cm to its claw, and the claw is turned to −X: the back of a right hand laid on top of the bar. A thing **slung** over the shoulder of the hand that has it (the sack) leaves the fist along +Y, which rises 19° from level on its way back over the shoulder (`SLUNG`), with +Z square to that, up and a little ahead, and +X to the carrier's left; `CarryShoulder` aims the grip so in the chest's frame. **Shears**, tongs and pliers have both handles in one fist, side by side along the grip's X, and their blades out along +Y: the blades lie in the grip's X–Y plane, and what is cut passes through that plane along the grip's Z, between the blades where they cross, 8 cm from the grip on the library's shears. The shears are made a little open and do not close: `Prune`'s `strike` marks say when they do.

Each animation in the file also carries what `CLIP_INFO` says of it as its extras: after loading with three.js, `clip.userData.hands`, `.loop`, `.speed`, `.holds` and the rest.

**A pack of props, for a game.** A made prop is a mesh and a material for each colour channel, built when it is asked for. A game that shows many makes them once, ahead of time, as a pack: every prop one mesh with its colours in its vertices, the whole pack one atlas and one material. What bends or moves in it does so out of a pack too: the string of a bow, a bellows, a whip, a bolt.

```ts
// in a build step or a worker
const bytes = packProps(propPackData([...clipProps(['Sweep', 'TakeNotes', 'Stir'], true), { id: 'book', key: 'ledger', colors: { main: '#5a2f2a' } }], { lod: 2 }));
// at load time
const pack = new PropPack(unpackProps(bytes));
pack.warm(renderer);
// as an act starts
for (const p of f.propsFor('TakeNotes', { pack, prefer: ['slate'] })) f.hold(p.object, p.hand, p.hold);
```

`clipProps(clips, also)` lists the props those clips are drawn with (with `also`, what `prefer` can ask for as well). An entry of `propPackData` is a prop's id, or `{ id, key, colors, condition, hand, body }` for one in other colours, worn, or made for another size of hand; `options` are a game build's (`lod`, `atlas`). `propsFor(name, { pack })` takes what the pack has out of it and makes the rest as ever; `keys: { book: 'ledger' }` says which where a prop is there more than once, and without it the one made for the hand nearest the figure's is taken. `pack.make(key, { mirror })` gives one directly. Twenty-six props are 1.3 MiB at level 2 (an atlas of 512, a prop thinned to 250 triangles, or to what keeps its shape where that is more) and 4.4 MiB at level 1, open in a millisecond or three, and a prop out of a pack is one draw call. `propHand(id)` says which hand the clips have a thing in, where it is always the same: in the other it is made with `mirror`. What it gives up: a packed prop's colours and wear are baked in, a channel of it cannot be hidden (the water in the pail), and the object is the pack's own, to release and never to dispose of (`pack.dispose()` frees them all).

#### Guns that work

Six guns (`GUN_IDS`: `carbine`, `compactsmg`, `lmg`, `pumpgun`, `marksman`, `sidearm`), three grenades and the breaching charge have parts that move, each a node of its own in the thing's group. They are named alike: `magazine`, `bolt` (the slide of the sidearm), `handle` (the charging handle, the cocking knob, the pump), `trigger`; `shell` on the pump gun, which is not shown until it is used; `pin` and `lever` on a grenade, `switch` on the charge.

```ts
import { GUNS, propPart, propParts, propSpots } from 'flexoid';

const gun = f.prop('carbine');        // or pack.make('carbine')
f.hold(gun, 'R');
propPart(gun, 'bolt', 1);             // all the way back; 0 is home
propPart(gun, 'trigger', 0.6);
const mag = propParts(gun).magazine;  // a node: attach it to a hand, or drop it
propSpots('carbine')!.muzzle;         // [0, 0.07, 0.62]
```

| Spot (`propSpots`) | In the gun's own frame, metres: the grip in the fist at the origin, +Y up, +Z the muzzle's way, +X its left |
| --- | --- |
| `muzzle` | where the shot leaves |
| `port`, `throw` | the ejection port, and the way a case goes out of it (a direction) |
| `magazine`, `well`, `out` | the magazine where a hand has it, the mouth it goes up into, and the way it leaves (a direction) |
| `fore`, `forward` | the other hand, and the way that hand's line lies there (a direction) |
| `handle` | where a hand takes what cocks it |
| `eye`, `look` | the eye behind the sights and the way it looks through them (a direction): with the camera there the sight line is the middle of the picture |
| `butt` | the middle of the butt plate |

In a pack each part is a mesh of the pack's one material, so a gun in the hands of who plays is 4 or 5 draw calls. For everybody else's, ask for it `whole`: one mesh, without its screws, grooves and bevels, 430 to 1,100 triangles.

```ts
const near = propPackData(['carbine', 'sidearm', 'fraggrenade'], { lod: 0, atlas: 1024, sharp: false });
const far = propPackData([{ id: 'carbine', whole: true }, { id: 'sidearm', whole: true }], { lod: 2 });
```

`npx tsx scripts/dev/guns.ts` prints what each costs. The dot of a sight is a disc on the sight line, 1.1 mm across: a game that draws its own hides the channel. The telescopic sight does not magnify.

### Things kept on the body

A sword hangs in its scabbard and a pistol sits in its holster until a hand takes it. Where a thing is while no hand has it is a **carry point**: an empty node on a bone, as a grip point is, and with the same axes, so the model that goes in the fist is the one that goes on the hip. A character has a carry point only where its outfit gives one:

| Part | Carry point | On | Keeps |
| --- | --- | --- | --- |
| hip `scabbard` | `hipL` (`LeftHipCarry`) | `LeftHipGear` | a sword, hilt up and forward of the left hip |
| hip `dagger` | `hipR` (`RightHipCarry`) | `Hips` | a dagger |
| hip `daggers` | `hipR` and `hipL` | `Hips` | two daggers, one for each hand |
| hip `hatchet` | `hipR` | `RightHipGear` | an axe, head up in a ring behind the hip |
| hip `mace` | `hipL` | `LeftHipGear` | a mace, head down in a ring where a sword would be |
| hip `holster`, `blaster` | `hipR` | `Hips` | a pistol, butt to the rear |
| belt `gunbelt` | `thighR` (`RightThighCarry`) | `RightUpperLeg` | a pistol, low on the thigh |
| back `sword` | `backR` (`RightBackCarry`) | `BackGear` | a long blade across the back, hilt over the right shoulder, its point in a cup and the rest of it in an open tray |
| back `shield` | `backL` (`LeftBackCarry`) | `BackGear` | a round shield, by the bar behind its boss |
| back `staff` | `backR` | `BackGear` | a staff across the back, its head over the left shoulder |
| back `crossbow` | `backR` | `BackGear` | a crossbow, nose down, its butt over the right shoulder |
| hip `canteen` | `hipR` | `RightHipGear` | a canteen in its cover, cap up, a strap round it |
| hip `radio` | `hipL` | `LeftHipGear` | a radio on its clip, antenna up; taken by its lower half, so that the speaker and the aerial stand out of the fist |
| hip `flashlight` | `hipL` | `LeftHipGear` | a flashlight hanging by its head in a spring ring, lens up |
| hip `potions` | `hipL` | `LeftHipGear` | the hindmost of three flasks, a cork in its neck |

```ts
f.carry.hipL;                        // { id: 'hipL', slot: 'hip', holds: 'sword', pull: [0, -0.6, 0], thing: true, filled: true, node, bone: 'LeftHipGear' }
getPart('hip', 'scabbard').keeps;    // { hipL: 'sword' }; describeCatalogue() says the same of every part

const sword = f.thing('hipL');       // the outfit's own sword as an object, on its carry point; the scabbard is drawn empty behind it
f.hold(sword, 'R');                  // into the hand,
f.stow('R', 'hipL');                 // and back
f.thing('hipL', false);              // given back to the costume

new Flexoid({ parts: { hip: { id: 'scabbard', filled: false } } });   // worn empty, for a sword of your own: f.stow(mine, 'hipL')
```

On a game build (see [For games](#for-games-one-mesh-one-texture)) all of this is the same. A thing at home is part of the one mesh; `f.thing(id)` bakes the figure again with its scabbard empty and hands the thing over as one stiff mesh named for it, `thing_sword`, `thing_pistol`, `thing_canteen`, drawn with the figure's own material, so it costs one draw call and no texture.

Until `thing` is called the sword is part of the costume, a few triangles of the scabbard's meshes. Called, it is a `Group` named for what it is (`sword`, `pistol`, `dagger`, `axe`, `mace`, `shield`, `staff`, `crossbow`, `flask`, `canteen`, `radio`, `flashlight`, `keys`, `wrench`), one mesh a colour channel (`sword_metal`, `sword_grip`), made in the frame a held thing has and coloured and worn with its part; the scabbard is drawn with its mouth open. `pull` is the way out, in the thing's own axes and in metres: a blade leaves hilt first, back up its own length; a pistol butt first, as deep as the holster; what hangs on the belt is only lifted off, a few centimetres up or to the side. A `torn` scabbard has lost its sword (`thing: false`): the place is there, nothing is in it.

Eighteen clips take a weapon from the body and put it back. Each draw starts standing easy and ends in the first frame of the pose the thing is used from; putting it away starts there and is the slower, more careful of the two, the eyes going down to the mouth of the scabbard:

| Clips | The thing | Taken from | Ends in, starts from |
| --- | --- | --- | --- |
| `DrawSword` `SheatheSword` | a sword, or a mace | `hipL`, across the body, the other hand laying the scabbard level and holding it | `Guard` |
| `DrawDagger` `SheatheDagger` | a dagger | `hipR`, the hand turned over onto the hilt, thumb down to the guard and the elbow out behind, the blade lifted its own length and turned over before the belly while the other hand waits low | `Guard` |
| `DrawDaggers` `SheatheDaggers` | two daggers, one in each hand | `hipR` and `hipL` at once, each hand as the one of `DrawDagger` | `Guard` |
| `DrawAxe` `StowAxe` | an axe | `hipR`, up out of its ring and round before the body | `Guard` |
| `DrawShield` `StowShield` | a shield, in the left hand | `backL`, round the side by the bar behind its boss, the trunk turned away from it | `CarryShield` |
| `DrawStaff` `StowStaff` | a staff | `backR`, low behind the right hip, out to the side and up | `CarryStaff` |
| `DrawCrossbow` `StowCrossbow` | a crossbow | `backR`, over the shoulder by its grip, the other hand under the tiller as the nose comes round | `CarryCrossbow` |
| `DrawPistol` `HolsterPistol` | a pistol | `hipR`, else `thighR`, the shoulder lifting the elbow up behind it and the other hand waiting before the chest | `AimPistol` |
| `DrawBack` `SheatheBack` | a long blade | `backR`, up its tray and out beside the head | `Guard` |

```ts
f.play('DrawSword');          // at its `take` the sword is in the hand, by itself
f.play('Guard');
f.play('SheatheSword');       // at its `stow` it is back in the scabbard

CLIP_INFO.DrawPistol.carry;              // { hand: 'R', points: ['hipR', 'thighR'], holds: ['pistol'] }: what the clip is for
f.getClip('DrawPistol').userData.carry;  // { hand: 'R', point: 'thighR', holds: 'pistol', given: true }: where this character takes it from
```

A clip like these is baked for the character that plays it: the hand is sent to the carry point itself, so it closes on the hilt of a child, a heavy build, a stooped elder and whatever the outfit, and the first of the clip's places that the outfit has is the one it goes to. Where the outfit has none (`given: false`) the hand goes where such a thing usually hangs, and nothing changes hands. The moments are `reach` (the hand closes on the handle), `take` (the thing leaves its place in that hand), and on the way back `stow` (it is home, the hand still on it) and `release`; `hands` has the same times. `f.update` moves the thing at `take` and `stow`: the outfit's own, or whatever sits on the carry point; `f.handling = false` leaves it to you, and `onMark` hears the moments either way. Between `reach` and the thing coming clear, and again on the way in, the clip turns the grip point so that a blade stays threaded through the mouth of its scabbard.

They are gestures too (`gesture: 'upper'`, see [A gesture over a gait](#a-gesture-over-a-gait)): `f.gesture('DrawSword')` over a walk or a run draws without breaking stride.

`DrawDaggers` gives each hand a thing of its own: its `carry` says `both: true`, that of the baked clip has the other hand's in `other` (`{ hand: 'L', point: 'hipL', holds: 'dagger', given: true }`), and there is a `take` or a `stow` for each hand (`bone` says which). On an outfit with a dagger at one hip alone the other hand comes up empty.

**A weapon that is out and not in use.** Seven loops go about with one, to stand in and to lay over any gait, forwards, backwards or sideways: `CarryBlade` (a one-handed weapon, low and ahead of the hip; the right arm), `CarryReversed` (a dagger the other way up, its blade out past the little finger; to stand in), `CarryStaff` (a staff or a pole arm upright at the side; the right arm), `CarryShield` (on its arm, the board out to the side; the left arm), `RaiseShield` (up before the breast, its rim under the eyes, to go forward behind; the left arm), `CarryGreat` (two-handed, over the shoulder, the second fist closed round the haft) and `CarryCrossbow` (across the body, nose down; both arms). The thing keeps its angle to the body and does not swing with the stride, so it stays clear of the legs, sideways and at a sprint too (only in `Crouch` and `Sneak`, bowed over raised knees, does a crossbow come down to a thigh). A sword in one hand and a shield on the other arm are two gestures at once:

```ts
f.gesture('CarryBlade'); f.gesture('CarryShield');   // the right arm and the left, over whatever the legs do
f.play('Run');
```

**Blows that follow each other.** For each way a weapon is held there are three strikes, and each begins in the pose the one before it ends in, so the figure does not come back to standing between them. A player who presses once gets the first, one who goes on pressing gets all three:

| | First | Second | Third | Strikes at, one after the other |
| --- | --- | --- | --- | --- |
| one hand (`CarryBlade`) | `CutAcross` | `CutBack` | `CutDown` | 0.39, 1.07, 1.80 s |
| two hands (`CarryGreat`) | `HewAcross` | `HewBack` | `HewDown` | 0.53, 1.40, 2.44 s |
| a staff or pole arm (`CarryStaff`) | `StaffSweep` | `StaffButt` | `StaffDown` | 0.43, 1.18, 1.96 s |

```ts
const CUTS: ClipName[] = ['CutAcross', 'CutBack', 'CutDown'];
f.play('CutAcross');                                            // begins as CarryBlade stands

// each frame: at the end of one of them the next, if it was asked for meanwhile
const at = CUTS.indexOf(f.playing!);
if (at >= 0 && f.clipTime >= CLIP_INFO[CUTS[at]].duration) {
  const next = pressed ? CUTS[at + 1] : undefined;
  f.play(next ?? 'CarryBlade', { fade: next ? 0.1 : 0.25 });
}
```

The third ends as its carry stands. The first and the second end wound up for what comes next; when nothing does, go to the carry with a fade of 0.2 to 0.3 s. `speed` from 0.6 to 1.6 makes the string a heavy one or a quick one. `CLIP_INFO[name].from` and `into` say all of this as data.

More with a blade: `BladeParry` takes a blow on it (`struck` at 0.18, on the hand that has it) and `Riposte` begins where that ends and lands 0.27 s later, before ending in `CarryBlade`. `ReverseStab` drives a dagger held the other way up down past a guard, from `CarryReversed` and back to it. `BackStab` is for someone whose back is turned: a hand on the shoulder (`reach`), the blade in from below (`strike`), let go (`release`). `TwinCut` has a blade in each fist and two `strike` marks, 0.37 on the right hand and 0.64 on the left.

**Behind a shield.** `RaiseShield` lies over any gait (`f.gesture('RaiseShield')`). `BraceShield` begins and ends in `ShieldGuard` and is for a blow that is too heavy for `ShieldBlock`: `struck` at 0.30, driven back over the rear foot, the knees giving under it, and then out again.

The `pavise` stands by itself. `PlantShield` begins in `CarryShield`, the crossbow in the other hand: the shield goes into the ground at 0.56, its stay is out and the hand leaves it at 0.80 (`release`), and the clip ends down behind it in `AimBehind`, the tiller on its rim. `ShootBehind` goes from there and back, and `TakeUpShield` puts the stay in and has the shield on its arm again (`reach` at 0.44). From 0.80 until that `reach` the shield is a thing in the world: `CLIP_INFO[name].world` says where it stands and `f.propAt` puts it there; leave it standing and it is cover.

**Shot and thrown in the middle of a fight.** `AimCrossbow` and `ShootCrossbow` (`launch` at 0.10) aim straight ahead of the figure, where `AimRifle` stands 30° aside; both go over a gait. `Span` winds the crossbow again. `SlingQuick` has its stone away in 0.8 s, once round the head. `Lob` throws a flask high (`launch` at 0.44) with the turn of the chest behind it, at a run too. `SetSnare` has a snare down in 0.92 s (`release`) and is up again at 1.6.

**Out of the way.** Seven leaps and a roll take a figure five metres in half a second, its face to whoever strikes: `DodgeBack`, `DodgeLeft` and `DodgeRight`, the four between them (`DodgeBackLeft`, `DodgeBackRight`, `DodgeAheadLeft`, `DodgeAheadRight`), and `DodgeRoll` straight ahead. Each is one push and one landing (`leap` at 0.05, `land` at 0.47; the roll has a `step` for each foot as it comes up) and ends in `Guard`. The clip stays on the spot and the game moves the figure: at `speed`, 10 m/s, towards `heading`, for the first `travels` seconds, 0.5. The feet are drawn for just that, and hold the ground while they are on it. From there to 1.07 s the figure stands where it is and gets its weight back; a next move may cut in at any time after the landing.

**Struck, held and thrown.** A light blow is laid over whatever plays, and the legs go on with what they do: `gesture('Hit')` for one from in front, `HitBehind` for one between the shoulders, `HitSide` for one on the right (`mirror: true` for the left), each 0.7 s with `struck` at 0. The chest goes first, away from the blow, and the head is whipped after it. Played as clips of their own they take a step as well.

`struckFrom(from, how)` picks the answer by the side a blow comes from, in degrees to the left of the way the one who is struck faces (0 in front, 90 on the left, 180 behind), and by how hard it lands. Each begins with the blow, so start it on the other one's `strike`:

| `how` | from in front | from behind | from a side | |
|---|---|---|---|---|
| `'light'` | `Hit` | `HitBehind` | `HitSide` | laid over what plays (`over: true`), which goes on |
| `'heavy'` | `Stagger` | `Stumble` | `StaggerSide` | breaks off what was being done: four steps to stand again |
| `'down'` | `Knockdown` | `KnockdownFront` | `KnockdownSide` | off the feet, to `Fallen`, `FallenFront` or `FallenSide` |
| `'dead'` | `Die` | `Slain` | `Slain` | |

```ts
const a = struckFrom(90, 'heavy');         // { clip: 'StaggerSide', mirror: true, over: false, side: 'left' }
if (a.over) f.gesture(a.clip, { mirror: a.mirror }); else f.play(a.clip, { fade: 0.05, mirror: a.mirror });
```

`Rooted` is a loop for feet that are held to the ground: it pulls at the one and at the other, neither moves, and the arms are free for a blow or a spell laid over it. `Dazed` is somebody who is not there: upright and still, a hand forgotten halfway to something, the head sinking as in a doze. `Stunned` goes round over weak knees; the two are told apart from across a street. `WoundedStand` is how a figure waits that walks as `Wounded` does: bent over the hand on its side, with a stab of pain now and then.

`KnockedBack` and `PulledIn` stay on the spot as the dodges do, and the game moves the figure: at 8 m/s towards `heading` (180 and 0) for the first `travels` seconds, 0.5. The feet leave the ground at 0.05, the `land` is at 0.47 and the second foot's `step` at 0.55, and from 1.1 s the figure stands. For another distance in the same time, move it by as much and leave the clip as it is.

```ts
const c = CLIP_INFO.DodgeLeft;                                  // { …, speed: 10, heading: 90, travels: 0.5 }
f.play('DodgeLeft', { fade: 0.05, speed: c.travels! / seconds }); // `seconds`: how long the game's own rules give it

// each frame, until `seconds` are over: `metres` (5 for a figure of 1.75 m) / seconds, that way
const way = yaw + (c.heading! * Math.PI) / 180, by = (metres / seconds) * dt;
f.object.position.x += Math.sin(way) * by;
f.object.position.z += Math.cos(way) * by;
```

`Dodge`, 0.9 s, is the one that goes nowhere: a long step to the right and home again.

**What hangs on the belt.** A canteen, a flashlight, a radio, a ring of keys, a flask (one of the `potions`) and a wrench (by itself as `wrench`, or with the `tools`) hang at the hip in plain sight, and one pair of clips serves them all (`HUNG` lists the kinds): `BeltTake` lifts the thing off its hanger and `BeltPut` hangs it back, with the same four moments. The hand comes to it from outside, the hip pushed out to meet it and the eyes going down to it; the thing leaves as it hangs (the canteen up out of its strap, the radio up off its clip, the flashlight and the wrench sideways out of their rings, the keys off their hook, the flask sideways out of its loop), and the take ends with the arm hanging and the thing in the fist, its top to the front. What comes next is the game's: `Drink` for the canteen, `Swig` or `Drink` for the flask, `Repair` for the wrench, a clip of its own for the others. The strap, the clip, the ring, and the chain of the keys with its hook, stay on the belt.

```ts
const f = new Flexoid({ parts: { hip: 'canteen' } });
f.play('BeltTake');           // reach 0.34, take 0.38: the canteen is in the right hand; 1.1 s
f.play('Drink');
f.play('BeltPut');            // stow 1.00, release 1.14: it hangs again; 1.5 s
```

The hand is the one on the thing's own side, as with a pocket: the canteen and the wrench hang at the right hip and the right hand takes them, the radio, the flashlight, the keys and the flasks hang at the left and the clip is played the other way round by itself (`userData.carry.hand` is `'L'`, `mirrored: true`), whichever hand the character is better with. `nearHand(holds)` says which kinds are taken this way; a weapon is drawn by the hand that fights with it. What is done with the thing next goes with the hand that has it: a left-hander who took the canteen with the right hand plays `Drink` with the right, and `Phone` is played with the hand the radio is in.

What a hand takes from a hip swings a little in a gait, the faster the gait the more: the canteen, the radio, the flashlight, the keys, the flasks and the wrench bounce outward off the hip after each footfall and fall back, 6° at a walk and 13° at a run (enough to be seen across a street), never into the leg, their hangers staying where the belt has them; a scabbard swings to and fro with the leg of its side, 4° at a walk and up to 9°. This is baked into the gaits of whoever wears such a thing and of nobody else, a fixed swing in step with the feet and not a simulation.

**A slate in its sleeve.** The hip part `datapad` keeps the library's `datapad` at `hipL`, standing in an open sleeve behind the hip with its screen out, leant 38° so that a hand lies on it without the wrist being forced. `SlateTake` goes in behind it with the back of the hand to the body, lifts it up out of the sleeve, brings it round the side and turns it up before the body: it ends lying on the flat of the open hand with its screen to the eyes, which is where `TakeNotes` and `Read` have one, and `SlatePut` begins there and slides it back. `SLEEVED` lists the kinds taken this way.

```ts
const f = new Flexoid({ parts: { hip: 'datapad' } });
f.play('SlateTake');          // reach 0.46, take 0.50: the slate is on the left hand; 1.65 s
f.play('TakeNotes');          // the right hand writes on it: hold a pen in it (f.propsFor('TakeNotes') has one)
f.play('SlatePut');           // stow 1.40, release 1.54: it stands in its sleeve again; 2.05 s
```

The hand is the one on the sleeve's side, as with what hangs on the belt. But a slate is held by the hand that does not write, so a left-hander wears the sleeve on the right hip and takes the slate with the right hand, and the slate that comes out of it is the make for that hand, the other way round (`thing.userData.mirrored`), as a prop from `f.propsFor` is; `{ id: 'datapad', mirror: true }` puts it there for anyone. Both clips are gestures (`'upper'`). The screen is lit on a pristine and a worn outfit and dead on a ragged or torn one, where the slate has no `datapad_glow` mesh; the sleeve's channels are the part's (`main` the sleeve, `trim` the slate's case, `metal` its bumpers and the snap, `glow` the screen), and nothing shows on the screen but a fixed readout.

**What a hand moves on the body.** A scabbard hangs steep, and a blade that left it along that line would bring the hilt up past the chin. So the scabbard hangs on a bone of its own, `LeftHipGear`: the other hand lays it level as the sword hand comes for the hilt, the blade leaves forward at the height of the hip, and putting it away the scabbard is held level until the point is home. The way home is not the way out played backwards: from the guard the point is lowered in front and brought back to the mouth with the trunk bowed over it, the hilt under the chest and the elbow under the shoulder all the way. In the guard the sword hand is before the breastbone, so the hilt is clear of the face of someone who stoops. A blade on the back is longer than an arm can pull out behind a shoulder, so its scabbard is closed only at the lower end, a cup for the point, with an open tray above it, and hangs on `BackGear`: the other hand goes to the baldric, the scabbard is tugged a little forward and out over the shoulder so that the hand takes the hilt beside the head and not behind it, the blade slides up the tray until its point is over the cup's rim (`pull` of `backR`, 32 cm at 1.75 m), is lifted out with the point let down behind the shoulder, and comes forward past the ear into the guard. Put away it is laid in the tray and slid home. Seven such helper bones end the skeleton (`HELPER_BONES`): `LeftHipGear` and `RightHipGear` for what hangs at a hip, `BackGear` for what lies across the back, `LeftSkirt` / `RightSkirt` and `LeftLapel` / `RightLapel` for the front of a coat below the waist and over the chest. A clip turns one only for what the outfit hangs on it: the hip scabbard and the back scabbard in their draws, whatever hangs at a hip in a gait (above), and the fronts of an open coat (below). The others are at rest in every clip. In a file with `bones: 'used'` they are always in the skeleton and have tracks only where something hangs on them or cloth is weighted to them. A game that splits a clip into halves by bone names itself counts them to the upper half, as `upperBody(clip, 'upper')` does: the two skirt bones as well, though they hang on the thighs.

**The left hand.** `leftHanded: true` in the config (or `f.setLeftHanded(true)`) wears what the outfit keeps on the other side, the sword on the right hip, the holster on the left, and plays every clip with something in a hand, every draw and the whole fight the other way round: `isHanded(name)` says which. The clip keeps its name; its `userData` has `mirrored: true` and the hands, moments and carry point of the other side. `f.play(name, { mirror: true })` does it for one clip, and a part alone can be worn the other way round with `{ id: 'scabbard', mirror: true }`. A canteen, a radio and a flashlight stay on their own sides, as pockets do: the hand of that side takes them.

#### Pockets, pouches and bags

A pocket is a carry point too: a place with nothing of its own in it, for a small thing of the game's (a phone, a purse, a flask, a key). `f.carry.pocketR` is `{ holds: 'item', thing: false, filled: false, inside: true, … }`. The node is where a hand has the thing while it is in, turned as that hand lies there (fingers down the way in, palm to the body), and `pull` is the way back out by the mouth. An outfit has only the places its parts have:

| Carry point | On | Is | Parts that have it |
| --- | --- | --- | --- |
| `pocketL` `pocketR` (`LeftPocketCarry` `RightPocketCarry`) | `Hips` | a front trouser pocket | bottoms `jeans` `shorts` `slacks` `overalls` `techpants` `jumpsuit` `coverall` |
| `seatL` `seatR` (`…SeatCarry`) | `Hips` | a back pocket | the same without `slacks`, and `cargo` |
| `breastL` `breastR` (`…BreastCarry`) | `Chest` | a breast pocket, for the hand across from it | tops `shirt` `suit` `labcoat` `scrubs` on the left; `flannel` `flightsuit` `coverall` on both sides |
| `insideL` `insideR` (`…InsideCarry`) | `Chest` | the pocket inside the front of a coat, for the hand across from it | tops `jacket` `coat` `suit` |
| `pouchL` `pouchR` (`…PouchCarry`) | `Hips` | a pouch on the belt, gone into from above | belts `utility` `toolbelt` (both), `wrap` (right); hip `pouches` (right), `fannypack` (left) |
| `sideL` (`LeftSideCarry`) | `Hips` | the open pocket on the front end of a bag at the hip | back `messenger` |
| `packL` `packR` (`…PackCarry`) | `Chest` | the side pocket of a pack on the back | back `backpack` |

Seven pairs of clips go into them, each for a way the arm has to go. The body makes room first: the weight goes onto the other foot and the knees give a little, the eyes find the place before the hand is half way there, the trunk bows and leans for a place low at the hip, and the arm that has nothing to do swings against the turn of the trunk; the feet stay where they are.

| Clips | Into | The move |
| --- | --- | --- |
| `PocketTake` `PocketPut` | `pocketR` | the hand slides in at the hip, the shoulder dipping after it |
| `BackPocketTake` `BackPocketPut` | `seatR` | behind the hip, the elbow out, and round the hip to the front |
| `BreastPocketTake` `BreastPocketPut` | `breastL` | up across the chest, the hand over the pocket palm down and its fingers hooked in; the thing comes up and forward |
| `CoatPocketTake` `CoatPocketPut` | `insideL` | flat under the coat front, the other hand at its edge |
| `PouchTake` `PouchPut` | `pouchR` | the hand over a small pouch on the front of the belt, its fingers hooked in; down into one at the side of the hip, or one big enough to take it |
| `BagTake` `BagPut` | `sideR` | the elbow back, the hand over the open pocket on the bag's front end and its fingers hooked in, the trunk leaning away and the head turned down to it |
| `PackTake` `PackPut` | `packR` | the elbow out and up, the hand back past the ribs to the pack's side |

```ts
f.stow(phone, 'pocketR');     // the game's own thing in the pocket: out of sight (flexoid hides what is `inside`, and shows it again in a hand)
f.play('PocketTake');         // reach 0.70, take 0.74: the phone is in the hand, and seen
f.play('HoldItem');           // where the take ends: held before the belly, the eyes on it
f.play('PocketPut');          // stow 0.89: back in the pocket and out of sight; release 0.99
```

Each take starts standing easy and ends in the first frame of `HoldItem`; each put starts there and is the slower of the two. The hand is on the place at `take` and at `stow` to within a millimetre on every body tried, lies in it as the pocket lies, and leaves along its own length, so the fingers come out by the mouth. Until the `take` the fingers are flat, to go in; from then on they are open under a thing that fills the hand and lies along them, flat to the palm (`grip: 'item'`: +Z along the fingers, +X the way the palm faces in the right hand). A thing that says it is small (`thing.userData.pinch = true`) comes out between thumb and forefinger instead, as `hold(thing, hand, { fingers: 'pinch' })` has it. All of them are gestures (`'upper'`; `HoldItem` is `'R'`): a hand goes into a pocket over a walk or a run.

**A coat in the way.** The fronts of an open coat below the waist (`labcoat`, `coat`: the tag `swept`) hang on `LeftSkirt` and `RightSkirt`, two helper bones on the thighs, so they go with the legs as before. A clip that goes to a place under one holds that front back first and lets it fall when the hand is out: round the thigh to the side for a trouser pocket and for what hangs at the hip (the scabbard that is laid level, a hip holster), past the side for a holster on the thigh, part of the way for the pocket on the seat, which the arm reaches under it. The other front hangs. This is baked into the character's own clips with everything else that depends on the outfit, so those two bones have tracks in the file of anybody who wears such a coat, and a clip taken from somebody in a shirt does not move the coat of somebody else. Under a top that is closed below the waist (`parka`, `robe`, `tunic`) nothing moves: the hand goes into the cloth at the hip as into a pocket of the top's own.

**Which hand.** A pocket is gone into with the hand that can reach it. That is the character's own hand wherever the outfit has the place on that side: a left-hander takes from `pocketL` with the left. Where it has it on the other side only, the clip is played the other way round by itself: the `messenger` hangs at the left hip, so `BagTake` uses the left hand whoever wears it, and a left-hander takes from a shirt's breast pocket with the right. `f.getClip(name).userData.carry` says which hand and which place (`{ hand: 'L', point: 'sideL', holds: 'item', given: true }`), and `mirrored` that the clip is the other way round. Parts with pockets alone stay as they are on a left-hander; `{ id: 'shirt', mirror: true }` wears one the other way round. What comes next goes with the hand that has the thing: with a thing in one hand only, `f.play` gives `HoldItem`, `Phone`, `Give`, `Throw` and every put to that hand (a put only where the outfit has its place on that side), so what the left hand took from the bag is held in the left and goes into the left trouser pocket. `{ mirror }` says it outright.

What is not there: flaps and lapels do not move (the bag's flap stays shut, which is why the hand goes to the pocket on its end), and the far hand does not hold a bag open (the hand at a coat's edge is the one exception); a long coat or a shirt worn out hangs over a trouser pocket and the hand goes through it; thigh pockets, the hand pockets of a jacket, the `duffel` and the pouches of a chest rig are not places; and nothing passes a thing from one hand to the other.

In an exported file the carry points are nodes under their bones, named as in the tables, with what `f.carry` says in their extras; a thing that is out as an object is a node of its own under its carry point (in a game build's file with one mesh under it, `thing_sword`, on the figure's material). A game that plays the file needs no Flexoid object for any of it:

```ts
import { carryPoints, marksPassed } from 'flexoid';

const carry = carryPoints(gltf.scene);        // { hipL: { node, bone: 'LeftHipGear', holds: 'sword', pull, thing, filled }, … }
carry.hipL.node.add(sword);                   // made like a held thing: it hangs hilt up in the scabbard

const use = clip.userData.carry;              // of DrawSword: { hand: 'R', point: 'hipL', holds: 'sword', given: true }
for (const mark of marksPassed(clip, before, action.time)) {
  if (mark.kind === 'take') gltf.scene.getObjectByName(use.hand === 'R' ? 'RightGrip' : 'LeftGrip').add(sword);
  if (mark.kind === 'stow') carry[use.point].node.add(sword);
}
```

A pocket's node says `inside: true`: hide the thing at `stow` and show it at `take`, in the hand `clip.userData.carry.hand` names. A file has each clip one way round, so where a take's `mirrored` is not `HoldItem`'s (a bag on the left hip of a right-hander), hold the take's last frame, or put `HoldItem` in the file the other way round as well (`extraClips: [f.getClip('HoldItem', true)]`: the same name, told apart by `userData.mirrored`).

A left-hander's file has the clips for the left hand under the usual names. A file of clips to share between bodies (`exportClips`) has no carry points and nothing in the hands, and a draw from it is the draw of the body it was baked for: export the draws with each character whose hand has to land.

### Moments in a clip

A game hangs things on moments: the footstep on the footfall, the damage on the blow, the item changing hands as the hand closes on it. `CLIP_INFO[name].marks` lists them, in order and in seconds, for the 397 clips that have any:

```ts
CLIP_INFO.Walk.marks;     // [{ t: 0, kind: 'step', bone: 'LeftFoot' }, { t: 0.52, kind: 'step', bone: 'RightFoot' }]
CLIP_INFO.Punch.marks;    // [{ t: 0.24, kind: 'strike', bone: 'RightHand' }]
CLIP_INFO.Hit.marks;      // [{ t: 0, kind: 'struck', bone: 'Chest' }, { t: 0.14, kind: 'step', bone: 'RightFoot' }, …]

f.onMark = (mark, clip) => {                // called from f.update(dt) as the playing clip goes through each one
  if (mark.kind === 'step') dust(f.bones[mark.bone].getWorldPosition(new THREE.Vector3()));
};
```

| `kind` | The moment | Clips |
| --- | --- | --- |
| `step` | A foot comes down and takes weight. | every gait (the left foot at the start of the loop; `Shamble` drags the right), `TurnLeft` `TurnRight`, and each step, stamp and lunge elsewhere: `Attack` `Slash` `Stab` `Smash` `Kick` `Roundhouse` `Hit` `Throw` `Cast` `Shoot` `Catch` `Dodge` `DodgeRoll` `Roll` `Slide` `Bow` `Salute` `Dance` `Angry` `Startled`, the rungs of `Climb`, the ledge of `Mantle` |
| `leap` `land` | The feet leave the ground; the body comes down on it, on its feet after a leap or, in a fall, on its back, its front or its side. | `Jump` `Flip` `Vault` `Cheer`, the dodges; `Land`; `Knockdown` `KnockdownFront` `KnockdownSide` `Die` `Slain`; `KnockedBack` `PulledIn` |
| `strike` | The blow or the tool lands: do the damage, split the log. `TwinCut` has two, one on each hand. A thing at the end of a rope lands when the rope is there, after the hand has stopped (`Crack`, `Lasso`, `ThrowHook`, `CastNet`). | `Attack` `Slash` `Stab` `Smash` `Punch` `Uppercut` `Kick` `Roundhouse` `Shove` (both hands) `Tackle` (the right shoulder, a long step from where it set off) `Chop` `Mine` `Dig` `Hammer`, each cut of `Slice`, the spoon knocked twice on the rim in `Stir`, and each stroke of `Sweep` as the broom bites (on the left hand, the lower one, which pulls it) |
| `launch` | Something is sent on its way: the stone leaves the hand, the arrow the string, the shot the barrel, the spell the fingers, the earth the spade. Start it flying here. | `Throw` `Shoot` `FirePistol` `FireRifle` `FireKneel` `FireProne` `Cast` `Summon` `Dig` `Sling` `SlingQuick` `ShootCrossbow` `ShootBehind` `Lob` `Lasso` `ThrowHook` `CastNet` |
| `struck` | The blow this clip is the answer to arrives. | `Hit` `HitHead` `HitGut` `HitBehind` `HitSide` `Stagger` `Stumble` `StaggerSide` `KnockedBack` `PulledIn` `Knockdown` `KnockdownFront` `KnockdownSide` `Die` `Slain` (at 0: they begin with it, and the mark's bone says where it lands: the chest, the head, the hips), `Parry` (0.14: the forearm is up to meet it), `ShieldBlock` and `BraceShield` (on the arm behind the shield), `BladeParry` (0.18: on the hand that has the blade), the three `HelpUpTake…` (0.8: a friend's hand is laid on them) |
| `reach` | The hand is on the thing: picked up, caught, taken hold of; two hands meet. | `PickUp` `Catch` `Take` `Gather` `Interact` `Comfort` `Hug` `Handshake` `HelpUpGive` (and the one helped) `HighFive` `Clap` `Shoot` (the arrow) `Reload` (the magazine) `Vault` `Climb`, the four draws (the hand on the hilt or the butt; in `DrawPistol` the other hand coming to it as well), the seven takes from a pocket (the hand closed on the thing), `BeltTake`, `SlateTake`, `Spyglass` (the glass at the eye), `ReadGauge` (the gauge up, then before the eyes), `Swig` (the bottle at the lips) |
| `release` | The hand lets go of what it had. | `Give` `Gather` `Interact` `Handshake` `HelpUpGive` `Reload` `BannerSet`, and the hand leaving a thing it has put away |
| `take` | A thing kept on the body leaves its place, in the hand that reached for it: move it from the carry point to that hand's grip point; out of a pocket, show it. | `DrawSword` `DrawDagger` `DrawDaggers` `DrawAxe` `DrawShield` `DrawStaff` `DrawCrossbow` `DrawPistol` `DrawBack`, `PocketTake` and the six other takes, `BeltTake`, `SlateTake` |
| `stow` | It is back in its place, the hand still on it: move it from the grip point to the carry point; in a pocket, hide it. | `SheatheSword` `SheatheDagger` `HolsterPistol` `SheatheBack`, `PocketPut` and the six other puts, `BeltPut`, `SlatePut` |

Of the clips of work these have marks: `Chop` `ChopLog` `Mine` `Dig` `Hammer` `Chisel` `Forge` `Saw` `Hoe` `Mow` `Reap` `Thresh` `Pitch` `Prune` `Snip` `Gather` `PickFruit` `PickLitter` `Grind` `Stir` `Slice` `Weigh` `Sweep` `Fold` `HangWash` `Lever` `Skin` `SetSnare` `SetTrap` `Lasso` `CastNet`, and the ways in and out of `Chop`, `Mine`, `Gather` and `Skin`. The others go round evenly (`Knead`, `Sew`, `Shear`, `Row`, `Weave` …): a game counts their seconds.

`bone` is the bone that does it or takes it: a foot, a hand (for a weapon or a tool the hand that holds it, so the blow itself is at the thing's business end), `Hips` for the whole body in a leap or a fall. Where that bone is in the world is where the moment happens. A hand that takes a thing up or lets it go has the same times in `hands` (`from`, `to`).

To make a blow connect, start the other body's answer at the attacker's `strike` less its own `struck`: `Hit` and `Knockdown` 0.24 s after a `Punch` begins, `Parry` 0.10 s after. A thrown or loosed thing starts at the `launch`, from the hand.

In an exported file the marks are in each animation's extras (`clip.userData.marks` after loading with three.js), and `marksPassed` reads either form, for a game that plays the clips through its own mixer:

```ts
import { marksPassed } from 'flexoid';

const before = action.time;
mixer.update(dt);
for (const mark of marksPassed(action.getClip(), before, action.time)) play(mark);   // a CLIP_INFO entry works too
```

The page shows each moment as the clip goes through it (*Display*, *Moments of the clips*). `marksPassed` gives the marks after the first time up to and including the second, and follows a loop round: a mark belongs to the step that arrives at it, which is the frame that shows it, also where fixed steps add up a hair short of it or a file has rounded its times. Only a mark at the very start belongs to the step that begins there. Times are seconds into the clip, whatever speed it plays at. The clips without marks are the ones in which nothing lands, arrives or lets go (`Idle`, `Talk`, `Guard`, `Block` …) and the ones with no floor under them (`Swim`, `Tread`, `Fly`, `Fall`, `Hang`, `Crawl`).

### A clip fitted to the game's own timing

In many games the rules say when a blow lands, and the figure shows it. The clip is then fitted to them: its wind-up is played in the time the ability has for one, and what comes after the blow in the time that is left.

```ts
const { duration, marks } = CLIP_INFO.Attack, blow = marks.find((m) => m.kind === 'strike').t;   // 0.54
f.play('Attack', { speed: blow / windUp });      // the blow falls `windUp` seconds from now
f.onMark = (mark) => { if (mark.kind === 'strike') f.pace((duration - blow) / recovery); };
```

- `f.pace(speed)` has what plays go on at another speed from where it is, without beginning again and without a new cross-fade. `f.paceGesture(speed, part)` does it to a gesture.
- `f.pause()` keeps what plays as it is until `f.resume()`, `f.pause(0.5)` from the moment it comes to half a second: an arm held back for as long as the rules want. It comes to exactly there however long the frames are, so a mark behind it is told only once the clip goes on. A face goes on blinking, and a gesture laid over the clip goes on.
- `CLIP_INFO[name].from` and `into` name the clip whose pose it begins in and the one whose pose it ends in, and `holds` says that it stays in its last pose: `Punch`, `Parry` and `Uppercut` begin and end in `Guard`, `DrawSword` ends in it, `GetUp` begins as `Fallen` lies, which is how `Knockdown` ends. Without them it begins and ends standing easy. Two clips that have a pose in common follow each other without a jump.

A performer in a scene (`Cast`) who draws goes on into the guard and stays there; one whose clip ends as it began goes back to the stance they were in.

### Skinning an animal

`SkinReady` (1.15 s) goes down on both knees beside an animal that lies there and holds its last pose, `Skin` goes round for as long as the work takes (3.2 s a round, a cut at each `strike`: 0.62, 1.32 and 2.02), and `SkinEnd` (1.55 s) gets up again from wherever that is:

```ts
for (const p of f.propsFor('Skin')) f.hold(p.object, p.hand, p.hold);   // a skinning knife in the right hand
f.play('SkinReady');
f.play('Skin', { fade: 0 });                           // as that ends: the knife along under the hide, the left hand draws it up
f.play('SkinEnd', { fade: 0.15 });                     // whenever the time is up
```

The hide comes off 0.24 m over the ground and 0.52 m ahead of the figure's place (`CLIP_INFO.Skin.world`): stand whoever skins it that far from the animal's belly, at a right angle to it. What lies there afterwards is the same animal with `stripped: true` ([Animals](#animals)).

### Somewhere to sit

`Sit`, `Drive`, `Ride`, `SitGround` and `SitFloorCross` put the body on something the game brings: a chair, a driving seat, a mount, the floor, `DriveCart` on the box of a cart, `RidePillion` on a mount behind who rides it, `Write` on a chair at a desk and `Row` on the thwart of a boat (the seat 0.41 m up for the usual body, a rowlock 0.72 m to each side and 0.72 m up) and `Milk` on a low stool (0.33 m up), and `Cycle` on the saddle of the `bicycle` in its hands. `SitDown` and `StandUp` are the way onto a chair and off it: the first begins and the second ends standing over the feet, a step ahead of where `Sit` has the body (`performer.sit(seat)` and `rise()` under [Acting in a scene](#acting-in-a-scene) do the walking up to it, the turn and that step). `CLIP_INFO[name].seat` says what each was drawn for, and `f.contacts(name)` where this body touches it, in metres in the character's own space (x to its left, y up, z ahead, from the spot of floor it stands on):

```ts
CLIP_INFO.Drive.seat;            // { on: 'chair', thing: 'driving seat, with an upright wheel before the chest and a pedal under the right foot', wheel: true }

const c = f.contacts('Sit')!;    // null for a clip that does not sit; these numbers are the default body's
c.seat;                          // [0, 0.408, -0.06]       the top of the seat, under the middle of the hips
c.depth;                         // 0.346                   the thighs lie on it this far forward of that
c.back;                          // [0.005, 0.827, -0.192]  where a backrest meets the back
c.feet.L.ball;                   // [0.269, 0, 0.458]       under the ball of the left foot
c.hands.R;                       // [-0.164, 0.55, 0.29]    the right hand's grip point, on the thigh

// the character onto a chair that stands in the world, both facing the same way: seat to seat
f.object.position.copy(chairSeatTop).sub(new THREE.Vector3(...c.seat).applyQuaternion(f.object.quaternion));
// or the furniture to the character
wheel.position.copy(f.object.localToWorld(new THREE.Vector3(...f.contacts('Drive')!.wheel!.at)));
```

| Field | In | What it is |
| --- | --- | --- |
| `seat` | all | The top of the seat under the middle of the hips: the chair's seat, the saddle, the floor (y = 0). |
| `depth` | `Sit` `Drive` `DriveCart` `Write` `Row` `Milk` | How far forward of `seat` the thighs lie on it. A seat that deep ends at the back of the calves. |
| `back` | `Sit` `Drive` `DriveCart` `Write` `Row` `Milk` | The hindmost point of the back: a backrest stands behind it. A bench or a crate without one does as well. |
| `feet.L` `feet.R` | all | Two points on each sole: `heel`, under the ankle, and `ball`, under the ball of the foot, which is where a pedal or a stirrup goes. In the chairs and on the floor the left foot stands flat (y = 0) and the right is out on its heel with the toes up, in `Drive` on a pedal; in `Ride` both hang in stirrups, clear of the ground. |
| `hands.L` `hands.R` | all | Each hand's grip point (where `LeftGrip` and `RightGrip` are): on the thighs, on the wheel's rim, on the reins, on the paper and over it with the pen. On the ground, the spot of the floor under the palm. |
| `wheel` | `Drive` | `at`, the middle of the wheel, and the `radius` of its rim. It stands upright and faces the driver; the rim goes through both fists, to within a centimetre, all the way round the loop as they turn it a little each way. |
| `desk` | `Write` | The top of the desk under the middle of the paper, a sheet of 21 by 29 cm at this size (0.71 m up and 0.35 m ahead on the default body). The left hand lies on a top this high and holds the paper down, and the pen's point comes down on it. |
| `bounce` | `Ride` | The saddle goes up and down by this much either side of `seat`, once a loop. |
| `girth` | `Ride` | The room between the legs at the knees: how wide the mount's back may be there. |

The numbers are this body's: a child's chair is 12 cm lower than the default adult's (0.29 m against 0.41 m), its wheel lower and nearer. They are taken at the start of the loop and from the bare body, so clothes add their thickness: a skirt lies on the seat, a cape hangs through a solid backrest. Furniture of a fixed height takes the character raised or lowered by the difference (the first line above does that); the feet then hang or sink by as much, which a few centimetres do not show. The wheel is a small one, 19 cm across on the default body, because the fists are close together: a wider wheel has its middle at `wheel.at` and the hands inside its rim.

In an exported file both are in the extras of each animation that sits, the contacts already worked out for the body in the file: `clip.userData.seat` and `clip.userData.contacts` after loading with three.js. `npx tsx scripts/dev/seats.ts Farmer` prints them for a preset or a config.

### A gesture over a gait

People wave, nod and talk into a phone while they walk. `f.gesture(name)` lays a clip's arms and head over whatever plays, and the trunk, the hips and the legs go on as they were:

```ts
f.play('Walk');
f.gesture('Wave', { loop: false });   // the right arm and the head wave once, then go back to the walk
f.gesture('Phone');                   // a clip that loops stays,
f.play('Run');                        // through a change of gait,
f.gesture(null);                      // until it is told to end
```

`CLIP_INFO[name].gesture` marks the 169 clips that read well this way, each looked at over `Walk` and `Run`, and says which of the clip is laid over:

| `gesture` | Laid over | Clips |
| --- | --- | --- |
| `'L'` | the left arm, the neck and the head | `CheckWatch` `CarryShield` `RaiseShield` `HoldSide` |
| `'R'` | the right arm, the neck and the head; the left arm goes on swinging | `CarryBlade` `CarryStaff` `Wave` `Point` `Salute` `ThumbsUp` `Beckon` `Halt` `HighFive` `Facepalm` `LookAround` `Give` `Take` `Drink` `HoldItem` `RaiseLantern` `CarryHung` `CarryCrook` `CarryShoulder` `Lead` `BannerShoulder` `BearPole` |
| `'both'` | both arms, the neck and the head | `CarryGreat` `CarryCrossbow` `CarryArms` `EatHungry` `Talk` `TalkLow` `TalkClasped` `Listen` `Argue` `Shrug` `Clap` `Phone` `Cheer` `Think` `Angry` `Yawn` `Taunt` `Flex` `Scared` `Cry` `Eat` `Read` `Throw` `Catch` `Guard` `Block` `AimPistol` `FirePistol` `TakeNotes` `GlovesOff` |
| `'head'` | the neck and the head | `Nod` `ShakeHead` |
| `'upper'` | both arms, the neck and the head, and the spine and the chest with them | `DrawSword` `SheatheSword` `DrawDagger` `SheatheDagger` `DrawPistol` `HolsterPistol` `DrawBack` `SheatheBack` `DrawDaggers` `SheatheDaggers` `DrawAxe` `StowAxe` `DrawShield` `StowShield` `DrawStaff` `StowStaff` `DrawCrossbow` `StowCrossbow`, `BeltTake` `BeltPut`, `SlateTake` `SlatePut`, `Spyglass` `ReadGauge` `Swig` `Examine` `Binoculars` `ReadCompass`, `AimGun` `FireGun` `ThrowGun` `RadioGun`, `AimCrossbow` `ShootCrossbow` `SlingQuick` `Lob`, `CutQuick` `HewQuick` `StaffQuick` `StabQuick` `PunchQuick` `CastQuick` `BurstQuick` `ChannelQuick`, `ChargeLow` `ChargeMid` `ChargeFull` `ChargeRelease`, `WardReady` `WardHold` `WardEnd`, `BandageArmReady` `BandageArmHold` `BandageArmEnd` `BandageSideReady` `BandageSideHold` `BandageSideEnd`, `HoldStiff`, `HoldChild` `BearInArms` `BearShoulders` `BearLegs` `LeanOn` `PropUp`, `CastFails` `CastStaffFails`, `Hit` `HitBehind` `HitSide` `HitHead`, and the fourteen clips into a pocket, a pouch or a bag |

The options are `fade` (seconds to come in and to go out, 0.25), `loop`, `speed`, `part` (`'L'`, `'R'`, `'both'`, `'head'` or `'upper'`, to lay any clip over, or another part of these) and `hold` (seconds into a clip that plays once at which it stays as it is: a salute kept up, a hand held out, until `f.gesture(null)`, from where it plays out). A gesture that does not loop starts to let go a fade before its end and is gone as it ends (or, played fast, a little after: never before the last of its moments); `f.gesturing` names the one in place (the newest), `f.gestures` all of them.

Several go together where each has an arm of its own: a phone in one hand and a wave with the other, a nod or a shake of the head over either. One that wants an arm that is taken sends the gesture that has it away (`gesturesClash(a, b)` says which parts do), and the head goes with the one that came last and back to the one before when that ends. `f.gesture(null, { part: 'R' })` ends only what has the right arm.

```ts
f.gesture('Phone', { part: 'L' });    // the left hand to the ear
f.gesture('Halt');                    // the right hand up, the phone staying where it is
f.gesture('ShakeHead');               // and the head shaken over both
```
 Its moments on the arms reach `onMark` (the `launch` of a `Throw`); the footfalls are the gait's. The page has it under *Move*, *With the arms*.

A game that plays a loaded file through its own mixer uses the same thing by itself. The file says which clips are gestures (`clip.userData.gesture`):

```ts
import { Gestures } from 'flexoid';

const gestures = new Gestures(mixer);
mixer.clipAction(clips.Walk).play();
gestures.play(clips.Wave, { loop: false });

gestures.update(dt);        // every frame, before the mixer
mixer.update(dt);
```

`Gestures` plays the gesture's own bones as one more action, so much heavier than what is under it that it takes them over. Nothing about the actions under it changes, and they may cross-fade as they like meanwhile. For an engine that masks by clip instead, `upperBody(clip, part)` and `lowerBody(clip, part)` give the two halves as clips of their own, and `gestureBones(part)` the bone names.

The arms are laid over as they hang from the chest, so a hand that goes to the head arrives (a phone at the ear, a salute, a palm on the face), and a hand that went to the hip does not: the hips are the gait's, which is why `Wave` gives only its right arm. A draw has to find a hilt on the belt, so it takes the trunk above the hips along (`'upper'`): the hand is on a sword at the hip or across the back whatever the gait, and within a few centimetres of a pistol on the thigh, which swings with the leg. The pistol keeps its aim over a walk, a run or a strafe, pointing where the body faces. The same goes for a pocket: the hand is in it over any gait. What hangs on the belt hangs still while a hand is at it: under `BeltTake` and `BeltPut` the gait's swing of it is the gesture's to hold. The rifle clips (`AimRifle` and its kin), `Punch` and `Cast` are not among them: they are drawn out of a turned stance, and over a body that faces ahead they point 30° to 40° to one side. `AimGun` is the long gun, or the pistol, for a gait, and `PunchQuick` and `CastQuick` are the punch and the spell (see [Striking on the move](#striking-on-the-move)).

### Striking on the move

Eight clips are drawn for somebody whose legs have something else to do. Laid over a gait they strike, or cast, straight ahead of where the figure faces, within 10° over every walk, pace, jog and run there is, sideways and backwards too:

| Clip | With | Its moment |
| --- | --- | --- |
| `CutQuick` | a one-handed weapon, as `CarryBlade` has it | `strike` at 0.34 of 0.90 s |
| `StabQuick` | a dagger, or anything with a point, as `CarryBlade` has it | `strike` at 0.30 of 0.76 s |
| `HewQuick` | a two-handed weapon, as `CarryGreat` has it | `strike` at 0.44 of 1.05 s |
| `StaffQuick` | a staff or a pole arm, as `CarryStaff` has it | `strike` at 0.39 of 1.00 s |
| `PunchQuick` | the fist | `strike` at 0.23 of 0.72 s |
| `CastQuick` | the open right hand | `launch` at 0.36 of 0.95 s |
| `BurstQuick` | both hands | `launch` at 0.42 of 1.10 s, one mark on each |
| `ChannelQuick` | both hands | goes on until it is let go |

```ts
go.update(dt, speed);                 // Locomotion: any way, at any speed
f.gesture('CutQuick');                // over it; the strike and the steps both reach onMark
f.bearing.jolt(40);                   // hit meanwhile, from 40 degrees to the left: the strike goes on
```

The chest winds back and goes through with the blow, and the hips stay the gait's. `CLIP_INFO[name].squares` says that the trunk is brought round to face where the figure does while such a gesture is on, however far the steps have turned the hips (45° for a pace to the side): so it is for these, for `AimGun` and its kin, the crossbow, `SlingQuick`, `Lob` and the four light hits. A waist has its end, all the same: with the hips turned to the left for a step that way there is less of the wind-up of a right hand to see. A game with a mixer of its own does the same with `bearing.square = gestures.square` before `bearing.update(dt)`.

`f.bearing.jolt(from, much)` is a hit on somebody who is not to be interrupted. It is no gesture and takes the place of none: over whatever plays the chest gives way, the head is thrown after it, and in half a second both are back. `from` is the side it came from, degrees to the left (180: from behind), `much` 0.5 for a tap and 1 for a hard one; several add up. `gesture('Hit')` moves the arms too, and takes the place of a strike that is on.

### A blow that is seen coming

A big blow, a shot or a spell can be had in three parts, for a game that lets the other side see it coming: `…Ready` winds up, `…Hold` stays wound up for as long as the rules say, `…Strike` (for a spell `…Release`) lets go and recovers. The whole of it in one go is the clip without an ending to its name.

| | winds up | lands after | free again after | reach, arc | held as |
| --- | --- | --- | --- | --- | --- |
| `Smash` | 0.5 s | 0.62 s | 1.22 s | 1.3 m, 20° | the maul down the back, both elbows high |
| `GreatSlash` | 0.5 s | 0.27 s | 1.04 s | 1.75 m, 120° | turned away, the blade level behind the back |
| `Lunge` | 0.5 s | 0.26 s | 1.1 s | 1.8 m (a sword), 10° | low and side-on, the point drawn back by the ear |
| `SpearThrust` | 0.4 s | 0.33 s | 0.88 s | 1.8 m, 10° | the shaft drawn back along its own line |
| `ShieldBash` | 0.35 s | 0.27 s | 0.78 s | 1.1 m, 40° | small, drawn up behind the board |
| `Tackle` | 0.4 s | 0.29 s | 1.35 s | 0.9 m, 40° | down over the back foot, the arms wide |
| `Throw` | 0.4 s | 0.32 s | 0.94 s | | the arm cocked by the ear, the other one pointing |
| `Shoot` | 1.1 s | 0.07 s | 0.74 s | | the bow at full draw |
| `Cast` | 0.45 s | 0.23 s | 1.14 s | | coiled over what is between the hands |
| `CastHigh` | 0.55 s | 0.24 s | 0.98 s | | both hands up to the sky |
| `CastStaff` | 0.55 s | 0.24 s | 0.98 s | | a staff planted, the other hand raised to it |
| `CastGround` | 0.5 s | 0.25 s | 1.02 s | | one arm up like a flag, the other low and ahead |

"Lands after" and "free again after" count from the beginning of the third part. All three meet in one pose, so they follow each other without a fade, and the hold can be left at any moment with a short one:

```ts
f.play('SmashReady', { props: true });              // it ends in the pose of SmashHold and stays there
// … as it ends, for as long as the rules say:
f.play('SmashHold', { fade: 0, props: true });      // breath, weight and a shake that comes and goes
f.play('SmashStrike', { fade: 0.1, props: true });  // `strike` at CLIP_INFO.SmashStrike.marks
CLIP_INFO.SmashStrike.blow;                         // { free: 1.22, reach: 1.3, arc: 20, by: 'weight' }
```

`blow` is there for the rules, which need no figure to read it: from when the body is `free` to turn and go again (what is left of the clip only settles), how far ahead of its place the blow gets as it lands, over how wide an arc, and what lands: an `edge`, a `point`, a `weight`, the `body`, or something `thrown`. Metres are for somebody 1.75 m tall with the weapon the clip was drawn with; a longer blade gets as much further. The whole blows (`Smash` and the others) have it too.

`CastBroken`, 1.7 s, is the spell that is stopped before it is let go: what was gathered goes off in the hands, two steps back, and a look at what is left of them. It begins in the pose of `CastHold`; out of the other two holds give it a fade of 0.1.

### Spells held as long as the rules say

Beside the three forms of a cast above there are four more kinds, each to be known by its outline from across a field.

| | begin | go on | end | what is seen |
| --- | --- | --- | --- | --- |
| set down on the ground | `CastGroundReady` 0.5 s | `CastGroundHold` | `CastGroundRelease`, `launch` at 0.25 of 1.25 s | an arm up like a flag; it comes over and down, and at the `launch` points at the ground 5 to 7 m ahead |
| charged | a fade of 0.2 s into `ChargeLow` | `ChargeLow`, `ChargeMid`, `ChargeFull` | `ChargeRelease`, `launch` at 0.2 of 1 s | what is gathered between the palms: before the belly, wide of the breast, over the head |
| a ward | `WardReady` 0.3 s, up at 0.18 | `WardHold` | `WardEnd` 0.6 s | both palms before the face, the weight gone back from them |
| mending one who lies there | `MendReady` 1.3 s | `MendHold` | `MendEnd` 1.7 s | on both knees beside them, both hands on the breast |
| mending one who stands | `MendStandReady` 0.7 s | `MendStandHold` | `MendStandEnd` 0.8 s | a palm to the breast and the other under it, the head bowed |

The charge and the ward are gestures too (`'upper'`), over any gait: a game that lets somebody walk at half speed while they gather lays one step after the other over it and lets go on the move.

```ts
go.update(dt, 0.65);                              // walking slowly
f.gesture('ChargeLow');                           // at 0.6 s, at 1.2 s, as the rules have it:
f.gesture('ChargeMid'); f.gesture('ChargeFull');
f.gesture('ChargeRelease', { fade: 0.1 });        // both hands' `launch` 0.2 s on
```

Every loop is 2 s long and beats twice in it. `CLIP_INFO.MendHold.with` says where the one lies who is mended (on the back, `Fallen`), and `MendStandHold.with` where the one stands (`Idle`, 0.66 m ahead and face to face); the hands are within 10 cm of the breast for people between 1.6 and 1.9 m.

### Weak, hurt, and bound up

Somebody who has lost blood is *weak*, somebody who has been hit is *hurt*, and the two are told apart by the arms: of the weak nothing is held, the head and the arms hang and a knee gives; the hurt hold an arm against the body and keep the head up.

| | Clip | |
| --- | --- | --- |
| weak | `WeakStand`, `WeakWalk` (1.2 m/s) | go on as long as they are asked to |
| fainting | `Faint` 3.6 s, `FaintWalk` 3.9 s | the knees fold, they sit down on their heels and go over to the left from there: nobody takes it for `Knockdown`, which throws one flat on the back. `FaintWalk` begins as `WeakWalk` does, with the left foot coming down, and goes 1.4 m further |
| fainted | `Fainted` | lies there and breathes, no more |
| up again, alone | `RiseWeak` 6.4 s | onto the hands, hands and knees, a foot set, once not enough, and into `WeakStand` |
| hurt | `HurtStand`, `HurtWalk` (1.4 m/s) | bent a little, a forearm across the ribs, the right hand free for what is in it |
| the same over any gait | `HoldStiff` (`'upper'`), `HoldSide` (`'L'`) | the upper body held stiff, for a run; a hand to the wound |
| binding one's own | `BandageArm…`, `BandageSide…`, `BandageThigh…`: `Ready` 0.55 s, `Hold` 1.6 s, `End` 0.9 s | the left upper arm, the left side, the right thigh. Once through is 3 s; the middle goes round as long as it has to. The arm and the side are gestures too (`'upper'`), over a walk |
| binding another | `MendReady`, then `TendHold` or `StitchHold`, then `MendEnd`; `MendStandReady`, `TendStandHold`, `MendStandEnd` | kneeling by one who lies there (`LieStill`), standing before one who stands (`HoldStill`); `with` says where |
| hungry | `HungryIdle` 8 s | a stand in which a hand goes to the belly once |
| a cast that does not come | `CastFails`, `CastStaffFails` 0.5 s, `'upper'` | begin as `CastReady` and `CastStaffReady` do; the hands are up at 0.15 s and down again at 0.35 |

```ts
for (const p of f.propsFor('BandageThighHold')) f.hold(p.object, p.hand, p.hold);   // a roll of linen
f.play('BandageThighReady');                                   // it ends in the pose of BandageThighHold
f.play('BandageThighHold', { fade: 0 });                       // twice round every 1.6 s
f.play('BandageThighEnd', { fade: 0.1 });                      // drawn tight; at its `release` the cloth stays on the thigh
```

### Gathering: in, round and round, and out

`Chop`, `Mine` and `Gather` go round for as long as they are wanted. For work that fills two or three seconds and may be broken off, each has a way in from standing that ends where its loop begins, and a way out:

| | in | round | out | |
| --- | --- | --- | --- | --- |
| wood | `ChopReady` 0.6 s | `Chop` 1.3 s, `strike` at 0.84 | `ChopEnd` 0.6 s | the left hand has the haft from 0.42 s on; one foot goes ahead, the other back |
| ore | `MineReady` 0.6 s | `Mine` 1.2 s, `strike` at 0.77 | `MineEnd` 0.6 s | the same, with a pick |
| herbs | `GatherReady` 0.6 s | `Gather` 2.4 s, `reach` at 0.6, `release` at 1.85 | `GatherEnd` 0.6 s | down on the right knee and up again |

```ts
for (const p of f.propsFor('Chop')) f.hold(p.object, p.hand, p.hold);   // an axe
f.play('ChopReady');                                   // it holds its last pose, which is where Chop begins
f.play('Chop', { fade: 0 });                           // a stroke every 1.3 s
f.play('ChopEnd', { fade: 0.15 });                     // whenever the time is up, from wherever the stroke is
```

An animal is skinned in the same three parts ([above](#skinning-an-animal)).

### A banner set in the ground

| | Clip | |
| --- | --- | --- |
| borne | `BannerShoulder` 6 s, a loop, and over any gait (`'R'`) | the pole on the right shoulder, the cloth behind it |
| set down | `BannerSet` 3 s | up in both fists, into the ground with the whole body over it (`strike` at 1.0 s: the point goes in), leant on until it stands; the right hand leaves it at 1.62 s, the left one at 1.86 (`release`), the eyes go up to the cloth |
| taken up | `BannerTake` 2.6 s | both hands to the pole (`reach` at 0.42 and 0.56 s), rocked loose, out by 1.1 s and onto the shoulder; ends as `BannerShoulder` begins |
| a knee, armed | `KneelArmedReady` 0.8 s, `KneelArmedHold` 6 s, `KneelArmedEnd` 0.8 s | the right knee down, the weapon still in the right hand with its point let down to the ground, the head up |

It stands where `CLIP_INFO.BannerSet.world` has it: 20 cm of the pole in the ground, half a metre before whoever set it and a little to their right. The same place is where `BannerTake` wants it. A banner's cloth has three shapes that the wind sets, in a hand as in the ground:

```ts
import { blow } from 'flexoid';

blow(banner, { speed: 5, heading: 90 }, clock.elapsedTime);     // each frame: metres a second, and to how many degrees left of +Z, in the world
```

Without that call the cloth hangs straight down. It is blown off the pole and never through it: against the wind it lies on it.

### A gun held on its target

`AimGun`, `FireGun`, `RadioGun` and `ThrowGun` are drawn with the hips ahead and lie over any gait; an `Aimer` then turns the trunk at the waist, arms, gun and head with it, until the barrel is on the line it is told:

```ts
import { Aimer } from 'flexoid';

flexoid.armed('carbine').hold(gun, 'R', { fingers: false });    // the hands on this gun's own fore-end
flexoid.gesture('AimGun');                                      // over Locomotion, Walk, Sneak, Crouch, StrafeLeft …
const aim = new Aimer(flexoid);                                 // new Aimer(flexoid, 'L') for a left-hander

go.update(dt, speed);
flexoid.update(dt);
aim.yaw = 10; aim.pitch = -15;                                  // degrees to the left of where it faces, and up
aim.lean = 0;                                                   // degrees leant out to its left, or with a minus to its right; the barrel stays
aim.update();                                                   // after flexoid.update, before a Planter's
```

The gait puts up to 20° into a gun that is only laid over it; with the aimer it is on the line to a tenth of a degree while the waist can follow, which is 60° to the left, 50° down and 35° up standing or walking, 25° up in a crouch, and only 5° to the right, for the chest is turned that way already. Past that `aim.short` says by how many degrees it misses: turn the figure towards what it aims at. `aim.weight` (0 to 1) eases it in and out.

A `Pointer` does the same for whatever plays, a crossbow, a bow, a thrown stone, a spell or a blow, by two angles or at a point that moves, and a `Watcher` keeps the head on something:

```ts
import { Pointer, Watcher } from 'flexoid';

const pointer = new Pointer(flexoid), eyes = new Watcher(flexoid);
pointer.at = target.position;                                   // or pointer.on = true, .yaw and .pitch; null and false: let go
eyes.on = target.position;                                      // eyes.chest = 0.5 has the chest help
eyes.turn(target.position, 1);                                  // or a look that takes a second: the eyes first, then head and neck, the chest last
flexoid.expression.lookAt(target.position, false, true);        // (and the eyes, which wait in the corner for the head)
// each frame, after flexoid.update(dt) and a Planter's update
pointer.update(dt); eyes.update(dt);
```

It waits while nothing plays that aims (`aimWay(clip)` says what would), and `pointer.short` is by how many degrees it misses.

Standing at a corner there are clips for it with the feet and the hips in it: `LeanLeft` and `LeanRight` have the head and the gun some 30 cm out past the edge; the aimer goes over them too. `BlindFire` is down behind cover 1.12 m high (`BLIND_COVER`, for 1.75 m) with the gun over the top, a round a loop. `ThrowGun` and `PlantCharge` have the moments of `ViewThrow` and `ViewPlant`, so what one player sees of their own hands and what the others see of them go together; `KickDoor` lands at 0.52 s, 0.7 m ahead at the height of a lock.

### A hand to a point

A clip puts a hand where its author put it; `reachTo` takes it the rest of the way to where something is, a door handle, a rung, or the hand of someone else:

```ts
import { reachEnd, reachTo } from 'flexoid';

flexoid.update(dt);
reachTo(flexoid, 'R', handle.getWorldPosition(v), weight); // every frame the hand should be there
// …
reachEnd(flexoid, 'R'); // after the last one
```

The grip point goes to the point, the hand keeps the turn the clip gave it and the elbow the side it was on; `weight` from 0 to 1 eases the reach in and out, and past the arm's length the arm is straight toward the point. The arm stays one a body has: its joints within their ranges, no part of it in its own trunk or head, a hand that swings far round its shoulder going by the front. A point it cannot get to that way leaves the hand short, and `reachTo` gives back by how much. The clip's marks say when (`reach`, `release`, `strike`). Arms only. `Give` and `Take` are made for each other: start the `Take` 0.6 s after the `Give`, take both hands to the point between them, and move the thing from one hand to the other at the `Give`'s `release`.

### Down, and brought back

One who is shot down but alive goes on with a pistol: `DownFall` (from standing, 1.35 s, `land` at 0.7) ends where `DownAim` waits, sat back on the left hand with the pistol up. `DownFire` is a round from there, `DownDrag` goes along backwards at 0.3 m/s (`heading` 180: turn the figure's back to where it wants to go) with the pistol still ahead, `DownRise` gets up alone in 2.3 s.

`ReviveGive` and `ReviveTake` are one act of two, 4.9 s, started in the same frame, the one who gives stood beside the other as `REVIVE` says:

```ts
import { REVIVE } from 'flexoid';

const { left, ahead, yaw } = REVIVE;                                   // 0.68 to its left, 0.14 behind its spot, turned to face it
giver.position.copy(downed.localToWorld(new THREE.Vector3(left, 0, ahead)));
giver.rotation.y = downed.rotation.y + (yaw * Math.PI) / 180;
give.play('ReviveGive'); take.play('ReviveTake');                      // take: from DownAim
```

| Seconds | `ReviveGive` | `ReviveTake` |
| --- | --- | --- |
| 0.75 | `reach`, left hand: laid on them | |
| 0.8 | `take`, right hand: the injector from its belt | |
| 1.35 | `reach`, right hand: the injector at the chest | `struck` |
| 1.95 | `release`, right hand | |
| 2.3 | `stow`, right hand: the injector back there | |
| 2.75 | `reach`, left hand: hand in hand | `reach`, left hand |
| 2.77 | | `step`, left foot: drawn in under them |
| 4.3 | `release`, left hand: both stand | `release`, left hand |

Either can be broken off by playing something else (`DownAim`, `Idle`) with a fade; a revival that takes longer in the game plays both slower (`speed`). Both hands are on the same path between the two, so they hold each other within a few centimetres on bodies from 1.6 to 1.9 m.

### Down, and helped up

Somebody knocked down goes the way the blow sends them, lies there alive for as long as the game wants, and gets up alone or with a hand from a friend:

| Struck | The fall | Lying there, a loop | Up alone | Up with help |
| --- | --- | --- | --- | --- |
| from the front | `Knockdown` | `Fallen`, on the back | `GetUp` | `HelpUpTake` |
| from behind | `KnockdownFront` | `FallenFront` | `GetUpFront` | `HelpUpTakeFront` |
| from the right (`mirror`: from the left) | `KnockdownSide` | `FallenSide`, on the left side | `GetUpSide` | `HelpUpTakeSide` |

Each clip begins as the one before it ends. The falls hold their last pose, with `struck` at 0 and a `land`; in the loops they breathe, lift the head, look about and try a leg, so nobody takes them for dead. `Slain` is the other thing: struck, down on the knees and over, with nothing put out against the fall, and it stays so. (`Die` is thrown on its back.) A dead one that a game shows late is played at its end: `f.play('Slain', { at: CLIP_INFO.Slain.duration, fade: 0 })`.

`HelpUpGive` is the friend's part for all three, 4.3 s: down on both knees beside them, a hand laid on them and a word (0.8), hand in hand (from the `reach` at 2.6 to the `release` at 3.85), and both stand. Nothing is in anybody's hands. Where the friend stands is in the clip of the one who lies, `CLIP_INFO[name].with` (and by name in `HELP_UP`, for `back`, `front` and `side`):

```ts
const { left, ahead, yaw } = CLIP_INFO.HelpUpTakeFront.with[0];        // or HELP_UP.front
helper.position.copy(fallen.localToWorld(new THREE.Vector3(left, 0, ahead)));
helper.rotation.y = fallen.rotation.y + (yaw * Math.PI) / 180;
give.play('HelpUpGive'); take.play('HelpUpTakeFront');                 // in the same frame; take: from FallenFront
```

One who fell to the side the other way round is helped the other way round: both play with `mirror`, and `left` and `yaw` change their sign. `HelpUpTakeFront` ends standing 0.55 m ahead of where the clip has its spot (`ends`), where the chest was: move the character there as it finishes.

Help that takes as long as the game says goes round in its middle: `loops` says from when to when a clip can (1 to 2.2 s, on the knees, before the hands meet), and both do it together, as often as it takes:

```ts
const [from, to] = CLIP_INFO.HelpUpGive.loops;
if (stillHelping && give.clipTime >= to) for (const f of [give, take]) f.play(f.playing, { at: from, fade: 0 });
```

Broken off, the one who lies goes back to their loop with a fade, and the friend to `Idle`.

### Giving up, and running away

Somebody who is losing a fight lets go of what they hold and goes down on both knees with the hands up. How they wait there says who they are:

| | |
| --- | --- |
| `Yield` | from `Guard` or any stance of a fight, 1.6 s: both hands open at 0.22 (`release`: let what was in them fall there), the knees are down at 0.72 and 1.02 (`land`), the hands up. It holds its last pose, where the next begins |
| `YieldHold` | waiting, 10 s round: up at whoever stands there, down before them, aside; the arms tire and are put up again |
| `YieldHard` | the same from somebody unbowed: upright, the hands no higher than they must be, the eyes on you |
| `YieldAfraid` | and from somebody frightened: sunk down, the head between the arms, a glance up that is taken back at once |
| `YieldBound` | the hands let down and taken round behind the back, 4.4 s, with `BindHands` for the one who binds |
| `YieldKept` | waiting on the knees with the hands bound (`Captive` is the same on the feet) |
| `YieldRise` | told that they may go: up again, 1.7 s, the hands low and open |

`BindHands` is done from behind, astride the calves of the one who kneels, both facing the same way: `CLIP_INFO.BindHands.with[0]` says where the other is, `CLIP_INFO.YieldBound.with[0]` where the binder. Start both in the same frame. The cord goes round from 1.6 to 2.8 s, and both can go round that stretch again (`loops`) for as long as it takes. The hands are at the wrists for two people of any size. There is no cord in the clip: a game that shows one puts it on the wrists. (`Cuff` and `Cuffed` are for somebody who stands and holds the hands out in front.)

`FleeRun` is a run for one's life at 4.6 m/s: bent forward, the arms wide, a look back over the left shoulder once in six strides. `FleeCaught` is the hand or the snare that ends it, 1.6 s: the shoulders are stopped (`struck` at 0.1), the legs run on, and the figure comes round to face whoever has it with its hands coming up. Turn the character by 180 degrees evenly over the clip (`turn`), as for `TurnLeft`, and `Yield` follows from there.

### Out of their mind with hunger, and back

Somebody starved until nobody is at home in them. The body is whole and quick: bent, the head leading, the hands never still.

| | |
| --- | --- |
| `StarvedIdle` | restless, 9 s round: the head goes from one thing to the next, the back of a hand over the mouth, a fist into the belly |
| `StarvedWalk`, `StarvedRun` | 1.4 and 5.6 m/s; the run is thrown ahead of its own feet with the hands out, and one step in four comes down badly |
| `StarvedGrab` | the quick one, 1.1 s: both hands out and shut at 0.27 (`strike`), and what they have is dragged in. In three parts: `StarvedGrabReady`, `StarvedGrabHold`, `StarvedGrabStrike` |
| `StarvedBite` | the heavy one, 2.1 s: down and back with the hands wide, in with both (`reach` at 0.8), the teeth at 0.9 (`strike`, of the head), let go at 1.5. In three parts as other big blows: `StarvedBiteReady`, `StarvedBiteHold`, `StarvedBiteStrike` |
| `StarvedEatDown`, `StarvedEat`, `StarvedEatUp` | onto the knees over what lies before them, eating off the ground with both hands, 5.2 s round, and up again at once when disturbed |
| `StarvedReturn` | fed, and themselves again, 6 s, from `StarvedEat`: the hands slow and stop, one is held off and seen, the weight goes back onto the heels, the head comes up, and at 5 s the eyes find whoever is there. It holds its last pose, where the next begins |
| `StarvedDazed` | how they sit there after, 10 s round: at that face, at a place they do not know, at their own hands |
| `KneesUp` | up from there alone, slowly, 3.4 s: over the knees, a foot set, both hands on that knee; they stand 0.16 m ahead (`ends`) |
| `HandUpGive`, `HandUpTake` | up from there by the hand of another, 3.4 s, begun in the same frame: hand in hand from 0.95 to 2.8 (`reach`, `release`). `with` says where the two are |

Whoever feeds them should be a metre or two before them, on their feet: that is where the eyes go. A body to go with it is made with the sliders alone: `build: 'slight'`, `features: 'lean'`, and `body: { chest: 0.8, waist: 0.75, hips: 0.8, arms: 0.7, legs: 0.7, forearms: 0.8, shoulders: 0.86, seat: 0.5, cheeks: 0.6 }`; with `caricature` it goes further.

### Two together

What one flexoid does at another has its answers written down. `RESPONSES[name]` lists what a second one can do when the first plays `name`, and `LEADS` are the clips that have any:

```ts
import { RESPONSES } from 'flexoid';

RESPONSES.Punch; // [{ clip: 'Hit', as: 'struck', at: 'Chest', apart: 0.8, after: 0.24 }, { clip: 'HitHead', … at: 'Head' }, … { clip: 'Block', as: 'guard', … }, { clip: 'Dodge', as: 'evade', … }]
RESPONSES.Give;  // [{ clip: 'Take', as: 'join', apart: 0.95, after: 0.6 }, { clip: 'ShakeHead', as: 'answer', … }]
```

`as` is what the response is: `struck` (the blow lands, on `at`), `guard` (kept off), `evade` (it meets nothing), `join` (the other half: hands meet) or `answer` (a reply, nothing touching). `touch` says that the hand goes onto the other one and where (a `shoulder`, round onto the `back`), `comes` that the one who responds walks up and how near. `apart` is the distance between the two, facing each other, in metres for figures of 1.75 m (scale it by their heights); `after` is how many seconds after the clip the response starts, worked out from the marks of both, and under 0 where the response has to start first. Put the two there, start them so, and use `reachTo` for the last centimetres.

Hands on each other are a `Toucher`'s. In the clips for two where one has hold of the other (`HelpUpGive`, `ReviveGive`, `Drag`, `BindHands`, `Cuff`: `CLIP_INFO[name].with` says whom with and where the other one is) it puts the hands of the first on the body of the second as that one really is, tall or short, broad or thin, and bends the back where an arm is too short:

```ts
import { spotOf, Toucher } from 'flexoid';

const hands = new Toucher(helper, fallen);
// each frame, both where they stand; whoever is touched first
fallen.update(dt); helper.update(dt); hands.update();

// and any hand anywhere, whatever the two are doing: hand in hand on a walk, a hand on a shoulder
hands.hold('R', spotOf('hand', 'L', other.rig));                      // a hand forearm upperArm shoulder chest belly back head cheek thigh shin
hands.hold('L', spotOf('shoulder', 'R', other.rig), weight);          // weight 0 to 1: eased in and out
hands.letGo('R');
```

A hand that is held comes to meet the one that does not reach it, as a child holds up its own (up to 0.35 m, the last argument of `hold`; 0 for somebody who lies asleep). `hands.short` says how far each still was from its spot. Two grown-ups of 1.6 and 1.9 m are within 5 cm all through those clips; a child of 1.2 m is too small to be dragged or cuffed by somebody of 1.8 m as they are drawn, and the hands stay 15 to 20 cm off.

`Drag` pulls along whoever plays `Dragged`: limp, by the collar, on their back with the heels trailing. `DownDrag` is something else: somebody hurt who drags themselves, with a pistol.

Two of these are one pose for two. `Waltz` and `WaltzFollow` are started in the same frame, 0.46 m apart and face to face, and both go round their own spot, so the pair is moved and turned as one. (Where one is a good deal taller, `reachTo` the joined hands to the point half way between them, above.) `CarryBody` has somebody over the right shoulder and is a gesture as well, so a walk can go on under it; `CarriedBody` is whoever hangs there:

```ts
carrier.gesture('CarryBody'); carrier.play('Walk');
slung.play('CarriedBody');
carrier.object.add(slung.object);              // or carrier.bones.Chest.attach(slung.object) once it is in place, and it goes with every step
slung.object.position.set(0, 0, 0.42);         // RESPONSES.CarryBody[0].apart
slung.object.rotation.y = Math.PI;             // facing the carrier
// for a taller or a shorter carrier: up by as much as their shoulder is higher than a 1.75 m figure's
```

That is for two of one size. `Borne` puts whoever is carried where the other's body has room for them, whatever the size of either, and lays the hands of both on each other: on a `'lap'`, on an `'arm'`, in both `'arms'`, over the `'shoulder'`, by `'two'`, or going `'beside'` with an arm over their shoulders. `BORNE_WAYS` names the clips of each way. `Load` is a thing between several: a stretcher or a bier by two or four, a pail by two (`docs/INTERACTION.md`, "Somebody carried, and a thing between several").

```ts
const mother = new Flexoid(grown), child = new Flexoid(small), borne = new Borne(child);
mother.play('Walk'), mother.gesture('HoldChild'), child.play('OnArm');
borne.on(mother, 'arm');
// each frame: whoever carries first
mother.update(dt), child.update(dt), borne.update();
```

### A body with weight

Every clip is held to what a body can do on a floor: its weight falls no faster than a dropped stone and flies in an arc while no foot is down, it is pushed up and sideways only as hard as legs and friction allow, it is over the feet wherever the figure stands still, and no joint turns faster than a joint can. The poses and the timing are a comic's; the physics is not. The same tools are there for a game that wants to know:

```ts
import { clipMotion, massCentre, weightFaults, GRAVITY } from 'flexoid';

massCentre((bone) => f.bones[bone].getWorldPosition(new Vector3()));   // where the weight is, now
const m = clipMotion(f, 'Jump');   // frame by frame: the weight's place, speed and acceleration, which foot is down
m.worst.air;                       // seconds with both feet off the ground: the leap a level has to leave room for
weightFaults(f, 'Jump');           // [] for a clip that moves as a body can
```

`docs/ANIMATION.md` ("A body with weight") is the list a clip is written to, and `npx tsx scripts/dev/body.ts` prints it for every clip.

### Getting about

`Locomotion` is the way to have a flexoid walk: one movement with the speed as its dial, from a creep at 0.2 m/s through a walk, a run and, past a fast run, longer and longer leaps (four metres a step at 8.6 m/s). Give it the speed you want each frame and move the character at the speed it gives back.

```ts
import { Locomotion } from 'flexoid';

const go = new Locomotion(f);                 // { top: 'sprint' }: the fastest is a sprint (6.8 m/s and a little over) and no leaps
// each frame, before f.update(dt)
const speed = go.update(dt, wanted);
character.position.addScaledVector(forward, speed * dt);
character.position.y = ground + go.rise;      // in a jump, how far over its clips the body is; 0 otherwise

go.jump(0.6);      // a jump that throws the body 0.6 m up, at any speed or standing; go.jump(): as high as its gait leaps by itself
go.leap(3);        // one that flies 3 m: no faster than it runs, so longer in the air, and higher for it
go.roll();         // over the shoulders and up into the gait again
go.top = 'sprint'; // or 'leaps', at any time
go.airborne;       // both feet off the ground in a jump, and `go.flight`: the seconds of it still to come
go.leapIn();       // asked now: metres to the push-off (`to`), between one chance and the next (`step`), flown (`air`), and flown at the most (`most`)
```

- **One way, facing another**: `go.heading = 90` has it go to its left with its chest and its head on what is before it, 180 straight back, -45 ahead and to the right; any angle, at any time. Move the character along `go.way`, which follows as fast as a body gets round: `forward` turned to the left by `go.way` degrees. The fastest is then a run of about 6.5 m/s (`go.most`), and jumps belong to going ahead.

```ts
go.heading = 90;                              // circling to its left round whoever it faces
const speed = go.update(dt, 3), way = f.object.rotation.y + go.way * Math.PI / 180;
f.object.position.x += Math.sin(way) * speed * dt;
f.object.position.z += Math.cos(way) * speed * dt;
```

- The steps grow and quicken with the speed, and the feet stay where they come down. It walks up to about 2.2 m/s, runs from there, and does not dither between the two (5 % either way).
- It picks up speed and loses it as a body does (`accel` 9 and `brake` 16 m/s², `Infinity` for at once) and leans into that and into a turn (`lean`, 0 for none). `go.update(dt, v, true)` takes the speed as it is, for a body that something else moves. Setting off, it goes from its stance into the first step.
- A jump leaves the ground off the next foot that can push: 0.2 s after the call at a run, 0.3 to 0.4 s at a walk, 0.4 s standing. How long it is up follows from the height, and it comes down into its gait in step. Low, it is a longer stride; from about half a metre the knees are drawn up and the arms thrown high.
- `fit: true` reckons a stride by how long this body's legs make it and not by its height: with no `Planter` under it a foot then stands to the centimetre. With a `heading` it is always so.
- `go.stride = arms.stride` shortens the step under a load or on stairs. `go.blend = false` plays only the nearest gait, for a figure far off. A `Performer` walks on all this by itself: `ann.goTo(x, z, { pace: 4.5 })`, `ann.jump(0.8)`.

The gaits follow the body. A bent back (`stoop`), a wide waist and a belly, a child's proportions change the stride, the roll of the hips, how high the feet come up and what the arms do: an old body steps short and keeps its arms in, a heavy one sets its feet wide and rolls from one to the other. The old and the heavy also cover less ground and top out earlier (`go.speedOf('Run')`, `go.most`); the speed a body makes of a gait is in its baked clip too (`f.getClip('Run').userData.speed`). `mannerOf(f.rig.params)` gives the three numbers; `going(goingAt('run', 4.4))` is the pose function of any speed between, and `leapFrom({...})` a leap out of any gait.

**In a player of your own** (an exported file, another engine) the same movement is ten ordinary clips, each with its `speed` and `duration` in its extras: walks `Amble` 0.4, `Saunter` 0.8, `Walk` 1.3 and `Stride` 1.95 m/s; runs `Jog` 2.4, `Run` 3.7, `Dash` 5.1, and from there `Sprint` 6.8 or `Bounding` 6.6 and `Soaring` 8.6. A blend space with one axis does it:

1. Take the two clips of one kind on either side of the speed (never a walk with a run) and weigh them by where the speed lies between theirs.
2. Keep one phase from 0 to 1 for all of them, 0 being the left foot landing, and set each clip's time to `phase × duration`.
3. Move the phase by `speed × dt / stride`, the stride being `speed × duration` of the two clips, mixed by the same weights. Played so, the feet do not slide.
4. Go from walk to run at about 2.2 m/s in a fifth of a second at the same phase, and back a little lower.

**Facing one way and going another**, a blend space has three speeds of seven ways more: `Pace…` 1.3, `Jog…` 3 and `Run…` 6 m/s, with `AheadLeft`, `Left`, `BackLeft` (45°, 90° and 135°), the same to the right, and `Back`. Mix neighbours alone, and never `Left` with `BackLeft`: from ahead to backwards the hips turn right round. That change is made at once, for a run with both feet off the ground.

`f.mix([{ name, weight, time }, …])` is that for a live flexoid whose weights you want to set yourself. (`f.play(name, { at })` starts any one clip part-way in.)

### In a world

The clips are drawn on the spot, on level ground. What takes them the rest of the way to a real place is laid over them each frame, after `f.update(dt)`: feet held where they come down, hands and feet on a ladder's rungs, a ledge climbed by its height, a thing picked up and carried. The game says what is there (`Terrain`: the ground's height, what can be used nearby) and owns where the character is; the pieces say where it should be.

```ts
import { Planter, Carrier, LadderClimb, LedgeClimb, ledgeWay, carryWay } from 'flexoid';

const feet = new Planter(f, { ground: (x, z) => heightAt(x, z) });
const arms = new Carrier(f);

// each frame
const speed = go.update(dt, wanted);     // Locomotion, as above; go.stride = arms.stride shortens the step under a load
character.position.addScaledVector(forward, speed * dt);
f.update(dt);
feet.update(dt);                         // a foot that is down stays where it came down, on the heel, then on the ball
arms.pose();                             // the hands on the thing, the trunk leant back by its weight

arms.take(crate, { kind: 'carry', size: new Vector3(0.5, 0.4, 0.4), mass: 25, at: crate.position, yaw: 0 });   // one hand, both arms or hugged, by size and weight
arms.put();
```

On a slope each sole is laid to the ground and on steps each foot finds its tread by itself, from what `ground` says; move the character evenly over them (`stairsSlope` for a flight). Ground lower under a foot than a step goes down (`feet.drop`, 0.45 m) is a drop and no foot is put down it: over a gap the feet stay where the clip has them. `new LadderClimb(f, ladder)` and `new LedgeClimb(f)` give the place and the turn of the character while they run (`at`, `yaw`, `done`) and put hands and feet on the thing in `pose()`. A ledge under a fifth of the body's height is stepped onto, to about 0.6 hopped onto off the hands, to about 1.5 pulled up onto, the highest of them after a jump (`ledgeWay`). `docs/INTERACTION.md` has the order of calls and what each piece owns; the preview's World view has a ladder, five ledges and six things to carry.

What the world does back goes through two more pieces. A `Balancer` says what a blow, a wind or a drop does to a body, and a `Ragdoll` is the body when it has lost its feet:

```ts
import { Balancer, Ragdoll } from 'flexoid';

const balance = new Balancer({ height: f.rig.params.height });
const doll = new Ragdoll(f, terrain);

const upset = balance.hit({ bone: 'Chest', at, blow: { dir, speed, mass } });   // what struck it: which way, how fast, how heavy
if (upset?.kind === 'step') f.play(upset.clip);                                 // a flinch, or steps the way it is thrown (pass the facing to hit); balance.update(dt).carry moves it meanwhile
if (upset?.kind === 'fall') doll.start({ velocity: upset.velocity, blow: { bone: 'Chest', dir, speed } });
// each frame, after f.update(dt): doll.update(dt). When doll.atRest: balance.down(), and once balance.canRise
// put the character where doll.lies() says, play its clip (GetUp from the back, GetUpFront from the front) and doll.release()
```

A light blow is taken standing (`balance.tilt(yaw)` is how far the trunk gives), a harder one in steps, and one that is too much, or takes the legs, or lands hard on the head, puts it down. `balance.land(drop, speed)` says the same of a fall: nothing, taken in the knees, rolled out of, or down. `new Cloth(f, terrain)` and `cloth.update(dt)` last in the frame hang a cape, a long hem and whatever dangles (a pendant, a pouch, a ponytail) by the scene: they trail by how the character really moves, take `cloth.wind`, and lie down with a body that lies. `Rooms` keeps several flexoids out of each other and tells who brushed, slid past or ran into whom. [A flexoid and the world](docs/INTERACTION.md) has all of it.

### Acting in a scene

For flexoids that play a scene (walk to a mark, turn to someone, look at them, lay a hand on a thing, say a line) there is a `Cast`: everyone in one place, and what stands in that place. Each flexoid in it is a `Performer` that is told what to do and does it with its own legs, neck and eyes.

```ts
import { Cast, handled, hanging, solidWorld } from 'flexoid';
import { Vector3 } from 'three';

const table = { at: new Vector3(0, 0, 1), size: new Vector3(1.3, 0.74, 0.8) };   // a box: nobody walks through it
// a chair says where it is sat on (and draws in 20 cm under the table once it is), and its box goes where it goes
handled(chairMesh, { seats: [{ at: [0, 0.45, 0], tuck: 0.2 }] });
const cast = new Cast({ terrain: solidWorld([table, { on: chairMesh, at: [0, 0, 0], size: [0.46, 0.45, 0.46] }]) });
const ann = cast.add(annFlexoid), ben = cast.add(benFlexoid);
ben.sit(couch, { now: true });                 // found seated, on the nearest of its seats that is nobody else's; nothing pushes one who sits
ann.place(-2, -3, 0);

ann.goTo(0.9, 0.3, { face: ben, then: () => ann.take('R', cup) });   // round the table, slowing into the last steps, then turned to Ben
ann.goTo(0.9, -0.6, { face: ben, facing: true });                    // backing off him, her eyes on him: steps back or aside as the way lies, and no turn round to set off
ann.watch(ben);                                // eyes first, then the head, then the chest, each as far as it goes
ben.watch(ann, { firm: true });                // the eyes stay on her whatever his clip does with them
ben.watch(ann, { trunk: 1 });                  // seated, he turns to her: the upper body from the waist, a good half of the way, the head the rest
ann.take('R', cup, { then: () => ann.gesture('Drink') });   // the hand goes to it, has it, and then it is drunk from: by the hand that has it, the straw to the lips
ann.give('R', ben, { fail: () => annFlexoid.expression.say('Here.') });   // both reach, and it changes hands where they meet, the right way up; `fail` if the hands cannot meet
ben.put('L', new Vector3(0.6, 0.8, 1));        // put down there on its base; it never left the scene, the cast only moved it
ann.take('R', briefcase, { keep: hanging, way: new Vector3(0, 0, 1) });   // out of the cupboard first, then carried hanging from its handle
ann.put('R', counterTop, { lie: 'flat', face: ann });   // laid on its back, its handle to her
ann.reach('L', handle);                        // a hand on a thing for as long as it is told: it goes along if the thing moves, and closes on one that says where it is held
ann.reach('R', buckle, { by: 'tongue' });      // a point of what the hand holds goes there, not the hand: one of the thing's `spots`, or a point in its own space
ann.reach('R', jaw, { turn: () => handTurn('R', up, out) });   // how the hand lies there, asked each frame: the fingers up along the cheek and the back of the hand out, as her head has them now
ann.point('L', exitSign);                      // the arm out towards it, however far off, the forefinger along the way, until `point('L', null)`
ann.point('R', door, { hand: 'open', palm: 'in' });   // the flat hand, thumb up, as one shows a way
ann.gesture('Salute', { hold: 0.8 });          // a gesture that stays as it is 0.8 s into the clip until `gesture(null)`, and plays out from there
annFlexoid.expression.say('Good morning.');    // the mouth makes the words; returns the seconds they take
annFlexoid.expression.face = 'smug';           // a face of its own in place of the clip's
ann.sit(chairMesh, { then: () => ann.rise() });   // walks to it, sits down and draws it in; pushes it back and gets up again
ann.play('Bow');                               // a clip played out with the whole body, then back to how it stands
ann.turnTo(door);                              // on the spot, with the feet

// each frame, in place of every flexoid's own update
cast.update(dt);
cast.on((e) => e.kind === 'let' && e.why === 'taken' && log(`${e.thing.name} was taken out of a hand`));
cast.reset();                                  // from the top: nothing in hand, nothing to do; the set is put back by the game
```

Whatever takes time says when it is done: `then` on `goTo`, `turnTo`, `play`, `sit`, `rise`, `reach`, `point`, `take`, `put`, `give` and `gesture`. A scene chains what follows from what (he turns to the counter, and when he has turned takes the case, and when he has it goes) and does not guess at seconds. A command that is overtaken by another says nothing. A hand that cannot get where it was sent says so with `fail` (of `take`, `put` and `give` it comes back empty; a plain `reach` stays out for the caller to call back), and a seat that is somebody else's makes `sit` fail. One who sits and is sent somewhere gets up first. A `give` is over once either hand goes on to something else: of the giver's nothing is said, of the other's `fail`, or `then` once it has the thing. `cast.remove(p)` gives the flexoid back to the game, its eyes and hands its own; it does not reset it (it stays where it was, in the clip it played), and what it had in a hand is let go of there. `play` of a clip that loops (`Wave`, `Talk`) does not play it out: it becomes the stance, as by `stand`, and no `then` comes; `{ loop: false }` plays it once round.

The game owns its things. A cup on a table stays in the table's group while a hand has it: the cast puts it where the hand has it each frame through `cast.write` (give your own to move a physics body or a networked object as well; the object itself is to be there when it returns), and anything that moves it meanwhile, or takes it out of the scene, takes it out of the hand. Every hold that is told of ends in one `let`, whatever cuts it short. `cast.on` tells of every thing taken, let go of, out of reach or caught on something, at the end of each frame. A thing says what a hand needs to know of it with `handled`: where it is taken hold of, where its weight is, the box it takes up (it is drawn out of a cupboard and kept out of walls by that, where the terrain can say), the ways it lies, named spots, and where it is sat on.

A camera that films them stands where their heads are, not at numbers written for one height:

```ts
import { clearView, closeUp, overShoulder, twoShot } from 'flexoid';

let shot = closeUp(ann, { size: 'bust' });     // a new shot: 'face' | 'bust' | 'waist' | 'full', from a little to one side of the face
closeUp(ann, { size: 'bust' }, shot);          // every frame after it: the same shot, filled again
shot = overShoulder(ben, ann);                 // a cut: past Ben's shoulder at her, seated or standing
shot = twoShot(ann, ben);                      // both, from the side of the line between them
clearView(cast, shot);                         // and out of anybody's body and anything solid
camera.position.copy(shot.from); camera.lookAt(shot.at); camera.fov = shot.fov; camera.updateProjectionMatrix();
```

A shot that is filled again stays the shot it was. It is aimed at `ann.head()`, which is her eyes without what her head does on its neck, and stands by `ann.facing`, the way her look has turned her face: a nod or a shake of the head moves her inside the picture and not the picture. It leaves her the room a body sways in where it stands before it follows, keeps the shoulder it is over, and comes round after a face that has turned away for good no further than it must. One who walks off, sits down or gets up it goes with.

A `Sight` (what is watched, reached for or faced) is a point, an `Object3D`, another performer (its eyes) or a function that gives a point each frame. `performer.busy` says whether it is still on its way, turning or playing a clip out, and `performer.state` which; `flexoid.playing` is the clip the body plays. `stand(name)` changes how it stands, sits or lies when it has nothing else to do (`stand('Listen', { mirror: true })` the other way round, the weight on the other leg, so that two who listen are not one figure twice), and a clip that ends in another (`DrawPistol` into `AimPistol`) stays in that until told otherwise. `cast.solids` is what the terrain says is solid as it stands now (`solidWorld` takes boxes and posts where they are, and boxes on things that move): the way to a place goes round their corners (`wayRound`), a place right up against one is still gone to, one who starts right up against one goes no further into it, and nobody is ever left standing in one (`keepOut`). The performers keep out of each other through `Rooms`, as above.

The ground may have heights (`solidWorld(solids, ground)`, or a terrain of your own whose `ground(x, z, from)` gives the floor under a body that stands at `from`). A step down is walked down. One with nothing under it **falls**, at 1 g, with `Fall` and `Land`, and the cast tells `fell` and `landed` with the metres it dropped; one that was on its way lands and goes on to where it was sent, so a way down three roofs is one `goTo`. On its way it **leaps** the gaps its gait gets over, in stride: it sees the edge three strides off, shortens them so that the last foot comes down just short of it, and goes over (`leapt`): about 0.3 m at a walk, 1.9 m at a run, 3.2 m at a sprint. A wider gap is not leapt, and it falls into it: a scene that wants the leap gives it the run-up and the pace.

```ts
ann.goTo(6, 0, { pace: 'Sprint', then: () => ann.take('R', handset) });   // across a 2.4 m gap between two roofs on the way, and on
cast.on((e) => e.kind === 'landed' && e.drop > 3 && hurt(e.who));        // what a long fall does is the game's
ann.leaps = false;                                                        // looks for no gaps (flat ground: a dozen lookups a frame less)
```

Where something else decides where everybody is (a server that sends each one's place several times a second), a performer is **led**:

```ts
ann.lead(x, z);            // each time a place comes in: she walks, jogs or runs to keep up with it, feet planted, and stands when it does
ann.lead(x, z, yaw);       // with the way she faces: she steps backwards and sideways as well, and turns on the spot with her feet
ann.lead(null);            // her own again (`goTo` and `turnTo` say the same)
```

`cast.update(dt)` each frame as before. Between two places she moves evenly at the pace they come in, one place behind what was sent (9 cm at ten places a second at a walk, nothing when one comes every frame); the legs take their gait and its rate from the speed she really goes at; a place more than three metres off is taken at a stroke. `watch`, `reach`, `take`, `give`, `put`, `play` and gestures go on as they do for one who walks herself. She is not pushed aside by the others and not kept out of what is solid, since who leads her knows better. `sit(seat)` sits her down from where she stands, so lead her to `seatFront(seat)` first; seated she stays, whatever she is led to, until `rise()`. Calling `place()` every frame is not the way: it stops whatever plays and lets go of the feet each time, so no gait ever starts and no foot is ever planted.

One too far off for it to show can cost a fifth of that, a switch at a time: `ann.planting = false` leaves her feet to the clip, `ann.flexoid.expression.on = false` leaves her face as it is, and `ann.every = 3` poses her every third frame only, while her place still moves every frame; the clip makes up the time when her turn comes, so the gait keeps its step and no mark or `then` is lost (each comes up to three frames late), and those of a cast take turns. `cast.update(dt)` stays the one call a frame.

What happens when is the game's own: a cue sheet, a state machine, a dialogue system. The library has no timeline. `demo/preview/cues.ts` is an example of one in 200 lines (a clock, cues at times or each started by what came before it, lines said, camera shots that cut, move, follow and frame whoever is in them, and a `seek` that plays the scene from the top without drawing it), and `demo/preview/scenes.ts` lists five scenes written for it, each with its own set and cast: two collectors call on three flatmates at breakfast (people who sit down and get up, a cup handed across a table, a case taken out of a cupboard); a sergeant's first morning with four recruits (a rank that comes to attention, salutes held until they are returned, a march off); the safety talk before take-off (two attendants in an aisle with a belt, a mask and a vest, hands that point out the exits, five passengers who mostly do not listen); a keeper who takes the toll at a rope bridge, and the lever for those who will not pay (a coin handed over, a plank that opens, a long fall); and a courier chased over night roofs to a telephone box (a leap in stride, one who balks at it, three drops down to the street, a handset handed over). They are the preview's **Scene** view. [A flexoid and the world](docs/INTERACTION.md#acting-cast-performer-srcworldperformts) says what each call does and what is not there yet.

### A face that moves

The cut of a face is chosen when it is built (`face: { mouth, brows, eyes … }`). On top of that the face moves while the game runs, with nothing rebuilt: it takes on expressions, the eyes look about and blink, the mouth talks.

```ts
const face = f.expression;      // first use lays the shapes over the head and the eyes
// from here on f.update(dt) does it all: the face of whatever clip plays, eyes that wander, blinks

face.mood = 'stern';            // this person's own resting face, under everything else
face.face = 'grin';             // hold one expression whatever plays (face.amount = 0.5 for half of it); null gives the clips theirs back
face.say('We weren’t expecting anybody.');   // the mouth makes these words: open for a vowel, shut on m, b and p, round for o and w; returns the seconds
face.talking = true;            // or, with no words to go by: the mouth works at syllables, with rests, until you set it false
face.mouth = loudness;          // or drive it yourself, 0 to 1: the level of a voice
face.eyes = 1;                  // lids shut, 0 to 1: asleep, or 0.3 for narrowed eyes
face.blink();                   // now; it also blinks by itself every few seconds (face.blinking = false stops that)
face.lookAt(camera.position);   // the eyes keep to a point of the scene, as far as eyes turn; null lets go
face.look.x = 0.6;              // or say where: x to the character's own left, y up, each -1 to 1
face.shapes.browUp = 1;         // any single shape by hand, on top of the rest
face.acting = false;            // leave the clips' faces out; face.wandering = false keeps the eyes still
face.side = 'R';                // which side this face smirks, winks and looks away on (default 'L'): give the people of a scene different ones
face.glancing = false;          // keep the eyes where they are told, whatever the expression would do with them

f.express('evasive', { body: true });   // the face, and the body with it: the same as face.face, plus the bearing that goes with it
```

**Expressions.** `EXPRESSIONS` (and `FACE_NAMES`) has 166, each a mix of the shapes, drawn at full strength as a comic draws them; `amount` tones one down. `EXPRESSION_FAMILIES` has them by kind, for a list to choose from:

| | |
|---|---|
| at ease | `neutral`, `calm`, `content`, `smile`, `warm`, `fond`, `tender`, `kind`, `grateful`, `polite`, `greet`, `grin`, `chuckle`, `laugh`, `cheer`, `delight`, `glee`, `eager`, `relish`, `hopeful`, `relieved`, `flattered`, `dreamy`, `proud`, `triumph`, `smug` |
| with a twist | `smirk`, `amused`, `wry`, `rueful`, `dry`, `deadpan`, `stifle`, `sly`, `tease`, `wink` |
| a mind at work | `listen`, `intent`, `interest`, `curious`, `intrigued`, `thinking`, `ponder`, `consider`, `puzzled`, `confused`, `doubt`, `skeptic`, `recall`, `realise`, `reading`, `peer`, `rote`, `blank` |
| on guard | `wary`, `guarded`, `suspicious`, `evasive`, `uneasy`, `nervous`, `hesitant`, `caught`, `sheepish`, `shy`, `abashed`, `sorry`, `guilty`, `ashamed`, `hush` |
| low | `sad`, `wistful`, `letdown`, `hurt`, `troubled`, `worried`, `concern`, `pity`, `plead`, `lost`, `grief`, `brave`, `tearful`, `cry`, `sob`, `despair`, `dread`, `resigned`, `tired`, `weary`, `numb`, `bored`, `pout`, `sulk` |
| eyes shut | `asleep`, `peace`, `out`, `yawn`, `savour` |
| set and hot | `firm`, `resolve`, `stern`, `focus`, `grim`, `warn`, `reproach`, `blame`, `defiant`, `stubborn`, `miffed`, `indignant`, `impatient`, `fedup`, `annoyed`, `bitter`, `contempt`, `scorn`, `disgust`, `appalled`, `glare`, `menace`, `seethe`, `angry`, `snarl`, `rage`, `command`, `shout`, `ravenous` |
| taken aback | `oh`, `surprise`, `startled`, `amazed`, `wonder`, `awe`, `disbelief`, `stunned`, `shock`, `alarm`, `urgent`, `steady`, `fear`, `panic`, `horror`, `terror` |
| the body | `effort`, `strain`, `grit`, `puff`, `breath`, `sigh`, `cold`, `sleepy`, `dizzy`, `ill`, `sick`, `sour` |
| struck | `wince`, `pain`, `dazed` |
| the mouth | `whistle`, `ooh`, `kiss`, `sip`, `chew`, `bite`, `sing`, `call` |

They are there to be asked for by name by whoever tells the story: a line of dialogue says `wry` or `grief` and the face wears it while the line is said. The clips wear a part of them; the quiet ones (`listen`, `rote`, `deadpan`, `guarded`, `firm`) are for a head on a screen that talks and waits. Three things go with an expression besides its shapes:

- **A side.** A smirk, a cocked brow and a wink are on one side, and so is the way eyes slide off. The table is written for the left; `face.side = 'R'` wears all of it the other way round.
- **A glance** (`GLANCES`). Under some expressions the eyes go somewhere by themselves: up and aside in `thinking`, to the floor in `ashamed`, off to the side in `evasive`, and they come back now and then to whoever is there. `stunned` and `numb` stare and hardly blink, `nervous` darts. A point given to `lookAt`, a clip's own look and `face.glancing = false` each go before it.
- **A bearing** (`BODY_LANGUAGE`), if you ask for the body: see [Body language](#body-language).

`npx tsx scripts/dev/expressions.ts out.json low --preset Knight --yaw 20` writes a contact sheet of a family (or of the names you give) to look at; `--body` shows each with its body language.

#### Body language

The body can say what the face says. A **bearing** is a posture of the trunk, the shoulders and the head laid over whatever clip plays (the legs, the arms and the hands go on as the clip has them), and each expression names the one that goes with it, how much of it, and a small motion where the feeling has one:

```ts
f.express('ashamed', { body: true });   // the head goes down as the face falls; null gives the clip its own face and body back
f.express('startled', { body: 0.6 });   // a number is how much of the body: a quiet person's says less
f.express('wry');                       // the face alone: the body stays as it was told last

f.express('grief', { over: 4 });         // it takes four seconds to come, evenly, and is the same whatever the frame rate
f.expression.wear([{ face: 'grief', amount: 0.7 }, { face: 'angry', amount: 0.3 }], 2);   // two at once, each with its amount

f.bearing.follow = true;                // or once, and every face.face = … from then on takes the body with it
f.bearing.as = 'slump';                 // a bearing of this person's own, held whatever the face does (f.bearing.amount for how much)
f.bearing.moving = false;               // postures without the tremble, the laugh and the sigh
```

It is off until asked for, and a character that never asks is posed exactly as before. It comes on after the face and settles as a weight does; let go, it eases off and the bones are the clip's again. It stays inside what a spine, a neck and a shoulder do, and a head turned to someone by a scene (`turnHead`, a `Performer`) sits on top of it.

| Bearing (`BEARINGS`) | | goes with |
|---|---|---|
| `easy` | as the clip has it | `calm`, `deadpan`, `rote`, `stunned` |
| `open`, `tall`, `lifted` | the chest open; drawn up to full height; the face lifted | `smile`, `grin`; `proud`, `defiant`, `indignant`, `contempt`; `laugh`, `awe`, `cheer` |
| `forward`, `peering` | leaning in to someone; to something small or far | `eager`, `concern`, `plead`, `urgent`; `peer`, `relish` |
| `cocked`, `aside`, `askance` | the head on one side; turned off; turned off with the eyes left behind | `curious`, `puzzled`, `fond`, `wry`; `thinking`, `evasive`, `wistful`; `sly`, `skeptic`, `suspicious` |
| `back`, `recoil` | drawn back, chin in; thrown back and half turned away | `wary`, `doubt`, `disgust`; `fear`, `horror`, `shock` |
| `bowed`, `slump`, `sag` | the head down; all of it let down; what a breath out leaves | `ashamed`, `grief`, `reading`; `sad`, `sob`, `despair`; `tired`, `resigned`, `relieved` |
| `hunched`, `tucked`, `shrugged` | drawn in small; the head ducked into a shoulder; who can say | `cold`, `nervous`, `pain`; `shy`, `sheepish`; `rueful` |
| `squared`, `looming` | set, the chin down; bearing down on someone | `resolve`, `stern`, `firm`; `menace`, `angry`, `glare` |
| `away` | turned from them, shoulder first | `sulk`, `hurt`, `bitter` |

The motions: `tremble` (`fear`, `rage`, `nervous`), `shiver` (`cold`), `chuckle` and `laugh`, `sob`, `pant` (`puff`, `breath`), `reel` (`dizzy`, `dazed`) go on for as long as the expression does; a `sigh` (`relieved`, `resigned`, `weary`), a `start` (`startled`, `shock`, `caught`), a small `nod` (`greet`, `firm`, `grateful`) and a `huff` (`indignant`, `miffed`) are made once as it comes on. `BODY_LANGUAGE[name]` is the row of an expression, plain data like the rest: `{ as: 'bowed', much: 0.8 }`. A posture is eight numbers in degrees (`POSTURE`: `nod`, `turn`, `tilt` of the head, `lean`, `twist`, `sway` of the chest, `shrug`, `hunch` of the shoulders), turned in the body's own frame, the waist and the neck taking a little under half; that is all a game with a skeleton of its own needs to do the same.

A bearing is not a gesture: `f.gesture('Shrug')` or `f.gesture('Nod')` lays a clip's arms and head over what plays, and goes well on top of one.

**The face of a clip.** Each of the 739 clips carries what its face does while it plays: which expression from when, where the eyes go, when the mouth talks (`CLIP_INFO[name].face`, a list of keys in seconds). They hang on the clip's own moments where it has them: `Punch` sets its face, grits its teeth 0.13 s before the `strike` and eases off after; `Jump` winces at the `land`; a hand that goes to a pocket takes the eyes there first; `Read` runs the eyes along the lines. A short loop's face takes several rounds of the clip (`rounds`), so `Walk`, a second long, glances aside every few seconds and not at every other step. `f.update(dt)` wears the face of the clip that plays, or of a gesture laid over it. What you set yourself goes first: `face` over the clip's expression, and `mouth`, `eyes` and `shapes` on top of either. A look the clip gives the eyes (down at the pocket) goes before `lookAt`, unless you say `lookAt(point, true)`.

**Eyes.** Left alone they rest on a point ahead and move in small jumps, as anyone's do, with a blink on a long one. `lookAt` gives them a point in the scene: they follow it as far as they turn (21° to a side, 11° up, 15° down), let it go when it is out of reach and take it up again when it comes back. It moves the eyes only; turning the head is the clip's business or yours. The upper lids go down with a look down and up with a look up.

**The shapes** are morph targets, under the same names in the built character and in a file:

| On `body_head` | |
|---|---|
| `mouthOpen` | the jaw swings: the chin drops 16 mm at 1 (talking goes about half-way), the lips part on the teeth and the tongue, which go with the jaw, the upper teeth staying |
| `blink` | the upper lids come down round the eyeballs to meet the lower |
| `smile`, `frown` | the corners of the mouth out and up, the cheeks balled under the eyes and rosy, the fold beside the mouth; the corners down, the lower lip pushed up |
| `stretch`, `pucker` | the mouth pulled wide and thin (gritted teeth); the lips drawn together and forward |
| `sneer` | the upper lip off the lower, the wings of the nose up |
| `browUp`, `browDown`, `browSad` | the brows up; down and together; their inner ends up |
| `squint`, `wide` | the lower lids up and the cheeks under them; the upper lids drawn back |
| `browLeft`, `browRight` | that brow alone up in an arch, the other a little down: a brow cocked (left is the character's own) |
| `smirkLeft`, `smirkRight` | that corner of the mouth alone up and back, the mouth a little its way |
| `press`, `pout` | the lips pressed together and rolled in thin; the lower lip pushed up and out, the chin bunched |
| `bare`, `puff` | the lips drawn off the teeth, the jaw shut (a grin, a snarl, gritted teeth); the cheeks blown out |
| `winkLeft`, `winkRight` | that eye alone shut, the cheek under it up |

| On `body_eye` | |
|---|---|
| `lookLeft`, `lookRight`, `lookUp`, `lookDown` | the irises turn on their eyeballs (left is the character's own left) |
| `irisSmall` | the irises shrink: a fright |
| `irisSmallLeft`, `…Right`, `…Up`, `…Down` | set a small iris right on a turned eye: each is `irisSmall` × the look it is named for |

What lies on the jaw and the lips goes with them: a beard and a moustache, a chin strap, a cloth mask. A character that never touches `expression` is built without any of this, exactly as before.

A game that plays the exported file asks for the shapes at export, and drives them with the same class, which needs no Flexoid: only the loaded scene.

```ts
const glb = await exportGLB(f, { face: true });          // npm run export -- Knight --face

import { Expression } from 'flexoid';
const face = new Expression(gltf.scene);
// every frame, after the mixer:
face.act(action.getClip(), action.time, action.loop !== THREE.LoopOnce);   // the clip's own face: it is in the animation's extras
face.update(dt);
```

A game build (see [For games](#for-games-one-mesh-one-texture)) has them at every level: ask when it is made (`game: { lod: 1, face: true }`), or use `expression`, which makes the build again with them. The face (head, eyes, beard, what rides the jaw) is then a second mesh, `game_face`, with the same material and texture as `game_opaque`: a shape costs memory for every vertex of the mesh it is on, moved or not, and 21 of them on a whole figure would be 12 MB at level 0 and 2 MB at level 1, where on the face alone they are 3 MB and 0.3 MB. The triangle budget stays the same: the lines that part the lips and edge the lids are the last to be thinned, and the rows they keep are taken somewhere else.

In any other engine they are ordinary blend shapes, and the table above and `EXPRESSIONS` (plain numbers per shape) are all there is to know: set `mouthOpen` from the loudness of the voice, pulse `blink` for a fifth of a second every few seconds, turn the eyes with the four looks. Each animation's extras say what its face does (`face.keys`: `t`, `face`, and where given `amount`, `look`, `dart`, `talk`, `blink`, `ease`; `face.rounds` for a loop's face that takes several rounds). A `.glb` lists only the vertices a shape moves (sparse accessors, which are part of glTF 2.0; three's loader reads them and the Khronos validator passes the files): about 1.7 MB on a full build or level 0, whose heads are finely made, 100 KB at level 1, 35 KB at level 2 and 21 KB at level 3. `exportGLB(f, { face: true, sparse: false })`, or `--no-sparse`, writes every vertex for a loader that cannot read that, at 0.1 MB (level 3) to 9 MB (level 0). Things to know:

- Behind a mask or a helmet's chin bar the mouth only stirs (40% of the way), enough to tell who is speaking; glass and a microphone hide nothing.
- Whatever a hat or a mask puts within a finger's breadth of the jaw rides on it, so the chin never comes through a strap, and cloth and leather there go with the lips as well; steel and plastic take the jaw alone. Make your own straps close to the skin and your own shells well clear of it.
- Only a brow, a corner of the mouth and an eye have shapes of their own for each side (`browLeft`, `smirkRight`, `winkLeft` …). Talking is the jaw and the lips at work over the expression's mouth, not a set of visemes: open, round, wide or shut. An open mouth shows two rows of teeth and a tongue that lies still in the lower jaw.
- A shape also carries which way the skin faces when it is on, and what it does to its colour (the flush and the shade of a cheek in a smile). A file has the first and not the second, which glTF has no common way to say; game builds have both at levels 0 and 1.
- The eyes turn by shapes, which is exact at a full look and at none and within half a millimetre between; they do not turn the head.
- At levels 2 and 3 of the game build a face is a few hundred vertices: an expression reads at the distance those levels are made for, and from close up a shut eye shows the eyeball at its corners.


### Ink outlines

The outlines are a screen-space effect, so they work on any mesh in the scene and need no extra geometry. Use `InkRenderer` in place of `renderer.render`:

```ts
import { InkRenderer } from 'flexoid';

const ink = new InkRenderer(renderer, { thickness: 1.1, silhouette: 2, creases: 0.6, valleys: 0.85, samples: 4 });
ink.setSize(width, height);          // again on resize
// every frame:
ink.render(scene, camera);
```

It draws a heavy line round every figure, finer lines where two materials meet or one surface passes in front of another, and lines into hollows (between muscles, in folds). A mesh that holds several surfaces (a game build, a merged export) says which is which with a number per vertex, the attribute `inkId`, and gets the same lines between them; `InkRenderer` reads it from a loaded file too.

In a game it draws the whole scene, not one figure on a floor, so it tells people and things from effects by itself:

| In the scene | Lines |
| --- | --- |
| a solid mesh: a figure, a crate, a wall | yes |
| a mesh drawn see-through, which is one whose material is `transparent` or has `depthWrite` off: a blob shadow, a decal on the ground, a beam, a glow, a pane of glass | none, and it hides none: the lines of what is behind show through it |
| a sprite, points, a line: labels, particles, wires | none |
| a skinned mesh, see-through or not: the lens of a figure's goggles, a visor | yes |
| a mesh cut out by its texture (`alphaTest` and a `map`): leaves, a fence | along the cut, not round the card |

Shadows that lights cast are never outlined: the lines come from shapes, not from the picture. The rest is said in `userData`:

| `userData` | Does |
| --- | --- |
| `noInk = true` | No lines on this object or on anything under it. A solid mesh still hides the lines of what is behind it. For the floor, the terrain, the sky and the buildings, if only the people are to be inked: set it once on the level's root. |
| `noInk = 'clear'` | No lines on it, and none round it where it stands before something: what is inked has a line along the edge of whatever covers it, and round something small (sparks, confetti, a shell) that line is bigger than the thing. |
| `noInk = false` | Lines after all: on a see-through mesh that should have them (a glass bottle), or on one thing inside a `noInk` level. |
| `ink = 'name'` | Meshes with the same name are one surface, with no line where they meet (a Flexoid's skin and head). On a see-through mesh it also asks for lines. |
| `inkValleys = false` | No lines in the hollows of this mesh: a Flexoid's face has them painted on. |
| `inkQuiet = index` | The same for the part of a skinned mesh that hangs on that bone of its skeleton or the next: a Flexoid's neck, whose bends are no creases. |

`inkRoles(scene)` gives what the pass will make of every object without drawing anything, `'ink'`, `'mask'` (no lines, but hides them), `'clear'` (the same, without a line round it) or `'skip'`, for the day a line turns up where none was wanted.

- The heavy outline goes where something inked meets something that is not: a `noInk` floor, the empty background. In a world that is inked all over, sky and ground included, figures get the fine line only; mark the scenery `noInk` to set the people off.
- The scene is drawn twice, once for the picture and once for the lines, and the result goes to the canvas with the renderer's tone mapping applied: `InkRenderer` takes the place of `renderer.render`, and is not a pass in a post-processing chain.
- Lines keep their width in pixels however far away a figure is. `fade: { from: 12, to: 38, least: 0.45 }` makes them lighter with distance: as drawn up to 12 m, 45% as strong from 38 m on.
- Every option can be changed while it runs: `ink.set({ samples: 0, thickness: 0.8 })`, for a setting for quality say. `samples` (4) is the smoothing of the picture; the lines have their own.
- The pen looks for lines only in the part of the picture that inked things are in. A level marked `noInk` with a few people in it is therefore cheaper than one inked all over.

**A finish of your own.** A glow, a grade, darker corners go into the same last pass, with no pass more:

```ts
ink.set({
  // every frame, when the picture is drawn and the lines are not on it yet: linear, half floats
  onPicture: (picture, renderer) => { bloom.render(renderer, picture.texture); },   // return a texture to have it under the lines instead
  // GLSL on `vec3 rgb` (linear) between the ink and the tone mapping; `vUv`, `edge` (how much line is here), `col` and the depth are there to read
  finish: {
    pars: 'uniform sampler2D myGlow; uniform float myDark;',
    uniforms: { myGlow: { value: bloom.texture }, myDark: { value: 0.5 } },
    code: 'rgb += texture2D(myGlow, vUv).rgb; rgb *= 1.0 - myDark * dot(vUv - 0.5, vUv - 0.5);',
  },
});
```

The uniforms are your own objects: change their `value` as you like. `finish: null` takes it out again.

How far off a place is, for a haze or a line that fades: `lin(texture2D(tDepth, uv).x)` is metres ahead of a perspective camera, of what is solid there (nothing see-through is in `tDepth`), and the camera's `far` where nothing is. A line lies half on what is behind it, so for the distance of a line take the nearest of the places round it.

**Meshes that a shader bends** (grass, a flag) are drawn by the pass for lines in a material of its own, so it has to be told how: `ink.bend(material, { pars: 'uniform float uTime;', code: 'transformed.x += sin(uTime + position.y) * uv.y;', uniforms })`, with the GLSL and the uniforms of the material's own `onBeforeCompile`. It is run after the shapes and before the bones.

**Meshes that a shader cuts** (a wall that melts away before the camera, by a `discard` in its material) are told the same way, or their lines stay behind and hide those of what is behind them. `cut` is GLSL that may `discard`; `inkWorld` is where the pixel is in the world, and `gl_FragCoord` is the same pixel as in the picture:

```ts
ink.bend(wall.material, {
  pars: 'uniform vec3 uHero; uniform float uHole;',      // before `main`, in both stages; `cutPars` is for the stage of the `cut` alone
  cut: 'if (distance(inkWorld, uHero) < uHole * 0.85) discard;',
  uniforms,                                              // the material's own
});
```

Where the material goes away in a pattern of dots, do not repeat the dots here: each would have its line, and together they are a black ring. Cut where the pattern is half, as above, and the hole has one clean edge.

### What it costs to draw

A figure that the camera does not see is not drawn, and one outside a light's view casts no shadow, whatever clip it plays and wherever the clip takes it: each mesh carries a sphere round its hips as wide as the mesh can reach in any pose. A `Flexoid` has this by itself. A copy or a figure from a file does not know its hips; tell it once:

```ts
import { cullFigure } from 'flexoid';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';

const twin = cullFigure(clone(hero.object));   // or cullFigure(gltf.scene)
```

Until then a copy is always drawn, seen or not. The full build is for a few people close by: thirty to fifty-five meshes and about 100,000 triangles each, drawn once for the picture, once for the lines and once for each light with shadows. For a crowd, or a phone, use a [game build](#for-games-one-mesh-one-texture).

The lines are not part of the exported GLB: in another engine, use its own outline or toon post-process — the textures and shapes carry the rest of the style.

### In a game's own light

The paint was made for the light of the page's turntable: a bright room all round, a weak lamp, and `NeutralToneMapping`. That light is flat and strong. A white surface gets about twice the light it would need to show as white on the side that faces the lamp, and 0.7 times on the side away from it, so the colours in the textures are darker than what you see. A game with a sun and a filmic tone mapping shows the same figure differently, for three reasons:

| What you see | Why | What helps |
| --- | --- | --- |
| the sunlit side pale and washed out, the other side near black | a sun several times as strong as the light from the sky; the two sides on the page are under 3 to 1 | more light from all round (a hemisphere light, an environment) against the sun, or `PaintHold` |
| a pale sheen on cloth, skin and hair, like plastic | every standard material has a highlight: it is nothing in a soft light and plain under a hard one | `PaintHold` |
| every colour lighter and greyer | `ACESFilmicToneMapping` does that to all colours, by design (AgX more so): at the same light a skin tone keeps about two thirds of its colour | `renderer.toneMapping = THREE.NeutralToneMapping`, or `PaintHold` |

`PaintHold` is for the game that keeps its sun and its tone mapping:

```ts
import { PaintHold } from 'flexoid';

const paint = new PaintHold();     // { hold: 0.6, shade: 0.5, level: 2, shine: 0.3, tone: true }
paint.add(flexoid.object);         // or the scene of a loaded GLB, or the group all the people are in
```

It changes how the standard materials under what it is given are shaded, at run time, a game build's one material like the full build's many. Light is measured as a level: 1 is the light in which a white surface sends back its own colour, which a `DirectionalLight` of intensity π gives to a surface facing it.

| Option | Does | Default |
| --- | --- | --- |
| `level` | The light the paint is pulled towards. | 2, the page's |
| `hold` | How far the paint holds against light stronger than `level`: 0 is lit as any material, 1 gets no brighter than at `level`. | 0.6 |
| `shade` | The same against weaker light: the side away from the sun, a cast shadow, night. | 0.5 |
| `shine` | What is left of the highlight of what is matte. Metal, glass and anything polished keep theirs. | 0.3 |
| `tone` | Makes up for `ACESFilmicToneMapping`, so that these materials come out as they would under Neutral. `'aces'` if the game maps its tones in a pass of its own and the renderer does not know; `false` leaves the colours to the tone mapping. | `true` |
| `exposure` | The exposure the tone mapping is done at, if it is not the renderer's `toneMappingExposure`. | the renderer's |

All of them are fields, to change at any time. With the defaults a sun side at 1.3 and a far side at 0.25, five to one, are shown as 1.6 and 0.7; `paint.shown(light)` gives the number for any light, to try settings without a renderer.

- **Day and night.** Light far below the level is lifted a long way: in a light of 0.1, dusk, the people still show as in one of 0.45 and stand out of a dark street. Bring the level down with your light (`paint.level = 2 * daylight`, with `daylight` from 1 at noon to whatever night is), or set `shade` to 0 and leave the dark to the lights.
- The colour and the direction of the light are kept: a red sunset reddens the people, and the sunlit side is still the brighter one. Only how much brighter changes.
- A character that changes has new materials for whatever was drawn again (the part and what depends on it after `setPart`, everything after `setBody` or on a game build), and so has a clone: add it again after a change. What is held already is passed over, and what is disposed of is let go.
- `tone` knows three's ACES Filmic only. Under AgX, Reinhard or a tone mapping of your own the colours are left to it, and `hold` and `shine` still do their part. To come out near white under ACES a surface has to be written out about four times as bright as white, so a bloom pass ahead of the tone mapping will catch the lightest paint: raise its threshold, or turn `tone` off.
- It works with `InkRenderer` and with a plain `renderer.render`. Other materials (basic, toon, a shader of your own) and the rest of the scene are not touched, and nothing of it is in an exported file: in another engine, give the figures that engine's unlit or toon shading.
- By itself it does nothing: no character is drawn any differently until it is added.

### Shown as a hologram

```ts
import { Hologram } from 'flexoid';

const holo = new Hologram().add(flexoid.object);   // or a thing, or a table full of small people
holo.flicker = 1;                                  // the line is bad
holo.remove();                                     // and here they are in person
```

Somebody who is not here: a picture made of light, one colour in all its shades, in lines that climb, thick at the edges, with no shadow and no ink round it. What shows through it is the room, never its own far side, so it reads as a figure and not as a heap of glass; it needs no sorting and goes through any pass that a solid thing goes through. Any part, face, clip and thing in the hand can be shown so.

| Option | Does | Default |
| --- | --- | --- |
| `color` | The light it is made of. | `#7fe8ff` |
| `sheer` | How much of what is behind it shows through, 0 to 1. | 0.45 |
| `own` | What is left of its own colours: 0 is one light, 1 the character as painted. | 0.15 |
| `glow` | How bright it is. It is lit by itself and takes no light from the scene. | 1 |
| `lines` | How far apart the lines are, in metres of the world. Too far off to be told apart they become an even veil. For a figure a hand high, a tenth of it. | 0.012 |
| `drift` | How fast they climb, in metres a second. | 0.03 |
| `flicker` | How restless it is: 0 holds still, 1 is a bad line. | 0.25 |
| `time` | The moment it is drawn at, in seconds, for a game with a clock of its own. Left out, the page's clock. | – |

All of them are fields, to change at any time (`color` is a three.js `Color`). It holds the materials it was given: after a change to the character (`setPart`, `setBody`, a game build) add it again, once for every change or simply every frame; what is held is passed over. One `Hologram` can hold any number of figures; a figure is given back with `remove(object)`. Nothing of it is in an exported file. On the page it is under *Display*; a thing that throws such a picture is `holoprojector`.

### Config

```ts
interface FlexoidConfig {
  age?: 'child' | 'adult' | 'elder';        // who it is, in four words: they set where the sliders,
  build?: 'slight' | 'average' | 'athletic' | 'heavy' | 'heroic';   // the face lines and (for an
  frame?: 'masculine' | 'feminine';         // elder) the hair colour start. Left out: adult, heroic,
  features?: 'even' | 'square' | 'long' | 'round' | 'heart' | 'hawk' | 'broad' | 'fine' | 'heavy' | 'lean';   // even
  body?: Partial<BodyParams>;   // height, shoulders, chest, waist, hips, seat, bust, belly, arms, legs,
                                // headSize, neckLength, armLength, legLength, hands, feet, stoop,
                                // jaw, faceWidth, cheeks, chin, eyeSize, eyeSpacing, eyeTilt, noseSize,
                                // noseWidth, noseBridge, lips, mouthWidth, earSize, earPoint,
                                // nails (0 cut short .. 1 very long), forearms
  style?: 'realistic' | 'semirealistic' | 'inked' | 'cartoon' | 'faceted' | number | { shape, surface, lines, motion };   // see "Style"
  caricature?: boolean;         // the sliders may go further than a person's: see "Caricature"
  colors?: { skin, hair, eyes, brows, mouth, nails };   // nails: painted; left out, unpainted
  face?: { mouth: 'neutral' | 'smile' | 'frown' | 'open';
           brows: 'soft' | 'thin' | 'thick' | 'angry' | 'worried' | 'none';
           eyes: 'round' | 'tall' | 'sleepy' | 'narrow';
           stubble: 'none' | 'light' | 'heavy';
           lines: 'none' | 'light' | 'heavy' | 'aged';     // ink drawn into the face: features only … an elder's furrows
           lashes: 'plain' | 'full' };                     // the upper lid: one thin line, or a heavy lash line with a wing
  parts?: { [slot]: 'id' | { id, colors?: { [channel]: '#hex' }, condition?,
                             variant?,                      // made another way: 'rolled' on shirt, peasant, tunic; 'left' or 'right' for an earring in one ear
                             shape?: { [slider]: number },  // a hairstyle's own sliders: { length: 1.3, wave: 2 }
                             filled?, mirror? } | null };   // a scabbard worn empty, or on the other hip
  condition?: 'pristine' | 'worn' | 'ragged' | 'torn';   // how used the outfit is; a part can override it
  detail?: number;              // mesh density, 0.6 (low) … 1 … 1.6 (close-ups)
  leftHanded?: boolean;         // the sword on the right hip, and the clips for the left hand
  missing?: { leg?: 'L' | 'R', legAt?: 'shin' | 'thigh',        // a limb that is not there: see "A limb missing"
              hand?: 'L' | 'R', handAt?: 'wrist' | 'forearm' };
}
```

`BODY_PARAMS` lists every slider with its range; `listParts(slot)` lists the catalogue with each part's channels and where it belongs, and `listParts(slot, { world: 'norse' })` or `listParts(slot, 'scifi')` only the parts of one world.

### Style: from real to drawn

How realistic or how drawn a character is, is one dial with four stops, and each stop is a look of its own, not a paler version of the next:

![One traveller four times in a wood at dusk, a lantern held up: realistic, semirealistic, inked and cartoon](docs/styles.png)

| Stop | At | The look |
|---|---|---|
| `realistic` | 0 | a person as a camera sees one |
| `semirealistic` | 0.35 | a storybook's: soft paint in two steps of light, warm where it turns, a thin brown line; a big head, big wet eyes, a small nose |
| `inked` | 0.7 | the hand-inked comic everything else in this manual shows, and the default |
| `cartoon` | 1 | flat colour with one hard edge between light and shadow, a bold line; four heads tall, eyes like eggs, a mouth that is one line |

Between two stops the proportions are on the way from the one to the other. (`docs/styles.json` is the picture's sheet.)

```ts
const f = new Flexoid({ ...PRESETS.Knight, style: 'realistic' });   // or 'semirealistic', 'inked', 'cartoon', or a number from 0 to 1
f.setStyle(0.2);
f.setStyle({ surface: 0 });            // only what things are made of; proportions and lines stay
styleScene(f.getStyle(), { renderer, scene, key, rim, ink });   // light, tone mapping and ink to go with it
```

The dial moves four things, and each can be set by itself (`Style`):

| | At 0 | At 0.7 |
|---|---|---|
| `shape` | a person's proportions and a person's skull: narrower shoulders, smaller hands, feet and eyes, eyes and mouth as far apart and as wide as people's, the soft forms of a face (cheek, fold, tear trough, chin), a jaw that runs into the neck | the comic's |
| `surface` | skin that lets light in, with pores, moles and blood under it, eyes with an iris behind a wet lens, brows, lashes, beards and hair as single hairs, woven cloth that wrinkles, grained leather, steel that mirrors | painted, with hatching |
| `lines` | seams sewn in the cloth's own colour, folds modelled in it | drawn with the pen |
| `motion` | feet closer, knees straighter, arms that hang, a quieter trunk; every clip lasts as long, goes as fast and reaches as far as at 0.7 | the comic's broad poses |

What cannot be half one thing changes at a point: a surface is real below 0.28, painted up to 0.5, inked up to 0.85 and flat from there (`surfaceKind`), and folds and seams are modelled at 0.4 and below. The painted and the flat look take their light in the shader of a full build or a game build on the page (`src/cel.ts`); a file has the same shapes and colours with plain materials, for an engine's own toon shader. Pass `styleScene` the `InkRenderer` as `ink`: it draws a storybook's and a cartoon's line with a pen of their own and gives yours back for the others. `getBody()` gives the sliders as they were set, whatever the style makes of them. Clothes, clips, faces and wear all work as ever, at every place on the dial, and so do files (`exportGLB`) and [game builds](#for-games-one-mesh-one-texture), which get two more pictures the size of the atlas: relief, and what is rough and what is metal (not at 256 px). Give everyone in a scene the same style, and light it with `styleScene`: a real surface under the comic's flat light looks like plastic. The scene needs an environment (`scene.environment`), or metal has nothing to mirror; for a realistic style `styleScene` puts a photographer's studio there (`studio(renderer)`, if you want it by itself) and softens the lamp's shadows, and gives back what was there when the style is a drawn one again. For a portrait, use a long lens (a camera of 13 to 20 degrees) and fit the lamp's shadow camera to the head.

It is all still made in code, with no photograph or scan in it: up close the skin, the eyes, the brows and the hair stand a camera's look, and a whole face is a very good game character's rather than a photograph's. The light in the skin, the pores, the lens of the eye and the single hairs are done in the shaders of a full build on the page; a file has the same shapes and pictures with plain materials, and a game build has its hair in locks and its brows painted. A full build has about twice as many triangles as the inked one, nearly all of the rest hair. The first realistic characters of a page take a few seconds, while their tiles are made, and each one after that about twice as long as an inked one.

#### Faceted: big flat triangles

`style: 'faceted'` is a fifth look, beside the dial and not on it. A figure is made of triangles big enough to be seen: some 5 to 8 cm long on the clothes, 6 to 10 on bare skin, 2 to 3 on the face and the hands. Each is one flat patch of a tone of its own, a little lighter or darker and warmer or colder than its neighbour's, and stays so whatever the figure does. Seen near, there is paint on it: it gets slowly lighter to one side, with the fine short dabs of a dry brush in it and now and then a crease along an edge, and on cloth and leather it is of a few smaller triangles again. Cloth that hangs has its folds in those tones, and a blade is ground in long flat sides. There are no lines, no gloss and no picture of anything: what a thing is made of is told by its colour and by how its triangles lie. The proportions are a person's, with a smaller head and smaller eyes than the comic's, and a face cut into planes; eyes of a strong, light colour (amber, say) glow a little.

```ts
const f = new Flexoid({ ...PRESETS.Knight, style: 'faceted' });
styleScene(f.getStyle(), { renderer, scene, key, rim, ink });   // daylight for it; by a fire, one warm lamp and a weak cold one
f.setStyle({ shape: 0, surface: 2, lines: 2, motion: 0 });      // each part by itself: 2 is the faceted answer
```

Every body, part, thing, face, clip and wear level comes out in it from the same configuration. It is made to be cheap to draw: a [game build](#for-games-one-mesh-one-texture) at level 0 has a tenth to a third of the triangles of the other looks, about one corner to a triangle and an atlas of 4 × 4 white pixels, and it is lit once a triangle in place of once a pixel. Further off it keeps within the same 8,000 and 5,000 triangles as they do, and in a crowd within 3,500 (theirs: 2,500), as it has no picture to make up for a missing one. `GameData.faceted` is true for it: each triangle says its colour, its normal and, in `uv`, the two numbers it is painted by at its first corner (the provoking vertex), which is what a renderer of your own has to know (where the second is 0 there is no paint, and the first is how much the triangle glows). The paint itself is some thirty lines of GLSL (`src/facet/paint.ts`, `native/vulkan/glsl/paint.glsl`) and one picture of 512 × 256 for all figures, `netPicture()`; it may be left out. Files have three corners to a triangle and plain materials, so they look the same anywhere, without the paint. Animals are not cut into triangles yet and come out in a storybook's paint.

### Worlds

A part, a preset and a thing each say where they belong in three ways that do not depend on one another. The ids are shared with libraries that make the rest of such a world (its buildings), so that a game can ask each for `norse` and get people and houses that go together.

| Era | | What it holds |
|---|---|---|
| `prehistoric` | Stone age | Before towns: hide, fur, bone and stone. |
| `ancient` | Ancient world | The first cities and the old empires, to the fall of the last of them. |
| `medieval` | Middle ages | Castle, abbey, village and market town: mail, wool, the long bow. |
| `renaissance` | Renaissance | Pike and shot, merchants and printers: doublet, ruff, morion, buff coat. |
| `sail` | Age of sail | Ocean ships, colonies, powder and wigs: tricorn, breeches, line coat, to the last wars fought in line. |
| `steam` | Age of steam | Railways, mills, gaslight, the settling of new country: top hat, crinoline, duster, bib overalls. |
| `machine` | Machine age | Motor cars, wireless, aeroplanes, the two great wars and the years between: cloche, greatcoat, flying cap. |
| `modern` | Present day | The world as it is now. |
| `scifi` | Sci-fi | What is to come. |
| `wasteland` | Wasteland | After the fall. |

| Culture | | What it holds |
|---|---|---|
| `europe` | Europe | Western and central Europe, and the tailored dress that went out from it. |
| `norse` | The north | The cold coasts of the north: fur, iron, long halls. |
| `mediterranean` | Mediterranean | Greece, Rome and the shores after them. |
| `nile` | The Nile | The river kingdoms. |
| `mideast` | Desert cities | The Middle East and North Africa: robes and headcloths. |
| `steppe` | The steppe | The grasslands of inner Asia: riders, felt, laced armour. |
| `eastasia` | East Asia | Wrapped robes, lacquer, straw hats. |
| `southasia` | South Asia | Draped and wrapped cloth. |
| `southseas` | The south seas | South-east Asia and the Pacific. |
| `africa` | South of the desert | Africa south of the Sahara: printed and dyed cloth. |
| `americas` | First peoples of the Americas | Hide, beadwork, woven wool. |
| `frontier` | Frontier | Settlers in new country: ranch, mining camp, a hat and a gun belt. |

| Genre | | What it holds |
|---|---|---|
| `fantasy` | Fantasy | Magic and other peoples: a staff that glows, pointed shoes, wings. |
| `horror` | Horror | What should be dead and is not: the bandages of the mummy, the vampire. |

- **No era**: it belongs in every era (hair, an apron). **No culture**: anyone wears it (a wool cloak, sandals, a belt). A culture says "this is the dress of that tradition", so a crested war helmet is not drawn for a European knight.
- **A genre is the other way round**: a part with one is offered only where that genre is asked for. A circlet is history; a staff with a glowing crystal is `fantasy`.
- A thing can be filed twice: a top hat is Europe's in the ages of steam and the machine, and anyone's today (`filed('steam machine europe | modern')`).

A **world** is a name for a few of them (`WORLDS`, `WORLD_IDS`). Every one of them stands on a wardrobe of its own and wears the rest from what anyone wore in their day (`worldHolds(id)` counts, and says so in `standing`; `npx tsx scripts/dev/worlds.ts` prints the table, and with a world's id what it holds and a dozen of its people).

| World |  | Eras | Cultures | Genres |
| --- | --- | --- | --- | --- |
| `stoneage` | Stone age | prehistoric |  |  |
| `classical` | Classical antiquity | ancient | mediterranean |  |
| `nile` | Kingdoms of the Nile | ancient | nile |  |
| `firstcities` | The first cities | ancient | mideast |  |
| `ironage` | Iron-age Europe | ancient | europe |  |
| `medieval` | Medieval Europe | medieval | europe |  |
| `norse` | The Norse north | medieval | norse |  |
| `fantasy` | Fantasy realm | medieval, renaissance | europe | fantasy |
| `caravan` | Desert cities and caravans | medieval, renaissance, sail | mideast |  |
| `steppe` | Riders of the steppe | medieval, renaissance | steppe |  |
| `eastasia` | Feudal East Asia | medieval, renaissance, sail | eastasia |  |
| `southasia` | Kingdoms of South Asia | medieval, renaissance, sail | southasia |  |
| `southseas` | The south seas | medieval, renaissance, sail, steam | southseas |  |
| `africa` | Kingdoms south of the desert | medieval, renaissance, sail | africa |  |
| `americas` | First peoples of the Americas | medieval, renaissance, sail, steam | americas |  |
| `renaissance` | Renaissance cities | renaissance | europe, mediterranean |  |
| `sail` | Age of sail | sail | europe |  |
| `frontier` | Frontier | steam | frontier, europe |  |
| `gaslight` | Gaslight and industry | steam | europe |  |
| `gothic` | Gothic horror | steam | europe | horror |
| `interwar` | Between the wars | machine |  |  |
| `modern` | Present day | modern |  |  |
| `scifi` | Sci-fi | scifi |  |  |
| `wasteland` | Wasteland | wasteland |  |  |

The ids are shared by convention with libraries that make the rest of such a world, so that a game can ask each of them for one setting (`tests/words.json` is the list, the same file in each of them, and a test holds this library to it). One of theirs is left out here on purpose: **`alien`**, for what was not built by people. A flexoid is a person, so nobody lives there to be dressed, and the id would only give the people of `scifi` under another name; for the people who go there, ask for `{ world: 'scifi' }`. The id comes in when the library has bodies or dress that are not human.

**A world that is not there is an error**, wherever one is asked for (`listParts`, `randomConfig`, `describeCatalogue`, `validateConfig` and the rest): it names the id, `alien` or a slip of the pen, and lists the ones there are. A game that hands on ids from elsewhere looks in `WORLD_IDS` first, or catches it. `null` and `undefined` still ask for no world and get the whole library. (Until 2026-12-24 an unknown id did too, every age at once, and nobody was told.)

Whatever takes a theme takes a world, or an era, a culture and genres apart:

```ts
listParts('hat', { world: 'eastasia' });                    // a world by name
listParts('top', { era: 'sail', culture: 'mideast' });      // or its three parts, each one or several
listParts('back', { world: 'medieval', genres: ['fantasy'] });   // beside a world they take the place of the world's own
randomConfig(seed, { world: 'norse', walk: 'guard' });      // a northern warrior, and nothing from the far side of the earth
randomConfig(seed, { era: 'machine' });                      // every culture of the machine age, but each person from one
describeCatalogue({ world: 'gaslight' }); catalogueText({ world: 'gaslight' }); configSchema({ world: 'gaslight' }); validateConfig(config, { world: 'gaslight' });
```

A world that names its cultures has them at home together (the frontier has its own dress and the tailors the settlers brought). One that names none (`interwar`, `modern`, an era by itself) holds every culture, and `randomConfig` keeps each person to one: the seed draws it, most often none, which is what anyone wears (`randomWardrobe(seed, opts)` says which). With nothing asked, anything goes with anything, as it always did.

The six themes (`THEMES`, `THEME_LABELS`) are still taken everywhere, and mean what they meant: `historic` is the five eras from `medieval` to `machine` together, each of the others the era of its name, with no culture and no genre left out. A part's `themes` is filled in from its eras; a part of your own written with `themes` and no `eras` gets its eras from them.

A part of your own says where it belongs with `eras`, `cultures` and `genres`, or in words: `registerPart({ id, slot, ...filed('medieval-steam eastasia'), … })` (a stretch of eras with a hyphen; a word that is none of them is an error).

### Ordinary people

Left alone, the body is the comic-book hero. Most of the people in a town are not, and four words say so without touching a slider:

```ts
new Flexoid({ age: 'elder', build: 'slight', frame: 'feminine', features: 'fine', parts: { hair: 'bun', top: 'longsleeve', bottom: 'longskirt' } });
new Flexoid(PRESETS.Smith);                                   // one of the seventeen everyday presets
new Flexoid(randomConfig(seed, { world: 'scifi', walk: 'labourer' }));   // someone who works on the station
hero.setPerson({ build: 'heavy', features: 'round' });   // the sliders start again; a new kind of face alone resets only the face
```

- **`age`** – `child` is about ten: 1.36 m, a large head, short legs, and a child's face: round, with full cheeks down to a small chin, a short turned-up nose, a small mouth, big round eyes and no lines. `elder` is a little shorter and thinner, grey unless the config gives a hair colour, with the lines of age in the face (`face.lines: 'aged'`) and a bent back: the `stoop` slider is posture, and it bends every clip but the T-pose, so the skeleton and the export stay standard.
- **`build`** – `slight`, `average`, `athletic`, `heavy`, and the `heroic` the sliders were made around. With an age and no build, children and elders are `average`.
- **`frame`** – `masculine` or `feminine`: shoulders, waist, hips, bust, jaw and about ten centimetres of height, and full lashes (`face.lashes: 'full'`). A narrow jaw makes the whole face softer: fuller cheeks and lips, a rounder chin, a lighter and more arched brow, less ink.
- **`features`** – the kind of face, so that the people of one place are not one family. A face is told from another by a few things that go together, so each kind moves several face sliders at once: `even` (the default), `square` (broad jaw, strong chin, thin straight mouth), `long` (narrow, hollow-cheeked, a long high-bridged nose), `round` (wide, full cheeks, small chin, short turned-up nose), `heart` (wide cheekbones down to a small chin, large eyes, full lips), `hawk` (a big hooked nose between close, narrow eyes), `broad` (a broad flat nose, full lips, wide-set eyes), `fine` (small delicate features, large slanted eyes), `heavy` (jowls, a thick nose, a heavy chin, small eyes) and `lean` (sharp cheekbones, hollow cheeks, a long chin). Any of them goes with any age, build and frame; on a child it shows at half strength. `FEATURES` lists them, `FEATURES_ABOUT` describes them, and the presets each have one.

Under the kinds are the sliders of the `Face` group, for a face nobody else has: `jaw`, `faceWidth`, `cheeks` (hollow to full), `chin` (small and set back to long and jutting), `eyeSize`, `eyeSpacing`, `eyeTilt`, `noseSize`, `noseWidth`, `noseBridge` (−1 scooped and turned up, +1 high and hooked), `lips`, `mouthWidth`, `earSize` and `earPoint`.

**Caricature.** With `caricature: true` in the config (or `f.setCaricature(true)`) most sliders go further than a person's: the nose to 2.6 where it is 1.75 otherwise, the ears to 3, the eyes to 1.8, the forearms to 2, the waist to 2.1 (`wide` in `BODY_PARAMS`, `sliderRange(spec, true)`). It is all one build, so clothes, spectacles, moustaches, clips and expressions fit as ever:

```ts
new Flexoid({ caricature: true, body: { noseSize: 2.4, earSize: 2.2, headSize: 1.5, chest: 1.6, forearms: 1.9, hands: 1.6 }, parts: { … } });
```

Eyes grow as wide as the face has room for and taller from there: a wider face (`faceWidth`, `eyeSpacing`) has more. At the far ends of several sliders at once look at what you made: one layer may show through another. Without the word a slider past a person's end is brought back to it, as before, and people made by chance never have it.

The four words only move where the sliders start (`personBody({ age, build, frame, features })` returns the values, `personFace` the face options): anything a config sets under `body`, `face` or `colors` still wins, and a config with none of the four builds what it always did.

`randomConfig(seed, { world, walk, age, build, frame, features })` (or `theme`, or `era` and `culture`) draws an ordinary person once it is given a walk of life or any of the four words (`randomPerson` is the same generator by name). Ages and builds fall as they do in such a crowd (guards are fit adults; one townsperson in five is old, one in eight a child), skin runs evenly over the eight tones with hair and eyes to go with it, clothes are the ones that walk of life wears in that world and are kept as such people keep them, a one-piece suit comes with its own legs, nothing clashes, and only guards, rogues, travellers and gentry go armed (parts that are or carry a weapon have the `weapon` tag). Everyone drawn gets a face of their own: a kind of face (`randomFeatures(seed, frame)`) and, around it, a shape nobody else has (`randomFace(seed, base)`). Both depend on the seed alone, so a seed keeps its clothes, colours and build whatever face it is given. The same seed and options always give the same person. Without a walk of life or a word about the person it is the generator it always was, any body in anything, now with a face of its own as well.

### Choosing parts without seeing them

A game that lets a script or a language model dress its people needs the catalogue as data, an answer format, and a check on what comes back.

```ts
import { describeCatalogue, catalogueText, configSchema, validateConfig, Flexoid } from 'flexoid';

const catalogue = describeCatalogue('historic');   // plain JSON: slots, parts, sliders, face, palette, wear, clashes, presets
const prompt = catalogueText('historic');          // the same as text for a prompt, about a third of the size
const schema = configSchema('historic');           // a JSON Schema for the answer

const { config, changes } = validateConfig(answer, 'historic');
const person = new Flexoid(config);
```

- **`describeCatalogue(theme?)`** returns every slot with its parts (for one world, or all of them; `theme` is a theme or `{ world }`, as everywhere), with the eras, cultures, genres and worlds and what each world holds: id, label, eras, cultures, genres, themes, tags, colour channels with their defaults, the walks of life a part suits (`labourer`, `townsfolk`, `learned`, `gentry`, `guard`, `rogue`, `traveller`, `performer`; `WALKS`), the frame that mostly wears it where one does, and one sentence saying what it looks like and who would wear it. With them come the ages, builds and frames (`person`), the body sliders (range, default and what each does), the face options, the palette with its skin and hair tones, the four conditions, the parts that cannot be worn together, and the names of the presets as worked examples, the everyday ones with their walk of life and a line about who they are.
- **`catalogueText(theme?)`** is that catalogue as a block of text, one line per part: 14–23 KB for one world against 37–68 KB of JSON.
- **`configSchema(theme?, { colors, sliders, limbs, parts })`** is a JSON Schema for a `FlexoidConfig` limited to that world's parts, built to be accepted as a strict response format: no optional keys, no unions, no numeric bounds. Every key is therefore required, `"none"` is the id for an empty slot, `""` the colour for "keep the default" and `-1` the slider for "the usual value"; slider ranges are in the descriptions. An answer always gives `age`, `build`, `frame` and `features`, which is enough to get a town of different bodies and faces; `sliders: ['height', 'belly']` asks for those sliders as well (none by default). `colors: 'none'` asks for part ids only, `'main'` (the default) for the main colour of each piece, `'all'` for every channel. `parts: 'list'` asks for what is worn as a list of pieces, `[{ slot, id, colors }]`, with nothing said about a slot that stays empty: a model that is asked about every slot tends to put something in every slot, and its people come out wearing a hat, a scarf, gloves, a cape and a mask all at once. The slot's description says which ids are whose; nothing in a strict format can hold a model to it, so `validateConfig` puts a part named with the wrong slot into the one that has it. `parts: 'union'` is the same list with one shape for each slot under `anyOf`, for a format that takes unions (a grammar made from the schema does). `wornParts(config)` is a config's outfit as such a list, for the examples in a prompt.
- **`validateConfig(config, theme?)`** takes anything and returns a config that builds what it says, with the list of what was changed (`{ path, problem, was, now }`): an age, build or frame that is not one of the choices, unknown keys, slots and part ids (an id that only differs in spelling, or is the part's label, is repaired), parts from another world, sliders out of range, colours that are not colours, an empty `bottom`, and parts that cannot be worn together (`CLASHES`: a rigid mask under a closed helmet, glasses over a mask with eye pieces, a beard under a wrapped cloth mask, a shoulder guard on a shoulder that already carries a piece). A config that needs nothing comes back with no changes. `new Flexoid(config)` itself stays forgiving, as before: it silently skips what it does not know. `parts` may be a list as `configSchema` asks for one; the config that comes back has it by slot.

`npx tsx scripts/dev/catalogue.ts historic text` (or `json`, or `schema`) prints them.

### Wear: pristine to torn

Every piece comes in four conditions, set for the whole outfit (`condition`, `hero.setCondition('ragged')`) or for one piece (`{ id: 'jeans', condition: 'torn' }`, `hero.setCondition('torn', 'bottom')`):

| Condition | Colour and surface | Shape |
|---|---|---|
| `pristine` | as picked, clean | whole |
| `worn` | a little faded and dusty, first scuffs and stains | whole |
| `ragged` | faded, stained, mud up the legs; scratched and rusting metal, dimmer lights | hems frayed into teeth with loose threads, trims partly gone, a hole at a knee or over the ribs |
| `torn` | dull and filthy; rust, dead-looking lights, cloudy glass | a sleeve and a trouser leg torn off short, deep rips in every hem, holes at knees, elbows and across the body, skirts and cloaks in tatters |

The fading is a change of the material colour, so a worn piece still recolours instantly; scuffs, stains and rust come from a second set of the shared textures (one per kind and level), and dirt is painted into the vertex colours on top of the shading. Tears are real geometry: the cloth ends at the torn line, every layer of the garment is cut along it, the seams, pockets, cuffs and buttons that sat on the missing cloth go with it, and the body underneath is drawn so skin shows through. What tears is cloth, denim, knit, felt and (less) leather on tops, bottoms and capes. Armour, boots, gloves, hats and gear keep their shape and only weather, and many of the themed parts add touches of their own: a cracked visor, a missing pauldron, lights gone dark. Which sleeve goes and where the holes are is fixed per part, so a character looks the same every time it is built.

### Wounds and bandages

Somebody who is already made can be hurt, bandaged and whole again, without being made again:

```ts
f.patch(woundsOf('hurt'));                              // four wounds, open, pale and dry
f.patch(woundsOf('badly', { bleeds: true, seed: 7 }));  // ten: all that seed 7 has when it is 'hurt', and six more; red, with runs, and cloth soaked round them
f.patch([{ what: 'gash', where: 'thigh', side: 'R', bleeds: true }, { what: 'bandage', where: 'upperArm' }]);
f.patch([]);                                            // whole
```

`what` is `cut`, `gash`, `stab`, `graze` or `bandage`; `where` is `head` (the brow), `cheek`, `neck`, `shoulder`, `chest`, `belly`, `side`, `back`, `upperArm`, `forearm`, `thigh` or `shin`, on the figure's own left (`side: 'L'`) or right. `size`, `along` (down the limb), `round` (round it), `turn` (how a cut lies) and `seed` (its edge) make no two alike. Each call says all the figure has from then on. A wound lies on whatever is outermost there: in the skin it is a cut, in cloth and armour a torn hole with the cut in it. It is cut out of the figure's own surface, so it bends as that does, on the face too, and stays on when the figure is changed or shown at another level. `patch` gives back those that found nothing to lie on (a leg that is missing). A wound of the head is in the skin where there is any, not in a hat; a bandage goes round whatever is worn there, so take a hat off first. It works on full and game builds, in every style, and through the light door `flexoid/play`. How somebody badly hurt moves is for the clips: `Wounded` to stand, `Limp` to walk.

### A limb missing

A leg or a hand can be gone, with a peg, a blade or a machine in its place, and a crutch, a cane or a staff to lean on. Nobody is missing anything unless the config says so: no preset is, and `randomConfig` and `randomPerson` only with `{ missing: true }` (one drawn by chance, with what that world wears in its place) or `{ missing: { leg: 'L' } }`.

```ts
new Flexoid({ missing: { leg: 'L' }, parts: { falseleg: 'pegleg', aid: 'crutch', bottom: 'jeans', boots: 'combat' } });
new Flexoid({ missing: { hand: 'R', handAt: 'forearm' }, parts: { falsehand: 'hook', top: 'coat' } });
f.setMissing({ leg: 'R', legAt: 'thigh' });   // and f.setMissing(null), f.getMissing()
```

| | Stone age | Ancient world | Historic & fantasy | Present day | Sci-fi | Wasteland |
|---|---|---|---|---|---|---|
| `falseleg` | `pegleg` | `pegleg` | `pegleg` | `pylon` (a socket, a pylon and a foot), `blade` | `cyberleg`, `blade` | `scrapleg`, `pegleg` |
| `falsehand` | `woodhand` | `hook`, `woodhand` | `hook`, `woodhand` (carved, stiff), `ironhand` | `splithook`, `prosthand` | `cyberhand`, `splithook` | `hook`, `ironhand` |
| `aid` | `crutch`, `stick` | `crutch`, `stick`, `crook` | `crutch`, `cane`, `stick` (a walking staff), `crook` (a shepherd's) | `elbowcrutch`, `cane` | `elbowcrutch`, `cane` | `crutch`, `cane`, `stick` |

- **The leg** ends below the knee (`legAt: 'shin'`, the default) or above it (`'thigh'`), the arm at the `wrist` or half way up the `forearm`. The body ends in a closed stump; the trouser leg (and with `forearm` the sleeve) is cut there and closed over it, and no boot or glove is worn on that side. Skirts, coat tails and capes hang as they did.
- **The skeleton is the same** and every clip plays. A false leg hangs on the leg's own bones: a peg, a pipe or a blade stands where the sole was, under the ankle; `pylon` and `cyberleg` have a foot on the foot's bones that rolls from heel to toe; above the knee there is a hinge where the knee was. The gaits are not rewritten for one leg: `Limp` is the walk that suits, and with no false leg the stump walks on air.
- **A hand that is gone holds nothing**: `hold` on that side does nothing while the stump is bare. A `hook` or a `splithook` has the thing at the grip point, in its bend; `ironhand`, `prosthand` and `cyberhand` have fingers on the finger bones that close on it like any hand; `woodhand` is carved in one piece.
- **A crutch, a cane or a staff** is for anyone, with a leg missing or not. A crutch goes in the hand on the side of the missing leg, anything else in the other, the right where no leg is missing, and never in a hand that is gone; `{ id: 'cane', mirror: true }` changes hands. It is stiff in the hand, which closes on it. A cane or a crutch is held by its handle in a hanging hand; a `stick` or a `crook` is a staff taller than the shoulder, held on its shaft in a fist before it.
- **The aid is in the clips.** Whoever has one gets every clip baked with its arm (`flexoid.aid` says which hand, and with which foot it is walked), so an exported file and a clip pack have it as the live figure does. It stands on the floor in `Idle` and wherever the arm is at rest. In `Walk`, `Limp`, `Shamble` and the other gaits on foot its tip comes down with the opposite foot (a crutch with its own), stays on that spot of the ground while the body goes over it and is lifted and swung on; from a jog up, and in a sneak, it is carried clear of the ground. A staff stays planted through every other clip too, leaning back to the fist where the body sits, kneels or bows; a cane does through talk and whatever the other hand does, and is tilted onto the floor where the body goes down.
- **What one hand does, the free hand does.** A wave, a salute, a pointed finger, a drink, a draw: a clip that acts with the hand that has the aid plays mirrored for its owner (`getClip(name).userData.mirrored`), unless that hand holds something else or you say `{ mirror: false }`. A handshake is then offered with the left hand, and a clip that needs both hands on something is done with one.
- In a config from a language model, `configSchema(theme, { limbs: true })` asks for `missing` and the three slots as well, and `validateConfig` takes a false limb off where none is missing.

### Colourways

```ts
import { PRESETS, recolor } from 'flexoid';

const squad = [1, 2, 3, 4].map((seed) => new Flexoid(recolor(PRESETS.Outlaw, seed)));
```

`recolor(config, seed)` returns the same outfit in another colourway: every dyed channel moves round the colour wheel by the same amount, so colours that matched still match; greys stay grey, leather stays brown, lights get a colour of their own, and metal, glass, skin and hair are left alone. Every colour can still be set by hand per channel (`colors`), which is how the presets are made.

## Animals

![Animals of Flexoid, dressed and at what they do](docs/animals.png)

A second class beside `Flexoid` makes animals, by the same rules: no art assets, one skinned skin, a skeleton, a painted coat, clips and things to wear, all of it from a small JSON. It is a door of its own, so a project that has no animals loads nothing of them.

```ts
import { Animal, exportAnimal, listSpecies } from 'flexoid/animals';

const dog = new Animal({
  species: 'dog',
  breed: 'husky',                        // where the sliders, the pattern and the colours start
  body: { fur: 1.5, legs: 0.9 },         // the species' own sliders (`getSpecies('dog').sliders`)
  colors: { eyes: '#7fc0dc' },
  wear: { neck: 'collar', body: { id: 'dog-sweater', colors: { wool: '#8c3a2e' } } },
});
scene.add(dog.object);                   // stands on the ground at the origin, facing +Z, in metres
dog.play('Walk');                        // `dog.clipNames` has them all, `dog.info('Walk').speed` is metres a second
dog.update(dt);                          // every frame

dog.set({ pattern: 'spotted' });         // changes are live; a new colour or pattern is only painted again
const glb = await exportAnimal(dog, { animations: ['Idle', 'Walk', 'Call'] });
```

<!-- animals -->
85 animals in 761 breeds, 687 things to wear, and 31 to 80 clips for each:

| | Animals, and their breeds |
|---|---|
| At home | **dog** (shepherd, husky, retriever, dachshund, dalmatian, pug, bulldog, greyhound, poodle, corgi, sheepdog, terrier, mongrel, mountain); **cat** (tabby, ginger, tuxedo, calico, black, siamese, persian, sphynx, mainecoon, munchkin, fold, kitten); **rabbit** (wild, white, lop, dutch, english, himalayan, angora, giant, dwarf, hare, snowhare, kit); **pigeon** (rock, white, fantail, homing, wood, turtle, pouter, crowned) |
| On the farm | **horse** (riding, arabian, draft, pony, mustang, racer, donkey, zebra, unicorn); **cow** (dairy, alpine, bull, beef, highland, longhorn, zebu, buffalo, bison, yak, calf); **pig** (farm, spotted, saddleback, red, potbelly, mangalica, ginger, piglet, prize); **sheep** (white, blackface, merino, ram, racka, fourhorn, bighorn, lamb, shorn); **goat** (dairy, pygmy, billy, angora, nubian, screwhorn, ibex, mountain, kid); **chicken** (hen, rooster, chick, silkie, game, nakedneck, bantam, crested, laced, barred); **peacock** (peacock, green, white, peahen, turkey, pheasant, golden, silver, guineafowl, quail, grouse, chick) |
| Woods and hills | **wolf** (grey, black, arctic, red, dire, coyote, jackal, painted, maned, hyena); **fox** (red, silver, arctic, fennec, grey, bateared, spirit); **panda** (giant, qinling, elder, snow, cub, red); **bear** (brown, grizzly, polar, black, sun, spectacled, sloth, cave, cub); **boar** (wild, sow, young, war, warthog, giant, river); **deer** (stag, hind, fallow, roe, reindeer, moose, fawn, muntjac, white); **owl** (tawny, barn, horned, snowy, grey, little, burrowing, owlet); **crow** (carrion, raven, hooded, magpie, jackdaw, jay, chough, nutcracker, white); **raccoon** (raccoon, panda, coati, tanuki, albino, kit); **badger** (badger, honey, skunk, otter, ferret, stoat, ermine, marten, wolverine); **hedgehog** (hedgehog, white, desert, hoglet, porcupine, echidna); **squirrel** (red, grey, black, white, chipmunk, marmot, prairie, flyer, beaver); **songbird** (robin, sparrow, bluetit, canary, goldfinch, cardinal, bluejay, wren, swallow, woodpecker, kingfisher, hummingbird, fledgling); **possum** (opossum, mother, young, brushtail, glider, devil, quokka, bandicoot, bilby, quoll, numbat, thylacine) |
| Savanna and desert | **lion** (lion, lioness, cub, young, white, barbary, cave); **elephant** (african, asian, calf, desert, mammoth, festival, straighttusk, dwarf); **rhino** (white, black, indian, sumatran, woolly, steppe, calf); **giraffe** (reticulated, masai, savanna, desert, calf, white, okapi, ancient); **camel** (dromedary, bactrian, racing, white, calf, llama, alpaca, vicuna); **antelope** (gazelle, springbok, impala, pronghorn, oryx, kudu, gnu, bongo, dikdik); **kangaroo** (red, grey, wallaby, rock, tree, wallaroo, albino, boxer, joey); **ostrich** (ostrich, hen, emu, cassowary, rhea, chick, kiwi, dodo, terror, moa); **hippo** (hippo, pygmy, calf, rosy, colossus, tapir, tapirling, woolly, saiga); **anteater** (giant, tamandua, silky, pup, armadillo, ballroller, fairy, pangolin, aardvark, glyptodont); **meerkat** (meerkat, sentinel, pup, banded, yellow, dwarf, grey, genet) |
| Jungle and swamp | **tiger** (bengal, siberian, sumatran, white, golden, cub, sabretooth); **leopard** (leopard, jaguar, panther, snowleopard, cheetah, lynx, puma); **monkey** (capuchin, spider, macaque, baboon, mandrill, squirrel, tamarin, colobus, howler, lemur, baby); **gorilla** (silverback, female, mountain, young, chimpanzee, bonobo, orangutan, white); **snake** (python, cobra, rattler, coral, viper, tree, grass, mamba, sea); **parrot** (scarlet, bluegold, grey, cockatoo, cockatiel, budgie, lovebird, ground, toucan, hornbill); **crocodile** (nile, saltwater, alligator, gharial, caiman, albino, hatchling, ancient); **lizard** (iguana, chameleon, gecko, frilled, bearded, komodo, skink, devil, newt, firesalamander, basilisk); **sloth** (threetoed, twotoed, baby, maned, golden, megathere, koala, wombat, loris) |
| Ice and snow | **penguin** (emperor, king, adelie, gentoo, rockhopper, macaroni, little, banded, chick, woolly); **seal** (harbour, grey, harp, pup, leopard, elephant, sealion, furseal, walrus) |
| In the water | **duck** (mallard, mallardduck, farm, mandarin, muscovy, runner, greylag, farmgoose, darkneck, swan, blackswan, duckling, cygnet); **fish** (goldfish, clownfish, angelfish, puffer, koi, trout, salmon, tuna, piranha, anglerfish, discus); **shark** (greatwhite, hammerhead, tiger, whaleshark, blue, thresher, reef, megalodon); **crab** (shore, edible, fiddler, hermit, coconut, spidercrab, lobster, crayfish); **octopus** (reef, giant, bluering, mimic, dumbo, baby, kraken, squid, cuttlefish, nautilus); **jellyfish** (moon, lionsmane, nettle, box, upsidedown, crystal, manofwar); **starfish** (common, cushion, sunflower, sunstar, brittle, blue, chocolatechip, urchin); **dolphin** (bottlenose, common, striped, river, orca, beluga, narwhal, porpoise, spotted); **whale** (humpback, blue, sperm, right, minke, grey, calf, white); **ray** (manta, stingray, bluespotted, eagle, electric, sawfish, guitarfish, butterfly); **seahorse** (common, thorny, bigbelly, zebra, tigertail, maned, pygmy, leafy); **flamingo** (flamingo, scarlet, pale, chick, heron, egret, stork, crane, ibis, spoonbill, pelican, shoebill); **turtle** (tortoise, giant, star, box, terrapin, snapper, softshell, sea, leatherback, hatchling); **platypus** (brown, river, golden, puggle, old, male, glowing); **eel** (spotted, green, dragon, ribbon, electric, garden, gulper, lamprey, oarfish, elver); **shrimp** (cleaner, mantis, glass, pistol, tiger, krill, boxer, harlequin, baby) |
| In the air | **eagle** (golden, seaeagle, harpy, falcon, hawk, osprey, kite, vulture, condor, secretary); **bat** (pipistrelle, flyingfox, vampire, longeared, tent, horseshoe, striped, painted, pup) |
| Small things | **beetle** (stag, rhino, ladybird, scarab, firefly, longhorn, weevil); **spider** (jumping, tarantula, widow, orbweaver, wolf, cellar); **snail** (garden, giant, grove, ramshorn, turret, racer, slug, seaslug, dancer); **mouse** (house, white, field, rat, hooded, hamster, dwarf, guinea, gerbil, chinchilla, capybara, pup); **bee** (honeybee, bumblebee, queen, drone, carpenter, wasp, hornet, jewel, hoverfly, housefly); **butterfly** (monarch, morpho, swallowtail, peacock, white, glasswing, tiger, luna, deathshead, caterpillar); **ant** (red, black, leafcutter, bullet, soldier, honeypot, queen, termite, mantis, orchid, grasshopper, cricket); **dragonfly** (emperor, darter, damselfly, demoiselle, chaser, golden, clubtail, skimmer, giant); **frog** (common, treefrog, dart, bumble, bullfrog, toad, horned, glass, froglet, golden); **scorpion** (desert, emperor, bark, red, whip, cave, baby, wasteland, night); **centipede** (garden, giant, bluelegs, house, millipede, woodlouse, pill, caterpillar, woolly, baby) |
| Long ago | **tyrant** (tyrant, raptor, horned, sailback, crested, runner, butter, duckbill, hatchling); **longneck** (longneck, whiptail, highshoulder, armoured, spined, dwarf, hatchling); **hornface** (threehorn, onehorn, spikefrill, twospike, plateback, clubtail, hatchling); **pterosaur** (longcrest, vanetail, tower, sailcrest, combtooth, fuzzface, keelbill, hatchling); **plesiosaur** (swanneck, bighead, bigeye, longtail, saltsnout, shellcracker, humpback, hatchling) |
| Out of stories | **dragon** (fire, forest, frost, storm, wyvern, eastern, swamp, bone, hatchling); **griffin** (golden, white, dark, hippogriff, lion, horse, sphinx, peacock, chick); **palejaw** (grown, yearling, lead, young); **gatebreaker** (grown, old, cow, calf) |
<!-- /animals -->

- **Breeds** are starting points as unlike each other as the real ones, close kin included: a zebra is a breed of the horse, an orca of the dolphin, a walrus of the seal. Every slider, option, pattern and colour can be set over them.
- **Clips** are made for the animal's own proportions, so feet do not slide on a dachshund or a giraffe. Every animal can stand, walk, run, rest, eat, call, be glad, hurt and dead; over those come its own ways: a cat pushes things off the table, an octopus opens a jar, a dragon lies on its hoard. `info(name)` gives a clip's length, its kind, whether it loops, its speed, and the loop a one-shot goes on `into`.
- **In a fight** those on four legs have attacks in three parts (`LungeReady`, `LungeHold` for as long as you like, `LungeStrike`), quick, heavy and, where a game would have them for a monster, big; they threaten, guard, step aside, flee, stagger, are knocked down and limp when they are hurt. `info(name).blow` says when an attack lands, with what and how far it gets ([notes](docs/ANIMALS.md#a-fight)).
- **Skinned or plucked**: `stripped: true` is a second look for one that somebody has worked on, on the same bones, so it lies as it lay. Four legs, bats and snakes are flesh from behind the head to the wrists and the hocks, birds bare skin, and head, feet and tail keep their coat. Its colours are `flesh`, `fat`, `sinew` and `plucked`; what swims, crawls or has arms stays as it is (`strippedAs(getSpecies('crab'))` is null).
- **In the water** y = 0 is the surface while an animal swims that also goes on land; fish, whales and jellyfish hang where you put them.
- **Things it wears** are measured on to the body: the same collar fits a mouse and an ox. Slots are `head`, `face`, `neck`, `body`, `back`, `feet` and `tail`; `wearFor('horse')` lists what fits one.
- **Places to hang things on**: `dog.anchors` has the places of a hat, a saddle, a mouth and the like, as nodes in the scene (a rider goes on `rider`).
- The **page** (`npm run dev`) has them all under **Animals**, and its search knows the breeds.

How one is made, and how to add your own, is in [docs/ANIMALS.md](docs/ANIMALS.md).

## Export to Blender, Unity, Godot, Unreal

On the page, open **Save and load** at the top right and press **Save the GLB**. From the command line:

```bash
npm run export -- Biker
```

```bash
npm run export -- my-hero.json hero.glb
```

```bash
npm run export -- --all
```

Every animation goes into the file unless you say which ones you want, by group or by name:

```bash
npm run export -- Knight --groups Basics,Move,Fight
```

```bash
npm run export -- Knight --clips Idle,Walk,Run,Jump
```

Add `--face` for a face that moves in the engine: expressions, eyes that look, lids and a mouth (see [A face that moves](#a-face-that-moves)):

```bash
npm run export -- Knight --face
```

In your own Node script, import the small polyfill first:

```ts
import 'flexoid/node';
import { Flexoid, exportGLB } from 'flexoid';
const glb = await exportGLB(new Flexoid({ parts: { top: 'hoodie' } }));
```

The file contains the T-pose mesh, the skeleton with a grip point in each hand and a carry point wherever the outfit keeps a thing, the clips as named animations (each with its `CLIP_INFO` entry as extras: how it travels, what the hands hold, its moments, what it sits on and where this body touches that, whether it reads over a gait, where it takes a thing from), the textures and, with `face: true`, the face shapes as morph targets. A fully geared character is 5–7 MB of mesh and textures (75k–130k triangles at the default detail, the heavy end being layered winter and armour outfits; `detail: 0.6` roughly halves that); all the clips add about 5 MB, a set of twenty or so about 1 MB. The page has the same choice under *Save and load*. The mesh is one skinned mesh per material: `body_skin`, `body_head` (the painted face), `body_ear`, `body_earIn` (the shaded bowl of the ear), `body_eye`, then `<slot>_<channel>` for every colour channel of every part worn. Bone names follow Unity's Humanoid convention, so the rig maps automatically in Unity and retargets cleanly elsewhere. Because every outfit shares the same skeleton, you can export several outfits and swap their meshes on one animated rig in your engine.

## For games: one mesh, one texture

A full character is dozens of meshes, each a draw call, and tens of thousands of triangles. Ask for a game build and the same config comes out as one skinned mesh with one texture, at one of four levels of detail:

```ts
const hero = new Flexoid(config, { game: { lod: 0 } });    // the full build, baked: for close-ups
const person = new Flexoid(config, { game: true });        // level 1: 8,000 triangles, a 1024 px atlas
const far = new Flexoid(config, { game: { lod: 2 } });     // 5,000 triangles, 512 px
const crowd = new Flexoid(config, { game: { lod: 3 } });   // 2,500 triangles, 256 px
scene.add(person.object);                                   // every level plays the same clips
```

| Level | For | Triangles | Texture | Bones | Differs from the full build in |
|---|---|---|---|---|---|
| 0 | close-ups, portraits, a character screen | no budget: 47,000–96,000 | 2048 px, and two of 256 px | 90 | 0.00% of the picture (0.04%) |
| 1, the default | the distance a game shows people at | 8,000 | 1024 px | 90 | 0.9% (2.8%) |
| 2 | further off, small screens | 5,000 | 512 px | 90 | 1.9% (4.7%) |
| 3 | a crowd | 2,500 | 256 px | 90 | 4.5% (9.7%) |

The last column is how the levels are graded: by what is lost, not by a count. Every preset is drawn from three sides as the full build and as the game build, ink lines on, the figure about 500 px tall, and the pixels whose colour is off by more than a quarter of its range are counted: the median of the 177 views, the worst of them in brackets. Levels 2 and 3 are judged closer up here than they are meant to be seen.

**Level 0 is the full build, baked.** It takes the character at its own `detail`, with every drawn line and the ink channel's seams and folds; leaves out the triangles that lie under another piece; and takes a row out of a surface only where that moves it by less than a fifth of a millimetre and leaves the painted shade as it was. No triangle count is aimed at: 10–40% of the full build's triangles go this way, nearly all of them out of sight. Every inked tile is in the atlas at the size the full build shows it (256 px a repeat) and the painted face at 1024 px. Two small textures beside the atlas say how rough and how metallic each spot is and what glows, so steel shines and lamps are lit as before. What is left of the difference: the face has no normal map.

**Levels 1 to 3 are made for distance.** They build the character at half detail and without drawn lines (the head starts as fine as the configuration's, and keeps its lids, its brows and the width of its eyes however far it is thinned); leave out every triangle that lies under another piece (skin under clothes, a shirt under a jacket; loose cloth such as skirts and cloaks hides nothing, since it swings away); thin the rest row by row to the budget, giving up triangles where bones bend the least and, at levels 1 and 2, where a stride, a crouch and a reach leave the surface as it was (so the skirt of a coat still covers the trousers in a run), keeping them longest on the face and on what is worn on it, and holding a hat, its band and the hair under it in their order; give each layer room over the coarser one under it (what a cover hides is tucked in, what lies on top is lifted); and pack the inked tiles, the face and the eyes into one atlas, shrunk to fit. They are one matte material: colours and the painted shading are in the vertex colours.

**A sword or a pistol the outfit keeps has triangles of its own** at levels 1 to 3 (`thing`): thinned with the rest, a thing a few centimetres across is the first to go, a crossguard down to a sliver and a scabbard to a spike. It is thinned by itself to its budget instead, and what sheathes it keeps its shape round it. At home it is still part of the one mesh, and its triangles come out of the figure's budget. Taken out with `f.thing(id)` it is one stiff mesh beside the figure's, in a copy of the figure's material (the same pictures), and `f.stats().game.things` counts its triangles; the figure keeps its whole budget then. Level 0 thins a thing as it does everything else, by what is lost.

At every level the result is one mesh, `game_opaque`, and a second, `game_glass`, only when something transparent is worn (a visor, a helmet bubble); with `face`, a third, `game_face`, is the face that moves, in a copy of the material on the same texture. (A copy, because three.js looks a material's program up again whenever the mesh before differed in having shapes: with one material for body and face that was at every draw. For the same reason each sort of mesh has a `customDepthMaterial` of its own for shadows.) To restyle a figure go through all of its meshes, not `game_opaque` alone. Each option of a level can be given on its own:

| Option | Level 1 | |
|---|---|---|
| `lod` | 1 | one of the four sets above; whatever else is given overrides it |
| `triangles` | 8000 | the budget for the whole figure; `0` for none (level 0) |
| `tolerance` | none | thin by what is lost instead of to a count: a row goes only while the surface moves less than this, in metres on a 1.75 m figure. Level 0 uses 0.0002; with 0.001 it has another 10–25% fewer triangles |
| `atlas` | 1024 | side of the texture in pixels: 256, 512, 1024 or 2048 |
| `bones` | `'all'` | `'few'` hangs ring and little fingers on the middle finger's bones and fingertips on the joint before: 72 bones to export instead of 90. For a file, or an engine that counts joints: a character drawn by the library has all its bones either way, so there `'few'` saves nothing and its fists do not close |
| `detail` | 0.5 | the detail the character is built at before thinning; level 0 takes the character's own |
| `lines` | `false` | `true` keeps drawn lines (seams, a plaid, stitches) as geometry, `'ink'` the ink channel as well (level 0) |
| `sharp` | `false` | the atlas of level 0: tiles at full size, with the roughness, metalness and glow textures |
| `face` | `false` | `true` gives the build the shapes of [a face that moves](#a-face-that-moves), on a second mesh, `game_face`, that is the face alone; using `expression` turns it on |
| `thing` | 400 | triangles for each [thing the outfit keeps](#things-kept-on-the-body): 400, 250 and 120 at levels 1 to 3; `0` for no budget of its own (level 0) |
| `smallest` | 0.004 | the smallest jewel that is still shown, in metres across: 0.004, 0.012 and 0.03 at levels 1 to 3, `0` for all of them (level 0). An earring reads as so big (a stud 9 mm, a hoop 21 mm, a drop 20 mm): under this it is left out whole, and otherwise it is kept as its plainest solid whatever else the budget takes (a stud 24 triangles an ear, a hoop 36 less what is inside the lobe, a drop 20). So studs are there at level 1, hoops and drops at level 2 as well, and none at level 3. The fingernails of a bare hand read as long as they are (19 mm cut short) and go the same way at level 3; a finger keeps its four corners where its width reads (22 mm), at levels 1 and 2, and is three-sided at level 3 |
| `hatch` | 1 | how strong the pen's hatching and the marks of wear are in the picture, 0 to 1. On light, plain cloth a few metres off they repeat and read as dirt: 0.3 keeps a trace, 0 leaves the cloth clean. Hair and fur keep theirs, and the shading in the vertex colours stays |
| `oneSurface` | `{}` | channels that are one surface with their part's `main`, by slot: `{ bottom: ['stripe'] }` draws no ink line round the stripes of pyjamas |
| `only` | `'all'` | `'arms'`: the two arms alone, for a first-person view ([below](#ones-own-arms)) |
| `channels` | `false` | `true` lists which vertices each colour is of, to change it without another bake ([below](#another-colour-without-another-bake)) |

Everything else is as before: the same config builds the same character every time, the bones keep their names, `setPart`, `setColor`, `setBody` and the four wear levels all work (a change bakes the whole character again: about 0.5 s, 0.7–1 s at level 0; with a worker, below, off the page's thread), and `InkRenderer` draws its lines between the pieces of the one mesh as it does between the meshes of the full build. The grip points, `hold`, gestures over a gait, a clip's moments and seat, and `PaintHold` are the same at every level. The levels are skinned to the same bones, so an engine can hang them on one skeleton and switch by distance; Flexoid builds one level per character and does not switch them itself.

Level 0 against the full build at its default detail, files without clips:

| | full: meshes | triangles | .glb | level 0: meshes | triangles | .glb | quantized |
|---|---|---|---|---|---|---|---|
| Astronaut | 42 | 75,020 | 4,630 KB | 2 | 64,694 | 2,968 KB | 2,638 KB |
| Salvager | 54 | 100,762 | 6,023 KB | 2 | 86,654 | 4,179 KB | 3,726 KB |
| Farmhand | 40 | 116,670 | 7,023 KB | 1 | 92,314 | 4,934 KB | 4,448 KB |
| Woodsman | 49 | 95,618 | 6,096 KB | 1 | 75,795 | 4,139 KB | 3,744 KB |

Level 1 against the full build at detail 0.6:

| | full: meshes | triangles | .glb | level 1: meshes | triangles | .glb | quantized |
|---|---|---|---|---|---|---|---|
| Astronaut | 42 | 39,299 | 3,204 KB | 2 | 7,988 | 560 KB | 501 KB |
| Salvager | 54 | 63,376 | 4,538 KB | 2 | 7,998 | 610 KB | 547 KB |
| Farmhand | 40 | 60,703 | 4,859 KB | 1 | 7,995 | 612 KB | 551 KB |
| Woodsman | 49 | 53,408 | 4,462 KB | 1 | 7,999 | 545 KB | 492 KB |

Quantized, the same four are 287–340 KB at level 2 and 159–207 KB at level 3. (The Salvager is the one of the four with a bust: the cloth over it is kept as fine at low detail as at full, or one layer shows through the next, so her full build loses less to a lower `detail` than the others.) Twenty clips add about 0.9 MB to a file (0.5 MB with `bones: 'few'`), unless they are shared (below). `npx tsx scripts/dev/game-report.ts --lod 0` prints these tables for any presets and level.

What levels 1 to 3 give up: drawn lines and anything finer than their triangles; metal's shine, a lamp's glow and the face's normal map; and at low budgets the holes of torn cloth can close and a contact shadow becomes a flat tone. What level 0 costs: as many triangles as a full build nearly, and a 2048 px texture for each character (22 MB on a graphics card with its mipmaps, uncompressed).

### One's own arms

What a player sees of themselves in a first-person game is a build of its own: `only: 'arms'` keeps the two arms as the outfit dresses them (sleeves, gloves, what is on the wrists), cut across the upper arm and closed there. It is one mesh on one 1024 px texture, at the density of a close-up (11,000 to 24,000 triangles; with `lod: 1` at most 8,000), and a whole character for everything else: the skeleton, the clips, `hold`, packs and workers are the figure's.

```ts
import { FirstPerson, Flexoid } from 'flexoid';

const arms = new Flexoid(config, { game: { only: 'arms' } });   // the same config as the figure the others see
const view = new FirstPerson(arms);
camera.add(view.object);
scene.add(camera);                                              // a camera's children are drawn only where it is in the scene

view.take(pack.make('carbine')!);                               // one of GUN_IDS, or null for empty hands
view.play('ViewRaise');
view.update(dt);                                                // every frame, in place of arms.update(dt)
```

`FirstPerson` keeps the point between the character's eyes (`arms.eyePoint()`) on the camera, moves the parts of the gun as the clip has them (the bolt with the shot, the magazine in the hand that takes it out), and in the sights lays the gun's sight line on the middle of the picture. Sway, bob and recoil are the game's to put on `view.object`: the clips have none, and the figure under them stands still.

| Clip | | Seconds |
| --- | --- | --- |
| `ViewIdle` | the gun ready at the hip; loops and does not move | |
| `ViewRaise`, `ViewLower` | up from under the picture; down out of it (`holds`) | 0.45, 0.35 |
| `ViewAim`, `ViewUnaim` | the eye behind the sights, and back; `ViewAim` holds there until something else plays | 0.22 |
| `ViewFire`, `ViewFireAim` | one round: the trigger and the bolt, `launch` at 0. For a burst play it again at the gun's own rate | 0.2 |
| `ViewRack`, `ViewRackAim` | the pump back (`reach` 0.21) and home (`stow` 0.4); on another gun, the handle that cocks it | 0.55 |
| `ViewReload` | a round left: `reach` 0.42 the hand on the magazine, `take` 0.5 it is out, `release` 0.95 let go under the picture, `take` 1.05 a new one, `stow` 1.56 it is home | 2.1 |
| `ViewReloadEmpty` | the same with the bolt back, then `reach` 1.98 the handle and `stow` 2.18 the bolt home | 2.75 |
| `ViewShellIn`, `ViewShell`, `ViewShellOut` | the pump gun turned over, one cartridge a loop (`stow` 0.56), and back | 0.4, 0.76, 0.4 |
| `ViewSprintIn`, `ViewSprint`, `ViewSprintOut` | the gun across the body on the run | 0.25, loop, 0.22 |
| `ViewMelee` | the butt across the picture; a pistol with the fist (`strike` 0.24) | 0.7 |
| `ViewThrow` | a grenade with the other hand, the gun low in its own: `take` 0.4, `reach` 0.72 the pin, `launch` 1.2 | 1.75 |
| `ViewInject` | an injector to the left forearm (`reach` 0.78, `release` 1.4); the gun is out of sight, so lower it first | 2.1 |
| `ViewPlant` | a charge pressed flat onto a door half a metre ahead (`VIEW_DOOR`): `reach` 0.8, `release` 1.02, `reach` 1.47 its switch; the gun is out of sight | 2.3 |

The moments come through `arms.onMark` as any clip's do. A thing beside the gun is given with the clip, and handed back where it was let go:

```ts
view.onLeave = (thing, at, clip) => { … };                      // at: its matrix in the scene; throw it, or leave it on the door
view.play('ViewThrow', { thing: pack.make('fraggrenade')! });
view.empty = true;                                              // the last round is gone: the bolt stays back until ViewReloadEmpty
```

The `View` clips are baked for the gun in the hands (`arms.armed('carbine')`, which `take` calls), so the hand is on that gun's own fore-end and magazine; each is baked once for each gun, as it is first played. A left-hander has all of it the other way round: make the gun with `mirror`. The eyes are 10 to 60 cm from the hands: give the camera a near plane of 0.02 or less, or draw the view in a pass of its own over a cleared depth buffer, which also keeps the gun out of the walls. `workGun(gun, CLIP_INFO[name].works, t, grip)` does the moving parts alone, for a game that plays the clips through a mixer of its own.

### Changing a game build without a stall

A bake is plain computation, so a worker can do it. Give the character one and nothing blocks the page:

```ts
const worker = new Worker(new URL('flexoid/worker', import.meta.url), { type: 'module' });
const hero = new Flexoid(config, { game: { lod: 0 }, worker });
scene.add(hero.object);          // the skeleton and the clips are there at once; the mesh is on its way
hero.play('Idle');
await hero.ready;                // what is shown is what is configured

hero.setPart('hat', 'wizard');   // returns at once; the build shown stays, skeleton and all, until the new one is in
hero.setBody({ height: 1.9 }).setPart('boots', 'tall');   // changes made together are one build
await hero.ready;
```

The page posts the configuration; the worker answers with the finished arrays, handed over without a copy; skeleton, mesh and the clip playing then change in one step, so the character is whole at every frame. In Chromium a hat swap at level 0 holds the page for 7 ms instead of 715 (6–8 ms instead of 590 at level 1), and the new build is in after 0.5–0.8 s. What is left on the page's thread is the browser's own upload of the new texture when it is first drawn.

- One worker serves any number of characters, one build at a time. While a character's build is being made, its further changes wait and go out as one.
- `ready` resolves when the character shown is the one configured, and rejects if its build failed. `stats()` and `exportGLB` see what is shown: await `ready` first.
- A worker knows the parts its own script registered. With parts of your own, make the worker's script yours: import them, then `serveBuilds(self)` (from `flexoid`), which is all `flexoid/worker` does.
- `localWorker()` is the same on the page's own thread, for Node, for tests and for pages that may not start workers: the build blocks, everything else behaves alike.
- `Flexoid.gameData(config, game)` is the bake as plain arrays with no scene made, and `gameMeshes(data)` the meshes of it, for a pipeline of your own.
- `Flexoid.maker(game)` is for somebody who is changed again and again: `maker.make(config)` gives each time what `gameData` would, byte for byte, and does not make again what is as it was. It keeps some megabytes for that until `maker.dispose()`. `maker.make(config, [1])` makes of its levels only the one at that place in the list, the one that is seen first, say.
- `character.setGameData(data)` makes a character on the screen the one of that build, without building: the clip, the gesture, the face and what is in the hands go on from the moment they are at.

The full build takes no worker; it changes in place, piece by piece.

### A character from a build made earlier

A build is plain arrays, so it can be made once (on a server, or the first time a person is seen) and kept:

```ts
import { Flexoid, packGame, unpackGame } from 'flexoid';

const data = Flexoid.gameData(config, { lod: 2, face: true }, undefined, 'all');   // 'all': every kept thing an object of its own
const bytes = packGame(data);                            // one Uint8Array to keep or send

// later, anywhere
const hero = Flexoid.fromGameData(unpackGame(bytes));    // nothing is built
scene.add(hero.object);
hero.play('Walk');
```

It is a whole character: skeleton, clips, face, carry points and its things, and `setPart` and the rest, which build as always from then on (in a worker with `fromGameData(data, { worker })`). The build says what it was made from (`data.source`: the configuration, the options, which things are out); `new Flexoid(config, { game, data })` is the same with the configuration given, and refuses a build of another body. In Node the twelve people of a test village take 1.1 s each to build at level 2 and 2 ms each from their bytes (1.3 s and 2.3 ms at level 1).

- The block is as big as its arrays, nearly all of it texture: 1.4 MB at level 2 with a face, 0.5 MB at level 3, 4.7 MB at level 1. Nothing in it is compressed, so `unpackGame` copies nothing (the arrays are views into the block) and a transport's own gzip takes it to 183 kB, 97 kB and 333 kB.
- Make the build with `'all'` (or the list of carry points whose things will be drawn): a thing that is taken out of a build made without it builds the character again at that moment.
- The clips are not in it unless they are asked for; they are baked as they are first played, or taken from another (`clipsFrom`, below). A fifth argument names clips to keep with the build as this character plays them: `Flexoid.gameData(config, game, undefined, 'all', ['Sit', 'Write'])`. A character made from it has those as they were kept and bakes nothing for them (a bake is 9 to 13 ms each on a handheld), and everybody made of one build plays the same clips, which are there once. A clip that is played with `mirror` is another one: `{ clip: 'Point', mirror: true }` in the list keeps it. It is for the clips that stay a body's own even where clips are shared: one that sits, one that takes a thing from where the outfit keeps it, one done at a table. A clip is 16 kB in the block, 8 kB through gzip. They are its own for as long as it has the body and the carry points they were baked for: after a change to either it bakes again. `character.clipData(names)` gives the same arrays for any character (`data.clips`), and `clipOf` makes a clip of one.

#### A crowd of one build

Several characters of one build can share its geometry, its materials and its pictures:

```ts
const data = unpackGame(bytes);
const crowd = Array.from({ length: 26 }, () => Flexoid.fromGameData(data, { share: true }));
```

Each has a skeleton, clips, a face and things of its own; what is on the graphics card is there once. `dispose` gives back what is lent, and only the last to go frees it. One that is changed (`setPart`, `setColor`) builds meshes of its own and leaves the others alone. Whatever is done to a material by hand is done to all of them. What you put in place of a lent geometry (a copy in other colours, below) goes with the figure, and what was lent is given back all the same. The levels of a build made with several are shared as well. `share` is about the same `data` object: unpack a file once, not once a figure.

#### Another colour without another bake

A game that colours a sash or a cap by player asks for the lists: `Flexoid.gameData(config, { lod: 1, channels: true })`. `data.opaque.channels` then has an entry a colour (`{ neck_main: { at: [first, count, …], color, grey }, … }`; `body_skin` and `hair_main` are there like any other), and `tintGame` gives the colours of the build with some of them changed:

```ts
const red = tintGame(data.opaque!, { neck_main: '#c02020' });            // a new array; the build is left as it was
const mesh = figure.object.getObjectByName('game_opaque') as SkinnedMesh;
mesh.geometry = mesh.geometry.clone();                                   // where it is shared with others
mesh.geometry.setAttribute('color', new BufferAttribute(red, 3, true));
```

It is what a bake in that colour would have (within a hundredth of a per cent on the pyjamas it was measured on), shading, wear and all. A face (`data.face`) and a thing have lists of their own.

#### The light door: a game that only shows builds

A game whose builds are made beforehand, by a script or a tool of its own, never makes a hat in the browser. `flexoid/play` is the way in for such a game: the figure of a build with all it does, and none of what makes one (the wardrobe, the props, the bake, the library's clips).

```ts
import { InkRenderer, PlayFigure, unpackGame } from 'flexoid/play';

const figure = PlayFigure.fromGameData(unpackGame(bytes), { share: true });
scene.add(figure.object);
figure.bones.Head.rotation.y = 0.4;     // a motion of your own on the bones …
figure.play('Walk');                    // … or a clip that was kept with the build, or an AnimationClip of yours
figure.expression.face = 'grin';
figure.hold(sword, 'R');
figure.update(dt);                      // every frame, after the bones are turned
```

What such a game's script has of Flexoid is then 203 kB minified (63 kB through gzip) where through `flexoid` it is 3.3 MB (849 kB), three.js not counted. `PlayFigure` and `Flexoid` stand on the same class (`Figure`, `src/figure.ts`), so this is not a second, simpler figure: bones, `skeleton`, `mixer`, `grips` and `hold` with all that goes with it, `carry`, `thing` and `stow`, `expression`, `express` and `bearing`, `levels` and `setLevel`, `stats` and `dispose` are the same code. `import { PlayFigure as Flexoid } from 'flexoid/play'` is all that changes for a game that calls `fromGameData` and these.

- It is not changed: there is no `setPart`, `setColor` or `setBody`. Another colour is `tintGame`, which is there.
- What the build was made without, it does not have. For a face that moves make the build with `face: true`, for a sword that is drawn with `'all'` things out, for clips of the library's name them: `Flexoid.gameData(config, { lod: 2, face: true }, undefined, 'all', ['Walk', 'DrawSword'])`. They play as they do for a `Flexoid`: crossed over, their moments told (`onMark`), the sword drawn and put away, their face worn. There is no `gesture`, `mix` or `Locomotion` here.
- `hold` closes the hand on a thing by its thickness, or as the thing says (`userData.handling`). The library's props are not known by name: where one is held some other way than in the fist, say so (`{ fingers: 'pinch' }`, `{ hangs: true }`).
- Also there: `gameMeshes`, `tintGame`, `InkRenderer`, `PaintHold`, `Hologram`, `styleScene`, `cullFigure`, `Expression`, `BONE_NAMES`, `FACE_NAMES`, `EXPRESSIONS`, `CARRY_IDS`. A page may use both doors: they share what they have in common.

### Several levels on one skeleton

A game that shows a person near and far wants the levels on one skeleton, so the pose, the clip and what is in the hands carry over when the mesh changes. `game` as a list of options is that: one build for each, in one block, and one character that shows any of them.

```ts
const levels = [1, 2, 3].map((lod) => ({ lod, face: true }));
const data = Flexoid.gameData(config, levels, undefined, 'all');   // the first, with the others on it (data.further)
const bytes = packGame(data);                                      // all of them in the one block

const person = Flexoid.fromGameData(unpackGame(bytes));            // the first level shown; nothing is built
person.levels;                                                     // the options of each, filled in
person.setLevel(2);                                                // the third, by distance: every frame if need be
```

`setLevel(i)` changes the meshes and nothing else. The skeleton is the same object, so the clip goes on from the frame it is at, a hand keeps what it holds, and the face wears what it wore; the things the outfit keeps are those of the new level wherever they are, in the scabbard or in a hand. A level that came with the build, or was shown before, is there at once: its meshes and its texture stay on the card, and a change takes 10 to 25 µs in Node (the first change to a level makes its meshes, a millisecond or two, and the card takes its texture at the next frame). `new Flexoid(config, { game: levels })` is the same without a kept build: the first level is built, each other when it is first shown.

- Each level is the very build it would be alone, with its own texture: a block of levels 2 and 3 is 2.0 MB (0.3 MB through gzip), of levels 1 to 3 6.8 MB (0.7 MB).
- A change to the character (`setPart`, a colour, a thing taken out that the builds were made without) builds the level shown again and forgets the others, which are built when they are next shown. With a worker the level shown stays until the one asked for arrives; `ready` tells when.
- Every level is skinned to the one skeleton with the same bind pose. Files are another matter: `exportGLB` writes the level shown, and a quantized file folds the box of its own mesh into its inverse bind matrices, so three such files do not share them (their joints, names and rest pose are the same).
- A `PaintHold` holds the materials it was given: add the character again after the first change to a level (what is held stays held).

### Smaller files

`exportGLB(character, options)` writes any build, full or game, and can make the file smaller:

| Option | |
|---|---|
| `quantize: true` | positions, normals and skin weights as 16-bit integers, joints as bytes: about two thirds of the geometry, nothing to see. The file then requires `KHR_mesh_quantization` (three.js, Babylon, Godot, Unity glTFast and Blender read it). |
| `merge: true` | full build only: one mesh per material instead of one per colour channel, the colours moved into the vertices; 40–55 meshes become 12–14. Channels can no longer be recoloured one by one in what loads the file. |
| `faceResolution: 256` | full build only: the painted face scaled down (it is 1024 px, and with its normal map between 1 and 1.6 MB of a file) |
| `faceNormalMap: false` | full build only: no normal map on the face |
| `bones: 'used'` | leaves out finger bones nothing hangs on (the default for a game build with `bones: 'few'`) |
| `sparse: false` | the face shapes written for every vertex of their mesh instead of only for those they move, for a loader that cannot read sparse accessors |
| `inkIds: false` | a game build or a merged one without the surface number `InkRenderer` reads (`_INKID`, four bytes a vertex): 5–8% of the file, for a renderer that draws no lines between pieces |

A full Salvager goes from 3.9 MB to 2.1 MB with the first four. From the command line:

```bash
npm run export -- Knight --game
```

```bash
npm run export -- Knight --lod 0 --quantize
```

```bash
npm run export -- Knight --lod 2 --quantize --clips Idle,Walk,Run
```

```bash
npm run export -- Knight --merge --quantize --face-resolution 256 --no-face-normal
```

Served gzipped, these files are about half their size again.

### One set of clips for everybody

Clips are baked per skeleton, and the skeleton follows the body sliders. To keep the clips out of every person's file, export them once and fit them to each body when it loads:

```ts
import { exportClips, exportGLB, fitClip, Flexoid } from 'flexoid';

// once, when the assets are made
const ref = new Flexoid({}, { game: { bones: 'few' } });
const clipsFile = await exportClips(ref, { animations: ['Idle', 'Walk', 'Run', 'Sit'] });   // skeleton and clips, no mesh
const personFile = await exportGLB(new Flexoid(config, { game: { bones: 'few' } }), { animations: 'none', quantize: true });

// in the game, with three's GLTFLoader
const clips = await loader.loadAsync('clips.glb');
const person = await loader.loadAsync('person.glb');
const from = clips.scene.getObjectByName('Root').userData.flexoid;      // the stance each file carries
const to = person.scene.getObjectByName('Root').userData.flexoid;
const mixer = new THREE.AnimationMixer(person.scene);
mixer.clipAction(fitClip(clips.animations[1], from, to)).play();
```

```bash
npm run export -- Knight clips.glb --clips-only --few-bones --groups Basics,Move
```

Bodies whose `stance.skeleton` is the same share clips as they are; `fitClip` hands the clip back untouched. For any other body it moves the hips track to the new leg length and solves both legs again from where the feet were put down, so feet land on the floor as they do in a clip baked for that body (within 3 mm on every body tried, where the clip as it is leaves them centimetres off, twenty and more on a much shorter or taller body). Height and head size alone change nothing else: those bodies are exact. What is left is in the arms: a hand sent to a spot on the body (on the hips, to the mouth) misses by 1 to 5 cm when shoulders or arm length differ from the body the clips were baked on, more at the ends of the sliders. Characters that need that exact keep their own clips.

Live characters share in the same way. `b.clipsFrom(a)` has `b` take every clip it can from `a`, fitted to its own body: another `Flexoid`, or anything with a `stance` and a `getClip(name, mirror)`, which a loaded clips file is in three lines:

```ts
const set = new Map(clips.animations.map((c) => [c.name, c]));
const shared = { stance: clips.scene.getObjectByName('Root')!.userData.flexoid, getClip: (name: string, mirror: boolean) => (mirror ? null : set.get(name)) };
for (const person of people) person.clipsFrom(shared);   // what the set has not got, each bakes for itself
```

A fitted clip takes a third of a millisecond where a bake takes 7 ms on average (in Node on a desktop: `Idle` 30, `Walk` 9, `Run` 3; all 177 clips 0.9 to 1.6 s when that was measured), and its tracks but for the hips and the legs are the very arrays of the one it came from. What only a character's own body and outfit can say it still bakes: the clips that sit (where it sits is measured on its own thighs), the ones that take a thing from where the outfit keeps it, the gaits of one with something hanging at a hip, which swings, and the ones done at a thing of its own size or with one in the hands (`world`, `sized`: the pot is as high for a small cook as for a tall one and a spade as long, so the arms cannot be another's). The back, the pace and the arms are the other's, as with a file. `clipsFrom(null)` gives it its own clips again; a clip that plays goes on through either change.

Export every person the same way (all with `bones: 'few'`, or none) so the files have the same bones as the clips. The grip points are in both files, and the tracks that turn a tool in the hand come with the clips. A fitted clip keeps what it says of itself (`userData`: its moments, hands, seat and gesture) except `contacts`, which are measured on one body: take those from `flexoid.contacts(name)` when each person's file is made.

## In C++, with Vulkan

A game without JavaScript gets the same people from C++: `native/` holds the library written in C++ as well, the same but for the last bit of a few numbers where the system's `pow` rounds another way, and a renderer for Vulkan 1.1 that asks for no extension, no window and no engine.

```cpp
const auto person = flexoid::make(*flexoid::preset("Knight"));   // seconds: on a thread of its own
auto figure = flexoid::Figure::make(person->kept);
flexoid::View people(gpu, stage, target);
const auto there = people.stand(people.add(std::move(*person)), flex::stood({2, 0, -5}, 0.6f));
figure->play("Walk");
// each frame: figure->update(dt); people.pose(there, *figure->pose()); people.prepare(cmd); … people.draw(cmd);
```

`add_subdirectory(flexoid/native)` and `target_link_libraries(game PRIVATE flexoid_vulkan)` in a game's CMake file are all it takes: a compiler with C++20, and no Node. What there is of it and what is not yet, the qualities and what a frame is made of are in [docs/NATIVE.md](docs/NATIVE.md).

## Make your own parts

A part is a function that draws into named colour channels. The body is described by "tubes" (torso, head, arms, hands, legs, feet); clothes are shells offset from those tubes, so they inherit the body's shape and skin weights and never poke through:

```ts
import { registerPart, LAYER } from 'flexoid';

registerPart({
  id: 'legwarmers',
  slot: 'boots',
  label: 'Leg warmers',
  channels: { main: { label: 'Wool', color: '#7d3b2c', kind: 'knit' } },
  build(c) {
    c.sides((side) => {
      const leg = c.tube('leg', side);
      c.loft('main', leg, { from: leg.m('calf', -0.04), to: leg.m('ankle'), offset: LAYER.boot, lipStart: 0.004, lipEnd: 0.004 });
    });
  },
});
```

Cloth drawn with `c.loft` over the body, with a `lipStart` / `lipEnd` on its free edges, wears out by itself in the `top`, `bottom` and `cape` slots (pass `tear: true` to opt in elsewhere, `tear: false` or `c.whole()` to stay in one piece, `c.keepHem('torso')` when the hem is a seam something else hangs from). For touches of your own there are `c.condition` (0–3), `c.ragged`, `c.torn` and `c.rand(n)`, a number that is fixed per part: skip the cuffs when ragged, crack the lens when torn.

Besides `loft` there are `sweep` (straps, cords, horns), `sheet`, `lathe`, `ball`, `box` and `cyl` for free-standing shapes, each taking a bone (or a weight function) to follow. `kind` picks the material look: `cloth`, `camo` (cloth printed in three tones of its colour), `stripe` (cloth hooped in its colour and a dark band), `check` (wool woven in a check of its colour and darker bands), `braid` (tablet-woven braid: a row of lozenges in a darker shade of its colour), `denim`, `knit`, `felt`, `straw`, `leather`, `rubber`, `metal`, `mail`, `skin`, `hair`, `fur`, `glass`, `plastic`, `eye`, `glow`. Give a part `themes: ['scifi']` to file it under a world (or register a whole file's worth with `const registerPart = themed('scifi')`), and `tags` so other parts can make room for it: `sleeves` / `thicksleeves` / `halfsleeves` on tops, `tall` on boots, `cuffed` on gloves, `bulky` / `trousers` / `short` / `full` on bottoms, `armor`, `skirted`, `open`, `onepiece` on the top and the legs of a suit that share an id, `apron`, `weapon`. `about` (a sentence), `walks` (who wears it) and `frame` (where it is mostly worn on one) are what the catalogue and the random generators go by. Have a look at `src/parts/` for the built-in catalogue; `historic.ts`, `modern.ts` and `scifi.ts` hold the themed sets and `everyday.ts` working dress and the everyday presets.

## Project layout

```
src/core      tubes, mesh builder, skeleton, body parameters, rig
src/body      body, sculpted head, face and eye textures
src/parts     the part catalogue (one file per slot family, plus historic.ts, modern.ts, scifi.ts, everyday.ts), wear and tear (tear.ts)
src/anim      pose controls, leg and arm IK, the clips (clips.ts, story.ts, moves.ts, social.ts, combat.ts), cape solver, fitting a clip to another body (fit.ts)
src/game      the game build: what is hidden (hidden.ts), thinning to a budget (simplify.ts), atlas and welding (bake.ts), a build that is made and its meshes (data.ts), builds for another thread (serve.ts)
src/animals   animals: the class, how a body, a coat and a pose are made, a file for each species, what any of them can wear
src/          Flexoid class and what it stands on (figure.ts), the light door (play.ts), materials, inked textures, ink renderer, the paint under a game's light (paint.ts), figures shown as holograms (hologram.ts), export, presets, random, ages and builds (person.ts), the catalogue as data (catalogue.ts), things in hands (hold.ts) and the props that come with the library (props.ts), the moving face (expression.ts) and what each clip asks of it (anim/face.ts), the build worker's script (worker.ts)
native/       the library in C++, file for file (src/), what a game sees of it (include/flexoid.h) and a renderer for Vulkan (vulkan/), for games without JavaScript
demo/         the page over everything the library has (preview.html, demo/preview), the contact-sheet page and its test props
android/      the app round the page: a WebView, the pad, and fetching the latest build
scripts/      command-line export, contact sheets (shot.cjs), dev helpers (scripts/dev)
tests/        catalogue, animation, live changes, game build, worker and export checks
docs/         notes for working on the code
```

To change or extend Flexoid, start with the notes in `docs/`: [architecture](docs/ARCHITECTURE.md), [writing parts](docs/PARTS.md), [wear and tear](docs/WEAR.md), [animation](docs/ANIMATION.md), [animals](docs/ANIMALS.md), [development workflow](docs/DEVELOPMENT.md) and [status and known weak spots](docs/STATUS.md).

```bash
npm run test:touched
```

runs the tests of what has changed since the last commit;

```bash
npm test
```

runs those of the whole suite that have not passed yet as things are now (everything anew is 6 to 9 minutes on 24 cores, a changed clip under two).

```bash
npm run typecheck
```

## Limits worth knowing

- Everything is generated by code: the look is a stylised comic one (or, with [`style`](#style-from-real-to-drawn), a game character's realism), not hand-painted concept art, and the hatching is procedural: patches of pen strokes spread over a material, not placed where the shadows fall.
- The painted shading is baked for the rest pose: a contact shadow under a raised arm stays where it was painted. It is subtle enough not to read as wrong, and it is what gives the flat-lit look its depth.
- Painting a face takes a moment (about two seconds at the default 1024 px). An editor can build with `new Flexoid(config, { faceResolution: 384 })` and call `await f.refineFace(1024)` once the sliders stop, as the page does; the fine texture is painted in slices between frames.
- Wear is built in, not a slider: changing a piece's condition draws it again. Torn cloth is cut along the mesh, so a rip is as fine as the mesh is (raise `detail` for close-ups), holes sit in fixed places per garment, and skirts and cloaks fray at the hem but get no holes.
- Ink outlines are drawn by `InkRenderer` at render time and do not travel inside the GLB.
- The colours are painted for flat, strong light and Neutral tone mapping. Under a hard sun and a filmic tone mapping they wash out and go grey unless the figures are given to a `PaintHold`, which is three.js only (see [In a game's own light](#in-a-games-own-light)).
- The face moves by 22 shapes on the head (`expression`), a few of them for one side alone: no visemes, a tongue that lies still, and the head does not follow the eyes. The cut of the mouth and the brows is still chosen at build time (`face`).
- Levels 1 to 3 of the game build are for the distance games show people at: no drawn lines, one matte material, and coarser shapes the lower the level. A close-up wants level 0 or the full build, and level 0 is nearly as heavy as the full build in everything but draw calls.
- Capes are driven by baked bone motion, not live cloth simulation; in an engine you can replace the four `Cape` bones' animation with physics.
