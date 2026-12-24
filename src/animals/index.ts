import './wear';
import './wardrobe';
import './species';

export { Animal } from './Animal';
export type { AnimalClipInfo, AnimalPlay } from './Animal';
export { exportAnimal } from './export';
export type { AnimalExportOptions } from './export';
export * from './types';
export { GAITS, gaitSpeed, stride } from './gait';
export type { Gait } from './gait';
export { APose, Solver } from './pose';
export type { AFrame, LegPose, Turn } from './pose';
export { quadruped, shaped, Skel } from './skel';
export type { LegDef, QuadJoints } from './skel';
export { Flesh } from './flesh';
export { Kit } from './kit';
export { Spot } from './paint';
export { CLIP_PLANS } from './clips';
