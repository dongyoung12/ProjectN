// 임시 3D 인체형 리그: 관절 계층 + 절차적 애니메이션. KayKit 모델이 들어오면 이 파일을 교체한다.
import * as THREE from 'three';

const M = (c, o = {}) => new THREE.MeshStandardMaterial({
  color: c, roughness: o.r ?? 0.7, metalness: o.m ?? 0, emissive: o.e ?? 0x000000,
  emissiveIntensity: o.ei ?? 1, flatShading: !!o.f, side: o.side ?? THREE.FrontSide,
});
const G = {};
const geo = (k, f) => G[k] || (G[k] = f());
const capG = (r, l) => geo(`c${r}_${l}`, () => new THREE.CapsuleGeometry(r, l, 4, 12));
const sphG = (r, w = 16, h = 12) => geo(`s${r}_${w}`, () => new THREE.SphereGeometry(r, w, h));
const boxG = (x, y, z) => geo(`b${x}_${y}_${z}`, () => new THREE.BoxGeometry(x, y, z));
const cylG = (a, b, h, n = 12) => geo(`y${a}_${b}_${h}_${n}`, () => new THREE.CylinderGeometry(a, b, h, n));
const coneG = (r, h, n = 10) => geo(`k${r}_${h}_${n}`, () => new THREE.ConeGeometry(r, h, n));
const torG = (r, t, arc = Math.PI * 2) => geo(`t${r}_${t}_${arc}`, () => new THREE.TorusGeometry(r, t, 8, 24, arc));

function add(parent, geom, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geom, mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz);
  m.castShadow = true;
  parent.add(m);
  return m;
}
const grp = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

// 캐릭터 앞쪽 = 로컬 +Z, 캐릭터 왼쪽 = +X
export function buildRig(kit) {
  const c = kit.col, b = kit.body?.b ?? 1;
  const mats = {
    cloth: M(c.cloth, { r: 0.85 }), armor: M(c.armor, { r: 0.38, m: 0.55 }), skin: M(c.skin ?? 0xc98f6b, { r: 0.7 }),
    dark: M(0x2a2520, { r: 0.9 }), metal: M(0xc4c9d0, { r: 0.25, m: 0.9 }), wood: M(0x6b4a2e, { r: 0.8 }),
    glow: M(c.glow, { e: c.glow, ei: 1.8, r: 0.4 }), team: M(0xffffff, { r: 0.6, e: 0x000000 }),
  };
  const root = new THREE.Group();
  const body = grp(root);
  const hips = grp(body, 0, 0.95, 0);
  add(hips, capG(0.16 * b, 0.12), mats.dark, 0, 0, 0, 0, 0, Math.PI / 2, 1, 1, 0.85);
  add(hips, cylG(0.2 * b, 0.21 * b, 0.08), mats.armor, 0, 0.06, 0); // 허리띠
  const teamBand = add(hips, cylG(0.205 * b, 0.215 * b, 0.035), mats.team, 0, 0.11, 0);
  // 허리 천 (앞뒤)
  add(hips, boxG(0.22 * b, 0.3, 0.02), mats.cloth, 0, -0.17, 0.15, 0.12);
  add(hips, boxG(0.26 * b, 0.34, 0.02), mats.cloth, 0, -0.18, -0.15, -0.12);

  const spine = grp(hips, 0, 0.08, 0);
  add(spine, capG(0.19 * b, 0.26), mats.cloth, 0, 0.27, 0);
  add(spine, sphG(0.23), mats.armor, 0, 0.4, 0.02, 0, 0, 0, 1.12 * b, 0.82, 0.78); // 가슴 갑주
  add(spine, sphG(0.1), mats.armor, 0.27 * b, 0.53, 0, 0, 0, 0, 1.2, 0.8, 1.1); // 어깨
  add(spine, sphG(0.1), mats.armor, -0.27 * b, 0.53, 0, 0, 0, 0, 1.2, 0.8, 1.1);
  const neck = grp(spine, 0, 0.6, 0);
  add(neck, cylG(0.06, 0.07, 0.1), mats.skin, 0, 0.02, 0);
  const head = grp(neck, 0, 0.16, 0.01);
  add(head, sphG(0.135), mats.skin, 0, 0, 0, 0, 0, 0, 0.95, 1.05, 1);
  add(head, sphG(0.022, 8, 6), mats.dark, 0.05, 0.02, 0.12);
  add(head, sphG(0.022, 8, 6), mats.dark, -0.05, 0.02, 0.12);
  buildHead(kit.head, head, mats);

  // 망토 (등)
  const cape = grp(spine, 0, 0.55, -0.17);
  if (['hood', 'helm', 'hat', 'mask'].includes(kit.head)) {
    add(cape, boxG(0.42 * b, 0.75, 0.025), mats.cloth, 0, -0.38, 0);
  }

  const arm = (side) => {
    const s = grp(spine, side * 0.29 * b, 0.5, 0);
    add(s, capG(0.068 * b, 0.2), mats.cloth, 0, -0.15, 0);
    const e = grp(s, 0, -0.31, 0);
    add(e, capG(0.058 * b, 0.19), mats.skin, 0, -0.13, 0);
    add(e, cylG(0.072 * b, 0.065 * b, 0.16), mats.armor, 0, -0.16, 0); // 팔목 보호대
    const h = grp(e, 0, -0.3, 0);
    add(h, sphG(0.06), mats.skin, 0, 0, 0.01, 0, 0, 0, 1, 1.1, 1.2);
    return { s, e, h };
  };
  const L = arm(1), R = arm(-1);
  const leg = (side) => {
    const s = grp(hips, side * 0.11 * b, -0.04, 0);
    add(s, capG(0.085 * b, 0.26), mats.dark, 0, -0.2, 0);
    const k = grp(s, 0, -0.42, 0);
    add(k, capG(0.07 * b, 0.25), mats.dark, 0, -0.19, 0);
    add(k, cylG(0.085 * b, 0.075 * b, 0.26), mats.armor, 0, -0.24, 0.005); // 장화
    add(k, boxG(0.11 * b, 0.07, 0.23), mats.armor, 0, -0.42, 0.045);
    return { s, k };
  };
  const LL = leg(1), LR = leg(-1);

  const wpn = buildWeapon(kit.weapon, mats, L, R, spine);
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const all = Object.values(mats);
  const scale = kit.body?.s ?? 1;
  root.scale.setScalar(scale);

  return {
    root, body, hips, spine, neck, head, cape, mats: all, teamMat: mats.team, glowMat: mats.glow,
    armL: L.s, elbowL: L.e, armR: R.s, elbowR: R.e, legL: LL.s, kneeL: LL.k, legR: LR.s, kneeR: LR.k,
    wR: wpn.r, wL: wpn.l, comp: wpn.comp, baseScale: scale, cur: {}, flash: 0, opacity: 1, teamBand,
  };
}

function buildHead(kind, head, m) {
  if (kind === 'hood') {
    add(head, sphG(0.165), m.cloth, 0, 0.03, -0.02, 0, 0, 0, 1, 1.05, 1.05);
    add(head, coneG(0.12, 0.2), m.cloth, 0, 0.12, -0.1, -0.7);
    add(head, boxG(0.22, 0.12, 0.02), m.dark, 0, 0.0, 0.13).scale.set(1, 1, 1);
  } else if (kind === 'helm') {
    add(head, sphG(0.155), m.armor, 0, 0.04, -0.005, 0, 0, 0, 1, 0.95, 1.05);
    add(head, boxG(0.2, 0.035, 0.03), m.dark, 0, 0.02, 0.14);
    add(head, boxG(0.03, 0.12, 0.2), m.glow, 0, 0.17, -0.02);
  } else if (kind === 'hat') {
    add(head, cylG(0.26, 0.26, 0.025, 20), m.cloth, 0, 0.1, 0);
    add(head, cylG(0.12, 0.14, 0.16, 16), m.cloth, 0, 0.18, 0);
    add(head, cylG(0.142, 0.142, 0.03, 16), m.glow, 0, 0.12, 0);
  } else if (kind === 'mask') {
    add(head, sphG(0.15), m.dark, 0, 0.03, -0.02, 0, 0, 0, 1, 1.05, 1.05);
    add(head, boxG(0.2, 0.14, 0.03), m.armor, 0, 0.0, 0.125);
    add(head, boxG(0.05, 0.015, 0.01), m.glow, 0.045, 0.02, 0.142);
    add(head, boxG(0.05, 0.015, 0.01), m.glow, -0.045, 0.02, 0.142);
  } else if (kind === 'horns') {
    add(head, sphG(0.15), m.armor, 0, 0.04, 0, 0, 0, 0, 1, 0.9, 1.05);
    add(head, coneG(0.04, 0.22), m.metal, 0.12, 0.15, 0, 0, 0, -0.7);
    add(head, coneG(0.04, 0.22), m.metal, -0.12, 0.15, 0, 0, 0, 0.7);
  } else {
    add(head, sphG(0.145), m.dark, 0, 0.04, -0.025, 0, 0, 0, 1.02, 1, 1.05);
    add(head, sphG(0.08), m.dark, 0, 0.0, -0.14);
  }
}

// 무기: 손 그룹 기준. comp = 팔 회전 상쇄 비율(지팡이·활은 세워 든 자세 유지)
function buildWeapon(kind, m, L, R, spine) {
  const r = grp(R.h), l = grp(L.h);
  let comp = 0;
  const shaft = (p, len, rad, mat, y0 = 0) => add(p, cylG(rad, rad, len, 8), mat, 0, y0 + len / 2, 0);
  switch (kind) {
    case 'crossbow':
      r.rotation.x = Math.PI / 2;
      add(r, boxG(0.06, 0.07, 0.55), m.wood, 0, 0, 0.12);
      add(r, boxG(0.6, 0.03, 0.04), m.metal, 0, 0.02, 0.36);
      add(r, boxG(0.58, 0.005, 0.005), m.dark, 0, 0.02, 0.3);
      add(spine, cylG(0.07, 0.07, 0.4), m.wood, 0.1, 0.35, -0.22, 0.3, 0, 0.5);
      break;
    case 'hammer':
      r.rotation.x = 0.3;
      add(r, cylG(0.025, 0.025, 1.0, 8), m.wood, 0, 0, 0.35, Math.PI / 2);
      add(r, boxG(0.22, 0.22, 0.36), m.metal, 0, 0, 0.85, 0, 0, 0);
      add(r, boxG(0.24, 0.05, 0.05), m.glow, 0, 0.12, 0.85);
      break;
    case 'axe':
      r.rotation.x = 0.3;
      add(r, cylG(0.028, 0.028, 0.95, 8), m.wood, 0, 0, 0.3, Math.PI / 2);
      add(r, cylG(0.26, 0.26, 0.03, 16, 1), m.metal, 0, 0.12, 0.7, 0, 0, Math.PI / 2).scale.set(1, 1, 0.7);
      add(r, cylG(0.26, 0.26, 0.03, 16), m.metal, 0, -0.12, 0.7, 0, 0, Math.PI / 2).scale.set(1, 1, 0.7);
      break;
    case 'staff': case 'crystal': case 'stone':
      comp = 1;
      add(r, cylG(0.03, 0.03, 1.7, 8), m.wood, 0, 0.15, 0.02);
      if (kind === 'staff') add(r, sphG(0.09), m.glow, 0, 1.03, 0.02);
      if (kind === 'crystal') add(r, geo('oct', () => new THREE.OctahedronGeometry(0.12)), m.glow, 0, 1.07, 0.02, 0, 0, 0, 0.8, 1.5, 0.8);
      if (kind === 'stone') { add(r, geo('ico', () => new THREE.IcosahedronGeometry(0.17)), m.armor, 0, 1.05, 0.02); add(r, sphG(0.05), m.glow, 0, 1.05, 0.14); }
      add(r, torG(0.08, 0.015), m.metal, 0, 0.92, 0.02, Math.PI / 2);
      break;
    case 'bow':
      comp = 1;
      add(l, torG(0.55, 0.022, Math.PI * 0.9), m.wood, 0, 0.0, 0.05, 0, Math.PI / 2, Math.PI * 0.05 + Math.PI / 2 * 0).rotation.set(0, Math.PI / 2, Math.PI / 2 - Math.PI * 0.45);
      add(l, cylG(0.004, 0.004, 1.08), m.dark, 0, 0, -0.08);
      add(spine, cylG(0.08, 0.07, 0.55), m.wood, -0.1, 0.4, -0.22, 0.35, 0, -0.4);
      break;
    case 'daggers':
      for (const h of [r, l]) { h.rotation.x = 0.2; add(h, boxG(0.05, 0.015, 0.38), m.metal, 0, 0, 0.2); add(h, boxG(0.12, 0.03, 0.03), m.glow, 0, 0, 0.02); }
      break;
    case 'cannon':
      r.rotation.x = Math.PI / 2;
      add(r, cylG(0.13, 0.11, 0.95, 14), m.metal, 0, 0.05, 0.2, Math.PI / 2);
      add(r, torG(0.135, 0.025), m.armor, 0, 0.05, 0.62);
      add(r, cylG(0.05, 0.05, 0.08), m.glow, 0, 0.05, 0.7, Math.PI / 2);
      add(spine, boxG(0.3, 0.35, 0.18), m.armor, 0, 0.35, -0.24);
      break;
    case 'sickle':
      r.rotation.x = 0.25;
      add(r, cylG(0.025, 0.025, 0.4, 8), m.wood, 0, 0, 0.14, Math.PI / 2);
      add(r, torG(0.16, 0.02, Math.PI * 1.1), m.metal, 0, 0.1, 0.36, 0, Math.PI / 2, 0);
      for (let i = 0; i < 4; i++) add(spine, torG(0.05, 0.015), m.metal, 0.12 - i * 0.08, 0.05 - i * 0.03, 0.18, 0, 0.5 * i, 0);
      break;
    case 'gauntlet':
      for (const h of [r, l]) add(h, boxG(0.2, 0.22, 0.22), m.armor, 0, -0.02, 0.02);
      for (const h of [r, l]) add(h, boxG(0.21, 0.04, 0.04), m.glow, 0, 0.0, 0.13);
      break;
    case 'fans':
      for (const h of [r, l]) {
        h.rotation.x = 0.4;
        const f = add(h, geo('fan', () => new THREE.CircleGeometry(0.32, 16, 0, Math.PI)), M(0xf0e0d0, { r: 0.6, side: THREE.DoubleSide }), 0, 0, 0.05, 0, Math.PI / 2, 0);
        f.material = m.cloth.clone(); f.material.side = THREE.DoubleSide; m.extra = f.material;
        add(h, boxG(0.02, 0.02, 0.3), m.glow, 0, 0, 0.18);
      }
      break;
    case 'orb':
      comp = 1;
      add(r, sphG(0.14), m.glow, 0, 0.32, 0.12);
      add(r, torG(0.22, 0.012), m.metal, 0, 0.32, 0.12, 1.2, 0.3, 0);
      break;
    case 'wrench':
      r.rotation.x = 0.3;
      add(r, cylG(0.03, 0.03, 0.7, 8), m.metal, 0, 0, 0.25, Math.PI / 2);
      add(r, torG(0.09, 0.035, Math.PI * 1.4), m.metal, 0, 0, 0.66, Math.PI / 2, 0, Math.PI * 0.3);
      add(spine, boxG(0.34, 0.32, 0.2), m.wood, 0, 0.33, -0.24);
      add(spine, cylG(0.04, 0.04, 0.3), m.glow, 0.12, 0.6, -0.24);
      break;
    case 'scythe':
      r.rotation.x = 0.15;
      add(r, cylG(0.026, 0.026, 1.7, 8), m.wood, 0, 0, 0.35, Math.PI / 2);
      add(r, torG(0.42, 0.03, Math.PI * 0.75), m.metal, 0, 0.42 - 0.42, 1.15, 0, Math.PI / 2, Math.PI * 0.62).scale.set(1, 1, 0.4);
      add(r, sphG(0.05), m.glow, 0, 0, 1.2);
      break;
    case 'swordshield':
      r.rotation.x = 0.3;
      add(r, boxG(0.07, 0.022, 0.85), m.metal, 0, 0, 0.5);
      add(r, boxG(0.24, 0.04, 0.04), m.armor, 0, 0, 0.06);
      add(r, cylG(0.02, 0.02, 0.14), m.wood, 0, 0, -0.03, Math.PI / 2);
      add(L.e, boxG(0.5, 0.62, 0.06), m.armor, 0.02, -0.2, 0.09);
      add(L.e, boxG(0.12, 0.5, 0.065), m.glow, 0.02, -0.2, 0.095);
      break;
    case 'bombs':
      r.rotation.x = 0.2;
      add(r, sphG(0.13), m.dark, 0, 0, 0.12);
      add(r, cylG(0.015, 0.015, 0.1), m.glow, 0, 0.14, 0.12);
      for (let i = 0; i < 3; i++) add(spine, sphG(0.09), m.dark, -0.22 + i * 0.22, -0.02, 0.19);
      break;
    case 'spear':
      r.rotation.x = 0.35;
      add(r, cylG(0.026, 0.026, 2.2, 8), m.wood, 0, 0, 0.5, Math.PI / 2);
      add(r, coneG(0.06, 0.32, 6), m.metal, 0, 0, 1.75, Math.PI / 2);
      add(r, torG(0.04, 0.015), m.glow, 0, 0, 1.55);
      break;
  }
  return { r, l, comp };
}

// 동작 자세 사전: [준비 자세, 타격 자세]
const POSES = {
  swing: [{ 'spine.y': 0.9, 'armR.x': -1.3, 'armR.z': -0.9, 'elbowR.x': -0.6, 'armL.x': -0.4, 'legL.x': -0.3, 'legR.x': 0.3 },
    { 'spine.y': -0.8, 'armR.x': -1.4, 'armR.z': 0.3, 'elbowR.x': -0.1, 'spine.x': 0.25, 'legL.x': -0.45, 'legR.x': 0.4 }],
  slam: [{ 'armR.x': -2.9, 'armL.x': -2.9, 'elbowR.x': -0.4, 'elbowL.x': -0.4, 'spine.x': -0.3, 'kneeL.x': 0.2, 'kneeR.x': 0.2 },
    { 'armR.x': -0.9, 'armL.x': -0.9, 'elbowR.x': -0.1, 'elbowL.x': -0.1, 'spine.x': 0.6, 'kneeL.x': 0.8, 'kneeR.x': 0.8, 'legL.x': -0.55, 'legR.x': -0.55, 'hipsY': -0.2 }],
  thrust: [{ 'armR.x': -0.9, 'elbowR.x': -1.6, 'spine.y': 0.5, 'legL.x': -0.4, 'legR.x': 0.4, 'spine.x': -0.1 },
    { 'armR.x': -1.6, 'elbowR.x': 0, 'spine.y': -0.3, 'spine.x': 0.3, 'legL.x': -0.75, 'legR.x': 0.5, 'kneeR.x': 0.45, 'hipsY': -0.08 }],
  shoot: [{ 'armR.x': -1.5, 'armL.x': -1.5, 'armL.z': -0.35, 'elbowR.x': -0.15, 'spine.y': 0.2 },
    { 'armR.x': -1.85, 'armL.x': -1.75, 'armL.z': -0.35, 'spine.x': -0.15, 'spine.y': 0.2 }],
  aim: [{ 'armR.x': -1.55, 'armL.x': -1.55, 'armL.z': -0.4, 'elbowL.x': -0.3, 'spine.y': 0.35, 'legL.x': -0.3, 'legR.x': 0.25, 'kneeL.x': 0.3 },
    { 'armR.x': -1.9, 'armL.x': -1.7, 'armL.z': -0.4, 'spine.x': -0.2, 'spine.y': 0.35, 'legL.x': -0.3, 'legR.x': 0.25 }],
  cast: [{ 'armR.x': -1.0, 'elbowR.x': -1.2, 'armL.x': -0.7, 'elbowL.x': -0.8, 'spine.x': -0.15, 'spine.y': 0.35 },
    { 'armR.x': -1.7, 'elbowR.x': -0.05, 'armL.x': -0.3, 'spine.y': -0.25, 'spine.x': 0.2 }],
  throw: [{ 'armR.x': -2.6, 'armR.z': -0.4, 'elbowR.x': -1.2, 'spine.y': 0.8, 'spine.x': -0.2, 'armL.x': -1.1 },
    { 'armR.x': -1.25, 'elbowR.x': -0.1, 'spine.y': -0.6, 'spine.x': 0.35, 'armL.x': 0.3, 'legL.x': -0.4, 'legR.x': 0.3 }],
  punch: [{ 'armR.x': -1.0, 'elbowR.x': -1.9, 'spine.y': 0.65, 'armL.x': -1.0, 'elbowL.x': -1.6, 'legL.x': -0.3, 'legR.x': 0.3 },
    { 'armR.x': -1.65, 'elbowR.x': 0, 'spine.y': -0.55, 'spine.x': 0.25, 'armL.x': -0.5, 'elbowL.x': -1.4, 'legL.x': -0.55, 'legR.x': 0.4, 'hipsY': -0.06 }],
  roar: [{ 'armR.z': -0.4, 'armL.z': 0.4, 'armR.x': -0.3, 'armL.x': -0.3, 'spine.x': 0.25, 'kneeL.x': 0.3, 'kneeR.x': 0.3 },
    { 'armR.z': -1.3, 'armL.z': 1.3, 'armR.x': -0.6, 'armL.x': -0.6, 'spine.x': -0.35, 'head.x': -0.4 }],
  block: [{ 'armL.x': -1.3, 'elbowL.x': -1.4, 'armR.x': -0.9, 'elbowR.x': -1.2, 'spine.x': 0.2, 'kneeL.x': 0.35, 'kneeR.x': 0.35, 'legL.x': -0.25 },
    { 'armL.x': -1.35, 'elbowL.x': -1.4, 'armR.x': -0.9, 'elbowR.x': -1.2, 'spine.x': 0.25, 'kneeL.x': 0.4, 'kneeR.x': 0.4, 'legL.x': -0.3, 'hipsY': -0.06 }],
  stomp: [{ 'legR.x': -1.3, 'kneeR.x': 1.3, 'spine.x': -0.2, 'armL.z': 0.8, 'armR.z': -0.8 },
    { 'legR.x': 0.05, 'kneeR.x': 0.1, 'spine.x': 0.45, 'hipsY': -0.16, 'kneeL.x': 0.6, 'armL.z': 0.5, 'armR.z': -0.5 }],
  dash: [{ 'spine.x': 0.65, 'armR.x': 0.9, 'armL.x': 0.9, 'legL.x': -0.9, 'legR.x': 0.7, 'kneeR.x': 1.2, 'kneeL.x': 0.3 },
    { 'spine.x': 0.65, 'armR.x': 0.9, 'armL.x': 0.9, 'legL.x': -0.9, 'legR.x': 0.7, 'kneeR.x': 1.2, 'kneeL.x': 0.3 }],
  leap: [{ 'kneeL.x': 1.1, 'kneeR.x': 1.1, 'legL.x': -0.9, 'legR.x': -0.9, 'hipsY': -0.22, 'armR.x': 0.8, 'armL.x': 0.8, 'spine.x': 0.4 },
    { 'armR.x': -2.8, 'armL.x': -2.8, 'legL.x': -0.5, 'legR.x': 0.3, 'kneeR.x': 0.8 }],
  roll: [{ 'kneeL.x': 1.6, 'kneeR.x': 1.6, 'legL.x': -1.6, 'legR.x': -1.6, 'spine.x': 0.8, 'armR.x': -1, 'armL.x': -1, 'hipsY': -0.35 },
    { 'kneeL.x': 1.6, 'kneeR.x': 1.6, 'legL.x': -1.6, 'legR.x': -1.6, 'spine.x': 0.8, 'armR.x': -1, 'armL.x': -1, 'hipsY': -0.35 }],
  spin: [{ 'armR.z': -1.4, 'armL.z': 1.4, 'armR.x': -0.3, 'spine.x': 0.15, 'kneeL.x': 0.3, 'kneeR.x': 0.3 },
    { 'armR.z': -1.4, 'armL.z': 1.4, 'armR.x': -0.3, 'spine.x': 0.15, 'kneeL.x': 0.3, 'kneeR.x': 0.3 }],
  spin1: [{ 'armR.z': -0.6, 'armL.z': 0.6, 'spine.y': 1.2, 'kneeL.x': 0.4, 'kneeR.x': 0.4 },
    { 'armR.z': -1.5, 'armL.z': 1.5, 'spine.y': -1.2, 'kneeL.x': 0.2, 'kneeR.x': 0.2 }],
};
const JOINTS = ['body.x', 'body.z', 'hipsY', 'spine.x', 'spine.y', 'spine.z', 'head.x', 'head.z', 'armL.x', 'armL.z', 'armR.x', 'armR.z',
  'elbowL.x', 'elbowR.x', 'legL.x', 'legR.x', 'kneeL.x', 'kneeR.x', 'cape.x'];
const ease = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.max(0, Math.min(1, t));

// P: { spd 0..1, phase, time, act:{kind,u,hit}, hold(kind), air, stun, dead(초), hit(0..1), spinA, dashing, rolling }
export function poseRig(rig, P, dt) {
  const T = {};
  for (const j of JOINTS) T[j] = 0;
  const m = P.spd, ph = P.phase;
  // 이동·대기
  T['legL.x'] = Math.sin(ph) * 0.85 * m; T['legR.x'] = -Math.sin(ph) * 0.85 * m;
  T['kneeL.x'] = 0.08 + m * (0.15 + 1.0 * Math.max(0, Math.sin(ph + 1.7)));
  T['kneeR.x'] = 0.08 + m * (0.15 + 1.0 * Math.max(0, Math.sin(ph + 1.7 + Math.PI)));
  T['armL.x'] = -Math.sin(ph) * 0.65 * m; T['armR.x'] = Math.sin(ph) * 0.65 * m;
  T['elbowL.x'] = -0.25 - 0.55 * m; T['elbowR.x'] = -0.25 - 0.55 * m;
  T['armL.z'] = 0.1; T['armR.z'] = -0.1;
  T['hipsY'] = -0.04 * m + Math.abs(Math.sin(ph)) * 0.07 * m + (1 - m) * Math.sin(P.time * 2.2) * 0.008;
  T['spine.x'] = 0.2 * m + (1 - m) * Math.sin(P.time * 2.2) * 0.025;
  T['spine.y'] = Math.sin(ph) * 0.14 * m;
  T['cape.x'] = 0.1 + 0.55 * m;

  // 동작 겹치기
  const act = P.act || (P.hold ? { kind: P.hold, u: 0.5, hit: 1 } : null);
  if (act && POSES[act.kind]) {
    const [p1, p2] = POSES[act.kind];
    const u = act.u, h = Math.max(0.05, act.hit);
    let w, a; // a: 0=준비 → 1=타격
    if (u < h) { w = ease(clamp01(u / Math.min(h, 0.25))); a = 0; }
    else { a = ease(clamp01((u - h) / 0.12)); w = 1 - ease(clamp01((u - h - 0.12) / Math.max(0.05, 1 - h - 0.12))); }
    if (P.dashing && (act.kind === 'dash' || act.kind === 'roll')) w = 1;
    const keys = new Set([...Object.keys(p1), ...Object.keys(p2)]);
    for (const k of keys) {
      const v = (p1[k] ?? 0) * (1 - a) + (p2[k] ?? 0) * a;
      T[k] = T[k] * (1 - w) + v * w;
    }
    if (act.kind === 'spin1') T['body.z'] = 0;
  }
  if (P.hit > 0) { T['spine.x'] -= 0.45 * P.hit; T['head.x'] -= 0.3 * P.hit; T['armL.z'] += 0.3 * P.hit; T['armR.z'] -= 0.3 * P.hit; }
  if (P.stun) { T['spine.x'] = 0.4; T['head.x'] = 0.35; T['head.z'] = Math.sin(P.time * 7) * 0.25; T['armL.x'] = 0.1; T['armR.x'] = 0.1; T['kneeL.x'] = 0.35; T['kneeR.x'] = 0.35; T['hipsY'] = -0.08; }
  if (P.air) { T['body.x'] = -0.5; T['kneeL.x'] = 1.0; T['kneeR.x'] = 0.6; T['legL.x'] = -0.6; T['armL.z'] = 0.9; T['armR.z'] = -0.9; T['head.x'] = -0.3; }
  if (P.dead > 0) { const d = ease(clamp01(P.dead / 0.55)); T['body.x'] = -1.45 * d; T['armL.z'] = 1.2 * d; T['armR.z'] = -1.2 * d; T['kneeL.x'] = 0.3; T['kneeR.x'] = 0.6; }

  // 부드럽게 따라가기
  const k = 1 - Math.exp(-dt * (P.dead > 0 ? 30 : 22));
  const C = rig.cur;
  for (const j of JOINTS) { const c = C[j] ?? T[j]; C[j] = c + (T[j] - c) * k; }
  rig.body.rotation.x = C['body.x']; rig.body.rotation.z = C['body.z'];
  rig.body.rotation.y = P.spinA || 0;
  if (P.rolling) rig.body.rotation.x = P.rolling;
  rig.hips.position.y = 0.95 + C['hipsY'];
  rig.spine.rotation.set(C['spine.x'], C['spine.y'], C['spine.z']);
  rig.head.rotation.set(C['head.x'], 0, C['head.z']);
  rig.armL.rotation.set(C['armL.x'], 0, C['armL.z']); rig.armR.rotation.set(C['armR.x'], 0, C['armR.z']);
  rig.elbowL.rotation.x = C['elbowL.x']; rig.elbowR.rotation.x = C['elbowR.x'];
  rig.legL.rotation.x = C['legL.x']; rig.legR.rotation.x = C['legR.x'];
  rig.kneeL.rotation.x = C['kneeL.x']; rig.kneeR.rotation.x = C['kneeR.x'];
  rig.cape.rotation.x = C['cape.x'];
  if (rig.comp) {
    rig.wR.rotation.x = -(C['armR.x'] + C['elbowR.x'] + C['spine.x']) * rig.comp - 0.25;
    rig.wL.rotation.x = -(C['armL.x'] + C['elbowL.x'] + C['spine.x']) * rig.comp;
  }
}

export function setRigFx(rig, flash, opacity, emissiveColor = 0xffffff) {
  if (Math.abs(rig.flash - flash) > 0.01) {
    rig.flash = flash;
    for (const m of rig.mats) if (m !== rig.glowMat) { m.emissive.setHex(emissiveColor); m.emissiveIntensity = flash * 0.9; }
  }
  if (Math.abs(rig.opacity - opacity) > 0.01) {
    rig.opacity = opacity;
    for (const m of rig.mats) { m.transparent = opacity < 0.99; m.opacity = opacity; m.depthWrite = opacity > 0.5; }
  }
}
