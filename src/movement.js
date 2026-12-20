// Pure movement math, shared by the game and the self-test.
export function inputVector(joy, keys = {}) {
  let f = joy.y, s = joy.x;
  if (keys.w || keys.arrowup) f += 1;
  if (keys.s || keys.arrowdown) f -= 1;
  if (keys.a || keys.arrowleft) s -= 1;
  if (keys.d || keys.arrowright) s += 1;
  const len = Math.hypot(f, s);
  if (len < 0.12) return { f: 0, s: 0 };
  if (len > 1) { f /= len; s /= len; }
  return { f, s };
}
// yaw=0 faces -z. Returns world-space velocity for forward f / strafe s.
export function velocity(f, s, yaw, speed) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  return { x: (s * cos - f * sin) * speed, z: (-s * sin - f * cos) * speed };
}
export function collide(p, colliders) {
  for (const c of colliders) {
    if (c.off) continue;
    const dx = p.x - c.x, dz = p.z - c.z, rx = c.hx + 0.42, rz = c.hz + 0.42;
    if (Math.abs(dx) < rx && Math.abs(dz) < rz) {
      // Push out along the shallower penetration so the player slides along walls.
      if (rx - Math.abs(dx) < rz - Math.abs(dz)) p.x = c.x + Math.sign(dx || 1) * rx;
      else p.z = c.z + Math.sign(dz || 1) * rz;
    }
  }
  p.x = Math.max(-16.4, Math.min(16.4, p.x));
  p.z = Math.max(-40, Math.min(53.5, p.z));
  return p;
}
export function stepPlayer(p, joy, keys, yaw, speed, dt, colliders) {
  const { f, s } = inputVector(joy, keys);
  const v = velocity(f, s, yaw, speed);
  p.x += v.x * dt; p.z += v.z * dt;
  return collide(p, colliders);
}
