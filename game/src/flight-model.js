// The Tern's flight dynamics, stepped at 120 Hz: lift from angle of attack with a real stall,
// induced and flap drag, a propeller whose pull fades with airspeed, weathervane and pitch
// stability that make it trim like a light aircraft, wind and gusts, fuel burn, engine and
// airframe damage, ground roll with brakes and nosewheel steering, and touchdowns judged by
// sink rate, bank, pitch and the surface under the wheels.
import * as THREE from 'three';
import { AIRCRAFT, PHYSICS, UNITS } from './config.js';
import { fieldPoint } from './airfield.js';
import { clamp } from './noise.js';

const RAD = THREE.MathUtils.radToDeg;

export function createFlightModel() {
  const state = {
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    rates: new THREE.Vector3(),        // body rates: x pitch up, y yaw right, z roll right (rad/s)
    throttle: 0, throttleSet: 0, rpm: 0, flaps: 0, brakes: 0,
    fuel: AIRCRAFT.fuelCapacity, engine: 1, airframe: 1,
    onGround: true, crashed: false, crashReason: '', stalled: false, engineOut: false,
    alpha: 0, beta: 0, airspeed: 0, load: 1, groundHeight: 0, surface: 'ground',
    time: 0, maxLoad: 1,
  };
  const controls = { pitch: 0, roll: 0, yaw: 0 };
  const events = [];

  const fwd = new THREE.Vector3();
  const up = new THREE.Vector3();
  const right = new THREE.Vector3();
  const air = new THREE.Vector3();
  const body = new THREE.Vector3();
  const force = new THREE.Vector3();
  const lift = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const inverse = new THREE.Quaternion();
  const spin = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');

  function updateAxes() {
    fwd.set(0, 0, -1).applyQuaternion(state.quaternion);
    up.set(0, 1, 0).applyQuaternion(state.quaternion);
    right.set(1, 0, 0).applyQuaternion(state.quaternion);
  }

  function crash(reason) {
    if (state.crashed) return;
    state.crashed = true;
    state.crashReason = reason;
    state.airframe = 0;
    state.throttleSet = 0;
    events.push({ type: 'crash', reason, position: state.position.clone(), speedKt: state.airspeed * UNITS.KT });
  }

  function damage(kind, amount, label) {
    if (amount <= 0) return;
    state[kind] = Math.max(0, state[kind] - amount);
    events.push({ type: 'damage', kind, amount, label });
    if (state.airframe <= 0) crash('Structural failure');
  }

  function step(dt, env) {
    if (state.crashed) {
      state.velocity.multiplyScalar(Math.exp(-2.5 * dt));
      state.position.addScaledVector(state.velocity, dt);
      state.position.y = Math.max(state.position.y, env.terrain.heightAt(state.position.x, state.position.z) + 0.4);
      state.rpm *= Math.exp(-3 * dt);
      return;
    }
    state.time += dt;
    state.fuelScale = env.fuelScale ?? 1;
    updateAxes();

    // Engine and fuel.
    const running = state.fuel > 0 && state.engine > 0.03;
    if (!running && !state.engineOut) {
      state.engineOut = true;
      events.push({ type: 'engine-out', reason: state.fuel <= 0 ? 'Fuel exhausted' : 'Engine seized' });
    }
    state.throttle += (state.throttleSet - state.throttle) * Math.min(1, dt * 1.8);
    const windmill = Math.max(0, -air.dot(fwd)) * 9;
    const targetRpm = running ? 650 + 2000 * state.throttle * (0.55 + 0.45 * state.engine) : Math.min(900, windmill);
    state.rpm += (targetRpm - state.rpm) * Math.min(1, dt * 1.6);
    if (running) state.fuel = Math.max(0, state.fuel - (AIRCRAFT.fuelBurnIdle + (AIRCRAFT.fuelBurnFull - AIRCRAFT.fuelBurnIdle) * state.throttle) * dt * (env.fuelScale ?? 1));
    if (env.engineWear) damage('engine', env.engineWear(state.position) * dt, 'Volcanic ash in the engine');

    // Air-relative velocity in the body frame.
    air.copy(state.velocity).sub(env.wind);
    if (env.gust) air.sub(env.gust(state.time, state.position));
    const V = air.length();
    state.airspeed = V;
    inverse.copy(state.quaternion).invert();
    body.copy(air).applyQuaternion(inverse);
    const u = -body.z;
    const alpha = Math.atan2(-body.y, Math.max(Math.abs(u), 1));
    const beta = Math.atan2(body.x, Math.max(Math.abs(u), 1));
    state.alpha = alpha;
    state.beta = beta;
    const qbar = 0.5 * PHYSICS.airDensity * V * V;
    const S = AIRCRAFT.wingArea;

    // Lift with stall break and flaps.
    const stallAlpha = AIRCRAFT.stallAlpha - state.flaps * 0.015;
    let cl = AIRCRAFT.cl0 + AIRCRAFT.clAlpha * alpha;
    let stalled = false;
    if (alpha > stallAlpha) {
      stalled = !state.onGround;
      cl = (AIRCRAFT.cl0 + AIRCRAFT.clAlpha * stallAlpha) * Math.max(0.42, 1 - (alpha - stallAlpha) * 3.4);
    } else if (alpha < -0.24) {
      cl = (AIRCRAFT.cl0 - AIRCRAFT.clAlpha * 0.24) * Math.max(0.42, 1 - (-0.24 - alpha) * 3.4);
    }
    cl += AIRCRAFT.flapLift[state.flaps] * (stalled ? 0.6 : 1);
    if (stalled && !state.stalled) events.push({ type: 'stall' });
    state.stalled = stalled;

    force.set(0, 0, 0);
    lift.set(0, 0, 0);
    if (V > 0.5) {
      tmp.copy(air).divideScalar(V);
      lift.crossVectors(right, tmp).normalize().multiplyScalar(qbar * S * cl);
      force.add(lift);
      const cd = AIRCRAFT.cd0 + AIRCRAFT.inducedK * cl * cl + AIRCRAFT.flapDrag[state.flaps] + (stalled ? 0.08 : 0) + (1 - state.airframe) * 0.025;
      force.addScaledVector(tmp, -qbar * S * cd);
      force.addScaledVector(right, -qbar * S * AIRCRAFT.sideForce * beta);
    }
    const thrust = running ? AIRCRAFT.maxThrust * state.throttle * (0.35 + 0.65 * state.engine) * Math.max(0, 1 - Math.max(u, 0) / AIRCRAFT.propVmax) : 0;
    force.addScaledVector(fwd, thrust);
    const weight = AIRCRAFT.mass * PHYSICS.gravity;
    force.y -= weight;
    state.load = lift.dot(up) / weight;
    state.maxLoad = Math.max(state.maxLoad, state.load);

    // Rotation: commanded rates scaled by control authority, plus the airframe's own stability.
    const authority = clamp(V / 42, 0, 1.25);
    const trimAlpha = 0.035 + state.flaps * 0.012;
    let pitchTarget = (controls.pitch * AIRCRAFT.maxPitchRate - (alpha - trimAlpha) * 2.4) * authority;
    // On the wheels, tyre grip resists the weathervane and dihedral effects.
    const grip = state.onGround ? 0.04 : 1;
    let rollTarget = (controls.roll * AIRCRAFT.maxRollRate - beta * 0.7 * grip) * authority;
    // Weathervane: a slip to the right (beta > 0) swings the nose right, into the relative wind.
    const yawTarget = (controls.yaw * AIRCRAFT.maxYawRate + beta * 2.8 * grip) * authority;
    if (stalled) {
      pitchTarget -= 0.55 * authority;
      rollTarget += Math.sin(state.time * 1.9) * 0.9;
    }
    const response = Math.min(1, dt * 6);
    state.rates.x += (pitchTarget - state.rates.x) * response;
    state.rates.y += (yawTarget - state.rates.y) * response;
    state.rates.z += (rollTarget - state.rates.z) * response;
    tmp.set(state.rates.x, -state.rates.y, -state.rates.z);
    const angle = tmp.length() * dt;
    if (angle > 1e-7) {
      spin.setFromAxisAngle(tmp.normalize(), angle);
      state.quaternion.multiply(spin).normalize();
    }

    // Integrate.
    state.velocity.addScaledVector(force, dt / AIRCRAFT.mass);
    state.position.addScaledVector(state.velocity, dt);

    // Structural limits.
    if (V > AIRCRAFT.vne) damage('airframe', (V - AIRCRAFT.vne) * 0.012 * dt, 'Overspeed');
    if (state.load > AIRCRAFT.maxLoad) damage('airframe', (state.load - AIRCRAFT.maxLoad) * 0.12 * dt, 'Over-stressed airframe');

    groundContact(dt, env);
  }

  function groundContact(dt, env) {
    updateAxes();
    const p = state.position;
    const ground = env.terrain.heightAt(p.x, p.z);
    state.groundHeight = ground;
    const reach = AIRCRAFT.gearHeight * Math.max(up.y, 0.3);
    const surface = env.terrain.surfaceAt(p.x, p.z);
    state.surface = surface.kind;

    // Anything but the wheels touching down is a crash.
    for (const [ax, ay, az, what] of [[-5.9, 1, -1, 'A wingtip struck the ground'], [5.9, 1, -1, 'A wingtip struck the ground'], [0, 0, -4.3, 'Nosed into the ground'], [0, 0, 4.5, 'Tail struck the ground'], [0, 1.2, -1, 'Flipped over']]) {
      tmp.copy(p).addScaledVector(right, ax).addScaledVector(up, ay).addScaledVector(fwd, -az);
      const h = env.terrain.heightAt(tmp.x, tmp.z);
      if (tmp.y < Math.max(h, 0) - (state.onGround ? 0.6 : 0.15)) {
        crash(h < 0.4 && tmp.y < 0 ? 'Ditched in the sea' : what);
        return;
      }
    }
    if (env.treeTopNear) {
      const top = env.treeTopNear(p.x, p.z, 4.5);
      if (p.y - 0.8 < top && state.airspeed > 12) {
        crash('Flew into the trees');
        return;
      }
    }

    if (p.y - reach > ground + 0.02) {
      if (state.onGround) events.push({ type: 'liftoff' });
      state.onGround = false;
      return;
    }

    if (!state.onGround) touchdown(surface, env);
    if (state.crashed) return;
    state.onGround = true;
    if (p.y < ground + reach) p.y = ground + reach;   // held up by the wheels, free to rise when lift wins
    if (state.velocity.y < 0) state.velocity.y = 0;

    // Wheels: lateral grip, rolling friction, brakes, steering; wings held level.
    euler.setFromQuaternion(state.quaternion, 'YXZ');
    const heading = euler.y;
    tmp.set(-Math.sin(heading), 0, -Math.cos(heading));
    const along = state.velocity.x * tmp.x + state.velocity.z * tmp.z;
    const sideX = state.velocity.x - tmp.x * along;
    const sideZ = state.velocity.z - tmp.z * along;
    const grip = Math.exp(-7 * dt);
    const rough = surface.kind === 'runway' ? 0.022 : surface.kind === 'strip' ? 0.05 : 0.09;
    const decel = (rough + state.brakes * 0.5) * PHYSICS.gravity * dt;
    const newAlong = Math.sign(along) * Math.max(0, Math.abs(along) - decel);
    state.velocity.x = tmp.x * newAlong + sideX * grip;
    state.velocity.z = tmp.z * newAlong + sideZ * grip;
    const speed = Math.abs(newAlong);
    euler.y -= controls.yaw * 0.55 * clamp(speed / 8, 0, 1) * clamp(1.4 - speed / 40, 0.2, 1) * dt;
    euler.z *= Math.exp(-12 * dt);
    euler.x = clamp(euler.x, 0, 0.2);
    if (controls.pitch <= 0.05 && speed < 22) euler.x *= Math.exp(-2.5 * dt);
    state.quaternion.setFromEuler(euler);
    state.rates.z = 0;

    if (surface.kind === 'water') crash('Ditched in the sea');
    else if (surface.kind === 'ground' && speed > 3) {
      const slope = env.terrain.slopeAt(p.x, p.z);
      if (slope > 0.2) crash('Ran into rough terrain');
      else damage('airframe', speed * 0.0016 * dt, 'Rough ground');
    }
    if (speed < 0.8 && !state.stopped) {
      state.stopped = true;
      events.push({ type: 'stopped', surface: surface.kind, field: surface.field });
    }
    if (speed > 2) state.stopped = false;
  }

  function touchdown(surface, env) {
    euler.setFromQuaternion(state.quaternion, 'YXZ');
    const vs = state.velocity.y;
    const bank = Math.abs(RAD(euler.z));
    const pitch = RAD(euler.x);
    const event = {
      type: 'touchdown', vs, fpm: vs * UNITS.FPM, bank, pitch, surface: surface.kind, field: surface.field,
      centreline: surface.frame ? Math.abs(surface.frame.across) : null,
      along: surface.frame ? surface.frame.along : null,
      kt: Math.hypot(state.velocity.x, state.velocity.z) * UNITS.KT,
    };
    events.push(event);
    if (surface.kind === 'water') return crash('Ditched in the sea');
    if (vs < -6.2) return crash('Slammed into the ground');
    if (bank > 24) return crash('Cartwheeled on a wingtip');
    if (vs < -3.1) damage('airframe', (-vs - 3.1) * 0.13, 'Hard landing');
    if (bank > 11) damage('airframe', 0.12, 'Wingtip scrape');
    if (pitch < -3.5) damage('engine', 0.45, 'Propeller strike');
    if (surface.kind === 'ground') {
      if (env.terrain.slopeAt(state.position.x, state.position.z) > 0.2) return crash('Landed on a hillside');
      damage('airframe', 0.08, 'Off-field landing');
    }
    return null;
  }

  function reset() {
    state.velocity.set(0, 0, 0);
    state.rates.set(0, 0, 0);
    state.throttle = state.throttleSet = 0;
    state.rpm = 650;
    state.flaps = 0;
    state.brakes = 0;
    state.fuel = AIRCRAFT.fuelCapacity;
    state.engine = 1;
    state.airframe = 1;
    state.crashed = false;
    state.crashReason = '';
    state.stalled = false;
    state.engineOut = false;
    state.stopped = false;
    state.maxLoad = 1;
    state.time = 0;
    controls.pitch = controls.roll = controls.yaw = 0;
    events.length = 0;
  }

  /** Park on a runway's centreline `offset` metres past the threshold of end 0 or 1. */
  function placeOnRunway(field, end = 0, offset = 40) {
    reset();
    const along = end === 0 ? -field.length / 2 + offset : field.length / 2 - offset;
    state.position.copy(fieldPoint(field, along, 0, AIRCRAFT.gearHeight));
    const heading = field.heading + (end === 0 ? 0 : 180);
    state.quaternion.setFromEuler(new THREE.Euler(0, -THREE.MathUtils.degToRad(heading), 0, 'YXZ'));
    state.onGround = true;
    state.stopped = true;
    state.flaps = 1;
  }

  /** Start in the air at (x, y, z) on a heading, at an airspeed in m/s, with optional pitch and bank in degrees. */
  function placeAirborne(x, y, z, heading, speed, pitch = 0, bank = 0) {
    reset();
    state.position.set(x, y, z);
    state.quaternion.setFromEuler(new THREE.Euler(THREE.MathUtils.degToRad(pitch), -THREE.MathUtils.degToRad(heading), -THREE.MathUtils.degToRad(bank), 'YXZ'));
    updateAxes();
    const climb = THREE.MathUtils.degToRad(pitch) - 0.03;
    state.velocity.set(fwd.x, 0, fwd.z).normalize().multiplyScalar(speed * Math.cos(climb));
    state.velocity.y = speed * Math.sin(climb);
    state.throttle = state.throttleSet = 0.55;
    state.rpm = 1800;
    state.onGround = false;
    state.stopped = false;
  }

  /** The numbers the instruments show. */
  function readout() {
    updateAxes();
    euler.setFromQuaternion(state.quaternion, 'YXZ');
    let heading = RAD(Math.atan2(fwd.x, -fwd.z));
    if (heading < 0) heading += 360;
    return {
      kt: state.airspeed * UNITS.KT,
      groundKt: Math.hypot(state.velocity.x, state.velocity.z) * UNITS.KT,
      ft: state.position.y * UNITS.FT,
      agl: Math.max(0, (state.position.y - AIRCRAFT.gearHeight - Math.max(state.groundHeight, 0)) * UNITS.FT),
      heading,
      pitch: RAD(euler.x),
      bank: -RAD(euler.z),
      vsFpm: state.velocity.y * UNITS.FPM,
      alpha: RAD(state.alpha),
      throttle: state.throttle,
      rpm: state.rpm,
      flaps: state.flaps,
      fuel: state.fuel / AIRCRAFT.fuelCapacity,
      fuelGal: state.fuel * UNITS.GAL,
      // Minutes of fuel left at the present throttle.
      endurance: state.fuel / Math.max(1e-6, (AIRCRAFT.fuelBurnIdle + (AIRCRAFT.fuelBurnFull - AIRCRAFT.fuelBurnIdle) * state.throttle) * (state.fuelScale ?? 1)) / 60,
      engine: state.engine,
      airframe: state.airframe,
      stalled: state.stalled,
      onGround: state.onGround,
      load: state.load,
      brakes: state.brakes,
      track: RAD(Math.atan2(state.velocity.x, -state.velocity.z)),
    };
  }

  return { state, controls, events, step, reset, placeOnRunway, placeAirborne, readout, axes: { fwd, up, right }, updateAxes };
}
