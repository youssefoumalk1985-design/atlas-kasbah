import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, NoiseEffect, VignetteEffect, ChromaticAberrationEffect, SMAAEffect, FXAAEffect, GodRaysEffect } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import nipplejs from 'nipplejs';
import { Howl, Howler } from 'howler';
import RAPIER from '@dimforge/rapier3d-compat';
import { Capacitor } from '@capacitor/core';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
import { createNoise2D } from 'simplex-noise';
THREE.BufferGeometry.prototype.computeBoundsTree=computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree=disposeBoundsTree;
THREE.Mesh.prototype.raycast=acceleratedRaycast;
const noise2D=createNoise2D();

console.info('Atlas Kasbah tools ready', { capacitor: Capacitor.getPlatform() });
const $ = id => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ antialias:true, powerPreference:'high-performance' });
renderer.setSize(innerWidth, innerHeight); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x050914); scene.fog = new THREE.FogExp2(0x0a1020, .035);
const camera = new THREE.PerspectiveCamera(72, innerWidth/innerHeight, .1, 220); camera.position.set(0,1.7,13);

function texture(draw,w=512,h=512,rx=2,ry=2){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t}
const mudTex=texture((g,w,h)=>{g.fillStyle='#6b4a33';g.fillRect(0,0,w,h);for(let i=0;i<9000;i++){g.fillStyle=`rgba(${40+Math.random()*90},${25+Math.random()*55},${15+Math.random()*35},.35)`;g.fillRect(Math.random()*w,Math.random()*h,2+Math.random()*5,1+Math.random()*3)}g.strokeStyle='#3d281b';for(let y=0;y<h;y+=64){g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke()}},512,512,3,2);
const groundTex=texture((g,w,h)=>{g.fillStyle='#2c241d';g.fillRect(0,0,w,h);for(let i=0;i<12000;i++){g.fillStyle=`rgba(${70+Math.random()*80},${55+Math.random()*60},${35+Math.random()*40},.4)`;g.fillRect(Math.random()*w,Math.random()*h,2,2)}},512,512,8,8);
const woodTex=texture((g,w,h)=>{g.fillStyle='#4a2d1b';g.fillRect(0,0,w,h);for(let x=0;x<w;x+=8){g.strokeStyle=`rgba(20,10,5,${.25+Math.random()*.4})`;g.beginPath();g.moveTo(x,0);g.bezierCurveTo(x+8,h*.3,x-8,h*.6,x,h);g.stroke()}},256,512,1,1);
const zelligeTex=texture((g,w,h)=>{const cols=['#0d5c63','#177e89','#d8c58f','#173f5f','#e8e3d3'];for(let y=0;y<8;y++)for(let x=0;x<8;x++){g.fillStyle=cols[(x+y)%cols.length];g.fillRect(x*64,y*64,64,64);g.strokeStyle='#111';g.strokeRect(x*64,y*64,64,64);g.save();g.translate(x*64+32,y*64+32);g.rotate(Math.PI/4);g.strokeStyle='#f2e7c9';g.strokeRect(-18,-18,36,36);g.restore()}},512,512,2,2);
const texLoader=new THREE.TextureLoader();
function pbr(name,rx,ry){const load=(kind,srgb)=>{const t=texLoader.load(`textures/${name}_${kind}.jpg`);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);t.anisotropy=8;if(srgb)t.colorSpace=THREE.SRGBColorSpace;return t};
 return {map:load('diff',true),normalMap:load('nor'),roughnessMap:load('rough'),roughness:1,normalScale:new THREE.Vector2(1.15,1.15)}}
const mud=new THREE.MeshStandardMaterial({...pbr('wall',3,2),color:0xc79b78});
const darkMud=new THREE.MeshStandardMaterial({...pbr('wall',2,2),color:0x8d7a68});
const wood=new THREE.MeshStandardMaterial({...pbr('wood',1,1),color:0xa87c5c});
const colliders=[];
function box(x,y,z,sx,sy,sz,mat=mud,ry=0){const m=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),mat);m.position.set(x,y,z);m.rotation.y=ry;m.castShadow=m.receiveShadow=true;scene.add(m);if(sy>1)colliders.push({x,z,hx:sx/2,hz:sz/2});return m}
const ground=new THREE.Mesh(new THREE.PlaneGeometry(90,90),new THREE.MeshStandardMaterial({...pbr('ground',10,10),color:0x9a8878}));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
// Kasbah courtyard, towers and gate
 box(-9,3,0,1,6,22);box(9,3,0,1,6,22);box(-5.5,3,-11,8,6,1);box(5.5,3,-11,8,6,1);box(0,5.2,-11,3,1.6,1);box(-6,3,11,7,6,1);box(6,3,11,7,6,1);
for(const [x,z] of [[-9,-11],[9,-11],[-9,11],[9,11]]){box(x,5,z,3,10,3,darkMud);box(x,10.4,z,3.7,.8,3.7,wood)}
for(let x=-8;x<=8;x+=2)box(x,6.5,-11,1,1,1.2,darkMud);
const gate=box(0,2.4,11,4.6,4.8,.35,wood); gate.name='gate';const gateCollider=colliders[colliders.length-1];
box(-5,1.5,-8,4,3,.4,wood);box(5,1.5,-8,4,3,.4,wood);
const zellige=new THREE.Mesh(new THREE.PlaneGeometry(4.4,3),new THREE.MeshStandardMaterial({map:zelligeTex,roughness:.35,metalness:.05}));zellige.position.set(0,2,-10.45);scene.add(zellige);const secretDoor=box(0,2,-11,3,4,.3,wood);const secretCollider=colliders[colliders.length-1];
// Well
const well=new THREE.Mesh(new THREE.CylinderGeometry(1.25,1.35,1,24,1,true),darkMud);well.position.set(-4,.5,2);well.castShadow=well.receiveShadow=true;scene.add(well);colliders.push({x:-4,z:2,hx:1.35,hz:1.35});
const water=new THREE.Mesh(new THREE.CircleGeometry(1.1,24),new THREE.MeshPhysicalMaterial({color:0x0a1c2c,roughness:.05,metalness:.85,clearcoat:1,clearcoatRoughness:.08,envMapIntensity:1.6}));water.rotation.x=-Math.PI/2;water.position.set(-4,.75,2);scene.add(water);
// Props: crates, jars, manuscript page, key
box(6,.6,5,1.2,1.2,1.2,wood,.4);box(6.8,.5,3.7,1,1,1,wood,-.3);
for(const [x,z] of [[-7,-5],[7,-5],[-7,7]]){const jar=new THREE.Mesh(new THREE.CylinderGeometry(.35,.5,1.1,16),new THREE.MeshStandardMaterial({color:0x7a4a2e,roughness:.8}));jar.position.set(x,.55,z);jar.castShadow=true;scene.add(jar)}
const page=new THREE.Mesh(new THREE.PlaneGeometry(.55,.75),new THREE.MeshStandardMaterial({color:0xe8d9ae,side:THREE.DoubleSide,emissive:0x332200}));page.position.set(5,1.25,-7.6);page.rotation.set(-.4,.3,.1);scene.add(page);
const key=new THREE.Group();const ring=new THREE.Mesh(new THREE.TorusGeometry(.16,.035,10,24),new THREE.MeshStandardMaterial({color:0xc9a227,metalness:.9,roughness:.25}));const stem=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.45,10),ring.material);stem.rotation.z=Math.PI/2;stem.position.x=.32;key.add(ring,stem);key.position.set(-4,1.25,2);scene.add(key);
// Mountains, moon, stars
for(let i=0;i<14;i++){const a=i/14*Math.PI*2,d=48+Math.random()*18,h=10+Math.random()*16;const m=new THREE.Mesh(new THREE.ConeGeometry(13,h,5),new THREE.MeshStandardMaterial({color:0x111827,roughness:1,flatShading:true}));m.position.set(Math.cos(a)*d,h/2-1,Math.sin(a)*d);scene.add(m)}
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
const moonShaft=shaft(-3,7,-4,17,4.5,.05);const lampShaft=shaft(0,2.2,-6,5,1.6,.07);lampShaft.material.color.set(0xffc98a);
const crackTex=texture((g,w,h)=>{g.clearRect(0,0,w,h);g.strokeStyle='rgba(18,10,6,.85)';g.lineWidth=3;let x=128,y=0;g.beginPath();g.moveTo(x,y);while(y<h){x+=(Math.random()-.5)*46;y+=22+Math.random()*30;g.lineTo(x,y)}g.stroke();g.lineWidth=1.5;for(let i=0;i<7;i++){g.beginPath();const sx=90+Math.random()*80,sy=Math.random()*h;g.moveTo(sx,sy);g.lineTo(sx+(Math.random()-.5)*90,sy+40+Math.random()*70);g.stroke()}},256,512,1,1);
for(const [x,y,z,ry] of [[-8.45,2.6,-4,Math.PI/2],[8.45,2.4,4,-Math.PI/2],[-4,2.8,-10.45,0],[8.45,2.6,-23,-Math.PI/2],[-8.45,2.5,-34,Math.PI/2]]){
 const crack=new THREE.Mesh(new THREE.PlaneGeometry(1.6,3.2),new THREE.MeshBasicMaterial({map:crackTex,transparent:true,depthWrite:false}));
 crack.position.set(x,y,z);crack.rotation.y=ry;scene.add(crack);}
scene.add(new THREE.HemisphereLight(0x7286b8,0x1a120c,.55));
const moonLight=new THREE.DirectionalLight(0xbdd0ff,1.1);moonLight.position.copy(moon.position);moonLight.castShadow=true;moonLight.shadow.mapSize.set(2048,2048);scene.add(moonLight);
const lamp=new THREE.PointLight(0xffb45e,18,13,1.8);lamp.position.set(0,2.6,-6);lamp.castShadow=true;scene.add(lamp);
const torch=new THREE.SpotLight(0xffe2b0,55,24,.48,.55,1.4);torch.castShadow=true;torch.shadow.mapSize.set(1024,1024);scene.add(torch,torch.target);


// ---- Interior: guest room, mirror hall, tower room, cellar, final gate ----
box(-9,3,-24,1,6,27);box(9,3,-24,1,6,27);box(0,3,-38,19,6,1);
box(-5,3,-19,8,6,1);box(6.5,3,-19,5,6,1);           // partition, gap x 1..4? door at x=2.5
box(5,3,-27,8,6,1);box(-6.5,3,-27,5,6,1);           // partition, gap at x=-2.5
box(-5,3,-33,8,6,1);box(6.5,3,-33,5,6,1);           // cellar partition, gap x=2.5
for(const z of [-15,-23,-30,-36])box(0,6.2,z,19,.5,1.2,wood); // ceiling beams
const rug=new THREE.Mesh(new THREE.PlaneGeometry(7,5),new THREE.MeshStandardMaterial({color:0x6d1f24,roughness:1}));rug.rotation.x=-Math.PI/2;rug.position.set(-4,.02,-15);rug.receiveShadow=true;scene.add(rug);
const rug2=rug.clone();rug2.position.set(4,.02,-23);scene.add(rug2);
// Mirrors with a light beam
const mirrors=[];
for(const [x,z,ry] of [[8.4,-21,-Math.PI/2],[4,-26.4,0],[-1,-21,Math.PI/2]]){
 const fr=box(x,2,z,.18,3,1.6,wood);fr.rotation.y=ry;
 const mir=new THREE.Mesh(new THREE.PlaneGeometry(1.3,2.7),new THREE.MeshStandardMaterial({color:0xbdd3e6,metalness:1,roughness:.05,emissive:0x1a2a3a}));
 mir.position.set(x,2,z);mir.rotation.y=ry+Math.PI/2;scene.add(mir);mirrors.push(mir);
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
const finalGate=box(0,2.6,-37.6,4.6,5.2,.35,wood);const finalCollider=colliders[colliders.length-1];
// Extra manuscript pages 2..7 and battery pickups
function makePage(x,y,z){const p=page.clone();p.position.set(x,y,z);p.visible=true;scene.add(p);return p}
const extraPages=[makePage(-6,1.2,-15),makePage(-6,1.2,-25),makePage(-7,1.2,-31),makePage(7,1.2,-31.5),makePage(-3,1.2,-36),makePage(0,1.8,-36.8)];
const batteries=[];
for(const [x,z] of [[7,-13],[-7,-21],[6,-29],[-6,-34]]){const b=new THREE.Mesh(new THREE.CylinderGeometry(.14,.14,.4,10),new THREE.MeshStandardMaterial({color:0x2e7d32,emissive:0x0a3312}));b.position.set(x,.8,z);scene.add(b);batteries.push(b)}
const innerLamp=new THREE.PointLight(0xff9a4e,14,15,1.8);innerLamp.position.set(0,3,-23);scene.add(innerLamp);
const cellarLamp=new THREE.PointLight(0xff7a3c,10,13,1.8);cellarLamp.position.set(0,3,-34);scene.add(cellarLamp);

const bvhMeshes=[];scene.traverse(o=>{if(o.isMesh&&o.geometry?.attributes?.position&&o!==sky&&o!==moon)bvhMeshes.push(o)});
for(const m of bvhMeshes)m.geometry.computeBoundsTree();
const raycaster=new THREE.Raycaster();raycaster.firstHitOnly=true;let rayTimer=0,wallDist=12;
// Rapier physics world mirrors the kasbah colliders.
let world=null;RAPIER.init().then(()=>{world=new RAPIER.World({x:0,y:-9.81,z:0});
for(const c of colliders){const body=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(c.x,2,c.z));world.createCollider(RAPIER.ColliderDesc.cuboid(c.hx,2,c.hz),body)}}).catch(()=>{});

const composer=new EffectComposer(renderer,{frameBufferType:THREE.HalfFloatType});
composer.addPass(new RenderPass(scene,camera));
const ao=new N8AOPostPass(scene,camera,innerWidth,innerHeight);ao.configuration.aoRadius=2.2;ao.configuration.intensity=2.4;composer.addPass(ao);
const bloom=new BloomEffect({intensity:.55,luminanceThreshold:.55});
const smaa=new SMAAEffect();const fxaa=new FXAAEffect();
const godRays=new GodRaysEffect(camera,moon,{density:.96,decay:.92,weight:.32,exposure:.34,samples:40,clampMax:1});
composer.addPass(new EffectPass(camera,bloom,new NoiseEffect({premultiply:true}),new VignetteEffect({offset:.22,darkness:.72}),new ChromaticAberrationEffect({offset:new THREE.Vector2(.00035,.00035)}),smaa,fxaa,godRays));

const wind=new Howl({src:['audio/wind.wav'],loop:true,volume:.35});
const whisper=new Howl({src:['audio/whisper.wav'],volume:.8});
const knock=new Howl({src:['audio/knock.wav'],volume:.9});
const night=new Howl({src:['audio/night.wav'],loop:true,volume:.22});
const stepSnd=new Howl({src:['audio/step.wav'],volume:.5});
const creak=new Howl({src:['audio/creak.wav'],volume:.8});
const successSnd=new Howl({src:['audio/success.wav'],volume:.8});
const failSnd=new Howl({src:['audio/fail.wav'],volume:.7});
const pageSnd=new Howl({src:['audio/page.wav'],volume:.9});
const heartbeat=new Howl({src:['audio/heartbeat.wav'],loop:true,volume:0});
const dawnSnd=new Howl({src:['audio/dawn.wav'],volume:.9});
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
'بعض الأبواب لا تُفتح بالمفاتيح… بل بالحقيقة. ادخل قبل الفجر، اجمع صفحات المخطوط، وحل ألغاز القصبة.':'Certaines portes ne s’ouvrent pas avec des clés… mais avec la vérité. Entre avant l’aube, collecte les pages du manuscrit et résous les énigmes de la kasbah.',
'رعب نفسي مغربي بالصوت والهمسات، بلا وحش ظاهر. لعبة من Youssef Oumalk.':'Horreur psychologique marocaine, par le son et les murmures, sans monstre visible. Un jeu de Youssef Oumalk.',
'لعبة من تطوير':'Un jeu développé par','لغز الزليج':'Énigme du zellige','سمع الدقات… وعاود نفس الترتيب':'Écoute les coups… et répète le même ordre',
'الفصل 1 · الدخول: ابحث عن صفحة المخطوط قرب الباب الخشبي الأيمن':'Chapitre 1 · L’entrée : cherche la page du manuscrit près de la porte en bois de droite',
'الصفحة تقول: «المفتاح نائم فوق الماء». اذهب إلى البئر':'La page dit : « La clé dort sur l’eau. » Va au puits',
'افتح الباب الكبير بالمفتاح… واسمع جيدا':'Ouvre la grande porte avec la clé… et écoute bien',
'الفصل 2 · الزليج: ارجع لحائط الزليج وحل لغز الدقات':'Chapitre 2 · Zellige : retourne au mur de zellige et résous l’énigme des coups',
'تحل الباب السري. ادخل واجمع الصفحة الثانية في غرفة الضيوف':'La porte secrète s’ouvre. Entre et prends la deuxième page dans la chambre d’hôtes',
'الفصل 3 · المرايا: وجّه ضوء المصباح بالمرايا الثلاث في القاعة':'Chapitre 3 · Miroirs : guide la lumière avec les trois miroirs de la salle',
'اجمع الصفحة الثالثة في غرفة البرج':'Prends la troisième page dans la chambre de la tour',
'الفصل 4 · الساعة: أعد الساعة القديمة إلى وقت الحادثة 03:15':'Chapitre 4 · L’horloge : remets la vieille horloge à l’heure de l’accident, 03:15',
'الفصل 5 · السرداب: اجمع الصفحات 4 و5 و6 بين البراميل':'Chapitre 5 · La cave : collecte les pages 4, 5 et 6 entre les tonneaux',
'الصفحة الأخيرة فوق المذبح… خذها واسمع الهمس الأخير':'La dernière page est sur l’autel… prends-la et écoute le dernier murmure',
'الفصل الأخير · قبل الفجر: افتح الباب الأخير بالمخطوط الكامل':'Chapitre final · Avant l’aube : ouvre la dernière porte avec le manuscrit complet',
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
'دقات الساعة فتحات باب السرداب':'Les coups de l’horloge ont ouvert la cave','🌅 الفجر':'🌅 L’aube','العب من جديد':'Rejouer',
'همس: «ارجع…»':'Murmure : « Reviens… »','همس: «المخطوط ديالي…»':'Murmure : « Le manuscrit est à moi… »','همس: «سمعتيني؟»':'Murmure : « Tu m’entends ? »','تخطي ⏭':'Passer ⏭'},
en:{'دوّر كل مرآة حتى يمر الضوء: الأولى مرة، الثانية مرتين، الثالثة بلا تدوير. الهمس كيزيد ملي تقرب.':'Turn each mirror so the light passes: first once, second twice, third not at all.',
'الساعة واقفة. الصفحة قالت: توقفت في 03:15. الوقت الآن ':'The clock is stopped. The page said: 03:15. Current time ',
'قرأت الصفحة الأخيرة بصوت عال، فسكت الهمس لأول مرة. تحل الباب، ودخل ضوء الفجر للقصبة. خرجت… ولكن في جيبك صفحة ما كانتش في المخطوط: «ارجع الليلة الجاية». شكرا للعب قصبة الأطلس — لعبة من Youssef Oumalk.':'You read the last page aloud, and the whisper fell silent for the first time. The door opens and dawn enters the kasbah. You escaped… but in your pocket is a page that was not in the manuscript: “Come back tomorrow night.” Thanks for playing Atlas Kasbah — a game by Youssef Oumalk.',
'قصبة الأطلس · Youssef Oumalk — الجودة الحالية: ':'Atlas Kasbah · Youssef Oumalk — current quality: ','لعبة جديدة':'New game','متابعة':'Continue','الجودة':'Quality','عادية':'Normal','عالية':'High','عن اللعبة':'About','اللغة':'Language','تفاعل':'Interact','جري':'Run','إغلاق':'Close',
'بعض الأبواب لا تُفتح بالمفاتيح… بل بالحقيقة. ادخل قبل الفجر، اجمع صفحات المخطوط، وحل ألغاز القصبة.':'Some doors do not open with keys… but with the truth. Enter before dawn, collect the manuscript pages, and solve the kasbah puzzles.',
'رعب نفسي مغربي بالصوت والهمسات، بلا وحش ظاهر. لعبة من Youssef Oumalk.':'Moroccan psychological horror through sound and whispers, with no visible monster. A game by Youssef Oumalk.',
'لعبة من تطوير':'Developed by','لغز الزليج':'Zellige puzzle','سمع الدقات… وعاود نفس الترتيب':'Listen to the knocks… and repeat the same order',
'الفصل 1 · الدخول: ابحث عن صفحة المخطوط قرب الباب الخشبي الأيمن':'Chapter 1 · The Entrance: find the manuscript page near the right wooden door',
'الصفحة تقول: «المفتاح نائم فوق الماء». اذهب إلى البئر':'The page says: “The key sleeps on the water.” Go to the well',
'افتح الباب الكبير بالمفتاح… واسمع جيدا':'Open the great gate with the key… and listen carefully',
'الفصل 2 · الزليج: ارجع لحائط الزليج وحل لغز الدقات':'Chapter 2 · Zellige: return to the zellige wall and solve the knock puzzle',
'تحل الباب السري. ادخل واجمع الصفحة الثانية في غرفة الضيوف':'The secret door opens. Enter and take the second page in the guest room',
'الفصل 3 · المرايا: وجّه ضوء المصباح بالمرايا الثلاث في القاعة':'Chapter 3 · Mirrors: guide the light with the three mirrors in the hall',
'اجمع الصفحة الثالثة في غرفة البرج':'Take the third page in the tower room',
'الفصل 4 · الساعة: أعد الساعة القديمة إلى وقت الحادثة 03:15':'Chapter 4 · The Clock: set the old clock to the time of the accident, 03:15',
'الفصل 5 · السرداب: اجمع الصفحات 4 و5 و6 بين البراميل':'Chapter 5 · The Cellar: collect pages 4, 5 and 6 among the barrels',
'الصفحة الأخيرة فوق المذبح… خذها واسمع الهمس الأخير':'The last page lies on the altar… take it and hear the final whisper',
'الفصل الأخير · قبل الفجر: افتح الباب الأخير بالمخطوط الكامل':'Final Chapter · Before Dawn: open the last door with the complete manuscript',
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
'دقات الساعة فتحات باب السرداب':'The clock chimes opened the cellar','🌅 الفجر':'🌅 Dawn','العب من جديد':'Play again',
'همس: «ارجع…»':'Whisper: “Come back…”','همس: «المخطوط ديالي…»':'Whisper: “The manuscript is mine…”','همس: «سمعتيني؟»':'Whisper: “Can you hear me?”','تخطي ⏭':'Skip ⏭'}};
function tr(s){if(lang==='ar')return s;const d=I18N[lang]||{};if(d[s])return d[s];
 for(const k of Object.keys(d))if(s.startsWith(k))return d[k]+s.slice(k.length);return s}
function applyLang(){document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';
 $('lang').textContent='05 &nbsp; '+tr('اللغة')+': '+({ar:'العربية',fr:'Français',en:'English'})[lang];
 $('start').innerHTML='01 &nbsp; '+tr('لعبة جديدة');$('continue').innerHTML='02 &nbsp; '+tr('متابعة');
 $('about').innerHTML='06 &nbsp; '+tr('عن اللعبة');$('interact').textContent=tr('تفاعل');$('run').textContent=tr('جري');
 document.querySelector('#menu .sub').textContent=tr('بعض الأبواب لا تُفتح بالمفاتيح… بل بالحقيقة. ادخل قبل الفجر، اجمع صفحات المخطوط، وحل ألغاز القصبة.');
 $('aboutText').textContent=tr('رعب نفسي مغربي بالصوت والهمسات، بلا وحش ظاهر. لعبة من Youssef Oumalk.');
 document.querySelector('#puzzle h2').textContent=tr('لغز الزليج');
 document.querySelector('#puzzle p').textContent=tr('سمع الدقات… وعاود نفس الترتيب');
 $('closePuzzle').textContent=tr('إغلاق');$('introSkip').textContent=tr('تخطي ⏭');$('ovClose').textContent=tr('إغلاق');setQuality();if(started)objective();}

let started=false,yaw=0,pitch=0,move={x:0,y:0},running=false,battery=100,stage=0,quality=1;
const objectives=[
'الفصل 1 · الدخول: ابحث عن صفحة المخطوط قرب الباب الخشبي الأيمن',
'الصفحة تقول: «المفتاح نائم فوق الماء». اذهب إلى البئر',
'افتح الباب الكبير بالمفتاح… واسمع جيدا',
'الفصل 2 · الزليج: ارجع لحائط الزليج وحل لغز الدقات',
'تحل الباب السري. ادخل واجمع الصفحة الثانية في غرفة الضيوف',
'الفصل 3 · المرايا: وجّه ضوء المصباح بالمرايا الثلاث في القاعة',
'اجمع الصفحة الثالثة في غرفة البرج',
'الفصل 4 · الساعة: أعد الساعة القديمة إلى وقت الحادثة 03:15',
'الفصل 5 · السرداب: اجمع الصفحات 4 و5 و6 بين البراميل',
'الصفحة الأخيرة فوق المذبح… خذها واسمع الهمس الأخير',
'الفصل الأخير · قبل الفجر: افتح الباب الأخير بالمخطوط الكامل',
'طلع الفجر. خرجت من قصبة الأطلس. شكرا للعب — Youssef Oumalk'];
let pagesGot=0,cellarPages=0,paused=false;
function saveGame(){localStorage.setItem('atlas-kasbah-save',JSON.stringify({stage,battery,pagesGot,cellarPages,x:camera.position.x,z:camera.position.z,yaw}))}
function applyStage(){
 page.visible=stage<1;key.visible=stage<2;
 if(stage>=3){gate.rotation.y=-1.15;gate.position.x=-2.1;gateCollider.off=true}
 if(stage>=4){secretDoor.position.x=-2.6;secretCollider.off=true;zellige.position.x=-2.6}
 extraPages.forEach((p,i)=>{p.visible=i===0?stage<5:i===1?stage<6:i<=4?(stage<9&&(i-2)>=cellarPages):stage<10});
 if(stage>=11){finalGate.position.x=-3;finalCollider.off=true}
 $('pages').textContent='📜 '+pagesGot+'/7';
}
function objective(){ $('objective').textContent='🎯 '+tr(objectives[Math.min(stage,objectives.length-1)]); applyStage(); }
function message(t){const m=$('msg');m.textContent=tr(t);m.style.display='block';setTimeout(()=>m.style.display='none',3200)}
let baseRatio=1,adaptRatio=1;
function setQuality(){const ratios=[1,Math.min(devicePixelRatio,1.5),Math.min(devicePixelRatio,2)];baseRatio=ratios[quality];adaptRatio=baseRatio;renderer.setPixelRatio(adaptRatio);composer.setSize(innerWidth,innerHeight);
 ao.enabled=quality>=1;ao.configuration.intensity=quality===2?3:2.2;smaa.enabled=quality>=1;fxaa.enabled=quality===0;godRays.enabled=quality===2;
 bloom.intensity=[.35,.55,.8][quality];dust.visible=quality>=1;dust.material.opacity=quality===2?.7:.5;
 moonShaft.visible=lampShaft.visible=quality>=1;moonShaft.material.opacity=quality===2?.08:.05;
 torch.shadow.mapSize.set(quality===2?2048:1024,quality===2?2048:1024);if(torch.shadow.map){torch.shadow.map.dispose();torch.shadow.map=null}$('quality').textContent='03 &nbsp; '+tr('الجودة')+': '+[tr('عادية'),tr('عالية'),'Full HD'][quality]}
setQuality();
$('quality').onclick=()=>{quality=(quality+1)%3;setQuality()};
$('lang').onclick=()=>{lang=lang==='ar'?'fr':lang==='fr'?'en':'ar';localStorage.setItem('atlas-kasbah-lang',lang);applyLang()};
$('about').onclick=()=>$('aboutText').classList.toggle('hidden');
const introLines={
ar:['في قلب جبال الأطلس الكبير، كاينة قصبة قديمة مهجورة، حتى واحد ما كيقرب ليها من بعد الغروب.','واحد الشاب دخل ليها غير باش يصورها، ولكن الباب الكبير تسد موراه، والتليفون ديالو طفا.','الأسطورة كتقول: اللي جمع سبعة ديال صفحات المخطوط، وحل ألغاز القصبة قبل الفجر، هو اللي يقدر يخرج.','ولكن الهمسات بدات كتحذرو: ارجع... المخطوط ماشي ديالك.','ما عندك غير مصباح، وبطارية كتنقص.','قلب على الصفحة الأولى حدا الباب الخشبي، وسمع مزيان... القصبة كتسمعك حتى هي.'],
fr:["Au cœur du Haut Atlas se dresse une vieille kasbah abandonnée, dont personne n'approche après le coucher du soleil.",'Un jeune homme y est entré simplement pour la photographier, mais la grande porte s’est refermée derrière lui, et son téléphone s’est éteint.','La légende dit que celui qui rassemble les sept pages du manuscrit et résout les énigmes de la kasbah avant l’aube pourra en sortir.','Mais les murmures ont commencé à l’avertir : reviens... le manuscrit n’est pas à toi.','Tu n’as qu’une lampe, et une batterie qui faiblit.','Cherche la première page près de la porte en bois, et écoute bien... la kasbah t’écoute aussi.'],
en:['Deep in the High Atlas stands an old abandoned kasbah that no one approaches after sunset.','A young man entered only to photograph it, but the great gate closed behind him, and his phone died.',"Legend says that whoever gathers the seven pages of the manuscript and solves the kasbah's puzzles before dawn will find a way out.",'But the whispers have begun to warn him: come back... the manuscript is not yours.','You have only a flashlight, and a fading battery.','Search for the first page near the wooden door, and listen carefully... the kasbah is listening to you too.']};
let introAudio=null,introTimers=[];
function startFx(){setTimeout(()=>whisperPlay(),5000);message('الباب تسد موراك…');creak.play();knock.play()}
let introDone=true;
function endIntro(){if(introDone)return;introDone=true;introTimers.forEach(clearTimeout);introTimers=[];if(introAudio){introAudio.stop();introAudio.unload();introAudio=null}
 $('intro').classList.add('hidden');paused=false;localStorage.setItem('atlas-kasbah-intro-heard','1');startFx()}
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
function begin(withIntro=false){started=true;$('menu').classList.add('hidden');$('hud').style.display='block';objective();try{wind.play();night.play();heartbeat.play()}catch{}
 if(withIntro)showIntro();else startFx()}
$('start').onclick=()=>{stage=0;battery=100;pagesGot=0;cellarPages=0;camera.position.set(0,1.7,13);yaw=0;localStorage.removeItem('atlas-kasbah-save');begin(true)};
$('continue').onclick=()=>{try{const save=JSON.parse(localStorage.getItem('atlas-kasbah-save')||'{}');stage=save.stage||0;battery=save.battery||100;pagesGot=save.pagesGot||0;cellarPages=save.cellarPages||0;camera.position.set(save.x||0,1.7,save.z||13);yaw=save.yaw||0}catch{}begin(stage===0&&localStorage.getItem('atlas-kasbah-intro-heard')!=='1')};
const joy=nipplejs.create({zone:$('joy'),mode:'static',position:{left:'65px',bottom:'65px'},color:'white',size:110});
joy.on('move',(_,d)=>{move={x:d.vector.x,y:d.vector.y}});joy.on('end',()=>move={x:0,y:0});
let dragging=false,lx=0,ly=0;
addEventListener('pointerdown',e=>{if(started&&e.clientX>innerWidth*.35){dragging=true;lx=e.clientX;ly=e.clientY}});
addEventListener('pointermove',e=>{if(!dragging)return;yaw-=(e.clientX-lx)*.004;pitch=Math.max(-1.1,Math.min(1.1,pitch-(e.clientY-ly)*.004));lx=e.clientX;ly=e.clientY});
addEventListener('pointerup',()=>dragging=false);
const keys={};addEventListener('keydown',e=>keys[e.key.toLowerCase()]=true);addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
$('run').onclick=()=>{running=!running;$('run').style.background=running?'#7a1f1f':'#0008'};
function near(x,z,d=2.2){return Math.hypot(camera.position.x-x,camera.position.z-z)<d}
function interact(){
 if(stage===0&&near(5,-7.6,2.6)){stage=1;pagesGot=1;page.visible=false;pageSnd.play();whisperPlay();message('لقيتي الصفحة الأولى');}
 else if(stage===1&&near(-4,2,2.8)){stage=2;key.visible=false;knock.play();message('خديتي المفتاح… شي حاجة دقات في البئر');}
 else if(stage===2&&near(0,10,3.4)){stage=3;gate.rotation.y=-1.15;gate.position.x=-2.1;gateCollider.off=true;creak.play();whisperPlay();message('الباب تحل… ولكن الهمس ما وقفش');}
 else if(stage===3&&near(0,-9,3.2)){openPuzzle();return}
 else if(stage===4&&near(-6,-15,2.6)){stage=5;pagesGot=2;pageSnd.play();whisperPlay();message('الصفحة الثانية: «الضوء يعرف الطريق»');}
 else if(stage===5&&near(4,-23,4.2)){openMirrors();return}
 else if(stage===6&&near(-6,-25,2.6)){stage=7;pagesGot=3;pageSnd.play();knock.play();message('الصفحة الثالثة: «توقفت الساعة في 03:15»');}
 else if(stage===7&&near(-7.6,-23,3)){openClock();return}
 else if(stage===8){let hit=-1;extraPages.slice(2,5).forEach((p,i)=>{if(p.visible&&near(p.position.x,p.position.z,2.4))hit=i});
   if(hit>=0){extraPages[2+hit].visible=false;cellarPages++;pagesGot=3+cellarPages;whisperPlay();message('صفحة من السرداب '+cellarPages+'/3');if(cellarPages>=3)stage=9;}
   else message('قلب بين البراميل والزوايا المظلمة');}
 else if(stage===9&&near(0,-36,3)){stage=10;pagesGot=7;whisperPlay();setTimeout(()=>whisperPlay(),900);message('المخطوط كامل… الباب الأخير كيستناك');}
 else if(stage===10&&near(0,-36.5,3.6)){stage=11;pagesGot=7;knock.play();creak.play();showEnding();}
 else message('ما كاين والو هنا دابا');
 objective();saveGame();
}
$('interact').onclick=interact;addEventListener('keydown',e=>{if(e.key.toLowerCase()==='e')interact()});
function collide(p){for(const c of colliders){if(c.off)continue;const dx=p.x-c.x,dz=p.z-c.z;if(Math.abs(dx)<c.hx+.45&&Math.abs(dz)<c.hz+.45){if(Math.abs(dx)/(c.hx+.45)>Math.abs(dz)/(c.hz+.45))p.x=c.x+Math.sign(dx||1)*(c.hx+.45);else p.z=c.z+Math.sign(dz||1)*(c.hz+.45)}}p.x=Math.max(-13,Math.min(13,p.x));p.z=Math.max(-40,Math.min(16,p.z))}
const clock=new THREE.Clock();let frameMs=16,adaptTimer=0,saveTimer=0,stepTimer=0;
function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.05),t=clock.elapsedTime;world?.step();
 if(started&&!paused){let f=move.y,s=move.x;if(keys.w)f+=1;if(keys.s)f-=1;if(keys.a)s-=1;if(keys.d)s+=1;const speed=(running||keys.shift)?6.2:3.4;const sin=Math.sin(yaw),cos=Math.cos(yaw);camera.position.x+=(s*cos-f*sin)*speed*dt;camera.position.z+=(-s*sin-f*cos)*speed*dt;collide(camera.position);camera.position.y=1.7+Math.sin(t*8)*((Math.abs(f)+Math.abs(s))?.025:0);battery=Math.max(8,battery-dt*.55);
  stepTimer-=dt;if((Math.abs(f)+Math.abs(s))>.2&&stepTimer<=0){stepSnd.rate(running?1.25:.9+Math.random()*.15);stepSnd.play();stepTimer=running?.34:.48}
  heartbeat.volume(camera.position.z<-27?.55:0);$('battery').textContent='🔦 '+Math.round(battery)+'%';}
 camera.rotation.set(pitch,yaw,0,'YXZ');
 torch.position.copy(camera.position);const dir=new THREE.Vector3();camera.getWorldDirection(dir);torch.target.position.copy(camera.position).add(dir.multiplyScalar(10));torch.intensity=(battery>15?55:18)*(.92+noise2D(t*2.2,0)*.08)*(noise2D(t*7,50)>.93?.3:1);
 scene.fog.density=.032+noise2D(t*.07,10)*.007;
 dust.position.x=noise2D(t*.11,20)*.6;dust.position.z=noise2D(t*.09,30)*.6;
 rayTimer+=dt;if(rayTimer>.12){rayTimer=0;raycaster.setFromCamera({x:0,y:0},camera);const hit=raycaster.intersectObjects(bvhMeshes,false)[0];wallDist=hit?hit.distance:12;
  torch.angle=THREE.MathUtils.clamp(.34+wallDist*.018,.36,.55);$('cross').style.transform=`translate(-50%,-50%) scale(${wallDist<3?1.7:1})`}
 saveTimer+=dt;if(started&&saveTimer>5){saveTimer=0;saveGame()}
 extraPages.forEach((p,i)=>{if(p.visible)p.rotation.y+=dt*.6});batteries.forEach(b=>{if(b.visible&&started&&near(b.position.x,b.position.z,1.3)){b.visible=false;battery=Math.min(100,battery+45);message('بطارية جديدة +45%')}});innerLamp.intensity=13+Math.sin(t*9)*2;cellarLamp.intensity=9+Math.sin(t*7+2)*2;lamp.intensity=16+Math.sin(t*11)*2+Math.random()*2;page.rotation.y+=dt*.7;key.rotation.y+=dt*1.4;key.position.y=1.25+Math.sin(t*2)*.06;water.material.roughness=.04+Math.abs(Math.sin(t*.7))*.05;water.position.y=.75+Math.sin(t*1.3)*.008;
 dust.rotation.y=Math.sin(t*.05)*.02;dust.position.y=Math.sin(t*.35)*.12;
 frameMs=frameMs*.95+dt*1000*.05;adaptTimer+=dt;
 if(adaptTimer>2){adaptTimer=0;const fps=1000/Math.max(frameMs,1);
  if(fps<28&&adaptRatio>baseRatio*.62){adaptRatio=Math.max(baseRatio*.62,adaptRatio*.85);renderer.setPixelRatio(adaptRatio);composer.setSize(innerWidth,innerHeight)}
  else if(fps>55&&adaptRatio<baseRatio){adaptRatio=Math.min(baseRatio,adaptRatio*1.12);renderer.setPixelRatio(adaptRatio);composer.setSize(innerWidth,innerHeight)}}
 composer.render(dt);
}
applyLang();animate();
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);composer.setSize(innerWidth,innerHeight)});

const tileColors=['#0d5c63','#d8c58f','#173f5f','#8a3324'];const sequence=[1,3,0,2];let answer=[];
function openPuzzle(){answer=[];const box=$('tiles');box.innerHTML='';$('puzzle').classList.remove('hidden');
 sequence.forEach((n,i)=>setTimeout(()=>{const b=box.children[n];if(b){b.style.filter='brightness(2)';knock.play();setTimeout(()=>b.style.filter='',350)}},600+i*650));
 tileColors.forEach((c,i)=>{const b=document.createElement('button');b.textContent='◆';b.style.cssText=`height:110px;background:${c};border:2px solid #e8dcc0;border-radius:14px;font-size:42px;text-align:center`;b.onclick=()=>{answer.push(i);knock.play();if(answer.some((v,j)=>v!==sequence[j])){answer=[];failSnd.play();message('الترتيب غلط… سمع مزيان');return}if(answer.length===sequence.length){stage=4;successSnd.play();creak.play();$('puzzle').classList.add('hidden');secretDoor.position.x=-2.6;secretCollider.off=true;zellige.position.x=-2.6;whisperPlay();message('تحل الباب السري مورا الزليج');objective();saveGame()}};box.appendChild(b)});}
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
function showEnding(){dawnSnd.play();heartbeat.volume(0);scene.fog.density=.012;scene.background=new THREE.Color(0x2a3550);moonLight.intensity=2.2;
 showOverlay('🌅 الفجر','قرأت الصفحة الأخيرة بصوت عال، فسكت الهمس لأول مرة. تحل الباب، ودخل ضوء الفجر للقصبة. خرجت… ولكن في جيبك صفحة ما كانتش في المخطوط: «ارجع الليلة الجاية». شكرا للعب قصبة الأطلس — لعبة من Youssef Oumalk.',
 [['العب من جديد',()=>{localStorage.removeItem('atlas-kasbah-save');location.reload()}],['إغلاق',hideOverlay]]);
 objective();saveGame();}

window.__kasbahReady=true;document.getElementById('boot')?.remove();if(window.__kasbahQueue)document.getElementById(window.__kasbahQueue)?.click();
