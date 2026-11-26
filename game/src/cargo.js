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
    const crate = { root, chute, velocity: velocity.clone(), age: 0, landed: false, landing: null };
    crates.push(crate);
    return crate;
  }

  /** Advance every crate; returns the crates that touched down this step. */
  function update(dt, wind) {
    const landed = [];
    for (const crate of crates) {
      if (crate.landed) continue;
      crate.age += dt;
      const open = Math.min(1, Math.max(0, (crate.age - 1.0) / 0.8));
      crate.chute.scale.setScalar(0.01 + open * 0.99);
      const drag = 0.08 + open * 1.6;
      crate.velocity.x += ((wind.x - crate.velocity.x) * drag) * dt;
      crate.velocity.z += ((wind.z - crate.velocity.z) * drag) * dt;
      crate.velocity.y += (-9.81 - crate.velocity.y * drag * 1.3) * dt;
      crate.root.position.addScaledVector(crate.velocity, dt);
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
