"""Extract the official free Standard animation and retain its license/hash."""
import hashlib
import json
import zipfile
from pathlib import Path
root=Path(__file__).resolve().parents[2]/'.utmp/RealisticCharacters'
archive=root/'ual-official-standard.zip'
record=json.loads((root/'ual-official-download.json').read_text(encoding='utf8'))
if hashlib.sha256(archive.read_bytes()).hexdigest()!=record['sha256']:
    raise RuntimeError('Official archive hash mismatch')
destination=root/'ual';destination.mkdir(exist_ok=True)
with zipfile.ZipFile(archive) as source:
    for original,output in [
        ('Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb','UAL1_Standard_official.glb'),
        ('Universal Animation Library[Standard]/License.txt','License-official.txt')]:
        data=source.read(original);(destination/output).write_bytes(data)
        print(output,len(data),hashlib.sha256(data).hexdigest())
