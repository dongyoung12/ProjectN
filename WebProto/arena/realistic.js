// 실사풍 캐릭터(Codex 제작, assets/realistic/README.md) 연결. 12-05 PD 결정으로 기본 모델. ?realistic=0 이면 KayKit.
// 수치·판정·시전 시간은 바꾸지 않고, 보이는 모델과 동작 이름만 바꾼다.
import * as THREE from 'three';

export const REALISTIC = !/[?&]realistic=0\b/.test(location.search);
// 로컬은 assets/ 폴더. 게시 사이트(아티팩트)는 외부 주소 fetch가 막혀 있고 GLB를 페이지 파일로 받지 않아,
// 아티팩트 에셋(/_blob/)으로 올렸다(12-05, main 62949cb의 검증본). 모델을 바꾸면 다시 올리고 아래 id를 바꾼다.
const BLOB = {
  hunter: 'cff5c725288a4340bf1125a14f89436b', vanguard: '5ee25b14883069fbb3274aa698625bd7', breaker: 'd25dad6dd4b83f2049f4f38446bf426c',
  warden: '5c74c8fb2f3b671fa2fa17ef00913c86', archer: '5886a059cd273a0aed4e7f7361f74bb2', shade: '28d3fee3d1baea445d7106c791b32c5d',
  gunner: 'b68c866bb7e68bfe48bfc852fe4153e6', binder: '34aee77a063662b06a76ed3671065a87', colossus: '7398c72213827f6aed552dc413ce5bb2',
  dancer: 'c6fcf1459f6cb5aa64e8a4151a557c51', gravitist: '2aff92b30d0d93278c58454588aedb85', engineer: '8ea5e6218ce0a958b77a071eaa528e0f',
  elementalist: 'c4868393f28ac308377245ccc8ce94f5', reaper: 'eaa54dd75422a839546675cea3d11d1b', shieldbearer: '28f57f5c3bd811ac4c32c297dbf43c49',
  healer: '9a7db6a80b99df90a4006b5c9bfba4f4', bomber: '8aa12a17ea7f370571acdece1f4239b6', lancer: '09948fd2d2021fd6bc9bbcf7cb522729',
  illusionist: 'b8699e0764b9933b3841bd2fb862a7c1', geomancer: 'b7eb0801c388536418680421740de14a',
};
const LOCAL = /^(localhost|127.0.0.1|\[::1\])$/.test(location.hostname);
const urlOf = (id) => (LOCAL ? './assets/realistic/' + id + '.glb' : '/_blob/' + BLOB[id]);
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
  await Promise.all(REAL_IDS.map((id) => loader.loadAsync(urlOf(id)).then((g) => {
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
