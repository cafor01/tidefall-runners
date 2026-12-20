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
        pos: { x: 0, y: 7, z: 60 }, yaw: 0, pitch: 0.02, roll: -0.12, speedKmh: 210, throttle: 0.7,
        ringsAhead: 3, sprayPower: 2.2, tideFrac: 0.55,
      };
    case 'cockpit':
      return {
        missionIndex: 3, aircraftIndex: 1, cameraMode: 'cockpit', seed,
        pos: { x: 0, y: 9, z: 80 }, yaw: 0, pitch: 0.05, roll: 0.18, speedKmh: 240, throttle: 0.85,
        waveAhead: true, tideFrac: 0.8, rain: true,
      };
    case 'landing':
      return {
        missionIndex: 1, aircraftIndex: 2, cameraMode: 'side', seed,
        pos: { x: 0, y: 2.2, z: 120 }, yaw: 0, pitch: 0.04, roll: 0, speedKmh: 120, throttle: 0.2,
        fanSpray: true, dock: true, tideFrac: 0.7,
      };
    case 'map':
      return {
        missionIndex: 4, aircraftIndex: 0, cameraMode: 'map', seed,
        pos: { x: 0, y: 12, z: 140 }, yaw: 0, pitch: 0.05, roll: 0, speedKmh: 180, throttle: 0.6,
        markers: true, tideFrac: 0.45,
      };
    default:
      return null;
  }
}

/** Place beacon rings along +z ahead of the aircraft for cover/cockpit shots. */
export function seedRingsForScene(world, count, startZ, rng) {
  for (let i = 0; i < count; i++) {
    world.rings.push({
      x: (rng() * 2 - 1) * 18,
      y: 7 + rng() * 12,
      z: startZ + 90 + i * 130,
      radius: 7, passed: false,
    });
  }
}