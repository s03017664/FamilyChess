/* ============================================================================
 * 親子棋館 v3.3.0 — Universal Multi-Device QR Code WebRTC P2P Engine (2–5 Phones)
 * Star-Topology Host + up to 4 Guests (PeerJS WebRTC + Local BroadcastChannel Bridge)
 * APK ↔ GitHub Pages Web seamless interop, ZERO external CDN!
 * Features: Multi-seat roster, private per-seat delivery, broadcast relay,
 * auto-reconnect & Host-lost detection.
 * ============================================================================ */
(function (FCS) {
  'use strict';

  const PROD_BASE_URL = 'https://s03017664.github.io/FamilyChess/';
  const PEER_PREFIX = 'fc33_room_';
  const MAX_DEVICES = 5;

  let peer = null;
  let hostConn = null;          // Guest -> Host DataConnection
  const guestConns = new Map(); // Host -> Map<peerId, DataConnection>
  let bc = null;
  let transport = null;         // 'webrtc' | 'bc' | null
  let role = null;              // 'host' | 'guest' | null
  let myPeerId = '';
  let mySeat = 0;               // Host = 0, Guest = 1..4
  let roomCode = '';
  let roomGame = '';
  let status = 'idle';          // 'idle' | 'hosting' | 'joining' | 'connected' | 'reconnecting' | 'host_lost' | 'disconnected'
  let roster = [];              // [{ peerId, seatIdx, name, avatar, connected }]
  let reconnectTimer = null;
  let reconnectAttempts = 0;

  const seenIds = new Set();
  const msgListeners = [];
  const statusListeners = [];
  const rosterListeners = [];

  function myProfile() {
    const p1 = (FCS.getProfiles && FCS.getProfiles().p1) || { name: '玩家', avatar: '🦊' };
    return {
      name: (p1.name && !/^玩家1?$/.test(p1.name)) ? p1.name : (role === 'host' ? '房主' : `訪客${mySeat || ''}`),
      avatar: p1.avatar || (role === 'host' ? '🦊' : '🐼')
    };
  }

  function setStatus(next, detail = '') {
    status = next;
    statusListeners.forEach(fn => { try { fn(status, detail); } catch (_) {} });
  }

  function emitRoster() {
    const copy = roster.map(r => ({ ...r }));
    rosterListeners.forEach(fn => { try { fn(copy); } catch (_) {} });
  }

  function genRoomCode() {
    return `FC${1000 + Math.floor(Math.random() * 9000)}`;
  }

  function getInviteUrl(gk) {
    const g = gk || roomGame || FCS.currentGame || 'xiangqi';
    return `${PROD_BASE_URL}?join=${encodeURIComponent(roomCode)}&game=${encodeURIComponent(g)}`;
  }

  function getLocalTestUrl(gk) {
    const g = gk || roomGame || FCS.currentGame || 'xiangqi';
    if (/^https?:\/\/(127\.0\.0\.1|localhost)/i.test(location.href)) {
      return `${location.href.split('?')[0]}?join=${encodeURIComponent(roomCode)}&game=${encodeURIComponent(g)}`;
    }
    return getInviteUrl(g);
  }

  function renderQrToCanvas(canvasEl, text) {
    if (!canvasEl || typeof window.qrcode !== 'function') return false;
    try {
      const qr = window.qrcode(0, 'M');
      qr.addData(text);
      qr.make();
      const count = qr.getModuleCount();
      const quiet = 3;
      const total = count + quiet * 2;
      const size = canvasEl.width || 204;
      const cell = size / total;
      const c2d = canvasEl.getContext('2d');
      c2d.fillStyle = '#ffffff';
      c2d.fillRect(0, 0, size, size);
      c2d.fillStyle = '#0f172a';
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (qr.isDark(r, c)) {
            c2d.fillRect(Math.floor((c + quiet) * cell), Math.floor((r + quiet) * cell), Math.ceil(cell), Math.ceil(cell));
          }
        }
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function cleanupTransports(keepMeta = false) {
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
    try { if (hostConn) hostConn.close(); } catch (_) {}
    guestConns.forEach(c => { try { c.close(); } catch (_) {} });
    guestConns.clear();
    try { if (peer) peer.destroy(); } catch (_) {}
    try { if (bc) bc.close(); } catch (_) {}
    hostConn = null; peer = null; bc = null; transport = null;
    if (!keepMeta) {
      role = null; roomCode = ''; roomGame = ''; myPeerId = ''; mySeat = 0;
      reconnectAttempts = 0; roster = [];
      seenIds.clear();
      emitRoster();
    }
  }

  function makePacket(type, payload, targetPeerId = null, relayBroadcast = false) {
    return {
      id: `${myPeerId || role}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      from: myPeerId || role,
      fromRole: role,
      fromSeat: mySeat,
      target: targetPeerId || null,
      relay: Boolean(relayBroadcast),
      type,
      payload: payload || {},
      ts: Date.now()
    };
  }

  function rawDeliver(pkt) {
    if (role === 'host') {
      if (pkt.target) {
        const c = guestConns.get(pkt.target);
        if (c && c.open) { try { c.send(pkt); } catch (_) {} }
      } else {
        guestConns.forEach(c => { if (c && c.open) { try { c.send(pkt); } catch (_) {} } });
      }
      if (bc) { try { bc.postMessage(pkt); } catch (_) {} }
      return true;
    }
    if (role === 'guest') {
      let sent = false;
      if (hostConn && hostConn.open) { try { hostConn.send(pkt); sent = true; } catch (_) {} }
      if (bc) { try { bc.postMessage(pkt); sent = true; } catch (_) {} }
      return sent;
    }
    return false;
  }

  function hostAssignGuest(peerId, info) {
    let existing = roster.find(r => r.peerId === peerId);
    if (existing) {
      existing.connected = true;
      if (info && info.name) existing.name = info.name;
      if (info && info.avatar) existing.avatar = info.avatar;
      return existing;
    }
    const usedSeats = new Set(roster.filter(r => r.connected).map(r => r.seatIdx));
    let seatIdx = -1;
    for (let s = 1; s < MAX_DEVICES; s++) {
      if (!usedSeats.has(s)) { seatIdx = s; break; }
    }
    if (seatIdx === -1) return null; // Room full (5 devices)
    const entry = {
      peerId,
      seatIdx,
      name: (info && info.name) || `玩家${seatIdx + 1}`,
      avatar: (info && info.avatar) || ['🐼', '🦁', '🐸', '🐰'][seatIdx - 1] || '🎮',
      connected: true
    };
    roster.push(entry);
    roster.sort((a, b) => a.seatIdx - b.seatIdx);
    return entry;
  }

  function hostBroadcastRoster() {
    if (role !== 'host') return;
    emitRoster();
    rawDeliver(makePacket('__roster', {
      roster: roster.map(r => ({ ...r })),
      game: roomGame || FCS.currentGame
    }));
  }

  function dispatchIncoming(pkt, sourceConn = null) {
    if (!pkt || typeof pkt !== 'object' || !pkt.type) return;
    if (pkt.from && pkt.from === myPeerId) return; // ignore own echo
    if (pkt.target && pkt.target !== myPeerId) return; // private msg meant for another guest
    if (pkt.id) {
      if (seenIds.has(pkt.id)) return;
      seenIds.add(pkt.id);
      if (seenIds.size > 600) {
        const first = seenIds.values().next().value;
        seenIds.delete(first);
      }
    }

    // Host-side handshake & relay
    if (role === 'host') {
      if (pkt.type === '__join_req') {
        if (sourceConn) guestConns.set(pkt.from, sourceConn);
        const assigned = hostAssignGuest(pkt.from, pkt.payload);
        if (!assigned) {
          rawDeliver(makePacket('__room_full', {}, pkt.from));
          return;
        }
        if (status !== 'connected') {
          reconnectAttempts = 0;
          setStatus('connected', `已連上 ${roster.filter(r => r.connected).length} 部裝置`);
        } else {
          setStatus('connected', `房間共 ${roster.filter(r => r.connected).length} 部裝置連線中`);
        }
        rawDeliver(makePacket('__join_ack', {
          seatIdx: assigned.seatIdx,
          game: roomGame || FCS.currentGame,
          roster: roster.map(r => ({ ...r }))
        }, pkt.from));
        hostBroadcastRoster();
        msgListeners.forEach(fn => { try { fn('__guest_joined', { guest: assigned, roster: roster.slice() }, pkt); } catch (_) {} });
        return;
      }
      if (pkt.type === '__bye') {
        const g = roster.find(r => r.peerId === pkt.from);
        if (g) g.connected = false;
        guestConns.delete(pkt.from);
        hostBroadcastRoster();
        const activeGuests = roster.filter(r => r.seatIdx > 0 && r.connected).length;
        if (activeGuests === 0) setStatus('hosting', `等待其他玩家掃碼加入 ${roomCode}…`);
        else setStatus('connected', `尚有 ${activeGuests + 1} 部裝置連線中`);
        msgListeners.forEach(fn => { try { fn('__peer_left', { peerId: pkt.from, seatIdx: g ? g.seatIdx : -1 }, pkt); } catch (_) {} });
        return;
      }
      // Relay broadcast messages from one Guest to all other Guests!
      if (pkt.relay) {
        guestConns.forEach((c, pid) => {
          if (pid !== pkt.from && c && c.open) { try { c.send(pkt); } catch (_) {} }
        });
      }
    }

    // Guest-side handshake & roster sync
    if (role === 'guest') {
      if (pkt.type === '__join_ack') {
        mySeat = pkt.payload.seatIdx || 1;
        if (pkt.payload.game) roomGame = pkt.payload.game;
        if (Array.isArray(pkt.payload.roster)) roster = pkt.payload.roster;
        reconnectAttempts = 0;
        emitRoster();
        setStatus('connected', `已連入房間 ${roomCode}（${mySeat + 1}號位）`);
        msgListeners.forEach(fn => { try { fn('__connected_as_guest', { seatIdx: mySeat, game: roomGame, roster: roster.slice() }, pkt); } catch (_) {} });
        return;
      }
      if (pkt.type === '__roster') {
        if (Array.isArray(pkt.payload.roster)) roster = pkt.payload.roster;
        if (pkt.payload.game) roomGame = pkt.payload.game;
        emitRoster();
        return;
      }
      if (pkt.type === '__room_full') {
        setStatus('disconnected', '房間人數已滿（上限 5 部裝置）');
        return;
      }
      if (pkt.type === '__host_bye') {
        setStatus('host_lost', '⚠️ 房主已離開房間或掉線，請重新開房或等待房主重連');
        msgListeners.forEach(fn => { try { fn('__host_lost', {}, pkt); } catch (_) {} });
        return;
      }
    }

    msgListeners.forEach(fn => { try { fn(pkt.type, pkt.payload || {}, pkt); } catch (_) {} });
  }

  function attachBroadcastChannel(code) {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      bc = new BroadcastChannel(`fc33_bc_${code}`);
      bc.onmessage = (ev) => {
        const d = ev.data;
        if (!d || typeof d !== 'object') return;
        if (!transport) transport = 'bc';
        dispatchIncoming(d, null);
      };
    } catch (_) {}
  }

  function bindGuestConnectionOnHost(c) {
    c.on('open', () => {
      transport = 'webrtc';
    });
    c.on('data', (data) => {
      if (typeof data === 'string') { try { data = JSON.parse(data); } catch (_) { return; } }
      dispatchIncoming(data, c);
    });
    const onDrop = () => {
      let droppedPid = null;
      guestConns.forEach((connObj, pid) => { if (connObj === c) droppedPid = pid; });
      if (droppedPid) {
        guestConns.delete(droppedPid);
        const g = roster.find(r => r.peerId === droppedPid);
        if (g) g.connected = false;
        hostBroadcastRoster();
        const activeGuests = roster.filter(r => r.seatIdx > 0 && r.connected).length;
        if (activeGuests === 0 && status === 'connected') setStatus('hosting', `等待玩家重新連入房間 ${roomCode}…`);
      }
    };
    c.on('close', onDrop);
    c.on('error', onDrop);
  }

  function bindHostConnectionOnGuest(c) {
    hostConn = c;
    c.on('open', () => {
      transport = 'webrtc';
      reconnectAttempts = 0;
      const prof = myProfile();
      rawDeliver(makePacket('__join_req', { name: prof.name, avatar: prof.avatar }));
    });
    c.on('data', (data) => {
      if (typeof data === 'string') { try { data = JSON.parse(data); } catch (_) { return; } }
      dispatchIncoming(data, null);
    });
    c.on('close', () => {
      if (transport === 'webrtc' && status === 'connected') attemptReconnect();
    });
    c.on('error', () => {
      if (transport === 'webrtc' && status === 'connected') attemptReconnect();
    });
  }

  function attemptReconnect() {
    if (status === 'idle' || !roomCode) return;
    reconnectAttempts++;
    if (reconnectAttempts > 3) {
      setStatus(role === 'guest' ? 'host_lost' : 'disconnected',
        role === 'guest' ? '⚠️ 與房主失去連線（房主可能已掉線），可按「重新連線」' : '連線中斷，請按「重新連線」');
      return;
    }
    setStatus('reconnecting', `斷線自動重連中 (${reconnectAttempts}/3)…`);
    if (reconnectTimer) clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(() => {
      if (role === 'guest' && peer && !peer.destroyed) {
        try { bindHostConnectionOnGuest(peer.connect(PEER_PREFIX + roomCode, { reliable: true })); } catch (_) {}
      } else if (role === 'host' && peer && !peer.destroyed) {
        try { peer.reconnect(); } catch (_) {}
      }
    }, 1800);
  }

  function hostRoom(gameKey) {
    cleanupTransports(false);
    role = 'host';
    myPeerId = 'host';
    mySeat = 0;
    roomCode = genRoomCode();
    roomGame = gameKey || FCS.currentGame;
    const prof = myProfile();
    roster = [{ peerId: 'host', seatIdx: 0, name: prof.name, avatar: prof.avatar, connected: true }];
    emitRoster();
    setStatus('hosting', `房間 ${roomCode} 已開啟，掃碼即連（支援 2–5 部手機）`);

    attachBroadcastChannel(roomCode);

    if (typeof window.Peer === 'function') {
      try {
        peer = new window.Peer(PEER_PREFIX + roomCode, { debug: 0 });
        peer.on('open', () => {
          if (status === 'hosting') setStatus('hosting', `房間 ${roomCode} 已就緒，掃 QR Code 即連！`);
        });
        peer.on('connection', (incoming) => {
          bindGuestConnectionOnHost(incoming);
        });
        peer.on('error', (err) => {
          if (err && err.type === 'unavailable-id') {
            roomCode = genRoomCode();
            hostRoom(roomGame);
            return;
          }
          if (status === 'hosting') setStatus('hosting', `房間 ${roomCode}（本地／離線通道就緒）`);
        });
      } catch (_) {}
    }
    return roomCode;
  }

  function joinRoom(code, targetGame) {
    const clean = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!clean) return false;
    cleanupTransports(false);
    role = 'guest';
    myPeerId = `guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    mySeat = 1;
    roomCode = clean;
    roomGame = targetGame || FCS.currentGame;
    setStatus('joining', `正在連入房間 ${roomCode}…`);

    attachBroadcastChannel(roomCode);
    const prof = myProfile();
    if (bc) {
      setTimeout(() => {
        if (bc && (status === 'joining' || status === 'reconnecting')) {
          rawDeliver(makePacket('__join_req', { name: prof.name, avatar: prof.avatar }));
        }
      }, 120);
    }

    if (typeof window.Peer === 'function') {
      try {
        peer = new window.Peer(undefined, { debug: 0 });
        peer.on('open', () => {
          if (transport === 'bc' && status === 'connected') return;
          try {
            bindHostConnectionOnGuest(peer.connect(PEER_PREFIX + roomCode, { reliable: true }));
          } catch (_) {}
        });
        peer.on('error', () => {
          if (status === 'joining' && transport !== 'bc') {
            setStatus('disconnected', `找不到房間 ${roomCode}，請核對房號或網絡`);
          }
        });
      } catch (_) {}
    }
    return true;
  }

  function send(type, payload = {}, opts = {}) {
    if (status !== 'connected' && !type.startsWith('__')) return false;
    const pkt = makePacket(type, payload, opts.targetPeerId || null, Boolean(opts.relay));
    return rawDeliver(pkt);
  }

  function sendToSeat(seatIdx, type, payload = {}) {
    if (role !== 'host') return send(type, payload);
    const entry = roster.find(r => r.seatIdx === seatIdx && r.connected);
    if (!entry || entry.peerId === 'host') return false;
    return send(type, payload, { targetPeerId: entry.peerId });
  }

  function broadcast(type, payload = {}) {
    return send(type, payload, { relay: true });
  }

  function disconnect() {
    if (role === 'host') {
      rawDeliver(makePacket('__host_bye', {}));
    } else if (role === 'guest') {
      rawDeliver(makePacket('__bye', {}));
    }
    cleanupTransports(false);
    setStatus('idle', '已退出多機聯機');
  }

  function manualReconnect() {
    if (!roomCode || !role) return;
    if (role === 'host') hostRoom(roomGame);
    else joinRoom(roomCode, roomGame);
  }

  function checkUrlAutoJoin() {
    try {
      const params = new URLSearchParams(location.search || '');
      const join = (params.get('join') || '').trim().toUpperCase();
      const game = (params.get('game') || '').trim().toLowerCase();
      if (join && /^[A-Z0-9]{4,10}$/.test(join)) {
        return { roomCode: join, game: game || null };
      }
    } catch (_) {}
    return null;
  }

  function getPeerInfo() {
    const others = roster.filter(r => r.connected && r.peerId !== myPeerId);
    if (others.length > 0) return { name: others[0].name, avatar: others[0].avatar };
    return { name: '對手', avatar: '🎮' };
  }

  FCS.net = {
    PROD_BASE_URL,
    MAX_DEVICES,
    isActive: () => status === 'connected',
    isHost: () => role === 'host',
    getRole: () => role,
    getMyPeerId: () => myPeerId,
    getMySeat: () => mySeat,
    getRoomCode: () => roomCode,
    getRoomGame: () => roomGame,
    setRoomGame: (g) => { roomGame = g; },
    getStatus: () => status,
    getRoster: () => roster.map(r => ({ ...r })),
    getConnectedCount: () => roster.filter(r => r.connected).length,
    getPeerInfo,
    getTransport: () => transport,
    getInviteUrl,
    getLocalTestUrl,
    renderQrToCanvas,
    hostRoom,
    joinRoom,
    send,
    sendToSeat,
    broadcast,
    disconnect,
    manualReconnect,
    checkUrlAutoJoin,
    onMessage: (fn) => msgListeners.push(fn),
    onStatusChange: (fn) => statusListeners.push(fn),
    onRosterChange: (fn) => rosterListeners.push(fn)
  };
})(window.FCS = window.FCS || {});
