"""Export body-mounted carry targets; no additional bones or visible meshes."""
import bpy,json,sys,runpy
from pathlib import Path
from mathutils import Vector,Matrix
sys.path.insert(0,str(Path(__file__).resolve().parent))
from grips import make_socket
ROOT=Path(__file__).resolve().parents[2];rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
identifier=rig.name.removesuffix('_rig');path=ROOT/'WebProto/arena/assets/realistic'/f'{identifier}-report.json';report=json.loads(path.read_text(encoding='utf8'))
clip='Idle_Loop' if identifier in ['hunter','gunner','archer'] else 'Sword_Idle'
action=bpy.data.actions['Realistic_'+clip];rig.animation_data.action=action;rig.animation_data.action_slot=action.slots[0];bpy.context.scene.frame_set(0);bpy.context.view_layer.update()
inverse=rig.pose.bones['spine_03'].matrix.inverted();names=[]
for side in ['r','l']:
 hand=rig.pose.bones['hand_'+side];q=hand.matrix.to_quaternion();wrist=hand.head.copy()
 points={'Wrist':wrist,'X':wrist+(q@Vector((1,0,0)))*.05,'Y':wrist+(q@Vector((0,1,0)))*.05,'Elbow':rig.pose.bones['lowerarm_'+side].head.copy()}
 for suffix,point in points.items():
  name=f'Grip_carry_{side}_{suffix}';old=bpy.data.objects.get(name)
  if old:bpy.data.objects.remove(old,do_unlink=True)
  make_socket(rig,name,'spine_03',Matrix.Translation(inverse@point));names.append(name)
report['grip']['carryTargetNodes']=names;report['grip']['requiresRuntimeContactAdapter']=True
path.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
bpy.context.preferences.filepaths.file_preview_type='NONE';bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'.utmp/RealisticCharacters'/f'{identifier}.blend'),compress=True)
runpy.run_path(str(Path(__file__).parent/'export-grips.py'),run_name='__main__')
print('GRIP_CARRY_TARGETS',identifier)
