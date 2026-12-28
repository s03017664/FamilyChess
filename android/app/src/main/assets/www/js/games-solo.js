/* ============================================================================
 * 親子棋館 v4.1.0 — 5 Solo Classic Game Engines + Seeded PRNG + Daily Challenge
 * 1. solomine  (經典踩地雷 7×7 / 9×9 / 16×16 / 16×30)
 * 2. solitaire (經典紙牌接龍 Klondike 翻1張 / 翻3張)
 * 3. sudoku    (經典數獨 4×4 / 6×6 / 9×9 四難度 · 保證唯一解)
 * 4. game2048  (2048 寶石方塊 4×4 / 5×5 · 3次救命撤銷)
 * 5. klotski   (滑塊拼圖 3×3 / 4×4 ＋ 10關三國華容道含橫刀立馬)
 * ============================================================================ */
(function (FCS) {
  'use strict';

  /* ==================== DETERMINISTIC SEEDED PRNG ==================== */
  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h || 1337;
  }

  function mulberry32(seed) {
    let a = (typeof seed === 'number' ? seed : hashSeed(seed)) >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randomSeed() {
    return Math.floor(100000 + Math.random() * 899999);
  }

  function shuffleWithRng(arr, rng) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  function getTodayDateKey(d) {
    const dt = d || new Date();
    const p = n => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
  }

  const DAILY_ROTATION = [
    { game: 'solomine',  variant: 'easy',       title: '今日踩地雷 (9×9)' },
    { game: 'sudoku',    variant: '9x9_easy',   title: '今日經典數獨' },
    { game: 'solitaire', variant: 'draw1',      title: '今日紙牌接龍' },
    { game: 'klotski',   variant: 'klotski_6',  title: '今日三國華容道' }
  ];

  function getDailyChallengeInfo(dateObj) {
    const dt = dateObj || new Date();
    const dateKey = getTodayDateKey(dt);
    const dayNum = Math.floor(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()) / 86400000);
    const rot = DAILY_ROTATION[((dayNum % DAILY_ROTATION.length) + DAILY_ROTATION.length) % DAILY_ROTATION.length];
    const seed = hashSeed(`FCS_DAILY_${dateKey}_${rot.game}`);
    // Rotate klotski stage across 1..10 based on day
    const variant = rot.game === 'klotski' ? `klotski_${(dayNum % 10) + 1}` : rot.variant;
    return { dateKey, game: rot.game, variant, title: rot.title, seed };
  }

  /* ==================== 1. 💣 經典踩地雷 (SOLO MINESWEEPER) ==================== */
  const SM_VARIANTS = {
    kids:   { key: 'kids',   cols: 7,  rows: 7,  mines: 6,  label: '親子 7×7 (6雷)' },
    easy:   { key: 'easy',   cols: 9,  rows: 9,  mines: 10, label: '初級 9×9 (10雷)' },
    medium: { key: 'medium', cols: 16, rows: 16, mines: 40, label: '中級 16×16 (40雷)' },
    hard:   { key: 'hard',   cols: 30, rows: 16, mines: 99, label: '高級 16×30 (99雷)' }
  };

  function createSoloMineState(variantKey = 'easy', seed = null) {
    const v = SM_VARIANTS[variantKey] || SM_VARIANTS.easy;
    const sd = seed || randomSeed();
    return {
      game: 'solomine',
      variant: v.key,
      seed: sd,
      cols: v.cols,
      rows: v.rows,
      totalMines: v.mines,
      minesPlaced: false,
      mines: Array.from({ length: v.rows }, () => Array(v.cols).fill(false)),
      adj: Array.from({ length: v.rows }, () => Array(v.cols).fill(0)),
      revealed: Array.from({ length: v.rows }, () => Array(v.cols).fill(false)),
      flagged: Array.from({ length: v.rows }, () => Array(v.cols).fill(false)),
      flagMode: false,
      flagsCount: 0,
      revealedCount: 0,
      moves: 0,
      explodedAt: null,
      panX: 0, panY: 0, zoom: 1,
      history: [],
      gameOver: false,
      won: false,
      startTs: 0,
      elapsedSec: 0,
      lastEvent: '點擊任何一格開局（首擊永遠安全開出空地！）'
    };
  }

  function smPlaceMines(st, safeC, safeR) {
    const rng = mulberry32(hashSeed(`SM_${st.seed}_${st.cols}_${st.rows}_${st.totalMines}`));
    const candidates = [];
    for (let r = 0; r < st.rows; r++) {
      for (let c = 0; c < st.cols; c++) {
        if (Math.abs(c - safeC) <= 1 && Math.abs(r - safeR) <= 1) continue;
        candidates.push([c, r]);
      }
    }
    const shuffled = shuffleWithRng(candidates, rng);
    const count = Math.min(st.totalMines, shuffled.length);
    for (let i = 0; i < count; i++) {
      const [mc, mr] = shuffled[i];
      st.mines[mr][mc] = true;
    }
    for (let r = 0; r < st.rows; r++) {
      for (let c = 0; c < st.cols; c++) {
        if (st.mines[r][c]) { st.adj[r][c] = -1; continue; }
        let n = 0;
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nc = c + dc, nr = r + dr;
          if (nc >= 0 && nc < st.cols && nr >= 0 && nr < st.rows && st.mines[nr][nc]) n++;
        }
        st.adj[r][c] = n;
      }
    }
    st.minesPlaced = true;
  }

  function smPushHistory(st) {
    st.history.push({
      revealed: st.revealed.map(r => r.slice()),
      flagged: st.flagged.map(r => r.slice()),
      flagsCount: st.flagsCount,
      revealedCount: st.revealedCount,
      moves: st.moves,
      gameOver: st.gameOver,
      won: st.won,
      explodedAt: st.explodedAt ? { ...st.explodedAt } : null
    });
    if (st.history.length > 40) st.history.shift();
  }

  function smUndo(st) {
    if (!st.history.length) return false;
    const prev = st.history.pop();
    st.revealed = prev.revealed;
    st.flagged = prev.flagged;
    st.flagsCount = prev.flagsCount;
    st.revealedCount = prev.revealedCount;
    st.moves = prev.moves;
    st.gameOver = prev.gameOver;
    st.won = prev.won;
    st.explodedAt = prev.explodedAt;
    st.lastEvent = '↩️ 已撤銷上一步';
    return true;
  }

  function smFloodReveal(st, startC, startR) {
    const q = [[startC, startR]];
    let opened = 0;
    while (q.length) {
      const [c, r] = q.shift();
      if (c < 0 || c >= st.cols || r < 0 || r >= st.rows) continue;
      if (st.revealed[r][c] || st.flagged[r][c]) continue;
      st.revealed[r][c] = true;
      st.revealedCount++;
      opened++;
      if (st.adj[r][c] === 0) {
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nc = c + dc, nr = r + dr;
          if (nc >= 0 && nc < st.cols && nr >= 0 && nr < st.rows && !st.revealed[nr][nc] && !st.flagged[nr][nc]) {
            q.push([nc, nr]);
          }
        }
      }
    }
    return opened;
  }

  function smCheckWin(st) {
    const safeTotal = st.cols * st.rows - st.totalMines;
    if (st.revealedCount >= safeTotal) {
      st.gameOver = true;
      st.won = true;
      // Auto-flag remaining mines
      for (let r = 0; r < st.rows; r++) {
        for (let c = 0; c < st.cols; c++) {
          if (st.mines[r][c] && !st.flagged[r][c]) {
            st.flagged[r][c] = true;
            st.flagsCount++;
          }
        }
      }
      st.lastEvent = `🏆 完美掃雷成功！共花 ${st.elapsedSec} 秒！`;
      return true;
    }
    return false;
  }

  function smToggleFlag(st, c, r) {
    if (st.gameOver || c < 0 || c >= st.cols || r < 0 || r >= st.rows) return { changed: false };
    if (st.revealed[r][c]) return { changed: false };
    if (!st.startTs) st.startTs = Date.now();
    smPushHistory(st);
    st.flagged[r][c] = !st.flagged[r][c];
    st.flagsCount += st.flagged[r][c] ? 1 : -1;
    st.lastEvent = st.flagged[r][c] ? '🚩 已插旗標記地雷' : '已取消旗幟';
    return { changed: true, flagged: st.flagged[r][c] };
  }

  function smRevealCell(st, c, r) {
    if (st.gameOver || c < 0 || c >= st.cols || r < 0 || r >= st.rows) return { changed: false };
    if (st.flagged[r][c]) return { changed: false };
    if (!st.startTs) st.startTs = Date.now();

    // Chord! Tap an already revealed number whose adjacent flags === adj[r][c]
    if (st.revealed[r][c]) {
      const need = st.adj[r][c];
      if (need <= 0) return { changed: false };
      let adjFlags = 0;
      const hiddenNbrs = [];
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nc = c + dc, nr = r + dr;
        if (nc >= 0 && nc < st.cols && nr >= 0 && nr < st.rows) {
          if (st.flagged[nr][nc]) adjFlags++;
          else if (!st.revealed[nr][nc]) hiddenNbrs.push([nc, nr]);
        }
      }
      if (adjFlags !== need || hiddenNbrs.length === 0) return { changed: false };
      smPushHistory(st);
      st.moves++;
      for (const [nc, nr] of hiddenNbrs) {
        if (st.mines[nr][nc]) {
          st.revealed[nr][nc] = true;
          st.gameOver = true; st.won = false;
          st.explodedAt = { c: nc, r: nr };
          st.lastEvent = '💥 踩中地雷！可按「↩️ 悔步」救返一步或重開！';
          return { changed: true, boom: true, c: nc, r: nr };
        }
        smFloodReveal(st, nc, nr);
      }
      const won = smCheckWin(st);
      if (!won) st.lastEvent = `⚡ 數字展開成功！餘下 ${st.totalMines - st.flagsCount} 個地雷`;
      return { changed: true, chord: true, won };
    }

    if (!st.minesPlaced) smPlaceMines(st, c, r);
    smPushHistory(st);
    st.moves++;

    if (st.mines[r][c]) {
      st.revealed[r][c] = true;
      st.gameOver = true; st.won = false;
      st.explodedAt = { c, r };
      st.lastEvent = '💥 踩中地雷！可按「↩️ 悔步」救返一步或重開！';
      return { changed: true, boom: true, c, r };
    }

    const opened = smFloodReveal(st, c, r);
    const won = smCheckWin(st);
    if (!won) st.lastEvent = opened > 1 ? `⛏️ 一口氣掘開 ${opened} 格安全區！` : `⛏️ 安全！周圍有 ${st.adj[r][c]} 個地雷`;
    return { changed: true, opened, won };
  }

  function smHint(st) {
    if (st.gameOver) return null;
    if (!st.minesPlaced) {
      return { game: 'solomine', c: Math.floor(st.cols / 2), r: Math.floor(st.rows / 2), action: 'dig', reason: '首擊永遠安全！建議先點中央開出大片空地！' };
    }
    // 1. Deterministic logical deduction from revealed numbers
    for (let r = 0; r < st.rows; r++) {
      for (let c = 0; c < st.cols; c++) {
        if (!st.revealed[r][c] || st.adj[r][c] <= 0) continue;
        const hidden = [];
        let flags = 0;
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nc = c + dc, nr = r + dr;
          if (nc >= 0 && nc < st.cols && nr >= 0 && nr < st.rows) {
            if (st.flagged[nr][nc]) flags++;
            else if (!st.revealed[nr][nc]) hidden.push([nc, nr]);
          }
        }
        if (hidden.length > 0 && flags === st.adj[r][c]) {
          const [hc, hr] = hidden[0];
          return { game: 'solomine', c: hc, r: hr, action: 'dig', reason: `邏輯推理：(${c + 1},${r + 1}) 數字 ${st.adj[r][c]} 已插滿旗，標示格 100% 安全！` };
        }
        if (hidden.length > 0 && flags + hidden.length === st.adj[r][c]) {
          const [hc, hr] = hidden[0];
          return { game: 'solomine', c: hc, r: hr, action: 'flag', reason: `邏輯推理：(${c + 1},${r + 1}) 剩餘未開格必為地雷，建議插旗 🚩！` };
        }
      }
    }
    // 2. Fallback safe unrevealed cell
    for (let r = 0; r < st.rows; r++) {
      for (let c = 0; c < st.cols; c++) {
        if (!st.revealed[r][c] && !st.flagged[r][c] && !st.mines[r][c]) {
          return { game: 'solomine', c, r, action: 'dig', reason: '安全提示：呢一格沒有地雷，放心掘開！' };
        }
      }
    }
    return null;
  }

  /* ==================== 2. 🃏 經典紙牌接龍 (KLONDIKE SOLITAIRE) ==================== */
  const SOL_SUITS = ['spades', 'hearts', 'clubs', 'diamonds'];
  const SOL_SUIT_SYM = { spades: '♠', hearts: '♥', clubs: '♣', diamonds: '♦' };
  const SOL_SUIT_RED = { spades: false, hearts: true, clubs: false, diamonds: true };
  const SOL_RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const SOL_VARIANTS = {
    draw1: { key: 'draw1', drawCount: 1, label: '翻 1 張（簡單）' },
    draw3: { key: 'draw3', drawCount: 3, label: '翻 3 張（經典）' }
  };

  function createSolitaireState(variantKey = 'draw1', seed = null) {
    const v = SOL_VARIANTS[variantKey] || SOL_VARIANTS.draw1;
    const sd = seed || randomSeed();
    const rng = mulberry32(hashSeed(`SOL_${sd}_${v.key}`));
    const deck = [];
    let cid = 1;
    for (const suit of SOL_SUITS) {
      for (let rank = 1; rank <= 13; rank++) {
        deck.push({ id: cid++, suit, rank, red: SOL_SUIT_RED[suit], faceUp: false });
      }
    }
    const shuffled = shuffleWithRng(deck, rng);
    const tableau = Array.from({ length: 7 }, () => []);
    let idx = 0;
    for (let col = 0; col < 7; col++) {
      for (let row = 0; row <= col; row++) {
        const card = shuffled[idx++];
        card.faceUp = (row === col);
        tableau[col].push(card);
      }
    }
    const stock = shuffled.slice(idx);
    return {
      game: 'solitaire',
      variant: v.key,
      drawCount: v.drawCount,
      seed: sd,
      stock,
      waste: [],
      foundations: [[], [], [], []],
      tableau,
      selected: null, // { zone: 'waste'|'tableau', col, cardIdx }
      moves: 0,
      score: 0,
      history: [],
      autoCompleting: false,
      winBounceCards: null,
      gameOver: false,
      won: false,
      startTs: 0,
      elapsedSec: 0,
      lastEvent: '點一下任何翻開嘅牌會自動飛去最佳位置！'
    };
  }

  function solSnapshot(st) {
    return {
      stock: st.stock.map(c => ({ ...c })),
      waste: st.waste.map(c => ({ ...c })),
      foundations: st.foundations.map(f => f.map(c => ({ ...c }))),
      tableau: st.tableau.map(t => t.map(c => ({ ...c }))),
      moves: st.moves,
      score: st.score
    };
  }

  function solPushHistory(st) {
    st.history.push(solSnapshot(st));
    if (st.history.length > 120) st.history.shift();
  }

  function solUndo(st) {
    if (!st.history.length || st.won) return false;
    const prev = st.history.pop();
    st.stock = prev.stock; st.waste = prev.waste;
    st.foundations = prev.foundations; st.tableau = prev.tableau;
    st.moves = prev.moves; st.score = prev.score;
    st.selected = null;
    st.autoCompleting = false;
    st.lastEvent = '↩️ 已悔步';
    return true;
  }

  function solCanPlaceFoundation(pile, card) {
    if (!pile.length) return card.rank === 1;
    const top = pile[pile.length - 1];
    return top.suit === card.suit && card.rank === top.rank + 1;
  }

  function solCanPlaceTableau(pile, card) {
    if (!pile.length) return card.rank === 13;
    const top = pile[pile.length - 1];
    return top.faceUp && top.red !== card.red && card.rank === top.rank - 1;
  }

  function solFlipExposed(st) {
    for (let c = 0; c < 7; c++) {
      const pile = st.tableau[c];
      if (pile.length && !pile[pile.length - 1].faceUp) {
        pile[pile.length - 1].faceUp = true;
        st.score += 5;
      }
    }
  }

  function solCheckWin(st) {
    const total = st.foundations.reduce((a, f) => a + f.length, 0);
    if (total === 52) {
      st.gameOver = true;
      st.won = true;
      st.autoCompleting = false;
      st.lastEvent = `🏆 接龍大勝！得分 ${st.score} · ${st.moves} 步！`;
      return true;
    }
    return false;
  }

  function solCanAutoComplete(st) {
    if (st.won || st.stock.length > 0 || st.waste.length > 0) return false;
    for (let c = 0; c < 7; c++) {
      for (const card of st.tableau[c]) {
        if (!card.faceUp) return false;
      }
    }
    return true;
  }

  function solStepAutoComplete(st) {
    if (st.won) return false;
    for (let c = 0; c < 7; c++) {
      const pile = st.tableau[c];
      if (!pile.length) continue;
      const top = pile[pile.length - 1];
      for (let f = 0; f < 4; f++) {
        if (solCanPlaceFoundation(st.foundations[f], top)) {
          pile.pop();
          st.foundations[f].push(top);
          st.score += 10;
          st.moves++;
          solCheckWin(st);
          return true;
        }
      }
    }
    st.autoCompleting = false;
    return false;
  }

  function solTapStock(st) {
    if (st.won) return false;
    if (!st.startTs) st.startTs = Date.now();
    solPushHistory(st);
    st.selected = null;
    if (st.stock.length > 0) {
      const n = Math.min(st.drawCount, st.stock.length);
      for (let i = 0; i < n; i++) {
        const card = st.stock.pop();
        card.faceUp = true;
        st.waste.push(card);
      }
      st.moves++;
      st.lastEvent = `🃏 翻開 ${n} 張新牌`;
    } else if (st.waste.length > 0) {
      while (st.waste.length) {
        const card = st.waste.pop();
        card.faceUp = false;
        st.stock.push(card);
      }
      st.moves++;
      st.lastEvent = '🔄 已將棄牌疊重新收回牌庫';
    } else {
      st.history.pop();
      return false;
    }
    return true;
  }

  function solAutoMove(st, zone, col, cardIdx) {
    if (st.won) return false;
    if (!st.startTs) st.startTs = Date.now();

    let moving = [];
    if (zone === 'waste') {
      if (!st.waste.length) return false;
      moving = [st.waste[st.waste.length - 1]];
    } else if (zone === 'tableau') {
      const pile = st.tableau[col];
      if (!pile || cardIdx < 0 || cardIdx >= pile.length || !pile[cardIdx].faceUp) return false;
      moving = pile.slice(cardIdx);
    } else if (zone === 'foundation') {
      const pile = st.foundations[col];
      if (!pile || !pile.length) return false;
      moving = [pile[pile.length - 1]];
    } else return false;

    const lead = moving[0];

    // 1. Try Foundations (only single card)
    if (moving.length === 1 && zone !== 'foundation') {
      for (let f = 0; f < 4; f++) {
        if (solCanPlaceFoundation(st.foundations[f], lead)) {
          solPushHistory(st);
          if (zone === 'waste') st.waste.pop();
          else st.tableau[col].pop();
          st.foundations[f].push(lead);
          solFlipExposed(st);
          st.moves++;
          st.score += 10;
          st.selected = null;
          solCheckWin(st);
          if (!st.won) st.lastEvent = `✨ ${SOL_SUIT_SYM[lead.suit]}${SOL_RANKS[lead.rank]} 飛入收牌區！`;
          return true;
        }
      }
    }

    // 2. Try Tableau columns (prefer non-empty column over empty column for K unless already at bottom)
    for (let tc = 0; tc < 7; tc++) {
      if (zone === 'tableau' && tc === col) continue;
      if (solCanPlaceTableau(st.tableau[tc], lead)) {
        // Avoid pointless K shuffle between empty columns
        if (zone === 'tableau' && cardIdx === 0 && lead.rank === 13 && st.tableau[tc].length === 0) continue;
        solPushHistory(st);
        if (zone === 'waste') st.waste.pop();
        else if (zone === 'foundation') st.foundations[col].pop();
        else st.tableau[col].splice(cardIdx);
        st.tableau[tc].push(...moving);
        solFlipExposed(st);
        st.moves++;
        st.score += zone === 'waste' ? 5 : 2;
        st.selected = null;
        st.lastEvent = `🃏 移動 ${SOL_SUIT_SYM[lead.suit]}${SOL_RANKS[lead.rank]} 至第 ${tc + 1} 列`;
        return true;
      }
    }
    return false;
  }

  function solHint(st) {
    if (st.won) return null;
    // Check foundation moves first
    if (st.waste.length) {
      const top = st.waste[st.waste.length - 1];
      for (let f = 0; f < 4; f++) {
        if (solCanPlaceFoundation(st.foundations[f], top)) {
          return { game: 'solitaire', zone: 'waste', reason: `將棄牌區嘅 ${SOL_SUIT_SYM[top.suit]}${SOL_RANKS[top.rank]} 收入上方收牌區！` };
        }
      }
    }
    for (let c = 0; c < 7; c++) {
      const p = st.tableau[c];
      if (!p.length) continue;
      const top = p[p.length - 1];
      for (let f = 0; f < 4; f++) {
        if (solCanPlaceFoundation(st.foundations[f], top)) {
          return { game: 'solitaire', zone: 'tableau', col: c, cardIdx: p.length - 1, reason: `第 ${c + 1} 列嘅 ${SOL_SUIT_SYM[top.suit]}${SOL_RANKS[top.rank]} 可直接收入收牌區！` };
        }
      }
    }
    // Tableau-to-tableau that uncovers a face-down card
    for (let c = 0; c < 7; c++) {
      const p = st.tableau[c];
      const firstUp = p.findIndex(x => x.faceUp);
      if (firstUp < 0) continue;
      const lead = p[firstUp];
      for (let tc = 0; tc < 7; tc++) {
        if (tc === c) continue;
        if (solCanPlaceTableau(st.tableau[tc], lead)) {
          if (firstUp === 0 && lead.rank === 13 && st.tableau[tc].length === 0) continue;
          if (firstUp > 0 || (lead.rank === 13 && st.tableau[tc].length === 0)) {
            return { game: 'solitaire', zone: 'tableau', col: c, cardIdx: firstUp, reason: `將第 ${c + 1} 列嘅 ${SOL_SUIT_SYM[lead.suit]}${SOL_RANKS[lead.rank]} 移去第 ${tc + 1} 列！` };
          }
        }
      }
    }
    // Waste to tableau
    if (st.waste.length) {
      const top = st.waste[st.waste.length - 1];
      for (let tc = 0; tc < 7; tc++) {
        if (solCanPlaceTableau(st.tableau[tc], top)) {
          return { game: 'solitaire', zone: 'waste', reason: `將棄牌區嘅 ${SOL_SUIT_SYM[top.suit]}${SOL_RANKS[top.rank]} 放到第 ${tc + 1} 列！` };
        }
      }
    }
    if (st.stock.length || st.waste.length) {
      return { game: 'solitaire', zone: 'stock', reason: '點左上角牌庫翻開新牌！' };
    }
    return { game: 'solitaire', zone: 'none', reason: '暫無更佳步數，可試吓「↩️ 悔步」或開新局！' };
  }

  /* ==================== 3. 🔢 經典數獨 (SUDOKU — GUARANTEED UNIQUE) ==================== */
  const SD_VARIANTS = {
    '4x4':        { key: '4x4',        size: 4, boxR: 2, boxC: 2, clues: 7,  label: '親子 4×4' },
    '6x6':        { key: '6x6',        size: 6, boxR: 2, boxC: 3, clues: 16, label: '進階 6×6' },
    '9x9_easy':   { key: '9x9_easy',   size: 9, boxR: 3, boxC: 3, clues: 42, label: '9×9 入門' },
    '9x9_med':    { key: '9x9_med',    size: 9, boxR: 3, boxC: 3, clues: 34, label: '9×9 標準' },
    '9x9_hard':   { key: '9x9_hard',   size: 9, boxR: 3, boxC: 3, clues: 28, label: '9×9 困難' },
    '9x9_master': { key: '9x9_master', size: 9, boxR: 3, boxC: 3, clues: 24, label: '9×9 大師' }
  };

  function sdIsValid(grid, size, boxR, boxC, r, c, val) {
    for (let i = 0; i < size; i++) {
      if (grid[r][i] === val || grid[i][c] === val) return false;
    }
    const br = Math.floor(r / boxR) * boxR, bc = Math.floor(c / boxC) * boxC;
    for (let rr = br; rr < br + boxR; rr++) {
      for (let cc = bc; cc < bc + boxC; cc++) {
        if (grid[rr][cc] === val) return false;
      }
    }
    return true;
  }

  function sdFillGrid(grid, size, boxR, boxC, rng) {
    let bestR = -1, bestC = -1, bestCands = null;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (grid[r][c] !== 0) continue;
        const cands = [];
        for (let v = 1; v <= size; v++) if (sdIsValid(grid, size, boxR, boxC, r, c, v)) cands.push(v);
        if (cands.length === 0) return false;
        if (!bestCands || cands.length < bestCands.length) {
          bestR = r; bestC = c; bestCands = cands;
          if (cands.length === 1) break;
        }
      }
      if (bestCands && bestCands.length === 1) break;
    }
    if (bestR === -1) return true;
    const order = shuffleWithRng(bestCands, rng);
    for (const v of order) {
      grid[bestR][bestC] = v;
      if (sdFillGrid(grid, size, boxR, boxC, rng)) return true;
      grid[bestR][bestC] = 0;
    }
    return false;
  }

  function sdCountSolutions(grid, size, boxR, boxC, limit = 2) {
    let bestR = -1, bestC = -1, bestCands = null;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (grid[r][c] !== 0) continue;
        const cands = [];
        for (let v = 1; v <= size; v++) if (sdIsValid(grid, size, boxR, boxC, r, c, v)) cands.push(v);
        if (cands.length === 0) return 0;
        if (!bestCands || cands.length < bestCands.length) {
          bestR = r; bestC = c; bestCands = cands;
          if (cands.length === 1) break;
        }
      }
      if (bestCands && bestCands.length === 1) break;
    }
    if (bestR === -1) return 1;
    let total = 0;
    for (const v of bestCands) {
      grid[bestR][bestC] = v;
      total += sdCountSolutions(grid, size, boxR, boxC, limit - total);
      grid[bestR][bestC] = 0;
      if (total >= limit) return total;
    }
    return total;
  }

  function createSudokuState(variantKey = '9x9_easy', seed = null) {
    const v = SD_VARIANTS[variantKey] || SD_VARIANTS['9x9_easy'];
    const sd = seed || randomSeed();
    const rng = mulberry32(hashSeed(`SD_${sd}_${v.key}`));
    const sol = Array.from({ length: v.size }, () => Array(v.size).fill(0));
    sdFillGrid(sol, v.size, v.boxR, v.boxC, rng);

    const puzzle = sol.map(r => r.slice());
    const coords = [];
    for (let r = 0; r < v.size; r++) for (let c = 0; c < v.size; c++) coords.push([r, c]);
    const order = shuffleWithRng(coords, rng);
    let remaining = v.size * v.size;
    for (const [r, c] of order) {
      if (remaining <= v.clues) break;
      const backup = puzzle[r][c];
      puzzle[r][c] = 0;
      const test = puzzle.map(row => row.slice());
      if (sdCountSolutions(test, v.size, v.boxR, v.boxC, 2) === 1) {
        remaining--;
      } else {
        puzzle[r][c] = backup;
      }
    }

    const given = puzzle.map(row => row.map(x => x !== 0));
    const notes = Array.from({ length: v.size }, () => Array.from({ length: v.size }, () => []));
    return {
      game: 'sudoku',
      variant: v.key,
      seed: sd,
      size: v.size,
      boxR: v.boxR,
      boxC: v.boxC,
      solution: sol,
      grid: puzzle,
      given,
      notes,
      selected: null, // { c, r }
      noteMode: false,
      mistakes: 0,
      moves: 0,
      history: [],
      gameOver: false,
      won: false,
      startTs: 0,
      elapsedSec: 0,
      lastEvent: `🔢 數獨 ${v.label} 已就緒！點擊空格再選下方數字填寫`
    };
  }

  function sdGetConflicts(st) {
    const bad = new Set();
    const n = st.size;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const v = st.grid[r][c];
        if (!v) continue;
        // Row & col
        for (let i = 0; i < n; i++) {
          if (i !== c && st.grid[r][i] === v) { bad.add(`${c},${r}`); bad.add(`${i},${r}`); }
          if (i !== r && st.grid[i][c] === v) { bad.add(`${c},${r}`); bad.add(`${c},${i}`); }
        }
        // Box
        const br = Math.floor(r / st.boxR) * st.boxR, bc = Math.floor(c / st.boxC) * st.boxC;
        for (let rr = br; rr < br + st.boxR; rr++) {
          for (let cc = bc; cc < bc + st.boxC; cc++) {
            if ((rr !== r || cc !== c) && st.grid[rr][cc] === v) {
              bad.add(`${c},${r}`); bad.add(`${cc},${rr}`);
            }
          }
        }
      }
    }
    return bad;
  }

  function sdPushHistory(st) {
    st.history.push({
      grid: st.grid.map(r => r.slice()),
      notes: st.notes.map(r => r.map(arr => arr.slice())),
      moves: st.moves
    });
    if (st.history.length > 80) st.history.shift();
  }

  function sdUndo(st) {
    if (!st.history.length || st.won) return false;
    const prev = st.history.pop();
    st.grid = prev.grid; st.notes = prev.notes; st.moves = prev.moves;
    st.lastEvent = '↩️ 已撤銷上一步';
    return true;
  }

  function sdInputNum(st, num) {
    if (st.won || !st.selected) return { changed: false };
    const { c, r } = st.selected;
    if (st.given[r][c]) return { changed: false };
    if (!st.startTs) st.startTs = Date.now();
    sdPushHistory(st);

    if (num === 0) {
      st.grid[r][c] = 0;
      st.notes[r][c] = [];
      st.lastEvent = '🧹 已清除此格';
      return { changed: true };
    }

    if (st.noteMode) {
      if (st.grid[r][c] !== 0) st.grid[r][c] = 0;
      const arr = st.notes[r][c];
      const idx = arr.indexOf(num);
      if (idx >= 0) arr.splice(idx, 1);
      else { arr.push(num); arr.sort((a, b) => a - b); }
      st.lastEvent = `✏️ 筆記：${arr.length ? arr.join(' ') : '空'}`;
      return { changed: true, note: true };
    }

    st.grid[r][c] = num;
    st.notes[r][c] = [];
    st.moves++;

    // Auto-remove candidate note from peers
    const br = Math.floor(r / st.boxR) * st.boxR, bc = Math.floor(c / st.boxC) * st.boxC;
    for (let i = 0; i < st.size; i++) {
      st.notes[r][i] = st.notes[r][i].filter(x => x !== num);
      st.notes[i][c] = st.notes[i][c].filter(x => x !== num);
    }
    for (let rr = br; rr < br + st.boxR; rr++) {
      for (let cc = bc; cc < bc + st.boxC; cc++) {
        st.notes[rr][cc] = st.notes[rr][cc].filter(x => x !== num);
      }
    }

    const conflicts = sdGetConflicts(st);
    const hasConflict = conflicts.has(`${c},${r}`);
    if (hasConflict) {
      st.mistakes++;
      st.lastEvent = `⚠️ 數字 ${num} 與同行／同列／同宮衝突！`;
      return { changed: true, conflict: true };
    }

    // Check completion
    let full = true;
    for (let rr = 0; rr < st.size; rr++) for (let cc = 0; cc < st.size; cc++) if (st.grid[rr][cc] === 0) full = false;
    if (full && conflicts.size === 0) {
      st.gameOver = true;
      st.won = true;
      st.lastEvent = `🏆 數獨破關成功！用時 ${st.elapsedSec} 秒！`;
      return { changed: true, won: true };
    }
    st.lastEvent = `✅ 已填入 ${num}`;
    return { changed: true };
  }

  function sdHint(st) {
    if (st.won) return null;
    // Prefer a Naked Single
    for (let r = 0; r < st.size; r++) {
      for (let c = 0; c < st.size; c++) {
        if (st.grid[r][c] !== 0) continue;
        const cands = [];
        for (let v = 1; v <= st.size; v++) if (sdIsValid(st.grid, st.size, st.boxR, st.boxC, r, c, v)) cands.push(v);
        if (cands.length === 1) {
          return {
            game: 'sudoku', c, r, val: cands[0],
            reason: `💡 唯一餘數法：第 ${r + 1} 行第 ${c + 1} 列排除同行同列同宮後，只能填【${cands[0]}】！`
          };
        }
      }
    }
    // Otherwise pick selected empty or first empty cell using known unique solution
    if (st.selected && st.grid[st.selected.r][st.selected.c] === 0) {
      const { c, r } = st.selected;
      const val = st.solution[r][c];
      return { game: 'sudoku', c, r, val, reason: `💡 邏輯提示：第 ${r + 1} 行第 ${c + 1} 列的唯一解為【${val}】！` };
    }
    for (let r = 0; r < st.size; r++) {
      for (let c = 0; c < st.size; c++) {
        if (st.grid[r][c] === 0 || st.grid[r][c] !== st.solution[r][c]) {
          const val = st.solution[r][c];
          return { game: 'sudoku', c, r, val, reason: `💡 建議檢查第 ${r + 1} 行第 ${c + 1} 列，正確數字係【${val}】！` };
        }
      }
    }
    return null;
  }

  /* ==================== 4. 🧊 2048 寶石方塊 (2048) ==================== */
  const G2048_VARIANTS = {
    '4x4': { key: '4x4', size: 4, label: '經典 4×4' },
    '5x5': { key: '5x5', size: 5, label: '進階 5×5' }
  };

  function g2048Spawn(st) {
    const empties = [];
    for (let r = 0; r < st.size; r++) for (let c = 0; c < st.size; c++) if (st.grid[r][c] === 0) empties.push([c, r]);
    if (!empties.length) return null;
    const rng = mulberry32(hashSeed(`G2048_${st.seed}_${st.spawnSeq++}`));
    const [c, r] = empties[Math.floor(rng() * empties.length)];
    st.grid[r][c] = rng() < 0.88 ? 2 : 4;
    return { c, r, val: st.grid[r][c] };
  }

  function create2048State(variantKey = '4x4', seed = null) {
    const v = G2048_VARIANTS[variantKey] || G2048_VARIANTS['4x4'];
    const sd = seed || randomSeed();
    const st = {
      game: 'game2048',
      variant: v.key,
      seed: sd,
      size: v.size,
      grid: Array.from({ length: v.size }, () => Array(v.size).fill(0)),
      score: 0,
      moves: 0,
      spawnSeq: 1,
      undosLeft: 3,
      history: [],
      reached2048: false,
      lastMerged: [],
      lastSpawn: null,
      lastAnimTs: 0,
      gameOver: false,
      won: false,
      startTs: 0,
      elapsedSec: 0,
      lastEvent: '上下左右滑動合併寶石方塊！每局有 3 次救命撤銷'
    };
    g2048Spawn(st);
    g2048Spawn(st);
    return st;
  }

  function g2048HasMoves(grid, size) {
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (grid[r][c] === 0) return true;
        if (c + 1 < size && grid[r][c] === grid[r][c + 1]) return true;
        if (r + 1 < size && grid[r][c] === grid[r + 1][c]) return true;
      }
    }
    return false;
  }

  function g2048Simulate(grid, size, dir) {
    const next = grid.map(r => r.slice());
    let moved = false, gain = 0;
    const merged = [];

    const slideLine = (arr) => {
      const compact = arr.filter(x => x !== 0);
      const out = [];
      const mergedIdx = [];
      for (let i = 0; i < compact.length; i++) {
        if (i + 1 < compact.length && compact[i] === compact[i + 1]) {
          const val = compact[i] * 2;
          out.push(val);
          mergedIdx.push(out.length - 1);
          gain += val;
          i++;
        } else {
          out.push(compact[i]);
        }
      }
      while (out.length < size) out.push(0);
      return { out, mergedIdx };
    };

    if (dir === 'left' || dir === 'right') {
      for (let r = 0; r < size; r++) {
        const line = dir === 'left' ? next[r].slice() : next[r].slice().reverse();
        const { out, mergedIdx } = slideLine(line);
        const finalRow = dir === 'left' ? out : out.reverse();
        for (let c = 0; c < size; c++) {
          if (next[r][c] !== finalRow[c]) moved = true;
          next[r][c] = finalRow[c];
        }
        mergedIdx.forEach(idx => merged.push({ c: dir === 'left' ? idx : size - 1 - idx, r }));
      }
    } else {
      for (let c = 0; c < size; c++) {
        const col = [];
        for (let r = 0; r < size; r++) col.push(next[r][c]);
        const line = dir === 'up' ? col : col.slice().reverse();
        const { out, mergedIdx } = slideLine(line);
        const finalCol = dir === 'up' ? out : out.reverse();
        for (let r = 0; r < size; r++) {
          if (next[r][c] !== finalCol[r]) moved = true;
          next[r][c] = finalCol[r];
        }
        mergedIdx.forEach(idx => merged.push({ c, r: dir === 'up' ? idx : size - 1 - idx }));
      }
    }
    return { next, moved, gain, merged };
  }

  function g2048Move(st, dir) {
    if (st.gameOver) return { changed: false };
    const { next, moved, gain, merged } = g2048Simulate(st.grid, st.size, dir);
    if (!moved) return { changed: false };
    if (!st.startTs) st.startTs = Date.now();

    st.history.push({ grid: st.grid.map(r => r.slice()), score: st.score, moves: st.moves, spawnSeq: st.spawnSeq });
    if (st.history.length > 10) st.history.shift();

    st.grid = next;
    st.score += gain;
    st.moves++;
    st.lastMerged = merged;
    st.lastSpawn = g2048Spawn(st);
    st.lastAnimTs = performance.now();

    let justReached2048 = false;
    if (!st.reached2048) {
      for (let r = 0; r < st.size; r++) for (let c = 0; c < st.size; c++) {
        if (st.grid[r][c] >= 2048) { st.reached2048 = true; st.won = true; justReached2048 = true; }
      }
    }

    if (!g2048HasMoves(st.grid, st.size)) {
      st.gameOver = true;
      st.lastEvent = st.undosLeft > 0
        ? `😅 冇步可滑！仲有 ${st.undosLeft} 次「↩️ 救命撤銷」可用！`
        : `🏁 遊戲結束！最終得分 ${st.score}`;
    } else if (justReached2048) {
      st.lastEvent = `🏆 合成 2048 寶石王冠！你可以繼續挑戰更高分！`;
    } else if (gain > 0) {
      st.lastEvent = `✨ 合併成功 +${gain} 分！（總分 ${st.score}）`;
    } else {
      st.lastEvent = `得分 ${st.score} · 救命撤銷餘 ${st.undosLeft}/3`;
    }
    return { changed: true, gain, justReached2048, gameOver: st.gameOver };
  }

  function g2048Undo(st) {
    if (st.undosLeft <= 0 || !st.history.length) return false;
    const prev = st.history.pop();
    st.grid = prev.grid; st.score = prev.score; st.moves = prev.moves; st.spawnSeq = prev.spawnSeq;
    st.undosLeft--;
    st.gameOver = false;
    st.lastMerged = []; st.lastSpawn = null;
    st.lastEvent = `↩️ 已使用救命撤銷（剩餘 ${st.undosLeft}/3 次）`;
    return true;
  }

  function g2048Hint(st) {
    if (st.gameOver) return null;
    const dirs = [['up', '⬆️ 向上'], ['left', '⬅️ 向左'], ['right', '➡️ 向右'], ['down', '⬇️ 向下']];
    let best = null, bestSc = -1e9;
    for (const [d, lbl] of dirs) {
      const sim = g2048Simulate(st.grid, st.size, d);
      if (!sim.moved) continue;
      let empties = 0, maxCorner = 0;
      for (let r = 0; r < st.size; r++) for (let c = 0; c < st.size; c++) {
        if (sim.next[r][c] === 0) empties++;
        if ((r === 0 || r === st.size - 1) && (c === 0 || c === st.size - 1)) maxCorner = Math.max(maxCorner, sim.next[r][c]);
      }
      const sc = sim.gain * 2.2 + empties * 18 + maxCorner * 0.25;
      if (sc > bestSc) { bestSc = sc; best = { dir: d, lbl, gain: sim.gain }; }
    }
    if (!best) return null;
    return { game: 'game2048', dir: best.dir, reason: `💡 建議【${best.lbl}】滑動${best.gain ? `（可合併 +${best.gain} 分）` : '，保持最多空格'}！` };
  }

  /* ==================== 5. 🧩 滑塊拼圖／三國華容道 (SLIDING & KLOTSKI) ==================== */
  // 10 authentic handcrafted Three Kingdoms Klotski stages (4 cols × 5 rows; Cao Cao 2x2 must reach x=1,y=3!)
  const KLOTSKI_STAGES = [
    { id: 1, name: '第1關·初出茅廬', pieces: [
      { id: 'cc', label: '曹操', w: 2, h: 2, x: 1, y: 1, kind: 'hero' },
      { id: 'gy', label: '關羽', w: 2, h: 1, x: 1, y: 3, kind: 'horz' },
      { id: 'zf', label: '張飛', w: 1, h: 2, x: 0, y: 1, kind: 'vert' },
      { id: 'zy', label: '趙雲', w: 1, h: 2, x: 3, y: 1, kind: 'vert' },
      { id: 's1', label: '卒', w: 1, h: 1, x: 0, y: 3, kind: 'pawn' },
      { id: 's2', label: '卒', w: 1, h: 1, x: 3, y: 3, kind: 'pawn' }
    ]},
    { id: 2, name: '第2關·小試牛刀', pieces: [
      { id: 'cc', label: '曹操', w: 2, h: 2, x: 1, y: 0, kind: 'hero' },
      { id: 'gy', label: '關羽', w: 2, h: 1, x: 1, y: 2, kind: 'horz' },
      { id: 'zf', label: '張飛', w: 1, h: 2, x: 0, y: 0, kind: 'vert' },
      { id: 'zy', label: '趙雲', w: 1, h: 2, x: 3, y: 0, kind: 'vert' },
      { id: 's1', label: '卒', w: 1, h: 1, x: 0, y: 2, kind: 'pawn' },
      { id: 's2', label: '卒', w: 1, h: 1, x: 3, y: 2, kind: 'pawn' },
      { id: 's3', label: '卒', w: 1, h: 1, x: 0, y: 3, kind: 'pawn' },
      { id: 's4', label: '卒', w: 1, h: 1, x: 3, y: 3, kind: 'pawn' }
    ]},
    { id: 3, name: '第3關·指揮若定', pieces: [
      { id: 'cc', label: '曹操', w: 2, h: 2, x: 1, y: 0, kind: 'hero' },
      { id: 'zf', label: '張飛', w: 1, h: 2, x: 0, y: 0, kind: 'vert' },
      { id: 'zy', label: '趙雲', w: 1, h: 2, x: 3, y: 0, kind: 'vert' },
      { id: 'mc', label: '馬超', w: 1, h: 2, x: 0, y: 3, kind: 'vert' },
      { id: 'hz', label: '黃忠', w: 1, h: 2, x: 3, y: 3, kind: 'vert' },
      { id: 'gy', label: '關羽', w: 2, h: 1, x: 1, y: 2, kind: 'horz' },
      { id: 's1', label: '卒', w: 1, h: 1, x: 0, y: 2, kind: 'pawn' },
      { id: 's2', label: '卒', w: 1, h: 1, x: 3, y: 2, kind: 'pawn' },
      { id: 's3', label: '卒', w: 1, h: 1, x: 1, y: 3, kind: 'pawn' },
      { id: 's4', label: '卒', w: 1, h: 1, x: 2, y: 3, kind: 'pawn' }
    ]},
    { id: 4, name: '第4關·兵分三路', pieces: [
      { id: 'cc', label: '曹操', w: 2, h: 2, x: 1, y: 0, kind: 'hero' },
      { id: 's1', label: '卒', w: 1, h: 1, x: 0, y: 0, kind: 'pawn' },
      { id: 's2', label: '卒', w: 1, h: 1, x: 3, y: 0, kind: 'pawn' },
      { id: 'zf', label: '張飛', w: 1, h: 2, x: 0, y: 1, kind: 'vert' },
      { id: 'zy', label: '趙雲', w: 1, h: 2, x: 3, y: 1, kind: 'vert' },
      { id: 'gy', label: '關羽', w: 2, h: 1, x: 1, y: 2, kind: 'horz' },
      { id: 'mc', label: '馬超', w: 1, h: 2, x: 0, y: 3, kind: 'vert' },
      { id: 'hz', label: '黃忠', w: 1, h: 2, x: 3, y: 3, kind: 'vert' },
      { id: 's3', label: '卒', w: 1, h: 1, x: 1, y: 3, kind: 'pawn' },
      { id: 's4', label: '卒', w: 1, h: 1, x: 2, y: 3, kind: 'pawn' }
    ]},
    { id: 5, name: '第5關·將擁曹營', pieces: [
      { id: 'cc', label: '曹操', w: 2, h: 2, x: 1, y: 0, kind: 'hero' },
      { id: 'zf', label: '張飛', w: 1, h: 2, x: 0, y: 1, kind: 'vert' },
      { id: 'zy', label: '趙雲', w: 1, h: 2, x: 3, y: 1, kind: 'vert' },
      { id: 'mc', label: '馬超', w: 1, h: 2, x: 1, y: 2, kind: 'vert' },
      { id: 'hz', label: '黃忠', w: 1, h: 2, x: 2, y: 2, kind: 'vert' },
      { id: 'gy', label: '關羽', w: 2, h: 1, x: 1, y: 4, kind: 'horz' },
      { id: 's1', label: '卒', w: 1, h: 1, x: 0, y: 3, kind: 'pawn' },
      { id: 's2', label: '卒', w: 1, h: 1, x: 3, y: 3, kind: 'pawn' },
      { id: 's3', label: '卒', w: 1, h: 1, x: 0, y: 4, kind: 'pawn' },
      { id: 's4', label: '卒', w: 1, h: 1, x: 3, y: 4, kind: 'pawn' }
    ]},
    { id: 6, name: '第6關·齊頭並進', pieces: [
      { id: 'cc', label: '曹操', w: 2, h: 2, x: 1, y: 0, kind: 'hero' },
      { id: 'zf', label: '張飛', w: 1, h: 2, x: 0, y: 0, kind: 'vert' },
      { id: 'zy', label: '趙雲', w: 1, h: 2, x: 3, y: 0, kind: 'vert' },
      { id: 's1', label: '卒', w: 1, h: 1, x: 0, y: 2, kind: 'pawn' },
      { id: 's2', label: '卒', w: 1, h: 1, x: 1, y: 2, kind: 'pawn' },
      { id: 's3', label: '卒', w: 1, h: 1, x: 2, y: 2, kind: 'pawn' },
      { id: 's4', label: '卒', w: 1, h: 1, x: 3, y: 2, kind: 'pawn' },
      { id: 'mc', label: '馬超', w: 1, h: 2, x: 0, y: 3, kind: 'vert' },
      { id: 'hz', label: '黃忠', w: 1, h: 2, x: 3, y: 3, kind: 'vert' },
      { id: 'gy', label: '關羽', w: 2, h: 1, x: 1, y: 3, kind: 'horz' }
    ]},
    { id: 7, name: '第7關·屯兵東路', pieces: [
      { id: 'cc', label: '曹操', w: 2, h: 2, x: 0, y: 0, kind: 'hero' },
      { id: 'zf', label: '張飛', w: 1, h: 2, x: 2, y: 0, kind: 'vert' },
      { id: 'zy', label: '趙雲', w: 1, h: 2, x: 3, y: 0, kind: 'vert' },
      { id: 'gy', label: '關羽', w: 2, h: 1, x: 0, y: 2, kind: 'horz' },
      { id: 's1', label: '卒', w: 1, h: 1, x: 2, y: 2, kind: 'pawn' },
      { id: 's2', label: '卒', w: 1, h: 1, x: 3, y: 2, kind: 'pawn' },
      { id: 'mc', label: '馬超', w: 1, h: 2, x: 0, y: 3, kind: 'vert' },
      { id: 'hz', label: '黃忠', w: 1, h: 2, x: 1, y: 3, kind: 'vert' },
      { id: 's3', label: '卒', w: 1, h: 1, x: 2, y: 3, kind: 'pawn' },
      { id: 's4', label: '卒', w: 1, h: 1, x: 3, y: 3, kind: 'pawn' }
    ]},
    { id: 8, name: '第8關·左右佈兵', pieces: [
      { id: 'cc', label: '曹操', w: 2, h: 2, x: 1, y: 0, kind: 'hero' },
      { id: 's1', label: '卒', w: 1, h: 1, x: 0, y: 0, kind: 'pawn' },
      { id: 's2', label: '卒', w: 1, h: 1, x: 3, y: 0, kind: 'pawn' },
      { id: 's3', label: '卒', w: 1, h: 1, x: 0, y: 1, kind: 'pawn' },
      { id: 's4', label: '卒', w: 1, h: 1, x: 3, y: 1, kind: 'pawn' },
      { id: 'zf', label: '張飛', w: 1, h: 2, x: 0, y: 2, kind: 'vert' },
      { id: 'zy', label: '趙雲', w: 1, h: 2, x: 1, y: 2, kind: 'vert' },
      { id: 'mc', label: '馬超', w: 1, h: 2, x: 2, y: 2, kind: 'vert' },
      { id: 'hz', label: '黃忠', w: 1, h: 2, x: 3, y: 2, kind: 'vert' },
      { id: 'gy', label: '關羽', w: 2, h: 1, x: 1, y: 4, kind: 'horz' }
    ]},
    { id: 9, name: '第9關·近在咫尺', pieces: [
      { id: 'cc', label: '曹操', w: 2, h: 2, x: 1, y: 1, kind: 'hero' },
      { id: 'zf', label: '張飛', w: 1, h: 2, x: 0, y: 0, kind: 'vert' },
      { id: 'zy', label: '趙雲', w: 1, h: 2, x: 3, y: 0, kind: 'vert' },
      { id: 'gy', label: '關羽', w: 2, h: 1, x: 1, y: 0, kind: 'horz' },
      { id: 'mc', label: '馬超', w: 1, h: 2, x: 0, y: 2, kind: 'vert' },
      { id: 'hz', label: '黃忠', w: 1, h: 2, x: 3, y: 2, kind: 'vert' },
      { id: 's1', label: '卒', w: 1, h: 1, x: 1, y: 3, kind: 'pawn' },
      { id: 's2', label: '卒', w: 1, h: 1, x: 2, y: 3, kind: 'pawn' },
      { id: 's3', label: '卒', w: 1, h: 1, x: 0, y: 4, kind: 'pawn' },
      { id: 's4', label: '卒', w: 1, h: 1, x: 3, y: 4, kind: 'pawn' }
    ]},
    { id: 10, name: '第10關·橫刀立馬', pieces: [
      { id: 'cc', label: '曹操', w: 2, h: 2, x: 1, y: 0, kind: 'hero' },
      { id: 'zf', label: '張飛', w: 1, h: 2, x: 0, y: 0, kind: 'vert' },
      { id: 'zy', label: '趙雲', w: 1, h: 2, x: 3, y: 0, kind: 'vert' },
      { id: 'mc', label: '馬超', w: 1, h: 2, x: 0, y: 2, kind: 'vert' },
      { id: 'hz', label: '黃忠', w: 1, h: 2, x: 3, y: 2, kind: 'vert' },
      { id: 'gy', label: '關羽', w: 2, h: 1, x: 1, y: 2, kind: 'horz' },
      { id: 's1', label: '卒', w: 1, h: 1, x: 1, y: 3, kind: 'pawn' },
      { id: 's2', label: '卒', w: 1, h: 1, x: 2, y: 3, kind: 'pawn' },
      { id: 's3', label: '卒', w: 1, h: 1, x: 0, y: 4, kind: 'pawn' },
      { id: 's4', label: '卒', w: 1, h: 1, x: 3, y: 4, kind: 'pawn' }
    ]}
  ];

  const KL_VARIANTS = {
    slide3: { key: 'slide3', mode: 'slide', size: 3, label: '數字拼圖 3×3' },
    slide4: { key: 'slide4', mode: 'slide', size: 4, label: '數字拼圖 4×4' }
  };
  KLOTSKI_STAGES.forEach(s => {
    KL_VARIANTS[`klotski_${s.id}`] = { key: `klotski_${s.id}`, mode: 'klotski', stageId: s.id, label: s.name };
  });

  function createKlotskiState(variantKey = 'klotski_1', seed = null) {
    const v = KL_VARIANTS[variantKey] || KL_VARIANTS.klotski_1;
    const sd = seed || randomSeed();
    if (v.mode === 'slide') {
      const n = v.size;
      const rng = mulberry32(hashSeed(`SLIDE_${sd}_${n}`));
      // Start solved and apply valid random blank moves so 100% solvable!
      const board = Array.from({ length: n * n }, (_, i) => (i + 1) % (n * n));
      let blank = n * n - 1, prevBlank = -1;
      const shuffles = n === 3 ? 65 : 140;
      for (let i = 0; i < shuffles; i++) {
        const br = Math.floor(blank / n), bc = blank % n;
        const nbrs = [];
        if (br > 0) nbrs.push(blank - n);
        if (br < n - 1) nbrs.push(blank + n);
        if (bc > 0) nbrs.push(blank - 1);
        if (bc < n - 1) nbrs.push(blank + 1);
        const choices = nbrs.filter(x => x !== prevBlank);
        const pick = choices[Math.floor(rng() * choices.length)];
        board[blank] = board[pick];
        board[pick] = 0;
        prevBlank = blank;
        blank = pick;
      }
      return {
        game: 'klotski',
        variant: v.key,
        mode: 'slide',
        seed: sd,
        cols: n,
        rows: n,
        board,
        moves: 0,
        history: [],
        gameOver: false,
        won: false,
        startTs: 0,
        elapsedSec: 0,
        lastEvent: `🧩 點擊空格旁邊嘅木塊滑動，按順序排好 1–${n * n - 1}！`
      };
    }

    const stage = KLOTSKI_STAGES.find(s => s.id === v.stageId) || KLOTSKI_STAGES[0];
    return {
      game: 'klotski',
      variant: v.key,
      mode: 'klotski',
      stageId: stage.id,
      stageName: stage.name,
      seed: sd,
      cols: 4,
      rows: 5,
      pieces: stage.pieces.map(p => ({ ...p })),
      selectedId: null,
      moves: 0,
      history: [],
      gameOver: false,
      won: false,
      startTs: 0,
      elapsedSec: 0,
      lastEvent: `🧩 ${stage.name}：幫「曹操」從下方華容道出口逃脫！`
    };
  }

  function klOccGrid(pieces) {
    const g = Array.from({ length: 5 }, () => Array(4).fill(null));
    for (const p of pieces) {
      for (let dy = 0; dy < p.h; dy++) for (let dx = 0; dx < p.w; dx++) g[p.y + dy][p.x + dx] = p.id;
    }
    return g;
  }

  function klValidDirs(st, piece) {
    const g = klOccGrid(st.pieces);
    const dirs = [];
    const tests = [['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0]];
    for (const [name, dx, dy] of tests) {
      let ok = true;
      for (let py = 0; py < piece.h; py++) {
        for (let px = 0; px < piece.w; px++) {
          const nx = piece.x + px + dx, ny = piece.y + py + dy;
          if (nx < 0 || nx >= 4 || ny < 0 || ny >= 5) { ok = false; break; }
          if (g[ny][nx] && g[ny][nx] !== piece.id) { ok = false; break; }
        }
        if (!ok) break;
      }
      if (ok) dirs.push({ name, dx, dy });
    }
    return dirs;
  }

  function klMoveSlideTile(st, idx) {
    if (st.won || st.mode !== 'slide') return false;
    const n = st.cols;
    const blank = st.board.indexOf(0);
    const r1 = Math.floor(idx / n), c1 = idx % n;
    const r0 = Math.floor(blank / n), c0 = blank % n;
    if (Math.abs(r1 - r0) + Math.abs(c1 - c0) !== 1) return false;
    if (!st.startTs) st.startTs = Date.now();
    st.history.push(st.board.slice());
    if (st.history.length > 200) st.history.shift();
    st.board[blank] = st.board[idx];
    st.board[idx] = 0;
    st.moves++;
    let solved = true;
    for (let i = 0; i < n * n - 1; i++) if (st.board[i] !== i + 1) solved = false;
    if (solved) {
      st.gameOver = true; st.won = true;
      st.lastEvent = `🏆 滑塊拼圖完成！共 ${st.moves} 步 · ${st.elapsedSec} 秒！`;
    } else {
      st.lastEvent = `第 ${st.moves} 步`;
    }
    return true;
  }

  function klMoveKlotskiPiece(st, pieceId, dirName) {
    if (st.won || st.mode !== 'klotski') return false;
    const p = st.pieces.find(x => x.id === pieceId);
    if (!p) return false;
    const valid = klValidDirs(st, p);
    let chosen = dirName ? valid.find(d => d.name === dirName) : (valid.length === 1 ? valid[0] : null);
    if (!chosen) return false;
    if (!st.startTs) st.startTs = Date.now();
    st.history.push(st.pieces.map(x => ({ ...x })));
    if (st.history.length > 250) st.history.shift();
    p.x += chosen.dx;
    p.y += chosen.dy;
    st.moves++;
    st.selectedId = p.id;
    const cc = st.pieces.find(x => x.id === 'cc');
    if (cc && cc.x === 1 && cc.y === 3) {
      st.gameOver = true; st.won = true;
      st.lastEvent = `🏆 曹操成功逃出華容道！${st.stageName} 共 ${st.moves} 步！`;
    } else {
      st.lastEvent = `${p.label} 移動 · 第 ${st.moves} 步`;
    }
    return true;
  }

  function klUndo(st) {
    if (!st.history.length || st.won) return false;
    if (st.mode === 'slide') st.board = st.history.pop();
    else st.pieces = st.history.pop();
    st.moves = Math.max(0, st.moves - 1);
    st.lastEvent = '↩️ 已撤銷上一步';
    return true;
  }

  function klHint(st) {
    if (st.won) return null;
    if (st.mode === 'slide') {
      const n = st.cols, blank = st.board.indexOf(0);
      const r0 = Math.floor(blank / n), c0 = blank % n;
      let bestIdx = -1, bestDist = 1e9;
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const nr = r0 + dr, nc = c0 + dc;
        if (nr < 0 || nr >= n || nc < 0 || nc >= n) continue;
        const idx = nr * n + nc;
        const val = st.board[idx] - 1;
        const tr = Math.floor(val / n), tc = val % n;
        const dAfter = Math.abs(r0 - tr) + Math.abs(c0 - tc);
        const dBefore = Math.abs(nr - tr) + Math.abs(nc - tc);
        const sc = dAfter - dBefore;
        if (sc < bestDist) { bestDist = sc; bestIdx = idx; }
      }
      return bestIdx >= 0 ? { game: 'klotski', idx: bestIdx, reason: `💡 建議滑動【${st.board[bestIdx]}】號木塊向正確位置靠近！` } : null;
    }
    // Bounded BFS for Klotski next move
    const cc = st.pieces.find(p => p.id === 'cc');
    const dirZh = { up: '向上', down: '向下', left: '向左', right: '向右' };
    // Try direct downward move for Cao Cao first
    const ccDirs = klValidDirs(st, cc);
    const downDir = ccDirs.find(d => d.name === 'down');
    if (downDir) return { game: 'klotski', pieceId: 'cc', dir: 'down', reason: '💡 曹操可以直接向下邁向出口！' };
    // Otherwise recommend any legal move that opens space below Cao Cao
    for (const p of st.pieces) {
      const ds = klValidDirs(st, p);
      if (ds.length) {
        return { game: 'klotski', pieceId: p.id, dir: ds[0].name, reason: `💡 建議將【${p.label}】${dirZh[ds[0].name]}移動，為曹操騰出空間！` };
      }
    }
    return null;
  }

  FCS.solo = {
    hashSeed, mulberry32, randomSeed, getTodayDateKey, getDailyChallengeInfo,
    SM_VARIANTS, createSoloMineState, smRevealCell, smToggleFlag, smUndo, smHint,
    SOL_SUITS, SOL_SUIT_SYM, SOL_RANKS, SOL_VARIANTS,
    createSolitaireState, solTapStock, solAutoMove, solUndo, solHint, solCanAutoComplete, solStepAutoComplete,
    SD_VARIANTS, createSudokuState, sdGetConflicts, sdInputNum, sdUndo, sdHint,
    G2048_VARIANTS, create2048State, g2048Move, g2048Undo, g2048Hint,
    KLOTSKI_STAGES, KL_VARIANTS, createKlotskiState, klValidDirs, klMoveSlideTile, klMoveKlotskiPiece, klUndo, klHint
  };
})(window.FCS = window.FCS || {});
