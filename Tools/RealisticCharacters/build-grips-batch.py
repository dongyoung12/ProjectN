"""Bounded two-process asset build; each character has independent outputs."""
import subprocess,sys,json
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor,as_completed
ROOT=Path(__file__).resolve().parents[2]
BLENDER=Path('C:/Program Files/Blender Foundation/Blender 5.2/blender.exe')
CACHE=ROOT/'.utmp/RealisticCharacters'
def build(identifier):
    log=CACHE/f'grip-{identifier}.log'
    print('START',identifier,flush=True)
    with log.open('w',encoding='utf8') as stream:
        process=subprocess.run([str(BLENDER),'--background','--threads','4','--factory-startup','--python','Tools/RealisticCharacters/build.py','--','--id',identifier],cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT)
    text=log.read_text(encoding='utf8',errors='replace')
    if process.returncode or 'PROJECTN_BUILD' not in text:
        raise RuntimeError(identifier+' BUILD FAILED: '+text[-1600:])
    report=json.loads((ROOT/'WebProto/arena/assets/realistic'/f'{identifier}-report.json').read_text(encoding='utf8'))
    if report['grip']['twoHand']:
        refine=CACHE/f'refine-{identifier}.log'
        with refine.open('w',encoding='utf8') as stream:
            process=subprocess.run([str(BLENDER),'--background','--threads','4',str(CACHE/f'{identifier}.blend'),'--python','Tools/RealisticCharacters/refine-grip-contact.py'],cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT)
        text=refine.read_text(encoding='utf8',errors='replace')
        if process.returncode or 'GRIP_REFINED' not in text:raise RuntimeError(identifier+' REFINE FAILED: '+text[-1600:])
        stages=[('stabilize-grip-carry.py','GRIP_CARRY')]
        if identifier in ['lancer','reaper']:stages.append(('clear-long-weapon-head.py','GRIP_HEAD_CLEAR'))
        stages.append(('add-carry-targets.py','GRIP_CARRY_TARGETS'))
        for script,marker in stages:
            stage_log=CACHE/f'{script.removesuffix(".py")}-{identifier}.log'
            with stage_log.open('w',encoding='utf8') as stream:
                process=subprocess.run([str(BLENDER),'--background','--threads','4',str(CACHE/f'{identifier}.blend'),'--python','Tools/RealisticCharacters/'+script],cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT)
            text=stage_log.read_text(encoding='utf8',errors='replace')
            if process.returncode or marker not in text:raise RuntimeError(identifier+' '+script+' FAILED: '+text[-1600:])
    verify=CACHE/f'verify-{identifier}.log'
    with verify.open('w',encoding='utf8') as stream:
        process=subprocess.run([str(BLENDER),'--background','--threads','4','--factory-startup','--python','Tools/RealisticCharacters/verify-grips.py','--','--id',identifier],cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT)
    text=verify.read_text(encoding='utf8',errors='replace')
    if process.returncode or 'GRIP_VERIFY' not in text:
        raise RuntimeError(identifier+' VERIFY FAILED: '+text[-1600:])
    return identifier
ids=sys.argv[1:]
if not ids:raise RuntimeError('Specify character IDs explicitly')
errors=[]
with ThreadPoolExecutor(max_workers=2) as pool:
    for future in as_completed([pool.submit(build,i) for i in ids]):
        try:print('PASS',future.result(),flush=True)
        except Exception as error:errors.append(str(error));print(str(error),flush=True)
if errors:raise RuntimeError('\n'.join(errors))
