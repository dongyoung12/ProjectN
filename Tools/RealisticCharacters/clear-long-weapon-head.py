"""Move long-weapon grips around the head without changing their world axis."""
import bpy,json,sys,math,runpy
from pathlib import Path
from mathutils import Vector
sys.path.insert(0,str(Path(__file__).resolve().parent))
from grips import solve_arm,reachable_wrist,hand_frame,natural_hand
ROOT=Path(__file__).resolve().parents[2];rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
identifier=rig.name.removesuffix('_rig');assert identifier in ['lancer','reaper']
path=ROOT/'WebProto/arena/assets/realistic'/f'{identifier}-report.json';report=json.loads(path.read_text(encoding='utf8'))
scale=rig.scale.x;radius=.20/scale;search_radius=.215/scale
h=next(o for o in rig.children if o.type=='MESH')['authoring_height']
primary=Vector(next(a['handLocalGrip'] for a in report['grip']['attachments'] if a['label']=='primary'))
shaft_local=Vector(next(a['handLocalAxis'] for a in report['grip']['attachments'] if a['label']=='primary'))
target=bpy.data.objects['Grip_support'].matrix_basis.translation+Vector((0,rig.data.bones['hand_r'].length,0))
palm=bpy.data.objects['Grip_supportPalm'].matrix_basis.translation+Vector((0,rig.data.bones['hand_l'].length,0))
frames={s:hand_frame(rig,s) for s in ['r','l']};lengths={s:sum(rig.data.bones[b+'_'+s].length for b in ['upperarm','lowerarm'])-.0001 for s in ['r','l']}
def clearance(point,head,axis):
 delta=head-point;return (delta-axis*delta.dot(axis)).length
def safe(q,axis,frame,forearm):
 def bend(rotation):return math.degrees((rotation@Vector((0,1,0))).angle(forearm))
 if bend(q)<=115:return q
 candidate=natural_hand(frame,axis,forearm);lo=0.;hi=1.
 for _ in range(14):
  mid=(lo+hi)*.5
  if bend(q.slerp(candidate,mid))>115:lo=mid
  else:hi=mid
 return q.slerp(candidate,hi)
for row in report['grip']['clips']:
 if not row['supportContactRequired']:continue
 action=bpy.data.actions['Realistic_'+row['name']];rig.animation_data.action=action;rig.animation_data.action_slot=action.slots[0]
 poses=[]
 for f in range(row['frames']):
  bpy.context.scene.frame_set(f);bpy.context.view_layer.update()
  names=[b+'_'+s for s in ['r','l'] for b in ['upperarm','lowerarm','hand']]
  poses.append(({n:rig.pose.bones[n].matrix.copy() for n in names},(rig.pose.bones['head'].head+rig.pose.bones['head'].tail)*.5,
   (rig.pose.bones['spine_03'].matrix@rig.data.bones['spine_03'].matrix_local.inverted()).copy()))
 previous_shift=Vector();previous_q={};minimum=100;maximum=0
 for f,(pose,head,torso) in enumerate(poses):
  bpy.context.scene.frame_set(f);bpy.context.view_layer.update()
  rr=pose['hand_r'].to_quaternion();lr=pose['hand_l'].to_quaternion();axis=(rr@shaft_local).normalized();left_axis=lr@frames['l']['axis']
  original=pose['hand_r'].translation+rr@primary;delta=rr@target-lr@palm
  forward=(torso.to_3x3()@Vector((0,-1,0))).normalized();front=torso@Vector((0,-h*.13,h*.70))
  def acceptable(point):return clearance(point,head,axis)>=radius and point.dot(forward)>=front.dot(forward)-.01/scale
  def project(point):
   wrist,_=reachable_wrist(point-rr@primary,pose['upperarm_r'].translation,pose['upperarm_l'].translation-delta,lengths['r'],lengths['l'],Vector((0,0,1)),-1e6)
   return wrist+rr@primary
  options=[]
  for shift in [Vector(),previous_shift*.9]:
   point=project(original+shift)
   if acceptable(point):options.append(((point-original).length_squared+(point-original-previous_shift).length_squared,point))
  if not options:
   v=head-original;perp=v-axis*v.dot(axis)
   for local_direction in [(0,-1,0),(-1,0,0),(1,0,0),(0,0,1),(0,1,0)]:
    direction=torso.to_3x3()@Vector(local_direction);direction-=axis*direction.dot(axis)
    if direction.length<.01:continue
    direction.normalize();dot=perp.dot(direction)
    amount=dot+math.sqrt(max(0,dot*dot+search_radius*search_radius-perp.length_squared))
    for i in range(-6,7):
     point=project(original+direction*max(0,amount)+axis*(i*.06/scale))
     if not acceptable(point):continue
     shift=point-original;options.append((shift.length_squared+(shift-previous_shift).length_squared,point))
  if not options:raise RuntimeError('No head-clear reachable grip '+identifier+'/'+row['name']+'/'+str(f))
  point=min(options,key=lambda v:v[0])[1]
  forearms={s:(pose['hand_'+s].translation-pose['lowerarm_'+s].translation).normalized() for s in ['r','l']}
  for _ in range(8):
   rr=safe(rr,axis,frames['r'],forearms['r']);lr=safe(lr,left_axis,frames['l'],forearms['l']);delta=rr@target-lr@palm
   wrist,_=reachable_wrist(point-rr@primary,pose['upperarm_r'].translation,pose['upperarm_l'].translation-delta,lengths['r'],lengths['l'],Vector((0,0,1)),-1e6)
   for side,position,rotation in [('r',wrist,rr),('l',wrist+delta,lr)]:
    error,elbow=solve_arm(rig,side,position,rotation,pose['lowerarm_'+side].translation);forearms[side]=(position-elbow).normalized()
  for side,position,rotation in [('r',wrist,rr),('l',wrist+delta,lr)]:
   solve_arm(rig,side,position,rotation,pose['lowerarm_'+side].translation)
   for bone in ['upperarm','lowerarm','hand']:
    p=rig.pose.bones[bone+'_'+side]
    if p.name in previous_q and previous_q[p.name].dot(p.rotation_quaternion)<0:p.rotation_quaternion.negate()
    previous_q[p.name]=p.rotation_quaternion.copy()
    for channel in ['location','rotation_quaternion','scale']:p.keyframe_insert(channel,frame=f)
  bpy.context.view_layer.update();actual=rig.pose.bones['hand_r'].matrix@primary
  minimum=min(minimum,clearance(actual,head,axis)*scale);maximum=max(maximum,(actual-original).length*scale);previous_shift=actual-original
  if clearance(actual,head,axis)*scale<.195:raise RuntimeError('Head clearance lost after IK '+identifier+'/'+row['name'])
 row['minimumHeadShaftLineClearanceM']=minimum;row['maxHeadClearanceGripShiftM']=maximum;row['maxPrimaryDisplacementM']+=maximum
report['grip']['longWeaponHeadClearance']='contact clips: shaft-line distance from animated head-bone midpoint >=0.195m; original world shaft axis preserved'
path.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
action=bpy.data.actions['Realistic_Sword_Idle'];rig.animation_data.action=action;rig.animation_data.action_slot=action.slots[0];bpy.context.scene.frame_set(0)
bpy.context.preferences.filepaths.file_preview_type='NONE';bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'.utmp/RealisticCharacters'/f'{identifier}.blend'),compress=True)
runpy.run_path(str(Path(__file__).parent/'export-grips.py'),run_name='__main__')
print('GRIP_HEAD_CLEAR',identifier)
