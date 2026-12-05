// Fetch only selected CC0 entries from the official MakeHuman ZIP archives.
// HTTP ranges avoid downloading hundreds of MB of unused source textures.
import fs from 'node:fs/promises';
import path from 'node:path';
import { inflateRawSync, crc32 } from 'node:zlib';
import { createHash } from 'node:crypto';

const cache = path.resolve('.utmp/RealisticCharacters');
const pack = process.argv[2];
if (!['makehuman_system_assets', 'suits02', 'hats02', 'equipment01'].includes(pack)) throw Error('Unknown pack');
const url = `https://files2.makehumancommunity.org/asset_packs/${pack}/${pack}_cc0.zip`;
async function range(start, end) {
  if (typeof start === 'number' && end - start > 262144) {
    const parts = [];
    for (let at = start; at <= end; at += 262144) parts.push([at, Math.min(at + 262143, end)]);
    const buffers = [];
    for (let at = 0; at < parts.length; at += 8) buffers.push(...await Promise.all(parts.slice(at, at + 8).map(([a, b]) => range(a, b))));
    return Buffer.concat(buffers);
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(url, { headers: { Range: `bytes=${start}-${end}` }, signal: AbortSignal.timeout(120000) });
      if (r.status !== 206) throw Error(`Expected HTTP 206, got ${r.status}`);
      const b = Buffer.from(await r.arrayBuffer());
      if (start !== '' && start >= 0 && b.length !== end - start + 1) throw Error('Incomplete range');
      return b;
    } catch (e) { if (attempt === 2) throw e; }
  }
}
const tail = await range('', 65536);
let eocd = tail.length - 22;
while (eocd >= 0 && tail.readUInt32LE(eocd) !== 0x06054b50) eocd--;
if (eocd < 0) throw Error('Missing ZIP directory');
const centralSize = tail.readUInt32LE(eocd + 12), centralOffset = tail.readUInt32LE(eocd + 16);
const central = await range(centralOffset, centralOffset + centralSize - 1);
const entries = [];
for (let i = 0; i < central.length;) {
  if (central.readUInt32LE(i) !== 0x02014b50) throw Error('Invalid ZIP entry');
  const nameLength = central.readUInt16LE(i + 28), extraLength = central.readUInt16LE(i + 30), commentLength = central.readUInt16LE(i + 32);
  entries.push({ name: central.toString('utf8', i + 46, i + 46 + nameLength), method: central.readUInt16LE(i + 10), crc: central.readUInt32LE(i + 16), size: central.readUInt32LE(i + 24), compressed: central.readUInt32LE(i + 20), offset: central.readUInt32LE(i + 42) });
  i += 46 + nameLength + extraLength + commentLength;
}
await fs.mkdir(cache, { recursive: true });
await fs.writeFile(path.join(cache, pack + '-index.json'), JSON.stringify({ url, entries }, null, 2));
if (!process.argv[3]) {
  console.log(entries.filter(e => /\.(mhclo|mhmat|proxy)$|license/i.test(e.name)).map(e => e.name).join('\n'));
} else {
  const selected = JSON.parse(await fs.readFile(process.argv[3], 'utf8'))[pack] || [];
  const wanted = entries.filter(e => !e.name.endsWith('/') && selected.some(prefix => e.name.startsWith(prefix)));
  const records = [];
  for (const e of wanted) {
    const dest = path.resolve(cache, 'user/data', e.name);
    if (!dest.startsWith(path.resolve(cache, 'user/data') + path.sep)) throw Error('Invalid ZIP path');
    await fs.mkdir(path.dirname(dest), { recursive: true });
    try { const old = await fs.readFile(dest); if (old.length === e.size && crc32(old) === e.crc) { console.log('EXISTS', e.name); records.push({ ...e, url, sha256: createHash('sha256').update(old).digest('hex') }); continue; } } catch {}
    const header = await range(e.offset, e.offset + 29);
    const start = e.offset + 30 + header.readUInt16LE(26) + header.readUInt16LE(28);
    const compressed = await range(start, start + e.compressed - 1);
    const data = e.method === 8 ? inflateRawSync(compressed) : e.method === 0 ? compressed : null;
    if (!data || data.length !== e.size || crc32(data) !== e.crc) throw Error('ZIP verification failed: ' + e.name);
    await fs.writeFile(dest, data);
    records.push({ ...e, url, sha256: createHash('sha256').update(data).digest('hex') });
    await fs.writeFile(path.join(cache, pack + '-selected.json'), JSON.stringify(records, null, 2));
    console.log('SAVED', e.name, data.length);
  }
  const source = await fetch(`https://static.makehumancommunity.org/assets/assetpacks/${pack}.html`);
  await fs.writeFile(path.join(cache, pack + '-source.html'), await source.text());
  console.log('COMPLETE', pack, wanted.length);
}
