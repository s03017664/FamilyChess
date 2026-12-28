/* ============================================================================
 * 親子棋館 v3.3.0 — Canvas Renderers for 3 New Multi-Device Party Games
 * 1. 🃏 彩虹接龍牌 (UNO Table, Vibrant Oval Cards, UNO! Glow & Playable Lift)
 * 2. 🎨 你畫我估 (Easel Sketchpad with Real-Time Vector Strokes)
 * 3. 💣 掃雷大對決 (9×9 Tactile Treasure Minefield Duel)
 * ============================================================================ */
(function (FCS) {
  'use strict';

  const { FONT_STACK, drawRoundedRect, getAsset, drawCoverImage } = FCS;
  const P2 = FCS.party2;

  let unoHitZones = { deck: null, hand: [] };
  let msHitZone = null;
  let qdPadZone = null;

  /* ==========================================================================
   * 1. 🃏 UNO RENDERER
   * ========================================================================== */
  function drawUnoCard(ctx, x, y, w, h, card, opts = {}) {
    const { playable = false, hint = false, faceDown = false, activeColor = null } = opts;
    ctx.save();
    // Drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    drawRoundedRect(ctx, x + 2, y + 3, w, h, 9);
    ctx.fill();

    if (faceDown) {
      drawRoundedRect(ctx, x, y, w, h, 9);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h / 2, w * 0.34, h * 0.24, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.font = `900 ${Math.max(10, Math.floor(w * 0.24))}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('UNO', x + w / 2, y + h / 2);
      ctx.restore();
      return;
    }

    const colKey = card.color === 'wild' ? (activeColor || 'wild') : card.color;
    const cObj = P2.UNO_COLOR_MAP[colKey];

    // White border card body
    drawRoundedRect(ctx, x, y, w, h, 9);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    const pad = Math.max(2.5, w * 0.06);
    drawRoundedRect(ctx, x + pad, y + pad, w - pad * 2, h - pad * 2, 7);
    if (card.color === 'wild' && !activeColor) {
      const g = ctx.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, '#ef4444');
      g.addColorStop(0.33, '#eab308');
      g.addColorStop(0.66, '#22c55e');
      g.addColorStop(1, '#3b82f6');
      ctx.fillStyle = g;
    } else if (cObj) {
      const g = ctx.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, cObj.hex);
      g.addColorStop(1, cObj.dark);
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = '#1e293b';
    }
    ctx.fill();

    // Frosted glass diagonal sheen across card face
    const frosted = ctx.createLinearGradient(x, y, x + w, y + h);
    frosted.addColorStop(0, 'rgba(255,255,255,0.28)');
    frosted.addColorStop(0.45, 'rgba(255,255,255,0.0)');
    frosted.addColorStop(1, 'rgba(0,0,0,0.12)');
    ctx.fillStyle = frosted;
    drawRoundedRect(ctx, x + pad, y + pad, w - pad * 2, h - pad * 2, 7);
    ctx.fill();

    // Inner diagonal white oval
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(-0.32);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.34, h * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Center bold glyph
    ctx.fillStyle = (cObj && card.color !== 'wild') ? cObj.dark : '#0f172a';
    ctx.font = `900 ${Math.max(14, Math.floor(w * 0.4))}px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(card.label, x + w / 2, y + h / 2 + 1);

    // Top-left & bottom-right corner mini labels
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.max(9, Math.floor(w * 0.19))}px ${FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(card.label, x + pad + 3, y + pad + 2);

    // Playable / Hint border glow
    if (hint || playable) {
      drawRoundedRect(ctx, x - 1, y - 1, w + 2, h + 2, 10);
      ctx.strokeStyle = hint ? '#22d3ee' : '#fde047';
      ctx.lineWidth = hint ? 3.2 : 2.2;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawUnoBoard(ctx, st, now, env) {
    const W = env.width, H = env.height;
    unoHitZones = { deck: null, hand: [] };

    // v4.0 Luxury Emerald Velvet Casino Felt Tabletop (WebP)
    const unoFelt = getAsset('tex_felt_emerald');
    if (unoFelt) {
      drawCoverImage(ctx, unoFelt, 0, 0, W, H, 1);
      const vig = ctx.createRadialGradient(W * 0.5, H * 0.45, W * 0.1, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
      vig.addColorStop(0, 'rgba(15, 23, 42, 0.12)'); vig.addColorStop(1, 'rgba(5, 18, 12, 0.54)');
      ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
    } else {
      const bg = ctx.createRadialGradient(W * 0.5, H * 0.45, W * 0.08, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
      bg.addColorStop(0, '#1e3a5f');
      bg.addColorStop(0.6, '#132743');
      bg.addColorStop(1, '#0a1526');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
    }

    const viewSeat = typeof env.viewSeat === 'number' ? env.viewSeat : 0;
    const pc = st.playerCount || 2;
    const pulse = 0.6 + 0.4 * Math.sin(now * 0.008);
    const activeObj = P2.UNO_COLOR_MAP[st.activeColor] || P2.UNO_COLORS[0];

    // Opponent seat pills across the top
    const others = [];
    for (let offset = 1; offset < pc; offset++) {
      others.push((viewSeat + offset) % pc);
    }
    const pillGap = 8;
    const pillW = Math.min(130, (W - 20 - pillGap * Math.max(0, others.length - 1)) / Math.max(1, others.length));
    const totalPillW = others.length * pillW + Math.max(0, others.length - 1) * pillGap;
    const startPillX = (W - totalPillW) / 2;

    others.forEach((seat, idx) => {
      const px = startPillX + idx * (pillW + pillGap);
      const py = 10;
      const isTurn = st.turn === seat && !st.gameOver;
      const cnt = (st.handCounts && typeof st.handCounts[seat] === 'number') ? st.handCounts[seat] : (st.hands[seat] ? st.hands[seat].length : 0);
      const pl = FCS.party.PARTY_PLAYERS[seat % FCS.party.PARTY_PLAYERS.length];

      ctx.save();
      drawRoundedRect(ctx, px, py, pillW, 46, 12);
      ctx.fillStyle = isTurn ? 'rgba(250, 204, 21, 0.24)' : 'rgba(15, 23, 42, 0.72)';
      ctx.fill();
      ctx.strokeStyle = isTurn ? '#facc15' : 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = isTurn ? 2.4 : 1.2;
      ctx.stroke();

      ctx.fillStyle = pl.color;
      ctx.beginPath();
      ctx.arc(px + 14, py + 15, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.font = `800 11px ${FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const seatLabel = (env.seatNames && env.seatNames[seat]) || pl.name;
      ctx.fillText(seatLabel.slice(0, 7), px + 23, py + 15);

      ctx.fillStyle = cnt === 1 ? '#fde047' : '#cbd5e1';
      ctx.font = `900 11.5px ${FONT_STACK}`;
      ctx.fillText(cnt === 1 ? '🔥 UNO! (1張)' : `🃏 ${cnt} 張牌`, px + 10, py + 34);
      ctx.restore();
    });

    // Center Active Color Glow Ring + Deck + Top Discard
    const midY = H * 0.43;
    const cardW = Math.max(54, Math.min(82, W * 0.19));
    const cardH = Math.floor(cardW * 1.44);

    // Direction & Active Color Halo
    ctx.save();
    ctx.strokeStyle = activeObj.hex;
    ctx.globalAlpha = 0.28 + pulse * 0.18;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(W / 2, midY, cardH * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Direction indicator text
    ctx.fillStyle = activeObj.light;
    ctx.font = `900 12px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${st.direction === 1 ? '↻ 順時針' : '↺ 逆時針'} · 當前顏色：${activeObj.name}色`, W / 2, midY - cardH * 0.62);

    // Draw Deck (left of center)
    const deckX = W / 2 - cardW - 14;
    const deckY = midY - cardH / 2;
    const canDraw = !st.gameOver && st.turn === viewSeat && !st.pendingWildCardId;
    drawUnoCard(ctx, deckX, deckY, cardW, cardH, {}, { faceDown: true });
    if (canDraw && env.hint && env.hint.draw) {
      ctx.save();
      drawRoundedRect(ctx, deckX - 3, deckY - 3, cardW + 6, cardH + 6, 11);
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#fef3c7';
    ctx.font = `800 10.5px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText(`抽牌 (${st.deck.length})`, deckX + cardW / 2, deckY + cardH + 14);
    unoHitZones.deck = { x: deckX, y: deckY, w: cardW, h: cardH };

    // Top Discard Card (right of center)
    const topCard = st.discard[st.discard.length - 1];
    const discX = W / 2 + 14;
    const discY = midY - cardH / 2;
    if (topCard) {
      drawUnoCard(ctx, discX, discY, cardW, cardH, topCard, { activeColor: st.activeColor });
    }
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `800 10.5px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText('出牌堆', discX + cardW / 2, discY + cardH + 14);

    // Big UNO! Flash Banner
    if (st.unoCallout && (now - st.unoCallout.ts < 2800)) {
      ctx.save();
      ctx.fillStyle = '#dc2626';
      drawRoundedRect(ctx, W / 2 - 74, midY - 22, 148, 44, 22);
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.font = `900 22px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🔥 UNO !!', W / 2, midY + 1);
      ctx.restore();
    }

    // Bottom Local Hand Fan
    const myHand = st.hands[viewSeat] || [];
    const handAreaY = H - cardH - 18;
    const isMyTurn = !st.gameOver && st.turn === viewSeat && !st.pendingWildCardId;

    ctx.fillStyle = isMyTurn ? '#fde047' : '#94a3b8';
    ctx.font = `800 11.5px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText(isMyTurn ? '✨ 輪到你！點擊發光手牌出牌，或點左側牌庫抽 1 張' : `你的手牌（共 ${myHand.length} 張）`, W / 2, handAreaY - 12);

    if (myHand.length > 0) {
      const hCardW = Math.max(46, Math.min(72, W * 0.165));
      const hCardH = Math.floor(hCardW * 1.44);
      const maxSpan = W - 20;
      const step = myHand.length > 1 ? Math.min(hCardW + 6, (maxSpan - hCardW) / (myHand.length - 1)) : 0;
      const totalW = hCardW + step * (myHand.length - 1);
      const startX = (W - totalW) / 2;

      myHand.forEach((card, idx) => {
        const playable = isMyTurn && P2.unoCanPlay(card, topCard, st.activeColor);
        const isHint = Boolean(env.hint && env.hint.cardId === card.id);
        const cx = startX + idx * step;
        const cy = H - hCardH - 10 - (playable ? 10 : 0) - (isHint ? 6 : 0);
        drawUnoCard(ctx, cx, cy, hCardW, hCardH, card, { playable, hint: isHint });
        unoHitZones.hand.push({ cardId: card.id, x: cx, y: cy, w: idx === myHand.length - 1 ? hCardW : Math.max(26, step), h: hCardH });
      });
    }
  }

  /* ==========================================================================
   * 2. 🎨 QUICK DRAW RENDERER
   * ========================================================================== */
  function drawQuickDrawBoard(ctx, st, now, env) {
    const W = env.width, H = env.height;
    const isDrawer = Boolean(env.isDrawer);

    // v4.0 Warm Wooden Artist Studio Easel Frame (WebP)
    const qdWood = getAsset('tex_wood_kaya');
    if (qdWood) {
      drawCoverImage(ctx, qdWood, 0, 0, W, H, 1);
      ctx.fillStyle = 'rgba(42, 22, 10, 0.58)';
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = '#3b2414';
      ctx.fillRect(0, 0, W, H);
    }

    // Top Word / Hint Header
    const headH = 44;
    ctx.fillStyle = '#1e293b';
    drawRoundedRect(ctx, 8, 6, W - 16, headH - 4, 10);
    ctx.fill();

    const elapsed = Math.floor((Date.now() - (st.roundStartTs || Date.now())) / 1000);
    const leftSec = Math.max(0, (st.roundDurationSec || 60) - elapsed);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.max(12, Math.min(15, W * 0.036))}px ${FONT_STACK}`;
    if (isDrawer || st.gameOver) {
      ctx.fillStyle = '#fde047';
      ctx.fillText(`🎨 請畫出：【${st.word}】(${st.category})`, 18, 6 + (headH - 4) / 2);
    } else {
      ctx.fillStyle = '#38bdf8';
      ctx.fillText(`🤔 提示：${st.category} · 共 ${st.word.length} 個字`, 18, 6 + (headH - 4) / 2);
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = leftSec <= 10 ? '#f87171' : '#86efac';
    ctx.font = `900 13px ${FONT_STACK}`;
    ctx.fillText(`R${st.roundNum}/${st.totalRounds} · ⏱${leftSec}s`, W - 18, 6 + (headH - 4) / 2);

    // Crisp white drawing paper pad
    const padX = 10, padY = headH + 8;
    const padW = W - 20, padH = H - padY - 10;
    qdPadZone = { x: padX, y: padY, w: padW, h: padH };

    ctx.save();
    drawRoundedRect(ctx, padX, padY, padW, padH, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Subtle sketchpad grid lines
    ctx.save();
    drawRoundedRect(ctx, padX + 2, padY + 2, padW - 4, padH - 4, 10);
    ctx.clip();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    for (let gx = padX + 24; gx < padX + padW; gx += 24) {
      ctx.beginPath(); ctx.moveTo(gx, padY); ctx.lineTo(gx, padY + padH); ctx.stroke();
    }
    for (let gy = padY + 24; gy < padY + padH; gy += 24) {
      ctx.beginPath(); ctx.moveTo(padX, gy); ctx.lineTo(padX + padW, gy); ctx.stroke();
    }

    // Render all vector strokes
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of st.strokes || []) {
      if (!s.pts || s.pts.length === 0) continue;
      ctx.strokeStyle = s.color || '#1e293b';
      ctx.lineWidth = Math.max(2, (s.size || 5) * (padW / 380));
      ctx.beginPath();
      const p0 = s.pts[0];
      ctx.moveTo(padX + p0[0] * padW, padY + p0[1] * padH);
      if (s.pts.length === 1) {
        ctx.lineTo(padX + p0[0] * padW + 0.5, padY + p0[1] * padH + 0.5);
      } else {
        for (let i = 1; i < s.pts.length; i++) {
          ctx.lineTo(padX + s.pts[i][0] * padW, padY + s.pts[i][1] * padH);
        }
      }
      ctx.stroke();
    }

    if (!st.strokes || st.strokes.length === 0) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.font = `700 14px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isDrawer ? '👆 用手指或滑鼠喺度畫畫！' : '👀 等待畫家落筆中…', padX + padW / 2, padY + padH / 2);
    }
    ctx.restore();
    ctx.restore();
  }

  /* ==========================================================================
   * 3. 💣 MINESWEEPER VERSUS 9×9 RENDERER
   * ========================================================================== */
  const MS_NUM_COLORS = {
    1: '#2563eb', 2: '#16a34a', 3: '#dc2626', 4: '#4338ca',
    5: '#991b1b', 6: '#0891b2', 7: '#1e293b', 8: '#64748b'
  };

  function drawMinesweeperBoard(ctx, st, now, env) {
    const W = env.width, H = env.height;
    const n = st.size || 9;

    // v4.0 Tactical Metallic Treasure Minefield Backdrop (WebP)
    const msTac = getAsset('board_tactical');
    if (msTac) {
      drawCoverImage(ctx, msTac, 0, 0, W, H, 1);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.74)';
      ctx.fillRect(0, 0, W, H);
    } else {
      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#1e293b');
      bg.addColorStop(1, '#0f172a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
    }

    const pad = 12;
    const boardPx = Math.min(W - pad * 2, H - pad * 2);
    const cell = boardPx / n;
    const gx = (W - boardPx) / 2;
    const gy = (H - boardPx) / 2;
    msHitZone = { x: gx, y: gy, cell, size: boardPx, n };

    const pulse = 0.6 + 0.4 * Math.sin(now * 0.009);

    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const x = gx + c * cell + 1.5;
        const y = gy + r * cell + 1.5;
        const cw = cell - 3;
        const rev = st.revealed[r][c];
        const flag = st.flagged[r][c];
        const isLast = st.lastMove && st.lastMove.c === c && st.lastMove.r === r;

        ctx.save();
        if (!rev) {
          // v4.0 3D Beveled Metallic Detector Tile with specular top lip
          ctx.fillStyle = 'rgba(0,0,0,0.45)';
          drawRoundedRect(ctx, x + 1, y + 2, cw, cw, 6);
          ctx.fill();
          const tg = ctx.createLinearGradient(x, y, x + cw, y + cw);
          tg.addColorStop(0, (r + c) % 2 === 0 ? '#78899f' : '#65778f');
          tg.addColorStop(0.55, (r + c) % 2 === 0 ? '#4e5f76' : '#435369');
          tg.addColorStop(1, (r + c) % 2 === 0 ? '#334155' : '#293548');
          ctx.fillStyle = tg;
          drawRoundedRect(ctx, x, y, cw, cw, 6);
          ctx.fill();
          // Crisp brushed metal top highlight rim
          ctx.strokeStyle = 'rgba(226, 232, 240, 0.36)';
          ctx.lineWidth = 1.4;
          ctx.stroke();

          if (flag) {
            ctx.font = `800 ${Math.max(14, Math.floor(cw * 0.56))}px ${FONT_STACK}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('🚩', x + cw / 2, y + cw / 2 + 1);
          }
        } else if (st.mines[r][c]) {
          // Detonated Mine!
          ctx.fillStyle = st.owner[r][c] === 'p1' ? '#991b1b' : '#1e3a8a';
          drawRoundedRect(ctx, x, y, cw, cw, 6);
          ctx.fill();
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.font = `800 ${Math.max(15, Math.floor(cw * 0.6))}px ${FONT_STACK}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('💣', x + cw / 2, y + cw / 2 + 1);
        } else {
          // Revealed safe tile tinted slightly by who dug it
          const own = st.owner[r][c];
          ctx.fillStyle = own === 'p1' ? '#fef2f2' : (own === 'p2' ? '#eff6ff' : '#f1f5f9');
          drawRoundedRect(ctx, x, y, cw, cw, 6);
          ctx.fill();
          ctx.strokeStyle = isLast ? '#f59e0b' : (own === 'p1' ? '#fca5a5' : '#93c5fd');
          ctx.lineWidth = isLast ? 2.4 : 1;
          ctx.stroke();

          const num = st.adj[r][c];
          if (num > 0) {
            ctx.fillStyle = MS_NUM_COLORS[num] || '#0f172a';
            ctx.font = `900 ${Math.max(14, Math.floor(cw * 0.56))}px ${FONT_STACK}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(num), x + cw / 2, y + cw / 2 + 1);
          }
        }

        // Hint highlight
        if (env.hint && env.hint.c === c && env.hint.r === r) {
          ctx.strokeStyle = `rgba(34,211,238,${pulse})`;
          ctx.lineWidth = 3;
          drawRoundedRect(ctx, x - 1, y - 1, cw + 2, cw + 2, 7);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  FCS.renderParty2 = {
    drawUnoBoard,
    drawQuickDrawBoard,
    drawMinesweeperBoard,
    getUnoHitZones: () => unoHitZones,
    getMsHitZone: () => msHitZone,
    getQdPadZone: () => qdPadZone
  };
})(window.FCS = window.FCS || {});
