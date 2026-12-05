// PvP 전송층. 게시본은 claude.ai 아티팩트 room(이름 있는 방)의 presence만 쓰고, 로컬은 같은 PC의 다른 창과
// BroadcastChannel로 흉내 낸다. 로컬 주소에 ?lag=100 을 붙이면 편도 100ms 지연을 넣는다(시험용).
// 쓰는 쪽은 setState(객체 전체)로 내 상태를 올리고, onChange(peers)로 모두의 상태를 받는다.
// peers: [{ id, me, state }]  (state는 상대가 보낸 그대로 — 신뢰하지 말고 읽기만)

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

export async function openRoom(code) {
  const name = ('pvp-' + code.toLowerCase().replace(/[^a-z0-9]/g, '')).slice(0, 40);
  if (!LOCAL && window.claude?.use) {
    const room = await window.claude.use('room');
    if (!room) throw new Error('room 기능을 쓸 수 없습니다 (로그인·공유 상태 확인)');
    const r = await room.join(name);
    return wrapClaude(r);
  }
  return mockRoom(name);
}

function wrapClaude(r) {
  const subs = new Set();
  const list = () => r.peers().map((p) => ({ id: p.peer, me: p.isMe && p.sameTab, state: p.presence || {} }));
  r.onPeers(() => { const ps = list(); for (const f of subs) f(ps); });
  return {
    kind: 'room',
    setState: (s) => r.presence(s).catch(() => {}),
    onChange: (f) => { subs.add(f); return () => subs.delete(f); },
    peers: list,
    connected: () => r.connected(),
    leave: () => r.leave().catch(() => {}),
  };
}

function mockRoom(name) {
  const lag = +(new URLSearchParams(location.search).get('lag') || 0);
  const id = Math.random().toString(36).slice(2, 10);
  const ch = new BroadcastChannel('arena-' + name);
  const others = new Map(); // id -> { state, seen }
  const subs = new Set();
  let mine = {}, dirty = false, lastSend = 0, closed = false;
  const notify = () => { const ps = list(); for (const f of subs) f(ps); };
  const list = () => [{ id, me: true, state: mine }, ...[...others].map(([k, v]) => ({ id: k, me: false, state: v.state }))];
  ch.onmessage = (e) => {
    const m = e.data; if (!m || m.id === id) return;
    const apply = () => {
      if (closed) return;
      if (m.bye) { others.delete(m.id); notify(); return; }
      others.set(m.id, { state: m.state, seen: performance.now() }); notify();
    };
    lag > 0 ? setTimeout(apply, lag * (0.85 + Math.random() * 0.3)) : apply();
  };
  // presence처럼 약 30회/초로 묶어 보내고, 1초마다 살아 있음을 알린다
  const timer = setInterval(() => {
    const now = performance.now();
    if ((dirty && now - lastSend > 33) || now - lastSend > 1000) { ch.postMessage({ id, state: mine }); lastSend = now; dirty = false; }
    let gone = false; for (const [k, v] of others) if (now - v.seen > 4000) { others.delete(k); gone = true; }
    if (gone) notify();
  }, 16);
  return {
    kind: 'local',
    setState: (s) => { mine = s; dirty = true; },
    onChange: (f) => { subs.add(f); return () => subs.delete(f); },
    peers: list,
    connected: () => true,
    leave: () => { closed = true; clearInterval(timer); ch.postMessage({ id, bye: true }); ch.close(); },
  };
}
