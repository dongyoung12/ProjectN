import fs from 'node:fs/promises';import{createHash}from'node:crypto';
const dir='WebProto/arena/assets/realistic',read=async p=>JSON.parse(await fs.readFile(p,'utf8')),assert=(ok,m)=>{if(!ok)throw Error(m)},sha=b=>createHash('sha256').update(b).digest('hex');
const manifest=await read(dir+'/manifest.json'),flinch=await read('PlaytestLogs/arena-flinch-three-2026-12-06.json'),grip=await read('PlaytestLogs/arena-grips-three-2026-12-06.json'),staticQA=await read('PlaytestLogs/arena-realistic-static-2026-12-06.json'),preservation=await read('PlaytestLogs/arena-flinch-preservation-2026-12-06.json'),webgl=await read('PlaytestLogs/arena-flinch-webgl-2026-12-06.json');
assert(manifest.characters.length===20&&[flinch,grip,staticQA,preservation].every(r=>r.status==='PASS'&&r.count===20),'All20 fresh checks required');
assert(webgl.status==='PASS'&&webgl.characters===20&&webgl.errors.length===0,'WebGL20 required');
const adapterSha256=sha(await fs.readFile(dir+'/hand-contact-ik.js')),rows=[],suspects=[];
for(const row of manifest.characters){
 const id=row.id,hash=sha(await fs.readFile(`${dir}/${id}.glb`)),f=flinch.results.find(r=>r.id===id),g=grip.results.find(r=>r.id===id),p=preservation.results.find(r=>r.id===id),w=webgl.results.find(r=>r.id===id);
 assert([row.sha256,f.sha256,g.assetSha256,p.sha256,w.sourceHash].every(h=>h===hash),id+': stale QA hash');
 assert(g.clips.length===19&&row.grip.clips.length===19&&w.clips===19,id+': 19 clip contract');
 assert(f.peakNormalized>=.30&&f.peakNormalized<=.34,id+': peak range');
 row.flinch.status='resources_verified_pending_Claude_game_application';row.flinch.validation={...f};row.stage='flinch19_resources_verified_pending_Claude_game_application';
 for(const scan of f.trajectoryScan)if(scan.raw.suspects.length||scan.ik.suspects.length)suspects.push({id,...scan});
 await fs.writeFile(`${dir}/${id}-report.json`,JSON.stringify(row,null,2));
 rows.push({id,sha256:hash,bytes:row.bytes,clipCount:19,flinch:f,attackRepair:row.attackSnapRepair||null});
}
manifest.flinchRevisionDate='2026-12-06';manifest.deliveryStatus='flinch19_resources_verified_pending_Claude_game_application';await fs.writeFile(dir+'/manifest.json',JSON.stringify(manifest,null,2));
let application;try{application=(await read('PlaytestLogs/arena-flinch-summary-2026-12-06.json')).application;}catch{}
const report={date:'2026-12-06',status:'PASS',scope:'art resource verification:20 GLBs with19 clips, endpoint/foot/contact/recoil/weights/rig/geometry/bind/old animation preservation; repaired Sword_Attack raw/IK at240 and60Hz; standalone WebGL lifetime. Game full-layer mixing/recovery/PvP/publication remain Claude responsibilities',count:20,clipCount:380,totalMiB:rows.reduce((n,r)=>n+r.bytes,0)/1048576,adapterSha256,
 peakRange:[Math.min(...rows.map(r=>r.flinch.peakNormalized)),Math.max(...rows.map(r=>r.flinch.peakNormalized))],maxFootDriftM:Math.max(...rows.map(r=>r.flinch.footDriftM)),maxFlinchContactM:Math.max(...rows.map(r=>r.flinch.maxContactM)),trajectoryScan:{characters:7,clips:63,criterion:'at240Hz step>1cm and >5x neighboring +/-5-step median; triage only, no blanket motion continuity signoff',suspects},
 application:application??{requested:false,acknowledged:false,applied:false,published:false},limitations:['Game recovery .25-.4s foot masking requires Claude verification','Pistol_Reload triage candidates in breaker/reaper/lancer remain unchanged pending Claude scope/use review','Existing shield Roll floor and long-weapon/body intersections remain separate follow-ups','Full release art, anatomy and all surface collisions not approved'],results:rows};
await fs.writeFile('PlaytestLogs/arena-flinch-summary-2026-12-06.json',JSON.stringify(report,null,2));console.log(JSON.stringify({status:'PASS',count:20,clipCount:380,MiB:report.totalMiB,peaks:report.peakRange,trajectoryTriage:suspects.length}));
