// Presentation controller. It never reads/writes combat state, root transforms or source clips.
import * as THREE from 'three';
import { PEAK, HOLD, resolveActionName } from './animation-profiles.js';

const variants = new WeakMap();
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const number = (v, fallback = 0) => Number.isFinite(v) ? v : fallback;
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
const nodeOf = (track) => THREE.PropertyBinding.parseTrackName(track.name).nodeName;

export function createAnimationController(M, profile) {
  const upper = new Set(), bones = new Map(), actions = new Map(), missing = new Set();
  const spine = M.obj.getObjectByName(profile.maskRoot);
  spine?.traverse((o) => upper.add(o.name));
  M.obj.traverse((o) => { if (o.isBone) bones.set(o.name, { position: o.position.toArray(), quaternion: o.quaternion.toArray(), scale: o.scale.toArray() }); });
  const signature = profile.maskRoot + ':' + [...bones.keys()].join(',');
  const state = { clock: 0, phase: 0, speed: 0, f: 1, r: 0, mobile: 0, slot: 0, serial: 0, previousAct: null, previousAir: false, landAt: -Infinity, lastPeak: null };
  const idle = M.clips[profile.locomotion.idle] ? profile.locomotion.idle : M.clips.Idle ? 'Idle' : Object.keys(M.clips)[0];
  function choose(candidate) {
    const list = Array.isArray(candidate) ? candidate : [candidate];
    const found = list.find((name) => M.clips[name]);
    if (!found) missing.add(String(candidate));
    return found || idle;
  }
  function clipFor(name, layer, slot = 0, additive = false) {
    const source = M.clips[name], ref = M.clips[idle];
    if (!source) return null;
    let cache = variants.get(source); if (!cache) { cache = new Map(); variants.set(source, cache); }
    const key = `${signature}:${layer}:${slot}:${additive ? ref.uuid : ''}`;
    if (cache.has(key)) return cache.get(key);
    const tracks = [];
    for (const track of source.tracks) {
      const node = nodeOf(track), isUpper = upper.has(node);
      if (layer === 'upper' && !isUpper || layer === 'lower' && isUpper) continue;
      if (node === 'root' && track.name.endsWith('.position')) {
        const copy = track.clone(), values = copy.values;
        for (let i = 0; i < values.length; i += 3) { values[i] = track.values[0]; values[i + 2] = track.values[2]; }
        tracks.push(copy); // Keep vertical body compression; remove only root XZ drift.
      } else tracks.push(track);
    }
    // Constant missing channels keep the per-bone normal blend complete, without T-pose leakage.
    const names = new Set(tracks.map((t) => t.name));
    for (const [name, pose] of additive ? [] : bones) {
      if (layer === 'upper' && !upper.has(name) || layer === 'lower' && upper.has(name)) continue;
      for (const property of ['position', 'quaternion', 'scale']) {
        const path = `${name}.${property}`; if (names.has(path)) continue;
        const Type = property === 'quaternion' ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack;
        tracks.push(new Type(path, [0], pose[property]));
      }
    }
    let clip = new THREE.AnimationClip(`${name}@${layer}:${slot}`, source.duration, tracks);
    if (additive) { clip = clip.clone(); THREE.AnimationUtils.makeClipAdditive(clip, 0, clipFor(idle, 'upper')); }
    cache.set(key, clip); return clip;
  }
  function get(name, layer, slot = 0, additive = false) {
    const key = `${layer}:${name}:${slot}:${additive}`;
    let entry = actions.get(key);
    if (!entry) {
      const clip = clipFor(name, layer, slot, additive); if (!clip) return null;
      const action = M.mixer.clipAction(clip); action.play(); action.paused = true;
      action.blendMode = additive ? THREE.AdditiveAnimationBlendMode : THREE.NormalAnimationBlendMode;
      entry = { key, name, layer, action, clip, additive, weight: 0, target: 0, time: 0, rate: profile.blend.locomotion };
      actions.set(key, entry); M.acts[key] = action;
    }
    return entry;
  }
  function want(name, layer, weight, time, rate, slot = 0, additive = false) {
    const entry = get(choose(name), layer, slot, additive); if (!entry) return;
    entry.target += Math.max(0, weight); entry.time = time; entry.rate = rate;
  }
  function phaseTime(name) { const c = M.clips[name]; return c ? ((state.phase + (profile.locomotion.phaseOffsets[name] || 0)) % 1) * c.duration : 0; }
  function normalise() {
    const full = [...actions.values()].filter((e) => !e.additive && e.layer === 'full');
    let total = full.reduce((n, e) => n + e.weight, 0);
    if (total > 1) { full.forEach((e) => e.weight /= total); total = 1; }
    for (const layer of ['upper', 'lower']) {
      const entries = [...actions.values()].filter((e) => !e.additive && e.layer === layer);
      const sum = entries.reduce((n, e) => n + e.weight, 0), remaining = 1 - total;
      if (sum > 1e-8) entries.forEach((e) => e.weight *= remaining / sum);
      else { const base = get(idle, layer); base.weight = remaining; base.time = state.clock % base.clip.duration; }
    }
  }
  function update(input = {}, delta = 0) {
    const dt = clamp(number(delta), 0, 0.1), P = { ...input, spd: clamp(number(input.spd)), moveF: number(input.moveF, 1), moveR: number(input.moveR), hit: clamp(number(input.hit)), dead: Math.max(0, number(input.dead)), time: number(input.time, state.clock + dt) };
    const elapsed = clamp(P.time - state.clock, 0, 0.1); state.clock = P.time;
    state.speed = damp(state.speed, P.spd, profile.blend.locomotion, dt);
    const norm = Math.hypot(P.moveF, P.moveR) || 1;
    state.f = damp(state.f, P.moveF / norm, profile.blend.direction, dt); state.r = damp(state.r, P.moveR / norm, profile.blend.direction, dt);
    state.phase = (state.phase + elapsed * profile.locomotion.cadence * Math.max(0.45, state.speed) * (state.speed > 0.01 ? 1 : 0)) % 1;
    for (const entry of actions.values()) entry.target = 0;
    let full = 0, upperAttack = 0, name = null, clipTime = 0;
    const act = P.act;
    if (act) {
      const cursor = number(act.t, number(act.u));
      if (!state.previousAct || state.previousAct.kind !== act.kind || cursor < state.previousAct.cursor - 0.1 || act.id != null && act.id !== state.previousAct.id) { state.slot = 1 - state.slot; state.serial++; }
      state.previousAct = { kind: act.kind, cursor, id: act.id };
    } else state.previousAct = null;
    if (state.previousAir && !P.air && !act && P.dead <= 0) state.landAt = state.clock;
    state.previousAir = !!P.air;
    if (P.dead > 0) { name = choose('Death_A'); full = 1; clipTime = P.dead * 1.1; }
    else if (P.air && !act) { name = choose('Jump_Idle'); full = 1; clipTime = state.clock % M.clips[name].duration; }
    else if (P.stun) { name = choose('Hit_B'); full = 1; clipTime = M.clips[name].duration * (0.35 + Math.sin(state.clock * 5) * 0.05); }
    else if (act) {
      name = choose(resolveActionName(act.kind, M.style, profile)); const D = M.clips[name].duration;
      const pk = (profile.peaks[name] ?? PEAK[name] ?? 0.4) * D;
      let strength = 1, mobile = 0;
      if (Number.isFinite(act.t)) {
        const t = Math.max(0, act.t), cast = Math.max(0.0001, number(act.cast, 0.15)), after = t - cast;
        const lead = Math.min(pk, Math.max(cast, 0.12) * profile.timing.leadSpeed);
        clipTime = t < cast ? pk - lead * (1 - t / cast) : pk + after * profile.timing.followSpeed;
        strength = t < cast ? Math.min(1, 0.55 + t / 0.06) : after < profile.timing.holdAfter ? 1 : Math.max(0, 1 - (after - profile.timing.holdAfter) / profile.timing.fadeAfter);
        if (profile.layers.mobile.includes(act.kind)) mobile = clamp(state.speed / 0.3);
        else if (profile.layers.recovery.includes(act.kind)) mobile = clamp(state.speed / 0.3) * clamp((after - profile.layers.recoveryStart) / profile.layers.recoveryFade);
        state.lastPeak = { clip: name, expected: pk, actual: clipTime, atImpact: Math.abs(after) < 1e-5 };
      } else {
        const u = clamp(number(act.u)), h = Math.max(0.02, number(act.hit, 0.42));
        const linear = ['dash', 'roll', 'leap'].includes(act.kind);
        clipTime = linear ? u * D : u < h ? u / h * pk : pk + (u - h) / Math.max(0.01, 1 - h) * (D - pk);
        strength = linear ? 1 : u < h ? Math.min(1, u / Math.min(h, 0.12) + 0.4) : 1 - clamp((u - h - 0.3) / Math.max(0.05, 0.7 - h));
      }
      if (profile.layers.full.includes(act.kind) || !spine) mobile = 0;
      state.mobile = damp(state.mobile, mobile, profile.blend.mask, dt);
      full = strength * (1 - state.mobile); upperAttack = strength * state.mobile;
    } else if (P.hold) {
      const entry = profile.holds[P.hold] ?? HOLD[P.hold];
      if (entry) {
        name = choose(typeof entry === 'string' ? entry : entry[M.style] || entry._); clipTime = state.clock % M.clips[name].duration;
        const mobile = P.hold !== 'spin' && spine ? clamp(state.speed / 0.3) : 0;
        full = 1 - mobile; upperAttack = mobile;
      }
    } else if (state.clock - state.landAt < 0.18) { name = choose('Jump_Land'); full = 0.65 * (1 - (state.clock - state.landAt) / 0.18); clipTime = state.clock - state.landAt; }
    if (name) {
      want(name, 'full', full, clipTime, P.dead > 0 || P.air || P.stun ? profile.blend.interrupt : profile.blend.attackIn, state.slot);
      if (upperAttack > 0) want(name, 'upper', upperAttack, clipTime, profile.blend.attackIn, state.slot);
    }
    const strength = clamp(full + upperAttack), speed = clamp(state.speed / 0.18), runBlend = clamp((state.speed - 0.35) / 0.35), sum = Math.abs(state.f) + Math.abs(state.r) || 1;
    const dirs = { forward: Math.max(0, state.f) / sum, backward: Math.max(0, -state.f) / sum, right: Math.max(0, state.r) / sum, left: Math.max(0, -state.r) / sum };
    for (const layer of ['upper', 'lower']) {
      const rest = layer === 'upper' ? 1 - strength : 1 - full;
      want(idle, layer, rest * (1 - speed), state.clock % M.clips[idle].duration, profile.blend.locomotion);
      for (const [direction, w] of Object.entries(dirs)) if (w > 0.001 && speed > 0.001) {
        const run = choose(profile.locomotion[direction]);
        if (direction === 'forward') {
          const walk = choose(profile.locomotion.walk);
          want(walk, layer, rest * speed * w * (1 - runBlend), phaseTime(walk), profile.blend.locomotion);
          want(run, layer, rest * speed * w * runBlend, phaseTime(run), profile.blend.locomotion);
        } else want(run, layer, rest * speed * w, phaseTime(run), profile.blend.locomotion);
      }
    }
    if (P.hit > 0 && !P.dead && !P.air && !P.stun && (!act || !Number.isFinite(act.t) || Math.abs(act.t - number(act.cast)) > profile.reaction.protectPeak)) {
      const reaction = choose(profile.reaction.clip); want(reaction, 'upper', P.hit * profile.reaction.strength, (1 - P.hit) * M.clips[reaction].duration, profile.blend.attackIn, 0, true);
    }
    for (const entry of actions.values()) entry.weight = damp(entry.weight, entry.target, entry.target > entry.weight ? entry.rate : profile.blend.attackOut, dt);
    normalise(); M.w = {};
    for (const entry of actions.values()) {
      const w = entry.weight < 0.00001 ? 0 : entry.weight;
      if (!w) { entry.action.stop(); continue; }
      entry.action.enabled = true; entry.action.play(); entry.action.paused = true; entry.action.time = clamp(entry.time, 0, Math.max(0, entry.clip.duration - 0.00001)); entry.action.setEffectiveWeight(w);
      M.w[entry.name] = Math.max(M.w[entry.name] || 0, w);
    }
    M.mixer.update(0);
  }
  function inspect() {
    const coverage = {};
    for (const entry of actions.values()) if (!entry.additive && entry.weight > 1e-6) for (const track of entry.clip.tracks) if (bones.has(nodeOf(track))) coverage[track.name] = (coverage[track.name] || 0) + entry.weight;
    const values = Object.values(coverage);
    return { actions: [...actions.values()].filter((e) => e.weight > 0.001).map((e) => ({ name: e.name, layer: e.layer, weight: e.weight, time: e.action.time, additive: e.additive })), phase: state.phase, serial: state.serial, peak: state.lastPeak, upperBones: [...upper].filter((n) => bones.has(n)), coverageMin: Math.min(...values), coverageMax: Math.max(...values), missingClips: [...missing] };
  }
  return { update, inspect, profile };
}
