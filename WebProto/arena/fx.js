// ProjectN combat art. Procedural geometry only; no downloaded/generated textures.
// This module reads simulation objects and owns only its scene graph and visual clock.
import * as THREE from 'three';

export const PROJECTILE_LOOKS = ['bolt', 'arrow', 'orb', 'orbBig', 'chain', 'beam', 'bomb', 'disc', 'tornado', 'spark', 'soul', 'heal', 'ice', 'rock'];
export const ZONE_LOOKS = ['fire', 'ice', 'smoke', 'dome', 'vortex', 'heal', 'totem', 'rain', 'haze', 'none', 'default'];
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const COLORS = { bolt: 0xffd789, arrow: 0xe3f6bd, chain: 0xc9d7e4, beam: 0xffebaf, bomb: 0xff913e, disc: 0xffd374, tornado: 0xffacd7, spark: 0x6ae6ff, soul: 0x70ffc0, heal: 0x9bffb2, ice: 0xafeaff, rock: 0xb29d7e };
const ZCOL = { fire: 0xff793e, ice: 0xa1deff, smoke: 0x747084, dome: 0x83daff, vortex: 0xa08aff, heal: 0x97ffb1, totem: 0x97ffb1, rain: 0xe2edb7, haze: 0x8bf2e9 };

// Skill chooses the ID. Visuals never infer a skill from damage, team or stance.
export const HIT_FX_FAMILIES = Object.freeze(['cut', 'pierce', 'impact', 'chain', 'blast', 'fire', 'frost', 'electric', 'gravity', 'soul', 'arcane', 'stone', 'wind']);
const HIT_COLORS = { cut: 0xffe7bd, pierce: 0xffd789, impact: 0xe7c49b, chain: 0xc9d7e4, blast: 0xff913e, fire: 0xff793e, frost: 0xafeaff, electric: 0x6ae6ff, gravity: 0xb59aff, soul: 0x70ffc0, arcane: 0xcbb6ff, stone: 0xbba084, wind: 0xffacd7 };
const HIT_ASSIGNMENTS = {
  hunter: { basic: 'pierce', q: 'chain', f: 'arcane', r: 'pierce' },
  vanguard: { basic: 'cut', q: 'impact', e: 'impact', r: 'impact' },
  breaker: { basic: 'cut', q: 'cut', e: 'impact', f: 'cut', r: 'impact' },
  warden: { basic: 'arcane', f: 'arcane' },
  archer: { basic: 'pierce', q: 'pierce', e: 'pierce', f: 'chain', r: 'pierce' },
  shade: { basic: 'cut', e: 'cut', r: 'cut' },
  gunner: { basic: 'blast', q: 'blast', e: 'blast', f: 'blast', r: 'blast' },
  binder: { basic: 'chain', q: 'chain', e: 'chain', r: 'chain' },
  colossus: { basic: 'impact', e: 'impact', f: 'impact', r: 'impact' },
  dancer: { basic: 'cut', q: 'cut', f: 'wind', r: 'wind' },
  gravitist: { basic: 'gravity', q: 'gravity', e: 'gravity', f: 'gravity', r: 'gravity' },
  engineer: { basic: 'impact', q: 'electric', f: 'electric', mech: 'impact' },
  elementalist: { basic: 'arcane', 'q.fire': 'fire', 'q.ice': 'frost', 'e.fire': 'fire', 'e.ice': 'frost', 'r.fire': 'fire', 'r.ice': 'frost' },
  reaper: { basic: 'cut', q: 'cut', e: 'soul', r: 'soul' },
  shieldbearer: { basic: 'cut', q: 'impact', e: 'impact', r: 'impact' },
  healer: { basic: 'arcane', q: 'arcane' },
  bomber: { basic: 'blast', q: 'blast', e: 'blast', f: 'blast', r: 'blast' },
  lancer: { basic: 'pierce', q: 'pierce', f: 'wind', r: 'pierce' },
  illusionist: { basic: 'arcane', f: 'arcane' },
  geomancer: { basic: 'stone', q: 'stone', e: 'stone', f: 'stone' },
};
export const HIT_FX_PROFILES = Object.freeze(Object.fromEntries(Object.entries(HIT_ASSIGNMENTS).flatMap(([character, slots]) => Object.entries(slots).map(([slot, family]) => {
  const id = character + '.' + slot;
  const variant = family === 'cut' && ['shade', 'dancer'].includes(character) ? 'paired' : family === 'pierce' && (character === 'lancer' || id === 'hunter.r') ? 'long' : 'standard';
  const col = character === 'healer' ? 0x9bffb2 : character === 'warden' ? 0x83caff : character === 'illusionist' ? 0x8bf2e9 : HIT_COLORS[family];
  return [id, Object.freeze({ id, family, variant, col, duration: 0.16, radius: 0.45, particles: ['blast', 'stone', 'fire'].includes(family) ? 9 : 6 })];
}))));

export function createFx(scene, { particleLimit = 384, seed = 0x4e465831, isHiddenFrom = (u, viewer) => (u.st.stealth > 0 || u.st.burrow > 0) && viewer && u.team !== viewer.team && Math.hypot(u.x - viewer.x, u.z - viewer.z) > 3 } = {}) {
  const root = new THREE.Group(); root.name = 'ProjectN FX'; scene.add(root);
  let clock = 0, randomState = seed >>> 0 || 1, quality = 1, observer = null, viewCamera = null;
  const random = (a = 0, b = 1) => { randomState ^= randomState << 13; randomState ^= randomState >>> 17; randomState ^= randomState << 5; return a + (randomState >>> 0) / 4294967296 * (b - a); };
  const geo = {
    sphere: new THREE.SphereGeometry(1, 16, 10), crystal: new THREE.OctahedronGeometry(1),
    box: new THREE.BoxGeometry(1, 1, 1), cone: new THREE.ConeGeometry(1, 1, 8),
    cylinder: new THREE.CylinderGeometry(1, 1, 1, 10), torus: new THREE.TorusGeometry(1, 0.045, 5, 40),
    ring: new THREE.RingGeometry(0.975, 1, 64), disc: new THREE.CircleGeometry(1, 48),
    dome: new THREE.SphereGeometry(1, 32, 16, 0, TAU, 0, Math.PI / 2),
  };
  const arcCache = new Map(), materialCache = new Map(), tracked = new Map(), transient = [];
  const scratch = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const capacity = clamp(Math.floor(particleLimit), 64, 768);
  const particles = Array.from({ length: capacity }, () => ({ life: 0, priority: 0 }));
  const positions = new Float32Array(capacity * 3), colors = new Float32Array(capacity * 3), sizes = new Float32Array(capacity), alphas = new Float32Array(capacity);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  pg.setAttribute('tint', new THREE.BufferAttribute(colors, 3).setUsage(THREE.DynamicDrawUsage));
  pg.setAttribute('size', new THREE.BufferAttribute(sizes, 1).setUsage(THREE.DynamicDrawUsage));
  pg.setAttribute('alpha', new THREE.BufferAttribute(alphas, 1).setUsage(THREE.DynamicDrawUsage));
  const pm = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { pixelScale: { value: 700 } },
    vertexShader: `attribute vec3 tint; attribute float size; attribute float alpha;
      varying vec3 vTint; varying float vAlpha; uniform float pixelScale;
      void main(){vTint=tint;vAlpha=alpha;vec4 p=modelViewMatrix*vec4(position,1.);
      gl_PointSize=clamp(size*pixelScale/max(0.1,-p.z),0.,100.);gl_Position=projectionMatrix*p;}`,
    fragmentShader: `varying vec3 vTint; varying float vAlpha;
      void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;
      float soft=pow(1.-r,2.);float core=pow(1.-r,12.);
      gl_FragColor=vec4(mix(vTint,vec3(1.),core*.65),soft*vAlpha);}`,
  });
  const points = new THREE.Points(pg, pm); points.frustumCulled = false; points.renderOrder = 4; root.add(points);
  let dropped = 0, peak = 0, cursor = 0;
  const events = { damage: 0, absorbed: 0, blocked: 0, area: 0, beam: 0, ends: {} };
  const hitFxEvents = { calls: 0, known: 0, fallback: 0, invalidPosition: 0 };
  let lastHitFx = null;

  function material(col, opacity = 1, additive = false) {
    return new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
  }
  function mesh(g, shape, col, opacity = 1, additive = false, shared = false) {
    let mat;
    if (shared) { const key = `${col}:${opacity}:${additive}`; mat = materialCache.get(key); if (!mat) { mat = material(col, opacity, additive); mat.userData.fxShared = true; materialCache.set(key, mat); } }
    else mat = material(col, opacity, additive);
    const m = new THREE.Mesh(typeof shape === 'string' ? geo[shape] : shape, mat); g.add(m); return m;
  }
  function rim(g, shape, col, opacity) {
    const m = new THREE.Mesh(geo[shape], new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
      uniforms: { tint: { value: new THREE.Color(col) }, opacity: { value: opacity }, time: { value: 0 } },
      vertexShader: `varying vec3 n;varying vec3 v;varying vec3 local;
        void main(){local=position;n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}`,
      fragmentShader: `uniform vec3 tint;uniform float opacity;uniform float time;varying vec3 n;varying vec3 v;varying vec3 local;
        void main(){float edge=pow(1.-abs(dot(normalize(n),normalize(v))),2.5);
        float grid=pow(.5+.5*sin(local.y*35.-time*2.),18.);
        gl_FragColor=vec4(tint,opacity*(.035+.85*edge+.16*grid));}`,
    })); g.add(m); return m;
  }
  function ground(g, r, col, opacity = 0.65) {
    const m = mesh(g, 'ring', col, opacity); m.rotation.x = -Math.PI / 2; m.scale.setScalar(r); return m;
  }
  function flame(g, col, phase) {
    const m = new THREE.Mesh(geo.cone, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending,
      uniforms: { tint: { value: new THREE.Color(col) }, time: { value: phase } },
      vertexShader: `varying vec3 p;uniform float time;void main(){p=position;vec3 q=position;
        q.x+=sin(position.y*5.+time*4.)*.12*(position.y+.5);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);}`,
      fragmentShader: `varying vec3 p;uniform vec3 tint;uniform float time;
        void main(){float h=p.y+.5;float n=.65+.35*sin(p.x*18.+time*6.+h*12.);
        vec3 c=mix(vec3(1.,.82,.3),tint,smoothstep(.05,.65,h));
        float fade=smoothstep(0.,.16,h)*(1.-smoothstep(.65,1.,h));gl_FragColor=vec4(c,fade*n*.7);}`,
    })); g.add(m); return m;
  }
  function cross(g, col, size = 0.22) {
    const x = new THREE.Group(); g.add(x);
    mesh(x, 'box', col, 0.95).scale.set(size, size * 3, size * 0.5);
    mesh(x, 'box', col, 0.95).scale.set(size * 3, size, size * 0.5); return x;
  }
  function arc(inner, angle) {
    const key = inner + ':' + angle;
    if (!arcCache.has(key)) arcCache.set(key, new THREE.RingGeometry(inner, 1, 40, 1, -Math.PI / 2 - angle / 2, angle));
    return arcCache.get(key);
  }
  function destroy(g) { g.removeFromParent(); g.traverse((m) => { if (m.material) for (const mat of Array.isArray(m.material) ? m.material : [m.material]) if (!mat.userData.fxShared) mat.dispose(); }); }
  function hideOriginal(h, original) {
    if (!original) return;
    if (!h.originals.some((o) => o.object === original)) h.originals.push({ object: original, visible: original.visible });
    original.visible = false;
  }
  function removeHandle(h) { for (const o of h.originals) o.object.visible = o.visible; destroy(h.g); }
  function track(key, kind, build) {
    let h = tracked.get(key);
    if (!h) { const g = new THREE.Group(); root.add(g); h = { g, kind, key, originals: [], seen: true, age: 0, emit: 0 }; tracked.set(key, h); build(h); }
    h.seen = true; return h;
  }
  function particle(x, y, z, col, vx, vy, vz, size, life, priority = 0, gravity = 0) {
    let slot = -1;
    for (let j = 0; j < capacity; j++) { const i = (cursor + j) % capacity; if (particles[i].life <= 0) { slot = i; break; } }
    if (slot < 0 && priority > 0) {
      let lowest = priority;
      for (let j = 0; j < capacity; j++) if (particles[j].priority < lowest) { lowest = particles[j].priority; slot = j; if (!lowest) break; }
    }
    if (slot < 0) { dropped++; return; }
    cursor = (slot + 1) % capacity;
    const p = particles[slot]; Object.assign(p, { x, y, z, vx, vy, vz, size, life, dur: life, priority, gravity });
    const c = new THREE.Color(col); colors[slot * 3] = c.r; colors[slot * 3 + 1] = c.g; colors[slot * 3 + 2] = c.b;
  }
  function spray(x, y, z, col, n, speed, priority = 0, radius = Infinity) {
    for (let i = 0; i < Math.ceil(n * quality); i++) {
      const a = random(0, TAU), vy = random(0.4, speed), dur = random(0.16, 0.38);
      const v = Math.min(random(speed * 0.25, speed), radius / dur);
      particle(x, y, z, col, Math.sin(a) * v, vy, Math.cos(a) * v, random(0.1, 0.24), dur, priority, 9);
    }
  }
  function effect(x, y, z, dur, build, animate, priority = 0) {
    // Preserve fresh combat signals by evicting the oldest lowest-priority decoration.
    if (transient.length >= 80) {
      let victim = -1, lowest = priority;
      for (let i = 0; i < transient.length; i++) if (transient[i].priority <= lowest && (victim < 0 || transient[i].priority < lowest)) { victim = i; lowest = transient[i].priority; }
      if (victim < 0) { dropped++; return; }
      destroy(transient[victim].g); transient.splice(victim, 1); dropped++;
    }
    const g = new THREE.Group(); g.position.set(x, y, z); root.add(g); build(g);
    animate(g, 0); transient.push({ g, t: 0, dur, animate, priority });
  }

  function buildProjectile(h, p) {
    const op = p.op, look = op.look || 'bolt', col = COLORS[look] ?? p.owner?.kit?.col?.glow ?? 0xbba4ff;
    const r = Math.max(0.08, op.r || 0.4), g = h.g; h.col = col; h.look = look; h.r = r;
    hideOriginal(h, p.mesh);
    const core = (shape, sx, sy, sz, c = col, opacity = 1) => { const m = mesh(g, shape, c, opacity, false, true); m.scale.set(sx, sy, sz); return m; };
    if (['arrow', 'bolt', 'beam', 'ice'].includes(look)) {
      const length = look === 'beam' ? 2.4 : look === 'ice' ? 0.9 : 0.85;
      core(look === 'ice' ? 'crystal' : 'cylinder', r * 0.2, look === 'ice' ? r * 0.25 : length, look === 'ice' ? length : r * 0.2, look === 'ice' ? col : 0xfff6dc).rotation.x = look === 'ice' ? 0 : Math.PI / 2;
      const tip = core('cone', r * 0.6, r * 1.2, r * 0.6); tip.rotation.x = Math.PI / 2; tip.position.z = length * 0.55;
      if (look === 'arrow') for (const a of [-0.8, 0.8]) { const f = core('box', r * 0.9, 0.035, r * 0.65, 0xd9e8bc); f.position.z = -0.32; f.rotation.z = a; }
      if (look === 'beam') core('sphere', r * 0.55, r * 0.55, length * 0.65, col, 0.24);
    } else if (look === 'bomb' || look === 'rock') {
      const m = core(look === 'rock' ? 'crystal' : 'sphere', r * 0.78, r * 0.78, r * 0.78, look === 'rock' ? 0x887665 : 0x302c2a);
      m.material = new THREE.MeshStandardMaterial({ color: look === 'rock' ? 0x8a7a66 : 0x363c44, roughness: 0.6, metalness: look === 'bomb' ? 0.55 : 0, flatShading: true });
      const band = core('torus', r * 0.8, r * 0.8, r * 0.8, 0xd2ac71); band.rotation.y = Math.PI / 2;
      if (look === 'bomb') { core('cylinder', 0.04, r * 0.5, 0.04, 0xb6a375).position.y = r * 0.85; core('sphere', 0.065, 0.065, 0.065, 0xffe6b0).position.y = r * 1.05; }
    } else if (look === 'disc') {
      core('cylinder', r * 0.88, 0.1, r * 0.88, 0xb0becb);
      core('torus', r * 0.88, r * 0.88, r * 0.88).rotation.x = Math.PI / 2;
      core('crystal', r * 0.3, 0.15, r * 0.3, 0xffefbb);
    } else if (look === 'chain') {
      const hook = core('torus', r * 0.65, r * 0.65, r * 0.65, 0xd9e2e6); hook.rotation.y = 0.6;
      const barb = core('cone', r * 0.25, r * 0.9, r * 0.25); barb.rotation.x = Math.PI / 2; barb.position.z = r * 0.5;
    } else if (look === 'tornado') {
      for (let i = 0; i < 4; i++) {
        const m = mesh(g, arc(0.91, Math.PI * 1.5), col, 0.6 - i * 0.07, true);
        m.rotation.x = -Math.PI / 2; m.position.y = -0.7 + i * 0.48; m.scale.setScalar(r * (0.32 + i * 0.18));
      }
    } else if (look === 'spark') {
      for (let i = 0; i < 5; i++) { const m = core('box', 0.055, 0.055, r * 0.8, i % 2 ? col : 0xe1ffff); m.position.set((i % 2 - 0.5) * r * 0.55, 0, (i - 2) * r * 0.48); m.rotation.y = i % 2 ? -0.7 : 0.7; }
    } else {
      core(look === 'soul' ? 'crystal' : 'sphere', r * 0.53, r * 0.53, r * 0.53, 0xeaffff);
      core('sphere', r * 0.8, r * 0.8, r * 0.8, col, 0.18);
      for (let i = 0; i < 2; i++) { const o = core('torus', r * 0.86, r * 0.86, r * 0.86, col, 0.65); o.rotation.set(0.75 + i, 0.4 + i * 0.8, i); }
      if (look === 'heal') cross(g, col, r * 0.26).position.z = r * 0.7;
    }
    if (!['bomb', 'rock', 'disc', 'chain', 'tornado'].includes(look)) {
      h.trails = [];
      const length = Math.min(4, (op.speed || 20) * 0.065);
      for (let i = 0; i < 2; i++) {
        const m = mesh(g, 'cone', i ? 0xfff4dd : col, i ? 0.38 : 0.17, true, true);
        m.scale.set(r * (i ? 0.14 : 0.42), length * (i ? 0.7 : 1), r * (i ? 0.14 : 0.42));
        m.rotation.x = -Math.PI / 2; m.position.z = -m.scale.y * 0.5; h.trails.push(m);
      }
    }
  }

  function buildZone(h, z, player) {
    const look = z.op.look || 'default', r = z.r, col = ZCOL[look] ?? z.owner?.kit?.col?.glow ?? 0x80caff;
    h.col = col; h.look = look; h.r = r;
    // Keep the original smoke opacity/occlusion. Its extra wisps are decorative only.
    if (look !== 'smoke') hideOriginal(h, z.g);
    const g = h.g;
    ground(g, r, z.team === (player?.team ?? 0) ? 0x3aa0ff : 0xff4a3a, 0.8);
    ground(g, r * 0.94, col, 0.55);
    const fill = mesh(g, 'disc', look === 'smoke' ? 0x2a2633 : col, look === 'smoke' && !z.g ? 0.55 : 0.07); fill.rotation.x = -Math.PI / 2; fill.scale.setScalar(r * 0.97); fill.position.y = -0.01;
    if (look === 'smoke' && !z.g) for (let i = 0; i < 9; i++) { const m = mesh(g, 'sphere', 0x3a3644, 0.45); const a = i / 9 * TAU; m.position.set(Math.sin(a) * r * 0.45, 0.8 + i % 3 * 0.4, Math.cos(a) * r * 0.45); m.scale.setScalar(Math.min(r * 0.44, 1.5)); }
    if (look === 'dome') { const d = rim(g, 'dome', col, 0.55); d.scale.setScalar(r); h.shell = d; }
    if (look === 'vortex' || look === 'haze' || look === 'default') {
      h.rotor = new THREE.Group(); g.add(h.rotor);
      for (let i = 0; i < 3; i++) { const m = mesh(h.rotor, arc(0.94, Math.PI * 1.35), col, 0.42 - i * 0.08, true); m.rotation.set(-Math.PI / 2, 0, i * 2.1); m.scale.setScalar(r * (0.3 + i * 0.22)); m.position.y = 0.06 + i * 0.12; }
    }
    h.details = [];
    const count = look === 'rain' ? 14 : look === 'smoke' ? 6 : 9;
    for (let i = 0; i < count; i++) {
      const a = i / count * TAU, rr = r * (0.25 + (i * 0.618 % 0.65));
      let m;
      if (look === 'heal' || look === 'totem') m = cross(g, col, Math.min(0.16, r * 0.03));
      else if (look === 'fire') { m = flame(g, col, i); m.scale.set(0.28, 0.8 + i % 3 * 0.2, 0.28); }
      else if (look === 'ice') { m = mesh(g, 'crystal', col, 0.6); m.scale.set(0.18, 0.45, 0.18); }
      else if (look === 'rain') { m = mesh(g, 'cylinder', col, 0.6); m.scale.set(0.018, 0.85, 0.018); m.rotation.z = -0.12; }
      else if (look === 'smoke') { m = rim(g, 'sphere', col, 0.22); m.scale.setScalar(Math.min(1.2, r * 0.18)); }
      else { m = mesh(g, 'crystal', col, 0.6); m.scale.setScalar(0.075); }
      m.position.set(Math.sin(a) * rr, 0.15, Math.cos(a) * rr); h.details.push({ m, a, rr, i });
    }
    if (look === 'totem') {
      const body = mesh(g, 'cylinder', 0x6c523c); body.scale.set(0.25, 2.2, 0.25); body.position.y = 1.1;
      const gem = mesh(g, 'crystal', col); gem.scale.set(0.3, 0.45, 0.3); gem.position.y = 2.5;
      cross(g, 0xe5ffcc, 0.19).position.set(0, 1.9, 0.29);
    }
  }

  function warning(h, a) {
    const { op } = a, g = h.g, col = a.decal?.o?.col ?? 0xff4a3a;
    h.col = col; h.progress = [];
    const n = op.shape === 'line' ? 6 : 16;
    for (let i = 0; i < n; i++) {
      const m = mesh(g, 'box', col, 0.3); m.scale.set(0.08, 0.025, 0.18);
      if (op.shape === 'line') m.position.set((i % 2 ? 1 : -1) * (op.w * 0.5 - 0.08), 0, (Math.floor(i / 2) + 0.5) / 3 * op.len);
      else { const angle = op.shape === 'cone' ? (i / (n - 1) - 0.5) * op.ang * Math.PI / 180 : i / n * TAU; m.position.set(Math.sin(angle) * op.r * 0.95, 0, Math.cos(angle) * op.r * 0.95); m.rotation.y = angle; }
      h.progress.push(m);
    }
  }

  function unitStatus(h, u) {
    const g = h.g; h.parts = {};
    const shield = rim(g, 'sphere', 0x9fe0ff, 0.65); shield.scale.set(0.86, 1.15, 0.86); shield.position.y = 1.1; h.parts.shield = shield;
    const block = new THREE.Group(); block.position.y = 1.1; g.add(block); h.parts.block = block;
    const guard = rim(block, 'dome', 0xffdf8c, 0.65); guard.rotation.x = Math.PI / 2; guard.scale.set(0.95, 0.35, 1.05);
    const guardEdge = mesh(block, 'torus', 0xffe3a1, 0.65, true); guardEdge.scale.set(0.95, 1.05, 0.95); guardEdge.position.z = 0.04;
    const stun = new THREE.Group(); stun.position.y = 2.45; g.add(stun); h.parts.stun = stun;
    for (let i = 0; i < 3; i++) { const star = mesh(stun, 'crystal', 0xffdc77); star.scale.set(0.1, 0.17, 0.1); star.position.set(Math.sin(i * TAU / 3) * 0.43, 0, Math.cos(i * TAU / 3) * 0.43); }
    const rootRing = new THREE.Group(); rootRing.position.y = 0.07; g.add(rootRing); ground(rootRing, 0.7, 0xc3acff, 0.7); h.parts.root = rootRing;
    for (let i = 0; i < 4; i++) { const t = mesh(rootRing, 'cylinder', 0xc3acff, 0.65); t.scale.set(0.022, 0.7, 0.022); t.rotation.set(0.7, i * Math.PI / 2, 0.4); t.position.set(Math.sin(i * Math.PI / 2) * 0.32, 0.25, Math.cos(i * Math.PI / 2) * 0.32); }
    const mark = mesh(g, 'crystal', 0xff8868); mark.position.y = 2.8; mark.scale.set(0.14, 0.25, 0.14); h.parts.mark = mark;
    const charge = new THREE.Group(); charge.position.set(0, 1.35, 0.75); g.add(charge); h.parts.charge = charge;
    for (let i = 0; i < 2; i++) { const ring = mesh(charge, 'torus', u.kit.col?.glow ?? 0xffdc99, 0.7); ring.scale.setScalar(0.22 + i * 0.1); ring.rotation.y = i * 0.8; }
  }

  function update(G, dt = 0) {
    observer = G.player;
    for (const h of tracked.values()) h.seen = false;
    for (const p of G.projs || []) {
      if (p.dead) continue;
      const h = track(p, 'projectile', (h) => buildProjectile(h, p));
      h.g.position.set(p.x, p.y, p.z); h.g.rotation.y = Math.atan2(p.dx, p.dz);
      if (h.look === 'tornado') for (let i = 0; i < h.g.children.length; i++) h.g.children[i].rotation.z = clock * (5 + i * 0.8) + i * 1.9;
      else if (h.look === 'disc') h.g.rotation.y += clock * 18;
      else if (['orb', 'orbBig', 'soul', 'heal'].includes(h.look)) for (let i = 2; i < Math.min(4, h.g.children.length); i++) h.g.children[i].rotation.z = clock * (i % 2 ? -3 : 3);
    }
    for (const z of G.zones || []) {
      if (z.dead || z.op.look === 'none') continue;
      const h = track(z, 'zone', (h) => buildZone(h, z, G.player));
      h.g.position.set(z.x, 0.09, z.z);
      const life = clamp((z.dur - z.t) / 0.3, 0, 1); // Boundary remains full-sized until it actually expires.
      if (h.rotor) h.rotor.rotation.y = clock * (h.look === 'vortex' ? -2.3 : 0.8);
      if (h.shell) { h.shell.material.uniforms.time.value = clock; h.shell.material.uniforms.opacity.value = 0.55 * life; }
      for (const d of h.details) {
        const phase = (clock * (h.look === 'rain' ? 1.8 : 0.45) + d.i * 0.618) % 1;
        if (h.look === 'rain') d.m.position.y = 0.3 + (1 - phase) * 6;
        else if (h.look === 'heal' || h.look === 'totem') { d.m.position.y = 0.2 + phase * 2.3; d.m.rotation.y = -clock * 0.6; }
        else if (h.look === 'fire') { d.m.position.y = 0.35 + phase * 0.45; d.m.scale.y = 0.55 + Math.sin(phase * Math.PI) * 1.1; d.m.material.uniforms.time.value = clock + d.i; }
        else if (h.look === 'ice') { d.m.position.y = 0.25 + Math.sin(clock + d.i) * 0.1; d.m.rotation.y = d.a; }
        else if (h.look === 'smoke') { d.m.position.y = 0.7 + Math.sin(clock * 0.7 + d.i) * 0.2; d.m.material.uniforms.time.value = clock; }
        else { const r = h.look === 'vortex' ? d.rr * (1 - phase) : d.rr; d.m.position.set(Math.sin(d.a + clock) * r, 0.25 + phase, Math.cos(d.a + clock) * r); }
      }
    }
    for (const a of G.areas || []) {
      if (a.dead || !a.decal) continue;
      const h = track(a, 'warning', (h) => warning(h, a));
      h.g.position.set(a.x, 0.095, a.z); h.g.rotation.y = Math.atan2(a.dx, a.dz);
      const k = clamp(a.t / a.delay, 0, 1);
      for (let i = 0; i < h.progress.length; i++) h.progress[i].material.opacity = i / h.progress.length <= k ? 0.95 : 0.24;
    }
    for (const u of G.units || []) {
      const hidden = isHiddenFrom(u, G.player);
      if (!u.alive || u.gone || hidden || u.st.burrow > 0) continue;
      const active = u.shields?.length || u.st.block > 0 || u.st.counter > 0 || u.st.stun > 0 || u.st.root > 0 || u.st.mark > 0 || u.charge || u.dash || u.leap || u.st.ghost > 0;
      if (!active) continue;
      const h = track(u, 'unit', (h) => unitStatus(h, u)), s = u.scaleNow ?? u.scale ?? 1, b = h.parts;
      h.g.position.set(u.x, u.y || 0, u.z); h.g.rotation.y = u.yaw; h.g.scale.setScalar(s);
      b.shield.visible = !!u.shields?.length || (u.st.block > 0 && u.st.blockKind === 'all'); b.shield.material.uniforms.time.value = clock;
      b.block.visible = u.st.block > 0 && u.st.blockKind === 'front' || u.st.counter > 0;
      b.stun.visible = u.st.stun > 0; b.stun.rotation.y = clock * 2.8;
      b.root.visible = u.st.root > 0; b.root.rotation.z = clock * 0.5;
      b.mark.visible = u.st.mark > 0; b.mark.position.y = 2.8 + Math.sin(clock * 3) * 0.08;
      b.charge.visible = !!u.charge;
      if (u.charge) { const k = clamp(u.charge.t / u.charge.spec.charge, 0, 1); b.charge.scale.setScalar(0.6 + k * 0.7); b.charge.rotation.z = clock * 5; }
    }
    for (const [key, h] of tracked) if (!h.seen) { removeHandle(h); tracked.delete(key); }
    flushParticles();
  }

  function step(dt) {
    clock += dt;
    for (const h of tracked.values()) {
      h.age += dt; h.emit -= dt;
      if (h.emit > 0) continue;
      h.emit = 0.035 / quality;
      if (h.kind === 'projectile') {
        const p = h.key; if (p.dead) continue;
        const r = h.r, look = h.look, swirl = clock * 13;
        const isBomb = look === 'bomb';
        particle(p.x + (isBomb ? 0 : Math.cos(swirl) * r * 0.2), p.y + (isBomb ? r : Math.sin(swirl) * r * 0.2), p.z, h.col,
          -p.dx * 1.5, isBomb ? 1.3 : 0.15, -p.dz * 1.5, isBomb ? 0.1 : Math.min(0.32, r * 0.5), 0.18, 0);
      } else if (h.kind === 'unit') {
        const u = h.key;
        if (!u.alive || (!u.dash && !u.leap && !(u.st.ghost > 0))) continue;
        if (u.st.burrow > 0 || isHiddenFrom(u, observer)) continue;
        particle(u.x + random(-0.25, 0.25), (u.y || 0) + random(0.2, 1.3), u.z + random(-0.25, 0.25), u.kit.col?.glow ?? 0xbbeaff, 0, 0.2, 0, 0.16, 0.17, 0);
      }
    }
    for (const p of particles) if (p.life > 0) { p.life -= dt; p.vy -= p.gravity * dt; p.x += p.vx * dt; p.y = Math.max(0.07, p.y + p.vy * dt); p.z += p.vz * dt; }
    for (let i = transient.length - 1; i >= 0; i--) { const f = transient[i]; f.t += dt; if (f.t >= f.dur) { destroy(f.g); transient.splice(i, 1); } else f.animate(f.g, f.t / f.dur); }
  }

  function flushParticles() {
    let active = 0;
    for (let i = 0; i < capacity; i++) { const p = particles[i], a = Math.max(0, p.life / (p.dur || 1)); positions[i * 3] = p.x || 0; positions[i * 3 + 1] = p.y || 0; positions[i * 3 + 2] = p.z || 0; sizes[i] = p.life > 0 ? p.size * (0.4 + a * 0.6) : 0; alphas[i] = a * 0.85; if (p.life > 0) active++; }
    peak = Math.max(peak, active);
    for (const key of ['position', 'tint', 'size', 'alpha']) pg.attributes[key].needsUpdate = true;
  }

  function commonHitAt(pos, amount, col = 0xffdc99, big = false, from, { absorbed = false, blocked = false } = {}, visualOffset = null) {
    if (!(amount > 0)) return;
    events[absorbed ? 'absorbed' : blocked ? 'blocked' : 'damage']++;
    const { x, y, z } = pos;
    const px = x + (visualOffset?.x || 0), py = y + (visualOffset?.y || 0), pz = z + (visualOffset?.z || 0);
    if (absorbed) col = 0x9fe0ff; else if (blocked) col = 0xffdf8c;
    spray(px, py, pz, col, absorbed || blocked ? 5 : big ? 14 : 7, big ? 5.5 : 3.5, 2);
    particle(px, py, pz, absorbed || blocked ? col : 0xfff4dc, 0, 0, 0, absorbed || blocked ? 0.5 : big ? 1.2 : 0.7, 0.09, 2);
    effect(x, y, z, 0.16, (g) => {
      g.userData.hitFx = { family: absorbed ? 'absorbed' : blocked ? 'blocked' : 'default' };
      const r = mesh(g, blocked && !absorbed ? arc(0.88, Math.PI * 0.9) : 'torus', col, 0.75, true); r.scale.setScalar(0.2);
      if (Number.isFinite(from?.x) && Number.isFinite(from?.z)) g.rotation.y = Math.atan2(x - from.x, z - from.z);
      if (visualOffset) r.position.copy(visualOffset).applyAxisAngle(up, -g.rotation.y);
    }, (g, k) => { g.children[0].scale.setScalar((big ? 0.8 : 0.45) * (0.25 + k * 0.75)); g.children[0].material.opacity = (1 - k) * 0.8; }, 2);
  }

  function hit(t, amount, col = 0xffdc99, big = false, from, flags = {}) {
    commonHitAt({ x: t.x, y: (t.y || 0) + 1.1 * (t.scale || 1), z: t.z }, amount, col, big, from, flags);
  }

  function hitFx(id, pos, info = {}) {
    if (!(info.amount > 0)) return;
    if (!pos || ![pos.x, pos.y, pos.z].every(Number.isFinite)) { hitFxEvents.invalidPosition++; return; }
    const profile = typeof id === 'string' && Object.hasOwn(HIT_FX_PROFILES, id) ? HIT_FX_PROFILES[id] : null;
    const { x, y, z } = pos, { absorbed = false, blocked = false, from } = info;
    const offset = new THREE.Vector3();
    if (viewCamera) {
      viewCamera.getWorldPosition(offset); offset.sub(new THREE.Vector3(x, y, z)); const distance = offset.length();
      const scale = Number(info.target?.scaleNow ?? info.target?.scale ?? 1), bodyScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
      if (distance > 0.00001) offset.multiplyScalar(Math.min(0.35 * bodyScale, distance * 0.5) / distance); else offset.set(0, 0, 0);
    }
    hitFxEvents.calls++; hitFxEvents[profile ? 'known' : 'fallback']++;
    const outcome = absorbed ? 'absorbed' : blocked ? 'blocked' : 'damage';
    lastHitFx = { id: profile?.id || 'default', family: outcome === 'damage' ? profile?.family || 'default' : outcome, x, y, z, renderX: x + offset.x, renderY: y + offset.y, renderZ: z + offset.z, col: absorbed ? 0x9fe0ff : blocked ? 0xffdf8c : profile?.col ?? 0xffdc99 };
    if (!profile || absorbed || blocked) {
      // Host/guest col and big differ; the ID-based path uses fixed visuals.
      commonHitAt({ x, y, z }, info.amount, 0xffdc99, false, from, { absorbed, blocked }, offset);
      return;
    }
    events.damage++;
    const { family, col, variant } = profile;
    spray(x + offset.x, y + offset.y, z + offset.z, col, profile.particles, 3.5, 2);
    particle(x + offset.x, y + offset.y, z + offset.z, 0xfff4dc, 0, 0, 0, 0.7, 0.09, 2);
    effect(x, y, z, profile.duration, (g) => {
      g.userData.hitFx = { id: profile.id, family };
      const visual = new THREE.Group(); visual.position.copy(offset); g.add(visual);
      if (Number.isFinite(from?.x) && Number.isFinite(from?.z)) visual.rotation.y = Math.atan2(x - from.x, z - from.z);
      const part = (shape, sx, sy, sz, color = col, opacity = 0.8) => { const m = mesh(visual, shape, color, opacity, true); m.scale.set(sx, sy, sz); m.userData.baseOpacity = opacity; return m; };
      part('sphere', 0.075, 0.075, 0.075, 0xfff4dc, 0.75);
      if (family === 'cut' || family === 'wind') {
        for (let i = 0; i < 2; i++) { const m = part(arc(0.80, Math.PI * (family === 'wind' ? 1.1 : 0.7)), 0.32, 0.32, 0.32); m.rotation.z = i ? (variant === 'paired' ? 1.3 : Math.PI) : -0.45; }
      } else if (family === 'pierce') {
        part('crystal', 0.065, 0.065, variant === 'long' ? 0.36 : 0.23, 0xfff4dc);
        part('torus', 0.22, 0.22, 0.22);
      } else if (family === 'impact' || family === 'blast') {
        part('torus', 0.27, 0.27, 0.27);
        if (family === 'blast') part('sphere', 0.17, 0.17, 0.17, col, 0.32);
        else { const m = part('crystal', 0.17, 0.17, 0.07); m.rotation.z = Math.PI / 4; }
      } else if (family === 'chain') {
        for (const side of [-1, 1]) { const m = part('torus', 0.16, 0.22, 0.16); m.position.x = side * 0.09; m.rotation.y = side * 0.55; }
      } else if (family === 'fire' || family === 'frost' || family === 'stone' || family === 'soul') {
        for (let i = 0; i < 3; i++) {
          const m = part(family === 'fire' ? 'cone' : 'crystal', family === 'stone' ? 0.10 : 0.055, family === 'soul' ? 0.22 : 0.16, 0.06);
          const a = i / 3 * TAU; m.position.set(Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0); m.rotation.z = a - Math.PI / 2;
        }
      } else if (family === 'electric') {
        for (let i = 0; i < 3; i++) { const m = part('box', 0.04, 0.22, 0.035); m.position.set((i - 1) * 0.105, (i - 1) * 0.10, 0); m.rotation.z = i === 1 ? -0.8 : 0.8; }
      } else {
        const a = part('torus', 0.3, 0.3, 0.3), b = part('torus', 0.21, 0.21, 0.21);
        a.rotation.y = 0.45; b.rotation.x = 0.75;
        if (family === 'arcane') b.rotation.z = Math.PI / 4;
      }
      for (const m of visual.children) { m.userData.initialScale = m.scale.clone(); m.userData.initialPosition = m.position.clone(); }
    }, (g, k) => {
      const inward = family === 'gravity' || family === 'soul', expansion = inward ? 1 - k * 0.65 : 0.65 + k * 0.7;
      const children = g.children[0].children;
      for (let i = 0; i < children.length; i++) {
        const m = children[i], s = i === 0 ? 1 - k : expansion;
        m.scale.copy(m.userData.initialScale).multiplyScalar(s);
        m.position.copy(m.userData.initialPosition).multiplyScalar(expansion);
        m.material.opacity = m.userData.baseOpacity * (1 - k);
      }
      // No target-following or center adjustment after emission.
    }, 2);
  }

  function area(a, col = a.owner?.kit?.col?.glow ?? 0xffcc88) {
    events.area++;
    const op = a.op, r = op.r ?? op.len ?? 3;
    if (a.visualCol !== undefined) col = a.visualCol;
    effect(a.x, 0.12, a.z, op.shape === 'cone' ? 0.24 : 0.4, (g) => {
      g.rotation.y = Math.atan2(a.dx, a.dz);
      if (op.shape === 'cone') {
        const ang = op.ang * Math.PI / 180;
        for (let i = 0; i < 3; i++) { const m = mesh(g, arc(0.83 + i * 0.055, ang), i === 2 ? 0xfff1d6 : col, 0.7 - i * 0.12, true); m.rotation.x = -Math.PI / 2; m.scale.setScalar(r * (0.78 + i * 0.1)); m.position.y = 0.45 + i * 0.18; }
      } else if (op.shape === 'line') {
        for (const s of [-1, 0, 1]) { const m = mesh(g, 'box', s ? col : 0xffefd2, s ? 0.55 : 0.85, true); m.scale.set(s ? 0.07 : op.w * 0.35, s ? 0.15 : 0.08, op.len); m.position.set(s * op.w * 0.4, 0.1 + Math.abs(s) * 0.15, op.len / 2); }
      } else {
        for (let i = 0; i < 2; i++) { const m = ground(g, r, col, i ? 0.35 : 0.8); m.position.y = 0.05 + i * 0.24; }
        const blast = a.owner?.kit?.id === 'bomber' || a.owner?.kit?.id === 'gunner';
        if (blast) { const ball = rim(g, 'sphere', col, 0.65); ball.scale.set(r * 0.45, r * 0.3, r * 0.45); ball.position.y = r * 0.2; }
        if (a.owner?.kit?.id === 'geomancer' || col === COLORS.ice) for (let i = 0; i < 8; i++) { const m = mesh(g, 'crystal', col, 0.8); const ang = i / 8 * TAU; m.position.set(Math.sin(ang) * r * 0.55, 0.2, Math.cos(ang) * r * 0.55); m.scale.set(0.15, 0.6, 0.15); }
      }
    }, (g, k) => {
      for (const m of g.children) {
        if (m.geometry === geo.ring) m.scale.setScalar(r * Math.min(1, 0.3 + k * 1.6));
        if (m.material?.uniforms?.opacity) m.material.uniforms.opacity.value = (1 - k) * 0.65;
        else if (m.material) m.material.opacity *= Math.exp(-0.13 / (1 - k + 0.1));
      }
    }, 2);
    if (op.shape === 'circle') spray(a.x, 0.3, a.z, col, Math.min(22, r * 3), Math.min(7, r * 2), 1, r * 0.85);
  }

  function projEnd(p, reason = 'range') {
    events.ends[reason] = (events.ends[reason] || 0) + 1;
    const h = tracked.get(p);
    if (h) { removeHandle(h); tracked.delete(p); }
    // A range timeout is not a hit. Wall/block puffs must never look like damage.
    if (reason === 'wall' || reason === 'block' || reason === 'dome') spray(p.x, p.y, p.z, reason === 'wall' ? 0xb8b2a5 : 0x98deff, 6, 2.4, 1);
  }
  function sparkle(x, y, z, col, speed = 5) {
    const a = random(0, TAU), e = random(-0.3, 1.2), v = Math.abs(speed);
    particle(x, y, z, col, Math.cos(a) * Math.cos(e) * v, speed < 0 ? speed : Math.sin(e) * v, Math.sin(a) * Math.cos(e) * v, 0.16, random(0.25, 0.5), 0, 14);
  }
  function burst(x, y, z, col, n) { spray(x, y, z, col, n, 6, 1); }
  function dust(x, z, r) {
    for (let i = 0; i < (6 + r * 2) * quality; i++) { const a = random(0, TAU), d = random(0, r); particle(x + Math.cos(a) * d, 0.2, z + Math.sin(a) * d, 0xb8a888, Math.cos(a), random(0.4, 1.4), Math.sin(a), random(0.2, 0.4), random(0.22, 0.45), 0, 5); }
  }
  function smoke(x, z, col) {
    for (let i = 0; i < 10 * quality; i++) particle(x + random(-0.5, 0.5), random(0.3, 1.8), z + random(-0.5, 0.5), col, random(-0.3, 0.3), random(0.6, 1.4), random(-0.3, 0.3), random(0.3, 0.6), random(0.25, 0.5), 0);
  }
  function ring(x, z, r, col, opacity, dur) {
    effect(x, 0.1, z, dur, (g) => ground(g, r * 0.3, col, opacity), (g, k) => { g.children[0].scale.setScalar(r * (0.3 + 0.7 * Math.min(1, k * 1.6))); g.children[0].material.opacity = opacity * (1 - k); });
  }
  function beam(a, b, col, dur = 0.25) {
    events.beam++;
    effect(0, 0, 0, dur, (g) => { mesh(g, 'cylinder', col, 0.28, true); mesh(g, 'cylinder', 0xeaffff, 0.85, true); }, (g, k) => {
      const ay = (a.y || 0) + 1.2, by = (b.y || 0) + 1.2;
      scratch.set(b.x - a.x, by - ay, b.z - a.z); const length = scratch.length();
      g.position.set((a.x + b.x) / 2, (ay + by) / 2, (a.z + b.z) / 2); if (length > 0) g.quaternion.setFromUnitVectors(up, scratch.normalize());
      g.children.forEach((m, i) => { const width = (i ? 0.028 : 0.11) * (1 - k); m.scale.set(width, length, width); m.material.opacity = (i ? 0.85 : 0.28) * (1 - k); });
    }, 2);
  }
  function clear() {
    for (const h of tracked.values()) removeHandle(h); tracked.clear();
    for (const f of transient) destroy(f.g); transient.length = 0;
    for (const p of particles) p.life = 0; flushParticles(); clock = 0;
  }
  function inspect() { return { handles: tracked.size, warnings: [...tracked.values()].filter((h) => h.kind === 'warning').length, objects: root.children.length, transient: transient.length, importantTransients: transient.filter((f) => f.priority > 0).length, particles: particles.filter((p) => p.life > 0).length, importantParticles: particles.filter((p) => p.life > 0 && p.priority > 0).length, capacity, peak, dropped, quality, events: { ...events, ends: { ...events.ends } }, hitFx: { ...hitFxEvents, cameraConfigured: !!viewCamera, last: lastHitFx ? { ...lastHitFx } : null } }; }
  function setQuality(value) { quality = clamp(Number(value) || 1, 0.3, 1); }
  function setViewport(height, fov = 62) { pm.uniforms.pixelScale.value = height / (2 * Math.tan(fov * Math.PI / 360)); }
  function setCamera(camera) { viewCamera = camera?.isCamera ? camera : null; }
  function dispose() { clear(); root.removeFromParent(); pg.dispose(); pm.dispose(); Object.values(geo).forEach((g) => g.dispose()); arcCache.forEach((g) => g.dispose()); materialCache.forEach((m) => m.dispose()); }
  return { update, step, hit, hitFx, area, projEnd, beam, sparkle, burst, dust, smoke, ring, clear, inspect, setQuality, setViewport, setCamera, dispose };
}
