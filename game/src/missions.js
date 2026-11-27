// The mission board: six sorties with different goals (thread a ring course, carry the mail to a
// grass strip on a fuel budget, drop supplies on marked clearings, survey a smoking volcano,
// land in a gusty dusk crosswind, or just fly), each with its own time of day, wind, fuel load
// and start. A runner sets a sortie up, watches the flight for its goal and scores the result.
import * as THREE from 'three';
import { AIRCRAFT, AIRFIELDS, DROP_ZONES, STORAGE_KEY, UNITS, VOLCANO } from './config.js';
import { fieldPoint } from './airfield.js';
import { predictLanding } from './cargo.js';
import { FIRE_SITES } from './wildfire.js';

const HALCYON = AIRFIELDS[0];
const PUFFIN = AIRFIELDS[1];

const bearing = (from, to) => {
  const b = THREE.MathUtils.radToDeg(Math.atan2(to.x - from.x, -(to.z - from.z)));
  return (b + 360) % 360;
};

function windVector(fromDegrees, speed) {
  const to = THREE.MathUtils.degToRad(fromDegrees + 180);
  return new THREE.Vector3(Math.sin(to) * speed, 0, -Math.cos(to) * speed);
}

/** Lay gates over the terrain: each {x, z, agl}; faces the average of its in and out bearings. */
function courseOver(terrain, start, points) {
  const placed = points.map((p) => ({ x: p.x, z: p.z, y: Math.max(terrain.heightAt(p.x, p.z), 0) + p.agl }));
  return placed.map((p, i) => {
    const prev = i === 0 ? start : placed[i - 1];
    const next = placed[i + 1];
    const inbound = bearing(prev, p);
    const outbound = next ? bearing(p, next) : inbound;
    let mid = inbound + (((outbound - inbound + 540) % 360) - 180) / 2;
    if (!next) mid = inbound;
    return { ...p, heading: (mid + 360) % 360 };
  });
}

/** Points for a touchdown: sink rate, centreline, touchdown zone and wings level. */
export function gradeLanding(touchdown) {
  if (!touchdown) return { points: 0, words: 'No landing', sink: 0 };
  const sink = Math.max(0, -touchdown.fpm);
  let points = 0;
  let words;
  if (sink < 140) { points += 400; words = 'Butter'; } else if (sink < 260) { points += 320; words = 'Smooth'; } else if (sink < 420) { points += 220; words = 'Firm'; } else if (sink < 620) { points += 110; words = 'Hard'; } else { words = 'Very hard'; }
  const off = touchdown.centreline ?? 99;
  points += off < 2 ? 150 : off < 5 ? 100 : off < 9 ? 50 : 0;
  const field = touchdown.field;
  if (field && touchdown.along !== null) {
    const fromThreshold = touchdown.along + field.length / 2;
    const fromOther = field.length / 2 - touchdown.along;
    const zone = Math.min(Math.abs(fromThreshold - 300), Math.abs(fromOther - 300));
    points += zone < 120 ? 150 : zone < 250 ? 80 : 0;
  }
  if (touchdown.bank < 3) points += 50;
  return { points, words, sink };
}

export const MISSIONS = [
  {
    id: 'ring-run', title: 'Coastal Ring Run', where: 'South coast · Halcyon Field', badge: '◎', colour: '#ffc23a',
    brief: 'Thread ten gold rings from Lighthouse Key past the runway and round Ember\'s shoulder. Clean lines beat speed.',
    facts: ['10 rings', 'Golden hour', 'Wind 060° 4 kt'], time: 'golden', cloudBase: 1150,
    wind: { from: 60, speed: 2 }, gusts: 0.6, fuel: 0.7,
    start: { type: 'air', x: 3400, y: 190, z: 3750, heading: 318, speed: 50 },
    medals: [2300, 1800, 1200],
  },
  {
    id: 'mail-run', title: 'Mail to Puffin Rock', where: 'Halcyon Field → Puffin Rock Strip', badge: '✉', colour: '#ff8a4c',
    brief: 'The island post is late. Take off from runway 36, cross the strait and land on the short grass strip. Fuel is tight: lean the throttle.',
    facts: ['Grass strip 640 m', 'Fuel 40%', 'Morning'], warn: 'Low fuel', time: 'morning', cloudBase: 900,
    wind: { from: 80, speed: 4 }, gusts: 0.8, fuel: 0.4,
    start: { type: 'runway', field: 0, end: 0 },
    medals: [1050, 800, 500],
  },
  {
    id: 'supply-drop', title: 'Supply Drop: Ember Ridge', where: 'Ranger Camp · Ridge Hut · Terrace Farm', badge: '▼', colour: '#e8532a',
    brief: 'Three crates for three camps. Find the orange smoke, come in low and slow, and release with Space so the chute drifts onto the cross.',
    facts: ['3 crates', 'Midday', 'Wind 240° 6 kt'], time: 'noon', cloudBase: 1250,
    wind: { from: 240, speed: 3 }, gusts: 0.8, fuel: 0.75,
    start: { type: 'air', x: 900, y: 420, z: 200, heading: 292, speed: 48 },
    medals: [800, 550, 300],
  },
  {
    id: 'ember-survey', title: 'Ember Survey', where: 'Mount Ember crater rim', badge: '▲', colour: '#3fe0c8',
    brief: 'Volcanologists need six readings from the crater rim. Fly the teal hoops but keep out of the ash plume: it chews engines.',
    facts: ['6 survey hoops', 'Ash plume', 'Turbulence'], warn: 'Engine hazard', time: 'morning', cloudBase: 1700,
    wind: { from: 60, speed: 6 }, gusts: 2.2, fuel: 0.6,
    start: { type: 'air', x: -150, y: 820, z: -700, heading: 300, speed: 52 },
    medals: [1500, 1150, 800],
  },
  {
    id: 'dusk-landing', title: 'Dusk Crosswind Landing', where: 'Halcyon Field · runway 36', badge: '◐', colour: '#b48cff',
    brief: 'Last light, a gusting crosswind and the approach lights running. Fly the PAPI down — two white, two red — and stop on the centreline.',
    facts: ['Crosswind 12 kt', 'Gusts', 'Dusk'], warn: 'Gusty', time: 'dusk', cloudBase: 1000,
    wind: { from: 300, speed: 6 }, gusts: 2.6, fuel: 0.3,
    start: { type: 'air', x: 1500, y: 215, z: 4600, heading: 0, speed: 42, flaps: 1, throttle: 0.32 },
    medals: [800, 600, 400],
  },
  {
    id: 'wildfire', title: 'Wildfire Run', where: 'West coast pines · Gullhaven bay', badge: '♨', colour: '#ff6a3d',
    brief: 'Five fires are racing through the west coast pines. Skim the bay low and fast to scoop a tank, then dump it on the flames with Space. Keep out of the smoke: it chokes the engine.',
    facts: ['5 fires', 'Scoop & drop', 'Golden hour'], warn: 'Smoke hazard', time: 'golden', cloudBase: 1300,
    wind: { from: 140, speed: 4 }, gusts: 1.2, fuel: 0.8,
    start: { type: 'air', x: -1250, y: 150, z: 3050, heading: 292, speed: 46 },
    medals: [2000, 1500, 1000],
  },
  {
    id: 'free-flight', title: 'Free Flight', board: false, where: 'All of the Halcyon Isles', badge: '✦', colour: '#7fd1ff',
    brief: 'No clock, no cargo. Tour Gullhaven harbour, the lighthouse, Ember\'s crater and the Puffin Rock strip at your own pace.',
    facts: ['Full tanks', 'Midday', 'Calm'], time: 'noon', cloudBase: 1100,
    wind: { from: 90, speed: 1.5 }, gusts: 0.3, fuel: 1, fuelScale: 0.35,
    start: { type: 'runway', field: 0, end: 0 },
    medals: null,
  },
];

export function loadBest() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') ?? {}; } catch { return {}; }
}
function saveBest(best) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(best)); } catch { /* storage unavailable: scores last this visit */ }
}

const medalFor = (mission, score) => {
  if (!mission.medals) return 'none';
  const [gold, silver, bronze] = mission.medals;
  return score >= gold ? 'gold' : score >= silver ? 'silver' : score >= bronze ? 'bronze' : 'none';
};

export function createMissionRunner({ terrain, rings, cargo, effects, wildfire }) {
  let mission = null;
  let run = null;

  function start(definition, flight) {
    mission = definition;
    rings.clear();
    cargo.clear();
    effects.setFlares([]);
    wildfire.clear();
    effects.setFires([]);
    run = { water: 0, firesOut: 0, scooping: false, smoke: 0, elapsed: 0, status: 'flying', reason: '', ringScore: 0, rings: 0, touchdown: null, crates: [], cratesLeft: 0, ash: 0, messages: [], dropZonesDone: new Set(), bestDrop: 0, card: null, wind: windVector(mission.wind.from, mission.wind.speed) };
    const s = mission.start;
    if (s.type === 'runway') {
      flight.placeOnRunway(AIRFIELDS[s.field], s.end, 40);
    } else {
      flight.placeAirborne(s.x, s.y, s.z, s.heading, s.speed);
      flight.state.velocity.add(windVector(mission.wind.from, mission.wind.speed));
      if (s.flaps) flight.state.flaps = s.flaps;
      if (s.throttle !== undefined) flight.state.throttle = flight.state.throttleSet = s.throttle;
    }
    flight.state.fuel *= mission.fuel;

    if (mission.id === 'ring-run') {
      rings.setCourse(courseOver(terrain, s, [
        { x: 2750, z: 3250, agl: 120 }, { x: 2150, z: 2700, agl: 85 }, { x: 1500, z: 2050, agl: 55 },
        { x: 1500, z: 950, agl: 24 }, { x: 1330, z: -250, agl: 90 }, { x: 700, z: -1150, agl: 110 },
        { x: -150, z: -1250, agl: 130 }, { x: -1050, z: -650, agl: 130 }, { x: -1800, z: 550, agl: 120 },
        { x: -700, z: 1750, agl: 90 },
      ]));
    } else if (mission.id === 'ember-survey') {
      const points = [];
      for (let k = 0; k < 6; k += 1) {
        const a = THREE.MathUtils.degToRad(70 - k * 60);
        points.push({ x: VOLCANO.x + Math.sin(a) * 560, z: VOLCANO.z - Math.cos(a) * 560, agl: 80 });
      }
      rings.setCourse(courseOver(terrain, s, points), 'survey');
    } else if (mission.id === 'supply-drop') {
      run.cratesLeft = 3;
      effects.setFlares(DROP_ZONES);
    } else if (mission.id === 'wildfire') {
      wildfire.start(FIRE_SITES);
      effects.setFires(wildfire.fires);
      run.water = 1;
    }
    return {
      wind: windVector(mission.wind.from, mission.wind.speed),
      gustStrength: mission.gusts,
      fuelScale: mission.fuelScale ?? 1,
    };
  }

  function say(text, tone = 'info') {
    run.messages.push({ text, tone });
  }

  /** Where the ash plume is: above the crater, leaning downwind with height. */
  function ashExposure(position, wind) {
    if (mission?.id === 'wildfire') return wildfire.smokeExposure(position, wind) * 0.6;
    if (mission?.id !== 'ember-survey' && mission?.id !== 'free-flight') return 0;
    const top = terrain.heightAt(VOLCANO.x, VOLCANO.z) + 20;
    const rise = position.y - top;
    if (rise < -80) return 0;
    const lean = Math.max(0, rise) * 0.9;
    const dir = wind.clone().setY(0);
    if (dir.lengthSq() > 0) dir.normalize();
    const cx = VOLCANO.x + dir.x * lean;
    const cz = VOLCANO.z + dir.z * lean;
    const d = Math.hypot(position.x - cx, position.z - cz);
    return d < 260 + rise * 0.15 ? 1 : 0;
  }

  function update(dt, flight, readout, events, from, to) {
    if (!run || run.status !== 'flying') return run;
    run.elapsed += dt;
    const s = flight.state;

    if (rings.count > 0) {
      const pass = rings.check(from, to);
      if (pass) {
        run.rings += 1;
        const points = 100 + Math.round(pass.accuracy * 60);
        run.ringScore += points;
        effects.sparkle(pass.position);
        const grade = pass.accuracy > 0.72 ? 'CENTRED' : pass.accuracy > 0.35 ? 'CLEAN' : 'CLIPPED';
        say(`${mission.id === 'ember-survey' ? 'READING' : 'RING'} ${run.rings}/${rings.count} · ${grade} +${points}`, 'good');
        if (run.rings === rings.count) finish('success', mission.id === 'ember-survey' ? 'Survey complete' : 'Course complete');
      }
    }

    for (const event of events) {
      if (event.type === 'touchdown') {
        run.touchdown = event;
        if (event.surface === 'runway' || event.surface === 'strip') {
          const grade = gradeLanding(event);
          const medal = landingMedal(grade.points);
          const xwind = crosswindKnots(run.wind, event.field);
          run.card = {
            at: run.elapsed, hold: 8, medal, glyph: medal === 'none' ? '!' : '★',
            title: `${medal === 'none' ? grade.words.toUpperCase() : medal.toUpperCase()} LANDING`,
            stats: `${Math.round(grade.sink)} FPM · ${(event.centreline ?? 0).toFixed(1)} M OFF CL · XWIND ${Math.round(xwind)} KT`,
            note: `${grade.words} touchdown on ${event.field?.name ?? 'the strip'} · +${grade.points}`,
          };
        }
      }
      if (event.type === 'crash') {
        run.card = { at: run.elapsed, hold: 9, medal: 'crash', glyph: '✖', title: 'CRASHED', stats: `${event.reason.toUpperCase()} AT ${Math.round(event.speedKt)} KT`, note: 'Sortie lost · R to fly it again' };
        finish('fail', event.reason);
        return run;
      }
      if (event.type === 'engine-out') say(event.reason.toUpperCase(), 'bad');
      if (event.type === 'damage' && event.amount > 0.05) say(event.label.toUpperCase(), 'bad');
      if (event.type === 'stopped') {
        if (mission.id === 'mail-run' && event.field === PUFFIN) finish('success', 'Mail delivered to Puffin Rock');
        else if (mission.id === 'dusk-landing' && event.field === HALCYON && run.touchdown) finish('success', 'Down and stopped at Halcyon Field');
        else if (mission.id !== 'free-flight' && (s.engineOut || event.surface === 'ground') && run.elapsed > 5) finish('fail', 'Forced landing short of the goal');
      }
    }

    if (mission.id === 'supply-drop') {
      for (const crate of cargo.update(dt, run.wind)) scoreCrate(crate);
      if (run.cratesLeft === 0 && cargo.crates.every((c) => c.landed)) finish('success', 'All crates delivered');
    }
    if (mission.id === 'ember-survey') {
      run.ash = ashExposure(s.position, flight.env.wind);
      if (run.elapsed > 300) finish('fail', 'Out of time: the survey window closed');
    }
    if (mission.id === 'wildfire') updateWildfire(dt, flight);
    if (mission.id === 'ring-run' && run.elapsed > 420) finish('fail', 'Out of time');
    return run;
  }

  /** Scoop from the sea when skimming it, put fires out where the water lands, choke in the smoke. */
  function updateWildfire(dt, flight) {
    const s = flight.state;
    const overSea = terrain.heightAt(s.position.x, s.position.z) < -1;
    const skim = s.position.y - AIRCRAFT.gearHeight;
    const wasScooping = run.scooping;
    run.scooping = !s.onGround && overSea && skim > 0.15 && skim < 3.5 && s.airspeed > 22 && run.water < 1;
    if (run.scooping) {
      run.water = Math.min(1, run.water + 0.32 * dt);
      if (Math.random() < dt * 14) effects.spray(s.position);
      if (!wasScooping) say('TANK · SCOOPING', 'info');
      if (run.water >= 1) say('TANK · FULL 100%', 'good');
    }
    run.smoke = wildfire.smokeExposure(s.position, run.wind);
    run.ash = run.smoke > 0.15 ? 1 : 0;
    for (const fire of wildfire.update(dt, s.position, s.velocity)) {
      run.firesOut += 1;
      run.ringScore += 300;
      effects.sparkle(new THREE.Vector3(fire.x, fire.y + 10, fire.z));
      say(`${fire.name.toUpperCase()} · KNOCKED DOWN +300`, 'good');
    }
    if (run.firesOut >= FIRE_SITES.length) finish('success', 'Every fire is out');
    if (run.elapsed > 600) finish('fail', 'The fires got away: out of time');
  }

  /** Space: release whatever the sortie carries (a crate, or the water tank). */
  function releaseLoad(flight) {
    if (mission?.id === 'wildfire') {
      if (!run || run.status !== 'flying' || run.water < 0.05) return false;
      wildfire.release(flight.state.position, flight.state.velocity, run.water);
      say(`WATER AWAY · ${Math.round(run.water * 100)}% LOAD`, 'info');
      run.water = 0;
      return true;
    }
    return dropCrate(flight);
  }

  function dropCrate(flight) {
    if (!run || mission.id !== 'supply-drop' || run.cratesLeft <= 0 || run.status !== 'flying') return false;
    run.cratesLeft -= 1;
    const p = flight.state.position.clone();
    p.y -= 1.6;
    cargo.drop(p, flight.state.velocity);
    say(`CRATE AWAY  ·  ${run.cratesLeft} LEFT`, 'info');
    return true;
  }

  function scoreCrate(crate) {
    let best = null;
    for (const zone of DROP_ZONES) {
      const d = Math.hypot(crate.landing.x - zone.x, crate.landing.z - zone.z);
      if (!best || d < best.d) best = { zone, d };
    }
    const repeat = run.dropZonesDone.has(best.zone.id);
    let points = best.d < 12 ? 300 : best.d < 30 ? 220 : best.d < 60 ? 140 : best.d < 110 ? 60 : 0;
    if (repeat) points = Math.round(points / 3);
    if (points > 0) run.dropZonesDone.add(best.zone.id);
    run.crates.push({ zone: best.zone.name, distance: best.d, points });
    effects.dust(crate.landing, 'ground');
    const call = best.d < 12 ? 'BULLSEYE' : best.d < 30 ? 'ON TARGET' : best.d < 60 ? 'CLOSE' : 'WIDE';
    say(points > 0 ? `${best.zone.name.toUpperCase()} · ${call} ${Math.round(best.d)} M +${points}` : `MISSED BY ${Math.round(best.d)} M`, points > 150 ? 'good' : 'info');
  }

  function finish(status, reason) {
    run.status = status;
    run.reason = reason;
  }

  /** What the HUD shows: the objective line, progress, timer and the point to steer for. */
  function info(flight) {
    if (!mission || !run) return null;
    const s = flight.state;
    let objective = '';
    let progress = '';
    let target = null;
    let targetLabel = '';
    let impact = null;
    if (rings.count > 0) {
      const next = rings.next;
      objective = mission.id === 'ember-survey' ? 'Fly through the teal survey hoops' : 'Thread the gold rings in order';
      progress = `${run.rings} / ${rings.count}`;
      if (next) { target = next.centre; targetLabel = mission.id === 'ember-survey' ? `HOOP ${run.rings + 1}` : `RING ${run.rings + 1}`; }
    } else if (mission.id === 'mail-run') {
      const done = s.onGround && s.surface === 'strip';
      objective = done ? 'Stop on the strip' : 'Land Puffin Rock Strip, rwy 08';
      progress = `${(s.position.distanceTo(fieldPoint(PUFFIN, 0, 0)) / 1852).toFixed(1)} NM`;
      target = fieldPoint(PUFFIN, -PUFFIN.length / 2, 0, 0);
      targetLabel = 'PUFFIN RWY 08';
    } else if (mission.id === 'supply-drop') {
      objective = 'Drop crates on the orange smoke';
      progress = `${3 - run.cratesLeft} / 3 DROPPED`;
      let nearest = null;
      for (const zone of DROP_ZONES) {
        if (run.dropZonesDone.has(zone.id)) continue;
        const d = Math.hypot(s.position.x - zone.x, s.position.z - zone.z);
        if (!nearest || d < nearest.d) nearest = { zone, d };
      }
      if (nearest) { target = new THREE.Vector3(nearest.zone.x, nearest.zone.elevation ?? terrain.heightAt(nearest.zone.x, nearest.zone.z), nearest.zone.z); targetLabel = nearest.zone.name.toUpperCase(); }
      // Where a crate released right now would land: the HUD's drop marker.
      if (run.cratesLeft > 0 && !s.onGround) {
        const release = s.position.clone();
        release.y -= 1.6;
        const landing = predictLanding(terrain, release, s.velocity, run.wind);
        if (landing) impact = landing.point;
      }
    } else if (mission.id === 'wildfire') {
      objective = run.water > 0.05 ? 'Drop the water on the flames' : 'Skim the bay to scoop water';
      progress = `${run.firesOut} / ${FIRE_SITES.length} OUT`;
      let nearest = null;
      for (const fire of wildfire.fires) {
        if (fire.out) continue;
        const d = Math.hypot(s.position.x - fire.x, s.position.z - fire.z);
        if (!nearest || d < nearest.d) nearest = { fire, d };
      }
      if (nearest) { target = new THREE.Vector3(nearest.fire.x, nearest.fire.y, nearest.fire.z); targetLabel = nearest.fire.name.toUpperCase(); }
      if (run.water > 0.05 && !s.onGround) impact = wildfire.predictSplash(s.position, s.velocity);
    } else if (mission.id === 'dusk-landing') {
      objective = 'Land runway 36 and stop';
      progress = `${(s.position.distanceTo(fieldPoint(HALCYON, -HALCYON.length / 2, 0)) / 1852).toFixed(1)} NM`;
      target = fieldPoint(HALCYON, -HALCYON.length / 2, 0, 0);
      targetLabel = 'RWY 36';
    } else {
      objective = 'Explore the islands';
      progress = '';
    }
    const score = run.ringScore + run.crates.reduce((sum, c) => sum + c.points, 0) + (run.touchdown && run.card?.medal !== 'crash' ? gradeLanding(run.touchdown).points : 0);
    return { title: mission.title, objective, progress, target, targetLabel, elapsed: run.elapsed, ash: run.ash > 0, smoke: mission.id === 'wildfire' && run.ash > 0, cratesLeft: run.cratesLeft, water: mission.id === 'wildfire' ? run.water : null, scooping: run.scooping, messages: run.messages, card: run.card, score, impact, impactLabel: mission.id === 'wildfire' ? 'WATER' : 'CRATE' };
  }

  /** Score the finished sortie, store a best and return the debrief. */
  function debrief(flight) {
    const s = flight.state;
    const fuelLeft = s.fuel / 190;
    const stats = [];
    let score = 0;
    if (run.status === 'success') {
      if (mission.id === 'ring-run' || mission.id === 'ember-survey') {
        const timeBonus = Math.max(0, Math.round((mission.id === 'ring-run' ? 330 : 260) - run.elapsed) * 4);
        score = run.ringScore + timeBonus + Math.round(s.engine * 200);
        stats.push(['Gates', `${run.rings} / ${rings.count}`], ['Gate points', run.ringScore], ['Time', formatTime(run.elapsed)], ['Time bonus', timeBonus], ['Engine', `${Math.round(s.engine * 100)}%`]);
      } else if (mission.id === 'mail-run' || mission.id === 'dusk-landing') {
        const grade = gradeLanding(run.touchdown);
        const fuelPoints = mission.id === 'mail-run' ? Math.round(fuelLeft * 900) : 0;
        score = grade.points + fuelPoints + Math.round(s.airframe * 150);
        stats.push(['Touchdown', `${Math.round(grade.sink)} fpm · ${grade.words}`], ['Centreline', `${(run.touchdown?.centreline ?? 0).toFixed(1)} m`], ['Landing points', grade.points]);
        if (fuelPoints) stats.push(['Fuel left', `${(s.fuel * UNITS.GAL).toFixed(1)} gal (+${fuelPoints})`]);
        stats.push(['Airframe', `${Math.round(s.airframe * 100)}%`], ['Time', formatTime(run.elapsed)]);
      } else if (mission.id === 'wildfire') {
        const timeBonus = Math.max(0, Math.round(420 - run.elapsed) * 2);
        score = run.ringScore + timeBonus + Math.round(s.engine * 300);
        stats.push(['Fires out', `${run.firesOut} / ${FIRE_SITES.length}`], ['Fire points', run.ringScore], ['Time', formatTime(run.elapsed)], ['Time bonus', timeBonus], ['Engine', `${Math.round(s.engine * 100)}%`]);
      } else if (mission.id === 'supply-drop') {
        score = run.crates.reduce((sum, c) => sum + c.points, 0) + Math.round(s.airframe * 100);
        run.crates.forEach((c, i) => stats.push([`Crate ${i + 1}`, `${c.zone} · ${Math.round(c.distance)} m (+${c.points})`]));
        stats.push(['Time', formatTime(run.elapsed)]);
      }
    } else {
      stats.push(['Cause', run.reason], ['Time aloft', formatTime(run.elapsed)]);
      if (rings.count) stats.push(['Gates', `${run.rings} / ${rings.count}`]);
    }
    const medal = run.status === 'success' ? medalFor(mission, score) : 'none';
    const best = loadBest();
    const previous = best[mission.id]?.score ?? 0;
    if (run.status === 'success' && score > previous) {
      best[mission.id] = { score, medal };
      saveBest(best);
    }
    stats.push(['Score', score]);
    return { success: run.status === 'success', reason: run.reason, score, medal, stats, mission, record: run.status === 'success' && score > previous };
  }

  return {
    start, update, info, debrief, dropCrate, releaseLoad, ashExposure,
    get mission() { return mission; },
    get run() { return run; },
  };
}

/** The medal a landing's points earn on the touchdown card. */
export function landingMedal(points) {
  return points >= 600 ? 'gold' : points >= 450 ? 'silver' : points >= 300 ? 'bronze' : 'none';
}

/** Crosswind component across a runway, in knots. */
export function crosswindKnots(wind, field) {
  if (!field) return 0;
  const h = THREE.MathUtils.degToRad(field.heading);
  return Math.abs(wind.x * Math.cos(h) + wind.z * Math.sin(h)) * UNITS.KT;
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
