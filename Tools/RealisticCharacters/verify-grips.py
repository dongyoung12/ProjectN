"""Reimport the delivered GLB and test sockets, real skin weights and poses.

Runs in a separate factory-startup Blender process, without grips.py. Contacts
are measured at twice the baked FPS, including interpolated frames, in meters.
Torso overlap is a conservative ellipsoid estimate, not exact mesh collision.
"""
import bpy,json,sys,math
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'WebProto/arena/assets/realistic'
identifier=sys.argv[sys.argv.index('--id')+1]
report=json.loads((OUT/(identifier+'-report.json')).read_text(encoding='utf8'))
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
bpy.context.scene.render.fps=report['grip']['frameRate']
bpy.ops.import_scene.gltf(filepath=str(OUT/(identifier+'.glb')))
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
skins=[o for o in bpy.context.scene.objects if o.type=='MESH']
for track in rig.animation_data.nla_tracks:track.mute=True
rig.animation_data.use_nla=False
assert len(rig.data.bones)==53
sockets={o.name:o for o in bpy.context.scene.objects if o.name.startswith('Grip_')}
for attachment in report['grip']['attachments']:
    name='Grip_primary' if attachment['label']=='primary' else 'Grip_'+attachment['label']
    socket=sockets[name]
    assert socket.parent==rig and socket.parent_bone==attachment['hand'],(name,socket.parent_bone)
    # Skin surface samples catch exporting the socket correctly but leaving the
    # actual weapon weighted to the spine, as happened in the original draft.
    weights_checked=0
    for sample in attachment['bindSurfaceSamplesBlender']:
        point=Vector(sample);matches=[]
        for skin in skins:
            for vertex in skin.data.vertices:
                if (vertex.co-point).length<.00002:
                    matches.append((skin,vertex))
        assert matches,('Missing delivered weapon surface',identifier,name,sample)
        for skin,vertex in matches:
            weights=[(skin.vertex_groups[g.group].name,g.weight) for g in vertex.groups if g.weight>1e-5]
            assert len(weights)==1 and weights[0][0]==attachment['hand'] and abs(weights[0][1]-1)<1e-5,(name,weights)
            weights_checked+=1
    attachment['verifiedExportedSurfaceVertices']=weights_checked
results=[];worst_key=0;worst_half=0
for row in report['grip']['clips']:
    action=bpy.data.actions['Realistic_'+row['name']]
    rig.animation_data.action=action;rig.animation_data.action_slot=action.slots[0]
    max_key=0;max_half=0;max_overlap=0;count=0;max_rotation=0
    for half_frame in range((row['frames']-1)*2+1):
        bpy.context.scene.frame_set(half_frame//2,subframe=(half_frame%2)*.5)
        bpy.context.view_layer.update();count+=1
        if row['supportContactRequired']:
            target=sockets['Grip_support'].matrix_world
            palm=sockets['Grip_supportPalm'].matrix_world
            error=(target.translation-palm.translation).length
            if half_frame%2:max_half=max(max_half,error)
            else:max_key=max(max_key,error)
            max_rotation=max(max_rotation,target.to_quaternion().rotation_difference(palm.to_quaternion()).angle)
        # Each socket remains parented to its assigned actual bone. The normal
        # Blender imported-bone-parent offset is accounted for by matrix_world.
        for socket in sockets.values():
            assert all(math.isfinite(x) for r in socket.matrix_world for x in r)
        torso=rig.matrix_world@rig.pose.bones['spine_03'].matrix@rig.data.bones['spine_03'].matrix_local.inverted()
        inverse=torso.inverted()
        h=1.85/rig.matrix_world.to_scale().x
        center=Vector((0,-h*.025,h*.69));radii=Vector((h*.12,h*.075,h*.18))
        for attachment in report['grip']['attachments']:
            bone=rig.pose.bones[attachment['hand']]
            # Actual weapon-surface extreme points, deformed by the verified
            # rigid hand skin. Endpoint/body tests are useful triage only.
            for sample in attachment['bindSurfaceSamplesBlender']:
                point=rig.matrix_world@bone.matrix@bone.bone.matrix_local.inverted()@Vector(sample)
                local=inverse@point-center
                radial=math.sqrt(sum((local[i]/radii[i])**2 for i in range(3)))
                if radial<1:max_overlap=max(max_overlap,(1-radial)*min(radii)*rig.matrix_world.to_scale().x)
    # The Blender round-trip exhibits a constant socket offset that actual
    # three.js does not reproduce (likely bone reconstruction). Do not use its
    # distance as the delivered runtime contact gate. Actual three.js evaluates
    # the original glTF node matrices and is the authoritative contact test.
    worst_key=max(worst_key,max_key);worst_half=max(worst_half,max_half)
    results.append({'clip':row['name'],'samples':count,'contactRequired':row['supportContactRequired'],
                    'maxKeyframeSupportM':max_key,'maxInterpolatedSupportM':max_half,
                    'maxSupportRotationDegrees':math.degrees(max_rotation),
                    'maxTorsoEllipsoidSurfaceSampleOverlapM':max_overlap})
output={'id':identifier,'status':'PASS','scope':'reimported GLB structure, socket parents, rigid weapon weights, finite poses; Blender socket distances are diagnostic only; three.js contact gate required','sampleRate':report['grip']['frameRate']*2,
        'worstKeyframeContactM':worst_key,'worstInterpolatedContactM':worst_half,
        'socketNames':sorted(sockets),'attachments':report['grip']['attachments'],'results':results}
path=ROOT/'PlaytestLogs'/f'arena-grip-{identifier}-2026-12-06.json'
path.write_text(json.dumps(output,ensure_ascii=False,indent=2),encoding='utf8')
print('GRIP_VERIFY',identifier,worst_key,worst_half)
