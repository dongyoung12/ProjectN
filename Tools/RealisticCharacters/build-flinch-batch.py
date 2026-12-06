"""Append authored flinches to prepared sources; at most two Blender workers."""
import subprocess,sys
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor,as_completed
ROOT=Path(__file__).resolve().parents[2];CACHE=ROOT/'.utmp/RealisticCharacters';BLENDER='C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
def build(identifier):
    path=CACHE/f'flinch-{identifier}.log'
    with path.open('w',encoding='utf8') as out:
        result=subprocess.run([BLENDER,'--background','--threads','4',str(CACHE/f'{identifier}.blend'),'--python','Tools/RealisticCharacters/add-hit-flinch.py'],cwd=ROOT,stdout=out,stderr=subprocess.STDOUT)
    content=path.read_text(encoding='utf8',errors='replace')
    if result.returncode or 'FLINCH_AUTHORED' not in content:raise RuntimeError(identifier+': '+content[-1500:])
    return identifier
if not sys.argv[1:]:raise RuntimeError('Explicit IDs required')
with ThreadPoolExecutor(max_workers=2) as workers:
    for future in as_completed([workers.submit(build,id) for id in sys.argv[1:]]):print('PASS',future.result(),flush=True)
