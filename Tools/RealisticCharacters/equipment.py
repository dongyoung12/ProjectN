"""Original concept-specific weapons and equipment modeled in Blender."""
import math
import bpy
from mathutils import Vector
from mathutils.kdtree import KDTree
from common import assign, bind_rigid, bevel, mesh_object, material
from build import cylinder, box


def equip(config, body, rig, mats):
    steel, brass, leather, cloth = mats
    h=body.get('authoring_height',body.dimensions.z)
    p=lambda x,y,z:Vector((x*h,y*h,z*h))
    kind=config['gear']
    def rod(name,a,b,r=.009,mat=steel,bone='spine_03'):
        return cylinder(name,p(*a),p(*b),r*h,mat,rig,bone,12)
    def block(name,c,size,mat=leather,bone='spine_03'):
        return box(name,p(*c),p(*size),mat,rig,bone,.004)
    def blade(name,a,b,width=.045,mat=steel):
        a,b=p(*a),p(*b);axis=(b-a).normalized()
        side=axis.cross(Vector((0,1,0))).normalized()*width*h
        normal=axis.cross(side).normalized()*h*.004
        c=a.lerp(b,.12);d=a.lerp(b,.8)
        vertices=[a-side*.6,a+side*.6,c+side,d+side*.55,b,d-side*.55,c-side]
        front=[v+normal for v in vertices];back=[v-normal for v in vertices]
        count=len(vertices);faces=[tuple(range(count)),tuple(range(count*2-1,count-1,-1))]
        faces.extend((i,(i+1)%count,(i+1)%count+count,i+count) for i in range(count))
        obj=mesh_object(name,[*front,*back],faces,mat,rig,'spine_03')
        bevel(obj,h*.0015,2)
        rod(name+'_grip',tuple(a/h-axis*.08),tuple(a/h),.012,leather)
        rod(name+'_guard',tuple((a-side*1.7)/h),tuple((a+side*1.7)/h),.007,brass)
        return obj
    def shield(name,wide=.19,tall=.34,round_shape=False):
        vertices=[]
        steps=32 if round_shape else 8
        vertices.append(p(-.08,.18,.66))
        for i in range(steps):
            angle=i*2*math.pi/steps
            vertices.append(p(-.08+wide*math.cos(angle),.13,.66+tall*math.sin(angle)))
        obj=mesh_object(name,vertices,[(0,1+i,1+(i+1)%steps) for i in range(steps)],steel,rig,'spine_03')
        for i in range(steps):
            a=vertices[1+i];b=vertices[1+(i+1)%steps]
            cylinder('Shield_bound_rim',a,b,h*.006,brass,rig,'spine_03',8)
    def ring(name,center,radius,mat=brass,tilt=math.pi/2,segments=40,tube=6):
        bpy.ops.mesh.primitive_torus_add(major_segments=segments,minor_segments=tube,
            location=p(*center),major_radius=h*radius,minor_radius=h*.004)
        obj=bpy.context.object;obj.name=name;obj.rotation_euler.x=tilt
        bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
        assign(obj,mat);bind_rigid(obj,rig,'spine_03')
    def staff(top='plain'):
        rod('Carved_staff',(.15,.13,.12),(.15,.13,1.14),.010,leather)
        for z in [.28,.75,1.02]:rod('Staff_binding',(.15,.13,z),(.15,.13,z+.018),.014,brass)
        if top=='crystal':
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=h*.052,location=p(.15,.13,1.14))
            obj=bpy.context.object;obj.name='Faceted_quartz';obj.scale=(.5,.5,1.6)
            bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
            assign(obj,brass);bind_rigid(obj,rig,'spine_03')
        if top=='lantern':
            block('Lantern_cage',(.15,.13,1.10),(.075,.07,.10),brass)
            block('Lantern_glass',(.15,.17,1.10),(.05,.012,.07),steel)
        if top=='spear':blade('Leaf_spearhead',(.15,.13,1.08),(.15,.13,1.30),.022)
        if top=='scythe':
            vertices=[];faces=[];steps=25
            for layer in [-1,1]:
                for i in range(steps):
                    t=i/(steps-1);center=Vector((.15-.40*t,.13+layer*.002,1.10+.10*math.sin(t*math.pi)))
                    width=.035*(1-t)**.65
                    vertices.extend([p(*(center+Vector((0,0,width)))),p(*(center-Vector((0,0,width))))])
            side=steps*2
            for i in range(steps-1):
                a=i*2;b=a+2
                faces.extend([(a,b,b+1,a+1),(side+a+1,side+b+1,side+b,side+a),
                              (a,side+a,side+b,b),(a+1,b+1,side+b+1,side+a+1)])
            obj=mesh_object('Single_forged_scythe_blade',vertices,faces,steel,rig,'spine_03')
            for face in obj.data.polygons:face.use_smooth=True
    def pack(w=.17,d=.075,t=.21):
        block('Field_backpack',(0,.15,.68),(w,d,t))
        for x in [-w*.33,w*.33]:block('Backpack_buckle',(x,.195,.69),(.018,.009,.08),brass)
    def shoulder(side=1):
        # A curved, riveted shell instead of a solid primitive block.
        vertices=[];faces=[]
        for row in range(5):
            for col in range(12):
                angle=col/11*math.pi
                vertices.append(p(side*(.09+row*.012),.01+.055*math.cos(angle),.79+.027*math.sin(angle)-row*.003))
                if row and col:
                    i=row*12+col;faces.append((i-13,i-12,i,i-1))
        obj=mesh_object('Riveted_shoulder_shell',vertices,faces,steel,rig,'spine_03')
        for face in obj.data.polygons:face.use_smooth=True

    if config['outfit']=='armor':
        for suffix in ['l','r']:
            for bone_name,start,end,r1,r2 in [
                ('lowerarm_'+suffix,.20,.96,.042,.030),
                ('calf_'+suffix,.18,.86,.055,.043),
                ('upperarm_'+suffix,0,.23,.064,.058)]:
                bone=rig.data.bones[bone_name]
                a=bone.head_local.lerp(bone.tail_local,start)
                b=bone.head_local.lerp(bone.tail_local,end)
                cylinder('Forged_articulated_'+bone_name,a,b,h*r1,steel,rig,bone_name,16,end_radius=h*r2)
        vertices=[];faces=[]
        width=.08+.025*config['weight']+.010*config['muscle']
        for row in range(9):
            t=row/8
            for col in range(17):
                angle=(col/16-.5)*2.7
                x=math.sin(angle)*width*(1-.18*t)
                y=-.045-.075*math.cos(angle)-.006*(1-abs(col/8-1))
                z=.80-t*.20
                vertices.append(p(x,y,z))
                if row and col:
                    i=row*17+col;faces.append((i-18,i-17,i,i-1))
        obj=mesh_object('Forged_curved_breastplate',vertices,[tuple(reversed(face)) for face in faces],steel,rig,'spine_03')
        tunic=next((o for o in bpy.context.scene.objects if o.type=='MESH' and '.rehmanpolanski_viking_tunic' in o.name),None)
        if tunic:
            # Fit the plate to the actual dressed torso rather than guessing
            # a fixed chest depth for every body shape. Transfer the garment's
            # deformation weights so the fitted gap stays consistent in poses.
            bpy.context.view_layer.update()
            inverse=tunic.matrix_world.inverted()
            tree=KDTree(len(tunic.data.vertices))
            for vertex in tunic.data.vertices:tree.insert(tunic.matrix_world@vertex.co,vertex.index)
            tree.balance()
            source_groups={g.index:g.name for g in tunic.vertex_groups if g.name in rig.data.bones}
            for vertex in obj.data.vertices:
                world=obj.matrix_world@vertex.co
                origin=inverse@Vector((world.x,-h,world.z))
                direction=(inverse.to_3x3()@Vector((0,1,0))).normalized()
                hit,point,normal,face=tunic.ray_cast(origin,direction)
                if hit:
                    surface=tunic.matrix_world@point;world.y=surface.y-.009
                    vertex.co=obj.matrix_world.inverted()@world
                    _,index,_=tree.find(surface)
                    weights=[(source_groups[g.group],g.weight) for g in tunic.data.vertices[index].groups if g.group in source_groups and g.weight>0]
                    weights=sorted(weights,key=lambda pair:pair[1],reverse=True)[:4]
                    if weights:
                        for group in obj.vertex_groups:group.remove([vertex.index])
                        total=sum(weight for _,weight in weights)
                        for name,weight in weights:
                            group=obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)
                            group.add([vertex.index],weight/total,'REPLACE')
            obj.data.update()
        for face in obj.data.polygons:face.use_smooth=True

    # Belt, seams and contrasting hardware are shared construction details.
    block('Leather_belt_buckle',(0,-.105,.55),(.042,.016,.03),brass,'pelvis')
    if kind in ['greatsword','axe','gauntlets','stonehammer','tower']:shoulder();shoulder(-1)
    if kind=='greatsword':blade('Broad_greatsword',(-.13,.15,.47),(.18,.15,1.13),.035)
    elif kind=='axe':
        rod('Axe_haft',(-.12,.15,.43),(.17,.15,1.08),.014,leather)
        blade('Axe_forward_edge',(.12,.15,.9),(.34,.15,1.06),.065)
        blade('Axe_rear_hook',(.12,.15,.93),(-.015,.15,1.0),.035)
    elif kind in ['ward','tower']:
        shield('Round_ward' if kind=='ward' else 'Tower_shield',wide=.16 if kind=='ward' else .21,
            tall=.17 if kind=='ward' else .35,round_shape=kind=='ward')
        if kind=='ward':ring('Ward_focus',(.14,-.11,.72),.07)
        else:blade('Shieldbearer_sword',(.14,.14,.50),(.14,.14,.91),.025)
    elif kind=='bow':
        points=[]
        for i in range(23):
            t=i/22;points.append((-.16-.10*math.sin(t*math.pi),.18,.38+.7*t))
        for a,b in zip(points,points[1:]):rod('Recurved_wood_bow',a,b,.007,leather)
        rod('Bow_string',points[0],points[-1],.0015,brass)
        rod('Leather_quiver',(.12,.16,.55),(.16,.16,.85),.04,leather)
        for i in range(6):rod('Arrow_%d'%i,(.105+i*.012,.17,.62),(.15+i*.012,.17,.98),.002,leather)
    elif kind in ['daggers','twinblades']:
        for sign in [-1,1]:blade('Left_blade' if sign<0 else 'Right_blade',(sign*.10,.14,.51),(sign*.23,.14,.83 if kind=='twinblades' else .69),.02)
    elif kind=='cannon':
        pack(.21,.10,.22)
        rod('Cannon_bronze_body',(-.11,.22,.55),(.15,.22,.98),.045,steel)
        rod('Cannon_muzzle',(.13,.22,.95),(.18,.22,1.04),.053,brass)
        for x in [-.13,.13]:rod('Shell_canister',(x,-.12,.62),(x,-.12,.75),.027,brass)
    elif kind=='chains':
        for sign in [-1,1]:
            for i in range(24):
                t=i/23;center=(sign*(.10+.06*math.sin(t*math.pi)),-.06,.68-t*.23)
                ring('Bound_chain',center,.009,steel,tilt=math.pi/2 if i%2 else 0,segments=10,tube=4)
    elif kind=='gauntlets':
        for suffix in ['l','r']:
            bone=rig.data.bones['lowerarm_'+suffix]
            cylinder('Reinforced_forearm',bone.head_local,bone.tail_local,h*.054,steel,rig,bone.name,12)
            palm=rig.data.bones['hand_'+suffix]
            cylinder('Heavy_knuckle_guard',palm.head_local,palm.tail_local,h*.053,brass,rig,palm.name,10)
    elif kind in ['orbit','mirrors']:
        ring('Focus_outer_ring',(0,.20,.77),.22 if kind=='orbit' else .16)
        ring('Focus_inner_ring',(0,.20,.77),.15 if kind=='orbit' else .09,steel)
        if kind=='mirrors':
            for x,z in [(-.18,.77),(.18,.77),(0,1.0)]:block('Polished_mirror',(x,.23,z),(.085,.008,.12),steel)
    elif kind=='tools':
        pack(.18,.08,.22)
        rod('Wrench_grip',(-.16,.21,.46),(.08,.21,.94),.015,steel)
        ring('Wrench_jaw',(.08,.21,.94),.045,steel)
        for x in [-.04,.04]:ring('Goggle_lens',(x,-.04,.94),.023,brass)
        block('Tool_roll',(.15,-.05,.53),(.08,.05,.12),leather,'pelvis')
    elif kind in ['crystalstaff','lanternstaff','scythe','spear']:
        staff({'crystalstaff':'crystal','lanternstaff':'lantern','scythe':'scythe','spear':'spear'}[kind])
    elif kind=='bombs':
        pack(.17,.09,.16)
        for x,z in [(-.1,.68),(.1,.68),(-.1,.57),(.1,.57)]:
            bpy.ops.mesh.primitive_uv_sphere_add(segments=12,ring_count=8,radius=h*.035,location=p(x,-.12,z))
            obj=bpy.context.object;obj.name='Cast_iron_bomb'
            bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
            assign(obj,steel);bind_rigid(obj,rig,'spine_03')
            rod('Bomb_fuse',(x,-.12,z+.03),(x+.012,-.12,z+.055),.003,leather)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=10,radius=h*.027,location=p(0,-.20,.65))
        obj=bpy.context.object;obj.name='Held_bomb'
        bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
        assign(obj,steel);bind_rigid(obj,rig,'spine_03')
        rod('Held_fuse',(0,-.20,.675),(.01,-.20,.70),.003,leather)
    elif kind=='stonehammer':
        stone=material('Weathered_sandstone',(.16,.12,.075),metal=0,rough=.94)
        from surfaces import add_surface
        add_surface(stone,'leather')
        rod('Stone_hammer_haft',(-.14,.14,.4),(.14,.14,.98),.018,leather)
        block('Chiseled_stone_head',(.14,.14,.98),(.27,.10,.12),stone)
        for x in [-.07,.07]:block('Back_slate',(x,.17,.71),(.11,.035,.28),stone)
