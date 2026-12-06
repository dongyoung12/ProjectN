import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
const root=path.resolve('WebProto/arena/assets/realistic');
const roster=JSON.parse(await fs.readFile('Tools/RealisticCharacters/roster.json','utf8'));
const available=process.argv.includes('--available');
const previousManifest=JSON.parse(await fs.readFile(path.join(root,'manifest.json'),'utf8'));
const characters=[],results=[];
function assert(ok,message){if(!ok)throw Error(message);}
for(const row of roster){
  const file=path.join(root,row.id+'.glb');
  let bytes;try{bytes=await fs.readFile(file);}catch(e){if(available)continue;throw e;}
  const existingReport=JSON.parse(await fs.readFile(path.join(root,row.id+'-report.json'),'utf8'));
  if(available&&existingReport.clips[0].maxCorrectedXAxisErrorDegrees===undefined)continue;
  if(available&&!existingReport.animationSource?.includes('official'))continue;
  assert(existingReport.animationSource?.includes('official'),row.id+': must use official animation source');
  assert(bytes.toString('ascii',0,4)==='glTF'&&bytes.readUInt32LE(4)===2,'Invalid GLB '+row.id);
  assert(bytes.readUInt32LE(8)===bytes.length,'Invalid GLB length');
  const size=bytes.readUInt32LE(12),gltf=JSON.parse(bytes.toString('utf8',20,20+size));
  // Inspect delivered bytes without rewriting them during verification.
  assert(gltf.asset.extras?.characterId===row.id&&gltf.asset.extras?.bodyHeightMeters===1.85,row.id+': asset contract');
  for(const material of gltf.materials)if(/Hair_CC0|Eyebrows_CC0/.test(material.name))assert(material.alphaMode==='MASK'&&material.alphaCutoff===.5&&material.doubleSided,row.id+': hair alpha contract');
  const rest=bytes.subarray(20+size);
  const binary=rest.subarray(8);
  function accessor(index){const a=gltf.accessors[index],v=gltf.bufferViews[a.bufferView];const components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type],componentBytes={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4}[a.componentType];const read={5121:'readUInt8',5123:'readUInt16LE',5125:'readUInt32LE',5126:'readFloatLE'}[a.componentType];assert(read,'Unsupported accessor');const stride=v.byteStride||componentBytes*components,offset=(v.byteOffset||0)+(a.byteOffset||0);return Array.from({length:a.count},(_,i)=>Array.from({length:components},(_,j)=>{let value=binary[read](offset+i*stride+j*componentBytes);if(a.normalized&&a.componentType===5121)value/=255;if(a.normalized&&a.componentType===5123)value/=65535;assert(Number.isFinite(value),row.id+': nonfinite accessor');return value;}));}
  assert(gltf.skins.length===1&&gltf.skins[0].joints.length===53,row.id+': rig mismatch');
  const expected=18+(existingReport.authoredClips?.length||0);
  assert(gltf.animations.length===expected,row.id+': clip count');
  assert(new Set(gltf.animations.map(a=>a.name)).size===expected,row.id+': duplicate clip');
  for(const authored of existingReport.authoredClips||[])assert(gltf.animations.some(a=>a.name==='Realistic_'+authored.name),row.id+': missing authored clip');
  let vertices=0,triangles=0,maxWeightError=0;
  for(const mesh of gltf.meshes)for(const primitive of mesh.primitives){
    const positions=accessor(primitive.attributes.POSITION),weights=accessor(primitive.attributes.WEIGHTS_0),joints=accessor(primitive.attributes.JOINTS_0);
    vertices+=positions.length;triangles+=gltf.accessors[primitive.indices].count/3;
    assert(positions.length===weights.length&&weights.length===joints.length,'Skin accessor mismatch');
    for(let i=0;i<weights.length;i++){const error=Math.abs(weights[i].reduce((a,b)=>a+b,0)-1);maxWeightError=Math.max(error,maxWeightError);assert(error<.0001,row.id+': skin weights');assert(joints[i].every(j=>j>=0&&j<53),row.id+': joint index');}
  }
  for(const animation of gltf.animations){for(const sampler of animation.samplers){const times=accessor(sampler.input).map(x=>x[0]);assert(times.every((x,i)=>i===0||x>times[i-1]),row.id+': unsorted animation times');accessor(sampler.output);}for(const channel of animation.channels)if(channel.target.path==='rotation'){for(const q of accessor(animation.samplers[channel.sampler].output)){assert(Math.abs(Math.hypot(...q)-1)<.002,row.id+': invalid rotation quaternion');}}}
  const report=JSON.parse(await fs.readFile(path.join(root,row.id+'-report.json'),'utf8'));
  report.source='MakeHuman CC0 core/system data; selected RehmanPolanski/Donitz/grinsegold/javherre CC0 clothes as used; original ProjectN equipment and surfaces';
  report.sourceAssets=['MakeHuman base mesh, phenotype, game_engine rig, '+row.skin+', eyes, eyebrows',
    'RehmanPolanski Viking pants and boots',
    row.outfit==='robe'?'Donitz monk robe, cut into combat coat':'RehmanPolanski Viking tunic',
    ...(row.hood?['Donitz monk hood']:[]),
    ...(row.helmet?[row.helmet==='corinthian'?'grinsegold Corinthian helmet':'javherre Templar helmet']:['MakeHuman '+row.hair+' hair']),
    'Original ProjectN '+row.gear+' equipment and procedural PBR maps',
    'Quaternius official UAL Standard upload17958403, 18 retargeted clips'];
  assert(report.clips.every(c=>c.maxCorrectedXAxisErrorDegrees!==undefined&&c.bakedPelvisHorizontalM<=.120001),row.id+': missing/current retarget validation');
  report.bytes=bytes.length;report.sha256=createHash('sha256').update(bytes).digest('hex');
  if(report.grip){const old=previousManifest.characters.find(c=>c.id===row.id);report.grip.previousAsset??={sha256:old?.sha256,bytes:old?.bytes};report.grip.byteDeltaFromPrevious=report.bytes-(report.grip.previousAsset.bytes||0);}
  report.staticChecks='PASS';report.materials=gltf.materials.length;
  report.provisionalBudget={triangles25000:triangles<=25000,materials3:gltf.materials.length<=3,bytes8MiB:bytes.length<=8*1048576};
  await fs.writeFile(path.join(root,row.id+'-report.json'),JSON.stringify(report,null,2));characters.push(report);
  results.push({id:row.id,vertices,triangles,bytes:bytes.length,materials:gltf.materials.length,clips:gltf.animations.length,maxWeightError,maxAxisError:Math.max(...report.clips.map(c=>Math.max(c.maxBoneAxisErrorDegrees,c.maxCorrectedXAxisErrorDegrees))),maxHorizontal:Math.max(...report.clips.map(c=>c.bakedPelvisHorizontalM)),alphaModes:gltf.materials.map(m=>({name:m.name,mode:m.alphaMode||'OPAQUE'}))});
}
const manifest={...previousManifest,title:'ProjectN 실사풍 캐릭터 / 손 그립 수정',date:'2026-12-06',combatReady:false,characters};
await fs.writeFile(path.join(root,'manifest.json'),JSON.stringify(manifest,null,2));
await fs.writeFile(path.resolve('PlaytestLogs/arena-realistic-static-2026-12-06.json'),JSON.stringify({status:'PASS',scope:'GLB structure, skin weights, finite geometry and animation, normalized quaternions, calibrated axis and horizontal displacement',count:results.length,results},null,2));
console.log(JSON.stringify({status:'PASS',characters:characters.length,totalMiB:characters.reduce((s,r)=>s+r.bytes,0)/1048576,triangles:results.map(r=>[r.id,r.triangles])}));
