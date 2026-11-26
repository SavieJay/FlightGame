// Halcyon Field and Puffin Rock Strip: painted runways drawn on canvases in metre units, edge,
// threshold and approach lights, a working PAPI glide-slope indicator, hangars, a tower, an apron
// with parked aircraft, and windsocks that swing with the mission's wind.
import * as THREE from 'three';
import { AIRFIELDS } from './config.js';
import { runwayFrame } from './terrain.js';
import { createRandom } from './noise.js';

const PAPI_ANGLES = [2.5, 2.83, 3.17, 3.5]; // outer unit first

/** World position of a point given in a runway's frame (along the first-named direction, across to its right). */
export function fieldPoint(field, along, across, up = 0) {
  const h = THREE.MathUtils.degToRad(field.heading);
  return new THREE.Vector3(
    field.x + along * Math.sin(h) + across * Math.cos(h),
    field.elevation + up,
    field.z - along * Math.cos(h) + across * Math.sin(h),
  );
}

export function fieldYaw(field) {
  return -THREE.MathUtils.degToRad(field.heading);
}

function paintRunway(field) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 4096;
  const ctx = canvas.getContext('2d');
  const W = field.width;
  const L = field.length;
  ctx.setTransform(canvas.width / W, 0, 0, canvas.height / L, 0, 0);
  const random = createRandom(field.length * 7 + field.width);

  if (field.kind === 'paved') {
    ctx.fillStyle = '#45474a';
    ctx.fillRect(0, 0, W, L);
    for (let k = 0; k < 2600; k += 1) {
      ctx.fillStyle = random() < 0.5 ? 'rgba(20,20,22,0.22)' : 'rgba(120,120,118,0.16)';
      ctx.fillRect(random() * W, random() * L, 0.4 + random() * 1.2, 0.6 + random() * 3);
    }
    // Rubber on the touchdown zones.
    for (const end of [L - 380, 120]) {
      for (let k = 0; k < 90; k += 1) {
        ctx.fillStyle = 'rgba(15,15,16,0.18)';
        ctx.fillRect(W / 2 - 6 + random() * 12 - 3, end + random() * 260, 1.3 + random() * 2, 8 + random() * 30);
      }
    }
    ctx.fillStyle = '#f2f2ee';
    ctx.fillRect(1.0, 0, 0.9, L);
    ctx.fillRect(W - 1.9, 0, 0.9, L);
    const stripes = 8;
    for (let s = 0; s < stripes; s += 1) {
      const x = 2.6 + s * ((W - 5.2) / stripes) + (s >= stripes / 2 ? 1.6 : 0) - 0.4;
      ctx.fillRect(x, L - 36, 1.8, 30);
      ctx.fillRect(x, 6, 1.8, 30);
    }
    ctx.font = 'bold 20px "Trebuchet MS", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(field.idents[0], W / 2, L - 56);
    ctx.save();
    ctx.translate(W / 2, 56);
    ctx.rotate(Math.PI);
    ctx.fillText(field.idents[1], 0, 0);
    ctx.restore();
    for (let y = 80; y < L - 80; y += 50) ctx.fillRect(W / 2 - 0.45, y, 0.9, 30);
    for (const d of [300]) {
      ctx.fillRect(4.5, L - d - 45, 5, 45); ctx.fillRect(W - 9.5, L - d - 45, 5, 45);
      ctx.fillRect(4.5, d, 5, 45); ctx.fillRect(W - 9.5, d, 5, 45);
    }
    for (const d of [150, 450]) {
      for (let b = 0; b < 3; b += 1) {
        ctx.fillRect(5 + b * 1.6, L - d - 22, 0.9, 22); ctx.fillRect(W - 6 - b * 1.6, L - d - 22, 0.9, 22);
        ctx.fillRect(5 + b * 1.6, d, 0.9, 22); ctx.fillRect(W - 6 - b * 1.6, d, 0.9, 22);
      }
    }
  } else {
    for (let y = 0; y < L; y += 16) {
      ctx.fillStyle = (y / 16) % 2 ? '#7fb257' : '#73a64e';
      ctx.fillRect(0, y, W, 16);
    }
    ctx.fillStyle = 'rgba(132,112,70,0.55)';
    ctx.fillRect(W / 2 - 3.2, 10, 2.2, L - 20);
    ctx.fillRect(W / 2 + 1.0, 10, 2.2, L - 20);
    ctx.fillStyle = '#f4f2ea';
    for (let s = 0; s < 5; s += 1) {
      ctx.fillRect(4 + s * 4, L - 14, 2, 8);
      ctx.fillRect(4 + s * 4, 6, 2, 8);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function makeRunwayMesh(field) {
  const geometry = new THREE.PlaneGeometry(field.width, field.length);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshLambertMaterial({ map: paintRunway(field), polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(fieldPoint(field, 0, 0, 0.2));
  mesh.rotation.y = fieldYaw(field);
  mesh.receiveShadow = true;
  return mesh;
}

function slab(field, along, across, length, width, colour) {
  const geometry = new THREE.PlaneGeometry(width, length);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: colour, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
  mesh.position.copy(fieldPoint(field, along, across, 0.14));
  mesh.rotation.y = fieldYaw(field);
  mesh.receiveShadow = true;
  return mesh;
}

function hangar(colour) {
  const group = new THREE.Group();
  const wall = new THREE.MeshLambertMaterial({ color: colour, flatShading: true });
  const roof = new THREE.MeshLambertMaterial({ color: 0x9aa3a8, flatShading: true });
  const body = new THREE.Mesh(new THREE.BoxGeometry(34, 9, 28), wall);
  body.position.y = 4.5;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(17, 17, 28, 14, 1, false, -Math.PI / 2, Math.PI), roof);
  top.rotation.x = Math.PI / 2;
  top.scale.set(1, 1, 0.42);
  top.position.y = 9;
  const door = new THREE.Mesh(new THREE.BoxGeometry(26, 8, 0.4), new THREE.MeshLambertMaterial({ color: 0x2c3236 }));
  door.position.set(0, 4, -14.1);
  group.add(body, top, door);
  group.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
  return group;
}

function controlTower() {
  const group = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 17, 10), new THREE.MeshLambertMaterial({ color: 0xe9e2d0, flatShading: true }));
  shaft.position.y = 8.5;
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 3.6, 4, 8), new THREE.MeshPhongMaterial({ color: 0x23404f, emissive: 0x16323c, shininess: 90, flatShading: true }));
  cab.position.y = 19;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(4.9, 4.9, 0.8, 8), new THREE.MeshLambertMaterial({ color: 0xc4512e, flatShading: true }));
  cap.position.y = 21.4;
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3020 }));
  beacon.position.y = 22.6;
  group.add(shaft, cab, cap, beacon);
  group.traverse((o) => { o.castShadow = true; });
  return group;
}

function terminal() {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(46, 7, 14), new THREE.MeshLambertMaterial({ color: 0xf1e6cf, flatShading: true }));
  body.position.y = 3.5;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(48, 1, 16), new THREE.MeshLambertMaterial({ color: 0x3e7f86 }));
  roof.position.y = 7.4;
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#3e7f86'; ctx.fillRect(0, 0, 512, 64);
  ctx.fillStyle = '#fff6df'; ctx.font = 'bold 40px "Trebuchet MS", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('HALCYON FIELD', 256, 34);
  const signTexture = new THREE.CanvasTexture(canvas);
  signTexture.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(30, 3.75), new THREE.MeshBasicMaterial({ map: signTexture }));
  sign.position.set(0, 9.6, -7.1);
  sign.rotation.y = Math.PI;
  const glass = new THREE.Mesh(new THREE.BoxGeometry(40, 3, 0.3), new THREE.MeshPhongMaterial({ color: 0x29485a, emissive: 0x1d3442, shininess: 80 }));
  glass.position.set(0, 3.6, -7.05);
  group.add(body, roof, sign, glass);
  group.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
  return group;
}

function windsock() {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 7, 6), new THREE.MeshLambertMaterial({ color: 0xdddddd }));
  pole.position.y = 3.5;
  const canvas = document.createElement('canvas');
  canvas.width = 64; canvas.height = 8;
  const ctx = canvas.getContext('2d');
  for (let s = 0; s < 5; s += 1) { ctx.fillStyle = s % 2 ? '#ffffff' : '#ff6a1a'; ctx.fillRect(s * 12.8, 0, 12.8, 8); }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sockGeometry = new THREE.CylinderGeometry(0.28, 0.55, 3.6, 10, 1, true);
  sockGeometry.rotateZ(Math.PI / 2);
  sockGeometry.translate(-1.8, 0, 0);
  const uv = sockGeometry.attributes.uv;
  for (let k = 0; k < uv.count; k += 1) uv.setXY(k, uv.getY(k), uv.getX(k));
  const sock = new THREE.Mesh(sockGeometry, new THREE.MeshLambertMaterial({ map: texture, side: THREE.DoubleSide }));
  sock.position.y = 6.8;
  sock.name = 'sock';
  group.add(pole, sock);
  return group;
}

function fuelTank() {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 6, 14), new THREE.MeshLambertMaterial({ color: 0xf4f4ee, flatShading: true }));
  mesh.position.y = 3;
  mesh.castShadow = true;
  return mesh;
}

function hut() {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(8, 3.4, 6), new THREE.MeshLambertMaterial({ color: 0xc98f55, flatShading: true }));
  body.position.y = 1.7;
  const roofGeometry = new THREE.CylinderGeometry(0.01, 5.6, 2.6, 4, 1);
  roofGeometry.rotateY(Math.PI / 4);
  const roof = new THREE.Mesh(roofGeometry, new THREE.MeshLambertMaterial({ color: 0x9c3b2a, flatShading: true }));
  roof.scale.set(1.15, 1, 0.85);
  roof.position.y = 4.6;
  group.add(body, roof);
  group.traverse((o) => { o.castShadow = true; });
  return group;
}

/** Builds both airfields; `makeParkedPlane(livery)` supplies the aircraft models parked on the apron. */
export function createAirfields(makeParkedPlane) {
  const group = new THREE.Group();
  group.name = 'airfields';
  const lightSpots = [];   // [{position, colour}] steady lights
  const approach = [];      // sequenced flasher positions, far to near
  const windsocks = [];
  const papi = [];

  for (const field of AIRFIELDS) {
    group.add(makeRunwayMesh(field));
    const halfL = field.length / 2;
    const halfW = field.width / 2;
    const sock = windsock();
    sock.position.copy(fieldPoint(field, -halfL + 160, -halfW - 28));
    group.add(sock);
    windsocks.push(sock);

    if (field.kind === 'paved') {
      group.add(slab(field, -250, 40, 15, 52, 0x55585c));
      group.add(slab(field, 250, 40, 15, 52, 0x55585c));
      group.add(slab(field, 0, 63, 640, 14, 0x55585c));
      group.add(slab(field, 0, 125, 320, 110, 0x6c6e70));
      const place = (object, along, across, yaw = 0) => {
        object.position.copy(fieldPoint(field, along, across));
        object.rotation.y = fieldYaw(field) + yaw;
        group.add(object);
      };
      place(hangar(0xd9d2c0), -90, 205, Math.PI / 2);
      place(hangar(0xb9c4c9), -40, 205, Math.PI / 2);
      place(terminal(), 75, 192, Math.PI / 2);
      place(controlTower(), 140, 175);
      place(fuelTank(), -140, 190);
      place(fuelTank(), -140, 200);
      if (makeParkedPlane) {
        place(makeParkedPlane('teal'), -10, 140, -Math.PI / 2 - 0.2);
        place(makeParkedPlane('yellow'), 30, 145, -Math.PI / 2 + 0.15);
        place(makeParkedPlane('red'), -120, 120, -Math.PI / 2 + 0.4);
      }
      for (let a = -halfL; a <= halfL + 0.1; a += 60) {
        lightSpots.push({ position: fieldPoint(field, a, -halfW - 1.5, 0.35), colour: 0xfff2d6 });
        lightSpots.push({ position: fieldPoint(field, a, halfW + 1.5, 0.35), colour: 0xfff2d6 });
      }
      for (let c = -halfW; c <= halfW + 0.1; c += 3) {
        lightSpots.push({ position: fieldPoint(field, -halfL - 2, c, 0.35), colour: 0x37ff6a });
        lightSpots.push({ position: fieldPoint(field, halfL + 2, c, 0.35), colour: 0xff3b2f });
      }
      for (let k = 14; k >= 1; k -= 1) {
        const along = -halfL - k * 30;
        const ground = Math.max(0.6, 0);
        approach.push(fieldPoint(field, along, 0, ground + 0.8));
        for (const c of [-4, -2, 2, 4]) lightSpots.push({ position: fieldPoint(field, along, c, 0.8), colour: 0xfff4d8 });
        if (k === 10) for (let c = -15; c <= 15; c += 2.5) lightSpots.push({ position: fieldPoint(field, along, c, 0.8), colour: 0xfff4d8 });
      }
      const papiAlong = -halfL + 300;
      for (let u = 0; u < 4; u += 1) {
        const position = fieldPoint(field, papiAlong, -halfW - 15 - (3 - u) * 9, 0.9);
        const housing = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1, 1.2), new THREE.MeshLambertMaterial({ color: 0x3a3a3a }));
        housing.position.copy(position).y -= 0.4;
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2a20 }));
        lamp.position.copy(position);
        group.add(housing, lamp);
        papi.push({ lamp, angle: PAPI_ANGLES[u], field, base: fieldPoint(field, papiAlong, 0, 0) });
      }
    } else {
      const place = (object, along, across, yaw = 0) => {
        object.position.copy(fieldPoint(field, along, across));
        object.rotation.y = fieldYaw(field) + yaw;
        group.add(object);
      };
      place(hut(), 60, 48, 0.1);
      place(hut(), 85, 52, -0.2);
      place(fuelTank(), 40, 40);
      const cone = new THREE.ConeGeometry(0.45, 1.1, 6);
      const coneMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
      for (let a = -halfL; a <= halfL + 0.1; a += 40) {
        for (const c of [-halfW - 1, halfW + 1]) {
          const marker = new THREE.Mesh(cone, coneMaterial);
          marker.position.copy(fieldPoint(field, a, c, 0.55));
          group.add(marker);
        }
      }
    }
  }

  // Steady lights: unlit boxes plus a glow point each so they read from a distance.
  const lampGeometry = new THREE.BoxGeometry(0.5, 0.35, 0.5);
  const lamps = new THREE.InstancedMesh(lampGeometry, new THREE.MeshBasicMaterial({ color: 0xffffff }), lightSpots.length);
  const glowPositions = new Float32Array(lightSpots.length * 3);
  const glowColours = new Float32Array(lightSpots.length * 3);
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  lightSpots.forEach((spot, i) => {
    m.makeTranslation(spot.position.x, spot.position.y, spot.position.z);
    lamps.setMatrixAt(i, m);
    lamps.setColorAt(i, c.set(spot.colour));
    glowPositions.set([spot.position.x, spot.position.y, spot.position.z], i * 3);
    glowColours.set([c.r, c.g, c.b], i * 3);
  });
  group.add(lamps);
  const glowGeometry = new THREE.BufferGeometry();
  glowGeometry.setAttribute('position', new THREE.BufferAttribute(glowPositions, 3));
  glowGeometry.setAttribute('color', new THREE.BufferAttribute(glowColours, 3));
  const glowMaterial = new THREE.PointsMaterial({ size: 3.2, map: glowSprite(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 });
  group.add(new THREE.Points(glowGeometry, glowMaterial));

  // The approach "rabbit": a strobe running toward the threshold twice a second.
  const strobe = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  group.add(strobe);

  const toAircraft = new THREE.Vector3();
  function update(time, aircraftPosition, lightsOn) {
    for (const unit of papi) {
      toAircraft.subVectors(aircraftPosition, unit.base);
      const frame = runwayFrame(unit.field, aircraftPosition.x, aircraftPosition.z);
      const distance = Math.max(1, -(frame.along - (-unit.field.length / 2 + 300)));
      const angle = THREE.MathUtils.radToDeg(Math.atan2(aircraftPosition.y - unit.base.y, distance));
      unit.lamp.material.color.set(angle > unit.angle ? 0xffffff : 0xff2a20);
    }
    const phase = (time * 2) % 1;
    const index = Math.floor(phase * approach.length);
    strobe.visible = lightsOn && index < approach.length;
    if (strobe.visible) strobe.position.copy(approach[index]);
    glowMaterial.opacity = lightsOn ? 0.85 : 0.35;
  }

  function setWind(fromDegrees) {
    // A windsock streams downwind: it points the way the wind blows to.
    const to = THREE.MathUtils.degToRad(fromDegrees + 180);
    for (const sock of windsocks) {
      // The sock's cloth runs along its local -x; turn -x onto the compass bearing `to`.
      sock.getObjectByName('sock').rotation.y = Math.atan2(-Math.cos(to), -Math.sin(to));
    }
  }

  return { group, update, setWind, papi };
}

let sprite = null;
/** A soft round glow drawn once and shared by every light and particle. */
export function glowSprite() {
  if (sprite) return sprite;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.75)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  sprite = new THREE.CanvasTexture(canvas);
  return sprite;
}
