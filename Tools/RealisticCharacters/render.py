"""Render the prepared blend for visual review; no game files are edited."""
import sys
from pathlib import Path
import bpy
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'WebProto/arena/assets/realistic/previews'
OUT.mkdir(exist_ok=True,parents=True)
scene=bpy.context.scene
scene.render.engine='CYCLES';scene.cycles.samples=12;scene.cycles.use_denoising=True
scene.render.resolution_x=800;scene.render.resolution_y=900;scene.render.resolution_percentage=100
rig=next(o for o in scene.objects if o.type=='ARMATURE')
identifier=rig.name.removesuffix('_rig')
print('MESH_COUNTS',[(o.name,sum(len(p.vertices)-2 for p in o.data.polygons)) for o in scene.objects if o.type=='MESH' and not o.name.startswith('Preview')])
for name,pos in [('front',(2.7,-5,2.3)),('back',(-2.4,5,2.2))]:
 scene.camera.location=pos
 scene.camera.rotation_euler=(Vector((0,0,.95))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
 scene.render.filepath=str(OUT/f'{identifier}-{name}.png')
 bpy.ops.render.render(write_still=True)
print('RENDERS_COMPLETE')
