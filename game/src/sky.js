// Sky, sun and weather: a gradient dome with a sun disc and glow, the sun light that casts the
// aircraft's shadow, a hemisphere fill, distance haze, and fields of low-poly cumulus. Each mission
// picks a time of day; the palette, the sun's path and the haze follow from it.
import * as THREE from 'three';
import { createRandom } from './noise.js';

export const TIMES = {
  morning: { label: 'Morning', elevation: 17, azimuth: 100, zenith: 0x3d78c4, horizon: 0xf0d6b8, sun: 0xffe0b0, sunPower: 2.7, sky: 0xc3d9ee, ground: 0x5f5a42, fill: 1.15, haze: [1800, 15500] },
  noon: { label: 'Midday', elevation: 58, azimuth: 160, zenith: 0x2f6fc6, horizon: 0xcfe3f2, sun: 0xfff6e4, sunPower: 3.1, sky: 0xcfe2f4, ground: 0x5c6a44, fill: 1.25, haze: [2500, 19000] },
  golden: { label: 'Golden hour', elevation: 13, azimuth: 250, zenith: 0x2a63b5, horizon: 0xf7cf9c, sun: 0xffcf8f, sunPower: 3.2, sky: 0xb4cbe8, ground: 0x6b5638, fill: 0.95, haze: [1900, 16000] },
  dusk: { label: 'Dusk', elevation: 3.5, azimuth: 262, zenith: 0x24365f, horizon: 0xf09a6a, sun: 0xff9a5c, sunPower: 2.0, sky: 0x8c94b8, ground: 0x3f3440, fill: 0.85, haze: [1300, 12500] },
};

const SKY_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = clip.xyww;
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 zenith;
  uniform vec3 horizon;
  uniform vec3 sunColor;
  uniform vec3 sunDir;
  varying vec3 vDir;
  void main() {
    vec3 dir = normalize(vDir);
    float up = max(dir.y, 0.0);
    vec3 colour = mix(horizon, zenith, pow(up, 0.5));
    colour = mix(colour, horizon * 0.82, smoothstep(0.0, -0.25, dir.y));
    float facing = max(dot(dir, normalize(sunDir)), 0.0);
    colour += sunColor * (pow(facing, 1400.0) * 9.0 + pow(facing, 220.0) * 0.9 + pow(facing, 10.0) * 0.28 + pow(facing, 2.5) * 0.07);
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSky(scene) {
  const uniforms = {
    zenith: { value: new THREE.Color() },
    horizon: { value: new THREE.Color() },
    sunColor: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3(0, 1, 0) },
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(30000, 48, 24),
    new THREE.ShaderMaterial({ uniforms, vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT, side: THREE.BackSide, depthWrite: false, fog: false }),
  );
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  scene.add(dome);

  const sunLight = new THREE.DirectionalLight(0xffffff, 3);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  const shadowCam = sunLight.shadow.camera;
  shadowCam.left = -60; shadowCam.right = 60; shadowCam.top = 60; shadowCam.bottom = -60;
  shadowCam.near = 10; shadowCam.far = 900;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.4;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const fill = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  scene.add(fill);
  scene.fog = new THREE.Fog(0xffffff, 2000, 16000);

  const clouds = createCloudField();
  scene.add(clouds);

  const sunDirection = new THREE.Vector3();
  let preset = TIMES.noon;

  function setTime(name, cloudBase = 900) {
    preset = TIMES[name] ?? TIMES.noon;
    const el = THREE.MathUtils.degToRad(preset.elevation);
    const az = THREE.MathUtils.degToRad(preset.azimuth);
    sunDirection.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
    uniforms.zenith.value.set(preset.zenith);
    uniforms.horizon.value.set(preset.horizon);
    uniforms.sunColor.value.set(preset.sun);
    uniforms.sunDir.value.copy(sunDirection);
    sunLight.color.set(preset.sun);
    sunLight.intensity = preset.sunPower;
    fill.color.set(preset.sky);
    fill.groundColor.set(preset.ground);
    fill.intensity = preset.fill;
    scene.fog.color.set(preset.horizon);
    scene.fog.near = preset.haze[0];
    scene.fog.far = preset.haze[1];
    clouds.position.y = cloudBase;
    clouds.material.color.set(preset.elevation < 8 ? 0xffd9c4 : 0xffffff);
    clouds.material.emissive.set(preset.sky).multiplyScalar(0.28);
  }

  /** Keep the dome around the camera and the shadow box on whatever the camera watches. */
  function update(cameraPosition, focus) {
    dome.position.copy(cameraPosition);
    sunLight.target.position.copy(focus);
    sunLight.position.copy(focus).addScaledVector(sunDirection, 400);
  }

  setTime('noon');
  return { setTime, update, sunDirection, get preset() { return preset; }, sunLight };
}

/** Cumulus built from flat-shaded icosahedron puffs, flat-bottomed like the real thing. */
function createCloudField() {
  const random = createRandom(9137);
  const puffs = [];
  for (let c = 0; c < 85; c += 1) {
    const cx = (random() - 0.5) * 30000;
    const cz = (random() - 0.5) * 30000;
    const cy = random() * 450;
    const size = 70 + random() * 120;
    const count = 5 + Math.floor(random() * 7);
    for (let k = 0; k < count; k += 1) {
      const spread = size * 1.7;
      const s = size * (0.55 + random() * 0.6);
      puffs.push({
        x: cx + (random() - 0.5) * spread * 2,
        y: cy + random() * size * 0.5 + s * 0.35,
        z: cz + (random() - 0.5) * spread,
        sx: s * 1.25, sy: s * 0.72, sz: s,
        r: random() * Math.PI,
      });
    }
  }
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const material = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, emissive: 0x6d7c90 });
  const mesh = new THREE.InstancedMesh(geometry, material, puffs.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const axis = new THREE.Vector3(0, 1, 0);
  puffs.forEach((p, i) => {
    q.setFromAxisAngle(axis, p.r);
    m.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(p.sx, p.sy, p.sz));
    mesh.setMatrixAt(i, m);
  });
  mesh.name = 'clouds';
  return mesh;
}
