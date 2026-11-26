// Entry point: build the game, then either open the title screen over the parked Tern or, with
// ?shot=<scene>, stage one of the screenshot scenes and hold it still for the camera.
import { createGame } from './game.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const game = createGame();
window.__game = game;

if (shot) {
  stageShot(shot, game);
  window.__shotReady = true;
} else {
  game.showcase('golden');
  game.menus.show('title');
  game.run();
}
