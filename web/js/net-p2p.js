/* ============================================================================
 * 親子棋館 v5.0.1 — Dual-Transport Cross-Device Real-Time Engine (2–5 Phones)
 * Primary:  Zero-Dependency Native MQTT 3.1.1 over TLS WebSocket (WSS)
 *           with Multi-Broker Failover (EMQX -> HiveMQ -> Mosquitto)
 *           Works across Android APK WebView (file://) <-> iOS/Android Web,
 *           different Wi-Fi / 4G / 5G / Carrier NAT with ZERO external CDN!
 * Secondary: Local PeerJS WebRTC DataChannel with Public Google/Cloudflare STUN
 * Fallback:  Same-Browser BroadcastChannel (honestly marked offline-only)
 * ============================================================================ */
(function (FCS) {
  'use strict';

  const PROD_BASE_URL = 'https://s03017664.github.io/FamilyChess/';
  const PEER_PREFIX = 'fc501_room_';
  const TOPIC_PREFIX = 'familychess/v501/room/';
  const MAX_DEVICES = 5;

  const WSS_BROKERS = [
    { name: 'EMQX',      url: 'wss://broker.emqx.io:8084/mqtt' },
    { name: 'HiveMQ',    url: 'wss://broker.hivemq.com:8884/mqtt' },
    { name: 'Mosquitto', url: 'wss://test.mosquitto.org:8081/mqtt' }
  ];

  const WEBRTC_ICE_CONFIG = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' }
    ]
  };

  /* ==================== ZERO-DEPENDENCY MQTT 3.1.1 OVER WSS ==================== */
  const textEnc = new TextEncoder();
  const textDec = new TextDecoder();

  function mqttEncodeStr(str) {
    const bytes = textEnc.encode(str);
    return [bytes.length >> 8, bytes.length & 0xff, ...bytes];
  }
  function mqttEncodeRemLen(len) {
    const out = [];
    do {
      let digit = len % 128;
      len = Math.floor(len / 128);
      if (len > 0) digit |= 0x80;
      out.push(digit);
    } while (len > 0);
    return out;
  }
  function mqttBuildConnect(clientId, keepAliveSec = 25) {
    const vh = [0x00, 0x04, 0x4d, 0x51, 0x54, 0x54, 0x04, 0x02, (keepAliveSec >> 8) & 0xff, keepAliveSec & 0xff];
    const pl = mqttEncodeStr(clientId);
    return new Uint8Array([0x10, ...mqttEncodeRemLen(vh.length + pl.length), ...vh, ...pl]);
  }
  function mqttBuildSubscribe(packetId, topic) {
    const vh = [(packetId >> 8) & 0xff, packetId & 0xff];
    const pl = [...mqttEncodeStr(topic), 0x00]; // QoS 0
    return new Uint8Array([0x82, ...mqttEncodeRemLen(vh.length + pl.length), ...vh, ...pl]);
  }
  function mqttBuildPublish(topic, payloadStr) {
    const vh = mqttEncodeStr(topic);
    const pl = textEnc.encode(payloadStr);
    const remLen = mqttEncodeRemLen(vh.length + pl.length);
    const out = new Uint8Array(1 + remLen.length + vh.length + pl.length);
    let o = 0;
    out[o++] = 0x30; // PUBLISH QoS 0
    for (let i = 0; i < remLen.length; i++) out[o++] = remLen[i];
    for (let i = 0; i < vh.length; i++) out[o++] = vh[i];
    out.set(pl, o);
    return out;
  }
  const MQTT_PINGREQ = new Uint8Array([0xc0, 0x00]);
  const MQTT_DISCONNECT = new Uint8Array([0xe0, 0x00]);

  function mqttParsePackets(buf) {
    const packets = [];
    let offset = 0;
    while (offset + 2 <= buf.length) {
      const header = buf[offset];
      const type = header >> 4;
      const flags = header & 0x0f;
      let multiplier = 1, remLen = 0, idx = offset + 1, byte = 0;
      let validLen = false;
      do {
        if (idx >= buf.length) break;
        byte = buf[idx++];
        remLen += (byte & 127) * multiplier;
        multiplier *= 128;
        if ((byte & 128) === 0) { validLen = true; break; }
      } while (multiplier <= 128 * 128 * 128);
      if (!validLen || idx + remLen > buf.length) break;

      const body = buf.subarray(idx, idx + remLen);
      if (type === 2) {
        // CONNACK
        packets.push({ type: 'connack', rc: body.length >= 2 ? body[1] : 1 });
      } else if (type === 9) {
        // SUBACK
        packets.push({ type: 'suback' });
      } else if (type === 3) {
        // PUBLISH
        if (body.length >= 2) {
          const tLen = (body[0] << 8) | body[1];
          const qos = (flags >> 1) & 0x03;
          const pStart = 2 + tLen + (qos > 0 ? 2 : 0);
          if (pStart <= body.length) {
            const topic = textDec.decode(body.subarray(2, 2 + tLen));
            const payload = textDec.decode(body.subarray(pStart));
            packets.push({ type: 'publish', topic, payload });
          }
        }
      } else if (type === 13) {
        packets.push({ type: 'pingresp' });
      }
      offset = idx + remLen;
    }
    return { packets, consumed: offset };
  }

  /* ==================== ENGINE STATE ==================== */
  let ws = null;
  let wsReady = false;
  let wsBrokerName = '';
  let wsBrokerIdx = 0;
  let wsPingTimer = null;
  let wsConnectTimer = null;
  let wsRxBuf = new Uint8Array(0);
  let wsSessionToken = 0;

  let peer = null;
  let peerReady = false;
  let hostConn = null;          // Guest -> Host DataConnection
  const guestConns = new Map(); // Host -> Map<peerId, DataConnection>
  let bc = null;

  let cloudReady = false;       // TRUE only when WSS SUBACK or PeerJS cloud open!
  let cloudFailed = false;      // TRUE when all cloud brokers failed (truly offline)
  let transport = null;         // 'wss' | 'webrtc' | 'bc' | null
  let role = null;              // 'host' | 'guest' | null
  let myPeerId = '';
  let mySeat = 0;               // Host = 0, Guest = 1..4
  let roomCode = '';
  let roomGame = '';
  let status = 'idle';          // 'idle' | 'hosting' | 'joining' | 'connected' | 'reconnecting' | 'host_lost' | 'disconnected'
  let roster = [];              // [{ peerId, seatIdx, name, avatar, connected }]
  let reconnectTimer = null;
  let joinRetryTimer = null;
  let joinRetryCount = 0;
  let reconnectAttempts = 0;

  const seenIds = new Set();
  const msgListeners = [];
  const statusListeners = [];
  const rosterListeners = [];

  function myProfile() {
    const p1 = (FCS.getProfiles && FCS.getProfiles().p1) || { name: '玩家', avatar: '🦊' };
    return {
      name: (p1.name && !/^玩家[1一]?$/.test(p1.name)) ? p1.name : (role === 'host' ? '房主' : `訪客${mySeat || ''}`),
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

  function stopWss() {
    wsSessionToken++;
    if (wsPingTimer) { clearInterval(wsPingTimer); wsPingTimer = null; }
    if (wsConnectTimer) { clearTimeout(wsConnectTimer); wsConnectTimer = null; }
    if (ws) {
      try { if (ws.readyState === WebSocket.OPEN) ws.send(MQTT_DISCONNECT); } catch (_) {}
      try { ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null; ws.close(); } catch (_) {}
    }
    ws = null;
    wsReady = false;
    wsRxBuf = new Uint8Array(0);
  }

  function cleanupTransports(keepMeta = false) {
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
    if (joinRetryTimer) { clearInterval(joinRetryTimer); joinRetryTimer = null; }
    joinRetryCount = 0;
    stopWss();
    try { if (hostConn) hostConn.close(); } catch (_) {}
    guestConns.forEach(c => { try { c.close(); } catch (_) {} });
    guestConns.clear();
    try { if (peer) peer.destroy(); } catch (_) {}
    try { if (bc) bc.close(); } catch (_) {}
    hostConn = null; peer = null; peerReady = false; bc = null;
    cloudReady = false; cloudFailed = false; transport = null;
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
    let sent = false;
    // 1. Primary: MQTT over WSS room topic (cross-phone, Wi-Fi <-> 5G, APK <-> Web)
    if (ws && wsReady && ws.readyState === WebSocket.OPEN && roomCode) {
      try {
        ws.send(mqttBuildPublish(TOPIC_PREFIX + roomCode, JSON.stringify(pkt)));
        sent = true;
      } catch (_) {}
    }
    // 2. Secondary: WebRTC DataChannel
    if (role === 'host') {
      if (pkt.target) {
        const c = guestConns.get(pkt.target);
        if (c && c.open) { try { c.send(pkt); sent = true; } catch (_) {} }
      } else {
        guestConns.forEach(c => { if (c && c.open) { try { c.send(pkt); sent = true; } catch (_) {} } });
      }
    } else if (role === 'guest') {
      if (hostConn && hostConn.open) { try { hostConn.send(pkt); sent = true; } catch (_) {} }
    }
    // 3. Local same-browser fallback
    if (bc) { try { bc.postMessage(pkt); sent = true; } catch (_) {} }
    return sent;
  }

  /* ==================== MQTT WSS CONNECTION & FAILOVER ==================== */
  function connectWssCloud(code, brokerStartIdx = 0) {
    stopWss();
    if (typeof WebSocket === 'undefined') {
      onAllCloudFailed();
      return;
    }
    wsBrokerIdx = brokerStartIdx;
    const token = wsSessionToken;
    const broker = WSS_BROKERS[wsBrokerIdx];
    if (!broker) {
      onAllCloudFailed();
      return;
    }
    wsBrokerName = broker.name;

    try {
      ws = new WebSocket(broker.url, ['mqtt']);
      ws.binaryType = 'arraybuffer';
    } catch (_) {
      connectWssCloud(code, wsBrokerIdx + 1);
      return;
    }

    wsConnectTimer = setTimeout(() => {
      if (token !== wsSessionToken || wsReady) return;
      connectWssCloud(code, wsBrokerIdx + 1);
    }, 5500);

    ws.onopen = () => {
      if (token !== wsSessionToken) return;
      const cid = `fc5_${(myPeerId || 'u').slice(-8)}_${Math.random().toString(36).slice(2, 6)}`;
      try { ws.send(mqttBuildConnect(cid, 25)); } catch (_) {}
    };

    ws.onmessage = (ev) => {
      if (token !== wsSessionToken) return;
      const chunk = new Uint8Array(ev.data);
      const merged = new Uint8Array(wsRxBuf.length + chunk.length);
      merged.set(wsRxBuf, 0);
      merged.set(chunk, wsRxBuf.length);
      const parsed = mqttParsePackets(merged);
      wsRxBuf = merged.subarray(parsed.consumed);

      parsed.packets.forEach(p => {
        if (p.type === 'connack') {
          if (p.rc === 0) {
            try { ws.send(mqttBuildSubscribe(1, TOPIC_PREFIX + code)); } catch (_) {}
          } else {
            connectWssCloud(code, wsBrokerIdx + 1);
          }
        } else if (p.type === 'suback') {
          if (wsConnectTimer) { clearTimeout(wsConnectTimer); wsConnectTimer = null; }
          wsReady = true;
          cloudReady = true;
          cloudFailed = false;
          transport = 'wss';
          reconnectAttempts = 0;

          if (wsPingTimer) clearInterval(wsPingTimer);
          wsPingTimer = setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
              try { ws.send(MQTT_PINGREQ); } catch (_) {}
            }
          }, 20000);

          onCloudChannelReady();
        } else if (p.type === 'publish') {
          try {
            const obj = JSON.parse(p.payload);
            dispatchIncoming(obj, null);
          } catch (_) {}
        }
      });
    };

    ws.onerror = () => {
      if (token !== wsSessionToken) return;
      if (!wsReady) {
        connectWssCloud(code, wsBrokerIdx + 1);
      }
    };

    ws.onclose = () => {
      if (token !== wsSessionToken) return;
      const wasReady = wsReady;
      wsReady = false;
      if (wsPingTimer) { clearInterval(wsPingTimer); wsPingTimer = null; }
      if (!wasReady) {
        connectWssCloud(code, wsBrokerIdx + 1);
      } else if (status !== 'idle' && roomCode) {
        // Unexpected drop after being connected — auto-reconnect!
        attemptReconnect();
      }
    };
  }

  function onCloudChannelReady() {
    if (role === 'host') {
      const cnt = roster.filter(r => r.connected).length;
      if (cnt > 1) {
        setStatus('connected', `🟢 已連線（${cnt}/${MAX_DEVICES} 人 · 雲端 ${wsBrokerName || 'WebRTC'}）`);
        hostBroadcastRoster();
      } else {
        setStatus('hosting', `🟢 房間 ${roomCode}（跨手機聯機已就緒，等待掃碼）`);
      }
    } else if (role === 'guest') {
      if (status === 'joining' || status === 'reconnecting') {
        setStatus('joining', `🟢 雲端已連通，正在進入房間 ${roomCode}…`);
        sendGuestJoinWithRetry();
      }
    }
  }

  function sendGuestJoinWithRetry() {
    if (joinRetryTimer) { clearInterval(joinRetryTimer); joinRetryTimer = null; }
    joinRetryCount = 0;
    const fire = () => {
      if (role !== 'guest' || status === 'connected' || status === 'idle') {
        if (joinRetryTimer) { clearInterval(joinRetryTimer); joinRetryTimer = null; }
        return;
      }
      joinRetryCount++;
      const prof = myProfile();
      rawDeliver(makePacket('__join_req', { name: prof.name, avatar: prof.avatar }));
      if (joinRetryCount >= 6) {
        clearInterval(joinRetryTimer);
        joinRetryTimer = null;
        if (status === 'joining') {
          setStatus('disconnected', `找不到房間 ${roomCode}（房主可能未開房或已關閉），請核對房號後重試`);
        }
      }
    };
    fire();
    joinRetryTimer = setInterval(fire, 1800);
  }

  function onAllCloudFailed() {
    if (peerReady) return; // WebRTC cloud is still alive!
    cloudReady = false;
    cloudFailed = true;
    if (role === 'host' && status === 'hosting') {
      setStatus('hosting', `🟠 無網絡，僅限本機單頁測試（無法跨手機）`);
    } else if (role === 'guest' && status === 'joining') {
      setStatus('disconnected', `🟠 無法連接雲端伺服器（請檢查手機網絡後按「重連」）`);
    }
  }

  /* ==================== ROSTER & MESSAGE DISPATCH ==================== */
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
    if (seatIdx === -1) return null;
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
      if (seenIds.size > 800) {
        const first = seenIds.values().next().value;
        seenIds.delete(first);
      }
    }

    // Host-side handshake & WebRTC relay (WSS already delivers to all room subscribers!)
    if (role === 'host') {
      if (pkt.type === '__join_req') {
        if (sourceConn) guestConns.set(pkt.from, sourceConn);
        const assigned = hostAssignGuest(pkt.from, pkt.payload);
        if (!assigned) {
          rawDeliver(makePacket('__room_full', {}, pkt.from));
          return;
        }
        const total = roster.filter(r => r.connected).length;
        reconnectAttempts = 0;
        setStatus('connected', `🟢 已連線（${total}/${MAX_DEVICES} 人）`);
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
        if (activeGuests === 0) {
          setStatus('hosting', cloudReady
            ? `🟢 房間 ${roomCode}（跨手機聯機已就緒，等待掃碼）`
            : `🟠 無網絡，僅限本機單頁測試（無法跨手機）`);
        } else {
          setStatus('connected', `🟢 已連線（${activeGuests + 1}/${MAX_DEVICES} 人）`);
        }
        msgListeners.forEach(fn => { try { fn('__peer_left', { peerId: pkt.from, seatIdx: g ? g.seatIdx : -1 }, pkt); } catch (_) {} });
        return;
      }
      // Relay WebRTC broadcast messages from one Guest to other WebRTC Guests
      if (pkt.relay && sourceConn) {
        guestConns.forEach((c, pid) => {
          if (pid !== pkt.from && c && c.open) { try { c.send(pkt); } catch (_) {} }
        });
      }
    }

    // Guest-side handshake & roster sync
    if (role === 'guest') {
      if (pkt.type === '__join_ack') {
        if (joinRetryTimer) { clearInterval(joinRetryTimer); joinRetryTimer = null; }
        mySeat = pkt.payload.seatIdx || 1;
        if (pkt.payload.game) roomGame = pkt.payload.game;
        if (Array.isArray(pkt.payload.roster)) roster = pkt.payload.roster;
        const total = Math.max(2, roster.filter(r => r.connected).length);
        reconnectAttempts = 0;
        emitRoster();
        setStatus('connected', `🟢 已連線（${total}/${MAX_DEVICES} 人 · 你係 ${mySeat + 1}號位）`);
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
        if (joinRetryTimer) { clearInterval(joinRetryTimer); joinRetryTimer = null; }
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

  /* ==================== SECONDARY TRANSPORTS (WEBRTC & LOCAL BC) ==================== */
  function attachBroadcastChannel(code) {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      bc = new BroadcastChannel(`fc501_bc_${code}`);
      bc.onmessage = (ev) => {
        const d = ev.data;
        if (!d || typeof d !== 'object') return;
        if (!transport) transport = 'bc';
        dispatchIncoming(d, null);
      };
    } catch (_) {}
  }

  function bindGuestConnectionOnHost(c) {
    c.on('open', () => { if (!wsReady) transport = 'webrtc'; });
    c.on('data', (data) => {
      if (typeof data === 'string') { try { data = JSON.parse(data); } catch (_) { return; } }
      dispatchIncoming(data, c);
    });
    const onDrop = () => {
      let droppedPid = null;
      guestConns.forEach((connObj, pid) => { if (connObj === c) droppedPid = pid; });
      if (droppedPid) guestConns.delete(droppedPid);
    };
    c.on('close', onDrop);
    c.on('error', onDrop);
  }

  function bindHostConnectionOnGuest(c) {
    hostConn = c;
    c.on('open', () => {
      if (!wsReady) transport = 'webrtc';
      if (status !== 'connected') {
        const prof = myProfile();
        rawDeliver(makePacket('__join_req', { name: prof.name, avatar: prof.avatar }));
      }
    });
    c.on('data', (data) => {
      if (typeof data === 'string') { try { data = JSON.parse(data); } catch (_) { return; } }
      dispatchIncoming(data, null);
    });
  }

  function attemptReconnect() {
    if (status === 'idle' || !roomCode) return;
    reconnectAttempts++;
    if (reconnectAttempts > 4) {
      cloudReady = false;
      cloudFailed = true;
      setStatus(role === 'guest' ? 'host_lost' : 'disconnected',
        '🔴 雲端連線中斷，請檢查手機網絡後按「重連」');
      return;
    }
    setStatus('reconnecting', `🟡 網絡波動，自動重連雲端通道 (${reconnectAttempts}/4)…`);
    if (reconnectTimer) clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(() => {
      if (status === 'idle' || !roomCode) return;
      connectWssCloud(roomCode, 0);
    }, 1500);
  }

  /* ==================== PUBLIC HOST / JOIN API ==================== */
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
    setStatus('hosting', `🟡 正在連接雲端聯機通道（房間 ${roomCode}）…`);

    attachBroadcastChannel(roomCode);
    connectWssCloud(roomCode, 0);

    // Parallel PeerJS WebRTC with Google/Cloudflare STUN
    if (typeof window.Peer === 'function') {
      try {
        peer = new window.Peer(PEER_PREFIX + roomCode, { debug: 0, config: WEBRTC_ICE_CONFIG });
        peer.on('open', () => {
          peerReady = true;
          if (!cloudReady) {
            cloudReady = true;
            cloudFailed = false;
            transport = 'webrtc';
            onCloudChannelReady();
          }
        });
        peer.on('connection', (incoming) => bindGuestConnectionOnHost(incoming));
        peer.on('error', () => { peerReady = false; });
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
    setStatus('joining', `🟡 正在連接雲端通道並連入房間 ${roomCode}…`);

    attachBroadcastChannel(roomCode);
    const prof = myProfile();
    if (bc) {
      setTimeout(() => {
        if (bc && status === 'joining' && !cloudReady) {
          rawDeliver(makePacket('__join_req', { name: prof.name, avatar: prof.avatar }));
        }
      }, 180);
    }

    connectWssCloud(roomCode, 0);

    if (typeof window.Peer === 'function') {
      try {
        peer = new window.Peer(undefined, { debug: 0, config: WEBRTC_ICE_CONFIG });
        peer.on('open', () => {
          peerReady = true;
          if (status === 'connected') return;
          try { bindHostConnectionOnGuest(peer.connect(PEER_PREFIX + roomCode, { reliable: true })); } catch (_) {}
        });
        peer.on('error', () => { peerReady = false; });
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
    setStatus('idle', '未連線（單機離線對戰 AI 正常運作中）');
  }

  function manualReconnect() {
    if (!roomCode || !role) return;
    reconnectAttempts = 0;
    if (role === 'host') {
      setStatus('hosting', `🟡 正在重新連接雲端通道（房間 ${roomCode}）…`);
      connectWssCloud(roomCode, 0);
    } else {
      joinRoom(roomCode, roomGame);
    }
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
    isCloudReady: () => cloudReady,
    isCloudFailed: () => cloudFailed,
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
    getBrokerName: () => wsBrokerName,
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
