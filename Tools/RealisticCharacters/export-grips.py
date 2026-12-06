"""Export an already built native source, including actual grip empties."""
import bpy,sys,json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from common import OUT,finish_glb
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
identifier=rig.name.removesuffix('_rig')
bpy.ops.object.select_all(action='DESELECT');rig.select_set(True)
for obj in bpy.context.scene.objects:
 if obj.parent==rig and (obj.type=='MESH' or obj.name.startswith('Grip_')):obj.select_set(True)
bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=str(OUT/(identifier+'.glb')),export_format='GLB',use_selection=True,
 export_animations=True,export_animation_mode='ACTIONS',export_all_influences=False,
 export_optimize_animation_size=True,export_skins=True,export_morph=False,export_apply=False,export_image_format='AUTO')
finish_glb(OUT/(identifier+'.glb'),identifier)
print('GRIP_EXPORT',identifier)
