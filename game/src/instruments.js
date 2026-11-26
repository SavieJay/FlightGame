// Round backlit gauges drawn on a 2D canvas: airspeed with its coloured arcs, the attitude
// indicator, a two-needle altimeter with a drum readout, the heading card, vertical speed,
// tachometer and fuel. The HUD's instrument strip and the cockpit panel both draw with these.

const FACE = '#0d1014';
const MARK = '#f3ead8';
const LIT = 'rgba(255, 196, 120, 0.85)';
const NEEDLE = '#fff7e6';

function bezel(ctx, x, y, r) {
  const ring = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  ring.addColorStop(0, '#8b9197');
  ring.addColorStop(0.5, '#2c3034');
  ring.addColorStop(1, '#6d7378');
  ctx.beginPath();
  ctx.arc(x, y, r * 1.1, 0, Math.PI * 2);
  ctx.fillStyle = ring;
  ctx.fill();
  const face = ctx.createRadialGradient(x, y - r * 0.3, r * 0.1, x, y, r);
  face.addColorStop(0, '#1c232a');
  face.addColorStop(1, FACE);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = face;
  ctx.fill();
  for (const a of [0.8, 2.35, 3.9, 5.5]) {
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r * 1.05, y + Math.sin(a) * r * 1.05, r * 0.035, 0, Math.PI * 2);
    ctx.fillStyle = '#16191c';
    ctx.fill();
  }
}

function glass(ctx, x, y, r) {
  const shine = ctx.createLinearGradient(x - r, y - r, x + r * 0.2, y + r * 0.4);
  shine.addColorStop(0, 'rgba(255,255,255,0.16)');
  shine.addColorStop(0.45, 'rgba(255,255,255,0.03)');
  shine.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = shine;
  ctx.fill();
}

function lit(ctx, on) {
  ctx.shadowColor = on ? LIT : 'transparent';
  ctx.shadowBlur = on ? 6 : 0;
}

function label(ctx, text, x, y, size, colour = MARK, weight = 700) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

function needle(ctx, x, y, r, angle, length, width, colour = NEEDLE) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  lit(ctx, true);
  ctx.beginPath();
  ctx.moveTo(-width, r * 0.12);
  ctx.lineTo(0, -r * length);
  ctx.lineTo(width, r * 0.12);
  ctx.closePath();
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.08, 0, Math.PI * 2);
  ctx.fillStyle = '#3a3f44';
  ctx.fill();
}

function arc(ctx, x, y, r, a0, a1, width, colour) {
  ctx.beginPath();
  ctx.arc(x, y, r, a0, a1);
  ctx.lineWidth = width;
  ctx.strokeStyle = colour;
  ctx.stroke();
}

/** Dial angle (canvas radians, 0 = 3 o'clock) for a value on a dial sweeping `sweep` from 12 o'clock. */
const dial = (value, max, sweep = Math.PI * 1.75) => -Math.PI / 2 + (value / max) * sweep;

export function drawAirspeed(ctx, x, y, r, kt) {
  bezel(ctx, x, y, r);
  const max = 200;
  arc(ctx, x, y, r * 0.86, dial(42, max), dial(88, max), r * 0.07, '#f4f4f4');
  arc(ctx, x, y, r * 0.78, dial(50, max), dial(130, max), r * 0.08, '#3fd16b');
  arc(ctx, x, y, r * 0.78, dial(130, max), dial(163, max), r * 0.08, '#ffd23f');
  arc(ctx, x, y, r * 0.78, dial(162, max), dial(165, max), r * 0.12, '#ff3b2f');
  lit(ctx, true);
  ctx.strokeStyle = MARK;
  for (let v = 0; v <= max; v += 10) {
    const a = dial(v, max);
    const inner = v % 50 === 0 ? 0.7 : 0.8;
    ctx.lineWidth = v % 50 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * inner, y + Math.sin(a) * r * inner);
    ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
    ctx.stroke();
    if (v % 40 === 0 && v > 0) label(ctx, String(v), x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.2);
  }
  label(ctx, 'KNOTS', x, y + r * 0.38, r * 0.14, '#ffc98a');
  lit(ctx, false);
  needle(ctx, x, y, r, dial(Math.max(0, Math.min(max, kt)), max) + Math.PI / 2, 0.86, r * 0.05);
  glass(ctx, x, y, r);
}

export function drawAttitude(ctx, x, y, r, pitch, bank) {
  bezel(ctx, x, y, r);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.94, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate((-bank * Math.PI) / 180);
  const shift = Math.max(-1.4, Math.min(1.4, pitch / 25)) * r;
  const sky = ctx.createLinearGradient(0, -r * 2, 0, shift);
  sky.addColorStop(0, '#1d5fb8');
  sky.addColorStop(1, '#5aa4e6');
  ctx.fillStyle = sky;
  ctx.fillRect(-r * 2, -r * 3, r * 4, r * 3 + shift);
  const earth = ctx.createLinearGradient(0, shift, 0, r * 2);
  earth.addColorStop(0, '#9a6a35');
  earth.addColorStop(1, '#5b3b1c');
  ctx.fillStyle = earth;
  ctx.fillRect(-r * 2, shift, r * 4, r * 3);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r * 2, shift);
  ctx.lineTo(r * 2, shift);
  ctx.stroke();
  ctx.lineWidth = 1.2;
  for (const p of [-20, -10, 10, 20]) {
    const py = shift - (p / 25) * r;
    const w = Math.abs(p) === 10 ? r * 0.3 : r * 0.45;
    ctx.beginPath();
    ctx.moveTo(-w / 2, py);
    ctx.lineTo(w / 2, py);
    ctx.stroke();
  }
  ctx.restore();
  // Bank scale and pointer.
  ctx.save();
  ctx.translate(x, y);
  lit(ctx, true);
  ctx.strokeStyle = MARK;
  for (const b of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
    const a = ((b - 90) * Math.PI) / 180;
    const len = b % 30 === 0 ? 0.16 : 0.09;
    ctx.lineWidth = b === 0 ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.94, Math.sin(a) * r * 0.94);
    ctx.lineTo(Math.cos(a) * r * (0.94 - len), Math.sin(a) * r * (0.94 - len));
    ctx.stroke();
  }
  ctx.rotate((-bank * Math.PI) / 180);
  ctx.fillStyle = '#ffb547';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.76);
  ctx.lineTo(-r * 0.07, -r * 0.64);
  ctx.lineTo(r * 0.07, -r * 0.64);
  ctx.fill();
  ctx.restore();
  // The fixed miniature aircraft.
  ctx.save();
  lit(ctx, true);
  ctx.strokeStyle = '#ffb547';
  ctx.lineWidth = r * 0.07;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y);
  ctx.lineTo(x - r * 0.18, y);
  ctx.lineTo(x, y + r * 0.1);
  ctx.lineTo(x + r * 0.18, y);
  ctx.lineTo(x + r * 0.55, y);
  ctx.stroke();
  ctx.restore();
  glass(ctx, x, y, r);
}

export function drawAltimeter(ctx, x, y, r, ft) {
  bezel(ctx, x, y, r);
  lit(ctx, true);
  ctx.strokeStyle = MARK;
  for (let k = 0; k < 50; k += 1) {
    const a = -Math.PI / 2 + (k / 50) * Math.PI * 2;
    const major = k % 5 === 0;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * (major ? 0.74 : 0.82), y + Math.sin(a) * r * (major ? 0.74 : 0.82));
    ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
    ctx.stroke();
    if (major) label(ctx, String(k / 5), x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, r * 0.2);
  }
  // Drum readout.
  const shown = Math.max(0, Math.round(ft / 10) * 10);
  ctx.fillStyle = '#050607';
  ctx.fillRect(x - r * 0.42, y + r * 0.16, r * 0.84, r * 0.28);
  label(ctx, shown.toLocaleString('en-US'), x, y + r * 0.31, r * 0.2, '#ffe2b0');
  label(ctx, 'FEET', x, y - r * 0.28, r * 0.13, '#ffc98a');
  lit(ctx, false);
  const hundreds = ((ft % 1000) / 1000) * Math.PI * 2;
  const thousands = ((ft % 10000) / 10000) * Math.PI * 2;
  needle(ctx, x, y, r, thousands, 0.5, r * 0.07, '#d9d2c4');
  needle(ctx, x, y, r, hundreds, 0.86, r * 0.045);
  glass(ctx, x, y, r);
}

export function drawHeading(ctx, x, y, r, heading) {
  bezel(ctx, x, y, r);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((-heading * Math.PI) / 180);
  lit(ctx, true);
  ctx.strokeStyle = MARK;
  for (let d = 0; d < 360; d += 5) {
    const a = ((d - 90) * Math.PI) / 180;
    const major = d % 30 === 0;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * (major ? 0.72 : d % 10 === 0 ? 0.8 : 0.85), Math.sin(a) * r * (major ? 0.72 : d % 10 === 0 ? 0.8 : 0.85));
    ctx.lineTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92);
    ctx.stroke();
    if (major) {
      const text = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[d] ?? String(d / 10);
      ctx.save();
      ctx.translate(Math.cos(a) * r * 0.57, Math.sin(a) * r * 0.57);
      ctx.rotate((d * Math.PI) / 180);
      label(ctx, text, 0, 0, r * (d % 90 === 0 ? 0.24 : 0.17), d === 0 ? '#ffb547' : MARK);
      ctx.restore();
    }
  }
  ctx.restore();
  ctx.save();
  lit(ctx, true);
  ctx.fillStyle = '#ffb547';
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.95);
  ctx.lineTo(x - r * 0.08, y - r * 0.8);
  ctx.lineTo(x + r * 0.08, y - r * 0.8);
  ctx.fill();
  ctx.strokeStyle = '#ffb547';
  ctx.lineWidth = r * 0.06;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.32); ctx.lineTo(x, y + r * 0.3);
  ctx.moveTo(x - r * 0.28, y - r * 0.02); ctx.lineTo(x + r * 0.28, y - r * 0.02);
  ctx.moveTo(x - r * 0.12, y + r * 0.26); ctx.lineTo(x + r * 0.12, y + r * 0.26);
  ctx.stroke();
  ctx.restore();
  glass(ctx, x, y, r);
}

export function drawVerticalSpeed(ctx, x, y, r, fpm) {
  bezel(ctx, x, y, r);
  const toAngle = (v) => Math.PI + (Math.max(-2000, Math.min(2000, v)) / 2000) * Math.PI * 0.85;
  lit(ctx, true);
  ctx.strokeStyle = MARK;
  for (let v = -2000; v <= 2000; v += 250) {
    const a = toAngle(v);
    const major = v % 500 === 0;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * (major ? 0.72 : 0.82), y + Math.sin(a) * r * (major ? 0.72 : 0.82));
    ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
    ctx.stroke();
    if (major && v !== 0) label(ctx, String(Math.abs(v / 100)), x + Math.cos(a) * r * 0.56, y + Math.sin(a) * r * 0.56, r * 0.18);
  }
  label(ctx, '0', x - r * 0.56, y, r * 0.2);
  label(ctx, 'UP', x - r * 0.1, y - r * 0.4, r * 0.13, '#ffc98a');
  label(ctx, 'DN', x - r * 0.1, y + r * 0.4, r * 0.13, '#ffc98a');
  label(ctx, 'FPM ×100', x + r * 0.28, y + r * 0.02, r * 0.11, '#ffc98a');
  lit(ctx, false);
  needle(ctx, x, y, r, toAngle(-fpm) + Math.PI / 2, 0.86, r * 0.045);
  glass(ctx, x, y, r);
}

export function drawTachometer(ctx, x, y, r, rpm) {
  bezel(ctx, x, y, r);
  const max = 3000;
  const sweep = Math.PI * 1.5;
  const toAngle = (v) => Math.PI * 0.75 + (v / max) * sweep;
  arc(ctx, x, y, r * 0.8, toAngle(2100), toAngle(2650), r * 0.08, '#3fd16b');
  arc(ctx, x, y, r * 0.8, toAngle(2650), toAngle(2720), r * 0.12, '#ff3b2f');
  lit(ctx, true);
  ctx.strokeStyle = MARK;
  for (let v = 0; v <= max; v += 250) {
    const a = toAngle(v);
    ctx.lineWidth = v % 500 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72);
    ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
    ctx.stroke();
    if (v % 500 === 0) label(ctx, String(v / 100), x + Math.cos(a) * r * 0.54, y + Math.sin(a) * r * 0.54, r * 0.18);
  }
  label(ctx, 'RPM ×100', x, y + r * 0.45, r * 0.12, '#ffc98a');
  lit(ctx, false);
  needle(ctx, x, y, r, toAngle(Math.min(max, rpm)) + Math.PI / 2, 0.84, r * 0.045);
  glass(ctx, x, y, r);
}

export function drawFuelGauge(ctx, x, y, r, fraction, gallons) {
  bezel(ctx, x, y, r);
  const toAngle = (f) => Math.PI * 1.2 + f * Math.PI * 0.6;
  arc(ctx, x, y + r * 0.25, r * 0.78, toAngle(0), toAngle(0.15), r * 0.1, '#ff3b2f');
  lit(ctx, true);
  ctx.strokeStyle = MARK;
  for (let k = 0; k <= 4; k += 1) {
    const a = toAngle(k / 4);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.62, y + r * 0.25 + Math.sin(a) * r * 0.62);
    ctx.lineTo(x + Math.cos(a) * r * 0.86, y + r * 0.25 + Math.sin(a) * r * 0.86);
    ctx.stroke();
  }
  label(ctx, 'E', x - r * 0.58, y - r * 0.12, r * 0.2);
  label(ctx, 'F', x + r * 0.58, y - r * 0.12, r * 0.2);
  label(ctx, 'FUEL', x, y + r * 0.2, r * 0.15, '#ffc98a');
  label(ctx, `${gallons.toFixed(1)} GAL`, x, y + r * 0.55, r * 0.16, fraction < 0.15 ? '#ff6b57' : '#ffe2b0');
  lit(ctx, false);
  ctx.save();
  ctx.translate(x, y + r * 0.25);
  ctx.rotate(toAngle(Math.max(0, Math.min(1, fraction))) + Math.PI / 2);
  ctx.fillStyle = NEEDLE;
  ctx.fillRect(-r * 0.03, -r * 0.82, r * 0.06, r * 0.82);
  ctx.restore();
  glass(ctx, x, y, r);
}
