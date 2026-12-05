// Test-only snapshot of the original animation engine. Never imported by the game.
import {ACT,PEAK,HOLD} from '../animation-profiles.js';
const actName=(kind,style)=>{const m=ACT[kind]||ACT.cast;return m[style]||m._||m['1h']||'Spellcast_Shoot';};
function action(M, name) {
  let a = M.acts[name];
  if (!a) { const c = M.clips[name]; if (!c) return null; a = M.mixer.clipAction(c); M.acts[name] = a; M.w[name] = 0; }
  return a;
}

// P: spd, moveF, moveR, act{kind,u,hit}, hold, air, stun, dead(초), hit, time
const clamp01 = (v) => Math.max(0, Math.min(1, v));
export function animateLegacy(M, P, dt) {
  const want = {}, manual = {};
  if (P.dead > 0) { want.Death_A = 1; manual.Death_A = Math.min(P.dead * 1.1, (M.clips.Death_A?.duration ?? 1) - 0.01); }
  else if (P.air) { want.Jump_Idle = 1; }
  else if (P.stun) { want.Hit_B = 1; manual.Hit_B = (M.clips.Hit_B?.duration ?? 1) * (0.35 + Math.sin(P.time * 5) * 0.05); }
  else {
    let wAct = 0;
    if (P.act) {
      const name = actName(P.act.kind, M.style), clip = M.clips[name];
      if (clip && P.act.t != null) {
        // 시전 타임라인(초): 발동 순간에 클립의 정점, 이후는 자연 속도로 이어지다 사라진다
        const D = clip.duration, pk = (PEAK[name] ?? 0.4) * D, t = P.act.t, c = Math.max(0.0001, P.act.cast);
        const lead = Math.min(pk, Math.max(c, 0.12) * 1.6);
        const ct = t < c ? pk - lead * (1 - t / c) : pk + (t - c) * 1.15;
        const after = t - c;
        wAct = t < c ? Math.min(1, 0.55 + t / 0.06) : after < 0.32 ? 1 : Math.max(0, 1 - (after - 0.32) / 0.3);
        if (P.spd > 0.3 && after > 0.15) wAct *= Math.max(0, 1 - (after - 0.15) / 0.15);
        want[name] = wAct; manual[name] = clamp01(ct / D) * (D - 0.01);
      } else if (clip) {
        const D = clip.duration, u = P.act.u, h = Math.max(0.02, P.act.hit), linear = ['dash', 'roll', 'leap'].includes(P.act.kind);
        const ease = (t) => t * t * (3 - 2 * t);
        wAct = linear ? 1 : (u < h ? Math.min(1, u / Math.min(h, 0.12) + 0.4) : 1 - ease(Math.max(0, (u - h - 0.3) / Math.max(0.05, 0.7 - h))));
        want[name] = wAct;
        manual[name] = Math.min(D - 0.01, linear ? u * D : (u < h ? (u / h) * 0.42 * D : 0.42 * D + (u - h) / (1 - h) * 0.58 * D));
      }
    } else if (P.hold) {
      const h = HOLD[P.hold], name = typeof h === 'string' ? h : (h[M.style] || h._);
      if (M.clips[name]) { want[name] = 1; wAct = 1; }
    }
    const rest = 1 - wAct;
    if (rest > 0.001) {
      const s = Math.min(1, P.spd * 1.4);
      let run = 'Running_A';
      if (s > 0.1) {
        const f = P.moveF, r = P.moveR;
        if (f < -0.5 && Math.abs(f) > Math.abs(r)) run = 'Walking_Backwards';
        else if (Math.abs(r) > Math.abs(f) * 1.2) run = r > 0 ? 'Running_Strafe_Right' : 'Running_Strafe_Left';
      }
      want[run] = (want[run] || 0) + rest * s;
      want[M.idle] = (want[M.idle] || 0) + rest * (1 - s);
      if (action(M, run)) action(M, run).timeScale = run === 'Walking_Backwards' ? 1.4 : Math.max(0.7, P.spd * 1.05);
      if (P.hit > 0.55 && !P.act) { want.Hit_A = P.hit * 0.7; manual.Hit_A = (1 - P.hit) * (M.clips.Hit_A?.duration ?? 0.6); }
    }
  }
  const k = 1 - Math.exp(-dt * 16);
  for (const name of new Set([...Object.keys(M.w), ...Object.keys(want)])) {
    const a = action(M, name); if (!a) continue;
    const target = want[name] || 0, sharp = name in manual && target > 0;
    let w = M.w[name] ?? 0; w += (target - w) * (sharp ? Math.min(1, k * 2.2) : k);
    if (target === 0 && w < 0.01) { w = 0; if (a.isRunning()) a.stop(); M.w[name] = 0; continue; }
    M.w[name] = w;
    if (!a.isRunning()) { a.reset(); a.play(); }
    a.setEffectiveWeight(w);
    if (name in manual) { a.paused = true; a.time = manual[name]; } else a.paused = false;
  }
  M.mixer.update(dt);
}

