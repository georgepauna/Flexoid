import { Group, Vector3 } from 'three';
import type { Flexoid } from '../Flexoid';

/**
 * The view of who plays: their own arms before their own eyes. `arms` is a character built with `game: { only: 'arms' }`
 * (any other works too, and has a trunk in the way); `object` goes onto the camera, and keeps the point between the
 * character's eyes on the camera and the way it faces on the camera's own, whatever clip plays.
 *
 *     const arms = new Flexoid(config, { game: { only: 'arms' } });
 *     const view = new FirstPerson(arms);
 *     camera.add(view.object);
 *     scene.add(camera);              // a camera's children are drawn only where the camera is in the scene
 *     view.update(dt);                // every frame, in place of arms.update(dt)
 *
 * What the game adds of its own, sway, bob and recoil, it adds to `object` (its position and rotation are left alone).
 */
export class FirstPerson {
  /** For the camera. Its own place and turn are the game's to use. */
  readonly object = new Group();

  constructor(readonly arms: Flexoid) {
    this.object.name = 'FirstPerson';
    // a camera looks along its -Z and a character faces its own +Z
    arms.object.rotation.set(0, Math.PI, 0);
    this.object.add(arms.object);
    this.place();
  }

  update(dt: number): void {
    this.arms.update(dt);
    this.place();
  }

  /** The eyes onto the camera. */
  private place(): void {
    const eye = this.arms.eyePoint(_eye, false);
    this.arms.object.position.set(eye.x, -eye.y, eye.z);
  }

  /** Takes the arms off again: the character is the caller's to dispose of. */
  dispose(): void {
    this.arms.object.removeFromParent();
    this.object.removeFromParent();
  }
}
const _eye = new Vector3();
