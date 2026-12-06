# Where things stand

A map of what exists, what is known to be weak, and what has not been built. Written in December 2026; when this file and the code disagree, the code is right and this file wants an edit.

## What exists

- **Body**: 30 sliders (build, proportions, posture, and 14 for the shape of the face), continuous skin from torso to limbs, jointed fingers and toes, surface anatomy on bare skin (chest plates, a six-pack and drawn arm muscle on a flat chest; on a body with a bust two rounded forms, a plain stomach and fainter arms), a sculpted head with a painted face (mouth, brows, eyes, lashes, stubble, lines; softer the narrower the jaw) and painted eyes.
- **People**: `age` (child, adult, elder), `build` (slight, average, athletic, heavy, heroic), `frame` (masculine, feminine) and `features` (ten kinds of face: even, square, long, round, heart, hawk, broad, fine, heavy, lean) on a config set where the sliders, the face lines and an elder's hair colour start (`src/person.ts`); explicit values win, and a config without them builds what it always did. An elder's bent back is the `stoop` slider: posture, applied by the solver to every clip but the T-pose.
- **Parts**: 271 in 19 slots – hair 12, facial hair 5, hats 34, glasses 12, masks 12, tops 32, bottoms 20, boots 19, gloves 13, capes 6, neckwear 15, shoulders 8, back 20, belts 9, hip 17, harnesses 12, arm gear 12, leg gear 9, mends 4. Four worlds (`historic`, `modern`, `scifi`, `wasteland`); parts without a theme go anywhere, and everyday things are filed under every world they turn up in (`ALSO` in `themes.ts`).
- **Wear**: four levels on every part; tearing on tops, bottoms and capes.
- **Colour**: every channel recolourable; `recolor(config, seed)` gives a coherent colourway; skin, hair, eye and mouth palette.
- **Presets**: 59, filed under four worlds (`PRESET_GROUPS`); 17 of them are ordinary people (`EVERYDAY_PRESETS`: a miller, a medic, a shopkeeper, a child, a pensioner …) with their walk of life and a line each. `randomConfig(seed, { theme })` dresses any body in anything; with a `walk` (or an age, build, frame or features) it draws one of the ordinary people of that world (`randomPerson`). Every preset and every character drawn at random has a face of its own.
- **The catalogue as data**: every part says what it is and who would wear it (`about`, `walks`, `frame`); `describeCatalogue(theme)` and `catalogueText(theme)` hand the whole catalogue to a tool or a language model, `configSchema(theme)` is a strict-format JSON Schema for its answer, and `validateConfig(config, theme)` repairs a config and lists what it changed, including parts that cannot be worn together (`CLASHES`).
- **Animation**: 145 baked clips in nine groups (plus the T-pose), cape motion baked in. `Idle` is a hero's stance; `Stand`, `StandEasy` and `HandsClasped` are the quiet ones for people who only stand about, with the weight on both legs, on the left one (`Idle` has it on the right) and with the hands together.
- **Things in hands**: a grip point in each hand (`f.grips`, `LeftGrip` / `RightGrip` in the file) with a documented frame, `hold` / `release` with the fingers closed round the thing, `CLIP_INFO[name].hands` for what each clip holds and how, and a grip track in the clips drawn for a tool so that it points where the work is (`src/hold.ts`). Props themselves are the game's.
- **Things kept on the body**: carry points, empty nodes on bones like the grip points and with the same frame, where the outfit keeps a thing (`f.carry`, `LeftHipCarry` … in the file, a part's `keeps` in the catalogue): a sword at the left hip, a dagger or a pistol at the right, a pistol on the thigh, a long blade across the back. The thing is part of the costume until `f.thing(id)` makes it an object of its own in the held-thing frame, the carrier drawn empty; `filled: false` wears a carrier empty. Six clips take a thing and put it back (`DrawSword` / `SheatheSword`, `DrawPistol` / `HolsterPistol`, `DrawBack` / `SheatheBack`), baked for the character so that the hand closes on the handle on every body, with `take` and `stow` marks at which the thing changes between body and hand, and the blade kept threaded through its scabbard's mouth on the way. `leftHanded` wears what is kept on the other side and plays every handed clip mirrored (`src/carry.ts`, `src/anim/handle.ts`). The hip scabbard hangs on a helper bone (`LeftHipGear`, one of the seven `HELPER_BONES`) and the other hand lays it level for the draw and the sheathe, so the blade leaves and comes home at the height of the hip; sheathing has a way home of its own, the point lowered in front and brought back to the mouth, and the front of an open coat is held back off the scabbard for both. A `canteen`, a `radio` and a `flashlight` are kept things as well (`hipR`, `hipL`, `hipL`, rigid on the hip's helper bone, their strap, clip and ring left on the belt): `BeltTake` lifts one off with the hand of its side and `BeltPut` hangs it back, and what hangs at a hip, the scabbard too, swings a little in every gait (`hipSwing`).
- **Pockets, pouches and bags**: carry points with nothing of their own in them (`holds: 'item'`, `inside: true`) on 24 parts: front and back trouser pockets, breast pockets, the inside of a jacket, a coat or a suit, belt pouches, the messenger bag, the side pockets of the backpack. The point is where the hand has the thing while it is in, turned as the hand lies there, and the way out runs along the hand; over a breast pocket, a small pouch on the front of the belt and the open pocket on the front end of the bag the hand lies palm down with its fingers hooked in, and the way out is up and away from the body (`src/parts/pockets.ts`). Seven pairs of clips go into them and come out with the thing (`PocketTake` / `PocketPut`, `BackPocket…`, `BreastPocket…`, `CoatPocket…`, `Pouch…`, `Bag…`, `Pack…`), every take ending in `HoldItem` and every put starting there, with the same `reach`, `take`, `stow` and `release` marks as a draw; the hand is on the place to a millimetre on six bodies and over a walk and a run. `f.stow` hides what goes into one and `hold` shows it. A thing that fills the hand lies on open fingers; one that says it is small (`userData.pinch`, or `hold(…, { fingers: 'pinch' })`) is between thumb and forefinger. A place on one side only is gone into with the hand of that side, and what follows goes with the hand that has the thing. In every take and put, and in the pistol draw, the body makes room: the weight goes onto the other foot ahead of the hand and back past the middle after it, the knees give, the trunk bows and leans for a place low at the hip with the eyes there ahead of the hand, the arm with nothing to do swings against the trunk, and the hand that takes a pistol's other side waits before the chest. Laid over a gait only the trunk and the arms of that are played, as before.
- **Moments**: `CLIP_INFO[name].marks` on 82 clips: footfalls, leaps and landings, the blow or the tool landing, the missile away, the blow taken, the hand on the thing and off it, each with its time and the bone that does it. In the baked clip's `userData` and the file's extras; `f.onMark` hears them live and `marksPassed` reads them for a game's own mixer.
- **Somewhere to sit**: `CLIP_INFO[name].seat` on `Sit`, `Drive`, `Ride` and `SitGround` says what the clip sits on (a chair, the ground, a saddle; a wheel in the hands), and `f.contacts(name)` gives, for the body at hand, the top of the seat, how deep it may be and where the back is, the soles of both feet (pedal and stirrups), both grips, the wheel's middle and radius, the saddle's bounce and girth (`src/anim/contact.ts`). In the baked clip's `userData` and the file's extras.
- **Gestures over a gait**: `f.gesture(name)` lays a clip's arms and head over whatever plays, fading in and out, a one-shot letting go by itself; `CLIP_INFO[name].gesture` marks 57 clips for it with the part each gives (the right arm, both, the head alone, or all above the hips for a draw). `Gestures` does the same on any mixer for a loaded file, `upperBody` / `lowerBody` split a clip for engines that mask by clip (`src/anim/layer.ts`).
- **A face that moves**: two morph targets laid over the head on first use of `f.expression` (or `exportGLB(f, { face: true })`), `mouthOpen` and `blink`; beards, chin straps and cloth masks ride the jaw; `Expression` talks, blinks and takes values by hand, on a Flexoid or on a loaded file (`src/expression.ts`). Built without them, a character is byte for byte what it was. A game build carries them on its one mesh at every level (`game: { face: true }`, or the first use of `expression`), and a `.glb` lists only the vertices they move, 1–20 KB.
- **Look**: inked textures per material at four wear levels, painted shading and contact shadows in vertex colours, `InkRenderer` outlines. Over a whole game scene the outlines leave out what is see-through (blob shadows, decals, beams, glass) and what is no mesh (sprites, particles, lines) by themselves, follow the cut of an `alphaTest` card, and take `userData.noInk` on a level's root for everything in it (`inkRole`, `inkRoles`). For a game that lights with a hard sun and a filmic tone mapping, `PaintHold` pulls the light on a figure's materials towards the level the paint was made for, cuts the highlight of what is matte and makes up for ACES, at run time and only on what it is given (`src/paint.ts`).
- **Export**: GLB/glTF with skeleton, grip points, skins, materials, textures and chosen clips, each clip with its `CLIP_INFO` entry as extras, and the face shapes on request; works in Node. Options for smaller files: meshes merged by material, quantized geometry, a smaller face, no face normal map, unused finger bones left out.
- **Game build**: `new Flexoid(config, { game })` gives one skinned mesh (two with glass) with one atlas texture, hidden surfaces removed, at four levels of detail (`lod`). Level 0 is the full build baked whole (44,000–80,000 triangles, a 2048 px atlas with roughness, metalness and glow beside it) and differs from the full build in 0.05% of the picture at worst; levels 1 to 3 are 8,000, 5,000 and 2,500 triangles, and all 59 presets land on those budgets, with the face shapes and without. `InkRenderer` draws its lines between the pieces of the one mesh.
- **Shared clips**: `exportClips` writes skeleton and clips without a mesh; `fitClip` carries a clip to a body of other proportions and plants the feet again.
- **Live changes**: a change to a full build draws again only the pieces it touches (a hat 20–50 ms, a coat 0.3 s, where a whole build is 0.3 s) and leaves the skeleton and the running clip alone. A game build can be made in a worker (`{ game, worker }`, `flexoid/worker`): the page is held for a few milliseconds instead of 0.5–1 s, and the build shown stays until the new one is in.
- **Workshop**: the customizer in `demo/`, showing the full build or any level of the game build.
- **Tests**: 176, all passing at the last full run.

## Known weak spots

None of these break a build; they are things a close look will find.

### Body and shared code

- A small lump of skin at the nape shows in back views of some bodies.
- The features sit at the same heights on every head (hats, glasses, masks, beards and the face shapes rely on it), so no face has a longer nose, a higher mouth or a lower brow than another, and a child's eyes are not lower in its head. Faces differ in outline, in the size and shape of each feature and in how they are drawn. The softness of a face comes from the `jaw` slider and from full cheeks, so a narrow-jawed man gets the fuller lips and lighter brow too.
- A child's light eyes read pale at a distance: the opening is large and the iris, though drawn larger for it, is a light colour on white.
- The brow casts a real shadow over the eyes when the character receives shadows. The hollow between the eyes was flattened so that it does not join into a band across the nose, on a snub nose most of all; under a low shadow-map resolution it can still blotch.
- How closely cloth follows the bust goes by four tags on the top (`bustSpan`), not by the garment: a stiff leather jacket and a soft cardigan are both `outer`. What is worn under or over the top (a vest, a harness, a cape's clasp) takes the top's span. Clips do not know the body's girth, so a guard arm can touch a full bust, as it can a large belly.
- Where a sleeve meets the body in front of the armpit, the painted contact shadow leaves a dark smudge on some tops (tee, shirt, hoodie), on every body.
- `skirt()` lets wide trousers poke through in `Idle` unless the garment passes `clear`, and its thigh clamp fades out near the hip: a thigh that is lifted shows as a slit at the crease of the hip, soonest over thick trousers. The hip-length skirts (`HIP_LENGTH`: tunic, gambeson, hauberk, short robe) start the clamp higher and are clear of it standing and walking; coats, robes and the plate fauld are as they were. Those four were looked at over every bottom, on seven bodies and through strides, sits and kneels; in the deepest part of `Bow` a speck of the trouser seat still shows at the back, and under a tunic the loincloth's toggle and cord ends show at the waist, as they did before.
- Under a top with a skirt, trousers leave their hip and seat pockets undrawn (the places for a hand stay), and overalls are plain trousers there: no bib, no straps, except under an open front (`coat`, `labcoat`), which shows the bib over the coat's shirt. Before, the seat pockets came through the back of a lab coat and a robe, and the bib stood on a tunic and a dress without its straps. The robe keeps its back with the hips over the seat and blouses 5 mm below the sash; sitting in it, a sliver of the trousers still shows at the side of the hip.
- `topLayer()` does not know about the extra thickness of layered tops; gear over a jacket-over-shirt can touch it.
- Trouser `buckle()` pokes through tops on large bellies.
- Soles never lift the foot: heels show the bare foot from below, and thick soles sink into the floor plane rather than raise the figure.
- Hip items are rigid on the hips: a hanging hand can pass through a holster, and nothing swings.
- Painted contact shadows are baked for the rest pose.
- What is kept between changes is decided per slot and by the part asked about, not by the answer: a belt that asked whether the top has thick sleeves is drawn again for any other top. And the contact shadows are laid again over the whole figure at every change, about 20 ms of a small one.

### Standing about

- The quiet stands hang the arms by angle, close to the body, and bring clasped hands to one spot in front of the hips, the same for every body. They were looked at on slight, heavy, child and chibi bodies and over coats, robes, skirts and plate; on the all-max body the forearms of `HandsClasped` cross over the belly and press into it, and the braced hand of `Repair` and the finger of `Argue` come up before the face.
- All three are loops of 6 to 8 s with nothing in them but breath, a sway and a look about: no shift of weight, no scratch, no glance at the ground. A crowd wants them mixed and started at different times (the README shows how), or it breathes in step.
- There is no mirrored clip: everyone in `StandEasy` leans the same way.

### Things in hands

- The clips were drawn before anything was held in them. A grip track turns the tool, but the second hand of a two-handed swing (`Chop`, `Mine`, `Smash`, `Dig`) is only near the haft, not round it, and the hands do not slide along it.
- A long gun lies in both hands, which in `AimRifle` and `FireRifle` points it about 30° to the right of where the character faces; aim the character, not the gun, or turn the grip yourself.
- `Attack`, `Slash` and `Stab` turn a blade further than a wrist would: close up, the hilt sits askew in the fist.
- The grip is one point for a fist round a handle about 3 cm thick. Thicker things sink into the fingers, a thing on an open palm (`Give`) lies on its side, and the fingers have one closed pose, not one per prop.
- `Repair` takes a wrench round a bolt in front of the chest. The far end of a 16 cm wrench stays within about 2 cm of one spot, by a correction fitted to how the hand tips, not by solving for it; a longer tool wanders more. Where the machine is is not data: its face is where the left hand lies (`f.grips.L`), about 0.45 m ahead of the chest, and that hand moves about 2 cm over the loop.
- `Hammer`, `Shoot`, `Phone`, `Eat`'s spoon and every clip not drawn for a tool leave the grip as the hand holds a thing by itself: a sword carried through `Walk` points ahead and a little down.

### Moments

- The marks are written by hand beside the clips (`MARKS` in `src/anim/clips.ts`), read off the motion. The tests hold footfalls, strikes, leaps and landings to what the baked clip does; a `reach` or a `release` is only held to the `hands` entry and, for a few, to where the hand is.
- A mark names the hand, not the weapon's edge or the tool's head: where the blow falls is a prop's length further out, and the game knows the prop.
- `struck` is on `Chest` in `Hit`, `Knockdown` and `Die` whatever the blow was; the clips are one reaction each, not one per place hit. All three begin with the blow, so their mark is at 0: a body thrown by `Knockdown` is clear of the ground by 0.2 s, which is what an eye puts the hit at.
- What comes down in `Crawl` (elbows and knees), the hands in `Roll` and `GetUp`, the keys of `Type`, the turns of the wrench in `Repair`, the spoon of `Eat` and the cup of `Drink` are not marked.
- `onMark` hears the clip last played only: a clip that is fading out says nothing more. A clip played backwards, or a loop that goes round more than once in one update, is not followed.

### Seats

- The contacts are the bare body's, at the start of the loop. Clothes are not measured: a skirt or a tasset is as much higher on the seat as it is thick, and a cape hangs through a solid backrest.
- `SitGround` sits the bare body 3 to 5 cm into the floor, as if the flesh gave, and its palms are from 3 cm under the floor (default body; 9 cm with every slider at its largest) to 7 cm over it (every slider at its smallest); `seat` and `hands` are the floor itself. A floor of glass, or one seen from below, shows it.
- `Drive` holds its fists close together, so the wheel through them is small: 19 cm across on the default body. On a body with every slider at its largest the arms fold up before the face and the wheel fitted to them means nothing (a rim 12 cm across, the hands up to 5 cm off it); the tests leave that body out.
- The right foot's `heel` is the sole under the ankle, which in a foot stood on the back of its heel is 1 to 4 cm off the floor.
- `girth` is the room between the legs a fifth of the way up the thigh and down the calf from the knee. Nearer the hips the thighs close in: a mount's back must narrow towards the saddle, as backs do.
- Only the four clips have a seat. `Type`, `Read`, `Eat` and `Phone` stand; `Sleep`, `Meditate`, `Kneel` and `Crouch` are on the floor without data, and so are the wall behind `Lean` and the console before `Type`.

### Things kept on the body

- The back sword's way out is 0.72 m and an arm follows it for about half of that: the hand stops where the way leaves its reach, and the last of the blade swings out of the open top of the scabbard instead of sliding up it. The hip sword clears with the help of the trunk; a blade much longer than 0.6 m would not.
- A blade is let go of its scabbard by time (the clip's `clear`) and by distance (30 cm past the mouth, whichever comes first). On a very short arm the point can still be an inch inside when it turns.
- A pistol on the thigh is found standing, to the millimetre; laid over a walk the hand is 3–4 cm off and over a run up to 10 cm, because the thigh swings and the clip was baked for the leg at rest. Points on the hips and the chest are exact over any gait (`gesture: 'upper'`).
- A draw laid over a gait hands the arms back as it ends, so the sword goes from the guard to a swinging arm: there is no pose that carries a drawn thing through a walk yet (see Not built).
- Only the three ways above are drawn. The dagger has a carry point and no clip; an axe, a staff, a bow, a rifle and a carbine are still part of their back or hip parts, with no carry point.
- A part worn the other way round is the mesh in a mirror; its `covers` (what it hides of the layers under it) are not mirrored, and the thing `f.thing` gives is the thing as written, not its mirror image, which only shows on a thing that is not symmetric (a pistol's ejection port).
- `exportClips` leaves carry points out, and `fitClip` does not solve arms again: a draw carried to a body of other proportions misses the hilt by what the bodies differ. Export the draws with each character.
- The other hand lays the hip scabbard level, holds it through the pull and, sheathing, until the point is home, at one fixed spot below the mouth: it does not guide the blade with the fingers. The back scabbard is tugged over the shoulder on `BackGear` for the hand, and the other hand is at the baldric where it crosses the body, not on the scabbard: it does not pull it down off the blade. That is why the back scabbard is a cup with an open tray: the hand follows the scabbard's line for the 32 cm that clear the cup, on every body, and the blade is lifted out from there (a bone has no track but its turn, so a scabbard cannot slide). The holsters do not move for the hand yet.
- An open coat's front is held back off a trouser pocket and a thigh holster as one stiff piece that slides round the thigh: it does not fold, and behind the hip it lies on the coat's back as a second layer. For the pocket on the seat it goes part of the way and the hand still passes through the back of the coat. At rest a pistol on the thigh stands through the coat's front; worn behind the holster for good would be the answer (the same bone, turned in every clip). The chest of a coat does not open for the pocket inside it: the other hand comes to the front and the cloth stays (`LeftLapel` / `RightLapel` are at rest). Tops closed below the waist do nothing; the hand goes into them at the hip.
- In a contact sheet a gesture's marks do not fire: a cell that lays a draw over a walk needs `"take"` to show the thing in the hand.
- The Workshop plays the six clips and hands the thing over, but has no switch for the left hand or for an empty carrier.

### Pockets, pouches and bags

- Nothing of a pocket moves: it does not gape, the lid of a pouch and the flap of the bag do not lift (the `messenger` has an open pocket on its front end for the hand instead), a lapel is not held back (the other hand goes to the coat's edge and the cloth stays). The fingers go through the cloth at the mouth; where the hand lies over the mouth that is the fingers only, and the knuckles stay in sight.
- A breast pocket under a shoulder piece (`mantle`, `pelt`) is reached at the piece's edge, with the fingers under the fur.
- Clothes in the way are gone through: a long coat or a shirt worn out over a trouser pocket, a cape over a back pocket, a jacket over a belt pouch. The pocket points are placed clear of a tee's hem and no further.
- The far hand does not hold a bag open, and a bag is gone into with the hand on its own side: the other hand cannot reach a bag behind the hip. The messenger hangs on the left, so it is a left hand's bag whoever wears it.
- The pack's side pocket is reached with the elbow up and out and the hand back past the ribs, which reads from behind and from the side and is a contortion from the front. The pack is not swung round on one strap.
- A thing taken with one hand stays in that hand: there is no clip that passes it to the other, so a thing in the left hand cannot be put in a breast pocket on the left. In a file each clip is one way round, and `HoldItem` is the character's own hand's unless it is exported the other way as well.
- The fingers under a thing are one shape for all things that fill the hand (`ITEM_CURL`), and the pinch one shape for all small ones: the thumb is near the forefinger, not pressed to it.
- At the frame of the `stow` a long thing can show through a coat front on a body with a bust before it is hidden.
- Not places: thigh and cargo pockets, a jacket's hand pockets, the duffel, the pouches of a chest rig, the potions, radio and canteen on the hip (those hang in plain sight: see Not built).
- The Workshop puts a plain slab in the place for these clips and goes on from a take into `HoldItem`; it has no small thing to show the pinch with.

### Gestures

- A gesture is the clip's own arm rotations hung on the gait's chest: nothing is solved again. What reached for the head still arrives; what reached for the hips, the thigh or the ground does not, and a trunk that leans (a run, a sneak) carries the gesture with it. The six draws take the spine and the chest as well (`'upper'`) and so reach the belt and the back; for that second or two the trunk does not counter-swing with the legs.
- The pistol clips keep their aim over a gait (the right forearm within a degree of where it points standing). The rifle clips, `Punch` and `Cast` are not marked: drawn out of a turned stance, over a body that faces ahead they point 30° to 40° to the side (measured at the right forearm). They can still be laid over with `part`; aim offsets are not built.
- `Throw` over a gait has no wind-up of the trunk behind it, `Cheer` no jump and `Argue` no lean behind its finger, and the fist `Argue` sets on the hip is only near it: the arms alone.
- One gesture at a time. A second takes the place of the first, and while they change over the gait's own arms show through by up to a third for a moment.
- `Gestures` works by weight (the gesture's action weighs ten thousand times what is under it), which leans on how three.js's mixer averages; an engine with bone masks should use `upperBody` and `lowerBody` instead.
- Fingers come with the arm: a gait's own finger curl gives way to the gesture's. A thing held through a gesture stays in the fist only if the game holds it there (`hold`).

### The moving face

- One mouth shape: the jaw swings and the lips part on a dark mouth. No visemes, no teeth or tongue, no smile or brow shapes, and the eyes do not turn.
- The shapes move positions only. Normals stay those of the resting face, so under a strong side light an open mouth and a shut lid are shaded as if they had not moved.
- A shut lid is the skin under the brow stretched down: its paint (the crease, the socket shadow) stretches with it, and on the largest eyes the lid stands a few millimetres proud of the ball, so that it clears it half-way.
- Nothing tells a soft thing from a hard one: whatever a hat or mask puts within 12 mm of the jaw's skin rides the jaw fully, fading to nothing at 30 mm. A chin strap and a cloth mask should; a great helm's cheek edge and the bottom of the bubble helmet also give by a few millimetres there, rather than let the chin through.
- Behind anything opaque in front of the lips the whole shape is scaled to 40% (`QUIET`), so a rigid mask on the face is warped by under 4 mm instead of 9. The test is five lines of sight from the lips; four must be blocked.
- Only the `beard`, `hat` and `mask` slots ride. A high collar, a scarf or a hood on a top is passed by the chin as it is by a nod of the head.
- In a game build the shapes are thinned with the head: the rows that part the lips and edge the lids go last, but at levels 2 and 3 a lid is a few triangles, and shut it shows the eyeball at its corners from close up. At level 1 the lashes are a smear of the atlas on the shut lid.
- A file's shapes are sparse accessors. They are part of glTF 2.0, three's loader reads them and the Khronos validator passes the files; no other engine's importer was tried. `sparse: false` writes them out in full.
- A pipeline of your own that merges meshes or bakes an atlas from a full build must carry the two targets over to the merged head (and `mouthOpen` to whatever rode the jaw), as `exportGLB`'s `merge` and the game build do.

### Ink in a game scene

- See-through is all or nothing, told by the material (`transparent`, or `depthWrite` off): a window in a solid wall mesh is solid, and a see-through mesh that asks for lines (`noInk = false`) hides the lines behind it like a solid one.
- A figure's own lines are drawn over a beam or a pane that passes in front of it, at full strength.
- A cut-out follows the alpha of `map` only, through the texture's own transform: not `alphaMap`, not a second set of UVs, and a mesh of several materials takes its cut from the first.
- At most 126 surfaces are told apart in a frame. Past that two meshes can share a number, and lose the line where they touch (a step in depth or a crease between them is still drawn).
- The pass switches the materials of what it leaves out to invisible while it draws and back again; a material read by something else in that moment (a render from `onBeforeRender`: a mirror, water) sees it switched off.
- Instanced meshes were looked at; batched meshes and custom shaders that move vertices were not: the pass draws a mesh by its own geometry, bones, morphs and instance matrices.
- The line is as wide in pixels at any distance, so a far crowd is heavier in ink than a near one.

### In a game's own light

- The paint is made for the Workshop's light, which on a matte ball measures about 2 on the side facing the lamp and 0.7 on the far side (1 being the light in which white shows as white), through Neutral tone mapping. Nothing in a config or a file says so: a game finds out by looking, and `PaintHold` is the answer for three.js only.
- `PaintHold` does not know the scene's light. Its `level` stays where it was put, so with `shade` above 0 the people stay lit when the light goes down, until the game brings the level down too.
- The light on a surface is one number, the brightness of its diffuse light against its own colour. Stronger and weaker light are squeezed by two different powers that meet at the level with a bend; no band was seen there, but it is not smooth.
- Which highlights go is told from the material's numbers alone: metalness from 0 to 0.4 and roughness from 0.35 down to 0.15 bring it back. `plastic` and `glow` lose theirs with cloth and skin.
- `tone` undoes three's ACES Filmic and nothing else, with the constants of three r187 written into `src/paint.ts` (a test reads three's own shader and fails if they part). It takes the exposure from the renderer as each material is drawn.
- What it writes out for ACES is not a colour to look at: near-white paint is about four times white, and a pure colour takes a little less than nothing of the other two. A float target keeps both (`InkRenderer`'s is one); an 8-bit target between the scene and the tone mapping cuts them off, bloom ahead of the tone mapping catches the bright ones, and fog or a see-through material mixes with the written value, not with the colour seen.
- Looked at with `InkRenderer` and with plain `renderer.render`, live and from a file. Not looked at in a post-processing chain, which should behave as `InkRenderer` does (float target, tone mapping at the end), nor on `WebGPURenderer`, which does not run `onBeforeCompile` at all: there it does nothing.
- A held material compiles to a program of its own, and its hooks (`onBeforeCompile`, `customProgramCacheKey`, `onBeforeRender`) are wrapped; a game that replaces them afterwards, instead of wrapping in turn, undoes the hold without telling it.

### Wear

- Only tops, bottoms and capes tear.
- A `ragged` shirt or flannel sleeve that tears short reads as a short sleeve.
- Wide sleeves and flared legs tear along a line projected from the limb, not along the cloth's own drape.
- Skirts and cloaks fray at the hem but get no holes.

### Parts

- **Head**: the lower lip shows as a sliver through the bandit mask and the balaclava; beards poke through cloth masks and the veil, and a goatee's tip through the veil (the combinations that show are in `CLASHES`, so `validateConfig` takes the beard off; `new Flexoid` and `randomConfig(seed, { theme })` still allow them); long hair hangs below the bubble helmet; hard-hat cracks are faint; fur-cloak collar tufts look sparse.
- **Sci-fi**: the exo rig's rails are thin; hoses and the tech collar clip high collars; the wrist computer and shield generator overlap the cyber jacket's forearm display; EVA and exo tops are heavy (12–20k triangles).
- **Historic**: the amulet cord sinks on very muscular chests; vambrace inner straps show over thick sleeves; mantle caps read as separate pads; the axe head is plain from behind; the kilt drops its pouch under skirted tops; stockings stop at the ankle on bare feet; the sash over the peasant shirt shows its cord end.
- **Present day**: the watch hides under thick cuffs; the lab coat's inner front panel is flat grey from the side; the Survivor preset is about 120k triangles.
- **Coverage**: no present-day or sci-fi capes; no historic gloves beyond the core set; four mends in the `wear` slot serve every world.
- **Worlds**: a theme only holds what was filed under it, and twelve of the older presets borrow a part or two from another world than the one they are filed under (the everyday presets do not). Some walks of life are thin in some worlds: sci-fi gentry have one top of their own (the shirt), wasteland townsfolk no boots or gloves, historic labourers no gloves but the core ones; `npx tsx scripts/dev/walks.ts all` shows the gaps, and `randomPerson` borrows clothes from other walks where it must.
- **Everyday**: an apron's panel shows between the legs from behind in a long stride; the flat cap reads as a round cap from the front; the jumpsuit and coverall are a top and a bottom that only look like one garment when both are worn (`randomPerson` and the presets pair them, a hand-written config can split them); a child wears the same garments scaled down, so pockets and buckles are child-sized too.
- **Random**: a seed's character changes when parts are added to the catalogue or filed under another world, for both generators; a game that must keep a person should store the config, not the seed.
- Not every part has been checked on every body in every clip. The tests prove meshes are valid, not that they look right.

### Game build

- Levels 1 to 3 leave out lines drawn as geometry (seams, a plaid, stitches) and look plainer than the full build close up. `lines: true` keeps the geometry at the cost of triangles; level 0 keeps everything.
- Levels 1 to 3 are one matte material: metal is darkened to stand in for its shine, lamps do not glow. No level has the face's normal map.
- Level 0 is as heavy as it looks: 44,000–80,000 triangles and a 2048 px atlas per character. Its saving against the full build is draw calls (1–2 for 40–55), the triangles nobody sees (11–35%) and a third of the file. One preset (`Reaver`) has more tiles than fit at full size and gets them at 227 px a repeat instead of 256.
- The thinning of level 0 measures what a row costs in the rest pose and with single bones bent, as the other levels do. A surface held to a fifth of a millimetre there was within a pixel of the full build in every clip looked at, which is not every clip.
- A file carries the surface number of every vertex for the ink lines (`_INKID`), which glTF stores in four bytes: 5–8% of a game or merged file. `inkIds: false` leaves it out.
- Thinning removes whole rows and columns of a part's own grid, so a part drawn with few rows cannot get coarser and a figure of many small parts spends its budget on them. Free-standing shapes (`ball`, `box`, `addGeometry`) are kept as they are.
- A layer can show through the one above it where both have become coarse: a thin sliver of the shirt beside an overall's bib, a notch in the stripe of the Footman's tabard, both at 5,000 triangles, and at 8,000 a patch of the trouser leg in the Salvager's left knee pad. Layers are given room only as far as 3 cm down and 2.4 cm up, and two pieces that each lie over the other somewhere (a strap half sunk into a stripe, a boot's shaft and the wraps wound over it) are not put in order at all. Seen on a lab coat over overalls: a speck of the bib at a lapel at 5,000 triangles, and at 2,500 a few patches of it at the lapels, beside the breast pocket and at the waist where the coat's edge crosses the bib. Seen on a beanie: hair through the cuff at the back at 5,000, and through its side as well at 2,500, where the cuff also flares.
- One thing of the full build that a game build inherits: a coat's shoulder seam is a weak spot where the sleeve is set in (specks of the layer under it at 5,000 triangles and below).
- At level 1 the eyeball can come through the thinned lid at the outer corner of an eye (the Adventurer's left, sometimes the Knight's): a pale sliver from close up. The lid's rows are thinned to a chord and the ball under it is not sunk to match.
- Half detail, which levels 1 to 3 start from, is made for distance. What lies on a skirt shares the skirt's grid and bone weights, and cloth over a bust is kept fine, so layers no longer show through each other there; but where a skirt's cells are twisted (cloth pushed out over a thigh beside cloth that is not) the edge of an apron's pocket can still dip into the apron in a long stride, and below `detail` 0.4 or so layers at the waist cut through each other. `detail` is documented from 0.6.
- At level 3 the figure is a silhouette with colours: panes, straps and fingers merge, and what lies under a slashed sleeve can show as a patch. A long thin thing carried on the back loses most of its length (the haft of the Reaver's axe).
- A sword or a pistol the outfit keeps has triangles of its own at levels 1 to 3 and its sheath is kept in shape round it, but only what a part hands over with `c.keep`: a weapon drawn as part of a costume (the Reaver's axe, a quiver's arrows, a shield) is thinned with the rest. The strap a back scabbard hangs from is a ribbon whose six-point section starts at an edge; thinned to three sides it is a twisted wedge from level 1 down, and a fix belongs in `ribbon` (start the section under the strap), which changes the full build of every part that uses it. The small rings a scabbard hangs by close up at level 2.
- A thing taken out of a game build bakes the figure again (0.2–0.7 s), and its triangles come back to the figure: the body's mesh changes a little at the moment of the draw. With a worker the thing is its full-detail self, on materials of its own, until the build arrives.
- Holes in torn cloth can close below about 6,000 triangles, and contact shadows flatten: a vertex that stays takes the typical shade of the rows that went.
- Every change to a game build (part, colour, body) bakes the whole character again: about 0.5 s, 0.7–1 s at level 0. A worker takes that off the page's thread but does not shorten it; the pieces are not kept between bakes as the full build's are, and neither is the bake of what did not change.
- A worker's first answer includes the browser compiling the library there, and each new build's texture is uploaded on the page's thread when first drawn (a 2048 px atlas at level 0): not measured on a real graphics card here, only with a software renderer.
- A worker knows only the parts its own script registered: parts registered on the page are dropped from a build made elsewhere, silently, as unknown part ids are everywhere.

## Not built

Ideas that came up and were left, roughly by how much they would add:

- **Props**: the weapons, tools, cups and phones themselves, as parts of the library in its style (the grip points and the clips are there; `demo/props.ts` has plain test shapes). A spear, a staff, a broom and a tray have no clips of their own; a shield arm has no grip point.
- **The rest of keeping and carrying**: poses that hold a drawn thing through the gaits (a sword low at the side, a pistol at the ready) and the moves between them; things on the belt (a tool in a loop, a lantern), taking from and putting on a table or a rack, and handing from one hand or one person to another; draws for the dagger, the axe, the bow and the long guns, with carry points for them; a built weapon exported as a file of its own.
- **More of the face**: visemes for lip-sync, teeth, shapes for a smile, a frown and the brows, eyes that look at something (the eyeballs are part of the head's rigid meshes, so a gaze needs two bones or a shape per direction); expressions keyed into the clips (`Laugh`, `Cry`, `Shout` play with a still face unless the game drives it).
- **Tearing beyond three slots**: gloves, boots, hats and soft gear.
- **Swinging accessories**: secondary bones for hip items, scarves, long hair and earrings, solved like the cape. What hangs at a hip has its bone (`LeftHipGear`, `RightHipGear`) and a gait swings it by a fixed few degrees in step (`hipSwing`); it is not solved from the motion as the cape is, so it does not lag in a turn or a jump or settle after a stop, and a holster, a dagger and the belt pouches do not move at all.
- **Keeping pieces between bakes**: a game build made from the kept pieces of the full build's cache, so that a hat swap bakes only what the hat touches; and a worker for the full build's first build.
- **Switching levels of detail**: the four levels are four builds, each a character of its own; nothing holds several on one skeleton and switches by distance, and there is no impostor for the far end.
- **Arms in `fitClip`**: legs are solved again for the new body, arms keep their rotations, so a hand sent to a spot on the body lands a few centimetres off when shoulders or arm length differ.
- **Leaner clip files**: a clip in a `.glb` is two thirds bookkeeping (an accessor pair for every track); tracks that share their key times could share one accessor.
- **More bodies**: non-human proportions beyond the sliders (digitigrade legs, tails, extra arms); ages between the three (a toddler, a teenager) are sliders only.
- **Wardrobe for every walk of life**: sci-fi and wasteland clothes for gentry and the learned; children's clothes as designs of their own.
- **Layered tops**: a shirt and a jacket as two slots instead of one garment that draws both.
- **Aim offsets and additive animation**: aiming up, down and to the side over a gait; a trunk that leans into a gesture laid over it.
- **Root motion in the export**, as an option, for engines that want it.
- **A published package**: the library builds (`npm run build`) but has not been published, and no licence has been chosen.

## Conventions worth keeping

- Part ids are stable: saved configs and presets name them.
- Parts talk through tags, layer through gap helpers, and never check each other's ids.
- A config always builds the same character: no `Math.random` in a build.
- `age`, `build`, `frame` and `features` only move defaults. They never change what a config that names its sliders, face and colours builds, and a config without them builds the hero.
- Every part carries a sentence and its walks of life (in its definition or in `src/parts/about.ts`); what cannot be worn together is a rule between tags in `src/parts/clash.ts`, found by looking at a sheet.
- Every design is an original generic archetype in the comic style; nothing recreates an existing character, costume, logo or brand.
- A clip's moments are data beside it (`MARKS`), not code in it, and the tests measure them against the baked motion: a new clip that steps, strikes or lets go lists them.
- What a clip sits on is data beside it too (`SEATS`), and where a body touches it is measured from the solved frames and the body's own tubes when the clip is baked, never written down as numbers.
- Which clips are gestures over a gait is data too (`GESTURES`), and each was looked at over `Walk` and `Run` before it went in.
- A clip moves no bone for a held thing: what a tool needs is a grip track (`p.grip`), so every clip stays what it was with empty hands.
- What a game may want at run time but a still character does not need (the face shapes) is laid on when asked for, never by default: a config builds the same meshes it always did.
- `PaintHold` is the only thing that changes a shader of three's, and it does so only for materials it is handed. What it goes by in that shader (two includes and four names) is listed in the test `holds the paint in three's own standard shader`: on a new three, that test says what moved.
- In the ink pass a skinned mesh is a figure's and is always inked, whatever its material: a rule about scenery must not change how a character baked into a file long ago is drawn.
- The README's parts table and counts follow the code.
