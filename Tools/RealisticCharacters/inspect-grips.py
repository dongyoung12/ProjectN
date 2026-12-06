"""Native surface intersection triage and actual rendered motion contact sheets."""
import bpy,json,sys
from pathlib import Path
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parents[2]
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
identifier=rig.name.removesuffix('_rig')
body=next(o for o in bpy.context.scene.objects if o.type=='MESH' and o.parent==rig)
markers={g.index:g.name for g in body.vertex_groups if g.name.startswith('ProjectN_Grip_')}
torso_groups={g.index for g in body.vertex_groups if g.name in ['Root','pelvis','spine_01','spine_02','spine_03','neck_01','head']}
weapon_vertices={v.index for v in body.data.vertices if any(g.group in markers for g in v.groups)}
torso_vertices={v.index for v in body.data.vertices if v.index not in weapon_vertices and sum(g.weight for g in v.groups if g.group in torso_groups)>.5}
weapon_faces=[tuple(p.vertices) for p in body.data.polygons if all(i in weapon_vertices for i in p.vertices)]
torso_faces=[tuple(p.vertices) for p in body.data.polygons if all(i in torso_vertices for i in p.vertices)]
results=[]
for action in bpy.data.actions:
 if not action.name.startswith('Realistic_'):continue
 rig.animation_data.action=action;rig.animation_data.action_slot=action.slots[0]
 for t in [0,.25,.5,.75,1]:
  bpy.context.scene.frame_set(round(action.frame_range[1]*t));bpy.context.view_layer.update()
  mesh=body.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
  vertices=[v.co.copy() for v in mesh.vertices]
  a=BVHTree.FromPolygons(vertices,weapon_faces,all_triangles=False,epsilon=.00001)
  b=BVHTree.FromPolygons(vertices,torso_faces,all_triangles=False,epsilon=.00001)
  collisions=a.overlap(b)
  regions={};head_pairs=0
  for _,face_index in collisions:
   for index in torso_faces[face_index]:
    v=body.data.vertices[index];g=max((g for g in v.groups if body.vertex_groups[g.group].name in rig.data.bones),key=lambda p:p.weight)
    name=body.vertex_groups[g.group].name
    regions[name]=regions.get(name,0)+1
   if any(sum(g.weight for g in body.data.vertices[i].groups if body.vertex_groups[g.group].name in ['head','neck_01'])>.5 for i in torso_faces[face_index]):head_pairs+=1
  minimum_z=min((rig.matrix_world@vertices[i]).z for i in weapon_vertices) if weapon_vertices else None
  floor_by_attachment={name:min((rig.matrix_world@vertices[v.index]).z for v in body.data.vertices if any(g.group==group for g in v.groups)) for group,name in markers.items()}
  results.append({'clip':action.name,'timeFraction':t,'surfaceIntersectionPairs':len(collisions),'headIntersectionPairs':head_pairs,'minimumWeaponFloorHeightM':minimum_z,'floorByAttachment':floor_by_attachment,'regions':regions})
  body.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh_clear()
path=ROOT/'PlaytestLogs'/f'arena-grip-surfaces-{identifier}-2026-12-06.json'
path.write_text(json.dumps({'id':identifier,'scope':'native surface BVH overlap; excludes hands/arms; 5 poses in all18 clips; triangle-pair counts are triage, not penetration depth','results':results},indent=2),encoding='utf8')
print('SURFACE_TRIAGE',identifier,[(r['clip'],r['timeFraction'],r['surfaceIntersectionPairs']) for r in results if r['surfaceIntersectionPairs']])
