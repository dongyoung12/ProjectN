"""Repair discontinuous arm goals only in lancer/reaper Sword_Attack."""
import bpy,json,math,sys,runpy,hashlib
import numpy as np
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(Path(__file__).parent))
solve_factory=runpy.run_path(str(Path(__file__).with_name('contact-authoring.py')))['make_contact']
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE');identifier=rig.name.removesuffix('_rig')
assert identifier in ['lancer','reaper']
path=ROOT/'WebProto/arena/assets/realistic'/f'{identifier}-report.json';report=json.loads(path.read_text(encoding='utf8'))
scene=bpy.context.scene;fps=scene.render.fps;action=bpy.data.actions['Realistic_Sword_Attack'];rig.animation_data.action=action;rig.animation_data.action_slot=action.slots[0]
names=[b+'_'+s for s in ['r','l'] for b in ['upperarm','lowerarm','hand']]
def fingerprint(a):
    return hashlib.sha256(repr([(c.data_path,c.array_index,[(tuple(k.co),k.interpolation) for k in c.keyframe_points]) for l in a.layers for s in l.strips for bag in s.channelbags for c in bag.fcurves]).encode()).hexdigest()
protected={a.name:fingerprint(a) for a in bpy.data.actions if a.name.startswith('Realistic_') and a!=action}
unrelated=[c for l in action.layers for s in l.strips for bag in s.channelbags for c in bag.fcurves if not any('"'+n+'"' in c.data_path for n in names)]
protected_attack=hashlib.sha256(repr([(c.data_path,c.array_index,[tuple(k.co) for k in c.keyframe_points]) for c in unrelated]).encode()).hexdigest()
poses=[];points=[];worlds=[];grip=Vector(next(a['handLocalGrip'] for a in report['grip']['attachments'] if a['label']=='primary'));shaft=Vector(next(a['handLocalAxis'] for a in report['grip']['attachments'] if a['label']=='primary'))
for f in range(round(action.frame_range[1])+1):
    scene.frame_set(f);bpy.context.view_layer.update();poses.append({p.name:(p.location.copy(),p.rotation_quaternion.copy(),p.scale.copy()) for p in rig.pose.bones});points.append(rig.pose.bones['hand_r'].matrix@grip)
    worlds.append(({n:rig.pose.bones[n].matrix.copy() for n in names},(rig.pose.bones['head'].head+rig.pose.bones['head'].tail)*.5))
steps=[(points[i]-points[i-1]).length*rig.scale.x for i in range(1,len(points))]
spikes=[i+1 for i,d in enumerate(steps) if d>.08]
assert spikes,'Expected diagnosed discontinuity'
sigma=fps*.04;radius=math.ceil(sigma*3);windows=round(fps*.14)
smoothed=[]
for f in range(len(points)):
    near=min(abs(f-j) for j in spikes)
    t=max(0,min(1,(windows-near)/(windows-radius*.45)));weight=t*t*(3-2*t)
    samples=[(math.exp(-.5*((j-f)/sigma)**2),points[j]) for j in range(max(0,f-radius),min(len(points),f+radius+1))]
    average=sum((p*w for w,p in samples),Vector())/sum(w for w,p in samples)
    smoothed.append(points[f].lerp(average,weight) if f not in [0,len(points)-1] else points[f].copy())
# Plan a continuous path OUTSIDE the head cylinder. Averaging two safe points
# can cut through the head; independently choosing nearest safe points can snap.
project=runpy.run_path(str(Path(__file__).with_name('contact-authoring.py')))['project_lens']
target=bpy.data.objects['Grip_support'].matrix_basis.translation+Vector((0,rig.data.bones['hand_r'].length,0))
palm=bpy.data.objects['Grip_supportPalm'].matrix_basis.translation+Vector((0,rig.data.bones['hand_l'].length,0))
lengths={s:sum(rig.data.bones[b+'_'+s].length for b in ['upperarm','lowerarm'])-.0002 for s in ['r','l']}
candidates=[];basis=None;previous_axis=None
for f,(pose,head) in enumerate(worlds):
    rr=pose['hand_r'].to_quaternion();lr=pose['hand_l'].to_quaternion();axis=(rr@shaft).normalized();delta=rr@target-lr@palm
    if basis is None:basis=axis.orthogonal().normalized()
    else:basis=previous_axis.rotation_difference(axis)@basis;basis-=axis*basis.dot(axis);basis.normalize()
    second=axis.cross(basis).normalized();previous_axis=axis.copy()
    def feasible(point):
        wrist=project(point-rr@grip,pose['upperarm_r'].translation,pose['upperarm_l'].translation-delta,lengths['r'],lengths['l'])
        point=wrist+rr@grip;v=point-head
        return point if (v-axis*v.dot(axis)).length*rig.scale.x>=.200-1e-6 else None
    options=[]
    for point in [points[f],smoothed[f]]:
        safe=feasible(point)
        if safe is not None:options.append(safe)
    along=(smoothed[f]-head).dot(axis)
    for i in range(48):
        radial=(basis*math.cos(i*math.tau/48)+second*math.sin(i*math.tau/48))*(.220/rig.scale.x)
        for extra in [-.18,-.09,0,.09,.18]:
            safe=feasible(head+axis*(along+extra/rig.scale.x)+radial)
            if safe is not None:options.append(safe)
    if f in [0,len(points)-1]:options=[points[f]]
    if not options:raise RuntimeError('No reachable head-safe candidate '+str(f))
    candidates.append(np.array([tuple(p) for p in options],dtype=np.float64))
cost=np.sum((candidates[0]-np.array(smoothed[0]))**2,axis=1);links=[]
for f in range(1,len(candidates)):
    a=candidates[f-1];b=candidates[f];distance=np.sum((a[:,None,:]-b[None,:,:])**2,axis=2)
    totals=cost[:,None]+distance*35;best=np.argmin(totals,axis=0);links.append(best)
    cost=totals[best,np.arange(len(b))]+np.sum((b-np.array(smoothed[f]))**2,axis=1)
choice=int(np.argmin(cost));path_indices=[choice]
for link in reversed(links):choice=int(link[choice]);path_indices.append(choice)
path_indices.reverse();smoothed=[Vector(candidates[f][choice]) for f,choice in enumerate(path_indices)]
solve=solve_factory(rig,identifier,report);previous={};state={};after=[];max_contact=0
minimum_clearance=100
for f,pose in enumerate(poses):
    scene.frame_set(f)
    for n,(loc,q,scale) in pose.items():p=rig.pose.bones[n];p.location=loc;p.rotation_quaternion=q;p.scale=scale
    bpy.context.view_layer.update();max_contact=max(max_contact,solve(smoothed[f],state,fps))
    for n in names:
        p=rig.pose.bones[n]
        if n in previous and previous[n].dot(p.rotation_quaternion)<0:p.rotation_quaternion.negate()
        previous[n]=p.rotation_quaternion.copy()
        for channel in ['location','rotation_quaternion','scale']:p.keyframe_insert(channel,frame=f)
    bpy.context.view_layer.update();after.append(rig.pose.bones['hand_r'].head.copy())
    axis=(rig.pose.bones['hand_r'].matrix.to_3x3()@shaft).normalized();v=(rig.pose.bones['head'].head+rig.pose.bones['head'].tail)*.5-(rig.pose.bones['hand_r'].matrix@grip)
    minimum_clearance=min(minimum_clearance,(v-axis*v.dot(axis)).length*rig.scale.x)
assert all(fingerprint(bpy.data.actions[n])==v for n,v in protected.items()),'Unrelated action changed'
assert hashlib.sha256(repr([(c.data_path,c.array_index,[tuple(k.co) for k in c.keyframe_points]) for c in unrelated]).encode()).hexdigest()==protected_attack,'Protected attack channel changed'
max_step=max((after[i]-after[i-1]).length*rig.scale.x for i in range(1,len(after)))
report['attackSnapRepair']={'clip':'Sword_Attack','detectedFrames':spikes,'beforePrimaryGripMaxStepM':max(steps),'afterHandMaxStepM':max_step,'sampleHz':fps,'maxContactErrorM':max_contact,'minimumHeadShaftLineClearanceM':minimum_clearance,'unrelatedActionsUnchanged':True,'protectedAttackChannelsUnchanged':True,'method':'global temporal path selection through reachable head-safe candidates, convex reach projection, unstretched 2-bone IK; original shaft directions and non-arm channels retained','cause':'baked arm goals discontinuous; distant-frontmost reach fallback and discrete head-clearance candidate changes are suspected contributors, not uniquely isolated'}
if max_step>.06:raise RuntimeError('Remaining arm snap '+str(max_step))
if minimum_clearance<.195:raise RuntimeError('Head clearance regressed '+str(minimum_clearance))
report['attackSnapRepair']['headLocalMidpoint']=[0,rig.data.bones['head'].length*.5,0]
path.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
rig.animation_data.action=bpy.data.actions['Realistic_Sword_Idle'];rig.animation_data.action_slot=rig.animation_data.action.slots[0];scene.frame_set(0)
bpy.context.preferences.filepaths.file_preview_type='NONE';bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'.utmp/RealisticCharacters'/f'{identifier}.blend'),compress=True)
runpy.run_path(str(Path(__file__).with_name('export-grips.py')),run_name='__main__')
print('ATTACK_SNAP_REPAIR',identifier,json.dumps(report['attackSnapRepair']))
