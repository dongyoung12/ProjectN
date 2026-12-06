import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
const out='WebProto/arena/assets/realistic',baseline='.utmp/RealisticCharacters/flinch-baseline';
const roster=JSON.parse(await fs.readFile('Tools/RealisticCharacters/roster.json','utf8'));
const assert=(ok,m)=>{if(!ok)throw Error(m)},hash=data=>createHash('sha256').update(data).digest('hex');
function parse(bytes){
 const size=bytes.readUInt32LE(12),g=JSON.parse(bytes.toString('utf8',20,20+size)),bin=bytes.subarray(28+size);
 function accessor(i){const a=g.accessors[i],v=g.bufferViews[a.bufferView],components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type],size={5121:1,5123:2,5125:4,5126:4}[a.componentType],stride=v.byteStride||size*components,start=(v.byteOffset||0)+(a.byteOffset||0);return {type:a.type,componentType:a.componentType,normalized:!!a.normalized,count:a.count,bytes:Buffer.concat(Array.from({length:a.count},(_,j)=>bin.subarray(start+j*stride,start+j*stride+size*components))).toString('base64')};}
 function tracks(animation){return animation.channels.map(c=>{const s=animation.samplers[c.sampler];return {node:g.nodes[c.target.node].name,path:c.target.path,interpolation:s.interpolation||'LINEAR',times:accessor(s.input),values:accessor(s.output)}}).sort((a,b)=>(a.node+a.path).localeCompare(b.node+b.path));}
 const geometry=g.meshes.map(m=>({name:m.name,primitives:m.primitives.map(p=>({indices:accessor(p.indices),attributes:Object.fromEntries(Object.entries(p.attributes).map(([k,v])=>[k,accessor(v)]))}))}));
 return {g,tracks,hash:hash(bytes),geometryHash:hash(JSON.stringify(geometry)),bindHash:hash(JSON.stringify(accessor(g.skins[0].inverseBindMatrices)))};
}
const results=[];
for(const {id} of roster){
 const old=parse(await fs.readFile(`${baseline}/${id}.glb`)),now=parse(await fs.readFile(`${out}/${id}.glb`));
 if(process.argv.includes('--available')&&!now.g.animations.some(a=>a.name==='Realistic_Hit_Flinch'))continue;
 assert(now.g.animations.length===19,id+': expected19');
 assert(old.geometryHash===now.geometryHash&&old.bindHash===now.bindHash,id+': geometry/skin bind changed');
 const clips=[];
 for(const a of old.g.animations){const b=now.g.animations.find(b=>a.name===b.name);assert(b,id+': lost '+a.name);const before=old.tracks(a),after=now.tracks(b);let excluded=[];
  const repair=['lancer','reaper'].includes(id)&&a.name==='Realistic_Sword_Attack';
  const keep=t=>!repair||!['upperarm_r','lowerarm_r','hand_r','upperarm_l','lowerarm_l','hand_l'].includes(t.node);
  let maxNumericalExportDrift=0;
  for(const t of before.filter(keep)){const u=after.find(u=>u.node===t.node&&u.path===t.path);assert(u,id+': missing protected track');if(hash(JSON.stringify(t))===hash(JSON.stringify(u)))continue;
   // Baking a changed parent can alter constant child decomposition by <1um.
   assert(repair&&/^(index|middle|ring|pinky|thumb)_/.test(t.node)&&hash(JSON.stringify(t.times))===hash(JSON.stringify(u.times))&&t.values.count===u.values.count,id+': protected animation changed '+a.name+'/'+t.node+'/'+t.path);
   const x=Buffer.from(t.values.bytes,'base64'),y=Buffer.from(u.values.bytes,'base64');assert(x.length===y.length&&t.values.componentType===5126,'float track contract');
   for(let i=0;i<x.length;i+=4)maxNumericalExportDrift=Math.max(maxNumericalExportDrift,Math.abs(x.readFloatLE(i)-y.readFloatLE(i)));assert(maxNumericalExportDrift<1e-6,id+': finger decomposition drift');
  }
  if(repair)excluded=['upperarm_r','lowerarm_r','hand_r','upperarm_l','lowerarm_l','hand_l'];
  clips.push({name:a.name,protectedTracksUnchanged:true,maxNumericalExportDrift,changedNodesAllowed:excluded});
 }
 assert(now.g.skins[0].joints.length===53,id+': bones');
 const flinch=now.g.animations.find(a=>a.name==='Realistic_Hit_Flinch'),fingerprint=hash(JSON.stringify(now.tracks(flinch)));
 results.push({id,sha256:now.hash,baselineSha256:old.hash,existingClips:clips,flinchFingerprint:fingerprint});
}
assert(new Set(results.map(r=>r.flinchFingerprint)).size===results.length,'Character clips must differ');
const report={status:'PASS',count:results.length,scope:'canonical exported animation accessor bytes: all18 existing clips identical except six arm nodes in lancer/reaper Sword_Attack, whose constant finger descendants allow <1e-6 float decomposition roundoff;53 joints; geometry and bind identical; distinct new flinch clips',results};
await fs.writeFile('PlaytestLogs/arena-flinch-preservation-2026-12-06.json',JSON.stringify(report,null,2));console.log(JSON.stringify({status:'PASS',count:results.length}));
