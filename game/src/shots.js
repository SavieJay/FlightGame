// The screenshot scenes behind ?shot=<name>. Each starts a real mission through the normal
// mission runner, places the Tern at a moment of that sortie, and lets the game run its own
// frames forward so physics, cameras, particles and HUD settle exactly as they would in play.
import * as THREE from 'three';
import { AIRFIELDS, DROP_ZONES, VOLCANO } from './config.js';
import { MISSIONS } from './missions.js';

const byId = (id) => MISSIONS.find((m) => m.id === id);

function settle(game, seconds, controls = {}) {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i += 1) {
    game.controls.state.throttle = controls.throttle ?? game.controls.state.throttle;
    game.frame(1 / 60, i === steps - 1);
  }
}

const SCENES = {
  /** Threading the coast course: ring three close ahead, Halcyon Field's runway framed through it. */
  cover(game) {
    game.startMission(byId('ring-run'));
    game.rings.markPassed(2);
    game.missions.run.rings = 2;
    game.missions.run.ringScore = 296;
    const ring = game.rings.next.centre;
    game.flight.placeAirborne(ring.x + 7, ring.y + 3, ring.z + 215, 358, 48, 0, -9);
    game.flight.state.velocity.add(game.flight.env.wind);
    game.controls.state.throttle = 0.6;
    game.rig.setMode('chase');
    settle(game, 0.9, { throttle: 0.6 });
    game.missions.run.elapsed = 74;
  },
  /** Short final for runway 36 at dusk, from the pilot's seat, crabbed into the crosswind, lights ahead. */
  cockpit(game) {
    game.startMission(byId('dusk-landing'));
    const field = AIRFIELDS[0];
    const threshold = field.z + field.length / 2;
    const distance = 300;
    game.flight.placeAirborne(field.x - 2, field.elevation + 3 + distance * Math.tan(THREE.MathUtils.degToRad(3.2)), threshold + distance, 353, 37, -1, 1);
    game.flight.state.velocity.add(game.flight.env.wind);
    game.flight.env.gustStrength = 0;
    game.flight.state.flaps = 2;
    game.controls.state.throttle = 0.28;
    game.rig.setMode('cockpit');
    settle(game, 0.5, { throttle: 0.28 });
  },
  /** Supply drop: two crates under canopy drifting toward the Ridge Hut smoke, seen from behind them. */
  drop(game) {
    game.startMission(byId('supply-drop'));
    const zone = DROP_ZONES[1];
    const ground = game.terrain.heightAt(zone.x, zone.z);
    game.flight.placeAirborne(zone.x + 210, ground + 110, zone.z + 330, 328, 40, 0, -6);
    game.flight.state.velocity.add(game.flight.env.wind);
    game.flight.state.flaps = 1;
    game.controls.state.throttle = 0.42;
    game.rig.setMode('chase');
    settle(game, 0.4, { throttle: 0.42 });
    game.missions.dropCrate(game.flight);
    settle(game, 0.9, { throttle: 0.42 });
    game.missions.dropCrate(game.flight);
    settle(game, 2.6, { throttle: 0.42 });
    const crates = game.cargo.crates;
    const last = crates[crates.length - 1].root.position;
    const ahead = game.flight.state.position.clone().sub(last).setY(0).normalize();
    const eye = last.clone().addScaledVector(ahead, -26).add(new THREE.Vector3(-ahead.z * 9, 7, ahead.x * 9));
    const look = last.clone().lerp(game.flight.state.position, 0.55);
    game.rig.setFixed(eye, look);
    game.missions.run.elapsed = 131;
    game.frame(1 / 60);
  },
  /** Ember Survey: inbound to a teal hoop on the crater rim, the ash plume leaning downwind. */
  survey(game) {
    game.startMission(byId('ember-survey'));
    game.rings.markPassed(1);
    game.missions.run.rings = 1;
    game.missions.run.ringScore = 151;
    const next = game.rings.next;
    const hoop = next.centre;
    const along = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), next.mesh.rotation.y);
    const start = hoop.clone().addScaledVector(along, -300);
    const heading = next.mesh.rotation.y * -180 / Math.PI;
    game.flight.placeAirborne(start.x + 6, hoop.y + 12, start.z, (heading + 360) % 360, 50, -1, 4);
    game.flight.state.velocity.add(game.flight.env.wind);
    game.controls.state.throttle = 0.62;
    game.rig.setMode('chase');
    settle(game, 1.2, { throttle: 0.62 });
    game.missions.run.elapsed = 96;
  },
  /** The mission board over the parked Tern. */
  board(game) {
    game.showcase('golden');
    settle(game, 0.5);
    game.menus.buildCards();
    game.menus.show('mission');
  },
  /** The title screen. */
  title(game) {
    game.showcase('golden');
    settle(game, 0.5);
    game.menus.show('title');
  },
};

export function stageShot(name, game) {
  game.game.clean = true;
  (SCENES[name] ?? SCENES.cover)(game);
  game.frame(1 / 60);
}
