// Gates in the sky: gold rings (or teal survey hoops) set across the flight path, the next one
// pulsing and unfogged, the threaded ones fading green. A pass is a crossing of the ring's plane
// inside its radius, measured on the segment the aircraft flew this step.
import * as THREE from 'three';

const RADIUS = 19;

export function createRingCourse(scene) {
  const group = new THREE.Group();
  group.name = 'rings';
  scene.add(group);
  const geometry = new THREE.TorusGeometry(RADIUS, 1.35, 10, 40);
  const haloGeometry = new THREE.TorusGeometry(RADIUS, 3.2, 6, 40);
  let rings = [];
  let nextIndex = 0;
  let palette = { live: 0xffc23a, glow: 0xffe08a };

  function clear() {
    for (const ring of rings) group.remove(ring.mesh);
    rings = [];
    nextIndex = 0;
  }

  /** Lay a course of {x, y, z, heading} gates; `style` 'gold' or 'survey'. */
  function setCourse(points, style = 'gold') {
    clear();
    palette = style === 'survey' ? { live: 0x3fe0c8, glow: 0x9ffff0 } : { live: 0xffc23a, glow: 0xffe08a };
    for (const p of points) {
      const mesh = new THREE.Group();
      const ring = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: palette.live, emissive: palette.live, emissiveIntensity: 0.45, roughness: 0.35, metalness: 0.5, flatShading: true }));
      const halo = new THREE.Mesh(haloGeometry, new THREE.MeshBasicMaterial({ color: palette.glow, transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending }));
      mesh.add(ring, halo);
      mesh.position.set(p.x, p.y, p.z);
      mesh.rotation.y = -THREE.MathUtils.degToRad(p.heading);
      ring.castShadow = true;
      group.add(mesh);
      const normal = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), mesh.rotation.y);
      rings.push({ mesh, ring, halo, centre: mesh.position.clone(), normal, passed: false, accuracy: 0 });
    }
  }

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const hit = new THREE.Vector3();

  /** Did the step from `from` to `to` thread the next ring? Returns {index, accuracy} or null. */
  function check(from, to) {
    const ring = rings[nextIndex];
    if (!ring) return null;
    a.subVectors(from, ring.centre);
    b.subVectors(to, ring.centre);
    const da = a.dot(ring.normal);
    const db = b.dot(ring.normal);
    if (da > 0 || db < 0 || da === db) return null;
    hit.copy(from).lerp(to, da / (da - db));
    const miss = hit.distanceTo(ring.centre);
    if (miss > RADIUS) return null;
    ring.passed = true;
    ring.accuracy = 1 - miss / RADIUS;
    const index = nextIndex;
    nextIndex += 1;
    return { index, accuracy: ring.accuracy, position: ring.centre.clone() };
  }

  function update(time) {
    rings.forEach((ring, i) => {
      const material = ring.ring.material;
      if (ring.passed) {
        material.color.set(0x5be38a);
        material.emissive.set(0x2a9a55);
        material.transparent = true;
        material.opacity = Math.max(0.15, material.opacity - 0.01);
        ring.halo.material.opacity = 0;
      } else if (i === nextIndex) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 4);
        material.emissiveIntensity = 0.7 + pulse * 0.6;
        material.fog = false;
        ring.halo.material.opacity = 0.18 + pulse * 0.22;
        ring.mesh.scale.setScalar(1 + pulse * 0.04);
      } else {
        material.emissiveIntensity = 0.35;
        ring.halo.material.opacity = 0;
        ring.mesh.scale.setScalar(1);
      }
    });
  }

  /** Put the course into the state it would have with `count` rings already threaded. */
  function markPassed(count) {
    for (let i = 0; i < count && i < rings.length; i += 1) {
      rings[i].passed = true;
      rings[i].accuracy = 0.8;
      rings[i].ring.material.opacity = 0.15;
    }
    nextIndex = Math.min(count, rings.length);
  }

  return {
    setCourse, clear, check, update, markPassed,
    get next() { return rings[nextIndex] ?? null; },
    get nextIndex() { return nextIndex; },
    get count() { return rings.length; },
    get rings() { return rings; },
    radius: RADIUS,
  };
}
