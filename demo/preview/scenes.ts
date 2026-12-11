// The example scenes the Scene view plays: for each, who is in it, the place, and the sheet that runs it.
import type { FlexoidConfig } from '../../src';
import { breakfast, CASTING, NAMES } from './breakfast';
import { cabin, Cabin, CABIN_CAST, CABIN_NAMES } from './cabin';
import type { Cue, Player, Show } from './cues';
import { drill, DRILL_CAST, DRILL_NAMES, Square } from './drill';
import { Flat } from './flat';
import { gorge, Gorge, GORGE_CAST, GORGE_NAMES } from './gorge';
import { roofs, Roofs, ROOFS_CAST, ROOFS_NAMES } from './roofs';
import type { StageSet } from './set';
import { station, Station, STATION_CAST, STATION_NAMES } from './station';

/** A scene as it is staged in a place: how long it is, its cues, and how it begins. */
export interface Staged {
  length: number;
  sheet: Cue[];
  /** Everyone and everything where the scene finds them: called again at every restart. */
  begin: (show: Show) => void;
  /** What is made to the measure of the cast, once they are there (chairs for those who sit). */
  furnish?: (players: Record<string, Player>) => void;
}
export interface SceneDef<S extends StageSet = StageSet> {
  name: string;
  title: string;
  /** Who is in it, by the names the sheet calls them, and the names their lines are said under. */
  casting: Record<string, FlexoidConfig>;
  names: Record<string, string>;
  set: () => S;
  stage: (set: S) => Staged;
  /** The shape of its picture, width to height (2.39: a wide screen): bars above and below where the screen is taller than that. */
  aspect?: number;
}
const scene = <S extends StageSet>(def: SceneDef<S>): SceneDef => def as unknown as SceneDef;

export const SCENES: SceneDef[] = [
  scene({ name: 'breakfast', title: 'Breakfast', casting: CASTING, names: NAMES, set: () => new Flat(), stage: breakfast }),
  scene({ name: 'drill', title: 'First morning', casting: DRILL_CAST, names: DRILL_NAMES, set: () => new Square(), stage: drill }),
  scene({ name: 'cabin', title: 'Before take-off', casting: CABIN_CAST, names: CABIN_NAMES, set: () => new Cabin(), stage: cabin }),
  scene({ name: 'gorge', title: 'The toll', casting: GORGE_CAST, names: GORGE_NAMES, set: () => new Gorge(), stage: gorge }),
  scene({ name: 'roofs', title: 'Last call', casting: ROOFS_CAST, names: ROOFS_NAMES, set: () => new Roofs(), stage: roofs }),
  scene({ name: 'station', title: 'The last train', casting: STATION_CAST, names: STATION_NAMES, set: () => new Station(), stage: station, aspect: 2.39 }),
];
