"""Render four delivered poses without changing the native model source."""
import bpy,json
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2]
scene=bpy.context.scene;rig=next(o for o in scene.objects if o.type=='ARMATURE')
identifier=rig.name.removesuffix('_rig')
skins=[o for o in scene.objects if o.type=='MESH' and o.parent==rig]
melee=identifier in ['vanguard','breaker','warden','shade','binder','dancer','engineer','reaper','shieldbearer','lancer','geomancer']
magic=identifier in ['gravitist','elementalist','healer','illusionist']
idle='Sword_Idle' if melee else 'Idle_Loop'
attack='Sword_Attack' if melee else ('Spell_Simple_Shoot' if magic else ('Punch_Cross' if identifier=='colossus' else 'Pistol_Shoot'))
peak=.25 if melee else (.07 if magic else (.22 if identifier=='colossus' else .05))
for index,(clip,t) in enumerate([(idle,0),(attack,peak),('Jog_Fwd_Loop',.25),('Roll',.75)]):
 action=bpy.data.actions['Realistic_'+clip];rig.animation_data.action=action;rig.animation_data.action_slot=action.slots[0]
 f=action.frame_range[1]*t;scene.frame_set(int(f),subframe=f%1);bpy.context.view_layer.update()
 copy=rig.copy();copy.data=rig.data.copy();scene.collection.objects.link(copy);copy.animation_data_clear()
 copy.location.x+=(index-1.5)*2.1
 for bone in copy.pose.bones:bone.matrix_basis=rig.pose.bones[bone.name].matrix_basis.copy()
 for skin in skins:
  obj=skin.copy();obj.data=skin.data;scene.collection.objects.link(obj);obj.parent=copy
  for mod in obj.modifiers:
   if mod.type=='ARMATURE':mod.object=copy
rig.hide_render=True
for skin in skins:skin.hide_render=True
scene.camera.data.ortho_scale=9;scene.camera.location=(0,-10,3.2)
scene.camera.rotation_euler=(Vector((0,0,1.05))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
scene.render.resolution_x=2200;scene.render.resolution_y=850;scene.render.resolution_percentage=100;scene.cycles.samples=12
scene.render.filepath=str(ROOT/'WebProto/arena/assets/realistic/previews'/f'{identifier}-grip-motions.png')
bpy.ops.render.render(write_still=True)
print('GRIP_MOTIONS_RENDER',identifier)
