// The Wildfire Run's fire and water: forest fires with a heat that water knocks down, a tank the
// Tern fills by skimming the sea, and the falling curtain of water a release lets go, each blob
// carried by the aircraft's own speed, slowed by the air and checked against the fires where it lands.
import * as THREE from 'three';
import { glowSprite } from './airfield.js';

export const FIRE_SITES = [
  { id: 'cove', name: 'Cove Pines', x: -2200, z: 2000 },
  { id: 'west', name: 'West Gully', x: -2050, z: 1720 },
  { id: 'chapel', name: 'Chapel Wood', x: -1500, z: 2150 },
  { id: 'cliff', name: 'Cliff Stand', x: -3150, z: 1400 },
  { id: 'point', name: 'Seal Point', x: -3400, z: 820 },
];

const BLOBS = 140;
const REACH = 38;          // metres from a fire's centre that water still counts
const SOAK_PER_BLOB = 0.0135;

export function createWildfire(scene, terrain) {
  const fires = [];
  const blobs = [];
  const positions = new Float32Array(BLOBS * 3 * 4);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  const water = new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xe8f6ff, size: 3.4, map: glowSprite(), transparent: true, opacity: 0.85, depthWrite: false }));
  water.frustumCulled = false;
  scene.add(water);
  const scorch = new THREE.Group();
  scene.add(scorch);
  const scorchMaterial = new THREE.MeshLambertMaterial({ color: 0x3a2e26, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  // Faceted flame tongues: an orange outer cone and a yellow core, flickering with the heat.
  const flameGeometry = new THREE.ConeGeometry(1, 1, 5);
  flameGeometry.translate(0, 0.5, 0);
  const outerFlame = new THREE.MeshBasicMaterial({ color: 0xff5a14, transparent: true, opacity: 0.92, toneMapped: false });
  const innerFlame = new THREE.MeshBasicMaterial({ color: 0xffd24a, toneMapped: false });
  let clock = 0;

  /** A burn scar with a ragged edge, laid on the ground under a fire. */
  function scarGeometry() {
    const g = new THREE.CircleGeometry(44, 18);
    const pos = g.attributes.position;
    for (let i = 1; i < pos.count; i += 1) {
      const k = 0.7 + Math.random() * 0.45;
      pos.setXY(i, pos.getX(i) * k, pos.getY(i) * k);
    }
    return g;
  }

  function start(sites) {
    clear();
    for (const site of sites) {
      const y = terrain.heightAt(site.x, site.z);
      const tongues = new THREE.Group();
      const flames = [];
      for (let k = 0; k < 22; k += 1) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * 30;
        const fx = site.x + Math.cos(a) * r;
        const fz = site.z + Math.sin(a) * r;
        const fy = terrain.heightAt(fx, fz) - 0.5;
        const outer = new THREE.Mesh(flameGeometry, outerFlame);
        const inner = new THREE.Mesh(flameGeometry, innerFlame);
        outer.position.set(fx, fy, fz);
        inner.position.set(fx, fy, fz);
        outer.rotation.y = inner.rotation.y = Math.random() * Math.PI;
        tongues.add(outer, inner);
        flames.push({ outer, inner, height: 9 + Math.random() * 13, width: 2.4 + Math.random() * 2, phase: Math.random() * 10, rate: 7 + Math.random() * 6 });
      }
      scorch.add(tongues);
      fires.push({ ...site, y, heat: 1, out: false, tongues, flames });
      const burn = new THREE.Mesh(scarGeometry(), scorchMaterial);
      burn.rotation.x = -Math.PI / 2;
      burn.position.set(site.x, y + 0.5, site.z);
      scorch.add(burn);
    }
  }

  function clear() {
    fires.length = 0;
    blobs.length = 0;
    scorch.clear();
    geometry.setDrawRange(0, 0);
  }

  /** Let go of `amount` (0..1 of a tank) as a curtain of water from `position` at `velocity`. */
  function release(position, velocity, amount) {
    const count = Math.round(BLOBS * amount);
    for (let i = 0; i < count; i += 1) {
      const delay = (i / count) * 1.1; // the doors empty over about a second
      blobs.push({
        delay,
        p: position.clone(),
        v: velocity.clone().add(new THREE.Vector3((Math.random() - 0.5) * 5, -1 - Math.random() * 2, (Math.random() - 0.5) * 5)),
      });
    }
  }

  /** Advance water and fires; returns the fires knocked down this step. */
  function update(dt, aircraftPosition, aircraftVelocity) {
    const knocked = [];
    clock += dt;
    for (const fire of fires) {
      fire.tongues.visible = !fire.out;
      if (fire.out) continue;
      const size = 0.35 + fire.heat * 0.65;
      for (const f of fire.flames) {
        const flicker = 0.78 + 0.22 * Math.sin(clock * f.rate + f.phase) + 0.1 * Math.sin(clock * f.rate * 2.3 + f.phase * 2);
        f.outer.scale.set(f.width * size, f.height * size * flicker, f.width * size);
        f.inner.scale.set(f.width * size * 0.55, f.height * size * flicker * 0.62, f.width * size * 0.55);
      }
    }
    let n = 0;
    for (let i = blobs.length - 1; i >= 0; i -= 1) {
      const b = blobs[i];
      if (b.delay > 0) {
        b.delay -= dt;
        b.p.copy(aircraftPosition).y -= 1.4;
        b.v.copy(aircraftVelocity).add(new THREE.Vector3((Math.random() - 0.5) * 5, -1 - Math.random() * 2, (Math.random() - 0.5) * 5));
        continue;
      }
      const drag = Math.exp(-0.9 * dt);
      b.v.x *= drag;
      b.v.z *= drag;
      b.v.y = b.v.y * Math.exp(-0.25 * dt) - 9.81 * dt;
      b.p.addScaledVector(b.v, dt);
      const ground = Math.max(terrain.heightAt(b.p.x, b.p.z), 0);
      if (b.p.y <= ground + 1) {
        for (const fire of fires) {
          if (fire.out) continue;
          if (Math.hypot(b.p.x - fire.x, b.p.z - fire.z) < REACH) {
            fire.heat -= SOAK_PER_BLOB;
            if (fire.heat <= 0) { fire.heat = 0; fire.out = true; knocked.push(fire); }
          }
        }
        blobs.splice(i, 1);
        continue;
      }
      if (n < BLOBS * 4) {
        positions[n * 3] = b.p.x; positions[n * 3 + 1] = b.p.y; positions[n * 3 + 2] = b.p.z;
        n += 1;
      }
    }
    geometry.setDrawRange(0, n);
    geometry.attributes.position.needsUpdate = true;
    return knocked;
  }

  /** Where the middle of a load released now would come down (for the HUD), or null. */
  function predictSplash(position, velocity) {
    // Aim with the middle of the curtain: the doors take about a second to empty.
    const p = position.clone().addScaledVector(velocity, 0.55);
    p.y -= 1.4;
    const v = velocity.clone();
    for (let t = 0; t < 30; t += 0.05) {
      const drag = Math.exp(-0.9 * 0.05);
      v.x *= drag; v.z *= drag;
      v.y = v.y * Math.exp(-0.25 * 0.05) - 9.81 * 0.05;
      p.addScaledVector(v, 0.05);
      if (p.y <= Math.max(terrain.heightAt(p.x, p.z), 0) + 1) return p;
    }
    return null;
  }

  /** How much smoke the aircraft is flying through: 1 in a column's core, 0 clear of it. */
  function smokeExposure(position, wind) {
    let worst = 0;
    for (const fire of fires) {
      if (fire.out) continue;
      const rise = position.y - fire.y;
      if (rise < 0 || rise > 320) continue;
      const cx = fire.x + wind.x * rise * 0.12;
      const cz = fire.z + wind.z * rise * 0.12;
      const d = Math.hypot(position.x - cx, position.z - cz);
      worst = Math.max(worst, (1 - Math.min(1, d / (26 + rise * 0.15))) * fire.heat);
    }
    return worst;
  }

  return { fires, start, clear, release, update, predictSplash, smokeExposure, get airborneWater() { return blobs.length; } };
}
