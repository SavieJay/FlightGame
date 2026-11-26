// The pilot's office: a backlit instrument panel (the six-pack, tachometer, fuel, annunciators
// and a radio stack) painted to a canvas texture every frame, the glareshield, window posts,
// and a yoke that turns and slides with the controls. It rides inside the aircraft model and
// shows only in the cockpit view.
import * as THREE from 'three';
import { drawAirspeed, drawAltimeter, drawAttitude, drawFuelGauge, drawHeading, drawTachometer, drawVerticalSpeed } from './instruments.js';
import { AIRCRAFT } from './config.js';

const PANEL_W = 1.36;
const PANEL_H = 0.466; // keeps the 1400 x 480 canvas undistorted

export function createCockpit() {
  const group = new THREE.Group();
  group.name = 'cockpit';
  group.visible = false;

  const canvas = document.createElement('canvas');
  canvas.width = 1400;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const panel = new THREE.Mesh(new THREE.PlaneGeometry(PANEL_W, PANEL_H), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  panel.position.set(0, 0.225, -1.6);
  panel.rotation.x = -0.18;
  group.add(panel);

  // Interior trim is self-lit so the cabin reads at any time of day.
  const dark = new THREE.MeshBasicMaterial({ color: 0x1c2024 });
  const trim = new THREE.MeshBasicMaterial({ color: 0x2c3237 });
  const headlinerMat = new THREE.MeshBasicMaterial({ color: 0x6f685d, side: THREE.DoubleSide });
  const glareshield = new THREE.Mesh(new THREE.BoxGeometry(PANEL_W + 0.1, 0.035, 0.16), dark);
  glareshield.position.set(0, 0.43, -1.57);
  group.add(glareshield);
  for (const side of [-1, 1]) {
    // Windshield posts lean back from the cowl to the wing's leading edge.
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.48, 0.07), trim);
    post.position.set(side * 0.69, 0.635, -1.95);
    post.rotation.x = 0.435;
    post.rotation.z = side * 0.08;
    group.add(post);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 1.7), trim);
    sill.position.set(side * 0.8, 0.36, -0.9);
    group.add(sill);
  }
  // The cabin ceiling under the wing, ending at the top of the windshield.
  const headliner = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.3), headlinerMat);
  headliner.rotation.x = Math.PI / 2;
  headliner.position.set(0, 0.86, -0.72);
  group.add(headliner);
  const header = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.08), trim);
  header.position.set(0, 0.84, -1.85);
  group.add(header);
  const compass = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 0.05), dark);
  compass.position.set(0, 0.8, -1.82);
  group.add(compass);

  // The yoke: a column and a pair of horns.
  const yoke = new THREE.Group();
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 6), trim);
  column.rotation.x = Math.PI / 2;
  column.position.z = 0.18;
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.035, 0.035), dark);
  const hornL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.04), dark);
  const hornR = hornL.clone();
  hornL.position.set(-0.17, 0.05, 0);
  hornR.position.set(0.17, 0.05, 0);
  yoke.add(column, bar, hornL, hornR);
  yoke.position.set(-0.3, 0.1, -1.36);
  group.add(yoke);

  function paint(readout, time, warnings) {
    const g = ctx;
    const W = canvas.width;
    const H = canvas.height;
    const face = g.createLinearGradient(0, 0, 0, H);
    face.addColorStop(0, '#2d3338');
    face.addColorStop(1, '#1b1f23');
    g.fillStyle = face;
    g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,190,120,0.05)';
    g.fillRect(0, 0, W, 18);
    const r = 92;
    const row1 = 122;
    const row2 = 352;
    const cols = [150, 375, 600];
    drawAirspeed(g, cols[0], row1, r, readout.kt);
    drawAttitude(g, cols[1], row1, r, readout.pitch, readout.bank);
    drawAltimeter(g, cols[2], row1, r, readout.ft);
    drawTachometer(g, cols[0], row2, r, readout.rpm);
    drawHeading(g, cols[1], row2, r, readout.heading);
    drawVerticalSpeed(g, cols[2], row2, r, readout.vsFpm);
    drawFuelGauge(g, 830, row1, 78, readout.fuel, readout.fuelGal);
    g.shadowBlur = 0;

    // Annunciators.
    const lights = [
      ['STALL', warnings.stall, '#ff3b2f'], ['LOW FUEL', readout.fuel < 0.12, '#ffb547'], ['ENGINE', readout.engine < 0.5, '#ff3b2f'],
      ['BRAKE', readout.brakes > 0, '#ffb547'], ['FLAPS', readout.flaps > 0, '#3fd16b'], ['ASH', warnings.ash, '#ff7a2e'],
    ];
    lights.forEach(([name, on, colour], i) => {
      const x = 760 + (i % 3) * 92;
      const y = 270 + Math.floor(i / 3) * 54;
      g.fillStyle = on && (colour !== '#ff3b2f' || Math.floor(time * 3) % 2 === 0) ? colour : '#2a2d30';
      g.shadowColor = on ? colour : 'transparent';
      g.shadowBlur = on ? 16 : 0;
      g.fillRect(x, y, 84, 40);
      g.shadowBlur = 0;
      g.fillStyle = on ? '#1a0c05' : '#6b7177';
      g.font = 'bold 17px "Trebuchet MS", Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(name, x + 42, y + 21);
    });

    // Radio stack.
    g.fillStyle = '#0b0d0f';
    g.fillRect(1060, 40, 300, 200);
    g.strokeStyle = '#4a5056';
    g.strokeRect(1060, 40, 300, 200);
    g.font = 'bold 30px "Courier New", monospace';
    g.textAlign = 'left';
    g.fillStyle = '#ff9a3c';
    g.shadowColor = '#ff9a3c';
    g.shadowBlur = 10;
    g.fillText('COM 122.80', 1078, 86);
    g.fillText('NAV 110.30', 1078, 136);
    g.fillStyle = '#7dffb0';
    g.shadowColor = '#7dffb0';
    g.fillText(`XPDR ${readout.onGround ? 'STBY' : '1200'}`, 1078, 186);
    g.shadowBlur = 0;
    g.font = 'bold 15px "Trebuchet MS", Arial, sans-serif';
    g.fillStyle = '#9aa3aa';
    g.fillText('HALCYON TWR · ISLAND RADIO', 1078, 222);

    // Throttle quadrant and placard.
    g.fillStyle = '#121416';
    g.fillRect(1090, 270, 60, 180);
    g.fillStyle = '#e8e2d0';
    g.fillRect(1100, 420 - readout.throttle * 140, 40, 26);
    g.fillStyle = '#9aa3aa';
    g.font = 'bold 16px "Trebuchet MS", Arial, sans-serif';
    g.textAlign = 'center';
    g.fillText('THR', 1120, 260);
    g.fillText(`${Math.round(readout.throttle * 100)}%`, 1120, 468);
    g.textAlign = 'left';
    g.font = 'bold 18px "Trebuchet MS", Arial, sans-serif';
    g.fillStyle = '#c9b48a';
    g.fillText(`HALCYON ${AIRCRAFT.name.toUpperCase()}`, 1180, 300);
    g.font = '14px "Trebuchet MS", Arial, sans-serif';
    g.fillText('VNE 163 KT · VS0 46 KT', 1180, 326);
    g.fillText(`FLAPS ${AIRCRAFT.flapNames[readout.flaps]}`, 1180, 352);
    texture.needsUpdate = true;
  }

  function update(readout, controls, time, warnings) {
    if (!group.visible) return;
    yoke.position.z = -1.36 + controls.pitch * 0.06;
    yoke.rotation.z = -controls.roll * 0.6;
    paint(readout, time, warnings);
  }

  return { group, update };
}
