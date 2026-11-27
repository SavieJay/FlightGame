# Halcyon Isles — Bush Pilot Air Service

An original flight game for the desktop browser: fly the HX-2 Tern, a strut-braced bush plane,
around a volcanic archipelago on six sorties with different goals. It is plain static files in
`game/` (ES modules plus a vendored three.js build) and makes no network request.

## Missions

| Sortie | Goal |
| --- | --- |
| Coastal Ring Run | Thread ten gold rings past Halcyon Field and round Mount Ember, against the clock |
| Mail to Puffin Rock | Take off from runway 36 and land on a 640 m grass strip with 40% fuel |
| Supply Drop: Ember Ridge | Release three parachute crates onto the marked clearings (orange smoke) |
| Wildfire Run | Skim the bay to scoop water, then drop it on five forest fires; smoke chokes the engine |
| Ember Survey | Fly six survey hoops on the crater rim; the ash plume damages the engine |
| Dusk Crosswind Landing | Land on runway 36 in a gusting crosswind, following the PAPI and approach lights |
| Free Flight | Explore with full tanks |

Fuel burns with throttle, the engine and airframe take damage (hard landings, overspeed, over-g,
ash), and touchdowns are graded on sink rate, centreline and touchdown zone. Best scores and
medals are kept in the browser.

## Controls

W/S pitch · A/D roll · Q/E rudder · Shift/Z, mouse wheel or 1–0 throttle · F/V flaps ·
B brakes · Space drop crate or water · C camera (chase, cockpit, flyby) · click for mouse yoke ·
right-drag to look · T smoke · P pause · M mute · I invert pitch.

## Run it

```sh
node serve.ts            # then open http://localhost:8080
```

Hand-in (writes `game/`, `screenshots/` and `dossier.json` to `$MAKEFUN_OUTPUT_DIR`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are real renders taken with `node tools/shoot.mjs screenshots cover:1-coastal-ring-run.jpg cockpit:2-dusk-landing-cockpit.jpg wildfire:3-wildfire-water-drop.jpg drop:4-supply-drop-bullseye.jpg`,
which opens `game/index.html?shot=<scene>` in headless Chromium.

## Layout

- `game/src/` — one job per file: `terrain.js`, `sky.js`, `water.js`, `airfield.js`, `scenery.js`,
  `aircraft-model.js`, `flight-model.js`, `controls.js`, `camera-rig.js`, `cockpit.js`,
  `instruments.js`, `hud.js`, `missions.js`, `rings.js`, `cargo.js`, `wildfire.js`, `effects.js`, `audio.js`,
  `menu.js`, `shots.js`, `game.js`, `main.js`.
- `game/vendor/three.module.min.js` — three.js r170 (MIT).
- `main.ts` — the hand-in program; `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
