#include "respond.h"

#include "afoot.h"
#include "chores.h"
#include "company.h"
#include "facing.h"
#include "greetings.h"
#include "roped.h"

namespace fx::anim {
namespace {

/** A response as it is written down; when it starts comes of the clip it is one to (`made`). */
enum class As : uint8_t { struck, guard, evade, join, answer };
struct Row {
  As as;
  std::string_view clip;
  /** When it starts, where that is said: for one that keeps off or gets away, how long before the blow. */
  Opt<double> time{};
  Opt<Bone> at{};
  std::string_view touch{};
  Opt<double> comes{};
  /** How far apart the two are for this one, where that is not what the others of the clip have. */
  Opt<double> apart{};
};
/** What there is to say of a response besides when it starts. */
struct More { std::string_view touch{}; Opt<double> comes{}; };

/** The blow lands: the response begins so that its `struck` mark is on the clip's `strike` (or `launch`). */
constexpr Row struck(std::string_view clip, Bone at = Chest) { return {As::struck, clip, {}, at}; }
/** Kept off: the arms are up `lead` seconds before the blow, or at the response's own `struck` mark. */
constexpr Row guard(std::string_view clip, double lead = 0.4) { return {As::guard, clip, lead}; }
constexpr Row evade(std::string_view clip, double lead = 0.25) { return {As::evade, clip, lead}; }
/** Done together: the hands are on each other at the same moment (a `reach`, or the `release` of what is handed over). */
constexpr Row join(std::string_view clip, Opt<double> after = {}, More more = {}) { return {As::join, clip, after, {}, more.touch, more.comes}; }
constexpr Row answer(std::string_view clip, double after = 0.5, More more = {}) { return {As::answer, clip, after, {}, more.touch, more.comes}; }

/** When a clip has its first mark of these kinds. */
Opt<double> when(std::string_view name, std::initializer_list<std::string_view> kinds) {
  for (const ClipMark& m : CLIP_INFO().at(name).marks) if (includes(kinds, m.kind)) return m.t;
  return {};
}

/** The response to a clip, the two so far apart. */
Response made(const ClipName& of, const Row& row, double apart) {
  Response r{.clip = Str(row.clip), .at = row.at, .apart = row.apart.value_or(apart), .touch = Str(row.touch), .comes = row.comes};
  const auto blow = [&] { return when(of, {"strike", "launch"}).value_or(0); };
  switch (row.as) {
    case As::struck: r.as = "struck", r.after = blow() - when(row.clip, {"struck"}).value_or(0); break;
    case As::guard: r.as = "guard", r.after = blow() - when(row.clip, {"struck"}).value_or(*row.time); break;
    case As::evade: r.as = "evade", r.after = blow() - *row.time; break;
    case As::join: r.as = "join", r.after = row.time ? *row.time : when(of, {"reach", "release"}).value_or(0) - when(row.clip, {"reach"}).value_or(0); break;
    case As::answer: r.as = "answer", r.after = *row.time; break;
  }
  return r;
}

/** What a clip brings about, all of it at one distance. */
struct Rows { double apart = 0; List<Row> rows; };
Rows at(double apart, std::initializer_list<Row> rows) { return {apart, rows}; }

constexpr double TALK = 1.1;
/** What a blade or a club is answered with. */
Rows armed(double apart, std::initializer_list<Row> more = {}) {
  Rows r = at(apart, {struck("Hit"), struck("Knockdown"), struck("Die"), guard("Parry"), guard("Block"), evade("Dodge")});
  r.rows.insert(r.rows.end(), more.begin(), more.end());
  return r;
}
/** Under a blow that comes in high: down a good third of a second before it. */
constexpr Row duck = evade("Duck", 0.35);
/** A hand on the shoulder of someone who is low. */
Rows comfort() { return at(0.8, {answer("Comfort", 0.6, {.touch = "shoulder"})}); }
/** What a shot or a spell is answered with, from across a room. */
Rows shot(double apart) { return at(apart, {struck("Hit"), struck("Knockdown"), struck("Die"), evade("Dodge")}); }

/** What each clip brings about, as it is written down here. */
struct Written : Named<Rows> {
  /** These take nobody else. */
  void none(std::initializer_list<std::string_view> clips) { for (const auto clip : clips) (*this)[clip]; }
};

void standing(Written& r) {
  // standing about, getting about: nobody else is needed
  r.none({"TPose", "Idle", "AtEase", "Captive", "Cuffed"});
  r["Cuff"] = at(0.8, {answer("Cuffed", 0)});
  r.none({"Sit", "Crouch", "Kneel", "KneelBoth", "Squat", "SitKnees", "SitFloorCross", "Faint", "Hide", "TieBoot", "KickBall", "WaveFlag"});
  r["BearStandard"] = at(3, {answer("Salute", 0.8)});
  r.none({"RollDice", "PickFruit", "Feed"});
  r["Sing"] = at(2.2, {answer("Listen", 0.3), answer("Clap", 3.2)});
  r["Jeer"] = at(0.95, {answer("Angry", 0.4), answer("Sad", 0.5), answer("Shrug", 0.6)});
  r.none({"CarryTray", "PlayPipe", "Grind", "Drum", "Photograph", "Pet", "Deal", "Weigh", "FanSelf"});
  r["Announce"] = at(2.5, {answer("Listen", 0.5), answer("Clap", 3), answer("Cheer", 3.2)});
  r["Lecture"] = at(1.6, {answer("Nod", 2), answer("Think", 1.5)});
  r["Preach"] = at(3, {answer("Listen", 0.5), answer("Pray", 5.6)});
  r["Haggle"] = at(TALK, {answer("Haggle", 0.6), answer("Shrug", 1.2), answer("ShakeHead", 1)});
  r["BlowHorn"] = at(1.5, {answer("LookAround", 1), answer("Startled", 0.3)});
  r.none({"Knead", "ScrubFloor"});
  r["Greet"] = at(1.1, {answer("Greet", 0.3), answer("Bow", 0.5), answer("Nod", 1)});
  r["Kowtow"] = at(2.6, {answer("Nod", 0.6), answer("Beckon", 0.4)});
  r["Toast"] = at(TALK, {answer("Toast", 0.3)});
  r["Bless"] = at(TALK, {answer("Pray", 0.6)});
  r.none({"Wake", "SearchBody"});
  r["Drag"] = at(DRAGGED, {join("Dragged", 0)});
  r["Dragged"] = at(DRAGGED, {join("Drag", 0)});
  r.none({"Wash", "Sleep", "Lie", "SitGround", "Lean", "ArmsCrossed", "HandsOnHips", "Wait", "Stretch", "Meditate", "Stand", "StandEasy", "HandsClasped", "SitDown", "StandUp"});
  r.none({"Amble", "Saunter", "Walk", "Stride", "Jog", "Run", "Dash", "Bounding", "Soaring", "Sneak", "Push", "Carry", "WalkBack", "StrafeLeft", "StrafeRight"});
  for (const auto& [name, def] : FACING()) r[name];
  r.none({"Sprint", "TurnLeft", "TurnRight", "Limp", "Pull", "Shamble", "March", "Wade", "Balance", "Stroll", "Wounded", "Skip", "Drunk"});
  r.none({"Jump", "JumpHigh", "Hop", "HopHigh", "Leap", "LeapHigh", "Bound", "BoundHigh", "Soar", "SoarHigh", "Climb", "Fall", "Dodge", "DodgeBack", "DodgeLeft", "DodgeRight", "DodgeBackLeft", "DodgeBackRight", "DodgeAheadLeft", "DodgeAheadRight", "DodgeRoll", "Land", "Roll", "Slide", "Crawl", "Swim", "Tread", "Hang", "Mantle", "ClimbUp", "Vault", "Flip", "Fly"});
}

void telling(Written& r) {
  // a look at the time, at somebody: they have been told
  r["CheckWatch"] = at(TALK, {answer("Shrug", 1.4), answer("Nod", 1.4)});

  // talk
  r["Wave"] = at(2.5, {answer("Wave"), answer("Nod", 0.8)});
  r["Bow"] = at(1.4, {answer("Bow", 0.3), answer("Nod", 1)});
  r["Talk"] = at(TALK, {answer("Nod", 1), answer("Listen", 0.2), answer("Talk", 0.2), answer("ShakeHead", 1.2), answer("Shrug", 1.2), answer("Laugh", 1.5), answer("Think", 1), answer("Argue", 0.8)});
  // said low, for a camera on the face: answered as talk is, and listened to
  r["TalkLow"] = at(TALK, {answer("Listen", 0.2), answer("Nod", 1), answer("TalkLow", 0.2), answer("TalkClasped", 0.3), answer("ShakeHead", 1.2), answer("Shrug", 1.2), answer("Laugh", 1.5), answer("Think", 1)});
  r["TalkClasped"] = at(TALK, {answer("Listen", 0.2), answer("Nod", 1), answer("TalkClasped", 0.2), answer("TalkLow", 0.3), answer("ShakeHead", 1.2), answer("Shrug", 1.2), answer("Think", 1)});
  // listening asks nothing of the one who talks
  r.none({"Listen", "Nod", "ShakeHead", "Shrug"});
  r["Point"] = at(TALK, {answer("LookAround", 0.6), answer("Nod", 0.9)});
  r["Clap"] = at(1.6, {answer("Bow", 0.3), answer("Cheer", 0.3)});
  r["Salute"] = at(1.4, {answer("Salute", 0.3), answer("Nod", 0.9)});
  r["ThumbsUp"] = at(TALK, {answer("ThumbsUp"), answer("Nod", 0.7)});
  r["Beckon"] = at(2.5, {answer("Walk", 0.9, {.comes = 1}), answer("Nod", 0.9), answer("ShakeHead", 0.9), answer("Wave", 0.8)});
  r["Halt"] = at(1.5, {answer("Startled", 0.3), answer("Shrug", 0.7), answer("Nod", 0.8)});
  r["Handshake"] = at(0.75, {join("Handshake"), answer("ShakeHead", 0.5)});
  r["HighFive"] = at(0.85, {join("HighFive")});
  r.none({"Phone"});
  r["Argue"] = at(TALK, {answer("Argue", 0.4), answer("Shrug", 1), answer("Angry", 0.6), answer("Halt", 0.8)});
  r.none({"Comfort"});
  r["Hug"] = at(0.5, {join("Hug", 0, {.touch = "back"}), answer("Halt", 0.2)});

  // feelings shown at someone
  r["Dance"] = at(1.4, {answer("Dance", 0), answer("Clap", 0.4), answer("Laugh", 0.6)});
  r["Cheer"] = at(TALK, {answer("Cheer", 0.2), answer("Clap", 0.3)});
  r.none({"Think", "LookAround"});
  r["Laugh"] = at(TALK, {answer("Laugh", 0.4), answer("Angry", 0.6), answer("Shrug", 0.8)});
  r["Sad"] = comfort();
  r["Angry"] = at(TALK, {answer("Scared", 0.3), answer("Halt", 0.4), answer("Shrug", 0.7), answer("Angry", 0.4)});
  r.none({"Startled"});
  r["Cry"] = comfort();
  r.none({"Facepalm", "Yawn", "Scared", "Shiver", "Tired"});
  r["Flex"] = at(1.4, {answer("Clap", 1), answer("Laugh", 1), answer("Flex", 1.2)});
  r["Taunt"] = at(1.6, {answer("Angry", 0.6), answer("Taunt", 1.2), answer("Laugh", 0.8), answer("Shrug", 0.8)});
  r["Defeat"] = at(1.6, {answer("Cheer", 0.4), answer("Laugh", 0.6), answer("Comfort", 0.8, {.touch = "shoulder"})});
  r.none({"HandsUp"});
}

void handling(Written& r) {
  // things handled
  r["BowDeep"] = at(1.6, {answer("BowDeep", 0.3), answer("Bow", 0.4), answer("Nod", 1)});
  r["FistSalute"] = at(0.9, {answer("FistSalute", 0.3), answer("Salute", 0.4), answer("Nod", 0.8)});
  r.none({"CountFingers"});
  r["HandOnHeart"] = at(1.4, {answer("HandOnHeart", 0.4), answer("Nod", 0.9)});
  r.none({"Peek", "OpenDoor", "Knock", "PressButton", "Swipe", "PullLever", "WarmHands", "Pray", "TellBeads"});
  r["Whistle"] = at(8, {answer("Wave", 0.8), answer("LookAround", 0.4)});
  r.none({"Attention", "Sneeze", "Cough"});
  r["Shout"] = at(6, {answer("Wave", 0.6), answer("Shrug", 0.8)});
  r["BlowWhistle"] = at(6, {answer("Listen", 0.9), answer("Shrug", 1.2)});
  r["Whisper"] = at(0.55, {answer("Listen", 0.2), answer("Nod", 2.2)});
  r.none({"Count"});
  r["Curtsy"] = at(1.4, {answer("Bow", 0.4), answer("Nod", 1)});
  r.none({"PickUp", "Lift", "Interact", "Drink", "Swig", "Eat", "Read", "Type", "Catch", "Take", "Search", "Drive", "Ride", "GlovesOff"});
  r["Give"] = at(0.95, {join("Take"), answer("ShakeHead", 0.6)});
  r["ShowPapers"] = at(1.1, {answer("Nod", 1.4), answer("ShakeHead", 1.4)});
  // the thing is a quarter of a second in the air
  r["Bat"] = at(2.5, {evade("Dodge"), struck("Hit")});
  r["Throw"] = at(3, {join("Catch", when("Throw", {"launch"}).value_or(0) + 0.25 - when("Catch", {"reach"}).value_or(0)), evade("Dodge", 0), struck("Hit")});
  r.none({"Chop", "ChopLog", "Mine", "Dig", "Hammer", "Chisel", "Fish", "Gather", "Water", "Repair"});
  r.none({"ClimbRope", "Rappel", "ZipLine", "Parachute", "Ski", "Skate", "Dive", "RidePillion", "Mount", "Dismount", "DriveCart"});
  r["Waltz"] = at(WALTZ.apart, {join("WaltzFollow", 0)});
  r["WaltzFollow"] = at(WALTZ.apart, {join("Waltz", 0)});
  r["CarryBody"] = at(SLUNG_OVER, {join("CarriedBody", 0)});
  r["CarriedBody"] = at(SLUNG_OVER, {join("CarryBody", 0)});
  // (whoever carries, and whoever is carried: where the one is in the other's hold is worked out from both bodies, `world/borne.h`)
  r.none({"StandGrave", "SitCold", "LieSick", "LastBreath", "SitBedside", "LowerRope", "PileStone", "TakeSlow", "EatHungry", "WalkLaden", "PlayGround"});
  r.none({"SitLap", "OnArm", "HoldChild", "InArms", "BearInArms", "BorneByTwo", "BearShoulders", "LeanOn", "PropUp", "BearLegs", "BearPole"});
  r.none({"Dress", "RingDance"});
  r["FolkDance"] = at(1.6, {answer("FolkDance", 0), answer("Clap", 0.4), answer("Laugh", 0.6)});
  r["Auction"] = at(3, {answer("Nod", 1), answer("ShakeHead", 1.4), answer("Think", 0.5)});
  r["MimeWall"] = at(2, {answer("Laugh", 1), answer("Clap", 1.5)});
  r.none({"Fold", "Shear"});
  r.none({"Iron", "Spin", "Knit", "Comb", "Shave", "Stamp", "PaintPicture", "GrindQuern", "WashClothes", "Dust"});
  r.none({"Churn", "Plough", "Winnow", "Bore", "Plane", "File", "Weave", "ThrowPot", "Pan", "SetTrap", "Pole", "Steer"});
  r.none({"Float", "PushOff", "MagWalk", "JetHover", "JetDash"});
  r["Teleport"] = at(4, {answer("Startled", 0.1)});
  r.none({"Stasis", "Levitate", "Console", "Hack"});
  r["OpenHand"] = at(5, {answer("OpenHand", 0.9), answer("Nod", 1.2)});
  r["ClaspArm"] = at(CLASPED, {join("ClaspArm"), answer("ShakeHead", 0.5)});
  r["SweepBow"] = at(2.5, {answer("SweepBow", 0.6), answer("Curtsy", 0.6), answer("Nod", 1)});
  r["TipHat"] = at(4, {answer("TipHat", 0.5), answer("Nod", 0.7)});
  r["FistBump"] = at(BUMPED, {join("FistBump")});
  r["FlickSalute"] = at(5, {answer("FlickSalute", 0.5), answer("Wave", 0.6)});
  r["Serve"] = at(8, {evade("Dodge")});
  r["Swing"] = at(6, {answer("Clap", 0.8), evade("Duck")});
  r.none({"PressBar", "PlayTrumpet", "PlayPanpipes", "Game", "Drip", "Peer", "ChalkUp", "BearStretcher", "Protest"});
  r["PlantFlag"] = at(3, {answer("Salute", 0.8), answer("Cheer", 0.6)});
  r.none({"Signal", "Blow"});
  r["Plunge"] = at(6, {answer("Startled", 0.25), evade("Duck")});
  r["SkipRope"] = at(4, {answer("Clap", 0.6)});
  r.none({"FlyKite"});
  r["PlayBagpipes"] = at(4, {answer("Dance", 0.7), answer("Clap", 0.8)});
  r["PlayAccordion"] = at(3, {answer("Dance", 0.7), answer("Clap", 0.8)});
  r.none({"ListenChest", "Dowse", "PickLitter", "BlowLeaves", "SwingCenser", "CastLots", "Shake"});
  r["HoldRegalia"] = at(3, {answer("Bow", 0.8), answer("Kneel", 0.8)});
  r["Couch"] = at(4, {evade("Dodge")});
  r["ShoulderFire"] = at(8, {struck("Knockdown"), struck("Die"), evade("Dodge"), duck});
  r["Falcon"] = at(2.7, {answer("LookAround", 0.4), answer("Point", 0.8)});
  r["RingBell"] = at(5, {answer("Listen", 0.9), answer("LookAround", 0.4)});
  r["Cradle"] = at(1.1, {answer("Listen", 0.5), answer("Nod", 0.8)});
  r["SipTea"] = at(1.4, {answer("SipTea", 0.8), answer("Nod", 1)});
  r.none({"Lead", "Span", "Ramrod", "SwapCell", "SetBeacon"});
  r["Scry"] = at(1.1, {answer("Listen"), answer("Startled", 0.4)});
  r.none({"Dribble"});
  r["Juggle"] = at(2.2, {answer("Clap", 0.6), answer("Laugh", 0.6)});
  r.none({"ThrowHook", "Hose", "CastNet"});
  r["Lasso"] = at(4.6, {answer("Stumble", ROPE_THROWS.noose + 1), answer("Startled", ROPE_THROWS.noose + 0.6), evade("Dodge")});
  r.none({"Hoe", "Mow", "Saw", "Paddle", "Fiddle", "PlayLute", "Smoke", "Conduct", "Reap", "ReadMap", "Paint", "Sow", "Haul", "Plant", "Weld", "Fry", "RollDough", "Cycle", "Curl", "Measure", "Pitch", "Milk", "HangWash", "Barrow", "Snip", "Pump", "Thresh", "Lay", "Jackhammer", "Chainsaw", "Drill", "Row", "Wring", "Forge", "Sew"});
  r["PresentArms"] = at(1.6, {answer("Salute", 0.4)});
  r.none({"Stir", "Slice", "Sweep", "Wipe", "Write", "TakeNotes", "Lever", "Prune", "CarryHung", "Spray", "StrikeLight", "CarryCrook", "SetDownPail", "TakeUpPail", "CarryShoulder", "CarryArms", "ShoulderSack", "SetDownSack"});
  // the other one has the sack's other shoulder and hauls when this one eases: the sack between them, 0.46 m before each
  r["TugSack"] = at(0.92, {join("TugSack", 0.75)});
  // (poured into the cup in the other hand. Into a cup a second flexoid holds out would be an answer here: no clip holds one out and keeps it there yet)
  r.none({"Pour", "PourJug"});
  // the cup is out before the kettle is over it, and stays until the stream is cut off: the two 0.85 m apart
  r["PourOut"] = at(CUP.apart, {join("OfferCup", -0.15)});
  r["OfferCup"] = at(CUP.apart, {join("PourOut", 0.15)});
  r.none({"Examine", "Inject", "ReadCompass", "Text"});
  // whoever stands by wants to know at what: once the glass is at the eye they look out the same way
  r["Binoculars"] = at(TALK, {answer("LookAround", 1.2)});
  r.none({"ReadGauge"});  // a reading is the reader's own business
  r["Spyglass"] = at(TALK, {answer("LookAround", 1.2)});
}

void fighting(Written& r) {
  // a fight with bare hands
  r["Punch"] = at(0.8, {struck("Hit"), struck("HitHead", Head), struck("HitGut", Hips), struck("Knockdown", Head), struck("Die"), guard("Block"), guard("Parry"), guard("Guard"), evade("Dodge"), duck});
  r["Uppercut"] = at(0.62, {struck("HitHead", Head), struck("Knockdown", Head), guard("Block"), evade("Dodge")});
  r["Kick"] = at(0.75, {struck("HitGut", Hips), struck("Knockdown", Hips), guard("Block"), evade("Dodge")});
  r["Roundhouse"] = at(0.85, {struck("HitHead", Head), struck("Knockdown", Head), guard("Block"), evade("Dodge"), duck});
  r["Shove"] = at(0.7, {struck("Stagger"), struck("Knockdown"), guard("Block"), evade("Dodge")});
  // the shoulder lands a long step from where it set off, at the belt: the other goes over, or is carried back, or is not there
  r["Tackle"] = at(0.95, {struck("Knockdown", Hips), struck("Stagger", Hips), evade("Dodge")});
  // and with something in the hand
  r["Attack"] = armed(1.1, {duck});
  r["Slash"] = armed(1.1, {duck});
  r["CutAcross"] = armed(1.2, {duck});
  r["CutBack"] = armed(1.2, {duck});
  r["CutDown"] = armed(1.3);
  r["HewAcross"] = armed(1.7, {duck});
  r.none({"BladeParry"});
  r["Riposte"] = armed(1.3);
  r["ReverseStab"] = armed(1);
  // (they stand with their back to it)
  // (on the move)
  r["CutQuick"] = armed(1.3);
  r["HewQuick"] = armed(1.6);
  r["StaffQuick"] = armed(1.8);
  r["StabQuick"] = armed(1.2);
  r["CastQuick"] = shot(4);
  r["BurstQuick"] = shot(4);
  r.none({"ChannelQuick"});
  r["PunchQuick"] = at(0.8, {struck("Hit"), struck("HitHead", Head), struck("HitGut", Hips), struck("Knockdown", Head), struck("Die"), guard("Block"), guard("Parry"), guard("Guard"), evade("Dodge"), duck});
  r["BackStab"] = at(0.62, {struck("Die"), evade("Dodge")});
  r["TwinCut"] = armed(1.05);
  r["HewBack"] = armed(1.7, {duck});
  r["HewDown"] = armed(1.6);
  r["StaffSweep"] = armed(1.9, {duck});
  r["StaffButt"] = armed(1.3);
  r["StaffDown"] = armed(1.9);
  r["Stab"] = armed(1.15);
  r["Lunge"] = armed(1.5);
  r["ShieldBash"] = at(0.8, {struck("Stagger"), struck("Knockdown"), guard("Block"), evade("Dodge")});
  r["SpearThrust"] = armed(1.9);
  // (wound up, held back and let go: what the whole blow brings about, the letting go does; the other two are seen coming)
  r.none({"SmashReady", "SmashHold"});
  r["SmashStrike"] = at(1.1, {struck("Knockdown"), struck("Die"), guard("Block"), evade("Dodge")});
  r.none({"GreatSlashReady", "GreatSlashHold"});
  r["GreatSlashStrike"] = armed(1.7, {duck});
  r.none({"LungeReady", "LungeHold"});
  r["LungeStrike"] = armed(1.5);
  r.none({"SpearThrustReady", "SpearThrustHold"});
  r["SpearThrustStrike"] = armed(1.9);
  r.none({"ShieldBashReady", "ShieldBashHold"});
  r["ShieldBashStrike"] = at(0.8, {struck("Stagger"), struck("Knockdown"), guard("Block"), evade("Dodge")});
  r.none({"TackleReady", "TackleHold"});
  r["TackleStrike"] = at(0.95, {struck("Knockdown", Hips), struck("Stagger", Hips), evade("Dodge")});
  r.none({"ThrowReady", "ThrowHold"});
  r["ThrowStrike"] = at(3, {struck("Hit"), evade("Dodge")});
  r.none({"ShootReady", "ShootHold"});
  r["ShootStrike"] = shot(5);
  r.none({"CastReady", "CastHold"});
  r["CastRelease"] = shot(4);
  r.none({"CastHighReady", "CastHighHold"});
  r["CastHighRelease"] = shot(4);
  r.none({"CastStaffReady", "CastStaffHold"});
  r["CastStaffRelease"] = shot(4);
  r.none({"CastBroken"});
  r.none({"ChargeLow", "ChargeMid", "ChargeFull"});
  r["ChargeRelease"] = shot(4);
  r.none({"CastGroundReady", "CastGroundHold"});
  r["CastGroundRelease"] = shot(6);
  r.none({"WardReady", "WardHold", "WardEnd"});
  r.none({"ChopReady", "ChopEnd", "MineReady", "MineEnd", "GatherReady", "GatherEnd", "SkinReady", "Skin", "SkinEnd"});
  r.none({"BannerShoulder"});
  r["BannerSet"] = at(3, {answer("Cheer", 0.6), answer("Salute", 0.8)});
  r.none({"BannerTake", "KneelArmedReady", "KneelArmedHold", "KneelArmedEnd"});
  r.none({"Fainted", "FaintWalk", "RiseWeak", "WeakStand", "WeakWalk", "HurtStand", "HurtWalk", "HoldStiff", "HoldSide", "HungryIdle", "CastFails", "CastStaffFails"});
  r.none({"BandageArmReady", "BandageArmHold", "BandageArmEnd", "BandageSideReady", "BandageSideHold", "BandageSideEnd", "BandageThighReady", "BandageThighHold", "BandageThighEnd"});
  r.none({"TendHold", "StitchHold"});
  r["TendStandHold"] = at(0.66, {answer("HoldStill", 0)});
  r.none({"LieStill", "HoldStill", "MendReady", "MendHold", "MendEnd", "MendStandReady", "MendStandHold"});
  r["MendStandEnd"] = at(0.66, {answer("Nod", 0.5)});
  r.none({"CarryBlade", "CarryReversed", "CarryShield", "RaiseShield", "BraceShield", "PlantShield", "TakeUpShield", "SetSnare", "CarryStaff", "CarryGreat", "CarryCrossbow", "ShieldGuard", "SpearGuard", "ShieldBlock", "HoldTorch", "RaiseLantern", "Umbrella", "Strum"});
  r["StaffStrike"] = armed(1.9, {duck});
  r["Crack"] = at(2.6, {struck("Hit"), struck("HitHead", Head), answer("Startled", 1), answer("Scared", 1), evade("Dodge"), duck});
  r["GreatSlash"] = armed(1.7, {duck});
  r["Smash"] = at(1.1, {struck("Knockdown"), struck("Die"), guard("Block"), evade("Dodge")});
  r.none({"Guard", "Block", "Parry", "Hit", "HitHead", "HitGut", "HitBehind", "HitSide", "Rooted", "Dazed", "WoundedStand", "KnockedBack", "PulledIn", "Die", "Knockdown", "GetUp", "GetUpFront", "KnockdownFront", "KnockdownSide", "GetUpSide", "Slain", "Stunned", "Stagger", "Stumble", "StaggerSide", "Duck"});
}

void fromAfar(Written& r) {
  // from a distance
  r["Cast"] = shot(4);
  r["ThrowSpear"] = shot(6);
  r["Atlatl"] = shot(6);
  r["Sling"] = shot(8);
  r["BlowDart"] = shot(7);
  r["SlingQuick"] = shot(8);
  r["ShootCrossbow"] = shot(7);
  r["ShootBehind"] = shot(8);
  r["Lob"] = at(4.5, {struck("Hit"), answer("Startled", 0.1), evade("Dodge"), duck});
  r["WandCast"] = shot(4);
  r["Shoot"] = shot(5);
  r["FirePistol"] = shot(4);
  r["FireRifle"] = shot(6);
  r["FireKneel"] = shot(6);
  r["FireProne"] = shot(8);
  r["RiseProne"] = at(8, {answer("Scared", 0.5), answer("Dodge", 0.6)});
  r["DropProne"] = at(8, {answer("Duck", 0.4), answer("Hide", 0.4)});
  r["Summon"] = shot(4);
  // held at gunpoint
  r["AimPistol"] = at(3, {answer("HandsUp", 0.4), answer("Scared", 0.4), answer("Halt", 0.5)});
  r["AimRifle"] = at(4, {answer("HandsUp", 0.4), answer("Scared", 0.4), answer("Halt", 0.5)});
  r["AimProne"] = at(8, {answer("Hide", 0.4), answer("Scared", 0.4), answer("Dodge", 0.5)});
  r["AimKneel"] = at(4, {answer("HandsUp", 0.4), answer("Scared", 0.4), answer("Halt", 0.5)});
  r["Rack"] = at(4, {answer("HandsUp", 0.4), answer("Scared", 0.4)});
  r.none({"Reload", "ReloadPistol", "Channel"});
  r["AimCrossbow"] = at(4, {answer("HandsUp", 0.4), answer("Scared", 0.4), answer("Halt", 0.5)});
  r["AimBehind"] = at(6, {answer("Halt", 0.5), answer("Duck", 0.3)});
  r["AimGun"] = at(4, {answer("HandsUp", 0.4), answer("Scared", 0.4), answer("Halt", 0.5)});
  r["FireGun"] = shot(6);
  r["BlindFire"] = at(5, {answer("Duck", 0.1), answer("Scared", 0.3)});
  r["LeanLeft"] = at(4, {answer("HandsUp", 0.5), answer("Duck", 0.3)});
  r["LeanRight"] = at(4, {answer("HandsUp", 0.5), answer("Duck", 0.3)});
  r.none({"RadioGun"});
  r["KickDoor"] = at(0.8, {struck("HitGut", Hips), struck("Knockdown", Hips), guard("Block"), evade("Dodge")});
  r.none({"PlantCharge"});
  r["ThrowGun"] = at(6, {answer("Duck", 1.5), answer("Startled", 1.4)});
  // down but alive: one comes to help, and stands beside (`REVIVE`), not before; the two of a revival start together
  r.none({"DownFall"});
  r["DownAim"] = at(0.78, {answer("ReviveGive", 1)});
  r["DownFire"] = shot(4);
  r.none({"DownDrag", "DownRise"});
  r["ReviveGive"] = at(0.78, {join("ReviveTake", 0)});
  r["ReviveTake"] = at(0.78, {join("ReviveGive", 0)});
  // (and with nothing in anybody's hand, however the one lies: where the two stand to each other is in `ClipInfo.with`)
  r["Fallen"] = at(0.69, {answer("HelpUpGive", 1)});
  r["FallenFront"] = at(0.97, {answer("HelpUpGive", 1)});
  r["FallenSide"] = at(0.69, {answer("HelpUpGive", 1)});
  r.none({"Yield"});
  r["YieldHold"] = at(0.56, {answer("BindHands", 1)});
  r["YieldHard"] = at(0.56, {answer("BindHands", 1)});
  r["YieldAfraid"] = at(0.56, {answer("BindHands", 1)});
  r["YieldBound"] = at(0.56, {join("BindHands", 0)});
  r["BindHands"] = at(0.56, {join("YieldBound", 0)});
  r.none({"YieldKept", "YieldRise", "FleeRun", "FleeCaught"});
  r.none({"StarvedIdle", "StarvedWalk", "StarvedRun"});
  r["StarvedGrab"] = at(0.8, {struck("Stagger"), guard("Block"), evade("DodgeBack")});
  r.none({"StarvedGrabReady", "StarvedGrabHold"});
  r["StarvedGrabStrike"] = at(0.8, {struck("Stagger"), guard("Block"), evade("DodgeBack")});
  r["StarvedBite"] = at(0.8, {struck("Stagger"), struck("Knockdown"), guard("Block"), evade("Dodge")});
  r.none({"StarvedBiteReady", "StarvedBiteHold"});
  r["StarvedBiteStrike"] = at(0.8, {struck("Stagger"), struck("Knockdown"), guard("Block"), evade("Dodge")});
  r.none({"StarvedEatDown", "StarvedEat", "StarvedEatUp", "StarvedReturn"});
  r["StarvedDazed"] = at(1.07, {answer("HandUpGive", 0.6)});
  r.none({"KneesUp"});
  r["HandUpGive"] = at(1.07, {join("HandUpTake", 0)});
  r["HandUpTake"] = at(1.07, {join("HandUpGive", 0)});
  Row front = join("HelpUpTakeFront", 0);
  front.apart = 0.97;
  r["HelpUpGive"] = at(0.69, {join("HelpUpTake", 0), front, join("HelpUpTakeSide", 0)});
  r["HelpUpTake"] = at(0.69, {join("HelpUpGive", 0)});
  r["HelpUpTakeFront"] = at(0.97, {join("HelpUpGive", 0)});
  r["HelpUpTakeSide"] = at(0.69, {join("HelpUpGive", 0)});
  // (one's own hands before one's own eyes: what others see of it is the whole figure's clip, and that has the answers)
  r.none({"ViewIdle", "ViewRaise", "ViewLower", "ViewAim", "ViewUnaim", "ViewFire", "ViewFireAim", "ViewRack", "ViewRackAim", "ViewReload", "ViewReloadEmpty", "ViewShellIn", "ViewShell", "ViewShellOut", "ViewSprintIn", "ViewSprint", "ViewSprintOut", "ViewMelee", "ViewThrow", "ViewInject", "ViewPlant"});

  // from where the body keeps things, and back
  r["DrawCut"] = at(1.15, {struck("HitGut", Hips), struck("Hit", Chest), struck("Knockdown", Chest), evade("Stagger"), guard("Parry")});
  r.none({"DrawSword", "SheatheSword", "DrawDagger", "SheatheDagger", "DrawPistol", "HolsterPistol", "DrawBack", "SheatheBack", "DrawDaggers", "SheatheDaggers", "DrawAxe", "StowAxe", "DrawShield", "StowShield", "DrawStaff", "StowStaff", "DrawCrossbow", "StowCrossbow", "BeltTake", "BeltPut", "SlateTake", "SlatePut"});
  r.none({"HoldItem", "PocketTake", "PocketPut", "BackPocketTake", "BackPocketPut", "BreastPocketTake", "BreastPocketPut", "CoatPocketTake", "CoatPocketPut"});
  r.none({"PouchTake", "PouchPut", "BagTake", "BagPut", "PackTake", "PackPut"});
}

}  // namespace

const Named<List<Response>>& RESPONSES() {
  static const Named<List<Response>> all = [] {
    Written written;
    standing(written), telling(written), handling(written), fighting(written), fromAfar(written);
    Named<List<Response>> out;
    for (const auto& [name, said] : written) {
      List<Response> to;
      for (const Row& row : said.rows) to.push_back(made(name, row, said.apart));
      out.emplace_back(name, std::move(to));
    }
    for (const ClipName& name : CLIP_NAMES()) if (!out.has(name)) throw Refused(name + ": nothing says what it brings about in someone else (anim/respond.cpp)");
    return out;
  }();
  return all;
}

List<Partner> partners(const ClipName& name) {
  const auto join = [](const ClipName& one, const ClipName& two) -> const Response* {
    const List<Response>& all = RESPONSES().at(one);
    const auto r = std::find_if(all.begin(), all.end(), [&](const Response& o) { return o.as == "join" && o.clip == two; });
    return r == all.end() ? nullptr : &*r;
  };
  const auto from = [&](const ClipName& clip) {
    if (const Response* r = join(name, clip)) return r->after;
    const Response* back = join(clip, name);
    return 0 - (back ? back->after : 0);
  };
  List<Partner> all;
  for (const ClipOther& w : CLIP_INFO().at(name).with) all.push_back({w.clip, w.left, w.ahead, w.yaw, from(w.clip)});
  for (const ClipName& clip : CLIP_NAMES()) {
    const Response* r = join(name, clip);
    if (!r) r = join(clip, name);
    if (r && std::none_of(all.begin(), all.end(), [&](const Partner& p) { return p.clip == clip; })) all.push_back({clip, 0, r->apart, 180, from(clip)});
  }
  return all;
}

const List<ClipName>& LEADS() {
  static const List<ClipName> all = [] {
    List<ClipName> names;
    for (const ClipName& name : CLIP_NAMES()) if (!RESPONSES().at(name).empty()) names.push_back(name);
    return names;
  }();
  return all;
}

const Named<StruckBy>& STRUCK() {
  static const Named<StruckBy> all{
    {"light", {"Hit", "HitBehind", "HitSide"}},
    {"heavy", {"Stagger", "Stumble", "StaggerSide"}},
    {"down", {"Knockdown", "KnockdownFront", "KnockdownSide"}},
    {"dead", {"Die", "Slain", "Slain"}},
  };
  return all;
}
StruckAnswer struckFrom(double from, std::string_view how) {
  const StruckBy* by = STRUCK().find(how);
  if (!by) throw Refused("a blow lands \"light\", \"heavy\", \"down\" or \"dead\", not \"" + Str(how) + "\"");
  const double a = fmod(fmod(from, 360) + 540, 360) - 180;
  const char* side = abs(a) <= 45 ? "front" : abs(a) >= 135 ? "behind" : a > 0 ? "left" : "right";
  const bool front = abs(a) <= 45, behind = abs(a) >= 135;
  return {.clip = front ? by->front : behind ? by->behind : by->side, .mirror = !front && !behind && a > 0, .over = how == "light", .side = side};
}

}  // namespace fx::anim
