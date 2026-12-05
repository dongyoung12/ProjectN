"""Inspect the local MPFB build environment; run with Blender --background."""
import json
import sys
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / '.utmp' / 'RealisticCharacters'
sys.path.insert(0, str(CACHE / 'mpfb-src' / 'mpfb2-2.0.18' / 'src'))
# Keep the isolated build's add-on cache and preferences inside the workspace.
bpy.utils.extension_path_user = lambda *args, **kwargs: str(CACHE / 'user')
import mpfb
mpfb.get_preference = lambda name: {
    'mpfb_user_data': str(CACHE / 'user'),
    'mh_auto_user_data': False,
    'log_level': 'ERROR',
}.get(name)
mpfb.register()
from mpfb.services.humanservice import HumanService
from mpfb.services.targetservice import TargetService

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
macro = TargetService.get_default_macro_info_dict()
macro.update(gender=1, age=0.4, muscle=0.65, weight=0.45)
body = HumanService.create_human(scale=0.1, macro_detail_dict=macro)
armature = HumanService.add_builtin_rig(body, 'game_engine')
print('PROJECTN_PROBE', json.dumps({
    'body': body.name, 'vertices': len(body.data.vertices),
    'bounds': [list(body.dimensions), list(body.location)],
    'bones': [{'name': b.name, 'head': list(b.head_local), 'tail': list(b.tail_local),
               'parent': b.parent.name if b.parent else None} for b in armature.data.bones],
}, ensure_ascii=False))
bpy.ops.wm.save_as_mainfile(filepath=str(CACHE / 'probe.blend'))
