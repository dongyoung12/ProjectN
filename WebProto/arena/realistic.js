// 실사풍 캐릭터(Codex 제작, assets/realistic/README.md) 연결. 주소에 ?realistic=1 이 있을 때만 켜진다.
// 기본 게임은 KayKit 그대로. 수치·판정·시전 시간은 바꾸지 않고, 보이는 모델과 동작 이름만 바꾼다.
import * as THREE from 'three';

export const REALISTIC = /[?&]realistic=1\b/.test(location.search);
const BASE = './assets/realistic/';
export const REAL_IDS = ['hunter', 'vanguard', 'breaker', 'warden', 'archer', 'shade', 'gunner', 'binder', 'colossus', 'dancer',
  'gravitist', 'engineer', 'elementalist', 'reaper', 'shieldbearer', 'healer', 'bomber', 'lancer', 'illusionist', 'geomancer'];

// 걷기 클립을 거꾸로 재생한 뒷걸음(UAL Standard에 후진 클립이 없어 대신 만든 시각용 클립).
function reversed(clip, name) {
  const D = clip.duration;
  const tracks = clip.tracks.map((t) => {
    const n = t.times.length, size = t.getValueSize(), times = new Float32Array(n), values = new Float32Array(t.values.length);
    for (let i = 0; i < n; i++) {
      const j = n - 1 - i; times[i] = D - t.times[j];
      for (let k = 0; k < size; k++) values[i * size + k] = t.values[j * size + k];
    }
    return new t.constructor(t.name, times, values);
  });
  return new THREE.AnimationClip(name, D, tracks);
}

// 동작 이름: 내보낸 Realistic_ 접두사를 떼고, 컨트롤러가 직접 부르는 KayKit 이름(Death_A 등)을 같은 클립으로 연결한다.
function clipTable(animations) {
  const clips = {};
  for (const c of animations) clips[c.name.replace(/^Realistic_/, '')] = c;
  const alias = { Death_A: 'Death01', Jump_Idle: 'Jump_Loop', Hit_B: 'Hit_Chest', Hit_A: 'Hit_Chest' };
  for (const [k, v] of Object.entries(alias)) if (clips[v] && !clips[k]) clips[k] = clips[v];
  if (clips.Walk_Loop) clips.Walk_Back = reversed(clips.Walk_Loop, 'Walk_Back');
  return clips;
}

export async function loadRealistic(loader, SRC, onEach) {
  const fails = [];
  await Promise.all(REAL_IDS.map((id) => loader.loadAsync(BASE + id + '.glb').then((g) => {
    // GLB가 이미 인체 키 1.85m로 맞춰져 있다(무기 끝·투구 포함 상자로 다시 맞추지 않음).
    SRC['real:' + id] = { scene: g.scene, clips: clipTable(g.animations || []), height: 1.85, realistic: true };
    onEach?.();
  }).catch((e) => { fails.push(id); console.warn('[실사] 불러오기 실패, KayKit 사용:', id, e?.message); onEach?.(); })));
  return fails;
}

// 리그 프로필(animation-profiles.js의 BASE_PROFILE 위에 덮어씀). 없는 동작은 가장 가까운 클립으로 대신 쓰는 시각 매핑뿐이다.
// 정점(peaks)은 __clipPeaks와 같은 방식(대기 자세 대비 가장 크게 움직이는 시점)으로 Claude가 실측한 값. 0.033s 후보는 쓰지 않음.
export const REAL_PROFILE = {
  maskRoot: 'spine_01',
  locomotion: { idle: 'Idle_Loop', walk: 'Walk_Loop', forward: 'Jog_Fwd_Loop', backward: 'Walk_Back', left: 'Jog_Fwd_Loop', right: 'Jog_Fwd_Loop', cadence: 1.25 },
  reaction: { clip: 'Hit_Chest' },
  sockets: { rightHand: ['hand_r'], leftHand: ['hand_l'], back: ['spine_03'], head: ['head'] },
  clips: {
    swing: { unarmed: 'Punch_Cross', _: 'Sword_Attack' },
    slam: { unarmed: 'Punch_Cross', magic: 'Spell_Simple_Shoot', _: 'Sword_Attack' },
    thrust: { unarmed: 'Punch_Jab', _: 'Sword_Attack' },
    shoot: { r1: 'Pistol_Shoot', r2: 'Pistol_Shoot', _: 'Spell_Simple_Shoot' },
    aim: { r1: 'Pistol_Aim_Neutral', r2: 'Pistol_Aim_Neutral', _: 'Spell_Simple_Shoot' },
    cast: { _: 'Spell_Simple_Shoot' }, throw: { _: 'Spell_Simple_Shoot' }, roar: { _: 'Spell_Simple_Shoot' },
    block: { _: 'Sword_Idle' }, punch: { _: 'Punch_Cross' }, stomp: { _: 'Jump_Land' },
    dash: { _: 'Sprint_Loop' }, roll: { _: 'Roll' }, leap: { _: 'Jump_Start' },
    spin: { _: 'Sword_Attack' }, spin1: { _: 'Sword_Attack' },
  },
  // 손이 가장 빠른 순간(타격·반동) 기준, 클립 길이 대비 비율. 12-05 hunter.glb에서 실측(20종 같은 UAL 클립).
  peaks: { Sword_Attack: 0.25, Punch_Jab: 0.22, Punch_Cross: 0.22, Pistol_Shoot: 0.05, Pistol_Aim_Neutral: 0.05, Spell_Simple_Shoot: 0.07, Jump_Land: 0.07, Sword_Idle: 0.5 },
  holds: { block: 'Sword_Idle', aim: 'Pistol_Aim_Neutral', spin: 'Sword_Attack' },
};

// 발 미끄러짐 보정: Jog_Fwd_Loop(0.93초)는 1배속에서 발이 약 6.34m/s로 땅을 민다(12-05 실측). 캐릭터 이동 속도에 맞춰 재생 빠르기를 정한다.
export const realCadence = (kitSpeed) => (Number.isFinite(kitSpeed) && kitSpeed > 0 ? kitSpeed : 6.8) / (6.34 * 0.93);

// 대기 동작: 근접 무기 계열은 검 대기 자세.
export const realIdle = (style) => (style === '2h' || style === '1h' || style === 'dual' ? 'Sword_Idle' : 'Idle_Loop');
