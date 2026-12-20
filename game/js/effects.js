// effects.js — particle systems: float spray, splash, sparks, rain streaks, speed lines, engine wake.

export class Effects {
  constructor() {
    this.spray = [];   // water droplets kicked up by floats
    this.sparks = [];  // collision debris
    this.rain = [];    // windshield / screen rain streaks
    this.wake = [];    // engine wake trail points
  }

  emitSpray(x, y, z, count, power) {
    for (let i = 0; i < count; i++) {
      this.spray.push({
        x, y, z,
        vx: (Math.random() - 0.5) * power * 2,
        vy: Math.random() * power * 1.4 + 1,
        vz: (Math.random() - 0.5) * power * 2,
        life: 0.5 + Math.random() * 0.7,
        size: 0.15 + Math.random() * 0.35,
      });
    }
  }

  emitSparks(x, y, z, count) {
    for (let i = 0; i < count; i++) {
      this.sparks.push({
        x, y, z,
        vx: (Math.random() - 0.5) * 8, vy: Math.random() * 6, vz: (Math.random() - 0.5) * 8,
        life: 0.4 + Math.random() * 0.5,
      });
    }
  }

  addWake(x, y, z) { this.wake.push({ x, y, z, life: 1.6 }); if (this.wake.length > 90) this.wake.shift(); }

  step(dt) {
    const decay = (p) => { p.life -= dt; };
    for (const p of this.spray) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= 9.8 * dt; decay(p); }
    for (const p of this.sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= 9.8 * dt; decay(p); }
    for (const w of this.wake) decay(w);
    this.spray = this.spray.filter((p) => p.life > 0 && p.y > -1);
    this.sparks = this.sparks.filter((p) => p.life > 0);
    this.wake = this.wake.filter((w) => w.life > 0);
  }
}