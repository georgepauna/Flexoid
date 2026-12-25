import type { Traits } from './types';

/**
 * What the paint has to know of the body it is on: made by a species' `flesh`, asked for by its `paint`, which is told places
 * and traits and nothing of joints. It is kept by the body's own object: where only the coat is another, `Animal.set` hands
 * that on, and every body that is built has a new one.
 */
const told = new WeakMap<Traits['body'], unknown>();
export function keep<T>(t: Traits, v: T): T { told.set(t.body, v); return v; }
export const recall = <T>(t: Traits): T | undefined => told.get(t.body) as T | undefined;
