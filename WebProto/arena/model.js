// KayKit 모델 연결 (CC0, 출처는 assets/THIRD_PARTY_ASSETS.md). 불러오기에 실패하면 game.js가 rig.js 임시 인체형을 쓴다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
// 애니메이션 블렌딩·외형 보강은 Codex 모듈(ANIMATION.md, 12-05 PD 결정으로 연결은 Claude). 동작 이름·정점 표는 animation-profiles.js
import { createAnimationController } from './animation-controller.js';
import { resolveCharacterVisual, resolveVisualSource, enhanceModelPresentation, disposeModelPresentation } from './model-presentation.js';
import { REALISTIC, loadRealistic, REAL_PROFILE, REAL_IDS, realIdle, realCadence } from './realistic.js';
// 양손 7종 보조손 접촉(Codex 납품, assets/realistic/GRIPS.md). 맨 GLB는 키 사이에서 손이 최대 8.9cm 벌어져 필수.
import { applyHandContact, restoreHandContact, resetHandContact } from './assets/realistic/hand-contact-ik.js';
const HAND_CONTACT = new Set(['Idle_Loop', 'Sword_Idle', 'Sword_Attack', 'Pistol_Aim_Neutral', 'Pistol_Shoot', 'Pistol_Reload', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Hit_Flinch']); // 12-06 피격도 양손 접촉(CARRY 제외, hand-contact-ik.js와 같음)
const HAND_CARRY = new Set(['Idle_Loop', 'Sword_Idle', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop']);

const BASE = './assets/kaykit/';
const FILES = ['Barbarian', 'Knight', 'Mage', 'Rogue', 'Rogue_Hooded', 'Skeleton_Mage', 'Skeleton_Warrior'];
const WEAPONS = ['Skeleton_Blade', 'Skeleton_Axe', 'Skeleton_Staff'];
// 게시본에서는 제작자 공식 GitHub 저장소를 jsDelivr로(커밋 고정), 로컬에서는 assets/ 폴더에서 불러온다.
// (아티팩트에 GLB를 직접 올리면 공유 검토가 안 돼 초대가 막혀서 바꿈, 12-05)
const CDN_ADV = 'https://cdn.jsdelivr.net/gh/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0@672074b73ba276876a19e8816ecdc5241817ab47/addons/kaykit_character_pack_adventures/Characters/gltf/';
const CDN_SKL = 'https://cdn.jsdelivr.net/gh/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0@15b62b9bad122f72926c10fb14d622c73819fa54/addons/kaykit_character_pack_skeletons/';
const cdnUrl = (f, w) => w ? CDN_SKL + 'Assets/gltf/' + f + '.gltf' : (f.startsWith('Skeleton') ? CDN_SKL + 'Characters/gltf/' : CDN_ADV) + f + '.glb';
const WEAPON_NAMES = /^(1H_|2H_|Knife|Throwable|Spellbook|Mug|.*Shield)/;

// 캐릭터별 모델·보이는 무기·동작 계열·색
// style: 2h 양손 근접 · 1h 한손+방패 · dual 쌍수 · unarmed 맨손 · r1 한손 사격 · r2 양손 사격 · magic 마법
export const LOOK = {
  hunter: { file: 'Rogue_Hooded', show: ['1H_Crossbow'], style: 'r1', tint: 0xa8c088 },
  vanguard: { file: 'Knight', show: ['2H_Sword'], style: '2h', tint: 0xe8a8a0 },
  breaker: { file: 'Barbarian', show: ['2H_Axe'], style: '2h', tint: 0xffffff },
  warden: { file: 'Knight', show: ['1H_Sword', 'Badge_Shield'], style: '1h', tint: 0xb0c8ff },
  archer: { file: 'Rogue', show: ['2H_Crossbow'], style: 'r2', tint: 0xc0e8a8 },
  shade: { file: 'Rogue_Hooded', show: ['Knife', 'Knife_Offhand'], style: 'dual', tint: 0x9a8cc8 },
  gunner: { file: 'Rogue', show: ['2H_Crossbow'], style: 'r2', tint: 0xe8b878 },
  binder: { file: 'Skeleton_Warrior', extra: 'Skeleton_Blade', style: '1h', tint: 0xffb8c0 },
  colossus: { file: 'Barbarian', show: [], style: 'unarmed', tint: 0xc8d4e0 },
  dancer: { file: 'Rogue', show: ['Knife', 'Knife_Offhand'], style: 'dual', tint: 0xffc0e8 },
  gravitist: { file: 'Mage', show: ['1H_Wand', 'Spellbook_open'], style: 'magic', tint: 0xb0a8ff },
  engineer: { file: 'Barbarian', show: ['1H_Axe', 'Barbarian_Round_Shield'], style: '1h', tint: 0xffe4a8 },
  elementalist: { file: 'Mage', show: ['2H_Staff'], style: 'magic', tint: 0xffb098 },
  reaper: { file: 'Skeleton_Mage', extra: 'Skeleton_Staff', style: '2h', tint: 0xa8ffb8 },
  shieldbearer: { file: 'Knight', show: ['1H_Sword', 'Rectangle_Shield'], style: '1h', tint: 0xffffff },
  healer: { file: 'Mage', show: ['2H_Staff'], style: 'magic', tint: 0xf0fff0 },
  bomber: { file: 'Rogue_Hooded', show: ['Throwable'], style: 'r1', tint: 0xe8a888 },
  lancer: { file: 'Knight', show: ['2H_Sword'], style: '2h', tint: 0xffe8a0 },
  illusionist: { file: 'Mage', show: ['1H_Wand', 'Spellbook'], style: 'magic', tint: 0x98f0ff },
  geomancer: { file: 'Skeleton_Warrior', extra: 'Skeleton_Axe', style: '1h', tint: 0xe0c098 },
};

const SRC = {}; let ready = false;
export const modelReady = () => ready;
export async function loadModels(onProgress) {
  const loader = new GLTFLoader();
  const local = /^(localhost|127.0.0.1|[::1])$/.test(location.hostname) && !/[?&]cdn/.test(location.search);
  const url = (f, w) => (local ? BASE + (w ? 'weapons/' + f + '.embedded.gltf' : f + '.glb') : cdnUrl(f, w));
  // 게시 사이트는 외부 주소 fetch가 막혀 KayKit(jsDelivr)을 못 받는다. 실사 모드에서는 로컬에서만 KayKit을 예비로 받는다.
  const all = !REALISTIC || local ? [...FILES.map((f) => [f, url(f, false)]), ...WEAPONS.map((f) => [f, url(f, true)])] : [];
  let done = 0; const total = all.length + (REALISTIC ? REAL_IDS.length : 0);
  const kaykit = Promise.allSettled(all.map(([name, url]) => loader.loadAsync(url).then((g) => {
    g.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g.scene);
    SRC[name] = { scene: g.scene, clips: Object.fromEntries((g.animations || []).map((c) => [c.name, c])), height: box.max.y - box.min.y };
    onProgress?.(++done, total);
  })));
  // 실사 모델은 실패해도 해당 캐릭터만 KayKit으로 남는다.
  const real = REALISTIC ? loadRealistic(loader, SRC, () => onProgress?.(++done, total)) : Promise.resolve([]);
  const kk = await kaykit; realFails = await real;
  const kayFails = kk.filter((r) => r.status === 'rejected').length;
  if (kayFails) console.warn('[모델] KayKit 일부 불러오기 실패', kayFails);
  // 실사·KayKit 모두 하나도 없으면 실패로 알려 임시 인체형을 쓰게 한다.
  if (!Object.keys(SRC).length) throw new Error('모델을 하나도 불러오지 못함');
  ready = true;
}
let realFails = [];
export const realisticInfo = () => ({ on: REALISTIC, loaded: REAL_IDS.filter((id) => SRC['real:' + id]), failed: realFails });

// 유닛·미리보기를 지울 때: 복제 재질·뼈대 텍스처(skeleton.boneTexture)·믹서 캐시 해제. 원본과 공유하는 geometry·텍스처는 지우지 않는다.
export function disposeModel(M) {
  if (!M) return;
  if (M.handIK) resetHandContact(M.root);
  disposeModelPresentation(M); // 소품 복제 재질·geometry
  M.mixer.stopAllAction(); M.mixer.uncacheRoot(M.obj);
  M.obj.traverse((o) => { if (o.isSkinnedMesh) o.skeleton?.dispose(); });
  for (const mt of M.mats) mt.dispose();
  M.mats.length = 0;
}
// 실사 모델: PBR 재질은 색 입히기·금속/거칠기 덮어쓰기 없이 복제만(번쩍임·투명도 연출용). 크기 재조정 없음(이미 1.85m).
function makeRealistic(kit, L, src) {
  const root = new THREE.Group(), obj = SkeletonUtils.clone(src.scene), mats = [];
  obj.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;
    o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
    for (const m of [].concat(o.material)) { m.userData.baseTransparent = m.transparent; mats.push(m); }
  });
  root.add(obj);
  const mixer = new THREE.AnimationMixer(obj), idle = realIdle(L.style);
  // enhanceModelPresentation은 M.mats의 거칠기·금속값을 바꾸므로 빈 목록으로 부른 뒤 재질을 넣는다.
  const M = { root, obj, mixer, clips: src.clips, acts: {}, w: {}, style: L.style, mats: [], flash: 0, opacity: 1, idle, realistic: true, kitId: kit.id, handIK: !!obj.getObjectByName('Grip_support') };
  const profile = enhanceModelPresentation(M, kit, { ...L, attachments: [], animation: { ...REAL_PROFILE, locomotion: { ...REAL_PROFILE.locomotion, idle, cadence: realCadence(kit.speed) } } }, SRC);
  M.mats.push(...mats);
  M.controller = createAnimationController(M, profile);
  return M;
}
export function makeModel(kit) {
  const L = resolveCharacterVisual(kit.id, LOOK[kit.id] || LOOK.vanguard);
  if (SRC['real:' + kit.id]) return makeRealistic(kit, L, SRC['real:' + kit.id]);
  const src = resolveVisualSource(L.file, SRC);
  if (!src || (L.extra && !resolveVisualSource(L.extra, SRC))) return null; // 이 캐릭터 모델 없음 → game.js가 임시 인체형 사용
  const root = new THREE.Group();
  const obj = SkeletonUtils.clone(src.scene);
  const mats = [];
  const tint = new THREE.Color(L.tint);
  obj.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;
    if (WEAPON_NAMES.test(o.name) && !(L.show || []).includes(o.name)) { o.visible = false; return; }
    o.material = o.material.clone(); o.material.color.copy(tint); mats.push(o.material);
  });
  if (L.extra) {
    const hand = obj.getObjectByName('handslotr') || obj.getObjectByName('handslot.r');
    const w = resolveVisualSource(L.extra, SRC).scene.clone(true);
    w.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.material = o.material.clone(); mats.push(o.material); } });
    hand?.add(w);
  }
  const k = 1.85 / (src.height || 2.4);
  obj.scale.setScalar(k);
  root.add(obj);
  const mixer = new THREE.AnimationMixer(obj);
  const M = { root, obj, mixer, clips: src.clips, acts: {}, w: {}, style: L.style, mats, flash: 0, opacity: 1, idle: L.style === '2h' ? '2H_Melee_Idle' : L.style === 'unarmed' ? 'Unarmed_Idle' : 'Idle' };
  // 피격 경직 모션(12-06): KayKit은 Hit_A
  const profile = enhanceModelPresentation(M, kit, { ...L, animation: { ...(L.animation || {}), clips: { ...(L.animation?.clips || {}), hit: { _: 'Hit_A' } } } }, SRC);
  M.controller = createAnimationController(M, profile);
  return M;
}

// P: spd, moveF, moveR, act{kind,t,cast[,id]} 또는 {kind,u,hit}, hold, air, stun, dead(초), hit, time — 실제 블렌딩은 animation-controller.js
export function animateModel(M, P, dt) {
  if (!M.handIK) { M.controller.update(P, dt); return; }
  // 순서(GRIPS.md): 이전 프레임 IK 되돌리기 → 컨트롤러(믹서) → 보조손 접촉. 렌더 전에 끝난다.
  restoreHandContact(M.root);
  M.controller.update(P, dt);
  // 가중치는 full·upper 층 동작만 합산(M.w는 층별 최대값이라 하체 Jog가 상체 공격 중 carry를 켤 수 있어 쓰지 않음).
  let contact = 0, carry = 0; const meta = (M.actMeta ||= {});
  for (const key in M.acts) {
    const a = M.acts[key]; if (!a.isScheduled()) continue;
    let m = meta[key];
    if (!m) { const [layer, name, , additive] = key.split(':'), on = additive !== 'true' && (layer === 'full' || layer === 'upper'); m = meta[key] = { contact: on && HAND_CONTACT.has(name), carry: on && HAND_CARRY.has(name) }; }
    if (!m.contact && !m.carry) continue;
    const w = a.getEffectiveWeight();
    if (m.contact) contact += w;
    if (m.carry) carry += w;
  }
  M.hand = applyHandContact(M.root, { id: M.kitId, contactWeight: Math.min(1, contact), carryWeight: Math.min(1, carry), delta: dt || 1 / 60 });
}

export function setModelFx(M, flash, opacity, emissive = 0xffffff) {
  if (Math.abs(M.flash - flash) > 0.01 || (flash === 0 && M.flash !== 0)) {
    M.flash = flash;
    for (const m of M.mats) { m.emissive.setHex(emissive); m.emissiveIntensity = flash; }
  }
  if (Math.abs(M.opacity - opacity) > 0.01) {
    M.opacity = opacity;
    for (const m of M.mats) { m.transparent = opacity < 0.99; m.opacity = opacity; m.depthWrite = opacity > 0.5; }
  }
}
