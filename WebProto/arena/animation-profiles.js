// Visual data only. Gameplay cast times, damage and movement remain in kits.js/game.js.
// Existing ACT/PEAK/HOLD names are preserved so new clips can be added per character.
export const ACT = {
  swing: { '2h': '2H_Melee_Attack_Slice', '1h': '1H_Melee_Attack_Slice_Horizontal', dual: 'Dualwield_Melee_Attack_Slice', unarmed: 'Unarmed_Melee_Attack_Punch_B', magic: '1H_Melee_Attack_Slice_Diagonal', r1: '1H_Melee_Attack_Slice_Diagonal', r2: '1H_Melee_Attack_Slice_Diagonal' },
  slam: { '2h': '2H_Melee_Attack_Chop', '1h': '1H_Melee_Attack_Chop', dual: 'Dualwield_Melee_Attack_Chop', unarmed: 'Unarmed_Melee_Attack_Punch_A', _: 'Spellcast_Long' },
  thrust: { '2h': '2H_Melee_Attack_Stab', dual: 'Dualwield_Melee_Attack_Stab', _: '1H_Melee_Attack_Stab' },
  shoot: { r1: '1H_Ranged_Shoot', r2: '2H_Ranged_Shoot', magic: 'Spellcast_Shoot', _: 'Throw' },
  aim: { r1: '1H_Ranged_Shoot', r2: '2H_Ranged_Shoot', _: 'Spellcast_Long' },
  cast: { _: 'Spellcast_Shoot' }, throw: { _: 'Throw' }, roar: { _: 'Spellcast_Raise' }, block: { _: 'Block' },
  punch: { unarmed: 'Unarmed_Melee_Attack_Punch_A', '2h': '2H_Melee_Attack_Chop', _: '1H_Melee_Attack_Chop' },
  stomp: { _: 'Unarmed_Melee_Attack_Kick' }, dash: { _: 'Dodge_Forward' }, roll: { _: 'Dodge_Backward' }, leap: { _: 'Jump_Full_Short' },
  spin: { _: '2H_Melee_Attack_Spinning' }, spin1: { _: '2H_Melee_Attack_Spin' },
};
export const PEAK = {
  Spellcast_Shoot: 0.3, Spellcast_Raise: 0.33, Spellcast_Long: 0.6, Spellcast_Summon: 0.4, Throw: 0.55, Block: 0.45,
  '1H_Ranged_Shoot': 0.35, '2H_Ranged_Shoot': 0.3, '1H_Melee_Attack_Chop': 0.37, '1H_Melee_Attack_Slice_Diagonal': 0.33,
  '1H_Melee_Attack_Slice_Horizontal': 0.3, '1H_Melee_Attack_Stab': 0.43, '2H_Melee_Attack_Chop': 0.5, '2H_Melee_Attack_Slice': 0.3,
  '2H_Melee_Attack_Stab': 0.3, '2H_Melee_Attack_Spin': 0.43, '2H_Melee_Attack_Spinning': 0.5, Dualwield_Melee_Attack_Chop: 0.5,
  Dualwield_Melee_Attack_Slice: 0.5, Dualwield_Melee_Attack_Stab: 0.47, Unarmed_Melee_Attack_Kick: 0.37,
  Unarmed_Melee_Attack_Punch_A: 0.37, Unarmed_Melee_Attack_Punch_B: 0.33,
};
export const HOLD = { block: 'Blocking', aim: { r1: '1H_Ranged_Aiming', r2: '2H_Ranged_Aiming', _: 'Spellcasting' }, spin: '2H_Melee_Attack_Spinning' };

export const BASE_PROFILE = {
  maskRoot: 'spine',
  locomotion: { idle: 'Idle', walk: 'Walking_A', forward: 'Running_A', backward: 'Walking_Backwards', left: 'Running_Strafe_Left', right: 'Running_Strafe_Right', cadence: 1.25, phaseOffsets: {} },
  blend: { locomotion: 12, direction: 10, attackIn: 30, attackOut: 16, interrupt: 32, mask: 14 },
  timing: { leadSpeed: 1.6, followSpeed: 1.15, holdAfter: 0.32, fadeAfter: 0.3 },
  layers: { mobile: ['shoot', 'cast', 'throw', 'aim'], recovery: ['swing', 'thrust', 'punch', 'roar', 'block'], full: ['slam', 'spin', 'spin1', 'leap', 'dash', 'roll', 'stomp'], recoveryStart: 0.15, recoveryFade: 0.18 },
  reaction: { clip: 'Hit_A', strength: 0.24, protectPeak: 0.12 },
  material: { bodyRoughness: 0.82, equipmentRoughness: 0.44, equipmentMetalness: 0.28 },
  sockets: { rightHand: ['handslotr', 'handslot.r'], leftHand: ['handslotl', 'handslot.l'], back: ['chest', 'spine'], head: ['head'] },
  attachments: [], clips: {}, peaks: {}, holds: {},
};

const STYLE_PROFILE = {
  '2h': { locomotion: { idle: '2H_Melee_Idle' } },
  unarmed: { locomotion: { idle: 'Unarmed_Idle' } },
  dual: { locomotion: { idle: 'Idle' } },
};

// Overrides stay visual: select a compatible clip and its calibrated peak; never a new cast duration.
export const CHARACTER_PROFILES = {
  hunter: {}, vanguard: {}, breaker: {}, warden: {}, archer: {}, shade: {}, gunner: {}, binder: {}, colossus: {}, dancer: {},
  gravitist: {}, engineer: {}, elementalist: {}, reaper: {}, shieldbearer: {}, healer: {}, bomber: {}, lancer: {}, illusionist: {}, geomancer: {},
};

function merge(base, overrides) {
  const out = { ...base };
  for (const [key, value] of Object.entries(overrides || {})) out[key] = value && typeof value === 'object' && !Array.isArray(value) ? merge(base?.[key] || {}, value) : value;
  return out;
}
export function resolveAnimationProfile(id, style, overrides = {}) {
  return merge(merge(merge(BASE_PROFILE, STYLE_PROFILE[style]), CHARACTER_PROFILES[id]), overrides);
}
export function resolveActionName(kind, style, profile) {
  const entry = profile?.clips?.[kind] ?? ACT[kind] ?? ACT.cast;
  if (typeof entry === 'string' || Array.isArray(entry)) return entry;
  return entry[style] || entry._ || entry['1h'] || 'Spellcast_Shoot';
}
