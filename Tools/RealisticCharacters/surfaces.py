"""Original, deterministic textile/leather PBR maps; no third-party imagery."""
import struct
import zlib
import numpy as np
import bpy
from common import OUT


def png(file, array):
    array = np.asarray(array, dtype=np.uint8)
    if array.ndim == 2: array = np.repeat(array[..., None], 3, axis=2)
    height, width, channels = array.shape
    def chunk(kind, data):
        return struct.pack('!I', len(data)) + kind + data + struct.pack('!I', zlib.crc32(kind + data))
    data = b''.join(b'\0' + row.tobytes() for row in array)
    file.write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('!2I5B', width,height,8,2,0,0,0))
        + chunk(b'IDAT', zlib.compress(data)) + chunk(b'IEND', b''))


def add_surface(mat, kind='cloth'):
    folder = OUT/'textures'; folder.mkdir(parents=True, exist_ok=True)
    seed=zlib.crc32(mat.name.encode())
    rng=np.random.default_rng(seed)
    size=256
    y,x=np.mgrid[:size,:size]
    fine=rng.random((size,size))
    coarse=rng.random((16,16)).repeat(16,0).repeat(16,1)
    for _ in range(8):coarse=(coarse+np.roll(coarse,1,0)+np.roll(coarse,-1,0)+np.roll(coarse,1,1)+np.roll(coarse,-1,1))/5
    if kind=='cloth':
        weave=(np.sin(x*np.pi/2)*np.cos(y*np.pi/2))*.06
        height=weave+fine*.018
        factor=.72+coarse*.35+weave
    elif kind=='leather':
        height=coarse*.16+fine*.025
        factor=.6+coarse*.65+fine*.04
    else:
        height=fine*.006+np.sin(y*1.3)*.003
        factor=.8+fine*.13+coarse*.12
    shader=mat.node_tree.nodes.get('Principled BSDF')
    linear=np.array(shader.inputs['Base Color'].default_value[:3])
    rgb=np.clip(np.power(np.clip(linear[None,None,:]*factor[...,None],0,1),1/2.2)*255,0,255)
    normal=np.stack((-np.gradient(height,axis=1)*2,-np.gradient(height,axis=0)*2,np.ones_like(height)),axis=2)
    normal/=np.linalg.norm(normal,axis=2,keepdims=True)
    rough=np.clip((shader.inputs['Roughness'].default_value+(coarse-.5)*.18)*255,0,255)
    for label,pixels,socket in [('color',rgb,'Base Color'),('normal',(normal*.5+.5)*255,'Normal'),('roughness',rough,'Roughness')]:
        file=folder/f'{mat.name}-{label}.png'
        if not file.exists():png(file,pixels)
        node=mat.node_tree.nodes.new('ShaderNodeTexImage');node.image=bpy.data.images.load(str(file),check_existing=True)
        if label!='color':node.image.colorspace_settings.name='Non-Color'
        if label=='normal':
            convert=mat.node_tree.nodes.new('ShaderNodeNormalMap')
            mat.node_tree.links.new(node.outputs['Color'],convert.inputs['Color'])
            mat.node_tree.links.new(convert.outputs['Normal'],shader.inputs[socket])
        else:mat.node_tree.links.new(node.outputs['Color'],shader.inputs[socket])
