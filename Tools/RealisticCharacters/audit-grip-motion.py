"""Compare delivered elbow poses to a freshly retargeted, uncorrected rig.

Read-only on .blend/GLB. Adds requested cap-lag statistics to the JSON report.
"""
import bpy,json,sys,math
from pathlib import Path
from mathutils import Matrix,Vector
sys.path.insert(0,str(Path(__file__).resolve().parent))
from retarget import bake_ual
ROOT=Path(__file__).resolve().parents[2]
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
identifier=rig.name.removesuffix('_rig')
path=ROOT/'WebProto/arena/assets/realistic'/f'{identifier}-report.json'
report=json.loads(path.read_text(encoding='utf8'));fps=report['grip']['frameRate']
body=next(o for o in rig.children if o.type=='MESH');h=body['authoring_height'];scale=1.85/h
clips={}
for row in report['grip']['clips']:
 if not row['supportContactRequired']:continue
 action=bpy.data.actions['Realistic_'+row['name']]
 rig.animation_data.action=action;rig.animation_data.action_slot=action.slots[0]
 poses=[];previous=None;max_wrist=0;by_side={'l':0,'r':0}
 for frame in range(row['frames']):
  bpy.context.scene.frame_set(frame);bpy.context.view_layer.update()
  shoulder=rig.pose.bones['upperarm_l'].head.copy();elbow=rig.pose.bones['lowerarm_l'].head.copy();wrist=rig.pose.bones['hand_l'].head.copy()
  direction=(wrist-shoulder).normalized();bend=elbow-shoulder; bend-=direction*bend.dot(direction)
  capped=False
  if bend.length*scale>.01:
   bend.normalize()
   if previous:
    transported=previous[0].rotation_difference(direction)@previous[1]
    angle=math.degrees(transported.angle(bend));capped=angle>=3.98
   previous=(direction.copy(),bend.copy())
  else:previous=None
  for side in ['l','r']:
   forearm=rig.pose.bones['lowerarm_'+side];hand=rig.pose.bones['hand_'+side]
   max_wrist=max(max_wrist,math.degrees((forearm.tail-forearm.head).angle(hand.tail-hand.head)))
   by_side[side]=max(by_side[side],math.degrees((forearm.tail-forearm.head).angle(hand.tail-hand.head)))
  poses.append((elbow,capped))
 row['maxWristAxisBendDegrees']=max_wrist
 row['maxWristAxisBendDegreesBySide']=by_side
 clips[row['name']]=poses
# Avoid action-name collisions. The compare-only retarget may remove these
# transient delivered actions after their poses have been cached above.
for action in bpy.data.actions:action.name='Delivered_'+action.name
raw=rig.copy();raw.data=rig.data.copy();bpy.context.scene.collection.objects.link(raw)
raw.animation_data_clear();raw.matrix_world=Matrix.Identity(4)
for bone in raw.pose.bones:bone.matrix_basis.identity()
dummy=bpy.data.objects.new('Compare_height_only',bpy.data.meshes.new('Compare_empty'));bpy.context.scene.collection.objects.link(dummy);dummy.parent=raw;dummy['authoring_height']=h
bake_ual(raw)
for row in report['grip']['clips']:
 if row['name'] not in clips:continue
 action=bpy.data.actions['Realistic_'+row['name']];raw.animation_data.action=action;raw.animation_data.action_slot=action.slots[0]
 count=0;maximum=0;source_wrist={'l':0,'r':0}
 for frame,(delivered,capped) in enumerate(clips[row['name']]):
  source_frame=frame*30/fps
  bpy.context.scene.frame_set(int(source_frame),subframe=source_frame%1);bpy.context.view_layer.update()
  for side in ['l','r']:
   forearm=raw.pose.bones['lowerarm_'+side];hand=raw.pose.bones['hand_'+side]
   source_wrist[side]=max(source_wrist[side],math.degrees((forearm.tail-forearm.head).angle(hand.tail-hand.head)))
  if not capped:continue
  count+=1;maximum=max(maximum,(delivered-raw.pose.bones['lowerarm_l'].head).length*scale)
 row['poleCapFrames']=count;row['maxSourceElbowDifferenceAtCapM']=maximum
 row['sourceWristAxisBendDegreesBySide']=source_wrist
 row['poleCapAuditMethod']='delivered native transported bend-plane step >=3.98deg, 120Hz; original free elbow is a comparison, not a contact target'
path.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print('GRIP_MOTION_AUDIT',identifier)
