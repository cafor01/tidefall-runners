// hud.js — in-canvas HUD: altitude tape (left), speed gauge (right), heading compass (top-centre),
// tide countdown ring + cargo/hull (bottom-left), next-ring arrow + distance, score/combo.
// Brightness is kept high: dark translucent panels with crisp white/amber text and lit accents.

export class Hud {
  draw(ctx, W, H, state) {
    const { aircraft, world, mission, score, combo, timeLeft, nextRing, camera } = state;
    ctx.save();
    ctx.textBaseline = 'middle';

    // ---- top-centre heading compass ----
    const cw = Math.min(360, W * 0.34);
    panel(ctx, (W - cw) / 2, 14, cw, 40);
    const hdg = ((aircraft.yaw * 180 / Math.PI) % 360 + 360) % 360;
    ctx.fillStyle = '#ffd27f';
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`HDG ${String(Math.round(hdg)).padStart(3, '0')}°`, W / 2, 28);
    // cardinal letters N/E/S/W at fixed positions
    ctx.font = 'bold 11px monospace';
    ctx.fillStyle = '#9fd8ef';
    const cardinals = [['N', 0], ['E', 90], ['S', 180], ['W', 270]];
    for (const [label, deg] of cardinals) {
      let rel = ((deg - hdg + 540) % 360) - 180; // signed offset from heading
      if (Math.abs(rel) > 90) continue;
      const x = W / 2 + (rel / 90) * (cw / 2);
      ctx.fillText(label, x, 44);
    }
    // tick marks
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    for (let i = -4; i <= 4; i++) {
      const x = W / 2 + i * (cw / 9);
      ctx.beginPath(); ctx.moveTo(x, 48); ctx.lineTo(x, 54); ctx.stroke();
    }

    // ---- left altitude tape ----
    const alt = Math.max(0, aircraft.pos.y);
    panel(ctx, 14, H / 2 - 110, 74, 220);
    ctx.fillStyle = '#9fd8ef';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('ALT', 22, H / 2 - 92);
    ctx.font = 'bold 22px monospace';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${Math.round(alt)}m`, 22, H / 2 - 66);
    ctx.strokeStyle = 'rgba(159,216,239,0.6)';
    for (let i = 0; i < 9; i++) {
      const y = H / 2 - 40 + i * 20;
      ctx.beginPath(); ctx.moveTo(22, y); ctx.lineTo(i % 2 ? 34 : 44, y); ctx.stroke();
    }
    // altitude marker
    const amY = H / 2 - 40 + clamp((alt % 20) / 20, 0, 1) * 160;
    ctx.fillStyle = '#ffd27f';
    ctx.fillRect(46, amY - 2, 14, 4);

    // ---- right speed gauge ----
    const spd = Math.round(aircraft.speedKmh);
    panel(ctx, W - 88, H / 2 - 110, 74, 220);
    ctx.fillStyle = '#9fd8ef';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('SPD', W - 80, H / 2 - 92);
    ctx.font = 'bold 22px monospace';
    ctx.fillStyle = spd < 95 ? '#ff5e62' : '#ffffff';
    ctx.fillText(`${spd}`, W - 80, H / 2 - 66);
    ctx.font = '11px monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText('km/h', W - 80, H / 2 - 48);
    // throttle bar
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(W - 80, H / 2 - 20, 58, 8);
    ctx.fillStyle = '#ffd27f';
    ctx.fillRect(W - 80, H / 2 - 20, 58 * aircraft.throttle, 8);

    // ---- bottom-left: tide ring + cargo/hull ----
    const bx = 14, by = H - 118, bw = 268;
    panel(ctx, bx, by, bw, 104);
    const cx = bx + 34, cy = by + 34, rr = 22;
    const frac = clamp(timeLeft / mission.tidePeriod, 0, 1);
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = frac < 0.25 ? '#ff5e62' : '#ffd27f';
    ctx.beginPath(); ctx.arc(cx, cy, rr, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center';
    ctx.fillText(`${Math.ceil(timeLeft)}s`, cx, cy);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9fd8ef'; ctx.font = 'bold 11px monospace';
    ctx.fillText(`TIDE ${mission.name.toUpperCase()}`, bx + 66, by + 16);
    ctx.fillStyle = '#ffffff'; ctx.font = '11px monospace';
    ctx.fillText(`CARGO ${mission.cargoKg}kg  DELIV ${state.deliveries}/${mission.deliveries}`, bx + 66, by + 34);
    // hull bar
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(bx + 10, by + 58, 248, 8);
    ctx.fillStyle = aircraft.hull > 40 ? '#7ec850' : '#ff5e62';
    ctx.fillRect(bx + 10, by + 58, 248 * (aircraft.hull / 100), 8);
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.font = '10px monospace';
    ctx.fillText(`HULL ${Math.round(aircraft.hull)}%   FUEL ${Math.round(aircraft.fuel)}%`, bx + 10, by + 82);
    ctx.fillText(`SCORE ${score}${combo > 1 ? `  x${combo}` : ''}`, bx + 10, by + 96);

    // ---- next-ring arrow + distance ----
    if (nextRing && camera.mode !== 'map') {
      const p = projectToScreen(camera, nextRing.x, nextRing.y, nextRing.z, W, H);
      if (p) {
        const dist = Math.hypot(nextRing.x - aircraft.pos.x, nextRing.y - aircraft.pos.y, nextRing.z - aircraft.pos.z);
        const rr = nextRing.radius * (p.scale ?? 10);
        ctx.strokeStyle = '#ffd27f'; ctx.lineWidth = 2;
        // small chevron above the ring's top edge (keeps the plane/ring opening clear)
        const cy = p.y - rr * 0.95 - 8;
        ctx.beginPath(); ctx.moveTo(p.x - 6, cy - 6); ctx.lineTo(p.x, cy); ctx.lineTo(p.x + 6, cy - 6); ctx.stroke();
        ctx.fillStyle = '#ffd27f'; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center';
        ctx.fillText(`${Math.round(dist)}m`, p.x, cy - 14);
      }
    }

    // stall warning flash
    if (aircraft.stallTimer > 0.15) {
      ctx.fillStyle = `rgba(255,94,98,${0.5 + 0.5 * Math.sin(state.time * 12)})`;
      ctx.font = 'bold 20px monospace'; ctx.textAlign = 'center';
      ctx.fillText('STALL — NOSE DOWN', W / 2, H * 0.3);
    }
    // low fuel warning
    if (aircraft.fuel < 20) {
      ctx.fillStyle = `rgba(255,94,98,${0.6 + 0.4 * Math.sin(state.time * 8)})`;
      ctx.font = 'bold 16px monospace'; ctx.textAlign = 'center';
      ctx.fillText(`LOW FUEL ${Math.round(aircraft.fuel)}%`, W / 2, H * 0.38);
    }
    // vertical speed chip below the altitude tape (fully clear of the ALT panel)
    const vs = aircraft.vel.y;
    panel(ctx, 14, H / 2 + 118, 140, 36);
    ctx.fillStyle = '#9fd8ef'; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'left';
    ctx.fillText('V/S', 22, H / 2 + 136);
    ctx.fillStyle = vs >= 0 ? '#7ec850' : '#ff5e62';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(`${vs >= 0 ? '+' : ''}${Math.round(vs * 60)} m/min`, 48, H / 2 + 136);
    ctx.restore();
  }
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(6,14,26,0.55)';
  roundRect(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(159,216,239,0.35)';
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 6);
  ctx.stroke();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function projectToScreen(cam, wx, wy, wz, W, H) {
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
  return { x: sx, y: syy, scale: f };
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
