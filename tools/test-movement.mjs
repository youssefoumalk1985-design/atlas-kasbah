import assert from 'node:assert';
import { inputVector, stepPlayer } from '../src/movement.js';

// Joystick pushed fully up = forward; deadzone and diagonal clamp work.
assert.deepEqual(inputVector({ x: 0, y: 1 }), { f: 1, s: 0 });
assert.deepEqual(inputVector({ x: 0.05, y: 0.05 }), { f: 0, s: 0 });
const diag = inputVector({ x: 1, y: 1 });
assert.ok(Math.hypot(diag.f, diag.s) <= 1.0001, 'diagonal clamped');
assert.deepEqual(inputVector({ x: 0, y: 0 }, { arrowup: true }), { f: 1, s: 0 });

// Spawn inside courtyard (0, 8.5), gate collider at z=11 behind player:
// holding forward 2s at walk speed must move the player well into the courtyard.
const gate = [{ x: 0, z: 11, hx: 2.3, hz: 0.175 }];
let p = { x: 0, z: 8.5 };
for (let i = 0; i < 120; i++) p = stepPlayer(p, { x: 0, y: 1 }, {}, 0, 3.4, 1 / 60, gate);
assert.ok(p.z < 2, `forward moved player to z=${p.z.toFixed(2)}`);

// Strafe right at yaw 0 moves +x; turning 90deg left (yaw=PI/2) forward moves -x.
p = stepPlayer({ x: 0, z: 0 }, { x: 1, y: 0 }, {}, 0, 3.4, 1, []);
assert.ok(p.x > 3 && Math.abs(p.z) < 0.01, 'strafe right');
p = stepPlayer({ x: 0, z: 0 }, { x: 0, y: 1 }, {}, Math.PI / 2, 3.4, 1, []);
assert.ok(p.x < -3 && Math.abs(p.z) < 0.01, 'yaw-relative forward');

// Collision slide: pushing diagonally into a wall still moves along it.
const wall = [{ x: 0, z: -2, hx: 5, hz: 0.5 }];
p = { x: 0, z: 0 };
for (let i = 0; i < 120; i++) p = stepPlayer(p, { x: 0.7, y: 0.7 }, {}, 0, 3.4, 1 / 60, wall);
assert.ok(p.z > -1.1 && p.x > 2, `slides along wall x=${p.x.toFixed(2)} z=${p.z.toFixed(2)}`);

console.log('movement self-test OK');
