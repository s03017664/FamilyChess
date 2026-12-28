/* ============================================================================
 * 親子棋館 v3.1.0 — Card, Party & 2–6 Player Family Games Engine + 5-Level AI
 * 9. 失落的城市 (Lost Cities)  10. 點格棋 (Dots & Boxes 2–5P)
 * 12. 中國跳棋 (Chinese Checkers 2–6P · Race & 💥 Capture Mode)
 * 13. 大食細 (Gobblet Gobblers 2–3P)  14. 奇幻蛇梯大冒險 (Snakes & Ladders 2–5P)
 * 15. 迷你親子飛行棋 (Ludo Express 2–4P)
 * ============================================================================ */
(function (FCS) {
  'use strict';

  const { aiNoise, aiPickWithLevel } = FCS.aiUtils;

  // 6 Vivid Distinct Player Colors for 2–6P Party Games
  const PARTY_PLAYERS = [
    { name: '紅方', color: '#dc2626', light: 'rgba(239,68,68,0.28)',  glow: '#f87171', initial: '紅', hexLight: '#fecaca', hexDark: '#7f1d1d' },
    { name: '藍方', color: '#2563eb', light: 'rgba(59,130,246,0.28)', glow: '#60a5fa', initial: '藍', hexLight: '#bfdbfe', hexDark: '#1e3a8a' },
    { name: '綠方', color: '#16a34a', light: 'rgba(34,197,94,0.28)',  glow: '#4ade80', initial: '綠', hexLight: '#bbf7d0', hexDark: '#14532d' },
    { name: '橙方', color: '#ea580c', light: 'rgba(249,115,22,0.28)', glow: '#fb923c', initial: '橙', hexLight: '#fed7aa', hexDark: '#7c2d12' },
    { name: '紫方', color: '#9333ea', light: 'rgba(168,85,247,0.28)', glow: '#c084fc', initial: '紫', hexLight: '#e9d5ff', hexDark: '#581c87' },
    { name: '青方', color: '#0891b2', light: 'rgba(6,182,212,0.28)',  glow: '#22d3ee', initial: '青', hexLight: '#cffafe', hexDark: '#164e63' }
  ];

  // ==================== 9. 失落的城市 (LOST CITIES) ====================
  const LC_SUITS = [
    { key: 'yellow', name: '埃及黃金沙漠', short: '沙漠', bg: '#eab308', dark: '#854d0e', light: '#fef9c3', border: '#ca8a04', text: '#422006', asset: 'lc_yellow' },
    { key: 'blue',   name: '亞特蘭蒂斯',   short: '深海', bg: '#0284c7', dark: '#0c4a6e', light: '#e0f2fe', border: '#0369a1', text: '#082f49', asset: 'lc_blue' },
    { key: 'white',  name: '喜馬拉雅雪峰', short: '雪峰', bg: '#cbd5e1', dark: '#334155', light: '#f8fafc', border: '#64748b', text: '#0f172a', asset: 'lc_white' },
    { key: 'green',  name: '瑪雅熱帶雨林', short: '雨林', bg: '#16a34a', dark: '#14532d', light: '#dcfce7', border: '#15803d', text: '#052e16', asset: 'lc_green' },
    { key: 'red',    name: '古代熔岩火山', short: '火山', bg: '#dc2626', dark: '#7f1d1d', light: '#fee2e2', border: '#b91c1c', text: '#450a0a', asset: 'lc_red' }
  ];
  const LC_SUIT_INDEX = { yellow: 0, blue: 1, white: 2, green: 3, red: 4 };

  function lcSortHand(hand) {
    hand.sort((a, b) => (LC_SUIT_INDEX[a.suit] - LC_SUIT_INDEX[b.suit]) || (a.val - b.val));
  }

  function createLostCitiesState() {
    let id = 1;
    const deck = [];
    for (const s of LC_SUITS) {
      for (let w = 0; w < 3; w++) deck.push({ id: id++, suit: s.key, val: 0, isWager: true });
      for (let v = 2; v <= 10; v++) deck.push({ id: id++, suit: s.key, val: v, isWager: false });
    }
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const hands = { p1: deck.splice(0, 8), p2: deck.splice(0, 8) };
    lcSortHand(hands.p1); lcSortHand(hands.p2);
    const mkCols = () => ({ yellow: [], blue: [], white: [], green: [], red: [] });
    return {
      deck, hands,
      expeditions: { p1: mkCols(), p2: mkCols() },
      discards: mkCols(),
      turn: 'p1', phase: 'play',
      selectedCardId: null, justDiscardedSuit: null, handHidden: false,
      lastActionText: '請從下方手牌揀 1 張投入探險或棄牌',
      history: [], replayFrames: [], gameOver: false, winner: null,
      timerRunning: false, turnStartTs: 0, finalElapsed: 0,
      lastMoveDurationSec: { p1: null, p2: null }
    };
  }

  function lcCanPlayToExpedition(col, card) {
    if (col.length === 0) return true;
    const top = col[col.length - 1];
    if (card.isWager) return top.isWager;
    return card.val > top.val;
  }

  function lcScoreColumn(col) {
    if (!col || col.length === 0) return 0;
    let wagers = 0, sum = 0;
    for (const c of col) { if (c.isWager) wagers++; else sum += c.val; }
    let pts = (sum - 20) * (1 + wagers);
    if (col.length >= 8) pts += 20;
    return pts;
  }

  function lcTotalScore(exps) {
    return LC_SUITS.reduce((acc, s) => acc + lcScoreColumn(exps[s.key]), 0);
  }

  function aiChooseLostCities(st, slot, level) {
    const hand = st.hands[slot], exps = st.expeditions[slot], oppSlot = slot === 'p1' ? 'p2' : 'p1';
    if (st.phase === 'play') {
      const cands = [];
      for (const card of hand) {
        const col = exps[card.suit], sObj = LC_SUITS[LC_SUIT_INDEX[card.suit]];
        if (lcCanPlayToExpedition(col, card)) {
          const sameSuitInHand = hand.filter(x => x.suit === card.suit);
          const handSum = sameSuitInHand.reduce((a, b) => a + (b.isWager ? 0 : b.val), 0);
          let sc = 0;
          if (col.length > 0) {
            const gap = card.isWager ? 0 : (card.val - col[col.length - 1].val);
            sc = 46 - gap * 3.5 + (card.isWager ? 10 : card.val * 1.5);
            if (col.length === 7) sc += 32;
          } else {
            const enoughSupport = handSum >= 14 || sameSuitInHand.length >= 3;
            sc = (enoughSupport && st.deck.length > 9) ? (30 + handSum - (card.isWager ? 0 : card.val)) : (-26 - card.val);
          }
          sc += aiNoise(level, 26);
          cands.push({ lcAction: 'play', cardId: card.id, suit: card.suit, score: sc, reason: `將【${sObj.short} ${card.isWager ? '🤝加倍' : card.val}】投入探險列` });
        }
        let dsc = 10 - card.val * 1.2;
        if (exps[card.suit].length > 0 && !lcCanPlayToExpedition(exps[card.suit], card)) dsc += 36;
        const oppCol = st.expeditions[oppSlot][card.suit];
        if (level >= 3 && oppCol.length > 0 && lcCanPlayToExpedition(oppCol, card)) dsc -= (16 + card.val * 1.9);
        dsc += aiNoise(level, 24);
        cands.push({ lcAction: 'discard', cardId: card.id, suit: card.suit, score: dsc, reason: `棄置【${sObj.short} ${card.isWager ? '🤝加倍' : card.val}】騰出手牌空間` });
      }
      return aiPickWithLevel(cands, level);
    } else {
      const cands = [{ lcDraw: 'deck', score: 16 + aiNoise(level, 14), reason: '從中央抽牌堆抽新牌' }];
      for (const s of LC_SUITS) {
        if (s.key === st.justDiscardedSuit) continue;
        const pile = st.discards[s.key];
        if (!pile || pile.length === 0) continue;
        const top = pile[pile.length - 1], col = exps[s.key];
        if (col.length > 0 && lcCanPlayToExpedition(col, top)) {
          const gap = top.isWager ? 0 : (top.val - col[col.length - 1].val);
          const sc = 40 - gap * 2.5 + top.val * 1.7 + aiNoise(level, 18);
          cands.push({ lcDraw: s.key, suit: s.key, score: sc, reason: `從棄牌堆撿取【${s.short} ${top.isWager ? '🤝' : top.val}】延續探險！` });
        }
      }
      return aiPickWithLevel(cands, level);
    }
  }

  // ==================== 10. 點格棋 (DOTS & BOXES — 2 TO 5 PLAYERS + DYNAMIC GRID) ====================
  function createDotsBoxesState(playerCount = 2) {
    const pc = Math.max(2, Math.min(5, playerCount || 2));
    // 2–3P: 5×5 dots (16 boxes), 4P: 6×6 dots (25 boxes), 5P: 7×7 dots (36 boxes)
    const n = pc <= 3 ? 5 : (pc === 4 ? 6 : 7);
    return {
      dots: n,
      playerCount: pc,
      hEdges: Array.from({ length: n }, () => Array(n - 1).fill(-1)),
      vEdges: Array.from({ length: n - 1 }, () => Array(n).fill(-1)),
      boxes: Array.from({ length: n - 1 }, () => Array(n - 1).fill(-1)),
      scores: Array(pc).fill(0),
      turn: 0, lastEdge: null,
      history: [], replayFrames: [], gameOver: false, winner: null,
      timerRunning: false, turnStartTs: 0, finalElapsed: 0,
      lastMoveDurationSec: { p1: null, p2: null }
    };
  }

  function dotsCountBoxSides(st, br, bc) {
    let cnt = 0;
    if (st.hEdges[br][bc] >= 0) cnt++;
    if (st.hEdges[br + 1][bc] >= 0) cnt++;
    if (st.vEdges[br][bc] >= 0) cnt++;
    if (st.vEdges[br][bc + 1] >= 0) cnt++;
    return cnt;
  }

  function aiChooseDotsBoxes(st, level) {
    const n = st.dots, cands = [];
    const evalEdge = (type, r, c) => {
      if (type === 'h') st.hEdges[r][c] = 9; else st.vEdges[r][c] = 9;
      let completed = 0, gaveThird = 0;
      const adj = [];
      if (type === 'h') {
        if (r > 0) adj.push([r - 1, c]);
        if (r < n - 1) adj.push([r, c]);
      } else {
        if (c > 0) adj.push([r, c - 1]);
        if (c < n - 1) adj.push([r, c]);
      }
      for (const [br, bc] of adj) {
        const sides = dotsCountBoxSides(st, br, bc);
        if (sides === 4) completed++;
        else if (sides === 3) gaveThird++;
      }
      if (type === 'h') st.hEdges[r][c] = -1; else st.vEdges[r][c] = -1;
      const sc = completed * 130 - gaveThird * (level >= 3 ? 68 : 24) + aiNoise(level, 28);
      const reason = completed > 0 ? `連上此邊即時搶佔 ${completed} 格並再行一步！`
        : (gaveThird === 0 ? '安全連線，唔會送格畀對手' : '被迫開格，盡量減少失分');
      return { edge: { type, r, c }, score: sc, reason };
    };
    for (let r = 0; r < n; r++) for (let c = 0; c < n - 1; c++) if (st.hEdges[r][c] < 0) cands.push(evalEdge('h', r, c));
    for (let r = 0; r < n - 1; r++) for (let c = 0; c < n; c++) if (st.vEdges[r][c] < 0) cands.push(evalEdge('v', r, c));
    return aiPickWithLevel(cands, level);
  }

  // ==================== 12. 中國跳棋 (CHINESE CHECKERS — 2–6P · RACE & 💥 CAPTURE MODE) ====================
  const CC_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]];
  const CC_HOLES = [];
  const CC_HOLE_MAP = {};

  (function buildChineseCheckersStar() {
    for (let q = -6; q <= 6; q++) {
      for (let r = -6; r <= 6; r++) {
        const s = -q - r;
        if (Math.abs(s) > 6) continue;
        const ok = (Math.abs(q) <= 3 && Math.abs(r) <= 3)
          || (Math.abs(r) <= 3 && Math.abs(s) <= 3)
          || (Math.abs(s) <= 3 && Math.abs(q) <= 3);
        if (!ok) continue;
        let corner = -1;
        if (r >= 4) corner = 0;       // Bottom (6 o'clock)
        else if (r <= -4) corner = 3; // Top (12 o'clock)
        else if (s >= 4) corner = 1;  // Top-Left (10 o'clock)
        else if (s <= -4) corner = 4; // Bottom-Right (4 o'clock)
        else if (q >= 4) corner = 2;  // Top-Right (2 o'clock)
        else if (q <= -4) corner = 5; // Bottom-Left (8 o'clock)
        const key = `${q},${r}`;
        const h = { q, r, s, key, corner };
        CC_HOLES.push(h);
        CC_HOLE_MAP[key] = h;
      }
    }
  })();

  // Opposite target tips & corners for ALL 6 corners!
  const CC_GOAL_CORNER = { 0: 3, 3: 0, 1: 4, 4: 1, 2: 5, 5: 2 };
  const CC_TARGET_TIP = {
    0: { q: 3,  r: -6, s: 3 },  // Goal Top tip
    3: { q: -3, r: 6,  s: -3 }, // Goal Bottom tip
    1: { q: 3,  r: 3,  s: -6 }, // Goal Bottom-Right tip
    4: { q: -3, r: -3, s: 6 },  // Goal Top-Left tip
    2: { q: -6, r: 3,  s: 3 },  // Goal Bottom-Left tip
    5: { q: 6,  r: -3, s: -3 }  // Goal Top-Right tip
  };

  // Symmetric star corner assignment by playerCount (2..6)
  const CC_CORNERS_BY_COUNT = {
    2: [0, 3],
    3: [0, 1, 2],
    4: [0, 3, 1, 4],
    5: [0, 1, 3, 2, 4],
    6: [0, 5, 1, 3, 2, 4]
  };

  function ccHexDist(a, b) {
    const as = -a.q - a.r, bs = -b.q - b.r;
    return Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs(as - bs));
  }

  function createChineseCheckersState(playerCount = 2, ruleMode = 'race') {
    const pc = Math.max(2, Math.min(6, playerCount || 2));
    const mode = ruleMode === 'capture' ? 'capture' : 'race';
    let id = 1;
    const pieces = [];
    const startCorners = CC_CORNERS_BY_COUNT[pc] || [0, 3];

    if (mode === 'race') {
      startCorners.forEach((cornerIdx, owner) => {
        CC_HOLES.filter(h => h.corner === cornerIdx).forEach(h => {
          pieces.push({ id: id++, owner, q: h.q, r: h.r, startCorner: cornerIdx, goalCorner: CC_GOAL_CORNER[cornerIdx] });
        });
      });
    } else {
      // 💥 Capture Mode (經典食棋): Fill all 36 holes around the empty center (0,0) of the inner hexagon!
      // Rich symmetrical color mosaic across the 6 marble colors so jump-combos begin immediately on Turn 1!
      const innerHoles = CC_HOLES.filter(h => h.corner === -1 && !(h.q === 0 && h.r === 0));
      innerHoles.forEach((h, idx) => {
        const colorIdx = ((Math.abs(h.q) + Math.abs(h.r) * 2 + idx) % pc);
        pieces.push({ id: id++, owner: colorIdx, q: h.q, r: h.r, startCorner: -1, goalCorner: -1 });
      });
    }

    return {
      playerCount: pc,
      ruleMode: mode,
      playerCorners: startCorners,
      pieces,
      scores: Array(pc).fill(0),
      comboCount: 0,
      mustChainPieceId: null,
      turn: 0,
      selectedId: null,
      validMoves: [],
      lastMove: null,
      history: [], replayFrames: [], gameOver: false, winner: null,
      timerRunning: false, turnStartTs: 0, finalElapsed: 0,
      lastMoveDurationSec: { p1: null, p2: null }
    };
  }

  // Race mode: 1-step adjacent OR BFS multi-hop over any marble (non-capturing)
  function ccGetRaceMoves(piece, pieces) {
    const occ = new Set(pieces.map(p => `${p.q},${p.r}`));
    const moves = [];
    const seen = new Set([`${piece.q},${piece.r}`]);

    for (const [dq, dr] of CC_DIRS) {
      const nq = piece.q + dq, nr = piece.r + dr, k = `${nq},${nr}`;
      if (CC_HOLE_MAP[k] && !occ.has(k)) {
        seen.add(k);
        moves.push({ q: nq, r: nr, kind: 'step', jumps: 0, path: [{ q: piece.q, r: piece.r }, { q: nq, r: nr }] });
      }
    }
    const queue = [{ q: piece.q, r: piece.r, jumps: 0, path: [{ q: piece.q, r: piece.r }] }];
    while (queue.length > 0) {
      const cur = queue.shift();
      for (const [dq, dr] of CC_DIRS) {
        const mq = cur.q + dq, mr = cur.r + dr, jq = cur.q + dq * 2, jr = cur.r + dr * 2;
        const mk = `${mq},${mr}`, jk = `${jq},${jr}`;
        if (occ.has(mk) && CC_HOLE_MAP[jk] && !occ.has(jk) && !seen.has(jk)) {
          seen.add(jk);
          const nextPath = cur.path.concat([{ q: jq, r: jr }]);
          const mv = { q: jq, r: jr, kind: 'jump', jumps: cur.jumps + 1, path: nextPath };
          moves.push(mv);
          queue.push({ q: jq, r: jr, jumps: cur.jumps + 1, path: nextPath });
        }
      }
    }
    return moves;
  }

  // Capture mode: immediate single jump-captures from `piece` (each hop captures the jumped marble!)
  function ccGetCaptureMoves(piece, pieces) {
    const byPos = new Map(pieces.map(p => [`${p.q},${p.r}`, p]));
    const moves = [];
    for (const [dq, dr] of CC_DIRS) {
      const mq = piece.q + dq, mr = piece.r + dr;
      const jq = piece.q + dq * 2, jr = piece.r + dr * 2;
      const mid = byPos.get(`${mq},${mr}`);
      const jk = `${jq},${jr}`;
      if (mid && CC_HOLE_MAP[jk] && !byPos.has(jk)) {
        moves.push({
          q: jq, r: jr, kind: 'capture', jumps: 1,
          captureId: mid.id, capQ: mq, capR: mr,
          path: [{ q: piece.q, r: piece.r }, { q: jq, r: jr }]
        });
      }
    }
    return moves;
  }

  function ccGetValidMoves(st, piece) {
    if (st.ruleMode === 'capture') {
      if (st.mustChainPieceId !== null && piece.id !== st.mustChainPieceId) return [];
      return ccGetCaptureMoves(piece, st.pieces);
    }
    if (piece.owner !== st.turn) return [];
    return ccGetRaceMoves(piece, st.pieces);
  }

  function ccAnyCaptureAvailable(st) {
    return st.pieces.some(p => ccGetCaptureMoves(p, st.pieces).length > 0);
  }

  function ccCheckRaceWinner(st, owner) {
    const mine = st.pieces.filter(p => p.owner === owner);
    return mine.length > 0 && mine.every(p => {
      const h = CC_HOLE_MAP[`${p.q},${p.r}`];
      return h && h.corner === p.goalCorner;
    });
  }

  // Evaluate best multi-jump combo depth for Capture AI (capped DFS for blazing speed)
  function ccMaxChainAfter(pieces, pieceId, depthLeft) {
    if (depthLeft <= 0) return 0;
    const p = pieces.find(x => x.id === pieceId);
    if (!p) return 0;
    const jumps = ccGetCaptureMoves(p, pieces);
    if (jumps.length === 0) return 0;
    let best = 0;
    for (const mv of jumps) {
      const next = pieces.filter(x => x.id !== mv.captureId)
        .map(x => x.id === pieceId ? { ...x, q: mv.q, r: mv.r } : x);
      const sub = 1 + ccMaxChainAfter(next, pieceId, depthLeft - 1);
      if (sub > best) best = sub;
    }
    return best;
  }

  function aiChooseChineseCheckers(st, owner, level) {
    if (st.ruleMode === 'capture') {
      const pool = st.mustChainPieceId !== null
        ? st.pieces.filter(p => p.id === st.mustChainPieceId)
        : st.pieces;
      const cands = [];
      const searchDepth = level >= 4 ? 4 : (level >= 2 ? 2 : 1);
      for (const p of pool) {
        for (const mv of ccGetCaptureMoves(p, st.pieces)) {
          const next = st.pieces.filter(x => x.id !== mv.captureId)
            .map(x => x.id === p.id ? { ...x, q: mv.q, r: mv.r } : x);
          const extraCombo = ccMaxChainAfter(next, p.id, searchDepth);
          const totalChain = 1 + extraCombo;
          // At high level, also prefer leaving fewer combo setups for next opponent
          const centerBias = 4 - ccHexDist(mv, { q: 0, r: 0 });
          let sc = totalChain * 45 + centerBias * 2 + aiNoise(level, 32);
          const reason = totalChain >= 3 ? `超強連食路線！可連食 ${totalChain} 粒波子！`
            : (totalChain === 2 ? '連食 ×2 步法！一口氣連食兩粒波子！' : '跳過相鄰波子食子得分 (+1 分)');
          cands.push({ piece: p, move: mv, score: sc, fromQ: p.q, fromR: p.r, toQ: mv.q, toR: mv.r, reason });
        }
      }
      return aiPickWithLevel(cands, level);
    }

    // Race mode AI (supports all 6 corners!)
    const mine = st.pieces.filter(p => p.owner === owner);
    if (mine.length === 0) return null;
    const tip = CC_TARGET_TIP[mine[0].startCorner];
    const goalCorner = mine[0].goalCorner;

    const cands = [];
    for (const p of mine) {
      const curDist = ccHexDist(p, tip);
      const inGoalNow = CC_HOLE_MAP[`${p.q},${p.r}`].corner === goalCorner;
      for (const mv of ccGetRaceMoves(p, st.pieces)) {
        const nextDist = ccHexDist(mv, tip);
        const inGoalNext = CC_HOLE_MAP[`${mv.q},${mv.r}`].corner === goalCorner;
        let sc = (curDist - nextDist) * 20 + curDist * 1.6;
        if (!inGoalNow && inGoalNext) sc += 26;
        if (inGoalNow && !inGoalNext) sc -= 44;
        if (mv.jumps >= 2) sc += mv.jumps * 6;
        const allIn = mine.every(x => {
          const h = x.id === p.id ? CC_HOLE_MAP[`${mv.q},${mv.r}`] : CC_HOLE_MAP[`${x.q},${x.r}`];
          return h && h.corner === goalCorner;
        });
        if (allIn) sc += 100000;
        sc += aiNoise(level, 22);
        const reason = allIn ? '最後一躍全部波子進駐對岸奪冠！'
          : (mv.jumps >= 2 ? `施展 ${mv.jumps} 連環飛跳一口氣跨進大步！`
            : (mv.jumps === 1 ? '跳過波子快速向前推進！' : '穩步向目標星角推進'));
        cands.push({ piece: p, move: mv, score: sc, fromQ: p.q, fromR: p.r, toQ: mv.q, toR: mv.r, reason });
      }
    }
    return aiPickWithLevel(cands, level);
  }

  // ==================== 13. 大食細井字棋 (GOBBLET GOBBLERS — 2–3P) ====================
  function createGobbletState(playerCount = 2) {
    const pc = Math.max(2, Math.min(3, playerCount || 2));
    const size = pc === 3 ? 4 : 3;
    const reserves = [];
    for (let p = 0; p < pc; p++) reserves.push([3, 3, 2, 2, 1, 1]);
    return {
      playerCount: pc, size,
      board: Array.from({ length: size }, () => Array.from({ length: size }, () => [])),
      reserves, turn: 0,
      selectedReserve: null, selectedCell: null, lastMove: null, winLine: null,
      history: [], replayFrames: [], gameOver: false, winner: null,
      timerRunning: false, turnStartTs: 0, finalElapsed: 0,
      lastMoveDurationSec: { p1: null, p2: null }
    };
  }
  function gobTop(board, c, r) { const stack = board[r][c]; return stack.length > 0 ? stack[stack.length - 1] : null; }
  function gobCanPlace(board, c, r, pieceSize) { const top = gobTop(board, c, r); return !top || pieceSize > top.size; }
  function gobFindWinLines(board) {
    const n = board.length, wins = [], dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const t0 = gobTop(board, c, r); if (!t0) continue;
      for (const [dc, dr] of dirs) {
        const c1 = c + dc, r1 = r + dr, c2 = c + dc * 2, r2 = r + dr * 2;
        if (c2 < 0 || c2 >= n || r2 < 0 || r2 >= n) continue;
        const t1 = gobTop(board, c1, r1), t2 = gobTop(board, c2, r2);
        if (t1 && t2 && t1.owner === t0.owner && t2.owner === t0.owner) {
          wins.push({ owner: t0.owner, line: [{ c, r }, { c: c1, r: r1 }, { c: c2, r: r2 }] });
        }
      }
    }
    return wins;
  }
  function gobGetAllMoves(st, owner) {
    const n = st.size, moves = [];
    for (const sz of Array.from(new Set(st.reserves[owner]))) {
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        if (gobCanPlace(st.board, c, r, sz)) {
          const top = gobTop(st.board, c, r);
          moves.push({ kind: 'reserve', size: sz, toC: c, toR: r, gobble: Boolean(top), gobbledOwner: top ? top.owner : -1 });
        }
      }
    }
    for (let fr = 0; fr < n; fr++) for (let fc = 0; fc < n; fc++) {
      const top = gobTop(st.board, fc, fr);
      if (!top || top.owner !== owner) continue;
      for (let tr = 0; tr < n; tr++) for (let tc = 0; tc < n; tc++) {
        if (tc === fc && tr === fr) continue;
        if (gobCanPlace(st.board, tc, tr, top.size)) {
          const target = gobTop(st.board, tc, tr);
          moves.push({ kind: 'move', fromC: fc, fromR: fr, size: top.size, toC: tc, toR: tr, gobble: Boolean(target), gobbledOwner: target ? target.owner : -1 });
        }
      }
    }
    return moves;
  }
  function gobSimEval(board, owner) {
    const n = board.length, wins = gobFindWinLines(board);
    if (wins.find(w => w.owner !== owner)) return -100000;
    if (wins.find(w => w.owner === owner)) return 100000;
    let sc = 0;
    const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const top = gobTop(board, c, r);
      if (top) {
        const isCenter = (n === 3 && c === 1 && r === 1) || (n === 4 && (c === 1 || c === 2) && (r === 1 || r === 2));
        const val = top.size * 5 + (isCenter ? 10 : 0);
        sc += top.owner === owner ? val : -val;
      }
      for (const [dc, dr] of dirs) {
        const c2 = c + dc * 2, r2 = r + dr * 2;
        if (c2 < 0 || c2 >= n || r2 < 0 || r2 >= n) continue;
        const cells = [gobTop(board, c, r), gobTop(board, c + dc, r + dr), gobTop(board, c2, r2)];
        const myCnt = cells.filter(x => x && x.owner === owner).length;
        const opCnt = cells.filter(x => x && x.owner !== owner).length;
        if (myCnt === 2 && opCnt === 0) sc += 26;
        else if (opCnt === 2 && myCnt === 0) sc -= 32;
      }
    }
    return sc;
  }
  function aiChooseGobblet(st, owner, level) {
    const moves = gobGetAllMoves(st, owner);
    if (moves.length === 0) return null;
    const sizeName = { 1: '細', 2: '中', 3: '大' };
    const scored = moves.map(mv => {
      const simB = st.board.map(row => row.map(cell => cell.slice()));
      if (mv.kind === 'move') simB[mv.fromR][mv.fromC].pop();
      simB[mv.toR][mv.toC].push({ owner, size: mv.size });
      let sc = gobSimEval(simB, owner);
      if (mv.gobble && mv.gobbledOwner !== owner) sc += 14;
      if (mv.gobble && mv.gobbledOwner === owner) sc -= 12;
      sc -= mv.size * 1.2;
      sc += aiNoise(level, 30);
      const reason = sc > 50000 ? `落【${sizeName[mv.size]}棋】直接連成三子勝出！`
        : (mv.gobble && mv.gobbledOwner !== owner ? `用【${sizeName[mv.size]}棋】霸氣冚食對手棋子！`
          : (mv.kind === 'move' ? `調動場上【${sizeName[mv.size]}棋】轉移陣地` : `放入【${sizeName[mv.size]}棋】搶佔關鍵格`));
      return { move: mv, score: sc, fromC: mv.kind === 'move' ? mv.fromC : mv.toC, fromR: mv.kind === 'move' ? mv.fromR : mv.toR, toC: mv.toC, toR: mv.toR, reason };
    });
    return aiPickWithLevel(scored, level);
  }

  // ==================== 14. 奇幻蛇梯大冒險 (SNAKES & LADDERS — 2 TO 5 PLAYERS) ====================
  const SL_LADDERS = { 3: 14, 9: 22, 15: 26, 20: 31, 24: 34 };
  const SL_SNAKES  = { 17: 6, 25: 11, 29: 18, 32: 21, 35: 23 };

  function slTileToGrid(tile) {
    const idx = Math.max(0, Math.min(35, tile - 1));
    const rowFromBottom = Math.floor(idx / 6);
    const r = 5 - rowFromBottom;
    const colInRow = idx % 6;
    const c = (rowFromBottom % 2 === 0) ? colInRow : (5 - colInRow);
    return { c, r };
  }

  function createSnakesLaddersState(playerCount = 2) {
    const pc = Math.max(2, Math.min(5, playerCount || 2));
    return {
      playerCount: pc,
      positions: Array(pc).fill(1),
      turn: 0,
      lastDice: null,
      lastEvent: '按「🎲 擲骰子」開始奇幻大冒險！',
      history: [], replayFrames: [], gameOver: false, winner: null,
      timerRunning: false, turnStartTs: 0, finalElapsed: 0,
      lastMoveDurationSec: { p1: null, p2: null }
    };
  }

  function aiHintSnakesLadders(st) {
    const pos = st.positions[st.turn];
    let ladders = [], snakes = [], canWin = false;
    for (let d = 1; d <= 6; d++) {
      let target = pos + d;
      if (target > 36) target = 36 - (target - 36);
      if (target === 36) canWin = true;
      if (SL_LADDERS[target]) ladders.push(`${d}點(爬梯至${SL_LADDERS[target]})`);
      if (SL_SNAKES[target]) snakes.push(`${d}點(蛇滑至${SL_SNAKES[target]})`);
    }
    const reason = canWin ? `擲出 ${36 - pos} 點即可直接衝線奪冠！快按「🎲 擲骰子」！`
      : (ladders.length > 0 ? `好運貼士：擲中 ${ladders.join(' / ')} 可直飛捷徑！`
        : (snakes.length > 0 ? `小心 ${snakes.join('、')} 有頑皮蛇，快試手氣擲骰子！` : '前方暢通無阻，快按「🎲 擲骰子」衝刺！'));
    return { slRoll: true, reason };
  }

  // ==================== 15. 迷你親子飛行棋 (LUDO EXPRESS — 2–4P · 2 PLANES EACH) ====================
  // 32-tile clockwise perimeter on a 9×9 cross board!
  const LUDO_TRACK = [
    [3,8],[3,7],[3,6],[3,5],[2,5],[1,5],[0,5],[0,4], // 0..7   (0 = Red Launch, 7 = Blue Home Entrance)
    [0,3],[1,3],[2,3],[3,3],[3,2],[3,1],[3,0],[4,0], // 8..15  (8 = Blue Launch, 15 = Green Home Entrance)
    [5,0],[5,1],[5,2],[5,3],[6,3],[7,3],[8,3],[8,4], // 16..23 (16 = Green Launch, 23 = Orange Home Entrance)
    [8,5],[7,5],[6,5],[5,5],[5,6],[5,7],[5,8],[4,8]  // 24..31 (24 = Orange Launch, 31 = Red Home Entrance)
  ];
  // 4-step Home Runways leading into Center Trophy (4,4) (progress 32, 33, 34, 35)
  const LUDO_RUNWAYS = [
    [[4,7],[4,6],[4,5],[4,4]], // Seat 0 (Red, Bottom)
    [[1,4],[2,4],[3,4],[4,4]], // Seat 1 (Blue, Left)
    [[4,1],[4,2],[4,3],[4,4]], // Seat 2 (Green, Top)
    [[7,4],[6,4],[5,4],[4,4]]  // Seat 3 (Orange, Right)
  ];
  const LUDO_HANGARS = [
    [[1,7],[2,7]], // Seat 0 (Red, Bottom-Left)
    [[1,1],[2,1]], // Seat 1 (Blue, Top-Left)
    [[6,1],[7,1]], // Seat 2 (Green, Top-Right)
    [[6,7],[7,7]]  // Seat 3 (Orange, Bottom-Right)
  ];
  const LUDO_START_IDX = [0, 8, 16, 24];

  function createLudoState(playerCount = 2) {
    const pc = Math.max(2, Math.min(4, playerCount || 2));
    // In 2P mode, put P0 at Bottom-Left (quadrant 0) and P1 at Top-Right (quadrant 2) for symmetry!
    const quadrants = pc === 2 ? [0, 2] : (pc === 3 ? [0, 1, 2] : [0, 1, 2, 3]);
    let id = 1;
    const planes = [];
    for (let owner = 0; owner < pc; owner++) {
      const quad = quadrants[owner];
      for (let slot = 0; slot < 2; slot++) {
        planes.push({ id: id++, owner, quad, slot, progress: -1 }); // -1 = hangar, 0..31 = outer track, 32..34 = runway, 35 = home!
      }
    }
    return {
      playerCount: pc,
      quadrants,
      planes,
      turn: 0,
      phase: 'roll', // 'roll' | 'choose'
      diceVal: null,
      lastEvent: '按「🎲 擲骰子」起飛！擲出 5 或 6 可由基地起飛！',
      history: [], replayFrames: [], gameOver: false, winner: null,
      timerRunning: false, turnStartTs: 0, finalElapsed: 0,
      lastMoveDurationSec: { p1: null, p2: null }
    };
  }

  function ludoPlaneGridPos(plane) {
    if (plane.progress < 0) {
      const [c, r] = LUDO_HANGARS[plane.quad][plane.slot];
      return { c, r };
    }
    if (plane.progress <= 31) {
      const idx = (LUDO_START_IDX[plane.quad] + plane.progress) % 32;
      const [c, r] = LUDO_TRACK[idx];
      return { c, r, trackIdx: idx };
    }
    const runIdx = Math.min(3, plane.progress - 32);
    const [c, r] = LUDO_RUNWAYS[plane.quad][runIdx];
    return { c, r };
  }

  function ludoTileColor(trackIdx) {
    return trackIdx % 4; // 0=Red, 1=Blue, 2=Green, 3=Orange
  }

  function ludoGetMovablePlanes(st, owner, dice) {
    return st.planes.filter(p => {
      if (p.owner !== owner || p.progress >= 35) return false;
      if (p.progress === -1) return dice >= 5; // Kid-friendly: 5 or 6 launches!
      return true;
    });
  }

  function ludoSimulatePlaneMove(st, plane, dice) {
    let nextProg = plane.progress === -1 ? 0 : Math.min(35, plane.progress + dice);
    let jumped = false;
    let bumped = [];

    if (nextProg >= 1 && nextProg <= 27) {
      const tIdx = (LUDO_START_IDX[plane.quad] + nextProg) % 32;
      // Same-color jump! Matches player's visual color (plane.owner)
      if (ludoTileColor(tIdx) === plane.owner) {
        nextProg = Math.min(31, nextProg + 4);
        jumped = true;
      }
    }
    if (nextProg >= 0 && nextProg <= 31) {
      const finalTrack = (LUDO_START_IDX[plane.quad] + nextProg) % 32;
      bumped = st.planes.filter(other => {
        if (other.owner === plane.owner || other.progress < 0 || other.progress > 31) return false;
        return ((LUDO_START_IDX[other.quad] + other.progress) % 32) === finalTrack;
      });
    }
    return { nextProg, jumped, bumped };
  }

  function aiChooseLudo(st, owner, level) {
    if (st.phase === 'roll') {
      return { ludoRoll: true, reason: '快按「🎲 擲骰子」決定飛行步數！' };
    }
    const movable = ludoGetMovablePlanes(st, owner, st.diceVal);
    if (movable.length === 0) return null;
    const scored = movable.map(plane => {
      const sim = ludoSimulatePlaneMove(st, plane, st.diceVal);
      let sc = 10;
      if (sim.nextProg === 35) sc += 150;
      if (sim.bumped.length > 0) sc += 95 * sim.bumped.length;
      if (sim.jumped) sc += 55;
      if (plane.progress === -1) sc += 65; // Launching a plane is huge!
      if (sim.nextProg >= 32) sc += 40; // Entering safe home runway
      sc += sim.nextProg * 1.1 + aiNoise(level, 28);
      const reason = sim.nextProg === 35 ? `將 ${plane.slot + 1} 號飛機安全送達終點！`
        : (sim.bumped.length > 0 ? `用 ${plane.slot + 1} 號飛機撞返對手返基地！`
          : (sim.jumped ? `飛去同色格觸發「✈️ 同色飛躍」加速！`
            : (plane.progress === -1 ? `派出 ${plane.slot + 1} 號飛機起飛！` : `推進 ${plane.slot + 1} 號飛機衝向終點`)));
      return { planeId: plane.id, score: sc, reason };
    });
    return aiPickWithLevel(scored, level);
  }

  FCS.party = {
    PARTY_PLAYERS,
    LC_SUITS, LC_SUIT_INDEX, lcSortHand, createLostCitiesState, lcCanPlayToExpedition, lcScoreColumn, lcTotalScore, aiChooseLostCities,
    createDotsBoxesState, dotsCountBoxSides, aiChooseDotsBoxes,
    CC_HOLES, CC_HOLE_MAP, CC_DIRS, CC_CORNERS_BY_COUNT, createChineseCheckersState, ccGetValidMoves, ccGetCaptureMoves, ccAnyCaptureAvailable, ccCheckRaceWinner, aiChooseChineseCheckers,
    createGobbletState, gobTop, gobCanPlace, gobFindWinLines, gobGetAllMoves, aiChooseGobblet,
    SL_LADDERS, SL_SNAKES, slTileToGrid, createSnakesLaddersState, aiHintSnakesLadders,
    LUDO_TRACK, LUDO_RUNWAYS, LUDO_HANGARS, LUDO_START_IDX, createLudoState, ludoPlaneGridPos, ludoTileColor, ludoGetMovablePlanes, ludoSimulatePlaneMove, aiChooseLudo
  };
})(window.FCS = window.FCS || {});
