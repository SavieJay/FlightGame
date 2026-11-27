// The game itself: builds the world, the aircraft, the cameras and the HUD, runs the fixed-step
// flight loop, routes input to the aircraft and events to sound, particles and the mission, and
// moves between the title, the mission board, flight, pause and the debrief.
import * as THREE from 'three';
import { AIRFIELDS, CAMERA, PHYSICS } from './config.js';
import { createTerrain } from './terrain.js';
import { createSea } from './water.js';
import { createSky } from './sky.js';
import { createAirfields } from './airfield.js';
import { createScenery } from './scenery.js';
import { createAircraftModel, createParkedAircraft } from './aircraft-model.js';
import { createCockpit } from './cockpit.js';
import { createFlightModel } from './flight-model.js';
import { createCameraRig } from './camera-rig.js';
import { createEffects } from './effects.js';
import { createRingCourse } from './rings.js';
import { createCargo } from './cargo.js';
import { createWildfire } from './wildfire.js';
import { MISSIONS, createMissionRunner } from './missions.js';
import { createHud } from './hud.js';
import { createControls } from './controls.js';
import { createAudio } from './audio.js';
import { createMenus } from './menu.js';

/**
 * A soft sky-and-ground light probe for the painted aircraft and the rings: a blue zenith, a
 * bright horizon and a green ground, prefiltered once so glossy paint picks up the world.
 */
function skyEnvironment(renderer) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, '#4f86c9');
  g.addColorStop(0.46, '#dfe8ee');
  g.addColorStop(0.5, '#f4ead6');
  g.addColorStop(0.56, '#8fa36a');
  g.addColorStop(1, '#4d5d36');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromEquirectangular(texture);
  pmrem.dispose();
  texture.dispose();
  return target.texture;
}

export function createGame() {
  const canvas = document.getElementById('view');
  const hudCanvas = document.getElementById('hud');
  const status = document.getElementById('status');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.environment = skyEnvironment(renderer);
  scene.environmentIntensity = 0.6;
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far);
  scene.add(camera);

  const terrain = createTerrain();
  scene.add(terrain.mesh);
  const sea = createSea();
  scene.add(sea.group);
  const sky = createSky(scene);
  const airfields = createAirfields(createParkedAircraft);
  scene.add(airfields.group);
  const scenery = createScenery(terrain);
  scene.add(scenery.group);
  const aircraft = createAircraftModel('halcyon');
  scene.add(aircraft.root);
  const cockpit = createCockpit();
  aircraft.root.add(cockpit.group);
  const flight = createFlightModel();
  const rig = createCameraRig(camera, terrain);
  const effects = createEffects(scene, terrain);
  const rings = createRingCourse(scene);
  const cargo = createCargo(scene, terrain);
  const wildfire = createWildfire(scene, terrain);
  const missions = createMissionRunner({ terrain, rings, cargo, effects, wildfire });
  const hud = createHud(hudCanvas, terrain);
  const controls = createControls(canvas);
  const audio = createAudio();

  const gust = new THREE.Vector3();
  const env = {
    terrain,
    wind: new THREE.Vector3(),
    gustStrength: 0,
    fuelScale: 1,
    treeTopNear: scenery.treeTopNear,
    gust(t, p) {
      const s = env.gustStrength;
      return gust.set(
        (Math.sin(t * 0.73 + p.x * 0.002) * 0.6 + Math.sin(t * 1.9 + 0.4) * 0.4) * s,
        (Math.sin(t * 1.31 + p.z * 0.003) * 0.5 + Math.sin(t * 3.1) * 0.25) * s * 0.6,
        (Math.cos(t * 0.91 + p.z * 0.002) * 0.6 + Math.sin(t * 2.3 + 1) * 0.4) * s,
      );
    },
    engineWear: (p) => missions.ashExposure(p, env.wind) * 0.07,
  };
  flight.env = env;

  const game = {
    mode: 'menu',
    mission: null,
    time: 0,
    smokeOn: false,
    endTimer: 0,
    clean: false,
    paused: false,
    autopilot: null,
  };

  const menus = createMenus({
    fly(id) { audio.start(); startMission(MISSIONS.find((m) => m.id === id)); },
    free() { audio.start(); startMission(MISSIONS.find((m) => m.id === 'free-flight')); },
    resume() { setPaused(false); },
    restart() { if (game.mission) startMission(game.mission); },
    board() { game.mode = 'menu'; game.paused = false; controls.setEnabled(false); },
  });

  function showcase(time = 'golden') {
    game.mode = 'menu';
    game.mission = null;
    sky.setTime(time, 1100);
    flight.placeOnRunway(AIRFIELDS[0], 0, 120);
    rig.setMode('orbit');
    rig.orbit.radius = 15;
    rig.orbit.height = 2.4;
    controls.setEnabled(false);
    rings.clear();
    cargo.clear();
    effects.reset();
    effects.prewarm(25);
  }

  function startMission(definition) {
    game.mission = definition;
    const setup = missions.start(definition, flight);
    env.wind.copy(setup.wind);
    env.gustStrength = setup.gustStrength;
    env.fuelScale = setup.fuelScale;
    sky.setTime(definition.time, definition.cloudBase);
    airfields.setWind(definition.wind.from);
    controls.state.throttle = flight.state.throttleSet;
    effects.reset();
    effects.prewarm(25);
    hud.clearLog();
    if (rig.mode === 'orbit') rig.setMode('chase');
    else rig.setMode(rig.mode);
    game.mode = 'flying';
    game.paused = false;
    game.endTimer = 0;
    game.smokeOn = false;
    menus.hide();
    controls.setEnabled(true);
    status.textContent = `${definition.title}: ${definition.brief}`;
  }

  function setPaused(paused) {
    if (game.mode !== 'flying') return;
    game.paused = paused;
    controls.setEnabled(!paused);
    if (paused) menus.show('pause'); else menus.hide();
  }

  function handleActions() {
    for (const action of controls.takeActions()) {
      audio.start();
      if (action === 'pause') { setPaused(!game.paused); continue; }
      if (game.paused) continue;
      if (action === 'flaps-down') flight.state.flaps = Math.min(2, flight.state.flaps + 1);
      if (action === 'flaps-up') flight.state.flaps = Math.max(0, flight.state.flaps - 1);
      if (action === 'camera') rig.cycle();
      if (action === 'drop' && missions.releaseLoad(flight)) audio.drop();
      if (action === 'smoke') game.smokeOn = !game.smokeOn;
      if (action === 'mute') audio.toggleMute();
      if (action === 'invert') controls.state.invert = !controls.state.invert;
      if (action === 'restart' && game.mission) startMission(game.mission);
    }
  }

  const from = new THREE.Vector3();
  let accumulator = 0;

  function stepFlight(dt) {
    // An autopilot (used by the flight tests) flies instead of the keyboard and mouse when set.
    const pilot = game.autopilot ? game.autopilot(flight.readout(), flight.state) : null;
    const stick = pilot ?? controls.update(dt);
    flight.controls.pitch = stick.pitch;
    flight.controls.roll = stick.roll;
    flight.controls.yaw = stick.yaw;
    flight.state.throttleSet = pilot ? pilot.throttle : controls.state.throttle;
    flight.state.brakes = pilot ? pilot.brakes ?? 0 : controls.state.brakes;
    from.copy(flight.state.position);
    accumulator += dt;
    while (accumulator >= PHYSICS.step) {
      flight.step(PHYSICS.step, env);
      accumulator -= PHYSICS.step;
    }
    const events = flight.events.splice(0, flight.events.length);
    for (const event of events) {
      if (event.type === 'touchdown') {
        audio.touchdown(event.fpm < -350);
        effects.dust(flight.state.position, event.surface);
        effects.tyreSmoke(flight.state.position, flight.state.quaternion, Math.min(1, -event.fpm / 600));
      }
      if (event.type === 'crash') { audio.crash(); effects.explode(flight.state.position, event.reason.includes('sea')); rig.setMode('orbit'); rig.orbit.radius = 40; rig.orbit.height = 14; }
    }
    const readout = flight.readout();
    const run = missions.update(dt, flight, readout, events, from, flight.state.position);
    if (run && run.status !== 'flying') {
      game.endTimer += dt;
      if (game.endTimer > (run.status === 'success' ? 2.2 : 3.2)) {
        game.mode = 'debrief';
        controls.setEnabled(false);
        menus.showDebrief(missions.debrief(flight));
      }
    }
  }

  function terrainClearance() {
    const s = flight.state;
    if (s.velocity.y > -2) return 1;
    const t = 6;
    const x = s.position.x + s.velocity.x * t;
    const z = s.position.z + s.velocity.z * t;
    const y = s.position.y + s.velocity.y * t;
    return y - (Math.max(terrain.heightAt(x, z), 0) + 15);
  }

  function syncVisuals(dt) {
    const s = flight.state;
    aircraft.root.position.copy(s.position);
    aircraft.root.quaternion.copy(s.quaternion);
    aircraft.root.visible = !(s.crashed && game.endTimer > 0.05);
    aircraft.animate(dt, flight.controls, s.rpm, s.flaps, game.time);
    const inside = rig.mode === 'cockpit';
    cockpit.group.visible = inside && aircraft.root.visible;
    aircraft.setInteriorView(inside);
  }

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    hud.resize(w, h, Math.min(window.devicePixelRatio || 1, 2));
    effects.resize(h * renderer.getPixelRatio(), CAMERA.fov);
  }
  window.addEventListener('resize', resize);
  resize();

  /** One frame: input, physics, mission, visuals, render, HUD. */
  function frame(dt, draw = true) {
    game.time += dt;
    if (game.mode === 'flying') {
      handleActions();
      if (!game.paused) stepFlight(dt);
    } else if (game.mode === 'menu') {
      controls.takeActions();
    }
    syncVisuals(dt);
    rig.update(dt, flight.state, controls.look);
    sky.update(camera.position, flight.state.position);
    sea.update(dt, camera.position);
    const night = sky.preset.elevation < 8;
    aircraft.setLights(night && game.mode !== 'menu');
    airfields.update(game.time, flight.state.position, night);
    scenery.update(game.time, night);
    rings.update(game.time);
    effects.update(game.paused ? 0 : dt, game.mode === 'flying' ? flight.state : null, { smokeOn: game.smokeOn, engineHealth: flight.state.engine, wind: env.wind });
    const readout = flight.readout();
    const info = game.mode === 'menu' ? null : missions.info(flight);
    if (!draw) return;
    cockpit.update(readout, flight.controls, game.time, { stall: readout.stalled, ash: info?.ash });
    renderer.render(scene, camera);
    if (game.mode === 'menu') hud.draw(null);
    else hud.draw({ readout, info, camera, craft: flight.state, view: rig.mode === 'orbit' ? 'chase' : rig.mode, time: game.time, smokeOn: game.smokeOn, terrainClear: terrainClearance(), mouseYoke: controls.state.mouseYoke, clean: game.clean });
    audio.update(flight.state.rpm, flight.state.airspeed, flight.state.stalled, game.mode === 'flying' && !game.paused);
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    frame(dt);
    requestAnimationFrame(loop);
  }

  return {
    scene, camera, renderer, terrain, sky, flight, rig, effects, rings, cargo, wildfire, missions, menus, hud, controls, aircraft, airfields, game,
    showcase, startMission, frame,
    run() { requestAnimationFrame(loop); },
    resize,
  };
}
