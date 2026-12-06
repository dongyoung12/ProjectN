// 4대4 PvP: 팀마다 사람 1명 + 봇 3명 (PD 12-05). 방장이 파랑, 게스트가 빨강.
// 방장 브라우저가 봇 AI·판정·점수를 모두 계산한다(유일한 권위, Codex 합의 12-05).
// 게스트는 입력만 보내고, 방장이 보낸 스냅샷(위치·체력·상태)과 시전 이벤트로 같은 장면을 그린다.
// 전송은 presence 하나: 방장 = { sn 스냅샷, ev 최근 이벤트 고리 }, 게스트 = { in 입력, ac 최근 행동 고리 }.
import { openRoom } from './net.js';

const SNAP_DT = 1 / 15, IN_DT = 1 / 20, INTERP = 0.1, EV_KEEP = 1.5, MAX_BYTES = 3900, GONE_T = 5;
const ST_KEYS = ['stun', 'stealth', 'burrow', 'ghost', 'giant', 'mech', 'block', 'spin', 'counter', 'slow', 'root', 'fear', 'disarm', 'mark', 'blind', 'haste', 'flinch']; // 16 flinch(12-06 피격 경직), 블록 종류는 17번 비트
const q = (v, k = 10) => Math.round(v * k);
const angLerp = (a, b, t) => a + ((((b - a) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI) * t;

export function createPvp(A) {
  const { G, NET } = A;
  const $ = (s) => document.querySelector(s);
  const S = { room: null, role: null, ready: false, phase: 'idle', matchId: 0, other: null, otherSeen: 0, lastPeers: [] };
  // 방장 쪽
  const H = { remote: null, evSeq: 0, ev: [], snapT: 0, lastAct: 0, input: null };
  // 게스트 쪽
  const C = { snaps: [], lastEv: 0, inSeq: 0, inT: 0, acts: [], actSeq: 0, hist: [], seenAt: new Map(), lastSnapSeq: -1 };

  // ───────── 방 입장·로비 ─────────
  const status = (t) => { const el = $('#pvp-status'); if (el) el.textContent = t; };
  function myState() {
    const s = { v: 1, role: S.role, kit: A.pickIdx(), ready: S.ready, ph: S.phase === 'play' ? 'play' : 'lobby' };
    if (S.phase === 'play') s.m = S.matchId;
    if (S.role === 'h' && S.phase === 'play') s.ros = S.roster;
    return s;
  }
  function push(extra) { S.room?.setState({ ...myState(), ...(extra || {}) }); }
  async function enter(role) {
    const code = ($('#pvp-code').value || '').trim();
    if (!/^[a-zA-Z0-9]{3,12}$/.test(code)) { status('방 코드는 영문·숫자 3~12자'); return; }
    await leave(true);
    try { S.room = await openRoom(code); } catch (e) { status('방에 들어가지 못했습니다: ' + e.message); return; }
    S.role = role; S.ready = false; S.phase = 'lobby'; S.code = code;
    S.room.onChange(onPeers); push(); onPeers(S.room.peers());
    status(role === 'h' ? `방 "${code}" 생성 · 상대를 기다리는 중 (상대는 같은 코드로 참가)` : `방 "${code}" 참가 · 방장을 찾는 중`);
    uiSync();
  }
  async function leave(silent) {
    if (S.phase === 'play') { S.phase = 'idle'; NET.role = null; NET.puppet = false; A.openSelect(); }
    S.room?.leave(); S.room = null; S.role = null; S.ready = false; S.phase = 'idle'; S.other = null;
    if (!silent) status('방에서 나왔습니다');
    uiSync();
  }
  function onPeers(ps) {
    S.lastPeers = ps;
    const want = S.role === 'h' ? 'g' : 'h';
    const others = ps.filter((p) => !p.me && p.state?.v === 1 && p.state.role === want);
    const o = others[0] || null;
    if (o) { S.other = o; S.otherSeen = performance.now(); }
    if (S.role === 'g' && o && S.phase !== 'play' && o.state.ph === 'play' && o.state.m && o.state.m !== S.leftMatch && Array.isArray(o.state.ros)) guestBegin(o.state);
    if (S.role === 'g' && S.phase === 'play' && o && o.state.ph === 'play' && o.state.m !== S.matchId && Array.isArray(o.state.ros)) guestBegin(o.state);
    if (S.phase === 'play' && o) { if (S.role === 'h') hostRecv(o.state); else guestRecv(o.state); }
    if (S.phase === 'play' && S.role === 'g' && o && o.state.ph === 'lobby') endMatch('방장이 경기를 끝냈습니다');
    // 게스트가 이번 경기에 들어온 것을 확인한 뒤 로비로 돌아가면 방장도 끝낸다
    if (S.phase === 'play' && S.role === 'h' && o) { if (o.state.ph === 'play' && o.state.m === S.matchId) H.guestIn = true; else if (H.guestIn && o.state.ph === 'lobby') endMatch('상대가 경기를 나갔습니다'); }
    if (S.phase !== 'play') uiSync();
  }
  function uiSync() {
    const inRoom = !!S.room, o = S.other && performance.now() - S.otherSeen < GONE_T * 1000 ? S.other : null;
    $('#pvp-host').disabled = $('#pvp-join').disabled = inRoom;
    $('#pvp-leave').disabled = !inRoom;
    $('#pvp-ready').disabled = !inRoom; $('#pvp-ready').textContent = S.ready ? '준비 취소' : '준비';
    $('#pvp-start').style.display = S.role === 'h' ? '' : 'none';
    $('#pvp-start').disabled = !(S.role === 'h' && S.ready && o && o.state.ready);
    if (inRoom && S.phase !== 'play') {
      const k = (i) => A.KITS[i]?.name ?? '?';
      if (!o) status(S.role === 'h' ? `방 "${S.code}" · 상대 기다리는 중` : `방 "${S.code}" · 방장 찾는 중`);
      else status(`방 "${S.code}" · 나(${S.role === 'h' ? '파랑' : '빨강'}) ${k(A.pickIdx())} ${S.ready ? '준비됨' : '준비 전'} · 상대 ${k(o.state.kit)} ${o.state.ready ? '준비됨' : '준비 전'}` + (S.role === 'h' && S.ready && o.state.ready ? ' · 시작을 누르세요' : ''));
    }
  }
  $('#pvp-host').addEventListener('click', () => enter('h'));
  $('#pvp-join').addEventListener('click', () => enter('g'));
  $('#pvp-leave').addEventListener('click', () => leave(false));
  $('#pvp-ready').addEventListener('click', () => { S.ready = !S.ready; push(); uiSync(); });
  $('#pvp-start').addEventListener('click', () => hostBegin());
  setInterval(() => { if (S.room && S.phase !== 'play') { push(); uiSync(); } }, 1000);

  // ───────── 경기 시작 ─────────
  function hostBegin() {
    const o = S.other; if (!o || !o.state.ready) return;
    const mk = A.pickIdx(), gk = o.state.kit | 0;
    const others = A.KITS.map((_, i) => i).filter((i) => i !== mk && i !== gk).sort(() => Math.random() - 0.5);
    A.clearMatch();
    const ros = [];
    const add = (ki, team, x, z, human) => { const u = A.makeUnit(A.KITS[ki], team, x, z, human === 1 ? { player: true, label: '나' } : human === 2 ? { label: '상대 플레이어' } : {}); ros.push([u.id, ki, team, human, q(x), q(z)]); return u; };
    G.myTeam = 0;
    G.player = add(mk, 0, -18, 18, 1);
    H.remote = add(gk, 1, 18, -18, 2); H.remote.remote = true;
    for (let i = 0; i < 3; i++) add(others[i], 0, -18 + A.rand(-4, 4), 18 + A.rand(-4, 4), 0);
    for (let i = 0; i < 3; i++) add(others[3 + i], 1, 18 + A.rand(-4, 4), -18 + A.rand(-4, 4), 0);
    S.roster = ros; S.matchId = Math.floor(Math.random() * 1e9) + 1; S.phase = 'play';
    NET.role = 'host'; NET.puppet = false; NET.emit = hostEmit;
    H.ev = []; H.evSeq = 0; H.lastAct = 0; H.input = null; H.snapT = 0; H.guestIn = false; H.acts = [];
    A.beginPlay(A.KITS[mk], 0, 'pvp');
    push();
  }
  function guestBegin(st) {
    A.clearMatch();
    G.myTeam = 1;
    let me = null;
    for (const [id, ki, team, human, x, z] of st.ros) {
      const u = A.mirrorUnit(id, A.KITS[ki], team, x / 10, z / 10, human === 2 ? { player: true, label: '나' } : human === 1 ? { label: '상대 플레이어' } : {});
      if (human === 2) me = u;
    }
    G.player = me; S.matchId = st.m; S.phase = 'play';
    NET.role = 'guest'; NET.puppet = true; NET.emit = null;
    C.snaps = []; C.lastEv = 0; C.inSeq = 0; C.acts = []; C.actSeq = 0; C.hist = []; C.seenAt = new Map(); C.lastSnapSeq = -1;
    A.beginPlay(me.kit, 1, 'pvp');
    push();
  }
  function endMatch(msg) {
    if (S.phase !== 'play') return;
    S.leftMatch = S.matchId; S.phase = 'lobby'; S.ready = false; NET.role = null; NET.puppet = false; NET.emit = null; G.myTeam = 0;
    A.openSelect(); status(msg); push(); uiSync();
  }
  NET.leaveMatch = () => endMatch('경기를 나왔습니다 (방은 유지)');

  // ───────── 방장: 이벤트·스냅샷 송신, 게스트 입력 적용 ─────────
  function hostEmit(e) { H.ev.push([++H.evSeq, G.time, ...e]); }
  function hostRecv(st) { if (st.in) H.input = st.in; if (Array.isArray(st.ac)) H.acts = st.ac; }
  NET.preStep = (dt) => {
    if (S.phase !== 'play') return;
    if (NET.role === 'host') {
      const R = H.remote, I = H.input; if (!R || !I) return;
      R.wx = I.x / 100; R.wz = I.z / 100; R.sprint = !!I.sp;
      const tgt = I.tg ? A.unitById(I.tg) : null;
      const aim = A.aimFor(R, I.ax / 10, I.az / 10, tgt); R.ai.aim = aim;
      if (R.charge) { R.faceYaw = Math.atan2(aim.dx, aim.dz); R.faceT = 0.3; }
      for (const a of H.acts || []) {
        if (a[0] <= H.lastAct) continue; H.lastAct = a[0];
        if (!R.alive) continue;
        const [, k, i, ax, az, tg, dx, dz] = a, aa = A.aimFor(R, ax / 10, az / 10, tg ? A.unitById(tg) : null);
        if (k === 'a') A.tryBasic(R, aa); else if (k === 'k') A.trySkill(R, i, aa); else if (k === 'r') A.releaseCharge(R, aa); else if (k === 'b') A.tryBlink(R, dx / 100, dz / 100);
      }
      if (I.f && R.alive) A.tryBasic(R, aim);
    }
  };
  function buildSnap() {
    const us = [];
    for (const u of G.units) {
      if (u.gone) continue;
      const ki = A.KITS.indexOf(u.kit), sm = u.summon === 'clone' ? 1 : u.summon === 'turret' ? 2 : u.summon ? 3 : 0;
      let bits = 0; ST_KEYS.forEach((k, i) => { if (u.st[k] > 0) bits |= 1 << i; }); if (u.st.blockKind === 'all') bits |= 1 << 17;
      const flags = (u.alive ? 1 : 0) | (u.y > 0.05 ? 2 : 0) | (u.stance === 'ice' ? 4 : 0);
      const sh = Math.round(u.shields.reduce((a, s) => a + s.v, 0));
      us.push([u.id, ki, u.team, sm, u.owner?.id || 0, q(u.x), q(u.z), q(u.y), q(u.yaw, 100), Math.round(u.hp), Math.round(u.maxHp), sh, flags, bits, u.kills, u.deaths, Math.ceil(u.respawn || 0)]);
    }
    const R = H.remote;
    return { t: Math.round(G.time * 1000), sc: G.score, ack: H.input?.s ?? 0, cd: R ? [...R.cds.map((c) => q(c)), q(R.bcd), q(R.spellCd || 0)] : null, u: us };
  }
  function hostSend() {
    const now = G.time; while (H.ev.length && now - H.ev[0][1] > EV_KEEP) H.ev.shift();
    const sn = buildSnap();
    let ev = H.ev.map((e) => [e[0], ...e.slice(2)]);
    let body = { ...myState(), sn, ev };
    while (JSON.stringify(body).length > MAX_BYTES && ev.length) { ev = ev.slice(Math.ceil(ev.length / 4)); body = { ...myState(), sn, ev }; }
    S.room?.setState(body);
  }

  // ───────── 게스트: 입력 송신, 스냅샷·이벤트 적용 ─────────
  function guestRecv(st) {
    if (st.sn && st.sn.t !== C.lastSnapT) {
      C.lastSnapT = st.sn.t;
      C.snaps.push({ t: st.sn.t / 1000, recv: performance.now(), sn: st.sn });
      if (C.snaps.length > 30) C.snaps.shift();
      correctMe(st.sn);
    }
    if (Array.isArray(st.ev)) for (const e of st.ev) if (e[0] > C.lastEv) { C.lastEv = e[0]; applyEv(e); }
  }
  NET.act = (k, i, aim, dx = 0, dz = 0) => {
    C.acts.push([++C.actSeq, k, i, q(aim?.x ?? 0), q(aim?.z ?? 0), aim?.tgt?.id || 0, q(dx, 100), q(dz, 100)]);
    if (C.acts.length > 8) C.acts.shift();
    sendInput(true);
  };
  function sendInput(force) {
    const p = G.player; if (!p) return;
    if (!force && G.time - C.inT < IN_DT) return; C.inT = G.time;
    const aim = G.aim;
    const s = ++C.inSeq;
    C.hist.push({ s, x: p.x, z: p.z }); if (C.hist.length > 120) C.hist.shift();
    S.room?.setState({ ...myState(), in: { s, x: q(p.wx, 100), z: q(p.wz, 100), ax: q(aim?.x ?? p.x), az: q(aim?.z ?? p.z), tg: aim?.tgt?.id || 0, f: A.firing() ? 1 : 0, sp: p.sprint ? 1 : 0 }, ac: C.acts });
  }
  function correctMe(sn) {
    const p = G.player; if (!p) return;
    const e = sn.u.find((x) => x[0] === p.id); if (!e) return;
    if (sn.cd) { sn.cd.slice(0, 4).forEach((c, i) => { if (c / 10 > p.cds[i] + 0.4) p.cds[i] = c / 10; }); if (sn.cd[5] / 10 > (p.spellCd || 0) + 0.4) p.spellCd = sn.cd[5] / 10; }
    const h = C.hist.find((x) => x.s === sn.ack); if (!h || !p.alive) return;
    const ex = e[5] / 10 - h.x, ez = e[6] / 10 - h.z, d = Math.hypot(ex, ez);
    if (d < 0.15) return;
    const k = d > 4 ? 1 : 0.5;
    p.x += ex * k; p.z += ez * k;
    for (const x of C.hist) if (x.s > sn.ack) { x.x += ex * k; x.z += ez * k; }
  }
  function applyEv(e) {
    const [, kind, a, b, c, d2, e2] = e, u = A.unitById(a);
    const me = G.player;
    switch (kind) {
      case 's': if (u && u !== me) A.replayStart(u, b, A.aimFor(u, c / 10, d2 / 10, e2 ? A.unitById(e2) : null)); break;
      case 'f': if (u && u !== me) A.replayFire(u, A.aimFor(u, b / 10, c / 10, d2 ? A.unitById(d2) : null), e2); break;
      case 'h': { if (u) A.showHit(u, b, c, A.unitById(d2), e2); break; } // e2: 공격 스킬의 hitFx id(지속 피해는 0)
      case 'hl': if (u) A.showHeal(u, b); break;
      case 'k': { const t = A.unitById(b); if (t) A.pushFeed(u, t); break; }
      case 'b': if (u && u !== me) A.blinkFx(u, b / 10, c / 10, d2 / 10, e2 / 10); break;
      case 't': if (u) A.turretShot(u, b / 10, c / 10); break;
    }
  }
  function applySnaps() {
    if (!C.snaps.length) return;
    const last = C.snaps[C.snaps.length - 1];
    const hostNow = last.t + (performance.now() - last.recv) / 1000, rt = Math.min(hostNow - INTERP, last.t);
    let s0 = last, s1 = last;
    for (let i = C.snaps.length - 1; i > 0; i--) if (C.snaps[i - 1].t <= rt) { s0 = C.snaps[i - 1]; s1 = C.snaps[i]; break; }
    const k = s1.t > s0.t ? Math.max(0, Math.min(1, (rt - s0.t) / (s1.t - s0.t))) : 1;
    const prev = new Map(s0.sn.u.map((x) => [x[0], x]));
    const now = performance.now();
    G.score = last.sn.sc; G.time = Math.max(G.time, rt);
    const latest = new Map(last.sn.u.map((x) => [x[0], x]));
    for (const e1 of s1.sn.u) {
      const id = e1[0];
      let u = A.unitById(id);
      if (!u) u = A.mirrorSummon(e1);
      if (!u) continue;
      C.seenAt.set(id, now);
      const L = latest.get(id) || e1, e0 = prev.get(id) || e1;
      const wasAlive = u.alive, alive = !!(L[12] & 1);
      u.hp = L[9]; u.maxHp = L[10]; u.shields = L[11] > 0 ? [{ v: L[11], t: 1 }] : [];
      u.kills = L[14]; u.deaths = L[15]; u.respawn = L[16]; u.stance = L[12] & 4 ? 'ice' : 'fire';
      const st = u.st; ST_KEYS.forEach((key, i) => { st[key] = L[13] & (1 << i) ? 0.25 : 0; }); st.blockKind = L[13] & (1 << 17) ? 'all' : 'front';
      if (wasAlive && !alive) { u.alive = false; u.deadT = 0; u.act = null; u.vis = null; u.dash = null; u.leap = null; u.charge = null; }
      if (!wasAlive && alive) { u.alive = true; u.deadT = 0; u.x = L[5] / 10; u.z = L[6] / 10; A.respawnFx(u); }
      if (u === G.player) { u.y = L[7] / 10; u.air = u.y > 0.05; continue; }
      if (!u.alive && wasAlive === alive) continue;
      u.x = (e0[5] + (e1[5] - e0[5]) * k) / 10; u.z = (e0[6] + (e1[6] - e0[6]) * k) / 10; u.y = (e0[7] + (e1[7] - e0[7]) * k) / 10;
      u.yaw = angLerp(e0[8] / 100, e1[8] / 100, k); u.faceYaw = u.yaw; u.air = u.y > 0.05;
      const sp = Math.hypot(e1[5] - e0[5], e1[6] - e0[6]) / 10 / Math.max(0.02, s1.t - s0.t);
      u.vx = (e1[5] - e0[5]) / 10 / Math.max(0.02, s1.t - s0.t); u.vz = (e1[6] - e0[6]) / 10 / Math.max(0.02, s1.t - s0.t);
      u.spd = Math.min(1.2, sp / Math.max(4, u.kit.speed)); u.phase += sp * 2.4 / u.scale / 60;
    }
    for (const u of [...G.units]) { const t = C.seenAt.get(u.id); if (t != null && now - t > 600) A.removeUnit(u); }
  }
  NET.postStep = (dt) => {
    if (S.phase !== 'play') return;
    if (S.other && performance.now() - S.otherSeen > GONE_T * 1000) { endMatch(S.role === 'h' ? '상대 연결이 끊겨 경기를 끝냈습니다 (임시 규칙: 봇으로 바꾸지 않음)' : '방장 연결이 끊겨 경기를 끝냈습니다'); return; }
    if (NET.role === 'host') { H.snapT += dt; if (H.snapT >= SNAP_DT) { H.snapT = 0; hostSend(); } }
    else if (NET.role === 'guest') { applySnaps(); sendInput(false); }
  };
  NET.stats = () => ({ role: NET.role, phase: S.phase, snaps: C.snaps.length, lastEv: C.lastEv, evQueued: H.ev.length, units: G.units.length, kind: S.room?.kind });
  return { S, H, C };
}
