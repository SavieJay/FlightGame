// Every tuning number of Halcyon Isles in one place: the world's layout, the aircraft's
// aerodynamics and the unit conversions the instruments use. World axes: x east, y up, z south,
// so a heading of 0 degrees (north) points down -z.

export const WORLD = {
  size: 13000,          // metres, square, centred on the origin
  cells: 300,           // terrain grid cells per side
  seed: 20261126,
  seaFloor: -150,
};

export const UNITS = {
  FT: 3.28084,          // metres -> feet
  KT: 1.943844,         // metres per second -> knots
  FPM: 196.8504,        // metres per second -> feet per minute
  GAL: 0.264172,        // litres -> US gallons
};

export const PHYSICS = {
  step: 1 / 120,
  gravity: 9.81,
  airDensity: 1.225,
};

/** The Halcyon HX-2 "Tern": a high-wing, fixed-gear utility plane. */
export const AIRCRAFT = {
  name: 'HX-2 Tern',
  registration: 'HX-27',
  mass: 1100,             // kg, loaded
  wingArea: 16,           // m^2
  cl0: 0.25,
  clAlpha: 5.0,           // per radian
  stallAlpha: 0.27,       // radians (~15.5 degrees)
  cd0: 0.03,
  inducedK: 0.05,
  sideForce: 0.9,
  maxThrust: 3700,        // N, static
  propVmax: 96,           // m/s where the propeller stops pulling
  flapLift: [0, 0.32, 0.62],
  flapDrag: [0, 0.014, 0.04],
  flapNames: ['UP', '15°', '30°'],
  fuelCapacity: 190,      // litres
  fuelBurnFull: 0.5,      // litres per second at full throttle (a game-scale burn)
  fuelBurnIdle: 0.04,
  gearHeight: 1.42,       // metres from the centre of gravity to the bottom of the wheels
  vne: 84,                // m/s, never exceed (~163 kt)
  maxPitchRate: 1.05,     // rad/s at full elevator
  maxRollRate: 2.1,
  maxYawRate: 0.5,
  maxLoad: 4.6,           // g before the airframe takes damage
};

/** Runways: centre (x, z), true heading of the first-named direction, length and width in metres. */
export const AIRFIELDS = [
  {
    id: 'halcyon', name: 'Halcyon Field', kind: 'paved',
    x: 1500, z: 950, heading: 0, length: 1150, width: 30, elevation: 12,
    idents: ['36', '18'],
  },
  {
    id: 'puffin', name: 'Puffin Rock Strip', kind: 'grass',
    x: 4550, z: -1700, heading: 75, length: 640, width: 26, elevation: 26,
    idents: ['08', '26'],
  },
];

export const VOLCANO = { name: 'Mount Ember', x: -1500, z: -2100, height: 1120, radius: 1900, crater: 240 };

/** Clearings where supply crates are dropped. */
export const DROP_ZONES = [
  { id: 'camp', name: 'Ranger Camp', x: -2650, z: 300, radius: 55 },
  { id: 'hut', name: 'Ridge Hut', x: -900, z: -300, radius: 55 },
  { id: 'farm', name: 'Terrace Farm', x: 300, z: -1500, radius: 55 },
];

export const VILLAGE = { name: 'Gullhaven', x: -500, z: 2350, radius: 340 };
export const LIGHTHOUSE = { x: 3150, z: 2050 };

export const CAMERA = {
  fov: 62,
  near: 0.5,
  far: 42000,
  chaseDistance: 19,
  chaseHeight: 5.2,
};

export const COLORS = {
  sand: 0xe6d49a,
  wetSand: 0xc9b47c,
  grass: 0x6aa84f,
  grassDark: 0x4b8a3c,
  meadow: 0xb3b85e,
  forest: 0x2f6b34,
  rock: 0x8c8070,
  rockDark: 0x6b6158,
  snow: 0xf3f6f8,
  ash: 0x4a4140,
  lava: 0xff5a1a,
  seabed: 0x3fae9f,
  seabedDeep: 0x1f5d78,
};

export const STORAGE_KEY = 'halcyon-isles-best-v1';
