// Particles: one soft-sprite point system per look (smoke, fire, dust, sparkle), each particle
// with its own life, growth, drift and fade. Emitters on top of it: the airshow smoke trail,
// a damaged engine's smoke, Mount Ember's ash plume, the drop zones' signal flares, crash fire,
// sea spray, touchdown dust and the burst of gold when a ring is threaded.
import * as THREE from 'three';
import { glowSprite } from './airfield.js';
import { VOLCANO } from './config.js';

const VERTEX = /* glsl */ `
  attribute float size;
  attribute float alpha;
  attribute vec3 tint;
  uniform float scale;
  varying float vAlpha;
  varying vec3 vTint;
  #include <fog_pars_vertex>
  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * scale / max(-mvPosition.z, 0.1);
    gl_Position = projectionMatrix * mvPosition;
    vAlpha = alpha;
    vTint = tint;
    #include <fog_vertex>
  }
`;
const FRAGMENT = /* glsl */ `
  uniform sampler2D map;
  varying float vAlpha;
  varying vec3 vTint;
  #include <fog_pars_fragment>
  void main() {
    float a = texture2D(map, gl_PointCoord).a * vAlpha;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vTint, a);
    #include <fog_fragment>
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function createPointSystem(capacity, additive) {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(capacity * 3);
  const sizes = new Float32Array(capacity);
  const alphas = new Float32Array(capacity);
  const tints = new Float32Array(capacity * 3);
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('alpha', new THREE.BufferAttribute(alphas, 1).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('tint', new THREE.BufferAttribute(tints, 3).setUsage(THREE.DynamicDrawUsage));
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { scale: { value: 600 }, map: { value: null } }]);
  uniforms.map.value = glowSprite();
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, fog: true,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  const particles = [];
  for (let i = 0; i < capacity; i += 1) particles.push({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 1, s1: 1, a0: 1, r: 1, g: 1, b: 1, drag: 0, rise: 0 });
  let cursor = 0;
  const colour = new THREE.Color();

  function emit(x, y, z, vx, vy, vz, life, s0, s1, a0, hex, drag = 0.4, rise = 0) {
    const p = particles[cursor];
    cursor = (cursor + 1) % capacity;
    colour.set(hex);
    Object.assign(p, { life, max: life, x, y, z, vx, vy, vz, s0, s1, a0, r: colour.r, g: colour.g, b: colour.b, drag, rise });
  }

  function update(dt) {
    for (let i = 0; i < capacity; i += 1) {
      const p = particles[i];
      if (p.life <= 0) { alphas[i] = 0; continue; }
      p.life -= dt;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vz *= k; p.vy = p.vy * k + p.rise * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const t = 1 - p.life / p.max;
      positions[i * 3] = p.x; positions[i * 3 + 1] = p.y; positions[i * 3 + 2] = p.z;
      sizes[i] = p.s0 + (p.s1 - p.s0) * t;
      alphas[i] = p.a0 * Math.min(1, t * 8) * (1 - t) * (1 - t * 0.3);
      tints[i * 3] = p.r; tints[i * 3 + 1] = p.g; tints[i * 3 + 2] = p.b;
    }
    for (const name of ['position', 'size', 'alpha', 'tint']) geometry.attributes[name].needsUpdate = true;
  }

  function setScale(pixelHeight, fov) {
    material.uniforms.scale.value = pixelHeight / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
  }

  function clear() { for (const p of particles) p.life = 0; }

  return { points, emit, update, setScale, clear };
}

export function createEffects(scene, terrain) {
  const smoke = createPointSystem(2600, false);
  const glow = createPointSystem(900, true);
  scene.add(smoke.points, glow.points);
  const timers = { trail: 0, damage: 0, plume: 0, flare: 0, fire: 0 };
  const flares = [];
  let fires = [];
  let fireClock = 0;
  let fire = null;
  const back = new THREE.Vector3();
  const jitter = () => Math.random() - 0.5;

  function update(dt, craft, options) {
    // Airshow smoke from the tail.
    timers.trail += dt;
    if (options.smokeOn && craft && timers.trail > 0.02) {
      timers.trail = 0;
      back.set(0, -0.2, 4.8).applyQuaternion(craft.quaternion).add(craft.position);
      smoke.emit(back.x, back.y, back.z, jitter(), jitter(), jitter(), 7, 2.2, 11, 0.85, 0xffffff, 0.6, 0.15);
    }
    // A sick engine smokes.
    timers.damage += dt;
    if (craft && options.engineHealth < 0.6 && timers.damage > 0.05) {
      timers.damage = 0;
      back.set(0, 0.2, -3.2).applyQuaternion(craft.quaternion).add(craft.position);
      const shade = options.engineHealth < 0.3 ? 0x2b2b2b : 0x6b6b6b;
      smoke.emit(back.x, back.y, back.z, jitter() * 2, 1 + jitter(), jitter() * 2, 3.5, 1.2, 7, 0.7, shade, 0.8, 0.6);
    }
    // Mount Ember's plume.
    timers.plume += dt;
    while (timers.plume > 0.09) {
      timers.plume -= 0.09;
      const top = terrain.heightAt(VOLCANO.x, VOLCANO.z) + 20;
      smoke.emit(VOLCANO.x + jitter() * 120, top, VOLCANO.z + jitter() * 120, 2 + jitter() * 3, 9 + Math.random() * 6, -1.5 + jitter() * 3, 26, 70, 330, 0.55, Math.random() < 0.5 ? 0x8d8782 : 0x6f6a66, 0.05, 0.4);
    }
    // Signal flares over active drop zones.
    timers.flare += dt;
    while (timers.flare > 0.06) {
      timers.flare -= 0.06;
      for (const f of flares) {
        smoke.emit(f.x + jitter() * 3, f.y + 1, f.z + jitter() * 3, jitter() * 2 + 1.2, 7 + Math.random() * 3, jitter() * 2, 13, 4, 34, 0.85, 0xff7a2e, 0.12, 0.5);
        glow.emit(f.x, f.y + 1.2, f.z, jitter(), 2, jitter(), 0.4, 5, 2, 0.9, 0xff5a20, 0.5, 0);
      }
    }
    // Wreck fire.
    if (fire) {
      timers.fire += dt;
      while (timers.fire > 0.03) {
        timers.fire -= 0.03;
        glow.emit(fire.x + jitter() * 4, fire.y + 1, fire.z + jitter() * 4, jitter() * 2, 5 + Math.random() * 5, jitter() * 2, 0.9, 6, 2, 0.9, Math.random() < 0.5 ? 0xff7a1a : 0xffc04a, 0.5, 2);
        smoke.emit(fire.x + jitter() * 4, fire.y + 3, fire.z + jitter() * 4, jitter() * 3, 6 + Math.random() * 4, jitter() * 3, 9, 6, 40, 0.65, 0x262422, 0.2, 0.6);
      }
    }
    // Forest fires: flames scattered over each burning patch, a column of smoke leaning downwind.
    fireClock += dt;
    const wind = options.wind;
    while (fireClock > 0.05) {
      fireClock -= 0.05;
      for (const f of fires) {
        if (f.out) continue;
        const spread = 10 + f.heat * 30;
        for (let k = 0; k < 3; k += 1) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.sqrt(Math.random()) * spread;
          const fx = f.x + Math.cos(a) * r;
          const fz = f.z + Math.sin(a) * r;
          glow.emit(fx, f.y + 4 + Math.random() * 8, fz, jitter() * 3, 8 + Math.random() * 8, jitter() * 3, 0.7 + Math.random() * 0.5, 5 * (0.5 + f.heat), 1.5, 0.9, Math.random() < 0.55 ? 0xff7a2a : 0xffd060, 0.4, 2);
        }
        const wx = wind ? wind.x : 0;
        const wz = wind ? wind.z : 0;
        smoke.emit(f.x + jitter() * spread * 0.5, f.y + 16, f.z + jitter() * spread * 0.5, wx * 0.7 + jitter() * 1.5, 13 + Math.random() * 6, wz * 0.7 + jitter() * 1.5, 14, 9, 52 * (0.5 + f.heat * 0.6), 0.5 * (0.4 + f.heat * 0.6), Math.random() < 0.5 ? 0x4a4240 : 0x7a6f66, 0.04, 0.8);
      }
    }
    smoke.update(dt);
    glow.update(dt);
  }

  function explode(position, inWater) {
    if (inWater) {
      for (let i = 0; i < 90; i += 1) smoke.emit(position.x, 0.5, position.z, jitter() * 26, 8 + Math.random() * 22, jitter() * 26, 2.5, 3, 12, 0.9, 0xe8f4fa, 1.2, -9);
      return;
    }
    for (let i = 0; i < 120; i += 1) glow.emit(position.x, position.y + 1, position.z, jitter() * 40, Math.random() * 30, jitter() * 40, 1.2, 9, 3, 1, Math.random() < 0.5 ? 0xff8a2a : 0xffd060, 1.6, -4);
    for (let i = 0; i < 60; i += 1) smoke.emit(position.x, position.y + 2, position.z, jitter() * 18, Math.random() * 12, jitter() * 18, 6, 8, 30, 0.8, 0x2b2826, 0.8, 0.8);
    fire = { x: position.x, y: position.y, z: position.z };
  }

  function dust(position, kind) {
    const tint = kind === 'runway' ? 0xb9b4a8 : kind === 'water' ? 0xeaf4f8 : 0xa88a5c;
    for (let i = 0; i < 16; i += 1) smoke.emit(position.x + jitter() * 3, position.y + 0.3, position.z + jitter() * 3, jitter() * 6, 1 + Math.random() * 2, jitter() * 6, 1.8, 1.5, 7, 0.55, tint, 1.5, 0.2);
  }

  /** White smoke from both main wheels at touchdown, heavier the harder the arrival. */
  function tyreSmoke(position, quaternion, strength) {
    for (const side of [-1.25, 1.25]) {
      back.set(side, -1.4, -0.2).applyQuaternion(quaternion).add(position);
      for (let i = 0; i < 8 + strength * 14; i += 1) smoke.emit(back.x, back.y, back.z, jitter() * 3, 0.6 + Math.random() * 1.5, jitter() * 3 + 2, 1.6 + strength, 1.2, 6 + strength * 4, 0.75, 0xf2f0ea, 1.4, 0.3);
    }
  }

  function sparkle(position) {
    for (let i = 0; i < 70; i += 1) {
      const a = Math.random() * Math.PI * 2;
      glow.emit(position.x, position.y, position.z, Math.cos(a) * 18, Math.sin(a) * 18, jitter() * 10, 0.9, 4, 1, 1, Math.random() < 0.6 ? 0xffd34d : 0xffffff, 1.5, 0);
    }
  }

  /** Burn these fires (objects with x, y, z, heat and out, updated by the wildfire module). */
  function setFires(list) {
    fires = list;
  }

  /** A burst of sea spray, for scooping water at speed. */
  function spray(position) {
    for (let i = 0; i < 6; i += 1) smoke.emit(position.x + jitter() * 3, 0.6, position.z + jitter() * 3, jitter() * 8, 3 + Math.random() * 4, jitter() * 8, 1.4, 2, 9, 0.8, 0xf4fbff, 1.2, -6);
  }

  function setFlares(list) {
    flares.length = 0;
    for (const f of list) flares.push({ x: f.x, y: terrain.heightAt(f.x, f.z), z: f.z });
  }

  function reset() {
    fire = null;
    smoke.clear();
    glow.clear();
  }

  /** Warm the persistent emitters so a fresh scene already shows a full plume. */
  function prewarm(seconds) {
    for (let t = 0; t < seconds; t += 0.1) update(0.1, null, { smokeOn: false, engineHealth: 1 });
  }

  function resize(pixelHeight, fov) {
    smoke.setScale(pixelHeight, fov);
    glow.setScale(pixelHeight, fov);
  }

  return { update, explode, dust, tyreSmoke, sparkle, spray, setFlares, setFires, reset, prewarm, resize };
}
