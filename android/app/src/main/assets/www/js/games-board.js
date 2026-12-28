/* ============================================================================
 * 親子棋館 v3.0.0 — Classic Board Games Engine & 5-Level AI
 * 5. 圍棋 (Go)  6. 黑白棋 (Othello)  7. 五子棋 (Gomoku)
 * 8. 四子棋 (Connect 4)  11. 西洋跳棋 (Checkers)
 * ============================================================================ */
(function (FCS) {
  'use strict';

  const { aiNoise, aiPickWithLevel } = FCS.aiUtils;

  // ==================== 5. 圍棋 (GO / WEIQI — 9×9 / 13×13 / 19×19) ====================
  function createGoState(size = 9) {
    return {
      size,
      board: Array.from({ length: size }, () => Array(size).fill(null)),
      turn: 'black',
      capturedByBlack: 0,
      capturedByWhite: 0,
      koPoint: null,
      consecutivePasses: 0,
      lastMove: null,
      history: [], replayFrames: [], gameOver: false, winner: null,
      timerRunning: false, turnStartTs: 0, finalElapsed: 0,
      lastMoveDurationSec: { p1: null, p2: null }
    };
  }

  function goGetGroup(board, c, r) {
    const size = board.length, color = board[r][c];
    if (!color) return { stones: [], libs: 0 };
    const vis = new Set(), stones = [], libSet = new Set(), stack = [[c, r]];
    while (stack.length) {
      const [x, y] = stack.pop();
      const key = `${x},${y}`;
      if (vis.has(key)) continue;
      vis.add(key);
      stones.push({ c: x, r: y });
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= size || ny < 0 || ny >= size) continue;
        if (!board[ny][nx]) libSet.add(`${nx},${ny}`);
        else if (board[ny][nx] === color && !vis.has(`${nx},${ny}`)) stack.push([nx, ny]);
      }
    }
    return { stones, libs: libSet.size };
  }

  // Fixed: added silent flag so AI simulation never triggers toast spam!
  function goTryPlace(st, c, r, silent = false) {
    if (st.board[r][c] !== null) return null;
    if (st.koPoint && st.koPoint.c === c && st.koPoint.r === r) {
      if (!silent) FCS.showToast('打劫！唔可以即時回提');
      return null;
    }
    const size = st.size, color = st.turn, opp = color === 'black' ? 'white' : 'black';
    const next = st.board.map(row => row.slice());
    next[r][c] = color;
    const captured = [];
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const nx = c + dx, ny = r + dy;
      if (nx < 0 || nx >= size || ny < 0 || ny >= size) continue;
      if (next[ny][nx] === opp) {
        const grp = goGetGroup(next, nx, ny);
        if (grp.libs === 0) {
          grp.stones.forEach(s => { next[s.r][s.c] = null; captured.push(s); });
        }
      }
    }
    const selfGrp = goGetGroup(next, c, r);
    if (selfGrp.libs === 0) {
      if (!silent) FCS.showToast('禁著點！落呢度會無氣自殺');
      return null;
    }
    const newKo = (captured.length === 1 && selfGrp.stones.length === 1 && selfGrp.libs === 1) ? captured[0] : null;
    return { nextBoard: next, captured, newKo };
  }

  function goScoreArea(st) {
    const size = st.size, b = st.board;
    const vis = Array.from({ length: size }, () => Array(size).fill(false));
    let blackPts = 0, whitePts = 0;
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
      if (b[r][c] === 'black') blackPts++;
      else if (b[r][c] === 'white') whitePts++;
      else if (!vis[r][c]) {
        const region = [], stack = [[c, r]];
        let touchB = false, touchW = false;
        while (stack.length) {
          const [x, y] = stack.pop();
          if (vis[y][x]) continue;
          vis[y][x] = true; region.push([x, y]);
          for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || nx >= size || ny < 0 || ny >= size) continue;
            if (b[ny][nx] === 'black') touchB = true;
            else if (b[ny][nx] === 'white') touchW = true;
            else if (!vis[ny][nx]) stack.push([nx, ny]);
          }
        }
        if (touchB && !touchW) blackPts += region.length;
        else if (touchW && !touchB) whitePts += region.length;
      }
    }
    const komi = size === 9 ? 5.5 : 6.5;
    return { blackPts, whitePts: whitePts + komi, komi };
  }

  // Fixed: uses grp.libs (not grp.liberties.size!) & passes silent=true to goTryPlace!
  function aiChooseGo(st, color, level) {
    const n = st.size, opp = color === 'black' ? 'white' : 'black';
    const candidates = [];
    let totalStones = 0;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (st.board[r][c]) totalStones++;

    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (st.board[r][c] !== null) continue;
      if (n >= 13 && totalStones > 0) {
        let near = false;
        for (let dr = -2; dr <= 2 && !near; dr++) for (let dc = -2; dc <= 2 && !near; dc++) {
          const nr = r + dr, nc = c + dc;
          if (nr >= 0 && nr < n && nc >= 0 && nc < n && st.board[nr][nc] !== null) near = true;
        }
        const isStar = (c === 3 || c === n - 4 || c === Math.floor(n / 2)) && (r === 3 || r === n - 4 || r === Math.floor(n / 2));
        if (!near && !isStar) continue;
      }
      const res = goTryPlace(st, c, r, true);
      if (!res) continue;
      const grp = goGetGroup(res.nextBoard, c, r);
      const libs = grp.libs;

      // Avoid filling own true single-point eye
      const nbrs = [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]].filter(([x, y]) => x >= 0 && x < n && y >= 0 && y < n);
      const allOwn = nbrs.every(([x, y]) => st.board[y][x] === color);
      if (allOwn && res.captured.length === 0) continue;

      let sc = res.captured.length * 48;
      if (libs === 1 && res.captured.length === 0) sc -= 36;
      else sc += Math.min(libs, 4) * 4.2;

      for (const [nx, ny] of nbrs) {
        if (st.board[ny][nx] === color) {
          const og = goGetGroup(st.board, nx, ny);
          if (og.libs === 1) sc += 32;
        } else if (st.board[ny][nx] === opp) {
          const eg = goGetGroup(res.nextBoard, nx, ny);
          if (eg.libs === 1) sc += 25;
          else sc += 6;
        }
      }
      const edgeDist = Math.min(c, r, n - 1 - c, n - 1 - r);
      if (edgeDist === 2 || edgeDist === 3) sc += 7.5;
      else if (edgeDist === 0) sc -= 6;

      sc += aiNoise(level, 22);
      const reason = res.captured.length > 0 ? `落子直接提走對方 ${res.captured.length} 子！`
        : (sc > 26 ? '搶攻或救氣關鍵交叉點' : '佔據有利外勢與星位邊角');
      candidates.push({ c, r, score: sc, fromC: c, fromR: r, toC: c, toR: r, reason });
    }
    if (candidates.length === 0) return { pass: true, reason: '盤面已無有利落點，建議虛手 (Pass)' };
    return aiPickWithLevel(candidates, level);
  }

  // ==================== 6. 黑白棋 (OTHELLO / REVERSI 8×8) ====================
  function createOthelloState() {
    const board = Array.from({ length: 8 }, () => Array(8).fill(null));
    board[3][3] = 'white'; board[4][4] = 'white';
    board[3][4] = 'black'; board[4][3] = 'black';
    return {
      board, turn: 'black', lastMove: null,
      history: [], replayFrames: [], gameOver: false, winner: null,
      timerRunning: false, turnStartTs: 0, finalElapsed: 0,
      lastMoveDurationSec: { p1: null, p2: null }
    };
  }

  function oGetFlips(board, c, r, color) {
    if (board[r][c] !== null) return [];
    const opp = color === 'black' ? 'white' : 'black', flips = [];
    for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) {
      if (!dc && !dr) continue;
      let nc = c + dc, nr = r + dr, line = [];
      while (nc >= 0 && nc < 8 && nr >= 0 && nr < 8 && board[nr][nc] === opp) {
        line.push({ c: nc, r: nr }); nc += dc; nr += dr;
      }
      if (line.length > 0 && nc >= 0 && nc < 8 && nr >= 0 && nr < 8 && board[nr][nc] === color) {
        flips.push(...line);
      }
    }
    return flips;
  }

  function oGetAllValidMoves(board, color) {
    const res = [];
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const f = oGetFlips(board, c, r, color);
      if (f.length > 0) res.push({ c, r, flips: f });
    }
    return res;
  }

  function oCountDiscs(board) {
    let black = 0, white = 0;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      if (board[r][c] === 'black') black++; else if (board[r][c] === 'white') white++;
    }
    return { black, white };
  }

  const O_WEIGHTS = [
    [100, -25, 12,  6,  6, 12, -25, 100],
    [-25, -40, -4, -3, -3, -4, -40, -25],
    [ 12,  -4,  6,  2,  2,  6,  -4,  12],
    [  6,  -3,  2,  1,  1,  2,  -3,   6],
    [  6,  -3,  2,  1,  1,  2,  -3,   6],
    [ 12,  -4,  6,  2,  2,  6,  -4,  12],
    [-25, -40, -4, -3, -3, -4, -40, -25],
    [100, -25, 12,  6,  6, 12, -25, 100]
  ];
  function oApplyBoard(board, c, r, color, flips) {
    const nb = board.map(row => row.slice());
    nb[r][c] = color;
    flips.forEach(f => { nb[f.r][f.c] = color; });
    return nb;
  }
  function oEvalBoard(board, side) {
    const opp = side === 'black' ? 'white' : 'black';
    let sc = 0;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      if (board[r][c] === side) sc += O_WEIGHTS[r][c];
      else if (board[r][c] === opp) sc -= O_WEIGHTS[r][c];
    }
    sc += (oGetAllValidMoves(board, side).length - oGetAllValidMoves(board, opp).length) * 6;
    return sc;
  }
  function oMinimax(board, depth, alpha, beta, cur, maxSide) {
    const opp = cur === 'black' ? 'white' : 'black';
    const moves = oGetAllValidMoves(board, cur);
    if (depth === 0 || (moves.length === 0 && oGetAllValidMoves(board, opp).length === 0)) {
      return oEvalBoard(board, maxSide);
    }
    if (moves.length === 0) return oMinimax(board, depth - 1, alpha, beta, opp, maxSide);
    const isMax = cur === maxSide;
    if (isMax) {
      let best = -Infinity;
      for (const m of moves) {
        const val = oMinimax(oApplyBoard(board, m.c, m.r, cur, m.flips), depth - 1, alpha, beta, opp, maxSide);
        if (val > best) best = val;
        if (best > alpha) alpha = best;
        if (beta <= alpha) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (const m of moves) {
        const val = oMinimax(oApplyBoard(board, m.c, m.r, cur, m.flips), depth - 1, alpha, beta, opp, maxSide);
        if (val < best) best = val;
        if (best < beta) beta = best;
        if (beta <= alpha) break;
      }
      return best;
    }
  }
  function aiChooseOthello(st, color, level) {
    const moves = oGetAllValidMoves(st.board, color);
    if (moves.length === 0) return null;
    const opp = color === 'black' ? 'white' : 'black';
    const depth = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4 }[level] || 2;
    const scored = moves.map(m => {
      const nb = oApplyBoard(st.board, m.c, m.r, color, m.flips);
      const sc = (depth === 0 ? m.flips.length : oMinimax(nb, depth - 1, -Infinity, Infinity, opp, color)) + aiNoise(level, 32);
      const isCorner = (m.c === 0 || m.c === 7) && (m.r === 0 || m.r === 7);
      const reason = isCorner ? '搶佔四角鐵位，極具優勢！' : `反轉對方 ${m.flips.length} 隻棋並爭取行棋空間`;
      return { c: m.c, r: m.r, score: sc, fromC: m.c, fromR: m.r, toC: m.c, toR: m.r, reason };
    });
    return aiPickWithLevel(scored, level);
  }

  // ==================== 7. 五子棋 (GOMOKU 15×15) ====================
  function createGomokuState() {
    const size = 15;
    return {
      size,
      board: Array.from({ length: size }, () => Array(size).fill(null)),
      turn: 'black', lastMove: null, winLine: null,
      history: [], replayFrames: [], gameOver: false, winner: null,
      timerRunning: false, turnStartTs: 0, finalElapsed: 0,
      lastMoveDurationSec: { p1: null, p2: null }
    };
  }
  function gomokuCheckWin(board, c, r, color) {
    const n = board.length;
    for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const line = [{ c, r }];
      for (let s = 1; s < 5; s++) {
        const nc = c + dc * s, nr = r + dr * s;
        if (nc >= 0 && nc < n && nr >= 0 && nr < n && board[nr][nc] === color) line.push({ c: nc, r: nr });
        else break;
      }
      for (let s = 1; s < 5; s++) {
        const nc = c - dc * s, nr = r - dr * s;
        if (nc >= 0 && nc < n && nr >= 0 && nr < n && board[nr][nc] === color) line.unshift({ c: nc, r: nr });
        else break;
      }
      if (line.length >= 5) return line;
    }
    return null;
  }
  function gomokuIsFull(board) {
    for (let r = 0; r < board.length; r++) for (let c = 0; c < board.length; c++) if (!board[r][c]) return false;
    return true;
  }
  function gomokuEvalPoint(board, c, r, color) {
    const n = board.length;
    let total = 0;
    for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      let count = 1, openEnds = 0;
      for (const sign of [1, -1]) {
        let s = 1;
        while (s < 5) {
          const nc = c + dc * s * sign, nr = r + dr * s * sign;
          if (nc >= 0 && nc < n && nr >= 0 && nr < n && board[nr][nc] === color) { count++; s++; }
          else {
            if (nc >= 0 && nc < n && nr >= 0 && nr < n && board[nr][nc] === null) openEnds++;
            break;
          }
        }
      }
      if (count >= 5) total += 100000;
      else if (count === 4 && openEnds === 2) total += 16000;
      else if (count === 4 && openEnds === 1) total += 2800;
      else if (count === 3 && openEnds === 2) total += 2400;
      else if (count === 3 && openEnds === 1) total += 280;
      else if (count === 2 && openEnds === 2) total += 210;
      else if (count === 2 && openEnds === 1) total += 40;
      else if (count === 1 && openEnds === 2) total += 10;
    }
    return total;
  }
  function aiChooseGomoku(st, color, level) {
    const n = st.size, opp = color === 'black' ? 'white' : 'black';
    let hasStone = false;
    for (let r = 0; r < n && !hasStone; r++) for (let c = 0; c < n; c++) if (st.board[r][c]) { hasStone = true; break; }
    if (!hasStone) return { c: 7, r: 7, score: 100, fromC: 7, fromR: 7, toC: 7, toR: 7, reason: '開局搶佔天元中心位！' };
    const cands = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (st.board[r][c] !== null) continue;
      let near = false;
      for (let dr = -2; dr <= 2 && !near; dr++) for (let dc = -2; dc <= 2 && !near; dc++) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < n && nc >= 0 && nc < n && st.board[nr][nc] !== null) near = true;
      }
      if (!near) continue;
      const atk = gomokuEvalPoint(st.board, c, r, color);
      const def = gomokuEvalPoint(st.board, c, r, opp);
      const center = (7 - Math.abs(c - 7)) + (7 - Math.abs(r - 7));
      const defWeight = level >= 3 ? 0.96 : 0.72;
      const sc = atk + def * defWeight + center * 2 + aiNoise(level, 320);
      let reason = '進攻延伸連線';
      if (atk >= 100000) reason = '一擊連成五子直接勝出！';
      else if (def >= 100000) reason = '緊急防守！封鎖對方五連勝點';
      else if (atk >= 16000) reason = '形成活四必勝格局！';
      else if (def >= 16000) reason = '封堵對方活四威脅';
      else if (atk >= 2400) reason = '製造活三連環攻勢';
      else if (def >= 2400) reason = '防守阻截對方活三';
      cands.push({ c, r, score: sc, fromC: c, fromR: r, toC: c, toR: r, reason });
    }
    return aiPickWithLevel(cands, level);
  }

  // ==================== 8. 四子棋 (CONNECT FOUR 7×6) ====================
  function createConnect4State() {
    return {
      cols: 7, rows: 6,
      board: Array.from({ length: 6 }, () => Array(7).fill(null)),
      turn: 'red', lastMove: null, winLine: null,
      history: [], replayFrames: [], gameOver: false, winner: null,
      timerRunning: false, turnStartTs: 0, finalElapsed: 0,
      lastMoveDurationSec: { p1: null, p2: null }
    };
  }
  function c4GetDropRow(board, col) {
    if (col < 0 || col >= 7) return -1;
    for (let r = 5; r >= 0; r--) if (!board[r][col]) return r;
    return -1;
  }
  function c4CheckWin(board, c, r, color) {
    for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const line = [{ c, r }];
      for (let s = 1; s < 4; s++) {
        const nc = c + dc * s, nr = r + dr * s;
        if (nc >= 0 && nc < 7 && nr >= 0 && nr < 6 && board[nr][nc] === color) line.push({ c: nc, r: nr });
        else break;
      }
      for (let s = 1; s < 4; s++) {
        const nc = c - dc * s, nr = r - dr * s;
        if (nc >= 0 && nc < 7 && nr >= 0 && nr < 6 && board[nr][nc] === color) line.unshift({ c: nc, r: nr });
        else break;
      }
      if (line.length >= 4) return line;
    }
    return null;
  }
  function c4IsFull(board) {
    for (let c = 0; c < 7; c++) if (!board[0][c]) return false;
    return true;
  }
  function c4EvalWindow(arr, color, opp) {
    let my = 0, op = 0, em = 0;
    for (const v of arr) { if (v === color) my++; else if (v === opp) op++; else em++; }
    if (my === 4) return 10000;
    if (op === 4) return -10000;
    if (my === 3 && em === 1) return 16;
    if (my === 2 && em === 2) return 4;
    if (op === 3 && em === 1) return -20;
    if (op === 2 && em === 2) return -3;
    return 0;
  }
  function c4EvalBoard(board, color) {
    const opp = color === 'red' ? 'yellow' : 'red';
    let sc = 0;
    for (let r = 0; r < 6; r++) if (board[r][3] === color) sc += 5;
    for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++)
      sc += c4EvalWindow([board[r][c], board[r][c + 1], board[r][c + 2], board[r][c + 3]], color, opp);
    for (let c = 0; c < 7; c++) for (let r = 0; r < 3; r++)
      sc += c4EvalWindow([board[r][c], board[r + 1][c], board[r + 2][c], board[r + 3][c]], color, opp);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      sc += c4EvalWindow([board[r][c], board[r + 1][c + 1], board[r + 2][c + 2], board[r + 3][c + 3]], color, opp);
      sc += c4EvalWindow([board[r + 3][c], board[r + 2][c + 1], board[r + 1][c + 2], board[r][c + 3]], color, opp);
    }
    return sc;
  }
  function c4Minimax(board, depth, alpha, beta, cur, maxColor) {
    const opp = cur === 'red' ? 'yellow' : 'red';
    const valid = [3, 2, 4, 1, 5, 0, 6].filter(c => c4GetDropRow(board, c) >= 0);
    if (depth === 0 || valid.length === 0) return c4EvalBoard(board, maxColor);
    if (cur === maxColor) {
      let best = -Infinity;
      for (const c of valid) {
        const r = c4GetDropRow(board, c);
        board[r][c] = cur;
        const val = c4CheckWin(board, c, r, cur) ? (100000 + depth * 10) : c4Minimax(board, depth - 1, alpha, beta, opp, maxColor);
        board[r][c] = null;
        if (val > best) best = val;
        if (best > alpha) alpha = best;
        if (beta <= alpha) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (const c of valid) {
        const r = c4GetDropRow(board, c);
        board[r][c] = cur;
        const val = c4CheckWin(board, c, r, cur) ? (-100000 - depth * 10) : c4Minimax(board, depth - 1, alpha, beta, opp, maxColor);
        board[r][c] = null;
        if (val < best) best = val;
        if (best < beta) beta = best;
        if (beta <= alpha) break;
      }
      return best;
    }
  }
  function aiChooseConnect4(st, color, level) {
    const opp = color === 'red' ? 'yellow' : 'red';
    const depth = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5 }[level] || 3;
    const board = st.board.map(row => row.slice());
    const scored = [];
    for (const c of [3, 2, 4, 1, 5, 0, 6]) {
      const r = c4GetDropRow(board, c);
      if (r < 0) continue;
      board[r][c] = color;
      const winNow = Boolean(c4CheckWin(board, c, r, color));
      const sc = (winNow ? 1000000 : c4Minimax(board, depth - 1, -Infinity, Infinity, opp, color)) + aiNoise(level, 28);
      board[r][c] = null;
      board[r][c] = opp;
      const blocksOpp = Boolean(c4CheckWin(board, c, r, opp));
      board[r][c] = null;
      const reason = winNow ? `投落第 ${c + 1} 行直接連成四子勝出！`
        : (blocksOpp ? `投落第 ${c + 1} 行緊急封鎖對手四連！` : `投落第 ${c + 1} 行搶佔連線優勢`);
      scored.push({ col: c, row: r, score: sc, fromC: c, fromR: r, toC: c, toR: r, reason });
    }
    return aiPickWithLevel(scored, level);
  }

  // ==================== 11. 西洋跳棋 (CHECKERS 8×8) ====================
  function createCheckersState() {
    let id = 1;
    const pieces = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 1) pieces.push({ id: id++, side: 'black', king: false, c, r });
    }
    for (let r = 5; r < 8; r++) for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 1) pieces.push({ id: id++, side: 'red', king: false, c, r });
    }
    return {
      pieces, turn: 'red', selectedId: null, validMoves: [], mustJumpPieceId: null,
      capturedP1: [], capturedP2: [], lastMove: null,
      history: [], replayFrames: [], gameOver: false, winner: null,
      timerRunning: false, turnStartTs: 0, finalElapsed: 0,
      lastMoveDurationSec: { p1: null, p2: null }
    };
  }
  function ckGetPieceMoves(piece, pieces, jumpsOnly = false) {
    const dirs = piece.king ? [[-1, -1], [1, -1], [-1, 1], [1, 1]]
      : (piece.side === 'red' ? [[-1, -1], [1, -1]] : [[-1, 1], [1, 1]]);
    const jumps = [], steps = [];
    for (const [dc, dr] of dirs) {
      const nc = piece.c + dc, nr = piece.r + dr;
      if (nc < 0 || nc >= 8 || nr < 0 || nr >= 8) continue;
      const mid = pieces.find(p => p.c === nc && p.r === nr);
      if (!mid) {
        if (!jumpsOnly) steps.push({ c: nc, r: nr, capture: null, kind: 'step' });
      } else if (mid.side !== piece.side) {
        const jc = nc + dc, jr = nr + dr;
        if (jc >= 0 && jc < 8 && jr >= 0 && jr < 8 && !pieces.some(p => p.c === jc && p.r === jr)) {
          jumps.push({ c: jc, r: jr, capture: mid, kind: 'jump' });
        }
      }
    }
    return jumps.length > 0 ? jumps : (jumpsOnly ? [] : steps);
  }
  function ckSideHasJump(side, pieces) {
    return pieces.some(p => p.side === side && ckGetPieceMoves(p, pieces, true).length > 0);
  }
  function ckGetValidMoves(st, piece) {
    if (st.mustJumpPieceId !== null && piece.id !== st.mustJumpPieceId) return [];
    const forceJump = st.mustJumpPieceId !== null || ckSideHasJump(piece.side, st.pieces);
    return ckGetPieceMoves(piece, st.pieces, forceJump);
  }
  function aiChooseCheckers(st, side, level) {
    const opp = side === 'red' ? 'black' : 'red';
    const all = [];
    for (const p of st.pieces.filter(x => x.side === side)) {
      for (const m of ckGetValidMoves(st, p)) all.push({ piece: p, move: m });
    }
    if (all.length === 0) return null;
    const scored = all.map(({ piece, move }) => {
      const next = st.pieces.filter(x => !move.capture || x.id !== move.capture.id)
        .map(x => x.id === piece.id ? { ...x, c: move.c, r: move.r, king: x.king || (x.side === 'red' ? move.r === 0 : move.r === 7) } : x);
      let sc = move.capture ? 48 : 0;
      const movedP = next.find(x => x.id === piece.id);
      if (move.capture && !piece.king && movedP && ckGetPieceMoves(movedP, next, true).length > 0) sc += 32; // Chain jump bonus!
      if (!piece.king && ((side === 'red' && move.r === 0) || (side === 'black' && move.r === 7))) sc += 38;
      sc += (side === 'red' ? (7 - move.r) : move.r) * 1.9;
      if (move.c === 0 || move.c === 7) sc += 3.5;
      if (level >= 2) {
        const oppCanJump = next.some(ep => ep.side === opp && ckGetPieceMoves(ep, next, true).some(em => em.capture && em.capture.id === piece.id));
        if (oppCanJump) sc -= (level >= 4 ? 44 : 25);
      }
      sc += aiNoise(level, 22);
      const reason = move.capture ? '跳食對方棋子賺取優勢！'
        : ((!piece.king && (move.r === 0 || move.r === 7)) ? '衝到底線加冕王棋 👑！' : '穩步斜行推進佔位');
      return { piece, move, score: sc, fromC: piece.c, fromR: piece.r, toC: move.c, toR: move.r, reason };
    });
    return aiPickWithLevel(scored, level);
  }

  FCS.board = {
    createGoState, goGetGroup, goTryPlace, goScoreArea, aiChooseGo,
    createOthelloState, oGetFlips, oGetAllValidMoves, oCountDiscs, aiChooseOthello,
    createGomokuState, gomokuCheckWin, gomokuIsFull, aiChooseGomoku,
    createConnect4State, c4GetDropRow, c4CheckWin, c4IsFull, aiChooseConnect4,
    createCheckersState, ckGetPieceMoves, ckSideHasJump, ckGetValidMoves, aiChooseCheckers
  };
})(window.FCS = window.FCS || {});
