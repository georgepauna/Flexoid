#include "types.h"

namespace fx::parts {

namespace {

/** The walks of life by a letter each: `"RPG"` is a rogue, a performer, a guard; `ANYONE` anyone, `""` nobody by chance. */
constexpr const char* ANYONE = nullptr;
List<Walk> walksOf(const char* letters) {
  List<Walk> l;
  for (const char* k = letters; *k; k++) switch (*k) {
    case 'L': l.push_back("labourer"); break;
    case 'T': l.push_back("townsfolk"); break;
    case 'S': l.push_back("learned"); break;
    case 'N': l.push_back("gentry"); break;
    case 'G': l.push_back("guard"); break;
    case 'R': l.push_back("rogue"); break;
    case 'V': l.push_back("traveller"); break;
    case 'P': l.push_back("performer"); break;
  }
  return l;
}

struct About { const char *id, *walks, *about; };
struct AboutSlot { const char* slot; List<About> parts; };

/**
 * What every part looks like and who would wear it: one sentence and the walks of life it suits. A new part can carry
 * `about` and `walks` in its own definition instead; this table fills in whatever a definition leaves out.
 */
const List<AboutSlot>& ABOUT() {
  static const List<AboutSlot> about{
    {"hair", {
      {"buzz", ANYONE, "Hair clipped to a few millimetres all over; soldiers, labourers, anyone who wants no fuss."},
      {"short", ANYONE, "A short, tidy cut with a little length on top; the usual cut for most men and many women."},
      {"quiff", ANYONE, "Short sides with the front swept up and back; someone who cares how they look."},
      {"spiky", ANYONE, "Short hair standing up in tufts; the young, the scruffy, the just-woken."},
      {"mohawk", "RPG", "A crest down the middle of the head with the sides shaved; raiders, punks, a war band."},
      {"afro", ANYONE, "A full, round cloud of tight curls."},
      {"ponytail", ANYONE, "Long hair tied back in a tail; practical, for work or sport."},
      {"wig", "NSP", "A powdered wig: white hair drawn back off the brow, two rolls of curl over each ear and a short queue down the neck tied with a black bow; judges, gentlemen, footmen, officers of the last century but one."},
      {"bun", ANYONE, "Hair gathered into a knot at the back of the head; tidy, common on older women and on anyone working with food or machines."},
      {"pigtails", ANYONE, "Two tails tied at the sides of the head; children and the young."},
      {"braid", ANYONE, "Long hair in one thick plait down the back, tied at its end; working women, girls, some men of the north."},
      {"plaits", ANYONE, "Hair parted in the middle and worn in two plaits that hang forward over the shoulders; girls and young women, farm and market folk."},
      {"bob", ANYONE, "Straight hair cut level at the jaw."},
      {"nilewig", "NSP", "A heavy wig of many narrow braids, cut dead level over the brows and at the shoulders; the nobles, scribes and priests of the river kingdoms, men and women alike."},
      {"long", ANYONE, "Loose hair falling past the shoulders."},
      {"undercut", ANYONE, "Clipped close at the sides and back, the hair on top left long and combed straight back; the fashionable, soldiers off duty, gangs of any century but the oldest."},
      {"sidepart", ANYONE, "Short hair combed flat to both sides of a parting; clerks, fathers, officials, anyone who wants to look respectable."},
      {"flattop", ANYONE, "Close sides and hair standing straight up on top, cut dead level like a brush; soldiers, athletes, doormen."},
      {"bowl", ANYONE, "Cut to one level all round, as if a bowl had been set on the head; pages, peasants, novices, children cut at home."},
      {"pixie", ANYONE, "Cropped short and close with a long soft fringe swept across the brow; dancers, artists, the practical and the stylish."},
      {"mullet", ANYONE, "Short in front and at the sides, long down the neck behind; truckers, rock singers, wasteland drifters."},
      {"curls", ANYONE, "A short cap of small springy curls."},
      {"ringlets", ANYONE, "Long hair in loose corkscrew curls, parted in the middle and falling past the shoulders."},
      {"locs", ANYONE, "Long hair in many rope-like locs, falling loose past the shoulders."},
      {"cornrows", ANYONE, "Hair braided to the scalp in rows from the brow to the nape, with the ends hanging in thin plaits; athletes, musicians, fighters, children."},
      {"puffs", ANYONE, "Tight curls parted down the middle and tied up in two round puffs high on the head; girls and the young."},
      {"sideknot", ANYONE, "Long hair combed over to one side and twisted into a hard knot over the right temple, its loop standing out like a handle; warriors of the northern forests, who add a finger to their height that way."},
      {"topknot", ANYONE, "Clipped sides and the hair on top drawn up into a small knot; swordsmen, wrestlers, wanderers, bartenders."},
      {"halfup", ANYONE, "Long loose hair with the front and the temples drawn back over it and tied behind; ladies, elves of the story books, students."},
      {"crownbraid", ANYONE, "One thick plait laid all round the head like a crown; country women, brides, ladies of a hall."},
      {"chignon", ANYONE, "Hair smoothed back from a parting into a broad knot low on the nape; ladies, dancers, office workers, hostesses."},
      {"sidebraid", ANYONE, "Long hair in one thick plait brought forward over the left shoulder; hunters, farm girls, heroines on the road."},
      {"tonsure", "S", "The crown shaved bald inside a ring of short hair; monks and friars."},
      {"sidecut", ANYONE, "Clipped short on one side and combed over to hang to the jaw on the other; musicians, hackers, rebels."},
      {"beehive", ANYONE, "Hair combed up into a tall smooth dome, with a small roll behind; hostesses, singers, secretaries of the last century."},
      {"spacebuns", ANYONE, "Hair parted down the middle and wound into two small buns high on the head; girls, dancers, festival goers."},
      {"balding", ANYONE, "A bald crown with short hair left round the sides and back; middle-aged and old men."},
    }},
    {"beard", {
      {"moustache", ANYONE, "A full moustache over a clean chin."},
      {"goatee", ANYONE, "A moustache and a pointed tuft on the chin, cheeks bare."},
      {"full", ANYONE, "A trimmed beard over the jaw, chin and upper lip."},
      {"long", ANYONE, "A beard that hangs to the chest; elders, hermits, wizards, old sailors."},
      {"chops", ANYONE, "Thick side-whiskers down the jaw that meet a moustache, chin bare; an old-fashioned look."},
    }},
    {"hat", {
      {"cap", "LTVR", "A cloth cap with a curved peak; drivers, mechanics, couriers, anyone off duty."},
      {"beanie", "LTVR", "A close knitted cap with a turned-up cuff; dock hands, fishermen, anyone out in the cold."},
      {"beret", "TSPG", "A soft round felt cap worn tilted; artists, students, some soldiers."},
      {"tophat", "NP", "A tall, flat-topped silk hat; gentlemen, undertakers, showmen."},
      {"cowboy", "LVRG", "A wide-brimmed felt hat with a creased crown; ranch hands, drovers, sheriffs and outlaws."},
      {"wizard", "SP", "A tall pointed felt hat with a wide brim and a buckled band; wizards, witches, stage magicians."},
      {"straw", "LTV", "A wide woven straw hat with a ribbon; farmers, gardeners, anyone working in the sun."},
      {"crown", "N", "A gold crown set with jewels over a velvet cap; a king, a queen, their heirs."},
      {"knight", "G", "A closed steel helm with brass trim and a plume, covering the whole head; knights and men-at-arms."},
      {"viking", "GR", "An iron cap with banded ribs and two horns; raiders and warriors from the north."},
      {"headband", "LTP", "A cloth band tied round the forehead; athletes, cooks, labourers keeping sweat out of their eyes."},
      {"party", "P", "A shiny paper cone on an elastic; a birthday, a festival."},
      {"catears", "P", "A headband with two furry cat ears; a costume, a performer."},
      {"goggles", "LVR", "Brass-framed goggles pushed up on the forehead; mechanics, pilots, welders, scavengers."},
      {"tricorn", "NGVR", "A three-cornered felt hat with a cockade and a feather; officers, sea captains, gentlemen of the road."},
      {"turban", "TNVS", "A long cloth wound round the head with a tail, a brooch and a plume; merchants, desert travellers, courtiers."},
      {"coif", "G", "A hood of mail over a padded cap, covering head and neck; soldiers and watchmen."},
      {"kerchief", "LTV", "A square of linen over the hair, tied under the chin, a point falling on the nape; village women, farm and kitchen workers, the old."},
      {"kettle", "G", "A steel helmet with a wide brim and a chin strap; foot soldiers, town guards."},
      {"circlet", "NS", "A thin metal band round the brow with a gem; nobles, priestesses, elves."},
      {"feathered", "TVPL", "A soft felt cap with a long feather; huntsmen, minstrels, townsmen."},
      {"hardhat", "L", "A hard plastic helmet with a headlamp; builders, miners, engineers."},
      {"combat", "G", "A cloth-covered military helmet with rails and a chin strap; soldiers."},
      {"fedora", "TNR", "A felt hat with a pinched crown and a ribbon; detectives, businessmen, gangsters."},
      {"ushanka", "LTVG", "A fur hat with ear flaps tied over the crown; anyone in a hard winter."},
      {"bucket", "TVL", "A soft cloth hat with a short sloping brim; anglers, gardeners, holidaymakers."},
      {"headphones", "TP", "Large over-ear headphones; students, commuters, sound engineers."},
      {"bandana", "LTR", "A square of cloth tied over the hair; farm and kitchen workers, bikers, pirates."},
      {"motorcycle", "VGR", "A full-face helmet with a tinted visor, covering the whole head; riders and couriers."},
      {"spacehelmet", "LVG", "A clear bubble helmet on a metal neck ring; anyone working outside the hull."},
      {"cyberhelm", "G", "A closed armoured helmet with a glowing visor slit, covering the whole head; troopers, security."},
      {"pilot", "VG", "A flight helmet with a visor, ear cups and a microphone boom; pilots and gunners."},
      {"commset", "LTSG", "A light headset with one ear cup, a microphone and a small aerial; controllers, dispatchers, technicians."},
    }},
    {"glasses", {
      {"round", "STN", "Wire-framed round spectacles; scholars, clerks, the elderly."},
      {"square", "TS", "Thick-framed rectangular glasses; office workers, students, teachers."},
      {"aviator", "VGRT", "Wire-framed sunglasses with teardrop lenses; pilots, police, drivers."},
      {"shades", "TRPG", "Dark sunglasses in a heavy frame; anyone who wants to look cool or stay unseen."},
      {"visor", "TVP", "A one-piece wraparound sport shield; cyclists, runners, skiers."},
      {"monocle", "NS", "A single lens on a cord; old aristocrats, collectors, officers."},
      {"goggles", "LVR", "Round goggles with leather padding on a strap, worn over the eyes; welders, riders, scavengers."},
      {"eyepatch", "RGV", "A leather patch over one eye; old soldiers, pirates."},
      {"safety", "LS", "Clear protective glasses with side shields; workshop and laboratory staff."},
      {"cybervisor", "GSR", "A band across the eyes with a glowing scan line; security, hackers, augmented people."},
      {"hud", "LSGT", "A small display on an arm in front of one eye; technicians, medics, officers."},
      {"optics", "GRL", "A face band carrying three glowing lenses; scouts, snipers, salvage crews."},
    }},
    {"top", {
      {"tee", "LTRP", "A plain short-sleeved T-shirt; everyday wear for anyone."},
      {"longsleeve", "LTVS", "A knitted pullover with ribbed cuffs and hem; everyday wear in cool weather."},
      {"tank", "LTRP", "A sleeveless vest top; hot weather, the gym, heavy work."},
      {"crop", "TPR", "A short top that ends above the waist; the young, dancers, athletes."},
      {"hoodie", "TLR", "A fleece sweatshirt with a hood and a front pocket; students, anyone dressed down."},
      {"jacket", "TVRG", "A leather jacket with a knit collar and cuffs over a shirt; riders, pilots, toughs."},
      {"vest", "TLNV", "A buttoned waistcoat over a long-sleeved shirt; innkeepers, shopkeepers, clerks, gamblers."},
      {"coat", "TVNSR", "A long open coat to the knee over a shirt; detectives, travellers, merchants."},
      {"plate", "G", "A full plate cuirass with skirts over mail; knights and heavy infantry."},
      {"robe", "SNT", "A long loose robe with wide sleeves and a sash; priests, scholars, wizards, monks."},
      {"tunic", "LTVG", "A belted knee-length tunic with short sleeves; the everyday wear of farmers, craftsmen and townsfolk."},
      {"dress", "TNP", "A fitted dress with a long skirt and a ribbon at the waist; townswomen, ladies."},
      {"gambeson", "GLV", "A quilted padded coat with a belt; guards, militia, squires."},
      {"doublet", "NTPG", "A close-fitting jacket with slashed sleeves and a row of buttons; gentlemen, merchants, officers."},
      {"hauberk", "G", "A mail shirt under a coloured tabard; soldiers and knights in the field."},
      {"peasant", "LTV", "A loose laced shirt under a leather jerkin with a rope belt; farmhands, millers, carters."},
      {"smock", "L", "A wide linen overshirt to the knee, gathered into stitched panels on the breast and back, full sleeves caught at the wrist; shepherds, millers, carters, farm hands."},
      {"kimono", "TSNV", "A long wrap-over robe with wide sleeves and a broad sash; townspeople, scholars and courtiers of an eastern land."},
      {"shirt", "TSNL", "A button-up shirt with collar and cuffs; office and shop work, sleeves rolled once it has been worn hard."},
      {"suit", "NTS", "A suit jacket over a shirt and tie; clerks, managers, officials, anyone at a wedding."},
      {"parka", "VLT", "A long padded winter coat with a fur-edged hood; anyone outdoors in the cold."},
      {"bomber", "TVRG", "A short nylon jacket with ribbed collar, cuffs and hem; pilots, drivers, the young."},
      {"labcoat", "S", "A white knee-length coat over a shirt, pens in the pocket; scientists, doctors, pharmacists."},
      {"flannel", "LTVR", "A checked overshirt worn open over a T-shirt; farmhands, loggers, mechanics."},
      {"hivis", "L", "A reflective safety vest over a work shirt, with an ID card; road crews, warehouse and site workers."},
      {"spacesuit", "LV", "A bulky pressure suit with bellows joints and a chest control box; astronauts and hull workers."},
      {"bodysuit", "VGPS", "A skin-tight suit with coloured side panels and small lights; pilots, athletes, crew under armour."},
      {"exo", "G", "Powered armour plates over an under-suit; heavy troopers."},
      {"cyberjacket", "TRPV", "A short leather jacket with padded shoulders, light strips and a forearm display; street kids, couriers, hackers."},
      {"flightsuit", "LVGS", "A one-piece coverall with chest pockets and a harness; pilots, deck crew, technicians."},
    }},
    {"bottom", {
      {"briefs", "", "Plain underwear; under a robe or a dress, or all a swimmer or a boxer has on."},
      {"shorts", "LTPV", "Knee-length shorts with a striped waistband; summer, sport, children."},
      {"jeans", "LTVRP", "Denim trousers with a leather belt; everyday wear for anyone."},
      {"cargo", "LVGR", "Loose work trousers with big thigh pockets; labourers, soldiers, hikers."},
      {"skirt", "TP", "A short pleated skirt with a buckled waistband; schoolgirls, athletes, the young."},
      {"longskirt", "TLNS", "A full skirt to the ankle; townswomen and farm women."},
      {"plate", "G", "Plate leg armour over cloth; knights."},
      {"breeches", "TNLGVS", "Trousers to the knee with stockings below; townsmen, servants, sailors, gentlemen."},
      {"trousers", "LTV", "Long plain work trousers in homespun, loose in the leg, the hem turned up; farmhands, labourers, craftsmen, sailors."},
      {"hitched", "LT", "A long skirt caught up at one hip and tucked into the waistband, clear of the mud and the work; farm women, washerwomen, fishwives."},
      {"hose", "PNG", "Tight leggings with each leg a different colour; jesters, pages, heralds, mercenaries."},
      {"kilt", "GVLR", "A heavy pleated wool kilt with a belt and a pouch; highland warriors and herders."},
      {"loincloth", "RP", "Cloth panels front and back hung from a cord, trimmed with fur; tribesmen, gladiators, castaways."},
      {"slacks", "TNS", "Pressed suit trousers with a belt; office workers, officials."},
      {"joggers", "TPL", "Soft track pants with side stripes and a drawstring; athletes, anyone at home."},
      {"overalls", "L", "Denim bib overalls with patch pockets; farmers, mechanics, painters."},
      {"eva", "LV", "The legs of a pressure suit, with bellows at the knees; astronauts and hull workers."},
      {"skinsuit", "VGPS", "Skin-tight suit legs with coloured side panels; pilots, athletes, crew under armour."},
      {"exolegs", "G", "Powered armour legs; heavy troopers."},
      {"techpants", "LVRTG", "Padded cargo trousers with knee panels, straps and light strips; technicians, couriers, crew."},
    }},
    {"boots", {
      {"sneakers", "TPL", "Canvas trainers with rubber toe caps; everyday wear, sport."},
      {"ankle", "TLNSV", "Plain leather ankle boots; everyday footwear in town and country."},
      {"tall", "VGLNR", "Leather boots to the knee with a turned cuff and straps; riders, soldiers, travellers."},
      {"combat", "GLVR", "Laced leather boots with a heavy sole; soldiers, workers, hikers."},
      {"cowboy", "LVR", "Heeled leather boots with stitched shafts; ranch hands, riders."},
      {"sandals", "TLSV", "Strapped leather sandals; hot countries, monks, the poor."},
      {"plate", "G", "Steel greaves and foot plates; knights."},
      {"fur", "VLG", "Suede boots lined and trimmed with fur; northerners, hunters, winter."},
      {"elf", "P", "Soft felt shoes with long curled toes and a bell; jesters, fairy folk, festival costume."},
      {"buckled", "TNSL", "Low leather shoes with a big buckle; townsfolk, servants, clergy."},
      {"clogs", "LT", "Shoes cut from a block of wood, thick-soled, the toe turned up, a strap over the instep; farm and mill hands, anyone working in mud."},
      {"lowshoes", "LTVS", "Low shoes of soft brown leather tied over the instep with a thong; the everyday shoe of a village."},
      {"wrapped", "LVR", "Cloth strips wound round the foot and ankle over a leather sole; the poor, pilgrims, monks."},
      {"oxfords", "TNS", "Polished lace-up leather shoes; the office, formal wear."},
      {"workboots", "L", "Steel-toed laced boots with a padded collar; builders, factory and farm workers."},
      {"hightops", "TPR", "Ankle-high trainers with a strap; the young, ball players."},
      {"wellies", "LV", "Rubber boots to the knee; farmers, fishermen, anyone in mud."},
      {"heels", "TN", "Court shoes with a low heel and a strap; office and evening wear."},
      {"magboots", "LVG", "Heavy boots with magnetic clamps and bellows at the ankle; hull and deck crew."},
      {"sabatons", "G", "Powered armour boots; heavy troopers."},
      {"runner", "TLSVP", "Light knitted shoes with a sprung sole and small lights; everyday wear on a station or in a future city."},
    }},
    {"gloves", {
      {"short", "LVTG", "Wrist-length leather gloves with a strap; riders, drivers, workers."},
      {"long", "NPT", "Cloth gloves to the elbow; ladies, formal dress."},
      {"gauntlets", "G", "Steel gauntlets over leather; knights."},
      {"fingerless", "RLV", "Leather gloves with the fingers cut off and a knuckle guard; bikers, climbers, street fighters."},
      {"mittens", "TLV", "Wool mittens with a fur cuff; winter, children."},
      {"boxing", "P", "Padded boxing gloves; boxers."},
      {"bracers", "GVRL", "Laced leather forearm guards; archers, rangers, labourers."},
      {"work", "L", "Thick leather work gloves with palm patches; builders, gardeners, smiths."},
      {"tactical", "GR", "Close-fitting gloves with hard knuckles; soldiers, police."},
      {"latex", "SL", "Thin rubber examination gloves; medics, lab staff, cleaners."},
      {"cyberhand", "GL", "Powered metal gauntlets; troopers, augmented workers."},
      {"eva", "LV", "Thick pressure gloves with a wrist ring; astronauts and hull workers."},
      {"datagloves", "STRL", "Thin gloves with circuit traces and a wrist unit; technicians, operators, hackers."},
    }},
    {"cape", {
      {"classic", "NGVPS", "A full-length cloak fastened at the throat; knights, nobles, travellers."},
      {"capelet", "TVNS", "A short cape over the shoulders with toggles; travellers, townsfolk in the rain."},
      {"tattered", "RVL", "A ragged, torn cloak; beggars, wanderers, outlaws."},
      {"royal", "N", "A velvet mantle edged with ermine; kings and queens."},
      {"hooded", "VRSL", "A long cloak with the hood up; travellers, rangers, monks, anyone hiding."},
      {"woolcloak", "LTVS", "A long plain wool cloak pinned at the throat, its hood lying on the back; villagers, shepherds, elders, anyone out in the cold. The hooded cloak with the hood down."},
      {"furcloak", "VGNL", "A heavy wool cloak with a fur collar; northerners, hunters, chieftains."},
      {"shawl", "LT", "A square of wool folded cornerwise over the shoulders, a fringed point down the back and the ends knotted on the breast; old women, market women, anyone by a cold hearth."},
    }},
    {"neck", {
      {"scarf", "TLV", "A knitted wool scarf with fringed ends; anyone in the cold."},
      {"tie", "TNS", "A striped silk tie with a tie bar, on a collar; office workers, officials."},
      {"bowtie", "NPST", "A bow tie on a collar; waiters, professors, evening dress."},
      {"necklace", "NTP", "A fine chain with a pendant."},
      {"bandana", "LRV", "A cloth kerchief knotted at the throat; farmhands, cowboys, outlaws."},
      {"choker", "PRT", "A leather band round the neck with a ring and studs; punks, performers."},
      {"chain", "NST", "A broad chain of plaques over the shoulders with a heavy enamelled seal; elders, mayors, guild masters, stewards."},
      {"amulet", "SVNP", "A glowing stone in a metal setting on a beaded cord; mages, priests, the superstitious."},
      {"jabot", "NS", "A fall of lace at the throat with a pin; gentlemen, judges, courtiers."},
      {"gorget", "G", "A steel collar protecting the throat; officers and men-at-arms."},
      {"torc", "NGR", "A heavy twisted metal neck ring; chieftains and warriors."},
      {"dogtags", "GR", "Two metal tags on a ball chain; soldiers and veterans."},
      {"lanyard", "TSL", "A ribbon round the neck with a photo pass; office staff, technicians, visitors."},
      {"gaiter", "LVGRT", "A tube of cloth pulled down off the face and bunched round the neck; dust-world crews, riders, scouts."},
      {"shemagh", "GVR", "A patterned desert scarf bunched round the neck; soldiers, drivers, nomads."},
      {"techcollar", "SRLG", "A rigid metal collar with a lit module; augmented people, convicts, crew on life support."},
      {"hoses", "LRS", "A bundle of cables and plugs round the neck; engineers, hackers, cyborgs."},
    }},
    {"back", {
      {"backpack", "VLTS", "A canvas rucksack with pockets and a bedroll on top; hikers, students, scavengers."},
      {"quiver", "GVR", "A leather quiver of arrows on a strap; archers, hunters."},
      {"wings", "P", "A pair of large feathered wings; an angel, a harpy, a costume."},
      {"sword", "GVR", "A long sword slung across the back, its point in a leather cup and the blade in an open tray above it; warriors, mercenaries."},
      {"shield", "G", "A round painted wooden shield with an iron boss, carried on the back; warriors, guards."},
      {"bedroll", "VLG", "A rolled striped blanket with a tin cup; drovers, pilgrims, soldiers on the march."},
      {"bow", "GVR", "A longbow carried across the back; archers, hunters, rangers."},
      {"staff", "SV", "A wooden staff topped with a glowing crystal held in metal claws; wizards, priests."},
      {"lute", "P", "A lute slung on a strap; minstrels and bards."},
      {"axe", "GRV", "A long-hafted battle axe across the back; warriors, raiders."},
      {"rifle", "GRV", "A rifle slung across the back; soldiers, hunters, guards."},
      {"messenger", "TVLS", "A flap-over shoulder bag worn across the back; couriers, students, postmen."},
      {"skateboard", "PT", "A skateboard strapped to the back; skaters, teenagers."},
      {"duffel", "LVTG", "A canvas kit bag on a webbing strap; sailors, athletes, labourers."},
      {"guitar", "P", "A soft guitar case on the back; musicians."},
      {"jetpack", "GV", "A twin-burner jump pack; assault troopers, rescue crews."},
      {"tanks", "LVS", "Twin air tanks on a backplate with a hose; divers, hull workers, firefighters."},
      {"powerpack", "LGS", "A finned reactor pack with cables; engineers, heavy-weapon crews."},
      {"antenna", "GLV", "A field radio pack with two aerials and a handset; signallers, survey teams."},
      {"carbine", "GR", "A short energy rifle slung across the back; troopers, guards, bounty hunters."},
      {"crossbow", "GRV", "A heavy crossbow slung across the back, its bow at the shoulders; hunters, garrison soldiers, bounty hunters."},
    }},
    {"belt", {
      {"utility", "LVGR", "A leather belt with snap pouches; workers, scouts, anyone who carries tools."},
      {"gunbelt", "GRV", "A cartridge belt with a holstered revolver; sheriffs, gunslingers, outlaws."},
      {"wrap", "LVRT", "A leather belt over a cloth wrap, with a pouch; nomads, labourers."},
      {"heavy", "RGL", "A wide studded leather belt with a big buckle; wrestlers, smiths, raiders."},
      {"sash", "TNPVL", "A cloth sash tied at the hip with fringed ends; sailors, dancers, merchants."},
      {"swordbelt", "TGVL", "A long leather belt through a ring with the end hanging; the everyday belt of townsfolk and soldiers."},
      {"toolbelt", "L", "A leather tool belt with pouches and a tape measure; carpenters, electricians, fitters."},
      {"dress", "TNS", "A slim leather belt with a plain buckle; office and formal wear."},
      {"techbelt", "LSGVT", "A segmented belt with power packs and lights; technicians, crew, security."},
    }},
    {"harness", {
      {"bandolier", "GRV", "A leather belt of cartridges across the chest; hunters, guerrillas, outlaws."},
      {"straps", "RVL", "Crossed leather straps with rings, a pouch and a sheathed knife; scavengers, raiders."},
      {"guard", "GR", "A single steel shoulder plate on a chest strap; gladiators, raiders, militia."},
      {"baldric", "GNV", "A broad leather strap across the chest for a sword; officers, duellists."},
      {"platecarrier", "G", "A military vest with armour plates and pouches; soldiers, police, guards."},
      {"suspenders", "LTSP", "Striped elastic braces clipped to the trousers; farmers, old men, barmen."},
      {"core", "SGR", "A glowing reactor disc strapped to the chest behind guard bars; cyborgs, engineers."},
      {"exoframe", "LG", "A lifting frame of struts over the shoulders and down the spine; dock workers, loaders."},
    }},
    {"arms", {
      {"wraps", "LRVP", "Cloth strips wound round the forearms; fighters, labourers, desert folk."},
      {"bracer", "GVR", "A leather bracer with a metal plate, and a band on the upper arm; archers, warriors."},
      {"spiked", "RP", "Leather cuffs set with metal spikes; raiders, bikers, pit fighters."},
      {"pads", "LPR", "Rubber elbow pads with hard caps; skaters, workers, scrappers."},
      {"rig", "RG", "One arm armoured in riveted scrap plates over leather; wasteland fighters."},
      {"vambraces", "G", "Steel forearm plates; knights and men-at-arms."},
      {"watch", "TNSLVG", "A wristwatch on a leather strap."},
      {"smartband", "TSPL", "A slim fitness band with a lit display."},
      {"elbowpads", "LGP", "Elbow pads with metal caps; skaters, fitters, tactical teams."},
      {"armband", "GTLS", "A broad band round the right arm with a shield emblem; duty officers, marshals, wardens, medics."},
      {"wristcomp", "SLGVT", "A forearm computer with a screen, keys and an aerial; technicians, medics, scouts."},
      {"exoarms", "LG", "Powered struts along the arms; loaders, heavy troopers."},
      {"shieldgen", "G", "A bracer that projects a small glowing shield; troopers, bodyguards."},
    }},
    {"legs", {
      {"kneepads", "LGPR", "Rubber knee pads with hard caps; tilers, skaters, soldiers."},
      {"shinguards", "RG", "Riveted metal shin plates with knee caps; wasteland fighters."},
      {"thighrig", "GVRL", "A pouch strapped to the thigh; soldiers, medics, couriers."},
      {"wraps", "LVRG", "Cloth strips wound round the shins; foot soldiers, farmers, travellers."},
      {"scavenger", "RV", "One knee pad, one shin plate, a pouch and some wraps; scavengers who use what they find."},
      {"greaves", "G", "Steel shin plates; knights and men-at-arms."},
      {"kneebraces", "LPT", "Hinged knee braces with side bars; athletes, the injured, heavy lifters."},
      {"exostruts", "LG", "Powered struts along the legs; loaders, heavy troopers."},
      {"thrusters", "GV", "Small thruster pods clamped to the calves; zero-g crews, assault troopers."},
    }},
    {"mask", {
      {"plague", "SP", "A leather mask with a long beak and round glass lenses; plague doctors."},
      {"veil", "TNPV", "A cloth veil over the lower face, edged with coins; dancers, desert women, mourners."},
      {"domino", "PNR", "A small mask round the eyes tied with a ribbon; masked balls, duellists, thieves."},
      {"surgical", "STL", "A pleated cloth mask over nose and mouth; medics, cleaners, the cautious."},
      {"bandit", "RV", "A kerchief tied over nose and mouth; robbers, rioters, riders in dust."},
      {"respirator", "LSR", "A rubber half-mask with two round filters; painters, miners, lab workers."},
      {"gasmask", "GLR", "A full rubber gas mask with round lenses and a canister; soldiers, hazard crews, survivors."},
      {"balaclava", "GR", "A knitted hood that shows only the eyes; special forces, robbers, skiers."},
      {"hockey", "RP", "A hard white goalie mask with vent holes; goalkeepers, masked villains."},
      {"rebreather", "LVGS", "A rubber mouthpiece with a canister and hoses; divers, miners, crew in thin air."},
      {"facevisor", "SLG", "A clear full-face shield on a brow band, with a small display; medics, lab staff, riot police."},
      {"cybermask", "GR", "Metal plates over the nose and jaw with glowing vents; enforcers, mercenaries."},
    }},
    {"shoulders", {
      {"pauldrons", "G", "Layered steel shoulder plates; knights and heavy infantry."},
      {"mantle", "VRNG", "A fur hide over both shoulders with claws at the clasp; hunters, chieftains, barbarians."},
      {"epaulettes", "GNP", "Gold-fringed shoulder boards; officers, admirals, bandsmen."},
      {"pads", "PRG", "Hard plastic sports shoulder pads; ball players, wasteland fighters."},
      {"tire", "R", "A piece of tyre strapped over one shoulder as armour; wasteland raiders."},
      {"rank", "GST", "Cloth slides with bars on the shoulders, a name tape and a badge on the breast; chiefs, officers, quartermasters."},
      {"powerpads", "G", "Powered armour shoulder plates; heavy troopers."},
      {"launcher", "G", "A small missile pod on one shoulder; heavy-weapons troopers."},
      {"cowl", "GSN", "An armoured collar plate over the shoulders and upper chest; officers, guardians."},
    }},
    {"hip", {
      {"scabbard", "GNV", "A sword in a scabbard at the left hip; knights, officers, duellists."},
      {"dagger", "TVRGL", "A sheathed dagger on the belt; nearly everyone in rough times."},
      {"pouches", "TLVNS", "A leather satchel and a coin purse on the belt; merchants, travellers, shoppers."},
      {"potions", "SV", "Three corked flasks of glowing liquid on the belt; alchemists, healers."},
      {"lantern", "LVGS", "A small lit lantern hung from the belt; night watchmen, miners, travellers."},
      {"horn", "VGLP", "A drinking horn on a cord; hunters, revellers, northerners."},
      {"holster", "GR", "A pistol in a leather hip holster; police, guards, criminals."},
      {"radio", "GLS", "A handheld two-way radio clipped at the hip; security, site foremen, paramedics."},
      {"canteen", "VLG", "A covered water flask; hikers, soldiers, field workers."},
      {"tools", "L", "A leather pouch of hand tools with a hammer in its loop and a wrench in a ring; carpenters, fitters, farriers."},
      {"wrench", "L", "A big spanner hung in a loop on the belt; mechanics, fitters, engineers."},
      {"flashlight", "LGSV", "A heavy torch in a belt holder; guards, inspectors, mechanics."},
      {"fannypack", "TVPL", "A small zipped bag worn at the hip; tourists, market traders, runners."},
      {"keys", "LTG", "A bunch of keys on a chain; caretakers, jailers, drivers."},
      {"blaster", "GR", "An energy pistol in a hard holster; troopers, guards, smugglers."},
      {"cells", "LGS", "A carrier of glowing power cells; technicians, gunners."},
      {"datapad", "STLNG", "A slate computer in a belt sleeve; clerks, inspectors, medics, officers."},
      {"grenades", "GR", "Three pulse grenades on webbing; assault troopers."},
      {"daggers", "GRV", "A dagger in its sheath on either hip, their hilts forward; knife fighters, assassins, scouts."},
      {"hatchet", "LGVR", "A hand axe through an iron ring on the belt; foresters, raiders, foot soldiers."},
      {"mace", "G", "A flanged mace hung head down in a ring at the left hip; men-at-arms, watchmen, guards of a temple."},
    }},
    {"wear", {
      {"patched", ANYONE, "Sewn-on patches over worn places; the poor, the thrifty, hard-working clothes."},
      {"stitched", ANYONE, "Rough visible stitches closing old tears; clothes mended by hand."},
      {"taped", ANYONE, "Strips of tape over rips and splits; a quick repair."},
      {"battered", ANYONE, "Patches, stitches and tape together; clothes that have been through everything."},
    }},
  };
  return about;
}

struct Among { const char* slot; List<const char*> ids; };

/** Parts that are a weapon or carry one get the `weapon` tag, so a crowd can be picked unarmed. */
const List<Among>& WEAPONS() {
  static const List<Among> weapons{
    {"back", {"quiver", "sword", "shield", "bow", "axe", "rifle", "carbine", "crossbow"}},
    {"hip", {"scabbard", "dagger", "holster", "blaster", "grenades", "daggers", "hatchet", "mace"}},
    {"shoulders", {"launcher"}},
    {"belt", {"gunbelt"}},
    {"harness", {"bandolier"}},
  };
  return weapons;
}

/** What is mostly worn on one frame; a part's own `frame` wins. */
const List<Among>& FEMININE() {
  static const List<Among> worn{{"top", {"dress", "crop"}}, {"bottom", {"skirt", "longskirt"}}, {"boots", {"heels"}}, {"neck", {"choker"}}, {"mask", {"veil"}}};
  return worn;
}
const List<Among>& MASCULINE() {
  static const List<Among> worn{{"bottom", {"kilt", "loincloth"}}, {"neck", {"tie", "bowtie"}}};
  return worn;
}

/** Calls `each` with the parts of a list that there are. */
template <class F> void among(const List<Among>& list, F each) {
  for (const Among& a : list)
    for (const char* id : a.ids)
      if (PartDef* def = getPart(a.slot, id)) each(*def);
}

void fillIn() {
  for (const AboutSlot& s : ABOUT())
    for (const About& a : s.parts) {
      PartDef* def = getPart(s.slot, a.id);
      if (!def) continue;
      if (def->about.empty()) def->about = a.about;
      if (a.walks != ANYONE && !def->walks) def->walks = walksOf(a.walks);
    }
  among(WEAPONS(), [](PartDef& def) { if (!def.tagged("weapon")) def.tags.push_back("weapon"); });
  among(FEMININE(), [](PartDef& def) { if (def.frame.empty()) def.frame = "feminine"; });
  among(MASCULINE(), [](PartDef& def) { if (def.frame.empty()) def.frame = "masculine"; });
}

}  // namespace

}  // namespace fx::parts

namespace fx {
void bring_parts_about() { parts::fillIn(); }
}  // namespace fx
