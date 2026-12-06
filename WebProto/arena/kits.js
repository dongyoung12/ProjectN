// 테스트 캐릭터 20종 (오리지널, 장르 공용 메커니즘 조합). 수치는 모두 임시값이며 PD 확인 대상.
// 단위: m, 초. 슬롯: 기본 공격(좌클릭), Q, E, F, R.
// op.t: proj 투사체, area 즉발·지연 범위, zone 지속 구역, dash 돌진, leap 도약, blink 순간이동,
//       buff 자기 강화, shield 보호막, heal 회복, cleanse 정화, wall 벽, summon 소환, shells 연속 포격,
//       selfKnock 반동, toggle 태세 전환, swapClone 분신과 위치 교환
// fx.k: slow 둔화, stun 기절, root 속박, up 띄우기, knock 밀치기, pull 끌기, fear 공포, disarm 무장 해제,
//       mark 표식(받는 피해 +20%), throw 잡아 던지기, blind 조준 흔들림
const C = (cloth, armor, glow, skin) => ({ cloth, armor, glow, skin });
const melee = (dmg, r = 2.8, ang = 110, cd = 0.8, cast = 0.22, anim = 'swing') =>
  ({ name: '기본 공격', cd, cast, anim, ops: [{ t: 'area', at: 'self', shape: 'cone', r, ang, dmg }] });
const shot = (dmg, look = 'bolt', speed = 45, range = 22, cd = 0.8, cast = 0.18, anim = 'cast') =>
  ({ name: '기본 공격', cd, cast, anim, ops: [{ t: 'proj', speed, range, r: 0.4, dmg, look }] });

export const KITS = [
  { id: 'hunter', name: '사냥꾼', role: '원거리 견제', desc: '사슬로 끌어오고 멀리서 꿰뚫는다.',
    col: C(0x4f5f36, 0x8a6a44, 0xffc86b), weapon: 'crossbow', head: 'hood', body: { s: 1, b: 1 }, hp: 1150, speed: 6.8, range: 16,
    basic: shot(70, 'bolt', 55, 24, 0.75, 0.12, 'shoot'),
    sk: [
      { name: '사슬 투척', desc: '맞힌 적을 끌어오고 잠깐 기절', cd: 9, cast: 0.25, anim: 'throw', ops: [{ t: 'proj', speed: 40, range: 18, r: 0.6, dmg: 90, look: 'chain', fx: [{ k: 'pull', to: 'src' }, { k: 'stun', t: 0.3 }] }] },
      { name: '뒤구르기', desc: '조준 반대쪽으로 구른다', cd: 7, cast: 0.02, anim: 'roll', ops: [{ t: 'dash', dist: 7, speed: 24, back: true }] },
      { name: '표식탄', desc: '둔화와 표식(받는 피해 증가)', cd: 8, cast: 0.15, anim: 'shoot', ops: [{ t: 'proj', speed: 50, range: 22, r: 0.45, dmg: 60, fx: [{ k: 'slow', v: 0.4, t: 2 }, { k: 'mark', t: 4 }] }] },
      { name: '관통 저격', desc: '긴 조준 뒤 모두 꿰뚫는 한 발', cd: 40, cast: 0.75, anim: 'aim', move: 0, warn: 60, ops: [{ t: 'proj', speed: 95, range: 60, r: 0.5, dmg: 320, pierce: true, look: 'beam' }] },
    ] },
  { id: 'vanguard', name: '돌격병', role: '진입 탱커', desc: '부딪쳐 기절시키고 내려찍어 띄운다.',
    col: C(0x6b2f2a, 0x9aa1aa, 0xffa24a), weapon: 'hammer', head: 'helm', body: { s: 1.05, b: 1.15 }, hp: 1700, speed: 6.6, range: 2.6,
    basic: melee(75, 2.9, 110, 0.85, 0.24),
    sk: [
      { name: '돌진 박치기', desc: '처음 부딪친 적을 밀치고 기절', cd: 10, cast: 0.1, anim: 'dash', ops: [{ t: 'dash', dist: 9, speed: 24, r: 1.1, dmg: 80, stop: true, fx: [{ k: 'knock', d: 3 }, { k: 'stun', t: 0.6 }] }] },
      { name: '내려찍기', desc: '주변을 띄운다', cd: 11, cast: 0.35, anim: 'slam', move: 0, ops: [{ t: 'area', at: 'self', fwd: 1, shape: 'circle', r: 4, dmg: 90, fx: [{ k: 'up', t: 0.9 }] }] },
      { name: '막기', desc: '받는 피해 80% 감소, 군중 제어 면역', cd: 14, cast: 0.05, anim: 'block', ops: [{ t: 'buff', dur: 1.3, block: 'all' }] },
      { name: '충격파 도약', desc: '조준 지점에 착지하며 넓게 띄움', cd: 45, cast: 0.15, anim: 'leap', ops: [{ t: 'leap', range: 15, dur: 0.7, h: 5, land: { t: 'area', at: 'self', shape: 'circle', r: 5, dmg: 160, fx: [{ k: 'up', t: 1 }] } }] },
    ] },
  { id: 'breaker', name: '파쇄자', role: '근접 브루저', desc: '넓게 베고 벽으로 밀어붙인다.',
    col: C(0x3d3a33, 0x7a5236, 0xff6a3a, 0xb07a58), weapon: 'axe', head: 'hair', body: { s: 1.02, b: 1.1 }, hp: 1500, speed: 6.7, range: 2.6,
    basic: melee(85, 2.9, 120, 0.8, 0.22),
    sk: [
      { name: '부채꼴 휘두르기', desc: '앞쪽 넓게 베고 둔화', cd: 6, cast: 0.3, anim: 'swing', ops: [{ t: 'area', at: 'self', shape: 'cone', r: 5, ang: 120, dmg: 120, fx: [{ k: 'slow', v: 0.35, t: 1.5 }] }] },
      { name: '밀치기 일격', desc: '멀리 밀친다. 벽에 부딪히면 기절', cd: 10, cast: 0.28, anim: 'punch', ops: [{ t: 'area', at: 'self', shape: 'cone', r: 3.3, ang: 60, dmg: 80, fx: [{ k: 'knock', d: 8, wall: 1.3 }] }] },
      { name: '회전 베기', desc: '움직이며 주변을 계속 벤다', cd: 12, cast: 0.05, anim: 'spin', ops: [{ t: 'buff', dur: 1.6, spin: true, moveMul: 0.75 }, { t: 'zone', at: 'self', follow: true, r: 3.4, dur: 1.6, tick: 0.4, dmg: 45, look: 'none' }] },
      { name: '전방 충격파', desc: '앞쪽 긴 직선을 쳐서 밀어낸다', cd: 40, cast: 0.5, anim: 'slam', move: 0, warn: 14, ops: [{ t: 'area', at: 'self', shape: 'line', len: 14, w: 5, dmg: 200, fx: [{ k: 'knock', d: 5 }] }] },
    ] },
  { id: 'warden', name: '수호자', role: '보호형 서포터', desc: '벽과 방벽으로 사선을 바꾼다.',
    col: C(0x2c4a6b, 0xc9b27a, 0x7fe0ff), weapon: 'staff', head: 'helm', body: { s: 1, b: 1.05 }, hp: 1400, speed: 6.5, range: 12,
    basic: shot(55, 'orb', 38, 18),
    sk: [
      { name: '벽 세우기', desc: '조준 지점에 가로벽', cd: 14, cast: 0.3, anim: 'cast', ops: [{ t: 'wall', range: 14, len: 8, dur: 4 }] },
      { name: '아군 보호막', desc: '조준한 아군(없으면 자신)에게 보호막', cd: 10, cast: 0.15, anim: 'cast', ops: [{ t: 'shield', ally: true, range: 18, v: 250, dur: 3 }] },
      { name: '둔화 장판', desc: '들어온 적을 느리게', cd: 12, cast: 0.3, anim: 'cast', ops: [{ t: 'zone', at: 'aim', range: 16, r: 4.5, dur: 3, tick: 0.5, dmg: 15, fx: [{ k: 'slow', v: 0.45, t: 0.6 }] }] },
      { name: '방벽', desc: '적 투사체를 막는 돔', cd: 50, cast: 0.4, anim: 'roar', ops: [{ t: 'zone', at: 'self', r: 6, dur: 4, tick: 1, blockProj: true, look: 'dome' }] },
    ] },
  { id: 'archer', name: '궁수', role: '원거리 딜러', desc: '당길수록 멀리, 세게 쏜다.',
    col: C(0x2f5a3f, 0x6b5a3a, 0xc8ff7a, 0xe0b090), weapon: 'bow', head: 'hair', body: { s: 0.98, b: 0.9 }, hp: 1050, speed: 7, range: 18,
    basic: shot(72, 'arrow', 60, 26, 0.7, 0.15, 'shoot'),
    sk: [
      { name: '차징 화살', desc: '누르고 있다가 떼면 발사, 오래 당길수록 강함', cd: 7, anim: 'aim', charge: 1.2, ops: [{ t: 'proj', speed: 70, range: 18, r: 0.4, dmg: 80, look: 'arrow', chg: { range: 42, dmg: 230, speed: 110 } }] },
      { name: '연사', desc: '세 발 연속', cd: 7, cast: 0.1, anim: 'shoot', ops: [{ t: 'proj', count: 3, every: 0.12, speed: 60, range: 24, r: 0.3, dmg: 55, look: 'arrow' }] },
      { name: '덫', desc: '밟은 적 속박 (최대 3개)', cd: 10, cast: 0.25, anim: 'throw', ops: [{ t: 'summon', kind: 'mine', at: 'aim', range: 10, max: 3, dur: 30, r: 1.4, look: 'trap', area: { shape: 'circle', r: 1.6, dmg: 60, fx: [{ k: 'root', t: 1.5 }] } }] },
      { name: '화살비', desc: '잠시 뒤 넓은 구역에 화살이 쏟아짐', cd: 45, cast: 0.45, anim: 'aim', ops: [{ t: 'area', at: 'aim', range: 30, shape: 'circle', r: 7, delay: 1, dmg: 60, zone: { r: 7, dur: 2, tick: 0.25, dmg: 35, fx: [{ k: 'slow', v: 0.3, t: 0.4 }], look: 'rain' } }] },
    ] },
  { id: 'shade', name: '그림자', role: '암살자', desc: '사라졌다가 등 뒤에 나타난다.',
    col: C(0x221f2e, 0x4a3d6b, 0xb07aff, 0xc49a80), weapon: 'daggers', head: 'mask', body: { s: 0.97, b: 0.9 }, hp: 1100, speed: 7.3, range: 2.2,
    basic: melee(80, 2.6, 90, 0.55, 0.14, 'thrust'),
    sk: [
      { name: '은신', desc: '3초 동안 보이지 않고 빨라짐 (공격하면 풀림)', cd: 14, cast: 0.05, anim: 'roar', ops: [{ t: 'buff', dur: 3, stealth: true, haste: 1.25 }] },
      { name: '순간이동 일격', desc: '조준한 적 등 뒤로 이동해 벤다', cd: 9, cast: 0.05, anim: 'thrust', ops: [{ t: 'blink', range: 12, then: { t: 'area', at: 'self', shape: 'cone', r: 3, ang: 100, dmg: 130 } }] },
      { name: '연막', desc: '안에 있는 아군을 숨김', cd: 16, cast: 0.15, anim: 'throw', ops: [{ t: 'zone', at: 'self', r: 5, dur: 3.5, smoke: true, look: 'smoke' }] },
      { name: '처형', desc: '잃은 체력이 많을수록 큰 피해', cd: 40, cast: 0.05, anim: 'thrust', ops: [{ t: 'blink', range: 10, exec: 0.35, then: { t: 'area', at: 'self', shape: 'cone', r: 3, ang: 100, dmg: 150 } }] },
    ] },
  { id: 'gunner', name: '포병', role: '광역 포격', desc: '늦게 떨어지는 포탄으로 길을 막는다.',
    col: C(0x5a4a32, 0x5e6670, 0xffb03a), weapon: 'cannon', head: 'hat', body: { s: 1, b: 1.05 }, hp: 1150, speed: 6.5, range: 16,
    basic: shot(70, 'orb', 42, 22, 0.9, 0.2, 'shoot'),
    sk: [
      { name: '지연 착탄 포격', desc: '0.9초 뒤 떨어지는 포탄', cd: 7, cast: 0.25, anim: 'shoot', ops: [{ t: 'area', at: 'aim', range: 26, shape: 'circle', r: 3.5, delay: 0.9, shell: true, dmg: 140 }] },
      { name: '지뢰', desc: '밟으면 터져 띄움 (최대 3개)', cd: 10, cast: 0.2, anim: 'throw', ops: [{ t: 'summon', kind: 'mine', at: 'self', max: 3, dur: 30, r: 1.8, look: 'mine', area: { shape: 'circle', r: 2.5, dmg: 120, fx: [{ k: 'up', t: 0.6 }] } }] },
      { name: '반동 사격', desc: '쏘면서 뒤로 밀려난다', cd: 9, cast: 0.15, anim: 'shoot', ops: [{ t: 'proj', speed: 55, range: 16, r: 0.6, dmg: 110, look: 'orb', fx: [{ k: 'knock', d: 5 }] }, { t: 'selfKnock', d: 6 }] },
      { name: '광역 폭격', desc: '조준 지점 주변에 여섯 발', cd: 50, cast: 0.5, anim: 'roar', ops: [{ t: 'shells', range: 40, n: 6, every: 0.18, spread: 6, shell: { shape: 'circle', r: 3.5, delay: 1, shell: true, dmg: 130 } }] },
    ] },
  { id: 'binder', name: '사슬술사', role: '연계 제어', desc: '둘을 묶고, 자리를 바꾼다.',
    col: C(0x3a2a2a, 0x6b6b72, 0xff4a6a), weapon: 'sickle', head: 'hood', body: { s: 1, b: 0.95 }, hp: 1250, speed: 6.8, range: 10,
    basic: shot(65, 'chain', 45, 14, 0.8, 0.15, 'throw'),
    sk: [
      { name: '두 적 묶기', desc: '맞힌 적과 가까운 적을 함께 속박하고 끌어모음', cd: 12, cast: 0.25, anim: 'throw', ops: [{ t: 'proj', speed: 40, range: 18, r: 0.5, dmg: 70, look: 'chain', bind: { r: 8, t: 1.3 } }] },
      { name: '당기기', desc: '조준 지점으로 적을 끌어모음', cd: 10, cast: 0.3, anim: 'cast', ops: [{ t: 'area', at: 'aim', range: 12, shape: 'circle', r: 3.2, delay: 0.3, dmg: 60, fx: [{ k: 'pull', to: 'center' }, { k: 'slow', v: 0.3, t: 1.5 }] }] },
      { name: '보호막', desc: '자신에게 보호막', cd: 12, cast: 0.05, anim: 'block', ops: [{ t: 'shield', v: 220, dur: 3 }] },
      { name: '교환', desc: '맞힌 적과 자리를 바꾸고 기절', cd: 40, cast: 0.3, anim: 'throw', ops: [{ t: 'proj', speed: 50, range: 20, r: 0.55, dmg: 120, look: 'chain', swap: true, fx: [{ k: 'stun', t: 0.9 }] }] },
    ] },
  { id: 'colossus', name: '거인', role: '근접 탱커', desc: '커지고, 짓밟고, 집어 던진다.',
    col: C(0x4a3a2a, 0x7a7f88, 0x7affd0, 0x9a7058), weapon: 'gauntlet', head: 'horns', body: { s: 1.2, b: 1.3 }, hp: 2000, speed: 6.2, range: 2.9,
    basic: melee(90, 3.1, 100, 1, 0.28, 'punch'),
    sk: [
      { name: '거대화', desc: '6초 동안 커지고 받는 피해 30% 감소, 밀려나지 않음', cd: 18, cast: 0.3, anim: 'roar', ops: [{ t: 'buff', dur: 6, giant: true }] },
      { name: '짓밟기', desc: '주변 기절', cd: 12, cast: 0.35, anim: 'stomp', move: 0, ops: [{ t: 'area', at: 'self', shape: 'circle', r: 4, dmg: 100, fx: [{ k: 'stun', t: 1 }] }] },
      { name: '잡아 던지기', desc: '앞의 적 하나를 등 뒤로 던진다', cd: 11, cast: 0.2, anim: 'swing', ops: [{ t: 'area', at: 'self', shape: 'cone', r: 3, ang: 70, single: true, dmg: 90, fx: [{ k: 'throw', d: 6 }, { k: 'up', t: 0.6 }] }] },
      { name: '진로 쓸기', desc: '길 위의 적을 모두 띄우며 돌진', cd: 45, cast: 0.3, anim: 'dash', ops: [{ t: 'dash', dist: 16, speed: 20, r: 1.7, dmg: 150, fx: [{ k: 'up', t: 0.8 }] }] },
    ] },
  { id: 'dancer', name: '무희', role: '기동 근접', desc: '세 번 끊어 달리고 받아친다.',
    col: C(0x6b2a4a, 0xd8c08a, 0xff7ad0, 0xe8b898), weapon: 'fans', head: 'hair', body: { s: 0.97, b: 0.88 }, hp: 1150, speed: 7.2, range: 2.5,
    basic: melee(68, 2.7, 100, 0.5, 0.12),
    sk: [
      { name: '3단 대시', desc: '3초 안에 세 번까지 다시 사용', cd: 10, cast: 0.03, anim: 'dash', recast: 3, ops: [{ t: 'dash', dist: 5, speed: 30, r: 1, dmg: 70 }] },
      { name: '반격 자세', desc: '1초 안에 맞으면 피해 무시, 공격자 기절', cd: 12, cast: 0.03, anim: 'block', ops: [{ t: 'buff', dur: 1, counter: true }] },
      { name: '회오리', desc: '느리게 나아가며 꿰뚫고 띄움', cd: 9, cast: 0.25, anim: 'swing', ops: [{ t: 'proj', speed: 22, range: 18, r: 1.2, dmg: 90, pierce: true, look: 'tornado', fx: [{ k: 'up', t: 0.6 }] }] },
      { name: '무장 해제', desc: '주변 적이 2초 동안 공격·스킬 불가', cd: 45, cast: 0.35, anim: 'spin1', ops: [{ t: 'area', at: 'self', shape: 'circle', r: 7, dmg: 160, fx: [{ k: 'disarm', t: 2 }] }] },
    ] },
  { id: 'gravitist', name: '중력술사', role: '구역 제어', desc: '당기고, 밀고, 띄운다.',
    col: C(0x1f2a4a, 0x8a8fa8, 0x8a7aff), weapon: 'orb', head: 'hood', body: { s: 1, b: 0.92 }, hp: 1150, speed: 6.7, range: 14,
    basic: shot(70, 'orb', 40, 22),
    sk: [
      { name: '끌어당기는 구체', desc: '끝에서 터지며 중심으로 끌어당김', cd: 8, cast: 0.25, anim: 'cast', ops: [{ t: 'proj', speed: 18, range: 20, r: 1.2, dmg: 40, look: 'orbBig', boom: { shape: 'circle', r: 3.6, dmg: 90, fx: [{ k: 'pull', to: 'center' }] } }] },
      { name: '밀어내는 파동', desc: '주변을 멀리 밀어냄', cd: 10, cast: 0.2, anim: 'roar', ops: [{ t: 'area', at: 'self', shape: 'circle', r: 4.5, dmg: 60, fx: [{ k: 'knock', d: 7 }] }] },
      { name: '공중 부유', desc: '잠시 뒤 조준 지점의 적을 오래 띄움', cd: 13, cast: 0.3, anim: 'cast', ops: [{ t: 'area', at: 'aim', range: 18, shape: 'circle', r: 2.6, delay: 0.5, dmg: 80, fx: [{ k: 'up', t: 1.6 }] }] },
      { name: '흡입 구역', desc: '3초 동안 중심으로 빨아들임', cd: 50, cast: 0.45, anim: 'roar', ops: [{ t: 'zone', at: 'aim', range: 22, r: 7, dur: 3, tick: 0.5, dmg: 30, pull: 5, look: 'vortex' }] },
    ] },
  { id: 'engineer', name: '기관사', role: '설치형', desc: '포탑을 깔고 기계에 올라탄다.',
    col: C(0x4a4032, 0xb08a3a, 0x5ad8ff, 0xd8a888), weapon: 'wrench', head: 'hat', body: { s: 0.95, b: 1 }, hp: 1300, speed: 6.6, range: 8,
    basic: melee(70, 2.6, 100, 0.75, 0.2),
    sk: [
      { name: '포탑 설치', desc: '스스로 쏘는 포탑 (최대 2개)', cd: 12, cast: 0.35, anim: 'slam', ops: [{ t: 'summon', kind: 'turret', at: 'aim', range: 8, max: 2, hp: 450, dur: 20, shot: { speed: 45, range: 20, r: 0.35, dmg: 40, cd: 0.8 } }] },
      { name: '수리', desc: '자신·주변 아군·포탑 회복', cd: 12, cast: 0.3, anim: 'cast', ops: [{ t: 'heal', r: 6, v: 160 }] },
      { name: '전기 사슬', desc: '맞힌 적에서 둘에게 더 튄다', cd: 8, cast: 0.2, anim: 'cast', ops: [{ t: 'proj', speed: 70, range: 20, r: 0.45, dmg: 90, chain: 2, look: 'spark', fx: [{ k: 'slow', v: 0.3, t: 1.2 }] }] },
      { name: '기계 탑승', desc: '8초 동안 커다란 기계 (보호막 600, 강한 기본 공격)', cd: 60, cast: 0.6, anim: 'roar', ops: [{ t: 'buff', dur: 8, mech: true }] },
    ] },
  { id: 'elementalist', name: '원소술사', role: '태세 전환 마법', desc: '불은 장판, 얼음은 묶기. F로 전환.',
    col: C(0x5a2a1f, 0x3a6a8a, 0xff7a3a), weapon: 'staff', head: 'hat', body: { s: 1, b: 0.9 }, hp: 1100, speed: 6.7, range: 14,
    basic: shot(70, 'orb', 45, 22),
    sk: [
      { stance: {
        fire: { name: '불꽃 장판', desc: '조준 지점을 태움', cd: 7, cast: 0.3, anim: 'cast', ops: [{ t: 'zone', at: 'aim', range: 18, r: 3, dur: 3, tick: 0.5, dmg: 30, look: 'fire' }] },
        ice: { name: '얼음 창', desc: '꿰뚫고 크게 둔화', cd: 7, cast: 0.2, anim: 'cast', ops: [{ t: 'proj', speed: 55, range: 24, r: 0.5, dmg: 90, pierce: true, look: 'ice', fx: [{ k: 'slow', v: 0.5, t: 2 }] }] } } },
      { stance: {
        fire: { name: '화염 폭발', desc: '잠시 뒤 크게 터짐', cd: 9, cast: 0.3, anim: 'cast', ops: [{ t: 'area', at: 'aim', range: 18, shape: 'circle', r: 4, delay: 0.6, dmg: 170 }] },
        ice: { name: '서리 고리', desc: '주변 속박', cd: 9, cast: 0.25, anim: 'roar', ops: [{ t: 'area', at: 'self', shape: 'circle', r: 4, dmg: 70, fx: [{ k: 'root', t: 1.2 }] }] } } },
      { name: '태세 전환', desc: '불 ↔ 얼음', cd: 1, cast: 0.01, anim: 'cast', ops: [{ t: 'toggle' }] },
      { stance: {
        fire: { name: '불의 폭풍', desc: '넓은 구역을 계속 태움', cd: 50, cast: 0.45, anim: 'roar', ops: [{ t: 'zone', at: 'aim', range: 24, r: 8, dur: 4, tick: 0.5, dmg: 45, look: 'fire' }] },
        ice: { name: '눈보라', desc: '넓은 구역 둔화', cd: 50, cast: 0.45, anim: 'roar', ops: [{ t: 'zone', at: 'aim', range: 24, r: 8, dur: 4, tick: 0.5, dmg: 25, look: 'ice', fx: [{ k: 'slow', v: 0.45, t: 0.6 }] }] } } },
    ] },
  { id: 'reaper', name: '사신', role: '근접 제어', desc: '낫으로 당겨 베고 겁을 준다.',
    col: C(0x1a1a1f, 0x3a4a3a, 0x7aff9a, 0xa8b0a0), weapon: 'scythe', head: 'hood', body: { s: 1.03, b: 0.95 }, hp: 1300, speed: 6.9, range: 3,
    basic: melee(85, 3.1, 120, 0.8, 0.25),
    sk: [
      { name: '당겨 베기', desc: '앞쪽 적을 내 앞으로 끌어옴', cd: 8, cast: 0.3, anim: 'swing', ops: [{ t: 'area', at: 'self', shape: 'cone', r: 5.5, ang: 90, dmg: 100, fx: [{ k: 'pull', to: 'src' }] }] },
      { name: '영혼 표식', desc: '맞힌 적이 받는 피해 증가', cd: 10, cast: 0.2, anim: 'throw', ops: [{ t: 'proj', speed: 45, range: 20, r: 0.45, dmg: 60, look: 'soul', fx: [{ k: 'mark', t: 4 }] }] },
      { name: '유령화', desc: '유닛을 통과하고 빨라짐', cd: 13, cast: 0.05, anim: 'roar', ops: [{ t: 'buff', dur: 2.5, ghost: true, haste: 1.4 }] },
      { name: '공포', desc: '주변 적이 도망친다', cd: 45, cast: 0.45, anim: 'roar', ops: [{ t: 'area', at: 'self', shape: 'circle', r: 6, dmg: 120, fx: [{ k: 'fear', t: 1.5 }] }] },
    ] },
  { id: 'shieldbearer', name: '방패병', role: '전열 탱커', desc: '방패로 막고, 던지고, 내려찍는다.',
    col: C(0x2a3a5a, 0xb8bcc4, 0xffe07a), weapon: 'swordshield', head: 'helm', body: { s: 1.03, b: 1.1 }, hp: 1650, speed: 6.6, range: 2.5,
    basic: melee(75, 2.8, 100, 0.75, 0.2),
    sk: [
      { name: '방패 돌진', desc: '처음 부딪친 적 기절', cd: 10, cast: 0.08, anim: 'dash', ops: [{ t: 'dash', dist: 8, speed: 22, r: 1.1, dmg: 80, stop: true, fx: [{ k: 'stun', t: 0.7 }] }] },
      { name: '방패 던지기', desc: '한 명에게 더 튄다', cd: 8, cast: 0.2, anim: 'throw', ops: [{ t: 'proj', speed: 35, range: 16, r: 0.6, dmg: 90, chain: 1, look: 'disc', fx: [{ k: 'slow', v: 0.3, t: 1.5 }] }] },
      { name: '방패 벽', desc: '앞에서 오는 피해 70% 감소, 투사체 막음', cd: 14, cast: 0.05, anim: 'block', ops: [{ t: 'buff', dur: 3, block: 'front', moveMul: 0.5 }] },
      { name: '방패 내려찍기', desc: '뛰어올라 착지 지점 기절', cd: 45, cast: 0.15, anim: 'leap', ops: [{ t: 'leap', range: 11, dur: 0.6, h: 4, land: { t: 'area', at: 'self', shape: 'circle', r: 4.5, dmg: 150, fx: [{ k: 'stun', t: 1.2 }] } }] },
    ] },
  { id: 'healer', name: '치유사', role: '회복 서포터', desc: '같은 탄이 아군은 살리고 적은 다치게 한다.',
    col: C(0xe8e0cc, 0x8a9a6a, 0x9aff8a, 0xe0b090), weapon: 'staff', head: 'hair', body: { s: 0.97, b: 0.88 }, hp: 1100, speed: 6.8, range: 14,
    basic: shot(60, 'orb', 40, 20),
    sk: [
      { name: '치유탄', desc: '아군은 180 회복, 적은 100 피해', cd: 6, cast: 0.2, anim: 'cast', ops: [{ t: 'proj', speed: 40, range: 22, r: 0.6, dmg: 100, heal: 180, look: 'heal' }] },
      { name: '정화', desc: '조준한 아군(없으면 자신)의 군중 제어 해제, 이동 속도 증가', cd: 14, cast: 0.1, anim: 'cast', ops: [{ t: 'cleanse', range: 18, haste: 1.3, dur: 2 }] },
      { name: '부활 토템', desc: '8초 동안 회복, 안에서 쓰러진 아군 한 명 즉시 부활', cd: 22, cast: 0.3, anim: 'slam', ops: [{ t: 'zone', at: 'self', r: 6, dur: 8, tick: 0.5, heal: 20, revive: true, look: 'totem' }] },
      { name: '광역 치유장', desc: '넓게 지속 회복', cd: 45, cast: 0.4, anim: 'roar', ops: [{ t: 'zone', at: 'self', r: 8, dur: 4, tick: 0.5, heal: 45, look: 'heal' }] },
    ] },
  { id: 'bomber', name: '폭탄마', role: '폭발 견제', desc: '붙이고, 굴리고, 스스로 날아간다.',
    col: C(0x5a3a1f, 0x3a3a3a, 0xff5a2a, 0xd8a080), weapon: 'bombs', head: 'hat', body: { s: 0.95, b: 1.05 }, hp: 1150, speed: 6.8, range: 12,
    basic: shot(70, 'bomb', 32, 18, 0.85, 0.2, 'throw'),
    sk: [
      { name: '점착 폭탄', desc: '붙은 뒤 1.5초에 폭발', cd: 9, cast: 0.2, anim: 'throw', ops: [{ t: 'proj', speed: 38, range: 18, r: 0.5, dmg: 20, look: 'bomb', stick: { delay: 1.5, shape: 'circle', r: 3, dmg: 170, fx: [{ k: 'knock', d: 3 }] } }] },
      { name: '자폭 점프', desc: '발밑을 터뜨리고 그 힘으로 날아감 (자신도 40 피해)', cd: 11, cast: 0.1, anim: 'leap', ops: [{ t: 'area', at: 'self', shape: 'circle', r: 3, dmg: 60, selfDmg: 40, fx: [{ k: 'knock', d: 4 }] }, { t: 'leap', range: 10, dur: 0.6, h: 4 }] },
      { name: '굴러가는 폭탄', desc: '부딪히거나 끝에서 터져 띄움', cd: 9, cast: 0.2, anim: 'throw', ops: [{ t: 'proj', speed: 14, range: 20, r: 1, dmg: 0, look: 'bomb', ground: true, boom: { shape: 'circle', r: 3, dmg: 120, fx: [{ k: 'up', t: 0.6 }] } }] },
      { name: '지연 대폭발', desc: '2초 뒤 아주 크게 터짐', cd: 55, cast: 0.4, anim: 'throw', ops: [{ t: 'area', at: 'aim', range: 20, shape: 'circle', r: 9, delay: 2, shell: true, dmg: 350, fx: [{ k: 'knock', d: 6 }] }] },
    ] },
  { id: 'lancer', name: '창술사', role: '사거리 근접', desc: '길게 찌르고 장대로 벽을 넘는다.',
    col: C(0x6b4a1f, 0x8a8f9a, 0xffd04a, 0xd8a888), weapon: 'spear', head: 'helm', body: { s: 1.02, b: 0.95 }, hp: 1350, speed: 7, range: 3.5,
    basic: melee(80, 3.7, 40, 0.75, 0.2, 'thrust'),
    sk: [
      { name: '긴 찌르기', desc: '앞쪽 7m 직선, 둔화', cd: 6, cast: 0.3, anim: 'thrust', ops: [{ t: 'area', at: 'self', shape: 'line', len: 7, w: 1.5, dmg: 120, fx: [{ k: 'slow', v: 0.3, t: 1.5 }] }] },
      { name: '장대 뛰기', desc: '벽도 넘어 조준 지점으로', cd: 9, cast: 0.1, anim: 'leap', ops: [{ t: 'leap', range: 9, dur: 0.55, h: 3.5, over: true }] },
      { name: '창 꽂기 회오리', desc: '꽂은 자리로 적을 조금씩 끌어당김', cd: 12, cast: 0.3, anim: 'slam', ops: [{ t: 'zone', at: 'aim', range: 6, r: 3, dur: 2.5, tick: 0.4, dmg: 30, pull: 2, look: 'vortex' }] },
      { name: '관통 돌격', desc: '길 위의 적을 모두 띄우며 멀리 돌진', cd: 45, cast: 0.25, anim: 'dash', ops: [{ t: 'dash', dist: 18, speed: 30, r: 1.3, dmg: 200, fx: [{ k: 'up', t: 0.8 }] }] },
    ] },
  { id: 'illusionist', name: '환영술사', role: '교란', desc: '분신과 자리를 바꿔 속인다.',
    col: C(0x2a4a5a, 0xa87ad0, 0x7affff, 0xe0b8a0), weapon: 'crystal', head: 'mask', body: { s: 0.97, b: 0.88 }, hp: 1050, speed: 6.9, range: 14,
    basic: shot(70, 'orb', 45, 22),
    sk: [
      { name: '분신 생성', desc: '조준 방향으로 싸우는 분신 (최대 3)', cd: 12, cast: 0.2, anim: 'cast', ops: [{ t: 'summon', kind: 'clone', n: 1, hp: 300, dur: 6, max: 3 }] },
      { name: '위치 교환', desc: '가장 가까운 분신과 자리 교환 (없으면 짧은 순간이동)', cd: 6, cast: 0.05, anim: 'cast', ops: [{ t: 'swapClone', dist: 6 }] },
      { name: '흔들림 장판', desc: '안의 적은 느려지고 조준이 흔들림', cd: 12, cast: 0.3, anim: 'cast', ops: [{ t: 'zone', at: 'aim', range: 16, r: 5, dur: 3, tick: 0.5, dmg: 15, look: 'haze', fx: [{ k: 'slow', v: 0.3, t: 0.6 }, { k: 'blind', t: 0.6 }] }] },
      { name: '다수 분신', desc: '분신 셋을 만들고 잠깐 숨는다', cd: 50, cast: 0.35, anim: 'roar', ops: [{ t: 'summon', kind: 'clone', n: 3, hp: 300, dur: 8, max: 4 }, { t: 'buff', dur: 1.2, stealth: true }] },
    ] },
  { id: 'geomancer', name: '지맥술사', role: '지형 조작', desc: '땅을 솟구치게 하고 땅속을 다닌다.',
    col: C(0x5a4a2a, 0x6a5a4a, 0xffa86a, 0xb08868), weapon: 'stone', head: 'horns', body: { s: 1.05, b: 1.1 }, hp: 1350, speed: 6.5, range: 14,
    basic: shot(70, 'rock', 40, 20),
    sk: [
      { name: '바위 기둥', desc: '잠시 뒤 솟아 띄우고 3초간 기둥이 남음', cd: 9, cast: 0.3, anim: 'slam', ops: [{ t: 'area', at: 'aim', range: 18, shape: 'circle', r: 2.2, delay: 0.6, dmg: 110, rock: 3, fx: [{ k: 'up', t: 1 }] }] },
      { name: '땅굴 이동', desc: '1.5초 땅속 이동 후 솟아올라 띄움', cd: 13, cast: 0.1, anim: 'slam', ops: [{ t: 'buff', dur: 1.5, burrow: true, haste: 1.5, emerge: { t: 'area', at: 'self', shape: 'circle', r: 3, dmg: 80, fx: [{ k: 'up', t: 0.5 }] } }] },
      { name: '지진 둔화', desc: '주변 크게 둔화', cd: 12, cast: 0.35, anim: 'stomp', ops: [{ t: 'area', at: 'self', shape: 'circle', r: 7, dmg: 60, fx: [{ k: 'slow', v: 0.5, t: 2 }] }] },
      { name: '지형 변형', desc: '조준 지점을 바위 고리로 가둠', cd: 55, cast: 0.5, anim: 'slam', ops: [{ t: 'wall', ring: 6, n: 10, range: 20, dur: 4 }] },
    ] },
];

// 포탑(기관사 소환물) 전용 정의
export const TURRET = { id: 'turret', name: '포탑', role: '소환물', col: C(0x5e6670, 0xb08a3a, 0x5ad8ff), hp: 450, speed: 0, range: 18, sk: [], basic: null };

// 12-06 PD: 피격 FX는 공격 스킬이 고른다. 스킬(또는 그 안의 op)에 hitFx: '<id>'를 적으면 그 FX를 쓰고,
// 적지 않은 피해 스킬은 '<캐릭터 id>.<슬롯>' 기본 id를 받는다(슬롯: basic, q, e, f, r / 태세 스킬은 뒤에 .fire·.ice).
// id에 맞는 시각 FX는 fx.js(Codex)의 hitFx가 그리고, 없는 id는 공용 피격 FX로 대신한다.
// 착지·부착 폭탄·포탄·연계 같은 하위 op는 자기 hitFx가 없으면 스킬 id를 물려받는다.
const HIT_SLOTS = ['q', 'e', 'f', 'r'];
function inheritHitFx(o, id) {
  if (Array.isArray(o)) { for (const v of o) inheritHitFx(v, id); return; }
  if (!o || typeof o !== 'object') return;
  if (o.hitFx) id = o.hitFx; else if (o.dmg != null || o.exec) o.hitFx = id;
  for (const k in o) if (k !== 'fx' && o[k] && typeof o[k] === 'object') inheritHitFx(o[k], id);
}
function specHitFx(s, id) { if (!s) return; s.hitFx ||= id; inheritHitFx(s.ops, s.hitFx); }
for (const kit of KITS) {
  specHitFx(kit.basic, kit.id + '.basic');
  kit.sk.forEach((s, i) => {
    const slot = kit.id + '.' + HIT_SLOTS[i];
    if (s.stance) for (const [k, v] of Object.entries(s.stance)) specHitFx(v, slot + '.' + k);
    else specHitFx(s, slot);
  });
}
