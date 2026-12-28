/* ============================================================================
 * 親子棋館 v3.2.0 — 4 Hidden-Information Dual-Device Games + 5-Level Offline AI
 * 1. 🚢 經典海戰棋 (Battleship)
 * 2. 🕵️ 猜猜我是誰 (Guess Who? 24 Hand-Drawn Characters)
 * 3. 🎖️ 迷你陸戰軍棋 (Mini Hidden-Formation Junqi 6x8)
 * 4. 🔐 密碼破譯大師 (Mastermind Duel)
 * Privacy-by-design: Opponent secret data is null in P2P mode!
 * ============================================================================ */
(function (FCS) {
  'use strict';

  /* ==========================================================================
   * 1. 🚢 經典海戰棋 (BATTLESHIP)
   * ========================================================================== */
  const BS_SHIPS = [
    { id: 'carrier', name: '航空母艦', len: 5, color: '#475569' },
    { id: 'battleship', name: '戰艦', len: 4, color: '#334155' },
    { id: 'cruiser', name: '巡洋艦', len: 3, color: '#1e293b' },
    { id: 'submarine', name: '潛艇', len: 3, color: '#0f766e' },
    { id: 'destroyer', name: '驅逐艦', len: 2, color: '#0369a1' }
  ];

  function bsEmptyGrid() {
    return Array.from({ length: 10 }, () => Array(10).fill(0));
  }

  function bsShipCells(ship) {
    const out = [];
    for (let i = 0; i < ship.len; i++) {
      out.push({ c: ship.dir === 'h' ? ship.c + i : ship.c, r: ship.dir === 'v' ? ship.r + i : ship.r });
    }
    return out;
  }

  function bsCanPlaceShip(fleet, shipId, c, r, dir, len) {
    for (let i = 0; i < len; i++) {
      const nc = dir === 'h' ? c + i : c;
      const nr = dir === 'v' ? r + i : r;
      if (nc < 0 || nc >= 10 || nr < 0 || nr >= 10) return false;
      for (const s of fleet) {
        if (s.id === shipId) continue;
        for (const cell of bsShipCells(s)) {
          if (cell.c === nc && cell.r === nr) return false;
        }
      }
    }
    return true;
  }

  function bsRandomFleet() {
    const fleet = [];
    for (const def of BS_SHIPS) {
      let placed = false;
      for (let tries = 0; tries < 300; tries++) {
        const dir = Math.random() < 0.5 ? 'h' : 'v';
        const maxC = dir === 'h' ? 10 - def.len : 9;
        const maxR = dir === 'v' ? 10 - def.len : 9;
        const c = Math.floor(Math.random() * (maxC + 1));
        const r = Math.floor(Math.random() * (maxR + 1));
        if (bsCanPlaceShip(fleet, def.id, c, r, dir, def.len)) {
          fleet.push({ id: def.id, name: def.name, len: def.len, color: def.color, c, r, dir, hits: 0, sunk: false });
          placed = true;
          break;
        }
      }
      if (!placed) {
        // Fallback deterministic row placement
        const row = fleet.length * 2;
        fleet.push({ id: def.id, name: def.name, len: def.len, color: def.color, c: 0, r: Math.min(9, row), dir: 'h', hits: 0, sunk: false });
      }
    }
    return fleet;
  }

  function bsResolveShot(fleet, shotGrid, c, r) {
    if (c < 0 || c >= 10 || r < 0 || r >= 10) return { valid: false };
    if (shotGrid[r][c] !== 0) return { valid: false };
    for (const s of fleet) {
      const cells = bsShipCells(s);
      if (cells.some(pt => pt.c === c && pt.r === r)) {
        shotGrid[r][c] = 2;
        s.hits = (s.hits || 0) + 1;
        let sunkShip = null;
        if (s.hits >= s.len) {
          s.sunk = true;
          cells.forEach(pt => { shotGrid[pt.r][pt.c] = 3; });
          sunkShip = { id: s.id, name: s.name, len: s.len, color: s.color, c: s.c, r: s.r, dir: s.dir };
        }
        const allSunk = fleet.every(sh => sh.sunk);
        return { valid: true, hit: true, sunk: Boolean(sunkShip), sunkShip, allSunk };
      }
    }
    shotGrid[r][c] = 1;
    return { valid: true, hit: false, sunk: false, sunkShip: null, allSunk: false };
  }

  function bsChooseSmartShot(shotGrid, remainingLens, level) {
    const unknown = [];
    const unsunkHits = [];
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        if (shotGrid[r][c] === 0) unknown.push({ c, r });
        else if (shotGrid[r][c] === 2) unsunkHits.push({ c, r });
      }
    }
    if (!unknown.length) return null;
    if (level <= 1 && Math.random() < 0.72) {
      return unknown[Math.floor(Math.random() * unknown.length)];
    }

    // Target mode: chase adjacent cells of unsunk hits
    if (unsunkHits.length > 0 && (level >= 3 || Math.random() < 0.65)) {
      const lineCandidates = [];
      const adjCandidates = [];
      // Detect aligned hits
      for (const h of unsunkHits) {
        const horiz = unsunkHits.some(o => o.r === h.r && Math.abs(o.c - h.c) === 1);
        const vert = unsunkHits.some(o => o.c === h.c && Math.abs(o.r - h.r) === 1);
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (const [dc, dr] of dirs) {
          const nc = h.c + dc, nr = h.r + dr;
          if (nc >= 0 && nc < 10 && nr >= 0 && nr < 10 && shotGrid[nr][nc] === 0) {
            if ((horiz && dr === 0) || (vert && dc === 0)) lineCandidates.push({ c: nc, r: nr });
            else adjCandidates.push({ c: nc, r: nr });
          }
        }
      }
      if (lineCandidates.length) return lineCandidates[Math.floor(Math.random() * lineCandidates.length)];
      if (adjCandidates.length) return adjCandidates[Math.floor(Math.random() * adjCandidates.length)];
    }

    // Hunt mode: probability heatmap for Lv4-5, checkerboard for Lv3
    if (level >= 4) {
      const heat = Array.from({ length: 10 }, () => Array(10).fill(0));
      const lens = remainingLens && remainingLens.length ? remainingLens : [2, 3, 4];
      for (const len of lens) {
        for (let r = 0; r < 10; r++) {
          for (let c = 0; c <= 10 - len; c++) {
            let ok = true;
            for (let i = 0; i < len; i++) if (shotGrid[r][c + i] !== 0) { ok = false; break; }
            if (ok) for (let i = 0; i < len; i++) heat[r][c + i]++;
          }
        }
        for (let c = 0; c < 10; c++) {
          for (let r = 0; r <= 10 - len; r++) {
            let ok = true;
            for (let i = 0; i < len; i++) if (shotGrid[r + i][c] !== 0) { ok = false; break; }
            if (ok) for (let i = 0; i < len; i++) heat[r + i][c]++;
          }
        }
      }
      let bestVal = -1, bestList = [];
      for (const pt of unknown) {
        const v = heat[pt.r][pt.c] + ((pt.r + pt.c) % 2 === 0 ? 0.25 : 0);
        if (v > bestVal) { bestVal = v; bestList = [pt]; }
        else if (Math.abs(v - bestVal) < 0.01) bestList.push(pt);
      }
      if (bestList.length) return bestList[Math.floor(Math.random() * bestList.length)];
    }

    const parity = unknown.filter(p => (p.r + p.c) % 2 === 0);
    const pool = (level >= 3 && parity.length) ? parity : unknown;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function createBattleshipState(isP2P, firstTurn) {
    return {
      phase: 'setup',
      isP2P: Boolean(isP2P),
      myFleet: bsRandomFleet(),
      enemyFleet: isP2P ? null : bsRandomFleet(),
      myReady: false,
      enemyReady: !isP2P,
      myShots: bsEmptyGrid(),
      enemyShots: bsEmptyGrid(),
      enemySunkShips: [],
      mySunkCount: 0,
      enemySunkCount: 0,
      selectedShipId: 'carrier',
      turn: firstTurn || 'me',
      winner: null,
      lastShot: null,
      statusMsg: '佈艦階段：點擊軍艦再點格子移動，或按「旋轉／隨機」後按「準備就緒」'
    };
  }

  function aiChooseBattleship(st, level) {
    const remLens = st.myFleet.filter(s => !s.sunk).map(s => s.len);
    return bsChooseSmartShot(st.enemyShots, remLens, level);
  }

  function hintBattleship(st) {
    if (st.phase !== 'play') return null;
    const sunkIds = new Set(st.enemySunkShips.map(s => s.id));
    const remLens = BS_SHIPS.filter(s => !sunkIds.has(s.id)).map(s => s.len);
    return bsChooseSmartShot(st.myShots, remLens, 5);
  }

  /* ==========================================================================
   * 2. 🕵️ 猜猜我是誰 (GUESS WHO? — 24 Distinct Hand-Drawn Characters)
   * ========================================================================== */
  const GW_CHARS = [
    { id: 0,  name: '阿明', gender: 'm', glasses: true,  hat: 'cap',    hairColor: 'black',  hairStyle: 'short', beard: false, smile: 'big',  accessory: 'none',     skin: '#f6d0b1', shirt: '#3b82f6', bg: '#e0f2fe' },
    { id: 1,  name: '小美', gender: 'f', glasses: false, hat: 'none',   hairColor: 'black',  hairStyle: 'long',  beard: false, smile: 'big',  accessory: 'earrings', skin: '#fde2c4', shirt: '#ec4899', bg: '#fce7f3' },
    { id: 2,  name: '傑仔', gender: 'm', glasses: false, hat: 'beanie', hairColor: 'brown',  hairStyle: 'short', beard: false, smile: 'calm', accessory: 'scarf',    skin: '#f2c59d', shirt: '#10b981', bg: '#d1fae5' },
    { id: 3,  name: '琳琳', gender: 'f', glasses: true,  hat: 'beret',  hairColor: 'blonde', hairStyle: 'long',  beard: false, smile: 'big',  accessory: 'none',     skin: '#fde7d3', shirt: '#8b5cf6', bg: '#ede9fe' },
    { id: 4,  name: '偉叔', gender: 'm', glasses: true,  hat: 'none',   hairColor: 'white',  hairStyle: 'bald',  beard: true,  smile: 'calm', accessory: 'bowtie',   skin: '#f3caa7', shirt: '#475569', bg: '#f1f5f9' },
    { id: 5,  name: '莉莉', gender: 'f', glasses: false, hat: 'crown',  hairColor: 'blonde', hairStyle: 'bun',   beard: false, smile: 'big',  accessory: 'earrings', skin: '#fde2c4', shirt: '#f59e0b', bg: '#fef3c7' },
    { id: 6,  name: '豪哥', gender: 'm', glasses: false, hat: 'cap',    hairColor: 'red',    hairStyle: 'spiky', beard: true,  smile: 'big',  accessory: 'none',     skin: '#f7d1b5', shirt: '#ef4444', bg: '#fee2e2' },
    { id: 7,  name: '琪琪', gender: 'f', glasses: true,  hat: 'none',   hairColor: 'brown',  hairStyle: 'curly', beard: false, smile: 'calm', accessory: 'freckles', skin: '#f5cda8', shirt: '#14b8a6', bg: '#ccfbf1' },
    { id: 8,  name: '樂仔', gender: 'm', glasses: false, hat: 'none',   hairColor: 'blonde', hairStyle: 'spiky', beard: false, smile: 'big',  accessory: 'bowtie',   skin: '#fde2c4', shirt: '#0ea5e9', bg: '#e0f2fe' },
    { id: 9,  name: '欣欣', gender: 'f', glasses: false, hat: 'beret',  hairColor: 'red',    hairStyle: 'long',  beard: false, smile: 'calm', accessory: 'scarf',    skin: '#fce0c7', shirt: '#f97316', bg: '#ffedd5' },
    { id: 10, name: '健伯', gender: 'm', glasses: false, hat: 'beanie', hairColor: 'white',  hairStyle: 'short', beard: true,  smile: 'big',  accessory: 'scarf',    skin: '#eec49f', shirt: '#6366f1', bg: '#e0e7ff' },
    { id: 11, name: '芳姨', gender: 'f', glasses: true,  hat: 'none',   hairColor: 'white',  hairStyle: 'bun',   beard: false, smile: 'big',  accessory: 'earrings', skin: '#f7d4b6', shirt: '#a855f7', bg: '#f3e8ff' },
    { id: 12, name: '軒仔', gender: 'm', glasses: true,  hat: 'none',   hairColor: 'black',  hairStyle: 'curly', beard: false, smile: 'calm', accessory: 'none',     skin: '#e6b892', shirt: '#2563eb', bg: '#dbeafe' },
    { id: 13, name: '彤彤', gender: 'f', glasses: false, hat: 'cap',    hairColor: 'black',  hairStyle: 'short', beard: false, smile: 'big',  accessory: 'freckles', skin: '#f6d0b1', shirt: '#f43f5e', bg: '#ffe4e6' },
    { id: 14, name: '強哥', gender: 'm', glasses: false, hat: 'none',   hairColor: 'brown',  hairStyle: 'short', beard: true,  smile: 'calm', accessory: 'none',     skin: '#dba980', shirt: '#059669', bg: '#d1fae5' },
    { id: 15, name: '晴晴', gender: 'f', glasses: true,  hat: 'beanie', hairColor: 'red',    hairStyle: 'curly', beard: false, smile: 'big',  accessory: 'none',     skin: '#fde2c4', shirt: '#d97706', bg: '#fef3c7' },
    { id: 16, name: '俊仔', gender: 'm', glasses: false, hat: 'crown',  hairColor: 'black',  hairStyle: 'spiky', beard: false, smile: 'big',  accessory: 'bowtie',   skin: '#f6d0b1', shirt: '#7c3aed', bg: '#ede9fe' },
    { id: 17, name: '詩詩', gender: 'f', glasses: false, hat: 'none',   hairColor: 'blonde', hairStyle: 'short', beard: false, smile: 'calm', accessory: 'earrings', skin: '#fde7d3', shirt: '#06b6d4', bg: '#cffafe' },
    { id: 18, name: '德叔', gender: 'm', glasses: true,  hat: 'cap',    hairColor: 'brown',  hairStyle: 'bald',  beard: true,  smile: 'big',  accessory: 'none',     skin: '#e3b289', shirt: '#b45309', bg: '#fef3c7' },
    { id: 19, name: '雯雯', gender: 'f', glasses: false, hat: 'none',   hairColor: 'white',  hairStyle: 'long',  beard: false, smile: 'calm', accessory: 'scarf',    skin: '#f7d4b6', shirt: '#db2777', bg: '#fce7f3' },
    { id: 20, name: '迪仔', gender: 'm', glasses: true,  hat: 'beret',  hairColor: 'blonde', hairStyle: 'curly', beard: false, smile: 'calm', accessory: 'bowtie',   skin: '#fde2c4', shirt: '#16a34a', bg: '#dcfce7' },
    { id: 21, name: '瑩瑩', gender: 'f', glasses: true,  hat: 'crown',  hairColor: 'black',  hairStyle: 'bun',   beard: false, smile: 'calm', accessory: 'none',     skin: '#f5cda8', shirt: '#e11d48', bg: '#ffe4e6' },
    { id: 22, name: '峰哥', gender: 'm', glasses: false, hat: 'none',   hairColor: 'red',    hairStyle: 'short', beard: true,  smile: 'big',  accessory: 'freckles', skin: '#f6cfad', shirt: '#0284c7', bg: '#e0f2fe' },
    { id: 23, name: '貝貝', gender: 'f', glasses: false, hat: 'beanie', hairColor: 'brown',  hairStyle: 'long',  beard: false, smile: 'big',  accessory: 'bowtie',   skin: '#f2c59d', shirt: '#9333ea', bg: '#f3e8ff' }
  ];

  const GW_QUESTIONS = [
    { id: 'glasses',   label: '👓 戴眼鏡？',   text: '佢有冇戴眼鏡？',           test: c => c.glasses },
    { id: 'hat',       label: '🧢 有戴帽？',   text: '佢有冇戴帽／皇冠？',       test: c => c.hat !== 'none' },
    { id: 'female',    label: '👧 係女仔？',   text: '佢係咪女仔？',             test: c => c.gender === 'f' },
    { id: 'beard',     label: '🧔 有留鬚？',   text: '佢有冇留鬚？',             test: c => c.beard },
    { id: 'blackhair', label: '⬛ 黑頭髮？',   text: '佢係咪黑色頭髮？',         test: c => c.hairColor === 'black' },
    { id: 'blonde',    label: '💛 金黃髮？',   text: '佢係咪金色頭髮？',         test: c => c.hairColor === 'blonde' },
    { id: 'brownred',  label: '🧡 啡／紅髮？', text: '佢係咪啡色或紅橙色頭髮？', test: c => c.hairColor === 'brown' || c.hairColor === 'red' },
    { id: 'whitehair', label: '🤍 白頭髮？',   text: '佢係咪白頭髮？',           test: c => c.hairColor === 'white' },
    { id: 'longhair',  label: '💇 長髮／紮髻？', text: '佢係咪長頭髮或紮髮髻？', test: c => c.hairStyle === 'long' || c.hairStyle === 'bun' },
    { id: 'smile',     label: '😁 露齒大笑？', text: '佢係咪露齒大笑緊？',       test: c => c.smile === 'big' },
    { id: 'acc',       label: '🎀 有飾物？',   text: '佢有冇戴煲呔、耳環或頸巾？', test: c => c.accessory === 'bowtie' || c.accessory === 'earrings' || c.accessory === 'scarf' }
  ];

  function gwEvalQuestion(charId, qId) {
    const ch = GW_CHARS[charId];
    const q = GW_QUESTIONS.find(x => x.id === qId);
    if (!ch || !q) return false;
    return Boolean(q.test(ch));
  }

  function createGuessWhoState(isP2P, firstTurn) {
    const mySecretId = Math.floor(Math.random() * GW_CHARS.length);
    let enemySecretId = null;
    if (!isP2P) {
      enemySecretId = Math.floor(Math.random() * GW_CHARS.length);
    }
    return {
      isP2P: Boolean(isP2P),
      mySecretId,
      enemySecretId,
      myFlipped: Array(GW_CHARS.length).fill(false),
      aiRemaining: Array(GW_CHARS.length).fill(true),
      askedByMe: [],
      askedByAi: [],
      turn: firstTurn || 'me',
      phase: (firstTurn || 'me') === 'me' ? 'ask' : 'wait_enemy',
      accuseMode: false,
      pendingQuestion: null,
      history: [],
      winner: null,
      revealedEnemyId: null,
      statusMsg: (firstTurn || 'me') === 'me'
        ? '你先行！揀一條是非題發問，或者直接點「🎯 終極指認」'
        : '等待對手提問…'
    };
  }

  function gwBestSplitQuestion(remainingMask, alreadyAsked) {
    const active = GW_CHARS.filter((c, i) => remainingMask[i]);
    if (active.length <= 1) return null;
    const askedSet = new Set(alreadyAsked || []);
    let bestQ = null, bestDiff = 999;
    for (const q of GW_QUESTIONS) {
      if (askedSet.has(q.id)) continue;
      let yesCount = 0;
      for (const c of active) if (q.test(c)) yesCount++;
      if (yesCount === 0 || yesCount === active.length) continue;
      const diff = Math.abs(yesCount - (active.length - yesCount));
      if (diff < bestDiff) { bestDiff = diff; bestQ = q; }
    }
    return bestQ;
  }

  function aiChooseGuessWho(st, level) {
    const activeIndices = [];
    for (let i = 0; i < GW_CHARS.length; i++) if (st.aiRemaining[i]) activeIndices.push(i);
    if (activeIndices.length <= 1 || (level <= 2 && activeIndices.length <= 2 && Math.random() < 0.45)) {
      const pick = activeIndices[Math.floor(Math.random() * activeIndices.length)] || 0;
      return { action: 'accuse', charId: pick };
    }
    const best = gwBestSplitQuestion(st.aiRemaining, st.askedByAi);
    if (!best) {
      const pick = activeIndices[Math.floor(Math.random() * activeIndices.length)] || 0;
      return { action: 'accuse', charId: pick };
    }
    if (level <= 2 && Math.random() < 0.4) {
      const unasked = GW_QUESTIONS.filter(q => !st.askedByAi.includes(q.id));
      if (unasked.length) return { action: 'ask', qId: unasked[Math.floor(Math.random() * unasked.length)].id };
    }
    return { action: 'ask', qId: best.id };
  }

  function hintGuessWho(st) {
    const mask = st.myFlipped.map(f => !f);
    const left = mask.filter(Boolean).length;
    if (left <= 1) {
      const idx = mask.findIndex(Boolean);
      return { action: 'accuse', charId: idx >= 0 ? idx : 0, text: `只剩「${GW_CHARS[idx >= 0 ? idx : 0].name}」，按「🎯 終極指認」鎖定佢！` };
    }
    const best = gwBestSplitQuestion(mask, st.askedByMe);
    if (!best) return { action: 'accuse', charId: mask.findIndex(Boolean), text: '可以考慮直接「🎯 終極指認」喇！' };
    return { action: 'ask', qId: best.id, text: `建議問：「${best.text}」最有效排除一半角色！` };
  }

  /* ==========================================================================
   * 3. 🎖️ 迷你陸戰軍棋 (MINI JUNQI 6×8)
   * ========================================================================== */
  const JQ_COLS = 6;
  const JQ_ROWS = 8;
  const JQ_PIECES_DEF = [
    { type: '9', label: '司令', rank: 9, mobile: true },
    { type: '8', label: '軍長', rank: 8, mobile: true },
    { type: '7', label: '師長', rank: 7, mobile: true },
    { type: '6', label: '旅長', rank: 6, mobile: true },
    { type: '5', label: '團長', rank: 5, mobile: true },
    { type: '4', label: '營長', rank: 4, mobile: true },
    { type: '3', label: '連長', rank: 3, mobile: true },
    { type: '1', label: '工兵', rank: 1, mobile: true },
    { type: 'B', label: '炸彈', rank: 0, mobile: true },
    { type: 'M', label: '地雷', rank: 0, mobile: false },
    { type: 'M', label: '地雷', rank: 0, mobile: false },
    { type: 'F', label: '軍旗', rank: 0, mobile: false }
  ];

  const JQ_MAP = {};
  JQ_PIECES_DEF.forEach(d => { JQ_MAP[d.type] = d; });

  function jqIsCamp(c, r) {
    return (c === 1 || c === 4) && (r === 2 || r === 5);
  }

  function jqIsHQ(c, r) {
    return (c === 2 || c === 3) && (r === 0 || r === 7);
  }

  function jqMirrorCoord(c, r) {
    return { c: JQ_COLS - 1 - c, r: JQ_ROWS - 1 - r };
  }

  function jqShuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function jqRandomFormation(side) {
    // side 'me': rows 4..7; side 'enemy': rows 0..3
    const backRow = side === 'me' ? 7 : 0;
    const midBackRow = side === 'me' ? 6 : 1;
    const frontRows = side === 'me' ? [4, 5] : [2, 3];
    const pieces = [];
    const occupied = new Set();

    const hqCols = jqShuffle([2, 3]);
    const flagCol = hqCols[0];
    pieces.push({ id: `${side}_F`, side, type: 'F', c: flagCol, r: backRow, revealed: side === 'me' });
    occupied.add(`${flagCol},${backRow}`);

    // Place 2 mines on backRow or midBackRow
    const mineSlots = [];
    for (let c = 0; c < JQ_COLS; c++) {
      if (!occupied.has(`${c},${backRow}`)) mineSlots.push({ c, r: backRow });
      if (!jqIsCamp(c, midBackRow)) mineSlots.push({ c, r: midBackRow });
    }
    const chosenMines = jqShuffle(mineSlots).slice(0, 2);
    chosenMines.forEach((pt, idx) => {
      pieces.push({ id: `${side}_M${idx}`, side, type: 'M', c: pt.c, r: pt.r, revealed: side === 'me' });
      occupied.add(`${pt.c},${pt.r}`);
    });

    // Place remaining 9 pieces on rows 4..7 (or 0..3) excluding camps
    const otherSlots = [];
    const rows = [backRow, midBackRow, ...frontRows];
    for (const r of rows) {
      for (let c = 0; c < JQ_COLS; c++) {
        if (occupied.has(`${c},${r}`) || jqIsCamp(c, r)) continue;
        otherSlots.push({ c, r });
      }
    }
    const mobileDefs = JQ_PIECES_DEF.filter(d => d.type !== 'F' && d.type !== 'M');
    const chosenSlots = jqShuffle(otherSlots).slice(0, mobileDefs.length);
    mobileDefs.forEach((def, idx) => {
      const pt = chosenSlots[idx];
      pieces.push({ id: `${side}_${def.type}_${idx}`, side, type: def.type, c: pt.c, r: pt.r, revealed: side === 'me' });
      occupied.add(`${pt.c},${pt.r}`);
    });

    return pieces;
  }

  function jqResolveCombat(attType, defType) {
    if (defType === 'F') return 'flag';
    if (attType === 'B' || defType === 'B') return 'draw';
    if (defType === 'M') return attType === '1' ? 'att_win' : 'def_win';
    const aRank = (JQ_MAP[attType] && JQ_MAP[attType].rank) || 0;
    const dRank = (JQ_MAP[defType] && JQ_MAP[defType].rank) || 0;
    if (aRank > dRank) return 'att_win';
    if (aRank < dRank) return 'def_win';
    return 'draw';
  }

  function jqPieceAt(pieces, c, r) {
    return pieces.find(p => p.c === c && p.r === r) || null;
  }

  function jqGetValidMoves(st, piece) {
    if (!piece) return [];
    const def = JQ_MAP[piece.type];
    if (def && !def.mobile) return [];
    if (jqIsHQ(piece.c, piece.r) && piece.type === 'F') return [];

    const moves = [];
    const addTarget = (nc, nr) => {
      if (nc < 0 || nc >= JQ_COLS || nr < 0 || nr >= JQ_ROWS) return false;
      const occ = jqPieceAt(st.pieces, nc, nr);
      if (occ) {
        if (occ.side === piece.side) return false;
        if (jqIsCamp(nc, nr)) return false; // Safe camp protects defender!
        moves.push({ c: nc, r: nr, attack: true });
        return false;
      }
      moves.push({ c: nc, r: nr, attack: false });
      return true;
    };

    const ortho = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dc, dr] of ortho) {
      const empty = addTarget(piece.c + dc, piece.r + dr);
      // 工兵 can sprint 2 cells along an empty orthogonal path!
      if (empty && piece.type === '1') {
        addTarget(piece.c + dc * 2, piece.r + dr * 2);
      }
    }
    // Diagonal entry/exit for Safe Camps
    const diags = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (const [dc, dr] of diags) {
      const nc = piece.c + dc, nr = piece.r + dr;
      if (nc >= 0 && nc < JQ_COLS && nr >= 0 && nr >= 0 && nr < JQ_ROWS) {
        if (jqIsCamp(piece.c, piece.r) || jqIsCamp(nc, nr)) {
          addTarget(nc, nr);
        }
      }
    }
    return moves;
  }

  function jqHasAnyMove(st, side) {
    for (const p of st.pieces) {
      if (p.side !== side) continue;
      if (jqGetValidMoves(st, p).length > 0) return true;
    }
    return false;
  }

  function createJunqiState(isP2P, firstTurn) {
    const myPieces = jqRandomFormation('me');
    const enemyPieces = isP2P ? [] : jqRandomFormation('enemy');
    return {
      phase: 'setup',
      isP2P: Boolean(isP2P),
      pieces: [...myPieces, ...enemyPieces],
      myReady: false,
      enemyReady: !isP2P,
      selected: null,
      validMoves: [],
      turn: firstTurn || 'me',
      winner: null,
      lastMove: null,
      lastCombat: null,
      statusMsg: '排陣階段：點兩隻己方棋子可對調位置（或按「🎲 隨機排陣」），完成後按「✅ 開戰」'
    };
  }

  function aiChooseJunqi(st, level) {
    const all = [];
    for (const p of st.pieces) {
      if (p.side !== 'enemy') continue;
      const ms = jqGetValidMoves(st, p);
      for (const m of ms) all.push({ from: { c: p.c, r: p.r }, to: { c: m.c, r: m.r }, piece: p, attack: m.attack });
    }
    if (!all.length) return null;
    if (level <= 1) return all[Math.floor(Math.random() * all.length)];

    let best = null, bestScore = -1e9;
    for (const mv of all) {
      let sc = Math.random() * (6 - level) * 4;
      const pRank = (JQ_MAP[mv.piece.type] && JQ_MAP[mv.piece.type].rank) || 0;
      if (mv.attack) {
        const target = jqPieceAt(st.pieces, mv.to.c, mv.to.r);
        if (target) {
          // Fair AI: knows revealed pieces; only probes unrevealed smartly
          if (target.revealed) {
            const res = jqResolveCombat(mv.piece.type, target.type);
            if (res === 'flag') sc += 999;
            else if (res === 'att_win') sc += 42 + ((JQ_MAP[target.type] && JQ_MAP[target.type].rank) || 4) * 3;
            else if (res === 'draw') sc += (mv.piece.type === 'B' ? 28 : 6);
            else sc -= 35 + pRank * 3;
          } else {
            // Unrevealed enemy on back row (likely flag/mine) -> send 工兵 or 炸彈!
            if (mv.to.r === 7 && jqIsHQ(mv.to.c, mv.to.r)) sc += 65;
            else if (mv.to.r >= 6 && mv.piece.type === '1') sc += 32;
            else sc += 14 + (pRank >= 6 ? 8 : 4);
          }
        }
      } else {
        // Advance toward enemy HQ (row 7)
        sc += (mv.to.r - mv.from.r) * 7;
        if (jqIsCamp(mv.to.c, mv.to.r)) sc += 11;
      }
      if (sc > bestScore) { bestScore = sc; best = mv; }
    }
    return best;
  }

  function hintJunqi(st) {
    if (st.phase !== 'play') return null;
    const all = [];
    for (const p of st.pieces) {
      if (p.side !== 'me') continue;
      for (const m of jqGetValidMoves(st, p)) all.push({ from: { c: p.c, r: p.r }, to: { c: m.c, r: m.r }, piece: p, attack: m.attack });
    }
    if (!all.length) return null;
    let best = all[0], bestScore = -1e9;
    for (const mv of all) {
      let sc = (mv.from.r - mv.to.r) * 7 + Math.random() * 2;
      if (mv.attack) {
        if (mv.to.r === 0 && jqIsHQ(mv.to.c, mv.to.r)) sc += 75;
        else if (mv.to.r <= 1 && mv.piece.type === '1') sc += 34;
        else sc += 18;
      } else if (jqIsCamp(mv.to.c, mv.to.r)) sc += 12;
      if (sc > bestScore) { bestScore = sc; best = mv; }
    }
    return best;
  }

  /* ==========================================================================
   * 4. 🔐 密碼破譯大師 (MASTERMIND DUEL)
   * ========================================================================== */
  const MM_COLORS = [
    { id: 0, name: '紅', hex: '#ef4444', light: '#fca5a5', dark: '#991b1b' },
    { id: 1, name: '橙', hex: '#f59e0b', light: '#fde68a', dark: '#b45309' },
    { id: 2, name: '綠', hex: '#22c55e', light: '#bbf7d0', dark: '#15803d' },
    { id: 3, name: '藍', hex: '#3b82f6', light: '#bfdbfe', dark: '#1d4ed8' },
    { id: 4, name: '紫', hex: '#a855f7', light: '#e9d5ff', dark: '#6b21a8' },
    { id: 5, name: '粉', hex: '#ec4899', light: '#fbcfe8', dark: '#9d174d' }
  ];
  const MM_LEN = 4;
  const MM_MAX_ROUNDS = 10;

  function mmRandomCode() {
    return Array.from({ length: MM_LEN }, () => Math.floor(Math.random() * MM_COLORS.length));
  }

  function mmEvaluate(secret, guess) {
    let exact = 0;
    const sRem = [], gRem = [];
    for (let i = 0; i < MM_LEN; i++) {
      if (secret[i] === guess[i]) exact++;
      else { sRem.push(secret[i]); gRem.push(guess[i]); }
    }
    let colorOnly = 0;
    for (const g of gRem) {
      const idx = sRem.indexOf(g);
      if (idx !== -1) { colorOnly++; sRem.splice(idx, 1); }
    }
    return { exact, colorOnly };
  }

  function mmAllCodes() {
    const out = [];
    for (let a = 0; a < 6; a++)
      for (let b = 0; b < 6; b++)
        for (let c = 0; c < 6; c++)
          for (let d = 0; d < 6; d++) out.push([a, b, c, d]);
    return out;
  }

  function mmConsistentCandidates(guesses) {
    const all = mmAllCodes();
    if (!guesses || !guesses.length) return all;
    return all.filter(code => guesses.every(g => {
      const fb = mmEvaluate(code, g.guess);
      return fb.exact === g.exact && fb.colorOnly === g.colorOnly;
    }));
  }

  function createMastermindState(isP2P, firstTurn) {
    return {
      phase: 'setup',
      isP2P: Boolean(isP2P),
      mySecret: mmRandomCode(),
      enemySecret: isP2P ? null : mmRandomCode(),
      myReady: false,
      enemyReady: !isP2P,
      currentDraft: [],
      myGuesses: [],    // [{ guess: [..], exact, colorOnly }]
      enemyGuesses: [], // [{ guess: [..], exact, colorOnly }] (in P2P shows opponent's progress/feedback)
      turn: firstTurn || 'me',
      waitingFeedback: false,
      winner: null,
      revealedEnemySecret: null,
      statusMsg: '設定你的 4 粒秘密密碼（對方睇唔到），或按「🎲 隨機」後按「✅ 鎖定密碼」'
    };
  }

  function aiChooseMastermind(st, level) {
    if (st.enemyGuesses.length === 0) {
      return level >= 3 ? [0, 0, 1, 1] : mmRandomCode();
    }
    const cands = mmConsistentCandidates(st.enemyGuesses);
    if (!cands.length) return mmRandomCode();
    if (level <= 1 && Math.random() < 0.55) return mmRandomCode();
    if (level <= 2 && Math.random() < 0.3) return mmRandomCode();
    return cands[Math.floor(Math.random() * cands.length)];
  }

  function hintMastermind(st) {
    if (st.phase !== 'play') return null;
    if (st.myGuesses.length === 0) return [0, 0, 1, 2];
    const cands = mmConsistentCandidates(st.myGuesses);
    if (!cands.length) return mmRandomCode();
    return cands[Math.floor(Math.random() * cands.length)];
  }

  FCS.hidden = {
    // Battleship
    BS_SHIPS,
    bsEmptyGrid,
    bsShipCells,
    bsCanPlaceShip,
    bsRandomFleet,
    bsResolveShot,
    createBattleshipState,
    aiChooseBattleship,
    hintBattleship,
    // Guess Who
    GW_CHARS,
    GW_QUESTIONS,
    gwEvalQuestion,
    createGuessWhoState,
    aiChooseGuessWho,
    hintGuessWho,
    // Mini Junqi
    JQ_COLS,
    JQ_ROWS,
    JQ_PIECES_DEF,
    JQ_MAP,
    jqIsCamp,
    jqIsHQ,
    jqMirrorCoord,
    jqRandomFormation,
    jqResolveCombat,
    jqPieceAt,
    jqGetValidMoves,
    jqHasAnyMove,
    createJunqiState,
    aiChooseJunqi,
    hintJunqi,
    // Mastermind
    MM_COLORS,
    MM_LEN,
    MM_MAX_ROUNDS,
    mmRandomCode,
    mmEvaluate,
    createMastermindState,
    aiChooseMastermind,
    hintMastermind
  };
})(window.FCS = window.FCS || {});
