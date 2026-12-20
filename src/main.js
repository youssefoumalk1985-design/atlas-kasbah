import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { inputVector, velocity, collide as collideAt } from './movement.js';
import { Howl, Howler } from 'howler';
import { createNoise2D } from 'simplex-noise';
const noise2D=createNoise2D();

const $ = id => document.getElementById(id);
// Auto quality: phones/weak devices start on Normal (smooth), desktop High.
// Youssef's phone lagged/exited on High+AO+SMAA at 1.5x pixel ratio.
const weakDevice=(navigator.deviceMemory&&navigator.deviceMemory<=4)||(navigator.hardwareConcurrency&&navigator.hardwareConcurrency<=4);
const phoneLike=matchMedia('(pointer:coarse)').matches||/Android|iPhone|iPad/i.test(navigator.userAgent);
let quality=(()=>{const q=localStorage.getItem('atlas-kasbah-quality');return q===null?(phoneLike||weakDevice?0:1):Math.min(2,Math.max(0,+q||0))})();
const renderer = new THREE.WebGLRenderer({ antialias:quality===0, powerPreference:'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio,quality===0?1.25:quality===1?1.5:2));
renderer.setSize(innerWidth, innerHeight); renderer.shadowMap.enabled = true;renderer.shadowMap.autoUpdate=false; renderer.shadowMap.type = quality===2?THREE.PCFSoftShadowMap:THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
if(quality>=1){const pmrem=new THREE.PMREMGenerator(renderer);scene.environment=pmrem.fromScene(new RoomEnvironment(),.04).texture;scene.environmentIntensity=.14;pmrem.dispose()} scene.background = new THREE.Color(0x050914); scene.fog = new THREE.FogExp2(0x0a0f1a, .042);
const camera = new THREE.PerspectiveCamera(72, innerWidth/innerHeight, .1, 220); camera.position.set(0,1.7,8.5);

function texture(draw,w=512,h=512,rx=2,ry=2){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t}
const mudTex=texture((g,w,h)=>{g.fillStyle='#6b4a33';g.fillRect(0,0,w,h);for(let i=0;i<9000;i++){g.fillStyle=`rgba(${40+Math.random()*90},${25+Math.random()*55},${15+Math.random()*35},.35)`;g.fillRect(Math.random()*w,Math.random()*h,2+Math.random()*5,1+Math.random()*3)}g.strokeStyle='#3d281b';for(let y=0;y<h;y+=64){g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke()}},512,512,3,2);
const groundTex=texture((g,w,h)=>{g.fillStyle='#2c241d';g.fillRect(0,0,w,h);for(let i=0;i<12000;i++){g.fillStyle=`rgba(${70+Math.random()*80},${55+Math.random()*60},${35+Math.random()*40},.4)`;g.fillRect(Math.random()*w,Math.random()*h,2,2)}},512,512,8,8);
const woodTex=texture((g,w,h)=>{g.fillStyle='#4a2d1b';g.fillRect(0,0,w,h);for(let x=0;x<w;x+=8){g.strokeStyle=`rgba(20,10,5,${.25+Math.random()*.4})`;g.beginPath();g.moveTo(x,0);g.bezierCurveTo(x+8,h*.3,x-8,h*.6,x,h);g.stroke()}},256,512,1,1);
const zelligeTex=texture((g,w,h)=>{const cols=['#274f52','#3a6466','#a99a76','#2c4152','#b8b2a2'];for(let y=0;y<8;y++)for(let x=0;x<8;x++){g.fillStyle=cols[(x+y)%cols.length];g.fillRect(x*64,y*64,64,64);g.strokeStyle='#111';g.strokeRect(x*64,y*64,64,64);g.save();g.translate(x*64+32,y*64+32);g.rotate(Math.PI/4);g.strokeStyle='#f2e7c9';g.strokeRect(-18,-18,36,36);g.restore()}},512,512,2,2);
const texLoader=new THREE.TextureLoader();
function pbr(name,rx,ry){const load=(kind,srgb)=>{const t=texLoader.load(`textures/${name}_${kind}.jpg`);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);t.anisotropy=4;if(srgb)t.colorSpace=THREE.SRGBColorSpace;return t};
 return {map:load('diff',true),normalMap:load('nor'),roughnessMap:load('rough'),roughness:1,normalScale:new THREE.Vector2(1.45,1.45)}}
const mud=new THREE.MeshStandardMaterial({...pbr('wall',3,2),color:0xa8876b,roughness:.98});
const darkMud=new THREE.MeshStandardMaterial({...pbr('wall',2,2),color:0x77675a,roughness:1});
const wood=new THREE.MeshStandardMaterial({...pbr('wood',1,1),color:0x7d5f47,roughness:.92});
const colliders=[];
const matCache=new Map();
function scaledMat(mat,sx,sy,sz){if(!mat.map||(mat!==mud&&mat!==darkMud&&mat!==wood))return mat;
 const rx=Math.max(1,Math.round(Math.max(sx,sz)/2.5)),ry=Math.max(1,Math.round(sy/2.5)),k=mat.uuid+rx+'x'+ry;
 if(!matCache.has(k)){const c=mat.clone();for(const key of['map','normalMap','roughnessMap'])if(c[key]){c[key]=c[key].clone();c[key].repeat.set(rx,ry);c[key].needsUpdate=true}matCache.set(k,c)}
 return matCache.get(k)}
// Height->normal (Sobel) so zellige tiles catch flashlight relief
const zelligeNormalTex=(()=>{const src=zelligeTex.image,w=src.width,h=src.height;
 const g=src.getContext('2d'),data=g.getImageData(0,0,w,h).data;
 const out=document.createElement('canvas');out.width=w;out.height=h;
 const og=out.getContext('2d'),img=og.createImageData(w,h);
 const lum=(x,y)=>{x=(x+w)%w;y=(y+h)%h;const i=(y*w+x)*4;return (data[i]+data[i+1]+data[i+2])/765};
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const dx=(lum(x-1,y)-lum(x+1,y))*2.2,dy=(lum(x,y-1)-lum(x,y+1))*2.2;
  const inv=1/Math.hypot(dx,dy,1),i=(y*w+x)*4;
  img.data[i]=(-dx*inv*.5+.5)*255;img.data[i+1]=(dy*inv*.5+.5)*255;img.data[i+2]=(inv*.5+.5)*255;img.data[i+3]=255}
 og.putImageData(img,0,0);const t=new THREE.CanvasTexture(out);
 t.wrapS=t.wrapT=THREE.RepeatWrapping;return t})();
function zelligeMatFor(w,h){const t=zelligeTex.clone();t.repeat.set(Math.max(.4,w/1.6),Math.max(.4,h/1.6));t.needsUpdate=true;
 const n=zelligeNormalTex.clone();n.repeat.copy(t.repeat);n.needsUpdate=true;
 return new THREE.MeshStandardMaterial({map:t,normalMap:n,normalScale:new THREE.Vector2(.7,.7),roughness:.32,metalness:.05})}
function box(x,y,z,sx,sy,sz,mat=mud,ry=0){const m=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),scaledMat(mat,sx,sy,sz));m.position.set(x,y,z);m.rotation.y=ry;m.castShadow=m.receiveShadow=true;scene.add(m);if(sy>1&&y-sy/2<2.2)colliders.push({x,z,hx:sx/2,hz:sz/2});return m}
const ground=new THREE.Mesh(new THREE.PlaneGeometry(90,90),new THREE.MeshStandardMaterial({...pbr('ground',10,10),color:0x8a7a68,roughness:1,metalness:0}));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
// Kasbah courtyard, towers and gate
 box(-9,3,0,1,6,22);box(9,3,0,1,6,22);box(-6,3,-11,7,6,1);box(6,3,-11,7,6,1);box(0,5.2,-11,5,1.6,1);box(-6,3,11,7,6,1);box(6,3,11,7,6,1);
for(const [x,z] of [[-9,-11],[9,-11],[-9,11],[9,11]]){box(x,5,z,3,10,3,darkMud);box(x,10.4,z,3.7,.8,3.7,wood)}
for(let x=-8;x<=8;x+=2)box(x,6.5,-11,1,1,1.2,darkMud);
const gate=box(0,2.4,11,4.6,4.8,.35,wood); gate.name='gate';const gateCollider=colliders[colliders.length-1];
function decorateGate(mesh,w,h){const iron=new THREE.MeshStandardMaterial({color:0x2b2b30,metalness:.8,roughness:.45});for(let i=0;i<8;i++){const groove=new THREE.Mesh(new THREE.BoxGeometry(.05,h,.03),
   new THREE.MeshStandardMaterial({color:0x2a1a0e,roughness:1}));
  groove.position.set(-w/2+(i+.5)*w/8,0,-.19);mesh.add(groove)}
 for(const by of[-h*.32,0,h*.32]){const beam=new THREE.Mesh(new THREE.BoxGeometry(w-.2,.3,.06),wood);
  beam.position.set(0,by,-.2);mesh.add(beam);
  for(let si=0;si<10;si++){const stud=new THREE.Mesh(new THREE.SphereGeometry(.05,8,8),iron);
   stud.position.set(-w/2+.3+si*(w-.6)/9,by,-.25);mesh.add(stud)}}
 for(const rx of[-.35,.35]){const ring=new THREE.Mesh(new THREE.TorusGeometry(.2,.03,8,24),iron);
  ring.position.set(rx,-.1,-.28);mesh.add(ring)}}
decorateGate(gate,4.6,4.8);
box(-5,1.5,-8,4,3,.4,wood);box(5,1.5,-8,4,3,.4,wood);
const zellige=new THREE.Mesh(new THREE.PlaneGeometry(4.4,3),zelligeMatFor(4.4,3));zellige.position.set(0,2,-10.45);scene.add(zellige);const secretDoor=box(0,2,-11,3,4,.3,wood);const secretCollider=colliders[colliders.length-1];
// Well
const well=new THREE.Mesh(new THREE.CylinderGeometry(1.25,1.35,1,24,1,true),darkMud);well.position.set(-4,.5,2);well.castShadow=well.receiveShadow=true;scene.add(well);colliders.push({x:-4,z:2,hx:1.35,hz:1.35});
const water=new THREE.Mesh(new THREE.CircleGeometry(1.1,24),new THREE.MeshPhysicalMaterial({color:0x0a1c2c,roughness:.05,metalness:.85,clearcoat:1,clearcoatRoughness:.08,envMapIntensity:1.6}));water.rotation.x=-Math.PI/2;water.position.set(-4,.75,2);scene.add(water);
// Props: crates, jars, manuscript page, key
box(6,.6,5,1.2,1.2,1.2,wood,.4);box(6.8,.5,3.7,1,1,1,wood,-.3);
for(const [x,z] of [[-7,-5],[7,-5],[-7,7]]){const jar=new THREE.Mesh(new THREE.CylinderGeometry(.35,.5,1.1,16),new THREE.MeshStandardMaterial({color:0x7a4a2e,roughness:.8}));jar.position.set(x,.55,z);jar.castShadow=true;scene.add(jar)}
const page=new THREE.Mesh(new THREE.PlaneGeometry(.55,.75),new THREE.MeshStandardMaterial({color:0xe8d9ae,side:THREE.DoubleSide,emissive:0x8a5a12,emissiveIntensity:1.5}));page.position.set(5,1.25,-7.6);page.rotation.set(-.4,.3,.1);scene.add(page);
const key=new THREE.Group();const ring=new THREE.Mesh(new THREE.TorusGeometry(.16,.035,10,24),new THREE.MeshStandardMaterial({color:0xc9a227,metalness:.9,roughness:.25}));const stem=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.45,10),ring.material);stem.rotation.z=Math.PI/2;stem.position.x=.32;key.add(ring,stem);key.position.set(-4,1.25,2);scene.add(key);
// Mountains, moon, stars
for(let i=0;i<14;i++){const a=i/14*Math.PI*2,d=62+Math.random()*20,h=12+Math.random()*18;const mx=Math.cos(a)*d,mz=Math.sin(a)*d;if(mz>26&&Math.abs(mx)<34)continue;const m=new THREE.Mesh(new THREE.ConeGeometry(15,h,5),new THREE.MeshStandardMaterial({color:0x111827,roughness:1,flatShading:true}));m.position.set(mx,h/2-1,mz);scene.add(m)}
const moon=new THREE.Mesh(new THREE.SphereGeometry(2.2,32,32),new THREE.MeshBasicMaterial({color:0xf4ecd8}));moon.position.set(-22,24,-55);scene.add(moon);
const starGeo=new THREE.BufferGeometry();starGeo.setAttribute('position',new THREE.Float32BufferAttribute(Array.from({length:900},()=>[(Math.random()-.5)*180,18+Math.random()*55,(Math.random()-.5)*180]).flat(),3));scene.add(new THREE.Points(starGeo,new THREE.PointsMaterial({color:0xcdd8ff,size:.12})));

// Sky gradient dome, moon glow, dust motes, light shafts, wall cracks (v1.1 graphics)
const skyTex=texture((g,w,h)=>{const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#02040c');gr.addColorStop(.55,'#0a1428');gr.addColorStop(1,'#1c2a44');g.fillStyle=gr;g.fillRect(0,0,w,h)},64,512,1,1);
const sky=new THREE.Mesh(new THREE.SphereGeometry(120,24,16),new THREE.MeshBasicMaterial({map:skyTex,side:THREE.BackSide,fog:false}));scene.add(sky);
const glowTex=texture((g,w,h)=>{const gr=g.createRadialGradient(128,128,8,128,128,128);gr.addColorStop(0,'rgba(240,235,210,.85)');gr.addColorStop(.35,'rgba(190,205,240,.28)');gr.addColorStop(1,'rgba(160,180,230,0)');g.fillStyle=gr;g.fillRect(0,0,w,h)},256,256,1,1);
const moonGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,transparent:true,depthWrite:false,fog:false}));moonGlow.scale.set(26,26,1);moonGlow.position.copy(moon.position);scene.add(moonGlow);
const dustGeo=new THREE.BufferGeometry();const dustPos=new Float32Array(700*3);
for(let i=0;i<700;i++){dustPos[i*3]=(Math.random()-.5)*20;dustPos[i*3+1]=.3+Math.random()*4.5;dustPos[i*3+2]=14-Math.random()*52}
dustGeo.setAttribute('position',new THREE.BufferAttribute(dustPos,3));
const dust=new THREE.Points(dustGeo,new THREE.PointsMaterial({color:0xffe6bb,size:.035,transparent:true,opacity:.55,blending:THREE.AdditiveBlending,depthWrite:false}));scene.add(dust);
function shaft(x,y,z,len,rad,op){const m=new THREE.Mesh(new THREE.ConeGeometry(rad,len,24,1,true),new THREE.MeshBasicMaterial({color:0xcfe0ff,transparent:true,opacity:op,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false}));m.position.set(x,y,z);m.rotation.z=.5;scene.add(m);return m}
const moonShaft=shaft(-3,7,-4,17,4.5,0);const lampShaft=shaft(0,2.2,-6,5,1.6,0);moonShaft.visible=lampShaft.visible=false;
const crackTex=texture((g,w,h)=>{g.clearRect(0,0,w,h);g.strokeStyle='rgba(18,10,6,.85)';g.lineWidth=3;let x=128,y=0;g.beginPath();g.moveTo(x,y);while(y<h){x+=(Math.random()-.5)*46;y+=22+Math.random()*30;g.lineTo(x,y)}g.stroke();g.lineWidth=1.5;for(let i=0;i<7;i++){g.beginPath();const sx=90+Math.random()*80,sy=Math.random()*h;g.moveTo(sx,sy);g.lineTo(sx+(Math.random()-.5)*90,sy+40+Math.random()*70);g.stroke()}},256,512,1,1);
for(const [x,y,z,ry] of [[-8.45,2.6,-4,Math.PI/2],[8.45,2.4,4,-Math.PI/2],[-4,2.8,-10.45,0],[8.45,2.6,-23,-Math.PI/2],[-8.45,2.5,-34,Math.PI/2]]){
 const crack=new THREE.Mesh(new THREE.PlaneGeometry(1.6,3.2),new THREE.MeshBasicMaterial({map:crackTex,transparent:true,depthWrite:false}));
 crack.position.set(x,y,z);crack.rotation.y=ry;scene.add(crack);}

// ---- Realism detail: stone slabs, puddles, stains, contact shadows, beams ----
{const slabGeo=new THREE.BoxGeometry(.9,.07,.7);
 const slabMat=new THREE.MeshStandardMaterial({...pbr('ground',1,1),color:0x7e7163,roughness:.9});
 const spots=[];for(let z=-9;z<11;z+=1.05)spots.push([(Math.random()-.5)*1.4,z]);
 for(let z=12;z<28;z+=1.05)spots.push([(Math.random()-.5)*1.6,z]);
 for(let z=29;z<52;z+=1.1)spots.push([(Math.random()-.5)*2.2,z]);
 const slabs=new THREE.InstancedMesh(slabGeo,slabMat,spots.length);
 const dummy=new THREE.Object3D();
 spots.forEach(([x,z],i)=>{dummy.position.set(x,.035,z);dummy.rotation.y=(Math.random()-.5)*.35;
  dummy.scale.set(.85+Math.random()*.5,1,.85+Math.random()*.4);dummy.updateMatrix();slabs.setMatrixAt(i,dummy.matrix)});
 slabs.receiveShadow=true;scene.add(slabs);
 const stoneGeo=new THREE.DodecahedronGeometry(.13,0);
 const stones=new THREE.InstancedMesh(stoneGeo,new THREE.MeshStandardMaterial({...pbr('ground',1,1),color:0x6f6257,roughness:1,flatShading:true}),260);
 for(let i=0;i<260;i++){const a=Math.random()*Math.PI*2,r=3+Math.random()*26;
  dummy.position.set(Math.cos(a)*r*.62,.05,14+Math.sin(a)*r);dummy.rotation.set(Math.random()*3,Math.random()*3,0);
  const sc=.4+Math.random()*1.5;dummy.scale.set(sc,sc*.6,sc);dummy.updateMatrix();stones.setMatrixAt(i,dummy.matrix)}
 stones.castShadow=stones.receiveShadow=true;scene.add(stones)}
const puddleMat=new THREE.MeshPhysicalMaterial({color:0x0d1622,roughness:.04,metalness:.9,clearcoat:1,clearcoatRoughness:.06,envMapIntensity:1.25,transparent:true,opacity:.9});
for(const [x,z,r] of [[-2.6,5.5,1.5],[3.4,-3,1.1],[-1.2,16.5,1.3],[1.8,24,1],[-3,36,1.6],[2.8,44,1.4],[0,50,1.2],[-5,-6,.9]]){
 const pu=new THREE.Mesh(new THREE.CircleGeometry(r,26),puddleMat);
 pu.rotation.x=-Math.PI/2;pu.position.set(x,.045,z);pu.scale.set(1,.62+Math.random()*.3,1);pu.receiveShadow=true;scene.add(pu)}
const stainTex=texture((g,w,h)=>{g.clearRect(0,0,w,h);
 for(let i=0;i<26;i++){const x=Math.random()*w,y=Math.random()*h*.5,r=20+Math.random()*70;
  const gr=g.createRadialGradient(x,y,2,x,y,r);gr.addColorStop(0,'rgba(28,18,10,.5)');gr.addColorStop(1,'rgba(28,18,10,0)');
  g.fillStyle=gr;g.beginPath();g.arc(x,y,r,0,7);g.fill()}
 for(let i=0;i<12;i++){const x=Math.random()*w;g.fillStyle='rgba(24,16,9,.28)';g.fillRect(x,0,3+Math.random()*7,h*(.4+Math.random()*.6))}},256,512,1,1);
for(const [x,y,z,ry,w2,h2] of [[-8.44,2.6,2,Math.PI/2,7,5],[8.44,2.6,-6,-Math.PI/2,7,5],[-5,2.8,-10.44,0,6,5],[5,2.8,10.44,Math.PI,6,5],
 [-2.94,2.4,17,Math.PI/2,5,4.6],[2.94,2.4,23,-Math.PI/2,5,4.6],[-6.4,2.6,34,Math.PI/2,6,5],[6.4,2.6,47,-Math.PI/2,6,5]]){
 const st=new THREE.Mesh(new THREE.PlaneGeometry(w2,h2),
  new THREE.MeshBasicMaterial({map:stainTex,transparent:true,depthWrite:false,opacity:.85}));
 st.position.set(x,y,z);st.rotation.y=ry;scene.add(st)}
const aoTex=texture((g,w,h)=>{const gr=g.createLinearGradient(0,0,0,h);
 gr.addColorStop(0,'rgba(0,0,0,.62)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(0,0,w,h)},64,256,1,1);
for(const [x,z,ry,len] of [[-8.2,0,Math.PI/2,21],[8.2,0,-Math.PI/2,21],[0,-10.2,0,17],[0,10.2,Math.PI,17],
 [-2.7,20,Math.PI/2,15],[2.7,20,-Math.PI/2,15],[-6.2,40,Math.PI/2,24],[6.2,40,-Math.PI/2,24]]){
 const ao=new THREE.Mesh(new THREE.PlaneGeometry(len,1.5),
  new THREE.MeshBasicMaterial({map:aoTex,transparent:true,depthWrite:false}));
 ao.rotation.x=-Math.PI/2;ao.rotation.z=ry;ao.position.set(x,.055,z);scene.add(ao)}
for(const [tx,tz] of [[-9,-11],[9,-11],[-9,11],[9,11]]){
 for(let i=-2;i<=2;i++){const bm=new THREE.Mesh(new THREE.CylinderGeometry(.09,.09,3.9,8),wood);
  bm.rotation.z=Math.PI/2;bm.position.set(tx,9.55,tz+i*.62);bm.castShadow=true;scene.add(bm)}
 const bandTex=texture((g,w,h)=>{g.fillStyle='#5d4630';g.fillRect(0,0,w,h);
  g.strokeStyle='#2e2013';g.lineWidth=5;for(let x=0;x<w;x+=64){g.beginPath();g.moveTo(x,h);g.lineTo(x+32,6);g.lineTo(x+64,h);g.stroke()}},512,64,4,1);
 const band=new THREE.Mesh(new THREE.BoxGeometry(3.24,.5,3.24),
  new THREE.MeshStandardMaterial({map:bandTex,roughness:1}));
 band.position.set(tx,8.6,tz);scene.add(band)}
const hemiLight=new THREE.HemisphereLight(0x5d6f96,0x201409,.42);scene.add(hemiLight);
const moonLight=new THREE.DirectionalLight(0xbdd0ff,1.1);moonLight.position.copy(moon.position);moonLight.castShadow=true;moonLight.shadow.mapSize.set(1024,1024);scene.add(moonLight);
const lamp=new THREE.PointLight(0xffb45e,18,13,1.8);lamp.position.set(0,2.6,-6);lamp.castShadow=quality===2;scene.add(lamp);
const torch=new THREE.SpotLight(0xffe2b0,38,24,.52,.85,1.4);torch.castShadow=true;torch.shadow.mapSize.set(1024,1024);scene.add(torch,torch.target);
const torchHot=new THREE.SpotLight(0xfff3d0,70,26,.2,.45,1.3);scene.add(torchHot,torchHot.target);
let torchOn=true;


// ---- Interior: guest room, mirror hall, tower room, cellar, final gate ----
box(-9,3,-24,1,6,27);box(9,3,-24,1,6,27);box(0,3,-38,19,6,1);
box(-5,3,-19,8,6,1);box(6.5,3,-19,5,6,1);           // partition, gap x 1..4? door at x=2.5
box(5,3,-27,8,6,1);box(-6.5,3,-27,5,6,1);           // partition, gap at x=-2.5
box(-5,3,-33,8,6,1);box(6.5,3,-33,5,6,1);           // cellar partition, gap x=2.5
for(const z of [-15,-23,-30,-36])box(0,6.2,z,19,.5,1.2,wood); // ceiling beams
const rug=new THREE.Mesh(new THREE.PlaneGeometry(7,5),new THREE.MeshStandardMaterial({color:0x6d1f24,roughness:1}));rug.rotation.x=-Math.PI/2;rug.position.set(-4,.02,-15);rug.receiveShadow=true;scene.add(rug);
const rug2=rug.clone();rug2.position.set(4,.02,-23);scene.add(rug2);
// Mirrors with a light beam — ry is the inward facing direction of each mirror
const mirrors=[];
const mirrorFrameMat=new THREE.MeshStandardMaterial({color:0x9a742f,metalness:.65,roughness:.38,emissive:0x2a1a04,emissiveIntensity:.7});
for(const [x,z,ry] of [[8.4,-21,-Math.PI/2],[4,-26.4,0],[-1,-21,Math.PI/2]]){
 const nx=Math.sin(ry),nz=Math.cos(ry);
 const fr=new THREE.Mesh(new THREE.BoxGeometry(2.05,3.45,.18),mirrorFrameMat);
 fr.position.set(x,2,z);fr.rotation.y=ry;fr.castShadow=fr.receiveShadow=true;scene.add(fr);
 colliders.push({x,z,hx:Math.abs(nx)>.5?.16:1.05,hz:Math.abs(nx)>.5?1.05:.16});
 const mir=new THREE.Mesh(new THREE.PlaneGeometry(1.7,3.1),new THREE.MeshStandardMaterial({color:0xa9bfd2,metalness:.9,roughness:.08,emissive:0x273d55,emissiveIntensity:.65,side:THREE.DoubleSide}));
 mir.position.set(x+nx*.13,2,z+nz*.13);mir.rotation.y=ry;scene.add(mir);mirrors.push(mir);
 const halo=new THREE.Mesh(new THREE.PlaneGeometry(2.5,3.9),new THREE.MeshBasicMaterial({map:glowTex,transparent:true,opacity:.24,blending:THREE.AdditiveBlending,depthWrite:false}));
 halo.position.set(x+nx*.17,2,z+nz*.17);halo.rotation.y=ry;scene.add(halo);
}
const beam=new THREE.Mesh(new THREE.CylinderGeometry(.03,.03,9,8),new THREE.MeshBasicMaterial({color:0xffe9a8,transparent:true,opacity:.0}));
beam.position.set(4,2.2,-23);beam.rotation.z=Math.PI/2.3;scene.add(beam);
// Clock on tower-room wall
const clockFace=new THREE.Mesh(new THREE.CylinderGeometry(1.15,1.15,.16,32),new THREE.MeshStandardMaterial({color:0xe6dcc2,roughness:.6}));
clockFace.rotation.x=Math.PI/2;clockFace.position.set(-8.4,2.8,-23);scene.add(clockFace);
const hourHand=box(-8.25,3.05,-23,.07,.55,.07,wood);const minHand=box(-8.25,2.8,-22.55,.05,.05,.9,wood);
// Cellar barrels + altar + final gate
for(const [x,z] of [[-7,-35],[-6,-36.5],[7,-30],[7.5,-35.5]]){const b=new THREE.Mesh(new THREE.CylinderGeometry(.55,.55,1.3,14),wood);b.position.set(x,.65,z);b.castShadow=true;scene.add(b);colliders.push({x,z,hx:.6,hz:.6})}
box(0,.7,-36.8,3,1.4,1.2,darkMud);
const finalGate=box(0,2.6,-37.6,4.6,5.2,.35,wood);const finalCollider=colliders[colliders.length-1];decorateGate(finalGate,4.6,5.2);
// Extra manuscript pages 2..7 and battery pickups
function makePage(x,y,z){const p=page.clone();p.position.set(x,y,z);p.scale.setScalar(1.35);p.userData.y=y;const glow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xffc766,transparent:true,opacity:.75,depthWrite:false}));glow.scale.set(1.9,1.9,1);p.add(glow);p.visible=true;scene.add(p);return p}
const extraPages=[makePage(-6,1.2,-15),makePage(-6,1.2,-25),makePage(-7,1.2,-31),makePage(7,1.2,-31.5),makePage(-3,1.2,-36),makePage(0,1.8,-36.8)];
const batteries=[];
for(const [x,z] of [[5.8,-6.5],[-6.5,-13],[7,-13],[-7,-21],[6,-29],[-6,-34],[8.6,24.9],[-8.4,15.9],[-8.9,23.9],[8.4,15.9]]){const b=new THREE.Mesh(new THREE.CylinderGeometry(.14,.14,.4,10),new THREE.MeshStandardMaterial({color:0x2e7d32,emissive:0x0a3312}));b.position.set(x,.34,z);b.scale.setScalar(.8);scene.add(b);batteries.push(b)}
// Objective beacon: golden light pillar + glow at the current target
const marker=new THREE.Group();
const markerBeam=new THREE.Mesh(new THREE.CylinderGeometry(.16,.3,7,14,1,true),
 new THREE.MeshBasicMaterial({color:0xffc766,transparent:true,opacity:.28,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
markerBeam.position.y=3.5;marker.add(markerBeam);
const markerGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xffd98a,transparent:true,opacity:.9,depthWrite:false}));
markerGlow.scale.set(2.4,2.4,1);markerGlow.position.y=1.6;marker.add(markerGlow);
const markerRing=new THREE.Mesh(new THREE.TorusGeometry(.65,.045,10,32),
 new THREE.MeshBasicMaterial({color:0xffc766,transparent:true,opacity:.85}));
markerRing.rotation.x=Math.PI/2;markerRing.position.y=.08;marker.add(markerRing);
scene.add(marker);
function objectiveTarget(){
 if(stage===8){const pg=extraPages.slice(2,5).find(q=>q.visible);return pg?[pg.position.x,pg.position.z]:[0,-34]}
 return [[5,-7.6],[-4,2],[0,10],[0,-9],[-6,-15],[4,-23],[-6,-25],[-7.6,-23],null,[0,-36],[3.6,-35.6],null][stage]||null}
const innerLamp=new THREE.PointLight(0xff9a4e,14,15,1.8);innerLamp.position.set(0,3,-23);scene.add(innerLamp);
const cellarLamp=new THREE.PointLight(0xff7a3c,10,13,1.8);cellarLamp.position.set(0,3,-34);scene.add(cellarLamp);

// ---- Furnished realistic house interior (procedural + CC0 Poly Haven models) ----
function weaveTex(base,accent){return texture((g,w,h)=>{g.fillStyle=base;g.fillRect(0,0,w,h);
 for(let i=0;i<w;i+=4){g.fillStyle=i%8?'rgba(255,255,255,.05)':'rgba(0,0,0,.16)';g.fillRect(i,0,2,h);g.fillRect(0,i,w,2)}
 g.strokeStyle=accent;g.lineWidth=2;for(let y=16;y<h;y+=32)for(let x=16;x<w;x+=32){g.save();g.translate(x,y);g.rotate(Math.PI/4);g.strokeRect(-8,-8,16,16);g.restore()}},256,256,2,2)}
const fabric=new THREE.MeshStandardMaterial({map:weaveTex('#5d2330','#c9a24d'),roughness:1});
const fabric2=new THREE.MeshStandardMaterial({map:weaveTex('#274156','#d8c58f'),roughness:1});
const brass=new THREE.MeshStandardMaterial({color:0xb08a3e,metalness:.9,roughness:.3});
const iron=new THREE.MeshStandardMaterial({color:0x2b2b30,metalness:.8,roughness:.45});
const clay=new THREE.MeshStandardMaterial({color:0x8a5636,roughness:.85});
const plaster=new THREE.MeshStandardMaterial({...pbr('wall',4,2),color:0xd8c4a4,roughness:.95});
function cyl(x,y,z,r1,r2,h,mat,seg=18){const m=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,seg),mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;scene.add(m);return m}
function pot(x,z,sc=1){const pts=[];for(let i=0;i<=10;i++){const t=i/10;pts.push(new THREE.Vector2((.12+Math.sin(t*Math.PI)*.3)*(1-t*.35)*sc,t*.85*sc))}
 const m=new THREE.Mesh(new THREE.LatheGeometry(pts,20),clay);m.position.set(x,0,z);m.castShadow=true;scene.add(m);colliders.push({x,z,hx:.4*sc,hz:.4*sc});return m}
// Wooden plank floor + ceiling inside the house
const floorIn=new THREE.Mesh(new THREE.PlaneGeometry(17.6,27),new THREE.MeshStandardMaterial({...pbr('wood',6,9),color:0x8a6a4e}));
floorIn.rotation.x=-Math.PI/2;floorIn.position.set(0,.015,-24.5);floorIn.receiveShadow=true;scene.add(floorIn);
const ceil=new THREE.Mesh(new THREE.PlaneGeometry(18,27.5),darkMud);ceil.rotation.x=Math.PI/2;ceil.position.set(0,6.05,-24.5);scene.add(ceil);
// Patterned rugs (canvas weave)
const rugTex=texture((g,w,h)=>{g.fillStyle='#5d1a20';g.fillRect(0,0,w,h);g.strokeStyle='#d8c58f';g.lineWidth=10;g.strokeRect(24,24,w-48,h-48);
 g.strokeStyle='#8a3324';g.lineWidth=5;g.strokeRect(58,58,w-116,h-116);
 for(let y=0;y<4;y++)for(let x=0;x<6;x++){g.save();g.translate(80+x*72,80+y*72);g.rotate(Math.PI/4);
  g.strokeStyle=(x+y)%2?'#d8c58f':'#177e89';g.lineWidth=4;g.strokeRect(-20,-20,40,40);g.restore()}},512,384,1,1);
rug.material=new THREE.MeshStandardMaterial({map:rugTex,roughness:1});rug2.material=rug.material;
// Sofa with cushions (guest room, west wall)
box(-7.6,.45,-14,1.6,.9,4.4,fabric);box(-8.25,1.05,-14,.35,1.5,4.4,fabric);
for(const dz of[-1.45,0,1.45]){const c=box(-7.55,.95,-14+dz,1.35,.28,1.25,dz?fabric2:fabric);c.rotation.x=.06}
box(-7.6,.75,-16.35,1.6,1.5,.35,fabric);box(-7.6,.75,-11.65,1.6,1.5,.35,fabric);
// Low table + brass teapot + glasses (guest room centre)
cyl(-4,.32,-15,1.05,1.15,.12,brass,28);cyl(-4,.16,-15,.12,.3,.32,iron,14);
const teapot=new THREE.Mesh(new THREE.SphereGeometry(.21,20,16),brass);teapot.position.set(-4,.62,-15);teapot.scale.y=.85;teapot.castShadow=true;scene.add(teapot);
cyl(-4,.82,-15,.05,.09,.14,brass,12);
for(const [dx,dz] of [[.55,.3],[-.5,.4],[.1,-.6]]){const gl=cyl(-4+dx,.47,-15+dz,.055,.045,.16,new THREE.MeshStandardMaterial({color:0xd88f2e,roughness:.15,metalness:.1,transparent:true,opacity:.85}),12)}
colliders.push({x:-4,z:-15,hx:1.1,hz:1.1});
// Chairs, shelf with books & pots (guest room east)
function chair(x,z,ry){const g=new THREE.Group();const seat=new THREE.Mesh(new THREE.BoxGeometry(.55,.08,.55),wood);seat.position.y=.48;g.add(seat);
 const back=new THREE.Mesh(new THREE.BoxGeometry(.55,.85,.07),wood);back.position.set(0,.95,-.26);g.add(back);
 for(const [dx,dz] of [[-.23,-.23],[.23,-.23],[-.23,.23],[.23,.23]]){const l=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.48,8),wood);l.position.set(dx,.24,dz);g.add(l)}
 g.position.set(x,0,z);g.rotation.y=ry;g.traverse(o=>{o.castShadow=true});scene.add(g);colliders.push({x,z,hx:.35,hz:.35})}
chair(-2.4,-13.6,-2.2);chair(-2.6,-16.6,2.4);chair(6.8,-14.5,-1.4);
box(8.15,1.5,-15,.5,3,3.4,wood);
for(let sh=0;sh<3;sh++){box(7.85,.65+sh*.95,-15,.12,.07,3.1,wood);
 for(let i=0;i<7;i++){const bk=box(7.8,.88+sh*.95,-16.25+i*.42,.3,.42,.3,new THREE.MeshStandardMaterial({color:[0x6d1f24,0x274156,0x8a6a2e,0x2e5d3a][(i+sh)%4],roughness:.9}));bk.rotation.x=(i%3-1)*.04}}
pot(7.6,-17.6,1.1);pot(-7.8,-18,1.25);pot(7.9,-12.2,.85);
// Bed + wardrobe + desk (tower/mirror room)
box(6.6,.4,-24,2.6,.8,4.6,wood);box(6.6,.95,-24,2.4,.35,4.4,new THREE.MeshStandardMaterial({color:0xd9cdb4,roughness:1}));
box(6.6,1.05,-25.6,2.4,.22,1.5,fabric);const pillow=box(6.6,1.12,-22.3,1.5,.22,.8,plaster);
box(6.6,1.3,-21.85,2.6,2.6,.18,wood);
box(-7.9,1.6,-26.2,1.4,3.2,2.2,wood);box(-7.15,1.6,-26.2,.08,2.6,.06,brass);
box(3.2,.75,-20.2,2.2,.1,1,wood);for(const [dx,dz] of [[-1,-.4],[1,-.4],[-1,.4],[1,.4]])cyl(3.2+dx,.37,-20.2+dz,.05,.05,.75,wood,8);
box(3.2,.86,-20.2,.7,.05,.5,plaster);cyl(2.55,.95,-20.35,.05,.07,.2,brass,10);chair(3.2,-21.3,Math.PI);
// Kitchen/cellar: counter, stove, hanging pans, sacks, detailed barrels
box(-7.7,.55,-31,1.7,1.1,5,plaster);box(-7.7,1.14,-31,1.85,.09,5.2,darkMud);
cyl(-7.7,1.32,-29.6,.34,.4,.26,iron,18);cyl(-7.7,1.32,-32.4,.27,.32,.22,clay,16);
for(let i=0;i<4;i++){const pan=cyl(-8.35,2.5,-29.4-i*1.05,.3,.3,.05,iron,20);pan.rotation.z=Math.PI/2;cyl(-8.35,2.95,-29.4-i*1.05,.02,.02,.5,iron,6)}
for(const [x,z] of [[5.6,-36.6],[6.7,-36.2],[-6.8,-36.6]]){const sk=new THREE.Mesh(new THREE.SphereGeometry(.55,14,12),new THREE.MeshStandardMaterial({color:0x9a7d55,roughness:1}));sk.position.set(x,.45,z);sk.scale.y=.85;sk.castShadow=true;scene.add(sk);colliders.push({x,z,hx:.55,hz:.55})}
for(const [x,z] of [[-7,-35],[-6,-36.5],[7,-30],[7.5,-35.5]]){
 for(const hy of [.25,.65,1.05]){const hoop=new THREE.Mesh(new THREE.TorusGeometry(.57,.03,8,24),iron);hoop.rotation.x=Math.PI/2;hoop.position.set(x,hy,z);scene.add(hoop)}}
pot(-5.2,-34.5,1.3);pot(5.4,-29.2,1);pot(-7.9,-20.6,.9);
// Wall plates + zellige trim + arched door frames
for(const [x,y,z,ry] of [[8.45,2.9,-13,-Math.PI/2],[8.45,2.9,-17,-Math.PI/2],[-8.45,3,-21,Math.PI/2]]){
 const pl=cyl(x,y,z,.42,.42,.06,new THREE.MeshStandardMaterial({map:zelligeTex,roughness:.3}),24);pl.rotation.z=Math.PI/2;pl.rotation.y=ry}
for(const [x,z] of [[2.5,-19],[-2.5,-27],[2.5,-33]]){
 const arch=new THREE.Mesh(new THREE.TorusGeometry(1.55,.16,10,24,Math.PI),darkMud);
 arch.position.set(x,3.1,z);arch.castShadow=true;scene.add(arch);
 box(x-1.55,1.55,z,.32,3.1,.5,darkMud);box(x+1.55,1.55,z,.32,3.1,.5,darkMud)}
// Hanging lanterns with warm glow (procedural cage + emissive core)
const lanternCores=[];
function lantern(x,y,z){cyl(x,y+.85,z,.015,.015,1.1,iron,6);
 const core=new THREE.Mesh(new THREE.SphereGeometry(.14,14,12),new THREE.MeshBasicMaterial({color:0xffc98a}));
 core.position.set(x,y,z);scene.add(core);lanternCores.push(core);
 for(let i=0;i<6;i++){const a=i/6*Math.PI*2;cyl(x+Math.cos(a)*.24,y,z+Math.sin(a)*.24,.018,.018,.62,brass,6)}
 cyl(x,y+.34,z,.3,.18,.14,brass,14);cyl(x,y-.34,z,.18,.3,.14,brass,14);
 const gl=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xffb45e,transparent:true,opacity:.5,depthWrite:false}));
 gl.scale.set(2.6,2.6,1);gl.position.set(x,y,z);scene.add(gl)}
lantern(0,3.4,-15);lantern(-4,3.4,-23);lantern(4,3.4,-23);lantern(0,3.4,-31);lantern(-6.5,3.9,6.5);lantern(-6,3.6,-4);lantern(6,3.6,-4);
// Guest room: warm lantern light/shadows, ceiling beams, zellige wainscot, plaster panels
const guestLamp=new THREE.PointLight(0xffa050,15,14,1.7);guestLamp.position.set(-2,2.9,-15);guestLamp.castShadow=quality===2;guestLamp.shadow.mapSize.set(512,512);scene.add(guestLamp);
for(const z of[-12.6,-15,-17.4])box(0,5.75,z,17.6,.32,.42,wood);
for(const [x,z,w,ry] of [[-8.45,-15,7.6,Math.PI/2],[8.45,-15,7.6,-Math.PI/2],[0,-18.45,17,0],[-5.75,-11.55,6.5,Math.PI],[5.75,-11.55,6.5,Math.PI]]){
 const wains=new THREE.Mesh(new THREE.PlaneGeometry(w,1.05),zelligeMatFor(w,1.05));
 wains.position.set(x,.55,z);wains.rotation.y=ry;wains.receiveShadow=true;scene.add(wains);
 const panel=new THREE.Mesh(new THREE.PlaneGeometry(w,2.6),plaster);
 panel.position.set(x,3.1,z);panel.rotation.y=ry;panel.receiveShadow=true;scene.add(panel)}
// Realistic TV switched on (procedural static broadcast, no copyrighted content)
const tvCanvas=document.createElement('canvas');tvCanvas.width=256;tvCanvas.height=144;
const tvCtx=tvCanvas.getContext('2d');const tvTex=new THREE.CanvasTexture(tvCanvas);tvTex.colorSpace=THREE.SRGBColorSpace;
function drawTV(glitch=0){const g=tvCtx,W=256,H=144;const gr=g.createLinearGradient(0,0,0,H);
 gr.addColorStop(0,'#16283e');gr.addColorStop(.7,'#3a2c22');gr.addColorStop(1,'#191008');g.fillStyle=gr;g.fillRect(0,0,W,H);
 g.fillStyle='#e8e2cc';g.beginPath();g.arc(205,32,15,0,7);g.fill();
 g.fillStyle='#241610';g.fillRect(55,58,34,72);g.fillRect(150,48,38,82);g.fillRect(82,78,76,52);
 g.fillStyle='#ffb45e';g.fillRect(112,96,18,34);g.fillRect(66,76,8,10);g.fillRect(164,68,8,10);
 g.fillStyle='rgba(255,190,110,.35)';g.fillRect(108,96,26,34);
 for(let i=0;i<2600;i++){const v=Math.random()*255|0;g.fillStyle=`rgba(${v},${v},${v},${Math.random()*.5})`;g.fillRect(Math.random()*W,Math.random()*H,2,1)}
 if(glitch){g.fillStyle='rgba(180,220,255,.55)';g.fillRect(0,Math.random()*H,W,5+Math.random()*14);
  g.drawImage(tvCanvas,(Math.random()-.5)*18,0)}
 g.fillStyle='rgba(0,0,0,.22)';for(let y=0;y<H;y+=3)g.fillRect(0,y,W,1);
 const vg=g.createRadialGradient(W/2,H/2,40,W/2,H/2,170);vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(0,0,0,.55)');
 g.fillStyle=vg;g.fillRect(0,0,W,H);tvTex.needsUpdate=true}
drawTV();
box(5.5,.38,-11.75,2.3,.76,.55,wood);box(5.5,.82,-11.75,2.4,.08,.65,darkMud);
const tvFrame=box(5.5,1.55,-11.72,2.1,1.24,.09,iron);
const tvScreen=new THREE.Mesh(new THREE.PlaneGeometry(1.94,1.08),new THREE.MeshBasicMaterial({map:tvTex}));
tvScreen.position.set(5.5,1.55,-11.775);tvScreen.rotation.y=Math.PI;scene.add(tvScreen);
const tvGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0x9fc4e8,transparent:true,opacity:.32,depthWrite:false}));
tvGlow.scale.set(3.6,2.2,1);tvGlow.position.set(5.5,1.55,-12.05);scene.add(tvGlow);
const tvLight=new THREE.PointLight(0xa8c8e8,7,8,1.8);tvLight.position.set(5.5,1.6,-12.6);scene.add(tvLight);
colliders.push({x:5.5,z:-11.72,hx:1.15,hz:.4});
// Owner portrait in the salon (exact photo Youssef sent, cropped to portrait, face unaltered)
box(-8.52,3.0,-14,.1,1.72,1.5,wood);
{const goldFrame=new THREE.Mesh(new THREE.BoxGeometry(.06,1.58,1.36),
  new THREE.MeshStandardMaterial({color:0xc9a24d,metalness:.75,roughness:.32,emissive:0x332200}));
 goldFrame.position.set(-8.48,3.0,-14);scene.add(goldFrame)}
const ownerTex=texLoader.load('youssef-owner-photo.jpg');ownerTex.colorSpace=THREE.SRGBColorSpace;
const ownerPhoto=new THREE.Mesh(new THREE.PlaneGeometry(1.24,1.42),
 new THREE.MeshStandardMaterial({map:ownerTex,emissive:0xffffff,emissiveMap:ownerTex,emissiveIntensity:.38,roughness:.55}));
ownerPhoto.position.set(-8.44,3.0,-14);ownerPhoto.rotation.y=Math.PI/2;scene.add(ownerPhoto);
const guardPlateTex=texture((g,w,h)=>{g.fillStyle='#2a1c10';g.fillRect(0,0,w,h);g.strokeStyle='#c9a24d';g.lineWidth=5;g.strokeRect(5,5,w-10,h-10);
 g.fillStyle='#ffe9b8';g.font='bold 40px sans-serif';g.textAlign='center';g.fillText('صاحب المنزل · Youssef Oumalk',w/2,h/2+14)},640,84,1,1);
const plate=new THREE.Mesh(new THREE.PlaneGeometry(1.34,.18),
 new THREE.MeshStandardMaterial({map:guardPlateTex,emissive:0xffffff,emissiveMap:guardPlateTex,emissiveIntensity:.45,roughness:.4,metalness:.3}));
plate.position.set(-8.44,2.05,-14);plate.rotation.y=Math.PI/2;scene.add(plate);
// ---- Village alleys + neighbouring houses (south of the great gate) ----
const alleyPath=new THREE.Mesh(new THREE.PlaneGeometry(5.6,18),new THREE.MeshStandardMaterial({...pbr('ground',2,7),color:0x8f7d66,roughness:.97}));
alleyPath.rotation.x=-Math.PI/2;alleyPath.position.set(0,.02,19.5);alleyPath.receiveShadow=true;scene.add(alleyPath);
const villageDoors=[];
// Real horror door: thick planks, cross beams, iron hinges/studs, ring handle,
// frame, scratches, warm light spilling underneath. Pivot at the hinge edge.
const scratchTex=texture((g,w,h)=>{g.clearRect(0,0,w,h);g.strokeStyle='rgba(15,8,4,.75)';
 for(let i=0;i<14;i++){g.lineWidth=1+Math.random()*2;g.beginPath();const x=Math.random()*w,y=Math.random()*h;
  g.moveTo(x,y);g.lineTo(x+(Math.random()-.5)*40,y+40+Math.random()*90);g.stroke()}
 const gr=g.createLinearGradient(0,h*.7,0,h);gr.addColorStop(0,'rgba(20,12,6,0)');gr.addColorStop(1,'rgba(20,12,6,.65)');
 g.fillStyle=gr;g.fillRect(0,0,w,h)},256,512,1,1);
const spillTex=texture((g,w,h)=>{const gr=g.createLinearGradient(0,0,0,h);
 gr.addColorStop(0,'rgba(255,170,80,.85)');gr.addColorStop(1,'rgba(255,170,80,0)');
 g.fillStyle=gr;g.fillRect(0,0,w,h)},64,256,1,1);
function makeDoorLeaf(w,h){const g=new THREE.Group();const planks=5;
 for(let i=0;i<planks;i++){const pw=w/planks;
  const pl=new THREE.Mesh(new THREE.BoxGeometry(.09,h,pw-.015),
   new THREE.MeshStandardMaterial({...pbr('wood',1,2),color:new THREE.Color().setHSL(.07,.32,.3+Math.random()*.07),roughness:.94}));
  pl.position.set(0,h/2,(i+.5)*pw);pl.castShadow=pl.receiveShadow=true;g.add(pl)}
 for(const by of[h*.16,h*.52,h*.86]){const beam=new THREE.Mesh(new THREE.BoxGeometry(.05,.22,w-.06),wood);
  beam.position.set(-.07,by,w/2);beam.castShadow=true;g.add(beam);
  for(let si=0;si<6;si++){const stud=new THREE.Mesh(new THREE.SphereGeometry(.032,8,8),iron);
   stud.position.set(-.105,by,.12+si*(w-.24)/5);g.add(stud)}}
 for(const hy of[h*.18,h*.82]){const hinge=new THREE.Mesh(new THREE.BoxGeometry(.04,.3,.34),iron);
  hinge.position.set(-.08,hy,.17);g.add(hinge);
  const pin=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.36,10),iron);
  pin.position.set(-.08,hy,.02);g.add(pin)}
 const plate2=new THREE.Mesh(new THREE.CylinderGeometry(.09,.09,.03,16),iron);
 plate2.rotation.z=Math.PI/2;plate2.position.set(-.09,h*.52,w-.22);g.add(plate2);
 const ring=new THREE.Mesh(new THREE.TorusGeometry(.11,.018,8,22),iron);
 ring.position.set(-.14,h*.46,w-.22);ring.rotation.y=.25;g.add(ring);
 const scratch=new THREE.Mesh(new THREE.PlaneGeometry(w,h),
  new THREE.MeshBasicMaterial({map:scratchTex,transparent:true,depthWrite:false}));
 scratch.rotation.y=-Math.PI/2;scratch.position.set(-.052,h/2,w/2);g.add(scratch);
 return g}
function doorFrame(x,z,ry,w,h){const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=ry;
 for(const fz of[-.09,w+.09]){const post=new THREE.Mesh(new THREE.BoxGeometry(.2,h+.25,.18),wood);
  post.position.set(0,(h+.25)/2,fz);post.castShadow=post.receiveShadow=true;g.add(post)}
 const lintel=new THREE.Mesh(new THREE.BoxGeometry(.22,.24,w+.42),wood);
 lintel.position.set(0,h+.14,w/2);lintel.castShadow=true;g.add(lintel);
 const spill=new THREE.Mesh(new THREE.PlaneGeometry(w,1.1),
  new THREE.MeshBasicMaterial({map:spillTex,transparent:true,opacity:.5,blending:THREE.AdditiveBlending,depthWrite:false}));
 spill.rotation.x=-Math.PI/2;spill.rotation.z=Math.PI/2;spill.position.set(-.62,.06,w/2);g.add(spill);
 scene.add(g);return g}
function houseDoor(x,z,ry){const w=1.35,h=2.6;
 doorFrame(x,z-.675,ry,w,h);
 const pivot=new THREE.Group();pivot.position.set(x,0,z-.675);pivot.rotation.y=ry;
 pivot.add(makeDoorLeaf(w,h));scene.add(pivot);
 const c={x,z,hx:.35,hz:.75};colliders.push(c);
 villageDoors.push({mesh:pivot,collider:c,x,z,open:false,ry});return pivot}

const crackScreenTex=texture((g,w,h)=>{g.fillStyle='#0a0d10';g.fillRect(0,0,w,h);g.strokeStyle='rgba(200,220,235,.8)';
 for(let i=0;i<9;i++){g.beginPath();g.moveTo(w/2,h/2);g.lineTo(Math.random()*w,Math.random()*h);g.stroke()}},256,160,1,1);
function makeTV(x,y,z,ry,w,h,mode){const depth=mode==='crt'?.55:.09;
 const body=box(x,y,z,depth,h+.14,w+.14,iron);body.rotation.y=ry;
 const scr=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mode==='on'||mode==='crt'
  ?new THREE.MeshBasicMaterial({map:tvTex})
  :new THREE.MeshStandardMaterial({map:mode==='broken'?crackScreenTex:null,color:mode==='broken'?0xffffff:0x11161c,roughness:.25,metalness:.4}));
 const off=depth/2+.02;scr.position.set(x+Math.sin(ry)*0+ (ry>0?off:-off)*0,y,z);
 scr.position.x=x+(Math.abs(Math.sin(ry))>.5?Math.sign(Math.sin(ry))*off:0);
 scr.position.z=z+(Math.abs(Math.cos(ry))>.5?Math.sign(Math.cos(ry))*off:0);
 scr.rotation.y=ry;if(mode==='broken')scr.rotation.z=.06;scene.add(scr);
 if(mode==='on'||mode==='crt'){const l=new THREE.PointLight(0xa8c8e8,3.5,6,1.8);
  l.position.set(scr.position.x+(ry>0?.7:-.7),y,z);scene.add(l)}return body}
function shower(x,z,ry,tint){const zm=zelligeMatFor(1.8,2.4);zm.color.set(tint);
 const wall=new THREE.Mesh(new THREE.PlaneGeometry(1.8,2.4),zm);
 wall.position.set(x,1.2,z);wall.rotation.y=ry;scene.add(wall);
 const wet=new THREE.Mesh(new THREE.CircleGeometry(.85,22),new THREE.MeshPhysicalMaterial({color:0x1a3048,roughness:.05,metalness:.8,clearcoat:1,envMapIntensity:1.8}));
 wet.rotation.x=-Math.PI/2;wet.position.set(x+Math.sin(ry)*.7,.03,z+Math.cos(ry)*.7);scene.add(wet);
 const dx=Math.sin(ry),dz=Math.cos(ry);
 cyl(x+dx*.25,2.25,z+dz*.25,.025,.025,.5,iron,8);
 const head=cyl(x+dx*.55,2.05,z+dz*.55,.05,.16,.14,brass,14);
 const mir=new THREE.Mesh(new THREE.PlaneGeometry(.55,.75),new THREE.MeshStandardMaterial({color:0xbdd3e6,metalness:1,roughness:.06,emissive:0x16222e}));
 mir.position.set(x+dx*.04,1.65,z+dz*.04+.75);mir.rotation.y=ry;scene.add(mir);
 cyl(x+dx*.75,.28,z+dz*.75-.55,.3,.24,.55,iron,14); // bucket
 doorFrame(x+dx*1.15,z+dz*1.15+.55-.475,ry,.95,2.1);
 const sd=new THREE.Group();sd.position.set(x+dx*1.15,0,z+dz*1.15+.55-.475);sd.rotation.y=ry;
 sd.add(makeDoorLeaf(.95,2.1));scene.add(sd);
 const c={x:x+dx*1.15,z:z+dz*1.15+.55,hx:.3,hz:.55};colliders.push(c);
 villageDoors.push({mesh:sd,collider:c,x:x+dx*1.15,z:z+dz*1.15+.55,open:false,ry,shower:true})}
function furnishHouse(x,z,sx,sz,face,theme){
 const cols=[0x7a2430,0x1f5c4d,0x8a5a1e,0x3a4a7a],fab=new THREE.MeshStandardMaterial({map:weaveTex('#'+cols[theme].toString(16).padStart(6,'0'),'#e8d9ae'),roughness:1});
 const fabAlt=new THREE.MeshStandardMaterial({map:weaveTex(['#274156','#7a2430','#1f5c4d','#8a5a1e'][theme],'#e8d9ae'),roughness:1});
 const linen=new THREE.MeshStandardMaterial({color:0xe6dcc4,roughness:1});
 const cushion=(cx,cy,cz,dx,dy,dz,mat,tilt=0)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(.5,18,14),mat);
  m.scale.set(dx,dy,dz);m.position.set(cx,cy,cz);m.rotation.z=tilt;m.castShadow=m.receiveShadow=true;scene.add(m);return m};
 // wood floor, ceiling beams, zellige wainscot on back wall
 const fl=new THREE.Mesh(new THREE.PlaneGeometry(sx-.7,sz-.7),new THREE.MeshStandardMaterial({...pbr('wood',4,4),color:0x9a7a5c,roughness:.9}));
 fl.rotation.x=-Math.PI/2;fl.position.set(x,.02,z);fl.receiveShadow=true;scene.add(fl);
 for(const dz of[-sz/4,0,sz/4])box(x,5.72,z+dz,sx-.8,.3,.4,wood);
 const wains=new THREE.Mesh(new THREE.PlaneGeometry(sz-1.2,1.05),zelligeMatFor(sz-1.2,1.05));
 wains.position.set(x-face*(sx/2-.34),.55,z);wains.rotation.y=face>0?Math.PI/2:-Math.PI/2;scene.add(wains);
 const rugM=new THREE.MeshStandardMaterial({map:rugTex,roughness:1});rugM.color.set([0xffffff,0xbfe0d8,0xffe0b8,0xc8d4ff][theme]);
 const rugH=new THREE.Mesh(new THREE.PlaneGeometry(sx-3.1,sz-2.3),rugM);
 rugH.rotation.x=-Math.PI/2;rugH.position.set(x-face*.7,.035,z-.2);rugH.receiveShadow=true;scene.add(rugH);
 // Moroccan salon along back wall: plinth, mattress, rounded seat/back cushions, bolsters
 const bx=x-face*(sx/2-.82),salonLen=sz-2.5,szc=z-.35;
 box(bx,.16,szc,1.05,.32,salonLen,wood);
 cushion(bx,.43,szc,1.0,.34,salonLen,fab);
 for(let i=-1;i<=1;i++){
  cushion(bx+face*.08,.58,szc+i*salonLen/3,.92,.3,salonLen/3-.14,i?fabAlt:fab);
  cushion(bx-face*.34,.98,szc+i*salonLen/3,.34,.95,salonLen/3-.16,i?fab:fabAlt,face*.16);
  cushion(bx+face*.18,.78,szc+i*salonLen/3,.42,.42,.62,i?fab:fabAlt);}
 for(const e of[-1,1]){const bol=cyl(bx,.72,szc+e*(salonLen/2-.28),.21,.21,.95,fabAlt,14);bol.rotation.x=Math.PI/2}
 box(bx-face*.48,1.28,szc,.16,.5,salonLen,wood); // back rail
 colliders.push({x:bx,z:szc,hx:.62,hz:salonLen/2});
 // brass tray table + teapot + glasses, between salon and TV
 const tx=x-face*1.55;
 cyl(tx,.5,szc,.78,.84,.07,brass,26);cyl(tx,.25,szc,.1,.3,.5,wood,14);
 const teapot=new THREE.Mesh(new THREE.SphereGeometry(.17,16,12),brass);teapot.position.set(tx,.68,szc);teapot.scale.y=.85;teapot.castShadow=true;scene.add(teapot);
 cyl(tx,.87,szc,.04,.08,.13,brass,10);
 for(const [dx,dz] of [[.42,.28],[-.4,.32],[.05,-.48]])cyl(tx+dx,.62,szc+dz,.05,.04,.15,new THREE.MeshStandardMaterial({color:0xd88f2e,roughness:.15,transparent:true,opacity:.88}),10);
 colliders.push({x:tx,z:szc,hx:.85,hz:.85});
 // TV on wooden stand facing the salon
 const tvx=x+face*1.55;
 box(tvx,.32,szc,.55,.64,1.9,wood);box(tvx,.68,szc,.62,.07,2.0,darkMud);
 for(const dz of[-.45,.45])box(tvx+face*.29,.32,szc+dz,.03,.48,.78,wood);
 const tvModes=['crt','off','on','broken'];
 makeTV(tvx,1.32,szc,-face*Math.PI/2,theme===2?1.55:1.3,theme===2?.92:.8,tvModes[theme]);
 colliders.push({x:tvx,z:szc,hx:.42,hz:1.0});
 // bed along north wall: frame, headboard, mattress, blanket, pillow
 const bedx=x-face*1.15,bedz=z-sz/2+1.0;
 box(bedx,.28,bedz,2.7,.42,1.45,wood);box(bedx-face*1.38,.85,bedz,.14,1.5,1.45,wood);
 cushion(bedx,.58,bedz,2.55,.34,1.32,linen);
 cushion(bedx+face*.35,.72,bedz,1.85,.26,1.36,fab);
 cushion(bedx-face*1.0,.78,bedz,.62,.3,.95,linen);
 colliders.push({x:bedx,z:bedz,hx:1.42,hz:.8});
 // wardrobe on north wall near door: cornice, two doors, handles, legs
 const wx=x+face*2.55,wz=z-sz/2+.55;
 box(wx,1.22,wz,1.5,2.35,.72,wood);box(wx,2.46,wz,1.62,.14,.82,darkMud);
 for(const dx of[-.38,.38]){box(wx+dx,1.22,wz+.38,.68,2.1,.04,wood);
  const hd=new THREE.Mesh(new THREE.SphereGeometry(.045,10,8),brass);hd.position.set(wx+dx*.25,1.22,wz+.43);scene.add(hd)}
 colliders.push({x:wx,z:wz,hx:.82,hz:.45});
 // kitchen along south wall: cabinets, stone top, sink+faucet, burners, pots, shelf
 const kx=x+face*1.75,kz=z+sz/2-.62;
 box(kx,.45,kz,2.5,.9,.85,wood);box(kx,.94,kz,2.62,.08,.95,plaster);
 for(const dx of[-.62,.62])box(kx+dx,.45,kz-.44,1.1,.68,.03,darkMud);
 box(kx-.65,.99,kz,.8,.06,.55,iron);
 const faucet=cyl(kx-.65,1.22,kz+.28,.025,.025,.45,brass,8);
 const spout=cyl(kx-.65,1.43,kz+.12,.02,.02,.34,brass,8);spout.rotation.x=Math.PI/2;
 for(const dx of[.45,.95])cyl(kx+dx,.99,kz,.17,.19,.04,iron,18);
 cyl(kx+.7,1.12,kz,.2,.23,.24,clay,16);cyl(kx+1.12,1.08,kz+.15,.13,.15,.16,brass,14);
 box(kx,2.05,kz+.3,2.2,.06,.4,wood);
 for(let i=0;i<4;i++)cyl(kx-.8+i*.52,2.22,kz+.3,.13,.1,.24,[clay,brass,fabAlt,linen][i],12);
 colliders.push({x:kx,z:kz,hx:1.35,hz:.55});
 // theme props, correctly placed
 if(theme===0){const ox=x-face*2.35,oz=z-sz/2+.85; // baker oven beside bed head
  box(ox,.75,oz,1.25,1.5,1.05,darkMud);
  const fire=new THREE.Mesh(new THREE.PlaneGeometry(.68,.5),new THREE.MeshBasicMaterial({color:0xff8a3e}));
  fire.position.set(ox+face*.64,.68,oz);fire.rotation.y=face>0?Math.PI/2:-Math.PI/2;scene.add(fire);
  const fl2=new THREE.PointLight(0xff8a3e,4,5.5,1.8);fl2.position.set(ox+face*1.0,.9,oz);scene.add(fl2);
  for(let i=0;i<3;i++){const loaf=new THREE.Mesh(new THREE.CapsuleGeometry(.1,.26,4,10),new THREE.MeshStandardMaterial({color:0xc98d4e,roughness:.9}));
   loaf.rotation.z=Math.PI/2;loaf.position.set(ox,1.62,oz-.3+i*.3);scene.add(loaf)}
  colliders.push({x:ox,z:oz,hx:.7,hz:.6})}
 if(theme===1){const lx=x+face*.2,lz=z-sz/2+.75; // weaver loom, north wall
  for(const dx of[-.85,.85])box(lx+dx,1.0,lz,.12,2.0,.12,wood);
  box(lx,1.95,lz,1.85,.12,.12,wood);box(lx,.25,lz,1.85,.12,.12,wood);
  for(let i=0;i<7;i++){const th=new THREE.Mesh(new THREE.PlaneGeometry(.2,1.55),
   new THREE.MeshStandardMaterial({color:[0xc23b4e,0xe8a33d,0x2e7d6b,0x3a5a9c,0xe8d9ae,0x7a2430,0x1f5c4d][i],side:THREE.DoubleSide,roughness:1}));
   th.position.set(lx-.72+i*.24,1.1,lz);scene.add(th)}
  colliders.push({x:lx,z:lz,hx:.95,hz:.3})}
 if(theme===3){for(let i=0;i<3;i++){const sk=new THREE.Mesh(new THREE.SphereGeometry(.42,14,12),
   new THREE.MeshStandardMaterial({color:0x9a7d55,roughness:1}));
   sk.position.set(x-face*2.5,.34,z-sz/2+.75+i*.8);sk.scale.set(1,.78,1);sk.castShadow=true;scene.add(sk);
   const tie=new THREE.Mesh(new THREE.TorusGeometry(.16,.025,8,16),darkMud);
   tie.rotation.x=Math.PI/2;tie.position.set(x-face*2.5,.62,z-sz/2+.75+i*.8);scene.add(tie)}}
 // shower in south-back corner + warm house light
 shower(x-face*(sx/2-1.05),z+sz/2-.25,face>0?-Math.PI/2:Math.PI/2,[0xbfe8d8,0xbcd8ff,0xffe0c0,0xd8c8ff][theme]);
 const hl=new THREE.PointLight(0xffb066,5,8,1.8);hl.position.set(x,2.7,z);scene.add(hl);
}
function villageHouse(x,z,sx,sz,face,theme){
 const fx=x+face*sx/2,seg=(sz-1.5)/2;
 box(x-face*sx/2,3,z,.6,6,sz);box(x,3,z-sz/2,sx,6,.6);box(x,3,z+sz/2,sx,6,.6);
 box(fx,3,z-(.75+seg/2),.6,6,seg);box(fx,3,z+(.75+seg/2),.6,6,seg);
 box(fx,4.6,z,.6,2.8,1.5);box(x,6.1,z,sx+.4,.3,sz+.4,wood);
 houseDoor(fx,z,0);lantern(x,3.1,z);furnishHouse(x,z,sx,sz,face,theme);
}
villageHouse(-7,15.5,8,7,1,0);villageHouse(-7.5,23.5,7,6,1,1);villageHouse(7,15.5,8,7,-1,2);
box(-5.5,3,28.4,6,6,1);box(5.5,3,28.4,6,6,1);box(0,5.4,28.4,5,1.2,1);box(0,6.15,28.4,17.7,.35,1.7,wood); // arch into the douar
// Enterable neighbour house (east, door gap in west wall z 23..25)
box(4,3,22,.6,6,2);box(4,3,26,.6,6,2);box(11,3,24,.6,6,6);box(7.5,3,21,7.6,6,.6);box(7.5,3,27,7.6,6,.6);
box(7.5,6.1,24,8,.3,6.8,wood);box(4,4.6,24,.6,2.8,2); // lintel above door (no collider: high)
const houseRug=new THREE.Mesh(new THREE.PlaneGeometry(4.6,3.6),rug.material);
houseRug.rotation.x=-Math.PI/2;houseRug.position.set(7.5,.03,24);houseRug.receiveShadow=true;scene.add(houseRug);
cyl(8.6,.4,24,.75,.85,.1,brass,22);cyl(8.6,.2,24,.1,.24,.4,iron,12);pot(10.2,22.2,1);pot(5.2,26.2,.9);
houseDoor(4,24,0);lantern(7.5,3.1,24);
furnishHouse(7.5,24,7.6,6,-1,3);
for(const [bx2,bz2] of [[9.8,22],[9.8,26],[6,26.2]]){const b=new THREE.Mesh(new THREE.CylinderGeometry(.52,.52,1.25,14),wood);
 b.position.set(bx2,.63,bz2);b.castShadow=true;scene.add(b);colliders.push({x:bx2,z:bz2,hx:.58,hz:.58})}
for(let i=0;i<5;i++){const toy=new THREE.Mesh(new THREE.BoxGeometry(.34,.34,.34),
 new THREE.MeshStandardMaterial({color:[0xc23b4e,0xe8a33d,0x2e7d6b,0x3a5a9c,0xe8d9ae][i],roughness:.7}));
 toy.position.set(6.2+i*.5,.18,22.3+(i%2)*.5);toy.rotation.y=i*.6;scene.add(toy)}
const drawTex=texture((g,w,h)=>{g.fillStyle='#efe6d0';g.fillRect(0,0,w,h);g.strokeStyle='#333';g.lineWidth=4;
 g.strokeRect(60,90,130,100);g.beginPath();g.moveTo(50,90);g.lineTo(125,35);g.lineTo(200,90);g.stroke();
 g.strokeStyle='#c9a227';g.beginPath();g.arc(205,45,22,0,7);g.stroke()},256,256,1,1);
const drawing=new THREE.Mesh(new THREE.PlaneGeometry(.8,.8),new THREE.MeshStandardMaterial({map:drawTex,roughness:.9}));
drawing.position.set(10.65,2.2,24);drawing.rotation.y=-Math.PI/2;scene.add(drawing);
lantern(-2.8,2.9,16);lantern(2.8,2.9,21.5);lantern(0,3.1,27.6);
let alleyWhispered=false;
let tvTimer=0,tvWhispered=false;

// ---- Achraf: prominent character sitting asleep, leaning against the alley wall ----
// Technique (open-source FPS/character examples, e.g. three-player-controller MIT,
// three-stdlib): build the figure in a local "facing +z" space with jointed
// capsule limbs, then rotate the group into place. Face texture is wrapped on a
// curved cylinder segment so features stay readable from the alley.
const friend=new THREE.Group();friend.position.set(2.62,0,20.1);friend.rotation.y=-Math.PI/2;friend.scale.setScalar(1.12);scene.add(friend);
const djellabaTex=texture((g,w,h)=>{g.fillStyle='#57452f';g.fillRect(0,0,w,h);
 for(let x=0;x<w;x+=10){g.fillStyle=x%20?'rgba(255,240,210,.035)':'rgba(30,20,10,.14)';g.fillRect(x,0,4,h)}
 for(let y=0;y<h;y+=3){g.fillStyle='rgba(0,0,0,.06)';g.fillRect(0,y,w,1)}},256,256,3,2);
const hoodieMat=new THREE.MeshStandardMaterial({map:djellabaTex,roughness:1}); // djellaba wool
const hoodieDark=new THREE.MeshStandardMaterial({color:0x54432f,roughness:1});
const skinMat=new THREE.MeshStandardMaterial({color:0xc89878,roughness:.72});
const pantsMat=new THREE.MeshStandardMaterial({color:0x23262e,roughness:.95});
function fmesh(geo,mat,x,y,z,rx=0,ry=0,rz=0){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.castShadow=m.receiveShadow=true;friend.add(m);return m}
function limb(x1,y1,z1,x2,y2,z2,r,mat){const a=new THREE.Vector3(x1,y1,z1),b=new THREE.Vector3(x2,y2,z2);
 const d=b.clone().sub(a),len=d.length();
 const m=new THREE.Mesh(new THREE.CapsuleGeometry(r,Math.max(.01,len-r*1.2),5,12),mat);
 m.position.copy(a).add(b).multiplyScalar(.5);
 m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());
 m.castShadow=m.receiveShadow=true;friend.add(m);return m}
// cardboard mat under him + cushion against the wall
fmesh(new THREE.BoxGeometry(1.05,.04,1.7),new THREE.MeshStandardMaterial({color:0x9a7a52,roughness:1}),0,.03,.42);
fmesh(new THREE.BoxGeometry(.72,.78,.14),new THREE.MeshStandardMaterial({map:weaveTex('#274156','#d8c58f'),roughness:1}),0,.52,-.3,-.18);
// hips + torso leaning back on the wall (breathing chest)
fmesh(new THREE.SphereGeometry(.3,18,14),pantsMat,0,.3,-.02).scale.set(1.15,.72,1);
const friendChest=fmesh(new THREE.CapsuleGeometry(.29,.5,6,16),hoodieMat,0,.78,-.14,-.16);
friendChest.scale.set(1.12,1,.82);
fmesh(new THREE.SphereGeometry(.27,16,12),hoodieMat,0,1.08,-.2,-.16).scale.set(1.28,.66,.85); // shoulders
fmesh(new THREE.BoxGeometry(.05,.72,.02),new THREE.MeshStandardMaterial({color:0xd8c58f,roughness:.8}),0,.82,.16,-.16); // sfifa trim
for(let bi=0;bi<5;bi++)fmesh(new THREE.SphereGeometry(.022,8,8),brass,0,1.12-bi*.15,.185-bi*.008); // djellaba buttons
const skirt=fmesh(new THREE.CylinderGeometry(.34,.52,.62,18,1,true),hoodieMat,0,.34,.18,.5);skirt.scale.set(1.05,1,.9); // robe over legs
// arms: upper arms down the sides, forearms crossed resting in his lap
limb(-.36,1.06,-.16,-.46,.6,.02,.14,hoodieMat);limb(.36,1.06,-.16,.46,.6,.02,.14,hoodieMat);
limb(-.46,.6,.02,-.08,.42,.34,.11,hoodieMat);limb(.46,.6,.02,.1,.38,.36,.11,hoodieMat);
for(const [hx,hy,hz,ry] of [[-.04,.42,.38,.5],[.13,.38,.4,-.5]]){
 const hand=fmesh(new THREE.SphereGeometry(.09,14,12),skinMat,hx,hy,hz);hand.scale.set(.85,.55,1.3);hand.rotation.y=ry;
 for(let fi=0;fi<4;fi++)limb(hx+(fi-1.5)*.038,hy-.01,hz+.09,hx+(fi-1.5)*.045,hy-.045,hz+.2,.016,skinMat);
 limb(hx+(ry>0?.07:-.07),hy,hz+.02,hx+(ry>0?.11:-.11),hy-.03,hz+.11,.018,skinMat)} // fingers + thumbs
// legs stretched forward on the ground, knees slightly bent, shoes up
limb(-.17,.3,.08,-.2,.24,.62,.135,pantsMat);limb(.17,.3,.08,.22,.24,.62,.135,pantsMat);
fmesh(new THREE.SphereGeometry(.14,14,12),pantsMat,-.2,.25,.66);fmesh(new THREE.SphereGeometry(.14,14,12),pantsMat,.22,.25,.66);
limb(-.2,.24,.66,-.24,.13,1.18,.11,pantsMat);limb(.22,.24,.66,.28,.13,1.16,.11,pantsMat);
const shoeMat=new THREE.MeshStandardMaterial({color:0x1a1a1e,roughness:.55});
const soleMat=new THREE.MeshStandardMaterial({color:0xd8d2c4,roughness:.8});
for(const sx of[-.26,.3]){fmesh(new THREE.BoxGeometry(.16,.13,.36),shoeMat,sx,.1,1.34,-.35);
 fmesh(new THREE.BoxGeometry(.17,.045,.38),soleMat,sx,.045,1.36,-.35)}
// blanket draped over his legs
const friendBlanket=fmesh(new THREE.SphereGeometry(.55,20,14),new THREE.MeshStandardMaterial({map:weaveTex('#5d2330','#c9a24d'),roughness:1}),0,.2,.72);
friendBlanket.scale.set(.8,.3,.9);
// head group: upright, nodding in sleep, lifts when woken. Clear face, hair, ears, hood behind neck
const friendHead=new THREE.Group();friendHead.position.set(0,1.47,-.24);friendHead.rotation.x=.13;friend.add(friendHead);
fmesh(new THREE.CylinderGeometry(.08,.1,.3,12),skinMat,0,1.3,-.22,-.16); // neck
const skull=new THREE.Mesh(new THREE.SphereGeometry(.215,24,18),skinMat);
skull.scale.set(.88,1.08,.94);skull.castShadow=true;friendHead.add(skull);
const friendFaceTex=texLoader.load('friend-face.png');friendFaceTex.colorSpace=THREE.SRGBColorSpace;friendFaceTex.anisotropy=4;
const friendFace=new THREE.Mesh(
 new THREE.CylinderGeometry(.2,.185,.42,24,1,true,-.88,1.76),
 new THREE.MeshStandardMaterial({map:friendFaceTex,roughness:.65,transparent:true,side:THREE.DoubleSide}));
friendFace.position.set(0,-.01,.012);friendFace.scale.set(.92,1,1);friendHead.add(friendFace);
for(const ex of[-.19,.19]){const ear=new THREE.Mesh(new THREE.SphereGeometry(.055,10,8),skinMat);
 ear.scale.set(.45,1,.7);ear.position.set(ex,-.02,0);friendHead.add(ear)}
const hair=new THREE.Mesh(new THREE.SphereGeometry(.225,22,14,0,Math.PI*2,0,Math.PI*.58),
 new THREE.MeshStandardMaterial({color:0x14100e,roughness:.95,side:THREE.DoubleSide}));
hair.scale.set(.92,.95,.98);hair.position.set(0,.1,-.085);hair.rotation.x=-.72;friendHead.add(hair);
const hood=new THREE.Mesh(new THREE.ConeGeometry(.24,.55,16),hoodieMat);
hood.position.set(0,-.18,-.24);hood.rotation.x=-.9;hood.castShadow=true;friendHead.add(hood); // pointed djellaba hood, down
// jaw + animated mouth for speech
const jaw=new THREE.Mesh(new THREE.SphereGeometry(.13,16,12),skinMat);
jaw.scale.set(.95,.75,.9);jaw.position.set(0,-.17,.05);friendHead.add(jaw);
const friendMouth=new THREE.Mesh(new THREE.SphereGeometry(.045,12,8),
 new THREE.MeshStandardMaterial({color:0x4a2020,roughness:.7}));
friendMouth.scale.set(1.15,.18,.4);friendMouth.position.set(0,-.145,.185);friendHead.add(friendMouth);
// bag beside him + floating Zzz
const bag=fmesh(new THREE.SphereGeometry(.27,14,12),new THREE.MeshStandardMaterial({color:0x3a3f4a,roughness:1}),-.72,.22,-.18);
bag.scale.set(1,.85,1.25);
fmesh(new THREE.TorusGeometry(.18,.032,8,18),pantsMat,-.72,.46,-.18,0,0,.4);
const zzzTex=texture((g,w,h)=>{g.clearRect(0,0,w,h);g.fillStyle='rgba(220,232,255,.95)';g.font='bold 64px sans-serif';
 g.fillText('Z',30,150);g.font='bold 46px sans-serif';g.fillText('z',95,105);g.font='bold 34px sans-serif';g.fillText('z',140,68)},192,192,1,1);
const friendZzz=new THREE.Sprite(new THREE.SpriteMaterial({map:zzzTex,transparent:true,opacity:.85,depthWrite:false}));
friendZzz.scale.set(.55,.55,1);friendZzz.position.set(.3,1.95,.05);friend.add(friendZzz);
// guard lantern on ground beside him (warm light) + big key ring in lap
const guardLamp=new THREE.Group();guardLamp.position.set(.78,0,.55);friend.add(guardLamp);
const glBase=new THREE.Mesh(new THREE.CylinderGeometry(.11,.13,.05,12),iron);glBase.position.y=.03;guardLamp.add(glBase);
const glGlass=new THREE.Mesh(new THREE.CylinderGeometry(.085,.1,.24,12),
 new THREE.MeshStandardMaterial({color:0xffc46b,emissive:0xff9a2e,emissiveIntensity:2.4,transparent:true,opacity:.92}));
glGlass.position.y=.19;guardLamp.add(glGlass);lanternCores.push(glGlass);
const glTop=new THREE.Mesh(new THREE.ConeGeometry(.14,.12,12),iron);glTop.position.y=.37;guardLamp.add(glTop);
const glHandle=new THREE.Mesh(new THREE.TorusGeometry(.09,.014,8,18),iron);glHandle.position.y=.46;guardLamp.add(glHandle);
const guardLight=new THREE.PointLight(0xffa64e,7,7,1.9);guardLight.position.set(.78,.35,.55);friend.add(guardLight);
// Achraf's radio: wooden box, speaker grille, glowing dial, knobs, antenna
const radio=new THREE.Group();radio.position.set(-1.08,0,.98);radio.rotation.y=.5;radio.scale.setScalar(1.3);friend.add(radio);
const radioBody=new THREE.Mesh(new THREE.BoxGeometry(.58,.36,.24),wood);radioBody.position.y=.2;radioBody.castShadow=true;radio.add(radioBody);
const radioFace=new THREE.Mesh(new THREE.BoxGeometry(.54,.32,.02),new THREE.MeshStandardMaterial({color:0x3a2a1a,roughness:.7}));
radioFace.position.set(0,.2,.125);radio.add(radioFace);
for(let i=0;i<5;i++){const bar=new THREE.Mesh(new THREE.BoxGeometry(.2,.018,.012),brass);
 bar.position.set(-.14,.1+i*.055,.14);radio.add(bar)}
const dialTex=texture((g,w,h)=>{g.fillStyle='#f2d492';g.fillRect(0,0,w,h);g.fillStyle='#5a3a14';
 g.font='bold 26px sans-serif';g.textAlign='center';g.fillText('MED RADIO',w/2,34);
 g.font='20px sans-serif';g.fillText('88  92  96 100 104 108',w/2,66);
 g.fillStyle='#c23b2e';g.fillRect(w*.62,8,4,h-16)},256,80,1,1);
const dial=new THREE.Mesh(new THREE.PlaneGeometry(.24,.075),new THREE.MeshBasicMaterial({map:dialTex}));
dial.position.set(.13,.29,.14);radio.add(dial);
for(const dx of[.05,.21]){const knob=new THREE.Mesh(new THREE.CylinderGeometry(.04,.04,.035,14),brass);
 knob.rotation.x=Math.PI/2;knob.position.set(dx,.12,.145);radio.add(knob)}
const antenna=new THREE.Mesh(new THREE.CylinderGeometry(.006,.009,.85,6),iron);
antenna.position.set(-.34,.72,-.05);antenna.rotation.z=.55;radio.add(antenna);
const radioGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xffc766,transparent:true,opacity:.45,depthWrite:false}));
radioGlow.scale.set(.8,.55,1);radioGlow.position.set(.1,.28,.2);radio.add(radioGlow);
const keyRing=new THREE.Mesh(new THREE.TorusGeometry(.085,.014,8,22),brass);
keyRing.position.set(.02,.4,.46);keyRing.rotation.x=1.1;friend.add(keyRing);
for(let ki=0;ki<3;ki++){const key=new THREE.Group();
 const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.013,.013,.17,8),brass);shaft.position.y=-.1;key.add(shaft);
 const bow=new THREE.Mesh(new THREE.TorusGeometry(.032,.011,8,16),brass);key.add(bow);
 const tooth=new THREE.Mesh(new THREE.BoxGeometry(.045,.035,.014),brass);tooth.position.set(.03,-.17,0);key.add(tooth);
 key.position.set(.02+(ki-1)*.05,.4,.47);key.rotation.z=(ki-1)*.35;friend.add(key)}
// nameplate on wall above him
const achrafPlateTex=texture((g,w,h)=>{g.fillStyle='#2a1d10';g.fillRect(0,0,w,h);g.strokeStyle='#c9a24d';g.lineWidth=8;g.strokeRect(10,10,w-20,h-20);
 g.fillStyle='#ffdf9e';g.font='bold 54px sans-serif';g.textAlign='center';g.fillText('أشرف · عساس القصبة',w/2,h/2+24)},640,160,1,1);
const achrafPlate=new THREE.Mesh(new THREE.BoxGeometry(1.6,.44,.06),
 new THREE.MeshStandardMaterial({map:achrafPlateTex,emissive:0xffffff,emissiveMap:achrafPlateTex,emissiveIntensity:.75,roughness:.8}));
achrafPlate.position.set(0,2.62,-.22);achrafPlate.rotation.x=-.18;friend.add(achrafPlate);
const achrafPlateGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xffc766,transparent:true,opacity:.4,depthWrite:false}));
achrafPlateGlow.scale.set(2.4,.9,1);achrafPlateGlow.position.set(0,2.62,-.1);friend.add(achrafPlateGlow);
colliders.push({x:2.62,z:20.1,hx:.85,hz:.62});
let friendAwake=0,snoreTimer=3,darkWhisperTimer=6;
// Potato-head companion in a suit, sitting beside Achraf drinking tea
const potato=new THREE.Group();potato.position.set(2.62,0,21.95);potato.rotation.y=-Math.PI/2;scene.add(potato);
let potatoHead=null,potatoArm=null,potatoMouth=null,potatoTalk=0,potatoCooldown=0;
{const suitM=new THREE.MeshStandardMaterial({color:0x1c2432,roughness:.85});
 const shirtM=new THREE.MeshStandardMaterial({color:0xf0ead8,roughness:.9});
 const pm=(geo,mat,x,y,z,rx=0,ry=0,rz=0,parent=potato)=>{const m=new THREE.Mesh(geo,mat);
  m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.castShadow=m.receiveShadow=true;parent.add(m);return m};
 pm(new THREE.BoxGeometry(1.0,.05,1.5),new THREE.MeshStandardMaterial({map:weaveTex('#274156','#d8c58f'),roughness:1}),0,.03,.35);
 pm(new THREE.SphereGeometry(.3,18,14),suitM,0,.3,-.02).scale.set(1.15,.72,1);
 const torso=pm(new THREE.CapsuleGeometry(.3,.48,6,16),suitM,0,.8,-.12,-.14);torso.scale.set(1.12,1,.82);
 pm(new THREE.SphereGeometry(.27,16,12),suitM,0,1.1,-.18,-.14).scale.set(1.3,.66,.85);
 const shirt=pm(new THREE.PlaneGeometry(.3,.52),shirtM,0,.92,.17,-.14);
 pm(new THREE.BoxGeometry(.09,.5,.02),new THREE.MeshStandardMaterial({color:0x14181f,roughness:.7}),0,.9,.19,-.14); // tie
 for(const sx of[-1,1]){ // lapels
  pm(new THREE.BoxGeometry(.16,.44,.02),suitM,sx*.19,.96,.18,-.14,0,sx*.35)}
 // seated legs in suit trousers + shoes
 const plimb=(x1,y1,z1,x2,y2,z2,r,mat)=>{const a=new THREE.Vector3(x1,y1,z1),b=new THREE.Vector3(x2,y2,z2);
  const d=b.clone().sub(a),len=d.length();
  const m=new THREE.Mesh(new THREE.CapsuleGeometry(r,Math.max(.01,len-r*1.2),5,12),mat);
  m.position.copy(a).add(b).multiplyScalar(.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());
  m.castShadow=true;potato.add(m);return m};
 plimb(-.17,.3,.08,-.24,.2,.66,.13,suitM);plimb(.17,.3,.08,.26,.2,.66,.13,suitM);
 plimb(-.24,.2,.66,-.3,.11,1.14,.105,suitM);plimb(.26,.2,.66,.34,.11,1.12,.105,suitM);
 for(const sx of[-.32,.36])pm(new THREE.BoxGeometry(.16,.12,.36),new THREE.MeshStandardMaterial({color:0x141114,roughness:.4}),sx,.09,1.3,-.3);
 // left arm resting, right arm holding tea glass (sipping)
 plimb(-.37,1.08,-.14,-.48,.58,.04,.13,suitM);plimb(-.48,.58,.04,-.14,.4,.36,.1,suitM);
 pm(new THREE.SphereGeometry(.085,12,10),skinMat,-.1,.4,.4).scale.set(.85,.55,1.25);
 potatoArm=new THREE.Group();potatoArm.position.set(.37,1.08,-.14);potato.add(potatoArm);
 const upper=new THREE.Mesh(new THREE.CapsuleGeometry(.13,.3,5,12),suitM);
 upper.position.set(.08,-.24,.04);upper.rotation.z=-.3;upper.castShadow=true;potatoArm.add(upper);
 const fore=new THREE.Mesh(new THREE.CapsuleGeometry(.1,.26,5,12),suitM);
 fore.position.set(.02,-.48,.3);fore.rotation.x=1.15;fore.castShadow=true;potatoArm.add(fore);
 const hand=new THREE.Mesh(new THREE.SphereGeometry(.085,12,10),skinMat);
 hand.scale.set(.85,.6,1.2);hand.position.set(-.02,-.42,.52);potatoArm.add(hand);
 const teaGlass=new THREE.Group();teaGlass.position.set(-.02,-.34,.56);potatoArm.add(teaGlass);
 const glassM=new THREE.MeshStandardMaterial({color:0xd8e4e0,transparent:true,opacity:.45,roughness:.15,metalness:.1});
 const cup=new THREE.Mesh(new THREE.CylinderGeometry(.055,.042,.13,14,1,true),glassM);teaGlass.add(cup);
 const tea=new THREE.Mesh(new THREE.CylinderGeometry(.05,.04,.09,14),
  new THREE.MeshStandardMaterial({color:0xb45e14,emissive:0x552a05,roughness:.3}));
 tea.position.y=-.012;teaGlass.add(tea);
 const rim=new THREE.Mesh(new THREE.TorusGeometry(.055,.008,6,18),brass);
 rim.rotation.x=Math.PI/2;rim.position.y=.065;teaGlass.add(rim);
 // elongated potato head with the supplied face
 potatoHead=new THREE.Group();potatoHead.position.set(0,1.62,-.2);potato.add(potatoHead);
 const potatoSkinTex=texture((g,w,h)=>{g.fillStyle='#c99a5e';g.fillRect(0,0,w,h);
  for(let i=0;i<900;i++){g.fillStyle=`rgba(${110+Math.random()*70},${70+Math.random()*45},30,${.25+Math.random()*.5})`;
   g.beginPath();g.arc(Math.random()*w,Math.random()*h,1+Math.random()*4,0,7);g.fill()}},256,256,2,2);
 const skullP=new THREE.Mesh(new THREE.SphereGeometry(.34,26,22),
  new THREE.MeshStandardMaterial({map:potatoSkinTex,roughness:.82}));
 skullP.scale.set(.8,1.28,.86);skullP.castShadow=true;potatoHead.add(skullP);
 const potatoFaceTex=texLoader.load('potato-face.jpg');potatoFaceTex.colorSpace=THREE.SRGBColorSpace;potatoFaceTex.anisotropy=4;
 const faceP=new THREE.Mesh(new THREE.CylinderGeometry(.335,.3,.76,24,1,true,-.92,1.84),
  new THREE.MeshStandardMaterial({map:potatoFaceTex,emissive:0xffffff,emissiveMap:potatoFaceTex,emissiveIntensity:.28,roughness:.7,transparent:true,side:THREE.DoubleSide}));
 faceP.position.set(0,-.02,.035);faceP.scale.set(.92,1,1);potatoHead.add(faceP);
 potatoMouth=new THREE.Mesh(new THREE.SphereGeometry(.05,12,8),
  new THREE.MeshStandardMaterial({color:0x4a2418,roughness:.7}));
 potatoMouth.scale.set(1.2,.16,.4);potatoMouth.position.set(0,-.3,.27);potatoHead.add(potatoMouth);
 pm(new THREE.CylinderGeometry(.09,.11,.24,12),skinMat,0,1.24,-.18,-.1); // neck
 // tea tray with teapot + glasses between Achraf and potato (world space)
 const tray=new THREE.Group();tray.position.set(1.92,0,21.05);scene.add(tray);
 const trayTop=new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,.035,24),brass);
 trayTop.position.y=.3;trayTop.castShadow=true;tray.add(trayTop);
 const trayLeg=new THREE.Mesh(new THREE.CylinderGeometry(.035,.05,.3,10),iron);
 trayLeg.position.y=.15;tray.add(trayLeg);
 const potBody=new THREE.Mesh(new THREE.SphereGeometry(.17,18,14),
  new THREE.MeshStandardMaterial({color:0xc8ccd2,metalness:.9,roughness:.25}));
 potBody.scale.set(1,.82,1);potBody.position.y=.45;potBody.castShadow=true;tray.add(potBody);
 const spout=new THREE.Mesh(new THREE.CylinderGeometry(.02,.045,.3,10),potBody.material);
 spout.position.set(-.2,.52,0);spout.rotation.z=.95;tray.add(spout);
 const potHandle=new THREE.Mesh(new THREE.TorusGeometry(.11,.018,8,18),iron);
 potHandle.position.set(.19,.5,0);potHandle.rotation.z=-.4;tray.add(potHandle);
 const potLid=new THREE.Mesh(new THREE.ConeGeometry(.07,.09,14),brass);
 potLid.position.y=.61;tray.add(potLid);
 for(const [gx,gz] of [[.24,.18],[-.05,.3],[.1,-.28]]){
  const gl2=new THREE.Mesh(new THREE.CylinderGeometry(.05,.04,.12,12),
   new THREE.MeshStandardMaterial({color:0xb45e14,emissive:0x552a05,transparent:true,opacity:.9,roughness:.3}));
  gl2.position.set(gx,.38,gz);tray.add(gl2)}}
colliders.push({x:2.62,z:21.95,hx:.8,hz:.6});

// ---- The douar: whole village to roam (south of the arch) ----
const douarPath=new THREE.Mesh(new THREE.PlaneGeometry(7,26),new THREE.MeshStandardMaterial({...pbr('ground',3,10),color:0x8f7d66,roughness:.97}));
douarPath.rotation.x=-Math.PI/2;douarPath.position.set(0,.02,41);douarPath.receiveShadow=true;scene.add(douarPath);
const crossPath=new THREE.Mesh(new THREE.PlaneGeometry(30,5),douarPath.material);
crossPath.rotation.x=-Math.PI/2;crossPath.position.set(0,.015,40);crossPath.receiveShadow=true;scene.add(crossPath);
// boundary walls
box(-17,3,41,1,6,27);box(17,3,41,1,6,27);box(0,3,54.5,35,6,1);
// more enterable houses around the douar
villageHouse(-10.5,34,8,7,1,1);villageHouse(10.5,34,8,7,-1,0);
villageHouse(-10.5,47,8,7,1,2);villageHouse(10.5,47,8,7,-1,3);
// small square: stone circle, well, benches, market stalls
const square=new THREE.Mesh(new THREE.CircleGeometry(5.2,28),new THREE.MeshStandardMaterial({...pbr('ground',4,4),color:0xb8a488,roughness:.45}));
square.rotation.x=-Math.PI/2;square.position.set(0,.03,40);square.receiveShadow=true;scene.add(square);
const douarWell=new THREE.Mesh(new THREE.CylinderGeometry(1.05,1.15,.95,20,1,true),darkMud);
douarWell.position.set(0,.48,40);douarWell.castShadow=douarWell.receiveShadow=true;scene.add(douarWell);
colliders.push({x:0,z:40,hx:1.2,hz:1.2});
cyl(-1.1,1.5,40,.05,.05,2.1,wood,8);cyl(1.1,1.5,40,.05,.05,2.1,wood,8);
box(0,2.55,40,2.6,.12,.12,wood);
for(const [bx,bz,ry] of [[-3.6,37.6,.6],[3.6,42.4,-2.2],[-3.8,42.6,2.4]]){
 box(bx,.45,bz,1.9,.16,.55,wood,ry);box(bx,.2,bz,1.7,.4,.45,wood,ry)}
for(const [sx2,sz2,ry,col] of [[-5.6,44.5,.5,0x7a2430],[5.8,36.8,-.5,0x1f5c4d]]){
 box(sx2,.55,sz2,2.4,1.1,1.2,wood,ry);
 const canopy=box(sx2,2.05,sz2,2.9,.1,1.8,new THREE.MeshStandardMaterial({map:weaveTex('#'+col.toString(16).padStart(6,'0'),'#e8d9ae'),roughness:1}),ry);
 canopy.rotation.z=.1;
 for(let i=0;i<4;i++)pot(sx2-0.8+i*.55,sz2+(i%2?.35:-.35),.65)}
lantern(-4.4,3,40);lantern(4.4,3,40);lantern(0,3.2,50);lantern(-6,2.9,30.5);lantern(6,2.9,30.5);
// mosque with minaret (exterior, west side of square)
box(-13.5,3.2,40.5,5.5,6.4,8);box(-13.5,6.6,40.5,6,.35,8.5,wood);
const dome=new THREE.Mesh(new THREE.SphereGeometry(2.1,20,12,0,Math.PI*2,0,Math.PI/2),
 new THREE.MeshStandardMaterial({color:0x1f5c4d,roughness:.4,metalness:.3}));
dome.position.set(-13.5,6.75,40.5);dome.castShadow=true;scene.add(dome);
box(-10.9,6,36.8,1.5,12,1.5,darkMud);box(-10.9,10.6,36.8,2,.35,2,wood);
const minDome=new THREE.Mesh(new THREE.ConeGeometry(1.15,1.7,4),new THREE.MeshStandardMaterial({color:0x1f5c4d,roughness:.45,flatShading:true}));
minDome.position.set(-10.9,13.1,36.8);minDome.rotation.y=Math.PI/4;scene.add(minDome);
const crescent=new THREE.Mesh(new THREE.TorusGeometry(.32,.06,8,20,Math.PI*1.45),
 new THREE.MeshStandardMaterial({color:0xc9a227,metalness:.9,roughness:.3,emissive:0x8a5a12,emissiveIntensity:1.5}));
crescent.position.set(-10.9,14.25,36.8);crescent.rotation.z=Math.PI*.78;scene.add(crescent);
const mosqueDoor=new THREE.Mesh(new THREE.PlaneGeometry(1.5,2.7),new THREE.MeshStandardMaterial({color:0x2a1c10,roughness:.9}));
mosqueDoor.position.set(-10.72,1.35,40.5);mosqueDoor.rotation.y=Math.PI/2;scene.add(mosqueDoor);
lantern(-10.4,2.9,38.9);lantern(-10.4,2.9,42.1);
// palms + fields on the east edge
function palm(x,z,h=5.5){const trunk=cyl(x,h/2,z,.14,.2,h,wood,8);trunk.rotation.z=.08;
 for(let i=0;i<7;i++){const fr=new THREE.Mesh(new THREE.ConeGeometry(.32,2.6,5),
  new THREE.MeshStandardMaterial({color:0x2e6b3a,roughness:1,flatShading:true}));
  const a=i/7*Math.PI*2;fr.position.set(x+Math.cos(a)*1.05,h+.35,z+Math.sin(a)*1.05);
  fr.rotation.set(Math.sin(a)*1.15,0,-Math.cos(a)*1.15);fr.castShadow=true;scene.add(fr)}
 colliders.push({x,z,hx:.3,hz:.3})}
for(const [px,pz] of [[14.5,31],[15,38],[14.2,45],[15.2,51],[-14.8,50],[-15,31.5]])palm(px,pz,5+Math.random()*1.6);
const field=new THREE.Mesh(new THREE.PlaneGeometry(9,20),new THREE.MeshStandardMaterial({color:0x3d5a26,roughness:1}));
field.rotation.x=-Math.PI/2;field.position.set(13,.015,41);field.receiveShadow=true;scene.add(field);
for(let i=0;i<70;i++){const w=new THREE.Mesh(new THREE.ConeGeometry(.09,.75,5),
 new THREE.MeshStandardMaterial({color:0xc9a24d,roughness:1,flatShading:true}));
 w.position.set(9.5+Math.random()*7,.38,32+Math.random()*18);scene.add(w)}
// treasure clues scattered across the douar (free roam, optional order)
const clueNotes=[];
const clueData=[
 [-10.2,34,'دليل الكنز: «الخباز خبى المفتاح الثاني في الفرن… والجن كيسمع»'],
 [10.2,34,'دليل الكنز: «النساجة نسجات الخريطة في زربية حمراء»'],
 [-10.2,47,'دليل الكنز: «العجوز كتعرف اسم الجن… ولكن ما كتقولوش»'],
 [10.2,47,'دليل الكنز: «الدراري رسمو الصندوق تحت القصبة»'],
 [-10.2,40.5,'دليل الكنز: «قبل الفجر، قرا الصفحات بصوت عال قدام الصندوق»'],
 [2.2,38.2,'دليل الكنز: «سبع صفحات… سبع خطوات… والكنز في السرداب»']];
for(const [cx,cz,txt] of clueData){
 const n=new THREE.Mesh(new THREE.PlaneGeometry(.42,.55),
  new THREE.MeshStandardMaterial({color:0xe8d9ae,side:THREE.DoubleSide,emissive:0x443300}));
 n.position.set(cx,1.15,cz);n.rotation.set(-.3,Math.random(),.08);scene.add(n);
 clueNotes.push({mesh:n,x:cx,z:cz,txt,got:false})}
let cluesGot=0;
// treasure chest in the cellar (final)
const chest=new THREE.Group();chest.position.set(3.6,0,-35.6);chest.rotation.y=-.5;scene.add(chest);
const chestBase=new THREE.Mesh(new THREE.BoxGeometry(1.25,.62,.8),wood);chestBase.position.y=.31;chestBase.castShadow=true;chest.add(chestBase);
for(const dx of[-.45,0,.45]){const band=new THREE.Mesh(new THREE.BoxGeometry(.09,.66,.84),iron);band.position.set(dx,.31,0);chest.add(band)}
const chestLid=new THREE.Group();chestLid.position.set(0,.62,-.4);chest.add(chestLid);
const lidMesh=new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,1.25,14,1,false,0,Math.PI),wood);
lidMesh.rotation.z=Math.PI/2;lidMesh.rotation.y=Math.PI/2;lidMesh.position.set(0,0,.4);lidMesh.castShadow=true;chestLid.add(lidMesh);
const goldMat=new THREE.MeshStandardMaterial({color:0xe8b93d,metalness:.95,roughness:.22,emissive:0x553a00});
for(let i=0;i<26;i++){const coin=new THREE.Mesh(new THREE.CylinderGeometry(.07,.07,.02,12),goldMat);
 coin.position.set((Math.random()-.5)*.95,.6+Math.random()*.14,(Math.random()-.5)*.5);
 coin.rotation.set(Math.random(),Math.random(),Math.random());chest.add(coin)}
for(let i=0;i<7;i++){const gem=new THREE.Mesh(new THREE.OctahedronGeometry(.07),
 new THREE.MeshStandardMaterial({color:[0xc23b4e,0x2e7d6b,0x3a5a9c][i%3],metalness:.4,roughness:.15,emissive:0x221111}));
 gem.position.set((Math.random()-.5)*.9,.68,(Math.random()-.5)*.45);chest.add(gem)}
const chestLight=new THREE.PointLight(0xffc95e,0,7,1.7);chestLight.position.set(3.6,1.4,-35.6);scene.add(chestLight);
// Glowing scroll that rises from the chest at the ending — teaser for the next mission
const artifact=new THREE.Group();artifact.position.set(3.6,.72,-35.6);artifact.visible=false;scene.add(artifact);
const scrollMat=new THREE.MeshStandardMaterial({color:0xf3dfae,emissive:0xcc8a2a,emissiveIntensity:1.5,roughness:.6,transparent:true,opacity:0});
const scroll=new THREE.Mesh(new THREE.CylinderGeometry(.1,.1,.78,18),scrollMat);scroll.rotation.z=Math.PI/2;artifact.add(scroll);
const scrollSheet=new THREE.Mesh(new THREE.PlaneGeometry(.62,.5),new THREE.MeshStandardMaterial({color:0xf7e8c0,emissive:0xbb7a22,emissiveIntensity:.55,side:THREE.DoubleSide,transparent:true,opacity:0}));
scrollSheet.position.set(0,-.3,.02);artifact.add(scrollSheet);
for(const dx of[-.42,.42]){const cap=new THREE.Mesh(new THREE.SphereGeometry(.085,14,10),goldMat);cap.position.x=dx;artifact.add(cap)}
const ribbon=new THREE.Mesh(new THREE.TorusGeometry(.115,.028,8,20),new THREE.MeshStandardMaterial({color:0x9e2432,emissive:0x550f18,roughness:.5}));
ribbon.rotation.y=Math.PI/2;artifact.add(ribbon);
const artifactGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xffd98a,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending}));
artifactGlow.scale.set(2.1,2.1,1);artifact.add(artifactGlow);
colliders.push({x:3.6,z:-35.6,hx:.75,hz:.55});
let treasureOpened=false,endingT=-1,teaserEl=null,cineT=-1,cineEl=null,cineFlags={};
// ---- Opening cinematic set: dusk road to the kasbah (x=70, off-map) ----
const cineSet=new THREE.Group();scene.add(cineSet);
const roadCurveX=z=>70+Math.sin(z*.038)*6.5*Math.min(1,Math.max(0,(z-2)/46));
{const sandTex=texture((g,w,h)=>{g.fillStyle='#6e5638';g.fillRect(0,0,w,h);
  for(let i=0;i<14000;i++){g.fillStyle=`rgba(${120+Math.random()*90},${88+Math.random()*60},${48+Math.random()*36},.5)`;
   g.fillRect(Math.random()*w,Math.random()*h,2,2)}
  for(let i=0;i<260;i++){g.fillStyle=`rgba(60,44,28,${.25+Math.random()*.4})`;
   g.beginPath();g.arc(Math.random()*w,Math.random()*h,2+Math.random()*6,0,7);g.fill()}},512,512,18,24);
 const sand=new THREE.Mesh(new THREE.PlaneGeometry(130,210),new THREE.MeshStandardMaterial({map:sandTex,color:0xb99a72,roughness:1,metalness:0}));
 sand.rotation.x=-Math.PI/2;sand.position.set(70,-.03,72);sand.receiveShadow=true;cineSet.add(sand);
 const asphaltTex=texture((g,w,h)=>{g.fillStyle='#26262a';g.fillRect(0,0,w,h);
  for(let i=0;i<16000;i++){const v=28+Math.random()*55;g.fillStyle=`rgba(${v},${v},${v+6},.55)`;
   g.fillRect(Math.random()*w,Math.random()*h,1.6,1.6)}
  g.strokeStyle='rgba(12,12,14,.7)';for(let i=0;i<14;i++){g.beginPath();let x=Math.random()*w,y=Math.random()*h;
   g.moveTo(x,y);for(let j=0;j<5;j++){x+=(Math.random()-.5)*70;y+=(Math.random()-.5)*70;g.lineTo(x,y)}g.stroke()}
  for(let i=0;i<10;i++){g.fillStyle=`rgba(16,16,18,${.2+Math.random()*.3})`;
   g.beginPath();g.ellipse(Math.random()*w,Math.random()*h,20+Math.random()*50,10+Math.random()*26,Math.random()*3,0,7);g.fill()}},512,512,1,1);
 const roadMat=new THREE.MeshStandardMaterial({map:asphaltTex,color:0x9a9aa2,roughness:.98,metalness:0});
 const gravelMat=new THREE.MeshStandardMaterial({map:sandTex,color:0x8a7355,roughness:1,metalness:0});
 const dashMat=new THREE.MeshStandardMaterial({color:0xe6dfc2,roughness:.85,emissive:0x35301f});
 const postMat=new THREE.MeshStandardMaterial({color:0xd8d4c8,roughness:.8});
 const reflMat=new THREE.MeshBasicMaterial({color:0xff5a3c});
 for(let z=176;z>-22;z-=4){const cx=roadCurveX(z),ang=Math.atan2(roadCurveX(z-4)-cx,-4);
  const shoulder=new THREE.Mesh(new THREE.PlaneGeometry(8.6,4.7),gravelMat);
  shoulder.rotation.set(-Math.PI/2,0,ang);shoulder.position.set(cx,.005,z-2);shoulder.receiveShadow=true;cineSet.add(shoulder);
  const seg=new THREE.Mesh(new THREE.PlaneGeometry(6.4,4.7),roadMat);
  seg.rotation.set(-Math.PI/2,0,ang);seg.position.set(cx,.025,z-2);seg.receiveShadow=true;cineSet.add(seg);
  const d=new THREE.Mesh(new THREE.PlaneGeometry(.18,1.8),dashMat);
  d.rotation.set(-Math.PI/2,0,ang);d.position.set(cx,.045,z);cineSet.add(d);
  for(const off of[-2.95,2.95]){const line=new THREE.Mesh(new THREE.PlaneGeometry(.13,4.55),dashMat);
   line.rotation.set(-Math.PI/2,0,ang);line.position.set(cx+off*Math.cos(ang),.04,z-2+off*Math.sin(ang));cineSet.add(line)}
  if(z%16===0)for(const off of[-3.85,3.85]){const px=cx+off*Math.cos(ang),pz=z-2+off*Math.sin(ang);
   const post=new THREE.Mesh(new THREE.BoxGeometry(.09,.75,.09),postMat);post.position.set(px,.37,pz);cineSet.add(post);
   const cap=new THREE.Mesh(new THREE.BoxGeometry(.1,.16,.1),reflMat);cap.position.set(px,.68,pz);cineSet.add(cap)}}
 const trunkMat=new THREE.MeshStandardMaterial({color:0x5d4630,roughness:1});
 const leafMat=new THREE.MeshStandardMaterial({color:0x2e5230,roughness:1,flatShading:true});
 for(let i=0;i<34;i++){const side=i%2?1:-1,pz=168-i*5.6+Math.random()*2,px=roadCurveX(pz)+side*(7.5+Math.random()*4);
  const palm=new THREE.Group();palm.position.set(px,0,pz);cineSet.add(palm);
  const lean=side*(.5+Math.random()*.5);
  for(let segI=0;segI<6;segI++){const t=segI/6;
   const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.15-.05*t,.19-.05*t,1.05,8),trunkMat);
   trunk.position.set(lean*t*t,0.5+segI*.92,0);trunk.rotation.z=-lean*.16;trunk.castShadow=true;palm.add(trunk)}
  const topX=lean,topY=5.65;
  for(let f=0;f<13;f++){const a=f/13*Math.PI*2+Math.random()*.3;
   const fr=new THREE.Mesh(new THREE.ConeGeometry(.42,3.6,6),leafMat);
   fr.scale.set(1,1,.16);
   fr.position.set(topX+Math.cos(a)*1.35,topY+.28,Math.sin(a)*1.35);
   fr.rotation.set(Math.sin(a)*1.95,0,-Math.cos(a)*1.95);fr.castShadow=true;palm.add(fr)}
  const dates=new THREE.Mesh(new THREE.SphereGeometry(.3,8,8),new THREE.MeshStandardMaterial({color:0xb06a28,roughness:.9}));
  dates.position.set(topX,topY-.35,0);dates.scale.set(1,1.25,1);palm.add(dates)}
 const mtnMat=new THREE.MeshStandardMaterial({color:0x2a3040,roughness:1,flatShading:true});
 const snowMat=new THREE.MeshStandardMaterial({color:0xaebdd4,roughness:.9,flatShading:true});
 for(const [mx,mz,mh] of [[14,2,20],[26,-44,26],[126,4,22],[118,-48,29],[44,-78,25],[98,-80,28]]){
  const mg=new THREE.ConeGeometry(mh*.78,mh,11,4);const mp=mg.attributes.position;
  for(let vi=0;vi<mp.count;vi++){const vy=mp.getY(vi);
   if(vy<mh*.48){mp.setX(vi,mp.getX(vi)*(1+(Math.random()-.5)*.34));
    mp.setZ(vi,mp.getZ(vi)*(1+(Math.random()-.5)*.34))}}
  mg.computeVertexNormals();
  const m=new THREE.Mesh(mg,mtnMat);m.position.set(mx,mh/2-1,mz);m.rotation.y=Math.random()*3;cineSet.add(m);
  const cap=new THREE.Mesh(new THREE.ConeGeometry(mh*.15,mh*.22,11),snowMat);cap.position.set(mx,mh*.89-1,mz);cap.rotation.y=m.rotation.y;cineSet.add(cap)}
 const duskTex=texture((g,w,h)=>{const gr=g.createLinearGradient(0,0,0,h);
  gr.addColorStop(0,'#0a1026');gr.addColorStop(.55,'#3a2a44');gr.addColorStop(.82,'#a85a34');gr.addColorStop(1,'#e08a44');
  g.fillStyle=gr;g.fillRect(0,0,w,h)},64,512,1,1);
 const dusk=new THREE.Mesh(new THREE.PlaneGeometry(260,70),new THREE.MeshBasicMaterial({map:duskTex,fog:false}));
 dusk.position.set(70,24,-78);cineSet.add(dusk);
 // kasbah silhouette at road end
 const kb=new THREE.Group();kb.position.set(70,0,-18);cineSet.add(kb);
 const wall=new THREE.Mesh(new THREE.BoxGeometry(24,7.5,2),mud);wall.position.y=3.75;wall.castShadow=wall.receiveShadow=true;kb.add(wall);
 for(const tx of[-10.5,10.5]){const tw=new THREE.Mesh(new THREE.BoxGeometry(4.2,12.5,4.2),darkMud);
  tw.position.set(tx,6.25,0);tw.castShadow=true;kb.add(tw);
  const roof=new THREE.Mesh(new THREE.BoxGeometry(5,.8,5),wood);roof.position.set(tx,12.9,0);kb.add(roof)}
 for(let x=-11;x<=11;x+=2.2){const c=new THREE.Mesh(new THREE.BoxGeometry(1.1,1.1,2.2),darkMud);
  c.position.set(x,8,0);kb.add(c)}
 const winMat=new THREE.MeshBasicMaterial({color:0xffc36b});
 for(const [wx,wy] of [[-10.5,9],[-6,5],[6.5,5.6],[10.5,8.2],[-3,6.2],[3.4,4.6]]){
  const w=new THREE.Mesh(new THREE.PlaneGeometry(.55,.8),winMat);w.position.set(wx,wy,1.02);kb.add(w)}
 const gateDark=new THREE.Mesh(new THREE.PlaneGeometry(4.6,5.2),new THREE.MeshBasicMaterial({color:0x05070c}));
 gateDark.position.set(0,2.6,1.03);kb.add(gateDark);}
const cineGateL=new THREE.Group();cineGateL.position.set(67.7,0,-16.9);scene.add(cineGateL);
const cineGateR=new THREE.Group();cineGateR.position.set(72.3,0,-16.9);scene.add(cineGateR);
for(const [grp,dir] of [[cineGateL,1],[cineGateR,-1]]){
 const door=new THREE.Mesh(new THREE.BoxGeometry(2.3,5.2,.22),wood);
 door.position.set(dir*1.15,2.6,0);door.castShadow=true;grp.add(door);
 for(const by of[1.1,2.6,4.1]){const beam=new THREE.Mesh(new THREE.BoxGeometry(2.2,.34,.08),darkMud);
  beam.position.set(dir*1.15,by,.16);grp.add(beam)}}
for(const lx of[66.9,73.1]){const gl=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xffb45e,transparent:true,opacity:.85,depthWrite:false}));
 gl.scale.set(3.2,3.2,1);gl.position.set(lx,3.4,-16.4);scene.add(gl)}
// the car: old Moroccan «هيركات» kei pickup, original model, worn paint
const car=new THREE.Group();car.position.set(70,0,158);scene.add(car);
const carWheels=[];let steeringWheel=null,wiperL=null,wiperR=null;
{const wornTex=texture((g,w,h)=>{g.fillStyle='#7d8b84';g.fillRect(0,0,w,h);
  for(let i=0;i<2600;i++){g.fillStyle=`rgba(${90+Math.random()*70},${95+Math.random()*60},${85+Math.random()*45},.35)`;
   g.fillRect(Math.random()*w,Math.random()*h,2+Math.random()*7,1+Math.random()*3)}
  for(let i=0;i<46;i++){const x=Math.random()*w;g.fillStyle=`rgba(122,72,38,${.25+Math.random()*.45})`;
   g.fillRect(x,Math.random()*h*.5,2+Math.random()*4,26+Math.random()*90)}
  g.strokeStyle='rgba(40,36,30,.55)';for(let i=0;i<26;i++){g.beginPath();
   const x=Math.random()*w,y=Math.random()*h;g.moveTo(x,y);g.lineTo(x+(Math.random()-.5)*70,y+(Math.random()-.5)*16);g.stroke()}},512,512,1,1);
 const paint=new THREE.MeshStandardMaterial({map:wornTex,metalness:.25,roughness:.62});
 const paintPlain=new THREE.MeshStandardMaterial({color:0x74837b,metalness:.25,roughness:.65});
 const glass=new THREE.MeshPhysicalMaterial({color:0x9fc4d8,metalness:0,roughness:.06,transparent:true,opacity:.16,side:THREE.DoubleSide,depthWrite:false});
 const darkTrim=new THREE.MeshStandardMaterial({color:0x23211f,roughness:.9});
 const chrome=new THREE.MeshStandardMaterial({color:0xa9abad,metalness:.85,roughness:.35});
 const add=(geo,mat,x,y,z,rx=0,ry=0,rz=0)=>{const m=new THREE.Mesh(geo,mat);
  m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.castShadow=true;car.add(m);return m};
 // flat-front cab (kei style), no hood
 add(new THREE.BoxGeometry(1.72,.72,.24),paint,0,.68,-1.92);            // flat nose panel
 add(new THREE.BoxGeometry(1.72,.16,.3),darkTrim,0,.3,-1.94);           // bumper
 add(new THREE.BoxGeometry(.9,.2,.05),darkTrim,0,.62,-2.05);            // grille
 add(new THREE.BoxGeometry(1.72,.62,.14),paint,0,1.2,-.18);             // cab back lower
 add(new THREE.BoxGeometry(1.3,.44,.05),glass,0,1.72,-.18);             // rear window
 for(const sx of[-.8,.8])add(new THREE.BoxGeometry(.12,.62,.14),paint,sx,1.72,-.18);
 add(new THREE.BoxGeometry(1.72,.14,.14),paint,0,1.97,-.18);
 for(const sx of[-.83,.83]){                                            // doors: lower panel + framed window
  add(new THREE.BoxGeometry(.08,.68,1.58),paintPlain,sx,1.08,-1.02);
  add(new THREE.BoxGeometry(.03,.5,1.4),new THREE.MeshStandardMaterial({color:0x55483a,roughness:.95}),sx*.95,1.1,-1.02);
  add(new THREE.BoxGeometry(.05,.52,1.34),glass,sx,1.68,-1.04);
  add(new THREE.BoxGeometry(.09,.07,1.58),paint,sx,1.96,-1.02);
  add(new THREE.BoxGeometry(.09,.56,.09),paint,sx,1.68,-1.8);
  add(new THREE.BoxGeometry(.09,.56,.09),paint,sx,1.68,-.28);
  add(new THREE.BoxGeometry(.03,.03,1.5),darkTrim,sx*1.02,.78,-1.02)}  // side trim strip
 add(new THREE.BoxGeometry(1.78,.09,1.8),paintPlain,0,2.02,-1.02);      // roof
 add(new THREE.BoxGeometry(1.56,.6,.04),glass,0,1.66,-1.87,-.09);       // windshield glass
 add(new THREE.BoxGeometry(1.72,.12,.14),paint,0,1.98,-1.82);           // windshield header
 for(const sx of[-.86,.86]){add(new THREE.BoxGeometry(.05,.05,.34),chrome,sx,.98,-.55); // door handles
  const mir=add(new THREE.BoxGeometry(.07,.3,.2),darkTrim,sx*1.13,1.5,-1.72);       // side mirrors
  add(new THREE.PlaneGeometry(.15,.24),chrome,sx*1.13,1.5,-1.61)}
 // open bed with side walls, tailgate, crates and sacks
 add(new THREE.BoxGeometry(1.72,.14,2.2),paintPlain,0,.62,.95);
 for(const sx of[-.82,.82])add(new THREE.BoxGeometry(.09,.55,2.2),paint,sx,.95,.95);
 add(new THREE.BoxGeometry(1.72,.55,.09),paint,0,.95,2.02);
 const crateM=new THREE.MeshStandardMaterial({...pbr('wood',1,1),color:0x9a7a52,roughness:.95});
 add(new THREE.BoxGeometry(.72,.55,.72),crateM,-.4,1.0,1.35,0,.25);
 add(new THREE.BoxGeometry(.6,.45,.6),crateM,.42,.95,1.5,0,-.18);
 const sackM=new THREE.MeshStandardMaterial({color:0xa68d64,roughness:1});
 const sack=add(new THREE.SphereGeometry(.42,12,10),sackM,.1,1.02,.55);sack.scale.set(1,.78,1.15);
 // wheels (small kei wheels)
 const tire=new THREE.MeshStandardMaterial({color:0x111113,roughness:.95});
 for(const [wx,wz] of [[-.82,-1.35],[.82,-1.35],[-.82,1.4],[.82,1.4]]){
  const wheel=new THREE.Group();wheel.position.set(wx,.33,wz);car.add(wheel);carWheels.push(wheel);
  const t=new THREE.Mesh(new THREE.CylinderGeometry(.33,.33,.24,18),tire);t.rotation.z=Math.PI/2;wheel.add(t);
  const h=new THREE.Mesh(new THREE.CylinderGeometry(.16,.16,.26,12),chrome);h.rotation.z=Math.PI/2;wheel.add(h)}
 // round headlights + taillights
 const hlMat=new THREE.MeshBasicMaterial({color:0xfff2c4});
 for(const hx of[-.6,.6]){
  add(new THREE.TorusGeometry(.15,.035,8,20),chrome,hx,.74,-2.06);
  add(new THREE.CircleGeometry(.14,20),hlMat,hx,.74,-2.07,0,Math.PI);
  const gl=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xffe9a8,transparent:true,opacity:.95,depthWrite:false,blending:THREE.AdditiveBlending}));
  gl.scale.set(1.35,1.35,1);gl.position.set(hx,.74,-2.25);gl.name='headGlow';car.add(gl);
  add(new THREE.BoxGeometry(.3,.14,.06),new THREE.MeshBasicMaterial({color:0xc22a30}),hx,.78,2.08)}
 for(const hx of[-.6,.6])add(new THREE.BoxGeometry(.2,.09,.05),new THREE.MeshBasicMaterial({color:0xe07a28}),hx,.5,-2.06);
 for(const [ax,az] of [[-.86,-1.35],[.86,-1.35],[-.86,1.4],[.86,1.4]]){
  const arch=add(new THREE.TorusGeometry(.4,.055,8,18,Math.PI),darkTrim,ax,.36,az);
  arch.rotation.y=Math.PI/2}
 add(new THREE.BoxGeometry(1.66,.1,.1),darkTrim,0,.24,2.04);            // rear bumper
 // Moroccan plate (generic, original)
 const plateTex=texture((g,w,h)=>{g.fillStyle='#f2f0e8';g.fillRect(0,0,w,h);
  g.strokeStyle='#222';g.lineWidth=8;g.strokeRect(6,6,w-12,h-12);
  g.fillStyle='#1a1a1a';g.font='bold 74px Arial';g.textAlign='center';
  g.fillText('12345',w*.3,h*.72);g.fillText('أ',w*.62,h*.7);g.fillText('6',w*.85,h*.72);
  g.strokeStyle='#1a1a1a';g.lineWidth=4;g.beginPath();g.moveTo(w*.5,10);g.lineTo(w*.5,h-10);
  g.moveTo(w*.74,10);g.lineTo(w*.74,h-10);g.stroke()},512,128,1,1);
 const plateMat=new THREE.MeshBasicMaterial({map:plateTex});
 add(new THREE.PlaneGeometry(.62,.16),plateMat,0,.34,-2.1,0,Math.PI);
 add(new THREE.PlaneGeometry(.62,.16),plateMat,0,.62,2.08);
 // ---- driver-seat interior (first-person) ----
 const dashM=new THREE.MeshStandardMaterial({color:0x4a4238,roughness:.92,emissive:0x1c1610});
 add(new THREE.BoxGeometry(1.6,.13,.4),dashM,0,1.13,-1.66);             // dashboard top
 add(new THREE.BoxGeometry(1.6,.3,.08),dashM,0,.94,-1.8);
 const dashTex=texture((g,w,h)=>{g.fillStyle='#2c2823';g.fillRect(0,0,w,h);
  // speedometer + fuel dials
  for(const [cx,r] of [[150,86],[330,58]]){g.fillStyle='#171512';g.beginPath();g.arc(cx,128,r,0,7);g.fill();
   g.strokeStyle='#d8cfae';g.lineWidth=4;g.stroke();
   for(let i=0;i<=10;i++){const a=Math.PI*.75+i/10*Math.PI*1.5;
    g.beginPath();g.moveTo(cx+Math.cos(a)*(r-14),128+Math.sin(a)*(r-14));
    g.lineTo(cx+Math.cos(a)*(r-4),128+Math.sin(a)*(r-4));g.stroke()}
   g.strokeStyle='#c8402e';g.lineWidth=6;g.beginPath();g.moveTo(cx,128);
   const na=Math.PI*.75+6.2/10*Math.PI*1.5;g.lineTo(cx+Math.cos(na)*(r-18),128+Math.sin(na)*(r-18));g.stroke()}
  // MED RADIO dial
  g.fillStyle='#191713';g.fillRect(440,52,300,150);g.strokeStyle='#8a7a55';g.lineWidth=4;g.strokeRect(440,52,300,150);
  g.fillStyle='#ffb45e';g.font='bold 44px Arial';g.textAlign='center';g.fillText('MED RADIO',590,112);
  g.fillStyle='#d8cfae';g.font='26px Arial';g.fillText('88.2  FM',590,152);
  g.strokeStyle='#c8402e';g.lineWidth=5;g.beginPath();g.moveTo(505,176);g.lineTo(505,196);g.stroke();
  g.strokeStyle='#8a7a55';for(let x=465;x<720;x+=26){g.beginPath();g.moveTo(x,182);g.lineTo(x,194);g.stroke()}
  // vents
  g.fillStyle='#171512';for(const vx of[30,790])for(let i=0;i<4;i++)g.fillRect(vx,70+i*26,120,12)},1024,256,1,1);
 const dashFace=new THREE.Mesh(new THREE.PlaneGeometry(1.56,.39),
  new THREE.MeshStandardMaterial({map:dashTex,emissive:0xffffff,emissiveMap:dashTex,emissiveIntensity:.95,roughness:.9}));
 dashFace.position.set(0,1.02,-1.44);dashFace.rotation.x=-.16;car.add(dashFace);
 // steering wheel (turns while driving)
 steeringWheel=new THREE.Group();steeringWheel.position.set(-.4,1.0,-1.18);steeringWheel.rotation.x=-.38;car.add(steeringWheel);
 const swRim=new THREE.Mesh(new THREE.TorusGeometry(.235,.028,10,32),darkTrim);steeringWheel.add(swRim);
 for(const a of[0,2.1,4.2]){const spoke=new THREE.Mesh(new THREE.BoxGeometry(.44,.04,.028),darkTrim);
  spoke.rotation.z=a;steeringWheel.add(spoke)}
 const swHub=new THREE.Mesh(new THREE.CylinderGeometry(.085,.085,.07,14),darkTrim);
 swHub.rotation.x=Math.PI/2;steeringWheel.add(swHub);
 const column=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.34,8),darkTrim);
 column.position.set(-.4,.97,-1.32);column.rotation.x=1.15;car.add(column);
 // seats + gear stick
 const seatM=new THREE.MeshStandardMaterial({color:0x5d4a38,roughness:1});
 for(const sx of[-.42,.42]){add(new THREE.BoxGeometry(.6,.13,.55),seatM,sx,.6,-.7);
  add(new THREE.BoxGeometry(.6,.66,.13),seatM,sx,.98,-.4,-.1);
  add(new THREE.BoxGeometry(.34,.18,.1),seatM,sx,1.42,-.36,-.1)}
 add(new THREE.CylinderGeometry(.02,.025,.34,8),darkTrim,-.05,.78,-1.05,.25);
 add(new THREE.SphereGeometry(.05,10,8),darkTrim,-.05,.96,-1.1);
 // windshield dust/reflection layer + wipers + rearview mirror
 const dustTex=texture((g,w,h)=>{g.clearRect(0,0,w,h);
  for(let i=0;i<900;i++){g.fillStyle=`rgba(230,220,195,${.05+Math.random()*.22})`;
   g.fillRect(Math.random()*w,Math.random()*h,1.6,1.6)}
  const gr=g.createLinearGradient(0,0,w,h);gr.addColorStop(0,'rgba(255,180,110,.16)');
  gr.addColorStop(.5,'rgba(255,255,255,0)');gr.addColorStop(1,'rgba(140,170,255,.12)');
  g.fillStyle=gr;g.fillRect(0,0,w,h)},512,256,1,1);
 const shield=new THREE.Mesh(new THREE.PlaneGeometry(1.58,.6),
  new THREE.MeshBasicMaterial({map:dustTex,transparent:true,opacity:.32,depthWrite:false,side:THREE.DoubleSide}));
 shield.position.set(0,1.66,-1.9);shield.rotation.x=-.09;car.add(shield);
 for(const [wx,ref] of [[-.4,'L'],[.4,'R']]){
  const wiper=new THREE.Group();wiper.position.set(wx,1.34,-1.92);car.add(wiper);
  const arm=new THREE.Mesh(new THREE.BoxGeometry(.016,.34,.012),darkTrim);
  arm.position.y=.17;wiper.add(arm);
  const blade=new THREE.Mesh(new THREE.BoxGeometry(.024,.38,.016),darkTrim);
  blade.position.set(.03,.19,0);blade.rotation.z=.15;wiper.add(blade);
  wiper.rotation.z=wx<0?1.52:-1.52;
  if(ref==='L')wiperL=wiper;else wiperR=wiper}
 add(new THREE.BoxGeometry(.4,.12,.035),darkTrim,0,1.88,-1.74);
 add(new THREE.PlaneGeometry(.36,.09),chrome,0,1.88,-1.715);
 for(const sx of[-.82,.82])add(new THREE.BoxGeometry(.06,.66,.08),paint,sx,1.68,-1.84,-.09); // A-pillars
 const dome=new THREE.Mesh(new THREE.BoxGeometry(.5,.04,.18),new THREE.MeshBasicMaterial({color:0xffd9a0}));
 dome.position.set(0,1.93,-.95);car.add(dome);
}
const headLight=new THREE.SpotLight(0xffe2b0,260,55,.62,.7,1.6);
headLight.position.set(70,1,74);scene.add(headLight,headLight.target);headLight.target.position.set(70,0,40);

// ---- The jinn guarding the treasure: smoky apparitions, never fully clear ----
const jinn=new THREE.Group();scene.add(jinn);
const jinnMats=[];
function jinnMatOf(opts){const m=new THREE.MeshStandardMaterial({transparent:true,opacity:0,depthWrite:false,...opts});jinnMats.push(m);return m}
const jinnRobeMat=jinnMatOf({color:0x0a0e18,roughness:1,side:THREE.DoubleSide});
const jinnSkinMat=jinnMatOf({color:0x8a7a68,roughness:.65});
const jinnHairMat=jinnMatOf({color:0x0d0d10,roughness:.9});
const jinnCloak=new THREE.Mesh(new THREE.ConeGeometry(.66,2.35,16,1,true),jinnRobeMat);jinnCloak.position.y=1.12;jinn.add(jinnCloak);
const jinnTorso=new THREE.Mesh(new THREE.CylinderGeometry(.3,.46,1.05,14),jinnRobeMat);jinnTorso.position.y=1.85;jinn.add(jinnTorso);
const jinnShoulders=new THREE.Mesh(new THREE.SphereGeometry(.42,16,12),jinnRobeMat);
jinnShoulders.scale.set(1.25,.62,.8);jinnShoulders.position.y=2.32;jinn.add(jinnShoulders);
const jinnNeck=new THREE.Mesh(new THREE.CylinderGeometry(.11,.14,.42,12),jinnSkinMat);jinnNeck.position.y=2.55;jinn.add(jinnNeck);
// elongated 3D head with the face mapped around the jinnSkull (not a flat photo)
const jinnHeadGroup=new THREE.Group();jinnHeadGroup.position.y=2.95;jinn.add(jinnHeadGroup);
const jinnHeadTex=texLoader.load('jinn-head.jpg');jinnHeadTex.colorSpace=THREE.SRGBColorSpace;
const jinnHeadMat=jinnMatOf({map:jinnHeadTex,roughness:.55});
const jinnSkull=new THREE.Mesh(new THREE.SphereGeometry(.3,28,22,-Math.PI/2,Math.PI*2),jinnHeadMat);
jinnSkull.scale.set(.82,1.18,.88);jinnHeadGroup.add(jinnSkull);
const jinnJaw=new THREE.Mesh(new THREE.SphereGeometry(.19,18,14),jinnSkinMat);
jinnJaw.scale.set(.85,1.05,.9);jinnJaw.position.set(0,-.3,.05);jinnHeadGroup.add(jinnJaw);
const jinnHairCap=new THREE.Mesh(new THREE.SphereGeometry(.315,24,16,0,Math.PI*2,0,Math.PI*.52),jinnHairMat);
jinnHairCap.scale.set(.86,1.16,.92);jinnHairCap.position.set(0,.045,-.035);jinnHairCap.rotation.x=-.28;jinnHeadGroup.add(jinnHairCap);
for(const dx of[-.26,.26]){const ear=new THREE.Mesh(new THREE.ConeGeometry(.055,.2,8),jinnSkinMat);
 ear.position.set(dx,-.02,0);ear.rotation.z=dx<0?1.25:-1.25;jinnHeadGroup.add(ear)}
const jinnMouth=new THREE.Mesh(new THREE.SphereGeometry(.07,14,10),
 new THREE.MeshBasicMaterial({color:0x12060a,transparent:true,opacity:0}));
jinnMouth.scale.set(1.25,.18,.4);jinnMouth.position.set(0,-.34,.24);jinnHeadGroup.add(jinnMouth);
const eyeMat=new THREE.MeshBasicMaterial({color:0xffd76a,transparent:true,opacity:0});
for(const dx of[-.095,.095]){const eye=new THREE.Mesh(new THREE.SphereGeometry(.03,10,10),eyeMat);
 eye.position.set(dx,.06,.245);jinnHeadGroup.add(eye)}
// long arms with claw fingers, hanging from the robe
const jinnArms=[];
for(const side of[-1,1]){const arm=new THREE.Group();arm.position.set(side*.48,2.3,0);jinn.add(arm);
 const upper=new THREE.Mesh(new THREE.CylinderGeometry(.085,.07,.78,10),jinnRobeMat);
 upper.position.set(side*.1,-.36,0);upper.rotation.z=side*.24;arm.add(upper);
 const fore=new THREE.Mesh(new THREE.CylinderGeometry(.055,.045,.72,10),jinnSkinMat);
 fore.position.set(side*.24,-1.02,.06);fore.rotation.z=side*.1;arm.add(fore);
 const hand=new THREE.Mesh(new THREE.SphereGeometry(.085,12,10),jinnSkinMat);
 hand.scale.set(.8,1.25,.5);hand.position.set(side*.28,-1.42,.08);arm.add(hand);
 for(let f=0;f<4;f++){const claw=new THREE.Mesh(new THREE.ConeGeometry(.016,.17,6),jinnSkinMat);
  claw.position.set(side*.28+(f-1.5)*.038,-1.58,.1);claw.rotation.x=Math.PI;arm.add(claw)}
 jinnArms.push(arm)}
const jinnSmoke=[];
for(let i=0;i<7;i++){const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0x1a2233,transparent:true,opacity:0,depthWrite:false}));
 sp.scale.set(1.5,2,1);sp.position.set((Math.random()-.5)*1,.5+Math.random()*2,(Math.random()-.5)*1);
 jinn.add(sp);jinnSmoke.push(sp)}
jinn.visible=false;
let jinnTimer=14,jinnActive=0,jinnFinal=false;
const jinnSpots=[[-2.1,24.5],[0,35.2],[-8.6,40.5],[7.5,44],[-2,18.5],[0,-33.2]];
function summonJinn(x,z,final=false){jinn.position.set(x,0,z);jinn.visible=true;jinnActive=final?999:3.2;jinnFinal=final;
 whisper.volume(1);message('الجن: «الكنز ديالي…»');whisper.play()}
// Courtyard bench + pots
box(7.8,.45,8,1, .18,3,wood);box(7.8,.22,6.8,.9,.45,.25,wood);box(7.8,.22,9.2,.9,.45,.25,wood);
pot(-7.8,9.5,1.2);pot(7.9,-9.8,1.1);pot(-7.9,-9.6,.9);
// CC0 Poly Haven models (lantern, table, vase) — async, game works without them
const gltfLoader=new GLTFLoader();
function loadModel(path,x,y,z,targetH,ry=0){gltfLoader.load(path,g=>{
 const m=g.scene;const bb=new THREE.Box3().setFromObject(m);const h=bb.max.y-bb.min.y||1;
 m.scale.setScalar(targetH/h);m.position.set(x,y-bb.min.y*(targetH/h),z);m.rotation.y=ry;
 m.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true}});scene.add(m);
},undefined,e=>console.warn('model skipped',path,e))}
loadModel('models/wooden_lantern_01/wooden_lantern_01_1k.gltf',-4,.42,-15,.55,.6);
loadModel('models/wooden_lantern_01/wooden_lantern_01_1k.gltf',3.2,.8,-20.2,.5,-.4);
loadModel('models/wooden_table_02/wooden_table_02_1k.gltf',-5.5,0,-22.5,.78,.3);
loadModel('models/ceramic_vase_01/ceramic_vase_01_1k.gltf',-5.5,.8,-22.5,.5,0);
loadModel('models/ceramic_vase_01/ceramic_vase_01_1k.gltf',6.9,0,-17.8,.85,1.2);
colliders.push({x:-5.5,z:-22.5,hx:.8,hz:.8});

// ---- Spawn vista matched to launcher image: carved towers, warm gate, well, moon, snow Atlas ----
moon.position.set(20,27,-58);moonGlow.position.copy(moon.position);moonLight.position.copy(moon.position);
// Snow caps on the Atlas backdrop
scene.traverse(o=>{if(o.isMesh&&o.geometry?.type==='ConeGeometry'&&o.position.y>4&&Math.hypot(o.position.x,o.position.z)>40){
 const cap=new THREE.Mesh(new THREE.ConeGeometry(o.geometry.parameters.radius*.42,o.geometry.parameters.height*.34,5),
  new THREE.MeshStandardMaterial({color:0xe8eef7,roughness:.55,flatShading:true}));
 cap.position.set(o.position.x,o.position.y+o.geometry.parameters.height*.33,o.position.z);scene.add(cap)}});
// Carved Amazigh pattern panels on tower fronts
const carvedTex=texture((g,w,h)=>{g.fillStyle='#8a5f3d';g.fillRect(0,0,w,h);
 for(let i=0;i<5000;i++){g.fillStyle=`rgba(${60+Math.random()*70},${38+Math.random()*45},${20+Math.random()*25},.3)`;g.fillRect(Math.random()*w,Math.random()*h,3,2)}
 g.strokeStyle='rgba(52,32,18,.9)';g.lineWidth=5;
 for(let row=0;row<4;row++){const y=40+row*110;for(let x=0;x<8;x++){g.beginPath();g.moveTo(x*64,y+52);g.lineTo(x*64+32,y);g.lineTo(x*64+64,y+52);g.closePath();g.stroke()}}
 g.save();g.translate(w/2,h-95);g.rotate(Math.PI/4);g.lineWidth=7;g.strokeRect(-52,-52,104,104);g.strokeRect(-28,-28,56,56);g.restore();
},512,640,1,1);
const carvedMat=new THREE.MeshStandardMaterial({map:carvedTex,roughness:.95,bumpMap:carvedTex,bumpScale:.6});
for(const [x,z,ry] of [[-9,-9.45,0],[9,-9.45,0],[-7.45,-11,Math.PI/2],[7.45,-11,-Math.PI/2]]){
 const p=new THREE.Mesh(new THREE.PlaneGeometry(2.9,7.5),carvedMat);p.position.set(x,4.6,z);p.rotation.y=ry;p.receiveShadow=true;scene.add(p)}
// Warm light spilling from the great north doorway + flanking lanterns
const gateGlow=new THREE.PointLight(0xff9a3e,26,17,1.7);gateGlow.position.set(0,2.6,-9.6);scene.add(gateGlow);
const doorLight=new THREE.Mesh(new THREE.PlaneGeometry(2.7,3.9),new THREE.MeshBasicMaterial({color:0xffb45e,transparent:true,opacity:.16,blending:THREE.AdditiveBlending,depthWrite:false}));
doorLight.position.set(0,2,-10.42);scene.add(doorLight);
lantern(-2.6,2.9,-10.2);lantern(2.6,2.9,-10.2);
// Zellige edging strips along courtyard walls and path
for(const [x,z,w,ry] of [[-8.45,0,21,Math.PI/2],[8.45,0,21,-Math.PI/2],[-5.75,-10.45,6.5,0],[5.75,-10.45,6.5,0]]){
 const strip=new THREE.Mesh(new THREE.PlaneGeometry(w,.85),zelligeMatFor(w,.85));
 strip.position.set(x,.45,z);strip.rotation.y=ry;scene.add(strip)}
const path=new THREE.Mesh(new THREE.PlaneGeometry(2.6,19),new THREE.MeshStandardMaterial({...pbr('ground',2,8),color:0x77644e,roughness:.97,metalness:0}));
path.rotation.x=-Math.PI/2;path.position.set(0,.02,-1);path.receiveShadow=true;scene.add(path);
// Wet puddles reflecting moon/lantern light
for(const [x,z,sc] of [[2.8,5.5,1.6],[-3.2,-3,2.1],[4.5,-7.5,1.3],[-1.5,1.5,1.1]]){
 const pud=new THREE.Mesh(new THREE.CircleGeometry(sc,26),new THREE.MeshPhysicalMaterial({color:0x16283e,roughness:.04,metalness:.85,clearcoat:1,envMapIntensity:2}));
 pud.rotation.x=-Math.PI/2;pud.position.set(x,.025,z);pud.scale.y=.62;scene.add(pud)}
// Stone well wooden frame, rope and bucket (right of spawn view path)
for(const dx of [-1.15,1.15])cyl(-4+dx,1.25,2,.09,.11,2.5,wood,10);
const crossbar=cyl(-4,2.5,2,.07,.07,2.9,wood,10);crossbar.rotation.z=Math.PI/2;
cyl(-4,1.85,2,.018,.018,1.25,iron,6);
const bucket=cyl(-4,1.12,2,.24,.18,.34,wood,14);
const wellRim=new THREE.Mesh(new THREE.TorusGeometry(1.3,.14,10,28),darkMud);
wellRim.rotation.x=Math.PI/2;wellRim.position.set(-4,1.02,2);wellRim.castShadow=true;scene.add(wellRim);
// Low ground fog sprites drifting in the courtyard
const fogSprites=[];
for(let i=0;i<14;i++){const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xaFC4e0,transparent:true,opacity:.10,depthWrite:false}));
 sp.scale.set(9+Math.random()*8,2.2+Math.random()*1.4,1);
 sp.position.set((Math.random()-.5)*15,.55+Math.random()*.5,9-Math.random()*20);scene.add(sp);fogSprites.push(sp)}
// Visible flashlight beam: custom shader cone fading along its length and
// at the silhouette edge, starting ahead of the lens so it never fills screen.
function beamMaterial(color,strength){return new THREE.ShaderMaterial({
 uniforms:{uColor:{value:new THREE.Color(color)},uStrength:{value:strength},uFlick:{value:1}},
 vertexShader:`varying vec2 vUv;varying vec3 vN;varying vec3 vV;
  void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalMatrix*normal;vV=-mv.xyz;
  gl_Position=projectionMatrix*mv;}`,
 fragmentShader:`uniform vec3 uColor;uniform float uStrength;uniform float uFlick;
  varying vec2 vUv;varying vec3 vN;varying vec3 vV;
  void main(){float axial=pow(vUv.y,1.6);
   float rim=abs(dot(normalize(vN),normalize(vV)));
   float a=uStrength*uFlick*axial*smoothstep(0.,.55,rim);
   gl_FragColor=vec4(uColor,a);}`,
 transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.FrontSide,fog:false})}
const beamCone=new THREE.Mesh(new THREE.ConeGeometry(1.25,6.4,26,1,true),beamMaterial(0xfff2cf,.03));
beamCone.renderOrder=5;scene.add(beamCone);
const beamCore=new THREE.Mesh(new THREE.ConeGeometry(.36,6.4,22,1,true),beamMaterial(0xfff6da,.045));
beamCore.renderOrder=6;scene.add(beamCore);
// ---- First-person flashlight held in hand (viewmodel attached to camera) ----
// Alignment rule (standard FPS viewmodel technique): the model axis, the two
// SpotLights and the visible beam cones all share ONE axis — from the lens
// world position to the screen-centre point 8m ahead. Nothing is aimed from
// the camera centre any more, so hotspot, cone and lens always agree.
scene.add(camera);
const VM_POS=new THREE.Vector3(.28,-.275,-.6),VM_AIM=8;
const viewModel=new THREE.Group();viewModel.position.copy(VM_POS);
viewModel.rotation.set(Math.atan2(-VM_POS.y,VM_AIM),Math.atan2(VM_POS.x,VM_AIM),0);
camera.add(viewModel);
const gunMetal=new THREE.MeshStandardMaterial({color:0x343a42,metalness:.85,roughness:.32});
const gunDark=new THREE.MeshStandardMaterial({color:0x17191d,metalness:.7,roughness:.5});
const handSkin=new THREE.MeshStandardMaterial({color:0xb98a68,roughness:.68});
const handSkinDark=new THREE.MeshStandardMaterial({color:0xa87a5c,roughness:.72});
function vm(geo,mat,x,y,z,rx=0,ry=0,rz=0){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);viewModel.add(m);return m}
function vmTube(points,r,mat){const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
 const m=new THREE.Mesh(new THREE.TubeGeometry(curve,20,r,10),mat);viewModel.add(m);return m}
// flashlight body along -z: tail cap, grip rings, head, bezel, reflector, lens
vm(new THREE.CylinderGeometry(.033,.037,.3,22),gunMetal,0,0,.02,Math.PI/2);
vm(new THREE.CylinderGeometry(.041,.041,.055,22),gunDark,0,0,.185,Math.PI/2);
vm(new THREE.SphereGeometry(.036,16,12),gunDark,0,0,.215).scale.set(1,1,.55);
for(let i=0;i<5;i++)vm(new THREE.TorusGeometry(.0375,.0055,8,24),gunDark,0,0,.12-i*.045);
vm(new THREE.CylinderGeometry(.058,.041,.115,26),gunMetal,0,0,-.175,Math.PI/2);
vm(new THREE.TorusGeometry(.059,.0095,10,28),gunDark,0,0,-.232);
vm(new THREE.CylinderGeometry(.05,.028,.045,22,1,true),new THREE.MeshStandardMaterial({color:0xd8dde2,metalness:.95,roughness:.18,side:THREE.DoubleSide}),0,0,-.215,Math.PI/2);
const torchLens=vm(new THREE.CircleGeometry(.047,26),new THREE.MeshBasicMaterial({color:0xfff6da}),0,0,-.236,0,Math.PI);
const torchGlowSprite=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xffe9bb,transparent:true,opacity:.7,depthWrite:false}));
torchGlowSprite.scale.set(.3,.3,1);torchGlowSprite.position.set(0,0,-.27);viewModel.add(torchGlowSprite);
vm(new THREE.BoxGeometry(.026,.015,.065),new THREE.MeshStandardMaterial({color:0xc81e2b,roughness:.5}),0,.04,.13); // switch
const lensAnchor=new THREE.Object3D();lensAnchor.position.set(0,0,-.24);viewModel.add(lensAnchor);
// hand gripping the body: palm under/right, four fingers wrapped AROUND the
// cylinder (tube curves following its circumference), thumb along the top-left,
// wrist and sleeve leaving the frame bottom-right.
const handPalm=vm(new THREE.SphereGeometry(.078,18,14),handSkin,.038,-.052,.075,.25,0,-.35);handPalm.scale.set(.82,.72,1.55);
vm(new THREE.SphereGeometry(.055,14,12),handSkinDark,.055,-.028,.155).scale.set(.8,.75,1.2); // thenar pad
for(let i=0;i<4;i++){const z=.145-i*.05,r=.047-i*.0015,pts=[];
 for(let a=-.5;a<=3.65;a+=.55)pts.push([Math.cos(a)*r-.004,Math.sin(a)*r,z+Math.sin(a)*.006]);
 vmTube(pts,.0155-i*.0008,i%2?handSkinDark:handSkin);
 const tip=pts[pts.length-1];vm(new THREE.SphereGeometry(.0155-i*.0008,10,8),handSkin,tip[0],tip[1],tip[2]);
 vm(new THREE.SphereGeometry(.017,10,8),handSkin,Math.cos(1.15)*r,Math.sin(1.15)*r,z)} // knuckle
vmTube([[.055,-.045,.17],[.045,.005,.1],[.018,.04,.03],[-.012,.045,-.035]],.0165,handSkin); // thumb
vm(new THREE.SphereGeometry(.016,10,8),handSkin,-.016,.046,-.045);
const wrist=vm(new THREE.CapsuleGeometry(.046,.17,5,14),handSkin,.105,-.14,.26,.95,0,-.6);
const sleeve=vm(new THREE.CylinderGeometry(.078,.098,.34,18),new THREE.MeshStandardMaterial({color:0x2b3444,roughness:.95}),.19,-.27,.4,1.08,0,-.6);
viewModel.scale.setScalar(.88);
viewModel.traverse(o=>{o.frustumCulled=false});
let prevYaw=0,prevPitch=0,swayX=0,swayY=0;




const bvhMeshes=[];scene.traverse(o=>{if(o.isMesh&&o.geometry?.attributes?.position&&o!==sky&&o!==moon)bvhMeshes.push(o)});
const raycaster=new THREE.Raycaster();let rayTimer=0,wallDist=12;
// Collision is simple AABB (collide()) — no physics engine needed.

let composer=null,ao=null,smaa=null,fxaa=null,godRays=null,bloom=null,postLoading=false;
async function initPost(){if(composer||postLoading||quality===0)return;postLoading=true;
 try{const [{EffectComposer,RenderPass,EffectPass,BloomEffect,NoiseEffect,VignetteEffect,ChromaticAberrationEffect,SMAAEffect,FXAAEffect,GodRaysEffect},{N8AOPostPass}]=
  await Promise.all([import('postprocessing'),import('n8ao')]);
 composer=new EffectComposer(renderer,{frameBufferType:THREE.HalfFloatType});
 composer.addPass(new RenderPass(scene,camera));
 ao=new N8AOPostPass(scene,camera,innerWidth,innerHeight);ao.configuration.aoRadius=2.2;ao.configuration.intensity=2.4;
 ao.configuration.halfRes=true;ao.setQualityMode('Performance');composer.addPass(ao);
 bloom=new BloomEffect({intensity:.55,luminanceThreshold:.55});
 smaa=new SMAAEffect();fxaa=new FXAAEffect();
 godRays=new GodRaysEffect(camera,moon,{density:.96,decay:.92,weight:.32,exposure:.34,samples:40,clampMax:1});
 composer.addPass(new EffectPass(camera,bloom,new NoiseEffect({premultiply:true}),new VignetteEffect({offset:.22,darkness:.72}),smaa,fxaa,godRays));
 setQuality();
 }catch(e){console.warn('Postprocessing off',e);composer=null}postLoading=false}

const wind=new Howl({src:['audio/wind.mp3'],loop:true,volume:.35});
const whisper=new Howl({src:['audio/whisper.mp3'],volume:.5});
const knock=new Howl({src:['audio/knock.mp3'],volume:.9});
const night=new Howl({src:['audio/night.mp3'],loop:true,volume:.32});
const stepSnd=new Howl({src:['audio/step.mp3'],volume:.5});
const creak=new Howl({src:['audio/creak.mp3'],volume:.8});
const successSnd=new Howl({src:['audio/success.mp3'],volume:.8});
const failSnd=new Howl({src:['audio/fail.mp3'],volume:.7});
const pageSnd=new Howl({src:['audio/page.mp3'],volume:.9});
const heartbeat=new Howl({src:['audio/heartbeat.mp3'],loop:true,volume:0});
const dawnSnd=new Howl({src:['audio/dawn.mp3'],volume:.9});
const tvStatic=new Howl({src:['audio/tv-static.mp3'],loop:true,volume:0});
const snoreSnd=new Howl({src:['audio/snore.mp3'],volume:.6});
const achrafVoice=new Howl({src:['audio/achraf-voice.mp3'],volume:1});
achrafVoice.pos(2.62,1.55,20.1);achrafVoice.pannerAttr({panningModel:'HRTF',distanceModel:'inverse',refDistance:1.6,maxDistance:14,rolloffFactor:1.1});
const potatoVoice=new Howl({src:['audio/potato-voice.mp3'],volume:1});
potatoVoice.pos(2.62,1.5,21.95);potatoVoice.pannerAttr({panningModel:'HRTF',distanceModel:'inverse',refDistance:1.6,maxDistance:14,rolloffFactor:1.1});
function potatoSpeak(){if(potatoTalk>0||potatoCooldown>0)return;potatoTalk=6.2;potatoCooldown=26;
 potatoVoice.stop();potatoVoice.play();
 message('🥔 سير تلعب، راك غادي تجيبها فراسك، سير!',5200)}


// Achraf radio: real Med Radio live stream (official homepage medradio.ma,
// Infomaniak stream) when online; simulated station loop as offline fallback.
const MEDRADIO_STREAM='https://medradio.ice.infomaniak.ch/medradio-128.mp3';
const radioFallback=new Howl({src:['audio/radio-fallback.mp3'],loop:true,volume:0});
let radioLive=null,radioLiveOk=false,radioStarted=false,radioWatch=null,radioRetry=0;
function radioFallbackOn(){try{if(!radioFallback.playing())radioFallback.play()}catch(e){}}
function radioTryLive(){
 if(navigator.onLine===false){radioLiveOk=false;radioFallbackOn();return}
 try{if(radioLive){radioLive.pause();radioLive.removeAttribute('src');radioLive.load()}}catch(e){}
 radioLiveOk=false;
 try{radioLive=new Audio();radioLive.preload='auto';
  radioLive.src=MEDRADIO_STREAM;radioLive.volume=0;
  radioLive.addEventListener('playing',()=>{radioLiveOk=true;clearTimeout(radioWatch);
   try{radioFallback.pause()}catch(e){}});
  const fail=()=>{if(radioLiveOk){radioLiveOk=false}radioFallbackOn()};
  radioLive.addEventListener('error',fail);
  radioLive.addEventListener('stalled',()=>{setTimeout(()=>{if(radioLive&&radioLive.readyState<3){radioLiveOk=false;radioFallbackOn()}},2500)});
  radioLive.play().catch(fail);
  clearTimeout(radioWatch);
  radioWatch=setTimeout(()=>{if(!radioLiveOk)radioFallbackOn()},3500);
 }catch(e){radioFallbackOn()}}
function startRadio(){
 if(radioStarted)return;radioStarted=true;
 addEventListener('offline',()=>{radioLiveOk=false;try{radioLive&&radioLive.pause()}catch(e){}radioFallbackOn()});
 addEventListener('online',()=>radioTryLive());
 radioTryLive();
}
function radioTargetVol(){
 if(muted)return 0;
 if(cineT>=0)return cineT<36?.85:cineT<38.5?.4:Math.max(0,.4-(cineT-38.5)*.12);
 const rd=Math.hypot(camera.position.x-2.1,camera.position.z-19.4);
 return Math.max(0,Math.min(.85,1.05-rd*.09));}
let muted=localStorage.getItem('atlas-kasbah-muted')==='1';Howler.mute(muted);
const whisperLines=['همس: «ارجع…»','همس: «المخطوط ديالي…»','همس: «سمعتيني؟»'];let whisperIdx=0;
function whisperPlay(){whisper.play();message(whisperLines[whisperIdx++%whisperLines.length])}

// i18n: Arabic (Darija flavor) default, Français, English. Arabic strings are keys.
let lang=localStorage.getItem('atlas-kasbah-lang')||'ar';
const I18N={
fr:{'دوّر كل مرآة حتى يمر الضوء: الأولى مرة، الثانية مرتين، الثالثة بلا تدوير. الهمس كيزيد ملي تقرب.':'Tourne chaque miroir pour laisser passer la lumière : le premier une fois, le deuxième deux fois, le troisième pas du tout.',
'الساعة واقفة. الصفحة قالت: توقفت في 03:15. الوقت الآن ':'L’horloge est arrêtée. La page dit : 03:15. Heure actuelle ',
'قرأت الصفحة الأخيرة بصوت عال، فسكت الهمس لأول مرة. تحل الباب، ودخل ضوء الفجر للقصبة. خرجت… ولكن في جيبك صفحة ما كانتش في المخطوط: «ارجع الليلة الجاية». شكرا للعب قصبة الأطلس — لعبة من Youssef Oumalk.':'Tu as lu la dernière page à voix haute, et le murmure s’est tu pour la première fois. La porte s’ouvre, l’aube entre dans la kasbah. Tu es sorti… mais dans ta poche, une page qui n’était pas dans le manuscrit : « Reviens demain soir. » Merci d’avoir joué à la Kasbah de l’Atlas — un jeu de Youssef Oumalk.',
'قصبة الأطلس · Youssef Oumalk — الجودة الحالية: ':'Kasbah de l’Atlas · Youssef Oumalk — qualité actuelle : ','لعبة جديدة':'Nouvelle partie','متابعة':'Continuer','الجودة':'Qualité','عادية':'Normale','عالية':'Haute','عن اللعبة':'À propos','اللغة':'Langue','تفاعل':'Interagir','جري':'Courir','إغلاق':'Fermer',
'كنز مخبي في الدوار والقصبة، كيحرسو جن. اجمع صفحات خريطة الكنز، حل الألغاز، وافتح الصندوق قبل الفجر.':'Un trésor caché dans le douar et la kasbah, gardé par un djinn. Rassemble les pages de la carte, résous les énigmes et ouvre le coffre avant l’aube.',
'رعب نفسي مغربي بالصوت والهمسات، بلا وحش ظاهر. لعبة من Youssef Oumalk.':'Horreur psychologique marocaine, par le son et les murmures, sans monstre visible. Un jeu de Youssef Oumalk.',
'لعبة من تطوير':'Un jeu développé par','لغز الزليج':'Énigme du zellige','سمع الدقات… وعاود نفس الترتيب':'Écoute les coups… et répète le même ordre',
'الفصل 1 · الكنز: ابحث عن أول صفحة من خريطة الكنز قرب الباب الخشبي الأيمن':'Chapitre 1 · L’entrée : cherche la page du manuscrit près de la porte en bois de droite',
'الصفحة تقول: «المفتاح نائم فوق الماء». اذهب إلى البئر':'La page dit : « La clé dort sur l’eau. » Va au puits',
'افتح الباب الكبير بالمفتاح… واسمع جيدا':'Ouvre la grande porte avec la clé… et écoute bien',
'الفصل 2 · الزليج: ارجع لحائط الزليج وحل لغز الدقات':'Chapitre 2 · Zellige : retourne au mur de zellige et résous l’énigme des coups',
'تحل الباب السري. ادخل واجمع الصفحة الثانية في غرفة الضيوف':'La porte secrète s’ouvre. Entre et prends la deuxième page dans la chambre d’hôtes',
'الفصل 3 · المرايا: وجّه ضوء المصباح بالمرايا الثلاث في القاعة':'Chapitre 3 · Miroirs : guide la lumière avec les trois miroirs de la salle',
'اجمع الصفحة الثالثة في غرفة البرج':'Prends la troisième page dans la chambre de la tour',
'الفصل 4 · الساعة: أعد الساعة القديمة إلى وقت الحادثة 03:15':'Chapitre 4 · L’horloge : remets la vieille horloge à l’heure de l’accident, 03:15',
'الفصل 5 · السرداب: اجمع الصفحات 4 و5 و6 بين البراميل':'Chapitre 5 · La cave : collecte les pages 4, 5 et 6 entre les tonneaux',
'الصفحة الأخيرة فوق المذبح… خذها، الصندوق قريب والجن كيسمع':'La dernière page est sur l’autel… prends-la et écoute le dernier murmure',
'الفصل الأخير · الكنز: افتح صندوق الكنز في السرداب… الجن كيستناك':'Chapitre final · Avant l’aube : ouvre la dernière porte avec le manuscrit complet',
'طلع الفجر. خرجت من قصبة الأطلس. شكرا للعب — Youssef Oumalk':'L’aube se lève. Tu es sorti de la Kasbah de l’Atlas. Merci d’avoir joué — Youssef Oumalk',
'الباب تسد موراك…':'La porte s’est refermée derrière toi…','لقيتي الصفحة الأولى':'Tu as trouvé la première page',
'خديتي المفتاح… شي حاجة دقات في البئر':'Tu as pris la clé… quelque chose a frappé dans le puits',
'الباب تحل… ولكن الهمس ما وقفش':'La porte s’ouvre… mais le murmure ne s’arrête pas',
'الصفحة الثانية: «الضوء يعرف الطريق»':'Deuxième page : « La lumière connaît le chemin »',
'الصفحة الثالثة: «توقفت الساعة في 03:15»':'Troisième page : « L’horloge s’est arrêtée à 03:15 »',
'صفحة من السرداب ':'Page de la cave ','قلب بين البراميل والزوايا المظلمة':'Cherche entre les tonneaux et les coins sombres',
'المخطوط كامل… الباب الأخير كيستناك':'Le manuscrit est complet… la dernière porte t’attend',
'ما كاين والو هنا دابا':'Il n’y a rien ici pour l’instant','بطارية جديدة +45%':'Nouvelle batterie +45%',
'الترتيب غلط… سمع مزيان':'Mauvais ordre… écoute bien','تحل الباب السري مورا الزليج':'La porte secrète s’ouvre derrière le zellige',
'إيقاف مؤقت':'Pause','▶ متابعة':'▶ Reprendre','الجودة: تبديل':'Qualité : changer','حفظ وخروج للقائمة':'Sauvegarder et quitter','الصوت: كتم/تشغيل':'Son : muet/activer',
'لغز المرايا':'Énigme des miroirs','مرآة ':'Miroir ','الضوء وصل… تحلات غرفة البرج':'La lumière est arrivée… la chambre de la tour s’ouvre',
'لغز الساعة':'Énigme de l’horloge','+ ساعة':'+ heure','+ 15 دقيقة':'+ 15 minutes','تأكيد':'Valider','ماشي هاد الوقت…':'Ce n’est pas la bonne heure…',
'دقات الساعة فتحات باب السرداب':'Les coups de l’horloge ont ouvert la cave','🌅 الفجر':'🌅 L’aube','العب من جديد':'Rejouer','القائمة الرئيسية':'Menu principal','🏆 لقيتي الكنز!':'🏆 Tu as trouvé le trésor !','جاوبتي صحيح… تحل صندوق الكنز والجن كيهرب مع أول ضوء الفجر':'Bonne réponse… le coffre s’ouvre et le djinn fuit avec la première lumière de l’aube','المهمة الجاية باقي كاينة… تسنى التحديث':'La prochaine mission arrive… attends la mise à jour','الطريق طويلة… وميد راديو كيرافقك في الطوموبيل':'La route est longue… Med Radio t’accompagne dans la voiture','وصلتي… القصبة ساكتة بزاف':'Tu es arrivé… la kasbah est trop silencieuse','نزلتي من الطوموبيل… الباب كيستناك':'Tu descends de la voiture… la porte t’attend','📻 ميد راديو مباشرة':'📻 Med Radio en direct','📻 راديو الأطلس (بلا إنترنت)':'📻 Radio Atlas (hors ligne)','🥔 سير تلعب، راك غادي تجيبها فراسك، سير!':'🥔 Va jouer, tu vas te faire mal, va !','🥔 اضغط تفاعل باش يهضر معاك صاحب أشرف':'🥔 Interagis pour parler à l’ami d’Achraf',
'همس: «ارجع…»':'Murmure : « Reviens… »','همس: «المخطوط ديالي…»':'Murmure : « Le manuscrit est à moi… »','همس: «سمعتيني؟»':'Murmure : « Tu m’entends ? »','خليني نعس… القصبة ما كترحمش':'Laisse-moi dormir… la kasbah ne pardonne pas','الجن: «شحال من صفحة في خريطة الكنز؟»':'Le djinn : « Combien de pages dans la carte du trésor ? »','خمسة':'Cinq','سبعة':'Sept','عشرة':'Dix','الجن: «فين مخبي صندوق الكنز؟»':'Le djinn : « Où est caché le coffre ? »','في البئر':'Dans le puits','في السرداب تحت القصبة':'Dans la cave sous la kasbah','في السوق':'Au marché','الجن: «شنو خاصك دير قبل الفجر باش تدي الكنز؟»':'Le djinn : « Que dois-tu faire avant l’aube ? »','تنعس في الزقاق':'Dormir dans la ruelle','تقرا الصفحات وتجاوب الجن':'Lire les pages et répondre au djinn','تطفي المصباح وتهرب':'Éteindre la lampe et fuir','👁️ الجن حارس الكنز':'👁️ Le djinn gardien du trésor','المصباح شعل':'Lampe allumée','المصباح طفا':'Lampe éteinte','تخطي ⏭':'Passer ⏭'},
en:{'دوّر كل مرآة حتى يمر الضوء: الأولى مرة، الثانية مرتين، الثالثة بلا تدوير. الهمس كيزيد ملي تقرب.':'Turn each mirror so the light passes: first once, second twice, third not at all.',
'الساعة واقفة. الصفحة قالت: توقفت في 03:15. الوقت الآن ':'The clock is stopped. The page said: 03:15. Current time ',
'قرأت الصفحة الأخيرة بصوت عال، فسكت الهمس لأول مرة. تحل الباب، ودخل ضوء الفجر للقصبة. خرجت… ولكن في جيبك صفحة ما كانتش في المخطوط: «ارجع الليلة الجاية». شكرا للعب قصبة الأطلس — لعبة من Youssef Oumalk.':'You read the last page aloud, and the whisper fell silent for the first time. The door opens and dawn enters the kasbah. You escaped… but in your pocket is a page that was not in the manuscript: “Come back tomorrow night.” Thanks for playing Atlas Kasbah — a game by Youssef Oumalk.',
'قصبة الأطلس · Youssef Oumalk — الجودة الحالية: ':'Atlas Kasbah · Youssef Oumalk — current quality: ','لعبة جديدة':'New game','متابعة':'Continue','الجودة':'Quality','عادية':'Normal','عالية':'High','عن اللعبة':'About','اللغة':'Language','تفاعل':'Interact','جري':'Run','إغلاق':'Close',
'كنز مخبي في الدوار والقصبة، كيحرسو جن. اجمع صفحات خريطة الكنز، حل الألغاز، وافتح الصندوق قبل الفجر.':'A hidden treasure in the douar and kasbah, guarded by a jinn. Gather the treasure-map pages, solve the puzzles, and open the chest before dawn.',
'رعب نفسي مغربي بالصوت والهمسات، بلا وحش ظاهر. لعبة من Youssef Oumalk.':'Moroccan psychological horror through sound and whispers, with no visible monster. A game by Youssef Oumalk.',
'لعبة من تطوير':'Developed by','لغز الزليج':'Zellige puzzle','سمع الدقات… وعاود نفس الترتيب':'Listen to the knocks… and repeat the same order',
'الفصل 1 · الكنز: ابحث عن أول صفحة من خريطة الكنز قرب الباب الخشبي الأيمن':'Chapter 1 · The Entrance: find the manuscript page near the right wooden door',
'الصفحة تقول: «المفتاح نائم فوق الماء». اذهب إلى البئر':'The page says: “The key sleeps on the water.” Go to the well',
'افتح الباب الكبير بالمفتاح… واسمع جيدا':'Open the great gate with the key… and listen carefully',
'الفصل 2 · الزليج: ارجع لحائط الزليج وحل لغز الدقات':'Chapter 2 · Zellige: return to the zellige wall and solve the knock puzzle',
'تحل الباب السري. ادخل واجمع الصفحة الثانية في غرفة الضيوف':'The secret door opens. Enter and take the second page in the guest room',
'الفصل 3 · المرايا: وجّه ضوء المصباح بالمرايا الثلاث في القاعة':'Chapter 3 · Mirrors: guide the light with the three mirrors in the hall',
'اجمع الصفحة الثالثة في غرفة البرج':'Take the third page in the tower room',
'الفصل 4 · الساعة: أعد الساعة القديمة إلى وقت الحادثة 03:15':'Chapter 4 · The Clock: set the old clock to the time of the accident, 03:15',
'الفصل 5 · السرداب: اجمع الصفحات 4 و5 و6 بين البراميل':'Chapter 5 · The Cellar: collect pages 4, 5 and 6 among the barrels',
'الصفحة الأخيرة فوق المذبح… خذها، الصندوق قريب والجن كيسمع':'The last page lies on the altar… take it and hear the final whisper',
'الفصل الأخير · الكنز: افتح صندوق الكنز في السرداب… الجن كيستناك':'Final Chapter · Before Dawn: open the last door with the complete manuscript',
'طلع الفجر. خرجت من قصبة الأطلس. شكرا للعب — Youssef Oumalk':'Dawn breaks. You escaped the Atlas Kasbah. Thanks for playing — Youssef Oumalk',
'الباب تسد موراك…':'The door closed behind you…','لقيتي الصفحة الأولى':'You found the first page',
'خديتي المفتاح… شي حاجة دقات في البئر':'You took the key… something knocked in the well',
'الباب تحل… ولكن الهمس ما وقفش':'The gate opens… but the whisper does not stop',
'الصفحة الثانية: «الضوء يعرف الطريق»':'Second page: “The light knows the way”',
'الصفحة الثالثة: «توقفت الساعة في 03:15»':'Third page: “The clock stopped at 03:15”',
'صفحة من السرداب ':'Cellar page ','قلب بين البراميل والزوايا المظلمة':'Search among the barrels and dark corners',
'المخطوط كامل… الباب الأخير كيستناك':'The manuscript is complete… the last door awaits you',
'ما كاين والو هنا دابا':'Nothing here right now','بطارية جديدة +45%':'New battery +45%',
'الترتيب غلط… سمع مزيان':'Wrong order… listen carefully','تحل الباب السري مورا الزليج':'The secret door opens behind the zellige',
'إيقاف مؤقت':'Paused','▶ متابعة':'▶ Resume','الجودة: تبديل':'Quality: switch','حفظ وخروج للقائمة':'Save and exit to menu','الصوت: كتم/تشغيل':'Sound: mute/unmute',
'لغز المرايا':'Mirror puzzle','مرآة ':'Mirror ','الضوء وصل… تحلات غرفة البرج':'The light arrived… the tower room opens',
'لغز الساعة':'Clock puzzle','+ ساعة':'+ hour','+ 15 دقيقة':'+ 15 minutes','تأكيد':'Confirm','ماشي هاد الوقت…':'Not that time…',
'دقات الساعة فتحات باب السرداب':'The clock chimes opened the cellar','🌅 الفجر':'🌅 Dawn','العب من جديد':'Play again','القائمة الرئيسية':'Main menu','🏆 لقيتي الكنز!':'🏆 You found the treasure!','جاوبتي صحيح… تحل صندوق الكنز والجن كيهرب مع أول ضوء الفجر':'Correct… the treasure chest opens and the jinn flees with the first dawn light','المهمة الجاية باقي كاينة… تسنى التحديث':'The next mission is still coming… wait for the update','الطريق طويلة… وميد راديو كيرافقك في الطوموبيل':'The road is long… Med Radio keeps you company in the car','وصلتي… القصبة ساكتة بزاف':'You arrived… the kasbah is too quiet','نزلتي من الطوموبيل… الباب كيستناك':'You get out of the car… the gate awaits','📻 ميد راديو مباشرة':'📻 Med Radio live','📻 راديو الأطلس (بلا إنترنت)':'📻 Atlas Radio (offline)','🥔 سير تلعب، راك غادي تجيبها فراسك، سير!':'🥔 Go play, you are going to hurt yourself, go!','🥔 اضغط تفاعل باش يهضر معاك صاحب أشرف':'🥔 Interact to talk to Achraf’s friend',
'همس: «ارجع…»':'Whisper: “Come back…”','همس: «المخطوط ديالي…»':'Whisper: “The manuscript is mine…”','همس: «سمعتيني؟»':'Whisper: “Can you hear me?”','خليني نعس… القصبة ما كترحمش':'Let me sleep… the kasbah shows no mercy','الجن: «شحال من صفحة في خريطة الكنز؟»':'The jinn: “How many pages in the treasure map?”','خمسة':'Five','سبعة':'Seven','عشرة':'Ten','الجن: «فين مخبي صندوق الكنز؟»':'The jinn: “Where is the treasure chest hidden?”','في البئر':'In the well','في السرداب تحت القصبة':'In the cellar under the kasbah','في السوق':'In the market','الجن: «شنو خاصك دير قبل الفجر باش تدي الكنز؟»':'The jinn: “What must you do before dawn?”','تنعس في الزقاق':'Sleep in the alley','تقرا الصفحات وتجاوب الجن':'Read the pages and answer the jinn','تطفي المصباح وتهرب':'Turn off the flashlight and run','👁️ الجن حارس الكنز':'👁️ The jinn guarding the treasure','المصباح شعل':'Flashlight on','المصباح طفا':'Flashlight off','تخطي ⏭':'Skip ⏭'}};
function tr(s){if(lang==='ar')return s;const d=I18N[lang]||{};if(d[s])return d[s];
 for(const k of Object.keys(d))if(s.startsWith(k))return d[k]+s.slice(k.length);return s}
function applyLang(){document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';
 $('lang').textContent='04 \u00a0 '+tr('اللغة')+': '+({ar:'العربية',fr:'Français',en:'English'})[lang];
 $('start').innerHTML='01 &nbsp; '+tr('لعبة جديدة');$('continue').innerHTML='02 &nbsp; '+tr('متابعة');
 $('about').innerHTML='05 &nbsp; '+tr('عن اللعبة');$('interact').textContent=tr('تفاعل');$('run').textContent=tr('جري');
 document.querySelector('#menu .sub').textContent=tr('كنز مخبي في الدوار والقصبة، كيحرسو جن. اجمع صفحات خريطة الكنز، حل الألغاز، وافتح الصندوق قبل الفجر.');
 $('aboutText').textContent=tr('رعب نفسي مغربي بالصوت والهمسات، بلا وحش ظاهر. لعبة من Youssef Oumalk.');
 document.querySelector('#puzzle h2').textContent=tr('لغز الزليج');
 document.querySelector('#puzzle p').textContent=tr('سمع الدقات… وعاود نفس الترتيب');
 $('closePuzzle').textContent=tr('إغلاق');$('introSkip').textContent=tr('تخطي ⏭');$('ovClose').textContent=tr('إغلاق');setQuality();if(started)objective();}

let started=false,yaw=0,pitch=0,move={x:0,y:0},running=false,battery=100,stage=0;
const objectives=[
'الفصل 1 · الكنز: ابحث عن أول صفحة من خريطة الكنز قرب الباب الخشبي الأيمن',
'الصفحة تقول: «المفتاح نائم فوق الماء». اذهب إلى البئر',
'افتح الباب الكبير بالمفتاح… واسمع جيدا',
'الفصل 2 · الزليج: ارجع لحائط الزليج وحل لغز الدقات',
'تحل الباب السري. ادخل واجمع الصفحة الثانية في غرفة الضيوف',
'الفصل 3 · المرايا: وجّه ضوء المصباح بالمرايا الثلاث في القاعة',
'اجمع الصفحة الثالثة في غرفة البرج',
'الفصل 4 · الساعة: أعد الساعة القديمة إلى وقت الحادثة 03:15',
'الفصل 5 · السرداب: اجمع الصفحات 4 و5 و6 بين البراميل',
'الصفحة الأخيرة فوق المذبح… خذها، الصندوق قريب والجن كيسمع',
'الفصل الأخير · الكنز: افتح صندوق الكنز في السرداب… الجن كيستناك',
'طلع الفجر. خرجت من قصبة الأطلس. شكرا للعب — Youssef Oumalk'];
let pagesGot=0,cellarPages=0,paused=false;
function saveGame(){if(cineT>=0)return;localStorage.setItem('atlas-kasbah-save',JSON.stringify({stage,battery,pagesGot,cellarPages,treasureOpened,x:camera.position.x,z:camera.position.z,yaw}))}
function applyStage(){
 page.visible=stage<1;key.visible=stage<2;
 if(stage>=3){gate.rotation.y=-1.15;gate.position.x=-2.1;gateCollider.off=true}
 if(stage>=4){secretDoor.position.x=-4.9;secretCollider.off=true;zellige.position.x=-4.9;zellige.visible=false}
 extraPages.forEach((p,i)=>{p.visible=i===0?stage<5:i===1?stage<7:i<=4?(stage<9&&(i-2)>=cellarPages):stage<10});
 if(stage>=11){finalGate.position.x=-3;finalCollider.off=true}
 $('pages').textContent='📜 '+pagesGot+'/7';
}
function objective(){ $('objective').textContent='🎯 '+tr(objectives[Math.min(stage,objectives.length-1)]); applyStage(); }
let msgTimer;function message(t,ms=3200){const m=$('msg');m.textContent=tr(t);m.style.display='block';clearTimeout(msgTimer);msgTimer=setTimeout(()=>m.style.display='none',ms)}
let baseRatio=1,adaptRatio=1;
function setQuality(){localStorage.setItem('atlas-kasbah-quality',quality);
 const ratios=[Math.min(devicePixelRatio,1.25),Math.min(devicePixelRatio,1.5),Math.min(devicePixelRatio,2)];
 baseRatio=ratios[quality];adaptRatio=baseRatio;renderer.setPixelRatio(adaptRatio);
 renderer.shadowMap.type=quality===2?THREE.PCFSoftShadowMap:THREE.PCFShadowMap;
 moonLight.castShadow=quality>=1;lamp.castShadow=guestLamp.castShadow=quality===2;
 torch.castShadow=quality>=1||!weakDevice;
 const ts=[512,1024,2048][quality];torch.shadow.mapSize.set(ts,ts);
 if(torch.shadow.map){torch.shadow.map.dispose();torch.shadow.map=null}
 if(quality>=1)initPost();
 if(ao){ao.enabled=quality>=1;ao.configuration.intensity=quality===2?3:2.2;ao.setQualityMode(quality===2?'Medium':'Performance')}
 if(smaa)smaa.enabled=quality===2;if(fxaa)fxaa.enabled=quality===1;if(godRays)godRays.enabled=quality===2;
 if(bloom)bloom.intensity=[0,.55,.8][quality];
 dust.visible=quality>=1;dust.material.opacity=quality===2?.7:.5;
 moonShaft.visible=lampShaft.visible=quality>=1;moonShaft.material.opacity=quality===2?.08:.05;
 composer?.setSize(innerWidth,innerHeight);
 $('quality').textContent='03 \u00a0 '+tr('الجودة')+': '+[tr('عادية'),tr('عالية'),'Full HD'][quality]}
// Normal quality (phones): strip per-fragment cost before first compile —
// decorative point lights + IBL env + clearcoat are what cook weak GPUs.
// Switching to High later keeps this until reload (menu quality + restart).
if(quality===0){scene.environment=null;
 const drop=[];scene.traverse(o=>{if(o.isPointLight&&o!==lamp)drop.push(o);
  if(o.isMesh&&o.material?.isMeshPhysicalMaterial)o.material=new THREE.MeshStandardMaterial({color:o.material.color,roughness:.15,metalness:.6,transparent:o.material.transparent,opacity:o.material.opacity})});
 drop.forEach(l=>l.parent?.remove(l));
 scene.traverse(o=>{if(o.isMesh&&o.castShadow&&(o.geometry?.boundingSphere?.radius||0)<1.5)o.castShadow=false});}
setQuality();
$('quality').onclick=()=>{quality=(quality+1)%3;setQuality()};
$('lang').onclick=()=>{lang=lang==='ar'?'fr':lang==='fr'?'en':'ar';localStorage.setItem('atlas-kasbah-lang',lang);applyLang()};
$('about').onclick=()=>$('aboutText').classList.toggle('hidden');
const introLines={
ar:['في قلب جبال الأطلس الكبير، كاين دوار قديم وقصبة مهجورة، وتحت منهما كنز مخبي من زمان.','واحد الشاب جا يقلب على الكنز، ولكن الباب الكبير تسد موراه، والتليفون ديالو طفا.','الأسطورة كتقول: سبع صفحات ديال خريطة الكنز، وألغاز في الدوار والقصبة، والصندوق في السرداب قبل الفجر.','ولكن الكنز كيحرسو جن، والهمسات كتحذر: ارجع... الكنز ديالي. عند الصندوق غادي يخرج ليك الجن ويسولك، جاوبتي صحيح تدي الكنز.','ما عندك غير مصباح يدوي، وبطارية كتنقص.','قلب على الصفحة الأولى حدا الباب الخشبي، وسمع مزيان... الجن كيسمعك حتى هو.'],
fr:["Au cœur du Haut Atlas, un vieux douar et une kasbah abandonnée cachent un trésor enfoui depuis des siècles.","Un jeune homme est venu le chercher, mais la grande porte s'est refermée derrière lui, et son téléphone s'est éteint.","La légende parle de sept pages, la carte du trésor, d'énigmes dans le douar et la kasbah, et d'un coffre dans la cave, avant l'aube.","Mais un djinn garde le trésor, et les murmures avertissent : reviens... ce trésor est à moi. Devant le coffre, le djinn apparaîtra et te posera ses questions. Réponds juste, et le trésor sera à toi.","Tu n'as qu'une lampe, et une batterie qui faiblit.","Cherche la première page près de la porte en bois, et écoute bien... le djinn t'écoute aussi."],
en:['Deep in the High Atlas, an old douar and an abandoned kasbah hide a treasure buried for centuries.','A young man came searching for it, but the great gate closed behind him, and his phone died.','Legend speaks of seven pages, the treasure map, puzzles across the douar and the kasbah, and a chest in the cellar, before dawn.','But a jinn guards the treasure, and the whispers warn: come back... the treasure is mine. At the chest, the jinn will appear and ask you his questions. Answer correctly, and the treasure is yours.','You have only a flashlight, and a fading battery.','Search for the first page near the wooden door, and listen carefully... the jinn is listening to you too.']};
let introAudio=null,introTimers=[];
function startFx(){setTimeout(()=>whisperPlay(),5000);message('الباب تسد موراك…');creak.play();knock.play()}
let introDone=true;
function endIntro(){if(introDone)return;introDone=true;introTimers.forEach(clearTimeout);introTimers=[];if(introAudio){introAudio.stop();introAudio.unload();introAudio=null}
 $('intro').classList.add('hidden');paused=false;localStorage.setItem('atlas-kasbah-intro-heard-141','1');startFx()}
function showIntro(){introDone=false;paused=true;const lines=introLines[lang]||introLines.ar;
 $('introTitle').textContent=lang==='ar'?'قصبة الأطلس':'Atlas Kasbah';$('introSkip').textContent=tr('تخطي ⏭');
 $('intro').classList.remove('hidden');$('introSub').textContent=lines[0];
 introAudio=new Howl({src:['audio/intro-'+lang+'.mp3'],volume:1,html5:false,
  onload:()=>{const total=introAudio.duration()||40,chars=lines.reduce((a,l)=>a+l.length,0);let at=0;
   lines.forEach((l,i)=>{if(i)introTimers.push(setTimeout(()=>$('introSub').textContent=l,at*1000));at+=total*l.length/chars});
   introTimers.push(setTimeout(endIntro,(total+.4)*1000))},
  onend:endIntro,onloaderror:()=>{const total=40,chars=lines.reduce((a,l)=>a+l.length,0);let at=0;
   lines.forEach((l,i)=>{if(i)introTimers.push(setTimeout(()=>$('introSub').textContent=l,at*1000));at+=total*l.length/chars});
   introTimers.push(setTimeout(endIntro,(total+.4)*1000))}});
 introAudio.play()}
$('introSkip').onclick=endIntro;
function startCinematic(){cineT=0;cineFlags={};paused=true;$('hud').style.display='none';
 sky.material.color.setHex(0xa06a52);
 if(!cineEl){cineEl=document.createElement('div');
  cineEl.innerHTML='<div id="cineBarT" style="position:fixed;top:0;left:0;right:0;height:7vh;background:#000;z-index:12"></div>'+
   '<div id="cineBarB" style="position:fixed;bottom:0;left:0;right:0;height:7vh;background:#000;z-index:12"></div>'+
   '<div id="cineSub" style="position:fixed;bottom:9vh;left:50%;transform:translateX(-50%);z-index:13;background:#000a;color:#ffe9c4;padding:10px 24px;border-radius:999px;font-size:clamp(16px,3vw,23px);text-align:center;pointer-events:none;max-width:92vw"></div>'+
   '<div id="cineRadio" style="position:fixed;top:9vh;left:18px;z-index:13;background:#000a;color:#ffdf9e;padding:7px 16px;border-radius:999px;font-size:15px;pointer-events:none"></div>'+
   '<div id="cineFade" style="position:fixed;inset:0;background:#000;z-index:14;opacity:1;pointer-events:none"></div>'+
   '<button id="cineSkip" style="position:fixed;bottom:9vh;right:18px;z-index:15;font-size:17px;border:1px solid #fff6;border-radius:999px;padding:9px 22px;background:#000a;color:#fff"></button>';
  document.body.appendChild(cineEl);
  document.getElementById('cineSkip').onclick=()=>endCinematic();}
 cineEl.style.display='block';
 document.getElementById('cineSkip').textContent=tr('تخطي ⏭');
 car.position.set(roadCurveX(158),0,158);cineGateL.rotation.y=0;cineGateR.rotation.y=0;}
function endCinematic(){if(cineT<0)return;cineT=-1;
 if(cineEl)cineEl.style.display='none';
 sky.material.color.setHex(0xffffff);
 camera.position.set(0,1.7,8.5);yaw=0;pitch=0;
 $('hud').style.display='block';objective();showIntro();}
function begin(withIntro=false){started=true;startRadio();$('menu').classList.add('hidden');$('hud').style.display='block';objective();try{night.play();heartbeat.play();tvStatic.play()}catch{}
 if(withIntro)startCinematic();else startFx()}
$('start').onclick=()=>{stage=0;battery=100;pagesGot=0;cellarPages=0;camera.position.set(0,1.7,8.5);yaw=0;localStorage.removeItem('atlas-kasbah-save');begin(true)};
$('continue').onclick=()=>{try{const save=JSON.parse(localStorage.getItem('atlas-kasbah-save')||'{}');stage=save.stage||0;battery=save.battery||100;pagesGot=save.pagesGot||0;cellarPages=save.cellarPages||0;treasureOpened=!!save.treasureOpened||stage>=11;if(treasureOpened)dawnVisuals(1);camera.position.set(save.x||0,1.7,(save.z>10.5&&stage<3)?8.5:(save.z??8.5));yaw=save.yaw||0}catch{}begin(stage===0&&localStorage.getItem('atlas-kasbah-intro-heard-141')!=='1')};
// Custom multi-touch controls: left joystick (pointerId-tracked) + right-half drag look.
let joyId=null,lookId=null,lx=0,ly=0;
const joyEl=$('joy'),knob=$('joyKnob');
function joySet(e){const r=joyEl.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
 let dx=(e.clientX-cx)/(r.width/2),dy=(e.clientY-cy)/(r.height/2);
 const len=Math.hypot(dx,dy);if(len>1){dx/=len;dy/=len}
 move={x:dx,y:-dy};knob.style.transform=`translate(calc(-50% + ${dx*40}px),calc(-50% + ${dy*40}px))`;}
function joyReset(){joyId=null;move={x:0,y:0};knob.style.transform='translate(-50%,-50%)'}
joyEl.addEventListener('pointerdown',e=>{e.preventDefault();joyId=e.pointerId;joyEl.setPointerCapture(e.pointerId);joySet(e)});
joyEl.addEventListener('pointermove',e=>{if(e.pointerId===joyId)joySet(e)});
for(const ev of ['pointerup','pointercancel'])joyEl.addEventListener(ev,e=>{if(e.pointerId===joyId)joyReset()});
addEventListener('pointerdown',e=>{if(!started||paused||lookId!==null)return;
 if(e.target.closest('button,#joy,#menu,#overlay,#puzzle,#intro'))return;
 if(e.clientX>innerWidth*.32){lookId=e.pointerId;lx=e.clientX;ly=e.clientY}});
addEventListener('pointermove',e=>{if(e.pointerId!==lookId)return;
 yaw-=(e.clientX-lx)*.0042;pitch=Math.max(-1.1,Math.min(1.1,pitch-(e.clientY-ly)*.0042));lx=e.clientX;ly=e.clientY});
for(const ev of ['pointerup','pointercancel'])addEventListener(ev,e=>{if(e.pointerId===lookId)lookId=null});
const keys={};addEventListener('keydown',e=>{keys[e.key.toLowerCase()]=true;if(e.key.startsWith('Arrow'))e.preventDefault()});
addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
addEventListener('blur',()=>{joyReset();lookId=null;for(const k in keys)keys[k]=false});
$('run').onclick=()=>{running=!running;$('run').style.background=running?'#7a1f1f':'#0008'};
function toggleTorch(){torchOn=!torchOn;knock.rate(1.9);knock.volume(.55);knock.play();setTimeout(()=>{knock.rate(1);knock.volume(.9)},350);message(torchOn?'المصباح شعل':'المصباح طفا');
 const b=$('torchBtn');if(b)b.style.background=torchOn?'#7a5a1fee':'#0008'}
$('torchBtn').onclick=toggleTorch;addEventListener('keydown',e=>{if(e.key.toLowerCase()==='f')toggleTorch()});
function near(x,z,d=2.2){return Math.hypot(camera.position.x-x,camera.position.z-z)<d}
const hintEl=document.createElement('div');
hintEl.style.cssText='position:fixed;top:calc(18px + 64px);right:18px;z-index:8;background:#000a;color:#ffdf9e;padding:6px 14px;border-radius:999px;font-size:15px;display:none;pointer-events:none';
document.body.appendChild(hintEl);
const doorPrompt=document.createElement('div');
doorPrompt.style.cssText='position:fixed;bottom:24%;left:50%;transform:translateX(-50%);z-index:8;background:#000c;color:#ffdf9e;padding:9px 20px;border-radius:999px;font-size:18px;display:none;pointer-events:none';
document.body.appendChild(doorPrompt);

// Final jinn quiz at the treasure chest: 3 riddles tied to the douar clues
const jinnQuiz=[
 {q:'الجن: «شحال من صفحة في خريطة الكنز؟»',a:['خمسة','سبعة','عشرة'],ok:1},
 {q:'الجن: «فين مخبي صندوق الكنز؟»',a:['في البئر','في السرداب تحت القصبة','في السوق'],ok:1},
 {q:'الجن: «شنو خاصك دير قبل الفجر باش تدي الكنز؟»',a:['تنعس في الزقاق','تقرا الصفحات وتجاوب الجن','تطفي المصباح وتهرب'],ok:1}];
let quizStep=0,jinnTalk=0;
const jinnVoices=['jinn-q1','jinn-q2','jinn-q3','jinn-wrong','jinn-correct'].map(n=>{
 const h=new Howl({src:['audio/'+n+'.mp3'],volume:1});
 h.pos(1.8,2.7,-35.8);h.pannerAttr({panningModel:'HRTF',distanceModel:'inverse',refDistance:1.8,maxDistance:16,rolloffFactor:1});
 return h});
const jinnVoiceDur=[4.9,3.8,6,5.6,8.6];
function jinnSpeak(i){jinnVoices.forEach(h=>h.stop());jinnTalk=jinnVoiceDur[i];
 jinnVoices[i].pos(jinn.position.x,2.7,jinn.position.z);jinnVoices[i].play()}
function openJinnQuiz(){summonJinn(1.8,-35.8,true);quizStep=0;askJinn()}
function askJinn(){const item=jinnQuiz[quizStep];
 showOverlay('👁️ الجن حارس الكنز',item.q+'  ('+(quizStep+1)+'/3)',
  item.a.map((label,i)=>[label,btn=>{
   if(i===item.ok){successSnd.play();quizStep++;
    if(quizStep>=jinnQuiz.length){hideOverlay();paused=true;jinnSpeak(4);
     message('الجن: «جاوبتي صحيح… الكنز ديالك، ولكن غادي نرجع ليك»',4200);
     setTimeout(startEnding,3400)}
    else setTimeout(askJinn,650)}
   else{failSnd.play();jinnSpeak(3);
    btn.style.background='#7a1f1f';btn.textContent='✖ '+tr(label);
    message('الجن: «غلط… الكنز ديالي» عاود حاول',4200)}}]));
 // question is voiced first; choices unlock after he speaks
 const btns=[...document.querySelectorAll('#ovBody button')];
 btns.forEach(b=>{b.style.opacity=.3;b.style.pointerEvents='none'});
 jinnSpeak(quizStep);
 setTimeout(()=>btns.forEach(b=>{b.style.opacity=1;b.style.pointerEvents='auto'}),2600)}

function interact(){
 const clue=clueNotes.find(c=>!c.got&&near(c.x,c.z,2.5));
 if(clue){clue.got=true;clue.mesh.visible=false;cluesGot++;pageSnd.play();battery=Math.min(100,battery+20);
  message(clue.txt+' ('+cluesGot+'/6)');objective();saveGame();return}
 if(stage>=10&&!treasureOpened&&near(3.6,-35.6,2.8)){openJinnQuiz();return}
 if(near(2.62,21.95,2.6)){potatoSpeak();return}
 if(near(2.62,20.1,2.7)){if(friendAwake<=0){friendAwake=12;snoreSnd.stop();achrafVoice.stop();achrafVoice.play();
   message('أشرف عساس القصبة: «خليني نعس… رد بالك من الجن»',10000)}return}
 const vd=villageDoors.find(d=>near(d.x,d.z,2.4));
 if(vd){vd.open=!vd.open;vd.collider.off=vd.open;creak.rate(.62);creak.volume(.95);creak.play();setTimeout(()=>{creak.rate(1);creak.volume(.8)},1600);if(vd.open)whisperPlay();
  message(vd.open?(vd.shower?'تحل باب الدوش':'تحل باب الدار… دخل اكتشف'):'تسد الباب');objective();saveGame();return}
 if(stage===0&&near(5,-7.6,2.6)){stage=1;pagesGot=1;page.visible=false;pageSnd.play();whisperPlay();message('لقيتي الصفحة الأولى');}
 else if(stage===1&&near(-4,2,2.8)){stage=2;key.visible=false;knock.play();message('خديتي المفتاح… شي حاجة دقات في البئر');}
 else if(stage===2&&near(0,10,3.4)){stage=3;gate.rotation.y=-1.15;gate.position.x=-2.1;gateCollider.off=true;creak.play();whisperPlay();message('الباب تحل… ولكن الهمس ما وقفش');}
 else if(stage===3&&near(0,-9,3.2)){openPuzzle();return}
 else if(stage===4&&near(-6,-15,2.6)){stage=5;pagesGot=2;pageSnd.play();whisperPlay();message('الصفحة الثانية: «الضوء يعرف الطريق»');}
 else if(stage===5&&near(4,-23,4.2)){openMirrors();return}
 else if(stage===6&&near(-6,-25,3.4)){stage=7;pagesGot=3;pageSnd.play();knock.play();message('الصفحة الثالثة: «توقفت الساعة في 03:15»');}
 else if(stage===7&&near(-7.6,-23,3)){openClock();return}
 else if(stage===8){let hit=-1;extraPages.slice(2,5).forEach((p,i)=>{if(p.visible&&near(p.position.x,p.position.z,2.4))hit=i});
   if(hit>=0){extraPages[2+hit].visible=false;cellarPages++;pagesGot=3+cellarPages;whisperPlay();message('صفحة من السرداب '+cellarPages+'/3');if(cellarPages>=3)stage=9;}
   else message('قلب بين البراميل والزوايا المظلمة');}
 else if(stage===9&&near(0,-36,3)){stage=10;pagesGot=7;whisperPlay();setTimeout(()=>whisperPlay(),900);message('المخطوط كامل… الباب الأخير كيستناك');}
 else if(stage===10){message('الصندوق حدا المذبح… قرب ليه واضغط تفاعل')}
 else message('ما كاين والو هنا دابا');
 objective();saveGame();
}
$('interact').onclick=interact;addEventListener('keydown',e=>{if(e.key.toLowerCase()==='e')interact()});
function collide(p){return collideAt(p,colliders)}
// Distance culling: fog hides everything past ~55m, so don't draw it.
const noCull=new Set([sky,moon,ground,secretDoor,zellige,moonShaft,lampShaft,beamCone,beamCore,doorLight,markerBeam,markerGlow,markerRing]);
const cullList=[];scene.traverse(o=>{if((o.isMesh||o.isSprite)&&!noCull.has(o)){
 let a=o,skip=false;while(a){if(a===friend||a===jinn||a===camera||a===car||a===cineSet)skip=true;a=a.parent}
 if(skip)return;const p=new THREE.Vector3();o.getWorldPosition(p);
 const r=o.geometry?.boundingSphere?.radius||0;
 if(o.isSprite||r>1.1)cullList.push({o,x:p.x,z:p.z,d:o.isSprite?32:(p.y>4?90:46)})}});
let cullTimer=0;
renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();saveGame();
 message('وقع مشكل في الرسوميات… كنعاودو التحميل',6000);setTimeout(()=>location.reload(),1200)});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&started)saveGame()});
const _dir=new THREE.Vector3(),_aim=new THREE.Vector3(),_lens=new THREE.Vector3(),_beam=new THREE.Vector3(),_mid=new THREE.Vector3();
const clock=new THREE.Clock();let frameMs=16,adaptTimer=0,saveTimer=0,stepTimer=0;const vel={x:0,z:0};let bobPhase=0;
function animate(){requestAnimationFrame(animate);
 if(!started){clock.getDelta();return} // menu is a photo; no 3D render behind it
 const rawDt=clock.getDelta(),dt=Math.min(rawDt,.05),t=clock.elapsedTime;
 if(started&&!paused){const {f,s}=inputVector(move,keys);const speed=(running||keys.shift)?6.2:3.6;const v=velocity(f,s,yaw,speed);
  vel.x+=(v.x-vel.x)*Math.min(1,dt*10);vel.z+=(v.z-vel.z)*Math.min(1,dt*10);
  camera.position.x+=vel.x*dt;camera.position.z+=vel.z*dt;collide(camera.position);
  bobPhase+=Math.hypot(vel.x,vel.z)*dt*1.9;camera.position.y=1.7+Math.sin(bobPhase)*.045*Math.min(1,Math.hypot(vel.x,vel.z)/3);if(torchOn)battery=Math.max(12,battery-dt*.05);
  heartbeat.volume(camera.position.z<-27?.55:0);const bp=Math.round(battery);if(bp!==animate._bp){animate._bp=bp;$('battery').textContent='🔦 '+bp+'%'}}
 cineSet.visible=cineT>=0;headLight.visible=cineT>=0;
 if(cineT>=0){cineT+=Math.min(rawDt,.25);const ct=cineT;
  const ease=x=>1-Math.pow(1-Math.min(1,Math.max(0,x)),3);
  if(ct<38){const cx=Math.min(1,ct/36),k=cx<=.917?(cx/.917)*.96:.96+.04*ease((cx-.917)/.083);car.position.z=158-152*k;car.position.x=roadCurveX(car.position.z);
   const aheadX=roadCurveX(car.position.z-6);
   car.rotation.y=Math.atan2(-(aheadX-car.position.x),6);
   carWheels.forEach(w=>w.rotation.x-=dt*(ct<33?13:13*Math.max(0,1-(ct-33)/3)));
   if(steeringWheel)steeringWheel.rotation.z=Math.max(-1.1,Math.min(1.1,(aheadX-car.position.x)*.55))*(1-k*.7);
   if(wiperL){const sw=(ct>12&&ct<13.4)||(ct>25&&ct<26.4)?Math.sin((ct%12.6)/1.4*Math.PI)*1.5:0;
    wiperL.rotation.z=1.52-sw;wiperR.rotation.z=-1.52+sw}
   const seatX=car.position.x-.4*Math.cos(car.rotation.y),seatZ=car.position.z-.42;
   if(ct<35.6){camera.position.set(seatX,1.47+Math.sin(ct*13)*.006,seatZ);
    yaw=car.rotation.y+Math.sin(ct*.5)*.04;pitch=-.045+Math.sin(ct*9)*.005}
   else{const ek=ease((ct-35.6)/2.4); // park, open door, step out
    camera.position.set(seatX-1.7*ek,1.47+.23*ek,seatZ+.9*ek);
    yaw=car.rotation.y-.6*ek*(1-ek)*2;pitch=-.03}}
  else if(ct<44.8){const k=ease((ct-38)/6.8);
   camera.position.set(68.5+1.5*k,1.7+Math.sin(ct*7)*.035,5.2-20.2*k);
   yaw=Math.sin(ct*.8)*.05;pitch=-.03;
   const gk=ease((ct-40.8)/1.8);cineGateL.rotation.y=-1.5*gk;cineGateR.rotation.y=1.5*gk;}
  if(ct>36.4&&!cineFlags.lightsOff){cineFlags.lightsOff=1;headLight.intensity=0;
   car.traverse(o=>{if(o.name==='headGlow')o.material.opacity=0});knock.play()}
  if(ct>37&&!cineFlags.door){cineFlags.door=1;creak.rate(.8);creak.play();setTimeout(()=>{creak.rate(1)},900)}
  if(ct>41&&!cineFlags.gateCreak){cineFlags.gateCreak=1;creak.play();whisperPlay()}
  headLight.position.set(car.position.x,1,car.position.z-2.2);
  headLight.target.position.set(car.position.x,0,car.position.z-26);
  const sub=document.getElementById('cineSub'),fade=document.getElementById('cineFade'),rl=document.getElementById('cineRadio');
  if(sub)sub.textContent=tr(ct<33?'الطريق طويلة… وميد راديو كيرافقك في الطوموبيل':ct<38?'وصلتي… القصبة ساكتة بزاف':'نزلتي من الطوموبيل… الباب كيستناك');
  if(rl)rl.textContent=tr(radioLiveOk?'📻 ميد راديو مباشرة':'📻 راديو الأطلس (بلا إنترنت)');
  if(fade)fade.style.opacity=ct<1.2?1-ct/1.2:ct>43.9?Math.min(1,(ct-43.9)/1.5):0;
  if(ct>=45.6)endCinematic();}
 camera.rotation.set(pitch,yaw,0,'YXZ');
 const dir=_dir;camera.getWorldDirection(dir);
 const aimPoint=_aim.copy(camera.position).addScaledVector(dir,VM_AIM);
 const lensPos=_lens;lensAnchor.getWorldPosition(lensPos);
 torch.position.copy(lensPos);torch.target.position.copy(aimPoint);
 torchHot.position.copy(lensPos);torchHot.target.position.copy(aimPoint);
 const flick=(jinn.visible&&jinnActive>0)?(Math.random()<.3?.15:.55+Math.random()*.5):battery<32?(Math.random()<.12?.25:.75+Math.random()*.35):(.94+noise2D(t*2.2,0)*.06);
 const tPow=cineT>=0?0:torchOn?(battery>15?1:.4)*flick:0;
 torch.intensity=20*tPow;torchHot.intensity=30*tPow;
 torchLens.material.color.set(torchOn?0xfff6da:0x39404a);torchGlowSprite.material.opacity=torchOn?.55*flick+.2:0;
 viewModel.visible=started&&cineT<0;
 swayX+=(((yaw-prevYaw)*2.2)-swayX)*Math.min(1,dt*7);swayY+=(((pitch-prevPitch)*2.2)-swayY)*Math.min(1,dt*7);prevYaw=yaw;prevPitch=pitch;
 const spd=Math.hypot(vel.x,vel.z);
 viewModel.position.set(VM_POS.x+Math.sin(bobPhase*.5)*.01*Math.min(1,spd/3)-swayX*.035,
  VM_POS.y+Math.abs(Math.sin(bobPhase))*.014*Math.min(1,spd/3)+swayY*.035+Math.sin(t*1.6)*.003,VM_POS.z);
 viewModel.rotation.set(Math.atan2(-VM_POS.y,VM_AIM)+swayY*.35,
  Math.atan2(VM_POS.x,VM_AIM)-swayX*.35,Math.sin(bobPhase*.5)*.015*Math.min(1,spd/3));
 scene.fog.density=cineT>=0?.011:.032+noise2D(t*.07,10)*.007;
 dust.position.x=noise2D(t*.11,20)*.6;dust.position.z=noise2D(t*.09,30)*.6;
 rayTimer+=dt;if(quality>=1&&rayTimer>.25){rayTimer=0;raycaster.setFromCamera({x:0,y:0},camera);const hit=raycaster.intersectObjects(bvhMeshes,false)[0];wallDist=hit?hit.distance:12;
  torch.angle=THREE.MathUtils.clamp(.34+wallDist*.018,.36,.55);$('cross').style.transform=`translate(-50%,-50%) scale(${wallDist<3?1.7:1})`}
 saveTimer+=dt;if(started&&saveTimer>5){saveTimer=0;saveGame()}
 extraPages.forEach((p,i)=>{if(p.visible){p.rotation.y=1.25+Math.sin(t*1.4+i*1.7)*.35;p.position.y=p.userData.y+Math.sin(t*2.2+i*1.7)*.09}});batteries.forEach(b=>{if(b.visible&&started&&near(b.position.x,b.position.z,1.3)){b.visible=false;battery=Math.min(100,battery+70);message('بطارية جديدة +70%')}});lanternCores.forEach((c,i)=>{const f=.9+noise2D(t*6,i*10)*.18;c.scale.setScalar(f)});
 tvTimer-=dt;if(tvTimer<=0){tvTimer=.12;const gl=Math.random()<.07;drawTV(gl?1:0);
  tvLight.intensity=5.5+Math.random()*4+(gl?5:0);tvGlow.material.opacity=.24+Math.random()*.18}
 if(started){const tvDist=Math.hypot(camera.position.x-5.5,camera.position.z+11.7);
  tvStatic.volume(Math.max(0,Math.min(.11,.5-tvDist*.07)));
  if(!tvWhispered&&stage>=4&&tvDist<3.6){tvWhispered=true;whisperPlay();message('التلفازة شاعلة… وشي حاجة كتتحرك في الشاشة')}}
 if(started&&!alleyWhispered&&camera.position.z>19){alleyWhispered=true;whisperPlay();message('الزقاق ساكت… غير صراصير الليل والهمس')}
 villageDoors.forEach(d=>{const target=d.open?d.ry+1.85:d.ry;d.mesh.rotation.y+=(target-d.mesh.rotation.y)*Math.min(1,dt*1.7)});
 if(started){const nd=villageDoors.find(d=>near(d.x,d.z,2.4));const nf=near(2.62,20.1,2.7);const npo=near(2.62,21.95,2.6);const np=stage===6&&near(-6,-25,3.2);
  doorPrompt.style.display=(nd||nf||np||npo)?'block':'none';
  if(np)doorPrompt.textContent='📜 الصفحة المضوية قدامك… اضغط تفاعل باش تجمعها';
  else if(npo)doorPrompt.textContent='🥔 اضغط تفاعل باش يهضر معاك صاحب أشرف';
  else if(nf)doorPrompt.textContent=friendAwake>0?'🎙️ أشرف كيهضر…':'😴 اضغط تفاعل باش تفيق العساس أشرف';
  else if(nd)doorPrompt.textContent=nd.open?'🚪 اضغط تفاعل باش تسد الباب':'🚪 اضغط تفاعل باش تحل الباب'}
 // friend breathing / snoring / waking
 {const br=Math.sin(t*1.5)*.5+.5;
  friendChest.scale.set(1.12+br*.035,1,0.82+br*.05);
  friendBlanket.position.y=.2+br*.012;
  friendZzz.material.opacity=friendAwake>0?0:.45+br*.4;
  friendZzz.position.y=1.95+Math.sin(t*.9)*.09;friendZzz.position.x=.3+Math.sin(t*.6)*.05;
  if(friendAwake>0)friendAwake-=dt;
  const lift=friendAwake>0?Math.min(1,(12-friendAwake)*2.5)*Math.min(1,friendAwake*1.4):0;
  const speaking=friendAwake>0.6&&friendAwake<11.7;
  friendHead.rotation.x+=(((0.13-0.28*lift)+Math.sin(t*.9)*.035*(1-lift)+(speaking?Math.sin(t*7.3)*.022:0))-friendHead.rotation.x)*Math.min(1,dt*5);
  friendHead.rotation.z+=(((speaking?Math.sin(t*2.1)*.06:.04))-friendHead.rotation.z)*Math.min(1,dt*4);
  friendHead.position.y=1.47+lift*.05;
  friendMouth.scale.y=speaking?.18+Math.abs(Math.sin(t*11)+Math.sin(t*17.7)*.6)*.55:.18;
  jaw.position.y=-.17-(speaking?Math.abs(Math.sin(t*11))*.018:0);
  Howler.pos(camera.position.x,camera.position.y,camera.position.z);
  const ld=_dir;camera.getWorldDirection(ld);Howler.orientation(ld.x,ld.y,ld.z,0,1,0);
  {const rv=radioTargetVol();
   if(radioLiveOk&&radioLive){radioLive.volume+=(rv-radioLive.volume)*Math.min(1,dt*3);
    radioFallback.volume(radioFallback.volume()*.9)}
   else{if(rv>.02)radioFallbackOn();
    radioFallback.volume(radioFallback.volume()+(rv*.85-radioFallback.volume())*Math.min(1,dt*3));
    if(radioLive)radioLive.volume=0;
    radioRetry-=dt;
    if(radioRetry<=0){radioRetry=30;if(navigator.onLine!==false&&started)radioTryLive()}}
   radioGlow.material.opacity=.3+rv*.5}
  if(potatoHead){const sipC=t%7,sip=sipC<1.2?Math.sin(sipC/1.2*Math.PI):0;
   if(potatoArm)potatoArm.rotation.x=-sip*1.05;
   potatoTalk=Math.max(0,potatoTalk-dt);potatoCooldown=Math.max(0,potatoCooldown-dt);
   const speakingP=potatoTalk>0.4;
   potatoHead.rotation.x=sip*.34+(speakingP?Math.sin(t*6.4)*.045:Math.sin(t*1.1)*.03);
   potatoHead.rotation.z=speakingP?Math.sin(t*3.1)*.07:Math.sin(t*.7)*.025;
   potatoHead.rotation.y=speakingP?Math.sin(t*2.2)*.16:Math.sin(t*.45)*.1;
   if(potatoMouth)potatoMouth.scale.y=speakingP?.2+Math.abs(Math.sin(t*10.5))*.55:.16;
   if(started&&cineT<0&&near(2.62,21.95,2.1))potatoSpeak()}
  snoreTimer-=dt;
  if(started&&friendAwake<=0&&snoreTimer<=0){snoreTimer=6+Math.random()*4;
   const fd=Math.hypot(camera.position.x-2.62,camera.position.z-20.1);
   if(fd<8){snoreSnd.rate(.95+Math.random()*.12);snoreSnd.volume(Math.max(.06,.65-fd*.08));snoreSnd.play()}}}
 hemiLight.intensity+=(((cineT>=0?.62:torchOn?.42:.16))-hemiLight.intensity)*Math.min(1,dt*4);
 renderer.toneMappingExposure+=(((cineT>=0?1.18:endingT>=0?1.3:torchOn?.98:.74))-renderer.toneMappingExposure)*Math.min(1,dt*4);
 if(started&&!torchOn){darkWhisperTimer-=dt;heartbeat.volume(Math.max(heartbeat.volume(),.22));
  if(darkWhisperTimer<=0){darkWhisperTimer=9+Math.random()*6;whisper.volume(1);whisperPlay()}}
 else whisper.volume(.8);
 clueNotes.forEach(c=>{if(!c.got)c.mesh.rotation.y+=dt*.8});
 if(endingT>=0&&endingT<1){endingT=Math.min(1,endingT+dt/5.2);const k=endingT;
  dawnVisuals(k);
  jinn.visible=k<.92;jinn.position.y=k*2.6;jinn.position.z=-35.8-k*2.2;
  const fo=Math.max(0,1-k*1.15);jinnMats.forEach(m=>m.opacity=.94*fo);eyeMat.opacity=fo;
  jinnSmoke.forEach(sp=>sp.material.opacity=.4*fo);
  jinnHeadGroup.rotation.z=Math.sin(t*3)*.2;jinn.lookAt(camera.position.x,0,camera.position.z);
  artifact.visible=true;artifact.position.y=.72+Math.min(1,k*1.25)*1.2+Math.sin(t*2)*.05;
  artifact.rotation.y+=dt*1.6;const ao2=Math.min(1,k*2.2);
  scrollMat.opacity=ao2;scrollSheet.material.opacity=ao2*.95;artifactGlow.material.opacity=.95*ao2;artifact.scale.setScalar(1.3+.9*ao2);
  artifactGlow.scale.setScalar(1.6+Math.sin(t*3.4)*.35);
  if(teaserEl)teaserEl.style.opacity=k>.42?Math.min(1,(k-.42)*3):0;
  const dx=3.6-camera.position.x,dz=-35.6-camera.position.z;
  let dy=Math.atan2(-dx,-dz)-yaw;dy=Math.atan2(Math.sin(dy),Math.cos(dy));
  yaw+=dy*Math.min(1,dt*2.2);pitch+=(-.14-pitch)*Math.min(1,dt*2.2);}
 chestLid.rotation.x+=(((treasureOpened?-1.85:0))-chestLid.rotation.x)*Math.min(1,dt*3);
 if(endingT<0)chestLight.intensity+=(((treasureOpened?16:0))-chestLight.intensity)*Math.min(1,dt*3);
 if(started&&(!paused||jinnFinal)){if(!paused)jinnTimer-=dt;
  if(jinnTimer<=0&&jinnActive<=0){jinnTimer=22+Math.random()*16;
   const spot=jinnSpots[Math.floor(Math.random()*jinnSpots.length)];
   if(Math.hypot(camera.position.x-spot[0],camera.position.z-spot[1])<17)summonJinn(spot[0],spot[1])}
  if(jinnActive>0){if(!jinnFinal)jinnActive-=dt;
   const fade=jinnFinal?1:Math.min(1,jinnActive/1.2,(3.2-jinnActive)/.7);
   const fo=Math.max(0,fade);jinnMats.forEach(m=>m.opacity=.94*fo);eyeMat.opacity=fo;
   jinnTalk=Math.max(0,jinnTalk-dt);const jSpeak=jinnTalk>0.3;
   jinnMouth.material.opacity=fo;jinnMouth.scale.y=jSpeak?.25+Math.abs(Math.sin(t*9.5))*.85:.18;
   jinnHeadGroup.rotation.z=Math.sin(t*(jSpeak?3.4:1.9))*(jSpeak?.2:.15);
   jinnHeadGroup.rotation.x=Math.sin(t*(jSpeak?2.6:1.3))*(jSpeak?.13:.07);jinnTorso.scale.x=jinnTorso.scale.z=1+Math.sin(t*2.2)*.045;jinnArms.forEach((a,i)=>a.rotation.x=Math.sin(t*1.6+i*2)*.09);
   jinnSmoke.forEach((sp,i)=>{sp.material.opacity=.34*Math.max(0,fade);sp.position.y+=Math.sin(t*1.3+i)*dt*.25});
   jinn.position.y=Math.sin(t*1.7)*.07;
   jinn.lookAt(camera.position.x,0,camera.position.z);
   if(jinnActive<=0&&!jinnFinal){jinn.visible=false;whisper.volume(.8)}}
  else jinn.visible=false}
 gateGlow.intensity=24+noise2D(t*5,99)*5;doorLight.material.opacity=.13+Math.abs(noise2D(t*3,7))*.07;
 fogSprites.forEach((sp,i)=>{sp.position.x+=Math.sin(t*.12+i)*dt*.25;if(sp.position.x>10)sp.position.x=-10});
 {const beamDir=_beam.copy(aimPoint).sub(lensPos).normalize();
  const beamMid=_mid.copy(lensPos).addScaledVector(beamDir,1.15+3.2);
  beamCone.position.copy(beamMid);
  beamCone.quaternion.setFromUnitVectors(new THREE.Vector3(0,-1,0),beamDir);
  beamCone.visible=started&&torchOn&&battery>10;
  beamCore.position.copy(beamMid);beamCore.quaternion.copy(beamCone.quaternion);
  beamCore.visible=beamCone.visible;beamCone.material.uniforms.uFlick.value=flick;beamCore.material.uniforms.uFlick.value=flick;}innerLamp.intensity=13+Math.sin(t*9)*2;cellarLamp.intensity=9+Math.sin(t*7+2)*2;lamp.intensity=16+Math.sin(t*11)*2+Math.random()*2;page.rotation.y+=dt*.7;key.rotation.y+=dt*1.4;key.position.y=1.25+Math.sin(t*2)*.06;water.material.roughness=.04+Math.abs(Math.sin(t*.7))*.05;water.position.y=.75+Math.sin(t*1.3)*.008;
 dust.rotation.y=Math.sin(t*.05)*.02;dust.position.y=Math.sin(t*.35)*.12;
 {const tgt=objectiveTarget();
  if(started&&tgt&&cineT<0){marker.visible=true;marker.position.set(tgt[0],0,tgt[1]);
   const pu=.85+Math.sin(t*3.2)*.15;markerGlow.scale.set(2.4*pu,2.4*pu,1);
   markerRing.scale.setScalar(1+Math.sin(t*3.2)*.18);markerBeam.material.opacity=.22+Math.sin(t*3.2)*.08;
   const dist=Math.hypot(camera.position.x-tgt[0],camera.position.z-tgt[1]);
   hintEl.style.display='block';
   hintEl.textContent='✦ الهدف على بعد '+Math.max(1,Math.round(dist))+' متر — اتبع الضوء الذهبي';
  }else{marker.visible=false;hintEl.style.display='none'}}
 cullTimer+=dt;if(cullTimer>.4){cullTimer=0;for(const c of cullList){const dx=c.x-camera.position.x,dz=c.z-camera.position.z;c.o.visible=dx*dx+dz*dz<c.d*c.d}}
 frameMs=frameMs*.92+dt*1000*.08;adaptTimer+=dt;
 if(adaptTimer>1.2){adaptTimer=0;const fps=1000/Math.max(frameMs,1);
  if(fps<30&&adaptRatio>.7){adaptRatio=Math.max(.7,adaptRatio*.82);renderer.setPixelRatio(adaptRatio);composer?.setSize(innerWidth,innerHeight)}
  else if(fps<24&&ao&&ao.enabled){ao.enabled=false;if(bloom)bloom.intensity=0;moonLight.castShadow=false}
  else if(fps>55&&adaptRatio<baseRatio){adaptRatio=Math.min(baseRatio,adaptRatio*1.1);renderer.setPixelRatio(adaptRatio);composer?.setSize(innerWidth,innerHeight)}}
 renderer.shadowMap.needsUpdate=(animate._f=(animate._f||0)+1)%2===0;
 if(composer&&quality>=1)composer.render(dt);else renderer.render(scene,camera);
}
applyLang();animate();
if(new URLSearchParams(location.search).has('debug'))window.__kasbah={camera,renderer,scene,quality:()=>quality,
 set:(x,z,y=0,p=0,st)=>{camera.position.set(x,1.7,z);yaw=y;pitch=p;if(st!==undefined){stage=st;objective()}},
 start:()=>{if(!started)begin(false)},cine:()=>cineT,setCine:t=>{if(cineT<0)startCinematic();cineT=t},carPos:()=>({x:car.position.x,z:car.position.z,ry:car.rotation.y}),radio:()=>({liveOk:radioLiveOk,fbPlaying:radioFallback.playing(),fbVol:radioFallback.volume(),liveVol:radioLive?radioLive.volume:0})};
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);composer?.setSize(innerWidth,innerHeight)});

const tileColors=['#0d5c63','#d8c58f','#173f5f','#8a3324'];const sequence=[1,3,0,2];let answer=[];
function openPuzzle(){answer=[];const box=$('tiles');box.innerHTML='';$('puzzle').classList.remove('hidden');
 sequence.forEach((n,i)=>setTimeout(()=>{const b=box.children[n];if(b){b.style.filter='brightness(2)';knock.play();setTimeout(()=>b.style.filter='',350)}},600+i*650));
 tileColors.forEach((c,i)=>{const b=document.createElement('button');b.textContent='◆';b.style.cssText=`height:110px;background:${c};border:2px solid #e8dcc0;border-radius:14px;font-size:42px;text-align:center`;b.onclick=()=>{answer.push(i);knock.play();if(answer.some((v,j)=>v!==sequence[j])){answer=[];failSnd.play();message('الترتيب غلط… سمع مزيان');return}if(answer.length===sequence.length){stage=4;successSnd.play();creak.play();$('puzzle').classList.add('hidden');secretDoor.position.x=-4.9;secretCollider.off=true;zellige.position.x=-4.9;zellige.visible=false;whisperPlay();message('تحل الباب السري مورا الزليج');objective();saveGame()}};box.appendChild(b)});}
$('closePuzzle').onclick=()=>$('puzzle').classList.add('hidden');

function showOverlay(title,text,buttons=[]){paused=true;$('ovTitle').textContent=tr(title);$('ovText').textContent=tr(text);const b=$('ovBody');b.innerHTML='';
 buttons.forEach(([label,fn])=>{const btn=document.createElement('button');btn.textContent=tr(label);btn.style.cssText='font-size:19px;border:1px solid #fff5;border-radius:12px;padding:10px 16px;text-align:center';btn.onclick=()=>fn(btn);b.appendChild(btn)});
 $('overlay').classList.remove('hidden');}
function hideOverlay(){$('overlay').classList.add('hidden');paused=false}
$('ovClose').onclick=hideOverlay;
$('pause').onclick=()=>showOverlay('إيقاف مؤقت','قصبة الأطلس · Youssef Oumalk — الجودة الحالية: '+['عادية','عالية','Full HD'][quality],
 [['▶ متابعة',hideOverlay],['الجودة: تبديل',()=>{quality=(quality+1)%3;setQuality();$('pause').onclick()}],
  ['الصوت: كتم/تشغيل',()=>{muted=!muted;Howler.mute(muted);localStorage.setItem('atlas-kasbah-muted',muted?'1':'0')}],
  [tr('اللغة')+': '+({ar:'العربية',fr:'Français',en:'English'})[lang],()=>{lang=lang==='ar'?'fr':lang==='fr'?'en':'ar';localStorage.setItem('atlas-kasbah-lang',lang);applyLang();$('pause').onclick()}],
  ['حفظ وخروج للقائمة',()=>{saveGame();location.reload()}]]);
function openMirrors(){const target=[1,2,0],cur=[0,0,0];
 const draw=()=>showOverlay('لغز المرايا','دوّر كل مرآة حتى يمر الضوء: الأولى مرة، الثانية مرتين، الثالثة بلا تدوير. الهمس كيزيد ملي تقرب.',
  cur.map((v,i)=>['مرآة '+(i+1)+' ⟳ '+v,()=>{cur[i]=(cur[i]+1)%4;knock.play();
    if(cur.every((x,j)=>x===target[j])){stage=6;successSnd.play();beam.material.opacity=.85;hideOverlay();whisperPlay();message('الضوء وصل… تحلات غرفة البرج');objective();saveGame();}
    else draw();}]));
 draw();}
function openClock(){let h=0,m=0;
 const draw=()=>showOverlay('لغز الساعة','الساعة واقفة. الصفحة قالت: توقفت في 03:15. الوقت الآن '+String(h).padStart(2,'0')+':'+String(m).padStart(2,'0'),
  [['+ ساعة',()=>{h=(h+1)%12;knock.play();draw()}],['+ 15 دقيقة',()=>{m=(m+15)%60;knock.play();draw()}],
   ['تأكيد',()=>{if(h===3&&m===15){stage=8;successSnd.play();hideOverlay();knock.play();setTimeout(()=>whisperPlay(),700);message('دقات الساعة فتحات باب السرداب');objective();saveGame();}
     else{failSnd.play();message('ماشي هاد الوقت…');draw();}}]]);
 draw();}
const dawnFrom={bg:null,fog:.045};
function dawnVisuals(k){ // k: 0 night -> 1 dawn
 if(!dawnFrom.bg)dawnFrom.bg=(scene.background&&scene.background.isColor)?scene.background.clone():new THREE.Color(0x0a1020);
 scene.background=dawnFrom.bg.clone().lerp(new THREE.Color(0x8a5a3a),k);
 scene.fog.density=.045+(.012-.045)*k;moonLight.intensity=1.1+1.6*k;
 moonLight.color.setHex(0xbdd0ff).lerp(new THREE.Color(0xffb36b),k);
 hemiLight.intensity=.42+.85*k;chestLight.intensity=26*k;}
function startEnding(){if(endingT>=0)return;endingT=0;hideOverlay();paused=true;
 yaw=Math.atan2(-(3.6-camera.position.x),-(-35.6-camera.position.z));pitch=-.16;
 if(!teaserEl){teaserEl=document.createElement('div');
  teaserEl.style.cssText='position:fixed;top:19%;left:50%;transform:translateX(-50%);z-index:9;background:#000b;color:#ffdf9e;border:1px solid #c9a24d88;padding:12px 26px;border-radius:999px;font-size:clamp(18px,3.4vw,27px);font-weight:bold;text-align:center;opacity:0;pointer-events:none;transition:opacity .6s;text-shadow:0 2px 12px #000';
  document.body.appendChild(teaserEl)}
 teaserEl.textContent='✨ '+tr('المهمة الجاية باقي كاينة… تسنى التحديث');teaserEl.style.opacity=0;
 treasureOpened=true;stage=11;pagesGot=7;jinnFinal=false;jinnActive=999;jinn.visible=true;
 dawnSnd.play();heartbeat.volume(0);whisper.volume(.25);
 message('جاوبتي صحيح… تحل صندوق الكنز والجن كيهرب مع أول ضوء الفجر',5200);
 objective();saveGame();
 setTimeout(showEnding,5600);}
function showEnding(){dawnVisuals(1);jinn.visible=false;jinnActive=0;heartbeat.volume(0);
 showOverlay('🏆 لقيتي الكنز!','قرأت الصفحة الأخيرة بصوت عال، فسكت الهمس لأول مرة. تحل الباب، ودخل ضوء الفجر للقصبة. خرجت… ولكن في جيبك صفحة ما كانتش في المخطوط: «ارجع الليلة الجاية». شكرا للعب قصبة الأطلس — لعبة من Youssef Oumalk.',
 [['العب من جديد',()=>{localStorage.removeItem('atlas-kasbah-save');location.reload()}],
  ['القائمة الرئيسية',()=>{saveGame();location.reload()}]]);
 const ot=$('ovText');ot.style.whiteSpace='pre-line';
 ot.textContent+='\n\n✨ '+tr('المهمة الجاية باقي كاينة… تسنى التحديث');
 if(teaserEl)teaserEl.style.opacity=0;
 artifact.visible=true;artifact.position.y=1.92;artifact.scale.setScalar(2.2);scrollMat.opacity=1;scrollSheet.material.opacity=.95;artifactGlow.material.opacity=.7;
 objective();saveGame();}

window.__kasbahReady=true;document.getElementById('boot')?.remove();if(window.__kasbahQueue)document.getElementById(window.__kasbahQueue)?.click();
