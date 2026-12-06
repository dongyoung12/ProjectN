// 백뷰 3D 전투 프로토 (웹). 규칙 코어는 고정 틱(60Hz)으로 돌고, 화면은 그 상태를 그린다.
import * as THREE from 'three';
import { KITS, TURRET } from './kits.js';
import { buildMap, HALF, BASES } from './map.js';
import { buildRig, poseRig, setRigFx } from './rig.js';
import { loadModels, modelReady, makeModel, disposeModel, animateModel, setModelFx, LOOK, realisticInfo } from './model.js';
import { createFx } from './fx.js';
import { createPvp } from './pvp.js';

const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
const HOME_LEASH = 1.0; // 임시 수치(PD 12-05, 1.5→1.0): 유도 투사체가 따라가는 대상 이동 한계(발사 순간 위치 기준, m)
const SPRINT = 1.3; // 임시 수치(PD 12-05): Shift 누르는 동안 이동 속도 배율
const DT = 1 / 60, GRAV = 30, TEAMCOL = [0x3a9cff, 0xff4a3a];

// ───────── 렌더러·장면 ─────────
const view = $('#view');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
view.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const FX = createFx(scene, { isHiddenFrom });
scene.background = new THREE.Color(0x9fbfd6); scene.fog = new THREE.Fog(0x9fbfd6, 70, 220);
// 카메라 구도(임시). dist 거리, side 오른쪽 어깨 치우침, h 기준 높이, lift 카메라만 위로 올림(캐릭터가 화면 아래쪽, 조준점은 앞쪽), fov 시야각, pitch 시작 내려다보기
const CAM = { dist: 8.5, side: 0, h: 1.2, lift: 1.3, fov: 52, pitch: 0.42 }; // 12-05 PD 참고 화면: 캐릭터 전신이 화면 중앙 아래, 높은 곳에서 비스듬히 내려다봄
const camera = new THREE.PerspectiveCamera(CAM.fov, 1, 0.1, 600);
scene.add(new THREE.HemisphereLight(0xe4f0ff, 0x4b5a3a, 1.15));
const sun = new THREE.DirectionalLight(0xfff0d6, 2.4);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 220 });
sun.shadow.bias = -0.0006; scene.add(sun, sun.target);
const MAP = buildMap(scene);
function resize() { const w = view.clientWidth, h = view.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

// ───────── 상태 ─────────
// PvP 연결 상태(pvp.js가 채움): role 'host'|'guest', puppet = 게스트(판정은 방장 값만 따름), emit = 방장 이벤트 송신
const NET = { role: null, puppet: false, emit: null };
const G = { mode: 'select', units: [], projs: [], areas: [], zones: [], walls: [], pillars: [], mines: [], later: [], fx: [], time: 0, score: [0, 0], player: null, hitStop: 0, shake: 0, uid: 1, feed: [] };
let pickIdx = 0;

// ───────── 공용 도형·재질 ─────────
const GEO = {
  ring: new THREE.RingGeometry(0.92, 1, 48), disc: new THREE.CircleGeometry(1, 48), plane: new THREE.PlaneGeometry(1, 1),
  sph: new THREE.SphereGeometry(1, 16, 12), box: new THREE.BoxGeometry(1, 1, 1), cone: new THREE.ConeGeometry(1, 1, 10, 1, true),
  spark: new THREE.TetrahedronGeometry(0.12), cyl: new THREE.CylinderGeometry(1, 1, 1, 24, 1, true), ico: new THREE.IcosahedronGeometry(1, 0),
};
const coneGeoCache = {};
const sectorGeo = (deg) => coneGeoCache[deg] || (coneGeoCache[deg] = new THREE.CircleGeometry(1, 32, -Math.PI / 2 - (deg * Math.PI / 180) / 2, deg * Math.PI / 180));
const basicMat = (c, o = 0.5) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide });
const rockMat = new THREE.MeshStandardMaterial({ color: 0x7a7266, roughness: 0.95, flatShading: true });
const PILLAR_GEO = new THREE.CylinderGeometry(0.8, 1, 3, 7); // 기둥은 하나를 공유하고 반지름은 scale로
// 장면에서 뺀 개별 오브젝트의 재질(·필요하면 geometry) 해제. 공용 GEO·rockMat·리그 캐시 geometry는 건드리지 않는다.
function disposeTree(root, geo = true) {
  root?.traverse((o) => {
    if (!o.isMesh) return;
    if (geo && o.geometry && !Object.values(GEO).includes(o.geometry) && o.geometry !== PILLAR_GEO) o.geometry.dispose();
    for (const mt of [].concat(o.material || [])) if (mt !== rockMat) mt.dispose();
  });
}

// ───────── 충돌 ─────────
function pushOut(u, r) {
  let hit = false;
  for (const b of MAP.boxes) {
    const cx = clamp(u.x, b.x0, b.x1), cz = clamp(u.z, b.z0, b.z1), dx = u.x - cx, dz = u.z - cz, d2 = dx * dx + dz * dz;
    if (d2 < r * r) {
      hit = true;
      if (d2 > 1e-8) { const d = Math.sqrt(d2); u.x += dx / d * (r - d); u.z += dz / d * (r - d); }
      else { const e = [u.x - b.x0, b.x1 - u.x, u.z - b.z0, b.z1 - u.z], m = Math.min(...e), i = e.indexOf(m); if (i === 0) u.x = b.x0 - r; else if (i === 1) u.x = b.x1 + r; else if (i === 2) u.z = b.z0 - r; else u.z = b.z1 + r; }
    }
  }
  for (const c of [...MAP.circles, ...G.pillars]) {
    const dx = u.x - c.x, dz = u.z - c.z, d = Math.hypot(dx, dz), R = r + c.r;
    if (d < R) { hit = true; if (d < 1e-6) { u.x += R; } else { u.x += dx / d * (R - d); u.z += dz / d * (R - d); } }
  }
  for (const w of G.walls) {
    const vx = w.bx - w.ax, vz = w.bz - w.az, l2 = vx * vx + vz * vz, t = clamp(((u.x - w.ax) * vx + (u.z - w.az) * vz) / l2, 0, 1);
    const px = w.ax + vx * t, pz = w.az + vz * t, dx = u.x - px, dz = u.z - pz, d = Math.hypot(dx, dz), R = r + w.th / 2;
    if (d < R) { hit = true; if (d < 1e-6) { u.x += -vz / Math.sqrt(l2) * R; u.z += vx / Math.sqrt(l2) * R; } else { u.x += dx / d * (R - d); u.z += dz / d * (R - d); } }
  }
  const lim = HALF - 1;
  if (Math.abs(u.x) > lim || Math.abs(u.z) > lim) { hit = true; u.x = clamp(u.x, -lim, lim); u.z = clamp(u.z, -lim, lim); }
  return hit;
}
function solidAt(x, z, y = 1) {
  for (const b of MAP.boxes) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && y < b.h) return true;
  for (const c of MAP.circles) if (y < (c.h ?? 4) && (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r * 0.8) ** 2) return true;
  for (const c of G.pillars) if ((x - c.x) ** 2 + (z - c.z) ** 2 < c.r ** 2) return true;
  for (const w of G.walls) {
    const vx = w.bx - w.ax, vz = w.bz - w.az, l2 = vx * vx + vz * vz, t = clamp(((x - w.ax) * vx + (z - w.az) * vz) / l2, 0, 1);
    if (Math.hypot(x - (w.ax + vx * t), z - (w.az + vz * t)) < w.th / 2 + 0.1 && y < w.h) return true;
  }
  return Math.abs(x) > HALF || Math.abs(z) > HALF;
}
function lineBlocked(x0, z0, x1, z1) {
  const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 0.5);
  for (let i = 1; i < n; i++) if (solidAt(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n)) return true;
  return false;
}

// ───────── 유닛 ─────────
const R0 = 0.55;
const urad = (u) => R0 * u.scale;
function makeUnit(kit, team, x, z, o = {}) {
  const u = {
    id: G.uid++, kit, team, x, z, y: 0, vy: 0, vx: 0, vz: 0, kx: 0, kz: 0, yaw: team === 0 ? Math.PI * 0.75 : -Math.PI * 0.25, faceYaw: 0, faceT: 0,
    hp: o.hp ?? kit.hp, maxHp: o.hp ?? kit.hp, shields: [], cds: [0, 0, 0, 0], bcd: 0, spellCd: 0, st: {}, act: null, dash: null, leap: null, alive: true, respawn: 0,
    kills: 0, deaths: 0, isPlayer: !!o.player, summon: o.summon || null, owner: o.owner || null, life: o.life ?? Infinity, dmgMul: o.dmgMul ?? 1,
    wx: 0, wz: 0, phase: 0, spd: 0, hitT: 0, deadT: 0, stance: 'fire', recast: null, charge: null, scale: kit.body?.s ?? 1, scaleNow: kit.body?.s ?? 1,
    ai: { think: rand(0, 0.2), strafe: 1, strafeT: 0, stuck: 0, lastX: x, lastZ: z, turn: 0, mode: o.ai || 'fight' }, lastHitBy: null, regenT: 0,
  };
  u.faceYaw = u.yaw;
  if (kit === TURRET) {
    u.mesh = buildTurret(team); scene.add(u.mesh);
  } else if (modelReady() && LOOK[kit.id] && (u.model = makeModel(kit))) {
    scene.add(u.model.root);
  } else {
    u.rig = buildRig(kit); u.rig.teamMat.color.setHex(TEAMCOL[team]); u.rig.teamMat.emissive.setHex(TEAMCOL[team]);
    scene.add(u.rig.root);
  }
  u.ring = new THREE.Mesh(GEO.ring, basicMat(TEAMCOL[team], 0.7)); u.ring.rotation.x = -Math.PI / 2; scene.add(u.ring);
  u.ui = document.createElement('div'); u.ui.className = 'tag' + (team === (G.myTeam ?? 0) ? ' ally' : ' foe') + (o.player ? ' me' : '');
  u.ui.innerHTML = `<b></b><i><s></s><u></u></i><em></em>`;
  $('#tags').appendChild(u.ui);
  u.ui.querySelector('b').textContent = o.label ?? kit.name;
  G.units.push(u);
  return u;
}
function buildTurret(team) {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0x6a7078, metalness: 0.6, roughness: 0.4 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 0.8, 8), m); base.position.y = 0.4; base.castShadow = true; g.add(base);
  const head = new THREE.Group(); head.position.y = 1.0; g.add(head);
  const hb = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 0.7), m); hb.castShadow = true; head.add(hb);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.8, 8), m); bar.rotation.x = Math.PI / 2; bar.position.z = 0.6; head.add(bar);
  const eye = new THREE.Mesh(GEO.sph, new THREE.MeshBasicMaterial({ color: TEAMCOL[team] })); eye.scale.setScalar(0.1); eye.position.set(0, 0.1, 0.36); head.add(eye);
  g.userData.head = head;
  return g;
}
function removeUnit(u) {
  if (u.rig) { scene.remove(u.rig.root); disposeTree(u.rig.root, false); } if (u.model) { scene.remove(u.model.root); disposeModel(u.model); } if (u.mesh) { scene.remove(u.mesh); disposeTree(u.mesh); }
  scene.remove(u.ring); u.ring.material.dispose(); u.ui.remove(); G.units = G.units.filter((x) => x !== u);
}
const foes = (u) => G.units.filter((v) => v.alive && v.team !== u.team && !v.st.burrow);
const allies = (u) => G.units.filter((v) => v.alive && v.team === u.team);
const isCC = (u) => u.st.stun > 0 || u.st.fear > 0 || u.st.flinch > 0 || u.y > 0.05 || u.leap;
// 12-06 PD: 직접 타격(지속 피해 제외)에 맞으면 피격 모션 + 쓰던 동작 취소 + 0.25초 경직(행동·이동·점멸 불가).
// 취소된 스킬·차징은 쿨타임 소모. 돌진·도약·거인화·기계화 중에는 무시. 경직 중 추가 타격은 경직을 늘리지 않는다(연속 경직 방지).
const FLINCH = 0.25;
function flinch(t) {
  if (t.dash || t.leap || t.st.giant > 0 || t.st.mech > 0 || t.st.flinch > 0) return;
  if (t.charge) { t.cds[t.charge.i] = t.charge.spec.cd; t.charge = null; }
  if (t.act) { if (t.act.warn) killDecal(t.act.warn); t.act = null; }
  t.vis = null; t.st.flinch = FLINCH; t.flA = 0;
}
const canAct = (u) => u.alive && !isCC(u) && !u.dash && !(u.st.disarm > 0) && !u.st.burrow;
function isHiddenFrom(u, viewer) { return (u.st.stealth > 0 || u.st.burrow > 0) && viewer && u.team !== viewer.team && Math.hypot(u.x - viewer.x, u.z - viewer.z) > 3; }
const ccImmune = (u) => u.st.block > 0 && u.st.blockKind === 'all';
const knockImmune = (u) => ccImmune(u) || u.st.giant > 0 || u.st.mech > 0 || u.summon === 'turret';
function speedOf(u) {
  let s = u.kit.speed;
  if (u.st.slow > 0) s *= 1 - (u.st.slowV || 0);
  if (u.st.haste > 0) s *= u.st.hasteV || 1;
  if (u.st.mech > 0) s *= 0.9;
  if (u.st.moveMulT > 0) s *= u.st.moveMul;
  if (u.sprint) s *= SPRINT; // Shift 달리기(사람 조작 캐릭터만)
  return s;
}

// ───────── 피해·효과 ─────────
// 12-06 PD: 피격 FX는 공격 스킬이 고른 id(op.hitFx, kits.js)로, 맞는 순간 대상의 몸 중앙(spine_02 뼈, 없으면 키의 약 절반)에 낸다.
// fx.js에 hitFx(id, 위치, 정보)가 있으면 그것을 쓰고, 없으면 기존 공용 피격 FX를 몸 중앙 높이로 옮겨 낸다.
const HIT_POS = new THREE.Vector3();
function bodyCenter(t) {
  const M = t.model;
  if (M) {
    if (M.centerBone === undefined) M.centerBone = ['spine_02', 'spine_01', 'Spine', 'spine', 'Chest', 'chest', 'Torso', 'torso'].map((n) => M.obj.getObjectByName(n)).find(Boolean) || null;
    if (M.centerBone && M.root.visible !== false) return M.centerBone.getWorldPosition(HIT_POS);
  }
  return HIT_POS.set(t.x, (t.y || 0) + 0.95 * (t.scaleNow || t.scale || 1), t.z);
}
function playHitFx(t, id, amount, col, big, from, flags) {
  const c = bodyCenter(t);
  if (window.__hitLog) window.__hitLog.push({ id: id || 'default', kit: t.kit.id, y: +(c.y - (t.y || 0)).toFixed(2), s: +(t.scaleNow || 1).toFixed(2), d: +Math.hypot(c.x - t.x, c.z - t.z).toFixed(2) }); // 점검용(평소 꺼짐)
  if (FX.hitFx) FX.hitFx(id || 'default', { x: c.x, y: c.y, z: c.z }, { target: t, amount, col, big, from, ...flags });
  else FX.hit({ x: c.x, z: c.z, y: c.y - 1.1 * (t.scale || 1), scale: t.scale }, amount, col, big, from, flags);
}
function hurt(src, t, amt, o = {}) {
  if (NET.puppet || !t.alive || t.st.burrow) return 0;
  if (src && src !== t && t.st.counter > 0 && !o.dot) {
    t.st.counter = 0; addFloat(t, '반격!', '#ffe07a', 1.2);
    if (src.alive && Math.hypot(src.x - t.x, src.z - t.z) < 9) { applyFx(t, src, [{ k: 'stun', t: 1.2 }], t); burst(src.x, 1.2, src.z, 0xffe07a, 14); }
    if (src.isPlayer || t.isPlayer) { G.hitStop = 0.09; G.shake = 0.4; }
    return 0;
  }
  let a = amt * (src?.dmgMul ?? 1);
  let blocked = false; // Visual result only; reduction rules below are unchanged.
  if (t.st.block > 0) {
    if (t.st.blockKind === 'all') { a *= 0.2; blocked = true; }
    else if (src && o.from) { const fx = o.from.x - t.x, fz = o.from.z - t.z, d = Math.hypot(fx, fz) || 1; if ((fx * Math.sin(t.yaw) + fz * Math.cos(t.yaw)) / d > 0.2) { a *= 0.3; blocked = true; } }
  }
  if (t.st.giant > 0) a *= 0.7;
  if (t.st.mark > 0) a *= 1.2;
  a = Math.round(a);
  let left = a;
  for (const s of t.shields) { const take = Math.min(s.v, left); s.v -= take; left -= take; if (!left) break; }
  t.shields = t.shields.filter((s) => s.v > 0.5);
  t.hp -= left; t.hitT = 1; t.regenT = 3;
  if (src && src !== t) t.lastHitBy = src;
  if (src?.st.stealth > 0 && !o.dot) src.st.stealth = 0;
  const big = a >= 60;
  addFloat(t, String(a), left < a ? '#bfe6ff' : (src?.isPlayer ? '#ffffff' : t.isPlayer ? '#ff6a5a' : '#ffd28a'), big ? 1.15 : 0.9);
  if (!o.dot) playHitFx(t, o.hitFx, a, o.col ?? 0xfff2c0, big, o.from ?? src, { absorbed: left < a, blocked });
  if ((src?.isPlayer || t.isPlayer) && big && !o.dot) { G.hitStop = Math.max(G.hitStop, a >= 150 ? 0.08 : 0.045); G.shake = Math.max(G.shake, t.isPlayer ? 0.35 : 0.18); }
  NET.emit?.(['h', t.id, a, (left < a ? 1 : 0) | (blocked ? 2 : 0), src?.id || 0, o.dot ? 0 : o.hitFx || 0]);
  if (t.hp <= 0) kill(src, t);
  else if (src && src !== t && !o.dot && !blocked && a > 0) flinch(t); // 방패 막기에 막힌 타격은 경직 없음
  return a;
}
function heal(t, v, src) {
  if (NET.puppet || !t.alive) return;
  const before = t.hp; t.hp = Math.min(t.maxHp, t.hp + v);
  if (t.hp - before >= 1) { addFloat(t, '+' + Math.round(t.hp - before), '#8affa0', 0.9); NET.emit?.(['hl', t.id, Math.round(t.hp - before)]); }
}
function applyFx(src, t, fx = [], origin = src) {
  if (NET.puppet || !fx || !t.alive) return;
  for (const f of fx) {
    if (ccImmune(t) && ['stun', 'root', 'up', 'knock', 'pull', 'fear', 'throw', 'disarm'].includes(f.k)) { addFloat(t, '면역', '#cfd6e0', 0.8); continue; }
    switch (f.k) {
      case 'slow': if ((t.st.slow || 0) <= 0 || (t.st.slowV || 0) <= f.v) t.st.slowV = f.v; t.st.slow = Math.max(t.st.slow || 0, f.t); break;
      case 'stun': t.st.stun = Math.max(t.st.stun || 0, f.t); cancelAct(t); break;
      case 'root': t.st.root = Math.max(t.st.root || 0, f.t); break;
      case 'fear': t.st.fear = Math.max(t.st.fear || 0, f.t); t.st.fearX = origin.x; t.st.fearZ = origin.z; cancelAct(t); break;
      case 'disarm': t.st.disarm = Math.max(t.st.disarm || 0, f.t); break;
      case 'mark': t.st.mark = Math.max(t.st.mark || 0, f.t); break;
      case 'blind': t.st.blind = Math.max(t.st.blind || 0, f.t); break;
      case 'up': if (knockImmune(t) && t.st.giant > 0) break; t.vy = Math.max(t.vy, GRAV * f.t / 2); t.y = Math.max(t.y, 0.06); t.air = true; cancelAct(t); t.dash = null; break;
      case 'knock': {
        if (knockImmune(t)) break;
        let dx = t.x - origin.x, dz = t.z - origin.z, d = Math.hypot(dx, dz);
        if (d < 0.01) { dx = Math.sin(src.yaw); dz = Math.cos(src.yaw); d = 1; }
        t.kx = dx / d * f.d * 7; t.kz = dz / d * f.d * 7; t.knockWall = f.wall || 0; cancelAct(t); break;
      }
      case 'pull': {
        if (knockImmune(t)) break;
        const cx = f.to === 'center' ? origin.x : src.x, cz = f.to === 'center' ? origin.z : src.z;
        let dx = cx - t.x, dz = cz - t.z; const d = Math.hypot(dx, dz), want = Math.max(0, d - (f.to === 'center' ? 0.2 : 1.8));
        if (d > 0.01) { t.kx = dx / d * want * 7; t.kz = dz / d * want * 7; } cancelAct(t); break;
      }
      case 'throw': {
        if (knockImmune(t)) break;
        const bx = src.x - Math.sin(src.yaw) * f.d, bz = src.z - Math.cos(src.yaw) * f.d;
        t.kx = (bx - t.x) * 7; t.kz = (bz - t.z) * 7; cancelAct(t); break;
      }
    }
  }
}
function cancelAct(u) { if (u.act && !u.act.fired) { u.act = null; u.vis = null; } u.charge = null; }
function addShield(t, v, dur) { t.shields.push({ v, t: dur }); ringFx(t.x, t.z, 1.4 * t.scale, 0x9fe0ff, 0.35, 0.8); addFloat(t, '보호막 ' + v, '#9fe0ff', 0.85); }
function kill(src, t) {
  if (NET.puppet) return;
  // 부활 토템
  for (const z of G.zones) if (z.op.revive && z.team === t.team && !z.used && Math.hypot(t.x - z.x, t.z - z.z) < z.r && !t.summon) {
    z.used = true; t.hp = t.maxHp * 0.3; addFloat(t, '부활!', '#8affa0', 1.3); ringFx(t.x, t.z, 3, 0x8affa0, 0.6, 1); return;
  }
  t.alive = false; t.hp = 0; t.deadT = 0; t.act = null; t.vis = null; t.dash = null; t.leap = null; t.charge = null; t.shields = []; t.st = {};
  if (t.summon) { t.removeT = t.summon === 'turret' ? 0.2 : 0.6; return; }
  t.deaths++; t.respawn = 6;
  const k = src?.summon ? src.owner : src;
  if (k && k.team !== t.team) { k.kills++; G.score[k.team]++; }
  pushFeed(k, t);
  NET.emit?.(['k', k?.id || 0, t.id]);
}

// ───────── 조준 ─────────
const yawOf = (dx, dz) => Math.atan2(dx, dz);
function aimFor(u, ax, az, tgt = null) {
  let dx = ax - u.x, dz = az - u.z; const d = Math.hypot(dx, dz) || 1;
  return { x: ax, z: az, dx: dx / d, dz: dz / d, dist: d, tgt };
}
function nearestTo(list, x, z, maxD) {
  let best = null, bd = maxD;
  for (const v of list) { const d = Math.hypot(v.x - x, v.z - z); if (d < bd) { bd = d; best = v; } }
  return best;
}

// ───────── 스킬 실행 ─────────
const specOf = (u, i) => { const s = u.kit.sk[i]; return s.stance ? s.stance[u.stance] : s; };
function basicSpec(u) {
  if (u.st.mech > 0) return { name: '기계 주먹', cd: 0.9, cast: 0.25, anim: 'punch', hitFx: 'engineer.mech', ops: [{ t: 'area', at: 'self', shape: 'cone', r: 3.6, ang: 110, dmg: 140, hitFx: 'engineer.mech', fx: [{ k: 'knock', d: 2 }] }] };
  return u.kit.basic;
}
function tryBasic(u, aim) {
  if (!canAct(u) || u.bcd > 0 || u.act || u.charge || !u.kit.basic) return false;
  const s = basicSpec(u); u.bcd = s.cd; startCast(u, s, aim, s === u.kit.basic ? 'b' : 'm'); if (NET.puppet && u === G.player) NET.act('a', 0, aim); return true;
}
function trySkill(u, i, aim) {
  if (!u.alive || isCC(u) || u.st.disarm > 0 || u.dash || u.st.burrow) return false;
  const base = u.kit.sk[i]; if (!base) return false;
  const s = specOf(u, i);
  if (u.recast && u.recast.i === i && u.recast.n > 0) { if (u.act) return false; u.recast.n--; startCast(u, s, aim, 'k' + i); if (NET.puppet && u === G.player) NET.act('k', i, aim); if (!u.recast.n) u.recast = null; return true; }
  if (u.cds[i] > 0 || u.act || u.charge) return false;
  if (s.charge) { u.charge = { i, t: 0, spec: s }; u.faceT = 0.3; if (NET.puppet && u === G.player) NET.act('k', i, aim); return true; }
  u.cds[i] = s.cd;
  if (s.recast) u.recast = { i, n: s.recast - 1, t: 3 };
  startCast(u, s, aim, 'k' + i);
  if (NET.puppet && u === G.player) NET.act('k', i, aim);
  return true;
}
function releaseCharge(u, aim) {
  if (!u.charge) return;
  const c = u.charge; u.charge = null;
  const f = clamp(c.t / c.spec.charge, 0, 1);
  u.cds[c.i] = c.spec.cd;
  const op = c.spec.ops[0], ch = op.chg;
  const o2 = { ...op, range: op.range + (ch.range - op.range) * f, dmg: Math.round(op.dmg + (ch.dmg - op.dmg) * f), speed: op.speed + (ch.speed - op.speed) * f, r: op.r + 0.25 * f };
  startCast(u, { ...c.spec, cast: 0.06, anim: 'shoot', ops: [o2] }, aim, 'c' + c.i + ':' + f.toFixed(2));
  if (NET.puppet && u === G.player) NET.act('r', c.i, aim);
}
// key: 방장이 게스트에게 알릴 스펙 식별자(b 기본, m 기계 주먹, k0~k3 스킬, c{i}:{f} 차징), remote: 게스트 재생(판정 없음)
function startCast(u, s, aim, key = '', remote = false) {
  u.faceYaw = yawOf(aim.dx, aim.dz); u.faceT = 0.7; u.yaw = u.faceYaw;
  const cast = s.cast ?? 0.15;
  let anim = s.anim || 'cast';
  if (anim === 'cast' && s !== u.kit.basic && !s.ops.some((o) => o.t === 'proj')) anim = 'roar';
  u.act = { spec: s, t: 0, cast, end: cast + 0.32, fired: false, aim, move: s.move, anim, key, remote };
  if (key) NET.emit?.(['s', u.id, key, Math.round(aim.x * 10), Math.round(aim.z * 10), aim.tgt?.id || 0]);
  u.vis = { anim, t: 0, cast, skill: s !== u.kit.basic && s !== basicSpec(u) };
  if (u.st.stealth > 0 && s.ops.some((o) => o.t !== 'buff')) u.st.stealth = 0;
  if (s.warn) { u.act.warn = decal('line', u.x, u.z, aim.dx, aim.dz, { len: s.warn, w: 1.2, col: relCol(u), o: 0.25 }); }
  if (cast <= 0.011) stepAct(u, 0);
}
function stepAct(u, dt) {
  const a = u.act; if (!a) return;
  a.t += dt;
  if (!a.fired && a.t >= a.cast) {
    a.fired = true;
    if (a.warn) { killDecal(a.warn); a.warn = null; }
    // 조준 방향은 시전 끝 시점 기준 (플레이어는 현재 조준을 다시 읽는다)
    const aim = u.isPlayer ? G.aim : (u.ai.aim || a.aim);
    if (aim) { a.aim = aim; u.yaw = u.faceYaw = yawOf(aim.dx, aim.dz); }
    if (u.vis?.skill && u.kit.col) { ringFx(u.x, u.z, 1.3, u.kit.col.glow, 0.5, 0.35); for (let i = 0; i < 7; i++) sparkle(u.x + rand(-0.4, 0.4), 1.5 * u.scale + rand(-0.3, 0.5), u.z + rand(-0.4, 0.4), u.kit.col.glow, rand(2, 4)); }
    if (!a.remote) { if (a.key) NET.emit?.(['f', u.id, Math.round(a.aim.x * 10), Math.round(a.aim.z * 10), a.aim.tgt?.id || 0, a.key]); for (const op of a.spec.ops) runOp(u, op, a.aim); }
  }
  if (a.t >= a.end) { if (a.warn) killDecal(a.warn); u.act = null; }
}
function areaCenter(u, op, aim) {
  if (op.at === 'aim') { const d = Math.min(aim.dist, op.range ?? 20); return { x: u.x + aim.dx * d, z: u.z + aim.dz * d }; }
  const f = op.fwd || 0; return { x: u.x + Math.sin(u.yaw) * f, z: u.z + Math.cos(u.yaw) * f };
}
function runOp(u, op, aim) {
  switch (op.t) {
    case 'proj': { const n = op.count || 1; for (let i = 0; i < n; i++) later(i * (op.every || 0), () => u.alive && spawnProj(u, op, u.isPlayer ? G.aim : aim)); break; }
    case 'area': { const c = areaCenter(u, op, aim); spawnArea(u, op, c.x, c.z, Math.sin(u.yaw), Math.cos(u.yaw)); if (op.selfDmg) hurt(null, u, op.selfDmg, { dot: true }); break; }
    case 'shells': { for (let i = 0; i < op.n; i++) later(i * op.every, () => { const c = areaCenter(u, { at: 'aim', range: op.range }, aim), a = rand(0, 6.28), r = Math.sqrt(Math.random()) * op.spread; spawnArea(u, op.shell, c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, 0, 1); }); break; }
    case 'zone': { const c = areaCenter(u, op, aim); spawnZone(u, op, c.x, c.z); break; }
    case 'dash': {
      const dx = op.back ? -aim.dx : aim.dx, dz = op.back ? -aim.dz : aim.dz;
      u.dash = { dx, dz, rem: op.dist, op, hit: new Set(), back: !!op.back }; u.yaw = op.back ? u.yaw : yawOf(dx, dz); break;
    }
    case 'leap': {
      const d = Math.min(aim.dist, op.range); let tx = u.x + aim.dx * d, tz = u.z + aim.dz * d;
      const probe = { x: tx, z: tz }; for (let i = 0; i < 20 && pushOut(probe, urad(u)); i++); tx = probe.x; tz = probe.z;
      u.leap = { x0: u.x, z0: u.z, x1: tx, z1: tz, t: 0, dur: op.dur, h: op.h, land: op.land };
      u.act = null; break;
    }
    case 'blink': {
      const list = foes(u).filter((v) => Math.hypot(v.x - u.x, v.z - u.z) < op.range + 1);
      const t = (aim.tgt && aim.tgt.team !== u.team && list.includes(aim.tgt)) ? aim.tgt : nearestTo(list, aim.x, aim.z, 6);
      if (!t) { u.cds[u.kit.sk.findIndex((s) => s.ops?.includes(op))] = 0.5; addFloat(u, '대상 없음', '#cfd6e0', 0.8); return; }
      let dx = t.x - u.x, dz = t.z - u.z; const d = Math.hypot(dx, dz) || 1;
      smoke(u.x, u.z, 0x6a4a9a);
      u.x = t.x + dx / d * 1.3; u.z = t.z + dz / d * 1.3; pushOut(u, urad(u));
      u.yaw = u.faceYaw = yawOf(t.x - u.x, t.z - u.z); u.faceT = 0.6;
      smoke(u.x, u.z, 0x6a4a9a);
      if (op.exec) hurt(u, t, (t.maxHp - t.hp) * op.exec, { from: u, hitFx: op.hitFx });
      if (op.then) runOp(u, op.then, aimFor(u, t.x, t.z, t));
      break;
    }
    case 'buff': {
      const d = op.dur, s = u.st;
      if (op.stealth) { s.stealth = d; smoke(u.x, u.z, 0x3a3050); }
      if (op.haste) { s.haste = d; s.hasteV = op.haste; }
      if (op.block) { s.block = d; s.blockKind = op.block; }
      if (op.counter) s.counter = d;
      if (op.ghost) s.ghost = d;
      if (op.giant) { s.giant = d; ringFx(u.x, u.z, 3, 0x7affd0, 0.5, 0.7); }
      if (op.spin) s.spin = d;
      if (op.moveMul) { s.moveMulT = d; s.moveMul = op.moveMul; }
      if (op.burrow) { s.burrow = d; s.emerge = op.emerge; dust(u.x, u.z, 2.5); }
      if (op.mech) { s.mech = d; u.shields.push({ v: 600, t: d }); ringFx(u.x, u.z, 3.5, 0x5ad8ff, 0.6, 0.8); }
      break;
    }
    case 'shield': {
      let t = u;
      if (op.ally) { const c = aim.tgt && aim.tgt.team === u.team && aim.tgt.alive ? aim.tgt : nearestTo(allies(u).filter((v) => v !== u && !v.summon), aim.x, aim.z, 5); if (c && Math.hypot(c.x - u.x, c.z - u.z) < op.range) t = c; }
      addShield(t, op.v, op.dur); if (t !== u) beam(u, t, 0x9fe0ff); break;
    }
    case 'heal': { for (const v of allies(u)) if (Math.hypot(v.x - u.x, v.z - u.z) < op.r) heal(v, op.v, u); ringFx(u.x, u.z, op.r, 0x8affa0, 0.55, 0.7); break; }
    case 'cleanse': {
      let t = u; const c = aim.tgt && aim.tgt.team === u.team ? aim.tgt : nearestTo(allies(u).filter((v) => v !== u && !v.summon), aim.x, aim.z, 5);
      if (c && Math.hypot(c.x - u.x, c.z - u.z) < op.range) t = c;
      for (const k of ['slow', 'stun', 'root', 'fear', 'disarm', 'blind', 'mark']) t.st[k] = 0;
      t.st.haste = op.dur; t.st.hasteV = op.haste; addFloat(t, '정화', '#e8fff0', 1); ringFx(t.x, t.z, 1.6, 0xe8fff0, 0.4, 0.8); if (t !== u) beam(u, t, 0xe8fff0);
      break;
    }
    case 'wall': {
      const c = areaCenter(u, { at: 'aim', range: op.range }, aim);
      if (op.ring) { for (let i = 0; i < op.n; i++) { const a0 = (i / op.n) * 6.283, a1 = ((i + 0.8) / op.n) * 6.283; spawnWall(c.x + Math.cos(a0) * op.ring, c.z + Math.sin(a0) * op.ring, c.x + Math.cos(a1) * op.ring, c.z + Math.sin(a1) * op.ring, op.dur); } }
      else { const px = -aim.dz, pz = aim.dx; spawnWall(c.x - px * op.len / 2, c.z - pz * op.len / 2, c.x + px * op.len / 2, c.z + pz * op.len / 2, op.dur); }
      break;
    }
    case 'summon': doSummon(u, op, aim); break;
    case 'swapClone': {
      const cl = nearestTo(G.units.filter((v) => v.alive && v.owner === u && v.summon === 'clone'), u.x, u.z, 60);
      smoke(u.x, u.z, 0x7affff);
      if (cl) { [u.x, cl.x] = [cl.x, u.x]; [u.z, cl.z] = [cl.z, u.z]; smoke(cl.x, cl.z, 0x7affff); }
      else { u.x += aim.dx * op.dist; u.z += aim.dz * op.dist; pushOut(u, urad(u)); }
      smoke(u.x, u.z, 0x7affff); break;
    }
    case 'selfKnock': if (!knockImmune(u)) { u.kx = -aim.dx * op.d * 7; u.kz = -aim.dz * op.d * 7; } break;
    case 'toggle': u.stance = u.stance === 'fire' ? 'ice' : 'fire'; ringFx(u.x, u.z, 1.5, u.stance === 'fire' ? 0xff7a3a : 0x8ad8ff, 0.5, 0.6); u.rig?.glowMat.color.setHex(u.stance === 'fire' ? 0xff7a3a : 0x8ad8ff); u.rig?.glowMat.emissive.setHex(u.stance === 'fire' ? 0xff7a3a : 0x8ad8ff); break;
  }
}
// ───────── 공용 스펠: 점멸 (수치 임시, PD 확인 대상) ─────────
const SPELL = { id: 'blink', name: '점멸', key: 'Space', cd: 15, dist: 4.5 };
function tryBlink(u, dx, dz) {
  // 12-05 PD: 점멸은 공격·스킬 시전·차징·돌진·도약 중에도 쓸 수 있다(이동 불가의 예외). 돌진·도약은 끊고 그 자리에서 점멸.
  if (!u.alive || u.summon || (u.spellCd || 0) > 0 || u.st.stun > 0 || u.st.fear > 0 || u.st.flinch > 0 || (u.y > 0.05 && !u.leap) || u.st.burrow) return false;
  const l = Math.hypot(dx, dz); if (l < 1e-4) return false; dx /= l; dz /= l;
  // 벽 너머로도 넘어가되, 도착 지점이 막혀 있으면 갈 수 있는 가장 먼 곳에 선다
  let tx = u.x, tz = u.z;
  for (let d = SPELL.dist; d >= 0.5; d -= 0.25) {
    const p = { x: u.x + dx * d, z: u.z + dz * d }, ox = p.x, oz = p.z;
    for (let i = 0; i < 6 && pushOut(p, urad(u)); i++);
    if (Math.hypot(p.x - ox, p.z - oz) < 0.6) { tx = p.x; tz = p.z; break; }
  }
  if (Math.hypot(tx - u.x, tz - u.z) < 0.4) return false;
  u.dash = null; if (u.leap) { u.leap = null; u.y = 0; }
  NET.emit?.(['b', u.id, Math.round(u.x * 10), Math.round(u.z * 10), Math.round(tx * 10), Math.round(tz * 10)]);
  if (NET.puppet && u === G.player) NET.act('b', 0, G.aim, dx, dz);
  const col = u.kit.col?.glow ?? 0xffffff;
  smoke(u.x, u.z, col); ringFx(u.x, u.z, 1.1, col, 0.55, 0.3);
  u.x = tx; u.z = tz; u.vx = u.vz = 0; u.kx = u.kz = 0;
  smoke(u.x, u.z, col); ringFx(u.x, u.z, 1.4, col, 0.6, 0.35);
  u.spellCd = SPELL.cd;
  return true;
}
function later(t, fn) { if (t <= 0) fn(); else G.later.push({ t, fn }); }

// ───────── 투사체 ─────────
const PROJLOOK = {
  bolt: [0xffe6a0, 0.12, 0.7], arrow: [0xf0f0d0, 0.07, 0.9], orb: [null, 0.28, 0.28], orbBig: [null, 0.9, 0.9], chain: [0xd0d4dc, 0.16, 0.4],
  beam: [0xfff6c0, 0.18, 3.5], bomb: [0x302a28, 0.32, 0.32], disc: [0xffe07a, 0.45, 0.12], tornado: [0xffd0f0, 1, 1], spark: [0x9af0ff, 0.2, 0.6],
  soul: [0x7aff9a, 0.3, 0.5], heal: [0x9aff8a, 0.32, 0.32], ice: [0xbfefff, 0.16, 1.2], rock: [0x8a7a66, 0.3, 0.3],
};
function spawnProj(u, op, aim) {
  const look = PROJLOOK[op.look || 'bolt'] || PROJLOOK.bolt, col = look[0] ?? u.kit.col.glow;
  const y0 = op.ground ? 0.5 : 1.25 * u.scale;
  const sx = u.x + Math.sin(u.yaw) * 0.6, sz = u.z + Math.cos(u.yaw) * 0.6;
  let dx = aim.x - sx, dz = aim.z - sz; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
  if (u.st.blind > 0) { const a = rand(-0.35, 0.35), c = Math.cos(a), s = Math.sin(a); [dx, dz] = [dx * c - dz * s, dx * s + dz * c]; }
  let mesh;
  if (op.look === 'tornado') { mesh = new THREE.Mesh(GEO.cone, basicMat(col, 0.55)); mesh.scale.set(op.r, 2.2, op.r); mesh.rotation.x = Math.PI; }
  else if (op.look === 'bomb' || op.look === 'rock') { mesh = new THREE.Mesh(op.look === 'rock' ? GEO.ico : GEO.sph, new THREE.MeshStandardMaterial({ color: col, roughness: 0.6, flatShading: true })); mesh.scale.setScalar(look[1]); mesh.castShadow = true; }
  else { mesh = new THREE.Mesh(GEO.sph, new THREE.MeshBasicMaterial({ color: col })); mesh.scale.set(look[1], look[1], look[2]); }
  const glow = new THREE.Mesh(GEO.sph, basicMat(col, 0.25)); glow.scale.setScalar(Math.max(look[1], 0.2) * 2.2); mesh.add(glow); glow.scale.divide(mesh.scale).multiplyScalar(Math.max(look[1], 0.2) * 2.2);
  scene.add(mesh);
  const p = { owner: u, team: u.team, x: sx, z: sz, y: y0, dx, dz, op, trav: 0, hit: new Set(), mesh, spin: 0, line: null, home: null, homeTill: 0, homeX: 0, homeZ: 0 };
  // 유도: 발사 순간 조준이 적에게 잡혀 있으면, 그 대상과의 거리 절반까지 대상 쪽으로 꺾여 날아가고 이후는 직선.
  // 대상이 발사 순간 위치에서 HOME_LEASH(1m) 넘게 벗어나면(점멸·돌진 등) 그 자리에서 유도를 끊고 직선 (PD 12-05)
  const tg = aim.tgt;
  if (tg && tg.alive && tg.team !== u.team && !op.heal && !(u.st.blind > 0)) { p.home = tg; p.homeTill = Math.hypot(tg.x - sx, tg.z - sz) / 2; p.homeX = tg.x; p.homeZ = tg.z; }
  if (op.look === 'chain') { p.line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xc8ccd4 })); scene.add(p.line); }
  G.projs.push(p);
}
function stepProj(p, dt) {
  const op = p.op, step = op.speed * dt, n = Math.max(1, Math.ceil(step / 0.4));
  for (let i = 0; i < n; i++) {
    const s = step / n;
    if (p.home) {
      const h = p.home;
      if (p.trav >= p.homeTill || !h.alive || h.st.burrow || h.st.stealth > 0 || Math.hypot(h.x - p.homeX, h.z - p.homeZ) > HOME_LEASH) p.home = null;
      else { const hx = h.x - p.x, hz = h.z - p.z, hd = Math.hypot(hx, hz); if (hd > 0.01) { p.dx = hx / hd; p.dz = hz / hd; } }
    }
    p.x += p.dx * s; p.z += p.dz * s; p.trav += s;
    // 방벽(돔)
    for (const z of G.zones) if (z.op.blockProj && z.team !== p.team && Math.hypot(p.x - z.x, p.z - z.z) < z.r) { ringFx(p.x, p.z, 0.8, 0x7fe0ff, 0.5, 0.35); return endProj(p, false, 'dome'); }
    // 방패 벽(정면)
    if (solidAt(p.x, p.z, p.y)) { sparkle(p.x, p.y, p.z, 0xcfc8b8); return endProj(p, true, 'wall'); }
    for (const v of G.units) {
      if (!v.alive || v === p.owner || p.hit.has(v) || v.st.burrow) continue;
      const ally = v.team === p.team;
      if (ally && !op.heal) continue;
      if (ally && v.summon) continue;
      if (Math.hypot(v.x - p.x, v.z - p.z) > op.r + urad(v) || p.y > v.y + 2.1 * v.scale + op.r || p.y < v.y - op.r - 0.2) continue;
      p.hit.add(v);
      if (!ally && v.st.block > 0 && v.st.blockKind === 'front') {
        const fwd = p.dx * Math.sin(v.yaw) + p.dz * Math.cos(v.yaw);
        if (fwd < -0.2) { sparkle(p.x, p.y, p.z, 0xffe07a); addFloat(v, '막음', '#ffe07a', 0.85); return endProj(p, false, 'block'); }
      }
      onProjHit(p, v, ally);
      if (!op.pierce) return endProj(p, true, 'hit');
    }
  }
  if (p.trav >= op.range) return endProj(p, true, 'range');
}
function onProjHit(p, v, ally) {
  const op = p.op, u = p.owner;
  if (ally) { heal(v, op.heal, u); ringFx(v.x, v.z, 1.3, 0x9aff8a, 0.5, 0.5); return; }
  hurt(u, v, op.dmg, { from: { x: p.x - p.dx, z: p.z - p.dz }, col: u.kit.col?.glow, hitFx: op.hitFx });
  applyFx(u, v, op.fx, { x: p.x - p.dx * 2, z: p.z - p.dz * 2 });
  if (op.stick) { const t = v; addFloat(t, '폭탄 부착', '#ff9a5a', 0.85); later(op.stick.delay, () => { spawnArea(u, op.stick, t.alive ? t.x : p.x, t.alive ? t.z : p.z, 0, 1); }); }
  if (op.chain) {
    let from = v; const done = new Set([v]);
    for (let i = 0; i < op.chain; i++) {
      const nx = nearestTo(foes(u).filter((w) => !done.has(w)), from.x, from.z, 7); if (!nx) break;
      done.add(nx); beam(from, nx, u.kit.col?.glow ?? 0x9af0ff); hurt(u, nx, op.dmg * 0.7, { from, hitFx: op.hitFx }); applyFx(u, nx, op.fx, from); from = nx;
    }
  }
  if (op.bind) {
    const other = nearestTo(foes(u).filter((w) => w !== v), v.x, v.z, op.bind.r);
    applyFx(u, v, [{ k: 'root', t: op.bind.t }]);
    if (other) {
      beam(v, other, 0xff4a6a, op.bind.t); applyFx(u, other, [{ k: 'root', t: op.bind.t }]);
      const mx = (v.x + other.x) / 2, mz = (v.z + other.z) / 2;
      for (const w of [v, other]) applyFx(u, w, [{ k: 'pull', to: 'center' }], { x: mx, z: mz });
    }
  }
  if (op.swap && u.alive) { smoke(u.x, u.z, 0xff4a6a); [u.x, v.x] = [v.x, u.x]; [u.z, v.z] = [v.z, u.z]; smoke(u.x, u.z, 0xff4a6a); v.kx = v.kz = 0; }
}
function endProj(p, explode, reason = 'clear') {
  if (explode && p.op.boom) spawnArea(p.owner, p.op.boom, p.x, p.z, p.dx, p.dz);
  FX.projEnd(p, reason);
  scene.remove(p.mesh); if (p.line) scene.remove(p.line);
  p.mesh.traverse((m) => m.material?.dispose());
  if (p.line) { p.line.geometry.dispose(); p.line.material.dispose(); }
  p.dead = true;
}

// ───────── 범위 공격 ─────────
const relCol = (u) => (G.player && u.team !== G.player.team ? 0xff4a3a : 0x3aa0ff);
function decal(shape, x, z, dx, dz, o) {
  const g = new THREE.Group(); g.position.set(x, 0.06, z); g.rotation.y = yawOf(dx, dz);
  const mo = basicMat(o.col, o.o ?? 0.3), mf = basicMat(o.col, (o.o ?? 0.3) * 0.9);
  let outline, fill;
  if (shape === 'circle') { outline = new THREE.Mesh(GEO.ring, mo); fill = new THREE.Mesh(GEO.disc, mf); outline.scale.setScalar(o.r); fill.scale.setScalar(o.r); }
  else if (shape === 'cone') { outline = new THREE.Mesh(sectorGeo(o.ang), mo); fill = new THREE.Mesh(sectorGeo(o.ang), mf); outline.scale.setScalar(o.r); fill.scale.setScalar(o.r); mo.opacity *= 0.5; }
  else { outline = new THREE.Mesh(GEO.plane, mo); fill = new THREE.Mesh(GEO.plane, mf); outline.scale.set(o.w, o.len, 1); fill.scale.set(o.w, o.len, 1); outline.position.z = fill.position.z = o.len / 2; mo.opacity *= 0.5; }
  for (const m of [outline, fill]) { m.rotation.x = -Math.PI / 2; g.add(m); }
  if (shape === 'cone') { outline.rotation.z = 0; fill.rotation.z = 0; }
  scene.add(g);
  return { g, fill, shape, o };
}
function killDecal(d) { scene.remove(d.g); d.g.traverse((m) => m.material?.dispose()); }
function spawnArea(u, op, x, z, dx, dz) {
  const a = { owner: u, team: u.team, op, x, z, dx, dz, t: 0, delay: op.delay || 0, visualCol: u.kit.id === 'elementalist' && u.stance === 'ice' ? 0xbfefff : u.kit.col?.glow ?? 0xffffff };
  if (a.delay > 0) {
    a.decal = decal(op.shape, x, z, dx, dz, { r: op.r, ang: op.ang, len: op.len, w: op.w, col: relCol(u), o: 0.28 });
    a.decal.fill.scale.multiplyScalar(0.01);
    if (op.shell) { a.shell = new THREE.Mesh(GEO.sph, new THREE.MeshStandardMaterial({ color: 0x2a2624, roughness: 0.5 })); a.shell.scale.setScalar(0.35); a.sx = u.x; a.sz = u.z; scene.add(a.shell); }
    G.areas.push(a);
  } else resolveArea(a);
}
function inArea(a, v) {
  const op = a.op, r = urad(v), dx = v.x - a.x, dz = v.z - a.z, d = Math.hypot(dx, dz);
  if (op.shape === 'circle') return d <= op.r + r;
  if (op.shape === 'cone') { if (d <= r + 0.3) return true; if (d > op.r + r) return false; const c = (dx * a.dx + dz * a.dz) / d; return Math.acos(clamp(c, -1, 1)) <= (op.ang * Math.PI / 360) + Math.asin(Math.min(1, r / d)); }
  const t = dx * a.dx + dz * a.dz, s = Math.abs(-dx * a.dz + dz * a.dx); return t >= -r && t <= op.len + r && s <= op.w / 2 + r;
}
function resolveArea(a) {
  const u = a.owner, op = a.op;
  let targets = (op.heal ? allies(u) : foes(u)).filter((v) => inArea(a, v));
  if (op.single) targets = targets.sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z)).slice(0, 1);
  for (const v of targets) { if (op.dmg) hurt(u, v, op.dmg, { from: a, col: a.visualCol ?? u.kit.col?.glow, hitFx: op.hitFx }); applyFx(u, v, op.fx, a); }
  // 연출
  const col = a.visualCol ?? u.kit.col?.glow ?? 0xffffff;
  FX.area(a, col);
  if (op.shape === 'circle') { ringFx(a.x, a.z, op.r, col, 0.7, 0.45); dust(a.x, a.z, op.r * 0.6); if (op.r >= 3 && G.player && Math.hypot(G.player.x - a.x, G.player.z - a.z) < 20) G.shake = Math.max(G.shake, 0.12 + op.r * 0.02); }
  else if (op.shape === 'cone') slashFx(a, col);
  else { const d = decal('line', a.x, a.z, a.dx, a.dz, { len: op.len, w: op.w, col, o: 0.55 }); G.fx.push({ t: 0, dur: 0.25, decal: d }); dust(a.x + a.dx * op.len / 2, a.z + a.dz * op.len / 2, 2); }
  if (op.zone) spawnZone(u, op.zone, a.x, a.z);
  if (op.rock) addPillar(a.x, a.z, op.r * 0.6, op.rock);
}
function stepArea(a, dt) {
  a.t += dt;
  const k = clamp(a.t / a.delay, 0, 1);
  a.decal.fill.scale.setScalar(Math.max(0.01, k));
  if (a.decal.shape === 'circle' || a.decal.shape === 'cone') a.decal.fill.scale.multiplyScalar(a.op.r);
  else a.decal.fill.scale.set(a.op.w, a.op.len * k, 1);
  if (a.shell) { a.shell.position.set(a.sx + (a.x - a.sx) * k, 1.5 + Math.sin(k * Math.PI) * 9 * (1 - k * 0.1), a.sz + (a.z - a.sz) * k); }
  if (a.t >= a.delay) { killDecal(a.decal); if (a.shell) scene.remove(a.shell); resolveArea(a); a.dead = true; }
}

// ───────── 구역 ─────────
const ZONECOL = { fire: 0xff6a2a, ice: 0x9ae0ff, smoke: 0x2a2633, dome: 0x7fe0ff, vortex: 0x8a7aff, heal: 0x8affa0, totem: 0x8affa0, rain: 0xe8e0c0, haze: 0x7affff };
function spawnZone(u, op, x, z) {
  const zz = { owner: u, team: u.team, op, x, z, r: op.r, t: 0, tick: 0, dur: op.dur };
  if (op.look !== 'none') {
    const col = ZONECOL[op.look] ?? relCol(u);
    zz.g = new THREE.Group(); zz.g.position.set(x, 0.07, z); scene.add(zz.g);
    const ring = new THREE.Mesh(GEO.ring, basicMat(op.heal ? 0x8affa0 : col, 0.7)); ring.rotation.x = -Math.PI / 2; ring.scale.setScalar(op.r); zz.g.add(ring);
    const fill = new THREE.Mesh(GEO.disc, basicMat(col, op.look === 'smoke' ? 0.55 : 0.18)); fill.rotation.x = -Math.PI / 2; fill.scale.setScalar(op.r); zz.g.add(fill);
    if (op.look === 'dome') { const d = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16, 0, 6.283, 0, Math.PI / 2), basicMat(col, 0.16)); d.scale.setScalar(op.r); zz.g.add(d); }
    if (op.look === 'smoke') { for (let i = 0; i < 9; i++) { const s = new THREE.Mesh(GEO.sph, basicMat(0x3a3644, 0.45)); const a = rand(0, 6.28), r = rand(0, op.r * 0.8); s.position.set(Math.cos(a) * r, rand(0.8, 2), Math.sin(a) * r); s.scale.setScalar(rand(1.2, 2.2)); zz.g.add(s); } }
    if (op.look === 'totem') { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 2.2, 6), new THREE.MeshStandardMaterial({ color: 0x6b4a2e })); t.position.y = 1.1; t.castShadow = true; zz.g.add(t); const o = new THREE.Mesh(GEO.sph, new THREE.MeshBasicMaterial({ color: 0x9aff8a })); o.scale.setScalar(0.3); o.position.y = 2.4; zz.g.add(o); }
    if (op.look === 'vortex' || op.look === 'fire' || op.look === 'ice' || op.look === 'haze') { zz.swirl = new THREE.Mesh(GEO.cyl, basicMat(col, 0.12)); zz.swirl.scale.set(op.r * 0.95, 2.2, op.r * 0.95); zz.swirl.position.y = 1.1; zz.g.add(zz.swirl); }
  }
  if (op.follow) zz.follow = u;
  G.zones.push(zz);
}
function stepZone(z, dt) {
  z.t += dt;
  if (z.follow) { if (!z.follow.alive) z.t = z.dur; z.x = z.follow.x; z.z = z.follow.z; }
  if (z.g) { z.g.position.set(z.x, 0.07, z.z); if (z.swirl) z.swirl.rotation.y += dt * 2.5; }
  const op = z.op, inside = (v) => Math.hypot(v.x - z.x, v.z - z.z) < z.r + urad(v) * 0.5;
  if (op.pull) for (const v of foes(z.owner)) if (inside(v) && !knockImmune(v)) { const dx = z.x - v.x, dz = z.z - v.z, d = Math.hypot(dx, dz); if (d > 0.4) { v.x += dx / d * op.pull * dt; v.z += dz / d * op.pull * dt; } }
  if (op.smoke) for (const v of allies(z.owner)) if (inside(v)) v.st.stealth = Math.max(v.st.stealth || 0, 0.15);
  z.tick -= dt;
  if (z.tick <= 0 && (op.dmg || op.heal || op.fx)) {
    z.tick = op.tick || 0.5;
    if (op.dmg || op.fx) for (const v of foes(z.owner)) if (inside(v)) { if (op.dmg) hurt(z.owner, v, op.dmg, { dot: true, from: z }); applyFx(z.owner, v, op.fx, z); }
    if (op.heal) for (const v of allies(z.owner)) if (inside(v)) heal(v, op.heal, z.owner);
  }
  if (z.t >= z.dur) { if (z.g) scene.remove(z.g); z.dead = true; }
}

// ───────── 벽·기둥·소환 ─────────
function spawnWall(ax, az, bx, bz, dur) {
  const len = Math.hypot(bx - ax, bz - az), m = new THREE.Mesh(GEO.box, rockMat);
  m.scale.set(0.9, 2.6, len); m.position.set((ax + bx) / 2, -1.3, (az + bz) / 2); m.rotation.y = yawOf(bx - ax, bz - az); m.castShadow = true; m.receiveShadow = true; scene.add(m);
  G.walls.push({ ax, az, bx, bz, th: 0.9, h: 2.6, life: dur, t: 0, mesh: m });
  dust((ax + bx) / 2, (az + bz) / 2, len / 3);
}
function addPillar(x, z, r, dur) {
  const m = new THREE.Mesh(PILLAR_GEO, rockMat); m.scale.set(r, 1, r); m.position.set(x, -1.5, z); m.castShadow = true; scene.add(m);
  G.pillars.push({ x, z, r, life: dur, t: 0, mesh: m });
}
function doSummon(u, op, aim) {
  if (NET.puppet) return;
  if (op.kind === 'mine') {
    const mine = G.mines.filter((m) => m.owner === u); if (mine.length >= op.max) { scene.remove(mine[0].mesh); disposeTree(mine[0].mesh); mine[0].dead = true; }
    const c = areaCenter(u, op, aim), g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.15, 10), new THREE.MeshStandardMaterial({ color: 0x4a4440, metalness: 0.5, roughness: 0.5 })); base.position.y = 0.08; g.add(base);
    const led = new THREE.Mesh(GEO.sph, new THREE.MeshBasicMaterial({ color: TEAMCOL[u.team] })); led.scale.setScalar(0.09); led.position.y = 0.2; g.add(led);
    g.position.set(c.x, 0, c.z); scene.add(g);
    G.mines.push({ owner: u, team: u.team, x: c.x, z: c.z, r: op.r, life: op.dur, area: op.area, mesh: g, arm: 0.6 });
  } else if (op.kind === 'turret') {
    const mine = G.units.filter((v) => v.alive && v.owner === u && v.summon === 'turret'); if (mine.length >= op.max) hurt(null, mine[0], 9999);
    const c = areaCenter(u, op, aim), t = makeUnit(TURRET, u.team, c.x, c.z, { hp: op.hp, summon: 'turret', owner: u, life: op.dur, label: '포탑' });
    t.shot = op.shot; t.yaw = u.yaw; pushOut(t, 0.6); dust(c.x, c.z, 1.2);
  } else if (op.kind === 'clone') {
    const mine = G.units.filter((v) => v.alive && v.owner === u && v.summon === 'clone');
    for (let i = 0; i < op.n; i++) {
      if (mine.length + i >= op.max) hurt(null, mine[i % Math.max(1, mine.length)] ?? mine[0], 9999);
      const a = u.yaw + (op.n > 1 ? (i - (op.n - 1) / 2) * 1.2 : 0), x = u.x + Math.sin(a) * 2, z = u.z + Math.cos(a) * 2;
      const c = makeUnit(u.kit, u.team, x, z, { hp: op.hp, summon: 'clone', owner: u, life: op.dur, dmgMul: 0.3, label: u.isPlayer ? u.ui.querySelector('b').textContent : u.kit.name });
      c.yaw = u.yaw; c.ai.goal = { x: u.x + Math.sin(u.yaw) * 10, z: u.z + Math.cos(u.yaw) * 10 }; smoke(x, z, 0x7affff);
    }
  }
}

// ───────── 유닛 한 틱 ─────────
function stepUnit(u, dt) {
  for (const k in u.st) if (typeof u.st[k] === 'number' && !/V$|X$|Z$|Kind$|Mul$/.test(k) && u.st[k] > 0) {
    u.st[k] -= dt;
    if (k === 'burrow' && u.st[k] <= 0 && u.st.emerge) { const e = u.st.emerge; u.st.emerge = null; runOp(u, e, aimFor(u, u.x + Math.sin(u.yaw), u.z + Math.cos(u.yaw))); dust(u.x, u.z, 2.5); }
  }
  for (const s of u.shields) s.t -= dt; u.shields = u.shields.filter((s) => s.t > 0 && s.v > 0.5);
  for (let i = 0; i < 4; i++) u.cds[i] = Math.max(0, u.cds[i] - dt);
  u.spellCd = Math.max(0, (u.spellCd || 0) - dt);
  u.bcd = Math.max(0, u.bcd - dt); u.hitT = Math.max(0, u.hitT - dt * 4); u.faceT -= dt;
  if (u.recast) { u.recast.t -= dt; if (u.recast.t <= 0) u.recast = null; }
  if (u.charge) u.charge.t += dt;
  if (!u.alive) {
    u.deadT += dt;
    if (u.summon) { u.removeT -= dt; if (u.removeT <= 0) u.gone = true; return; }
    if (NET.puppet) return;
    u.respawn -= dt; if (u.respawn <= 0) respawn(u); return;
  }
  if (u.life !== Infinity && !NET.puppet) { u.life -= dt; if (u.life <= 0) { u.hp = 0; kill(null, u); return; } }
  if (u.summon === 'turret') { stepTurret(u, dt); return; }
  // 회복(훈련용 허수아비)
  if (u.ai.mode === 'dummy') { u.regenT -= dt; if (u.regenT <= 0) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * dt); }
  // 자기 팀 기지 발판 위에서는 빠르게 회복 (임시 규칙)
  const hb = BASES[u.team]; if (Math.hypot(u.x - hb.x, u.z - hb.z) < 13) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.2 * dt);

  // 공중
  if (u.y > 0 || u.vy > 0) {
    u.vy -= GRAV * dt; u.y += u.vy * dt;
    if (u.y <= 0) { u.y = 0; u.vy = 0; if (u.air) { u.air = false; dust(u.x, u.z, 0.8); } }
  }
  const ox = u.x, oz = u.z;
  if (u.leap) {
    const L = u.leap; L.t += dt; const k = clamp(L.t / L.dur, 0, 1);
    u.x = L.x0 + (L.x1 - L.x0) * k; u.z = L.z0 + (L.z1 - L.z0) * k; u.y = Math.sin(k * Math.PI) * L.h;
    u.yaw = yawOf(L.x1 - L.x0, L.z1 - L.z0) || u.yaw;
    if (k >= 1) { u.leap = null; u.y = 0; pushOut(u, urad(u)); dust(u.x, u.z, 2); if (L.land) runOp(u, L.land, aimFor(u, u.x + Math.sin(u.yaw), u.z + Math.cos(u.yaw))); if (u.isPlayer || (G.player && Math.hypot(G.player.x - u.x, G.player.z - u.z) < 15)) G.shake = Math.max(G.shake, 0.2); }
    return;
  }
  if (u.dash) {
    const D = u.dash, op = D.op, s = Math.min(D.rem, op.speed * dt);
    u.x += D.dx * s; u.z += D.dz * s; D.rem -= s;
    if (Math.random() < 0.5) sparkle(u.x, 0.3, u.z, 0xd8d0c0, 1);
    let stop = pushOut(u, urad(u));
    if (op.dmg != null && op.r) for (const v of foes(u)) {
      if (D.hit.has(v) || Math.hypot(v.x - u.x, v.z - u.z) > op.r + urad(v)) continue;
      D.hit.add(v); hurt(u, v, op.dmg, { from: u, hitFx: op.hitFx }); applyFx(u, v, op.fx, { x: u.x - D.dx, z: u.z - D.dz });
      if (op.stop) { stop = true; if (G.player === u || G.player === v) G.shake = Math.max(G.shake, 0.3); }
    }
    if (stop || D.rem <= 0) u.dash = null;
    return;
  }
  // 넉백
  if (Math.abs(u.kx) + Math.abs(u.kz) > 0.05) {
    u.x += u.kx * dt; u.z += u.kz * dt; const f = Math.exp(-7 * dt); u.kx *= f; u.kz *= f;
    if (pushOut(u, urad(u)) && u.knockWall) { applyFx(u.lastHitBy || u, u, [{ k: 'stun', t: u.knockWall }]); addFloat(u, '벽꿍!', '#ffb060', 1.1); dust(u.x, u.z, 1.5); u.knockWall = 0; u.kx = u.kz = 0; if (G.player) G.shake = Math.max(G.shake, 0.25); }
  } else { u.kx = u.kz = 0; u.knockWall = 0; }
  // 이동
  let wx = u.wx, wz = u.wz;
  if (u.st.fear > 0) { const dx = u.x - u.st.fearX, dz = u.z - u.st.fearZ, d = Math.hypot(dx, dz) || 1; wx = dx / d; wz = dz / d; }
  const mobile = u.st.stun <= 0 || !u.st.stun;
  // 12-05 PD: 공격·스킬 시전(예비 동작~후딜)과 차징 중에는 이동 불가. 돌진·도약은 스킬이 직접 움직인다.
  const casting = !!u.act || !!u.charge || u.st.flinch > 0; // 피격 경직도 같은 방식으로 제자리
  const can = mobile && !(u.st.root > 0) && u.y <= 0.05 && !casting;
  if (casting && u.y <= 0.05) { u.vx = 0; u.vz = 0; }
  const sp = can ? speedOf(u) : 0, wl = Math.hypot(wx, wz);
  const tvx = wl > 0.01 ? wx / wl * sp : 0, tvz = wl > 0.01 ? wz / wl * sp : 0;
  const acc = 1 - Math.exp(-dt * (u.y > 0.05 ? 2 : 14));
  u.vx += (tvx - u.vx) * acc; u.vz += (tvz - u.vz) * acc;
  u.x += u.vx * dt; u.z += u.vz * dt;
  pushOut(u, urad(u));
  // 이동 기준 진행률
  const moved = Math.hypot(u.x - ox, u.z - oz);
  u.spd = clamp(moved / dt / Math.max(4, u.kit.speed), 0, 1.2);
  u.phase += moved * 2.4 / u.scale;
  // 방향
  const turn = 1 - Math.exp(-dt * 16);
  let want = u.yaw;
  if (u.faceT > 0 || u.charge) want = u.faceYaw;
  else if (u.spd > 0.15 && !(u.st.fear > 0)) want = yawOf(u.vx, u.vz); // st 값이 없을 때(undefined)도 이동 방향을 보게
  else if (u.st.fear > 0 && u.spd > 0.1) want = yawOf(u.vx, u.vz);
  let dy = ((want - u.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  u.yaw += dy * turn;
  stepAct(u, dt);
  if (u.vis) { u.vis.t += dt; if (u.vis.t > u.vis.cast + 0.95) u.vis = null; }
}
function stepTurret(u, dt) {
  if (NET.puppet) return;
  u.bcd -= dt;
  const t = nearestTo(foes(u).filter((v) => !v.st.stealth && !lineBlocked(u.x, u.z, v.x, v.z)), u.x, u.z, u.shot.range);
  if (!t) return;
  u.yaw = yawOf(t.x - u.x, t.z - u.z);
  if (u.bcd <= 0) { u.bcd = u.shot.cd; NET.emit?.(['t', u.id, Math.round(t.x * 10), Math.round(t.z * 10)]); spawnProj(u, { ...u.shot, look: 'spark' }, aimFor(u, t.x, t.z)); }
}
function respawn(u) {
  const b = BASES[u.team];
  u.alive = true; u.hp = u.maxHp; u.x = b.x + rand(-3, 3); u.z = b.z + rand(-3, 3); u.y = 0; u.vy = 0; u.kx = u.kz = 0; u.vx = u.vz = 0;
  u.st = {}; u.shields = []; u.deadT = 0; u.yaw = u.faceYaw = u.team === 0 ? Math.PI * 0.75 : -Math.PI * 0.25; u.stance = 'fire';
  if (u.rig) { u.rig.glowMat.color.setHex(u.kit.col.glow); u.rig.glowMat.emissive.setHex(u.kit.col.glow); }
  ringFx(u.x, u.z, 2, TEAMCOL[u.team], 0.7, 0.8);
}
function separate() {
  const U = G.units.filter((u) => u.alive && !u.leap && u.summon !== 'turret');
  for (let i = 0; i < U.length; i++) for (let j = i + 1; j < U.length; j++) {
    const a = U[i], b = U[j]; if (a.st.ghost > 0 || b.st.ghost > 0 || a.st.burrow > 0 || b.st.burrow > 0) continue;
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), R = urad(a) + urad(b);
    if (d < R && d > 1e-4) { const p = (R - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; }
  }
}

// ───────── 인공지능 ─────────
function skillReach(s) {
  const op = s.ops[0];
  switch (op.t) {
    case 'proj': return op.range * 0.85;
    case 'area': return op.at === 'aim' ? op.range : (op.shape === 'line' ? op.len : op.r) * 0.9;
    case 'zone': return op.at === 'aim' ? op.range : op.r;
    case 'dash': return op.back ? 4 : op.dist + 1;
    case 'leap': return op.land ? op.range : 0;
    case 'blink': return op.range;
    case 'shells': return op.range;
    case 'wall': return op.range;
    case 'summon': return op.kind === 'clone' ? 18 : 14;
    default: return 10;
  }
}
function aiThink(u, dt) {
  const A = u.ai;
  A.think -= dt; if (A.think > 0) return; A.think = rand(0.1, 0.18);
  if (A.mode === 'dummy') { A.strafeT -= 0.15; if (A.strafeT <= 0) { A.strafe *= -1; A.strafeT = rand(1, 2.5); } u.wx = A.moving ? A.strafe : 0; u.wz = 0; return; }
  if (!u.alive || isCC(u) || u.dash) { u.wx = u.wz = 0; return; }
  const list = foes(u).filter((v) => !(v.st.stealth > 0) || Math.hypot(v.x - u.x, v.z - u.z) < 3);
  const prefer = (v) => Math.hypot(v.x - u.x, v.z - u.z) * (0.6 + 0.4 * v.hp / v.maxHp) + (v.summon ? 8 : 0);
  let t = null, best = 1e9;
  for (const v of list) { const s = prefer(v); if (s < best && Math.hypot(v.x - u.x, v.z - u.z) < 50) { best = s; t = v; } }
  const range = u.kit.range ?? 3;
  if (!t) {
    const g = A.goal || (u.summon ? u.owner : { x: 0, z: 0 });
    const dx = g.x - u.x, dz = g.z - u.z, d = Math.hypot(dx, dz);
    if (d > 4) { u.wx = dx / d; u.wz = dz / d; } else { u.wx = u.wz = 0; A.goal = null; }
    unstick(u, dt); return;
  }
  const dx = t.x - u.x, dz = t.z - u.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d;
  // 조준(예측 + 오차)
  const lead = d / 45, err = (u.st.blind > 0 ? 2.5 : 0.7) * (d / 15);
  const ax = t.x + t.vx * lead + rand(-err, err), az = t.z + t.vz * lead + rand(-err, err);
  const aim = aimFor(u, ax, az, t); A.aim = aim;
  // 이동: 선호 거리 유지 + 옆걸음
  A.strafeT -= 0.15; if (A.strafeT <= 0) { A.strafe = Math.random() < 0.5 ? -1 : 1; A.strafeT = rand(0.8, 2.2); }
  const lowHp = u.hp / u.maxHp < 0.22 && !u.summon;
  let mx = 0, mz = 0;
  if (lowHp) { const b = BASES[u.team], bx = b.x - u.x, bz = b.z - u.z, bd = Math.hypot(bx, bz) || 1; mx = bx / bd; mz = bz / bd; }
  else {
    if (d > range + 1) { mx += nx; mz += nz; } else if (d < range - 2.5 && range > 5) { mx -= nx; mz -= nz; }
    const sw = range > 5 ? 0.8 : 0.35; mx += -nz * A.strafe * sw; mz += nx * A.strafe * sw;
  }
  u.wx = mx; u.wz = mz;
  unstick(u, dt);
  if (u.summon === 'clone') { if (d < range + 1.5) tryBasic(u, aim); return; }
  if (!(u.spellCd > 0) && Math.random() < 0.25) {
    if (lowHp && d < 7) { if (tryBlink(u, mx, mz)) return; }
    else if (range < 5 && d > range + 1.5 && d < range + SPELL.dist && t.hp / t.maxHp < 0.5) { if (tryBlink(u, nx, nz)) return; }
  }
  if (u.act || u.charge) return;
  // 스킬 고르기
  const order = [3, 0, 1, 2].sort(() => Math.random() - 0.5);
  if (Math.random() < 0.55) for (const i of order) {
    const base = u.kit.sk[i]; if (!base || u.cds[i] > 0) continue;
    const s = specOf(u, i), op = s.ops[0];
    if (i === 3 && t.hp / t.maxHp > 0.75 && Math.random() < 0.6) continue;
    let ok = false;
    if (op.t === 'buff') ok = d < 9 && (op.stealth ? d > 4 : true);
    else if (op.t === 'shield' || op.t === 'cleanse') ok = u.hp / u.maxHp < 0.7 || allies(u).some((v) => v !== u && v.hp / v.maxHp < 0.55 && Math.hypot(v.x - u.x, v.z - u.z) < 15);
    else if (op.t === 'heal') ok = allies(u).some((v) => v.hp / v.maxHp < 0.7 && Math.hypot(v.x - u.x, v.z - u.z) < op.r);
    else if (op.t === 'zone' && (op.heal || op.revive)) ok = allies(u).some((v) => v.hp / v.maxHp < 0.6 && Math.hypot(v.x - u.x, v.z - u.z) < op.r) && d < 14;
    else if (op.t === 'zone' && op.blockProj) ok = d < 16 && t.kit.range > 6;
    else if (op.t === 'zone' && op.smoke) ok = d < 6 || lowHp;
    else if (op.t === 'toggle') ok = Math.random() < 0.15;
    else if (op.t === 'dash' && op.back) ok = d < 4 && range > 5;
    else if (op.t === 'blink' && op.exec) ok = d < op.range && t.hp / t.maxHp < 0.45;
    else if (op.t === 'swapClone') ok = lowHp || Math.random() < 0.2;
    else if (op.t === 'leap' && !op.land) ok = (lowHp && d < 6) || (d > range + 3 && d < 12 && range < 5);
    else if (op.t === 'selfKnock') ok = d < 8;
    else ok = d < skillReach(s) && (op.t !== 'proj' || !lineBlocked(u.x, u.z, t.x, t.z));
    if (lowHp && ['dash', 'leap'].includes(op.t) && !op.back) { const b = BASES[u.team]; const ra = aimFor(u, b.x, b.z); if (trySkill(u, i, ra)) return; }
    if (ok && trySkill(u, i, aim)) { if (s.charge) A.chargeFor = rand(0.5, 1.2); return; }
  }
  const bReach = u.kit.basic?.ops[0].t === 'proj' ? u.kit.basic.ops[0].range * 0.9 : (u.kit.basic?.ops[0].r ?? 2.5) + 0.3;
  if (d < bReach && (u.kit.basic?.ops[0].t !== 'proj' || !lineBlocked(u.x, u.z, t.x, t.z))) tryBasic(u, aim);
}
function unstick(u, dt) {
  const A = u.ai, moved = Math.hypot(u.x - A.lastX, u.z - A.lastZ);
  A.lastX = u.x; A.lastZ = u.z;
  if (A.turn > 0) { A.turn -= 0.15; const c = Math.cos(A.turnA), s = Math.sin(A.turnA); [u.wx, u.wz] = [u.wx * c - u.wz * s, u.wx * s + u.wz * c]; return; }
  if (Math.hypot(u.wx, u.wz) > 0.3 && moved < 0.15 && !u.act && !isCC(u)) { A.stuck += 0.15; if (A.stuck > 0.45) { A.turn = 0.9; A.turnA = (Math.random() < 0.5 ? 1 : -1) * rand(1.2, 1.8); A.stuck = 0; } }
  else A.stuck = 0;
}

// ───────── 플레이어 입력·카메라 ─────────
const keys = {}; let yaw = Math.PI * 0.75, pitch = 0.2, mouseDown = false, rmb = false;
const KEYMAP = { KeyQ: 0, KeyE: 1, KeyF: 2, KeyR: 3 };
addEventListener('keydown', (e) => {
  if (G.mode !== 'play') return;
  keys[e.code] = true;
  if (e.code in KEYMAP && !e.repeat) { const p = G.player; if (p && G.aim) trySkill(p, KEYMAP[e.code], G.aim); }
  if (e.code === 'Tab') { e.preventDefault(); $('#board').classList.add('on'); }
  if (e.code === 'KeyB') { if (NET.role) NET.leaveMatch(); else openSelect(); }
  if (e.code === 'Space' && !e.repeat) { e.preventDefault(); const p = G.player; if (p) { const mv = Math.hypot(p.wx, p.wz) > 0.1; tryBlink(p, mv ? p.wx : G.aim?.dx ?? Math.sin(p.yaw), mv ? p.wz : G.aim?.dz ?? Math.cos(p.yaw)); } }
});
addEventListener('keyup', (e) => {
  keys[e.code] = false;
  if (e.code === 'Tab') $('#board').classList.remove('on');
  const p = G.player; if (p?.charge && KEYMAP[e.code] === p.charge.i && G.aim) releaseCharge(p, G.aim);
});
const canvas = renderer.domElement;
canvas.addEventListener('mousedown', (e) => {
  if (G.mode !== 'play') return;
  if (document.pointerLockElement !== canvas) { try { const r = canvas.requestPointerLock(); if (r?.catch) r.catch(() => {}); } catch (_) {} }
  if (e.button === 0) mouseDown = true; if (e.button === 2) rmb = true;
});
addEventListener('mouseup', (e) => { if (e.button === 0) mouseDown = false; if (e.button === 2) rmb = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (G.mode !== 'play') return;
  if (document.pointerLockElement === canvas || rmb) { yaw -= e.movementX * 0.0026; pitch = clamp(pitch + e.movementY * 0.0022, -0.45, 1.05); }
});
document.addEventListener('pointerlockchange', () => { $('#lockhint').classList.toggle('on', document.pointerLockElement !== canvas && G.mode === 'play'); });

const ray = new THREE.Raycaster(), camFwd = new THREE.Vector3();
function updateCamera(dt) {
  const p = G.player; if (!p) return;
  const fx = Math.sin(yaw) * Math.cos(pitch), fy = -Math.sin(pitch), fz = Math.cos(yaw) * Math.cos(pitch);
  const rx = -Math.cos(yaw), rz = Math.sin(yaw);
  const hy = CAM.h * p.scaleNow + CAM.lift + (p.alive ? p.y * 0.6 : 0);
  const tx = p.x + rx * CAM.side, ty = hy, tz = p.z + rz * CAM.side;
  let dist = CAM.dist + (p.scaleNow - 1) * 3;
  // 카메라가 벽 속으로 들어가지 않게
  for (let s = 0.5; s <= dist; s += 0.25) { const cx = tx - fx * s, cy = ty - fy * s, cz = tz - fz * s; if (cy < 0.3 || solidAt(cx, cz, cy)) { dist = Math.max(1.2, s - 0.4); break; } }
  const sh = G.shake > 0 ? G.shake * 0.35 : 0;
  camera.position.set(tx - fx * dist + rand(-sh, sh), Math.max(0.4, ty - fy * dist) + rand(-sh, sh), tz - fz * dist + rand(-sh, sh));
  camera.lookAt(camera.position.x + fx, camera.position.y + fy, camera.position.z + fz);
  G.shake = Math.max(0, G.shake - dt * 1.6);
  // 조준: 화면 가운데에서 나가는 광선
  camFwd.set(fx, fy, fz);
  const o = camera.position, minT = dist + 0.6;
  let best = 120, tgt = null;
  for (const v of G.units) {
    if (!v.alive || v === p || v.st.burrow || (v.team !== p.team && v.st.stealth > 0)) continue;
    // 원기둥 근사
    const ox = o.x - v.x, oz = o.z - v.z, a = fx * fx + fz * fz, b = 2 * (ox * fx + oz * fz), c = ox * ox + oz * oz - (urad(v) * 1.1) ** 2, disc = b * b - 4 * a * c;
    if (disc < 0) continue;
    const t0 = (-b - Math.sqrt(disc)) / (2 * a); if (t0 < minT || t0 > best) continue;
    const y = o.y + fy * t0; if (y < v.y - 0.1 || y > v.y + 2.1 * v.scaleNow) continue;
    best = t0; tgt = v;
  }
  let gt = best;
  for (const b of MAP.boxes) { const t = rayBox(o, camFwd, b); if (t != null && t > minT && t < gt) { gt = t; tgt = null; } }
  if (fy < -0.001) { const t = -o.y / fy; if (t > minT && t < gt) { gt = t; tgt = null; } }
  if (tgt) gt = best;
  const ax = o.x + fx * gt, az = o.z + fz * gt;
  G.aim = aimFor(p, ax, az, tgt);
  const blocked = lineBlocked(p.x, p.z, tgt ? tgt.x : ax, tgt ? tgt.z : az);
  const ch = $('#cross'); ch.className = (tgt ? (tgt.team !== p.team ? 'foe' : 'ally') : '') + (blocked ? ' blocked' : '');
  // 그림자 카메라 따라가기
  sun.position.set(p.x - 30, 70, p.z + 25); sun.target.position.set(p.x, 0, p.z);
}
function rayBox(o, d, b) {
  let tmin = -Infinity, tmax = Infinity;
  for (const [oo, dd, lo, hi] of [[o.x, d.x, b.x0, b.x1], [o.y, d.y, 0, b.h], [o.z, d.z, b.z0, b.z1]]) {
    if (Math.abs(dd) < 1e-9) { if (oo < lo || oo > hi) return null; continue; }
    let t1 = (lo - oo) / dd, t2 = (hi - oo) / dd; if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) return null;
  }
  return tmin > 0 ? tmin : null;
}
function playerInput() {
  const p = G.player; if (!p) return;
  const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), r = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
  p.wx = fx * f + rx * r; p.wz = fz * f + rz * r;
  p.sprint = !!(keys.ShiftLeft || keys.ShiftRight);
  if (mouseDown && G.aim) tryBasic(p, G.aim);
  if (p.charge) { p.faceYaw = yawOf(G.aim.dx, G.aim.dz); p.faceT = 0.3; }
}

// ───────── 연출 ─────────
function burst(x, y, z, col, n) { FX.burst(x, y, z, col, n); }
function sparkle(x, y, z, col, sp = 5) { FX.sparkle(x, y, z, col, sp); }
function ringFx(x, z, r, col, o, dur) { FX.ring(x, z, r, col, o, dur); }
function dust(x, z, r) { FX.dust(x, z, r); }
function smoke(x, z, col) { FX.smoke(x, z, col); }
function slashFx(a, col) {
  const d = decal('cone', a.x, a.z, a.dx, a.dz, { r: a.op.r, ang: a.op.ang, col, o: 0.5 });
  G.fx.push({ t: 0, dur: 0.18, decal: d });
}
function beam(a, b, col, dur = 0.25) {
  FX.beam(a, b, col, dur);
}
function stepFx(dt) {
  FX.step(dt);
  for (const f of G.fx) {
    f.t += dt; const k = f.t / f.dur;
    if (f.m) { f.m.position.x += f.vx * dt; f.m.position.y += f.vy * dt; f.m.position.z += f.vz * dt; f.vy -= 14 * dt; f.m.rotation.x += f.spin * dt; f.m.scale.setScalar(Math.max(0.01, 1 - k)); }
    if (f.ring) { f.ring.scale.setScalar(f.r * (0.3 + 0.7 * Math.min(1, k * 1.6))); f.ring.material.opacity = f.o * (1 - k); }
    if (f.decal) { f.decal.fill.material.opacity = 0.5 * (1 - k); }
    if (f.line && f.a && f.b) { const p = f.line.geometry.attributes.position; p.setXYZ(0, f.a.x, f.a.y + 1.2, f.a.z); p.setXYZ(1, f.b.x, f.b.y + 1.2, f.b.z); p.needsUpdate = true; }
    if (k >= 1) { if (f.m) scene.remove(f.m); if (f.ring) scene.remove(f.ring); if (f.decal) killDecal(f.decal); if (f.line) scene.remove(f.line); f.dead = true; }
  }
  G.fx = G.fx.filter((f) => !f.dead);
}

// ───────── 화면 표시 ─────────
const floats = [];
function addFloat(u, text, col, size = 1) {
  const el = document.createElement('div'); el.className = 'float'; el.textContent = text; el.style.color = col; el.style.fontSize = (15 * size) + 'px';
  $('#tags').appendChild(el); floats.push({ el, x: u.x + rand(-0.4, 0.4), y: u.y + 2.2 * u.scale, z: u.z + rand(-0.4, 0.4), t: 0 });
}
const tmpV = new THREE.Vector3();
function project(x, y, z) { tmpV.set(x, y, z).project(camera); return { x: (tmpV.x + 1) / 2 * view.clientWidth, y: (1 - tmpV.y) / 2 * view.clientHeight, ok: tmpV.z < 1 }; }
const STATUS = [['stun', '기절'], ['root', '속박'], ['fear', '공포'], ['disarm', '무장 해제'], ['slow', '둔화'], ['mark', '표식'], ['blind', '흔들림'], ['block', '막기'], ['counter', '반격 자세'], ['giant', '거대화'], ['mech', '기계'], ['ghost', '유령화'], ['stealth', '은신'], ['burrow', '땅속']];
function statusText(u) {
  const out = [];
  if (u.y > 0.3 && u.air) out.push('공중');
  for (const [k, n] of STATUS) if (u.st[k] > 0.05 && !(k === 'stealth' && u.st[k] < 0.2)) out.push(`${n} ${u.st[k].toFixed(1)}`);
  return out.slice(0, 2).join(' · ');
}
function render(dt) {
  const p = G.player;
  for (const u of G.units) {
    const hidden = (u.st.stealth > 0 || u.st.burrow > 0);
    const enemyHidden = isHiddenFrom(u, p);
    const s = u.st.mech > 0 ? 1.5 : u.st.giant > 0 ? 1.35 : 1;
    u.scaleNow += ((u.kit.body?.s ?? 1) * s - u.scaleNow) * (1 - Math.exp(-dt * 8)); u.scale = u.scaleNow;
    // 피격 모션 진행(경직 0.25초 + 회복 0.15초). 방장은 flinch()가, PvP 게스트는 받은 경직 상태로 시작한다.
    if (u.st.flinch > 0 && u.flA == null) { u.flA = 0; u.vis = null; }
    if (u.flA != null) { u.flA += dt; if (u.flA > FLINCH + 0.15 || !u.alive) u.flA = null; }
    // 회복 구간(경직 끝~0.4초)에 움직이거나 새 동작을 시작하면 피격 모션을 바로 끝낸다(전신 재생이라 발이 미끄러지거나 새 공격이 가려지지 않게).
    if (u.flA != null && !(u.st.flinch > 0) && (u.act || u.charge || u.dash || u.leap || Math.hypot(u.vx || 0, u.vz || 0) > 0.3)) u.flA = null;
    const hitAct = u.flA != null ? { kind: 'hit', u: clamp(u.flA / (FLINCH + 0.15), 0, 1), hit: 0.3 } : null;
    if (u.rig) {
      const R = u.rig;
      R.root.visible = !enemyHidden && !(u.st.burrow > 0) && !(u.gone);
      R.root.position.set(u.x, u.y + (u.alive ? 0 : -Math.max(0, u.deadT - 2) * 0.6), u.z);
      R.root.rotation.y = u.yaw; R.root.scale.setScalar(u.scaleNow);
      const a = u.act, sp = u.act?.spec;
      const actP = a ? { kind: a.anim, u: clamp(a.t / a.end, 0, 1), hit: a.cast / a.end } : (u.dash ? { kind: u.dash.back ? 'roll' : 'dash', u: 0.5, hit: 0.1 } : u.leap ? { kind: 'leap', u: u.leap.t / u.leap.dur, hit: 0.5 } : null);
      poseRig(R, {
        spd: Math.min(1, u.spd), phase: u.phase, time: G.time + u.id, act: actP, hold: u.charge ? 'aim' : (u.st.block > 0 ? 'block' : u.st.counter > 0 ? 'block' : null),
        air: u.air && u.y > 0.2, stun: u.st.stun > 0, dead: u.alive ? 0 : u.deadT, hit: u.hitT, dashing: !!u.dash,
        spinA: u.st.spin > 0 ? G.time * 18 : 0, rolling: u.dash?.back ? -(1 - u.dash.rem / u.dash.op.dist) * Math.PI * 2 : 0,
      }, dt);
      const op = hidden ? 0.3 : u.st.ghost > 0 ? 0.45 : u.summon === 'clone' && p && u.team === p.team ? 0.75 : 1;
      setRigFx(R, u.hitT * u.hitT * 0.55, op, u.st.mech > 0 ? 0x5ad8ff : 0xffffff);
    }
    if (u.model) {
      const M = u.model;
      M.root.visible = !enemyHidden && !(u.st.burrow > 0) && !u.gone;
      M.root.position.set(u.x, u.y + (u.alive ? 0 : -Math.max(0, u.deadT - 2.5) * 0.6), u.z);
      const vi = u.alive ? u.vis : null;
      const actP = u.dash || u.leap ? null : vi ? { kind: vi.anim, t: vi.t, cast: vi.cast } : null;
      const lean = actP && vi.anim !== 'block' ? Math.exp(-(((vi.t - vi.cast) / 0.13) ** 2)) * 0.16 : 0;
      M.root.rotation.set((u.air && u.y > 0.2 ? -0.35 : 0) + lean, u.yaw, 0, 'YXZ'); M.root.scale.setScalar(u.scaleNow);
      const actL = hitAct || actP || (u.dash ? { kind: u.dash.back ? 'roll' : 'dash', u: clamp(1 - u.dash.rem / u.dash.op.dist, 0, 1), hit: 0.02 }
        : u.leap ? { kind: 'leap', u: clamp(u.leap.t / u.leap.dur, 0, 1), hit: 0.02 } : null);
      const c = Math.cos(u.yaw), s = Math.sin(u.yaw), sp = Math.hypot(u.vx, u.vz) || 1;
      animateModel(M, {
        spd: Math.min(1, u.spd), moveF: (u.vx * s + u.vz * c) / sp, moveR: -(u.vx * c - u.vz * s) / sp, act: actL,
        hold: u.charge ? 'aim' : u.st.spin > 0 ? 'spin' : (u.st.block > 0 || u.st.counter > 0) ? 'block' : null,
        air: u.air && u.y > 0.2, stun: u.st.stun > 0, dead: u.alive ? 0 : u.deadT, hit: hitAct ? 0 : u.hitT, time: G.time + u.id,
      }, dt);
      const op = hidden ? 0.3 : u.st.ghost > 0 ? 0.45 : u.summon === 'clone' && p && u.team === p.team ? 0.75 : 1;
      setModelFx(M, u.hitT * u.hitT * 0.6, op, u.st.mech > 0 ? 0x5ad8ff : 0xffffff);
    }
    if (u.mesh) { u.mesh.position.set(u.x, 0, u.z); u.mesh.userData.head.rotation.y = u.yaw; u.mesh.visible = u.alive || u.removeT > 0; }
    u.ring.visible = u.alive && !enemyHidden; u.ring.position.set(u.x, 0.05, u.z); u.ring.scale.setScalar(urad(u) * 1.25);
    // 머리 위 표시
    const show = u.alive && !enemyHidden && (!p || Math.hypot(u.x - p.x, u.z - p.z) < 55);
    if (show) {
      const sc = project(u.x, u.y + 2.25 * u.scaleNow + 0.2, u.z);
      if (sc.ok) {
        u.ui.style.display = ''; u.ui.style.transform = `translate(${sc.x}px,${sc.y}px)`;
        const sh = u.shields.reduce((a, s) => a + s.v, 0), tot = Math.max(u.maxHp, u.hp + sh);
        u.ui.querySelector('s').style.width = (u.hp / tot * 100) + '%';
        u.ui.querySelector('u').style.width = (sh / tot * 100) + '%'; u.ui.querySelector('u').style.left = (u.hp / tot * 100) + '%';
        u.ui.querySelector('em').textContent = statusText(u);
      } else u.ui.style.display = 'none';
    } else u.ui.style.display = 'none';
  }
  for (const pr of G.projs) {
    pr.mesh.position.set(pr.x, pr.y, pr.z); pr.mesh.rotation.y = yawOf(pr.dx, pr.dz);
    if (pr.op.look === 'tornado') { pr.mesh.rotation.y += G.time * 10; pr.mesh.position.y = 1.1; }
    if (pr.op.look === 'disc') pr.mesh.rotation.z = G.time * 20;
    if (pr.line) { const g = pr.line.geometry.attributes.position; g.setXYZ(0, pr.owner.x, 1.3 * pr.owner.scale, pr.owner.z); g.setXYZ(1, pr.x, pr.y, pr.z); g.needsUpdate = true; }
  }
  for (const w of G.walls) { w.mesh.position.y = Math.min(1.3, -1.3 + w.t * 18) - (w.life - w.t < 0.3 ? (0.3 - (w.life - w.t)) * 8 : 0); }
  for (const pl of G.pillars) { pl.mesh.position.y = Math.min(1.5, -1.5 + pl.t * 20) - (pl.life - pl.t < 0.3 ? (0.3 - (pl.life - pl.t)) * 9 : 0); }
  for (const f of floats) {
    f.t += dt; f.y += dt * 1.4; const sc = project(f.x, f.y, f.z);
    f.el.style.transform = `translate(${sc.x}px,${sc.y}px)`; f.el.style.opacity = String(1 - Math.max(0, f.t - 0.5) / 0.5); f.el.style.display = sc.ok ? '' : 'none';
    if (f.t > 1) { f.el.remove(); f.dead = true; }
  }
  for (let i = floats.length - 1; i >= 0; i--) if (floats[i].dead) floats.splice(i, 1);
  for (const c of MAP.crystals) c.rotation.y += dt * 0.6;
  hud();
  FX.setViewport(renderer.domElement.height, camera.fov);
  FX.setCamera(camera); // 12-06 Hit FX: 몸 중앙 FX가 몸에 가려지지 않게 카메라 쪽 표면으로 보이게 함(HIT_FX.md)
  FX.update(G, dt);
  renderer.render(scene, camera);
}
function hud() {
  const p = G.player; if (!p) return;
  $('#score').innerHTML = `<span class="b">${G.score[0]}</span><small>${fmtTime(G.time)}</small><span class="r">${G.score[1]}</span>`;
  const slots = $('#skills').children;
  const specs = [basicSpec(p), ...p.kit.sk.map((_, i) => specOf(p, i)), SPELL];
  specs.forEach((s, i) => {
    const el = slots[i]; if (!el) return;
    const cd = i === 0 ? p.bcd : i === 5 ? (p.spellCd || 0) : p.cds[i - 1], max = s.cd;
    el.querySelector('.n').textContent = s.name;
    el.style.setProperty('--cd', String(cd > 0 ? cd / max : 0));
    el.querySelector('.t').textContent = cd > 0.05 && max > 1.5 ? (cd < 10 ? cd.toFixed(1) : Math.ceil(cd)) : '';
    el.classList.toggle('ready', cd <= 0);
    el.classList.toggle('recast', !!(p.recast && p.recast.i === i - 1));
  });
  const hpTot = Math.max(p.maxHp, p.hp + p.shields.reduce((a, s) => a + s.v, 0));
  $('#hp s').style.width = (p.hp / hpTot * 100) + '%';
  $('#hp u').style.left = (p.hp / hpTot * 100) + '%'; $('#hp u').style.width = (p.shields.reduce((a, s) => a + s.v, 0) / hpTot * 100) + '%';
  $('#hp b').textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
  $('#me').textContent = statusText(p);
  const c = p.charge; $('#charge').style.display = c ? '' : 'none'; if (c) $('#charge i').style.width = (clamp(c.t / c.spec.charge, 0, 1) * 100) + '%';
  $('#dead').style.display = p.alive ? 'none' : ''; if (!p.alive) $('#dead b').textContent = Math.ceil(p.respawn);
  $('#stance').textContent = p.kit.id === 'elementalist' ? (p.stance === 'fire' ? '불 태세' : '얼음 태세') : '';
  minimap();
  if ($('#board').classList.contains('on')) {
    const rows = G.units.filter((u) => !u.summon).sort((a, b) => a.team - b.team || b.kills - a.kills);
    const T = $('#boardT'); T.innerHTML = '<tr><td>팀</td><td>캐릭터</td><td class="n">처치</td><td class="n">쓰러짐</td></tr>' + rows.map(() => '<tr><td></td><td></td><td class="n"></td><td class="n"></td></tr>').join('');
    rows.forEach((u, i) => { const c = T.rows[i + 1].cells; c[0].textContent = u.team === 0 ? '블루' : '레드'; c[0].style.color = u.team === 0 ? '#7ac0ff' : '#ff8a7a'; c[1].textContent = (u.isPlayer ? '나 · ' : '') + u.kit.name; c[2].textContent = u.kills; c[3].textContent = u.deaths; });
  }
}
const fmtTime = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function pushFeed(k, t) {
  const el = document.createElement('div');
  const kn = k ? k.kit.name : '자연사', tn = t.kit.name;
  el.innerHTML = `<span class="${k?.team === 0 ? 'b' : 'r'}"></span> ▸ <span class="${t.team === 0 ? 'b' : 'r'}"></span>`;
  el.children[0].textContent = (k?.isPlayer ? '나 · ' : '') + kn; el.children[1].textContent = (t.isPlayer ? '나 · ' : '') + tn;
  $('#feed').prepend(el); setTimeout(() => el.remove(), 5000);
}
const mm = $('#mini'), mctx = mm.getContext('2d');
function minimap() {
  const S = mm.width, k = S / (HALF * 2), P = (v) => (v + HALF) * k, p = G.player;
  mctx.drawImage(MAP.tex, 0, 0, S, S);
  mctx.fillStyle = 'rgba(60,55,48,.95)';
  for (const b of MAP.boxes) mctx.fillRect(P(b.x0), P(b.z0), (b.x1 - b.x0) * k, (b.z1 - b.z0) * k);
  for (const u of G.units) {
    if (!u.alive || u.summon) continue;
    if (u.team !== p.team && (u.st.stealth > 0 || u.st.burrow > 0)) continue;
    mctx.fillStyle = u.team === 0 ? '#3a9cff' : '#ff4a3a';
    mctx.beginPath(); mctx.arc(P(u.x), P(u.z), u.isPlayer ? 5 : 3.5, 0, 7); mctx.fill();
    if (u.isPlayer) { mctx.strokeStyle = '#fff'; mctx.lineWidth = 2; mctx.stroke(); mctx.beginPath(); mctx.moveTo(P(u.x), P(u.z)); mctx.lineTo(P(u.x) + Math.sin(yaw) * 12, P(u.z) + Math.cos(yaw) * 12); mctx.stroke(); }
  }
}

// ───────── 판 진행 ─────────
function clearMatch() {
  FX.clear();
  for (const u of [...G.units]) removeUnit(u);
  for (const p of G.projs) endProj(p, false);
  for (const a of G.areas) { killDecal(a.decal); if (a.shell) scene.remove(a.shell); }
  for (const z of G.zones) if (z.g) scene.remove(z.g);
  for (const w of G.walls) scene.remove(w.mesh);
  for (const p of G.pillars) scene.remove(p.mesh);
  for (const m of G.mines) { scene.remove(m.mesh); disposeTree(m.mesh); }
  for (const f of G.fx) { if (f.m) scene.remove(f.m); if (f.ring) scene.remove(f.ring); if (f.decal) killDecal(f.decal); if (f.line) scene.remove(f.line); }
  Object.assign(G, { units: [], projs: [], areas: [], zones: [], walls: [], pillars: [], mines: [], later: [], fx: [], time: 0, score: [0, 0], player: null });
  for (const f of floats) f.el.remove(); floats.length = 0; $('#feed').innerHTML = '';
}
// 검증용: PvP 상태 확인 (__pvp.NET.stats(), __pvp.G.units 등)
window.__pvp = { G, NET, get PVP() { return PVP; } };
function startMatch(mode) {
  clearMatch(); G.myTeam = 0;
  G.mode = 'play'; G.match = mode;
  const kit = KITS[pickIdx];
  const others = KITS.filter((k) => k !== kit).sort(() => Math.random() - 0.5);
  if (mode === 'team') {
    G.player = makeUnit(kit, 0, -18, 18, { player: true, label: '나' });
    for (let i = 0; i < 3; i++) makeUnit(others[i], 0, -18 + rand(-4, 4), 18 + rand(-4, 4));
    for (let i = 0; i < 4; i++) makeUnit(others[3 + i], 1, 18 + rand(-4, 4), -18 + rand(-4, 4));
    yaw = Math.PI * 0.75;
  } else {
    G.player = makeUnit(kit, 0, -6, 6, { player: true, label: '나' });
    const spots = [[4, -4], [0, -9], [9, 0], [10, -10], [-2, -16]];
    spots.forEach(([x, z], i) => { const d = makeUnit(others[i], 1, x, z, { ai: 'dummy', label: '허수아비 · ' + others[i].name }); d.ai.moving = i >= 3; d.yaw = d.faceYaw = Math.PI * 0.75 + Math.PI; });
    yaw = Math.PI * 0.75;
  }
  pitch = CAM.pitch;
  buildSkillBar(kit);
  $('#select').classList.remove('on'); $('#hud').classList.add('on');
  $('#lockhint').classList.add('on');
}
const ICON_DIR = 'assets/icons/';
const dropBrokenImgs = (el) => el.querySelectorAll('img').forEach((im) => im.addEventListener('error', () => im.remove(), { once: true }));
function buildSkillBar(kit) {
  const keysTxt = ['좌클릭', 'Q', 'E', 'F', 'R', 'Space'];
  const icons = [...['basic', 'q', 'e', 'f', 'r'].map((sl) => `${kit.id}_${sl}.svg`), `spell_${SPELL.id}.svg`];
  $('#skills').innerHTML = keysTxt.map((k, i) => `<div class="slot"><img class="ic" alt="" src="${ICON_DIR}${icons[i]}"><span class="k">${k}</span><span class="n"></span><span class="t"></span></div>`).join('');
  dropBrokenImgs($('#skills'));
}
function step(dt) {
  G.time += dt;
  for (const l of G.later) { l.t -= dt; if (l.t <= 0) { l.fn(); l.done = true; } }
  G.later = G.later.filter((l) => !l.done);
  NET.preStep?.(dt);
  for (const u of G.units) if (!u.isPlayer && !u.remote && !NET.puppet && u.alive) aiThink(u, dt);
  const p = G.player; if (p?.charge && !p.alive) p.charge = null;
  for (const u of [...G.units]) stepUnit(u, dt);
  separate();
  for (const pr of G.projs) stepProj(pr, dt);
  G.projs = G.projs.filter((x) => !x.dead);
  for (const a of G.areas) stepArea(a, dt);
  G.areas = G.areas.filter((x) => !x.dead);
  for (const z of G.zones) stepZone(z, dt);
  G.zones = G.zones.filter((x) => !x.dead);
  for (const w of G.walls) { w.t += dt; if (w.t >= w.life) { scene.remove(w.mesh); w.dead = true; } }
  G.walls = G.walls.filter((x) => !x.dead);
  for (const pl of G.pillars) { pl.t += dt; if (pl.t >= pl.life) { scene.remove(pl.mesh); pl.dead = true; } }
  G.pillars = G.pillars.filter((x) => !x.dead);
  for (const m of G.mines) {
    m.life -= dt; m.arm -= dt; if (m.life <= 0) { scene.remove(m.mesh); disposeTree(m.mesh); m.dead = true; continue; }
    if (m.dead || m.arm > 0) continue;
    const hit = foes(m.owner).find((v) => v.y < 0.3 && Math.hypot(v.x - m.x, v.z - m.z) < m.r);
    if (hit) { spawnArea(m.owner, m.area, m.x, m.z, 0, 1); scene.remove(m.mesh); disposeTree(m.mesh); m.dead = true; }
  }
  G.mines = G.mines.filter((x) => !x.dead);
  for (const u of [...G.units]) if (u.gone) removeUnit(u);
}

// ───────── 캐릭터 선택 화면 ─────────
let preview = null, previewT = 0;
function openSelect() {
  clearMatch(); G.mode = 'select';
  if (document.pointerLockElement) document.exitPointerLock();
  $('#hud').classList.remove('on'); $('#select').classList.add('on'); $('#lockhint').classList.remove('on');
  renderPick();
}
function renderPick() {
  const list = $('#roster');
  list.innerHTML = KITS.map((k, i) => `<button class="card${i === pickIdx ? ' on' : ''}" data-i="${i}" style="--c:#${k.col.glow.toString(16).padStart(6, '0')}"><img class="ci" alt="" src="${ICON_DIR}char_${k.id}.svg"><b>${k.name}</b><small>${k.role}</small></button>`).join('');
  dropBrokenImgs(list);
  const k = KITS[pickIdx];
  const rows = [['좌클릭', k.basic.name, k.basic.ops[0].t === 'proj' ? '원거리' : '근접'],
    ...k.sk.map((s, i) => { const v = s.stance ? s.stance.fire : s; const alt = s.stance ? ` / 얼음: ${s.stance.ice.name}` : ''; return [['Q', 'E', 'F', 'R'][i], v.name + alt, (s.stance ? `불: ${v.desc} / 얼음: ${s.stance.ice.desc}` : v.desc) + ` · ${v.cd}초`]; }),
    ['Space', SPELL.name + ' (공용 스펠)', `이동 키 방향(없으면 조준 방향)으로 ${SPELL.dist}m 순간이동 · ${SPELL.cd}초`]];
  $('#detail').innerHTML = `<h2></h2><p class="role"></p><p class="desc"></p><table>${rows.map(() => '<tr><td class="k"></td><td><b></b><span></span></td></tr>').join('')}</table><p class="stat"></p>`;
  const d = $('#detail'); d.querySelector('h2').textContent = k.name; d.querySelector('.role').textContent = k.role; d.querySelector('.desc').textContent = k.desc;
  [...d.querySelectorAll('tr')].forEach((tr, i) => { tr.querySelector('.k').textContent = rows[i][0]; tr.querySelector('b').textContent = rows[i][1]; tr.querySelector('span').textContent = rows[i][2]; });
  d.querySelector('.stat').textContent = `체력 ${k.hp} · 이동 속도 ${k.speed} m/s`;
  dropPreview();
  const pm = modelReady() && LOOK[k.id] ? makeModel(k) : null;
  if (pm) { preview = { model: pm, kit: k, rig: { root: new THREE.Group() } }; scene.add(preview.model.root); preview.model.root.position.set(BASES[0].x + 6, 0.45, BASES[0].z - 6); }
  else { preview = { rig: buildRig(k), kit: k, i: 0 }; preview.rig.teamMat.color.setHex(TEAMCOL[0]); preview.rig.teamMat.emissive.setHex(TEAMCOL[0]); }
  preview.rig.root.position.set(BASES[0].x + 6, 0.45, BASES[0].z - 6); scene.add(preview.rig.root); previewT = 0;
}
$('#roster').addEventListener('click', (e) => { const b = e.target.closest('.card'); if (!b) return; pickIdx = +b.dataset.i; renderPick(); });
function dropPreview() { if (preview) { scene.remove(preview.rig.root); disposeTree(preview.rig.root, false); if (preview.model) { scene.remove(preview.model.root); disposeModel(preview.model); } preview = null; } }
$('#go-team').addEventListener('click', () => { dropPreview(); startMatch('team'); });
$('#go-train').addEventListener('click', () => { dropPreview(); startMatch('train'); });
$('#to-select').addEventListener('click', () => (NET.role ? NET.leaveMatch() : openSelect()));
// ───────── PvP 연결부 (pvp.js가 쓰는 내부 함수 모음) ─────────
function beginPlay(kit, team, mode) {
  G.mode = 'play'; G.match = mode; yaw = team === 0 ? Math.PI * 0.75 : -Math.PI * 0.25; pitch = CAM.pitch;
  dropPreview(); buildSkillBar(kit);
  $('#select').classList.remove('on'); $('#hud').classList.add('on'); $('#lockhint').classList.add('on');
}
function mirrorUnit(id, kit, team, x, z, o = {}) { const keep = G.uid; G.uid = id; const u = makeUnit(kit, team, x, z, o); G.uid = Math.max(keep, id + 1); return u; }
const unitById = (id) => (id ? G.units.find((u) => u.id === id) : null) || null;
function specFromKey(u, key) {
  if (key === 'b') return u.kit.basic;
  if (key === 'm') return basicSpec(u);
  if (key[0] === 'k') return specOf(u, +key[1]);
  if (key[0] === 'c') {
    const i = +key[1], f = +key.split(':')[1] || 0, s = specOf(u, i), op = s.ops[0], ch = op.chg; if (!ch) return s;
    return { ...s, cast: 0.06, anim: 'shoot', ops: [{ ...op, range: op.range + (ch.range - op.range) * f, dmg: Math.round(op.dmg + (ch.dmg - op.dmg) * f), speed: op.speed + (ch.speed - op.speed) * f, r: op.r + 0.25 * f }] };
  }
  return null;
}
function turretShotOf(owner) { for (const s of owner?.kit.sk || []) for (const op of s.ops || []) if (op.kind === 'turret') return op.shot; return null; }
const PVP = createPvp({
  G, NET, KITS, rand, aimFor, tryBasic, trySkill, releaseCharge, tryBlink, pushFeed, clearMatch, removeUnit, openSelect, beginPlay, mirrorUnit, unitById,
  makeUnit, pickIdx: () => pickIdx, firing: () => mouseDown,
  replayStart: (u, key, aim) => { const s = specFromKey(u, key); if (s && u.alive) startCast(u, s, aim, '', true); },
  replayFire: (u, aim, key) => { const s = specFromKey(u, key); if (s && u.alive) for (const op of s.ops) runOp(u, op, aim); },
  showHit: (t, a, flags, src, hitFx) => {
    addFloat(t, String(a), flags & 1 ? '#bfe6ff' : (src?.isPlayer ? '#ffffff' : t.isPlayer ? '#ff6a5a' : '#ffd28a'), a >= 60 ? 1.15 : 0.9);
    playHitFx(t, hitFx || null, a, src?.kit?.col?.glow ?? 0xfff2c0, a >= 60, src || t, { absorbed: !!(flags & 1), blocked: !!(flags & 2) }); t.hitT = 1;
    if ((src?.isPlayer || t.isPlayer) && a >= 60) G.shake = Math.max(G.shake, t.isPlayer ? 0.35 : 0.18);
  },
  showHeal: (t, v) => addFloat(t, '+' + v, '#8affa0', 0.9),
  blinkFx: (u, x0, z0, x1, z1) => { const c = u.kit.col?.glow ?? 0xffffff; smoke(x0, z0, c); ringFx(x0, z0, 1.1, c, 0.55, 0.3); smoke(x1, z1, c); ringFx(x1, z1, 1.4, c, 0.6, 0.35); },
  turretShot: (u, tx, tz) => { const sh = u.shot || turretShotOf(u.owner); if (sh) spawnProj(u, { ...sh, look: 'spark' }, aimFor(u, tx, tz)); },
  respawnFx: (u) => ringFx(u.x, u.z, 2, TEAMCOL[u.team], 0.7, 0.8),
  mirrorSummon: (e) => {
    const [id, ki, team, sm, ownerId, x, z, , , , maxHp] = e; const owner = unitById(ownerId); if (!sm) return null;
    const kit = ki >= 0 ? KITS[ki] : TURRET;
    const u = mirrorUnit(id, kit, team, x / 10, z / 10, { summon: sm === 2 ? 'turret' : sm === 1 ? 'clone' : 'other', owner, hp: maxHp, label: sm === 2 ? '포탑' : owner?.ui.querySelector('b').textContent ?? kit.name });
    if (sm === 2) u.shot = turretShotOf(owner);
    return u;
  },
});
function previewFrame(dt) {
  if (!preview) return;
  previewT += dt;
  const k = preview.kit, cyc = 1.6, idx = Math.floor(previewT / cyc) % 6, u = (previewT % cyc) / cyc;
  const list = [k.basic, ...k.sk.map((s) => (s.stance ? s.stance.fire : s))];
  const sp = idx < 5 ? list[idx] : null;
  const R = preview.rig, ry = Math.PI * 0.75 + Math.sin(previewT * 0.4) * 0.5;
  R.root.rotation.y = ry;
  const cast = sp ? Math.max(0.25, sp.cast ?? 0.15) : 0, end = cast + 0.55;
  const pa = sp && u * cyc < end ? { kind: sp.anim || 'cast', u: clamp(u * cyc / end, 0, 1), hit: cast / end } : null;
  if (preview.model) { preview.model.root.rotation.y = ry; animateModel(preview.model, { spd: idx === 5 ? 0.9 : 0, moveF: 1, moveR: 0, act: pa, time: previewT }, dt); }
  else poseRig(R, { spd: idx === 5 ? 1 : 0, phase: previewT * 9, time: previewT, act: pa }, dt);
  const b = { x: BASES[0].x + 6, z: BASES[0].z - 6 }, a = Math.PI * 0.75 + 0.35;
  camera.position.set(b.x + Math.sin(a) * 4.2, 2.0, b.z + Math.cos(a) * 4.2);
  camera.lookAt(b.x + Math.sin(a + 1.4) * 0.9, 1.25, b.z + Math.cos(a + 1.4) * 0.9);
  sun.position.set(b.x - 30, 70, b.z + 25); sun.target.position.set(b.x, 0, b.z);
  for (const c of MAP.crystals) c.rotation.y += dt * 0.6;
  renderer.render(scene, camera);
}

// ───────── 루프 ─────────
let last = performance.now(), acc = 0;
// PvP 중 창이 뒤로 가 rAF가 멈추거나 느려져도 방장 시뮬레이션·게스트 송수신이 이어지도록 작업자 타이머로 보조 틱
function frame(now) { requestAnimationFrame(frame); tick(now); }
try {
  const tw = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 33)'], { type: 'text/javascript' })));
  tw.onmessage = () => { const n = performance.now(); if (NET.role && n - last > 60) tick(n); };
} catch (_) { setInterval(() => { const n = performance.now(); if (NET.role && n - last > 60) tick(n); }, 33); }
function tick(now) {
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)) * (window.__timeScale ?? 1); last = Math.max(last, now);
  if (G.mode === 'select') { previewFrame(dt); return; }
  playerInput();
  let sdt = dt; if (G.hitStop > 0) { G.hitStop -= dt; if (!NET.role) sdt *= 0.1; }
  acc += sdt; let n = 0;
  while (acc >= DT && n < 6) { step(DT); stepFx(DT); acc -= DT; n++; }
  if (n === 6) acc = 0;
  NET.postStep?.(dt);
  if (document.hidden) return;
  updateCamera(dt);
  render(dt);
}
renderPick();
requestAnimationFrame(frame);
{
  const btns = [$('#go-team'), $('#go-train')], note = $('#loadnote');
  btns.forEach((b) => (b.disabled = true));
  loadModels((d, n) => { note.textContent = `3D 모델 불러오는 중 ${d}/${n}`; })
    .then(() => { const R = realisticInfo(); note.textContent = R.on ? `3D 모델: 실사풍 ${R.loaded.length}/20종 (MakeHuman·Quaternius CC0 + 자체 제작)${R.failed.length ? ' · 실패 ' + R.failed.join(',') + '는 KayKit' : ''}` : '3D 모델: KayKit (CC0, Kay Lousberg)'; renderPick(); })
    .catch((e) => { console.warn('모델 불러오기 실패, 임시 인체형 사용', e); note.textContent = '3D 모델을 불러오지 못해 임시 인체형으로 표시합니다'; })
    .finally(() => btns.forEach((b) => (b.disabled = false)));
}
// 디버그·검증용: 시뮬레이션을 빠르게 돌린다 (플레이어도 AI로)
window.__G = G;
window.__fxStats = () => ({ ...FX.inspect(), drawCalls: renderer.info.render.calls, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs?.length ?? 0 });
// Visual integration probes. Explicit QA invocation only, matching the existing __test workflow.
window.__fxProbe = () => {
  const out = [];
  const fresh = () => { pickIdx = KITS.findIndex((k) => k.id === 'hunter'); startMatch('train'); const p = G.player, d = G.units[1]; Object.assign(p, { x: 0, z: 0, yaw: 0, faceYaw: 0, y: 0 }); Object.assign(d, { x: 0, z: 3, y: 0, yaw: Math.PI, st: {}, shields: [] }); G.units.slice(2).forEach((u) => { u.x = 60; u.z = 60; }); return [p, d]; };
  for (const reason of ['hit', 'wall', 'block', 'dome', 'range', 'clear']) {
    const [p, d] = fresh(), hp = d.hp, before = FX.inspect().events.ends[reason] || 0;
    if (reason !== 'hit' && reason !== 'block') { d.x = 60; d.z = 60; }
    if (reason === 'wall') spawnWall(-2, 2, 2, 2, 3);
    if (reason === 'block') d.st = { block: 2, blockKind: 'front' };
    if (reason === 'dome') spawnZone(d, { look: 'dome', r: 1.2, dur: 3, blockProj: true }, 0, 2);
    spawnProj(p, { look: 'bolt', speed: 24, range: reason === 'range' ? 2 : 8, r: 0.2, dmg: 40 }, aimFor(p, 0, 10));
    const shot = G.projs[G.projs.length - 1]; FX.update(G);
    if (reason === 'clear') endProj(shot, false);
    else for (let i = 0; i < 90 && !shot.dead; i++) { stepProj(shot, DT); stepFx(DT); }
    const ok = shot.dead && (FX.inspect().events.ends[reason] || 0) === before + 1 && (reason === 'hit' ? hp - d.hp === 40 : d.hp === hp);
    out.push({ name: '투사체 종료 ' + reason, pass: !!ok });
  }
  for (const kind of ['absorbed', 'blocked']) {
    const [p, d] = fresh(), hp = d.hp, before = FX.inspect().events[kind];
    if (kind === 'absorbed') d.shields = [{ v: 100, t: 3 }]; else d.st = { block: 2, blockKind: 'all' };
    hurt(p, d, 100, { from: p });
    out.push({ name: '피격 결과 ' + kind, pass: FX.inspect().events[kind] === before + 1 && hp - d.hp === (kind === 'absorbed' ? 0 : 20) });
  }
  pickIdx = KITS.findIndex((k) => k.id === 'elementalist'); startMatch('train');
  const p = G.player; p.stance = 'ice'; spawnArea(p, { shape: 'circle', r: 2, delay: 0.2, dmg: 0 }, 0, 0, 0, 1);
  const a = G.areas[G.areas.length - 1]; p.stance = 'fire';
  while (!a.dead) { stepArea(a, DT); stepFx(DT); }
  out.push({ name: '지연 공격 시전색 유지', pass: a.visualCol === 0xbfefff });
  openSelect(); return out;
};
// 검증: 근접 기본 공격의 데칼(그려진 부채꼴)과 실제 판정 비교. 더미 중심이 데칼 위에 있는지 위에서 광선으로 확인
// 동작 점검: 캐릭터별 기본 공격·스킬 4종을 쓰고, 이동·대기가 아닌 동작 클립이 실제로 재생됐는지(최대 가중치) 기록
window.__animCheck = (from = 0, to = KITS.length) => {
  const LOCO = /^(Idle|2H_Melee_Idle|Unarmed_Idle|Running_A|Walking_A|Walking_Backwards|Running_Strafe_Right|Running_Strafe_Left|Hit_A|Idle_Loop|Sword_Idle|Walk_Loop|Jog_Fwd_Loop|Walk_Back|Hit_Chest)$/; // 뒤쪽 6개는 실사 모델(?realistic=1) 이동 클립
  const out = [];
  for (let k = from; k < to; k++) {
    pickIdx = k; startMatch('train');
    const p = G.player, d = G.units[1]; G.units.slice(2).forEach((u) => { u.x = 60; u.z = -60; });
    for (let i = -1; i < 4; i++) {
      Object.assign(p, { x: 0, z: 0, y: 0, yaw: 0, faceYaw: 0, bcd: 0, act: null, dash: null, leap: null, charge: null, recast: null, vx: 0, vz: 0, st: {}, hp: p.maxHp });
      p.cds = [0, 0, 0, 0];
      Object.assign(d, { x: 0, z: 6, y: 0, hp: d.maxHp, st: {}, alive: true, kx: 0, kz: 0 });
      G.aim = aimFor(p, d.x, d.z, d);
      for (let s = 0; s < 6; s++) { G.aim = aimFor(p, d.x, d.z, d); render(DT); }
      const ok = i < 0 ? tryBasic(p, G.aim) : trySkill(p, i, G.aim);
      const bones = []; p.model?.obj.traverse((o) => { if (o.isBone) bones.push(o); });
      const snap = () => { p.model.root.updateMatrixWorld(true); const inv = p.model.root.matrixWorld.clone().invert(); return bones.map((b) => b.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv)); };
      const idle = bones.length ? snap() : [];
      let maxW = 0, top = '', move = 0;
      for (let s = 0; s < 72; s++) {
        if (s === 30 && p.charge) releaseCharge(p, G.aim);
        G.aim = aimFor(p, d.x, d.z, d); step(DT); render(DT);
        for (const [n, w] of Object.entries(p.model?.w || {})) if (!LOCO.test(n) && w > maxW) { maxW = w; top = n; }
        if (bones.length && !p.leap && !p.dash) { const now = snap(); for (let b = 0; b < bones.length; b++) move = Math.max(move, now[b].distanceTo(idle[b]) / p.scaleNow); }
      }
      const name = i < 0 ? p.kit.basic.name : (specOf(p, i).name || p.kit.sk[i].name);
      out.push([p.kit.name, ['좌', 'Q', 'E', 'F', 'R'][i + 1], name, ok ? '시전' : '시전 실패', top || '-', +maxW.toFixed(2), +move.toFixed(2)]);
    }
  }
  return out;
};
// 유도 점검: 옆으로 움직이는 허수아비에게 조준이 잡힌 경우와 아닌 경우의 명중, 방향이 꺾인 마지막 이동 거리
// blinkAt: 그 프레임에 대상이 옆으로 4.5m 순간이동(점멸 흉내), 0이면 없음
window.__homeCheck = (kitId = 'hunter', dist = 16, side = 5, blinkAt = 0) => {
  pickIdx = KITS.findIndex((k) => k.id === kitId); startMatch('train');
  const p = G.player, d = G.units[1]; G.units.slice(2).forEach((u) => { u.x = 60; u.z = -60; });
  const out = [];
  for (const lock of [true, false]) {
    p.x = 0; p.z = 0; p.yaw = p.faceYaw = 0; p.bcd = 0; p.act = null; p.vx = p.vz = 0;
    Object.assign(d, { x: 0, z: dist, y: 0, hp: d.maxHp, st: {}, kx: 0, kz: 0, vx: 0, vz: 0, alive: true });
    G.projs.forEach((x) => endProj(x, false)); G.projs = [];
    const aim = aimFor(p, d.x, d.z, lock ? d : null); G.aim = aim; tryBasic(p, aim);
    let pr = null, lastTurn = 0, half = 0, hit = false;
    for (let s = 0; s < 240; s++) {
      const hp = d.hp; d.x += side * DT; if (blinkAt && s === blinkAt) d.x += 4.5; stepAct(p, DT);
      if (!pr && G.projs.length) { pr = G.projs[0]; half = pr.homeTill; }
      if (pr) { const odx = pr.dx; stepProj(pr, DT); if (Math.abs(pr.dx - odx) > 1e-6) lastTurn = pr.trav; G.projs = G.projs.filter((x) => !x.dead); }
      if (d.hp < hp) hit = true;
      if (pr && pr.dead) break;
    }
    out.push({ 조준고정: lock, 명중: hit, 유도한계m: +half.toFixed(2), 마지막으로꺾인지점m: +lastTurn.toFixed(2), 대상이동m: +Math.hypot(d.x - 0, d.z - dist).toFixed(2) });
  }
  return out;
};
window.__coneCheck = (kitId) => {
  pickIdx = KITS.findIndex((k) => k.id === kitId); startMatch('train');
  const p = G.player, d = G.units[1]; G.units.slice(2).forEach((u) => { u.x = 60; u.z = -60; });
  const op = p.kit.basic.ops[0], rc = new THREE.Raycaster(), out = [];
  for (const deg of [0, 30, op.ang / 2 - 5, op.ang / 2 + 15, 90, 180]) for (const k of [0.5, 0.95, 1.15, 1.6]) {
    p.x = 0; p.z = 0; p.yaw = p.faceYaw = 0; p.bcd = 0; p.act = null; p.vx = p.vz = 0;
    const a = deg * Math.PI / 180, dist = op.r * k; Object.assign(d, { x: Math.sin(a) * dist, z: Math.cos(a) * dist, y: 0, hp: d.maxHp, st: {}, kx: 0, kz: 0, vx: 0, vz: 0, alive: true });
    const before = G.fx.length; tryBasic(p, aimFor(p, 0, 10));
    let hit = false; for (let s = 0; s < 60 && !G.fx.slice(before).some((f) => f.decal); s++) { const hp = d.hp; stepAct(p, DT); if (d.hp < hp) hit = true; d.x = Math.sin(a) * dist; d.z = Math.cos(a) * dist; }
    const f = G.fx.slice(before).find((x) => x.decal); if (!f) { out.push([deg, k, 'no decal']); continue; }
    f.decal.g.updateMatrixWorld(true); rc.set(new THREE.Vector3(d.x, 10, d.z), new THREE.Vector3(0, -1, 0));
    const onDecal = rc.intersectObject(f.decal.fill).length > 0;
    out.push([Math.round(deg), k, hit ? '맞음' : '안맞음', onDecal ? '데칼 안' : '데칼 밖']);
  }
  return out;
};
window.__test = () => { const out = []; for (let k = 0; k < KITS.length; k++) { pickIdx = k; try { startMatch('train'); const p = G.player, d = G.units[1]; for (let i = 0; i < 4; i++) { p.cds = [0, 0, 0, 0]; p.act = null; p.charge = null; const aim = aimFor(p, d.x, d.z, d); G.aim = aim; trySkill(p, i, aim); if (p.charge) { p.charge.t = 1; releaseCharge(p, aim); } for (let s = 0; s < 120; s++) { step(DT); stepFx(DT); } } tryBasic(p, G.aim); for (let s = 0; s < 60; s++) step(DT); updateCamera(0.016); render(0.016); out.push(KITS[k].name + ' ok ' + G.units.filter((u) => u.team === 1).map((u) => Math.round(u.hp)).join('/')); } catch (e) { out.push(KITS[k].name + ' ERR ' + e.message + ' ' + (e.stack || '').split(String.fromCharCode(10))[1]); } } openSelect(); return out; };
window.__run = (sec, autoPlayer = true) => {
  const p = G.player;
  for (let i = 0; i < sec * 60; i++) {
    if (autoPlayer && p?.alive) { p.isPlayer = false; aiThink(p, DT); p.isPlayer = true; G.aim = p.ai.aim || G.aim; }
    step(DT); stepFx(DT);
  }
  updateCamera(0.016); render(0.016);
  return { t: +G.time.toFixed(1), score: G.score, alive: G.units.filter((u) => u.alive && !u.summon).length };
};
// 클립 점검: 동작 클립마다 대기 자세 대비 가장 크게 움직이는 시점(0~1)과 크기(m, 키 1.85 기준)
window.__clipPeaks = (kitId = 'healer', names) => {
  pickIdx = KITS.findIndex((k) => k.id === kitId); startMatch('train');
  const M = G.player.model, bones = []; M.obj.traverse((o) => { if (o.isBone) bones.push(o); });
  const mx = new THREE.AnimationMixer(M.obj); M.mixer.stopAllAction();
  const pose = (clip, t) => { mx.stopAllAction(); const a = mx.clipAction(clip); a.reset(); a.play(); a.paused = true; a.time = t; a.setEffectiveWeight(1); mx.update(0); M.obj.updateMatrixWorld(true); const inv = M.obj.matrixWorld.clone().invert(); return bones.map((b) => b.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv)); };
  const idle = pose(M.clips[M.idle], 0), out = {};
  for (const n of names || Object.keys(M.clips).filter((n) => /Spell|Attack|Throw|Block|Shoot|Dodge|Jump_Full|Kick|Punch|Chop|Stab/.test(n))) {
    const c = M.clips[n]; if (!c) continue; let best = 0, bt = 0;
    for (let i = 0; i <= 30; i++) { const t = c.duration * i / 30, p = pose(c, t); let m = 0; for (let b = 0; b < bones.length; b++) m = Math.max(m, p[b].distanceTo(idle[b])); if (m > best) { best = m; bt = i / 30; } }
    out[n] = [+c.duration.toFixed(2), +bt.toFixed(2), +(best * M.obj.scale.x).toFixed(2)];
  }
  mx.stopAllAction(); return out;
};
// 점멸 점검: 빈 땅·바위 앞·바위 안쪽 도착 지점에서 실제 이동 거리와 막힘 여부
window.__blinkCheck = () => {
  pickIdx = 0; startMatch('train'); const p = G.player, out = [];
  const b = MAP.boxes.slice().sort((a, c) => Math.hypot((a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2) - Math.hypot((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2))[0];
  const cases = [['빈 땅', 0, 0, 1, 0], ['바위 1m 앞에서 바위 쪽', b.x0 - 1.2, (b.z0 + b.z1) / 2, 1, 0], ['쿨다운 중 재사용', 0, 0, 0, 1]];
  for (const [n, x, z, dx, dz] of cases) {
    if (n !== '쿨다운 중 재사용') p.spellCd = 0;
    Object.assign(p, { x, z, st: {}, act: null, dash: null, leap: null, y: 0 }); pushOut(p, urad(p));
    const x0 = p.x, z0 = p.z, ok = tryBlink(p, dx, dz);
    out.push([n, ok ? '사용' : '안 됨', +Math.hypot(p.x - x0, p.z - z0).toFixed(2), solidAt(p.x, p.z, 1) ? '막힌 곳' : '정상 위치', +p.spellCd.toFixed(1)]);
  }
  return { box: [b.x0, b.x1, b.z0, b.z1].map((v) => +v.toFixed(1)), out };
};
