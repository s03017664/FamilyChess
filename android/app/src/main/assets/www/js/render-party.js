/* ============================================================================
 * 親子棋館 v3.1.0 — Console-Grade Renderers (Card & 2–6P Party Games)
 * 9. 失落的城市 (Real-Scene Art)  10. 點格棋 (2–5P)
 * 12. 中國跳棋 (2–6P · Race & 💥 Capture Mode)  13. 大食細 (2–3P)
 * 14. 奇幻蛇梯大冒險 (2–5P)  15. 迷你親子飛行棋 (2–4P)
 * ============================================================================ */
(function (FCS) {
  'use strict';

  const { FONT_STACK, drawRoundedRect, getAsset, drawCoverImage } = FCS;
  const {
    PARTY_PLAYERS, LC_SUITS, LC_SUIT_INDEX, lcCanPlayToExpedition, lcScoreColumn,
    CC_HOLES, CC_HOLE_MAP, ccGetCaptureMoves, gobTop,
    SL_LADDERS, SL_SNAKES, slTileToGrid,
    LUDO_TRACK, LUDO_RUNWAYS, LUDO_HANGARS, LUDO_START_IDX, ludoPlaneGridPos, ludoTileColor, ludoGetMovablePlanes
  } = FCS.party;

  let lcHitZones = [];
  let ccHitZones = [];
  let gobHitZones = [];
  let ludoHitZones = [];

  function animOn() { return FCS.getPrefs().animationsEnabled !== false; }

  // ==================== 9. 失落的城市 (LOST CITIES — v4.0 MUSEUM EXPLORER EDITION) ====================
  function drawParchmentTableBackground(ctx, w, h) {
    const tex = getAsset('board_lostcities');
    if (tex) {
      drawCoverImage(ctx, tex, 0, 0, w, h, 1);
      // Subtle dark vignette for card legibility
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.48, w * 0.14, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      vig.addColorStop(0, 'rgba(20, 12, 6, 0.14)');
      vig.addColorStop(0.7, 'rgba(14, 9, 4, 0.36)');
      vig.addColorStop(1, 'rgba(8, 5, 2, 0.62)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    } else {
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.48, w * 0.08, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      bg.addColorStop(0, '#3e2d1d'); bg.addColorStop(0.55, '#271b11'); bg.addColorStop(1, '#140d07');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    }

    // Museum brass double-bevel frame with corner rivets
    ctx.save();
    ctx.strokeStyle = 'rgba(245, 208, 120, 0.48)'; ctx.lineWidth = 2.2;
    drawRoundedRect(ctx, 3, 3, w - 6, h - 6, 10); ctx.stroke();
    ctx.strokeStyle = 'rgba(254, 243, 199, 0.18)'; ctx.lineWidth = 1;
    drawRoundedRect(ctx, 6.5, 6.5, w - 13, h - 13, 8); ctx.stroke();
    const rivets = [[11, 11], [w - 11, 11], [11, h - 11], [w - 11, h - 11]];
    rivets.forEach(([rx, ry]) => {
      const rg = ctx.createRadialGradient(rx - 1, ry - 1, 0.5, rx, ry, 3.2);
      rg.addColorStop(0, '#fef08a'); rg.addColorStop(1, '#92400e');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(rx, ry, 3, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
  }

  function drawLostCitiesCard(ctx, x, y, cw, ch, suitObj, card, opts = {}) {
    const { highlight = false, hintGlow = false, isFull = true, stackDepth = 0 } = opts;
    ctx.save();
    // 3D card stack edge thickness for discard/deck piles
    if (stackDepth > 0) {
      const layers = Math.min(4, stackDepth);
      for (let l = layers; l >= 1; l--) {
        ctx.fillStyle = l % 2 === 0 ? '#d6c39b' : '#b89f6d';
        drawRoundedRect(ctx, x + l * 1.1, y + l * 1.4, cw, ch, 7); ctx.fill();
      }
    }
    // Cast tabletop shadow
    ctx.fillStyle = highlight ? 'rgba(0, 0, 0, 0.58)' : 'rgba(0, 0, 0, 0.45)';
    drawRoundedRect(ctx, x + 2, y + (highlight ? 5 : 3), cw, ch, 7); ctx.fill();
    drawRoundedRect(ctx, x, y, cw, ch, 7);
    ctx.fillStyle = suitObj.dark; ctx.fill();

    const pad = 2.4;
    ctx.save();
    drawRoundedRect(ctx, x + pad, y + pad, cw - pad * 2, ch - pad * 2, 5.5); ctx.clip();
    const img = getAsset(suitObj.asset);
    if (img) {
      const iw = img.naturalWidth, ih = img.naturalHeight, boxW = cw - pad * 2, boxH = ch - pad * 2;
      const scale = Math.max(boxW / iw, boxH / ih), dw = iw * scale, dh = ih * scale;
      ctx.drawImage(img, x + pad + (boxW - dw) / 2, y + pad + (boxH - dh) / 2, dw, dh);
    } else {
      const g = ctx.createLinearGradient(x, y, x, y + ch);
      g.addColorStop(0, suitObj.bg); g.addColorStop(1, suitObj.dark);
      ctx.fillStyle = g; ctx.fillRect(x, y, cw, ch);
    }
    // Subtle satin foil diagonal sheen
    const sheen = ctx.createLinearGradient(x, y, x + cw, y + ch * 0.7);
    sheen.addColorStop(0, 'rgba(255, 250, 225, 0.22)');
    sheen.addColorStop(0.35, 'rgba(255, 255, 255, 0.0)');
    sheen.addColorStop(1, 'rgba(0, 0, 0, 0.16)');
    ctx.fillStyle = sheen; ctx.fillRect(x, y, cw, ch);

    const headerH = Math.min(ch * 0.44, Math.max(15, cw * 0.38));
    const topGrad = ctx.createLinearGradient(x, y, x, y + headerH + 6);
    topGrad.addColorStop(0, 'rgba(10, 8, 6, 0.88)'); topGrad.addColorStop(0.75, 'rgba(10, 8, 6, 0.48)'); topGrad.addColorStop(1, 'rgba(10, 8, 6, 0)');
    ctx.fillStyle = topGrad; ctx.fillRect(x, y, cw, headerH + 6);
    if (isFull && ch > 44) {
      const botGrad = ctx.createLinearGradient(x, y + ch - 21, x, y + ch);
      botGrad.addColorStop(0, 'rgba(10, 8, 6, 0)'); botGrad.addColorStop(1, 'rgba(10, 8, 6, 0.88)');
      ctx.fillStyle = botGrad; ctx.fillRect(x, y + ch - 21, cw, 21);
    }
    ctx.restore();

    // Embossed gold-foil double frame
    drawRoundedRect(ctx, x, y, cw, ch, 7);
    const frameGrad = ctx.createLinearGradient(x, y, x + cw, y + ch);
    if (hintGlow) { frameGrad.addColorStop(0, '#67e8f9'); frameGrad.addColorStop(1, '#06b6d4'); }
    else if (highlight) { frameGrad.addColorStop(0, '#fef08a'); frameGrad.addColorStop(1, '#f59e0b'); }
    else if (card.isWager) { frameGrad.addColorStop(0, '#fde047'); frameGrad.addColorStop(0.5, '#d97706'); frameGrad.addColorStop(1, '#fef08a'); }
    else { frameGrad.addColorStop(0, '#f5d08a'); frameGrad.addColorStop(0.5, suitObj.bg); frameGrad.addColorStop(1, '#b47c2e'); }
    ctx.strokeStyle = frameGrad;
    ctx.lineWidth = (highlight || hintGlow) ? 3.2 : (card.isWager ? 2.4 : 2.0); ctx.stroke();
    drawRoundedRect(ctx, x + 2.4, y + 2.4, cw - 4.8, ch - 4.8, 5.0);
    ctx.strokeStyle = 'rgba(254, 243, 199, 0.48)'; ctx.lineWidth = 0.85; ctx.stroke();

    const numFont = Math.max(10.5, Math.min(18, Math.floor(cw * 0.34)));
    ctx.font = `900 ${numFont}px ${FONT_STACK}`; ctx.textBaseline = 'middle';
    if (card.isWager) {
      const sealY = y + Math.min(ch * 0.25, 14);
      ctx.fillStyle = '#fef08a'; ctx.textAlign = 'center';
      ctx.lineWidth = 2.8; ctx.strokeStyle = 'rgba(20, 10, 2, 0.92)';
      ctx.strokeText('🤝 ×2', x + cw / 2, sealY); ctx.fillText('🤝 ×2', x + cw / 2, sealY);
    } else {
      const valStr = String(card.val), valY = y + Math.min(ch * 0.24, 13);
      ctx.lineWidth = 3.2; ctx.strokeStyle = 'rgba(12, 8, 4, 0.92)'; ctx.fillStyle = '#fffbeb';
      if (cw >= 46) {
        ctx.textAlign = 'left'; ctx.strokeText(valStr, x + 5, valY); ctx.fillText(valStr, x + 5, valY);
        ctx.textAlign = 'right'; ctx.strokeText(valStr, x + cw - 5, valY); ctx.fillText(valStr, x + cw - 5, valY);
      } else {
        ctx.textAlign = 'center'; ctx.strokeText(valStr, x + cw / 2, valY); ctx.fillText(valStr, x + cw / 2, valY);
      }
    }
    if (isFull && card.isWager && ch > 54) {
      const sealR = Math.min(cw * 0.32, ch * 0.19);
      const sg = ctx.createRadialGradient(x + cw / 2 - 2, y + ch * 0.56 - 2, 1, x + cw / 2, y + ch * 0.56, sealR);
      sg.addColorStop(0, '#fef08a'); sg.addColorStop(0.55, '#d97706'); sg.addColorStop(1, '#78350f');
      ctx.fillStyle = sg; ctx.strokeStyle = '#fffbeb'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(x + cw / 2, y + ch * 0.56, sealR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fffbeb'; ctx.font = `900 ${Math.max(11, Math.floor(sealR * 1.12))}px ${FONT_STACK}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🤝', x + cw / 2, y + ch * 0.57);
    }
    if (isFull && ch > 46) {
      ctx.fillStyle = '#fef3c7'; ctx.font = `800 ${Math.max(8, Math.floor(cw * 0.21))}px ${FONT_STACK}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillText(card.isWager ? '贊助加倍' : suitObj.short, x + cw / 2, y + ch - 3.5);
    }
    ctx.restore();
  }

  function drawLostCitiesBoard(ctx, st, now, env) {
    const { dpr, isAITurn } = env;
    const w = ctx.canvas.width / dpr, h = ctx.canvas.height / dpr;
    lcHitZones = [];
    drawParchmentTableBackground(ctx, w, h);

    const padX = Math.max(7, w * 0.025), colGap = Math.max(5, w * 0.015), colW = (w - padX * 2 - colGap * 4) / 5;
    const topY = 6, expH = h * 0.235, midY = topY + expH + 6, midH = h * 0.195;
    const botExpY = midY + midH + 6, handY = botExpY + expH + 8, handH = h - handY - 6;

    const isAI = FCS.getGameMode('lostcities').mode === 'ai';
    const isP2P = Boolean(st.isP2P);
    const viewOwner = (isAI || isP2P) ? 'p1' : st.turn, oppOwner = viewOwner === 'p1' ? 'p2' : 'p1';
    const myTurnNow = !isP2P || st.turn === 'p1';
    const selCard = st.hands[viewOwner].find(c => c.id === st.selectedCardId) || null;
    const pulse = animOn() ? (0.55 + 0.45 * Math.sin(now * 0.008)) : 0.92;
    const hint = (FCS.hintMove && FCS.hintMove.game === 'lostcities') ? FCS.hintMove : null;

    LC_SUITS.forEach((s, idx) => {
      const cx = padX + idx * (colW + colGap);
      // Opponent column
      const oppCol = st.expeditions[oppOwner][s.key], oppPts = lcScoreColumn(oppCol);
      ctx.save();
      drawRoundedRect(ctx, cx, topY, colW, expH, 8);
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fill();
      ctx.strokeStyle = 'rgba(245,208,138,0.22)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = oppPts > 0 ? '#86efac' : (oppPts < 0 ? '#fca5a5' : 'rgba(253,236,200,0.65)');
      ctx.font = `900 ${Math.max(9.5, Math.floor(colW * 0.18))}px ${FONT_STACK}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(oppCol.length ? `${oppPts >= 0 ? '+' : ''}${oppPts}${oppCol.length >= 8 ? '★' : ''}` : '0', cx + colW / 2, topY + 2.5);
      const oCardH = Math.min(44, expH - 18), oStep = oppCol.length > 1 ? Math.min(15, (expH - 18 - oCardH) / (oppCol.length - 1)) : 0;
      oppCol.forEach((c, ci) => drawLostCitiesCard(ctx, cx + 2.5, topY + 16 + ci * oStep, colW - 5, oCardH, s, c, { isFull: ci === oppCol.length - 1 }));
      ctx.restore();

      // Center Discard & Scene
      const disc = st.discards[s.key];
      const canDrawDisc = myTurnNow && st.phase === 'draw' && !st.handHidden && disc.length > 0 && st.justDiscardedSuit !== s.key && !isAITurn(st);
      const canDiscardHere = myTurnNow && st.phase === 'play' && !st.handHidden && selCard && selCard.suit === s.key && !isAITurn(st);
      const isHintDiscard = hint && ((hint.lcAction === 'discard' && hint.suit === s.key) || (hint.lcDraw === s.key));

      ctx.save();
      drawRoundedRect(ctx, cx, midY, colW, midH, 9);
      ctx.save(); ctx.clip();
      const bgImg = getAsset(s.asset);
      if (bgImg) {
        const iw = bgImg.naturalWidth, ih = bgImg.naturalHeight, sc = Math.max(colW / iw, midH / ih);
        ctx.drawImage(bgImg, cx + (colW - iw * sc) / 2, midY + (midH - ih * sc) / 2, iw * sc, ih * sc);
        ctx.fillStyle = 'rgba(15,10,6,0.34)'; ctx.fillRect(cx, midY, colW, midH);
      } else {
        const cg = ctx.createLinearGradient(cx, midY, cx, midY + midH);
        cg.addColorStop(0, s.dark); cg.addColorStop(1, s.bg); ctx.fillStyle = cg; ctx.fillRect(cx, midY, colW, midH);
      }
      ctx.fillStyle = 'rgba(12,8,4,0.78)'; ctx.fillRect(cx, midY + midH - 17, colW, 17);
      ctx.restore();

      drawRoundedRect(ctx, cx, midY, colW, midH, 9);
      ctx.strokeStyle = isHintDiscard ? `rgba(34,211,238,${pulse})` : ((canDrawDisc || canDiscardHere) ? `rgba(253,224,71,${pulse})` : s.bg);
      ctx.lineWidth = (isHintDiscard || canDrawDisc || canDiscardHere) ? 3 : 1.8; ctx.stroke();
      ctx.fillStyle = '#fef3c7'; ctx.font = `900 ${Math.max(9.5, Math.floor(colW * 0.18))}px ${FONT_STACK}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s.short, cx + colW / 2, midY + midH - 8.5);

      if (disc.length > 0) {
        const topD = disc[disc.length - 1];
        drawLostCitiesCard(ctx, cx + 4, midY + 4, colW - 8, midH - 22, s, topD, { highlight: canDrawDisc, hintGlow: isHintDiscard, isFull: true, stackDepth: disc.length - 1 });
        ctx.fillStyle = 'rgba(15,23,42,0.9)'; drawRoundedRect(ctx, cx + colW - 23, midY + 3, 20, 14, 5); ctx.fill();
        ctx.fillStyle = '#fde047'; ctx.font = `800 9px ${FONT_STACK}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(`×${disc.length}`, cx + colW - 13, midY + 10);
      } else if (canDiscardHere) {
        ctx.fillStyle = `rgba(253,224,71,${0.75 + pulse * 0.25})`; ctx.font = `900 ${Math.max(10, Math.floor(colW * 0.19))}px ${FONT_STACK}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('點此棄牌', cx + colW / 2, midY + (midH - 16) / 2);
      }
      ctx.restore();
      lcHitZones.push({ kind: 'discard', suit: s.key, x: cx, y: midY, w: colW, h: midH });

      // Player column
      const myCol = st.expeditions[viewOwner][s.key], myPts = lcScoreColumn(myCol);
      const canPlayHere = myTurnNow && st.phase === 'play' && !st.handHidden && selCard && selCard.suit === s.key && lcCanPlayToExpedition(myCol, selCard) && !isAITurn(st);
      const isHintPlay = hint && hint.lcAction === 'play' && hint.suit === s.key;
      ctx.save();
      drawRoundedRect(ctx, cx, botExpY, colW, expH, 8);
      ctx.fillStyle = canPlayHere ? `rgba(74,222,128,${0.18 + pulse * 0.14})` : 'rgba(0,0,0,0.3)'; ctx.fill();
      ctx.strokeStyle = isHintPlay ? `rgba(34,211,238,${pulse})` : (canPlayHere ? `rgba(74,222,128,${pulse})` : 'rgba(245,208,138,0.28)');
      ctx.lineWidth = (canPlayHere || isHintPlay) ? 2.8 : 1.1; ctx.stroke();
      ctx.fillStyle = myPts > 0 ? '#86efac' : (myPts < 0 ? '#fca5a5' : 'rgba(253,236,200,0.72)');
      ctx.font = `900 ${Math.max(9.5, Math.floor(colW * 0.19))}px ${FONT_STACK}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(myCol.length ? `${myPts >= 0 ? '+' : ''}${myPts}${myCol.length >= 8 ? '★' : ''}` : '0', cx + colW / 2, botExpY + 2.5);
      const mCardH = Math.min(44, expH - 18), mStep = myCol.length > 1 ? Math.min(15, (expH - 18 - mCardH) / (myCol.length - 1)) : 0;
      myCol.forEach((c, ci) => drawLostCitiesCard(ctx, cx + 2.5, botExpY + 16 + ci * mStep, colW - 5, mCardH, s, c, { isFull: ci === myCol.length - 1 }));
      if (canPlayHere && myCol.length === 0) {
        ctx.fillStyle = '#86efac'; ctx.font = `900 ${Math.max(10, Math.floor(colW * 0.19))}px ${FONT_STACK}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('▶ 投入', cx + colW / 2, botExpY + expH * 0.56);
      }
      ctx.restore();
      lcHitZones.push({ kind: 'expedition', suit: s.key, x: cx, y: botExpY, w: colW, h: expH });
    });

    // Deck Pill
    const deckW = Math.min(82, colW * 1.25), deckH = 24, deckX = w - padX - deckW, deckY = topY + 2;
    const canDrawDeck = myTurnNow && st.phase === 'draw' && !st.handHidden && !isAITurn(st);
    const isHintDeck = hint && hint.lcDraw === 'deck';
    ctx.save();
    drawRoundedRect(ctx, deckX, deckY, deckW, deckH, 999);
    ctx.fillStyle = isHintDeck ? '#0891b2' : (canDrawDeck ? `rgba(13,148,136,${0.88 + pulse * 0.12})` : 'rgba(20,14,9,0.9)'); ctx.fill();
    ctx.strokeStyle = isHintDeck ? '#22d3ee' : (canDrawDeck ? '#fde047' : 'rgba(253,224,71,0.5)');
    ctx.lineWidth = (canDrawDeck || isHintDeck) ? 2.4 : 1.2; ctx.stroke();
    ctx.fillStyle = '#fef3c7'; ctx.font = `900 10.5px ${FONT_STACK}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(`🃏 牌庫 ${st.deck.length}`, deckX + deckW / 2, deckY + deckH / 2);
    ctx.restore();
    lcHitZones.push({ kind: 'deck', x: deckX, y: deckY, w: deckW, h: deckH });

    if (st.handHidden) {
      ctx.save(); drawRoundedRect(ctx, padX, handY, w - padX * 2, handH, 12);
      ctx.fillStyle = 'rgba(109,40,217,0.34)'; ctx.fill(); ctx.strokeStyle = '#c4b5fd'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#f3e8ff'; ctx.font = `900 ${Math.max(12.5, Math.floor(w * 0.036))}px ${FONT_STACK}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(`🙈 請交機給${st.turn === 'p1' ? '下方' : '上方'}玩家，點擊此處顯示手牌`, w / 2, handY + handH / 2);
      ctx.restore();
      lcHitZones.push({ kind: 'reveal', x: padX, y: handY, w: w - padX * 2, h: handH });
      return;
    }

    const hand = st.hands[viewOwner], hGap = Math.max(3, w * 0.008);
    const cardW = (w - padX * 2 - hGap * 7) / 8, cardH = Math.min(handH - 4, cardW * 1.62);
    const baseY = handY + (handH - cardH);
    hand.forEach((card, i) => {
      const s = LC_SUITS[LC_SUIT_INDEX[card.suit]], isSel = card.id === st.selectedCardId, isHinted = hint && hint.cardId === card.id;
      const x = padX + i * (cardW + hGap), y = baseY - (isSel ? 11 : (isHinted ? 6 : 0));
      drawLostCitiesCard(ctx, x, y, cardW, cardH, s, card, { highlight: isSel, hintGlow: isHinted, isFull: true });
      lcHitZones.push({ kind: 'hand', cardId: card.id, x, y: y - 4, w: cardW, h: cardH + 10 });
    });
  }

  // ==================== 10. 點格棋 (DOTS & BOXES — v4.0 VINTAGE GRAPH NOTEBOOK) ====================
  function drawDotsBoxesBoard(ctx, st, now, env) {
    const { cellSize, boardPad, cellCenter } = env;
    const n = st.dots, span = (n - 1) * cellSize;
    const w = boardPad * 2 + span, h = boardPad * 2 + span;

    // Warm vintage graph notebook paper with soft aged edge vignette
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.1, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    bg.addColorStop(0, '#fffcf2'); bg.addColorStop(0.75, '#f8eed4'); bg.addColorStop(1, '#e8d5a8');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

    // Subtle vintage blue graph ruling + red margin line
    ctx.save();
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.11)'; ctx.lineWidth = 1;
    const step = Math.max(14, Math.floor(cellSize / 3));
    for (let x = 0; x < w; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.22)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(Math.max(10, boardPad * 0.55), 0); ctx.lineTo(Math.max(10, boardPad * 0.55), h); ctx.stroke();
    ctx.strokeStyle = 'rgba(146, 64, 14, 0.25)'; ctx.lineWidth = 2;
    drawRoundedRect(ctx, 2, 2, w - 4, h - 4, 8); ctx.stroke();
    ctx.restore();

    for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) {
      const owner = st.boxes[r][c], bx = boardPad + c * cellSize, by = boardPad + r * cellSize;
      if (owner >= 0) {
        const pl = PARTY_PLAYERS[owner % PARTY_PLAYERS.length];
        ctx.save(); drawRoundedRect(ctx, bx + 4, by + 4, cellSize - 8, cellSize - 8, 7);
        ctx.fillStyle = pl.light; ctx.fill();
        ctx.fillStyle = pl.color;
        ctx.font = `900 ${Math.max(13, Math.floor(cellSize * 0.42))}px ${FONT_STACK}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(pl.initial, bx + cellSize / 2, by + cellSize / 2);
        ctx.restore();
      }
    }

    for (let r = 0; r < n; r++) for (let c = 0; c < n - 1; c++) {
      const x1 = boardPad + c * cellSize, y1 = boardPad + r * cellSize, x2 = x1 + cellSize;
      const owner = st.hEdges[r][c], isLast = st.lastEdge && st.lastEdge.type === 'h' && st.lastEdge.r === r && st.lastEdge.c === c;
      ctx.save();
      if (owner >= 0) {
        ctx.strokeStyle = PARTY_PLAYERS[owner % PARTY_PLAYERS.length].color;
        ctx.lineWidth = Math.max(4.5, cellSize * 0.13); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y1); ctx.stroke();
        if (isLast) { ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.2; ctx.stroke(); }
      } else {
        ctx.strokeStyle = 'rgba(120,113,108,0.38)'; ctx.lineWidth = 2; ctx.setLineDash([4, 5]);
        ctx.beginPath(); ctx.moveTo(x1 + 8, y1); ctx.lineTo(x2 - 8, y1); ctx.stroke();
      }
      ctx.restore();
    }

    for (let r = 0; r < n - 1; r++) for (let c = 0; c < n; c++) {
      const x1 = boardPad + c * cellSize, y1 = boardPad + r * cellSize, y2 = y1 + cellSize;
      const owner = st.vEdges[r][c], isLast = st.lastEdge && st.lastEdge.type === 'v' && st.lastEdge.r === r && st.lastEdge.c === c;
      ctx.save();
      if (owner >= 0) {
        ctx.strokeStyle = PARTY_PLAYERS[owner % PARTY_PLAYERS.length].color;
        ctx.lineWidth = Math.max(4.5, cellSize * 0.13); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1, y2); ctx.stroke();
        if (isLast) { ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.2; ctx.stroke(); }
      } else {
        ctx.strokeStyle = 'rgba(120,113,108,0.38)'; ctx.lineWidth = 2; ctx.setLineDash([4, 5]);
        ctx.beginPath(); ctx.moveTo(x1, y1 + 8); ctx.lineTo(x1, y2 - 8); ctx.stroke();
      }
      ctx.restore();
    }

    if (FCS.hintMove && FCS.hintMove.game === 'dotsboxes' && FCS.hintMove.edge) {
      const e = FCS.hintMove.edge, pulse = animOn() ? (0.55 + 0.45 * Math.sin(now * 0.01)) : 0.92;
      ctx.save(); ctx.strokeStyle = `rgba(34,211,238,${pulse})`; ctx.lineWidth = Math.max(6, cellSize * 0.17); ctx.lineCap = 'round';
      ctx.beginPath();
      if (e.type === 'h') { ctx.moveTo(boardPad + e.c * cellSize, boardPad + e.r * cellSize); ctx.lineTo(boardPad + (e.c + 1) * cellSize, boardPad + e.r * cellSize); }
      else { ctx.moveTo(boardPad + e.c * cellSize, boardPad + e.r * cellSize); ctx.lineTo(boardPad + e.c * cellSize, boardPad + (e.r + 1) * cellSize); }
      ctx.stroke(); ctx.restore();
    }

    const dotR = Math.max(4.8, cellSize * 0.13);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const pt = cellCenter(c, r);
      const dg = ctx.createRadialGradient(pt.x - dotR * 0.3, pt.y - dotR * 0.3, 1, pt.x, pt.y, dotR);
      dg.addColorStop(0, '#64748b'); dg.addColorStop(0.5, '#1e293b'); dg.addColorStop(1, '#020617');
      ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(pt.x, pt.y, dotR, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.beginPath(); ctx.arc(pt.x - dotR * 0.28, pt.y - dotR * 0.28, dotR * 0.26, 0, Math.PI * 2); ctx.fill();
    }
  }

  // ==================== 12. 中國跳棋 (CHINESE CHECKERS — 2–6P · RACE & 💥 CAPTURE) ====================
  function ccHoleScreenPos(q, r, cx, cy, spacing) {
    return { x: cx + (q + r * 0.5) * spacing, y: cy + (r * 0.8660254) * spacing };
  }

  function drawGlassMarble(ctx, x, y, rad, owner, isSelected, canCapturePulse = false) {
    const pl = PARTY_PLAYERS[owner % PARTY_PLAYERS.length];
    ctx.save(); ctx.translate(x, y);
    // Soft ambient occlusion + cast shadow
    ctx.fillStyle = isSelected ? 'rgba(0,0,0,0.52)' : 'rgba(0,0,0,0.36)';
    ctx.beginPath(); ctx.ellipse(1.5, rad * 0.28, rad * 0.96, rad * 0.88, 0, 0, Math.PI * 2); ctx.fill();
    if (isSelected) {
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.arc(0, 0, rad + 3.4, 0, Math.PI * 2); ctx.stroke();
    } else if (canCapturePulse) {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.78)'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(0, 0, rad + 2.4, 0, Math.PI * 2); ctx.stroke();
    }
    // Deep translucent glass sphere base
    const g = ctx.createRadialGradient(-rad * 0.32, -rad * 0.34, rad * 0.06, 0, 0, rad);
    g.addColorStop(0, pl.hexLight); g.addColorStop(0.38, pl.color); g.addColorStop(0.84, pl.hexDark); g.addColorStop(1, '#090d16');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.fill();
    // Internal glass caustic refraction glow at bottom-right
    const caustic = ctx.createRadialGradient(rad * 0.28, rad * 0.3, 0.5, rad * 0.25, rad * 0.28, rad * 0.52);
    caustic.addColorStop(0, 'rgba(255, 255, 255, 0.62)');
    caustic.addColorStop(0.5, pl.hexLight + '66');
    caustic.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = caustic; ctx.beginPath(); ctx.arc(0, 0, rad * 0.92, 0, Math.PI * 2); ctx.fill();
    // Crisp top-left glass specular glint
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.beginPath(); ctx.ellipse(-rad * 0.32, -rad * 0.34, rad * 0.28, rad * 0.15, -0.62, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.arc(-rad * 0.45, -rad * 0.14, rad * 0.08, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawChineseCheckersBoard(ctx, st, now, env) {
    const { dpr, activeAnim } = env;
    const w = ctx.canvas.width / dpr, h = ctx.canvas.height / dpr;
    const cx = w / 2, cy = h / 2;
    const spacing = Math.min(w / 10.6, h / 11.8);
    const holeR = spacing * 0.36;
    ccHitZones = [];

    const woodTex = getAsset('tex_wood_kaya');
    if (st.ruleMode === 'capture') {
      const bg = ctx.createRadialGradient(cx, cy, spacing, cx, cy, Math.max(w, h) * 0.65);
      bg.addColorStop(0, '#312e81'); bg.addColorStop(0.55, '#1e1b4b'); bg.addColorStop(1, '#0f172a');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    } else if (woodTex) {
      drawCoverImage(ctx, woodTex, 0, 0, w, h, 1);
      const vig = ctx.createRadialGradient(cx, cy, spacing * 2.5, cx, cy, Math.max(w, h) * 0.72);
      vig.addColorStop(0, 'rgba(255, 248, 220, 0.08)'); vig.addColorStop(1, 'rgba(42, 22, 8, 0.44)');
      ctx.fillStyle = vig; ctx.fillRect(0, 0, w, h);
    } else {
      const bg = ctx.createRadialGradient(cx, cy, spacing, cx, cy, Math.max(w, h) * 0.65);
      bg.addColorStop(0, '#f3d8a3'); bg.addColorStop(0.65, '#cfa05a'); bg.addColorStop(1, '#8c5a22');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    }

    // Star Polygon
    const starOuter = spacing * 6.55, starInner = spacing * 3.78;
    ctx.save(); ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 6, rad = i % 2 === 0 ? starOuter : starInner;
      const px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = st.ruleMode === 'capture' ? 'rgba(255, 250, 235, 0.12)' : 'rgba(255, 250, 235, 0.34)'; ctx.fill();
    ctx.strokeStyle = st.ruleMode === 'capture' ? '#fbbf24' : '#6b3e14'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.restore();

    // Dynamic 6-corner tints mapped to active players
    const cornerTints = {};
    (st.playerCorners || []).forEach((cornerIdx, owner) => {
      cornerTints[cornerIdx] = PARTY_PLAYERS[owner % PARTY_PLAYERS.length].light;
    });

    // Connecting lines
    ctx.save();
    ctx.strokeStyle = st.ruleMode === 'capture' ? 'rgba(254, 243, 199, 0.2)' : 'rgba(92, 52, 16, 0.22)'; ctx.lineWidth = 1.2;
    for (const hole of CC_HOLES) {
      const p1 = ccHoleScreenPos(hole.q, hole.r, cx, cy, spacing);
      for (const [dq, dr] of [[1, 0], [0, 1], [1, -1]]) {
        const nb = CC_HOLE_MAP[`${hole.q + dq},${hole.r + dr}`];
        if (!nb) continue;
        const p2 = ccHoleScreenPos(nb.q, nb.r, cx, cy, spacing);
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      }
    }
    ctx.restore();

    const validMap = new Map((st.validMoves || []).map(m => [`${m.q},${m.r}`, m]));
    const pulse = animOn() ? (0.55 + 0.45 * Math.sin(now * 0.009)) : 0.9;

    for (const hole of CC_HOLES) {
      const pt = ccHoleScreenPos(hole.q, hole.r, cx, cy, spacing);
      if (cornerTints[hole.corner]) {
        ctx.fillStyle = cornerTints[hole.corner];
        ctx.beginPath(); ctx.arc(pt.x, pt.y, holeR * 1.28, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = st.ruleMode === 'capture' ? 'rgba(15, 23, 42, 0.65)' : 'rgba(62, 34, 10, 0.45)';
      ctx.beginPath(); ctx.arc(pt.x, pt.y, holeR * 0.72, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255, 245, 220, 0.35)'; ctx.lineWidth = 1; ctx.stroke();

      const vm = validMap.get(hole.key);
      if (vm) {
        ctx.save();
        const isCap = vm.kind === 'capture';
        ctx.fillStyle = isCap ? `rgba(239, 68, 68, ${0.45 + pulse * 0.35})` : (vm.jumps > 0 ? `rgba(250, 204, 21, ${0.42 + pulse * 0.3})` : `rgba(34, 197, 94, ${0.42 + pulse * 0.3})`);
        ctx.strokeStyle = isCap ? '#fde047' : (vm.jumps > 0 ? '#f59e0b' : '#16a34a');
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, holeR * 1.0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      ccHitZones.push({ q: hole.q, r: hole.r, x: pt.x, y: pt.y, rad: spacing * 0.48 });
    }

    // Highlight jumped target marble in Capture mode when selected
    if (st.ruleMode === 'capture' && st.validMoves && st.validMoves.length > 0) {
      st.validMoves.forEach(vm => {
        if (vm.capQ !== undefined) {
          const cpt = ccHoleScreenPos(vm.capQ, vm.capR, cx, cy, spacing);
          ctx.save();
          ctx.strokeStyle = `rgba(239, 68, 68, ${0.6 + pulse * 0.4})`; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(cpt.x, cpt.y, holeR * 1.25, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
        }
      });
    }

    if (st.lastMove) {
      const a = ccHoleScreenPos(st.lastMove.fromQ, st.lastMove.fromR, cx, cy, spacing);
      const b = ccHoleScreenPos(st.lastMove.toQ, st.lastMove.toR, cx, cy, spacing);
      ctx.save(); ctx.strokeStyle = 'rgba(253, 224, 71, 0.78)'; ctx.lineWidth = 2.6; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore();
    }

    if (FCS.hintMove && FCS.hintMove.game === 'chinesecheckers') {
      const a = ccHoleScreenPos(FCS.hintMove.fromQ, FCS.hintMove.fromR, cx, cy, spacing);
      const b = ccHoleScreenPos(FCS.hintMove.toQ, FCS.hintMove.toR, cx, cy, spacing);
      ctx.save(); ctx.strokeStyle = `rgba(34, 211, 238, ${pulse})`; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.beginPath(); ctx.arc(a.x, a.y, holeR * 1.2, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(b.x, b.y, holeR * 1.15, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    // Marbles
    for (const p of st.pieces) {
      if (activeAnim && activeAnim.game === 'chinesecheckers' && activeAnim.pieceId === p.id) continue;
      const pt = ccHoleScreenPos(p.q, p.r, cx, cy, spacing);
      const sel = p.id === st.selectedId;
      const canCap = st.ruleMode === 'capture' && !st.gameOver && (st.mustChainPieceId === null || st.mustChainPieceId === p.id) && ccGetCaptureMoves(p, st.pieces).length > 0;
      drawGlassMarble(ctx, pt.x, pt.y + (sel ? -4 : 0), holeR * 1.05, p.owner, sel, canCap);
    }

    // Mode badge watermark in top-left of board
    ctx.save();
    const badgeTxt = st.ruleMode === 'capture' ? `💥 食棋模式 · 餘 ${st.pieces.length} 粒` : `🏁 競速模式 · ${st.playerCount}人`;
    drawRoundedRect(ctx, 8, 8, 128, 22, 999);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)'; ctx.fill();
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.5)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#fef3c7'; ctx.font = `900 10.5px ${FONT_STACK}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(badgeTxt, 72, 19);
    ctx.restore();

    // Multi-hop jump animation
    if (activeAnim && activeAnim.game === 'chinesecheckers') {
      const a = activeAnim, p = st.pieces.find(x => x.id === a.pieceId);
      if (p) {
        const totalT = Math.min(1, (now - a.startTime) / a.duration);
        const segs = Math.max(1, a.path.length - 1), scaled = totalT * segs;
        const segIdx = Math.min(segs - 1, Math.floor(scaled)), localT = scaled - segIdx;
        const pA = ccHoleScreenPos(a.path[segIdx].q, a.path[segIdx].r, cx, cy, spacing);
        const pB = ccHoleScreenPos(a.path[segIdx + 1].q, a.path[segIdx + 1].r, cx, cy, spacing);
        const mx = pA.x + (pB.x - pA.x) * localT;
        const my = pA.y + (pB.y - pA.y) * localT - Math.sin(localT * Math.PI) * spacing * 0.65;
        drawGlassMarble(ctx, mx, my, holeR * (1.05 + Math.sin(localT * Math.PI) * 0.2), p.owner, false, false);
        if (totalT >= 1 && env.onCCAnimFinish) env.onCCAnimFinish();
      }
    }
  }

  // ==================== 13. 大食細井字棋 (GOBBLET GOBBLERS) ====================
  function drawGobblerCharacter(ctx, x, y, maxR, owner, size, isSelected) {
    const scaleMap = { 1: 0.46, 2: 0.72, 3: 0.96 }, r = maxR * (scaleMap[size] || 0.7);
    const pl = PARTY_PLAYERS[owner % PARTY_PLAYERS.length];
    ctx.save(); ctx.translate(x, y + (isSelected ? -6 : 0));
    ctx.fillStyle = isSelected ? 'rgba(0,0,0,0.46)' : 'rgba(0,0,0,0.32)';
    ctx.beginPath(); ctx.ellipse(0, r * 0.72, r * 0.85, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    if (isSelected) { ctx.strokeStyle = '#fde047'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, r + 4, 0, Math.PI * 2); ctx.stroke(); }

    const bg = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
    bg.addColorStop(0, pl.hexLight); bg.addColorStop(0.48, pl.color); bg.addColorStop(1, pl.hexDark);
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(0, -r * 0.15, r * 0.76, Math.PI, 0, false);
    ctx.lineTo(r * 0.84, r * 0.62); ctx.quadraticCurveTo(0, r * 0.86, -r * 0.84, r * 0.62); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1.6; ctx.stroke();

    if (size >= 2) {
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.moveTo(-r * 0.25, -r * 0.85); ctx.lineTo(-r * 0.1, -r * 1.12);
      ctx.lineTo(0, -r * 0.92); ctx.lineTo(r * 0.1, -r * 1.12); ctx.lineTo(r * 0.25, -r * 0.85); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-r * 0.24, -r * 0.15, r * 0.17, 0, Math.PI * 2); ctx.arc(r * 0.24, -r * 0.15, r * 0.17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.arc(-r * 0.22, -r * 0.15, r * 0.08, 0, Math.PI * 2); ctx.arc(r * 0.22, -r * 0.15, r * 0.08, 0, Math.PI * 2); ctx.fill();

    const lbl = size === 3 ? '大' : (size === 2 ? '中' : '細');
    ctx.fillStyle = 'rgba(15, 23, 42, 0.75)'; drawRoundedRect(ctx, -r * 0.34, r * 0.14, r * 0.68, r * 0.42, 6); ctx.fill();
    ctx.fillStyle = '#fef3c7'; ctx.font = `900 ${Math.max(9, Math.floor(r * 0.36))}px ${FONT_STACK}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(lbl, 0, r * 0.36);
    ctx.restore();
  }

  function drawGobbletBoard(ctx, st, now, env) {
    const { dpr } = env;
    const w = ctx.canvas.width / dpr, h = ctx.canvas.height / dpr;
    gobHitZones = [];

    const woodTex = getAsset('tex_wood_kaya');
    if (woodTex) {
      drawCoverImage(ctx, woodTex, 0, 0, w, h, 1);
      const vg = ctx.createLinearGradient(0, 0, 0, h);
      vg.addColorStop(0, 'rgba(255,245,220,0.08)'); vg.addColorStop(0.76, 'rgba(74,43,19,0.22)'); vg.addColorStop(1, 'rgba(32,16,6,0.72)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
    } else {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#f4dca8'); bg.addColorStop(0.75, '#dfb874'); bg.addColorStop(1, '#4a2b13');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    }

    const n = st.size, trayH = Math.max(72, Math.min(92, h * 0.22));
    const boardAvailH = h - trayH - 16, boardSide = Math.min(w - 20, boardAvailH);
    const ox = (w - boardSide) / 2, oy = 10 + (boardAvailH - boardSide) / 2, cs = boardSide / n;

    drawRoundedRect(ctx, ox - 5, oy - 5, boardSide + 10, boardSide + 10, 14);
    ctx.fillStyle = '#7c4a1d'; ctx.fill(); ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 1.6; ctx.stroke();

    const pulse = animOn() ? (0.55 + 0.45 * Math.sin(now * 0.009)) : 0.9;
    const activeSize = st.selectedReserve ? st.selectedReserve.size
      : (st.selectedCell ? (gobTop(st.board, st.selectedCell.c, st.selectedCell.r) || {}).size : 0);

    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const x = ox + c * cs, y = oy + r * cs, top = gobTop(st.board, c, r);
      const isValidTarget = activeSize > 0 && (!top || activeSize > top.size) && !(st.selectedCell && st.selectedCell.c === c && st.selectedCell.r === r);
      const isSelCell = st.selectedCell && st.selectedCell.c === c && st.selectedCell.r === r;

      drawRoundedRect(ctx, x + 4, y + 4, cs - 8, cs - 8, 11);
      ctx.fillStyle = isValidTarget ? `rgba(74, 222, 128, ${0.28 + pulse * 0.2})` : '#fff7e6'; ctx.fill();
      ctx.strokeStyle = isValidTarget ? '#16a34a' : (isSelCell ? '#f59e0b' : '#c99b5b');
      ctx.lineWidth = (isValidTarget || isSelCell) ? 3 : 1.8; ctx.stroke();

      if (st.board[r][c].length > 1) {
        ctx.fillStyle = 'rgba(120,53,15,0.55)'; ctx.font = `800 9.5px ${FONT_STACK}`;
        ctx.textAlign = 'right'; ctx.textBaseline = 'top'; ctx.fillText(`疊×${st.board[r][c].length}`, x + cs - 8, y + 7);
      }
      if (top) drawGobblerCharacter(ctx, x + cs / 2, y + cs / 2 + 2, cs * 0.42, top.owner, top.size, isSelCell);
      gobHitZones.push({ kind: 'cell', c, r, x, y, w: cs, h: cs });
    }

    if (st.winLine && st.winLine.length >= 3) {
      const a = st.winLine[0], b = st.winLine[st.winLine.length - 1];
      ctx.save(); ctx.strokeStyle = `rgba(250, 204, 21, ${pulse})`; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ox + (a.c + 0.5) * cs, oy + (a.r + 0.5) * cs); ctx.lineTo(ox + (b.c + 0.5) * cs, oy + (b.r + 0.5) * cs); ctx.stroke(); ctx.restore();
    }
    if (FCS.hintMove && FCS.hintMove.game === 'gobblet') {
      const hm = FCS.hintMove;
      ctx.save(); ctx.strokeStyle = `rgba(34, 211, 238, ${pulse})`; ctx.lineWidth = 4;
      drawRoundedRect(ctx, ox + hm.toC * cs + 5, oy + hm.toR * cs + 5, cs - 10, cs - 10, 10); ctx.stroke(); ctx.restore();
    }

    const trayY = h - trayH - 4;
    drawRoundedRect(ctx, 8, trayY, w - 16, trayH, 12);
    ctx.fillStyle = 'rgba(28, 18, 10, 0.86)'; ctx.fill();
    ctx.strokeStyle = PARTY_PLAYERS[st.turn % PARTY_PLAYERS.length].glow; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fef3c7'; ctx.font = `900 11px ${FONT_STACK}`; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(`${PARTY_PLAYERS[st.turn].name} 備用大食細棋（點擊揀選）：`, 18, trayY + 6);

    const myRes = st.reserves[st.turn] || [], counts = { 3: 0, 2: 0, 1: 0 };
    myRes.forEach(s => { counts[s] = (counts[s] || 0) + 1; });
    const slotW = (w - 36) / 3;
    [3, 2, 1].forEach((sz, idx) => {
      const sx = 18 + idx * slotW, sy = trayY + 23, sh = trayH - 28, has = counts[sz] > 0;
      const isSel = st.selectedReserve && st.selectedReserve.owner === st.turn && st.selectedReserve.size === sz;
      ctx.save(); drawRoundedRect(ctx, sx + 3, sy, slotW - 6, sh, 9);
      ctx.fillStyle = isSel ? 'rgba(245, 158, 11, 0.32)' : (has ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.02)'); ctx.fill();
      ctx.strokeStyle = isSel ? '#fde047' : 'rgba(255,255,255,0.18)'; ctx.lineWidth = isSel ? 2.4 : 1; ctx.stroke();
      ctx.globalAlpha = has ? 1 : 0.28;
      drawGobblerCharacter(ctx, sx + slotW * 0.34, sy + sh * 0.54, Math.min(sh * 0.45, 22), st.turn, sz, false);
      ctx.fillStyle = '#fffbeb'; ctx.font = `900 12px ${FONT_STACK}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(`×${counts[sz]}`, sx + slotW * 0.62, sy + sh * 0.52);
      ctx.restore();
      if (has) gobHitZones.push({ kind: 'reserve', size: sz, x: sx + 3, y: sy, w: slotW - 6, h: sh });
    });
  }

  // ==================== 14. 奇幻蛇梯大冒險 (SNAKES & LADDERS — v4.0 STORYBOOK ISLAND) ====================
  function drawWoodenLadder(ctx, x1, y1, x2, y2, width) {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * (width / 2), ny = (dx / len) * (width / 2);
    ctx.save();
    // Soft cast shadow on island terrain
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.42)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1 + nx + 3.5, y1 + ny + 4.5); ctx.lineTo(x2 + nx + 3.5, y2 + ny + 4.5);
    ctx.moveTo(x1 - nx + 3.5, y1 - ny + 4.5); ctx.lineTo(x2 - nx + 3.5, y2 - ny + 4.5);
    ctx.stroke();

    // Wooden rungs with bevel highlight & rope lashings
    const rungs = Math.max(4, Math.floor(len / 17));
    for (let i = 1; i < rungs; i++) {
      const t = i / rungs, rx = x1 + dx * t, ry = y1 + dy * t;
      ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 4.6;
      ctx.beginPath(); ctx.moveTo(rx + nx + 2, ry + ny + 3); ctx.lineTo(rx - nx + 2, ry - ny + 3); ctx.stroke();
      ctx.strokeStyle = '#b45309'; ctx.lineWidth = 4.2;
      ctx.beginPath(); ctx.moveTo(rx + nx, ry + ny); ctx.lineTo(rx - nx, ry - ny); ctx.stroke();
      ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(rx + nx * 0.9, ry + ny * 0.9 - 0.8); ctx.lineTo(rx - nx * 0.9, ry - ny * 0.9 - 0.8); ctx.stroke();
    }

    // Thick oak side rails with warm sunlit edge
    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(x1 + nx, y1 + ny); ctx.lineTo(x2 + nx, y2 + ny);
    ctx.moveTo(x1 - nx, y1 - ny); ctx.lineTo(x2 - nx, y2 - ny);
    ctx.stroke();
    ctx.strokeStyle = '#d97706'; ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(x1 + nx, y1 + ny); ctx.lineTo(x2 + nx, y2 + ny);
    ctx.moveTo(x1 - nx, y1 - ny); ctx.lineTo(x2 - nx, y2 - ny);
    ctx.stroke();
    ctx.strokeStyle = '#fef3c7'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x1 + nx - 0.8, y1 + ny - 0.8); ctx.lineTo(x2 + nx - 0.8, y2 + ny - 0.8);
    ctx.moveTo(x1 - nx - 0.8, y1 - ny - 0.8); ctx.lineTo(x2 - nx - 0.8, y2 - ny - 0.8);
    ctx.stroke();

    // Rope lashing knots at joints
    ctx.fillStyle = '#fef08a';
    for (let i = 1; i < rungs; i++) {
      const t = i / rungs, rx = x1 + dx * t, ry = y1 + dy * t;
      ctx.beginPath(); ctx.arc(rx + nx, ry + ny, 2.2, 0, Math.PI * 2); ctx.arc(rx - nx, ry - ny, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawWhimsicalSnake(ctx, x1, y1, x2, y2, colorMain, colorStripe) {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len, wave = Math.min(30, len * 0.24);
    const c1x = x1 + dx * 0.32 + nx * wave, c1y = y1 + dy * 0.32 + ny * wave;
    const c2x = x1 + dx * 0.68 - nx * wave, c2y = y1 + dy * 0.68 - ny * wave;
    const bezPt = (t) => {
      const mt = 1 - t;
      return {
        x: mt * mt * mt * x1 + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * x2,
        y: mt * mt * mt * y1 + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * y2
      };
    };

    ctx.save();
    // Cast shadow under curved body
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.38)'; ctx.lineWidth = 11.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x1 + 3, y1 + 4.5); ctx.bezierCurveTo(c1x + 3, c1y + 4.5, c2x + 3, c2y + 4.5, x2 + 3, y2 + 4.5); ctx.stroke();

    // Tapered hand-painted snake body segments (thick near head, slim at tail)
    const segs = 22;
    for (let i = segs - 1; i >= 0; i--) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      const p0 = bezPt(t0), p1 = bezPt(t1);
      const wBody = 10.5 * (1 - t0 * 0.62);
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = wBody + 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      ctx.strokeStyle = i % 2 === 0 ? colorMain : colorStripe; ctx.lineWidth = wBody;
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      // Glossy dorsal ridge highlight
      ctx.strokeStyle = 'rgba(255,255,255,0.34)'; ctx.lineWidth = Math.max(1.2, wBody * 0.28);
      ctx.beginPath(); ctx.moveTo(p0.x - 1, p0.y - 1.2); ctx.lineTo(p1.x - 1, p1.y - 1.2); ctx.stroke();
    }

    // Expressive cartoon snake head oriented toward tail/forward curve
    const headAng = Math.atan2(y1 - c1y, x1 - c1x);
    ctx.translate(x1, y1); ctx.rotate(headAng);
    // Red forked tongue
    ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(13, 0); ctx.lineTo(16, -2.8); ctx.moveTo(13, 0); ctx.lineTo(16, 2.8); ctx.stroke();
    // Rounded sculpted head
    ctx.fillStyle = colorMain; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(0, 0, 9.5, 7.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Big cartoon eyes with white glint
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(2.2, -3.4, 2.7, 0, Math.PI * 2); ctx.arc(2.2, 3.4, 2.7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.arc(3.0, -3.4, 1.35, 0, Math.PI * 2); ctx.arc(3.0, 3.4, 1.35, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(2.3, -4.1, 0.65, 0, Math.PI * 2); ctx.arc(2.3, 2.7, 0.65, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawDiceFace(ctx, x, y, size, val, angle = 0) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    ctx.fillStyle = 'rgba(0,0,0,0.48)'; drawRoundedRect(ctx, -size / 2 + 2.5, -size / 2 + 5, size, size, size * 0.24); ctx.fill();
    const g = ctx.createLinearGradient(-size / 2, -size / 2, size / 2, size / 2);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.65, '#f1f5f9'); g.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = g; drawRoundedRect(ctx, -size / 2, -size / 2, size, size, size * 0.24); ctx.fill();
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2; ctx.stroke();
    // Glossy inner bevel highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.4;
    drawRoundedRect(ctx, -size / 2 + 2, -size / 2 + 2, size - 4, size - 4, size * 0.2); ctx.stroke();
    const pips = {
      1: [[0, 0]], 2: [[-0.26, -0.26], [0.26, 0.26]], 3: [[-0.26, -0.26], [0, 0], [0.26, 0.26]],
      4: [[-0.26, -0.26], [0.26, -0.26], [-0.26, 0.26], [0.26, 0.26]],
      5: [[-0.26, -0.26], [0.26, -0.26], [0, 0], [-0.26, 0.26], [0.26, 0.26]],
      6: [[-0.26, -0.28], [0.26, -0.28], [-0.26, 0], [0.26, 0], [-0.26, 0.28], [0.26, 0.28]]
    }[val || 1];
    ctx.fillStyle = (val === 1 || val === 4) ? '#dc2626' : '#0f172a';
    pips.forEach(([px, py]) => {
      const pr = size * (val === 1 ? 0.135 : 0.095);
      ctx.beginPath(); ctx.arc(px * size, py * size, pr, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(px * size - pr * 0.25, py * size - pr * 0.25, pr * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = (val === 1 || val === 4) ? '#dc2626' : '#0f172a';
    });
    ctx.restore();
  }

  function drawSnakesLaddersBoard(ctx, st, now, env) {
    const { cellSize, boardPad, cellCenter, slAnim } = env;
    const w = boardPad * 2 + 6 * cellSize, h = boardPad * 2 + 6 * cellSize;

    // 1. Full-bleed Switch Storybook Fantasy Adventure Island Map (WebP)
    const islandImg = getAsset('board_snakes');
    if (islandImg) {
      drawCoverImage(ctx, islandImg, 0, 0, w, h, 1);
      // Warm wooden storybook frame border
      ctx.save();
      ctx.strokeStyle = 'rgba(120, 53, 15, 0.72)'; ctx.lineWidth = Math.max(4, boardPad * 0.65);
      ctx.strokeRect(2, 2, w - 4, h - 4);
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.52)'; ctx.lineWidth = 1.6;
      drawRoundedRect(ctx, boardPad - 2, boardPad - 2, 6 * cellSize + 4, 6 * cellSize + 4, 10); ctx.stroke();
      ctx.restore();
    } else {
      ctx.fillStyle = '#3b240b'; ctx.fillRect(0, 0, w, h);
    }

    // 2. Winding dotted golden adventure trail connecting 1 → 36
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 251, 235, 0.58)'; ctx.lineWidth = Math.max(2.2, cellSize * 0.055);
    ctx.setLineDash([5, 6]); ctx.lineCap = 'round';
    ctx.beginPath();
    for (let tile = 1; tile <= 36; tile++) {
      const g = slTileToGrid(tile), pt = cellCenter(g.c, g.r);
      if (tile === 1) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();

    // 3. Integrated Storybook Stepping-Stone Tiles (let the island art shine through!)
    for (let tile = 1; tile <= 36; tile++) {
      const { c, r } = slTileToGrid(tile), x = boardPad + c * cellSize, y = boardPad + r * cellSize;
      const isGoal = tile === 36, isStart = tile === 1;
      const hasLadder = Boolean(SL_LADDERS[tile]);
      const hasSnake = Boolean(SL_SNAKES[tile]);

      ctx.save();
      drawRoundedRect(ctx, x + 2.5, y + 2.5, cellSize - 5, cellSize - 5, Math.max(7, cellSize * 0.16));
      if (isGoal) {
        const gg = ctx.createRadialGradient(x + cellSize / 2, y + cellSize / 2, 2, x + cellSize / 2, y + cellSize / 2, cellSize * 0.58);
        gg.addColorStop(0, 'rgba(254, 240, 138, 0.92)'); gg.addColorStop(1, 'rgba(217, 119, 6, 0.84)');
        ctx.fillStyle = gg; ctx.fill();
        ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 2.4; ctx.stroke();
      } else if (isStart) {
        ctx.fillStyle = 'rgba(187, 247, 208, 0.78)'; ctx.fill();
        ctx.strokeStyle = '#15803d'; ctx.lineWidth = 2.2; ctx.stroke();
      } else {
        // Translucent parchment tile letting rivers, bridges, forest & castle show clearly
        ctx.fillStyle = islandImg
          ? (hasLadder ? 'rgba(254, 249, 195, 0.42)' : (hasSnake ? 'rgba(254, 226, 226, 0.36)' : 'rgba(255, 251, 235, 0.28)'))
          : 'rgba(254, 243, 199, 0.9)';
        ctx.fill();
        ctx.strokeStyle = hasLadder ? 'rgba(217, 119, 6, 0.65)' : (hasSnake ? 'rgba(220, 38, 38, 0.55)' : 'rgba(255, 251, 235, 0.52)');
        ctx.lineWidth = 1.3; ctx.stroke();
      }

      // Crisp wooden-coin number badge in top-left corner of each stepping stone
      const badgeR = Math.max(8, cellSize * 0.175);
      const bx = x + 4.5 + badgeR * 0.72, by = y + 4.5 + badgeR * 0.72;
      ctx.fillStyle = isGoal ? '#92400e' : (isStart ? '#15803d' : 'rgba(28, 19, 12, 0.76)');
      ctx.beginPath(); ctx.arc(bx, by, badgeR * 0.78, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = isGoal ? '#fef08a' : 'rgba(254, 243, 199, 0.65)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#fffbeb';
      ctx.font = `900 ${Math.max(8.5, Math.floor(cellSize * 0.185))}px ${FONT_STACK}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(tile), bx, by + 0.5);

      if (isGoal) {
        ctx.font = `900 ${Math.max(16, Math.floor(cellSize * 0.44))}px ${FONT_STACK}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('👑', x + cellSize * 0.54, y + cellSize * 0.58);
      } else if (isStart) {
        ctx.fillStyle = '#14532d';
        ctx.font = `900 ${Math.max(9, Math.floor(cellSize * 0.2))}px ${FONT_STACK}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.fillText('出發', x + cellSize / 2, y + cellSize - 4);
      }
      ctx.restore();
    }

    // 4. 3D Wooden Ladders
    Object.keys(SL_LADDERS).forEach(fromStr => {
      const a = slTileToGrid(Number(fromStr)), b = slTileToGrid(SL_LADDERS[fromStr]);
      const p1 = cellCenter(a.c, a.r), p2 = cellCenter(b.c, b.r);
      drawWoodenLadder(ctx, p1.x, p1.y, p2.x, p2.y, Math.max(11, cellSize * 0.24));
    });

    // 5. Hand-Painted Cartoon Snakes
    const snakeCols = [['#16a34a', '#86efac'], ['#9333ea', '#d8b4fe'], ['#ea580c', '#fdba74'], ['#0891b2', '#67e8f9'], ['#db2777', '#f9a8d4']];
    Object.keys(SL_SNAKES).forEach((fromStr, idx) => {
      const a = slTileToGrid(Number(fromStr)), b = slTileToGrid(SL_SNAKES[fromStr]);
      const p1 = cellCenter(a.c, a.r), p2 = cellCenter(b.c, b.r);
      const [c1, c2] = snakeCols[idx % snakeCols.length];
      drawWhimsicalSnake(ctx, p1.x, p1.y, p2.x, p2.y, c1, c2);
    });

    // 6. 3D Board-Game Figurine Pawns (Pedestal + Glossy Head + Parabolic Hop)
    const offsets5 = [[-0.23, 0.17], [0.23, 0.17], [0, -0.18], [-0.23, -0.17], [0.23, -0.17]];
    const profiles = FCS.getProfiles();
    for (let i = 0; i < st.playerCount; i++) {
      let px, py, lift = 0;
      if (slAnim && slAnim.phase === 'move' && slAnim.playerIdx === i) {
        const t = Math.min(1, (now - slAnim.stepStart) / slAnim.stepDur);
        const a = slTileToGrid(slAnim.fromTile), b = slTileToGrid(slAnim.toTile);
        const p1 = cellCenter(a.c, a.r), p2 = cellCenter(b.c, b.r);
        px = p1.x + (p2.x - p1.x) * t; py = p1.y + (p2.y - p1.y) * t;
        lift = slAnim.isHop ? Math.sin(t * Math.PI) * cellSize * 0.42 : 0;
      } else {
        const g = slTileToGrid(st.positions[i]), pt = cellCenter(g.c, g.r);
        const off = offsets5[i] || [0, 0];
        px = pt.x + off[0] * cellSize; py = pt.y + off[1] * cellSize;
      }
      const pr = cellSize * (st.playerCount >= 4 ? 0.21 : 0.24);
      const pl = PARTY_PLAYERS[i % PARTY_PLAYERS.length];
      ctx.save(); ctx.translate(px, py);
      // Ground shadow shrinks as pawn hops higher
      const shScale = Math.max(0.55, 1 - lift / (cellSize * 0.9));
      ctx.fillStyle = 'rgba(0,0,0,0.44)';
      ctx.beginPath(); ctx.ellipse(0, pr * 0.62, pr * 0.92 * shScale, pr * 0.36 * shScale, 0, 0, Math.PI * 2); ctx.fill();

      ctx.translate(0, -lift);
      // Sculpted 3D pawn body pedestal
      const bodyG = ctx.createLinearGradient(-pr, 0, pr, 0);
      bodyG.addColorStop(0, pl.hexLight); bodyG.addColorStop(0.45, pl.color); bodyG.addColorStop(1, pl.hexDark);
      ctx.fillStyle = bodyG;
      ctx.beginPath();
      ctx.moveTo(-pr * 0.72, pr * 0.56);
      ctx.quadraticCurveTo(-pr * 0.55, -pr * 0.1, 0, -pr * 0.2);
      ctx.quadraticCurveTo(pr * 0.55, -pr * 0.1, pr * 0.72, pr * 0.56);
      ctx.quadraticCurveTo(0, pr * 0.76, -pr * 0.72, pr * 0.56);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = i === st.turn ? '#fde047' : 'rgba(255,255,255,0.72)'; ctx.lineWidth = i === st.turn ? 2.4 : 1.3; ctx.stroke();

      // Glossy spherical figurine head
      const headG = ctx.createRadialGradient(-pr * 0.25, -pr * 0.58, 1, 0, -pr * 0.35, pr * 0.78);
      headG.addColorStop(0, pl.hexLight); headG.addColorStop(0.45, pl.color); headG.addColorStop(1, pl.hexDark);
      ctx.fillStyle = headG;
      ctx.beginPath(); ctx.arc(0, -pr * 0.32, pr * 0.74, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = i === st.turn ? '#fde047' : '#ffffff'; ctx.lineWidth = i === st.turn ? 2.6 : 1.6; ctx.stroke();

      const slotKey = `p${i + 1}`;
      const av = (profiles[slotKey] && profiles[slotKey].avatar) || pl.initial;
      ctx.font = `900 ${Math.max(9.5, Math.floor(pr * 0.92))}px ${FONT_STACK}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(av, 0, -pr * 0.3);
      ctx.restore();
    }

    if (slAnim && slAnim.phase === 'dice') {
      const t = Math.min(1, (now - slAnim.startTime) / slAnim.diceDur);
      const showVal = t < 0.85 ? (1 + (Math.floor(now / 55) % 6)) : slAnim.diceVal;
      const spin = t < 0.85 ? Math.sin(now * 0.03) * 0.42 : 0;
      const bounce = Math.abs(Math.sin(t * Math.PI * 2.5)) * 18 * (1 - t);
      drawDiceFace(ctx, w / 2, h / 2 - bounce, Math.min(68, cellSize * 1.25), showVal, spin);
    } else if (st.lastDice) {
      drawDiceFace(ctx, w - boardPad - 20, boardPad + 20, 32, st.lastDice, 0);
    }
  }

  // ==================== 15. 迷你親子飛行棋 (LUDO EXPRESS — v4.0 CLASSIC HK AEROPLANE CHESS) ====================
  function drawMiniPlaneWatermark(ctx, x, y, size, color, angle = -Math.PI / 4) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle);
    ctx.fillStyle = color;
    const s = size;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.9);
    ctx.lineTo(s * 0.22, -s * 0.2);
    ctx.lineTo(s * 0.9, s * 0.15);
    ctx.lineTo(s * 0.9, s * 0.36);
    ctx.lineTo(s * 0.2, s * 0.2);
    ctx.lineTo(s * 0.16, s * 0.65);
    ctx.lineTo(s * 0.46, s * 0.84);
    ctx.lineTo(s * 0.46, s * 0.95);
    ctx.lineTo(0, s * 0.8);
    ctx.lineTo(-s * 0.46, s * 0.95);
    ctx.lineTo(-s * 0.46, s * 0.84);
    ctx.lineTo(-s * 0.16, s * 0.65);
    ctx.lineTo(-s * 0.2, s * 0.2);
    ctx.lineTo(-s * 0.9, s * 0.36);
    ctx.lineTo(-s * 0.9, s * 0.15);
    ctx.lineTo(-s * 0.22, -s * 0.2);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawLudoFighterPlane(ctx, px, py, rad, pl, slotNum, headingAngle, isCanPick, isHint, pulse, now) {
    ctx.save();
    ctx.translate(px, py - (isCanPick ? pulse * 5 : 0));

    // Cast ground shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
    ctx.beginPath(); ctx.ellipse(2, rad * 0.58 + (isCanPick ? pulse * 3 : 0), rad * 0.88, rad * 0.42, 0, 0, Math.PI * 2); ctx.fill();

    // Pulsing selection/hint radar ring
    if (isCanPick || isHint) {
      ctx.strokeStyle = isHint ? '#22d3ee' : '#fde047'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.arc(0, 0, rad + 4, 0, Math.PI * 2); ctx.stroke();
    }

    // 3D Base Token Disc (subtle beveled enamel collar)
    const baseG = ctx.createRadialGradient(-rad * 0.25, -rad * 0.25, 2, 0, 0, rad);
    baseG.addColorStop(0, '#ffffff'); baseG.addColorStop(0.55, pl.hexLight); baseG.addColorStop(1, pl.color);
    ctx.fillStyle = baseG;
    ctx.beginPath(); ctx.arc(0, 0, rad * 0.92, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = pl.hexDark; ctx.lineWidth = 1.6; ctx.stroke();

    // 3D Sculpted Miniature Propeller Fighter Plane (pointing along flight heading!)
    ctx.save();
    ctx.rotate(headingAngle);
    const s = rad * 0.96;

    // Propeller spinning blur arc at nose
    if (animOn()) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)'; ctx.lineWidth = 1.8;
      const propW = s * (0.28 + 0.1 * Math.sin(now * 0.045));
      ctx.beginPath(); ctx.moveTo(-propW, -s * 0.92); ctx.lineTo(propW, -s * 0.92); ctx.stroke();
    }

    // Swept main wings & tail stabilizer with 3D metallic gradient
    const wingG = ctx.createLinearGradient(-s, 0, s, 0);
    wingG.addColorStop(0, pl.hexDark); wingG.addColorStop(0.42, pl.color); wingG.addColorStop(0.58, pl.hexLight); wingG.addColorStop(1, pl.hexDark);
    ctx.fillStyle = wingG;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.88);
    ctx.quadraticCurveTo(s * 0.2, -s * 0.55, s * 0.22, -s * 0.2);
    ctx.lineTo(s * 0.92, s * 0.14);
    ctx.lineTo(s * 0.88, s * 0.36);
    ctx.lineTo(s * 0.2, s * 0.22);
    ctx.lineTo(s * 0.15, s * 0.62);
    ctx.lineTo(s * 0.45, s * 0.82);
    ctx.lineTo(s * 0.42, s * 0.94);
    ctx.lineTo(0, s * 0.78);
    ctx.lineTo(-s * 0.42, s * 0.94);
    ctx.lineTo(-s * 0.45, s * 0.82);
    ctx.lineTo(-s * 0.15, s * 0.62);
    ctx.lineTo(-s * 0.2, s * 0.22);
    ctx.lineTo(-s * 0.88, s * 0.36);
    ctx.lineTo(-s * 0.92, s * 0.14);
    ctx.lineTo(-s * 0.22, -s * 0.2);
    ctx.quadraticCurveTo(-s * 0.2, -s * 0.55, 0, -s * 0.88);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Glossy glass cockpit canopy
    const cockG = ctx.createRadialGradient(-s * 0.04, -s * 0.22, 0.5, 0, -s * 0.14, s * 0.26);
    cockG.addColorStop(0, '#e0f2fe'); cockG.addColorStop(0.55, '#0284c7'); cockG.addColorStop(1, '#0f172a');
    ctx.fillStyle = cockG;
    ctx.beginPath(); ctx.ellipse(0, -s * 0.16, s * 0.13, s * 0.26, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Crisp Plane Number Mini Badge (1 or 2)
    ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.arc(rad * 0.66, -rad * 0.62, rad * 0.34, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#fef08a'; ctx.font = `900 ${Math.max(8, Math.floor(rad * 0.46))}px ${FONT_STACK}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(slotNum), rad * 0.66, -rad * 0.6);
    ctx.restore();
  }

  function ludoPlaneHeading(plane) {
    if (plane.progress < 0) {
      // Face toward runway launch from hangar
      return [-Math.PI / 4, Math.PI * 0.75, Math.PI * 0.75, -Math.PI * 0.75][plane.quad] || 0;
    }
    if (plane.progress <= 31) {
      const curIdx = (LUDO_START_IDX[plane.quad] + plane.progress) % 32;
      const nxtIdx = (curIdx + 1) % 32;
      const a = LUDO_TRACK[curIdx], b = LUDO_TRACK[nxtIdx];
      return Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2;
    }
    const rAngles = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
    return rAngles[plane.quad] || 0;
  }

  function drawLudoBoard(ctx, st, now, env) {
    const { cellSize, boardPad, cellCenter, ludoDiceAnim } = env;
    const w = boardPad * 2 + 9 * cellSize, h = boardPad * 2 + 9 * cellSize;
    ludoHitZones = [];

    // 1. Classic Hong Kong Vintage Aviation Chart Paper Backdrop (WebP)
    const ludoBg = getAsset('board_ludo');
    if (ludoBg) {
      drawCoverImage(ctx, ludoBg, 0, 0, w, h, 1);
      // Printed retro board double frame border
      ctx.save();
      ctx.strokeStyle = 'rgba(30, 58, 138, 0.38)'; ctx.lineWidth = 2.5;
      drawRoundedRect(ctx, 3, 3, w - 6, h - 6, 10); ctx.stroke();
      ctx.restore();
    } else {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#fdfbf4'); bg.addColorStop(1, '#e8eef5');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    }

    // 2. Inner 4-Color Dashed Shortcut Flight Lines (Classic HK Aeroplane Chess!)
    const shortcutPairs = [
      { quad: 0, from: [3, 5], to: [5, 5], col: PARTY_PLAYERS[0].color },
      { quad: 1, from: [3, 3], to: [3, 5], col: PARTY_PLAYERS[1].color },
      { quad: 2, from: [5, 3], to: [3, 3], col: PARTY_PLAYERS[2].color },
      { quad: 3, from: [5, 5], to: [5, 3], col: PARTY_PLAYERS[3].color }
    ];
    shortcutPairs.forEach(sp => {
      const p1 = cellCenter(sp.from[0], sp.from[1]), p2 = cellCenter(sp.to[0], sp.to[1]);
      ctx.save();
      ctx.strokeStyle = sp.col; ctx.globalAlpha = 0.55; ctx.lineWidth = Math.max(2.4, cellSize * 0.065);
      ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      ctx.setLineDash([]);
      // Midpoint shortcut chevron arrow
      const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2, ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
      ctx.translate(mx, my); ctx.rotate(ang);
      ctx.fillStyle = sp.col; ctx.globalAlpha = 0.78;
      ctx.beginPath(); ctx.moveTo(5, 0); ctx.lineTo(-4, -4.5); ctx.lineTo(-4, 4.5); ctx.closePath(); ctx.fill();
      ctx.restore();
    });

    // 3. 4 Corner Hangars (3×3 each) — Authentic HK Aeroplane Chess Airport Apron
    const hangarRects = [
      { quad: 0, c: 0, r: 6, launch: [3, 8] }, // Bottom-Left (Red)
      { quad: 1, c: 0, r: 0, launch: [0, 3] }, // Top-Left (Blue)
      { quad: 2, c: 6, r: 0, launch: [5, 0] }, // Top-Right (Green)
      { quad: 3, c: 6, r: 6, launch: [8, 5] }  // Bottom-Right (Amber)
    ];
    hangarRects.forEach(hr => {
      const ownerIdx = st.quadrants.indexOf(hr.quad);
      const pl = ownerIdx >= 0 ? PARTY_PLAYERS[ownerIdx] : { color: '#94a3b8', hexLight: '#f1f5f9', hexDark: '#475569', name: '空置' };
      const x = boardPad + hr.c * cellSize + 3, y = boardPad + hr.r * cellSize + 3, side = 3 * cellSize - 6;
      ctx.save();
      // Drop shadow under hangar apron
      ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
      drawRoundedRect(ctx, x + 2, y + 3, side, side, 13); ctx.fill();

      // Hangar base card
      drawRoundedRect(ctx, x, y, side, side, 13);
      const hg = ctx.createLinearGradient(x, y, x + side, y + side);
      hg.addColorStop(0, ownerIdx >= 0 ? '#ffffff' : '#f1f5f9');
      hg.addColorStop(1, ownerIdx >= 0 ? pl.hexLight : '#e2e8f0');
      ctx.fillStyle = hg; ctx.fill();
      ctx.strokeStyle = pl.color; ctx.lineWidth = ownerIdx === st.turn ? 3.6 : 2.2; ctx.stroke();

      // Inner dashed airport perimeter markings
      drawRoundedRect(ctx, x + 5, y + 5, side - 10, side - 10, 9);
      ctx.strokeStyle = pl.color; ctx.globalAlpha = 0.28; ctx.lineWidth = 1.2; ctx.setLineDash([4, 3]); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;

      // Hangar banner pill
      const bh = Math.max(16, cellSize * 0.42);
      drawRoundedRect(ctx, x + 10, y + 6, side - 20, bh, 999);
      ctx.fillStyle = ownerIdx >= 0 ? pl.color : '#94a3b8'; ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.font = `900 ${Math.max(9.5, Math.floor(cellSize * 0.24))}px ${FONT_STACK}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(ownerIdx >= 0 ? `✈ ${pl.name}停機坪` : '未啟用機場', x + side / 2, y + 6 + bh / 2 + 0.5);

      // 2 Runway Parking Pads with crosshairs
      if (ownerIdx >= 0) {
        LUDO_HANGARS[hr.quad].forEach(([hc, hrw], slotIdx) => {
          const pt = cellCenter(hc, hrw);
          const pr = cellSize * 0.39;
          ctx.fillStyle = '#ffffff'; ctx.strokeStyle = pl.color; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.arc(pt.x, pt.y, pr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = pl.color; ctx.globalAlpha = 0.22; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(pt.x, pt.y, pr * 0.72, 0, Math.PI * 2); ctx.stroke();
          ctx.globalAlpha = 0.22;
          drawMiniPlaneWatermark(ctx, pt.x, pt.y, pr * 0.58, pl.color, ludoPlaneHeading({ progress: -1, quad: hr.quad }));
          ctx.globalAlpha = 1;
        });
        // Painted takeoff arrow pointing toward launch square
        const lp = cellCenter(hr.launch[0], hr.launch[1]);
        const hx = x + side / 2, hy = y + side / 2;
        const ang = Math.atan2(lp.y - hy, lp.x - hx);
        const ax = hx + Math.cos(ang) * (side * 0.44), ay = hy + Math.sin(ang) * (side * 0.44);
        ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
        ctx.fillStyle = pl.color;
        ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, -4.5); ctx.lineTo(-4, 4.5); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    });

    // 4. 32 Outer Flight Track Tiles (Classic 4-Color Alternating Aviation Cells)
    LUDO_TRACK.forEach(([c, r], idx) => {
      const x = boardPad + c * cellSize, y = boardPad + r * cellSize;
      const tCol = ludoTileColor(idx);
      const pl = PARTY_PLAYERS[tCol];
      const nxt = LUDO_TRACK[(idx + 1) % 32];
      const tileAng = Math.atan2(nxt[1] - r, nxt[0] - c) + Math.PI / 2;

      ctx.save();
      // Subtle 3D tile bevel shadow
      ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
      drawRoundedRect(ctx, x + 2, y + 2.5, cellSize - 3, cellSize - 3, 6.5); ctx.fill();

      drawRoundedRect(ctx, x + 1.4, y + 1.4, cellSize - 2.8, cellSize - 2.8, 6.5);
      const tg = ctx.createLinearGradient(x, y, x, y + cellSize);
      tg.addColorStop(0, '#ffffff'); tg.addColorStop(0.28, pl.hexLight); tg.addColorStop(1, pl.hexLight);
      ctx.fillStyle = tg; ctx.fill();
      ctx.strokeStyle = pl.color; ctx.lineWidth = 1.7; ctx.stroke();

      const startQuad = LUDO_START_IDX.indexOf(idx);
      if (startQuad >= 0 && st.quadrants.includes(startQuad)) {
        // Bold Takeoff Pad Chevron!
        ctx.fillStyle = pl.color;
        drawRoundedRect(ctx, x + 4, y + 4, cellSize - 8, cellSize - 8, 5); ctx.fill();
        drawMiniPlaneWatermark(ctx, x + cellSize / 2, y + cellSize / 2, cellSize * 0.28, '#ffffff', tileAng);
      } else {
        // Embossed miniature airplane watermark oriented along the track
        drawMiniPlaneWatermark(ctx, x + cellSize / 2, y + cellSize / 2, cellSize * 0.25, pl.color + '44', tileAng);
      }
      ctx.restore();
    });

    // 5. 4 Illuminated Home Stretch Runways leading to Center Victory Star
    const runwayAngles = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
    st.quadrants.forEach((quad, owner) => {
      const pl = PARTY_PLAYERS[owner];
      LUDO_RUNWAYS[quad].slice(0, 3).forEach(([c, r]) => {
        const x = boardPad + c * cellSize, y = boardPad + r * cellSize;
        ctx.save();
        drawRoundedRect(ctx, x + 2, y + 2, cellSize - 4, cellSize - 4, 6.5);
        const rg = ctx.createLinearGradient(x, y, x + cellSize, y + cellSize);
        rg.addColorStop(0, pl.color); rg.addColorStop(1, pl.hexDark);
        ctx.fillStyle = rg; ctx.fill();
        ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 1.5; ctx.stroke();
        // Runway guide chevron pointing to center
        ctx.translate(x + cellSize / 2, y + cellSize / 2); ctx.rotate(runwayAngles[quad]);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-5, 3); ctx.lineTo(0, -3); ctx.lineTo(5, 3); ctx.stroke();
        ctx.restore();
      });
    });

    // 6. Central Classic 4-Color Victory Star Base (4,4)
    const cx0 = boardPad + 4 * cellSize + 1, cy0 = boardPad + 4 * cellSize + 1, cs0 = cellSize - 2;
    const cp = cellCenter(4, 4);
    ctx.save();
    drawRoundedRect(ctx, cx0, cy0, cs0, cs0, 8); ctx.clip();
    // 4 classic colored triangles meeting at center
    const tris = [
      [[cx0, cy0 + cs0], [cx0 + cs0, cy0 + cs0], [cp.x, cp.y], PARTY_PLAYERS[0].color], // Bottom Red
      [[cx0, cy0], [cx0, cy0 + cs0], [cp.x, cp.y], PARTY_PLAYERS[1].color],             // Left Blue
      [[cx0, cy0], [cx0 + cs0, cy0], [cp.x, cp.y], PARTY_PLAYERS[2].color],             // Top Green
      [[cx0 + cs0, cy0], [cx0 + cs0, cy0 + cs0], [cp.x, cp.y], PARTY_PLAYERS[3].color]  // Right Amber
    ];
    tris.forEach(([pA, pB, pC, col]) => {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(pA[0], pA[1]); ctx.lineTo(pB[0], pB[1]); ctx.lineTo(pC[0], pC[1]); ctx.closePath(); ctx.fill();
    });
    // Central golden victory medallion
    const mg = ctx.createRadialGradient(cp.x - 2, cp.y - 2, 1, cp.x, cp.y, cellSize * 0.32);
    mg.addColorStop(0, '#fef9c3'); mg.addColorStop(0.6, '#facc15'); mg.addColorStop(1, '#b45309');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(cp.x, cp.y, cellSize * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#78350f'; ctx.font = `900 ${Math.max(11, Math.floor(cellSize * 0.32))}px ${FONT_STACK}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('★', cp.x, cp.y + 0.5);
    ctx.restore();
    drawRoundedRect(ctx, cx0, cy0, cs0, cs0, 8);
    ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2; ctx.stroke();

    // 7. 3D Shaded Propeller Fighter Planes!
    const movableIds = new Set(st.phase === 'choose' ? ludoGetMovablePlanes(st, st.turn, st.diceVal).map(p => p.id) : []);
    const pulse = animOn() ? (0.55 + 0.45 * Math.sin(now * 0.01)) : 0.92;
    const hintPlaneId = (FCS.hintMove && FCS.hintMove.game === 'ludo') ? FCS.hintMove.planeId : null;

    const cellGroups = {};
    st.planes.forEach(p => {
      if (p.progress >= 35) return;
      const g = ludoPlaneGridPos(p);
      const k = `${g.c},${g.r}`;
      if (!cellGroups[k]) cellGroups[k] = [];
      cellGroups[k].push({ plane: p, g });
    });

    Object.values(cellGroups).forEach(arr => {
      arr.forEach(({ plane, g }, idx) => {
        const pt = cellCenter(g.c, g.r);
        const shift = arr.length > 1 ? ((idx - (arr.length - 1) / 2) * cellSize * 0.24) : 0;
        const px = pt.x + shift, py = pt.y + shift * 0.4;
        const rad = cellSize * 0.38;
        const pl = PARTY_PLAYERS[plane.owner];
        const canPick = movableIds.has(plane.id);
        const isHint = hintPlaneId === plane.id;
        const heading = ludoPlaneHeading(plane);

        drawLudoFighterPlane(ctx, px, py, rad, pl, plane.slot + 1, heading, canPick, isHint, pulse, now);
        if (canPick) ludoHitZones.push({ planeId: plane.id, x: px, y: py, rad: rad * 1.4 });
      });
    });

    // 3D Dice Overlay
    if (ludoDiceAnim) {
      const t = Math.min(1, (now - ludoDiceAnim.startTime) / ludoDiceAnim.dur);
      const showVal = t < 0.85 ? (1 + (Math.floor(now / 55) % 6)) : ludoDiceAnim.val;
      const spin = t < 0.85 ? Math.sin(now * 0.03) * 0.42 : 0;
      const bounce = Math.abs(Math.sin(t * Math.PI * 2.5)) * 18 * (1 - t);
      drawDiceFace(ctx, w / 2, h / 2 - bounce, Math.min(68, cellSize * 1.5), showVal, spin);
    } else if (st.diceVal) {
      drawDiceFace(ctx, w - boardPad - 20, boardPad + 20, 32, st.diceVal, 0);
    }
  }

  FCS.renderParty = {
    drawLostCitiesBoard,
    getLcHitZones: () => lcHitZones,
    drawDotsBoxesBoard,
    drawChineseCheckersBoard,
    getCcHitZones: () => ccHitZones,
    drawGobbletBoard,
    getGobHitZones: () => gobHitZones,
    drawSnakesLaddersBoard,
    drawLudoBoard,
    getLudoHitZones: () => ludoHitZones
  };
})(window.FCS = window.FCS || {});
