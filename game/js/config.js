// config.js — data tables: missions, aircraft, palettes, scoring. Everything is table-driven;
// the game logic reads these and never hard-codes a mission or an aircraft branch.

/** Weather presets drive sky palette, rain density, fog and visibility. */
export const WEATHER = {
  clear: { rain: 0, fog: 0, cloud: 0.15, wind: 0.2 },
  rain: { rain: 0.6, fog: 0.1, cloud: 0.4, wind: 0.5 },
  fog: { rain: 0.1, fog: 0.7, cloud: 0.3, wind: 0.3 },
  storm: { rain: 1.0, fog: 0.35, cloud: 0.85, wind: 1.0 },
  night: { rain: 0.25, fog: 0.2, cloud: 0.25, wind: 0.4 },
};

/** Sky gradient per mission (top -> horizon), plus accent colours for water and light. */
export const PALETTES = {
  dusk: { top: '#2a4a7d', mid: '#5a7fad', horizon: '#ff9c52', glow: '#ffd27f', water: '#2a6090', foam: '#bfe8f5', sun: '#ffb347' },
  teal: { top: '#2b5a7a', mid: '#4a8aaa', horizon: '#ffb347', glow: '#ffe0a3', water: '#2a6a83', foam: '#cfeef5', sun: '#ffc95e' },
  mangrove: { top: '#2d5b44', mid: '#4d8a64', horizon: '#8ed860', glow: '#c9f08a', water: '#2a686a', foam: '#dfeee9', sun: '#a8e063' },
  storm: { top: '#2a3454', mid: '#4a687f', horizon: '#7aa8c8', glow: '#afcfdf', water: '#2a527a', foam: '#dff3f5', sun: '#9fc8e9' },
  night: { top: '#1a2848', mid: '#2d4a68', horizon: '#4a6a8a', glow: '#6d8aaa', water: '#1a3850', foam: '#9fc8e9', sun: '#dfe8ff' },
  crimson: { top: '#3a2a4e', mid: '#6a3d6f', horizon: '#ff7e82', glow: '#ffb0a3', water: '#4a3260', foam: '#f2c8d9', sun: '#ff8c66' },
};

/** Six missions: weather, tide period, obstacle mix, ring count, cargo weight, unlock order. */
export const MISSIONS = [
  { id: 'calm-harbor', name: 'Calm Harbor', weather: 'clear', palette: 'dusk', tidePeriod: 90, rings: 6, obstacles: ['buoy'], cargoKg: 120, deliveries: 2, stars: 1 },
  { id: 'rising-tide', name: 'Rising Tide', weather: 'rain', palette: 'teal', tidePeriod: 75, rings: 8, obstacles: ['buoy', 'debris'], cargoKg: 260, deliveries: 2, stars: 1 },
  { id: 'mangrove-maze', name: 'Mangrove Maze', weather: 'fog', palette: 'mangrove', tidePeriod: 60, rings: 10, obstacles: ['mangrove', 'buoy'], cargoKg: 400, deliveries: 3, stars: 2 },
  { id: 'storm-front', name: 'Storm Front', weather: 'storm', palette: 'storm', tidePeriod: 50, rings: 12, obstacles: ['buoy', 'debris', 'wave'], cargoKg: 600, deliveries: 3, stars: 2 },
  { id: 'night-run', name: 'Night Run', weather: 'night', palette: 'night', tidePeriod: 45, rings: 14, obstacles: ['buoy', 'debris', 'wave'], cargoKg: 800, deliveries: 3, stars: 3 },
  { id: 'leviathan-haul', name: 'Leviathan Haul', weather: 'storm', palette: 'crimson', tidePeriod: 40, rings: 16, obstacles: ['buoy', 'debris', 'wave', 'mangrove'], cargoKg: 1200, deliveries: 4, stars: 3 },
];

/** Three aircraft: mass scales turn rate and braking; paint stripes give each a distinct look. */
export const AIRCRAFT = [
  { id: 'gullwing', name: 'Gullwing Scout', mass: 1.0, turnRate: 3.2, brake: 1.0, maxSpeed: 300, minSpeed: 90, accel: 55, body: '#e8ecf2', stripe: '#d94f3d', float: '#c9d2dd', trim: '#3a4a5e' },
  { id: 'stormrunner', name: 'Stormrunner II', mass: 1.8, turnRate: 2.4, brake: 0.8, maxSpeed: 320, minSpeed: 95, accel: 48, body: '#5d8abe', stripe: '#ff8c42', float: '#4d7aae', trim: '#ff8c42' },
  { id: 'leviathan', name: 'Leviathan Cargo', mass: 3.0, turnRate: 1.6, brake: 0.6, maxSpeed: 260, minSpeed: 100, accel: 40, body: '#8a92a0', stripe: '#ffd23f', float: '#6a727e', trim: '#ffd23f' },
];

export const SCORING = {
  ring: 100, delivery: 500, timeLeft: 5, damage: -50,
  stallKmh: 95, hullMax: 100, fuelMax: 100,
  sprayAltitude: 10, // metres: below this, floats skim water and throw spray
};

export const TIDE = { cycleStart: 90, warningAt: 15 };