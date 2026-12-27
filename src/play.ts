import type { AnimationAction, AnimationClip } from 'three';
import type { CarryId } from './carry';
import { resolveBody } from './core/params';
import { Figure, StartOptions } from './figure';
import { fits, GameData, levelsOf } from './game/data';
import { clipOf } from './game/pack';
import { personBody, personOf } from './person';
import { resolveStyle, styledBody } from './style';

/**
 * `flexoid/play`: the light door, for a game that shows figures and makes none. The builds were made beforehand
 * (`Flexoid.gameData`, `packGame`, by a script or in a tool of the game's), and what makes them is not sent along: no
 * wardrobe, no props, no bake, no clips of the library's. The figure of a build does here what it does as a `Flexoid`:
 *
 *   import { InkRenderer, PlayFigure, unpackGame } from 'flexoid/play';
 *   const figure = PlayFigure.fromGameData(unpackGame(bytes), { share: true });
 *   scene.add(figure.object);
 *   figure.bones.Head.rotation.y = 0.4;      // a motion of your own, or figure.play('Walk') of a build that has the clip
 *   figure.expression.face = 'grin';
 *   figure.hold(sword, 'R');
 *   figure.update(dt);                       // every frame, after the bones are turned
 *
 * It must stay light: `tests/play.test.ts` looks at what this file brings along.
 */

/** A clip that came with the build, or one of the game's own. */
export interface PlayClipOptions extends StartOptions {
  /** A clip of the build's, the other way round, left for right: where the build has it so. Left out, the way it is there. */
  mirror?: boolean;
}

/**
 * The figure of a game build that is made (`Flexoid.gameData`), as `Flexoid.fromGameData` gives it, less all that
 * would make it another: it is not changed (`setPart`, `setColor`, `setBody`), and what the build was made without
 * it does not have. That is a face that moves (make the build with `face: true`), a sword that is drawn (with the
 * things out: `'all'`) and the library's clips (name them: `Flexoid.gameData(config, game, undefined, 'all', ['Walk'])`).
 */
export class PlayFigure extends Figure {
  private clips = new Map<string, AnimationClip>();
  private current: string | null = null;

  /** `share`: figures made so of the same `data` show the same geometry, materials and texture (see `Flexoid.fromGameData`). */
  constructor(data: GameData, opts: { share?: boolean } = {}) {
    super('Flexoid');
    const builds = levelsOf(data), { config, out } = builds[0].source;
    this.sharing = !!opts.share;
    this.style = resolveStyle(config.style);
    this.detail = config.detail ?? 1;
    this.leftHanded = config.leftHanded === true;
    this.missing = config.missing ?? null;
    for (const [slot, v] of Object.entries(config.parts ?? {})) if (v) this.parts[slot as keyof typeof this.parts] = typeof v === 'string' ? { id: v } : v;
    for (const id of out) this.out.add(id as CarryId);
    this.ladder = builds.map((d) => ({ game: d.source.game, face: d.source.face }));
    builds.slice(1).forEach((d, i) => this.parked.set(i + 1, { data: d, share: this.sharing }));
    this.fit(styledBody(resolveBody(config.body, personBody(personOf(config)), config.caricature === true), this.style.shape));
    fits(data, this.stance.skeleton);
    this.show({ data, share: this.sharing });
    this.gripAid(data.aid ?? null);
    this.refreshThings(null);
    for (const c of data.clips ?? []) this.clips.set(c.name + (c.mirror ? '~' : ''), clipOf(c));
  }

  /** The same as `new PlayFigure(data, opts)`, by the name `Flexoid` has for it. */
  static fromGameData(data: GameData, opts: { share?: boolean } = {}): PlayFigure {
    return new PlayFigure(data, opts);
  }

  /** (every level a build has is at hand from the start) */
  protected build(): this {
    throw new Error('A figure of `flexoid/play` shows the builds it was given and makes none');
  }

  /** The names of the clips that came with the build (`GameData.clips`). */
  get clipNames(): string[] {
    return [...new Set([...this.clips.values()].map((c) => c.name))];
  }
  /** A clip that came with the build, or null. `mirror`: the one for that side; left out, the one that is there. */
  getClip(name: string, mirror?: boolean): AnimationClip | null {
    const way = (m: boolean) => this.clips.get(name + (m ? '~' : '')) ?? null;
    return mirror === undefined ? (way(false) ?? way(true)) : way(mirror);
  }

  /**
   * Play a clip in place of the one before: one that came with the build, by its name, or an `AnimationClip` of the
   * game's own, whose tracks go by the names of the bones (`Hips.position`, `Spine.quaternion`). A clip of the
   * library's has its moments told (`onMark`), its thing drawn and put away (`handling`) and its face worn, as with a
   * `Flexoid`. A clip loops unless it says that it does not (`userData.loop`, which the library's have), or `loop` does.
   */
  play(clip: string | AnimationClip, opts: PlayClipOptions = {}): AnimationAction {
    const c = typeof clip === 'string' ? this.getClip(clip, opts.mirror) : clip;
    if (!c) throw new Error(`The build has no clip "${clip as string}"${opts.mirror === undefined ? '' : ' for that side'}: name it when the build is made (Flexoid.gameData)`);
    this.current = c.name;
    return this.start(c, opts.loop ?? (c.userData?.loop as boolean | undefined) ?? true, opts);
  }

  /** The clip that plays (one that has run out is still it, held at its end). */
  get playing(): string | null {
    return this.current;
  }
  /** How many seconds into it that clip is; 0 where none plays. */
  get clipTime(): number {
    return this.action?.time ?? 0;
  }

  override stop(): void {
    this.current = null;
    super.stop();
  }

  /** A frame further, `dt` in seconds: the clip, then body language, the hands on what they hold, and the face. Call it once a frame, after the bones are turned where the motion is your own. */
  update(dt: number): void {
    const action = this.action, from = action?.time ?? 0;
    this.cross(dt);
    this.stay(dt);
    this.mixer.update(dt);
    this.limber(dt);
    this.look(dt, action);
    if (action && this.current !== null) this.passed(action, from, this.current);
  }
}

export type { Figure, StartOptions } from './figure';
export { gameBuffers, gameMeshes, gameSettings, tintGame } from './game/data';
export type { GameArrays, GameBuild, GameChannel, GameData, GameMesh, GameOptions } from './game/data';
export { clipOf, unpackGame } from './game/pack';
export type { ClipData } from './game/pack';
export { INK_ID, inkRole, InkRenderer, inkRoles } from './ink';
export type { InkBend, InkFinish, InkOptions, InkRole } from './ink';
export { heldShader, PaintHold, unAces } from './paint';
export type { PaintHoldOptions } from './paint';
export { Hologram, hologramShader } from './hologram';
export type { HologramOptions } from './hologram';
export { cullFigure } from './cull';
export { resolveStyle, STYLES, styleScene } from './style';
export type { SceneLook, Style, StyleName, StyleOption } from './style';
export { BONE_DEFS, BONE_NAMES, CLOTH_BONES, HANG_BONES, HELPER_BONES, TURN_BONES } from './core/bones';
export type { BoneName, HelperBone } from './core/bones';
export { Expression, EXPRESSION_FAMILIES, EXPRESSIONS, EYE_SHAPES, FACE_NAMES, FACE_SHAPES, GAZE, GLANCES, HEAD_SHAPES, SPEECH_PACE, faceAt, speechOf } from './expression';
export type { FaceFamily, FaceKey, FaceName, FaceShape, FaceTrack, Glance } from './expression';
export { Bearing, BEARING_NAMES, BEARINGS, BODY_LANGUAGE } from './bearing';
export type { BearingName, BodyLanguage } from './bearing';
export { girthOf, HandGrip } from './hold';
export type { Fist, Girth, Hand, HoldOptions } from './hold';
export { bestGrip, graspsFor, gripOn } from './handling';
export type { Grasp, Grip, Handling } from './handling';
export { CARRY_IDS, CARRY_NAMES } from './carry';
export { HURTS, layPatches, PATCH_KINDS, PATCH_SITES, woundsOf } from './patch';
export type { Hurt, Patch, PatchKind, PatchSite } from './patch';
export type { Carry, CarryId, CarryInfo } from './carry';
export { marksPassed } from './anim/gait';
export type { ClipMark, MarkKind } from './anim/gait';
