// Flexoid Preview: a page for a pad and for fingers, with a view for each thing to be looked at.
// It runs in a browser, and in the Android shell in android/, which fetches the latest build of it on start.
import { App, panel } from './app';
import { Duo } from './duo';
import { Scene } from './scene';
import { Wardrobe } from './wardrobe';
import { World } from './world';

if (location.hash === '#panel') panel();
else {
  const app = new App();
  (window as any).app = app;
  app.start([new Wardrobe(app), new World(app), new Duo(app), new Scene(app)]);
}
