// The Flexoid page: people and animals to be made, and places to play with them. For fingers, a mouse and a pad.
// It runs in a browser, and in the Android shell in android/, which fetches the latest build of it on start.
import { App, second } from './app';
import { Duo } from './duo';
import { findPage } from './find';
import { People } from './people';
import { Scene } from './scene';
import { World } from './world';

if (location.hash === '#panel') second();
else {
  const app = new App();
  (window as any).app = app;
  app.addOver('find', () => findPage(app));
  void app.start([new People(app), new World(app), new Duo(app), new Scene(app)], { animals: async () => new (await import('./animals')).Animals(app) });
}
