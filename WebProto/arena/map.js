// 테스트 맵: 160m 정사각(대각선 약 226m), 3레인 + 강 + 정글 벽. 레벨 디자인은 PD 미정이라 회색 박스 수준의 임시 배치.
import * as THREE from 'three';

export const HALF = 80;
export const BASES = [{ x: -66, z: 66 }, { x: 66, z: -66 }]; // 0 = 블루(왼쪽 아래), 1 = 레드(오른쪽 위)
export const LANES = [
  [[-68, 62], [-68, -60], [-60, -68], [62, -68]], // 위 레인
  [[-62, 68], [60, 68], [68, 60], [68, -62]], // 아래 레인
  [[-62, 62], [62, -62]], // 가운데 레인
];

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const segDist = (px, pz, ax, az, bx, bz) => {
  const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / l2)) : 0;
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
};
const laneDist = (x, z) => {
  let d = 1e9;
  for (const L of LANES) for (let i = 0; i < L.length - 1; i++) d = Math.min(d, segDist(x, z, L[i][0], L[i][1], L[i + 1][0], L[i + 1][1]));
  return d;
};

function rockGeo(sx, h, sz, rnd) {
  const g = new THREE.BoxGeometry(sx, h, sz, Math.max(2, Math.round(sx / 2)), 3, Math.max(2, Math.round(sz / 2))).toNonIndexed();
  const p = g.attributes.position, key = (x, y, z) => `${x.toFixed(2)}_${y.toFixed(2)}_${z.toFixed(2)}`, off = {};
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = key(x, y, z);
    if (!off[k]) off[k] = [(rnd() - 0.5) * 0.7, y > -h / 2 + 0.01 ? (rnd() - 0.5) * 0.6 : 0, (rnd() - 0.5) * 0.7];
    const o = off[k];
    p.setXYZ(i, x + o[0], y + o[1], z + o[2]);
  }
  g.computeVertexNormals();
  return g;
}

export function buildMap(scene) {
  const rnd = mulberry(7);
  const boxes = [], circles = [];

  // 바닥 그림
  const S = 2048, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), m2p = S / (2 * HALF), P = (v) => (v + HALF) * m2p;
  g.fillStyle = '#466f38'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * S, y = rnd() * S, r = 6 + rnd() * 40, k = rnd();
    g.fillStyle = k < 0.5 ? `rgba(90,130,60,${0.05 + rnd() * 0.08})` : `rgba(40,70,35,${0.05 + rnd() * 0.08})`;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  const stroke = (pts, w, col) => { g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = col; g.lineWidth = w * m2p; g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(P(x), P(z)) : g.moveTo(P(x), P(z)))); g.stroke(); };
  // 강
  stroke([[-90, -90], [90, 90]], 14, '#3d6a52');
  stroke([[-90, -90], [90, 90]], 11, '#2b5f73');
  // 레인
  for (const L of LANES) { stroke(L, 12, '#6d5d3e'); stroke(L, 9.5, '#87734d'); stroke(L, 5, 'rgba(170,150,105,.35)'); }
  for (const b of BASES) { g.fillStyle = '#7d7a70'; g.beginPath(); g.arc(P(b.x), P(b.z), 15 * m2p, 0, 7); g.fill(); g.strokeStyle = '#5c594f'; g.lineWidth = 6; g.stroke(); }
  for (let i = 0; i < 900; i++) {
    const x = (rnd() * 2 - 1) * HALF, z = (rnd() * 2 - 1) * HALF;
    if (laneDist(x, z) < 5) { g.fillStyle = `rgba(60,45,25,${0.06 + rnd() * 0.08})`; g.beginPath(); g.arc(P(x), P(z), 4 + rnd() * 10, 0, 7); g.fill(); }
  }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.MeshStandardMaterial({ color: 0x2f4a2a, roughness: 1 }));
  outer.rotation.x = -Math.PI / 2; outer.position.y = -0.05; scene.add(outer);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(11, 260), new THREE.MeshStandardMaterial({ color: 0x4aa0c0, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.45 }));
  water.rotation.x = -Math.PI / 2; water.rotation.z = Math.PI / 4; water.position.y = 0.04; water.receiveShadow = true; scene.add(water);

  // 벽
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6f6a5f, roughness: 0.95, flatShading: true });
  const mossMat = new THREE.MeshStandardMaterial({ color: 0x4f6a3a, roughness: 1, flatShading: true });
  const addBox = (cx, cz, sx, sz, h) => {
    const m = new THREE.Mesh(rockGeo(sx, h, sz, rnd), rockMat);
    m.position.set(cx, h / 2 - 0.2, cz); m.castShadow = true; m.receiveShadow = true; scene.add(m);
    const cap = new THREE.Mesh(rockGeo(sx * 0.9, 0.5, sz * 0.9, rnd), mossMat);
    cap.position.set(cx, h - 0.1, cz); cap.receiveShadow = true; scene.add(cap);
    boxes.push({ x0: cx - sx / 2, x1: cx + sx / 2, z0: cz - sz / 2, z1: cz + sz / 2, h });
  };
  const LEFT = [[-45, 0, 6, 16], [-32, -12, 10, 4], [-32, 12, 4, 10], [-54, -30, 4, 12], [-54, 30, 12, 4], [-22, 0, 4, 7], [-40, -25, 8, 4], [-40, 25, 4, 8], [-60, 0, 3, 8]];
  const sym = [];
  for (const [x, z, sx, sz] of LEFT) {
    sym.push([x, z, sx, sz], [-x, -z, sx, sz], [-z, -x, sz, sx], [z, x, sz, sx]);
  }
  for (const [x, z, sx, sz] of sym) addBox(x, z, sx, sz, 3.4 + rnd() * 1.2);
  // 가장자리 절벽
  for (const [x, z, sx, sz] of [[0, -HALF - 2, 180, 4], [0, HALF + 2, 180, 4], [-HALF - 2, 0, 4, 180], [HALF + 2, 0, 4, 180]]) addBox(x, z, sx, sz, 9);

  // 나무 (4방향 대칭)
  const trunkG = new THREE.CylinderGeometry(0.22, 0.32, 2.2, 7), crownG = new THREE.IcosahedronGeometry(1.6, 0);
  const trunkM = new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 1 }), crownM = new THREE.MeshStandardMaterial({ color: 0x2f5a2c, roughness: 0.9, flatShading: true });
  const crownM2 = new THREE.MeshStandardMaterial({ color: 0x3d6e33, roughness: 0.9, flatShading: true });
  const spots = [];
  const okTree = (x, z) => {
    if (Math.abs(x) > HALF - 3 || Math.abs(z) > HALF - 3) return false;
    if (laneDist(x, z) < 8 || Math.abs(x - z) / Math.SQRT2 < 9 || Math.hypot(x, z) < 12) return false;
    for (const b of BASES) if (Math.hypot(x - b.x, z - b.z) < 20) return false;
    for (const b of boxes) if (x > b.x0 - 2.5 && x < b.x1 + 2.5 && z > b.z0 - 2.5 && z < b.z1 + 2.5) return false;
    for (const s of spots) if (Math.hypot(x - s[0], z - s[1]) < 3.2) return false;
    return true;
  };
  for (let i = 0; i < 500 && spots.length < 200; i++) {
    const x = -10 - rnd() * 60, z = (rnd() * 2 - 1) * 60;
    if (Math.abs(z) > -x - 4) continue;
    const pts = [[x, z], [-x, -z], [-z, -x], [z, x]];
    if (pts.every(([a, b]) => okTree(a, b))) for (const p of pts) spots.push(p);
  }
  const trunks = new THREE.InstancedMesh(trunkG, trunkM, spots.length);
  const crowns = new THREE.InstancedMesh(crownG, crownM, spots.length);
  const crowns2 = new THREE.InstancedMesh(crownG, crownM2, spots.length);
  const o = new THREE.Object3D();
  spots.forEach(([x, z], i) => {
    const s = 0.85 + rnd() * 0.5;
    o.position.set(x, 1.1 * s, z); o.rotation.set(0, rnd() * 6, 0); o.scale.setScalar(s); o.updateMatrix(); trunks.setMatrixAt(i, o.matrix);
    o.position.set(x, 2.9 * s, z); o.scale.set(s * 1.1, s * 1.25, s * 1.1); o.updateMatrix(); crowns.setMatrixAt(i, o.matrix);
    o.position.set(x + 0.3, 4.0 * s, z - 0.2); o.scale.set(s * 0.75, s * 0.85, s * 0.75); o.rotation.y += 1; o.updateMatrix(); crowns2.setMatrixAt(i, o.matrix);
    circles.push({ x, z, r: 0.75 * s, h: 6 });
  });
  for (const im of [trunks, crowns, crowns2]) { im.castShadow = true; im.receiveShadow = true; scene.add(im); }

  // 수풀(충돌 없음, 장식)
  const bushG = new THREE.IcosahedronGeometry(0.7, 0), bush = new THREE.InstancedMesh(bushG, crownM2, 260);
  for (let i = 0; i < 260; i++) {
    const x = (rnd() * 2 - 1) * 76, z = (rnd() * 2 - 1) * 76;
    o.position.set(x, 0.25, z); o.scale.set(1 + rnd(), 0.6 + rnd() * 0.4, 1 + rnd()); o.rotation.set(0, rnd() * 6, 0); o.updateMatrix(); bush.setMatrixAt(i, o.matrix);
  }
  bush.receiveShadow = true; scene.add(bush);

  // 기지
  const crystals = [];
  BASES.forEach((b, i) => {
    const col = i === 0 ? 0x3a9cff : 0xff4a3a;
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(13, 14, 0.5, 40), new THREE.MeshStandardMaterial({ color: 0x8a867a, roughness: 0.8 }));
    plat.position.set(b.x, 0.2, b.z); plat.receiveShadow = true; scene.add(plat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(11, 0.25, 8, 48), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.8 }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(b.x, 0.5, b.z); scene.add(ring);
    const cr = new THREE.Mesh(new THREE.OctahedronGeometry(2.2), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.2, roughness: 0.2, metalness: 0.3 }));
    cr.position.set(b.x, 5, b.z); cr.scale.set(1, 1.6, 1); cr.castShadow = true; scene.add(cr); crystals.push(cr);
    const light = new THREE.PointLight(col, 40, 30, 1.6); light.position.set(b.x, 6, b.z); scene.add(light);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2, px = b.x + Math.cos(a) * 12.5, pz = b.z + Math.sin(a) * 12.5;
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 4, 8), rockMat);
      pil.position.set(px, 2, pz); pil.castShadow = true; scene.add(pil);
      circles.push({ x: px, z: pz, r: 0.7, h: 4 });
    }
  });

  return { boxes, circles, tex: cv, crystals, laneDist };
}
