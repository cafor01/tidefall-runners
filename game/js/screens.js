// screens.js — title/menu (mission + aircraft select), pause overlay, results overlay.
// Drawn in-canvas; keyboard navigation: Up/Down to move selection, Enter to confirm, Esc back.

export class Screens {
  constructor() {
    this.missionIndex = 0;
    this.aircraftIndex = 0;
    this.paused = false;
    this.result = null; // {win, stars, score, reason}
  }

  drawTitle(ctx, W, H, missions, aircraft, selectedMission, selectedAircraft) {
    ctx.save();
    ctx.fillStyle = 'rgba(4,10,22,0.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd27f';
    ctx.font = 'bold 44px monospace';
    ctx.fillText('TIDEFALL RUNNERS', W / 2, H * 0.2);
    ctx.fillStyle = '#9fd8ef';
    ctx.font = '16px monospace';
    ctx.fillText('Amphibious Storm-Run · skim the coast, thread the rings, land the cargo before the tide rises', W / 2, H * 0.2 + 34);

    const colW = Math.min(520, W * 0.62);
    const mx = (W - colW) / 2;
    let y = H * 0.34;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 14px monospace';
    ctx.fillText('MISSIONS', mx, y); y += 22;
    for (let i = 0; i < missions.length; i++) {
      const m = missions[i];
      const sel = i === selectedMission;
      ctx.fillStyle = sel ? '#ffd27f' : 'rgba(255,255,255,0.75)';
      ctx.font = `${sel ? 'bold ' : ''}13px monospace`;
      ctx.fillText(`${sel ? '>' : ' '} ${i + 1}. ${m.name.padEnd(16)} ${m.weather.toUpperCase().padEnd(6)} ${m.rings} rings  ${m.cargoKg}kg`, mx + 8, y);
      y += 19;
    }
    y += 14;
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 14px monospace';
    ctx.fillText('AIRCRAFT', mx, y); y += 22;
    for (let i = 0; i < aircraft.length; i++) {
      const a = aircraft[i];
      const sel = i === selectedAircraft;
      ctx.fillStyle = sel ? '#ffd27f' : 'rgba(255,255,255,0.75)';
      ctx.font = `${sel ? 'bold ' : ''}13px monospace`;
      ctx.fillText(`${sel ? '>' : ' '} ${a.name.padEnd(18)} mass ${a.mass.toFixed(1)}  turn ${a.turnRate.toFixed(1)}  max ${a.maxSpeed} km/h`, mx + 8, y);
      y += 19;
    }
    y += 26;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 15px monospace';
    ctx.fillText('↑↓ select mission · ←→ select aircraft · ENTER launch · C camera · M mute', W / 2, y);
    ctx.restore();
  }

  drawPause(ctx, W, H) {
    ctx.save();
    ctx.fillStyle = 'rgba(4,10,22,0.6)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd27f'; ctx.font = 'bold 30px monospace';
    ctx.fillText('PAUSED', W / 2, H / 2 - 10);
    ctx.fillStyle = '#ffffff'; ctx.font = '14px monospace';
    ctx.fillText('P resume · R restart · ESC menu', W / 2, H / 2 + 22);
    ctx.restore();
  }

  drawResult(ctx, W, H, result) {
    ctx.save();
    ctx.fillStyle = 'rgba(4,10,22,0.7)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = result.win ? '#7ec850' : '#ff5e62';
    ctx.font = 'bold 34px monospace';
    ctx.fillText(result.win ? 'MISSION COMPLETE' : 'MISSION FAILED', W / 2, H * 0.3);
    ctx.fillStyle = '#ffd27f'; ctx.font = 'bold 22px monospace';
    ctx.fillText(`SCORE ${result.score}`, W / 2, H * 0.3 + 44);
    if (result.stars > 0) {
      ctx.fillStyle = '#ffd27f'; ctx.font = 'bold 26px monospace';
      ctx.fillText('★'.repeat(result.stars) + '☆'.repeat(3 - result.stars), W / 2, H * 0.3 + 84);
    }
    ctx.fillStyle = '#ffffff'; ctx.font = '14px monospace';
    ctx.fillText(result.reason, W / 2, H * 0.3 + 124);
    ctx.fillText('ENTER retry · ESC menu', W / 2, H * 0.3 + 156);
    ctx.restore();
  }
}