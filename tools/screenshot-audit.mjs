// Screenshot playtest audit (idea inspired by HKUDS/Game-Anything `ga verify`,
// MIT — reimplemented here, no Game-Anything code used).
// Usage: serve dist on :8765, then: node tools/screenshot-audit.mjs [outDir]
import { spawn } from 'child_process';
import fs from 'fs';
const outDir = process.argv[2] || '/tmp';
const chromeBin = process.env.CHROME_BIN ||
  process.env.HOME + '/workspace/tools/playwright/browsers/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell';
const chrome = spawn(chromeBin,
 ['--headless','--no-sandbox','--disable-dev-shm-usage','--use-gl=swiftshader','--enable-unsafe-swiftshader',
  '--remote-debugging-port=9225','--user-data-dir=/tmp/chrome-audit','--window-size=1280,720','--hide-scrollbars','about:blank'],
 {stdio:'ignore'});
const sleep = ms => new Promise(r=>setTimeout(r,ms));
let wsUrl;
for(let i=0;i<60;i++){ try{ const r=await fetch('http://localhost:9225/json'); const j=await r.json(); wsUrl=j[0].webSocketDebuggerUrl; break;}catch{await sleep(200)} }
const ws = new WebSocket(wsUrl); await new Promise(r=>ws.onopen=r);
let id=0; const pending=new Map(); const errors=[];
ws.onmessage=e=>{ const m=JSON.parse(e.data);
  if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}
  if(m.method==='Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description||'');
};
const send=(method,params={})=>new Promise(res=>{const i=++id;pending.set(i,res);ws.send(JSON.stringify({id:i,method,params}))});
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
const ev = async expr => { const r=await send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});
  if(r.result?.exceptionDetails) console.log('EV ERR',expr.slice(0,60),r.result.exceptionDetails.text); return r; };
async function shot(name){ const s=await send('Page.captureScreenshot',{format:'jpeg',quality:92});
  fs.writeFileSync(outDir+'/audit-'+name+'.jpg', Buffer.from(s.result.data,'base64')); console.log('shot',name); }
await send('Page.navigate',{url:'http://localhost:8765/?debug=1'}); await sleep(6000);
await ev(`localStorage.setItem('atlas-kasbah-muted','1');localStorage.setItem('atlas-kasbah-intro-heard-141','1');'ok'`);
await shot('menu');
await ev(`window.__kasbah.start();'s'`); await sleep(1500);
const scenes=[
 ['courtyard',0,8.5,0,0,3],
 ['pitch-down',0,8.5,0,-0.55,3],
 ['achraf',0.1,20.1,-1.57,-0.1,3],
 ['achraf-close',1.15,20.1,-1.57,-0.18,3],
 ['tv',5.5,-14.6,3.14,-0.05,5],
 ['douar',0,33,3.14,0,3],
 ['cellar',0.8,-32.5,0.35,-0.25,10],
];
for(const [name,x,z,yaw,pitch,st] of scenes){
  await ev(`window.__kasbah.set(${x},${z},${yaw},${pitch},${st});'ok'`); await sleep(1100); await shot(name);
}
await ev(`window.__kasbah.set(0,8.5,0,0,3);document.getElementById('torchBtn').click();'off'`);
await sleep(900); await shot('torch-off');
console.log('ERRORS:',JSON.stringify(errors.slice(0,6)));
ws.close(); chrome.kill();
