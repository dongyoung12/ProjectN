"""Refine an authored 120Hz grip to 240Hz without rebuilding the character.

Preserve current wrist rotations and weapon axes. Correct only the tiny contact
gap produced by interpolation, with unstretched arm IK. Clip seconds unchanged.
"""
import bpy,sys,json,runpy,math
from pathlib import Path
from mathutils import Vector
sys.path.insert(0,str(Path(__file__).resolve().parent))
from grips import solve_arm,reachable_wrist,hand_frame,natural_hand
ROOT=Path(__file__).resolve().parents[2];CACHE=ROOT/'.utmp/RealisticCharacters'
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
identifier=rig.name.removesuffix('_rig');path=ROOT/'WebProto/arena/assets/realistic'/f'{identifier}-report.json'
report=json.loads(path.read_text(encoding='utf8'));old_fps=report['grip']['frameRate'];new_fps=240
assert old_fps in [120,240],old_fps
ratio=new_fps/old_fps
scene=bpy.context.scene;scale=rig.scale.x
target=bpy.data.objects['Grip_support'].matrix_basis.translation+Vector((0,rig.data.bones['hand_r'].length,0))
palm=bpy.data.objects['Grip_supportPalm'].matrix_basis.translation+Vector((0,rig.data.bones['hand_l'].length,0))
for action in bpy.data.actions:
 if not action.name.startswith('Realistic_'):continue
 for layer in action.layers:
  for strip in layer.strips:
   for bag in strip.channelbags:
    for curve in bag.fcurves:
     for key in curve.keyframe_points:
      key.co.x*=ratio;key.handle_left.x*=ratio;key.handle_right.x*=ratio
     curve.update()
scene.render.fps=new_fps
frames={s:hand_frame(rig,s) for s in ['r','l']}
right_center=Vector(next(a['handLocalGrip'] for a in report['grip']['attachments'] if a['label']=='primary'))
ranged=identifier in ['hunter','gunner','archer']
right_axis_local=frames['r']['along'] if ranged else frames['r']['axis']
left_axis_local=frames['l']['axis']
def safe_wrist(q,axis,frame,forearm,barrel=False):
 def bend(rotation):return math.degrees((rotation@Vector((0,1,0))).angle(forearm))
 if bend(q)<=115:return q
 candidate=natural_hand(frame,axis,forearm,barrel=barrel)
 if bend(candidate)>115:return candidate
 lo=0.0;hi=1.0
 for _ in range(16):
  mid=(lo+hi)*.5
  if bend(q.slerp(candidate,mid))>115:lo=mid
  else:hi=mid
 return q.slerp(candidate,hi)
for row in report['grip']['clips']:
 row['frames']=round((row['frames']-1)*ratio)+1;row.setdefault('baselineMeasurementFPS',old_fps)
 for field in ['originalPrimarySpeedPeakFrame','correctedPrimarySpeedPeakFrame']:
  if field in row:row[field]=round(row[field]*ratio)
 if not row['supportContactRequired']:continue
 action=bpy.data.actions['Realistic_'+row['name']];rig.animation_data.action=action;rig.animation_data.action_slot=action.slots[0]
 names=[b+'_'+s for s in ['r','l'] for b in ['upperarm','lowerarm','hand']]
 poses=[]
 for frame in range(row['frames']):
  scene.frame_set(frame);bpy.context.view_layer.update()
  poses.append({n:rig.pose.bones[n].matrix.copy() for n in names})
 lengths={s:sum(rig.data.bones[b+'_'+s].length for b in ['upperarm','lowerarm'])-.0001 for s in ['r','l']}
 maximum=0;contact_error=0;previous={};right_points=[];elbow_points=[];max_wrist={'r':0,'l':0};max_axis_error=0
 for frame,pose in enumerate(poses):
  scene.frame_set(frame);bpy.context.view_layer.update()
  rr=pose['hand_r'].to_quaternion();lr=pose['hand_l'].to_quaternion()
  right_axis=rr@right_axis_local;left_axis=lr@left_axis_local
  old_wrist=pose['hand_r'].translation;primary_point=old_wrist+rr@right_center
  forearms={s:(pose['hand_'+s].translation-pose['lowerarm_'+s].translation).normalized() for s in ['r','l']}
  for iteration in range(10):
   rr=safe_wrist(rr,right_axis,frames['r'],forearms['r'],barrel=ranged)
   lr=safe_wrist(lr,left_axis,frames['l'],forearms['l'])
   delta=rr@target-lr@palm
   wanted=primary_point-rr@right_center
   wrist,_=reachable_wrist(wanted,pose['upperarm_r'].translation,pose['upperarm_l'].translation-delta,lengths['r'],lengths['l'],Vector((0,0,1)),-1e6)
   for side,position,rotation in [('r',wrist,rr),('l',wrist+delta,lr)]:
    error,elbow=solve_arm(rig,side,position,rotation,pose['lowerarm_'+side].translation)
    forearms[side]=(position-elbow).normalized()
  max_axis_error=max(max_axis_error,math.degrees((rr@right_axis_local).angle(right_axis)))
  maximum=max(maximum,(wrist-old_wrist).length*scale)
  for side,position,rotation in [('r',wrist,rr),('l',wrist+delta,lr)]:
   error,elbow=solve_arm(rig,side,position,rotation,pose['lowerarm_'+side].translation)
   if error*scale>.001:raise RuntimeError('Refine unreachable '+identifier+'/'+row['name'])
   if side=='l':elbow_points.append(elbow.copy())
   max_wrist[side]=max(max_wrist[side],math.degrees((rotation@Vector((0,1,0))).angle((position-elbow).normalized())))
   for bone in ['upperarm','lowerarm','hand']:
    p=rig.pose.bones[bone+'_'+side]
    if p.name in previous and previous[p.name].dot(p.rotation_quaternion)<0:p.rotation_quaternion.negate()
    previous[p.name]=p.rotation_quaternion.copy()
    for channel in ['location','rotation_quaternion','scale']:p.keyframe_insert(channel,frame=frame)
  bpy.context.view_layer.update();right_points.append(rig.pose.bones['hand_r'].head.copy())
  contact_error=max(contact_error,((rig.pose.bones['hand_r'].matrix@target)-(rig.pose.bones['hand_l'].matrix@palm)).length*scale)
 row['maxContactRefinementShiftM']=maximum;row['maxSupportErrorM']=contact_error
 row['refinedMaxWristDegrees']=max_wrist;row['maxRefinementWeaponAxisErrorDegrees']=max_axis_error
 row['maxPrimaryDisplacementM']+=maximum;row['primaryDisplacementIsConservativeBound']=True
 speeds=[(right_points[i]-right_points[i-1]).length*scale*new_fps for i in range(1,len(right_points))]
 peak=max(range(len(speeds)),key=lambda i:speeds[i])+1
 row.update(correctedPrimarySpeedPeakFrame=peak,correctedPrimarySpeedPeakSeconds=peak/new_fps,
            correctedPrimarySpeedPeakNormalized=peak/(row['frames']-1),primaryMaxSpeedMps=max(speeds),
            maxElbowStepM=max((elbow_points[i]-elbow_points[i-1]).length*scale for i in range(1,len(elbow_points))))
report['grip']['frameRate']=new_fps;report['grip']['contactRefinement']='240Hz, weapon axes preserved; minimum twist to keep wrist <=115deg; unstretched arm IK'
report['grip']['supportRotationContract']='preserve current hand_l world rotation; Grip_support is a position target, Grip_supportPalm gives current world contact offset'
path.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
melee=identifier in ['vanguard','breaker','reaper','lancer']
idle=bpy.data.actions['Realistic_Sword_Idle' if melee else 'Realistic_Idle_Loop'];rig.animation_data.action=idle;rig.animation_data.action_slot=idle.slots[0]
scene.frame_set(0);bpy.context.view_layer.update()
bpy.context.preferences.filepaths.file_preview_type='NONE'
bpy.ops.wm.save_as_mainfile(filepath=str(CACHE/f'{identifier}.blend'),compress=True)
runpy.run_path(str(Path(__file__).parent/'export-grips.py'),run_name='__main__')
print('GRIP_REFINED',identifier)
