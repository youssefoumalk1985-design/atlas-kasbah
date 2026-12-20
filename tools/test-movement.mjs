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

// Doorway audit: walk through every passage (colliders mirror src/main.js geometry;
// high lintels/beams add no collider, opened doors are off).
const C=(x,z,hx,hz,off)=>({x,z,hx,hz,off});
const passages=[
 ['south gate (open)',[C(-6,11,3.5,.5),C(6,11,3.5,.5),C(0,11,2.3,.175,true)],{x:0,z:8.5},Math.PI,p=>p.z>13.5],
 ['secret door (open)',[C(-6,-11,3.5,.5),C(6,-11,3.5,.5),C(0,-11,1.5,.15,true)],{x:0,z:-8},0,p=>p.z<-13.5],
 ['guest->mirror',[C(-5,-19,4,.5),C(6.5,-19,2.5,.5),C(.95,-19,.16,.25),C(4.05,-19,.16,.25)],{x:2.5,z:-16.5},0,p=>p.z<-21.5],
 ['mirror->tower',[C(5,-27,4,.5),C(-6.5,-27,2.5,.5),C(-4.05,-27,.16,.25),C(-.95,-27,.16,.25)],{x:-2.5,z:-24.5},0,p=>p.z<-29.5],
 ['tower->cellar',[C(-5,-33,4,.5),C(6.5,-33,2.5,.5),C(.95,-33,.16,.25),C(4.05,-33,.16,.25)],{x:2.5,z:-30.5},0,p=>p.z<-35.5],
 ['final altar approach',[C(0,-36.8,1.5,.6),C(0,-37.6,2.3,.175,true),C(0,-38,9.5,.5)],{x:0,z:-34},0,p=>p.z<-35.5],
];
for(const [name,cols,start,yaw,done] of passages){
 let q={...start};
 for(let i=0;i<240&&!done(q);i++)q=stepPlayer(q,{x:0,y:1},{},yaw,3.6,1/60,cols);
 assert.ok(done(q),`${name} blocked at x=${q.x.toFixed(2)} z=${q.z.toFixed(2)}`);
}
console.log('doorway audit OK');

// Village alley: south through gate to dead end, and into neighbour house door.
const alley=[C(-7,15.5,4,3.5),C(-7.5,23.5,3.5,3),C(7,15.5,4,3.5),C(0,28.4,8.5,.5),
 C(4,22,.3,1),C(4,26,.3,1),C(11,24,.3,3),C(7.5,21,3.8,.3),C(7.5,27,3.8,.3)];
let a={x:0,z:12};
for(let i=0;i<360&&a.z<26.5;i++)a=stepPlayer(a,{x:0,y:1},{},Math.PI,3.6,1/60,alley);
assert.ok(a.z>26.5,`alley walk blocked z=${a.z.toFixed(2)}`);
let h={x:1.5,z:24};
for(let i=0;i<240&&h.x<7;i++)h=stepPlayer(h,{x:1,y:0},{},0,3.6,1/60,alley);
assert.ok(h.x>7,`neighbour house entry blocked x=${h.x.toFixed(2)}`);
console.log('village alley audit OK');

// Every village house enterable (door open) and exitable.
const houses=[
 ['west1',-7,15.5,8,7,1],['west2',-7.5,23.5,7,6,1],['east1',7,15.5,8,7,-1],['east2',7.5,24,7.6,6,-1]];
for(const [name,x,z,sx,sz,face] of houses){
 const fx=x+face*sx/2,seg=(sz-1.5)/2;
 const cols=[C(x-face*sx/2,z,.3,sz/2),C(x,z-sz/2,sx/2,.3),C(x,z+sz/2,sx/2,.3),
  C(fx,z-(.75+seg/2),.3,seg/2),C(fx,z+(.75+seg/2),.3,seg/2),C(fx,z,.35,.75,true)];
 let q={x:fx+face*2.2,z};
 for(let i=0;i<240&&Math.abs(q.x-x)>1;i++)q=stepPlayer(q,{x:-face,y:0},{},0,3.6,1/60,cols);
 assert.ok(Math.abs(q.x-x)<=1,`${name} entry blocked x=${q.x.toFixed(2)}`);
 for(let i=0;i<240&&Math.abs(q.x-fx)<2.2;i++)q=stepPlayer(q,{x:face,y:0},{},0,3.6,1/60,cols);
 assert.ok(Math.abs(q.x-fx)>=2.2,`${name} exit blocked x=${q.x.toFixed(2)}`);
}
console.log('all houses enterable OK');

// Douar: through the arch (z=28.4, gap x -2.5..2.5) to the square and south houses.
const douar=[C(-5.5,28.4,3,.5),C(5.5,28.4,3,.5),C(0,40,1.2,1.2),
 C(-17,41,.5,13.5),C(17,41,.5,13.5),C(0,54.5,17.5,.5)];
let d={x:0,z:25};
for(let i=0;i<600&&d.z<49;i++){const tx=d.z>36&&d.z<44?2.4:0;d=stepPlayer(d,{x:Math.max(-1,Math.min(1,-(tx-d.x))),y:1},{},Math.PI,3.6,1/60,douar)}
assert.ok(d.z>=49,`douar roam blocked at x=${d.x.toFixed(2)} z=${d.z.toFixed(2)}`);
console.log('douar roam OK');
