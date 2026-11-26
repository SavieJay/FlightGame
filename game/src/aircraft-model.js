// The HX-2 Tern, modelled from primitives: a lathed fuselage, a strut-braced high wing, a
// T-less tail, spinning propeller, fixed tricycle gear, navigation lights and a painted
// registration. Its ailerons, elevator and rudder are separate pivots that move with the stick,
// and the nose points down -z like every other object in the world.
import * as THREE from 'three';
import { AIRCRAFT } from './config.js';

export const LIVERIES = {
  halcyon: { body: 0xf4eee0, stripe: 0xd9532b, trim: 0x1f6f7a, wing: 0xf4eee0, tip: 0xd9532b },
  teal: { body: 0xe8f0ee, stripe: 0x1f8a8a, trim: 0x173b4a, wing: 0xe8f0ee, tip: 0x1f8a8a },
  yellow: { body: 0xf5c542, stripe: 0x2b2b2b, trim: 0x2b2b2b, wing: 0xf5c542, tip: 0x2b2b2b },
  red: { body: 0xb8322b, stripe: 0xf2efe6, trim: 0x2e2e33, wing: 0xb8322b, tip: 0xf2efe6 },
};

function lathedFuselage() {
  // Profile from the spinner (z = -4.1) to the tail cone (z = 4.6): [radius, z].
  const profile = [
    [0.02, -4.15], [0.42, -4.0], [0.62, -3.6], [0.74, -2.9], [0.8, -1.8], [0.82, -0.6],
    [0.78, 0.4], [0.64, 1.6], [0.46, 2.8], [0.3, 3.9], [0.18, 4.6], [0.02, 4.7],
  ];
  const points = profile.map(([r, z]) => new THREE.Vector2(r, z));
  const geometry = new THREE.LatheGeometry(points, 12);
  geometry.rotateX(Math.PI / 2); // lathe axis y -> z
  geometry.rotateX(Math.PI);     // spinner end toward -z
  geometry.scale(1, 1.1, 1);
  return geometry;
}

/**
 * A straight wing panel with a faceted 12% airfoil section: rounded leading edge toward -z, thin
 * trailing edge, slight camber, spanning x from -span/2 to span/2.
 */
function airfoilPanel(span, chord, thickness = 0.12) {
  const shape = new THREE.Shape();
  const steps = 9;
  const point = (u, upper) => {
    const yt = 5 * thickness * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4) * chord;
    const yc = 0.025 * chord * 4 * u * (1 - u);
    return [chord / 2 - u * chord, yc + (upper ? yt : -yt)];
  };
  const spacing = (k) => (1 - Math.cos((k / steps) * Math.PI)) / 2; // denser at the nose and tail
  shape.moveTo(...point(1, true));
  for (let k = steps - 1; k >= 0; k -= 1) shape.lineTo(...point(spacing(k), true));
  for (let k = 1; k <= steps; k += 1) shape.lineTo(...point(spacing(k), false));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: span, bevelEnabled: false });
  geometry.rotateY(Math.PI / 2);   // extrusion along +x, leading edge toward -z
  geometry.translate(-span / 2, 0, 0);
  return geometry;
}

function registrationTexture(text, colour) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.font = 'bold 46px "Trebuchet MS", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(text, 128, 34);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Builds the aircraft. Returns the root group plus the parts the animation moves. */
export function createAircraftModel(liveryName = 'halcyon', options = {}) {
  const livery = LIVERIES[liveryName] ?? LIVERIES.halcyon;
  const root = new THREE.Group();
  root.name = `aircraft-${liveryName}`;
  const mat = (colour, extra = {}) => new THREE.MeshStandardMaterial({ color: colour, roughness: 0.42, metalness: 0.12, flatShading: true, ...extra });
  const bodyMat = mat(livery.body);
  const stripeMat = mat(livery.stripe);
  const trimMat = mat(livery.trim);
  const darkMat = mat(0x2a2d31, { roughness: 0.8 });
  const metalMat = mat(0xb7bec4, { metalness: 0.6, roughness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1b3a4f, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.82, flatShading: true });

  const exterior = [];   // parts hidden from the pilot's seat, which would otherwise fill the view
  let interior = false;
  const fuselage = new THREE.Mesh(lathedFuselage(), bodyMat);
  root.add(fuselage);
  exterior.push(fuselage);
  // A cheat-line stripe: a slightly larger sliver of the same lathe, clipped to the flanks.
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.83, 0.62, 6.0, 12, 1, true, 0, Math.PI * 2), stripeMat);
  stripe.rotation.x = Math.PI / 2;
  stripe.scale.set(1, 1, 0.16);
  stripe.position.set(0, -0.05, 0.4);
  root.add(stripe);
  exterior.push(stripe);
  const cowling = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.66, 1.3, 12), trimMat);
  cowling.rotation.x = Math.PI / 2;
  cowling.position.z = -3.45;
  root.add(cowling);
  exterior.push(cowling);

  // Cabin glazing: windscreen and side windows.
  const windscreen = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.62, 1.3), glassMat);
  windscreen.position.set(0, 0.62, -1.75);
  windscreen.rotation.x = -0.55;
  root.add(windscreen);
  exterior.push(windscreen);
  for (const side of [-1, 1]) {
    const window = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 1.9), glassMat);
    window.position.set(side * 0.79, 0.35, -0.7);
    root.add(window);
    exterior.push(window);
  }

  // The high wing, its tips and the struts.
  const wingSpan = 11.2;
  const wing = new THREE.Mesh(airfoilPanel(wingSpan, 1.65), mat(livery.wing));
  wing.position.set(0, 0.98, -1.0);
  wing.castShadow = true;
  root.add(wing);
  for (const side of [-1, 1]) {
    const tip = new THREE.Mesh(airfoilPanel(0.9, 1.65), mat(livery.tip));
    tip.position.set(side * (wingSpan / 2 + 0.45), 0.98, -1.0);
    root.add(tip);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.2, 5), metalMat);
    strut.position.set(side * 1.9, 0.05, -0.95);
    strut.rotation.z = side * 1.05;
    root.add(strut);
    const navLight = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff2020 : 0x20ff60 }));
    navLight.position.set(side * (wingSpan / 2 + 0.92), 0.98, -1.3);
    navLight.name = side < 0 ? 'nav-left' : 'nav-right';
    root.add(navLight);
  }
  // Ailerons on hinges at the trailing edge of each outer wing.
  const ailerons = [];
  for (const side of [-1, 1]) {
    const hinge = new THREE.Group();
    hinge.position.set(side * 3.7, 0.98, -0.18);
    const surface = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.05, 0.42), mat(livery.wing));
    surface.position.z = 0.21;
    hinge.add(surface);
    root.add(hinge);
    ailerons.push({ hinge, side });
  }
  const flaps = [];
  for (const side of [-1, 1]) {
    const hinge = new THREE.Group();
    hinge.position.set(side * 1.45, 0.92, -0.18);
    const surface = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.05, 0.4), mat(livery.wing));
    surface.position.z = 0.2;
    hinge.add(surface);
    root.add(hinge);
    flaps.push(hinge);
  }

  // Tail: stabiliser with elevator, fin with rudder.
  const stabiliser = new THREE.Mesh(airfoilPanel(4.0, 0.9, 0.1), bodyMat);
  stabiliser.position.set(0, 0.15, 3.85);
  root.add(stabiliser);
  const elevator = new THREE.Group();
  elevator.position.set(0, 0.15, 4.3);
  const elevatorSurface = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.1, 0.5), stripeMat);
  elevatorSurface.position.z = 0.25;
  elevator.add(elevatorSurface);
  root.add(elevator);
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(1.5, 0);
  finShape.lineTo(1.05, 1.75);
  finShape.lineTo(0.35, 1.75);
  finShape.lineTo(-0.2, 0.1);
  const finGeometry = new THREE.ExtrudeGeometry(finShape, { depth: 0.12, bevelEnabled: false });
  finGeometry.rotateY(-Math.PI / 2);
  finGeometry.translate(0.06, 0, 0);
  const fin = new THREE.Mesh(finGeometry, trimMat);
  fin.position.set(0, 0.35, 3.1);
  root.add(fin);
  const rudder = new THREE.Group();
  rudder.position.set(0, 0.35, 4.6);
  const rudderSurface = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.7, 0.5), stripeMat);
  rudderSurface.position.set(0, 0.88, 0.22);
  rudder.add(rudderSurface);
  root.add(rudder);

  // Registration on both flanks.
  const regTexture = registrationTexture(options.registration ?? AIRCRAFT.registration, '#1d2a33');
  for (const side of [-1, 1]) {
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.42), new THREE.MeshBasicMaterial({ map: regTexture, transparent: true }));
    decal.position.set(side * 0.62, 0.22, 2.3);
    decal.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    root.add(decal);
    exterior.push(decal);
  }

  // Propeller: spinner, two blades and a blur disc that fades in with rpm.
  const propeller = new THREE.Group();
  propeller.position.z = -4.2;
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.6, 10), stripeMat);
  spinner.rotation.x = -Math.PI / 2;
  propeller.add(spinner);
  exterior.push(spinner);
  const blades = new THREE.Group();
  for (const side of [-1, 1]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.0, 0.05), darkMat);
    blade.position.y = side * 0.55;
    blade.rotation.y = side * 0.35;
    blades.add(blade);
  }
  propeller.add(blades);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.08, 28), new THREE.MeshBasicMaterial({ color: 0x9aa3aa, transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide }));
  disc.position.z = 0.02;
  propeller.add(disc);
  root.add(propeller);

  // Fixed tricycle gear with spats.
  const wheelGeometry = new THREE.CylinderGeometry(0.3, 0.3, 0.18, 12);
  wheelGeometry.rotateZ(Math.PI / 2);
  const spatGeometry = new THREE.SphereGeometry(0.36, 10, 6);
  spatGeometry.scale(0.6, 0.75, 1.5);
  for (const [x, z, legLength] of [[-1.25, -0.2, 1.1], [1.25, -0.2, 1.1], [0, -3.1, 0.75]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, legLength, 5), metalMat);
    leg.position.set(x * 0.75, -0.55 - legLength / 2 + 0.2, z);
    leg.rotation.z = x === 0 ? 0 : (x < 0 ? -0.45 : 0.45);
    root.add(leg);
    const wheel = new THREE.Mesh(wheelGeometry, darkMat);
    wheel.position.set(x, -AIRCRAFT.gearHeight + 0.3, z);
    root.add(wheel);
    const spat = new THREE.Mesh(spatGeometry, x === 0 ? trimMat : stripeMat);
    spat.position.set(x, -AIRCRAFT.gearHeight + 0.38, z);
    root.add(spat);
  }

  // A landing light in the left wing root: a spot that washes the runway ahead at dusk.
  const landingLight = new THREE.SpotLight(0xfff1d6, 0, 0, 0.32, 0.55, 1.6);
  landingLight.position.set(-0.9, 0.9, -1.8);
  landingLight.target.position.set(-0.9, -6, -60);
  landingLight.visible = false;
  root.add(landingLight, landingLight.target);

  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.5, 6), metalMat);
  exhaust.rotation.x = Math.PI / 2 - 0.4;
  exhaust.position.set(0.35, -0.62, -2.9);
  root.add(exhaust);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.025, 0.7, 4), darkMat);
  antenna.position.set(0, 1.35, 0.6);
  antenna.rotation.x = -0.35;
  root.add(antenna);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff3020 }));
  beacon.position.set(0, -0.86, 0.2);
  root.add(beacon);
  for (const side of [-1, 1]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.85, 0.04), darkMat);
    door.position.set(side * 0.81, 0.05, 0.05);
    root.add(door);
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.03, 0.18), metalMat);
    step.position.set(side * 0.95, -0.75, -0.4);
    root.add(step);
    exterior.push(door);
  }

  const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  strobe.position.set(0, 2.15, 4.4);
  root.add(strobe);

  root.traverse((o) => { if (o.isMesh && o !== disc) { o.castShadow = true; o.receiveShadow = true; } });

  /** Deflect the surfaces and spin the propeller: controls in -1..1, rpm 0..2700. */
  function animate(dt, controls, rpm, flapStage, time) {
    const elevatorAngle = -controls.pitch * 0.42;
    elevator.rotation.x = elevatorAngle;
    rudder.rotation.y = -controls.yaw * 0.45;
    for (const a of ailerons) a.hinge.rotation.x = a.side * controls.roll * 0.38;
    const flapAngle = [0, 0.3, 0.6][flapStage] ?? 0;
    for (const f of flaps) f.rotation.x += (flapAngle - f.rotation.x) * Math.min(1, dt * 2.5);
    propeller.rotation.z -= (rpm / 60) * Math.PI * 2 * dt * 0.08 + rpm * 0.0004;
    // A turning propeller reads as a faint disc; the blades show only when it is nearly still.
    const blur = THREE.MathUtils.clamp((rpm - 250) / 1200, 0, 1);
    disc.material.opacity = blur * (interior ? 0.05 : 0.26);
    blades.visible = rpm < 320;
    strobe.visible = Math.floor(time * 1.3) % 2 === 0 && (time * 1.3) % 1 < 0.12;
  }

  /** From the pilot's seat the cabin shell is hidden so the panel and the view ahead show. */
  /** Switch the landing light on for dusk and night flying. */
  function setLights(on) {
    landingLight.visible = on;
    landingLight.intensity = on ? 2600 : 0;
  }

  function setInteriorView(inside) {
    interior = inside;
    for (const part of exterior) part.visible = !inside;
  }

  return { root, animate, propeller, setInteriorView, setLights };
}

/** A static copy for the apron: same airframe, another livery, propeller still. */
export function createParkedAircraft(livery) {
  const model = createAircraftModel(livery, { registration: livery === 'teal' ? 'HX-14' : livery === 'yellow' ? 'HX-09' : 'HX-31' });
  model.root.position.y = AIRCRAFT.gearHeight;
  const holder = new THREE.Group();
  holder.add(model.root);
  return holder;
}
