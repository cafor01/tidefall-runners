// render.js — the whole scene painter: sky gradient + sun/moon glow, layered island silhouettes,
// lighthouse, water with animated sine foam lines and horizon reflection band, terrain heightfield
// mesh (painter's algorithm), beacon rings with light pillars, wave walls, debris/buoys/mangroves,
// aircraft polygon mesh with prop blur + nav lights, particles, rain streaks, speed lines.
// Brightness rule: mid-bright scene, strong rim light on the aircraft, never a dark muddy frame.

import { PALETTES } from './config.js';

export class Renderer {
  constructor(ctx) { this.ctx = ctx; this._caches = new Map(); }

  drawSky(W, H, palette, weather, time, camera) {
    const ctx = this.ctx;
    const horizonY = H * 0.52 - camera.pitch * H * 0.6;
    const skyH = Math.max(horizonY, H * 0.3);
    const skyKey = `sky|${palette.top}|${palette.mid}|${palette.horizon}|${Math.round(skyH / 8)}`;
    let g = this._caches.get(skyKey);
    if (!g) {
      g = ctx.createLinearGradient(0, 0, 0, skyH);
      g.addColorStop(0, palette.top);
      g.addColorStop(0.62, palette.mid);
      g.addColorStop(1, palette.horizon);
      if (this._caches.size > 96) this._caches.clear();
      this._caches.set(skyKey, g);
    }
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
      // moon disc with soft glow, placed clear of the HUD compass panel
      const mx = W * 0.82, my = Math.max(18, Math.min(horizonY, H * 0.5) * 0.5);
      const mg = ctx.createRadialGradient(mx, my, 2, mx, my, 70);
      mg.addColorStop(0, 'rgba(242,246,255,0.95)');
      mg.addColorStop(0.25, 'rgba(190,210,240,0.35)');
      mg.addColorStop(1, 'rgba(190,210,240,0)');
      ctx.fillStyle = mg;
      ctx.beginPath(); ctx.arc(mx, my, 70, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f2f6ff';
      ctx.beginPath(); ctx.arc(mx, my, 15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(180,196,220,0.55)';
      ctx.beginPath(); ctx.arc(mx - 5, my - 3, 3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(mx + 6, my + 4, 2, 0, Math.PI * 2); ctx.fill();
    }
    return horizonY;
  }

  drawIslands(W, H, world, palette, camera, horizonY) {
    const ctx = this.ctx;
    for (const isl of world.islands) {
      const p = projectSimple(camera, isl.x, isl.mapLand ? 0 : isl.h * 0.4, isl.z, W, H);
      if (!p || p.depth > 2200) continue;
      if (isl.mapLand) {
        // top-down island: irregular coastline polygon (noise radii), thin sand rim, dark night green, tree dots + lighthouse
        const w = isl.w * p.scale * 0.14;
        const h = isl.h * p.scale * 0.14;
        if (w < 6) continue;
        const n = 16;
        const outline = (k) => {
          ctx.beginPath();
          for (let i = 0; i <= n; i++) {
            const a = (i % n) / n * Math.PI * 2;
            const noise = 1 + 0.2 * Math.sin(a * 3 + isl.layer * 9) + 0.1 * Math.sin(a * 5 + isl.layer * 17);
            const x = p.x + Math.cos(a) * (w / 2) * k * noise;
            const y = p.y + Math.sin(a) * (h / 2) * k * noise;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.closePath();
        };
        ctx.fillStyle = '#cbbd97'; // thin sand rim
        outline(1); ctx.fill();
        ctx.fillStyle = '#1d4a36'; // dark night green interior
        outline(0.87); ctx.fill();
        // tree dots inside the interior
        const count = Math.min(16, Math.floor(w / 12));
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2 + isl.layer * 6;
          const rr = (w / 2 - Math.max(3, w * 0.12)) * (0.25 + 0.6 * ((i * 7919 % 100) / 100));
          const tx = p.x + Math.cos(a) * rr;
          const ty = p.y + Math.sin(a) * rr * (h / w);
          const tr = Math.max(1.5, w * 0.032);
          ctx.fillStyle = '#103426';
          ctx.beginPath(); ctx.arc(tx, ty, tr, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(190,230,180,0.3)';
          ctx.beginPath(); ctx.arc(tx - tr * 0.3, ty - tr * 0.3, tr * 0.45, 0, Math.PI * 2); ctx.fill();
        }
        if (isl.layer > 0.85) {
          ctx.fillStyle = '#fff3c4';
          ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(3, w * 0.03), 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ff5e62';
          ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.5, w * 0.014), 0, Math.PI * 2); ctx.fill();
        }
        continue;
      }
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
    // lighthouse landmark: tapered tower on a rock islet at the waterline, small lamp glow
    if (world.lighthouse) {
      const lh = world.lighthouse;
      const k = camera.mode === 'side' ? 0.5 : 0.02;
      const base = projectSimple(camera, lh.x, 0, lh.z, W, H);
      if (base && base.depth < 1400) {
        const h = lh.h * base.scale * k;
        const w = Math.max(4, 9 * base.scale * k);
        // rock islet base at the waterline
        ctx.fillStyle = '#3a4650';
        ctx.beginPath();
        ctx.ellipse(base.x, base.y + 2, w * 2.1, Math.max(3, w * 0.55), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(base.x - w * 1.6, base.y, w * 3.2, Math.max(1, w * 0.16));
        // tapered tower body (wider at base)
        ctx.fillStyle = '#e6eaf0';
        ctx.beginPath();
        ctx.moveTo(base.x - w * 0.72, base.y);
        ctx.lineTo(base.x - w * 0.42, base.y - h);
        ctx.lineTo(base.x + w * 0.42, base.y - h);
        ctx.lineTo(base.x + w * 0.72, base.y);
        ctx.closePath();
        ctx.fill();
        // red bands (follow the taper)
        ctx.fillStyle = '#d94f3d';
        for (const [t0, t1] of [[0.22, 0.36], [0.58, 0.72]]) {
          const y0 = base.y - h * t0, y1 = base.y - h * t1;
          const w0 = w * (0.72 - 0.3 * t0), w1 = w * (0.72 - 0.3 * t1);
          ctx.beginPath();
          ctx.moveTo(base.x - w0, y0); ctx.lineTo(base.x - w1, y1);
          ctx.lineTo(base.x + w1, y1); ctx.lineTo(base.x + w0, y0); ctx.closePath(); ctx.fill();
        }
        // gallery cap + lantern room
        ctx.fillStyle = '#2b3844';
        ctx.fillRect(base.x - w * 0.56, base.y - h - Math.max(2, w * 0.22), w * 1.12, Math.max(2, w * 0.22));
        ctx.fillStyle = '#fff3c4';
        ctx.fillRect(base.x - w * 0.3, base.y - h - Math.max(5, w * 0.5), w * 0.6, Math.max(3, w * 0.3));
        // lamp glow (small radius, no big bubble)
        const gr = Math.max(8, w * 2.0);
        const lg = ctx.createRadialGradient(base.x, base.y - h, 1, base.x, base.y - h, gr);
        lg.addColorStop(0, 'rgba(255,220,150,0.55)');
        lg.addColorStop(1, 'rgba(255,220,150,0)');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(base.x, base.y - h, gr, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffe9a8';
        ctx.beginPath(); ctx.arc(base.x, base.y - h - Math.max(2, w * 0.14), Math.max(2, w * 0.18), 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  drawWater(W, H, world, palette, camera, tideLevel, time) {
    const ctx = this.ctx;
    const horizonY = H * 0.52 - camera.pitch * H * 0.6;
    // water body below horizon — bright reflective gradient (brighter in top-down map view)
    const topDown = camera.pitch > 0.6;
    const wKey = `water|${palette.water}|${topDown ? 1 : 0}|${Math.round(horizonY / 8)}`;
    let wg = this._caches.get(wKey);
    if (!wg) {
      wg = ctx.createLinearGradient(0, horizonY, 0, H);
      wg.addColorStop(0, shade(palette.water, topDown ? 1.55 : 1.15));
      wg.addColorStop(0.4, palette.water);
      wg.addColorStop(1, shade(palette.water, topDown ? 1.1 : 0.7));
      if (this._caches.size > 96) this._caches.clear();
      this._caches.set(wKey, wg);
    }
    ctx.fillStyle = wg;
    ctx.fillRect(0, horizonY, W, H - horizonY);
    // horizon reflection band — bright sun-colored shimmer
    const rg2 = ctx.createLinearGradient(0, horizonY, 0, horizonY + H * 0.12);
    rg2.addColorStop(0, `rgba(${hexRgb(palette.horizon)},0.55)`);
    rg2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg2;
    ctx.fillRect(0, horizonY, W, H * 0.12);
    // animated sine-wave foam lines, denser near the camera (kept subtle: fewer rows, lower alpha)
    const rows = topDown ? 6 : 11;
    ctx.lineWidth = 1.5;
    for (let row = 0; row < rows; row++) {
      const zRow = 8 + row * row * 2.4;
      const yBase = horizonY + (H - horizonY) * (1 - Math.exp(-zRow / 260));
      if (yBase > H + 20) break;
      const amp = 2 + row * 0.5;
      const la = topDown ? 0.05 + 0.08 * (1 - row / rows) : 0.1 + 0.18 * (1 - row / rows);
      ctx.strokeStyle = `rgba(${hexRgb(palette.foam)},${la})`;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 14) {
        const yy = yBase + Math.sin(x * 0.02 + time * 2.2 + row * 1.7) * amp;
        if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    // faint wave highlights across the water in the top-down night map view
    if (topDown) {
      for (let i = 0; i < 90; i++) {
        const n1 = Math.sin(i * 91.7 + 17.3) * 43758.5453, fx = n1 - Math.floor(n1);
        const n2 = Math.sin(i * 47.9 + 133.1) * 24634.6345, fy = n2 - Math.floor(n2);
        const x = fx * W, y = horizonY + 30 + fy * (H - horizonY - 60);
        const a = 0.08 + 0.14 * Math.abs(Math.sin(time * 1.8 + i));
        ctx.fillStyle = `rgba(${hexRgb(palette.foam)},${a})`;
        ctx.fillRect(x, y, 8 + (i % 5) * 3, 1.5);
      }
    }
    // moon glitter path on the water in the top-down night map view
    if (topDown) {
      const mx = W * 0.82;
      const steps = 46;
      for (let i = 0; i < steps; i++) {
        const t = i / steps;
        const yy = horizonY + 12 + t * (H - horizonY - 30);
        const wob = Math.sin(i * 1.7 + time * 2) * (4 + 14 * t);
        const ww = 6 + 26 * t;
        const aa = 0.35 + 0.35 * Math.abs(Math.sin(i * 2.3 + time * 1.6));
        ctx.fillStyle = `rgba(255,244,206,${aa * (1 - t * 0.45)})`;
        ctx.fillRect(mx + wob - ww / 2, yy, ww, 2 + t * 2.5);
      }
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

  drawTerrain(W, H, world, palette, camera, weather) {
    const ctx = this.ctx;
    // Filled layered island landmasses flanking the channel: a darker far ridge, a nearer lit ridge,
    // thin sand rims, tree dots ON the land, and a warm-grey haze band blending the land into the horizon.
    if (camera.mode === 'side' || camera.mode === 'map') return;
    const hy = H * 0.52 - camera.pitch * H * 0.6;
    const stormy = weather === 'storm' || weather === 'night';
    const farCol = stormy ? '#223c44' : '#2c5a44';
    const nearCol = stormy ? '#2c4c50' : '#3a7450';
    const treeCol = stormy ? '#152c2e' : '#113a24';
    const treeLit = stormy ? 'rgba(150,180,175,0.25)' : 'rgba(150,210,130,0.35)';
    const ridgeH = (t) => Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, t)) )) ** 0.8;
    const layers = [
      // far (darker) ridge layer, peeking behind the near one
      { x0: -60, x1: W * 0.46, peak: 0.215, col: farCol },
      { x0: W * 0.56, x1: W + 60, peak: 0.225, col: farCol },
      // near lit layer
      { x0: -50, x1: W * 0.34, peak: 0.165, col: nearCol },
      { x0: W * 0.045, x1: W * 0.38, peak: 0.105, col: nearCol },
      { x0: W * 0.66, x1: W + 50, peak: 0.175, col: nearCol },
      { x0: W * 0.62, x1: W * 0.955, peak: 0.105, col: nearCol },
    ];
    for (const m of layers) {
      const bw = m.x1 - m.x0, bh = H * m.peak;
      ctx.fillStyle = m.col;
      ctx.beginPath();
      ctx.moveTo(m.x0, hy);
      // irregular ridge profile from several sine bumps (not a single smooth dome)
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        const x = m.x0 + bw * t;
        const bump = ridgeH(t) * (0.72 + 0.28 * Math.abs(Math.sin(t * 9.3 + m.x1 * 0.01)));
        ctx.lineTo(x, hy - bh * bump);
      }
      ctx.lineTo(m.x1, hy);
      ctx.closePath();
      ctx.fill();
      // subtle grass highlight along the ridge
      ctx.strokeStyle = stormy ? 'rgba(170,195,200,0.28)' : 'rgba(170,230,150,0.38)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        const x = m.x0 + bw * t;
        const bump = ridgeH(t) * (0.72 + 0.28 * Math.abs(Math.sin(t * 9.3 + m.x1 * 0.01)));
        if (i === 0) ctx.moveTo(x, hy - bh * bump + 2); else ctx.lineTo(x, hy - bh * bump + 2);
      }
      ctx.stroke();
      // thin sand rim strip at the waterline
      ctx.fillStyle = stormy ? '#9fb0b5' : '#d8c9a3';
      ctx.fillRect(m.x0 + bw * 0.1, hy - 1.5, bw * 0.8, 3);
      // tree texture dots ON the land, density varying along the ridge
      const dots = 12;
      for (let i = 0; i < dots; i++) {
        const t = 0.12 + 0.76 * (i / (dots - 1));
        const x = m.x0 + bw * t;
        const bump = ridgeH(t) * (0.72 + 0.28 * Math.abs(Math.sin(t * 9.3 + m.x1 * 0.01)));
        const dens = 0.55 + 0.45 * Math.sin(i * 2.7 + m.peak * 40);
        if (dens < 0.25) continue;
        const ty = hy - bh * bump * (0.25 + 0.6 * ((i * 13) % 7) / 7) - 3;
        const tr = 2 + (i % 3) * 0.9;
        ctx.fillStyle = treeCol;
        ctx.beginPath(); ctx.arc(x, ty, tr, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = treeLit;
        ctx.beginPath(); ctx.arc(x - tr * 0.35, ty - tr * 0.35, tr * 0.45, 0, Math.PI * 2); ctx.fill();
      }
    }
    // haze band at the waterline: translucent warm-grey gradient (palette horizon tint)
    const hz = ctx.createLinearGradient(0, hy - 26, 0, hy + 12);
    hz.addColorStop(0, `rgba(${hexRgb(palette.horizon)},0)`);
    hz.addColorStop(0.75, `rgba(${hexRgb(palette.horizon)},${stormy ? 0.34 : 0.22})`);
    hz.addColorStop(1, `rgba(${hexRgb(palette.horizon)},0)`);
    ctx.fillStyle = hz;
    ctx.fillRect(0, hy - 26, W, 38);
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
      // inner glow disc: cached radial gradient keyed by radius bucket, translated to the ring centre
      const gkey = 'rg' + Math.round(r);
      let gg = this._caches.get(gkey);
      if (!gg) {
        gg = ctx.createRadialGradient(0, 0, 1, 0, 0, r);
        gg.addColorStop(0, 'rgba(255,200,100,0.38)');
        gg.addColorStop(1, 'rgba(255,200,100,0)');
        if (this._caches.size > 96) this._caches.clear();
        this._caches.set(gkey, gg);
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.globalAlpha = pulse;
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.88, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // bright orange rim (opaque enough to read against any palette/weather)
      ctx.strokeStyle = ring.passed ? 'rgba(126,200,80,0.8)' : 'rgba(255,148,36,0.96)';
      ctx.lineWidth = Math.max(4, Math.min(22, r * 0.12));
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r, r * 0.88, 0, 0, Math.PI * 2);
      ctx.stroke();
      // soft hot inner rim (kept subtle so it never reads as an artifact inside the opening)
      ctx.strokeStyle = 'rgba(255,242,204,0.38)';
      ctx.lineWidth = Math.max(1, Math.min(6, r * 0.035));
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
      } else if (o.kind === 'dock') {
        // wooden dock platform on pilings
        const w = o.r * p.scale, d = o.h * p.scale;
        ctx.fillStyle = '#7a5c3e';
        ctx.fillRect(p.x - w / 2, p.y - d, w, d);
        ctx.fillStyle = '#5c4530';
        for (let i = 0; i < 5; i++) {
          const px = p.x - w / 2 + (i + 0.5) * (w / 5);
          ctx.fillRect(px - w * 0.03, p.y - d * 0.15, w * 0.06, d * 1.15);
        }
        ctx.strokeStyle = 'rgba(255,240,210,0.35)';
        ctx.lineWidth = Math.max(1, w * 0.02);
        ctx.strokeRect(p.x - w / 2, p.y - d, w, d);
      } else if (o.kind === 'crate') {
        const c = o.r * p.scale;
        ctx.fillStyle = '#a87c4f';
        ctx.fillRect(p.x - c / 2, p.y - c, c, c);
        ctx.strokeStyle = '#6b4a2e';
        ctx.lineWidth = Math.max(1, c * 0.08);
        ctx.strokeRect(p.x - c / 2, p.y - c, c, c);
        ctx.beginPath();
        ctx.moveTo(p.x - c / 2, p.y - c); ctx.lineTo(p.x + c / 2, p.y);
        ctx.moveTo(p.x + c / 2, p.y - c); ctx.lineTo(p.x - c / 2, p.y);
        ctx.stroke();
      }
    }
  }

  drawAircraft(W, H, camera, ac, spec, time) {
    const ctx = this.ctx;
    const p = projectSimple(camera, ac.pos.x, ac.pos.y, ac.pos.z, W, H);
    if (!p) return;
    // Chase scale: wingspan 2*2.45*s measures ~50% of frame width in flight.
    const scale = Math.max(20, p.scale * 2.9);
    const bank = ac.roll;
    const s = scale;
    ctx.save();
    ctx.translate(p.x, p.y);
    // soft blue-tinted shadow on the water beneath the plane: radial fade
    if (camera.mode === 'chase') {
      ctx.save();
      ctx.translate(s * 0.05, s * 1.95);
      ctx.scale(1, 0.26);
      const sg = ctx.createRadialGradient(0, 0, s * 0.12, 0, 0, s * 1.6);
      sg.addColorStop(0, 'rgba(10,28,52,0.32)');
      sg.addColorStop(0.55, 'rgba(10,28,52,0.14)');
      sg.addColorStop(1, 'rgba(10,28,52,0)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.arc(0, 0, s * 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.rotate(bank * 0.6);
    // --- FLOATPLANE FROM BEHIND (high wing, twin pontoons, small tail fin) ---
    // long tapered pontoons hanging below on struts: pointed front (away/up-screen), blunt stern (near)
    for (const fx of [-1.48, 1.02]) {
      const x = s * fx, wd = s * 0.22;
      const flG = ctx.createLinearGradient(x - wd, 0, x + wd, 0);
      flG.addColorStop(0, shade(spec.float, 0.85));
      flG.addColorStop(0.45, shade(spec.float, 1.32));
      flG.addColorStop(1, shade(spec.float, 0.95));
      ctx.fillStyle = flG;
      ctx.beginPath();
      ctx.moveTo(x, s * 0.56);                              // pointed bow (far, up-screen)
      ctx.quadraticCurveTo(x + wd, s * 0.9, x + wd, s * 1.3); // widens to mid-body
      ctx.lineTo(x + wd * 0.82, s * 1.52);
      ctx.quadraticCurveTo(x, s * 1.62, x - wd * 0.82, s * 1.52);
      ctx.lineTo(x - wd, s * 1.3);
      ctx.quadraticCurveTo(x - wd, s * 0.9, x, s * 0.56);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(8,20,35,0.65)';
      ctx.lineWidth = Math.max(1, s * 0.03);
      ctx.stroke();
      // opaque deck highlight + waterline shade
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.fillRect(x - wd * 0.42, s * 0.82, wd * 0.2, s * 0.66);
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillRect(x + wd * 0.22, s * 0.95, wd * 0.12, s * 0.42);
      ctx.fillStyle = 'rgba(8,20,35,0.35)';
      ctx.fillRect(x - wd * 0.8, s * 1.4, wd * 1.6, s * 0.06);
    }
    // struts: light blue-grey, thin, wing underside cleanly down to the float tops
    ctx.strokeStyle = 'rgba(150,178,208,0.85)';
    ctx.lineWidth = Math.max(1.5, s * 0.032);
    for (const fx of [-1.48, 1.02]) {
      const x = s * fx;
      ctx.beginPath(); ctx.moveTo(x * 0.72, -s * 0.12); ctx.lineTo(x, s * 0.62); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x * 0.9, -s * 0.1); ctx.lineTo(x, s * 0.98); ctx.stroke();
    }
    // fuselage: tapered hull nose away (top) -> tail near camera (bottom), cylindrical shading + darker underside
    const fg = ctx.createLinearGradient(-s * 0.34, 0, s * 0.34, 0);
    fg.addColorStop(0, shade(spec.body, 0.5));
    fg.addColorStop(0.35, spec.body);
    fg.addColorStop(0.68, shade(spec.body, 1.18));
    fg.addColorStop(1, shade(spec.body, 0.72));
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.18);
    ctx.quadraticCurveTo(s * 0.24, -s * 0.55, s * 0.3, s * 0.1);
    ctx.lineTo(s * 0.32, s * 0.98);
    ctx.lineTo(-s * 0.32, s * 0.98);
    ctx.lineTo(-s * 0.3, s * 0.1);
    ctx.quadraticCurveTo(-s * 0.24, -s * 0.55, 0, -s * 1.18);
    ctx.closePath();
    ctx.fill();
    // top sheen along the upper hull + belly shadow band (darker underside)
    ctx.fillStyle = 'rgba(255,220,170,0.20)';
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.08); ctx.quadraticCurveTo(s * 0.1, -s * 0.5, s * 0.06, s * 0.8);
    ctx.lineTo(-s * 0.06, s * 0.8); ctx.quadraticCurveTo(-s * 0.1, -s * 0.5, 0, -s * 1.08);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(10,18,32,0.38)';
    ctx.beginPath();
    ctx.moveTo(-s * 0.3, s * 0.45); ctx.quadraticCurveTo(s * 0.3, s * 0.45, s * 0.32, s * 0.98);
    ctx.lineTo(-s * 0.32, s * 0.98); ctx.closePath(); ctx.fill();
    // fuselage paint stripe (short, not a sail)
    ctx.fillStyle = spec.stripe;
    ctx.fillRect(-s * 0.11, -s * 0.42, s * 0.22, s * 1.05);
    // canopy bump on top of the fuselage (dark glass dome)
    ctx.fillStyle = 'rgba(18,34,50,0.9)';
    ctx.beginPath(); ctx.ellipse(0, -s * 0.72, s * 0.17, s * 0.13, 0, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(180,225,250,0.35)';
    ctx.beginPath(); ctx.ellipse(-s * 0.05, -s * 0.78, s * 0.05, s * 0.03, 0, Math.PI, Math.PI * 2); ctx.fill();
    // horizontal stabiliser near the tail
    ctx.fillStyle = shade(spec.body, 0.72);
    ctx.beginPath();
    ctx.moveTo(-s * 0.92, s * 0.86); ctx.lineTo(s * 0.92, s * 0.86); ctx.lineTo(s * 0.74, s * 1.06); ctx.lineTo(-s * 0.74, s * 1.06);
    ctx.closePath(); ctx.fill();
    // small vertical tail fin rising from the tail (much smaller than before)
    const tg = ctx.createLinearGradient(0, s * 0.34, 0, s * 0.9);
    tg.addColorStop(0, shade(spec.trim, 1.15)); tg.addColorStop(1, shade(spec.trim, 0.6));
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(-s * 0.04, s * 0.88); ctx.lineTo(0, s * 0.42); ctx.lineTo(s * 0.13, s * 0.42); ctx.lineTo(s * 0.17, s * 0.88);
    ctx.closePath(); ctx.fill();
    // HIGH WING mounted ABOVE the fuselage line: straight, rounded tips, slight dihedral, shaded top/underside
    const wingG = ctx.createLinearGradient(0, -s * 0.58, 0, -s * 0.14);
    wingG.addColorStop(0, shade(spec.body, 1.22));
    wingG.addColorStop(0.5, spec.body);
    wingG.addColorStop(1, shade(spec.body, 0.66));
    ctx.fillStyle = wingG;
    ctx.beginPath();
    ctx.moveTo(-s * 2.16, -s * 0.46);                        // left tip top (rounded start)
    ctx.quadraticCurveTo(-s * 2.45, -s * 0.44, -s * 2.45, -s * 0.34);
    ctx.quadraticCurveTo(-s * 2.45, -s * 0.22, -s * 2.16, -s * 0.22);
    ctx.lineTo(-s * 0.32, -s * 0.14);
    ctx.lineTo(s * 0.32, -s * 0.14);
    ctx.lineTo(s * 2.16, -s * 0.22);
    ctx.quadraticCurveTo(s * 2.45, -s * 0.22, s * 2.45, -s * 0.34);
    ctx.quadraticCurveTo(s * 2.45, -s * 0.44, s * 2.16, -s * 0.46);
    ctx.closePath();
    ctx.fill();
    // wing underside shadow band + orange wingtip blocks
    ctx.fillStyle = 'rgba(10,18,32,0.28)';
    ctx.fillRect(-s * 2.15, -s * 0.24, s * 4.3, s * 0.08);
    ctx.fillStyle = spec.stripe;
    ctx.beginPath(); ctx.ellipse(-s * 2.3, -s * 0.34, s * 0.2, s * 0.12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(s * 2.3, -s * 0.34, s * 0.2, s * 0.12, 0, 0, Math.PI * 2); ctx.fill();
    // prop: translucent blurred disc around the nose axis + small spinner hub
    const pr = s * 0.52;
    const pg = ctx.createRadialGradient(0, -s * 1.14, 2, 0, -s * 1.14, pr);
    pg.addColorStop(0, 'rgba(255,255,255,0.36)');
    pg.addColorStop(0.7, 'rgba(220,235,250,0.15)');
    pg.addColorStop(1, 'rgba(220,235,250,0)');
    ctx.fillStyle = pg;
    ctx.beginPath(); ctx.ellipse(0, -s * 1.14, pr, pr * 0.9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = Math.max(1, s * 0.035);
    ctx.beginPath(); ctx.ellipse(0, -s * 1.14, pr * 0.8, pr * 0.72, time * 6, 0.25, 1.45); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, -s * 1.14, pr * 0.8, pr * 0.72, time * 6 + Math.PI, 0.25, 1.45); ctx.stroke();
    ctx.fillStyle = spec.trim;
    ctx.beginPath(); ctx.arc(0, -s * 1.14, s * 0.13, 0, Math.PI * 2); ctx.fill();
    // nav lights: red port wingtip, green starboard wingtip (no stray white dot)
    const nlR = Math.max(2.5, s * 0.11);
    ctx.fillStyle = '#ff3030'; ctx.beginPath(); ctx.arc(-s * 2.45, -s * 0.34, nlR, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#30ff30'; ctx.beginPath(); ctx.arc(s * 2.45, -s * 0.34, nlR, 0, Math.PI * 2); ctx.fill();
    // warm sunset rim highlight along the wing leading edge (top) and fuselage top edges
    ctx.strokeStyle = 'rgba(255,176,84,0.52)';
    ctx.lineWidth = Math.max(1.2, s * 0.04);
    ctx.beginPath();
    ctx.moveTo(-s * 2.4, -s * 0.36);
    ctx.quadraticCurveTo(-s * 2.45, -s * 0.44, -s * 2.16, -s * 0.47);
    ctx.lineTo(-s * 0.3, -s * 0.34);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s * 2.4, -s * 0.36);
    ctx.quadraticCurveTo(s * 2.45, -s * 0.44, s * 2.16, -s * 0.47);
    ctx.lineTo(s * 0.3, -s * 0.34);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,176,84,0.62)';
    ctx.lineWidth = Math.max(1, s * 0.045);
    ctx.beginPath();
    ctx.moveTo(-s * 0.3, s * 0.1); ctx.quadraticCurveTo(-s * 0.24, -s * 0.55, 0, -s * 1.1); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s * 0.3, s * 0.1); ctx.quadraticCurveTo(s * 0.24, -s * 0.55, 0, -s * 1.1); ctx.stroke();
    // warm glow rim on the fin top
    ctx.strokeStyle = 'rgba(255,196,110,0.7)';
    ctx.lineWidth = Math.max(1.2, s * 0.045);
    ctx.beginPath(); ctx.moveTo(0, s * 0.42); ctx.lineTo(s * 0.13, s * 0.42); ctx.stroke();
    ctx.restore();
  }

  /** Side profile for the landing shot: high-wing floatplane, nose right, floats on the waterline. */
  drawAircraftSide(W, H, camera, ac, spec, time) {
    const ctx = this.ctx;
    const s = Math.max(24, W * 0.07);       // fuselage ~43% of frame width
    const px = W / 2, py = H * 0.56;
    ctx.save();
    ctx.translate(px, py);
    // --- soft radial water shadow under the floats ---
    ctx.save();
    ctx.translate(0, s * 1.5);
    ctx.scale(1, 0.22);
    const sg = ctx.createRadialGradient(0, 0, s * 0.3, 0, 0, s * 2.9);
    sg.addColorStop(0, 'rgba(10,28,52,0.32)');
    sg.addColorStop(1, 'rgba(10,28,52,0)');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.arc(0, 0, s * 2.9, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // --- long tapered pontoons with a step; far float darker and slightly higher ---
    const pont = (yTop, col, k) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(-s * 1.5 * k, yTop);
      ctx.lineTo(s * 1.5 * k, yTop);
      ctx.quadraticCurveTo(s * 1.95 * k, yTop + s * 0.02, s * 2.08 * k, yTop + s * 0.2);
      ctx.lineTo(s * 1.88 * k, yTop + s * 0.34);
      ctx.lineTo(s * 0.22 * k, yTop + s * 0.34);
      ctx.lineTo(s * 0.22 * k, yTop + s * 0.24);
      ctx.lineTo(-s * 1.25 * k, yTop + s * 0.24);
      ctx.quadraticCurveTo(-s * 1.55 * k, yTop + s * 0.18, -s * 1.5 * k, yTop);
      ctx.closePath();
      ctx.fill();
    };
    pont(s * 1.12, shade(spec.float, 0.72), 0.86);
    pont(s * 1.26, spec.float, 1.0);
    // bow highlight along the near pontoon deck
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(-s * 1.2, s * 1.31, s * 2.6, s * 0.07);
    // --- angled float struts up to the wing and lower fuselage ---
    ctx.strokeStyle = shade(spec.body, 0.62);
    ctx.lineWidth = Math.max(2, s * 0.055);
    for (const [fx, tx] of [[1.25, 1.55], [-0.7, -0.95]]) {
      ctx.beginPath(); ctx.moveTo(s * fx, s * 1.26); ctx.lineTo(s * tx, s * -0.02); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(s * 0.2, s * 1.26); ctx.lineTo(s * 0.4, s * 0.45); ctx.stroke();
    // --- fuselage: tapered hull, nose right, cylindrical shading ---
    const fg = ctx.createLinearGradient(0, -s * 0.5, 0, s * 0.5);
    fg.addColorStop(0, shade(spec.body, 1.25));
    fg.addColorStop(0.45, spec.body);
    fg.addColorStop(1, shade(spec.body, 0.6));
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-s * 2.9, -s * 0.1);
    ctx.quadraticCurveTo(-s * 2.4, -s * 0.42, -s * 1.6, -s * 0.48);
    ctx.quadraticCurveTo(-s * 0.4, -s * 0.62, s * 1.2, -s * 0.48);
    ctx.quadraticCurveTo(s * 2.4, -s * 0.34, s * 3.05, -s * 0.06);
    ctx.lineTo(s * 3.05, s * 0.16);
    ctx.quadraticCurveTo(s * 2.2, s * 0.44, s * 1.0, s * 0.48);
    ctx.quadraticCurveTo(-s * 0.6, s * 0.56, -s * 1.8, s * 0.34);
    ctx.quadraticCurveTo(-s * 2.6, s * 0.18, -s * 2.9, s * 0.14);
    ctx.closePath();
    ctx.fill();
    // --- high wing mounted ON TOP of the fuselage: tapered airfoil with shading ---
    const wg = ctx.createLinearGradient(0, -s * 1.3, 0, -s * 0.9);
    wg.addColorStop(0, shade(spec.body, 0.98));
    wg.addColorStop(0.55, shade(spec.body, 0.82));
    wg.addColorStop(1, shade(spec.body, 0.62));
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(-s * 1.6, -s * 1.02);                          // trailing edge rear (left), ~70% length
    ctx.quadraticCurveTo(-s * 0.8, -s * 1.28, s * 0.1, -s * 1.26); // cambered top surface
    ctx.quadraticCurveTo(s * 0.75, -s * 1.22, s * 1.16, -s * 1.08); // tapered leading shoulder
    ctx.quadraticCurveTo(s * 1.3, -s * 1.0, s * 1.1, -s * 0.9);   // rounded tip
    ctx.quadraticCurveTo(s * 0.3, -s * 0.98, -s * 0.6, -s * 1.0);  // underside
    ctx.lineTo(-s * 1.6, -s * 0.92);
    ctx.closePath();
    ctx.fill();
    // wing underside shade band (separates the wing from the fuselage)
    ctx.fillStyle = 'rgba(10,18,32,0.4)';
    ctx.beginPath(); ctx.moveTo(-s * 1.5, -s * 0.96); ctx.lineTo(s * 0.95, -s * 0.92); ctx.lineTo(s * 1.08, -s * 0.87); ctx.lineTo(-s * 1.55, -s * 0.89); ctx.closePath(); ctx.fill();
    // two struts bridging the visible gap from wing underside down to the cabin roof
    ctx.strokeStyle = 'rgba(140,165,195,0.85)';
    ctx.lineWidth = Math.max(1.5, s * 0.035);
    ctx.beginPath(); ctx.moveTo(-s * 0.75, -s * 0.94); ctx.lineTo(-s * 0.45, -s * 0.45); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(s * 0.5, -s * 0.94); ctx.lineTo(s * 0.55, -s * 0.45); ctx.stroke();
    // orange wingtip stripe near the leading edge
    ctx.fillStyle = spec.stripe;
    ctx.fillRect(s * 0.72, -s * 1.2, s * 0.36, s * 0.1);
    ctx.fillStyle = spec.stripe;
    ctx.fillRect(s * 1.0, -s * 0.9, s * 0.5, s * 0.12);
    // --- cockpit windows (dark glass) + cabin door outline ---
    ctx.fillStyle = 'rgba(22,38,54,0.92)';
    ctx.beginPath();
    ctx.moveTo(s * 1.35, -s * 0.5);
    ctx.lineTo(s * 2.55, -s * 0.34);
    ctx.lineTo(s * 2.55, -s * 0.14);
    ctx.lineTo(s * 1.35, -s * 0.14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(s * 1.45, -s * 0.46); ctx.lineTo(s * 2.45, -s * 0.32); ctx.lineTo(s * 2.45, -s * 0.28); ctx.lineTo(s * 1.45, -s * 0.42); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = shade(spec.body, 0.55);
    ctx.lineWidth = Math.max(1.5, s * 0.04);
    ctx.strokeRect(s * 0.35, -s * 0.38, s * 0.62, s * 0.62);
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillRect(s * 0.7, -s * 0.12, s * 0.1, s * 0.06);
    // --- fuselage side paint stripe ---
    ctx.fillStyle = spec.stripe;
    ctx.fillRect(-s * 2.2, s * 0.04, s * 4.5, s * 0.14);
    // --- vertical tail fin: smaller shaded gradient, not a flat slab ---
    const tg = ctx.createLinearGradient(-s * 2.8, -s * 1.25, -s * 2.0, -s * 0.3);
    tg.addColorStop(0, shade(spec.trim, 1.25));
    tg.addColorStop(0.5, spec.trim);
    tg.addColorStop(1, shade(spec.trim, 0.55));
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(-s * 2.8, -s * 0.36);
    ctx.quadraticCurveTo(-s * 2.66, -s * 1.0, -s * 2.5, -s * 1.28);   // swept leading edge up to fin top
    ctx.lineTo(-s * 2.14, -s * 1.28);
    ctx.quadraticCurveTo(-s * 2.02, -s * 0.8, -s * 1.96, -s * 0.4);   // rudder trailing edge
    ctx.closePath();
    ctx.fill();
    // rudder hinge line + top cap highlight
    ctx.strokeStyle = 'rgba(10,18,32,0.45)';
    ctx.lineWidth = Math.max(1.2, s * 0.035);
    ctx.beginPath(); ctx.moveTo(-s * 2.36, -s * 1.22); ctx.lineTo(-s * 2.24, -s * 0.42); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,176,84,0.85)';
    ctx.lineWidth = Math.max(1.5, s * 0.05);
    ctx.beginPath(); ctx.moveTo(-s * 2.5, -s * 1.28); ctx.lineTo(-s * 2.14, -s * 1.28); ctx.stroke();
    // tail stabiliser
    ctx.fillStyle = shade(spec.body, 0.72);
    ctx.beginPath();
    ctx.moveTo(-s * 2.9, s * 0.02);
    ctx.lineTo(-s * 2.35, -s * 0.12);
    ctx.lineTo(-s * 2.35, s * 0.1);
    ctx.lineTo(-s * 2.9, s * 0.24);
    ctx.closePath();
    ctx.fill();
    // --- engine cowl, spinner hub, vertical translucent prop-blur disc at the nose ---
    ctx.fillStyle = shade(spec.body, 0.82);
    ctx.beginPath(); ctx.arc(s * 3.08, s * 0.05, s * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(235,245,255,0.34)';
    ctx.beginPath(); ctx.ellipse(s * 3.32, s * 0.05, s * 0.2, s * 0.98, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = Math.max(1.2, s * 0.045);
    ctx.beginPath(); ctx.ellipse(s * 3.32, s * 0.05, s * 0.2, s * 0.98, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath(); ctx.ellipse(s * 3.32, s * 0.05, s * 0.1, s * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = spec.trim;
    ctx.beginPath(); ctx.arc(s * 3.3, s * 0.05, s * 0.11, 0, Math.PI * 2); ctx.fill();
    // golden rim light along the cabin roof and wing leading edge
    ctx.strokeStyle = 'rgba(255,220,150,0.9)';
    ctx.lineWidth = Math.max(1.5, s * 0.06);
    ctx.beginPath();
    ctx.moveTo(-s * 1.6, -s * 0.48);
    ctx.quadraticCurveTo(-s * 0.4, -s * 0.62, s * 1.2, -s * 0.48);
    ctx.quadraticCurveTo(s * 2.4, -s * 0.34, s * 3.05, -s * 0.06);
    ctx.stroke();
    // nav light + strobe
    const nlR = Math.max(2, s * 0.1);
    ctx.fillStyle = '#ff3030'; ctx.beginPath(); ctx.arc(-s * 2.15, -s * 0.56, nlR, 0, Math.PI * 2); ctx.fill();
    if (Math.sin(time * 6) > 0.3) {
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-s * 2.5, -s * 0.92, Math.max(2, s * 0.08), 0, Math.PI * 2); ctx.fill();
    }
    // spray: fine fan droplets kicked up from both floats on the waterline (no giant bubbles)
    for (const bx of [-s * 1.0, s * 0.45]) {
      for (let i = 0; i < 12; i++) {
        const ang = 0.35 + i * 0.14;
        const d = s * (0.16 + 0.55 * ((i * 17) % 9) / 9);
        const dx = bx - Math.cos(ang) * d;
        const dy = s * 1.44 - Math.sin(ang) * d;
        ctx.fillStyle = `rgba(226,244,252,${0.4 + 0.35 * ((i * 31) % 5) / 5})`;
        ctx.beginPath(); ctx.arc(dx, dy, Math.max(1, s * 0.028), 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
    // dotted glide path from the nose down toward the dock on the right
    ctx.save();
    ctx.strokeStyle = 'rgba(255,210,127,0.8)';
    ctx.setLineDash([5, 7]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + s * 3.25, py - s * 0.12);
    ctx.quadraticCurveTo(px + s * 4.3, py + s * 0.28, px + s * 4.62, py + s * 0.42);
    ctx.stroke();
    ctx.restore();
  }

  /** Top-down plan view for the map camera: nose up-screen, wings span left/right. */
  drawAircraftTop(W, H, camera, ac, spec, time) {
    const ctx = this.ctx;
    const s = Math.max(20, W * 0.045); // wingspan ~22% of frame width
    const px = W * 0.5, py = H * 0.68;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ac.roll * 0.25);
    // soft shadow ellipse under the fuselage on the water
    ctx.save();
    ctx.translate(s * 0.1, s * 0.3); ctx.scale(1, 1.6);
    const sg = ctx.createRadialGradient(0, 0, s * 0.2, 0, 0, s * 1.4);
    sg.addColorStop(0, 'rgba(8,20,35,0.32)'); sg.addColorStop(1, 'rgba(8,20,35,0)');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, 0, s * 1.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // main wings: long swept shapes, far wing slightly darker
    ctx.fillStyle = shade(spec.body, 0.9);
    ctx.beginPath();
    ctx.moveTo(-s * 0.35, -s * 0.35); ctx.lineTo(-s * 2.45, s * 0.1); ctx.lineTo(-s * 2.45, s * 0.5); ctx.lineTo(-s * 0.3, s * 0.35); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(s * 0.35, -s * 0.35); ctx.lineTo(s * 2.45, s * 0.1); ctx.lineTo(s * 2.45, s * 0.5); ctx.lineTo(s * 0.3, s * 0.35); ctx.closePath(); ctx.fill();
    // wing tip stripes
    ctx.fillStyle = spec.stripe;
    ctx.fillRect(-s * 2.25, s * 0.12, s * 0.6, s * 0.18);
    ctx.fillRect(s * 1.65, s * 0.12, s * 0.6, s * 0.18);
    // strut hints from wing to floats (two angled lines)
    ctx.strokeStyle = shade(spec.body, 0.6);
    ctx.lineWidth = Math.max(1.5, s * 0.05);
    for (const fx of [-1.25, 1.25]) {
      ctx.beginPath(); ctx.moveTo(s * fx * 0.8, s * 0.2); ctx.lineTo(s * fx * 1.2, s * 0.7); ctx.stroke();
    }
    // twin floats seen from above
    for (const fx of [-1.75, 1.3]) {
      const x = s * fx;
      ctx.fillStyle = spec.float;
      ctx.beginPath();
      ctx.moveTo(x - s * 0.22, -s * 1.3);
      ctx.quadraticCurveTo(x - s * 0.28, -s * 0.6, x - s * 0.28, s * 0.4);
      ctx.quadraticCurveTo(x - s * 0.28, s * 1.25, x + s * 0.28, s * 1.25);
      ctx.quadraticCurveTo(x + s * 0.28, s * 0.4, x + s * 0.28, -s * 0.6);
      ctx.quadraticCurveTo(x + s * 0.28, -s * 1.3, x - s * 0.22, -s * 1.3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fillRect(x - s * 0.18, -s * 1.15, s * 0.12, s * 2.1);
    }
    // fuselage: nose tip up-screen, tail boom down-screen, cylindrical shading across the width
    const fg = ctx.createLinearGradient(-s * 0.34, 0, s * 0.34, 0);
    fg.addColorStop(0, shade(spec.body, 0.55)); fg.addColorStop(0.45, spec.body); fg.addColorStop(1, shade(spec.body, 1.2));
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.6);
    ctx.quadraticCurveTo(s * 0.3, -s * 1, s * 0.34, -s * 0.4);
    ctx.lineTo(s * 0.34, s * 1);
    ctx.lineTo(s * 0.14, s * 1);
    ctx.lineTo(-s * 0.14, s * 1);
    ctx.lineTo(-s * 0.34, s * 1);
    ctx.quadraticCurveTo(-s * 0.3, -s * 1, 0, -s * 1.6);
    ctx.closePath();
    ctx.fill();
    // fuselage centre stripe
    ctx.fillStyle = spec.stripe;
    ctx.fillRect(-s * 0.12, -s * 0.9, s * 0.24, s * 1.7);
    // cockpit canopy glass near the front third
    const cg = ctx.createLinearGradient(0, -s * 1.5, 0, -s * 1.0);
    cg.addColorStop(0, 'rgba(190,235,255,0.9)'); cg.addColorStop(1, 'rgba(70,140,190,0.8)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(s * 0.2, -s * 1.35); ctx.lineTo(s * 0.2, -s * 0.9); ctx.lineTo(-s * 0.2, -s * 0.9); ctx.lineTo(-s * 0.2, -s * 1.35); ctx.closePath(); ctx.fill();
    // horizontal stabiliser + thin fin line at the tail
    ctx.fillStyle = shade(spec.body, 0.75);
    ctx.beginPath();
    ctx.moveTo(-s * 0.85, s * 0.85); ctx.lineTo(s * 0.85, s * 0.85); ctx.lineTo(s * 0.7, s * 1.05); ctx.lineTo(-s * 0.7, s * 1.05); ctx.closePath(); ctx.fill();
    ctx.fillStyle = spec.trim;
    ctx.fillRect(-s * 0.06, s * 0.9, s * 0.12, s * 0.7);
    // engine nacelle + prop blur disc at the nose
    ctx.fillStyle = shade(spec.body, 0.8);
    ctx.beginPath(); ctx.arc(0, -s * 1.62, s * 0.3, 0, Math.PI * 2); ctx.fill();
    const pr = s * 0.7;
    const pg = ctx.createRadialGradient(0, -s * 1.62, 1, 0, -s * 1.62, pr);
    pg.addColorStop(0, 'rgba(255,255,255,0.4)'); pg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = pg;
    ctx.beginPath(); ctx.ellipse(0, -s * 1.62, pr, pr * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = spec.trim;
    ctx.beginPath(); ctx.arc(0, -s * 1.62, s * 0.11, 0, Math.PI * 2); ctx.fill();
    // nav lights: red port wingtip, green starboard wingtip, white tail strobe
    const nlR = Math.max(2.5, s * 0.12);
    ctx.fillStyle = '#ff3030'; ctx.beginPath(); ctx.arc(-s * 2.45, s * 0.3, nlR, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#30ff30'; ctx.beginPath(); ctx.arc(s * 2.45, s * 0.3, nlR, 0, Math.PI * 2); ctx.fill();
    if (Math.sin(time * 6) > 0.3) {
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, s * 1.62, Math.max(2.5, s * 0.09), 0, Math.PI * 2); ctx.fill();
    }
    // golden rim light along the leading edges
    ctx.strokeStyle = 'rgba(255,220,150,0.9)';
    ctx.lineWidth = Math.max(1.5, s * 0.06);
    ctx.beginPath();
    ctx.moveTo(-s * 2.45, s * 0.1); ctx.lineTo(-s * 0.3, -s * 0.35); ctx.lineTo(0, -s * 1.6); ctx.lineTo(s * 0.3, -s * 0.35); ctx.lineTo(s * 2.45, s * 0.1); ctx.stroke();
    ctx.restore();
  }

  drawParticles(W, H, effects, camera, palette) {
    const ctx = this.ctx;
    for (const p of effects.spray) {
      const q = projectSimple(camera, p.x, p.y, p.z, W, H);
      if (!q || q.depth > 800) continue;
      const s = Math.min(5, Math.max(1.5, p.size * q.scale * 0.65));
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
    const ph = H * 0.22;
    const top = H - ph;
    // instrument panel with a subtle vertical gradient
    const pg = ctx.createLinearGradient(0, top, 0, H);
    pg.addColorStop(0, '#141e28');
    pg.addColorStop(1, '#080e16');
    ctx.fillStyle = pg;
    ctx.fillRect(0, top, W, ph);
    // glareshield lip across the top of the panel
    ctx.fillStyle = '#0a121c';
    ctx.fillRect(0, top - 12, W, 20);
    ctx.strokeStyle = 'rgba(159,216,239,0.35)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, top - 12); ctx.lineTo(W, top - 12); ctx.stroke();
    // gauge cluster (right of the HUD tide card): 4 lit round gauges with needles
    const gy = top + ph * 0.44;
    const gauges = [
      { x: W * 0.30, label: 'SPD', frac: clamp(ac.speedKmh / 320, 0, 1), col: '#ffd27f' },
      { x: W * 0.40, label: 'ALT', frac: clamp(ac.pos.y / 60, 0, 1), col: '#ffd27f' },
      { x: W * 0.50, label: 'HDG', frac: ((ac.yaw / (Math.PI * 2)) % 1 + 1) % 1, col: '#9fd8ef' },
      { x: W * 0.60, label: 'THR', frac: clamp(ac.throttle, 0, 1), col: '#7ec850' },
    ];
    for (const g of gauges) {
      const r = ph * 0.28;
      const bg = ctx.createRadialGradient(g.x - r * 0.3, gy - r * 0.3, r * 0.1, g.x, gy, r);
      bg.addColorStop(0, '#243440'); bg.addColorStop(1, '#0c141c');
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.arc(g.x, gy, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(159,216,239,0.55)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(g.x, gy, r, 0, Math.PI * 2); ctx.stroke();
      // lit arc
      ctx.strokeStyle = g.col; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(g.x, gy, r * 0.82, Math.PI * 0.75, Math.PI * 0.75 + g.frac * Math.PI * 1.5); ctx.stroke();
      // tick marks
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1;
      for (let i = 0; i < 6; i++) {
        const a = Math.PI * 0.75 + (i / 5) * Math.PI * 1.5;
        ctx.beginPath();
        ctx.moveTo(g.x + Math.cos(a) * r * 0.64, gy + Math.sin(a) * r * 0.64);
        ctx.lineTo(g.x + Math.cos(a) * r * 0.74, gy + Math.sin(a) * r * 0.74);
        ctx.stroke();
      }
      // red needle + hub
      const na = Math.PI * 0.75 + g.frac * Math.PI * 1.5;
      ctx.strokeStyle = '#ff5e62'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(g.x, gy); ctx.lineTo(g.x + Math.cos(na) * r * 0.68, gy + Math.sin(na) * r * 0.68); ctx.stroke();
      ctx.fillStyle = '#e8ecf2';
      ctx.beginPath(); ctx.arc(g.x, gy, r * 0.12, 0, Math.PI * 2); ctx.fill();
      // label
      ctx.fillStyle = '#9fd8ef'; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center';
      ctx.fillText(g.label, g.x, gy + r + 15);
    }
    // throttle quadrant hint on the right side of the panel
    const qx = W * 0.72, qy = top + ph * 0.2;
    ctx.fillStyle = '#0a121c';
    ctx.fillRect(qx, qy, 26, ph * 0.52);
    ctx.strokeStyle = 'rgba(159,216,239,0.4)'; ctx.lineWidth = 1; ctx.strokeRect(qx, qy, 26, ph * 0.52);
    ctx.fillStyle = '#ffd27f';
    ctx.fillRect(qx - 6, qy + (1 - clamp(ac.throttle, 0, 1)) * ph * 0.44, 38, 10);
    ctx.fillStyle = '#9fd8ef'; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center';
    ctx.fillText('THR', qx + 13, qy + ph * 0.52 + 15);
    // windshield droplets in rain
    if (rain) {
      ctx.fillStyle = 'rgba(207,227,242,0.35)';
      for (let i = 0; i < 26; i++) {
        const x = (i * 131.7) % W, y = (i * 71.3 + time * 40) % (H - ph);
        ctx.beginPath(); ctx.arc(x, y, 1.5 + (i % 3), 0, Math.PI * 2); ctx.fill();
      }
    }
    // subtle diagonal glass reflection streak across the windscreen (upper-left)
    ctx.save();
    const refG = ctx.createLinearGradient(W * 0.14, 0, W * 0.32, H * 0.78);
    refG.addColorStop(0, 'rgba(255,255,255,0.10)');
    refG.addColorStop(0.5, 'rgba(255,255,255,0.04)');
    refG.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = refG;
    ctx.beginPath();
    ctx.moveTo(W * 0.16, 0); ctx.lineTo(W * 0.26, 0); ctx.lineTo(W * 0.42, H * 0.78); ctx.lineTo(W * 0.32, H * 0.78);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    // thick charcoal canopy struts: A-pillars with inner frame and top bow
    const strutCol = '#17191d';
    ctx.fillStyle = strutCol;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.075, 0); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W * 0.925, 0); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(23,25,29,0.92)';
    ctx.beginPath(); ctx.moveTo(W * 0.075, 0); ctx.lineTo(W * 0.105, 0); ctx.lineTo(W * 0.03, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(W * 0.925, 0); ctx.lineTo(W * 0.895, 0); ctx.lineTo(W * 0.97, H); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    // top canopy bow
    ctx.strokeStyle = strutCol; ctx.lineWidth = 16;
    ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(W, 8); ctx.stroke();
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
