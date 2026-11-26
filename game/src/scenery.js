// Everything that grows or stands on the islands: pine and broadleaf woods planted by the
// terrain's forest field, the fishing village of Gullhaven with its harbour and boats, the
// lighthouse on Lighthouse Key, Mount Ember's lava pool, and the marked supply-drop clearings.
// It also keeps a spatial index of the trees so a low pass through the canopy has consequences.
import * as THREE from 'three';
import { DROP_ZONES, LIGHTHOUSE, VILLAGE, VOLCANO, WORLD } from './config.js';
import { createRandom } from './noise.js';
import { instanced, mergeParts, transform } from './geometry-utils.js';

const TREE_CELL = 80;

function pineGeometry() {
  return mergeParts([
    { geometry: new THREE.CylinderGeometry(0.35, 0.5, 3, 5), matrix: transform(0, 1.5, 0), colour: 0x6b4a2c },
    { geometry: new THREE.ConeGeometry(3.6, 7, 7), matrix: transform(0, 6, 0), colour: 0x2f6b3a },
    { geometry: new THREE.ConeGeometry(2.7, 6, 7), matrix: transform(0, 9.6, 0, 0, 0.4, 0), colour: 0x37794a },
    { geometry: new THREE.ConeGeometry(1.6, 4, 7), matrix: transform(0, 12.6, 0, 0, 0.9, 0), colour: 0x3f8551 },
  ]);
}

function broadleafGeometry() {
  return mergeParts([
    { geometry: new THREE.CylinderGeometry(0.35, 0.55, 4, 5), matrix: transform(0, 2, 0), colour: 0x6e4c2e },
    { geometry: new THREE.IcosahedronGeometry(3.8, 0), matrix: transform(0, 6.6, 0, 0.3, 0.2, 0, 1, 0.85, 1), colour: 0x5c9a3e },
    { geometry: new THREE.IcosahedronGeometry(2.6, 0), matrix: transform(1.6, 8.4, 0.6, 0.6, 0.1, 0.4), colour: 0x6aab46 },
  ]);
}

function palmGeometry() {
  const parts = [{ geometry: new THREE.CylinderGeometry(0.25, 0.4, 8, 5), matrix: transform(0.4, 4, 0, 0, 0, -0.1), colour: 0x8a6a42 }];
  for (let k = 0; k < 6; k += 1) {
    const a = (k / 6) * Math.PI * 2;
    parts.push({ geometry: new THREE.BoxGeometry(4.2, 0.12, 0.9), matrix: transform(1.2 + Math.cos(a) * 1.9, 8.1, Math.sin(a) * 1.9, 0, -a, -0.35), colour: 0x4f9a3a });
  }
  return mergeParts(parts);
}

function houseParts(wall, roof) {
  return mergeParts([
    { geometry: new THREE.BoxGeometry(7, 4.6, 6), matrix: transform(0, 2.3, 0), colour: wall },
    { geometry: new THREE.CylinderGeometry(0.01, 5.4, 3, 4), matrix: transform(0, 6.0, 0, 0, Math.PI / 4, 0, 1.08, 1, 0.92), colour: roof },
    { geometry: new THREE.BoxGeometry(1.3, 2.2, 0.2), matrix: transform(0, 1.1, 3.05), colour: 0x5a3b26 },
  ]);
}

export function createScenery(terrain) {
  const group = new THREE.Group();
  group.name = 'scenery';
  const random = createRandom(WORLD.seed ^ 0x7a11);
  const treeIndex = new Map();
  const vertexColoured = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

  // --- Woods --------------------------------------------------------------------------------
  const pines = [];
  const broadleaves = [];
  const palms = [];
  const half = WORLD.size / 2 - 200;
  for (let attempt = 0; attempt < 200000 && pines.length + broadleaves.length < 17000; attempt += 1) {
    const x = (random() * 2 - 1) * half;
    const z = (random() * 2 - 1) * half;
    const h = terrain.heightAt(x, z);
    if (h < 3 || h > 600) continue;
    if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.radius * 0.5) continue;
    if (terrain.isPadded(x, z) || Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < VILLAGE.radius + 60) continue;
    if (terrain.slopeAt(x, z) > 0.36) continue;
    if (h < 9) {
      if (random() < 0.35) palms.push({ x, y: h - 0.3, z, yaw: random() * 6.28, sx: 0.9 + random() * 0.5, colour: 0xffffff });
      continue;
    }
    const density = terrain.forestDensity(x, z);
    if (random() > density * 0.92 + 0.04) continue;
    const scale = 1.0 + random() * 0.8;
    const shade = 0.82 + random() * 0.3;
    const record = { x, y: h - 0.4, z, yaw: random() * Math.PI * 2, sx: scale, sy: scale * (0.9 + random() * 0.35), sz: scale, colour: new THREE.Color(shade, shade, shade).getHex() };
    const isPine = h > 160 || random() < 0.55;
    (isPine ? pines : broadleaves).push(record);
    const top = h + (isPine ? 14.6 : 10.5) * record.sy;
    const key = `${Math.floor(x / TREE_CELL)},${Math.floor(z / TREE_CELL)}`;
    if (!treeIndex.has(key)) treeIndex.set(key, []);
    treeIndex.get(key).push({ x, z, top, radius: 3.4 * scale });
  }
  // Undergrowth and boulders: small faceted bushes on the grass and rocks on the steeper ground,
  // so the slopes read at drop-run height instead of as bare triangles.
  const bushes = [];
  const boulders = [];
  for (let attempt = 0; attempt < 90000 && bushes.length < 14000; attempt += 1) {
    const x = (random() * 2 - 1) * half;
    const z = (random() * 2 - 1) * half;
    const h = terrain.heightAt(x, z);
    if (h < 6 || h > 700 || terrain.isPadded(x, z)) continue;
    if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.radius * 0.45) continue;
    const slope = terrain.slopeAt(x, z);
    const scale = 1 + random() * 1.6;
    if (slope > 0.3) {
      if (random() < 0.5) boulders.push({ x, y: h - 0.3, z, yaw: random() * 6.28, sx: scale * 1.4, sy: scale * 0.9, sz: scale * 1.2, colour: new THREE.Color(0.55 + random() * 0.15, 0.52 + random() * 0.12, 0.47 + random() * 0.1).getHex() });
    } else if (random() < 0.55 + terrain.forestDensity(x, z) * 0.4) {
      const g = 0.75 + random() * 0.35;
      bushes.push({ x, y: h - 0.2, z, yaw: random() * 6.28, sx: scale, sy: scale * 0.7, sz: scale, colour: new THREE.Color(0.32 * g, 0.55 * g, 0.24 * g).getHex() });
    }
  }
  const bushMesh = instanced(new THREE.IcosahedronGeometry(1.2, 0), new THREE.MeshLambertMaterial({ flatShading: true }), bushes);
  bushMesh.receiveShadow = true;
  const boulderMesh = instanced(new THREE.DodecahedronGeometry(1.1, 0), new THREE.MeshLambertMaterial({ flatShading: true }), boulders);
  boulderMesh.castShadow = true;
  group.add(bushMesh, boulderMesh);

  for (const [geometry, records] of [[pineGeometry(), pines], [broadleafGeometry(), broadleaves], [palmGeometry(), palms]]) {
    const mesh = instanced(geometry, vertexColoured, records);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // --- Gullhaven village and harbour ---------------------------------------------------------
  const walls = [0xf4efe4, 0xf2dcc0, 0xdfe9ef, 0xf6e7b5, 0xeac9c0];
  const houses = [];
  for (let k = 0; k < 220 && houses.length < 46; k += 1) {
    const a = random() * Math.PI * 2;
    const r = Math.sqrt(random()) * VILLAGE.radius;
    const x = VILLAGE.x + Math.cos(a) * r;
    const z = VILLAGE.z + Math.sin(a) * r;
    const h = terrain.heightAt(x, z);
    if (h < 3.5 || terrain.slopeAt(x, z) > 0.2) continue;
    if (houses.some((o) => Math.hypot(o.x - x, o.z - z) < 14)) continue;
    houses.push({ x, y: h - 0.2, z, yaw: Math.round(random() * 4) * (Math.PI / 2) + (random() - 0.5) * 0.3, sx: 0.9 + random() * 0.4, colour: walls[Math.floor(random() * walls.length)] });
  }
  const houseMesh = instanced(houseParts(0xffffff, 0xb9553a), vertexColoured.clone(), houses.map((h) => ({ ...h, colour: 0xffffff })));
  houseMesh.castShadow = true;
  group.add(houseMesh);
  const chapel = new THREE.Mesh(mergeParts([
    { geometry: new THREE.BoxGeometry(9, 7, 15), matrix: transform(0, 3.5, 0), colour: 0xf7f3ea },
    { geometry: new THREE.BoxGeometry(4, 16, 4), matrix: transform(0, 8, -8.5), colour: 0xf7f3ea },
    { geometry: new THREE.ConeGeometry(3.2, 5, 4), matrix: transform(0, 18.5, -8.5, 0, Math.PI / 4, 0), colour: 0x3f6f8a },
    { geometry: new THREE.CylinderGeometry(0.01, 7.2, 3.4, 4), matrix: transform(0, 8.7, 0, 0, Math.PI / 4, 0, 0.9, 1, 1.5), colour: 0xb9553a },
  ]), vertexColoured);
  chapel.position.set(VILLAGE.x + 30, terrain.heightAt(VILLAGE.x + 30, VILLAGE.z - 20), VILLAGE.z - 20);
  chapel.castShadow = true;
  group.add(chapel);

  // The harbour: find the shore south of the village and run a pier out from it.
  let shoreZ = VILLAGE.z;
  while (terrain.heightAt(VILLAGE.x, shoreZ) > 0.5 && shoreZ < VILLAGE.z + 1500) shoreZ += 10;
  const pier = new THREE.Mesh(new THREE.BoxGeometry(6, 1.2, 120), new THREE.MeshLambertMaterial({ color: 0x8a6d4f, flatShading: true }));
  pier.position.set(VILLAGE.x, 1.1, shoreZ + 50);
  group.add(pier);
  const boatGeometry = mergeParts([
    { geometry: new THREE.CylinderGeometry(1.6, 1.0, 9, 6, 1), matrix: transform(0, 0.6, 0, Math.PI / 2, 0, 0, 1, 1, 0.55), colour: 0xffffff },
    { geometry: new THREE.BoxGeometry(2, 1.6, 3), matrix: transform(0, 1.8, 0.8), colour: 0xe8eef2 },
    { geometry: new THREE.CylinderGeometry(0.08, 0.08, 6, 4), matrix: transform(0, 4, -1), colour: 0x8a6d4f },
  ]);
  const boatColours = [0xd8473a, 0x2f7fb8, 0xf2b53b, 0x2e9c84];
  const boats = [];
  for (let k = 0; k < 9; k += 1) {
    const x = VILLAGE.x + (k - 4) * 28 + (random() - 0.5) * 10;
    const z = shoreZ + 25 + random() * 120;
    if (terrain.heightAt(x, z) > -0.6) continue;
    boats.push({ x, y: 0.2, z, yaw: random() * 6.28, colour: boatColours[k % 4] });
  }
  group.add(instanced(boatGeometry, vertexColoured, boats));

  // --- Lighthouse Key ------------------------------------------------------------------------
  const stripes = document.createElement('canvas');
  stripes.width = 8; stripes.height = 64;
  const sctx = stripes.getContext('2d');
  for (let s = 0; s < 4; s += 1) { sctx.fillStyle = s % 2 ? '#ffffff' : '#d23a2c'; sctx.fillRect(0, s * 16, 8, 16); }
  const stripeTexture = new THREE.CanvasTexture(stripes);
  stripeTexture.colorSpace = THREE.SRGBColorSpace;
  const lighthouse = new THREE.Group();
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 4, 26, 12), new THREE.MeshLambertMaterial({ map: stripeTexture }));
  tower.position.y = 13;
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 0.8, 12), new THREE.MeshLambertMaterial({ color: 0x2f3438 }));
  gallery.position.y = 26.4;
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 3, 10), new THREE.MeshBasicMaterial({ color: 0xfff0b0 }));
  lamp.position.y = 28.3;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2.6, 2.6, 10), new THREE.MeshLambertMaterial({ color: 0xd23a2c }));
  cap.position.y = 31.1;
  const beamGeometry = new THREE.ConeGeometry(9, 160, 16, 1, true);
  beamGeometry.rotateZ(Math.PI / 2);
  beamGeometry.translate(80, 0, 0);
  const beam = new THREE.Mesh(beamGeometry, new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  beam.position.y = 28.3;
  lighthouse.add(tower, gallery, lamp, cap, beam);
  lighthouse.traverse((o) => { if (o !== beam) o.castShadow = true; });
  lighthouse.position.set(LIGHTHOUSE.x, terrain.heightAt(LIGHTHOUSE.x, LIGHTHOUSE.z) - 0.5, LIGHTHOUSE.z);
  group.add(lighthouse);

  // --- Mount Ember's lava pool ---------------------------------------------------------------
  const crater = new THREE.Mesh(
    new THREE.CircleGeometry(VOLCANO.crater * 0.55, 18),
    new THREE.MeshBasicMaterial({ color: 0xff5a1f }),
  );
  crater.rotation.x = -Math.PI / 2;
  crater.position.set(VOLCANO.x, terrain.heightAt(VOLCANO.x, VOLCANO.z) + 6, VOLCANO.z);
  group.add(crater);

  // --- Supply-drop clearings: a stone ring, a cross panel and a tent ---------------------------
  const stones = [];
  const markers = [];
  for (const zone of DROP_ZONES) {
    const y = terrain.heightAt(zone.x, zone.z);
    for (let k = 0; k < 24; k += 1) {
      const a = (k / 24) * Math.PI * 2;
      const sx = zone.x + Math.cos(a) * zone.radius * 0.7;
      const sz = zone.z + Math.sin(a) * zone.radius * 0.7;
      stones.push({ x: sx, y: terrain.heightAt(sx, sz) + 0.3, z: sz, yaw: a, sx: 1.6, sy: 0.6, sz: 1.6, colour: 0xf5f2ea });
    }
    const cross = new THREE.Group();
    const arm = new THREE.BoxGeometry(22, 0.3, 4);
    const orange = new THREE.MeshLambertMaterial({ color: 0xff6a1a });
    const a1 = new THREE.Mesh(arm, orange);
    const a2 = new THREE.Mesh(arm, orange);
    a1.rotation.y = Math.PI / 4;
    a2.rotation.y = -Math.PI / 4;
    cross.add(a1, a2);
    cross.position.set(zone.x, y + 0.2, zone.z);
    const tent = new THREE.Mesh(new THREE.ConeGeometry(4, 4, 4), new THREE.MeshLambertMaterial({ color: 0x3f7f6a, flatShading: true }));
    tent.position.set(zone.x + zone.radius * 0.9, terrain.heightAt(zone.x + zone.radius * 0.9, zone.z) + 2, zone.z);
    tent.castShadow = true;
    group.add(cross, tent);
    markers.push({ zone, position: new THREE.Vector3(zone.x, y, zone.z) });
  }
  group.add(instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), stones));

  /** The tallest tree top within `radius` of (x, z), or -Infinity. */
  function treeTopNear(x, z, radius) {
    let best = -Infinity;
    const cx = Math.floor(x / TREE_CELL);
    const cz = Math.floor(z / TREE_CELL);
    for (let i = cx - 1; i <= cx + 1; i += 1) {
      for (let j = cz - 1; j <= cz + 1; j += 1) {
        const list = treeIndex.get(`${i},${j}`);
        if (!list) continue;
        for (const t of list) if (Math.hypot(t.x - x, t.z - z) < radius + t.radius && t.top > best) best = t.top;
      }
    }
    return best;
  }

  function update(time, night) {
    beam.rotation.y = time * 0.9;
    beam.visible = night;
    crater.material.color.setHSL(0.04 + Math.sin(time * 1.7) * 0.01, 1, 0.5 + Math.sin(time * 2.3) * 0.05);
  }

  return { group, update, treeTopNear, dropMarkers: markers, treeCount: pines.length + broadleaves.length };
}
