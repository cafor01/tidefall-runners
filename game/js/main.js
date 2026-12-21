// main.js — game loop, state machine (title -> flight -> pause/result), scoring, tide cycle,
// collisions, deliveries, camera modes, demo-scene setup from URL params.

import { MISSIONS, AIRCRAFT, WEATHER, PALETTES, SCORING } from './config.js';
import { Input } from './input.js';
import { Camera } from './camera.js';
import { World } from './world.js';
import { Aircraft } from './aircraft.js';
import { Effects } from './effects.js';
import { Renderer } from './render.js';
import { Hud } from './hud.js';
import { Audio } from './audio.js';
import { Screens } from './screens.js';
import { parseSceneParams, setupScene, seedRingsForScene, seedMapScenery, drawRouteLine } from './scenes.js';
import { mulberry32 } from './rng.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = new Input(canvas);
const camera = new Camera();
const renderer = new Renderer(ctx);
const hud = new Hud();
const audio = new Audio();
const screens = new Screens();

let mode = 'title'; // title | flight | paused | result
let missionIndex = 0;
let aircraftIndex = 1;
let unlocked = loadUnlocked();
let bestScores = loadBest();
let state = null;
let lastTime = performance.now();
let scenePose = null;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
}
resize();
window.addEventListener('resize', resize);

function loadUnlocked() {
  try { return JSON.parse(localStorage.getItem('tidefall.unlocked') || '[0]'); } catch { return [0]; }
}
function saveUnlocked() { try { localStorage.setItem('tidefall.unlocked', JSON.stringify(unlocked)); } catch {} }
function loadBest() {
  try { return JSON.parse(localStorage.getItem('tidefall.best') || '{}'); } catch { return {}; }
}
function saveBest() { try { localStorage.setItem('tidefall.best', JSON.stringify(bestScores)); } catch {} }

function startMission(mi, ai, seed) {
  missionIndex = mi; aircraftIndex = ai;
  const mission = MISSIONS[mi];
  const spec = AIRCRAFT[ai];
  const worldSeed = seed ?? ((Date.now() ^ (mi * 7919)) >>> 0);
  const world = new World(mission, worldSeed);
  const ac = new Aircraft(spec);
  ac.targetThrottle = 0.5;
  state = {
    mission, spec, world, ac,
    effects: new Effects(),
    score: 0, combo: 0, deliveries: 0, damage: 0,
    invuln: 0, // seconds of hit cooldown after an obstacle strike
    timeLeft: mission.tidePeriod,
    stars: 0,
    win: false, reason: '',
    ringCount: 0,
  };
  // place aircraft just above water, ready to run
  ac.pos.y = 8;
  camera.mode = 'chase';
  mode = 'flight';
}

function applyScenePose(pose) {
  if (!pose) return;
  missionIndex = pose.missionIndex; aircraftIndex = pose.aircraftIndex;
  startMission(pose.missionIndex, pose.aircraftIndex, pose.seed);
  const s = state;
  s.ac.pos.x = pose.pos.x; s.ac.pos.y = pose.pos.y; s.ac.pos.z = pose.pos.z;
  s.ac.yaw = pose.yaw; s.ac.pitch = pose.pitch; s.ac.roll = pose.roll;
  s.ac.speedKmh = pose.speedKmh; s.ac.throttle = pose.throttle; s.ac.targetThrottle = pose.throttle;
  camera.mode = pose.cameraMode;
  const rng = mulberry32(pose.seed ?? 12345);
  if (pose.ringsAhead) {
    if (pose.cameraMode === 'cockpit') {
      seedRingsForScene(s.world, pose.ringsAhead, s.ac.pos.z, rng, { firstDz: 100, firstY: 10.5, firstR: 7.5, step: 70, restY: 10.5, restR: 7 });
    } else {
      seedRingsForScene(s.world, pose.ringsAhead, s.ac.pos.z, rng, { firstDz: 46, firstY: 5.0, firstR: 13.0, step: 80, restY: 8.5, restR: 7 });
    }
  }
  if (pose.waveAhead) {
    s.world.obstacles.push({ kind: 'wave', x: 0, y: 0, z: s.ac.pos.z + 160, r: 14, h: 9, phase: 0 });
  }
  if (pose.fanSpray) {
    for (let i = 0; i < 40; i++) {
      s.effects.emitSpray(s.ac.pos.x - 1 + rng() * 2, 0.5, s.ac.pos.z + rng() * 4, 1, pose.sprayPower ?? 2);
    }
  }
  if (pose.dock) {
    // side camera sits at +x looking toward -x, so the dock/crates/lighthouse go on the -x bank
    s.world.obstacles.push({ kind: 'dock', x: -24, y: 0, z: s.ac.pos.z + 26, r: 16, h: 3.6, phase: 0 });
    s.world.obstacles.push({ kind: 'crate', x: -26, y: 3.6, z: s.ac.pos.z + 16, r: 3.0, h: 3.0, phase: 0 });
    s.world.obstacles.push({ kind: 'crate', x: -20, y: 3.6, z: s.ac.pos.z + 32, r: 2.6, h: 2.6, phase: 0 });
    s.world.obstacles.push({ kind: 'crate', x: -31, y: 3.6, z: s.ac.pos.z + 28, r: 2.8, h: 2.8, phase: 0 });
    // buoy line strung across the channel left of the plane (clear of the prop disc)
    for (let i = 0; i < 6; i++) {
      s.world.obstacles.push({ kind: 'buoy', x: -26, y: 0, z: s.ac.pos.z - 50 + i * 8, r: 1.2, h: 3, phase: i });
    }
    // lighthouse on the far bank behind the dock
    s.world.lighthouse = { x: -70, z: s.ac.pos.z + 42, h: 22 };
  }
  if (pose.markers) {
    // map view uses only the seeded marker rings along the dashed route
    s.world.rings.length = 0;
    s.world.frontierZ = Math.max(s.world.frontierZ, s.ac.pos.z + 2000); // no random rings during the capture
    seedMapScenery(s.world, rng);
    for (let i = 0; i < 4; i++) {
      s.world.rings.push({ x: (rng() * 2 - 1) * 18, y: 6, z: s.ac.pos.z + 30 + i * 32, radius: 7, passed: false, marker: true });
    }
  }
  s.timeLeft = pose.tideFrac * s.mission.tidePeriod;
  s.world.tideLevel = pose.tideFrac * 6.5;
  mode = 'flight';
  // settle camera instantly at the pose (per-mode offsets)
  if (pose.cameraMode === 'chase') {
    camera.pos.x = s.ac.pos.x - Math.sin(s.ac.yaw) * 10.5 + Math.cos(s.ac.yaw) * 0.6;
    camera.pos.y = s.ac.pos.y + 1.2;
    camera.pos.z = s.ac.pos.z - Math.cos(s.ac.yaw) * 10.5 - Math.sin(s.ac.yaw) * 0.6;
    camera.yaw = s.ac.yaw; camera.pitch = 0.03; camera.roll = s.ac.roll * 0.55;
  } else if (pose.cameraMode === 'cockpit') {
    camera.pos.x = s.ac.pos.x + Math.sin(s.ac.yaw) * 1.2;
    camera.pos.y = s.ac.pos.y + 1.6;
    camera.pos.z = s.ac.pos.z + Math.cos(s.ac.yaw) * 1.2;
    camera.yaw = s.ac.yaw; camera.pitch = s.ac.pitch; camera.roll = s.ac.roll;
  } else if (pose.cameraMode === 'side') {
    camera.pos.x = s.ac.pos.x + Math.cos(s.ac.yaw) * 13;
    camera.pos.y = s.ac.pos.y + 2.4;
    camera.pos.z = s.ac.pos.z - Math.sin(s.ac.yaw) * 13;
    camera.yaw = s.ac.yaw + Math.PI / 2; camera.pitch = 0.06; camera.roll = 0;
  } else if (pose.cameraMode === 'map') {
    camera.pos.x = s.ac.pos.x - Math.sin(s.ac.yaw) * 50;
    camera.pos.y = s.ac.pos.y + 30;
    camera.pos.z = s.ac.pos.z - Math.cos(s.ac.yaw) * 50;
    camera.yaw = s.ac.yaw; camera.pitch = 0.5; camera.roll = 0;
  }
}

function onAction(action, e) {
  audio.start();
  if (action === 'mute') { audio.toggleMute(); return; }
  if (mode === 'title') {
    if (action === 'menu') return;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') { missionIndex = (missionIndex + MISSIONS.length - 1) % MISSIONS.length; }
    if (e.code === 'ArrowDown' || e.code === 'KeyS') { missionIndex = (missionIndex + 1) % MISSIONS.length; }
    if (e.code === 'ArrowLeft') { aircraftIndex = (aircraftIndex + AIRCRAFT.length - 1) % AIRCRAFT.length; }
    if (e.code === 'ArrowRight') { aircraftIndex = (aircraftIndex + 1) % AIRCRAFT.length; }
    if (e.code === 'Enter') {
      if (unlocked.includes(missionIndex)) startMission(missionIndex, aircraftIndex);
      else flashDenied();
    }
    return;
  }
  if (mode === 'result') {
    if (e.code === 'Enter') startMission(missionIndex, aircraftIndex);
    if (action === 'menu') { mode = 'title'; }
    return;
  }
  if (mode === 'paused') {
    if (action === 'pause' || e.code === 'Enter') mode = 'flight';
    if (action === 'reset') startMission(missionIndex, aircraftIndex);
    if (action === 'menu') { mode = 'title'; }
    return;
  }
  // flight
  if (action === 'pause') { mode = 'paused'; return; }
  if (action === 'camera') {
    camera.mode = camera.mode === 'chase' ? 'cockpit' : 'chase';
    return;
  }
  if (action === 'reset') { startMission(missionIndex, aircraftIndex); return; }
  if (action === 'menu') { mode = 'title'; return; }
}
input.onAction = onAction;

let deniedFlash = 0;
function flashDenied() { deniedFlash = 1; }

function endMission(win, reason, stars) {
  const timeLeft = Math.max(0, state.timeLeft);
  // keep the combo-weighted ring points already banked in state.score during flight
  state.score = state.score + state.deliveries * SCORING.delivery + Math.round(timeLeft * SCORING.timeLeft) + state.damage * SCORING.damage;
  state.win = win; state.reason = reason; state.stars = stars;
  if (win) {
    const key = state.mission.id;
    if ((bestScores[key] ?? 0) < state.score) { bestScores[key] = state.score; saveBest(); }
    if (missionIndex + 1 < MISSIONS.length && !unlocked.includes(missionIndex + 1)) {
      unlocked.push(missionIndex + 1); saveUnlocked();
    }
  }
  mode = 'result';
}

function stepFlight(dt) {
  const s = state;
  const axes = input.axes(dt);
  // throttle keys + wheel
  let target = s.ac.targetThrottle;
  if (input.isDown('KeyW')) target += dt * 0.9;
  if (input.isDown('KeyS')) target -= dt * 0.9;
  const wheel = input.takeWheel();
  if (wheel !== 0) target -= wheel * 0.08;
  s.ac.setTarget(Math.max(0, Math.min(1, target)));
  // flaps / airbrake / water brake
  s.ac.flaps = (input.isDown('Space') ? 0.5 : 0) + (input.isDown('ShiftLeft') || input.isDown('ShiftRight') ? 0.5 : 0);

  const windX = WEATHER[s.mission.weather].wind * 4 * Math.sin(s.world.time * 0.7);
  const prevX = s.ac.pos.x, prevY = s.ac.pos.y;
  const prevZ = s.ac.pos.z;
  s.ac.step(axes, dt, windX);
  s.world.generateAhead(prevZ, prevZ + 900);
  s.world.cullBehind(s.ac.pos.z);
  s.world.updateTide(dt, s.mission.tidePeriod);
  s.timeLeft = Math.max(0, s.mission.tidePeriod - (s.world.time % s.mission.tidePeriod));

  // spray when skimming low over water
  if (s.ac.pos.y < SCORING.sprayAltitude && s.ac.pos.y > 0.5) {
    s.effects.emitSpray(s.ac.pos.x - 1, 0.4, s.ac.pos.z, 3, 1.6);
    s.effects.emitSpray(s.ac.pos.x + 1, 0.4, s.ac.pos.z, 3, 1.6);
  }
  s.effects.addWake(s.ac.pos.x, s.ac.pos.y - 0.5, s.ac.pos.z - 2);
  s.effects.step(dt);

  // fuel burn
  s.ac.fuel = Math.max(0, s.ac.fuel - dt * (0.4 + s.ac.throttle * 1.2));
  s.invuln = Math.max(0, s.invuln - dt);
  s.ac.damageFlash = Math.max(0, s.ac.damageFlash - dt * 2.5);

  // rings: swept-z crossing so high speed or a dt spike can never skip a ring
  for (const ring of s.world.rings) {
    if (ring.passed) continue;
    const crossed = prevZ <= ring.z && s.ac.pos.z >= ring.z && s.ac.pos.z !== prevZ;
    if (crossed) {
      const t = (ring.z - prevZ) / (s.ac.pos.z - prevZ);
      const cx = prevX + (s.ac.pos.x - prevX) * t;
      const cy = prevY + (s.ac.pos.y - prevY) * t;
      if (Math.hypot(ring.x - cx, ring.y - cy) < ring.radius) {
        ring.passed = true;
        s.ringCount++;
        s.combo++;
        s.score += SCORING.ring * Math.min(s.combo, 5);
        s.ac.speedKmh = Math.min(s.spec.maxSpeed, s.ac.speedKmh + 18);
        audio.ring();
      }
    }
  }

  // obstacle collisions (1 s invulnerability window after each hit so damage never repeats every frame)
  for (const o of s.world.obstacles) {
    const dz = o.z - s.ac.pos.z;
    if (Math.abs(dz) > 8) continue;
    const dx = o.x - s.ac.pos.x;
    const hitY = o.kind === 'wave' ? o.h : o.kind === 'mangrove' ? o.h : o.h;
    if (s.invuln <= 0 && Math.abs(dx) < o.r + 1.5 && s.ac.pos.y < hitY + 1) {
      const dmg = o.kind === 'wave' ? 30 : o.kind === 'mangrove' ? 25 : 15;
      s.ac.hit(dmg);
      s.invuln = 1.0;
      s.damage += dmg;
      s.combo = 0;
      s.effects.emitSparks(s.ac.pos.x, s.ac.pos.y, s.ac.pos.z, 12);
      audio.warn();
      if (s.ac.hull <= 0) { endMission(false, 'Hull destroyed by impact', 0); return; }
    }
  }

  // delivery zone: land gently near a dock marker when cargo is heavy enough
  const nextRing = s.world.nextRing(s.ac.pos.z);
  if (s.deliveries >= s.mission.deliveries) {
    endMission(true, `All ${s.mission.deliveries} deliveries complete`, starsFor());
    return;
  }
  if (s.ac.pos.y < 3 && s.ac.speedKmh < 130 && s.ac.pos.z > 400 + s.deliveries * 500) {
    s.deliveries++;
    audio.splash();
  }
  if (s.world.tideLevel > 6.2) { endMission(false, 'The tide closed the runway', 0); return; }
  if (s.ac.fuel <= 0) { endMission(false, 'Fuel exhausted', 0); return; }

  // camera follows
  if (camera.mode === 'chase') camera.followChase(s.ac.pos, s.ac.yaw, s.ac.roll, dt);
  else if (camera.mode === 'cockpit') camera.followCockpit(s.ac.pos, s.ac.yaw, s.ac.pitch, s.ac.roll);
  audio.update(s.ac.throttle, s.ac.speedKmh, dt);
}

function starsFor() {
  const m = state.mission;
  const frac = state.timeLeft / m.tidePeriod;
  const dmgPenalty = state.damage / 100;
  const rating = frac * 2 + (state.ringCount / Math.max(1, m.rings)) - dmgPenalty;
  return rating > 1.4 ? 3 : rating > 0.8 ? 2 : 1;
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  if (mode === 'title') {
    drawTitleBackdrop(W, H);
    screens.drawTitle(ctx, W, H, MISSIONS, AIRCRAFT, missionIndex, aircraftIndex);
    if (deniedFlash > 0) {
      ctx.fillStyle = `rgba(255,94,98,${deniedFlash})`;
      ctx.font = 'bold 16px monospace'; ctx.textAlign = 'center';
      ctx.fillText('LOCKED — complete earlier missions first', W / 2, H * 0.86);
      deniedFlash = Math.max(0, deniedFlash - dt);
    }
  } else {
    if (mode === 'flight') stepFlight(dt);
    const palette = PALETTES[state.mission.palette];
    const weather = WEATHER[state.mission.weather];
    renderer.drawSky(W, H, palette, state.mission.weather, state.world.time, camera);
    renderer.drawWater(W, H, state.world, palette, camera, state.world.tideLevel, state.world.time);
    renderer.drawIslands(W, H, state.world, palette, camera, H * 0.52);
    renderer.drawTerrain(W, H, state.world, palette, camera, state.mission.weather);
    renderer.drawObstacles(W, H, state.world, camera, state.world.time, palette);
    renderer.drawRings(W, H, state.world, camera, state.world.time);
    renderer.drawParticles(W, H, state.effects, camera, palette);
    if (camera.mode === 'map') {
      // dashed route from the plane through the glowing ring markers ahead
      const pts = [{ x: state.ac.pos.x, y: 6, z: state.ac.pos.z }, ...state.world.rings.filter((r) => r.marker).sort((a, b) => a.z - b.z)];
      drawRouteLine(ctx, camera, W, H, pts);
    }
    if (camera.mode === 'side') {
      renderer.drawAircraftSide(W, H, camera, state.ac, state.spec, state.world.time);
    } else if (camera.mode === 'map') {
      renderer.drawAircraftTop(W, H, camera, state.ac, state.spec, state.world.time);
    } else if (camera.mode !== 'cockpit') {
      renderer.drawAircraft(W, H, camera, state.ac, state.spec, state.world.time);
    }
    renderer.drawWeather(W, H, weather, state.world.time, camera.mode === 'cockpit');
    if (camera.mode === 'cockpit') renderer.drawCockpitFrame(W, H, state.ac, palette, state.world.time, weather.rain > 0.3);
    renderer.drawSpeedLines(W, H, state.ac.speedKmh);
    // red damage vignette while the hit flash is active
    if (state.ac.damageFlash > 0) {
      const a = Math.min(1, state.ac.damageFlash) * 0.35;
      const dg = ctx.createLinearGradient(0, 0, 0, H * 0.25);
      dg.addColorStop(0, `rgba(255,60,70,${a})`);
      dg.addColorStop(1, 'rgba(255,60,70,0)');
      ctx.fillStyle = dg; ctx.fillRect(0, 0, W, H * 0.25);
    }
    hud.draw(ctx, W, H, {
      aircraft: state.ac, world: state.world, mission: state.mission,
      score: state.score, combo: state.combo, timeLeft: state.timeLeft,
      deliveries: state.deliveries, nextRing: state.world.nextRing(state.ac.pos.z), camera,
      time: state.world.time,
    });
    if (mode === 'paused') screens.drawPause(ctx, W, H);
    if (mode === 'result') screens.drawResult(ctx, W, H, state);
  }
  requestAnimationFrame(frame);
}

function drawTitleBackdrop(W, H) {
  const palette = PALETTES.dusk;
  const t = performance.now() / 1000;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, palette.top); g.addColorStop(0.6, palette.mid); g.addColorStop(1, palette.horizon);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = palette.water; ctx.fillRect(0, H * 0.62, W, H * 0.38);
  ctx.strokeStyle = `rgba(${hexRgb(palette.foam)},0.3)`;
  for (let row = 0; row < 10; row++) {
    const y = H * 0.64 + row * 14;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 16) {
      const yy = y + Math.sin(x * 0.02 + t * 2 + row) * 3;
      if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
}

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}

// boot: read scene params for screenshots; otherwise title screen
const params = parseSceneParams(new URL(location.href));
if (params.scene) {
  const pose = setupScene(params.scene, params.seed, MISSIONS, AIRCRAFT);
  applyScenePose(pose);
}
requestAnimationFrame(frame);
