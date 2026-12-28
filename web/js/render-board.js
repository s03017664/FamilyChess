/* ============================================================================
 * 親子棋館 v3.0.0 — Console-Grade Renderers (Board 5 Games)
 * 5. 圍棋 (Japanese Kaya Wood)  6. 黑白棋 (Velvet Felt)  7. 五子棋 (Kaya)
 * 8. 四子棋 (Sapphire Cabinet)  11. 西洋跳棋 (Mahogany & Animated Draughts)
 * ============================================================================ */
(function (FCS) {
  'use strict';

  const { FONT_STACK, getAsset, drawCoverImage } = FCS;
  const { oGetAllValidMoves } = FCS.board;

  const iconCache = {};
  function animOn() { return FCS.getPrefs().animationsEnabled !== false; }

  function getCheckerMiniIcon(side, king) {
    const k = `ck_${side}_${king ? 'k' : 'n'}`;
    if (iconCache[k]) return iconCache[k];
    const off = document.createElement('canvas'); off.width = 48; off.height = 48;
    const oc = off.getContext('2d');
    const g = oc.createRadialGradient(18, 16, 4, 24, 24, 20);
    if (side === 'red') { g.addColorStop(0, '#fca5a5'); g.addColorStop(0.5, '#dc2626'); g.addColorStop(1, '#7f1d1d'); }
    else { g.addColorStop(0, '#64748b'); g.addColorStop(0.5, '#1e293b'); g.addColorStop(1, '#020617'); }
    oc.fillStyle = g; oc.beginPath(); oc.arc(24, 24, 20, 0, Math.PI * 2); oc.fill();
    oc.strokeStyle = side === 'red' ? '#fecaca' : '#94a3b8'; oc.lineWidth = 2;
    oc.beginPath(); oc.arc(24, 24, 14, 0, Math.PI * 2); oc.stroke();
    if (king) {
      oc.fillStyle = '#fde047'; oc.font = `900 18px ${FONT_STACK}`;
      oc.textAlign = 'center'; oc.textBaseline = 'middle'; oc.fillText('👑', 24, 25);
    }
    return (iconCache[k] = off.toDataURL('image/png'));
  }

  // ==================== 5. 圍棋 (GO) ====================
  function drawGoBoard(ctx, st, now, env) {
    const { cellSize, boardPad } = env;
    const n = st.size, span = (n - 1) * cellSize;
    const w = boardPad * 2 + span, h = boardPad * 2 + span;

    // v4.0 Authentic Japanese Kaya Wood (榧木 WebP)
    const goWood = getAsset('tex_wood_kaya');
    if (goWood) {
      drawCoverImage(ctx, goWood, 0, 0, w, h, 1);
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.2, w * 0.5, h * 0.5, w * 0.72);
      vig.addColorStop(0, 'rgba(255, 250, 230, 0.06)'); vig.addColorStop(1, 'rgba(69, 26, 3, 0.22)');
      ctx.fillStyle = vig; ctx.fillRect(0, 0, w, h);
    } else {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#f5d694'); bg.addColorStop(0.5, '#e5b864'); bg.addColorStop(1, '#cf9840');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    }

    ctx.save(); ctx.strokeStyle = 'rgba(120, 62, 18, 0.08)'; ctx.lineWidth = 1.6;
    for (let x = 8; x < w; x += 11) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.bezierCurveTo(x + 2.5, h * 0.35, x - 2.5, h * 0.7, x, h); ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = '#3b240b'; ctx.lineWidth = n >= 19 ? 1.0 : 1.35;
    for (let i = 0; i < n; i++) {
      const p = boardPad + i * cellSize;
      ctx.beginPath(); ctx.moveTo(boardPad, p); ctx.lineTo(boardPad + span, p); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p, boardPad); ctx.lineTo(p, boardPad + span); ctx.stroke();
    }
    ctx.lineWidth = 2.4; ctx.strokeRect(boardPad, boardPad, span, span);

    const stars = n === 9 ? [[2, 2], [6, 2], [4, 4], [2, 6], [6, 6]]
      : (n === 13 ? [[3, 3], [9, 3], [6, 6], [3, 9], [9, 9]] : [[3, 3], [9, 3], [15, 3], [3, 9], [9, 9], [15, 9], [3, 15], [9, 15], [15, 15]]);
    ctx.fillStyle = '#2c1805';
    const sr = Math.max(2.6, cellSize * 0.1);
    stars.forEach(([sc, srw]) => {
      ctx.beginPath(); ctx.arc(boardPad + sc * cellSize, boardPad + srw * cellSize, sr, 0, Math.PI * 2); ctx.fill();
    });

    // Natural Yunzi / Clamshell Stones
    const rad = cellSize * 0.455;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const col = st.board[r][c];
      if (!col) continue;
      const x = boardPad + c * cellSize, y = boardPad + r * cellSize;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.36)'; ctx.beginPath(); ctx.arc(x + 1.6, y + 2.4, rad, 0, Math.PI * 2); ctx.fill();
      const sg = ctx.createRadialGradient(x - rad * 0.34, y - rad * 0.34, rad * 0.06, x, y, rad);
      if (col === 'black') { sg.addColorStop(0, '#64748b'); sg.addColorStop(0.32, '#1e293b'); sg.addColorStop(1, '#020617'); }
      else { sg.addColorStop(0, '#ffffff'); sg.addColorStop(0.68, '#f5f5f4'); sg.addColorStop(1, '#cbd5e1'); }
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
      if (col === 'white') { ctx.strokeStyle = 'rgba(100,116,139,0.45)'; ctx.lineWidth = 0.8; ctx.stroke(); }

      // Specular highlight dot
      ctx.fillStyle = col === 'black' ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.ellipse(x - rad * 0.3, y - rad * 0.32, rad * 0.22, rad * 0.13, -0.6, 0, Math.PI * 2); ctx.fill();

      if (st.lastMove && st.lastMove.toC === c && st.lastMove.toR === r) {
        ctx.strokeStyle = col === 'black' ? '#fde047' : '#dc2626';
        ctx.lineWidth = Math.max(1.8, rad * 0.14);
        ctx.beginPath(); ctx.arc(x, y, rad * 0.42, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }
  }

  // ==================== 6. 黑白棋 (OTHELLO) ====================
  function drawOthelloBoard(ctx, st, now, env) {
    const { cellSize, boardPad, cellCenter, flipAnims } = env;
    const w = boardPad * 2 + 8 * cellSize, h = boardPad * 2 + 8 * cellSize;
    const oFelt = getAsset('tex_felt_emerald');
    if (oFelt) {
      drawCoverImage(ctx, oFelt, 0, 0, w, h, 1);
    } else {
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, cellSize, w * 0.5, h * 0.5, w * 0.78);
      bg.addColorStop(0, '#148050'); bg.addColorStop(0.6, '#0d603b'); bg.addColorStop(1, '#063d24');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    }

    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const x = boardPad + c * cellSize, y = boardPad + r * cellSize;
      ctx.fillStyle = (c + r) % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(x, y, cellSize, cellSize);
      ctx.strokeStyle = 'rgba(254, 243, 199, 0.26)'; ctx.lineWidth = 1.2; ctx.strokeRect(x, y, cellSize, cellSize);
    }

    // Star guide dots
    ctx.fillStyle = 'rgba(254, 243, 199, 0.55)';
    [[2, 2], [6, 2], [2, 6], [6, 6]].forEach(([dc, dr]) => {
      ctx.beginPath(); ctx.arc(boardPad + dc * cellSize, boardPad + dr * cellSize, 3.2, 0, Math.PI * 2); ctx.fill();
    });

    if (!st.gameOver) {
      const legal = oGetAllValidMoves(st.board, st.turn);
      const pulse = animOn() ? (0.4 + 0.4 * Math.sin(now * 0.008)) : 0.72;
      legal.forEach(m => {
        const pt = cellCenter(m.c, m.r);
        ctx.save();
        ctx.strokeStyle = st.turn === 'black' ? `rgba(15, 23, 42, ${pulse + 0.25})` : `rgba(255, 255, 255, ${pulse + 0.25})`;
        ctx.fillStyle = st.turn === 'black' ? `rgba(15, 23, 42, ${pulse * 0.45})` : `rgba(255, 255, 255, ${pulse * 0.45})`;
        ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(pt.x, pt.y, cellSize * 0.16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.restore();
      });
    }

    const rad = cellSize * 0.41;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const col = st.board[r][c];
      if (!col) continue;
      const pt = cellCenter(c, r);
      const anim = flipAnims.find(a => a.c === c && a.r === r);
      let drawCol = col, sx = 1, lift = 0;
      if (anim) {
        const el = now - anim.startTime;
        if (el < 0) drawCol = anim.from;
        else {
          const t = Math.min(1, el / anim.duration);
          drawCol = t < 0.5 ? anim.from : anim.to;
          sx = Math.max(0.08, Math.abs(Math.cos(t * Math.PI)));
          lift = Math.sin(t * Math.PI) * 9;
        }
      }
      ctx.save(); ctx.translate(pt.x, pt.y - lift); ctx.scale(sx, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.arc(0, rad * 0.16, rad, 0, Math.PI * 2); ctx.fill();
      const g = ctx.createRadialGradient(-rad * 0.32, -rad * 0.32, rad * 0.08, 0, 0, rad);
      if (drawCol === 'black') { g.addColorStop(0, '#64748b'); g.addColorStop(0.4, '#1e293b'); g.addColorStop(1, '#020617'); }
      else { g.addColorStop(0, '#ffffff'); g.addColorStop(0.75, '#f1f5f9'); g.addColorStop(1, '#cbd5e1'); }
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = drawCol === 'black' ? 'rgba(148,163,184,0.32)' : 'rgba(148,163,184,0.45)';
      ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(0, 0, rad * 0.82, 0, Math.PI * 2); ctx.stroke();
      if (st.lastMove && st.lastMove.toC === c && st.lastMove.toR === r && !anim) {
        ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(0, 0, rad * 0.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  // ==================== 7. 五子棋 (GOMOKU) ====================
  function drawGomokuBoard(ctx, st, now, env) {
    const { cellSize, boardPad, cellCenter } = env;
    const n = st.size, span = (n - 1) * cellSize;
    const w = boardPad * 2 + span, h = boardPad * 2 + span;

    const gmWood = getAsset('tex_wood_kaya');
    if (gmWood) {
      drawCoverImage(ctx, gmWood, 0, 0, w, h, 1);
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.2, w * 0.5, h * 0.5, w * 0.72);
      vig.addColorStop(0, 'rgba(255, 250, 230, 0.06)'); vig.addColorStop(1, 'rgba(69, 26, 3, 0.22)');
      ctx.fillStyle = vig; ctx.fillRect(0, 0, w, h);
    } else {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#f5d694'); bg.addColorStop(0.5, '#e5b864'); bg.addColorStop(1, '#cf9840');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    }

    ctx.save(); ctx.strokeStyle = 'rgba(133, 77, 14, 0.08)'; ctx.lineWidth = 1.6;
    for (let y = 6; y < h; y += 10) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(w * 0.35, y + 2, w * 0.65, y - 2, w, y); ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = '#5c340e'; ctx.lineWidth = 2.2;
    ctx.strokeRect(boardPad - 1, boardPad - 1, span + 2, span + 2);
    ctx.strokeStyle = '#6b3e14'; ctx.lineWidth = 1.1;
    for (let i = 0; i < n; i++) {
      const p = boardPad + i * cellSize;
      ctx.beginPath(); ctx.moveTo(boardPad, p); ctx.lineTo(boardPad + span, p); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p, boardPad); ctx.lineTo(p, boardPad + span); ctx.stroke();
    }

    ctx.fillStyle = '#451a03';
    [[3, 3], [3, 11], [11, 3], [11, 11], [7, 7]].forEach(([sc, sr]) => {
      const pt = cellCenter(sc, sr);
      ctx.beginPath(); ctx.arc(pt.x, pt.y, Math.max(2.6, cellSize * 0.13), 0, Math.PI * 2); ctx.fill();
    });

    const rad = cellSize * 0.445;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const v = st.board[r][c]; if (!v) continue;
      const pt = cellCenter(c, r);
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath(); ctx.arc(pt.x + 1.2, pt.y + 1.8, rad, 0, Math.PI * 2); ctx.fill();
      const g = ctx.createRadialGradient(pt.x - rad * 0.32, pt.y - rad * 0.32, rad * 0.08, pt.x, pt.y, rad);
      if (v === 'black') { g.addColorStop(0, '#64748b'); g.addColorStop(0.42, '#1e293b'); g.addColorStop(1, '#020617'); }
      else { g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#f1f5f9'); g.addColorStop(1, '#cbd5e1'); }
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2); ctx.fill();
      if (v === 'white') { ctx.strokeStyle = 'rgba(100,116,139,0.5)'; ctx.lineWidth = 0.9; ctx.stroke(); }
      ctx.restore();
    }

    if (st.lastMove) {
      const pt = cellCenter(st.lastMove.toC, st.lastMove.toR);
      const v = st.board[st.lastMove.toR][st.lastMove.toC];
      ctx.save();
      ctx.strokeStyle = v === 'black' ? '#fde047' : '#dc2626'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, rad * 0.42, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    if (st.winLine && st.winLine.length >= 5) {
      const a = cellCenter(st.winLine[0].c, st.winLine[0].r);
      const b = cellCenter(st.winLine[st.winLine.length - 1].c, st.winLine[st.winLine.length - 1].r);
      const pulse = animOn() ? (0.65 + 0.35 * Math.sin(now * 0.008)) : 0.92;
      ctx.save();
      ctx.strokeStyle = `rgba(250, 204, 21, ${pulse})`;
      ctx.lineWidth = Math.max(4, cellSize * 0.24); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.restore();
    }
  }

  // ==================== 8. 四子棋 (CONNECT FOUR) ====================
  function drawConnect4Board(ctx, st, now, env) {
    const { cellSize, boardPad, cellCenter, dropAnim, onDropFinish } = env;
    const w = boardPad * 2 + 7 * cellSize, h = boardPad * 2 + 6 * cellSize;
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, w, h);

    const rad = cellSize * 0.405;
    const drawDisc = (x, y, color, isWin) => {
      ctx.save();
      const g = ctx.createRadialGradient(x - rad * 0.32, y - rad * 0.32, rad * 0.08, x, y, rad);
      if (color === 'red') { g.addColorStop(0, '#fecaca'); g.addColorStop(0.45, '#ef4444'); g.addColorStop(1, '#991b1b'); }
      else { g.addColorStop(0, '#fef9c3'); g.addColorStop(0.45, '#facc15'); g.addColorStop(1, '#b45309'); }
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = color === 'red' ? '#7f1d1d' : '#92400e'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(x, y, rad * 0.72, 0, Math.PI * 2); ctx.stroke();
      if (isWin) {
        const pulse = animOn() ? (0.6 + 0.4 * Math.sin(now * 0.01)) : 1;
        ctx.strokeStyle = `rgba(255, 255, 255, ${pulse})`; ctx.lineWidth = 3.8;
        ctx.beginPath(); ctx.arc(x, y, rad * 0.92, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    };

    const winSet = new Set((st.winLine || []).map(p => `${p.c},${p.r}`));
    for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) {
      const v = st.board[r][c], pt = cellCenter(c, r);
      if (v) drawDisc(pt.x, pt.y, v, winSet.has(`${c},${r}`));
      else {
        ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2); ctx.fill();
      }
    }

    if (dropAnim) {
      const t = Math.min(1, (now - dropAnim.startTime) / dropAnim.duration);
      let ease;
      if (t < 0.78) ease = Math.pow(t / 0.78, 2);
      else { const bt = (t - 0.78) / 0.22; ease = 1 - Math.sin(bt * Math.PI) * 0.09; }
      const startY = boardPad - cellSize * 0.4;
      const endPt = cellCenter(dropAnim.col, dropAnim.targetRow);
      drawDisc(endPt.x, startY + (endPt.y - startY) * ease, dropAnim.color, false);
      if (t >= 1 && onDropFinish) onDropFinish();
    }

    // Glossy Royal Sapphire Perforated Cabinet
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, w, h);
    for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) {
      const pt = cellCenter(c, r);
      ctx.moveTo(pt.x + rad, pt.y);
      ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2, true);
    }
    const bg = ctx.createLinearGradient(0, 0, w * 0.4, h);
    bg.addColorStop(0, '#2563eb'); bg.addColorStop(0.5, '#1d4ed8'); bg.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = bg; ctx.fill('evenodd');

    ctx.strokeStyle = 'rgba(147, 197, 253, 0.5)'; ctx.lineWidth = 1.8;
    for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) {
      const pt = cellCenter(c, r);
      ctx.beginPath(); ctx.arc(pt.x, pt.y, rad + 0.6, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.fillStyle = 'rgba(219, 234, 254, 0.8)';
    ctx.font = `900 ${Math.max(9, Math.floor(cellSize * 0.19))}px ${FONT_STACK}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (let c = 0; c < 7; c++) ctx.fillText(String(c + 1), boardPad + c * cellSize + cellSize / 2, 2);
    ctx.restore();

    if (st.lastMove && !st.winLine) {
      const pt = cellCenter(st.lastMove.toC, st.lastMove.toR);
      ctx.save(); ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, rad * 0.56, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
  }

  // ==================== 11. 西洋跳棋 (CHECKERS) ====================
  function drawCheckerPiece(ctx, p, x, y, cellSize, scale, isSelected) {
    const rad = cellSize * 0.41 * scale;
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = isSelected ? 'rgba(0,0,0,0.48)' : 'rgba(0,0,0,0.34)';
    ctx.beginPath(); ctx.arc(0, rad * 0.16, rad, 0, Math.PI * 2); ctx.fill();
    if (isSelected) {
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.arc(0, 0, rad + 3, 0, Math.PI * 2); ctx.stroke();
    }
    const g = ctx.createRadialGradient(-rad * 0.32, -rad * 0.32, rad * 0.08, 0, 0, rad);
    if (p.side === 'red') { g.addColorStop(0, '#fca5a5'); g.addColorStop(0.5, '#dc2626'); g.addColorStop(1, '#7f1d1d'); }
    else { g.addColorStop(0, '#64748b'); g.addColorStop(0.5, '#1e293b'); g.addColorStop(1, '#020617'); }
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = p.side === 'red' ? '#fecaca' : '#94a3b8'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(0, 0, rad * 0.74, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = p.side === 'red' ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.2)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, 0, rad * 0.52, 0, Math.PI * 2); ctx.stroke();
    if (p.king) {
      ctx.fillStyle = '#fde047';
      ctx.font = `900 ${Math.max(13, Math.floor(rad * 1.05))}px ${FONT_STACK}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('👑', 0, 1);
    }
    ctx.restore();
  }

  function drawCheckersBoard(ctx, st, now, env) {
    const { cellSize, boardPad, cellCenter, activeAnim, drawValidMoveHints } = env;
    const w = boardPad * 2 + 8 * cellSize, h = boardPad * 2 + 8 * cellSize;
    const fg = ctx.createLinearGradient(0, 0, w, h);
    fg.addColorStop(0, '#592c0c'); fg.addColorStop(1, '#311604');
    ctx.fillStyle = fg; ctx.fillRect(0, 0, w, h);

    const ckMarble = getAsset('tex_marble');
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)'; ctx.lineWidth = 1.6;
    ctx.strokeRect(boardPad - 2, boardPad - 2, 8 * cellSize + 4, 8 * cellSize + 4);
    if (ckMarble) drawCoverImage(ctx, ckMarble, boardPad, boardPad, 8 * cellSize, 8 * cellSize, 1);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const x = boardPad + c * cellSize, y = boardPad + r * cellSize;
      if (ckMarble) {
        ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(255, 248, 234, 0.2)' : 'rgba(98, 48, 18, 0.86)';
        ctx.fillRect(x, y, cellSize, cellSize);
      } else {
        const sg = ctx.createLinearGradient(x, y, x + cellSize, y + cellSize);
        if ((r + c) % 2 === 0) { sg.addColorStop(0, '#f7e5c3'); sg.addColorStop(1, '#e6c893'); }
        else { sg.addColorStop(0, '#8d5324'); sg.addColorStop(1, '#6b3b15'); }
        ctx.fillStyle = sg; ctx.fillRect(x, y, cellSize, cellSize);
      }
    }

    if (st.lastMove) {
      ctx.fillStyle = 'rgba(250, 204, 21, 0.32)';
      ctx.fillRect(boardPad + st.lastMove.fromC * cellSize, boardPad + st.lastMove.fromR * cellSize, cellSize, cellSize);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.48)';
      ctx.fillRect(boardPad + st.lastMove.toC * cellSize, boardPad + st.lastMove.toR * cellSize, cellSize, cellSize);
    }
    drawValidMoveHints(st, now);

    for (const p of st.pieces) {
      if (activeAnim && activeAnim.game === 'checkers' && activeAnim.pieceId === p.id) continue;
      const pt = cellCenter(p.c, p.r), sel = p.id === st.selectedId;
      drawCheckerPiece(ctx, p, pt.x, pt.y + (sel ? -4 : 0), cellSize, 1, sel);
    }
  }

  FCS.renderBoard = {
    getCheckerMiniIcon,
    drawGoBoard,
    drawOthelloBoard,
    drawGomokuBoard,
    drawConnect4Board,
    drawCheckersBoard,
    drawCheckerPiece
  };
})(window.FCS = window.FCS || {});
