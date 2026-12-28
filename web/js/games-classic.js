/* ============================================================================
 * 親子棋館 v3.0.0 — Classic Strategy Games Engine & 5-Level AI
 * 1. 鬥獸棋 (Jungle)  2. 中國象棋 (Xiangqi)  3. 盲棋 (Banqi)  4. 國際象棋 (Chess)
 * ============================================================================ */
(function (FCS) {
  'use strict';

  // ==================== SHARED AI HELPERS ====================
  function aiNoise(level, scale) {
    const factors = { 1: 1.8, 2: 0.52, 3: 0.16, 4: 0.04, 5: 0 };
    return (Math.random() - 0.5) * scale * (factors[level] || 0);
  }
  function aiPickWithLevel(scoredMoves, level) {
    if (!scoredMoves || scoredMoves.length === 0) return null;
    scoredMoves.sort((a, b) => b.score - a.score);
    if (level === 1 && Math.random() < 0.7) {
      return scoredMoves[Math.floor(Math.random() * scoredMoves.length)];
    }
    if (level === 2 && scoredMoves.length > 1 && Math.random() < 0.34) {
      return scoredMoves[Math.floor(Math.random() * Math.min(4, scoredMoves.length))];
    }
    if (level === 3 && scoredMoves.length > 1 && Math.random() < 0.14) {
      return scoredMoves[Math.floor(Math.random() * Math.min(2, scoredMoves.length))];
    }
    return scoredMoves[0];
  }

  // ==================== 1. 鬥獸棋 (JUNGLE) ====================
  const ANIMALS = {
    8: { rank: 8, name: '象', title: '大象' },
    7: { rank: 7, name: '獅', title: '獅子' },
    6: { rank: 6, name: '虎', title: '老虎' },
    5: { rank: 5, name: '豹', title: '花豹' },
    4: { rank: 4, name: '狼', title: '野狼' },
    3: { rank: 3, name: '狗', title: '獵狗' },
    2: { rank: 2, name: '貓', title: '小貓' },
    1: { rank: 1, name: '鼠', title: '老鼠' }
  };
  const J_BLUE_TRAPS = [{ c: 2, r: 0 }, { c: 4, r: 0 }, { c: 3, r: 1 }];
  const J_RED_TRAPS  = [{ c: 2, r: 8 }, { c: 4, r: 8 }, { c: 3, r: 7 }];

  function jIsRiver(c, r) {
    return (r >= 3 && r <= 5) && ((c === 1 || c === 2) || (c === 4 || c === 5));
  }
  function jIsDen(c, r, side) {
    if (side === 'blue') return c === 3 && r === 0;
    if (side === 'red') return c === 3 && r === 8;
    return (c === 3 && r === 0) || (c === 3 && r === 8);
  }
  function jIsTrap(c, r, side) {
    if (side === 'blue') return J_BLUE_TRAPS.some(t => t.c === c && t.r === r);
    if (side === 'red') return J_RED_TRAPS.some(t => t.c === c && t.r === r);
    return J_BLUE_TRAPS.some(t => t.c === c && t.r === r) || J_RED_TRAPS.some(t => t.c === c && t.r === r);
  }

  function createJungleState() {
    let id = 1;
    const mk = (side, rank, c, r) => ({ id: id++, side, rank, c, r });
    return {
      pieces: [
        mk('blue', 7, 0, 0), mk('blue', 6, 6, 0), mk('blue', 3, 1, 1), mk('blue', 2, 5, 1),
        mk('blue', 1, 0, 2), mk('blue', 5, 2, 2), mk('blue', 4, 4, 2), mk('blue', 8, 6, 2),
        mk('red',  8, 0, 6), mk('red',  4, 2, 6), mk('red',  5, 4, 6), mk('red',  1, 6, 6),
        mk('red',  2, 1, 7), mk('red',  3, 5, 7), mk('red',  6, 0, 8), mk('red',  7, 6, 8)
      ],
      capturedP1: [], capturedP2: [], turn: 'red',
      selectedId: null, validMoves: [], lastMove: null,
      history: [], replayFrames: [], gameOver: false, winner: null,
      timerRunning: false, turnStartTs: 0, finalElapsed: 0,
      lastMoveDurationSec: { p1: null, p2: null }
    };
  }

  function jCanCapture(att, def, fc, fr, tc, tr) {
    if (!def || att.side === def.side) return false;
    // Rat cannot capture across water/land boundary
    if (jIsRiver(fc, fr) !== jIsRiver(tc, tr)) return false;
    // Enemy inside attacker's trap has strength 0
    if (jIsTrap(tc, tr, att.side)) return true;
    if (att.rank === 1 && def.rank === 8) return true;
    if (att.rank === 8 && def.rank === 1) return false;
    return att.rank >= def.rank;
  }

  function jGetValidMoves(piece, list) {
    const moves = [];
    for (const [dc, dr] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const nc = piece.c + dc, nr = piece.r + dr;
      if (nc < 0 || nc >= 7 || nr < 0 || nr >= 9 || jIsDen(nc, nr, piece.side)) continue;
      if (jIsRiver(nc, nr)) {
        if (piece.rank === 1) {
          const t = list.find(p => p.c === nc && p.r === nr);
          if (!t) moves.push({ c: nc, r: nr, kind: jIsRiver(piece.c, piece.r) ? 'swim' : 'splashIn', capture: null });
          else if (jCanCapture(piece, t, piece.c, piece.r, nc, nr)) moves.push({ c: nc, r: nr, kind: 'swim', capture: t });
        } else if (piece.rank === 7 || piece.rank === 6) {
          let jc = nc, jr = nr, blk = false;
          while (jc >= 0 && jc < 7 && jr >= 0 && jr < 9 && jIsRiver(jc, jr)) {
            if (list.find(p => p.c === jc && p.r === jr)) { blk = true; break; }
            jc += dc; jr += dr;
          }
          if (!blk && jc >= 0 && jc < 7 && jr >= 0 && jr < 9 && !jIsRiver(jc, jr) && !jIsDen(jc, jr, piece.side)) {
            const t = list.find(p => p.c === jc && p.r === jr);
            if (!t) moves.push({ c: jc, r: jr, kind: 'jump', capture: null });
            else if (jCanCapture(piece, t, piece.c, piece.r, jc, jr)) moves.push({ c: jc, r: jr, kind: 'jump', capture: t });
          }
        }
      } else {
        const t = list.find(p => p.c === nc && p.r === nr);
        const lv = jIsRiver(piece.c, piece.r);
        if (!t) moves.push({ c: nc, r: nr, kind: lv ? 'splashOut' : 'walk', capture: null });
        else if (jCanCapture(piece, t, piece.c, piece.r, nc, nr)) moves.push({ c: nc, r: nr, kind: lv ? 'splashOut' : 'walk', capture: t });
      }
    }
    return moves;
  }

  function aiEvalJungle(pieces, side) {
    const opp = side === 'red' ? 'blue' : 'red';
    const oppDen = opp === 'blue' ? { c: 3, r: 0 } : { c: 3, r: 8 };
    const myDen = side === 'red' ? { c: 3, r: 8 } : { c: 3, r: 0 };
    const vals = { 8: 92, 7: 86, 6: 74, 5: 50, 4: 38, 3: 30, 2: 20, 1: 44 };
    let score = 0;
    for (const p of pieces) {
      const v = vals[p.rank] || 10;
      if (p.side === side) {
        if (jIsDen(p.c, p.r, opp)) return 99999;
        const dOpp = Math.abs(p.c - oppDen.c) + Math.abs(p.r - oppDen.r);
        score += v + (12 - dOpp) * 2.5;
        if (jIsTrap(p.c, p.r, opp)) score -= 24;
      } else {
        if (jIsDen(p.c, p.r, side)) return -99999;
        const dMy = Math.abs(p.c - myDen.c) + Math.abs(p.r - myDen.r);
        score -= v + (12 - dMy) * 2.8;
      }
    }
    return score;
  }

  function aiChooseJungle(st, side, level) {
    const opp = side === 'red' ? 'blue' : 'red';
    const allMoves = [];
    for (const p of st.pieces.filter(x => x.side === side)) {
      for (const m of jGetValidMoves(p, st.pieces)) allMoves.push({ piece: p, move: m });
    }
    if (allMoves.length === 0) return null;
    const scored = allMoves.map(({ piece, move }) => {
      const next = st.pieces.filter(x => !move.capture || x.id !== move.capture.id)
        .map(x => x.id === piece.id ? { ...x, c: move.c, r: move.r } : x);
      let sc = aiEvalJungle(next, side);
      if (level >= 3 && sc < 90000) {
        let worst = Infinity;
        for (const ep of next.filter(x => x.side === opp)) {
          for (const em of jGetValidMoves(ep, next)) {
            const n2 = next.filter(x => !em.capture || x.id !== em.capture.id)
              .map(x => x.id === ep.id ? { ...x, c: em.c, r: em.r } : x);
            const s2 = aiEvalJungle(n2, side);
            if (s2 < worst) worst = s2;
          }
        }
        if (worst < Infinity) sc = worst;
      }
      sc += aiNoise(level, 32);
      const reason = move.capture
        ? `用${ANIMALS[piece.rank].title}食對方${ANIMALS[move.capture.rank].title}`
        : (jIsDen(move.c, move.r, opp) ? `用${ANIMALS[piece.rank].title}直入獸穴勝出！`
          : (move.kind === 'jump' ? `用${ANIMALS[piece.rank].title}跳河搶攻` : `移動${ANIMALS[piece.rank].title}推進佔位`));
      return { piece, move, score: sc, fromC: piece.c, fromR: piece.r, toC: move.c, toR: move.r, reason };
    });
    return aiPickWithLevel(scored, level);
  }

  // ==================== 2. 中國象棋 (XIANGQI) ====================
  const X_LABELS = {
    red:   { K: '帥', A: '仕', E: '相', H: '傌', R: '俥', C: '炮', P: '兵' },
    black: { K: '將', A: '士', E: '象', H: '馬', R: '車', C: '砲', P: '卒' }
  };
  const X_ORDER = { K: 7, R: 6, C: 5, H: 4, E: 3, A: 2, P: 1 };

  function createXiangqiState() {
    let id = 1;
    const mk = (side, type, c, r) => ({ id: id++, side, type, c, r });
    return {
      pieces: [
        mk('black', 'R', 0, 0), mk('black', 'H', 1, 0), mk('black', 'E', 2, 0), mk('black', 'A', 3, 0), mk('black', 'K', 4, 0),
        mk('black', 'A', 5, 0), mk('black', 'E', 6, 0), mk('black', 'H', 7, 0), mk('black', 'R', 8, 0),
        mk('black', 'C', 1, 2), mk('black', 'C', 7, 2),
        mk('black', 'P', 0, 3), mk('black', 'P', 2, 3), mk('black', 'P', 4, 3), mk('black', 'P', 6, 3), mk('black', 'P', 8, 3),
        mk('red',   'P', 0, 6), mk('red',   'P', 2, 6), mk('red',   'P', 4, 6), mk('red',   'P', 6, 6), mk('red',   'P', 8, 6),
        mk('red',   'C', 1, 7), mk('red',   'C', 7, 7),
        mk('red',   'R', 0, 9), mk('red',   'H', 1, 9), mk('red',   'E', 2, 9), mk('red',   'A', 3, 9), mk('red',   'K', 4, 9),
        mk('red',   'A', 5, 9), mk('red',   'E', 6, 9), mk('red',   'H', 7, 9), mk('red',   'R', 8, 9)
      ],
      capturedP1: [], capturedP2: [], turn: 'red',
      selectedId: null, validMoves: [], lastMove: null,
      history: [], replayFrames: [], gameOver: false, winner: null,
      timerRunning: false, turnStartTs: 0, finalElapsed: 0,
      lastMoveDurationSec: { p1: null, p2: null }
    };
  }

  function xGetPseudoMoves(piece, list) {
    const moves = [], at = (c, r) => list.find(p => p.c === c && p.r === r);
    const { side, type, c, r } = piece;
    if (type === 'K') {
      const rMin = side === 'red' ? 7 : 0, rMax = side === 'red' ? 9 : 2;
      [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([dc, dr]) => {
        const nc = c + dc, nr = r + dr;
        if (nc >= 3 && nc <= 5 && nr >= rMin && nr <= rMax) {
          const t = at(nc, nr);
          if (!t || t.side !== side) moves.push({ c: nc, r: nr, kind: 'walk', capture: t || null });
        }
      });
    } else if (type === 'A') {
      const rMin = side === 'red' ? 7 : 0, rMax = side === 'red' ? 9 : 2;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([dc, dr]) => {
        const nc = c + dc, nr = r + dr;
        if (nc >= 3 && nc <= 5 && nr >= rMin && nr <= rMax) {
          const t = at(nc, nr);
          if (!t || t.side !== side) moves.push({ c: nc, r: nr, kind: 'walk', capture: t || null });
        }
      });
    } else if (type === 'E') {
      const rMin = side === 'red' ? 5 : 0, rMax = side === 'red' ? 9 : 4;
      [[-2, -2], [2, -2], [-2, 2], [2, 2]].forEach(([dc, dr]) => {
        const nc = c + dc, nr = r + dr;
        if (nc >= 0 && nc < 9 && nr >= rMin && nr <= rMax && !at(c + dc / 2, r + dr / 2)) {
          const t = at(nc, nr);
          if (!t || t.side !== side) moves.push({ c: nc, r: nr, kind: 'walk', capture: t || null });
        }
      });
    } else if (type === 'H') {
      [[-1, -2, 0, -1], [1, -2, 0, -1], [-1, 2, 0, 1], [1, 2, 0, 1], [-2, -1, -1, 0], [-2, 1, -1, 0], [2, -1, 1, 0], [2, 1, 1, 0]].forEach(([dc, dr, lc, lr]) => {
        const nc = c + dc, nr = r + dr;
        if (nc >= 0 && nc < 9 && nr >= 0 && nr < 10 && !at(c + lc, r + lr)) {
          const t = at(nc, nr);
          if (!t || t.side !== side) moves.push({ c: nc, r: nr, kind: 'jump', capture: t || null });
        }
      });
    } else if (type === 'R') {
      [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([dc, dr]) => {
        let nc = c + dc, nr = r + dr;
        while (nc >= 0 && nc < 9 && nr >= 0 && nr < 10) {
          const t = at(nc, nr);
          if (!t) moves.push({ c: nc, r: nr, kind: 'walk', capture: null });
          else { if (t.side !== side) moves.push({ c: nc, r: nr, kind: 'walk', capture: t }); break; }
          nc += dc; nr += dr;
        }
      });
    } else if (type === 'C') {
      [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([dc, dr]) => {
        let nc = c + dc, nr = r + dr, jumped = false;
        while (nc >= 0 && nc < 9 && nr >= 0 && nr < 10) {
          const t = at(nc, nr);
          if (!jumped) { if (!t) moves.push({ c: nc, r: nr, kind: 'walk', capture: null }); else jumped = true; }
          else if (t) { if (t.side !== side) moves.push({ c: nc, r: nr, kind: 'jump', capture: t }); break; }
          nc += dc; nr += dr;
        }
      });
    } else if (type === 'P') {
      const fwd = side === 'red' ? -1 : 1;
      const crossed = side === 'red' ? (r <= 4) : (r >= 5);
      (crossed ? [[0, fwd], [-1, 0], [1, 0]] : [[0, fwd]]).forEach(([dc, dr]) => {
        const nc = c + dc, nr = r + dr;
        if (nc >= 0 && nc < 9 && nr >= 0 && nr < 10) {
          const t = at(nc, nr);
          if (!t || t.side !== side) moves.push({ c: nc, r: nr, kind: 'walk', capture: t || null });
        }
      });
    }
    return moves;
  }

  function xGeneralsFacing(list) {
    const rk = list.find(p => p.side === 'red' && p.type === 'K');
    const bk = list.find(p => p.side === 'black' && p.type === 'K');
    if (!rk || !bk || rk.c !== bk.c) return false;
    return !list.some(p => p.c === rk.c && p.r > Math.min(rk.r, bk.r) && p.r < Math.max(rk.r, bk.r));
  }

  function xIsInCheck(side, list) {
    if (xGeneralsFacing(list)) return true;
    const k = list.find(p => p.side === side && p.type === 'K');
    if (!k) return true;
    const opp = side === 'red' ? 'black' : 'red';
    return list.some(p => p.side === opp && xGetPseudoMoves(p, list).some(m => m.c === k.c && m.r === k.r));
  }

  function xGetValidMoves(piece, list) {
    return xGetPseudoMoves(piece, list).filter(m => {
      const sim = list.filter(p => !(m.capture && p.id === m.capture.id))
        .map(p => p.id === piece.id ? { ...p, c: m.c, r: m.r } : p);
      return !xIsInCheck(piece.side, sim);
    });
  }

  function xIsInsufficientMaterial(list) {
    // Only Kings, Advisors, Elephants left -> no side can cross river to attack
    return list.every(p => p.type === 'K' || p.type === 'A' || p.type === 'E');
  }

  function aiEvalXiangqi(pieces, side) {
    const vals = { K: 10000, R: 92, C: 50, H: 45, E: 22, A: 22, P: 12 };
    let score = 0;
    for (const p of pieces) {
      let v = vals[p.type] || 10;
      if (p.type === 'P') {
        const crossed = p.side === 'red' ? p.r <= 4 : p.r >= 5;
        if (crossed) v += 16;
      }
      v += (4 - Math.abs(p.c - 4)) * 0.9;
      score += (p.side === side ? v : -v);
    }
    return score;
  }

  function aiChooseXiangqi(st, side, level) {
    const opp = side === 'red' ? 'black' : 'red';
    const allMoves = [];
    for (const p of st.pieces.filter(x => x.side === side)) {
      for (const m of xGetValidMoves(p, st.pieces)) {
        const next = st.pieces.filter(x => !m.capture || x.id !== m.capture.id)
          .map(x => x.id === p.id ? { ...x, c: m.c, r: m.r } : x);
        const givesCheck = xIsInCheck(opp, next);
        const quickPrio = (m.capture ? (X_ORDER[m.capture.type] || 1) * 30 : 0) + (givesCheck ? 80 : 0);
        allMoves.push({ piece: p, move: m, next, givesCheck, quickPrio });
      }
    }
    if (allMoves.length === 0) return null;
    // Order checks & high-value captures first so we NEVER prune checkmate moves!
    allMoves.sort((a, b) => b.quickPrio - a.quickPrio);
    const maxEval = level >= 4 ? allMoves.length : Math.min(allMoves.length, 44);
    const scored = allMoves.slice(0, maxEval).map(({ piece, move, next, givesCheck }) => {
      let sc = aiEvalXiangqi(next, side);
      if (givesCheck) sc += 24;
      if (level >= 3) {
        let worst = Infinity;
        let oppHasAny = false;
        const oppPieces = next.filter(x => x.side === opp);
        let checked = 0;
        for (const ep of oppPieces) {
          for (const em of xGetValidMoves(ep, next)) {
            oppHasAny = true;
            if (level === 3 && !em.capture && checked > 22) continue;
            checked++;
            const n2 = next.filter(x => !em.capture || x.id !== em.capture.id)
              .map(x => x.id === ep.id ? { ...x, c: em.c, r: em.r } : x);
            const s2 = aiEvalXiangqi(n2, side);
            if (s2 < worst) worst = s2;
          }
        }
        if (!oppHasAny) sc = 500000; // Instant checkmate / stalemate win!
        else if (worst < Infinity) sc = worst + (givesCheck ? 12 : 0);
      }
      sc += aiNoise(level, 38);
      const pName = X_LABELS[piece.side][piece.type];
      const reason = sc > 400000 ? `行「${pName}」絕殺將死！`
        : (move.capture ? `用「${pName}」食對方「${X_LABELS[move.capture.side][move.capture.type]}」`
          : (givesCheck ? `行「${pName}」將軍！` : `調動「${pName}」加強攻守`));
      return { piece, move, score: sc, fromC: piece.c, fromR: piece.r, toC: move.c, toR: move.r, reason };
    });
    return aiPickWithLevel(scored, level);
  }

  // ==================== 3. 盲棋 (BANQI 4×8) ====================
  const B_RANKS = { K: 7, A: 6, E: 5, R: 4, H: 3, C: 2, P: 1 };

  function createBanqiState() {
    const pool = [], counts = [['K', 1], ['A', 2], ['E', 2], ['R', 2], ['H', 2], ['C', 2], ['P', 5]];
    let id = 1;
    ['red', 'black'].forEach(side => counts.forEach(([type, n]) => {
      for (let i = 0; i < n; i++) pool.push({ id: id++, side, type, rank: B_RANKS[type], faceUp: false, c: 0, r: 0 });
    }));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    pool.forEach((p, idx) => { p.c = idx % 4; p.r = Math.floor(idx / 4); });
    return {
      pieces: pool, capturedP1: [], capturedP2: [], turn: 'p1', p1Color: null, p2Color: null,
      selectedId: null, validMoves: [], lastMove: null,
      history: [], replayFrames: [], gameOver: false, winner: null,
      timerRunning: false, turnStartTs: 0, finalElapsed: 0,
      lastMoveDurationSec: { p1: null, p2: null }
    };
  }

  function bCanCapture(att, def) {
    if (!def || !def.faceUp || att.side === def.side) return false;
    if (att.type === 'P' && def.type === 'K') return true;
    if (att.type === 'K' && def.type === 'P') return false;
    return att.rank >= def.rank;
  }

  function bGetValidMoves(piece, list) {
    if (!piece.faceUp) return [];
    const moves = [], at = (c, r) => list.find(p => p.c === c && p.r === r);
    for (const [dc, dr] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const nc = piece.c + dc, nr = piece.r + dr;
      if (nc >= 0 && nc < 4 && nr >= 0 && nr < 8) {
        const t = at(nc, nr);
        if (!t) moves.push({ c: nc, r: nr, kind: 'walk', capture: null });
        else if (piece.type !== 'C' && bCanCapture(piece, t)) moves.push({ c: nc, r: nr, kind: 'walk', capture: t });
      }
      if (piece.type === 'C') {
        let jc = piece.c + dc, jr = piece.r + dr, jumped = false;
        while (jc >= 0 && jc < 4 && jr >= 0 && jr < 8) {
          const t = at(jc, jr);
          if (!jumped) { if (t) jumped = true; }
          else if (t) { if (t.faceUp && t.side !== piece.side) moves.push({ c: jc, r: jr, kind: 'jump', capture: t }); break; }
          jc += dc; jr += dr;
        }
      }
    }
    return moves;
  }

  function bHasAnyMove(st, pk) {
    if (st.pieces.some(p => !p.faceUp)) return true;
    const col = pk === 'p1' ? st.p1Color : st.p2Color;
    return st.pieces.some(p => p.faceUp && p.side === col && bGetValidMoves(p, st.pieces).length > 0);
  }

  function aiChooseBanqi(st, slot, level) {
    const myCol = slot === 'p1' ? st.p1Color : st.p2Color;
    const oppCol = myCol ? (myCol === 'red' ? 'black' : 'red') : null;
    const actions = [];
    for (const p of st.pieces) {
      if (!p.faceUp) {
        const adjEnemy = myCol ? st.pieces.some(e => e.faceUp && e.side === oppCol && Math.abs(e.c - p.c) + Math.abs(e.r - p.r) === 1) : false;
        const sc = 12 + (adjEnemy ? -4 : 3) + aiNoise(level, 18);
        actions.push({ kind: 'flip', piece: p, score: sc, fromC: p.c, fromR: p.r, toC: p.c, toR: p.r, reason: '翻開暗棋探索局勢' });
      }
    }
    if (myCol) {
      for (const p of st.pieces.filter(x => x.faceUp && x.side === myCol)) {
        const threatened = st.pieces.some(e => e.faceUp && e.side === oppCol && bGetValidMoves(e, st.pieces).some(em => em.capture && em.capture.id === p.id));
        for (const m of bGetValidMoves(p, st.pieces)) {
          let sc = 0;
          if (m.capture) sc += 30 + m.capture.rank * 12;
          if (threatened) sc += p.rank * 10;
          if (level >= 2) {
            const next = st.pieces.filter(x => !m.capture || x.id !== m.capture.id)
              .map(x => x.id === p.id ? { ...x, c: m.c, r: m.r } : x);
            const inDanger = next.some(e => e.faceUp && e.side === oppCol && bGetValidMoves(e, next).some(em => em.capture && em.capture.id === p.id));
            if (inDanger) sc -= p.rank * (level >= 4 ? 13 : 8);
          }
          sc += aiNoise(level, 24);
          const reason = m.capture
            ? `用「${X_LABELS[p.side][p.type]}」食「${X_LABELS[m.capture.side][m.capture.type]}」`
            : (threatened ? `將「${X_LABELS[p.side][p.type]}」移走避險` : `移動「${X_LABELS[p.side][p.type]}」進逼`);
          actions.push({ kind: 'move', piece: p, move: m, score: sc, fromC: p.c, fromR: p.r, toC: m.c, toR: m.r, reason });
        }
      }
    }
    return aiPickWithLevel(actions, level);
  }

  // ==================== 4. 國際象棋 (INTERNATIONAL CHESS 8×8) ====================
  const C_ORDER = { K: 6, Q: 5, R: 4, B: 3, N: 2, P: 1 };

  function createChessState() {
    let id = 1;
    const mk = (side, type, c, r) => ({ id: id++, side, type, c, r, moved: false });
    const back = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
    const pieces = [];
    back.forEach((t, c) => { pieces.push(mk('black', t, c, 0)); pieces.push(mk('white', t, c, 7)); });
    for (let c = 0; c < 8; c++) { pieces.push(mk('black', 'P', c, 1)); pieces.push(mk('white', 'P', c, 6)); }
    return {
      pieces, capturedP1: [], capturedP2: [], turn: 'white', enPassant: null,
      selectedId: null, validMoves: [], lastMove: null,
      history: [], replayFrames: [], gameOver: false, winner: null,
      timerRunning: false, turnStartTs: 0, finalElapsed: 0,
      lastMoveDurationSec: { p1: null, p2: null }
    };
  }

  function cPseudoMoves(piece, list, ep, includeCastle = true) {
    const moves = [], at = (c, r) => list.find(p => p.c === c && p.r === r);
    const inB = (c, r) => c >= 0 && c < 8 && r >= 0 && r < 8;
    const { side, type, c, r } = piece;

    if (type === 'P') {
      const dir = side === 'white' ? -1 : 1;
      const startR = side === 'white' ? 6 : 1;
      if (inB(c, r + dir) && !at(c, r + dir)) {
        moves.push({ c, r: r + dir, kind: 'walk', capture: null });
        if (r === startR && !at(c, r + dir * 2)) moves.push({ c, r: r + dir * 2, kind: 'walk', capture: null, doublePawn: true });
      }
      [-1, 1].forEach(dc => {
        const nc = c + dc, nr = r + dir;
        if (!inB(nc, nr)) return;
        const t = at(nc, nr);
        if (t && t.side !== side) moves.push({ c: nc, r: nr, kind: 'walk', capture: t });
        else if (ep && ep.c === nc && ep.r === nr) {
          const epVictim = at(nc, r);
          if (epVictim && epVictim.side !== side) moves.push({ c: nc, r: nr, kind: 'walk', capture: epVictim, isEP: true });
        }
      });
    } else if (type === 'N') {
      [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]].forEach(([dc, dr]) => {
        const nc = c + dc, nr = r + dr;
        if (inB(nc, nr)) {
          const t = at(nc, nr);
          if (!t || t.side !== side) moves.push({ c: nc, r: nr, kind: 'jump', capture: t || null });
        }
      });
    } else if (type === 'B' || type === 'R' || type === 'Q') {
      const dirs = [];
      if (type !== 'B') dirs.push([0, -1], [0, 1], [-1, 0], [1, 0]);
      if (type !== 'R') dirs.push([-1, -1], [1, -1], [-1, 1], [1, 1]);
      dirs.forEach(([dc, dr]) => {
        let nc = c + dc, nr = r + dr;
        while (inB(nc, nr)) {
          const t = at(nc, nr);
          if (!t) moves.push({ c: nc, r: nr, kind: 'walk', capture: null });
          else { if (t.side !== side) moves.push({ c: nc, r: nr, kind: 'walk', capture: t }); break; }
          nc += dc; nr += dr;
        }
      });
    } else if (type === 'K') {
      for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) {
        if (!dc && !dr) continue;
        const nc = c + dc, nr = r + dr;
        if (inB(nc, nr)) {
          const t = at(nc, nr);
          if (!t || t.side !== side) moves.push({ c: nc, r: nr, kind: 'walk', capture: t || null });
        }
      }
      if (includeCastle && !piece.moved && !cIsAttacked(c, r, side === 'white' ? 'black' : 'white', list)) {
        const opp = side === 'white' ? 'black' : 'white';
        const rK = at(7, r);
        if (rK && rK.type === 'R' && rK.side === side && !rK.moved && !at(5, r) && !at(6, r) && !cIsAttacked(5, r, opp, list) && !cIsAttacked(6, r, opp, list)) {
          moves.push({ c: 6, r, kind: 'jump', capture: null, castle: 'K' });
        }
        const rQ = at(0, r);
        if (rQ && rQ.type === 'R' && rQ.side === side && !rQ.moved && !at(1, r) && !at(2, r) && !at(3, r) && !cIsAttacked(2, r, opp, list) && !cIsAttacked(3, r, opp, list)) {
          moves.push({ c: 2, r, kind: 'jump', capture: null, castle: 'Q' });
        }
      }
    }
    return moves;
  }

  function cIsAttacked(tc, tr, bySide, list) {
    return list.some(p => p.side === bySide && cPseudoMoves(p, list, null, false).some(m => m.c === tc && m.r === tr));
  }
  function cIsInCheck(side, list) {
    const k = list.find(p => p.side === side && p.type === 'K');
    return !k || cIsAttacked(k.c, k.r, side === 'white' ? 'black' : 'white', list);
  }
  function cApplySimMove(list, piece, m) {
    return list.filter(p => !(m.capture && p.id === m.capture.id)).map(p => {
      if (p.id === piece.id) {
        const newType = (p.type === 'P' && (m.r === 0 || m.r === 7)) ? 'Q' : p.type;
        return { ...p, c: m.c, r: m.r, type: newType, moved: true };
      }
      if (m.castle === 'K' && p.side === piece.side && p.type === 'R' && p.c === 7 && p.r === piece.r) return { ...p, c: 5, moved: true };
      if (m.castle === 'Q' && p.side === piece.side && p.type === 'R' && p.c === 0 && p.r === piece.r) return { ...p, c: 3, moved: true };
      return p;
    });
  }
  function cGetValidMoves(piece, list, ep) {
    return cPseudoMoves(piece, list, ep, true).filter(m => !cIsInCheck(piece.side, cApplySimMove(list, piece, m)));
  }

  function cIsInsufficientMaterial(list) {
    if (list.length === 2) return true; // K vs K
    if (list.length === 3) {
      const minor = list.find(p => p.type !== 'K');
      return Boolean(minor && (minor.type === 'B' || minor.type === 'N'));
    }
    if (list.length === 4) {
      const bs = list.filter(p => p.type === 'B');
      if (bs.length === 2 && bs[0].side !== bs[1].side) {
        return ((bs[0].c + bs[0].r) % 2) === ((bs[1].c + bs[1].r) % 2);
      }
    }
    return false;
  }

  function aiEvalChess(pieces, side) {
    const vals = { K: 10000, Q: 92, R: 50, B: 33, N: 32, P: 10 };
    let score = 0;
    for (const p of pieces) {
      let v = vals[p.type] || 10;
      const centerBonus = (3.5 - Math.abs(p.c - 3.5)) * 1.15 + (3.5 - Math.abs(p.r - 3.5)) * 0.85;
      if (p.type === 'P') v += (p.side === 'white' ? (6 - p.r) : (p.r - 1)) * 1.8;
      else if (p.type !== 'K') v += centerBonus;
      score += (p.side === side ? v : -v);
    }
    return score;
  }

  function aiChooseChess(st, side, level) {
    const opp = side === 'white' ? 'black' : 'white';
    const allMoves = [];
    for (const p of st.pieces.filter(x => x.side === side)) {
      for (const m of cGetValidMoves(p, st.pieces, st.enPassant)) allMoves.push({ piece: p, move: m });
    }
    if (allMoves.length === 0) return null;
    allMoves.sort((a, b) => (b.move.capture ? 1 : 0) - (a.move.capture ? 1 : 0));
    const CNAMES = { K: '國王', Q: '皇后', R: '城堡', B: '主教', N: '騎士', P: '小兵' };
    const scored = allMoves.map(({ piece, move }) => {
      // Fixed: properly moves Rook during castling simulation!
      const next = cApplySimMove(st.pieces, piece, move);
      let sc = aiEvalChess(next, side);
      const givesCheck = cIsInCheck(opp, next);
      if (move.castle) sc += 16;
      if (givesCheck) sc += 15;
      if (level >= 3) {
        let worst = Infinity;
        let oppHasAny = false;
        for (const ep of next.filter(x => x.side === opp)) {
          for (const em of cGetValidMoves(ep, next, null)) {
            oppHasAny = true;
            const n2 = cApplySimMove(next, ep, em);
            const s2 = aiEvalChess(n2, side);
            if (s2 < worst) worst = s2;
          }
        }
        if (!oppHasAny) sc = givesCheck ? 500000 : 0; // Checkmate vs stalemate!
        else if (worst < Infinity) sc = worst;
      }
      sc += aiNoise(level, 26);
      const reason = sc > 400000 ? `用${CNAMES[piece.type]}直接將死對手！`
        : (move.capture ? `用${CNAMES[piece.type]}吃掉對方${CNAMES[move.capture.type]}`
          : (move.castle ? '進行王車易位保護國王' : (givesCheck ? `用${CNAMES[piece.type]}將軍！` : `移動${CNAMES[piece.type]}控制關鍵格`)));
      return { piece, move, score: sc, fromC: piece.c, fromR: piece.r, toC: move.c, toR: move.r, reason };
    });
    return aiPickWithLevel(scored, level);
  }

  FCS.aiUtils = { aiNoise, aiPickWithLevel };
  FCS.classic = {
    ANIMALS, jIsRiver, jIsDen, jIsTrap, createJungleState, jCanCapture, jGetValidMoves, aiChooseJungle,
    X_LABELS, X_ORDER, createXiangqiState, xGetPseudoMoves, xGeneralsFacing, xIsInCheck, xGetValidMoves, xIsInsufficientMaterial, aiChooseXiangqi,
    B_RANKS, createBanqiState, bCanCapture, bGetValidMoves, bHasAnyMove, aiChooseBanqi,
    C_ORDER, createChessState, cIsAttacked, cIsInCheck, cGetValidMoves, cIsInsufficientMaterial, aiChooseChess
  };
})(window.FCS = window.FCS || {});
