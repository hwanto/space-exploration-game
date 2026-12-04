// KESTREL Deep Survey — tuning constants and the content tables for the Rook System.
// One job: every number and every line of fiction the game uses lives here, so balancing
// the game means editing this file and nothing else.
export const STEP = 1 / 60;
export const SYSTEM_RADIUS = 2600;
export const DAY_SECONDS = 20;
export const MISSION_DAYS = 30;
export const SURVEYS_TO_WIN = 5;
export const SCAN_SECONDS = 2.5;
export const SCAN_RANGE = 240;
export const COMET_SCAN_RANGE = 170;
export const SHIP_RADIUS = 11;
export const FUEL_MAX = 100;
export const HULL_MAX = 100;
export const FUEL_START = 100;
export const THRUST_ACCEL = 150;
export const MAX_SPEED = 280;
export const DRAG = 0.35;
export const BURN_PER_SEC = 2.0;
export const COLLISION_DAMAGE = 12;
export const INVULN_SECONDS = 1.0;
export const ASTEROID_COUNT = 26;
export const COMET_BONUS = 25;
export const GATE_RADIUS = 90;
export const DOCK_RADIUS = 80;
export const DOCK_MAX_SPEED = 45;

export const SYSTEM_NAME = 'the Rook System';
export const SHIP_NAME = 'Kestrel';

// One entry per world: orbit, look, survey value and what the scan finds. Data values grow
// with distance from the star, so the map rewards going further.
export const WORLDS = [
  {
    id: 'cinder', name: 'CINDER', kind: 'rock', orbit: 430, radius: 26, data: 10,
    color: '#c96a3b', dark: '#7a3a1e', accent: '#ffb37a',
    blurb: 'Basalt plains under a white-hot sky. Old lava tubes here could shelter a crew.',
  },
  {
    id: 'pelagic', name: 'PELAGIC', kind: 'ocean', orbit: 700, radius: 34, data: 12,
    color: '#2e7fc2', dark: '#123f66', accent: '#7fd4ff',
    blurb: 'A world-wide ocean. Microbial mats bloom in the shallows — the first life in the Rook System.',
  },
  {
    id: 'thistle', name: 'THISTLE', kind: 'verdant', orbit: 980, radius: 30, data: 15,
    color: '#4fae5a', dark: '#1f5c2a', accent: '#b8f5a0',
    blurb: 'Thistle forests breathe oxygen into a thin sky. Pollen drifts like snow.',
  },
  {
    id: 'goliath', name: 'GOLIATH', kind: 'gas', orbit: 1260, radius: 58, data: 18,
    color: '#d8a35c', dark: '#8a5f2a', accent: '#ffe1a8',
    blurb: 'Hydrogen skies, lightning the size of continents. Scoop tanks full — fuel restored.',
    fuelGift: 35,
  },
  {
    id: 'frostbite', name: 'FROSTBITE', kind: 'ice', orbit: 1540, radius: 28, data: 22,
    color: '#a8d4e6', dark: '#4a7d99', accent: '#ffffff',
    blurb: 'Methane glaciers over a black sea. Something warm moves beneath the ice.',
  },
  {
    id: 'meridian', name: 'WRECK OF THE MERIDIAN', kind: 'derelict', orbit: 1800, radius: 16, data: 25,
    color: '#9aa3ad', dark: '#4c545e', accent: '#ffd76a',
    blurb: 'The lost survey ship Meridian, adrift for forty years. Her tanks still hold fuel.',
    fuelGift: 20,
  },
  {
    id: 'hollow', name: 'THE HOLLOW', kind: 'anomaly', orbit: 2060, radius: 20, data: 30,
    color: '#b06ae0', dark: '#4a2472', accent: '#e0aaff',
    blurb: 'A pulsar remnant that should not exist. Its pulse shoves the Kestrel sideways.',
    flare: true,
  },
  {
    id: 'farwatch', name: 'FARWATCH', kind: 'dwarf', orbit: 2330, radius: 22, data: 40,
    color: '#8d94a3', dark: '#3d4250', accent: '#e8ecf5',
    blurb: 'The farthest rock. A beacon, dead for centuries, still blinking its name.',
  },
];

export const STATION = { name: 'WAYSTATION K-9', orbit: 560, radius: 18 };
export const GATE = { name: 'JUMP GATE', orbit: 2470, radius: 34 };
export const COMET = { name: 'COMET ILYA', radius: 12 };
