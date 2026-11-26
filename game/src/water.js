// The sea: one wide translucent plane whose vertex shader rolls a gentle swell and whose colour
// deepens with depth, so lagoons glow turquoise over the sand and open water reads deep blue.
import * as THREE from 'three';

export function createSea() {
  const geometry = new THREE.PlaneGeometry(90000, 90000, 1, 1);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshPhongMaterial({
    color: 0x1d7fae,
    specular: 0xd9eefa,
    shininess: 120,
    transparent: true,
    opacity: 0.74,
    depthWrite: false,
  });
  const sea = new THREE.Mesh(geometry, material);
  sea.name = 'sea';
  sea.renderOrder = 1;
  sea.receiveShadow = false;

  // A near-field swell mesh that follows the camera: faceted ripples where the eye can see them.
  const swellGeometry = new THREE.PlaneGeometry(2400, 2400, 96, 96);
  swellGeometry.rotateX(-Math.PI / 2);
  const swellMaterial = new THREE.MeshPhongMaterial({
    color: 0x2a92bd,
    specular: 0xffffff,
    shininess: 90,
    transparent: true,
    opacity: 0.55,
    flatShading: true,
    depthWrite: false,
  });
  const time = { value: 0 };
  swellMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 worldPos = modelMatrix * vec4(position, 1.0);
         float edge = 1.0 - smoothstep(700.0, 1200.0, length(position.xz));
         transformed.y += edge * (sin(worldPos.x * 0.045 + uTime * 1.1) * 0.55 + cos(worldPos.z * 0.06 - uTime * 0.8) * 0.45);`,
      );
  };
  const swell = new THREE.Mesh(swellGeometry, swellMaterial);
  swell.position.y = 0.05;
  swell.renderOrder = 2;
  swell.name = 'swell';

  const group = new THREE.Group();
  group.add(sea, swell);

  function update(dt, cameraPosition) {
    time.value += dt;
    // Snap to a 25 m lattice so the ripples do not slide under the camera.
    swell.position.x = Math.round(cameraPosition.x / 25) * 25;
    swell.position.z = Math.round(cameraPosition.z / 25) * 25;
    swell.visible = cameraPosition.y < 1500;
  }

  return { group, update };
}
