// aircraft.js — flight model: throttle with inertia, banked coordinated turns, stall below 95 km/h,
// mass-scaled handling, hull damage and ground/water-effect spray.

import { SCORING } from './config.js';

export class Aircraft {
  constructor(spec) {
    this.spec = spec;
    this.pos = { x: 0, y: 12, z: 0 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0;
    this.pitch = 0;
    this.roll = 0;
    this.throttle = 0.35;
    this.targetThrottle = 0.35;
    this.speedKmh = 140;
    this.hull = SCORING.hullMax;
    this.fuel = SCORING.fuelMax;
    this.stallTimer = 0;
    this.flaps = 0; // 0..1 airbrake / water brake
    this.onGround = false;
    this.damageFlash = 0;
  }

  /** One physics step. axes: {pitch, roll} in [-1,1]; dt seconds. */
  step(axes, dt, windX) {
    const s = this.spec;
    const mass = s.mass;
    // throttle ramps toward target with inertia (heavier craft spools slower)
    const spool = 0.6 + 0.8 / mass;
    this.throttle += (this.targetThrottle - this.throttle) * Math.min(1, dt * spool);
    const thrust = this.throttle * s.accel * 1.6;
    // heading turn: banked coordination — roll drives yaw rate, scaled by mass
    const turnRate = axes.roll * s.turnRate * (0.75 + 0.25 / mass);
    this.yaw += turnRate * dt;
    // pitch: nose up/down, but stalls drop the nose
    this.pitch += axes.pitch * (1.1 / mass) * dt;
    if (this.speedKmh < SCORING.stallKmh) {
      this.stallTimer += dt;
      this.pitch -= 0.9 * dt * (1 - this.speedKmh / SCORING.stallKmh);
    } else this.stallTimer = 0;
    this.pitch = clamp(this.pitch, -0.6, 0.6);
    // bank follows turn input, eased
    this.roll += (axes.roll * 0.9 - this.roll) * Math.min(1, dt * 4);

    // speed: thrust vs drag; flaps add drag; altitude adds a little lift-assist
    const drag = 0.0016 * this.speedKmh * this.speedKmh * (1 + this.flaps * 2.2);
    const accel = thrust - drag;
    this.speedKmh = clamp(this.speedKmh + accel * dt, 0, s.maxSpeed);
    const v = this.speedKmh / 3.6; // m/s
    // velocity along heading, plus vertical component from pitch
    this.vel.x = Math.sin(this.yaw) * v + windX;
    this.vel.z = Math.cos(this.yaw) * v;
    this.vel.y = Math.sin(this.pitch) * v;
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    this.pos.z += this.vel.z * dt;
    return this.speedKmh;
  }

  setTarget(throttle) { this.targetThrottle = clamp(throttle, 0, 1); }
  hit(damage) { this.hull = Math.max(0, this.hull - damage); this.damageFlash = 1; }
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }