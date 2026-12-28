/* ============================================================================
 * 親子棋館 v5.0.0 — Switch 2 / PS5 Console-Grade Renderers for 4 New Games
 * 1. 🏙️ 香港地產小富翁 (Victoria Harbour WebP Center + 20 3D Tiles + Houses)
 * 2. 🖼️ 數織繪圖 (Crisp Clues + Auto-Dim + Drag Fill + Full-Color Reveal)
 * 3. 💎 孔明棋 (Carved English Cross Walnut Board + 3D Jade/Ruby Gem Pegs)
 * 4. 🃏 親子記憶翻牌 (3D Perspective Flip + Gold Back + Combo Sparkle)
 * ============================================================================ */
(function (FCS) {
  'use strict';

  const hitZones = {
    hkmCenter: null,
    nonogram: null,
    peg: null,
    memory: []
  };

  function draw3DHouse(ctx, x, y, s, color) {
    ctx.save();
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(x + 1.5, y + 2, s, s * 0.72);
    // Wall
    ctx.fillStyle = '#fffbeb';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1;
    ctx.fillRect(x, y, s, s * 0.68);
    ctx.strokeRect(x, y, s, s * 0.68);
    // Roof
    ctx.fillStyle = color || '#dc2626';
    ctx.beginPath();
    ctx.moveTo(x - s * 0.16, y + 0.5);
    ctx.lineTo(x + s * 0.5, y - s * 0.52);
    ctx.lineTo(x + s * 1.16, y + 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawDiceFace(ctx, cx, cy, sz, val) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    FCS.drawRoundedRect(ctx, cx - sz / 2 + 2, cy - sz / 2 + 4, sz, sz, sz * 0.22);
    ctx.fill();
    const g = ctx.createLinearGradient(cx - sz / 2, cy - sz / 2, cx + sz / 2, cy + sz / 2);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    FCS.drawRoundedRect(ctx, cx - sz / 2, cy - sz / 2, sz, sz, sz * 0.22);
    ctx.fill();
    ctx.stroke();

    const p = sz * 0.25;
    const pipMap = {
      1: [[0, 0]],
      2: [[-p, -p], [p, p]],
      3: [[-p, -p], [0, 0], [p, p]],
      4: [[-p, -p], [p, -p], [-p, p], [p, p]],
      5: [[-p, -p], [p, -p], [0, 0], [-p, p], [p, p]],
      6: [[-p, -p], [p, -p], [-p, 0], [p, 0], [-p, p], [p, p]]
    };
    const pips = pipMap[val] || pipMap[1];
    ctx.fillStyle = (val === 1 || val === 4) ? '#dc2626' : '#0f172a';
    pips.forEach(([dx, dy]) => {
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, sz * 0.095, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  /* ============================================================================
   * 1. 🏙️ HK MONOPOLY RENDERER
   * ============================================================================ */
  function drawHkMonopolyBoard(ctx, st, now, env) {
    const W = env.width, H = env.height;
    const side = Math.min(W, H);
    const ox = (W - side) / 2, oy = (H - side) / 2;
    const cell = side / 6;
    const tiles = FCS.v5.HKM_TILES;
    const playersMeta = FCS.party.PARTY_PLAYERS;

    ctx.clearRect(0, 0, W, H);
    // Outer board base
    ctx.fillStyle = '#0f172a';
    FCS.drawRoundedRect(ctx, ox, oy, side, side, 14);
    ctx.fill();

    // Inner 4×4 Victoria Harbour WebP Art
    const cx = ox + cell, cy = oy + cell, cw = cell * 4, ch = cell * 4;
    hitZones.hkmCenter = { x: cx, y: cy, w: cw, h: ch };
    ctx.save();
    FCS.drawRoundedRect(ctx, cx + 2, cy + 2, cw - 4, ch - 4, 10);
    ctx.clip();
    const bgImg = FCS.getAsset('board_hkmonopoly');
    if (bgImg) {
      FCS.drawCoverImage(ctx, bgImg, cx, cy, cw, ch, 1);
      ctx.fillStyle = 'rgba(10, 18, 36, 0.32)';
      ctx.fillRect(cx, cy, cw, ch);
    } else {
      const g = ctx.createLinearGradient(cx, cy, cx, cy + ch);
      g.addColorStop(0, '#0f172a'); g.addColorStop(1, '#1e3a8a');
      ctx.fillStyle = g; ctx.fillRect(cx, cy, cw, ch);
    }

    // Center Title & Round Badge
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = `900 ${Math.max(13, Math.floor(cell * 0.25))}px ${FCS.FONT_STACK}`;
    ctx.fillText('🏙️ 香港地產小富翁', cx + cw / 2, cy + cell * 0.42);

    const roundLbl = st.ruleMode === 'rounds20' ? `第 ${Math.min(st.round, st.maxRounds)} / ${st.maxRounds} 回合` : `第 ${st.round} 回合 · 破產賽`;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    FCS.drawRoundedRect(ctx, cx + cw * 0.22, cy + cell * 0.62, cw * 0.56, cell * 0.34, 999);
    ctx.fill();
    ctx.fillStyle = '#bae6fd';
    ctx.font = `800 ${Math.max(10, Math.floor(cell * 0.16))}px ${FCS.FONT_STACK}`;
    ctx.fillText(roundLbl, cx + cw / 2, cy + cell * 0.79);

    // Player Cash & Net Worth Cards in Center
    const cardW = (cw - 24) / 2, cardH = cell * 0.56;
    st.players.forEach((p, idx) => {
      const col = idx % 2, row = Math.floor(idx / 2);
      const px = cx + 8 + col * (cardW + 8);
      const py = cy + cell * 1.08 + row * (cardH + 6);
      const pm = playersMeta[idx];
      const isTurn = !st.gameOver && st.turn === idx;
      ctx.fillStyle = p.bankrupt ? 'rgba(30,41,59,0.65)' : (isTurn ? 'rgba(254, 243, 199, 0.94)' : 'rgba(15, 23, 42, 0.78)');
      FCS.drawRoundedRect(ctx, px, py, cardW, cardH, 8);
      ctx.fill();
      ctx.strokeStyle = isTurn ? '#facc15' : pm.color;
      ctx.lineWidth = isTurn ? 2.5 : 1.5;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = isTurn ? '#1e293b' : '#f8fafc';
      ctx.font = `900 ${Math.max(10, Math.floor(cell * 0.16))}px ${FCS.FONT_STACK}`;
      ctx.fillText(`${pm.initial} ${p.bankrupt ? '破產' : `HK$${p.cash.toLocaleString()}`}`, px + 7, py + cardH * 0.36);

      ctx.fillStyle = isTurn ? '#92400e' : '#93c5fd';
      ctx.font = `700 ${Math.max(9, Math.floor(cell * 0.13))}px ${FCS.FONT_STACK}`;
      const nw = FCS.v5.hkmCalcNetWorth(st, idx);
      ctx.fillText(`總資產 $${nw.toLocaleString()}`, px + 7, py + cardH * 0.74);
    });

    // Center Dice or Prompt Pill
    const diceY = cy + cw - cell * 0.78;
    const animDice = env.hkmDiceAnim;
    const showVal = animDice ? (1 + Math.floor(now / 60) % 6) : (st.diceVal || 6);
    drawDiceFace(ctx, cx + cw / 2, diceY, Math.max(34, cell * 0.62), showVal);

    if (st.phase === 'roll' && !st.gameOver && !animDice) {
      const pulse = 0.6 + 0.4 * Math.sin(now * 0.007);
      ctx.fillStyle = `rgba(250, 204, 21, ${0.72 + pulse * 0.28})`;
      ctx.textAlign = 'center';
      ctx.font = `900 ${Math.max(10, Math.floor(cell * 0.155))}px ${FCS.FONT_STACK}`;
      ctx.fillText('點擊骰子或按「🎲 擲骰子」', cx + cw / 2, cy + cw - cell * 0.24);
    } else if (st.lastCardText) {
      ctx.fillStyle = 'rgba(254, 240, 138, 0.96)';
      ctx.textAlign = 'center';
      ctx.font = `800 ${Math.max(9.5, Math.floor(cell * 0.14))}px ${FCS.FONT_STACK}`;
      ctx.fillText(st.lastCardText.slice(0, 24), cx + cw / 2, cy + cw - cell * 0.24);
    }
    ctx.restore();

    // Draw 20 Perimeter Landmark Tiles
    tiles.forEach(t => {
      const tx = ox + t.c * cell + 2;
      const ty = oy + t.r * cell + 2;
      const tw = cell - 4, th = cell - 4;
      const owner = st.owners[t.idx];
      const houseLv = st.houses[t.idx] || 0;
      const isPending = st.pendingTile === t.idx;

      // Tile body
      ctx.fillStyle = t.type === 'prop' ? '#fffcf4' : '#f1f5f9';
      FCS.drawRoundedRect(ctx, tx, ty, tw, th, 7);
      ctx.fill();

      // Top color banner
      const bandH = Math.max(11, th * 0.26);
      ctx.fillStyle = t.color;
      FCS.drawRoundedRect(ctx, tx, ty, tw, bandH, 6);
      ctx.fill();
      ctx.fillRect(tx, ty + bandH - 4, tw, 4);

      // Owner border highlight
      if (owner !== undefined) {
        ctx.strokeStyle = playersMeta[owner].color;
        ctx.lineWidth = 3;
        FCS.drawRoundedRect(ctx, tx, ty, tw, th, 7);
        ctx.stroke();
      } else if (isPending) {
        const pulse = 0.5 + 0.5 * Math.sin(now * 0.01);
        ctx.strokeStyle = `rgba(250, 204, 21, ${0.6 + pulse * 0.4})`;
        ctx.lineWidth = 3.5;
        FCS.drawRoundedRect(ctx, tx, ty, tw, th, 7);
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
        ctx.lineWidth = 1.2;
        FCS.drawRoundedRect(ctx, tx, ty, tw, th, 7);
        ctx.stroke();
      }

      // Tile name in banner or below
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(8.5, Math.floor(cell * 0.145))}px ${FCS.FONT_STACK}`;
      ctx.fillText(t.name, tx + tw / 2, ty + bandH / 2 + 0.5);

      // Icon
      ctx.font = `${Math.max(12, Math.floor(cell * 0.25))}px ${FCS.FONT_STACK}`;
      ctx.fillText(t.icon, tx + tw / 2, ty + bandH + (th - bandH) * 0.36);

      // Price / Rent / Houses
      if (t.type === 'prop') {
        if (owner !== undefined) {
          if (houseLv > 0) {
            const hs = Math.max(7, cell * 0.13);
            const startX = tx + tw / 2 - (houseLv * (hs + 2)) / 2;
            for (let hi = 0; hi < houseLv; hi++) {
              draw3DHouse(ctx, startX + hi * (hs + 2), ty + th - hs * 0.9, hs, playersMeta[owner].color);
            }
          } else {
            ctx.fillStyle = playersMeta[owner].color;
            ctx.font = `900 ${Math.max(8, Math.floor(cell * 0.125))}px ${FCS.FONT_STACK}`;
            ctx.fillText(`${playersMeta[owner].initial}地`, tx + tw / 2, ty + th - cell * 0.13);
          }
        } else {
          ctx.fillStyle = '#78350f';
          ctx.font = `800 ${Math.max(8, Math.floor(cell * 0.125))}px ${FCS.FONT_STACK}`;
          ctx.fillText(`$${t.price}`, tx + tw / 2, ty + th - cell * 0.13);
        }
      } else if (t.type === 'tax') {
        ctx.fillStyle = '#dc2626';
        ctx.font = `800 ${Math.max(8, Math.floor(cell * 0.12))}px ${FCS.FONT_STACK}`;
        ctx.fillText('-$500', tx + tw / 2, ty + th - cell * 0.13);
      } else if (t.type === 'bonus') {
        ctx.fillStyle = '#15803d';
        ctx.font = `800 ${Math.max(8, Math.floor(cell * 0.12))}px ${FCS.FONT_STACK}`;
        ctx.fillText('+$600', tx + tw / 2, ty + th - cell * 0.13);
      } else if (t.type === 'start') {
        ctx.fillStyle = '#15803d';
        ctx.font = `800 ${Math.max(8, Math.floor(cell * 0.12))}px ${FCS.FONT_STACK}`;
        ctx.fillText('+$2000', tx + tw / 2, ty + th - cell * 0.13);
      }
    });

    // Draw Player Tokens on Tiles
    const offsets = [[-0.22, -0.14], [0.22, -0.14], [-0.22, 0.2], [0.22, 0.2]];
    st.players.forEach((p, idx) => {
      if (p.bankrupt) return;
      const t = tiles[p.pos] || tiles[0];
      const [dx, dy] = offsets[idx % 4];
      const px = ox + (t.c + 0.5 + dx) * cell;
      const py = oy + (t.r + 0.56 + dy) * cell;
      const rad = Math.max(8, cell * 0.16);
      const pm = playersMeta[idx];

      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath(); ctx.arc(px + 1.5, py + 2.5, rad, 0, Math.PI * 2); ctx.fill();

      const g = ctx.createRadialGradient(px - rad * 0.3, py - rad * 0.3, 1, px, py, rad);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35, pm.color);
      g.addColorStop(1, '#0f172a');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(px, py, rad, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = st.turn === idx ? '#fde047' : '#ffffff';
      ctx.lineWidth = st.turn === idx ? 2.5 : 1.5;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(8, Math.floor(rad * 1.05))}px ${FCS.FONT_STACK}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(idx + 1), px, py + 0.5);
      ctx.restore();
    });
  }

  /* ============================================================================
   * 2. 🖼️ NONOGRAM RENDERER (CRISP CLUES + FULL-COLOR VICTORY REVEAL)
   * ============================================================================ */
  function drawNonogramBoard(ctx, st, now, env) {
    const W = env.width, H = env.height;
    ctx.clearRect(0, 0, W, H);

    // Warm studio wooden frame
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#fef9ef'); bg.addColorStop(1, '#ede0c8');
    ctx.fillStyle = bg;
    FCS.drawRoundedRect(ctx, 2, 2, W - 4, H - 4, 14);
    ctx.fill();

    const size = st.size;
    const clueRatio = size === 10 ? 0.25 : 0.22;
    const pad = 10;
    const boardSpan = Math.min(W - pad * 2, H - pad * 2);
    const clueW = Math.floor(boardSpan * clueRatio);
    const clueH = Math.floor(boardSpan * clueRatio);
    const cell = Math.floor((boardSpan - clueW) / size);
    const gridPx = cell * size;
    const ox = Math.floor((W - (clueW + gridPx)) / 2) + clueW;
    const oy = Math.floor((H - (clueH + gridPx)) / 2) + clueH;

    hitZones.nonogram = { ox, oy, cell, size };

    // Top-left title badge
    ctx.fillStyle = '#1e293b';
    FCS.drawRoundedRect(ctx, ox - clueW, oy - clueH, clueW - 4, clueH - 4, 8);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.max(10, Math.floor(clueW * 0.2))}px ${FCS.FONT_STACK}`;
    ctx.fillText(st.won ? st.puzzleName : `${size}×${size}`, ox - clueW / 2 - 2, oy - clueH / 2 - 2);

    // Column clues
    const clueFont = Math.max(9, Math.floor(cell * (size === 10 ? 0.42 : 0.34)));
    ctx.font = `900 ${clueFont}px ${FCS.FONT_STACK}`;
    for (let c = 0; c < size; c++) {
      const colUser = [];
      const colSol = [];
      for (let r = 0; r < size; r++) { colUser.push(st.grid[r][c]); colSol.push(st.solution[r][c]); }
      const done = FCS.v5.nonoLineSatisfied(colSol, colUser);

      ctx.fillStyle = done ? 'rgba(148, 163, 184, 0.22)' : (c % 2 === 0 ? 'rgba(30, 41, 59, 0.08)' : 'rgba(30, 41, 59, 0.03)');
      ctx.fillRect(ox + c * cell, oy - clueH, cell, clueH - 2);

      const clues = st.colClues[c];
      ctx.fillStyle = done ? '#94a3b8' : '#1e293b';
      const step = Math.min(clueFont + 2, (clueH - 8) / Math.max(1, clues.length));
      clues.forEach((num, idx) => {
        const cy = oy - 6 - (clues.length - 1 - idx) * step - step * 0.35;
        ctx.fillText(String(num), ox + c * cell + cell / 2, cy);
      });
    }

    // Row clues
    for (let r = 0; r < size; r++) {
      const done = FCS.v5.nonoLineSatisfied(st.solution[r], st.grid[r]);
      ctx.fillStyle = done ? 'rgba(148, 163, 184, 0.22)' : (r % 2 === 0 ? 'rgba(30, 41, 59, 0.08)' : 'rgba(30, 41, 59, 0.03)');
      ctx.fillRect(ox - clueW, oy + r * cell, clueW - 2, cell);

      const clues = st.rowClues[r];
      ctx.fillStyle = done ? '#94a3b8' : '#1e293b';
      ctx.textAlign = 'right';
      const str = clues.join(' ');
      ctx.fillText(str, ox - 7, oy + r * cell + cell / 2);
      ctx.textAlign = 'center';
    }

    // Main Grid Cells
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ox, oy, gridPx, gridPx);

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const x = ox + c * cell, y = oy + r * cell;
        const val = st.grid[r][c];

        if (st.won) {
          // Full-color pixel art celebration reveal!
          const col = st.colorMap[r][c];
          if (col) {
            ctx.fillStyle = col;
            ctx.fillRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
            ctx.fillStyle = 'rgba(255,255,255,0.22)';
            ctx.fillRect(x + 2, y + 2, cell - 4, Math.max(2, cell * 0.22));
          } else {
            ctx.fillStyle = '#f8fafc';
            ctx.fillRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
          }
        } else {
          if (val === 1) {
            const wrong = st.solution[r][c] === 0;
            ctx.fillStyle = wrong ? '#ef4444' : '#1e293b';
            FCS.drawRoundedRect(ctx, x + 2, y + 2, cell - 4, cell - 4, Math.max(3, cell * 0.14));
            ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.16)';
            ctx.fillRect(x + 4, y + 4, cell - 8, Math.max(2, cell * 0.18));
          } else if (val === 2) {
            ctx.strokeStyle = '#dc2626';
            ctx.lineWidth = Math.max(2, cell * 0.09);
            ctx.lineCap = 'round';
            const m = cell * 0.26;
            ctx.beginPath();
            ctx.moveTo(x + m, y + m); ctx.lineTo(x + cell - m, y + cell - m);
            ctx.moveTo(x + cell - m, y + m); ctx.lineTo(x + m, y + cell - m);
            ctx.stroke();
          }
        }
      }
    }

    // Wrong flash ring
    if (st.flashWrong && now - st.flashWrong.ts < 650) {
      const fx = ox + st.flashWrong.c * cell, fy = oy + st.flashWrong.r * cell;
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 3;
      ctx.strokeRect(fx + 1, fy + 1, cell - 2, cell - 2);
    }

    // Hint overlay
    const hm = FCS.hintMove;
    if (hm && hm.game === 'nonogram' && typeof hm.c === 'number') {
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.01);
      ctx.strokeStyle = `rgba(14, 165, 233, ${0.55 + pulse * 0.45})`;
      ctx.lineWidth = 3.5;
      ctx.strokeRect(ox + hm.c * cell + 2, oy + hm.r * cell + 2, cell - 4, cell - 4);
    }

    // Crisp grid lines (thicker every 5 cells)
    if (!st.won) {
      for (let i = 0; i <= size; i++) {
        const major = (i % 5 === 0);
        ctx.strokeStyle = major ? '#334155' : '#cbd5e1';
        ctx.lineWidth = major ? 2.4 : 1;
        ctx.beginPath();
        ctx.moveTo(ox + i * cell, oy); ctx.lineTo(ox + i * cell, oy + gridPx);
        ctx.moveTo(ox, oy + i * cell); ctx.lineTo(ox + gridPx, oy + i * cell);
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3.5;
      ctx.strokeRect(ox, oy, gridPx, gridPx);
    }
  }

  /* ============================================================================
   * 3. 💎 PEG SOLITAIRE RENDERER (33-HOLE ENGLISH CROSS WOODEN BOARD + GEMS)
   * ============================================================================ */
  function drawPegSolitaireBoard(ctx, st, now, env) {
    const W = env.width, H = env.height;
    const side = Math.min(W, H);
    const cx = W / 2, cy = H / 2;
    const boardR = side * 0.46;
    const step = (boardR * 1.72) / 7;

    ctx.clearRect(0, 0, W, H);

    // Luxury circular carved walnut board
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath(); ctx.arc(cx + 3, cy + 5, boardR, 0, Math.PI * 2); ctx.fill();

    const wg = ctx.createRadialGradient(cx - boardR * 0.25, cy - boardR * 0.25, boardR * 0.1, cx, cy, boardR);
    wg.addColorStop(0, '#a66c36');
    wg.addColorStop(0.65, '#6b3e19');
    wg.addColorStop(1, '#3d210b');
    ctx.fillStyle = wg;
    ctx.beginPath(); ctx.arc(cx, cy, boardR, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Inner grooved tray rim
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, boardR * 0.91, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    hitZones.peg = { cx, cy, step };

    const pulse = 0.5 + 0.5 * Math.sin(now * 0.008);
    const validTargets = (st.validMoves || []);
    const hm = FCS.hintMove && FCS.hintMove.game === 'pegsolitaire' ? FCS.hintMove : null;

    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        if (st.board[r][c] === -1) continue;
        const px = cx + (c - 3) * step;
        const py = cy + (r - 3) * step;
        const holeR = step * 0.34;

        // Carved wooden socket
        const sg = ctx.createRadialGradient(px + 2, py + 2, 1, px, py, holeR);
        sg.addColorStop(0, '#2a1506');
        sg.addColorStop(1, '#4c290f');
        ctx.fillStyle = sg;
        ctx.beginPath(); ctx.arc(px, py, holeR, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = (r === 3 && c === 3) ? 'rgba(250, 204, 21, 0.85)' : 'rgba(255, 224, 178, 0.25)';
        ctx.lineWidth = (r === 3 && c === 3) ? 2.2 : 1.2;
        ctx.stroke();

        // Valid jump target glow
        const isTarget = validTargets.some(m => m.toR === r && m.toC === c);
        if (isTarget) {
          ctx.fillStyle = `rgba(34, 211, 238, ${0.32 + pulse * 0.35})`;
          ctx.beginPath(); ctx.arc(px, py, holeR * 0.88, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#22d3ee';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }

        // 3D Jade / Emerald Gemstone Peg
        if (st.board[r][c] === 1) {
          const isSel = st.selected && st.selected.r === r && st.selected.c === c;
          const gemR = step * (isSel ? 0.36 : 0.31);
          const lift = isSel ? -4 : 0;

          ctx.fillStyle = 'rgba(0,0,0,0.42)';
          ctx.beginPath(); ctx.arc(px + 2, py + 4, gemR, 0, Math.PI * 2); ctx.fill();

          const gg = ctx.createRadialGradient(px - gemR * 0.32, py + lift - gemR * 0.32, gemR * 0.08, px, py + lift, gemR);
          if (isSel) {
            gg.addColorStop(0, '#fef08a');
            gg.addColorStop(0.35, '#f59e0b');
            gg.addColorStop(1, '#92400e');
          } else {
            gg.addColorStop(0, '#d1fae5');
            gg.addColorStop(0.32, '#10b981');
            gg.addColorStop(0.85, '#047857');
            gg.addColorStop(1, '#064e3b');
          }
          ctx.fillStyle = gg;
          ctx.beginPath(); ctx.arc(px, py + lift, gemR, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = isSel ? '#fef08a' : 'rgba(255,255,255,0.45)';
          ctx.lineWidth = isSel ? 2.5 : 1.2;
          ctx.stroke();

          // Specular highlight dot
          ctx.fillStyle = 'rgba(255,255,255,0.72)';
          ctx.beginPath(); ctx.arc(px - gemR * 0.3, py + lift - gemR * 0.3, gemR * 0.2, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    // Hint arrow
    if (hm) {
      const fx = cx + (hm.fromC - 3) * step, fy = cy + (hm.fromR - 3) * step;
      const tx = cx + (hm.toC - 3) * step, ty = cy + (hm.toR - 3) * step;
      ctx.save();
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.7 + pulse * 0.3})`;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.beginPath(); ctx.arc(tx, ty, step * 0.22, 0, Math.PI * 2); ctx.fillStyle = '#fde047'; ctx.fill();
      ctx.restore();
    }
  }

  /* ============================================================================
   * 4. 🃏 MEMORY MATCH RENDERER (3D FLIP LIGHTING + COMBO SPARKLE)
   * ============================================================================ */
  function drawMemoryMatchBoard(ctx, st, now, env) {
    const W = env.width, H = env.height;
    const theme = FCS.v5.MM_THEMES[st.themeKey] || FCS.v5.MM_THEMES.animals;
    const playersMeta = FCS.party.PARTY_PLAYERS;
    ctx.clearRect(0, 0, W, H);

    // Velvet felt backdrop
    const bg = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, Math.max(W, H) * 0.7);
    bg.addColorStop(0, theme.bg);
    bg.addColorStop(1, '#0f172a');
    ctx.fillStyle = bg;
    FCS.drawRoundedRect(ctx, 2, 2, W - 4, H - 4, 14);
    ctx.fill();

    const pad = 12, gap = 8;
    const cardW = (W - pad * 2 - gap * (st.cols - 1)) / st.cols;
    const cardH = (H - pad * 2 - gap * (st.rows - 1)) / st.rows;
    hitZones.memory = [];

    const hm = FCS.hintMove && FCS.hintMove.game === 'memorymatch' ? FCS.hintMove : null;

    st.cards.forEach((card, idx) => {
      const c = idx % st.cols;
      const r = Math.floor(idx / st.cols);
      const x = pad + c * (cardW + gap);
      const y = pad + r * (cardH + gap);
      hitZones.memory.push({ idx, x, y, w: cardW, h: cardH });

      // 3D flip scale animation (240ms)
      const dt = card.flipTs ? Math.min(1, (now - card.flipTs) / 240) : 1;
      const scaleX = dt < 1 ? Math.max(0.06, Math.abs(Math.cos(dt * Math.PI))) : 1;
      const showFront = dt < 0.5 ? !card.faceUp : card.faceUp;

      ctx.save();
      ctx.translate(x + cardW / 2, y + cardH / 2);
      ctx.scale(scaleX, 1);

      const hw = cardW / 2, hh = cardH / 2;
      // Drop shadow
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      FCS.drawRoundedRect(ctx, -hw + 2, -hh + 4, cardW, cardH, 11);
      ctx.fill();

      if (showFront || card.matched) {
        ctx.fillStyle = card.matched ? '#fefce8' : '#ffffff';
        FCS.drawRoundedRect(ctx, -hw, -hh, cardW, cardH, 11);
        ctx.fill();

        const borderCol = card.matched && card.matchedBy >= 0 ? playersMeta[card.matchedBy % playersMeta.length].color : '#f59e0b';
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = card.matched ? 3 : 2.5;
        ctx.stroke();

        // Emoji + Cantonese label
        const emoSize = Math.max(18, Math.floor(Math.min(cardW, cardH) * 0.44));
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = `${emoSize}px ${FCS.FONT_STACK}`;
        ctx.fillText(card.emoji, 0, -cardH * 0.1);

        ctx.fillStyle = '#1e293b';
        ctx.font = `900 ${Math.max(9.5, Math.floor(Math.min(cardW, cardH) * 0.16))}px ${FCS.FONT_STACK}`;
        ctx.fillText(card.name, 0, cardH * 0.28);

        if (card.matched) {
          ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
          FCS.drawRoundedRect(ctx, -hw, -hh, cardW, cardH, 11);
          ctx.fill();
        }
      } else {
        // Ornate glossy gold-trimmed card back
        const cg = ctx.createLinearGradient(-hw, -hh, hw, hh);
        cg.addColorStop(0, '#2563eb');
        cg.addColorStop(1, '#1e3a8a');
        ctx.fillStyle = cg;
        FCS.drawRoundedRect(ctx, -hw, -hh, cardW, cardH, 11);
        ctx.fill();
        ctx.strokeStyle = (hm && hm.cardIdx === idx) ? '#fde047' : 'rgba(253, 224, 71, 0.65)';
        ctx.lineWidth = (hm && hm.cardIdx === idx) ? 3.5 : 2;
        ctx.stroke();

        ctx.strokeStyle = 'rgba(147, 197, 253, 0.35)';
        ctx.lineWidth = 1.2;
        FCS.drawRoundedRect(ctx, -hw + 5, -hh + 5, cardW - 10, cardH - 10, 7);
        ctx.stroke();

        ctx.fillStyle = '#fde047';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = `900 ${Math.max(18, Math.floor(Math.min(cardW, cardH) * 0.36))}px ${FCS.FONT_STACK}`;
        ctx.fillText('★', 0, 2);
      }

      ctx.restore();
    });
  }

  FCS.renderV5 = {
    getHitZones: () => hitZones,
    drawHkMonopolyBoard,
    drawNonogramBoard,
    drawPegSolitaireBoard,
    drawMemoryMatchBoard
  };
})(window.FCS = window.FCS || {});
