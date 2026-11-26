// The archipelago: a height field carved from island blobs, fractal hills, ridged mountains and
// the cone of Mount Ember, flattened where the runways, the village and the drop clearings sit.
// It builds one flat-shaded, vertex-coloured mesh and answers height and surface queries that
// match that mesh triangle for triangle, so the wheels touch exactly what the eye sees.
import * as THREE from 'three';
import { AIRFIELDS, COLORS, DROP_ZONES, VILLAGE, VOLCANO, WORLD } from './config.js';
import { clamp, createRandom, createSimplex2D, fbm, lerp, ridged, smoothstep } from './noise.js';

const ISLANDS = [
  { x: -500, z: -250, rx: 3700, rz: 3050, weight: 1 },     // Halcyon, the main island
  { x: -1500, z: -2100, rx: 2050, rz: 1750, weight: 1 },   // Ember's lobe
  { x: 1750, z: 950, rx: 1250, rz: 1500, weight: 0.9 },    // the airfield plain
  { x: 4550, z: -1700, rx: 820, rz: 560, weight: 0.75 },   // Puffin Rock
  { x: 3080, z: 2060, rx: 430, rz: 320, weight: 0.6 },     // Lighthouse Key
  { x: -4750, z: 2300, rx: 900, rz: 650, weight: 0.7 },    // Westwind Isle
  { x: 1250, z: -4350, rx: 760, rz: 520, weight: 0.65 },   // Northcap
];

/** A runway's own frame: along-track and across-track distances from its centre. */
export function runwayFrame(field, x, z) {
  const h = THREE.MathUtils.degToRad(field.heading);
  const dx = x - field.x;
  const dz = z - field.z;
  return { along: dx * Math.sin(h) - dz * Math.cos(h), across: dx * Math.cos(h) + dz * Math.sin(h) };
}

export function createTerrain() {
  const random = createRandom(WORLD.seed);
  const coastNoise = createSimplex2D(random);
  const hillNoise = createSimplex2D(random);
  const ridgeNoise = createSimplex2D(random);
  const detailNoise = createSimplex2D(random);
  const forestNoise = createSimplex2D(random);

  function islandField(x, z) {
    const warp = fbm(coastNoise, x / 950, z / 950, 4) * 0.24;
    let best = -1;
    for (const island of ISLANDS) {
      const dx = (x - island.x) / island.rx;
      const dz = (z - island.z) / island.rz;
      const f = (1 - (Math.sqrt(dx * dx + dz * dz) + warp)) * island.weight;
      if (f > best) best = f;
    }
    return best;
  }

  function naturalHeight(x, z) {
    const f = islandField(x, z);
    let h;
    if (f <= 0) {
      h = 1.5 + f * 260;
    } else {
      const hills = fbm(hillNoise, x / 1500, z / 1500, 5) * 0.5 + 0.5;
      const ridge = ridged(ridgeNoise, x / 2300 + 7.3, z / 2300 - 2.1, 5);
      const onVolcano = 1 - smoothstep(VOLCANO.radius * 0.45, VOLCANO.radius * 1.05, Math.hypot(x - VOLCANO.x, z - VOLCANO.z));
      const mountains = smoothstep(1300, -1100, x + 0.35 * z) * (1 - onVolcano);
      h = 1.5 + f * 70 + smoothstep(0.02, 0.5, f) * (hills * 160 + Math.pow(ridge, 2.2) * 880 * mountains);
      h += detailNoise(x / 160, z / 160) * 6 * smoothstep(0.02, 0.2, f);
    }
    const dv = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
    const cone = clamp(1 - dv / VOLCANO.radius, 0, 1);
    const gullies = 1 + 0.05 * Math.sin(Math.atan2(z - VOLCANO.z, x - VOLCANO.x) * 11 + detailNoise(x / 500, z / 500) * 3);
    h += Math.pow(cone, 1.75) * VOLCANO.height * gullies;
    if (dv < VOLCANO.crater) h -= Math.pow(1 - dv / VOLCANO.crater, 1.4) * 330;
    return Math.max(h, WORLD.seaFloor);
  }

  // Flat pads: runways (with their aprons), the village shelf and the drop clearings.
  const pads = [];
  for (const field of AIRFIELDS) {
    pads.push({ kind: 'runway', field, halfLength: field.length / 2 + 170, halfWidth: field.width / 2 + 150, blend: 320, elevation: field.elevation });
  }
  pads.push({ kind: 'disc', x: VILLAGE.x, z: VILLAGE.z, radius: VILLAGE.radius, blend: 260, elevation: 9 });
  for (const zone of DROP_ZONES) {
    pads.push({ kind: 'disc', x: zone.x, z: zone.z, radius: zone.radius + 20, blend: 140, elevation: naturalHeight(zone.x, zone.z) });
    zone.elevation = naturalHeight(zone.x, zone.z);
  }

  function padWeight(pad, x, z) {
    let outside;
    if (pad.kind === 'runway') {
      const frame = runwayFrame(pad.field, x, z);
      const da = Math.max(0, Math.abs(frame.along) - pad.halfLength);
      const dc = Math.max(0, Math.abs(frame.across) - pad.halfWidth);
      outside = Math.hypot(da, dc);
    } else {
      outside = Math.max(0, Math.hypot(x - pad.x, z - pad.z) - pad.radius);
    }
    return 1 - smoothstep(0, pad.blend, outside);
  }

  /**
   * Approach funnels: beyond each runway end the ground is held under a 2.2 degree plane, in a
   * corridor that widens with distance, so every approach is clear of hills (and of trees).
   */
  function approachCap(x, z) {
    let cap = Infinity;
    let weight = 0;
    for (const field of AIRFIELDS) {
      const frame = runwayFrame(field, x, z);
      const beyond = Math.abs(frame.along) - field.length / 2;
      if (beyond <= 0 || beyond > 2600) continue;
      const halfWidth = field.width / 2 + 90 + beyond * 0.16;
      const w = (1 - smoothstep(halfWidth, halfWidth + 220, Math.abs(frame.across))) * (1 - smoothstep(2200, 2600, beyond));
      if (w <= 0) continue;
      const limit = field.elevation + beyond * Math.tan(THREE.MathUtils.degToRad(2.2));
      if (w > weight) weight = w;
      cap = Math.min(cap, limit + (1 - w) * 400);
    }
    return { cap, weight };
  }

  function shapedHeight(x, z) {
    let h = naturalHeight(x, z);
    for (const pad of pads) {
      const w = padWeight(pad, x, z);
      if (w > 0) h = lerp(h, pad.elevation, w);
    }
    const approach = approachCap(x, z);
    if (h > approach.cap) h = Math.max(approach.cap, Math.min(h, 1.5));
    return h;
  }

  // Sample the grid once; every later query interpolates these samples.
  const n = WORLD.cells;
  const cell = WORLD.size / n;
  const half = WORLD.size / 2;
  const heights = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j += 1) {
    for (let i = 0; i <= n; i += 1) heights[j * (n + 1) + i] = shapedHeight(-half + i * cell, -half + j * cell);
  }
  const sample = (i, j) => heights[j * (n + 1) + i];

  /** Ground height under (x, z), on the exact triangle the mesh draws. */
  function heightAt(x, z) {
    const fx = (x + half) / cell;
    const fz = (z + half) / cell;
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    if (i < 0 || j < 0 || i >= n || j >= n) return WORLD.seaFloor;
    const u = fx - i;
    const v = fz - j;
    const h00 = sample(i, j);
    const h11 = sample(i + 1, j + 1);
    if (u > v) {
      const h10 = sample(i + 1, j);
      return h00 + u * (h10 - h00) + v * (h11 - h10);
    }
    const h01 = sample(i, j + 1);
    return h00 + v * (h01 - h00) + u * (h11 - h01);
  }

  /** Steepness 0 (flat) to 1 (vertical) from the local height gradient. */
  function slopeAt(x, z) {
    const e = cell * 0.5;
    const gx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e);
    const gz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
    return 1 - 1 / Math.sqrt(1 + gx * gx + gz * gz);
  }

  /** What the wheels would roll on at (x, z): a runway, a grass strip, water or open ground. */
  function surfaceAt(x, z) {
    for (const field of AIRFIELDS) {
      const frame = runwayFrame(field, x, z);
      if (Math.abs(frame.along) <= field.length / 2 && Math.abs(frame.across) <= field.width / 2) {
        return { kind: field.kind === 'paved' ? 'runway' : 'strip', field, frame };
      }
    }
    if (heightAt(x, z) < 0.4) return { kind: 'water' };
    return { kind: 'ground' };
  }

  /** 0..1, where the woods grow thickest; the scenery plants trees by the same field. */
  function forestDensity(x, z) {
    return smoothstep(-0.1, 0.45, fbm(forestNoise, x / 1100, z / 1100, 4));
  }

  function isPadded(x, z) {
    for (const pad of pads) if (padWeight(pad, x, z) > 0.35) return true;
    return approachCap(x, z).weight > 0.3;
  }

  // Patchwork farmland on the gentle ground around Gullhaven and Halcyon Field: a slanted grid of
  // fields, each a crop picked by a hash of its cell, with a few left as meadow.
  const crops = [0xd8c25e, 0x93c04f, 0x9c7a52, 0xb9cf6a, 0xc9a24a, 0x7fae46].map((c) => new THREE.Color(c));
  const farmCentres = [{ x: VILLAGE.x, z: VILLAGE.z, r: 1150 }, { x: AIRFIELDS[0].x + 380, z: AIRFIELDS[0].z + 250, r: 1250 }];
  function farmland(x, z, h, slope) {
    if (h < 4 || h > 140 || slope > 0.1) return null;
    let near = 0;
    for (const c of farmCentres) near = Math.max(near, 1 - Math.hypot(x - c.x, z - c.z) / c.r);
    if (near <= 0) return null;
    for (const field of AIRFIELDS) {
      const frame = runwayFrame(field, x, z);
      if (Math.abs(frame.along) < field.length / 2 + 260 && Math.abs(frame.across) < field.width / 2 + 230) return null;
    }
    const u = (x * 0.94 + z * 0.34) / 150;
    const v = (z * 0.94 - x * 0.34) / 110;
    const hash = Math.abs(Math.sin(Math.floor(u) * 127.1 + Math.floor(v) * 311.7) * 43758.5453) % 1;
    if (hash > 0.35 + near * 0.6) return null;
    return crops[Math.floor(hash * 997) % crops.length];
  }

  const mesh = buildMesh();

  function buildMesh() {
    const tris = n * n * 2;
    const positions = new Float32Array(tris * 9);
    const colors = new Float32Array(tris * 9);
    const tint = new THREE.Color();
    const palette = Object.fromEntries(Object.entries(COLORS).map(([k, v]) => [k, new THREE.Color(v)]));
    const jitter = createRandom(WORLD.seed ^ 0x51f3);
    let p = 0;

    function faceColour(ax, ay, az, bx, by, bz, cx, cy, cz) {
      const h = (ay + by + cy) / 3;
      const x = (ax + bx + cx) / 3;
      const z = (az + bz + cz) / 3;
      // Face normal's y component gives the slope.
      const ux = bx - ax; const uy = by - ay; const uz = bz - az;
      const vx = cx - ax; const vy = cy - ay; const vz = cz - az;
      const nx = uy * vz - uz * vy; const ny = uz * vx - ux * vz; const nz = ux * vy - uy * vx;
      const slope = 1 - Math.abs(ny) / Math.hypot(nx, ny, nz);
      const wobble = detailNoise(x / 420, z / 420);
      const volcanic = clamp(1 - Math.hypot(x - VOLCANO.x, z - VOLCANO.z) / (VOLCANO.radius * 0.62), 0, 1);
      if (h < -0.5) {
        tint.copy(palette.seabed).lerp(palette.seabedDeep, smoothstep(-1, -70, h));
      } else if (h < 4.5 + wobble * 2.5) {
        tint.copy(h < 1.6 ? palette.wetSand : palette.sand);
      } else if (volcanic > 0.18 && h > 300) {
        tint.copy(palette.rockDark).lerp(palette.ash, smoothstep(0.2, 0.6, volcanic));
        // Lava runs down a few gullies from the crater.
        const angle = Math.atan2(z - VOLCANO.z, x - VOLCANO.x);
        const flow = Math.sin(angle * 5 + detailNoise(x / 260, z / 260) * 1.6);
        if (flow > 0.95 && volcanic > 0.45) tint.copy(palette.lava).lerp(palette.ash, smoothstep(0.4, 0.9, 1 - volcanic) * 0.3);
      } else if (h > 760 + wobble * 90 && slope < 0.55) {
        tint.copy(palette.snow);
      } else if (slope > 0.42 || h > 640 + wobble * 60) {
        tint.copy(slope > 0.62 ? palette.rockDark : palette.rock);
      } else {
        const forest = isPadded(x, z) ? 0 : forestDensity(x, z);
        const farm = farmland(x, z, h, slope);
        if (farm) {
          tint.copy(farm);
          const shade = 0.95 + jitter() * 0.08;
          return [tint.r * shade, tint.g * shade, tint.b * shade];
        }
        const meadow = smoothstep(0.2, 0.62, detailNoise(x / 900 + 31, z / 900 - 17)) * (1 - forest);
        tint.copy(palette.grass).lerp(palette.grassDark, smoothstep(-0.4, 0.6, wobble)).lerp(palette.meadow, meadow * 0.75).lerp(palette.forest, forest * 0.85);
        if (h > 420) tint.lerp(palette.rock, smoothstep(420, 640, h) * 0.6);
      }
      const shade = 0.94 + jitter() * 0.1;
      return [tint.r * shade, tint.g * shade, tint.b * shade];
    }

    function pushTri(ax, ay, az, bx, by, bz, cx, cy, cz) {
      const [r, g, b] = faceColour(ax, ay, az, bx, by, bz, cx, cy, cz);
      positions.set([ax, ay, az, bx, by, bz, cx, cy, cz], p);
      colors.set([r, g, b, r, g, b, r, g, b], p);
      p += 9;
    }

    for (let j = 0; j < n; j += 1) {
      for (let i = 0; i < n; i += 1) {
        const x0 = -half + i * cell;
        const x1 = x0 + cell;
        const z0 = -half + j * cell;
        const z1 = z0 + cell;
        const h00 = sample(i, j); const h10 = sample(i + 1, j);
        const h01 = sample(i, j + 1); const h11 = sample(i + 1, j + 1);
        pushTri(x0, h00, z0, x1, h11, z1, x1, h10, z0);
        pushTri(x0, h00, z0, x0, h01, z1, x1, h11, z1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const terrainMesh = new THREE.Mesh(geometry, material);
    terrainMesh.receiveShadow = true;
    terrainMesh.name = 'terrain';
    return terrainMesh;
  }

  return { mesh, heightAt, slopeAt, surfaceAt, forestDensity, isPadded, naturalHeight, cell };
}
