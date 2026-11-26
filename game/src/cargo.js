// Supply crates: released from the belly with the aircraft's own velocity, they fall free for a
// moment, then a striped parachute blooms and they drift down with the wind to the ground, where
// the miss distance from the nearest drop-zone cross is measured.
import * as THREE from 'three';

function parachuteTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 16;
  const ctx = canvas.getContext('2d');
  for (let s = 0; s < 8; s += 1) { ctx.fillStyle = s % 2 ? '#fbf6ea' : '#e8532a'; ctx.fillRect(s * 16, 0, 16, 16); }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * One step of a crate's fall: free fall for a second, then the canopy opens over 0.8 s and drag
 * pulls it toward the wind's velocity and a gentle sink. Shared by the real crates and the
 * impact predictor so the HUD's marker is exactly where a crate released now would land.
 */
export function advanceCrate(body, dt, wind) {
  body.age += dt;
  const open = Math.min(1, Math.max(0, (body.age - 1.0) / 0.8));
  const drag = 0.08 + open * 1.6;
  body.velocity.x += (wind.x - body.velocity.x) * drag * dt;
  body.velocity.z += (wind.z - body.velocity.z) * drag * dt;
  body.velocity.y += (-9.81 - body.velocity.y * drag * 1.3) * dt;
  body.position.addScaledVector(body.velocity, dt);
  return open;
}

/** Where a crate released at `position` with `velocity` would touch down, or null if beyond a minute. */
export function predictLanding(terrain, position, velocity, wind) {
  const body = { position: position.clone(), velocity: velocity.clone(), age: 0 };
  for (let i = 0; i < 1200; i += 1) {
    advanceCrate(body, 0.05, wind);
    const ground = Math.max(terrain.heightAt(body.position.x, body.position.z), 0);
    if (body.position.y <= ground + 0.55) {
      body.position.y = ground;
      return { point: body.position, seconds: body.age };
    }
  }
  return null;
}

export function createCargo(scene, terrain) {
  const group = new THREE.Group();
  group.name = 'cargo';
  scene.add(group);
  const crateGeometry = new THREE.BoxGeometry(1.4, 1.1, 1.4);
  const crateMaterial = new THREE.MeshLambertMaterial({ color: 0xb07a3e, flatShading: true });
  const canopyGeometry = new THREE.SphereGeometry(4.2, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2.2);
  const canopyMaterial = new THREE.MeshLambertMaterial({ map: parachuteTexture(), side: THREE.DoubleSide, flatShading: true });
  const lineMaterial = new THREE.LineBasicMaterial({ color: 0x333333 });
  const crates = [];

  function drop(position, velocity) {
    const root = new THREE.Group();
    const box = new THREE.Mesh(crateGeometry, crateMaterial);
    box.castShadow = true;
    const chute = new THREE.Group();
    const canopy = new THREE.Mesh(canopyGeometry, canopyMaterial);
    canopy.scale.set(1, 0.7, 1);
    canopy.position.y = 7;
    canopy.castShadow = true;
    const points = [];
    for (let k = 0; k < 6; k += 1) {
      const a = (k / 6) * Math.PI * 2;
      points.push(new THREE.Vector3(0, 0.5, 0), new THREE.Vector3(Math.cos(a) * 3.9, 7.4, Math.sin(a) * 3.9));
    }
    const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), lineMaterial);
    chute.add(canopy, lines);
    chute.scale.setScalar(0.01);
    root.add(box, chute);
    root.position.copy(position);
    group.add(root);
    const crate = { root, chute, velocity: velocity.clone(), position: root.position, age: 0, landed: false, landing: null };
    crates.push(crate);
    return crate;
  }

  /** Advance every crate; returns the crates that touched down this step. */
  function update(dt, wind) {
    const landed = [];
    for (const crate of crates) {
      if (crate.landed) continue;
      const open = advanceCrate(crate, dt, wind);
      crate.chute.scale.setScalar(0.01 + open * 0.99);
      crate.root.rotation.y += dt * 0.4 * open;
      const ground = Math.max(terrain.heightAt(crate.root.position.x, crate.root.position.z), 0);
      if (crate.root.position.y <= ground + 0.55) {
        crate.root.position.y = ground + 0.55;
        crate.landed = true;
        crate.landing = crate.root.position.clone();
        crate.chute.rotation.z = 1.3;
        crate.chute.position.set(2.5, -0.6, 0);
        landed.push(crate);
      }
    }
    return landed;
  }

  function clear() {
    for (const crate of crates) group.remove(crate.root);
    crates.length = 0;
  }

  return { drop, update, clear, crates };
}
