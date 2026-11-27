// The screenshot scenes behind ?shot=<name>. Each starts a real mission through the normal
// mission runner, places the Tern at a moment of that sortie, and lets the game run its own
// frames forward so physics, cameras, particles and HUD settle exactly as they would in play.
import * as THREE from 'three';
import { AIRCRAFT, AIRFIELDS, DROP_ZONES, VOLCANO } from './config.js';
import { FIRE_SITES } from './wildfire.js';
import { MISSIONS } from './missions.js';

const byId = (id) => MISSIONS.find((m) => m.id === id);

function settle(game, seconds, controls = {}) {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i += 1) {
    game.controls.state.throttle = controls.throttle ?? game.controls.state.throttle;
    game.frame(1 / 60, i === steps - 1);
  }
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Run frames until `done()` or `limit` seconds pass, drawing only the last one. */
function settleUntil(game, limit, done) {
  for (let i = 0; i < limit * 60; i += 1) {
    game.frame(1 / 60, false);
    if (done()) return true;
  }
  return false;
}

/**
 * Line up a drop run on `point` from `distance` metres out on `heading`, shifted upwind by the
 * drift the sight predicts, then fly it wings level and release as the sight reaches the cross.
 */
function flyDropPass(game, point, heading, distance, height, limit = 20, release = () => game.missions.releaseLoad(game.flight)) {
  const h = THREE.MathUtils.degToRad(heading);
  // The ground track, not the heading: the wind sets the aircraft, and the sight moves along its track.
  const air = new THREE.Vector3(Math.sin(h), 0, -Math.cos(h)).multiplyScalar(40);
  const track = air.add(game.missions.run.wind).setY(0).normalize();
  const side = new THREE.Vector3(-track.z, 0, track.x);
  let lateral = 0;
  for (let pass = 0; pass < 3; pass += 1) {
    const start = point.clone().addScaledVector(track, -distance).addScaledVector(side, -lateral);
    game.flight.placeAirborne(start.x, point.y + height, start.z, heading, 40, 0, 0);
    game.flight.state.velocity.add(game.missions.run.wind);
    game.flight.state.flaps = 1;
    game.frame(1 / 60, false);
    const info = game.missions.info(game.flight);
    if (!info.impact) break;
    lateral += info.impact.clone().sub(point).dot(side);
  }
  for (let i = 0; i < limit * 60; i += 1) {
    game.frame(1 / 60, false);
    const info = game.missions.info(game.flight);
    if (info.impact && info.impact.clone().sub(point).dot(track) >= 0) return release();
  }
  return false;
}

const SCENES = {
  /** The Coastal Ring Run's low pass: ring four hangs over runway 36, Halcyon Field and Mount Ember beyond. */
  cover(game) {
    game.startMission(byId('ring-run'));
    game.rings.markPassed(3);
    game.missions.run.rings = 3;
    game.missions.run.ringScore = 447;
    const ring = game.rings.next.centre;
    game.flight.placeAirborne(ring.x + 26, ring.y + 9, ring.z + 235, 356, 47, 0, -5);
    game.flight.state.velocity.add(game.flight.env.wind);
    game.controls.state.throttle = 0.58;
    game.rig.setMode('chase');
    game.rig.bias.yaw = -0.16;
    game.rig.bias.distance = 0.9;
    settle(game, 0.5, { throttle: 0.58 });
    game.missions.run.elapsed = 82;
    game.missions.run.messages.push({ text: 'RING 3/10 · CENTRED +151', tone: 'good' });
  },
  /** Dusk Crosswind Landing: main wheels on runway 36, the touchdown graded on the spot, from the pilot's seat. */
  cockpit(game) {
    game.startMission(byId('dusk-landing'));
    const field = AIRFIELDS[0];
    const threshold = field.z + field.length / 2;
    game.flight.placeAirborne(field.x - 4, field.elevation + 1.42 + 3.5, threshold - 110, 351, 31, 4, 0);
    game.flight.state.velocity.add(game.flight.env.wind);
    game.flight.state.velocity.y = -1.4;
    game.flight.env.gustStrength = 0.3;
    game.flight.state.flaps = 2;
    game.rig.setMode('cockpit');
    // A flare: hold about 150 ft/min down, wings level, power off, until the mains touch.
    game.game.autopilot = (r) => ({ pitch: clamp((4.5 - r.pitch) * 0.07 + (-r.vsFpm - 150) * 0.0016, -0.3, 0.6), roll: clamp(-r.bank * 0.06, -0.4, 0.4), yaw: 0, throttle: 0.04, brakes: 0 });
    settleUntil(game, 12, () => game.missions.run.touchdown);
    game.game.autopilot = () => ({ pitch: 0, roll: 0, yaw: 0, throttle: 0, brakes: 0.3 });
    settle(game, 1.1);
    game.game.autopilot = null;
  },
  /** Supply Drop: crate one called a bullseye at Ridge Hut, crate two just away under canopy. */
  drop(game) {
    game.startMission(byId('supply-drop'));
    const zone = DROP_ZONES[1];
    const point = new THREE.Vector3(zone.x, zone.elevation, zone.z);
    const level = () => ({ pitch: 0, roll: clamp(-game.flight.readout().bank * 0.06, -0.4, 0.4), yaw: 0, throttle: 0.42, brakes: 0 });
    // First pass from the south-east, released on the sight; let it ride the canopy down.
    game.game.autopilot = level;
    flyDropPass(game, point, 327, 330, 85);
    // While crate one rides its canopy down, the Tern is moved out over the sea, clear of the ridge.
    settle(game, 0.6);
    game.flight.placeAirborne(4200, 400, 4200, 135, 45, 0, 0);
    settleUntil(game, 40, () => game.cargo.crates.every((c) => c.landed));
    // Second pass down the same line: the sight walks onto the cross again and crate two goes.
    flyDropPass(game, point, 327, 330, 85);
    settle(game, 1.3);
    game.game.autopilot = null;
    game.rig.setMode('chase');
    game.rig.bias.pitch = -0.5;
    game.rig.bias.distance = 1.5;
    game.rig.bias.lookDown = 16;
    settle(game, 0.3);
    game.missions.run.elapsed = 131;
  },
  /** Wildfire Run: Cove Pines already knocked down, a fresh tank scooped from the bay and dumped on West Gully. */
  wildfire(game) {
    game.startMission(byId('wildfire'));
    const level = () => ({ pitch: 0, roll: clamp(-game.flight.readout().bank * 0.06, -0.4, 0.4), yaw: 0, throttle: 0.55, brakes: 0 });
    game.game.autopilot = level;
    const fireAt = (id) => game.wildfire.fires.find((f) => f.id === id);
    const cove = fireAt('cove');
    flyDropPass(game, new THREE.Vector3(cove.x, cove.y, cove.z), 350, 420, 60);
    settle(game, 0.6);
    game.flight.placeAirborne(-1000, 300, 3600, 180, 45, 0, 0);
    settleUntil(game, 12, () => game.wildfire.airborneWater === 0);
    // Skim the bay south of the fires to fill the tank, the way a pilot would.
    game.flight.placeAirborne(-2700, AIRCRAFT.gearHeight + 1.6, 3300, 60, 40, 0, 0);
    game.flight.state.velocity.add(game.missions.run.wind);
    game.flight.state.velocity.y = 0;
    game.game.autopilot = (r) => ({ pitch: clamp((2.2 - r.agl / 3.28) * 0.05 - game.flight.state.velocity.y * 0.08, -0.3, 0.3), roll: clamp(-r.bank * 0.06, -0.4, 0.4), yaw: 0, throttle: 0.7, brakes: 0 });
    settleUntil(game, 6, () => game.missions.run.water >= 1);
    game.game.autopilot = level;
    // Two passes through the smoke have cost the engine some power.
    game.flight.state.engine = 0.72;
    const west = fireAt('west');
    flyDropPass(game, new THREE.Vector3(west.x, west.y, west.z), 345, 380, 55);
    settle(game, 0.9);
    game.game.autopilot = null;
    game.rig.setMode('chase');
    game.rig.bias.yaw = 0.75;
    game.rig.bias.pitch = -0.38;
    game.rig.bias.distance = 1.9;
    game.rig.bias.lookDown = 24;
    settle(game, 0.35);
    game.missions.run.elapsed = 188;
  },
  /** Ember Survey: inbound to the first hoop on Mount Ember's sunlit east flank, the engine already hurt by ash. */
  survey(game) {
    game.startMission(byId('ember-survey'));
    const first = game.rings.next;
    const along = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), first.mesh.rotation.y);
    const heading = (first.mesh.rotation.y * -180 / Math.PI + 360) % 360;
    const start = first.centre.clone().addScaledVector(along, -230);
    game.flight.placeAirborne(start.x, first.centre.y + 4, start.z, heading, 50, 0, 0);
    game.flight.state.velocity.add(game.flight.env.wind);
    game.flight.state.engine = 0.58;
    game.controls.state.throttle = 0.7;
    game.rig.setMode('chase');
    game.rig.bias.yaw = 0.45;
    game.rig.bias.pitch = 0.1;
    game.rig.bias.distance = 1.2;
    settle(game, 1.8, { throttle: 0.7 });
    game.missions.run.elapsed = 141;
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
