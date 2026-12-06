"""Keep two-handed equipment in a stable torso-relative locomotion carry.

Body/legs, attack actions, clip names/durations and weapon axes are untouched.
The free-arm walking swing is replaced only by an existing comfortable grip.
"""
import bpy,json,sys,runpy,math
from pathlib import Path
from mathutils import Vector
sys.path.insert(0,str(Path(__file__).resolve().parent))
from grips import solve_arm,reachable_wrist
ROOT=Path(__file__).resolve().parents[2];rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
identifier=rig.name.removesuffix('_rig');path=ROOT/'WebProto/arena/assets/realistic'/f'{identifier}-report.json'
report=json.loads(path.read_text(encoding='utf8'));scale=rig.scale.x;fps=report['grip']['frameRate']
assert report['grip']['twoHand']
primary=Vector(next(a['handLocalGrip'] for a in report['grip']['attachments'] if a['label']=='primary'))
target=bpy.data.objects['Grip_support'].matrix_basis.translation+Vector((0,rig.data.bones['hand_r'].length,0))
palm=bpy.data.objects['Grip_supportPalm'].matrix_basis.translation+Vector((0,rig.data.bones['hand_l'].length,0))
lengths={s:sum(rig.data.bones[b+'_'+s].length for b in ['upperarm','lowerarm'])-.0001 for s in ['r','l']}
base_clip='Idle_Loop' if identifier in ['hunter','gunner','archer'] else 'Sword_Idle'
action=bpy.data.actions['Realistic_'+base_clip];rig.animation_data.action=action;rig.animation_data.action_slot=action.slots[0]
candidates=[]
for fraction in [0,.125,.25,.375,.5,.625,.75,.875]:
 frame=round(action.frame_range[1]*fraction);bpy.context.scene.frame_set(frame);bpy.context.view_layer.update()
 torso=rig.pose.bones['spine_03'].matrix@rig.data.bones['spine_03'].matrix_local.inverted();inverse=torso.inverted();q=torso.to_quaternion()
 wrist={};extension={};rotations={};elbows={}
 for side in ['r','l']:
  upper=rig.pose.bones['upperarm_'+side];lower=rig.pose.bones['lowerarm_'+side];hand=rig.pose.bones['hand_'+side]
  wrist[side]=math.degrees((hand.tail-hand.head).angle(lower.tail-lower.head))
  extension[side]=(hand.head-upper.head).length/lengths[side]
  rotations[side]=q.inverted()@hand.matrix.to_quaternion();elbows[side]=inverse@lower.head
 point=inverse@(rig.pose.bones['hand_r'].matrix@primary)
 score=max(wrist.values())+400*max(0,max(extension.values())-.88)
 candidates.append((score,point,rotations,elbows,frame,wrist,extension))
_,base_point,base_rotations,base_elbows,base_frame,base_wrist,base_extension=min(candidates,key=lambda c:c[0])
report['grip']['carryPoseSource']={'clip':base_clip,'frame':base_frame,'seconds':base_frame/fps,'wristDegrees':base_wrist,'armExtensionRatio':base_extension}
for clip in ['Idle_Loop','Sword_Idle','Walk_Loop','Jog_Fwd_Loop','Sprint_Loop']:
 row=next(r for r in report['grip']['clips'] if r['name']==clip)
 action=bpy.data.actions['Realistic_'+clip];rig.animation_data.action=action;rig.animation_data.action_slot=action.slots[0]
 maximum=0;previous={};points=[]
 for frame in range(row['frames']):
  bpy.context.scene.frame_set(frame);bpy.context.view_layer.update()
  old=rig.pose.bones['hand_r'].head.copy();torso=rig.pose.bones['spine_03'].matrix@rig.data.bones['spine_03'].matrix_local.inverted();q=torso.to_quaternion()
  rr=q@base_rotations['r'];lr=q@base_rotations['l'];delta=rr@target-lr@palm
  wanted=torso@base_point-rr@primary
  wrist,_=reachable_wrist(wanted,rig.pose.bones['upperarm_r'].head.copy(),rig.pose.bones['upperarm_l'].head.copy()-delta,lengths['r'],lengths['l'],Vector((0,0,1)),-1e6)
  maximum=max(maximum,(wrist-old).length*scale)
  for side,position,rotation in [('r',wrist,rr),('l',wrist+delta,lr)]:
   error,elbow=solve_arm(rig,side,position,rotation,torso@base_elbows[side])
   if error*scale>.001:raise RuntimeError('Carry unreachable '+identifier+'/'+clip)
   for bone in ['upperarm','lowerarm','hand']:
    p=rig.pose.bones[bone+'_'+side]
    if p.name in previous and previous[p.name].dot(p.rotation_quaternion)<0:p.rotation_quaternion.negate()
    previous[p.name]=p.rotation_quaternion.copy()
    for channel in ['location','rotation_quaternion','scale']:p.keyframe_insert(channel,frame=frame)
  bpy.context.view_layer.update();points.append(rig.pose.bones['hand_r'].head.copy())
 row['locomotionCarry']='existing comfortable grip, torso relative; original body and legs retained'
 row['maxCarryStabilizationShiftM']=maximum;row['maxPrimaryDisplacementM']+=maximum;row['trajectoryDirectionMeanCosine']=None
 speeds=[(points[i]-points[i-1]).length*scale*fps for i in range(1,len(points))];peak=max(range(len(speeds)),key=lambda i:speeds[i])+1
 row.update(correctedPrimarySpeedPeakFrame=peak,correctedPrimarySpeedPeakSeconds=peak/fps,correctedPrimarySpeedPeakNormalized=peak/(row['frames']-1))
report['grip']['locomotionCarryStabilized']=True
path.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
action=bpy.data.actions['Realistic_'+base_clip];rig.animation_data.action=action;rig.animation_data.action_slot=action.slots[0];bpy.context.scene.frame_set(0)
bpy.context.preferences.filepaths.file_preview_type='NONE'
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'.utmp/RealisticCharacters'/f'{identifier}.blend'),compress=True)
runpy.run_path(str(Path(__file__).parent/'export-grips.py'),run_name='__main__')
print('GRIP_CARRY_STABLE',identifier)
