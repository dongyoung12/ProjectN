import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
const root=path.resolve('WebProto/arena/assets/realistic');
const read=async p=>JSON.parse(await fs.readFile(p,'utf8'));
const manifest=await read(path.join(root,'manifest.json'));
const three=await read('PlaytestLogs/arena-grips-three-2026-12-06.json');
const structure=await read('PlaytestLogs/arena-realistic-static-2026-12-06.json');
const webgl=await read('PlaytestLogs/arena-realistic-webgl-2026-12-06.json');
const adapterSha256=createHash('sha256').update(await fs.readFile(path.join(root,'hand-contact-ik.js'))).digest('hex');
function assert(ok,message){if(!ok)throw Error(message)}
assert(manifest.characters.length===20&&three.status==='PASS'&&three.count===20,'20 runtime grip checks required');
assert(structure.status==='PASS'&&structure.count===20,'20 static checks required');
assert(webgl.status==='PASS'&&webgl.characters===20&&webgl.errors.length===0,'Fresh WebGL lifetime checks required');
let previousApplication;try{previousApplication=(await read('PlaytestLogs/arena-grips-summary-2026-12-06.json')).runtimeApplication;}catch{}
const rows=[];
for(const row of manifest.characters){
 const file=path.join(root,row.id+'.glb'),bytes=await fs.readFile(file),sha=createHash('sha256').update(bytes).digest('hex');
 assert(sha===row.sha256,row.id+': stale manifest');
 const check=three.results.find(r=>r.id===row.id);assert(check?.assetSha256===sha,row.id+': stale runtime QA');
 if(row.grip?.twoHand)assert(check.weightedApi?.status==='PASS',row.id+': weighted API checks required');
 assert(webgl.results.find(r=>r.id===row.id)?.sourceHash===sha,row.id+': stale resource QA');
 assert(row.grip?.clips.length===18,row.id+': missing grip data');
 for(const view of ['front','back'])assert((await fs.stat(path.join(root,'previews',row.id+'-'+view+'.png'))).size>10000,row.id+': missing render');
 assert((await fs.stat(path.resolve('.utmp/RealisticCharacters',row.id+'.blend'))).size>10000,row.id+': missing editable source');
 row.stage='hand_grip_resources_verified_pending_Claude_game_QA';
 row.grip.validation={status:'PASS',runtime:'three.js 0.170.0',maxKeyM:check.worstKeyM,maxBetweenKeysM:check.worstHalfM,
   maxWristDegrees:Math.max(...check.clips.flatMap(c=>Object.values(c.maxWristDegrees))),
   rawMaxKeyM:Math.max(...check.clips.map(c=>c.rawMaxKeyM)),rawMaxBetweenKeysM:Math.max(...check.clips.map(c=>c.rawMaxHalfM)),
   maxPrimaryIKShiftM:Math.max(...check.clips.map(c=>c.maxPrimaryIKShiftM)),requiresArtAdapter:!!row.grip.twoHand,adapterSha256,
   weightedApi:check.weightedApi,
   maxBendPlaneStepDegrees:Math.max(...check.clips.map(c=>c.maxBendPlaneStepDegrees))};
 await fs.writeFile(path.join(root,row.id+'-report.json'),JSON.stringify(row,null,2));
 rows.push({id:row.id,sha256:sha,bytes:bytes.length,triangles:row.triangles,frameRate:row.grip.frameRate,
  twoHand:row.grip.twoHand,attachmentVertices:row.grip.attachments.reduce((n,a)=>n+a.rigidVertices,0),...row.grip.validation});
}
manifest.deliveryStatus='weapon_grip_resources_verified_pending_Claude_runtime_and_publication';
manifest.gripRevisionDate='2026-12-06';await fs.writeFile(path.join(root,'manifest.json'),JSON.stringify(manifest,null,2));
const report={date:'2026-12-06',status:'PASS',scope:'20 delivered GLBs PLUS mandatory hand-contact-ik.js art adapter, 360 clips, skin/rig/socket/live hand contact/wrist/bend-plane and independent WebGL lifetime; gameplay mixing and publication are Claude responsibilities',
 count:20,clipCount:360,totalMiB:rows.reduce((n,r)=>n+r.bytes,0)/1048576,
 worstKeyM:Math.max(...rows.map(r=>r.maxKeyM)),worstBetweenKeysM:Math.max(...rows.map(r=>r.maxBetweenKeysM)),
 rawWorstBetweenKeysM:Math.max(...rows.map(r=>r.rawMaxBetweenKeysM)),adapterSha256,
 wristGateDegrees:125,bendPlaneFlipGateDegrees:60,
 runtimeApplication:previousApplication??{requestedToClaude:false,acknowledged:false,applied:false},
 limitations:['Bare GLBs can lose contact between baked keys: art adapter is mandatory even without game crossfades','Game animation crossfades/layers require Claude contact IK validation','Pistol clips remain bow/bomb visual substitutes','Shield Roll floor penetration and extreme garment/equipment intersections remain follow-up triage findings, not full surface-collision signoff'],results:rows};
await fs.writeFile('PlaytestLogs/arena-grips-summary-2026-12-06.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({status:report.status,count:20,totalMiB:report.totalMiB,key:report.worstKeyM,betweenKeys:report.worstBetweenKeysM}));
