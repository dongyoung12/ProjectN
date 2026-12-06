"""Build the first dressed, rigged realistic character in an isolated Blender run."""
import json
import math
import random
import sys
from pathlib import Path
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import CACHE, DATA, OUT, start_mpfb, material, assign, fit_asset, freeze_mesh, bind_rigid, bevel, mesh_object, remove_covered_skin, trim_at_height, finish_glb
from retarget import bake_ual


def cylinder(name, a, b, radius, mat, rig, bone, vertices=12, end_radius=None):
    a, b = Vector(a), Vector(b)
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=radius,
        radius2=end_radius if end_radius is not None else radius,
        depth=(b-a).length, location=(a+b)/2)
    obj = bpy.context.object
    obj.name = name
    obj.rotation_euler = (b-a).to_track_quat('Z', 'Y').to_euler()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    assign(obj, mat)
    bevel(obj, min(radius * 0.18, 0.003))
    bind_rigid(obj, rig, bone)
    return obj


def box(name, center, size, mat, rig, bone, edge=0.004):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    obj = bpy.context.object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    assign(obj, mat)
    bevel(obj, edge, 3)
    bind_rigid(obj, rig, bone)
    return obj


def hunter_equipment(body, rig, mats):
    steel, brass, leather, cloth = mats
    h = body.get('authoring_height', body.dimensions.z)
    p = lambda x, y, z: (x*h, y*h, z*h)
    # An asymmetric short mantle with modeled folds and a leather edge.
    verts, faces = [], []
    rows, columns = 14, 24
    for row in range(rows):
        v = row/(rows-1)
        for col in range(columns):
            u = col/(columns-1)
            angle = (u-0.5)*2.15
            width = 0.17 + 0.11*v
            x = math.sin(angle)*width - 0.035
            y = 0.052 + math.cos(angle)*(.045 + v*.075) + .012*math.sin(u*40)*v
            z = .815-v*.29 + .025*math.sin(u*6)
            verts.append(p(x, y, z))
            if row and col:
                i = row*columns+col
                faces.append((i-columns-1, i-columns, i, i-1))
    cape = mesh_object('Hunter_asymmetric_weather_mantle', verts, faces, cloth)
    cape.parent = rig
    groups = {name: cape.vertex_groups.new(name=name) for name in ['spine_03', 'spine_02', 'pelvis']}
    for i in range(len(verts)):
        v = (i//columns)/(rows-1)
        upper = max(0, 1-v*1.3)
        groups['spine_03'].add([i], upper, 'REPLACE')
        groups['spine_02'].add([i], (1-upper)*.65, 'REPLACE')
        groups['pelvis'].add([i], (1-upper)*.35, 'REPLACE')
    mod = cape.modifiers.new('Skin', 'ARMATURE'); mod.object=rig
    # Broad diagonal bandolier and five stitched cartridge pouches.
    for i in range(15):
        t = i/14
        center = p(-.10+.22*t, -.115, .77-.17*t)
        obj = box('Hunter_bandolier_%02d'%i, center, p(.035,.012,.022), leather, rig, 'spine_03')
        if i in [3,5,7,9,11]:
            cylinder('Brass_cartridge', Vector(center)+Vector(p(0,-.018,-.014)),
                Vector(center)+Vector(p(0,-.018,.018)), h*.004, brass, rig, 'spine_03')
    # Belt, buckles and side pouch follow the pelvis.
    for sign in [-1, 1]:
        box('Leather_field_pouch', p(sign*.105,-.072,.52),p(.055,.045,.072),leather,rig,'pelvis',.009)
    box('Belt_buckle',p(0,-.10,.555),p(.045,.012,.03),brass,rig,'pelvis')
    # Long hunting firearm, carried on the back for silhouette inspection.
    a,b = Vector(p(-.12,.145,.49)),Vector(p(.17,.145,.97))
    axis=(b-a).normalized()
    cylinder('Rifle_steel_barrel',a.lerp(b,.36),b,h*.007,steel,rig,'spine_03',16)
    cylinder('Rifle_wooden_forestock',a.lerp(b,.24),a.lerp(b,.67),h*.013,leather,rig,'spine_03',12)
    cylinder('Rifle_leather_stock',a,a.lerp(b,.30),h*.026,leather,rig,'spine_03',8,end_radius=h*.013)
    for t in [.5,.72,.94]:
        cylinder('Rifle_barrel_band',a.lerp(b,t),a.lerp(b,t)+axis*h*.012,h*.010,brass,rig,'spine_03',16)
    box('Rifle_breech',a.lerp(b,.37),p(.035,.025,.055),steel,rig,'spine_03')
    # A visibly linked chain, offset from the thigh; no gameplay geometry.
    for i in range(18):
        t=i/17
        center=p(.12+.055*math.sin(math.pi*t),-.05,.54-.14*t)
        bpy.ops.mesh.primitive_torus_add(major_segments=10,minor_segments=4,
            location=center,major_radius=h*.009,minor_radius=h*.0018)
        obj=bpy.context.object;obj.name='Hunter_chain_%02d'%i
        obj.rotation_euler=(math.pi/2,0,math.pi/2 if i%2 else 0)
        bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
        assign(obj,steel);bind_rigid(obj,rig,'pelvis')


def set_stage(rig, name='hunter', render=True):
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.samples=24
    scene.cycles.use_denoising=True
    scene.render.resolution_x=900;scene.render.resolution_y=1000
    scene.render.resolution_percentage=100
    scene.world.color=(.12,.12,.12)
    world=scene.world
    world.node_tree.nodes.get('Background').inputs['Color'].default_value=(.12,.15,.2,1)
    world.node_tree.nodes.get('Background').inputs['Strength'].default_value=.4
    scene.view_settings.view_transform='AgX'
    bpy.ops.mesh.primitive_plane_add(size=200)
    plane=bpy.context.object;plane.name='Preview_floor'
    assign(plane,material('Preview_floor',(.055,.063,.07),rough=.8))
    for location,power,size in [((-3,-4,5),600,4),((3,-2,3),350,3),((1,3,4),700,3)]:
        bpy.ops.object.light_add(type='AREA',location=location)
        light=bpy.context.object;light.data.energy=power;light.data.shape='DISK';light.data.size=size
        light.rotation_euler=(Vector((0,0,1))-light.location).to_track_quat('-Z','Y').to_euler()
    bpy.ops.object.camera_add()
    camera=bpy.context.object;scene.camera=camera;camera.data.type='ORTHO'
    long_weapon=name in ['vanguard','breaker','reaper','lancer','elementalist','healer']
    camera.data.ortho_scale=3.3 if long_weapon else 2.65
    for view, location in [('front',(2.7,-5,2.3)),('back',(-2.4,5,2.2))]:
        camera.location=location
        camera.rotation_euler=(Vector((0,0,1.15 if long_weapon else .95))-camera.location).to_track_quat('-Z','Y').to_euler()
        target=OUT/'previews'/f'{name}-{view}.png'
        render_dir=CACHE/'renders';render_dir.mkdir(exist_ok=True)
        scene.render.filepath=str(render_dir/f'{name}-{view}.png')
        if render:
            bpy.ops.render.render(write_still=True)
            target.write_bytes(Path(scene.render.filepath).read_bytes())


def hold_hunter_rifle(body,rig):
    marker=body.vertex_groups.get('ProjectN_Rifle')
    if marker is None:raise RuntimeError('Missing rifle geometry marker')
    vertices=[v for v in body.data.vertices if any(g.group==marker.index and g.weight>.5 for g in v.groups)]
    if not vertices:raise RuntimeError('Empty rifle geometry marker')
    action=bpy.data.actions['Realistic_Pistol_Aim_Neutral']
    rig.animation_data.action=action;rig.animation_data.action_slot=action.slots[0]
    bpy.context.scene.frame_set(0);bpy.context.view_layer.update()
    hand=rig.pose.bones['hand_r'];h=body['authoring_height']
    palm=hand.head.lerp(hand.tail,.7)
    start=Vector((-.12,.145,.49))*h;end=Vector((.17,.145,.97))*h
    old_grip=start.lerp(end,.30)
    rotate=(end-start).normalized().rotation_difference(Vector((0,-1,0)))
    to_rest=hand.bone.matrix_local@hand.matrix.inverted()
    bone_groups={g.index:g for g in body.vertex_groups if g.name in rig.data.bones}
    for vertex in vertices:
        vertex.co=to_rest@(palm+rotate@(vertex.co-old_grip))
        for index in [group.group for group in vertex.groups if group.group in bone_groups]:
            bone_groups[index].remove([vertex.index])
        body.vertex_groups['hand_r'].add([vertex.index],1,'REPLACE')
    body.data.update()
    # A kinematic candidate is evidence for review, never an authored fire event.
    shoot=bpy.data.actions['Realistic_Pistol_Shoot']
    rig.animation_data.action=shoot;rig.animation_data.action_slot=shoot.slots[0]
    points=[]
    for frame in range(round(shoot.frame_range[1])+1):
        bpy.context.scene.frame_set(frame);points.append(hand.head.copy())
    velocities=[(points[i].y-points[i-1].y)*30 for i in range(1,len(points))]
    candidate=max(range(len(velocities)),key=lambda i:velocities[i])+1
    return {'clip':'Realistic_Pistol_Shoot','candidateFrame30Hz':candidate,
        'candidateSeconds':candidate/30,'candidateNormalized':candidate/max(1,len(points)-1),
        'method':'maximum backward right-wrist velocity along aim axis',
        'status':'hypothesis_only_not_a_fire_event_or_approved_PEAK',
        'grip':'initial right-palm calibration; left foregrip and shoulder contact need visual/combat QA'}


def main():
    identifier = sys.argv[sys.argv.index('--id')+1] if '--id' in sys.argv else 'hunter'
    config = next(row for row in json.loads((Path(__file__).parent/'roster.json').read_text(encoding='utf8')) if row['id']==identifier)
    OUT.mkdir(parents=True,exist_ok=True);(OUT/'previews').mkdir(exist_ok=True)
    H,T=start_mpfb()
    bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
    macro=T.get_default_macro_info_dict()
    macro.update(**{key:config[key] for key in ['gender','age','muscle','weight']},height=.55)
    body=H.create_human(scale=.1,macro_detail_dict=macro)
    body.name=identifier+'_body'
    body['authoring_height']=float(body.dimensions.z)
    rig=H.add_builtin_rig(body,'game_engine');rig.name=identifier+'_rig'
    skin_image=next((DATA/'skins'/config['skin']).glob('*diffuse*.png'))
    skin=material('Human_skin_CC0',(1,1,1),rough=.52,image=skin_image)
    assign(body,skin)
    cloth=material(identifier+'_woven_canvas',config['color'],rough=.86)
    leather=material('Worn_umber_leather',(.065,.026,.012),rough=.68)
    steel=material('Forged_steel',(.14,.17,.19),metal=.92,rough=.34)
    brass=material('Patinated_brass',(.26,.17,.065),metal=.78,rough=.43)
    from surfaces import add_surface
    for mat,kind in [(cloth,'cloth'),(leather,'leather'),(steel,'metal'),(brass,'metal')]:add_surface(mat,kind)
    clothes=[('rehmanpolanski_viking_pants',leather),('rehmanpolanski_viking_boots',leather)]
    if config['outfit']=='tunic':clothes.append(('rehmanpolanski_viking_tunic',cloth))
    elif config['outfit']=='robe':clothes.append(('donitz_monk_robe',cloth))
    elif config['outfit']=='armor':
        clothes.append(('rehmanpolanski_viking_tunic',cloth))
    if config.get('hood'):clothes.append(('donitz_monk_robe_hood',cloth))
    if config.get('helmet'):clothes.append(({'corinthian':'grinsegold_corinthian_helmet','templar':'javherre_casco_caballero_templario_templar_knight_helmet'}[config['helmet']],steel))
    for folder,mat in clothes:
        obj=fit_asset(H,body,'clothes/'+folder);assign(obj,mat)
    if not config.get('helmet') and not config.get('hood'):
        hair_name=config['hair']
        hair=fit_asset(H,body,'hair/'+hair_name,'Hair')
        assign(hair,material('Hair_CC0',(.07,.04,.02),rough=.85,image=DATA/'hair'/hair_name/(hair_name+'_diffuse.png'),alpha=True))
    brows=fit_asset(H,body,'eyebrows/eyebrow001','Eyebrows')
    assign(brows,material('Eyebrows_CC0',(.07,.04,.02),image=DATA/'eyebrows/eyebrow001/eyebrow001.png',alpha=True))
    eyes=fit_asset(H,body,'eyes/low-poly','Eyes')
    assign(eyes,material('Eyes',(1,1,1),rough=.28,image=DATA/'eyes/materials/brown_eye.png'))
    for obj in list(bpy.context.scene.objects):
        if obj.type=='MESH':freeze_mesh(obj,rig)
    for obj in bpy.context.scene.objects:
        if obj.type=='MESH' and any(part in obj.name for part in ['.rehmanpolanski_viking_tunic','.donitz_monk_robe']):
            for vertex in obj.data.vertices:vertex.co+=vertex.normal*.008
    if config['outfit']=='robe':
        # Combat coats end above the knee; a floor-length robe cannot track
        # independent animated legs without cloth simulation.
        for obj in list(bpy.context.scene.objects):
            if obj.type!='MESH':continue
            if '.donitz_monk_robe' in obj.name and 'hood' not in obj.name:
                trim_at_height(obj,body['authoring_height']*.43)
                for vertex in obj.data.vertices:
                    if vertex.co.z<body['authoring_height']*.62:
                        vertex.co.x*=1.09;vertex.co.y*=1.09
            if '.rehmanpolanski_viking_pants' in obj.name:
                trim_at_height(obj,body['authoring_height']*.45,remove_below=False)
    remove_covered_skin(body)
    if identifier=='hunter':hunter_equipment(body,rig,[steel,brass,leather,cloth])
    else:
        from equipment import equip
        equip(config,body,rig,[steel,brass,leather,cloth])
    clips=bake_ual(rig)
    from grips import prepare, bake as bake_grips
    grip_spec=prepare(config,body,rig)
    meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
    # Preserve character proportions; normalize only the exported visual root.
    vertices=[o.matrix_world@v.co for o in meshes if not any(g.name.startswith('ProjectN_Grip_') for g in o.vertex_groups) for v in o.data.vertices]
    min_z=min(v.z for v in vertices);max_z=max(v.z for v in vertices)
    factor=1.85/body['authoring_height']
    # Preserve heads and fingers; simplify covered cloth/boots and small gear.
    for obj in meshes:
        tris=sum(len(p.vertices)-2 for p in obj.data.polygons)
        if obj != body and tris>1000 and 'Hair' not in obj.name and 'short' not in obj.name:
            dec=obj.modifiers.new('Game_LOD','DECIMATE');dec.ratio=.55
            bpy.context.view_layer.objects.active=obj
            bpy.ops.object.modifier_apply(modifier=dec.name)
    # Merge materials/weights into one skin so many small modeled parts do not
    # create dozens of separately animated render objects.
    bpy.ops.object.select_all(action='DESELECT')
    for obj in meshes:obj.select_set(True)
    bpy.context.view_layer.objects.active=body
    bpy.ops.object.join()
    meshes=[body]
    bone_groups={group.index:group for group in body.vertex_groups if group.name in rig.data.bones}
    for vertex in body.data.vertices:
        weights=sorted([(part.group,part.weight) for part in vertex.groups if part.group in bone_groups and part.weight>0],key=lambda pair:pair[1],reverse=True)
        if not weights:raise RuntimeError('Unweighted exported vertex: '+str(vertex.index))
        keep=weights[:4];total=sum(weight for _,weight in keep)
        for group,_ in weights[4:]:bone_groups[group].remove([vertex.index])
        for group,weight in keep:bone_groups[group].add([vertex.index],weight/total,'REPLACE')
    grip_report,sockets=bake_grips(body,rig,grip_spec)
    timing=None
    rig.scale=(factor,)*3
    rig.location.z=-min_z*factor
    bpy.context.scene.frame_set(0)
    melee=identifier in ['vanguard','breaker','warden','shade','binder','dancer','engineer','reaper','shieldbearer','lancer','geomancer']
    idle=bpy.data.actions['Realistic_Sword_Idle' if melee else 'Realistic_Idle_Loop']
    rig.animation_data.action=idle
    if idle.slots:rig.animation_data.action_slot=idle.slots[0]
    bpy.context.view_layer.update()
    for image in bpy.data.images:
        if image.source=='FILE':image.pack()
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True)
    for obj in meshes:obj.select_set(True)
    for obj in sockets:obj.select_set(True)
    bpy.context.view_layer.objects.active=rig
    bpy.ops.export_scene.gltf(filepath=str(OUT/(identifier+'.glb')),export_format='GLB',use_selection=True,
        export_animations=True,export_animation_mode='ACTIONS',export_all_influences=False,
        export_optimize_animation_size=True,
        export_skins=True,export_morph=False,export_apply=False,export_image_format='AUTO')
    finish_glb(OUT/(identifier+'.glb'),identifier)
    tris=sum(len(p.vertices)-2 for o in meshes for p in o.data.polygons)
    report={'id':identifier,'name':config['name'],'stage':'local_draft_unreviewed','signature':config['signature'],'triangles':tris,'meshes':len(meshes),
        'materials':len({m for o in meshes for m in o.data.materials}),
        'bones':[b.name for b in rig.data.bones], 'clips':clips,'visualHeight':1.85,
        'bytes':(OUT/(identifier+'.glb')).stat().st_size,
        'source':'MakeHuman CC0 core/system assets; RehmanPolanski/Donitz/MatCreator/grinsegold/javherre CC0 clothes as used; original ProjectN equipment and surfaces',
        'animationSource':'Quaternius official Universal Animation Library Standard, upload 17958403',
        'animationSourceSha256':'69591853d817488edaa8fd9bf8fc1d821eaeaf789f8627b3cd23b41c4ed67997',
        'equipmentPose':'hand_bound_baked_grips',
        'grip':grip_report,
        'timingMeasurement':timing,
        'limitations':['Runtime blending contact and primary-only visual peak mapping require Claude verification',
                        'Pistol family remains a visual substitute for bow and bomb actions; no new weapon-specific clips',
                        'Foot contact and extreme garment intersections need combat review']}
    (OUT/(identifier+'-report.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
    set_stage(rig,name=identifier,render='--no-render' not in sys.argv)
    bpy.context.preferences.filepaths.file_preview_type='NONE'
    bpy.ops.wm.save_as_mainfile(filepath=str(CACHE/(identifier+'.blend')),compress=True)
    print('PROJECTN_BUILD',json.dumps(report,ensure_ascii=False))


if __name__=='__main__':main()
