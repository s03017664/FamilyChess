/* ============================================================================
 * 親子棋館 v3.1.0 — Main Controller (15-in-1 Games, 2–6P Multi-Seat AI Mix,
 * Capture Chinese Checkers, Ludo Express, Lobby Home, Party Scoreboard & Voice)
 * ============================================================================ */
(function (FCS) {
  'use strict';

  const {
    FONT_STACK, ALL_GAME_KEYS, MULTIPLAYER_LIMITS, MULTIPLAYER_GAMES, P2P_GAMES, MULTI_DEVICE_GAMES, FLIP_PERSPECTIVE_GAMES, GAME_META, LOBBY_CATEGORIES,
    AI_LEVELS, AVATARS, BADGE_DEFS, GAME_TIPS,
    getGameMode, saveGameModes, getProfiles, saveProfiles, getPrefs, savePrefs,
    getUnlockedBadges, unlockBadge, trackGameVisited, applyTheme, getPlayerDisplay,
    getPartyBoard, savePartyBoard, recordPartyWin, resetPartyBoard,
    formatDuration, formatDateNow, showToast, snapshotState, initReplay, pushReplayFrame: rawPushReplayFrame,
    readSaves, writeSaves, readStats, writeStats, recordGameResult, getActiveState
  } = FCS;

  const CL = FCS.classic;
  const BD = FCS.board;
  const PT = FCS.party;
  const P2 = FCS.party2;
  const HD = FCS.hidden;
  const RC = FCS.renderClassic;
  const RB = FCS.renderBoard;
  const RP = FCS.renderParty;
  const RP2 = FCS.renderParty2;
  const RH = FCS.renderHidden;
  const P2P = FCS.p2pCtrl;

  function pushReplayFrame(st) {
    rawPushReplayFrame(st);
    if (!FCS.replay.active && P2P && P2P.isP2PActiveFor(FCS.currentGame)) {
      P2P.broadcastBoardSnapshot(FCS.currentGame, st);
    }
  }

  const canvas = document.getElementById('boardCanvas');
  const ctx = canvas.getContext('2d');
  let cellSize = 50, boardPad = 10, dpr = 1;
  let timerIntervalId = null, rafId = null;

  let activeAnim = null;
  let flipAnims = [];
  let dropAnim = null;
  let slAnim = null;
  let ludoDiceAnim = null;
  let hkmDiceAnim = null;
  let pendingPromo = null;

  function animOn() { return getPrefs().animationsEnabled !== false; }

  // ==================== TURN, MULTI-SEAT & AI HELPERS ====================
  function getTurnSlot(st, gk = FCS.currentGame) {
    if (!st) return 'p1';
    if (P2P.isHiddenGame(gk)) return st.turn === 'me' ? 'p1' : 'p2';
    if (gk === 'banqi' || gk === 'lostcities' || gk === 'minesweeper') return st.turn;
    if (MULTIPLAYER_GAMES.includes(gk)) return `p${(st.turn || 0) + 1}`;
    if (gk === 'jungle' || gk === 'xiangqi' || gk === 'connect4' || gk === 'checkers') return st.turn === 'red' ? 'p1' : 'p2';
    if (gk === 'chess') return st.turn === 'white' ? 'p1' : 'p2';
    return st.turn === 'black' ? 'p1' : 'p2';
  }

  function isSlotAI(slot, st, gk = FCS.currentGame) {
    if (gk === 'quickdraw') return false;
    const cfg = getGameMode(gk);
    if (P2P.isP2PActiveFor(gk) || (st && st.isP2P)) {
      if (MULTI_DEVICE_GAMES.includes(gk) && Array.isArray(cfg.seats)) {
        const idx = Math.max(0, Number(String(slot).replace('p', '')) - 1);
        const occupied = FCS.net.getRoster().some(r => r.connected && r.seatIdx === idx);
        if (occupied) return false;
        const seat = cfg.seats[idx];
        return Boolean(FCS.net.isHost() && seat && seat.type === 'ai');
      }
      return false;
    }
    if (P2P.isHiddenGame(gk)) return slot === 'p2';
    if (MULTIPLAYER_GAMES.includes(gk) && Array.isArray(cfg.seats)) {
      const idx = Math.max(0, Number(String(slot).replace('p', '')) - 1);
      const seat = cfg.seats[idx];
      return Boolean(seat && seat.type === 'ai');
    }
    return cfg.mode === 'ai' && slot === 'p2';
  }

  function isMyP2PTurn(st, gk = FCS.currentGame) {
    if (!P2P.isP2PActiveFor(gk)) return true;
    if (P2P.isHiddenGame(gk) || gk === 'quickdraw') return true;
    if (gk === 'lostcities') return st.turn === 'p1';
    const mySlot = `p${FCS.net.getMySeat() + 1}`;
    return getTurnSlot(st, gk) === mySlot;
  }

  function getSlotAILevel(slot, gk = FCS.currentGame) {
    const cfg = getGameMode(gk);
    if (MULTIPLAYER_GAMES.includes(gk) && Array.isArray(cfg.seats)) {
      const idx = Math.max(0, Number(String(slot).replace('p', '')) - 1);
      const seat = cfg.seats[idx];
      return (seat && seat.aiLevel) || 2;
    }
    return cfg.aiLevel || 2;
  }

  function gameHasAnyAI(st, gk = FCS.currentGame) {
    if (P2P.isP2PActiveFor(gk) || (st && st.isP2P)) return false;
    if (P2P.isHiddenGame(gk)) return true;
    const cfg = getGameMode(gk);
    if (MULTIPLAYER_GAMES.includes(gk) && Array.isArray(cfg.seats)) {
      const cnt = (st && st.playerCount) || cfg.playerCount || 2;
      for (let i = 0; i < cnt; i++) if (cfg.seats[i] && cfg.seats[i].type === 'ai') return true;
      return false;
    }
    return cfg.mode === 'ai';
  }

  function gameMaxAILevel(st, gk = FCS.currentGame) {
    const cfg = getGameMode(gk);
    if (MULTIPLAYER_GAMES.includes(gk) && Array.isArray(cfg.seats)) {
      const cnt = (st && st.playerCount) || cfg.playerCount || 2;
      let mx = 0;
      for (let i = 0; i < cnt; i++) if (cfg.seats[i] && cfg.seats[i].type === 'ai') mx = Math.max(mx, cfg.seats[i].aiLevel || 2);
      return mx;
    }
    return cfg.aiLevel || 2;
  }

  function isAITurn(st = getActiveState(), gk = FCS.currentGame) {
    if (!st || st.gameOver || FCS.replay.active) return false;
    if (P2P.isHiddenGame(gk)) {
      if (P2P.isP2PActiveFor(gk) || st.isP2P) return false;
      if (st.phase === 'setup' || st.phase === 'over') return false;
      return st.turn === 'enemy';
    }
    return isSlotAI(getTurnSlot(st, gk), st, gk);
  }

  function shouldRotateP2(gk = FCS.currentGame) {
    const st = FCS.games[gk];
    if (FCS.tabletop) return FCS.tabletop.isTabletopActive(gk, st);
    return false;
  }

  function applyInitialTurnForMode(st, gk) {
    const cfg = getGameMode(gk);
    if (MULTIPLAYER_GAMES.includes(gk)) return;
    if (cfg.mode !== 'ai' || cfg.firstMover !== 'ai') return;
    if (gk === 'jungle') st.turn = 'blue';
    else if (gk === 'xiangqi' || gk === 'checkers') st.turn = 'black';
    else if (gk === 'banqi' || gk === 'lostcities') st.turn = 'p2';
    else if (gk === 'chess') st.turn = 'black';
    else if (gk === 'go' || gk === 'othello' || gk === 'gomoku') st.turn = 'white';
    else if (gk === 'connect4') st.turn = 'yellow';
  }

  function cancelPendingAI() {
    if (FCS.aiTimeoutId) { clearTimeout(FCS.aiTimeoutId); FCS.aiTimeoutId = null; }
    FCS.aiThinking = false;
  }
  function clearHint() { FCS.hintMove = null; }
  function clearAllAnims() {
    activeAnim = null; flipAnims = []; dropAnim = null; slAnim = null; ludoDiceAnim = null; hkmDiceAnim = null; pendingPromo = null;
    document.getElementById('promoModal').classList.remove('open');
  }

  let lastCountdownTickSec = -1;
  function updateTimerDisplay() {
    const st = getActiveState(), el = document.getElementById('moveTimerText'), box = document.getElementById('timerBox');
    if (box) box.classList.remove('countdown-warn');
    if (FCS.replay.active) { el.textContent = '復盤'; return; }
    if (FCS.SOLO_GAMES && FCS.SOLO_GAMES.includes(FCS.currentGame)) {
      if (st && st.startTs && !st.gameOver) st.elapsedSec = Math.floor((Date.now() - st.startTs) / 1000);
      el.textContent = formatDuration(st ? st.elapsedSec : 0);
      return;
    }
    if (!st || !st.timerRunning || st.gameOver) {
      el.textContent = st && st.gameOver && st.finalElapsed ? formatDuration(st.finalElapsed) : '00:00';
      lastCountdownTickSec = -1;
      return;
    }
    const elapsed = (Date.now() - st.turnStartTs) / 1000;
    const limit = Number(getPrefs().turnTimeLimitSec) || 0;
    if (limit > 0 && FCS.currentGame !== 'quickdraw') {
      const remain = Math.max(0, Math.ceil(limit - elapsed));
      el.textContent = formatDuration(remain);
      if (remain <= 5 && remain > 0) {
        if (box) box.classList.add('countdown-warn');
        if (remain !== lastCountdownTickSec) {
          lastCountdownTickSec = remain;
          FCS.audio.playSfx('tick');
        }
      }
      if (remain === 0) {
        lastCountdownTickSec = -1;
        st.turnStartTs = Date.now();
        handleTurnTimeout(st, FCS.currentGame);
      }
      return;
    }
    el.textContent = formatDuration(elapsed);
  }

  function handleTurnTimeout(st, gk) {
    if (!st || st.gameOver || FCS.replay.active) return;
    if (P2P.isP2PActiveFor(gk) && !isMyP2PTurn(st, gk)) return;
    FCS.audio.playSfx('check');
    showToast('⏰ 每步限時到！自動換下一位');
    if (['jungle', 'xiangqi', 'checkers'].includes(gk)) st.turn = st.turn === 'red' ? (gk === 'jungle' ? 'blue' : 'black') : 'red';
    else if (gk === 'chess') st.turn = st.turn === 'white' ? 'black' : 'white';
    else if (['go', 'othello', 'gomoku'].includes(gk)) st.turn = st.turn === 'black' ? 'white' : 'black';
    else if (gk === 'connect4') st.turn = st.turn === 'red' ? 'yellow' : 'red';
    else if (gk === 'banqi' || gk === 'minesweeper') st.turn = st.turn === 'p1' ? 'p2' : 'p1';
    else if (MULTIPLAYER_GAMES.includes(gk) && gk !== 'quickdraw') st.turn = (st.turn + 1) % (st.playerCount || 2);
    pushReplayFrame(st);
    startTurnTimer(st);
    updateUI();
    scheduleAIIfNeeded();
  }
  function startTurnTimer(st) { st.timerRunning = true; st.turnStartTs = Date.now(); updateTimerDisplay(); }
  function recordTurnElapsed(st, slot) {
    if (st.timerRunning && (slot === 'p1' || slot === 'p2')) {
      st.lastMoveDurationSec[slot] = Math.floor((Date.now() - st.turnStartTs) / 1000);
    }
  }

  function getGridDims() {
    const gk = FCS.currentGame;
    if (gk === 'jungle') return { cols: 7, rows: 9, intersect: false };
    if (gk === 'xiangqi') return { cols: 9, rows: 10, intersect: true };
    if (gk === 'banqi') return { cols: 4, rows: 8, intersect: false };
    if (gk === 'chess' || gk === 'othello' || gk === 'checkers') return { cols: 8, rows: 8, intersect: false };
    if (gk === 'go') { const s = FCS.games.go ? FCS.games.go.size : 9; return { cols: s, rows: s, intersect: true }; }
    if (gk === 'gomoku') return { cols: 15, rows: 15, intersect: true };
    if (gk === 'connect4') return { cols: 7, rows: 6, intersect: false };
    if (gk === 'dotsboxes') { const d = FCS.games.dotsboxes ? FCS.games.dotsboxes.dots : 5; return { cols: d, rows: d, intersect: true }; }
    if (gk === 'snakesladders') return { cols: 6, rows: 6, intersect: false };
    if (gk === 'ludo') return { cols: 9, rows: 9, intersect: false };
    return { cols: 5, rows: 6, intersect: false };
  }

  function cellCenter(c, r) {
    const { intersect } = getGridDims();
    return intersect
      ? { x: boardPad + c * cellSize, y: boardPad + r * cellSize }
      : { x: boardPad + c * cellSize + cellSize / 2, y: boardPad + r * cellSize + cellSize / 2 };
  }

  // ==================== VICTORY HANDLER (SUPPORTS 2–6P, PARTY SCOREBOARD & CANTONESE VOICE) ====================
  function triggerWin(st, winSlot, reason) {
    cancelPendingAI(); clearHint();
    st.gameOver = true; st.winner = winSlot;
    st.finalElapsed = st.timerRunning ? Math.floor((Date.now() - st.turnStartTs) / 1000) : 0;
    st.timerRunning = false;
    pushReplayFrame(st);

    const gk = FCS.currentGame;
    const anyAI = gameHasAnyAI(st, gk);
    recordGameResult(gk, winSlot, st, anyAI, gameMaxAILevel(st, gk));
    if (gk === 'hkmonopoly') unlockBadge('hk_tycoon_win');
    if (gk === 'memorymatch') unlockBadge('memory_combo_ace');
    if (FCS.quest) FCS.quest.notifyEvent('game_complete', { game: gk, winSlot });

    FCS.audio.playSfx('win');
    FCS.fx.spawnConfetti(65);
    updateUI();

    const tEl = document.getElementById('victoryTitle');
    let winnerNameForParty = null, winnerAvatarForParty = '🏆', partyKey = null;

    if (winSlot === 'draw') {
      tEl.textContent = '🤝 雙方和局！';
      tEl.style.color = '#b45309';
      FCS.audio.speakCantonese('呢局平手和局！', true);
    } else if (MULTIPLAYER_GAMES.includes(gk)) {
      const idx = Math.max(0, Number(String(winSlot).replace('p', '')) - 1);
      const pl = PT.PARTY_PLAYERS[idx % PT.PARTY_PLAYERS.length];
      const ai = isSlotAI(winSlot, st, gk);
      const disp = getPlayerDisplay(winSlot, pl.name, ai, getSlotAILevel(winSlot, gk));
      tEl.textContent = `🏆 ${disp.avatar} ${disp.shortName} 勝出！`;
      tEl.style.color = pl.color;
      winnerNameForParty = disp.shortName; winnerAvatarForParty = disp.avatar; partyKey = ai ? `ai_${winSlot}` : `human_${winSlot}`;
      FCS.audio.speakCantonese(`恭喜！${disp.shortName}勝出！`, true);
    } else {
      const defaultMap = {
        jungle: ['紅方', '藍方'], xiangqi: ['紅方', '黑方'], banqi: ['下方玩家', '上方玩家'],
        chess: ['白方', '黑方'], connect4: ['紅棋', '黃棋'], lostcities: ['下方探險家', '上方探險家'],
        checkers: ['紅方', '黑方'], go: ['黑方', '白方'], othello: ['黑方', '白方'], gomoku: ['黑方', '白方'],
        battleship: ['我方艦隊', '敵方艦隊'], guesswho: ['我方偵探', '對手偵探'],
        junqi: ['我方軍團', '敵方軍團'], mastermind: ['我方破譯師', '對手破譯師'],
        minesweeper: ['紅方拆彈員', '藍方拆彈員']
      }[gk] || ['玩家一', '玩家二'];
      const sideLabel = winSlot === 'p1' ? defaultMap[0] : defaultMap[1];
      const ai = isSlotAI(winSlot, st, gk);
      const disp = getPlayerDisplay(winSlot, sideLabel, ai, getSlotAILevel(winSlot, gk));
      const p2pPeer = P2P.isP2PActiveFor(gk) ? FCS.net.getPeerInfo() : null;
      if (p2pPeer && winSlot === 'p2') {
        tEl.textContent = `🏆 ${p2pPeer.avatar} ${p2pPeer.name} 勝出！`;
        tEl.style.color = '#1d4ed8';
      } else {
        tEl.textContent = ai ? `🤖 ${disp.shortName} 勝出！` : `🎉 恭喜 ${disp.avatar} ${disp.shortName} 勝出！`;
        tEl.style.color = ai ? '#7c3aed' : (winSlot === 'p1' ? '#15803d' : '#1d4ed8');
      }
      winnerNameForParty = (p2pPeer && winSlot === 'p2') ? p2pPeer.name : disp.shortName;
      winnerAvatarForParty = (p2pPeer && winSlot === 'p2') ? p2pPeer.avatar : disp.avatar;
      partyKey = ai ? `ai_${winSlot}` : `human_${winSlot}`;
      FCS.audio.speakCantonese(`恭喜！${winnerNameForParty}勝出！`, true);
    }

    if (partyKey && getPartyBoard().enabled) {
      recordPartyWin(gk, partyKey, winnerNameForParty, winnerAvatarForParty);
      showToast(`🏆 今晚總積分賽：${winnerAvatarForParty} ${winnerNameForParty} +1 分！`);
    }

    document.getElementById('victoryReason').textContent = reason;
    document.getElementById('btnVictoryRematch').classList.toggle('hidden', !P2P.isP2PActiveFor(gk));
    document.getElementById('victoryModal').classList.add('open');
  }

  // ==================== MOVE EXECUTION FOR ALL 15 GAMES ====================
  function executePieceMove(piece, move) {
    clearHint();
    const st = getActiveState(), gk = FCS.currentGame;
    recordTurnElapsed(st, getTurnSlot(st, gk));
    st.history.push(snapshotState(st));

    const fromC = piece.c, fromR = piece.r, toC = move.c, toR = move.r;
    const victim = move.capture ? st.pieces.find(p => p.id === move.capture.id) : null;
    st.selectedId = null; st.validMoves = [];

    if (!animOn()) { finalizePieceMove(st, piece, fromC, fromR, toC, toR, move, victim); return; }

    let duration = 230, animStyle = move.kind, castleRookId = null, rookFromC = 0, rookToC = 0;
    if (gk === 'jungle') {
      if (move.kind === 'jump') {
        duration = 520; animStyle = piece.rank === 6 ? 'tigerJump' : 'lionJump'; FCS.audio.playSfx('jump');
        const mid = cellCenter((fromC + toC) / 2, (fromR + toR) / 2);
        FCS.fx.spawnFloatingText(mid.x, mid.y - cellSize * 0.28, piece.rank === 7 ? '獅躍跳河！' : '猛虎跳河！', '#b45309');
      } else if (move.kind === 'splashIn') { duration = 380; animStyle = 'splashIn'; FCS.audio.playSfx('splash'); }
      else if (move.kind === 'splashOut') { duration = 340; animStyle = 'splashOut'; FCS.audio.playSfx('splash'); const sPt = cellCenter(fromC, fromR); FCS.fx.spawnSplash(sPt.x, sPt.y, cellSize, 12); }
      else if (move.kind === 'swim') { duration = 290; animStyle = 'ratSwim'; }
      else {
        const m = { 8: ['elephantStomp', 410], 7: ['lionBound', 330], 6: ['tigerPounce', 310], 5: ['leopardDash', 210], 4: ['wolfProwl', 260], 3: ['dogBounce', 330], 2: ['catGlide', 270], 1: ['ratScurry', 240] };
        [animStyle, duration] = m[piece.rank] || ['walk', 250];
        if (piece.rank === 6) { FCS.audio.playSfx('slash'); const p1 = cellCenter(fromC, fromR), p2 = cellCenter(toC, toR); FCS.fx.spawnClawSlash(p1.x, p1.y, p2.x, p2.y, '#f97316'); }
        else if (piece.rank === 4) { const p1 = cellCenter(fromC, fromR), p2 = cellCenter(toC, toR); FCS.fx.spawnClawSlash(p1.x, p1.y, p2.x, p2.y, '#94a3b8'); }
        else if (piece.rank === 2) { const p1 = cellCenter(fromC, fromR); FCS.fx.spawnPawPrint(p1.x, p1.y); }
      }
    } else if (gk === 'chess' && move.castle) {
      duration = 360; FCS.audio.playSfx('jump');
      const rCol = move.castle === 'K' ? 7 : 0;
      const rk = st.pieces.find(p => p.side === piece.side && p.type === 'R' && p.c === rCol && p.r === piece.r);
      if (rk) { castleRookId = rk.id; rookFromC = rCol; rookToC = move.castle === 'K' ? 5 : 3; }
    } else if (move.kind === 'jump') { duration = 340; FCS.audio.playSfx('jump'); }

    activeAnim = { game: gk, mode: 'move', pieceId: piece.id, fromC, fromR, toC, toR, move, animStyle, victim, castleRookId, rookFromC, rookToC, startTime: performance.now(), duration };
  }

  function finishChessTurnAfterMove(st, piece) {
    const opp = piece.side === 'white' ? 'black' : 'white';
    st.turn = opp;
    const hasM = st.pieces.some(p => p.side === opp && CL.cGetValidMoves(p, st.pieces, st.enPassant).length > 0);
    const inChk = CL.cIsInCheck(opp, st.pieces);
    if (!hasM) {
      if (inChk) return triggerWin(st, piece.side === 'white' ? 'p1' : 'p2', `${piece.side === 'white' ? '白方' : '黑方'}將死對方（Checkmate）！`);
      return triggerWin(st, 'draw', '雙方逼和（Stalemate）！');
    }
    if (CL.cIsInsufficientMaterial(st.pieces)) return triggerWin(st, 'draw', '雙方子力不足以將死對方，判和局！');
    if (inChk) {
      FCS.audio.playSfx('check'); FCS.audio.speakCantonese('將軍！');
      const k = st.pieces.find(p => p.side === opp && p.type === 'K');
      if (k) { const kp = cellCenter(k.c, k.r); FCS.fx.spawnFloatingText(kp.x, kp.y - cellSize * 0.45, '將軍！', '#dc2626'); }
    }
    pushReplayFrame(st); startTurnTimer(st); updateUI(); scheduleAIIfNeeded();
  }

  function finalizePieceMove(st, piece, fromC, fromR, toC, toR, move, victim) {
    const gk = FCS.currentGame;
    piece.c = toC; piece.r = toR;
    if ('moved' in piece) piece.moved = true;
    st.lastMove = { fromC, fromR, toC, toR };
    const endPt = cellCenter(toC, toR);

    if (gk === 'jungle') {
      if (move.kind === 'splashIn') { FCS.fx.spawnSplash(endPt.x, endPt.y, cellSize, 20); FCS.fx.spawnFloatingText(endPt.x, endPt.y - cellSize * 0.35, '落水！', '#0369a1'); }
      else if (move.kind === 'swim') { FCS.fx.spawnRipple(endPt.x, endPt.y, cellSize * 0.12, cellSize * 0.56, 0.78, '#bae6fd'); FCS.audio.playSfx('splash'); }
      else if (piece.rank === 8) { FCS.fx.spawnElephantStomp(endPt.x, endPt.y, cellSize); if (!victim) FCS.audio.playSfx('stomp'); FCS.fx.spawnFloatingText(endPt.x, endPt.y - cellSize * 0.38, '轟！', '#78350f'); }
      else if (move.kind === 'jump') { FCS.fx.spawnDust(endPt.x, endPt.y, cellSize, '#fbbf24', 16); if (!victim) FCS.audio.playSfx('walk'); }
      else { FCS.fx.spawnDust(endPt.x, endPt.y, cellSize, '#c9b58b', 7); if (!victim) FCS.audio.playSfx('walk'); }
    } else { FCS.fx.spawnDust(endPt.x, endPt.y, cellSize, '#d6b67c', 7); if (!victim) FCS.audio.playSfx('walk'); }

    if (gk === 'chess') {
      if (move.castle === 'K') { const rk = st.pieces.find(p => p.side === piece.side && p.type === 'R' && p.c === 7 && p.r === piece.r); if (rk) { rk.c = 5; rk.moved = true; FCS.fx.spawnFloatingText(endPt.x, endPt.y - cellSize * 0.4, '王車易位！', '#b45309'); } }
      else if (move.castle === 'Q') { const rk = st.pieces.find(p => p.side === piece.side && p.type === 'R' && p.c === 0 && p.r === piece.r); if (rk) { rk.c = 3; rk.moved = true; FCS.fx.spawnFloatingText(endPt.x, endPt.y - cellSize * 0.4, '王車易位！', '#b45309'); } }
      st.enPassant = move.doublePawn ? { c: toC, r: (fromR + toR) / 2 } : null;
    }

    if (victim) {
      st.pieces = st.pieces.filter(p => p.id !== victim.id);
      if (gk === 'jungle') {
        if (victim.side === 'red') { st.capturedP1.push(victim); st.capturedP1.sort((a, b) => b.rank - a.rank); }
        else { st.capturedP2.push(victim); st.capturedP2.sort((a, b) => b.rank - a.rank); }
        FCS.audio.playSfx('capture'); FCS.fx.spawnCaptureBurst(endPt.x, endPt.y, cellSize, victim.side === 'red');
        if (piece.rank === 1 && victim.rank === 8) {
          FCS.fx.spawnFloatingText(endPt.x, endPt.y - cellSize * 0.42, '鼠食象奇蹟！', '#b91c1c');
          FCS.audio.speakCantonese('嘩！老鼠食大象！');
          unlockBadge('rat_eats_elephant');
        } else {
          if (victim.rank >= 6) FCS.audio.speakCantonese(`食咗${CL.ANIMALS[victim.rank].title}！`);
          FCS.fx.spawnFloatingText(endPt.x, endPt.y - cellSize * 0.42, `食咗 ${CL.ANIMALS[victim.rank].name}！`, piece.side === 'red' ? '#b91c1c' : '#1d4ed8');
        }
      } else if (gk === 'xiangqi') {
        if (victim.side === 'red') { st.capturedP1.push(victim); st.capturedP1.sort((a, b) => CL.X_ORDER[b.type] - CL.X_ORDER[a.type]); }
        else { st.capturedP2.push(victim); st.capturedP2.sort((a, b) => CL.X_ORDER[b.type] - CL.X_ORDER[a.type]); }
        FCS.audio.playSfx('capture'); FCS.fx.spawnCaptureBurst(endPt.x, endPt.y, cellSize, victim.side === 'red');
        if (victim.type === 'R') FCS.audio.speakCantonese('食車！');
        FCS.fx.spawnFloatingText(endPt.x, endPt.y - cellSize * 0.42, `食 ${CL.X_LABELS[victim.side][victim.type]}！`, piece.side === 'red' ? '#b91c1c' : '#1e293b');
      } else if (gk === 'banqi') {
        if (victim.side === st.p1Color) { st.capturedP1.push(victim); st.capturedP1.sort((a, b) => b.rank - a.rank); }
        else { st.capturedP2.push(victim); st.capturedP2.sort((a, b) => b.rank - a.rank); }
        FCS.audio.playSfx('capture'); FCS.fx.spawnCaptureBurst(endPt.x, endPt.y, cellSize, victim.side === 'red');
        FCS.fx.spawnFloatingText(endPt.x, endPt.y - cellSize * 0.4, `食 ${CL.X_LABELS[victim.side][victim.type]}！`, piece.side === 'red' ? '#b91c1c' : '#1e293b');
      } else if (gk === 'chess') {
        if (victim.side === 'white') { st.capturedP1.push(victim); st.capturedP1.sort((a, b) => CL.C_ORDER[b.type] - CL.C_ORDER[a.type]); }
        else { st.capturedP2.push(victim); st.capturedP2.sort((a, b) => CL.C_ORDER[b.type] - CL.C_ORDER[a.type]); }
        FCS.audio.playSfx('capture'); FCS.fx.spawnCaptureBurst(endPt.x, endPt.y, cellSize, victim.side === 'white');
        if (victim.type === 'Q') FCS.audio.speakCantonese('食咗皇后！');
      } else if (gk === 'checkers') {
        if (victim.side === 'red') st.capturedP1.push(victim); else st.capturedP2.push(victim);
        FCS.audio.playSfx('capture'); FCS.fx.spawnCaptureBurst(endPt.x, endPt.y, cellSize, victim.side === 'red');
      }
    }

    if (gk === 'chess' && piece.type === 'P' && (toR === 0 || toR === 7)) {
      if (isSlotAI(getTurnSlot(st, 'chess'), st, 'chess')) {
        piece.type = 'Q'; FCS.fx.spawnFloatingText(endPt.x, endPt.y - cellSize * 0.42, '升變皇后！', '#7e22ce');
        finishChessTurnAfterMove(st, piece); return;
      }
      pendingPromo = { st, piece }; updateUI();
      document.getElementById('promoModal').classList.add('open'); return;
    }

    if (gk === 'checkers') {
      let crowned = false;
      if (!piece.king && ((piece.side === 'red' && toR === 0) || (piece.side === 'black' && toR === 7))) {
        piece.king = true; crowned = true;
        FCS.fx.spawnFloatingText(endPt.x, endPt.y - cellSize * 0.35, '加冕王棋 👑！', '#d97706');
        FCS.audio.speakCantonese('加冕王棋！');
      }
      if (victim && !crowned) {
        const moreJumps = BD.ckGetPieceMoves(piece, st.pieces, true);
        if (moreJumps.length > 0) {
          st.mustJumpPieceId = piece.id; st.selectedId = piece.id; st.validMoves = moreJumps;
          FCS.fx.spawnFloatingText(endPt.x, endPt.y - cellSize * 0.35, '連跳食子！', '#b91c1c');
          FCS.audio.speakCantonese('連跳食子！');
          if (!isSlotAI(getTurnSlot(st, 'checkers'), st, 'checkers')) unlockBadge('multi_jump');
          pushReplayFrame(st); updateUI(); scheduleAIIfNeeded(); return;
        }
      }
      st.mustJumpPieceId = null;
      const opp = piece.side === 'red' ? 'black' : 'red';
      if (!st.pieces.some(p => p.side === opp)) return triggerWin(st, piece.side === 'red' ? 'p1' : 'p2', `${piece.side === 'red' ? '紅方' : '黑方'}食曬對方所有跳棋！`);
      st.turn = opp;
      if (!st.pieces.some(p => p.side === opp && BD.ckGetValidMoves(st, p).length > 0)) return triggerWin(st, piece.side === 'red' ? 'p1' : 'p2', `${opp === 'red' ? '紅方' : '黑方'}已無棋可行！`);
      pushReplayFrame(st); startTurnTimer(st); updateUI(); scheduleAIIfNeeded(); return;
    }

    if (gk === 'jungle') {
      const opp = piece.side === 'red' ? 'blue' : 'red';
      if (CL.jIsTrap(piece.c, piece.r, opp)) { FCS.audio.playSfx('trap'); FCS.fx.spawnFloatingText(endPt.x, endPt.y - cellSize * 0.18, '中陷阱！', '#7e22ce'); }
      if (CL.jIsDen(piece.c, piece.r, opp)) return triggerWin(st, piece.side === 'red' ? 'p1' : 'p2', `${piece.side === 'red' ? '紅方' : '藍方'}嘅${CL.ANIMALS[piece.rank].title}成功攻入對方獸穴！`);
      if (!st.pieces.some(p => p.side === opp)) return triggerWin(st, piece.side === 'red' ? 'p1' : 'p2', `${piece.side === 'red' ? '紅方' : '藍方'}食曬對方所有棋子！`);
      st.turn = opp;
      if (!st.pieces.some(p => p.side === opp && CL.jGetValidMoves(p, st.pieces).length > 0)) return triggerWin(st, piece.side === 'red' ? 'p1' : 'p2', `${opp === 'red' ? '紅方' : '藍方'}已無棋可行！`);
    } else if (gk === 'xiangqi') {
      const opp = piece.side === 'red' ? 'black' : 'red';
      if (!st.pieces.find(p => p.side === opp && p.type === 'K')) return triggerWin(st, piece.side === 'red' ? 'p1' : 'p2', `${piece.side === 'red' ? '紅方' : '黑方'}成功擒獲對方主帥！`);
      if (CL.xIsInsufficientMaterial(st.pieces)) return triggerWin(st, 'draw', '雙方均無過河進攻子力，判和局！');
      st.turn = opp;
      const hasM = st.pieces.some(p => p.side === opp && CL.xGetValidMoves(p, st.pieces).length > 0);
      if (!hasM) return triggerWin(st, piece.side === 'red' ? 'p1' : 'p2', CL.xIsInCheck(opp, st.pieces) ? `${piece.side === 'red' ? '紅方' : '黑方'}絕殺將死！` : `${opp === 'red' ? '紅方' : '黑方'}無子可動，判負！`);
      if (CL.xIsInCheck(opp, st.pieces)) {
        FCS.audio.playSfx('check'); FCS.audio.speakCantonese('將軍！');
        const k = st.pieces.find(p => p.side === opp && p.type === 'K');
        if (k) { const kp = cellCenter(k.c, k.r); FCS.fx.spawnFloatingText(kp.x, kp.y - cellSize * 0.45, '將軍！', '#dc2626'); }
      }
    } else if (gk === 'banqi') {
      const nxt = st.turn === 'p1' ? 'p2' : 'p1', oppCol = nxt === 'p1' ? st.p1Color : st.p2Color;
      if (!st.pieces.some(p => p.side === oppCol)) return triggerWin(st, st.turn, `${st.turn === 'p1' ? '下方玩家' : '上方玩家'}食曬對方所有棋子！`);
      st.turn = nxt;
      if (!CL.bHasAnyMove(st, st.turn)) { const w = st.turn === 'p1' ? 'p2' : 'p1'; return triggerWin(st, w, `${st.turn === 'p1' ? '下方玩家' : '上方玩家'}無棋可行！`); }
    } else if (gk === 'chess') { finishChessTurnAfterMove(st, piece); return; }

    pushReplayFrame(st); startTurnTimer(st); updateUI(); scheduleAIIfNeeded();
  }

  function executeBanqiFlip(piece) {
    clearHint();
    const st = FCS.games.banqi;
    recordTurnElapsed(st, st.turn); st.history.push(snapshotState(st));
    st.selectedId = null; st.validMoves = [];
    if (!animOn()) { finalizeBanqiFlip(st, piece); return; }
    FCS.audio.playSfx('flip');
    activeAnim = { game: 'banqi', mode: 'flip', pieceId: piece.id, fromC: piece.c, fromR: piece.r, toC: piece.c, toR: piece.r, startTime: performance.now(), duration: 280 };
  }
  function finalizeBanqiFlip(st, piece) {
    piece.faceUp = true; st.lastMove = { fromC: piece.c, fromR: piece.r, toC: piece.c, toR: piece.r };
    const pt = cellCenter(piece.c, piece.r); FCS.fx.spawnDust(pt.x, pt.y, cellSize, '#fde68a', 8);
    if (!st.p1Color) {
      if (st.turn === 'p1') { st.p1Color = piece.side; st.p2Color = piece.side === 'red' ? 'black' : 'red'; }
      else { st.p2Color = piece.side; st.p1Color = piece.side === 'red' ? 'black' : 'red'; }
      FCS.fx.spawnFloatingText(pt.x, pt.y - cellSize * 0.3, st.p1Color === 'red' ? '下方執紅！' : '下方執黑！', st.p1Color === 'red' ? '#b91c1c' : '#1e293b');
    }
    st.turn = st.turn === 'p1' ? 'p2' : 'p1';
    if (!CL.bHasAnyMove(st, st.turn)) { const w = st.turn === 'p1' ? 'p2' : 'p1'; return triggerWin(st, w, `${w === 'p1' ? '下方玩家' : '上方玩家'}勝出（對方無棋可行）！`); }
    pushReplayFrame(st); startTurnTimer(st); updateUI(); scheduleAIIfNeeded();
  }

  function executeGoMove(c, r) {
    clearHint();
    const st = FCS.games.go, res = BD.goTryPlace(st, c, r, false);
    if (!res) return;
    recordTurnElapsed(st, st.turn === 'black' ? 'p1' : 'p2'); st.history.push(snapshotState(st));
    st.board = res.nextBoard; st.koPoint = res.newKo; st.consecutivePasses = 0;
    st.lastMove = { fromC: c, fromR: r, toC: c, toR: r };
    const pt = cellCenter(c, r); FCS.audio.playSfx('stone');
    FCS.fx.spawnDust(pt.x, pt.y, cellSize, st.turn === 'black' ? '#475569' : '#f8fafc', 6);
    if (res.captured.length > 0) {
      if (st.turn === 'black') st.capturedByBlack += res.captured.length; else st.capturedByWhite += res.captured.length;
      FCS.audio.playSfx('capture');
      res.captured.forEach(s => { const sp = cellCenter(s.c, s.r); FCS.fx.spawnCaptureBurst(sp.x, sp.y, cellSize, st.turn === 'black'); });
      FCS.fx.spawnFloatingText(pt.x, pt.y - cellSize * 0.4, `提 ${res.captured.length} 子！`, '#b45309');
    }
    st.turn = st.turn === 'black' ? 'white' : 'black';
    pushReplayFrame(st); startTurnTimer(st); updateUI(); scheduleAIIfNeeded();
  }
  function executeGoPass() {
    clearHint(); const st = FCS.games.go;
    if (st.gameOver || FCS.replay.active) return;
    recordTurnElapsed(st, st.turn === 'black' ? 'p1' : 'p2'); st.history.push(snapshotState(st));
    st.consecutivePasses++; st.koPoint = null; FCS.audio.playSfx('select');
    if (st.consecutivePasses >= 2) {
      const sc = BD.goScoreArea(st);
      return triggerWin(st, sc.blackPts > sc.whitePts ? 'p1' : 'p2', `雙方連續虛手終局！黑方 ${sc.blackPts} 目 vs 白方 ${sc.whitePts} 目（含貼目 ${sc.komi}）。`);
    }
    showToast(`${st.turn === 'black' ? '黑方' : '白方'}選擇虛手（再虛手一次將點目終局）`);
    st.turn = st.turn === 'black' ? 'white' : 'black';
    pushReplayFrame(st); startTurnTimer(st); updateUI(); scheduleAIIfNeeded();
  }

  function executeOthelloMove(c, r) {
    clearHint(); const st = FCS.games.othello, flips = BD.oGetFlips(st.board, c, r, st.turn);
    if (flips.length === 0) return;
    recordTurnElapsed(st, st.turn === 'black' ? 'p1' : 'p2'); st.history.push(snapshotState(st));
    const myColor = st.turn, opp = myColor === 'black' ? 'white' : 'black';
    st.board[r][c] = myColor;
    flips.forEach((f, idx) => { st.board[f.r][f.c] = myColor; if (animOn()) flipAnims.push({ c: f.c, r: f.r, from: opp, to: myColor, startTime: performance.now() + idx * 45, duration: 280 }); });
    st.lastMove = { fromC: c, fromR: r, toC: c, toR: r };
    const pt = cellCenter(c, r); FCS.audio.playSfx(flips.length >= 3 ? 'capture' : 'flip');
    FCS.fx.spawnDust(pt.x, pt.y, cellSize, '#fde68a', 8);
    if (flips.length >= 3) FCS.fx.spawnFloatingText(pt.x, pt.y - cellSize * 0.35, `反轉 ${flips.length} 隻！`, '#fde047');
    if (BD.oGetAllValidMoves(st.board, opp).length > 0) st.turn = opp;
    else if (BD.oGetAllValidMoves(st.board, myColor).length > 0) showToast(`${opp === 'black' ? '黑方' : '白方'}無步可行，由${myColor === 'black' ? '黑方' : '白方'}繼續！`);
    else {
      const cnt = BD.oCountDiscs(st.board);
      return triggerWin(st, cnt.black > cnt.white ? 'p1' : (cnt.white > cnt.black ? 'p2' : 'draw'), `終局結算：黑棋 ${cnt.black} 隻 vs 白棋 ${cnt.white} 隻！`);
    }
    pushReplayFrame(st); startTurnTimer(st); updateUI(); scheduleAIIfNeeded();
  }

  function executeGomokuMove(c, r) {
    clearHint(); const st = FCS.games.gomoku;
    if (st.gameOver || st.board[r][c] !== null) return;
    recordTurnElapsed(st, st.turn === 'black' ? 'p1' : 'p2'); st.history.push(snapshotState(st));
    const color = st.turn; st.board[r][c] = color; st.lastMove = { fromC: c, fromR: r, toC: c, toR: r };
    const pt = cellCenter(c, r); FCS.audio.playSfx('stone');
    FCS.fx.spawnDust(pt.x, pt.y, cellSize, color === 'black' ? '#475569' : '#f8fafc', 7);
    const winLine = BD.gomokuCheckWin(st.board, c, r, color);
    if (winLine) { st.winLine = winLine; FCS.fx.spawnCaptureBurst(pt.x, pt.y, cellSize, color === 'black'); return triggerWin(st, color === 'black' ? 'p1' : 'p2', `${color === 'black' ? '黑棋' : '白棋'}成功連成五子！`); }
    if (BD.gomokuIsFull(st.board)) return triggerWin(st, 'draw', '棋盤已滿，雙方和局！');
    st.turn = color === 'black' ? 'white' : 'black';
    pushReplayFrame(st); startTurnTimer(st); updateUI(); scheduleAIIfNeeded();
  }

  function executeConnect4Move(col) {
    clearHint(); const st = FCS.games.connect4;
    if (st.gameOver || dropAnim) return;
    const row = BD.c4GetDropRow(st.board, col); if (row < 0) return;
    recordTurnElapsed(st, st.turn === 'red' ? 'p1' : 'p2'); st.history.push(snapshotState(st));
    const color = st.turn;
    if (!animOn()) { finalizeConnect4Drop(st, col, row, color); return; }
    FCS.audio.playSfx('select');
    dropAnim = { col, targetRow: row, color, startTime: performance.now(), duration: 190 + row * 48 };
  }
  function finalizeConnect4Drop(st, col, row, color) {
    st.board[row][col] = color; st.lastMove = { fromC: col, fromR: row, toC: col, toR: row };
    const pt = cellCenter(col, row); FCS.audio.playSfx('stone');
    FCS.fx.spawnDust(pt.x, pt.y, cellSize, color === 'red' ? '#fca5a5' : '#fde047', 8);
    const winLine = BD.c4CheckWin(st.board, col, row, color);
    if (winLine) { st.winLine = winLine; FCS.fx.spawnCaptureBurst(pt.x, pt.y, cellSize, color === 'red'); return triggerWin(st, color === 'red' ? 'p1' : 'p2', `${color === 'red' ? '紅棋' : '黃棋'}成功連成四子！`); }
    if (BD.c4IsFull(st.board)) return triggerWin(st, 'draw', '棋盤已滿，雙方和局！');
    st.turn = color === 'red' ? 'yellow' : 'red';
    pushReplayFrame(st); startTurnTimer(st); updateUI(); scheduleAIIfNeeded();
  }

  // --- Lost Cities (with Dual-Device P2P Support) ---
  function executeLcPlayOrDiscard(cardId, actionType) {
    clearHint(); const st = FCS.games.lostcities;
    if (st.gameOver || st.phase !== 'play') return;
    if (P2P.isP2PActiveFor('lostcities') && st.turn !== 'p1') return;
    const hand = st.hands[st.turn], idx = hand.findIndex(c => c.id === cardId); if (idx < 0) return;
    const card = hand[idx], sObj = PT.LC_SUITS[PT.LC_SUIT_INDEX[card.suit]];
    if (actionType === 'play') {
      if (!PT.lcCanPlayToExpedition(st.expeditions[st.turn][card.suit], card)) { showToast('此牌數字細過或等於該列頂部，唔可以投入探險（可選擇棄牌）'); return; }
      st.history.push(snapshotState(st)); hand.splice(idx, 1); st.expeditions[st.turn][card.suit].push(card); st.justDiscardedSuit = null;
      st.lastActionText = `${st.turn === 'p1' ? '下方' : '上方'}將【${sObj.short} ${card.isWager ? '🤝加倍' : card.val}】投入探險！請抽 1 張牌`;
      FCS.audio.playSfx('card');
      if (st.expeditions[st.turn][card.suit].length >= 8 && st.turn === 'p1') unlockBadge('lc_master');
    } else {
      st.history.push(snapshotState(st)); hand.splice(idx, 1); st.discards[card.suit].push(card); st.justDiscardedSuit = card.suit;
      st.lastActionText = `${st.turn === 'p1' ? '下方' : '上方'}棄置【${sObj.short} ${card.isWager ? '🤝加倍' : card.val}】，請抽 1 張牌`;
      FCS.audio.playSfx('walk');
    }
    st.selectedCardId = null; st.phase = 'draw';
    if (P2P.isP2PActiveFor('lostcities')) {
      P2P.sendLostCitiesAction(actionType, card);
    }
    pushReplayFrame(st); updateUI();
    if (isAITurn(st)) scheduleAIIfNeeded();
  }
  function executeLcDraw(source) {
    clearHint(); const st = FCS.games.lostcities;
    if (st.gameOver || st.phase !== 'draw') return;
    if (P2P.isP2PActiveFor('lostcities')) {
      if (st.turn !== 'p1' || st.waitingDeck) return;
      P2P.sendLostCitiesDraw(source);
      return;
    }
    let drawn = null;
    if (source === 'deck') { if (st.deck.length === 0) return; drawn = st.deck.pop(); }
    else {
      if (source === st.justDiscardedSuit) { showToast('規則提示：唔可以即刻抽返自己啱啱棄落去嗰張牌！'); return; }
      const pile = st.discards[source]; if (!pile || pile.length === 0) return; drawn = pile.pop();
    }
    recordTurnElapsed(st, st.turn); st.hands[st.turn].push(drawn); PT.lcSortHand(st.hands[st.turn]);
    st.justDiscardedSuit = null; st.phase = 'play'; FCS.audio.playSfx('card');
    if (st.deck.length === 0) {
      const s1 = PT.lcTotalScore(st.expeditions.p1), s2 = PT.lcTotalScore(st.expeditions.p2);
      if (s1 >= 60) unlockBadge('lc_explorer'); if (s1 >= 100) unlockBadge('lc_master');
      return triggerWin(st, s1 > s2 ? 'p1' : (s2 > s1 ? 'p2' : 'draw'), `抽牌堆已耗盡！下方總分 ${s1} 分 vs 上方總分 ${s2} 分。`);
    }
    st.turn = st.turn === 'p1' ? 'p2' : 'p1';
    if (getGameMode('lostcities').mode === '2p') { st.handHidden = true; st.lastActionText = `輪到${st.turn === 'p1' ? '下方探險家' : '上方探險家'}，請按「顯示手牌」繼續`; }
    else { st.handHidden = false; st.lastActionText = st.turn === 'p1' ? '輪到你：揀 1 張牌投入探險或棄牌' : '電腦正在思考出牌…'; }
    pushReplayFrame(st); startTurnTimer(st); updateUI(); scheduleAIIfNeeded();
  }

  // --- Dots & Boxes (2–5P) ---
  function executeDotsEdge(type, r, c) {
    clearHint(); const st = FCS.games.dotsboxes; if (st.gameOver) return;
    if (type === 'h') { if (r < 0 || r >= st.dots || c < 0 || c >= st.dots - 1 || st.hEdges[r][c] >= 0) return; }
    else { if (r < 0 || r >= st.dots - 1 || c < 0 || c >= st.dots || st.vEdges[r][c] >= 0) return; }
    recordTurnElapsed(st, getTurnSlot(st, 'dotsboxes')); st.history.push(snapshotState(st));
    const curP = st.turn;
    if (type === 'h') st.hEdges[r][c] = curP; else st.vEdges[r][c] = curP;
    st.lastEdge = { type, r, c };
    let claimed = 0;
    for (let br = 0; br < st.dots - 1; br++) for (let bc = 0; bc < st.dots - 1; bc++) {
      if (st.boxes[br][bc] < 0 && PT.dotsCountBoxSides(st, br, bc) === 4) {
        st.boxes[br][bc] = curP; st.scores[curP]++; claimed++;
        FCS.fx.spawnCaptureBurst(boardPad + (bc + 0.5) * cellSize, boardPad + (br + 0.5) * cellSize, cellSize, curP === 0);
      }
    }
    if (claimed > 0) {
      FCS.audio.playSfx('capture');
      FCS.fx.spawnFloatingText(boardPad + (c + 0.5) * cellSize, boardPad + (r + 0.5) * cellSize - 12, `+${claimed} 格！再行！`, PT.PARTY_PLAYERS[curP].color);
    } else { FCS.audio.playSfx('stone'); st.turn = (st.turn + 1) % st.playerCount; }

    const totalBoxes = (st.dots - 1) * (st.dots - 1);
    const doneBoxes = st.scores.reduce((a, b) => a + b, 0);
    if (doneBoxes >= totalBoxes) {
      const maxS = Math.max(...st.scores);
      const winners = st.scores.map((s, i) => s === maxS ? i : -1).filter(i => i >= 0);
      const winSlot = winners.length > 1 ? 'draw' : `p${winners[0] + 1}`;
      const summary = st.scores.map((s, i) => `${PT.PARTY_PLAYERS[i].initial} ${s}`).join(' · ');
      return triggerWin(st, winSlot, `全部 ${totalBoxes} 格搶完！比數：${summary} 格！`);
    }
    pushReplayFrame(st); startTurnTimer(st); updateUI(); scheduleAIIfNeeded();
  }

  // --- Chinese Checkers (2–6P Race & 💥 Capture Mode with Multi-Jump Combos!) ---
  function executeCCMove(piece, move) {
    clearHint(); const st = FCS.games.chinesecheckers;
    recordTurnElapsed(st, getTurnSlot(st, 'chinesecheckers'));
    st.history.push(snapshotState(st));
    const fromQ = piece.q, fromR = piece.r;
    st.selectedId = null; st.validMoves = [];

    if (!animOn()) { finalizeCCMove(st, piece, fromQ, fromR, move); return; }
    FCS.audio.playSfx(move.kind === 'capture' ? 'capture' : (move.jumps > 0 ? 'jump' : 'walk'));
    const hops = Math.max(1, move.path.length - 1);
    activeAnim = { game: 'chinesecheckers', pieceId: piece.id, fromQ, fromR, move, path: move.path, startTime: performance.now(), duration: 200 + hops * 130 };
  }

  function finishCCCaptureTurn(st) {
    st.mustChainPieceId = null;
    st.comboCount = 0;
    st.selectedId = null;
    st.validMoves = [];
    if (!PT.ccAnyCaptureAvailable(st)) {
      const maxS = Math.max(...st.scores);
      const winners = st.scores.map((s, i) => s === maxS ? i : -1).filter(i => i >= 0);
      const winSlot = winners.length > 1 ? 'draw' : `p${winners[0] + 1}`;
      const summary = st.scores.map((s, i) => `${PT.PARTY_PLAYERS[i].initial} ${s}分`).join(' · ');
      return triggerWin(st, winSlot, `全場已無可食波子，自動結算！戰績：${summary}`);
    }
    st.turn = (st.turn + 1) % st.playerCount;
    pushReplayFrame(st); startTurnTimer(st); updateUI(); scheduleAIIfNeeded();
  }

  function finalizeCCMove(st, piece, fromQ, fromR, move) {
    piece.q = move.q; piece.r = move.r;
    st.lastMove = { fromQ, fromR, toQ: move.q, toR: move.r };

    if (st.ruleMode === 'capture') {
      // Remove jumped marble & increment score + combo!
      st.pieces = st.pieces.filter(p => p.id !== move.captureId);
      st.scores[st.turn] = (st.scores[st.turn] || 0) + 1;
      st.comboCount = (st.comboCount || 0) + 1;

      const w = canvas.width / dpr, h = canvas.height / dpr;
      const sp = Math.min(w / 10.6, h / 11.8);
      const fx = w / 2 + (move.q + move.r * 0.5) * sp;
      const fy = h / 2 + (move.r * 0.8660254) * sp;
      FCS.fx.spawnCaptureBurst(fx, fy, Math.max(32, sp), st.turn === 0);

      if (st.comboCount >= 2) {
        FCS.audio.playSfx('combo');
        const comboText = `🔥 連食 ×${st.comboCount}！`;
        FCS.fx.spawnFloatingText(fx, fy - 18, comboText, '#fde047');
        showToast(`${PT.PARTY_PLAYERS[st.turn].name} 施展 ${comboText}`);
        const numWord = st.comboCount === 2 ? '兩' : (st.comboCount === 3 ? '三' : String(st.comboCount));
        FCS.audio.speakCantonese(`好嘢！連食${numWord}隻！`);
        if (!isSlotAI(getTurnSlot(st, 'chinesecheckers'), st, 'chinesecheckers')) unlockBadge('multi_jump');
      } else {
        FCS.audio.playSfx('capture');
        FCS.fx.spawnFloatingText(fx, fy - 14, '💥 食子 +1！', '#facc15');
      }

      // Check if same marble can chain another capture!
      const moreCaps = PT.ccGetCaptureMoves(piece, st.pieces);
      if (moreCaps.length > 0) {
        st.mustChainPieceId = piece.id;
        st.selectedId = piece.id;
        st.validMoves = moreCaps;
        pushReplayFrame(st); updateUI(); scheduleAIIfNeeded();
        return;
      }
      finishCCCaptureTurn(st);
      return;
    }

    // Race Mode
    FCS.audio.playSfx(move.jumps >= 2 ? 'combo' : 'stone');
    if (move.jumps >= 2 && !isSlotAI(getTurnSlot(st, 'chinesecheckers'), st, 'chinesecheckers')) {
      unlockBadge('multi_jump'); showToast(`⚡ 精彩 ${move.jumps} 連環飛跳！`);
      FCS.audio.speakCantonese(`好嘢！${move.jumps}連跳！`);
    }
    if (PT.ccCheckRaceWinner(st, piece.owner)) {
      return triggerWin(st, `p${piece.owner + 1}`, `${PT.PARTY_PLAYERS[piece.owner].name}全部 6 粒波子率先進駐對面星角奪冠！`);
    }
    st.turn = (st.turn + 1) % st.playerCount;
    pushReplayFrame(st); startTurnTimer(st); updateUI(); scheduleAIIfNeeded();
  }

  // --- Gobblet Gobblers ---
  function executeGobbletMove(mv) {
    clearHint(); const st = FCS.games.gobblet; if (st.gameOver) return;
    const owner = st.turn;
    recordTurnElapsed(st, getTurnSlot(st, 'gobblet')); st.history.push(snapshotState(st));
    st.selectedReserve = null; st.selectedCell = null;

    const targetBefore = PT.gobTop(st.board, mv.toC, mv.toR);
    if (mv.kind === 'reserve') {
      const idx = st.reserves[owner].indexOf(mv.size); if (idx < 0) return;
      st.reserves[owner].splice(idx, 1); st.board[mv.toR][mv.toC].push({ owner, size: mv.size });
    } else {
      const popped = st.board[mv.fromR][mv.fromC].pop(); if (!popped) return;
      st.board[mv.toR][mv.toC].push(popped);
    }
    st.lastMove = { toC: mv.toC, toR: mv.toR };
    FCS.audio.playSfx(targetBefore ? 'gobble' : 'stone');
    if (targetBefore) {
      const sizeTxt = mv.size === 3 ? '大' : '中';
      showToast(`🪆 ${PT.PARTY_PLAYERS[owner].name}用【${sizeTxt}棋】成功冚食！`);
      FCS.audio.speakCantonese('大食細！');
    }

    const wins = PT.gobFindWinLines(st.board);
    if (wins.length > 0) {
      const oppWin = wins.find(w => w.owner !== owner), chosen = oppWin || wins[0];
      st.winLine = chosen.line;
      const reason = oppWin
        ? `${PT.PARTY_PLAYERS[owner].name}搬走棋子露出了${PT.PARTY_PLAYERS[chosen.owner].name}嘅三連勝線！`
        : `${PT.PARTY_PLAYERS[chosen.owner].name}成功連成三子奪冠！`;
      return triggerWin(st, `p${chosen.owner + 1}`, reason);
    }
    st.turn = (st.turn + 1) % st.playerCount;
    pushReplayFrame(st); startTurnTimer(st); updateUI(); scheduleAIIfNeeded();
  }

  // --- Snakes & Ladders (2–5P) ---
  function executeSnakesLaddersRoll() {
    clearHint(); const st = FCS.games.snakesladders;
    if (st.gameOver || slAnim) return;
    const pIdx = st.turn;
    recordTurnElapsed(st, getTurnSlot(st, 'snakesladders')); st.history.push(snapshotState(st));

    const diceVal = 1 + Math.floor(Math.random() * 6);
    st.lastDice = diceVal;
    const startTile = st.positions[pIdx], steps = [];
    let cur = startTile, dir = 1;
    for (let i = 0; i < diceVal; i++) { if (cur === 36) dir = -1; cur += dir; steps.push(cur); }
    const landedTile = cur;
    let specialTarget = null, specialType = null;
    if (PT.SL_LADDERS[landedTile]) { specialTarget = PT.SL_LADDERS[landedTile]; specialType = 'ladder'; }
    else if (PT.SL_SNAKES[landedTile]) { specialTarget = PT.SL_SNAKES[landedTile]; specialType = 'snake'; }

    if (!animOn()) { finalizeSnakesLaddersRoll(st, pIdx, diceVal, specialTarget || landedTile, specialType, landedTile); return; }
    FCS.audio.playSfx('dice');
    slAnim = { phase: 'dice', playerIdx: pIdx, diceVal, steps, stepIdx: 0, fromTile: startTile, toTile: steps[0], isHop: true, specialTarget, specialType, landedTile, startTime: performance.now(), diceDur: 460, stepStart: 0, stepDur: 175 };
    updateUI();
  }

  function stepSnakesLaddersAnim(now) {
    if (!slAnim) return;
    const st = FCS.games.snakesladders;
    if (slAnim.phase === 'dice') {
      if (now - slAnim.startTime >= slAnim.diceDur) { slAnim.phase = 'move'; slAnim.stepStart = now; FCS.audio.playSfx('walk'); }
      return;
    }
    if (slAnim.phase === 'move' && now - slAnim.stepStart >= slAnim.stepDur) {
      st.positions[slAnim.playerIdx] = slAnim.toTile;
      if (slAnim.isHop && slAnim.stepIdx + 1 < slAnim.steps.length) {
        slAnim.stepIdx++; slAnim.fromTile = slAnim.toTile; slAnim.toTile = slAnim.steps[slAnim.stepIdx]; slAnim.stepStart = now; FCS.audio.playSfx('walk');
      } else if (slAnim.isHop && slAnim.specialTarget) {
        slAnim.isHop = false; slAnim.fromTile = slAnim.landedTile; slAnim.toTile = slAnim.specialTarget; slAnim.stepStart = now; slAnim.stepDur = 460;
        FCS.audio.playSfx(slAnim.specialType === 'ladder' ? 'ladder' : 'snake');
        FCS.audio.speakCantonese(slAnim.specialType === 'ladder' ? '爬梯飛升！' : '哎呀，踩中蛇滑落去啦！');
        const g = PT.slTileToGrid(slAnim.landedTile), pt = cellCenter(g.c, g.r);
        FCS.fx.spawnFloatingText(pt.x, pt.y - 12, slAnim.specialType === 'ladder' ? '🪜 爬梯飛升！' : '🐍 滑落去啦！', slAnim.specialType === 'ladder' ? '#15803d' : '#dc2626');
      } else {
        const done = slAnim; slAnim = null;
        finalizeSnakesLaddersRoll(st, done.playerIdx, done.diceVal, done.specialTarget || done.landedTile, done.specialType, done.landedTile);
      }
    }
  }

  function finalizeSnakesLaddersRoll(st, pIdx, diceVal, finalTile, specialType, landedTile) {
    st.positions[pIdx] = finalTile;
    const pl = PT.PARTY_PLAYERS[pIdx];
    if (finalTile === 36) {
      st.lastEvent = `${pl.name}擲出 ${diceVal} 點直衝 36 格奪冠！`;
      return triggerWin(st, `p${pIdx + 1}`, `${pl.name}擲出 ${diceVal} 點率先到達終點第 36 格！`);
    }
    let ev = `${pl.name}擲出 ${diceVal} 點行到第 ${landedTile} 格`;
    if (specialType === 'ladder') ev += `，🪜 爬梯飛升至 ${finalTile} 格！`;
    else if (specialType === 'snake') ev += `，🐍 踩中蛇滑落至 ${finalTile} 格！`;
    if (diceVal === 6) { ev += ' 🎉 擲出 6 點再賞多擲一次！'; FCS.audio.playSfx('capture'); }
    else st.turn = (st.turn + 1) % st.playerCount;
    st.lastEvent = ev;
    pushReplayFrame(st); startTurnTimer(st); updateUI(); scheduleAIIfNeeded();
  }

  // --- ✈️ Ludo Express (NEW 15th Game, 2–4P) ---
  function executeLudoRoll() {
    clearHint(); const st = FCS.games.ludo;
    if (st.gameOver || st.phase !== 'roll' || ludoDiceAnim) return;
    recordTurnElapsed(st, getTurnSlot(st, 'ludo'));
    st.history.push(snapshotState(st));
    const val = 1 + Math.floor(Math.random() * 6);
    st.diceVal = val;

    if (!animOn()) { finishLudoRoll(st, val); return; }
    FCS.audio.playSfx('dice');
    ludoDiceAnim = { val, startTime: performance.now(), dur: 440 };
    updateUI();
  }

  function finishLudoRoll(st, val) {
    const owner = st.turn, pl = PT.PARTY_PLAYERS[owner];
    const movable = PT.ludoGetMovablePlanes(st, owner, val);
    if (movable.length === 0) {
      st.lastEvent = `${pl.name}擲出 ${val} 點，基地需擲 5 或 6 先可起飛！換下一位`;
      st.turn = (st.turn + 1) % st.playerCount;
      st.phase = 'roll';
      pushReplayFrame(st); startTurnTimer(st); updateUI(); scheduleAIIfNeeded();
      return;
    }
    if (movable.length === 1) {
      executeLudoPlaneMove(movable[0].id, false);
      return;
    }
    st.phase = 'choose';
    st.lastEvent = `${pl.name}擲出 ${val} 點！請點擊發光飛機起飛或前進`;
    updateUI();
    if (isAITurn(st)) scheduleAIIfNeeded();
  }

  function executeLudoPlaneMove(planeId, saveHist = true) {
    clearHint(); const st = FCS.games.ludo;
    const plane = st.planes.find(p => p.id === planeId);
    if (!plane || st.gameOver) return;
    if (saveHist) st.history.push(snapshotState(st));

    const dice = st.diceVal || 1;
    const wasHangar = plane.progress === -1;
    const sim = PT.ludoSimulatePlaneMove(st, plane, dice);
    plane.progress = sim.nextProg;

    const g = PT.ludoPlaneGridPos(plane), pt = cellCenter(g.c, g.r);
    const pl = PT.PARTY_PLAYERS[plane.owner];
    let msg = wasHangar ? `${pl.name} ${plane.slot + 1} 號飛機起飛！` : `${pl.name} ${plane.slot + 1} 號飛機前進 ${dice} 格`;

    if (sim.jumped) {
      FCS.audio.playSfx('fly');
      FCS.fx.spawnFloatingText(pt.x, pt.y - 14, '✈️ 同色飛躍！', pl.color);
      FCS.audio.speakCantonese('同色飛躍！');
      msg += '，✈️ 同色飛躍 +4 格！';
    } else {
      FCS.audio.playSfx('walk');
    }

    if (sim.bumped.length > 0) {
      sim.bumped.forEach(oppP => { oppP.progress = -1; });
      FCS.audio.playSfx('crash');
      FCS.fx.spawnCaptureBurst(pt.x, pt.y, cellSize, plane.owner === 0);
      FCS.fx.spawnFloatingText(pt.x, pt.y - 26, '💥 撞返基地！', '#dc2626');
      FCS.audio.speakCantonese('砰！撞返基地啦！');
      msg += ' 💥 撞返敵機返基地！';
    }

    if (plane.progress >= 35) {
      FCS.audio.playSfx('combo');
      FCS.fx.spawnCaptureBurst(pt.x, pt.y, cellSize, true);
      msg += ' 🏆 抵達終點！';
    }

    // Check if BOTH planes reached home (35)
    const doneCount = st.planes.filter(p => p.owner === plane.owner && p.progress >= 35).length;
    if (doneCount >= 2) {
      st.lastEvent = msg;
      return triggerWin(st, `p${plane.owner + 1}`, `${pl.name}兩隻飛機率先全部抵達終點 🏆 奪冠！`);
    }

    st.phase = 'roll';
    if (dice === 6) {
      msg += ' 🎉 擲出 6 點賞多擲一次！';
    } else {
      st.turn = (st.turn + 1) % st.playerCount;
    }
    st.lastEvent = msg;
    pushReplayFrame(st); startTurnTimer(st); updateUI(); scheduleAIIfNeeded();
  }

  // --- 🏙️ Mini HK Monopoly (v5.0.0, 2–4P + AI + QR P2P) ---
  function executeHkmRoll() {
    clearHint(); const st = FCS.games.hkmonopoly;
    if (!st || st.gameOver || st.phase !== 'roll' || hkmDiceAnim) return;
    recordTurnElapsed(st, getTurnSlot(st, 'hkmonopoly'));
    st.history.push(snapshotState(st));
    const val = 1 + Math.floor(Math.random() * 6);
    st.diceVal = val;
    if (!animOn()) { finishHkmRoll(st, val); return; }
    FCS.audio.playSfx('dice');
    hkmDiceAnim = { val, startTime: performance.now(), dur: 420 };
    updateUI();
  }

  function finishHkmRoll(st, val) {
    const pIdx = st.turn;
    const p = st.players[pIdx];
    const prevPos = p.pos;
    const nextPos = (prevPos + val) % FCS.v5.HKM_TILES.length;
    if (prevPos + val >= FCS.v5.HKM_TILES.length) {
      p.cash += 2000;
      FCS.audio.playSfx('combo');
    }
    p.pos = nextPos;
    const res = FCS.v5.hkmResolveLanding(st, pIdx, nextPos);
    if (res.voice) FCS.audio.speakCantonese(res.voice);
    else FCS.audio.playSfx('walk');

    const endChk = FCS.v5.hkmCheckEnd(st);
    if (endChk.over) {
      const winSlot = endChk.winnerIdx < 0 ? 'draw' : `p${endChk.winnerIdx + 1}`;
      return triggerWin(st, winSlot, endChk.reason);
    }

    if (res.needsDecision) {
      st.phase = 'decide';
      pushReplayFrame(st); updateUI();
      if (isAITurn(st)) scheduleAIIfNeeded();
      return;
    }

    FCS.v5.hkmAdvanceTurn(st);
    const endAfter = FCS.v5.hkmCheckEnd(st);
    if (endAfter.over) {
      const winSlot = endAfter.winnerIdx < 0 ? 'draw' : `p${endAfter.winnerIdx + 1}`;
      return triggerWin(st, winSlot, endAfter.reason);
    }
    pushReplayFrame(st); startTurnTimer(st); updateUI(); scheduleAIIfNeeded();
  }

  function executeHkmDecision(buy) {
    clearHint(); const st = FCS.games.hkmonopoly;
    if (!st || st.gameOver || st.phase !== 'decide') return;
    const pIdx = st.turn, p = st.players[pIdx], t = FCS.v5.HKM_TILES[st.pendingTile];
    const pl = PT.PARTY_PLAYERS[pIdx];
    if (buy && t) {
      if (st.owners[t.idx] === undefined && p.cash >= t.price) {
        p.cash -= t.price;
        st.owners[t.idx] = pIdx;
        st.houses[t.idx] = 0;
        st.lastEvent = `🏠 ${pl.name} 豪擲 HK$${t.price.toLocaleString()} 購入【${t.name}】！`;
        FCS.audio.playSfx('capture');
        FCS.audio.speakCantonese(`恭喜買起${t.name}！`);
      } else if (st.owners[t.idx] === pIdx && (st.houses[t.idx] || 0) < 3 && p.cash >= t.build) {
        p.cash -= t.build;
        st.houses[t.idx] = (st.houses[t.idx] || 0) + 1;
        st.lastEvent = `🏗️ ${pl.name} 喺【${t.name}】加建第 ${st.houses[t.idx]} 層立體小樓！`;
        FCS.audio.playSfx('combo');
        FCS.audio.speakCantonese(`${t.name}起樓成功！`);
      }
    } else if (t) {
      st.lastEvent = `⏭ ${pl.name} 選擇保留現金，結束本回合`;
      FCS.audio.playSfx('select');
    }
    FCS.v5.hkmAdvanceTurn(st);
    const endChk = FCS.v5.hkmCheckEnd(st);
    if (endChk.over) {
      const winSlot = endChk.winnerIdx < 0 ? 'draw' : `p${endChk.winnerIdx + 1}`;
      return triggerWin(st, winSlot, endChk.reason);
    }
    pushReplayFrame(st); startTurnTimer(st); updateUI(); scheduleAIIfNeeded();
  }

  // --- 🃏 Family Memory Match (v5.0.0, 1–4P + AI + QR P2P) ---
  function executeMemoryFlip(cardIdx) {
    clearHint(); const st = FCS.games.memorymatch;
    if (!st || st.gameOver) return;
    if (Date.now() < (st.lockUntil || 0)) return;
    const card = st.cards[cardIdx];
    if (!card || card.faceUp || card.matched) return;

    card.faceUp = true;
    card.flipTs = performance.now();
    st.aiMemory[cardIdx] = card.pairId;
    st.flippedIds.push(cardIdx);
    FCS.audio.playSfx('flip');

    if (st.flippedIds.length < 2) {
      pushReplayFrame(st); updateUI();
      if (isAITurn(st)) scheduleAIIfNeeded();
      return;
    }

    st.moves++;
    const [i1, i2] = st.flippedIds;
    const c1 = st.cards[i1], c2 = st.cards[i2];
    const pIdx = st.turn;
    const pl = PT.PARTY_PLAYERS[pIdx];

    if (c1.pairId === c2.pairId) {
      c1.matched = true; c2.matched = true;
      c1.matchedBy = pIdx; c2.matchedBy = pIdx;
      st.flippedIds = [];
      st.matchedPairs++;
      st.combos[pIdx] = (st.combos[pIdx] || 0) + 1;
      const pts = st.combos[pIdx] >= 2 ? (1 + st.combos[pIdx] - 1) : 1;
      st.scores[pIdx] = (st.scores[pIdx] || 0) + pts;
      FCS.audio.playSfx(st.combos[pIdx] >= 2 ? 'combo' : 'capture');
      if (st.combos[pIdx] >= 2) {
        showToast(`🔥 ${pl.name} 連續配對 Combo ×${st.combos[pIdx]}（+${pts} 分）！`);
        FCS.audio.speakCantonese(`好嘢！連中${st.combos[pIdx]}對！`);
      }
      st.lastEvent = `✨ ${pl.name} 配對成功【${c1.emoji} ${c1.name}】！（+${pts} 分，再翻一對！）`;

      if (st.matchedPairs >= st.totalPairs) {
        if (st.playerCount === 1) {
          const sec = Math.floor((Date.now() - st.startTs) / 1000);
          return triggerWin(st, 'p1', `全部 ${st.totalPairs} 對配對完成！共 ${st.moves} 次翻牌 · 用時 ${formatDuration(sec)} · 得分 ${st.scores[0]} 分！`);
        }
        const mx = Math.max(...st.scores);
        const winners = st.scores.map((s, i) => s === mx ? i : -1).filter(i => i >= 0);
        const winSlot = winners.length > 1 ? 'draw' : `p${winners[0] + 1}`;
        const sum = st.scores.map((s, i) => `${PT.PARTY_PLAYERS[i].initial} ${s}分`).join(' · ');
        return triggerWin(st, winSlot, `全部 ${st.totalPairs} 對翻完！戰績：${sum}`);
      }
      pushReplayFrame(st); startTurnTimer(st); updateUI(); scheduleAIIfNeeded();
    } else {
      st.combos[pIdx] = 0;
      st.lockUntil = Date.now() + 720;
      st.lastEvent = `${pl.name} 翻出【${c1.name}】與【${c2.name}】，唔同喎，轉交下一位…`;
      pushReplayFrame(st); updateUI();
      setTimeout(() => {
        if (FCS.games.memorymatch !== st || st.gameOver) return;
        c1.faceUp = false; c2.faceUp = false;
        c1.flipTs = performance.now(); c2.flipTs = performance.now();
        st.flippedIds = [];
        st.lockUntil = 0;
        if (st.playerCount > 1) st.turn = (st.turn + 1) % st.playerCount;
        pushReplayFrame(st); startTurnTimer(st); updateUI(); scheduleAIIfNeeded();
      }, 720);
    }
  }

  // ==================== AI DISPATCHER ====================
  function computeBestMoveForCurrentGame(level) {
    const st = getActiveState(), gk = FCS.currentGame;
    if (!st || st.gameOver) return null;
    if (gk === 'jungle') return CL.aiChooseJungle(st, st.turn, level);
    if (gk === 'xiangqi') return CL.aiChooseXiangqi(st, st.turn, level);
    if (gk === 'banqi') return CL.aiChooseBanqi(st, st.turn, level);
    if (gk === 'chess') return CL.aiChooseChess(st, st.turn, level);
    if (gk === 'go') return BD.aiChooseGo(st, st.turn, level);
    if (gk === 'othello') return BD.aiChooseOthello(st, st.turn, level);
    if (gk === 'gomoku') return BD.aiChooseGomoku(st, st.turn, level);
    if (gk === 'connect4') return BD.aiChooseConnect4(st, st.turn, level);
    if (gk === 'lostcities') return PT.aiChooseLostCities(st, st.turn, level);
    if (gk === 'dotsboxes') return PT.aiChooseDotsBoxes(st, level);
    if (gk === 'checkers') return BD.aiChooseCheckers(st, st.turn, level);
    if (gk === 'chinesecheckers') return PT.aiChooseChineseCheckers(st, st.turn, level);
    if (gk === 'gobblet') return PT.aiChooseGobblet(st, st.turn, level);
    if (gk === 'snakesladders') return PT.aiHintSnakesLadders(st);
    if (gk === 'ludo') return PT.aiChooseLudo(st, st.turn, level);
    if (gk === 'hkmonopoly') return FCS.v5.aiChooseHkMonopoly(st, level);
    if (gk === 'memorymatch') return FCS.v5.hintMemoryMatch(st);
    if (gk === 'battleship') {
      const pt = HD.hintBattleship(st);
      return pt ? { data: pt, reason: `建議射擊雷達坐標 ${'ABCDEFGHIJ'[pt.c]}${pt.r + 1}！` } : null;
    }
    if (gk === 'guesswho') {
      const h = HD.hintGuessWho(st);
      return h ? { data: h, reason: h.text } : null;
    }
    if (gk === 'junqi') {
      const mv = HD.hintJunqi(st);
      return mv ? { data: mv, reason: mv.attack ? '建議主動出擊試探敵方暗棋！' : '建議推進部隊佔據有利陣地！' } : null;
    }
    if (gk === 'mastermind') {
      const code = HD.hintMastermind(st);
      if (!code) return null;
      const lbl = code.map(id => HD.MM_COLORS[id].name).join('·');
      return { data: code, reason: `根據現有黑白釘線索，建議猜測【${lbl}】！` };
    }
    if (gk === 'uno') {
      const mySeat = P2P.isP2PActiveFor('uno') ? FCS.net.getMySeat() : st.turn;
      const h = P2.hintUno(st, mySeat);
      return h ? { data: h, reason: h.reason } : null;
    }
    if (gk === 'minesweeper') {
      const h = P2.hintMinesweeper(st);
      return h ? { data: h, reason: h.reason } : null;
    }
    return null;
  }

  function scheduleAIIfNeeded() {
    const st = getActiveState();
    if (!st || st.gameOver || FCS.replay.active || !isAITurn(st)) return;
    cancelPendingAI();
    FCS.aiThinking = true;
    updateUI();
    const gkSnap = FCS.currentGame;
    const delay = animOn() ? 420 : 150;
    FCS.aiTimeoutId = setTimeout(() => {
      FCS.aiTimeoutId = null;
      if (FCS.currentGame !== gkSnap || FCS.replay.active) { FCS.aiThinking = false; return; }
      const curSt = getActiveState();
      if (!curSt || curSt.gameOver || !isAITurn(curSt)) { FCS.aiThinking = false; updateUI(); return; }
      const lv = getSlotAILevel(getTurnSlot(curSt, gkSnap), gkSnap);
      if (P2P.isHiddenGame(gkSnap) || P2P.isParty2Game(gkSnap)) {
        FCS.aiThinking = false;
        P2P.runHiddenAITurn(gkSnap, lv);
        return;
      }
      const choice = computeBestMoveForCurrentGame(lv);
      FCS.aiThinking = false;
      if (!choice) { updateUI(); return; }
      if (gkSnap === 'jungle' || gkSnap === 'xiangqi' || gkSnap === 'chess' || gkSnap === 'checkers') executePieceMove(choice.piece, choice.move);
      else if (gkSnap === 'banqi') { if (choice.kind === 'flip') executeBanqiFlip(choice.piece); else executePieceMove(choice.piece, choice.move); }
      else if (gkSnap === 'go') { if (choice.pass) executeGoPass(); else executeGoMove(choice.c, choice.r); }
      else if (gkSnap === 'othello') executeOthelloMove(choice.c, choice.r);
      else if (gkSnap === 'gomoku') executeGomokuMove(choice.c, choice.r);
      else if (gkSnap === 'connect4') executeConnect4Move(choice.col);
      else if (gkSnap === 'lostcities') { if (choice.lcAction) executeLcPlayOrDiscard(choice.cardId, choice.lcAction); else if (choice.lcDraw) executeLcDraw(choice.lcDraw); }
      else if (gkSnap === 'dotsboxes') executeDotsEdge(choice.edge.type, choice.edge.r, choice.edge.c);
      else if (gkSnap === 'chinesecheckers') executeCCMove(choice.piece, choice.move);
      else if (gkSnap === 'gobblet') executeGobbletMove(choice.move);
      else if (gkSnap === 'snakesladders') executeSnakesLaddersRoll();
      else if (gkSnap === 'ludo') { if (choice.ludoRoll) executeLudoRoll(); else if (choice.planeId) executeLudoPlaneMove(choice.planeId, false); }
      else if (gkSnap === 'hkmonopoly') { if (choice.hkmRoll) executeHkmRoll(); else executeHkmDecision(Boolean(choice.hkmBuy)); }
      else if (gkSnap === 'memorymatch') {
        const pick = FCS.v5.aiChooseMemoryCard(curSt, lv);
        if (pick >= 0) executeMemoryFlip(pick);
      }
    }, delay);
  }

  // ==================== VALID HINTS, ANIMATED PIECE & MAIN LOOP ====================
  function drawValidMoveHints(st, now) {
    const pulse = animOn() ? (0.5 + 0.5 * Math.sin(now * 0.008)) : 0.85;
    for (const m of (st.validMoves || [])) {
      const { x, y } = cellCenter(m.c, m.r);
      ctx.save();
      if (m.capture) {
        ctx.strokeStyle = `rgba(220, 38, 38, ${0.65 + pulse * 0.35})`; ctx.lineWidth = Math.max(3, cellSize * 0.08);
        ctx.beginPath(); ctx.arc(x, y, cellSize * 0.44, 0, Math.PI * 2); ctx.stroke();
      } else if (m.kind === 'jump' && FCS.currentGame === 'jungle') {
        ctx.fillStyle = `rgba(245, 158, 11, ${0.38 + pulse * 0.25})`; ctx.beginPath(); ctx.arc(x, y, cellSize * 0.29, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#b45309'; ctx.lineWidth = 2.4; ctx.stroke();
        ctx.fillStyle = '#78350f'; ctx.font = `900 ${Math.max(10, Math.floor(cellSize * 0.23))}px ${FONT_STACK}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('跳', x, y);
      } else {
        ctx.fillStyle = (FCS.currentGame === 'jungle' && (m.kind === 'splashIn' || m.kind === 'swim'))
          ? `rgba(255,255,255,${0.58 + pulse * 0.35})` : `rgba(22,163,74,${0.5 + pulse * 0.35})`;
        ctx.beginPath(); ctx.arc(x, y, cellSize * 0.19, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawAnimatedPiece(st, now, flipped) {
    const a = activeAnim, t = Math.min(1, (now - a.startTime) / a.duration);
    const p = st.pieces.find(item => item.id === a.pieceId);
    if (!p) { activeAnim = null; return; }
    if (a.mode === 'flip') {
      const pt = cellCenter(p.c, p.r), sx = Math.max(0.06, Math.abs(Math.cos(t * Math.PI)));
      const rot180 = Boolean(flipped || (st.p2Color && p.side === st.p2Color && shouldRotateP2()));
      RC.drawChineseChessPiece(ctx, p.side, p.type, pt.x, pt.y - Math.sin(t * Math.PI) * 10, cellSize * 0.42, 1 + Math.sin(t * Math.PI) * 0.12, false, rot180, t >= 0.5, sx);
      if (t >= 1) { activeAnim = null; finalizeBanqiFlip(st, p); }
      return;
    }
    const start = cellCenter(a.fromC, a.fromR), end = cellCenter(a.toC, a.toR), ease = 1 - Math.pow(1 - t, 3);
    let curX = start.x + (end.x - start.x) * ease, curY = start.y + (end.y - start.y) * ease;
    let arcH = Math.sin(t * Math.PI) * cellSize * 0.16, scale = 1 + Math.sin(t * Math.PI) * 0.06;

    if (a.game === 'jungle') {
      if (a.animStyle === 'elephantStomp') {
        const se = t < 0.7 ? (t / 0.7) * 0.85 : 0.85 + Math.pow((t - 0.7) / 0.3, 2) * 0.15;
        curX = start.x + (end.x - start.x) * se; curY = start.y + (end.y - start.y) * se;
        arcH = t < 0.72 ? Math.sin((t / 0.72) * Math.PI * 0.85) * cellSize * 0.55 : (1 - (t - 0.72) / 0.28) * cellSize * 0.25;
        scale = 1 + (arcH / cellSize) * 0.35;
      } else if (a.animStyle === 'lionJump' || a.animStyle === 'tigerJump') {
        arcH = Math.sin(t * Math.PI) * cellSize * 1.2; scale = 1 + Math.sin(t * Math.PI) * 0.32;
      } else if (a.animStyle === 'lionBound') { arcH = Math.sin(t * Math.PI) * cellSize * 0.52; scale = 1 + Math.sin(t * Math.PI) * 0.18; }
      else if (a.animStyle === 'tigerPounce') { arcH = Math.sin(t * Math.PI) * cellSize * 0.38; scale = 1 + Math.sin(t * Math.PI) * 0.16; }
      else if (a.animStyle === 'leopardDash') {
        for (let g = 1; g <= 3; g++) {
          const gt = Math.max(0, t - g * 0.11), ge = 1 - Math.pow(1 - gt, 3);
          RC.drawJunglePiece(ctx, p, start.x + (end.x - start.x) * ge, start.y + (end.y - start.y) * ge, cellSize, 0.94, 0.38 - g * 0.1, false, false, false, shouldRotateP2());
        }
      } else if (a.animStyle === 'dogBounce') { arcH = Math.abs(Math.sin(t * Math.PI * 2)) * cellSize * 0.36; }
      else if (a.animStyle === 'ratScurry') {
        const px = -(end.y - start.y), py = end.x - start.x, len = Math.hypot(px, py) || 1, w = Math.sin(t * Math.PI * 4) * cellSize * 0.1;
        curX += (px / len) * w; curY += (py / len) * w;
      } else if (a.animStyle === 'splashIn' || a.animStyle === 'splashOut') { arcH = Math.sin(t * Math.PI) * cellSize * 0.48; }
      RC.drawJunglePiece(ctx, p, curX, curY - arcH, cellSize, scale, 1, false, false, false, shouldRotateP2(), flipped);
    } else if (a.game === 'xiangqi') {
      if (a.move.kind === 'jump') { arcH = Math.sin(t * Math.PI) * cellSize * 0.65; scale = 1 + Math.sin(t * Math.PI) * 0.2; }
      RC.drawChineseChessPiece(ctx, p.side, p.type, curX, curY - arcH, cellSize * 0.44, scale, false, Boolean(flipped || (p.side === 'black' && shouldRotateP2())), true, 1);
    } else if (a.game === 'banqi') {
      if (a.move.kind === 'jump') { arcH = Math.sin(t * Math.PI) * cellSize * 0.7; scale = 1 + Math.sin(t * Math.PI) * 0.22; }
      RC.drawChineseChessPiece(ctx, p.side, p.type, curX, curY - arcH, cellSize * 0.42, scale, false, Boolean(flipped || (st.p2Color && p.side === st.p2Color && shouldRotateP2())), true, 1);
    } else if (a.game === 'chess') {
      if (a.move.kind === 'jump') { arcH = Math.sin(t * Math.PI) * cellSize * 0.65; scale = 1 + Math.sin(t * Math.PI) * 0.2; }
      RC.drawChessPiece(ctx, p, curX, curY - arcH, cellSize, scale, false, shouldRotateP2(), flipped);
      if (a.castleRookId) {
        const rk = st.pieces.find(x => x.id === a.castleRookId);
        if (rk) { const rStart = cellCenter(a.rookFromC, a.fromR), rEnd = cellCenter(a.rookToC, a.fromR); RC.drawChessPiece(ctx, rk, rStart.x + (rEnd.x - rStart.x) * ease, rStart.y, cellSize, 1, false, shouldRotateP2(), flipped); }
      }
    } else if (a.game === 'checkers') {
      if (a.move.kind === 'jump') { arcH = Math.sin(t * Math.PI) * cellSize * 0.72; scale = 1 + Math.sin(t * Math.PI) * 0.22; }
      RB.drawCheckerPiece(ctx, p, curX, curY - arcH, cellSize, scale, false);
    }
    if (t >= 1) { activeAnim = null; finalizePieceMove(st, p, a.fromC, a.fromR, a.toC, a.toR, a.move, a.victim); }
  }

  function drawHintOverlay(now) {
    const hm = FCS.hintMove;
    if (!hm || hm.game !== FCS.currentGame || ['lostcities', 'dotsboxes', 'chinesecheckers', 'gobblet', 'snakesladders', 'ludo', 'battleship', 'guesswho', 'junqi', 'mastermind', 'uno', 'quickdraw', 'minesweeper', 'hkmonopoly', 'nonogram', 'pegsolitaire', 'memorymatch'].includes(FCS.currentGame)) return;
    const pulse = animOn() ? (0.55 + 0.45 * Math.sin(now * 0.009)) : 0.9;
    const fromPt = cellCenter(hm.fromC, hm.fromR), toPt = cellCenter(hm.toC, hm.toR);
    ctx.save();
    if (hm.fromC === hm.toC && hm.fromR === hm.toR) {
      ctx.strokeStyle = `rgba(34,211,238,${pulse})`; ctx.lineWidth = Math.max(3.2, cellSize * 0.09);
      ctx.beginPath(); ctx.arc(toPt.x, toPt.y, cellSize * 0.46, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = `rgba(250,204,21,${0.22 + pulse * 0.2})`; ctx.beginPath(); ctx.arc(toPt.x, toPt.y, cellSize * 0.34, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#083344'; ctx.font = `900 ${Math.max(11, Math.floor(cellSize * 0.3))}px ${FONT_STACK}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
      ctx.strokeText('建議', toPt.x, toPt.y); ctx.fillText('建議', toPt.x, toPt.y);
    } else {
      ctx.strokeStyle = `rgba(250,204,21,${pulse})`; ctx.lineWidth = Math.max(3, cellSize * 0.08);
      ctx.beginPath(); ctx.arc(fromPt.x, fromPt.y, cellSize * 0.45, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = `rgba(34,211,238,${pulse})`; ctx.lineWidth = Math.max(3.5, cellSize * 0.09);
      ctx.beginPath(); ctx.arc(toPt.x, toPt.y, cellSize * 0.45, 0, Math.PI * 2); ctx.stroke();
      const dx = toPt.x - fromPt.x, dy = toPt.y - fromPt.y, ang = Math.atan2(dy, dx), headLen = Math.max(11, cellSize * 0.32);
      ctx.strokeStyle = `rgba(34,211,238,${0.78 + pulse * 0.22})`; ctx.lineWidth = Math.max(4, cellSize * 0.11); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(fromPt.x, fromPt.y); ctx.lineTo(toPt.x - Math.cos(ang) * headLen * 0.65, toPt.y - Math.sin(ang) * headLen * 0.65); ctx.stroke();
      ctx.fillStyle = '#22d3ee'; ctx.beginPath(); ctx.moveTo(toPt.x, toPt.y);
      ctx.lineTo(toPt.x - headLen * Math.cos(ang - 0.45), toPt.y - headLen * Math.sin(ang - 0.45));
      ctx.lineTo(toPt.x - headLen * Math.cos(ang + 0.45), toPt.y - headLen * Math.sin(ang + 0.45)); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function loop(now) {
    const st = getActiveState();
    FCS.fx.applyShake(document.getElementById('boardWrapper'), now);
    if (slAnim && FCS.currentGame === 'snakesladders') stepSnakesLaddersAnim(now);
    if (ludoDiceAnim && FCS.currentGame === 'ludo' && now - ludoDiceAnim.startTime >= ludoDiceAnim.dur) {
      const done = ludoDiceAnim; ludoDiceAnim = null; finishLudoRoll(FCS.games.ludo, done.val);
    }
    if (hkmDiceAnim && FCS.currentGame === 'hkmonopoly' && now - hkmDiceAnim.startTime >= hkmDiceAnim.dur) {
      const done = hkmDiceAnim; hkmDiceAnim = null; finishHkmRoll(FCS.games.hkmonopoly, done.val);
    }

    const gk = FCS.currentGame;
    const flipped = P2P.isPerspectiveFlipped(gk);
    const cssW = canvas.width / dpr, cssH = canvas.height / dpr;

    const env = {
      cellSize, boardPad, dpr, cellCenter, shouldRotateP2, isAITurn, guestFlipped: flipped,
      activeAnim, flipAnims, dropAnim, slAnim, ludoDiceAnim, drawValidMoveHints,
      onDropFinish: () => { const d = dropAnim; dropAnim = null; finalizeConnect4Drop(FCS.games.connect4, d.col, d.targetRow, d.color); },
      onCCAnimFinish: () => { const a = activeAnim; activeAnim = null; const p = FCS.games.chinesecheckers.pieces.find(x => x.id === a.pieceId); if (p) finalizeCCMove(FCS.games.chinesecheckers, p, a.fromQ, a.fromR, a.move); }
    };

    if (flipped) {
      ctx.save();
      ctx.translate(cssW, cssH);
      ctx.rotate(Math.PI);
    }

    if (gk === 'jungle') RC.drawJungleBoard(ctx, st, now, env);
    else if (gk === 'xiangqi') RC.drawXiangqiBoard(ctx, st, now, env);
    else if (gk === 'banqi') RC.drawBanqiBoard(ctx, st, now, env);
    else if (gk === 'chess') RC.drawChessBoard(ctx, st, now, env);
    else if (gk === 'go') RB.drawGoBoard(ctx, st, now, env);
    else if (gk === 'othello') RB.drawOthelloBoard(ctx, st, now, env);
    else if (gk === 'gomoku') RB.drawGomokuBoard(ctx, st, now, env);
    else if (gk === 'connect4') RB.drawConnect4Board(ctx, st, now, env);
    else if (gk === 'checkers') RB.drawCheckersBoard(ctx, st, now, env);
    else if (gk === 'lostcities') RP.drawLostCitiesBoard(ctx, st, now, env);
    else if (gk === 'dotsboxes') RP.drawDotsBoxesBoard(ctx, st, now, env);
    else if (gk === 'chinesecheckers') RP.drawChineseCheckersBoard(ctx, st, now, env);
    else if (gk === 'gobblet') RP.drawGobbletBoard(ctx, st, now, env);
    else if (gk === 'snakesladders') RP.drawSnakesLaddersBoard(ctx, st, now, env);
    else if (gk === 'ludo') RP.drawLudoBoard(ctx, st, now, env);
    else if (gk === 'uno') {
      const viewSeat = P2P.isP2PActiveFor('uno') ? FCS.net.getMySeat() : (isSlotAI(`p${st.turn + 1}`, st, 'uno') ? 0 : st.turn);
      const rosterNames = {};
      if (P2P.isP2PActiveFor('uno')) FCS.net.getRoster().forEach(r => { rosterNames[r.seatIdx] = `${r.avatar}${r.name}`; });
      RP2.drawUnoBoard(ctx, st, now, { width: cssW, height: cssH, viewSeat, seatNames: rosterNames, hint: (FCS.hintMove && FCS.hintMove.game === 'uno') ? FCS.hintMove.data : null });
    } else if (gk === 'quickdraw') {
      RP2.drawQuickDrawBoard(ctx, st, now, { width: cssW, height: cssH, isDrawer: P2P.isLocalQdDrawer(st) });
    } else if (gk === 'minesweeper') {
      RP2.drawMinesweeperBoard(ctx, st, now, { width: cssW, height: cssH, hint: (FCS.hintMove && FCS.hintMove.game === 'minesweeper') ? FCS.hintMove.data : null });
    } else if (gk === 'hkmonopoly') {
      FCS.renderV5.drawHkMonopolyBoard(ctx, st, now, { width: cssW, height: cssH, hkmDiceAnim });
    } else if (gk === 'memorymatch') {
      FCS.renderV5.drawMemoryMatchBoard(ctx, st, now, { width: cssW, height: cssH });
    } else if (FCS.SOLO_GAMES && FCS.SOLO_GAMES.includes(gk)) {
      const sEnv = { width: cssW, height: cssH };
      if (gk === 'solomine') FCS.renderSolo.drawSoloMineBoard(ctx, st, now, sEnv);
      else if (gk === 'solitaire') FCS.renderSolo.drawSolitaireBoard(ctx, st, now, sEnv);
      else if (gk === 'sudoku') FCS.renderSolo.drawSudokuBoard(ctx, st, now, sEnv);
      else if (gk === 'game2048') FCS.renderSolo.draw2048Board(ctx, st, now, sEnv);
      else if (gk === 'klotski') FCS.renderSolo.drawKlotskiBoard(ctx, st, now, sEnv);
      else if (gk === 'nonogram') FCS.renderV5.drawNonogramBoard(ctx, st, now, sEnv);
      else if (gk === 'pegsolitaire') FCS.renderV5.drawPegSolitaireBoard(ctx, st, now, sEnv);
    } else if (P2P.isHiddenGame(gk)) {
      const hEnv = {
        width: cssW,
        height: cssH,
        hitZones: P2P.getHitZones(),
        hint: (FCS.hintMove && FCS.hintMove.game === gk) ? FCS.hintMove.data : null
      };
      if (gk === 'battleship') RH.drawBattleshipBoard(ctx, st, now, hEnv);
      else if (gk === 'guesswho') RH.drawGuessWhoBoard(ctx, st, now, hEnv);
      else if (gk === 'junqi') RH.drawJunqiBoard(ctx, st, now, hEnv);
      else if (gk === 'mastermind') RH.drawMastermindBoard(ctx, st, now, hEnv);
    }

    if (activeAnim && ['jungle', 'xiangqi', 'banqi', 'chess', 'checkers'].includes(activeAnim.game) && activeAnim.game === gk) {
      drawAnimatedPiece(st, now, flipped);
    }
    flipAnims = flipAnims.filter(a => now - a.startTime < a.duration);
    drawHintOverlay(now);
    if (flipped) ctx.restore();
    FCS.fx.stepAndDraw(ctx, cellSize);
    rafId = requestAnimationFrame(loop);
  }

  // ==================== UI SYNCHRONIZATION ====================
  function renderLostTray(trayEl, list, mode) {
    trayEl.innerHTML = '';
    if (mode === 'text') {
      const s = document.createElement('span'); s.className = 'empty-lost'; s.textContent = list;
      trayEl.appendChild(s); return;
    }
    if (!list || list.length === 0) {
      const e = document.createElement('span'); e.className = 'empty-lost'; e.textContent = '暫無失去棋子';
      trayEl.appendChild(e); return;
    }
    list.forEach(p => {
      const chip = document.createElement('div');
      chip.className = `lost-chip ${p.side === 'red' ? 'red' : (p.side === 'blue' ? 'blue' : '')}`;
      if (FCS.currentGame === 'jungle') {
        const img = document.createElement('img'); img.src = RC.getJungleMiniIcon(p.side, p.rank);
        const lbl = document.createElement('span'); lbl.textContent = `${CL.ANIMALS[p.rank].name}${p.rank}`;
        chip.appendChild(img); chip.appendChild(lbl);
      } else if (FCS.currentGame === 'chess') {
        const img = document.createElement('img'); img.src = RC.getChessMiniIcon(p.side, p.type); chip.appendChild(img);
      } else if (FCS.currentGame === 'checkers') {
        const img = document.createElement('img'); img.src = RB.getCheckerMiniIcon(p.side, p.king); chip.appendChild(img);
      } else { chip.textContent = CL.X_LABELS[p.side][p.type]; }
      trayEl.appendChild(chip);
    });
  }

  function syncAudioButtons() {
    const ap = FCS.audio.getPrefs();
    const bm = document.getElementById('btnMusic'), bs = document.getElementById('btnSound');
    bm.classList.toggle('btn-music-on', ap.musicEnabled);
    bm.innerHTML = ap.musicEnabled ? '🎵 <span class="btn-label">音樂開</span>' : '🔇 <span class="btn-label">音樂關</span>';
    bs.classList.toggle('btn-sfx-on', ap.sfxEnabled);
    bs.innerHTML = ap.sfxEnabled ? '🔊 <span class="btn-label">音效</span>' : '🔕 <span class="btn-label">靜音</span>';
  }

  function maybeShowOnboardingTip(gk) {
    const pf = getPrefs(), el = document.getElementById('tipBubble');
    if (!el) return;
    if (pf.tipsGlobalOff || (pf.tipsDismissed && pf.tipsDismissed[gk]) || FCS.boardZoomMode || FCS.replay.active) {
      el.classList.add('hidden'); return;
    }
    document.getElementById('tipBubbleTitle').textContent = `💡 ${GAME_META[gk].label} · 快速上手`;
    document.getElementById('tipBubbleBody').textContent = GAME_TIPS[gk] || '';
    el.classList.remove('hidden');
  }

  const DOT_CLASS_BY_IDX = ['red', 'blue', 'green', 'orange', 'purple', 'cyan'];

  function updateUI() {
    const st = getActiveState(), gk = FCS.currentGame;
    const tb = document.getElementById('turnBanner'), tt = document.getElementById('turnText');
    const p1P = document.getElementById('p1Panel'), p2P = document.getElementById('p2Panel');
    const p1D = document.getElementById('p1Dot'), p2D = document.getElementById('p2Dot');
    const p1Av = document.getElementById('p1Avatar'), p2Av = document.getElementById('p2Avatar');
    const p1N = document.getElementById('p1Name'), p2N = document.getElementById('p2Name');
    const p1R = document.getElementById('p1Remain'), p2R = document.getElementById('p2Remain');
    const p1T = document.getElementById('p1LostTray'), p2T = document.getElementById('p2LostTray');
    const p1Title = document.getElementById('p1TrayTitle'), p2Title = document.getElementById('p2TrayTitle');
    const hint = document.getElementById('statusHint'), sub = document.getElementById('gameSubtitle');

    const cfg = getGameMode();
    const isMulti = MULTIPLAYER_GAMES.includes(gk);
    const isP2PNow = P2P.isP2PActiveFor(gk);
    const anyAI = gameHasAnyAI(st, gk);

    const modeBtn = document.getElementById('btnModeSettings'), modeTxt = document.getElementById('modePillText');
    modeBtn.classList.toggle('ai-on', anyAI && !isP2PNow);
    modeBtn.classList.toggle('p2p-on', isP2PNow);
    if (isP2PNow) {
      modeTxt.textContent = `🟢 聯機 ${FCS.net.getRoomCode()}`;
    } else if (isMulti) {
      const cnt = st.playerCount || 2;
      let aiCnt = 0;
      for (let i = 0; i < cnt; i++) if (isSlotAI(`p${i + 1}`, st, gk)) aiCnt++;
      modeTxt.textContent = aiCnt === 0 ? `👥 ${cnt}人` : `🤖 ${cnt}人(${aiCnt}腦)`;
    } else if (FCS.SOLO_GAMES && FCS.SOLO_GAMES.includes(gk)) {
      modeTxt.textContent = '🎯 單人經典';
    } else if (P2P.isHiddenGame(gk)) {
      modeTxt.textContent = `🤖 L${cfg.aiLevel} / 📡聯機`;
    } else {
      modeTxt.textContent = anyAI ? `🤖 L${cfg.aiLevel} ${AI_LEVELS[cfg.aiLevel].short}` : '👥 雙人';
    }
    p2P.classList.toggle('no-rotate', !shouldRotateP2());

    tb.classList.remove('p2-turn', 'p3-turn', 'p4-turn', 'p5-turn', 'p6-turn', 'black-turn', 'white-turn', 'win-p1', 'win-p2', 'win-p3', 'win-p4', 'win-p5', 'win-p6', 'win-draw');
    p1P.classList.remove('turn-glow-p1', 'turn-glow-dark', 'turn-glow-gold', 'inactive');
    p2P.classList.remove('turn-glow-p2', 'turn-glow-p3', 'turn-glow-dark', 'turn-glow-gold', 'inactive');

    const showSub = !FCS.boardZoomMode && !FCS.replay.active;
    document.getElementById('goSubbar').classList.toggle('visible', gk === 'go' && showSub);
    document.getElementById('chessSubbar').classList.toggle('visible', gk === 'chess' && showSub);
    document.getElementById('lcSubbar').classList.toggle('visible', gk === 'lostcities' && showSub);
    document.getElementById('bsSubbar').classList.toggle('visible', gk === 'battleship' && showSub);
    document.getElementById('gwSubbar').classList.toggle('visible', gk === 'guesswho' && showSub);
    document.getElementById('jqSubbar').classList.toggle('visible', gk === 'junqi' && showSub);
    document.getElementById('mmSubbar').classList.toggle('visible', gk === 'mastermind' && showSub);
    document.getElementById('unoSubbar').classList.toggle('visible', gk === 'uno' && showSub);
    document.getElementById('qdSubbar').classList.toggle('visible', gk === 'quickdraw' && showSub);
    document.getElementById('msSubbar').classList.toggle('visible', gk === 'minesweeper' && showSub);
    const soloSubEl = document.getElementById('soloSubbar');
    const isSoloNow = Boolean(FCS.SOLO_GAMES && FCS.SOLO_GAMES.includes(gk));
    if (soloSubEl) soloSubEl.classList.toggle('visible', isSoloNow && showSub);
    const hkmSubEl = document.getElementById('hkmSubbar');
    if (hkmSubEl) hkmSubEl.classList.toggle('visible', gk === 'hkmonopoly' && showSub);
    const memSubEl = document.getElementById('memSubbar');
    if (memSubEl) memSubEl.classList.toggle('visible', gk === 'memorymatch' && showSub);
    document.getElementById('ccSubbar').classList.toggle('visible', gk === 'chinesecheckers' && showSub);
    document.getElementById('partyCountSubbar').classList.toggle('visible', isMulti && !['chinesecheckers', 'uno', 'quickdraw', 'hkmonopoly', 'memorymatch'].includes(gk) && showSub);
    document.getElementById('btnSlRoll').classList.toggle('hidden', gk !== 'snakesladders' && gk !== 'ludo');
    document.getElementById('replayBar').classList.toggle('visible', FCS.replay.active);
    document.getElementById('p2pFloatBar').classList.toggle('hidden', !isP2PNow || !showSub);
    if (gk !== 'guesswho') document.getElementById('gwAnswerBanner').classList.add('hidden');

    if (isSoloNow) {
      const meta = GAME_META[gk];
      sub.textContent = `${meta.short} · ${st.isDaily ? '📅 今日挑戰' : `種子 #${st.seed}`}`;
      modeTxt.textContent = '🎯 單人經典';
      p1Av.textContent = meta.icon; p1N.textContent = meta.short; p1D.className = 'side-dot red';
      p2Av.textContent = '🏆'; p2N.textContent = '最佳紀錄'; p2D.className = 'side-dot blue';
      const rec = FCS.soloCtrl.getBestRecord(gk, st.variant);
      if (gk === 'solomine') {
        p1R.textContent = `💣 餘 ${Math.max(0, st.totalMines - st.flagsCount)}`;
        p2R.textContent = rec && rec.bestSec ? `⏱ ${formatDuration(rec.bestSec)}` : '尚無紀錄';
        renderLostTray(p1T, st.flagMode ? '🚩 插旗模式中（長按亦可插旗）' : '⛏️ 掘開模式中（點數字可自動展開）', 'text');
        renderLostTray(p2T, `已翻開 ${st.revealedCount} / ${st.cols * st.rows - st.totalMines} 格`, 'text');
      } else if (gk === 'solitaire') {
        const collected = st.foundations.reduce((a, f) => a + f.length, 0);
        p1R.textContent = `🃏 ${collected}/52`;
        p2R.textContent = rec && rec.bestSec ? `⏱ ${formatDuration(rec.bestSec)}` : `分 ${st.score}`;
        renderLostTray(p1T, `得分 ${st.score} · ${st.moves} 步`, 'text');
        renderLostTray(p2T, st.variant === 'draw3' ? '翻 3 張（經典）' : '翻 1 張（簡單）', 'text');
      } else if (gk === 'sudoku') {
        let filled = 0; for (let r = 0; r < st.size; r++) for (let c = 0; c < st.size; c++) if (st.grid[r][c] > 0) filled++;
        p1R.textContent = `🔢 ${filled}/${st.size * st.size}`;
        p2R.textContent = rec && rec.bestSec ? `⏱ ${formatDuration(rec.bestSec)}` : `誤 ${st.mistakes}`;
        renderLostTray(p1T, st.noteMode ? '✏️ 鉛筆候選數筆記模式' : '🔢 正式填數字模式', 'text');
        renderLostTray(p2T, `失誤 ${st.mistakes} 次 · 唯一解保證`, 'text');
      } else if (gk === 'game2048') {
        p1R.textContent = `💎 ${st.score} 分`;
        p2R.textContent = `🏆 最高 ${Math.max(st.score, (rec && rec.bestScore) || 0)}`;
        renderLostTray(p1T, `救命撤銷餘 ${st.undosLeft}/3 次`, 'text');
        renderLostTray(p2T, `${st.size}×${st.size} 寶石盤 · 滑動或鍵盤操作`, 'text');
      } else if (gk === 'klotski') {
        p1R.textContent = `🧩 ${st.moves} 步`;
        p2R.textContent = rec && rec.bestMoves ? `🏆 最少 ${rec.bestMoves} 步` : (st.stageName || `${st.cols}×${st.rows}`);
        renderLostTray(p1T, st.mode === 'klotski' ? `目標：護送曹操到下方出口` : `按 1–${st.cols * st.rows - 1} 順序拼回`, 'text');
        renderLostTray(p2T, rec && rec.bestSec ? `最佳時間 ${formatDuration(rec.bestSec)}` : '點擊或拖曳木塊滑動', 'text');
      } else if (gk === 'nonogram') {
        p1R.textContent = st.won ? st.puzzleName : `🖼️ ${st.size}×${st.size}`;
        p2R.textContent = rec && rec.bestSec ? `⏱ ${formatDuration(rec.bestSec)}` : `誤 ${st.mistakes}`;
        renderLostTray(p1T, st.tool === 'fill' ? '⬛ 填色模式（支援滑動連填）' : '❌ 標叉排除模式', 'text');
        renderLostTray(p2T, st.won ? `🎨 彩繪揭曉：${st.puzzleName}` : `失誤 ${st.mistakes} 次 · 共 ${st.moves} 步`, 'text');
      } else if (gk === 'pegsolitaire') {
        p1R.textContent = `💎 餘 ${st.pegsLeft} 粒`;
        p2R.textContent = st.rankTitle || (rec && rec.bestSec ? `⏱ ${formatDuration(rec.bestSec)}` : `已跳 ${st.moves} 步`);
        renderLostTray(p1T, `剩餘寶石 ${st.pegsLeft}/32 · 目標剩 1 粒居中`, 'text');
        renderLostTray(p2T, st.rankTitle || '點寶石再點青色發光空位跳吃', 'text');
      }
      tt.textContent = st.won ? '🏆 恭喜通關！' : (st.gameOver ? (st.rankTitle || '😅 再接再厲') : (st.isDaily ? '📅 每日挑戰' : `${meta.icon} 進行中`));
      if (st.won) tb.classList.add('win-p1');
      hint.textContent = st.lastEvent || '';
      if (soloSubEl && showSub) {
        FCS.soloCtrl.renderSubBar(soloSubEl, gk, st, (newVar) => {
          FCS.soloCtrl.stopAutoComplete();
          clearHint();
          FCS.games[gk] = FCS.soloCtrl.createSoloState(gk, newVar, null, false);
          if (FCS.audio) FCS.audio.playSfx('select');
          updateUI(); resizeCanvas();
        }, () => updateUI());
      }
      document.getElementById('btnUndo').disabled = (gk === 'game2048' ? (st.undosLeft <= 0 || !st.history.length) : (!st.history || !st.history.length)) || (gk !== 'pegsolitaire' && st.won);
      document.getElementById('btnHint').disabled = st.won || (gk !== 'solomine' && st.gameOver);
      if (FCS.tabletop) FCS.tabletop.syncTabletopUI();
      syncAudioButtons();
      updateTimerDisplay();
      return;
    }

    if (gk === 'go') document.querySelectorAll('[data-gosize]').forEach(b => b.classList.toggle('active', Number(b.dataset.gosize) === st.size));
    if (gk === 'chess') document.querySelectorAll('[data-chessstyle]').forEach(b => b.classList.toggle('active', b.dataset.chessstyle === (getPrefs().chessPieceStyle || '3d')));
    if (gk === 'chinesecheckers') {
      document.querySelectorAll('[data-ccmode]').forEach(b => b.classList.toggle('active', b.dataset.ccmode === st.ruleMode));
      document.getElementById('btnCcSeats').textContent = `👥 ${st.playerCount}人座位`;
      document.getElementById('btnCcEndChain').classList.toggle('hidden', !(st.ruleMode === 'capture' && st.mustChainPieceId !== null && !isAITurn(st)));
    }
    if (isMulti && gk !== 'chinesecheckers') {
      document.getElementById('btnPartySeats').textContent = `👥 ${st.playerCount}人座位設定`;
    }

    const setNames = (s1, s2) => {
      const d1 = getPlayerDisplay('p1', s1, isSlotAI('p1', st, gk), getSlotAILevel('p1', gk));
      const d2 = getPlayerDisplay('p2', s2, isSlotAI('p2', st, gk), getSlotAILevel('p2', gk));
      const titleObj = FCS.quest && FCS.quest.getEquippedTitleObj ? FCS.quest.getEquippedTitleObj() : null;
      p1Av.textContent = d1.avatar;
      p1N.textContent = titleObj ? `${d1.name} · ${titleObj.icon}${titleObj.name}` : d1.name;
      p2Av.textContent = d2.avatar; p2N.textContent = d2.name;
    };

    const setMultiTurnUI = (turnIdx, gameOver, winnerSlot) => {
      if (gameOver) {
        const wCls = winnerSlot === 'draw' ? 'win-draw' : `win-${winnerSlot}`;
        tb.classList.add(wCls);
        return;
      }
      if (turnIdx === 0) { p1P.classList.add('turn-glow-p1'); p2P.classList.add('inactive'); }
      else {
        tb.classList.add(`p${turnIdx + 1}-turn`);
        p2P.classList.add(turnIdx === 2 ? 'turn-glow-p3' : 'turn-glow-p2');
        p1P.classList.add('inactive');
      }
    };

    p1Title.innerHTML = '已失<span class="desktop-only">去的棋子</span>：';
    p2Title.innerHTML = '已失<span class="desktop-only">去的棋子</span>：';

    if (gk === 'jungle') {
      sub.textContent = '鬥獸棋 · 手繪叢林動物對決';
      setNames('紅方', '藍方');
      p1D.className = 'side-dot red'; p2D.className = 'side-dot blue';
      p1R.className = 'remain-badge red'; p2R.className = 'remain-badge blue';
      p1T.className = 'lost-tray red'; p2T.className = 'lost-tray blue';
      p1R.textContent = `剩 ${st.pieces.filter(p => p.side === 'red').length}`;
      p2R.textContent = `剩 ${st.pieces.filter(p => p.side === 'blue').length}`;
      document.getElementById('p1LostCount').textContent = String(st.capturedP1.length);
      document.getElementById('p2LostCount').textContent = String(st.capturedP2.length);
      renderLostTray(p1T, st.capturedP1); renderLostTray(p2T, st.capturedP2);
      document.getElementById('refTitle').textContent = '鬥獸棋大小次序';
      document.getElementById('refBody').innerHTML = '象(8) &gt; 獅(7) &gt; 虎(6) &gt; 豹(5) &gt; 狼(4) &gt; 狗(3) &gt; 貓(2) &gt; 鼠(1)<br/><span style="color:#dc2626;">★ 鼠(1) 可食 象(8)！</span>';
      if (st.gameOver) { tt.textContent = st.winner === 'p1' ? '🏆 紅方勝出' : '🏆 藍方勝出'; tb.classList.add(st.winner === 'p1' ? 'win-p1' : 'win-p2'); hint.textContent = '棋局結束！'; }
      else if (st.turn === 'red') { tt.textContent = '輪到 紅方'; p1P.classList.add('turn-glow-p1'); p2P.classList.add('inactive'); hint.textContent = st.selectedId ? '點擊發光格仔行棋或食棋' : '紅方回合：點擊紅方動物'; }
      else { tt.textContent = '輪到 藍方'; tb.classList.add('p2-turn'); p2P.classList.add('turn-glow-p2'); p1P.classList.add('inactive'); hint.textContent = st.selectedId ? '點擊發光格仔行棋或食棋' : '藍方回合：點擊藍方動物'; }
    } else if (gk === 'xiangqi') {
      sub.textContent = '中國象棋 · 紅木雕花流動楚河';
      setNames('紅方', '黑方');
      p1D.className = 'side-dot red'; p2D.className = 'side-dot black';
      p1R.className = 'remain-badge red'; p2R.className = 'remain-badge';
      p1T.className = 'lost-tray red'; p2T.className = 'lost-tray';
      p1R.textContent = `剩 ${st.pieces.filter(p => p.side === 'red').length}`;
      p2R.textContent = `剩 ${st.pieces.filter(p => p.side === 'black').length}`;
      document.getElementById('p1LostCount').textContent = String(st.capturedP1.length);
      document.getElementById('p2LostCount').textContent = String(st.capturedP2.length);
      renderLostTray(p1T, st.capturedP1); renderLostTray(p2T, st.capturedP2);
      document.getElementById('refTitle').textContent = '中國象棋提示';
      document.getElementById('refBody').innerHTML = '馬走日（蹩馬腳）· 象飛田（塞象眼）<br/>炮隔山打牛 · 將帥不能照面';
      if (st.gameOver) { tt.textContent = st.winner === 'draw' ? '🤝 和局' : (st.winner === 'p1' ? '🏆 紅方勝出' : '🏆 黑方勝出'); tb.classList.add(st.winner === 'draw' ? 'win-draw' : (st.winner === 'p1' ? 'win-p1' : 'black-turn')); hint.textContent = '棋局結束！'; }
      else if (st.turn === 'red') { tt.textContent = '輪到 紅方'; p1P.classList.add('turn-glow-p1'); p2P.classList.add('inactive'); hint.textContent = st.selectedId ? '點擊發光交叉點行棋' : '紅方回合：點擊紅棋'; }
      else { tt.textContent = '輪到 黑方'; tb.classList.add('black-turn'); p2P.classList.add('turn-glow-dark'); p1P.classList.add('inactive'); hint.textContent = st.selectedId ? '點擊發光交叉點行棋' : '黑方回合：點擊黑棋'; }
    } else if (gk === 'banqi') {
      sub.textContent = '盲棋（暗棋）· 4×8 翻棋對戰';
      const c1 = st.p1Color ? (st.p1Color === 'red' ? '紅棋' : '黑棋') : '待翻', c2 = st.p2Color ? (st.p2Color === 'red' ? '紅棋' : '黑棋') : '待翻';
      setNames(c1, c2);
      p1D.className = `side-dot ${st.p1Color || 'neutral'}`; p2D.className = `side-dot ${st.p2Color || 'neutral'}`;
      p1R.className = `remain-badge ${st.p1Color === 'red' ? 'red' : ''}`; p2R.className = `remain-badge ${st.p2Color === 'red' ? 'red' : ''}`;
      p1T.className = `lost-tray ${st.p1Color === 'red' ? 'red' : ''}`; p2T.className = `lost-tray ${st.p2Color === 'red' ? 'red' : ''}`;
      p1R.textContent = st.p1Color ? `剩 ${st.pieces.filter(p => p.side === st.p1Color).length}` : '剩 16';
      p2R.textContent = st.p2Color ? `剩 ${st.pieces.filter(p => p.side === st.p2Color).length}` : '剩 16';
      document.getElementById('p1LostCount').textContent = String(st.capturedP1.length);
      document.getElementById('p2LostCount').textContent = String(st.capturedP2.length);
      renderLostTray(p1T, st.capturedP1); renderLostTray(p2T, st.capturedP2);
      document.getElementById('refTitle').textContent = '盲棋大小次序';
      document.getElementById('refBody').innerHTML = '帥/將 &gt; 仕/士 &gt; 相/象 &gt; 俥/車 &gt; 傌/馬 &gt; 炮/砲 &gt; 兵/卒<br/><span style="color:#dc2626;">★ 兵卒食帥將 · 炮隔子食任何棋</span>';
      if (st.gameOver) { tt.textContent = st.winner === 'p1' ? '🏆 下方勝出' : '🏆 上方勝出'; tb.classList.add(st.winner === 'p1' ? 'win-p1' : 'win-p2'); hint.textContent = '棋局結束！'; }
      else if (st.turn === 'p1') { tt.textContent = `輪到 下方(${c1})`; p1P.classList.add('turn-glow-gold'); p2P.classList.add('inactive'); hint.textContent = st.p1Color ? '翻蓋棋或行自己明棋' : '點擊任何蓋棋翻開決定紅黑'; }
      else { tt.textContent = `輪到 上方(${c2})`; tb.classList.add('p2-turn'); p2P.classList.add('turn-glow-gold'); p1P.classList.add('inactive'); hint.textContent = '翻蓋棋或行自己明棋'; }
    } else if (gk === 'chess') {
      sub.textContent = '國際象棋 · 皇家胡桃木 Staunton';
      setNames('白方', '黑方');
      p1D.className = 'side-dot white'; p2D.className = 'side-dot black';
      p1R.className = 'remain-badge'; p2R.className = 'remain-badge';
      p1T.className = 'lost-tray'; p2T.className = 'lost-tray';
      p1R.textContent = `剩 ${st.pieces.filter(p => p.side === 'white').length}`;
      p2R.textContent = `剩 ${st.pieces.filter(p => p.side === 'black').length}`;
      document.getElementById('p1LostCount').textContent = String(st.capturedP1.length);
      document.getElementById('p2LostCount').textContent = String(st.capturedP2.length);
      renderLostTray(p1T, st.capturedP1); renderLostTray(p2T, st.capturedP2);
      document.getElementById('refTitle').textContent = '國際象棋特技';
      document.getElementById('refBody').innerHTML = '支援王車易位、吃過路兵<br/>小兵到底線自選升變后／車／象／馬！';
      if (st.gameOver) { tt.textContent = st.winner === 'draw' ? '🤝 和局' : (st.winner === 'p1' ? '🏆 白方勝出' : '🏆 黑方勝出'); tb.classList.add(st.winner === 'draw' ? 'win-draw' : 'win-p1'); hint.textContent = '棋局結束！'; }
      else if (st.turn === 'white') { tt.textContent = '輪到 白方'; tb.classList.add('white-turn'); p1P.classList.add('turn-glow-gold'); p2P.classList.add('inactive'); hint.textContent = st.selectedId ? '點擊發光格仔移動或吃子' : '白方回合：點擊白色棋子'; }
      else { tt.textContent = '輪到 黑方'; tb.classList.add('black-turn'); p2P.classList.add('turn-glow-dark'); p1P.classList.add('inactive'); hint.textContent = st.selectedId ? '點擊發光格仔移動或吃子' : '黑方回合：點擊黑色棋子'; }
    } else if (gk === 'go') {
      sub.textContent = `圍棋 (${st.size}×${st.size}) · 日式榧木雲子`;
      setNames('黑棋', '白棋');
      p1D.className = 'side-dot black'; p2D.className = 'side-dot white';
      p1R.className = 'remain-badge'; p2R.className = 'remain-badge';
      p1T.className = 'lost-tray'; p2T.className = 'lost-tray';
      let bOn = 0, wOn = 0; st.board.forEach(row => row.forEach(v => { if (v === 'black') bOn++; else if (v === 'white') wOn++; }));
      p1R.textContent = `盤面 ${bOn}`; p2R.textContent = `盤面 ${wOn}`;
      p1Title.textContent = '已提白子：'; p2Title.textContent = '已提黑子：';
      document.getElementById('p1LostCount').textContent = String(st.capturedByBlack);
      document.getElementById('p2LostCount').textContent = String(st.capturedByWhite);
      renderLostTray(p1T, `黑方提子 ${st.capturedByBlack} 顆`, 'text'); renderLostTray(p2T, `白方提子 ${st.capturedByWhite} 顆`, 'text');
      document.getElementById('refTitle').textContent = '圍棋提示';
      document.getElementById('refBody').innerHTML = '黑先白後 · 圍死無氣即提子<br/>雙方連續按「虛手」自動點目計勝負';
      if (st.gameOver) { tt.textContent = st.winner === 'p1' ? '🏆 黑方勝出' : '🏆 白方勝出'; tb.classList.add('win-p1'); hint.textContent = '已點目終局！'; }
      else if (st.turn === 'black') { tt.textContent = '輪到 黑棋'; tb.classList.add('black-turn'); p1P.classList.add('turn-glow-dark'); p2P.classList.add('inactive'); hint.textContent = '黑方回合：點擊交叉點落子'; }
      else { tt.textContent = '輪到 白棋'; tb.classList.add('white-turn'); p2P.classList.add('turn-glow-gold'); p1P.classList.add('inactive'); hint.textContent = '白方回合：點擊交叉點落子'; }
    } else if (gk === 'gomoku') {
      sub.textContent = '五子棋（15×15）· 榧木連珠對決';
      setNames('黑棋', '白棋');
      let bCnt = 0, wCnt = 0; st.board.forEach(row => row.forEach(v => { if (v === 'black') bCnt++; else if (v === 'white') wCnt++; }));
      p1D.className = 'side-dot black'; p2D.className = 'side-dot white';
      p1R.className = 'remain-badge'; p2R.className = 'remain-badge';
      p1T.className = 'lost-tray'; p2T.className = 'lost-tray';
      p1R.textContent = `${bCnt} 子`; p2R.textContent = `${wCnt} 子`;
      p1Title.textContent = '目前進度：'; p2Title.textContent = '目前進度：';
      document.getElementById('p1LostCount').textContent = String(bCnt); document.getElementById('p2LostCount').textContent = String(wCnt);
      renderLostTray(p1T, `⚫ 黑棋已落 ${bCnt} 子`, 'text'); renderLostTray(p2T, `⚪ 白棋已落 ${wCnt} 子`, 'text');
      document.getElementById('refTitle').textContent = '五子棋玩法';
      document.getElementById('refBody').innerHTML = '橫、直或斜向率先連成 5 隻同色棋即勝！';
      if (st.gameOver) { tt.textContent = st.winner === 'draw' ? '🤝 和局' : (st.winner === 'p1' ? '🏆 黑方勝出' : '🏆 白方勝出'); tb.classList.add('win-p1'); hint.textContent = '棋局結束！'; }
      else if (st.turn === 'black') { tt.textContent = '輪到 黑棋'; tb.classList.add('black-turn'); p1P.classList.add('turn-glow-dark'); p2P.classList.add('inactive'); hint.textContent = '黑棋回合：點擊交叉點落子'; }
      else { tt.textContent = '輪到 白棋'; tb.classList.add('white-turn'); p2P.classList.add('turn-glow-gold'); p1P.classList.add('inactive'); hint.textContent = '白棋回合：點擊交叉點落子'; }
    } else if (gk === 'connect4') {
      sub.textContent = '四子棋（Connect 4）· 重力落棋';
      setNames('紅棋', '黃棋');
      let rCnt = 0, yCnt = 0; st.board.forEach(row => row.forEach(v => { if (v === 'red') rCnt++; else if (v === 'yellow') yCnt++; }));
      p1D.className = 'side-dot red'; p2D.className = 'side-dot yellow';
      p1R.className = 'remain-badge red'; p2R.className = 'remain-badge yellow';
      p1T.className = 'lost-tray red'; p2T.className = 'lost-tray yellow';
      p1R.textContent = `${rCnt} 隻`; p2R.textContent = `${yCnt} 隻`;
      p1Title.textContent = '已投入：'; p2Title.textContent = '已投入：';
      document.getElementById('p1LostCount').textContent = String(rCnt); document.getElementById('p2LostCount').textContent = String(yCnt);
      renderLostTray(p1T, `🔴 紅棋 ${rCnt} 隻`, 'text'); renderLostTray(p2T, `🟡 黃棋 ${yCnt} 隻`, 'text');
      document.getElementById('refTitle').textContent = '四子棋玩法';
      document.getElementById('refBody').innerHTML = '點擊任何一列投入棋子，率先連成 4 隻即勝！';
      if (st.gameOver) { tt.textContent = st.winner === 'draw' ? '🤝 和局' : (st.winner === 'p1' ? '🏆 紅棋勝出' : '🏆 黃棋勝出'); tb.classList.add(st.winner === 'p1' ? 'win-p1' : 'win-p2'); hint.textContent = '棋局結束！'; }
      else if (st.turn === 'red') { tt.textContent = '輪到 紅棋'; p1P.classList.add('turn-glow-p1'); p2P.classList.add('inactive'); hint.textContent = '紅棋回合：點擊第 1–7 行投入紅棋'; }
      else { tt.textContent = '輪到 黃棋'; tb.classList.add('p2-turn'); p2P.classList.add('turn-glow-gold'); p1P.classList.add('inactive'); hint.textContent = '黃棋回合：點擊第 1–7 行投入黃棋'; }
    } else if (gk === 'lostcities') {
      sub.textContent = '失落的城市 · 五大古文明實景探險';
      setNames('下方探險家', '上方探險家');
      const s1 = PT.lcTotalScore(st.expeditions.p1), s2 = PT.lcTotalScore(st.expeditions.p2);
      p1D.className = 'side-dot yellow'; p2D.className = 'side-dot blue';
      p1R.className = 'remain-badge yellow'; p2R.className = 'remain-badge blue';
      p1T.className = 'lost-tray yellow'; p2T.className = 'lost-tray blue';
      p1R.textContent = `${s1} 分`; p2R.textContent = `${s2} 分`;
      p1Title.textContent = '目前總分：'; p2Title.textContent = '目前總分：';
      document.getElementById('p1LostCount').textContent = `${s1}`; document.getElementById('p2LostCount').textContent = `${s2}`;
      renderLostTray(p1T, `🃏 牌庫剩 ${st.deck.length} 張 · 下方 ${s1} 分`, 'text');
      renderLostTray(p2T, `🃏 牌庫剩 ${st.deck.length} 張 · 上方 ${s2} 分`, 'text');
      document.getElementById('refTitle').textContent = '失落的城市計分';
      document.getElementById('refBody').innerHTML = '開列扣 20 分 · 數字須嚴格遞增 (2–10)<br/>🤝加倍 ×2/×3/×4 · 滿 8 張再加 +20 分！';
      const viewOwner = (cfg.mode === 'ai' || isP2PNow) ? 'p1' : st.turn;
      const selCard = st.hands[viewOwner].find(c => c.id === st.selectedCardId) || null;
      const locked = st.gameOver || st.handHidden || isAITurn(st) || FCS.replay.active || (isP2PNow && st.turn !== 'p1');
      document.getElementById('btnLcPlay').disabled = locked || st.phase !== 'play' || !selCard || !PT.lcCanPlayToExpedition(st.expeditions[viewOwner][selCard.suit], selCard);
      document.getElementById('btnLcDiscard').disabled = locked || st.phase !== 'play' || !selCard;
      document.getElementById('btnLcDrawDeck').disabled = locked || st.phase !== 'draw' || st.deck.length === 0;
      document.getElementById('btnLcReveal').classList.toggle('hidden', !st.handHidden || isP2PNow);
      if (st.gameOver) { tt.textContent = st.winner === 'draw' ? '🤝 和局' : (st.winner === 'p1' ? '🏆 我方勝出' : '🏆 對手勝出'); tb.classList.add('win-p1'); hint.textContent = `終局：下方 ${s1} 分 vs 上方 ${s2} 分`; }
      else if (st.turn === 'p1') { tt.textContent = st.phase === 'play' ? (isP2PNow ? '你：出牌' : '下方：出牌') : (isP2PNow ? '你：抽牌' : '下方：抽牌'); p1P.classList.add('turn-glow-gold'); p2P.classList.add('inactive'); hint.textContent = st.lastActionText; }
      else { tt.textContent = st.phase === 'play' ? (isP2PNow ? '對手：出牌' : '上方：出牌') : (isP2PNow ? '對手：抽牌' : '上方：抽牌'); tb.classList.add('p2-turn'); p2P.classList.add('turn-glow-p2'); p1P.classList.add('inactive'); hint.textContent = st.lastActionText; }
    } else if (gk === 'battleship') {
      sub.textContent = isP2PNow ? `經典海戰棋 · 🟢 雙機聯機 (${FCS.net.getRoomCode()})` : '經典海戰棋 · 雙海域雷達砲戰';
      const peer = isP2PNow ? FCS.net.getPeerInfo() : null;
      setNames('我方艦隊', peer ? peer.name : '敵方艦隊');
      p1D.className = 'side-dot green'; p2D.className = 'side-dot blue';
      p1R.className = 'remain-badge'; p2R.className = 'remain-badge blue';
      p1T.className = 'lost-tray'; p2T.className = 'lost-tray blue';
      p1R.textContent = `存活 ${5 - st.mySunkCount}/5`; p2R.textContent = `擊沉 ${st.enemySunkCount}/5`;
      p1Title.textContent = '我方戰況：'; p2Title.textContent = '敵艦情報：';
      document.getElementById('p1LostCount').textContent = `${st.mySunkCount}`;
      document.getElementById('p2LostCount').textContent = `${st.enemySunkCount}`;
      renderLostTray(p1T, `⚓ 尚餘 ${5 - st.mySunkCount} 艘軍艦`, 'text');
      renderLostTray(p2T, st.enemySunkShips.length ? `💥 已擊沉：${st.enemySunkShips.map(s => s.name).join('、')}` : '🎯 尚未擊沉敵艦', 'text');
      document.getElementById('refTitle').textContent = '海戰棋規則';
      document.getElementById('refBody').innerHTML = '上方雷達點格開砲 · 下方隱藏我方 5 艘軍艦<br/>雙機聯機各自保密佈艦，率先擊沉全數敵艦勝！';
      if (st.gameOver) { tt.textContent = st.winner === 'p1' ? '🏆 制霸海域！' : '💥 艦隊沉沒'; tb.classList.add(st.winner === 'p1' ? 'win-p1' : 'win-p2'); }
      else if (st.phase === 'setup') { tt.textContent = '⚓ 秘密佈艦中'; p1P.classList.add('turn-glow-gold'); }
      else if (st.turn === 'me') { tt.textContent = '🎯 輪到你開砲'; p1P.classList.add('turn-glow-p1'); p2P.classList.add('inactive'); }
      else { tt.textContent = '⏳ 對手開砲中'; tb.classList.add('p2-turn'); p2P.classList.add('turn-glow-p2'); p1P.classList.add('inactive'); }
      hint.textContent = st.statusMsg;
      P2P.syncHiddenSubbarsUI();
    } else if (gk === 'guesswho') {
      sub.textContent = isP2PNow ? `猜猜我是誰 · 🟢 雙機聯機 (${FCS.net.getRoomCode()})` : '猜猜我是誰 · 24 位手繪角色推理';
      const peer = isP2PNow ? FCS.net.getPeerInfo() : null;
      setNames('我方偵探', peer ? peer.name : '對手偵探');
      const leftMe = st.myFlipped.filter(f => !f).length;
      const myCh = HD.GW_CHARS[st.mySecretId];
      p1D.className = 'side-dot yellow'; p2D.className = 'side-dot purple';
      p1R.className = 'remain-badge yellow'; p2R.className = 'remain-badge';
      p1T.className = 'lost-tray yellow'; p2T.className = 'lost-tray';
      p1R.textContent = `餘 ${leftMe}/24`; p2R.textContent = `秘密：${myCh.name}`;
      p1Title.textContent = '線索紀錄：'; p2Title.textContent = '我的秘密角色：';
      document.getElementById('p1LostCount').textContent = `${st.history.length}`;
      document.getElementById('p2LostCount').textContent = '1';
      renderLostTray(p1T, `🔍 已排除了 ${24 - leftMe} 位角色`, 'text');
      renderLostTray(p2T, `🔐 ${myCh.name}（只顯示喺你手機）`, 'text');
      document.getElementById('refTitle').textContent = '猜猜我是誰玩法';
      document.getElementById('refBody').innerHTML = '點快捷是非題發問，反低唔符合嘅人物卡<br/>鎖定目標後按「🎯 終極指認」一舉破案！';
      if (st.gameOver) { tt.textContent = st.winner === 'p1' ? '🏆 神探破案！' : '🕵️ 對手先破案'; tb.classList.add(st.winner === 'p1' ? 'win-p1' : 'win-p2'); }
      else if (st.phase === 'answer_enemy') { tt.textContent = '💬 請回答對手提問'; tb.classList.add('p2-turn'); }
      else if (st.turn === 'me') { tt.textContent = st.accuseMode ? '🎯 點擊人物指認！' : '🕵️ 輪到你發問'; p1P.classList.add('turn-glow-gold'); p2P.classList.add('inactive'); }
      else { tt.textContent = '⏳ 對手思考中'; tb.classList.add('p2-turn'); p2P.classList.add('turn-glow-p2'); p1P.classList.add('inactive'); }
      hint.textContent = st.statusMsg;
      P2P.syncHiddenSubbarsUI();
    } else if (gk === 'junqi') {
      sub.textContent = isP2PNow ? `迷你陸戰軍棋 · 🟢 雙機聯機 (${FCS.net.getRoomCode()})` : '迷你陸戰軍棋 · 6×8 暗棋排陣對戰';
      const peer = isP2PNow ? FCS.net.getPeerInfo() : null;
      setNames('我方軍團', peer ? peer.name : '敵方軍團');
      const myCnt = st.pieces.filter(p => p.side === 'me').length;
      const enCnt = st.pieces.filter(p => p.side === 'enemy').length;
      p1D.className = 'side-dot green'; p2D.className = 'side-dot red';
      p1R.className = 'remain-badge'; p2R.className = 'remain-badge red';
      p1T.className = 'lost-tray'; p2T.className = 'lost-tray red';
      p1R.textContent = `剩 ${myCnt} 兵`; p2R.textContent = `敵 ${enCnt} 兵`;
      p1Title.textContent = '戰報：'; p2Title.textContent = '兵力：';
      document.getElementById('p1LostCount').textContent = `${myCnt}`;
      document.getElementById('p2LostCount').textContent = `${enCnt}`;
      renderLostTray(p1T, st.lastCombat || '🪖 司令>軍長>師>旅>團>營>連>工兵', 'text');
      renderLostTray(p2T, '💣 炸彈同歸於盡 · 🔧 工兵排雷 · 🚩 奪旗即勝', 'text');
      document.getElementById('refTitle').textContent = '陸戰軍棋規則';
      document.getElementById('refBody').innerHTML = '行營內不可被攻擊 · 工兵可掃地雷兼直衝兩格<br/>炸彈碰任何棋同歸於盡，奪敵軍旗即勝！';
      if (st.gameOver) { tt.textContent = st.winner === 'p1' ? '🚩 奪旗大勝！' : '🚩 軍旗失守'; tb.classList.add(st.winner === 'p1' ? 'win-p1' : 'win-p2'); }
      else if (st.phase === 'setup') { tt.textContent = '🎖️ 秘密排陣中'; p1P.classList.add('turn-glow-gold'); }
      else if (st.turn === 'me') { tt.textContent = '⚔️ 輪到我軍進攻'; p1P.classList.add('turn-glow-p1'); p2P.classList.add('inactive'); }
      else { tt.textContent = '⏳ 敵軍調動中'; tb.classList.add('p2-turn'); p2P.classList.add('turn-glow-p2'); p1P.classList.add('inactive'); }
      hint.textContent = st.statusMsg;
      P2P.syncHiddenSubbarsUI();
    } else if (gk === 'mastermind') {
      sub.textContent = isP2PNow ? `密碼破譯大師 · 🟢 雙機聯機 (${FCS.net.getRoomCode()})` : '密碼破譯大師 · 雙人互考黑白釘';
      const peer = isP2PNow ? FCS.net.getPeerInfo() : null;
      setNames('我方破譯師', peer ? peer.name : '對手破譯師');
      p1D.className = 'side-dot cyan'; p2D.className = 'side-dot purple';
      p1R.className = 'remain-badge blue'; p2R.className = 'remain-badge';
      p1T.className = 'lost-tray blue'; p2T.className = 'lost-tray';
      p1R.textContent = `第 ${st.myGuesses.length}/10 輪`; p2R.textContent = `敵 ${st.enemyGuesses.length}/10 輪`;
      p1Title.textContent = '破譯進度：'; p2Title.textContent = '黑白釘說明：';
      document.getElementById('p1LostCount').textContent = `${st.myGuesses.length}`;
      document.getElementById('p2LostCount').textContent = `${st.enemyGuesses.length}`;
      renderLostTray(p1T, `🔐 已猜 ${st.myGuesses.length} 輪（10 輪內破譯 4⚫ 即勝）`, 'text');
      renderLostTray(p2T, '⚫ 色位全對 · ⚪ 顏色對但位置錯', 'text');
      document.getElementById('refTitle').textContent = '密碼破譯規則';
      document.getElementById('refBody').innerHTML = '各自秘密設 4 粒彩色珠，輪流猜對方密碼<br/>系統自動回傳 ⚫色位全對 / ⚪色對位錯！';
      if (st.gameOver) { tt.textContent = st.winner === 'p1' ? '🔓 破譯奪冠！' : (st.winner === 'draw' ? '🤝 勢均力敵' : '🔒 對手先破譯'); tb.classList.add(st.winner === 'p1' ? 'win-p1' : 'win-p2'); }
      else if (st.phase === 'setup') { tt.textContent = '🔐 設定秘密密碼'; p1P.classList.add('turn-glow-gold'); }
      else if (st.turn === 'me') { tt.textContent = '🧠 輪到你破譯'; p1P.classList.add('turn-glow-p1'); p2P.classList.add('inactive'); }
      else { tt.textContent = '⏳ 對手破譯中'; tb.classList.add('p2-turn'); p2P.classList.add('turn-glow-p2'); p1P.classList.add('inactive'); }
      hint.textContent = st.statusMsg;
      P2P.syncHiddenSubbarsUI();
    } else if (gk === 'uno') {
      sub.textContent = isP2PNow ? `彩虹接龍牌 · 🟢 ${FCS.net.getConnectedCount()}機聯動 (${FCS.net.getRoomCode()})` : `彩虹接龍牌（UNO · ${st.playerCount}人）`;
      const cntStr = (st.handCounts || []).map((c, i) => `${PT.PARTY_PLAYERS[i].initial}${c}張`).join(' · ');
      setNames('1號玩家', st.playerCount > 2 ? `其餘 ${st.playerCount - 1} 位` : '2號玩家');
      p1D.className = 'side-dot red'; p2D.className = `side-dot ${DOT_CLASS_BY_IDX[st.turn] || 'blue'}`;
      p1R.className = 'remain-badge red'; p2R.className = 'remain-badge blue';
      p1T.className = 'lost-tray red'; p2T.className = 'lost-tray blue';
      const mySeat = isP2PNow ? FCS.net.getMySeat() : 0;
      p1R.textContent = `我 ${st.handCounts[mySeat] || 0} 張`; p2R.textContent = `牌庫 ${st.deck.length}`;
      p1Title.textContent = '各家餘牌：'; p2Title.textContent = '牌局動態：';
      document.getElementById('p1LostCount').textContent = String(st.handCounts[mySeat] || 0);
      document.getElementById('p2LostCount').textContent = String(st.deck.length);
      renderLostTray(p1T, cntStr, 'text');
      renderLostTray(p2T, st.lastEvent, 'text');
      document.getElementById('refTitle').textContent = '彩虹接龍規則';
      document.getElementById('refBody').innerHTML = '同色／同字出牌 · +2/跳過/反轉/🌈變色<br/>剩 1 張自動呼 UNO，率先出清奪冠！';
      tt.textContent = st.gameOver ? '🏆 UNO 冠軍誕生！' : `輪到 ${PT.PARTY_PLAYERS[st.turn].name}`;
      setMultiTurnUI(st.turn, st.gameOver, st.winner);
      hint.textContent = st.lastEvent;
      P2P.syncHiddenSubbarsUI();
    } else if (gk === 'quickdraw') {
      sub.textContent = isP2PNow ? `你畫我估 · 🟢 ${FCS.net.getConnectedCount()}機實時同步` : '你畫我估 · 125+ 港式離線詞庫';
      const scStr = (st.scores || []).map((s, i) => `${PT.PARTY_PLAYERS[i].initial}${s}分`).join(' · ');
      setNames('畫家', '估畫玩家');
      p1D.className = 'side-dot yellow'; p2D.className = 'side-dot cyan';
      p1R.className = 'remain-badge yellow'; p2R.className = 'remain-badge blue';
      p1T.className = 'lost-tray yellow'; p2T.className = 'lost-tray blue';
      p1R.textContent = `第 ${st.roundNum}/${st.totalRounds} 輪`; p2R.textContent = `${st.category}`;
      p1Title.textContent = '目前積分：'; p2Title.textContent = '最新動態：';
      document.getElementById('p1LostCount').textContent = String(st.scores[0] || 0);
      document.getElementById('p2LostCount').textContent = String(st.scores[1] || 0);
      renderLostTray(p1T, scStr, 'text');
      renderLostTray(p2T, st.lastEvent, 'text');
      document.getElementById('refTitle').textContent = '你畫我估玩法';
      document.getElementById('refBody').innerHTML = '內置 125+ 港式詞庫 · 筆畫即時同步<br/>小朋友可用 4 選 1 快捷掣輕鬆搶答！';
      tt.textContent = st.gameOver ? '🏆 畫猜積分賽結束' : (P2P.isLocalQdDrawer(st) ? '🎨 你係今輪畫家！' : '🤔 快啲估畫搶答！');
      setMultiTurnUI(st.drawerIdx, st.gameOver, st.winner);
      hint.textContent = st.lastEvent;
      P2P.syncHiddenSubbarsUI();
    } else if (gk === 'minesweeper') {
      sub.textContent = isP2PNow ? `掃雷大對決 · 🟢 雙機聯機 (${FCS.net.getRoomCode()})` : '掃雷大對決 · 9×9 藏寶排雷';
      setNames('紅方拆彈員', '藍方拆彈員');
      p1D.className = 'side-dot red'; p2D.className = 'side-dot blue';
      p1R.className = 'remain-badge red'; p2R.className = 'remain-badge blue';
      p1T.className = 'lost-tray red'; p2T.className = 'lost-tray blue';
      p1R.textContent = `${st.scores.p1} 分`; p2R.textContent = `${st.scores.p2} 分`;
      p1Title.textContent = '安全格剩餘：'; p2Title.textContent = '雷區戰況：';
      document.getElementById('p1LostCount').textContent = `${st.safeLeft}`;
      document.getElementById('p2LostCount').textContent = `${st.totalMines - st.minesHit.p1 - st.minesHit.p2}`;
      renderLostTray(p1T, `⛏️ 剩餘安全格 ${st.safeLeft} · 紅 ${st.scores.p1} vs 藍 ${st.scores.p2}`, 'text');
      renderLostTray(p2T, `💣 尚餘地雷 ${st.totalMines - st.minesHit.p1 - st.minesHit.p2} 粒`, 'text');
      document.getElementById('refTitle').textContent = '掃雷對決規則';
      document.getElementById('refBody').innerHTML = '安全格 +1 分並顯示周圍雷數 · 踩雷 -3 分<br/>可切 🚩 插旗標記，高分者奪冠！';
      if (st.gameOver) { tt.textContent = st.winner === 'draw' ? '🤝 和局' : (st.winner === 'p1' ? '🏆 紅方奪冠' : '🏆 藍方奪冠'); tb.classList.add(st.winner === 'p1' ? 'win-p1' : 'win-p2'); }
      else if (st.turn === 'p1') { tt.textContent = '⛏️ 輪到 紅方'; p1P.classList.add('turn-glow-p1'); p2P.classList.add('inactive'); }
      else { tt.textContent = '⛏️ 輪到 藍方'; tb.classList.add('p2-turn'); p2P.classList.add('turn-glow-p2'); p1P.classList.add('inactive'); }
      hint.textContent = st.lastEvent;
      P2P.syncHiddenSubbarsUI();
    } else if (gk === 'dotsboxes') {
      const totalB = (st.dots - 1) * (st.dots - 1), doneB = st.scores.reduce((a, b) => a + b, 0);
      sub.textContent = `點格棋（${st.playerCount}人 · ${st.dots}×${st.dots}點）`;
      const allScoreStr = st.scores.map((s, i) => `${PT.PARTY_PLAYERS[i].initial}${s}`).join(' · ');
      setNames('紅方', st.playerCount > 2 ? `其餘 ${st.playerCount - 1} 位` : '藍方');
      p1D.className = 'side-dot red'; p2D.className = `side-dot ${DOT_CLASS_BY_IDX[st.turn] || 'blue'}`;
      p1R.className = 'remain-badge red'; p2R.className = 'remain-badge blue';
      p1T.className = 'lost-tray red'; p2T.className = 'lost-tray blue';
      p1R.textContent = `${st.scores[0]} 格`; p2R.textContent = `餘 ${totalB - doneB} 格`;
      p1Title.textContent = '全場比數：'; p2Title.textContent = '剩餘空格：';
      document.getElementById('p1LostCount').textContent = `${st.scores[0]}`;
      document.getElementById('p2LostCount').textContent = `${totalB - doneB}`;
      renderLostTray(p1T, allScoreStr, 'text');
      renderLostTray(p2T, `總共 ${totalB} 格 · 尚餘 ${totalB - doneB} 格`, 'text');
      document.getElementById('refTitle').textContent = '點格棋規則';
      document.getElementById('refBody').innerHTML = '點擊虛線連線，圍成方格即得分並再行一步！<br/>支援 2–5 人自由混搭電腦 AI。';
      tt.textContent = st.gameOver ? '🏆 搶格完成' : `輪到 ${PT.PARTY_PLAYERS[st.turn].name}`;
      setMultiTurnUI(st.turn, st.gameOver, st.winner);
      hint.textContent = st.gameOver ? `結算：${allScoreStr}` : `${PT.PARTY_PLAYERS[st.turn].name}回合：點擊虛線連接兩點`;
    } else if (gk === 'checkers') {
      sub.textContent = '西洋跳棋 · 連跳食子與加冕王棋';
      setNames('紅方', '黑方');
      p1D.className = 'side-dot red'; p2D.className = 'side-dot black';
      p1R.className = 'remain-badge red'; p2R.className = 'remain-badge';
      p1T.className = 'lost-tray red'; p2T.className = 'lost-tray';
      p1R.textContent = `剩 ${st.pieces.filter(p => p.side === 'red').length}`;
      p2R.textContent = `剩 ${st.pieces.filter(p => p.side === 'black').length}`;
      document.getElementById('p1LostCount').textContent = String(st.capturedP1.length);
      document.getElementById('p2LostCount').textContent = String(st.capturedP2.length);
      renderLostTray(p1T, st.capturedP1); renderLostTray(p2T, st.capturedP2);
      document.getElementById('refTitle').textContent = '西洋跳棋提示';
      document.getElementById('refBody').innerHTML = '斜走一格 · 有得跳食必須食（支援連跳）<br/>到底線加冕 👑 王棋可前後斜行！';
      if (st.gameOver) { tt.textContent = st.winner === 'p1' ? '🏆 紅方勝出' : '🏆 黑方勝出'; tb.classList.add(st.winner === 'p1' ? 'win-p1' : 'black-turn'); hint.textContent = '棋局結束！'; }
      else if (st.turn === 'red') { tt.textContent = '輪到 紅方'; p1P.classList.add('turn-glow-p1'); p2P.classList.add('inactive'); hint.textContent = st.mustJumpPieceId ? '可繼續連跳食子！' : '紅方回合：點擊紅棋斜走或跳食'; }
      else { tt.textContent = '輪到 黑方'; tb.classList.add('black-turn'); p2P.classList.add('turn-glow-dark'); p1P.classList.add('inactive'); hint.textContent = st.mustJumpPieceId ? '可繼續連跳食子！' : '黑方回合：點擊黑棋斜走或跳食'; }
    } else if (gk === 'chinesecheckers') {
      const isCap = st.ruleMode === 'capture';
      sub.textContent = isCap ? `波子棋 · 💥 經典食棋 (${st.playerCount}人)` : `中國跳棋 · 🏁 經典競速 (${st.playerCount}人)`;
      const inGoal = (own) => st.pieces.filter(p => p.owner === own && PT.CC_HOLE_MAP[`${p.q},${p.r}`].corner === p.goalCorner).length;
      const allStr = isCap
        ? st.scores.map((s, i) => `${PT.PARTY_PLAYERS[i].initial}${s}分`).join(' · ')
        : Array.from({ length: st.playerCount }, (_, i) => `${PT.PARTY_PLAYERS[i].initial}${inGoal(i)}/6`).join(' · ');
      setNames('紅方', st.playerCount > 2 ? `其餘 ${st.playerCount - 1} 位` : '藍方');
      p1D.className = 'side-dot red'; p2D.className = `side-dot ${DOT_CLASS_BY_IDX[st.turn] || 'blue'}`;
      p1R.className = 'remain-badge red'; p2R.className = 'remain-badge blue';
      p1T.className = 'lost-tray red'; p2T.className = 'lost-tray blue';
      p1R.textContent = isCap ? `${st.scores[0]} 分` : `${inGoal(0)}/6`;
      p2R.textContent = isCap ? `餘 ${st.pieces.length} 粒` : (st.playerCount === 2 ? `${inGoal(1)}/6` : `${st.playerCount}人賽`);
      p1Title.textContent = isCap ? '食棋積分：' : '進營進度：'; p2Title.textContent = isCap ? '盤面波子：' : '全場戰況：';
      document.getElementById('p1LostCount').textContent = isCap ? String(st.scores[0]) : `${inGoal(0)}/6`;
      document.getElementById('p2LostCount').textContent = isCap ? String(st.pieces.length) : `${inGoal(1)}/6`;
      renderLostTray(p1T, allStr, 'text');
      renderLostTray(p2T, isCap ? `💥 跳過相鄰波子即食走 (+1分) · 支援多連食` : `🏁 率先全部 6 粒波子跳入對面星角即勝`, 'text');
      document.getElementById('refTitle').textContent = isCap ? '💥 波子棋食棋規則' : '🏁 波子棋競速規則';
      document.getElementById('refBody').innerHTML = isCap ? '隔 1 粒跳到空位即食走並 +1 分<br/>可單回合連食 ×2/×3！食最多者勝！' : '可移鄰格或連環飛跳<br/>全數進駐對面星角即勝！';
      tt.textContent = st.gameOver ? '🏆 決出勝負！' : `輪到 ${PT.PARTY_PLAYERS[st.turn].name}`;
      setMultiTurnUI(st.turn, st.gameOver, st.winner);
      hint.textContent = st.gameOver ? `戰績：${allStr}` : (st.mustChainPieceId ? `🔥 連食中 (×${st.comboCount})！點紅圈繼續連食或按「✅ 結束連跳」` : (isCap ? `${PT.PARTY_PLAYERS[st.turn].name}回合：點擊有金環波子跳食得分` : `${PT.PARTY_PLAYERS[st.turn].name}回合：點選自己波子移步或飛跳`));
    } else if (gk === 'gobblet') {
      sub.textContent = st.playerCount === 3 ? '大食細井字棋（3人 4×4）' : '大食細井字棋（Gobblet）';
      setNames('紅方', st.playerCount === 3 ? `藍${st.reserves[1].length} · 綠${st.reserves[2].length}` : '藍方');
      p1D.className = 'side-dot red'; p2D.className = `side-dot ${DOT_CLASS_BY_IDX[st.turn] || 'blue'}`;
      p1R.className = 'remain-badge red'; p2R.className = 'remain-badge blue';
      p1T.className = 'lost-tray red'; p2T.className = 'lost-tray blue';
      p1R.textContent = `餘 ${st.reserves[0].length} 棋`; p2R.textContent = `餘 ${st.reserves[1].length} 棋`;
      p1Title.textContent = '備用棋子：'; p2Title.textContent = '對手備用：';
      document.getElementById('p1LostCount').textContent = String(st.reserves[0].length);
      document.getElementById('p2LostCount').textContent = String(st.reserves[1].length);
      renderLostTray(p1T, st.reserves.map((r, i) => `${PT.PARTY_PLAYERS[i].initial}餘${r.length}`).join(' · '), 'text');
      renderLostTray(p2T, '大棋可冚食細棋 · 連成三子勝出', 'text');
      document.getElementById('refTitle').textContent = '大食細規則';
      document.getElementById('refBody').innerHTML = '大棋可以直接「冚食」細棋！<br/>亦可搬走場上己棋（小心露出敵棋！）';
      tt.textContent = st.gameOver ? '🏆 三子連成！' : `輪到 ${PT.PARTY_PLAYERS[st.turn].name}`;
      setMultiTurnUI(st.turn, st.gameOver, st.winner);
      hint.textContent = (st.selectedReserve || st.selectedCell) ? '點擊發光格仔落棋或大食細！' : `${PT.PARTY_PLAYERS[st.turn].name}回合：點下方備用棋或場上己棋`;
    } else if (gk === 'snakesladders') {
      sub.textContent = `奇幻蛇梯大冒險（${st.playerCount}人）`;
      const posStr = st.positions.map((pos, i) => `${PT.PARTY_PLAYERS[i].initial}${pos}格`).join(' · ');
      setNames('紅方', st.playerCount > 2 ? `其餘 ${st.playerCount - 1} 位` : '藍方');
      p1D.className = 'side-dot red'; p2D.className = `side-dot ${DOT_CLASS_BY_IDX[st.turn] || 'blue'}`;
      p1R.className = 'remain-badge red'; p2R.className = 'remain-badge blue';
      p1T.className = 'lost-tray red'; p2T.className = 'lost-tray blue';
      p1R.textContent = `第 ${st.positions[0]} 格`; p2R.textContent = `終點 36`;
      p1Title.textContent = '全場位置：'; p2Title.textContent = '最新動態：';
      document.getElementById('p1LostCount').textContent = `${st.positions[0]}/36`;
      document.getElementById('p2LostCount').textContent = `${st.positions[1]}/36`;
      renderLostTray(p1T, posStr, 'text');
      renderLostTray(p2T, st.lastEvent, 'text');
      document.getElementById('refTitle').textContent = '蛇梯冒險規則';
      document.getElementById('refBody').innerHTML = '🪜 爬梯飛升 · 🐍 踩蛇滑落<br/>擲 6 賞多擲一次，先到 36 格贏！';
      document.getElementById('btnSlRoll').disabled = st.gameOver || Boolean(slAnim) || isAITurn(st) || FCS.replay.active;
      tt.textContent = st.gameOver ? '🏆 衝線奪冠！' : `輪到 ${PT.PARTY_PLAYERS[st.turn].name}`;
      setMultiTurnUI(st.turn, st.gameOver, st.winner);
      hint.textContent = st.lastEvent;
    } else if (gk === 'ludo') {
      sub.textContent = `迷你親子飛行棋（${st.playerCount}人 · 2機快節奏）`;
      const doneCnt = (own) => st.planes.filter(p => p.owner === own && p.progress >= 35).length;
      const doneStr = Array.from({ length: st.playerCount }, (_, i) => `${PT.PARTY_PLAYERS[i].initial}${doneCnt(i)}/2機`).join(' · ');
      setNames('紅方', st.playerCount > 2 ? `其餘 ${st.playerCount - 1} 位` : '藍方');
      p1D.className = 'side-dot red'; p2D.className = `side-dot ${DOT_CLASS_BY_IDX[st.turn] || 'blue'}`;
      p1R.className = 'remain-badge red'; p2R.className = 'remain-badge blue';
      p1T.className = 'lost-tray red'; p2T.className = 'lost-tray blue';
      p1R.textContent = `返航 ${doneCnt(0)}/2`; p2R.textContent = `${st.playerCount}人空戰`;
      p1Title.textContent = '返航進度：'; p2Title.textContent = '航線動態：';
      document.getElementById('p1LostCount').textContent = `${doneCnt(0)}/2`;
      document.getElementById('p2LostCount').textContent = `${doneCnt(1)}/2`;
      renderLostTray(p1T, doneStr, 'text');
      renderLostTray(p2T, st.lastEvent, 'text');
      document.getElementById('refTitle').textContent = '飛行棋快節奏規則';
      document.getElementById('refBody').innerHTML = '擲 5 或 6 起飛 · 停同色格「✈️ 飛躍+4」<br/>撞敵機返基地 · 雙機到終點🏆即勝！';
      document.getElementById('btnSlRoll').disabled = st.gameOver || st.phase !== 'roll' || Boolean(ludoDiceAnim) || isAITurn(st) || FCS.replay.active;
      tt.textContent = st.gameOver ? '🏆 王牌機師奪冠！' : `輪到 ${PT.PARTY_PLAYERS[st.turn].name}`;
      setMultiTurnUI(st.turn, st.gameOver, st.winner);
      hint.textContent = st.lastEvent;
    } else if (gk === 'hkmonopoly') {
      sub.textContent = `香港地產小富翁（${st.playerCount}人 · ${st.ruleMode === 'rounds20' ? '20回合總資產賽' : '破產淘汰賽'}）`;
      const nwStr = st.players.map((p, i) => `${PT.PARTY_PLAYERS[i].initial}$${FCS.v5.hkmCalcNetWorth(st, i).toLocaleString()}`).join(' · ');
      setNames('紅方地產王', st.playerCount > 2 ? `其餘 ${st.playerCount - 1} 位` : '藍方地產王');
      p1D.className = 'side-dot red'; p2D.className = `side-dot ${DOT_CLASS_BY_IDX[st.turn] || 'blue'}`;
      p1R.className = 'remain-badge red'; p2R.className = 'remain-badge blue';
      p1T.className = 'lost-tray red'; p2T.className = 'lost-tray blue';
      p1R.textContent = `HK$${st.players[0].cash.toLocaleString()}`;
      p2R.textContent = st.ruleMode === 'rounds20' ? `第 ${Math.min(st.round, st.maxRounds)}/${st.maxRounds} 輪` : `第 ${st.round} 輪`;
      p1Title.textContent = '各家總資產：'; p2Title.textContent = '地產動態：';
      document.getElementById('p1LostCount').textContent = `${Object.values(st.owners).filter(o => o === 0).length}地`;
      document.getElementById('p2LostCount').textContent = `${Object.values(st.owners).filter(o => o === 1).length}地`;
      renderLostTray(p1T, nwStr, 'text');
      renderLostTray(p2T, st.lastEvent, 'text');
      document.getElementById('refTitle').textContent = '香港小富翁規則';
      document.getElementById('refBody').innerHTML = '擲骰買地起 3 層小樓收租 · 🚇 港鐵快線過海<br/>支援「20 回合總資產最高」與「破產賽」雙模式！';
      const canRoll = !st.gameOver && st.phase === 'roll' && !hkmDiceAnim && !isAITurn(st) && !FCS.replay.active;
      const canDecide = !st.gameOver && st.phase === 'decide' && !isAITurn(st) && !FCS.replay.active;
      const rollBtn = document.getElementById('btnHkmRoll');
      const buyBtn = document.getElementById('btnHkmBuy');
      const skipBtn = document.getElementById('btnHkmSkip');
      if (rollBtn) { rollBtn.disabled = !canRoll; rollBtn.classList.toggle('hidden', st.phase === 'decide'); }
      if (buyBtn && skipBtn) {
        buyBtn.classList.toggle('hidden', !canDecide);
        skipBtn.classList.toggle('hidden', !canDecide);
        if (canDecide && st.pendingTile !== null) {
          const tile = FCS.v5.HKM_TILES[st.pendingTile];
          const isBuy = st.owners[tile.idx] === undefined;
          buyBtn.textContent = isBuy ? `🏠 買【${tile.name}】($${tile.price})` : `🏗️ 升級起樓 ($${tile.build})`;
        }
      }
      const modeToggle = document.getElementById('btnHkmRuleMode');
      if (modeToggle) modeToggle.textContent = st.ruleMode === 'rounds20' ? '🏆 20回合賽' : '💥 破產賽';
      tt.textContent = st.gameOver ? '🏆 香港首富誕生！' : `輪到 ${PT.PARTY_PLAYERS[st.turn].name}`;
      setMultiTurnUI(st.turn, st.gameOver, st.winner);
      hint.textContent = st.lastEvent;
    } else if (gk === 'memorymatch') {
      const theme = FCS.v5.MM_THEMES[st.themeKey] || FCS.v5.MM_THEMES.animals;
      sub.textContent = `親子記憶翻牌（${theme.label} · ${st.sizeKey} · ${st.playerCount}人）`;
      const scStr = st.scores.map((s, i) => `${PT.PARTY_PLAYERS[i].initial}${s}分`).join(' · ');
      setNames('1號玩家', st.playerCount > 1 ? (st.playerCount > 2 ? `其餘 ${st.playerCount - 1} 位` : '2號玩家') : '單人計時');
      p1D.className = 'side-dot red'; p2D.className = `side-dot ${DOT_CLASS_BY_IDX[st.turn] || 'blue'}`;
      p1R.className = 'remain-badge red'; p2R.className = 'remain-badge blue';
      p1T.className = 'lost-tray red'; p2T.className = 'lost-tray blue';
      p1R.textContent = `${st.scores[0]} 分`; p2R.textContent = `配對 ${st.matchedPairs}/${st.totalPairs}`;
      p1Title.textContent = '各家得分：'; p2Title.textContent = '翻牌進度：';
      document.getElementById('p1LostCount').textContent = `${st.scores[0]}`;
      document.getElementById('p2LostCount').textContent = `${st.moves}次`;
      renderLostTray(p1T, scStr, 'text');
      renderLostTray(p2T, st.lastEvent, 'text');
      document.getElementById('refTitle').textContent = '記憶翻牌規則';
      document.getElementById('refBody').innerHTML = '連續翻出相同圖案得分兼觸發 Combo 加分<br/>支援 4 套主題（含香港點心）及 1–4 人／AI！';
      const selTh = document.getElementById('selMemTheme');
      if (selTh && selTh.value !== st.themeKey) selTh.value = st.themeKey;
      document.querySelectorAll('[data-memsize]').forEach(b => b.classList.toggle('active', b.dataset.memsize === st.sizeKey));
      tt.textContent = st.gameOver ? '🏆 記憶之王誕生！' : (st.playerCount === 1 ? `🃏 配對 ${st.matchedPairs}/${st.totalPairs}` : `輪到 ${PT.PARTY_PLAYERS[st.turn].name}`);
      setMultiTurnUI(st.turn, st.gameOver, st.winner);
      hint.textContent = st.lastEvent;
    } else {
      // Othello
      sub.textContent = '黑白棋（Reversi）· 翡翠絲絨翻轉';
      setNames('黑棋', '白棋');
      const cnt = BD.oCountDiscs(st.board);
      p1D.className = 'side-dot black'; p2D.className = 'side-dot white';
      p1R.className = 'remain-badge'; p2R.className = 'remain-badge';
      p1T.className = 'lost-tray'; p2T.className = 'lost-tray';
      p1R.textContent = `${cnt.black} 隻`; p2R.textContent = `${cnt.white} 隻`;
      p1Title.textContent = '盤面比數：'; p2Title.textContent = '盤面比數：';
      document.getElementById('p1LostCount').textContent = `${cnt.black}`; document.getElementById('p2LostCount').textContent = `${cnt.white}`;
      renderLostTray(p1T, `⚫ 黑 ${cnt.black}  vs  ⚪ 白 ${cnt.white}`, 'text');
      renderLostTray(p2T, `⚪ 白 ${cnt.white}  vs  ⚫ 黑 ${cnt.black}`, 'text');
      document.getElementById('refTitle').textContent = '黑白棋規則';
      document.getElementById('refBody').innerHTML = '夾住對方棋子即可翻轉成自己顏色<br/>終局時棋子多者勝出！';
      if (st.gameOver) { tt.textContent = st.winner === 'draw' ? '🤝 和局' : (st.winner === 'p1' ? '🏆 黑方勝出' : '🏆 白方勝出'); tb.classList.add('win-p1'); hint.textContent = `終局：黑 ${cnt.black} vs 白 ${cnt.white}`; }
      else if (st.turn === 'black') { tt.textContent = '輪到 黑棋'; tb.classList.add('black-turn'); p1P.classList.add('turn-glow-dark'); p2P.classList.add('inactive'); hint.textContent = '黑方回合：點擊提示圓圈落子'; }
      else { tt.textContent = '輪到 白棋'; tb.classList.add('white-turn'); p2P.classList.add('turn-glow-gold'); p1P.classList.add('inactive'); hint.textContent = '白方回合：點擊提示圓圈落子'; }
    }

    const p1L = document.getElementById('p1LastTime'), p2L = document.getElementById('p2LastTime');
    if (st.lastMoveDurationSec && st.lastMoveDurationSec.p1 !== null) { p1L.textContent = `上步 ${formatDuration(st.lastMoveDurationSec.p1)}`; p1L.classList.remove('hidden'); } else p1L.classList.add('hidden');
    if (st.lastMoveDurationSec && st.lastMoveDurationSec.p2 !== null) { p2L.textContent = `上步 ${formatDuration(st.lastMoveDurationSec.p2)}`; p2L.classList.remove('hidden'); } else p2L.classList.add('hidden');

    if (FCS.replay.active) {
      tt.textContent = '🎬 復盤重播中';
      hint.textContent = `正在重播第 ${FCS.replay.index + 1} / ${(FCS.replay.savedLiveState.replayFrames || []).length} 步`;
    } else if (!st.gameOver && isAITurn(st)) {
      const slot = getTurnSlot(st, gk), lv = getSlotAILevel(slot, gk);
      tt.textContent = `🤖 電腦 L${lv} 思考中…`;
      hint.textContent = '電腦正在分析最佳步法，請稍候…';
    }

    document.getElementById('btnUndo').disabled = FCS.replay.active || (!P2P.isP2PActiveFor(gk) && (!Array.isArray(st.history) || st.history.length === 0)) || (P2P.isP2PActiveFor(gk) && (P2P.isHiddenGame(gk) || gk === 'uno' || gk === 'quickdraw'));
    const hideHint = FCS.replay.active || st.gameOver || isAITurn(st) || gk === 'quickdraw' || (gk === 'lostcities' && (st.handHidden || (isP2PNow && st.turn !== 'p1'))) || (P2P.isHiddenGame(gk) && st.phase === 'setup');
    document.getElementById('btnHint').disabled = hideHint;
    if (FCS.tabletop) FCS.tabletop.syncTabletopUI();
    syncAudioButtons();
    updateTimerDisplay();
  }

  // ==================== INPUT HANDLING ====================
  function handleBoardTapCoords(clientX, clientY) {
    const st = getActiveState(), gk = FCS.currentGame;
    if (FCS.replay.active || st.gameOver || activeAnim || dropAnim || slAnim || ludoDiceAnim || pendingPromo) return;
    if (gk !== 'guesswho' && gk !== 'quickdraw' && (FCS.aiThinking || isAITurn(st))) return;
    FCS.audio.unlock();
    const rect = canvas.getBoundingClientRect();
    let x = clientX - rect.left, y = clientY - rect.top;

    // Guest 180° upright perspective coordinate inversion
    if (P2P.isPerspectiveFlipped(gk)) {
      x = rect.width - x;
      y = rect.height - y;
    }

    if (P2P.isHiddenGame(gk) || P2P.isParty2Game(gk)) {
      P2P.handleHiddenCanvasTap(x, y);
      return;
    }

    if (P2P.isP2PActiveFor(gk) && gk !== 'lostcities' && !isMyP2PTurn(st, gk)) {
      showToast('⏳ 等待對手出招…');
      return;
    }

    if (gk === 'lostcities') {
      const isLcP2P = P2P.isP2PActiveFor('lostcities');
      if (isLcP2P && st.turn !== 'p1') { showToast('等待對手完成回合…'); return; }
      const zones = RP.getLcHitZones();
      for (let i = zones.length - 1; i >= 0; i--) {
        const z = zones[i];
        if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
          if (z.kind === 'reveal') { st.handHidden = false; FCS.audio.playSfx('select'); updateUI(); return; }
          if (st.handHidden) return;
          if (z.kind === 'hand') {
            if (st.phase !== 'play') { showToast('出完牌啦，請先抽 1 張牌（點「🃏 牌庫」或中央棄牌堆）'); return; }
            st.selectedCardId = (st.selectedCardId === z.cardId) ? null : z.cardId;
            FCS.audio.playSfx('select'); updateUI(); return;
          }
          if (z.kind === 'expedition' && st.phase === 'play' && st.selectedCardId !== null) {
            const viewOwner = (getGameMode('lostcities').mode === 'ai' || isLcP2P) ? 'p1' : st.turn;
            const sc = st.hands[viewOwner].find(card => card.id === st.selectedCardId);
            if (sc && sc.suit === z.suit) { executeLcPlayOrDiscard(sc.id, 'play'); return; }
            else { showToast('請投入相同顏色嘅探險領域，或按上方「▶ 投入探險」'); return; }
          }
          if (z.kind === 'discard') {
            if (st.phase === 'play' && st.selectedCardId !== null) {
              const viewOwner = (getGameMode('lostcities').mode === 'ai' || isLcP2P) ? 'p1' : st.turn;
              const sc = st.hands[viewOwner].find(card => card.id === st.selectedCardId);
              if (sc && sc.suit === z.suit) { executeLcPlayOrDiscard(sc.id, 'discard'); return; }
              else { showToast('請棄置到相同顏色嘅棄牌堆，或按上方「🗑 棄牌」'); return; }
            } else if (st.phase === 'draw') { executeLcDraw(z.suit); return; }
          }
          if (z.kind === 'deck' && st.phase === 'draw') { executeLcDraw('deck'); return; }
        }
      }
      return;
    }

    if (gk === 'chinesecheckers') {
      const zones = RP.getCcHitZones();
      let hit = null, bestD = Infinity;
      for (const z of zones) { const d = Math.hypot(x - z.x, y - z.y); if (d <= z.rad && d < bestD) { bestD = d; hit = z; } }
      if (!hit) return;
      if (st.selectedId !== null) {
        const mv = st.validMoves.find(m => m.q === hit.q && m.r === hit.r);
        if (mv) { const pc = st.pieces.find(p => p.id === st.selectedId); if (pc) { executeCCMove(pc, mv); return; } }
      }
      if (st.mustChainPieceId !== null) return;
      const clicked = st.pieces.find(p => p.q === hit.q && p.r === hit.r);
      if (clicked) {
        const vm = PT.ccGetValidMoves(st, clicked);
        if (vm.length > 0) {
          st.selectedId = (st.selectedId === clicked.id) ? null : clicked.id;
          st.validMoves = st.selectedId ? vm : [];
          FCS.audio.playSfx('select'); updateUI();
        } else if (st.ruleMode === 'capture') {
          showToast('呢粒波子暫時冇位可以跳食，請揀有金色光環嘅波子！');
        }
      } else { st.selectedId = null; st.validMoves = []; updateUI(); }
      return;
    }

    if (gk === 'gobblet') {
      const zones = RP.getGobHitZones();
      for (let i = zones.length - 1; i >= 0; i--) {
        const z = zones[i];
        if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
          if (z.kind === 'reserve') {
            st.selectedReserve = (st.selectedReserve && st.selectedReserve.size === z.size) ? null : { owner: st.turn, size: z.size };
            st.selectedCell = null; FCS.audio.playSfx('select'); updateUI(); return;
          }
          if (z.kind === 'cell') {
            const top = PT.gobTop(st.board, z.c, z.r);
            if (st.selectedReserve) {
              if (PT.gobCanPlace(st.board, z.c, z.r, st.selectedReserve.size)) { executeGobbletMove({ kind: 'reserve', size: st.selectedReserve.size, toC: z.c, toR: z.r }); return; }
              else { showToast('只可以放入空格或者「大食細」冚住更細嘅棋！'); return; }
            }
            if (st.selectedCell) {
              if (st.selectedCell.c === z.c && st.selectedCell.r === z.r) { st.selectedCell = null; FCS.audio.playSfx('select'); updateUI(); return; }
              const srcTop = PT.gobTop(st.board, st.selectedCell.c, st.selectedCell.r);
              if (srcTop && PT.gobCanPlace(st.board, z.c, z.r, srcTop.size)) { executeGobbletMove({ kind: 'move', fromC: st.selectedCell.c, fromR: st.selectedCell.r, size: srcTop.size, toC: z.c, toR: z.r }); return; }
            }
            if (top && top.owner === st.turn) { st.selectedCell = { c: z.c, r: z.r }; st.selectedReserve = null; FCS.audio.playSfx('select'); updateUI(); }
            else { st.selectedCell = null; st.selectedReserve = null; updateUI(); }
            return;
          }
        }
      }
      return;
    }

    if (gk === 'snakesladders') { executeSnakesLaddersRoll(); return; }

    if (gk === 'hkmonopoly') {
      if (st.phase === 'roll') executeHkmRoll();
      return;
    }

    if (gk === 'memorymatch') {
      const zones = FCS.renderV5.getHitZones().memory || [];
      const hit = zones.find(z => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h);
      if (hit) executeMemoryFlip(hit.idx);
      return;
    }

    if (gk === 'ludo') {
      if (st.phase === 'roll') { executeLudoRoll(); return; }
      const zones = RP.getLudoHitZones();
      let hit = null, bestD = Infinity;
      for (const z of zones) { const d = Math.hypot(x - z.x, y - z.y); if (d <= z.rad && d < bestD) { bestD = d; hit = z; } }
      if (hit) executeLudoPlaneMove(hit.planeId, false);
      return;
    }

    if (gk === 'dotsboxes') {
      let best = null, bestDist = cellSize * 0.42; const n = st.dots;
      for (let rr = 0; rr < n; rr++) for (let cc = 0; cc < n - 1; cc++) {
        if (st.hEdges[rr][cc] >= 0) continue;
        const d = Math.hypot(x - (boardPad + (cc + 0.5) * cellSize), y - (boardPad + rr * cellSize));
        if (d < bestDist) { bestDist = d; best = { type: 'h', r: rr, c: cc }; }
      }
      for (let rr = 0; rr < n - 1; rr++) for (let cc = 0; cc < n; cc++) {
        if (st.vEdges[rr][cc] >= 0) continue;
        const d = Math.hypot(x - (boardPad + cc * cellSize), y - (boardPad + (rr + 0.5) * cellSize));
        if (d < bestDist) { bestDist = d; best = { type: 'v', r: rr, c: cc }; }
      }
      if (best) executeDotsEdge(best.type, best.r, best.c);
      return;
    }

    const { cols, rows, intersect } = getGridDims();
    const c = intersect ? Math.round((x - boardPad) / cellSize) : Math.floor((x - boardPad) / cellSize);
    const r = intersect ? Math.round((y - boardPad) / cellSize) : Math.floor((y - boardPad) / cellSize);
    if (c < 0 || c >= cols || r < 0 || r >= rows) return;

    if (gk === 'go') { executeGoMove(c, r); return; }
    if (gk === 'othello') { executeOthelloMove(c, r); return; }
    if (gk === 'gomoku') { executeGomokuMove(c, r); return; }
    if (gk === 'connect4') { executeConnect4Move(c); return; }

    if (gk === 'checkers') {
      if (st.selectedId !== null) {
        const mv = st.validMoves.find(m => m.c === c && m.r === r);
        if (mv) { const pc = st.pieces.find(p => p.id === st.selectedId); if (pc) { executePieceMove(pc, mv); return; } }
      }
      if (st.mustJumpPieceId !== null) return;
      const ck = st.pieces.find(p => p.c === c && p.r === r);
      if (ck && ck.side === st.turn) {
        const vm = BD.ckGetValidMoves(st, ck);
        if (vm.length === 0 && BD.ckSideHasJump(st.turn, st.pieces)) { showToast('西洋跳棋規則：有得跳食時必須行跳食嘅棋子！'); return; }
        st.selectedId = (st.selectedId === ck.id) ? null : ck.id; st.validMoves = st.selectedId ? vm : [];
        FCS.audio.playSfx('select'); updateUI();
      } else { st.selectedId = null; st.validMoves = []; updateUI(); }
      return;
    }

    if (st.selectedId !== null) {
      const move = st.validMoves.find(m => m.c === c && m.r === r);
      if (move) { const piece = st.pieces.find(p => p.id === st.selectedId); if (piece) { executePieceMove(piece, move); return; } }
    }

    const clicked = st.pieces.find(p => p.c === c && p.r === r);
    if (gk === 'banqi') {
      if (clicked && !clicked.faceUp) { executeBanqiFlip(clicked); return; }
      const myCol = st.turn === 'p1' ? st.p1Color : st.p2Color;
      if (clicked && clicked.faceUp && clicked.side === myCol) {
        st.selectedId = (st.selectedId === clicked.id) ? null : clicked.id;
        st.validMoves = st.selectedId ? CL.bGetValidMoves(clicked, st.pieces) : [];
        FCS.audio.playSfx('select'); updateUI(); return;
      }
      st.selectedId = null; st.validMoves = []; updateUI(); return;
    }

    if (clicked && clicked.side === st.turn) {
      if (st.selectedId === clicked.id) { st.selectedId = null; st.validMoves = []; }
      else {
        st.selectedId = clicked.id;
        st.validMoves = gk === 'jungle' ? CL.jGetValidMoves(clicked, st.pieces)
          : (gk === 'xiangqi' ? CL.xGetValidMoves(clicked, st.pieces) : CL.cGetValidMoves(clicked, st.pieces, st.enPassant));
        FCS.audio.playSfx('select');
      }
      updateUI();
    } else { st.selectedId = null; st.validMoves = []; updateUI(); }
  }

  if (window.PointerEvent) {
    canvas.addEventListener('pointerdown', (e) => {
      if (e.isPrimary === false) return;
      if (FCS.SOLO_GAMES && FCS.SOLO_GAMES.includes(FCS.currentGame)) {
        FCS.audio.unlock();
        const rect = canvas.getBoundingClientRect();
        FCS.soloCtrl.handlePointerDown(FCS.currentGame, getActiveState(), e.clientX - rect.left, e.clientY - rect.top, updateUI);
        return;
      }
      handleBoardTapCoords(e.clientX, e.clientY);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (FCS.SOLO_GAMES && FCS.SOLO_GAMES.includes(FCS.currentGame)) {
        const rect = canvas.getBoundingClientRect();
        FCS.soloCtrl.handlePointerMove(FCS.currentGame, getActiveState(), e.clientX - rect.left, e.clientY - rect.top);
      }
    });
    canvas.addEventListener('pointerup', (e) => {
      if (FCS.SOLO_GAMES && FCS.SOLO_GAMES.includes(FCS.currentGame)) {
        const rect = canvas.getBoundingClientRect();
        FCS.soloCtrl.handlePointerUp(FCS.currentGame, getActiveState(), e.clientX - rect.left, e.clientY - rect.top, updateUI);
      }
    });
  } else {
    canvas.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); if (e.changedTouches && e.changedTouches[0]) handleBoardTapCoords(e.changedTouches[0].clientX, e.changedTouches[0].clientY); }, { passive: false });
    canvas.addEventListener('mousedown', (e) => handleBoardTapCoords(e.clientX, e.clientY));
  }
  window.addEventListener('keydown', (e) => {
    if (FCS.SOLO_GAMES && FCS.SOLO_GAMES.includes(FCS.currentGame)) {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      FCS.soloCtrl.handleKeyDown(FCS.currentGame, getActiveState(), e, updateUI);
    }
  });

  // ==================== RESPONSIVE CANVAS SIZING ====================
  function resizeCanvas() {
    const stage = document.getElementById('boardStage'), hint = document.getElementById('statusHint'), rect = stage.getBoundingClientRect();
    const stageW = rect.width > 120 ? rect.width : (window.innerWidth - 16);
    const stageH = rect.height > 150 ? rect.height : (window.innerHeight - (FCS.boardZoomMode ? 20 : 225));
    let extraH = (hint && !hint.classList.contains('hidden')) ? (hint.offsetHeight + 5) : 0;
    ['goSubbar', 'chessSubbar', 'lcSubbar', 'bsSubbar', 'gwSubbar', 'jqSubbar', 'mmSubbar', 'unoSubbar', 'qdSubbar', 'msSubbar', 'soloSubbar', 'hkmSubbar', 'memSubbar', 'ccSubbar', 'partyCountSubbar', 'replayBar'].forEach(id => {
      const el = document.getElementById(id); if (el && el.classList.contains('visible')) extraH += el.offsetHeight + 5;
    });
    ['gwAnswerBanner', 'p2pNegotiateBanner', 'p2pFloatBar'].forEach(id => {
      const el = document.getElementById(id); if (el && !el.classList.contains('hidden')) extraH += el.offsetHeight + 5;
    });
    const availW = Math.max(210, stageW - (FCS.boardZoomMode ? 10 : 16));
    const availH = Math.max(210, stageH - extraH - (FCS.boardZoomMode ? 10 : 16));

    const gk = FCS.currentGame;
    let cssW, cssH;
    if (gk === 'lostcities') {
      cssW = Math.min(availW, Math.max(300, Math.floor(availH * 0.94)), 640);
      cssH = Math.min(availH, Math.max(340, Math.floor(cssW * 1.16)), 700);
      cellSize = Math.floor(cssW / 7); boardPad = 8;
    } else if (gk === 'uno') {
      cssW = Math.min(availW, Math.max(300, Math.floor(availH * 1.02)), 640);
      cssH = Math.min(availH, Math.max(340, Math.floor(cssW * 1.06)), 660);
      cellSize = Math.floor(cssW / 7); boardPad = 8;
    } else if (gk === 'quickdraw') {
      cssW = Math.min(availW, Math.max(300, Math.floor(availH * 1.15)), 640);
      cssH = Math.min(availH, Math.max(300, Math.floor(cssW * 0.88)), 560);
      cellSize = Math.floor(cssW / 8); boardPad = 8;
    } else if (gk === 'minesweeper') {
      const side = Math.min(availW, availH, 580);
      cssW = Math.floor(side); cssH = Math.floor(side);
      cellSize = Math.floor(side / 9); boardPad = 12;
    } else if (gk === 'battleship') {
      if (availW >= availH * 1.15 && availW >= 520) {
        cssW = Math.min(availW, 680);
        cssH = Math.min(availH, Math.floor(cssW * 0.62), 460);
      } else {
        cssW = Math.min(availW, Math.max(280, Math.floor(availH * 0.72)), 460);
        cssH = Math.min(availH, Math.max(360, Math.floor(cssW * 1.48)), 680);
      }
      cellSize = Math.floor(cssW / 12); boardPad = 8;
    } else if (gk === 'guesswho') {
      cssW = Math.min(availW, Math.max(310, Math.floor(availH * 1.15)), 660);
      cssH = Math.min(availH, Math.max(330, Math.floor(cssW * 0.96)), 640);
      cellSize = Math.floor(cssW / 6); boardPad = 8;
    } else if (gk === 'junqi') {
      cssW = Math.min(availW, Math.max(280, Math.floor(availH * 0.8)), 520);
      cssH = Math.min(availH, Math.max(340, Math.floor(cssW * 1.28)), 660);
      cellSize = Math.floor(cssW / 6); boardPad = 10;
    } else if (gk === 'mastermind') {
      cssW = Math.min(availW, Math.max(290, Math.floor(availH * 0.82)), 520);
      cssH = Math.min(availH, Math.max(350, Math.floor(cssW * 1.24)), 650);
      cellSize = Math.floor(cssW / 6); boardPad = 10;
    } else if (gk === 'chinesecheckers') {
      const side = Math.min(availW, availH, 680);
      cssW = Math.floor(side); cssH = Math.floor(side);
      cellSize = Math.floor(side / 11); boardPad = 10;
    } else if (gk === 'gobblet') {
      cssW = Math.min(availW, Math.max(270, Math.floor(availH * 0.85)), 560);
      cssH = Math.min(availH, Math.max(320, Math.floor(cssW * 1.18)), 660);
      cellSize = Math.floor(cssW / 4); boardPad = 10;
    } else if (gk === 'hkmonopoly') {
      const side = Math.min(availW, availH, 640);
      cssW = Math.floor(side); cssH = Math.floor(side);
      cellSize = Math.floor(side / 6); boardPad = 6;
    } else if (gk === 'memorymatch') {
      cssW = Math.min(availW, 640);
      cssH = Math.min(availH, Math.max(300, Math.floor(cssW * 0.88)), 580);
      cellSize = Math.floor(cssW / 6); boardPad = 10;
    } else if (FCS.SOLO_GAMES && FCS.SOLO_GAMES.includes(gk)) {
      if (gk === 'solitaire') {
        cssW = Math.min(availW, 680);
        cssH = Math.min(availH, Math.max(340, Math.floor(cssW * 1.08)), 660);
      } else if (gk === 'klotski') {
        cssW = Math.min(availW, Math.max(280, Math.floor(availH * 0.84)), 520);
        cssH = Math.min(availH, Math.max(340, Math.floor(cssW * 1.22)), 640);
      } else if (gk === 'solomine') {
        cssW = Math.min(availW, 680);
        cssH = Math.min(availH, 600);
      } else {
        const side = Math.min(availW, availH, 580);
        cssW = Math.floor(side); cssH = Math.floor(side);
      }
      cellSize = Math.floor(cssW / 8); boardPad = 10;
    } else {
      const { cols, rows, intersect } = getGridDims();
      const spanCols = intersect ? (cols - 1) : cols, spanRows = intersect ? (rows - 1) : rows;
      boardPad = intersect ? Math.max(16, Math.floor(Math.min(availW, availH) * 0.055)) : 8;
      const sizeByW = Math.floor((availW - boardPad * 2) / spanCols);
      const sizeByH = Math.floor((availH - boardPad * 2) / spanRows);
      cellSize = Math.max(16, Math.min(sizeByW, sizeByH, FCS.boardZoomMode ? 132 : 90));
      if (intersect) boardPad = Math.max(14, Math.floor(cellSize * 0.56));
      cssW = boardPad * 2 + spanCols * cellSize;
      cssH = boardPad * 2 + spanRows * cellSize;
    }
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.style.width = `${cssW}px`; canvas.style.height = `${cssH}px`;
    canvas.width = Math.floor(cssW * dpr); canvas.height = Math.floor(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // ==================== REPLAY, FACTORY, SWITCH, SAVE/LOAD, SMART UNDO ====================
  function renderReplayFrame() {
    const rep = FCS.replay, frames = (rep.savedLiveState && rep.savedLiveState.replayFrames) || [];
    if (frames.length === 0) return;
    rep.index = Math.max(0, Math.min(frames.length - 1, rep.index));
    const snap = JSON.parse(JSON.stringify(frames[rep.index]));
    snap.history = []; snap.replayFrames = frames;
    FCS.games[FCS.currentGame] = snap;
    document.getElementById('replayStepText').textContent = `第 ${rep.index + 1} / ${frames.length} 步`;
    updateUI();
  }
  function stopReplayAutoPlay() { if (FCS.replay.timerId) { clearInterval(FCS.replay.timerId); FCS.replay.timerId = null; } document.getElementById('btnReplayPlay').textContent = '▶ 播放'; }
  function enterReplayMode() {
    const st = getActiveState(), frames = st.replayFrames || [];
    if (frames.length <= 1) { showToast('今局暫時未有足夠步數可以復盤！'); return; }
    cancelPendingAI(); clearHint(); clearAllAnims();
    document.getElementById('victoryModal').classList.remove('open'); document.getElementById('hubModal').classList.remove('open');
    FCS.replay.active = true; FCS.replay.savedLiveState = st; FCS.replay.index = 0; stopReplayAutoPlay();
    renderReplayFrame(); requestAnimationFrame(resizeCanvas); showToast('🎬 已進入復盤模式！');
  }
  function exitReplayMode() {
    if (!FCS.replay.active) return;
    stopReplayAutoPlay(); FCS.games[FCS.currentGame] = FCS.replay.savedLiveState;
    FCS.replay.active = false; FCS.replay.savedLiveState = null;
    updateUI(); requestAnimationFrame(resizeCanvas); scheduleAIIfNeeded();
  }

  function createFreshGameState(gk, opts = {}) {
    const cfg = getGameMode(gk);
    const pc = opts.playerCount || cfg.playerCount || 2;
    let st;
    if (gk === 'jungle') st = CL.createJungleState();
    else if (gk === 'xiangqi') st = CL.createXiangqiState();
    else if (gk === 'banqi') st = CL.createBanqiState();
    else if (gk === 'chess') st = CL.createChessState();
    else if (gk === 'go') st = BD.createGoState(opts.size || 9);
    else if (gk === 'othello') st = BD.createOthelloState();
    else if (gk === 'gomoku') st = BD.createGomokuState();
    else if (gk === 'connect4') st = BD.createConnect4State();
    else if (gk === 'lostcities') st = PT.createLostCitiesState();
    else if (gk === 'dotsboxes') st = PT.createDotsBoxesState(pc);
    else if (gk === 'checkers') st = BD.createCheckersState();
    else if (gk === 'chinesecheckers') st = PT.createChineseCheckersState(pc, opts.ccRuleMode || cfg.ccRuleMode || 'race');
    else if (gk === 'gobblet') st = PT.createGobbletState(pc);
    else if (gk === 'snakesladders') st = PT.createSnakesLaddersState(pc);
    else if (gk === 'ludo') st = PT.createLudoState(pc);
    else if (gk === 'battleship') st = HD.createBattleshipState(false, cfg.firstMover === 'ai' ? 'enemy' : 'me');
    else if (gk === 'guesswho') st = HD.createGuessWhoState(false, cfg.firstMover === 'ai' ? 'enemy' : 'me');
    else if (gk === 'junqi') st = HD.createJunqiState(false, cfg.firstMover === 'ai' ? 'enemy' : 'me');
    else if (gk === 'mastermind') st = HD.createMastermindState(false, cfg.firstMover === 'ai' ? 'enemy' : 'me');
    else if (gk === 'uno') st = P2.createUnoState(pc);
    else if (gk === 'quickdraw') st = P2.createQuickDrawState(pc, false);
    else if (gk === 'hkmonopoly') st = FCS.v5.createHkMonopolyState(pc, opts.hkmRuleMode || 'rounds20');
    else if (gk === 'memorymatch') st = FCS.v5.createMemoryMatchState(pc, opts.memTheme || 'animals', opts.memSize || '4x4');
    else if (FCS.SOLO_GAMES && FCS.SOLO_GAMES.includes(gk)) st = FCS.soloCtrl.createSoloState(gk, opts.variant, opts.seed, opts.isDaily);
    else st = P2.createMinesweeperState();
    if (!st.history) st.history = [];
    if (!st.lastMoveDurationSec) st.lastMoveDurationSec = { p1: null, p2: null };
    applyInitialTurnForMode(st, gk);
    initReplay(st);
    return st;
  }

  function resetCurrentGame() {
    if (FCS.replay.active) exitReplayMode();
    cancelPendingAI(); clearHint(); clearAllAnims(); FCS.fx.clearAll();
    if (P2P.isP2PActiveFor(FCS.currentGame)) {
      FCS.net.send('rematch_req', { game: FCS.currentGame });
      P2P.startSyncedP2PGame(FCS.currentGame, true);
      return;
    }
    const cur = getActiveState(), cfg = getGameMode();
    FCS.soloCtrl.stopAutoComplete();
    FCS.games[FCS.currentGame] = createFreshGameState(FCS.currentGame, {
      size: cur && cur.size,
      variant: cur && cur.variant,
      hkmRuleMode: cur && cur.ruleMode,
      memTheme: cur && cur.themeKey,
      memSize: cur && cur.sizeKey,
      playerCount: MULTIPLAYER_GAMES.includes(FCS.currentGame) ? cfg.playerCount : 2,
      ccRuleMode: cfg.ccRuleMode
    });
    document.getElementById('victoryModal').classList.remove('open');
    updateUI(); resizeCanvas(); scheduleAIIfNeeded();
  }

  function switchGame(gk, fromP2P = false) {
    document.getElementById('lobbyModal').classList.remove('open');
    if (FCS.currentGame === gk) return;
    if (FCS.replay.active) exitReplayMode();
    cancelPendingAI(); clearHint(); clearAllAnims(); FCS.fx.clearAll();
    FCS.currentGame = gk;
    trackGameVisited(gk);
    if (FCS.quest) FCS.quest.notifyEvent('game_visit', { game: gk });
    FCS.audio.setGameTheme(gk);
    document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.game === gk));
    FCS.audio.playSfx('select');
    if (!fromP2P && FCS.net && FCS.net.isActive() && FCS.net.isHost()) {
      P2P.hostSwitchRoomGame(gk);
      return;
    }
    updateUI(); maybeShowOnboardingTip(gk); requestAnimationFrame(resizeCanvas); scheduleAIIfNeeded();
  }

  function performDirectUndo() {
    const st = getActiveState(), gk = FCS.currentGame;
    if (!st || !Array.isArray(st.history) || st.history.length === 0) return;
    const restored = st.history.pop();
    if (restored) {
      const keepReplay = st.replayFrames || [];
      Object.assign(st, restored);
      st.selectedId = null; st.selectedCardId = null; st.selectedReserve = null; st.selectedCell = null;
      st.validMoves = []; st.gameOver = false; st.winner = null;
      st.replayFrames = keepReplay.slice(0, Math.max(1, st.history.length + 1));
    }
    document.getElementById('victoryModal').classList.remove('open');
    startTurnTimer(st); updateUI();
  }

  function performSmartUndo() {
    const st = getActiveState(), gk = FCS.currentGame;
    if (FCS.SOLO_GAMES && FCS.SOLO_GAMES.includes(gk)) {
      if (FCS.soloCtrl.undoSolo(gk, st)) { FCS.audio.playSfx('select'); updateUI(); }
      return;
    }
    if (FCS.replay.active || activeAnim || dropAnim || slAnim || ludoDiceAnim || pendingPromo) return;
    if (P2P.isP2PActiveFor(gk)) { P2P.requestP2PUndo(); return; }
    if (!Array.isArray(st.history) || st.history.length === 0) return;
    cancelPendingAI(); clearHint();
    const anyAI = gameHasAnyAI(st, gk);
    let restored = null;
    if (!anyAI) restored = st.history.pop();
    else {
      while (st.history.length > 0) {
        const cand = st.history.pop(); restored = cand;
        if (!isSlotAI(getTurnSlot(cand, gk), cand, gk)) break;
      }
    }
    if (restored) {
      const keepReplay = st.replayFrames || [];
      Object.assign(st, restored);
      st.selectedId = null; st.selectedCardId = null; st.selectedReserve = null; st.selectedCell = null;
      st.validMoves = []; st.gameOver = false; st.winner = null;
      if (gk === 'lostcities') st.handHidden = false;
      st.replayFrames = keepReplay.slice(0, Math.max(1, st.history.length + 1));
    }
    document.getElementById('victoryModal').classList.remove('open');
    if (st.history.length === 0) { st.timerRunning = false; st.turnStartTs = 0; } else startTurnTimer(st);
    FCS.audio.playSfx('select'); updateUI(); scheduleAIIfNeeded();
  }

  // ==================== 🏠 LOBBY HOME MODAL (v4.1.0: 3 TABS + ⭐ FAVORITES + DAILY) ====================
  let activeLobbyTab = 'solo';

  function renderLobbyModal() {
    const pb = getPartyBoard();
    const totalWins = Object.values(pb.scores || {}).reduce((a, b) => a + (b.wins || 0), 0);
    document.getElementById('lobbyPartyBadge').textContent = pb.enabled ? `🏆 今晚已賽 ${totalWins} 局` : '積分賽已暫停';
    if (FCS.quest) FCS.quest.syncLobbyQuestBadge();

    // Daily Challenge Spotlight
    const daily = FCS.solo.getDailyChallengeInfo();
    const dailyDone = Boolean(FCS.soloCtrl.getDailyLog()[daily.dateKey]);
    const dtEl = document.getElementById('lobbyDailyTitle');
    const dsEl = document.getElementById('lobbyDailySub');
    const dpBtn = document.getElementById('btnLobbyPlayDaily');
    if (dtEl) dtEl.textContent = `📅 ${daily.dateKey} · ${daily.title}`;
    if (dsEl) dsEl.textContent = dailyDone ? `🏆 今日已完成打卡！可再刷更快紀錄` : `離線固定種子 · 完成即解鎖獎盃打卡`;
    if (dpBtn) dpBtn.textContent = dailyDone ? '🏆 再挑戰' : '▶ 立即挑戰';

    // ⭐ Favorites + Recent Quick Strip
    const recentRow = document.getElementById('lobbyRecentRow');
    recentRow.innerHTML = '';
    const favs = (getPrefs().favoriteGames || []).filter(k => GAME_META[k]);
    const recent = (getPrefs().recentGames || []).filter(k => GAME_META[k] && !favs.includes(k));
    const chips = [...favs.map(k => ({ k, isFav: true })), ...recent.map(k => ({ k, isFav: false }))].slice(0, 10);
    chips.forEach(({ k, isFav }) => {
      const m = GAME_META[k], b = document.createElement('button');
      b.type = 'button'; b.className = `lobby-recent-chip ${isFav ? 'fav-chip' : ''}`;
      b.innerHTML = `${isFav ? '<span>⭐</span>' : ''}<span>${m.icon}</span><span>${m.short}</span>`;
      b.addEventListener('click', () => switchGame(k));
      recentRow.appendChild(b);
    });

    // Active Tab highlight
    document.querySelectorAll('#lobbyTabsBar .lobby-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.lobbytab === activeLobbyTab);
    });

    const container = document.getElementById('lobbyCategoriesContainer');
    container.innerHTML = '';
    const tabDef = (FCS.LOBBY_TABS || []).find(t => t.key === activeLobbyTab) || FCS.LOBBY_TABS[0];
    tabDef.sections.forEach(sec => {
      const title = document.createElement('div'); title.className = 'lobby-section-title'; title.textContent = sec.title;
      container.appendChild(title);
      const grid = document.createElement('div'); grid.className = 'lobby-grid';
      sec.keys.forEach(gk => {
        const m = GAME_META[gk]; if (!m) return;
        const card = document.createElement('button');
        card.type = 'button'; card.className = `lobby-card ${gk === FCS.currentGame ? 'current' : ''}`;
        const isM = MULTIPLAYER_GAMES.includes(gk);
        const isP2P = P2P_GAMES.includes(gk);
        const isFav = favs.includes(gk);
        const coverSrc = FCS.getAssetUrl ? FCS.getAssetUrl(`cover_${gk}`) : `assets/cover_${gk}.webp`;
        card.innerHTML = `
          <div class="lobby-card-cover">
            <img class="lobby-card-cover-img" src="${coverSrc}" alt="${m.short}" loading="lazy" decoding="async" />
            <div class="lobby-card-cover-badges">
              <span class="lobby-card-icon-pill">${m.icon}</span>
              <span class="lobby-card-badge ${isP2P ? 'p2p' : (isM ? 'multi' : '')}">${m.players}</span>
            </div>
            <span class="lobby-fav-btn ${isFav ? 'is-fav' : ''}" role="button" title="收藏至最愛">${isFav ? '★' : '☆'}</span>
          </div>
          <div class="lobby-card-body">
            <div class="lobby-card-name">${m.short}${m.isNew ? ' ✨' : ''}</div>
            <div class="lobby-card-desc">${m.desc}</div>
          </div>`;
        const favBtn = card.querySelector('.lobby-fav-btn');
        favBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const added = FCS.toggleFavoriteGame(gk);
          FCS.audio.playSfx('select');
          showToast(added ? `⭐ 已將「${m.short}」加入我的最愛` : `已取消收藏「${m.short}」`);
          renderLobbyModal();
        });
        card.addEventListener('click', () => switchGame(gk));
        grid.appendChild(card);
      });
      container.appendChild(grid);
    });
  }

  // ==================== HUB MODAL (SETTINGS / PARTY SCOREBOARD / 6P PROFILES / BADGES / STATS) ====================
  function renderHubModal(tabName) {
    document.querySelectorAll('.hub-tab').forEach(b => b.classList.toggle('active', b.dataset.hubtab === tabName));
    document.querySelectorAll('.hub-panel').forEach(p => p.classList.toggle('active', p.id === `hubPanel_${tabName}`));

    // Tab 1: Settings
    const pf = getPrefs(), ap = FCS.audio.getPrefs();
    document.querySelectorAll('[data-themeopt]').forEach(b => b.classList.toggle('active', b.dataset.themeopt === pf.theme));
    document.querySelectorAll('[data-turnlimit]').forEach(b => b.classList.toggle('active', Number(b.dataset.turnlimit) === (Number(pf.turnTimeLimitSec) || 0)));
    document.getElementById('sliderMusicVol').value = Math.round(ap.musicVol * 100);
    document.getElementById('sliderSfxVol').value = Math.round(ap.sfxVol * 100);
    document.getElementById('lblMusicVol').textContent = `${Math.round(ap.musicVol * 100)}%`;
    document.getElementById('lblSfxVol').textContent = `${Math.round(ap.sfxVol * 100)}%`;
    const bv = document.getElementById('btnPrefVoice');
    bv.textContent = pf.voiceEnabled ? '已開啟' : '已關閉';
    bv.className = `mini-btn ${pf.voiceEnabled ? 'load' : 'del'}`;
    document.getElementById('btnPrefAnim').textContent = animOn() ? '✨ 動畫已開啟' : '⚡ 動畫已關閉';
    document.getElementById('btnPrefTips').textContent = pf.tipsGlobalOff ? '💬 新手提示已關' : '💬 新手提示已開';
    if (FCS.eyeCare) FCS.eyeCare.syncEyeCareSettingsUI();

    // Tab 2: Party Scoreboard
    const pb = getPartyBoard();
    const bt = document.getElementById('btnToggleParty');
    bt.textContent = pb.enabled ? '計分中' : '已暫停';
    bt.className = `mini-btn ${pb.enabled ? 'load' : 'del'}`;
    const pList = document.getElementById('partyBoardList');
    pList.innerHTML = '';
    const entries = Object.values(pb.scores || {}).sort((a, b) => b.wins - a.wins);
    if (entries.length === 0) {
      pList.innerHTML = '<div style="text-align:center;color:var(--modal-sub);font-size:12.5px;padding:16px 0;">今晚仲未有勝場紀錄，快啲開一局爭奪榜首！</div>';
    } else {
      const medals = ['🥇', '🥈', '🥉'];
      entries.forEach((e, idx) => {
        const row = document.createElement('div'); row.className = `party-row ${idx === 0 ? 'top1' : ''}`;
        row.innerHTML = `<div class="party-left"><span>${medals[idx] || `#${idx + 1}`}</span><span>${e.avatar} ${e.name}</span></div><div class="party-pts">${e.wins} 分</div>`;
        pList.appendChild(row);
      });
    }
    const hBox = document.getElementById('partyHistoryBox');
    hBox.innerHTML = (pb.history || []).map(h => `<div>• [${h.time}] ${h.game} — ${h.winner} 勝出</div>`).join('');

    // Tab 3: 6-Player Profiles
    const prof = getProfiles(), pContainer = document.getElementById('profilesEditorContainer');
    pContainer.innerHTML = '';
    ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].forEach((slot, idx) => {
      if (!prof[slot]) prof[slot] = { name: `玩家${idx + 1}`, avatar: AVATARS[idx % AVATARS.length] };
      const card = document.createElement('div'); card.className = 'pref-card';
      const pl = PT.PARTY_PLAYERS[idx];
      card.innerHTML = `<div class="profile-row"><span class="seat-dot" style="background:${pl.color};"></span><strong style="width:46px;font-size:12px;">${idx + 1}號(${pl.initial})</strong><input id="pName_${slot}" class="profile-input" maxlength="14" value="${prof[slot].name || ''}" placeholder="輸入名字" /></div>`;
      const picker = document.createElement('div'); picker.className = 'avatar-picker';
      AVATARS.forEach(av => {
        const ab = document.createElement('button'); ab.type = 'button';
        ab.className = `avatar-opt ${prof[slot].avatar === av ? 'active' : ''}`; ab.textContent = av;
        ab.addEventListener('click', () => { prof[slot].avatar = av; saveProfiles(); renderHubModal('profile'); updateUI(); FCS.audio.playSfx('select'); });
        picker.appendChild(ab);
      });
      card.appendChild(picker); pContainer.appendChild(card);
      card.querySelector(`#pName_${slot}`).addEventListener('input', (e) => { prof[slot].name = e.target.value.slice(0, 14); saveProfiles(); updateUI(); });
    });

    // Tab 4: Badges
    const unl = getUnlockedBadges(), unlCount = BADGE_DEFS.filter(b => unl[b.id]).length;
    document.getElementById('badgeSummaryText').textContent = `已解鎖 ${unlCount} / ${BADGE_DEFS.length} 個親子成就徽章`;
    const bgGrid = document.getElementById('badgesGrid'); bgGrid.innerHTML = '';
    BADGE_DEFS.forEach(b => {
      const card = document.createElement('div'); card.className = `badge-card ${unl[b.id] ? 'unlocked' : ''}`;
      card.innerHTML = `<div class="badge-icon">${b.icon}</div><div><div class="badge-name">${b.name}</div><div class="badge-desc">${b.desc}</div></div>`;
      bgGrid.appendChild(card);
    });

    // Tab 5: Stats
    const stats = readStats(), sBox = document.getElementById('statsListContainer'); sBox.innerHTML = '';
    ALL_GAME_KEYS.forEach(gk => {
      const s = stats[gk] || { aiWin: 0, aiLoss: 0, aiDraw: 0, p2Games: 0 };
      const row = document.createElement('div'); row.className = 'stats-row';
      row.innerHTML = `<div class="stats-game">${GAME_META[gk].label}</div>
        <div class="stats-nums"><span class="st-chip st-win">勝 ${s.aiWin}</span><span class="st-chip st-loss">負 ${s.aiLoss}</span><span class="st-chip st-draw">和 ${s.aiDraw}</span><span class="st-chip st-p2">多人 ${s.p2Games}</span></div>`;
      sBox.appendChild(row);
    });
  }

  // ==================== SAVE / LOAD MODAL ====================
  function renderSaveList() {
    const list = readSaves(); document.getElementById('saveCountLabel').textContent = `${list.length} 個存檔`;
    const c = document.getElementById('saveListContainer'); c.innerHTML = '';
    if (list.length === 0) { c.innerHTML = '<div style="text-align:center;color:var(--modal-sub);font-size:12.5px;padding:18px 0;">暫時未有存檔，輸入名稱按「儲存」即可隨時續捉！</div>'; return; }
    list.forEach(item => {
      const row = document.createElement('div'); row.className = 'save-item';
      const info = document.createElement('div'); info.className = 'save-item-info';
      const nm = document.createElement('div'); nm.className = 'save-item-name'; nm.textContent = item.name;
      const meta = GAME_META[item.game] ? GAME_META[item.game].label : item.game;
      const mt = document.createElement('div'); mt.className = 'save-item-meta'; mt.textContent = `${meta} · ${item.date} · 第 ${item.moves} 步`;
      info.appendChild(nm); info.appendChild(mt);
      const btns = document.createElement('div'); btns.className = 'save-item-btns';
      const lb = document.createElement('button'); lb.type = 'button'; lb.className = 'mini-btn load'; lb.textContent = '續捉';
      lb.addEventListener('click', () => loadSavedGame(item));
      const db = document.createElement('button'); db.type = 'button'; db.className = 'mini-btn del'; db.textContent = '刪除';
      db.addEventListener('click', () => { writeSaves(readSaves().filter(s => s.id !== item.id)); renderSaveList(); showToast('已刪除存檔'); });
      btns.appendChild(lb); btns.appendChild(db);
      row.appendChild(info); row.appendChild(btns); c.appendChild(row);
    });
  }
  function openSaveModal() {
    if (activeAnim || dropAnim || slAnim || ludoDiceAnim || pendingPromo) { showToast('棋子移動中，請稍候再存檔'); return; }
    if (FCS.replay.active) exitReplayMode();
    const p1 = getProfiles().p1, p1Prefix = (p1 && p1.name && !/^玩家/.test(p1.name)) ? `${p1.name}·` : '';
    document.getElementById('saveNameInput').value = `${p1Prefix}${GAME_META[FCS.currentGame].short} (${formatDateNow().slice(5, 10)})`;
    renderSaveList(); document.getElementById('saveModal').classList.add('open');
  }
  function saveCurrentGame() {
    const st = getActiveState();
    const nm = (document.getElementById('saveNameInput').value || '').trim() || `${GAME_META[FCS.currentGame].label} ${formatDateNow()}`;
    const entry = { id: `save_${Date.now()}`, name: nm, game: FCS.currentGame, date: formatDateNow(), moves: st.history.length, modeCfg: JSON.parse(JSON.stringify(getGameMode())), state: snapshotState(st) };
    const list = readSaves(); list.unshift(entry);
    if (writeSaves(list)) { unlockBadge('saver'); renderSaveList(); showToast(`已存檔：「${nm}」`); }
    else showToast('儲存空間不足，請改用「匯出備份」');
  }
  function loadSavedGame(item) {
    if (!item || !item.state || !(item.game in FCS.games)) return;
    if (FCS.replay.active) exitReplayMode();
    cancelPendingAI(); clearHint(); clearAllAnims(); FCS.fx.clearAll();
    FCS.currentGame = item.game;
    if (item.modeCfg) { Object.assign(getGameMode(item.game), JSON.parse(JSON.stringify(item.modeCfg))); saveGameModes(); }
    const base = createFreshGameState(item.game, { size: item.state.size || 9, playerCount: item.state.playerCount || 2, ccRuleMode: item.state.ruleMode || 'race' });
    Object.assign(base, JSON.parse(JSON.stringify(item.state)));
    base.selectedId = null; base.selectedCardId = null; base.selectedReserve = null; base.selectedCell = null;
    base.validMoves = []; base.history = [];
    base.timerRunning = !base.gameOver; base.turnStartTs = Date.now();
    initReplay(base); FCS.games[item.game] = base;
    FCS.audio.setGameTheme(item.game);
    document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.game === FCS.currentGame));
    document.getElementById('saveModal').classList.remove('open');
    updateUI(); resizeCanvas(); showToast(`已載入：「${item.name}」`);
    if (!base.gameOver) scheduleAIIfNeeded();
  }

  // ==================== RULES MODAL (ALL 15 GAMES) ====================
  function openRulesModal() {
    const t = document.getElementById('rulesTitle'), l = document.getElementById('rulesList');
    const map = {
      jungle: ['📖 鬥獸棋正統規則', `<li><strong>1. 大小次序：</strong>象(8)&gt;獅(7)&gt;虎(6)&gt;豹(5)&gt;狼(4)&gt;狗(3)&gt;貓(2)&gt;鼠(1)，同級互食。</li><li><strong style="color:#dc2626;">2. 鼠食象：</strong>老鼠可食大象，大象唔食得老鼠。</li><li><strong style="color:#2563eb;">3. 落水與跳河：</strong>只有老鼠可落河；獅虎可跳過無鼠阻擋嘅河道。</li><li><strong style="color:#7c3aed;">4. 陷阱與獸穴：</strong>敵棋踩陷阱戰力變 0；攻入對方獸穴即勝！</li>`],
      xiangqi: ['📖 中國象棋規則', `<li><strong>1. 行法：</strong>車直走、炮隔山打牛、馬走日（蹩馬腳）、象飛田（塞象眼唔過河）、士斜走、將帥九宮內行一格。</li><li><strong>2. 勝負：</strong>將帥不可照面，絕殺將死對方主帥即勝！</li>`],
      banqi: ['📖 盲棋（暗棋）規則', `<li><strong>1. 隨機蓋棋：</strong>32 隻象棋覆蓋喺 4×8 棋盤，第一步翻開嘅顏色歸先手玩家。</li><li><strong>2. 大小：</strong>帥/將&gt;仕/士&gt;相/象&gt;俥/車&gt;傌/馬&gt;炮/砲&gt;兵/卒；<strong>兵卒可食帥將</strong>；炮隔任何 1 棋可食任何明敵棋。</li>`],
      chess: ['📖 國際象棋規則', `<li><strong>1. 完整規則：</strong>支援王車易位、吃過路兵、子力不足自動和局。</li><li><strong>2. 自選升變：</strong>小兵到達底線可自選升變皇后、城堡、主教或騎士！</li>`],
      go: ['📖 圍棋規則', `<li><strong>1. 黑先白後：</strong>可切換 9／13／19 路，包圍無氣即提子，禁自殺與打劫即時回提。</li><li><strong>2. 終局點目：</strong>雙方連續按「虛手 (Pass)」自動點目分勝負！</li>`],
      othello: ['📖 黑白棋（Reversi）規則', `<li><strong>1. 夾擊翻轉：</strong>夾住敵棋全部翻轉，無步自動過，終局棋子多者勝！</li>`],
      gomoku: ['📖 五子棋（15×15）規則', `<li><strong>1. 連成五子：</strong>橫、直或斜向率先連成 5 隻同色棋即勝！</li>`],
      connect4: ['📖 四子棋（Connect 4）規則', `<li><strong>1. 重力落棋：</strong>點擊第 1–7 行投入棋子，率先橫、直或斜連成 4 隻即勝！</li>`],
      lostcities: ['📖 失落的城市（Lost Cities）正統規則', `<li><strong>1. 五大實景探險：</strong>埃及沙漠、亞特蘭蒂斯、喜馬拉雅、瑪雅雨林、古代火山。每色 3 張🤝加倍卡＋數字 2–10。</li><li><strong>2. 每回合：</strong>① 投入探險列（嚴格遞增、🤝放最先）或棄牌；② 由牌庫或棄牌堆抽 1 張（不可即刻抽返剛棄之牌）。</li><li><strong>3. 計分：</strong>開列 -20 分 ＋ 數字總和 × (1＋🤝張數)；滿 8 張再加 +20 分！</li>`],
      dotsboxes: ['📖 點格棋（2–5人 ＋ 混搭 AI）規則', `<li><strong>1. 輪流連線：</strong>點擊相鄰兩點虛線連線，連上第 4 條邊圍成格仔即得分並再賞一步！</li><li><strong>2. 動態大棋盤：</strong>支援 2–5 人自由混搭真人／Lv.1–5 AI；4人為 6×6 點（25格）、5人為 7×7 點（36格）！</li>`],
      checkers: ['📖 西洋跳棋（Checkers）規則', `<li><strong>1. 斜行與強制跳食：</strong>向前斜走 1 格，有得跳食必須食（支援連跳！）；到底線變身 👑 王棋前後通殺。</li>`],
      chinesecheckers: ['📖 波子棋／中國跳棋（2–6人 · 雙模式）規則', `<li><strong>1. 🏁 經典競速模式：</strong>2–6 人對稱佔據星角，移鄰格或隔粒連環飛跳，全部 6 粒波子率先進駐對面星角即勝！</li><li><strong style="color:#dc2626;">2. 💥 經典食棋模式：</strong>跳過任何相鄰波子到後方空位即可<strong>食走該波子並 +1 分</strong>！同一粒波子若落點仲有得跳食，可繼續<strong>連食 ×2 / ×3 / ×4</strong>！全場再無合法跳食即結算，食最多分者勝！</li><li><strong>3. 2–6 人自由混搭：</strong>每個座位可獨立設定真人或電腦 Lv.1–Lv.5！</li>`],
      gobblet: ['📖 大食細井字棋（2–3人）規則', `<li><strong>1. 大食細與搬棋：</strong>每人有 大×2、中×2、細×2 棋，大棋可直接「冚食」細棋，亦可搬走場上己棋。</li><li><strong>2. 勝負：</strong>率先橫、直或斜連成 3 隻自己棋即勝（搬棋露出對手三連線會令對手勝出！）。</li>`],
      snakesladders: ['📖 奇幻蛇梯大冒險（2–5人 ＋ 混搭 AI）規則', `<li><strong>1. 擲骰衝線：</strong>按「🎲 擲骰子」前進，🪜 爬梯飛升捷徑、🐍 踩蛇滑落，擲 6 賞多擲一次，先到 36 格奪冠！</li>`],
      ludo: ['📖 迷你親子飛行棋（2–4人 · 快節奏版）規則', `<li><strong>1. 起飛與雙機賽：</strong>每人 2 隻飛機，擲出 <strong>5 或 6 點</strong>可由基地起飛（擲 6 賞多擲一次）。</li><li><strong style="color:#2563eb;">2. ✈️ 同色飛躍：</strong>停喺自己顏色嘅外圈格會自動加速飛躍 +4 格！</li><li><strong style="color:#dc2626;">3. 💥 撞機返基地：</strong>停喺敵機同一格會直接將對方撞返基地！雙機率先飛入中央 🏆 終點即勝！</li>`],
      battleship: ['📖 經典海戰棋（Battleship · 支援雙機聯機）規則', `<li><strong>1. 秘密佈艦：</strong>雙方各自隱藏 5 艘軍艦（5/4/3/3/2 格）於下方海域，可點選移位、🔄 旋轉或 🎲 隨機佈艦後按「✅ 準備就緒」。</li><li><strong style="color:#0284c7;">2. 雷達開砲：</strong>點擊上方敵方雷達坐標（A–J / 1–10）開火！命中冒出火光 💥、落空激起水花 💧，整艘擊沉會揭曉船身！</li><li><strong style="color:#059669;">3. 雙機防偷睇：</strong>按「📡 雙機聯機」掃 QR Code 即可各自喺自己手機開打，對方永遠睇唔到我方艦隊位置！</li>`],
      guesswho: ['📖 猜猜我是誰（Guess Who? · 24 位手繪角色）規則', `<li><strong>1. 各自抽角色：</strong>開局系統會為雙方各抽 1 位秘密角色（顯示喺頂部，對方睇唔到）。</li><li><strong style="color:#d97706;">2. 快捷是非題：</strong>點擊上方快捷題目（例如眼鏡、帽、髮色、留鬚）發問，再手動點擊人物卡反低排除！</li><li><strong style="color:#dc2626;">3. 🎯 終極指認：</strong>鎖定心水後按「終極指認」點該角色！估中即贏，估錯對方直接勝出！</li>`],
      junqi: ['📖 迷你陸戰軍棋（6×8 暗棋排陣）規則', `<li><strong>1. 秘密排陣：</strong>己方 12 隻兵種（司令>軍長>師>旅>團>營>連>工兵＋炸彈＋地雷×2＋軍旗）可點兩子對調或隨機排陣；敵方只見暗棋「軍」。</li><li><strong style="color:#15803d;">2. 特殊兵種：</strong>🔧 <strong>工兵</strong>可直衝 2 格兼掃地雷；💣 <strong>炸彈</strong>碰任何棋同歸於盡；<strong>行營</strong>內受保護不可被攻擊。</li><li><strong style="color:#dc2626;">3. 勝負：</strong>率先攻陷對方大本營 🚩 <strong>軍旗</strong>即大獲全勝！</li>`],
      mastermind: ['📖 密碼破譯大師（Mastermind 雙人互考）規則', `<li><strong>1. 設定密碼：</strong>雙方先用 6 色珠各自秘密設定 4 粒密碼，按「✅ 鎖定密碼」開戰。</li><li><strong style="color:#0284c7;">2. 黑白釘線索：</strong>每輪猜測 4 粒顏色珠，系統自動回傳 <strong>⚫ 黑釘（顏色＋位置全對）</strong>與 <strong>⚪ 白釘（顏色對但位置錯）</strong>。</li><li><strong style="color:#15803d;">3. 勝負：</strong>10 回合內率先破譯出 4 粒 ⚫ 黑釘者奪冠！</li>`],
      uno: ['📖 彩虹接龍牌（簡易 UNO 親子版 · 2–5人）規則', `<li><strong>1. 出牌規則：</strong>打出與棄牌堆頂部<strong>同顏色、同數字或同功能</strong>嘅牌，或隨時出 🌈 萬能變色／+4 牌！無牌可出請按牌庫抽 1 張。</li><li><strong style="color:#dc2626;">2. 功能牌特效：</strong><strong>+2</strong> 下家罰抽 2 張、<strong>🚫 跳過</strong>下家、<strong>🔄 反轉</strong>順序、<strong>🌈 變色／+4</strong> 指定下個顏色！</li><li><strong style="color:#d97706;">3. UNO 勝利：</strong>剩最後 1 張牌自動高呼 UNO！率先出清手牌者奪冠，支援 2–5 部機掃 QR 聯機各自保密手牌！</li>`],
      quickdraw: ['📖 你畫我估（Quick Draw · 125+ 港式詞庫）規則', `<li><strong>1. 離線 125+ 港式題庫：</strong>涵蓋動物、港式美食（菠蘿油／蛋撻／雞蛋仔等）、交通工具、日常用品與自然景觀。</li><li><strong style="color:#0284c7;">2. 即時筆畫串流：</strong>畫家喺畫布用 8 色畫筆作畫，所有連線手機即時見到筆畫！</li><li><strong style="color:#16a34a;">3. 小朋友友善 4 選 1 搶答：</strong>估畫玩家可點 4 選 1 快捷按鈕或輸入答案搶答，估中 +20 分、畫家 +10 分！</li>`],
      minesweeper: ['📖 掃雷大對決（Minesweeper Versus 9×9）規則', `<li><strong>1. 輪流掘寶：</strong>雙方輪流點擊 9×9 雷區方格；掘出安全格即 <strong>+1 分</strong>（空白區連鎖展開全部計分！），並顯示周圍地雷數字。</li><li><strong style="color:#dc2626;">2. 插旗與踩雷：</strong>可切換 🚩 插旗模式做記號（唔扣回合）；踩中地雷會爆炸並扣 3 分換手！</li><li><strong style="color:#0284c7;">3. 勝負：</strong>全部安全格掘完或所有地雷引爆時，高分者勝出！</li>`],
      hkmonopoly: ['📖 香港地產小富翁（20格香港地標）規則', `<li><strong>1. 20 格香港地標：</strong>由起點出發（經過領 HK$2,000），遊走旺角、尖沙咀、沙田、馬鞍山、西貢、海洋公園、銅鑼灣、赤柱、迪士尼、中環、香港機場、太平山頂！</li><li><strong style="color:#0284c7;">2. 買地起樓與港鐵快線：</strong>無人地皮可買入，返到自己地皮可升級起最多 <strong>3 層立體小樓</strong>收高租；踩中 🚇 港鐵快線即時過海傳送！</li><li><strong style="color:#d97706;">3. 雙勝利模式：</strong>可選「🏆 20 回合限時總資產最高（快節奏親子首選）」或「💥 破產淘汰賽」！</li>`],
      nonogram: ['📖 數織繪圖（Nonogram / Picross）規則', `<li><strong>1. 數字線索：</strong>每行／每列嘅數字代表該行連續需要填色嘅方格長度（多組數字間至少隔 1 格空白）。</li><li><strong style="color:#0284c7;">2. 手機順滑操作：</strong>一鍵切換「⬛ 填色／❌ 標叉」，支援滑動連填；達成嘅行列數字自動變灰！</li><li><strong style="color:#16a34a;">3. 彩繪揭曉：</strong>解開整幅圖後自動變身全彩像素插畫慶祝！</li>`],
      pegsolitaire: ['📖 孔明棋／獨立鑽石（33格英式十字）規則', `<li><strong>1. 跳吃規則：</strong>點選任何寶石，水平或垂直跳過相鄰 1 粒寶石落入後方空位，即可將被跳過嘅寶石食走。</li><li><strong style="color:#d97706;">2. 終局評級：</strong>再無合法步法時結算——最後剩 1 粒且居正中為「<strong>👑 傳奇宗師</strong>」、剩 1 粒任意位為「🏆 鑽石大師」！</li>`],
      memorymatch: ['📖 親子記憶翻牌對決（4大主題）規則', `<li><strong>1. 翻牌配對：</strong>輪流翻開兩張卡，相同圖案即得分並可繼續連翻，觸發 <strong>🔥 Combo 連配加分</strong>！</li><li><strong style="color:#0284c7;">2. 多元玩法：</strong>內置可愛動物、香港點心、交通工具、太空探險 4 套卡組，支援 1P 計時／2–4P／AI／QR 聯機！</li>`]
    };
    const [title, html] = map[FCS.currentGame] || ['📖 遊戲規則', '<li>請按照畫面提示操作，祝你玩得開心！</li>']; t.textContent = title; l.innerHTML = html;
    document.getElementById('rulesModal').classList.add('open');
  }

  function setBoardZoom(on) {
    FCS.boardZoomMode = on;
    document.getElementById('appShell').classList.toggle('zoom-pure', on);
    ['topBar', 'p1Panel', 'p2Panel', 'statusHint', 'gameNav'].forEach(id => document.getElementById(id).classList.toggle('hidden', on));
    document.getElementById('btnExitZoomFloat').classList.toggle('visible', on);
    if (on) document.getElementById('tipBubble').classList.add('hidden');
    FCS.audio.playSfx('select'); updateUI(); requestAnimationFrame(resizeCanvas);
  }

  // ==================== MULTI-SEAT MODE MODAL ====================
  let draftModeCfg = null;

  function openModeModal() {
    draftModeCfg = JSON.parse(JSON.stringify(getGameMode()));
    syncModeModalUI();
    document.getElementById('modeModal').classList.add('open');
  }

  function syncModeModalUI() {
    const gk = FCS.currentGame, isMulti = MULTIPLAYER_GAMES.includes(gk);
    document.querySelectorAll('[data-turnlimit]').forEach(b => b.classList.toggle('active', Number(b.dataset.turnlimit) === (Number(getPrefs().turnTimeLimitSec) || 0)));
    document.getElementById('classicModeSection').classList.toggle('hidden', isMulti);
    document.getElementById('multiSeatSection').classList.toggle('hidden', !isMulti);
    document.getElementById('modeModalTitle').textContent = isMulti ? `👥 ${GAME_META[gk].short} · 多人與電腦座位設定` : '🤖 對戰模式與電腦難度';

    if (!isMulti) {
      if (P2P.isHiddenGame(gk)) draftModeCfg.mode = 'ai';
      document.querySelectorAll('[data-modeopt]').forEach(b => b.classList.toggle('active', b.dataset.modeopt === draftModeCfg.mode));
      document.querySelectorAll('[data-firstopt]').forEach(b => b.classList.toggle('active', b.dataset.firstopt === draftModeCfg.firstMover));
      document.querySelectorAll('[data-ailevel]').forEach(b => b.classList.toggle('active', Number(b.dataset.ailevel) === draftModeCfg.aiLevel));
      document.getElementById('aiOptionsWrap').classList.toggle('disabled', draftModeCfg.mode !== 'ai');
      return;
    }

    // Chinese Checkers Race / Capture Toggle inside Modal
    document.getElementById('ccRuleModeRow').classList.toggle('hidden', gk !== 'chinesecheckers');
    if (gk === 'chinesecheckers') {
      document.querySelectorAll('[data-ccmodeopt]').forEach(b => b.classList.toggle('active', b.dataset.ccmodeopt === (draftModeCfg.ccRuleMode || 'race')));
    }

    // Player Count Pills (2..max)
    const lim = MULTIPLAYER_LIMITS[gk], pillsBox = document.getElementById('seatCountPills');
    pillsBox.innerHTML = '';
    for (let cnt = lim.min; cnt <= lim.max; cnt++) {
      const b = document.createElement('button'); b.type = 'button';
      b.className = `count-pill ${draftModeCfg.playerCount === cnt ? 'active' : ''}`;
      b.textContent = `${cnt} 人`;
      b.addEventListener('click', () => { draftModeCfg.playerCount = cnt; syncModeModalUI(); FCS.audio.playSfx('select'); });
      pillsBox.appendChild(b);
    }

    // Per-Seat Rows (Human / AI + Independent Lv.1–Lv.5!)
    const seatBox = document.getElementById('seatConfigList'), prof = getProfiles();
    seatBox.innerHTML = '';
    for (let i = 0; i < draftModeCfg.playerCount; i++) {
      if (!draftModeCfg.seats[i]) draftModeCfg.seats[i] = { type: 'human', aiLevel: 2 };
      const seat = draftModeCfg.seats[i], pl = PT.PARTY_PLAYERS[i], slot = `p${i + 1}`;
      const pName = (prof[slot] && prof[slot].name && !/^玩家/.test(prof[slot].name)) ? prof[slot].name : pl.name;

      const row = document.createElement('div'); row.className = 'seat-row';
      const idDiv = document.createElement('div'); idDiv.className = 'seat-id';
      idDiv.innerHTML = `<span class="seat-dot" style="background:${pl.color};"></span><span>${i + 1}號 ${pName}</span>`;

      const ctrl = document.createElement('div'); ctrl.className = 'seat-controls';
      const tog = document.createElement('button'); tog.type = 'button';
      tog.className = `seat-toggle ${seat.type === 'ai' ? 'is-ai' : ''}`;
      tog.textContent = seat.type === 'ai' ? '🤖 電腦' : '👤 真人';
      tog.addEventListener('click', () => {
        seat.type = seat.type === 'ai' ? 'human' : 'ai';
        syncModeModalUI(); FCS.audio.playSfx('select');
      });
      ctrl.appendChild(tog);

      if (seat.type === 'ai') {
        const sel = document.createElement('select'); sel.className = 'seat-lv';
        for (let lv = 1; lv <= 5; lv++) {
          const opt = document.createElement('option'); opt.value = String(lv);
          opt.textContent = `Lv.${lv} ${AI_LEVELS[lv].short}`;
          if (seat.aiLevel === lv) opt.selected = true;
          sel.appendChild(opt);
        }
        sel.addEventListener('change', (e) => { seat.aiLevel = Number(e.target.value); });
        ctrl.appendChild(sel);
      }

      row.appendChild(idDiv); row.appendChild(ctrl); seatBox.appendChild(row);
    }
  }

  // ==================== WIRE ALL EVENTS ====================
  function bindEvents() {
    document.querySelectorAll('.nav-item').forEach(btn => btn.addEventListener('click', () => switchGame(btn.dataset.game)));

    // 🏠 Lobby Modal
    document.getElementById('btnLobby').addEventListener('click', () => { renderLobbyModal(); document.getElementById('lobbyModal').classList.add('open'); FCS.audio.playSfx('select'); });
    document.getElementById('btnCloseLobby').addEventListener('click', () => document.getElementById('lobbyModal').classList.remove('open'));
    document.getElementById('lobbyModal').addEventListener('click', (e) => { if (e.target.id === 'lobbyModal') e.target.classList.remove('open'); });
    document.getElementById('btnLobbyScoreboard').addEventListener('click', () => {
      document.getElementById('lobbyModal').classList.remove('open'); renderHubModal('party'); document.getElementById('hubModal').classList.add('open');
    });
    document.getElementById('btnLobbyProfiles').addEventListener('click', () => {
      document.getElementById('lobbyModal').classList.remove('open'); renderHubModal('profile'); document.getElementById('hubModal').classList.add('open');
    });
    document.querySelectorAll('#lobbyTabsBar .lobby-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        activeLobbyTab = btn.dataset.lobbytab;
        FCS.audio.playSfx('select');
        renderLobbyModal();
      });
    });

    FCS.launchSoloSeed = function (gk, variant, seed, isDaily = false) {
      document.getElementById('lobbyModal').classList.remove('open');
      FCS.soloCtrl.stopAutoComplete();
      FCS.games[gk] = FCS.soloCtrl.createSoloState(gk, variant, seed, isDaily);
      FCS.currentGame = gk;
      trackGameVisited(gk);
      document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.game === gk));
      updateUI(); requestAnimationFrame(resizeCanvas);
      showToast(isDaily ? `📅 每日挑戰開始！` : `📡 已載入同題種子 #${seed}！`);
    };

    const launchTodayDaily = (info) => FCS.launchSoloSeed(info.game, info.variant, info.seed, true);
    document.getElementById('btnLobbyDaily').addEventListener('click', () => {
      document.getElementById('lobbyModal').classList.remove('open');
      FCS.soloCtrl.openDailyCalendarModal(launchTodayDaily);
    });
    document.getElementById('btnLobbyPlayDaily').addEventListener('click', () => launchTodayDaily(FCS.solo.getDailyChallengeInfo()));
    document.getElementById('btnCloseDaily').addEventListener('click', () => document.getElementById('dailyModal').classList.add('hidden'));
    document.getElementById('btnCloseSeedRace').addEventListener('click', () => document.getElementById('seedRaceModal').classList.add('hidden'));
    document.getElementById('btnTopP2P').addEventListener('click', (e) => {
      if (FCS.SOLO_GAMES && FCS.SOLO_GAMES.includes(FCS.currentGame)) {
        e.stopImmediatePropagation();
        FCS.soloCtrl.openSeedRaceModal(FCS.currentGame, getActiveState());
      }
    }, true);

    // Go size & Pass
    document.querySelectorAll('[data-gosize]').forEach(btn => btn.addEventListener('click', () => {
      const sz = Number(btn.dataset.gosize); if (FCS.games.go && FCS.games.go.size === sz) return;
      cancelPendingAI(); clearHint(); clearAllAnims();
      FCS.games.go = createFreshGameState('go', { size: sz });
      FCS.audio.playSfx('select'); updateUI(); resizeCanvas(); showToast(`已切換至 ${sz}×${sz} 圍棋盤`); scheduleAIIfNeeded();
    }));
    document.getElementById('btnGoPass').addEventListener('click', executeGoPass);

    // Chess 3D / Flat & Promotion
    document.querySelectorAll('[data-chessstyle]').forEach(btn => btn.addEventListener('click', () => {
      getPrefs().chessPieceStyle = btn.dataset.chessstyle; savePrefs(); FCS.audio.playSfx('select'); updateUI();
      showToast(btn.dataset.chessstyle === '3d' ? '已切換為立體國際象棋' : '已切換為平面國際象棋');
    }));
    document.querySelectorAll('[data-promo]').forEach(btn => btn.addEventListener('click', () => {
      if (!pendingPromo) return;
      const { st, piece } = pendingPromo; pendingPromo = null; piece.type = btn.dataset.promo;
      document.getElementById('promoModal').classList.remove('open');
      const pt = cellCenter(piece.c, piece.r), names = { Q: '皇后', R: '城堡', B: '主教', N: '騎士' };
      FCS.audio.playSfx('capture'); FCS.fx.spawnFloatingText(pt.x, pt.y - cellSize * 0.42, `升變${names[piece.type]}！`, '#7e22ce');
      FCS.audio.speakCantonese(`升變${names[piece.type]}！`);
      unlockBadge('chess_promote'); finishChessTurnAfterMove(st, piece);
    }));

    // Lost Cities subbar
    document.getElementById('btnLcPlay').addEventListener('click', () => { const st = FCS.games.lostcities; if (st && st.selectedCardId !== null) executeLcPlayOrDiscard(st.selectedCardId, 'play'); });
    document.getElementById('btnLcDiscard').addEventListener('click', () => { const st = FCS.games.lostcities; if (st && st.selectedCardId !== null) executeLcPlayOrDiscard(st.selectedCardId, 'discard'); });
    document.getElementById('btnLcDrawDeck').addEventListener('click', () => executeLcDraw('deck'));
    document.getElementById('btnLcReveal').addEventListener('click', () => { if (FCS.games.lostcities) { FCS.games.lostcities.handHidden = false; FCS.audio.playSfx('select'); updateUI(); } });

    // Chinese Checkers Subbar (Race vs Capture + Seats + End Chain)
    document.querySelectorAll('[data-ccmode]').forEach(btn => btn.addEventListener('click', () => {
      const mode = btn.dataset.ccmode, cfg = getGameMode('chinesecheckers');
      if (FCS.games.chinesecheckers && FCS.games.chinesecheckers.ruleMode === mode) return;
      cfg.ccRuleMode = mode; saveGameModes();
      cancelPendingAI(); clearHint(); clearAllAnims();
      FCS.games.chinesecheckers = createFreshGameState('chinesecheckers', { playerCount: cfg.playerCount, ccRuleMode: mode });
      FCS.audio.playSfx('select'); updateUI(); resizeCanvas();
      showToast(mode === 'capture' ? '💥 已切換至波子棋「經典食棋模式」（跳食得分＋連食！）' : '🏁 已切換至波子棋「經典競速模式」');
      scheduleAIIfNeeded();
    }));
    document.getElementById('btnCcSeats').addEventListener('click', openModeModal);
    document.getElementById('btnCcEndChain').addEventListener('click', () => {
      const st = FCS.games.chinesecheckers;
      if (st && st.ruleMode === 'capture' && st.mustChainPieceId !== null) finishCCCaptureTurn(st);
    });

    // Multiplayer Seats & Dice Roll button
    document.getElementById('btnPartySeats').addEventListener('click', openModeModal);
    document.getElementById('btnSlRoll').addEventListener('click', () => {
      if (FCS.currentGame === 'ludo') executeLudoRoll();
      else executeSnakesLaddersRoll();
    });

    // 🔄 Fold 7 Tabletop Mode & P2 Rotated Quick Actions
    const btnTabletop = document.getElementById('btnTabletop');
    if (btnTabletop) btnTabletop.addEventListener('click', () => { FCS.tabletop.toggleTabletopMode(); updateUI(); });
    const btnP2Undo = document.getElementById('btnP2Undo');
    if (btnP2Undo) btnP2Undo.addEventListener('click', performSmartUndo);
    const btnP2Hint = document.getElementById('btnP2Hint');
    if (btnP2Hint) btnP2Hint.addEventListener('click', () => document.getElementById('btnHint').click());
    const btnP2Dice = document.getElementById('btnP2Dice');
    if (btnP2Dice) btnP2Dice.addEventListener('click', () => {
      if (FCS.currentGame === 'hkmonopoly') executeHkmRoll();
      else if (FCS.currentGame === 'ludo') executeLudoRoll();
      else if (FCS.currentGame === 'snakesladders') executeSnakesLaddersRoll();
    });

    // 🏙️ HK Monopoly Subbar
    const btnHkmRoll = document.getElementById('btnHkmRoll');
    if (btnHkmRoll) btnHkmRoll.addEventListener('click', executeHkmRoll);
    const btnHkmBuy = document.getElementById('btnHkmBuy');
    if (btnHkmBuy) btnHkmBuy.addEventListener('click', () => executeHkmDecision(true));
    const btnHkmSkip = document.getElementById('btnHkmSkip');
    if (btnHkmSkip) btnHkmSkip.addEventListener('click', () => executeHkmDecision(false));
    const btnHkmRuleMode = document.getElementById('btnHkmRuleMode');
    if (btnHkmRuleMode) btnHkmRuleMode.addEventListener('click', () => {
      const cur = FCS.games.hkmonopoly;
      const nextMode = (cur && cur.ruleMode === 'rounds20') ? 'bankrupt' : 'rounds20';
      FCS.games.hkmonopoly = createFreshGameState('hkmonopoly', { playerCount: getGameMode('hkmonopoly').playerCount, hkmRuleMode: nextMode });
      FCS.audio.playSfx('select'); updateUI(); resizeCanvas();
      showToast(nextMode === 'rounds20' ? '🏆 已切換至「20 回合總資產最高」模式' : '💥 已切換至「破產淘汰賽」模式');
    });
    const btnHkmSeats = document.getElementById('btnHkmSeats');
    if (btnHkmSeats) btnHkmSeats.addEventListener('click', openModeModal);

    // 🃏 Memory Match Subbar
    const selMemTheme = document.getElementById('selMemTheme');
    if (selMemTheme) selMemTheme.addEventListener('change', (e) => {
      const cur = FCS.games.memorymatch;
      FCS.games.memorymatch = createFreshGameState('memorymatch', { playerCount: getGameMode('memorymatch').playerCount, memTheme: e.target.value, memSize: (cur && cur.sizeKey) || '4x4' });
      FCS.audio.playSfx('select'); updateUI(); resizeCanvas();
    });
    document.querySelectorAll('[data-memsize]').forEach(b => b.addEventListener('click', () => {
      const cur = FCS.games.memorymatch;
      FCS.games.memorymatch = createFreshGameState('memorymatch', { playerCount: getGameMode('memorymatch').playerCount, memTheme: (cur && cur.themeKey) || 'animals', memSize: b.dataset.memsize });
      FCS.audio.playSfx('select'); updateUI(); resizeCanvas();
    }));
    const btnMemSeats = document.getElementById('btnMemSeats');
    if (btnMemSeats) btnMemSeats.addEventListener('click', openModeModal);

    // 👀 Eye-Care Settings & Modal
    document.querySelectorAll('[data-eyecare]').forEach(b => b.addEventListener('click', () => FCS.eyeCare.setEyeLimitMinutes(Number(b.dataset.eyecare))));
    const btnEyeExtend = document.getElementById('btnEyeCareExtend');
    if (btnEyeExtend) btnEyeExtend.addEventListener('click', () => FCS.eyeCare.openParentMathGate());
    const btnEyeVerify = document.getElementById('btnEyeCareVerify');
    if (btnEyeVerify) btnEyeVerify.addEventListener('click', () => FCS.eyeCare.verifyParentMathUnlock());
    const btnEyeRest = document.getElementById('btnEyeCareRest');
    if (btnEyeRest) btnEyeRest.addEventListener('click', () => FCS.eyeCare.acceptEyeCareRest());

    // 🌟 Weekly Family Quest & Wardrobe Modal
    const btnLobbyQuest = document.getElementById('btnLobbyQuest');
    if (btnLobbyQuest) btnLobbyQuest.addEventListener('click', () => {
      document.getElementById('lobbyModal').classList.remove('open');
      FCS.quest.renderQuestModal('quests');
      document.getElementById('questModal').classList.add('open');
      FCS.audio.playSfx('select');
    });
    const btnCloseQuest = document.getElementById('btnCloseQuest');
    if (btnCloseQuest) btnCloseQuest.addEventListener('click', () => { document.getElementById('questModal').classList.remove('open'); updateUI(); });
    const questModal = document.getElementById('questModal');
    if (questModal) questModal.addEventListener('click', (e) => { if (e.target.id === 'questModal') { questModal.classList.remove('open'); updateUI(); } });
    document.querySelectorAll('[data-questtab]').forEach(b => b.addEventListener('click', () => {
      FCS.quest.renderQuestModal(b.dataset.questtab);
      FCS.audio.playSfx('select');
    }));

    // Top bar actions
    document.getElementById('btnHint').addEventListener('click', () => {
      const st = getActiveState(), gk = FCS.currentGame;
      if (FCS.SOLO_GAMES && FCS.SOLO_GAMES.includes(gk)) {
        FCS.audio.unlock(); FCS.audio.playSfx('select');
        const h = FCS.soloCtrl.hintSolo(gk, st);
        if (!h) { showToast('目前暫無建議步法'); return; }
        FCS.hintMove = Object.assign({ game: gk, ts: performance.now() }, h);
        showToast(h.reason);
        return;
      }
      if (!st || st.gameOver || FCS.replay.active || activeAnim || dropAnim || slAnim || ludoDiceAnim || FCS.aiThinking || isAITurn(st)) return;
      if (gk === 'lostcities' && st.handHidden) return;
      FCS.audio.unlock(); FCS.audio.playSfx('select');
      const best = computeBestMoveForCurrentGame(5);
      if (!best) { showToast('目前暫無建議步法'); return; }
      if (best.pass || best.slRoll || best.ludoRoll || best.hkmRoll || best.hkmBuy || best.hkmSkip) { showToast(`💡 ${best.reason}`); return; }
      FCS.hintMove = Object.assign({ game: gk, ts: performance.now() }, best);
      showToast(`💡 建議：${best.reason}`);
    });
    document.getElementById('btnUndo').addEventListener('click', performSmartUndo);
    document.getElementById('btnSaveLoad').addEventListener('click', openSaveModal);
    document.getElementById('btnCloseSave').addEventListener('click', () => document.getElementById('saveModal').classList.remove('open'));
    document.getElementById('saveModal').addEventListener('click', (e) => { if (e.target.id === 'saveModal') e.target.classList.remove('open'); });
    document.getElementById('btnDoSave').addEventListener('click', saveCurrentGame);
    document.getElementById('btnExportSaves').addEventListener('click', () => {
      const payload = {
        version: '5.0.0',
        exportedAt: formatDateNow(),
        saves: readSaves(),
        quest: FCS.quest ? FCS.quest.exportQuestBackup() : null,
        prefs: getPrefs()
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = `family_chess_backup_v5_${formatDateNow().slice(0, 10)}.json`;
      a.click(); URL.revokeObjectURL(url); showToast('已匯出完整備份（含存檔、每週任務星星與獎勵衣櫃 .json）');
    });
    document.getElementById('btnImportSaves').addEventListener('click', () => document.getElementById('importFileInput').click());
    document.getElementById('importFileInput').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0]; if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          const impSaves = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.saves) ? parsed.saves : null);
          if (!impSaves) throw new Error();
          const merged = [...impSaves, ...readSaves()].filter((v, i, arr) => arr.findIndex(x => x.id === v.id) === i);
          writeSaves(merged);
          if (!Array.isArray(parsed) && parsed.quest && FCS.quest) FCS.quest.importQuestBackup(parsed.quest);
          renderSaveList(); updateUI();
          showToast(`成功匯入 ${impSaves.length} 個存檔${parsed.quest ? '及每週任務／衣櫃獎勵' : ''}！`);
        } catch (_) { showToast('備份格式唔啱，匯入失敗'); }
      };
      reader.readAsText(file); e.target.value = '';
    });

    document.getElementById('btnMusic').addEventListener('click', () => {
      const on = !FCS.audio.getPrefs().musicEnabled; FCS.audio.setMusicEnabled(on); syncAudioButtons();
      showToast(on ? '🎵 已開啟柔和背景音樂' : '🔇 已關閉背景音樂');
    });
    document.getElementById('btnSound').addEventListener('click', () => {
      const on = !FCS.audio.getPrefs().sfxEnabled; FCS.audio.setSfxEnabled(on); syncAudioButtons();
      if (on) FCS.audio.playSfx('select'); showToast(on ? '🔊 已開啟遊戲音效' : '🔕 已靜音音效');
    });

    // Hub Modal
    document.getElementById('btnHub').addEventListener('click', () => { renderHubModal('settings'); document.getElementById('hubModal').classList.add('open'); });
    document.getElementById('btnCloseHub').addEventListener('click', () => document.getElementById('hubModal').classList.remove('open'));
    document.getElementById('hubModal').addEventListener('click', (e) => { if (e.target.id === 'hubModal') e.target.classList.remove('open'); });
    document.querySelectorAll('.hub-tab').forEach(b => b.addEventListener('click', () => { renderHubModal(b.dataset.hubtab); FCS.audio.playSfx('select'); }));
    document.querySelectorAll('[data-themeopt]').forEach(b => b.addEventListener('click', () => { applyTheme(b.dataset.themeopt); renderHubModal('settings'); FCS.audio.playSfx('select'); }));
    document.querySelectorAll('[data-turnlimit]').forEach(b => b.addEventListener('click', () => {
      const lim = Number(b.dataset.turnlimit) || 0;
      getPrefs().turnTimeLimitSec = lim; savePrefs(); renderHubModal('settings'); updateTimerDisplay(); FCS.audio.playSfx('select');
      showToast(lim > 0 ? `⏱️ 已開啟快棋倒數鐘：每步限時 ${lim} 秒` : '⏱️ 已切回預設正數計時器');
    }));
    document.getElementById('sliderMusicVol').addEventListener('input', (e) => { const v = Number(e.target.value); document.getElementById('lblMusicVol').textContent = `${v}%`; FCS.audio.setMusicVolume(v / 100); });
    document.getElementById('sliderSfxVol').addEventListener('input', (e) => { const v = Number(e.target.value); document.getElementById('lblSfxVol').textContent = `${v}%`; FCS.audio.setSfxVolume(v / 100); });
    document.getElementById('btnPrefVoice').addEventListener('click', () => {
      const pf = getPrefs(); pf.voiceEnabled = !pf.voiceEnabled; savePrefs(); renderHubModal('settings'); FCS.audio.playSfx('select');
      if (pf.voiceEnabled) FCS.audio.speakCantonese('粵語播報已經開啟啦！', true);
      showToast(pf.voiceEnabled ? '🎙️ 已開啟粵語趣味語音播報' : '🔇 已關閉粵語語音播報');
    });
    document.getElementById('btnPrefAnim').addEventListener('click', () => {
      getPrefs().animationsEnabled = !animOn(); savePrefs(); renderHubModal('settings'); FCS.audio.playSfx('select');
      showToast(animOn() ? '✨ 已開啟棋盤與棋子動畫' : '⚡ 已關閉動畫（即時模式）');
    });
    document.getElementById('btnPrefTips').addEventListener('click', () => {
      const pf = getPrefs(); pf.tipsGlobalOff = !pf.tipsGlobalOff; if (!pf.tipsGlobalOff) pf.tipsDismissed = {};
      savePrefs(); renderHubModal('settings'); FCS.audio.playSfx('select');
      if (pf.tipsGlobalOff) document.getElementById('tipBubble').classList.add('hidden'); else maybeShowOnboardingTip(FCS.currentGame);
    });
    document.getElementById('btnHubReplay').addEventListener('click', enterReplayMode);
    document.getElementById('btnToggleParty').addEventListener('click', () => {
      const pb = getPartyBoard(); pb.enabled = !pb.enabled; savePartyBoard(); renderHubModal('party');
      showToast(pb.enabled ? '🏆 已開啟家庭今晚總積分賽計分！' : '已暫停總積分賽計分');
    });
    document.getElementById('btnResetParty').addEventListener('click', () => { resetPartyBoard(); renderHubModal('party'); showToast('已清空今晚總積分賽紀錄！'); });
    document.getElementById('btnResetStats').addEventListener('click', () => { writeStats({}); renderHubModal('stats'); showToast('已清空所有戰績統計'); });

    // Tip bubble & Replay
    document.getElementById('btnTipOk').addEventListener('click', () => { const pf = getPrefs(); pf.tipsDismissed[FCS.currentGame] = true; savePrefs(); document.getElementById('tipBubble').classList.add('hidden'); });
    document.getElementById('btnTipMuteAll').addEventListener('click', () => { const pf = getPrefs(); pf.tipsGlobalOff = true; savePrefs(); document.getElementById('tipBubble').classList.add('hidden'); showToast('已關閉新手引導提示'); });
    document.getElementById('btnReplayFirst').addEventListener('click', () => { stopReplayAutoPlay(); FCS.replay.index = 0; renderReplayFrame(); });
    document.getElementById('btnReplayPrev').addEventListener('click', () => { stopReplayAutoPlay(); FCS.replay.index--; renderReplayFrame(); });
    document.getElementById('btnReplayNext').addEventListener('click', () => { stopReplayAutoPlay(); FCS.replay.index++; renderReplayFrame(); });
    document.getElementById('btnReplayLast').addEventListener('click', () => { stopReplayAutoPlay(); const fr = (FCS.replay.savedLiveState && FCS.replay.savedLiveState.replayFrames) || []; FCS.replay.index = fr.length - 1; renderReplayFrame(); });
    document.getElementById('btnReplayPlay').addEventListener('click', () => {
      if (FCS.replay.timerId) { stopReplayAutoPlay(); return; }
      const fr = (FCS.replay.savedLiveState && FCS.replay.savedLiveState.replayFrames) || [];
      if (FCS.replay.index >= fr.length - 1) FCS.replay.index = 0;
      document.getElementById('btnReplayPlay').textContent = '⏸ 暫停';
      FCS.replay.timerId = setInterval(() => { if (FCS.replay.index + 1 >= fr.length) { stopReplayAutoPlay(); return; } FCS.replay.index++; renderReplayFrame(); }, 850);
    });
    document.getElementById('btnReplayExit').addEventListener('click', exitReplayMode);

    // Zoom, Rules, Restart, Victory
    document.getElementById('btnBoardZoom').addEventListener('click', () => setBoardZoom(true));
    document.getElementById('btnExitZoomFloat').addEventListener('click', () => setBoardZoom(false));
    document.getElementById('btnRules').addEventListener('click', openRulesModal);
    document.getElementById('btnCloseRules').addEventListener('click', () => document.getElementById('rulesModal').classList.remove('open'));
    document.getElementById('btnCloseRulesBottom').addEventListener('click', () => document.getElementById('rulesModal').classList.remove('open'));
    document.getElementById('rulesModal').addEventListener('click', (e) => { if (e.target.id === 'rulesModal') e.target.classList.remove('open'); });
    document.getElementById('btnRestart').addEventListener('click', () => { const st = getActiveState(); if (st.history.length === 0 || st.gameOver) resetCurrentGame(); else document.getElementById('restartModal').classList.add('open'); });
    document.getElementById('btnCancelRestart').addEventListener('click', () => document.getElementById('restartModal').classList.remove('open'));
    document.getElementById('btnConfirmRestart').addEventListener('click', () => { document.getElementById('restartModal').classList.remove('open'); resetCurrentGame(); });
    document.getElementById('btnCloseVictory').addEventListener('click', () => document.getElementById('victoryModal').classList.remove('open'));
    document.getElementById('btnVictoryReplay').addEventListener('click', enterReplayMode);
    document.getElementById('btnPlayAgain').addEventListener('click', resetCurrentGame);

    // Mode & Multi-Seat Modal Listeners (Opens P2P Modal directly if connected!)
    document.getElementById('btnModeSettings').addEventListener('click', () => {
      if (P2P.isP2PActiveFor(FCS.currentGame)) P2P.openP2PModal();
      else openModeModal();
    });
    document.getElementById('btnCloseMode').addEventListener('click', () => document.getElementById('modeModal').classList.remove('open'));
    document.getElementById('modeModal').addEventListener('click', (e) => { if (e.target.id === 'modeModal') e.target.classList.remove('open'); });
    document.getElementById('btnOpenStatsFromMode').addEventListener('click', () => { document.getElementById('modeModal').classList.remove('open'); renderHubModal('stats'); document.getElementById('hubModal').classList.add('open'); });
    document.querySelectorAll('[data-modeopt]').forEach(b => b.addEventListener('click', () => { draftModeCfg.mode = b.dataset.modeopt; syncModeModalUI(); FCS.audio.playSfx('select'); }));
    document.querySelectorAll('[data-firstopt]').forEach(b => b.addEventListener('click', () => { draftModeCfg.firstMover = b.dataset.firstopt; syncModeModalUI(); FCS.audio.playSfx('select'); }));
    document.querySelectorAll('[data-ailevel]').forEach(b => b.addEventListener('click', () => { draftModeCfg.aiLevel = Number(b.dataset.ailevel); syncModeModalUI(); FCS.audio.playSfx('select'); }));
    document.querySelectorAll('[data-ccmodeopt]').forEach(b => b.addEventListener('click', () => { draftModeCfg.ccRuleMode = b.dataset.ccmodeopt; syncModeModalUI(); FCS.audio.playSfx('select'); }));

    document.getElementById('btnPresetAllHuman').addEventListener('click', () => {
      for (let i = 0; i < draftModeCfg.seats.length; i++) draftModeCfg.seats[i].type = 'human';
      syncModeModalUI(); FCS.audio.playSfx('select');
    });
    document.getElementById('btnPreset1vsAI').addEventListener('click', () => {
      for (let i = 0; i < draftModeCfg.seats.length; i++) draftModeCfg.seats[i].type = (i === 0 ? 'human' : 'ai');
      syncModeModalUI(); FCS.audio.playSfx('select');
    });

    function applyModeSelection(shouldReset) {
      const gk = FCS.currentGame, curSt = getActiveState();
      const prevCount = curSt ? curSt.playerCount : 2;
      const prevCCMode = curSt ? curSt.ruleMode : 'race';
      Object.assign(getGameMode(gk), JSON.parse(JSON.stringify(draftModeCfg)));
      saveGameModes();
      document.getElementById('modeModal').classList.remove('open');
      // Must reset if playerCount or Chinese Checkers ruleMode changed!
      const structuralChange = MULTIPLAYER_GAMES.includes(gk) && (draftModeCfg.playerCount !== prevCount || (gk === 'chinesecheckers' && draftModeCfg.ccRuleMode !== prevCCMode));
      if (shouldReset || structuralChange) {
        resetCurrentGame();
        showToast('已套用人數／座位設定並開啟新局');
      } else {
        if (curSt.history.length === 0) applyInitialTurnForMode(curSt, gk);
        cancelPendingAI(); clearHint(); updateUI(); resizeCanvas();
        showToast('已套用對戰座位設定');
        scheduleAIIfNeeded();
      }
    }
    document.getElementById('btnApplyModeKeep').addEventListener('click', () => applyModeSelection(false));
    document.getElementById('btnApplyModeReset').addEventListener('click', () => applyModeSelection(true));

    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('orientationchange', () => { setTimeout(resizeCanvas, 150); setTimeout(resizeCanvas, 350); });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', () => requestAnimationFrame(resizeCanvas));
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resizeCanvas).observe(document.getElementById('boardStage'));
  }

  FCS.handleBackPress = function () {
    const modals = ['promoModal', 'eyeCareModal', 'questModal', 'p2pModal', 'lobbyModal', 'modeModal', 'saveModal', 'rulesModal', 'restartModal', 'victoryModal', 'hubModal'];
    for (const id of modals) {
      const el = document.getElementById(id);
      if (el && el.classList.contains('open')) {
        if (id === 'promoModal') return true;
        el.classList.remove('open'); return true;
      }
    }
    if (FCS.replay.active) { exitReplayMode(); return true; }
    if (FCS.boardZoomMode) { setBoardZoom(false); return true; }
    return false;
  };

  function boot() {
    applyTheme(getPrefs().theme);
    if (FCS.quest) {
      FCS.quest.applyEquippedBoardFrame();
      FCS.quest.syncLobbyQuestBadge();
    }
    FCS.preloadAssets();
    ALL_GAME_KEYS.forEach(gk => { FCS.games[gk] = createFreshGameState(gk); });
    FCS.audio.setGameTheme(FCS.currentGame);
    bindEvents();
    if (FCS.eyeCare) {
      FCS.eyeCare.startEyeCareTimer({
        onAutoSave: (snap) => {
          const list = readSaves().filter(s => s.id !== 'eyecare_autosave');
          list.unshift(snap);
          writeSaves(list);
        },
        onOpenLobby: () => {
          renderLobbyModal();
          document.getElementById('lobbyModal').classList.add('open');
        }
      });
    }
    if (FCS.net && FCS.net.onStatusChange) {
      FCS.net.onStatusChange((st) => {
        if (st === 'connected' && FCS.quest) FCS.quest.notifyEvent('p2p_connected', {});
      });
    }
    P2P.init({
      switchGame,
      resetCurrentGame,
      createFreshGameState,
      openModeModal,
      performDirectUndo,
      updateUI,
      resizeCanvas,
      cancelPendingAI,
      clearHint,
      scheduleAI: scheduleAIIfNeeded,
      triggerWin
    });
    // Check URL #seed= for Same-Seed QR Code Solo Challenge
    const urlSeed = FCS.soloCtrl && FCS.soloCtrl.parseSeedFromUrl();
    if (urlSeed && FCS.SOLO_GAMES.includes(urlSeed.game)) {
      FCS.launchSoloSeed(urlSeed.game, urlSeed.variant, urlSeed.seed, false);
    } else {
      updateUI();
      maybeShowOnboardingTip(FCS.currentGame);
      scheduleAIIfNeeded();
    }
    resizeCanvas();
    requestAnimationFrame(resizeCanvas);
    if (timerIntervalId) clearInterval(timerIntervalId);
    timerIntervalId = setInterval(updateTimerDisplay, 250);
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);

    if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', resizeCanvas);
})(window.FCS = window.FCS || {});
