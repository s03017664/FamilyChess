/* ============================================================================
 * 親子棋館 v3.0.0 — Console-Grade Renderers (Classic 4 Games)
 * 1. 鬥獸棋 (Hand-Painted Portraits)  2. 中國象棋 (Rosewood & Flowing River)
 * 3. 盲棋 (Emerald Baize)  4. 國際象棋 (Royal Walnut & 3D/2D Staunton)
 * ============================================================================ */
(function (FCS) {
  'use strict';

  const { FONT_STACK, drawRoundedRect, getAsset, drawCoverImage } = FCS;
  const { ANIMALS, jIsRiver, jIsDen, jIsTrap, X_LABELS, cIsInCheck } = FCS.classic;

  const iconCache = {};

  function animOn() {
    return FCS.getPrefs().animationsEnabled !== false;
  }

  // Fallback vector portrait if local JPG is still decoding
  function drawAnimalFaceFallback(c2d, rank, cx, cy, r) {
    c2d.save();
    c2d.translate(cx, cy);
    const cols = { 8: '#94a3b8', 7: '#f59e0b', 6: '#f97316', 5: '#eab308', 4: '#64748b', 3: '#d97706', 2: '#fb923c', 1: '#a8a29e' };
    c2d.fillStyle = cols[rank] || '#94a3b8';
    c2d.beginPath(); c2d.arc(0, 0, r * 0.72, 0, Math.PI * 2); c2d.fill();
    c2d.fillStyle = '#fff';
    c2d.font = `900 ${Math.max(11, Math.floor(r * 0.9))}px ${FONT_STACK}`;
    c2d.textAlign = 'center'; c2d.textBaseline = 'middle';
    c2d.fillText(ANIMALS[rank].name, 0, 1);
    c2d.restore();
  }

  function getJungleMiniIcon(side, rank) {
    const img = getAsset(`j_${rank}`);
    const k = `j_${side}_${rank}_${img ? 'img' : 'vec'}`;
    if (iconCache[k]) return iconCache[k];
    const off = document.createElement('canvas'); off.width = 64; off.height = 64;
    const oc = off.getContext('2d');
    oc.fillStyle = side === 'red' ? '#dc2626' : '#2563eb';
    oc.beginPath(); oc.arc(32, 32, 30, 0, Math.PI * 2); oc.fill();
    oc.save();
    oc.beginPath(); oc.arc(32, 32, 25, 0, Math.PI * 2); oc.clip();
    if (img) oc.drawImage(img, 7, 7, 50, 50);
    else { oc.fillStyle = '#fff7ed'; oc.fillRect(0, 0, 64, 64); drawAnimalFaceFallback(oc, rank, 32, 32, 22); }
    oc.restore();
    return (iconCache[k] = off.toDataURL('image/png'));
  }

  function drawJungleBoard(ctx, st, now, env) {
    const { cellSize, boardPad, cellCenter, shouldRotateP2, activeAnim, drawValidMoveHints } = env;
    const w = boardPad * 2 + 7 * cellSize, h = boardPad * 2 + 9 * cellSize;

    // v4.0 Hand-painted lush jungle tabletop board (WebP)
    const jBg = getAsset('board_jungle');
    if (jBg) {
      drawCoverImage(ctx, jBg, 0, 0, w, h, 1);
      ctx.fillStyle = 'rgba(20, 38, 12, 0.22)'; ctx.fillRect(0, 0, w, h);
    } else {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#4f6d34'); bg.addColorStop(0.5, '#3b5724'); bg.addColorStop(1, '#2b4019');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    }

    for (let r = 0; r < 9; r++) for (let c = 0; c < 7; c++) {
      const x = boardPad + c * cellSize, y = boardPad + r * cellSize;
      if (jIsRiver(c, r)) {
        const g = ctx.createLinearGradient(x, y, x + cellSize * 0.4, y + cellSize);
        g.addColorStop(0, jBg ? 'rgba(56, 189, 248, 0.68)' : '#38bdf8');
        g.addColorStop(0.5, jBg ? 'rgba(2, 132, 199, 0.72)' : '#0284c7');
        g.addColorStop(1, jBg ? 'rgba(3, 105, 161, 0.78)' : '#0369a1');
        ctx.fillStyle = g; ctx.fillRect(x, y, cellSize, cellSize);
        ctx.save();
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.45)';
        ctx.lineWidth = Math.max(1.2, cellSize * 0.032);
        const ph = (animOn() ? now * 0.0028 : 0) + c * 1.15 + r * 0.8;
        const wy1 = y + cellSize * 0.3 + Math.sin(ph) * 2.4;
        const wy2 = y + cellSize * 0.7 + Math.cos(ph * 0.85) * 2.4;
        ctx.beginPath();
        ctx.moveTo(x + cellSize * 0.12, wy1); ctx.quadraticCurveTo(x + cellSize * 0.5, wy1 - 4.2, x + cellSize * 0.88, wy1);
        ctx.moveTo(x + cellSize * 0.18, wy2); ctx.quadraticCurveTo(x + cellSize * 0.5, wy2 + 4.2, x + cellSize * 0.82, wy2);
        ctx.stroke();
        // Water shimmer dot
        if (animOn()) {
          const sa = 0.2 + 0.4 * Math.sin(now * 0.004 + c * 2 + r);
          ctx.fillStyle = `rgba(255,255,255,${sa})`;
          ctx.beginPath(); ctx.ellipse(x + cellSize * 0.5, y + cellSize * 0.5, 4, 1.4, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      } else {
        // Lush sunlit savanna/meadow tiles blending softly with hand-painted jungle art
        if (jBg) {
          ctx.fillStyle = (c + r) % 2 === 0 ? 'rgba(235, 246, 200, 0.32)' : 'rgba(188, 218, 134, 0.24)';
          ctx.fillRect(x, y, cellSize, cellSize);
        } else {
          const tg = ctx.createLinearGradient(x, y, x + cellSize, y + cellSize);
          if ((c + r) % 2 === 0) { tg.addColorStop(0, '#e3efb8'); tg.addColorStop(1, '#d3e59c'); }
          else { tg.addColorStop(0, '#cfe298'); tg.addColorStop(1, '#bcd47c'); }
          ctx.fillStyle = tg; ctx.fillRect(x, y, cellSize, cellSize);
        }
        // Subtle grass tuft detail
        ctx.fillStyle = 'rgba(77, 124, 15, 0.14)';
        ctx.beginPath();
        ctx.arc(x + cellSize * 0.22, y + cellSize * 0.78, 1.6, 0, Math.PI * 2);
        ctx.arc(x + cellSize * 0.76, y + cellSize * 0.24, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Traps
      if (jIsTrap(c, r, 'blue') || jIsTrap(c, r, 'red')) {
        const isB = jIsTrap(c, r, 'blue');
        ctx.save();
        ctx.fillStyle = isB ? 'rgba(37, 99, 235, 0.18)' : 'rgba(220, 38, 38, 0.18)';
        ctx.fillRect(x + 2, y + 2, cellSize - 4, cellSize - 4);
        ctx.strokeStyle = isB ? 'rgba(30, 64, 175, 0.52)' : 'rgba(153, 27, 27, 0.52)';
        ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
        ctx.strokeRect(x + 4, y + 4, cellSize - 8, cellSize - 8);
        ctx.beginPath();
        ctx.moveTo(x + 7, y + 7); ctx.lineTo(x + cellSize - 7, y + cellSize - 7);
        ctx.moveTo(x + cellSize - 7, y + 7); ctx.lineTo(x + 7, y + cellSize - 7);
        ctx.stroke(); ctx.setLineDash([]);
        ctx.translate(x + cellSize / 2, y + cellSize / 2);
        if (env.guestFlipped || (isB && shouldRotateP2())) ctx.rotate(Math.PI);
        ctx.fillStyle = isB ? '#1e3a8a' : '#7f1d1d';
        ctx.font = `900 ${Math.max(10, Math.floor(cellSize * 0.25))}px ${FONT_STACK}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('陷阱', 0, 0);
        ctx.restore();
      }

      // Dens
      if (jIsDen(c, r, 'blue') || jIsDen(c, r, 'red')) {
        const isB = jIsDen(c, r, 'blue');
        ctx.save();
        ctx.fillStyle = isB ? '#dbeafe' : '#fee2e2';
        ctx.fillRect(x + 2, y + 2, cellSize - 4, cellSize - 4);
        ctx.translate(x + cellSize / 2, y + cellSize / 2);
        if (env.guestFlipped || (isB && shouldRotateP2())) ctx.rotate(Math.PI);
        const dg = ctx.createLinearGradient(0, -cellSize * 0.36, 0, cellSize * 0.36);
        if (isB) { dg.addColorStop(0, '#3b82f6'); dg.addColorStop(1, '#1e3a8a'); }
        else { dg.addColorStop(0, '#ef4444'); dg.addColorStop(1, '#7f1d1d'); }
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.arc(0, cellSize * 0.05, cellSize * 0.38, Math.PI, 0, false);
        ctx.lineTo(cellSize * 0.38, cellSize * 0.38);
        ctx.lineTo(-cellSize * 0.38, cellSize * 0.38);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.font = `900 ${Math.max(10, Math.floor(cellSize * 0.25))}px ${FONT_STACK}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('獸穴', 0, cellSize * 0.12);
        ctx.restore();
      }

      ctx.strokeStyle = jIsRiver(c, r) ? 'rgba(255,255,255,0.22)' : 'rgba(63, 98, 18, 0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, cellSize, cellSize);
    }

    // Carved stone riverbanks
    ctx.save();
    ctx.strokeStyle = '#0c4a6e'; ctx.lineWidth = 3;
    ctx.strokeRect(boardPad + cellSize, boardPad + 3 * cellSize, 2 * cellSize, 3 * cellSize);
    ctx.strokeRect(boardPad + 4 * cellSize, boardPad + 3 * cellSize, 2 * cellSize, 3 * cellSize);
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)'; ctx.lineWidth = 1.2;
    ctx.strokeRect(boardPad + cellSize + 2, boardPad + 3 * cellSize + 2, 2 * cellSize - 4, 3 * cellSize - 4);
    ctx.strokeRect(boardPad + 4 * cellSize + 2, boardPad + 3 * cellSize + 2, 2 * cellSize - 4, 3 * cellSize - 4);
    ctx.restore();

    if (st.lastMove) {
      ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
      ctx.fillRect(boardPad + st.lastMove.fromC * cellSize + 1, boardPad + st.lastMove.fromR * cellSize + 1, cellSize - 2, cellSize - 2);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.45)';
      ctx.fillRect(boardPad + st.lastMove.toC * cellSize + 1, boardPad + st.lastMove.toR * cellSize + 1, cellSize - 2, cellSize - 2);
    }

    FCS.fx.drawPawPrints(ctx);
    drawValidMoveHints(st, now);

    for (const p of st.pieces) {
      if (activeAnim && activeAnim.game === 'jungle' && activeAnim.pieceId === p.id) continue;
      const pt = cellCenter(p.c, p.r);
      const bob = (animOn() && jIsRiver(p.c, p.r)) ? Math.sin(now * 0.005 + p.id) * 2.2 : 0;
      const sel = p.id === st.selectedId;
      const opp = p.side === 'red' ? 'blue' : 'red';
      drawJunglePiece(ctx, p, pt.x, pt.y + bob + (sel ? -4 : 0), cellSize, 1, 1, sel, jIsTrap(p.c, p.r, opp), jIsRiver(p.c, p.r), shouldRotateP2(), env.guestFlipped);
    }
  }

  function drawJunglePiece(ctx, piece, x, y, cellSize, scale, alpha, isSelected, isTrapped, inWater, rotP2, guestFlipped) {
    const rad = cellSize * 0.44 * scale;
    const isRed = piece.side === 'red';
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);

    if (inWater) {
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(0, rad * 0.48, rad * 0.98, rad * 0.42, 0, 0, Math.PI * 2); ctx.stroke();
    }

    // Cast drop shadow
    ctx.fillStyle = isSelected ? 'rgba(0,0,0,0.48)' : 'rgba(0,0,0,0.34)';
    ctx.beginPath(); ctx.arc(0, rad * 0.14, rad, 0, Math.PI * 2); ctx.fill();

    if (isSelected) {
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = Math.max(3, cellSize * 0.08);
      ctx.beginPath(); ctx.arc(0, 0, rad + 3, 0, Math.PI * 2); ctx.stroke();
    }

    // Beveled metallic enamel rim
    const og = ctx.createRadialGradient(-rad * 0.3, -rad * 0.35, rad * 0.08, 0, 0, rad);
    if (isRed) { og.addColorStop(0, '#fca5a5'); og.addColorStop(0.45, '#dc2626'); og.addColorStop(1, '#7f1d1d'); }
    else { og.addColorStop(0, '#93c5fd'); og.addColorStop(0.45, '#2563eb'); og.addColorStop(1, '#1e3a8a'); }
    ctx.fillStyle = og; ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.fill();

    // Inner gold ring
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.75)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(0, 0, rad * 0.86, 0, Math.PI * 2); ctx.stroke();

    ctx.save();
    if (guestFlipped || (!isRed && rotP2)) ctx.rotate(Math.PI);

    // Clipped Hand-Painted Animal Portrait!
    const innerR = rad * 0.82;
    ctx.save();
    ctx.beginPath(); ctx.arc(0, 0, innerR, 0, Math.PI * 2); ctx.clip();
    const img = getAsset(`j_${piece.rank}`);
    if (img) {
      ctx.drawImage(img, -innerR, -innerR, innerR * 2, innerR * 2);
    } else {
      ctx.fillStyle = isRed ? '#fffaf0' : '#f0f7ff';
      ctx.fillRect(-innerR, -innerR, innerR * 2, innerR * 2);
      drawAnimalFaceFallback(ctx, piece.rank, 0, -rad * 0.1, rad * 0.65);
    }
    // Glossy glass lens sheen
    const gloss = ctx.createLinearGradient(0, -innerR, 0, innerR * 0.3);
    gloss.addColorStop(0, 'rgba(255,255,255,0.34)');
    gloss.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gloss;
    ctx.beginPath(); ctx.ellipse(0, -innerR * 0.42, innerR * 0.78, innerR * 0.44, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Name pill at bottom
    const pillW = rad * 0.96, pillH = rad * 0.42, pillY = rad * 0.52;
    ctx.fillStyle = isRed ? 'rgba(153, 27, 27, 0.92)' : 'rgba(29, 78, 216, 0.92)';
    drawRoundedRect(ctx, -pillW / 2, pillY - pillH / 2, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.7)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = `900 ${Math.max(9.5, Math.floor(rad * 0.42))}px ${FONT_STACK}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(ANIMALS[piece.rank].name, 0, pillY + 0.5);

    // Rank badge top-right
    const bR = rad * 0.27, bx = rad * 0.66, by = -rad * 0.62;
    ctx.fillStyle = isTrapped ? '#7e22ce' : '#f59e0b';
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(bx, by, bR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = `900 ${Math.max(9, Math.floor(bR * 1.25))}px ${FONT_STACK}`;
    ctx.fillText(isTrapped ? '0' : String(piece.rank), bx, by + 0.5);

    ctx.restore();
    ctx.restore();
  }

  // ==================== 2. XIANGQI & 3. BANQI ====================
  function drawXiangqiBoard(ctx, st, now, env) {
    const { cellSize, boardPad, cellCenter, shouldRotateP2, activeAnim, drawValidMoveHints } = env;
    const w = boardPad * 2 + 8 * cellSize, h = boardPad * 2 + 9 * cellSize;

    // v4.0 Real Kaya/Rosewood Grain Tabletop (WebP)
    const xqWood = getAsset('tex_wood_kaya');
    if (xqWood) {
      drawCoverImage(ctx, xqWood, 0, 0, w, h, 1);
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, cellSize * 2, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      vig.addColorStop(0, 'rgba(255, 248, 220, 0.08)'); vig.addColorStop(1, 'rgba(69, 26, 3, 0.26)');
      ctx.fillStyle = vig; ctx.fillRect(0, 0, w, h);
    } else {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#f3d497'); bg.addColorStop(0.5, '#e2b565'); bg.addColorStop(1, '#c88d3b');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    }

    // Fine woodgrain streaks
    ctx.save(); ctx.strokeStyle = 'rgba(110, 52, 12, 0.08)'; ctx.lineWidth = 2;
    for (let y = 7; y < h; y += 12) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(w * 0.3, y + 3, w * 0.7, y - 3, w, y); ctx.stroke();
    }
    ctx.restore();

    // Ornate carved double border with gold inner hairline
    ctx.strokeStyle = '#4a2308'; ctx.lineWidth = 3.2;
    ctx.strokeRect(boardPad - 6, boardPad - 6, 8 * cellSize + 12, 9 * cellSize + 12);
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.55)'; ctx.lineWidth = 1;
    ctx.strokeRect(boardPad - 3.5, boardPad - 3.5, 8 * cellSize + 7, 9 * cellSize + 7);
    ctx.strokeStyle = '#7c3f14'; ctx.lineWidth = 1.2;
    ctx.strokeRect(boardPad - 1.5, boardPad - 1.5, 8 * cellSize + 3, 9 * cellSize + 3);

    // Grid lines
    ctx.strokeStyle = '#4a2308'; ctx.lineWidth = 1.35;
    for (let r = 0; r < 10; r++) {
      ctx.beginPath(); ctx.moveTo(boardPad, boardPad + r * cellSize); ctx.lineTo(boardPad + 8 * cellSize, boardPad + r * cellSize); ctx.stroke();
    }
    for (let c = 0; c < 9; c++) {
      const x = boardPad + c * cellSize;
      if (c === 0 || c === 8) {
        ctx.beginPath(); ctx.moveTo(x, boardPad); ctx.lineTo(x, boardPad + 9 * cellSize); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.moveTo(x, boardPad); ctx.lineTo(x, boardPad + 4 * cellSize); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x, boardPad + 5 * cellSize); ctx.lineTo(x, boardPad + 9 * cellSize); ctx.stroke();
      }
    }

    // Star-point crosshairs
    const markers = [[1, 2], [7, 2], [1, 7], [7, 7], [0, 3], [2, 3], [4, 3], [6, 3], [8, 3], [0, 6], [2, 6], [4, 6], [6, 6], [8, 6]];
    ctx.save(); ctx.strokeStyle = '#5c2e0e'; ctx.lineWidth = 1.35;
    const g = 3.5, l = Math.max(5, cellSize * 0.14);
    markers.forEach(([mc, mr]) => {
      const mx = boardPad + mc * cellSize, my = boardPad + mr * cellSize;
      const drawCorner = (sx, sy) => {
        ctx.beginPath(); ctx.moveTo(mx + sx * g, my + sy * (g + l)); ctx.lineTo(mx + sx * g, my + sy * g); ctx.lineTo(mx + sx * (g + l), my + sy * g); ctx.stroke();
      };
      if (mc > 0) { drawCorner(-1, -1); drawCorner(-1, 1); }
      if (mc < 8) { drawCorner(1, -1); drawCorner(1, 1); }
    });
    ctx.restore();

    // Palaces
    ctx.strokeStyle = '#5c2e0e'; ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(boardPad + 3 * cellSize, boardPad); ctx.lineTo(boardPad + 5 * cellSize, boardPad + 2 * cellSize);
    ctx.moveTo(boardPad + 5 * cellSize, boardPad); ctx.lineTo(boardPad + 3 * cellSize, boardPad + 2 * cellSize);
    ctx.moveTo(boardPad + 3 * cellSize, boardPad + 7 * cellSize); ctx.lineTo(boardPad + 5 * cellSize, boardPad + 9 * cellSize);
    ctx.moveTo(boardPad + 5 * cellSize, boardPad + 7 * cellSize); ctx.lineTo(boardPad + 3 * cellSize, boardPad + 9 * cellSize);
    ctx.stroke();

    // Animated Flowing Jade Chu-He Han-Jie River
    const rx = boardPad + 1, ry = boardPad + 4 * cellSize + 1, rw = 8 * cellSize - 2, rh = cellSize - 2;
    ctx.save();
    ctx.beginPath(); ctx.rect(rx, ry, rw, rh); ctx.clip();
    const rg = ctx.createLinearGradient(rx, ry, rx, ry + rh);
    rg.addColorStop(0, '#0f766e'); rg.addColorStop(0.28, '#0891b2'); rg.addColorStop(0.5, '#22d3ee');
    rg.addColorStop(0.75, '#0891b2'); rg.addColorStop(1, '#134e4a');
    ctx.fillStyle = rg; ctx.fillRect(rx, ry, rw, rh);

    const flowT = animOn() ? now * 0.0018 : 0;
    for (let layer = 0; layer < 3; layer++) {
      ctx.beginPath();
      const baseY = ry + rh * (0.24 + layer * 0.26);
      const amp = 2.5 + layer * 0.85, freq = 0.036 + layer * 0.012;
      const speed = (layer % 2 === 0 ? 1 : -0.75) * (1.8 + layer * 0.45);
      for (let px = 0; px <= rw; px += 5) {
        const py = baseY + Math.sin(px * freq - flowT * speed + layer * 2.1) * amp;
        if (px === 0) ctx.moveTo(rx + px, py); else ctx.lineTo(rx + px, py);
      }
      ctx.strokeStyle = layer === 1 ? 'rgba(255,255,255,0.5)' : 'rgba(186,230,253,0.35)';
      ctx.lineWidth = layer === 1 ? 2.2 : 1.5;
      ctx.stroke();
    }
    if (animOn()) {
      for (let i = 0; i < 12; i++) {
        const sx = rx + ((i * 69 + now * (0.025 + (i % 3) * 0.008)) % rw);
        const sy = ry + rh * (0.18 + ((i * 37) % 64) / 100);
        const sa = 0.25 + 0.55 * Math.sin(now * 0.004 + i);
        ctx.fillStyle = `rgba(255, 251, 235, ${sa})`;
        ctx.beginPath(); ctx.ellipse(sx, sy, 4.5, 1.5, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.strokeStyle = 'rgba(69, 26, 3, 0.5)'; ctx.lineWidth = 2.5;
    ctx.strokeRect(rx, ry, rw, rh);

    ctx.font = `900 ${Math.max(15, Math.floor(cellSize * 0.48))}px ${FONT_STACK}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.6; ctx.strokeStyle = 'rgba(12, 74, 110, 0.78)'; ctx.fillStyle = '#fef9c3';
    ctx.save();
    ctx.translate(boardPad + 2 * cellSize, ry + rh / 2);
    if (env.guestFlipped) ctx.rotate(Math.PI);
    ctx.strokeText('楚  河', 0, 0); ctx.fillText('楚  河', 0, 0);
    ctx.restore();
    ctx.save();
    ctx.translate(boardPad + 6 * cellSize, ry + rh / 2);
    if (env.guestFlipped || shouldRotateP2()) ctx.rotate(Math.PI);
    ctx.strokeText('漢  界', 0, 0); ctx.fillText('漢  界', 0, 0);
    ctx.restore();
    ctx.restore();

    if (st.lastMove) {
      [cellCenter(st.lastMove.fromC, st.lastMove.fromR), cellCenter(st.lastMove.toC, st.lastMove.toR)].forEach((pt, idx) => {
        ctx.save(); ctx.strokeStyle = idx === 0 ? 'rgba(217,119,6,0.75)' : '#f59e0b'; ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, cellSize * 0.46, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      });
    }

    drawValidMoveHints(st, now);

    for (const p of st.pieces) {
      if (activeAnim && activeAnim.game === 'xiangqi' && activeAnim.pieceId === p.id) continue;
      const pt = cellCenter(p.c, p.r), sel = p.id === st.selectedId;
      drawChineseChessPiece(ctx, p.side, p.type, pt.x, pt.y + (sel ? -4 : 0), cellSize * 0.44, 1, sel, Boolean(env.guestFlipped || (p.side === 'black' && shouldRotateP2())), true, 1);
    }
  }

  function drawBanqiBoard(ctx, st, now, env) {
    const { cellSize, boardPad, cellCenter, shouldRotateP2, activeAnim, drawValidMoveHints } = env;
    const w = boardPad * 2 + 4 * cellSize, h = boardPad * 2 + 8 * cellSize;
    const bqFelt = getAsset('tex_felt_emerald');
    if (bqFelt) {
      drawCoverImage(ctx, bqFelt, 0, 0, w, h, 1);
    } else {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#1e5c3a'); bg.addColorStop(1, '#113a24');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    }

    for (let r = 0; r < 8; r++) for (let c = 0; c < 4; c++) {
      const x = boardPad + c * cellSize, y = boardPad + r * cellSize;
      ctx.fillStyle = (c + r) % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(x, y, cellSize, cellSize);
      ctx.strokeStyle = 'rgba(254, 243, 199, 0.28)'; ctx.lineWidth = 1.2; ctx.strokeRect(x, y, cellSize, cellSize);
    }
    ctx.save(); ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)'; ctx.lineWidth = 2.4; ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.moveTo(boardPad, boardPad + 4 * cellSize); ctx.lineTo(boardPad + 4 * cellSize, boardPad + 4 * cellSize); ctx.stroke(); ctx.restore();

    if (st.lastMove) {
      ctx.fillStyle = 'rgba(250,204,21,0.24)'; ctx.fillRect(boardPad + st.lastMove.fromC * cellSize + 1, boardPad + st.lastMove.fromR * cellSize + 1, cellSize - 2, cellSize - 2);
      ctx.fillStyle = 'rgba(250,204,21,0.38)'; ctx.fillRect(boardPad + st.lastMove.toC * cellSize + 1, boardPad + st.lastMove.toR * cellSize + 1, cellSize - 2, cellSize - 2);
    }
    drawValidMoveHints(st, now);

    for (const p of st.pieces) {
      if (activeAnim && activeAnim.game === 'banqi' && activeAnim.pieceId === p.id) continue;
      const pt = cellCenter(p.c, p.r), sel = p.id === st.selectedId;
      const rot180 = Boolean(env.guestFlipped || (st.p2Color && p.side === st.p2Color && shouldRotateP2()));
      drawChineseChessPiece(ctx, p.side, p.type, pt.x, pt.y + (sel ? -4 : 0), cellSize * 0.42, 1, sel, rot180, p.faceUp, 1);
    }
  }

  function drawChineseChessPiece(ctx, side, type, x, y, rad, scale, isSelected, rotate180, faceUp, flipScaleX) {
    const r = rad * scale;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(flipScaleX, 1);

    // 3D Wood/Jade Thickness & Drop Shadow
    ctx.fillStyle = isSelected ? 'rgba(0,0,0,0.48)' : 'rgba(0,0,0,0.34)';
    ctx.beginPath(); ctx.arc(0, r * 0.16, r, 0, Math.PI * 2); ctx.fill();

    if (isSelected) {
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = Math.max(3, r * 0.16);
      ctx.beginPath(); ctx.arc(0, 0, r + 3, 0, Math.PI * 2); ctx.stroke();
    }

    if (!faceUp) {
      const bg = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.08, 0, 0, r);
      bg.addColorStop(0, '#c26218'); bg.addColorStop(0.65, '#7c340b'); bg.addColorStop(1, '#3d1503');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fcd34d'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2); ctx.stroke();
      ctx.save();
      if (rotate180) ctx.rotate(Math.PI);
      ctx.fillStyle = 'rgba(254, 243, 199, 0.92)';
      ctx.font = `900 ${Math.max(12, Math.floor(r * 0.82))}px ${FONT_STACK}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('棋', 0, 1);
      ctx.restore();
      ctx.restore();
      return;
    }

    const isRed = side === 'red';
    // Jade-Ivory (Red) vs Polished Rosewood-Ivory (Black) with sculpted 3D bevel
    const rim = ctx.createRadialGradient(-r * 0.34, -r * 0.34, r * 0.08, 0, 0, r);
    if (isRed) {
      rim.addColorStop(0, '#fffef7'); rim.addColorStop(0.68, '#f8e3ba'); rim.addColorStop(0.92, '#c89242'); rim.addColorStop(1, '#8c5a1b');
    } else {
      rim.addColorStop(0, '#f8fafc'); rim.addColorStop(0.68, '#e8dcc6'); rim.addColorStop(0.92, '#9a7e5c'); rim.addColorStop(1, '#574229');
    }
    ctx.fillStyle = rim; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();

    // Engraved double ring
    ctx.strokeStyle = isRed ? '#b91c1c' : '#1e293b'; ctx.lineWidth = Math.max(1.8, r * 0.09);
    ctx.beginPath(); ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = isRed ? 'rgba(220, 38, 38, 0.35)' : 'rgba(15, 23, 42, 0.32)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2); ctx.stroke();

    // Glossy specular arc
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.89, Math.PI * 1.12, Math.PI * 1.82); ctx.stroke();

    ctx.save();
    if (rotate180) ctx.rotate(Math.PI);
    ctx.fillStyle = isRed ? '#b91c1c' : '#0f172a';
    ctx.font = `900 ${Math.max(14, Math.floor(r * 1.06))}px ${FONT_STACK}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(X_LABELS[side][type], 0, 1);
    ctx.restore();
    ctx.restore();
  }

  // ==================== 4. INTERNATIONAL CHESS ====================
  function drawStauntonPath(c2d, type, s) {
    c2d.beginPath();
    if (type === 'P') {
      c2d.arc(0, -0.52 * s, 0.28 * s, 0, Math.PI * 2);
      c2d.moveTo(-0.34 * s, -0.22 * s); c2d.lineTo(0.34 * s, -0.22 * s);
      c2d.quadraticCurveTo(0.2 * s, 0.16 * s, 0.42 * s, 0.56 * s);
      c2d.lineTo(0.56 * s, 0.72 * s); c2d.lineTo(0.56 * s, 0.88 * s);
      c2d.lineTo(-0.56 * s, 0.88 * s); c2d.lineTo(-0.56 * s, 0.72 * s);
      c2d.lineTo(-0.42 * s, 0.56 * s);
      c2d.quadraticCurveTo(-0.2 * s, 0.16 * s, -0.34 * s, -0.22 * s);
      c2d.closePath();
    } else if (type === 'R') {
      c2d.moveTo(-0.48 * s, -0.82 * s); c2d.lineTo(-0.28 * s, -0.82 * s); c2d.lineTo(-0.28 * s, -0.64 * s);
      c2d.lineTo(-0.12 * s, -0.64 * s); c2d.lineTo(-0.12 * s, -0.82 * s); c2d.lineTo(0.12 * s, -0.82 * s);
      c2d.lineTo(0.12 * s, -0.64 * s); c2d.lineTo(0.28 * s, -0.64 * s); c2d.lineTo(0.28 * s, -0.82 * s);
      c2d.lineTo(0.48 * s, -0.82 * s); c2d.lineTo(0.48 * s, -0.44 * s);
      c2d.lineTo(0.34 * s, -0.32 * s); c2d.lineTo(0.42 * s, 0.54 * s);
      c2d.lineTo(0.6 * s, 0.72 * s); c2d.lineTo(0.6 * s, 0.88 * s);
      c2d.lineTo(-0.6 * s, 0.88 * s); c2d.lineTo(-0.6 * s, 0.72 * s);
      c2d.lineTo(-0.42 * s, 0.54 * s); c2d.lineTo(-0.34 * s, -0.32 * s);
      c2d.lineTo(-0.48 * s, -0.44 * s); c2d.closePath();
    } else if (type === 'N') {
      c2d.moveTo(-0.56 * s, 0.88 * s); c2d.lineTo(-0.56 * s, 0.7 * s);
      c2d.lineTo(-0.4 * s, 0.54 * s);
      c2d.quadraticCurveTo(-0.46 * s, 0.05 * s, -0.22 * s, -0.28 * s);
      c2d.lineTo(-0.48 * s, -0.1 * s); c2d.quadraticCurveTo(-0.6 * s, -0.18 * s, -0.52 * s, -0.34 * s);
      c2d.lineTo(-0.18 * s, -0.68 * s); c2d.lineTo(-0.14 * s, -0.92 * s); c2d.lineTo(0.05 * s, -0.74 * s);
      c2d.quadraticCurveTo(0.46 * s, -0.64 * s, 0.48 * s, -0.12 * s);
      c2d.quadraticCurveTo(0.5 * s, 0.3 * s, 0.44 * s, 0.54 * s);
      c2d.lineTo(0.58 * s, 0.7 * s); c2d.lineTo(0.58 * s, 0.88 * s); c2d.closePath();
    } else if (type === 'B') {
      c2d.arc(0, -0.88 * s, 0.11 * s, 0, Math.PI * 2);
      c2d.moveTo(0, -0.78 * s);
      c2d.bezierCurveTo(0.42 * s, -0.54 * s, 0.44 * s, -0.12 * s, 0.26 * s, 0.04 * s);
      c2d.lineTo(0.38 * s, 0.16 * s); c2d.lineTo(0.28 * s, 0.24 * s);
      c2d.lineTo(0.42 * s, 0.56 * s); c2d.lineTo(0.58 * s, 0.72 * s); c2d.lineTo(0.58 * s, 0.88 * s);
      c2d.lineTo(-0.58 * s, 0.88 * s); c2d.lineTo(-0.58 * s, 0.72 * s); c2d.lineTo(-0.42 * s, 0.56 * s);
      c2d.lineTo(-0.28 * s, 0.24 * s); c2d.lineTo(-0.38 * s, 0.16 * s); c2d.lineTo(-0.26 * s, 0.04 * s);
      c2d.bezierCurveTo(-0.44 * s, -0.12 * s, -0.42 * s, -0.54 * s, 0, -0.78 * s);
      c2d.closePath();
    } else if (type === 'Q') {
      c2d.moveTo(-0.62 * s, 0.88 * s); c2d.lineTo(-0.62 * s, 0.7 * s); c2d.lineTo(-0.44 * s, 0.54 * s);
      c2d.lineTo(-0.36 * s, 0.1 * s); c2d.lineTo(-0.58 * s, -0.52 * s);
      c2d.lineTo(-0.26 * s, -0.26 * s); c2d.lineTo(-0.24 * s, -0.72 * s);
      c2d.lineTo(0, -0.34 * s); c2d.lineTo(0, -0.82 * s); c2d.lineTo(0.06 * s, -0.34 * s);
      c2d.lineTo(0.24 * s, -0.72 * s); c2d.lineTo(0.26 * s, -0.26 * s);
      c2d.lineTo(0.58 * s, -0.52 * s); c2d.lineTo(0.36 * s, 0.1 * s);
      c2d.lineTo(0.44 * s, 0.54 * s); c2d.lineTo(0.62 * s, 0.7 * s); c2d.lineTo(0.62 * s, 0.88 * s);
      c2d.closePath();
    } else {
      c2d.moveTo(-0.08 * s, -1.04 * s); c2d.lineTo(0.08 * s, -1.04 * s); c2d.lineTo(0.08 * s, -0.88 * s);
      c2d.lineTo(0.24 * s, -0.88 * s); c2d.lineTo(0.24 * s, -0.74 * s); c2d.lineTo(0.08 * s, -0.74 * s);
      c2d.lineTo(0.08 * s, -0.62 * s);
      c2d.bezierCurveTo(0.56 * s, -0.58 * s, 0.58 * s, -0.12 * s, 0.36 * s, 0.14 * s);
      c2d.lineTo(0.44 * s, 0.56 * s); c2d.lineTo(0.62 * s, 0.72 * s); c2d.lineTo(0.62 * s, 0.88 * s);
      c2d.lineTo(-0.62 * s, 0.88 * s); c2d.lineTo(-0.62 * s, 0.72 * s); c2d.lineTo(-0.44 * s, 0.56 * s);
      c2d.lineTo(-0.36 * s, 0.14 * s);
      c2d.bezierCurveTo(-0.58 * s, -0.12 * s, -0.56 * s, -0.58 * s, -0.08 * s, -0.62 * s);
      c2d.lineTo(-0.08 * s, -0.74 * s); c2d.lineTo(-0.24 * s, -0.74 * s); c2d.lineTo(-0.24 * s, -0.88 * s);
      c2d.lineTo(-0.08 * s, -0.88 * s); c2d.closePath();
    }
  }

  function getChessMiniIcon(side, type) {
    const k = `ch_${side}_${type}`;
    if (iconCache[k]) return iconCache[k];
    const off = document.createElement('canvas'); off.width = 56; off.height = 56;
    const oc = off.getContext('2d');
    const isW = side === 'white';
    oc.translate(28, 29);
    drawStauntonPath(oc, type, 23);
    oc.fillStyle = isW ? '#fffbeb' : '#1e293b';
    oc.strokeStyle = isW ? '#78350f' : '#cbd5e1';
    oc.lineWidth = 2.2;
    oc.fill(); oc.stroke();
    return (iconCache[k] = off.toDataURL('image/png'));
  }

  function drawChessBoard(ctx, st, now, env) {
    const { cellSize, boardPad, cellCenter, shouldRotateP2, activeAnim, drawValidMoveHints } = env;
    const w = boardPad * 2 + 8 * cellSize, h = boardPad * 2 + 8 * cellSize;
    const fg = ctx.createLinearGradient(0, 0, w, h);
    fg.addColorStop(0, '#593012'); fg.addColorStop(1, '#311807');
    ctx.fillStyle = fg; ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)'; ctx.lineWidth = 1.8;
    ctx.strokeRect(boardPad - 2.5, boardPad - 2.5, 8 * cellSize + 5, 8 * cellSize + 5);

    const marbleTex = getAsset('tex_marble');
    if (marbleTex) {
      drawCoverImage(ctx, marbleTex, boardPad, boardPad, 8 * cellSize, 8 * cellSize, 1);
    }
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const x = boardPad + c * cellSize, y = boardPad + r * cellSize;
      const isLight = (c + r) % 2 === 0;
      if (marbleTex) {
        ctx.fillStyle = isLight ? 'rgba(255, 250, 238, 0.22)' : 'rgba(104, 58, 26, 0.84)';
        ctx.fillRect(x, y, cellSize, cellSize);
      } else {
        const sg = ctx.createLinearGradient(x, y, x + cellSize, y + cellSize);
        if (isLight) { sg.addColorStop(0, '#f7e6c4'); sg.addColorStop(1, '#e7c996'); }
        else { sg.addColorStop(0, '#a66b3e'); sg.addColorStop(1, '#844e27'); }
        ctx.fillStyle = sg; ctx.fillRect(x, y, cellSize, cellSize);
      }
    }

    ctx.save();
    ctx.font = `800 ${Math.max(8, Math.floor(cellSize * 0.17))}px ${FONT_STACK}`;
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#784421' : '#f5e2be';
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText(String(8 - i), boardPad + 3, boardPad + i * cellSize + 2);
      ctx.fillStyle = i % 2 === 1 ? '#784421' : '#f5e2be';
      ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
      ctx.fillText('abcdefgh'[i], boardPad + (i + 1) * cellSize - 3, boardPad + 8 * cellSize - 2);
    }
    ctx.restore();

    if (st.lastMove) {
      ctx.fillStyle = 'rgba(250, 204, 21, 0.34)';
      ctx.fillRect(boardPad + st.lastMove.fromC * cellSize, boardPad + st.lastMove.fromR * cellSize, cellSize, cellSize);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.5)';
      ctx.fillRect(boardPad + st.lastMove.toC * cellSize, boardPad + st.lastMove.toR * cellSize, cellSize, cellSize);
    }

    if (!st.gameOver && cIsInCheck(st.turn, st.pieces)) {
      const king = st.pieces.find(p => p.side === st.turn && p.type === 'K');
      if (king) {
        const kp = cellCenter(king.c, king.r);
        const cg = ctx.createRadialGradient(kp.x, kp.y, cellSize * 0.1, kp.x, kp.y, cellSize * 0.54);
        cg.addColorStop(0, 'rgba(239, 68, 68, 0.82)'); cg.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(kp.x, kp.y, cellSize * 0.54, 0, Math.PI * 2); ctx.fill();
      }
    }

    drawValidMoveHints(st, now);

    for (const p of st.pieces) {
      if (activeAnim && activeAnim.game === 'chess' && (activeAnim.pieceId === p.id || activeAnim.castleRookId === p.id)) continue;
      const pt = cellCenter(p.c, p.r), sel = p.id === st.selectedId;
      drawChessPiece(ctx, p, pt.x, pt.y + (sel ? -5 : 0), cellSize, 1, sel, shouldRotateP2(), env.guestFlipped);
    }
  }

  function drawChessPiece(ctx, piece, x, y, cellSize, scale, isSelected, rotP2, guestFlipped) {
    const isW = piece.side === 'white';
    const style = FCS.getPrefs().chessPieceStyle || '3d';
    ctx.save();
    ctx.translate(x, y);

    if (style === 'flat') {
      const r = cellSize * 0.42 * scale;
      ctx.fillStyle = isSelected ? 'rgba(0,0,0,0.44)' : 'rgba(0,0,0,0.28)';
      ctx.beginPath(); ctx.arc(0, r * 0.12, r, 0, Math.PI * 2); ctx.fill();
      if (isSelected) {
        ctx.strokeStyle = '#fde047'; ctx.lineWidth = Math.max(3, r * 0.15);
        ctx.beginPath(); ctx.arc(0, 0, r + 3, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = isW ? '#fffdf5' : '#1e293b';
      ctx.strokeStyle = isW ? '#b45309' : '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.save();
      if (guestFlipped || (!isW && rotP2)) ctx.rotate(Math.PI);
      drawStauntonPath(ctx, piece.type, r * 0.72);
      ctx.fillStyle = isW ? '#78350f' : '#f8fafc';
      ctx.fill();
      ctx.restore();
      ctx.restore();
      return;
    }

    const s = cellSize * 0.43 * scale;
    if (guestFlipped || (!isW && rotP2)) ctx.rotate(Math.PI);

    ctx.fillStyle = isSelected ? 'rgba(0,0,0,0.48)' : 'rgba(0,0,0,0.34)';
    ctx.beginPath(); ctx.ellipse(s * 0.08, s * 0.86, s * 0.68, s * 0.24, 0, 0, Math.PI * 2); ctx.fill();

    if (isSelected) {
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = Math.max(2.6, s * 0.12);
      ctx.beginPath(); ctx.ellipse(0, s * 0.82, s * 0.76, s * 0.28, 0, 0, Math.PI * 2); ctx.stroke();
    }

    const bodyGrad = ctx.createLinearGradient(-s * 0.6, -s * 0.4, s * 0.65, s * 0.6);
    if (isW) {
      bodyGrad.addColorStop(0, '#ffffff'); bodyGrad.addColorStop(0.35, '#fef6e0');
      bodyGrad.addColorStop(0.75, '#e7cca0'); bodyGrad.addColorStop(1, '#b8915c');
    } else {
      bodyGrad.addColorStop(0, '#64748b'); bodyGrad.addColorStop(0.32, '#334155');
      bodyGrad.addColorStop(0.72, '#0f172a'); bodyGrad.addColorStop(1, '#020617');
    }

    drawStauntonPath(ctx, piece.type, s);
    ctx.fillStyle = bodyGrad; ctx.fill();
    ctx.strokeStyle = isW ? '#78481d' : '#94a3b8';
    ctx.lineWidth = Math.max(1.3, s * 0.075); ctx.lineJoin = 'round'; ctx.stroke();

    ctx.strokeStyle = isW ? 'rgba(139, 86, 36, 0.55)' : 'rgba(226, 232, 240, 0.45)';
    ctx.lineWidth = Math.max(1.1, s * 0.06);
    ctx.beginPath();
    ctx.moveTo(-0.46 * s, 0.68 * s); ctx.quadraticCurveTo(0, 0.78 * s, 0.46 * s, 0.68 * s);
    ctx.moveTo(-0.34 * s, 0.52 * s); ctx.quadraticCurveTo(0, 0.6 * s, 0.34 * s, 0.52 * s);
    ctx.stroke();

    if (piece.type === 'B') {
      ctx.strokeStyle = isW ? '#78481d' : '#cbd5e1'; ctx.lineWidth = Math.max(1.3, s * 0.075);
      ctx.beginPath(); ctx.moveTo(-0.14 * s, -0.42 * s); ctx.lineTo(0.18 * s, -0.18 * s); ctx.stroke();
    } else if (piece.type === 'N') {
      ctx.fillStyle = isW ? '#78481d' : '#e2e8f0';
      ctx.beginPath(); ctx.arc(-0.14 * s, -0.48 * s, Math.max(1.6, s * 0.075), 0, Math.PI * 2); ctx.fill();
    } else if (piece.type === 'Q') {
      ctx.fillStyle = isW ? '#f59e0b' : '#fde047';
      [[-0.58, -0.54], [-0.24, -0.74], [0, -0.84], [0.24, -0.74], [0.58, -0.54]].forEach(([px, py]) => {
        ctx.beginPath(); ctx.arc(px * s, py * s, Math.max(1.8, s * 0.085), 0, Math.PI * 2); ctx.fill();
      });
    }
    ctx.restore();
  }

  FCS.renderClassic = {
    getJungleMiniIcon,
    getChessMiniIcon,
    drawJungleBoard,
    drawJunglePiece,
    drawXiangqiBoard,
    drawBanqiBoard,
    drawChineseChessPiece,
    drawChessBoard,
    drawChessPiece
  };
})(window.FCS = window.FCS || {});
