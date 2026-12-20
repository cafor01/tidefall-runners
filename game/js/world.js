// world.js — the storm-run world: terrain heightfield, water, beacon rings, wave walls, debris,
// buoys, mangroves, islands and a lighthouse. Everything is generated from a seeded RNG so demo
// scenes are deterministic; obstacles live in a sliding window ahead of the aircraft.

import { mulberry32 } from './rng.js';

export class World {
  constructor(mission, seed) {
    this.mission = mission;
    this.rng = mulberry32(seed);
    this.time = 0;
    this.tideLevel = 0; // metres above normal waterline
    this.rings = [];      // {x, y, z, radius, passed}
    this.obstacles = [];  // {kind, x, y, z, r, h, phase}
    this.islands = [];    // silhouettes on the horizon
    this.lighthouse = null;
    this.nextRingIndex = 0;
    this.frontierZ = 0;   // furthest generated distance along +z
    this.generateAhead(0, 900);
  }

  /** Terrain height at (x, z): coastal channel with rising banks either side. */
  height(x, z) {
    const bank = Math.abs(x) - 60;
    if (bank <= 0) return 0;
    const n = Math.sin(z * 0.013 + x * 0.021) * 0.5 + Math.sin(z * 0.037) * 0.3 + Math.sin(x * 0.09) * 0.2;
    return Math.min(40, bank * 0.28 + n * 3);
  }

  generateAhead(fromZ, toZ) {
    while (this.frontierZ < toZ) {
      const z = this.frontierZ + 120 + this.rng() * 160;
      const roll = this.rng();
      const kinds = this.mission.obstacles;
      let kind;
      if (roll < 0.45) kind = 'buoy';
      else if (roll < 0.7) kind = 'debris';
      else if (roll < 0.88 && kinds.includes('mangrove')) kind = 'mangrove';
      else if (kinds.includes('wave')) kind = 'wave';
      else kind = 'buoy';
      const lane = (this.rng() * 2 - 1) * 55;
      const r = kind === 'wave' ? 14 : kind === 'mangrove' ? 6 : kind === 'debris' ? 3.5 : 2.2;
      this.obstacles.push({
        kind, x: lane, y: 0, z, r,
        h: kind === 'wave' ? 9 : kind === 'mangrove' ? 14 : kind === 'debris' ? 2.5 : 3,
        phase: this.rng() * Math.PI * 2,
      });
      // beacon ring roughly every other obstacle
      if (this.rng() < 0.55) {
        this.rings.push({ x: lane * 0.4, y: 8 + this.rng() * 14, z: z + 40, radius: 7, passed: false });
      }
      this.frontierZ = z;
    }
    // horizon islands: layered silhouettes of varied size and height
    if (this.islands.length < 18) {
      for (let i = 0; i < 4; i++) {
        this.islands.push({
          x: (this.rng() * 2 - 1) * 900,
          z: 500 + this.rng() * 900,
          w: 160 + this.rng() * 320,
          h: 45 + this.rng() * 130,
          layer: this.rng(),
        });
      }
    }
    if (!this.lighthouse) {
      this.lighthouse = { x: -180, z: 320, h: 46 };
    }
  }

  /** Advance tide level over the mission cycle; returns true when the runway floods (cycle complete). */
  updateTide(dt, period) {
    this.time += dt;
    const phase = (this.time % period) / period;
    this.tideLevel = phase * 6.5; // rises to ~6.5 m by end of cycle
    return this.time >= period;
  }

  /** Cull objects far behind the aircraft; keep frontier moving forward. */
  cullBehind(z) {
    const cut = z - 120;
    this.obstacles = this.obstacles.filter((o) => o.z > cut);
    this.rings = this.rings.filter((r) => r.z > cut);
    this.islands = this.islands.filter((i) => i.z > cut - 400 || i.z < 1200);
  }

  /** Next unpassed ring ahead of z, or null. */
  nextRing(z) {
    for (const r of this.rings) if (!r.passed && r.z > z - 5) return r;
    return null;
  }
}