// render.js — the whole scene painter: sky gradient + sun/moon glow, layered island silhouettes,
// lighthouse, water with animated sine foam lines and horizon reflection band, terrain heightfield
// mesh (painter's algorithm), beacon rings with light pillars, wave walls, debris/buoys/mangroves,
// aircraft polygon mesh with prop blur + nav lights, particles, rain streaks, speed lines.
// Brightness rule: mid-bright scene, strong rim light on the aircraft, never a dark muddy frame.

import { PALETTES } from './config.js';

export class Renderer {
  constructor(ctx) { this.ctx = ctx; }

  drawSky(W, H, palette, weather, time, camera) {
    const ctx = this.ctx;
    const horizonY = H * 0.52 - camera.pitch * H * 0.6;
    const g = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, H * 0.3));
    g.addColorStop(0, palette.top);
    g.addColorStop(0.62, palette.mid);
    g.addColorStop(1, palette.horizon);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, Math.max(horizonY, 0));
    // sun / moon glow at the horizon
    const sx = W * 0.5 + Math.sin(camera.yaw) * W * 0.4;
    const sy = Math.min(horizonY, H * 0.5);
    const rg = ctx.createRadialGradient(sx, sy, 4, sx, sy, W * 0.3);
    rg.addColorStop(0, palette.glow);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, Math.max(horizonY, 0));
    ctx.globalAlpha = 1;
    // stars in night missions
    if (weather === 'night') {
      ctx.fillStyle = '#dfe8ff';
      for (let i = 0; i < 60; i++) {
        const x = ((i * 137.5) % W), y = ((i * 89.3) % (horizonY * 0.8));
        ctx.globalAlpha = 0.4 + 0.5 * Math.abs(Math.sin(time * 0.7 + i));
        ctx.fillRect(x, y, 2, 2);
      }
      ctx.globalAlpha = 1;
    }
    return horizonY;
  }

  drawIslands(W, H, world, palette, camera, horizonY) {
    const ctx = this.ctx;
    for (const isl of world.islands) {
      const p = projectSimple(camera, isl.x, isl.h * 0.4, isl.z, W, H);
      if (!p || p.depth > 2200) continue;
      const w = isl.w * p.scale * 0.02;
      const h = isl.h * p.scale * 0.02;
      ctx.fillStyle = shade(palette.mid, 0.6 + isl.layer * 0.4);
      ctx.beginPath();
      ctx.moveTo(p.x - w / 2, p.y);
      ctx.quadraticCurveTo(p.x - w * 0.2, p.y - h, p.x, p.y - h * 0.9);
      ctx.quadraticCurveTo(p.x + w * 0.2, p.y - h * 0.8, p.x + w / 2, p.y);
      ctx.closePath();
      ctx.fill();
    }
    // lighthouse landmark
    if (world.lighthouse) {
      const lh = world.lighthouse;
      const p = projectSimple(camera, lh.x, lh.h * 0.5, lh.z, W, H);
      if (p && p.depth < 1400) {
        const w = Math.max(4, 10 * p.scale * 0.02), h = lh.h * p.scale * 0.02;
        ctx.fillStyle = '#e8ecf2';
        ctx.fillRect(p.x - w / 2, p.y - h, w, h);
        ctx.fillStyle = '#d94f3d';
        ctx.fillRect(p.x - w / 2, p.y - h * 0.66, w, h * 0.12);
        ctx.fillRect(p.x - w / 2, p.y - h * 0.33, w, h * 0.12);
        // lamp glow
        const lg = ctx.createRadialGradient(p.x, p.y - h, 1, p.x, p.y - h, w * 6);
        lg.addColorStop(0, 'rgba(255,210,127,0.9)');
        lg.addColorStop(1, 'rgba(255,210,127,0)');
        ctx.fillStyle = lg;
        ctx.fillRect(p.x - w * 6, p.y - h - w * 6, w * 12, w * 12);
      }
    }
  }

  drawWater(W, H, world, palette, camera, tideLevel, time) {
    const ctx = this.ctx;
    const horizonY = H * 0.52 - camera.pitch * H * 0.6;
    // water body below horizon — bright reflective gradient (brighter in top-down map view)
    const topDown = camera.pitch > 0.6;
    const wg = ctx.createLinearGradient(0, horizonY, 0, H);
    wg.addColorStop(0, shade(palette.water, topDown ? 1.55 : 1.15));
    wg.addColorStop(0.4, palette.water);
    wg.addColorStop(1, shade(palette.water, topDown ? 1.1 : 0.7));
    ctx.fillStyle = wg;
    ctx.fillRect(0, horizonY, W, H - horizonY);
    // horizon reflection band — bright sun-colored shimmer
    const rg2 = ctx.createLinearGradient(0, horizonY, 0, horizonY + H * 0.12);
    rg2.addColorStop(0, `rgba(${hexRgb(palette.horizon)},0.55)`);
    rg2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg2;
    ctx.fillRect(0, horizonY, W, H * 0.12);
    // animated sine-wave foam lines, denser near the camera
    ctx.lineWidth = 2;
    for (let row = 0; row < 22; row++) {
      const zRow = 8 + row * row * 1.6;
      const yBase = horizonY + (H - horizonY) * (1 - Math.exp(-zRow / 260));
      if (yBase > H + 20) break;
      const amp = 2 + row * 0.5;
      ctx.strokeStyle = `rgba(${hexRgb(palette.foam)},${0.2 + 0.35 * (1 - row / 22)})`;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 14) {
        const yy = yBase + Math.sin(x * 0.02 + time * 2.2 + row * 1.7) * amp;
        if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    // sun glitter + foam sparkle: deterministic twinkling highlights on the water
    const sunX = W * 0.5 + Math.sin(camera.yaw) * W * 0.4;
    for (let i = 0; i < 110; i++) {
      const n1 = Math.sin(i * 127.1 + 311.7) * 43758.5453;
      const fx = n1 - Math.floor(n1);
      const n2 = Math.sin(i * 269.5 + 183.3) * 24634.6345;
      const fy = n2 - Math.floor(n2);
      const x = fx * W;
      const near = fy; // 0 at horizon, 1 near camera
      const y = horizonY + 6 + near * (H - horizonY - 12);
      const tw = 0.5 + 0.5 * Math.sin(time * 2.5 + i * 1.7);
      const glitter = Math.max(0, 1 - Math.abs(x - sunX) / (W * 0.18));
      const a = (0.12 + 0.55 * tw) * (0.3 + 0.7 * glitter) * (0.4 + 0.6 * near);
      const size = 1 + near * 2.2;
      ctx.fillStyle = glitter > 0.35
        ? `rgba(255,214,140,${a})`
        : `rgba(${hexRgb(palette.foam)},${a * 0.8})`;
      ctx.fillRect(x, y, size * 1.8, size * 0.9);
    }
    // tide wash line: where water meets land
    if (tideLevel > 0.2) {
      ctx.fillStyle = `rgba(${hexRgb(palette.foam)},0.25)`;
      ctx.fillRect(0, horizonY + 4, W, 3);
    }
  }

  drawTerrain(W, H, world, palette, camera) {
    const ctx = this.ctx;
    // painter's algorithm: far rows first
    const rows = [];
    for (let zi = 0; zi < 22; zi++) {
      const z = camera.pos.z + 40 + zi * 55;
      for (let xi = -6; xi <= 6; xi++) {
        const x = xi * 45;
        const h = world.height(x, z);
        if (h <= 0.2) continue;
        const p = projectSimple(camera, x, h, z, W, H);
        if (!p || p.depth > 1200) continue;
        rows.push({ x, z, h, p });
      }
    }
    rows.sort((a, b) => b.p.depth - a.p.depth);
    for (const r of rows) {
      const s = Math.max(6, r.p.scale * 0.045);
      const lit = clamp(0.45 + r.h / 40, 0.45, 1);
      ctx.fillStyle = shade(mix('#2b4a3a', '#7ec850', lit), 1);
      ctx.beginPath();
      ctx.moveTo(r.p.x - s, r.p.y);
      ctx.lineTo(r.p.x, r.p.y - s * (0.6 + r.h / 40));
      ctx.lineTo(r.p.x + s, r.p.y);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawRings(W, H, world, camera, time) {
    const ctx = this.ctx;
    const list = [...world.rings].sort((a, b) => b.z - a.z);
    for (const ring of list) {
      const p = projectSimple(camera, ring.x, ring.y, ring.z, W, H);
      if (!p || p.depth > 1600) continue;
      const r = ring.radius * p.scale;
      if (r < 2) continue;
      const pulse = 0.75 + 0.25 * Math.sin(time * 3 + ring.z * 0.1);
      // thin light beams rising from the ring's left/right edges
      const beamW = Math.max(2, r * 0.1);
      for (const bx of [-1, 1]) {
        const bg = ctx.createLinearGradient(0, p.y - r * 2.6, 0, p.y);
        bg.addColorStop(0, 'rgba(255,180,80,0)');
        bg.addColorStop(0.65, `rgba(255,190,90,${0.55 * pulse})`);
        bg.addColorStop(1, `rgba(255,220,150,${0.85 * pulse})`);
        ctx.fillStyle = bg;
        ctx.fillRect(p.x + bx * r - beamW / 2, p.y - r * 2.6, beamW, r * 2.6);
      }
      // inner glow disc (upright circle facing the camera)
      const gg = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, r);
      gg.addColorStop(0, `rgba(255,200,100,${0.3 * pulse})`);
      gg.addColorStop(1, 'rgba(255,200,100,0)');
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.88, 0, 0, Math.PI * 2); ctx.fill();
      // bright orange rim
      ctx.strokeStyle = ring.passed ? 'rgba(126,200,80,0.7)' : `rgba(255,160,50,${pulse})`;
      ctx.lineWidth = Math.max(3, r * 0.13);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r, r * 0.88, 0, 0, Math.PI * 2);
      ctx.stroke();
      // hot inner rim
      ctx.strokeStyle = `rgba(255,235,190,${0.7 * pulse})`;
      ctx.lineWidth = Math.max(1, r * 0.05);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * 0.9, r * 0.79, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  drawObstacles(W, H, world, camera, time, palette) {
    const ctx = this.ctx;
    const list = [...world.obstacles].sort((a, b) => b.z - a.z);
    for (const o of list) {
      const p = projectSimple(camera, o.x, o.y + o.h * 0.4, o.z, W, H);
      if (!p || p.depth > 1400) continue;
      const s = Math.max(2, o.r * p.scale);
      if (o.kind === 'wave') {
        // curling translucent crest with foam edge
        const grad = ctx.createLinearGradient(p.x, p.y - s * 1.4, p.x, p.y + s * 0.4);
        grad.addColorStop(0, 'rgba(207,227,242,0.85)');
        grad.addColorStop(1, `rgba(${hexRgb(palette.water)},0.55)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(p.x - s * 1.6, p.y + s * 0.3);
        ctx.quadraticCurveTo(p.x - s * 0.4, p.y - s * 1.5, p.x + s * 0.6, p.y - s * 0.9);
        ctx.quadraticCurveTo(p.x + s * 1.4, p.y - s * 0.2, p.x + s * 1.6, p.y + s * 0.3);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.8)';
        ctx.lineWidth = Math.max(1, s * 0.08);
        ctx.beginPath();
        ctx.moveTo(p.x - s * 1.5, p.y + s * 0.25);
        ctx.quadraticCurveTo(p.x - s * 0.3, p.y - s * 1.4, p.x + s * 0.6, p.y - s * 0.85);
        ctx.stroke();
      } else if (o.kind === 'buoy') {
        ctx.fillStyle = '#ff5e62';
        ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(p.x - s * 0.15, p.y - s * 1.6, s * 0.3, s * 1.6);
        ctx.fillStyle = '#ffd27f';
        ctx.beginPath(); ctx.arc(p.x, p.y - s * 1.7, s * 0.25, 0, Math.PI * 2); ctx.fill();
      } else if (o.kind === 'debris') {
        ctx.fillStyle = '#6b5a44';
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(o.phase + time * 0.3);
        ctx.fillRect(-s, -s * 0.3, s * 2, s * 0.6);
        ctx.restore();
      } else if (o.kind === 'mangrove') {
        ctx.fillStyle = '#1d5a44';
        ctx.beginPath();
        ctx.moveTo(p.x - s, p.y);
        ctx.lineTo(p.x, p.y - s * 2.2);
        ctx.lineTo(p.x + s, p.y);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#2b7a5c';
        ctx.beginPath();
        ctx.moveTo(p.x - s * 0.6, p.y - s * 0.6);
        ctx.lineTo(p.x, p.y - s * 2.8);
        ctx.lineTo(p.x + s * 0.6, p.y - s * 0.6);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  drawAircraft(W, H, camera, ac, spec, time) {
    const ctx = this.ctx;
    const p = projectSimple(camera, ac.pos.x, ac.pos.y, ac.pos.z, W, H);
    if (!p) return;
    // Scale so the wingspan fills >=40% of frame width in chase view.
    // Wingspan is 2*2.4*scale pixels; we want that >= 0.4*W => scale >= 0.4*W/(2*2.4) = W/12.
    // At typical depth ~12m with focal 700, p.scale ~ 58, so multiplier ~ (W/12)/58 ~ 1.8 for W=1280.
    const scale = Math.max(20, p.scale * 1.8);
    const bank = ac.roll;
    const s = scale;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(bank * 0.6);
    // --- 3/4 rear view: nose away from camera (up-screen), tail near camera ---
    // tail fin (behind fuselage)
    ctx.fillStyle = spec.trim;
    ctx.beginPath();
    ctx.moveTo(-s * 0.16, s * 0.75);
    ctx.lineTo(0, s * 1.55);
    ctx.lineTo(s * 0.16, s * 0.75);
    ctx.closePath();
    ctx.fill();
    // horizontal stabilizer near the tail
    ctx.fillStyle = shade(spec.body, 0.75);
    ctx.beginPath();
    ctx.moveTo(-s * 0.85, s * 0.85);
    ctx.lineTo(s * 0.85, s * 0.85);
    ctx.lineTo(s * 0.7, s * 1.05);
    ctx.lineTo(-s * 0.7, s * 1.05);
    ctx.closePath();
    ctx.fill();
    // main wings: span left/right, trailing edge dips toward the camera; far wing darker for depth
    ctx.fillStyle = shade(spec.body, 0.72);
    ctx.beginPath();
    ctx.moveTo(-s * 0.28, s * 0.05);
    ctx.lineTo(-s * 2.45, s * 0.42);
    ctx.lineTo(-s * 2.45, s * 0.72);
    ctx.lineTo(-s * 0.2, s * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = shade(spec.body, 1.02);
    ctx.beginPath();
    ctx.moveTo(s * 0.28, s * 0.05);
    ctx.lineTo(s * 2.45, s * 0.42);
    ctx.lineTo(s * 2.45, s * 0.72);
    ctx.lineTo(s * 0.2, s * 0.55);
    ctx.closePath();
    ctx.fill();
    // wing stripes
    ctx.fillStyle = spec.stripe;
    ctx.fillRect(-s * 2.1, s * 0.5, s * 0.55, s * 0.14);
    ctx.fillRect(s * 1.55, s * 0.5, s * 0.55, s * 0.14);
    // twin floats: hulls hanging below the wings
    for (const fx of [-1.75, 1.3]) {
      const x = s * fx;
      ctx.fillStyle = spec.float;
      ctx.beginPath();
      ctx.moveTo(x, s * 0.5);
      ctx.lineTo(x + s * 0.42, s * 0.5);
      ctx.lineTo(x + s * 0.36, s * 1.05);
      ctx.quadraticCurveTo(x + s * 0.21, s * 1.3, x + s * 0.06, s * 1.05);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fillRect(x + s * 0.05, s * 0.55, s * 0.08, s * 0.45);
    }
    // fuselage: tapered hull, nose away (top), tail near (bottom); cylindrical shading for volume
    const fg = ctx.createLinearGradient(-s * 0.34, 0, s * 0.34, 0);
    fg.addColorStop(0, shade(spec.body, 0.6));
    fg.addColorStop(0.35, spec.body);
    fg.addColorStop(1, shade(spec.body, 1.2));
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.15);
    ctx.quadraticCurveTo(s * 0.22, -s * 0.5, s * 0.3, s * 0.2);
    ctx.lineTo(s * 0.34, s * 0.9);
    ctx.lineTo(-s * 0.34, s * 0.9);
    ctx.lineTo(-s * 0.3, s * 0.2);
    ctx.quadraticCurveTo(-s * 0.22, -s * 0.5, 0, -s * 1.15);
    ctx.closePath();
    ctx.fill();
    // belly shadow band along the lower hull
    ctx.fillStyle = 'rgba(10,20,35,0.35)';
    ctx.beginPath();
    ctx.moveTo(-s * 0.34, s * 0.45);
    ctx.lineTo(s * 0.34, s * 0.45);
    ctx.lineTo(s * 0.34, s * 0.9);
    ctx.lineTo(-s * 0.34, s * 0.9);
    ctx.closePath();
    ctx.fill();
    // fuselage centre stripe
    ctx.fillStyle = spec.stripe;
    ctx.fillRect(-s * 0.14, -s * 0.55, s * 0.28, s * 1.35);
    // spinning prop blur at the nose
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = Math.max(1, s * 0.07);
    const pr = s * 0.5;
    ctx.beginPath();
    ctx.ellipse(0, -s * 1.15, pr, pr * 0.3, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -s * 1.15, pr * 0.4, pr * 0.14, time * 8, 0, Math.PI * 2);
    ctx.stroke();
    // nav lights (red left, green right) + white tail strobe — bright glowing
    const nlR = Math.max(2.5, s * 0.11);
    ctx.fillStyle = '#ff3030'; ctx.beginPath(); ctx.arc(-s * 2.45, s * 0.55, nlR, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#30ff30'; ctx.beginPath(); ctx.arc(s * 2.45, s * 0.55, nlR, 0, Math.PI * 2); ctx.fill();
    if (Math.sin(time * 6) > 0.3) {
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, s * 1.5, Math.max(2.5, s * 0.09), 0, Math.PI * 2); ctx.fill();
    }
    // rim light: golden edges along the fuselage and wing leading edges
    ctx.strokeStyle = 'rgba(255,220,150,0.95)';
    ctx.lineWidth = Math.max(2, s * 0.08);
    ctx.beginPath();
    ctx.moveTo(-s * 0.3, s * 0.2);
    ctx.quadraticCurveTo(-s * 0.22, -s * 0.5, 0, -s * 1.1);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s * 0.3, s * 0.2);
    ctx.quadraticCurveTo(s * 0.22, -s * 0.5, 0, -s * 1.1);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,240,210,0.6)';
    ctx.lineWidth = Math.max(1.5, s * 0.05);
    ctx.beginPath();
    ctx.moveTo(-s * 2.45, s * 0.42);
    ctx.lineTo(-s * 0.28, s * 0.05);
    ctx.lineTo(s * 0.28, s * 0.05);
    ctx.lineTo(s * 2.45, s * 0.42);
    ctx.stroke();
    ctx.restore();
  }

  drawParticles(W, H, effects, camera, palette) {
    const ctx = this.ctx;
    for (const p of effects.spray) {
      const q = projectSimple(camera, p.x, p.y, p.z, W, H);
      if (!q || q.depth > 800) continue;
      const s = Math.max(1.5, p.size * q.scale * 0.65);
      const a = clamp(p.life, 0, 1);
      ctx.fillStyle = `rgba(${hexRgb(palette.foam)},${a * 0.95})`;
      ctx.beginPath(); ctx.arc(q.x, q.y, s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(255,255,255,${a * 0.7})`;
      ctx.beginPath(); ctx.arc(q.x, q.y, s * 0.55, 0, Math.PI * 2); ctx.fill();
    }
    for (const p of effects.sparks) {
      const q = projectSimple(camera, p.x, p.y, p.z, W, H);
      if (!q) continue;
      ctx.fillStyle = `rgba(255,179,71,${clamp(p.life, 0, 1)})`;
      ctx.fillRect(q.x - 1, q.y - 1, 3, 3);
    }
    // engine wake trail
    for (const w of effects.wake) {
      const q = projectSimple(camera, w.x, w.y, w.z, W, H);
      if (!q || q.depth > 600) continue;
      ctx.fillStyle = `rgba(255,255,255,${clamp(w.life / 1.6, 0, 1) * 0.35})`;
      ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(1, q.scale * 0.02), 0, Math.PI * 2); ctx.fill();
    }
  }

  drawWeather(W, H, weather, time, cockpit) {
    const ctx = this.ctx;
    const density = weather.rain;
    if (density > 0) {
      const count = Math.round(density * (cockpit ? 90 : 60));
      ctx.strokeStyle = 'rgba(207,227,242,0.5)';
      ctx.lineWidth = 1;
      for (let i = 0; i < count; i++) {
        const x = ((i * 97.3 + time * 300) % W);
        const y = ((i * 53.7 + time * 900) % H);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 14); ctx.stroke();
      }
    }
    if (weather.fog > 0) {
      const fg = ctx.createLinearGradient(0, H * 0.35, 0, H);
      fg.addColorStop(0, `rgba(200,215,225,${weather.fog * 0.25})`);
      fg.addColorStop(1, `rgba(200,215,225,${weather.fog * 0.05})`);
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, W, H);
    }
  }

  drawSpeedLines(W, H, speedKmh) {
    if (speedKmh < 200) return;
    const ctx = this.ctx;
    const n = Math.round((speedKmh - 200) / 30);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r0 = Math.min(W, H) * 0.42, r1 = r0 + 60;
      const cx = W / 2, cy = H / 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
  }

  drawCockpitFrame(W, H, ac, palette, time, rain) {
    const ctx = this.ctx;
    // instrument panel bottom strip
    const ph = H * 0.22;
    ctx.fillStyle = '#101820';
    ctx.fillRect(0, H - ph, W, ph);
    ctx.strokeStyle = 'rgba(159,216,239,0.4)';
    ctx.strokeRect(0, H - ph, W, ph);
    // attitude indicator
    const ax = W * 0.12, ay = H - ph * 0.5, ar = ph * 0.32;
    ctx.save();
    ctx.beginPath(); ctx.arc(ax, ay, ar, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#2b4a7d'; ctx.fillRect(ax - ar, ay - ar, ar * 2, ar);
    ctx.fillStyle = '#1d5a44'; ctx.fillRect(ax - ar, ay, ar * 2, ar);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(ax - ar, ay); ctx.lineTo(ax + ar, ay); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = '#ffd27f'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(ax, ay, ar, 0, Math.PI * 2); ctx.stroke();
    // artificial horizon tilt line
    ctx.save();
    ctx.translate(ax, ay); ctx.rotate(ac.roll);
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(-ar * 0.7, 0); ctx.lineTo(ar * 0.7, 0); ctx.stroke();
    ctx.restore();
    // digital readouts
    ctx.fillStyle = '#9fd8ef'; ctx.font = 'bold 13px monospace'; ctx.textAlign = 'left';
    ctx.fillText(`ALT ${Math.round(ac.pos.y)}m`, W * 0.28, H - ph * 0.62);
    ctx.fillText(`SPD ${Math.round(ac.speedKmh)} km/h`, W * 0.28, H - ph * 0.34);
    ctx.fillText(`THR ${Math.round(ac.throttle * 100)}%`, W * 0.46, H - ph * 0.62);
    ctx.fillText(`HDG ${String(Math.round(((ac.yaw * 180 / Math.PI) % 360 + 360) % 360)).padStart(3, '0')}°`, W * 0.46, H - ph * 0.34);
    ctx.fillStyle = '#ffd27f';
    ctx.fillText('TIDE GAUGE', W * 0.66, H - ph * 0.62);
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(W * 0.66, H - ph * 0.42, W * 0.2, 8);
    ctx.fillStyle = '#ff5e62'; ctx.fillRect(W * 0.66, H - ph * 0.42, W * 0.2 * 0.8, 8);
    // windshield droplets in rain
    if (rain) {
      ctx.fillStyle = 'rgba(207,227,242,0.35)';
      for (let i = 0; i < 26; i++) {
        const x = (i * 131.7) % W, y = (i * 71.3 + time * 40) % (H - ph);
        ctx.beginPath(); ctx.arc(x, y, 1.5 + (i % 3), 0, Math.PI * 2); ctx.fill();
      }
    }
    // A-pillars
    ctx.fillStyle = '#0a1220';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.06, 0); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W * 0.94, 0); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  }
}

// ---- helpers ----
function projectSimple(cam, wx, wy, wz, W, H) {
  let dx = wx - cam.pos.x, dy = wy - cam.pos.y, dz = wz - cam.pos.z;
  const cy = Math.cos(-cam.yaw), sy = Math.sin(-cam.yaw);
  const rx = dx * cy - dz * sy;
  const rz = dx * sy + dz * cy;
  const cp = Math.cos(-cam.pitch), sp = Math.sin(-cam.pitch);
  const ry = dy * cp - rz * sp;
  const rz2 = dy * sp + rz * cp;
  if (rz2 <= 0.1) return null;
  const f = cam.focal / rz2;
  let sx = rx * f + W / 2, syy = -ry * f + H / 2;
  if (cam.roll !== 0) {
    const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll);
    const ox = sx - W / 2, oy = syy - H / 2;
    sx = W / 2 + ox * cr - oy * sr;
    syy = H / 2 + ox * sr + oy * cr;
  }
  return { x: sx, y: syy, depth: rz2, scale: f };
}

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}

function shade(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * factor));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * factor));
  const b = Math.min(255, Math.round((n & 255) * factor));
  return `rgb(${r},${g},${b})`;
}

function mix(a, b, t) {
  const na = parseInt(a.slice(1), 16), nb = parseInt(b.slice(1), 16);
  const r = Math.round(((na >> 16) & 255) * (1 - t) + ((nb >> 16) & 255) * t);
  const g = Math.round(((na >> 8) & 255) * (1 - t) + ((nb >> 8) & 255) * t);
  const bl = Math.round((na & 255) * (1 - t) + (nb & 255) * t);
  return `#${((r << 16) | (g << 8) | bl).toString(16).padStart(6, '0')}`;
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }