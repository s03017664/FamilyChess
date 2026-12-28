/* ============================================================================
 * 親子棋館 v3.2.0 — Canvas Renderers for 4 Hidden-Information Dual-Device Games
 * 1. Battleship (Dual 10x10 Naval Radar + Sculpted Fleet)
 * 2. Guess Who? (24 Custom Illustrated Storybook Characters)
 * 3. Mini Junqi (6x8 Tactical Military Map with Safe Camps & HQ)
 * 4. Mastermind (10-Row Codebreaker Peg Board)
 * ============================================================================ */
(function (FCS) {
  'use strict';

  function rRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  /* ==========================================================================
   * 1. 🚢 BATTLESHIP RENDERER
   * ========================================================================== */
  function drawWarship(ctx, ship, gx, gy, cell, isSelected, isSunkEnemy) {
    const x = gx + ship.c * cell + 2;
    const y = gy + ship.r * cell + 2;
    const w = (ship.dir === 'h' ? ship.len * cell : cell) - 4;
    const h = (ship.dir === 'v' ? ship.len * cell : cell) - 4;
    const rad = Math.min(w, h) * 0.42;

    ctx.save();
    // Hull shadow
    ctx.fillStyle = 'rgba(2, 6, 23, 0.48)';
    rRect(ctx, x + 2, y + 3, w, h, rad);
    ctx.fill();

    // Main steel hull gradient
    const g = ship.dir === 'h'
      ? ctx.createLinearGradient(x, y, x, y + h)
      : ctx.createLinearGradient(x, y, x + w, y);
    if (isSunkEnemy) {
      g.addColorStop(0, '#7f1d1d');
      g.addColorStop(0.5, '#991b1b');
      g.addColorStop(1, '#450a0a');
    } else {
      g.addColorStop(0, '#94a3b8');
      g.addColorStop(0.45, ship.color || '#475569');
      g.addColorStop(1, '#1e293b');
    }
    ctx.fillStyle = g;
    rRect(ctx, x, y, w, h, rad);
    ctx.fill();
    ctx.lineWidth = isSelected ? 2.6 : 1.4;
    ctx.strokeStyle = isSelected ? '#facc15' : (isSunkEnemy ? '#fca5a5' : '#cbd5e1');
    ctx.stroke();

    // Deck superstructure & turrets
    ctx.fillStyle = isSunkEnemy ? 'rgba(254,202,202,0.35)' : 'rgba(226,232,240,0.45)';
    const pad = Math.min(w, h) * 0.24;
    rRect(ctx, x + pad, y + pad, Math.max(4, w - pad * 2), Math.max(4, h - pad * 2), rad * 0.5);
    ctx.fill();

    // Turret circles
    ctx.fillStyle = isSunkEnemy ? '#fecaca' : '#0f172a';
    const spots = Math.min(3, Math.max(1, ship.len - 1));
    for (let i = 0; i < spots; i++) {
      const t = (i + 1) / (spots + 1);
      const tx = ship.dir === 'h' ? x + w * t : x + w / 2;
      const ty = ship.dir === 'v' ? y + h * t : y + h / 2;
      ctx.beginPath();
      ctx.arc(tx, ty, Math.max(2.2, cell * 0.14), 0, Math.PI * 2);
      ctx.fill();
    }

    if (isSelected) {
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      rRect(ctx, x - 2, y - 2, w + 4, h + 4, rad + 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBattleshipGrid(ctx, gx, gy, cell, title, isEnemy, shots, fleet, selectedShipId, hint, now) {
    const gridPx = cell * 10;
    const colsLbl = 'ABCDEFGHIJ';

    // Header pill
    ctx.save();
    ctx.font = `800 ${Math.max(11, Math.floor(cell * 0.48))}px ${FCS.FONT_STACK}`;
    ctx.fillStyle = isEnemy ? '#38bdf8' : '#86efac';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(title, gx, gy - Math.max(14, cell * 0.62));
    ctx.restore();

    // Ocean backdrop
    const bg = ctx.createLinearGradient(gx, gy, gx + gridPx, gy + gridPx);
    if (isEnemy) {
      bg.addColorStop(0, '#082032');
      bg.addColorStop(1, '#0c3550');
    } else {
      bg.addColorStop(0, '#0b253a');
      bg.addColorStop(1, '#123d5b');
    }
    ctx.fillStyle = bg;
    rRect(ctx, gx - 2, gy - 2, gridPx + 4, gridPx + 4, 8);
    ctx.fill();

    // Subtle sonar sweep on Enemy Radar
    if (isEnemy) {
      const sweepY = gy + ((now * 0.03) % gridPx);
      const sg = ctx.createLinearGradient(gx, sweepY - 18, gx, sweepY + 4);
      sg.addColorStop(0, 'rgba(56,189,248,0)');
      sg.addColorStop(1, 'rgba(56,189,248,0.16)');
      ctx.fillStyle = sg;
      ctx.fillRect(gx, Math.max(gy, sweepY - 18), gridPx, Math.min(22, gy + gridPx - Math.max(gy, sweepY - 18)));
    }

    // Coordinates A-J and 1-10
    ctx.save();
    ctx.font = `700 ${Math.max(9, Math.floor(cell * 0.4))}px ${FCS.FONT_STACK}`;
    ctx.fillStyle = 'rgba(203,213,225,0.78)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 10; i++) {
      ctx.fillText(colsLbl[i], gx + (i + 0.5) * cell, gy - cell * 0.2);
      ctx.fillText(String(i + 1), gx - cell * 0.42, gy + (i + 0.5) * cell);
    }
    ctx.restore();

    // Grid lines
    ctx.strokeStyle = isEnemy ? 'rgba(56,189,248,0.28)' : 'rgba(148,163,184,0.26)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 10; i++) {
      ctx.beginPath();
      ctx.moveTo(gx + i * cell, gy);
      ctx.lineTo(gx + i * cell, gy + gridPx);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(gx, gy + i * cell);
      ctx.lineTo(gx + gridPx, gy + i * cell);
      ctx.stroke();
    }

    // Draw warships (all on My Fleet; only sunken ships on Enemy Radar)
    if (fleet && fleet.length) {
      for (const sh of fleet) {
        drawWarship(ctx, sh, gx, gy, cell, !isEnemy && sh.id === selectedShipId, isEnemy);
      }
    }

    // Draw shots (1 = miss splash, 2 = hit flame, 3 = sunk cross)
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        const v = shots[r][c];
        if (!v) continue;
        const cx = gx + (c + 0.5) * cell;
        const cy = gy + (r + 0.5) * cell;
        if (v === 1) {
          ctx.save();
          ctx.strokeStyle = 'rgba(186,230,253,0.75)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(cx, cy, cell * 0.22, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#e0f2fe';
          ctx.beginPath();
          ctx.arc(cx, cy, cell * 0.09, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (v === 2 || v === 3) {
          ctx.save();
          const rad = cell * 0.34;
          const hg = ctx.createRadialGradient(cx, cy, 1, cx, cy, rad);
          hg.addColorStop(0, '#fef08a');
          hg.addColorStop(0.5, '#f97316');
          hg.addColorStop(1, v === 3 ? '#7f1d1d' : '#dc2626');
          ctx.fillStyle = hg;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.8;
          const d = cell * 0.16;
          ctx.beginPath();
          ctx.moveTo(cx - d, cy - d); ctx.lineTo(cx + d, cy + d);
          ctx.moveTo(cx + d, cy - d); ctx.lineTo(cx - d, cy + d);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // Hint crosshair on Enemy Radar
    if (isEnemy && hint && typeof hint.c === 'number') {
      const cx = gx + (hint.c + 0.5) * cell;
      const cy = gy + (hint.r + 0.5) * cell;
      const pulse = 0.65 + 0.35 * Math.sin(now * 0.009);
      ctx.save();
      ctx.strokeStyle = `rgba(34,211,238,${pulse})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - cell * 0.48, cy); ctx.lineTo(cx + cell * 0.48, cy);
      ctx.moveTo(cx, cy - cell * 0.48); ctx.lineTo(cx, cy + cell * 0.48);
      ctx.stroke();
      ctx.restore();
    }

    ctx.strokeStyle = isEnemy ? '#38bdf8' : '#4ade80';
    ctx.lineWidth = 2;
    rRect(ctx, gx - 2, gy - 2, gridPx + 4, gridPx + 4, 8);
    ctx.stroke();
  }

  function drawBattleshipBoard(ctx, st, now, env) {
    const W = env.width, H = env.height;
    const hitZones = env.hitZones;
    hitZones.bsEnemy = null;
    hitZones.bsMy = null;

    // v4.0 Deep-Sea Naval Sonar Radar Chart Backdrop (WebP)
    const radarTex = FCS.getAsset('board_radar');
    if (radarTex) {
      FCS.drawCoverImage(ctx, radarTex, 0, 0, W, H, 1);
      ctx.fillStyle = 'rgba(7, 20, 35, 0.34)';
      ctx.fillRect(0, 0, W, H);
    } else {
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#071423');
      bg.addColorStop(1, '#0f243a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
    }

    // Choose stacked (vertical) layout on portrait, side-by-side if wide
    const stacked = H >= W * 0.92;
    let cell, ex, ey, mx, my;
    if (stacked) {
      const topPad = 30;
      const midGap = 38;
      const availH = H - topPad - midGap - 14;
      const availW = W - 36;
      cell = Math.floor(Math.min(availW / 10, availH / 20));
      const gridPx = cell * 10;
      ex = Math.floor((W - gridPx) / 2) + 8;
      ey = topPad + Math.floor(cell * 0.45);
      mx = ex;
      my = ey + gridPx + midGap;
    } else {
      const gap = 36;
      const availW = W - 56 - gap;
      const availH = H - 56;
      cell = Math.floor(Math.min(availW / 20, availH / 10));
      const gridPx = cell * 10;
      const totalW = gridPx * 2 + gap;
      ex = Math.floor((W - totalW) / 2) + 10;
      ey = Math.floor((H - gridPx) / 2) + 12;
      mx = ex + gridPx + gap;
      my = ey;
    }

    const enemyTitle = st.phase === 'setup'
      ? '🎯 敵方海域（待雙方佈艦完成）'
      : `🎯 敵方雷達（已擊沉 ${st.enemySunkCount}/5）${st.turn === 'me' && st.phase === 'play' ? ' • 點擊開砲！' : ''}`;
    const myTitle = st.phase === 'setup'
      ? '⚓ 我方艦隊（點選船隻並點格子佈陣）'
      : `⚓ 我方艦隊（存活 ${5 - st.mySunkCount}/5）`;

    drawBattleshipGrid(ctx, ex, ey, cell, enemyTitle, true, st.myShots, st.enemySunkShips, null, env.hint, now);
    drawBattleshipGrid(ctx, mx, my, cell, myTitle, false, st.enemyShots, st.myFleet, st.phase === 'setup' ? st.selectedShipId : null, null, now);

    hitZones.bsEnemy = { x: ex, y: ey, cell, size: cell * 10 };
    hitZones.bsMy = { x: mx, y: my, cell, size: cell * 10 };
  }

  /* ==========================================================================
   * 2. 🕵️ GUESS WHO? RENDERER (24 Illustrated Storybook Characters)
   * ========================================================================== */
  const HAIR_HEX = {
    black: '#1f2937',
    brown: '#7c4a21',
    blonde: '#eab308',
    red: '#dc4e25',
    white: '#e2e8f0'
  };

  function drawCharacterPortrait(ctx, ch, cx, cy, r) {
    ctx.save();
    // Clip inside portrait circle/box
    const hairFill = HAIR_HEX[ch.hairColor] || '#1f2937';

    // Shirt / shoulders
    ctx.fillStyle = ch.shirt;
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.92, r * 0.72, r * 0.48, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Scarf accessory around neck
    if (ch.accessory === 'scarf') {
      ctx.fillStyle = '#ef4444';
      rRect(ctx, cx - r * 0.42, cy + r * 0.48, r * 0.84, r * 0.22, r * 0.1);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(cx - r * 0.25, cy + r * 0.48, r * 0.1, r * 0.22);
      ctx.fillRect(cx + r * 0.12, cy + r * 0.48, r * 0.1, r * 0.22);
    }

    // Bowtie accessory
    if (ch.accessory === 'bowtie') {
      ctx.fillStyle = '#e11d48';
      ctx.beginPath();
      ctx.moveTo(cx, cy + r * 0.6);
      ctx.lineTo(cx - r * 0.24, cy + r * 0.48);
      ctx.lineTo(cx - r * 0.24, cy + r * 0.72);
      ctx.closePath();
      ctx.moveTo(cx, cy + r * 0.6);
      ctx.lineTo(cx + r * 0.24, cy + r * 0.48);
      ctx.lineTo(cx + r * 0.24, cy + r * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.6, r * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }

    // Back hair (for long / bun / curly)
    ctx.fillStyle = hairFill;
    if (ch.hairStyle === 'long') {
      rRect(ctx, cx - r * 0.56, cy - r * 0.46, r * 1.12, r * 1.05, r * 0.4);
      ctx.fill();
    } else if (ch.hairStyle === 'bun') {
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.66, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.15, r * 0.52, 0, Math.PI * 2);
      ctx.fill();
    } else if (ch.hairStyle === 'curly') {
      for (let i = 0; i < 8; i++) {
        const a = Math.PI + (i / 7) * Math.PI;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * r * 0.48, cy - r * 0.1 + Math.sin(a) * r * 0.48, r * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(cx - r * 0.48, cy + r * 0.12, r * 0.18, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.48, cy + r * 0.12, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }

    // Neck
    ctx.fillStyle = ch.skin;
    ctx.fillRect(cx - r * 0.15, cy + r * 0.34, r * 0.3, r * 0.26);

    // Ears
    ctx.fillStyle = ch.skin;
    ctx.beginPath();
    ctx.arc(cx - r * 0.45, cy + r * 0.03, r * 0.11, 0, Math.PI * 2);
    ctx.arc(cx + r * 0.45, cy + r * 0.03, r * 0.11, 0, Math.PI * 2);
    ctx.fill();

    // Earrings accessory
    if (ch.accessory === 'earrings') {
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx - r * 0.47, cy + r * 0.16, r * 0.08, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.47, cy + r * 0.16, r * 0.08, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }

    // Face oval
    ctx.fillStyle = ch.skin;
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.02, r * 0.44, r * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,70,40,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Front hair / bangs
    ctx.fillStyle = hairFill;
    if (ch.hairStyle === 'short') {
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.12, r * 0.45, Math.PI * 1.05, Math.PI * 1.95);
      ctx.closePath();
      ctx.fill();
    } else if (ch.hairStyle === 'spiky') {
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.45, cy - r * 0.14);
      ctx.lineTo(cx - r * 0.35, cy - r * 0.62);
      ctx.lineTo(cx - r * 0.12, cy - r * 0.42);
      ctx.lineTo(cx + r * 0.02, cy - r * 0.68);
      ctx.lineTo(cx + r * 0.2, cy - r * 0.44);
      ctx.lineTo(cx + r * 0.42, cy - r * 0.58);
      ctx.lineTo(cx + r * 0.45, cy - r * 0.14);
      ctx.closePath();
      ctx.fill();
    } else if (ch.hairStyle === 'long' || ch.hairStyle === 'bun') {
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.14, r * 0.45, Math.PI * 1.08, Math.PI * 1.92);
      ctx.quadraticCurveTo(cx, cy - r * 0.12, cx - r * 0.44, cy - r * 0.24);
      ctx.fill();
    } else if (ch.hairStyle === 'bald') {
      // Side wisps
      ctx.beginPath();
      ctx.arc(cx - r * 0.43, cy - r * 0.08, r * 0.1, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.43, cy - r * 0.08, r * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rosy cheeks / freckles
    ctx.fillStyle = 'rgba(244, 114, 182, 0.26)';
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.24, cy + r * 0.14, r * 0.1, r * 0.06, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + r * 0.24, cy + r * 0.14, r * 0.1, r * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
    if (ch.accessory === 'freckles') {
      ctx.fillStyle = '#b45309';
      [-0.26, -0.2, -0.23, 0.2, 0.26, 0.23].forEach((dx, i) => {
        ctx.beginPath();
        ctx.arc(cx + dx * r, cy + (i % 3 === 2 ? 0.16 : 0.11) * r, r * 0.025, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Eyes
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(cx - r * 0.16, cy - r * 0.02, r * 0.06, 0, Math.PI * 2);
    ctx.arc(cx + r * 0.16, cy - r * 0.02, r * 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - r * 0.14, cy - r * 0.04, r * 0.022, 0, Math.PI * 2);
    ctx.arc(cx + r * 0.18, cy - r * 0.04, r * 0.022, 0, Math.PI * 2);
    ctx.fill();

    // Glasses
    if (ch.glasses) {
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = Math.max(1.5, r * 0.065);
      ctx.fillStyle = 'rgba(224,242,254,0.32)';
      ctx.beginPath();
      ctx.arc(cx - r * 0.17, cy - r * 0.02, r * 0.15, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + r * 0.17, cy - r * 0.02, r * 0.15, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.02, cy - r * 0.02);
      ctx.lineTo(cx + r * 0.02, cy - r * 0.02);
      ctx.stroke();
    }

    // Beard & mustache
    if (ch.beard) {
      ctx.fillStyle = hairFill;
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.24, r * 0.34, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.closePath();
      ctx.fill();
    }

    // Smile
    if (ch.smile === 'big') {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#9f1239';
      ctx.lineWidth = Math.max(1.2, r * 0.045);
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.18, r * 0.17, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.strokeStyle = ch.beard ? '#ffffff' : '#9f1239';
      ctx.lineWidth = Math.max(1.4, r * 0.05);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.16, r * 0.13, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();
    }

    // Hat (drawn on top of hair!)
    if (ch.hat === 'cap') {
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.28, r * 0.46, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1d4ed8';
      rRect(ctx, cx - r * 0.2, cy - r * 0.36, r * 0.78, r * 0.14, r * 0.07);
      ctx.fill();
    } else if (ch.hat === 'beanie') {
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.26, r * 0.46, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fed7aa';
      rRect(ctx, cx - r * 0.48, cy - r * 0.36, r * 0.96, r * 0.14, r * 0.06);
      ctx.fill();
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.76, r * 0.13, 0, Math.PI * 2);
      ctx.fill();
    } else if (ch.hat === 'beret') {
      ctx.fillStyle = '#db2777';
      ctx.beginPath();
      ctx.ellipse(cx + r * 0.06, cy - r * 0.44, r * 0.52, r * 0.22, -0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9d174d';
      ctx.fillRect(cx - r * 0.03, cy - r * 0.68, r * 0.08, r * 0.12);
    } else if (ch.hat === 'crown') {
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.34, cy - r * 0.38);
      ctx.lineTo(cx - r * 0.38, cy - r * 0.72);
      ctx.lineTo(cx - r * 0.14, cy - r * 0.54);
      ctx.lineTo(cx, cy - r * 0.78);
      ctx.lineTo(cx + r * 0.14, cy - r * 0.54);
      ctx.lineTo(cx + r * 0.38, cy - r * 0.72);
      ctx.lineTo(cx + r * 0.34, cy - r * 0.38);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  function drawGuessWhoBoard(ctx, st, now, env) {
    const W = env.width, H = env.height;
    const hitZones = env.hitZones;
    hitZones.gwCards = [];

    // v4.0 Detective Mahogany & Parchment File Desk
    const gwWood = FCS.getAsset('tex_wood_kaya');
    if (gwWood) {
      FCS.drawCoverImage(ctx, gwWood, 0, 0, W, H, 1);
      ctx.fillStyle = 'rgba(255, 248, 225, 0.52)';
      ctx.fillRect(0, 0, W, H);
    } else {
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#fffbeb');
      bg.addColorStop(1, '#fef3c7');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
    }

    // Top My Secret Character Banner
    const topH = Math.max(58, Math.min(74, Math.floor(H * 0.15)));
    ctx.fillStyle = '#1e293b';
    rRect(ctx, 8, 6, W - 16, topH - 8, 12);
    ctx.fill();

    const myCh = FCS.hidden.GW_CHARS[st.mySecretId] || FCS.hidden.GW_CHARS[0];
    // Secret portrait circle
    const pr = Math.min(22, (topH - 18) * 0.48);
    const pcx = 18 + pr;
    const pcy = 6 + (topH - 8) / 2;
    ctx.save();
    ctx.fillStyle = myCh.bg;
    ctx.beginPath();
    ctx.arc(pcx, pcy, pr + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(pcx, pcy, pr, 0, Math.PI * 2);
    ctx.clip();
    drawCharacterPortrait(ctx, myCh, pcx, pcy + 2, pr * 0.92);
    ctx.restore();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pcx, pcy, pr + 1, 0, Math.PI * 2);
    ctx.stroke();

    // Banner text
    const leftCount = st.myFlipped.filter(f => !f).length;
    ctx.fillStyle = '#fde68a';
    ctx.font = `800 ${Math.max(11, Math.min(13, W * 0.032))}px ${FCS.FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`🔐 我的秘密角色：${myCh.name}`, pcx + pr + 10, 13);

    const lastLog = st.history.length ? st.history[st.history.length - 1] : null;
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `600 ${Math.max(10, Math.min(12, W * 0.028))}px ${FCS.FONT_STACK}`;
    const subLine = st.accuseMode
      ? '🎯 指認模式開啟！點擊下方人物直接指認！'
      : lastLog
        ? `${lastLog.who === 'me' ? '你問' : '對方問'}：${lastLog.text} → ${lastLog.answer === null ? '等待回答…' : (lastLog.answer ? '✅ 係！' : '❌ 唔係！')}`
        : `點擊人物反低排除（尚餘 ${leftCount}/24 位）`;
    ctx.fillText(subLine.slice(0, 34), pcx + pr + 10, 32);

    // 6 columns × 4 rows character grid
    const cols = 6, rows = 4;
    const padX = 8, padY = topH + 4;
    const gap = 5;
    const cardW = (W - padX * 2 - gap * (cols - 1)) / cols;
    const cardH = (H - padY - 8 - gap * (rows - 1)) / rows;
    const pulse = 0.55 + 0.45 * Math.sin(now * 0.01);

    for (let i = 0; i < FCS.hidden.GW_CHARS.length; i++) {
      const ch = FCS.hidden.GW_CHARS[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = padX + col * (cardW + gap);
      const y = padY + row * (cardH + gap);
      const flipped = Boolean(st.myFlipped[i]);

      hitZones.gwCards.push({ id: ch.id, x, y, w: cardW, h: cardH });

      ctx.save();
      if (flipped) {
        // Flipped-down back card
        ctx.fillStyle = '#94a3b8';
        rRect(ctx, x, y, cardW, cardH, 8);
        ctx.fill();
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.font = `800 ${Math.max(14, Math.floor(cardH * 0.34))}px ${FCS.FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✕', x + cardW / 2, y + cardH * 0.44);

        ctx.fillStyle = 'rgba(15,23,42,0.55)';
        ctx.font = `700 ${Math.max(9, Math.min(11, cardW * 0.21))}px ${FCS.FONT_STACK}`;
        ctx.fillText(ch.name, x + cardW / 2, y + cardH - 9);
      } else {
        // Upright card
        ctx.fillStyle = ch.bg;
        rRect(ctx, x, y, cardW, cardH, 8);
        ctx.fill();

        const isRevealed = st.revealedEnemyId === ch.id;
        ctx.lineWidth = st.accuseMode ? 2.4 : (isRevealed ? 3 : 1.4);
        ctx.strokeStyle = isRevealed
          ? '#16a34a'
          : (st.accuseMode ? `rgba(220,38,38,${pulse})` : '#cbd5e1');
        ctx.stroke();

        // Clip portrait area
        ctx.save();
        rRect(ctx, x + 2, y + 2, cardW - 4, cardH - 18, 6);
        ctx.clip();
        const radius = Math.min(cardW * 0.44, (cardH - 18) * 0.46);
        drawCharacterPortrait(ctx, ch, x + cardW / 2, y + (cardH - 16) * 0.56, radius);
        ctx.restore();

        // Name footer strip
        ctx.fillStyle = isRevealed ? '#16a34a' : (st.accuseMode ? '#dc2626' : '#1e293b');
        rRect(ctx, x + 2, y + cardH - 17, cardW - 4, 15, 5);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${Math.max(9, Math.min(11, cardW * 0.22))}px ${FCS.FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ch.name, x + cardW / 2, y + cardH - 9.5);
      }
      ctx.restore();
    }
  }

  /* ==========================================================================
   * 3. 🎖️ MINI JUNQI 6×8 RENDERER
   * ========================================================================== */
  function drawJunqiBoard(ctx, st, now, env) {
    const W = env.width, H = env.height;
    const hitZones = env.hitZones;
    const cols = FCS.hidden.JQ_COLS, rows = FCS.hidden.JQ_ROWS;

    // v4.0 Military Tactical Sand-Table War Map (WebP)
    const tacTex = FCS.getAsset('board_tactical');
    if (tacTex) {
      FCS.drawCoverImage(ctx, tacTex, 0, 0, W, H, 1);
      ctx.fillStyle = 'rgba(236, 234, 214, 0.36)';
      ctx.fillRect(0, 0, W, H);
    } else {
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#dfe2cc');
      bg.addColorStop(0.5, '#ecead6');
      bg.addColorStop(1, '#d9dec4');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
    }

    const padX = 14, padY = 16;
    const cellW = (W - padX * 2) / cols;
    const cellH = (H - padY * 2) / rows;
    hitZones.jqGrid = { x: padX, y: padY, cellW, cellH, cols, rows };

    const cellCenter = (c, r) => ({ x: padX + (c + 0.5) * cellW, y: padY + (r + 0.5) * cellH });

    // Grid road lines
    ctx.strokeStyle = '#6b705c';
    ctx.lineWidth = 2;
    for (let c = 0; c < cols; c++) {
      const top = cellCenter(c, 0), bot = cellCenter(c, rows - 1);
      ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(bot.x, bot.y); ctx.stroke();
    }
    for (let r = 0; r < rows; r++) {
      const l = cellCenter(0, r), ri = cellCenter(cols - 1, r);
      ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(ri.x, ri.y); ctx.stroke();
    }

    // Diagonal camp roads
    const camps = [[1, 2], [4, 2], [1, 5], [4, 5]];
    ctx.strokeStyle = '#8d9973';
    ctx.lineWidth = 1.6;
    for (const [cc, cr] of camps) {
      const ctr = cellCenter(cc, cr);
      for (const [dc, dr] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nb = cellCenter(cc + dc, cr + dr);
        ctx.beginPath(); ctx.moveTo(ctr.x, ctr.y); ctx.lineTo(nb.x, nb.y); ctx.stroke();
      }
    }

    // Frontline divider between row 3 and row 4
    const midY = padY + 4 * cellH;
    ctx.fillStyle = 'rgba(180, 83, 9, 0.16)';
    ctx.fillRect(padX, midY - 7, cols * cellW, 14);
    ctx.strokeStyle = '#b45309';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(padX, midY); ctx.lineTo(W - padX, midY); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#92400e';
    ctx.font = `800 10px ${FCS.FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚔️ 前線界河 ⚔️', W / 2, midY);

    // Draw slot markers (Camps, HQs, standard posts)
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const ctr = cellCenter(c, r);
        if (FCS.hidden.jqIsCamp(c, r)) {
          ctx.fillStyle = '#fef3c7';
          ctx.strokeStyle = '#d97706';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(ctr.x, ctr.y, Math.min(cellW, cellH) * 0.36, 0, Math.PI * 2);
          ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#b45309';
          ctx.font = `700 ${Math.max(9, Math.floor(cellW * 0.2))}px ${FCS.FONT_STACK}`;
          ctx.fillText('行營', ctr.x, ctr.y);
        } else if (FCS.hidden.jqIsHQ(c, r)) {
          ctx.fillStyle = r === 0 ? '#fee2e2' : '#dcfce7';
          ctx.strokeStyle = r === 0 ? '#dc2626' : '#16a34a';
          ctx.lineWidth = 2;
          rRect(ctx, ctr.x - cellW * 0.38, ctr.y - cellH * 0.32, cellW * 0.76, cellH * 0.64, 6);
          ctx.fill(); ctx.stroke();
          ctx.fillStyle = r === 0 ? '#991b1b' : '#166534';
          ctx.font = `700 ${Math.max(8, Math.floor(cellW * 0.18))}px ${FCS.FONT_STACK}`;
          ctx.fillText('大本營', ctr.x, ctr.y);
        } else {
          ctx.fillStyle = '#f8fafc';
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 1.2;
          rRect(ctx, ctr.x - cellW * 0.34, ctr.y - cellH * 0.28, cellW * 0.68, cellH * 0.56, 5);
          ctx.fill(); ctx.stroke();
        }
      }
    }

    // Hint arrow
    if (env.hint && env.hint.from && env.hint.to) {
      const a = cellCenter(env.hint.from.c, env.hint.from.r);
      const b = cellCenter(env.hint.to.c, env.hint.to.r);
      ctx.save();
      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 4;
      ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.restore();
    }

    // Valid move highlights
    for (const mv of st.validMoves || []) {
      const ctr = cellCenter(mv.c, mv.r);
      ctx.save();
      ctx.fillStyle = mv.attack ? 'rgba(220,38,38,0.28)' : 'rgba(22,163,74,0.26)';
      ctx.strokeStyle = mv.attack ? '#dc2626' : '#16a34a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(ctr.x, ctr.y, Math.min(cellW, cellH) * 0.38, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // Draw pieces
    for (const p of st.pieces) {
      const ctr = cellCenter(p.c, p.r);
      const pw = cellW * 0.82;
      const ph = cellH * 0.7;
      const px = ctr.x - pw / 2;
      const py = ctr.y - ph / 2;
      const isSel = st.selected && st.selected.c === p.c && st.selected.r === p.r;
      const isMe = p.side === 'me';

      ctx.save();
      ctx.fillStyle = 'rgba(15,23,42,0.32)';
      rRect(ctx, px + 2, py + 3, pw, ph, 7);
      ctx.fill();

      const g = ctx.createLinearGradient(px, py, px, py + ph);
      if (isMe) {
        g.addColorStop(0, '#15803d');
        g.addColorStop(1, '#14532d');
      } else {
        g.addColorStop(0, p.revealed ? '#b91c1c' : '#334155');
        g.addColorStop(1, p.revealed ? '#7f1d1d' : '#1e293b');
      }
      ctx.fillStyle = g;
      rRect(ctx, px, py, pw, ph, 7);
      ctx.fill();

      ctx.strokeStyle = isSel ? '#facc15' : (isMe ? '#86efac' : (p.revealed ? '#fca5a5' : '#94a3b8'));
      ctx.lineWidth = isSel ? 3 : 1.5;
      ctx.stroke();

      const def = FCS.hidden.JQ_MAP[p.type];
      const text = (isMe || p.revealed || st.phase === 'over') && def ? def.label : '軍';
      ctx.fillStyle = (isMe || p.revealed || st.phase === 'over') ? '#ffffff' : '#cbd5e1';
      ctx.font = `900 ${Math.max(11, Math.min(15, Math.floor(pw * 0.34)))}px ${FCS.FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, ctr.x, ctr.y);
      ctx.restore();
    }

    // Last combat banner at top
    if (st.lastCombat) {
      ctx.save();
      ctx.fillStyle = 'rgba(15,23,42,0.84)';
      rRect(ctx, W * 0.12, 4, W * 0.76, 22, 10);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.font = `800 11px ${FCS.FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(st.lastCombat, W / 2, 15);
      ctx.restore();
    }
  }

  /* ==========================================================================
   * 4. 🔐 MASTERMIND RENDERER
   * ========================================================================== */
  function drawPeg(ctx, x, y, r, colorId, showNum = true) {
    if (colorId === null || colorId === undefined) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      return;
    }
    const c = FCS.hidden.MM_COLORS[colorId] || FCS.hidden.MM_COLORS[0];
    ctx.save();
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    g.addColorStop(0, c.light);
    g.addColorStop(0.55, c.hex);
    g.addColorStop(1, c.dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    if (showNum && r >= 8) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.max(9, Math.floor(r * 0.95))}px ${FCS.FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(colorId + 1), x, y + 0.5);
    }
    ctx.restore();
  }

  function drawMastermindBoard(ctx, st, now, env) {
    const W = env.width, H = env.height;
    const hitZones = env.hitZones;
    hitZones.mmSlots = [];

    // v4.0 Luxury Brass-Trimmed Safe Vault Codebreaker Backdrop
    const mmTex = FCS.getAsset('board_lostcities');
    if (mmTex) {
      FCS.drawCoverImage(ctx, mmTex, 0, 0, W, H, 1);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(0, 0, W, H);
    } else {
      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#1e1b4b');
      bg.addColorStop(0.5, '#1e293b');
      bg.addColorStop(1, '#0f172a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.36)'; ctx.lineWidth = 2;
    rRect(ctx, 3, 3, W - 6, H - 6, 10); ctx.stroke();

    // Top bar: Opponent Secret (hidden as ???? until game over) + Opponent progress
    const topH = 54;
    ctx.fillStyle = 'rgba(15,23,42,0.72)';
    rRect(ctx, 10, 8, W - 20, topH - 6, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148,163,184,0.3)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.font = `800 11px ${FCS.FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(st.phase === 'over' ? '🔓 敵方密碼揭曉' : '🔒 破譯目標密碼', 20, 22);

    const bestEnemy = st.enemyGuesses.reduce((acc, g) => Math.max(acc, g.exact), 0);
    ctx.fillStyle = '#94a3b8';
    ctx.font = `700 10px ${FCS.FONT_STACK}`;
    ctx.fillText(`對手 ${st.enemyGuesses.length}/10 (${bestEnemy}⚫) • ⚫全對 ⚪位錯`, 20, 41);

    // Target 4 pegs on top right
    const tr = 12;
    for (let i = 0; i < 4; i++) {
      const px = W - 28 - (3 - i) * 30;
      const py = 32;
      if (st.phase === 'over' && st.revealedEnemySecret) {
        drawPeg(ctx, px, py, tr, st.revealedEnemySecret[i]);
      } else {
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(px, py, tr, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = '#facc15';
        ctx.font = `900 13px ${FCS.FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', px, py + 1);
      }
    }

    // Bottom bar: My Secret Code (tucked neatly)
    const botH = 48;
    const botY = H - botH - 6;
    ctx.fillStyle = st.phase === 'setup' ? 'rgba(234, 179, 8, 0.16)' : 'rgba(15, 23, 42, 0.72)';
    rRect(ctx, 10, botY, W - 20, botH, 12);
    ctx.fill();
    ctx.strokeStyle = st.phase === 'setup' ? '#facc15' : 'rgba(148,163,184,0.3)';
    ctx.lineWidth = st.phase === 'setup' ? 2 : 1.2;
    ctx.stroke();

    ctx.fillStyle = '#86efac';
    ctx.font = `800 11px ${FCS.FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(st.phase === 'setup' ? '🔐 設定我的密碼（按下方色珠）' : '🛡️ 我的秘密密碼（對手睇唔到）', 20, botY + botH / 2);

    for (let i = 0; i < 4; i++) {
      const px = W - 28 - (3 - i) * 30;
      const py = botY + botH / 2;
      drawPeg(ctx, px, py, 12, st.mySecret[i]);
    }

    // 10-Row Guessing Board
    const listTop = topH + 10;
    const listBot = botY - 8;
    const rowH = (listBot - listTop) / FCS.hidden.MM_MAX_ROUNDS;
    const pegR = Math.max(8, Math.min(14, rowH * 0.36));

    for (let idx = 0; idx < FCS.hidden.MM_MAX_ROUNDS; idx++) {
      const y = listTop + idx * rowH;
      const isCurrent = st.phase === 'play' && idx === st.myGuesses.length;
      const gRow = st.myGuesses[idx];

      ctx.fillStyle = isCurrent ? 'rgba(56, 189, 248, 0.16)' : (idx % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.015)');
      rRect(ctx, 12, y + 1.5, W - 24, rowH - 3, 8);
      ctx.fill();
      if (isCurrent) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      // Row index
      ctx.fillStyle = isCurrent ? '#38bdf8' : '#94a3b8';
      ctx.font = `800 11px ${FCS.FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(idx + 1), 26, y + rowH / 2);

      // 4 peg slots
      const startX = 56;
      const stepX = Math.min(48, (W - 140) / 4);
      for (let s = 0; s < 4; s++) {
        const px = startX + s * stepX;
        const py = y + rowH / 2;
        let cid = null;
        if (gRow) cid = gRow.guess[s];
        else if (isCurrent && s < st.currentDraft.length) cid = st.currentDraft[s];
        drawPeg(ctx, px, py, pegR, cid);
        if (isCurrent) {
          hitZones.mmSlots.push({ slot: s, x: px - pegR - 4, y: py - pegR - 4, w: (pegR + 4) * 2, h: (pegR + 4) * 2 });
        }
      }

      // Feedback cluster (2x2 black/white pegs)
      const fbX = W - 56;
      const fbY = y + rowH / 2;
      const pins = [];
      if (gRow) {
        for (let k = 0; k < gRow.exact; k++) pins.push('black');
        for (let k = 0; k < gRow.colorOnly; k++) pins.push('white');
      }
      for (let k = 0; k < 4; k++) {
        const px = fbX + (k % 2) * 14;
        const py = fbY + (Math.floor(k / 2) === 0 ? -6.5 : 6.5);
        const kind = pins[k];
        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, Math.PI * 2);
        if (kind === 'black') {
          ctx.fillStyle = '#020617';
          ctx.fill();
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        } else if (kind === 'white') {
          ctx.fillStyle = '#f8fafc';
          ctx.fill();
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 1;
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(148,163,184,0.22)';
          ctx.fill();
        }
      }
    }

    // Hint strip if active
    if (env.hint && Array.isArray(env.hint)) {
      ctx.save();
      ctx.fillStyle = 'rgba(6, 182, 212, 0.92)';
      rRect(ctx, W * 0.2, listTop + 2, W * 0.6, 24, 10);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 11px ${FCS.FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const lbl = env.hint.map(id => FCS.hidden.MM_COLORS[id].name).join('·');
      ctx.fillText(`💡 建議嘗試：${lbl}`, W / 2, listTop + 14);
      ctx.restore();
    }
  }

  FCS.renderHidden = {
    drawBattleshipBoard,
    drawGuessWhoBoard,
    drawJunqiBoard,
    drawMastermindBoard
  };
})(window.FCS = window.FCS || {});
