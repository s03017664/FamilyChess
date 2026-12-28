/* ============================================================================
 * 親子棋館 v3.3.0 — Universal Multi-Device P2P Controller (ALL 22 Games!)
 * + 4 Hidden-Info Games (Battleship, Guess Who, Junqi, Mastermind)
 * + 3 New Multi-Device Games (UNO, Quick Draw 125+ HK Words, Minesweeper Duel)
 * + Live Emoji Stickers, Undo/Draw Negotiation & Victory Share Card PNG
 * ============================================================================ */
(function (FCS) {
  'use strict';

  const HIDDEN_GAMES = ['battleship', 'guesswho', 'junqi', 'mastermind'];
  const SPECIAL_P2P_GAMES = ['battleship', 'guesswho', 'junqi', 'mastermind', 'lostcities', 'uno', 'quickdraw'];
  const QD_PALETTE = ['#1e293b', '#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#8b5cf6', '#ec4899'];

  let hooks = {};
  let hitZones = { bsEnemy: null, bsMy: null, gwCards: [], jqGrid: null, mmSlots: [] };
  let p2pSelectedGame = 'xiangqi';
  let pendingNeg = null; // { kind: 'undo'|'draw', fromName }
  let qdIsDrawing = false;
  let qdOfflineGuessView = false;
  let qdAiSketchTimer = null;

  function isHiddenGame(gk) { return HIDDEN_GAMES.includes(gk); }
  function isParty2Game(gk) { return gk === 'uno' || gk === 'quickdraw' || gk === 'minesweeper'; }
  function isP2PActiveFor(gk) {
    return Boolean(FCS.net && FCS.net.isActive() && FCS.P2P_GAMES.includes(gk || FCS.currentGame));
  }
  function isPerspectiveFlipped(gk) {
    const g = gk || FCS.currentGame;
    return Boolean(FCS.net && FCS.net.isActive() && !FCS.net.isHost() && FCS.FLIP_PERSPECTIVE_GAMES.includes(g));
  }

  /* ==================== 😀 LIVE FLOATING EMOJI STICKERS ==================== */
  function spawnEmojiBubble(emoji, label, senderName) {
    const layer = document.getElementById('emojiBurstLayer');
    if (!layer) return;
    const el = document.createElement('div');
    el.className = 'emoji-bubble';
    el.style.left = `${34 + Math.random() * 32}%`;
    el.textContent = `${emoji} ${label}${senderName ? ` · ${senderName}` : ''}`;
    layer.appendChild(el);
    FCS.audio.playSfx('sticker');
    setTimeout(() => { try { el.remove(); } catch (_) {} }, 2350);
  }

  /* ==================== 📸 VICTORY SHARE CARD PNG GENERATOR ==================== */
  function generateVictoryShareCard() {
    try {
      const boardCanvas = document.getElementById('boardCanvas');
      const gk = FCS.currentGame;
      const meta = FCS.GAME_META[gk] || { icon: '🏆', label: '親子棋館' };
      const titleText = (document.getElementById('victoryTitle') && document.getElementById('victoryTitle').textContent) || '🏆 勝出！';
      const reasonText = (document.getElementById('victoryReason') && document.getElementById('victoryReason').textContent) || '';
      const st = FCS.getActiveState();
      const moves = (st && Array.isArray(st.history)) ? st.history.length : 0;
      const dateStr = FCS.formatDateNow();

      const W = 900, H = 1140;
      const off = document.createElement('canvas');
      off.width = W; off.height = H;
      const c = off.getContext('2d');

      // Warm luxury wooden-gold background
      const bg = c.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#3b2110');
      bg.addColorStop(0.5, '#24140a');
      bg.addColorStop(1, '#120a05');
      c.fillStyle = bg;
      c.fillRect(0, 0, W, H);

      // Decorative double gold frame
      c.strokeStyle = '#f59e0b';
      c.lineWidth = 6;
      FCS.drawRoundedRect(c, 22, 22, W - 44, H - 44, 28);
      c.stroke();
      c.strokeStyle = 'rgba(254, 240, 138, 0.35)';
      c.lineWidth = 2;
      FCS.drawRoundedRect(c, 36, 36, W - 72, H - 72, 22);
      c.stroke();

      // Header branding
      c.fillStyle = '#fde047';
      c.font = `900 34px ${FCS.FONT_STACK}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('🏆 親子棋館 v3.3.0 · 勝利紀念卡 🏆', W / 2, 88);

      c.fillStyle = '#fed7aa';
      c.font = `800 22px ${FCS.FONT_STACK}`;
      c.fillText(`${meta.label}   ·   ${dateStr}`, W / 2, 132);

      // Snapshot of live final board centered inside a crisp white-gold shadow frame
      const boxX = 90, boxY = 172, boxW = 720, boxH = 660;
      c.fillStyle = 'rgba(0,0,0,0.45)';
      FCS.drawRoundedRect(c, boxX + 6, boxY + 8, boxW, boxH, 20);
      c.fill();
      c.fillStyle = '#1e293b';
      FCS.drawRoundedRect(c, boxX, boxY, boxW, boxH, 20);
      c.fill();
      c.strokeStyle = 'rgba(251, 191, 36, 0.65)';
      c.lineWidth = 3;
      c.stroke();

      if (boardCanvas && boardCanvas.width > 0 && boardCanvas.height > 0) {
        const bw = boardCanvas.width, bh = boardCanvas.height;
        const sc = Math.min((boxW - 28) / bw, (boxH - 28) / bh);
        const dw = bw * sc, dh = bh * sc;
        c.drawImage(boardCanvas, boxX + (boxW - dw) / 2, boxY + (boxH - dh) / 2, dw, dh);
      }

      // Victory Title & Reason Box
      c.fillStyle = 'rgba(254, 243, 199, 0.12)';
      FCS.drawRoundedRect(c, 70, 862, W - 140, 178, 20);
      c.fill();
      c.strokeStyle = 'rgba(250, 204, 21, 0.45)';
      c.lineWidth = 2;
      c.stroke();

      c.fillStyle = '#fef08a';
      c.font = `900 38px ${FCS.FONT_STACK}`;
      c.fillText(titleText.slice(0, 26), W / 2, 916);

      c.fillStyle = '#f8fafc';
      c.font = `700 22px ${FCS.FONT_STACK}`;
      c.fillText(reasonText.slice(0, 38), W / 2, 968);

      c.fillStyle = '#94a3b8';
      c.font = `700 19px ${FCS.FONT_STACK}`;
      const moveNote = moves > 0 ? `總步數：${moves} 步  ·  ` : '';
      c.fillText(`${moveNote}Family Chess Suite 親子棋館 離線與 QR 多機版`, W / 2, 1012);

      // Footer
      c.fillStyle = 'rgba(254, 240, 138, 0.65)';
      c.font = `700 17px ${FCS.FONT_STACK}`;
      c.fillText('https://s03017664.github.io/FamilyChess/', W / 2, 1078);

      const dataUrl = off.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `FamilyChess_Win_${gk}_${dateStr.slice(0, 10)}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      FCS.audio.playSfx('badge');
      FCS.showToast('📸 已下載「勝利戰果紀念卡」PNG 圖片！');
      return dataUrl;
    } catch (_) {
      FCS.showToast('暫時無法生成戰果圖');
      return null;
    }
  }

  /* ==================== P2P MODAL UI (ALL 22 GAMES + 2–5 DEVICE ROSTER) ==================== */
  function renderP2PGamePickers() {
    const picker = document.getElementById('p2pGamePicker');
    const switcher = document.getElementById('p2pSwitchGameRow');
    // Featured order: current game first, then P2P showcase + classics
    const ordered = [FCS.currentGame, ...FCS.ALL_GAME_KEYS.filter(k => k !== FCS.currentGame)];
    [picker, switcher].forEach((box, idx) => {
      if (!box) return;
      box.innerHTML = '';
      ordered.forEach(gk => {
        const m = FCS.GAME_META[gk];
        if (!m) return;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `p2p-game-btn ${((idx === 0 ? p2pSelectedGame : FCS.currentGame) === gk) ? 'active' : ''}`;
        b.innerHTML = `<span>${m.icon}</span><span>${m.short}</span>`;
        b.addEventListener('click', () => {
          FCS.audio.playSfx('select');
          if (idx === 0) {
            p2pSelectedGame = gk;
            renderP2PGamePickers();
          } else if (FCS.net.isActive()) {
            if (!FCS.net.isHost()) {
              FCS.showToast('由房主切換遊戲即可同步全房！');
              return;
            }
            hostSwitchRoomGame(gk);
            document.getElementById('p2pModal').classList.remove('open');
          }
        });
        box.appendChild(b);
      });
    });
  }

  function syncP2PModalUI(detail = '') {
    const st = FCS.net.getStatus();
    const dot = document.getElementById('p2pStatusDot');
    const txt = document.getElementById('p2pStatusText');
    const idleV = document.getElementById('p2pIdleView');
    const hostV = document.getElementById('p2pHostView');
    const connV = document.getElementById('p2pConnectedView');
    const recBtn = document.getElementById('btnP2PReconnect');
    const hostRecBtn = document.getElementById('btnP2PHostRetry');
    const topBtn = document.getElementById('btnTopP2P');

    const cloudOk = FCS.net.isCloudReady && FCS.net.isCloudReady();
    const cloudFail = FCS.net.isCloudFailed && FCS.net.isCloudFailed();
    if (dot) {
      if (st === 'hosting' && cloudOk) dot.className = 'p2p-dot dot-connected';
      else if (st === 'hosting' && cloudFail) dot.className = 'p2p-dot dot-disconnected';
      else dot.className = `p2p-dot dot-${st}`;
    }
    const cnt = FCS.net.getConnectedCount();
    const defaultLabels = {
      idle: '未連線（單機離線對戰 AI 正常運作中）',
      hosting: cloudOk
        ? `🟢 房間 ${FCS.net.getRoomCode()}（跨手機聯機已就緒，等待掃碼）`
        : (cloudFail
          ? '🟠 無網絡，僅限本機單頁測試（無法跨手機）'
          : `🟡 正在連接雲端聯機通道（房間 ${FCS.net.getRoomCode()}）…`),
      joining: `🟡 正在連接雲端通道並連入房間 ${FCS.net.getRoomCode()}…`,
      connected: `🟢 已連線（${cnt}/${FCS.net.MAX_DEVICES} 人 · 你係 ${FCS.net.getMySeat() + 1}號位）`,
      reconnecting: '🟡 網絡斷線，正在自動重連雲端通道…',
      host_lost: '🔴 房主已掉線或離開房間，可按「重連」或重新開房',
      disconnected: '🔴 已與房間斷線，請按「重連」'
    };
    if (txt) txt.textContent = detail || defaultLabels[st] || '';

    if (idleV) idleV.classList.toggle('hidden', st !== 'idle' && st !== 'joining');
    if (hostV) hostV.classList.toggle('hidden', st !== 'hosting');
    if (connV) connV.classList.toggle('hidden', st !== 'connected' && st !== 'reconnecting' && st !== 'disconnected' && st !== 'host_lost');
    if (recBtn) recBtn.classList.toggle('hidden', st === 'connected');
    if (hostRecBtn) hostRecBtn.classList.toggle('hidden', !(st === 'hosting' && cloudFail));

    if (topBtn) {
      topBtn.classList.toggle('connected', st === 'connected');
      topBtn.innerHTML = st === 'connected'
        ? `🟢 <span class="lobby-btn-label">${FCS.net.getRoomCode()}</span>`
        : `📡 <span class="lobby-btn-label">聯機</span>`;
    }

    const floatBar = document.getElementById('p2pFloatBar');
    if (floatBar) floatBar.classList.toggle('hidden', st !== 'connected' || FCS.boardZoomMode);

    if (st === 'hosting') {
      const code = FCS.net.getRoomCode();
      const cEl = document.getElementById('p2pRoomCodeText');
      if (cEl) cEl.textContent = code;
      const qrCanvas = document.getElementById('p2pQrCanvas');
      FCS.net.renderQrToCanvas(qrCanvas, FCS.net.getInviteUrl(FCS.net.getRoomGame() || p2pSelectedGame));
    } else if (st === 'connected' || st === 'reconnecting' || st === 'disconnected' || st === 'host_lost') {
      const pl = document.getElementById('p2pPeerLabel');
      const pm = document.getElementById('p2pRoomMeta');
      const rList = document.getElementById('p2pRosterList');
      if (pl) pl.textContent = `📡 房間 ${FCS.net.getRoomCode()}（已連 ${cnt} / 5 部手機）`;
      if (pm) pm.textContent = `目前遊戲：${FCS.GAME_META[FCS.currentGame].label} · ${FCS.net.isHost() ? '房主 (1號位)' : `訪客 (${FCS.net.getMySeat() + 1}號位)`}`;
      if (rList) {
        rList.innerHTML = '';
        FCS.net.getRoster().forEach(r => {
          const ch = document.createElement('span');
          ch.className = `p2p-roster-chip ${r.peerId === FCS.net.getMyPeerId() ? 'me' : ''} ${r.connected ? '' : 'offline'}`;
          ch.textContent = `${r.seatIdx + 1}號 ${r.avatar} ${r.name}${r.peerId === FCS.net.getMyPeerId() ? '(你)' : ''}`;
          rList.appendChild(ch);
        });
      }
      const inlineQr = document.getElementById('p2pQrCanvasInline');
      if (inlineQr) FCS.net.renderQrToCanvas(inlineQr, FCS.net.getInviteUrl(FCS.currentGame));
      renderP2PGamePickers();
    }

    document.querySelectorAll('.js-open-p2p').forEach(btn => {
      if (btn.classList.contains('sub-pill')) {
        btn.classList.toggle('connected', st === 'connected');
        btn.textContent = st === 'connected' ? `🟢 聯機 ${FCS.net.getRoomCode()}` : '📡 雙機聯機';
      }
    });
  }

  function openP2PModal() {
    document.getElementById('lobbyModal').classList.remove('open');
    p2pSelectedGame = FCS.currentGame;
    renderP2PGamePickers();
    syncP2PModalUI();
    document.getElementById('p2pModal').classList.add('open');
    FCS.audio.playSfx('select');
  }

  /* ==================== UNIVERSAL ROOM GAME SYNC ==================== */
  function hostSwitchRoomGame(gk) {
    if (!FCS.net.isActive() || !FCS.net.isHost()) return;
    FCS.net.setRoomGame(gk);
    const cfg = FCS.getGameMode(gk);
    const connected = Math.max(2, FCS.net.getConnectedCount());
    let pc = cfg.playerCount || 2;
    if (FCS.MULTI_DEVICE_GAMES.includes(gk)) {
      const lim = FCS.MULTIPLAYER_LIMITS[gk];
      pc = Math.max(connected, Math.min(lim.max, Math.max(lim.min, pc)));
      cfg.playerCount = pc;
      // Occupied seats are human; extra seats above connected devices can remain AI if configured
      if (Array.isArray(cfg.seats)) {
        for (let i = 0; i < connected && i < cfg.seats.length; i++) cfg.seats[i].type = 'human';
      }
      FCS.saveGameModes();
    }
    FCS.net.send('p2p_switch_game', { game: gk, playerCount: pc, ccRuleMode: cfg.ccRuleMode || 'race' });
    startSyncedP2PGame(gk, true, { playerCount: pc, ccRuleMode: cfg.ccRuleMode || 'race' });
  }

  function broadcastBoardSnapshot(gk, st, extra = {}) {
    if (!FCS.net.isActive() || SPECIAL_P2P_GAMES.includes(gk)) return;
    FCS.net.broadcast('p2p_state_sync', {
      game: gk,
      state: FCS.snapshotState(st),
      sfx: extra.sfx || null,
      toast: extra.toast || null
    });
  }

  function startSyncedP2PGame(gk, isInitiator, opts = {}) {
    if (!FCS.ALL_GAME_KEYS.includes(gk)) gk = 'xiangqi';
    const isHost = FCS.net.isHost();
    const firstTurn = isHost ? 'me' : 'enemy';

    stopQdAiSketch();
    qdOfflineGuessView = false;
    if (FCS.currentGame !== gk && hooks.switchGame) hooks.switchGame(gk, true);
    hooks.cancelPendingAI && hooks.cancelPendingAI();
    hooks.clearHint && hooks.clearHint();
    document.getElementById('victoryModal').classList.remove('open');
    document.getElementById('gwAnswerBanner').classList.add('hidden');
    document.getElementById('p2pNegotiateBanner').classList.add('hidden');

    if (gk === 'lostcities') {
      if (isHost) {
        const st = FCS.party.createLostCitiesState();
        const guestHand = st.hands.p2.slice();
        st.hands.p2 = [];
        st.turn = 'p1';
        st.handHidden = false;
        st.isP2P = true;
        st.lastActionText = '🟢 雙機聯機開局！輪到你（房主）出牌（手牌全程開啟）';
        FCS.initReplay(st);
        FCS.games.lostcities = st;
        FCS.net.sendToSeat(1, 'lc_init_guest', { hand: guestHand, deckCount: st.deck.length });
      } else {
        const st = FCS.party.createLostCitiesState();
        st.hands.p1 = []; st.hands.p2 = []; st.deck = [];
        st.turn = 'p2'; st.handHidden = false; st.isP2P = true;
        st.lastActionText = '🟢 已連線！正在同步發牌…';
        FCS.games.lostcities = st;
      }
    } else if (gk === 'uno') {
      const pc = Math.max(2, Math.min(5, opts.playerCount || Math.max(FCS.net.getConnectedCount(), FCS.getGameMode('uno').playerCount || 2)));
      if (isHost) {
        const st = FCS.party2.createUnoState(pc);
        st.isP2P = true;
        FCS.initReplay(st);
        FCS.games.uno = st;
        hostBroadcastUnoState(st);
      } else {
        const st = FCS.party2.createUnoState(pc);
        st.isP2P = true;
        st.hands = Array.from({ length: pc }, () => []);
        st.lastEvent = '🟢 正在同步彩虹接龍發牌…';
        FCS.games.uno = st;
      }
    } else if (gk === 'quickdraw') {
      const pc = Math.max(2, Math.min(5, opts.playerCount || Math.max(2, FCS.net.getConnectedCount())));
      if (isHost) {
        const st = FCS.party2.createQuickDrawState(pc, false);
        st.isP2P = true;
        FCS.games.quickdraw = st;
        hostBroadcastQuickDrawRound(st);
      } else {
        const st = FCS.party2.createQuickDrawState(pc, false);
        st.isP2P = true;
        st.word = '???';
        FCS.games.quickdraw = st;
      }
    } else if (gk === 'battleship') {
      FCS.games.battleship = FCS.hidden.createBattleshipState(true, firstTurn);
      FCS.initReplay(FCS.games.battleship);
    } else if (gk === 'guesswho') {
      FCS.games.guesswho = FCS.hidden.createGuessWhoState(true, firstTurn);
      FCS.initReplay(FCS.games.guesswho);
    } else if (gk === 'junqi') {
      FCS.games.junqi = FCS.hidden.createJunqiState(true, firstTurn);
      FCS.initReplay(FCS.games.junqi);
    } else if (gk === 'mastermind') {
      FCS.games.mastermind = FCS.hidden.createMastermindState(true, firstTurn);
      FCS.initReplay(FCS.games.mastermind);
    } else {
      // Universal Open-Board Games (Xiangqi, Chess, Jungle, Banqi, Checkers, Go, Othello, Gomoku, Connect4, CC, Dots, Snakes, Ludo, Gobblet, Minesweeper)
      if (hooks.createFreshGameState) {
        const fresh = hooks.createFreshGameState(gk, {
          playerCount: opts.playerCount || Math.max(2, FCS.net.getConnectedCount()),
          ccRuleMode: opts.ccRuleMode || FCS.getGameMode('chinesecheckers').ccRuleMode
        });
        fresh.isP2P = true;
        // Force P1/Host start cleanly
        if (gk === 'jungle' || gk === 'xiangqi' || gk === 'connect4' || gk === 'checkers') fresh.turn = 'red';
        else if (gk === 'chess') fresh.turn = 'white';
        else if (gk === 'go' || gk === 'othello' || gk === 'gomoku') fresh.turn = 'black';
        else if (gk === 'banqi' || gk === 'minesweeper') fresh.turn = 'p1';
        else if (FCS.MULTIPLAYER_GAMES.includes(gk)) fresh.turn = 0;
        FCS.games[gk] = fresh;
        if (isHost) broadcastBoardSnapshot(gk, fresh);
      }
    }

    hooks.updateUI && hooks.updateUI();
    hooks.resizeCanvas && hooks.resizeCanvas();
  }

  /* ==================== 🃏 UNO RUNTIME (OFFLINE AI + 2–5P MULTI-DEVICE) ==================== */
  function hostBroadcastUnoState(st) {
    if (!FCS.net.isActive() || !FCS.net.isHost()) return;
    const base = {
      playerCount: st.playerCount,
      discard: st.discard.slice(-3),
      deckCount: st.deck.length,
      activeColor: st.activeColor,
      handCounts: st.hands.map(h => h.length),
      turn: st.turn,
      direction: st.direction,
      unoCallout: st.unoCallout,
      lastEvent: st.lastEvent,
      gameOver: st.gameOver,
      winner: st.winner
    };
    FCS.net.getRoster().forEach(r => {
      if (r.seatIdx > 0 && r.connected) {
        FCS.net.sendToSeat(r.seatIdx, 'uno_state_private', Object.assign({}, base, {
          mySeat: r.seatIdx,
          myHand: (st.hands[r.seatIdx] || []).slice()
        }));
      }
    });
  }

  function applyUnoPlay(seat, cardId, chosenColor) {
    const st = FCS.games.uno;
    if (!st || st.gameOver || st.turn !== seat) return;
    const hand = st.hands[seat] || [];
    const idx = hand.findIndex(c => c.id === cardId);
    if (idx < 0) return;
    const card = hand[idx];
    const top = st.discard[st.discard.length - 1];
    if (!FCS.party2.unoCanPlay(card, top, st.activeColor)) {
      FCS.showToast('必須出同顏色、同數字／同功能，或者 🌈 萬能牌！');
      return;
    }

    // If local human played a Wild without chosenColor yet, show 4-color picker!
    if (card.color === 'wild' && !chosenColor) {
      st.pendingWildCardId = card.id;
      FCS.audio.playSfx('select');
      hooks.updateUI();
      return;
    }

    st.pendingWildCardId = null;
    if (!st.isP2P) st.history.push(FCS.snapshotState(st));
    hand.splice(idx, 1);
    st.discard.push(card);
    const nextColor = card.color === 'wild' ? (chosenColor || 'red') : card.color;
    st.activeColor = nextColor;
    st.handCounts = st.hands.map(h => h.length);
    const pl = FCS.party.PARTY_PLAYERS[seat % FCS.party.PARTY_PLAYERS.length];
    const colName = FCS.party2.UNO_COLOR_MAP[nextColor].name;

    FCS.audio.playSfx(card.color === 'wild' || card.kind === 'draw2' ? 'capture' : 'card');

    if (hand.length === 1) {
      st.unoCallout = { seat, ts: performance.now() };
      FCS.audio.playSfx('combo');
      FCS.audio.speakCantonese('UNO！仲差一張就贏啦！', true);
      FCS.showToast(`🔥 ${pl.name} 高呼：UNO！！`);
    }

    if (hand.length === 0) {
      st.lastEvent = `🎉 ${pl.name} 打出最後一張牌奪冠！`;
      if (st.isP2P && FCS.net.isHost()) {
        st.gameOver = true;
        st.winner = `p${seat + 1}`;
        hostBroadcastUnoState(st);
      }
      FCS.unlockBadge('uno_master');
      hooks.triggerWin(st, `p${seat + 1}`, `${pl.name}率先出清所有彩虹牌奪得 UNO 冠軍！`);
      return;
    }

    let skipSteps = 1;
    let desc = `${pl.name}打出【${colName} ${card.label}】`;
    if (card.kind === 'reverse') {
      if (st.playerCount === 2) { skipSteps = 2; desc += '（2人局等同跳過對手！）'; }
      else { st.direction *= -1; desc += ' 🔄 反轉出牌方向！'; }
    } else if (card.kind === 'skip') {
      skipSteps = 2; desc += ' 🚫 跳過下一位！';
    } else if (card.kind === 'draw2') {
      const victim = FCS.party2.unoNextSeat(st, 1);
      FCS.party2.unoDrawFromDeck(st, victim, 2);
      skipSteps = 2; desc += ` 💥 下家罰抽 2 張！`;
    } else if (card.kind === 'wild4') {
      const victim = FCS.party2.unoNextSeat(st, 1);
      FCS.party2.unoDrawFromDeck(st, victim, 4);
      skipSteps = 2; desc += ` 🌈 轉【${colName}色】＋下家罰抽 4 張！`;
    } else if (card.kind === 'wild') {
      desc += ` 🌈 變身【${colName}色】！`;
    }

    st.turn = FCS.party2.unoNextSeat(st, skipSteps);
    st.lastEvent = desc;
    if (st.isP2P && FCS.net.isHost()) hostBroadcastUnoState(st);
    hooks.updateUI();
    hooks.scheduleAI();
  }

  function applyUnoDraw(seat) {
    const st = FCS.games.uno;
    if (!st || st.gameOver || st.turn !== seat || st.pendingWildCardId) return;
    if (!st.isP2P) st.history.push(FCS.snapshotState(st));
    FCS.party2.unoDrawFromDeck(st, seat, 1);
    const pl = FCS.party.PARTY_PLAYERS[seat % FCS.party.PARTY_PLAYERS.length];
    st.turn = FCS.party2.unoNextSeat(st, 1);
    st.lastEvent = `${pl.name} 抽了 1 張牌，輪到下一位`;
    FCS.audio.playSfx('flip');
    if (st.isP2P && FCS.net.isHost()) hostBroadcastUnoState(st);
    hooks.updateUI();
    hooks.scheduleAI();
  }

  function localUnoClickCard(cardId) {
    const st = FCS.games.uno;
    if (!st || st.gameOver) return;
    const mySeat = isP2PActiveFor('uno') ? FCS.net.getMySeat() : st.turn;
    if (st.turn !== mySeat) return;
    const hand = st.hands[mySeat] || [];
    const card = hand.find(c => c.id === cardId);
    if (!card) return;
    const top = st.discard[st.discard.length - 1];
    if (!FCS.party2.unoCanPlay(card, top, st.activeColor)) {
      FCS.showToast('呢張牌唔啱色又唔啱字，揀有金框嘅牌或者抽牌！');
      return;
    }
    if (card.color === 'wild') {
      st.pendingWildCardId = card.id;
      FCS.audio.playSfx('select');
      hooks.updateUI();
      return;
    }
    if (isP2PActiveFor('uno') && !FCS.net.isHost()) {
      FCS.net.send('uno_guest_play', { seat: mySeat, cardId, chosenColor: card.color });
      return;
    }
    applyUnoPlay(mySeat, cardId, card.color);
  }

  function localUnoPickWildColor(colKey) {
    const st = FCS.games.uno;
    if (!st || !st.pendingWildCardId) return;
    const cid = st.pendingWildCardId;
    st.pendingWildCardId = null;
    const mySeat = isP2PActiveFor('uno') ? FCS.net.getMySeat() : st.turn;
    if (isP2PActiveFor('uno') && !FCS.net.isHost()) {
      FCS.net.send('uno_guest_play', { seat: mySeat, cardId: cid, chosenColor: colKey });
      hooks.updateUI();
      return;
    }
    applyUnoPlay(mySeat, cid, colKey);
  }

  function localUnoDraw() {
    const st = FCS.games.uno;
    if (!st || st.gameOver) return;
    const mySeat = isP2PActiveFor('uno') ? FCS.net.getMySeat() : st.turn;
    if (st.turn !== mySeat) return;
    if (isP2PActiveFor('uno') && !FCS.net.isHost()) {
      FCS.net.send('uno_guest_draw', { seat: mySeat });
      return;
    }
    applyUnoDraw(mySeat);
  }

  /* ==================== 🎨 QUICK DRAW RUNTIME (125+ HK WORDS + LIVE STROKE STREAM) ==================== */
  function stopQdAiSketch() {
    if (qdAiSketchTimer) { clearInterval(qdAiSketchTimer); qdAiSketchTimer = null; }
  }

  function isLocalQdDrawer(st) {
    if (!st) return false;
    if (isP2PActiveFor('quickdraw')) return FCS.net.getMySeat() === st.drawerIdx;
    return !qdOfflineGuessView;
  }

  function hostBroadcastQuickDrawRound(st) {
    if (!FCS.net.isActive() || !FCS.net.isHost()) return;
    FCS.net.getRoster().forEach(r => {
      if (r.seatIdx > 0 && r.connected) {
        const isDr = r.seatIdx === st.drawerIdx;
        FCS.net.sendToSeat(r.seatIdx, 'qd_round_sync', {
          playerCount: st.playerCount,
          roundNum: st.roundNum,
          totalRounds: st.totalRounds,
          drawerIdx: st.drawerIdx,
          category: st.category,
          wordLen: st.word.length,
          word: isDr ? st.word : '?'.repeat(st.word.length),
          choices: st.choices,
          scores: st.scores.slice(),
          lastEvent: st.lastEvent
        });
      }
    });
  }

  function startNextQdRound(advanceCounter = true) {
    stopQdAiSketch();
    const st = FCS.games.quickdraw;
    if (!st || st.gameOver) return;
    if (advanceCounter) st.roundNum++;
    if (st.roundNum > st.totalRounds) {
      const mx = Math.max(...st.scores);
      const winners = st.scores.map((s, i) => s === mx ? i : -1).filter(i => i >= 0);
      const winSlot = winners.length > 1 ? 'draw' : `p${winners[0] + 1}`;
      const sum = st.scores.map((s, i) => `${FCS.party.PARTY_PLAYERS[i].initial}${s}分`).join(' · ');
      FCS.unlockBadge('picasso_artist');
      hooks.triggerWin(st, winSlot, `全部 ${st.totalRounds} 回合畫猜結束！總分：${sum}`);
      return;
    }
    st.drawerIdx = (st.roundNum - 1) % st.playerCount;
    st.turn = st.drawerIdx;
    const aiDrawingOffline = !isP2PActiveFor('quickdraw') && qdOfflineGuessView;
    const round = FCS.party2.qdPickRoundWord(st.usedWords, aiDrawingOffline);
    st.word = round.word;
    st.category = round.category;
    st.choices = round.choices;
    st.usedWords.push(round.word);
    st.strokes = [];
    st.guessedBy = [];
    st.roundStartTs = Date.now();
    st.lastEvent = `第 ${st.roundNum}/${st.totalRounds} 回合！由 ${st.drawerIdx + 1} 號畫家作畫！`;
    if (isP2PActiveFor('quickdraw') && FCS.net.isHost()) hostBroadcastQuickDrawRound(st);
    if (aiDrawingOffline) runOfflineAiQuickDrawSketch(st);
    hooks.updateUI();
  }

  function runOfflineAiQuickDrawSketch(st) {
    stopQdAiSketch();
    const sketch = FCS.party2.QD_AI_SKETCHES[st.word];
    if (!sketch || !sketch.length) return;
    let sIdx = 0, pIdx = 1;
    st.strokes = [{ color: sketch[0].c, size: sketch[0].s, pts: [sketch[0].pts[0]] }];
    qdAiSketchTimer = setInterval(() => {
      if (FCS.currentGame !== 'quickdraw' || st.gameOver || !qdOfflineGuessView) { stopQdAiSketch(); return; }
      const curDef = sketch[sIdx];
      if (!curDef) { stopQdAiSketch(); return; }
      if (pIdx < curDef.pts.length) {
        st.strokes[st.strokes.length - 1].pts.push(curDef.pts[pIdx]);
        pIdx++;
      } else {
        sIdx++;
        if (sIdx >= sketch.length) { stopQdAiSketch(); return; }
        pIdx = 1;
        st.strokes.push({ color: sketch[sIdx].c, size: sketch[sIdx].s, pts: [sketch[sIdx].pts[0]] });
      }
    }, 110);
  }

  function submitQuickDrawGuess(rawText) {
    const st = FCS.games.quickdraw;
    const guess = String(rawText || '').trim();
    if (!st || st.gameOver || !guess) return;
    const mySeat = isP2PActiveFor('quickdraw') ? FCS.net.getMySeat() : 1;

    if (isP2PActiveFor('quickdraw') && !FCS.net.isHost()) {
      FCS.net.send('qd_guess', { seat: mySeat, text: guess });
      return;
    }

    // Host or Offline evaluation
    if (guess === st.word) {
      if (!st.guessedBy.includes(mySeat)) st.guessedBy.push(mySeat);
      st.scores[mySeat] = (st.scores[mySeat] || 0) + 20;
      if (st.drawerIdx !== mySeat) st.scores[st.drawerIdx] = (st.scores[st.drawerIdx] || 0) + 10;
      FCS.audio.playSfx('combo');
      FCS.audio.speakCantonese(`答啱咗！答案係${st.word}！`, true);
      st.lastEvent = `🎉 估中啦！答案係【${st.word}】！（估中 +20 分，畫家 +10 分）`;
      FCS.showToast(st.lastEvent);
      if (isP2PActiveFor('quickdraw') && FCS.net.isHost()) {
        FCS.net.send('qd_correct', { word: st.word, guesserSeat: mySeat, scores: st.scores.slice() });
      }
      setTimeout(() => startNextQdRound(true), 1200);
    } else {
      FCS.audio.playSfx('walk');
      FCS.showToast(`「${guess}」唔啱喎，再望真啲畫布試多次！`);
    }
    hooks.updateUI();
  }

  function handleQdPointer(phase, clientX, clientY) {
    const st = FCS.games.quickdraw;
    if (!st || st.gameOver || !isLocalQdDrawer(st)) return false;
    const pad = FCS.renderParty2.getQdPadZone();
    if (!pad) return false;
    const canvas = document.getElementById('boardCanvas');
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left, y = clientY - rect.top;
    if (phase === 'down') {
      if (x < pad.x || x > pad.x + pad.w || y < pad.y || y > pad.y + pad.h) return false;
      qdIsDrawing = true;
      const nx = Math.max(0, Math.min(1, (x - pad.x) / pad.w));
      const ny = Math.max(0, Math.min(1, (y - pad.y) / pad.h));
      const stroke = { color: st.brushColor, size: st.brushSize, pts: [[nx, ny]] };
      st.strokes.push(stroke);
      if (isP2PActiveFor('quickdraw')) {
        FCS.net.broadcast('qd_stroke_start', { color: stroke.color, size: stroke.size, pt: [nx, ny] });
      }
      return true;
    }
    if (phase === 'move' && qdIsDrawing) {
      const nx = Math.max(0, Math.min(1, (x - pad.x) / pad.w));
      const ny = Math.max(0, Math.min(1, (y - pad.y) / pad.h));
      const cur = st.strokes[st.strokes.length - 1];
      if (cur) {
        const last = cur.pts[cur.pts.length - 1];
        if (!last || Math.hypot(nx - last[0], ny - last[1]) > 0.008) {
          cur.pts.push([nx, ny]);
          if (isP2PActiveFor('quickdraw')) FCS.net.broadcast('qd_stroke_pt', { pt: [nx, ny] });
        }
      }
      return true;
    }
    if (phase === 'up' && qdIsDrawing) {
      qdIsDrawing = false;
      return true;
    }
    return false;
  }

  /* ==================== 💣 MINESWEEPER VERSUS RUNTIME ==================== */
  function executeMinesweeperTap(c, r) {
    const st = FCS.games.minesweeper;
    if (!st || st.gameOver) return;
    if (isP2PActiveFor('minesweeper')) {
      const mySlot = FCS.net.isHost() ? 'p1' : 'p2';
      if (st.turn !== mySlot) { FCS.showToast('等待對手行動…'); return; }
    }
    if (st.flagMode) {
      if (!st.revealed[r][c]) {
        st.flagged[r][c] = !st.flagged[r][c];
        FCS.audio.playSfx('select');
        hooks.updateUI();
      }
      return;
    }
    if (st.revealed[r][c] || st.flagged[r][c]) return;
    hooks.clearHint();
    st.history.push(FCS.snapshotState(st));
    const slot = st.turn;
    const res = FCS.party2.msDigCell(st, c, r, slot);
    if (!res.valid) return;

    const hz = FCS.renderParty2.getMsHitZone();
    const fxX = hz ? hz.x + (c + 0.5) * hz.cell : 180;
    const fxY = hz ? hz.y + (r + 0.5) * hz.cell : 180;

    if (res.hitMine) {
      FCS.audio.playSfx('explosion');
      FCS.fx.spawnElephantStomp(fxX, fxY, 36);
      FCS.fx.spawnFloatingText(fxX, fxY - 12, '💣 踩雷 -3分！', '#ef4444');
      st.lastEvent = `💥 ${slot === 'p1' ? '紅方' : '藍方'} 踩中地雷扣 3 分，換手！`;
    } else {
      FCS.audio.playSfx(res.revealedCount >= 5 ? 'capture' : 'stone');
      FCS.fx.spawnFloatingText(fxX, fxY - 10, `+${res.revealedCount}分！`, '#22c55e');
      st.lastEvent = `⛏️ ${slot === 'p1' ? '紅方' : '藍方'} 掘出 ${res.revealedCount} 格安全區（+${res.revealedCount} 分）！`;
    }

    const totalExploded = st.minesHit.p1 + st.minesHit.p2;
    if (st.safeLeft <= 0 || totalExploded >= st.totalMines) {
      const wSlot = st.scores.p1 > st.scores.p2 ? 'p1' : (st.scores.p2 > st.scores.p1 ? 'p2' : 'draw');
      broadcastBoardSnapshot('minesweeper', st);
      hooks.triggerWin(st, wSlot, `雷區探索完畢！比數：我方 ${st.scores.p1} 分 vs 對手 ${st.scores.p2} 分！`);
      return;
    }

    st.turn = slot === 'p1' ? 'p2' : 'p1';
    broadcastBoardSnapshot('minesweeper', st, { sfx: res.hitMine ? 'explosion' : 'stone' });
    hooks.updateUI();
    hooks.scheduleAI();
  }

  /* ==================== 🚢 BATTLESHIP / 🕵️ GUESS WHO / 🎖️ JUNQI / 🔐 MASTERMIND ==================== */
  function bsRotateSelected() {
    const st = FCS.games.battleship;
    if (!st || st.phase !== 'setup') return;
    const ship = st.myFleet.find(s => s.id === st.selectedShipId) || st.myFleet[0];
    if (!ship) return;
    const nextDir = ship.dir === 'h' ? 'v' : 'h';
    if (FCS.hidden.bsCanPlaceShip(st.myFleet, ship.id, ship.c, ship.r, nextDir, ship.len)) {
      ship.dir = nextDir; FCS.audio.playSfx('select'); hooks.updateUI();
    } else FCS.showToast('呢個位置旋轉會撞邊或重疊，請先點其他格子移位再轉！');
  }
  function bsRandomize() {
    const st = FCS.games.battleship;
    if (!st || st.phase !== 'setup') return;
    st.myFleet = FCS.hidden.bsRandomFleet(); st.selectedShipId = st.myFleet[0].id;
    FCS.audio.playSfx('flip'); hooks.updateUI();
  }
  function bsMarkReady() {
    const st = FCS.games.battleship;
    if (!st || st.phase !== 'setup' || st.myReady) return;
    st.myReady = true; FCS.audio.playSfx('sonar');
    if (st.isP2P && FCS.net.isActive()) {
      FCS.net.send('bs_ready', {});
      if (st.enemyReady) {
        st.phase = 'play';
        st.statusMsg = st.turn === 'me' ? '⚔️ 全艦就緒！輪到你點擊上方敵方雷達開砲！' : '⚔️ 全艦就緒！等待敵方先行開砲…';
        FCS.audio.speakCantonese('海戰開始！');
      } else st.statusMsg = '✅ 我方艦隊已就緒，等待對手完成佈艦…';
    } else {
      st.enemyReady = true; st.phase = 'play';
      st.statusMsg = st.turn === 'me' ? '⚔️ 開戰！點擊上方「敵方雷達」座標開砲！' : '電腦艦隊率先開火…';
      FCS.audio.speakCantonese('海戰開始！');
      if (st.turn === 'enemy') hooks.scheduleAI();
    }
    hooks.updateUI();
  }
  function bsFireAt(c, r) {
    const st = FCS.games.battleship;
    if (!st || st.phase !== 'play' || st.turn !== 'me' || st.waitingReply || st.gameOver) return;
    if (st.myShots[r][c] !== 0) { FCS.showToast('呢格已經開過砲喇！'); return; }
    hooks.clearHint();
    if (st.isP2P && FCS.net.isActive()) {
      st.waitingReply = true;
      st.statusMsg = `🚀 已向 ${'ABCDEFGHIJ'[c]}${r + 1} 發射魚雷，等待命中回報…`;
      FCS.audio.playSfx('sonar'); FCS.net.send('bs_fire', { c, r }); hooks.updateUI(); return;
    }
    const res = FCS.hidden.bsResolveShot(st.enemyFleet, st.myShots, c, r);
    if (!res.valid) return;
    applyBsMyShotResult(st, c, r, res);
    if (!st.gameOver) { st.turn = 'enemy'; hooks.updateUI(); hooks.scheduleAI(); }
  }
  function applyBsMyShotResult(st, c, r, res) {
    st.waitingReply = false;
    const coord = `${'ABCDEFGHIJ'[c]}${r + 1}`, hz = hitZones.bsEnemy;
    const fxX = hz ? hz.x + (c + 0.5) * hz.cell : 150, fxY = hz ? hz.y + (r + 0.5) * hz.cell : 150, cs = hz ? hz.cell : 24;
    if (res.hit) {
      st.myShots[r][c] = res.sunk ? 3 : 2; FCS.audio.playSfx('explosion');
      FCS.fx.spawnElephantStomp(fxX, fxY, cs * 1.4); FCS.fx.spawnCaptureBurst(fxX, fxY, cs * 1.5, true);
      if (res.sunk && res.sunkShip) {
        const sh = res.sunkShip;
        if (!st.enemySunkShips.some(x => x.id === sh.id)) st.enemySunkShips.push(sh);
        FCS.hidden.bsShipCells(sh).forEach(pt => { st.myShots[pt.r][pt.c] = 3; });
        st.enemySunkCount = st.enemySunkShips.length;
        st.statusMsg = `💥 轟沉敵方【${sh.name}】！（${coord}）`;
        FCS.fx.spawnFloatingText(fxX, fxY - 12, `💥 擊沉${sh.name}！`, '#fde047');
        FCS.audio.speakCantonese(`擊沉敵方${sh.name}！`, true);
      } else { st.statusMsg = `🔥 命中敵艦（${coord}）！`; FCS.fx.spawnFloatingText(fxX, fxY - 10, '🔥 命中！', '#f97316'); }
      if (res.allSunk) { st.phase = 'over'; FCS.unlockBadge('admiral_win'); hooks.triggerWin(st, 'p1', '你成功擊沉敵方全部 5 艘軍艦，制霸全海域！'); }
    } else {
      st.myShots[r][c] = 1; FCS.audio.playSfx('splash'); FCS.fx.spawnSplash(fxX, fxY, cs * 1.3, 12);
      st.statusMsg = `💧 射擊 ${coord} 落空激起水花，換對手開火`;
    }
  }
  function applyBsIncomingShot(st, c, r) {
    const res = FCS.hidden.bsResolveShot(st.myFleet, st.enemyShots, c, r);
    const coord = `${'ABCDEFGHIJ'[c]}${r + 1}`, hz = hitZones.bsMy;
    const fxX = hz ? hz.x + (c + 0.5) * hz.cell : 150, fxY = hz ? hz.y + (r + 0.5) * hz.cell : 320, cs = hz ? hz.cell : 24;
    if (res.hit) {
      FCS.audio.playSfx('explosion'); FCS.fx.spawnElephantStomp(fxX, fxY, cs * 1.3);
      if (res.sunk && res.sunkShip) {
        st.mySunkCount = st.myFleet.filter(s => s.sunk).length;
        st.statusMsg = `⚠️ 我方【${res.sunkShip.name}】喺 ${coord} 被擊沉！`;
        FCS.audio.speakCantonese(`我方${res.sunkShip.name}被擊沉！`);
      } else st.statusMsg = `⚠️ 敵方命中我方艦隊（${coord}）！輪到你反擊！`;
    } else {
      FCS.audio.playSfx('splash'); FCS.fx.spawnSplash(fxX, fxY, cs * 1.2, 10);
      st.statusMsg = `🛡️ 敵方射擊 ${coord} 落空！輪到你開砲！`;
    }
    if (res.allSunk) { st.phase = 'over'; hooks.triggerWin(st, 'p2', '我方 5 艘軍艦已全數沉沒，敵方艦隊獲勝！'); }
    else st.turn = 'me';
    return res;
  }

  function gwAskQuestion(qId) {
    const st = FCS.games.guesswho, q = FCS.hidden.GW_QUESTIONS.find(x => x.id === qId);
    if (!st || !q || st.gameOver || st.turn !== 'me' || st.phase !== 'ask') return;
    hooks.clearHint(); st.accuseMode = false;
    if (!st.askedByMe.includes(qId)) st.askedByMe.push(qId);
    FCS.audio.playSfx('select');
    if (st.isP2P && FCS.net.isActive()) {
      st.phase = 'await_answer'; st.history.push({ who: 'me', text: q.text, answer: null });
      st.statusMsg = `已發問：「${q.text}」，等待對手回答 係／唔係…`;
      FCS.net.send('gw_ask', { qId: q.id, text: q.text }); hooks.updateUI(); return;
    }
    const ans = FCS.hidden.gwEvalQuestion(st.enemySecretId, q.id);
    st.history.push({ who: 'me', text: q.text, answer: ans });
    st.statusMsg = `電腦回答：「${q.text}」→ ${ans ? '✅ 係！' : '❌ 唔係！'}`;
    FCS.showToast(`回答：${ans ? '✅ 係！' : '❌ 唔係！'}`);
    FCS.audio.speakCantonese(ans ? '係呀！' : '唔係喎！');
    st.turn = 'enemy'; st.phase = 'wait_enemy'; hooks.updateUI(); hooks.scheduleAI();
  }
  function gwRespondToEnemyQuestion(ansBool) {
    const st = FCS.games.guesswho; if (!st || !st.pendingQuestion) return;
    const pq = st.pendingQuestion; st.pendingQuestion = null;
    document.getElementById('gwAnswerBanner').classList.add('hidden');
    st.history.push({ who: 'enemy', text: pq.text, answer: ansBool });
    FCS.audio.playSfx('flip');
    if (st.isP2P && FCS.net.isActive()) FCS.net.send('gw_answer', { qId: pq.qId, text: pq.text, answer: ansBool });
    st.turn = 'me'; st.phase = 'ask';
    st.statusMsg = `你已回答「${ansBool ? '✅ 係' : '❌ 唔係'}」；現在輪到你發問或指認！`;
    hooks.updateUI();
  }
  function gwSubmitAccusation(charId) {
    const st = FCS.games.guesswho, ch = FCS.hidden.GW_CHARS[charId];
    if (!st || !ch || st.gameOver || st.turn !== 'me' || st.phase !== 'ask') return;
    st.accuseMode = false; hooks.clearHint();
    if (st.isP2P && FCS.net.isActive()) {
      st.phase = 'await_answer'; st.statusMsg = `🎯 已向對手終極指認「${ch.name}」，等待揭曉…`;
      FCS.net.send('gw_accuse', { charId, charName: ch.name }); hooks.updateUI(); return;
    }
    const correct = charId === st.enemySecretId;
    st.revealedEnemyId = st.enemySecretId; st.phase = 'over';
    const realName = FCS.hidden.GW_CHARS[st.enemySecretId].name;
    if (correct) { FCS.unlockBadge('detective_win'); hooks.triggerWin(st, 'p1', `🎯 神探破案！你成功指認出電腦嘅秘密角色「${realName}」！`); }
    else hooks.triggerWin(st, 'p2', `可惜指認「${ch.name}」錯咗！電腦嘅秘密角色其實係「${realName}」！`);
  }

  function jqRandomize() {
    const st = FCS.games.junqi; if (!st || st.phase !== 'setup') return;
    const enemyKeep = st.pieces.filter(p => p.side === 'enemy');
    st.pieces = [...FCS.hidden.jqRandomFormation('me'), ...enemyKeep];
    st.selected = null; FCS.audio.playSfx('flip'); hooks.updateUI();
  }
  function jqMarkReady() {
    const st = FCS.games.junqi; if (!st || st.phase !== 'setup' || st.myReady) return;
    st.myReady = true; st.selected = null; FCS.audio.playSfx('select');
    if (st.isP2P && FCS.net.isActive()) {
      const coords = st.pieces.filter(p => p.side === 'me').map(p => ({ id: p.id, c: p.c, r: p.r }));
      FCS.net.send('jq_ready', { coords });
      if (st.enemyReady) { st.phase = 'play'; st.statusMsg = st.turn === 'me' ? '⚔️ 兩軍列陣完畢！輪到你進攻！' : '⚔️ 兩軍列陣完畢！等待敵軍先行…'; }
      else st.statusMsg = '✅ 我方排陣完成，等待對手排陣…';
    } else {
      st.enemyReady = true; st.phase = 'play';
      st.statusMsg = st.turn === 'me' ? '⚔️ 開戰！點擊綠色己方棋子移動或進攻暗棋！' : '敵軍先行…';
      if (st.turn === 'enemy') hooks.scheduleAI();
    }
    hooks.updateUI();
  }
  function jqApplyCombatOutcome(st, attSide, from, to, attType, defType, outcome) {
    const att = FCS.hidden.jqPieceAt(st.pieces, from.c, from.r);
    const def = FCS.hidden.jqPieceAt(st.pieces, to.c, to.r);
    const aLbl = (FCS.hidden.JQ_MAP[attType] && FCS.hidden.JQ_MAP[attType].label) || attType;
    const dLbl = (FCS.hidden.JQ_MAP[defType] && FCS.hidden.JQ_MAP[defType].label) || defType;
    const hz = hitZones.jqGrid, fxX = hz ? hz.x + (to.c + 0.5) * hz.cellW : 160, fxY = hz ? hz.y + (to.r + 0.5) * hz.cellH : 160;
    if (outcome === 'flag') {
      if (def) st.pieces = st.pieces.filter(p => p !== def);
      if (att) { att.c = to.c; att.r = to.r; att.revealed = true; }
      st.lastCombat = `🚩 ${aLbl} 奪取敵方軍旗！`; FCS.audio.playSfx('explosion'); FCS.fx.spawnCaptureBurst(fxX, fxY, 44, attSide === 'me');
      st.phase = 'over';
      if (attSide === 'me') { FCS.unlockBadge('general_win'); hooks.triggerWin(st, 'p1', `🚩 我方【${aLbl}】成功攻陷敵方軍旗，大獲全勝！`); }
      else hooks.triggerWin(st, 'p2', `🚩 敵方【${aLbl}】奪取了我方軍旗！`);
      return;
    }
    if (outcome === 'att_win') {
      if (def) st.pieces = st.pieces.filter(p => p !== def);
      if (att) { att.c = to.c; att.r = to.r; att.type = attType; att.revealed = true; }
      st.lastCombat = `⚔️ ${aLbl} 擊敗 ${dLbl}！`; FCS.audio.playSfx('capture'); FCS.fx.spawnCaptureBurst(fxX, fxY, 36, attSide === 'me');
    } else if (outcome === 'def_win') {
      if (att) st.pieces = st.pieces.filter(p => p !== att);
      if (def) { def.type = defType; def.revealed = true; }
      st.lastCombat = `🛡️ ${dLbl} 守住陣地擊退 ${aLbl}！`; FCS.audio.playSfx('stomp');
    } else {
      if (att) st.pieces = st.pieces.filter(p => p !== att);
      if (def) st.pieces = st.pieces.filter(p => p !== def);
      st.lastCombat = `💥 ${aLbl} 與 ${dLbl} 同歸於盡！`; FCS.audio.playSfx('explosion'); FCS.fx.spawnCaptureBurst(fxX, fxY, 42, true);
    }
    const nextSide = attSide === 'me' ? 'enemy' : 'me';
    if (!st.isP2P && !FCS.hidden.jqHasAnyMove(st, nextSide)) {
      st.phase = 'over'; hooks.triggerWin(st, attSide === 'me' ? 'p1' : 'p2', `${nextSide === 'enemy' ? '敵軍' : '我軍'}已無可動棋子！`); return;
    }
    st.turn = nextSide;
  }

  function mmPickColor(cid) {
    const st = FCS.games.mastermind; if (!st || st.gameOver) return;
    FCS.audio.playSfx('select');
    if (st.phase === 'setup') { if (st.myReady) return; if (st.mySecret.length >= 4) st.mySecret = []; st.mySecret.push(cid); hooks.updateUI(); return; }
    if (st.phase === 'play' && st.turn === 'me' && !st.waitingFeedback && st.currentDraft.length < 4) { st.currentDraft.push(cid); hooks.updateUI(); }
  }
  function mmBackspace() {
    const st = FCS.games.mastermind; if (!st || st.gameOver) return;
    FCS.audio.playSfx('select');
    if (st.phase === 'setup' && !st.myReady) st.mySecret.pop();
    else if (st.phase === 'play' && st.turn === 'me' && !st.waitingFeedback) st.currentDraft.pop();
    hooks.updateUI();
  }
  function mmRandomize() {
    const st = FCS.games.mastermind; if (!st || st.gameOver) return;
    FCS.audio.playSfx('flip');
    if (st.phase === 'setup' && !st.myReady) st.mySecret = FCS.hidden.mmRandomCode();
    else if (st.phase === 'play' && st.turn === 'me' && !st.waitingFeedback) st.currentDraft = FCS.hidden.mmRandomCode();
    hooks.updateUI();
  }
  function mmSubmit() {
    const st = FCS.games.mastermind; if (!st || st.gameOver) return;
    hooks.clearHint();
    if (st.phase === 'setup') {
      if (st.mySecret.length < 4) { FCS.showToast('請先揀齊 4 粒秘密密碼珠！'); return; }
      st.myReady = true; FCS.audio.playSfx('select');
      if (st.isP2P && FCS.net.isActive()) {
        FCS.net.send('mm_ready', {});
        if (st.enemyReady) { st.phase = 'play'; st.statusMsg = st.turn === 'me' ? '🔐 雙方鎖定密碼！輪到你輸入 4 粒色珠破譯！' : '🔐 雙方鎖定密碼！等待對方先行猜測…'; }
        else st.statusMsg = '✅ 我方密碼已鎖定，等待對方設定密碼…';
      } else {
        st.enemyReady = true; st.phase = 'play';
        st.statusMsg = '🔐 開始破譯！點下方色珠輸入 4 粒猜測，⚫色位全對 ⚪色對位錯';
        if (st.turn === 'enemy') hooks.scheduleAI();
      }
      hooks.updateUI(); return;
    }
    if (st.phase === 'play' && st.turn === 'me' && !st.waitingFeedback) {
      if (st.currentDraft.length < 4) { FCS.showToast('請揀齊 4 粒彩色珠再按提交！'); return; }
      const guess = st.currentDraft.slice(); st.currentDraft = [];
      if (st.isP2P && FCS.net.isActive()) {
        st.waitingFeedback = true; st.statusMsg = '📡 已傳送猜測，正在由對手端自動核對黑白釘…';
        FCS.net.send('mm_guess', { guess }); hooks.updateUI(); return;
      }
      const fb = FCS.hidden.mmEvaluate(st.enemySecret, guess);
      st.myGuesses.push({ guess, exact: fb.exact, colorOnly: fb.colorOnly });
      FCS.audio.playSfx(fb.exact === 4 ? 'crack' : 'stone');
      if (fb.exact === 4) {
        st.phase = 'over'; st.revealedEnemySecret = st.enemySecret.slice(); FCS.unlockBadge('codebreaker_win');
        hooks.triggerWin(st, 'p1', `🔐 破譯成功！你只用咗 ${st.myGuesses.length} 回合就破解電腦密碼！`); return;
      }
      st.statusMsg = `第 ${st.myGuesses.length} 猜：${fb.exact}⚫（全對） ${fb.colorOnly}⚪（位錯）`;
      st.turn = 'enemy'; hooks.updateUI(); hooks.scheduleAI();
    }
  }

  /* ==================== CANVAS TAP ROUTER (HIDDEN + PARTY2) ==================== */
  function handleSpecialCanvasTap(x, y) {
    const gk = FCS.currentGame, st = FCS.games[gk];
    if (!st || st.gameOver) return false;

    if (gk === 'uno') {
      const hz = FCS.renderParty2.getUnoHitZones();
      if (hz.deck && x >= hz.deck.x && x <= hz.deck.x + hz.deck.w && y >= hz.deck.y && y <= hz.deck.y + hz.deck.h) {
        localUnoDraw(); return true;
      }
      for (let i = hz.hand.length - 1; i >= 0; i--) {
        const z = hz.hand[i];
        if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
          localUnoClickCard(z.cardId); return true;
        }
      }
      return true;
    }

    if (gk === 'minesweeper') {
      const hz = FCS.renderParty2.getMsHitZone();
      if (hz && x >= hz.x && x < hz.x + hz.size && y >= hz.y && y < hz.y + hz.size) {
        const c = Math.floor((x - hz.x) / hz.cell);
        const r = Math.floor((y - hz.y) / hz.cell);
        executeMinesweeperTap(c, r);
      }
      return true;
    }

    if (gk === 'quickdraw') return true; // handled by pointer down/move/up stroke handler

    if (gk === 'battleship') {
      if (st.phase === 'setup' && hitZones.bsMy) {
        const hz = hitZones.bsMy;
        if (x >= hz.x && x < hz.x + hz.size && y >= hz.y && y < hz.y + hz.size) {
          const c = Math.floor((x - hz.x) / hz.cell), r = Math.floor((y - hz.y) / hz.cell);
          const hitShip = st.myFleet.find(s => FCS.hidden.bsShipCells(s).some(pt => pt.c === c && pt.r === r));
          if (hitShip) {
            st.selectedShipId = hitShip.id; FCS.audio.playSfx('select');
            st.statusMsg = `已選取【${hitShip.name} (${hitShip.len}格)】：點其他空格移動或按「🔄 旋轉」`;
            hooks.updateUI(); return true;
          }
          const sel = st.myFleet.find(s => s.id === st.selectedShipId);
          if (sel && FCS.hidden.bsCanPlaceShip(st.myFleet, sel.id, c, r, sel.dir, sel.len)) {
            sel.c = c; sel.r = r; FCS.audio.playSfx('walk'); hooks.updateUI();
          } else FCS.showToast('呢個位置放唔落，請點其他空格或先旋轉軍艦');
          return true;
        }
      } else if (st.phase === 'play' && hitZones.bsEnemy) {
        const hz = hitZones.bsEnemy;
        if (x >= hz.x && x < hz.x + hz.size && y >= hz.y && y < hz.y + hz.size) {
          bsFireAt(Math.floor((x - hz.x) / hz.cell), Math.floor((y - hz.y) / hz.cell));
          return true;
        }
      }
      return true;
    }

    if (gk === 'guesswho') {
      for (const z of hitZones.gwCards) {
        if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
          if (st.accuseMode) {
            if (!st.myFlipped[z.id]) gwSubmitAccusation(z.id);
            else FCS.showToast('請點選未反低嘅人物作終極指認！');
            return true;
          }
          st.myFlipped[z.id] = !st.myFlipped[z.id]; FCS.audio.playSfx('flip'); hooks.updateUI(); return true;
        }
      }
      return true;
    }

    if (gk === 'junqi' && hitZones.jqGrid) {
      const hz = hitZones.jqGrid;
      const c = Math.floor((x - hz.x) / hz.cellW), r = Math.floor((y - hz.y) / hz.cellH);
      if (c < 0 || c >= hz.cols || r < 0 || r >= hz.rows) return true;
      if (st.phase === 'setup') {
        if (st.myReady) return true;
        const clicked = FCS.hidden.jqPieceAt(st.pieces, c, r);
        if (!clicked || clicked.side !== 'me') return true;
        if (!st.selected) { st.selected = { c, r }; FCS.audio.playSfx('select'); hooks.updateUI(); return true; }
        const first = FCS.hidden.jqPieceAt(st.pieces, st.selected.c, st.selected.r);
        if (first && first !== clicked) {
          const validPos = (p, tc, tr) => (p.type === 'F' ? (tr === 7 && (tc === 2 || tc === 3)) : (p.type === 'M' ? tr >= 6 : true));
          if (validPos(first, clicked.c, clicked.r) && validPos(clicked, first.c, first.r)) {
            const tc = first.c, tr = first.r; first.c = clicked.c; first.r = clicked.r; clicked.c = tc; clicked.r = tr;
            FCS.audio.playSfx('walk');
          } else FCS.showToast('軍旗必須留喺底排大本營，地雷必須放喺最後兩排！');
        }
        st.selected = null; hooks.updateUI(); return true;
      }
      if (st.phase === 'play' && st.turn === 'me' && !st.waitingReply) {
        if (st.selected) {
          const mv = (st.validMoves || []).find(m => m.c === c && m.r === r);
          if (mv) {
            const pc = FCS.hidden.jqPieceAt(st.pieces, st.selected.c, st.selected.r);
            if (pc) {
              const from = { c: pc.c, r: pc.r }, to = { c: mv.c, r: mv.r };
              st.selected = null; st.validMoves = []; hooks.clearHint();
              if (!mv.attack) {
                pc.c = to.c; pc.r = to.r; FCS.audio.playSfx('walk'); st.turn = 'enemy';
                if (st.isP2P && FCS.net.isActive()) FCS.net.send('jq_move', { from, to }); else hooks.scheduleAI();
                hooks.updateUI(); return true;
              }
              if (st.isP2P && FCS.net.isActive()) {
                st.waitingReply = true; st.statusMsg = '⚔️ 交戰中，正在揭曉勝負…';
                FCS.net.send('jq_attack', { from, to, attType: pc.type }); hooks.updateUI(); return true;
              }
              const def = FCS.hidden.jqPieceAt(st.pieces, to.c, to.r);
              if (def) {
                const outcome = FCS.hidden.jqResolveCombat(pc.type, def.type);
                jqApplyCombatOutcome(st, 'me', from, to, pc.type, def.type, outcome);
                hooks.updateUI(); if (!st.gameOver && st.turn === 'enemy') hooks.scheduleAI();
              }
              return true;
            }
          }
        }
        const mine = FCS.hidden.jqPieceAt(st.pieces, c, r);
        if (mine && mine.side === 'me') { st.selected = { c, r }; st.validMoves = FCS.hidden.jqGetValidMoves(st, mine); FCS.audio.playSfx('select'); }
        else { st.selected = null; st.validMoves = []; }
        hooks.updateUI();
      }
      return true;
    }

    if (gk === 'mastermind') {
      if (st.phase === 'play' && st.turn === 'me' && st.currentDraft.length > 0) {
        for (const z of hitZones.mmSlots) {
          if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h && z.slot < st.currentDraft.length) {
            st.currentDraft.splice(z.slot, 1); FCS.audio.playSfx('select'); hooks.updateUI(); return true;
          }
        }
      }
      return true;
    }
    return false;
  }

  /* ==================== OFFLINE AI EXECUTION (HIDDEN + UNO + MINESWEEPER) ==================== */
  function runSpecialAITurn(gk, level) {
    const st = FCS.games[gk];
    if (!st || st.gameOver) return;

    if (gk === 'uno') {
      const seat = st.turn;
      const choice = FCS.party2.aiChooseUno(st, seat, level);
      if (choice.action === 'play') applyUnoPlay(seat, choice.card.id, choice.chosenColor);
      else applyUnoDraw(seat);
      return;
    }

    if (gk === 'minesweeper') {
      const pt = FCS.party2.aiChooseMinesweeper(st, level);
      if (pt) executeMinesweeperTap(pt.c, pt.r);
      return;
    }

    if (st.isP2P || st.turn !== 'enemy') return;
    if (gk === 'battleship' && st.phase === 'play') {
      const shot = FCS.hidden.aiChooseBattleship(st, level);
      if (shot) applyBsIncomingShot(st, shot.c, shot.r);
      hooks.updateUI();
    } else if (gk === 'guesswho' && st.phase === 'wait_enemy') {
      const act = FCS.hidden.aiChooseGuessWho(st, level);
      if (act.action === 'accuse') {
        const ch = FCS.hidden.GW_CHARS[act.charId], correct = act.charId === st.mySecretId;
        st.revealedEnemyId = st.enemySecretId; st.phase = 'over';
        if (correct) hooks.triggerWin(st, 'p2', `🤖 電腦成功估中你嘅秘密角色「${ch.name}」！`);
        else { FCS.unlockBadge('detective_win'); hooks.triggerWin(st, 'p1', `🎉 電腦估錯咗「${ch.name}」，你嘅秘密角色安全過關，你贏啦！`); }
      } else {
        const q = FCS.hidden.GW_QUESTIONS.find(x => x.id === act.qId);
        st.askedByAi.push(act.qId);
        const ans = FCS.hidden.gwEvalQuestion(st.mySecretId, act.qId);
        FCS.hidden.GW_CHARS.forEach((c, idx) => { if (st.aiRemaining[idx] && Boolean(q.test(c)) !== ans) st.aiRemaining[idx] = false; });
        st.history.push({ who: 'enemy', text: q.text, answer: ans });
        st.turn = 'me'; st.phase = 'ask';
        st.statusMsg = `電腦問：「${q.text}」→ 系統自動答【${ans ? '係' : '唔係'}】。輪到你發問！`;
        hooks.updateUI();
      }
    } else if (gk === 'junqi' && st.phase === 'play') {
      const mv = FCS.hidden.aiChooseJunqi(st, level);
      if (!mv) { st.phase = 'over'; hooks.triggerWin(st, 'p1', '敵軍已無子可動，我軍獲勝！'); return; }
      if (!mv.attack) { mv.piece.c = mv.to.c; mv.piece.r = mv.to.r; FCS.audio.playSfx('walk'); st.turn = 'me'; st.statusMsg = '敵軍調動部隊完畢，輪到你行動！'; }
      else {
        const def = FCS.hidden.jqPieceAt(st.pieces, mv.to.c, mv.to.r);
        if (def) jqApplyCombatOutcome(st, 'enemy', mv.from, mv.to, mv.piece.type, def.type, FCS.hidden.jqResolveCombat(mv.piece.type, def.type));
      }
      hooks.updateUI();
    } else if (gk === 'mastermind' && st.phase === 'play') {
      const guess = FCS.hidden.aiChooseMastermind(st, level);
      const fb = FCS.hidden.mmEvaluate(st.mySecret, guess);
      st.enemyGuesses.push({ guess, exact: fb.exact, colorOnly: fb.colorOnly });
      if (fb.exact === 4) { st.phase = 'over'; st.revealedEnemySecret = st.enemySecret.slice(); hooks.triggerWin(st, 'p2', `🤖 電腦喺第 ${st.enemyGuesses.length} 回合破譯了你嘅秘密密碼！`); return; }
      if (st.myGuesses.length >= FCS.hidden.MM_MAX_ROUNDS && st.enemyGuesses.length >= FCS.hidden.MM_MAX_ROUNDS) {
        st.phase = 'over'; st.revealedEnemySecret = st.enemySecret.slice();
        const myBest = st.myGuesses.reduce((m, g) => Math.max(m, g.exact * 3 + g.colorOnly), 0);
        const enBest = st.enemyGuesses.reduce((m, g) => Math.max(m, g.exact * 3 + g.colorOnly), 0);
        hooks.triggerWin(st, myBest > enBest ? 'p1' : (enBest > myBest ? 'p2' : 'draw'), '10 回合結束，按最接近程度結算勝負！'); return;
      }
      st.turn = 'me'; st.statusMsg = `電腦猜中 ${fb.exact}⚫ ${fb.colorOnly}⚪，輪到你輸入第 ${st.myGuesses.length + 1} 輪猜測！`;
      hooks.updateUI();
    }
  }

  /* ==================== LOST CITIES P2P BRIDGE ==================== */
  function sendLostCitiesAction(action, card) {
    if (!isP2PActiveFor('lostcities')) return;
    FCS.net.send('lc_action', { action, card });
  }
  function sendLostCitiesDraw(source) {
    if (!isP2PActiveFor('lostcities')) return false;
    const st = FCS.games.lostcities;
    if (source === 'deck') {
      if (FCS.net.isHost()) {
        if (st.deck.length === 0) return true;
        const drawn = st.deck.pop();
        finishLocalLcP2PDraw(st, drawn, st.deck.length);
        FCS.net.send('lc_draw_done', { source: 'deck', deckLeft: st.deck.length });
      } else {
        st.waitingDeck = true; st.lastActionText = '📡 正在從房主牌庫抽牌…';
        FCS.net.send('lc_req_deck', {}); hooks.updateUI();
      }
      return true;
    } else {
      if (source === st.justDiscardedSuit) { FCS.showToast('規則提示：唔可以即刻抽返啱啱棄落去嗰張牌！'); return true; }
      const pile = st.discards[source]; if (!pile || !pile.length) return true;
      const drawn = pile.pop();
      finishLocalLcP2PDraw(st, drawn, st.deck.length);
      FCS.net.send('lc_draw_done', { source, deckLeft: st.deck.length });
      return true;
    }
  }
  function finishLocalLcP2PDraw(st, drawnCard, deckLeft) {
    st.waitingDeck = false; st.hands.p1.push(drawnCard); FCS.party.lcSortHand(st.hands.p1);
    st.justDiscardedSuit = null; st.phase = 'play'; st.handHidden = false; FCS.audio.playSfx('card');
    if (deckLeft <= 0) {
      const s1 = FCS.party.lcTotalScore(st.expeditions.p1), s2 = FCS.party.lcTotalScore(st.expeditions.p2);
      hooks.triggerWin(st, s1 > s2 ? 'p1' : (s2 > s1 ? 'p2' : 'draw'), `抽牌堆耗盡！我方 ${s1} 分 vs 對手 ${s2} 分。`); return;
    }
    st.turn = 'p2'; st.lastActionText = '等待對手出牌…（雙機聯機：你嘅手牌保持開啟）'; hooks.updateUI();
  }

  /* ==================== 🤝 UNDO & DRAW NEGOTIATION ==================== */
  function requestP2PUndo() {
    if (!FCS.net.isActive()) return false;
    const myName = (FCS.getProfiles().p1 && FCS.getProfiles().p1.name) || '對手';
    FCS.net.broadcast('p2p_undo_req', { fromName: myName });
    FCS.showToast('🤝 已向對方發送悔棋請求，等待回覆…');
    return true;
  }
  function requestP2PDraw() {
    if (!FCS.net.isActive()) return false;
    const myName = (FCS.getProfiles().p1 && FCS.getProfiles().p1.name) || '對手';
    FCS.net.broadcast('p2p_draw_req', { fromName: myName });
    FCS.showToast('🤝 已向對方提議和局，等待回覆…');
    return true;
  }
  function respondNegotiation(accept) {
    if (!pendingNeg) return;
    const neg = pendingNeg; pendingNeg = null;
    document.getElementById('p2pNegotiateBanner').classList.add('hidden');
    if (neg.kind === 'undo') {
      FCS.net.broadcast('p2p_undo_res', { accept });
      if (accept && hooks.performDirectUndo) {
        hooks.performDirectUndo();
        broadcastBoardSnapshot(FCS.currentGame, FCS.getActiveState());
        FCS.showToast('✅ 已同意對方悔棋一步');
      }
    } else if (neg.kind === 'draw') {
      FCS.net.broadcast('p2p_draw_res', { accept });
      if (accept) hooks.triggerWin(FCS.getActiveState(), 'draw', '🤝 雙方協商同意和局！');
    }
  }

  /* ==================== INCOMING P2P MESSAGE ROUTER ==================== */
  function handleIncomingP2P(type, p) {
    if (type === '__guest_joined') {
      syncP2PModalUI();
      FCS.unlockBadge('p2p_captain');
      FCS.audio.playSfx('badge');
      const targetG = FCS.net.getRoomGame() || FCS.currentGame;
      hostSwitchRoomGame(targetG);
      document.getElementById('p2pModal').classList.remove('open');
      FCS.showToast(`🟢 ${p.guest.avatar} ${p.guest.name} 已加入房間（${FCS.net.getConnectedCount()}/${FCS.net.MAX_DEVICES} 人）！`);
      return;
    }
    if (type === '__connected_as_guest') {
      syncP2PModalUI();
      FCS.unlockBadge('p2p_captain');
      FCS.audio.playSfx('badge');
      document.getElementById('p2pModal').classList.remove('open');
      FCS.showToast(`🟢 已連線房間 ${FCS.net.getRoomCode()}（${FCS.net.getConnectedCount()}/${FCS.net.MAX_DEVICES} 人 · 你係 ${p.seatIdx + 1}號位）！`);
      return;
    }
    if (type === '__host_lost') {
      syncP2PModalUI();
      FCS.showToast('⚠️ 房主已掉線或離開房間，可按頂部聯機掣重連或重新開房');
      return;
    }

    // Live Emoji Sticker
    if (type === 'p2p_emoji') {
      spawnEmojiBubble(p.emoji || '👍', p.label || '', p.senderName || '玩家');
      return;
    }

    // Undo / Draw Negotiation
    if (type === 'p2p_undo_req' || type === 'p2p_draw_req') {
      pendingNeg = { kind: type === 'p2p_undo_req' ? 'undo' : 'draw', fromName: p.fromName || '對手' };
      document.getElementById('p2pNegText').textContent = pendingNeg.kind === 'undo'
        ? `🤝 ${pendingNeg.fromName} 請求悔棋一步，是否同意？`
        : `🤝 ${pendingNeg.fromName} 提議和局，是否同意？`;
      document.getElementById('p2pNegotiateBanner').classList.remove('hidden');
      FCS.audio.playSfx('select');
      return;
    }
    if (type === 'p2p_undo_res') {
      if (p.accept) {
        if (hooks.performDirectUndo) hooks.performDirectUndo();
        FCS.showToast('✅ 對手同意悔棋！已退回上一步');
      } else FCS.showToast('❌ 對手拒絕了悔棋請求');
      return;
    }
    if (type === 'p2p_draw_res') {
      if (p.accept) hooks.triggerWin(FCS.getActiveState(), 'draw', '🤝 雙方協商同意和局！');
      else FCS.showToast('❌ 對手希望繼續對決，婉拒和局');
      return;
    }

    // Room-Wide Game Switch & Rematch
    if (type === 'p2p_switch_game' || type === 'rematch_req') {
      FCS.unlockBadge('p2p_captain');
      startSyncedP2PGame(p.game || FCS.currentGame, false, p);
      document.getElementById('p2pModal').classList.remove('open');
      FCS.showToast(type === 'rematch_req' ? '🔄 開始再戰一局！' : `📡 全房切換至：${FCS.GAME_META[p.game || FCS.currentGame].short}`);
      return;
    }

    // Universal Board State Sync (All 16 Open-Board Games!)
    if (type === 'p2p_state_sync' && p.game && p.state) {
      if (FCS.currentGame !== p.game && hooks.switchGame) hooks.switchGame(p.game, true);
      const st = FCS.games[p.game];
      if (st) {
        Object.assign(st, p.state);
        st.isP2P = true;
        st.selectedId = null; st.validMoves = [];
        if (p.sfx) FCS.audio.playSfx(p.sfx);
        if (p.toast) FCS.showToast(p.toast);
        if (st.gameOver && st.winner) {
          document.getElementById('victoryTitle').textContent = st.winner === 'draw' ? '🤝 雙方和局！' : '🏆 對局分出勝負！';
          document.getElementById('victoryReason').textContent = '聯機棋局結束！可按「📸 儲存戰果圖」或「🔄 再戰一局」';
          document.getElementById('btnVictoryRematch').classList.remove('hidden');
          document.getElementById('victoryModal').classList.add('open');
        }
        hooks.updateUI();
      }
      return;
    }

    // --- UNO Multi-Device P2P ---
    if (type === 'uno_state_private') {
      const st = FCS.games.uno;
      if (!st) return;
      st.playerCount = p.playerCount;
      st.discard = p.discard || st.discard;
      st.deck = Array.from({ length: p.deckCount || 0 }, (_, i) => ({ id: `ph_${i}` }));
      st.activeColor = p.activeColor;
      st.handCounts = p.handCounts;
      st.turn = p.turn;
      st.direction = p.direction;
      st.unoCallout = p.unoCallout;
      st.lastEvent = p.lastEvent;
      st.hands[p.mySeat] = p.myHand || [];
      if (p.gameOver && !st.gameOver) {
        hooks.triggerWin(st, p.winner, st.lastEvent || '彩虹接龍分出勝負！');
      } else {
        FCS.audio.playSfx('card');
        hooks.updateUI();
      }
      return;
    }
    if (type === 'uno_guest_play' && FCS.net.isHost()) {
      applyUnoPlay(p.seat, p.cardId, p.chosenColor); return;
    }
    if (type === 'uno_guest_draw' && FCS.net.isHost()) {
      applyUnoDraw(p.seat); return;
    }

    // --- Quick Draw Multi-Device P2P ---
    if (type === 'qd_round_sync') {
      const st = FCS.games.quickdraw;
      if (!st) return;
      st.playerCount = p.playerCount; st.roundNum = p.roundNum; st.totalRounds = p.totalRounds;
      st.drawerIdx = p.drawerIdx; st.turn = p.drawerIdx;
      st.category = p.category; st.word = p.word; st.choices = p.choices || [];
      st.scores = p.scores || st.scores; st.strokes = []; st.roundStartTs = Date.now();
      st.lastEvent = p.lastEvent;
      hooks.updateUI(); return;
    }
    if (type === 'qd_stroke_start') {
      const st = FCS.games.quickdraw; if (!st) return;
      st.strokes.push({ color: p.color, size: p.size, pts: [p.pt] }); return;
    }
    if (type === 'qd_stroke_pt') {
      const st = FCS.games.quickdraw; if (!st || !st.strokes.length) return;
      st.strokes[st.strokes.length - 1].pts.push(p.pt); return;
    }
    if (type === 'qd_clear') {
      const st = FCS.games.quickdraw; if (!st) return;
      st.strokes = []; return;
    }
    if (type === 'qd_guess' && FCS.net.isHost()) {
      const st = FCS.games.quickdraw; if (!st || st.gameOver) return;
      if (String(p.text || '').trim() === st.word) {
        const gSeat = p.seat || 1;
        st.scores[gSeat] = (st.scores[gSeat] || 0) + 20;
        st.scores[st.drawerIdx] = (st.scores[st.drawerIdx] || 0) + 10;
        FCS.audio.playSfx('combo');
        st.lastEvent = `🎉 ${gSeat + 1}號玩家估中【${st.word}】！（+20 分）`;
        FCS.showToast(st.lastEvent);
        FCS.net.send('qd_correct', { word: st.word, guesserSeat: gSeat, scores: st.scores.slice() });
        setTimeout(() => startNextQdRound(true), 1200);
        hooks.updateUI();
      }
      return;
    }
    if (type === 'qd_correct') {
      const st = FCS.games.quickdraw; if (!st) return;
      st.scores = p.scores || st.scores;
      st.word = p.word;
      FCS.audio.playSfx('combo');
      FCS.showToast(`🎉 估中啦！答案係【${p.word}】！`);
      hooks.updateUI(); return;
    }

    // --- Battleship / Guess Who / Junqi / Mastermind / Lost Cities ---
    if (type === 'bs_ready') {
      const st = FCS.games.battleship; if (!st) return;
      st.enemyReady = true;
      if (st.myReady && st.phase === 'setup') { st.phase = 'play'; st.statusMsg = st.turn === 'me' ? '⚔️ 雙方佈艦完成！輪到你開砲！' : '⚔️ 雙方佈艦完成！等待對手開砲…'; FCS.audio.speakCantonese('海戰開始！'); }
      else FCS.showToast('對手已完成佈艦，快按「✅ 準備就緒」！');
      hooks.updateUI(); return;
    }
    if (type === 'bs_fire') {
      const st = FCS.games.battleship; if (!st) return;
      const res = applyBsIncomingShot(st, p.c, p.r);
      FCS.net.send('bs_result', { c: p.c, r: p.r, hit: res.hit, sunk: res.sunk, sunkShip: res.sunkShip, allSunk: res.allSunk });
      hooks.updateUI(); return;
    }
    if (type === 'bs_result') {
      const st = FCS.games.battleship; if (!st) return;
      applyBsMyShotResult(st, p.c, p.r, p); if (!st.gameOver) st.turn = 'enemy'; hooks.updateUI(); return;
    }
    if (type === 'gw_ask') {
      const st = FCS.games.guesswho; if (!st) return;
      st.pendingQuestion = { qId: p.qId, text: p.text }; st.phase = 'answer_enemy';
      const myCh = FCS.hidden.GW_CHARS[st.mySecretId], truth = FCS.hidden.gwEvalQuestion(st.mySecretId, p.qId);
      document.getElementById('gwAnswerPromptText').textContent = `🕵️ 對手問：「${p.text}」`;
      document.getElementById('gwAnswerSecretHint').textContent = `（提示：你的秘密角色「${myCh.name}」實際係 → ${truth ? '✅ 係' : '❌ 唔係'}）`;
      document.getElementById('gwAnswerBanner').classList.remove('hidden'); FCS.audio.playSfx('select'); hooks.updateUI(); return;
    }
    if (type === 'gw_answer') {
      const st = FCS.games.guesswho; if (!st) return;
      const last = st.history[st.history.length - 1];
      if (last && last.who === 'me' && last.answer === null) last.answer = Boolean(p.answer);
      else st.history.push({ who: 'me', text: p.text, answer: Boolean(p.answer) });
      st.turn = 'enemy'; st.phase = 'wait_enemy';
      st.statusMsg = `對手答「${p.text}」→ ${p.answer ? '✅ 係！' : '❌ 唔係！'}（快點牌面反低排除）`;
      FCS.showToast(`對手回答：${p.answer ? '✅ 係！' : '❌ 唔係！'}`); hooks.updateUI(); return;
    }
    if (type === 'gw_accuse') {
      const st = FCS.games.guesswho; if (!st) return;
      const correct = p.charId === st.mySecretId;
      FCS.net.send('gw_accuse_result', { correct, guessedId: p.charId, actualId: st.mySecretId });
      st.phase = 'over';
      const myName = FCS.hidden.GW_CHARS[st.mySecretId].name;
      if (correct) hooks.triggerWin(st, 'p2', `對手成功指認出你嘅秘密角色「${myName}」！`);
      else { FCS.unlockBadge('detective_win'); hooks.triggerWin(st, 'p1', `🎉 對手指認「${p.charName}」錯咗，你嘅秘密角色「${myName}」安全過關！`); }
      return;
    }
    if (type === 'gw_accuse_result') {
      const st = FCS.games.guesswho; if (!st) return;
      st.revealedEnemyId = p.actualId; st.phase = 'over';
      const realName = FCS.hidden.GW_CHARS[p.actualId].name;
      if (p.correct) { FCS.unlockBadge('detective_win'); hooks.triggerWin(st, 'p1', `🎯 神探破案！你成功指認出對手嘅秘密角色「${realName}」！`); }
      else hooks.triggerWin(st, 'p2', `可惜指認錯咗！對手嘅秘密角色其實係「${realName}」！`);
      return;
    }
    if (type === 'jq_ready') {
      const st = FCS.games.junqi; if (!st) return;
      st.enemyReady = true;
      const mine = st.pieces.filter(x => x.side === 'me');
      const enemies = (p.coords || []).map((pt, i) => {
        const m = FCS.hidden.jqMirrorCoord(pt.c, pt.r);
        return { id: `en_${i}`, side: 'enemy', type: '?', c: m.c, r: m.r, revealed: false };
      });
      st.pieces = [...mine, ...enemies];
      if (st.myReady && st.phase === 'setup') { st.phase = 'play'; st.statusMsg = st.turn === 'me' ? '⚔️ 兩軍開戰！輪到你進攻！' : '⚔️ 兩軍開戰！等待敵軍先行…'; }
      else FCS.showToast('對手已排陣完畢，快按「✅ 排陣完成開戰」！');
      hooks.updateUI(); return;
    }
    if (type === 'jq_move') {
      const st = FCS.games.junqi; if (!st) return;
      const fm = FCS.hidden.jqMirrorCoord(p.from.c, p.from.r), tm = FCS.hidden.jqMirrorCoord(p.to.c, p.to.r);
      const pc = FCS.hidden.jqPieceAt(st.pieces, fm.c, fm.r); if (pc) { pc.c = tm.c; pc.r = tm.r; }
      FCS.audio.playSfx('walk'); st.turn = 'me'; st.statusMsg = '敵軍調動完成，輪到你行動！'; hooks.updateUI(); return;
    }
    if (type === 'jq_attack') {
      const st = FCS.games.junqi; if (!st) return;
      const fm = FCS.hidden.jqMirrorCoord(p.from.c, p.from.r), tm = FCS.hidden.jqMirrorCoord(p.to.c, p.to.r);
      const def = FCS.hidden.jqPieceAt(st.pieces, tm.c, tm.r); if (!def) return;
      const outcome = FCS.hidden.jqResolveCombat(p.attType, def.type);
      FCS.net.send('jq_combat_result', { from: p.from, to: p.to, attType: p.attType, defType: def.type, outcome });
      jqApplyCombatOutcome(st, 'enemy', fm, tm, p.attType, def.type, outcome); hooks.updateUI(); return;
    }
    if (type === 'jq_combat_result') {
      const st = FCS.games.junqi; if (!st) return;
      st.waitingReply = false; jqApplyCombatOutcome(st, 'me', p.from, p.to, p.attType, p.defType, p.outcome); hooks.updateUI(); return;
    }
    if (type === 'mm_ready') {
      const st = FCS.games.mastermind; if (!st) return;
      st.enemyReady = true;
      if (st.myReady && st.phase === 'setup') { st.phase = 'play'; st.statusMsg = st.turn === 'me' ? '🔐 雙方已鎖定密碼！輪到你猜測！' : '🔐 雙方已鎖定密碼！等待對方猜測…'; }
      else FCS.showToast('對手已鎖定密碼，快按「✅ 鎖定密碼」！');
      hooks.updateUI(); return;
    }
    if (type === 'mm_guess') {
      const st = FCS.games.mastermind; if (!st) return;
      const fb = FCS.hidden.mmEvaluate(st.mySecret, p.guess);
      st.enemyGuesses.push({ guess: p.guess, exact: fb.exact, colorOnly: fb.colorOnly });
      FCS.net.send('mm_feedback', { guess: p.guess, exact: fb.exact, colorOnly: fb.colorOnly, secretIfWon: fb.exact === 4 ? st.mySecret : null });
      if (fb.exact === 4) { st.phase = 'over'; hooks.triggerWin(st, 'p2', `對手喺第 ${st.enemyGuesses.length} 回合破譯了你嘅秘密密碼！`); }
      else { st.turn = 'me'; st.statusMsg = `對手第 ${st.enemyGuesses.length} 猜中 ${fb.exact}⚫ ${fb.colorOnly}⚪，輪到你破譯！`; hooks.updateUI(); }
      return;
    }
    if (type === 'mm_feedback') {
      const st = FCS.games.mastermind; if (!st) return;
      st.waitingFeedback = false; st.myGuesses.push({ guess: p.guess, exact: p.exact, colorOnly: p.colorOnly });
      FCS.audio.playSfx(p.exact === 4 ? 'crack' : 'stone');
      if (p.exact === 4) { st.phase = 'over'; st.revealedEnemySecret = p.secretIfWon || p.guess; FCS.unlockBadge('codebreaker_win'); hooks.triggerWin(st, 'p1', `🔐 破譯成功！你喺第 ${st.myGuesses.length} 回合破解對手密碼！`); }
      else { st.turn = 'enemy'; st.statusMsg = `第 ${st.myGuesses.length} 猜回報：${p.exact}⚫ ${p.colorOnly}⚪`; hooks.updateUI(); }
      return;
    }
    if (type === 'lc_init_guest') {
      const st = FCS.party.createLostCitiesState();
      st.hands.p1 = p.hand || []; FCS.party.lcSortHand(st.hands.p1); st.hands.p2 = [];
      st.deck = Array.from({ length: p.deckCount || 44 }, (_, i) => ({ id: `ph_${i}` }));
      st.turn = 'p2'; st.handHidden = false; st.isP2P = true;
      st.lastActionText = '🟢 雙機聯機開局！對手（房主）先行，你嘅手牌全程開啟';
      FCS.initReplay(st); FCS.games.lostcities = st; hooks.updateUI(); return;
    }
    if (type === 'lc_action') {
      const st = FCS.games.lostcities; if (!st || !p.card) return;
      if (p.action === 'play') st.expeditions.p2[p.card.suit].push(p.card); else st.discards[p.card.suit].push(p.card);
      FCS.audio.playSfx('card'); st.lastActionText = `對手已${p.action === 'play' ? '投入探險' : '棄牌'}，正等對手抽牌…`; hooks.updateUI(); return;
    }
    if (type === 'lc_req_deck') {
      const st = FCS.games.lostcities; if (!st || !FCS.net.isHost()) return;
      const card = st.deck.pop(); if (!card) return;
      FCS.net.send('lc_deck_card', { card, deckLeft: st.deck.length });
      if (st.deck.length === 0) {
        const s1 = FCS.party.lcTotalScore(st.expeditions.p1), s2 = FCS.party.lcTotalScore(st.expeditions.p2);
        hooks.triggerWin(st, s1 > s2 ? 'p1' : (s2 > s1 ? 'p2' : 'draw'), `抽牌堆耗盡！我方 ${s1} 分 vs 對手 ${s2} 分。`);
      } else { st.turn = 'p1'; st.phase = 'play'; st.handHidden = false; st.lastActionText = '對手已由牌庫抽牌，輪到你出牌！'; hooks.updateUI(); }
      return;
    }
    if (type === 'lc_deck_card') {
      const st = FCS.games.lostcities; if (!st || !p.card) return;
      st.deck = Array.from({ length: p.deckLeft || 0 }, (_, i) => ({ id: `ph_${i}` }));
      finishLocalLcP2PDraw(st, p.card, p.deckLeft || 0); return;
    }
    if (type === 'lc_draw_done') {
      const st = FCS.games.lostcities; if (!st) return;
      if (p.source !== 'deck' && st.discards[p.source] && st.discards[p.source].length) st.discards[p.source].pop();
      else if (p.source === 'deck' && !FCS.net.isHost()) st.deck = Array.from({ length: p.deckLeft || 0 }, (_, i) => ({ id: `ph_${i}` }));
      if ((p.deckLeft || 0) <= 0) {
        const s1 = FCS.party.lcTotalScore(st.expeditions.p1), s2 = FCS.party.lcTotalScore(st.expeditions.p2);
        hooks.triggerWin(st, s1 > s2 ? 'p1' : (s2 > s1 ? 'p2' : 'draw'), `抽牌堆耗盡！我方 ${s1} 分 vs 對手 ${s2} 分。`);
      } else { st.turn = 'p1'; st.phase = 'play'; st.handHidden = false; st.lastActionText = '對手已完成回合，輪到你出牌！'; hooks.updateUI(); }
      return;
    }
  }

  /* ==================== SUBBAR UI BUILDERS & SYNC ==================== */
  function buildDynamicSubbars() {
    const qBox = document.getElementById('gwQuestionChips');
    if (qBox) {
      qBox.innerHTML = '';
      FCS.hidden.GW_QUESTIONS.forEach(q => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'gw-q-chip'; b.dataset.qid = q.id; b.textContent = q.label;
        b.addEventListener('click', () => gwAskQuestion(q.id));
        qBox.appendChild(b);
      });
    }
    const mmBox = document.getElementById('mmPegButtons');
    if (mmBox) {
      mmBox.innerHTML = '';
      FCS.hidden.MM_COLORS.forEach(c => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'mm-peg-btn';
        b.style.background = `radial-gradient(circle at 30% 30%, ${c.light}, ${c.hex} 60%, ${c.dark})`;
        b.textContent = String(c.id + 1);
        b.addEventListener('click', () => mmPickColor(c.id));
        mmBox.appendChild(b);
      });
    }
    const qdColors = document.getElementById('qdColorBtns');
    if (qdColors) {
      qdColors.innerHTML = '';
      QD_PALETTE.forEach(hex => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'qd-color-dot'; b.style.background = hex; b.dataset.qdcol = hex;
        b.addEventListener('click', () => {
          const st = FCS.games.quickdraw; if (!st) return;
          st.brushColor = hex; st.brushSize = 5; syncSpecialSubbarsUI();
        });
        qdColors.appendChild(b);
      });
    }
  }

  function syncSpecialSubbarsUI() {
    const gk = FCS.currentGame, st = FCS.games[gk];
    if (!st) return;

    if (gk === 'uno') {
      const mySeat = isP2PActiveFor('uno') ? FCS.net.getMySeat() : st.turn;
      document.getElementById('btnUnoDraw').disabled = st.gameOver || st.turn !== mySeat || Boolean(st.pendingWildCardId);
      document.getElementById('btnUnoSeats').textContent = `👥 ${st.playerCount}人座位`;
      document.getElementById('unoWildPicker').classList.toggle('hidden', !st.pendingWildCardId);
    } else if (gk === 'quickdraw') {
      const isDr = isLocalQdDrawer(st);
      document.getElementById('qdDrawerTools').classList.toggle('hidden', !isDr);
      document.getElementById('qdGuesserTools').classList.toggle('hidden', isDr);
      document.getElementById('btnQdToggleRole').classList.toggle('hidden', isP2PActiveFor('quickdraw'));
      document.getElementById('btnQdBackToDraw').classList.toggle('hidden', isP2PActiveFor('quickdraw'));
      document.querySelectorAll('.qd-color-dot').forEach(b => b.classList.toggle('active', b.dataset.qdcol === st.brushColor));
      if (!isDr) {
        const cBox = document.getElementById('qdChoiceBtns');
        const sig = (st.choices || []).join('|');
        if (cBox && cBox.dataset.sig !== sig) {
          cBox.dataset.sig = sig;
          cBox.innerHTML = '';
          (st.choices || []).forEach(word => {
            const b = document.createElement('button');
            b.type = 'button'; b.className = 'qd-choice-btn'; b.textContent = word;
            b.addEventListener('click', () => submitQuickDrawGuess(word));
            cBox.appendChild(b);
          });
        }
      }
    } else if (gk === 'minesweeper') {
      document.getElementById('btnMsDigMode').classList.toggle('active', !st.flagMode);
      document.getElementById('btnMsFlagMode').classList.toggle('active', Boolean(st.flagMode));
    } else if (gk === 'battleship') {
      const setup = st.phase === 'setup';
      document.getElementById('btnBsRotate').classList.toggle('hidden', !setup);
      document.getElementById('btnBsRandom').classList.toggle('hidden', !setup);
      const rBtn = document.getElementById('btnBsReady');
      rBtn.classList.toggle('hidden', !setup); rBtn.disabled = st.myReady;
      rBtn.textContent = st.myReady ? '⏳ 等對手佈艦…' : '✅ 準備就緒';
    } else if (gk === 'guesswho') {
      const canAsk = !st.gameOver && st.turn === 'me' && st.phase === 'ask';
      document.querySelectorAll('.gw-q-chip').forEach(b => { b.disabled = !canAsk; b.classList.toggle('asked', st.askedByMe.includes(b.dataset.qid)); });
      const accBtn = document.getElementById('btnGwAccuse');
      accBtn.disabled = !canAsk; accBtn.textContent = st.accuseMode ? '❌ 取消指認' : '🎯 終極指認';
      if (st.phase !== 'answer_enemy') document.getElementById('gwAnswerBanner').classList.add('hidden');
    } else if (gk === 'junqi') {
      const setup = st.phase === 'setup';
      document.getElementById('btnJqRandom').classList.toggle('hidden', !setup);
      const rBtn = document.getElementById('btnJqReady');
      rBtn.classList.toggle('hidden', !setup); rBtn.disabled = st.myReady;
      rBtn.textContent = st.myReady ? '⏳ 等對手排陣…' : '✅ 排陣完成開戰';
    } else if (gk === 'mastermind') {
      const subBtn = document.getElementById('btnMmSubmit');
      if (st.phase === 'setup') {
        subBtn.textContent = st.myReady ? '⏳ 等對手鎖定…' : '✅ 鎖定密碼';
        subBtn.disabled = st.myReady || st.mySecret.length < 4;
      } else {
        subBtn.textContent = '🚀 提交猜測';
        subBtn.disabled = st.gameOver || st.turn !== 'me' || st.waitingFeedback || st.currentDraft.length < 4;
      }
    }
  }

  function bindP2PEvents() {
    buildDynamicSubbars();

    document.querySelectorAll('.js-open-p2p').forEach(b => b.addEventListener('click', openP2PModal));
    document.getElementById('btnCloseP2P').addEventListener('click', () => document.getElementById('p2pModal').classList.remove('open'));
    document.getElementById('p2pModal').addEventListener('click', (e) => { if (e.target.id === 'p2pModal') e.target.classList.remove('open'); });

    document.getElementById('btnP2PHost').addEventListener('click', () => {
      if (FCS.currentGame !== p2pSelectedGame && hooks.switchGame) hooks.switchGame(p2pSelectedGame, true);
      FCS.net.hostRoom(p2pSelectedGame); syncP2PModalUI(); FCS.audio.playSfx('sonar');
    });
    document.getElementById('btnP2PCancelHost').addEventListener('click', () => { FCS.net.disconnect(); syncP2PModalUI(); });
    const hostRetryBtn = document.getElementById('btnP2PHostRetry');
    if (hostRetryBtn) hostRetryBtn.addEventListener('click', () => { FCS.net.manualReconnect(); syncP2PModalUI(); });
    document.getElementById('btnP2PShowMoreQr').addEventListener('click', () => {
      const box = document.getElementById('p2pInlineQrBox');
      box.classList.toggle('hidden');
      if (!box.classList.contains('hidden')) {
        FCS.net.renderQrToCanvas(document.getElementById('p2pQrCanvasInline'), FCS.net.getInviteUrl(FCS.currentGame));
      }
    });
    document.getElementById('btnP2PCopyUrl').addEventListener('click', () => {
      const url = FCS.net.getInviteUrl(FCS.net.getRoomGame() || p2pSelectedGame);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => FCS.showToast('📋 已複製邀請連結！可貼上 WhatsApp 傳畀朋友')).catch(() => FCS.showToast(`房號：${FCS.net.getRoomCode()}`));
      } else FCS.showToast(`邀請連結：${url}`);
    });
    document.getElementById('btnP2PJoin').addEventListener('click', () => {
      const code = (document.getElementById('p2pJoinInput').value || '').trim().toUpperCase();
      if (!code) { FCS.showToast('請輸入 6 位房間號碼（例如 FC4829）'); return; }
      FCS.net.joinRoom(code, FCS.currentGame); syncP2PModalUI();
    });

    const triggerRematch = () => {
      if (!FCS.net.isActive()) return;
      FCS.net.broadcast('rematch_req', { game: FCS.currentGame });
      startSyncedP2PGame(FCS.currentGame, true);
      document.getElementById('p2pModal').classList.remove('open');
      document.getElementById('victoryModal').classList.remove('open');
      FCS.showToast('🔄 再戰一局！免重新掃碼即時開打');
    };
    document.getElementById('btnP2PRematch').addEventListener('click', triggerRematch);
    document.getElementById('btnVictoryRematch').addEventListener('click', triggerRematch);
    document.getElementById('btnSaveVictoryCard').addEventListener('click', generateVictoryShareCard);

    document.getElementById('btnP2PDrawOffer').addEventListener('click', requestP2PDraw);
    document.getElementById('btnP2PDrawModal').addEventListener('click', () => { document.getElementById('p2pModal').classList.remove('open'); requestP2PDraw(); });
    document.getElementById('btnP2PNegAccept').addEventListener('click', () => respondNegotiation(true));
    document.getElementById('btnP2PNegDecline').addEventListener('click', () => respondNegotiation(false));

    // Emoji stickers
    document.querySelectorAll('.js-emoji-send').forEach(b => b.addEventListener('click', () => {
      const emoji = b.dataset.emoji, label = b.dataset.label;
      const myName = (FCS.getProfiles().p1 && FCS.getProfiles().p1.name) || '我';
      spawnEmojiBubble(emoji, label, myName);
      if (FCS.net.isActive()) FCS.net.broadcast('p2p_emoji', { emoji, label, senderName: myName });
    }));

    document.getElementById('btnP2PReconnect').addEventListener('click', () => { FCS.net.manualReconnect(); syncP2PModalUI(); });
    document.getElementById('btnP2PDisconnect').addEventListener('click', () => {
      FCS.net.disconnect(); document.getElementById('p2pModal').classList.remove('open');
      hooks.resetCurrentGame && hooks.resetCurrentGame(); FCS.showToast('已離開房間，返回單機模式');
    });

    // UNO buttons
    document.getElementById('btnUnoDraw').addEventListener('click', localUnoDraw);
    document.getElementById('btnUnoSeats').addEventListener('click', () => hooks.openModeModal && hooks.openModeModal());
    document.querySelectorAll('.uno-col-btn').forEach(b => b.addEventListener('click', () => localUnoPickWildColor(b.dataset.unocol)));

    // Quick Draw buttons & live canvas drawing events
    document.getElementById('btnQdEraser').addEventListener('click', () => {
      const st = FCS.games.quickdraw; if (!st) return;
      st.brushColor = '#ffffff'; st.brushSize = 18; syncSpecialSubbarsUI();
    });
    document.getElementById('btnQdClear').addEventListener('click', () => {
      const st = FCS.games.quickdraw; if (!st) return;
      st.strokes = []; FCS.audio.playSfx('flip');
      if (isP2PActiveFor('quickdraw')) FCS.net.broadcast('qd_clear', {});
    });
    document.getElementById('btnQdNextWord').addEventListener('click', () => startNextQdRound(false));
    document.getElementById('btnQdToggleRole').addEventListener('click', () => {
      qdOfflineGuessView = true;
      const st = FCS.games.quickdraw;
      if (st && !st.strokes.length) {
        const round = FCS.party2.qdPickRoundWord(st.usedWords, true);
        st.word = round.word; st.category = round.category; st.choices = round.choices;
        runOfflineAiQuickDrawSketch(st);
      }
      hooks.updateUI();
    });
    document.getElementById('btnQdBackToDraw').addEventListener('click', () => {
      stopQdAiSketch(); qdOfflineGuessView = false; hooks.updateUI();
    });
    document.getElementById('btnQdGuessSubmit').addEventListener('click', () => {
      const inp = document.getElementById('qdGuessInput');
      if (inp && inp.value.trim()) { submitQuickDrawGuess(inp.value); inp.value = ''; }
    });

    const boardCanvas = document.getElementById('boardCanvas');
    if (boardCanvas && window.PointerEvent) {
      boardCanvas.addEventListener('pointerdown', (e) => { if (FCS.currentGame === 'quickdraw') handleQdPointer('down', e.clientX, e.clientY); });
      boardCanvas.addEventListener('pointermove', (e) => { if (FCS.currentGame === 'quickdraw') handleQdPointer('move', e.clientX, e.clientY); });
      window.addEventListener('pointerup', (e) => { if (FCS.currentGame === 'quickdraw') handleQdPointer('up', e.clientX, e.clientY); });
    }

    // Minesweeper buttons
    document.getElementById('btnMsDigMode').addEventListener('click', () => { if (FCS.games.minesweeper) { FCS.games.minesweeper.flagMode = false; FCS.audio.playSfx('select'); hooks.updateUI(); } });
    document.getElementById('btnMsFlagMode').addEventListener('click', () => { if (FCS.games.minesweeper) { FCS.games.minesweeper.flagMode = true; FCS.audio.playSfx('select'); hooks.updateUI(); } });

    // Hidden games buttons
    document.getElementById('btnBsRotate').addEventListener('click', bsRotateSelected);
    document.getElementById('btnBsRandom').addEventListener('click', bsRandomize);
    document.getElementById('btnBsReady').addEventListener('click', bsMarkReady);
    document.getElementById('btnGwAccuse').addEventListener('click', () => {
      const st = FCS.games.guesswho; if (!st || st.gameOver || st.turn !== 'me' || st.phase !== 'ask') return;
      st.accuseMode = !st.accuseMode; FCS.audio.playSfx('select');
      if (st.accuseMode) FCS.showToast('🎯 請直接點擊下方人物卡作「終極指認」！');
      hooks.updateUI();
    });
    document.getElementById('btnGwAnsYes').addEventListener('click', () => gwRespondToEnemyQuestion(true));
    document.getElementById('btnGwAnsNo').addEventListener('click', () => gwRespondToEnemyQuestion(false));
    document.getElementById('btnJqRandom').addEventListener('click', jqRandomize);
    document.getElementById('btnJqReady').addEventListener('click', jqMarkReady);
    document.getElementById('btnMmBack').addEventListener('click', mmBackspace);
    document.getElementById('btnMmRandom').addEventListener('click', mmRandomize);
    document.getElementById('btnMmSubmit').addEventListener('click', mmSubmit);

    FCS.net.onStatusChange((st, detail) => { syncP2PModalUI(detail); hooks.updateUI && hooks.updateUI(); });
    FCS.net.onRosterChange(() => { syncP2PModalUI(); hooks.updateUI && hooks.updateUI(); });
    FCS.net.onMessage(handleIncomingP2P);
  }

  function init(appHooks) {
    hooks = appHooks || {};
    bindP2PEvents();

    const auto = FCS.net.checkUrlAutoJoin();
    if (auto && auto.roomCode) {
      const targetG = (auto.game && FCS.ALL_GAME_KEYS.includes(auto.game)) ? auto.game : 'xiangqi';
      if (hooks.switchGame) hooks.switchGame(targetG, true);
      FCS.showToast(`📡 偵測到邀請碼 ${auto.roomCode}，正在自動連入房間…`);
      setTimeout(() => { FCS.net.joinRoom(auto.roomCode, targetG); syncP2PModalUI(); }, 220);
    }
  }

  FCS.p2pCtrl = {
    init,
    HIDDEN_GAMES,
    isHiddenGame,
    isParty2Game,
    isP2PActiveFor,
    isPerspectiveFlipped,
    isLocalQdDrawer,
    getHitZones: () => hitZones,
    openP2PModal,
    syncP2PModalUI,
    syncHiddenSubbarsUI: syncSpecialSubbarsUI,
    handleHiddenCanvasTap: handleSpecialCanvasTap,
    runHiddenAITurn: runSpecialAITurn,
    sendLostCitiesAction,
    sendLostCitiesDraw,
    startSyncedP2PGame,
    hostSwitchRoomGame,
    broadcastBoardSnapshot,
    requestP2PUndo,
    requestP2PDraw,
    generateVictoryShareCard
  };
})(window.FCS = window.FCS || {});
