"""Four actual retargeted poses, rendered together for review."""
import bpy
from pathlib import Path
from mathutils import Vector
scene=bpy.context.scene
rig=next(o for o in scene.objects if o.type=='ARMATURE')
skins=[o for o in scene.objects if o.type=='MESH' and o.parent==rig]
for index,(clip,frame) in enumerate([('Sprint_Loop',7),('Pistol_Shoot',8),('Sword_Attack',21),('Roll',20)]):
    action=bpy.data.actions['Realistic_'+clip]
    rig.animation_data.action=action;rig.animation_data.action_slot=action.slots[0]
    scene.frame_set(frame);bpy.context.view_layer.update()
    copy=rig.copy();copy.data=rig.data.copy();scene.collection.objects.link(copy)
    copy.animation_data_clear();copy.location.x=(index-1.5)*1.65
    for bone in copy.pose.bones:bone.matrix_basis=rig.pose.bones[bone.name].matrix_basis.copy()
    for skin in skins:
        mesh=skin.copy();mesh.data=skin.data;scene.collection.objects.link(mesh);mesh.parent=copy
        for mod in mesh.modifiers:
            if mod.type=='ARMATURE':mod.object=copy
rig.hide_render=True
for skin in skins:skin.hide_render=True
scene.camera.data.ortho_scale=7.2;scene.camera.location=(0,-8,2.8)
scene.camera.rotation_euler=(Vector((0,0,1.0))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
scene.render.resolution_x=2000;scene.render.resolution_y=800;scene.render.resolution_percentage=100
scene.cycles.samples=16
scene.render.filepath=str(Path(__file__).resolve().parents[2]/'WebProto/arena/assets/realistic/previews/hunter-motions.png')
bpy.ops.render.render(write_still=True)
