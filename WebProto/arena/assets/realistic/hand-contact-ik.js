// Art-rig contact adapter. Call after the animation mixer, before rendering.
// No gameplay state, damage, timing, root translation or limb lengths change.
import * as THREE from 'three';
const cache=new WeakMap(),vectors=[],quaternions=[],matrices=[];let scratch=false,vi=0,qi=0,mi=0;
const V=()=>scratch?(vectors[vi]??=new THREE.Vector3(),vectors[vi++].set(0,0,0)):new THREE.Vector3();
const Q=()=>scratch?(quaternions[qi]??=new THREE.Quaternion(),quaternions[qi++].identity()):new THREE.Quaternion();
const M=()=>scratch?(matrices[mi]??=new THREE.Matrix4(),matrices[mi++].identity()):new THREE.Matrix4();
const C=value=>value.isVector3?V().copy(value):value.isQuaternion?Q().copy(value):value.clone();
const CONTACT=new Set(['Idle_Loop','Sword_Idle','Sword_Attack','Pistol_Aim_Neutral','Pistol_Shoot','Pistol_Reload','Walk_Loop','Jog_Fwd_Loop','Sprint_Loop','Hit_Flinch']);
const CARRY=new Set(['Idle_Loop','Sword_Idle','Walk_Loop','Jog_Fwd_Loop','Sprint_Loop']);
const Y=new THREE.Vector3(0,1,0),EPS=1e-7;
const pos=o=>V().setFromMatrixPosition(o.matrixWorld);
const quat=o=>o.getWorldQuaternion(Q());
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function frame(skeleton,side){
 const hi=skeleton.bones.findIndex(b=>b.name==='hand_'+side),inverse=skeleton.boneInverses[hi];
 function point(name){const i=skeleton.bones.findIndex(b=>b.name===name);return V().setFromMatrixPosition(skeleton.boneInverses[i].clone().invert()).applyMatrix4(inverse);}
 const k=['index','middle','ring','pinky'].map(n=>point(n+'_01_'+side));
 let across=k[0].clone().sub(k[3]).normalize();const middle=k.reduce((a,b)=>a.add(b),V()).multiplyScalar(.25);
 const along=C(middle).addScaledVector(across,-middle.dot(across)).normalize();let normal=C(across).cross(along).normalize();
 if(normal.dot(point('thumb_03_'+side).sub(middle))<0){normal.negate();across.negate();}
 const basis=M().makeBasis(across,along,normal);
 return {across,along,normal,inverse:Q().setFromRotationMatrix(basis).invert()};
}
function natural(f,axis,forearm,barrel){
 let across,along;
 if(barrel){along=C(axis);across=C(forearm).addScaledVector(along,-forearm.dot(along));if(across.lengthSq()<EPS)across.set(1,0,0).cross(along);across.normalize();}
 else{across=C(axis);along=C(forearm).addScaledVector(across,-forearm.dot(across));if(along.lengthSq()<EPS)along.set(0,1,0).cross(across);along.normalize();}
 const normal=C(across).cross(along).normalize();
 return Q().setFromRotationMatrix(M().makeBasis(across,along,normal)).multiply(f.inverse);
}
function safeWrist(rotation,axis,f,forearm,barrel){
 const bend=q=>THREE.MathUtils.radToDeg(C(Y).applyQuaternion(q).angleTo(forearm));
 if(bend(rotation)<=115)return rotation;
 const candidate=natural(f,axis,forearm,barrel);if(bend(candidate)>115)return candidate;
 let lo=0,hi=1;for(let i=0;i<16;i++){const mid=(lo+hi)*.5;if(bend(C(rotation).slerp(candidate,mid))>115)lo=mid;else hi=mid;}
 return C(rotation).slerp(candidate,hi);
}
function lens(wanted,c1,c2,a,b){
 let point=C(wanted);
 if(point.distanceToSquared(c1)<=a*a&&point.distanceToSquared(c2)<=b*b)return point;
 for(let i=0;i<32;i++)for(const [center,radius] of [[c1,a],[c2,b]]){const d=C(point).sub(center);if(d.length()>radius)point.copy(center).addScaledVector(d.normalize(),radius);}
 if(point.distanceTo(c1)<=a+1e-6&&point.distanceTo(c2)<=b+1e-6)return point;
 const axis=C(c2).sub(c1),d=axis.length();axis.normalize();
 if(d<Math.abs(a-b)){const center=a<b?c1:c2,r=Math.min(a,b),delta=C(wanted).sub(center);const length=delta.length();return C(center).addScaledVector(delta.normalize(),Math.min(r,length));}
 if(d>=a+b)return C(c1).lerp(c2,a/(a+b));
 const x=(a*a-b*b+d*d)/(2*d),center=C(c1).addScaledVector(axis,x),radius=Math.sqrt(Math.max(0,a*a-x*x));
 const radial=C(wanted).sub(center);radial.addScaledVector(axis,-radial.dot(axis));if(radial.lengthSq()<EPS)radial.set(0,1,0).cross(axis);
 return center.addScaledVector(radial.normalize(),radius);
}
function elbow(arm,wrist,handRotation,previous,dt){
 const direction=C(wrist).sub(arm.s),distance=clamp(direction.length(),Math.abs(arm.a-arm.b)+1e-6,arm.a+arm.b-1e-6);direction.normalize();
 let plane=C(arm.e).sub(arm.s);plane.addScaledVector(direction,-plane.dot(direction));
 if(plane.lengthSq()<EPS)plane=C(Y).cross(direction);plane.normalize();
 if(previous){const transported=C(previous.plane).applyQuaternion(Q().setFromUnitVectors(previous.direction,direction));transported.addScaledVector(direction,-transported.dot(direction)).normalize();const angle=Math.atan2(direction.dot(C(transported).cross(plane)),clamp(transported.dot(plane),-1,1)),limit=THREE.MathUtils.degToRad(480*dt);plane=transported.applyQuaternion(Q().setFromAxisAngle(direction,clamp(angle,-limit,limit)));}
 const x=(distance*distance+arm.a*arm.a-arm.b*arm.b)/(2*distance),radius=Math.sqrt(Math.max(0,arm.a*arm.a-x*x)),center=C(arm.s).addScaledVector(direction,x),actual=C(arm.s).addScaledVector(direction,distance),handY=C(Y).applyQuaternion(handRotation);
 const bend=p=>THREE.MathUtils.radToDeg(C(actual).sub(C(center).addScaledVector(p,radius)).normalize().angleTo(handY));
 if(bend(plane)>115){const ideal=C(handY).negate().addScaledVector(direction,handY.dot(direction));if(ideal.lengthSq()>EPS){ideal.normalize();const angle=Math.atan2(direction.dot(C(plane).cross(ideal)),clamp(plane.dot(ideal),-1,1));if(bend(ideal)<=115){let lo=0,hi=1;for(let i=0;i<14;i++){const mid=(lo+hi)*.5,p=C(plane).applyQuaternion(Q().setFromAxisAngle(direction,angle*mid));if(bend(p)>115)lo=mid;else hi=mid;}plane.applyQuaternion(Q().setFromAxisAngle(direction,angle*hi));}else plane=ideal;}}
 return {point:center.addScaledVector(plane,radius),direction,plane};
}
function state(root,id){
 let s=cache.get(root);if(s)return s;
 const support=root.getObjectByName('Grip_support'),palm=root.getObjectByName('Grip_supportPalm'),primary=root.getObjectByName('Grip_primary');
 if(!support||!palm||!primary)return null;
 let skeleton;root.traverse(o=>{if(o.isSkinnedMesh&&!skeleton)skeleton=o.skeleton;});
 s={support,palm,primary,ranged:['hunter','gunner','archer'].includes(id),frames:{r:frame(skeleton,'r'),l:frame(skeleton,'l')},arms:{},previous:{}};
 for(const side of ['r','l']){
  const refs={upper:root.getObjectByName('upperarm_'+side),lower:root.getObjectByName('lowerarm_'+side),hand:root.getObjectByName('hand_'+side)};
  const bind=(name)=>{const i=skeleton.bones.findIndex(b=>b.name===name);return skeleton.boneInverses[i].clone().invert();};
  const ub=bind('upperarm_'+side),lb=bind('lowerarm_'+side),hb=bind('hand_'+side),sp=V().setFromMatrixPosition(ub),ep=V().setFromMatrixPosition(lb),wp=V().setFromMatrixPosition(hb),hinge=C(ep).sub(sp).cross(C(wp).sub(ep)).normalize();
  function basisInverse(matrix,direction){const q=Q(),scale=V();matrix.decompose(V(),q,scale);const y=C(direction).normalize().applyQuaternion(C(q).invert()),x=C(hinge).applyQuaternion(C(q).invert()).normalize(),z=C(x).cross(y).normalize();return Q().setFromRotationMatrix(M().makeBasis(x,y,z)).invert();}
  refs.upperBasisInverse=basisInverse(ub,C(ep).sub(sp));refs.lowerBasisInverse=basisInverse(lb,C(wp).sub(ep));s.arms[side]=refs;
  refs.carry={};for(const suffix of ['Wrist','X','Y','Elbow'])refs.carry[suffix]=root.getObjectByName('Grip_carry_'+side+'_'+suffix);
 }
 cache.set(root,s);return s;
}
// Restore before the next mixer update: Three can skip writing unchanged tracks.
export function restoreHandContact(root){const s=cache.get(root);if(s?.written){for(const side of ['r','l'])for(const name of ['upper','lower','hand'])s.arms[side][name].quaternion.copy(s.input[side][name]);s.written=false;}}
export function resetHandContact(root){restoreHandContact(root);const s=cache.get(root);if(s){s.previous={};s.clip=null;s.bodyQ=null;}}
export function applyHandContact(root,{id,clip,contactWeight,carryWeight,delta=1/60}={}){
 scratch=false;clip=clip?.replace(/^Realistic_/,'');const s=state(root,id);if(!s)return null;
 const weight=value=>Number.isFinite(value)?clamp(value,0,1):0;
 const contact=contactWeight===undefined?(CONTACT.has(clip)?1:0):weight(contactWeight),carry=carryWeight===undefined?(CARRY.has(clip)?1:0):weight(carryWeight);
 if(contact===0){resetHandContact(root);return null;}s.clip=clip;
 if(!s.input){s.input={};for(const side of ['r','l']){s.input[side]={};for(const name of ['upper','lower','hand'])s.input[side][name]=new THREE.Quaternion();}}
 for(const side of ['r','l'])for(const name of ['upper','lower','hand'])s.input[side][name].copy(s.arms[side][name].quaternion);
 scratch=true;vi=0;qi=0;mi=0;
 root.updateMatrixWorld(true);const arms={},bodyQ=quat(root.getObjectByName('spine_03'));
 if(s.bodyQ){const change=C(bodyQ).multiply(C(s.bodyQ).invert());for(const p of Object.values(s.previous)){p.direction.applyQuaternion(change);p.plane.applyQuaternion(change);}}if(s.bodyQ)s.bodyQ.copy(bodyQ);else s.bodyQ=bodyQ.clone();
 for(const side of ['r','l']){const refs=s.arms[side],a={...refs,s:pos(refs.upper),e:pos(refs.lower),w:pos(refs.hand),uq:quat(refs.upper),lq:quat(refs.lower),hq:quat(refs.hand),parentQ:quat(refs.upper.parent)};a.a=a.s.distanceTo(a.e);a.b=a.e.distanceTo(a.w);arms[side]=a;}
 let primary=pos(s.primary);const originalPrimary=C(primary),target=pos(s.support),palm=pos(s.palm),before=target.distanceTo(palm);
 const pr=C(primary).sub(arms.r.w).applyQuaternion(C(arms.r.hq).invert()),tr=C(target).sub(arms.r.w).applyQuaternion(C(arms.r.hq).invert()),pl=C(palm).sub(arms.l.w).applyQuaternion(C(arms.l.hq).invert());
 let rr=C(arms.r.hq),lr=C(arms.l.hq);
 if(carry>0&&s.arms.r.carry.Wrist&&s.arms.l.carry.Wrist){
  for(const side of ['r','l']){const c=s.arms[side].carry,w=pos(c.Wrist),x=pos(c.X).sub(w).normalize(),y=pos(c.Y).sub(w).normalize(),z=C(x).cross(y).normalize();const q=Q().setFromRotationMatrix(M().makeBasis(x,y,z));if(side==='r'){rr.slerp(q,carry);primary.lerp(C(w).add(C(pr).applyQuaternion(q)),carry);}else lr.slerp(q,carry);arms[side].e.lerp(pos(c.Elbow),carry);}
 }
 const axis=C(tr).sub(pr).applyQuaternion(rr).normalize(),preferred=(s.ranged?s.frames.r.along:s.frames.r.across).clone().applyQuaternion(rr);if(axis.dot(preferred)<0)axis.negate();
 const leftAxis=C(s.frames.l.across).applyQuaternion(lr),forearms={r:C(arms.r.w).sub(arms.r.e).normalize(),l:C(arms.l.w).sub(arms.l.e).normalize()};
 let wr,wl,er,el;
 for(let i=0;i<10;i++){
  rr=safeWrist(rr,axis,s.frames.r,forearms.r,s.ranged);lr=safeWrist(lr,leftAxis,s.frames.l,forearms.l,false);
  const difference=C(tr).applyQuaternion(rr).sub(C(pl).applyQuaternion(lr));
  wr=lens(C(primary).sub(C(pr).applyQuaternion(rr)),arms.r.s,C(arms.l.s).sub(difference),arms.r.a+arms.r.b-1e-6,arms.l.a+arms.l.b-1e-6);wl=C(wr).add(difference);
  er=elbow(arms.r,wr,rr,s.previous.r,delta);el=elbow(arms.l,wl,lr,s.previous.l,delta);
  forearms.r=C(wr).sub(er.point).normalize();forearms.l=C(wl).sub(el.point).normalize();
 }
 for(const [side,wrist,e,rotation] of [['r',wr,er,rr],['l',wl,el,lr]]){
  const a=arms[side],hinge=C(e.plane).cross(e.direction).normalize(),upperDirection=C(e.point).sub(a.s).normalize(),lowerDirection=C(wrist).sub(e.point).normalize(),uq=Q().setFromRotationMatrix(M().makeBasis(hinge,upperDirection,C(hinge).cross(upperDirection).normalize())).multiply(a.upperBasisInverse),lq=Q().setFromRotationMatrix(M().makeBasis(hinge,lowerDirection,C(hinge).cross(lowerDirection).normalize())).multiply(a.lowerBasisInverse);
  a.upper.quaternion.slerp(C(a.parentQ).invert().multiply(uq),contact);a.lower.quaternion.slerp(C(uq).invert().multiply(lq),contact);a.hand.quaternion.slerp(C(lq).invert().multiply(rotation),contact);
  const previous=s.previous[side];if(previous){previous.direction.copy(e.direction);previous.plane.copy(e.plane);}else s.previous[side]={direction:e.direction.clone(),plane:e.plane.clone()};
 }
 root.updateMatrixWorld(true);
 s.written=true;const result={beforeM:before,afterM:pos(s.support).distanceTo(pos(s.palm)),primaryShiftM:pos(s.primary).distanceTo(originalPrimary),contactWeight:contact,carryWeight:carry};scratch=false;return result;
}
