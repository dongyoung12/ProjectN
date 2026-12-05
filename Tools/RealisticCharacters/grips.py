"""Authored hand attachments and length-preserving arm contact, baked into GLB.

Only the seven two-handed characters may change arm translations/rotations.
No timing, torso, root, pelvis or leg channels are changed. Socket empties are
exported as ordinary nodes, never additional joints. See GRIPS.md for scope.
"""
import math
import bpy
from mathutils import Matrix, Vector, Quaternion

TWO_HAND = {'hunter','vanguard','breaker','archer','gunner','reaper','lancer'}
CONTACT = {'Idle_Loop','Sword_Idle','Sword_Attack','Pistol_Aim_Neutral',
           'Pistol_Shoot','Pistol_Reload','Walk_Loop','Jog_Fwd_Loop','Sprint_Loop'}
FINGERS = ['index','middle','ring','pinky','thumb']


def hand_frame(rig, side):
    inverse=rig.data.bones['hand_'+side].matrix_local.inverted()
    knuckles=[inverse@rig.data.bones[n+'_01_'+side].head_local for n in FINGERS[:4]]
    across=(knuckles[0]-knuckles[-1]).normalized()
    middle=sum(knuckles,Vector())/4
    along=(middle-across*middle.dot(across)).normalized()
    normal=across.cross(along).normalized()
    # Mirror the thumb-side convention on the left hand.
    thumb=inverse@rig.data.bones['thumb_03_'+side].head_local
    if normal.dot(thumb-middle)<0:normal=-normal;along=-along
    center=middle+normal*.018
    return {'center':center,'axis':across,'along':along,'normal':normal,
            'frame':Matrix((across,along,normal)).transposed()}


def rotation_between_axes(source_axis, target_axis):
    return Vector(source_axis).normalized().rotation_difference(Vector(target_axis).normalized()).to_matrix()


def prepare(config, body, rig):
    """Identify original authored parts before merging; attach in bind space."""
    from build import cylinder
    h=float(body['authoring_height']);kind=config['gear'];identifier=config['id']
    frames={s:hand_frame(rig,s) for s in ['r','l']}
    right=frames['r'];left=frames['l']
    # Opposite palms around the same shaft, with equal shaft direction.
    relative=right['frame']@Matrix.Diagonal(Vector((1,-1,-1)))@left['frame'].inverted()
    result={'id':identifier,'twoHand':identifier in TWO_HAND,'hands':frames,
            'relative':relative,'attachments':[],'supportOffset':None,'weaponLengthChange':0.0}
    references={}
    for name in ['Sword_Idle','Idle_Loop','Pistol_Aim_Neutral']:
        action=bpy.data.actions['Realistic_'+name]
        rig.animation_data.action=action;rig.animation_data.action_slot=action.slots[0]
        bpy.context.scene.frame_set(0);bpy.context.view_layer.update()
        references[name]={s:rig.pose.bones['hand_'+s].matrix.to_3x3().copy() for s in ['r','l']}
    rig.animation_data.action=None
    for pose in rig.pose.bones:pose.matrix_basis.identity()
    bpy.context.view_layer.update()
    def direction(world,side='r',clip='Sword_Idle'):
        return references[clip][side].inverted()@Vector(world)
    up=direction((0,0,1))
    forward=direction((0,-1,0),clip='Pistol_Aim_Neutral')
    steel=next(m for m in bpy.data.materials if m.name=='Forged_steel')
    leather=next(m for m in bpy.data.materials if m.name=='Worn_umber_leather')
    def handle(name,center,axis=(1,0,0),length=.065,radius=.010):
        c=Vector(center)*h;a=Vector(axis).normalized()*length*h/2
        return cylinder(name,c-a,c+a,radius*h,leather,rig,'spine_03',12)
    def add(label, side, names, grip, axis, target=None, radius=.012, tip=None,rotation_override=None):
        selected=[o for o in bpy.context.scene.objects if o.type=='MESH' and any(o.name.startswith(n) for n in names)]
        if not selected:raise RuntimeError('No active weapon geometry '+identifier+'/'+label)
        destination=frames[side]['center']
        rotation=rotation_override if rotation_override is not None else rotation_between_axes(axis,target if target is not None else frames[side]['axis'])
        rest=rig.data.bones['hand_'+side].matrix_local
        source=Vector(grip)*h
        marker='ProjectN_Grip_'+label
        for obj in selected:
            world=obj.matrix_world.copy()
            for vertex in obj.data.vertices:
                vertex.co=rest@(destination+rotation@(world@vertex.co-source))
            obj.matrix_world=Matrix.Identity(4)
            for group in list(obj.vertex_groups):obj.vertex_groups.remove(group)
            group=obj.vertex_groups.new(name='hand_'+side)
            group.add(list(range(len(obj.data.vertices))),1,'REPLACE')
            group=obj.vertex_groups.new(name=marker)
            group.add(list(range(len(obj.data.vertices))),1,'REPLACE')
        item={'label':label,'side':side,'marker':marker,'grip':destination.copy(),
              'axis':rotation@Vector(axis).normalized(),'radius':radius*h,
              'tip':destination+rotation@(Vector(tip)*h-source) if tip else destination.copy(),
              'sourceToRest':rest@Matrix.Translation(destination)@rotation.to_4x4()@Matrix.Translation(-source)}
        result['attachments'].append(item)
        return item
    def melee(label,names,a,b,side='r',grip_t=-.04):
        a,b=Vector(a),Vector(b);axis=(b-a).normalized()
        return add(label,side,names,a+axis*grip_t,axis,target=direction((0,0,1),side),tip=b)
    if kind=='rifle':
        a,b=Vector((-.12,.145,.49)),Vector((.17,.145,.97));grip=a.lerp(b,.30)
        handle('Rifle_trigger_grip',grip,(1,0,0),.06,.009)
        item=add('primary','r',['Rifle_'],grip,b-a,target=forward,tip=b)
        result['supportOffset']=forward*.19
    elif kind=='greatsword':
        a,b=Vector((-.13,.15,.47)),Vector((.18,.15,1.13));axis=(b-a).normalized()
        # Longer wrapping on the existing hilt, blade unchanged; <10% total length.
        cylinder('Two_hand_pommel_wrap',(a-axis*.14)*h,(a-axis*.025)*h,h*.011,leather,rig,'spine_03',12)
        item=melee('primary',['Broad_greatsword','Two_hand_pommel_wrap'],a,b)
        result['supportOffset']=-item['axis']*.12
        result['weaponLengthChange']=.06
    elif kind=='axe':
        item=melee('primary',['Axe_'],(-.12,.15,.43),(.17,.15,1.08),grip_t=.11)
        result['supportOffset']=-item['axis']*.12
    elif kind in ['ward','tower']:
        handle('Shield_palm_handle',(-.08,.18,.66))
        shield_up=direction((0,0,1),'l');shield_front=direction((0,-1,0),'l')
        rotation=Matrix((shield_front.cross(shield_up),shield_front,shield_up)).transposed()
        shield_item=add('shield','l',['Round_ward','Tower_shield','Shield_bound_rim'],(-.08,.18,.66),(0,0,1),tip=(-.08,.18,1.01),rotation_override=rotation)
        # The shield surface is in front of the closed fist; the handle stays
        # in the palm, so fingers cannot emerge through the shield face.
        shift=rig.data.bones['hand_l'].matrix_local.to_3x3()@shield_front*.065
        for obj in bpy.context.scene.objects:
            if obj.type=='MESH' and obj.vertex_groups.get(shield_item['marker']):
                for vertex in obj.data.vertices:vertex.co+=shift
        add('shield_handle','l',['Shield_palm_handle'],(-.08,.18,.66),(1,0,0))
        if kind=='tower':item=melee('primary',['Shieldbearer_sword'],(.14,.14,.50),(.14,.14,.91))
        else:
            handle('Ward_handle',(.14,-.11,.66))
            item=add('primary','r',['Ward_focus','Ward_handle'],(.14,-.11,.66),(0,0,1),tip=(.14,-.11,.80))
    elif kind in ['daggers','twinblades']:
        for sign,side in [(-1,'l'),(1,'r')]:
            item=melee('secondary' if side=='l' else 'primary',['Left_blade' if sign<0 else 'Right_blade'],
                       (sign*.10,.14,.51),(sign*.23,.14,.83 if kind=='twinblades' else .69),side)
    elif kind=='cannon':
        a,b=Vector((-.11,.22,.55)),Vector((.18,.22,1.04));grip=a.lerp(b,.20)
        handle('Cannon_trigger_grip',grip,(1,0,0),.06,.012)
        item=add('primary','r',['Cannon_'],grip,b-a,target=forward,tip=b)
        result['supportOffset']=forward*.20
    elif kind=='bow':
        # Bow in left hand, nocked shaft in right. String is rebuilt after merge.
        for obj in list(bpy.context.scene.objects):
            if obj.name.startswith('Bow_string'):bpy.data.objects.remove(obj,do_unlink=True)
        handle('Bow_wrapped_grip',(-.26,.18,.73),(0,0,1),.07,.009)
        bow_up=(references['Pistol_Aim_Neutral']['r']@relative).inverted()@Vector((0,0,1))
        bow=add('bow','l',['Recurved_wood_bow','Bow_wrapped_grip'],(-.26,.18,.73),(0,0,1),target=bow_up,tip=(-.16,.18,1.08))
        # An actual held arrow, distinct from the six arrows in the quiver.
        cylinder('Nocked_arrow',Vector((0,0,0)),Vector((0,0,h*.38)),h*.0018,leather,rig,'spine_03',10)
        item=add('primary','r',['Nocked_arrow'],(0,0,.035),(0,0,1),target=forward,radius=.004,tip=(0,0,.38))
        result['supportOffset']=forward*.30
        # Left hand's shaft direction is vertical in the aiming calibration.
        relative=right['frame']@Matrix.Diagonal(Vector((1,-1,-1)))@left['frame'].inverted()
        result['relative']=relative
        # A V-shaped string: end vertices follow the left-hand bow while the
        # nock follows the right-hand arrow. No topology-changing simulation.
        nock=rig.data.bones['hand_r'].matrix_local@right['center']
        for z in [.38,1.08]:
            end=bow['sourceToRest']@(Vector((-.16,.18,z))*h)
            obj=cylinder('Drawn_bow_string',end,nock,h*.0013,leather,rig,'hand_l',8)
            left_group=obj.vertex_groups['hand_l'];right_group=obj.vertex_groups.new(name='hand_r')
            for vertex in obj.data.vertices:
                t=max(0,min(1,(vertex.co-end).dot(nock-end)/(nock-end).length_squared))
                left_group.add([vertex.index],1-t,'REPLACE');right_group.add([vertex.index],t,'REPLACE')
    elif kind=='chains':
        handle('Chain_cross_grip',(0,-.06,.68),(1,0,0),.22,.010)
        item=add('primary','r',['Bound_chain','Chain_cross_grip'],(0,-.06,.68),(1,0,0),tip=(.10,-.06,.45))
    elif kind=='gauntlets':
        # Knuckle guards were already bound to the actual hand bones.
        result['unarmed']=True
    elif kind in ['orbit','mirrors']:
        handle('Focus_handle',(0,.20,.55),(0,0,1),.09,.010)
        item=add('primary','r',['Focus_outer','Focus_inner','Polished_mirror','Focus_handle'],(0,.20,.55),(0,0,1),target=direction((0,0,1),clip='Idle_Loop'),tip=(0,.20,1.0))
    elif kind=='tools':
        item=melee('primary',['Wrench_grip','Wrench_jaw'],(-.16,.21,.46),(.08,.21,.94),grip_t=.08)
    elif kind in ['crystalstaff','lanternstaff','scythe','spear']:
        item=add('primary','r',['Carved_staff','Staff_binding','Faceted_quartz','Lantern_cage','Lantern_glass','Leaf_spearhead','Single_forged_scythe_blade'],
                 (.15,.13,.65),(0,0,1),target=up if result['twoHand'] else direction((0,0,1),clip='Idle_Loop'),tip=(.15,.13,1.30 if kind=='spear' else 1.14))
        if result['twoHand']:result['supportOffset']=-item['axis']*.14
    elif kind=='bombs':
        item=add('primary','r',['Held_bomb','Held_fuse'],(0,-.20,.65),(1,0,0),radius=.027,tip=(.01,-.20,.70))
    elif kind=='stonehammer':
        item=melee('primary',['Stone_hammer_haft','Chiseled_stone_head'],(-.14,.14,.4),(.14,.14,.98),grip_t=.16)
    else:raise RuntimeError('No grip specification '+kind)
    return result


def set_matrix(pose, desired, parent_matrix=None):
    if pose.parent:
        parent_matrix=parent_matrix if parent_matrix is not None else pose.parent.matrix
        pose.matrix_basis=(pose.bone.matrix_local.inverted()@pose.parent.bone.matrix_local@parent_matrix.inverted()@desired)
    else:pose.matrix_basis=pose.bone.matrix_local.inverted()@desired


def solve_arm(rig,side,wrist,rotation,pole):
    """Analytic two-bone IK: no stretching, deterministic elbow plane."""
    upper=rig.pose.bones['upperarm_'+side];lower=rig.pose.bones['lowerarm_'+side];hand=rig.pose.bones['hand_'+side]
    shoulder=upper.head.copy();a=upper.bone.length;b=lower.bone.length
    direction=wrist-shoulder;raw=direction.length
    distance=max(abs(a-b)+.0001,min(a+b-.0001,raw));direction.normalize()
    planar=pole-shoulder-direction*(pole-shoulder).dot(direction)
    if planar.length<.0001:planar=upper.matrix.to_3x3().col[0].cross(direction)
    planar.normalize()
    along=(distance*distance+a*a-b*b)/(2*distance)
    elbow=shoulder+direction*along+planar*math.sqrt(max(0,a*a-along*along))
    actual=shoulder+direction*distance
    matrices=[]
    for bone,start,end in [(upper,shoulder,elbow),(lower,elbow,actual)]:
        old=bone.matrix.to_quaternion()
        desired=(old@Vector((0,1,0))).rotation_difference((end-start).normalized())@old
        matrix=Matrix.LocRotScale(start,desired,Vector((1,1,1)))
        set_matrix(bone,matrix,matrices[-1] if matrices else None);matrices.append(matrix)
    matrix=Matrix.LocRotScale(actual,rotation,Vector((1,1,1)))
    set_matrix(hand,matrix,matrices[-1])
    return max(0,raw-(a+b-.0001)),elbow


def finger_pose(rig,side,frame,radius):
    """Create a closed cylindrical grip in hand local coordinates."""
    hand=rig.data.bones['hand_'+side]
    desired={hand.name:hand.matrix_local.copy()};channels={}
    axis=hand.matrix_local.to_3x3()@frame['axis']
    center=hand.matrix_local@frame['center']
    for finger in FINGERS:
        first=rig.data.bones[finger+'_01_'+side]
        base=first.head_local
        radial=base-center-axis*(base-center).dot(axis)
        if radial.length<.0001:radial=hand.matrix_local.to_3x3()@frame['normal']
        radial.normalize()
        first_dir=(first.tail_local-first.head_local).normalized()
        sign=1 if axis.cross(radial).dot(first_dir)>0 else -1
        if finger=='thumb':sign=-sign
        for segment in range(1,4):
            name=f'{finger}_{segment:02}_{side}';bone=rig.data.bones[name]
            parent=desired[bone.parent.name]
            head=(parent@bone.parent.matrix_local.inverted()@bone.matrix_local).translation
            t=(.75 if finger!='thumb' else .60)*segment
            direction=Quaternion(axis,sign*t)@radial
            shaft=center+axis*(base-center).dot(axis)
            target=shaft+direction*(radius+.006)
            delta=target-head
            if delta.length<1e-5:delta=first_dir
            rest_q=bone.matrix_local.to_quaternion()
            q=(rest_q@Vector((0,1,0))).rotation_difference(delta.normalized())@rest_q
            matrix=Matrix.LocRotScale(head,q,Vector((1,1,1)))
            desired[name]=matrix
            local=bone.matrix_local.inverted()@bone.parent.matrix_local@parent.inverted()@matrix
            channels[name]=local.to_quaternion()
    return channels


def make_socket(rig,name,bone,local_matrix):
    obj=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(obj)
    obj.empty_display_type='PLAIN_AXES';obj.empty_display_size=.04
    obj.parent=rig;obj.parent_type='BONE';obj.parent_bone=bone
    # Blender bone-parent objects use the bone tail, whereas the requested frame
    # is relative to the head. Keep the inverse explicit; exporter handles basis.
    obj.matrix_parent_inverse=Matrix.Identity(4)
    obj.matrix_basis=Matrix.Translation((0,-rig.data.bones[bone].length,0))@local_matrix
    obj['projectNGrip']=True
    return obj


def bake(body,rig,spec):
    scale=1.85/float(body['authoring_height']);scene=bpy.context.scene
    right=spec['hands']['r'];left=spec['hands']['l']
    primary=next((a for a in spec['attachments'] if a['label']=='primary'),None)
    finger_channels={}
    active_sides={a['side'] for a in spec['attachments']}
    if spec['twoHand']:active_sides.add('l')
    if spec.get('unarmed'):active_sides={'r','l'}
    for side in active_sides:
        radius=next((a['radius'] for a in spec['attachments'] if a['side']==side),.012/scale)
        finger_frame=dict(spec['hands'][side])
        attachment=next((a for a in spec['attachments'] if a['side']==side),None)
        if attachment and attachment['label'] not in ['shield','bow']:
            # Gun triggers have a transverse grip separate from the barrel.
            if spec['id'] not in ['hunter','gunner','archer']:finger_frame['axis']=attachment['axis']
        finger_channels.update(finger_pose(rig,side,finger_frame,radius))
    result={'version':1,'twoHand':spec['twoHand'],'contactClips':sorted(CONTACT) if spec['twoHand'] else [],
            'releasedClips':[],'lengthChangeFraction':spec['weaponLengthChange'],'clips':[],
            'attachments':[{'label':a['label'],'hand':'hand_'+a['side'],'marker':a['marker'],
                            'handLocalGrip':list(a['grip']),'handLocalAxis':list(a['axis']),
                            'radiusAuthoring':a['radius']} for a in spec['attachments']]}
    protected_names=[b.name for b in rig.pose.bones if not b.name.startswith(('upperarm_','lowerarm_','hand_','index_','middle_','ring_','pinky_','thumb_'))]
    if not spec['twoHand']:
        protected_names += [b.name for b in rig.pose.bones if b.name.startswith(('upperarm_','lowerarm_','hand_'))]
    for action in list(bpy.data.actions):
        if not action.name.startswith('Realistic_'):continue
        clip=action.name.removeprefix('Realistic_');contact=spec['twoHand'] and clip in CONTACT
        rig.animation_data.action=action;rig.animation_data.action_slot=action.slots[0]
        end=round(action.frame_range[1]);snapshots=[]
        for frame in range(end+1):
            scene.frame_set(frame);bpy.context.view_layer.update()
            snapshots.append({p.name:(p.matrix.copy(),p.rotation_quaternion.copy(),p.location.copy()) for p in rig.pose.bones})
        original=[];corrected=[];secondary=[];max_move=0;max_error=0;max_unreachable=0;protected_error=0;elbows=[];tip_displacements=[]
        for frame,snapshot in enumerate(snapshots):
            scene.frame_set(frame);bpy.context.view_layer.update()
            old=snapshot['hand_r'][0];original.append(old.translation.copy())
            if contact:
                rr=old.to_quaternion();lr=(old.to_3x3()@spec['relative']).to_quaternion()
                # Both wrist positions are an affine function of the primary
                # wrist, so alternating projection onto the two reach spheres
                # finds the nearest feasible shared grip without scaling limbs.
                delta=rr@(right['center']+spec['supportOffset'])-lr@left['center']
                sr=rig.pose.bones['upperarm_r'].head.copy();sl=rig.pose.bones['upperarm_l'].head.copy()
                lengths={s:sum(rig.data.bones[b+'_'+s].length for b in ['upperarm','lowerarm'])-.003 for s in ['r','l']}
                wrist=old.translation.copy()
                torso=rig.pose.bones['spine_03'].matrix@rig.data.bones['spine_03'].matrix_local.inverted()
                normal=(torso.to_3x3()@Vector((0,-1,0))).normalized()
                front=torso@Vector((0,-float(body['authoring_height'])*.135,float(body['authoring_height'])*.70))
                threshold=max(front.dot(normal)-(rr@right['center']).dot(normal),
                              front.dot(normal)-(delta+lr@left['center']).dot(normal))
                for iteration in range(96):
                    for center,radius in [(sr,lengths['r']),(sl-delta,lengths['l'])]:
                        offset=wrist-center
                        if offset.length>radius:wrist=center+offset.normalized()*radius
                    if wrist.dot(normal)<threshold:wrist+=normal*(threshold-wrist.dot(normal))
                max_move=max(max_move,(wrist-old.translation).length*scale)
                for side,point,rotation in [('r',wrist,rr),('l',wrist+delta,lr)]:
                    # Preserve the original bend plane; it is less likely to
                    # flip than a world-fixed pole through a tumbling torso.
                    pole=snapshot['lowerarm_'+side][0].translation
                    # A support elbow behind the torso can satisfy reach while
                    # sending the forearm through the chest. Bring the pole to
                    # the front/outside of the dressed torso before solving.
                    if pole.dot(normal)<front.dot(normal)-.06:
                        pole=pole+normal*(front.dot(normal)-.06-pole.dot(normal))
                    error,elbow=solve_arm(rig,side,point,rotation,pole)
                    max_unreachable=max(max_unreachable,error*scale)
                    if side=='l':elbows.append(elbow.copy())
                bpy.context.view_layer.update()
                actual=rig.pose.bones['hand_l'].matrix@left['center']
                target=rig.pose.bones['hand_r'].matrix@(right['center']+spec['supportOffset'])
                max_error=max(max_error,(actual-target).length*scale)
                for side in ['r','l']:
                    for name in ['upperarm_'+side,'lowerarm_'+side,'hand_'+side]:
                        pose=rig.pose.bones[name];pose.keyframe_insert('rotation_quaternion',frame=frame)
            for name,q in finger_channels.items():
                pose=rig.pose.bones[name];pose.rotation_quaternion=q;pose.keyframe_insert('rotation_quaternion',frame=frame)
            bpy.context.view_layer.update()
            for name in protected_names:
                protected_error=max(protected_error,max(abs(rig.pose.bones[name].matrix[r][c]-snapshot[name][0][r][c]) for r in range(4) for c in range(4)))
            corrected.append(rig.pose.bones['hand_r'].head.copy())
            secondary.append(rig.pose.bones['hand_l'].head.copy())
            if primary:
                tip_displacements.append(((rig.pose.bones['hand_r'].matrix@primary['tip'])-(old@primary['tip'])).length*scale)
        def velocities(points):return [(points[i]-points[i-1]).length*scale*30 for i in range(1,len(points))]
        raw_v=velocities(original);new_v=velocities(corrected);left_v=velocities(secondary)
        similarity=[]
        for i in range(1,len(original)):
            a=original[i]-original[i-1];b=corrected[i]-corrected[i-1]
            if min(a.length,b.length)*scale>.0002:similarity.append(a.normalized().dot(b.normalized()))
        row={'name':clip,'frames':end+1,'supportContactRequired':contact,
             'maxSupportErrorM':max_error,'maxUnreachableM':max_unreachable,
             'maxPrimaryDisplacementM':max_move,'protectedMatrixMaxError':protected_error,
             'trajectoryDirectionMeanCosine':sum(similarity)/len(similarity) if similarity else 1,
             'originalPrimarySpeedPeakFrame':max(range(len(raw_v)),key=lambda i:raw_v[i])+1 if raw_v else 0,
             'correctedPrimarySpeedPeakFrame':max(range(len(new_v)),key=lambda i:new_v[i])+1 if new_v else 0,
             'primaryMaxSpeedMps':max(new_v,default=0),'supportMaxSpeedMps':max(left_v,default=0),
             'maxWeaponTipChangeM':max(tip_displacements,default=0),
             'weaponTipChangeAtOriginalSpeedPeakM':tip_displacements[max(range(len(raw_v)),key=lambda i:raw_v[i])+1] if raw_v and tip_displacements else 0,
             'maxElbowStepM':max(((elbows[i]-elbows[i-1]).length*scale for i in range(1,len(elbows))),default=0)}
        if protected_error>1e-5 or max_unreachable>.001 or max_error>.001:
            raise RuntimeError('Grip contract failed '+spec['id']+'/'+clip+': '+str(row))
        result['clips'].append(row)
        if spec['twoHand'] and not contact:result['releasedClips'].append(clip)
    rig.animation_data.action=None
    for pose in rig.pose.bones:pose.matrix_basis.identity()
    bpy.context.view_layer.update()
    sockets=[]
    for item in spec['attachments']:
        name='Grip_primary' if item['label']=='primary' else 'Grip_'+item['label']
        sockets.append(make_socket(rig,name,'hand_'+item['side'],Matrix.Translation(item['grip'])))
        marker=body.vertex_groups[item['marker']]
        vertices=[v for v in body.data.vertices if any(g.group==marker.index and g.weight>.5 for g in v.groups)]
        bone_group=body.vertex_groups['hand_'+item['side']].index
        for vertex in vertices:
            weights=[(g.group,g.weight) for g in vertex.groups if body.vertex_groups[g.group].name in rig.data.bones]
            if len(weights)!=1 or weights[0][0]!=bone_group or abs(weights[0][1]-1)>1e-6:
                raise RuntimeError('Weapon vertex not rigidly hand-bound: '+item['marker'])
        # Independent exported-GLB test locates these bind-space surface samples.
        samples=[]
        for axis in range(3):
            for sign in [-1,1]:samples.append(max(vertices,key=lambda v:sign*v.co[axis]))
        row=next(r for r in result['attachments'] if r['marker']==item['marker'])
        row['rigidVertices']=len(vertices)
        row['bindSurfaceSamplesBlender']=[list(v.co) for v in samples]
    if spec['twoHand']:
        # Target rotation describes the full support HAND frame, while its
        # translation is the contact point. Palm node uses that same rotation.
        target=Matrix.LocRotScale(right['center']+spec['supportOffset'],spec['relative'].to_quaternion(),Vector((1,1,1)))
        sockets.append(make_socket(rig,'Grip_support','hand_r',target))
        sockets.append(make_socket(rig,'Grip_supportPalm','hand_l',Matrix.Translation(left['center'])))
        result['poleHint']='retain source elbow bend plane; use previous elbow projected perpendicular to shoulder-target direction'
    if spec.get('unarmed'):
        for side in ['r','l']:
            sockets.append(make_socket(rig,'Grip_gauntlet_'+side,'hand_'+side,Matrix.Translation(spec['hands'][side]['center'])))
    return result,sockets
