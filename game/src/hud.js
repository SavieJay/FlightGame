// The head-up display, drawn on a 2D canvas over the 3D view: heading tape, airspeed and
// altitude tapes, the flight-path marker, a strip of backlit round gauges, the mission card,
// a north-up moving map, the systems column (throttle, flaps, fuel, engine, airframe), the
// steering cue to the next objective, warnings and the running log of what just happened.
import * as THREE from 'three';
import { AIRCRAFT, AIRFIELDS, VILLAGE, VOLCANO, WORLD } from './config.js';
import { drawAirspeed, drawAltimeter, drawAttitude, drawHeading, drawTachometer, drawVerticalSpeed } from './instruments.js';
import { formatTime } from './missions.js';

const FONT = '"Trebuchet MS", "Segoe UI", Arial, sans-serif';
const GREEN = '#7dffb0';
const AMBER = '#ffb547';
const WHITE = '#f6f1e4';
const RED = '#ff5a47';

export function createHud(canvas, terrain) {
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  const toasts = [];
  const map = paintMap(terrain);
  const projected = new THREE.Vector3();

  function resize(w, h, ratio) {
    width = w;
    height = h;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  /** HUD text with a dark outline, so it reads over bright sky and terrain alike. */
  function text(str, x, y, size, colour = WHITE, align = 'left', weight = 700) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    const blur = ctx.shadowBlur;
    ctx.shadowBlur = 0;
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2.5, size * 0.2);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.62)';
    ctx.strokeText(str, x, y);
    ctx.shadowBlur = blur;
    ctx.fillStyle = colour;
    ctx.fillText(str, x, y);
  }

  /** Green when healthy, amber when worn, red when failing. */
  const health = (fraction) => (fraction > 0.75 ? GREEN : fraction > 0.4 ? AMBER : RED);

  function panel(x, y, w, h, radius = 10, alpha = 0.55) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fillStyle = `rgba(8, 14, 20, ${alpha})`;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 214, 150, 0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function glow(on, colour = 'rgba(125,255,176,0.65)') {
    ctx.shadowColor = on ? colour : 'transparent';
    ctx.shadowBlur = on ? 8 : 0;
  }

  function headingTape(heading) {
    const w = Math.min(460, width * 0.36);
    const x0 = width / 2 - w / 2;
    const y = 18;
    panel(x0, y, w, 40, 8, 0.45);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0 + 4, y, w - 8, 40);
    ctx.clip();
    glow(true);
    const pxPerDeg = w / 90;
    for (let d = Math.floor((heading - 50) / 5) * 5; d <= heading + 50; d += 5) {
      const x = width / 2 + (d - heading) * pxPerDeg;
      const n = ((d % 360) + 360) % 360;
      const major = n % 10 === 0;
      ctx.strokeStyle = GREEN;
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x, y + 40);
      ctx.lineTo(x, y + (major ? 28 : 33));
      ctx.stroke();
      if (major) {
        const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[n] ?? String(n).padStart(3, '0');
        text(label, x, y + 15, n % 90 === 0 ? 17 : 13, n % 90 === 0 ? AMBER : GREEN, 'center');
      }
    }
    ctx.restore();
    glow(false);
    panel(width / 2 - 34, y + 42, 68, 28, 6, 0.75);
    glow(true);
    text(`${String(Math.round(heading) % 360).padStart(3, '0')}°`, width / 2, y + 56, 19, GREEN, 'center');
    glow(false);
    text('HDG', width / 2 - 52, y + 56, 11, AMBER, 'right');
  }

  function tape(x, value, step, labelEvery, unit, title, sub) {
    const h = Math.min(270, height * 0.36);
    const y0 = height * 0.42 - h / 2;
    const w = 96;
    panel(x - w / 2, y0, w, h, 8, 0.4);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - w / 2, y0, w, h);
    ctx.clip();
    glow(true);
    const pxPerUnit = h / (step * 12);
    const lowest = Math.floor((value - step * 7) / step) * step;
    for (let v = lowest; v <= value + step * 7; v += step) {
      const y = height * 0.42 - (v - value) * pxPerUnit;
      const major = Math.round(v / step) % labelEvery === 0;
      ctx.strokeStyle = GREEN;
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x + w / 2 - (major ? 16 : 9), y);
      ctx.lineTo(x + w / 2, y);
      ctx.stroke();
      if (major && v >= 0) text(String(v), x + w / 2 - 22, y, 13, GREEN, 'right');
    }
    ctx.restore();
    const boxY = height * 0.42;
    ctx.beginPath();
    ctx.moveTo(x - w / 2 - 6, boxY - 17);
    ctx.lineTo(x + w / 2 - 4, boxY - 17);
    ctx.lineTo(x + w / 2 + 8, boxY);
    ctx.lineTo(x + w / 2 - 4, boxY + 17);
    ctx.lineTo(x - w / 2 - 6, boxY + 17);
    ctx.closePath();
    ctx.fillStyle = 'rgba(4, 10, 8, 0.88)';
    ctx.fill();
    ctx.strokeStyle = GREEN;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(Math.round(value).toLocaleString('en-US'), x + 2, boxY + 1, 22, '#eaffef', 'center');
    glow(false);
    panel(x - w / 2, y0 - 26, w, 22, 6, 0.72);
    text(title, x, y0 - 15, 13, AMBER, 'center', 800);
    panel(x - w / 2, y0 + h + 4, w, sub ? 38 : 20, 6, 0.72);
    text(unit, x, y0 + h + 14, 12, AMBER, 'center', 800);
    if (sub) text(sub, x, y0 + h + 31, 13, WHITE, 'center', 700);
  }

  function flightPathMarker(camera, craft) {
    if (craft.velocity.lengthSq() < 25) return;
    projected.copy(craft.velocity).normalize().multiplyScalar(400).add(craft.position).project(camera);
    if (projected.z > 1) return;
    const x = (projected.x * 0.5 + 0.5) * width;
    const y = (-projected.y * 0.5 + 0.5) * height;
    if (x < 0 || x > width || y < 0 || y > height) return;
    glow(true);
    ctx.strokeStyle = GREEN;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.moveTo(x - 22, y); ctx.lineTo(x - 8, y);
    ctx.moveTo(x + 8, y); ctx.lineTo(x + 22, y);
    ctx.moveTo(x, y - 8); ctx.lineTo(x, y - 16);
    ctx.stroke();
    glow(false);
  }

  function instrumentStrip(r) {
    const gauges = 6;
    const gap = r * 2.42;
    const w = gap * gauges + 18;
    const x0 = width / 2 - w / 2;
    const y = height - r * 1.32 - 12;
    panel(x0, y - r * 1.25, w, r * 2.5 + 4, 14, 0.62);
    const xs = Array.from({ length: gauges }, (_, i) => x0 + 9 + gap * (i + 0.5));
    return { xs, y };
  }

  function drawStrip(readout) {
    const r = Math.max(34, Math.min(58, height * 0.061));
    const { xs, y } = instrumentStrip(r);
    drawAirspeed(ctx, xs[0], y, r, readout.kt);
    drawAttitude(ctx, xs[1], y, r, readout.pitch, readout.bank);
    drawAltimeter(ctx, xs[2], y, r, readout.ft);
    drawHeading(ctx, xs[3], y, r, readout.heading);
    drawVerticalSpeed(ctx, xs[4], y, r, readout.vsFpm);
    drawTachometer(ctx, xs[5], y, r, readout.rpm);
    ctx.shadowBlur = 0;
  }

  function missionCard(info) {
    if (!info) return;
    const w = 380;
    panel(16, 16, w, 92, 12, 0.6);
    text(info.title.toUpperCase(), 32, 36, 16, AMBER, 'left', 800);
    if (info.score) text(`SCORE ${info.score.toLocaleString('en-US')}`, 16 + w - 16, 60, 14, '#ffd34d', 'right', 800);
    text(info.objective, 32, 60, 14, WHITE, 'left', 600);
    text(`⏱ ${formatTime(info.elapsed)}`, 32, 86, 14, '#cfe8ff', 'left', 600);
    if (info.cratesLeft > 0) text(`CRATES ${'■'.repeat(info.cratesLeft)}`, 120, 86, 14, '#ff9a5c', 'left', 700);
    if (info.water !== null && info.water !== undefined) {
      text('WATER', 120, 86, 13, '#8fd8ff', 'left', 800);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(172, 81, 90, 10);
      ctx.fillStyle = info.scooping ? '#bfefff' : '#4fb6ff';
      ctx.fillRect(172, 81, 90 * Math.max(0, Math.min(1, info.water)), 10);
    }
    if (info.progress) text(info.progress, 16 + w - 16, 86, 18, GREEN, 'right', 800);
  }

  function minimap(craft, readout, info) {
    const R = Math.max(70, Math.min(98, height * 0.115));
    const cx = width - R - 22;
    const cy = R + 22;
    const metresPerPixel = 4800 / R;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = '#123a52';
    ctx.fill();
    ctx.clip();
    const scale = map.width / WORLD.size;
    const srcSize = (R * 2 * metresPerPixel) * scale;
    const sx = (craft.position.x + WORLD.size / 2) * scale - srcSize / 2;
    const sy = (craft.position.z + WORLD.size / 2) * scale - srcSize / 2;
    ctx.globalAlpha = 0.92;
    ctx.drawImage(map, sx, sy, srcSize, srcSize, cx - R, cy - R, R * 2, R * 2);
    ctx.globalAlpha = 1;
    const toMap = (x, z) => [cx + (x - craft.position.x) / metresPerPixel, cy + (z - craft.position.z) / metresPerPixel];
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.5, 0, Math.PI * 2);
    ctx.stroke();
    if (info?.target) {
      const [tx, ty] = toMap(info.target.x, info.target.z);
      const d = Math.hypot(tx - cx, ty - cy);
      const k = d > R - 8 ? (R - 8) / d : 1;
      glow(true, 'rgba(255,181,71,0.8)');
      ctx.fillStyle = AMBER;
      ctx.beginPath();
      ctx.arc(cx + (tx - cx) * k, cy + (ty - cy) * k, 5, 0, Math.PI * 2);
      ctx.fill();
      glow(false);
    }
    ctx.restore();
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((readout.heading * Math.PI) / 180);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#102030';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 214, 150, 0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
    text('N', cx, cy - R + 11, 13, AMBER, 'center', 800);
    text('5 NM', cx + R * 0.5 + 4, cy + 8, 10, 'rgba(255,255,255,0.6)', 'left', 600);
    return { bottom: cy + R };
  }

  function systems(readout, top, smoke) {
    const w = 220;
    const x = width - w - 16;
    const rows = 8;
    const h = rows * 23 + 14;
    panel(x, top, w, h, 10, 0.6);
    let y = top + 19;
    const barX = x + 96;
    const barW = 62;
    const bar = (labelText, fraction, valueText, colour) => {
      text(labelText, x + 12, y, 12, AMBER, 'left', 800);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(barX, y - 5, barW, 10);
      ctx.fillStyle = colour;
      ctx.fillRect(barX, y - 5, barW * Math.max(0, Math.min(1, fraction)), 10);
      text(valueText, x + w - 10, y, 12, WHITE, 'right', 700);
      y += 23;
    };
    const row = (labelText, valueText, colour = WHITE) => {
      text(labelText, x + 12, y, 12, AMBER, 'left', 800);
      text(valueText, x + w - 10, y, 13, colour, 'right', 700);
      y += 23;
    };
    bar('THROTTLE', readout.throttle, `${Math.round(readout.throttle * 100)}%`, '#7fd1ff');
    bar('FUEL', readout.fuel, `${readout.fuelGal.toFixed(1)} G`, health(readout.fuel * 2.2));
    row('ENDURANCE', readout.fuel <= 0 ? 'DRY' : `${Math.floor(readout.endurance)} MIN @ ${Math.round(readout.throttle * 100)}%`, readout.endurance < 2 ? RED : WHITE);
    bar('ENGINE', readout.engine, `${Math.round(readout.engine * 100)}%`, health(readout.engine));
    bar('AIRFRAME', readout.airframe, `${Math.round(readout.airframe * 100)}%`, health(readout.airframe));
    row('FLAPS', AIRCRAFT.flapNames[readout.flaps]);
    row('LOAD', `${readout.load.toFixed(1)} G`, readout.load > 4 ? RED : WHITE);
    row(readout.brakes ? 'BRAKES SET' : smoke ? 'SMOKE ON' : 'AGL', `${Math.round(readout.agl).toLocaleString('en-US')} FT`);
  }

  /** The supply-drop sight: where a crate released now would land, a ring and cross on the ground. */
  function impactMarker(camera, info) {
    if (!info?.impact) return;
    projected.copy(info.impact).project(camera);
    if (projected.z > 1) return;
    const x = (projected.x * 0.5 + 0.5) * width;
    const y = (-projected.y * 0.5 + 0.5) * height;
    if (x < 0 || x > width || y < 0 || y > height) return;
    const onTarget = info.target && Math.hypot(info.impact.x - info.target.x, info.impact.z - info.target.z) < 25;
    const colour = onTarget ? '#7dffb0' : '#ff9a5c';
    glow(true, onTarget ? 'rgba(125,255,176,0.8)' : 'rgba(255,154,92,0.8)');
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.moveTo(x - 26, y); ctx.lineTo(x - 8, y);
    ctx.moveTo(x + 8, y); ctx.lineTo(x + 26, y);
    ctx.moveTo(x, y - 26); ctx.lineTo(x, y - 8);
    ctx.moveTo(x, y + 8); ctx.lineTo(x, y + 26);
    ctx.stroke();
    glow(false);
    text(onTarget ? 'DROP NOW' : `${info.impactLabel ?? 'CRATE'} LANDS`, x, y + 40, 13, colour, 'center', 800);
  }

  /** The big result card: a graded landing, a crash and its cause, or a mission result. */
  function resultCard(card, time) {
    if (!card) return;
    const age = time - card.at;
    if (age < 0 || age > (card.hold ?? 7)) return;
    ctx.globalAlpha = Math.min(1, age * 4, ((card.hold ?? 7) - age) * 2);
    const w = Math.min(width * 0.62, 800);
    const h = 196;
    const x = width / 2 - w / 2;
    const y = height * 0.13;
    panel(x, y, w, h, 18, 0.74);
    const medalColour = { gold: '#ffd24a', silver: '#dfe6ee', bronze: '#e39a5b', crash: '#ff5a47' }[card.medal] ?? '#9fb3c4';
    const cx = x + 98;
    const cy = y + h / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 58, 0, Math.PI * 2);
    ctx.fillStyle = medalColour;
    ctx.shadowColor = medalColour;
    ctx.shadowBlur = 24;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(cx, cy, 46, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 4;
    ctx.stroke();
    text(card.glyph ?? '★', cx, cy + 3, 54, 'rgba(30,20,0,0.85)', 'center', 900);
    const tx = x + 180;
    text(card.title, tx, y + 62, 50, medalColour, 'left', 900);
    text(card.stats, tx, y + 118, 26, WHITE, 'left', 800);
    if (card.note) text(card.note, tx, y + 156, 18, '#cfe8ff', 'left', 700);
    ctx.globalAlpha = 1;
  }

  function objectiveCue(camera, info, craft) {
    if (!info?.target) return;
    const distance = craft.position.distanceTo(info.target);
    projected.copy(info.target).project(camera);
    const behind = projected.z > 1;
    let x = (projected.x * 0.5 + 0.5) * width;
    let y = (-projected.y * 0.5 + 0.5) * height;
    const label = `${info.targetLabel}  ${distance > 1852 ? `${(distance / 1852).toFixed(1)} NM` : `${Math.round(distance)} M`}`;
    const margin = 60;
    const trayTop = height - Math.max(34, Math.min(58, height * 0.061)) * 2.6 - 24;
    const onScreen = !behind && x > margin && x < width - margin && y > margin && y < trayTop;
    if (info.targetLabel.startsWith('RWY') && ((onScreen && distance < 380) || craft.onGround)) return; // the runway itself fills the view
    const gate = /^(RING|HOOP)/.test(info.targetLabel);
    if (onScreen && gate && Math.abs(x - width / 2) < width * 0.3 && Math.abs(y - height / 2) < height * 0.3) {
      // A gate near the middle of the view needs no brackets: just its name and range on a plate above it.
      const half = Math.max(14, Math.min(110, 12000 / Math.max(distance, 1)));
      ctx.font = `800 15px ${FONT}`;
      const lw = ctx.measureText(label).width + 20;
      panel(x - lw / 2, y - half - 34, lw, 24, 6, 0.7);
      text(label, x, y - half - 22, 15, AMBER, 'center', 800);
      return;
    }
    glow(true, 'rgba(255,181,71,0.85)');
    if (onScreen) {
      // Corner brackets sized to the target's distance, label above: the ring itself stays clear.
      const half = Math.max(14, Math.min(70, 9000 / Math.max(distance, 1)));
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.moveTo(x + sx * half, y + sy * (half - 8));
        ctx.lineTo(x + sx * half, y + sy * half);
        ctx.lineTo(x + sx * (half - 8), y + sy * half);
      }
      ctx.stroke();
      text(label, x, y - half - 12, 13, AMBER, 'center', 800);
    } else {
      let dx = x - width / 2;
      let dy = y - height / 2;
      if (behind) { dx = -dx; dy = -dy; }
      const angle = Math.atan2(dy, dx);
      const rx = width / 2 - margin;
      const ry = height / 2 - margin;
      x = width / 2 + Math.cos(angle) * rx;
      y = height / 2 + Math.sin(angle) * ry;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = AMBER;
      ctx.beginPath();
      ctx.moveTo(16, 0); ctx.lineTo(-8, -11); ctx.lineTo(-3, 0); ctx.lineTo(-8, 11);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      text(label, x - Math.cos(angle) * 34, y - Math.sin(angle) * 22, 12, AMBER, 'center', 800);
    }
    glow(false);
  }

  function warnings(readout, info, time, terrainClear) {
    const list = [];
    if (readout.stalled) list.push(['STALL', RED]);
    if (!readout.onGround && terrainClear < 0) list.push(['PULL UP', RED]);
    if (readout.kt > 158) list.push(['OVERSPEED', RED]);
    if (info?.smoke) list.push(['SMOKE IN THE ENGINE · CLIMB OUT', '#ff9a5c']);
    else if (info?.ash) list.push(['ASH INGESTION · POWER LIMITED', '#ff9a5c']);
    if (info?.scooping) list.push([`SCOOPING · TANK ${Math.round(info.water * 100)}%`, '#8fd8ff']);
    else if (readout.engine < 0.6 && readout.engine > 0) list.push([`ENGINE DAMAGED · ${Math.round(readout.engine * 100)}% POWER`, '#ff9a5c']);
    if (readout.fuel < 0.12 && readout.fuel > 0) list.push(['LOW FUEL', AMBER]);
    if (readout.fuel <= 0) list.push(['NO FUEL — GLIDE', RED]);
    list.forEach(([label, colour], i) => {
      if (colour === RED && Math.floor(time * 3) % 2) return;
      const y = 112 + i * 34;
      ctx.font = `900 22px ${FONT}`;
      const w = ctx.measureText(label).width + 30;
      panel(width / 2 - w / 2, y - 15, w, 30, 6, 0.7);
      text(label, width / 2, y, 22, colour, 'center', 900);
    });
  }

  function log(messages, time) {
    while (messages.length) {
      const message = messages.shift();
      // A message of the same kind replaces the last one instead of stacking ("CRATE AWAY · 1 LEFT").
      const key = message.text.split('·')[0].trim();
      const same = toasts.findIndex((t) => t.text.split('·')[0].trim() === key);
      if (same >= 0) toasts.splice(same, 1);
      toasts.push({ ...message, at: time });
    }
    while (toasts.length > 4) toasts.shift();
    let y = height * 0.25;
    for (const t of toasts) {
      const age = time - t.at;
      if (age > 4) continue;
      ctx.globalAlpha = Math.min(1, (4 - age) * 1.5);
      const colour = t.tone === 'good' ? '#ffd34d' : t.tone === 'bad' ? RED : WHITE;
      ctx.font = `800 20px ${FONT}`;
      const w = ctx.measureText(t.text).width + 34;
      panel(width / 2 - w / 2, y - 16, w, 32, 8, 0.55);
      text(t.text, width / 2, y, 20, colour, 'center', 800);
      y += 40;
      ctx.globalAlpha = 1;
    }
  }

  function hints(view, mouseYoke) {
    const line = `C ${view.toUpperCase()} VIEW  ·  F/V FLAPS  ·  B BRAKES  ·  P PAUSE  ·  ${mouseYoke ? 'MOUSE YOKE ON' : 'CLICK FOR MOUSE YOKE'}`;
    text(line, 18, height - 16, 11, 'rgba(255,255,255,0.65)', 'left', 600);
  }

  /** Draw a frame. `scene` carries the readout, mission info, camera, craft, view, time and options. */
  function draw(frame) {
    ctx.clearRect(0, 0, width, height);
    if (!frame) return;
    const { readout, info, camera, craft, view, time } = frame;
    const cockpit = view === 'cockpit';
    if (!cockpit) {
      flightPathMarker(camera, craft);
      tape(width / 2 - Math.min(330, width * 0.27), readout.kt, 5, 2, 'KT', 'AIRSPEED', `GS ${Math.round(readout.groundKt)}`);
      tape(width / 2 + Math.min(330, width * 0.27), readout.ft, 50, 2, 'FT', 'ALTITUDE', `${readout.vsFpm >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(readout.vsFpm / 10) * 10)} FPM`);
      headingTape(readout.heading);
      drawStrip(readout);
    }
    objectiveCue(camera, info, craft);
    impactMarker(camera, info);
    missionCard(info);
    const mapInfo = minimap(craft, readout, info);
    systems(readout, mapInfo.bottom + 14, frame.smokeOn);
    warnings(readout, info, time, frame.terrainClear);
    log(info?.messages ?? [], time);
    resultCard(info?.card, info?.elapsed ?? 0);
    if (!frame.clean) hints(view, frame.mouseYoke);
  }

  function clearLog() { toasts.length = 0; }

  return { resize, draw, clearLog };
}

/** A north-up chart of the islands, painted once from the height field. */
function paintMap(terrain) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  const step = WORLD.size / size;
  for (let j = 0; j < size; j += 1) {
    for (let i = 0; i < size; i += 1) {
      const x = -WORLD.size / 2 + (i + 0.5) * step;
      const z = -WORLD.size / 2 + (j + 0.5) * step;
      const h = terrain.heightAt(x, z);
      let c;
      if (h < 0) c = h < -40 ? [22, 70, 104] : [40, 120 + h, 150 + h];
      else if (h < 5) c = [226, 208, 150];
      else if (h < 250) c = [96 - h * 0.08, 160 - h * 0.12, 82 - h * 0.06];
      else if (h < 650) c = [120, 112, 98];
      else c = [228, 228, 230];
      const o = (j * size + i) * 4;
      image.data[o] = c[0]; image.data[o + 1] = c[1]; image.data[o + 2] = c[2]; image.data[o + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const toPx = (x, z) => [(x + WORLD.size / 2) / step, (z + WORLD.size / 2) / step];
  for (const field of AIRFIELDS) {
    const h = THREE.MathUtils.degToRad(field.heading);
    const [ax, ay] = toPx(field.x - Math.sin(h) * field.length / 2, field.z + Math.cos(h) * field.length / 2);
    const [bx, by] = toPx(field.x + Math.sin(h) * field.length / 2, field.z - Math.cos(h) * field.length / 2);
    ctx.strokeStyle = field.kind === 'paved' ? '#1b1b1b' : '#d8f0b0';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  }
  const [vx, vy] = toPx(VILLAGE.x, VILLAGE.z);
  ctx.fillStyle = '#e9a27a';
  ctx.beginPath(); ctx.arc(vx, vy, 6, 0, Math.PI * 2); ctx.fill();
  const [ex, ey] = toPx(VOLCANO.x, VOLCANO.z);
  ctx.fillStyle = '#ff5a1f';
  ctx.beginPath(); ctx.arc(ex, ey, 5, 0, Math.PI * 2); ctx.fill();
  return canvas;
}
