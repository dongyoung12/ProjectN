"""Local Blender/MPFB authoring helpers. Never changes user preferences."""
import sys
from pathlib import Path
import bpy
import bmesh
import json
import struct

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / '.utmp' / 'RealisticCharacters'
DATA = CACHE / 'user' / 'data'
OUT = ROOT / 'WebProto' / 'arena' / 'assets' / 'realistic'


def start_mpfb():
    sys.path.insert(0, str(CACHE / 'mpfb-src' / 'mpfb2-2.0.18' / 'src'))
    bpy.utils.extension_path_user = lambda *args, **kwargs: str(CACHE / 'user')
    import mpfb
    mpfb.get_preference = lambda name: {
        'mpfb_user_data': str(CACHE / 'user'), 'mh_auto_user_data': False,
    }.get(name)
    mpfb.register()
    from mpfb.services.humanservice import HumanService
    from mpfb.services.targetservice import TargetService
    return HumanService, TargetService


def material(name, color, metal=0.0, rough=0.65, image=None, alpha=False):
    mat = bpy.data.materials.new(name)
    mat.use_fake_user = True  # MPFB purges unused materials while importing assets.
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Roughness'].default_value = rough
    if image:
        node = mat.node_tree.nodes.new('ShaderNodeTexImage')
        node.image = bpy.data.images.load(str(image), check_existing=True)
        if max(node.image.size) > 2048:
            factor = 2048 / max(node.image.size)
            node.image.scale(round(node.image.size[0] * factor), round(node.image.size[1] * factor))
        if not alpha:
            (OUT/'textures').mkdir(parents=True, exist_ok=True)
            node.image.filepath_raw = str(OUT/'textures'/(Path(node.image.name).stem+'.jpg'))
            node.image.file_format = 'JPEG'
            node.image.save()
        mat.node_tree.links.new(node.outputs['Color'], shader.inputs['Base Color'])
        if alpha:
            mat.node_tree.links.new(node.outputs['Alpha'], shader.inputs['Alpha'])
            mat.surface_render_method = 'DITHERED'
            mat.use_backface_culling = False
    mat.diffuse_color = (*color, 1)
    return mat


def assign(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)


def remove_covered_skin(body):
    """Long-sleeved clothes cover everything except neck, head and hands."""
    allowed = {g.index for g in body.vertex_groups if
        g.name in ['head', 'neck_01', 'hand_l', 'hand_r'] or
        g.name.startswith(('index_', 'middle_', 'ring_', 'pinky_', 'thumb_'))}
    bm = bmesh.new(); bm.from_mesh(body.data)
    layer = bm.verts.layers.deform.active
    if layer is None: raise RuntimeError('Skin has no deformation weights')
    # Keep upper chest under collars so a V-neck never reveals a hollow body.
    collar = float(body.get('authoring_height', body.dimensions.z)) * .72
    hidden = [v for v in bm.verts if v.co.z < collar and
              sum(w for g, w in v[layer].items() if g in allowed) < .2]
    bmesh.ops.delete(bm, geom=hidden, context='VERTS')
    bm.to_mesh(body.data); bm.free()


def trim_at_height(obj, height, remove_below=True):
    bm=bmesh.new();bm.from_mesh(obj.data)
    bmesh.ops.bisect_plane(bm,geom=[*bm.verts,*bm.edges,*bm.faces],dist=.00001,
        plane_co=(0,0,height),plane_no=(0,0,1),clear_inner=remove_below,clear_outer=not remove_below)
    bm.to_mesh(obj.data);bm.free()


def finish_glb(file, identifier):
    data=file.read_bytes();size=struct.unpack_from('<I',data,12)[0]
    gltf=json.loads(data[20:20+size])
    gltf.setdefault('asset',{}).setdefault('extras',{}).update({
        'project':'ProjectN','characterId':identifier,'stage':'local_draft',
        'bodyHeightMeters':1.85,'sourceLicense':'CC0 inputs plus original ProjectN modeling',
        'combatReady':False})
    for mat in gltf.get('materials',[]):
        if any(word in mat.get('name','') for word in ['Hair_CC0','Eyebrows_CC0']):
            mat['alphaMode']='MASK';mat['alphaCutoff']=.5;mat['doubleSided']=True
    encoded=json.dumps(gltf,separators=(',',':'),ensure_ascii=True).encode()
    encoded+=b' '*((-len(encoded))%4)
    rest=data[20+size:]
    total=20+len(encoded)+len(rest)
    file.write_bytes(struct.pack('<4sII',b'glTF',2,total)+struct.pack('<I4s',len(encoded),b'JSON')+encoded+rest)


def fit_asset(human_service, body, folder, kind='Clothes'):
    files = list((DATA / folder).glob('*.mhclo'))
    if len(files) != 1:
        raise RuntimeError('Expected one mhclo in ' + folder)
    return human_service.add_mhclo_asset(str(files[0]), body, asset_type=kind,
        subdiv_levels=0, material_type='NONE', import_subrig=False)


def freeze_mesh(obj, rig):
    # Bake the phenotype and deletion masks, keeping deformation weights.
    for mod in obj.modifiers:
        if mod.type == 'SUBSURF':
            mod.levels = mod.render_levels = 0
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = bpy.data.meshes.new_from_object(evaluated, preserve_all_data_layers=True,
        depsgraph=bpy.context.evaluated_depsgraph_get())
    obj.modifiers.clear()
    obj.data = mesh
    deform = obj.modifiers.new('Skin', 'ARMATURE')
    deform.object = rig
    for face in mesh.polygons:
        face.use_smooth = True


def bind_rigid(obj, rig, bone):
    obj.parent = rig
    group = obj.vertex_groups.new(name=bone)
    group.add(list(range(len(obj.data.vertices))), 1, 'REPLACE')
    mod = obj.modifiers.new('Skin', 'ARMATURE')
    mod.object = rig


def bevel(obj, amount=0.006, segments=2):
    mod = obj.modifiers.new('Crafted edges', 'BEVEL')
    mod.width, mod.segments = amount, segments
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    for poly in obj.data.polygons:
        poly.use_smooth = True


def mesh_object(name, vertices, faces, mat, rig=None, bone=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    assign(obj, mat)
    if rig and bone:
        bind_rigid(obj, rig, bone)
    return obj
