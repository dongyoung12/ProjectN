"""Authored hand attachments and length-preserving arm contact, baked into GLB.

Seven two-handed characters and the two shield support arms may change poses.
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
    # Keep "along" pointing from wrist towards fingertips on BOTH hands.
    # Mirroring must reverse the transverse shaft axis, not finger direction;
    # reversing along made a geometrically attached left wrist fold backwards.
    if normal.dot(thumb-middle)<0:normal=-normal;across=-across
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
    torso_references={}
    for name in ['Sword_Idle','Idle_Loop','Pistol_Aim_Neutral']:
        action=bpy.data.actions['Realistic_'+name]
        rig.animation_data.action=action;rig.animation_data.action_slot=action.slots[0]
        bpy.context.scene.frame_set(0);bpy.context.view_layer.update()
        references[name]={s:rig.pose.bones['hand_'+s].matrix.to_3x3().copy() for s in ['r','l']}
        torso_references[name]=(rig.pose.bones['spine_03'].matrix@rig.data.bones['spine_03'].matrix_local.inverted()).to_3x3()
    rig.animation_data.action=None
    for pose in rig.pose.bones:pose.matrix_basis.identity()
    bpy.context.view_layer.update()
    def direction(world,side='r',clip='Sword_Idle'):
        return references[clip][side].inverted()@Vector(world)
    ready_axis=Vector((0,-.42,1)).normalized()
    up=direction(ready_axis)
    forward=direction((0,-1,0),clip='Pistol_Aim_Neutral')
    result['visualAxisLocal']=forward if identifier in ['hunter','gunner','archer'] else up
    result['bowUpLocal']=direction((0,0,1),clip='Pistol_Aim_Neutral')
    ranged=identifier in ['hunter','gunner','archer']
    reference='Pistol_Aim_Neutral' if ranged else 'Sword_Idle'
    result['heldRotation']=torso_references[reference].inverted()@references[reference]['r']
    # Shield geometry was calibrated against GLOBAL front/up. Applying the
    # current torso deformation directly makes its entire plane follow the
    # torso; subtracting the crouched calibration torso pitch tilts its upper
    # edge back into the chest during a roll.
    result['shieldRotation']=references['Sword_Idle']['l']
    if identifier in ['hunter','gunner']:
        normal=direction((0,0,1),clip='Pistol_Aim_Neutral')
        along=normal.cross(forward).normalized();normal=forward.cross(along).normalized()
        result['relative']=Matrix((forward,along,normal)).transposed()@left['frame'].inverted()
    elif identifier=='archer':
        axis=direction((0,0,1),clip='Pistol_Aim_Neutral');normal=forward
        along=normal.cross(axis).normalized()
        result['relative']=Matrix((axis,along,normal)).transposed()@left['frame'].inverted()
    relative=result['relative']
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
        target=frames[side]['axis'] if result['twoHand'] else direction(ready_axis,side)
        return add(label,side,names,a+axis*grip_t,axis,target=target,tip=b)
    if kind=='rifle':
        a,b=Vector((-.12,.145,.49)),Vector((.17,.145,.97));grip=a.lerp(b,.30)
        handle('Rifle_trigger_grip',grip,(1,0,0),.06,.009)
        item=add('primary','r',['Rifle_'],grip,b-a,target=right['along'],tip=b)
        result['supportOffset']=right['along']*(h*.116)
    elif kind=='greatsword':
        a,b=Vector((-.13,.15,.47)),Vector((.18,.15,1.13));axis=(b-a).normalized()
        # Longer wrapping on the existing hilt, blade unchanged; <10% total length.
        cylinder('Two_hand_pommel_wrap',(a-axis*.14)*h,(a-axis*.025)*h,h*.011,leather,rig,'spine_03',12)
        item=melee('primary',['Broad_greatsword','Two_hand_pommel_wrap'],a,b)
        result['supportOffset']=-item['axis']*(h*.073)
        result['weaponLengthChange']=.06
    elif kind=='axe':
        item=melee('primary',['Axe_'],(-.12,.15,.43),(.17,.15,1.08),grip_t=.11)
        result['supportOffset']=-item['axis']*(h*.073)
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
        a,b=Vector((-.11,.22,.55)),Vector((.18,.22,1.04));grip=a.lerp(b,.06)
        handle('Cannon_trigger_grip',grip,(1,0,0),.06,.012)
        item=add('primary','r',['Cannon_'],grip,b-a,target=right['along'],tip=b)
        result['supportOffset']=right['along']*(h*.123)
    elif kind=='bow':
        # Bow in left hand, nocked shaft in right. String is rebuilt after merge.
        for obj in list(bpy.context.scene.objects):
            if obj.name.startswith('Bow_string'):bpy.data.objects.remove(obj,do_unlink=True)
        handle('Bow_wrapped_grip',(-.26,.18,.73),(0,0,1),.07,.009)
        bow_up=left['axis']
        bow=add('bow','l',['Recurved_wood_bow','Bow_wrapped_grip'],(-.26,.18,.73),(0,0,1),target=bow_up,tip=(-.16,.18,1.08))
        # An actual held arrow, distinct from the six arrows in the quiver.
        cylinder('Nocked_arrow',Vector((0,0,0)),Vector((0,0,h*.38)),h*.0018,leather,rig,'spine_03',10)
        item=add('primary','r',['Nocked_arrow'],(0,0,.035),(0,0,1),target=right['along'],radius=.004,tip=(0,0,.38))
        result['supportOffset']=right['along']*(h*.185)
        # Left hand's shaft direction is vertical in the aiming calibration.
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
                 (.15,.13,.65),(0,0,1),target=right['axis'] if result['twoHand'] else direction((0,0,1),clip='Idle_Loop'),tip=(.15,.13,1.30 if kind=='spear' else 1.14))
        if result['twoHand']:result['supportOffset']=-item['axis']*(h*.086)
    elif kind=='bombs':
        item=add('primary','r',['Held_bomb','Held_fuse'],(0,-.20,.65),(1,0,0),radius=.027,tip=(.01,-.20,.70))
    elif kind=='stonehammer':
        item=melee('primary',['Stone_hammer_haft','Chiseled_stone_head'],(-.14,.14,.4),(.14,.14,.98),grip_t=.16)
    else:raise RuntimeError('No grip specification '+kind)
    if result['twoHand'] and identifier not in ['hunter','gunner','archer']:
        axis=next(a['axis'] for a in result['attachments'] if a['label']=='primary')
        normal=-right['normal'];normal=(normal-axis*normal.dot(axis)).normalized()
        along=normal.cross(axis).normalized()
        result['relative']=Matrix((axis,along,normal)).transposed()@left['frame'].inverted()
    return result


def set_matrix(pose, desired, parent_matrix=None):
    if pose.parent:
        parent_matrix=parent_matrix if parent_matrix is not None else pose.parent.matrix
        pose.matrix_basis=(pose.bone.matrix_local.inverted()@pose.parent.bone.matrix_local@parent_matrix.inverted()@desired)
    else:pose.matrix_basis=pose.bone.matrix_local.inverted()@desired


def solve_arm(rig,side,wrist,rotation,pole,state=None,fps=30):
    """Analytic two-bone IK: no stretching, deterministic elbow plane."""
    upper=rig.pose.bones['upperarm_'+side];lower=rig.pose.bones['lowerarm_'+side];hand=rig.pose.bones['hand_'+side]
    shoulder=upper.head.copy();a=upper.bone.length;b=lower.bone.length
    direction=wrist-shoulder;raw=direction.length
    distance=max(abs(a-b)+.0001,min(a+b-.0001,raw));direction.normalize()
    planar=pole-shoulder-direction*(pole-shoulder).dot(direction)
    if planar.length<.0001:planar=upper.matrix.to_3x3().col[0].cross(direction)
    planar.normalize()
    if state is not None:
        capped=False
        previous=state.get(side)
        if previous is not None:
            transported=previous['direction'].rotation_difference(direction)@previous['plane']
            transported-=direction*transported.dot(direction);transported.normalize()
            angle=math.atan2(direction.dot(transported.cross(planar)),max(-1,min(1,transported.dot(planar))))
            limit=math.radians(480/fps)
            capped=abs(angle)>limit
            planar=Quaternion(direction,max(-limit,min(limit,angle)))@transported
        state[side]={'direction':direction.copy(),'plane':planar.copy(),'capped':capped}
    along=(distance*distance+a*a-b*b)/(2*distance)
    radius=math.sqrt(max(0,a*a-along*along))
    actual=shoulder+direction*distance
    hand_direction=rotation@Vector((0,1,0))
    def wrist_bend(plane):
        e=shoulder+direction*along+plane*radius
        return math.degrees((actual-e).normalized().angle(hand_direction))
    if wrist_bend(planar)>115:
        ideal=-hand_direction+direction*hand_direction.dot(direction)
        if ideal.length>1e-6:
            ideal.normalize()
            angle=math.atan2(direction.dot(planar.cross(ideal)),max(-1,min(1,planar.dot(ideal))))
            if wrist_bend(ideal)<=115:
                lo=0.0;hi=1.0
                for _ in range(16):
                    mid=(lo+hi)*.5;p=Quaternion(direction,angle*mid)@planar
                    if wrist_bend(p)>115:lo=mid
                    else:hi=mid
                planar=Quaternion(direction,angle*hi)@planar
            else:planar=ideal
    if state is not None:state[side]['plane']=planar.copy()
    elbow=shoulder+direction*along+planar*radius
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


def natural_hand(frame,shaft,forearm,barrel=False):
    """Keep the weapon axis while choosing an anatomical wrist twist."""
    shaft=shaft.normalized()
    if barrel:
        along=shaft
        across=forearm-along*forearm.dot(along)
        if across.length<.001:across=along.orthogonal()
        across.normalize()
    else:
        across=shaft
        along=forearm-across*forearm.dot(across)
        if along.length<.001:along=across.orthogonal()
        along.normalize()
    normal=across.cross(along).normalized()
    return (Matrix((across,along,normal)).transposed()@frame['frame'].inverted()).to_quaternion()


def continuous_hand(candidate,axis,frame,previous,fps,forearm,barrel=False):
    if previous is None:return candidate
    transported=previous['axis'].rotation_difference(axis)@previous['rotation']
    control=frame['axis'] if barrel else frame['along']
    before=transported@control;after=candidate@control
    before=(before-axis*before.dot(axis)).normalized();after=(after-axis*after.dot(axis)).normalized()
    angle=math.atan2(axis.dot(before.cross(after)),max(-1,min(1,before.dot(after))))
    limit=math.radians(480/fps)
    limited=max(-limit,min(limit,angle))
    chosen=Quaternion(axis,limited)@transported
    # A rate limit must not preserve a backwards wrist after the forearm passes
    # a shaft-axis singularity. Move only as far as needed towards the natural
    # grip to keep wrist bend within 110 degrees, retaining the weapon axis.
    def bend(q):return math.degrees((q@Vector((0,1,0))).angle(forearm))
    if bend(chosen)>115 and bend(candidate)<115:
        lo=0.0;hi=1.0
        for _ in range(14):
            mid=(lo+hi)*.5;q=Quaternion(axis,limited+(angle-limited)*mid)@transported
            if bend(q)>115:lo=mid
            else:hi=mid
        chosen=Quaternion(axis,limited+(angle-limited)*hi)@transported
    return chosen


def reachable_wrist(wanted,c1,c2,a,b,normal,threshold):
    """Project into the convex reach lens and a feasible torso clearance."""
    first=c1+normal*a;second=c2+normal*b
    if (first-c2).length<=b:frontmost=first
    elif (second-c1).length<=a:frontmost=second
    else:
        centers=c2-c1;d=centers.length;axis=centers.normalized()
        if d>a+b:raise RuntimeError('Disjoint arm reach spheres')
        x=(a*a-b*b+d*d)/(2*d);circle=c1+axis*x
        radial=normal-axis*normal.dot(axis)
        if radial.length<1e-6:radial=axis.orthogonal()
        frontmost=circle+radial.normalized()*math.sqrt(max(0,a*a-x*x))
    requested=threshold;threshold=min(threshold,frontmost.dot(normal)-.002)
    wrist=wanted.copy()
    for _ in range(96):
        for center,radius in [(c1,a),(c2,b)]:
            offset=wrist-center
            if offset.length>radius:wrist=center+offset.normalized()*radius
    if max((wrist-c1).length-a,(wrist-c2).length-b)>.00001:wrist=frontmost.copy()
    if wrist.dot(normal)<threshold:
        amount=(threshold-wrist.dot(normal))/(frontmost.dot(normal)-wrist.dot(normal))
        wrist=wrist.lerp(frontmost,amount)
    return wrist,requested-threshold


def solve_contact(rig,body,spec,snapshot,virtual,torso,state,fps):
    right,left=spec['hands']['r'],spec['hands']['l']
    ranged=spec['id'] in ['hunter','gunner','archer']
    main_axis=virtual@spec['visualAxisLocal']
    support_axis=virtual@spec['bowUpLocal'] if spec['id']=='archer' else main_axis
    source_hand=snapshot['hand_r'][0]
    source_point=source_hand.translation+virtual@right['center']
    normal=(torso.to_3x3()@Vector((0,-1,0))).normalized()
    front=torso@Vector((0,-float(body['authoring_height'])*.135,float(body['authoring_height'])*.70))
    shoulders={s:snapshot['upperarm_'+s][0].translation for s in ['r','l']}
    lengths={s:sum(rig.data.bones[b+'_'+s].length for b in ['upperarm','lowerarm'])-.003 for s in ['r','l']}
    forearms={s:(snapshot['hand_'+s][0].translation-snapshot['lowerarm_'+s][0].translation).normalized() for s in ['r','l']}
    error=0;relaxation=0;elbows={}
    # Wrist twist and wrist origin are coupled by the off-center palm contact.
    # Iteration changes ONLY twist around the visual weapon axis, not its sweep.
    for iteration in range(10):
        rr=natural_hand(right,main_axis,forearms['r'],barrel=ranged)
        lr=natural_hand(left,support_axis,forearms['l'])
        rr=continuous_hand(rr,main_axis,right,state.get('hand_r'),fps,forearms['r'],barrel=ranged)
        lr=continuous_hand(lr,support_axis,left,state.get('hand_l'),fps,forearms['l'])
        offset=rr@spec['supportOffset']
        delta=rr@right['center']+offset-lr@left['center']
        threshold=max(front.dot(normal)-(rr@right['center']).dot(normal),front.dot(normal)-(delta+lr@left['center']).dot(normal))
        wrist,relaxation=reachable_wrist(source_point-rr@right['center'],shoulders['r'],shoulders['l']-delta,lengths['r'],lengths['l'],normal,threshold)
        local_state=state.copy()
        for side,point,rotation in [('r',wrist,rr),('l',wrist+delta,lr)]:
            pole=snapshot['lowerarm_'+side][0].translation
            if pole.dot(normal)<front.dot(normal)-.06:pole=pole+normal*(front.dot(normal)-.06-pole.dot(normal))
            unreachable,elbow=solve_arm(rig,side,point,rotation,pole,local_state,fps)
            error=max(error,unreachable);elbows[side]=elbow
            forearms[side]=(point-elbow).normalized()
    state.clear();state.update(local_state)
    state['hand_r']={'axis':main_axis.copy(),'rotation':rr.copy()}
    state['hand_l']={'axis':support_axis.copy(),'rotation':lr.copy()}
    return rr,lr,error,relaxation,elbows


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
    fps=120 if spec['twoHand'] else 30
    if fps!=30:
        # Dense contact keys limit the nonlinear gap between two interpolated
        # arm solutions. Multiply frame coordinates and FPS together: seconds,
        # clip duration and source motion timing stay exactly the same.
        ratio=fps/30
        for action in bpy.data.actions:
            if not action.name.startswith('Realistic_'):continue
            duration=(action.frame_range[1]-action.frame_range[0])/30
            for layer in action.layers:
                for strip in layer.strips:
                    for bag in strip.channelbags:
                        for curve in bag.fcurves:
                            for key in curve.keyframe_points:
                                key.co.x*=ratio;key.handle_left.x*=ratio;key.handle_right.x*=ratio
                            curve.update()
            assert abs((action.frame_range[1]-action.frame_range[0])/fps-duration)<1e-6
    scene.render.fps=fps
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
    result={'version':1,'frameRate':fps,'twoHand':spec['twoHand'],'contactClips':sorted(CONTACT) if spec['twoHand'] else [],
            'releasedClips':[],'lengthChangeFraction':spec['weaponLengthChange'],'clips':[],
            'attachments':[{'label':a['label'],'hand':'hand_'+a['side'],'marker':a['marker'],
                            'handLocalGrip':list(a['grip']),'handLocalAxis':list(a['axis']),
                            'radiusAuthoring':a['radius']} for a in spec['attachments']]}
    protected_names=[b.name for b in rig.pose.bones if not b.name.startswith(('upperarm_','lowerarm_','hand_','index_','middle_','ring_','pinky_','thumb_'))]
    shield=spec['id'] in ['warden','shieldbearer']
    if not spec['twoHand']:
        protected_names += [b.name for b in rig.pose.bones if b.name.startswith(('upperarm_','lowerarm_','hand_')) and not (shield and b.name.endswith('_l'))]
    for action in list(bpy.data.actions):
        if not action.name.startswith('Realistic_'):continue
        clip=action.name.removeprefix('Realistic_');contact=spec['twoHand'] and clip in CONTACT
        rig.animation_data.action=action;rig.animation_data.action_slot=action.slots[0]
        end=round(action.frame_range[1]);snapshots=[]
        for frame in range(end+1):
            scene.frame_set(frame);bpy.context.view_layer.update()
            snapshots.append({p.name:(p.matrix.copy(),p.rotation_quaternion.copy(),p.location.copy()) for p in rig.pose.bones})
        original=[];corrected=[];secondary=[];max_move=0;max_error=0;max_unreachable=0;protected_error=0;elbows=[];tip_displacements=[];max_front_relaxation=0;max_rotation_change=0;max_joint_gap=0;max_local_translation=0
        arm_state={};previous_arm_quaternions={};cap_frames=0;max_cap_elbow_difference=0
        for frame,snapshot in enumerate(snapshots):
            scene.frame_set(frame);bpy.context.view_layer.update()
            old=snapshot['hand_r'][0];original.append(old.translation.copy())
            if contact:
                torso=rig.pose.bones['spine_03'].matrix@rig.data.bones['spine_03'].matrix_local.inverted()
                hold=(clip in ['Idle_Loop','Sword_Idle','Walk_Loop','Jog_Fwd_Loop','Sprint_Loop'] or (spec['id'] in ['hunter','gunner','archer'] and clip=='Sword_Attack'))
                virtual=(torso.to_3x3()@spec['heldRotation']).to_quaternion() if hold else old.to_quaternion()
                rr,lr,error,relaxation,solved_elbows=solve_contact(rig,body,spec,snapshot,virtual,torso,arm_state,fps)
                max_unreachable=max(max_unreachable,error*scale)
                max_front_relaxation=max(max_front_relaxation,relaxation*scale)
                angle=old.to_quaternion().rotation_difference(rr).angle
                max_rotation_change=max(max_rotation_change,math.degrees(min(angle,2*math.pi-angle)))
                elbows.append(solved_elbows['l'].copy())
                if arm_state['l']['capped']:
                    cap_frames+=1
                    max_cap_elbow_difference=max(max_cap_elbow_difference,(solved_elbows['l']-snapshot['lowerarm_l'][0].translation).length*scale)
                bpy.context.view_layer.update()
                max_move=max(max_move,(rig.pose.bones['hand_r'].head-old.translation).length*scale)
                actual=rig.pose.bones['hand_l'].matrix@left['center']
                target=rig.pose.bones['hand_r'].matrix@(right['center']+spec['supportOffset'])
                max_error=max(max_error,(actual-target).length*scale)
                for side in ['r','l']:
                    for name in ['upperarm_'+side,'lowerarm_'+side,'hand_'+side]:
                        pose=rig.pose.bones[name]
                        previous=previous_arm_quaternions.get(name)
                        if previous is not None and previous.dot(pose.rotation_quaternion)<0:pose.rotation_quaternion.negate()
                        previous_arm_quaternions[name]=pose.rotation_quaternion.copy()
                        max_local_translation=max(max_local_translation,pose.location.length*scale)
                        for channel in ['location','rotation_quaternion','scale']:pose.keyframe_insert(channel,frame=frame)
                    max_joint_gap=max(max_joint_gap,(rig.pose.bones['lowerarm_'+side].head-rig.pose.bones['upperarm_'+side].tail).length*scale,
                                      (rig.pose.bones['hand_'+side].head-rig.pose.bones['lowerarm_'+side].tail).length*scale)
            elif shield:
                # The shield arm may turn/tuck its equipment while the attack
                # hand and all protected gameplay-facing motion stay intact.
                torso=rig.pose.bones['spine_03'].matrix@rig.data.bones['spine_03'].matrix_local.inverted()
                roll_carry=clip=='Roll'
                carry=Matrix.Rotation(math.pi/2,3,'Z') if roll_carry else Matrix.Identity(3)
                desired_rotation=(torso.to_3x3()@carry@spec['shieldRotation']).to_quaternion()
                hand=rig.pose.bones['hand_l'];wrist=hand.head.copy()
                normal=(torso.to_3x3()@Vector((1,0,0) if roll_carry else (0,-1,0))).normalized()
                front=torso@Vector((float(body['authoring_height'])*.18,0,float(body['authoring_height'])*.70) if roll_carry else (0,-float(body['authoring_height'])*.13,float(body['authoring_height'])*.70))
                threshold=front.dot(normal)-(desired_rotation@left['center']).dot(normal)
                shoulder=rig.pose.bones['upperarm_l'].head.copy()
                length=sum(rig.data.bones[b+'_l'].length for b in ['upperarm','lowerarm'])-.003
                for _ in range(48):
                    if wrist.dot(normal)<threshold:wrist+=normal*(threshold-wrist.dot(normal))
                    offset=wrist-shoulder
                    if offset.length>length:wrist=shoulder+offset.normalized()*length
                pole=snapshot['lowerarm_l'][0].translation+normal*.15
                solve_arm(rig,'l',wrist,desired_rotation,pole,arm_state,fps)
                for name in ['upperarm_l','lowerarm_l','hand_l']:
                    for channel in ['location','rotation_quaternion','scale']:rig.pose.bones[name].keyframe_insert(channel,frame=frame)
            for name,q in finger_channels.items():
                pose=rig.pose.bones[name];pose.rotation_quaternion=q;pose.keyframe_insert('rotation_quaternion',frame=frame)
            bpy.context.view_layer.update()
            for name in protected_names:
                protected_error=max(protected_error,max(abs(rig.pose.bones[name].matrix[r][c]-snapshot[name][0][r][c]) for r in range(4) for c in range(4)))
            corrected.append(rig.pose.bones['hand_r'].head.copy())
            secondary.append(rig.pose.bones['hand_l'].head.copy())
            if primary:
                tip_displacements.append(((rig.pose.bones['hand_r'].matrix@primary['tip'])-(old@primary['tip'])).length*scale)
        def velocities(points):return [(points[i]-points[i-1]).length*scale*fps for i in range(1,len(points))]
        raw_v=velocities(original);new_v=velocities(corrected);left_v=velocities(secondary)
        similarity=[]
        for i in range(1,len(original)):
            a=original[i]-original[i-1];b=corrected[i]-corrected[i-1]
            if min(a.length,b.length)*scale>.0002:similarity.append(a.normalized().dot(b.normalized()))
        row={'name':clip,'frames':end+1,'supportContactRequired':contact,
             'maxSupportErrorM':max_error,'maxUnreachableM':max_unreachable,
             'maxPrimaryDisplacementM':max_move,'protectedMatrixMaxError':protected_error,
             'maxPrimaryRotationCorrectionDegrees':max_rotation_change,'offhandShieldCorrection':shield,
             'poleCapFrames':cap_frames,'maxSourceElbowDifferenceAtCapM':max_cap_elbow_difference,
             'maxSolvedJointGapM':max_joint_gap,'maxLocalArmTranslationM':max_local_translation,
             'maxApproximateFrontPlaneRelaxationM':max_front_relaxation,
             'trajectoryDirectionMeanCosine':sum(similarity)/len(similarity) if similarity else 1,
             'originalPrimarySpeedPeakFrame':max(range(len(raw_v)),key=lambda i:raw_v[i])+1 if raw_v else 0,
             'correctedPrimarySpeedPeakFrame':max(range(len(new_v)),key=lambda i:new_v[i])+1 if new_v else 0,
             'originalPrimarySpeedPeakSeconds':(max(range(len(raw_v)),key=lambda i:raw_v[i])+1)/fps if raw_v else 0,
             'correctedPrimarySpeedPeakSeconds':(max(range(len(new_v)),key=lambda i:new_v[i])+1)/fps if new_v else 0,
             'correctedPrimarySpeedPeakNormalized':(max(range(len(new_v)),key=lambda i:new_v[i])+1)/max(1,end) if new_v else 0,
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
        inverse=rig.data.bones['hand_'+item['side']].matrix_local.inverted()
        row['handLocalSurfaceSamples']=[list(inverse@v.co) for v in samples]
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
