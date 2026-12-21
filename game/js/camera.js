// camera.js — chase, cockpit, side and map cameras with a simple perspective projection.
// World is metres; +x right, +y up, +z forward (flight direction).

export class Camera {
  constructor() {
    this.mode = 'chase'; // chase | cockpit | side | map
    this.pos = { x: 0, y: 10, z: -20 };
    this.yaw = 0; this.pitch = 0; this.roll = 0;
    this.fov = 65 * Math.PI / 180;
    this.focal = 700;
  }

  /** Place the camera behind/above an aircraft at position p, heading yaw, banking roll. */
  followChase(p, yaw, roll, dt) {
    const back = 10.5, up = 1.2, side = 0.6;
    const tx = p.x - Math.sin(yaw) * back + Math.cos(yaw) * side;
    const tz = p.z - Math.cos(yaw) * back - Math.sin(yaw) * side;
    const ty = p.y + up;
    const k = Math.min(1, dt * 12);
    this.pos.x += (tx - this.pos.x) * k;
    this.pos.y += (ty - this.pos.y) * k;
    this.pos.z += (tz - this.pos.z) * k;
    this.yaw = yaw;
    this.pitch = 0.03;
    this.roll = roll * 0.55;
    this.fov = 65 * Math.PI / 180;
  }

  /** Cockpit: sits at the nose, inherits the aircraft's full bank so instruments tilt with it. */
  followCockpit(p, yaw, pitch, roll) {
    this.pos.x = p.x + Math.sin(yaw) * 1.2;
    this.pos.y = p.y + 1.6;
    this.pos.z = p.z + Math.cos(yaw) * 1.2;
    this.yaw = yaw;
    this.pitch = pitch;
    this.roll = roll;
    this.fov = 70 * Math.PI / 180;
  }

  /** Side view for the landing shot: perpendicular to flight, low over water so floats sit on it. */
  followSide(p, yaw, dt) {
    const side = 13, up = 2.4;
    const sx = p.x + Math.cos(yaw) * side;
    const sz = p.z - Math.sin(yaw) * side;
    const sy = p.y + up;
    const k = Math.min(1, dt * 5);
    this.pos.x += (sx - this.pos.x) * k;
    this.pos.y += (sy - this.pos.y) * k;
    this.pos.z += (sz - this.pos.z) * k;
    this.yaw = yaw + Math.PI / 2;
    this.pitch = 0.06;
    this.roll = 0;
    this.fov = 60 * Math.PI / 180;
  }

  /** High map view looking down the channel. */
  followMap(p, yaw, dt) {
    const up = 30, back = 50;
    const tx = p.x - Math.sin(yaw) * back;
    const tz = p.z - Math.cos(yaw) * back;
    const ty = p.y + up;
    const k = Math.min(1, dt * 4);
    this.pos.x += (tx - this.pos.x) * k;
    this.pos.y += (ty - this.pos.y) * k;
    this.pos.z += (tz - this.pos.z) * k;
    this.yaw = yaw;
    this.pitch = 0.5;
    this.roll = 0;
    this.fov = 70 * Math.PI / 180;
  }

  /** Project a world point to screen pixels. Returns null when behind the camera. */
  project(wx, wy, wz, W, H) {
    let dx = wx - this.pos.x, dy = wy - this.pos.y, dz = wz - this.pos.z;
    // rotate by -yaw around Y
    const cy = Math.cos(-this.yaw), sy = Math.sin(-this.yaw);
    const rx = dx * cy - dz * sy;
    const rz = dx * sy + dz * cy;
    // rotate by -pitch around X
    const cp = Math.cos(-this.pitch), sp = Math.sin(-this.pitch);
    const ry = dy * cp - rz * sp;
    const rz2 = dy * sp + rz * cp;
    if (rz2 <= 0.1) return null;
    const f = this.focal / rz2;
    let sx = rx * f + W / 2;
    let syy = -ry * f + H / 2;
    if (this.roll !== 0) {
      const cr = Math.cos(this.roll), sr = Math.sin(this.roll);
      const ox = sx - W / 2, oy = syy - H / 2;
      sx = W / 2 + ox * cr - oy * sr;
      syy = H / 2 + ox * sr + oy * cr;
    }
    return { x: sx, y: syy, depth: rz2, scale: f };
  }
}
