// The cameras: a chase view on a soft spring behind the Tern, the pilot's seat with mouse look,
// a flyby from a point beside the flight path, and a slow orbit for menus, crashes and the
// screenshot scenes. Every view stays above the ground.
import * as THREE from 'three';
import { CAMERA } from './config.js';

export const VIEWS = ['chase', 'cockpit', 'flyby'];
const EYE = new THREE.Vector3(0, 0.6, -0.85);

export function createCameraRig(camera, terrain) {
  let mode = 'chase';
  let ready = false;
  let orbitAngle = 0;
  const smoothQ = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const target = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const lookQ = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const worldUp = new THREE.Vector3(0, 1, 0);
  const tmpUp = new THREE.Vector3();
  const flybyPoint = new THREE.Vector3();
  let flybyAge = Infinity;
  const orbit = { radius: 24, height: 6, speed: 0.12, angle: null };
  const fixed = { position: new THREE.Vector3(), target: null };
  /** A standing offset of the chase camera: swing (radians) round the aircraft, tilt, and distance scale. */
  const bias = { yaw: 0, pitch: 0, distance: 1, lookDown: 0 };

  function setMode(next) {
    mode = next;
    ready = false;
    flybyAge = Infinity;
  }

  function keepAboveGround(p, clearance) {
    const ground = Math.max(terrain.heightAt(p.x, p.z), 0);
    if (p.y < ground + clearance) p.y = ground + clearance;
  }

  /** `craft` is {position, quaternion, velocity}; `look` the mouse-look offsets. */
  function update(dt, craft, look) {
    camera.fov = mode === 'cockpit' ? 68 : CAMERA.fov;
    camera.near = mode === 'cockpit' ? 0.2 : CAMERA.near;
    camera.updateProjectionMatrix();

    if (mode === 'cockpit') {
      camera.position.copy(EYE).applyQuaternion(craft.quaternion).add(craft.position);
      euler.set(look.pitch - 0.11, look.yaw, 0, 'YXZ');
      lookQ.setFromEuler(euler);
      camera.quaternion.copy(craft.quaternion).multiply(lookQ);
      camera.up.copy(worldUp);
      return;
    }

    if (mode === 'fixed') {
      camera.position.copy(fixed.position);
      camera.up.copy(worldUp);
      camera.lookAt(fixed.target ?? craft.position);
      return;
    }

    if (mode === 'orbit') {
      if (orbit.angle !== null) { orbitAngle = orbit.angle; orbit.angle = null; }
      orbitAngle += dt * orbit.speed;
      position.set(Math.sin(orbitAngle) * orbit.radius, orbit.height, Math.cos(orbitAngle) * orbit.radius).add(craft.position);
      keepAboveGround(position, 1.5);
      camera.position.copy(position);
      camera.up.copy(worldUp);
      target.copy(craft.position);
      target.y += 0.5;
      camera.lookAt(target);
      return;
    }

    if (mode === 'flyby') {
      flybyAge += dt;
      const distance = camera.position.distanceTo(craft.position);
      if (!ready || flybyAge > 9 || distance > 420) {
        const ahead = craft.velocity.lengthSq() > 4 ? craft.velocity.clone().normalize() : new THREE.Vector3(0, 0, -1).applyQuaternion(craft.quaternion);
        const side = new THREE.Vector3(-ahead.z, 0, ahead.x).normalize();
        flybyPoint.copy(craft.position).addScaledVector(ahead, 160 + craft.velocity.length() * 2).addScaledVector(side, 28).add(new THREE.Vector3(0, 6, 0));
        keepAboveGround(flybyPoint, 3);
        flybyAge = 0;
        ready = true;
      }
      camera.position.copy(flybyPoint);
      camera.up.copy(worldUp);
      camera.lookAt(craft.position);
      return;
    }

    // Chase: trail a spring-smoothed copy of the aircraft's attitude.
    if (!ready) { smoothQ.copy(craft.quaternion); ready = true; }
    smoothQ.slerp(craft.quaternion, 1 - Math.exp(-dt * 3.2));
    euler.set(look.pitch * 0.8 + bias.pitch, look.yaw + bias.yaw, 0, 'YXZ');
    lookQ.setFromEuler(euler);
    offset.set(0, CAMERA.chaseHeight, CAMERA.chaseDistance * bias.distance).applyQuaternion(lookQ).applyQuaternion(smoothQ);
    position.copy(craft.position).add(offset);
    keepAboveGround(position, 1.6);
    camera.position.copy(position);
    tmpUp.set(0, 1, 0).applyQuaternion(smoothQ).lerp(worldUp, 0.55).normalize();
    camera.up.copy(tmpUp);
    target.set(0, 1.4, -9).applyQuaternion(craft.quaternion).add(craft.position);
    target.y -= bias.lookDown;
    camera.lookAt(target);
  }

  return {
    update,
    setMode,
    get mode() { return mode; },
    orbit,
    bias,
    /** Hold the camera at a point, watching `target` (or the aircraft when none). */
    setFixed(position, target = null) {
      fixed.position.copy(position);
      fixed.target = target;
      setMode('fixed');
    },
    cycle() {
      const next = VIEWS[(VIEWS.indexOf(mode) + 1) % VIEWS.length];
      setMode(next);
      return next;
    },
  };
}
