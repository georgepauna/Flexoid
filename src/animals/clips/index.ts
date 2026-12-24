import type { AnimalClip } from '../types';

/** The libraries of clips a species starts from, by `SpeciesDef.plan`. A species imports the file of its plan, which puts it here. */
export const CLIP_PLANS: Record<string, Record<string, AnimalClip>> = {};
export function registerPlan(name: string, clips: Record<string, AnimalClip>): void {
  CLIP_PLANS[name] = clips;
}
