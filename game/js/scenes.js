// scenes.js — deterministic demo/screenshot poses driven by URL params:
//   ?scene=cover|cockpit|landing|map&seed=N  (auto-cruise, preset camera/pose/particles)
// Without params the game starts at the title screen.

import { mulberry32 } from './rng.js';

export function parseSceneParams(url) {
  const q = new URLSearchParams(url.search);
  const scene = q.get('scene');
  const seed = parseInt(q.get('seed') || '12345', 10);
  return { scene: scene || null, seed: Number.isFinite(seed) ? seed : 12345 };
}

/**
 * Put a fresh game state into a fixed-seed auto-cruise pose for screenshots.
 * Returns { missionIndex, aircraftIndex, cameraMode, seed, ... }.
 */
export function setupScene(scene, seed, missions, aircraftList) {
  const rng = mulberry32(seed);
  switch (scene) {
    case 'cover':
      return {
        missionIndex: 0, aircraftIndex: 1, cameraMode: 'chase', seed,
        pos: { x: 0, y: 7, z: 60 }, yaw: 0, pitch: 0.02, roll: -0.12, speedKmh: 320, throttle: 1.0,
        ringsAhead: 3, sprayPower: 2.2, tideFrac: 0.55,
      };

    case 'cockpit':
      return {
        missionIndex: 3, aircraftIndex: 1, cameraMode: 'cockpit', seed,
        pos: { x: 0, y: 9, z: 80 }, yaw: 0, pitch: 0.05, roll: 0.18, speedKmh: 240, throttle: 0.85,
        ringsAhead: 3, tideFrac: 0.8, rain: true,
      };
    case 'landing':
      return {
        missionIndex: 1, aircraftIndex: 2, cameraMode: 'side', seed,
        pos: { x: 0, y: 1.6, z: 120 }, yaw: 0, pitch: 0.04, roll: 0, speedKmh: 120, throttle: 0.2,
        fanSpray: true, dock: true, tideFrac: 0.7,
      };
    case 'map':
      return {
        missionIndex: 4, aircraftIndex: 0, cameraMode: 'map', seed,
        pos: { x: 0, y: 12, z: 140 }, yaw: 0, pitch: 0.55, roll: 0, speedKmh: 140, throttle: 0.35,
        markers: true, tideFrac: 0.45,
      };
    default:
      return null;
  }
}

/** Place beacon rings along +z ahead of the aircraft for cover/cockpit shots. */
export function seedRingsForScene(world, count, startZ, rng, opts = {}) {
  const { firstDz = 26, firstY = 5.0, firstR = 11.0, step = 80, restY = 8.5, restR = 7 } = opts;
  // first ring centred on the flight path so it frames the aircraft, the rest recede ahead
  for (let i = 0; i < count; i++) {
    world.rings.push({
      x: i === 0 ? 0 : (rng() * 2 - 1) * 14,
      y: i === 0 ? firstY : restY + rng() * 4,
      z: startZ + (i === 0 ? firstDz : firstDz + i * step),
      radius: i === 0 ? firstR : restR, passed: false,
    });
  }
}

/** Map-view scenery: island landmasses flanking a channel (sand rim + green interior handled in render). */
export function seedMapScenery(world, rng) {
  for (const sign of [-1, -1, 1, 1]) {
    const n = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < n; i++) {
      world.islands.push({
        x: sign * (55 + rng() * 45),
        z: 150 + rng() * 110,
        w: 150 + rng() * 150,
        h: 90 + rng() * 90,
        layer: rng(),
        mapLand: true,
      });
    }
  }
}

/** Dashed route line through ring markers for the map view. */
export function drawRouteLine(ctx, camera, W, H, points) {
  if (points.length < 2) return;
  ctx.save();
  ctx.setLineDash([10, 8]);
  ctx.strokeStyle = 'rgba(255,210,127,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  let started = false;
  for (const pt of points) {
    const p = projectSimple(camera, pt.x, pt.y ?? 6, pt.z, W, H);
    if (!p) continue;
    if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  ctx.restore();
}

// local projection helper mirroring render.js's projectSimple (kept tiny to avoid a circular import)
function projectSimple(cam, wx, wy, wz, W, H) {
  if (!cam) return null;
  let dx = wx - cam.pos.x, dy = wy - cam.pos.y, dz = wz - cam.pos.z;
  const cy = Math.cos(-cam.yaw), sy = Math.sin(-cam.yaw);
  const rx = dx * cy - dz * sy;
  const rz = dx * sy + dz * cy;
  const cp = Math.cos(-cam.pitch), sp = Math.sin(-cam.pitch);
  const ry = dy * cp - rz * sp;
  const rz2 = dy * sp + rz * cp;
  if (rz2 <= 0.1) return null;
  const f = cam.focal / rz2;
  return { x: rx * f + W / 2, y: -ry * f + H / 2 };
}
