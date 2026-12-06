"""Bake CC0 UAL absolute bone directions onto MPFB's game_engine rig."""
import math
import bpy
from mathutils import Matrix, Quaternion, Vector
from common import CACHE

CLIPS = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop',
         'Pistol_Aim_Neutral', 'Pistol_Shoot', 'Pistol_Reload', 'Sword_Idle',
         'Sword_Attack', 'Punch_Jab', 'Punch_Cross', 'Spell_Simple_Shoot',
         'Roll', 'Jump_Start', 'Jump_Loop', 'Jump_Land', 'Hit_Chest', 'Death01']


def bake_ual(target, clip_names=CLIPS):
    scene = bpy.context.scene
    if not target.matrix_world.is_identity:
        raise RuntimeError('Retarget requires an identity armature object transform before visual normalization')
    scene.render.fps = 30
    before = set(scene.objects)
    official=CACHE/'ual/UAL1_Standard_official.glb'
    if not official.exists():raise RuntimeError('Download and extract the official Quaternius Standard GLB first')
    bpy.ops.import_scene.gltf(filepath=str(official))
    imported = set(scene.objects) - before
    source = next(o for o in imported if o.type == 'ARMATURE')
    actions = {action.name: action for action in bpy.data.actions}
    for track in source.animation_data.nla_tracks:
        track.mute = True
    source.animation_data.action = None
    source.animation_data.use_nla = False
    target.animation_data_create()
    target.animation_data.use_nla = False
    official_names={'Root':'root','head':'Head'}
    mapping = {bone.name: official_names.get(bone.name,bone.name) for bone in target.data.bones
               if official_names.get(bone.name,bone.name) in source.data.bones}
    missing = [b.name for b in target.data.bones if b.name not in mapping]
    if missing:
        raise RuntimeError('Unmapped target bones: ' + ', '.join(missing))
    corrections = {}
    for name, source_name in mapping.items():
        sr = (source.matrix_world @ source.data.bones[source_name].matrix_local).to_quaternion()
        tr = (target.matrix_world @ target.data.bones[name].matrix_local).to_quaternion()
        _, angle = (sr.inverted() @ tr).to_swing_twist('Y')
        corrections[name] = Quaternion((0, 1, 0), angle)
    src_hip = source.matrix_world @ source.data.bones[mapping['pelvis']].head_local
    dst_hip = target.data.bones['pelvis'].head_local.copy()
    ratio = dst_hip.z / src_hip.z
    visual_scale = 1.85 / float(next(o for o in target.children if o.type=='MESH').get('authoring_height',1.85))
    horizontal_limit = .12 / visual_scale
    order = list(target.pose.bones)
    for pose in order:
        pose.rotation_mode = 'QUATERNION'
    report = []
    for clip_name in clip_names:
        action = actions[clip_name]
        source.animation_data.action = action
        if action.slots:
            source.animation_data.action_slot = action.slots[0]
        baked = bpy.data.actions.new('Realistic_' + clip_name)
        target.animation_data.action = baked
        start, end = map(round, action.frame_range)
        axis_error = 0.0
        x_axis_error = 0.0
        raw_horizontal = 0.0
        baked_horizontal = 0.0
        previous_quaternions = {}
        for frame in range(start, end + 1):
            scene.frame_set(frame)
            desired_matrices = {}
            for pose in order:
                source_pose = source.pose.bones[mapping[pose.name]]
                source_world = source.matrix_world @ source_pose.matrix
                desired_rotation = source_world.to_quaternion() @ corrections[pose.name]
                if pose.name == 'Root':
                    # The game owns travel. Retain heading; omit root translation.
                    head = pose.bone.head_local.copy()
                elif pose.name == 'pelvis':
                    displacement = (source.matrix_world @ source_pose.head - src_hip) * ratio
                    horizontal = math.hypot(displacement.x, displacement.y)
                    raw_horizontal = max(raw_horizontal,horizontal*visual_scale)
                    if horizontal > horizontal_limit:
                        displacement.x*=horizontal_limit/horizontal
                        displacement.y*=horizontal_limit/horizontal
                    baked_horizontal=max(baked_horizontal,math.hypot(displacement.x,displacement.y)*visual_scale)
                    head = dst_hip + displacement
                elif pose.parent:
                    head = (desired_matrices[pose.parent.name] @ pose.parent.bone.matrix_local.inverted()
                            @ pose.bone.matrix_local).translation
                else:
                    head = pose.bone.head_local.copy()
                desired = Matrix.LocRotScale(head, desired_rotation, Vector((1, 1, 1)))
                desired_matrices[pose.name] = desired
                # Compute local channels from planned parent transforms. Reading
                # pose.parent.matrix here would use stale dependency-graph data.
                if pose.parent:
                    pose.matrix_basis = (pose.bone.matrix_local.inverted()
                        @ pose.parent.bone.matrix_local @ desired_matrices[pose.parent.name].inverted() @ desired)
                else:
                    pose.matrix_basis = pose.bone.matrix_local.inverted() @ desired
                # q and -q describe the same rotation, but Blender's component
                # curves interpolate through zero between opposite signs.
                # Keep a continuous hemisphere before later dense IK baking.
                previous = previous_quaternions.get(pose.name)
                if previous is not None and previous.dot(pose.rotation_quaternion)<0:
                    pose.rotation_quaternion.negate()
                previous_quaternions[pose.name]=pose.rotation_quaternion.copy()
                pose.keyframe_insert('rotation_quaternion', frame=frame - start)
                if pose.name in ['Root', 'pelvis']:
                    pose.keyframe_insert('location', frame=frame - start)
            bpy.context.view_layer.update()
            for name, source_name in mapping.items():
                actual = target.pose.bones[name].matrix.to_3x3().col[1].normalized()
                expected = (source.matrix_world @ source.pose.bones[source_name].matrix).to_3x3().col[1].normalized()
                axis_error = max(axis_error, math.degrees(math.acos(max(-1.0, min(1.0, actual.dot(expected))))))
                actual_x=target.pose.bones[name].matrix.to_3x3().col[0].normalized()
                expected_x=desired_matrices[name].to_3x3().col[0].normalized()
                x_axis_error=max(x_axis_error,math.degrees(math.acos(max(-1.0,min(1.0,actual_x.dot(expected_x))))))
        if max(axis_error,x_axis_error) > .15:
            raise RuntimeError(f'Retarget axis error {clip_name}: Y {axis_error:.3f}, X {x_axis_error:.3f} degrees')
        baked.use_fake_user = True
        report.append({'name': clip_name, 'duration': (end - start) / 30,
                       'frames': end - start + 1, 'bones': len(mapping), 'maxBoneAxisErrorDegrees':axis_error,
                       'maxCorrectedXAxisErrorDegrees':x_axis_error,'rawPelvisHorizontalM':raw_horizontal,
                       'bakedPelvisHorizontalM':baked_horizontal})
    target.animation_data.action = None
    for pose in target.pose.bones:
        pose.matrix_basis.identity()
    for obj in imported:
        bpy.data.objects.remove(obj, do_unlink=True)
    for action in actions.values():
        if action.name in bpy.data.actions:
            bpy.data.actions.remove(action)
    return report
